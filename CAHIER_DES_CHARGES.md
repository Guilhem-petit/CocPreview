# Cahier des charges — Clash Progress

> Version vivante du cahier des charges. Source d'origine : `docs/cahier-initial-clash-progress.txt`.
> Méthode de travail (agents, outillage, rapports) : héritée de `PROMPT.md` (Projet HG).
> Dernière mise à jour : 2026-12-08.

## 1. Contexte

Les joueurs de Clash of Clans veulent savoir combien de temps il leur reste avant d'avoir
« maxé » leur Hôtel de Ville (HDV). Les calculateurs existants obligent à saisir chaque bâtiment
à la main. Clash Progress part d'**une seule capture d'écran** du village et ne demande au joueur
de vérifier que ce qui est incertain.

## 2. Cible

- Joueurs du village principal, de l'HDV intermédiaire à l'HDV maximal, sur mobile surtout.
- Joueurs francophones (site en français, tutoiement).

## 3. Objectifs

1. Une estimation du temps restant **réaliste** (simulation des ouvriers, pas une somme).
2. Une vérification **rapide** : le joueur corrige d'abord ce qui est le moins sûr et le plus coûteux.
3. Une **transparence totale** : hypothèses, données manquantes, limites et calibration affichées.
4. Une architecture où le **modèle IA est remplaçable** sans refaire le site.

## 4. Parcours utilisateur et fonctionnalités

