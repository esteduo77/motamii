# Motamii Studio

Motamii Studio est un éditeur visuel en blocs pour créer des sites web, des applications et, à terme, des jeux interactifs sans écrire directement du code.

## Démarrer

Prérequis : Node.js 20 ou plus récent.

```bash
npm install
npm run dev
```

Ouvre ensuite l'adresse locale indiquée par Vite.

Pour générer la version de production :

```bash
npm run build
npm run preview
```

## Fonctionnalités du prototype (v0.1.0)

- Éditeur visuel avec bibliothèque de blocs par catégories.
- Ajout des blocs par clic ou glisser-déposer, réorganisation et suppression.
- Panneau de propriétés pour modifier les blocs.
- Aperçu de page en direct avec vue bureau et mobile.
- Blocs de structure : titres, textes, boutons, images et sections.
- Enregistrement et chargement du projet dans le stockage local du navigateur.
- Export d'une première page en fichier HTML autonome.
- Catégories préparées pour les événements, variables, stockage, cloud, API et jeux.
- Interface Extensions pour présenter les futures intégrations.

## Architecture prévue

Le prototype sépare déjà l'interface, le catalogue de blocs et l'aperçu. Les prochaines étapes consistent à introduire un vrai moteur d'exécution de blocs et un format de projet versionné, puis à connecter les services serveur.

### Feuille de route

1. **Moteur de blocs** : connexions imbriquées, événements, conditions, boucles, fonctions personnalisées et validation des programmes.
2. **Constructeur visuel avancé** : composants déplaçables, styles, thèmes, pages multiples, responsive et navigation.
3. **Runtime applicatif** : interprétation sûre des blocs et génération HTML/CSS/JS.
4. **Données** : variables, stockage local structuré, import/export et sauvegardes.
5. **Services cloud** : comptes, base de données, règles d'accès, variables cloud et synchronisation temps réel.
6. **Jeux en ligne** : scènes, sprites, collisions, score, salons et présence multijoueur.
7. **Extensions** : API publique, permissions, documentation et gestionnaire d'extensions.
8. **Publication** : prévisualisation, déploiement, domaines et export de projets.

## Important

Les blocs cloud, API et multijoueur sont actuellement des éléments d'interface de préparation : ils ne se connectent pas encore à un backend. Le stockage de projet est local au navigateur. Ne place aucun secret ou clé privée dans le code client.

## Stack

- React 18
- Vite 6
- Lucide React
- CSS responsive
