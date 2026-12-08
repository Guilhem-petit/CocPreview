import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, describe, expect, it } from "vitest";
import { GAME_DATA } from "@/lib/game-data";
import { catalogFor } from "@/lib/vision/catalogue";
import { choisirFournisseur } from "@/lib/vision/choix";
import { construireContribution, ContributionSchema, etiquettesYolo } from "@/lib/vision/contribution";
import {
  enregistrerContribution, listerContributions, partition, supprimerContribution,
} from "@/lib/vision/contribution-stockage";
import { decoder, decoupePng, tenseurDetection, zoneDecoupe } from "@/lib/vision/detecteur/images";
import { fusionner, partDouteuse } from "@/lib/vision/detecteur/fusion";
import {
  assemblerAnalyse, calculerLetterbox, classeNiveau, decoderYolo, iou, lireClasseNiveau, lireNiveau, nms, probabilites, versChw,
} from "@/lib/vision/detecteur/sorties";
import { apparier, ece, mesurerCapture, tranches } from "@/lib/vision/evaluation";
import { postprocess } from "@/lib/vision/postprocess";
import type { RawAnalysis, RawDetection } from "@/lib/vision/types";

/** Sortie YOLO synthétique [1, 4 + C, N] à partir de colonnes (cx, cy, w, h, scores…). */
function sortieYolo(colonnes: number[][], nbClasses: number): { data: Float32Array; dims: number[] } {
  const n = colonnes.length;
  const data = new Float32Array((4 + nbClasses) * n);
  colonnes.forEach((col, j) => col.forEach((v, k) => { data[k * n + j] = v; }));
  return { data, dims: [1, 4 + nbClasses, n] };
}

const det = (p: Partial<RawDetection>): RawDetection => ({
  buildingId: "cannon", label: "Canon", box: { x: 0, y: 0, width: 10, height: 10 },
  recognitionConfidence: 0.9, level: 5, levelConfidence: 0.9, alternatives: [], note: null, ...p,
});
const analyse = (detections: RawDetection[], th: RawAnalysis["townHall"] = { level: null, confidence: null }): RawAnalysis =>
  ({ isHomeVillage: true, townHall: th, detections, imageIssues: [] });

describe("détecteur : géométrie et décodage", () => {
  it("letterbox d'une capture paysage : bandes en haut et en bas", () => {
    const lb = calculerLetterbox(2000, 1000, 640);
    expect(lb.echelle).toBeCloseTo(0.32);
    expect(lb.largeur).toBe(640);
    expect(lb.hauteur).toBe(320);
    expect(lb.dx).toBe(0);
    expect(lb.dy).toBe(160);
  });

  it("décode une sortie YOLO et ramène la boîte dans l'image d'origine", () => {
    const lb = calculerLetterbox(2000, 1000, 640);
    // Boîte centrée en (320, 320) de 64 × 32 dans l'image carrée = (1000, 500) de 200 × 100 à l'origine.
    const { data, dims } = sortieYolo([[320, 320, 64, 32, 0.1, 0.8], [10, 10, 5, 5, 0.05, 0.1]], 2);
    const boites = decoderYolo(data, dims, 2, lb, { width: 2000, height: 1000 }, 0.25);
    expect(boites).toHaveLength(1);
    const [b] = boites;
    expect(b!.classe).toBe(1);
    expect(b!.score).toBeCloseTo(0.8);
    expect(b!.x).toBeCloseTo(900);
    expect(b!.y).toBeCloseTo(450);
    expect(b!.width).toBeCloseTo(200);
    expect(b!.height).toBeCloseTo(100);
  });

  it("refuse une sortie au mauvais format plutôt que d'inventer des boîtes", () => {
    const lb = calculerLetterbox(100, 100, 64);
    expect(() => decoderYolo(new Float32Array(12), [1, 6, 2], 3, lb, { width: 100, height: 100 }, 0.25)).toThrow(/inattendue/);
  });

  it("NMS : garde la boîte la plus sûre quand deux se recouvrent", () => {
    const a = { x: 0, y: 0, width: 10, height: 10, score: 0.6, classe: 0 };
    const b = { x: 1, y: 1, width: 10, height: 10, score: 0.9, classe: 1 };
    const c = { x: 50, y: 50, width: 10, height: 10, score: 0.5, classe: 0 };
    expect(iou(a, b)).toBeGreaterThan(0.5);
    expect(nms([a, b, c], 0.5)).toEqual([b, c]);
  });

  it("HWC → CHW normalisé", () => {
    const t = versChw(new Uint8Array([255, 0, 51, 0, 255, 102]), 2, 1);
    [1, 0, 0, 1, 0.2, 0.4].forEach((v, i) => expect(t[i]).toBeCloseTo(v, 5));
  });

  it("probabilités : softmax si besoin, inchangées si déjà normalisées", () => {
    expect(probabilites([0.2, 0.8])).toEqual([0.2, 0.8]);
    const p = probabilites([0, 0]);
    expect(p[0]).toBeCloseTo(0.5);
  });
});