> **Décision du 2026-12-08 — v1 sans analyse de capture.** La v1 repose uniquement sur la
> saisie des bâtiments (F7), avec l'import par tag (F9), les comptes (F8) et les résultats (F4 à
> F6). *(Le 2026-12-15, F8 et F9 sont remplacés par l'export du jeu (F9 bis) et les villages gardés
> sur l'appareil (F12).)* L'analyse de capture (F1, F2, F3, F10) est **en pause** : la première vraie analyse ne
> relevait qu'une petite partie du village et aucun niveau. Son code reste en place et testé ;
> elle n'est proposée que si le serveur l'active (`ANALYSE_IMAGE=1`). Tant qu'elle est en pause,
> le site ne mentionne ni capture, ni IA, et les routes `/api/analyse` et `/api/contribution`
> sont fermées.

### F1 — Importer une capture (accueil)
- Import depuis l'appareil, glisser-déposer, prise de photo sur mobile (`capture`).
- Tag de joueur facultatif : récupère via l'API officielle les informations publiques utiles
  (HDV, héros, troupes, sorts, familiers) si une clé serveur est configurée.
- Conseils de capture : village principal, dézoomé, sans menu, image nette.
- Bouton principal très visible : **« ANALYSER MON VILLAGE »**.

**Critères d'acceptation**
- Les trois modes d'import fonctionnent sur mobile et ordinateur ; formats JPEG, PNG, WebP ; ≤ 10 Mo.
- Un contrôle qualité local (résolution, netteté par variance du laplacien) avertit avant l'envoi
  si la capture est trop petite ou floue, sans bloquer le joueur.
- Sans clé d'API d'IA, le site propose le mode démonstration et la saisie manuelle.

### F2 — Analyse par IA
- Détection de chaque bâtiment visible : type, boîte englobante, niveau estimé, **confiance de
  reconnaissance** et **confiance du niveau** (distinctes), deux niveaux alternatifs probables.
- Détection de l'HDV ; si son niveau n'est pas fiable, le joueur doit le confirmer.
- Cohérence HDV : un niveau supérieur au maximum de l'HDV ou un nombre d'exemplaires supérieur
  au maximum est rétrogradé en « À vérifier ».
- Aucun niveau inventé : bâtiment masqué, flou, trop petit → niveau inconnu (« À vérifier » /
  « Non reconnu »).
- Signalement des limites : bâtiments attendus pour cet HDV mais non détectés listés comme
  « absents de la capture ».

**Critères d'acceptation**
- La sortie de tout fournisseur respecte le schéma `AnalysisResult` (validé côté serveur).
- Les scores affichés passent par la calibration ; sans calibration mesurée, l'interface affiche
  « scores non calibrés ».

### F3 — Vérification guidée par fiabilité (fonctionnalité clé)
- Seuils initiaux (réglables dans `lib/verification/thresholds.ts`) :
  **vert** 90–100 % (prévalidé, modifiable) · **orange** 65–89 % (conseillé) ·
  **rouge** 0–64 % (prioritaire) · **gris** inconnu (intervention nécessaire).
- Ordre : gris et rouges d'abord, puis tri par **priorité = probabilité d'erreur × impact en temps**
  (écart de temps restant entre le niveau estimé et les alternatives).
- Pour chaque élément : recadrage de la capture, type, niveau estimé, confiance du niveau,
  deux alternatives, liste de sélection, boutons « Confirmer » et « Modifier ».
- Clic direct sur un bâtiment dans l'image pour ouvrir sa fiche.
- Ajout manuel d'un bâtiment non reconnu ou absent de la capture.

**Critères d'acceptation**
- Un bâtiment à 50 % représentant 20 jours d'amélioration passe avant un bâtiment à 40 %
  représentant 1 heure.
- Les éléments verts sont prévalidés mais modifiables ; le compteur « reste à vérifier » est visible.

### F4 — Calcul du temps restant
- Entrées : niveaux actuels, maximums de l'HDV, améliorations restantes, durées, prérequis
  (chaînes de niveaux), ouvriers (2 à 6), Pass Or, boosts déclarés (potions d'ouvrier, livres
  de construction), catégories choisies (bâtiments ; héros ; laboratoire ; familiers ; murs).
- Simulation : ordonnancement par liste (priorité au chemin restant le plus long) sur N ouvriers ;
  laboratoire et maison des familiers simulés comme files séparées ; murs signalés comme limités
  par les ressources (temps de construction nul).
- Les durées, bonus et règles viennent de `data/game/` (versionné, sourcé, daté).
- Le résultat précise le **périmètre** (bâtiments seuls ou village complet) et marque toute
  **estimation partielle**.

**Critères d'acceptation (tests automatiques)**
- Tout au maximum ⇒ 0. Plus d'ouvriers ⇒ temps ≤. Pass Or ⇒ temps ≤.
- Le résultat ≥ max(plus longue chaîne, travail total ÷ ouvriers) (borne basse) et reste proche.
- Un bâtiment de niveau inconnu non vérifié rend l'estimation « partielle ».

### F5 — Résultats
- Temps restant estimé, date prévisionnelle, HDV, ouvriers, Pass Or, nombre d'améliorations
  restantes, progression globale et par catégorie, améliorations les plus longues,
  comparaison avec / sans Pass Or, simulation à 2, 5 et 6 ouvriers.
- **Deux temps** (décision du 2026-12-07) : le temps pour maxer l'HDV actuel, puis le temps pour
  tout maxer jusqu'au dernier HDV de la base (HDV 19 aujourd'hui), avec le détail HDV par HDV
  (amélioration de l'HDV, tout maxer, cumul) et ses hypothèses.
- **Détail par catégorie** (décision du 2026-12-15) : le total reste le résultat principal ; en
  dessous, une tuile par grande catégorie (Bâtiments, Héros, Laboratoire, Familiers) donne le temps
  de cette catégorie calculée seule, sa progression et ses améliorations restantes. Un clic ouvre le
  détail élément par élément (niveau actuel → maximum, niveaux à faire, temps de travail) et, pour
  les bâtiments, la progression par type. Ces temps ne s'additionnent pas (ouvriers partagés entre
  bâtiments et héros, laboratoire et familiers en parallèle) : c'est écrit à côté. Une catégorie
  sans aucun niveau renseigné affiche « À compléter », jamais 0 ni 100 %.
- Quand un ouvrier de plus ne raccourcit pas le temps (un bâtiment dont les niveaux s'enchaînent
  dépasse le reste du travail), le résultat le dit en nommant ce bâtiment.
- Hypothèses, données manquantes et limites affichées à côté du résultat.
- Toujours formulé comme une **estimation**, jamais comme une date garantie.

### F5 bis — Vues par catégorie dans le bloc des résultats (décision du 2026-12-15)
- En haut du bloc violet, des boutons **Tout · Bâtiments · Héros · Laboratoire · Familiers** :
  « Tout » garde le résultat de référence (temps pour maxer l'HDV, puis jusqu'au dernier HDV).
  Chaque catégorie affiche son temps seule, sa date, sa progression et, en défilant, ses
  **améliorations les plus longues** (niveau actuel → max, niveaux et travail restants).
