import { describe, expect, it } from "vitest";
import { GAME_DATA } from "@/lib/game-data";
import { findBuilding } from "@/lib/game-data/rules";
import { newManualSession } from "@/lib/saisie";
import { computeResults } from "@/lib/village";

/** Village d'HDV 14 où tout est au niveau 1 (rien d'inconnu). */
function village() {
  const s = newManualSession(GAME_DATA, 14);
  return { ...s, items: s.items.map((i) => ({ ...i, level: i.buildingId === "town_hall" ? 14 : 1, confirmed: true })) };
}

describe("détail par catégorie", () => {
  it("chaque catégorie ne compte que ses propres améliorations", () => {
    const r = computeResults(GAME_DATA, village())!;
    const cat = (cle: string) => r.parCategorie.find((c) => c.cle === cle)!;
    const bat = cat("batiments").result;
    const heros = cat("heros").result;
    expect(bat.upgrades.length).toBeGreaterThan(0);
    expect(heros.upgrades.length).toBeGreaterThan(0);
    expect(bat.upgrades.every((j) => j.category !== "heros" && j.queue === "builder")).toBe(true);
    expect(heros.upgrades.every((j) => j.category === "heros")).toBe(true);
  });

  it("bâtiments et héros séparés : chacun plus court ou égal au total des ouvriers", () => {
    const r = computeResults(GAME_DATA, village())!;
    const total = r.main.queues.builder!.makespan;
    for (const cle of ["batiments", "heros"]) {
      const c = r.parCategorie.find((x) => x.cle === cle)!;
      expect(c.inclus).toBe(true);
      expect(c.result.queues.builder!.makespan).toBeLessThanOrEqual(total);
    }
    // Les deux ensemble remplissent la même file que le total : le travail s'additionne exactement.
    const travail = r.parCategorie.filter((c) => c.cle === "batiments" || c.cle === "heros")
      .reduce((a, c) => a + c.result.queues.builder!.work, 0);
    expect(travail).toBe(r.main.queues.builder!.work);
  });

  it("une catégorie décochée reste visible mais marquée hors du total", () => {
    const s = village();
    const r = computeResults(GAME_DATA, { ...s, settings: { ...s.settings, scope: { ...s.settings.scope, lab: false } } })!;
    const labo = r.parCategorie.find((c) => c.cle === "labo");
    if (GAME_DATA.research.some((x) => x.queue === "lab")) {
      expect(labo?.inclus).toBe(false);
      expect(labo?.result.upgrades.every((j) => findBuilding(GAME_DATA, j.buildingId)?.queue === "lab")).toBe(true);
    }
    expect(r.main.upgrades.some((j) => j.queue === "lab")).toBe(false);
  });
});

describe("estimation partielle : éléments nommés", () => {
  it("nomme les niveaux inconnus comme dans la saisie (« Canon n° 2 »)", async () => {
    const { detailPartiel } = await import("@/lib/village");
    const s = village();
    const canons = s.items.filter((i) => i.buildingId === "cannon");
    const items = s.items.map((i) => (i.uid === canons[1]!.uid || i.buildingId === "archer_queen" ? { ...i, level: null, confirmed: false } : i));
    const session = { ...s, items };
    const r = computeResults(GAME_DATA, session)!;
    const d = detailPartiel(GAME_DATA, session, r.main);
    expect(d.inconnus).toContain("Canon n° 2");
    expect(d.inconnus.some((n) => !n.includes("n°"))).toBe(true);
    expect(d.inconnus).toHaveLength(2);
  });
});
