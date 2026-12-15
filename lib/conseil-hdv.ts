/**
 * Conseil « passer ou non à l'HDV suivant » : une jauge et la liste des priorités.
 *
 * C'est un repère éditorial du site, pas une règle du jeu ni une probabilité mesurée :
 * - défenses principales (40 %) : la liste DEFENSES_CLES ci-dessous ;
 * - héros (35 %) ;
 * - laboratoire et familiers (15 %) : troupes, sorts, engins, brigades, et les familiers dès que
 *   l'HDV a débloqué la maison des familiers (sinon le laboratoire seul) ;
 * - le reste des défenses et les pièges (10 %).
 * Un groupe sans aucun niveau connu (ex. labo non renseigné) sort du calcul ; les autres poids
 * sont alors ramenés à 100 %.
 * Dans chaque groupe, l'avancement est pondéré par le temps d'amélioration, sur la plage de
 * niveaux propre à l'HDV actuel (du maximum de l'HDV précédent au maximum de l'HDV actuel).
 * Un niveau inconnu n'est jamais deviné : il est exclu et signalé.
 */
import type { BuildingData, GameData } from "./game-data/types";
import { findBuilding, maxLevelAt, secondsBetween, TOWN_HALL_ID } from "./game-data/rules";
import type { Session } from "./session";

/** Défenses principales, dans l'ordre où elles sont conseillées (choix éditorial). */
export const DEFENSES_CLES = [
  "eagle_artillery", "inferno_tower", "x_bow", "scattershot", "monolith", "spell_tower",
  "multi_gear_tower", "firespitter", "multi_archer_tower", "ricochet_cannon", "super_wizard_tower",
  "revenge_tower", "firecracker_tower", "spiky_tower",
] as const;

export type GroupeConseil = "heros" | "defenses" | "labo" | "autres";

export const POIDS: Record<GroupeConseil, number> = { heros: 0.35, defenses: 0.4, labo: 0.15, autres: 0.1 };

export const LIBELLE_GROUPE: Record<GroupeConseil, string> = {
  heros: "Héros",
  defenses: "Défenses principales",
  labo: "Laboratoire et familiers",
  autres: "Autres défenses et pièges",
};

/** Libellé du groupe à cet HDV : sans maison des familiers, le groupe labo est le laboratoire seul. */
export function libelleGroupe(g: GroupeConseil, data: GameData, th: number): string {
  if (g === "labo" && !familiersDebloques(data, th)) return "Laboratoire";
  return LIBELLE_GROUPE[g];
}

export function familiersDebloques(data: GameData, th: number): boolean {
  return data.research.some((r) => r.queue === "pet" && maxLevelAt(r, th) > 0);
}

export interface PartConseil {
  groupe: GroupeConseil;
  poids: number;
  /** Avancement de 0 à 1, null si aucun niveau connu dans le groupe. */
  avancement: number | null;
  /** Secondes restantes (durées de base, sans Pass Or). */
  restant: number;
}

export interface Priorite {
  buildingId: string;
  nom: string;
  groupe: GroupeConseil;
  /** Exemplaires sous le maximum. */
  exemplaires: number;
  niveauMin: number;
  niveauMax: number;
  cible: number;
  niveaux: number;
  /** Durée de base restante pour cet élément (tous exemplaires). */
  secondes: number;
  /** Avancement de l'élément sur la plage de l'HDV (0 à 1). */
  avancement: number;
}

export type Verdict = "rester" | "presque" | "pret" | "dernier";

export interface ConseilHdv {
  th: number;
  suivant: number | null;
  /** Jauge de 0 à 1. */
  score: number;
  verdict: Verdict;
  parts: PartConseil[];
  priorites: Priorite[];
  /** Éléments au niveau inconnu, exclus de la jauge. */
  inconnus: number;
  /** Durée de l'amélioration de l'HDV vers le suivant (base), si elle existe. */
  dureeHdvSuivant: number | null;
}

/** Seuils de la jauge. Les héros bloquent : sous 50 %, le conseil reste « reste à ton HDV ». */
export const SEUILS = { presque: 0.6, pret: 0.85, herosMinPret: 0.75, herosMinPresque: 0.5 };

function groupeDe(b: BuildingData): GroupeConseil | null {
  if (b.category === "heros") return "heros";
  if (b.category === "recherche" || b.category === "familier") return "labo";
  if ((DEFENSES_CLES as readonly string[]).includes(b.id)) return "defenses";
  if (b.category === "defense" || b.category === "piege") return "autres";
  return null;
}

