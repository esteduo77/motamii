# Motamii Studio

Motamii Studio est un éditeur visuel en blocs destiné à une équipe, pour produire des fichiers de code sans devoir tout écrire à la main.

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
- Export du premier lot web en trois fichiers : `index.html`, `styles.css` et `main.js`.
- Format JSON Motamii versionné avec fonctions de sérialisation et de lecture.
- Validation de base des blocs et avertissements pour les blocs dont le moteur n'est pas encore implémenté.
- Interpréteur logique initial pour variables, listes, conditions, boucles, attentes, événements et sortie texte (`src/engine/blockRuntime.js`).
- Tests automatisés des générateurs et du runtime (`npm test`).

## Règles du produit

Motamii est réservé à l'équipe : aucun compte utilisateur n'est prévu et l'éditeur ne sauvegarde pas les projets. L'export des fichiers générés est le moyen de récupérer le travail. Les blocs de stockage local proposés dans la bibliothèque sont des fonctionnalités destinées aux applications créées, pas une sauvegarde de l'éditeur.

Les variables cloud et le multijoueur sont des fonctionnalités futures des applications produites avec Motamii. Ils ne doivent pas être confondus avec un compte Motamii ou une sauvegarde cloud de projet.

## Architecture et feuille de route

1. **Moteur de blocs** : un premier interpréteur asynchrone existe dans `src/engine/blockRuntime.js`. Il exécute des piles imbriquées, variables, listes, conditions, répétitions, attentes et événements, avec des limites d'exécution. L'interface doit encore être adaptée pour construire et lancer ces piles.
2. **Générateur web** : compléter le runtime JavaScript, les interactions, les pages, les styles et les ressources.
3. **Données** : variables, listes, stockage local structuré, fichiers et import/export.
4. **Jeux 2D** : scènes, sprites, costumes, collisions, audio, score et animations.
5. **Applications mobiles** : générateur React Native / Expo et composants tactiles.
6. **Scripts et automatisations** : tâches, déclencheurs, fichiers et API.
7. **Services cloud et multijoueur** : variables cloud, salons, présence et synchronisation temps réel avec un backend sécurisé.
8. **Extensions** : API d'extension, permissions et documentation.

## Limites actuelles

Le moteur web ne génère pour l'instant que les blocs simples explicitement pris en charge. Le runtime logique existe comme module séparé, mais il n'est pas encore relié à l'interface et ne génère pas encore du JavaScript autonome pour toutes les familles de blocs. Les blocs conditionnels, événements génériques, cloud, API et multijoueur ne constituent pas encore un runtime fonctionnel. Les cibles mobile, jeu 2D et automatisation sont des objectifs d'architecture, pas des exports disponibles.

Le dossier `supabase/` contient une première exploration de schéma cloud. Il n'est pas connecté à l'interface et devra être adapté à l'usage sans comptes Motamii avant d'activer les variables cloud. Ne place jamais de clé secrète ou service-role dans le navigateur.

## Stack

- React 18
- Vite 6
- Lucide React
- JavaScript modules
- Node.js test runner