- « Familiers » n'apparaît qu'une fois leur maison débloquée (HDV 14), « Laboratoire » dès qu'il
  existe à cet HDV. Remplace les tuiles « Le détail par catégorie ».
- **Remparts** (décision du 2026-12-15) : une vue de plus, avec le **prix en or / élixir** pour
  monter tous les remparts au niveau maximum de l'HDV, le nombre déjà au max, et le détail par
  niveau actuel. Les nombres viennent de l'export du jeu (sans export : invitation à « Mettre à
  jour ») ; les prix de `data/game/` (niveaux 2 à 4 en or, ensuite or ou élixir au choix). Les
  remparts pas encore achetés et les réductions d'événement ne sont pas comptés. Avec le **Pass
  Or**, chaque prix baisse de 20 % (réduction de coût des ouvriers, `bonuses.json`), et le prix
  sans Pass Or reste affiché pour comparer. Un prix non
  vérifié est signalé. Les remparts n'ont pas de durée : le temps estimé ne change pas.

### F6 — Paramètres du joueur
- Modifier ouvriers, Pass Or, boosts ; corriger les niveaux ; ajouter des bâtiments ; compléter
  les informations invisibles ; recalcul instantané (côté client) ; sauvegarde locale
  (`localStorage`) et export JSON.
- **Réglages simplifiés (2026-12-15)** : la carte « Tes réglages » ne garde que le **Pass Or** et
  **« Ton rythme de jeu »**. Le nombre d'ouvriers est lu dans l'export du jeu (cabanes d'ouvrier,
  plus B.O.B, 6 au plus) ; le sélecteur d'ouvriers ne reste que si ce nombre est inconnu (saisie
  à la main, démonstration). Potions d'ouvrier, livres et cases « À inclure » sont retirés : le
  détail par catégorie se consulte dans les vues du bloc des résultats ; bâtiments et héros sont
  toujours comptés, le laboratoire et les familiers se cochent dans « Mes niveaux ».

### F7 — Version gratuite : saisie à la main (décision du 2026-12-07)
- **v1 (2026-12-08) : seule voie proposée**, directement sous l'accroche ; la description qui
  suit vaut quand l'analyse de capture est réactivée.
- Deux voies proposées dès l'accueil : **Capture + IA** (rapide, l'analyse a un coût) et
  **À la main** (gratuite, sans IA). Sans IA configurée, la voie gratuite est proposée d'abord.
- Le joueur touche son HDV : le site affiche aussitôt **les bâtiments de cet HDV**, avec le bon
  nombre d'exemplaires et le niveau maximum de chacun, groupés par catégorie (murs exclus :
  sans durée).
- Un sélecteur de niveau par exemplaire (« ? » par défaut, « Non construit », 1 à max), un
  réglage « même niveau pour tous » par bâtiment, et « Mettre les cases vides au max ».
- Fusions (Tour multi-archères, Canon à ricochet…) : le joueur indique combien sont déjà
  construites ; les bâtiments sources absorbés disparaissent de la liste et les fusions
  restantes sont comptées.
- Changer d'HDV met la liste à jour en gardant les niveaux déjà saisis.
- Une case laissée sur « ? » n'est jamais devinée : l'estimation est signalée comme partielle.
- Mêmes résultats, réglages, sauvegarde et export que la voie IA.
- Plus tard (non décidé) : une éventuelle offre payante pour la voie IA afin d'en couvrir le coût.

### F8 — Comptes : retirés (décision du 2026-12-15)
- Les comptes (nom + code à 4 chiffres, décision du 2026-12-08) sont **supprimés**, avec les
  villages qu'ils contenaient sur le serveur. Ils sont remplacés par les villages gardés sur
  l'appareil (F12) : plus d'inscription, plus de code à retenir. Les anciennes tables sont
  effacées au démarrage du serveur ; l'adresse `/compte` renvoie à l'accueil.

### F9 — Import par tag joueur : retiré (décision du 2026-12-15)
- L'import par tag (API officielle, profil sans bâtiments) est **supprimé** : l'export du jeu
  (F9 bis) donne tout, bâtiments compris, sans clé d'API ni relais. Les variables
  `COC_API_TOKEN` et `COC_API_BASE` ne servent plus. Le laboratoire et la maison des familiers
  restent comptés dans le calcul (F4).

