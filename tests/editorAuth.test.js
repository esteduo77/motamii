import test from "node:test";
import assert from "node:assert/strict";
import { runEditorProject } from "../src/engine/editorRuntime.js";

test("editor authentication blocks call the configured adapter and expose safe profile fields", async () => {
  const calls = [];
  let session = null;
  const auth = {
    async signUp(email, password) { calls.push(["sign-up", email, password]); return { id: "new-user", email }; },
    async signIn(email, password) { calls.push(["sign-in", email, password]); session = true; return { id: "new-user", email }; },
    async signOut() { calls.push(["sign-out"]); session = null; },
    async getProfile() { calls.push(["profile"]); return session ? { id: "new-user", email: "person@example.com" } : null; },
    getSession() { return session ? { user: { id: "new-user" } } : null; },
  };
  const result = await runEditorProject([
    { type: "variable", value: "email", initial: "person@example.com" },
    { type: "variable", value: "password", initial: "safe-password-123" },
    { type: "auth-sign-in", email: "$email", password: "$password", userVariable: "person", statusVariable: "state" },
    { type: "auth-get-profile", userVariable: "profile", statusVariable: "profileState" },
    { type: "auth-sign-out", statusVariable: "state" },
  ], { auth });
  assert.deepEqual(calls.map((call) => call[0]), ["sign-in", "profile", "sign-out"]);
  assert.equal(result.variables.person.id, "new-user");
  assert.equal(result.variables.profile.email, "person@example.com");
  assert.equal(result.variables.profileState, "signed-in");
  assert.equal(result.variables.state, "signed-out");
  assert.equal(result.output.includes("safe-password-123"), false);
});

test("authentication blocks fail clearly if no provider is configured", async () => {
  await assert.rejects(runEditorProject([{ type: "auth-get-profile", userVariable: "user", statusVariable: "status" }]), /Configure Supabase Auth/);
});

test("authentication guard executes only the connected or disconnected branch", async () => {
  const connected = await runEditorProject([{
    type: "auth-require-user",
    userVariable: "currentUser",
    then: [{ type: "text", value: "Espace privé" }],
    else: [{ type: "text", value: "Connexion requise" }],
  }], { auth: { getSession: () => ({ user: { id: "u42", email: "private@example.com" } }) } });
  assert.deepEqual(connected.output, ["Espace privé"]);
  assert.equal(connected.variables.currentUser.id, "u42");

  const disconnected = await runEditorProject([{
    type: "auth-require-user",
    userVariable: "currentUser",
    then: [{ type: "text", value: "Espace privé" }],
    else: [{ type: "text", value: "Connexion requise" }],
  }], { auth: { getSession: () => null } });
  assert.deepEqual(disconnected.output, ["Connexion requise"]);
  assert.equal(disconnected.variables.currentUser, null);
});

test("authentication guard requires a configured provider", async () => {
  await assert.rejects(runEditorProject([{ type: "auth-require-user", then: [], else: [] }]), /Configure Supabase Auth/);
});

test("profile management and email recovery blocks call Supabase adapter methods", async () => {
  const calls = [];
  const auth = {
    async updateProfile(data) { calls.push(["update", data]); return { id: "u1" }; },
    async requestPasswordReset(email) { calls.push(["reset", email]); },
    async resendEmailVerification(email) { calls.push(["verify", email]); },
  };
  const result = await runEditorProject([
    { type: "variable", value: "displayName", initial: "Sam" },
    { type: "variable", value: "avatarUrl", initial: "https://cdn.example.com/avatar.png" },
    { type: "variable", value: "email", initial: "sam@example.com" },
    { type: "auth-update-profile", displayName: "$displayName", avatarUrl: "$avatarUrl", statusVariable: "profileStatus" },
    { type: "auth-reset-password", email: "$email", statusVariable: "resetStatus" },
    { type: "auth-resend-verification", email: "$email", statusVariable: "verifyStatus" },
  ], { auth });
  assert.deepEqual(calls, [
    ["update", { displayName: "Sam", avatarUrl: "https://cdn.example.com/avatar.png" }],
    ["reset", "sam@example.com"],
    ["verify", "sam@example.com"],
  ]);
  assert.equal(result.variables.profileStatus, "profile-updated");
  assert.equal(result.variables.resetStatus, "reset-email-sent");
  assert.equal(result.variables.verifyStatus, "verification-email-sent");
});
