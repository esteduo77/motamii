import test from "node:test";
import assert from "node:assert/strict";
import { normalizeEmailMessage, sendEmailViaBackend, validateEmailServiceEndpoint } from "../src/engine/emailService.js";

test("accepts only HTTPS email backend endpoints without embedded credentials or query data", () => {
  assert.equal(validateEmailServiceEndpoint("https://api.example.com/email"), true);
  assert.equal(validateEmailServiceEndpoint("http://api.example.com/email"), false);
  assert.equal(validateEmailServiceEndpoint("https://user:pass@example.com/email"), false);
  assert.equal(validateEmailServiceEndpoint("https://api.example.com/email?key=secret"), false);
  assert.equal(validateEmailServiceEndpoint("not a url"), false);
});

test("normalizes a single plain-text email and rejects malformed or oversized fields", () => {
  assert.deepEqual(normalizeEmailMessage({ to: "person@example.org", subject: "Bonjour", text: "Message de test" }), {
    to: "person@example.org", subject: "Bonjour", text: "Message de test",
  });
  assert.throws(() => normalizeEmailMessage({ to: "bad", subject: "Bonjour", text: "Texte" }), /destinataire/);
  assert.throws(() => normalizeEmailMessage({ to: "person@example.org", subject: "ligne\ninjectée", text: "Texte" }), /Objet/);
  assert.throws(() => normalizeEmailMessage({ to: "person@example.org", subject: "Bonjour", text: "" }), /message doit contenir/);
});

test("sends a constrained message to the backend without exposing provider credentials", async () => {
  let request;
  const result = await sendEmailViaBackend({
    endpoint: "https://api.example.com/email",
    message: { to: "person@example.org", subject: "Test", text: "Bonjour" },
    fetch: async (url, options) => {
      request = { url, options };
      return { ok: true, status: 202, text: async () => JSON.stringify({ messageId: "msg-123" }) };
    },
  });
  assert.deepEqual(result, { accepted: true, messageId: "msg-123", status: 202 });
  assert.equal(request.url, "https://api.example.com/email");
  assert.equal(request.options.method, "POST");
  assert.equal(request.options.credentials, "omit");
  assert.equal(request.options.redirect, "error");
  assert.deepEqual(Object.keys(request.options.headers).sort(), ["Accept", "Content-Type"]);
  assert.deepEqual(JSON.parse(request.options.body), { to: "person@example.org", subject: "Test", text: "Bonjour" });
});

test("reports backend rejection and blocks insecure endpoints before network access", async () => {
  let called = false;
  await assert.rejects(sendEmailViaBackend({
    endpoint: "http://api.example.com/email",
    message: { to: "person@example.org", subject: "Test", text: "Bonjour" },
    fetch: async () => { called = true; },
  }), /URL HTTPS/);
  assert.equal(called, false);
  await assert.rejects(sendEmailViaBackend({
    endpoint: "https://api.example.com/email",
    message: { to: "person@example.org", subject: "Test", text: "Bonjour" },
    fetch: async () => ({ ok: false, status: 429, text: async () => JSON.stringify({ error: "Limite atteinte" }) }),
  }), /Limite atteinte/);
});
