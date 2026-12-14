# Motamii Studio

Motamii Studio est un éditeur visuel en blocs destiné à une équipe, pour produire des fichiers de code sans devoir tout écrire à la main.

## Service IA sécurisé

Les blocs IA utilisent `/api/ai`, une fonction Vercel côté serveur. Les demandes exigent une session Supabase valide et sont limitées à 5 requêtes par minute et 30 par jour par utilisateur via Upstash. Le modèle et la clé AI Gateway restent côté serveur. Le service reste désactivé tant que ses variables privées ne sont pas configurées. Ne place jamais de mot de passe, de donnée personnelle ou de clé secrète dans une consigne IA. La configuration est décrite dans [docs/AI_SETUP.md](docs/AI_SETUP.md).

## Exécution dans l'éditeur

`src/engine/editorRuntime.js` convertit les blocs visuels en instructions du runtime commun. Les conditions, répétitions, variables, attentes et sorties texte sont exécutées dans l'ordre, y compris à plusieurs niveaux d'imbrication. Les blocs non pris en charge sont listés dans les avertissements d'exécution. Des tests dédiés couvrent la conversion, les conditions, les limites et les extensions indisponibles.

## Journal des exécutions

L’onglet « Journal » conserve jusqu’à 200 événements de la session : démarrage, réussite, durée, nombre d’instructions, sorties, avertissements, erreurs et exécution des déclencheurs. Le journal peut être effacé manuellement et reste uniquement en mémoire dans l’éditeur ; il n’y a pas d’historique cloud ni de sauvegarde permanente.

## Scènes et arrière-plans des jeux 2D

Le runtime possède un système de scènes en mémoire. Chaque scène possède un nom et un arrière-plan (couleur CSS). Les sprites créés sont associés à la scène active ; l’aperçu n’affiche que les sprites de cette scène. Le sélecteur au-dessus de l’aperçu permet de changer de scène manuellement et de modifier son arrière-plan.

Trois blocs sont disponibles : **Créer une scène** (crée ou réactive une scène portant ce nom), **Changer de scène** (active une scène existante) et **Arrière-plan de scène** (modifie le décor actif). Les changements sont propagés à l’aperçu pendant l’exécution et les déclencheurs. Les scènes et leurs sprites sont aussi intégrés à l’export autonome des jeux 2D : navigation entre scènes, sprites associés à leur scène, plateformes filtrées par scène, arrière-plans en couleur et images importées. Les images de fond sont affichées centrées et en `cover` ; le bloc « Arrière-plan de scène » remplace l’image par la couleur choisie.

## Physique 2D : gravité, vitesse, rebonds et sauts

Trois blocs complètent les mouvements des sprites. **Activer la physique** initialise les vitesses horizontale/verticale (pixels par seconde), la gravité (pixels par seconde carrée) et le coefficient de rebond (de 0 à 1). **Avancer la physique** simule un pas de temps borné de 1 à 100 ms, applique la gravité, déplace le sprite et gère les rebonds sur les quatre limites du terrain en tenant compte du rayon de collision. **Faire sauter un objet** applique une impulsion verticale vers le haut lorsqu'un contact avec le sol vient d'être détecté.

Après avoir cliqué sur « Exécuter » pour créer les sprites et initialiser leurs propriétés, le bouton « Simuler » de l'aperçu démarre une boucle d'animation temps réel. Elle fait avancer les sprites physiques de la scène active à chaque image, avec un delta borné pour éviter les grands sauts après un ralentissement de l'onglet. « Arrêter » suspend la simulation. Le bloc « Avancer la physique » reste disponible pour les simulations pilotées directement par un script.

Le moteur résout aussi les contacts circulaires entre sprites physiques d'une même scène : il sépare les objets qui se chevauchent et échange leurs composantes de vitesse le long de la normale, en tenant compte du coefficient de rebond le plus faible des deux. Les objets d'autres scènes ne sont pas affectés. Il s'agit d'une première résolution à masses égales ; les formes complexes, les masses configurables, les forces, les pentes et l'export autonome du moteur restent à développer.

## Collisions et limites des jeux 2D

La catégorie « Mouvement & interaction » comprend deux nouveaux blocs. **Si deux objets se touchent** compare les cercles de collision de deux sprites (distance entre centres et somme des rayons) et exécute la branche « SI CONTACT » ou « SINON ». Les sprites doivent appartenir à la même scène. Le rayon se règle sur le bloc « Créer un objet » (20 pixels par défaut).

**Garder dans le terrain** contraint la position d’un sprite à une zone rectangulaire configurable (X/Y minimum et maximum). Le rayon de collision est pris en compte pour éviter que le bord du sprite dépasse. Ces blocs sont exécutés lorsqu’ils sont atteints dans le script ; ils ne constituent pas encore un moteur physique continu et ne génèrent pas de rebond automatique. Ils sont convertis et exécutés dans l’export autonome des jeux 2D.

## Plateformes et contrôles de jeu 2D

La catégorie « Mouvement & interaction » ajoute trois blocs : **Créer une plateforme**, **Si l’objet est au sol** et **Régler la vitesse horizontale**. Une plateforme est définie par sa position X/Y, sa largeur et son épaisseur, puis associée à la scène active. Elle est affichée dans l’aperçu du jeu.

La physique continue détecte l’atterrissage lorsqu’un sprite descend et traverse le niveau supérieur d’une plateforme avec un chevauchement horizontal. Les plateformes sont « traversables par-dessous » : un sprite qui remonte ne subit pas de collision avec leur face inférieure. L’état `physics.grounded` est activé à l’atterrissage et le bloc **Si l’objet est au sol** permet de séparer les actions « AU SOL » et « EN L’AIR ». Le bloc **Faire sauter un objet** ne déclenche l’impulsion que lorsque cet état est actif.

Le bloc **Régler la vitesse horizontale** définit `vx` en pixels par seconde : une valeur négative déplace le personnage vers la gauche, une valeur positive vers la droite. Les plateformes sont isolées par scène et fonctionnent dans la simulation continue ainsi que dans le bloc de pas physique explicite.

Limites actuelles : plateformes rectangulaires horizontales uniquement, sans pentes, plateformes mobiles, collisions latérales ou formes complexes. La physique, les plateformes et les contrôles clavier/tactiles sont inclus dans le runtime autonome ; leur comportement doit encore être validé dans des navigateurs réels.



La caméra 2D de l’aperçu suit le personnage contrôlé et centre son affichage autour de lui, avec un défilement horizontal et vertical. Les dimensions du monde sont réglables dans la barre de scène (largeur et hauteur, de 640 à 10 000 pixels) ; la caméra est limitée aux bords de la carte et reste calée sur un bord lorsque le monde est plus petit que la fenêtre. La caméra est également intégrée au runtime des jeux 2D exportés. Les jeux de plateforme peuvent être contrôlés au clavier et au toucher dans l’aperçu comme dans les exports. Sélectionne le personnage physique dans la barre de scène (ou laisse la sélection automatique) : **← / →** ou **A / D** règlent sa vitesse horizontale (220 pixels par seconde), et **Espace** déclenche un saut uniquement lorsqu’il est au sol. Relâcher les touches de déplacement arrête le mouvement horizontal ; perdre le focus de l’aperçu libère aussi les touches pour éviter qu’un personnage continue à avancer. Les déclencheurs personnalisés « Touche enfoncée » et « Touche relâchée » continuent de fonctionner en parallèle. Les commandes clavier et tactiles sont incluses dans l’export autonome.

## Créateur de sprites

L’onglet « Sprites » contient un premier atelier de dessin : ajout de cercles, rectangles et étoiles, choix de couleur, costumes multiples, effacement du costume, arrière-plans d’atelier et une petite bibliothèque de personnages emoji. Les dessins sont conservés dans l’état de la session de l’éditeur. L’atelier permet aussi d’importer des images locales (5 Mo maximum par fichier), de sélectionner/déplacer une forme, d’effacer une forme, de redimensionner la sélection et d’exporter le costume en SVG. Le bouton « Associer tous les costumes » transmet les costumes dessinés au bloc « Créer un objet » sélectionné. Les blocs « Choisir un costume », « Costume suivant » et « Animer un objet » peuvent ensuite changer l’apparence du sprite dans l’aperçu en direct. L’animation accepte une durée de 40 à 5 000 ms par image et de 1 à 100 cycles. Elle s’exécute pendant l’exécution du projet ou d’un déclencheur et peut être interrompue en arrêtant l’exécution lorsque le signal d’annulation est fourni au runtime. L’export des ressources animées dans les projets autonomes reste à compléter.

## Estimation des coûts avant publication

Le moteur `src/engine/costEstimator.js` repère récursivement les blocs qui nécessitent un service externe (base de données cloud, variables cloud, multijoueur et API). Il fournit aussi un catalogue extensible pour le stockage de fichiers, la traduction et la synthèse vocale.

L'estimation est mensuelle et repose sur deux éléments à renseigner : une hypothèse de consommation du projet et le tarif du fournisseur réellement choisi. Aucun prix fournisseur n'est inventé. Lorsqu'un tarif manque, le service est signalé comme « tarif à configurer » et n'est jamais présenté comme gratuit. Les blocs de stockage local ne génèrent pas de coût cloud.