describe("détecteur : lecture du niveau (deuxième score)", () => {
  const classes = [classeNiveau("cannon", 10), classeNiveau("cannon", 11), classeNiveau("cannon", 12), classeNiveau("mortar", 5)];

  it("classe « id__niveau » lisible dans les deux sens", () => {
    expect(lireClasseNiveau("x_bow__7")).toEqual({ buildingId: "x_bow", level: 7 });
    expect(lireClasseNiveau("cannon")).toBeNull();
  });

  it("ne garde que les niveaux du type détecté, renormalisés", () => {
    const r = lireNiveau([0.3, 0.3, 0.2, 0.2], classes, "cannon");
    expect(r.level).toBe(10);
    expect(r.levelConfidence).toBeCloseTo(0.375);
    expect(r.alternatives.map((a) => a.level)).toEqual([11, 12]);
  });

  it("écarte les niveaux impossibles à l'HDV", () => {
    const r = lireNiveau([0.1, 0.2, 0.6, 0.1], classes, "cannon", 11);
    expect(r.level).toBe(11);
    expect(r.alternatives.map((a) => a.level)).toEqual([10]);
  });

  it("niveau inconnu si le lecteur voit un autre bâtiment", () => {
    const r = lireNiveau([0.05, 0.05, 0.05, 0.85], classes, "cannon");
    expect(r.level).toBeNull();
    expect(r.note).toMatch(/hésite/);
  });

  it("niveau inconnu si ce type n'a jamais été appris", () => {
    const r = lireNiveau([0.25, 0.25, 0.25, 0.25], classes, "x_bow");
    expect(r.level).toBeNull();
    expect(r.note).toMatch(/pas encore appris/);
  });

  it("assemble une analyse : HDV lu sur sa détection, types inconnus à identifier", () => {
    const boite = (score: number) => ({ x: 0, y: 0, width: 50, height: 50, classe: 0, score });
    const r = assemblerAnalyse([
      { boite: boite(0.95), buildingId: "town_hall", niveau: { level: 15, levelConfidence: 0.8, alternatives: [], note: null } },
      { boite: boite(0.7), buildingId: "cannon", niveau: null },
      { boite: boite(0.6), buildingId: "batiment_futur", niveau: null },
    ], catalogFor(GAME_DATA), new Set(GAME_DATA.buildings.map((b) => b.id)));
    expect(r.townHall).toEqual({ level: 15, confidence: 0.8 });
    expect(r.detections[1]).toMatchObject({ buildingId: "cannon", level: null, levelConfidence: null, recognitionConfidence: 0.7 });
    expect(r.detections[2]!.buildingId).toBeNull();
    expect(r.imageIssues[0]).toMatch(/peu de bâtiments/);
    // Passe le post-traitement du site sans erreur (niveaux et scores séparés).
    const res = postprocess(GAME_DATA, r, { provider: "detecteur", isDemo: false, width: 1000, height: 800 });
    expect(res.detections).toHaveLength(3);
    expect(res.calibrated).toBe(false);
  });
});

