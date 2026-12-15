# Mettre Clash Progress en ligne

Ce guide part de zéro : héberger le site, lui donner un nom de domaine, activer les
publicités, suivre la fréquentation, puis préparer la promotion. Compte une heure pour la
mise en ligne. La validation AdSense prend ensuite de quelques jours à quelques semaines.

Le site est livré avec un `Dockerfile` : n'importe quel hébergeur capable de lancer une image
Docker convient, à une condition. Il faut un **disque persistant** monté sur `/data`, car les
comptes, les villages enregistrés et les statistiques y sont stockés (SQLite, un seul fichier).

## 1. Choisir l'hébergeur

| Option | Prix indicatif | Pour qui |
|---|---|---|
| **Railway** (recommandé) | ~5 $/mois (formule Hobby, volume compris dans l'usage) | Le plus simple : relié à GitHub, HTTPS et domaine en quelques clics |
| Fly.io | quelques $/mois | Équivalent, un peu plus technique (ligne de commande) |
| Un petit serveur (VPS) | ~4–6 €/mois | Le moins cher, mais tu gères les mises à jour et les sauvegardes |

Les prix changent : vérifie-les sur le site de l'hébergeur avant de t'engager.

### Railway, pas à pas

1. Crée un compte sur railway.com et relie ton compte GitHub.
2. **New Project → Deploy from GitHub repo** → choisis `cocpreview`. Railway détecte le
   `Dockerfile` tout seul. Dans les réglages du service, choisis la branche à déployer
   (celle qui contient la dernière version du site).
3. **Ajoute un volume** au service (clic droit sur le service → *Attach volume*), point de
   montage : `/data`.
4. Le site tourne sous un utilisateur sans droits d'administration, alors que Railway monte
   ses volumes en administrateur. Ajoute donc la variable `RAILWAY_RUN_UID=0`, sinon les
   comptes ne pourront pas être enregistrés.
5. Dans **Variables**, ajoute au minimum :

   | Variable | Valeur |
   |---|---|
   | `SITE_URL` | `https://ton-domaine.fr` (sans barre finale) |
   | `ADMIN_CODE` | un code long et aléatoire (voir plus bas) |
   | `EDITEUR` | ton pseudonyme, ou « Particulier (site non professionnel) » |
   | `CONTACT` | une adresse e-mail dédiée au site |
   | `HEBERGEUR` | nom, adresse et téléphone de l'hébergeur, copiés depuis ses mentions légales |

   Les autres variables sont décrites dans `.env.example`. Ne mets **jamais** de clé dans le
   dépôt GitHub : uniquement dans l'interface de l'hébergeur.
6. **Settings → Networking → Generate domain** te donne une adresse provisoire en
   `.up.railway.app` pour vérifier que tout fonctionne.

**Pièges rencontrés lors de la première mise en ligne (2026-12-15)** :

- Railway garde chaque changement « en attente » (*Staged*) : il faut cliquer sur **Deploy** à
  côté du compteur pour l'appliquer. « Redeploy » sur un ancien déploiement relance l'ancienne
  configuration.
- Une variable peut exister avec une valeur vide (`<empty string>`) : vérifie chaque valeur avec
  l'icône en forme d'œil.
- Les variables se mettent dans l'onglet **Variables du service** CocPreview, pas dans les
  *Shared Variables* du projet.
- Le Dockerfile ne doit pas contenir d'instruction `VOLUME` : Railway la refuse.
- La région se choisit dans **Settings → Regions & Replicas** ; garde **1** réplique (la base
  SQLite ne se partage pas entre plusieurs copies).

Pour générer `ADMIN_CODE` (au moins 16 caractères), sur ton ordinateur :

```bash
openssl rand -base64 24
```

Garde-le dans un gestionnaire de mots de passe : c'est lui qui ouvre `/admin`.

### Import par tag joueur

Le jeton de l'API officielle Clash of Clans est lié à une adresse IP fixe. La plupart des
hébergeurs changent d'adresse IP sortante d'un redémarrage à l'autre. Sans IP fixe, laisse
`COC_API_TOKEN` vide : l'option « tag joueur » disparaît simplement du site, la saisie des
bâtiments fonctionne normalement. Pour l'activer plus tard, il faut une IP sortante fixe (une
option payante chez certains hébergeurs) ou un relais déclaré dans `COC_API_BASE`.

## 2. Le nom de domaine

- Achète-le chez un registraire classique (OVH, Gandi, Cloudflare…), environ 10 €/an pour
  un `.fr` ou un `.com`.
- **N'y mets pas de marque de Supercell** (« clashofclans », « coc », « supercell »…) : la
  politique des contenus de fans de Supercell l'interdit. Préfère un nom à toi.
- Dans Railway : **Settings → Networking → Custom domain**, saisis ton domaine, puis crée chez
  le registraire l'enregistrement DNS qu'il indique. Le HTTPS s'active tout seul.
- Mets ensuite `SITE_URL` à jour avec l'adresse définitive.