Le panneau « Coûts » du volet droit détecte automatiquement les services présents dans les blocs, permet de renseigner la consommation mensuelle et le tarif du fournisseur, puis calcule le total estimé. Le bouton « Publier » ouvre ce panneau pour effectuer la vérification préalable. Les paramètres restent dans la session de l'éditeur et ne sont pas envoyés dans le cloud.

## Multijoueur temps réel

Les salons peuvent maintenant échanger des événements JSON et notifier les changements de participants dans l’aperçu Motamii. La migration `0005_game_room_realtime.sql` ajoute une table d’événements protégée par RLS et l’active dans la publication Realtime. Les blocs disponibles dans l’éditeur sont **Lire les joueurs**, **Envoyer un événement** et **Écouter le salon**. Les RPC privilégiées de gestion des salons sont isolées dans le schéma privé par `0006_secure_room_rpc_schema.sql`.

La présence en ligne utilise maintenant Supabase Realtime Presence sur des canaux privés réservés aux membres du salon ; le bloc « Écouter le salon » renseigne une variable de présence et la met à jour lors des arrivées et départs. La reconnexion automatique, l'affichage visuel dédié, la synchronisation complète de l’état du jeu et les exports autonomes restent à développer. Voir [docs/ROADMAP.md](docs/ROADMAP.md).

## Intelligence artificielle — feuille de route

Les blocs **Demander à l’IA** et **Résumer un texte avec l’IA** disposent maintenant d’un endpoint serveur sécurisé, avec vérification d’une session Supabase et quotas Upstash. Leur activation en production nécessite encore la configuration privée de Vercel et un modèle AI Gateway. Les autres blocs IA restent planifiés. Voir [docs/AI_SETUP.md](docs/AI_SETUP.md) et [docs/ROADMAP.md](docs/ROADMAP.md).

## Formats ciblés

- HTML, CSS et JavaScript
- Applications web
- Jeux 2D
- Applications mobiles
- Scripts et automatisations

L'objectif est de partager une bibliothèque et un format de blocs communs, puis d'ajouter un générateur adapté à chaque cible.

## Démarrer

Prérequis : Node.js 20 ou plus récent.

```bash
npm install
npm run dev
```

Pour générer la version de production et lancer les tests :

```bash
npm run build
npm test
npm run preview
```

## Fonctionnalités présentes

- Éditeur visuel React avec bibliothèque de blocs par catégories.
- Ajout des blocs par clic ou glisser-déposer, réorganisation et suppression.
- Les projets Motamii peuvent être sauvegardés dans un fichier `.motamii` puis réimportés dans l’éditeur pour reprendre leur modification. Le fichier contient les blocs et, lorsqu’il est présent, le niveau 2D (scènes, sprites et plateformes).
- Les blocs de variable sont représentés par des reporters arrondis ; ils peuvent être glissés depuis leur bloc de déclaration vers une pastille `$variable` déjà présente dans un champ de bloc pour remplacer cette référence. Le glisser-déposer tactile sur les pastilles est également pris en charge.
- Les blocs de script ont une taille plus compacte, avec des champs arrondis et une palette colorée inspirée des éditeurs à blocs.
- Les piles de blocs utilisent des encoches supérieures et des languettes inférieures complémentaires pour matérialiser visuellement leur emboîtement. Les champs numériques des blocs de variable et de répétition sont modifiables directement dans les pastilles arrondies.
- Panneau de propriétés et aperçu de page.
- Générateur web séparé de l'interface React dans `src/engine/blockEngine.js`.
- Export web en trois fichiers : `index.html`, `styles.css` et `main.js`, avec génération JavaScript des conditions, répétitions, variables, attentes et sorties texte imbriquées.
- Format JSON Motamii versionné avec fonctions de sérialisation et de lecture.
- Validation de base des blocs et avertissements pour les blocs dont le moteur n'est pas encore implémenté.
- Déclencheurs clavier, clic, double-clic et appui/relâchement du pointeur tactile ou souris, avec scripts imbriqués ;
- Zones imbriquées récursives dans les blocs « Si / sinon », « Répéter » et les déclencheurs ; les blocs peuvent être glissés entre la racine et les branches imbriquées, puis réorganisés dans une même branche.
- Déplacement d'arbre immuable avec prévention des déplacements qui créeraient une boucle parent/enfant (`src/engine/blockTree.js`).
- Tests unitaires dédiés aux déplacements, changements de branche, réordonnancement et prévention des cycles (`tests/blockTree.test.js`).
- Exécution depuis le bouton « Exécuter » via l'interpréteur logique pour conditions, répétitions, variables, attentes et sortie texte.
- Tests automatisés des générateurs, du runtime et des arbres de blocs (`npm test`).

## Variables et listes

L'éditeur propose les blocs suivants, exécutés par `src/engine/editorRuntime.js` :

- **Créer une variable** : initialise une variable avec une valeur numérique, booléenne ou textuelle.
- **Modifier une variable** : ajoute une quantité numérique (positive ou négative).
- **Créer une liste** : initialise une liste vide.
- **Ajouter à une liste** : ajoute un élément à la fin ; écrire `$nomVariable` dans le champ élément pour utiliser une variable.
- **Retirer d'une liste** : retire l'élément à l'index indiqué, en commençant à zéro.
- **Condition sur une liste** : la syntaxe `@nomListe contains "valeur"` teste si la liste contient une valeur.

Ces blocs peuvent être placés dans les branches des conditions et dans les répétitions. Les listes et variables vivent uniquement pendant l'exécution du projet dans l'éditeur ; elles ne constituent pas une sauvegarde persistante.

## Mouvement et interaction

La catégorie « Mouvement & interaction » ajoute des objets nommés dans l’aperçu et des blocs pour avancer selon la direction, définir les coordonnées X/Y, tourner et définir un angle. Les déclencheurs pointeur rendent possibles des interactions tactiles et souris. Les objets et leurs commandes principales sont conservés dans l’export autonome 2D ; les formes complexes et certaines actions restent à valider.

## Texte et clavier

Les blocs de la catégorie « Texte & clavier » permettent de demander une saisie texte ou numérique à l'exécution, de concaténer deux valeurs, de compter les caractères, de remplacer une chaîne et de découper une chaîne en liste. Les opérations peuvent lire une variable en préfixant son nom par `# Motamii Studio

Motamii Studio est un éditeur visuel en blocs destiné à une équipe, pour produire des fichiers de code sans devoir tout écrire à la main.

## Exécution dans l'éditeur

`src/engine/editorRuntime.js` convertit les blocs visuels en instructions du runtime commun. Les conditions, répétitions, variables, attentes et sorties texte sont exécutées dans l'ordre, y compris à plusieurs niveaux d'imbrication. Les blocs non pris en charge sont listés dans les avertissements d'exécution. Des tests dédiés couvrent la conversion, les conditions, les limites et les extensions indisponibles.

## Formats ciblés

- HTML, CSS et JavaScript
- Applications web
- Jeux 2D
- Applications mobiles
- Scripts et automatisations

L'objectif est de partager une bibliothèque et un format de blocs communs, puis d'ajouter un générateur adapté à chaque cible.

## Démarrer

Prérequis : Node.js 20 ou plus récent.

```bash
npm install
npm run dev
```

Pour générer la version de production et lancer les tests :

```bash
npm run build
npm test
npm run preview
```

## Fonctionnalités présentes

- Éditeur visuel React avec bibliothèque de blocs par catégories.
- Ajout des blocs par clic ou glisser-déposer, réorganisation et suppression.
- Panneau de propriétés et aperçu de page.
- Générateur web séparé de l'interface React dans `src/engine/blockEngine.js`.
- Export web en trois fichiers : `index.html`, `styles.css` et `main.js`, avec génération JavaScript des conditions, répétitions, variables, attentes et sorties texte imbriquées.
- Format JSON Motamii versionné avec fonctions de sérialisation et de lecture.
- Validation de base des blocs et avertissements pour les blocs dont le moteur n'est pas encore implémenté.
- Zones imbriquées récursives dans les blocs « Si / sinon » et « Répéter » ; les blocs peuvent être glissés entre la racine et les branches imbriquées, puis réorganisés dans une même branche.
- Déplacement d'arbre immuable avec prévention des déplacements qui créeraient une boucle parent/enfant (`src/engine/blockTree.js`).
- Tests unitaires dédiés aux déplacements, changements de branche, réordonnancement et prévention des cycles (`tests/blockTree.test.js`).
- Exécution depuis le bouton « Exécuter » via l'interpréteur logique pour conditions, répétitions, variables, attentes et sortie texte.
- Tests automatisés des générateurs, du runtime et des arbres de blocs (`npm test`).

## Variables et listes

L'éditeur propose les blocs suivants, exécutés par `src/engine/editorRuntime.js` :

- **Créer une variable** : initialise une variable avec une valeur numérique, booléenne ou textuelle.
- **Modifier une variable** : ajoute une quantité numérique (positive ou négative).
- **Créer une liste** : initialise une liste vide.
- **Ajouter à une liste** : ajoute un élément à la fin ; écrire `$nomVariable` dans le champ élément pour utiliser une variable.
- **Retirer d'une liste** : retire l'élément à l'index indiqué, en commençant à zéro.
- **Condition sur une liste** : la syntaxe `@nomListe contains "valeur"` teste si la liste contient une valeur.

