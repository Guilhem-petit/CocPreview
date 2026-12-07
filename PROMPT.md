# Mission
Construis de A à Z le site du Projet HG : un site de coaching sportif (musculation +
running) qui aide les gens à se remettre en forme. Le site oriente chaque visiteur vers
le programme adapté à son profil, puis l'amène à acheter un guide ou à réserver un coaching.

Avant toute chose, lis AGENTS.md et les agents de .claude/agents/. Respecte leurs règles.
Ne me pose de question que si tu es vraiment bloqué. Sinon, fais le choix le plus
raisonnable et note-le dans ETAT_PROJET.md, dans la section "Choix faits".
Ne pousse pas sur GitHub : je le ferai moi-même.

# PHASE 0 — Outillage (à faire avant le site)

## 0.1 Ressources GitHub à installer et à utiliser
Installe ces ressources dans le projet (dans .claude/skills/ quand ce sont des skills),
lis leurs README et SKILL.md, puis note dans AGENTS.md quel agent utilise quoi.
Si une installation échoue, note-le dans ETAT_PROJET.md et continue avec le reste.
Ce sont des outils de développement : le site publié reste en HTML/CSS/JS vanilla,
sans dépendance.

### Design (ordre de priorité en cas de conflit : DESIGN.md > anti-slop > les autres)
- UI UX Pro Max : https://github.com/nextlevelbuilder/ui-ux-pro-max-skill
  Installation : npm install -g ui-ux-pro-max-cli puis uipro init --ai claude
  → designer-ui s'en sert au départ pour générer le design system du site (pattern
    de page, palette, typographies, placement des boutons d'action)
- Awesome DESIGN.md : https://github.com/voltagent/awesome-design-md
  → designer-ui choisit dans design-md/ un DESIGN.md de style sportif et énergique,
    le fusionne avec le design system de UI UX Pro Max et avec notre charte (fond
    sombre, accent vif), puis l'enregistre comme DESIGN.md à la racine. Ce fichier est
    la référence visuelle unique pour tous les agents.
- Taste Skill : https://github.com/leonxlnx/taste-skill
  Installation : npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend"
  → designer-ui et dev-frontend l'utilisent pour construire et finir chaque page
- Anti-slop : https://github.com/miqdadbadjuber/anti-slop
  Installation : npx antislop-ai (installe les skills pour Claude Code, dans ce projet)
  → filtre appliqué par tous les agents : interface, textes (copywriting),
    accessibilité et affichage mobile. Il enlève le rendu "généré par IA" ; la
    direction artistique, elle, vient de DESIGN.md.
- Canvas Design : https://github.com/ComposioHQ/awesome-claude-skills/tree/master/canvas-design
  (copie le dossier canvas-design dans .claude/skills/)
  → designer-ui crée les visuels statiques en PNG/PDF : couvertures des guides Sèche
    et Prise de masse, visuels des 4 profils, image de partage Open Graph
