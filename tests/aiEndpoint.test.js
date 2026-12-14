import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/ai.js";

function responseRecorder() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    end(value) { this.body = value ? JSON.parse(value) : null; },
  };
}

async function invoke(req) {
  const res = responseRecorder();
  await handler(req, res);
  return res;
}

const envKeys = [
  "SUPABASE_URL", "SUPABASE_ANON_KEY", "AI_GATEWAY_API_KEY",
  "VERCEL_OIDC_TOKEN", "MOTAMII_AI_MODEL",
];
function setConfiguredEnv() {
  const previous = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  Object.assign(process.env, {
    SUPABASE_URL: "https://project.supabase.co",
    SUPABASE_ANON_KEY: "public-test-key",
    AI_GATEWAY_API_KEY: "server-only-test-key",
    MOTAMII_AI_MODEL: "test-provider/test-model",
  });
  return () => envKeys.forEach((key) => {
    if (previous[key] === undefined) delete process.env[key];
    else process.env[key] = previous[key];
  });
}

test("AI endpoint requires POST and a signed-in user", async () => {
  const method = await invoke({ method: "GET", headers: {} });
  assert.equal(method.statusCode, 405);
  const auth = await invoke({ method: "POST", headers: {}, body: { prompt: "hello" } });
  assert.equal(auth.statusCode, 401);
});

test("AI endpoint supports browser preflight and validates prompts from exported games", async () => {
  const restore = setConfiguredEnv();
  try {
    const preflight = await invoke({ method: "OPTIONS", headers: { origin: "https://example-game.host" } });
    assert.equal(preflight.statusCode, 204);
    assert.equal(preflight.headers["Access-Control-Allow-Origin"], "*");
    assert.match(preflight.headers["Access-Control-Allow-Headers"], /Authorization/);
    const invalid = await invoke({
      method: "POST", headers: { origin: "https://example-game.host", authorization: "Bearer token" },
      body: { prompt: " ".repeat(5001) },
    });
    assert.equal(invalid.statusCode, 400);
  } finally { restore(); }
});

test("AI endpoint fails closed when private server configuration is missing", async () => {
  const previous = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  envKeys.forEach((key) => delete process.env[key]);
  try {
    const result = await invoke({
      method: "POST", headers: { authorization: "Bearer user-token" },
      body: { prompt: "Réponds brièvement." },
    });
    assert.equal(result.statusCode, 503);
    assert.match(result.body.error, /pas encore configuré/i);
  } finally {
    envKeys.forEach((key) => {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    });
  }
});

test("AI endpoint verifies Supabase identity, enforces quotas and calls the server-side gateway", async () => {
  const restore = setConfiguredEnv();
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    calls.push({ address, options });
    if (address.endsWith("/auth/v1/user")) return { ok: true, json: async () => ({ id: "user-123" }) };
    if (address.endsWith("/rest/v1/rpc/motamii_consume_ai_quota")) return { ok: true, json: async () => ({ allowed: true, minute_count: 1, daily_count: 1 }) };
    if (address.includes("/v1/chat/completions")) return {
      ok: true,
      json: async () => ({ choices: [{ message: { content: "Bonjour depuis le service IA." } }] }),
    };
    throw new Error("Unexpected request " + address);
  };
  try {
    const result = await invoke({
      method: "POST",
      headers: { authorization: "Bearer verified-user-token", host: "motamii.vercel.app", origin: "https://motamii.vercel.app" },
      body: { prompt: "Dis bonjour.", systemPrompt: "Reste poli.", temperature: 0.4 },
    });
    assert.equal(result.statusCode, 200);
    assert.equal(result.body.text, "Bonjour depuis le service IA.");
    assert.equal(result.body.model, "test-provider/test-model");
    const gatewayCall = calls.find((call) => call.address.includes("/v1/chat/completions"));
    assert.equal(gatewayCall.options.headers.Authorization, "Bearer server-only-test-key");
    assert.ok(calls.some((call) => call.address.endsWith("/auth/v1/user")));
    const quotaCall = calls.find((call) => call.address.endsWith("/rest/v1/rpc/motamii_consume_ai_quota"));
    assert.equal(quotaCall.options.headers.Authorization, "Bearer verified-user-token");
    assert.equal(quotaCall.options.headers.apikey, "public-test-key");
  } finally {
    globalThis.fetch = originalFetch;
    restore();
  }
});

test("AI endpoint blocks a user who exceeds the per-minute quota", async () => {
  const restore = setConfiguredEnv();
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => {
    const address = String(url);
    calls.push(address);
    if (address.endsWith("/auth/v1/user")) return { ok: true, json: async () => ({ id: "user-123" }) };
    if (address.endsWith("/rest/v1/rpc/motamii_consume_ai_quota")) return { ok: true, json: async () => ({ allowed: false, minute_count: 6, daily_count: 6 }) };
    throw new Error("Unexpected request " + address);
  };
  try {
    const result = await invoke({
      method: "POST", headers: { authorization: "Bearer verified-user-token" },
      body: { prompt: "Encore une question." },
    });
    assert.equal(result.statusCode, 429);
    assert.equal(calls.some((address) => address.includes("/v1/chat/completions")), false);
  } finally {
    globalThis.fetch = originalFetch;
    restore();
  }
});
