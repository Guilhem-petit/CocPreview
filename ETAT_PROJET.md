# État du projet — Clash Progress

**Dernière mise à jour : 2026-12-15**
**Dernier commit : feat: images des troupes et des familiers** — 32 troupes et 12 familiers
(dossiers `Troupes/` et `Animalerie/`, déjà détourés) convertis par
`scripts/convertir-familiers-troupes.py` (cadrage, carré 96 px ; poussière isolée retirée sur
L.A.S.S.I.). 106 éléments ont une image. Quand l'image manque (sorts, engins, brigades, Autel des
gardiens), une place vide de même taille garde les noms alignés. Avant :
**fix: plus de blanc entre les fils de la bombe aérienne** — le détourage retire
aussi les poches de blanc pur enfermées dans l'image (entre les fils de la bombe aérienne, entre
les jambes du Bûcheur), assez grandes pour ne pas être un reflet ; les autres images sont
inchangées (comparées pixel à pixel). Avant : **feat: images des bâtiments restants** — 26 nouvelles images fournies par le
porteur du projet (`Batiment_restant/`), détourées par `scripts/detourer-elements.py` (fond blanc,
gris, noir ou faux damier retiré, petits morceaux détachés supprimés) : tours fusionnées et
défenses des HDV 15 à 19, gardiens (Artilleuse, Destructeur, Bûcheur), les 7 pièges, Cabane de
B.O.B, Hall des héros, Forgeron, Cabane des assistants, Animalerie, Caserne des brigades.
62 éléments ont maintenant une image ; il manque l'Autel des gardiens, puis troupes, sorts et
familiers. Avant : **style: plus de numéro sur l'image de l'HDV en tête du village** — l'image
suffit à reconnaître le niveau (le titre « Ton village · HDV N » reste) ; l'image garde son nom
« Hôtel de Ville N » pour les lecteurs d'écran (`decoratif` séparé de `numero`). Avant :
**feat: vraies images de l'Hôtel de Ville** — les images des HDV 3 à 19 fournies
par le porteur du projet (`Hdv coc/`) sont détourées (fond clair retiré) par
`scripts/detourer-hdv.py` dans `public/hdv/thN.webp` et remplacent le dessin de l'emblème : en
tête du village (avec le numéro en médaillon), dans le menu « Mes villages » et dans chaque ligne
du tableau « HDV par HDV ». HDV 1 et 2 : pas d'image fournie, le dessin reste. Note du tableau
corrigée (plus de potions ni de livres). QA 177/177, 38/38, 88/88. Avant :
**feat: images des bâtiments et des héros à côté de leur nom** — 36 images
fournies par le porteur du projet (dossier `Batiments clash of clans/`) converties par
`scripts/convertir-images-elements.py` (recadrage, carré 96 px, WebP, 184 Ko en tout) dans
`public/elements/` : défenses principales, ressources, bâtiments d'armée, cabane d'ouvrier,
laboratoire, château de clan, rempart, Giga Bombe et les 6 héros. Une image par élément, quel que
soit son niveau. Sur téléphone, image 30 px et tableau resserré pour laisser la place au nom.
Restent à fournir : troupes, sorts, familiers, tours fusionnées, pièges, autres bâtiments.
131 tests ; QA 177/177 (image du canon vérifiée), 38/38, 88/88. Avant :
**feat: réglages réduits au Pass Or et au rythme, emplacement des images des
bâtiments** — la carte « Tes réglages » ne garde que le Pass Or et « Ton rythme de jeu » ; le
nombre d'ouvriers est lu dans l'export (cabanes + B.O.B, `ouvriers` dans la session) et le
sélecteur ne reste qu'en saisie à la main ; potions, livres et « À inclure » retirés (bâtiments et
héros toujours comptés). Emplacement prêt pour une image à gauche de chaque nom (vues par
catégorie, plus longues améliorations, priorités du prochain HDV, « Mes niveaux ») :
`components/IconeElement.tsx`, `lib/images-elements.ts`, `public/elements/`. Aucune image encore :
le porteur du projet les envoie une à une. 131 tests ; QA 175/175, 38/38, 88/88. Avant :
**style: en-tête du village centré avec un grand HDV, sans bandeau brun** —
le bandeau brun sous l'en-tête (« Le temps qu'il te reste… · estimation, pas garantie ») est
retiré de toutes les pages ; l'en-tête du village suit le rendu B choisi parmi quatre maquettes :
grand emblème de l'HDV centré, titre, tag et date centrés, boutons en dessous. QA 175/175,
38/38, 88/88. Avant : **revert: retour au nom Clash Progress** — le passage à TimeToMax est annulé
pour le moment (pas de nouveau domaine) : nom, titres, pages et documents redeviennent « Clash
Progress » sur `www.clash-progress.fr`. L'étude du changement de nom reste possible plus tard
(un site américain utilise aussi « Clash Progress »). Avant : **fix: le Pass Or réduit aussi le prix des remparts** — avec le Pass Or coché,
l'onglet Remparts applique −20 % à chaque prix (`builderCostReduction`) et rappelle le prix sans
Pass Or. 128 tests ; QA parcours 175/175. Avant : **feat: onglet Remparts avec le prix en or / élixir** — l'export du jeu
donne le nombre de remparts par niveau (gardé dans la session, `remparts`) ; nouvelle vue
« Remparts » dans le bloc des résultats (`lib/remparts.ts`, `components/VueRemparts.tsx`) : prix
total pour les maxer à l'HDV, part payable en or seulement, remparts au max, détail par niveau,
prix non vérifiés signalés (niveau 20). Villages importés avant : « Mettre à jour » pour les voir.
127 tests (6 sur les remparts) ; QA parcours 173/173. Avant : **feat: vues par catégorie dans le bloc des résultats** — boutons Tout,
Bâtiments, Héros, Laboratoire et Familiers (familiers seulement dès l'HDV 14) en haut du bloc
violet ; chaque vue montre son temps, sa date, sa progression et ses améliorations les plus
longues. Remplace les tuiles « Le détail par catégorie » (`components/VueCategorie.tsx`). Avant :
**fix: ajuste les poids de la jauge du prochain HDV** — défenses principales
40 %, héros 35 %, laboratoire et familiers 15 %, autres défenses et pièges 10 %. Avant :
**fix: nouveaux poids de la jauge du prochain HDV** — défenses principales
35 %, héros 30 %, laboratoire et familiers 25 % (familiers dès l'HDV 14, sinon labo seul), autres
défenses et pièges 10 %. Les troupes, sorts, engins et familiers entrent dans la jauge et dans
« À améliorer en priorité » (après les défenses principales). 121 tests. Avant :
**feat: villages gardés sur l'appareil, « Mettre à jour » et conseil pour le
prochain HDV** — plus de comptes ni d'import par tag (code, routes et tests supprimés ; les
anciennes tables `utilisateurs`, `sessions` et `villages` sont effacées au démarrage ; `/compte`
renvoie à l'accueil). Le village est gardé dans le navigateur (`lib/villages.ts`, 12 au plus,
un par tag) et se rouvre seul à chaque visite. En tête : emblème original de l'HDV, tag, date de
l'export. Bouton « Mettre à jour » (recoller l'export : même tag → actualisé avec ses réglages) et
menu « Mes villages » (changer de compte, importer un autre compte, saisir à la main, retirer).
Nouvel onglet « Prochain HDV » (`lib/conseil-hdv.ts`, `components/ConseilHdv.tsx`) : jauge
héros 50 %, défenses principales 35 %, reste 15 %, verdict et liste « À améliorer en priorité ».
CAHIER : F8 et F9 retirés, F12 et F13 ajoutés. 117 tests ; QA parcours 159/159, v1 38/38, mise en
ligne 88/88. **À faire côté Railway** : supprimer `COC_API_TOKEN` et `COC_API_BASE` (inutiles).
Avant : **feat: import de l'export des données du village** — le joueur colle le texte
copié dans Réglages → Plus de réglages du jeu : HDV, bâtiments, pièges, gardiens, héros, labo et
familiers remplis d'un coup, lus dans le navigateur (rien n'est envoyé). Améliorations en cours
comptées avec leur temps restant (moteur : `remainingSeconds`). Voie proposée en premier sur
l'accueil, et repliable dans « Mes niveaux ». Statistique « Imports de l'export du jeu » dans
`/admin`. 120 tests ; QA parcours 164/164 (dont 18 sur l'export), v1 38/38, mise en ligne 88/88.
**À confirmer avec un vrai export** : le format n'est pas documenté par Supercell (recoupé avec un
projet libre). Avant : **feat: nomme les éléments qui rendent l'estimation partielle** — l'encadré
« Ce que cette estimation ne couvre pas » (et le détail par catégorie) liste désormais les
éléments concernés tels qu'ils apparaissent dans « Mes niveaux » (« Concernés : Canon n° 3,
Mortier n° 2 ») : niveaux inconnus, exemplaires absents, troupes ou familiers sans niveau,
niveaux au-dessus du max. 115 tests ; QA 38/38, 146/146, 88/88. Avant :
**feat: détail des résultats par catégorie** — sous le total (inchangé), quatre
tuiles Bâtiments, Héros, Laboratoire et Familiers, chacune calculée seule avec les réglages du
joueur ; un clic ouvre la liste précise de ce qui reste (niveau actuel → max, niveaux à faire,
temps de travail, « Voir les N autres ») et, pour les bâtiments, la progression par type. Remplace
l'ancienne carte « Progression par catégorie ». Le temps du laboratoire en surbrillance dans la
carte violette passe du doré au violet foncé (contraste insuffisant). 114 tests ; QA 38/38,
146/146, 88/88. Avant : **fix: barre de progression compacte pendant la saisie** — pendant la saisie
des niveaux, seul un bandeau fin (compteur de niveaux, pourcentage, bouton « Voir les résultats »)
reste collé sous les onglets ; le panneau complet (HDV, import par tag, « Mettre les cases vides au
max ») défile avec la page au lieu d'occuper l'écran. Bandeau de 58 px sur téléphone, 62 px au-delà,
sans débordement (375/768/1280 px). L'import par tag passe par le relais RoyaleAPI
(`COC_API_BASE`) et fonctionne en production. QA 38/38, 146/146, 88/88 ; 111 tests. Avant :
**fix: script AdSense dans le <head> du HTML serveur** — le robot de
validation d'AdSense le trouve désormais sans exécuter de JavaScript (QA mise en ligne 88/88,
v1 38/38). Compte AdSense créé, examen du site en cours. Avant :
**docs: domaine clash-progress.fr en service** — le site répond sur
**https://www.clash-progress.fr** (domaine acheté chez IONOS, CNAME `www` vers Railway,
`clash-progress.fr` redirigé vers le `www` par IONOS). Prochaine étape : AdSense. Avant :
**docs: pièges de la première mise en ligne sur Railway** — **le site est en
ligne** sur Railway (adresse provisoire en `.up.railway.app`), avec volume `/data`, comptes
fonctionnels et tableau de bord `/admin` ouvert par le porteur du projet. Restent : nom de
domaine, AdSense, Search Console. Avant : **fix: retire l'instruction VOLUME du Dockerfile** — le
volume `/data` se déclare chez l'hébergeur. Commit précédent :
**feat: publicités, mesure d'audience et préparation de la mise en ligne** —
le site devient 100 % gratuit, financé par la publicité (Google AdSense, activée par variables
d'environnement). Le propriétaire suit la fréquentation sur `/admin` (mesure faite par le site,
sans cookie ni adresse IP). Pages Confidentialité et Mentions légales, `robots.txt`,
`sitemap.xml`, `ads.txt`, liens canoniques ; image Docker prête à héberger avec un volume
`/data`, et guide pas à pas dans `DEPLOIEMENT.md`. QA mise en ligne 88/88, QA complète 146/146,
QA v1 38/38, 111 tests. Commit précédent : comptes par nom d'utilisateur et code à 4 chiffres.