- Image-to-Code : [COLLE ICI L'URL DU DÉPÔT]
  → dev-frontend l'utilise quand je fournis une capture ou une maquette à reproduire

### Qualité, tests et audit
- Web Design Guidelines (Vercel) :
  https://github.com/vercel-labs/agent-skills/blob/main/skills/web-design-guidelines/SKILL.md
  → qa-testeur audite l'UI, l'accessibilité et l'UX après chaque page
- Playwright CLI : https://github.com/microsoft/playwright-cli
  Installation : npm install -g @playwright/cli@latest puis playwright-cli install --skills
  → qa-testeur ouvre le site dans un vrai navigateur, teste le QCM, les liens et le
    formulaire, et fait des captures en 375, 768 et 1280 px

### SEO et marketing
- SEO Audit : https://github.com/coreyhaines31/marketingskills/blob/main/skills/seo-audit/SKILL.md
- AI SEO : https://github.com/coreyhaines31/marketingskills/blob/main/skills/ai-seo/SKILL.md
  (copie les dossiers skills/seo-audit et skills/ai-seo dans .claude/skills/)
  → seo-marketing fait l'audit SEO technique et on-page de chaque page, et optimise le
    site pour être cité par les IA (ChatGPT, Perplexity, AI Overviews) : FAQ
    structurées, données structurées schema.org, llms.txt si c'est pertinent

### Productivité des agents
- Caveman : https://github.com/juliusbrussee/caveman
  Installation : npx @caveman-ai/cli@latest (lis le README pour activer ou désactiver
  chacune de ses parties)
  → réduit les tokens consommés par les agents. À utiliser UNIQUEMENT pour les
    échanges internes entre agents et pour la lecture de fichiers. Le contenu du site,
    ETAT_PROJET.md, CAHIER_DES_CHARGES.md, les rapports et tes messages pour moi
    restent en français normal et soigné.
- Find Skills : https://github.com/vercel-labs/skills/blob/main/skills/find-skills/SKILL.md
  Installation : npx skills add https://github.com/vercel-labs/skills --skill find-skills
  → chef-de-projet s'en sert quand une tâche n'est couverte par aucun outil. Il ne
    l'installe jamais sans l'avoir noté dans ETAT_PROJET.md avec la raison.
- Diagram Design : https://github.com/cathrynlavery/diagram-design
  Installation : npx skills add cathrynlavery/diagram-design
  → chef-de-projet produit et tient à jour dans docs/ : le schéma d'architecture du
    site, le parcours utilisateur (accueil → QCM → résultat → achat) et le schéma de
    l'équipe d'agents. Ces schémas sont aussi affichés dans le tableau de bord.

### Économie de contexte
Ne charge un skill que quand la tâche en cours en a besoin. Ne charge jamais tous
les skills d'un coup.

## 0.2 Barre de consommation de tokens (status line Claude Code)
Crée une status line Claude Code (script .claude/statusline.sh ou .js, déclaré dans
.claude/settings.json) qui affiche en permanence deux barres :
  Jour    [███████░░░░░] 58 %  120k / 200k tokens — reste 80k
  Semaine [███░░░░░░░░░] 24 %  340k / 1,4M tokens — reste 1,06M
- Consulte d'abord la documentation officielle de la status line de Claude Code pour
  savoir quelles données elle reçoit. Si elle fournit les limites réelles de mon
  forfait (pourcentage utilisé sur la journée ou la semaine), utilise-les en priorité.
- Sinon, calcule les tokens consommés (entrée + sortie + cache) à partir des
  journaux locaux de Claude Code (~/.claude/projects/**/*.jsonl), par jour et par
  semaine (du lundi au dimanche, fuseau Europe/Paris). Compare-les à un budget que je
  peux modifier dans .claude/token-budget.json ({ "jour": 200000, "semaine": 1400000 }).
- Couleur verte sous 60 %, orange de 60 à 85 %, rouge au-delà.
- Ajoute aussi le modèle utilisé et le nom de l'agent actif s'il est connu.
- Le script doit rester rapide (moins de 300 ms) : mets les totaux en cache.

## 0.3 Effort des agents adapté à la charge de travail
Le nombre de tokens et la rapidité de chaque agent doivent varier selon la difficulté
de sa tâche. Mets en place ce système :
- Chaque agent garde dans son frontmatter un modèle par défaut raisonnable
  (vérifie dans la doc de Claude Code les champs supportés : model, et effort s'il existe).
- Avant chaque délégation, chef-de-projet classe la tâche et choisit le modèle et
  l'effort de l'appel :
    S (petite correction, renommage, texte court) → modèle rapide (haiku), effort faible
    M (une page, un composant, un jeu de données) → sonnet, effort moyen
    L (architecture, logique du QCM, refonte, bug difficile) → opus, effort élevé
- Si un agent échoue deux fois sur la même tâche, chef-de-projet la reclasse au
  niveau supérieur.
- Écris cette grille dans AGENTS.md et dans .claude/agents/chef-de-projet.md.

## 0.4 Tableau de bord d'activité des agents
Crée une interface locale outils/dashboard/index.html (hors du site public, à ne
jamais lier depuis le site) qui montre :
- Chaque agent sous forme de carte : statut (actif / en attente / inactif), tâche en
  cours, niveau S/M/L, modèle utilisé, nombre de tâches terminées, tokens consommés,
  heure de sa dernière activité
- Une frise chronologique des délégations (quel agent, quand, durée)
- La barre d'avancement global du projet (fonctionnalités faites / total, lue dans
  ETAT_PROJET.md) et la consommation de tokens du jour et de la semaine
- Les schémas de docs/ (architecture, parcours utilisateur, équipe d'agents)
- Un rafraîchissement automatique toutes les 5 secondes
Alimentation des données : utilise les hooks de Claude Code (vérifie les noms exacts
des événements dans la doc, ex. PreToolUse sur l'outil de sous-agent, SubagentStop,
Stop) pour écrire chaque début et chaque fin de tâche d'agent dans
outils/dashboard/activity.json (agent, tâche, niveau, modèle, début, fin, tokens).
Lancement : python3 -m http.server 8000, puis http://localhost:8000/outils/dashboard/
Même style que le site, en version sobre.

## 0.5 Rapport d'état à chaque commit
À chaque commit, sans exception, mets à jour et inclus dans le commit :
- ETAT_PROJET.md, qui contient :
  • la date et un résumé du commit
  • une barre d'avancement globale (en %)
  • ✅ Fonctionnalités terminées (avec la page et les fichiers concernés)
  • 🚧 En cours
  • ⏳ Reste à faire, par ordre de priorité
  • 🐞 Bugs connus
  • 📝 Choix faits sans me demander
  • 🔁 Placeholders à remplacer (prix, liens, images, témoignages)
- CAHIER_DES_CHARGES.md : le cahier des charges complet et à jour (contexte, cible,
  objectifs, liste des fonctionnalités avec leurs critères d'acceptation, contraintes
  techniques, charte graphique, règles de contenu, outils utilisés, planning par
  phases). Il part de ce prompt et évolue avec les décisions prises.
Pour le garantir, crée un hook git (.githooks/pre-commit, activé avec
git config core.hooksPath .githooks) qui refuse le commit si ETAT_PROJET.md n'est
pas dans les fichiers modifiés. Ajoute cette règle dans AGENTS.md.

Fais un commit "chore: outillage, agents, status line et tableau de bord" à la fin de
la phase 0.

# PHASE 1 — Construction du site

## Méthode de travail
Délègue chaque étape au sous-agent correspondant, avec le niveau S/M/L choisi :
1. chef-de-projet → découpe le travail, remplit "Reste à faire" dans
   ETAT_PROJET.md et crée les schémas avec Diagram Design
2. coach-expert → écrit tout le contenu sportif dans js/data/
3. designer-ui → crée DESIGN.md (UI UX Pro Max + Awesome DESIGN.md), écrit
   css/style.css et la structure des pages avec Taste Skill, puis crée les visuels
   avec Canvas Design
4. dev-frontend → écrit le HTML et le JavaScript avec Taste Skill, en respectant
   DESIGN.md et anti-slop
5. seo-marketing → rédige les textes (passés au filtre anti-slop copywriting), puis
   lance SEO Audit et AI SEO
6. qa-testeur → audite avec Web Design Guidelines et anti-slop, teste avec
   Playwright CLI ; dev-frontend corrige chaque point bloquant ; recommence jusqu'à
   ce qu'il n'y ait plus rien de bloquant
Fais un commit après chaque étape (message en français, ex. "feat: ajoute le QCM").

## Le site
Langue : français, avec tutoiement. Ton : motivant, direct, bienveillant, sans jargon.
Public : des débutants qui reprennent le sport ET des sportifs confirmés qui veulent performer.
Point fort de la marque, à mettre en avant partout : l'adaptation de l'entraînement à son sport.

### Pages
1. Accueil (index.html)
   - Hero avec une accroche forte et un bouton "Trouve ton profil" vers le QCM
   - Les 4 profils d'athlète en cartes
   - Un bloc "Adapte ton entraînement à ton sport", le plus visible de la page
   - Un aperçu des guides et du coaching explosivité, des témoignages (placeholders),
     une FAQ et le footer

2. QCM "Quel athlète es-tu ?" (pages/quiz.html), c'est la fonctionnalité centrale
   - 8 à 12 questions à choix : objectif, niveau, fréquence, sport pratiqué, matériel,
     raideurs/douleurs, préférence pour l'effort court ou long…
   - Un score qui classe l'utilisateur dans l'un de ces 4 profils : Hybride (force +
     endurance), Mobilité, Force, Endurance
   - Une barre de progression et un bouton retour
   - Un résultat avec la description du profil, ses points forts, ses axes de
     progression, le programme et le guide recommandés, et un bouton d'action
   - Le résultat est enregistré dans localStorage (dans un try/catch)

3. Morpho-anatomie (pages/morpho.html)
   - Explique pourquoi adapter les exercices à sa morphologie (longueur des fémurs, des
     bras et du buste, mobilité des hanches, épaules et chevilles)
   - Un outil interactif : l'utilisateur indique sa morphologie et le site affiche des
     variantes adaptées pour le squat, le soulevé de terre, le développé couché et les
     tractions, avec une courte explication pour chacune

4. Guides (pages/guides.html)
   - Guide Sèche et Guide Prise de masse, avec leurs couvertures (Canvas Design)
   - Pour chacun : à qui il s'adresse, son contenu, sa durée, son prix (placeholder) et
     un bouton d'achat (lien fictif)

5. Coaching Explosivité (pages/explosivite.html)
   - Produire sa force au bon moment (le "moment X" : départ de sprint, saut,
     changement de direction, plongeon)
   - Un volet en salle (pliométrie, exercices balistiques, vitesse sous charge) et un
     volet hors salle (sprint, piscine, terrain), avec une séance type pour chacun
   - Un bouton "Réserver un coaching"

6. Adaptation à ton sport (pages/sports.html), à METTRE EN AVANT
   - Un bandeau ou un bouton qui y mène depuis toutes les pages
   - L'utilisateur choisit son sport : running, football, rugby, natation, basket,
     sports de combat, tennis, autre
   - Pour chaque sport : les qualités physiques prioritaires, les erreurs fréquentes et
     une semaine type qui combine musculation et pratique

7. Contact / Réservation (pages/contact.html)
   - Un formulaire (nom, email, sport, objectif, message) validé côté client
   - Pas de backend : un message de confirmation s'affiche après l'envoi

## Contraintes techniques
- HTML5 + CSS3 + JavaScript vanilla pour le site : aucun framework, aucune dépendance,
  aucun CDN
- Arborescence : index.html, pages/, css/, js/, js/data/, assets/img/ pour le site ;
  outils/ pour les outils internes ; docs/ pour les schémas
- Le contenu (questions, profils, sports, variantes morpho) va dans js/data/*.js, sous
  forme d'objets faciles à modifier sans toucher à la logique
- Mobile-first, avec un menu fixe et un burger accessible au clavier
- Accessibilité au niveau WCAG AA : contrastes, attributs alt, labels, focus visible
- Le code est commenté en français et chaque fichier est complet (jamais de "..." ni
  de "à compléter")

## Design
- Respecte DESIGN.md, Taste Skill et anti-slop
- Style sportif et énergique : fond sombre, une seule couleur d'accent vive (orange ou
  vert électrique), titres en typographie grasse
- Images : uniquement des photos libres de droits ou des visuels créés avec Canvas
  Design, stockés dans assets/img/ ; sinon un emplacement nommé
  (ex. <!-- IMAGE : athlète en sprint -->). Aucune image chargée depuis un autre site.
- Animations légères, désactivées si prefers-reduced-motion est actif

## Règles de contenu
- Tout le contenu est original : ne copie aucun site existant
- Un avertissement santé (consulter un médecin avant de reprendre le sport, surtout en
  cas de douleur ou d'antécédents) figure dans le footer et sur la page du QCM
- Aucune promesse chiffrée, aucun conseil médical, aucun dosage de compléments
- Les prix, témoignages et liens d'achat sont des placeholders clairement identifiables
  (ex. PRIX_GUIDE_SECHE)

# Vérification finale
- qa-testeur teste toutes les pages avec Playwright CLI (375 / 768 / 1280 px) : aucune
  erreur dans la console, tous les liens internes fonctionnent, le QCM renvoie un
  profil quelles que soient les réponses, le formulaire refuse un email invalide
- seo-marketing livre le rapport final de SEO Audit et d'AI SEO
- Vérifie que la status line s'affiche et que le tableau de bord se met à jour
- Mets à jour README.md : comment lancer le site, le tableau de bord, modifier le
  contenu et régler le budget de tokens

# À la fin, donne-moi
1. L'arborescence finale
2. Le dernier rapport de qa-testeur, avec les captures Playwright
3. Le rapport SEO final
4. Le lien local du tableau de bord
5. Ce qui reste à faire (copié de ETAT_PROJET.md)
