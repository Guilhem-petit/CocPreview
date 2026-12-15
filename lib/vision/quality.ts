/**
 * Contrôle qualité de la capture, exécuté dans le navigateur avant l'envoi.
 * Avertit sans bloquer : le joueur décide.
 *
 * Netteté : variance du laplacien sur l'image en niveaux de gris (une image floue a peu de
 * contours nets, donc une faible variance). Le seuil est une valeur de départ à ajuster sur
 * le jeu de captures annotées.
 */
export const QUALITY_THRESHOLDS = {
  /** En dessous, la capture est probablement trop petite pour lire les niveaux. */
  minShortEdge: 600,
  /** En dessous, la capture est probablement floue (à calibrer sur eval/). */
  minSharpness: 60,
} as const;

export interface QualityReport {
  width: number;
  height: number;
  sharpness: number;
  issues: string[];
}

/** Variance du laplacien (noyau 4-voisins) sur une image en niveaux de gris. */
export function laplacianVariance(gray: Float32Array | number[], width: number, height: number): number {
  let sum = 0;
  let sumSq = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const v = 4 * (gray[i] ?? 0) - (gray[i - 1] ?? 0) - (gray[i + 1] ?? 0) - (gray[i - width] ?? 0) - (gray[i + width] ?? 0);
      sum += v;
      sumSq += v * v;
      n++;
    }
  }
  if (n === 0) return 0;
  const mean = sum / n;
  return sumSq / n - mean * mean;
}

/** Convertit des pixels RGBA (ImageData.data) en niveaux de gris. */
export function toGray(rgba: Uint8ClampedArray | number[]): Float32Array {
  const out = new Float32Array(rgba.length / 4);
  for (let i = 0; i < out.length; i++) {
    out[i] = 0.299 * (rgba[i * 4] ?? 0) + 0.587 * (rgba[i * 4 + 1] ?? 0) + 0.114 * (rgba[i * 4 + 2] ?? 0);
  }
  return out;
}

export function assessQuality(width: number, height: number, sharpness: number): QualityReport {
  const issues: string[] = [];
  if (Math.min(width, height) < QUALITY_THRESHOLDS.minShortEdge)
    issues.push(`Image petite (${width} × ${height} px) : les niveaux risquent d'être illisibles. Utilise une capture d'écran plutôt qu'une image réduite.`);
  if (sharpness < QUALITY_THRESHOLDS.minSharpness)
    issues.push("Image peu nette : les détails des bâtiments risquent d'être mal lus. Évite les photos d'écran et les captures compressées.");
  if (width < height)
    issues.push("Capture en mode portrait : en paysage, le village entier tient mieux à l'écran.");
  return { width, height, sharpness, issues };
}
