const PROVIDERS = new Set(["supabase", "firebase", "clerk", "custom"]);
export function validateAuthConfig(input = {}) {
  const provider = String(input.provider || "").toLowerCase();
  if (!PROVIDERS.has(provider)) throw new Error("Fournisseur d’authentification non pris en charge.");
  let endpoint;
  try { endpoint = new URL(String(input.endpoint || "")); } catch { throw new Error("L’URL du fournisseur est invalide."); }
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) throw new Error("L’URL doit être HTTPS et ne contenir aucun identifiant, paramètre ni fragment.");
  const publicKey = String(input.publicKey || "").trim();
  if (!publicKey || publicKey.length > 2000) throw new Error("La clé publique ou l’identifiant client est requis (2 000 caractères maximum).");
  if (/(service[_ -]?role|secret|private|admin)/i.test(publicKey)) throw new Error("Une clé secrète ou administrative ne doit jamais être utilisée dans le navigateur.");
  return { provider, endpoint: endpoint.origin + endpoint.pathname.replace(/\/$/, ""), publicKey };
}
export function getAuthProviderCatalog() {
  return [
    { id: "supabase", label: "Supabase Auth", endpointLabel: "URL du projet", keyLabel: "Clé anon / publishable", note: "Utilise uniquement une clé publique ; active les règles RLS sur les données." },
    { id: "firebase", label: "Firebase Authentication", endpointLabel: "URL de configuration HTTPS", keyLabel: "API key Web publique", note: "La clé Web Firebase est un identifiant public ; configure les règles et domaines autorisés." },
    { id: "clerk", label: "Clerk", endpointLabel: "URL d’instance HTTPS", keyLabel: "Clé publishable", note: "Ne jamais exposer une clé secrète Clerk côté navigateur." },
    { id: "custom", label: "API d’authentification personnalisée", endpointLabel: "URL HTTPS de l’API", keyLabel: "Identifiant public facultatif requis", note: "Les opérations sensibles doivent être vérifiées côté serveur." }
  ];
}