Avancement global de la v1 : 95 %
`[███████████████████░]` 95 % (code prêt à mettre en ligne ; restent l'hébergeur, le nom de
domaine et le compte AdSense, qui dépendent du porteur du projet)

## ✅ Fonctionnalités terminées
- **Mes villages sur l'appareil (F12)** — `lib/villages.ts` (stockage local, clé
  `clash-progress:villages:v1`, 12 villages au plus, identifiés par le tag ; reprise unique des
  anciennes sauvegardes locales), `components/EmblemeHdv.tsx` (emblème SVG original), en-tête du
  village, bouton « Mettre à jour », menu « Mes villages ». Remplace les comptes et l'import par
  tag (supprimés : `lib/compte/`, `app/api/compte/`, `app/api/joueur/`, `CompteProvider`,
  `EspaceCompte`, `ImportTag`). Utilitaires serveur déplacés dans `lib/serveur/`.
- **Onglet « Prochain HDV » (F13)** — `lib/conseil-hdv.ts` (11 tests), `components/ConseilHdv.tsx` :
  jauge en demi-cercle, verdict, quatre barres (défenses principales, héros, labo et familiers, reste), liste
  « À améliorer en priorité », explication du calcul.
- **Publicités (Google AdSense)** — `lib/pubs.ts`, `components/Pub.tsx`. Sans `ADSENSE_CLIENT`,
  aucun script Google n'est chargé. Avec : script AdSense, balise `google-adsense-account`,
  `/ads.txt`, et deux emplacements signalés « Publicité » (sous l'outil sur l'accueil, sous les
  résultats ; jamais sur `/admin` ni pendant la saisie). Le consentement RGPD passe par le
  message « Confidentialité et messages » d'AdSense (plateforme certifiée par Google).
