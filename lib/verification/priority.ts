/**
 * Ordre de vérification intelligent : on présente d'abord les éléments dont une erreur
 * fausserait le plus le résultat.
 *
 * Impact attendu (en secondes) = espérance de l'écart de temps restant si l'on se trompe :
 *   Σ p(alternative) × |reste(alternative) − reste(niveau estimé)|
 * pondérée par la probabilité que le TYPE soit correct (sinon tout le reste est faux).
 * Sans alternatives connues, on suppose une erreur d'un niveau dans un sens ou dans l'autre.
 *
 * Ordre final : gris (inconnus) → éléments non verts par impact décroissant → verts.
 */
import type { GameData } from "../game-data/types";
import { findBuilding, maxLevelAt, secondsBetween } from "../game-data/rules";
import { reliabilityOf, type Reliability } from "./thresholds";

export interface LevelCandidate {
  level: number;
  /** Probabilité calibrée (0 à 1) ; null si le modèle ne la fournit pas. */
  confidence: number | null;
}

export interface VerificationItem {
  uid: string;
  buildingId: string | null;
  recognitionConfidence: number | null;
  level: number | null;
  levelConfidence: number | null;
  alternatives: LevelCandidate[];
  /** Déjà confirmé par le joueur : sort de la file de vérification. */
  confirmed: boolean;
}

export interface PrioritizedItem extends VerificationItem {
  reliability: Reliability;
  /** Écart de temps attendu en cas d'erreur, en secondes (utile pour l'affichage). */
  impactSeconds: number;
  /** Temps restant si le niveau estimé est juste. */
  remainingSeconds: number;
  rank: number;
}

/** Temps restant (sans réduction) d'un bâtiment depuis un niveau donné jusqu'au max de l'HDV. */
export function remainingFrom(data: GameData, buildingId: string, level: number, th: number): number {
  const b = findBuilding(data, buildingId);
  if (!b) return 0;
  return secondsBetween(b, Math.max(0, level), maxLevelAt(b, th));
}

/** Impact attendu d'une erreur sur cet élément. */
export function expectedImpact(data: GameData, item: VerificationItem, th: number): number {
  if (!item.buildingId) return Number.POSITIVE_INFINITY; // non reconnu : impact inconnu, à traiter en premier
  const b = findBuilding(data, item.buildingId);
  if (!b) return Number.POSITIVE_INFINITY;
  const max = maxLevelAt(b, th);

  if (item.level === null) {
    // Niveau inconnu : l'écart possible va de « déjà maxé » à « niveau 1 ».
    return remainingFrom(data, b.id, 1, th);
  }

  const base = remainingFrom(data, b.id, item.level, th);
  const pType = item.recognitionConfidence ?? 0.5;
  const alts = item.alternatives.filter((a) => a.level !== item.level && a.level >= 0 && a.level <= max);
  let levelImpact: number;
  if (alts.length > 0 && alts.some((a) => a.confidence !== null)) {
    levelImpact = alts.reduce((s, a) => s + (a.confidence ?? 0) * Math.abs(remainingFrom(data, b.id, a.level, th) - base), 0);
  } else {
    // Pas d'alternatives chiffrées : erreur d'un niveau, probabilité = 1 − confiance du niveau.
    const pErr = 1 - (item.levelConfidence ?? 0.5);
    const up = Math.abs(remainingFrom(data, b.id, item.level + 1, th) - base);
    const down = item.level > 0 ? Math.abs(remainingFrom(data, b.id, item.level - 1, th) - base) : up;
    levelImpact = pErr * (up + down) / 2;
  }
  // Si le type est faux, l'erreur porte sur tout le temps restant de ce bâtiment.
  return pType * levelImpact + (1 - pType) * base;
}

const GROUP: Record<Reliability, number> = { gris: 0, rouge: 1, orange: 1, vert: 2 };

/** Trie les éléments à vérifier ; les éléments confirmés passent à la fin. */
export function prioritize(data: GameData, items: VerificationItem[], th: number): PrioritizedItem[] {
  const enriched = items.map((it) => {
    const reliability = it.buildingId === null ? "gris" : reliabilityOf(it.level === null ? null : it.levelConfidence);
    return {
      ...it,
      reliability,
      impactSeconds: expectedImpact(data, it, th),
      remainingSeconds: it.buildingId && it.level !== null ? remainingFrom(data, it.buildingId, it.level, th) : 0,
      rank: 0,
    } satisfies PrioritizedItem;
  });

  enriched.sort((a, b) => {
    if (a.confirmed !== b.confirmed) return a.confirmed ? 1 : -1;
    // Un type de bâtiment incertain (< seuil orange) est traité comme prioritaire.
    const ga = Math.min(GROUP[a.reliability], (a.recognitionConfidence ?? 0) < 0.65 ? 1 : 2);
    const gb = Math.min(GROUP[b.reliability], (b.recognitionConfidence ?? 0) < 0.65 ? 1 : 2);
    if (ga !== gb) return ga - gb;
    if (b.impactSeconds !== a.impactSeconds) return b.impactSeconds - a.impactSeconds;
    return (a.levelConfidence ?? 0) - (b.levelConfidence ?? 0);
  });
  enriched.forEach((e, i) => (e.rank = i + 1));
  return enriched;
}
