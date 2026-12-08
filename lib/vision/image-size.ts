/**
 * Taille à laquelle le modèle de vision traite une image (portage de la règle documentée
 * par Anthropic, skill claude-api : shared/vision-coordinates.md).
 *
 * On redimensionne l'image AVANT l'envoi à cette taille : les coordonnées renvoyées par le
 * modèle correspondent alors exactement à l'image envoyée, sans conversion hasardeuse.
 * Modèles Claude 4.7 et suivants : côté long ≤ 2576 px et ≤ 4784 jetons visuels (28 × 28 px).
 */
export const VISION_LIMITS = { maxEdge: 2576, maxTokens: 4784 } as const;

/** Arrondi « au pair le plus proche » pour les moitiés exactes, comme l'API. */
function roundHalfEven(v: number): number {
  const f = Math.floor(v);
  const diff = v - f;
  if (diff > 0.5) return f + 1;
  if (diff < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}

function fits(w: number, h: number, maxEdge: number, maxTokens: number): boolean {
  return Math.ceil(w / 28) * 28 <= maxEdge && Math.ceil(h / 28) * 28 <= maxEdge
    && Math.ceil(w / 28) * Math.ceil(h / 28) <= maxTokens;
}

export function resizedSize(width: number, height: number, maxEdge: number = VISION_LIMITS.maxEdge,
  maxTokens: number = VISION_LIMITS.maxTokens): { width: number; height: number } {
  if (fits(width, height, maxEdge, maxTokens)) return { width, height };
  if (height > width) {
    const r = resizedSize(height, width, maxEdge, maxTokens);
    return { width: r.height, height: r.width };
  }
  const aspect = width / height;
  let lo = 1;
  let hi = width;
  while (lo + 1 < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (fits(mid, Math.max(roundHalfEven(mid / aspect), 1), maxEdge, maxTokens)) lo = mid;
    else hi = mid;
  }
  return { width: lo, height: Math.max(roundHalfEven(lo / aspect), 1) };
}
