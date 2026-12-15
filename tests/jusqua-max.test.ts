import { describe, expect, it } from "vitest";
import { GAME_DATA } from "@/lib/game-data";
import { DEFAULT_SETTINGS, simulate } from "@/lib/engine/simulate";
import { jusquauMax, villageMaxe } from "@/lib/engine/jusqua-max";

const MAX = GAME_DATA.meta.maxTownHall;
const tout = { ...DEFAULT_SETTINGS, scope: { ...DEFAULT_SETTINGS.scope, heroes: true } };

describe("jusqu'au dernier HDV", () => {
  it("un village maxé à chaque HDV donne 0 pour cet HDV", () => {
    for (let t = 1; t <= MAX; t++) {
      const r = simulate(GAME_DATA, t, villageMaxe(GAME_DATA, t), tout);
      expect(r.totalSeconds, `HDV ${t}`).toBe(0);
      expect(r.missing, `HDV ${t}`).toEqual([]);
    }
  });

  it("au dernier HDV, le temps jusqu'au max est celui de l'HDV actuel", () => {
    const actuel = simulate(GAME_DATA, MAX, villageMaxe(GAME_DATA, MAX), tout);
    const r = jusquauMax(GAME_DATA, MAX, actuel, tout);
    expect(r.totalSeconds).toBe(0);
    expect(r.etapes).toHaveLength(1);
  });

  it("chaque HDV de plus ajoute du temps, Hôtel de Ville compris", () => {
    let precedent = 0;
    for (let t = MAX - 1; t >= 10; t--) {
      const actuel = simulate(GAME_DATA, t, villageMaxe(GAME_DATA, t), tout);
      const r = jusquauMax(GAME_DATA, t, actuel, tout);
      expect(r.etapes.map((e) => e.th)).toEqual(Array.from({ length: MAX - t + 1 }, (_, k) => t + k));
      expect(r.etapes.slice(1).every((e) => e.thUpgradeSeconds > 0 && e.maxSeconds > 0), `HDV ${t}`).toBe(true);
      expect(r.totalSeconds, `HDV ${t}`).toBeGreaterThan(precedent);
      precedent = r.totalSeconds;
    }
  });

  it("plus d'ouvriers ne rallonge jamais le temps jusqu'au max", () => {
    const actuel = (b: number) => simulate(GAME_DATA, 12, villageMaxe(GAME_DATA, 12), { ...tout, builders: b });
    const r5 = jusquauMax(GAME_DATA, 12, actuel(5), { ...tout, builders: 5 });
    const r6 = jusquauMax(GAME_DATA, 12, actuel(6), { ...tout, builders: 6 });
    expect(r6.totalSeconds).toBeLessThanOrEqual(r5.totalSeconds);
  });
});

describe("goulot d'étranglement", () => {
  it("un héros très en retard fixe la durée : 5 et 6 ouvriers donnent le même temps, et le goulot est nommé", () => {
    const v = villageMaxe(GAME_DATA, 15).map((i) => (i.buildingId === "archer_queen" ? { ...i, level: i.level! - 25 } : i));
    const r5 = simulate(GAME_DATA, 15, v, { ...tout, builders: 5 });
    const r6 = simulate(GAME_DATA, 15, v, { ...tout, builders: 6 });
    expect(r6.totalSeconds).toBe(r5.totalSeconds);
    expect(r5.bottleneck?.buildingId).toBe("archer_queen");
    expect(r5.bottleneck?.levels).toBe(25);
  });

  it("pas de goulot quand le travail est bien réparti", () => {
    const v = villageMaxe(GAME_DATA, 12).map((i) => ({ ...i, level: i.buildingId === "town_hall" ? 12 : 1 }));
    expect(simulate(GAME_DATA, 12, v, tout).bottleneck).toBeNull();
  });
});
