# État du projet — Clash Progress

**Dernière mise à jour : 2026-12-07**
**Dernier commit : feat: base de données du jeu, moteur de calcul et analyse IA** — base HDV 19
sourcée (expert-coc), moteur de simulation des ouvriers avec fusions, priorisation de la
vérification, interface VisionProvider (Claude + démo), calibration, routes d'API, 28 tests.

Avancement global : 40 %
`[████████░░░░░░░░░░░░]` 40 % (phase 0 faite ; socle, données, moteur et API faits ; interface à faire)

## ✅ Fonctionnalités terminées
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

## 🚧 En cours
- **Interface** (designer-ui + dev-frontend) : DESIGN.md, accueil, vérification, résultats.

## ⏳ Reste à faire (par priorité)
1. [M] DESIGN.md (UI UX Pro Max + awesome-design-md + charte) et `app/globals.css`.
2. [M] Pages : accueil / import, vérification guidée, résultats, paramètres, sauvegarde.
3. [M] Brancher le tag joueur dans l'interface.
4. [M] SEO, AI SEO, mentions « site de fan », image Open Graph (canvas-design).
5. [M] QA Playwright 375/768/1280, audit Web Design Guidelines.
6. [L] Jeu de captures annotées (`eval/`), mesure, calibration réelle, ajustement des seuils.

7. [L] `research.json` (troupes, sorts, familiers) : les durées de labo de la source semblent
   décalées d'un niveau, à analyser avant conversion (voir RAPPORT_DONNEES.md).
8. [M] Apprenti ouvrier : effet à confirmer avant de l'intégrer au calcul.

## 🐞 Bugs connus
- Aucun bug connu dans le code.
- Données à confirmer (non bloquant, signalé dans les hypothèses) : 222 niveaux non recoupés
  (surtout HDV 19), nombre de gardiens à l'HDV 19, Établi de défenses, HDV requis de la Tour
  artificière, rôle exact des ouvriers pour les héros.

## 📝 Choix faits sans te demander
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
- **Aucun push** : comme le demande `PROMPT.md`, les commits restent locaux sur la branche
  `claude/epic-gates-fjvuoh`. Attention : la session tourne dans un conteneur temporaire,
  il faut pousser avant qu'il soit recyclé.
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

## 🔁 Placeholders à remplacer
- `IMAGE_TO_CODE_REPO` : l'URL du dépôt Image-to-Code n'était pas renseignée dans `PROMPT.md`
  (« [COLLE ICI L'URL DU DÉPÔT] ») → skill non installé.
- `ANTHROPIC_API_KEY` (analyse IA) et `COC_API_TOKEN` (API officielle, tag joueur) : à fournir
  dans `.env.local` (jamais commités).
- Nom de domaine et URL canonique du site (SEO) : à définir.
