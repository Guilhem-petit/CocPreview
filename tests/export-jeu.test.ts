import { describe, expect, it } from "vitest";
import { GAME_DATA } from "@/lib/game-data";
import { countAt, findBuilding, maxLevelAt, mergeRecipe, TOWN_HALL_ID } from "@/lib/game-data/rules";
import { lireExport, sessionDepuisExport } from "@/lib/export-jeu";
import { recherchesDe } from "@/lib/profil";
import { newManualSession, synchroniser } from "@/lib/saisie";
import { computeResults } from "@/lib/village";

const gid = (id: string) => findBuilding(GAME_DATA, id)!.gameId!;

/** Export fabriqué : tout ce que l'HDV demande, au niveau max, regroupé par niveau comme le jeu (cnt). */
function exportAuMax(th: number) {
  // Toutes les fusions faites : les bâtiments sources absorbés disparaissent de la liste.
  const fusions = GAME_DATA.buildings.filter((b) => mergeRecipe(b, th)).flatMap((b) =>
    Array.from({ length: countAt(b, th) }, (_, k) => ({ uid: `${b.id}:${k + 1}`, buildingId: b.id, level: 1, confirmed: true, manual: true })));
  const s = { items: synchroniser(GAME_DATA, th, [...newManualSession(GAME_DATA, th).items, ...fusions]) };
  const parId = new Map<string, number>();
  for (const i of s.items) if (i.buildingId && i.buildingId !== TOWN_HALL_ID) parId.set(i.buildingId, (parId.get(i.buildingId) ?? 0) + 1);
  const ligne = (id: string, cnt: number) => ({ data: gid(id), lvl: maxLevelAt(findBuilding(GAME_DATA, id)!, th), cnt });
  const batiments = [...parId].filter(([id]) => findBuilding(GAME_DATA, id)!.category !== "heros" && findBuilding(GAME_DATA, id)!.category !== "piege");
  const recherches = recherchesDe(GAME_DATA, th);
  return {
    tag: "#2PP8Y0LQ",
    timestamp: 1700000000,
    helpers: [{ data: 93000000, lvl: 6 }],
    buildings: [{ data: gid("town_hall"), lvl: th, cnt: 1 }, ...batiments.map(([id, n]) => ligne(id, n)),
      { data: gid("wall"), lvl: 10, cnt: 200 }, { data: 9999999, lvl: 5 }],
    traps: [...parId].filter(([id]) => findBuilding(GAME_DATA, id)!.category === "piege").map(([id, n]) => ligne(id, n)),
    heroes: [...parId].filter(([id]) => findBuilding(GAME_DATA, id)!.category === "heros").map(([id]) => ligne(id, 1)),
    units: recherches.filter((r) => r.queue === "lab" && !r.group?.startsWith("sort")).map((r) => ({ data: r.gameId, lvl: maxLevelAt(r, th) })),
    spells: recherches.filter((r) => r.group?.startsWith("sort")).map((r) => ({ data: r.gameId, lvl: maxLevelAt(r, th) })),
    pets: recherches.filter((r) => r.queue === "pet").map((r) => ({ data: r.gameId, lvl: maxLevelAt(r, th) })),
    buildings2: [{ data: 1000033, lvl: 9 }],
  };
}

const importer = (brut: unknown) => {
  const l = lireExport(GAME_DATA, JSON.stringify(brut));
  if (!l.ok) throw new Error(l.erreur);
  return { ex: l.export, ...sessionDepuisExport(GAME_DATA, l.export) };
};

