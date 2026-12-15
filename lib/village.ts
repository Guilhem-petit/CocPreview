/**
 * Passerelle entre l'état de l'interface (Session) et les modules purs :
 * moteur de calcul (BuildingInstance) et ordre de vérification (VerificationItem).
 */
import type { BuildingInstance, EngineResult, EngineSettings } from "./engine/types";
import { simulate } from "./engine/simulate";
import { jusquauMax, type ResultatJusquauMax } from "./engine/jusqua-max";
import { findBuilding, maxLevelAt } from "./game-data/rules";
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
      ...(i.remainingSeconds !== undefined ? { remainingSeconds: i.remainingSeconds } : {}),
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
  /** Chaque grande catégorie calculée seule, avec les mêmes réglages. */
  parCategorie: ResultatCategorie[];
}

export type CleCategorie = "batiments" | "heros" | "labo" | "familiers";

export interface ResultatCategorie {
  cle: CleCategorie;
  /** La catégorie est-elle comptée dans le total (case cochée dans les réglages) ? */
  inclus: boolean;
  /** Calcul où seule cette catégorie est prise en compte. */
  result: EngineResult;
}

/** Réglages où une seule catégorie est comptée ; les murs suivent les bâtiments. */
export function reglagesCategorie(s: EngineSettings, cle: CleCategorie): EngineSettings {
  return {
    ...s,
    scope: {
      buildings: cle === "batiments",
      heroes: cle === "heros",
      lab: cle === "labo",
      pets: cle === "familiers",
      walls: cle === "batiments" && s.scope.walls,
    },
  };
}

export function computeResults(data: GameData, session: Session): ResultSet | null {
  if (session.townHall === null) return null;
  // Réglages réduits au Pass Or et au rythme de jeu (2026-12-15) : bâtiments et héros sont
  // toujours comptés, sans potions ni livres ; le nombre d'ouvriers vient de l'export s'il est connu.
  const s: Session = { ...session, settings: {
    ...session.settings,
    builders: session.ouvriers ?? session.settings.builders,
    builderPotions: 0,
    booksOfBuilding: 0,
    scope: { ...session.settings.scope, buildings: true, heroes: true },
  } };
  const instances = toInstances(s);
  const run = (settings: EngineSettings) => simulate(data, s.townHall!, instances, settings);
  const main = run(s.settings);
  const withPass = s.settings.goldPass ? main : run({ ...s.settings, goldPass: true });
  const withoutPass = s.settings.goldPass ? run({ ...s.settings, goldPass: false }) : main;
  const byBuilders = [2, 3, 4, 5, 6].map((builders) => ({
    builders,
    result: builders === s.settings.builders ? main : run({ ...s.settings, builders }),
  }));
  // Onglets proposés selon l'HDV : les familiers n'existent qu'avec leur maison (HDV 14).
  const debloque = (q: "lab" | "pet") => data.research.some((r) => r.queue === q && maxLevelAt(r, s.townHall!) > 0);
  const dispo = { labo: debloque("lab"), familiers: debloque("pet") };
  const sc = s.settings.scope;
  const parCategorie = ([
    ["batiments", true, true],
    ["heros", true, sc.heroes],
    ["labo", dispo.labo, sc.lab],
    ["familiers", dispo.familiers, sc.pets],
  ] as const).filter(([, ok]) => ok).map(([cle, , inclus]) => ({ cle, inclus, result: run(reglagesCategorie(s.settings, cle)) }));
  return { main, withoutPass, withPass, byBuilders, jusquauMax: jusquauMax(data, session.townHall, main, s.settings), parCategorie };
}

/**
 * Nom d'un exemplaire tel que la saisie l'affiche : « Canon n° 3 », ou « Reine des archers » quand
 * il n'y en a qu'un. Le numéro suit l'ordre de la liste « Mes niveaux ».
 */
export function libelleExemplaire(data: GameData, s: Session, uid: string): string {
  const item = s.items.find((i) => i.uid === uid);
  if (!item?.buildingId) return uid;
  const nom = findBuilding(data, item.buildingId)?.nameFr ?? item.buildingId;
  const memes = s.items.filter((i) => i.buildingId === item.buildingId);
  return memes.length > 1 ? `${nom} n° ${memes.indexOf(item) + 1}` : nom;
}

/** Ce qui rend l'estimation partielle, élément par élément, prêt à afficher. */
export interface DetailPartiel {
  inconnus: string[];
  absents: string[];
  rechercheAbsentes: { lab: string[]; pet: string[] };
  auDessusDuMax: string[];
}

export function detailPartiel(data: GameData, s: Session, r: EngineResult): DetailPartiel {
  const nom = (id: string) => findBuilding(data, id)?.nameFr ?? id;
  const absents: string[] = [];
  const rechercheAbsentes = { lab: [] as string[], pet: [] as string[] };
  for (const m of r.missing) {
    const recherche = data.research.find((x) => x.id === m.buildingId);
    if (recherche && (recherche.queue === "lab" || recherche.queue === "pet")) rechercheAbsentes[recherche.queue].push(nom(m.buildingId));
    else absents.push(m.count > 1 ? `${nom(m.buildingId)} ×${m.count}` : nom(m.buildingId));
  }
  return {
    inconnus: r.unknownInstances.map((u) => libelleExemplaire(data, s, u)),
    absents,
    rechercheAbsentes,
    auDessusDuMax: r.overMax.map((u) => libelleExemplaire(data, s, u)),
  };
}
