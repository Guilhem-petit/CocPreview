/**
 * Export des données du village, copié par le joueur depuis les réglages du jeu (texte JSON).
 * Lecture 100 % locale : le texte n'est jamais envoyé au serveur.
 *
 * Format (non documenté par Supercell, observé et recoupé avec le projet libre
 * chiefpansancolt/clash-of-clans-data, licence MIT) :
 *   { "tag": "#…", "buildings": [{ "data": 1000008, "lvl": 21, "cnt": 3, "timer": 86400 }], "traps": [...],
 *     "guardians": [...], "heroes": [...], "units": [...], "siege_machines": [...], "spells": [...], "pets": [...] }
 * - `data` : identifiant du jeu (champ `gameId` de nos fichiers, issu des fichiers du jeu) ;
 * - `lvl` : niveau actuel ; `cnt` : nombre d'exemplaires à ce niveau (absent = 1) ;
 * - `timer` : amélioration vers le niveau suivant en cours, secondes restantes.
 * Les remparts (sans durée) sont comptés à part, par niveau, pour l'onglet « Remparts ».
 * Les sections du village des ouvriers (`buildings2`…), les assistants et les équipements ne
 * servent pas au calcul et sont ignorés.
 */
import type { BuildingData, GameData } from "./game-data/types";
import { TOWN_HALL_ID } from "./game-data/rules";
import { normaliserTag, uidRecherche } from "./profil";
import { aRenseigner, newManualSession, synchroniser } from "./saisie";
import type { ItemState, Session } from "./session";

/** Taille maximale acceptée pour le texte collé (un export pèse quelques dizaines de Ko). */
export const TAILLE_MAX_EXPORT = 1_000_000;

const SECTIONS_BATIMENTS = ["buildings", "traps", "guardians", "heroes"] as const;
const SECTIONS_RECHERCHES = ["units", "siege_machines", "spells", "pets"] as const;

export interface NiveauExport {
  level: number;
  /** Secondes restantes si l'amélioration vers le niveau suivant est en cours. */
  remainingSeconds?: number;
}

export interface ExportJeu {
  tag: string | null;
  /** Moment de l'export dans le jeu (ISO), s'il est donné. */
  exporteLe: string | null;
  townHall: number | null;
  /** Bâtiments, pièges, gardiens et héros : un niveau par exemplaire. */
  batiments: Map<string, NiveauExport[]>;
  /** Bâtiments présents dans l'export mais sans niveau lisible (ex. établi de défenses). */
  sansNiveau: Set<string>;
  /** Troupes, engins, sorts, brigades et familiers. */
  recherches: Map<string, NiveauExport>;
  /** Sections présentes : une recherche absente d'une section lue n'est pas encore débloquée. */
  sectionsLues: Set<string>;
  /** Identifiants du jeu inconnus de notre base (nouveautés, décorations…). */
  inconnus: number[];
  enCours: number;
  /** Remparts : nombre par niveau (vide si l'export n'en contient pas). */
  remparts: Map<number, number>;
  /** Ouvriers : cabanes d'ouvrier lues, plus B.O.B s'il est débloqué ; null si aucune cabane lue. */
  ouvriers: number | null;
}

export type LectureExport = { ok: true; export: ExportJeu } | { ok: false; erreur: string };

interface Entree {
  data?: unknown;
  lvl?: unknown;
  cnt?: unknown;
  timer?: unknown;
}

const entier = (x: unknown, min: number, max: number): number | null =>
  typeof x === "number" && Number.isInteger(x) && x >= min && x <= max ? x : null;

