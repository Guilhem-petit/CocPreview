import type { GameData } from "../game-data/types";
import { maxLevelAt } from "../game-data/rules";
import type { CatalogEntry } from "./types";

/** Catalogue transmis au modèle : bâtiments, avec le niveau max de l'HDV indiqué (sinon du jeu). */
export function catalogFor(data: GameData, th?: number): CatalogEntry[] {
  const t = th ?? data.meta.maxTownHall;
  return data.buildings
    .filter((b) => b.category !== "mur")
    .map((b) => ({ id: b.id, nameFr: b.nameFr, nameEn: b.nameEn, maxLevel: maxLevelAt(b, t) }))
    .filter((c) => c.maxLevel > 0);
}
