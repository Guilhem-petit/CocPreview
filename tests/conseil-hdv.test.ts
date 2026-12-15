import { describe, expect, it } from "vitest";
import { GAME_DATA } from "@/lib/game-data";
import { findBuilding, maxLevelAt, TOWN_HALL_ID } from "@/lib/game-data/rules";
import { conseilHdv, familiersDebloques, libelleGroupe, POIDS, SEUILS } from "@/lib/conseil-hdv";
import { synchroniserRecherches } from "@/lib/profil";
import { newManualSession } from "@/lib/saisie";
import type { Session } from "@/lib/session";

/** Village de l'HDV `th` : tout au max, puis `niveau(id, max, precedent)` pour ajuster. */
function village(th: number, niveau?: (id: string, max: number, precedent: number) => number | null, labo = true): Session {
  const s = newManualSession(GAME_DATA, th);
  const items = synchroniserRecherches(GAME_DATA, th, s.items, { lab: labo, pets: labo });
  return {
    ...s,
    items: items.map((i) => {
      if (!i.buildingId || i.buildingId === TOWN_HALL_ID) return i;
      const b = findBuilding(GAME_DATA, i.buildingId) ?? GAME_DATA.research.find((r) => r.id === i.buildingId)!;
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

  it("poids : défenses principales 40 %, héros 35 %, labo et familiers 15 %, reste 10 %", () => {
    expect(POIDS).toEqual({ heros: 0.35, defenses: 0.4, labo: 0.15, autres: 0.1 });
    expect(Object.values(POIDS).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
  });

  it("le labo et les familiers comptent pour 15 %", () => {
    const estLabo = (id: string) => GAME_DATA.research.some((r) => r.id === id);
    const c = conseilHdv(GAME_DATA, village(16, (id, max, prec) => (estLabo(id) ? Math.min(max, prec) : max)))!;
    expect(c.parts.find((p) => p.groupe === "labo")!.avancement).toBe(0);
    expect(c.score).toBeCloseTo(0.85, 5);
    expect(c.priorites.some((p) => p.groupe === "labo")).toBe(true);
  });

  it("familiers seulement une fois leur maison débloquée", () => {
    expect(familiersDebloques(GAME_DATA, 13)).toBe(false);
    expect(familiersDebloques(GAME_DATA, 14)).toBe(true);
    expect(libelleGroupe("labo", GAME_DATA, 13)).toBe("Laboratoire");
    expect(libelleGroupe("labo", GAME_DATA, 15)).toBe("Laboratoire et familiers");
    const c13 = conseilHdv(GAME_DATA, village(13, (_id, max, prec) => Math.min(max, prec)))!;
    expect(c13.priorites.some((p) => GAME_DATA.research.find((r) => r.id === p.buildingId)?.queue === "pet")).toBe(false);
    const c15 = conseilHdv(GAME_DATA, village(15, (_id, max, prec) => Math.min(max, prec)))!;
    expect(c15.priorites.some((p) => GAME_DATA.research.find((r) => r.id === p.buildingId)?.queue === "pet")).toBe(true);
  });

  it("sans labo renseigné, les autres groupes se partagent la jauge", () => {
    const c = conseilHdv(GAME_DATA, village(16, (id, max, prec) => (estHeros(id) ? prec : max), false))!;
    expect(c.parts.find((p) => p.groupe === "labo")!.avancement).toBeNull();
    expect(c.score).toBeCloseTo(1 - 0.35 / 0.85, 5);
  });

  it("des héros en retard bloquent le passage", () => {
    const sansHeros = conseilHdv(GAME_DATA, village(16, (id, max, prec) => (estHeros(id) ? prec : max)))!;
    expect(sansHeros.parts.find((p) => p.groupe === "heros")!.avancement).toBe(0);
    expect(sansHeros.score).toBeCloseTo(0.65, 5);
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

  it("priorités : héros, défenses principales, labo et familiers, puis le reste", () => {
    const c = conseilHdv(GAME_DATA, village(17, (_id, max, prec) => Math.min(max, prec)))!;
    const groupes = c.priorites.map((p) => p.groupe);
    const premier = (g: string) => groupes.indexOf(g as never);
    expect(premier("heros")).toBe(0);
    expect(premier("defenses")).toBeGreaterThan(premier("heros"));
    expect(premier("labo")).toBeGreaterThan(premier("defenses"));
    expect(premier("autres")).toBeGreaterThan(premier("labo"));
  });
});
