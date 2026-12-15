import { describe, expect, it } from "vitest";
import { GAME_DATA } from "@/lib/game-data";
import { countAt, findBuilding } from "@/lib/game-data/rules";
import { lireExport, sessionDepuisExport } from "@/lib/export-jeu";
import { bilanRemparts } from "@/lib/remparts";

const mur = findBuilding(GAME_DATA, "wall")!;
const prix = (n: number) => mur.levels.find((l) => l.level === n)!.costs!.gold!;

describe("remparts : prix pour les maxer", () => {
  it("lus dans l'export, regroupés par niveau", () => {
    const l = lireExport(GAME_DATA, JSON.stringify({
      buildings: [{ data: 1000001, lvl: 15 }, { data: mur.gameId, lvl: 14, cnt: 100 }, { data: mur.gameId, lvl: 16, cnt: 200 },
        { data: mur.gameId, lvl: 14, cnt: 25 }],
    }));
    if (!l.ok) throw new Error(l.erreur);
    const { session } = sessionDepuisExport(GAME_DATA, l.export);
    expect(session.remparts).toEqual({ "14": 125, "16": 200 });
    // Les remparts ne sont jamais des cases à saisir.
    expect(session.items.some((i) => i.buildingId === "wall")).toBe(false);
  });

  it("calcule le prix exact, payable en or ou en élixir", () => {
    const b = bilanRemparts(GAME_DATA, 15, { "14": 125, "16": 200 })!;
    expect(b.max).toBe(16);
    expect(b.attendus).toBe(countAt(mur, 15));
    expect(b.auMax).toBe(200);
    expect(b.niveauxRestants).toBe(250);
    expect(b.total.auChoix).toBe(125 * (prix(15) + prix(16)));
    expect(b.total.orSeul).toBe(0);
    expect(b.aConstruire).toBe(countAt(mur, 15) - 325);
  });

  it("niveaux 2 à 4 en or uniquement", () => {
    const b = bilanRemparts(GAME_DATA, 6, { "1": 10 })!;
    expect(b.total.orSeul).toBe(10 * (prix(2) + prix(3) + prix(4)));
    expect(b.total.auChoix).toBe(10 * (prix(5) + prix(6)));
  });

  it("signale les prix non vérifiés au lieu de les présenter comme sûrs", () => {
    const b = bilanRemparts(GAME_DATA, 19, { "19": 350 })!;
    expect(b.niveauxNonVerifies).toEqual(mur.levels.find((l) => l.level === 20)!.verified ? [] : [20]);
  });

  it("Pass Or : chaque prix baisse de 20 %", () => {
    const sans = bilanRemparts(GAME_DATA, 15, { "14": 125 })!;
    const avec = bilanRemparts(GAME_DATA, 15, { "14": 125 }, true)!;
    expect(GAME_DATA.bonuses.goldPass.builderCostReduction).toBe(0.2);
    expect(avec.reduction).toBe(0.2);
    expect(avec.total.auChoix).toBe(125 * (prix(15) * 0.8 + prix(16) * 0.8));
    expect(avec.totalSansPass).toEqual(sans.total);
    expect(sans.reduction).toBe(0);
  });

  it("sans données de l'export : rien n'est deviné", () => {
    expect(bilanRemparts(GAME_DATA, 15, undefined)).toBeNull();
  });

  it("tous au max : rien à payer", () => {
    const b = bilanRemparts(GAME_DATA, 15, { "16": 325 })!;
    expect(b.total).toEqual({ orSeul: 0, auChoix: 0 });
    expect(b.lignes).toHaveLength(0);
  });
});
