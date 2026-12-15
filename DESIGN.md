# DESIGN.md — Clash Progress

Référence visuelle unique du site. Ordre de priorité : **ce fichier > anti-slop > autres skills**.

**Version 2 (2026-12-07)** : à la demande du porteur du projet, le site adopte une direction
artistique **dans l'esprit de Clash of Clans** (référence : la boutique officielle
store.supercell.com/fr/clashofclans), avec des éléments 100 % originaux. La version 1 (thème
sombre sobre, polices système) est remplacée.

## 0. Ce qu'on reprend, ce qu'on ne reprend pas

| Repris (ambiance) | Jamais repris (propriété de Supercell) |
|---|---|
| En-tête parchemin au bord déchiré, bandeau brun en dessous | Logo Clash of Clans, emblèmes, blasons |
| Fond bois brun à motif discret, section finale bleu-vert sombre | Police Supercell-Magic / Clash |
| Panneaux violets (offres), tuiles claires à l'intérieur | Personnages, illustrations, icônes du jeu |
| Gros boutons dorés en relief, boutons « prix » noirs en pilule | Captures ou visuels de la boutique |
| Titres épais blancs cernés de noir | Le nom « Clash of Clans » comme marque du site |

**Version 3 (2026-12-07)** : à la demande du porteur du projet, l'accueil s'ouvre sur une
**vallée dessinée** (ciel bleu, îles flottantes, cascade, collines, sapins, maisonnette), le
reste du site passe sur une **prairie** (fond vert à touffes d'herbe) avec une lisière de sapins
et une palissade au-dessus du pied de page. En-tête : parchemin aux **lattes irrégulières**
(fibres verticales, ombre en bas) sur bandeau brun. Nouveau logo : blason doré, flèche de
progression blanche, nom en blanc cerné. Tous les décors sont des dessins originaux générés par
`scripts/generer-decors.py` (`public/decor/`) : aucune illustration, aucun personnage ni aucune
troupe de Supercell n'est reproduit ; les « éléments Clash » sont des objets génériques
(marteau d'ouvrier, potion, sablier, palissade, tour, sapins).

Le site reste **Clash Progress**, site de fan non affilié (mention en pied de page), avec son
propre logo (blason et flèche de progression) et une police libre (Lilita One, licence OFL).

## 1. Atmosphère

La table de l'atelier : parchemin en haut, bois chaud partout, l'outil d'analyse posé dans un
panneau violet comme une offre de la boutique, l'or réservé à l'action principale. Joyeux et
épais, mais lisible : chaque information garde un contraste AA.

## 2. Couleurs (jetons CSS dans `app/globals.css`)

| Jeton | Valeur | Rôle |
|---|---|---|
| `--bg` | `#2a6a28` | Prairie (dégradé `#2f7a2c` → `#1f4f1f`, texture `herbe.svg`) |
| `--surface` | `#2f1f12` | Cartes bois sombre |
| `--surface-2` | `#3f2a17` | Champs, cartes imbriquées |
| `--border` | `#6b4a2b` | Bordures intérieures |
| `--outline` | `#140b04` | Contour épais des cartes, boutons et titres |
| `--text` | `#fff6e6` | Texte principal (14:1 sur `--surface`) |
| `--text-muted` | `#eef6e4` sur la prairie (≥ 5,6:1) ; `#dcc9a8` dans les cartes (9:1) | Texte secondaire |
| `--parchment` / `--ink` | `#d9c5a7` / `#2b1a0c` | En-tête et encre sur parchemin (≥ 10:1) |
| `--band` | `#3b2412` | Bandeau sous l'en-tête |
| `--gold` → `--gold-dark` | `#ffd34d` → `#e9a514` / `#b97a06` | Bouton principal en relief |
| `--violet-1` → `--violet-2` | `#978cf0` → `#cfc8fa` | Panneaux « offre » (outil, temps estimé) |
| `--violet-ink` | `#1c1446` | Texte dans les panneaux violets (≥ 5,8:1) |
| pied de page | `#3a2414` | Terre sombre sous la lisière (sapins, palissade) |
| `--green` / `--orange` / `--red` / `--gray` | `#6fd47b` / `#ffb24d` / `#ff8a7f` / `#b5ada0` | Fiabilité (sur fond sombre) |

Dans un panneau violet, les jetons sont **redéfinis** (`.panneau-violet`) : texte `--violet-ink`,
champs et tuiles clairs, couleurs de fiabilité assombries pour rester AA.

Fiabilité : couleur **toujours doublée** d'un libellé (Sûr / À vérifier / Prioritaire / Inconnu) et
d'une forme (pastille pleine, demi-pleine, vide, pointillée).

## 3. Typographie

- **Titres, boutons, onglets, chiffres clés** : Lilita One (auto-hébergée via `@fontsource`,
  aucun appel à un service externe), blanc cerné de noir (contour 2 px + ombre de 3–4 px).
- **Texte courant** : polices système (`system-ui…`), 1rem / 1,55.
- Chiffre clé (temps restant) : `clamp(2.6rem, 10vw, 4.6rem)`.

## 4. Composants

- **Bouton principal** : dégradé or, contour `--outline` 3 px, relief (ombre intérieure basse +
  ombre portée nette de 4 px), texte Lilita One `--ink`. Un seul par écran.
- **Bouton secondaire** : pilule noire, texte blanc, contour noir, ombre nette 3 px (comme les
  boutons « prix »).
- **Carte** : bois sombre, contour `--outline` 3 px, rayon 18 px, ombre nette 0 5 px.
- **Panneau violet** : dégradé `--violet-1` → `--violet-2`, contour 3 px, titre blanc cerné ;
  tuiles intérieures claires à contour blanc (comme les objets d'une offre).
- **Grille d'HDV** : tuiles claires, chiffre Lilita One, l'HDV du compte marqué d'un badge texte.
- **Chips de fiabilité, barres, champs** : inchangés dans leur principe (libellé + forme,
  pourcentage en texte, label visible, focus = anneau or 3 px).

## 5. Mise en page

- Mobile d'abord ; ruptures 768 et 1024 px ; largeur max 1120 px.
- Village ouvert : grand emblème de l'HDV centré (120 à 150 px), titre, tag et date centrés en
  dessous, puis « Mettre à jour » et « Mes villages » (rendu B choisi le 2026-12-15).
- En-tête parchemin (logo) → héros (le bandeau brun sous l'en-tête est retiré le 2026-12-15)
  → (titre cerné + panneau violet de l'outil) → étapes → conseils → FAQ →
  pied de page bleu-vert.

## 6. Mouvement

Transitions 150–250 ms ; le bouton principal s'enfonce au clic (relief qui disparaît). Aucune
animation en boucle (sauf l'indicateur d'analyse). Tout est coupé par `prefers-reduced-motion`.

## 7. À éviter

Tout asset, police ou logo de Supercell (seule exception : les images des bâtiments fournies par
le porteur du projet, 40 px à gauche du nom, classe `.icone-element`, `alt` vide car le nom est
écrit à côté ; et les images des Hôtels de Ville, `public/hdv/thN.webp`, médaillon doré du numéro
en tête du village) ; texte fin sur violet ; contour noir sur du texte
courant (réservé aux titres) ; couleur seule porteuse d'information.
