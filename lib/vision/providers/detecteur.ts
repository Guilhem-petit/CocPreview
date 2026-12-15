/**
 * Fournisseur « detecteur » : le modèle propre au site (deux réseaux ONNX, voir
 * lib/vision/detecteur/). Il tourne sur le serveur, sans appel externe : la capture ne quitte
 * pas le serveur. Ses scores sont bruts tant que `npm run eval` ne les a pas calibrés.
 */
import path from "node:path";
import { GAME_DATA } from "../../game-data";
import { decoder, tenseurDecoupe, tenseurDetection } from "../detecteur/images";
import { dossierModele, executer, lireModele, ouvrirSession, type ModeleInfo } from "../detecteur/modele";
import { assemblerAnalyse, decoderYolo, lireNiveau, nms, probabilites, type DetectionModele } from "../detecteur/sorties";
import type { CatalogEntry, RawAnalysis, VisionInput, VisionProvider } from "../types";
import { VisionError } from "./claude";

export class DetecteurVisionProvider implements VisionProvider {
  readonly id = "detecteur";
  readonly isDemo = false;
  private readonly dossier: string;
  private info: ModeleInfo | null = null;

  constructor(dossier = dossierModele()) {
    this.dossier = dossier;
  }

  /** Description du paquet de modèles (version, mesures). */
  modele(): ModeleInfo {
    if (!this.info) {
      try {
        this.info = lireModele(this.dossier);
      } catch (e) {
        throw new VisionError(`Détecteur mal installé : ${e instanceof Error ? e.message : e}`, "config");
      }
    }
    return this.info;
  }

  async analyze(input: VisionInput, catalog: CatalogEntry[]): Promise<RawAnalysis> {
    const info = this.modele();
    let img;
    try {
      img = await decoder(input.image);
    } catch {
      throw new VisionError("Image illisible : envoie une capture JPEG, PNG ou WebP.", "format");
    }

    let detecteur, lecteur;
    try {
      detecteur = await ouvrirSession(path.join(this.dossier, info.detection.fichier));
      lecteur = info.niveaux ? await ouvrirSession(path.join(this.dossier, info.niveaux.fichier)) : null;
    } catch (e) {
      throw new VisionError(e instanceof Error ? e.message : "Détecteur indisponible.", "config");
    }

    // 1. Boîtes et types.
    const t = info.detection.taille;
    const { donnees, lb } = await tenseurDetection(img, t);
    const sortie = await executer(detecteur, donnees, [1, 3, t, t]);
    const boites = nms(
      decoderYolo(Float32Array.from(sortie.data), sortie.dims, info.detection.classes.length, lb, img, info.detection.seuilScore),
      info.detection.seuilIou,
    );

    // 2. Niveau de chaque bâtiment, lu sur sa découpe.
    const maxParId = new Map(catalog.map((c) => [c.id, c.maxLevel]));
    const detections: DetectionModele[] = [];
    for (const boite of boites) {
      const buildingId = info.detection.classes[boite.classe];
      if (!buildingId) continue;
      let niveau = null;
      if (lecteur && info.niveaux) {
        const n = info.niveaux.taille;
        const crop = await tenseurDecoupe(img, boite, n, info.niveaux.marge);
        const probas = probabilites(Float32Array.from((await executer(lecteur, crop, [1, 3, n, n])).data));
        niveau = lireNiveau(probas, info.niveaux.classes, buildingId, maxParId.get(buildingId));
      }
      detections.push({ boite, buildingId, niveau });
    }

    // Boîtes ramenées aux dimensions déclarées de l'image (celles utilisées par le post-traitement).
    const sx = input.width / img.width;
    const sy = input.height / img.height;
    for (const d of detections) {
      d.boite = { ...d.boite, x: d.boite.x * sx, y: d.boite.y * sy, width: d.boite.width * sx, height: d.boite.height * sy };
    }

    const connus = new Set([...GAME_DATA.buildings.map((b) => b.id)]);
    const analyse = assemblerAnalyse(detections, catalog, connus);
    if (!info.niveaux) analyse.imageIssues.push("Ce détecteur ne lit pas encore les niveaux : renseigne-les dans la vérification.");
    return analyse;
  }
}
