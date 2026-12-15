# AGENTS.md — Clash Progress

Calculateur intelligent de progression Clash of Clans : le joueur importe **une capture** de
son village, une IA de vision détecte les bâtiments et estime leurs niveaux avec **deux scores
de confiance distincts**, le joueur vérifie d'abord les éléments **les moins fiables et les
plus coûteux en temps**, puis le site simule le travail des ouvriers pour estimer le temps
restant avant de maxer son Hôtel de Ville (HDV).

Ce fichier décrit l'équipe d'agents IA et les règles communes. Il est lu automatiquement par
la plupart des assistants de code. Les définitions détaillées sont dans `.claude/agents/`.

| Document | Rôle |
|---|---|
| [`CAHIER_DES_CHARGES.md`](CAHIER_DES_CHARGES.md) | Le produit : fonctionnalités, critères d'acceptation, contraintes (à jour) |
| [`docs/cahier-initial-clash-progress.txt`](docs/cahier-initial-clash-progress.txt) | Le cahier des charges d'origine fourni par le porteur du projet |
| [`PROMPT.md`](PROMPT.md) | La méthode de travail héritée du Projet HG (outillage, agents, rapports). Son contenu « site de coaching » ne s'applique pas ici : seule la méthode est reprise |
| [`ETAT_PROJET.md`](ETAT_PROJET.md) | L'état du projet, mis à jour à chaque commit |
| [`DESIGN.md`](DESIGN.md) | La référence visuelle unique |

## Stack technique

- **Next.js (App Router) + TypeScript**, CSS natif (variables + CSS Modules), sans framework CSS.
- **Moteur de calcul** pur TypeScript dans `lib/engine/` (aucun accès réseau ni DOM), testé avec Vitest.
- **Analyse d'image** derrière l'interface `VisionProvider` (`lib/vision/`) : Claude vision,
  fournisseur de démonstration, et demain un détecteur entraîné — sans toucher au reste du site.
- **Base de données du jeu** versionnée en JSON dans `data/game/` (sources et dates dans `meta.json`).
- Les clés d'API (Anthropic, API officielle Clash of Clans) restent côté serveur, dans `.env.local`.

## Arborescence cible

```
/
├── app/                    pages (accueil, analyse) et routes d'API (/api/analyse, /api/calcul, /api/joueur)
├── components/             composants d'interface
├── lib/
│   ├── game-data/          types, chargement et validation de la base de données du jeu
│   ├── engine/             simulation des ouvriers, labo, familiers ; Pass Or ; boosts
│   ├── verification/       seuils de fiabilité, priorité confiance × impact
│   └── vision/             VisionProvider, fournisseurs, calibration, contrôle qualité image
├── data/game/              base de données du jeu (JSON versionné) + RAPPORT_DONNEES.md
├── eval/                   captures annotées, script de mesure, RAPPORT_EVAL.md
├── tests/                  tests Vitest
├── scripts/                conversion des données, validation
├── docs/                   schémas (architecture, parcours, équipe d'agents)
├── outils/dashboard/       tableau de bord local des agents (jamais lié depuis le site)
├── outils/qa/              rapports et captures de qa-testeur
└── .claude/                agents, skills, status line, hooks
```

## L'équipe d'agents

| Agent | Rôle | Intervient quand… | Modèle / effort par défaut |
|---|---|---|---|
| `chef-de-projet` | Découpe, classe S/M/L, délègue, tient ETAT_PROJET.md et les schémas | Toute demande large | opus / high |
| `expert-coc` | Base de données du jeu : bâtiments, niveaux max par HDV, durées, bonus | Toute donnée de jeu | opus / high |
| `ingenieur-ia` | Vision, deux scores de confiance, calibration, évaluation | Tout ce qui touche à la capture | opus / high |
| `designer-ui` | DESIGN.md, charte, structure des pages, visuels | Nouvelle page, refonte | sonnet / medium |
| `dev-frontend` | Next.js, composants, API, moteur de simulation, tests | Implémentation | sonnet / medium |
| `seo-marketing` | Textes d'interface, SEO, AI SEO, données structurées | Textes, référencement | sonnet / medium |
| `qa-testeur` | Tests Playwright, audit UI/accessibilité, fiabilité des estimations | Avant chaque commit | sonnet / medium |

`expert-coc` remplace le `coach-expert` du Projet HG ; `ingenieur-ia` est nouveau.

### Ordre de travail habituel

```
chef-de-projet → expert-coc (données) → ingenieur-ia (vision) → designer-ui (maquette)
             → dev-frontend (code) → seo-marketing (textes, SEO) → qa-testeur (validation)
```

## Grille d'effort (S / M / L)

Avant chaque délégation, `chef-de-projet` classe la tâche et choisit le modèle et l'effort de l'appel :

