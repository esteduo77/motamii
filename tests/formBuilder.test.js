import test from "node:test";
import assert from "node:assert/strict";
import { parseFormFields, validateFormBlock, renderFormHtml } from "../src/engine/formBuilder.js";

test("parses configurable text, select, checkbox and numeric fields", () => {
  const fields = parseFormFields("name|Nom|text|true|Votre nom\nemail|E-mail|email|true\nage|Âge|number|false\nrole|Rôle|select|true||Élève;Professeur\nterms|Conditions|checkbox|true");
  assert.equal(fields.length, 5);
  assert.equal(fields[0].required, true);
  assert.deepEqual(fields[3].options, ["Élève", "Professeur"]);
});

test("rejects unsafe or invalid form field definitions", () => {
  assert.throws(() => parseFormFields("bad name|Nom|text"), /Nom de champ invalide/);
  assert.throws(() => parseFormFields("choice|Choix|select"), /au moins une option/);
  assert.throws(() => parseFormFields("field|Champ|password"), /type invalide/);
  assert.throws(() => parseFormFields(Array.from({ length: 31 }, (_, i) => "f" + i + "|Champ|text").join("\n")), /30 champs/);
});

test("renders escaped, accessible form markup with validated attributes", () => {
  const html = renderFormHtml({ title: "<Contact>", fields: "email|E-mail|email|true|toi@example.com\nmessage|Message|textarea|false", submitLabel: "Envoyer" }, "contact-form");
  assert.match(html, /&lt;Contact&gt;/);
  assert.match(html, /type="email"/);
  assert.match(html, /required/);
  assert.match(html, /aria-live="polite"/);
  assert.doesNotMatch(html, /<script/i);
});

test("requires a title and keeps select options escaped", () => {
  assert.throws(() => validateFormBlock({ fields: "choice|Choix|select|false||A;B" }), /titre/);
  const html = renderFormHtml({ title: "Choix", fields: "choice|Choix|select|false||<script>;B" });
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<option value="<script>/);
});
