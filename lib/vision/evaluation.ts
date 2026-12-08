/**
 * Mesure de la fiabilité d'un fournisseur de vision sur des captures vérifiées (fonctions pures,
 * utilisées par eval/evaluer.ts). C'est elle qui produit data/calibration.json : un score
 * affiché « 80 % » doit correspondre à 80 % de réussite mesurée.
 */
import type { CalibrationBin } from "./calibration";
import type { Annotation, Contribution } from "./contribution";
import { iou } from "./detecteur/sorties";
import type { RawAnalysis } from "./types";

export const IOU_APPARIEMENT = 0.5;

export interface Echantillon {
  score: number;
  correct: boolean;
}

export interface MesureCapture {
  /** Bâtiments vérifiés retrouvés (seulement pour une capture complète). */
  vraisTrouves: number;
  vraisTotal: number;
  reconnaissance: Echantillon[];
  niveau: Echantillon[];
  /** Bâtiments au bon type dont le niveau vérifié est connu, mais que le fournisseur n'a pas lu. */
  niveauxNonLus: number;
}

type BoitePx = { x: number; y: number; width: number; height: number };

const enPixels = (a: Annotation, image: { width: number; height: number }): BoitePx => ({
  x: a.box.x * image.width, y: a.box.y * image.height, width: a.box.width * image.width, height: a.box.height * image.height,
});

/** Appariement glouton des prédictions aux vérités, par recouvrement décroissant. */
export function apparier(predites: BoitePx[], vraies: BoitePx[], seuil = IOU_APPARIEMENT): Map<number, number> {
  const paires: { p: number; v: number; r: number }[] = [];
  predites.forEach((p, i) => vraies.forEach((v, j) => {
    const r = iou(p, v);
    if (r >= seuil) paires.push({ p: i, v: j, r });
  }));
  paires.sort((a, b) => b.r - a.r);
  const pris = new Map<number, number>();
  const vPris = new Set<number>();
  for (const x of paires) {
    if (pris.has(x.p) || vPris.has(x.v)) continue;
    pris.set(x.p, x.v);
    vPris.add(x.v);
  }
  return pris;
}

/**
 * Compare la sortie BRUTE d'un fournisseur (boîtes en pixels de l'image) à une capture vérifiée.
 * Dans une capture incomplète, une prédiction sans vérité correspondante n'est pas comptée
 * fausse : on ne sait pas si le joueur a simplement laissé ce bâtiment de côté.
 */
export function mesurerCapture(brut: RawAnalysis, verite: Contribution): MesureCapture {
  const vraies = verite.annotations.map((a) => enPixels(a, verite.image));
  const paires = apparier(brut.detections.map((d) => d.box), vraies);
  const m: MesureCapture = {
    vraisTrouves: 0, vraisTotal: verite.complete ? vraies.length : 0, reconnaissance: [], niveau: [], niveauxNonLus: 0,
  };
  brut.detections.forEach((d, i) => {
    const j = paires.get(i);
    if (j === undefined) {
      if (verite.complete) m.reconnaissance.push({ score: d.recognitionConfidence, correct: false });
      return;
    }
    const v = verite.annotations[j];
    if (!v) return;
    if (verite.complete) m.vraisTrouves++;
    const bonType = d.buildingId === v.buildingId;
    m.reconnaissance.push({ score: d.recognitionConfidence, correct: bonType });
    if (!bonType || v.level === null) return;
    if (d.level === null || d.levelConfidence === null) { m.niveauxNonLus++; return; }
    m.niveau.push({ score: d.levelConfidence, correct: d.level === v.level });
  });
  return m;
}

/** Dix tranches de 0,1 : fréquence de réussite observée et nombre d'exemples (même vides). */
export function tranches(echantillons: Echantillon[], nb = 10): CalibrationBin[] {
  return Array.from({ length: nb }, (_, k) => {
    const min = k / nb;
    const max = (k + 1) / nb;
    const dedans = echantillons.filter((e) => {
      const s = Math.min(1, Math.max(0, e.score));
      return s >= min && (s < max || (k === nb - 1 && s <= 1));
    });
    const ok = dedans.filter((e) => e.correct).length;
    return { min, max, accuracy: dedans.length ? ok / dedans.length : 0, n: dedans.length };
  });
}

/** Erreur de calibration attendue (ECE) : écart moyen entre score annoncé et réussite mesurée. */
export function ece(echantillons: Echantillon[], nb = 10): number | null {
  if (echantillons.length === 0) return null;
  return tranches(echantillons, nb).reduce((s, t) => {
    if (t.n === 0) return s;
    const scores = echantillons.filter((e) => {
      const x = Math.min(1, Math.max(0, e.score));
      return x >= t.min && (x < t.max || (t.max === 1 && x <= 1));
    });
    const moyenne = scores.reduce((a, e) => a + e.score, 0) / scores.length;
    return s + (t.n / echantillons.length) * Math.abs(moyenne - t.accuracy);
  }, 0);
}

export const taux = (e: Echantillon[]) => (e.length ? e.filter((x) => x.correct).length / e.length : null);
