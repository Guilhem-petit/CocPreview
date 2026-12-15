# Mesure de la fiabilité (eval/)

`npm run eval -- --fournisseur detecteur|claude|hybride [--source eval|val] [--ecrire]`

- `--source eval` (défaut) : captures de `eval/captures/`, **jamais utilisées pour l'entraînement**.
- `--source val` : contributions de `DATASET_DIR` tombées dans la part « validation ».
- `--ecrire` : met à jour `data/calibration.json` et `eval/RAPPORT_EVAL.md`.

## Ajouter une capture de mesure

Une capture de mesure a le même format qu'une contribution : copie `<id>.json` et l'image
correspondante depuis `.data/dataset/contributions/` vers `eval/captures/` (puis retire-les du
dossier de contributions pour qu'elles ne servent pas à l'entraînement).

Les captures de joueurs ne sont jamais commitées (`eval/captures/` est ignoré par git).

## Ce qui est mesuré

- **Bâtiments retrouvés** : part des bâtiments vérifiés retrouvés (captures complètes seulement).
- **Type correct** et **niveau correct**, avec l'erreur de calibration (ECE) de chaque score.
- **Niveaux non lus** : le fournisseur a préféré laisser la main au joueur (c'est voulu).
