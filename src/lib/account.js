import { supabase } from "./supabase.js";

const PROFILE_COLUMNS =
  "user_id,share_code,display_name,avatar_url,locale,created_at,updated_at";

function requireSupabase() {
  if (!supabase) {
    throw new Error("Le compte Motamii n'est pas configuré sur cette plateforme.");
  }
  return supabase;
}

/** Returns the verified Supabase Auth user, or null when signed out. */
export async function getMotamiiAccount() {
  const client = requireSupabase();
  const { data, error } = await client.auth.getUser();
  if (error) throw error;
  return data.user ?? null;
}

/** Creates an account in the central Motamii Auth project. */
export async function signUpMotamiiAccount({
  email,
  password,
  displayName = "",
  emailRedirectTo,
}) {
  const client = requireSupabase();
  const options = {
    data: { display_name: displayName.trim() || null },
  };
  if (emailRedirectTo) options.emailRedirectTo = emailRedirectTo;

  const { data, error } = await client.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options,
  });
  if (error) throw error;
  return data;
}

/** Signs in with the same Motamii credentials used by the other platforms. */
export async function signInMotamiiAccount({ email, password }) {
  const client = requireSupabase();
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) throw error;
  return data;
}

/** Sends a password-reset email for the shared Motamii account. */
export async function requestMotamiiPasswordReset(email, redirectTo) {
  const client = requireSupabase();
  const options = redirectTo ? { redirectTo } : undefined;
  const { data, error } = await client.auth.resetPasswordForEmail(
    email.trim().toLowerCase(),
    options,
  );
  if (error) throw error;
  return data;
}

/** Reads only the signed-in user's shared profile. */
export async function getMotamiiProfile() {
  const client = requireSupabase();
  const user = await getMotamiiAccount();
  if (!user) return null;

  const { data, error } = await client
    .from("motamii_profiles")
    .select(PROFILE_COLUMNS)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Updates a strict allow-list of display-only profile fields. */
export async function updateMotamiiProfile(profile = {}) {
  const client = requireSupabase();
  const user = await getMotamiiAccount();
  if (!user) throw new Error("Connecte-toi pour modifier ton profil.");

  const updates = {};
  if (Object.hasOwn(profile, "displayName")) {
    updates.display_name = String(profile.displayName ?? "").trim() || null;
  }
  if (Object.hasOwn(profile, "avatarUrl")) {
    updates.avatar_url = String(profile.avatarUrl ?? "").trim() || null;
  }
  if (Object.hasOwn(profile, "locale")) {
    updates.locale = String(profile.locale ?? "fr").trim() || "fr";
  }
  if (Object.keys(updates).length === 0) {
    throw new Error("Aucune information de profil à modifier.");
  }

  const { data, error } = await client
    .from("motamii_profiles")
    .update(updates)
    .eq("user_id", user.id)
    .select(PROFILE_COLUMNS)
    .single();
  if (error) throw error;
  return data;
}

/** Signs out this app's local session; other platform sessions are unaffected. */
export async function signOutMotamiiAccount() {
  const client = requireSupabase();
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) throw error;
}

/** Subscribe to sign-in/sign-out changes. Always call the returned unsubscribe. */
export function onMotamiiAccountChange(callback) {
  const client = requireSupabase();
  const { data } = client.auth.onAuthStateChange((event, session) => {
    callback({ event, user: session?.user ?? null });
  });
  return () => data.subscription.unsubscribe();
}