| Niveau | Exemples | Modèle | Effort |
|---|---|---|---|
| **S** | petite correction, renommage, texte court | `haiku` | `low` |
| **M** | une page, un composant, un jeu de données, un test | `sonnet` | `medium` |
| **L** | architecture, moteur de simulation, pipeline IA, calibration, refonte, bug difficile | `opus` | `high` |

- La description de la délégation commence par le niveau : `[L] moteur de simulation`.
- Deux échecs sur la même tâche → reclassement au niveau supérieur.
- Chaque agent garde dans son frontmatter (`model`, `effort`) un défaut raisonnable.

## Outils (skills) : qui utilise quoi

Installés dans `.claude/skills/`. **Ne charger un skill que quand la tâche en cours en a besoin.**

| Ressource | Skill(s) | Utilisée par | Pour |
|---|---|---|---|
| UI UX Pro Max | `ui-ux-pro-max` | designer-ui | Générer le design system de départ |
| Awesome DESIGN.md | `docs/design-md-source/` | designer-ui | Base de DESIGN.md (style sombre centré contenu) |
| Taste Skill | `design-taste-frontend` | designer-ui, dev-frontend | Construire et finir chaque page |
| Anti-slop | `antislop`, `antislop-ui`, `antislop-copywriting`, `antislop-layoutmobile`, `antislop-code`, `antislop-human`, `antislop-pixel` | tous | Filtre interface, textes, accessibilité, mobile |
| Canvas Design | `canvas-design` | designer-ui | Visuels statiques (Open Graph, illustrations) |
| Image-to-Code | — (dépôt non fourni) | dev-frontend | Reproduire une capture ou une maquette |
| Web Design Guidelines | `web-design-guidelines` | qa-testeur | Audit UI, accessibilité, UX |
| Playwright CLI | `playwright-cli` | qa-testeur | Tests navigateur, captures 375/768/1280 px |
| SEO Audit, AI SEO | `seo-audit`, `ai-seo` | seo-marketing | SEO technique et citabilité par les IA |
| Caveman | `caveman` | tous | Échanges internes entre agents uniquement |
| Find Skills | `find-skills` | chef-de-projet | Trouver un outil manquant (noté dans ETAT_PROJET.md) |
| Diagram Design | `diagram-design` | chef-de-projet | Schémas de `docs/` |
| Claude API | `claude-api` (intégré) | ingenieur-ia | Appels au modèle de vision |

Ordre de priorité design en cas de conflit : **DESIGN.md > anti-slop > les autres**.

## Règles communes à tous les agents

1. **Jamais de précision fictive.** Aucun niveau inventé, aucun score non calibré présenté
   comme une probabilité mesurée, aucune estimation partielle présentée comme complète.
   Une donnée incertaine → on demande au joueur.
2. **Deux scores distincts** : confiance de reconnaissance ≠ confiance du niveau.
3. **Données du jeu sourcées et versionnées** ; jamais supposées constantes après une mise à jour.
4. **Contenu original** ; aucun asset officiel de Supercell, **sauf** les images des bâtiments
   fournies par le porteur du projet (décision du 2026-12-15, politique de contenu de fans de
   Supercell : site gratuit et non officiel). Mention « site de fan non affilié » en pied de page.
5. **Accessibilité** : contrastes AA, `alt`, clavier, focus visible ; la couleur n'est jamais
   seule porteuse d'information.
6. **Petits commits** avec message clair en français (`feat: ajoute la vérification guidée`).
7. Toute modification passe par `qa-testeur` avant d'être considérée comme terminée.
8. `caveman` sert uniquement aux échanges internes ; les fichiers du dépôt, ETAT_PROJET.md,
   CAHIER_DES_CHARGES.md, les rapports et les messages au porteur du projet restent en
   français normal et soigné.

## Rapport d'état à chaque commit (obligatoire)

À **chaque** commit, sans exception, `ETAT_PROJET.md` est mis à jour et inclus dans le commit
(et `CAHIER_DES_CHARGES.md` dès qu'une décision le modifie). Le hook `.githooks/pre-commit`
refuse tout commit qui n'inclut pas `ETAT_PROJET.md`. Activation, une fois par clone :

```bash
git config core.hooksPath .githooks
```

## Suivi des agents

- **Status line** : `.claude/statusline.py` (déclarée dans `.claude/settings.json`) — barres
  Jour / Semaine, modèle, effort, agent actif. Budget modifiable dans `.claude/token-budget.json`.
- **Tableau de bord** : `outils/dashboard/` alimenté par les hooks `PreToolUse`/`PostToolUse`
  (outil `Agent`), `SubagentStart`, `SubagentStop` et `Stop` via `.claude/hooks/activity.py`.
