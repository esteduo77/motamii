import test from "node:test";
import assert from "node:assert/strict";
import { createSpriteScriptManager } from "../src/engine/spriteScriptManager.js";

test("controls one sprite script without changing another sprite", async () => {
  const changes = [];
  const manager = createSpriteScriptManager({
    run: async (_name, _script, { signal, playback }) => {
      await playback.sleep(10000, signal);
    },
    onChange: (event) => changes.push(event),
  });

  const heroRun = manager.start("hero", []);
  const enemyRun = manager.start("enemy", []);
  assert.equal(manager.getStatus("hero"), "running");
  assert.equal(manager.getStatus("enemy"), "running");

  assert.equal(manager.pause("hero"), true);
  assert.equal(manager.getStatus("hero"), "paused");
  assert.equal(manager.getStatus("enemy"), "running");

  assert.equal(manager.stop("enemy"), true);
  assert.equal(manager.getStatus("enemy"), "stopped");
  assert.equal(manager.getStatus("hero"), "paused");

  assert.equal(manager.resume("hero"), true);
  assert.equal(manager.getStatus("hero"), "running");
  assert.equal(manager.stop("hero"), true);
  await Promise.all([heroRun, enemyRun]);
  assert.equal(manager.getStatus("hero"), "stopped");
  assert.ok(changes.some((event) => event.spriteName === "hero" && event.status === "paused"));
  assert.ok(changes.some((event) => event.spriteName === "enemy" && event.status === "stopped"));
});

test("does not start a duplicate script while a sprite script is running", async () => {
  let starts = 0;
  const manager = createSpriteScriptManager({
    run: async (_name, _script, { signal, playback }) => {
      starts += 1;
      await playback.sleep(10000, signal);
    },
  });
  const first = manager.start("hero", [{ type: "first" }]);
  const duplicate = manager.start("hero", [{ type: "second" }]);
  assert.equal(first, duplicate);
  await Promise.resolve();
  assert.equal(starts, 1);
  manager.stop("hero");
  await first;
});

test("marks a completed sprite script as finished and supports restart", async () => {
  let starts = 0;
  const manager = createSpriteScriptManager({
    run: async () => { starts += 1; return "ok"; },
  });
  assert.equal(await manager.start("hero", []), "ok");
  assert.equal(manager.getStatus("hero"), "finished");
  assert.equal(await manager.start("hero", []), "ok");
  assert.equal(starts, 2);
});

test("validates sprite names and requires a runner", () => {
  assert.throws(() => createSpriteScriptManager(), /fonction d’exécution est requise/);
  const manager = createSpriteScriptManager({ run: async () => {} });
  assert.throws(() => manager.start("", []), /Nom de sprite invalide/);
});


test("pauses and resumes every active sprite script without changing finished scripts", async () => {
  const manager = createSpriteScriptManager({
    run: async (_name, _script, { signal, playback }) => playback.sleep(10000, signal),
  });
  const first = manager.start("hero", []);
  const second = manager.start("enemy", []);
  await Promise.resolve();
  assert.equal(manager.pauseAll(), 2);
  assert.equal(manager.getStatus("hero"), "paused");
  assert.equal(manager.getStatus("enemy"), "paused");
  assert.equal(manager.resumeAll(), 2);
  assert.equal(manager.getStatus("hero"), "running");
  assert.equal(manager.getStatus("enemy"), "running");
  assert.equal(manager.pauseAll(), 2);
  assert.equal(manager.stopAll(), 2);
  assert.equal(manager.getStatus("hero"), "stopped");
  assert.equal(manager.getStatus("enemy"), "stopped");
  await Promise.all([first, second]);
});