Ces blocs peuvent être placés dans les branches des conditions et dans les répétitions. Les listes et variables vivent uniquement pendant l'exécution du projet dans l'éditeur ; elles ne constituent pas une sauvegarde persistante.

. La saisie dans l'éditeur utilise la boîte de dialogue du navigateur ; l'interpréteur peut aussi recevoir une fonction `input` personnalisée.

## Règles du produit

Motamii est réservé à l'équipe : aucun compte utilisateur n'est prévu et l'éditeur ne sauvegarde pas les projets. L'export des fichiers générés est le moyen de récupérer le travail. Les blocs de stockage local proposés dans la bibliothèque sont des fonctionnalités destinées aux applications créées, pas une sauvegarde de l'éditeur.

Les variables cloud et le multijoueur sont des fonctionnalités futures des applications produites avec Motamii. Ils ne doivent pas être confondus avec un compte Motamii ou une sauvegarde cloud de projet.

## Architecture et feuille de route

1. **Moteur de blocs** : un interpréteur asynchrone existe dans `src/engine/blockRuntime.js`. L'interface permet de construire des zones imbriquées « Si / sinon » et « Répéter », et le bouton « Exécuter » lance les blocs pris en charge.
2. **Générateur web** : compléter le runtime JavaScript, les interactions, les pages, les styles et les ressources.
3. **Données** : variables, listes, stockage local structuré, fichiers et import/export.
4. **Jeux 2D** : scènes, sprites, costumes, collisions, audio, score et animations.
5. **Applications mobiles** : générateur React Native / Expo et composants tactiles.
6. **Scripts et automatisations** : tâches, déclencheurs, fichiers et API.
7. **Services cloud et multijoueur** : variables cloud, salons, présence et synchronisation temps réel avec un backend sécurisé.
8. **Extensions** : API d'extension, permissions et documentation.

## Limites actuelles

Le moteur web génère les blocs de contenu simples ainsi que les structures logiques imbriquées prises en charge (conditions, répétitions, variables, attentes et sorties texte). Les boutons, images et sections placés à l'intérieur d'une branche logique sont signalés comme non pris en charge. L'exécution depuis l'interface prend en charge les variables simples, les conditions « Si / sinon » (comparaisons simples), les répétitions, les attentes et l'affichage de texte. Les événements clavier et pointeur sont activables depuis le bouton « Exécuter » et s’appliquent à l’aperçu intégré ; les événements globaux de la page exportée ne sont pas encore générés. Le cloud, les API et le multijoueur ne constituent pas encore un runtime fonctionnel. Le glisser-déposer imbriqué est disponible dans l'éditeur, mais l'export JavaScript autonome des structures conditionnelles et répétitives reste à compléter. Les cibles mobile, jeu 2D et automatisation sont des objectifs d'architecture, pas des exports disponibles.

Le dossier `supabase/` contient une première exploration de schéma cloud. Il n'est pas connecté à l'interface et devra être adapté à l'usage sans comptes Motamii avant d'activer les variables cloud. Ne place jamais de clé secrète ou service-role dans le navigateur.

## Stack

- React 18
- Vite 6
- Lucide React
- JavaScript modules
- Node.js test runner


### Décors multicouches et parallaxe

L'aperçu des jeux 2D propose deux décors multicouches prédéfinis : **Forêt** et **Coucher de soleil**, ainsi qu'une option pour désactiver la parallaxe. Chaque décor comprend trois plans (lointain, intermédiaire et proche) qui défilent à des vitesses différentes selon le mouvement de la caméra. Le déplacement horizontal et vertical est pris en compte. Les couches sont décoratives et restent derrière les sprites et les plateformes. Les presets et le calcul des décalages sont isolés dans `src/engine/gameCamera.js`. Les décors personnalisables et leur export autonome restent à développer.


## Éditeur de niveaux 2D

Dans l'aperçu d'une scène, le bouton **Éditer le niveau** active le mode de construction. L'outil **Sélectionner / déplacer** permet de sélectionner puis de déplacer les plateformes et les sprites à la souris ou au toucher. L'outil **Placer une plateforme** permet d'ajouter une plateforme en cliquant à l'endroit voulu sur la carte. Une plateforme sélectionnée peut être redimensionnée en largeur et en hauteur depuis la barre d'outils, ou supprimée. Le mode édition suspend la simulation physique afin d'éviter de déplacer accidentellement les éléments pendant le jeu. Les modifications restent dans l'état de la session de l'éditeur et sont propres à la scène de l'aperçu active. L'éditeur visuel de niveaux n'est pas encore inclus dans l'export autonome.

## Import et export des niveaux 2D

La barre d’outils de l’aperçu propose **Exporter niveau** et **Importer niveau**. L’export produit un fichier JSON autonome de données au format `motamii-level`, version 1. Il conserve les dimensions du monde, les scènes et leurs couleurs de fond, les sprites (position, direction, apparence, costumes et paramètres physiques), les plateformes, le personnage contrôlé et le preset de parallaxe. Le réglage de caméra mémorisé indique si le suivi est automatique ou lié au personnage sélectionné.

L’import vérifie le format, la version, les dimensions, les références aux scènes et les paramètres des sprites et plateformes avant de remplacer le niveau actuellement affiché. Les fichiers de plus de 10 Mo sont refusés. Les images importées dans les costumes sont conservées lorsqu’elles sont intégrées sous forme de données dans le costume. Les données restent locales : aucun compte ni transfert cloud n’est utilisé.

**Important :** le fichier JSON transporte la configuration du niveau, mais ne contient pas le moteur jouable. Pour obtenir un jeu autonome, utilise « Exporter jeu 2D », qui génère `index.html`, `styles.css` et `main.js` avec scènes, sprites, plateformes, contrôles, caméra, physique, médias et blocs pris en charge.

## Première version du moteur de jeu autonome

Le bouton **Exporter jeu 2D** génère trois fichiers indépendants : `index.html`, `styles.css` et `main.js`. Cette première version du runtime reconstruit les dimensions du monde, les scènes et leurs couleurs de fond, les sprites et leur apparence, ainsi que les plateformes. Une barre de navigation permet de changer de scène. La caméra suit le personnage choisi (ou automatiquement un sprite ayant la physique activée) et reste limitée aux dimensions du monde.

Le runtime est embarqué dans les fichiers générés : il ne nécessite ni serveur Motamii, ni compte, ni connexion cloud. Les costumes qui sont des images intégrées en data URI sont conservés.

**Limites de cette version :** la résolution de collisions reste simplifiée (formes circulaires et plateformes statiques). Les conditions, répétitions, événements, effets de parallaxe, scènes et commandes principales sont portés dans le jeu autonome. L’export classique du site web reste distinct de **Exporter jeu 2D**.

## Contrôles et physique dans le jeu exporté

Le moteur autonome prend maintenant en charge le personnage défini comme **personnage contrôlé** dans le niveau. Les touches **← / →** ou **A / D** déplacent le personnage horizontalement ; **Espace** déclenche un saut lorsqu’il est au sol. Le jeu affiche un rappel des commandes et la zone de jeu peut recevoir le focus au clic.

Le personnage contrôlé reçoit une physique par défaut si aucune physique n’était définie : gravité de 1 200 px/s², vitesse horizontale de 220 px/s et impulsion de saut de 520 px/s. Les sprites auxquels une physique était déjà attribuée continuent également d’être simulés. Le moteur applique la gravité, limite les sprites aux bords du monde et détecte l’atterrissage sur le dessus des plateformes de la scène active. Les plateformes sont traversables par-dessous et ne bloquent pas les déplacements latéraux. La caméra met à jour son suivi pendant la simulation.

Les sprites physiques d’une même scène disposent maintenant de collisions circulaires : les chevauchements sont séparés et les vitesses sont ajustées lors d’un contact. Le coefficient de rebond le plus faible des deux sprites est utilisé. Les collisions entre sprites non physiques ne sont pas calculées. Les sprites ayant plusieurs costumes les font défiler automatiquement toutes les 180 ms dans le jeu exporté. Les limites restantes comprennent les pentes, les plateformes mobiles, les animations pilotées par blocs, les blocs logiques et la parallaxe.

## Collisions et animations dans le jeu exporté

Les sprites ayant une physique activée et appartenant à la scène active se heurtent avec des zones circulaires. Le moteur corrige les chevauchements et ajuste leurs vitesses selon la direction du contact ; le coefficient de rebond le plus faible des deux sprites est appliqué. Les collisions sont traitées après le déplacement de chaque image.

Lorsqu’un sprite possède plusieurs costumes dans son niveau, le moteur autonome passe automatiquement au costume suivant toutes les 180 ms. L’animation est limitée aux costumes enregistrés dans le fichier de niveau et ne dépend d’aucun service externe.

Les collisions ne gèrent pas encore les formes personnalisées ou les masses différentes. Les blocs « Animer un objet » et les séquences interpolées disposent de traitements dans l’export 2D ; leur lecture complète avec boucles, conditions et retours arrière reste à tester dans un navigateur.


## Blocs logiques et événements dans le jeu 2D exporté

L'export **Exporter jeu 2D** inclut maintenant les blocs logiques compatibles ainsi que les scripts attachés aux déclencheurs. Le programme racine s'exécute au chargement du jeu. Les déclencheurs clavier s'activent lorsque la zone de jeu a le focus ; les déclencheurs clic, double-clic, pointeur enfoncé et pointeur relâché sont associés aux sprites.

