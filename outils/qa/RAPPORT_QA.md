# Rapport QA — Clash Progress

**Date : 2026-12-07** · Commit : « style: vallée dessinée, prairie et nouvel en-tête »
Outil : `outils/qa/parcours.mjs` (Playwright + Chromium), sur le build de production (`next start`),
sans clé d'API d'analyse (parcours en démonstration), avec un faux serveur de l'API officielle Clash of Clans pour l'import par tag. Captures : `outils/qa/captures/` (JPEG, densité 2).

```bash
npm run build
node outils/qa/parcours.mjs
```

## Résultat : 141 / 141 vérifications réussies (35 par largeur à 375, 768, 1280 px + 25 sur l'import par tag + 11 sur les comptes)

| Vérification | 375 | 768 | 1280 |
|---|---|---|---|
| Bouton « ANALYSER MON VILLAGE » visible au premier écran | OK | OK | OK |
| Pas de défilement horizontal (accueil, vérification, résultats) | OK | OK | OK |
| Données structurées (WebApplication + FAQPage) présentes | OK | OK | OK |
| Import d'image : aperçu affiché | OK | OK | OK |
| Contrôle qualité : avertissement « image petite » | OK | OK | OK |
| Démonstration annoncée comme telle | OK | OK | OK |
| L'élément non reconnu passe en premier dans la file | OK | OK | OK |
| « Confirmer » impossible tant que le niveau est inconnu | OK | OK | OK |
| Une correction (type + niveau) retire l'élément de la file | OK | OK | OK |
| « Laisser inconnu » : niveau jamais deviné, élément sorti de la file | OK | OK | OK |
| « Confirmer » valide l'élément | OK | OK | OK |
| Validation groupée des éléments sûrs (≥ 90 %) | OK | OK | OK |
| Temps estimé affiché, estimation partielle signalée | OK | OK | OK |
| 6 ouvriers : recalcul immédiat (112 j 20 h → 94 j) | OK | OK | OK |
| Pass Or : recalcul immédiat (94 j → 75 j 4 h) | OK | OK | OK |
| La session survit au rechargement | OK | OK | OK |
| Sauvegarde proposée à la reprise après « Nouvelle analyse » | OK | OK | OK |
| Focus clavier sur le titre après changement d'étape | OK | OK | OK |
| Lien d'évitement atteint au premier Tab | OK | OK | OK |
| Sans IA, la voie gratuite est proposée d'abord | OK | OK | OK |
| Saisie gratuite : HDV 12 → liste des bâtiments de l'HDV 12 | OK | OK | OK |
| Saisie sans défilement horizontal | OK | OK | OK |
| « Cases vides au max » remplit tout → « Déjà maxé » | OK | OK | OK |
| Résultat marqué « Niveaux saisis à la main » | OK | OK | OK |
| Temps « tout maxer jusqu'à l'HDV 19 » affiché (HDV 12 maxé : 1258 j 2 h) | OK | OK | OK |
| Tableau HDV par HDV : 8 lignes (12 → 19) | OK | OK | OK |
| Résultats de la saisie sans défilement horizontal | OK | OK | OK |
| Un canon au niveau 1 → temps recalculé | OK | OK | OK |
| Changer d'HDV (12 → 13) met la liste à jour, nouveaux exemplaires à renseigner | OK | OK | OK |
| Aucune erreur dans la console | OK | OK | OK |

## Import par tag joueur (375 et 1280 px, faux serveur de l'API officielle)

