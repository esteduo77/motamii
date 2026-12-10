import test from "node:test";
import assert from "node:assert/strict";
import { convertEditorBlocks, parseEditorCondition, runEditorProject } from "../src/engine/editorRuntime.js";

test("converts nested editor conditions and loops into runtime instructions", async () => {
  const result = await runEditorProject([
    { type: "variable", value: "score total", initial: "2" },
    {
      type: "condition",
      value: '"score total" > 0',
      then: [{
        type: "repeat",
        value: "3",
        body: [{ type: "text", value: "Gagné" }],
      }],
      else: [{ type: "text", value: "Perdu" }],
    },
  ]);
  assert.equal(result.variables["score total"], 2);
  assert.deepEqual(result.output, ["Gagné", "Gagné", "Gagné"]);
  assert.equal(result.warnings.length, 0);
});

test("parses numeric, boolean, string and variable operands", () => {
  assert.deepEqual(parseEditorCondition('score >= 10'), {
    left: { kind: "variable", name: "score" }, operator: ">=", right: 10,
  });
  assert.deepEqual(parseEditorCondition('ready == true'), {
    left: { kind: "variable", name: "ready" }, operator: "==", right: true,
  });
  assert.deepEqual(parseEditorCondition('status == "ok"'), {
    left: { kind: "variable", name: "status" }, operator: "==", right: "ok",
  });
  assert.deepEqual(parseEditorCondition('score == bonus'), {
    left: { kind: "variable", name: "score" },
    operator: "==",
    right: { kind: "variable", name: "bonus" },
  });
});

test("reports editor blocks that are not executable instead of silently ignoring them", () => {
  const result = convertEditorBlocks([
    { type: "multiplayer", label: "Multijoueur" },
    { type: "condition", value: "score > 0", then: [{ type: "api", label: "API" }] },
  ]);
  assert.equal(result.blocks.length, 1);
  assert.equal(result.warnings.length, 2);
  assert.match(result.warnings[1], /ALORS/);
});

test("rejects malformed conditions and invalid repeat counts", () => {
  assert.throws(() => convertEditorBlocks([{ type: "condition", value: "score +" }]), /Condition invalide/);
  assert.throws(() => convertEditorBlocks([{ type: "repeat", value: "-1" }]), /nombre de répétitions invalide/);
});

test("converts wait blocks to milliseconds and enforces runtime limits", async () => {
  const converted = convertEditorBlocks([{ type: "wait", value: "0.01" }]);
  assert.deepEqual(converted.blocks, [{ type: "wait", milliseconds: 10 }]);
  await assert.rejects(runEditorProject([{ type: "wait", value: "31" }]), /Durée d'attente trop longue/);
});
