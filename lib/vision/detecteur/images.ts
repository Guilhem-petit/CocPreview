/**
 * Préparation des images pour le détecteur, avec `sharp`. Les MÊMES fonctions servent à
 * l'entraînement (export du jeu de données) et à l'analyse : un bâtiment est découpé et mis à
 * l'échelle exactement de la même façon des deux côtés.
 */
import sharp from "sharp";
import { calculerLetterbox, versChw, type Letterbox } from "./sorties";

/** Gris des bandes, identique à celui de l'entraînement YOLO. */
const GRIS = { r: 114, g: 114, b: 114 };

export interface ImageDecodee {
  /** Image normalisée (orientation EXIF appliquée), encodée en PNG sans perte. */
  png: Buffer;
  width: number;
  height: number;
}

export async function decoder(image: Buffer): Promise<ImageDecodee> {
  const { data, info } = await sharp(image).rotate().removeAlpha().png().toBuffer({ resolveWithObject: true });
  return { png: data, width: info.width, height: info.height };
}

/** Image entière → tenseur carré [1, 3, taille, taille] avec bandes grises. */
export async function tenseurDetection(img: ImageDecodee, taille: number): Promise<{ donnees: Float32Array; lb: Letterbox }> {
  const lb = calculerLetterbox(img.width, img.height, taille);
  const { data } = await sharp(img.png)
    .resize(lb.largeur, lb.hauteur, { fit: "fill" })
    .extend({
      left: lb.dx, top: lb.dy,
      right: taille - lb.largeur - lb.dx, bottom: taille - lb.hauteur - lb.dy,
      background: GRIS,
    })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { donnees: versChw(data, taille, taille), lb };
}

/** Zone à découper autour d'une boîte (marge comprise), bornée à l'image. */
export function zoneDecoupe(box: { x: number; y: number; width: number; height: number },
  img: { width: number; height: number }, marge: number) {
  const mx = box.width * marge;
  const my = box.height * marge;
  const left = Math.max(0, Math.floor(box.x - mx));
  const top = Math.max(0, Math.floor(box.y - my));
  const right = Math.min(img.width, Math.ceil(box.x + box.width + mx));
  const bottom = Math.min(img.height, Math.ceil(box.y + box.height + my));
  return { left, top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) };
}

/** Bâtiment découpé, mis au carré (bandes grises), en image PNG de `taille` px. */
export async function decoupePng(img: ImageDecodee, box: { x: number; y: number; width: number; height: number },
  taille: number, marge: number): Promise<Buffer> {
  return sharp(img.png)
    .extract(zoneDecoupe(box, img, marge))
    .resize(taille, taille, { fit: "contain", background: GRIS })
    .removeAlpha()
    .png()
    .toBuffer();
}

/** Bâtiment découpé → tenseur [1, 3, taille, taille] pour le classifieur de niveaux. */
export async function tenseurDecoupe(img: ImageDecodee, box: { x: number; y: number; width: number; height: number },
  taille: number, marge: number): Promise<Float32Array> {
  const { data } = await sharp(await decoupePng(img, box, taille, marge)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return versChw(data, taille, taille);
}
