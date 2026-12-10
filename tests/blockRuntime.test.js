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
