/**
 * Petite image d'un élément, à gauche de son nom. Décorative (le nom est écrit à côté) :
 * `alt` vide. Rien n'est affiché tant que l'image de cet élément n'a pas été ajoutée.
 */
import { imageElement } from "@/lib/images-elements";

export function IconeElement({ id, taille = 40 }: { id: string; taille?: number }) {
  const src = imageElement(id);
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element -- petite image statique, déjà au bon format
  return <img className="icone-element" src={src} alt="" width={taille} height={taille} loading="lazy" decoding="async" />;
}
