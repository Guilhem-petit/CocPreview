import sharp from "sharp";
import { afterEach, describe, expect, it } from "vitest";
import { ClaudeVisionProvider } from "@/lib/vision/providers/claude";
import { dedoublonner, grille, nomTuile, recouvrementMin, tuilesParCote, versCapture } from "@/lib/vision/tuiles";
import type { Box, RawDetection } from "@/lib/vision/types";

function det(buildingId: string | null, box: Box, conf = 0.8, label = buildingId ?? "?"): RawDetection {
  return { buildingId, label, box, recognitionConfidence: conf, level: null, levelConfidence: null, alternatives: [], note: null };
}

describe("grille de tuiles", () => {
  it("couvre toute la zone (marge comprise) avec recouvrement", () => {
    const zone = { x: 100, y: 50, width: 800, height: 600 };
    const t = grille(zone, 1000, 700, 2);
    expect(t).toHaveLength(4);
    const minX = Math.min(...t.map((b) => b.x));
    const maxX = Math.max(...t.map((b) => b.x + b.width));
    expect(minX).toBeLessThanOrEqual(100);
    expect(maxX).toBeGreaterThanOrEqual(900);
    // Les deux colonnes se recouvrent.
    expect(t[0]!.x + t[0]!.width).toBeGreaterThan(t[1]!.x);
    // Toujours dans l'image.
    for (const b of t) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height).toBeLessThanOrEqual(700);
    }
  });

  it("sans zone : toute l'image ; n = 1 : une seule tuile", () => {
    expect(grille(null, 400, 300, 1)).toEqual([{ x: 0, y: 0, width: 400, height: 300 }]);
    expect(grille(null, 400, 300, 3)).toHaveLength(9);
  });

  it("lit VISION_TUILES avec un défaut de 2", () => {
    expect(tuilesParCote(undefined)).toBe(2);
    expect(tuilesParCote("1")).toBe(1);
    expect(tuilesParCote("9")).toBe(2);
    expect(nomTuile(3, 2)).toBe("bas droite");
  });

  it("ramène une boîte agrandie dans le repère de la capture", () => {
    expect(versCapture({ x: 30, y: 60, width: 90, height: 30 }, { x: 100, y: 200, width: 50, height: 50 }, 3))
      .toEqual({ x: 110, y: 220, width: 30, height: 10 });
  });
});

describe("doublons entre tuiles", () => {
  it("garde la boîte entière d'un bâtiment coupé par un bord de tuile", () => {
    const entier = det("cannon", { x: 0, y: 0, width: 40, height: 40 }, 0.7);
    const coupe = det("cannon", { x: 20, y: 0, width: 20, height: 40 }, 0.9);
    const r = dedoublonner([coupe, entier]);
    expect(r).toHaveLength(1);
    expect(r[0]!.box.width).toBe(40);
    expect(r[0]!.recognitionConfidence).toBe(0.9);
  });

  it("garde deux bâtiments voisins du même type", () => {
    const r = dedoublonner([det("bomb", { x: 0, y: 0, width: 10, height: 10 }), det("bomb", { x: 8, y: 0, width: 10, height: 10 })]);
    expect(r).toHaveLength(2);
  });

  it("ne confond pas un piège avec le grand bâtiment dont la boîte le recouvre", () => {
    const r = dedoublonner([det("inferno_tower", { x: 0, y: 0, width: 100, height: 100 }), det("bomb", { x: 80, y: 80, width: 15, height: 15 })]);
    expect(r).toHaveLength(2);
    expect(recouvrementMin({ x: 0, y: 0, width: 100, height: 100 }, { x: 80, y: 80, width: 15, height: 15 })).toBe(1);
  });

  it("deux types au même endroit : le plus sûr, désaccord noté", () => {
    const r = dedoublonner([det("cannon", { x: 0, y: 0, width: 40, height: 40 }, 0.6, "Canon"), det("mortar", { x: 2, y: 2, width: 40, height: 40 }, 0.8, "Mortier")]);
    expect(r).toHaveLength(1);
    expect(r[0]!.buildingId).toBe("mortar");
    expect(r[0]!.note).toContain("Canon");
  });
});