describe("mode hybride", () => {
  it("garde le détecteur quand il est sûr, reprend Claude sur ses doutes", () => {
    const local = analyse([
      det({ box: { x: 0, y: 0, width: 10, height: 10 } }),
      det({ box: { x: 100, y: 0, width: 10, height: 10 }, level: null, levelConfidence: null }),
    ], { level: 15, confidence: 0.5 });
    const claude = analyse([
      det({ box: { x: 0, y: 0, width: 10, height: 10 }, level: 7 }),
      det({ box: { x: 101, y: 0, width: 10, height: 10 }, level: 9, levelConfidence: 0.7 }),
      det({ buildingId: "mortar", box: { x: 300, y: 300, width: 10, height: 10 }, level: 4 }),
    ], { level: 15, confidence: 0.95 });
    expect(partDouteuse(local)).toBe(0.5);
    const f = fusionner(local, claude);
    expect(f.detections).toHaveLength(3);
    expect(f.detections[0]!.level).toBe(5);
    expect(f.detections[1]).toMatchObject({ level: 9, levelConfidence: 0.7 });
    expect(f.detections[1]!.note).toMatch(/Claude/);
    expect(f.detections[2]).toMatchObject({ buildingId: "mortar", note: "Repéré par Claude uniquement." });
    expect(f.townHall.confidence).toBe(0.95);
  });

  it("choix du fournisseur selon la configuration, avec repli honnête", () => {
    expect(choisirFournisseur({}, false)).toBe("demo");
    expect(choisirFournisseur({ ANTHROPIC_API_KEY: "k" }, false)).toBe("claude");
    expect(choisirFournisseur({}, true)).toBe("detecteur");
    expect(choisirFournisseur({ VISION_PROVIDER: "hybride", ANTHROPIC_API_KEY: "k" }, true)).toBe("hybride");
    expect(choisirFournisseur({ VISION_PROVIDER: "hybride", ANTHROPIC_API_KEY: "k" }, false)).toBe("claude");
    expect(choisirFournisseur({ VISION_PROVIDER: "detecteur", ANTHROPIC_API_KEY: "k" }, false)).toBe("demo");
  });
});

describe("contributions (captures vérifiées)", () => {
  const session = (items: Parameters<typeof construireContribution>[0]["items"]) => ({
    townHall: 15,
    imageSize: { width: 1000, height: 500 },
    analysis: {
      provider: "claude", isDemo: false, dataVersion: GAME_DATA.meta.dataVersion,
      detections: [
        { uid: "d1", box: { x: 0.1, y: 0.1, width: 0.05, height: 0.1 } },
        { uid: "d2", box: { x: 0.5, y: 0.5, width: 0.05, height: 0.1 } },
        { uid: "d3", box: { x: 0.8, y: 0.2, width: 0.05, height: 0.1 } },
      ],
    },
    items,
  });

  it("seuls les bâtiments confirmés deviennent des étiquettes", () => {
    const c = construireContribution(session([
      { uid: "d1", buildingId: "cannon", level: 12, confirmed: true, manual: false },
      { uid: "d2", buildingId: "mortar", level: 9, confirmed: false, manual: false },
      { uid: "d3", buildingId: "cannon", level: 3, confirmed: true, manual: false, ignored: true },
    ]));
    expect(c.annotations).toEqual([{ buildingId: "cannon", level: 12, box: { x: 0.1, y: 0.1, width: 0.05, height: 0.1 } }]);
    expect(c.ecartees).toHaveLength(1);
    expect(c.complete).toBe(false);
    expect(ContributionSchema.parse(c)).toEqual(c);
  });

  it("complète seulement si tout est vérifié et rien ajouté à la main (hors murs et labo)", () => {
    const base = [
      { uid: "d1", buildingId: "cannon", level: 12, confirmed: true, manual: false },
      { uid: "d2", buildingId: "mortar", level: 9, confirmed: true, manual: false },
      { uid: "d3", buildingId: "cannon", level: 3, confirmed: true, manual: false, ignored: true },
      { uid: "r:barbarian", buildingId: "barbarian", level: 10, confirmed: true, manual: true },
      { uid: "m1", buildingId: "wall", level: 14, confirmed: true, manual: true },
    ];
    expect(construireContribution(session(base)).complete).toBe(true);
    const avecAjout = [...base, { uid: "m2", buildingId: "x_bow", level: 5, confirmed: true, manual: true }];
    expect(construireContribution(session(avecAjout)).complete).toBe(false);
  });

  it("étiquettes YOLO : centre et taille normalisés", () => {
    expect(etiquettesYolo([{ buildingId: "mortar", level: 1, box: { x: 0.1, y: 0.2, width: 0.2, height: 0.4 } }], ["cannon", "mortar"]))
      .toEqual(["1 0.200000 0.400000 0.200000 0.400000"]);
  });

  it("partition stable entraînement / validation", () => {
    expect(partition("abc")).toBe(partition("abc"));
    const ids = Array.from({ length: 400 }, (_, i) => `id${i}`);
    const val = ids.filter((i) => partition(i) === "val").length / ids.length;
    expect(val).toBeGreaterThan(0.08);
    expect(val).toBeLessThan(0.22);
  });

  const dossiers: string[] = [];
  afterAll(async () => { await Promise.all(dossiers.map((d) => rm(d, { recursive: true, force: true }))); });

  it("stockage : enregistrer, lister, supprimer avec le bon code seulement", async () => {
    const racine = await mkdtemp(path.join(tmpdir(), "cp-dataset-"));
    dossiers.push(racine);
    const c = construireContribution(session([{ uid: "d1", buildingId: "cannon", level: 12, confirmed: true, manual: false }]));
    const png = await sharp({ create: { width: 1000, height: 500, channels: 3, background: "#3a7" } }).png().toBuffer();
    const { id, jeton } = await enregistrerContribution(png, "image/png", c, racine);
    const liste = await listerContributions(racine);
    expect(liste).toHaveLength(1);
    expect(liste[0]!.contribution).toEqual(c);
    expect(JSON.stringify(liste[0])).not.toContain(jeton);
    expect(await supprimerContribution(id, "mauvais-code", racine)).toBe(false);
    expect(await supprimerContribution("../../etc", jeton, racine)).toBe(false);
    expect(await supprimerContribution(id, jeton, racine)).toBe(true);
    expect(await readdir(path.join(racine, "contributions"))).toEqual([]);
  });
});