**Chez IONOS** (cas réel, `clash-progress.fr`) : IONOS ne permet pas de faire pointer la racine du
domaine vers Railway. Le site est donc servi sur `www.clash-progress.fr` :

1. Railway → *Custom Domain* → `www.clash-progress.fr` ; Railway donne un CNAME et un TXT.
2. IONOS → *Domaines & SSL* → le domaine → *DNS* → ajouter le CNAME `www` et le TXT
   `_railway-verify.www` (sans rien supprimer : les lignes « Mail » et « Default Site » restent).
3. IONOS → *Modifier le type d'utilisation* → *Rediriger le domaine* → destination
   `https://www.clash-progress.fr`, **redirection HTTP**, et **décocher** « Configurer également
   pour les sous-domaines www » (sinon le `www` serait redirigé vers lui-même).
4. Attribuer le certificat SSL gratuit d'IONOS à `clash-progress.fr` (sinon « Non sécurisé » sur
   l'adresse sans `www`).
5. `SITE_URL=https://www.clash-progress.fr`, puis **Deploy**.

## 3. Les publicités (Google AdSense)

1. Crée un compte sur adsense.google.com avec l'adresse de ton site. Il faut avoir 18 ans,
   ou passer par le compte d'un parent.
2. Récupère ton identifiant éditeur (`ca-pub-…`) et mets-le dans `ADSENSE_CLIENT`. Au
   redéploiement, le site ajoute automatiquement :
   - le script AdSense ;
   - la balise `google-adsense-account` qui permet à Google de valider le site ;
   - le fichier `/ads.txt`.
3. **Message de consentement (obligatoire en Europe)** : dans AdSense, *Confidentialité et
   messages → RGPD*, crée un message pour ton site et publie-le. C'est la plateforme de
   consentement certifiée de Google. Sans plateforme certifiée, Google restreint fortement les
   annonces montrées aux visiteurs européens. C'est aussi elle qui affiche la bannière de
   consentement : le site n'en a pas d'autre.
4. Demande la validation du site. Google refuse souvent les sites jugés trop pauvres en
   contenu : laisse en place les sections « Comment ça marche », les conseils et la FAQ de
   l'accueil.
5. Une fois le site accepté, crée deux blocs d'annonces de type *Display*, au format
   responsive (*Annonces → Par bloc d'annonces*). Mets leurs identifiants dans
   `ADSENSE_SLOT_ACCUEIL` et `ADSENSE_SLOT_RESULTATS`.

Les annonces s'affichent sous l'outil sur l'accueil et sous les résultats, avec la mention
« Publicité ». Aucune n'interrompt la saisie.

Texte de référence : la [politique des contenus de fans de Supercell](https://supercell.com/en/fan-content-policy/)
autorise la publicité sur un site de fan gratuit et non officiel. Sa formulation a varié au
fil des années. En cas de doute, une question à Supercell permet d'avoir une réponse écrite.

## 4. Voir la fréquentation : `/admin`

Rends-toi sur `https://ton-domaine.fr/admin` et saisis `ADMIN_CODE`. Le tableau de bord
montre, sur 30 jours :

- les visiteurs uniques par jour et les pages vues ;
- les sources (Google, Reddit, Discord, accès direct…) et les appareils ;
- les HDV choisis, les simulations menées jusqu'aux résultats, les exports et les imports par tag ;
- les comptes créés et les HDV des villages enregistrés.

La mesure est faite par le site lui-même, sans cookie et sans conserver d'adresse IP. Elle
respecte « Do Not Track » et ignore les robots. Elle ne montre que des totaux, jamais le
détail d'un joueur.

## 5. Être trouvé par Google

1. Ouvre search.google.com/search-console et ajoute une propriété *Domaine* (validation par
   un enregistrement DNS chez le registraire).
2. Soumets le plan du site : `https://ton-domaine.fr/sitemap.xml`.
3. `robots.txt` est déjà en place et exclut `/admin` et `/api/`.

## 6. Préparer la campagne de promotion

Ajoute `?utm_source=…` à chaque lien que tu publies, pour savoir dans `/admin` ce qui
rapporte des visiteurs :

```
https://ton-domaine.fr/?utm_source=reddit
https://ton-domaine.fr/?utm_source=discord
https://ton-domaine.fr/?utm_source=tiktok
https://ton-domaine.fr/?utm_source=youtube
```

## 7. Sauvegardes et mises à jour

- Toutes les données tiennent dans `/data/clash-progress.db`. Active les sauvegardes du volume
  chez l'hébergeur s'il en propose, ou copie ce fichier de temps en temps.
- Chaque nouveau commit sur la branche déployée relance une construction et une mise en ligne
  automatiques.
- L'analyse de capture reste en pause (`ANALYSE_IMAGE` vide) : aucune clé Anthropic n'est
  nécessaire en production.

## Tester l'image chez soi (facultatif)

```bash
docker build -t clash-progress .
```

```bash
docker run -p 3000:3000 -v clash-data:/data -e ADMIN_CODE=un-code-de-test-assez-long clash-progress
```

Le site est alors sur http://localhost:3000.
