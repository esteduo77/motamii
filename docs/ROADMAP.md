# Feuille de route des blocs Motamii

Ce document distingue les blocs prévus des blocs déjà exécutables. Une fonctionnalité n'est annoncée comme disponible que lorsqu'elle existe dans le catalogue, le convertisseur, le runtime, les tests et les exports concernés.

## Blocs d'intelligence artificielle — prévus

Les blocs IA seront regroupés dans une catégorie **Intelligence artificielle**. Ils utiliseront un fournisseur configuré par le créateur de l'application (ou un service serveur sécurisé). Aucune clé secrète de fournisseur ne devra être intégrée dans le navigateur ou dans un export public.

### Conversation et génération de texte
- **Envoyer une instruction à l'IA** : envoyer un prompt et recevoir une réponse.
- **Générer du texte** : rédiger un texte à partir d'une consigne.
- **Continuer une conversation** : conserver un historique de conversation dans une variable ou une session.
- **Réinitialiser la conversation** : effacer l'historique de la session.
- **Résumer un texte** : produire une version courte d'un contenu.
- **Reformuler un texte** : changer le ton, le style ou le niveau de langage.
- **Traduire avec l'IA** : traduire un texte vers une langue choisie.
- **Classer un texte** : choisir une catégorie parmi une liste fournie.
- **Analyser le sentiment** : identifier une tonalité générale.
- **Extraire des données structurées** : récupérer des champs et produire un objet JSON conforme à un schéma.

### Images, audio et vision
- **Analyser une image** : répondre à une question sur une image fournie.
- **Décrire une image** : générer une description textuelle.
- **Générer une image** : créer une image à partir d'une consigne.
- **Transcrire un audio** : transformer la parole en texte.
- **Lire un texte à voix haute** : synthèse vocale avec choix de voix disponibles.
- **Analyser un audio** : extraire une transcription ou des informations utiles.

### Assistants et automatisation
- **Créer un assistant IA** : définir une consigne système et un comportement.
- **Appeler un outil autorisé** : permettre à un assistant d'utiliser uniquement les actions explicitement autorisées par le créateur.
- **Choisir un modèle** : sélectionner parmi les modèles réellement proposés par le fournisseur configuré.
- **Régler la créativité** : contrôler les paramètres pris en charge par le fournisseur.
- **Vérifier le résultat** : tester si la réponse respecte un format ou des règles définis.
- **Gérer les erreurs IA** : récupérer le statut, l'erreur et les limites de consommation.

### Règles de conception
- Les blocs IA seront asynchrones et devront gérer chargement, résultat, erreur et annulation.
- Les réponses pourront être stockées dans des variables ou des listes.
- Les coûts seront signalés dans l'estimateur avant publication ; aucun tarif ne sera inventé.
- Les clés API privées resteront côté serveur (proxy ou fonction serveur), jamais dans les projets exportés.
- Le créateur devra informer les utilisateurs lorsque leurs données sont envoyées à un fournisseur IA.
- Les applications devront pouvoir fonctionner sans IA si aucun fournisseur n'est configuré.
- Les limites de taille, de durée, de débit et de coût seront explicites.
- Les outils d'un assistant seront limités à une liste d'actions autorisées, sans exécution arbitraire de code.

## Multijoueur — état actuel

Les blocs **Créer un salon**, **Rejoindre un salon** et **Quitter un salon** sont maintenant présents dans l'éditeur et dans le runtime de prévisualisation. Ils utilisent Supabase Auth et les fonctions RPC sécurisées de la migration `0004_multiplayer_room_actions.sql`.

La présence en direct est maintenant activée avec Supabase Realtime Presence sur des canaux privés. Seuls les membres authentifiés d'un salon peuvent lire ou publier les messages de présence, grâce aux politiques sur `realtime.messages` de la migration `0007_room_presence.sql`. Le bloc **Écouter le salon** renseigne aussi une variable (par défaut `roomPresence`) avec les joueurs actuellement en ligne et met cette variable à jour lors des arrivées et départs.

Un panneau visuel est maintenant affiché dans l'aperçu du jeu lorsqu'au moins un joueur est en ligne. Il présente le nombre de joueurs connectés, leurs avatars initials et un identifiant court lorsque le profil public n'est pas disponible. Le panneau se met à jour à chaque événement de présence.

La reconnexion automatique est maintenant gérée par le client Supabase Realtime : les retours à l'état connecté réenregistrent la présence du joueur, renouvellent la session si elle approche de son expiration et actualisent la variable de statut du bloc (**reconnecting**, **connected** ou **disconnected**). Le journal de l'aperçu signale la perte et le rétablissement de la connexion.

Restent à réaliser : synchronisation des états de jeu et support complet dans les exports autonomes. Le code d'invitation ne remplace pas l'authentification.

## Principe général

