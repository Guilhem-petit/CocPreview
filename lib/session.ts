/**
 * État d'une analyse côté navigateur : résultat de l'IA, corrections du joueur, réglages.
 * Sauvegarde locale (localStorage) uniquement si le joueur le demande ; copie de travail en
 * sessionStorage pour survivre à un rechargement. Tous les accès sont protégés (try/catch).
 */
import type { EngineSettings, LevelSource } from "./engine/types";
import { DEFAULT_SETTINGS } from "./engine/simulate";
import type { AnalysisResult, Box } from "./vision/types";

export interface ItemState {
  uid: string;
  buildingId: string | null;
  level: number | null;
  /** Le joueur a confirmé ou saisi ce niveau. */
  confirmed: boolean;
  /** Ajouté à la main (bâtiment absent de la capture). */
  manual: boolean;
  /** Écarté par le joueur (fausse détection). */
  ignored?: boolean;
  /** Origine du niveau quand il ne vient pas de l'IA (API officielle, export du jeu). */
  source?: LevelSource;
  /** Amélioration vers le niveau suivant en cours : secondes restantes (export du jeu). */
  remainingSeconds?: number;
  /** Cadre ajusté ou tracé par le joueur (normalisé 0 à 1) ; prime sur celui de l'analyse. */
  box?: Box;
}

export interface Session {
  version: 1;
  /** "manuel" : niveaux saisis par le joueur (version gratuite, sans IA). Absent = analyse d'image. */
  mode?: "ia" | "manuel";
  createdAt: string;
  /** Image affichée (data URL redimensionnée) ; absente en démonstration. */
  imageUrl: string | null;
  /** Dimensions de l'image analysée (pour le rapport largeur/hauteur des boîtes). */
  imageSize: { width: number; height: number };
  analysis: AnalysisResult;
  townHall: number | null;
  townHallConfirmed: boolean;
  items: ItemState[];
  settings: EngineSettings;
  /** Tag joueur lu dans l'export des données du village : identifie le compte du jeu. */
  tag?: string;
  /** Moment de l'export du jeu utilisé (ISO), pour afficher la fraîcheur des niveaux. */
  exportLe?: string;
  /** Nombre d'ouvriers lu dans l'export (cabanes d'ouvrier + B.O.B) ; absent en saisie à la main. */
  ouvriers?: number;
  /** Remparts lus dans l'export : nombre par niveau (clé = niveau). Absent en saisie à la main. */
  remparts?: Record<string, number>;
  /** Zone du village recadrée par le joueur (normalisée) ; prime sur celle de l'analyse. */
  villageZone?: Box;
}

/** Zone du village retenue : celle du joueur, sinon celle de l'analyse. */
export function zoneVillage(s: Session): Box | null {
  return s.villageZone ?? s.analysis.villageZone ?? null;
}

const CLE_TRAVAIL = "clash-progress:session";
const CLE_SAUVEGARDE = "clash-progress:sauvegarde";

/** Crée une session à partir du résultat de l'analyse. */
export function newSession(analysis: AnalysisResult, imageUrl: string | null,
  imageSize: { width: number; height: number }): Session {
  return {
    version: 1,
    createdAt: new Date().toISOString(),
    imageUrl,
    imageSize,
    analysis,
    townHall: analysis.townHall.level,
    townHallConfirmed: !analysis.townHall.needsConfirmation,
    items: analysis.detections.map((d) => ({
      uid: d.uid,
      buildingId: d.buildingId,
      level: d.level,
      confirmed: false,
      manual: false,
    })),
    settings: structuredClone(DEFAULT_SETTINGS),
  };
}

function lire(storage: Storage | undefined, cle: string): Session | null {
  try {
    const brut = storage?.getItem(cle);
    if (!brut) return null;
    const s = JSON.parse(brut) as Session;
    return s.version === 1 ? s : null;
  } catch {
    return null;
  }
}

function ecrire(storage: Storage | undefined, cle: string, s: Session): boolean {
  try {
    storage?.setItem(cle, JSON.stringify(s));
    return true;
  } catch {
    // Quota dépassé (image trop lourde) : on retente sans l'image.
    try {
      storage?.setItem(cle, JSON.stringify({ ...s, imageUrl: null }));
      return true;
    } catch {
      return false;
    }
  }
}

const session = () => (typeof window === "undefined" ? undefined : window.sessionStorage);
const local = () => (typeof window === "undefined" ? undefined : window.localStorage);

export const loadWorking = () => lire(session(), CLE_TRAVAIL);
export const saveWorking = (s: Session) => ecrire(session(), CLE_TRAVAIL, s);
export function clearWorking() {
  try { session()?.removeItem(CLE_TRAVAIL); } catch { /* stockage indisponible */ }
}
export const loadSaved = () => lire(local(), CLE_SAUVEGARDE);
export const saveSaved = (s: Session) => ecrire(local(), CLE_SAUVEGARDE, s);
export function deleteSaved() {
  try { local()?.removeItem(CLE_SAUVEGARDE); } catch { /* stockage indisponible */ }
}
