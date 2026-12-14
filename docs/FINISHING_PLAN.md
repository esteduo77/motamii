# Plan de finition de Motamii Studio

Dernière vérification : 14 décembre 2026  
Dépôt de référence : `esteduo77/motamii`, branche `main`  
Site de production : https://motamii.vercel.app

Ce plan transforme les écarts constatés dans le dépôt en étapes de travail vérifiables. Une étape est considérée terminée uniquement lorsque le comportement est présent dans l'éditeur, les runtimes et exports concernés, avec des tests qui passent.

## État général après audit

- Le dépôt `motamii` est le dépôt principal et contient les derniers développements.
- `motamii2` est une copie plus ancienne de Motamii, créée le 13 décembre 2026. Ne pas y développer en parallèle.
- La dernière version applicative vérifiée (`15fb5525a4cda34c1c1d340e26d753582a2101c6`) est publiée sur Vercel en production ; l’alias `https://motamii.vercel.app` pointe sur ce déploiement.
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
- [ ] Vérifier le multijoueur avec deux vrais comptes et deux navigateurs, y compris reconnexion, fermeture de salon et limites de débit.
- [x] Terminer les blocs Web & API dans les projets web : requêtes HTTP, lecture de valeurs, clés d’objets, conversion en listes, formatage et affichage JSON.
- [x] Ajouter les blocs JSON manquants au générateur web, corriger les chemins avec index de tableau et valider les noms de variables, URL, en-têtes et chemins interdits.
- [x] Ajouter les requêtes HTTP et les blocs JSON dans le runtime des jeux exportés, avec validation des en-têtes et limites de taille des réponses.
- [ ] Vérifier les requêtes sur des services réels (CORS, erreurs réseau et formats de réponse) et compléter les fonctions restantes.
- [x] Implémenter les blocs de lecture audio/musique, pause, arrêt, volume et lecture vidéo dans les jeux exportés.
- [x] Nettoyer les lecteurs audio/vidéo à la fermeture du jeu et supprimer le lecteur vidéo lorsqu’il est arrêté.
- [ ] Tester réellement les médias sur ordinateur, iPad et téléphone (formats, lecture automatique, autorisations et fichiers distants).
- [x] Ajouter le sélecteur de fichiers image/audio/vidéo aux jeux exportés, avec validation du type MIME et une limite de 8 Mo.
- [ ] Retirer les étiquettes « À connecter » uniquement lorsque la fonction est réellement utilisable.
- [ ] Afficher un avertissement précis lorsqu'un bloc n'est pas pris en charge par une cible d'export.

**Critère de validation :** aucun bloc présenté comme disponible ne doit être un simple décor ou un passage sans effet.

## Étape 3 — Fiabiliser les jeux 2D exportés

**Priorité : très élevée**

- [x] Porter les scènes, arrière-plans en couleur et images de fond importées dans les jeux exportés : navigation, arrière-plans par scène, sprites et plateformes filtrés par scène.
- [ ] Vérifier en navigateur indépendant les sprites multiples, costumes, dimensions, visibilité, clones et transferts entre scènes.
- [ ] Terminer le comportement des plateformes, collisions, gravité, sauts et contrôles clavier/tactiles dans l'export.
- [ ] Vérifier les événements d'entrée de scène et d'activation de sprite.
- [ ] Terminer l'export des ressources dessinées et importées par l'atelier de sprites.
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

- [ ] Créer un connecteur IA côté serveur pour protéger les clés privées.
- [ ] Ajouter une configuration de fournisseur et un contrôle des quotas et des coûts.
- [ ] Gérer chargement, annulation, erreurs, limites de taille et réponses trop longues.
- [ ] Ajouter les blocs Résumer, Traduire, Reformuler, Classer et Conversation.
- [ ] Définir les données envoyées au fournisseur et informer clairement les utilisateurs.
- [ ] Tester l'absence de fuite de clé dans le navigateur, les projets et les exports.

