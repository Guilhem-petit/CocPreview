/**
 * Fonctions du site activables par configuration (côté serveur).
 *
 * ANALYSE_IMAGE=1 : analyse d'une capture du village (Claude ou détecteur du site), avec
 * vérification guidée et don de captures. EN PAUSE pour la v1 (décision du 2026-12-08) : le
 * site repose sur l'export du jeu et la saisie des bâtiments. Le code reste en place,
 * testé, et se réactive avec cette seule variable.
 */
export function analyseImageActive(env: Record<string, string | undefined> = process.env): boolean {
  return env.ANALYSE_IMAGE === "1";
}
