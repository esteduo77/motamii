# Configuration du service IA sécurisé

Les blocs « Demander à l’IA » et « Résumer un texte avec l’IA » utilisent
/api/ai sur Motamii. La fonction est exécutée côté serveur : aucune clé du
fournisseur IA ne doit être placée dans le navigateur, dans un projet exporté
ou dans un bloc.

## Variables Vercel à configurer

Dans les paramètres du projet Vercel, ajouter les variables suivantes pour
Production (et Preview si nécessaire) :

| Variable | Contenu |
| --- | --- |
| `SUPABASE_URL` | URL HTTPS du projet Supabase Motamii |
| `SUPABASE_ANON_KEY` | Clé publique anon/publishable Supabase |
| `AI_GATEWAY_API_KEY` | Clé privée Vercel AI Gateway (facultative si OIDC Vercel est actif dans la fonction) |
| `MOTAMII_AI_MODEL` | Identifiant exact `provider/model` présent dans le catalogue AI Gateway (`openai/gpt-4.1-mini` est sélectionné dans Vercel) |

`VERCEL_OIDC_TOKEN` peut remplacer `AI_GATEWAY_API_KEY` si le jeton OIDC est effectivement
disponible dans l'environnement de la fonction. Ne pas ajouter de clé de
service Supabase au navigateur.

## Protections déjà intégrées

- Vérification du jeton de session Supabase auprès de Auth.
- Limite persistante de 5 requêtes par minute et 30 par jour par utilisateur.
- Compteurs conservés dans `private.motamii_ai_request_limits`, avec RLS activée et aucun accès direct aux rôles publics.
- Le RPC public `motamii_consume_ai_quota()` est `SECURITY INVOKER` et accessible uniquement à `authenticated` ; il délègue à une fonction interne `SECURITY DEFINER` située dans le schéma non exposé `private`.
- La fonction interne vérifie `auth.uid()`, utilise un `search_path` vide et qualifie explicitement la table privée. Le schéma `private` n'accorde que `USAGE` au rôle authentifié, sans accès direct à la table ; les fonctions internes ne sont pas exposées par la Data API.
- Consigne utilisateur limitée à 4 000 caractères, consigne système à 1 500.
- Réponse limitée à 20 000 caractères et génération limitée à 700 tokens.
- Modèle imposé par la configuration serveur, jamais choisi librement par le navigateur.
- Clé AI Gateway uniquement côté serveur.
- CORS activé pour les jeux exportés, avec authentification obligatoire.
- Si la configuration IA est absente ou si la vérification du quota échoue, aucune requête n'est envoyée au fournisseur.

## Activation

1. Configurer un accès Vercel AI Gateway et choisir un identifiant modèle présent dans son catalogue.
2. Ajouter `AI_GATEWAY_API_KEY` et `MOTAMII_AI_MODEL` dans Vercel (Production et Preview si nécessaire), sans publier leurs valeurs.
3. `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `MOTAMII_AI_MODEL` sont déjà renseignées dans le projet Vercel ; la migration des quotas a été appliquée au projet Supabase Motamii.
4. Vérifier que Supabase Auth est configuré et que les utilisateurs peuvent se connecter.
5. Redéployer Motamii.
6. Tester une demande depuis un compte de test, puis vérifier les limites et les journaux côté Vercel.

Le modèle est sélectionné dans Vercel. Il reste à vérifier que `VERCEL_OIDC_TOKEN` est bien disponible dans les fonctions de production, ou à configurer une clé AI Gateway privée. Aucune clé n'a été créée et aucun appel payant n'a été effectué. Tant que l'authentification Gateway n'est pas disponible, /api/ai renvoie une erreur de configuration et ne lance aucune génération.
