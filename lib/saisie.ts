/**
 * Saisie manuelle (version gratuite, sans IA) : le joueur choisit son HDV, le site liste
 * exactement les bâtiments et le nombre d'exemplaires de cet HDV, le joueur saisit les niveaux.
 *
 * Fusions (Tour multi-archères, Canon à ricochet…) : le joueur indique combien sont déjà
 * construites ; les bâtiments sources absorbés sont retirés de la liste, et les fusions restantes
 * sont comptées par le moteur (elles démarrent quand les sources sont au niveau requis).
 */
import { DEFAULT_SETTINGS } from "./engine/simulate";
import type { BuildingData, Category, GameData } from "./game-data/types";
import { countAt, consumedByMerges, maxLevelAt, mergeRecipe, TOWN_HALL_ID } from "./game-data/rules";
import type { ItemState, Session } from "./session";
import { synchroniserRecherches } from "./profil";

/** Ordre d'affichage des catégories dans le formulaire. */
export const ORDRE_CATEGORIES: Category[] = ["defense", "heros", "armee", "ressource", "utilitaire", "piege"];

export interface LigneSaisie {
  building: BuildingData;
  max: number;
  /** Exemplaires attendus (pour une fusion : exemplaires possibles à cet HDV). */
  attendus: number;
  /** Bâtiment construit par fusion : le joueur choisit combien il en a déjà. */
  fusion: boolean;
  items: ItemState[];
}

/** Bâtiments concernés par la saisie : tout sauf les murs (sans durée) et l'HDV (fixé par le choix). */
function saisissables(data: GameData, th: number): BuildingData[] {
  return data.buildings.filter((b) => b.category !== "mur" && b.id !== TOWN_HALL_ID
    && countAt(b, th) > 0 && maxLevelAt(b, th) > 0);
}

/** Nombre d'exemplaires attendus de chaque bâtiment, compte tenu des fusions déjà faites. */
export function exemplairesAttendus(data: GameData, th: number, items: ItemState[]): Map<string, number> {
  const present = new Map<string, number>();
  for (const i of items) if (i.buildingId) present.set(i.buildingId, (present.get(i.buildingId) ?? 0) + 1);
  const consomme = consumedByMerges(data, th, present);
  const out = new Map<string, number>();
  for (const b of saisissables(data, th)) {
    out.set(b.id, mergeRecipe(b, th) ? countAt(b, th) : Math.max(0, countAt(b, th) - (consomme.get(b.id) ?? 0)));
  }
  return out;
}

/**
 * Aligne la liste des exemplaires sur l'HDV : ajoute les manquants (niveau à saisir), retire
 * les surplus, garde les niveaux déjà saisis. Les fusions gardent le nombre choisi (borné).
 */
export function synchroniser(data: GameData, th: number, items: ItemState[],
  scope: { lab: boolean; pets: boolean } = { lab: false, pets: false }): ItemState[] {
  const attendus = exemplairesAttendus(data, th, items);
  const out: ItemState[] = [{ uid: "hdv", buildingId: TOWN_HALL_ID, level: th, confirmed: true, manual: true }];
  for (const b of saisissables(data, th)) {
    const existants = items.filter((i) => i.buildingId === b.id);
    const cible = mergeRecipe(b, th) ? Math.min(existants.length, countAt(b, th)) : attendus.get(b.id) ?? 0;
    for (let k = 0; k < cible; k++) {
      out.push(existants[k] ?? { uid: `${b.id}:${k + 1}`, buildingId: b.id, level: null, confirmed: false, manual: true });
    }
  }
  // Troupes, sorts, engins, brigades, familiers : gardés, et ajoutés si le joueur les compte.
  const recherches = new Set(data.research.map((r) => r.id));
  return synchroniserRecherches(data, th, [...out, ...items.filter((i) => i.buildingId && recherches.has(i.buildingId))], scope);
}

/** Lignes du formulaire, groupées par catégorie. */
export function lignesSaisie(data: GameData, th: number, items: ItemState[]): Map<Category, LigneSaisie[]> {
  const groupes = new Map<Category, LigneSaisie[]>();
  for (const b of saisissables(data, th)) {
    const fusion = mergeRecipe(b, th) !== null;
    const ligne: LigneSaisie = {
      building: b,
      max: maxLevelAt(b, th),
      attendus: fusion ? countAt(b, th) : items.filter((i) => i.buildingId === b.id).length,
      fusion,
      items: items.filter((i) => i.buildingId === b.id),
    };
    if (!fusion && ligne.attendus === 0) continue; // entièrement absorbé par les fusions
    groupes.set(b.category, [...(groupes.get(b.category) ?? []), ligne]);
  }
  return groupes;
}

/** Nouvelle session en saisie manuelle pour cet HDV. */
export function newManualSession(data: GameData, th: number): Session {
  return {
    version: 1,
    mode: "manuel",
    createdAt: new Date().toISOString(),
    imageUrl: null,
    imageSize: { width: 1, height: 1 },
    analysis: {
      provider: "saisie manuelle",
      isDemo: false,
      calibrated: false,
      calibrationNote: "Niveaux saisis par le joueur : aucune analyse d'image n'a été utilisée.",
      townHall: { level: th, confidence: null, needsConfirmation: false },
      detections: [],
      missing: [],
      imageIssues: [],
      warnings: [],
      dataVersion: data.meta.dataVersion,
    },
    townHall: th,
    townHallConfirmed: true,
    items: synchroniser(data, th, []),
    settings: structuredClone(DEFAULT_SETTINGS),
  };
}

/** Cases que le joueur doit remplir : les bâtiments, et les recherches des files qu'il compte. */
export function aRenseigner(data: GameData, s: Session): ItemState[] {
  return s.items.filter((i) => {
    if (!i.buildingId || i.buildingId === TOWN_HALL_ID || i.ignored) return false;
    const r = data.research.find((x) => x.id === i.buildingId);
    if (!r) return true;
    return r.queue === "lab" ? s.settings.scope.lab : s.settings.scope.pets;
  });
}
