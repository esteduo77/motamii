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
  assert.equal(Object.values(result.variables).includes("safe-password-123"), false);
});

test("authentication blocks fail clearly if no provider is configured", async () => {
  await assert.rejects(runEditorProject([{ type: "auth-get-profile", userVariable: "user", statusVariable: "status" }]), /Configure Supabase Auth/);
});
