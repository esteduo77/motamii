import test from "node:test";
import assert from "node:assert/strict";
import { getHorizontalSpeed, isJumpKey } from "../src/engine/gameControls.js";

test("maps arrow keys and A/D to horizontal movement", () => {
  assert.equal(getHorizontalSpeed(new Set(["arrowleft"])), -220);
  assert.equal(getHorizontalSpeed(new Set(["d"])), 220);
  assert.equal(getHorizontalSpeed(new Set(["a"]), 300), -300);
});

test("stops when no direction or opposing directions are held", () => {
  assert.equal(getHorizontalSpeed(new Set()), 0);
  assert.equal(getHorizontalSpeed(new Set(["a", "arrowright"])), 0);
});

test("recognizes Space as the jump key", () => {
  assert.equal(isJumpKey(" ", "Space"), true);
  assert.equal(isJumpKey("Space"), true);
  assert.equal(isJumpKey("ArrowUp"), false);
});
