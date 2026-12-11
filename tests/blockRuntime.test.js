import test from "node:test";
import assert from "node:assert/strict";
import { runBlocks } from "../src/engine/blockRuntime.js";

test("runs variables, arithmetic updates and conditions", async () => {
  const result = await runBlocks([
    { type: "set-variable", name: "score", value: 2 },
    { type: "change-variable", name: "score", value: 3 },
    {
      type: "if",
      condition: {
        left: { kind: "variable", name: "score" },
        operator: ">=",
        right: 5,
      },
      then: [{ type: "set-variable", name: "status", value: "validé" }],
      else: [{ type: "set-variable", name: "status", value: "à revoir" }],
    },
  ]);
  assert.equal(result.variables.score, 5);
  assert.equal(result.variables.status, "validé");
});

test("supports nested repeat blocks and lists", async () => {
  const result = await runBlocks([
    { type: "list-create", name: "items" },
    {
      type: "repeat",
      count: 3,
      body: [{ type: "list-add", name: "items", value: "motamii" }],
    },
  ]);
  assert.deepEqual(result.lists.items, ["motamii", "motamii", "motamii"]);
});

test("emits events and collects output", async () => {
  const result = await runBlocks([
    { type: "emit", name: "ready", value: true },
    { type: "log", value: "Démarré" },
  ]);
  assert.deepEqual(result.events, [{ name: "ready", value: true }]);
  assert.deepEqual(result.output, ["Démarré"]);
});

test("enforces execution limits", async () => {
  await assert.rejects(
    runBlocks([{ type: "repeat", count: 5, body: [{ type: "log", value: "x" }] }], {
      limits: { maxLoopIterations: 2 },
    }),
    /Limite de répétitions/,
  );
});

test("does not execute unknown block types", async () => {
  await assert.rejects(runBlocks([{ type: "run-javascript", value: "alert(1)" }]), /non pris en charge/);
});


test("runs conditions nested inside repeat blocks", async () => {
  const result = await runBlocks([
    { type: "set-variable", name: "count", value: 0 },
    {
      type: "repeat",
      count: 4,
      body: [{
        type: "if",
        condition: {
          left: { kind: "variable", name: "count" },
          operator: "<",
          right: 2,
        },
        then: [{ type: "change-variable", name: "count", value: 1 }],
        else: [{ type: "log", value: "limite atteinte" }],
      }],
    },
  ]);
  assert.equal(result.variables.count, 2);
  assert.deepEqual(result.output, ["limite atteinte", "limite atteinte"]);
});

test("rejects a wait longer than the configured maximum", async () => {
  await assert.rejects(
    runBlocks([{ type: "wait", milliseconds: 500 }], {
      limits: { maxWaitMs: 100 },
    }),
    /Durée d'attente trop longue/,
  );
});


test("creates, moves, positions and rotates named sprites", async () => {
  const result = await runBlocks([
    { type: "sprite-create", name: "joueur", x: 10, y: 20, appearance: "🚀" },
    { type: "move-sprite", name: "joueur", distance: 30 },
    { type: "turn-sprite", name: "joueur", degrees: 90 },
    { type: "move-sprite", name: "joueur", distance: 10 },
    { type: "set-sprite-position", name: "joueur", x: 120, y: 75 },
    { type: "set-sprite-direction", name: "joueur", degrees: 450 },
  ]);
  assert.equal(result.sprites.joueur.x, 120);
  assert.equal(result.sprites.joueur.y, 75);
  assert.equal(result.sprites.joueur.direction, 90);
  assert.equal(result.sprites.joueur.appearance, "🚀");
});

test("rejects movement of an unknown sprite and invalid coordinates", async () => {
  await assert.rejects(runBlocks([{ type: "move-sprite", name: "missing", distance: 5 }]), /Objet introuvable/);
  await assert.rejects(runBlocks([{ type: "sprite-create", name: "bad", x: "not-a-number", y: 0 }]), /position.*numérique/);
});

test("clones sprite state between executions", async () => {
  const first = await runBlocks([{ type: "sprite-create", name: "hero", x: 1, y: 2 }]);
  const second = await runBlocks([{ type: "move-sprite", name: "hero", distance: 10 }], { sprites: first.sprites });
  assert.equal(first.sprites.hero.x, 1);
  assert.ok(second.sprites.hero.x > 10);
});
