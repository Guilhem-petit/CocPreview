# Entraîner le détecteur propre à Clash Progress

Le site sait déjà **utiliser** un détecteur maison (`VISION_PROVIDER=detecteur` ou `hybride`).
Ce dossier sert à le **fabriquer** à partir des captures que les joueurs ont vérifiées et
données (bouton « Envoyer ma capture vérifiée », avec leur accord explicite).

## Le principe

1. Le joueur analyse sa capture (Claude au début, puis le détecteur), corrige les erreurs dans la
   vérification et, s'il le souhaite, envoie sa capture vérifiée.
2. Chaque capture devient des exemples d'entraînement :
   - **capture complète** (tout vérifié ou écarté, rien ajouté à la main) → apprend à **repérer**
     les bâtiments (boîtes + type) ;
   - **chaque bâtiment vérifié avec son niveau** → apprend à **lire le niveau** (découpe du bâtiment).
3. On entraîne deux réseaux, on mesure leur fiabilité sur des captures jamais vues, on calibre
   les scores, puis on branche le paquet sur le site.

Deux scores restent distincts : le détecteur donne la confiance sur le **type**, le lecteur de
niveaux la confiance sur le **niveau**.

## Avant les premières analyses payantes (ton serveur personnel)

Dans `.env.local`, ajoute `ARCHIVER_ANALYSES=1` : chaque analyse de Claude est alors archivée dans
`.data/dataset/analyses/` (capture, sortie brute, coût). Même si tu ne vérifies pas tout, rien de
ce que tu as payé n'est perdu. Ensuite, pour chaque capture :

1. vérifie les bâtiments ; si un cadre est mal placé, « Ajuste-le » ; pour un bâtiment oublié,
   « Ajouter » puis trace son cadre ;
2. en bas, coche l'accord et « Envoyer ma capture vérifiée ».

Pour mesurer Claude gratuitement (ses analyses archivées comparées à tes corrections) :

```bash
npm run eval -- --source archives
```

## Étapes

### 1. Exporter les contributions (sur le serveur)

```bash
npx tsx scripts/exporter-dataset.ts --avec-analyses-brutes
```

`--avec-analyses-brutes` ajoute aussi les analyses archivées que tu n'as pas vérifiées (seulement
les lectures sûres, et jamais dans la part de validation).

Crée `entrainement/donnees/` (ignoré par git). Compresse ce dossier pour l'envoyer sur Colab.

### 2. Entraîner (Google Colab, GPU gratuit)

Dans un carnet Colab avec un GPU (Exécution → Modifier le type d'exécution → GPU) :

```bash
pip install ultralytics onnx onnxslim
unzip donnees.zip -d entrainement/
python entrainer.py --donnees entrainement/donnees --sortie modeles/detecteur
```

Compte de 1 à 3 heures selon le volume. Le script s'arrête s'il n'y a pas d'images de
validation : il n'écrit jamais de mesure calculée sur les images d'entraînement.

### 3. Installer le paquet sur le serveur

```bash
npm install onnxruntime-node
```

Copie le dossier `modeles/detecteur/` (modele.json, detection.onnx, niveaux.onnx), puis dans
`.env.local` : `VISION_PROVIDER=hybride` (le détecteur d'abord, Claude sur ses doutes) et
redémarre le site.

### 4. Mesurer et calibrer

Place quelques captures vérifiées **jamais utilisées pour l'entraînement** dans `eval/captures/`
(voir `eval/README.md`), puis :

```bash
npm run eval -- --fournisseur detecteur --ecrire
```

Les scores affichés aux joueurs ne deviennent « calibrés » que lorsque chaque tranche de score
compte au moins 30 exemples vérifiés.

## Combien de captures faut-il ?

Ordres de grandeur, à confirmer par la mesure :

- **Repérer les bâtiments** : quelques centaines de captures complètes, réparties sur les HDV.
- **Lire les niveaux** : c'est le plus long. Il y a des centaines de couples (bâtiment, niveau),
  et il faut une vingtaine d'exemples de chacun. Les niveaux rares resteront longtemps « à
  renseigner » : le détecteur ne les devine pas, il laisse la main au joueur (ou à Claude en
  mode hybride).

C'est pour cela que le mode **hybride** est le bon point de départ : le détecteur prend ce qu'il
sait faire, Claude complète le reste, et chaque correction du joueur enrichit l'entraînement suivant.