- **Mesure d'audience propre au site** (`lib/stats/mesure.ts`, `/api/stats`,
  `components/MesureAudience.tsx`) — sans cookie et sans adresse IP conservée (empreinte
  anonyme renouvelée chaque jour), respect de Do Not Track / GPC, robots écartés, données
  agrégées purgées après 13 mois. Mesure les pages vues, les sources (`utm_source`, site
  d'origine), les appareils, les HDV choisis, les résultats consultés, les imports par tag, les
  exports et les comptes créés.
- **Tableau de bord `/admin`** — protégé par `ADMIN_CODE` (16 caractères minimum, cookie
  httpOnly signé, 10 essais par quart d'heure), non indexé, sans publicité. Sur 30 jours :
  visiteurs par jour, sources, appareils, HDV choisis et enregistrés, pages, comptes créés.
  Totaux uniquement, jamais le détail d'un joueur.
- **Pages légales et SEO technique** — `/confidentialite`, `/mentions-legales` (éditeur, contact
  et hébergeur lus dans `EDITEUR`, `CONTACT`, `HEBERGEUR`), liens en pied de page ;
  `robots.txt` (exclut `/admin` et `/api/`), `sitemap.xml`, lien canonique propre à chaque page,
  vérification Search Console facultative (`GOOGLE_SITE_VERIFICATION`). La configuration est lue
  à chaque requête : une même image Docker sert pour toutes les configurations.
- **Image Docker** (`Dockerfile`, `.dockerignore`) — build autonome de Next.js, utilisateur sans
  droits d'administration, base SQLite sur le volume `/data`. Vérifié : l'image ne contient ni
  `.env`, ni base de données, ni captures ; les données survivent à un redémarrage. Guide de
  mise en ligne : `DEPLOIEMENT.md` (Railway conseillé, domaine, AdSense, Search Console, liens
  de campagne).
- **v1 : saisie des bâtiments uniquement** (`lib/options.ts`) — sans `ANALYSE_IMAGE=1`, aucune
  trace de l'analyse de capture : ni onglet « Capture + IA », ni envoi d'image, ni démonstration ;
  accroche, étapes, conseils (« Renseigner ton village plus vite »), FAQ (dont « À quoi sert mon
  tag joueur ? » quand l'API officielle est configurée), description et JSON-LD parlent de la
  saisie ; le pied de page ne mentionne plus l'envoi de captures. Une clé Anthropic présente ne
  rouvre rien. QA dédiée : `node outils/qa/v1.mjs` (38 vérifications à 375, 768 et 1280 px).
- **Cadrer le village** — à l'import, « Cadrer le village » (conseillé) : le joueur trace la zone
  du village sur l'aperçu ; elle est envoyée à `/api/analyse` (`zone`, normalisée, contrôlée) et
  Claude ne lit que les tuiles de cette zone, sans vue d'ensemble. Pendant la vérification, « La
  zone du village est mal placée ? Recadre-la » : la zone du joueur (`Session.villageZone`) prime
  sur celle de l'analyse, à l'affichage comme dans la capture envoyée au jeu de données.
- **Analyse Claude par tuiles** (`lib/vision/tuiles.ts`, `providers/claude.ts`) — 1) vue
  d'ensemble (village principal ?, HDV, zone constructible, défauts ; aucune détection) ; si ce
  n'est pas le village principal, on s'arrête là (un seul appel facturé) ; 2) la zone est
  découpée en `VISION_TUILES` × `VISION_TUILES` tuiles (défaut 2) qui se recouvrent de 25 %,
  chacune agrandie jusqu'à ×3 aux limites du modèle, analysées en parallèle (catalogue en cache) ;
  3) boîtes ramenées dans le repère de la capture ; doublons retirés (même type : la boîte
  entière l'emporte sur celle coupée par un bord ; types différents superposés : le plus sûr, avec
  le désaccord noté). Une tuile en échec n'annule pas l'analyse : le joueur est prévenu de la
  partie manquante. La capture est envoyée jusqu'à 4096 px de côté (au lieu des limites du
  modèle) pour que les tuiles disposent des vrais pixels. Coût : environ 5 appels au lieu d'un.
