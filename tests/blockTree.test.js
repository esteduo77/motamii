import test from "node:test";
import assert from "node:assert/strict";
import { findBlock, moveBlock, moveBlockToChain, moveBlockWithinChain, moveBlockRelativeToChain, insertBlockRelativeToChain, insertBlockIntoSlot, getBlockConnectionProfile, canConnectBlocks, validateChainConnections, moveConnectedStackRelativeToChain, moveConnectedStackToTarget, insertBlockRelativeToTarget } from "../src/engine/blockTree.js";

const tree = () => [
  { id: "if", type: "condition", then: [{ id: "a", type: "text" }], else: [] },
  { id: "repeat", type: "repeat", body: [{ id: "b", type: "text" }] },
  { id: "c", type: "text" },
];

test("moves a root block into a condition branch", () => {
  const result = moveBlock(tree(), "c", { parentId: "if", slot: "then" });
  assert.deepEqual(result[0].then.map((block) => block.id), ["a", "c"]);
  assert.equal(result.some((block) => block.id === "c"), false);
});

test("moves a nested block between condition branches", () => {
  const result = moveBlock(tree(), "a", { parentId: "if", slot: "else" });
  assert.deepEqual(result[0].then, []);
  assert.deepEqual(result[0].else.map((block) => block.id), ["a"]);
});

test("reorders blocks in the same stack", () => {
  const result = moveBlock(tree(), "c", { index: 0 });
  assert.deepEqual(result.map((block) => block.id), ["c", "if", "repeat"]);
});

test("reorders blocks within a nested stack", () => {
  const original = [{ id: "if", type: "condition", then: [
    { id: "a", type: "text" }, { id: "b", type: "text" },
  ], else: [] }];
  const result = moveBlock(original, "b", { parentId: "if", slot: "then", index: 0 });
  assert.deepEqual(result[0].then.map((block) => block.id), ["b", "a"]);
});

test("rejects moving a parent into its own descendant", () => {
  const original = [{ id: "outer", type: "repeat", body: [
    { id: "inner", type: "condition", then: [], else: [] },
  ] }];
  const result = moveBlock(original, "outer", { parentId: "inner", slot: "then" });
  assert.equal(result, original);
  assert.deepEqual(result, original);
});

test("finds blocks at arbitrary nesting depth", () => {
  const nested = [{ id: "outer", type: "repeat", body: [
    { id: "inner", type: "condition", then: [{ id: "deep", type: "text" }], else: [] },
  ] }];
  assert.equal(findBlock(nested, "deep").id, "deep");
});


test("supports nested event handler bodies", () => {
  const original = [{ id: "event", type: "event-click", body: [] }, { id: "message", type: "text" }];
  const result = moveBlock(original, "message", { parentId: "event", slot: "body" });
  assert.deepEqual(result[0].body.map((block) => block.id), ["message"]);
});


test("supports pointer trigger body slots", () => {
  const original = [{ id: "pointer", type: "event-pointer-down", body: [] }, { id: "move", type: "text" }];
  const result = moveBlock(original, "move", { parentId: "pointer", slot: "body" });
  assert.deepEqual(result[0].body.map((block) => block.id), ["move"]);
});


test("supports nested collision branches as child stacks", () => {
  const tree = [{ id: 1, type: "if-sprite-touching", then: [], else: [] }, { id: 2, type: "text" }];
  const moved = moveBlock(tree, 2, { parentId: 1, slot: "then" });
  assert.deepEqual(moved[0].then.map((block) => block.id), [2]);
  assert.equal(moved[1], undefined);
});

test("supports authenticated and unauthenticated branch slots", () => {
  const original = [{ id: "guard", type: "auth-require-user", then: [], else: [] }, { id: "private", type: "text" }];
  const result = moveBlock(original, "private", { parentId: "guard", slot: "then" });
  assert.deepEqual(result[0].then.map((block) => block.id), ["private"]);
  assert.equal(result[1], undefined);
});


test("moves root blocks into another script column without losing the column identity", () => {
  const original = [{ id: "a", type: "text", chainId: "main" }, { id: "b", type: "text", chainId: "other" }];
  const result = moveBlockToChain(original, "a", { index: 2, chainId: "other" });
  assert.deepEqual(result.map((block) => [block.id, block.chainId]), [["b", "other"], ["a", "other"]]);
});

