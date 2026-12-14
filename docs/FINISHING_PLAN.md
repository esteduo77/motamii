# Plan de finition de Motamii Studio

Dernière vérification : 14 décembre 2026  
Derniers changements : blocs d’export, connexions de blocs et endpoint IA sécurisé.
Dépôt de référence : `esteduo77/motamii`, branche `main`  
Site de production : https://motamii.vercel.app

Ce plan transforme les écarts constatés dans le dépôt en étapes de travail vérifiables. Une étape est considérée terminée uniquement lorsque le comportement est présent dans l'éditeur, les runtimes et exports concernés, avec des tests qui passent.

## État général après audit

- Le dépôt `motamii` est le dépôt principal et contient les derniers développements. Le glisser-déposer des piles complètes et l’insertion précise dans les piles imbriquées sont couverts par des tests automatisés.
- `motamii2` est une copie plus ancienne de Motamii, créée le 13 décembre 2026. Ne pas y développer en parallèle.
- Le dépôt `main` contient les dernières corrections d’export, les validations de connecteurs et l’endpoint IA sécurisé. La CI passe sur le commit `0c1a06b73a40842b9ed00dd560884d352d8f7543` : 343/343 tests réussis, 0 échec et compilation réussie. Le déploiement de ce commit est bloqué par la limite quotidienne de l’API Vercel (100 déploiements/jour) ; le dernier déploiement de production confirmé est antérieur à l’ajout du générateur d’adresse fictive.
- Au premier audit, la CI échouait : 297 tests exécutés, 285 réussis et 12 échoués. Cette situation a été corrigée pendant l'étape 1.
- Dernière vérification de l'étape 1 : tous les tests passent et la compilation de production réussit sur le commit `76d10e0924869e78ce855a948db2991beae5cb69`.

## Étape 1 — Stabiliser le projet et rétablir les tests

**Priorité : immédiate**

- [x] Analyser les 12 échecs de la CI et distinguer les défauts du moteur des tests devenus obsolètes.
- [x] Corriger le bloc « Déplacer vers une scène » : son identifiant de destination n'est plus confondu avec la métadonnée qui limite un script à une scène.
- [x] Corriger le filtre de scène dans le runtime de prévisualisation et dans les jeux exportés pour laisser passer les transferts de sprites.
- [x] Corriger la conversion des scripts contenant des attentes : prise en charge des durées exprimées en secondes dans l'éditeur et en millisecondes dans les scripts déjà convertis ; la limite d'exécution reste contrôlée par le moteur.
- [x] Actualiser les tests d'export pour refléter les fonctions et signatures actuelles.
- [x] Relancer la suite complète : tous les tests passent.
- [x] Vérifier la compilation de production : réussie dans GitHub Actions.

**Critère de validation :** atteint — 0 test en échec et compilation de production réussie.

## Étape 2 — Terminer le système de blocs et les extensions

**Priorité : très élevée**

