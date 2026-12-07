/**
 * Passerelle entre l'état de l'interface (Session) et les modules purs :
 * moteur de calcul (BuildingInstance) et ordre de vérification (VerificationItem).
 */
import type { BuildingInstance, EngineResult, EngineSettings } from "./engine/types";
import { simulate } from "./engine/simulate";
import { jusquauMax, type ResultatJusquauMax } from "./engine/jusqua-max";
import type { GameData } from "./game-data/types";
import type { VerificationItem } from "./verification/priority";
import type { Detection } from "./vision/types";
import type { ItemState, Session } from "./session";

export function detectionMap(s: Session): Map<string, Detection> {
  return new Map(s.analysis.detections.map((d) => [d.uid, d]));
}

/** Exemplaires connus du village, prêts pour le moteur (fausses détections et types inconnus exclus). */
export function toInstances(s: Session): BuildingInstance[] {
  return s.items
    .filter((i): i is ItemState & { buildingId: string } => !i.ignored && i.buildingId !== null)
    .map((i) => ({
      uid: i.uid,
      buildingId: i.buildingId,
      level: i.level,
      source: i.source ?? (i.confirmed || i.manual ? "joueur" : "ia"),
      confirmed: i.confirmed,
    }));
}

/**
 * Éléments à vérifier, avec les scores de l'IA. Ce que le joueur a corrigé ou confirmé n'a plus
 * de score d'IA : il est certain (1) pour le type, et pour le niveau une fois confirmé.
 */
export function toVerificationItems(s: Session): VerificationItem[] {
  const dets = detectionMap(s);
  return s.items.filter((i) => !i.ignored).map((i) => {
    const d = dets.get(i.uid);
    const typeCorrige = i.manual || !d || d.buildingId !== i.buildingId;
    const niveauIa = d && !typeCorrige && d.level === i.level;
    return {
      uid: i.uid,
      buildingId: i.buildingId,
      recognitionConfidence: typeCorrige ? (i.buildingId ? 1 : null) : d.recognitionConfidence,
      level: i.level,
      levelConfidence: i.confirmed ? 1 : niveauIa ? d.levelConfidence : null,
      alternatives: niveauIa ? d.alternatives : [],
      confirmed: i.confirmed,
    };
  });
}

/** Calcul principal et variantes affichées dans les résultats (Pass Or, nombre d'ouvriers). */
export interface ResultSet {
  main: EngineResult;
  withoutPass: EngineResult;
  withPass: EngineResult;
  byBuilders: { builders: number; result: EngineResult }[];
  /** Temps pour tout maxer jusqu'au dernier HDV du jeu, avec les réglages du joueur. */
  jusquauMax: ResultatJusquauMax;
}

export function computeResults(data: GameData, s: Session): ResultSet | null {
  if (s.townHall === null) return null;
  const instances = toInstances(s);
  const run = (settings: EngineSettings) => simulate(data, s.townHall!, instances, settings);
  const main = run(s.settings);
  const withPass = s.settings.goldPass ? main : run({ ...s.settings, goldPass: true });
  const withoutPass = s.settings.goldPass ? run({ ...s.settings, goldPass: false }) : main;
  const byBuilders = [2, 3, 4, 5, 6].map((builders) => ({
    builders,
    result: builders === s.settings.builders ? main : run({ ...s.settings, builders }),
  }));
  return { main, withoutPass, withPass, byBuilders, jusquauMax: jusquauMax(data, s.townHall, main, s.settings) };
}
