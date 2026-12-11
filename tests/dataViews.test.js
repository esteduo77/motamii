import test from "node:test";
import assert from "node:assert/strict";
import { parseDataFields, renderDataViewHtml, validateDataViewBlock } from "../src/engine/dataViews.js";

test("parses labelled data fields with nested JSON paths", () => {
  assert.deepEqual(parseDataFields("user.name=Nom\nprofile.email=E-mail"), [
    { path: "user.name", label: "Nom" },
    { path: "profile.email", label: "E-mail" },
  ]);
});

test("validates data source names, field counts and dangerous paths", () => {
  assert.throws(() => validateDataViewBlock({ type: "data-table", sourceList: "bad name", fields: "name=Nom" }), /Nom de liste invalide/);
  assert.throws(() => parseDataFields("__proto__.polluted=Oops"), /Chemin de champ invalide/);
  assert.throws(() => parseDataFields(""), /entre 1 et 12 champs/);
});

test("renders escaped table headers and cell values", () => {
  const html = renderDataViewHtml({
    type: "data-table", sourceList: "users", title: "Utilisateurs",
    fields: "name=Nom,email=E-mail",
  }, [{ name: "<script>alert(1)</script>", email: "a@example.test" }]);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /<th scope="col">Nom<\/th>/);
  assert.match(html, /a@example.test/);
});

test("renders cards and ignores unsafe image URLs", () => {
  const html = renderDataViewHtml({
    type: "data-cards", sourceList: "users", fields: "name=Nom,email=E-mail",
    titleField: "name", descriptionField: "email", imageField: "avatar",
  }, [{ name: "Ada", email: "ada@example.test", avatar: "javascript:alert(1)" }]);
  assert.match(html, /Ada/);
  assert.match(html, /ada@example.test/);
  assert.doesNotMatch(html, /javascript:/);
  assert.doesNotMatch(html, /<img/);
});

test("shows a configurable empty state and caps rendered rows", () => {
  const empty = renderDataViewHtml({ type: "data-table", sourceList: "rows", fields: "id=ID", emptyMessage: "Pas de résultat" }, []);
  assert.match(empty, /Pas de résultat/);
  const items = Array.from({ length: 1002 }, (_, id) => ({ id }));
  const html = renderDataViewHtml({ type: "data-table", sourceList: "rows", fields: "id=ID" }, items);
  assert.equal((html.match(/<tr>/g) || []).length, 1000);
});
