# Rapport sur les données de jeu : village principal

*Date : 2026-12-07. Version des données : `2026.12.0`. Auteur : agent expert-coc.*

## 1. Résumé

| Élément | Valeur |
|---|---|
| Mise à jour du jeu prise en compte | **The Clash of Titans Update (HDV 19)**, novembre 2026 (sortie annoncée le 2026-11-16) |
| HDV maximum couvert | **19** |
| Entrées dans `buildings.json` | **64** : 28 défenses (dont les 3 gardiens et les murs), 8 utilitaires (dont l'HDV), 7 ressources, 7 militaires, 8 pièges, 6 héros |
| Niveaux décrits | **1 117**, plus 16 niveaux de supercharge |
| Niveaux `verified: true` | **895 / 1 117 (80,1 %)** ; HDV ≤ 18 : 888 / 1 059 (83,9 %) ; niveaux exigeant l'HDV 19 : 7 / 58 |
| Supercharges vérifiées | 14 / 16 |

Toutes les valeurs viennent des **fichiers du client du jeu**, tels qu'extraits par un dépôt public. Une valeur `verified: false` n'est donc pas inventée. Elle n'a simplement pas pu être recoupée par une seconde source. Dans 214 cas sur 222, c'est parce que la mise à jour HDV 19 a ajouté ou modifié la valeur, et que la source de contrôle s'arrête juste avant cette mise à jour.

## 2. Sources

| # | Source | URL | Consultée | Rôle |
|---|---|---|---|---|
| 1 | ClashKingInc/ClashKingAssets : `assets/static_data/{buildings,traps,heroes,guardians,helpers,magic_items}.json`, `assets/translations/{FR,EN}.json` | https://github.com/ClashKingInc/ClashKingAssets | 2026-12-07 | **Source principale.** JSON générés par leur script `update_static.py` à partir des CSV du client (buildings.csv, townhall_levels.csv, heroes.csv…). Version : commit `996a639` (2026-11-23). Données mises à jour pour l'HDV 19 le **2026-11-15** (commit `6212ddd`), dernière modification le 2026-11-16 (`6da8ce8`). Noms FR et EN officiels repris des fichiers de traduction du jeu (clés TID). |
| 1b | Même dépôt, version antérieure à l'HDV 19 (commit `a55aa02`, 2026-10-21) et version du 2026-11-08 (`e4d9263`) | idem | 2026-12-07 | Sert à repérer les valeurs modifiées par la mise à jour HDV 19. Entre le 21/10 et le 08/11, aucune durée n'a changé. |
| 2 | chiefpansancolt/clash-of-clans-data v0.19.1 (`data/home/**`) | https://github.com/chiefpansancolt/clash-of-clans-data | 2026-12-07 | **Source de contrôle indépendante**, saisie à la main d'après le wiki. À jour au 2026-10-29, jusqu'à l'HDV 18 : elle est **antérieure à l'HDV 19**. |
| 3 | Recherches web (résumés de guides HDV 19 : clashrecord.com, coc.tools, clashclock.com, clash.ninja, cocbasedrop.com, goblinsfarm.com, gamsgo.com) | ex. https://www.clashrecord.com/blog/town-hall-19-max-levels | 2026-12-07 | Recoupement ponctuel de valeurs postérieures à l'HDV 19 (voir §4.2). |
| 4 | Recherches web sur le Pass Or : Sportskeeda (février 2026), LDShop (avril 2026), GameMarket (août 2026), guides HDV 19 (novembre 2026) | ex. https://www.sportskeeda.com/mobile-games/clash-clans-february-2026-update-prospector-ranked-mode-changes | 2026-12-07 | Réduction du Pass Or. |

Restrictions d'accès : l'environnement ne joignait que GitHub. clashofclans.fandom.com, supercell.com, reddit et les sites de guides étaient bloqués. Les sources web n'ont donc été lues **qu'au travers des résumés du moteur de recherche** : aucune note de version officielle de Supercell n'a pu être lue directement.

Sources écartées :
- Statscell/clash-of-clans-data (client 18.350.7, avril 2026) : elle ne contient que les troupes.
- Enjoyop/coc-assets (dernière version client v16, 2024) : trop ancienne.
- Xayz-X/ClashOfClans (septembre 2025) : antérieure à l'HDV 18.

## 3. Schéma produit (`buildings.json`)

Le schéma demandé est respecté. J'ai ajouté des **champs optionnels** :
- `gameId` : identifiant interne du jeu. C'est la clé stable pour régénérer les données.
- `countVerified` : `false` si le nombre d'exemplaires par HDV n'a pas été recoupé ou s'il est contesté. Le champ `notes` en donne alors la raison.
- `levels[].heroHallLevel` : pour les héros, le niveau de Hall des héros requis.
- `levels[].mergeFrom` : bâtiments consommés par une fusion. Exemple : `[{"id":"archer_tower","level":21,"count":2}]` pour la Tour multi-archères.
- `supercharge` : `{baseLevel, th, levels:[{level, seconds, costs, verified}]}`. Ce sont les niveaux de supercharge construits sur le niveau max. Ils occupent un ouvrier.
- `levels[].costs` : `{"gold"|"elixir"|"darkElixir": n}`. Pour les murs, `{"gold": n, "elixir": n, "anyOf": true}` signifie qu'on paie l'un **ou** l'autre. Les coûts proviennent de la source principale (post-HDV 19) et ne sont **pas** couverts par `verified`.

### Conventions
- `seconds` est la durée qui **mène** au niveau. Le niveau 1 correspond à la construction, qui vaut 0 pour les pièges, les héros, l'HDV 1, etc.
- **Héros et gardiens** : dans les fichiers du jeu, la durée est portée par le niveau de départ (L vers L+1). Elle a été **réalignée** sur le niveau d'arrivée. Ce réalignement a été validé : il concorde avec la source de contrôle sur 440 niveaux de héros.
- **Hôtel de Ville** : niveaux 1 à 19, avec `th = N-1` (l'amélioration vers l'HDV N se lance depuis l'HDV N-1 ; le niveau 1 a `th = 1`). Les **niveaux d'arme n'existent plus** : Supercell les a supprimés pour les HDV 12-15 (octobre 2025, presse), puis pour l'HDV 17 lors de la mise à jour HDV 19. Les fichiers du jeu le confirment : l'HDV 17 porte maintenant directement le DPS du niveau 5 de l'Artillerie infernale (60, contre 0 avant). Le niveau 17 de l'HDV porte `mergeFrom: Aigle artilleur niv. 7`. L'HDV 19 propose 3 variantes (Barbarian Hall, Archer Hall, Wizard Hall) : ce sont des choix de forme, pas des niveaux, et elles ne sont pas modélisées.
- `th` (HDV minimum) : c'est la valeur des fichiers du jeu, **relevée au premier HDV où le bâtiment apparaît dans la table de l'HDV**. Les CSV notent par exemple « HDV 1 » pour le niveau 1 des pièges, alors que la Bombe n'apparaît qu'à l'HDV 3. L'Établi de défenses est exclu de cette règle (voir §5).
- `countByTh` : nombres cumulés à partir de la table de l'HDV du jeu (`townhall_levels.csv`, quantités débloquées à chaque niveau d'HDV), recoupés avec la source de contrôle. **Il s'agit du nombre constructible avant les fusions** : l'application doit retirer les bâtiments consommés par `mergeFrom` (Canon, Tour d'archères, Tour de sorciers, Catapulte erratique, Aigle artilleur).
- `queue` : `builder` partout sauf pour les murs (`none`). Héros et gardiens : `builder`. Les sources 2026 parlent de « builder-days » pour les héros (calculateurs 2026), et un guide HDV 18 indique qu'un gardien a besoin d'un ouvrier. Je n'ai pas trouvé de source officielle là-dessus.

## 4. Vérification

### 4.1 Règle
`verified: true` si **la durée ET l'HDV requis** de la source principale sont identiques à ceux de la source de contrôle (pour les héros : durée et niveau de Hall des héros ; pour l'HDV : la durée), **ou** si la valeur (durée et coût) a été recoupée avec une source web (§4.2). Sinon, `false`. La règle est appliquée automatiquement par le script.

Contrôle de cohérence de la chaîne d'extraction : la version **pré-HDV 19** de la source principale (21/10/2026) concorde avec la source de contrôle sur **toutes** les durées, à 3 exceptions près (§5). L'extraction est donc fiable, et les écarts actuels viennent de la mise à jour HDV 19.

### 4.2 Valeurs recoupées sur le web (2e source)
| id | niveau | durée | coût | source |
|---|---|---|---|---|
| town_hall | 18 | 10 j | 20 M or | clashclock / clash.ninja : « 25 M/12 j → 20 M/10 j » |
| town_hall | 19 | 13 j | 27 M or | clashrecord, coc.tools, gamsgo (concordants) |
| spiky_tower | 1 / 2 | 15 j / 15 j 12 h | 500 000 / 510 000 ÉN | clashrecord, goblinsfarm |
| laboratory | 17 | 15 j | 30,5 M élixir | clashrecord |
| air_defense | 17 | 14 j | 28,5 M or | clashrecord |
| x_bow | 14 | 14 j | 28 M or | clashrecord |
| builders_hut | 9 | 14 j | 26 M or | clashrecord |
| firecracker_tower | 1 | 14 j 12 h | 31 M or | cocbasedrop (guide daté du 21/11/2026) |

Également concordants mais **non comptés comme vérifiés** :
- Destructeur, niveaux 6 à 10 : le web donne seulement un total (65 j), égal à la somme de nos 5 niveaux.
- Pass Or : le web indique une économie de 2 j 14 h 24 min sur l'HDV 19, soit exactement 20 %.

### 4.3 Répartition des 222 niveaux non vérifiés
- **68 niveaux nouveaux** ajoutés par la mise à jour HDV 19, absents de la source de contrôle : nouveaux niveaux 1 à 12 de la Caserne des brigades, niveaux 111 à 115 des héros, niveaux 6 à 10 du Destructeur, Autel des gardiens, niveau 2 de la Tour artificière, etc.
- **146 niveaux dont la durée a été réduite par la mise à jour HDV 19.** La valeur pré-mise à jour concordait avec la source de contrôle. Exemples : HDV 13 à 17, nombreux niveaux des HDV 12 à 18, héros (8 j → 7 j pour les niveaux de l'HDV 17). La presse confirme des baisses de coûts et de durées sur le contenu des HDV 16 à 18 (« 63 niveaux de bâtiments et de pièges »). Le diff des fichiers du jeu compte pourtant 103 niveaux de bâtiments et de pièges dont la durée change, entre l'HDV 12 et l'HDV 18. Le chiffre de presse est sans doute approximatif ; à confirmer.
- **8 désaccords réels**, listés au §5.

Par catégorie : héros 86 %, utilitaires 84 %, ressources 80 %, pièges 79 %, défenses 71 %, militaires 69 %.

## 5. Incohérences relevées

| Sujet | Source principale (jeu) | Source de contrôle | Décision |
|---|---|---|---|
| Hall des héros niv. 1 | 1 h, HDV 4 | 24 h, HDV 7 | Valeur du jeu conservée (`false`). La presse confirme qu'en mai 2026 les héros arrivent plus tôt ; la source de contrôle n'est pas à jour. |
| Bombe niv. 4 | 30 min | 40 min | Valeur du jeu conservée (`false`), identique avant et après la mise à jour. |
| Mine chercheuse niv. 3 | 12 h | 24 h | Valeur du jeu conservée (`false`). |
| Canon niv. 2, extracteur, mine d'or, caserne niv. 2-3 | HDV 2 | HDV 1 | Valeur du jeu conservée (`false`). Impact négligeable (quelques secondes). |
| Canons à l'HDV 1 | 1 | 2 | `countVerified: false`. À confirmer en jeu. |
| Tour vengeuse niv. 1 | 10 j (post-HDV 19) | 1 123 205 s (faute de frappe : +5 s) | Valeur du jeu conservée. |
| Supercharge du Monolithe | HDV 17 | HDV 18 | `false`. Le niveau 5 du Monolithe exige déjà l'HDV 18, donc la supercharge n'est accessible en pratique qu'à l'HDV 18. |
| Tour artificière | HDV requis absent (`null`) dans la source | absente | `th = 19`, déduit de la table de l'HDV (2 tours débloquées à l'HDV 19) et de la presse. Niveau 1 recoupé sur le web, niveau 2 non vérifié. |
| Établi de défenses | Niveau 1 à l'HDV 17, mais présent dans la table de l'HDV seulement à l'HDV 19 | 1 à l'HDV 18 | `countByTh = {19:1}` (jeu), `countVerified: false`. Il y en a peut-être 1 dès l'HDV 17-18, voire 2 à l'HDV 19 : à confirmer. Les modules des défenses fabriquées (3 × 3 modules × 10 niveaux, saisonniers) ne sont **pas** modélisés. |
| Aigle artilleur | Compté aux HDV 17+ | 0 aux HDV 17+ | Fusionné dans l'HDV 17 : à retirer côté application après la fusion (`mergeFrom`). |
| Cabane de B.O.B | Dès l'HDV 1 | À partir de l'HDV 10 | Elle dépend de la base des ouvriers, pas de l'HDV : `countVerified: false`. |
| Gardiens (Artilleuse, Destructeur, Bûcheur) | Aucun décompte | 1 chacun à l'HDV 18 | `countByTh = {18:1, 19:1}` (le 19 n'est pas confirmé, il y a un Autel des gardiens à l'HDV 19). Combien de gardiens peut-on avoir en même temps ? **Inconnu.** Seul le Destructeur reçoit des niveaux à l'HDV 19. |
| Héros, niveaux bas | Roi des barbares niv. 1 à l'HDV 4, niv. 2 à 10 à l'HDV 7 | - | Valeur du jeu conservée. Le Hall des héros niv. 1 est disponible dès l'HDV 4. |
| Coûts | 66 niveaux « vérifiés » ont un coût différent de la source de contrôle | - | 52 d'entre eux sont des baisses de coût de la mise à jour HDV 19 sans changement de durée (ex. Tour runique niv. 4 : 27 M → 17 M). Les 14 autres étaient déjà en désaccord avant la mise à jour : Tour de l'enfer niv. 5, Piège tornade niv. 1, Roi des barbares niv. 83 à 89 (écarts de 5 000 à 15 000 ÉN), Grand gardien niv. 76 à 80. Les coûts suivent le jeu actuel et ne sont pas comptés dans `verified`. |

## 6. `bonuses.json`
- **Pass Or** : 20 % de réduction sur les durées et les coûts (ouvriers et labo), `verified: true`. Cinq sources secondaires concordantes de février à novembre 2026 ; la plus récente est un guide HDV 19 de novembre 2026 qui donne exactement 20 % sur l'HDV 19. Depuis le « Pass Or 2.0 » (février 2026), la réduction est **progressive** au cours de la saison (10 %, 15 %, 20 %), avec des seuils modifiés en mars et en avril 2026. Le détail de la progression est `verified: false`. Aucune source officielle Supercell n'a pu être lue.
- **Potion de l'ouvrier** : x10 pendant 1 h, soit 9 h gagnées par ouvrier occupé. Elle n'affecte pas l'apprenti. `verified: true` : constantes du jeu, texte FR du jeu et source de contrôle.
- **Livre des bâtiments, Livre des héros, Livre universel** : effet tiré du texte FR officiel du jeu, `verified: true`. **Marteau de construction** : source de contrôle seulement, `false`.
- **Apprenti ouvrier** : niveaux 1 à 8 (HDV 10 à 14), une fois par jour, 1 h de travail à N× la vitesse. Les niveaux et HDV sont recoupés entre les 2 sources. Lire « N heures gagnées par jour » est une **interprétation** usuelle, non officielle.
- **maxBuilders = 6** : 5 cabanes d'ouvrier et la Cabane de B.O.B.

## 6 bis. `research.json` (laboratoire et familiers, ajouté le 2026-12-07)
- **84 recherches** : 19 troupes, 13 troupes noires, 11 sorts, 8 sorts noirs, 9 engins de siège, 12 brigades (HDV 19), 12 familiers ; **722 niveaux, 428 vérifiés (59,3 %)**. Script : `scripts/build-research-data.py`.
- **Décalage des durées** : dans `troops.json`, `spells.json` et `pets.json`, `upgrade_time` du niveau L est la durée L → L+1 (le dernier niveau vaut 0), comme pour les héros. Réaligné et contrôlé : Barbare niv. 3 = 1 h, Sort de foudre niv. 2 = 2 h, L.A.S.S.I niv. 2 = 1 j, identiques dans la source de contrôle. Le HDV requis (`required_townhall`), lui, n'est pas décalé.
- **Niveau 1** = déblocage par la caserne, l'usine de sorts, l'atelier, la caserne des brigades ou la maison des familiers (amélioration d'un bâtiment, déjà comptée dans `buildings.json`) : 0 s, pas de recherche. HDV de déblocage = premier HDV où ce bâtiment atteint le niveau demandé.
- **Exclus** : super troupes (boost temporaire), troupes et sorts saisonniers ou d'événement (aucune durée), base des ouvriers.
- **Non vérifié** : la mise à jour HDV 19 a réduit beaucoup de durées des HDV précédents (ex. Cyclope niv. 4 : 15 j avant, 11 j 12 h après) ; la source de contrôle est antérieure, d'où le taux plus bas. Barbare niv. 2 : 0 s dans les fichiers actuels contre 30 min avant (écart négligeable, non recoupé).
- **Brigades** : nouveauté de l'HDV 19 (caserne des brigades débloquée à l'HDV 8, une brigade par HDV jusqu'à l'HDV 19 ; niveaux 2 et 3 au laboratoire 17, HDV 19). Absentes de la source de contrôle ; existence et règles confirmées par la presse (destructoid.com, cocbasedrop.com, novembre 2026).
- **Limite du moteur** : une recherche est supposée possible dès que l'HDV la débloque ; le niveau actuel du laboratoire ou de la maison des familiers n'est pas encore attendu. L'assistant du labo, les potions et livres de recherche ne sont pas comptés.

## 7. Non couvert
- Les modules des défenses fabriquées, les équipements du Forgeron (sans minuteur, payés en minerai), les gear-ups (maître ouvrier), la base des ouvriers et la capitale de clan.
- Les événements temporaires (Hammer Jam, etc.).
- Les **mises à jour d'équilibrage postérieures au 2026-11-16** : la source principale n'a pas été retouchée depuis. Aucune n'a été trouvée, mais je n'ai pas pu le vérifier sur le site de Supercell.

## 8. À refaire à chaque mise à jour du jeu
1. Attendre que ClashKingInc/ClashKingAssets publie un commit « update static data » postérieur à la mise à jour, et noter son hash et sa date.
2. Lancer `scripts/build-game-data.py` (commande en tête du script), avec la dernière version de chiefpansancolt/clash-of-clans-data comme source de contrôle.
3. Lire les avertissements `bâtiment inconnu` et compléter `ID_MAP` (id, catégorie, file) pour chaque nouveau bâtiment ou gardien. Mettre à jour `COUNT_NOTES` et `COUNT_FALLBACK` si besoin.
4. Faire le diff avec la version précédente de la source principale pour lister les valeurs modifiées, puis recouper les valeurs clés sur le web (nouvel HDV, nouveaux bâtiments, niveaux max) et les ajouter à `CORROBORATIONS`. Comme la source de contrôle arrive en général des semaines après une mise à jour, le taux de vérification baisse temporairement : c'est normal.
5. Revérifier le Pass Or, la Potion de l'ouvrier et l'Apprenti dans `bonuses.json`. Vérifier aussi que les héros et gardiens occupent toujours un ouvrier.
6. Mettre à jour `meta.json` : `dataVersion`, `gameUpdate`, `maxTownHall`, `updatedAt`, `sources[].consultedAt` et commits.
7. Valider les fichiers : `python3 -c "import json;[json.load(open(f'data/game/{f}.json')) for f in ('meta','buildings','bonuses')]"`.
