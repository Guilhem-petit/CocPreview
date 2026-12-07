/**
 * Ordonnancement des améliorations sur une file de N travailleurs (ouvriers, labo, familiers).
 *
 * Chaque exemplaire forme une CHAÎNE : le niveau n+1 ne peut commencer qu'après le niveau n,
 * et deux ouvriers ne travaillent jamais sur le même bâtiment en même temps.
 * Une chaîne peut dépendre d'autres chaînes (`dependsOn`) : c'est le cas des FUSIONS
 * (ex. Tour multi-archères = 2 Tours d'archères au niveau maximum) qui ne peuvent commencer
 * qu'une fois les bâtiments sources terminés.
 *
 * Heuristique : dès qu'un travailleur est libre, il prend la chaîne disponible dont le chemin
 * restant (travail propre + plus long travail des chaînes qui en dépendent) est le plus long.
 * Le résultat est comparé à la borne basse max(chemin critique, travail total ÷ N).
 */
import type { QueueResult } from "./types";

export interface Chain {
  id: string;
  /** Durées successives (secondes) des améliorations de cette chaîne, dans l'ordre. */
  steps: number[];
  /** Chaînes qui doivent être entièrement terminées avant le début de celle-ci. */
  dependsOn?: string[];
}

export interface ScheduledStep {
  chainId: string;
  stepIndex: number;
  worker: number;
  start: number;
  end: number;
}

export interface ScheduleOutput extends QueueResult {
  timeline: ScheduledStep[];
}

const somme = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export function scheduleChains(chains: Chain[], workers: number): ScheduleOutput {
  const n = Math.max(1, Math.floor(workers));
  const ids = new Set(chains.map((c) => c.id));
  // On garde toutes les chaînes (même vides) : une fusion peut dépendre d'une source déjà maxée.
  const byId = new Map(chains.map((c) => [c.id, { ...c, dependsOn: (c.dependsOn ?? []).filter((d) => ids.has(d)) }]));
  const remaining = new Map(chains.map((c) => [c.id, somme(c.steps)]));
  const nextStep = new Map(chains.map((c) => [c.id, 0]));
  const chainFree = new Map(chains.map((c) => [c.id, 0]));
  const work = somme([...remaining.values()]);

  // Chemin restant = travail propre + plus long chemin des chaînes dépendantes (calcul statique).
  const dependants = new Map<string, string[]>();
  for (const c of byId.values()) for (const d of c.dependsOn) dependants.set(d, [...(dependants.get(d) ?? []), c.id]);
  const tailMemo = new Map<string, number>();
  const tail = (id: string, seen = new Set<string>()): number => {
    if (tailMemo.has(id)) return tailMemo.get(id)!;
    if (seen.has(id)) return 0; // cycle impossible en pratique ; on se protège quand même
    seen.add(id);
    const t = Math.max(0, ...(dependants.get(id) ?? []).map((x) => somme(byId.get(x)!.steps) + tail(x, seen)));
    tailMemo.set(id, t);
    return t;
  };
  let critique = 0;
  let critiqueId: string | null = null;
  for (const id of byId.keys()) {
    const v = somme(byId.get(id)!.steps) + tail(id);
    if (v > critique) { critique = v; critiqueId = id; }
  }

  const termine = (id: string) => (nextStep.get(id) ?? 0) >= (byId.get(id)?.steps.length ?? 0);
  /** Instant où la chaîne peut avancer ; null si une dépendance n'est pas encore planifiée. */
  const pret = (id: string): number | null => {
    let t = chainFree.get(id) ?? 0;
    for (const d of byId.get(id)!.dependsOn) {
      if (!termine(d)) return null;
      t = Math.max(t, chainFree.get(d) ?? 0);
    }
    return t;
  };

  const workerFree = new Array<number>(n).fill(0);
  const timeline: ScheduledStep[] = [];
  let jobs = 0;

  for (;;) {
    const pending = [...byId.values()].filter((c) => !termine(c.id));
    if (pending.length === 0) break;

    let w = 0;
    for (let i = 1; i < n; i++) if ((workerFree[i] ?? 0) < (workerFree[w] ?? 0)) w = i;
    const t = workerFree[w] ?? 0;

    const prets = pending.map((c) => ({ c, r: pret(c.id) })).filter((x): x is { c: (typeof pending)[number]; r: number } => x.r !== null);
    if (prets.length === 0) break; // dépendances impossibles à satisfaire (ne devrait pas arriver)

    const dispo = prets.filter((x) => x.r <= t);
    const prio = (id: string) => (remaining.get(id) ?? 0) + tail(id);
    const choix = dispo.length > 0
      ? dispo.reduce((a, b) => (prio(b.c.id) > prio(a.c.id) ? b : a))
      : prets.reduce((a, b) => (b.r < a.r ? b : a));
    const start = Math.max(t, choix.r);

    const idx = nextStep.get(choix.c.id) ?? 0;
    const duree = choix.c.steps[idx] ?? 0;
    const end = start + duree;
    if (duree > 0) {
      timeline.push({ chainId: choix.c.id, stepIndex: idx, worker: w, start, end });
      workerFree[w] = end;
      jobs++;
    }
    chainFree.set(choix.c.id, duree > 0 ? end : choix.r);
    nextStep.set(choix.c.id, idx + 1);
    remaining.set(choix.c.id, (remaining.get(choix.c.id) ?? 0) - duree);
  }

  const makespan = Math.max(0, ...timeline.map((s) => s.end));
  return { makespan, work, lowerBound: Math.max(critique, work / n), criticalPath: critique, criticalChain: critiqueId,
    workers: n, jobs, timeline };
}
