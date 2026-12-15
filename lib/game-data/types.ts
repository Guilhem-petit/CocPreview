/**
 * Types de la base de données du jeu (data/game/*.json).
 * Le schéma est partagé par expert-coc (qui remplit les données), le moteur de calcul
 * et la validation des résultats de l'IA. Toute évolution incrémente `schemaVersion`.
 */

/** Catégories affichées dans l'interface et utilisées pour la progression par catégorie. */
export type Category = "defense" | "ressource" | "armee" | "utilitaire" | "piege" | "heros" | "mur" | "recherche" | "familier";

/**
 * File de travail qui réalise l'amélioration :
 * - builder : occupe un ouvrier (bâtiments, et héros selon la version du jeu)
 * - lab     : laboratoire (troupes, sorts)
 * - pet     : maison des familiers
 * - none    : amélioration instantanée (murs) — limitée par les ressources, pas par le temps
 */
export type Queue = "builder" | "lab" | "pet" | "none";

export interface LevelData {
  /** Niveau atteint par cette amélioration (le niveau 1 correspond à la construction). */
  level: number;
  /** HDV minimum pour atteindre ce niveau. */
  th: number;
  /** Durée de l'amélioration qui mène à ce niveau, en secondes (sans réduction). */
  seconds: number;
  /** false si la valeur n'a pas pu être recoupée par une source fiable. */
  verified: boolean;
  costs?: Record<string, number>;
}

export interface BuildingData {
  id: string;
  nameFr: string;
  nameEn: string;
  /** Identifiant numérique du jeu (fichiers du jeu), repris par l'export des données du village. */
  gameId?: number;
  category: Category;
  queue: Queue;
  /** Nombre d'exemplaires constructibles à chaque HDV (clé = niveau d'HDV). */
  countByTh: Record<string, number>;
  levels: LevelData[];
  /** Recherches seulement : groupe d'affichage (troupe, troupe_noire, sort, sort_noir, engin, brigade, familier). */
  group?: string;
}

export interface GameMeta {
  schemaVersion: number;
  dataVersion: string;
  gameUpdate: string;
  maxTownHall: number;
  updatedAt: string;
  sources: { name: string; url: string; consultedAt: string; covers: string }[];
  notes: string[];
}

export interface Bonuses {
  goldPass: {
    builderTimeReduction: number; labTimeReduction: number;
    /** Réduction de coût des améliorations des ouvriers (remparts compris). */
    builderCostReduction: number; labCostReduction: number;
    verified: boolean; source: string; notes?: string };
  builderPotion: { durationHours: number; speedMultiplier: number; verified: boolean; source: string };
  bookOfBuilding?: { effect: string; verified: boolean; source: string };
  maxBuilders: number;
  notes?: string[];
  [key: string]: unknown;
}

/** Base de données complète, chargée une fois et passée au moteur. */
export interface GameData {
  meta: GameMeta;
  buildings: BuildingData[];
  /** Troupes, sorts, familiers (facultatif tant que les données ne sont pas disponibles). */
  research: BuildingData[];
  bonuses: Bonuses;
}
