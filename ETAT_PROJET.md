# État du projet — Clash Progress

**Dernière mise à jour : 2026-12-07**
**Dernier commit : chore: outillage, agents, status line et tableau de bord** — phase 0 terminée :
équipe d'agents adaptée à Clash Progress, skills installés, status line, grille d'effort S/M/L,
tableau de bord d'activité, rapports d'état et hook pre-commit.

Avancement global : 15 %
`[███░░░░░░░░░░░░░░░░░]` 15 % (phase 0 faite ; phases 1 à 5 à faire)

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

## 🚧 En cours
- **Base de données du jeu** (`data/game/`) — expert-coc, niveau L : recherche de sources
  fiables et récentes (bâtiments, niveaux max par HDV, durées, Pass Or).

## ⏳ Reste à faire (par priorité)
1. [L] Socle Next.js + types de la base de données + validation (`npm run data:check`).
2. [L] Moteur de simulation des ouvriers (chaînes, labo, familiers, Pass Or, boosts) + tests.
3. [M] Priorisation de la vérification (confiance × impact) + tests.
4. [L] Interface `VisionProvider`, fournisseurs Claude et démo, calibration, contrôle qualité image,
   route `/api/analyse`.
5. [M] DESIGN.md (UI UX Pro Max + awesome-design-md + charte) et `app/globals.css`.
6. [M] Pages : accueil / import, vérification guidée, résultats, paramètres, sauvegarde.
7. [M] Route `/api/joueur` (API officielle via tag, clé serveur).
8. [M] SEO, AI SEO, mentions « site de fan », image Open Graph (canvas-design).
9. [M] QA Playwright 375/768/1280, audit Web Design Guidelines.
10. [L] Jeu de captures annotées (`eval/`), mesure, calibration réelle, ajustement des seuils.

## 🐞 Bugs connus
- Aucun pour l'instant.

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
- **Commits poussés sur la branche de travail** `claude/epic-gates-fjvuoh` (pas sur `main`) :
  la session tourne dans un conteneur temporaire, un travail non poussé serait perdu.
  `PROMPT.md` disait de ne pas pousser ; tu restes seul à fusionner dans `main`.

## 🔁 Placeholders à remplacer
- `IMAGE_TO_CODE_REPO` : l'URL du dépôt Image-to-Code n'était pas renseignée dans `PROMPT.md`
  (« [COLLE ICI L'URL DU DÉPÔT] ») → skill non installé.
- `ANTHROPIC_API_KEY` (analyse IA) et `COC_API_TOKEN` (API officielle, tag joueur) : à fournir
  dans `.env.local` (jamais commités).
- Nom de domaine et URL canonique du site (SEO) : à définir.
