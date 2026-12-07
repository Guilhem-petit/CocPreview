import { describe, expect, it } from "vitest";
import { prioritize, type VerificationItem } from "@/lib/verification/priority";
import { reliabilityOf } from "@/lib/verification/thresholds";
import { FIXTURE } from "./fixture";

const item = (p: Partial<VerificationItem> & { uid: string }): VerificationItem => ({
  buildingId: "cannon", recognitionConfidence: 0.99, level: 2, levelConfidence: 0.95, alternatives: [], confirmed: false, ...p,
});

describe("seuils de fiabilité", () => {
  it("applique les seuils du cahier des charges", () => {
    expect(reliabilityOf(0.95)).toBe("vert");
    expect(reliabilityOf(0.9)).toBe("vert");
    expect(reliabilityOf(0.89)).toBe("orange");
    expect(reliabilityOf(0.65)).toBe("orange");
    expect(reliabilityOf(0.64)).toBe("rouge");
    expect(reliabilityOf(null)).toBe("gris");
  });
});

describe("ordre de vérification", () => {
  it("présente d'abord les inconnus, puis les verts en dernier", () => {
    const r = prioritize(FIXTURE, [
      item({ uid: "vert", levelConfidence: 0.97 }),
      item({ uid: "inconnu", level: null, levelConfidence: null }),
      item({ uid: "rouge", levelConfidence: 0.4 }),
    ], 3);
    expect(r.map((x) => x.uid)).toEqual(["inconnu", "rouge", "vert"]);
  });

  it("fait remonter un élément incertain qui pèse beaucoup de temps", () => {
    // 50 % sur une tour (reste 20 h) passe avant 40 % sur un canon presque maxé (écart 10 h max).
    const r = prioritize(FIXTURE, [
      item({ uid: "canon", buildingId: "cannon", level: 3, levelConfidence: 0.4 }),
      item({ uid: "tour", buildingId: "archer_tower", level: 2, levelConfidence: 0.5,
        alternatives: [{ level: 1, confidence: 0.3 }, { level: 3, confidence: 0.2 }] }),
    ], 3);
    expect(r[0]?.uid).toBe("tour");
    expect(r[0]!.impactSeconds).toBeGreaterThan(r[1]!.impactSeconds);
  });

  it("place les éléments confirmés à la fin", () => {
    const r = prioritize(FIXTURE, [
      item({ uid: "confirme", levelConfidence: 0.1, confirmed: true }),
      item({ uid: "ouvert", levelConfidence: 0.95 }),
    ], 3);
    expect(r.map((x) => x.uid)).toEqual(["ouvert", "confirme"]);
  });

  it("traite un type de bâtiment incertain comme prioritaire", () => {
    const r = prioritize(FIXTURE, [
      item({ uid: "orange", levelConfidence: 0.8 }),
      item({ uid: "type-douteux", recognitionConfidence: 0.4, levelConfidence: 0.95 }),
    ], 3);
    expect(r[0]?.uid).toBe("type-douteux");
  });
});
