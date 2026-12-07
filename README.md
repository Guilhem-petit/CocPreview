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

Le site (Next.js) arrive en phase 1 : les commandes seront documentées ici.
