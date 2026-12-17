import React, { useEffect, useState } from "react";
import { X, UserCircle2, ShieldCheck, LogIn, UserPlus, LogOut, Mail, KeyRound, Save, RefreshCw } from "lucide-react";
import { supabase } from "./lib/supabase.js";
import {
  getMotamiiAccount,
  getMotamiiProfile,
  signUpMotamiiAccount,
  signInMotamiiAccount,
  requestMotamiiPasswordReset,
  updateMotamiiProfile,
  signOutMotamiiAccount,
  onMotamiiAccountChange,
} from "./lib/account.js";

const MODES = { signIn: "signin", signUp: "signup", reset: "reset" };

export default function MotamiiAccountCenter({ onClose }) {
  const [mode, setMode] = useState(MODES.signIn);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function refreshAccount() {
    if (!supabase) {
      setError("Le projet Supabase central n’est pas configuré dans les variables VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY.");
      setBusy(false);
      return;
    }
    try {
      const currentUser = await getMotamiiAccount();
      setUser(currentUser);
      if (currentUser) {
        const currentProfile = await getMotamiiProfile();
        setProfile(currentProfile);
        setDisplayName(currentProfile?.display_name || currentUser.user_metadata?.display_name || "");
        setAvatarUrl(currentProfile?.avatar_url || "");
        setEmail(currentUser.email || "");
      } else {
        setProfile(null);
      }
    } catch (err) {
      setError(err.message || "Impossible de charger le compte.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    refreshAccount();
    if (!supabase) return undefined;
    const unsubscribe = onMotamiiAccountChange(({ user: nextUser }) => {
      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
      } else {
        // Run profile reads after the auth callback returns to avoid holding the
        // Supabase auth lock while issuing another Supabase request.
        window.setTimeout(() => { void refreshAccount(); }, 0);
      }
    });
    return unsubscribe;
  }, []);

  async function submitAuth(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      if (mode === MODES.signUp) {
        const result = await signUpMotamiiAccount({
          email,
          password,
          displayName,
          emailRedirectTo: window.location.origin,
        });
        if (result.user && !result.session) {
          setNotice("Compte créé. Consulte ta boîte mail pour confirmer ton adresse avant de te connecter.");
        } else {
          setNotice("Ton compte Motamii est prêt.");
          await refreshAccount();
        }
      } else if (mode === MODES.reset) {
        await requestMotamiiPasswordReset(email, window.location.origin);
        setNotice("Si cette adresse correspond à un compte, un e-mail de récupération a été envoyé.");
      } else {
        await signInMotamiiAccount({ email, password });
        setNotice("Connexion réussie.");
        await refreshAccount();
      }
    } catch (err) {
      setError(err.message || "Une erreur est survenue.");
    } finally {
      setSaving(false);
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const updated = await updateMotamiiProfile({ displayName, avatarUrl, locale: "fr" });
      setProfile(updated);
      setNotice("Profil Motamii enregistré.");
    } catch (err) {
      setError(err.message || "Impossible d’enregistrer le profil.");
    } finally {
      setSaving(false);
    }
  }

  async function signOut() {
    setError("");
    setNotice("");
    setSaving(true);
    try {
      await signOutMotamiiAccount();
      setUser(null);
      setProfile(null);
      setPassword("");
      setMode(MODES.signIn);
      setNotice("Déconnexion effectuée sur cet appareil.");
    } catch (err) {
      setError(err.message || "Impossible de se déconnecter.");
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setPassword("");
      setNotice("Mot de passe mis à jour.");
    } catch (err) {
      setError(err.message || "Impossible de mettre à jour le mot de passe.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="motamii-account-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="motamii-account-panel" role="dialog" aria-modal="true" aria-labelledby="motamii-account-title">
        <header className="motamii-account-header">
          <div className="motamii-account-brand"><span><UserCircle2 size={22}/></span><div><small>ESPACE PERSONNEL</small><h2 id="motamii-account-title">Compte Motamii</h2></div></div>
          <button type="button" className="motamii-account-close" onClick={onClose} aria-label="Fermer"><X size={19}/></button>
        </header>
        {busy ? <div className="motamii-account-loading"><RefreshCw size={18}/> Chargement du compte…</div> : user ? (
          <div className="motamii-account-content">
            <div className="motamii-account-status"><span className="motamii-account-avatar">{(displayName || user.email || "M").trim().charAt(0).toUpperCase()}</span><div><b>{displayName || "Membre Motamii"}</b><small>{user.email}</small><small className="motamii-account-id">Identité Motamii vérifiée</small></div><span className="motamii-account-online"><i/> Connecté</span></div>
            <form className="motamii-account-form" onSubmit={saveProfile}>
              <label>Nom affiché<input value={displayName} maxLength={60} onChange={(event) => setDisplayName(event.target.value)} placeholder="Ton pseudonyme"/></label>
              <label>URL de l’avatar<input type="url" value={avatarUrl} onChange={(event) => setAvatarUrl(event.target.value)} placeholder="https://…"/></label>
              <button className="motamii-account-primary" type="submit" disabled={saving}><Save size={16}/> Enregistrer le profil</button>
            </form>
            <form className="motamii-account-form motamii-account-password" onSubmit={changePassword}>
              <label>Nouveau mot de passe<input type="password" value={password} minLength={6} autoComplete="new-password" onChange={(event) => setPassword(event.target.value)} placeholder="6 caractères minimum" required/></label>
              <button className="motamii-account-secondary" type="submit" disabled={saving}><KeyRound size={15}/> Modifier le mot de passe</button>
            </form>
            <div className="motamii-account-footer"><span><ShieldCheck size={15}/> Profil synchronisé avec les plateformes Motamii compatibles.</span><button type="button" onClick={signOut} disabled={saving}><LogOut size={15}/> Déconnexion</button></div>
          </div>
        ) : (
          <div className="motamii-account-content">
            <div className="motamii-account-tabs">
              <button type="button" className={mode === MODES.signIn ? "active" : ""} onClick={() => { setMode(MODES.signIn); setError(""); setNotice(""); }}><LogIn size={15}/> Connexion</button>
              <button type="button" className={mode === MODES.signUp ? "active" : ""} onClick={() => { setMode(MODES.signUp); setError(""); setNotice(""); }}><UserPlus size={15}/> Créer un compte</button>
            </div>
            <form className="motamii-account-form" onSubmit={submitAuth}>
              {mode === MODES.signUp && <label>Nom affiché<input value={displayName} maxLength={60} onChange={(event) => setDisplayName(event.target.value)} placeholder="Ton pseudonyme" required/></label>}
              <label><span><Mail size={14}/> Adresse e-mail</span><input type="email" value={email} autoComplete="email" onChange={(event) => setEmail(event.target.value)} placeholder="nom@exemple.fr" required/></label>
              {mode !== MODES.reset && <label><span><KeyRound size={14}/> Mot de passe</span><input type="password" value={password} minLength={6} autoComplete={mode === MODES.signUp ? "new-password" : "current-password"} onChange={(event) => setPassword(event.target.value)} placeholder="6 caractères minimum" required/></label>}
              <button className="motamii-account-primary" type="submit" disabled={saving}>{saving ? "Patiente…" : mode === MODES.signUp ? "Créer mon compte Motamii" : mode === MODES.reset ? "Envoyer le lien de récupération" : "Se connecter"}</button>
            </form>
            <div className="motamii-account-links">
              {mode !== MODES.reset ? <button type="button" onClick={() => { setMode(MODES.reset); setError(""); setNotice(""); }}>Mot de passe oublié ?</button> : <button type="button" onClick={() => { setMode(MODES.signIn); setError(""); setNotice(""); }}>Retour à la connexion</button>}
            </div>
            <p className="motamii-account-privacy"><ShieldCheck size={14}/> Un seul compte Motamii pour les applications qui utilisent le projet central.</p>
          </div>
        )}
        {notice && <p className="motamii-account-notice" role="status">{notice}</p>}
        {error && <p className="motamii-account-error" role="alert">{error}</p>}
      </section>
    </div>
  );
}
