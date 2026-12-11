import test from "node:test";
import assert from "node:assert/strict";
import { validateAuthConfig, getAuthProviderCatalog } from "../src/engine/authConfig.js";

test("validates supported HTTPS authentication providers with public keys", () => {
  const config = validateAuthConfig({ provider: "supabase", endpoint: "https://project.supabase.co/", publicKey: "sb_publishable_example" });
  assert.deepEqual(config, { provider: "supabase", endpoint: "https://project.supabase.co", publicKey: "sb_publishable_example" });
  assert.equal(getAuthProviderCatalog().length, 4);
});

test("rejects insecure endpoints and embedded credentials or secrets", () => {
  assert.throws(() => validateAuthConfig({ provider: "supabase", endpoint: "http://project.example", publicKey: "public" }), /HTTPS/);
  assert.throws(() => validateAuthConfig({ provider: "supabase", endpoint: "https://user:pass@project.example", publicKey: "public" }), /HTTPS/);
  assert.throws(() => validateAuthConfig({ provider: "supabase", endpoint: "https://project.example", publicKey: "service_role_secret" }), /clé secrète/);
  assert.throws(() => validateAuthConfig({ provider: "unknown", endpoint: "https://project.example", publicKey: "public" }), /non pris en charge/);
});