test("assigns a column when a nested block is moved back to the root", () => {
  const original = [{ id: "event", type: "event-click", chainId: "main", body: [{ id: "child", type: "text" }] }];
  const result = moveBlockToChain(original, "child", { index: 1, chainId: "chain-two" });
  assert.equal(result.find((block) => block.id === "child").chainId, "chain-two");
  assert.deepEqual(result[0].body, []);
});

test("does not overwrite column metadata when moving a block into a nested slot", () => {
  const original = [{ id: "event", type: "event-click", chainId: "main", body: [] }, { id: "child", type: "text", chainId: "other" }];
  const result = moveBlockToChain(original, "child", { parentId: "event", slot: "body", chainId: "main" });
  assert.equal(result[0].body[0].chainId, "other");
});


test("reorders blocks inside their own column without crossing into another column", () => {
  const original = [
    { id: "a1", type: "text", chainId: "a" },
    { id: "b1", type: "text", chainId: "b" },
    { id: "a2", type: "text", chainId: "a" },
    { id: "b2", type: "text", chainId: "b" },
  ];
  const result = moveBlockWithinChain(original, "a1", 1);
  assert.deepEqual(result.map((block) => block.id), ["b1", "a2", "a1", "b2"]);
  assert.deepEqual(result.filter((block) => block.chainId === "a").map((block) => block.id), ["a2", "a1"]);
});


test("moves a block immediately after the chosen block in its destination column", () => {
  const original = [
    { id: "first", type: "text", chainId: "a" },
    { id: "other", type: "text", chainId: "b" },
    { id: "target", type: "text", chainId: "a" },
    { id: "last", type: "text", chainId: "a" },
  ];
  const result = moveBlockRelativeToChain(original, "last", "first", "after", "a");
  assert.deepEqual(result.filter((block) => block.chainId === "a").map((block) => block.id), ["first", "last", "target"]);
  assert.equal(result.find((block) => block.id === "last").chainId, "a");
});

test("moves a nested block to the root immediately before the target", () => {
  const original = [
    { id: "event", type: "event-click", chainId: "a", body: [{ id: "nested", type: "text" }] },
    { id: "target", type: "text", chainId: "b" },
  ];
  const result = moveBlockRelativeToChain(original, "nested", "target", "before", "b");
  assert.deepEqual(result.map((block) => block.id), ["event", "nested", "target"]);
  assert.deepEqual(result[0].body, []);
  assert.equal(result[1].chainId, "b");
});

test("inserts a newly created block before or after a target without changing other columns", () => {
  const original = [
    { id: "target", type: "text", chainId: "a" },
    { id: "other", type: "text", chainId: "b" },
  ];
  const result = insertBlockRelativeToChain(original, { id: "new", type: "text" }, "target", "after", "a");
  assert.deepEqual(result.map((block) => block.id), ["target", "new", "other"]);
  assert.equal(result[1].chainId, "a");
});


test("describes hats, commands, reporters and caps with typed connectors", () => {
  assert.deepEqual(getBlockConnectionProfile("event-click"), { kind: "hat", previous: false, next: true });
  assert.deepEqual(getBlockConnectionProfile("text"), { kind: "command", previous: true, next: true });
  assert.deepEqual(getBlockConnectionProfile("variable"), { kind: "reporter", previous: false, next: false });
  assert.deepEqual(getBlockConnectionProfile("stop-script"), { kind: "cap", previous: true, next: false });
});

test("allows a hat to start a command stack but rejects a hat below another block", () => {
  assert.equal(canConnectBlocks({ type: "event-click" }, { type: "text" }), true);
  assert.equal(canConnectBlocks({ type: "text" }, { type: "event-click" }), false);
  assert.equal(canConnectBlocks({ type: "text" }, { type: "variable" }), false);
});

test("validates all neighboring connectors in a script column", () => {
  assert.deepEqual(validateChainConnections([
    { id: "event", type: "event-click" },
    { id: "say", type: "text" },
    { id: "stop", type: "stop-script" },
  ]), { valid: true, errors: [] });
  assert.equal(validateChainConnections([
    { id: "say", type: "text" },
    { id: "event", type: "event-click" },
  ]).valid, false);
});

test("refuses to insert a reporter or a second hat into a command stack", () => {
  const original = [
    { id: "event", type: "event-click", chainId: "main" },
    { id: "say", type: "text", chainId: "main" },
  ];
  assert.equal(insertBlockRelativeToChain(original, { id: "reporter", type: "variable" }, "say", "before"), original);
  assert.equal(insertBlockRelativeToChain(original, { id: "event2", type: "event-key-down" }, "say", "after"), original);
});