/** Lit le texte collé. Ne devine rien : une valeur illisible est ignorée, jamais complétée. */
export function lireExport(data: GameData, texte: string): LectureExport {
  if (texte.length > TAILLE_MAX_EXPORT) return { ok: false, erreur: "Texte trop long : colle uniquement l'export du village." };
  let brut: unknown;
  try {
    brut = JSON.parse(texte.trim());
  } catch {
    return { ok: false, erreur: "Ce texte n'est pas un export du jeu : recopie-le depuis les réglages du jeu, puis colle-le en entier." };
  }
  if (!brut || typeof brut !== "object" || !Array.isArray((brut as Record<string, unknown>).buildings)) {
    return { ok: false, erreur: "Aucun bâtiment trouvé dans ce texte : est-ce bien l'export des données du village ?" };
  }
  const p = brut as Record<string, unknown>;

  const parGameId = new Map<number, BuildingData & { _recherche: boolean }>();
  for (const b of data.buildings) if (b.gameId !== undefined) parGameId.set(b.gameId, { ...b, _recherche: false });
  for (const r of data.research) if (r.gameId !== undefined) parGameId.set(r.gameId, { ...r, _recherche: true });

  const out: ExportJeu = {
    tag: typeof p.tag === "string" ? normaliserTag(p.tag) : null,
    // Horodatage en secondes (format observé) ; une valeur aberrante est ignorée.
    exporteLe: entier(p.timestamp, 1_500_000_000, 4_000_000_000) !== null ? new Date((p.timestamp as number) * 1000).toISOString() : null,
    townHall: null,
    batiments: new Map(),
    sansNiveau: new Set(),
    recherches: new Map(),
    sectionsLues: new Set(),
    inconnus: [],
    enCours: 0,
    remparts: new Map(),
    ouvriers: null,
  };

  const lire = (section: string, recherche: boolean) => {
    const liste = p[section];
    if (!Array.isArray(liste)) return;
    out.sectionsLues.add(section);
    for (const e of liste as Entree[]) {
      const id = entier(e?.data, 1, Number.MAX_SAFE_INTEGER);
      if (id === null) continue;
      const b = parGameId.get(id);
      if (!b) { if (!out.inconnus.includes(id)) out.inconnus.push(id); continue; }
      if (b._recherche !== recherche) continue;
      const level = entier(e.lvl, 0, 1000);
      if (b.category === "mur") {
        if (level !== null && level > 0) out.remparts.set(level, (out.remparts.get(level) ?? 0) + (entier(e.cnt, 1, 10_000) ?? 1));
        continue;
      }
      if (level === null) { out.sansNiveau.add(b.id); continue; }
      const timer = entier(e.timer, 0, 100_000_000);
      const n: NiveauExport = timer !== null ? { level, remainingSeconds: timer } : { level };
      if (timer !== null) out.enCours++;
      if (recherche) {
        const deja = out.recherches.get(b.id);
        if (!deja || deja.level < level) out.recherches.set(b.id, n);
        continue;
      }
      if (b.id === TOWN_HALL_ID) { out.townHall = level; continue; }
      const cnt = entier(e.cnt, 1, 1000) ?? 1;
      const liste2 = out.batiments.get(b.id) ?? [];
      for (let k = 0; k < cnt; k++) liste2.push({ ...n });
      out.batiments.set(b.id, liste2);
    }
  };
  for (const s of SECTIONS_BATIMENTS) lire(s, false);
  for (const s of SECTIONS_RECHERCHES) lire(s, true);

  const cabanes = out.batiments.get("builders_hut")?.length ?? 0;
  if (cabanes > 0) out.ouvriers = Math.min(data.bonuses.maxBuilders, cabanes + (out.batiments.has("bob_hut") ? 1 : 0));

  if (out.townHall === null || out.townHall < 1 || out.townHall > data.meta.maxTownHall) {
    return { ok: false, erreur: "Niveau de l'Hôtel de Ville introuvable dans ce texte : recopie l'export en entier." };
  }
  return { ok: true, export: out };
}

export interface BilanImport {
  session: Session;
  /** Exemplaires lus dans l'export et placés dans la liste. */
  places: number;
  /** Exemplaires lus en trop par rapport au nombre attendu à cet HDV (ignorés). */
  enTrop: number;
  /** Cases laissées vides (niveau illisible) : le joueur les remplit. */
  aCompleter: number;
}

/**
 * Nouvelle session en saisie manuelle remplie par l'export. Les niveaux lus sont confirmés
 * (source « export »). Un exemplaire attendu mais absent de l'export n'est pas construit
 * (niveau 0) ; un bâtiment présent sans niveau lisible reste à saisir.
 */
