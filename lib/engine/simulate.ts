/**
 * Moteur de calcul de Clash Progress : temps estimé restant avant de maxer l'HDV actuel.
 *
 * Étapes :
 * 1. Pour chaque exemplaire connu : chaîne d'améliorations de son niveau actuel au maximum de l'HDV.
 * 2. Réductions : Pass Or (par file), livres de construction (sur les plus longues améliorations).
 * 3. Ordonnancement par file : ouvriers (N), laboratoire (1), maison des familiers (1).
 *    Les files travaillent en parallèle : le total est le maximum des files.
 * 4. Potions d'ouvrier : chaque potion fait gagner (multiplicateur − 1) × durée à tous les ouvriers.
 * 5. Activité : le temps est divisé par la part de temps où les ouvriers travaillent vraiment.
 * 6. Transparence : estimation partielle si des niveaux sont inconnus ou des bâtiments absents,
 *    fourchette haute, hypothèses en français.
 *
 * Le moteur est pur : il ne lit ni réseau, ni disque, ni DOM.
 */
import type { Category, GameData, Queue } from "../game-data/types";
import { consumedByMerges, countAt, findBuilding, maxLevelAt, mergeRecipe, secondsBetween, upgradeSteps } from "../game-data/rules";
import { scheduleChains, type Chain } from "./schedule";
import type { BuildingInstance, CategoryProgress, EngineResult, EngineSettings, QueueResult, UpgradeJob } from "./types";

const HEURE = 3600;

/** Le bâtiment entre-t-il dans le périmètre choisi par le joueur ? */
function inScope(category: Category, queue: Queue, s: EngineSettings): boolean {
  if (category === "heros") return s.scope.heroes;
  if (category === "mur") return s.scope.walls;
  if (queue === "lab") return s.scope.lab;
  if (queue === "pet") return s.scope.pets;
  return s.scope.buildings;
}

/** Réduction du Pass Or applicable à une file. */
function goldPassFactor(data: GameData, queue: Queue, s: EngineSettings): number {
  if (!s.goldPass) return 1;
  const gp = data.bonuses.goldPass;
  if (queue === "builder") return 1 - gp.builderTimeReduction;
  if (queue === "lab" || queue === "pet") return 1 - gp.labTimeReduction;
  return 1;
}

/** Construit la liste des améliorations restantes d'un exemplaire. */
function jobsFor(data: GameData, inst: BuildingInstance, th: number, s: EngineSettings, levelOverride?: number): UpgradeJob[] {
  const b = findBuilding(data, inst.buildingId);
  if (!b) return [];
  const from = levelOverride ?? inst.level ?? 0;
  const max = maxLevelAt(b, th);
  const factor = goldPassFactor(data, b.queue, s);
  // Niveau 1 d'une troupe, d'un sort ou d'un familier : débloqué par un bâtiment, sans recherche.
  const steps = upgradeSteps(b, from, max).filter((l) => b.queue === "builder" || b.queue === "none" || l.seconds > 0);
  // Amélioration déjà lancée en jeu : son temps restant (déjà réduit par le Pass Or) remplace
  // la durée complète du premier niveau. Ignoré quand le niveau de départ est forcé (levelOverride).
  const enCours = levelOverride === undefined && inst.remainingSeconds !== undefined ? inst.remainingSeconds : null;
  return steps.map((l, k) => ({
    instanceUid: inst.uid,
    buildingId: b.id,
    category: b.category,
    queue: b.queue,
    fromLevel: l.level - 1,
    toLevel: l.level,
    baseSeconds: l.seconds,
    seconds: b.queue === "none" ? 0 : k === 0 && enCours !== null ? Math.min(enCours, l.seconds) : l.seconds * factor,
  }));
}

/** Applique les livres de construction aux plus longues améliorations des ouvriers. */
function applyBooks(jobs: UpgradeJob[], books: number): number {
  const candidats = jobs.filter((j) => j.queue === "builder" && j.seconds > 0).sort((a, b) => b.seconds - a.seconds);
  let utilises = 0;
  for (const j of candidats.slice(0, Math.max(0, Math.floor(books)))) {
    j.seconds = 0;
    utilises++;
  }
  return utilises;
}

/** Ordonnance toutes les files et renvoie le temps total (avant potions et activité). */
function scheduleAll(jobs: UpgradeJob[], s: EngineSettings, deps: Map<string, string[]>) {
  const queues: Partial<Record<Queue, QueueResult>> = {};
  const workersBy: Record<Exclude<Queue, "none">, number> = { builder: s.builders, lab: 1, pet: 1 };
  for (const q of ["builder", "lab", "pet"] as const) {
    const qJobs = jobs.filter((j) => j.queue === q);
    if (qJobs.length === 0) continue;
    const chains = new Map<string, Chain>();
    for (const j of qJobs) {
      const c = chains.get(j.instanceUid) ?? { id: j.instanceUid, steps: [], dependsOn: deps.get(j.instanceUid) };
      c.steps.push(j.seconds);
      chains.set(j.instanceUid, c);
    }
    const out = scheduleChains([...chains.values()], workersBy[q]);
    queues[q] = { makespan: out.makespan, work: out.work, lowerBound: out.lowerBound, criticalPath: out.criticalPath,
      criticalChain: out.criticalChain, workers: out.workers, jobs: out.jobs };
  }
  return queues;
}

