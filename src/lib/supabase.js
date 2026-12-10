import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isCloudConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isCloudConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      realtime: {
        params: { eventsPerSecond: 10 },
      },
    })
  : null;

export async function getCloudStatus() {
  if (!supabase) return { configured: false, connected: false };
  const { error } = await supabase.auth.getSession();
  return { configured: true, connected: !error, error: error?.message ?? null };
}

export async function saveProjectToCloud(project) {
  if (!supabase) throw new Error("Supabase n'est pas configuré.");
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) throw new Error("Connecte-toi pour sauvegarder dans le cloud.");

  const payload = {
    owner_id: userData.user.id,
    name: project.name,
    project_type: project.projectType,
    document: project.document,
    updated_at: new Date().toISOString(),
  };

  if (project.id) {
    const { data, error } = await supabase
      .from("projects")
      .update(payload)
      .eq("id", project.id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  const { data, error } = await supabase
    .from("projects")
    .insert(payload)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function listCloudProjects() {
  if (!supabase) throw new Error("Supabase n'est pas configuré.");
  const { data, error } = await supabase
    .from("projects")
    .select("id,name,project_type,updated_at")
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return data;
}

export async function loadCloudProject(projectId) {
  if (!supabase) throw new Error("Supabase n'est pas configuré.");
  const { data, error } = await supabase
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .single();
  if (error) throw error;
  return data;
}

export async function setCloudVariable(projectId, key, value) {
  if (!supabase) throw new Error("Supabase n'est pas configuré.");
  const { data, error } = await supabase
    .from("cloud_variables")
    .upsert(
      { project_id: projectId, key, value, updated_at: new Date().toISOString() },
      { onConflict: "project_id,key" }
    )
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function getCloudVariable(projectId, key) {
  if (!supabase) throw new Error("Supabase n'est pas configuré.");
  const { data, error } = await supabase
    .from("cloud_variables")
    .select("value")
    .eq("project_id", projectId)
    .eq("key", key)
    .maybeSingle();
  if (error) throw error;
  return data?.value ?? null;
}
