import { describe, expect, it } from "vitest";
import { GAME_DATA } from "@/lib/game-data";
import { findBuilding, maxLevelAt, TOWN_HALL_ID } from "@/lib/game-data/rules";
import { conseilHdv, SEUILS } from "@/lib/conseil-hdv";
import { newManualSession } from "@/lib/saisie";
import type { Session } from "@/lib/session";

/** Village de l'HDV `th` : tout au max, puis `niveau(id, max, precedent)` pour ajuster. */
function village(th: number, niveau?: (id: string, max: number, precedent: number) => number | null): Session {
  const s = newManualSession(GAME_DATA, th);
  return {
    ...s,
    items: s.items.map((i) => {
      if (!i.buildingId || i.buildingId === TOWN_HALL_ID) return i;
      const b = findBuilding(GAME_DATA, i.buildingId)!;
      const max = maxLevelAt(b, th);
      return { ...i, level: niveau ? niveau(i.buildingId, max, maxLevelAt(b, th - 1)) : max, confirmed: true };
    }),
  };
}
const estHeros = (id: string) => findBuilding(GAME_DATA, id)?.category === "heros";

describe("conseil pour passer à l'HDV suivant", () => {
  it("village au max : jauge pleine, « tu peux passer », aucune priorité", () => {
    const c = conseilHdv(GAME_DATA, village(15))!;
    expect(c.score).toBe(1);
    expect(c.verdict).toBe("pret");
    expect(c.suivant).toBe(16);
    expect(c.priorites).toHaveLength(0);
    expect(c.dureeHdvSuivant).toBeGreaterThan(0);
  });

  it("au dernier HDV : verdict « dernier », pas d'HDV suivant", () => {
    const c = conseilHdv(GAME_DATA, village(GAME_DATA.meta.maxTownHall))!;
    expect(c.verdict).toBe("dernier");
    expect(c.suivant).toBeNull();
  });

  it("juste arrivé à l'HDV (tout au max de l'HDV précédent) : jauge à 0, reste", () => {
    const c = conseilHdv(GAME_DATA, village(16, (_id, max, prec) => Math.min(max, prec)))!;
    expect(c.score).toBeLessThan(0.05);
    expect(c.verdict).toBe("rester");
  });

  it("les héros pèsent le plus et bloquent le passage", () => {
    const sansHeros = conseilHdv(GAME_DATA, village(16, (id, max, prec) => (estHeros(id) ? prec : max)))!;
    expect(sansHeros.parts.find((p) => p.groupe === "heros")!.avancement).toBe(0);
    expect(sansHeros.score).toBeCloseTo(0.5, 5);
    expect(sansHeros.verdict).toBe("rester");
    expect(sansHeros.priorites[0]!.groupe).toBe("heros");
    expect(sansHeros.priorites.every((p) => p.groupe === "heros")).toBe(true);

    const sansAigle = conseilHdv(GAME_DATA, village(16, (id, max, prec) => (id === "eagle_artillery" ? prec : max)))!;
    expect(sansAigle.score).toBeGreaterThan(sansHeros.score);
    expect(sansAigle.priorites[0]!.buildingId).toBe("eagle_artillery");
  });

  it("verdicts selon les seuils", () => {
    // Héros au max, défenses principales à moitié : « presque » ou « prêt » selon le score.
    const c = conseilHdv(GAME_DATA, village(16, (id, max, prec) => (estHeros(id) ? max : Math.round((max + prec) / 2))))!;
    expect(c.score).toBeGreaterThanOrEqual(SEUILS.presque);
    expect(["presque", "pret"]).toContain(c.verdict);
  });

  it("un niveau inconnu n'est jamais deviné : exclu et compté", () => {
    const c = conseilHdv(GAME_DATA, village(14, (id, max) => (id === "x_bow" ? null : max)))!;
    expect(c.inconnus).toBeGreaterThan(0);
    expect(c.score).toBe(1);
  });

  it("priorités : héros d'abord, puis défenses principales, puis le reste", () => {
    const c = conseilHdv(GAME_DATA, village(17, (_id, max, prec) => Math.min(max, prec)))!;
    const groupes = c.priorites.map((p) => p.groupe);
    const premier = (g: string) => groupes.indexOf(g as never);
    expect(premier("heros")).toBe(0);
    expect(premier("defenses")).toBeGreaterThan(premier("heros"));
    expect(premier("autres")).toBeGreaterThan(premier("defenses"));
  });
});
