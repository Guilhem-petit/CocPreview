# Rapport QA — Clash Progress

## Mise en ligne : publicités, mesure d'audience, /admin, pages légales (2026-12-15)

`node outils/qa/mise-en-ligne.mjs` (build de production, AdSense configuré avec un faux
identifiant, script Google intercepté) : **88 / 88** à 375, 768 et 1280 px. Vérifié :
`robots.txt`, `sitemap.xml` et `ads.txt` conformes ; `/api/stats` répond toujours 204 et ignore
les robots, Do Not Track et les requêtes invalides ; script AdSense et balise
`google-adsense-account` présents ; un seul emplacement sur l'accueil, signalé « Publicité »,
placé après l'outil ; un lien canonique propre à chaque page ; pages légales lisibles, sans
défilement horizontal ; `/admin` non indexé, sans publicité, refuse un mauvais code et une autre
origine, et affiche la source `utm_source` de la visite ; cookie admin httpOnly et SameSite
strict ; aucune erreur JavaScript. Corrigé pendant la QA : à 375 px, les colonnes « Nombre » et
« Part » du tableau de bord se coupaient au milieu des mots.

Non-régression : `parcours.mjs` **146 / 146**, `v1.mjs` **38 / 38**, Vitest **111**.

Image Docker construite et lancée avec un volume : toutes les pages répondent, la connexion à
`/admin` fonctionne, les statistiques survivent à un redémarrage, et l'image ne contient ni
`.env`, ni base de données, ni captures.

---

## Comptes par nom d'utilisateur et code à 4 chiffres (2026-12-08)

`node outils/qa/parcours.mjs` : **146 / 146** (les vérifications des comptes sont refaites pour
le nom d'utilisateur et le code) ; `node outils/qa/v1.mjs` : **38 / 38**. Vérifié : aucun champ
e-mail ; le code n'accepte que des chiffres et s'arrête à 4 ; un code de 3 chiffres est refusé ;
création puis connexion automatique ; un nom déjà pris, même en minuscules, est refusé ; mauvais
code refusé ; reconnexion sur un autre appareil avec le village rouvert ; après 5 codes faux, le
compte est bloqué et même le bon code est refusé (401 ×4 puis 429 ×2).

---

## v1 (2026-12-08) — saisie des bâtiments, analyse de capture en pause

Outil : `outils/qa/v1.mjs`, build de production, configuration par défaut (sans `ANALYSE_IMAGE`,
avec une fausse clé Anthropic pour vérifier qu'elle ne rouvre rien).

```bash
npm run build
node outils/qa/v1.mjs
```

**38 / 38 vérifications réussies** (12 par largeur à 375, 768, 1280 px + 2 sur les API) :
accueil sans capture, IA ni démonstration ; aucun champ d'envoi d'image ; plus d'onglets de
voie ; description et JSON-LD sans capture ; HDV 14 → saisie → résultats (temps affiché) ;
aucun défilement horizontal ; aucune erreur console ; `/api/analyse` et `/api/contribution` en
404. Corrigé : à 375 px, la page de résultats débordait de 2 px quand il restait du travail
(grilles `.travail` et `.res-grid` en `minmax(0, 1fr)`, tableau « HDV par HDV » dans une zone
défilante accessible au clavier). La QA complète (`parcours.mjs`, analyse réactivée) reste à
141 / 141.

---

**Date : 2026-12-07** · Commit : « feat: détecteur de villages propre au site et don de captures vérifiées »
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

## Détecteur propre au site et don de captures (375 et 1280 px)

`QA_MODELE_DIR=<paquet> node outils/qa/detecteur.mjs` : build de production en
`VISION_PROVIDER=detecteur`, avec un paquet de modèles **factice** (deux réseaux ONNX à sorties
constantes : HDV, canon en double, mortier), avec `ARCHIVER_ANALYSES=1`. On vérifie le câblage,
pas la précision. **42 / 42 vérifications réussies.**

| Vérification | 375 | 1280 |
|---|---|---|
| Analyse faite par le détecteur (pas la démonstration) | OK | OK |
| HDV 15 lu sur sa propre détection | OK | OK |
| Analyse brute archivée automatiquement (image + sortie) | OK | OK |
| « Ajuste-le » ouvre le calque ; cadre retracé à la souris, validé, retenu | OK | OK |
| Le cadre ajusté est bien celui envoyé pour l'entraînement | OK | OK |
| La capture vérifiée est reliée à son analyse brute archivée | OK | OK |
| Carte « Apprends au site à lire les villages » affichée | OK | OK |
| Envoi impossible tant qu'aucun bâtiment n'est vérifié | OK | OK |
| Après vérification : « capture complète » | OK | OK |
| Bouton désactivé et rien n'est envoyé sans la case d'accord | OK | OK |
| Pas de défilement horizontal | OK | OK |
| Envoi confirmé, capture + annotations écrites sur le serveur | OK | OK |
| Code de suppression affiché ; envoi retrouvé après rechargement | OK | OK |
| « Retirer ma contribution » supprime les fichiers du serveur | OK | OK |
| Aucune erreur dans la console | OK | OK |

Hors navigateur (curl sur le build) : accord manquant → 400, autre origine → 403, image qui ne
correspond pas à l'analyse → 400, faux fichier image → 415, mauvais code de suppression → 404.
Export (`scripts/exporter-dataset.ts`) et mesure (`npm run eval`) essayés sur une capture de test :
appariement des cadres, type et niveau mesurés séparément, niveau illisible laissé au joueur.

## Défauts trouvés pendant la QA (corrigés)
- Cadres : sur mobile, la barre d'onglets collante cachait le haut de la capture pendant
  l'ajustement → marge de défilement au-dessus de la capture.
- Détecteur : la lecture dynamique des dossiers du modèle et des contributions faisait embarquer
  tout le projet dans le build serveur (avertissement Turbopack) → chemins exclus du traçage.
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