export function sessionDepuisExport(data: GameData, ex: ExportJeu, base?: Session): BilanImport {
  const th = ex.townHall!;
  const vierge = newManualSession(data, th);
  const aLab = [...ex.recherches.keys()].some((id) => data.research.find((r) => r.id === id)?.queue === "lab");
  const aPets = [...ex.recherches.keys()].some((id) => data.research.find((r) => r.id === id)?.queue === "pet");
  const settings = { ...(base?.settings ?? vierge.settings) };
  settings.scope = { ...settings.scope, lab: settings.scope.lab || aLab, pets: settings.scope.pets || aPets };
  if (ex.ouvriers !== null) settings.builders = ex.ouvriers;

  // Exemplaires lus, du plus haut niveau au plus bas (l'ordre n'a pas d'effet sur le calcul).
  const lus: ItemState[] = [];
  for (const [id, niveaux] of ex.batiments) {
    [...niveaux].sort((a, c) => c.level - a.level).forEach((n, k) => lus.push({
      uid: `${id}:${k + 1}`, buildingId: id, level: n.level, confirmed: true, manual: true, source: "export",
      ...(n.remainingSeconds !== undefined ? { remainingSeconds: n.remainingSeconds } : {}),
    }));
  }
  for (const id of ex.sansNiveau) {
    if (!ex.batiments.has(id)) lus.push({ uid: `${id}:1`, buildingId: id, level: null, confirmed: false, manual: true });
  }
  for (const [id, n] of ex.recherches) {
    lus.push({ uid: uidRecherche(id), buildingId: id, level: n.level, confirmed: true, manual: true, source: "export",
      ...(n.remainingSeconds !== undefined ? { remainingSeconds: n.remainingSeconds } : {}) });
  }

  // Aligne sur l'HDV : nombre d'exemplaires attendus, fusions, recherches débloquées.
  let items = synchroniser(data, th, lus, settings.scope);
  // Exemplaires lus mais retirés par l'alignement : plus nombreux que ce que l'HDV permet.
  const gardes = new Set(items.map((i) => i.uid));
  const enTrop = lus.filter((i) => !gardes.has(i.uid) && data.buildings.some((x) => x.id === i.buildingId)).length;

  const sectionBatiments = ex.sectionsLues.has("buildings");
  const sectionHeros = ex.sectionsLues.has("heroes");
  const rechercheLue = (id: string) => {
    const r = data.research.find((x) => x.id === id);
    if (!r) return false;
    // Familiers dans « pets », sorts dans « spells », le reste (troupes, engins, brigades) ailleurs.
    if (r.queue === "pet") return ex.sectionsLues.has("pets");
    if (r.group === "sort" || r.group === "sort_noir") return ex.sectionsLues.has("spells");
    return ex.sectionsLues.has("units");
  };
  items = items.map((i) => {
    if (i.level !== null || !i.buildingId || i.buildingId === TOWN_HALL_ID || ex.sansNiveau.has(i.buildingId)) return i;
    const b = data.buildings.find((x) => x.id === i.buildingId);
    // Absent de l'export alors que la section a été lue : pas encore construit ou débloqué.
    const absent = b ? (b.category === "heros" ? sectionHeros : sectionBatiments) : rechercheLue(i.buildingId);
    return absent ? { ...i, level: 0, confirmed: true, source: "export" as const } : i;
  });

  const session: Session = {
    ...vierge,
    items,
    settings,
    tag: ex.tag ?? base?.tag,
    exportLe: ex.exporteLe ?? new Date().toISOString(),
    ...(ex.ouvriers !== null ? { ouvriers: ex.ouvriers } : {}),
    ...(ex.sectionsLues.has("buildings") ? { remparts: Object.fromEntries([...ex.remparts].map(([n, c]) => [String(n), c])) } : {}),
  };
  if (!session.tag) delete session.tag;
  const places = items.filter((i) => i.source === "export" && i.level !== null && i.level > 0).length;
  const aCompleter = aRenseigner(data, session).filter((i) => i.level === null).length;
  return { session, places, enTrop, aCompleter };
}

/** Résumé lisible de l'import. */
export function resumeImport(ex: ExportJeu, b: BilanImport): string {
  const morceaux = [`HDV ${ex.townHall} : ${b.places} niveaux importés`];
  if (ex.enCours > 0) morceaux.push(ex.enCours > 1
    ? `${ex.enCours} améliorations en cours comptées avec leur temps restant`
    : "1 amélioration en cours comptée avec son temps restant");
  if (b.aCompleter > 0) morceaux.push(`${b.aCompleter} case${b.aCompleter > 1 ? "s" : ""} à compléter à la main`);
  if (b.enTrop > 0) morceaux.push(`${b.enTrop} exemplaire${b.enTrop > 1 ? "s" : ""} en trop ignoré${b.enTrop > 1 ? "s" : ""}`);
  return `${morceaux.join(" · ")}.`;
}
