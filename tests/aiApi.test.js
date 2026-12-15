import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/ai.js";

function makeResponse() {
  const headers = {};
  return {
    statusCode: 200,
    headers,
    body: undefined,
    setHeader(name, value) { headers[name.toLowerCase()] = value; },
    end(value = "") { this.body = value; return value; },
    json() { return JSON.parse(this.body || "{}"); },
  };
}

function request(body = {}, authorization = "Bearer test-user-token", extraHeaders = {}) {
  return { method: "POST", headers: { authorization, ...extraHeaders }, body };
}

function configureEnvironment({ envOidc = true } = {}) {
  const keys = ["SUPABASE_URL", "SUPABASE_ANON_KEY", "AI_GATEWAY_API_KEY", "VERCEL_OIDC_TOKEN", "MOTAMII_AI_MODEL"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  process.env.SUPABASE_URL = "https://motamii.supabase.co";
  process.env.SUPABASE_ANON_KEY = "public-test-key";
  delete process.env.AI_GATEWAY_API_KEY;
  if (envOidc) process.env.VERCEL_OIDC_TOKEN = "test-oidc-token";
  else delete process.env.VERCEL_OIDC_TOKEN;
  process.env.MOTAMII_AI_MODEL = "openai/gpt-4.1-mini";
  return () => keys.forEach((key) => {
    if (previous[key] === undefined) delete process.env[key];
    else process.env[key] = previous[key];
  });
}

async function invoke(body, fetchMock, authorization, { headers = {}, envOidc = true } = {}) {
  const restore = configureEnvironment({ envOidc });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = fetchMock;
  try {
    const res = makeResponse();
    await handler(request(body, authorization, headers), res);
    return res;
  } finally {
    globalThis.fetch = originalFetch;
    restore();
  }
}

test("AI endpoint rejects unsupported methods and unauthenticated requests", async () => {
  const restore = configureEnvironment();
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; throw new Error("unexpected fetch"); };
  try {
    const methodResponse = makeResponse();
    await handler({ method: "GET", headers: {} }, methodResponse);
    assert.equal(methodResponse.statusCode, 405);
    const authResponse = makeResponse();
    await handler(request({ prompt: "Bonjour" }, ""), authResponse);
    assert.equal(authResponse.statusCode, 401);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
    restore();
  }
});

test("AI endpoint validates prompts before making external requests", async () => {
  let calls = 0;
  const res = await invoke({ prompt: " ".repeat(2) }, async () => { calls += 1; });
  assert.equal(res.statusCode, 400);
  assert.equal(calls, 0);
});

test("AI endpoint uses the Vercel Function OIDC request header when no API key is configured", async () => {
  const calls = [];
  const res = await invoke({ prompt: "Explique les scènes.", systemPrompt: "Réponds en français." }, async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).endsWith("/auth/v1/user")) {
      return { ok: true, status: 200, json: async () => ({ id: "user-123" }) };
    }
    if (String(url).endsWith("/rest/v1/rpc/motamii_consume_ai_quota")) {
      return { ok: true, status: 200, json: async () => ({ allowed: true, minute_count: 1, daily_count: 1 }) };
    }
    assert.equal(String(url), "https://ai-gateway.vercel.sh/v1/chat/completions");
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: "Une scène est un arrière-plan indépendant." } }] }) };
  }, undefined, { headers: { "x-vercel-oidc-token": "test-injected-oidc-token" }, envOidc: false });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().text, "Une scène est un arrière-plan indépendant.");
  assert.equal(res.json().model, "openai/gpt-4.1-mini");
  assert.equal(calls.length, 3);
  assert.equal(calls[0].init.headers.Authorization, "Bearer test-user-token");
  assert.equal(calls[2].init.headers.Authorization, "Bearer test-injected-oidc-token");
  assert.equal(JSON.parse(calls[2].init.body).model, "openai/gpt-4.1-mini");
});

test("AI endpoint stops when the persistent user quota is exhausted", async () => {
  let gatewayCalls = 0;
  const res = await invoke({ prompt: "Bonjour" }, async (url) => {
    if (String(url).endsWith("/auth/v1/user")) return { ok: true, status: 200, json: async () => ({ id: "user-123" }) };
    if (String(url).endsWith("/rest/v1/rpc/motamii_consume_ai_quota")) return { ok: true, status: 200, json: async () => ({ allowed: false, minute_count: 6, daily_count: 6 }) };
    gatewayCalls += 1;
    throw new Error("Gateway must not be called");
  });
  assert.equal(res.statusCode, 429);
  assert.equal(gatewayCalls, 0);
});

test("AI endpoint fails closed when Supabase quota verification is unavailable", async () => {
  const res = await invoke({ prompt: "Bonjour" }, async (url) => {
    if (String(url).endsWith("/auth/v1/user")) return { ok: true, status: 200, json: async () => ({ id: "user-123" }) };
    return { ok: false, status: 500, json: async () => ({}) };
  });
  assert.equal(res.statusCode, 503);
  assert.match(res.json().error, /indisponible/);
});

test("AI endpoint does not expose provider errors or credentials", async () => {
  const res = await invoke({ prompt: "Bonjour" }, async (url) => {
    if (String(url).endsWith("/auth/v1/user")) return { ok: true, status: 200, json: async () => ({ id: "user-123" }) };
    if (String(url).endsWith("/rest/v1/rpc/motamii_consume_ai_quota")) return { ok: true, status: 200, json: async () => ({ allowed: true }) };
    return { ok: false, status: 401, json: async () => ({ error: "secret provider detail" }) };
  });
  assert.equal(res.statusCode, 503);
  assert.doesNotMatch(res.body, /secret provider detail|test-oidc-token/);
});

test("AI endpoint handles preflight without contacting external services", async () => {
  const restore = configureEnvironment();
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; };
  try {
    const res = makeResponse();
    await handler({ method: "OPTIONS", headers: {} }, res);
    assert.equal(res.statusCode, 204);
    assert.equal(res.headers["access-control-allow-methods"], "POST, OPTIONS");
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
    restore();
  }
});
