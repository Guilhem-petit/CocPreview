import { describe, expect, it } from "vitest";
import { scheduleChains } from "@/lib/engine/schedule";
import { simulate, DEFAULT_SETTINGS } from "@/lib/engine/simulate";
import type { BuildingInstance, EngineSettings } from "@/lib/engine/types";
import { FIXTURE, FIXTURE_MERGE, H } from "./fixture";

const reglages = (r: Partial<EngineSettings> = {}): EngineSettings => ({
  ...DEFAULT_SETTINGS,
  builders: 2,
  scope: { buildings: true, heroes: true, lab: false, pets: false, walls: false },
  ...r,
});

const inst = (uid: string, buildingId: string, level: number | null): BuildingInstance =>
  ({ uid, buildingId, level, source: "joueur", confirmed: true });

/** Village HDV 3 complet (3 canons, 1 tour, 1 roi) aux niveaux donnés. */
const village = (c: [number, number, number], t: number, roi: number) => [
  inst("c1", "cannon", c[0]), inst("c2", "cannon", c[1]), inst("c3", "cannon", c[2]),
  inst("t1", "archer_tower", t), inst("r1", "barbarian_king", roi),
];

describe("ordonnancement des chaînes", () => {
  it("respecte l'ordre des niveaux (une chaîne n'est jamais parallélisée)", () => {
    const r = scheduleChains([{ id: "a", steps: [5, 5, 5] }], 4);
    expect(r.makespan).toBe(15);
  });

  it("répartit les chaînes indépendantes entre les ouvriers", () => {
    const r = scheduleChains([{ id: "a", steps: [10] }, { id: "b", steps: [10] }], 2);
    expect(r.makespan).toBe(10);
  });

  it("reste au-dessus de la borne basse et proche d'elle", () => {
    const chains = Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, steps: [3 + (i % 5), 7, 2 + (i % 3)] }));
    for (const n of [2, 3, 5, 6]) {
      const r = scheduleChains(chains, n);
      expect(r.makespan).toBeGreaterThanOrEqual(r.lowerBound - 1e-9);
      expect(r.makespan).toBeLessThanOrEqual(r.lowerBound * 1.35);
    }
  });

  it("donne la priorité à la chaîne la plus longue", () => {
    // Optimal : la chaîne longue démarre tout de suite → 20 (et non 22).
    const r = scheduleChains([{ id: "court", steps: [2] }, { id: "long", steps: [10, 10] }, { id: "moyen", steps: [8] }], 2);
    expect(r.makespan).toBe(20);
  });
});

