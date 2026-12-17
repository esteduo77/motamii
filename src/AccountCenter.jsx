import React, { useCallback, useEffect, useState } from "react";
import "./account-center.css";
import { ArrowLeft, CheckCircle2, KeyRound, LogOut, Mail, ShieldCheck, UserRound, X } from "lucide-react";
import { isCloudConfigured, supabase } from "./lib/supabase.js";
import {
  getMotamiiAccount,
  getMotamiiProfile,
  onMotamiiAccountChange,
  requestMotamiiPasswordReset,
  signInMotamiiAccount,
  signOutMotamiiAccount,
  signUpMotamiiAccount,
  updateMotamiiProfile,
} from "./lib/account.js";

const initialForm = { email: "", password: "", displayName: "" };

export default function AccountCenter({ onClose }) {
  const [mode, setMode] = useState("signin");
  const [form, setForm] = useState(initialForm);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [displayName, setDisplayName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info");

  const notify = useCallback((text, type = "info") => {
    setMessage(text);
    setMessageType(type);
  }, []);

  const refreshProfile = useCallback(async (currentUser) => {
    if (!currentUser) {
      setProfile(null);
      setDisplayName("");
      return;
    }
    try {
      const currentProfile = await getMotamiiProfile();
      setProfile(currentProfile);
      setDisplayName(currentProfile?.display_name || currentUser.user_metadata?.display_name || "");
    } catch (error) {
      setProfile(null);
      setDisplayName(currentUser.user_metadata?.display_name || "");
      notify("Profil indisponible : " + error.message, "error");
    }
  }, [notify]);

  useEffect(() => {
    let active = true;
    if (!isCloudConfigured) return undefined;
    const recoveryParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    if (recoveryParams.get("type") === "recovery") setRecoveryMode(true);
    getMotamiiAccount()
      .then((currentUser) => {
        if (!active) return;
        setUser(currentUser);
        return refreshProfile(currentUser);
      })
      .catch((error) => notify(error.message, "error"));
    const unsubscribe = onMotamiiAccountChange(({ event, user: currentUser }) => {
      if (!active) return;
      setUser(currentUser);
      if (event === "PASSWORD_RECOVERY") {
        setRecoveryMode(true);
        notify("Choisis un nouveau mot de passe pour ton compte Motamii.");
      } else if (event === "SIGNED_IN") {
        setRecoveryMode(false);
        notify("Connexion réussie.", "success");
      } else if (event === "SIGNED_OUT") {
        setRecoveryMode(false);
        setProfile(null);
        setDisplayName("");
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [notify, refreshProfile]);

  const setField = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  async function submitAuth(event) {
    event.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const result = await signUpMotamiiAccount({
          email: form.email,
          password: form.password,
          displayName: form.displayName,
          emailRedirectTo: window.location.origin,
        });
        if (result.session) {
          setUser(result.user);
          await refreshProfile(result.user);
          notify("Ton compte Motamii est créé.", "success");
        } else {
          notify("Compte créé. Vérifie ta boîte e-mail pour confirmer ton adresse avant de te connecter.", "success");
          setMode("signin");
        }
      } else {
        const result = await signInMotamiiAccount({ email: form.email, password: form.password });
        setUser(result.user);
        await refreshProfile(result.user);
        notify("Bienvenue dans Motamii Studio.", "success");
      }
      setForm((current) => ({ ...current, password: "" }));
    } catch (error) {
      notify(error.message || "Impossible de traiter la demande.", "error");
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    if (!form.email.trim()) {
      notify("Saisis ton adresse e-mail pour recevoir le lien de récupération.", "error");
      return;
    }
    setBusy(true);
    try {
      await requestMotamiiPasswordReset(form.email, window.location.origin);
      notify("Si un compte correspond à cette adresse, un e-mail de récupération va être envoyé.", "success");
    } catch (error) {
      notify(error.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    if (displayName.trim().length < 3 || displayName.trim().length > 30) {
      notify("Le pseudonyme doit contenir entre 3 et 30 caractères.", "error");
      return;
    }
    setBusy(true);
    try {
      const updated = await updateMotamiiProfile({ displayName });
      setProfile(updated);
      notify("Ton profil Motamii est enregistré.", "success");
    } catch (error) {
      notify(error.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function saveNewPassword(event) {
    event.preventDefault();
    if (newPassword.length < 8 || newPassword !== confirmPassword) {
      notify(newPassword.length < 8 ? "Le mot de passe doit contenir au moins 8 caractères." : "Les deux mots de passe ne correspondent pas.", "error");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setRecoveryMode(false);
      setNewPassword("");
      setConfirmPassword("");
      notify("Ton mot de passe a été mis à jour.", "success");
    } catch (error) {
      notify(error.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    try {
      await signOutMotamiiAccount();
      setUser(null);
      setProfile(null);
      setDisplayName("");
      notify("Tu es déconnecté de cette plateforme.", "success");
    } catch (error) {
      notify(error.message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="account-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="account-center" role="dialog" aria-modal="true" aria-labelledby="account-center-title">
        <header className="account-center-header">
          <div className="account-center-brand"><span className="account-center-mark"><ShieldCheck size={20}/></span><div><h2 id="account-center-title">Compte Motamii</h2><p>Un compte commun pour l’écosystème Motamii</p></div></div>
          <button type="button" className="account-close" onClick={onClose} aria-label="Fermer"><X size={19}/></button>
        </header>
        {!isCloudConfigured ? (
          <div className="account-config-warning"><KeyRound size={22}/><h3>Connexion cloud non configurée</h3><p>Ajoute VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY dans les variables d’environnement de Studio. N’utilise jamais une clé service_role dans le navigateur.</p></div>
        ) : recoveryMode ? (
          <form className="account-form" onSubmit={saveNewPassword}>
            <div className="account-section-title"><KeyRound size={18}/><h3>Nouveau mot de passe</h3></div>
            <label>Nouveau mot de passe<input type="password" autoComplete="new-password" minLength={8} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)}/></label>
            <label>Confirmer le mot de passe<input type="password" autoComplete="new-password" minLength={8} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)}/></label>
            <button className="account-primary" disabled={busy}>Enregistrer le mot de passe</button>
          </form>
        ) : user ? (
          <div className="account-signed-in">
            <div className="account-user-card"><span className="account-avatar">{(displayName || user.email || "M").slice(0,1).toUpperCase()}</span><div><b>{displayName || user.email}</b><span>{user.email}</span><small><CheckCircle2 size={13}/> Session Motamii active</small></div></div>
            <form className="account-form" onSubmit={saveProfile}>
              <div className="account-section-title"><UserRound size={18}/><h3>Profil commun</h3></div>
              <p className="account-muted">Ce pseudonyme est enregistré dans le profil partagé entre les plateformes connectées au même projet Auth.</p>
              <label>Pseudonyme<input type="text" autoComplete="nickname" minLength={3} maxLength={30} required value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Ton pseudonyme"/></label>
              <div className="account-profile-meta">{profile?.share_code ? "Code de partage : " + profile.share_code : "Profil en attente de synchronisation."}</div>
              <button className="account-primary" disabled={busy}>Enregistrer mon profil</button>
            </form>
            <button type="button" className="account-secondary account-logout" onClick={signOut} disabled={busy}><LogOut size={16}/> Déconnexion de Studio</button>
          </div>
        ) : (
          <div className="account-auth-layout">
            <div className="account-tabs"><button type="button" className={mode === "signin" ? "active" : ""} onClick={() => { setMode("signin"); notify(""); }}>Connexion</button><button type="button" className={mode === "signup" ? "active" : ""} onClick={() => { setMode("signup"); notify(""); }}>Créer un compte</button></div>
            <form className="account-form" onSubmit={submitAuth}>
              {mode === "signup" && <label>Pseudonyme<input type="text" autoComplete="nickname" minLength={3} maxLength={30} required value={form.displayName} onChange={setField("displayName")} placeholder="Comment veux-tu apparaître ?"/></label>}
              <label><span>Adresse e-mail</span><span className="account-input-wrap"><Mail size={16}/><input type="email" autoComplete="email" required value={form.email} onChange={setField("email")} placeholder="toi@exemple.fr"/></span></label>
              <label>Mot de passe<input type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={mode === "signup" ? 8 : undefined} required value={form.password} onChange={setField("password")} placeholder={mode === "signup" ? "8 caractères minimum" : "Ton mot de passe"}/></label>
              <button className="account-primary" disabled={busy}>{busy ? "Patiente…" : mode === "signup" ? "Créer mon compte Motamii" : "Se connecter"}</button>
            </form>
            {mode === "signin" && <button type="button" className="account-link" onClick={resetPassword} disabled={busy}>Mot de passe oublié ?</button>}
            <div className="account-security-note"><ShieldCheck size={15}/> Connexion sécurisée par Supabase Auth. Ton mot de passe n’est jamais stocké par Studio.</div>
          </div>
        )}
        {message && <div className={"account-message " + messageType} role="status">{message}</div>}
        <footer className="account-center-footer"><span>Motamii Account Center</span><button type="button" onClick={onClose}><ArrowLeft size={14}/> Retour au Studio</button></footer>
      </section>
    </div>
  );
}