- [ ] Faire l'inventaire de chaque bloc de la palette et indiquer clairement s'il est disponible, partiel ou prévu.
- [ ] Vérifier chaque bloc dans les quatre couches : palette/inspecteur, conversion, runtime de prévisualisation et export.
- [ ] Terminer les blocs Cloud & comptes : variables privées, sauvegarde/lecture/suppression, inscription, connexion, profil et récupération de compte.
- [x] Ajouter les blocs de comptes et de variables cloud au runtime des jeux exportés, avec configuration Supabase publique et vérification de la clé côté export.
- [x] Corriger l’écriture des variables cloud pour transmettre explicitement l’identifiant du propriétaire exigé par les règles RLS.
- [x] Porter les blocs Temps réel dans les jeux exportés : création/rejoindre/quitter les salons, liste des joueurs, événements, présence et canal privé Supabase.
- [x] Ajouter l’envoi périodique de l’état du jeu et la réception des états distants via les événements de salon.
- [x] Relire les valeurs synchronisées à chaque envoi et empêcher les envois concurrents.
- [x] Nettoyer les minuteries de synchronisation et les canaux Realtime à l’arrêt du jeu et à la fermeture de la page.
- [ ] Vérifier le multijoueur avec deux vrais comptes et deux navigateurs, y compris reconnexion, fermeture de salon et limites de débit.
- [x] Terminer les blocs Web & API dans les projets web : requêtes HTTP, lecture de valeurs, clés d’objets, conversion en listes, formatage et affichage JSON.
- [x] Ajouter les blocs JSON manquants au générateur web, corriger les chemins avec index de tableau et valider les noms de variables, URL, en-têtes et chemins interdits.
- [x] Ajouter les requêtes HTTP et les blocs JSON dans le runtime des jeux exportés, avec validation des en-têtes et limites de taille des réponses.
- [ ] Vérifier les requêtes sur des services réels (CORS, erreurs réseau et formats de réponse) et compléter les fonctions restantes.
- [x] Implémenter les blocs de lecture audio/musique, pause, arrêt, volume et lecture vidéo dans les jeux exportés.
- [x] Nettoyer les lecteurs audio/vidéo à la fermeture du jeu et supprimer le lecteur vidéo lorsqu’il est arrêté.
- [ ] Tester réellement les médias sur ordinateur, iPad et téléphone (formats, lecture automatique, autorisations et fichiers distants).
- [x] Ajouter le sélecteur de fichiers image/audio/vidéo aux jeux exportés, avec validation du type MIME et une limite de 8 Mo.
- [x] Remplacer l’étiquette IA par un statut qui indique explicitement que le service serveur sécurisé doit encore être configuré.
- [ ] Retirer les étiquettes « À connecter » uniquement lorsque la fonction est réellement utilisable.
- [x] Interrompre l’export 2D et afficher les blocs non pris en charge au lieu de les ignorer silencieusement (formulaires et vues de données web compris).

**Critère de validation :** aucun bloc présenté comme disponible ne doit être un simple décor ou un passage sans effet.

## Étape 3 — Fiabiliser les jeux 2D exportés

**Priorité : très élevée**

- [x] Porter les scènes, arrière-plans en couleur et images de fond importées dans les jeux exportés : navigation, arrière-plans par scène, sprites et plateformes filtrés par scène.
- [ ] Vérifier en navigateur indépendant les sprites multiples, costumes, dimensions, visibilité, clones et transferts entre scènes.
- [x] Ajouter les plateformes, collisions circulaires, gravité, sauts, limites du terrain, commandes clavier et commandes tactiles dans le runtime 2D exporté.
- [ ] Valider le comportement de la physique et des plateformes dans un navigateur indépendant, sur plusieurs appareils.
- [x] Porter les déclencheurs d’entrée de scène et d’activation de sprite dans le runtime exporté.
- [ ] Tester ces déclencheurs sur un jeu exporté complet.
- [ ] Terminer et tester l’export des ressources dessinées et importées par l’atelier de sprites.
- [ ] Vérifier la caméra, le défilement et les dimensions du monde dans des jeux exportés réels.
- [ ] Ouvrir un jeu exporté complet dans un navigateur indépendant pour valider la navigation et les images de fond.
- [ ] Ajouter des projets de démonstration exportés pour tester les parcours complets.

**Critère de validation :** un jeu créé dans Motamii doit conserver son comportement après export et ouverture hors de l'éditeur.

## Étape 4 — Achever la timeline et l'animation

**Priorité : élevée**

- [x] Ajouter une piste vidéo à la timeline, avec déplacement, redimensionnement et durée éditable jusqu’à 10 minutes.
- [x] Synchroniser le démarrage et l’arrêt des clips vidéo avec l’horloge de lecture des jeux exportés.
- [x] Afficher les clips vidéo actifs lors du déplacement manuel du curseur, sans lancer automatiquement leur lecture.
- [x] Synchroniser les pistes audio, musique et vidéo sur l’horloge de lecture des jeux exportés, avec des décalages par piste identiques à l’aperçu.
- [x] Conserver et valider les heures de départ et durées des clips lors de la conversion des blocs de l’éditeur.
- [x] Restaurer les clips audio/vidéo et les animations planifiées après un déplacement du curseur ou un retour à un point de contrôle.
- [ ] Vérifier en lecture réelle les cas de boucles, de branchements conditionnels et les effets externes lors d’un retour arrière.
- [ ] Distinguer clairement les blocs rejouables des actions externes qui ne peuvent pas être annulées.
- [ ] Vérifier lecture, pause, reprise, vitesse, déplacement du curseur et arrêt dans l'aperçu et dans les jeux exportés.
- [ ] Tester les timelines longues et les changements de scène pendant la lecture.

