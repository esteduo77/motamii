import test from "node:test";
import assert from "node:assert/strict";
import { createLevelProject, parseLevelProject, serializeLevelProject } from "../src/engine/levelSerializer.js";

const sample = {
  worldSize: { width: 2400, height: 1400 },
  scenes: {
    "scene-1": { id: "scene-1", name: "Forêt", background: "#aabbcc", backgroundImage: "data:image/png;base64,Zm9yZXN0" },
    cave: { id: "cave", name: "Grotte", background: "#222222" },
  },
  activeSceneId: "cave",
  sprites: {
    hero: {
      name: "hero", sceneId: "cave", x: 120, y: 240, direction: 45,
      appearance: "data:image/svg+xml,test", radius: 24,
      costumes: ["data:image/svg+xml,costume-1", "🐱"], costumeIndex: 1,
      width: 120, height: 88, visible: false,
      physics: { vx: 10, vy: -20, gravity: 900, bounce: 0.4, grounded: true },
    },
  },
  platforms: {
    floor: { name: "floor", sceneId: "cave", x: 0, y: 400, width: 800, height: 20 },
  },
  controlledSpriteName: "hero",
  parallaxPreset: "sunset",
};

test("serializes and restores the complete level state", () => {
  const json = serializeLevelProject(sample);
  const restored = parseLevelProject(json);
  assert.equal(restored.format, "motamii-level");
  assert.equal(restored.version, 1);
  assert.deepEqual(restored.worldSize, sample.worldSize);
  assert.deepEqual(restored.scenes, sample.scenes);
  assert.deepEqual(restored.sprites, sample.sprites);
  assert.deepEqual(restored.platforms, sample.platforms);
  assert.equal(restored.activeSceneId, "cave");
  assert.equal(restored.controlledSpriteName, "hero");
  assert.equal(restored.parallaxPreset, "sunset");
  assert.deepEqual(restored.camera, { follow: "hero" });
});

test("preserves imported scene background images and rejects invalid ones", () => {
  const base = createLevelProject(sample);
  const restored = parseLevelProject(base);
  assert.equal(restored.scenes["scene-1"].backgroundImage, sample.scenes["scene-1"].backgroundImage);
  assert.throws(() => parseLevelProject({ ...base, scenes: { ...base.scenes, "scene-1": { ...base.scenes["scene-1"], backgroundImage: "javascript:alert(1)" } } }), /Image d’arrière-plan invalide/);
});

test("supports automatic camera following and an empty level", () => {
  const project = createLevelProject({
    worldSize: { width: 640, height: 420 },
    scenes: { "scene-1": { id: "scene-1", name: "Scène 1", background: "#fff" } },
    activeSceneId: "scene-1", sprites: {}, platforms: {},
    controlledSpriteName: "", parallaxPreset: "none",
  });
  assert.equal(project.camera.follow, "automatic");
});

test("rejects unsupported format and version", () => {
  assert.throws(() => parseLevelProject({ format: "other", version: 1 }), /pas un niveau/);
  assert.throws(() => parseLevelProject({ ...createLevelProject(sample), version: 2 }), /Version/);
});

test("rejects invalid scene references and invalid geometry", () => {
  const base = createLevelProject(sample);
  assert.throws(() => parseLevelProject({ ...base, activeSceneId: "missing" }), /scène active/);
  assert.throws(() => parseLevelProject({ ...base, worldSize: { width: 10, height: 420 } }), /largeur du monde/);
  assert.throws(() => parseLevelProject({ ...base, platforms: { floor: { ...base.platforms.floor, width: -1 } } }), /largeur de plateforme/);
  assert.throws(() => parseLevelProject({ ...base, sprites: { hero: { ...base.sprites.hero, sceneId: "missing" } } }), /Scène inconnue/);
});

test("rejects malformed JSON and invalid costumes", () => {
  assert.throws(() => parseLevelProject("{oops"), /JSON illisible/);
  const base = createLevelProject(sample);
  assert.throws(() => parseLevelProject({ ...base, sprites: { hero: { ...base.sprites.hero, costumeIndex: 8 } } }), /Index de costume/);
});

test("preserves image dimensions and visibility and validates their ranges", () => {
  const base = createLevelProject(sample);
  const restored = parseLevelProject(base);
  assert.equal(restored.sprites.hero.width, 120);
  assert.equal(restored.sprites.hero.height, 88);
  assert.equal(restored.sprites.hero.visible, false);
  assert.throws(() => parseLevelProject({ ...base, sprites: { hero: { ...base.sprites.hero, width: 0 } } }), /largeur d’image/);
  assert.throws(() => parseLevelProject({ ...base, sprites: { hero: { ...base.sprites.hero, height: 3000 } } }), /hauteur d’image/);
});