Blocs actuellement pris en charge dans ce runtime autonome : variables, modification de variables, listes (création, ajout, retrait), conditions « Si / sinon », répétitions, attente, concaténation, longueur, remplacement et découpage de texte, ainsi que sortie console. Les événements pris en charge sont event-key-down, event-key-up, event-click, event-double-click, event-pointer-down et event-pointer-up.

Le runtime embarqué n'utilise ni eval() ni Function(). Il limite une exécution à 10 000 instructions, une répétition à 1 000 tours et une attente à 30 secondes. Il prend en charge la saisie interactive, les scènes, les sprites, la physique, les appels cloud, l’authentification Supabase, le multijoueur et les blocs Web/API convertis. Les blocs non pris en charge interrompent maintenant l’export avec un avertissement explicite au lieu d’être silencieusement ignorés.


## Mouvement et animations pilotés par blocs dans le jeu exporté

Le moteur autonome exécute désormais les blocs de déplacement et d'apparence convertis depuis l'éditeur : avancer selon la direction, définir la position, tourner, définir la direction, choisir le costume suivant ou un costume précis, et animer un sprite sur plusieurs cycles avec une durée par image réglable. Ces blocs peuvent être placés dans le programme de démarrage ou dans les scripts d'événements clavier, clic et pointeur.

Les animations pilotées par blocs prennent le contrôle des costumes du sprite ciblé : le défilement automatique de 180 ms est alors désactivé pour ce sprite afin d'éviter que deux animations se disputent son apparence. Les animations utilisent les costumes déjà enregistrés dans le niveau. Les mouvements modifient la position dans le monde et la caméra continue de suivre le personnage contrôlé.

La saisie interactive, les appels cloud et les salons multijoueurs disposent désormais de traitements dans l’export autonome. Les tests de génération ne remplacent pas encore une session réelle à deux comptes et deux navigateurs.


## Blocs de physique dans le jeu 2D exporté

Le runtime autonome reconnaît également les blocs de physique et de contact déjà présents dans l'éditeur : activer la physique d'un sprite, régler sa vitesse horizontale, déclencher un saut lorsqu'il est au sol, limiter sa position dans un rectangle, tester le contact entre deux sprites et tester l'état au sol. Le bloc de création de plateforme ajoute une plateforme dans la scène active du jeu exporté.

Les tests de génération vérifient que le JavaScript produit reste syntaxiquement valide et que chacun de ces blocs dispose d'un traitement dédié. Les tests ne remplacent pas encore une simulation complète dans un navigateur réel. Les collisions restent circulaires et les plateformes sont statiques ; les masses personnalisées, les pentes et les collisions polygonales ne sont pas prises en charge.


## Gestion des scènes par blocs dans le jeu exporté

Les blocs **Créer une scène**, **Changer de scène** et **Définir l'arrière-plan de la scène** fonctionnent maintenant dans le runtime 2D autonome. Une scène créée par bloc est ajoutée à la navigation ; le changement de scène actualise l'affichage des sprites et plateformes de la scène active. Le changement d'arrière-plan s'applique immédiatement à la scène affichée. Les scènes ajoutées et leurs modifications restent en mémoire pendant la session du jeu exporté et ne sont pas sauvegardées dans un fichier de niveau.


## Création, clonage et suppression de sprites dans le jeu exporté

Les blocs **Créer un objet**, **Cloner un objet** et **Supprimer un objet** sont exécutés dans le runtime de jeu 2D autonome et dans l’interpréteur de l’aperçu. La création ajoute un sprite à la scène active avec sa position, son apparence, son rayon de collision et ses costumes. Le clonage copie l’état du sprite source, y compris ses costumes et ses paramètres physiques, applique un décalage X/Y et choisit un nom libre (un suffixe numérique est ajouté si nécessaire). La suppression retire le sprite des données et de la scène ; si le personnage contrôlé est supprimé, les commandes clavier cessent de le piloter.

Les nouveaux sprites reçoivent les mêmes événements clic, double-clic et pointeur que ceux présents au départ. Les modifications restent en mémoire pendant la session du jeu exporté et ne réécrivent pas le fichier JSON du niveau. Ces opérations sont utilisables au démarrage et dans les scripts d'événements.


## Audio : effets sonores et musique de fond

La bibliothèque **Audio** comprend cinq blocs exécutables dans l'aperçu et dans le jeu 2D exporté :

- **Jouer un son** : lit un effet sonore nommé, avec un volume compris entre 0 et 1 et une option de boucle.
- **Arrêter un son** : arrête le son nommé ; un nom vide arrête tous les effets sonores.
- **Régler le volume** : modifie le volume du son ciblé ou de la musique.
- **Jouer une musique** : lance une piste en boucle sur le canal musique.
- **Arrêter la musique** : arrête la piste de fond.

Les sources acceptées par les blocs sont des URL HTTP(S) ou des chemins relatifs vers des fichiers audio MP3, WAV, OGG, M4A, AAC ou WebM. Pour un jeu exporté, place les fichiers aux chemins indiqués à côté de `index.html`, `styles.css` et `main.js`. Les fichiers audio ne sont pas copiés automatiquement dans l'export. La lecture dépend des formats pris en charge par le navigateur et de ses règles d'autorisation de lecture automatique ; si le navigateur bloque la lecture, le journal signale l'indisponibilité.


## Images et apparences dans les jeux 2D

La catégorie **Images & apparences** ajoute quatre blocs :

- **Définir l’image** : remplace l’apparence d’un sprite par une image.
- **Redimensionner l’image** : définit sa largeur et sa hauteur (1 à 2000 pixels).
- **Afficher un objet** et **Masquer un objet** : changent sa visibilité sans le supprimer ni modifier sa position.

Une image peut être importée directement dans les propriétés d’un bloc **Créer un objet** ou **Définir l’image**. L’import local accepte les fichiers PNG, JPG/JPEG, GIF et WebP jusqu’à 5 Mo ; le fichier est intégré au projet sous forme de Data URL. Les blocs acceptent également les URL HTTP(S) et les chemins relatifs sûrs vers ces formats. Les SVG externes ne sont pas acceptés par l’import local de ces blocs.

Les images s’affichent dans l’aperçu et dans le jeu 2D exporté. Les dimensions et l’état visible/masqué sont conservés dans le fichier de niveau JSON. Le redimensionnement visuel ne change pas automatiquement le rayon de collision du sprite. Les images distantes nécessitent une connexion réseau au moment de l’exécution.


## Vidéo dans l’aperçu et les jeux 2D exportés

La catégorie **Vidéo** propose cinq blocs dans l’éditeur et le moteur de jeu 2D :

- **Lire une vidéo** : affiche un lecteur vidéo dans l’aperçu ou dans le jeu exporté, avec lecture immédiate, volume, boucle et commandes natives configurables.
- **Mettre en pause** et **Reprendre la vidéo** : contrôlent la lecture d’une vidéo par son nom.
- **Arrêter la vidéo** : met la vidéo en pause et revient au début.
- **Volume vidéo** : règle le volume d’une vidéo nommée.

Ces blocs sont pris en charge dans l’aperçu de jeu de l’éditeur et dans les jeux 2D exportés. Ils ne sont pas encore pris en charge par le générateur de sites web HTML. Les sources acceptées sont les URL HTTP(S), les chemins relatifs MP4, WebM, OGV ou M4V, et les fichiers importés localement. L’import local accepte MP4, WebM, OGG et M4V jusqu’à 25 Mo ; le fichier est intégré au bloc sous forme de Data URL. Pour des vidéos plus volumineuses, préfère un fichier hébergé et un chemin relatif ou une URL. Les vidéos locales importées augmentent la taille du projet et du JavaScript exporté. La lecture dépend des codecs pris en charge par le navigateur et de ses règles d’autoplay ; un clic utilisateur peut être nécessaire pour démarrer la lecture.


## Photos et vidéos dans les sites web exportés

Le générateur HTML/CSS/JavaScript prend en charge les blocs **Image** et **Vidéo**. Les images peuvent utiliser une URL HTTP(S), une Data URL PNG/JPG/GIF/WebP ou un chemin relatif sûr. Le bloc **Lire une vidéo** génère un lecteur HTML5 avec commandes natives, lecture en boucle et volume réglable. Les blocs **Pause**, **Reprendre**, **Arrêter** et **Volume vidéo** agissent sur le lecteur portant le nom indiqué. Les sources vidéo acceptées sont les URL HTTP(S), les chemins relatifs MP4/WebM/OGV/M4V et les Data URL vidéo MP4/WebM/OGG/M4V. Les codecs et les règles d’autoplay restent dépendants du navigateur ; la lecture automatique peut être bloquée jusqu’à une interaction de l’utilisateur.

## Feuille de route