**Critère de validation :** le même projet donne une lecture cohérente dans l'éditeur et dans le jeu exporté.

## Étape 5 — Rendre les blocs IA réellement utilisables

**Priorité : élevée, après sécurisation du serveur**

- [x] Créer `api/ai.js`, un endpoint Vercel côté serveur qui protège la clé AI Gateway et vérifie le jeton Supabase.
- [x] Ajouter les quotas persistants Supabase dans un schéma privé (5 requêtes/minute et 30/jour/utilisateur), sans accès direct des rôles publics, ainsi que les limites de taille/durée.
- [x] Gérer les erreurs du fournisseur, les réponses vides, les limites de prompt et les délais d’attente.
- [x] Configurer `SUPABASE_URL` et `SUPABASE_ANON_KEY` dans les variables Vercel Production et Preview.
- [x] Appliquer et vérifier la migration Supabase `motamii_ai_request_limits` ; RLS activée, fonction limitée au rôle authenticated et accès anon refusé.
- [x] Sélectionner `openai/gpt-4.1-mini` dans `MOTAMII_AI_MODEL` pour Production et Preview.
- [ ] Vérifier la disponibilité de `VERCEL_OIDC_TOKEN` dans les fonctions de production ou configurer une clé `AI_GATEWAY_API_KEY` privée ; aucune clé n’a été créée.
- [ ] Effectuer une vraie requête IA avec un compte de test et vérifier les quotas.
- [x] Connecter les blocs Demander à l’IA et Résumer à l’endpoint sécurisé ; transmettre le jeton Supabase depuis l’aperçu et les jeux exportés.
- [x] Porter le bloc Résumer dans l’aperçu avec une consigne de résumé par défaut lorsqu’elle n’est pas renseignée.
- [ ] Ajouter les blocs Traduire, Reformuler, Classer et Conversation.
- [ ] Définir les données envoyées au fournisseur et informer clairement les utilisateurs.
- [ ] Tester l'absence de fuite de clé dans le navigateur, les projets et les exports.

**Critère de validation :** les blocs IA fonctionnent avec un fournisseur configuré sans exposer de secret dans le code public.

## Étape 6 — Consolider l'expérience de création sur ordinateur et tablette

**Priorité : élevée**

- [ ] Vérifier le glisser-déposer des blocs à la souris et au toucher.
- [x] Renforcer la validation des connecteurs lors des déplacements entre chaînes et ajouter les emplacements imbriqués pour les événements d’entrée de scène et de sprite.
- [x] Déplacer une pile complète (bloc sélectionné et suite connectée) entre colonnes, blocs imbriqués et logements de conditions/boucles, à la souris et au toucher ; valider la pile entière avant insertion.
- [x] Insérer un nouveau bloc de la bibliothèque exactement avant/après un bloc dans une pile imbriquée, y compris au glisser-déposer tactile.
- [x] Calculer l'indication de compatibilité à partir de la destination complète, y compris les blocs déjà présents, plutôt qu'à partir du seul bloc survolé.
- [x] Renforcer le défilement vertical des panneaux, de la bibliothèque et de la zone de code, avec inertie et gestes tactiles.
- [ ] Vérifier visuellement le défilement et les connexions puzzle sur ordinateur, iPad et téléphone.
- [ ] Tester l'éditeur sur iPad et sur téléphone : sélection, clavier, zoom, aperçu et panneaux.
- [ ] Vérifier que la scène entière reste visible dans l'aperçu et que les commandes tactiles sont configurables.
- [ ] Améliorer les messages d'erreur et les indications lorsqu'une action est impossible.
- [x] Restaurer le tutoriel animé de démarrage, l’afficher ouvert par défaut et le placer juste sous l’en-tête.
- [x] Adapter le cadrage de l’aperçu pour afficher toute la scène, centrée, dans les formats ordinateur et téléphone.
- [ ] Vérifier visuellement ce cadrage et le tutoriel sur de vrais écrans ordinateur, iPad et téléphone.

