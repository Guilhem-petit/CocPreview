/**
 * Fournisseur « demo » : produit un village FICTIF, déterministe, sans aucune IA.
 * Sert à essayer le parcours sans clé d'API et aux tests de bout en bout (qa-testeur).
 *
 * Il illustre volontairement tous les cas : niveaux sûrs, douteux, inconnus, un bâtiment
 * non reconnu, un exemplaire absent. L'interface affiche « DÉMONSTRATION » en permanence.
 */
import type { GameData } from "../../game-data/types";
import { buildingsForTownHall } from "../../game-data/rules";
import type { CatalogEntry, RawAnalysis, RawDetection, VisionInput, VisionProvider } from "../types";

export const DEMO_TOWN_HALL = 15;
export const DEMO_SIZE = { width: 1600, height: 1000 } as const;

/** Générateur pseudo-aléatoire déterministe (mulberry32). */
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Construit l'analyse de démonstration à partir de la vraie base de données du jeu. */
export function buildDemoAnalysis(data: GameData, th: number = DEMO_TOWN_HALL): RawAnalysis {
  const rnd = prng(42);
  const detections: RawDetection[] = [];
  const disponibles = buildingsForTownHall(data, th).filter((x) => x.building.category !== "mur");
  const cols = 14;
  const cell = { w: DEMO_SIZE.width / cols, h: 70 };
  let k = 0;
  let absentRetire = false;

  for (const { building, maxLevel, count } of disponibles) {
    for (let n = 0; n < count; n++) {
      // Un exemplaire volontairement absent de la « capture » (le premier mortier, s'il existe).
      if (!absentRetire && building.id === "mortar") {
        absentRetire = true;
        continue;
      }
      const col = k % cols;
      const row = Math.floor(k / cols);
      k++;
      const box = { x: col * cell.w + 6, y: row * cell.h + 6, width: cell.w - 12, height: cell.h - 12 };
      const ecart = Math.floor(rnd() * 4); // 0 à 3 niveaux sous le maximum
      const level = Math.max(1, maxLevel - ecart);
      const tirage = rnd();
      const levelConfidence = tirage < 0.55 ? 0.9 + rnd() * 0.09 : tirage < 0.8 ? 0.65 + rnd() * 0.24 : 0.25 + rnd() * 0.39;
      const inconnu = rnd() < 0.05;
      detections.push({
        buildingId: building.id,
        label: building.nameFr,
        box,
        recognitionConfidence: 0.85 + rnd() * 0.14,
        level: inconnu ? null : level,
        levelConfidence: inconnu ? null : Number(levelConfidence.toFixed(2)),
        alternatives: inconnu ? [] : [
          { level: Math.max(1, level - 1), confidence: Number(((1 - levelConfidence) * 0.7).toFixed(2)) },
          { level: Math.min(maxLevel, level + 1), confidence: Number(((1 - levelConfidence) * 0.3).toFixed(2)) },
        ].filter((a) => a.level !== level),
        note: inconnu ? "Bâtiment en partie masqué (démonstration)." : null,
      });
    }
  }

  // Un élément non reconnu.
  const col = k % cols;
  const row = Math.floor(k / cols);
  detections.push({
    buildingId: null,
    label: "Bâtiment non identifié",
    box: { x: col * cell.w + 6, y: row * cell.h + 6, width: cell.w - 12, height: cell.h - 12 },
    recognitionConfidence: 0.3,
    level: null,
    levelConfidence: null,
    alternatives: [],
    note: "Forme partiellement cachée par un menu (démonstration).",
  });

  return {
    isHomeVillage: true,
    townHall: { level: th, confidence: 0.97 },
    detections,
    imageIssues: ["Démonstration : ces données sont fictives et ne correspondent à aucune capture."],
  };
}

export class DemoVisionProvider implements VisionProvider {
  readonly id = "demo";
  readonly isDemo = true;
  constructor(private data: GameData) {}

  async analyze(input: VisionInput, _catalog: CatalogEntry[]): Promise<RawAnalysis> {
    return buildDemoAnalysis(this.data, input.townHallHint ?? DEMO_TOWN_HALL);
  }
}
