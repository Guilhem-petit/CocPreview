/**
 * Analyse par tuiles (pur, sans réseau) : un village complet tient dans une seule image où
 * chaque bâtiment ne fait que quelques dizaines de pixels, trop peu pour que le modèle les
 * repère tous et lise leur niveau. On découpe donc la zone du village en tuiles qui se
 * recouvrent, on agrandit chacune aux limites du modèle, puis on ramène les boîtes dans le
 * repère de la capture et on retire les doublons (un bâtiment vu dans deux tuiles).
 */
import type { Box, RawDetection } from "./types";

/** Recouvrement entre deux tuiles voisines (part de la largeur d'une tuile). */
export const RECOUVREMENT = 0.25;
/** Marge ajoutée autour de la zone du village (part de sa taille). */
export const MARGE_ZONE = 0.04;
/** Agrandissement maximal d'une tuile : au-delà, l'image n'apporte plus rien au modèle. */
export const AGRANDISSEMENT_MAX = 3;

/** Nombre de tuiles par côté (variable VISION_TUILES : 1 = pas de découpe ; défaut 2). */
export function tuilesParCote(valeur: string | undefined): number {
  const n = Number(valeur);
  return Number.isInteger(n) && n >= 1 && n <= 4 ? n : 2;
}

/** Les tuiles (en pixels de la capture) qui couvrent la zone, n × n, avec recouvrement. */
export function grille(zone: Box | null | undefined, largeur: number, hauteur: number, n: number): Box[] {
  const base = zone && zone.width > 0 && zone.height > 0 ? zone : { x: 0, y: 0, width: largeur, height: hauteur };
  const mx = base.width * MARGE_ZONE;
  const my = base.height * MARGE_ZONE;
  const x0 = Math.max(0, base.x - mx);
  const y0 = Math.max(0, base.y - my);
  const x1 = Math.min(largeur, base.x + base.width + mx);
  const y1 = Math.min(hauteur, base.y + base.height + my);
  const w = x1 - x0;
  const h = y1 - y0;
  if (w <= 0 || h <= 0) return [];
  // n tuiles de largeur t avec un recouvrement r·t couvrent exactement w : n·t − (n−1)·r·t = w.
  const tw = w / (n - (n - 1) * RECOUVREMENT);
  const th = h / (n - (n - 1) * RECOUVREMENT);
  const tuiles: Box[] = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = Math.round(x0 + i * tw * (1 - RECOUVREMENT));
      const y = Math.round(y0 + j * th * (1 - RECOUVREMENT));
      tuiles.push({
        x,
        y,
        width: Math.min(Math.round(tw), Math.round(x1) - x),
        height: Math.min(Math.round(th), Math.round(y1) - y),
      });
    }
  }
  return tuiles;
}

/** Position lisible d'une tuile dans la grille (pour les messages au joueur). */
export function nomTuile(index: number, n: number): string {
  if (n === 1) return "le village";
  const ligne = Math.floor(index / n);
  const col = index % n;
  const v = n === 2 ? ["haut", "bas"][ligne] : ["haut", "milieu", "bas"][Math.min(ligne, 2)];
  const h = n === 2 ? ["gauche", "droite"][col] : ["gauche", "centre", "droite"][Math.min(col, 2)];
  return `${v} ${h}`;
}

/** Ramène une boîte de l'image agrandie d'une tuile dans le repère de la capture. */
export function versCapture(box: Box, tuile: Box, echelle: number): Box {
  return {
    x: tuile.x + box.x / echelle,
    y: tuile.y + box.y / echelle,
    width: box.width / echelle,
    height: box.height / echelle,
  };
}

function aire(b: Box): number {
  return Math.max(0, b.width) * Math.max(0, b.height);
}

function intersection(a: Box, b: Box): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return Math.max(0, w) * Math.max(0, h);
}

/** Part de la plus petite boîte couverte par l'autre (1 = l'une contient l'autre). */
export function recouvrementMin(a: Box, b: Box): number {
  const m = Math.min(aire(a), aire(b));
  return m > 0 ? intersection(a, b) / m : 0;
}

/** Intersection sur union. */
export function iouBoites(a: Box, b: Box): number {
  const inter = intersection(a, b);
  const union = aire(a) + aire(b) - inter;
  return union > 0 ? inter / union : 0;
}

/** Au-delà, deux détections désignent le même bâtiment. */
export const SEUIL_DOUBLON = 0.6;

/**
 * Même type : la plus petite boîte est-elle couverte par l'autre (bâtiment coupé par un bord) ?
 * Types différents : il faut qu'elles se superposent vraiment (IoU), sinon un piège posé au pied
 * d'un grand bâtiment, dont la boîte déborde sur lui, serait pris pour un doublon.
 */
function memeBatiment(a: RawDetection, b: RawDetection): boolean {
  return a.buildingId === b.buildingId
    ? recouvrementMin(a.box, b.box) >= SEUIL_DOUBLON
    : iouBoites(a.box, b.box) >= SEUIL_DOUBLON;
}

/**
 * Retire les doublons entre tuiles. Deux détections du même type qui se recouvrent sont le
 * même bâtiment : on garde la boîte entière (la plus grande) si l'autre est coupée par un bord
 * de tuile, sinon la plus sûre. Deux types différents au même endroit : on garde le plus sûr et
 * on note le désaccord, pour que le joueur vérifie.
 */
export function dedoublonner(detections: RawDetection[]): RawDetection[] {
  const gardees: RawDetection[] = [];
  for (const d of [...detections].sort((a, b) => b.recognitionConfidence - a.recognitionConfidence)) {
    const i = gardees.findIndex((g) => memeBatiment(g, d));
    if (i < 0) {
      gardees.push(d);
      continue;
    }
    const g = gardees[i]!;
    if (g.buildingId === d.buildingId) {
      // La boîte coupée par un bord de tuile est nettement plus petite que l'entière.
      if (aire(d.box) > aire(g.box) / 0.8) gardees[i] = { ...d, recognitionConfidence: Math.max(d.recognitionConfidence, g.recognitionConfidence) };
    } else if (!(g.note ?? "").includes(d.label)) {
      gardees[i] = { ...g, note: [g.note, `une autre vue y voyait : ${d.label}`].filter(Boolean).join(" ; ") };
    }
  }
  return gardees;
}