test("adds command blocks to supported condition and repeat sockets", () => {
  const original = [
    { id: "condition", type: "condition", then: [], else: [] },
    { id: "repeat", type: "repeat", body: [] },
  ];
  const withThen = insertBlockIntoSlot(original, "condition", "then", { id: "a", type: "text" });
  const withRepeat = insertBlockIntoSlot(withThen, "repeat", "body", { id: "b", type: "text" });
  assert.deepEqual(withRepeat[0].then.map((block) => block.id), ["a"]);
  assert.deepEqual(withRepeat[1].body.map((block) => block.id), ["b"]);
});

test("rejects unsupported sockets and incompatible blocks inside nested slots", () => {
  const original = [{ id: "condition", type: "condition", then: [], else: [] }];
  assert.equal(insertBlockIntoSlot(original, "condition", "body", { id: "x", type: "text" }), original);
  assert.equal(insertBlockIntoSlot(original, "condition", "then", { id: "report", type: "variable" }), original);
  const started = insertBlockIntoSlot(original, "condition", "then", { id: "a", type: "text" });
  assert.equal(moveBlock(started, "a", { parentId: "condition", slot: "else" })[0].else[0].id, "a");
});

test("rejects a second event hat inside a nested command stack", () => {
  const original = [{ id: "repeat", type: "repeat", body: [{ id: "say", type: "text" }] }];
  assert.equal(insertBlockIntoSlot(original, "repeat", "body", { id: "event", type: "event-click" }), original);
});


test("dragging a connected block moves the entire remaining stack", () => {
  const original = [
    { id: "hat", type: "event-click", chainId: "a" },
    { id: "one", type: "text", chainId: "a" },
    { id: "two", type: "text", chainId: "a" },
    { id: "other", type: "text", chainId: "b" },
    { id: "target", type: "text", chainId: "b" },
  ];
  const result = moveConnectedStackRelativeToChain(original, "one", "target", "after", "b");
  assert.deepEqual(result.map((block) => block.id), ["hat", "other", "target", "one", "two"]);
  assert.deepEqual(result.filter((block) => block.chainId === "b").map((block) => block.id), ["other", "target", "one", "two"]);
});

test("dragging a stack cannot drop it onto one of its own blocks", () => {
  const original = [
    { id: "hat", type: "event-click", chainId: "a" },
    { id: "one", type: "text", chainId: "a" },
    { id: "two", type: "text", chainId: "a" },
  ];
  assert.equal(moveConnectedStackRelativeToChain(original, "one", "two", "after", "a"), original);
});

test("dragging a lower block moves only its own tail", () => {
  const original = [
    { id: "hat", type: "event-click", chainId: "a" },
    { id: "one", type: "text", chainId: "a" },
    { id: "two", type: "text", chainId: "a" },
    { id: "three", type: "text", chainId: "a" },
  ];
  const result = moveConnectedStackRelativeToChain(original, "two", "one", "before", "a");
  assert.deepEqual(result.map((block) => block.id), ["hat", "two", "three", "one"]);
});


test("rejects incompatible root-stack moves instead of visually connecting invalid blocks", () => {
  const original = [
    { id: "event", type: "event-click", chainId: "main" },
    { id: "command", type: "text", chainId: "main" },
    { id: "other", type: "variable", chainId: "other" },
  ];
  assert.equal(moveBlockToChain(original, "other", { index: 1, chainId: "main" }), original);
  const withCap = [
    { id: "command", type: "text", chainId: "main" },
    { id: "cap", type: "stop-script", chainId: "main" },
    { id: "next", type: "text", chainId: "other" },
  ];
  assert.equal(moveBlockToChain(withCap, "next", { index: 2, chainId: "main" }), withCap);
});

test("supports scene-entry and sprite-entry event bodies as nested command stacks", () => {
  const original = [
    { id: "scene-event", type: "event-scene-enter", body: [] },
    { id: "sprite-event", type: "event-sprite-enter", body: [] },
    { id: "command", type: "text" },
  ];
  const inScene = moveBlock(original, "command", { parentId: "scene-event", slot: "body" });
  assert.equal(inScene[0].body[0].id, "command");
  const inSprite = moveBlock(inScene, "command", { parentId: "sprite-event", slot: "body" });
  assert.equal(inSprite[1].body[0].id, "command");
  assert.deepEqual(inSprite[0].body, []);
});


