/**
 * Seuils visuels de fiabilité (valeurs initiales du cahier des charges, à ajuster après tests
 * sur des captures annotées : voir eval/ et lib/vision/calibration.ts).
 */
export const THRESHOLDS = {
  /** ≥ 90 % : niveau probablement correct, prévalidé mais modifiable. */
  green: 0.9,
  /** 65 à 89 % : vérification conseillée. En dessous : vérification prioritaire. */
  orange: 0.65,
} as const;

export type Reliability = "vert" | "orange" | "rouge" | "gris";

/** Libellés toujours affichés à côté de la couleur (la couleur n'est jamais seule). */
export const RELIABILITY_LABEL: Record<Reliability, string> = {
  vert: "Sûr",
  orange: "À vérifier",
  rouge: "Prioritaire",
  gris: "Inconnu",
};

/** Classe un score de confiance (0 à 1) ; null = bâtiment non reconnu ou niveau inconnu. */
export function reliabilityOf(confidence: number | null | undefined): Reliability {
  if (confidence === null || confidence === undefined || Number.isNaN(confidence)) return "gris";
  if (confidence >= THRESHOLDS.green) return "vert";
  if (confidence >= THRESHOLDS.orange) return "orange";
  return "rouge";
}
