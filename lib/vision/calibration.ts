/**
 * Calibration des scores de confiance.
 *
 * Un score affiché « 90 % » doit correspondre à 90 % de réussite MESURÉE sur des captures
 * annotées (eval/). La table `data/calibration.json` est produite par `npm run eval` :
 * pour chaque tranche de score brut, la fréquence de réussite observée et le nombre d'exemples.
 *
 * Tant qu'une tranche n'a pas assez d'exemples, le score brut est conservé et l'analyse est
 * marquée « non calibrée » : l'interface le dit au joueur.
 */
import calibrationTable from "@/data/calibration.json";

export interface CalibrationBin {
  /** Bornes du score brut [min, max[. */
  min: number;
  max: number;
  /** Fréquence de réussite mesurée dans cette tranche. */
  accuracy: number;
  /** Nombre d'exemples vérifiés. */
  n: number;
}

export interface CalibrationTable {
  provider: string;
  measuredAt: string | null;
  datasetSize: number;
  recognition: CalibrationBin[];
  level: CalibrationBin[];
}

/** Nombre minimal d'exemples par tranche pour faire confiance à la mesure. */
export const MIN_SAMPLES_PER_BIN = 30;

const TABLES = calibrationTable as unknown as CalibrationTable[];

export function tableFor(provider: string): CalibrationTable | undefined {
  return TABLES.find((t) => t.provider === provider);
}

/** true si la table couvre les scores avec assez d'exemples. */
export function isCalibrated(provider: string): boolean {
  const t = tableFor(provider);
  if (!t || t.level.length === 0 || t.recognition.length === 0) return false;
  return [...t.level, ...t.recognition].every((b) => b.n >= MIN_SAMPLES_PER_BIN);
}

function apply(bins: CalibrationBin[], raw: number): number {
  const bin = bins.find((b) => raw >= b.min && raw < b.max) ?? (raw >= 1 ? bins.at(-1) : undefined);
  if (!bin || bin.n < MIN_SAMPLES_PER_BIN) return raw;
  return bin.accuracy;
}

/** Calibre un score brut (0 à 1). null reste null. */
export function calibrate(provider: string, kind: "recognition" | "level", raw: number | null): number | null {
  if (raw === null || Number.isNaN(raw)) return null;
  const clamped = Math.min(1, Math.max(0, raw));
  const t = tableFor(provider);
  if (!t) return clamped;
  return apply(kind === "level" ? t.level : t.recognition, clamped);
}