describe("analyse Claude en deux temps", () => {
  const avant = process.env.VISION_TUILES;
  afterEach(() => {
    if (avant === undefined) delete process.env.VISION_TUILES;
    else process.env.VISION_TUILES = avant;
  });

  async function capture(w: number, h: number) {
    return sharp({ create: { width: w, height: h, channels: 3, background: "#3a7d2c" } }).png().toBuffer();
  }

  function fournisseur(reponses: (texte: string) => unknown) {
    const p = new ClaudeVisionProvider({ apiKey: "test" });
    const appels: string[] = [];
    // Remplace l'appel réseau par une réponse fabriquée.
    (p as unknown as { appeler: (i: Buffer, m: string, t: string) => Promise<unknown> }).appeler = async (_i, _m, texte) => {
      appels.push(texte);
      const sortie = reponses(texte);
      if (sortie instanceof Error) throw sortie;
      return { sortie, conso: { model: "claude-sonnet-5-5", inputTokens: 100, outputTokens: 10, cacheReadTokens: 0, cacheWriteTokens: 0 } };
    };
    return { p, appels };
  }

  const vide = { isHomeVillage: true, townHall: { level: null, confidence: null }, villageZone: null, detections: [], imageIssues: [] };

  it("vue d'ensemble puis 4 tuiles, boîtes ramenées et consommation additionnée", async () => {
    const { p, appels } = fournisseur((t) => t.includes("ÉTAPE 1")
      ? { ...vide, townHall: { level: 17, confidence: 0.6 }, villageZone: { x: 200, y: 100, width: 600, height: 400 }, imageIssues: ["menus visibles"] }
      : { ...vide, detections: [det("cannon", { x: 30, y: 30, width: 60, height: 60 })] });
    const r = await p.analyze({ image: await capture(1000, 600), mimeType: "image/png", width: 1000, height: 600 }, []);
    expect(appels).toHaveLength(5);
    expect(r.townHall.level).toBe(17);
    expect(r.imageIssues).toEqual(["menus visibles"]);
    expect(r.detections).toHaveLength(4); // un canon par tuile, à quatre endroits différents
    for (const d of r.detections) {
      expect(d.box.x).toBeGreaterThanOrEqual(170);
      expect(d.box.width).toBeLessThan(60); // tuile agrandie : la boîte rapetisse dans la capture
    }
    expect(r.consommation?.inputTokens).toBe(500);
  });

  it("une tuile en échec : le reste est gardé et le joueur est prévenu", async () => {
    let n = 0;
    const { p } = fournisseur((t) => t.includes("ÉTAPE 1") ? vide : (n++ === 0 ? new Error("panne") : vide));
    const r = await p.analyze({ image: await capture(800, 600), mimeType: "image/png", width: 800, height: 600 }, []);
    expect(r.imageIssues.some((i) => i.includes("n'a pas pu être analysée"))).toBe(true);
  });

  it("pas de tuiles si ce n'est pas le village principal, ni avec VISION_TUILES=1", async () => {
    const a = fournisseur(() => ({ ...vide, isHomeVillage: false }));
    await a.p.analyze({ image: await capture(800, 600), mimeType: "image/png", width: 800, height: 600 }, []);
    expect(a.appels).toHaveLength(1);
    process.env.VISION_TUILES = "1";
    const b = fournisseur(() => vide);
    await b.p.analyze({ image: await capture(800, 600), mimeType: "image/png", width: 800, height: 600 }, []);
    expect(b.appels).toHaveLength(1);
    expect(b.appels[0]).not.toContain("ÉTAPE");
  });

  it("zone cadrée par le joueur : pas de vue d'ensemble, tuiles dans sa zone", async () => {
    const { p, appels } = fournisseur(() => ({ ...vide, townHall: { level: 16, confidence: 0.7 }, detections: [det("cannon", { x: 0, y: 0, width: 30, height: 30 })] }));
    const zone = { x: 400, y: 300, width: 300, height: 200 };
    const r = await p.analyze({ image: await capture(1000, 600), mimeType: "image/png", width: 1000, height: 600, zone }, []);
    expect(appels).toHaveLength(4);
    expect(appels.every((t) => !t.includes("ÉTAPE 1"))).toBe(true);
    expect(r.villageZone).toEqual(zone);
    expect(r.townHall.level).toBe(16);
    for (const d of r.detections) expect(d.box.x).toBeGreaterThanOrEqual(zone.x - zone.width * 0.05);
  });
});
