/**
 * Détecteur propre au site : fonctions PURES qui transforment les sorties brutes des deux
 * réseaux (ONNX) en `RawAnalysis`. Aucun accès disque, réseau ou image ici : tout est testable.
 *
 * Deux réseaux, deux scores distincts (règle n° 2 du projet) :
 * - le détecteur (format YOLO, sortie [1, 4 + C, N]) donne la boîte et le TYPE du bâtiment,
 *   avec la confiance de reconnaissance ;
 * - le classifieur de niveaux, appliqué à chaque bâtiment découpé, donne le NIVEAU, avec la
 *   confiance du niveau. Ses classes sont « idBatiment__niveau » : on ne garde que celles du
 *   type détecté, jusqu'au niveau max de l'HDV, puis on renormalise.
 *
 * Jamais de niveau deviné : si le classifieur n'a jamais appris ce type, ou s'il pense voir un
 * autre bâtiment, le niveau reste inconnu et le joueur le renseigne.
 */
import type { CatalogEntry, RawAnalysis, RawDetection } from "../types";

/** Classe spéciale du détecteur pour l'Hôtel de Ville (identifiant de la base du jeu). */
export const ID_HDV = "town_hall";

/** Séparateur des classes du classifieur de niveaux : « cannon__12 ». */
export const SEPARATEUR_NIVEAU = "__";

export function classeNiveau(buildingId: string, level: number): string {
  return `${buildingId}${SEPARATEUR_NIVEAU}${level}`;
}

export function lireClasseNiveau(classe: string): { buildingId: string; level: number } | null {
  const i = classe.lastIndexOf(SEPARATEUR_NIVEAU);
  if (i <= 0) return null;
  const level = Number(classe.slice(i + SEPARATEUR_NIVEAU.length));
  if (!Number.isInteger(level) || level < 0) return null;
  return { buildingId: classe.slice(0, i), level };
}

/** Mise à l'échelle avec bandes grises (« letterbox »), comme à l'entraînement. */
export interface Letterbox {
  echelle: number;
  /** Décalage horizontal et vertical (bandes) dans l'image carrée, en pixels. */
  dx: number;
  dy: number;
  /** Taille de l'image redimensionnée, sans les bandes. */
  largeur: number;
  hauteur: number;
  taille: number;
}

export function calculerLetterbox(largeur: number, hauteur: number, taille: number): Letterbox {
  const echelle = Math.min(taille / largeur, taille / hauteur);
  const l = Math.max(1, Math.round(largeur * echelle));
  const h = Math.max(1, Math.round(hauteur * echelle));
  return {
    echelle,
    dx: Math.floor((taille - l) / 2),
    dy: Math.floor((taille - h) / 2),
    largeur: l,
    hauteur: h,
    taille,
  };
}

/** Image RGB entrelacée (HWC, octets) → tenseur planaire (CHW, 0 à 1). */
export function versChw(pixels: Uint8Array, largeur: number, hauteur: number, canaux = 3): Float32Array {
  const n = largeur * hauteur;
  const sortie = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    const p = i * canaux;
    sortie[i] = (pixels[p] ?? 0) / 255;
    sortie[n + i] = (pixels[p + 1] ?? 0) / 255;
    sortie[2 * n + i] = (pixels[p + 2] ?? 0) / 255;
  }
  return sortie;
}

export interface BoiteBrute {
  /** Coordonnées dans l'image d'origine (pixels, origine en haut à gauche). */
  x: number;
  y: number;
  width: number;
  height: number;
  classe: number;
  score: number;
}

/**
 * Décode la sortie YOLO (v8 et suivants, sans NMS intégrée) : [1, 4 + C, N], chaque colonne
 * = (cx, cy, w, h) dans l'image carrée, puis C scores de classe. Les boîtes sont ramenées dans
 * l'image d'origine (on retire les bandes, on divise par l'échelle, on borne aux dimensions).
 */
export function decoderYolo(
  sortie: Float32Array | number[], dims: readonly number[], nbClasses: number, lb: Letterbox,
  origine: { width: number; height: number }, seuil: number,
): BoiteBrute[] {
  if (dims.length !== 3 || dims[1] !== 4 + nbClasses) {
    throw new Error(`Sortie du détecteur inattendue : [${dims.join(", ")}] pour ${nbClasses} classes.`);
  }
  const n = dims[2] ?? 0;
  const v = (i: number) => sortie[i] ?? 0;
  const boites: BoiteBrute[] = [];
  for (let j = 0; j < n; j++) {
    let meilleure = -1;
    let score = 0;
    for (let c = 0; c < nbClasses; c++) {
      const s = v((4 + c) * n + j);
      if (s > score) { score = s; meilleure = c; }
    }
    if (meilleure < 0 || score < seuil) continue;
    const cx = v(j);
    const cy = v(n + j);
    const w = v(2 * n + j);
    const h = v(3 * n + j);
    const x1 = Math.max(0, ((cx - w / 2) - lb.dx) / lb.echelle);
    const y1 = Math.max(0, ((cy - h / 2) - lb.dy) / lb.echelle);
    const x2 = Math.min(origine.width, ((cx + w / 2) - lb.dx) / lb.echelle);
    const y2 = Math.min(origine.height, ((cy + h / 2) - lb.dy) / lb.echelle);
    if (x2 - x1 < 1 || y2 - y1 < 1) continue;
    boites.push({ x: x1, y: y1, width: x2 - x1, height: y2 - y1, classe: meilleure, score });
  }
  return boites;
}