Motamii conserve un éditeur et un format de blocs communs. Chaque famille de blocs doit être implémentée et testée dans les runtimes et générateurs qui la prennent en charge. Les projets de l'éditeur restent exportés/importés sous forme de fichiers ; les services cloud servent aux applications créées, pas à sauvegarder l'éditeur.


Le bloc **Synchroniser l’état du jeu** envoie un instantané JSON (par exemple positions, scores et niveau) sous l’événement `motamii-state`. Le bloc **Écouter le salon** reçoit cet instantané dans sa variable `remoteGameState` (personnalisable). Cette première synchronisation est événementielle : elle transmet les instantanés au moment où le bloc est exécuté ; elle ne calcule pas automatiquement les mouvements et ne remplace pas une boucle de synchronisation adaptée au jeu.


Le bloc **Synchroniser l’état du jeu** peut être placé dans la boucle principale du jeu pour publier des instantanés répétés. L’intervalle est configurable de 50 à 2 000 ms (100 ms par défaut, soit au plus 10 publications par seconde). Un limiteur évite les publications plus fréquentes que l’intervalle demandé. Les données reçues restent disponibles via la variable configurée du bloc **Écouter le salon**.

Dans l’aperçu Motamii, les instantanés contenant une propriété `sprites` affichent maintenant les personnages distants. Chaque sprite peut fournir `x`, `y`, `width`, `height`, `radius`, `direction`, `appearance`, `visible` et `sceneId`. Les positions et orientations bénéficient d’une transition visuelle courte. L’aperçu limite l’affichage à 8 joueurs et 32 sprites par joueur ; les joueurs sont retirés de la scène lorsqu’ils quittent la présence. La synchronisation des personnages dans les exports autonomes, l’interpolation temporelle avancée et la prédiction réseau restent à réaliser.


Les sprites distants de l’aperçu prennent également en charge quatre états visuels simples (`idle`, `walk`, `run`, `jump`) via la propriété `animation` ou `animationState`, avec respect de la préférence système de réduction des animations.

Le moteur prend maintenant en charge le bloc `tween-sprite` pour interpoler progressivement position, largeur, hauteur et rotation avec quatre courbes de transition (`linear`, `ease-in`, `ease-out`, `ease-in-out`), dans l’aperçu et les jeux 2D exportés.\n\nL’Atelier graphique propose une timeline horizontale : sélection, renommage, réorganisation, suppression sécurisée des images et prévisualisation en boucle. La lecture respecte la durée individuelle (40 à 5 000 ms) de chaque costume. Les durées sont transférées au sprite par `costumeDurations` et respectées par le bloc **Animer un objet** dans l’aperçu et l’export 2D. Une timeline d’images clés interpolées est maintenant disponible dans l’inspecteur du bloc **Séquence d’animation** : jusqu’à 30 étapes peuvent être ajoutées, réglées, réordonnées et prévisualisées par exécution. La synchronisation distante de ces séquences et une timeline visuelle globale multi-pistes restent à construire.


La timeline d’images clés dispose maintenant d’une prévisualisation temporelle intégrée à l’inspecteur : lecture/pause, retour au début, curseur de lecture et repères cliquables. Le sprite de démonstration suit la position et la rotation interpolées. Une timeline globale multi-pistes synchronisée avec les costumes et les sons reste à développer.

La première vue de **timeline globale multi-pistes** est ajoutée sous l’espace de travail. Elle regroupe les séquences de mouvement, les pistes de costumes et les événements de lecture audio/musique sur une échelle temporelle commune, avec lecture, pause, retour au début, curseur partagé et sélection des clips pour ouvrir le bloc source. Les repères audio sont actuellement indicatifs ; restent à construire l’édition des placements/durées audio et l’exécution réellement synchronisée de toutes les pistes dans le runtime.


## IA & assistants

- [x] Premier bloc « Demander à l’IA » dans la palette, avec consigne, instructions système, modèle, créativité et variables de réponse/statut/erreur.
- [x] Appel POST vers un endpoint backend configurable ; aucune clé privée n’est enregistrée dans le projet.
- [x] Tests de conversion, validation, succès et erreurs réseau/HTTP.
- [ ] Connecteur IA Motamii hébergé (secrets côté serveur, quotas, contrôle des coûts et protection anti-abus).
- [ ] Blocs dédiés : Résumer, Traduire, Classer/Analyser, Conversation IA, personnage de jeu IA.
- [ ] Prise en charge complète des blocs IA dans les runtimes et exports autonomes.


### Édition de la timeline globale