Les prochaines évolutions prévues sont :
- **Connecteurs API** : première version disponible dans l’éditeur et l’export web avec les blocs **Requête API HTTP** et **Lire une valeur JSON**. La requête accepte GET, POST, PUT, PATCH et DELETE, une URL HTTP(S), des en-têtes publics, un corps de requête et trois variables (réponse, statut, erreur). Le bloc JSON extrait un champ imbriqué avec un chemin comme `data.user.name`. Les réponses JSON sont converties en objets ; les réponses non JSON restent du texte. Les erreurs réseau sont enregistrées dans la variable d’erreur et les erreurs HTTP dans le statut et la variable d’erreur.
- **Sécurité et limites API** : ces requêtes s’exécutent depuis le navigateur et ne conviennent qu’aux API publiques autorisant les appels cross-origin (CORS). Les en-têtes d’authentification, cookies, clés API, jetons et secrets sont refusés. Ne place jamais de clé privée dans un projet web. La connexion à une API privée nécessitera un proxy serveur sécurisé, qui n’est pas encore inclus. Les requêtes expirent après 15 secondes dans l’export web ; les limites et quotas du fournisseur s’appliquent.
- **Défilement et navigation** : blocs disponibles dans l’export web pour faire défiler la page, ouvrir des URL HTTP(S), rediriger, lire l’adresse et ses paramètres, et créer des liens HTML.


### Utiliser les blocs API

1. Ajoute **Requête API HTTP** et indique une URL publique en HTTP ou HTTPS.
2. Choisis la méthode. Pour POST, PUT ou PATCH, indique un corps JSON et l’en-tête public `Content-Type`.
3. Choisis les variables qui recevront la réponse, le code HTTP et le message d’erreur.
4. Ajoute **Lire une valeur JSON** pour extraire un champ. Par exemple, avec une réponse `{"data":{"user":{"name":"Sam"}}}`, utilise la variable source `apiResponse`, le chemin `data.user.name` et la variable résultat `userName`.
5. Utilise ensuite ces variables dans les conditions et les autres blocs.

Les appels peuvent être refusés par le serveur distant si sa politique CORS ne permet pas l’origine du site exporté. Les en-têtes publics ne doivent contenir aucun secret.


## Navigation et défilement dans les sites web exportés

La bibliothèque **Web & jeux** comprend maintenant des blocs de navigation et de défilement pour l’export HTML/CSS/JavaScript :

- **Faire défiler la page** : aller en haut, en bas ou à une position verticale, avec animation fluide ou déplacement instantané.
- **Défiler vers un élément** : faire apparaître un élément identifié par son ID HTML, avec un alignement réglable.
- **Ouvrir une URL** : ouvrir une adresse HTTP(S) dans un nouvel onglet ou dans l’onglet actuel.
- **Rediriger la page** : naviguer dans l’onglet actuel.
- **Lire l’URL actuelle** : stocker l’adresse complète dans une variable.
- **Lire un paramètre URL** : récupérer un paramètre de la query string (la partie après `?`) dans une variable.
- **Créer un lien** : ajouter un lien HTML cliquable avec texte personnalisé. Les liens en nouvel onglet utilisent `noopener noreferrer`.

Les URL de navigation doivent utiliser HTTP ou HTTPS ; les protocoles tels que `javascript:` sont refusés. Les textes et attributs des liens sont échappés lors de la génération HTML. Pour **Défiler vers un élément**, l’ID indiqué doit correspondre à un élément présent dans la page exportée.

Dans l’interpréteur de l’aperçu, les opérations de navigation et de défilement passent par des callbacks fournis par l’environnement : elles ne déplacent pas la page de l’éditeur par défaut. L’ouverture d’un nouvel onglet peut être bloquée par les navigateurs si elle n’est pas déclenchée directement par une action utilisateur. Les blocs de navigation et de lecture des paramètres URL sont également convertis dans les jeux 2D exportés.


## Commandes tactiles dans l’aperçu mobile

Lorsque le mode d’aperçu **Mobile** est sélectionné, Motamii affiche des commandes tactiles dans la zone de jeu : flèches gauche/droite et bouton **SAUT**. Maintenir une flèche maintient le déplacement ; relâcher le doigt arrête le mouvement. Le saut est déclenché une seule fois à l’appui et uniquement si le personnage est au sol. Les commandes utilisent les mêmes états de touches que le clavier et prennent en charge plusieurs contacts simultanés. Elles disparaissent en mode édition du niveau. Le jeu exporté autonome inclut également ces commandes tactiles dans la zone de jeu : les flèches gauche/droite maintiennent le déplacement tant que le doigt reste appuyé et le bouton **SAUT** déclenche un saut au sol. Le clavier reste pris en charge. Les boutons tactiles sont visibles dans l’export sur ordinateur comme sur mobile ; sur ordinateur, ils sont légèrement atténués lorsqu’un pointeur précis est détecté.


### Clonage direct depuis l’éditeur de niveau

En mode **Éditer le niveau**, sélectionne un sprite dans l’aperçu : le bouton **Cloner le sprite** crée immédiatement une copie légèrement décalée. Le clone conserve son apparence, ses costumes, sa taille, sa scène et ses paramètres physiques. Son nom est rendu unique automatiquement et la copie devient l’élément sélectionné pour pouvoir la déplacer. Le bloc **Cloner un objet** reste également disponible pour créer des copies pendant l’exécution du jeu.


### Champs de saisie intégrés

Le bloc Saisir du texte ouvre désormais un panneau de saisie intégré à l’aperçu au lieu d’une fenêtre système. Le mode Texte affiche un champ texte, le mode Nombre un champ numérique avec inputmode decimal, et le mode Mot de passe un champ masqué. La valeur est validée avant enregistrement dans la variable choisie. Le mode Mot de passe permet notamment de recueillir les identifiants sans les inscrire en clair dans le code exporté. Sur téléphone, le navigateur peut ainsi proposer un clavier numérique adapté ; le clavier exact dépend toujours de l’appareil et du navigateur. La saisie peut être validée ou annulée.

### Saisie dans les applications web exportées

Le bloc **Saisir du texte** est aussi pris en charge par le générateur web. L’application exportée crée un formulaire accessible au moment de l’exécution, affiche la question configurée, puis affecte la réponse à la variable choisie. Le mode Nombre utilise un champ numérique, `inputmode="decimal"` et une conversion en nombre ; le mode Texte conserve la chaîne saisie. Le formulaire peut être annulé, auquel cas la variable n’est pas modifiée. Les styles et le comportement sont inclus dans les fichiers exportés, sans bibliothèque externe.

### Importer et lire des médias locaux

Le bloc **Importer un média** ouvre le sélecteur de fichiers de l’appareil. Il accepte les images, les fichiers audio et les vidéos, ou peut être limité à une seule catégorie dans ses propriétés. Les formats réellement lisibles dépendent du navigateur et des codecs disponibles. La taille maximale est de 10 Mo par fichier. Le fichier est lu localement sous forme de Data URL, sans envoi à un serveur. Sa Data URL, son nom et son type MIME sont enregistrés dans trois variables (par exemple `media`, `mediaName`, `mediaType`). L’aperçu affiche l’image ou un lecteur audio/vidéo. Le générateur web exporte aussi cette fonction dans les applications autonomes.

### Gestionnaire de connexions API

L’onglet **API** permet de créer des profils réutilisables avec un nom, une adresse de base HTTP(S) et des en-têtes publics au format JSON. Dans un bloc **Requête API HTTP**, sélectionne un profil pour appliquer son adresse et ses en-têtes au bloc, puis complète l’URL si nécessaire. Les profils sont conservés uniquement en mémoire pendant la session de l’éditeur : ils ne sont ni synchronisés ni sauvegardés dans le projet. Les en-têtes d’authentification, cookies, clés API, jetons et secrets sont refusés. Ce gestionnaire ne connecte pas les API privées ; celles-ci nécessitent un proxy serveur sécurisé.

### Testeur API intégré

L’onglet **API** comprend un testeur de requêtes publiques : URL complète, méthodes GET/POST/PUT/PATCH/DELETE, en-têtes publics et corps de requête. Il peut préremplir l’adresse et les en-têtes depuis une connexion enregistrée. Le résultat indique le statut HTTP, la durée, le type de contenu et un aperçu de la réponse (20 000 caractères maximum). Le test expire après 10 secondes par défaut. Les URL doivent être HTTP(S), les en-têtes d’authentification et secrets sont refusés, et les corps GET/DELETE ne sont pas acceptés. Les erreurs CORS dépendent des règles du serveur distant. Ce testeur ne fournit pas d’accès aux API privées.

### Exploration des réponses JSON des API

Après un bloc **Requête API HTTP**, utilise les blocs de la famille JSON pour traiter la variable de réponse (par défaut `apiResponse`) :

- **Lire une valeur JSON** : extraire une propriété ou un élément dans une variable. Les chemins acceptent les points et les index, par exemple `records[0].title`.
- **Lister les clés JSON** : placer les noms des propriétés d’un objet dans une liste Motamii.
- **Convertir un tableau JSON** : copier les éléments d’un tableau dans une liste Motamii (10 000 éléments maximum).
- **Formater du JSON en texte** : obtenir une représentation JSON indentée dans une variable texte.

Laisse le chemin vide pour désigner la réponse entière. Les chemins dangereux (`__proto__`, `prototype`, `constructor`) sont bloqués. Le bloc **Afficher une donnée JSON** écrit directement la valeur choisie dans les sorties de l’exécution. Le bloc **Formater du JSON en texte** place la version indentée dans une variable texte. Les réponses sont traitées dans le navigateur ; les règles CORS et les limites de l’API distante restent applicables.


## Tableaux et cartes de données