**Critère de validation :** les opérations essentielles sont réalisables sans souris et sans blocage de défilement.

## Étape 7 — Finaliser les formats d'export et les projets exemples

**Priorité : moyenne à élevée**

- [ ] Vérifier l'export HTML/CSS/JavaScript des projets web et les ressources associées dans un navigateur indépendant.
- [x] Distinguer les blocs web non pris en charge par l’export 2D et interrompre l’export avec une explication au lieu d’omettre ces blocs.
- [ ] Auditer toutes les catégories et toutes les cibles d’export pour compléter la matrice de compatibilité.
- [ ] Définir la portée réelle de l'export mobile et des scripts/automatisations ; ne pas afficher ces cibles comme prêtes avant leur générateur.
- [ ] Ajouter des exemples simples : site, formulaire, jeu de plateforme, jeu multi-scènes, jeu multijoueur et application connectée à une API.
- [x] Ajouter un générateur d’adresse e-mail de démonstration `@example.invalid`, non distribuable, dans l’éditeur, l’aperçu et les exports web/2D.
- [ ] Créer un vrai service d’envoi e-mail côté serveur après choix d’un fournisseur, d’un domaine et configuration DNS ; ne jamais présenter une adresse fictive comme une boîte réelle.
- [ ] Vérifier l'import/export des fichiers Motamii et la conservation des scènes, sprites, costumes et blocs.

**Critère de validation :** chaque format annoncé dispose d'un export testable et d'un exemple documenté.

## Étape 8 — Vérification finale et publication

**Priorité : finale**

- [x] Exécuter tous les tests unitaires sur le commit `0c1a06b73a40842b9ed00dd560884d352d8f7543` : 343/343 réussis dans GitHub Actions.
- [x] Compiler l'application sur ce commit : compilation réussie dans GitHub Actions.
- [x] Exécuter la compilation de production sur ce commit : réussie.
- [ ] Déployer le commit `0c1a06b73a40842b9ed00dd560884d352d8f7543` : Vercel a refusé la création, limite quotidienne API atteinte ; le domaine de production pointe toujours vers le dernier déploiement antérieur.
- [ ] Vérifier les parcours principaux dans un navigateur ordinateur, sur iPad et sur téléphone.
- [ ] Vérifier les exports téléchargés et ouverts dans un navigateur indépendant.
- [x] Vérifier les avertissements de sécurité Supabase : aucune alerte retournée, contrôle de sécurité terminé.
- [ ] Tester réellement les connexions Supabase et les règles d’accès avec deux comptes de test.
- [ ] Vérifier le déploiement Vercel et les journaux d'erreurs après publication.
- [x] Actualiser le README et la feuille de route sur les exports 2D, les blocs non pris en charge et le service IA sécurisé.
- [ ] Réviser à nouveau les documents après les essais navigateur et l’activation du service IA.

**Critère de validation :** CI verte, site publié, exports testés et aucune fonction annoncée comme terminée sans test correspondant.

---

## Règles de suivi

- Développer uniquement dans `esteduo77/motamii` sur `main`, sauf création volontaire d'une branche de test.
- Après chaque étape : tests ciblés, suite complète, compilation, puis vérification Vercel.
- Ne pas déclarer une fonction terminée si elle ne fonctionne que dans l'aperçu alors que l'export est aussi annoncé.
- Conserver les fonctionnalités déjà validées : tutoriel animé d'accueil, création de plusieurs sprites et amélioration du défilement tactile de la bibliothèque.