### F9 bis — Import de l'export des données du village (décision du 2026-12-15)
- Le jeu propose, dans Réglages → Plus de réglages, de copier un **export des données du village**
  (texte JSON). Le joueur le colle sur le site : HDV, **bâtiments**, pièges, gardiens, héros,
  troupes, sorts, engins, brigades et familiers sont remplis d'un coup. C'est la voie proposée en
  premier ; la saisie à la main reste disponible.
- Lecture **dans le navigateur uniquement** : le texte n'est jamais envoyé au serveur.
- Correspondance par l'identifiant du jeu (`gameId` de `data/game/`, issu des fichiers du jeu,
  recoupé à 100 % sur 131 éléments avec le projet libre chiefpansancolt/clash-of-clans-data).
  Un identifiant inconnu (décoration, nouveauté) est ignoré, jamais rapproché au hasard.
- Une **amélioration déjà lancée** (`timer`) est comptée avec son temps restant, et signalée
  « en cours » dans « Mes niveaux » ; la modifier à la main efface ce temps restant.
- Un exemplaire attendu mais absent de l'export n'est pas encore construit (niveau 0) ; un élément
  présent sans niveau lisible reste à saisir ; une section absente (ex. pas de sorts) laisse ses
  niveaux à saisir. Les exemplaires en trop par rapport à l'HDV sont ignorés et annoncés.
- S'il ne reste rien à saisir, le joueur arrive directement sur ses résultats.
- Le format n'est pas documenté par Supercell : s'il change, l'import échoue proprement avec une
  explication, et la saisie à la main reste possible.

### F12 — Mes villages sur l'appareil et « Mettre à jour » (décision du 2026-12-15)
- **Pas de compte** : le village est gardé dans le navigateur du joueur (stockage local) et
  **se rouvre tout seul** à chaque visite sur le même appareil, jusqu'à ce que le joueur efface
  les données du site. Il n'est ni envoyé ni synchronisé entre appareils.
- En haut à gauche, un **emblème de l'Hôtel de Ville** (dessin original, couleur et numéro de
  l'HDV), le tag du compte et la date de l'export.
- **Plusieurs comptes** (12 au plus) : « Mes villages » liste les villages gardés, permet de
  passer de l'un à l'autre, d'**importer un autre compte**, de saisir un village à la main ou de
  **retirer** le village affiché (après confirmation). Un village est identifié par son tag.
- **« Mettre à jour »** : le joueur recolle un nouvel export ; s'il s'agit du même tag, le
  village est actualisé en gardant ses réglages (ouvriers, Pass Or, rythme…). Un export d'un
  autre tag est ajouté comme nouveau village, et le site le dit. Mettre à jour un village saisi
  à la main le remplace par l'export.

### F13 — Onglet « Prochain HDV » : faut-il passer à l'HDV suivant ? (décision du 2026-12-15)
- Une **jauge** (0 à 100 %) mesure l'avancement dans l'HDV actuel, pondéré par le temps de
  travail : pour chaque élément, la part faite entre le max de l'HDV précédent et le max de
  l'HDV actuel. Poids (choix du porteur du projet, 2026-12-15, modifiables dans
  `lib/conseil-hdv.ts`) : **défenses principales 40 %** (Aigle artilleur, Tour de l'enfer, Arc-X,
  Catapulte erratique, Monolithe, Tour runique, Tour multi-équipée, Cracheur de feu, Tour
  multi-archères, Canon à ricochet, Tour de super sorciers, Tour vengeuse, Tour artificière, Tour
  à piques), **héros 35 %**, **laboratoire et familiers 15 %** (les familiers seulement une fois
  leur maison débloquée, à l'HDV 14 ; avant, le laboratoire seul), **autres défenses et pièges
  10 %**. Un groupe sans aucun niveau renseigné sort du calcul ; les autres se partagent la jauge.
- Verdict : « Prêt pour l'HDV suivant » (≥ 85 % et héros ≥ 75 %), « Presque prêt » (≥ 60 % et
  héros ≥ 50 %), sinon « Reste encore » ; à l'HDV maximum, pas de passage possible. Le texte
  explique pourquoi (« rusher » affaiblit le village face aux adversaires du niveau suivant).
