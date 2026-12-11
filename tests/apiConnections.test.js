import test from "node:test";
import assert from "node:assert/strict";
import { validateApiConnection } from "../src/engine/apiConnections.js";

test("validates and normalizes reusable public API connections", () => {
  assert.deepEqual(validateApiConnection({ name: "Catalogue", baseUrl: "https://api.example.test/v1/", headers: '{"Accept":"application/json"}' }), {
    name: "Catalogue", baseUrl: "https://api.example.test/v1", headers: { Accept: "application/json" },
  });
});

test("rejects unsafe URLs, credentials and secret headers", () => {
  for (const baseUrl of ["javascript:alert(1)", "https://user:pass@example.test", "https://example.test?token=x", "https://example.test#frag"]) {
    assert.throws(() => validateApiConnection({ name: "Test", baseUrl }), /Adresse de base/);
  }
  assert.throws(() => validateApiConnection({ name: "Test", baseUrl: "https://example.test", headers: '{"Authorization":"Bearer secret"}' }), /sensible interdit/);
  assert.throws(() => validateApiConnection({ name: "", baseUrl: "https://example.test" }), /Nom de connexion/);
});