describe("moteur de calcul", () => {
  it("renvoie 0 quand tout est au maximum", () => {
    const r = simulate(FIXTURE, 3, village([4, 4, 4], 3, 3), reglages());
    expect(r.totalSeconds).toBe(0);
    expect(r.remainingUpgrades).toBe(0);
    expect(r.progress).toBe(1);
    expect(r.partial).toBe(false);
  });

  it("ne fait pas qu'additionner les durées", () => {
    const r = simulate(FIXTURE, 3, village([3, 3, 3], 2, 1), reglages({ builders: 2 }));
    const somme = 3 * 10 * H + 20 * H + 10 * H;
    expect(r.queues.builder?.work).toBe(somme);
    expect(r.totalSeconds).toBeLessThan(somme);
    expect(r.totalSeconds).toBeGreaterThanOrEqual(r.queues.builder!.lowerBound);
  });

  it("plus d'ouvriers ⇒ temps inférieur ou égal", () => {
    const v = village([1, 2, 3], 1, 1);
    let precedent = Infinity;
    for (const n of [2, 3, 4, 5, 6]) {
      const t = simulate(FIXTURE, 3, v, reglages({ builders: n })).totalSeconds;
      expect(t).toBeLessThanOrEqual(precedent);
      precedent = t;
    }
  });

  it("le Pass Or réduit le temps", () => {
    const v = village([1, 2, 3], 1, 1);
    const sans = simulate(FIXTURE, 3, v, reglages()).totalSeconds;
    const avec = simulate(FIXTURE, 3, v, reglages({ goldPass: true })).totalSeconds;
    expect(avec).toBeCloseTo(sans * 0.8, 5);
  });

  it("les potions et les livres réduisent le temps", () => {
    const v = village([1, 2, 3], 1, 1);
    const base = simulate(FIXTURE, 3, v, reglages()).totalSeconds;
    expect(simulate(FIXTURE, 3, v, reglages({ builderPotions: 1 })).totalSeconds).toBe(base - 9 * H);
    expect(simulate(FIXTURE, 3, v, reglages({ booksOfBuilding: 1 })).totalSeconds).toBeLessThan(base);
  });

  it("un taux d'activité de 50 % double le temps", () => {
    const v = village([1, 2, 3], 1, 1);
    const plein = simulate(FIXTURE, 3, v, reglages()).totalSeconds;
    expect(simulate(FIXTURE, 3, v, reglages({ activity: 0.5 })).totalSeconds).toBeCloseTo(plein * 2, 5);
  });

  it("n'invente jamais un niveau inconnu : estimation partielle + fourchette haute", () => {
    const v = village([4, 4, 4], 3, 3);
    v[3] = inst("t1", "archer_tower", null);
    const r = simulate(FIXTURE, 3, v, reglages());
    expect(r.partial).toBe(true);
    expect(r.unknownInstances).toEqual(["t1"]);
    expect(r.totalSeconds).toBe(0);
    expect(r.upperBoundSeconds).toBe(24 * H); // de 1 à 3 : 4 h + 20 h
  });

  it("signale les exemplaires absents de la capture", () => {
    const r = simulate(FIXTURE, 3, [inst("c1", "cannon", 4)], reglages());
    expect(r.partial).toBe(true);
    expect(r.missing).toEqual(expect.arrayContaining([{ buildingId: "cannon", count: 2 }, { buildingId: "archer_tower", count: 1 }]));
  });

  it("signale un niveau supérieur au maximum de l'HDV", () => {
    const r = simulate(FIXTURE, 2, [inst("c1", "cannon", 4), inst("c2", "cannon", 3), inst("t1", "archer_tower", 2)], reglages());
    expect(r.overMax).toEqual(["c1"]);
  });

  it("respecte le périmètre choisi (héros exclus)", () => {
    const v = village([4, 4, 4], 3, 1);
    expect(simulate(FIXTURE, 3, v, reglages()).totalSeconds).toBe(10 * H);
    expect(simulate(FIXTURE, 3, v, reglages({ scope: { buildings: true, heroes: false, lab: false, pets: false, walls: false } })).totalSeconds).toBe(0);
  });
});

describe("fusions", () => {
  const data = { ...FIXTURE, buildings: [...FIXTURE.buildings, FIXTURE_MERGE] };

  it("compte une fusion restante après les bâtiments sources", () => {
    // 3 canons : 2 au niveau 3 (1 amélioration de 10 h chacun), 1 au max. Fusion : 6 h + 4 h.
    const v = [inst("c1", "cannon", 3), inst("c2", "cannon", 3), inst("c3", "cannon", 4), inst("t1", "archer_tower", 3), inst("r1", "barbarian_king", 3)];
    const r = simulate(data, 3, v, reglages({ builders: 2 }));
    // Sources choisies : c3 (déjà max) et un canon niveau 3 → fusion après 10 h → 10 + 6 + 4 = 20 h.
    expect(r.totalSeconds).toBe(20 * H);
    expect(r.assumptions.some((a) => a.includes("fusion"))).toBe(true);
    expect(r.missing).toEqual([]);
  });

  it("n'attend plus les canons absorbés quand la fusion est faite", () => {
    const v = [inst("c1", "cannon", 4), inst("d1", "double_cannon", 2), inst("t1", "archer_tower", 3), inst("r1", "barbarian_king", 3)];
    const r = simulate(data, 3, v, reglages());
    expect(r.missing).toEqual([]);
    expect(r.totalSeconds).toBe(0);
  });
});

describe("Hôtel de Ville", () => {
  it("ne compte jamais le passage à l'HDV suivant", async () => {
    const { GAME_DATA } = await import("@/lib/game-data");
    const { maxLevelAt, findBuilding } = await import("@/lib/game-data/rules");
    const th = findBuilding(GAME_DATA, "town_hall")!;
    expect(maxLevelAt(th, 15)).toBe(15);
    expect(maxLevelAt(th, GAME_DATA.meta.maxTownHall)).toBe(GAME_DATA.meta.maxTownHall);
  });
});