- Sous la jauge, **« À améliorer en priorité »** : héros d'abord, puis défenses principales,
  laboratoire et familiers, puis le reste, du moins avancé au plus avancé (niveau actuel → cible, niveaux et temps de
  travail restants). La durée de l'amélioration de l'HDV suivant est rappelée.
- Les niveaux inconnus ne sont jamais devinés : ils sont exclus du calcul et le joueur est
  invité à les compléter. C'est un conseil, pas une règle du jeu.

### F10 — Détecteur de villages propre au site (décision du 2026-12-07)
- En plus de Claude, le site a **son propre détecteur** : un réseau repère chaque bâtiment et
  son type, un second lit son niveau sur le bâtiment découpé. Les deux scores restent distincts.
  Il tourne sur le serveur (ONNX), sans appel externe.
- Son résultat alimente la **même vérification guidée** : niveaux préremplis, fiabilité de
  chaque bâtiment, correction en un geste. Un niveau que le détecteur n'a pas appris, ou qu'il
  lit mal, reste « à renseigner » : jamais deviné.
- Mode **hybride** : le détecteur seul quand il est sûr de lui ; dès qu'un bâtiment est douteux,
  Claude relit la capture et complète (niveaux douteux, bâtiments manqués).
- **Don de captures vérifiées** : après la vérification, le joueur peut, en cochant une case
  d'accord puis en cliquant, donner sa capture et ses corrections pour entraîner le détecteur.
  Il reçoit un code et peut retirer sa contribution à tout moment. Rien n'est envoyé sans ce geste.
- **Amorçage par Claude** (serveur personnel, `ARCHIVER_ANALYSES=1`) : chaque analyse payante
  est archivée (image, sortie brute, coût) pour que le détecteur apprenne à la reproduire. Claude
  renvoie aussi la zone constructible du village ; dans la vérification, le joueur peut ajuster
  un cadre ou tracer celui d'un bâtiment oublié. Le coût estimé de chaque analyse est affiché.
- Le détecteur n'est activé qu'avec un modèle entraîné et ses scores restent affichés « non
  calibrés » tant que `npm run eval` ne les a pas mesurés (≥ 30 exemples par tranche).

### F11 — Site gratuit financé par la publicité, mise en ligne (décision du 2026-12-15)
- Le site est **100 % gratuit** et financé par **Google AdSense**. Deux emplacements seulement,
  signalés « Publicité » : sous l'outil sur l'accueil et sous les résultats. Jamais pendant la
  saisie, ni sur le tableau de bord. Sans configuration AdSense, aucun script Google n'est chargé.
- Le consentement RGPD aux publicités passe par le message de la plateforme certifiée de Google
  (AdSense « Confidentialité et messages »). Le site n'a pas d'autre bandeau.
- **Mesure d'audience faite par le site**, sans cookie et sans conserver d'adresse IP :
  visiteurs uniques par jour, pages vues, sources (`utm_source` ou site d'origine), appareils,
  HDV choisis, résultats consultés, imports de l'export du jeu. Do Not Track et GPC
  sont respectés, les robots ignorés, les données agrégées purgées après 13 mois.
- **Tableau de bord `/admin`** réservé au propriétaire (code `ADMIN_CODE`), non indexé : totaux
  sur 30 jours, jamais le détail d'un joueur.
- **Pages obligatoires** : Confidentialité et Mentions légales (éditeur, contact, hébergeur),
  liées en pied de page. SEO technique : `robots.txt`, `sitemap.xml`, liens canoniques.
- **Hébergement** : image Docker avec un volume persistant `/data` pour la base SQLite. Le nom de
  domaine ne contient aucune marque de Supercell. Procédure complète : `DEPLOIEMENT.md`.

### Direction artistique (décision du 2026-12-07)
- Le site adopte une DA **dans l'esprit de la boutique Clash of Clans** (parchemin, bois, panneaux
  violets, boutons dorés en relief, titres épais cernés), avec des éléments originaux uniquement :
  aucun logo, police, personnage ni image de Supercell. Détails : `DESIGN.md` (version 3).
