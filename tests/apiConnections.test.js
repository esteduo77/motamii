import test from "node:test";
import assert from "node:assert/strict";
import { validateApiConnection, testPublicApiRequest } from "../src/engine/apiConnections.js";

test("validates and normalizes reusable public API connections", () => {
  assert.deepEqual(validateApiConnection({ name: "Catalogue", baseUrl: "https://api.example.test/v1/", headers: '{"Accept":"application/json"}' }), {
    name: "Catalogue", baseUrl: "https://api.example.test/v1", headers: { Accept: "application/json" },
  });
});

test("rejects unsafe URLs, credentials and secret headers", () => {
  for (const baseUrl of ["javascript:alert(1)", "https://user:pass@example.test", "https://example.test?token=x", "https://example.test#frag"]) {
    assert.throws(() => validateApiConnection({ name: "Test", baseUrl }));
  }
  assert.throws(() => validateApiConnection({ name: "Test", baseUrl: "https://example.test", headers: '{"Authorization":"Bearer secret"}' }), /sensible interdit/);
  assert.throws(() => validateApiConnection({ name: "", baseUrl: "https://example.test" }), /Nom de connexion/);
});

test("tests a public JSON API and reports status, duration and parsed body", async () => {
  const result = await testPublicApiRequest({ url: "https://api.example.test/items?limit=2", method: "GET", headers: '{"Accept":"application/json"}' }, {
    fetch: async (url, init) => {
      assert.equal(url, "https://api.example.test/items?limit=2");
      assert.equal(init.method, "GET");
      return { ok: true, status: 200, statusText: "OK", headers: { get: () => "application/json" }, text: async () => '{"items":[1,2]}' };
    },
  });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { items: [1, 2] });
  assert.equal(result.ok, true);
  assert.equal(result.truncated, false);
  assert.equal(result.contentType, "application/json");
});

test("validates request methods, URL, sensitive headers and body size", async () => {
  await assert.rejects(testPublicApiRequest({ url: "file:///etc/passwd" }), /HTTP/);
  await assert.rejects(testPublicApiRequest({ url: "https://example.test", headers: '{"Authorization":"Bearer secret"}' }), /sensible interdit/);
  await assert.rejects(testPublicApiRequest({ url: "https://example.test", method: "TRACE" }), /Méthode/);
  await assert.rejects(testPublicApiRequest({ url: "https://example.test", method: "GET", body: "not-empty" }), /Corps/);
  await assert.rejects(testPublicApiRequest({ url: "https://example.test", method: "POST", body: "x".repeat(50001) }), /50 Ko/);
});

test("truncates oversized response previews", async () => {
  const result = await testPublicApiRequest({ url: "https://api.example.test/data" }, {
    fetch: async () => ({ ok: true, status: 200, headers: { get: () => "text/plain" }, text: async () => "x".repeat(25000) }),
  });
  assert.equal(result.truncated, true);
  assert.equal(result.body.length, 20000);
});
