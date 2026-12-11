import test from "node:test";
import assert from "node:assert/strict";
import { getCameraOffset } from "../src/engine/gameCamera.js";

test("centers the camera on a target in the middle of a large world", () => {
  assert.deepEqual(getCameraOffset({
    targetX: 1000, targetY: 600, viewportWidth: 800, viewportHeight: 400,
    worldWidth: 2000, worldHeight: 1200,
  }), { x: 600, y: 400 });
});

test("clamps camera at all world edges", () => {
  assert.deepEqual(getCameraOffset({
    targetX: 20, targetY: 10, viewportWidth: 800, viewportHeight: 420,
    worldWidth: 2000, worldHeight: 1200,
  }), { x: 0, y: 0 });
  assert.deepEqual(getCameraOffset({
    targetX: 1980, targetY: 1190, viewportWidth: 800, viewportHeight: 420,
    worldWidth: 2000, worldHeight: 1200,
  }), { x: 1200, y: 780 });
});

test("keeps a smaller world aligned to its top-left corner", () => {
  assert.deepEqual(getCameraOffset({
    targetX: 350, targetY: 200, viewportWidth: 800, viewportHeight: 420,
    worldWidth: 640, worldHeight: 420,
  }), { x: 0, y: 0 });
});

test("rejects non-finite camera values", () => {
  assert.throws(() => getCameraOffset({ targetX: Number.NaN }), /finite numbers/);
});
