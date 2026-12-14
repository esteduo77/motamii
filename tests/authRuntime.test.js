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


test("retracks room presence after a Realtime reconnect", async () => {
  const calls = [];
  let subscriptionCallback;
  let trackCount = 0;
  let removed = false;
  const statuses = [];
  const presenceUpdates = [];
  const channel = {
    on() { return this; },
    subscribe(callback) {
      subscriptionCallback = callback;
      queueMicrotask(() => callback("SUBSCRIBED"));
      return this;
    },
    async track() { trackCount += 1; },
    presenceState() { return { "player-1": [{ user_id: "u1" }] }; },
  };
  const realtimeClient = {
    realtime: { setAuth(token) { this.token = token; } },
    channel() { return channel; },
    async removeChannel() { removed = true; },
  };
  const client = createSupabaseAuthClient(config, {
    fetch: mockFetch([{ status: 200, body: {
      access_token: "room-access", refresh_token: "room-refresh",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: "u1", email: "player@example.com" },
    } }], calls),
    realtimeClient,
  });
  await client.signIn("player@example.com", "password123");
  const unsubscribe = await client.subscribeToGameRoom("12345678-1234-1234-1234-123456789abc", {
    onStatus: (status) => statuses.push(status),
    onPresenceChange: (presence) => presenceUpdates.push(presence),
  });
  await new Promise((resolve) => setImmediate(resolve));
  subscriptionCallback("TIMED_OUT", new Error("network lost"));
  subscriptionCallback("SUBSCRIBED");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(trackCount, 2);
  assert.deepEqual(statuses.slice(0, 3), ["CONNECTED", "RECONNECTING", "RECONNECTED"]);
  assert.equal(presenceUpdates.length, 2);
  await unsubscribe();
  assert.equal(removed, true);
});


test("writes cloud variables with the authenticated owner id required by RLS", async () => {
  const calls = [];
  const client = createSupabaseAuthClient(config, { fetch: mockFetch([
    { status: 200, body: { access_token: "cloud-access", user: { id: "owner-42", email: "cloud@example.com" } } },
    { status: 201, body: {} },
  ], calls) });
  await client.signIn("cloud@example.com", "password123");
  assert.equal(await client.setCloudVariable("app-one", "best-score", 125), true);
  assert.equal(calls[1].url, "https://demo.supabase.co/rest/v1/motamii_user_variables?on_conflict=user_id%2Capp_id%2Cvariable_key");
  const payload = JSON.parse(calls[1].init.body);
  assert.deepEqual({ user_id: payload.user_id, app_id: payload.app_id, variable_key: payload.variable_key, value: payload.value }, {
    user_id: "owner-42", app_id: "app-one", variable_key: "best-score", value: 125,
  });
  assert.equal(typeof payload.updated_at, "string");
  assert.equal(calls[1].init.headers.Authorization, "Bearer cloud-access");
});


test("refreshes an expired Supabase session before returning an AI access token", async () => {
  const calls = [];
  const client = createSupabaseAuthClient(config, { fetch: mockFetch([
    { status: 200, body: { access_token: "expired-token", refresh_token: "refresh-test", expires_at: 1, user: { id: "u4" } } },
    { status: 200, body: { access_token: "fresh-token", refresh_token: "refresh-next", expires_at: 4102444800 } },
  ], calls) });
  await client.signIn("ai@example.com", "password123");
  assert.equal(await client.getAccessToken(), "fresh-token");
  assert.equal(calls[1].url, "https://demo.supabase.co/auth/v1/token?grant_type=refresh_token");
  assert.deepEqual(JSON.parse(calls[1].init.body), { refresh_token: "refresh-test" });
});
