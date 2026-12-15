/**
 * Stockage des contributions (serveur uniquement) : un dossier par instance, DATASET_DIR
 * (par défaut `.data/dataset/`, ignoré par git). Chaque contribution = l'image + un JSON.
 * Le joueur reçoit un code de suppression ; seul son empreinte (SHA-256) est conservée.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { ContributionSchema, type Contribution } from "./contribution";

export const EXTENSIONS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
export type TypeImage = keyof typeof EXTENSIONS;

export interface ContributionStockee {
  id: string;
  recueLe: string;
  fichierImage: string;
  contribution: Contribution;
  jetonHash: string;
}

export function collecteActive(env: Record<string, string | undefined> = process.env): boolean {
  return env.COLLECTE_CONTRIBUTIONS !== "0";
}

export function dossierDataset(): string {
  return path.resolve(/* turbopackIgnore: true */ process.env.DATASET_DIR || path.join(process.cwd(), ".data", "dataset"));
}

const dossierContributions = (racine: string) => path.join(racine, "contributions");
const ID = /^[0-9a-z]{8,40}$/;
const empreinte = (jeton: string) => createHash("sha256").update(jeton).digest("hex");

export async function enregistrerContribution(image: Buffer, type: TypeImage, contribution: Contribution,
  racine = dossierDataset()): Promise<{ id: string; jeton: string }> {
  const dossier = dossierContributions(racine);
  await mkdir(dossier, { recursive: true });
  const id = `${Date.now().toString(36)}${randomBytes(6).toString("hex")}`;
  const jeton = randomBytes(18).toString("base64url");
  const fichierImage = `${id}.${EXTENSIONS[type]}`;
  const fiche: ContributionStockee = { id, recueLe: new Date().toISOString(), fichierImage, contribution, jetonHash: empreinte(jeton) };
  await writeFile(path.join(dossier, fichierImage), image, { flag: "wx" });
  await writeFile(path.join(dossier, `${id}.json`), JSON.stringify(fiche, null, 2), { flag: "wx" });
  return { id, jeton };
}

/** Supprime une contribution si le code correspond. false si inconnue ou code faux. */
export async function supprimerContribution(id: string, jeton: string, racine = dossierDataset()): Promise<boolean> {
  if (!ID.test(id)) return false;
  const dossier = dossierContributions(racine);
  let fiche: ContributionStockee;
  try {
    fiche = JSON.parse(await readFile(path.join(dossier, `${id}.json`), "utf8")) as ContributionStockee;
  } catch {
    return false;
  }
  const a = Buffer.from(fiche.jetonHash, "hex");
  const b = Buffer.from(empreinte(jeton), "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  await rm(path.join(dossier, path.basename(fiche.fichierImage)), { force: true });
  await rm(path.join(dossier, `${id}.json`), { force: true });
  return true;
}

/** Toutes les contributions valides (pour l'export et l'évaluation). */
export async function listerContributions(racine = dossierDataset(), dossier = dossierContributions(racine)):
  Promise<(ContributionStockee & { cheminImage: string })[]> {
  let fichiers: string[];
  try {
    fichiers = await readdir(/* turbopackIgnore: true */ dossier);
  } catch {
    return [];
  }
  const sortie: (ContributionStockee & { cheminImage: string })[] = [];
  for (const f of fichiers.filter((x) => x.endsWith(".json")).sort()) {
    try {
      const fiche = JSON.parse(await readFile(path.join(dossier, f), "utf8")) as ContributionStockee;
      const contribution = ContributionSchema.parse(fiche.contribution);
      sortie.push({ ...fiche, contribution, cheminImage: path.join(dossier, path.basename(fiche.fichierImage)) });
    } catch {
      console.warn(`[dataset] fiche illisible ignorée : ${f}`);
    }
  }
  return sortie;
}

/** Découpage stable entraînement / validation (15 %) à partir de l'identifiant. */
export function partition(id: string, partValidation = 0.15): "train" | "val" {
  const h = createHash("sha256").update(id).digest().readUInt32BE(0) / 0xffffffff;
  return h < partValidation ? "val" : "train";
}
