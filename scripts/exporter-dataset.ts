/**
 * Exporte les contributions vérifiées (DATASET_DIR) en jeux d'entraînement pour
 * entrainement/entrainer.py :
 *
 *   <sortie>/detection/images/{train,val}/<id>.<ext>   captures COMPLÈTES uniquement
 *   <sortie>/detection/labels/{train,val}/<id>.txt     étiquettes YOLO (classe cx cy w h)
 *   <sortie>/detection/classes.json                    classes du détecteur (ids de la base)
 *   <sortie>/niveaux/{train,val}/<id>__<niveau>/*.png  bâtiments découpés, par type et niveau
 *   <sortie>/resume.json                               comptes par classe et version des données
 *
 * Usage : npx tsx scripts/exporter-dataset.ts [--sortie entrainement/donnees] [--taille-niveaux 224]
 *                                              [--avec-analyses-brutes]
 *
 * --avec-analyses-brutes : ajoute les analyses archivées (ARCHIVER_ANALYSES=1) qui n'ont pas
 * été vérifiées, comme exemples « à la Claude » (lectures sûres seulement). Une analyse dont
 * la version vérifiée a été envoyée n'est jamais comptée deux fois : la vérifiée l'emporte.
 */
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { GAME_DATA } from "../lib/game-data";
import { etiquettesYolo } from "../lib/vision/contribution";
import { dossierDataset, listerContributions, partition } from "../lib/vision/contribution-stockage";
import { contributionDepuisAnalyse, listerAnalyses } from "../lib/vision/archive";
import { decoder, decoupePng } from "../lib/vision/detecteur/images";
import { classeNiveau } from "../lib/vision/detecteur/sorties";

function option(nom: string, defaut: string): string {
  const i = process.argv.indexOf(nom);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : defaut;
}

const sortie = path.resolve(option("--sortie", path.join("entrainement", "donnees")));
const tailleNiveaux = Number(option("--taille-niveaux", "224"));
const MARGE = 0.1;
const avecBrutes = process.argv.includes("--avec-analyses-brutes");

async function main() {
  const verifiees = await listerContributions();
  const dejaVerifiees = new Set(verifiees.map((c) => c.contribution.analyseId).filter(Boolean));
  const brutes = avecBrutes
    ? (await listerAnalyses()).filter((a) => !dejaVerifiees.has(a.id))
      .map((a) => ({ id: a.id, cheminImage: a.cheminImage, contribution: contributionDepuisAnalyse(a), brute: true }))
    : [];
  const contributions = [...verifiees.map((c) => ({ ...c, brute: false })), ...brutes];
  console.log(`${verifiees.length} capture(s) vérifiée(s) et ${brutes.length} analyse(s) brute(s) dans ${dossierDataset()}`);
  if (contributions.length === 0) {
    console.log("Rien à exporter : il faut d'abord des captures vérifiées (bouton « Envoyer ma capture vérifiée »).");
    return;
  }
  await rm(sortie, { recursive: true, force: true });

  // Classes du détecteur : tous les bâtiments de la base (hors murs), dans l'ordre de la base.
  const classes = GAME_DATA.buildings.filter((b) => b.category !== "mur").map((b) => b.id);
  const parClasse: Record<string, number> = {};
  const parNiveau: Record<string, number> = {};
  let capturesDetection = 0;
  let capturesBrutes = 0;
  let decoupes = 0;

  for (const c of contributions) {
    // Les analyses brutes ne vont jamais en validation : les mesures restent faites sur du vérifié.
    const split = c.brute ? "train" : partition(c.id);
    const img = await decoder(await readFile(c.cheminImage));
    const { contribution } = c;

    if (contribution.complete) {
      const dImages = path.join(sortie, "detection", "images", split);
      const dLabels = path.join(sortie, "detection", "labels", split);
      await mkdir(dImages, { recursive: true });
      await mkdir(dLabels, { recursive: true });
      await copyFile(c.cheminImage, path.join(dImages, path.basename(c.cheminImage)));
      const lignes = etiquettesYolo(contribution.annotations, classes);
      await writeFile(path.join(dLabels, `${c.id}.txt`), lignes.join("\n") + (lignes.length ? "\n" : ""));
      capturesDetection++;
      if (c.brute) capturesBrutes++;
      for (const a of contribution.annotations) parClasse[a.buildingId] = (parClasse[a.buildingId] ?? 0) + 1;
    }

    // Lecteur de niveaux : tous les bâtiments vérifiés avec un niveau, même d'une capture incomplète.
    let k = 0;
    for (const a of contribution.annotations) {
      if (a.level === null) continue;
      const box = { x: a.box.x * img.width, y: a.box.y * img.height, width: a.box.width * img.width, height: a.box.height * img.height };
      const classe = classeNiveau(a.buildingId, a.level);
      const dossier = path.join(sortie, "niveaux", split, classe);
      await mkdir(dossier, { recursive: true });
      await writeFile(path.join(dossier, `${c.brute ? "brut_" : ""}${c.id}_${k++}.png`), await decoupePng(img, box, tailleNiveaux, MARGE));
      parNiveau[classe] = (parNiveau[classe] ?? 0) + 1;
      decoupes++;
    }
  }

  await mkdir(path.join(sortie, "detection"), { recursive: true });
  await writeFile(path.join(sortie, "detection", "classes.json"), JSON.stringify(classes, null, 2));
  await writeFile(path.join(sortie, "resume.json"), JSON.stringify({
    exporteLe: new Date().toISOString(),
    dataVersion: GAME_DATA.meta.dataVersion,
    contributions: verifiees.length,
    analysesBrutes: brutes.length,
    capturesDetection,
    capturesDetectionBrutes: capturesBrutes,
    decoupes,
    tailleNiveaux,
    margeNiveaux: MARGE,
    parClasse,
    parNiveau,
  }, null, 2));
  console.log(`Détection : ${capturesDetection} capture(s) complète(s). Niveaux : ${decoupes} découpe(s), ${Object.keys(parNiveau).length} classe(s).`);
  console.log(`Export écrit dans ${sortie}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