Les blocs **Tableau de données** et **Cartes de données** affichent une liste Motamii sous forme de contenu visuel dans l’aperçu et dans les sites web exportés. Ils peuvent être placés après **Créer une liste**, **Ajouter à une liste** ou **Convertir un tableau JSON** pour présenter des données locales ou une réponse d’API publique.

- **Nom de la liste source** : nom de la liste à afficher (par exemple `utilisateurs`).
- **Titre de la vue** et **message si la liste est vide** : textes personnalisables.
- **Champs à afficher** : un chemin JSON par ligne ou séparé par des virgules, au format `chemin=Libellé`. Exemple : `profile.name=Nom` et `email=E-mail`.
- **Cartes** : champs supplémentaires pour le titre, la description et une image facultative. Les images n’acceptent que les URL HTTP(S) ou les Data URL d’images PNG/JPEG/GIF/WebP.

Les chemins de champs acceptent les propriétés imbriquées et les index, par exemple `profile.name` ou `items[0].title`. Les chemins dangereux (`__proto__`, `prototype`, `constructor`) sont bloqués. Les valeurs sont insérées comme texte, pas comme HTML ; les URL d’images sont filtrées. Le rendu est limité à 1 000 lignes ou cartes par vue.

Dans l’aperçu de l’éditeur, clique sur **Exécuter** pour remplir les listes et actualiser les tableaux et cartes. Dans un site exporté, les vues sont générées avec le JavaScript embarqué et s’actualisent après les blocs qui remplissent la liste. Les vues de données sont destinées aux sites web exportés ; elles ne sont pas encore prises en charge dans l’export autonome des jeux 2D.


## Formulaires visuels

Le bloc **Formulaire** crée un formulaire accessible dans l’aperçu et dans les sites web exportés. Configure le titre, le texte du bouton et le message de confirmation, puis ajoute un champ par ligne au format `nom|Libellé|type|obligatoire|placeholder`. Types disponibles : `text`, `email`, `number`, `tel`, `url`, `textarea`, `select` et `checkbox`. Pour un menu déroulant, ajoute une sixième colonne contenant les options séparées par des points-virgules. Un formulaire accepte jusqu’à 30 champs. Les noms et valeurs sont échappés à la génération HTML ; les champs obligatoires utilisent la validation native du navigateur.

À l’envoi, l’aperçu affiche le message de confirmation et les valeurs saisies dans le panneau d’exécution. Dans le site exporté, les valeurs sont disponibles dans l’événement DOM personnalisé `motamii:submit` (propriété `detail`). Aucune donnée n’est envoyée automatiquement à un serveur : il faut connecter explicitement une API ou un backend pour traiter les réponses à distance. Les formulaires ne sont pas encore pris en charge dans l’export autonome des jeux 2D.


## Préparation de l’authentification des applications

L’onglet **Comptes** permet de préparer une configuration fournisseur pour les applications exportées : Supabase Auth, Firebase Authentication, Clerk ou une API personnalisée. L’URL doit être HTTPS ; seul un identifiant ou une clé explicitement publique est accepté. La configuration reste en mémoire pendant la session de l’éditeur et n’est pas synchronisée dans le cloud.

Le catalogue de coûts inclut désormais l’authentification, estimée selon le nombre d’utilisateurs actifs mensuels et le tarif du fournisseur renseigné manuellement dans l’onglet **Coûts**.

**Fonctions réellement disponibles dans l’aperçu :** les blocs **Créer un compte**, **Connecter un utilisateur**, **Déconnecter** et **Lire le profil connecté** appellent Supabase Auth (endpoints signup, token/password, logout et user). Ils acceptent des valeurs littérales ou des variables préfixées par $ et écrivent le profil simplifié ainsi que le statut dans les variables choisies. Les mots de passe ne sont pas copiés dans les sorties ni dans le journal. Le jeton de session reste uniquement en mémoire dans le runtime de l’aperçu ; Motamii ne l’enregistre pas dans le stockage local ou cloud.

**Protection conditionnelle :** le bloc **Protéger une page** vérifie la session Supabase dans l’aperçu et exécute la branche **CONNECTÉ** ou **NON CONNECTÉ**. La variable utilisateur choisie reçoit un profil réduit (identifiant et e-mail) ou `null`. Cette protection conditionne les blocs exécutés dans l’aperçu ; elle ne remplace pas une autorisation vérifiée par un serveur pour protéger des données privées.

**Export web autonome :** les blocs Supabase d’inscription, de connexion, déconnexion, lecture du profil et protection conditionnelle sont générés dans `main.js`. Les blocs **Modifier le profil**, **Réinitialiser le mot de passe** et **Renvoyer la vérification e-mail** sont également pris en charge. Le profil expose l’identifiant, l’adresse, la date de création, le nom affiché, l’URL d’avatar et l’état de vérification. La modification du profil met à jour les métadonnées Supabase (`full_name`, `avatar_url`) ; l’avatar doit déjà être hébergé sur une URL HTTPS, car l’envoi de fichier vers Supabase Storage n’est pas inclus. La récupération envoie le lien configuré par Supabase et nécessite des URL de redirection adaptées dans le tableau de bord Supabase. La session et les jetons restent uniquement en mémoire : un rechargement de page ferme donc la session. L’export exige une URL HTTPS et une clé anon/publishable publique. Firebase, Clerk et les API personnalisées ne sont pas encore reliés au moteur. La protection des blocs ne remplace pas les règles RLS et les contrôles côté serveur pour les données privées. N’utilise jamais une clé secrète, service-role ou administrative dans le navigateur. L’éditeur Motamii lui-même ne requiert toujours aucun compte.


### Parcours complet de récupération du mot de passe

Dans un site exporté qui utilise Supabase Auth, le bloc **Réinitialiser le mot de passe** envoie désormais un lien de récupération vers l’adresse de l’application en cours. Au retour, le runtime traite les paramètres de récupération Supabase (jeton de vérification ou jetons de session dans le fragment URL), affiche un formulaire avec deux champs masqués et met à jour le mot de passe via l’endpoint utilisateur authentifié. Le lien et la session ne sont pas enregistrés dans le stockage local ; les paramètres sensibles de récupération sont retirés de l’URL après traitement. La longueur acceptée par le formulaire est de 6 à 256 caractères, sous réserve des règles configurées côté Supabase.

Dans le tableau de bord Supabase, configure l’URL du site exporté dans **Authentication → URL Configuration → Redirect URLs** et adapte le modèle d’e-mail de récupération si nécessaire. L’application exportée doit être hébergée sur une origine autorisée en HTTPS. Les liens PKCE utilisant uniquement un paramètre code ne sont pas pris en charge par ce callback ; utilise le flux de confirmation par jeton Supabase standard.


### Confirmation d’adresse e-mail dans les applications exportées

Les applications web exportées qui utilisent Supabase Auth traitent maintenant le retour du lien de confirmation d’inscription. Le callback accepte le jeton `token_hash` avec `type=signup` ou les jetons de session transmis dans le fragment URL, vérifie le lien auprès de Supabase, retire les paramètres sensibles de l’adresse et affiche un écran de confirmation ou une erreur si le lien est invalide/expiré. La vérification s’effectue uniquement sur l’application exportée, pas dans l’éditeur Motamii. Configure l’URL de l’application dans **Authentication → URL Configuration → Redirect URLs** et vérifie que le modèle d’e-mail Supabase utilise le lien de confirmation standard. Le flux PKCE basé uniquement sur `?code=` n’est pas pris en charge par ce callback.


### Changer l’adresse e-mail du compte

Le bloc **Changer l’adresse e-mail** est disponible dans l’aperçu et dans les applications web exportées avec Supabase Auth. Il nécessite une session utilisateur active et envoie la nouvelle adresse à l’endpoint utilisateur authentifié de Supabase. Le statut devient `email-change-pending` : cela signifie que la demande a été envoyée, pas que l’adresse a déjà changé.

Supabase envoie les e-mails de confirmation selon la configuration du projet. Selon les réglages de sécurité, l’adresse actuelle et la nouvelle adresse peuvent toutes deux devoir être confirmées. Le callback de l’application exportée accepte maintenant les liens `token_hash` de type `email_change` et affiche une confirmation distincte. Configure les URL de redirection et le modèle d’e-mail dans Supabase. Les liens PKCE utilisant uniquement `?code=` ne sont toujours pas pris en charge. Le changement d’adresse ne crée pas une nouvelle boîte mail : il modifie l’adresse associée au compte Supabase.


## Générateur de numéros de téléphone fictifs

Dans « Texte & clavier », le bloc **Générer un numéro fictif** crée une valeur de test au format `+999 XXX XXX XXX` et la place dans la variable choisie. Le préfixe `+999` sert ici à rendre clairement le résultat non joignable : les neuf chiffres sont tirés au hasard à chaque exécution, mais ce bloc ne fournit pas de ligne téléphonique, ne permet pas de recevoir des appels ou des SMS et ne doit pas servir à contacter une personne. Il fonctionne dans l’aperçu de l’éditeur et dans les applications web exportées.


## Validation du format d’une adresse e-mail

