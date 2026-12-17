# Socle de compte commun Motamii

## Objectif

Toutes les plateformes Motamii utilisent le même fournisseur d'identité : le projet Supabase central `motamii`. Une personne possède un seul identifiant canonique (`auth.users.id`) et un profil partagé dans `public.motamii_profiles`.

Les plateformes restent dans des dépôts et déploiements séparés. Elles ne créent pas leur propre table de comptes et ne font jamais confiance aux champs de profil pour prendre une décision d'autorisation.

## Architecture cible

- **Motamii Auth** : le projet Supabase central `cpfwenqcdpectkidqykd` (région eu-west-1), source de vérité pour les comptes et les sessions.
- **Profil commun** : `public.motamii_profiles`, une ligne par `auth.users.id`.
- **Studio, Drive et World** : utilisent la même URL Supabase et la même clé publishable. Les données propres à chaque plateforme restent séparées logiquement et protégées par RLS.
- **Identifiant d'appartenance** : les tables de chaque plateforme stockent le même UUID `auth.uid()` / `auth.users.id`.

Ne jamais mettre une clé `service_role`, `sb_secret_`, un mot de passe de base de données ou un jeton serveur dans le navigateur ou dans Git.

## Fonctionnalités du socle

Le module `src/lib/account.js` expose :

- `signUpMotamiiAccount` : création du compte central et métadonnée de nom d'affichage.
- `signInMotamiiAccount` : connexion par e-mail et mot de passe.
- `requestMotamiiPasswordReset` : demande de réinitialisation.
- `getMotamiiAccount` : lecture du compte vérifié auprès d'Auth.
- `getMotamiiProfile` / `updateMotamiiProfile` : profil commun, avec liste blanche de champs modifiables.
- `onMotamiiAccountChange` : écoute des changements de session.
- `signOutMotamiiAccount` : déconnexion de la session locale à la plateforme.

## Schéma et sécurité

La migration `supabase/migrations/20261217104500_motamii_shared_accounts.sql` est additive :

1. crée ou complète `motamii_profiles` ;
2. crée un `share_code` pour le profil commun ; les codes et fichiers qui seraient encore stockés dans le projet Drive séparé ne sont pas migrés par cette PR ;
3. crée automatiquement le profil lors de l'inscription ;
4. ajoute les profils manquants pour les comptes déjà existants ;
5. active et force RLS ;
6. autorise chaque compte à lire son propre profil et à modifier uniquement les champs de présentation prévus.

Les champs `display_name`, `avatar_url` et `locale` sont des données de présentation, jamais des rôles ou permissions. Les décisions d'accès reposent sur l'identité Auth vérifiée et des politiques RLS. Les droits SQL de modification sont limités à ces trois champs ; `user_id`, `share_code` et les horodatages ne sont pas modifiables directement par les clients.

## Configuration de chaque plateforme

Utiliser la même configuration publique :

- URL : `https://cpfwenqcdpectkidqykd.supabase.co`
- clé : la clé **publishable** du projet central, fournie via la configuration d'environnement de chaque plateforme.

Studio utilise déjà `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` (le nom historique de variable accepte une clé publishable).
Drive utilise `SUPABASE_URL` et `SUPABASE_PUBLISHABLE_KEY`.
World utilise déjà le projet central pour son Auth navigateur. Le PR World #2 ajoute le profil partagé et la récupération du mot de passe.

## Important : compte commun ne signifie pas encore SSO transparent

Avec `supabase-js`, les sessions navigateur sont stockées par origine. Les plateformes partageront le même compte, le même mot de passe et le même UUID, mais une connexion sur Studio ne connectera pas automatiquement un navigateur sur le domaine Drive ou World.

Le SSO transparent entre domaines nécessitera une étape dédiée (courtier d'identité / fournisseur OIDC central et flux de transfert sécurisé). Ne jamais transmettre un access token dans une URL ou un paramètre de redirection.

## État de raccordement connu

- **Studio** : projet central déjà configuré dans le client Supabase ; le module compte est ajouté ici, mais l'interface d'inscription/connexion reste à intégrer.
- **Drive** : le dépôt contient déjà un module Auth Supabase. Sa configuration suivie dans Git pointe vers un autre projet Supabase (`okevhmzimpnwbxlcmeve`) auquel l'accès administrateur n'est pas disponible dans l'espace connecté. Le projet Drive visible dans cet espace (`ekgdcdpflxqdezlbdmkc`) ne contient actuellement aucune migration ni table publique. Ne pas remplacer la configuration ni migrer les utilisateurs/fichiers avant d'avoir confirmé quel projet contient les données réelles.
- **World** : l'application possède déjà les flux Auth de base (inscription, connexion, déconnexion et restauration de session) avec le projet central. Le PR #2 complète ces flux avec le profil partagé et la réinitialisation du mot de passe ; ces ajouts restent à vérifier et ne sont pas déployés.

## Déploiement prudent

Cette PR prépare le code et la migration, mais ne modifie pas la base de production et ne change pas les paramètres Auth. Avant activation :

1. vérifier les URL de redirection autorisées dans Supabase Auth ;
2. appliquer la migration sur le projet central après revue ;
3. vérifier les politiques RLS, les droits par colonne et le déclencheur de création de profil ;
4. intégrer l'interface compte dans Studio ;
5. confirmer la destination Supabase réelle de Drive et préparer sa migration sans perte ;
6. vérifier puis intégrer le PR World #2 ;
7. tester inscription, confirmation e-mail, connexion, réinitialisation, profil, déconnexion et isolation des données avec deux comptes de test.
