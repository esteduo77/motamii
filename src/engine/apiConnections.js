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

export async function testPublicApiRequest({ url, method = "GET", headers = "{}", body = "" }, options = {}) {
  const cleanMethod = String(method || "GET").toUpperCase();
  let parsedUrl;
  try { parsedUrl = new URL(String(url || "").trim()); } catch { throw new Error("URL de requête invalide."); }
  if (!["http:", "https:"].includes(parsedUrl.protocol) || parsedUrl.username || parsedUrl.password) throw new Error("Seules les URL HTTP(S) sans identifiants sont autorisées.");
  if (!["GET", "POST", "PUT", "PATCH", "DELETE"].includes(cleanMethod)) throw new Error("Méthode HTTP non prise en charge.");
  const cleanBody = String(body || "");
  if (cleanBody.length > 50000 || (["GET", "DELETE"].includes(cleanMethod) && cleanBody.trim())) throw new Error("Corps de requête invalide ou trop volumineux (50 Ko maximum).");
  const checked = validateApiConnection({ name: "Test", baseUrl: parsedUrl.origin + parsedUrl.pathname, headers });
  const fetcher = options.fetch || globalThis.fetch;
  if (typeof fetcher !== "function") throw new Error("Fetch n’est pas disponible dans cet environnement.");
  const controller = new AbortController();
  const timeoutMs = Math.min(15000, Math.max(1000, Number(options.timeoutMs) || 10000));
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();
  try {
    const response = await fetcher(parsedUrl.href, {
      method: cleanMethod,
      headers: checked.headers,
      ...(cleanBody && !["GET", "DELETE"].includes(cleanMethod) ? { body: cleanBody } : {}),
      signal: controller.signal,
    });
    const raw = await response.text();
    const maxLength = 20000;
    const truncated = raw.length > maxLength;
    const excerpt = truncated ? raw.slice(0, maxLength) : raw;
    let data = excerpt;
    try { data = excerpt ? JSON.parse(excerpt) : null; } catch {}
    return {
      ok: Boolean(response.ok),
      status: Number(response.status) || 0,
      statusText: String(response.statusText || ""),
      durationMs: Date.now() - started,
      contentType: String(response.headers?.get?.("content-type") || ""),
      body: data,
      truncated,
    };
  } catch (error) {
    if (controller.signal.aborted) throw new Error("Délai dépassé : l’API n’a pas répondu dans le temps imparti.");
    throw new Error("Requête impossible : " + String(error?.message || error));
  } finally {
    clearTimeout(timer);
  }
}
