import { describe, expect, it } from "vitest";
import { GAME_DATA } from "@/lib/game-data";
import { findBuilding, maxLevelAt } from "@/lib/game-data/rules";
import { appliquerProfil, normaliserTag, profilDepuisApi, recherchesDe } from "@/lib/profil";
import { newManualSession, synchroniser, aRenseigner } from "@/lib/saisie";
import { computeResults } from "@/lib/village";
import { simulate, DEFAULT_SETTINGS } from "@/lib/engine/simulate";
import { villageMaxe, jusquauMax } from "@/lib/engine/jusqua-max";
import type { EngineSettings } from "@/lib/engine/types";

const AVEC_LABO: EngineSettings = { ...DEFAULT_SETTINGS, scope: { ...DEFAULT_SETTINGS.scope, lab: true, pets: true } };

/** Réponse de l'API officielle (forme de GET /v1/players/{tag}), réduite à ce qui sert. */
const REPONSE = {
  tag: "#2PP8Y0LQ",
  name: "Testeur",
  townHallLevel: 15,
  heroes: [
    { name: "Barbarian King", level: 80, maxLevel: 105, village: "home" },
    { name: "Archer Queen", level: 85, maxLevel: 105, village: "home" },
    { name: "Battle Machine", level: 30, maxLevel: 35, village: "builderBase" },
  ],
  troops: [
    { name: "Barbarian", level: 11, maxLevel: 14, village: "home" },
    { name: "Baby Dragon", level: 9, maxLevel: 13, village: "home" },
    { name: "Baby Dragon", level: 18, maxLevel: 20, village: "builderBase" },
    { name: "Super Barbarian", level: 11, maxLevel: 14, village: "home" },
    { name: "Wall Wrecker", level: 4, maxLevel: 6, village: "home" },
    { name: "L.A.S.S.I", level: 10, maxLevel: 15, village: "home" },
    { name: "Troupe inconnue", level: 3, village: "home" },
  ],
  spells: [{ name: "Lightning Spell", level: 10, maxLevel: 14, village: "home" }],
};

describe("profil joueur (API officielle)", () => {
  it("normalise le tag et refuse les tags impossibles", () => {
    expect(normaliserTag(" 2pp8y0lq ")).toBe("#2PP8Y0LQ");
    expect(normaliserTag("#2PP8YOLQ")).toBe("#2PP8Y0LQ"); // O à la place de 0
    expect(normaliserTag("#ABC")).toBeNull();
    expect(normaliserTag("")).toBeNull();
  });

  it("ne garde que le village principal et les unités connues", () => {
    const p = profilDepuisApi(GAME_DATA, "#2PP8Y0LQ", REPONSE);
    expect(p.townHall).toBe(15);
    expect(p.heroes).toEqual([{ id: "barbarian_king", level: 80 }, { id: "archer_queen", level: 85 }]);
    const r = new Map(p.research.map((x) => [x.id, x.level]));
    expect(r.get("baby_dragon")).toBe(9); // pas le niveau 18 de la base des ouvriers
    expect(r.get("wall_wrecker")).toBe(4);
    expect(r.get("lassi")).toBe(10); // les familiers sont dans « troops »
    expect(r.get("lightning_spell")).toBe(10);
    expect(p.research.some((x) => x.id.includes("super"))).toBe(false);
    expect(p.research).toHaveLength(5);
  });

  it("résiste à une réponse vide ou mal formée", () => {
    const p = profilDepuisApi(GAME_DATA, "#2PP8Y0LQ", { townHallLevel: 99, troops: "x" });
    expect(p).toMatchObject({ townHall: null, heroes: [], research: [] });
  });

  it("remplit la saisie : HDV, héros, recherches lues ; jamais de niveau deviné", () => {
    const p = profilDepuisApi(GAME_DATA, "#2PP8Y0LQ", REPONSE);
    const s = appliquerProfil(GAME_DATA, newManualSession(GAME_DATA, 12), p, (t, items) => synchroniser(GAME_DATA, t, items));
    expect(s.townHall).toBe(15);
    expect(s.tag).toBe("#2PP8Y0LQ");
    expect(s.settings.scope).toMatchObject({ lab: true, pets: true });
    const niv = (id: string) => s.items.find((i) => i.buildingId === id);
    expect(niv("town_hall")?.level).toBe(15);
    expect(niv("archer_queen")).toMatchObject({ level: 85, source: "api", confirmed: true });
    expect(niv("baby_dragon")?.level).toBe(9);
    // Même groupe que des unités lues, mais absente : pas encore débloquée en jeu.
    expect(niv("archer")?.level).toBe(0);
    // Groupe entièrement absent du profil (troupes noires) : on ne devine pas.
    expect(niv("minion")?.level).toBeNull();
    // Toutes les recherches de l'HDV 15 ont une case, et les bâtiments restent à saisir.
    expect(s.items.filter((i) => i.uid.startsWith("r:"))).toHaveLength(recherchesDe(GAME_DATA, 15).length);
    expect(niv("cannon")?.level).toBeNull();
    expect(aRenseigner(GAME_DATA, s).some((i) => i.buildingId === "minion")).toBe(true);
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
