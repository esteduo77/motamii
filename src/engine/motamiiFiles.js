const MOTAMII_FILES_API = "https://okevhmzimpnwbxlcmeve.supabase.co/functions/v1/motamii-api";
const MAX_RESPONSE_CHARS = 100_000;

function readMessage(data, fallback) {
  return String(data?.error || data?.message || data?.msg || fallback).slice(0, 500);
}

export function createMotamiiFilesClient({ authClient, publicKey, fetch: fetcher = globalThis.fetch } = {}) {
  const key = String(publicKey || "").trim();
  if (!authClient || typeof authClient.getAccessToken !== "function") {
    throw new Error("Configure d’abord Supabase et connecte un compte Motamii dans l’onglet Comptes.");
  }
  if (!key || /(service[_ -]?role|secret|private|admin)/i.test(key)) {
    throw new Error("La clé publishable Supabase est absente ou invalide.");
  }
  if (typeof fetcher !== "function") throw new Error("Fetch n’est pas disponible dans cet environnement.");

  async function request(path, { method = "GET", body, signal } = {}) {
    const token = await authClient.getAccessToken();
    if (!token) throw new Error("Connecte-toi à ton compte Motamii dans l’onglet Comptes.");
    const response = await fetcher(MOTAMII_FILES_API + path, {
      method,
      headers: {
        Accept: "application/json",
        apikey: key,
        Authorization: "Bearer " + token,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      ...(signal ? { signal } : {}),
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error("La réponse du stockage est trop volumineuse.");
    let data = null;
    try { data = raw ? JSON.parse(raw) : null; }
    catch { throw new Error("Le service de fichiers a renvoyé une réponse illisible."); }
    if (!response.ok) {
      if (response.status === 401) throw new Error("Session Motamii expirée ou invalide. Reconnecte-toi dans l’onglet Comptes.");
      if (response.status === 404) throw new Error("Route API introuvable. Le service Motamii Files est peut-être encore en cours de déploiement.");
      throw new Error(readMessage(data, "Erreur du service de fichiers (HTTP " + response.status + ")."));
    }
    return data;
  }

  return Object.freeze({
    getMe: () => request("/v1/me"),
    async listItems() {
      const data = await request("/v1/items");
      return Array.isArray(data?.items) ? data.items : [];
    },
    async listFolders() {
      const data = await request("/v1/folders");
      return Array.isArray(data?.folders) ? data.folders : [];
    },
    getQuota: () => request("/v1/quota"),
    async createNote(note) {
      const name = String(note?.name || "").trim();
      const content = String(note?.content || "");
      if (!name || !content) throw new Error("Le nom et le contenu de la note sont obligatoires.");
      if (name.length > 180 || content.length > 50000) throw new Error("La note dépasse la taille autorisée.");
      return request("/v1/notes", {
        method: "POST",
        body: {
          name,
          content,
          area: note?.area === "games" ? "games" : "ideas",
          category: ["game", "scratch", "image", "audio", "video", "texture", "document", "archive", "other"].includes(note?.category) ? note.category : "other",
          folder: String(note?.folder || "Général").slice(0, 40),
        },
      });
    },
    async getDownloadUrl(itemId) {
      const id = String(itemId || "");
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
        throw new Error("Identifiant de fichier invalide.");
      }
      const data = await request("/v1/items/" + encodeURIComponent(id) + "/download");
      if (typeof data?.url !== "string" || !/^https:\/\//i.test(data.url)) {
        throw new Error("Le service n’a pas fourni de lien de téléchargement sécurisé.");
      }
      return data.url;
    },
  });
}

export { MOTAMII_FILES_API };
