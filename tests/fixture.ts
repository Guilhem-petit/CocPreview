/**
 * Mini base de données FICTIVE pour les tests du moteur (valeurs simples, faciles à vérifier
 * à la main). Elle ne représente pas le jeu : les vraies données sont dans data/game/.
 */
import type { BuildingData, GameData } from "@/lib/game-data/types";

const H = 3600;

function niveaux(durees: number[], ths: number[]) {
  return durees.map((seconds, i) => ({ level: i + 1, th: ths[i] ?? 1, seconds, verified: true }));
}

const canon: BuildingData = {
  id: "cannon", nameFr: "Canon", nameEn: "Cannon", category: "defense", queue: "builder",
  countByTh: { "1": 2, "3": 3 },
  // niveaux 1..4 ; le niveau 4 exige l'HDV 3
  levels: niveaux([0, 1 * H, 2 * H, 10 * H], [1, 1, 2, 3]),
};

const tour: BuildingData = {
  id: "archer_tower", nameFr: "Tour d'archers", nameEn: "Archer Tower", category: "defense", queue: "builder",
  countByTh: { "2": 1 },
  levels: niveaux([1 * H, 4 * H, 20 * H], [2, 2, 3]),
};

const heros: BuildingData = {
  id: "barbarian_king", nameFr: "Roi des barbares", nameEn: "Barbarian King", category: "heros", queue: "builder",
  countByTh: { "3": 1 },
  levels: niveaux([0, 5 * H, 5 * H], [3, 3, 3]),
};

/** Bâtiment fusionné fictif : 2 canons niveau 4 → 1 « canon double » (HDV 3). */
const canonDouble: BuildingData = {
  id: "double_cannon", nameFr: "Canon double", nameEn: "Double Cannon", category: "defense", queue: "builder",
  countByTh: { "3": 1 },
  levels: [
    { level: 1, th: 3, seconds: 6 * H, verified: true, mergeFrom: [{ id: "cannon", level: 4, count: 2 }] } as BuildingData["levels"][number],
    { level: 2, th: 3, seconds: 4 * H, verified: true },
  ],
};

const mur: BuildingData = {
  id: "wall", nameFr: "Mur", nameEn: "Wall", category: "mur", queue: "none",
  countByTh: { "2": 25 },
  levels: niveaux([0, 0, 0], [2, 2, 3]),
};

export const FIXTURE: GameData = {
  meta: {
    schemaVersion: 1, dataVersion: "test", gameUpdate: "fictif", maxTownHall: 3, updatedAt: "2026-12-07",
    sources: [], notes: ["données de test fictives"],
  },
  buildings: [canon, tour, heros, mur],
  research: [],
  bonuses: {
    goldPass: { builderTimeReduction: 0.2, labTimeReduction: 0.2, builderCostReduction: 0.2, labCostReduction: 0.2, verified: true, source: "test" },
    builderPotion: { durationHours: 1, speedMultiplier: 10, verified: true, source: "test" },
    maxBuilders: 6,
  },
};

export { H, canonDouble as FIXTURE_MERGE };
