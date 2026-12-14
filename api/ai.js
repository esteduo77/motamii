const MAX_BODY_BYTES = 12_000;
const MAX_PROMPT_CHARS = 4_000;
const MAX_SYSTEM_CHARS = 1_500;
const MAX_RESPONSE_CHARS = 20_000;
const MINUTE_LIMIT = 5;
const DAILY_LIMIT = 30;

function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.end(JSON.stringify(payload));
}

function parseBody(body) {
  if (body && typeof body === "object" && !Array.isArray(body)) return body;
  if (typeof body !== "string" || Buffer.byteLength(body, "utf8") > MAX_BODY_BYTES) return null;
  try {
    const value = JSON.parse(body);
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

async function redisIncrement(baseUrl, token, key, ttlSeconds) {
  const safeKey = encodeURIComponent(key);
  const response = await fetch(baseUrl.replace(/\/$/, "") + "/incr/" + safeKey, {
    method: "POST",
    headers: { Authorization: "Bearer " + token },
  });
  if (!response.ok) throw new Error("quota-store-unavailable");
  const payload = await response.json();
  const count = Number(payload.result);
  if (!Number.isFinite(count)) throw new Error("quota-store-unavailable");
  if (count === 1) {
    const expire = await fetch(baseUrl.replace(/\/$/, "") + "/expire/" + safeKey + "/" + ttlSeconds, {
      method: "POST",
      headers: { Authorization: "Bearer " + token },
    });
    if (!expire.ok) throw new Error("quota-store-unavailable");
  }
  return count;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Méthode non autorisée." });
  const origin = req.headers?.origin;
  const host = req.headers?.host;
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) return send(res, 403, { error: "Origine non autorisée." });
    } catch {
      return send(res, 403, { error: "Origine non autorisée." });
    }
  }

  const authorization = String(req.headers?.authorization || "");
  const accessToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken || accessToken.length > 4096) return send(res, 401, { error: "Connecte-toi pour utiliser les blocs IA." });

  const body = parseBody(req.body);
  if (!body || JSON.stringify(body).length > MAX_BODY_BYTES) return send(res, 400, { error: "Requête IA invalide ou trop volumineuse." });
  const prompt = String(body.prompt || "");
  const systemPrompt = String(body.systemPrompt || "");
  const temperature = Number(body.temperature ?? 0.7);
  if (!prompt.trim() || prompt.length > MAX_PROMPT_CHARS || systemPrompt.length > MAX_SYSTEM_CHARS
    || !Number.isFinite(temperature) || temperature < 0 || temperature > 1) {
    return send(res, 400, { error: "Prompt, consigne ou température invalide." });
  }

  const supabaseUrl = String(process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const supabaseKey = process.env.SUPABASE_ANON_KEY;
  const gatewayKey = process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN;
  const model = process.env.MOTAMII_AI_MODEL;
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!supabaseUrl || !supabaseKey || !gatewayKey || !model || !redisUrl || !redisToken) {
    return send(res, 503, { error: "Le service IA sécurisé n'est pas encore configuré côté serveur." });
  }

  try {
    const userResponse = await fetch(supabaseUrl + "/auth/v1/user", {
      headers: { apikey: supabaseKey, Authorization: "Bearer " + accessToken },
      signal: AbortSignal.timeout(8000),
    });
    if (!userResponse.ok) return send(res, 401, { error: "Session expirée. Reconnecte-toi." });
    const user = await userResponse.json();
    if (!user?.id || typeof user.id !== "string") return send(res, 401, { error: "Session utilisateur invalide." });

    const minuteKey = "motamii:ai:minute:" + user.id + ":" + Math.floor(Date.now() / 60000);
    const dayKey = "motamii:ai:day:" + user.id + ":" + new Date().toISOString().slice(0, 10);
    const minuteCount = await redisIncrement(redisUrl, redisToken, minuteKey, 90);
    if (minuteCount > MINUTE_LIMIT) return send(res, 429, { error: "Limite atteinte : attends une minute avant de réessayer." });
    const dailyCount = await redisIncrement(redisUrl, redisToken, dayKey, 86400);
    if (dailyCount > DAILY_LIMIT) return send(res, 429, { error: "Limite quotidienne des blocs IA atteinte." });

    const gatewayResponse = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + gatewayKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          ...(systemPrompt.trim() ? [{ role: "system", content: systemPrompt.slice(0, MAX_SYSTEM_CHARS) }] : []),
          { role: "user", content: prompt.slice(0, MAX_PROMPT_CHARS) },
        ],
        temperature,
        max_tokens: 700,
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!gatewayResponse.ok) {
      const status = gatewayResponse.status === 429 ? 429 : gatewayResponse.status === 401 || gatewayResponse.status === 403 ? 503 : 502;
      return send(res, status, { error: status === 429 ? "Le fournisseur IA est momentanément limité. Réessaie plus tard." : "Le fournisseur IA n'a pas pu répondre." });
    }
    const result = await gatewayResponse.json();
    const content = result?.choices?.[0]?.message?.content;
    const text = (Array.isArray(content) ? content.map((part) => part?.text || "").join("") : String(content || "")).slice(0, MAX_RESPONSE_CHARS);
    if (!text.trim()) return send(res, 502, { error: "Le fournisseur IA a renvoyé une réponse vide." });
    return send(res, 200, { text, model });
  } catch (error) {
    const message = error?.name === "TimeoutError" || error?.name === "AbortError"
      ? "Le service IA a dépassé le délai autorisé."
      : "Le service IA est momentanément indisponible.";
    return send(res, 503, { error: message });
  }
}
