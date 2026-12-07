/**
 * Chargement de la base de données du jeu (data/game/), versionnée et sourcée.
 * Importée statiquement : la même base sert au moteur côté client (recalcul instantané)
 * et côté serveur (validation de l'analyse, /api/calcul).
 */
import meta from "@/data/game/meta.json";
import buildings from "@/data/game/buildings.json";
import research from "@/data/game/research.json";
import bonuses from "@/data/game/bonuses.json";
import type { BuildingData, Bonuses, GameData, GameMeta } from "./types";

export const GAME_DATA: GameData = {
  meta: meta as GameMeta,
  buildings: buildings as BuildingData[],
  research: research as unknown as BuildingData[],
  bonuses: bonuses as unknown as Bonuses,
};

export * from "./types";
export * from "./rules";
