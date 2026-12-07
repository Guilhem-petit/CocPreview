/**
 * Temps pour tout maxer jusqu'au dernier HDV du jeu (HDV 19 aujourd'hui).
 *
 * Modèle (affiché dans les hypothèses) : le joueur maxe chaque HDV avant de passer au suivant.
 *   total = temps pour maxer l'HDV actuel (estimation principale)
 *         + Σ pour chaque HDV suivant t :
 *             amélioration de l'Hôtel de Ville (t−1 → t), pendant laquelle les nouveaux niveaux
 *             ne sont pas encore débloqués
 *           + temps pour maxer l'HDV t en partant d'un village maxé à t−1
 *             (nouveaux exemplaires construits depuis zéro, nouvelles fusions comprises).
 * Les potions et livres saisis par le joueur ne sont comptés qu'une fois, pour l'HDV actuel.
 */
import type { BuildingData, GameData } from "../game-data/types";
import { consumedByMerges, countAt, maxLevelAt, mergeRecipe, TOWN_HALL_ID } from "../game-data/rules";
import { simulate } from "./simulate";
import type { BuildingInstance, EngineResult, EngineSettings } from "./types";

export interface EtapeHdv {
  /** HDV atteint à la fin de l'étape. */
  th: number;
  /** Amélioration de l'Hôtel de Ville vers cet HDV (0 pour l'HDV actuel). */
  thUpgradeSeconds: number;
  /** Temps pour maxer cet HDV une fois l'Hôtel de Ville amélioré. */
  maxSeconds: number;
}

export interface ResultatJusquauMax {
  targetTownHall: number;
  totalSeconds: number;
  etapes: EtapeHdv[];
  /** Hérité de l'estimation de l'HDV actuel (niveaux inconnus, absents…). */
  partial: boolean;
  assumptions: string[];
}

const sansMurs = (b: BuildingData) => b.category !== "mur";
/** Bâtiments, puis troupes, sorts, engins, brigades et familiers. */
const tout = (data: GameData) => [...data.buildings, ...data.research];

/** Village entièrement maxé à l'HDV t (fusions de l'HDV t faites). */
export function villageMaxe(data: GameData, t: number): BuildingInstance[] {
  const fusions = new Map<string, number>();
  for (const b of data.buildings) if (mergeRecipe(b, t)) fusions.set(b.id, countAt(b, t));
  const consomme = consumedByMerges(data, t, fusions);
  const out: BuildingInstance[] = [];
  for (const b of tout(data).filter(sansMurs)) {
    const max = maxLevelAt(b, t);
    if (max === 0) continue;
    const n = fusions.has(b.id) ? fusions.get(b.id)! : Math.max(0, countAt(b, t) - (consomme.get(b.id) ?? 0));
    for (let k = 0; k < n; k++) out.push({ uid: `${b.id}:${k + 1}`, buildingId: b.id, level: max, source: "joueur", confirmed: true });
  }
  return out;
}

/** Village maxé à t−1, Hôtel de Ville passé à t, nouveaux exemplaires de l'HDV t à construire (niveau 0). */
function departEtape(data: GameData, t: number): BuildingInstance[] {
  const base = villageMaxe(data, t - 1).map((i) => (i.buildingId === TOWN_HALL_ID ? { ...i, level: t } : i));
  const present = new Map<string, number>();
  for (const i of base) present.set(i.buildingId, (present.get(i.buildingId) ?? 0) + 1);
  const consomme = consumedByMerges(data, t, present);
  for (const b of tout(data).filter(sansMurs)) {
    if (mergeRecipe(b, t) || maxLevelAt(b, t) === 0) continue; // fusions nouvelles : planifiées par le moteur
    const attendu = Math.max(0, countAt(b, t) - (consomme.get(b.id) ?? 0));
    for (let k = present.get(b.id) ?? 0; k < attendu; k++) {
      base.push({ uid: `${b.id}:${k + 1}`, buildingId: b.id, level: 0, source: "joueur", confirmed: true });
    }
  }
  return base;
}

/**
 * Une étape ne dépend que de l'HDV visé et des réglages (village maxé à t−1 au départ) :
 * elle est mise en cache et partagée par tous les HDV de départ.
 */
const cache = new Map<string, EtapeHdv>();
function etape(data: GameData, t: number, suite: EngineSettings): EtapeHdv {
  const cle = `${data.meta.dataVersion}|${t}|${JSON.stringify(suite)}`;
  const connue = cache.get(cle);
  if (connue) return connue;
  const hdv = simulate(data, t, [{ uid: "hdv", buildingId: TOWN_HALL_ID, level: t - 1, source: "joueur", confirmed: true }], suite);
  const reste = simulate(data, t, departEtape(data, t), suite);
  const e = { th: t, thUpgradeSeconds: hdv.totalSeconds, maxSeconds: reste.totalSeconds };
  if (cache.size > 400) cache.clear();
  cache.set(cle, e);
  return e;
}

function etapesSuivantes(data: GameData, th: number, suite: EngineSettings): EtapeHdv[] {
  const etapes: EtapeHdv[] = [];
  for (let t = th + 1; t <= data.meta.maxTownHall; t++) etapes.push(etape(data, t, suite));
  return etapes;
}

export function jusquauMax(data: GameData, th: number, actuel: EngineResult, s: EngineSettings): ResultatJusquauMax {
  const cible = data.meta.maxTownHall;
  const suite: EngineSettings = { ...s, builderPotions: 0, booksOfBuilding: 0 };
  const etapes: EtapeHdv[] = [{ th, thUpgradeSeconds: 0, maxSeconds: actuel.totalSeconds }, ...etapesSuivantes(data, th, suite)];
  return {
    targetTownHall: cible,
    totalSeconds: etapes.reduce((a, e) => a + e.thUpgradeSeconds + e.maxSeconds, 0),
    etapes,
    partial: actuel.partial,
    assumptions: [
      "Chaque HDV est maxé avant de passer au suivant ; pendant l'amélioration de l'Hôtel de Ville, les nouveaux niveaux ne sont pas encore débloqués.",
      "Mêmes réglages qu'aujourd'hui (ouvriers, Pass Or, rythme) pour tous les HDV suivants ; potions et livres comptés pour l'HDV actuel seulement.",
      `Les niveaux des prochains HDV viennent de la base ${data.meta.dataVersion} : une mise à jour du jeu peut les changer.`,
    ],
  };
}
