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
  assert.match(result.files["main.js"], /motamiiVars\["score total"\]/);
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
    { type: "click", value: "submit" },
    { type: "load", value: "ready" },
    { type: "navigate", value: "https://example.com" },
  ]);
  assert.equal(result.valid, true);
  assert.equal(result.warnings.length, 3);
});

test("exports nested conditions and repeat loops as executable JavaScript", () => {
  const result = generateWebProject({
    blocks: [
      { type: "variable", value: "score", initial: "2" },
      {
        type: "condition",
        value: "score > 0",
        then: [{
          type: "repeat",
          value: "3",
          body: [{ type: "text", value: "Gagné" }],
        }],
        else: [{ type: "text", value: "Perdu" }],
      },
    ],
  });
  const js = result.files["main.js"];
  assert.match(js, /if \(motamiiVars\["score"\] > 0\)/);
  assert.match(js, /for \(let motamiiLoop_/);
  assert.match(js, /node\.textContent = "Gagné"/);
  assert.match(js, /node\.textContent = "Perdu"/);
  assert.doesNotMatch(js, /Condition à configurer|Bloc attendre/);
});

test("validates nested blocks and reports unsupported nested extensions", () => {
  const result = validateBlocks([{
    type: "condition",
    value: "score > 0",
    then: [{ type: "multiplayer", value: "room" }],
  }]);
  assert.equal(result.valid, true);
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /ALORS/);
});

test("rejects malformed nested conditions rather than exporting a placeholder", () => {
  const result = validateBlocks([{
    type: "condition",
    value: "score + 1",
    then: [{ type: "text", value: "OK" }],
  }]);
  assert.equal(result.valid, false);
  assert.match(result.errors[0], /condition invalide/);
});

test("exports wait blocks as asynchronous delays without warnings", () => {
  const result = generateWebProject({ blocks: [{ type: "wait", value: "1" }] });
  assert.equal(result.validation.warnings.length, 0);
  assert.match(result.files["main.js"], /setTimeout\(resolve, 1000\)/);
});

test("warns when visual controls are nested where the generator cannot render them", () => {
  const result = validateBlocks([{
    type: "condition",
    value: "score > 0",
    then: [{ type: "button", value: "Continuer" }],
  }]);
  assert.equal(result.valid, true);
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /bloc visuel/);
});