- **Rien de ce qu'une analyse a coûté n'est perdu** — `ARCHIVER_ANALYSES=1` (serveur
  personnel) : chaque analyse est archivée dans `.data/dataset/analyses/` (image, sortie brute du
  modèle, jetons, coût estimé). Claude renvoie aussi la **zone constructible du village** et des
  cadres serrés (consigne renforcée, réponse jusqu'à 32 000 jetons pour ne jamais tronquer un
  gros village). Le coût estimé s'affiche sous le titre (`lib/vision/tarifs.ts`) ; `VISION_EFFORT`
  permet de dépenser moins.
- **Cadres ajustables** (`components/CadreEdition.tsx`, `lib/cadre.ts`) — dans la vérification,
  « Le cadre est mal placé ? Ajuste-le » (déplacer, tirer un coin, ou retracer ; clavier : flèches,
  Maj + flèches, Entrée, Échap) et tracé immédiat du cadre d'un bâtiment oublié qu'on ajoute. Le
  cadre du joueur prime partout (affichage, capture envoyée).
- **Analyses brutes → exemples** : `exporter-dataset.ts --avec-analyses-brutes` ajoute les
  analyses archivées non vérifiées (lectures sûres seulement, jamais en validation) ; la version
  vérifiée d'une même capture l'emporte. `npm run eval -- --source archives` mesure Claude en
  comparant ses analyses archivées à tes corrections, sans le rappeler.
- **Détecteur de villages propre au site** (`lib/vision/detecteur/`, fournisseurs `detecteur` et
  `hybride`) — deux réseaux ONNX : un détecteur YOLO repère chaque bâtiment et son **type**
  (confiance de reconnaissance), un classifieur lit le **niveau** sur le bâtiment découpé
  (confiance du niveau), limité aux niveaux possibles de ce type à cet HDV. Niveau jamais deviné :
  type jamais appris ou lecteur qui « voit » un autre bâtiment → niveau à renseigner. L'HDV vient
  de sa propre détection. Le résultat passe par le même post-traitement que Claude, donc par la
  même vérification guidée (préremplissage, fiabilité, correction). Mode **hybride** : le
  détecteur seul quand il est sûr, Claude relit la capture dès qu'un bâtiment est douteux et la
  fusion garde le meilleur des deux. `VISION_PROVIDER=claude|detecteur|hybride|demo`, avec repli
  automatique ; le moteur `onnxruntime-node` est facultatif (installé seulement avec un modèle).
- **Don de captures vérifiées** (`components/Contribution.tsx`, `/api/contribution`) — après la
  vérification, case d'accord explicite + bouton : la capture et les bâtiments confirmés (type,
  niveau, cadre) sont enregistrés dans `DATASET_DIR` ; code de suppression (gardé dans le
  navigateur) et bouton « Retirer ma contribution ». Contrôles : origine, 10 envois par heure,
  vrai format d'image, dimensions cohérentes avec l'analyse. Désactivable (`COLLECTE_CONTRIBUTIONS=0`).
- **Chaîne d'entraînement** — `scripts/exporter-dataset.ts` (jeu YOLO pour les captures
  complètes + découpes par type et niveau, mêmes découpes qu'à l'analyse),
  `entrainement/entrainer.py` (Colab, GPU ; refuse d'écrire une mesure sans images de
  validation), `scripts/verifier-detecteur.ts` (essayer un modèle sur une capture),
  `npm run eval` (`eval/evaluer.ts` : bâtiments retrouvés, type et niveau corrects, ECE, écrit
  `data/calibration.json` et `eval/RAPPORT_EVAL.md`). Guide : `entrainement/README.md`.
- **Équipe d'agents** (7) — `.claude/agents/` : chef-de-projet, expert-coc (remplace coach-expert),
  ingenieur-ia (nouveau), designer-ui, dev-frontend, seo-marketing, qa-testeur ; grille S/M/L
  dans `AGENTS.md` et `chef-de-projet.md`.
- **Skills installés** — `.claude/skills/` (voir tableau « qui utilise quoi » dans `AGENTS.md`).
- **Status line** — `.claude/statusline.py` + `.claude/settings.json` + `.claude/token-budget.json` :
  barres Jour / Semaine (limites réelles du forfait si fournies, sinon journaux locaux), modèle,
  effort, agent actif ; ~30–60 ms grâce au cache `.claude/cache/`.
- **Tableau de bord** — `outils/dashboard/index.html` alimenté par `.claude/hooks/activity.py`
  (hooks PreToolUse/PostToolUse sur Agent, SubagentStart, SubagentStop, Stop).
- **Schémas** — `docs/architecture.html`, `docs/parcours-utilisateur.html`,
  `docs/equipe-agents.html`, générés par `scripts/generer-schemas.py`.
- **Rapports** — `ETAT_PROJET.md`, `CAHIER_DES_CHARGES.md`, hook `.githooks/pre-commit`.

