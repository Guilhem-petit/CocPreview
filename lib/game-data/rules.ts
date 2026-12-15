/**
 * Règles dérivées de la base de données : niveaux maximums par HDV, nombre d'exemplaires,
 * durées restantes. Fonctions pures, sans accès disque, utilisables côté client et serveur.
 */
import type { BuildingData, GameData, LevelData } from "./types";

/** Recherche un bâtiment (ou une recherche) par identifiant. */
export function findBuilding(data: GameData, id: string): BuildingData | undefined {
  return data.buildings.find((b) => b.id === id) ?? data.research.find((b) => b.id === id);
}

/** Niveaux triés par ordre croissant (la base est censée l'être, on ne le suppose pas). */
export function sortedLevels(b: BuildingData): LevelData[] {
  return [...b.levels].sort((a, c) => a.level - c.level);
}

/** Identifiant de l'Hôtel de Ville dans la base. */
export const TOWN_HALL_ID = "town_hall";

/**
 * Niveau maximum autorisé pour ce bâtiment à cet HDV (0 si pas encore débloqué).
 * Cas particulier : l'Hôtel de Ville lui-même. Ses niveaux portent l'HDV depuis lequel on lance
 * l'amélioration (niveau N ⇐ HDV N−1) ; « maxer son HDV » ne comprend pas le passage à l'HDV suivant.
 */
export function maxLevelAt(b: BuildingData, th: number): number {
  if (b.id === TOWN_HALL_ID) return Math.min(th, Math.max(0, ...b.levels.map((l) => l.level)));
  let max = 0;
  for (const l of b.levels) if (l.th <= th && l.level > max) max = l.level;
  return max;
}

/** Nombre d'exemplaires autorisés à cet HDV (0 si absent). */
export function countAt(b: BuildingData, th: number): number {
  // countByTh peut ne lister que les HDV où le nombre change : on prend la dernière valeur ≤ th.
  let count = 0;
  let best = -1;
  for (const [k, v] of Object.entries(b.countByTh)) {
    const t = Number(k);
    if (t <= th && t > best) {
      best = t;
      count = v;
    }
  }
  return count;
}

/**
 * Durées (secondes, sans réduction) des améliorations restantes, de `from` (exclu) à `to` (inclus).
 * `from = 0` signifie « pas encore construit » : la construction (niveau 1) est incluse.
 */
export function upgradeSteps(b: BuildingData, from: number, to: number): LevelData[] {
  return sortedLevels(b).filter((l) => l.level > from && l.level <= to);
}

/** Somme des durées entre deux niveaux. */
export function secondsBetween(b: BuildingData, from: number, to: number): number {
  return upgradeSteps(b, from, to).reduce((s, l) => s + l.seconds, 0);
}

export interface MergeSource {
  id: string;
  /** Niveau que doit atteindre chaque bâtiment source avant la fusion. */
  level: number;
  count: number;
}

/**
 * Recette de fusion d'un bâtiment construit par fusion (ex. Tour multi-archères = 2 Tours
 * d'archères au niveau max), si son niveau 1 est une fusion débloquée à cet HDV.
 */
export function mergeRecipe(b: BuildingData, th: number): MergeSource[] | null {
  const l1 = b.levels.find((l) => l.level === 1) as (LevelData & { mergeFrom?: MergeSource[] }) | undefined;
  if (!l1?.mergeFrom?.length || l1.th > th) return null;
  return l1.mergeFrom;
}

/**
 * Nombre d'exemplaires de chaque bâtiment SOURCE déjà absorbés par des fusions faites :
 * fusions de niveau 1 présentes dans le village, et fusions dans l'Hôtel de Ville
 * (ex. Aigle artilleur absorbé par l'HDV 17).
 */
export function consumedByMerges(data: GameData, th: number, present: Map<string, number>): Map<string, number> {
  const consumed = new Map<string, number>();
  const add = (id: string, n: number) => consumed.set(id, (consumed.get(id) ?? 0) + n);
  for (const b of data.buildings) {
    const recipe = mergeRecipe(b, th);
    if (recipe) for (const s of recipe) add(s.id, s.count * (present.get(b.id) ?? 0));
    if (b.id === TOWN_HALL_ID) {
      for (const l of b.levels as (LevelData & { mergeFrom?: MergeSource[] })[]) {
        if (l.level > 1 && l.level <= th && l.mergeFrom) for (const s of l.mergeFrom) add(s.id, s.count);
      }
    }
  }
  return consumed;
}

/** Liste des bâtiments disponibles à cet HDV, avec maximum et nombre d'exemplaires. */
export function buildingsForTownHall(data: GameData, th: number) {
  return data.buildings
    .map((b) => ({ building: b, maxLevel: maxLevelAt(b, th), count: countAt(b, th) }))
    .filter((x) => x.maxLevel > 0 && x.count > 0);
}