**Critère de validation :** les blocs IA fonctionnent avec un fournisseur configuré sans exposer de secret dans le code public.

## Étape 6 — Consolider l'expérience de création sur ordinateur et tablette

**Priorité : élevée**

- [ ] Vérifier le glisser-déposer des blocs à la souris et au toucher.
- [ ] Terminer les connexions réelles entre blocs et les emplacements imbriqués, au-delà de leur apparence visuelle.
- [x] Renforcer le défilement vertical des panneaux, de la bibliothèque et de la zone de code, avec inertie et gestes tactiles.
- [ ] Vérifier visuellement le défilement sur ordinateur, iPad et téléphone.
- [ ] Tester l'éditeur sur iPad et sur téléphone : sélection, clavier, zoom, aperçu et panneaux.
- [ ] Vérifier que la scène entière reste visible dans l'aperçu et que les commandes tactiles sont configurables.
- [ ] Améliorer les messages d'erreur et les indications lorsqu'une action est impossible.
- [x] Restaurer le tutoriel animé de démarrage, l’afficher ouvert par défaut et le placer juste sous l’en-tête.
- [x] Adapter le cadrage de l’aperçu pour afficher toute la scène, centrée, dans les formats ordinateur et téléphone.
- [ ] Vérifier visuellement ce cadrage et le tutoriel sur de vrais écrans ordinateur, iPad et téléphone.

**Critère de validation :** les opérations essentielles sont réalisables sans souris et sans blocage de défilement.

## Étape 7 — Finaliser les formats d'export et les projets exemples

**Priorité : moyenne à élevée**

- [ ] Vérifier l'export HTML/CSS/JavaScript et les ressources associées.
- [ ] Distinguer clairement les fonctions prises en charge pour les pages web, les jeux 2D et les autres cibles.
- [ ] Définir la portée réelle de l'export mobile et des scripts/automatisations ; ne pas afficher ces cibles comme prêtes avant leur générateur.
- [ ] Ajouter des exemples simples : site, formulaire, jeu de plateforme, jeu multi-scènes, jeu multijoueur et application connectée à une API.
- [ ] Vérifier l'import/export des fichiers Motamii et la conservation des scènes, sprites, costumes et blocs.

**Critère de validation :** chaque format annoncé dispose d'un export testable et d'un exemple documenté.

## Étape 8 — Vérification finale et publication

**Priorité : finale**

- [x] Exécuter tous les tests unitaires sur le commit `15fb5525a4cda34c1c1d340e26d753582a2101c6` : GitHub Actions réussie.
- [x] Exécuter la compilation de production sur ce commit : réussie.
- [x] Vérifier le déploiement Vercel de ce commit : état `READY`, cible production, alias `motamii.vercel.app`.
- [ ] Vérifier les parcours principaux dans un navigateur ordinateur, sur iPad et sur téléphone.
- [ ] Vérifier les exports téléchargés et ouverts dans un navigateur indépendant.
- [ ] Vérifier les connexions Supabase et les règles de sécurité des données.
- [ ] Vérifier le déploiement Vercel et les journaux d'erreurs après publication.
- [ ] Mettre à jour le README et cette feuille de route avec les fonctions réellement terminées.

**Critère de validation :** CI verte, site publié, exports testés et aucune fonction annoncée comme terminée sans test correspondant.

---

## Règles de suivi

- Développer uniquement dans `esteduo77/motamii` sur `main`, sauf création volontaire d'une branche de test.
- Après chaque étape : tests ciblés, suite complète, compilation, puis vérification Vercel.
- Ne pas déclarer une fonction terminée si elle ne fonctionne que dans l'aperçu alors que l'export est aussi annoncé.
- Conserver les fonctionnalités déjà validées : tutoriel animé d'accueil, création de plusieurs sprites et amélioration du défilement tactile de la bibliothèque.