Dans « Texte & clavier », le bloc **Vérifier une adresse e-mail** contrôle une adresse saisie directement ou lue depuis une variable (syntaxe `$nomVariable`). Il place un booléen dans la variable résultat : `true` si le format paraît valide, sinon `false`. Cette vérification syntaxique ne confirme pas que la boîte existe, qu’elle appartient à quelqu’un ou qu’elle peut recevoir des messages. Elle ne crée pas de boîte mail. Le bloc est disponible dans l’aperçu du runtime de l’éditeur ; son export web sera ajouté dans une étape ultérieure.


## Base de connexion à un service de messagerie

Motamii dispose maintenant d’un premier module de transport pour les applications qui doivent envoyer un message : `src/engine/emailService.js`.

- L’application transmet un seul destinataire, un objet et un texte brut à un endpoint backend configuré.
- L’endpoint doit être une URL HTTPS sans identifiants intégrés, paramètres de requête ou fragment.
- Les champs sont limités et validés avant l’envoi ; les objets contenant des retours à la ligne sont refusés.
- La requête n’envoie aucun cookie ni clé fournisseur depuis le navigateur et refuse les redirections.
- Le backend doit effectuer l’envoi avec le fournisseur choisi et garder ses clés/API secrets dans ses variables d’environnement.

**Ce module n’est pas encore un fournisseur de messagerie et ne crée pas de boîte mail.** Il ne lit pas les messages entrants. Il fournit le contrat sécurisé entre une application Motamii et un backend contrôlé par son équipe. Le backend devra aussi appliquer authentification/autorisation, limitation de débit, contrôle anti-abus et journalisation minimale. Ne place jamais une clé SMTP, une clé API privée ou un mot de passe de boîte dans un projet exporté. L’envoi massif n’est pas pris en charge.


## Variables cloud Supabase (première version)

Les blocs **Enregistrer une variable cloud**, **Écrire dans le cloud**, **Lire une variable cloud** et **Supprimer une variable cloud** utilisent la table `public.motamii_user_variables`.

- Chaque valeur est associée à un identifiant d’application, une clé et l’utilisateur actuellement connecté.
- Les opérations utilisent la session Supabase Auth et la clé publique du projet ; aucune clé service-role n’est envoyée au navigateur.
- La politique RLS limite chaque utilisateur à ses propres lignes.
- Les valeurs sont stockées en JSONB. Un nom de variable peut être transmis avec une référence `$nomVariable`.
- Les blocs fonctionnent dans l’aperçu de l’éditeur si Supabase Auth est configuré et si l’utilisateur est connecté.

Cette première version ne fournit pas encore de variables partagées entre plusieurs comptes : chaque utilisateur lit et modifie uniquement ses propres valeurs. Les blocs cloud sont inclus dans les jeux 2D exportés avec Supabase Auth configuré ; ils ne sont pas encore générés dans les sites web autonomes. L’identifiant d’application doit être identique dans tous les blocs qui partagent les mêmes données.


Le panneau de présence en direct affiche les participants connectés dans l'aperçu du jeu. La validation des noms de variables multijoueurs accepte les caractères Unicode ; le client Realtime est initialisé uniquement lorsqu'un abonnement à un salon est demandé.


Le multijoueur rétablit automatiquement la présence après une reconnexion Supabase Realtime et actualise la variable de statut du bloc d'écoute. Les pertes et rétablissements de connexion sont également signalés dans le journal de l'aperçu. La synchronisation complète des états du jeu et les exports autonomes restent à développer.


Le bloc **Synchroniser l’état du jeu** envoie un instantané JSON (par exemple positions, scores et niveau) sous l’événement `motamii-state`. Le bloc **Écouter le salon** reçoit cet instantané dans sa variable `remoteGameState` (personnalisable). Cette première synchronisation est événementielle : elle transmet les instantanés au moment où le bloc est exécuté ; elle ne calcule pas automatiquement les mouvements et ne remplace pas une boucle de synchronisation adaptée au jeu.


Le bloc **Synchroniser l’état du jeu** peut être placé dans la boucle principale du jeu pour publier des instantanés répétés. L’intervalle est configurable de 50 à 2 000 ms (100 ms par défaut, soit au plus 10 publications par seconde). Un limiteur évite les publications plus fréquentes que l’intervalle demandé. Les données reçues restent disponibles via la variable configurée du bloc **Écouter le salon**. Cette approche synchronise des instantanés ; elle ne fournit pas encore l’interpolation visuelle, la prédiction réseau ou une synchronisation spécialisée par type de jeu.


### Affichage des personnages distants dans l’aperçu multijoueur

Quand un bloc **Synchroniser l’état du jeu** publie un objet `state` contenant `sprites`, Motamii affiche les sprites des autres joueurs dans l’aperçu du jeu. Chaque entrée de `sprites` est un objet indexé par nom et peut contenir `x`, `y`, `width`, `height`, `radius`, `direction`, `appearance`, `visible` et `sceneId`. Le nom du joueur peut être fourni dans `playerName` ou `displayName`. Les mises à jour reçues sont animées par une transition visuelle courte. Les sprites distants sont limités à 32 par joueur et 8 joueurs affichés ; les images d’apparence acceptées sont les Data URL et URL HTTP(S). Les blocs de salon, présence, événements et synchronisation d’instantanés disposent aussi d’un runtime dans les jeux 2D exportés. Il reste à valider le fonctionnement avec deux comptes réels, la reconnexion, les limites de débit et les fermetures de salon. L’interpolation et la prédiction réseau avancées restent à développer.


Les sprites distants peuvent aussi transmettre `animation` (ou `animationState`) avec l’une des valeurs `idle`, `walk`, `run` ou `jump`. L’aperçu applique alors une animation CSS légère.

### Images clés et mouvements interpolés\n\nLe nouveau bloc **Animer vers une image clé** (`tween-sprite`) fait évoluer progressivement un sprite vers une cible pendant 40 à 10 000 ms. Il peut animer les coordonnées `x` et `y`, la largeur `width`, la hauteur `height` et l’orientation `degrees`. Les transitions disponibles sont `linear`, `ease-in`, `ease-out` et `ease-in-out`. Les propriétés non indiquées restent inchangées. Le moteur actualise l’aperçu à chaque pas d’animation ; le même bloc est disponible dans les jeux 2D exportés.\n\n### Timeline et prévisualisation des animations

L’Atelier graphique présente les costumes dans une timeline horizontale. On peut sélectionner une image, modifier son nom, la déplacer avant ou après les autres, la supprimer (en conservant toujours au moins une image) et lancer une prévisualisation en boucle. La lecture respecte la durée individuelle de chaque costume. L’ordre affiché dans la timeline est celui transmis au sprite lors de l’association des costumes au bloc **Créer un objet**.

### Durée individuelle des images d’animation

Dans l’Atelier graphique, chaque costume dispose maintenant de sa propre durée d’affichage (40 à 5 000 ms). Règle cette durée après avoir sélectionné un costume, puis associe les costumes au bloc **Créer un objet** : Motamii enregistre les durées dans `costumeDurations`, dans le même ordre que `costumes`. Le bloc **Animer un objet** utilise ces durées image par image dans l’aperçu et dans le jeu 2D exporté ; si aucune durée individuelle n’est fournie, il conserve la durée générale du bloc. Les clones et les données de niveau conservent aussi cette propriété lorsqu’ils copient l’objet.

Les états CSS `idle`, `walk`, `run` et `jump` restent des animations génériques ; l’éditeur ne propose pas encore de timeline avec images clés interpolées ni de synchronisation automatique des animations distantes.


### Séquences d’images clés dans l’éditeur

Le bloc **Séquence d’animation** permet maintenant de construire une trajectoire en plusieurs étapes depuis son inspecteur : ajouter jusqu’à 30 images clés, modifier les coordonnées, la taille et la rotation, régler la durée et la courbe de transition de chaque étape, puis réordonner ou supprimer les images. Les champs laissés vides conservent la valeur précédente. À l’exécution, l’éditeur compile la séquence en mouvements interpolés joués dans l’ordre ; les jeux 2D exportés utilisent le même runtime de mouvements.


La timeline des images clés inclut aussi une **prévisualisation temporelle** dans l’inspecteur : lecture/pause, retour au début, curseur de lecture réglable et repères cliquables pour atteindre chaque étape. Le sprite de démonstration suit les coordonnées et la rotation interpolées selon la courbe de transition de chaque image clé. Cette prévisualisation est indépendante de l’exécution du projet.


### Timeline globale multi-pistes

Sous l’espace de travail, la timeline globale rassemble les séquences d’images clés de chaque sprite, les suites de costumes associées aux blocs de création de sprite et les blocs de lecture audio/musique. Les pistes partagent une même échelle de temps et un curseur de lecture commun ; les clips sont sélectionnables pour revenir au bloc correspondant dans l’inspecteur. Les durées des costumes et des séquences de mouvement proviennent des réglages du projet. Les décalages audio, musique et vidéo sont conservés dans les blocs et utilisent une horloge commune dans l’aperçu et les jeux 2D exportés. Le déplacement du curseur ne lance pas automatiquement les médias ; il restaure leur position lors d’une reprise.


### Blocs IA

Le premier bloc **Demander à l’IA** est disponible dans la catégorie « IA & assistants ». Il envoie une requête POST JSON à un endpoint HTTPS/HTTP configuré par le créateur, avec `prompt`, `systemPrompt`, `model` et `temperature`. Le service doit répondre avec un champ texte `text`, `output` ou `response`. La réponse, le statut (`success` / `error`) et le message d’erreur sont enregistrés dans trois variables configurables.

