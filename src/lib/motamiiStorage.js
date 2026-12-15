import { supabase } from "./supabase.js";

const API_URL = String(
  import.meta.env.VITE_MOTAMII_API_URL ||
  "https://okevhmzimpnwbxlcmeve.supabase.co/functions/v1/motamii-api"
).replace(/\/$/, "");
const PUBLIC_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const MAX_PROJECT_BYTES = 15 * 1024 * 1024;

async function getCredentials() {
  if (!supabase || !PUBLIC_KEY) {
    throw new Error("La connexion Motamii n'est pas configurée. Vérifie les variables Supabase du site Studio.");
  }
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const session = data?.session;
  if (!session?.access_token || !session.user?.id) {
    throw new Error("Connecte-toi avec ton compte Motamii avant d'utiliser le stockage.");
  }
  return { user: session.user, accessToken: session.access_token };
}

async function apiRequest(path, accessToken, options = {}) {
  const response = await fetch(API_URL + path, {
    method: options.method || "GET",
    headers: {
      apikey: PUBLIC_KEY,
      Authorization: "Bearer " + accessToken,
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Erreur Motamii (HTTP " + response.status + ").");
  return result;
}

export async function saveProjectToMotamii(project) {
  const { user, accessToken } = await getCredentials();
  const fileName = (String(project.name || "Mon projet").trim() || "Mon projet")
    .replace(/[^a-z0-9 _-]/gi, "-")
    .slice(0, 100) + ".motamii";
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: "application/json" });
  if (blob.size > MAX_PROJECT_BYTES) {
    throw new Error("Ce projet dépasse la limite de 15 Mio de l'importateur Studio.");
  }

  const objectName = crypto.randomUUID() + "-" + fileName;
  const storagePath = user.id + "/" + objectName;
  const { error: uploadError } = await supabase.storage
    .from("motamii-files")
    .upload(storagePath, blob, { contentType: "application/json", upsert: false });
  if (uploadError) throw uploadError;

  try {
    const result = await apiRequest("/v1/files/register", accessToken, {
      method: "POST",
      body: {
        name: fileName,
        folder: "Motamii Studio",
        area: "games",
        category: "game",
        mime_type: "application/json",
        size_bytes: blob.size,
        storage_path: storagePath,
      },
    });
    return result.item;
  } catch (error) {
    await supabase.storage.from("motamii-files").remove([storagePath]).catch(() => {});
    throw error;
  }
}

export async function listMotamiiProjects() {
  const { accessToken } = await getCredentials();
  const result = await apiRequest("/v1/items", accessToken);
  return (result.items || []).filter((item) =>
    item.kind === "file" && /\.motamii$/i.test(item.name || "")
  );
}

export async function downloadMotamiiProject(itemId) {
  const { accessToken } = await getCredentials();
  const result = await apiRequest(
    "/v1/items/" + encodeURIComponent(itemId) + "/download",
    accessToken
  );
  if (!result.url) throw new Error("Le lien de téléchargement n'a pas été fourni.");
  const response = await fetch(result.url);
  if (!response.ok) throw new Error("Téléchargement du projet impossible.");
  return response.blob();
}
