/**
 * Géométrie des cadres (normalisés 0 à 1) pour ajuster ou tracer un bâtiment sur la capture.
 * Fonctions pures, testées : l'interface ne fait que convertir les gestes en coordonnées.
 */
import type { Box } from "./vision/types";

export type Coin = "hg" | "hd" | "bg" | "bd";

/** Taille minimale d'un cadre : 0,5 % de l'image. */
export const TAILLE_MIN = 0.005;

const borne = (v: number) => Math.min(1, Math.max(0, v));

/** Cadre à partir de deux points (sens quelconque), borné à l'image. */
export function depuisPoints(ax: number, ay: number, bx: number, by: number): Box {
  const x1 = borne(Math.min(ax, bx));
  const y1 = borne(Math.min(ay, by));
  const x2 = borne(Math.max(ax, bx));
  const y2 = borne(Math.max(ay, by));
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

/** Déplace le cadre sans le faire sortir de l'image. */
export function deplacer(b: Box, dx: number, dy: number): Box {
  return {
    ...b,
    x: Math.min(1 - b.width, Math.max(0, b.x + dx)),
    y: Math.min(1 - b.height, Math.max(0, b.y + dy)),
  };
}

/** Amène un coin au point (x, y) ; le coin opposé reste fixe. */
export function redimensionner(b: Box, coin: Coin, x: number, y: number): Box {
  const fixeX = coin === "hg" || coin === "bg" ? b.x + b.width : b.x;
  const fixeY = coin === "hg" || coin === "hd" ? b.y + b.height : b.y;
  return depuisPoints(fixeX, fixeY, x, y);
}

/** Agrandit (d > 0) ou rétrécit le cadre par ses bords droit et bas (clavier). */
export function agrandir(b: Box, dw: number, dh: number): Box {
  return {
    ...b,
    width: Math.min(1 - b.x, Math.max(TAILLE_MIN, b.width + dw)),
    height: Math.min(1 - b.y, Math.max(TAILLE_MIN, b.height + dh)),
  };
}

export const assezGrand = (b: Box) => b.width >= TAILLE_MIN && b.height >= TAILLE_MIN;