test("rejects direct root moves that break command connector order", () => {
  const original = [
    { id: "command", type: "text", chainId: "main" },
    { id: "hat", type: "event-click", chainId: "main" },
  ];
  assert.equal(moveBlock(original, "hat", { index: 1 }), original);
  const withCap = [
    { id: "command", type: "text", chainId: "main" },
    { id: "cap", type: "stop-script", chainId: "main" },
    { id: "tail", type: "text", chainId: "main" },
  ];
  assert.equal(moveBlock(withCap, "tail", { index: 2 }), withCap);
});


test("moving a root block into a nested socket carries its connected tail", () => {
  const original = [
    { id: "if", type: "condition", then: [], else: [] },
    { id: "a", type: "text", chainId: "source" },
    { id: "b", type: "text", chainId: "source" },
    { id: "other", type: "text", chainId: "elsewhere" },
  ];
  const result = moveConnectedStackToTarget(original, "a", { parentId: "if", slot: "then" });
  assert.deepEqual(result[0].then.map((block) => block.id), ["a", "b"]);
  assert.equal(result.some((block) => block.id === "a" || block.id === "b"), false);
  assert.equal(result.find((block) => block.id === "other").id, "other");
});

test("moving a nested block to a root column carries the remaining nested stack", () => {
  const original = [
    { id: "if", type: "condition", then: [
      { id: "a", type: "text" }, { id: "b", type: "text" },
    ], else: [] },
    { id: "target", type: "text", chainId: "main" },
  ];
  const result = moveConnectedStackToTarget(original, "a", {
    blockId: "target", position: "after", chainId: "main",
  });
  assert.deepEqual(result.map((block) => block.id), ["if", "target", "a", "b"]);
  assert.deepEqual(result[0].then, []);
  assert.deepEqual(result.slice(1).map((block) => block.chainId), ["main", "main", "main"]);
});

test("moving a nested block between sockets carries its complete tail", () => {
  const original = [
    { id: "source", type: "repeat", body: [
      { id: "a", type: "text" }, { id: "b", type: "text" },
    ] },
    { id: "destination", type: "condition", then: [
      { id: "existing", type: "text" },
    ], else: [] },
  ];
  const result = moveConnectedStackToTarget(original, "a", {
    parentId: "destination", slot: "then", index: 0,
  });
  assert.deepEqual(result[1].then.map((block) => block.id), ["a", "b", "existing"]);
  assert.deepEqual(result[0].body, []);
});

test("validates only the destination root column when columns are interleaved", () => {
  const original = [
    { id: "event", type: "event-click", chainId: "destination" },
    { id: "source", type: "text", chainId: "source" },
    { id: "next", type: "text", chainId: "destination" },
  ];
  const result = moveConnectedStackToTarget(original, "source", {
    blockId: "event", position: "after", chainId: "destination",
  });
  assert.notEqual(result, original);
  assert.deepEqual(result.filter((block) => block.chainId === "destination").map((block) => block.id), ["event", "source", "next"]);
});

test("prevents moving a connected stack into one of its own descendants", () => {
  const original = [{ id: "outer", type: "repeat", body: [
    { id: "inner", type: "repeat", body: [] },
  ] }];
  assert.equal(moveConnectedStackToTarget(original, "outer", {
    parentId: "inner", slot: "body",
  }), original);
});


test("inserts a new block at the exact position inside a nested stack", () => {
  const original = [{ id: "repeat", type: "repeat", body: [
    { id: "first", type: "text" }, { id: "last", type: "text" },
  ] }];
  const result = insertBlockRelativeToTarget(original, { id: "new", type: "text" }, "last", "before");
  assert.deepEqual(result[0].body.map((block) => block.id), ["first", "new", "last"]);
});

test("rejects a new nested block when it would follow a terminal block", () => {
  const original = [{ id: "repeat", type: "repeat", body: [
    { id: "stop", type: "stop-script" },
  ] }];
  assert.equal(insertBlockRelativeToTarget(original, { id: "new", type: "text" }, "stop", "after"), original);
});

test("inserts a root block in the requested column without validating neighboring columns", () => {
  const original = [
    { id: "event", type: "event-click", chainId: "a" },
    { id: "other-event", type: "event-key-down", chainId: "b" },
    { id: "command", type: "text", chainId: "a" },
  ];
  const result = insertBlockRelativeToTarget(original, { id: "new", type: "text" }, "event", "after", "a");
  assert.deepEqual(result.filter((block) => block.chainId === "a").map((block) => block.id), ["event", "new", "command"]);
  assert.equal(result.find((block) => block.id === "other-event").chainId, "b");
});