| Vérification | 375 | 1280 |
|---|---|---|
| Tag mal formé refusé avec une explication (sans appel à l'API) | OK | OK |
| Tag inconnu → « Aucun joueur avec ce tag » | OK | OK |
| Tag importé → saisie ouverte directement à l'HDV 15 | OK | OK |
| Niveaux de la Reine des archères et du Dragon lus dans le profil | OK | OK |
| Laboratoire coché automatiquement, niveaux marqués « profil » | OK | OK |
| Les bâtiments restent à saisir (absents de l'API) | OK | OK |
| Saisie avec le labo sans défilement horizontal | OK | OK |
| Labo limitant : expliqué, et 5 ou 6 ouvriers donnent le même temps (19 j 12 h) | OK | OK |
| Aucune erreur dans la page | OK | OK |
| L'API n'est appelée que pour un tag bien formé (4 appels) | OK | |

## Comptes (375 px, base en mémoire)

| Vérification | Résultat |
|---|---|
| Mot de passe trop court refusé | OK |
| Création puis connexion automatique | OK |
| Cookie de session httpOnly et SameSite=Lax | OK |
| Village enregistré automatiquement (indicateur fidèle) | OK |
| Mauvais mot de passe refusé | OK |
| Connexion sur un autre appareil : le village HDV 11 se rouvre tout seul | OK |
| Les niveaux enregistrés reviennent (« Déjà maxé ») | OK |
| L'HDV du compte est mis en avant pour une nouvelle saisie | OK |
| Déconnexion | OK |
| Après suppression du compte, la connexion est refusée | OK |
| Écriture depuis un autre site refusée (403) | OK |

## Défauts trouvés pendant la QA (corrigés)
- DA v3 : le champ du tag dans le panneau violet était une carte sombre avec un libellé violet
  illisible → les cartes posées dans un panneau violet deviennent des tuiles claires.
- DA v3 : le paysage, dimensionné sur toute la hauteur de l'accueil, était trop zoomé (îles
  coupées) → il occupe désormais exactement le premier écran.
- Saisie avec le labo à 375 px : 14 px de défilement horizontal (grille sans `minmax(0, 1fr)`,
  menus de niveau trop larges) → corrigé.
- Champ du tag joueur sans `type="text"` : fond clair par défaut sur le panneau sombre → corrigé.

0. **Comptes** : l'indicateur affichait « Enregistré sur ton compte ✓ » avant l'envoi réel ;
   il affiche désormais « Enregistrement… » jusqu'à la réponse du serveur.

1. **Données** : le mur était classé « défense » au lieu de « mur » ; il aurait été exigé un par
   un dans les « absents » et compté dans la vérification. Corrigé dans le script de conversion et
   dans `buildings.json`, avec un test.
2. **Focus perdu** après « Nouvelle analyse » (le bouton disparaissait) : le focus va désormais
   au titre de l'étape.
3. **Numéros de priorité rognés** en haut du plan : placés à l'intérieur des boîtes.
4. **Mobile** : les réglages se trouvaient sous tous les résultats ; ils suivent maintenant
   directement le temps estimé (à droite et collants sur ordinateur).
5. **Mobile** : la file de vérification (97 lignes) repoussait les « absents » tout en bas :
   10 lignes affichées, puis « Voir les N autres » ; les absents passent avant la file.
6. **En-tête à 375 px** : le logo passait sur deux lignes ; la pastille « Estimation, pas
   garantie » est masquée sous 420 px (le message reste dans les résultats et le pied de page).

## Accessibilité (relecture manuelle, Web Design Guidelines)

- Fiabilité jamais portée par la seule couleur : libellé (Sûr / À vérifier / Prioritaire /
  Inconnu), forme de pastille différente et, sur le plan, style de bordure différent
  (plein, tirets, épais, pointillés).
- Cibles tactiles ≥ 44 px (boutons, cases, sélecteurs, segments d'ouvriers).
- Onglets ARIA (`tablist`/`tab`/`tabpanel`), annonces `aria-live` après l'analyse et la
  sauvegarde, `aria-busy` pendant l'analyse et le recalcul.
- Le tableau des ouvriers garde les valeurs en texte (les barres sont décoratives).
- `prefers-reduced-motion` respecté.

## Non testé / limites

- **Analyse réelle par Claude** : aucune clé d'API dans l'environnement de test. Le contrat
  (`VisionProvider` + Zod) est testé avec le fournisseur de démonstration ; une vraie capture
  reste à essayer (et c'est le jeu `eval/` qui mesurera la qualité).
- **Lecture par tag** (`/api/joueur`) : nécessite `COC_API_TOKEN`, non testée de bout en bout.
- Pas d'audit automatique axe-core (non installé) ; contrastes vérifiés sur les jetons de
  DESIGN.md.
- Safari / Firefox non testés (Chromium uniquement).
