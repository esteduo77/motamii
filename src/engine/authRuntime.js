import { createClient } from "@supabase/supabase-js";

const realtimePresenceState = (state) => Object.entries(state || {}).flatMap(([key, entries]) =>
  (Array.isArray(entries) ? entries : []).map((entry) => ({ ...entry, presence_key: key }))
);

const safeEmail = (value) => {
  const email = String(value ?? "").trim();
  if (email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Adresse e-mail invalide.");
  return email;
};
const safePassword = (value) => {
  const password = String(value ?? "");
  if (password.length < 6 || password.length > 256) throw new Error("Le mot de passe doit contenir entre 6 et 256 caractères.");
  return password;
};

export function createSupabaseAuthClient(config, options = {}) {
  if (!config || config.provider !== "supabase") throw new Error("Le runtime de comptes Motamii prend actuellement en charge Supabase Auth uniquement.");
  const endpoint = String(config.endpoint || "").replace(/\/$/, "");
  const publicKey = String(config.publicKey || "");
  if (!/^https:\/\//i.test(endpoint) || !publicKey || /(service[_ -]?role|secret|private|admin)/i.test(publicKey)) {
    throw new Error("Configuration Supabase publique invalide.");
  }
  const fetcher = options.fetch || globalThis.fetch;
  if (typeof fetcher !== "function") throw new Error("Fetch n’est pas disponible.");
  let session = null;
  let realtime = options.realtimeClient || null;

  const refreshRealtimeSession = async () => {
    if (!session?.access_token) throw new Error("Session utilisateur absente.");
    const expiresAt = Number(session.expires_at || 0);
    if (expiresAt && expiresAt * 1000 > Date.now() + 60_000) {
      realtime.realtime.setAuth(session.access_token);
      return session;
    }
    if (!session.refresh_token) {
      realtime.realtime.setAuth(session.access_token);
      return session;
    }
    const refreshed = await request("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: session.refresh_token } });
    if (!refreshed?.access_token) throw new Error("Le fournisseur n’a pas renouvelé la session.");
    session = { ...session, ...refreshed, expires_at: refreshed.expires_at || Math.floor(Date.now() / 1000 + Number(refreshed.expires_in || 3600)) };
    realtime.realtime.setAuth(session.access_token);
    return session;
  };
  const request = async (path, { method = "GET", body, authenticated = false, headers: extraHeaders = {} } = {}) => {
    const headers = { apikey: publicKey, Accept: "application/json", ...extraHeaders };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (authenticated && session?.access_token) headers.Authorization = "Bearer " + session.access_token;
    const response = await fetcher(endpoint + path, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    const raw = await response.text();
    let data = null;
    try { data = raw ? JSON.parse(raw) : null; } catch { data = { message: raw || "Réponse illisible du fournisseur." }; }
    if (!response.ok) {
      const message = data?.msg || data?.message || data?.error_description || data?.error || "Erreur d’authentification (HTTP " + response.status + ").";
      throw new Error(String(message).slice(0, 500));
    }
    return data;
  };

  return {
    async signUp(email, password) {
      const data = await request("/auth/v1/signup", { method: "POST", body: { email: safeEmail(email), password: safePassword(password) } });
      if (data?.access_token) session = data;
      return data?.user || data;
    },
    async signIn(email, password) {
      const data = await request("/auth/v1/token?grant_type=password", { method: "POST", body: { email: safeEmail(email), password: safePassword(password) } });
      if (!data?.access_token || !data?.user) throw new Error("Le fournisseur n’a pas retourné de session valide.");
      session = data;
      return data.user;
    },
    async signOut() {
      if (!session?.access_token) { session = null; return true; }
      await request("/auth/v1/logout", { method: "POST", authenticated: true });
      session = null;
      return true;
    },
    async updateProfile({ displayName = "", avatarUrl = "" } = {}) {
      if (!session?.access_token) throw new Error("Connecte-toi avant de modifier ton profil.");
      const name = String(displayName).trim().slice(0, 80);
      const avatar = String(avatarUrl).trim();
      if (avatar && (!/^https:\/\//i.test(avatar) || avatar.length > 2048)) throw new Error("L’avatar doit être une URL HTTPS valide.");
      const data = await request("/auth/v1/user", { method: "PUT", authenticated: true, body: { data: { full_name: name, avatar_url: avatar } } });
      if (session?.user) session.user = data;
      return data;
    },
    async updateEmail(email) {
      if (!session?.access_token) throw new Error("Connecte-toi avant de modifier ton adresse e-mail.");
      const nextEmail = safeEmail(email);
      const data = await request("/auth/v1/user", { method: "PUT", authenticated: true, body: { email: nextEmail } });
      if (session?.user && data) session.user = data;
      return { status: "email-change-pending", user: data?.user || data };
    },
    async requestPasswordReset(email) {
      await request("/auth/v1/recover", { method: "POST", body: { email: safeEmail(email) } });
      return true;
    },
    async updatePassword(password) {
      if (!session?.access_token) throw new Error("Ouvre le lien de récupération reçu par e-mail avant de choisir un nouveau mot de passe.");
      const data = await request("/auth/v1/user", { method: "PUT", authenticated: true, body: { password: safePassword(password) } });
      if (session?.user) session.user = data;
      return true;
    },
    async resendEmailVerification(email) {
      await request("/auth/v1/resend", { method: "POST", body: { type: "signup", email: safeEmail(email) } });
      return true;
    },
    async getProfile() {
      if (!session?.access_token) return null;
      const data = await request("/auth/v1/user", { authenticated: true });
      return data?.user || data;
    },
    async createGameRoom(appId, roomName = "Salon de jeu", maxPlayers = 8) {
      if (!session?.access_token) throw new Error("Connecte un utilisateur avant de créer un salon.");
      const application = String(appId || "").trim();
      const name = String(roomName || "Salon de jeu").trim();
      const capacity = Number(maxPlayers);
      if (!application || application.length > 120 || !name || name.length > 80 || !Number.isInteger(capacity) || capacity < 2 || capacity > 16) throw new Error("Paramètres du salon invalides.");
      return request("/rest/v1/rpc/motamii_create_game_room", { method: "POST", authenticated: true, body: { p_app_id: application, p_room_name: name, p_max_players: capacity } });
    },
    async joinGameRoom(roomCode) {
      if (!session?.access_token) throw new Error("Connecte un utilisateur avant de rejoindre un salon.");
      const code = String(roomCode || "").trim();
      if (!/^[A-Za-z0-9-]{6,20}$/.test(code)) throw new Error("Code de salon invalide.");
      return request("/rest/v1/rpc/motamii_join_game_room", { method: "POST", authenticated: true, body: { p_room_code: code } });
    },
    async leaveGameRoom(roomId) {
      if (!session?.access_token) throw new Error("Connecte un utilisateur avant de quitter un salon.");
      const id = String(roomId || "").trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error("Identifiant de salon invalide.");
      return request("/rest/v1/rpc/motamii_leave_game_room", { method: "POST", authenticated: true, body: { p_room_id: id } });
    },
    async listGameRoomPlayers(roomId) {
      if (!session?.access_token) throw new Error("Connecte un utilisateur pour consulter les joueurs du salon.");
      const id = String(roomId || "").trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error("Identifiant de salon invalide.");
      const query = new URLSearchParams({ select: "user_id,player_role,joined_at", room_id: "eq." + id, order: "joined_at.asc" });
      return request("/rest/v1/motamii_game_room_players?" + query.toString(), { authenticated: true });
    },
    async sendGameRoomEvent(roomId, eventName, payload = {}) {
      if (!session?.access_token) throw new Error("Connecte un utilisateur pour envoyer un événement.");
      const id = String(roomId || "").trim();
      const name = String(eventName || "").trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error("Identifiant de salon invalide.");
      if (!/^[A-Za-z0-9_.:-]{1,64}$/.test(name)) throw new Error("Nom d’événement invalide.");
      const encoded = JSON.stringify(payload);
      if (encoded.length > 16000) throw new Error("L’événement dépasse la taille maximale autorisée.");
      await request("/rest/v1/motamii_game_room_events", {
        method: "POST", authenticated: true,
        headers: { Prefer: "return=minimal" },
        body: { room_id: id, sender_id: session.user.id, event_name: name, payload },
      });
      return true;
    },
    async subscribeToGameRoom(roomId, handlers = {}) {
      if (!session?.access_token) throw new Error("Connecte un utilisateur avant d’écouter un salon.");
      const id = String(roomId || "").trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error("Identifiant de salon invalide.");
      if (!realtime) realtime = createClient(endpoint, publicKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
      await refreshRealtimeSession();
      const channel = realtime.channel("motamii-room:" + id, { config: { private: true, presence: { key: String(session.user.id) } } });
      let closed = false;
      let firstConnectionResolved = false;
      let tracking = Promise.resolve();
      const unsubscribe = async () => {
        if (closed) return;
        closed = true;
        try { await realtime.removeChannel(channel); } finally { handlers.onStatus?.("CLOSED", null); }
      };
      channel
        .on("postgres_changes", { event: "*", schema: "public", table: "motamii_game_room_events", filter: "room_id=eq." + id }, (change) => handlers.onEvent?.(change))
        .on("postgres_changes", { event: "*", schema: "public", table: "motamii_game_room_players", filter: "room_id=eq." + id }, (change) => handlers.onPlayersChange?.(change))
        .on("presence", { event: "sync" }, () => handlers.onPresenceChange?.(realtimePresenceState(channel.presenceState())))
        .on("presence", { event: "join" }, () => handlers.onPresenceChange?.(realtimePresenceState(channel.presenceState())))
        .on("presence", { event: "leave" }, () => handlers.onPresenceChange?.(realtimePresenceState(channel.presenceState())));
      return new Promise((resolve, reject) => {
        channel.subscribe(async (status, error) => {
          if (closed) return;
          if (status === "SUBSCRIBED") {
            handlers.onStatus?.(firstConnectionResolved ? "RECONNECTED" : "CONNECTED", null);
            firstConnectionResolved = true;
            tracking = tracking.then(async () => {
              await refreshRealtimeSession();
              await channel.track({ user_id: session.user.id, online_at: new Date().toISOString() });
              handlers.onPresenceChange?.(realtimePresenceState(channel.presenceState()));
            }).catch((trackError) => handlers.onStatus?.("PRESENCE_ERROR", trackError));
            resolve(unsubscribe);
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            handlers.onStatus?.("RECONNECTING", error || new Error(status));
          } else if (status === "CLOSED") {
            handlers.onStatus?.("DISCONNECTED", error || null);
            if (!firstConnectionResolved) reject(error || new Error("Connexion temps réel au salon impossible."));
          } else {
            handlers.onStatus?.(status, error || null);
          }
        });
      });
    },
    async setCloudVariable(appId, key, value) {
      if (!session?.access_token || !session.user?.id) throw new Error("Connecte un utilisateur avant d’enregistrer une variable cloud.");
      const application = String(appId || "").trim();
      const variableKey = String(key ?? "").trim();
      if (!application || application.length > 120 || !variableKey || variableKey.length > 120) throw new Error("Identifiant d’application ou nom de variable cloud invalide (1 à 120 caractères).");
      await request("/rest/v1/motamii_user_variables?on_conflict=user_id%2Capp_id%2Cvariable_key", {
        method: "POST", authenticated: true,
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: { user_id: session.user.id, app_id: application, variable_key: variableKey, value: value === undefined ? null : value, updated_at: new Date().toISOString() },
      });
      return true;
    },
    async getCloudVariable(appId, key) {
      if (!session?.access_token) throw new Error("Connecte un utilisateur avant de lire une variable cloud.");
      const application = String(appId || "").trim();
      const variableKey = String(key ?? "").trim();
      if (!application || application.length > 120 || !variableKey || variableKey.length > 120) throw new Error("Identifiant d’application ou nom de variable cloud invalide (1 à 120 caractères).");
      const query = new URLSearchParams({ select: "value", app_id: "eq." + application, variable_key: "eq." + variableKey, limit: "1" });
      const rows = await request("/rest/v1/motamii_user_variables?" + query.toString(), { authenticated: true });
      return Array.isArray(rows) && rows.length ? rows[0].value : null;
    },
    async deleteCloudVariable(appId, key) {
      if (!session?.access_token) throw new Error("Connecte un utilisateur avant de supprimer une variable cloud.");
      const application = String(appId || "").trim();
      const variableKey = String(key ?? "").trim();
      if (!application || application.length > 120 || !variableKey || variableKey.length > 120) throw new Error("Identifiant d’application ou nom de variable cloud invalide (1 à 120 caractères).");
      const query = new URLSearchParams({ app_id: "eq." + application, variable_key: "eq." + variableKey });
      await request("/rest/v1/motamii_user_variables?" + query.toString(), { method: "DELETE", authenticated: true });
      return true;
    },
    getSession() {
      if (!session) return null;
      return { user: session.user || null, expires_at: session.expires_at || null };
    },
    async getAccessToken() {
      if (!session?.access_token) return null;
      const expiresAt = Number(session.expires_at || 0);
      if (expiresAt && expiresAt * 1000 <= Date.now() + 60_000 && session.refresh_token) {
        const refreshed = await request("/auth/v1/token?grant_type=refresh_token", {
          method: "POST",
          body: { refresh_token: session.refresh_token },
        });
        if (!refreshed?.access_token) throw new Error("La session Supabase n’a pas pu être renouvelée.");
        session = { ...session, ...refreshed, expires_at: refreshed.expires_at || Math.floor(Date.now() / 1000 + Number(refreshed.expires_in || 3600)) };
        realtime?.realtime?.setAuth?.(session.access_token);
      }
      return session.access_token;
    },
  };
}
