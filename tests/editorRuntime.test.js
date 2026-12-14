import test from "node:test";
import assert from "node:assert/strict";
import { convertEditorBlocks, getEditorEventHandlers, parseEditorCondition, runEditorProject } from "../src/engine/editorRuntime.js";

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

test("preserves the scene scope of background workspace blocks", async () => {
  const converted = convertEditorBlocks([
    { type: "variable", value: "cityReady", initial: "false", sceneId: "city" },
  ]);
  assert.equal(converted.blocks[0].sceneId, "city");
  const result = await runEditorProject([
    { type: "variable", value: "cityReady", initial: "true", sceneId: "city" },
  ], {
    scenes: {
      forest: { id: "forest", name: "Forêt", background: "#123456" },
      city: { id: "city", name: "Ville", background: "#654321" },
    },
    activeSceneId: "forest",
  });
  assert.equal(result.variables.cityReady, undefined);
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


test("executes variable changes and list create, add and remove blocks", async () => {
  const result = await runEditorProject([
    { type: "variable", value: "score", initial: "2" },
    { type: "change-variable", value: "score", amount: "3" },
    { type: "list-create", value: "inventaire" },
    { type: "list-add", value: "inventaire", item: "pomme" },
    { type: "list-add", value: "inventaire", item: "$score" },
    { type: "list-remove", value: "inventaire", index: "0" },
  ]);
  assert.equal(result.variables.score, 5);
  assert.deepEqual(result.lists.inventaire, [5]);
  assert.equal(result.warnings.length, 0);
});

test("supports list membership conditions using @listName contains value", async () => {
  const result = await runEditorProject([
    { type: "list-create", value: "inventaire" },
    { type: "list-add", value: "inventaire", item: "pomme" },
    {
      type: "condition",
      value: '@inventaire contains "pomme"',
      then: [{ type: "text", value: "Présent" }],
      else: [{ type: "text", value: "Absent" }],
    },
  ]);
  assert.deepEqual(result.output, ["Présent"]);
});

test("rejects invalid list removal indexes", () => {
  assert.throws(() => convertEditorBlocks([
    { type: "list-remove", value: "items", index: "-1" },
  ]), /index de liste invalide/);
});


test("executes text concatenation, length, replacement and splitting", async () => {
  const result = await runEditorProject([
    { type: "variable", value: "prenom", initial: "Ada" },
    { type: "text-concat", value: "salutation", first: "Bonjour ", second: "$prenom" },
    { type: "text-length", value: "taille", source: "$salutation" },
    { type: "text-replace", value: "corrige", source: "$salutation", search: "Bonjour", replacement: "Salut" },
    { type: "text-split", value: "mots", source: "pomme,poire,kiwi", separator: "," },
  ]);
  assert.equal(result.variables.salutation, "Bonjour Ada");
  assert.equal(result.variables.taille, 11);
  assert.equal(result.variables.corrige, "Salut Ada");
  assert.deepEqual(result.variables.mots, ["pomme", "poire", "kiwi"]);
});

test("supports text and numeric keyboard input through an injected input handler", async () => {
  const prompts = [];
  const result = await runEditorProject([
    { type: "text-input", value: "pseudo", prompt: "Ton pseudo ?" },
    { type: "text-input", value: "age", prompt: "Ton âge ?", inputKind: "number" },
  ], {
    input: async (prompt, details) => {
      prompts.push({ prompt, kind: details.kind });
      return details.kind === "number" ? "14" : "Motamii";
    },
  });
  assert.equal(result.variables.pseudo, "Motamii");
  assert.equal(result.variables.age, 14);
  assert.deepEqual(prompts, [{ prompt: "Ton pseudo ?", kind: "text" }, { prompt: "Ton âge ?", kind: "number" }]);
});

test("requires an input handler and rejects invalid numeric keyboard input", async () => {
  await assert.rejects(runEditorProject([{ type: "text-input", value: "answer", prompt: "Réponse ?" }]), /aucune fonction de saisie/);
  await assert.rejects(runEditorProject([{ type: "text-input", value: "age", inputKind: "number" }], {
    input: async () => "pas un nombre",
  }), /nombre valide/);
});


test("extracts keyboard and preview event scripts without treating them as sequential code", () => {
  const blocks = [
    { type: "event-key-down", key: "Enter", body: [{ type: "text", value: "validé" }] },
    { type: "event-click", body: [{ type: "variable", value: "clicked", initial: "true" }] },
  ];
  const handlers = getEditorEventHandlers(blocks);
  assert.equal(handlers.length, 2);
  assert.equal(handlers[0].type, "event-key-down");
  assert.deepEqual(handlers[0].blocks, [{ type: "log", value: "validé" }]);
  assert.deepEqual(convertEditorBlocks(blocks).warnings, []);
});

test("reports unsupported blocks inside an event script", () => {
  const handlers = getEditorEventHandlers([
    { type: "event-click", body: [{ type: "multiplayer", label: "Multijoueur" }] },
  ]);
  assert.equal(handlers[0].warnings.length, 1);
});


test("converts sprite movement and rotation editor blocks", async () => {
  const result = await runEditorProject([
    { type: "sprite-create", name: "joueur", appearance: "🚀", x: "10", y: "20" },
    { type: "move-sprite", name: "joueur", distance: "25" },
    { type: "turn-sprite", name: "joueur", degrees: "90" },
  ]);
  assert.equal(result.sprites.joueur.x, 35);
  assert.equal(result.sprites.joueur.y, 20);
  assert.equal(result.sprites.joueur.direction, 90);
  assert.equal(result.warnings.length, 0);
});

test("converts touch and pointer event declarations", () => {
  const handlers = getEditorEventHandlers([
    { type: "event-pointer-down", body: [{ type: "move-sprite", name: "joueur", distance: "5" }] },
    { type: "event-pointer-up", body: [] },
  ]);
  assert.equal(handlers.length, 2);
  assert.equal(handlers[0].blocks[0].type, "move-sprite");
});


test("converts sprite costume and animation blocks", async () => {
  const converted = convertEditorBlocks([
    { type: "sprite-create", name: "hero", appearance: "a", costumes: ["a", "b"], costumeDurations: [90, 160] },
    { type: "set-sprite-costume", name: "hero", index: "1" },
    { type: "next-sprite-costume", name: "hero" },
    { type: "animate-sprite", name: "hero", duration: "80", loops: "2" },
  ]);
  assert.deepEqual(converted.blocks, [
    { type: "sprite-create", name: "hero", x: 80, y: 80, appearance: "a", costumes: ["a", "b"], radius: 20, costumeDurations: [90, 160] },
    { type: "set-sprite-costume", name: "hero", index: 1 },
    { type: "next-sprite-costume", name: "hero" },
    { type: "animate-sprite", name: "hero", duration: 80, loops: 2 },
  ]);
  assert.equal(converted.warnings.length, 0);
});

test("rejects invalid per-costume animation durations", () => {
  assert.throws(() => convertEditorBlocks([{ type: "sprite-create", name: "hero", costumes: ["a", "b"], costumeDurations: [30, 100] }]), /durée de costume/);
  assert.throws(() => convertEditorBlocks([{ type: "sprite-create", name: "hero", costumes: ["a", "b"], costumeDurations: [100] }]), /durée de costume/);
});

test("converts and validates sprite keyframe tween blocks", () => {
  const converted = convertEditorBlocks([{ type: "tween-sprite", name: "hero", x: 240, y: 120, width: 90, degrees: 180, duration: 600, easing: "ease-in-out" }]);
  assert.deepEqual(converted.blocks, [{ type: "tween-sprite", name: "hero", duration: 600, easing: "ease-in-out", x: 240, y: 120, width: 90, degrees: 180 }]);
  assert.throws(() => convertEditorBlocks([{ type: "tween-sprite", name: "hero", duration: 600, easing: "bounce", x: 20 }]), /paramètres d’image clé invalides/);
  assert.throws(() => convertEditorBlocks([{ type: "tween-sprite", name: "hero", duration: 600 }]), /paramètres d’image clé invalides/);
});

test("converts ordered multi-keyframe sprite animation sequences", () => {
  const converted = convertEditorBlocks([{ type: "tween-sprite", name: "hero", keyframes: [
    { x: "100", y: "80", duration: "400", easing: "linear" },
    { x: "220", degrees: "180", duration: "700", easing: "ease-in-out" },
  ] }]);
  assert.deepEqual(converted.blocks, [
    { type: "tween-sprite", name: "hero", duration: 400, easing: "linear", x: 100, y: 80 },
    { type: "tween-sprite", name: "hero", duration: 700, easing: "ease-in-out", x: 220, degrees: 180 },
  ]);
  assert.throws(() => convertEditorBlocks([{ type: "tween-sprite", name: "hero", keyframes: [] }]), /1 à 30 images clés/);
  assert.throws(() => convertEditorBlocks([{ type: "tween-sprite", name: "hero", keyframes: Array.from({ length: 31 }, () => ({ x: 1, duration: 100 })) }]), /1 à 30 images clés/);
  assert.throws(() => convertEditorBlocks([{ type: "tween-sprite", name: "hero", keyframes: [{ duration: 100 }] }]), /paramètres d’image clé invalides/);
});

test("rejects invalid sprite costume indexes and animation cycles", () => {
  assert.throws(() => convertEditorBlocks([{ type: "set-sprite-costume", name: "hero", index: "-1" }]), /index de costume invalide/);
  assert.throws(() => convertEditorBlocks([{ type: "animate-sprite", name: "hero", duration: "20", loops: "2" }]), /durée d’image invalide/);
  assert.throws(() => convertEditorBlocks([{ type: "animate-sprite", name: "hero", duration: "100", loops: "101" }]), /nombre de cycles invalide/);
});


test("converts scene creation, switching and background blocks", async () => {
  const converted = convertEditorBlocks([
    { type: "scene-create", name: "Forêt", background: "#aaddaa" },
    { type: "scene-switch", name: "Scène 1" },
    { type: "scene-set-background", background: "#112233" },
  ]);
  assert.deepEqual(converted.blocks, [
    { type: "scene-create", name: "Forêt", background: "#aaddaa" },
    { type: "scene-switch", name: "Scène 1" },
    { type: "scene-set-background", background: "#112233" },
  ]);
  const result = await runEditorProject([
    { type: "scene-create", name: "Forêt", background: "#aaddaa" },
    { type: "scene-set-background", background: "#225522" },
    { type: "scene-switch", name: "Scène 1" },
  ]);
  assert.equal(result.activeSceneId, "scene-1");
  assert.equal(result.scenes["Forêt"].background, "#225522");
});

test("rejects scene blocks without required names or backgrounds", () => {
  assert.throws(() => convertEditorBlocks([{ type: "scene-create", name: " " }]), /nom de scène manquant/);
  assert.throws(() => convertEditorBlocks([{ type: "scene-switch", name: "" }]), /nom de scène manquant/);
  assert.throws(() => convertEditorBlocks([{ type: "scene-set-background", background: "" }]), /arrière-plan manquant/);
});


test("converts collision branches and sprite boundary blocks", async () => {
  const converted = convertEditorBlocks([
    { type: "if-sprite-touching", name: "joueur", other: "piece", then: [{ type: "variable", value: "score", initial: "1" }], else: [{ type: "text", value: "pas de contact" }] },
    { type: "keep-sprite-in-bounds", name: "joueur", minX: "5", maxX: "300", minY: "10", maxY: "200" },
  ]);
  assert.deepEqual(converted.blocks, [
    { type: "if-sprite-touching", name: "joueur", other: "piece", then: [{ type: "set-variable", name: "score", value: 1 }], else: [{ type: "log", value: "pas de contact" }] },
    { type: "keep-sprite-in-bounds", name: "joueur", minX: 5, maxX: 300, minY: 10, maxY: 200 },
  ]);
  assert.equal(converted.warnings.length, 0);
});

test("rejects invalid collision targets and boundary values", () => {
  assert.throws(() => convertEditorBlocks([{ type: "if-sprite-touching", name: "joueur", other: "joueur" }]), /deux objets différents/);
  assert.throws(() => convertEditorBlocks([{ type: "keep-sprite-in-bounds", name: "joueur", minX: "30", maxX: "10" }]), /limites du terrain invalides/);
});


test("converts and runs physics, jump and bounded time-step blocks", async () => {
  const converted = convertEditorBlocks([
    { type: "enable-sprite-physics", name: "hero", vx: "10", vy: "0", gravity: "900", bounce: "0.25" },
    { type: "physics-step", name: "hero", deltaMs: "16.67", minX: "0", maxX: "300", minY: "0", maxY: "200" },
    { type: "jump-sprite", name: "hero", force: "420" },
  ]);
  assert.deepEqual(converted.blocks, [
    { type: "enable-sprite-physics", name: "hero", vx: 10, vy: 0, gravity: 900, bounce: 0.25 },
    { type: "physics-step", name: "hero", deltaMs: 16.67, minX: 0, maxX: 300, minY: 0, maxY: 200 },
    { type: "jump-sprite", name: "hero", force: 420 },
  ]);
  const result = await runEditorProject([
    { type: "sprite-create", name: "hero", x: "100", y: "389" },
    { type: "enable-sprite-physics", name: "hero", gravity: "1000", bounce: "0" },
    { type: "physics-step", name: "hero", deltaMs: "100", minX: "0", maxX: "300", minY: "0", maxY: "400" },
    { type: "jump-sprite", name: "hero", force: "300" },
    { type: "physics-step", name: "hero", deltaMs: "100", minX: "0", maxX: "300", minY: "0", maxY: "400" },
  ]);
  assert.equal(result.sprites.hero.physics.vy, -200);
  assert.equal(result.sprites.hero.physics.grounded, false);
  assert.equal(result.warnings.length, 0);
});

test("rejects invalid editor physics settings", () => {
  assert.throws(() => convertEditorBlocks([{ type: "enable-sprite-physics", name: "hero", gravity: "-10" }]), /paramètres physiques invalides/);
  assert.throws(() => convertEditorBlocks([{ type: "physics-step", name: "hero", deltaMs: "0" }]), /pas de temps ou limites physiques invalides/);
  assert.throws(() => convertEditorBlocks([{ type: "jump-sprite", name: "hero", force: "0" }]), /force de saut invalide/);
});


test("converts platform, grounded condition and horizontal speed blocks", async () => {
  const converted = convertEditorBlocks([
    { type: "platform-create", name: "sol", x: "20", y: "300", width: "240", height: "16" },
    { type: "if-sprite-grounded", name: "hero", then: [{ type: "text", value: "au sol" }], else: [{ type: "text", value: "en l'air" }] },
    { type: "set-sprite-horizontal-speed", name: "hero", speed: "-180" },
  ]);
  assert.deepEqual(converted.blocks, [
    { type: "platform-create", name: "sol", x: 20, y: 300, width: 240, height: 16 },
    { type: "if-sprite-grounded", name: "hero", then: [{ type: "log", value: "au sol" }], else: [{ type: "log", value: "en l'air" }] },
    { type: "set-sprite-horizontal-speed", name: "hero", speed: -180 },
  ]);
  const result = await runEditorProject([
    { type: "platform-create", name: "sol", x: "20", y: "300", width: "240", height: "16" },
    { type: "if-sprite-grounded", name: "hero", then: [{ type: "text", value: "au sol" }] },
    { type: "set-sprite-horizontal-speed", name: "hero", speed: "-180" },
  ], {
    sprites: { hero: { name: "hero", x: 80, y: 280, radius: 10, sceneId: "scene-1", physics: { vx: 0, vy: 0, gravity: 900, bounce: 0, grounded: true } } },
  });
  assert.equal(result.platforms.sol.width, 240);
  assert.equal(result.sprites.hero.physics.vx, -180);
  assert.deepEqual(result.output, ["au sol"]);
  assert.equal(result.warnings.length, 0);
});

test("rejects invalid platform geometry and grounded block names", () => {
  assert.throws(() => convertEditorBlocks([{ type: "platform-create", name: "sol", width: "0" }]), /paramètres de plateforme invalides/);
  assert.throws(() => convertEditorBlocks([{ type: "if-sprite-grounded", name: "" }]), /nom d’objet manquant/);
  assert.throws(() => convertEditorBlocks([{ type: "set-sprite-horizontal-speed", name: "hero", speed: "12000" }]), /vitesse horizontale invalide/);
});


test("converts dynamic sprite creation, deletion and cloning blocks", () => {
  const converted = convertEditorBlocks([
    { type: "sprite-create", name: "gem", x: "25", y: "40", radius: "12" },
    { type: "sprite-clone", name: "hero", cloneName: "hero-copy", offsetX: "-10", offsetY: "15" },
    { type: "sprite-delete", name: "gem" },
  ]);
  assert.deepEqual(converted.blocks, [
    { type: "sprite-create", name: "gem", x: 25, y: 40, appearance: "⭐", costumes: [], radius: 12 },
    { type: "sprite-clone", name: "hero", cloneName: "hero-copy", offsetX: -10, offsetY: 15 },
    { type: "sprite-delete", name: "gem" },
  ]);
  assert.equal(converted.warnings.length, 0);
});

test("rejects invalid dynamic sprite parameters", () => {
  assert.throws(() => convertEditorBlocks([{ type: "sprite-create", name: " ", x: "NaN" }]), /nom, position ou rayon/);
  assert.throws(() => convertEditorBlocks([{ type: "sprite-clone", name: "hero", offsetX: "oops" }]), /paramètres de clonage invalides/);
  assert.throws(() => convertEditorBlocks([{ type: "sprite-delete", name: " " }]), /nom d’objet manquant/);
});


test("converts sound and background music blocks with validated sources and volume", () => {
  const converted = convertEditorBlocks([
    { type: "audio-play", name: "clic", src: "assets/clic.mp3", volume: "0.8", loop: true, timelineStartMs: "350", timelineDurationMs: "900" },
    { type: "audio-stop", name: "clic" },
    { type: "audio-volume", channel: "music", volume: "0.4" },
    { type: "music-play", src: "https://cdn.example.org/theme.ogg", volume: "0.5" },
    { type: "music-stop" },
  ]);
  assert.deepEqual(converted.blocks, [
    { type: "audio-play", name: "clic", src: "assets/clic.mp3", volume: 0.8, loop: true, timelineStartMs: 350, timelineDurationMs: 900 },
    { type: "audio-stop", name: "clic" },
    { type: "audio-volume", channel: "music", name: "son", volume: 0.4 },
    { type: "music-play", name: "music", src: "https://cdn.example.org/theme.ogg", volume: 0.5, loop: true },
    { type: "music-stop" },
  ]);
  assert.equal(converted.warnings.length, 0);
});

test("rejects unsafe audio sources and out-of-range volume values", () => {
  assert.throws(() => convertEditorBlocks([{ type: "audio-play", src: "javascript:alert(1)" }]), /URL HTTP\(S\) ou un chemin audio relatif/);
  assert.throws(() => convertEditorBlocks([{ type: "music-play", src: "../private.mp3" }]), /URL HTTP\(S\) ou un chemin audio relatif/);
  assert.throws(() => convertEditorBlocks([{ type: "audio-play", src: "sound.mp3", volume: "1.5" }]), /volume doit être compris/);
  assert.throws(() => convertEditorBlocks([{ type: "audio-play", src: "sound.mp3", timelineStartMs: "-1" }]), /début de piste audio invalide/);
  assert.throws(() => convertEditorBlocks([{ type: "audio-play", src: "sound.mp3", timelineDurationMs: "20" }]), /durée de piste audio invalide/);
});


test("converts image source, image size and sprite visibility blocks", () => {
  const converted = convertEditorBlocks([
    { type: "set-sprite-image", name: "hero", src: "assets/hero.webp" },
    { type: "set-sprite-size", name: "hero", width: "128", height: "96" },
    { type: "hide-sprite", name: "hero" },
    { type: "show-sprite", name: "hero" },
  ]);
  assert.deepEqual(converted.blocks, [
    { type: "set-sprite-image", name: "hero", src: "assets/hero.webp" },
    { type: "set-sprite-size", name: "hero", width: 128, height: 96 },
    { type: "hide-sprite", name: "hero" },
    { type: "show-sprite", name: "hero" },
  ]);
  assert.equal(converted.warnings.length, 0);
});

test("accepts imported raster data images and rejects unsafe image sources and sizes", () => {
  const data = "data:image/png;base64,aGVsbG8=";
  assert.equal(convertEditorBlocks([{ type: "set-sprite-image", name: "hero", src: data }]).blocks[0].src, data);
  assert.throws(() => convertEditorBlocks([{ type: "set-sprite-image", name: "hero", src: "javascript:alert(1)" }]), /image invalide/);
  assert.throws(() => convertEditorBlocks([{ type: "set-sprite-image", name: "hero", src: "../private.png" }]), /image invalide/);
  assert.throws(() => convertEditorBlocks([{ type: "set-sprite-size", name: "hero", width: "0", height: "40" }]), /dimensions d’image invalides/);
  assert.throws(() => convertEditorBlocks([{ type: "hide-sprite", name: " " }]), /nom d’objet manquant/);
});


test("converts video playback controls and validates sources and volume", () => {
  const converted = convertEditorBlocks([
    { type: "video-play", name: "intro", src: "media/intro.mp4", volume: "0.8", loop: true, controls: false, timelineStartMs: "1250", timelineDurationMs: "4800" },
    { type: "video-pause", name: "intro" },
    { type: "video-resume", name: "intro" },
    { type: "video-volume", name: "intro", volume: "0.4" },
    { type: "video-stop", name: "intro" },
  ]);
  assert.deepEqual(converted.blocks, [
    { type: "video-play", name: "intro", src: "media/intro.mp4", volume: 0.8, loop: true, controls: false, timelineStartMs: 1250, timelineDurationMs: 4800 },
    { type: "video-pause", name: "intro" },
    { type: "video-resume", name: "intro" },
    { type: "video-volume", name: "intro", volume: 0.4 },
    { type: "video-stop", name: "intro" },
  ]);
  assert.equal(converted.warnings.length, 0);
  const data = "data:video/mp4;base64,AAAA";
  assert.equal(convertEditorBlocks([{ type: "video-play", src: data }]).blocks[0].src, data);
  assert.throws(() => convertEditorBlocks([{ type: "video-play", src: "javascript:alert(1)" }]), /URL HTTP\(S\) ou un chemin vidéo relatif/);
  assert.throws(() => convertEditorBlocks([{ type: "video-play", src: "../private.mp4" }]), /URL HTTP\(S\) ou un chemin vidéo relatif/);
  assert.throws(() => convertEditorBlocks([{ type: "video-play", src: "clip.mp4", volume: "2" }]), /volume vidéo doit être compris/);
  assert.throws(() => convertEditorBlocks([{ type: "video-play", src: "clip.mp4", timelineStartMs: "-1" }]), /début de piste vidéo invalide/);
  assert.throws(() => convertEditorBlocks([{ type: "video-play", src: "clip.mp4", timelineDurationMs: "20" }]), /durée de piste vidéo invalide/);
});


test("converts API request and JSON extraction blocks for execution", async () => {
  const converted = convertEditorBlocks([
    { type: "api-request", url: "https://api.example.test/items", method: "GET", headers: '{"Accept":"application/json"}', responseVariable: "response", statusVariable: "status", errorVariable: "error" },
    { type: "api-json-value", sourceVariable: "response", path: "data.name", targetVariable: "name" },
  ]);
  assert.deepEqual(converted.blocks, [
    { type: "api-request", url: "https://api.example.test/items", method: "GET", headers: { Accept: "application/json" }, body: "", responseVariable: "response", statusVariable: "status", errorVariable: "error" },
    { type: "api-json-value", sourceVariable: "response", targetVariable: "name", path: "data.name" },
  ]);
  const result = await runEditorProject([
    { type: "api-request", url: "https://api.example.test", method: "GET", headers: "{}", responseVariable: "response" },
    { type: "api-json-value", sourceVariable: "response", path: "title", targetVariable: "title" },
  ], { fetch: async () => ({ ok: true, status: 200, text: async () => '{"title":"Hello"}' }) });
  assert.equal(result.variables.title, "Hello");
  assert.throws(() => convertEditorBlocks([{ type: "api-request", url: "javascript:alert(1)", responseVariable: "data" }]), /URL HTTP\(S\)/);
  assert.throws(() => convertEditorBlocks([{ type: "api-request", url: "https://api.example.test", headers: '{"Authorization":"Bearer secret"}', responseVariable: "data" }]), /en-têtes invalides/);
  assert.throws(() => convertEditorBlocks([{ type: "api-json-value", sourceVariable: "data", path: "__proto__.x", targetVariable: "x" }]), /chemin JSON invalide ou interdit/);
});


test("converts navigation and scrolling editor blocks", async () => {
  const converted = convertEditorBlocks([
    { type: "scroll-page", destination: "position", y: "120", behavior: "instant" },
    { type: "scroll-to-element", elementId: "footer", align: "end" },
    { type: "open-url", url: "https://example.com", target: "same" },
    { type: "navigate-url", url: "https://example.org" },
    { type: "get-current-url", targetVariable: "currentUrl" },
    { type: "get-url-parameter", parameter: "ref", targetVariable: "refValue" },
  ]);
  assert.equal(converted.warnings.length, 0);
  assert.deepEqual(converted.blocks[0], { type: "scroll-page", destination: "position", y: 120, behavior: "instant" });
  const calls = [];
  const result = await runEditorProject([
    { type: "get-current-url", targetVariable: "currentUrl" },
    { type: "get-url-parameter", parameter: "ref", targetVariable: "refValue" },
    { type: "open-url", url: "https://example.com", target: "same" },
  ], { currentUrl: "https://site.test/?ref=abc", onOpenUrl: (...args) => calls.push(args) });
  assert.equal(result.variables.currentUrl, "https://site.test/?ref=abc");
  assert.equal(result.variables.refValue, "abc");
  assert.deepEqual(calls, [["https://example.com/", "same"]]);
});

test("rejects javascript URLs in navigation editor blocks", () => {
  assert.throws(() => convertEditorBlocks([{ type: "navigate-url", url: "javascript:alert(1)" }]), /HTTP\(S\)/);
});

test("converts local media picker blocks and validates target variable and kind", async () => {
  const converted = convertEditorBlocks([{ type: "media-input", value: "photo", mediaKind: "image" }]);
  assert.deepEqual(converted.blocks, [{ type: "media-input", name: "photo", mediaKind: "image" }]);
  assert.equal(converted.warnings.length, 0);
  const result = await runEditorProject([{ type: "media-input", value: "videoData", mediaKind: "video" }], {
    mediaInput: async () => ({ dataUrl: "data:video/mp4;base64,AAAA", name: "clip.mp4", type: "video/mp4", size: 4 }),
  });
  assert.equal(result.variables.videoDataType, "video/mp4");
  assert.equal(result.variables.videoDataName, "clip.mp4");
});

test("converts JSON value, keys, array and stringify blocks", async () => {
  const result = await runEditorProject([
    { type: "api-json-value", sourceVariable: "apiResponse", path: "records[0].title", targetVariable: "firstTitle" },
    { type: "api-json-keys", sourceVariable: "apiResponse", path: "meta", targetList: "metaKeys" },
    { type: "api-json-to-list", sourceVariable: "apiResponse", path: "records", targetList: "records" },
    { type: "api-json-stringify", sourceVariable: "apiResponse", path: "meta", targetVariable: "metaText" },
    { type: "api-json-display", sourceVariable: "apiResponse", path: "meta" },
  ], { variables: { apiResponse: { records: [{ title: "Motamii" }], meta: { page: 1, total: 3 } } } });
  assert.equal(result.variables.firstTitle, "Motamii");
  assert.deepEqual(result.lists.metaKeys, ["page", "total"]);
  assert.deepEqual(result.lists.records, [{ title: "Motamii" }]);
  assert.equal(result.variables.metaText, '{\n  "page": 1,\n  "total": 3\n}');
  assert.deepEqual(result.output, ['{\n  "page": 1,\n  "total": 3\n}']);
});

test("rejects unsafe JSON paths in editor blocks", () => {
  assert.throws(() => convertEditorBlocks([
    { type: "api-json-value", sourceVariable: "apiResponse", path: "constructor.prototype", targetVariable: "out" },
  ]), /chemin JSON invalide ou interdit/);
});


test("validates data table and card blocks without treating them as sequential logic", () => {
  const result = convertEditorBlocks([
    { type: "list-create", value: "users" },
    { type: "data-table", sourceList: "users", fields: "name=Nom,email=E-mail" },
    { type: "data-cards", sourceList: "users", fields: "name=Nom", titleField: "name" },
  ]);
  assert.deepEqual(result.blocks, [{ type: "list-create", name: "users" }]);
  assert.equal(result.warnings.length, 0);
  assert.throws(() => convertEditorBlocks([{ type: "data-table", sourceList: "invalid list", fields: "name=Nom" }]), /Nom de liste invalide/);
});

test("supports masked password keyboard input without numeric conversion", async () => {
  let receivedKind = "";
  const result = await runEditorProject([{ type: "text-input", value: "password", prompt: "Mot de passe", inputKind: "password" }], {
    input: async (_prompt, details) => { receivedKind = details.kind; return "private-value"; },
  });
  assert.equal(receivedKind, "password");
  assert.equal(result.variables.password, "private-value");
});

test("converts the authenticated email change block", () => {
  const converted = convertEditorBlocks([{ type: "auth-update-email", email: "$newEmail", statusVariable: "emailStatus" }]);
  assert.deepEqual(converted.blocks, [{ type: "auth-update-email", email: { kind: "variable", name: "newEmail" }, statusVariable: "emailStatus" }]);
  assert.throws(() => convertEditorBlocks([{ type: "auth-update-email", email: "", statusVariable: "emailStatus" }]), /adresse e-mail/);
});

test("converts and runs the fictional phone number generator", async () => {
  const result = await runEditorProject([{ type: "generate-phone-number", value: "telephoneTest" }], {
    random: () => 0.4,
  });
  assert.equal(result.variables.telephoneTest, "+999 444 444 444");
  assert.throws(() => convertEditorBlocks([{ type: "generate-phone-number", value: "" }]), /nom de variable de numéro/);
});


test("converts and runs the email address format validation block", async () => {
  const result = await runEditorProject([
    { type: "validate-email", value: "isValid", address: "$candidate" },
  ], { variables: { candidate: "hello@example.com" } });
  assert.equal(result.variables.isValid, true);
  const invalid = await runEditorProject([
    { type: "validate-email", value: "isValid", address: "bad-address" },
  ]);
  assert.equal(invalid.variables.isValid, false);
  assert.throws(() => convertEditorBlocks([{ type: "validate-email", value: "", address: "x@y.fr" }]), /adresse e-mail/);
});


test("converts cloud write, read and delete blocks and validates their configuration", () => {
  const converted = convertEditorBlocks([
    { type: "cloud-variable", appId: "game-one", key: "score", data: "12" },
    { type: "cloud-read", appId: "game-one", key: "score", targetVariable: "scoreFromCloud" },
    { type: "cloud-delete", appId: "game-one", key: "score" },
  ]);
  assert.deepEqual(converted.blocks.map((block) => block.type), ["cloud-variable", "cloud-read", "cloud-delete"]);
  assert.equal(converted.blocks[0].data, 12);
  const unicodeName = convertEditorBlocks([{ type: "cloud-read", appId: "game-one", key: "score", targetVariable: "résultat" }]);
  assert.equal(unicodeName.blocks[0].targetVariable, "résultat");
  assert.throws(() => convertEditorBlocks([{ type: "cloud-read", appId: "", key: "x", targetVariable: "value" }]), /paramètres de lecture cloud invalides/);
});

test("cloud write blocks resolve variable references", async () => {
  let saved;
  const result = await runEditorProject([
    { type: "variable", value: "score", initial: "27" },
    { type: "cloud-variable", appId: "game-one", key: "score", data: "$score" },
  ], { auth: { setCloudVariable: async (...args) => { saved = args; } } });
  assert.deepEqual(saved, ["game-one", "score", 27]);
  assert.equal(result.variables.cloudStatus, "saved");
});


test("converts multiplayer room creation, joining and leaving blocks", () => {
  const converted = convertEditorBlocks([
    { type: "room-create", appId: "game-one", roomName: "Partie test", maxPlayers: "4" },
    { type: "room-join", roomCode: "$inviteCode" },
    { type: "room-leave", roomId: "$currentRoom" },
  ]);
  assert.deepEqual(converted.blocks, [
    { type: "room-create", appId: "game-one", roomName: "Partie test", maxPlayers: 4, roomVariable: "gameRoom", codeVariable: "roomCode", statusVariable: "roomStatus" },
    { type: "room-join", roomCode: { kind: "variable", name: "inviteCode" }, roomVariable: "gameRoom", statusVariable: "roomStatus" },
    { type: "room-leave", roomId: { kind: "variable", name: "currentRoom" }, statusVariable: "roomStatus" },
  ]);
  assert.throws(() => convertEditorBlocks([{ type: "room-create", appId: "game", maxPlayers: "99" }]), /paramètres de création de salon invalides/);
});


test("converts realtime multiplayer player and event blocks", () => {
  const converted = convertEditorBlocks([
    { type: "room-get-players", roomId: "$gameRoom", playersVariable: "participants" },
    { type: "room-send-event", roomId: "$gameRoom", eventName: "score-updated", payload: '{"score":12}' },
    { type: "room-listen", roomId: "$gameRoom", eventVariable: "incoming", playersVariable: "participants" },
  ]);
  assert.equal(converted.blocks[0].type, "room-get-players");
  assert.deepEqual(converted.blocks[0].roomId, { kind: "variable", name: "gameRoom" });
  assert.equal(converted.blocks[0].playersVariable, "participants");
  assert.equal(converted.blocks[1].type, "room-send-event");
  assert.equal(converted.blocks[1].eventName, "score-updated");
  assert.equal(converted.blocks[2].type, "room-listen");
  assert.throws(() => convertEditorBlocks([{ type: "room-send-event", roomId: "$gameRoom", eventName: "invalid event", payload: "{}" }]), /paramètres d’événement invalides/);
  assert.throws(() => convertEditorBlocks([{ type: "room-send-event", roomId: "$gameRoom", eventName: "ok", payload: "not-json" }]), /paramètres d’événement invalides/);
});


test("converts the online presence output of the room listener", () => {
  const converted = convertEditorBlocks([
    { type: "room-listen", roomId: "$gameRoom", presenceVariable: "joueursEnLigne" },
  ]);
  assert.equal(converted.blocks[0].presenceVariable, "joueursEnLigne");
});


test("converts multiplayer game state synchronization block", () => {
  const converted = convertEditorBlocks([
    { type: "room-sync-state", roomId: "$gameRoom", state: "$gameState", statusVariable: "etatReseau" },
    { type: "room-listen", roomId: "$gameRoom", stateVariable: "etatDistant" },
  ]);
  assert.equal(converted.blocks[0].type, "room-sync-state");
  assert.deepEqual(converted.blocks[0].roomId, { kind: "variable", name: "gameRoom" });
  assert.deepEqual(converted.blocks[0].state, { kind: "variable", name: "gameState" });
  assert.equal(converted.blocks[0].statusVariable, "etatReseau");
  assert.equal(converted.blocks[1].stateVariable, "etatDistant");
});


test("converts and validates continuous multiplayer sync interval", () => {
  const converted = convertEditorBlocks([
    { type: "room-sync-state", roomId: "$gameRoom", state: "$gameState", intervalMs: 250 },
  ]);
  assert.equal(converted.blocks[0].intervalMs, 250);
  assert.throws(() => convertEditorBlocks([
    { type: "room-sync-state", roomId: "$gameRoom", state: "$gameState", intervalMs: 20 },
  ]), /paramètres de synchronisation invalides/);
});


test("converts and runs an AI generation block with a configured backend", async () => {
  const result = await runEditorProject([
    { type: "ai-generate", endpoint: "https://ai.example.test/generate", prompt: "Donne une idée", responseVariable: "idea", statusVariable: "aiStatus", errorVariable: "aiError", temperature: "0.5" },
  ], {
    fetch: async (_url, init) => {
      const body = JSON.parse(init.body);
      assert.equal(body.prompt, "Donne une idée");
      assert.equal(body.temperature, 0.5);
      return { ok: true, status: 200, text: async () => JSON.stringify({ output: "Un jeu de labyrinthe" }) };
    },
  });
  assert.equal(result.variables.idea, "Un jeu de labyrinthe");
  assert.equal(result.variables.aiStatus, "success");
  assert.equal(result.warnings.length, 0);
});

test("converts the dedicated AI summarization block to a configured AI request", async () => {
  let requestBody;
  const result = await runEditorProject([
    { type: "variable", value: "texte", initial: "Motamii est un éditeur visuel en blocs." },
    { type: "ai-summarize", endpoint: "https://ai.example.test/generate", prompt: "$texte", responseVariable: "resume" },
  ], {
    fetch: async (_url, init) => {
      requestBody = JSON.parse(init.body);
      return { ok: true, status: 200, text: async () => JSON.stringify({ text: "Motamii permet de créer avec des blocs." }) };
    },
  });
  assert.equal(requestBody.prompt, "Motamii est un éditeur visuel en blocs.");
  assert.match(requestBody.systemPrompt, /Résume fidèlement/);
  assert.equal(result.variables.resume, "Motamii permet de créer avec des blocs.");
  assert.equal(result.variables.aiStatus, "success");
});

test("rejects AI blocks without a valid backend URL or output variable", () => {
  assert.throws(() => convertEditorBlocks([
    { type: "ai-generate", endpoint: "file:///private", responseVariable: "answer" },
  ]), /adresse du service IA invalide/);
});


test("preserves validated costume and keyframe timeline offsets during compilation", () => {
  const compiled = convertEditorBlocks([
    { type: "sprite-create", name: "hero", costumes: ["a", "b"], costumeDurations: [100, 120], costumeTimelineStarts: [0, 250] },
    { type: "tween-sprite", name: "hero", keyframes: [
      { x: 100, duration: 200, easing: "linear", timelineStartMs: 300 },
      { y: 80, duration: 250, easing: "ease-out", timelineStartMs: 500 },
    ] },
  ]).blocks;
  assert.deepEqual(compiled[0].costumeTimelineStarts, [0, 250]);
  assert.equal(compiled[1].timelineStartMs, 300);
  assert.equal(compiled[2].timelineStartMs, 500);
});

test("rejects invalid costume and keyframe timeline offsets", () => {
  assert.throws(() => convertEditorBlocks([
    { type: "sprite-create", name: "hero", costumes: ["a", "b"], costumeTimelineStarts: [0, -1] },
  ]), /placement de costume/);
  assert.throws(() => convertEditorBlocks([
    { type: "sprite-create", name: "hero" },
    { type: "tween-sprite", name: "hero", x: 10, duration: 100, timelineStartMs: 700000 },
  ]), /placement d’image clé/);
});

test("registers background-entry handlers with their scene scope", () => {
  const handlers = getEditorEventHandlers([
    {
      type: "event-scene-enter",
      sceneId: "forest",
      body: [{ type: "variable", value: "visits", initial: "1", sceneId: "forest" }],
    },
    { type: "event-click", body: [{ type: "text", value: "clicked" }] },
  ]);
  assert.equal(handlers.length, 2);
  assert.deepEqual(handlers[0], {
    type: "event-scene-enter",
    key: "",
    sceneId: "forest",
    spriteName: "",
    blocks: [{ type: "set-variable", name: "visits", value: 1, sceneId: "forest" }],
    warnings: [],
  });
});


test("registers sprite activation handlers with their sprite scope", () => {
  const handlers = getEditorEventHandlers([
    { type: "event-sprite-enter", spriteName: "hero", body: [{ type: "move-sprite", name: "hero", distance: 12 }] },
  ]);
  assert.equal(handlers.length, 1);
  assert.equal(handlers[0].type, "event-sprite-enter");
  assert.equal(handlers[0].spriteName, "hero");
  assert.deepEqual(handlers[0].blocks, [{ type: "move-sprite", name: "hero", distance: 12 }]);
  assert.deepEqual(handlers[0].warnings, []);
});


test("converts sprite scene transfer blocks and validates destination", () => {
  assert.deepEqual(convertEditorBlocks([
    { type: "set-sprite-scene", name: "hero", sceneId: "scene-2" },
  ]).blocks, [{ type: "set-sprite-scene", name: "hero", sceneId: "scene-2" }]);
  assert.throws(() => convertEditorBlocks([
    { type: "set-sprite-scene", name: "hero", sceneId: "" },
  ]), /identifiant de la scène de destination/);
});

test("converts and runs a non-deliverable example email address generator", async () => {
  const values = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8];
  const result = await runEditorProject([
    { type: "generate-email-address", value: "testEmail", prefix: "Alice !!!" },
  ], { random: () => values.shift() });
  assert.equal(result.variables.testEmail, "alice-12345678@example.invalid");
  assert.throws(() => convertEditorBlocks([{ type: "generate-email-address", value: "" }]), /variable d’adresse e-mail/);
});
