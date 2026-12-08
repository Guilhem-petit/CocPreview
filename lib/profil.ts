/**
 * Profil joueur lu dans l'API officielle Clash of Clans (GET /players/{tag}) et application
 * à une session. Fonctions pures : la route /api/joueur fait l'appel réseau, l'interface applique.
 *
 * L'API donne le niveau de l'HDV, des héros, des troupes, sorts, engins de siège et familiers
 * (village principal), mais PAS celui des bâtiments : ceux-là viennent de la capture ou de la saisie.
 * Une amélioration en cours n'y apparaît pas : l'API donne le niveau actuel, pas le suivant.
 */
import type { BuildingData, GameData } from "./game-data/types";
import { countAt, maxLevelAt, TOWN_HALL_ID } from "./game-data/rules";
import type { ItemState, Session } from "./session";

/** Tag joueur : # puis 3 à 12 caractères de l'alphabet des tags Supercell. */
export const TAG_JOUEUR = /^#?[0289PYLQGRJCUV]{3,12}$/i;

export function normaliserTag(tag: string): string | null {
  const t = tag.trim().toUpperCase().replace(/^#?/, "#").replace(/O/g, "0");
  return TAG_JOUEUR.test(t) ? t : null;
}

export interface NiveauLu {
  id: string;
  level: number;
}

export interface ProfilJoueur {
  tag: string;
  name: string | null;
  townHall: number | null;
  /** Héros (village principal) : identifiants de buildings.json. */
  heroes: NiveauLu[];
  /** Troupes, sorts, engins, brigades et familiers : identifiants de research.json. */
  research: NiveauLu[];
}

interface UniteApi {
  name?: unknown;
  level?: unknown;
  village?: unknown;
}

const unites = (x: unknown): UniteApi[] => (Array.isArray(x) ? (x as UniteApi[]) : []);

/** Correspondance par nom anglais (celui des fichiers du jeu, repris par l'API). */
function parNom(liste: BuildingData[]): Map<string, BuildingData> {
  return new Map(liste.map((b) => [b.nameEn.toLowerCase(), b]));
}

/** Transforme la réponse brute de l'API en profil, en ne gardant que le village principal. */
export function profilDepuisApi(data: GameData, tag: string, brut: unknown): ProfilJoueur {
  const p = (brut ?? {}) as Record<string, unknown>;
  const heros = parNom(data.buildings.filter((b) => b.category === "heros"));
  const recherches = parNom(data.research);
  const lire = (liste: UniteApi[], index: Map<string, BuildingData>): NiveauLu[] => {
    const vus = new Map<string, number>();
    for (const u of liste) {
      if (u.village !== "home" || typeof u.name !== "string" || typeof u.level !== "number") continue;
      const b = index.get(u.name.toLowerCase());
      if (!b || !Number.isInteger(u.level) || u.level < 0) continue;
      vus.set(b.id, Math.max(vus.get(b.id) ?? 0, u.level));
    }
    return [...vus].map(([id, level]) => ({ id, level }));
  };
  const th = typeof p.townHallLevel === "number" && Number.isInteger(p.townHallLevel) ? p.townHallLevel : null;
  return {
    tag,
    name: typeof p.name === "string" ? p.name.slice(0, 40) : null,
    townHall: th !== null && th >= 1 && th <= data.meta.maxTownHall ? th : null,
    heroes: lire(unites(p.heroes), heros),
    // Les familiers et les engins de siège figurent dans la liste « troops » de l'API.
    research: lire([...unites(p.troops), ...unites(p.spells)], recherches),
  };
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

/** Résumé lisible de ce qui a été lu. */
export function resumeProfil(p: ProfilJoueur): string {
  const nom = p.name ?? "Joueur";
  return `${nom} : HDV ${p.townHall ?? "?"}, ${p.heroes.length} héros, ${p.research.length} troupes, sorts et familiers lus.`;
}

/**
 * Applique le profil à une session : HDV, héros, recherches. Les niveaux lus priment sur ceux
 * de l'IA et sur la saisie (source « api », confirmés). Le laboratoire et les familiers sont
 * ajoutés au calcul dès que le profil en contient. `synchroniser` réaligne les bâtiments sur l'HDV
 * (saisie manuelle) ; absent, la liste des bâtiments est gardée telle quelle (analyse d'image).
 */
export function appliquerProfil(data: GameData, s: Session, p: ProfilJoueur,
  synchroniser?: (th: number, items: ItemState[]) => ItemState[]): Session {
  const th = p.townHall ?? s.townHall;
  const aLab = p.research.some((r) => data.research.find((d) => d.id === r.id)?.queue === "lab");
  const aPets = p.research.some((r) => data.research.find((d) => d.id === r.id)?.queue === "pet");
  const settings = { ...s.settings, scope: { ...s.settings.scope, lab: s.settings.scope.lab || aLab, pets: s.settings.scope.pets || aPets } };

  let items = th !== null && synchroniser ? synchroniser(th, s.items) : [...s.items];
  if (th !== null) items = items.map((i) => (i.buildingId === TOWN_HALL_ID && s.mode === "manuel" ? { ...i, level: th } : i));

  // Héros : un seul exemplaire chacun.
  for (const h of p.heroes) {
    const idx = items.findIndex((i) => i.buildingId === h.id && !i.ignored);
    const maj: ItemState = { uid: items[idx]?.uid ?? `api:${h.id}`, buildingId: h.id, level: h.level, confirmed: true,
      manual: idx < 0 ? true : items[idx]!.manual, source: "api" };
    if (idx >= 0) items[idx] = maj;
    else if (th === null || countAt(data.buildings.find((b) => b.id === h.id)!, th) > 0) items.push(maj);
  }

  if (th !== null) {
    items = synchroniserRecherches(data, th, items, settings.scope);
    const lus = new Map(p.research.map((r) => [r.id, r.level]));
    const groupe = (id: string) => data.research.find((r) => r.id === id)?.group;
    const groupesLus = new Set(p.research.map((r) => groupe(r.id)));
    items = items.map((i) => {
      const g = i.buildingId ? groupe(i.buildingId) : undefined;
      if (!i.buildingId || g === undefined) return i;
      const lu = lus.get(i.buildingId);
      if (lu !== undefined) return { ...i, level: lu, confirmed: true, source: "api" as const };
      // Absente du profil alors que d'autres unités du même groupe y sont : pas encore débloquée
      // en jeu (caserne, usine ou maison des familiers trop basse). Si le groupe entier manque,
      // l'API ne le renvoie peut-être pas : on ne devine rien, le niveau reste à saisir.
      return groupesLus.has(g) ? { ...i, level: 0, confirmed: true, source: "api" as const } : i;
    });
  }

  return {
    ...s,
    items,
    settings,
    townHall: th,
    townHallConfirmed: p.townHall !== null || s.townHallConfirmed,
    tag: p.tag,
  };
}
