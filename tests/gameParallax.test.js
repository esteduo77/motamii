import test from "node:test";
import assert from "node:assert/strict";
import { getParallaxLayers, getParallaxOffset } from "../src/engine/gameCamera.js";

test("provides three ordered layers for forest and sunset presets", () => {
  const forest = getParallaxLayers("forest");
  const sunset = getParallaxLayers("sunset");
  assert.equal(forest.length, 3);
  assert.equal(sunset.length, 3);
  assert.ok(forest[0].speed < forest[1].speed);
  assert.ok(forest[1].speed < forest[2].speed);
  assert.ok(sunset[0].speed < sunset[1].speed);
  assert.ok(sunset[1].speed < sunset[2].speed);
  assert.deepEqual(getParallaxLayers("none"), []);
});

test("returns independent preset layer objects", () => {
  const first = getParallaxLayers("forest");
  first[0].color = "#000000";
  assert.notEqual(getParallaxLayers("forest")[0].color, "#000000");
});

test("scales horizontal and vertical camera offsets by layer depth", () => {
  assert.deepEqual(getParallaxOffset({ x: 200, y: 80 }, 0.25), { x: 50, y: 20 });
  assert.deepEqual(getParallaxOffset({ x: 200, y: 80 }, 0), { x: 0, y: 0 });
  assert.deepEqual(getParallaxOffset({ x: 200, y: 80 }, 1), { x: 200, y: 80 });
});

test("validates parallax speed and offsets", () => {
  assert.throws(() => getParallaxOffset({ x: 1, y: 2 }, 1.5), /between 0 and 1/);
  assert.throws(() => getParallaxOffset({ x: Number.NaN, y: 0 }, 0.5), /finite numbers/);
  assert.throws(() => getParallaxLayers("unknown"), /Unknown parallax preset/);
});