describe("images : mêmes découpes à l'entraînement et à l'analyse", () => {
  it("tenseur de détection carré avec bandes grises", async () => {
    const png = await sharp({ create: { width: 200, height: 100, channels: 3, background: "#ffffff" } }).png().toBuffer();
    const img = await decoder(png);
    const { donnees, lb } = await tenseurDetection(img, 64);
    expect(donnees).toHaveLength(3 * 64 * 64);
    expect(lb.dy).toBe(16);
    expect(donnees[0]).toBeCloseTo(114 / 255, 2); // bande grise en haut
    expect(donnees[32 * 64 + 32]).toBeCloseTo(1, 2); // image blanche au centre
  });

  it("découpe bornée à l'image, mise au carré", async () => {
    expect(zoneDecoupe({ x: -5, y: 90, width: 20, height: 20 }, { width: 100, height: 100 }, 0.1))
      .toEqual({ left: 0, top: 88, width: 17, height: 12 });
    const img = await decoder(await sharp({ create: { width: 100, height: 100, channels: 3, background: "#000" } }).png().toBuffer());
    const meta = await sharp(await decoupePng(img, { x: 10, y: 10, width: 30, height: 10 }, 32, 0.1)).metadata();
    expect([meta.width, meta.height]).toEqual([32, 32]);
  });
});

