# Intégration Motamii Studio ↔ Motamii Stockage

## Architecture retenue

- Les deux sites restent indépendants.
- Les deux utilisent le même projet Supabase Auth : celui de Motamii Stockage.
- Les utilisateurs saisissent les mêmes identifiants sur chaque site. Les sessions restent séparées par domaine : une connexion sur l'un ne connecte pas automatiquement l'autre.
- Studio enregistre les fichiers `.motamii` dans le bucket privé `motamii-files`, via la session de l'utilisateur et l'API Motamii.
- Les autorisations RLS et l'API vérifient l'identité du propriétaire. Aucune clé secrète/service-role n'est envoyée au navigateur.

## Variables d'environnement de Studio

Configurer dans l'hébergeur du site Studio (et dans le fichier local `.env.local` pour le développement) :

- `VITE_SUPABASE_URL=https://okevhmzimpnwbxlcmeve.supabase.co`
- `VITE_SUPABASE_ANON_KEY=<clé publishable du projet Motamii Stockage>`
- `VITE_MOTAMII_API_URL=https://okevhmzimpnwbxlcmeve.supabase.co/functions/v1/motamii-api`

La clé publishable/anon est la clé publique du projet. Ne jamais utiliser une clé `sb_secret_` ou `service_role` dans une variable `VITE_`.

Après modification des variables, redéployer Studio. Les utilisateurs déjà enregistrés dans l'ancien projet Supabase de Studio ne sont pas automatiquement transférés : ils devront avoir un compte dans le projet Auth commun, ou leurs comptes devront être migrés séparément avec une procédure adaptée.

## Fonctions ajoutées dans Studio

- Petit panneau **Compte Motamii** pour créer un compte ou se connecter avec Supabase Auth ; il écoute aussi les changements de session.
- **Enregistrer dans Motamii** : crée un fichier projet `.motamii` dans l'espace privé de l'utilisateur.
- **Ouvrir stockage** : liste les projets `.motamii`, puis télécharge et importe le projet choisi.
- L'export/import local existant reste disponible.

## Limites à vérifier avant mise en production

1. Définir les variables d'environnement sur l'hébergeur de Studio et redéployer.
2. Tester avec un compte de test autorisé : sauvegarde, liste, ouverture et vérification qu'un second compte ne voit pas les fichiers du premier.
3. Vérifier les règles Storage/RLS et les paramètres de confirmation d'e-mail du projet Auth.
4. Le stockage utilise le quota Motamii existant et la limite d'import Studio de 15 Mio.
5. Les sessions ne sont pas partagées automatiquement entre domaines ; l'utilisateur se connecte séparément sur chaque site.

Aucune migration SQL du schéma Studio n'est appliquée à Motamii Stockage dans cette intégration : les projets Studio sont conservés comme fichiers privés dans le stockage existant.
