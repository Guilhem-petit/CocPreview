/**
 * Vérifie la base de données du jeu (data/game/) : npm run data:check
 * Contrôles : niveaux continus, HDV croissants, durées ≥ 0, identifiants uniques,
 * nombres d'exemplaires présents, références de fusion valides. Affiche le taux de niveaux vérifiés.
 * Sort en erreur (code 1) au moindre problème bloquant.
 */
import { GAME_DATA } from "../lib/game-data/index.ts";

const erreurs: string[] = [];
const ids = new Set<string>();
let niveaux = 0;
let verifies = 0;

for (const b of GAME_DATA.buildings) {
  if (ids.has(b.id)) erreurs.push(`Identifiant en double : ${b.id}`);
  ids.add(b.id);
  const lv = [...b.levels].sort((a, c) => a.level - c.level);
  lv.forEach((l, i) => {
    niveaux++;
    if (l.verified) verifies++;
    if (l.level !== i + 1) erreurs.push(`${b.id} : niveau ${i + 1} manquant`);
    if (l.seconds < 0) erreurs.push(`${b.id} niveau ${l.level} : durée négative`);
    if (i > 0 && l.th < lv[i - 1]!.th) erreurs.push(`${b.id} niveau ${l.level} : HDV requis en baisse`);
  });
  if (Object.keys(b.countByTh).length === 0) erreurs.push(`${b.id} : countByTh vide`);
}
for (const b of GAME_DATA.buildings) {
  for (const l of b.levels as { level: number; mergeFrom?: { id: string }[] }[]) {
    for (const m of l.mergeFrom ?? []) if (!ids.has(m.id)) erreurs.push(`${b.id} niveau ${l.level} : fusion vers ${m.id} inconnu`);
  }
}

console.log(`Base ${GAME_DATA.meta.dataVersion} — ${GAME_DATA.meta.gameUpdate}`);
console.log(`${GAME_DATA.buildings.length} bâtiments, ${niveaux} niveaux, ${verifies} vérifiés (${((verifies / niveaux) * 100).toFixed(1)} %), HDV max ${GAME_DATA.meta.maxTownHall}`);
if (erreurs.length) {
  console.error(`\n${erreurs.length} problème(s) :\n- ${erreurs.join("\n- ")}`);
  process.exit(1);
}
console.log("Aucun problème bloquant.");