/** Plage de l'HDV actuel pour un exemplaire : [départ, maximum], et le temps fait/total. */
function plage(b: BuildingData, level: number, th: number) {
  const max = maxLevelAt(b, th);
  const precedent = th > 1 ? maxLevelAt(b, th - 1) : 0;
  const depart = Math.min(level, precedent);
  const niveau = Math.min(level, max);
  let total = secondsBetween(b, depart, max);
  let fait = secondsBetween(b, depart, niveau);
  if (total === 0 && max > depart) { total = max - depart; fait = niveau - depart; } // durées inconnues : par niveaux
  return { max, total, fait };
}

export function conseilHdv(data: GameData, s: Session): ConseilHdv | null {
  const th = s.townHall;
  if (th === null) return null;
  const sommes: Record<GroupeConseil, { fait: number; total: number; connus: number; restant: number }> = {
    heros: { fait: 0, total: 0, connus: 0, restant: 0 },
    defenses: { fait: 0, total: 0, connus: 0, restant: 0 },
    labo: { fait: 0, total: 0, connus: 0, restant: 0 },
    autres: { fait: 0, total: 0, connus: 0, restant: 0 },
  };
  const parId = new Map<string, Priorite & { fait: number; total: number }>();
  let inconnus = 0;

  for (const i of s.items) {
    if (i.ignored || !i.buildingId || i.buildingId === TOWN_HALL_ID) continue;
    const b = data.buildings.find((x) => x.id === i.buildingId) ?? data.research.find((x) => x.id === i.buildingId);
    if (!b || maxLevelAt(b, th) === 0) continue;
    const g = groupeDe(b);
    if (!g) continue;
    if (i.level === null) { inconnus++; continue; }
    const p = plage(b, i.level, th);
    const somme = sommes[g];
    somme.connus++;
    somme.total += p.total;
    somme.fait += p.fait;
    const reste = secondsBetween(b, Math.min(i.level, p.max), p.max);
    somme.restant += reste;
    const e = parId.get(b.id) ?? {
      buildingId: b.id, nom: b.nameFr, groupe: g, exemplaires: 0, niveauMin: Infinity, niveauMax: 0,
      cible: p.max, niveaux: 0, secondes: 0, avancement: 1, fait: 0, total: 0,
    };
    e.fait += p.fait;
    e.total += p.total;
    if (i.level < p.max) {
      e.exemplaires++;
      e.niveauMin = Math.min(e.niveauMin, i.level);
      e.niveauMax = Math.max(e.niveauMax, i.level);
      e.niveaux += p.max - i.level;
      e.secondes += reste;
    }
    parId.set(b.id, e);
  }

  const parts: PartConseil[] = (Object.keys(POIDS) as GroupeConseil[]).map((g) => {
    const x = sommes[g];
    // Rien à faire dans le groupe à cet HDV : il est complet.
    const avancement = x.connus === 0 ? null : x.total === 0 ? 1 : x.fait / x.total;
    return { groupe: g, poids: POIDS[g], avancement, restant: x.restant };
  });
  const comptees = parts.filter((p) => p.avancement !== null);
  const poidsTotal = comptees.reduce((t, p) => t + p.poids, 0);
  const score = poidsTotal > 0 ? comptees.reduce((t, p) => t + p.poids * p.avancement!, 0) / poidsTotal : 0;

  const heros = parts.find((p) => p.groupe === "heros")!.avancement ?? 1;
  const dernier = th >= data.meta.maxTownHall;
  let verdict: Verdict = dernier ? "dernier" : "rester";
  if (!dernier) {
    if (score >= SEUILS.pret && heros >= SEUILS.herosMinPret) verdict = "pret";
    else if (score >= SEUILS.presque && heros >= SEUILS.herosMinPresque) verdict = "presque";
  }

  // Ordre des conseils : héros d'abord (ils servent en attaque comme en défense), puis défenses
  // principales, laboratoire et familiers, et le reste.
  const ordre: GroupeConseil[] = ["heros", "defenses", "labo", "autres"];
  const rangCle = (id: string) => (DEFENSES_CLES as readonly string[]).indexOf(id);
  const priorites = [...parId.values()]
    .filter((e) => e.exemplaires > 0)
    .map(({ fait, total, ...e }) => ({ ...e, avancement: total > 0 ? fait / total : 1 }))
    .sort((a, b) => ordre.indexOf(a.groupe) - ordre.indexOf(b.groupe)
      || a.avancement - b.avancement
      || (a.groupe === "defenses" ? rangCle(a.buildingId) - rangCle(b.buildingId) : 0)
      || b.secondes - a.secondes);

  const hdv = findBuilding(data, TOWN_HALL_ID);
  const niveauSuivant = hdv?.levels.find((l) => l.level === th + 1);
  return {
    th,
    suivant: dernier ? null : th + 1,
    score,
    verdict,
    parts,
    priorites,
    inconnus,
    dureeHdvSuivant: niveauSuivant ? niveauSuivant.seconds : null,
  };
}
