import test from "node:test";
import assert from "node:assert/strict";
import {
  generateWebProject,
  parseProject,
  serializeProject,
  validateBlocks,
} from "../src/engine/blockEngine.js";

test("validates the blocks currently supported by the web generator", () => {
  const result = validateBlocks([
    { type: "heading", value: "Bonjour" },
    { type: "button", value: "Continuer", action: "OK" },
  ]);
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test("rejects unsafe or invalid image URLs", () => {
  const result = validateBlocks([{ type: "image", value: "javascript:alert(1)" }]);
  assert.equal(result.valid, false);
  assert.match(result.errors[0], /HTTP\(S\)/);
});

test("generates separate HTML, CSS and JavaScript files", () => {
  const result = generateWebProject({
    name: "Démo Motamii",
    blocks: [
      { type: "heading", value: "<script>alert(1)</script>" },
      { type: "button", value: "Clique", action: "Bonjour" },
      { type: "variable", value: "score total", initial: "12" },
    ],
  });
  assert.match(result.files["index.html"], /&lt;script&gt;/);
  assert.match(result.files["index.html"], /styles\.css/);
  assert.match(result.files["main.js"], /addEventListener/);
  assert.match(result.files["main.js"], /score_total/);
  assert.match(result.files["styles.css"], /motamii-button/);
});

test("reports unsupported cloud and multiplayer blocks instead of pretending they work", () => {
  const result = validateBlocks([{ type: "multiplayer", value: "room-1" }]);
  assert.equal(result.valid, true);
  assert.equal(result.warnings.length, 1);
});

test("serializes and restores a Motamii project", () => {
  const project = { name: "Essai", type: "site", blocks: [{ id: 1, type: "text", value: "Salut" }] };
  assert.deepEqual(parseProject(serializeProject(project)), {
    format: "motamii-project",
    version: 1,
    ...project,
  });
});

test("warns when web blocks export placeholders instead of executable behavior", () => {
  const result = validateBlocks([
    { type: "condition", value: "score > 0", then: [{ type: "text", value: "OK" }] },
    { type: "wait", value: "1" },
    { type: "click", value: "submit" },
    { type: "load", value: "ready" },
    { type: "navigate", value: "https://example.com" },
  ]);
  assert.equal(result.valid, true);
  assert.equal(result.warnings.length, 5);
});
