# Clash Progress

Calculateur intelligent de progression Clash of Clans : importe une capture de ton village,
l'IA détecte les bâtiments et estime leurs niveaux, tu vérifies d'abord ce qui est incertain,
et le site estime le temps qu'il te reste pour maxer ton Hôtel de Ville.

> Site de fan non officiel, ni affilié à Supercell, ni approuvé par Supercell.

## Documents

| Fichier | Rôle |
|---|---|
| `CAHIER_DES_CHARGES.md` | Fonctionnalités, critères d'acceptation, contraintes |
| `ETAT_PROJET.md` | Avancement, choix faits, placeholders (mis à jour à chaque commit) |
| `AGENTS.md` | Équipe d'agents IA, grille d'effort S/M/L, skills, règles communes |
| `PROMPT.md` | Méthode de travail héritée du Projet HG |
| `DEPLOIEMENT.md` | Mise en ligne : hébergeur, domaine, AdSense, tableau de bord `/admin`, Search Console |
| `docs/` | Schémas (architecture, parcours, équipe) et cahier initial |

## Après le clone (une fois)

Active le hook qui impose la mise à jour d'`ETAT_PROJET.md` à chaque commit :

```bash
git config core.hooksPath .githooks
```

## Tableau de bord des agents (outil interne)

À la racine du dépôt :

```bash
python3 -m http.server 8000
```

Puis ouvre <http://localhost:8000/outils/dashboard/>. Il se rafraîchit toutes les 5 secondes
à partir de `outils/dashboard/activity.json` (écrit par les hooks de `.claude/settings.json`) et
de `outils/dashboard/tokens.json` (écrit par la status line).

## Budget de tokens (status line)

La status line (`.claude/statusline.py`) s'active toute seule dans Claude Code grâce à
`.claude/settings.json`. Pour changer le budget, modifie `.claude/token-budget.json` :

```json
{ "jour": 200000, "semaine": 1400000 }
```

Quand Claude Code fournit les limites réelles de ton forfait (abonnements Pro/Max), la barre
« Semaine » les affiche à la place du budget.

## Régénérer les schémas

```bash
python3 scripts/generer-schemas.py
```

## Lancer le site

Il faut Node.js 22.13 ou plus récent (les comptes utilisent la base SQLite intégrée à Node).

```bash
npm install
```

```bash
npm run dev
```

Puis ouvre <http://localhost:3000>. Sans clé d'API, seul le village de démonstration est
disponible. Pour l'analyse réelle et la lecture par tag, crée `.env.local` à partir de
`.env.example` :

```bash
cp .env.example .env.local
```

- `ANTHROPIC_API_KEY` : analyse des captures (côté serveur uniquement) ;
- `COC_API_TOKEN` : lecture de l'HDV et des héros par tag joueur (jeton lié à l'IP du serveur,
  sur developer.clashofclans.com) ;
- `DATABASE_PATH` (facultatif) : fichier de la base des comptes, par défaut
  `.data/clash-progress.db`. L'hébergement doit garder ce fichier (disque persistant : serveur,
  VPS, conteneur avec volume). Un hébergement « serverless » sans disque perdrait les comptes.

## Vérifier le projet

```bash
npm run typecheck && npm run lint && npm test && npm run data:check
```

QA du parcours complet (Playwright, captures dans `outils/qa/captures/`) :

```bash
npm run build && node outils/qa/parcours.mjs
```

## Modifier les données du jeu

Les données vivent dans `data/game/` (sources et dates dans `meta.json` et
`RAPPORT_DONNEES.md`). Pour les régénérer depuis la source : `python3 scripts/build-game-data.py`,
puis contrôle avec `npm run data:check`.