- [x] Déplacer les clips sur leur piste par glisser-déposer.
- [x] Ajuster les durées des clips par pas de 100 ms.
- [x] Conserver les placements et durées dans les données du projet.
- [x] Déclencher les blocs de lecture audio/musique selon leur placement `timelineStartMs`, sans bloquer l’exécution des autres blocs ; arrêter les clips sonores selon `timelineDurationMs`.
- [x] Déclencher les animations interpolées et changements de costumes selon leurs placements sur la même horloge que l’audio dans l’aperçu Motamii.
- [x] Relier le bouton **Lire le projet** de la timeline à l’exécution réelle du programme dans l’aperçu et le bouton **Arrêter** à l’annulation du runtime.
- [x] Ajouter une vraie pause/reprise sans redémarrer : l’horloge partagée suspend et reprend les attentes, animations, costumes et événements audio planifiés.
- [x] Ajouter le réglage de vitesse de lecture (0,5× à 2×) sur l’horloge commune et les médias audio/vidéo actifs.
- [x] Autoriser le repositionnement du curseur en pause et relancer les pistes temporelles à l’offset choisi (progression des interpolations, état des costumes et décalage des clips audio).
- [x] Base des instantanés d’exécution : capture/restauration versionnée de l’état (variables, listes, sprites, plateformes, scènes, événements et sortie) et reprise après un bloc de premier niveau terminé.
- [~] Le lecteur de timeline utilise les derniers checkpoints sûrs lors d’un repositionnement en pause ; les branches conditionnelles `if`, y compris imbriquées, et les boucles `repeat` / `while` reprennent sans rejouer les instructions déjà terminées. Les checkpoints restaurent maintenant aussi les lecteurs audio/vidéo actifs (source, position, volume, boucle et vitesse), en tenant compte du temps écoulé lors du repositionnement. Les clips audio explicitement planifiés et les animations de sprites restent exclus des checkpoints jusqu’à la sérialisation complète de leurs tâches.
- [x] Porter l’horloge commune dans les jeux exportés : mouvements interpolés, séquences de costumes, démarrage décalé des sons/musiques, position de lecture initiale et arrêt des clips audio à durée définie ; les tâches planifiées s’exécutent en parallèle du script et sont annulées à l’arrêt du jeu.
- [x] Ajouter les commandes Pause/Reprendre et un curseur de repositionnement (0 à 60 s) dans le lecteur autonome exporté, avec les méthodes `motamiiGame.pause()`, `resume()`, `seek(ms)` et `getPlaybackState()`.
- [x] Ajouter des points de contrôle d’état dans le lecteur exporté (variables, listes, sprites, plateformes, scènes et costumes), restaurés lors du repositionnement.
- [x] Ajouter la navigation vers le point de sauvegarde précédent/suivant dans le lecteur exporté et dans l’API `motamiiGame`.
- [x] Garantir la navigation dans l’ordre réel d’exécution lorsque plusieurs checkpoints partagent le même horodatage.
- [x] Enregistrer un journal de checkpoints avec séquence, type de bloc et indicateur de sûreté de relecture ; exposer `motamiiGame.getReplayJournal()` pour identifier les blocs réexécutables sans effet externe.
- [x] Corriger les indices du journal pour qu’ils correspondent aux vrais checkpoints et exposer `getReplaySafetySummary()` avec le décompte des blocs sûrs/non sûrs et le dernier bloc non sûr.
- [ ] Étendre le retour arrière aux effets externes (réseau, médias et autres actions non réversibles) et à une relecture déterministe des blocs.

## Scripts déclenchés à l’entrée d’un arrière-plan

Chaque espace de codage d’arrière-plan peut commencer par le bloc **À l’entrée de l’arrière-plan**. Son corps s’exécute au démarrage pour la scène initiale, puis à chaque changement vers la scène correspondante, y compris lors d’un retour à une scène déjà visitée. Le déclenchement est filtré par identifiant de scène et disponible dans l’aperçu de l’éditeur et le runtime des jeux 2D exportés. Les autres scripts de l’arrière-plan ne sont pas rejoués automatiquement : ils doivent être placés dans ce déclencheur pour s’exécuter à chaque entrée. Pour les sprites, le bloc **À l’activation du sprite** lance le script associé au démarrage puis à chaque activation de sa scène. Les sprites visibles créés ou clonés pendant l’exécution déclenchent également leur script dès leur apparition dans la scène active, dans l’aperçu de l’éditeur et les jeux exportés. Les sprites restent en mémoire lorsqu’ils sont masqués par un changement de scène, afin de conserver leur position, leur costume et leurs propriétés pendant la session.


## Cycle de vie des scripts de sprites

Le moteur dispose d’un gestionnaire de cycle de vie indépendant par sprite : démarrer, mettre en pause, reprendre ou arrêter un script, individuellement ou pour tous les sprites. Chaque script possède sa propre horloge et son propre signal d’annulation. Cette brique moteur est testée ; son raccordement aux commandes visibles de l’éditeur et aux contrôles des jeux exportés reste à faire.