export function iou(a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number }): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.width * a.height + b.width * b.height - inter;
  return union > 0 ? inter / union : 0;
}

/**
 * Suppression des doublons (NMS) toutes classes confondues : deux bâtiments ne se superposent
 * pas dans un village, donc deux boîtes très recouvrantes désignent le même objet.
 */
export function nms<T extends { x: number; y: number; width: number; height: number; score: number }>(
  boites: T[], seuilIou: number, max = 400,
): T[] {
  const triees = [...boites].sort((a, b) => b.score - a.score);
  const gardees: T[] = [];
  for (const b of triees) {
    if (gardees.length >= max) break;
    if (gardees.every((g) => iou(g, b) < seuilIou)) gardees.push(b);
  }
  return gardees;
}

/** Softmax si le vecteur n'est pas déjà une distribution (somme ≈ 1, valeurs ≥ 0). */
export function probabilites(v: Float32Array | number[]): number[] {
  const arr = Array.from(v);
  const somme = arr.reduce((s, x) => s + x, 0);
  if (arr.every((x) => x >= 0) && Math.abs(somme - 1) < 1e-3) return arr;
  const m = Math.max(...arr);
  const e = arr.map((x) => Math.exp(x - m));
  const t = e.reduce((s, x) => s + x, 0);
  return e.map((x) => x / t);
}

/** Part minimale des probabilités sur le type détecté pour croire le classifieur de niveaux. */
export const MASSE_TYPE_MIN = 0.3;

export interface LectureNiveau {
  level: number | null;
  levelConfidence: number | null;
  alternatives: { level: number; confidence: number }[];
  note: string | null;
}

/**
 * Lit le niveau d'un bâtiment de type connu à partir des probabilités du classifieur.
 * - On ne garde que les classes de ce type, jusqu'au niveau max de l'HDV (si connu).
 * - Si le classifieur met moins de 30 % sur ce type, il « voit » autre chose : niveau inconnu.
 */
export function lireNiveau(probas: number[], classes: string[], buildingId: string, maxLevel?: number): LectureNiveau {
  const candidats: { level: number; p: number }[] = [];
  let masseType = 0;
  classes.forEach((c, i) => {
    const lu = lireClasseNiveau(c);
    if (!lu || lu.buildingId !== buildingId) return;
    masseType += probas[i] ?? 0;
    if (maxLevel === undefined || lu.level <= maxLevel) candidats.push({ level: lu.level, p: probas[i] ?? 0 });
  });
  if (candidats.length === 0) {
    return { level: null, levelConfidence: null, alternatives: [], note: "Niveau pas encore appris par le détecteur : à renseigner." };
  }
  if (masseType < MASSE_TYPE_MIN) {
    return { level: null, levelConfidence: null, alternatives: [], note: "Le lecteur de niveau hésite sur le type de ce bâtiment : à vérifier." };
  }
  const total = candidats.reduce((s, c) => s + c.p, 0);
  if (total <= 0) return { level: null, levelConfidence: null, alternatives: [], note: "Niveau illisible : à renseigner." };
  const [premier, ...autres] = candidats.map((c) => ({ level: c.level, confidence: c.p / total })).sort((a, b) => b.confidence - a.confidence);
  if (!premier) return { level: null, levelConfidence: null, alternatives: [], note: "Niveau illisible : à renseigner." };
  return { level: premier.level, levelConfidence: premier.confidence, alternatives: autres.slice(0, 2), note: null };
}

export interface DetectionModele {
  boite: BoiteBrute;
  /** Identifiant du bâtiment (classes du détecteur = identifiants de la base du jeu). */
  buildingId: string;
  niveau: LectureNiveau | null;
}

/**
 * Assemble la `RawAnalysis` : identifiants inconnus de la base → type à identifier,
 * HDV = la détection « town_hall » la plus sûre, problèmes d'image si trop peu de bâtiments.
 */
export function assemblerAnalyse(detections: DetectionModele[], catalogue: CatalogEntry[], connus: Set<string>): RawAnalysis {
  const parId = new Map(catalogue.map((c) => [c.id, c]));
  const brutes: RawDetection[] = detections.map((d) => {
    const connu = connus.has(d.buildingId);
    const entree = parId.get(d.buildingId);
    return {
      buildingId: connu ? d.buildingId : null,
      label: entree?.nameFr ?? d.buildingId,
      box: { x: d.boite.x, y: d.boite.y, width: d.boite.width, height: d.boite.height },
      recognitionConfidence: d.boite.score,
      level: d.niveau?.level ?? null,
      levelConfidence: d.niveau?.level != null ? d.niveau.levelConfidence : null,
      alternatives: d.niveau?.alternatives ?? [],
      note: connu ? d.niveau?.note ?? null : `Type « ${d.buildingId} » appris par le détecteur mais absent de la base du jeu.`,
    };
  });

  const hdv = detections
    .filter((d) => d.buildingId === ID_HDV)
    .sort((a, b) => b.boite.score - a.boite.score)[0];
  const townHall = hdv?.niveau?.level != null
    ? { level: hdv.niveau.level, confidence: Math.min(hdv.boite.score, hdv.niveau.levelConfidence ?? 0) }
    : { level: null, confidence: null };

  const imageIssues: string[] = [];
  if (detections.length < 5) {
    imageIssues.push("Très peu de bâtiments reconnus : vérifie que la capture montre tout le village, dézoomé, sans menu ouvert.");
  }
  return {
    isHomeVillage: hdv !== undefined || detections.length >= 10,
    townHall,
    detections: brutes,
    imageIssues,
  };
}
