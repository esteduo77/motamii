import test from "node:test";
import assert from "node:assert/strict";
import { createSupabaseAuthClient } from "../src/engine/authRuntime.js";

const config = { provider: "supabase", endpoint: "https://demo.supabase.co", publicKey: "sb_publishable_test" };
function mockFetch(responses, calls) {
  return async (url, init) => {
    calls.push({ url, init });
    const item = responses.shift();
    return { ok: item.status < 400, status: item.status, text: async () => JSON.stringify(item.body) };
  };
}

test("signs up and signs in with Supabase Auth using only the public key", async () => {
  const calls = [];
  const client = createSupabaseAuthClient(config, { fetch: mockFetch([
    { status: 200, body: { user: { id: "u1", email: "a@example.com" } } },
    { status: 200, body: { access_token: "access-test", user: { id: "u1", email: "a@example.com" }, expires_at: 123 } },
    { status: 200, body: { id: "u1", email: "a@example.com" } },
    { status: 204, body: {} },
  ], calls) });
  const created = await client.signUp("a@example.com", "password123");
  assert.equal(created.id, "u1");
  const user = await client.signIn("a@example.com", "password123");
  assert.equal(user.email, "a@example.com");
  assert.equal((await client.getProfile()).id, "u1");
  assert.equal(await client.signOut(), true);
  assert.equal(client.getSession(), null);
  assert.equal(calls[1].url, "https://demo.supabase.co/auth/v1/token?grant_type=password");
  assert.equal(calls[1].init.headers.apikey, "sb_publishable_test");
  assert.equal(calls[2].init.headers.Authorization, "Bearer access-test");
});

test("rejects secrets, invalid credentials and reports provider errors", async () => {
  assert.throws(() => createSupabaseAuthClient({ ...config, publicKey: "service_role_secret" }), /Configuration Supabase/);
  const calls = [];
  const client = createSupabaseAuthClient(config, { fetch: mockFetch([{ status: 400, body: { msg: "Invalid login credentials" } }], calls) });
  await assert.rejects(client.signIn("bad", "short"), /Adresse e-mail invalide/);
  await assert.rejects(client.signIn("a@example.com", "password123"), /Invalid login credentials/);
});


test("updates the password only with an authenticated session", async () => {
  const calls = [];
  const client = createSupabaseAuthClient(config, { fetch: mockFetch([
    { status: 200, body: { access_token: "access-test", user: { id: "u2" } } },
    { status: 200, body: { id: "u2", email: "recover@example.com" } },
  ], calls) });
  await assert.rejects(client.updatePassword("new-password"), /lien de récupération/);
  await client.signIn("recover@example.com", "old-password");
  assert.equal(await client.updatePassword("new-password"), true);
  assert.equal(calls[1].url, "https://demo.supabase.co/auth/v1/user");
  assert.equal(calls[1].init.method, "PUT");
  assert.deepEqual(JSON.parse(calls[1].init.body), { password: "new-password" });
  await assert.rejects(client.updatePassword("short"), /entre 6 et 256/);
});

test("requests an email change only with an authenticated session", async () => {
  const calls = [];
  const client = createSupabaseAuthClient(config, { fetch: mockFetch([
    { status: 200, body: { access_token: "access-email", user: { id: "u3", email: "old@example.com" } } },
    { status: 200, body: { id: "u3", email: "new@example.com" } },
  ], calls) });
  await assert.rejects(client.updateEmail("new@example.com"), /Connecte-toi/);
  await client.signIn("old@example.com", "password123");
  const change = await client.updateEmail("new@example.com");
  assert.equal(change.status, "email-change-pending");
  assert.equal(calls[1].url, "https://demo.supabase.co/auth/v1/user");
  assert.equal(calls[1].init.method, "PUT");
  assert.equal(calls[1].init.headers.Authorization, "Bearer access-email");
  assert.deepEqual(JSON.parse(calls[1].init.body), { email: "new@example.com" });
  await assert.rejects(client.updateEmail("bad-address"), /Adresse e-mail invalide/);
});
