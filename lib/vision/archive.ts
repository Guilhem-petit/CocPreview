/**
 * Archive des analyses brutes (serveur uniquement) : chaque analyse payante est conservée
 * (image + sortie brute du modèle + consommation) pour que le détecteur du site puisse un jour
 * reproduire ce que Claude a fait, sans repayer. Activée par ARCHIVER_ANALYSES=1 : à réserver
 * à TON serveur (tes propres captures) ; sur un site public, c'est le don explicite
 * (/api/contribution) qui s'applique.
 */
import { randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { dossierDataset, EXTENSIONS, type TypeImage } from "./contribution-stockage";
import type { Contribution } from "./contribution";
import { RawAnalysisSchema, type RawAnalysis } from "./types";

export interface AnalyseArchivee {
  id: string;
  recueLe: string;
  fichierImage: string;
  provider: string;
  image: { width: number; height: number };
  townHallHint: number | null;
  dataVersion: string;
  brut: RawAnalysis;
  coutDollars: number | null;
}

export function archivageActif(env: Record<string, string | undefined> = process.env): boolean {
  return env.ARCHIVER_ANALYSES === "1";
}

const dossierAnalyses = (racine: string) => path.join(racine, "analyses");

export async function archiverAnalyse(image: Buffer, type: TypeImage,
  fiche: Omit<AnalyseArchivee, "id" | "recueLe" | "fichierImage">, racine = dossierDataset()): Promise<string> {
  const dossier = dossierAnalyses(racine);
  await mkdir(dossier, { recursive: true });
  const id = `a${Date.now().toString(36)}${randomBytes(5).toString("hex")}`;
  const fichierImage = `${id}.${EXTENSIONS[type]}`;
  const complete: AnalyseArchivee = { id, recueLe: new Date().toISOString(), fichierImage, ...fiche };
  await writeFile(path.join(dossier, fichierImage), image, { flag: "wx" });
  await writeFile(path.join(dossier, `${id}.json`), JSON.stringify(complete, null, 2), { flag: "wx" });
  return id;
}

export async function listerAnalyses(racine = dossierDataset()): Promise<(AnalyseArchivee & { cheminImage: string })[]> {
  const dossier = dossierAnalyses(racine);
  let fichiers: string[];
  try {
    fichiers = await readdir(/* turbopackIgnore: true */ dossier);
  } catch {
    return [];
  }
  const sortie: (AnalyseArchivee & { cheminImage: string })[] = [];
  for (const f of fichiers.filter((x) => x.endsWith(".json")).sort()) {
    try {
      const a = JSON.parse(await readFile(path.join(dossier, f), "utf8")) as AnalyseArchivee;
      sortie.push({ ...a, brut: RawAnalysisSchema.parse(a.brut), cheminImage: path.join(dossier, path.basename(a.fichierImage)) });
    } catch {
      console.warn(`[archive] fiche illisible ignorée : ${f}`);
    }
  }
  return sortie;
}

/** Seuils pour qu'une lecture brute de Claude serve d'exemple (« pseudo-étiquette »). */
export const SEUILS_PSEUDO = { reconnaissance: 0.5, niveau: 0.7 };

/**
 * Transforme une analyse brute NON vérifiée en exemple d'entraînement : le détecteur apprend
 * alors à reproduire Claude (distillation). Moins fiable qu'une capture vérifiée ; l'export ne
 * l'utilise que sur demande (--avec-analyses-brutes) et jamais pour mesurer la fiabilité.
 */
export function contributionDepuisAnalyse(a: AnalyseArchivee): Contribution {
  const { width, height } = a.image;
  const norm = (b: { x: number; y: number; width: number; height: number }) => {
    const x = Math.min(1, Math.max(0, b.x / width));
    const y = Math.min(1, Math.max(0, b.y / height));
    return { x, y, width: Math.min(1 - x, Math.max(0, b.width / width)), height: Math.min(1 - y, Math.max(0, b.height / height)) };
  };
  const annotations = a.brut.detections
    .filter((d) => d.buildingId !== null && /^[a-z0-9_]{2,40}$/.test(d.buildingId) && d.recognitionConfidence >= SEUILS_PSEUDO.reconnaissance)
    .map((d) => ({
      buildingId: d.buildingId!,
      level: d.level !== null && (d.levelConfidence ?? 0) >= SEUILS_PSEUDO.niveau ? d.level : null,
      box: norm(d.box),
    }))
    .filter((x) => x.box.width > 0 && x.box.height > 0);
  return {
    format: 1,
    dataVersion: a.dataVersion,
    provider: a.provider,
    townHall: a.brut.townHall.level ?? a.townHallHint,
    image: a.image,
    annotations,
    ecartees: [],
    complete: annotations.length > 0,
    analyseId: a.id,
    villageZone: a.brut.villageZone ? norm(a.brut.villageZone) : null,
  };
}
