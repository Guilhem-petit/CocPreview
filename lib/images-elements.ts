/**
 * Images des bâtiments, héros, troupes et familiers, servies depuis `public/elements/<id>.webp`.
 * Elles sont ajoutées une par une par le porteur du projet : seul un identifiant listé ici est
 * affiché, pour ne jamais demander une image absente.
 */
export const IMAGES_ELEMENTS: ReadonlySet<string> = new Set<string>([]);

export function imageElement(id: string): string | null {
  return IMAGES_ELEMENTS.has(id) ? `/elements/${id}.webp` : null;
}
