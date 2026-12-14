# Configuration du service IA sécurisé

Les blocs « Demander à l’IA » et « Résumer un texte avec l’IA » utilisent
\`/api/ai\` sur Motamii. La fonction est exécutée côté serveur : aucune clé du
fournisseur IA ne doit être placée dans le navigateur, dans un projet exporté
ou dans un bloc.

## Variables Vercel à configurer

Dans les paramètres du projet Vercel, ajouter les variables suivantes pour
Production (et Preview si nécessaire) :

| Variable | Contenu |
| --- | --- |
| \`SUPABASE_URL\` | URL HTTPS du projet Supabase Motamii |
| \`SUPABASE_ANON_KEY\` | Clé publique anon/publishable Supabase |
| \`AI_GATEWAY_API_KEY\` | Clé privée Vercel AI Gateway |
| \`MOTAMII_AI_MODEL\` | Identifiant exact \`provider/model\` présent dans le catalogue AI Gateway |
| \`UPSTASH_REDIS_REST_URL\` | URL REST de la base Redis Upstash |
| \`UPSTASH_REDIS_REST_TOKEN\` | Jeton privé REST Upstash |

\`VERCEL_OIDC_TOKEN\` peut remplacer \`AI_GATEWAY_API_KEY\` si l'authentification
OIDC de Vercel est effectivement disponible dans l'environnement de la
fonction. Ne pas ajouter de clé de service Supabase au navigateur.

## Protections déjà intégrées

- Vérification du jeton de session Supabase auprès de Auth.
- Une limite de 5 requêtes par minute et 30 par jour par utilisateur.
- Quotas persistants via Upstash ; si Redis n'est pas configuré, le service
  échoue volontairement en mode fermé.
- Consigne utilisateur limitée à 4 000 caractères, consigne système à 1 500.
- Réponse limitée à 20 000 caractères et génération limitée à 700 tokens.
- Modèle imposé par la configuration serveur, jamais choisi librement par le
  navigateur.
- Clé AI Gateway uniquement côté serveur.
- CORS activé pour les jeux exportés, avec authentification obligatoire.

## Activation

1. Créer/configurer un projet Upstash Redis et un accès AI Gateway.
2. Ajouter les six variables ci-dessus dans Vercel sans publier leurs valeurs.
3. Vérifier que Supabase Auth est configuré et que les utilisateurs peuvent se connecter.
4. Redéployer Motamii.
5. Tester une demande depuis un compte de test, puis vérifier les limites et
   les journaux côté Vercel.

Les identifiants et services externes ne sont pas provisionnés par le code.
Tant que les variables ne sont pas renseignées, \`/api/ai\` renvoie une erreur
de configuration et ne lance aucune requête facturable.
