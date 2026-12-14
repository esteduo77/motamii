# Plan de finition de Motamii Studio

Dernière vérification : 14 décembre 2026  
Dépôt de référence : `esteduo77/motamii`, branche `main`  
Site de production : https://motamii.vercel.app

Ce plan transforme les écarts constatés dans le dépôt en étapes de travail vérifiables. Une étape est considérée terminée uniquement lorsque le comportement est présent dans l'éditeur, les runtimes et exports concernés, avec des tests qui passent.

## État général après audit

- Le dépôt `motamii` est le dépôt principal et contient les derniers développements.
- `motamii2` est une copie plus ancienne de Motamii, créée le 13 décembre 2026. Ne pas y développer en parallèle.
- La dernière version de `motamii` est publiée sur Vercel en production.
- La CI du commit audité a échoué : 297 tests exécutés, 285 réussis et 12 échoués. L'étape de compilation a été ignorée à cause de cet échec.
- Les échecs concernent notamment le déplacement de sprites entre scènes, la conversion des blocs de transfert de scène, des assertions du runtime exporté qui ne correspondent plus au code et des scripts de sprites qui échouent à la validation d'un bloc d'attente.

## Étape 1 — Stabiliser le projet et rétablir les tests

**Priorité : immédiate**

- [ ] Reproduire localement les 12 échecs de la CI et les classer entre bug réel et test devenu obsolète.
- [ ] Corriger le bloc « Déplacer vers une scène » dans le runtime de prévisualisation : la scène cible doit être appliquée et une scène inexistante doit produire une erreur.
- [ ] Corriger la conversion du bloc de transfert de scène et conserver un format de sortie stable.
- [ ] Corriger la conversion des scripts d'événements contenant des attentes : les durées en millisecondes et en secondes doivent être traitées sans ambiguïté.
- [ ] Mettre à jour les tests du runtime exporté pour vérifier son comportement réel plutôt que des fragments de code devenus obsolètes.
- [ ] Relancer toute la suite de tests et la compilation de production.
- [ ] Vérifier que la CI GitHub passe entièrement avant de poursuivre.

**Critère de validation :** 0 test en échec, compilation réussie et aucun avertissement nouveau non expliqué.

## Étape 2 — Terminer le système de blocs et les extensions

**Priorité : très élevée**

- [ ] Faire l'inventaire de chaque bloc de la palette et indiquer clairement s'il est disponible, partiel ou prévu.
- [ ] Vérifier chaque bloc dans les quatre couches : palette/inspecteur, conversion, runtime de prévisualisation et export.
- [ ] Terminer les blocs Cloud & comptes : variables privées, sauvegarde/lecture/suppression, inscription, connexion, profil et récupération de compte.
- [ ] Terminer les blocs Temps réel : salons, joueurs, événements, présence et synchronisation des données.
- [ ] Terminer les blocs Web & API : requêtes, extraction JSON, conversion en listes et affichage des données.
- [ ] Terminer les blocs Média : import et lecture audio/vidéo, pause, arrêt, volume et comportement dans les exports.
- [ ] Retirer les étiquettes « À connecter » uniquement lorsque la fonction est réellement utilisable.
- [ ] Afficher un avertissement précis lorsqu'un bloc n'est pas pris en charge par une cible d'export.

**Critère de validation :** aucun bloc présenté comme disponible ne doit être un simple décor ou un passage sans effet.

## Étape 3 — Fiabiliser les jeux 2D exportés

**Priorité : très élevée**

- [ ] Porter les scènes, arrière-plans et images de fond dans les jeux exportés.
- [ ] Vérifier les sprites multiples, costumes, dimensions, visibilité, clones et transferts entre scènes.
- [ ] Terminer le comportement des plateformes, collisions, gravité, sauts et contrôles clavier/tactiles dans l'export.
- [ ] Vérifier les événements d'entrée de scène et d'activation de sprite.
- [ ] Terminer l'export des ressources dessinées et importées par l'atelier de sprites.
- [ ] Vérifier la caméra, le défilement et les dimensions du monde.
- [ ] Ajouter des projets de démonstration exportés pour tester les parcours complets.

**Critère de validation :** un jeu créé dans Motamii doit conserver son comportement après export et ouverture hors de l'éditeur.

## Étape 4 — Achever la timeline et l'animation

**Priorité : élevée**

- [ ] Terminer le déplacement, le redimensionnement et la durée des clips audio et vidéo.
- [ ] Synchroniser toutes les pistes sur une seule horloge.
- [ ] Corriger les limites du retour arrière : les tâches audio planifiées et les animations doivent être restaurées correctement.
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
- [ ] Vérifier que les panneaux et bibliothèques peuvent toujours défiler vers le haut et vers le bas.
- [ ] Tester l'éditeur sur iPad et sur téléphone : sélection, clavier, zoom, aperçu et panneaux.
- [ ] Vérifier que la scène entière reste visible dans l'aperçu et que les commandes tactiles sont configurables.
- [ ] Améliorer les messages d'erreur et les indications lorsqu'une action est impossible.
- [ ] Compléter le tutoriel de démarrage avec des exemples manipulables.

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

- [ ] Exécuter tous les tests unitaires.
- [ ] Exécuter la compilation de production.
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
