/**
 * Paquet de modèles du détecteur propre au site, et accès au moteur ONNX.
 *
 * Le paquet est un dossier (MODELE_DETECTION_DIR, par défaut `modeles/detecteur/`) produit par
 * `entrainement/entrainer.py` :
 *   modele.json      description (ci-dessous), mesures et version des données du jeu
 *   detection.onnx   détecteur de bâtiments (format YOLO, sortie [1, 4 + C, N])
 *   niveaux.onnx     classifieur de niveaux sur les bâtiments découpés (facultatif)
 *
 * Le moteur `onnxruntime-node` est une dépendance FACULTATIVE (≈ 300 Mo) : il n'est chargé que
 * si un paquet de modèles est présent. Sans lui, le site reste sur Claude ou la démonstration.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

export const ModeleSchema = z.object({
  format: z.literal(1),
  /** Version du paquet (date ou numéro), affichée dans les hypothèses de l'analyse. */
  version: z.string(),
  entraineLe: z.string(),
  /** Version de la base du jeu utilisée pour les étiquettes. */
  dataVersion: z.string(),
  detection: z.object({
    fichier: z.string(),
    taille: z.number().int().positive(),
    /** Classes du détecteur, dans l'ordre des sorties : identifiants de la base du jeu. */
    classes: z.array(z.string()).min(1),
    seuilScore: z.number().min(0).max(1).default(0.25),
    seuilIou: z.number().min(0).max(1).default(0.5),
  }),
  niveaux: z.object({
    fichier: z.string(),
    taille: z.number().int().positive(),
    /** Classes « idBatiment__niveau », dans l'ordre des sorties. */
    classes: z.array(z.string()).min(1),
    /** Marge ajoutée autour de chaque boîte avant découpe (part de la taille de la boîte). */
    marge: z.number().min(0).max(1).default(0.1),
  }).nullable(),
  /** Mesures sur le jeu de validation (affichées telles quelles, jamais extrapolées). */
  mesures: z.record(z.string(), z.number()).default({}),
});
export type ModeleInfo = z.infer<typeof ModeleSchema>;

export function dossierModele(): string {
  return path.resolve(/* turbopackIgnore: true */ process.env.MODELE_DETECTION_DIR || path.join(process.cwd(), "modeles", "detecteur"));
}

/** Un paquet de modèles est-il installé ? (lecture rapide, sans charger ONNX) */
export function modeleDisponible(dossier = dossierModele()): boolean {
  return existsSync(path.join(dossier, "modele.json")) && existsSync(path.join(dossier, "detection.onnx"));
}

export function lireModele(dossier = dossierModele()): ModeleInfo {
  const brut = JSON.parse(readFileSync(path.join(dossier, "modele.json"), "utf8")) as unknown;
  return ModeleSchema.parse(brut);
}

/* ---- Moteur ONNX (types minimaux : la dépendance est facultative) ---- */

export interface TenseurOnnx {
  data: Float32Array | ArrayLike<number>;
  dims: readonly number[];
}
export interface SessionOnnx {
  readonly inputNames: readonly string[];
  readonly outputNames: readonly string[];
  run(entrees: Record<string, unknown>): Promise<Record<string, TenseurOnnx>>;
}
interface ModuleOnnx {
  InferenceSession: { create(chemin: string): Promise<SessionOnnx> };
  Tensor: new (type: "float32", data: Float32Array, dims: number[]) => unknown;
}

let moteur: Promise<ModuleOnnx> | null = null;
const sessions = new Map<string, Promise<SessionOnnx>>();

/** Charge onnxruntime-node à la demande ; message clair s'il n'est pas installé. */
export function chargerMoteur(): Promise<ModuleOnnx> {
  if (!moteur) {
    const nom = "onnxruntime-node";
    moteur = (import(/* webpackIgnore: true */ /* turbopackIgnore: true */ nom) as Promise<ModuleOnnx & { default?: ModuleOnnx }>)
      .then((m) => (m.InferenceSession ? m : (m.default as ModuleOnnx)))
      .catch((e: unknown) => {
        moteur = null;
        throw new Error(`Moteur ONNX absent : installe-le avec « npm install onnxruntime-node » (${e instanceof Error ? e.message : e}).`);
      });
  }
  return moteur;
}

export function ouvrirSession(chemin: string): Promise<SessionOnnx> {
  let s = sessions.get(chemin);
  if (!s) {
    s = chargerMoteur().then((m) => m.InferenceSession.create(chemin));
    s.catch(() => sessions.delete(chemin));
    sessions.set(chemin, s);
  }
  return s;
}

/** Exécute un réseau à une entrée et une sortie. */
export async function executer(session: SessionOnnx, donnees: Float32Array, dims: number[]): Promise<TenseurOnnx> {
  const m = await chargerMoteur();
  const entree = session.inputNames[0];
  const nomSortie = session.outputNames[0];
  if (!entree || !nomSortie) throw new Error("Réseau ONNX sans entrée ou sans sortie.");
  const sorties = await session.run({ [entree]: new m.Tensor("float32", donnees, dims) });
  const t = sorties[nomSortie];
  if (!t) throw new Error(`Sortie « ${nomSortie} » absente.`);
  return t;
}