- **Base de données du jeu** — `data/game/` (expert-coc, niveau L) : HDV 1 à 19, 64 bâtiments,
  1 117 niveaux dont 895 vérifiés (80,1 %), Pass Or 20 % sourcé, fusions (`mergeFrom`).
  Sources et limites : `data/game/RAPPORT_DONNEES.md`. Régénération : `scripts/build-game-data.py`.
  Contrôle : `npm run data:check`.
- **Moteur de calcul** — `lib/engine/` : chaînes de niveaux, files ouvriers / labo / familiers,
  fusions (dépendances entre chaînes), Pass Or, potions, livres, taux d'activité, estimation
  partielle + fourchette haute, hypothèses en français. Borne basse affichée.
- **Priorisation de la vérification** — `lib/verification/` : seuils vert/orange/rouge/gris,
  priorité = impact attendu en temps (alternatives × écart de temps restant × confiance du type).
- **Analyse IA** — `lib/vision/` : interface `VisionProvider`, fournisseur Claude (sortie
  structurée Zod, repli en cas de refus, coordonnées en pixels sur image redimensionnée),
  fournisseur de démonstration, calibration (`data/calibration.json`, vide = « non calibré »),
  post-traitement (cohérence HDV, doublons, bâtiments absents), contrôle qualité d'image.
- **API** — `app/api/analyse` (capture → analyse), `app/api/calcul` (moteur), `app/api/joueur`
  (tag → HDV et héros via l'API officielle, si `COC_API_TOKEN`).
- **Tests** — `tests/` : 28 tests Vitest (moteur, fusions, priorisation, base réelle HDV 1–19,
  démonstration, niveau impossible retiré).

- **Design** — `DESIGN.md` (UI UX Pro Max + base Spotify d'awesome-design-md + charte or /
  marron / vert / gris foncé), jetons dans `app/globals.css`, styles du parcours dans
  `app/analyse.css`. Polices système, aucun asset officiel.
- **Accueil** — `app/page.tsx` : bouton « ANALYSER MON VILLAGE », import par fichier,
  glisser-déposer ou photo (`capture="environment"`), HDV et tag joueur facultatifs, démonstration,
  « Comment ça marche », conseils de capture, FAQ + données structurées (WebApplication, FAQPage).
- **Import** — `components/Uploader.tsx` : redimensionnement aux limites du modèle de vision avant
  envoi, contrôle qualité local (taille, netteté, orientation), avertissements non bloquants.
- **Vérification guidée** — `components/Verification.tsx` : plan cliquable (capture ou plan
  schématique en démo) avec numéros de priorité, fiche de l'élément (vignette recadrée, score du
  type et score du niveau séparés, niveaux alternatifs, choix du type et du niveau), Confirmer /
  Laisser inconnu / Plus tard / Fausse détection, validation groupée des éléments sûrs,
  bâtiments absents à ajouter, éléments déjà vérifiés. HDV à confirmer si l'IA n'est pas sûre
  (`components/TownHallConfirm.tsx`).
- **Résultats** — `components/Resultats.tsx` + `components/Reglages.tsx` : temps, date de fin,
  estimation complète / partielle avec ses raisons, fourchette haute, progression globale et par
  catégorie, avec / sans Pass Or, 2 à 6 ouvriers, plus longues améliorations, hypothèses et
  limites ; réglages ouvriers, Pass Or, potions, livres, rythme de jeu, périmètre. Recalcul
  immédiat (environ 80 ms pour les 6 variantes d'un HDV 15).
- **Session et sauvegarde** — `lib/session.ts`, `lib/village.ts` : copie de travail qui survit au
  rechargement, sauvegarde sur l'appareil à la demande, reprise, export JSON (sans l'image).
- **Tag joueur** branché dans l'interface (HDV et héros de l'API officielle, prioritaires sur l'IA).
- **Version gratuite (saisie à la main)** — `lib/saisie.ts`, `components/SaisieManuelle.tsx` :
  choix de l'HDV par une grille de boutons, liste immédiate des bâtiments de cet HDV (bon nombre
  d'exemplaires, niveau max), fusions déjà faites, « même niveau pour tous », « cases vides au
  max », changement d'HDV sans perte, progression de la saisie. 6 tests (`tests/saisie.test.ts`).
- **Comptes** — `lib/compte/` (dépôt SQLite `node:sqlite`, scrypt, sessions, validation Zod,
  anti-CSRF, limitation des essais), routes `app/api/compte/*`, page `app/compte`,
  `components/CompteProvider.tsx` et `EspaceCompte.tsx` : création, connexion, déconnexion,
  suppression ; village enregistré automatiquement et rouvert à la connexion ; HDV du compte mis
  en avant et pré-rempli. Depuis le 2026-12-08 : **nom d'utilisateur unique + code à 4 chiffres,
  sans e-mail** (`lib/compte/regles.ts`), blocage progressif après 5 codes faux, champ code
  limité à 4 chiffres, rappel de ne pas réutiliser un code de carte bancaire ou de téléphone.
  9 tests (`tests/compte.test.ts`).
- **DA v2 inspirée de Clash of Clans** — `DESIGN.md` v2, `app/globals.css`, `app/analyse.css` :
  en-tête parchemin au bord déchiré, bandeau brun, fond bois, panneaux violets (outil, temps
  estimé), boutons dorés en relief, boutons noirs en pilule, titres Lilita One cernés de noir,
  pied de page bleu-vert. Éléments originaux uniquement.
- **QA** — `outils/qa/parcours.mjs`, rapport `outils/qa/RAPPORT_QA.md`, captures
  `outils/qa/captures/` : 107/107 vérifications (voies IA en démo, saisie gratuite, comptes).