Le bloc utilise un endpoint backend fourni par le créateur. Les clés API privées doivent rester côté serveur ; Motamii ne demande ni ne stocke de clé secrète dans le projet. Le service doit autoriser les requêtes CORS depuis l’application. Les prochains blocs prévus sont Résumer, Traduire, Classer/Analyser, Conversation IA et Réponse IA pour personnages de jeu. Pour l’instant, le bloc IA est pris en charge dans l’interpréteur de l’aperçu ; la génération autonome des projets exportés et un service IA Motamii intégré restent à réaliser.


## Blocs d’intelligence artificielle

La catégorie « IA & assistants » contient **Demander à l’IA** et **Résumer un texte avec l’IA**. Ces blocs envoient une requête POST JSON à un endpoint HTTP(S) configuré par le créateur, puis stockent la réponse dans une variable. Le bloc de résumé fournit des instructions de résumé par défaut, personnalisables dans l’inspecteur. Le service doit renvoyer un champ `text`, `output` ou `response`. Aucun fournisseur IA n’est activé automatiquement : l’endpoint doit être fourni et les secrets doivent rester côté serveur, jamais dans le navigateur ou dans un projet exporté. Les erreurs et statuts sont disponibles dans les variables configurées.


### Édition directe des clips de la timeline globale

Les clips de la timeline globale peuvent être déplacés par glisser-déposer dans leur piste. Les boutons − et + raccourcissent ou allongent chaque clip par pas de 100 ms. Les placements et durées sont enregistrés dans les données du bloc (durées des costumes, images clés et métadonnées des clips audio) afin de rester présents dans le projet. Les heures de départ et durées éditées sont enregistrées dans les blocs et pilotent les sons, musiques, vidéos et mouvements interpolés dans les runtimes pris en charge. Les cas complexes avec boucles, conditions et effets externes restent à valider.



### Instantanés et reprise du runtime

L’interpréteur sait maintenant capturer un instantané versionné après chaque bloc de premier niveau terminé. Il conserve les variables, listes, sprites, plateformes, scènes, scène active, événements, journal de sortie et compteur d’instructions. Un appel ultérieur à `runBlocks` peut recevoir cet instantané via `resumeSnapshot` et reprendre au prochain bloc de premier niveau, sans réexécuter les blocs déjà terminés. Les instantanés sont également transmis au callback `onCheckpoint`.

Cette première étape est volontairement limitée aux frontières entre blocs de premier niveau : elle ne capture pas encore la position à l’intérieur d’une boucle ou d’une branche, les attentes en cours, les connexions réseau, ni l’état des médias. Le lecteur de la timeline de l’interface n’utilise pas encore ces instantanés ; le repositionnement actuel conserve donc sa limitation de rejouer les blocs ordinaires depuis le début. Le lecteur de timeline conserve maintenant les checkpoints sûrs pendant l’exécution et, lors d’un repositionnement en pause, reprend depuis le dernier checkpoint antérieur au curseur au lieu de rejouer ce préfixe. Pour éviter de perdre des animations déjà programmées, l’interface ne retient que les checkpoints dont le préfixe ne contient pas de piste d’animation de sprite (mouvement interpolé ou animation de costume) ni de clip audio explicitement placé sur la timeline. Les checkpoints conservent aussi l’état des lecteurs audio et vidéo actifs (source, position, volume, boucle et vitesse). Lors d’une reprise à un autre instant, Motamii restaure ces médias et avance leur position selon le temps écoulé ; les médias déjà terminés sont ignorés. Les clips audio planifiés et les animations de sprites restent exclus des checkpoints tant que leur ordonnanceur ne sait pas sérialiser et reconstruire toutes leurs tâches. Les checkpoints couvrent les blocs ordinaires et plusieurs structures de contrôle. Les clips médias et mouvements explicitement planifiés disposent d’une restauration après seek et retour à un point de contrôle. La reprise exacte au milieu d’une attente, d’un effet réseau, d’un salon multijoueur ou d’une branche complexe n’est pas encore garantie ; les effets externes ne peuvent pas toujours être annulés.

### Déclenchement des clips audio depuis la timeline

Les blocs **Lire un son** et **Lire une musique** prennent maintenant en compte leur placement `timelineStartMs` sur l’horloge commune de l’exécution. Les clips audio sont programmés sans bloquer les autres blocs ; un son ponctuel s’arrête automatiquement après `timelineDurationMs` lorsqu’une durée de clip a été définie. Sans durée explicite, le son conserve sa lecture naturelle jusqu’à la fin du fichier. Les placements et durées acceptés sont bornés pour éviter les temporisations excessives. Cette première connexion rend les repères audio réellement exécutables dans l’aperçu ; le démarrage décalé des animations de sprites et la lecture pilotée directement par le curseur de la timeline restent à terminer.


### Animations et costumes sur l’horloge de la timeline

Le moteur de prévisualisation et le runtime des jeux 2D exportés utilisent maintenant une horloge commune pour les pistes temporelles. Les mouvements interpolés (`timelineStartMs`), les changements de costumes (`costumeTimelineStarts`) et les clips audio planifiés (`timelineStartMs`, `timelineDurationMs`) sont programmés sur cette horloge ; un clip audio placé en cours de lecture démarre à son décalage, et les sons à durée définie s’arrêtent à la fin du clip. Les autres blocs peuvent continuer pendant l’attente d’un clip planifié. Les jeux exportés exécutent leurs tâches de timeline en parallèle du script et `motamiiGame.stop()` annule les temporisations et arrête les médias. Le lecteur exporté possède maintenant des commandes Pause/Reprendre et un curseur de 0 à 60 secondes ; l’API `motamiiGame` expose aussi `pause()`, `resume()`, `seek(ms)` et `getPlaybackState()`. Le repositionnement restaure maintenant le dernier point de contrôle disponible avant la position demandée : variables, listes, sprites, plateformes, scènes et costume actif. L’API expose `getCheckpoints()` et `restoreCheckpoint(index)`. `getReplayJournal()` conserve maintenant les indices réels des checkpoints (y compris les trous dus aux instantanés initiaux) et indique pour chaque bloc s’il est sûr dans le périmètre actuel, avec une explication. `getReplaySafetySummary()` fournit le nombre de blocs sûrs/non sûrs et le dernier bloc non sûr. Ce journal sert à auditer la possibilité d’une relecture ; il ne reprend pas encore l’exécution du script et ne garantit pas le déterminisme des effets externes. Les points sont enregistrés au fil de l’exécution (maximum 500) ; les actions externes déjà déclenchées, comme les requêtes réseau ou certains médias, ne sont pas annulées ni rejouées automatiquement. Chaque point expose aussi son numéro de séquence, le type du dernier bloc et un indicateur `replaySafe`. `motamiiGame.getReplayJournal()` permet d’inspecter l’historique et de repérer les blocs dont les effets ne doivent pas être rejoués automatiquement. Cet inventaire prépare la reprise contrôlée, mais ne relance pas encore les scripts.

Le lecteur de jeu exporté propose aussi les boutons **Point de sauvegarde précédent** et **Point de sauvegarde suivant**. Ils naviguent entre les instantanés disponibles pendant que la lecture est en pause, dans leur ordre d’exécution même lorsque plusieurs blocs ont été exécutés au même instant de la timeline. L’API `motamiiGame.previousCheckpoint()` et `motamiiGame.nextCheckpoint()` fournit les mêmes commandes ; les contrôles sont désactivés lorsqu’aucun point correspondant n’est disponible.

## Espaces de code par sprite

L’éditeur propose un espace de scripts global et un espace indépendant pour chaque sprite créé dans l’éditeur de scène. Les espaces conservent leurs chaînes séparément lorsque l’on change de sprite ; les blocs ajoutés dans un espace de sprite préremplissent le champ `name` avec ce sprite lorsque le bloc possède cette propriété. Les scripts de tous les espaces sont réunis lors de l’exécution et de l’export du jeu. Le format de projet `.motamii` conserve également les espaces de code par sprite.

La toile de code dispose de commandes de zoom et d’un défilement horizontal/vertical pour se déplacer dans les scripts. Les blocs ont été réduits pour afficher davantage de code à l’écran. Les chaînes indépendantes sont ajoutées avec « Nouvelle chaîne ».

## Événements d’entrée d’arrière-plan

Chaque espace de codage d’arrière-plan propose maintenant le bloc **À l’entrée de l’arrière-plan**. Il s’exécute au démarrage pour l’arrière-plan initial, puis à chaque changement vers cet arrière-plan, y compris lorsqu’on y revient après avoir visité une autre scène. Le déclencheur est filtré par l’identifiant de la scène et fonctionne dans l’aperçu de l’éditeur ainsi que dans les jeux 2D exportés. Les scripts d’entrée sont des déclencheurs explicites : les autres blocs d’un espace d’arrière-plan ne sont pas relancés automatiquement à chaque visite. Chaque espace de sprite propose aussi **À l’activation du sprite** : ce script s’exécute au démarrage puis lorsque la scène du sprite redevient active. Le runtime conserve les objets masqués entre les scènes au lieu de les recréer, ce qui préserve leur position, leur costume et leurs propriétés en mémoire.
