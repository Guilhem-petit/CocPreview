import { describe, expect, it } from "vitest";
import { GAME_DATA } from "@/lib/game-data";
import { countAt, findBuilding, maxLevelAt } from "@/lib/game-data/rules";
import { lignesSaisie, newManualSession, synchroniser } from "@/lib/saisie";
import { computeResults } from "@/lib/village";
import type { ItemState } from "@/lib/session";

const auMax = (items: ItemState[], th: number) => items.map((i) => ({
  ...i, level: i.level ?? maxLevelAt(findBuilding(GAME_DATA, i.buildingId!)!, th), confirmed: true,
}));

describe("saisie manuelle", () => {
  it("liste exactement les exemplaires de l'HDV choisi, sans murs", () => {
    const s = newManualSession(GAME_DATA, 12);
    const canons = s.items.filter((i) => i.buildingId === "cannon").length;
    expect(canons).toBe(countAt(findBuilding(GAME_DATA, "cannon")!, 12));
    expect(s.items.some((i) => i.buildingId === "wall")).toBe(false);
    expect(s.items.find((i) => i.buildingId === "town_hall")?.level).toBe(12);
  });

  it("un village saisi au maximum donne 0 et une estimation complète (HDV 1 à 15)", () => {
    for (let th = 1; th <= 15; th++) {
      const s = newManualSession(GAME_DATA, th);
      const r = computeResults(GAME_DATA, { ...s, items: auMax(s.items, th) })!;
      expect(r.main.totalSeconds, `HDV ${th}`).toBe(0);
      expect(r.main.partial, `HDV ${th}`).toBe(false);
    }
  });

  it("une case vide n'est jamais devinée : estimation partielle", () => {
    const s = newManualSession(GAME_DATA, 10);
    const items = auMax(s.items, 10).map((i, k) => (k === 1 ? { ...i, level: null, confirmed: false } : i));
    const r = computeResults(GAME_DATA, { ...s, items })!;
    expect(r.main.partial).toBe(true);
    expect(r.main.unknownInstances).toHaveLength(1);
  });

  it("les fusions déjà faites retirent leurs bâtiments sources de la liste", () => {
    const s = newManualSession(GAME_DATA, 16);
    const tours = s.items.filter((i) => i.buildingId === "archer_tower").length;
    const fusion = (n: number): ItemState => ({ uid: `f${n}`, buildingId: "multi_archer_tower", level: 1, confirmed: true, manual: true });
    const apres = synchroniser(GAME_DATA, 16, [...s.items, fusion(1), fusion(2)]);
    expect(apres.filter((i) => i.buildingId === "archer_tower").length).toBe(tours - 4);
    expect(apres.filter((i) => i.buildingId === "multi_archer_tower").length).toBe(2);
    // Village au max avec toutes les fusions faites : 0.
    const max = countAt(findBuilding(GAME_DATA, "multi_archer_tower")!, 16);
    const toutes = synchroniser(GAME_DATA, 16, [...s.items, ...Array.from({ length: max }, (_, k) => fusion(k))]);
    const ric = countAt(findBuilding(GAME_DATA, "ricochet_cannon")!, 16);
    const toutes2 = synchroniser(GAME_DATA, 16, [...toutes, ...Array.from({ length: ric }, (_, k): ItemState => ({ uid: `r${k}`, buildingId: "ricochet_cannon", level: 1, confirmed: true, manual: true }))]);
    const r = computeResults(GAME_DATA, { ...s, items: auMax(toutes2, 16).map((i) => ({ ...i, level: i.buildingId === "multi_archer_tower" || i.buildingId === "ricochet_cannon" ? maxLevelAt(findBuilding(GAME_DATA, i.buildingId)!, 16) : i.level })) })!;
    expect(r.main.totalSeconds).toBe(0);
  });

  it("changer d'HDV garde les niveaux déjà saisis", () => {
    const s = newManualSession(GAME_DATA, 10);
    const items = s.items.map((i) => (i.buildingId === "cannon" ? { ...i, level: 7 } : i));
    const apres = synchroniser(GAME_DATA, 11, items);
    expect(apres.filter((i) => i.buildingId === "cannon").every((i) => i.level === 7 || i.level === null)).toBe(true);
    expect(apres.find((i) => i.buildingId === "town_hall")?.level).toBe(11);
  });

  it("chaque ligne du formulaire porte le bon maximum", () => {
    const s = newManualSession(GAME_DATA, 9);
    for (const l of [...lignesSaisie(GAME_DATA, 9, s.items).values()].flat()) {
      expect(l.max).toBe(maxLevelAt(l.building, 9));
    }
  });
});
