const SENSITIVE_HEADER = /(authorization|cookie|api[-_]?key|token|secret)/i;

export function validateApiConnection({ name, baseUrl, headers = "{}" }) {
  const cleanName = String(name || "").trim();
  if (!/^[\p{L}\p{N}_ -]{1,50}$/u.test(cleanName)) throw new Error("Nom de connexion invalide (50 caractères maximum).");
  let parsed;
  try { parsed = new URL(String(baseUrl || "").trim()); } catch { throw new Error("Adresse de base invalide."); }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("L’adresse de base doit être HTTP(S), sans identifiants, paramètres ni fragment.");
  }
  let parsedHeaders;
  try { parsedHeaders = typeof headers === "string" ? JSON.parse(headers || "{}") : headers; } catch { throw new Error("Les en-têtes doivent être un JSON valide."); }
  if (!parsedHeaders || typeof parsedHeaders !== "object" || Array.isArray(parsedHeaders) || Object.keys(parsedHeaders).length > 30) throw new Error("Objet d’en-têtes invalide (30 maximum).");
  for (const [key, value] of Object.entries(parsedHeaders)) {
    if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(key) || typeof value !== "string" || value.length > 2000 || SENSITIVE_HEADER.test(key)) {
      throw new Error("En-tête invalide ou sensible interdit : " + key);
    }
  }
  return { name: cleanName, baseUrl: parsed.origin + parsed.pathname.replace(/\/$/, ""), headers: parsedHeaders };
}