- **Temps jusqu'à l'HDV 19** — `lib/engine/jusqua-max.ts` : après le temps pour maxer l'HDV
  actuel, le site simule chaque HDV suivant (amélioration de l'HDV, puis tout maxer, nouveaux
  bâtiments au niveau 0) jusqu'au dernier HDV de la base ; tableau « HDV par HDV » avec cumul.
  Résultats mis en cache par version des données, HDV et réglages (calcul ~0,3 s la première fois).
- **Goulot des ouvriers** — `simulate()` renvoie `bottleneck` : quand la plus longue chaîne de
  niveaux d'un même bâtiment (souvent un héros) dépasse le travail total ÷ ouvriers, ajouter un
  ouvrier ne raccourcit plus rien. Le résultat l'explique en nommant le bâtiment.

- **Laboratoire et familiers** — `data/game/research.json` (84 recherches : troupes, troupes
  noires, sorts, sorts noirs, engins de siège, brigades de l'HDV 19, familiers ; 722 niveaux,
  59,3 % vérifiés), généré par `scripts/build-research-data.py`. Le moteur compte une recherche à
  la fois au labo et à la maison des familiers, signale les recherches non renseignées et indique
  quand le labo fixe la date (`limitingQueue`). Le calcul jusqu'à l'HDV 19 inclut le labo.
- **Import par tag joueur** — `lib/profil.ts` (lecture de la réponse de l'API, application à la
  session), `app/api/joueur` (jeton serveur, `COC_API_BASE` pour un relais, limite 30 lectures
  par minute), `components/ImportTag.tsx`. Depuis l'accueil, un tag ouvre la saisie au bon HDV
  avec héros, labo et familiers remplis ; dans la saisie, « Actualiser » relit le profil.
- **Moteur plus rapide** — les étapes « HDV suivants » sont mises en cache par HDV visé : la
  suite de tests passe de 6,5 s à 1,1 s.