describe("évaluation et calibration", () => {
  it("appariement glouton par recouvrement", () => {
    const p = [{ x: 0, y: 0, width: 10, height: 10 }, { x: 100, y: 100, width: 10, height: 10 }];
    const v = [{ x: 1, y: 1, width: 10, height: 10 }];
    expect([...apparier(p, v)]).toEqual([[0, 0]]);
  });

  it("mesure type et niveau séparément ; ne compte pas faux ce qui n'est pas vérifié", () => {
    const verite = {
      format: 1 as const, dataVersion: "x", provider: "claude", townHall: 15, image: { width: 100, height: 100 },
      annotations: [
        { buildingId: "cannon", level: 10, box: { x: 0, y: 0, width: 0.1, height: 0.1 } },
        { buildingId: "mortar", level: 8, box: { x: 0.5, y: 0.5, width: 0.1, height: 0.1 } },
      ],
      ecartees: [], complete: false,
    };
    const brut = analyse([
      det({ box: { x: 0, y: 0, width: 10, height: 10 }, level: 10, levelConfidence: 0.8, recognitionConfidence: 0.9 }),
      det({ box: { x: 50, y: 50, width: 10, height: 10 }, level: 7, recognitionConfidence: 0.4 }),
      det({ box: { x: 80, y: 80, width: 10, height: 10 } }),
    ]);
    const m = mesurerCapture(brut, verite);
    expect(m.reconnaissance).toEqual([{ score: 0.9, correct: true }, { score: 0.4, correct: false }]);
    expect(m.niveau).toEqual([{ score: 0.8, correct: true }]);
    const complete = mesurerCapture(brut, { ...verite, complete: true });
    expect(complete.reconnaissance).toHaveLength(3);
    expect(complete.vraisTrouves).toBe(2);
  });

  it("tranches de calibration et ECE", () => {
    const e = [
      ...Array.from({ length: 10 }, (_, i) => ({ score: 0.95, correct: i < 9 })),
      ...Array.from({ length: 10 }, (_, i) => ({ score: 0.55, correct: i < 2 })),
    ];
    const t = tranches(e);
    expect(t).toHaveLength(10);
    expect(t[9]).toMatchObject({ n: 10, accuracy: 0.9 });
    expect(t[5]).toMatchObject({ n: 10, accuracy: 0.2 });
    expect(tranches([{ score: 1, correct: true }])[9]!.n).toBe(1);
    expect(ece(e)).toBeCloseTo(0.5 * 0.05 + 0.5 * 0.35);
    expect(ece([])).toBeNull();
  });
});

