/**
 * Coût estimé d'une analyse payante, à partir des jetons réellement consommés.
 * Prix publics en dollars par million de jetons (vérifiés le 2026-12-07) ; ESTIMATION :
 * la facture fait foi (console.anthropic.com → Usage). Modèle inconnu → coût null.
 */
import type { Consommation } from "./types";

interface Tarif { entree: number; sortie: number; lectureCache: number; ecritureCache: number }

const TARIFS: [prefixe: string, tarif: Tarif][] = [
  ["claude-opus-5-5", { entree: 4, sortie: 20, lectureCache: 0.2, ecritureCache: 5 }],
  ["claude-sonnet-5-5", { entree: 2, sortie: 10, lectureCache: 0.1, ecritureCache: 2.5 }],
  ["claude-haiku-5-5", { entree: 0.1, sortie: 0.5, lectureCache: 0.01, ecritureCache: 0.125 }],
  ["claude-opus-5", { entree: 5, sortie: 25, lectureCache: 0.5, ecritureCache: 6.25 }],
];

export function coutEstime(c: Consommation): number | null {
  // Le préfixe le plus long d'abord (« claude-opus-5-5 » avant « claude-opus-5 »).
  const t = [...TARIFS].sort((a, b) => b[0].length - a[0].length).find(([p]) => c.model.startsWith(p))?.[1];
  if (!t) return null;
  const m = 1_000_000;
  return (c.inputTokens * t.entree + c.outputTokens * t.sortie
    + c.cacheReadTokens * t.lectureCache + c.cacheWriteTokens * t.ecritureCache) / m;
}
