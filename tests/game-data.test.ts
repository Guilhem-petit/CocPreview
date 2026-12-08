/** Contrôles de cohérence sur la VRAIE base de données du jeu (data/game/). */
import { describe, expect, it } from "vitest";
import { GAME_DATA } from "@/lib/game-data";
import { buildingsForTownHall, countAt, maxLevelAt } from "@/lib/game-data/rules";
import { simulate, DEFAULT_SETTINGS } from "@/lib/engine/simulate";
import type { BuildingInstance } from "@/lib/engine/types";
import { buildDemoAnalysis } from "@/lib/vision/providers/demo";
import { postprocess } from "@/lib/vision/postprocess";

describe("base de données du jeu", () => {
  it("a des niveaux continus, des HDV croissants et des durées positives", () => {
    for (const b of GAME_DATA.buildings) {
      const lv = [...b.levels].sort((a, c) => a.level - c.level);
      lv.forEach((l, i) => {
        expect(l.level, `${b.id} niveau ${i + 1}`).toBe(i + 1);
        expect(l.seconds, `${b.id} niveau ${l.level}`).toBeGreaterThanOrEqual(0);
        if (i > 0) expect(l.th, `${b.id} niveau ${l.level}`).toBeGreaterThanOrEqual(lv[i - 1]!.th);
      });
    }
  });

  it("a des identifiants uniques", () => {
    const ids = GAME_DATA.buildings.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("donne 0 pour un village entièrement maxé, à chaque HDV", () => {
    for (let th = 1; th <= GAME_DATA.meta.maxTownHall; th++) {
      const instances: BuildingInstance[] = [];
      for (const { building, count } of buildingsForTownHall(GAME_DATA, th)) {
        for (let k = 0; k < count; k++) instances.push({ uid: `${building.id}-${k}`, buildingId: building.id, level: maxLevelAt(building, th), source: "joueur", confirmed: true });
      }
      const r = simulate(GAME_DATA, th, instances, { ...DEFAULT_SETTINGS, scope: { buildings: true, heroes: true, lab: false, pets: false, walls: true } });
      expect(r.totalSeconds, `HDV ${th}`).toBe(0);
    }
  });

  it("calcule un village HDV 15 à mi-chemin en moins de 200 ms", () => {
    const th = 15;
    const instances: BuildingInstance[] = [];
    for (const { building, count, maxLevel } of buildingsForTownHall(GAME_DATA, th)) {
      for (let k = 0; k < count; k++) instances.push({ uid: `${building.id}-${k}`, buildingId: building.id, level: Math.max(1, Math.floor(maxLevel / 2)), source: "joueur", confirmed: true });
    }
    const t0 = performance.now();
    const r = simulate(GAME_DATA, th, instances, { ...DEFAULT_SETTINGS, builders: 6 });
    expect(performance.now() - t0).toBeLessThan(200);
    expect(r.totalSeconds).toBeGreaterThan(0);
    expect(r.totalSeconds).toBeGreaterThanOrEqual(r.queues.builder!.lowerBound - 1);
    expect(countAt(GAME_DATA.buildings.find((b) => b.id === "town_hall")!, th)).toBe(1);
  });
});

describe("analyse de démonstration", () => {
  it("passe la validation et signale l'exemplaire absent et l'élément non reconnu", () => {
    const res = postprocess(GAME_DATA, buildDemoAnalysis(GAME_DATA), { provider: "demo", isDemo: true, width: 1600, height: 1000 });
    expect(res.isDemo).toBe(true);
    expect(res.calibrated).toBe(false);
    expect(res.detections.some((d) => d.buildingId === null)).toBe(true);
    expect(res.missing.some((m) => m.buildingId === "mortar")).toBe(true);
    for (const d of res.detections) {
      expect(d.box.x).toBeGreaterThanOrEqual(0);
      expect(d.box.x + d.box.width).toBeLessThanOrEqual(1.0001);
    }
  });

  it("retire un niveau impossible pour l'HDV au lieu de le corriger", () => {
    const raw = buildDemoAnalysis(GAME_DATA);
    const d = raw.detections.find((x) => x.buildingId === "cannon")!;
    d.level = 99;
    const res = postprocess(GAME_DATA, raw, { provider: "demo", isDemo: true, width: 1600, height: 1000 });
    const out = res.detections.find((x) => x.flags.some((f) => f.includes("impossible")))!;
    expect(out.level).toBeNull();
  });
});

describe("catégories", () => {
  it("le mur est dans la catégorie « mur » (exclu de la vérification et des exemplaires attendus)", () => {
    expect(GAME_DATA.buildings.find((b) => b.id === "wall")?.category).toBe("mur");
  });
});
