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
> F6). L'analyse de capture (F1, F2, F3, F10) est **en pause** : la première vraie analyse ne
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

### F6 — Paramètres du joueur
- Modifier ouvriers, Pass Or, boosts ; corriger les niveaux ; ajouter des bâtiments ; compléter
  les informations invisibles ; recalcul instantané (côté client) ; sauvegarde locale
  (`localStorage`) et export JSON.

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

### F8 — Comptes (décision du 2026-12-07)
- **Décision du 2026-12-08** : création de compte avec **un nom d'utilisateur et un code à
  4 chiffres**, sans e-mail ni autre donnée personnelle. Le nom est unique, sans tenir compte
  des majuscules (« Guigui » = « guigui ») : un nom déjà pris est refusé. 3 à 20 caractères :
  lettres (accents compris), chiffres, tiret, point, tiret bas. Le joueur est invité à noter son
  code et à ne pas réutiliser celui de sa carte bancaire ou de son téléphone.
- Une fois connecté, le village (HDV, niveaux, réglages) est **enregistré automatiquement** sur
  le compte et **se rouvre tout seul** à la visite suivante, sur n'importe quel appareil : plus
  besoin de ressaisir son HDV. L'HDV du compte est mis en avant pour une nouvelle saisie et
  pré-rempli pour une nouvelle analyse.
- La capture n'est jamais conservée, même avec un compte.
- Sécurité : code haché (scrypt, sel aléatoire), cookie de session httpOnly SameSite=Lax
  (Secure en HTTPS) valable 30 jours, jetons stockés sous forme d'empreinte, contrôle d'origine
  sur les écritures, message d'erreur identique que le nom existe ou non. Un code à 4 chiffres
  n'ayant que 10 000 valeurs : **blocage du compte après 5 codes faux d'affilée** (15 min, puis
  le double à chaque nouvel échec, jusqu'à 24 h ; enregistré en base), et 30 essais de connexion
  au plus par adresse IP et par quart d'heure.
- Le joueur peut se déconnecter et **supprimer son compte** (village compris) à tout moment.
- Code oublié : pas de récupération possible (aucun e-mail) ; le joueur crée un nouveau compte.

### F9 — Import par tag joueur, laboratoire et familiers (décision du 2026-12-07)
- Le joueur peut saisir son **tag joueur** (ex. #2PP8Y0LQ). Le site lit son profil public dans
  l'**API officielle Clash of Clans** (côté serveur, `COC_API_TOKEN`) : niveau de l'HDV, héros,
  troupes, sorts, engins de siège, brigades et familiers du village principal.
- Depuis la voie gratuite, un tag suffit pour ouvrir la saisie directement au bon HDV, avec héros,
  laboratoire et familiers déjà remplis (marqués « profil ») : il ne reste que les bâtiments, que
  l'API officielle ne fournit pas. Le tag est gardé avec le village pour « Actualiser » plus tard.
- Le laboratoire et la maison des familiers entrent dans le calcul (une recherche à la fois
  chacun, en parallèle des ouvriers). Quand l'un d'eux fixe la date de fin, le résultat le dit :
  des ouvriers en plus ne changent alors rien.
- Jamais de niveau deviné : une unité absente du profil alors que son groupe y figure est « pas
  encore débloquée » ; si tout un groupe manque, ses niveaux restent à saisir. Sans jeton côté
  serveur, l'import par tag n'est pas proposé et la saisie à la main fonctionne seule.
- Limites affichées : amélioration en cours invisible dans l'API, niveau du laboratoire non
  attendu, assistant du labo, potions et livres de recherche non comptés.

### F9 bis — Import de l'export des données du village (décision du 2026-12-15)
- Le jeu propose, dans Réglages → Plus de réglages, de copier un **export des données du village**
  (texte JSON). Le joueur le colle sur le site : HDV, **bâtiments**, pièges, gardiens, héros,
  troupes, sorts, engins, brigades et familiers sont remplis d'un coup. C'est la voie proposée en
  premier ; le tag joueur et la saisie à la main restent disponibles.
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
  HDV choisis, résultats consultés, imports par tag, exports, comptes créés. Do Not Track et GPC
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
