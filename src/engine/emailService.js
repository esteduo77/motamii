const EMAIL_PATTERN = /^[^\\s@<>]+@[^\\s@<>]+\\.[^\\s@<>]+$/u;

export function validateEmailServiceEndpoint(value) {
  let url;
  try { url = new URL(String(value || "").trim()); } catch { return false; }
  return url.protocol === "https:"
    && !url.username && !url.password
    && !url.search && !url.hash
    && url.hostname.length > 0;
}

export function normalizeEmailMessage(message = {}) {
  const to = String(message.to || "").trim();
  const subject = String(message.subject || "").trim();
  const text = String(message.text ?? "");
  if (!EMAIL_PATTERN.test(to) || to.length > 320) {
    throw new Error("Adresse du destinataire invalide.");
  }
  if (!subject || subject.length > 200 || /[\\r\\n]/.test(subject)) {
    throw new Error("Objet du message invalide (1 à 200 caractères, une seule ligne).");
  }
  if (!text.trim() || text.length > 10000) {
    throw new Error("Le message doit contenir entre 1 et 10 000 caractères.");
  }
  return { to, subject, text };
}

/**
 * Send one plain-text message through an application-owned HTTPS backend.
 * Provider credentials must stay on that backend, never in Motamii or the browser.
 */
export async function sendEmailViaBackend({ endpoint, message, fetch: fetcher = globalThis.fetch, signal } = {}) {
  if (!validateEmailServiceEndpoint(endpoint)) {
    throw new Error("Configure une URL HTTPS valide pour le service e-mail de ton application.");
  }
  if (typeof fetcher !== "function") throw new Error("La fonction fetch n’est pas disponible.");
  const payload = normalizeEmailMessage(message);
  const response = await fetcher(String(endpoint).trim(), {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify(payload),
    credentials: "omit",
    redirect: "error",
    ...(signal ? { signal } : {}),
  });
  const raw = await response.text();
  if (raw.length > 16000) throw new Error("Réponse du service e-mail trop volumineuse.");
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = { message: raw }; }
  if (!response.ok) {
    const reason = typeof data?.error === "string" ? data.error : "HTTP " + response.status;
    throw new Error("Le service e-mail a refusé la demande : " + reason);
  }
  return {
    accepted: true,
    messageId: typeof data?.messageId === "string" ? data.messageId.slice(0, 200) : "",
    status: Number(response.status) || 200,
  };
}