describe("export des données du village", () => {
  it("refuse un texte qui n'est pas un export", () => {
    expect(lireExport(GAME_DATA, "bonjour").ok).toBe(false);
    expect(lireExport(GAME_DATA, JSON.stringify({ tag: "#2PP" })).ok).toBe(false);
    expect(lireExport(GAME_DATA, JSON.stringify({ buildings: [{ data: gid("cannon"), lvl: 3 }] })).ok).toBe(false);
  });

  it("un village au max donne 0, une estimation complète et rien à compléter (HDV 10 à 17)", () => {
    for (const th of [10, 13, 15, 16, 17]) {
      const { ex, session, aCompleter, enTrop } = importer(exportAuMax(th));
      expect(ex.townHall).toBe(th);
      expect(ex.tag).toBe("#2PP8Y0LQ");
      expect(ex.inconnus).toContain(9999999);
      expect(enTrop, `HDV ${th}`).toBe(0);
      expect(aCompleter, `HDV ${th}`).toBe(0);
      const r = computeResults(GAME_DATA, session)!;
      expect(r.main.partial, `HDV ${th} : ${r.main.partialReasons.join(" | ")}`).toBe(false);
      expect(r.main.totalSeconds, `HDV ${th}`).toBe(0);
      expect(session.settings.scope.lab).toBe(true);
      expect(session.settings.scope.pets).toBe(recherchesDe(GAME_DATA, th, "pet").length > 0);
    }
  });

  it("cnt donne autant d'exemplaires, et un exemplaire absent n'est pas encore construit", () => {
    const brut = exportAuMax(15);
    brut.buildings = brut.buildings.map((b) => (b.data === gid("cannon") ? { ...b, lvl: 10, cnt: (b.cnt ?? 1) - 1 } : b));
    const { session } = importer(brut);
    const canons = session.items.filter((i) => i.buildingId === "cannon");
    expect(canons.filter((c) => c.level === 10).length).toBe(canons.length - 1);
    expect(canons.filter((c) => c.level === 0)).toHaveLength(1);
    expect(computeResults(GAME_DATA, session)!.main.partial).toBe(false);
  });

  it("une amélioration en cours ne compte que son temps restant", () => {
    const max = maxLevelAt(findBuilding(GAME_DATA, "inferno_tower")!, 15);
    const brut = exportAuMax(15);
    brut.buildings = brut.buildings.map((b) => (b.data === gid("inferno_tower") ? { ...b, cnt: (b.cnt ?? 1) - 1 } : b));
    brut.buildings.push({ data: gid("inferno_tower"), lvl: max - 1, cnt: 1, timer: 7200 } as never);
    const { session, ex } = importer(brut);
    expect(ex.enCours).toBe(1);
    const r = computeResults(GAME_DATA, session)!;
    expect(r.main.queues.builder!.work).toBe(7200);
    expect(r.main.assumptions.some((a) => a.includes("déjà lancée"))).toBe(true);
  });

  it("un bâtiment sans niveau lisible reste à compléter, jamais deviné", () => {
    const brut = exportAuMax(16);
    brut.buildings = brut.buildings.filter((b) => b.data !== gid("eagle_artillery"));
    brut.buildings.push({ data: gid("eagle_artillery") } as never);
    const { session, aCompleter } = importer(brut);
    expect(session.items.find((i) => i.buildingId === "eagle_artillery")?.level).toBeNull();
    expect(aCompleter).toBe(1);
    expect(computeResults(GAME_DATA, session)!.main.partial).toBe(true);
  });
});

describe("export : nombre d'ouvriers", () => {
  const gidB = (id: string) => findBuilding(GAME_DATA, id)!.gameId!;
  const lire = (buildings: unknown[]) => {
    const l = lireExport(GAME_DATA, JSON.stringify({ buildings: [{ data: gidB("town_hall"), lvl: 15 }, ...buildings] }));
    if (!l.ok) throw new Error(l.erreur);
    return l.export;
  };
  it("cabanes d'ouvrier + B.O.B", () => {
    const ex = lire([{ data: gidB("builders_hut"), lvl: 4, cnt: 5 }, { data: gidB("bob_hut"), lvl: 1 }]);
    expect(ex.ouvriers).toBe(6);
    const { session } = sessionDepuisExport(GAME_DATA, ex);
    expect(session.ouvriers).toBe(6);
    expect(session.settings.builders).toBe(6);
    expect(computeResults(GAME_DATA, session)!.main.assumptions.some((a) => a.startsWith("6 ouvrier"))).toBe(true);
  });
  it("sans B.O.B", () => {
    expect(lire([{ data: gidB("builders_hut"), lvl: 1, cnt: 4 }]).ouvriers).toBe(4);
  });
  it("aucune cabane lue : nombre inconnu, jamais deviné", () => {
    const ex = lire([]);
    expect(ex.ouvriers).toBeNull();
    expect(sessionDepuisExport(GAME_DATA, ex).session.ouvriers).toBeUndefined();
  });
});
