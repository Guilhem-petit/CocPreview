/**
 * Fusion « hybride » : le détecteur du site d'abord, Claude en renfort sur ses doutes.
 * Fonction PURE (testée) ; le fournisseur `hybride` décide quand appeler Claude.
 *
 * Règles, sans jamais mélanger les échelles de confiance en silence :
 * - une détection sûre du détecteur est gardée telle quelle ;
 * - une détection douteuse (type ou niveau) reprend le niveau lu par Claude sur la même boîte
 *   (recouvrement ≥ 30 % et même type), avec une note qui le dit ;
 * - un bâtiment vu par Claude mais pas par le détecteur est ajouté, avec une note ;
 * - l'HDV vient de la lecture la plus sûre.
 * Les scores de l'analyse hybride sont calibrés pour le fournisseur « hybride » lui-même.
 */
import type { RawAnalysis, RawDetection } from "../types";
import { iou } from "./sorties";

export interface SeuilsDoute {
  reconnaissance: number;
  niveau: number;
}
export const SEUILS_DOUTE: SeuilsDoute = { reconnaissance: 0.6, niveau: 0.6 };

export function estDouteuse(d: RawDetection, s: SeuilsDoute = SEUILS_DOUTE): boolean {
  return d.buildingId === null || d.recognitionConfidence < s.reconnaissance
    || d.level === null || (d.levelConfidence ?? 0) < s.niveau;
}

/** Part des détections douteuses (1 si aucune détection : il faut un autre avis). */
export function partDouteuse(a: RawAnalysis, s: SeuilsDoute = SEUILS_DOUTE): number {
  if (a.detections.length === 0) return 1;
  return a.detections.filter((d) => estDouteuse(d, s)).length / a.detections.length;
}

const RECOUVREMENT = 0.3;

export function fusionner(detecteur: RawAnalysis, claude: RawAnalysis, s: SeuilsDoute = SEUILS_DOUTE): RawAnalysis {
  const utilisees = new Set<number>();
  const apparier = (d: RawDetection, memeType: boolean) => {
    let meilleur = -1;
    let score = RECOUVREMENT;
    claude.detections.forEach((c, i) => {
      if (utilisees.has(i)) return;
      if (memeType && c.buildingId !== d.buildingId) return;
      const r = iou(d.box, c.box);
      if (r >= score) { score = r; meilleur = i; }
    });
    return meilleur;
  };

  const detections: RawDetection[] = detecteur.detections.map((d) => {
    const i = apparier(d, d.buildingId !== null);
    if (i >= 0) utilisees.add(i);
    const c = i >= 0 ? claude.detections[i] : undefined;
    if (!estDouteuse(d, s) || !c) return d;
    if (d.buildingId === null && c.buildingId !== null) {
      const repris: RawDetection = { ...c, box: d.box, note: "Type et niveau lus par Claude (le détecteur n'a pas reconnu ce bâtiment)." };
      return repris;
    }
    if (c.level === null) return d;
    const niveauDouteux = d.level === null || (d.levelConfidence ?? 0) < s.niveau;
    if (!niveauDouteux) return d;
    return {
      ...d,
      level: c.level,
      levelConfidence: c.levelConfidence,
      alternatives: c.alternatives,
      note: d.level !== null && d.level !== c.level
        ? `Niveau lu par Claude (${c.level}) ; le détecteur hésitait sur ${d.level}.`
        : "Niveau lu par Claude (le détecteur n'était pas sûr).",
    };
  });

  // Bâtiments manqués par le détecteur.
  claude.detections.forEach((c, i) => {
    if (utilisees.has(i)) return;
    if (detecteur.detections.some((d) => iou(d.box, c.box) >= RECOUVREMENT)) return;
    detections.push({ ...c, note: c.note ?? "Repéré par Claude uniquement." });
  });

  const thD = detecteur.townHall;
  const thC = claude.townHall;
  const townHall = thD.level !== null && (thC.level === null || (thD.confidence ?? 0) >= (thC.confidence ?? 0)) ? thD : thC;

  return {
    isHomeVillage: detecteur.isHomeVillage || claude.isHomeVillage,
    townHall,
    detections,
    imageIssues: [...new Set([...claude.imageIssues, ...detecteur.imageIssues.filter((x) => !x.startsWith("Très peu"))])],
  };
}
