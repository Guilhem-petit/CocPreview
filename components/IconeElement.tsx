/**
 * Petite image d'un élément, à gauche de son nom. Décorative (le nom est écrit à côté) :
 * `alt` vide. Tant que l'image de cet élément n'a pas été ajoutée, une place vide de même taille
 * garde les noms alignés dans les listes (`reserver={false}` pour ne rien afficher).
 */
import type React from "react";
import { imageElement } from "@/lib/images-elements";

export function IconeElement({ id, taille = 40, reserver = true }: { id: string; taille?: number; reserver?: boolean }) {
  const src = imageElement(id);
  if (!src) {
    return reserver ? <span className="icone-element icone-vide" style={{ "--taille": `${taille}px` } as React.CSSProperties} aria-hidden="true" /> : null;
  }
  // eslint-disable-next-line @next/next/no-img-element -- petite image statique, déjà au bon format
  return <img className="icone-element" src={src} alt="" width={taille} height={taille} loading="lazy" decoding="async" />;
}