- **Version 3** : accueil sur une vallée dessinée (îles flottantes, cascade, collines, sapins),
  reste du site sur une prairie, en-tête parchemin à lattes irrégulières, nouveau logo. Les
  troupes du jeu ne sont pas dessinées (propriété de Supercell) : décors et objets originaux.
- **Images des bâtiments (décision du porteur du projet, 2026-12-15)** : une image par élément,
  fournie par le porteur du projet, s'affiche à gauche de son nom dans toutes les listes
  (`public/elements/<id>.webp`, liste dans `lib/images-elements.ts`). La politique de contenu de
  fans de Supercell autorise en général l'usage des images du jeu par un site de fan gratuit qui
  se déclare non officiel ; le porteur du projet la vérifie lui-même. Sans image, le nom s'affiche
  seul. Les images sont décoratives (`alt` vide) : le nom reste toujours écrit à côté.
- **Emblème de l'HDV (2026-12-15)** : l'image réelle de l'Hôtel de Ville (HDV 3 à 19, fournie par
  le porteur du projet, fond retiré) remplace le dessin original, pour que les joueurs s'y
  retrouvent : en tête du village, dans « Mes villages » et dans le tableau « HDV par HDV ».

## 5. Contraintes techniques

- Next.js (App Router) + TypeScript ; CSS natif ; dépendances minimales et justifiées.
- `lib/engine/` pur et testé ; `/api/calcul` réutilise le même moteur côté serveur.
- `lib/vision/` : interface `VisionProvider` ; fournisseurs `claude` (vision Anthropic),
  `detecteur` (modèle propre au site, ONNX), `hybride` (détecteur + Claude) et `demo`.
  Choix par variable d'environnement `VISION_PROVIDER`, avec repli sur ce qui est disponible.
- Clés et secrets côté serveur uniquement (`ANTHROPIC_API_KEY`, `COC_API_TOKEN`, `ADMIN_CODE`),
  renseignés chez l'hébergeur, jamais dans le dépôt.
- Images : traitées en mémoire, jamais stockées côté serveur sans consentement ; avec l'accord
  explicite du joueur (don de capture vérifiée), stockées hors dépôt et supprimables par son code.
- Accessibilité WCAG AA ; mobile-first ; `prefers-reduced-motion` respecté.

## 6. Charte graphique

- Univers inspiré de Clash of Clans, sans asset officiel : **or** (accent), **marron**
  (surfaces chaudes), **vert** (progression), **gris foncé** (fond).
- Cartes arrondies, interface aérée, animations discrètes, barres de progression lisibles.
- Couleurs de fiabilité toujours doublées d'un libellé (« Sûr », « À vérifier », « Prioritaire », « Inconnu »).
- Boutons ≥ 44 px de haut sur mobile. Référence détaillée : `DESIGN.md`.

## 7. Règles de contenu

- Français, tutoiement, ton clair et direct.
- Mention : « Clash Progress est un site de fan non officiel, ni affilié à Supercell, ni
  approuvé par Supercell. » (politique de contenu de fans de Supercell).
- Aucune statistique de précision non mesurée ; aucun faux témoignage.

## 8. Fiabilité, tests et limites

- Jeu de captures annotées (`eval/`) : type et niveau de chaque bâtiment vérifiés.
- Mesures séparées : précision/rappel de détection, exactitude des niveaux.
- Calibration (par tranches de score) des deux scores sur ces mesures ; table versionnée.
- Tests unitaires du moteur et de la priorisation ; tests Playwright du parcours (375/768/1280 px).

## 9. Outils de développement

Voir `AGENTS.md` (skills, agents, grille S/M/L, status line, tableau de bord, hook pre-commit).

## 10. Planning par phases

| Phase | Contenu | Statut |
|---|---|---|
| 0 | Outillage : agents, skills, status line, grille d'effort, tableau de bord, rapports, hook | en cours |
| 1 | Socle Next.js, base de données du jeu, moteur de simulation + tests | à faire |
| 2 | Analyse IA (interface, Claude vision, démo, calibration, contrôle qualité) + API | à faire |
| 3 | Interface : accueil, vérification guidée, résultats, paramètres, sauvegarde | à faire |
| 4 | QA Playwright, audit accessibilité, SEO / AI SEO | à faire |
| 5 | Jeu de captures annotées, mesure, calibration réelle, ajustement des seuils | à faire (nécessite des captures) |
