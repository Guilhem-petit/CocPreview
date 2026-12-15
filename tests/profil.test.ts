import { describe, expect, it } from "vitest";
import { GAME_DATA } from "@/lib/game-data";
import { findBuilding, maxLevelAt } from "@/lib/game-data/rules";
import { normaliserTag, recherchesDe } from "@/lib/profil";
import { newManualSession, synchroniser, aRenseigner } from "@/lib/saisie";
import { computeResults } from "@/lib/village";
import { simulate, DEFAULT_SETTINGS } from "@/lib/engine/simulate";
import { villageMaxe, jusquauMax } from "@/lib/engine/jusqua-max";
import type { EngineSettings } from "@/lib/engine/types";

const AVEC_LABO: EngineSettings = { ...DEFAULT_SETTINGS, scope: { ...DEFAULT_SETTINGS.scope, lab: true, pets: true } };

describe("tag joueur", () => {
  it("normalise le tag et refuse les tags impossibles", () => {
    expect(normaliserTag(" 2pp8y0lq ")).toBe("#2PP8Y0LQ");
    expect(normaliserTag("#2PP8YOLQ")).toBe("#2PP8Y0LQ");
    expect(normaliserTag("#ZZZ")).toBeNull();
    expect(normaliserTag("")).toBeNull();
  });
});

describe("laboratoire et familiers dans le moteur", () => {
  it("les recherches ont des identifiants uniques, distincts des bâtiments", () => {
    const ids = GAME_DATA.research.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(GAME_DATA.buildings.some((b) => b.id === id)).toBe(false);
    expect(GAME_DATA.research.every((r) => r.levels[0]!.seconds === 0)).toBe(true);
  });

  it("un village entièrement maxé, labo et familiers compris, donne 0 et une estimation complète", () => {
    for (const th of [10, 14, 17, 19]) {
      const r = simulate(GAME_DATA, th, villageMaxe(GAME_DATA, th), AVEC_LABO);
      expect(r.totalSeconds, `HDV ${th}`).toBe(0);
      expect(r.partial, `HDV ${th}`).toBe(false);
    }
  });

  it("le labo ne fait qu'une recherche à la fois : quand il fixe la date, 5 ou 6 ouvriers donnent le même temps", () => {
    const th = 17;
    const village = villageMaxe(GAME_DATA, th).map((i) => {
      const r = GAME_DATA.research.find((x) => x.id === i.buildingId);
      return r && ["dragon", "pekka", "lightning_spell"].includes(r.id) ? { ...i, level: maxLevelAt(r, th) - 3 } : i;
    });
    const cinq = simulate(GAME_DATA, th, village, { ...AVEC_LABO, builders: 5 });
    const six = simulate(GAME_DATA, th, village, { ...AVEC_LABO, builders: 6 });
    expect(cinq.totalSeconds).toBeGreaterThan(0);
    expect(cinq.limitingQueue).toBe("lab");
    expect(six.totalSeconds).toBe(cinq.totalSeconds);
    expect(cinq.bottleneck).toBeNull();
    // 9 recherches l'une après l'autre : le temps du labo est leur somme.
    const somme = ["dragon", "pekka", "lightning_spell"].reduce((a, id) => {
      const b = findBuilding(GAME_DATA, id)!;
      return a + b.levels.filter((l) => l.level > maxLevelAt(b, th) - 3 && l.level <= maxLevelAt(b, th)).reduce((x, l) => x + l.seconds, 0);
    }, 0);
    expect(cinq.queues.lab?.makespan).toBe(somme);
  });

  it("labo compté mais aucune troupe renseignée : estimation partielle, rien n'est deviné", () => {
    const sansRecherche = villageMaxe(GAME_DATA, 15).filter((i) => !GAME_DATA.research.some((r) => r.id === i.buildingId));
    const r = simulate(GAME_DATA, 15, sansRecherche, AVEC_LABO);
    expect(r.totalSeconds).toBe(0);
    expect(r.partial).toBe(true);
    expect(r.partialReasons.join(" ")).toMatch(/tag joueur/);
    expect(r.upperBoundSeconds).toBeGreaterThan(0);
  });

  it("jusqu'à l'HDV 19 avec le labo : plus long qu'avec les seuls bâtiments", () => {
    const s = newManualSession(GAME_DATA, 16);
    const sans = computeResults(GAME_DATA, { ...s, items: villageMaxe(GAME_DATA, 16).map((i) => ({ ...i, manual: true })) })!;
    const avec = jusquauMax(GAME_DATA, 16, simulate(GAME_DATA, 16, villageMaxe(GAME_DATA, 16), AVEC_LABO), AVEC_LABO);
    expect(avec.totalSeconds).toBeGreaterThan(sans.jusquauMax.totalSeconds);
  });
});