- **DA v3 « vallée »** — décors originaux générés par `scripts/generer-decors.py` dans
  `public/decor/` : `vallee.svg` (accueil, tout le premier écran), `bord-parchemin.svg` (bord de
  l'en-tête), `herbe.svg` (fond), `lisiere.svg` (au-dessus du pied de page), pictogrammes des
  étapes. Nouveau logo (blason doré, flèche de progression). DESIGN.md passe en version 3.

## 🚧 En cours
- Rien : prochaine étape au choix ci-dessous.

## ⏳ Reste à faire (par priorité)
v1 (saisie des bâtiments) :
1. [S] **Porteur du projet** : ~~hébergeur~~ (fait : Railway, essai de 30 jours, passer en
   Hobby avant la fin) ; ~~nom de domaine~~ (fait : `clash-progress.fr`, renouvellement IONOS à
   vérifier avant le 16/01/2027), renseigner `CONTACT`, vérifier la région EU West, créer le
   compte AdSense et publier le message RGPD ; suivre `DEPLOIEMENT.md`.
2. [M] Campagne de promotion : liens `?utm_source=…` par canal, suivi dans `/admin`.
3. [M] AI SEO (seo-marketing) : `llms.txt`, image Open Graph originale (canvas-design),
   relecture des textes.
4. [M] Essayer l'import par tag avec une vraie clé de l'API officielle (il faut une IP sortante
   fixe chez l'hébergeur ou un relais).
5. [S] Audit automatique d'accessibilité (axe-core) et essai Safari / Firefox.
6. [M] Apprenti ouvrier, assistant du labo, potions et livres de recherche : effets à confirmer
   avant de les intégrer au calcul. Attendre le niveau du laboratoire avant ses recherches.
7. [S] Faire relire la DA v3 par designer-ui et un audit de contraste automatique ; image
   Open Graph tirée de la vallée.

Analyse de capture (EN PAUSE, `ANALYSE_IMAGE=1` pour la reprendre) :
- [M] Essayer l'analyse par tuiles et le cadrage du village avec une vraie capture.
- [M] Images de référence tirées des corrections du joueur, jointes à l'analyse Claude.
- [M] Générateur de faux villages : découper automatiquement les bâtiments vérifiés et les
   fonds d'herbe (dans la zone du village), puis assembler des milliers de villages artificiels
   pour l'entraînement.
- [L] Entraîner le premier détecteur : récolter des captures vérifiées (analyse Claude +
   vérification + don), exporter, entraîner sur Colab, installer le paquet en mode `hybride`,
   puis mesurer et calibrer avec `npm run eval` sur des captures jamais vues (`eval/captures/`).
   Il faut quelques centaines de captures complètes pour les cadres, et beaucoup plus pour lire
   tous les niveaux.

## 🐞 Bugs connus
- 2026-12-15 : premier déploiement Railway refusé (« The Dockerfile failed validation ») à cause
  de l'instruction `VOLUME`. Corrigé : instruction retirée, volume déclaré dans Railway.
- Limite connue (choix du 2026-12-08) : un code oublié ne peut pas être récupéré (aucun e-mail) ;
  le joueur crée un nouveau compte. Quelqu'un qui essaie volontairement des codes faux peut
  bloquer un compte quelques heures (prix à payer pour qu'on ne puisse pas deviner le code).
- 2026-12-07 : première analyse réussie mais très incomplète (16 bâtiments, aucun niveau lu,
  murs du centre pris pour « une grille de pièges ou de pièces d'or »). Cause : village entier
  trop petit dans une seule image. Corrigé par l'analyse par tuiles ; à confirmer sur une capture
  réelle (nombre de bâtiments relevés, niveaux, coût).
- 2026-12-07 : première vraie analyse → « Erreur inattendue » : requête non diffusée avec
  `max_tokens` 32 000, refusée par le SDK avant envoi (aucun coût). Corrigé (streaming) ;
  vérifié avec une fausse clé (la requête atteint l'API : 401 attendu).
- 2026-12-07 : `.env.example` avait été supprimé par un commit manuel ; restauré. Vérifié :
  aucune clé dans l'historique distant, `.env.local` jamais suivi.
- Aucun bug connu dans le code. Corrigé pendant la QA : le mur était classé « défense » dans
  les données (il aurait été exigé un par un parmi les absents) ; voir `outils/qa/RAPPORT_QA.md`.
- Données à confirmer (non bloquant, signalé dans les hypothèses) : 222 niveaux non recoupés
  (surtout HDV 19), nombre de gardiens à l'HDV 19, Établi de défenses, HDV requis de la Tour
  artificière, rôle exact des ouvriers pour les héros.

## 📝 Choix faits sans te demander
- **Jauge du prochain HDV** (2026-12-15) : poids défenses principales 40 %, héros 35 %,
  laboratoire et familiers 15 %, reste 10 % (choix du porteur du projet), seuils 85 % / 60 % (avec un minimum pour les héros), liste des 14 défenses principales :
  choix éditoriaux, à ajuster dans `lib/conseil-hdv.ts` si tu veux un conseil plus ou moins strict.
- **Comptes supprimés avec leurs données** (2026-12-15) : les joueurs qui en avaient un recollent
  leur export ; leurs villages ne sont plus synchronisés entre appareils.
- **Domaine `clash-progress.fr`** (choix du porteur du projet, 2026-12-15) : cohérent avec le nom
  du site ; risque accepté que Supercell conteste le mot « Clash » (dans ce cas, nouveau domaine
  et redirection de l'ancien). Le site est servi sur le `www` : IONOS ne sait pas faire pointer la
  racine du domaine vers Railway, il la redirige.
- **Mesure d'audience faite par le site** plutôt qu'un outil tiers (Google Analytics…) : pas de
  cookie, pas de bandeau supplémentaire, données gardées chez toi. Contrepartie : un visiteur
  est compté une fois par jour (pas de suivi sur plusieurs jours), et ceux qui activent « Do Not
  Track » ou naviguent avec un outil automatisé ne sont pas comptés.
- **Emplacements publicitaires** : deux seulement, sous l'outil et sous les résultats, jamais au
  milieu de la saisie, pour que le site reste agréable sur mobile.
- **Hébergeur conseillé : Railway** (Dockerfile détecté, volume, HTTPS et domaine intégrés).
  L'image Docker reste utilisable chez n'importe quel hébergeur.
- **Détecteur en deux réseaux** (cadres + type, puis niveau sur la découpe) plutôt qu'un seul
  réseau à « type × niveau » classes : les deux scores restent distincts et le lecteur de niveaux
  profite de toutes les captures, même incomplètes.
- **ONNX + `onnxruntime-node`** (CPU, sur le serveur) : la capture ne quitte pas le serveur en
  mode `detecteur` ; dépendance facultative (≈ 300 Mo) installée seulement avec un modèle.
  `sharp` devient une dépendance directe (préparation des images).
- **Seule une capture « complète »** (tout vérifié ou écarté, aucun bâtiment ajouté à la main)
  entraîne le détecteur de cadres : un bâtiment non encadré serait appris comme du décor.
- **Collecte active par défaut** mais toujours sur action du joueur (case + bouton) ; les
  captures sont stockées hors git (`.data/dataset/`), les modèles aussi (`modeles/`).
- **Import par tag** : les bâtiments ne sont pas dans l'API officielle, ils restent à saisir (ou à
  lire sur la capture). Une unité absente du profil alors que d'autres du même groupe y sont est
  comptée « pas encore débloquée » ; si tout un groupe manque (ex. brigades), rien n'est deviné.
- **Laboratoire** : une recherche est supposée possible dès que l'HDV la débloque (le niveau du
  laboratoire n'est pas encore attendu). Affiché dans les hypothèses.
- **5 ou 6 ouvriers donnent parfois le même temps : ce n'est pas un bug.** Les niveaux d'un même
  bâtiment s'enchaînent un par un ; si un héros demande 95 jours d'affilée, aucun ouvrier en plus
  ne peut finir avant. Le site l'explique désormais au lieu de le cacher.
- **Temps jusqu'à l'HDV 19** : chaque HDV est supposé maxé avant de passer au suivant (murs
  exclus) ; mêmes ouvriers, Pass Or et rythme pour tous les HDV ; potions et livres comptés
  seulement pour l'HDV actuel. Ces hypothèses sont affichées sous le tableau.
- **Méthode reprise du Projet HG, produit remplacé** : `PROMPT.md` (Projet HG) sert pour la
  méthode (phase 0, agents, rapports) ; le produit suit ton `.txt`, copié dans
  `docs/cahier-initial-clash-progress.txt` et détaillé dans `CAHIER_DES_CHARGES.md`.
- **Stack Next.js + TypeScript** au lieu du HTML/JS vanilla du Projet HG : l'analyse d'image
  exige un back-end (clé d'API côté serveur), et ton cahier des charges propose Next.js.
- **Agents** : `coach-expert` → `expert-coc` ; ajout de `ingenieur-ia` (vision, calibration).
  `dev-frontend` couvre aussi les routes d'API et le moteur.
- **Skills copiés depuis les dépôts GitHub** (clone `--depth 1`) plutôt que par les installeurs
  `npx`/`npm -g` : même contenu, sans modification globale de la machine. Versions (commit) :
  ui-ux-pro-max-skill `ad81b31`, awesome-design-md `7bbe41f`, taste-skill `952435f`,
  anti-slop `aff9f88`, awesome-claude-skills `be2a406`, agent-skills `5a37a63`,
  playwright-cli `bca79d3`, marketingskills `b985a4d`, caveman `c1b12c1`, skills `fc1cc73`,
  diagram-design `bba73a8`.
- **Taste Skill sans son dossier `assets/`** (38 Mo d'exemples) pour garder le dépôt léger ;
  à réinstaller avec `npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend"` si besoin.
- **Caveman : seul le skill « Say less »** (`caveman`) est installé. Les autres parties
  (proxy « Read less », « Auto », « Blocks », badge de status line) ne sont pas activées : elles
  modifient la configuration globale et compressent les lectures, ce qui sort du cadre
  « échanges internes uniquement ».
- **Skills listés « à la demande » dans chaque agent** (et non dans le champ `skills:` du
  frontmatter, qui injecte tout le contenu au démarrage) pour respecter l'économie de contexte.
- **Status line** : la doc officielle fournit `rate_limits.five_hour` et `rate_limits.seven_day`
  (abonnés Pro/Max) mais pas de limite journalière. La barre « Semaine » utilise donc la limite
  réelle quand elle existe ; la barre « Jour » utilise toujours les journaux locaux et le budget ;
  une ligne « 5 h » s'ajoute quand la limite réelle est fournie. Script en Python (pas de `jq`
  requis). Rafraîchissement toutes les 30 s.
- **Tokens comptés** = entrée + sortie + création de cache + lecture de cache, comme demandé ;
  la lecture de cache pèse lourd, d'où des totaux élevés par rapport au budget par défaut.
- **Tableau de bord** : `activity.json` et `tokens.json` sont ignorés par git (données locales).
  Le niveau S/M/L est lu dans le préfixe de la description de délégation (`[M] …`).
- **Schémas** : habillage diagram-design personnalisé par jetons collés (papier crème, encre
  brune, accent or assombri pour le contraste), générés par script pour rester à jour.
- **DESIGN.md source** : base `spotify` d'awesome-design-md (thème sombre « le contenu
  d'abord », une seule couleur d'accent fonctionnelle), à fusionner avec la charte or / marron /
  vert / gris foncé à l'étape design.
- **Push** : fait le 2026-12-07 à ta demande, sur la branche `claude/epic-gates-fjvuoh`
  (`PROMPT.md` demandait au départ de ne pas pousser).
- **Fusions** : une fusion restante (ex. Tour multi-archères) est comptée dans l'estimation
  centrale et démarre quand ses bâtiments sources sont au maximum ; on suppose qu'une fusion
  absente de la capture n'est pas encore faite.
- **Hôtel de Ville** : « maxer l'HDV » n'inclut jamais le passage à l'HDV suivant.
- **Héros** : comptés par défaut (périmètre modifiable) ; labo et familiers désactivés tant que
  `research.json` est vide (signalé comme estimation partielle s'ils sont demandés).
- **Potions** : supposées utilisées quand tous les ouvriers travaillent (gain de 9 h chacune).
- **Livres de construction** : appliqués aux plus longues améliorations.
- **Modèle de vision par défaut** : `claude-opus-5-5`, effort `high`, repli automatique en cas
  de refus ; modifiable via `VISION_MODEL`.

- **Interface sur une seule page** (`/`) avec étapes import → analyse → Vérifier / Résultats,
  plutôt que plusieurs pages : l'état (image, corrections) reste en mémoire sans aller-retour serveur.
- **Vérification** : choisir un niveau dans la liste vaut confirmation ; l'élément reste affiché
  (bouton « Suivant ») pour que le joueur voie l'effet. « Laisser inconnu » garde le niveau
  inconnu : il sort de la file mais reste exclu de l'estimation centrale.
- **Murs** : exclus du plan et de la file de vérification (sans durée, ils ne changent pas le
  temps) ; leur nombre est indiqué sous le plan.
- **Scores affichés** : toujours ceux de l'IA (même après correction, avec la mention « Corrigé
  par toi »), jamais un 100 % fabriqué.
- **Laboratoire et familiers** : cases désactivées avec « données à venir » tant que
  `research.json` est vide.
- **Captures QA en JPEG** (qualité 80) pour limiter le poids du dépôt (4,4 Mo par passage).
- **Voie par défaut** : « Capture + IA » si une clé est configurée, sinon « À la main ».
- **Saisie manuelle** : sélecteurs natifs (rapides au pouce sur mobile) plutôt que des champs
  numériques ; « ? » par défaut pour ne jamais présenter un niveau non saisi comme connu.
- **Base des comptes** : SQLite intégré à Node (`node:sqlite`, aucune dépendance native à
  compiler), d'où Node ≥ 22.13. Derrière une classe `Depot` pour pouvoir passer à une base hébergée.
- **Sessions** : cookie httpOnly opaque (pas de JWT) stocké sous forme d'empreinte, 30 jours.
- **Enregistrement automatique** du village 800 ms après la dernière modification, sans l'image.
- **Sans compte**, la sauvegarde locale (navigateur) reste disponible comme avant.
- **Police Lilita One** (OFL) installée via `@fontsource` : auto-hébergée, aucune requête vers
  Google. Remplace la règle « polices système uniquement » de DESIGN.md v1.
- **Textes d'interface et FAQ** rédigés directement (pas encore relus par seo-marketing).

## 🔁 Placeholders à remplacer
- `IMAGE_TO_CODE_REPO` : l'URL du dépôt Image-to-Code n'était pas renseignée dans `PROMPT.md`
  (« [COLLE ICI L'URL DU DÉPÔT] ») → skill non installé.
- `ANTHROPIC_API_KEY` (analyse IA) et `COC_API_TOKEN` (API officielle, tag joueur) : à fournir
  dans `.env.local` (jamais commités).
- Nom de domaine (`SITE_URL`), `ADMIN_CODE`, `ADSENSE_CLIENT` et les deux blocs d'annonces,
  `EDITEUR`, `CONTACT`, `HEBERGEUR` : à renseigner chez l'hébergeur (voir `DEPLOIEMENT.md`).