function queuesHave(jobs: UpgradeJob[], q: Queue): boolean {
  return jobs.some((j) => j.queue === q && j.seconds > 0);
}

/** Temps total après potions et taux d'activité. */
function finalize(queues: Partial<Record<Queue, QueueResult>>, data: GameData, s: EngineSettings): number {
  const potion = data.bonuses.builderPotion;
  const gainPotions = Math.max(0, s.builderPotions) * potion.durationHours * HEURE * (potion.speedMultiplier - 1);
  const builder = Math.max(0, (queues.builder?.makespan ?? 0) - gainPotions);
  const autres = Math.max(queues.lab?.makespan ?? 0, queues.pet?.makespan ?? 0);
  const activite = Math.min(1, Math.max(0.05, s.activity));
  return Math.max(builder, autres) / activite;
}

export function simulate(data: GameData, townHall: number, instances: BuildingInstance[], s: EngineSettings): EngineResult {
  const partialReasons: string[] = [];
  const assumptions: string[] = [];
  const unknownInstances: string[] = [];
  const overMax: string[] = [];
  const jobs: UpgradeJob[] = [];
  const upperJobs: UpgradeJob[] = [];
  const progress = new Map<Category, CategoryProgress>();

  const inclus = instances.filter((i) => {
    const b = findBuilding(data, i.buildingId);
    return b && inScope(b.category, b.queue, s);
  });

  for (const inst of inclus) {
    const b = findBuilding(data, inst.buildingId)!;
    const max = maxLevelAt(b, townHall);
    const total = secondsBetween(b, 0, max);
    const p = progress.get(b.category) ?? { category: b.category, doneSeconds: 0, totalSeconds: 0, remainingUpgrades: 0 };

    if (inst.level === null) {
      // Niveau inconnu : jamais deviné. Exclu de l'estimation centrale, compté dans la fourchette haute.
      unknownInstances.push(inst.uid);
      upperJobs.push(...jobsFor(data, inst, townHall, s, 1));
      p.remainingUpgrades += Math.max(0, max - 1);
    } else {
      if (inst.level > max) overMax.push(inst.uid);
      const j = jobsFor(data, inst, townHall, s);
      jobs.push(...j);
      upperJobs.push(...jobsFor(data, inst, townHall, s));
      // La progression n'utilise que les niveaux connus (un inconnu ne compte ni pour ni contre).
      p.totalSeconds += total;
      p.doneSeconds += secondsBetween(b, 0, Math.min(inst.level, max));
      p.remainingUpgrades += j.length;
    }
    progress.set(b.category, p);
  }

  // Fusions restantes (Tour multi-archères, Canon à ricochet…) : le bâtiment fusionné ne peut
  // être construit qu'une fois ses bâtiments sources au niveau requis (dépendance de chaînes).
  const present = new Map<string, number>();
  for (const i of instances) present.set(i.buildingId, (present.get(i.buildingId) ?? 0) + 1);
  const consumed = consumedByMerges(data, townHall, present);
  const deps = new Map<string, string[]>();
  const reserved = new Set<string>();
  let fusions = 0;
  let fusionsImpossibles = 0;
  for (const b of data.buildings) {
    const recipe = mergeRecipe(b, townHall);
    if (!recipe || !inScope(b.category, b.queue, s)) continue;
    const aFaire = Math.max(0, countAt(b, townHall) - (present.get(b.id) ?? 0));
    for (let k = 0; k < aFaire; k++) {
      const sources: string[] = [];
      let possible = true;
      for (const src of recipe) {
        const candidats = instances
          .filter((i) => i.buildingId === src.id && !reserved.has(i.uid) && !sources.includes(i.uid))
          .sort((a, c) => (c.level ?? -1) - (a.level ?? -1));
        if (candidats.length < src.count) { possible = false; break; }
        sources.push(...candidats.slice(0, src.count).map((c) => c.uid));
      }
      if (!possible) { fusionsImpossibles++; continue; }
      sources.forEach((u) => reserved.add(u));
      const uid = `fusion:${b.id}:${k + 1}`;
      const j = jobsFor(data, { uid, buildingId: b.id, level: 0, source: "joueur", confirmed: false }, townHall, s);
      jobs.push(...j);
      upperJobs.push(...j.map((x) => ({ ...x })));
      deps.set(uid, sources);
      fusions++;
      const p = progress.get(b.category) ?? { category: b.category, doneSeconds: 0, totalSeconds: 0, remainingUpgrades: 0 };
      p.totalSeconds += secondsBetween(b, 0, maxLevelAt(b, townHall));
      p.remainingUpgrades += j.length;
      progress.set(b.category, p);
    }
  }

  // Exemplaires attendus à cet HDV mais absents des données du joueur.
  const missing: { buildingId: string; count: number }[] = [];
  for (const b of data.buildings) {
    // Les murs se comptent par centaines et sans durée : on ne les exige pas un par un.
    // Les bâtiments fusionnés sont traités plus haut (fusions restantes).
    if (b.category === "mur" || !inScope(b.category, b.queue, s) || mergeRecipe(b, townHall)) continue;
    const attendu = countAt(b, townHall) - (consumed.get(b.id) ?? 0);
    if (attendu === 0 || maxLevelAt(b, townHall) === 0) continue;
    const present = instances.filter((i) => i.buildingId === b.id).length;
    if (present < attendu) {
      missing.push({ buildingId: b.id, count: attendu - present });
      // Fourchette haute : un exemplaire absent peut être à construire entièrement.
      for (let k = 0; k < attendu - present; k++) {
        upperJobs.push(...jobsFor(data, { uid: `manquant:${b.id}:${k}`, buildingId: b.id, level: 0, source: "joueur", confirmed: false }, townHall, s));
      }
    }
  }

  // Troupes, sorts, engins, brigades et familiers débloqués à cet HDV mais non renseignés.
  const recherchesManquantes = { lab: 0, pet: 0 };
  for (const r of data.research) {
    if (!inScope(r.category, r.queue, s) || countAt(r, townHall) === 0 || maxLevelAt(r, townHall) <= 1) continue;
    if (instances.some((i) => i.buildingId === r.id)) continue;
    if (r.queue === "lab" || r.queue === "pet") recherchesManquantes[r.queue]++;
    missing.push({ buildingId: r.id, count: 1 });
    upperJobs.push(...jobsFor(data, { uid: `manquant:${r.id}`, buildingId: r.id, level: 1, source: "joueur", confirmed: false }, townHall, s));
  }

  const livres = applyBooks(jobs, s.booksOfBuilding);
  applyBooks(upperJobs, s.booksOfBuilding);
  const queues = scheduleAll(jobs, s, deps);
  const totalSeconds = finalize(queues, data, s);

  // Transparence : raisons d'une estimation partielle.
  if (unknownInstances.length > 0)
    partialReasons.push(`${unknownInstances.length} élément(s) au niveau inconnu ne sont pas comptés dans l'estimation centrale.`);
  const nbRecherches = recherchesManquantes.lab + recherchesManquantes.pet;
  const nbManquants = missing.reduce((a, m) => a + m.count, 0);
  if (recherchesManquantes.lab > 0)
    partialReasons.push(`${recherchesManquantes.lab} troupe(s), sort(s) ou engin(s) de l'HDV ${townHall} sans niveau : importe ton profil avec ton tag joueur ou saisis-les.`);
  if (recherchesManquantes.pet > 0)
    partialReasons.push(`${recherchesManquantes.pet} familier(s) de l'HDV ${townHall} sans niveau : importe ton profil avec ton tag joueur ou saisis-les.`);
  if (nbManquants - nbRecherches > 0)
    partialReasons.push(`${nbManquants - nbRecherches} exemplaire(s) attendus pour l'HDV ${townHall} n'apparaissent pas : complète-les pour une estimation complète.`);
  if (fusionsImpossibles > 0)
    partialReasons.push(`${fusionsImpossibles} fusion(s) restante(s) sans assez de bâtiments sources visibles : complète le village.`);
  if (overMax.length > 0)
    partialReasons.push(`${overMax.length} niveau(x) dépassent le maximum de l'HDV ${townHall} : vérifie-les.`);
  if (s.scope.lab && data.research.filter((r) => r.queue === "lab").length === 0)
    partialReasons.push("Laboratoire demandé mais les données des troupes et sorts ne sont pas encore disponibles.");
  if (s.scope.pets && data.research.filter((r) => r.queue === "pet").length === 0)
    partialReasons.push("Familiers demandés mais leurs données ne sont pas encore disponibles.");
  if ((s.scope.lab && queuesHave(jobs, "lab")) || (s.scope.pets && queuesHave(jobs, "pet")))
    assumptions.push("Laboratoire et maison des familiers : une recherche est supposée possible dès que l'HDV la débloque (le niveau du laboratoire ou de la maison des familiers n'est pas attendu) ; assistant du labo, potions et livres de recherche non comptés.");
  const nonVerifies = jobs.filter((j) => {
    const b = findBuilding(data, j.buildingId);
    return b?.levels.find((l) => l.level === j.toLevel)?.verified === false;
  }).length;
  if (nonVerifies > 0)
    assumptions.push(`${nonVerifies} durée(s) d'amélioration proviennent de données non encore recoupées (base ${data.meta.dataVersion}).`);

  // Hypothèses affichées à côté du résultat.
  assumptions.push(`${s.builders} ouvrier(s) ; le laboratoire et la maison des familiers travaillent en parallèle.`);
  assumptions.push(s.goldPass
    ? `Pass Or actif : durées des ouvriers réduites de ${Math.round(data.bonuses.goldPass.builderTimeReduction * 100)} %.`
    : "Sans Pass Or.");
  if (s.builderPotions > 0) assumptions.push(`${s.builderPotions} potion(s) d'ouvrier utilisée(s) quand tous les ouvriers sont occupés.`);
  if (livres > 0) assumptions.push(`${livres} livre(s) de construction utilisé(s) sur les plus longues améliorations.`);
  assumptions.push(s.activity >= 1
    ? "Ouvriers jamais inactifs et ressources toujours suffisantes (temps minimal)."
    : `Ouvriers actifs ${Math.round(s.activity * 100)} % du temps.`);
  const enCours = inclus.filter((i) => i.level !== null && i.remainingSeconds !== undefined).length;
  if (enCours > 0) assumptions.push(`${enCours} amélioration(s) déjà lancée(s) en jeu : comptée(s) avec leur temps restant.`);
  if (fusions > 0) assumptions.push(`${fusions} fusion(s) restante(s) comptée(s) : elles démarrent quand leurs bâtiments sources sont au maximum.`);
  if (s.scope.walls) assumptions.push("Murs : amélioration instantanée, limitée par les ressources (aucune durée ajoutée).");
  assumptions.push(`Données du jeu : version ${data.meta.dataVersion} (${data.meta.gameUpdate}).`);

  let upperBoundSeconds: number | undefined;
  if (unknownInstances.length > 0 || nbManquants > 0) {
    upperBoundSeconds = finalize(scheduleAll(upperJobs, s, deps), data, s);
  }

  const byCategory = [...progress.values()];
  const done = byCategory.reduce((a, c) => a + c.doneSeconds, 0);
  const tot = byCategory.reduce((a, c) => a + c.totalSeconds, 0);
  const timed = jobs.filter((j) => j.queue !== "none");

  // Goulot : le chemin critique des ouvriers dépasse le travail réparti entre eux.
  let bottleneck: EngineResult["bottleneck"] = null;
  const qb = queues.builder;
  if (qb?.criticalChain && qb.criticalPath > 0 && qb.criticalPath >= qb.work / qb.workers) {
    const chaine = jobs.filter((j) => j.instanceUid === qb.criticalChain);
    if (chaine[0]) bottleneck = { buildingId: chaine[0].buildingId, levels: chaine.length, seconds: qb.criticalPath };
  }

  // File qui fixe la date de fin : quand c'est le laboratoire ou la maison des familiers,
  // aucun ouvrier en plus ne rapproche la fin.
  const potion = data.bonuses.builderPotion;
  const gainPotions = Math.max(0, s.builderPotions) * potion.durationHours * HEURE * (potion.speedMultiplier - 1);
  const dureeFile = { builder: Math.max(0, (queues.builder?.makespan ?? 0) - gainPotions), lab: queues.lab?.makespan ?? 0, pet: queues.pet?.makespan ?? 0 };
  let limitingQueue: EngineResult["limitingQueue"] = null;
  for (const q of ["builder", "lab", "pet"] as const) {
    if (dureeFile[q] > 0 && (limitingQueue === null || dureeFile[q] > dureeFile[limitingQueue])) limitingQueue = q;
  }
  if (limitingQueue !== "builder") bottleneck = null;

  return {
    totalSeconds,
    queues,
    limitingQueue,
    remainingUpgrades: jobs.filter((j) => j.queue !== "none" || s.scope.walls).length,
    progress: tot > 0 ? done / tot : 1,
    byCategory,
    longestUpgrades: [...timed].sort((a, b) => b.baseSeconds - a.baseSeconds).slice(0, 8),
    upgrades: jobs,
    partial: partialReasons.length > 0,
    partialReasons,
    assumptions,
    upperBoundSeconds,
    unknownInstances,
    bottleneck,
    missing,
    overMax,
    dataVersion: data.meta.dataVersion,
  };
}

/** Réglages par défaut proposés au joueur. */
export const DEFAULT_SETTINGS: EngineSettings = {
  builders: 5,
  goldPass: false,
  builderPotions: 0,
  booksOfBuilding: 0,
  activity: 1,
  scope: { buildings: true, heroes: true, lab: false, pets: false, walls: false },
};
