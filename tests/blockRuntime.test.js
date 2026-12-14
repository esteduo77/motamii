import test from "node:test";
import assert from "node:assert/strict";
import { createPlaybackClock, runBlocks, stepPhysicsWorld } from "../src/engine/blockRuntime.js";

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

test("runs only the active background scripts and switches to the next scene's scripts", async () => {
  const result = await runBlocks([
    { type: "set-variable", name: "forestRuns", value: 1, sceneId: "forest" },
    { type: "set-variable", name: "cityRuns", value: 99, sceneId: "city" },
  ], {
    scenes: {
      forest: { id: "forest", name: "Forêt", background: "#123456" },
      city: { id: "city", name: "Ville", background: "#654321" },
    },
    activeSceneId: "forest",
  });
  assert.equal(result.variables.forestRuns, 1);
  assert.equal(result.variables.cityRuns, undefined);
});

test("scene-scoped scripts run after a scene-switch reaches their background", async () => {
  const result = await runBlocks([
    { type: "set-variable", name: "forestRuns", value: 1, sceneId: "forest" },
    { type: "scene-switch", name: "Ville" },
    { type: "set-variable", name: "cityRuns", value: 1, sceneId: "city" },
  ], {
    scenes: {
      forest: { id: "forest", name: "Forêt", background: "#123456" },
      city: { id: "city", name: "Ville", background: "#654321" },
    },
    activeSceneId: "forest",
  });
  assert.equal(result.variables.forestRuns, 1);
  assert.equal(result.variables.cityRuns, 1);
  assert.equal(result.activeSceneId, "city");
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

test("moves a sprite to an existing scene in the editor runtime", async () => {
  const activated = [];
  const result = await runBlocks([
    { type: "set-sprite-scene", name: "hero", sceneId: "cave" },
  ], {
    scenes: {
      start: { id: "start", name: "Départ" },
      cave: { id: "cave", name: "Grotte" },
    },
    activeSceneId: "start",
    sprites: { hero: { name: "hero", sceneId: "start", x: 10, y: 20, visible: true } },
    onSpriteActivated: (...args) => activated.push(args),
  });
  assert.equal(result.sprites.hero.sceneId, "cave");
  assert.equal(activated.length, 0);
});

test("activates a sprite moved into the currently active scene", async () => {
  const activated = [];
  await runBlocks([{ type: "set-sprite-scene", name: "hero", sceneId: "start" }], {
    scenes: { start: { id: "start", name: "Départ" } },
    activeSceneId: "start",
    sprites: { hero: { name: "hero", sceneId: "cave", visible: true } },
    onSpriteActivated: (...args) => activated.push(args),
  });
  assert.equal(activated.length, 1);
  assert.equal(activated[0][0], "hero");
  assert.equal(activated[0][2], "start");
});

test("rejects moving a sprite to a missing scene in the editor runtime", async () => {
  await assert.rejects(runBlocks([
    { type: "set-sprite-scene", name: "hero", sceneId: "missing" },
  ], {
    scenes: { start: { id: "start", name: "Départ" } },
    activeSceneId: "start",
    sprites: { hero: { name: "hero", sceneId: "start" } },
  }), /Scène introuvable/);
});

test("clones sprite state between executions", async () => {
  const first = await runBlocks([{ type: "sprite-create", name: "hero", x: 1, y: 2 }]);
  const second = await runBlocks([{ type: "move-sprite", name: "hero", distance: 10 }], { sprites: first.sprites });
  assert.equal(first.sprites.hero.x, 1);
  assert.ok(second.sprites.hero.x > 10);
});


test("switches sprite costumes and advances to the next costume", async () => {
  const first = await runBlocks([{
    type: "sprite-create", name: "hero", costumes: ["costume-a", "costume-b", "costume-c"], appearance: "costume-a",
  }]);
  const second = await runBlocks([
    { type: "next-sprite-costume", name: "hero" },
    { type: "set-sprite-costume", name: "hero", index: 2 },
  ], { sprites: first.sprites });
  assert.equal(second.sprites.hero.appearance, "costume-c");
  assert.equal(second.sprites.hero.costumeIndex, 2);
});

test("animates through sprite costumes and reports each visible frame", async () => {
  const frames = [];
  const created = await runBlocks([{
    type: "sprite-create", name: "hero", costumes: ["frame-1", "frame-2"], appearance: "frame-1",
  }]);
  const result = await runBlocks([
    { type: "animate-sprite", name: "hero", duration: 40, loops: 2 },
  ], {
    sprites: created.sprites,
    onSpritesChange: (sprites) => frames.push(sprites.hero.appearance),
  });
  assert.deepEqual(frames, ["frame-1", "frame-2", "frame-1", "frame-2"]);
  assert.equal(result.sprites.hero.appearance, "frame-2");
});

test("rejects sprite animation without enough costumes or invalid timing", async () => {
  await assert.rejects(runBlocks([
    { type: "sprite-create", name: "hero", costumes: ["only-one"] },
    { type: "animate-sprite", name: "hero", duration: 100, loops: 1 },
  ]), /au moins deux costumes/);
  await assert.rejects(runBlocks([
    { type: "sprite-create", name: "hero", costumes: ["a", "b"] },
    { type: "animate-sprite", name: "hero", duration: 10, loops: 1 },
  ]), /40 et 5000 ms/);
});


test("creates scenes, switches between them and updates their backgrounds", async () => {
  const changes = [];
  const result = await runBlocks([
    { type: "sprite-create", name: "hero", appearance: "🚀" },
    { type: "scene-create", name: "Forêt", background: "#aaddaa" },
    { type: "sprite-create", name: "tree", appearance: "🌳" },
    { type: "scene-set-background", background: "#225522" },
    { type: "scene-switch", name: "scene-1" },
  ], {
    onScenesChange: (scenes, activeId, sprites) => changes.push({ activeId, sceneCount: Object.keys(scenes).length, spriteCount: Object.keys(sprites).length }),
  });
  assert.equal(result.activeSceneId, "scene-1");
  assert.equal(result.scenes["Forêt"].background, "#225522");
  assert.equal(result.scenes["Forêt"].name, "Forêt");
  assert.equal(result.sprites.hero.sceneId, "scene-1");
  assert.equal(result.sprites.tree.sceneId, "Forêt");
  assert.equal(changes.length, 3);
  assert.equal(changes[0].activeId, "Forêt");
});

test("reusing a scene-create block activates the existing scene without duplicating it", async () => {
  const result = await runBlocks([
    { type: "scene-create", name: "Niveau 2", background: "#eeeeee" },
  ], { scenes: {
    "scene-1": { id: "scene-1", name: "Scène 1", background: "#ffffff" },
    "Niveau 2": { id: "Niveau 2", name: "Niveau 2", background: "#112233" },
  } });
  assert.equal(Object.keys(result.scenes).length, 2);
  assert.equal(result.activeSceneId, "Niveau 2");
  assert.equal(result.scenes["Niveau 2"].background, "#112233");
});


test("detects sprite contact and executes the matching collision branch", async () => {
  const result = await runBlocks([
    { type: "sprite-create", name: "joueur", x: 50, y: 50, radius: 15 },
    { type: "sprite-create", name: "piece", x: 75, y: 50, radius: 12 },
    {
      type: "if-sprite-touching", name: "joueur", other: "piece",
      then: [{ type: "set-variable", name: "ramassee", value: true }],
      else: [{ type: "set-variable", name: "ramassee", value: false }],
    },
  ]);
  assert.equal(result.variables.ramassee, true);
});

test("does not report contact for distant sprites or sprites in different scenes", async () => {
  const distant = await runBlocks([
    { type: "sprite-create", name: "a", x: 0, y: 0 },
    { type: "sprite-create", name: "b", x: 100, y: 100 },
    { type: "if-sprite-touching", name: "a", other: "b", then: [{ type: "set-variable", name: "hit", value: true }], else: [{ type: "set-variable", name: "hit", value: false }] },
  ]);
  assert.equal(distant.variables.hit, false);
  const separated = await runBlocks([
    { type: "sprite-create", name: "a", x: 10, y: 10 },
    { type: "scene-create", name: "Niveau 2" },
    { type: "sprite-create", name: "b", x: 10, y: 10 },
    { type: "if-sprite-touching", name: "a", other: "b", then: [{ type: "set-variable", name: "hit", value: true }], else: [{ type: "set-variable", name: "hit", value: false }] },
  ]);
  assert.equal(separated.variables.hit, false);
});

test("keeps sprites inside configured arena bounds, accounting for collision radius", async () => {
  const changes = [];
  const result = await runBlocks([
    { type: "sprite-create", name: "joueur", x: 900, y: -50, radius: 12 },
    { type: "keep-sprite-in-bounds", name: "joueur", minX: 0, maxX: 300, minY: 0, maxY: 200 },
  ], { onSpritesChange: (sprites) => changes.push(sprites.joueur) });
  assert.equal(result.sprites.joueur.x, 288);
  assert.equal(result.sprites.joueur.y, 12);
  assert.equal(changes.length, 2);
  assert.equal(changes[1].x, 288);
  assert.equal(changes[1].y, 12);
});

test("rejects invalid arena bounds and missing sprites in collision blocks", async () => {
  await assert.rejects(runBlocks([{ type: "keep-sprite-in-bounds", name: "missing" }]), /Objet introuvable/);
  await assert.rejects(runBlocks([{ type: "keep-sprite-in-bounds", name: "missing", minX: 9, maxX: 2 }]), /Objet introuvable/);
  await assert.rejects(runBlocks([{ type: "sprite-create", name: "a" }, { type: "if-sprite-touching", name: "a", other: "absent" }]), /Objet introuvable/);
  await assert.rejects(runBlocks([{ type: "sprite-create", name: "a" }, { type: "keep-sprite-in-bounds", name: "a", minX: 10, maxX: 0 }]), /Limites du terrain invalides/);
});


test("simulates gravity, horizontal speed, edge bounce and jumping", async () => {
  const result = await runBlocks([
    { type: "sprite-create", name: "hero", x: 580, y: 389, radius: 10 },
    { type: "enable-sprite-physics", name: "hero", vx: 1000, vy: 0, gravity: 1000, bounce: 0.5 },
    { type: "physics-step", name: "hero", deltaMs: 100, minX: 0, maxX: 600, minY: 0, maxY: 400 },
    { type: "jump-sprite", name: "hero", force: 300 },
    { type: "physics-step", name: "hero", deltaMs: 100, minX: 0, maxX: 600, minY: 0, maxY: 400 },
  ]);
  assert.equal(result.sprites.hero.x, 540);
  assert.equal(result.sprites.hero.physics.vx, -500);
  assert.equal(result.sprites.hero.physics.vy, -200);
  assert.equal(result.sprites.hero.physics.grounded, false);
});

test("validates physics activation, time step and jump requirements", async () => {
  await assert.rejects(runBlocks([
    { type: "sprite-create", name: "hero" },
    { type: "enable-sprite-physics", name: "hero", gravity: -1 },
  ]), /Paramètres physiques invalides/);
  await assert.rejects(runBlocks([
    { type: "sprite-create", name: "hero" },
    { type: "enable-sprite-physics", name: "hero" },
    { type: "physics-step", name: "hero", deltaMs: 200 },
  ]), /Pas de temps/);
  await assert.rejects(runBlocks([{ type: "jump-sprite", name: "hero" }]), /Objet introuvable/);
  await assert.rejects(runBlocks([
    { type: "sprite-create", name: "hero" },
    { type: "jump-sprite", name: "hero" },
  ]), /Active d’abord la physique/);
});


test("continuous physics resolves circle collisions between sprites in the same scene", () => {
  const sprites = {
    left: { name: "left", x: 95, y: 100, radius: 10, sceneId: "arena", physics: { vx: 10, vy: 0, gravity: 0, bounce: 1, grounded: false } },
    right: { name: "right", x: 105, y: 100, radius: 10, sceneId: "arena", physics: { vx: -10, vy: 0, gravity: 0, bounce: 1, grounded: false } },
  };
  const next = stepPhysicsWorld(sprites, 1, { minX: 0, maxX: 300, minY: 0, maxY: 200 }, "arena");
  assert.ok(Math.hypot(next.right.x - next.left.x, next.right.y - next.left.y) >= 20 - 1e-8);
  assert.ok(next.left.physics.vx < 0);
  assert.ok(next.right.physics.vx > 0);
  assert.equal(sprites.left.physics.vx, 10, "the input world is not mutated");
});

test("continuous physics ignores sprites from other scenes and validates time", () => {
  const sprites = {
    a: { name: "a", x: 100, y: 100, radius: 10, sceneId: "one", physics: { vx: 0, vy: 0, gravity: 0, bounce: 0, grounded: false } },
    b: { name: "b", x: 105, y: 100, radius: 10, sceneId: "two", physics: { vx: 0, vy: 0, gravity: 0, bounce: 0, grounded: false } },
  };
  const next = stepPhysicsWorld(sprites, 16, {}, "one");
  assert.equal(next.a.x, 100);
  assert.equal(next.b.x, 105);
  assert.throws(() => stepPhysicsWorld(sprites, 0), /pas physique/);
});


test("lands on a one-way platform while falling and marks the sprite grounded", () => {
  const sprites = {
    hero: { name: "hero", x: 100, y: 70, radius: 10, sceneId: "level", physics: { vx: 0, vy: 100, gravity: 900, bounce: 0, grounded: false } },
  };
  const platforms = [{ name: "ledge", x: 40, y: 85, width: 120, height: 12, sceneId: "level" }];
  const next = stepPhysicsWorld(sprites, 100, { minX: 0, maxX: 300, minY: 0, maxY: 200 }, "level", platforms);
  assert.equal(next.hero.y, 75);
  assert.ok(Math.abs(next.hero.physics.vy) < 1e-9);
  assert.equal(next.hero.physics.grounded, true);
  assert.equal(sprites.hero.y, 70, "the input world is not mutated");
});

test("allows a sprite to pass upward through a one-way platform", () => {
  const sprites = {
    hero: { name: "hero", x: 100, y: 100, radius: 10, sceneId: "level", physics: { vx: 0, vy: -200, gravity: 0, bounce: 0, grounded: false } },
  };
  const platforms = [{ name: "ledge", x: 40, y: 85, width: 120, height: 12, sceneId: "level" }];
  const next = stepPhysicsWorld(sprites, 100, {}, "level", platforms);
  assert.equal(next.hero.y, 80);
  assert.equal(next.hero.physics.vy, -200);
  assert.equal(next.hero.physics.grounded, false);
});

test("does not land on platforms without horizontal overlap or in another scene", () => {
  const sprites = {
    hero: { name: "hero", x: 10, y: 70, radius: 10, sceneId: "level", physics: { vx: 0, vy: 100, gravity: 900, bounce: 0, grounded: false } },
  };
  const platforms = [
    { name: "far", x: 40, y: 85, width: 100, height: 10, sceneId: "level" },
    { name: "other-level", x: 0, y: 85, width: 100, height: 10, sceneId: "other" },
  ];
  const next = stepPhysicsWorld(sprites, 100, {}, "level", platforms);
  assert.equal(next.hero.y, 89);
  assert.equal(next.hero.physics.grounded, false);
});

test("creates platforms, tests grounded state and changes horizontal speed", async () => {
  const result = await runBlocks([
    { type: "platform-create", name: "sol", x: 20, y: 300, width: 240, height: 16 },
    { type: "set-sprite-horizontal-speed", name: "hero", speed: -160 },
    { type: "if-sprite-grounded", name: "hero", then: [{ type: "set-variable", name: "state", value: "sol" }], else: [{ type: "set-variable", name: "state", value: "air" }] },
  ], {
    sprites: { hero: { name: "hero", x: 80, y: 280, radius: 10, sceneId: "scene-1", physics: { vx: 0, vy: 0, gravity: 900, bounce: 0, grounded: true } } },
  });
  assert.equal(result.platforms.sol.y, 300);
  assert.equal(result.platforms.sol.sceneId, "scene-1");
  assert.equal(result.sprites.hero.physics.vx, -160);
  assert.equal(result.variables.state, "sol");
});

test("rejects invalid platform geometry and horizontal speed settings", async () => {
  await assert.rejects(runBlocks([{ type: "platform-create", name: "bad", width: 0 }]), /Paramètres de plateforme invalides/);
  await assert.rejects(runBlocks([{ type: "sprite-create", name: "hero" }, { type: "set-sprite-horizontal-speed", name: "hero", speed: 20 }]), /Active d’abord la physique/);
});


test("clones and deletes sprites while preserving independent costume and physics state", async () => {
  const result = await runBlocks([
    { type: "sprite-create", name: "hero", x: 10, y: 20, costumes: ["a", "b"], appearance: "a" },
    { type: "enable-sprite-physics", name: "hero", vx: 4, vy: 5, gravity: 10, bounce: 0.3 },
    { type: "sprite-clone", name: "hero", cloneName: "copy", offsetX: 30, offsetY: -5 },
    { type: "sprite-clone", name: "hero", cloneName: "copy" },
    { type: "sprite-delete", name: "hero" },
  ]);
  assert.equal(result.sprites.hero, undefined);
  assert.equal(result.sprites.copy.x, 40);
  assert.equal(result.sprites.copy.y, 15);
  assert.deepEqual(result.sprites.copy.costumes, ["a", "b"]);
  assert.deepEqual(result.sprites["copy-2"].physics, result.sprites.copy.physics);
  assert.notEqual(result.sprites["copy-2"].physics, result.sprites.copy.physics);
});

test("reports missing sources and invalid names for sprite lifecycle blocks", async () => {
  await assert.rejects(runBlocks([{ type: "sprite-clone", name: "absent" }]), /introuvable/);
  await assert.rejects(runBlocks([{ type: "sprite-delete", name: "absent" }]), /introuvable/);
  await assert.rejects(runBlocks([
    { type: "sprite-create", name: "hero" },
    { type: "sprite-create", name: "hero" },
  ]), /déjà utilisé/);
});


test("dispatches sound, music, stop and volume actions to the audio host", async () => {
  const actions = [];
  const result = await runBlocks([
    { type: "audio-play", name: "clic", src: "assets/clic.mp3", volume: 0.8 },
    { type: "audio-volume", channel: "sound", name: "clic", volume: 0.4 },
    { type: "audio-stop", name: "clic" },
    { type: "music-play", src: "assets/theme.ogg", volume: 0.5 },
    { type: "music-stop" },
  ], { onAudioAction: (action) => actions.push(action) });
  assert.deepEqual(actions, [
    { type: "play", channel: "sound", name: "clic", src: "assets/clic.mp3", volume: 0.8, loop: false },
    { type: "volume", channel: "sound", name: "clic", volume: 0.4 },
    { type: "stop", channel: "sound", name: "clic" },
    { type: "play", channel: "music", name: "music", src: "assets/theme.ogg", volume: 0.5, loop: true },
    { type: "stop", channel: "music", name: "music" },
  ]);
  assert.equal(result.steps, 5);
});

test("validates audio runtime volume and source values", async () => {
  await assert.rejects(runBlocks([{ type: "audio-play", name: "bad", src: "", volume: 1 }]), /Paramètres audio invalides/);
  await assert.rejects(runBlocks([{ type: "music-play", src: "music.mp3", volume: 2 }]), /Paramètres audio invalides/);
  await assert.rejects(runBlocks([{ type: "audio-volume", volume: -0.1 }]), /volume doit être compris/);
});


test("sets sprite image, resizes and toggles visibility in the block runtime", async () => {
  const changes = [];
  const result = await runBlocks([
    { type: "sprite-create", name: "hero", x: 10, y: 20 },
    { type: "set-sprite-image", name: "hero", src: "data:image/png;base64,aGVsbG8=" },
    { type: "set-sprite-size", name: "hero", width: 120, height: 80 },
    { type: "hide-sprite", name: "hero" },
    { type: "show-sprite", name: "hero" },
  ], { onSpritesChange: (sprites) => changes.push(sprites) });
  assert.equal(result.sprites.hero.appearance, "data:image/png;base64,aGVsbG8=");
  assert.deepEqual(result.sprites.hero.costumes, []);
  assert.equal(result.sprites.hero.width, 120);
  assert.equal(result.sprites.hero.height, 80);
  assert.equal(result.sprites.hero.visible, true);
  assert.equal(changes.length, 5);
});

test("rejects unsafe image sources and missing sprite targets", async () => {
  await assert.rejects(runBlocks([
    { type: "sprite-create", name: "hero" },
    { type: "set-sprite-image", name: "hero", src: "javascript:alert(1)" },
  ]), /Source d’image invalide/);
  await assert.rejects(runBlocks([{ type: "set-sprite-size", name: "missing", width: 20, height: 20 }]), /Objet introuvable/);
});


test("dispatches video play, pause, resume, stop and volume actions", async () => {
  const actions = [];
  const result = await runBlocks([
    { type: "video-play", name: "intro", src: "media/intro.mp4", volume: 0.8, loop: true, controls: false },
    { type: "video-pause", name: "intro" },
    { type: "video-resume", name: "intro" },
    { type: "video-volume", name: "intro", volume: 0.3 },
    { type: "video-stop", name: "intro" },
  ], { onVideoAction: (action) => actions.push(action) });
  assert.deepEqual(actions, [
    { type: "play", name: "intro", src: "media/intro.mp4", volume: 0.8, loop: true, controls: false },
    { type: "pause", name: "intro" },
    { type: "resume", name: "intro" },
    { type: "volume", name: "intro", volume: 0.3 },
    { type: "stop", name: "intro" },
  ]);
  assert.equal(result.steps, 5);
});

test("rejects unsafe video sources and invalid volume", async () => {
  await assert.rejects(runBlocks([{ type: "video-play", src: "javascript:alert(1)", volume: 1 }]), /Paramètres vidéo invalides/);
  await assert.rejects(runBlocks([{ type: "video-volume", name: "intro", volume: 1.5 }]), /Volume vidéo invalide/);
});


test("executes public API requests and extracts nested JSON values", async () => {
  let request;
  const result = await runBlocks([
    { type: "api-request", url: "https://api.example.test/items", method: "GET", headers: { Accept: "application/json" }, responseVariable: "response", statusVariable: "status", errorVariable: "error" },
    { type: "api-json-value", sourceVariable: "response", path: "data.item.name", targetVariable: "itemName" },
  ], {
    fetch: async (url, options) => {
      request = { url, options };
      return { ok: true, status: 200, text: async () => JSON.stringify({ data: { item: { name: "Motamii" } } }) };
    },
  });
  assert.equal(request.url, "https://api.example.test/items");
  assert.equal(request.options.method, "GET");
  assert.equal(result.variables.status, 200);
  assert.equal(result.variables.error, "");
  assert.equal(result.variables.itemName, "Motamii");
});

test("stores API HTTP and network errors without exposing credentials", async () => {
  const httpResult = await runBlocks([{ type: "api-request", url: "https://api.example.test/private", method: "GET", responseVariable: "data", statusVariable: "status", errorVariable: "error" }], {
    fetch: async () => ({ ok: false, status: 403, text: async () => '{"message":"Forbidden"}' }),
  });
  assert.equal(httpResult.variables.status, 403);
  assert.equal(httpResult.variables.error, "HTTP 403");
  const networkResult = await runBlocks([{ type: "api-request", url: "https://api.example.test/offline", method: "GET", responseVariable: "data", statusVariable: "status", errorVariable: "error" }], {
    fetch: async () => { throw new Error("offline"); },
  });
  assert.equal(networkResult.variables.status, 0);
  assert.equal(networkResult.variables.error, "offline");
  await assert.rejects(runBlocks([{ type: "api-request", url: "https://api.example.test", headers: { Authorization: "Bearer secret" }, responseVariable: "data" }]), /Configuration de requête API invalide/);
});


test("runs navigation blocks through safe injected browser callbacks", async () => {
  const calls = [];
  const result = await runBlocks([
    { type: "scroll-page", destination: "bottom", behavior: "smooth" },
    { type: "scroll-to-element", elementId: "contact", align: "center" },
    { type: "open-url", url: "https://example.com", target: "blank" },
    { type: "navigate-url", url: "https://example.org" },
    { type: "get-current-url", targetVariable: "currentUrl" },
    { type: "get-url-parameter", parameter: "id", targetVariable: "pageId" },
  ], {
    currentUrl: "https://motamii.test/page?id=42",
    onScroll: (value) => calls.push(["scroll", value]),
    onOpenUrl: (url, target) => calls.push(["open", url, target]),
    onNavigate: (url) => calls.push(["navigate", url]),
  });
  assert.equal(result.variables.currentUrl, "https://motamii.test/page?id=42");
  assert.equal(result.variables.pageId, "42");
  assert.deepEqual(calls.map((call) => call[0]), ["scroll", "scroll", "open", "navigate"]);
  assert.equal(calls[2][2], "blank");
});

test("rejects unsafe navigation URLs and invalid variable names", async () => {
  await assert.rejects(runBlocks([{ type: "open-url", url: "javascript:alert(1)" }]), /HTTP\(S\)/);
  await assert.rejects(runBlocks([{ type: "get-current-url", targetVariable: "bad name" }]), /variable invalide/);
});

test("reads a selected local media file into variables and notifies the preview", async () => {
  const selected = { dataUrl: "data:image/png;base64,AAAA", name: "photo.png", type: "image/png", size: 4 };
  const previews = [];
  const result = await runBlocks([{ type: "media-input", name: "photo", mediaKind: "image" }], {
    mediaInput: async (details) => { assert.deepEqual(details, { kind: "image", name: "photo" }); return selected; },
    onMediaSelected: (media) => previews.push(media),
  });
  assert.equal(result.variables.photo, selected.dataUrl);
  assert.equal(result.variables.photoName, "photo.png");
  assert.equal(result.variables.photoType, "image/png");
  assert.deepEqual(previews, [selected]);
});

test("rejects invalid media returned by the file picker", async () => {
  await assert.rejects(runBlocks([{ type: "media-input", name: "file" }], {
    mediaInput: async () => ({ dataUrl: "data:text/html;base64,AAAA", name: "bad.html", type: "text/html" }),
  }), /Fichier média invalide/);
  await assert.rejects(runBlocks([{ type: "media-input", name: "file" }]), /sélecteur de média/);
});

test("reads nested JSON values and converts JSON objects and arrays to lists", async () => {
  const result = await runBlocks([
    { type: "set-variable", name: "apiResponse", value: { user: { name: "Mina" }, items: [{ id: 7 }, { id: 8 }], meta: { page: 2, total: 4 } } },
    { type: "api-json-value", sourceVariable: "apiResponse", path: "items[1].id", targetVariable: "selectedId" },
    { type: "api-json-keys", sourceVariable: "apiResponse", path: "meta", targetList: "metaKeys" },
    { type: "api-json-to-list", sourceVariable: "apiResponse", path: "items", targetList: "items" },
    { type: "api-json-stringify", sourceVariable: "apiResponse", path: "user", targetVariable: "userJson" },
    { type: "api-json-display", sourceVariable: "apiResponse", path: "user" },
  ]);
  assert.equal(result.variables.selectedId, 8);
  assert.deepEqual(result.lists.metaKeys, ["page", "total"]);
  assert.deepEqual(result.lists.items, [{ id: 7 }, { id: 8 }]);
  assert.equal(result.variables.userJson, '{\n  "name": "Mina"\n}');
  assert.deepEqual(result.output, [JSON.stringify({ name: "Mina" }, null, 2)]);
});

test("rejects unsafe JSON paths and invalid object or array conversions", async () => {
  await assert.rejects(runBlocks([
    { type: "set-variable", name: "data", value: { safe: { value: 1 } } },
    { type: "api-json-value", sourceVariable: "data", path: "safe.__proto__.value", targetVariable: "out" },
  ]), /Chemin JSON invalide ou interdit/);
  await assert.rejects(runBlocks([
    { type: "set-variable", name: "data", value: [1, 2] },
    { type: "api-json-keys", sourceVariable: "data", targetList: "keys" },
  ]), /objet JSON/);
  await assert.rejects(runBlocks([
    { type: "set-variable", name: "data", value: { rows: "not-an-array" } },
    { type: "api-json-to-list", sourceVariable: "data", path: "rows", targetList: "rows" },
  ]), /liste JSON/);
});

test("generates a fictional non-routable phone number in a variable", async () => {
  const values = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
  const result = await runBlocks([{ type: "generate-phone-number", name: "contactPhone" }], {
    random: () => values.shift(),
  });
  assert.equal(result.variables.contactPhone, "+999 123 456 789");
  assert.match(result.variables.contactPhone, /^\+999(?: \d{3}){3}$/);
  assert.notEqual(result.variables.contactPhone, "");
});

test("rejects an invalid destination variable for fictional phone generation", async () => {
  await assert.rejects(runBlocks([{ type: "generate-phone-number", name: "" }]), /Nom de variable de numéro invalide/);
});


test("validates email address syntax without claiming mailbox existence", async () => {
  const result = await runBlocks([
    { type: "validate-email", name: "valid", address: "person@example.org" },
    { type: "validate-email", name: "invalid", address: "not-an-email" },
    { type: "validate-email", name: "variableValue", address: { kind: "variable", name: "sourceEmail" } },
  ], { variables: { sourceEmail: "hello@domain.fr" } });
  assert.equal(result.variables.valid, true);
  assert.equal(result.variables.invalid, false);
  assert.equal(result.variables.variableValue, true);
});

test("rejects an invalid result variable for email validation", async () => {
  await assert.rejects(runBlocks([{ type: "validate-email", name: "", address: "a@b.co" }]), /validation e-mail/);
});


test("writes, reads and deletes cloud variables through the authenticated adapter", async () => {
  const calls = [];
  const auth = {
    setCloudVariable: async (...args) => { calls.push(["set", ...args]); return true; },
    getCloudVariable: async (...args) => { calls.push(["get", ...args]); return { score: 42 }; },
    deleteCloudVariable: async (...args) => { calls.push(["delete", ...args]); return true; },
  };
  const result = await runBlocks([
    { type: "set-variable", name: "payload", value: { score: 42 } },
    { type: "cloud-variable", appId: "game-one", key: "best-score", data: { kind: "variable", name: "payload" } },
    { type: "cloud-read", appId: "game-one", key: "best-score", targetVariable: "cloudScore" },
    { type: "cloud-delete", appId: "game-one", key: "best-score" },
  ], { auth });
  assert.deepEqual(calls, [
    ["set", "game-one", "best-score", { score: 42 }],
    ["get", "game-one", "best-score"],
    ["delete", "game-one", "best-score"],
  ]);
  assert.deepEqual(result.variables.cloudScore, { score: 42 });
  assert.equal(result.variables.cloudStatus, "deleted");
});

test("requires an authenticated cloud adapter before using cloud blocks", async () => {
  await assert.rejects(runBlocks([{ type: "cloud-read", appId: "game", key: "x", targetVariable: "value" }]), /Configure Supabase Auth/);
});


test("creates, joins and leaves multiplayer rooms through authenticated actions", async () => {
  const calls = [];
  const auth = {
    createGameRoom: async (...args) => { calls.push(["create", ...args]); return { room_id: "123", room_code: "AB12CD34", room_name: args[1], app_id: args[0] }; },
    joinGameRoom: async (...args) => { calls.push(["join", ...args]); return { room_id: "456", room_code: args[0], status: "joined" }; },
    leaveGameRoom: async (...args) => { calls.push(["leave", ...args]); return { status: "left" }; },
  };
  const result = await runBlocks([
    { type: "room-create", appId: "game-one", roomName: "Partie test", maxPlayers: 4, roomVariable: "room", codeVariable: "invite" },
    { type: "room-join", roomCode: "AB12CD34", roomVariable: "joinedRoom" },
    { type: "room-leave", roomId: { kind: "variable", name: "joinedRoom" } },
  ], { auth });
  assert.deepEqual(calls, [
    ["create", "game-one", "Partie test", 4],
    ["join", "AB12CD34"],
    ["leave", "456"],
  ]);
  assert.equal(result.variables.invite, "AB12CD34");
  assert.equal(result.variables.roomStatus, "left");
});

test("requires Supabase Auth for multiplayer room actions", async () => {
  await assert.rejects(runBlocks([{ type: "room-create", appId: "game" }]), /Configure Supabase Auth/);
});


test("sends room events, reads participants and listens for live updates", async () => {
  const calls = [];
  let callbacks;
  const auth = {
    listGameRoomPlayers: async (id) => { calls.push(["players", id]); return [{ user_id: "u1", player_role: "owner" }]; },
    sendGameRoomEvent: async (...args) => { calls.push(["send", ...args]); },
    subscribeToGameRoom: async (id, handlers) => { callbacks = handlers; calls.push(["listen", id]); return () => calls.push(["unsubscribe"]); },
  };
  const events = [];
  const result = await runBlocks([
    { type: "room-get-players", roomId: "room-1", playersVariable: "players" },
    { type: "room-send-event", roomId: "room-1", eventName: "score-updated", payload: { score: 12 } },
    { type: "room-listen", roomId: "room-1", eventVariable: "lastEvent", playersVariable: "livePlayers" },
  ], { auth, onRoomEvent: (event) => events.push(event) });
  callbacks.onEvent({ new: { event_name: "score-updated", payload: { score: 13 } } });
  assert.equal(result.variables.players[0].user_id, "u1");
  assert.equal(result.variables.roomStatus, "listening");
  assert.equal(result.variables.lastEvent.payload.score, 13);
  assert.deepEqual(events, [{ event_name: "score-updated", payload: { score: 13 } }]);
  assert.deepEqual(calls, [
    ["players", "room-1"],
    ["send", "room-1", "score-updated", { score: 12 }],
    ["listen", "room-1"],
  ]);
});


test("stores live room presence updates in a project variable", async () => {
  let handlers;
  const auth = {
    subscribeToGameRoom: async (_roomId, nextHandlers) => {
      handlers = nextHandlers;
      return () => {};
    },
  };
  const result = await runBlocks([
    { type: "room-listen", roomId: "room-1", presenceVariable: "onlinePlayers" },
  ], { auth });
  const online = [{ user_id: "player-1", online_at: "2026-12-12T12:00:00.000Z" }];
  handlers.onPresenceChange(online);
  assert.deepEqual(result.variables.onlinePlayers, online);
  assert.equal(result.variables.roomStatus, "listening");
  handlers.onStatus("RECONNECTING", new Error("network lost"));
  assert.equal(result.variables.roomStatus, "reconnecting");
  handlers.onStatus("RECONNECTED", null);
  assert.equal(result.variables.roomStatus, "connected");
});


test("sends and receives synchronized multiplayer game state", async () => {
  const calls = [];
  let handlers;
  const auth = {
    getSession: () => ({ user: { id: "player-1" } }),
    sendGameRoomEvent: async (...args) => calls.push(args),
    subscribeToGameRoom: async (_roomId, nextHandlers) => { handlers = nextHandlers; return () => {}; },
  };
  const state = { players: { p1: { x: 120, y: 80 } }, score: 25, level: 2 };
  const result = await runBlocks([
    { type: "room-sync-state", roomId: "room-1", state },
    { type: "room-listen", roomId: "room-1", stateVariable: "sharedState" },
  ], { auth });
  assert.equal(calls[0][0], "room-1");
  assert.equal(calls[0][1], "motamii-state");
  assert.deepEqual(calls[0][2].state, state);
  const remote = { players: { p1: { x: 130, y: 80 } }, score: 30, level: 2 };
  handlers.onEvent({ new: { event_name: "motamii-state", payload: { state: remote } } });
  assert.deepEqual(result.variables.sharedState, remote);
  assert.equal(result.variables.roomStatus, "listening");
});


test("throttles repeated continuous multiplayer state snapshots", async () => {
  const calls = [];
  const auth = { sendGameRoomEvent: async (...args) => calls.push(args) };
  const state = { x: 10, y: 20 };
  const result = await runBlocks([
    { type: "room-sync-state", roomId: "room-1", state, intervalMs: 100 },
    { type: "room-sync-state", roomId: "room-1", state: { x: 11, y: 20 }, intervalMs: 100 },
  ], { auth });
  assert.equal(calls.length, 1);
  assert.equal(result.variables.roomStatus, "state-throttled");
});


test("interpolates sprite keyframes across position, size and rotation", async () => {
  const frames = [];
  const result = await runBlocks([
    { type: "sprite-create", name: "hero", x: 0, y: 0 },
    { type: "tween-sprite", name: "hero", x: 100, y: 50, width: 80, height: 60, degrees: 90, duration: 40, easing: "linear" },
  ], { onSpritesChange: (sprites) => frames.push({ ...sprites.hero }) });
  assert.equal(result.sprites.hero.x, 100);
  assert.equal(result.sprites.hero.y, 50);
  assert.equal(result.sprites.hero.width, 80);
  assert.equal(result.sprites.hero.height, 60);
  assert.equal(result.sprites.hero.direction, 90);
  assert.ok(frames.length >= 2);
  assert.ok(frames.some((frame) => frame.x > 0 && frame.x < 100));
});

test("plays sprite animation with an individual duration for each costume", async () => {
  const updates = [];
  const result = await runBlocks([
    { type: "sprite-create", name: "hero", costumes: ["frame-a", "frame-b"], costumeDurations: [40, 60] },
    { type: "animate-sprite", name: "hero", duration: 180, loops: 1 },
  ], { onSpritesChange: (sprites) => updates.push(sprites.hero?.appearance) });
  assert.deepEqual(result.sprites.hero.costumeDurations, [40, 60]);
  assert.ok(updates.includes("frame-a"));
  assert.ok(updates.includes("frame-b"));
  assert.equal(result.sprites.hero.appearance, "frame-b");
});


test("AI generation sends a prompt to the configured backend and stores its response", async () => {
  let request;
  const result = await runBlocks([
    { type: "ai-generate", endpoint: "https://ai.example.test/generate", prompt: "Bonjour", systemPrompt: "Sois bref", model: "test-model", temperature: 0.4, responseVariable: "answer", statusVariable: "aiStatus", errorVariable: "aiError" },
  ], {
    fetch: async (url, init) => {
      request = { url, init, body: JSON.parse(init.body) };
      return { ok: true, status: 200, text: async () => JSON.stringify({ text: "Salut !" }) };
    },
  });
  assert.equal(request.url, "https://ai.example.test/generate");
  assert.equal(request.init.method, "POST");
  assert.deepEqual(request.body, { prompt: "Bonjour", systemPrompt: "Sois bref", model: "test-model", temperature: 0.4 });
  assert.equal(result.variables.answer, "Salut !");
  assert.equal(result.variables.aiStatus, "success");
  assert.equal(result.variables.aiError, "");
});

test("AI summarization uses a default summary instruction in the editor preview", async () => {
  let requestBody;
  const result = await runBlocks([
    { type: "ai-summarize", endpoint: "https://ai.example.test/generate", prompt: "Un long texte à résumer", responseVariable: "summary" },
  ], {
    fetch: async (_url, init) => {
      requestBody = JSON.parse(init.body);
      return { ok: true, status: 200, text: async () => JSON.stringify({ text: "Résumé court." }) };
    },
  });
  assert.match(requestBody.systemPrompt, /Résume fidèlement/);
  assert.equal(requestBody.prompt, "Un long texte à résumer");
  assert.equal(result.variables.summary, "Résumé court.");
});

test("AI generation stores backend errors without exposing credentials", async () => {
  const result = await runBlocks([
    { type: "ai-generate", endpoint: "https://ai.example.test/generate", prompt: "test", responseVariable: "answer", statusVariable: "status", errorVariable: "error" },
  ], {
    fetch: async () => ({ ok: false, status: 503, text: async () => "Service unavailable" }),
  });
  assert.equal(result.variables.answer, "");
  assert.equal(result.variables.status, "error");
  assert.match(result.variables.error, /HTTP 503/);
});


test("schedules audio clips at their global timeline offsets and stops timed clips", async () => {
  const calls = [];
  const startedAt = Date.now();
  await runBlocks([
    { type: "audio-play", name: "impact", src: "impact.mp3", timelineStartMs: 25, timelineDurationMs: 100 },
    { type: "music-play", src: "theme.mp3", timelineStartMs: 0, timelineDurationMs: 500 },
  ], { onAudioAction: (action) => calls.push({ ...action, elapsed: Date.now() - startedAt }) });
  assert.deepEqual(calls.map(({ type, channel }) => [type, channel]), [["play", "music"]]);
  await new Promise((resolve) => setTimeout(resolve, 55));
  assert.deepEqual(calls.slice(1).map(({ type, channel }) => [type, channel]), [["play", "sound"]]);
  await new Promise((resolve) => setTimeout(resolve, 90));
  assert.deepEqual(calls.slice(2).map(({ type, channel }) => [type, channel]), [["stop", "sound"]]);
  assert.ok(calls[1].elapsed >= 15);
  assert.ok(calls[2].elapsed >= 100);
});


test("starts interpolated sprite motion at its global timeline offset", async () => {
  const startedAt = Date.now();
  const updates = [];
  const result = await runBlocks([
    { type: "sprite-create", name: "hero", x: 0, y: 0 },
    { type: "tween-sprite", name: "hero", x: 80, duration: 40, easing: "linear", timelineStartMs: 60 },
    { type: "set-variable", name: "afterMotion", value: true },
  ], { onSpritesChange: (sprites) => updates.push({ x: sprites.hero.x, elapsed: Date.now() - startedAt }) });
  assert.equal(result.sprites.hero.x, 80);
  assert.equal(result.variables.afterMotion, true);
  assert.ok(updates.some((frame) => frame.x > 0 && frame.elapsed >= 45));
});

test("plays costume clips at their saved timeline offsets on the shared clock", async () => {
  const startedAt = Date.now();
  const frames = [];
  const result = await runBlocks([
    { type: "sprite-create", name: "hero", costumes: ["frame-a", "frame-b"], costumeDurations: [50, 50], costumeTimelineStarts: [20, 100] },
    { type: "animate-sprite", name: "hero", duration: 50, loops: 1 },
  ], { onSpritesChange: (sprites) => frames.push({ appearance: sprites.hero?.appearance, elapsed: Date.now() - startedAt }) });
  assert.equal(result.sprites.hero.appearance, "frame-b");
  assert.ok(frames.some((frame) => frame.appearance === "frame-a" && frame.elapsed >= 10));
  assert.ok(frames.some((frame) => frame.appearance === "frame-b" && frame.elapsed >= 85));
});


test("pauses and resumes the shared playback clock without consuming paused time", async () => {
  const clock = createPlaybackClock();
  const controller = new AbortController();
  const started = clock.elapsed();
  let finished = false;
  const waiting = clock.sleep(100, controller.signal).then(() => { finished = true; });
  await new Promise((resolve) => setTimeout(resolve, 35));
  clock.pause();
  const pausedAt = clock.elapsed();
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(clock.isPaused(), true);
  assert.equal(clock.elapsed(), pausedAt);
  assert.equal(finished, false);
  clock.resume();
  await waiting;
  assert.equal(clock.isPaused(), false);
  assert.ok(clock.elapsed() - started >= 90);
  assert.equal(finished, true);
});

test("initializes the playback clock at a selected timeline offset", () => {
  const clock = createPlaybackClock(1, 1250);
  assert.ok(Math.abs(clock.elapsed() - 1250) <= 5);
  assert.equal(clock.getRate(), 1);
});

test("seeks an interpolated sprite animation to its in-progress frame", async () => {
  const clock = createPlaybackClock(1, 100);
  const frames = [];
  const result = await runBlocks([
    { type: "sprite-create", name: "hero", x: 0, y: 0 },
    { type: "tween-sprite", name: "hero", x: 100, duration: 200, easing: "linear", timelineStartMs: 0 },
  ], { playback: clock, onSpritesChange: (sprites) => frames.push(sprites.hero.x) });
  assert.equal(result.sprites.hero.x, 100);
  assert.ok(frames.some((x) => x >= 45 && x <= 55), "the first rendered frame should reflect the 100 ms seek position");
});

test("starts an audio clip at the seek offset and skips clips that have ended", async () => {
  const clock = createPlaybackClock(1, 250);
  const calls = [];
  await runBlocks([
    { type: "audio-play", name: "active", src: "active.mp3", timelineStartMs: 100, timelineDurationMs: 300 },
    { type: "audio-play", name: "finished", src: "finished.mp3", timelineStartMs: 0, timelineDurationMs: 100 },
  ], { playback: clock, waitForTimelineActions: true, onAudioAction: (action) => calls.push(action) });
  assert.deepEqual(calls.map((action) => [action.type, action.name]), [["play", "active"], ["stop", "active"]]);
  assert.ok(Math.abs(calls[0].seekMs - 150) <= 5);
});

test("supports playback speed changes without resetting elapsed timeline time", async () => {
  const clock = createPlaybackClock(1);
  await new Promise((resolve) => setTimeout(resolve, 30));
  const before = clock.elapsed();
  clock.setRate(2);
  assert.equal(clock.getRate(), 2);
  await new Promise((resolve) => setTimeout(resolve, 35));
  assert.ok(clock.elapsed() - before >= 55);
  clock.pause();
  const pausedAt = clock.elapsed();
  clock.setRate(0.5);
  await new Promise((resolve) => setTimeout(resolve, 35));
  assert.equal(clock.elapsed(), pausedAt);
  clock.resume();
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.ok(clock.elapsed() - pausedAt >= 10);
  assert.equal(clock.getRate(), 0.5);
  assert.throws(() => clock.setRate(3), /0,5× et 2×/);
});

test("aborts a paused playback clock sleep immediately", async () => {
  const clock = createPlaybackClock();
  const controller = new AbortController();
  clock.pause();
  const waiting = clock.sleep(1000, controller.signal);
  controller.abort();
  await assert.rejects(waiting, /Exécution interrompue/);
});


test("can keep editor playback active until scheduled audio actions finish", async () => {
  const calls = [];
  const started = Date.now();
  await runBlocks([
    { type: "audio-play", name: "short", src: "short.mp3", timelineStartMs: 20, timelineDurationMs: 100 },
  ], {
    waitForTimelineActions: true,
    onAudioAction: (action) => calls.push({ type: action.type, elapsed: Date.now() - started }),
  });
  assert.deepEqual(calls.map((item) => item.type), ["play", "stop"]);
  assert.ok(calls[0].elapsed >= 10);
  assert.ok(calls[1].elapsed >= 100);
});

test("captures a runtime checkpoint and resumes after the completed top-level block", async () => {
  const blocks = [
    { type: "set-variable", name: "score", value: 7 },
    { type: "list-create", name: "items" },
    { type: "list-add", name: "items", value: "repris" },
    { type: "log", value: "fin" },
  ];
  let checkpoint;
  await runBlocks(blocks.slice(0, 2), {
    onCheckpoint: (snapshot) => { checkpoint = snapshot; },
  });
  assert.equal(checkpoint.version, 1);
  assert.equal(checkpoint.nextBlockIndex, 2);
  const resumed = await runBlocks(blocks, {
    resumeSnapshot: checkpoint,
  });
  assert.equal(resumed.variables.score, 7);
  assert.deepEqual(resumed.lists.items, ["repris"]);
  assert.deepEqual(resumed.output, ["fin"]);
});

test("captures and resumes checkpoints inside nested if branches without replaying prior branch blocks", async () => {
  const blocks = [
    { type: "set-variable", name: "before", value: 1 },
    { type: "if", condition: true, then: [
      { type: "log", value: "déjà fait" },
      { type: "set-variable", name: "inside", value: 2 },
      { type: "if", condition: true, then: [
        { type: "log", value: "déjà fait aussi" },
        { type: "set-variable", name: "deep", value: 3 },
        { type: "log", value: "suite profonde" },
      ] },
      { type: "log", value: "suite branche" },
    ] },
    { type: "log", value: "suite racine" },
  ];
  let checkpoint;
  await runBlocks(blocks.slice(0, 2), {
    onCheckpoint: (snapshot) => { if (snapshot.continuation?.path.length === 2) checkpoint = snapshot; },
  });
  assert.ok(checkpoint);
  assert.deepEqual(checkpoint.continuation.path, [
    { kind: "if", blockIndex: 1, branch: "then" },
    { kind: "if", blockIndex: 2, branch: "then" },
  ]);
  const resumed = await runBlocks(blocks, { resumeSnapshot: checkpoint });
  assert.deepEqual(resumed.output, ["déjà fait", "déjà fait aussi", "suite profonde", "suite branche", "suite racine"]);
  assert.equal(resumed.variables.before, 1);
  assert.equal(resumed.variables.inside, 2);
  assert.equal(resumed.variables.deep, 3);
});

test("captures and resumes from inside a repeat loop at the saved iteration", async () => {
  const blocks = [
    { type: "repeat", count: 3, body: [
      { type: "log", value: "début" },
      { type: "log", value: "fin" },
    ] },
    { type: "log", value: "après" },
  ];
  let checkpoint;
  await runBlocks(blocks, {
    onCheckpoint: (snapshot) => {
      const frame = snapshot.continuation?.path?.[0];
      if (frame?.kind === "repeat" && frame.iterationIndex === 1 && snapshot.continuation.nextBlockIndex === 1) checkpoint = snapshot;
    },
  });
  assert.ok(checkpoint);
  const resumed = await runBlocks(blocks, { resumeSnapshot: checkpoint });
  assert.deepEqual(resumed.output, ["début", "fin", "début", "fin", "début", "fin", "après"]);
});

test("captures and resumes from inside a while loop without restarting completed iterations", async () => {
  const blocks = [
    { type: "set-variable", name: "index", value: 0 },
    { type: "while", condition: { left: { kind: "variable", name: "index" }, operator: "<", right: 3 }, body: [
      { type: "log", value: { kind: "variable", name: "index" } },
      { type: "change-variable", name: "index", value: 1 },
    ] },
    { type: "log", value: "terminé" },
  ];
  let checkpoint;
  await runBlocks(blocks, {
    onCheckpoint: (snapshot) => {
      const frame = snapshot.continuation?.path?.[0];
      if (frame?.kind === "while" && frame.iterationIndex === 1 && snapshot.continuation.nextBlockIndex === 1) checkpoint = snapshot;
    },
  });
  assert.ok(checkpoint);
  const resumed = await runBlocks(blocks, { resumeSnapshot: checkpoint });
  assert.deepEqual(resumed.output, ["0", "1", "2", "terminé"]);
  assert.equal(resumed.variables.index, 3);
});

test("rejects malformed or unsupported runtime checkpoints", async () => {
  await assert.rejects(
    runBlocks([], { resumeSnapshot: { version: 99, nextBlockIndex: 0, state: {} } }),
    /Instantané d’exécution invalide/,
  );
  await assert.rejects(
    runBlocks([], { resumeSnapshot: { version: 1, nextBlockIndex: -1, state: {} } }),
    /Instantané d’exécution invalide/,
  );
});

test("scene creation and switching wait for their timeline markers", async () => {
  let elapsed = 0;
  const sceneChanges = [];
  const playback = {
    elapsed: () => elapsed,
    sleep: async (ms) => { elapsed += ms; },
  };
  const result = await runBlocks([
    { type: "scene-create", name: "Forêt", background: "#123456", timelineStartMs: 120 },
    { type: "scene-switch", name: "Forêt", timelineStartMs: 360 },
    { type: "set-variable", name: "sceneAtEnd", value: "after-switch" },
  ], {
    playback,
    scenes: { start: { id: "start", name: "Départ", background: "#ffffff" } },
    activeSceneId: "start",
    onScenesChange: (_scenes, activeSceneId) => sceneChanges.push({ at: elapsed, activeSceneId }),
  });
  assert.deepEqual(sceneChanges, [
    { at: 120, activeSceneId: "Forêt" },
    { at: 360, activeSceneId: "Forêt" },
  ]);
  assert.equal(result.activeSceneId, "Forêt");
  assert.equal(result.variables.sceneAtEnd, "after-switch");
});


test("notifies sprite activation for newly created visible sprites and clones", async () => {
  const activated = [];
  await runBlocks([
    { type: "sprite-create", name: "hero", x: 10, y: 20 },
    { type: "sprite-clone", name: "hero", cloneName: "hero-copy", offsetX: 5, offsetY: 0 },
    { type: "hide-sprite", name: "hero" },
    { type: "sprite-clone", name: "hero", cloneName: "hidden-copy", offsetX: 0, offsetY: 0 },
  ], {
    activeSceneId: "scene-1",
    onSpriteActivated: (name, sprite, sceneId, sprites) => {
      activated.push({ name, sprite, sceneId, spriteNames: Object.keys(sprites) });
    },
  });
  assert.deepEqual(activated.map((item) => item.name), ["hero", "hero-copy"]);
  assert.equal(activated[0].sceneId, "scene-1");
  assert.equal(activated[1].sprite.x, 15);
  assert.deepEqual(activated[1].spriteNames, ["hero", "hero-copy"]);
});


test("AI generation forwards the current authenticated Supabase access token", async () => {
  let headers;
  await runBlocks([
    { type: "ai-generate", endpoint: "https://motamii.vercel.app/api/ai", prompt: "Bonjour", responseVariable: "answer" },
  ], {
    auth: { getAccessToken: () => "signed-in-session-token" },
    fetch: async (_url, init) => {
      headers = init.headers;
      return { ok: true, status: 200, text: async () => JSON.stringify({ text: "Bonjour !" }) };
    },
  });
  assert.equal(headers.Authorization, "Bearer signed-in-session-token");
});

test("generates a clearly non-deliverable example email address", async () => {
  const values = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8];
  const result = await runBlocks([
    { type: "generate-email-address", name: "testEmail", prefix: "Alice !!!" },
  ], { random: () => values.shift() });
  assert.equal(result.variables.testEmail, "alice-12345678@example.invalid");
  assert.match(result.variables.testEmail, /@example\.invalid$/);
});
