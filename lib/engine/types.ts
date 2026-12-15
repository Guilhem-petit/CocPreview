/** Types d'entrée et de sortie du moteur de calcul. */
import type { Category, Queue } from "../game-data/types";

/** Origine d'un niveau : il n'est jamais affiché sans source. */
/** « export » : export des données du village copié depuis les réglages du jeu. */
export type LevelSource = "ia" | "joueur" | "api" | "export";

/** Un exemplaire de bâtiment dans le village du joueur (ex. le 3e canon). */
export interface BuildingInstance {
  uid: string;
  buildingId: string;
  /** Niveau actuel ; null = inconnu (masqué, flou, non identifiable). 0 = pas encore construit. */
  level: number | null;
  source: LevelSource;
  /** true si le joueur a confirmé ou saisi ce niveau, ou s'il vient de l'API officielle. */
  confirmed: boolean;
  /**
   * Amélioration vers le niveau suivant déjà en cours : secondes restantes (export du jeu).
   * Remplace la durée complète de ce niveau-là.
   */
  remainingSeconds?: number;
}

export interface Scope {
  /**
   * Bâtiments (défenses, ressources, armée, utilitaires, pièges). Toujours inclus dans les réglages
   * du joueur ; false seulement pour les calculs internes « une seule catégorie ».
   */
  buildings: boolean;
  heroes: boolean;
  /** Laboratoire : troupes et sorts. */
  lab: boolean;
  pets: boolean;
  /** Murs : comptés mais sans durée (amélioration instantanée, limitée par les ressources). */
  walls: boolean;
}

export interface EngineSettings {
  /** Nombre d'ouvriers disponibles (2 à 6). */
  builders: number;
  goldPass: boolean;
  /** Potions d'ouvrier que le joueur prévoit d'utiliser. */
  builderPotions: number;
  /** Livres de construction que le joueur prévoit d'utiliser. */
  booksOfBuilding: number;
  /**
   * Part du temps où les ouvriers travaillent réellement (1 = jamais inactifs).
   * Couvre le sommeil, le manque de ressources, les oublis.
   */
  activity: number;
  scope: Scope;
}

export interface UpgradeJob {
  instanceUid: string;
  buildingId: string;
  category: Category;
  queue: Queue;
  fromLevel: number;
  toLevel: number;
  /** Durée réelle après réductions (Pass Or, livres). */
  seconds: number;
  /** Durée sans réduction, pour l'affichage. */
  baseSeconds: number;
}

export interface QueueResult {
  /** Durée totale de la file (makespan) en secondes, avant potions et activité. */
  makespan: number;
  /** Travail total (somme des durées). */
  work: number;
  /** Borne basse théorique : max(chaîne la plus longue, travail ÷ nombre de travailleurs). */
  lowerBound: number;
  /** Chemin critique : la plus longue suite d'améliorations qui doivent se faire l'une après l'autre. */
  criticalPath: number;
  /** Exemplaire (uid) au début de ce chemin critique. */
  criticalChain: string | null;
  workers: number;
  jobs: number;
}

export interface CategoryProgress {
  category: Category;
  /** Secondes déjà « investies » (niveaux atteints) et secondes totales jusqu'au maximum. */
  doneSeconds: number;
  totalSeconds: number;
  remainingUpgrades: number;
}

export interface EngineResult {
  /** Temps estimé restant, en secondes, toutes files confondues. */
  totalSeconds: number;
  /** Détail par file. */
  queues: Partial<Record<Queue, QueueResult>>;
  remainingUpgrades: number;
  /** Progression globale pondérée par le temps (0 à 1). */
  progress: number;
  byCategory: CategoryProgress[];
  longestUpgrades: UpgradeJob[];
  /** Toutes les améliorations restantes de l'estimation centrale (niveaux connus), murs compris. */
  upgrades: UpgradeJob[];
  /** true si une partie du village n'a pas pu être prise en compte. */
  partial: boolean;
  /** Raisons de l'estimation partielle, en français, prêtes à afficher. */
  partialReasons: string[];
  /** Hypothèses de calcul, en français. */
  assumptions: string[];
  /**
   * Fourchette haute si les bâtiments de niveau inconnu étaient tous au niveau 1
   * (ou non construits pour les exemplaires manquants). Absent si rien d'inconnu.
   */
  upperBoundSeconds?: number;
  unknownInstances: string[];
  /**
   * Goulot d'étranglement des ouvriers : présent quand un seul bâtiment (ses niveaux s'enchaînent
   * un par un) dure plus longtemps que le reste du travail réparti entre les ouvriers. Ajouter des
   * ouvriers ne raccourcit alors plus le temps.
   */
  bottleneck: { buildingId: string; levels: number; seconds: number } | null;
  /** File qui fixe la date de fin (la plus longue), null s'il ne reste rien. */
  limitingQueue: "builder" | "lab" | "pet" | null;
  missing: { buildingId: string; count: number }[];
  /** Instances dont le niveau dépasse le maximum de l'HDV (incohérence à vérifier). */
  overMax: string[];
  dataVersion: string;
}
