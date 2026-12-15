/**
 * Tag joueur et recherches (troupes, sorts, engins, brigades, familiers) d'un HDV.
 * L'import par tag (API officielle) a été retiré le 2026-12-15 au profit de l'export des
 * données du village (lib/export-jeu.ts), qui donne aussi les bâtiments.
 */
import type { BuildingData, GameData } from "./game-data/types";
import { countAt, maxLevelAt } from "./game-data/rules";
import type { ItemState } from "./session";

/** Tag joueur : # puis 3 à 12 caractères de l'alphabet des tags Supercell. */
export const TAG_JOUEUR = /^#?[0289PYLQGRJCUV]{3,12}$/i;

export function normaliserTag(tag: string): string | null {
  const t = tag.trim().toUpperCase().replace(/^#?/, "#").replace(/O/g, "0");
  return TAG_JOUEUR.test(t) ? t : null;
}

/** Troupes, sorts, engins, brigades et familiers à renseigner à cet HDV (au moins un niveau de recherche). */
export function recherchesDe(data: GameData, th: number, queue?: "lab" | "pet"): BuildingData[] {
  return data.research.filter((r) => (!queue || r.queue === queue) && countAt(r, th) > 0 && maxLevelAt(r, th) > 1);
}

export const uidRecherche = (id: string) => `r:${id}`;

/**
 * Aligne les recherches de la session sur l'HDV : garde les niveaux saisis des recherches encore
 * débloquées, ajoute (niveau à saisir) celles des files comptées par le joueur.
 */
export function synchroniserRecherches(data: GameData, th: number, items: ItemState[], scope: { lab: boolean; pets: boolean }): ItemState[] {
  const ids = new Set(data.research.map((r) => r.id));
  const batiments = items.filter((i) => !i.buildingId || !ids.has(i.buildingId));
  const existants = new Map(items.filter((i) => i.buildingId && ids.has(i.buildingId)).map((i) => [i.buildingId!, i]));
  const out: ItemState[] = [];
  for (const r of recherchesDe(data, th)) {
    const e = existants.get(r.id);
    const compte = r.queue === "lab" ? scope.lab : scope.pets;
    if (e) out.push(e);
    else if (compte) out.push({ uid: uidRecherche(r.id), buildingId: r.id, level: null, confirmed: false, manual: true });
  }
  return [...batiments, ...out];
}
