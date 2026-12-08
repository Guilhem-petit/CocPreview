/**
 * Contrat entre les fournisseurs de vision et le reste du site.
 *
 * Un fournisseur (Claude, démo, futur détecteur entraîné) renvoie une `RawAnalysis` :
 * des détections BRUTES, avec des scores tels que le modèle les donne. Le site ne les affiche
 * jamais telles quelles : `postprocess.ts` les valide, les calibre et vérifie leur cohérence
 * avec l'HDV pour produire une `AnalysisResult`.
 *
 * Changer de modèle = écrire un nouveau fournisseur qui respecte ce schéma. Rien d'autre.
 */
import { z } from "zod";

/** Boîte englobante en pixels de l'image analysée (origine en haut à gauche). */
export const BoxSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});

export const RawDetectionSchema = z.object({
  /** Identifiant de la base de données du jeu, ou null si le type n'est pas reconnu. */
  buildingId: z.string().nullable(),
  /** Ce que le modèle voit, en clair (utile quand buildingId est null). */
  label: z.string(),
  box: BoxSchema,
  /** Confiance que le TYPE est correct (0 à 1). */
  recognitionConfidence: z.number(),
  /** Niveau estimé ; null si masqué, flou, trop petit ou indiscernable. Jamais deviné. */
  level: z.number().int().nullable(),
  /** Confiance que le NIVEAU est correct (0 à 1) ; null si level est null. */
  levelConfidence: z.number().nullable(),
  /** Autres niveaux plausibles, du plus au moins probable (au plus 2). */
  alternatives: z.array(z.object({ level: z.number().int(), confidence: z.number() })),
  /** Raison d'un doute (masqué par un menu, en construction, trop petit…). */
  note: z.string().nullable(),
});

/** Ce que le modèle renvoie (sortie structurée de Claude). */
export const ModelAnalysisSchema = z.object({
  /** Est-ce bien le village principal ? */
  isHomeVillage: z.boolean(),
  townHall: z.object({ level: z.number().int().nullable(), confidence: z.number().nullable() }),
  /**
   * Zone constructible du village (le losange où l'on peut poser des bâtiments), en pixels ;
   * tout ce qui est dehors (arbres, rochers, décor) est ignoré. null si elle n'est pas visible.
   */
  villageZone: BoxSchema.nullable(),
  detections: z.array(RawDetectionSchema),
  /** Problèmes de capture constatés (flou, zoom insuffisant, menus ouverts…), en français. */
  imageIssues: z.array(z.string()),
});

/** Consommation d'une analyse payante (pour suivre le budget). */
export const ConsommationSchema = z.object({
  model: z.string(),
  inputTokens: z.number(),
  outputTokens: z.number(),
  cacheReadTokens: z.number(),
  cacheWriteTokens: z.number(),
});

/** Sortie brute d'un fournisseur : celle du modèle, zone facultative, consommation éventuelle. */
export const RawAnalysisSchema = ModelAnalysisSchema.extend({
  villageZone: BoxSchema.nullable().optional(),
  consommation: ConsommationSchema.optional(),
});

export type Box = z.infer<typeof BoxSchema>;
export type RawDetection = z.infer<typeof RawDetectionSchema>;
export type RawAnalysis = z.infer<typeof RawAnalysisSchema>;
export type Consommation = z.infer<typeof ConsommationSchema>;

export interface VisionInput {
  image: Buffer;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  /** Dimensions de l'image reçue (côté long ≤ 4096 px) : le repère des boîtes renvoyées. */
  width: number;
  height: number;
  /** HDV déclaré par le joueur ou lu via l'API officielle, s'il est connu. */
  townHallHint?: number;
  /** Zone du village cadrée par le joueur, en pixels de l'image : l'analyse s'y limite. */
  zone?: Box;
}

export interface VisionProvider {
  /** Identifiant stable (affiché dans les hypothèses et enregistré avec l'analyse). */
  readonly id: string;
  /** true si le fournisseur produit des données fictives (mode démonstration). */
  readonly isDemo: boolean;
  analyze(input: VisionInput, buildingCatalog: CatalogEntry[]): Promise<RawAnalysis>;
}

/** Ce que le fournisseur doit savoir des bâtiments possibles. */
export interface CatalogEntry {
  id: string;
  nameFr: string;
  nameEn: string;
  maxLevel: number;
}

/** Détection après validation, calibration et contrôle de cohérence. */
export interface Detection {
  uid: string;
  buildingId: string | null;
  label: string;
  /** Boîte normalisée (0 à 1) pour l'affichage sur n'importe quelle taille d'image. */
  box: Box;
  recognitionConfidence: number | null;
  level: number | null;
  levelConfidence: number | null;
  alternatives: { level: number; confidence: number | null }[];
  /** Pourquoi le niveau est douteux ou a été retiré (incohérence HDV, etc.). */
  flags: string[];
  note: string | null;
}

export interface AnalysisResult {
  provider: string;
  isDemo: boolean;
  /** Les scores affichés sont-ils calibrés sur des mesures réelles ? */
  calibrated: boolean;
  calibrationNote: string;
  townHall: { level: number | null; confidence: number | null; needsConfirmation: boolean };
  detections: Detection[];
  /** Exemplaires attendus à cet HDV mais non détectés. */
  missing: { buildingId: string; nameFr: string; count: number }[];
  imageIssues: string[];
  warnings: string[];
  dataVersion: string;
  /** Zone constructible du village, normalisée (0 à 1) ; null si inconnue. */
  villageZone?: Box | null;
  /** Identifiant de l'analyse brute archivée sur le serveur (entraînement du détecteur). */
  archiveId?: string;
  /** Coût estimé d'une analyse payante. */
  cout?: { model: string; dollars: number | null; inputTokens: number; outputTokens: number };
}
