# DESIGN.md — Clash Progress

Référence visuelle unique du site. Ordre de priorité : **ce fichier > anti-slop > autres skills**.

Sources fusionnées :
- **UI UX Pro Max** (`--design-system "mobile game companion calculator dashboard progress tracker
  dark gold"`) : pattern « démo produit + fonctionnalités », checklist (contraste AA, focus visible,
  `prefers-reduced-motion`, 375 → 1440 px, pas d'emoji comme icône). Palette bleue, polices Google
  et glassmorphism **écartés** (contraires à la charte et à « aucune dépendance externe »).
- **awesome-design-md / spotify** (`docs/design-md-source/DESIGN-spotify.md`) : thème sombre
  « le contenu d'abord », surfaces en paliers de gris, **une** couleur d'accent fonctionnelle,
  jamais décorative.
- **Charte Clash Progress** : or, marron, vert, gris foncé ; univers inspiré du jeu, sans asset officiel.

## 1. Atmosphère

Un atelier d'ouvrier la nuit : fond gris-brun très sombre, cartes en bois sombre, l'**or** réservé à
l'action principale et aux chiffres clés, le **vert** à la progression. Rien ne brille sans raison.
Le contenu (la capture du joueur, le temps estimé) est la seule chose qui attire l'œil.

## 2. Couleurs (jetons CSS dans `app/globals.css`)

| Jeton | Valeur | Rôle |
|---|---|---|
| `--bg` | `#14120f` | Fond de page |
| `--surface` | `#1e1a15` | Cartes |
| `--surface-2` | `#29231c` | Cartes imbriquées, champs |
| `--border` | `#3b3228` | Bordures fines |
| `--text` | `#f3ead8` | Texte principal (15,6:1 sur `--bg`) |
| `--text-muted` | `#b9ab92` | Texte secondaire (8,4:1) |
| `--gold` | `#f2b632` | Accent unique : bouton principal, chiffre clé |
| `--on-gold` | `#1a1206` | Texte sur or |
| `--brown` | `#6b4a2b` | Surfaces chaudes, badges neutres |
| `--green` | `#5cc46a` | Progression, « Sûr » |
| `--orange` | `#f0a03c` | « À vérifier » |
| `--red` | `#ef6a5f` | « Prioritaire » |
| `--gray` | `#9a948a` | « Inconnu » |

Fiabilité : couleur **toujours doublée** d'un libellé (Sûr / À vérifier / Prioritaire / Inconnu) et
d'une forme (pastille pleine, demi-pleine, vide, pointillée).

## 3. Typographie

Polices système uniquement (aucun téléchargement) :
`system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`.

| Usage | Taille | Graisse |
|---|---|---|
| Titre héros (h1) | `clamp(2rem, 6vw, 3.5rem)` | 900, interlettrage −0,02em |
| h2 | `clamp(1.4rem, 3.5vw, 2rem)` | 800 |
| Chiffre clé (temps restant) | `clamp(2.4rem, 9vw, 4.5rem)` | 900, chiffres tabulaires |
| Corps | 1rem / 1,55 | 400 |
| Libellés, chips | 0,8125rem | 600, majuscules seulement pour le bouton principal |

## 4. Composants

- **Bouton principal** : fond or, texte `--on-gold`, rayon 14 px, hauteur ≥ 52 px, texte en
  majuscules (« ANALYSER MON VILLAGE »). Un seul par écran.
- **Bouton secondaire** : contour `--border`, texte `--text`, hauteur ≥ 44 px.
- **Carte** : `--surface`, bordure 1 px `--border`, rayon 18 px, marge interne 20–24 px.
- **Chip de fiabilité** : fond teinté à 15 %, texte de la couleur, pastille de forme distincte.
- **Barre de progression** : 10 px, rayon plein, piste `--surface-2`, remplissage vert (or pour
  le global). Pourcentage affiché en texte à côté.
- **Recadrage** : vignette carrée 72 px de la capture centrée sur le bâtiment, bordure de la
  couleur de fiabilité.
- **Champs** : fond `--surface-2`, label visible au-dessus, focus = anneau or 3 px.

## 5. Mise en page

- Mobile d'abord ; points de rupture 768 px et 1024 px ; largeur max 1120 px.
- Accueil (pattern démo + fonctionnalités) : héros (titre, sous-titre, bouton principal, zone
  d'import) → « comment ça marche » en 3 étapes → conseils de capture → FAQ → pied de page.
- Analyse : barre récapitulative collante (temps estimé en direct) → onglets Vérifier / Résultats.
  Sur ordinateur, capture à gauche et liste à droite ; sur mobile, empilées.

## 6. Mouvement

Transitions 150–250 ms (`ease-out`) sur survol, focus, apparition des cartes. Aucune animation
en boucle. Tout est coupé par `prefers-reduced-motion: reduce`.

## 7. À éviter

Dégradés décoratifs, glassmorphism, ombres portées lourdes, emoji comme icônes, couleurs vives
hors des usages ci-dessus, texte gris sur gris sous 4,5:1, art ou logos officiels de Supercell.