describe("cadres, coût et archives (préparation des premières analyses)", () => {
  it("géométrie des cadres : tracer, déplacer, redimensionner, rester dans l'image", async () => {
    const { depuisPoints, deplacer, redimensionner, agrandir } = await import("@/lib/cadre");
    expect(depuisPoints(0.5, 0.6, 0.2, 0.1)).toEqual({ x: 0.2, y: 0.1, width: 0.3, height: 0.5 });
    expect(depuisPoints(-1, -1, 2, 0.5)).toEqual({ x: 0, y: 0, width: 1, height: 0.5 });
    expect(deplacer({ x: 0.8, y: 0.1, width: 0.1, height: 0.1 }, 0.5, -0.5)).toEqual({ x: 0.9, y: 0, width: 0.1, height: 0.1 });
    const r = redimensionner({ x: 0.2, y: 0.2, width: 0.2, height: 0.2 }, "bd", 0.5, 0.6);
    expect(r.x).toBeCloseTo(0.2); expect(r.width).toBeCloseTo(0.3); expect(r.height).toBeCloseTo(0.4);
    expect(agrandir({ x: 0.9, y: 0, width: 0.05, height: 0.1 }, 0.5, -1).width).toBeCloseTo(0.1);
  });

  it("coût estimé selon le modèle réellement utilisé", async () => {
    const { coutEstime } = await import("@/lib/vision/tarifs");
    const c = { inputTokens: 10_000, outputTokens: 10_000, cacheReadTokens: 0, cacheWriteTokens: 0 };
    expect(coutEstime({ ...c, model: "claude-sonnet-5-5" })).toBeCloseTo(0.12);
    expect(coutEstime({ ...c, model: "claude-opus-5-5" })).toBeCloseTo(0.24);
    expect(coutEstime({ ...c, model: "claude-opus-5" })).toBeCloseTo(0.3);
    expect(coutEstime({ ...c, model: "modele-inconnu" })).toBeNull();
  });

  it("un cadre ajusté ou tracé par le joueur prime et rend la capture complète", () => {
    const s = {
      townHall: 15, imageSize: { width: 1000, height: 500 },
      analysis: {
        provider: "claude", isDemo: false, dataVersion: "x", archiveId: "abc12345678",
        villageZone: { x: 0.1, y: 0.1, width: 0.8, height: 0.8 },
        detections: [{ uid: "d1", box: { x: 0.1, y: 0.1, width: 0.2, height: 0.2 } }],
      },
      items: [
        { uid: "d1", buildingId: "cannon", level: 10, confirmed: true, manual: false, box: { x: 0.12, y: 0.11, width: 0.1, height: 0.1 } },
        { uid: "manuel:mortar:1", buildingId: "mortar", level: 8, confirmed: true, manual: true, box: { x: 0.5, y: 0.5, width: 0.05, height: 0.05 } },
      ],
    };
    const c = construireContribution(s);
    expect(c.annotations.map((a) => a.box.x)).toEqual([0.12, 0.5]);
    expect(c.complete).toBe(true);
    expect(c.analyseId).toBe("abc12345678");
    expect(ContributionSchema.parse(c).villageZone).toEqual({ x: 0.1, y: 0.1, width: 0.8, height: 0.8 });
    // Zone du village recadrée par le joueur : elle prime sur celle de l'analyse.
    expect(construireContribution({ ...s, villageZone: { x: 0.05, y: 0.1, width: 0.9, height: 0.85 } }).villageZone)
      .toEqual({ x: 0.05, y: 0.1, width: 0.9, height: 0.85 });
    // Ajouté à la main SANS cadre : la capture n'est plus complète.
    const sansCadre = construireContribution({ ...s, items: [...s.items, { uid: "manuel:x_bow:1", buildingId: "x_bow", level: 3, confirmed: true, manual: true }] });
    expect(sansCadre.complete).toBe(false);
  });

  it("analyse brute archivée → exemple d'entraînement (lectures sûres seulement)", async () => {
    const { contributionDepuisAnalyse } = await import("@/lib/vision/archive");
    const c = contributionDepuisAnalyse({
      id: "a1abcdefgh", recueLe: "", fichierImage: "a1abcdefgh.jpg", provider: "claude", image: { width: 1000, height: 500 },
      townHallHint: null, dataVersion: "x", coutDollars: 0.1,
      brut: {
        isHomeVillage: true, townHall: { level: 15, confidence: 0.9 }, imageIssues: [],
        villageZone: { x: 100, y: 50, width: 800, height: 400 },
        detections: [
          det({ box: { x: 100, y: 100, width: 50, height: 50 }, level: 12, levelConfidence: 0.9 }),
          det({ box: { x: 300, y: 100, width: 50, height: 50 }, level: 7, levelConfidence: 0.4 }),
          det({ box: { x: 500, y: 100, width: 50, height: 50 }, recognitionConfidence: 0.2 }),
          det({ buildingId: null, box: { x: 700, y: 100, width: 50, height: 50 } }),
        ],
      },
    });
    expect(c.annotations).toHaveLength(2);
    expect(c.annotations.map((a) => a.level)).toEqual([12, null]);
    expect(c.annotations[0]!.box).toEqual({ x: 0.1, y: 0.2, width: 0.05, height: 0.1 });
    expect(c.villageZone).toEqual({ x: 0.1, y: 0.1, width: 0.8, height: 0.8 });
    expect(ContributionSchema.safeParse(c).success).toBe(true);
  });

  it("archive : enregistrée puis relue, sans perte", async () => {
    const { archiverAnalyse, listerAnalyses } = await import("@/lib/vision/archive");
    const racine = await mkdtemp(path.join(tmpdir(), "cp-archive-"));
    const brut = analyse([det({})], { level: 14, confidence: 0.8 });
    const id = await archiverAnalyse(Buffer.from("img"), "image/jpeg", {
      provider: "claude", image: { width: 10, height: 10 }, townHallHint: null, dataVersion: "x", brut, coutDollars: 0.12,
    }, racine);
    const [a] = await listerAnalyses(racine);
    expect(a!.id).toBe(id);
    expect(a!.brut.detections).toHaveLength(1);
    expect(a!.cheminImage.endsWith(".jpg")).toBe(true);
    await rm(racine, { recursive: true, force: true });
  });

  it("la zone du village est normalisée par le post-traitement", () => {
    const r = postprocess(GAME_DATA, { ...analyse([]), villageZone: { x: 100, y: 50, width: 800, height: 400 } },
      { provider: "claude", isDemo: false, width: 1000, height: 500 });
    expect(r.villageZone).toEqual({ x: 0.1, y: 0.1, width: 0.8, height: 0.8 });
  });
});
