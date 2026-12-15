#!/usr/bin/env python3
"""
Entraîne les deux réseaux du détecteur propre à Clash Progress et produit le paquet
`modeles/detecteur/` lu par le site (lib/vision/detecteur/modele.ts) :

  detection.onnx  repère chaque bâtiment et son type (YOLO, sortie [1, 4 + C, N])
  niveaux.onnx    lit le niveau sur le bâtiment découpé (classifieur, classes « id__niveau »)
  modele.json     description, classes, mesures sur la part « validation »

Entrée : l'export de `npx tsx scripts/exporter-dataset.ts` (entrainement/donnees/).
Il faut un GPU (Google Colab gratuit suffit pour commencer) : voir entrainement/README.md.

    pip install ultralytics onnx onnxslim
    python entrainement/entrainer.py --donnees entrainement/donnees --sortie modeles/detecteur

Les mesures écrites dans modele.json sont celles de la part « validation », jamais de
l'entraînement. Sans images de validation, le script s'arrête plutôt que d'inventer un score.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import shutil
import sys
from pathlib import Path


def nb_fichiers(dossier: Path, motifs: tuple[str, ...]) -> int:
    if not dossier.exists():
        return 0
    return sum(1 for m in motifs for _ in dossier.rglob(m))


def arreter(message: str) -> None:
    print(f"Arrêt : {message}", file=sys.stderr)
    sys.exit(1)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--donnees", default="entrainement/donnees")
    ap.add_argument("--sortie", default="modeles/detecteur")
    ap.add_argument("--runs", default="entrainement/runs")
    ap.add_argument("--modele-detection", default="yolo11s.pt", help="poids de départ du détecteur")
    ap.add_argument("--modele-niveaux", default="yolo11s-cls.pt", help="poids de départ du lecteur de niveaux")
    ap.add_argument("--taille-detection", type=int, default=1280, help="les bâtiments sont petits : 1280 px")
    ap.add_argument("--epoques-detection", type=int, default=150)
    ap.add_argument("--epoques-niveaux", type=int, default=80)
    ap.add_argument("--batch", type=int, default=8)
    ap.add_argument("--sans-niveaux", action="store_true", help="n'entraîne que le détecteur de boîtes")
    a = ap.parse_args()

    try:
        from ultralytics import YOLO
    except ImportError:
        arreter("installe d'abord ultralytics : pip install ultralytics onnx onnxslim")

    donnees = Path(a.donnees).resolve()
    sortie = Path(a.sortie).resolve()
    runs = Path(a.runs).resolve()
    resume = json.loads((donnees / "resume.json").read_text(encoding="utf-8"))
    classes = json.loads((donnees / "detection" / "classes.json").read_text(encoding="utf-8"))
    images = ("*.jpg", "*.png", "*.webp")

    # ---- 1. Détecteur de boîtes ----
    det_dir = donnees / "detection"
    n_train = nb_fichiers(det_dir / "images" / "train", images)
    n_val = nb_fichiers(det_dir / "images" / "val", images)
    print(f"Détection : {n_train} capture(s) d'entraînement, {n_val} de validation, {len(classes)} classes")
    if n_train == 0 or n_val == 0:
        arreter("il faut des captures COMPLÈTES dans les deux parts (entraînement et validation).")

    data_yaml = det_dir / "data.yaml"
    noms = "".join(f"  {i}: {c}\n" for i, c in enumerate(classes))
    data_yaml.write_text(f"path: {det_dir}\ntrain: images/train\nval: images/val\nnames:\n{noms}", encoding="utf-8")

    det = YOLO(a.modele_detection)
    det.train(
        data=str(data_yaml), imgsz=a.taille_detection, epochs=a.epoques_detection, batch=a.batch,
        fliplr=0.0,  # le jeu n'affiche jamais les bâtiments en miroir
        project=str(runs), name="detection", exist_ok=True,
    )
    m_det = det.val(data=str(data_yaml), imgsz=a.taille_detection, split="val")
    onnx_det = Path(det.export(format="onnx", imgsz=a.taille_detection, opset=17, simplify=True, dynamic=False))

    sortie.mkdir(parents=True, exist_ok=True)
    shutil.copy(onnx_det, sortie / "detection.onnx")
    mesures = {
        "detection_map50": round(float(m_det.box.map50), 4),
        "detection_map50_95": round(float(m_det.box.map), 4),
        "captures_detection_val": n_val,
    }

    # ---- 2. Lecteur de niveaux ----
    niveaux = None
    niv_dir = donnees / "niveaux"
    if not a.sans_niveaux:
        nt = nb_fichiers(niv_dir / "train", ("*.png",))
        nv = nb_fichiers(niv_dir / "val", ("*.png",))
        print(f"Niveaux : {nt} découpe(s) d'entraînement, {nv} de validation")
        if nt == 0 or nv == 0:
            print("Pas assez de découpes dans les deux parts : le paquet n'aura pas de lecteur de niveaux.")
        else:
            taille = int(resume.get("tailleNiveaux", 224))
            cls = YOLO(a.modele_niveaux)
            cls.train(
                data=str(niv_dir), imgsz=taille, epochs=a.epoques_niveaux, batch=max(16, a.batch * 4),
                fliplr=0.0, scale=0.2,  # recadrages légers : les détails du niveau doivent rester visibles
                project=str(runs), name="niveaux", exist_ok=True,
            )
            m_cls = cls.val(data=str(niv_dir), imgsz=taille, split="val")
            onnx_cls = Path(cls.export(format="onnx", imgsz=taille, opset=17, simplify=True, dynamic=False))
            shutil.copy(onnx_cls, sortie / "niveaux.onnx")
            noms_cls = [cls.names[i] for i in range(len(cls.names))]
            niveaux = {
                "fichier": "niveaux.onnx",
                "taille": taille,
                "classes": noms_cls,
                "marge": float(resume.get("margeNiveaux", 0.1)),
            }
            mesures["niveaux_top1"] = round(float(m_cls.top1), 4)
            mesures["decoupes_niveaux_val"] = nv

    maintenant = dt.datetime.now(dt.timezone.utc)
    modele = {
        "format": 1,
        "version": maintenant.strftime("%Y-%m-%d-%H%M"),
        "entraineLe": maintenant.isoformat(),
        "dataVersion": resume.get("dataVersion", "inconnue"),
        "detection": {
            "fichier": "detection.onnx",
            "taille": a.taille_detection,
            "classes": classes,
            "seuilScore": 0.25,
            "seuilIou": 0.5,
        },
        "niveaux": niveaux,
        "mesures": mesures,
    }
    (sortie / "modele.json").write_text(json.dumps(modele, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Paquet écrit dans {sortie}")
    print(json.dumps(mesures, indent=2))


if __name__ == "__main__":
    main()
