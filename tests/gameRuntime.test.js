import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { generateGameProject } from "../src/engine/gameRuntime.js";

const level = {
  format: "motamii-level",
  version: 1,
  worldSize: { width: 1200, height: 800 },
  scenes: {
    start: { id: "start", name: "Départ", background: "#ddeeff" },
    cave: { id: "cave", name: "Grotte", background: "#222222" },
  },
  activeSceneId: "start",
  sprites: {
    hero: {
      name: "hero", sceneId: "start", x: 120, y: 180, direction: 30,
      appearance: "🐱", radius: 22, costumes: ["🐱", "🐯"], costumeIndex: 0,
    },
  },
  platforms: {
    ground: { name: "sol", sceneId: "start", x: 0, y: 400, width: 900, height: 24 },
  },
  controlledSpriteName: "hero",
  camera: { follow: "hero" },
  parallaxPreset: "forest",
};

test("generates standalone game files with scenes, sprites, platforms and camera", () => {
  const result = generateGameProject({ name: "Mon jeu", level });
  assert.deepEqual(Object.keys(result.files).sort(), ["index.html", "main.js", "styles.css"]);
  assert.match(result.files["index.html"], /scene-navigation/);
  assert.match(result.files["index.html"], /Espace pour sauter/);
  assert.match(result.files["index.html"], /game-touch-controls/);
  assert.match(result.files["index.html"], /data-game-key="arrowleft"/);
  assert.match(result.files["index.html"], /data-game-key="arrowright"/);
  assert.match(result.files["index.html"], /data-game-key=" "/);
  assert.match(result.files["styles.css"], /game-touch-controls/);
  assert.match(result.files["main.js"], /querySelectorAll\("\[data-game-key\]"\)/);
  assert.match(result.files["main.js"], /pointerdown/);
  assert.match(result.files["main.js"], /pointercancel/);
  assert.match(result.files["main.js"], /switchScene/);
  assert.match(result.files["main.js"], /game-platform/);
  assert.match(result.files["main.js"], /game-sprite/);
  assert.match(result.files["main.js"], /updateCamera/);
});

test("generated runtime is valid JavaScript and includes keyboard movement, jumping and gravity", () => {
  const { files } = generateGameProject({ level });
  assert.doesNotThrow(() => new vm.Script(files["main.js"]));
  assert.match(files["main.js"], /arrowleft/);
  assert.match(files["main.js"], /arrowright/);
  assert.match(files["main.js"], /jumpSpeed/);
  assert.match(files["main.js"], /physics\.gravity/);
  assert.match(files["main.js"], /crossedTop/);
  assert.match(files["main.js"], /requestAnimationFrame/);
  assert.match(files["main.js"], /physics\.grounded/);
});

test("adds default physics to a selected character without physics settings", () => {
  const withoutPhysics = structuredClone(level);
  withoutPhysics.sprites.hero.physics = undefined;
  const { files } = generateGameProject({ level: withoutPhysics });
  assert.match(files["main.js"], /gravity: 1200/);
  assert.match(files["main.js"], /let controlledPhysics/);
});

test("escapes script-closing content embedded in sprite appearance", () => {
  const unsafe = structuredClone(level);
  unsafe.sprites.hero.appearance = "</script><script>alert(1)</script>";
  const output = generateGameProject({ level: unsafe }).files["main.js"];
  assert.equal(output.includes("</script>"), false);
  assert.equal(output.includes("\\u003c"), true);
  assert.doesNotThrow(() => new vm.Script(output));
});

test("rejects malformed or unsupported level data", () => {
  assert.throws(() => generateGameProject({ level: { format: "wrong", version: 1 } }), /pas un niveau/);
});

test("exported runtime resolves physical sprite overlaps and advances costumes", () => {
  const withSecondSprite = structuredClone(level);
  withSecondSprite.sprites.enemy = {
    name: "enemy", sceneId: "start", x: 180, y: 180, direction: 0,
    appearance: "👾", radius: 24, costumes: ["👾", "🤖"], costumeIndex: 0,
    physics: { vx: -30, vy: 0, gravity: 0, bounce: 0.2, grounded: false },
  };
  const output = generateGameProject({ level: withSecondSprite }).files["main.js"];
  assert.doesNotThrow(() => new vm.Script(output));
  assert.match(output, /minDistance/);
  assert.match(output, /overlap/);
  assert.match(output, /firstPhysics/);
  assert.match(output, /secondPhysics/);
  assert.match(output, /costumeIndex = \(\(sprite\.costumeIndex/);
});


test("exports nested logic blocks and event scripts into the standalone runtime", () => {
  const blocks = [
    { type: "variable", value: "score", initial: "0" },
    { type: "repeat", value: "3", body: [
      { type: "change-variable", value: "score", amount: "2" },
    ] },
    { type: "condition", value: "score >= 6", then: [
      { type: "text", value: "Gagné" },
    ], else: [] },
    { type: "event-key-down", key: "f", body: [
      { type: "change-variable", value: "score", amount: "1" },
    ] },
    { type: "event-click", body: [
      { type: "text", value: "clic" },
    ] },
  ];
  const output = generateGameProject({ level, blocks }).files["main.js"];
  assert.doesNotThrow(() => new vm.Script(output));
  assert.match(output, /const PROGRAM =/);
  assert.match(output, /const EVENTS =/);
  assert.match(output, /event-key-down/);
  assert.match(output, /event-click/);
  assert.match(output, /maxLoopIterations|Limite de répétitions atteinte/);
  assert.match(output, /getVariables/);
});

test("does not execute event trigger blocks as part of the startup script", () => {
  const blocks = [
    { type: "event-key-up", key: "x", body: [{ type: "variable", value: "triggered", initial: "true" }] },
  ];
  const output = generateGameProject({ level, blocks }).files["main.js"];
  assert.doesNotMatch(output.slice(output.indexOf("const PROGRAM"), output.indexOf("const EVENTS")), /event-key-up/);
  assert.match(output, /handler.type !== type/);
});


test("exports sprite movement, rotation, costume changes and timed animations", () => {
  const blocks = [
    { type: "move-sprite", name: "hero", distance: 45 },
    { type: "set-sprite-position", name: "hero", x: 250, y: 310 },
    { type: "turn-sprite", name: "hero", degrees: 90 },
    { type: "set-sprite-direction", name: "hero", degrees: 180 },
    { type: "set-sprite-costume", name: "hero", index: 1 },
    { type: "next-sprite-costume", name: "hero" },
    { type: "animate-sprite", name: "hero", duration: 120, loops: 2 },
    { type: "tween-sprite", name: "hero", x: 300, y: 220, width: 90, degrees: 270, duration: 400, easing: "ease-out", timelineStartMs: 250 },
    { type: "event-click", body: [
      { type: "move-sprite", name: "hero", distance: 10 },
      { type: "next-sprite-costume", name: "hero" },
    ] },
  ];
  const output = generateGameProject({ level, blocks }).files["main.js"];
  assert.doesNotThrow(() => new vm.Script(output));
  assert.match(output, /case "move-sprite"/);
  assert.match(output, /case "set-sprite-position"/);
  assert.match(output, /case "turn-sprite"/);
  assert.match(output, /case "set-sprite-costume"/);
  assert.match(output, /case "animate-sprite"/);
  assert.match(output, /case "tween-sprite"/);
  assert.match(output, /const ease = \(t\)/);
  assert.match(output, /costumeControlled\.add/);
  assert.match(output, /scheduleTimelineTask/);
  assert.match(output, /timelineElapsed/);
  assert.match(output, /timelineStartMs/);
  assert.match(output, /runEvent\("event-click", key\)/);
});

test("exports sprite contact, grounded checks, bounds and physics control blocks", () => {
  const blocks = [
    { type: "enable-sprite-physics", name: "hero", vx: 10, vy: 0, gravity: 900, bounce: 0.4 },
    { type: "set-sprite-horizontal-speed", name: "hero", speed: 160 },
    { type: "jump-sprite", name: "hero", force: 420 },
    { type: "keep-sprite-in-bounds", name: "hero", minX: 0, maxX: 600, minY: 0, maxY: 400 },
    { type: "if-sprite-grounded", name: "hero", then: [{ type: "text", value: "sol" }], else: [] },
    { type: "if-sprite-touching", name: "hero", other: "enemy", then: [{ type: "text", value: "contact" }], else: [] },
    { type: "platform-create", name: "pont", x: 100, y: 350, width: 220, height: 18 },
  ];
  const output = generateGameProject({ level, blocks }).files["main.js"];
  assert.doesNotThrow(() => new vm.Script(output));
  for (const type of ["if-sprite-touching", "if-sprite-grounded", "keep-sprite-in-bounds",
    "enable-sprite-physics", "jump-sprite", "set-sprite-horizontal-speed", "platform-create"]) {
    assert.match(output, new RegExp('case "' + type + '"'));
  }
  assert.match(output, /Math\.hypot\(second\.sprite\.x - first\.sprite\.x/);
  assert.match(output, /entry\.sprite\.physics\.grounded/);
  assert.match(output, /platforms\.set\(name/);
});


test("exports runtime scene creation, switching and background changes", () => {
  const blocks = [
    { type: "scene-create", name: "Bonus", background: "#123456" },
    { type: "scene-switch", name: "Bonus" },
    { type: "scene-set-background", background: "#abcdef" },
  ];
  const output = generateGameProject({ level, blocks }).files["main.js"];
  assert.doesNotThrow(() => new vm.Script(output));
  assert.match(output, /case "scene-create"/);
  assert.match(output, /case "scene-switch"/);
  assert.match(output, /handler\.sceneId !== String\(key \|\| ""\)/);
  assert.match(output, /if \(type === "event-sprite-enter"\) continue/);
  assert.match(output, /runEvent\("event-scene-enter", sceneId\)/);
  assert.match(output, /runSceneSpriteEvents\(sceneId\)/);
  assert.match(output, /runSceneSpriteEvents\(activeSceneId\)/);
  assert.match(output, /switchScene\(activeSceneId\);\s*bindSpriteScriptControls\(\);\s*void \(async \(\) => \{\s*await runEvent\("event-scene-enter", activeSceneId\)/);
  assert.match(output, /case "scene-set-background"/);
  assert.match(output, /runtime-scene-/);
  assert.match(output, /const createScene = \(\) =>/);
  assert.match(output, /scheduleTimelineTask\(block\.timelineStartMs, createScene\)/);
  assert.match(output, /const switchToScene = \(\) =>/);
  assert.match(output, /scheduleTimelineTask\(block\.timelineStartMs, switchToScene\)/);
  assert.match(output, /LEVEL\.scenes\[activeSceneId\]\.background = background/);
  assert.match(output, /switchScene\(scene\.id\)/);
});


test("exports dynamic sprite creation, deletion and cloning blocks", () => {
  const blocks = [
    { type: "sprite-create", name: "bonus", x: 240, y: 180, appearance: "💎", radius: 16, costumes: ["💎", "⭐"], costumeDurations: [75, 210] },
    { type: "sprite-clone", name: "hero", cloneName: "hero-copy", offsetX: 30, offsetY: 15 },
    { type: "sprite-delete", name: "bonus" },
    { type: "event-click", body: [{ type: "sprite-clone", name: "hero", cloneName: "hero-copy" }] },
  ];
  const output = generateGameProject({ level, blocks }).files["main.js"];
  assert.doesNotThrow(() => new vm.Script(output));
  for (const type of ["sprite-create", "sprite-delete", "sprite-clone"]) {
    assert.match(output, new RegExp('case "' + type + '"'));
  }
  assert.match(output, /createSpriteNode\(name, sprite\)/);
  assert.match(output, /costumeDurations: Array\.isArray\(block\.costumeDurations\)/);
  assert.match(output, /createSpriteNode\(cloneName, clone\)/);
  assert.match(output, /LEVEL\.sprites\[name\] = sprite/);
  assert.match(output, /delete LEVEL\.sprites\[name\]/);
  assert.match(output, /JSON\.parse\(JSON\.stringify\(source\.sprite\)\)/);
  assert.match(output, /node\.addEventListener\("pointerdown"/);
});


test("exports synchronized timeline scheduling for sprite and audio clips", () => {
  const blocks = [
    { type: "sprite-create", name: "hero", x: 100, y: 100, appearance: "🐱", costumes: ["🐱", "🐯"], costumeDurations: [120, 180], costumeTimelineStarts: [0, 120] },
    { type: "tween-sprite", name: "hero", x: 260, duration: 500, easing: "ease-in-out", timelineStartMs: 300 },
    { type: "audio-play", name: "click", src: "assets/click.mp3", volume: 0.7, timelineStartMs: 450, timelineDurationMs: 900 },
    { type: "music-play", src: "assets/music.mp3", volume: 0.4, timelineStartMs: 0 },
    { type: "video-play", name: "intro", src: "assets/intro.mp4", volume: 0.8, timelineStartMs: 1200, timelineDurationMs: 4500 },
  ];
  const output = generateGameProject({ level, blocks }).files["main.js"];
  assert.doesNotThrow(() => new vm.Script(output));
  assert.match(output, /let timelineOffsetMs = 0/);
  assert.match(output, /function timelineElapsed\(\)/);
  assert.match(output, /function scheduleTimelineTask/);
  assert.match(output, /const mediaTimelineOffsets = new Map\(\)/);
  assert.match(output, /const mediaTimelineTiming = new WeakMap\(\)/);
  assert.match(output, /function resolveMediaTimeline\(block\)/);
  assert.match(output, /function scheduleMediaBlock\(block/);
  assert.match(output, /function rescheduleTimelineActions\(targetTime\)/);
  assert.match(output, /activeMediaBlocks\.set\(block, block\)/);
  assert.match(output, /activeTimelineTweens\.set\(block, block\)/);
  assert.match(output, /const timelineTweenOrigins = new WeakMap\(\)/);
  assert.match(output, /timelineTweenOrigins\.get\(block\)/);
  assert.match(output, /if \(!activeTimelineTweens\.has\(block\)\)/);
  assert.match(output, /if \(block\.timelineStartMs === undefined \|\| !activeMediaBlocks\.has\(block\)\)/);
  assert.match(output, /rescheduleTimelineActions\(target\)/);
  assert.match(output, /rescheduleTimelineActions\(checkpoint\.atMs\)/);
  assert.match(output, /scheduleTimelineTask\(scheduledStart, \(\) =>/);
  assert.match(output, /costumeTimelineStarts/);
  assert.match(output, /timelineDurationMs/);
  assert.match(output, /seekMs/);
  assert.match(output, /case "video-play":/);
  assert.match(output, /scheduleMediaBlock\(block\)/);
  assert.match(output, /applyVideoAction\(\{ type: "stop", name \}\)/);
  assert.match(output, /await waitForTimelineTasks\(\)/);
  assert.match(output, /game-playback-toggle/);
  assert.match(output, /game-timeline-seek/);
  assert.match(output, /getPlaybackState/);
  assert.match(output, /pause: pauseTimeline/);
  assert.match(output, /resume: resumeTimeline/);
  assert.match(output, /if \(delta > 0 && !timelinePaused\)/);
  assert.match(output, /seek: seekTimeline/);
  assert.match(output, /function seekTimeline/);
  assert.match(output, /function recordRuntimeCheckpoint/);
  assert.match(output, /function restoreRuntimeCheckpoint/);
  assert.match(output, /checkpoint\.atMs > selected\.atMs/);
  assert.match(output, /restoreRuntimeCheckpoint\(checkpoint\)/);
  assert.match(output, /runtimeCheckpoints\.length > 500/);
  assert.match(output, /getCheckpoints/);
  assert.match(output, /let executionSequence = 0/);
  assert.match(output, /const replaySafeBlockTypes = new Set/);
  assert.match(output, /function recordRuntimeCheckpoint\(blockType = null\)/);
  assert.match(output, /replaySafe: blockType === null \|\| replaySafeBlockTypes\.has\(blockType\)/);
  assert.match(output, /recordRuntimeCheckpoint\(block\.type\)/);
  assert.match(output, /getReplayJournal: \(\) => runtimeCheckpoints\s+\.map\(\(checkpoint, index\)/);
  assert.match(output, /replayReason: checkpoint\.replaySafe/);
  assert.match(output, /getReplaySafetySummary/);
  assert.match(output, /canReplayAll: unsafeCount === 0/);
  assert.match(output, /latestUnsafe: latestUnsafe \?/);
  assert.match(output, /blockType, replaySafe/);
  assert.match(output, /restoreCheckpoint/);
  assert.match(output, /game-checkpoint-previous/);
  assert.match(output, /game-checkpoint-next/);
  assert.match(output, /function jumpToCheckpoint\(index\)/);
  assert.match(output, /previousCheckpoint: \(\) =>/);
  assert.match(output, /nextCheckpoint: \(\) =>/);
  assert.match(output, /let activeCheckpointIndex = -1/);
  assert.match(output, /function getCurrentCheckpointIndex\(\)/);
  assert.match(output, /if \(timelinePaused && activeCheckpointIndex >= 0\) return activeCheckpointIndex/);
  assert.match(output, /activeCheckpointIndex = runtimeCheckpoints.length - 1/);
  assert.match(output, /activeCheckpointIndex = runtimeCheckpoints.indexOf\(selected\)/);
  assert.match(output, /activeCheckpointIndex = index/);
  assert.match(output, /jumpToCheckpoint\(currentIndex - 1\)/);
  assert.match(output, /jumpToCheckpoint\(currentIndex \+ 1\)/);
  assert.match(output, /restoreCheckpoint: \(index\) => jumpToCheckpoint\(Number\(index\)\)/);
  assert.match(output, /let timelineGeneration = 0/);
  assert.match(output, /function cancelTimelineTasks/);
  assert.match(output, /cancelTimelineTasks\(\);\s*timelineOffsetMs = target/);
  assert.match(output, /generation === timelineGeneration/);
  assert.match(output, /timelineSleep\(Math\.min\(16, remaining \/ steps\), generation\)/);
  assert.match(output, /async function runScript\(script, lifecycle = null\) \{\s*const generation = timelineGeneration/);
  assert.match(output, /stoppedHere \|\| generation !== timelineGeneration/);
});

test("keeps timeline media and tweens schedulable inside loops and conditions", () => {
  const blocks = [
    { type: "sprite-create", name: "hero", x: 80, y: 80, appearance: "🐱" },
    { type: "repeat", value: 2, body: [
      { type: "tween-sprite", name: "hero", x: 220, duration: 400, timelineStartMs: 100 },
    ] },
    { type: "condition", value: "score == 1", then: [
      { type: "audio-play", name: "success", src: "success.mp3", timelineStartMs: 250, timelineDurationMs: 600 },
    ], else: [
      { type: "video-play", name: "fallback", src: "fallback.mp4", timelineStartMs: 250, timelineDurationMs: 1200 },
    ] },
  ];
  const output = generateGameProject({ level, blocks }).files["main.js"];
  assert.doesNotThrow(() => new vm.Script(output));
  assert.match(output, /case "repeat":/);
  assert.match(output, /case "if": await execute\(testCondition\(block\.condition\) \? block\.then : block\.else \|\| \[\]\)/);
  assert.match(output, /timelineTweenOrigins\.get\(block\)/);
  assert.match(output, /if \(!activeTimelineTweens\.has\(block\)\)/);
  assert.match(output, /rescheduleTimelineActions\(target\)/);
  assert.match(output, /rescheduleTimelineActions\(checkpoint\.atMs\)/);
});

test("exports sound effects and background music controls", () => {
  const blocks = [
    { type: "audio-play", name: "clic", src: "assets/clic.mp3", volume: 0.8 },
    { type: "audio-stop", name: "clic" },
    { type: "audio-volume", channel: "music", volume: 0.4 },
    { type: "music-play", src: "assets/theme.ogg", volume: 0.5 },
    { type: "music-stop" },
  ];
  const output = generateGameProject({ level, blocks }).files["main.js"];
  assert.doesNotThrow(() => new vm.Script(output));
  for (const type of ["audio-play", "audio-stop", "audio-volume", "music-play", "music-stop"]) {
    assert.match(output, new RegExp('case "' + type + '"'));
  }
  assert.match(output, /new Audio\(action\.src\)/);
  assert.match(output, /audioPlayers\.set\(key, player\)/);
  assert.match(output, /player\.pause\(\)/);
  assert.match(output, /player\.volume/);
  assert.match(output, /loop: channel === "music" \|\| block\.loop/);
});


test("exports image appearance, resizing and visibility blocks", () => {
  const blocks = [
    { type: "set-sprite-image", name: "hero", src: "assets/hero.webp" },
    { type: "set-sprite-size", name: "hero", width: 128, height: 96 },
    { type: "hide-sprite", name: "hero" },
    { type: "show-sprite", name: "hero" },
  ];
  const output = generateGameProject({ level, blocks }).files["main.js"];
  assert.doesNotThrow(() => new vm.Script(output));
  for (const type of ["set-sprite-image", "set-sprite-size", "hide-sprite", "show-sprite"]) {
    assert.match(output, new RegExp('case "' + type + '"'));
  }
  assert.match(output, /entry\.sprite\.appearance = src/);
  assert.match(output, /entry\.sprite\.width = width/);
  assert.match(output, /entry\.sprite\.visible = block\.type === "show-sprite"/);
  assert.match(output, /node\.hidden = sprite\.visible === false/);
  assert.match(output, /appearance\.startsWith\("data:image\/"\)/);
});


test("exports AI generation and summary blocks with response and error variables", () => {
  const blocks = [
    { type: "ai-generate", endpoint: "https://example.test/ai", prompt: "Bonjour", model: "default", temperature: 0.4, responseVariable: "answer", statusVariable: "status", errorVariable: "error" },
    { type: "ai-summarize", endpoint: "https://example.test/ai", prompt: "Texte à résumer", responseVariable: "summary" },
  ];
  const output = generateGameProject({ level, blocks }).files["main.js"];
  assert.doesNotThrow(() => new vm.Script(output));
  assert.match(output, /case "ai-generate":\s*case "ai-summarize"/);
  assert.match(output, /block\.type === "ai-summarize" \? "Résume fidèlement le texte fourni/);
  assert.match(output, /await fetch\(parsed\.href/);
  assert.match(output, /Authorization: "Bearer " \+ authSession\.access_token/);
  assert.match(output, /systemPrompt: String\(block\.systemPrompt \|\| \(block\.type === "ai-summarize"/);
  assert.match(output, /variables\[responseVariable\] = answer\.slice\(0, 50000\)/);
  assert.match(output, /variables\[statusVariable\] = "success"/);
  assert.match(output, /variables\[errorVariable\] = String\(error\?\.message \|\| error\)/);
});

test("exports video playback and controls with valid generated JavaScript", () => {
  const blocks = [
    { type: "video-play", name: "intro", src: "media/intro.mp4", volume: 0.8, loop: true, controls: true },
    { type: "video-pause", name: "intro" },
    { type: "video-resume", name: "intro" },
    { type: "video-volume", name: "intro", volume: 0.4 },
    { type: "video-stop", name: "intro" },
  ];
  const output = generateGameProject({ level, blocks }).files["main.js"];
  assert.doesNotThrow(() => new vm.Script(output));
  for (const type of ["video-play", "video-pause", "video-resume", "video-stop", "video-volume"]) {
    assert.match(output, new RegExp('case "' + type + '"'));
  }
  assert.match(output, /document\.createElement\("video"\)/);
  assert.match(output, /videoPlayers\.set\(action\.name, player\)/);
  assert.match(output, /player\.playsInline = true/);
  assert.match(output, /player\.controls = action\.controls !== false/);
  assert.match(output, /player\.remove\(\)/);
  assert.match(output, /videoPlayers\.delete\(action\.name\)/);
  assert.match(output, /removeAttribute\("src"\)/);
  assert.match(output, /window\.addEventListener\("pagehide", \(\) =>/);
  assert.match(output, /cleanupGameRealtime\(\)/);
  assert.match(output, /audioPlayers\.clear\(\)/);
  assert.match(output, /videoPlayers\.clear\(\)/);
});


test("exports sprite activation handlers and dispatches them for visible scene sprites", () => {
  const blocks = [
    { type: "event-sprite-enter", spriteName: "hero", body: [{ type: "move-sprite", name: "hero", distance: 12 }] },
  ];
  const output = generateGameProject({ level, blocks }).files["main.js"];
  assert.doesNotThrow(() => new vm.Script(output));
  assert.match(output, /"type":"event-sprite-enter","key":"","sceneId":"","spriteName":"hero"/);
  assert.match(output, /if \(type === "event-sprite-enter"\) continue/);
  assert.match(output, /await runEvent\("event-sprite-enter", spriteName\)/);
  assert.match(output, /entry\.sprite\.visible !== false/);
});


test("runs sprite activation handlers when the exported program creates or clones visible sprites", () => {
  const blocks = [
    { type: "event-sprite-enter", spriteName: "bonus", body: [{ type: "move-sprite", name: "bonus", distance: 5 }] },
    { type: "event-sprite-enter", spriteName: "bonus-copy", body: [{ type: "move-sprite", name: "bonus-copy", distance: 5 }] },
    { type: "sprite-create", name: "bonus", x: 40, y: 50, appearance: "⭐" },
    { type: "sprite-clone", name: "hero", cloneName: "bonus-copy", offsetX: 10, offsetY: 0 },
  ];
  const output = generateGameProject({ level, blocks }).files["main.js"];
  assert.doesNotThrow(() => new vm.Script(output));
  assert.match(output, /if \(sprite\.visible !== false && String\(sprite\.sceneId \|\| "scene-1"\) === activeSceneId\) \{\s*void runEvent\("event-sprite-enter", name\);/);
  assert.match(output, /if \(clone\.visible !== false && String\(clone\.sceneId \|\| "scene-1"\) === activeSceneId\) \{\s*void runEvent\("event-sprite-enter", cloneName\);/);
});


test("exports independent sprite script lifecycle controls", () => {
  const blocks = [
    { type: "event-sprite-enter", spriteName: "hero", body: [
      { type: "wait", milliseconds: 500 },
      { type: "move-sprite", name: "hero", distance: 12 },
    ] },
  ];
  const output = generateGameProject({ level, blocks }).files["main.js"];
  assert.doesNotThrow(() => new vm.Script(output));
  for (const api of ["startSpriteScript", "pauseSpriteScript", "resumeSpriteScript",
    "stopSpriteScript", "pauseAllSpriteScripts", "resumeAllSpriteScripts",
    "stopAllSpriteScripts", "getSpriteScriptStatuses"]) {
    assert.match(output, new RegExp(api));
  }
  assert.match(output, /async function runScript\(script, lifecycle = null\)/);
  assert.match(output, /lifecycle\.wait\(ms\)/);
  assert.match(output, /lifecycle\?\.stopped/);
  assert.match(output, /if \(type === "event-sprite-enter"\) startSpriteScript/);
});


test("includes accessible sprite script controls in exported game HTML", () => {
  const output = generateGameProject({ level, blocks: [
    { type: "event-sprite-enter", spriteName: "hero", body: [{ type: "wait", milliseconds: 100 }] },
  ] });
  for (const id of ["sprite-script-picker", "sprite-script-start", "sprite-script-pause",
    "sprite-script-resume", "sprite-script-stop", "sprite-script-pause-all",
    "sprite-script-resume-all", "sprite-script-stop-all", "sprite-script-status"]) {
    assert.match(output.files["index.html"], new RegExp('id="' + id + '"'));
  }
  assert.match(output.files["styles.css"], /sprite-script-panel/);
  assert.match(output.files["main.js"], /bindSpriteScriptControls\(\)/);
});


test("cleans up sprite scripts when sprites are cloned hidden deleted or change scene", () => {
  const output = generateGameProject({ level, blocks: [
    { type: "event-sprite-enter", spriteName: "hero", body: [{ type: "wait", milliseconds: 100 }] },
  ] }).files["main.js"];
  assert.match(output, /stopSpriteScript\(name\);\s*entry\.node\.remove\(\)/);
  assert.match(output, /if \(block\.type === "hide-sprite"\) stopSpriteScript\(name\)/);
  assert.match(output, /void runEvent\("event-sprite-enter", cloneName\)/);
  assert.match(output, /stopSpriteScript\(spriteName\)/);
  assert.match(output, /previousSceneId/);
});


test("runs inherited sprite-enter scripts independently for each clone", () => {
  const output = generateGameProject({ level, blocks: [
    { type: "event-sprite-enter", spriteName: "hero", body: [{ type: "wait", milliseconds: 100 }] },
  ] }).files["main.js"];
  assert.match(output, /const spriteScriptOrigins = new Map\(\)/);
  assert.match(output, /spriteScriptOrigins\.set\(cloneName, spriteScriptOrigins\.get\(sourceName\) \|\| sourceName\)/);
  assert.match(output, /const originName = spriteScriptOrigins\.get\(name\) \|\| name/);
  assert.match(output, /const lifecycle = createSpriteLifecycle\(name\)/);
  assert.match(output, /spriteScriptOrigins\.delete\(name\)/);
  assert.match(output, /if \(type === "event-sprite-enter"\) \{\s*startSpriteScript\(String\(key \|\| ""\)\)/);
});


test("moves sprites between scenes and restarts their entry script only in the active scene", () => {
  const output = generateGameProject({ level, blocks: [
    { type: "event-sprite-enter", spriteName: "hero", body: [{ type: "wait", milliseconds: 100 }] },
    { type: "set-sprite-scene", name: "hero", sceneId: "scene-2" },
  ] }).files["main.js"];
  assert.doesNotThrow(() => new vm.Script(output));
  assert.match(output, /case "set-sprite-scene"/);
  assert.match(output, /function moveSpriteToScene\(spriteName, sceneId\)/);
  assert.match(output, /stopSpriteScript\(name\);\s*entry\.sprite\.sceneId = targetSceneId/);
  assert.match(output, /if \(entry\.sprite\.visible !== false && targetSceneId === String\(activeSceneId\)\) \{\s*startSpriteScript\(name\)/);
  assert.match(output, /moveSpriteToScene,/);
  const cloneDispatches = output.match(/void runEvent\("event-sprite-enter", cloneName\);/g) || [];
  assert.equal(cloneDispatches.length, 1);
});

test("exports web API requests and safe JSON helpers for games", () => {
  const blocks = [
    { type: "api-request", url: "https://example.com/data", method: "GET", headers: '{"Accept":"application/json"}', responseVariable: "apiData", statusVariable: "apiStatus", errorVariable: "apiError" },
    { type: "api-json-value", sourceVariable: "apiData", targetVariable: "firstName", path: "user.name" },
    { type: "api-json-keys", sourceVariable: "apiData", targetList: "userKeys", path: "user" },
    { type: "api-json-to-list", sourceVariable: "apiData", targetList: "items", path: "items" },
    { type: "api-json-stringify", sourceVariable: "apiData", targetVariable: "jsonText", path: "user" },
    { type: "api-json-display", sourceVariable: "apiData", path: "user.name" },
  ];
  const output = generateGameProject({ level, blocks }).files["main.js"];
  assert.match(output, /case "api-request":/);
  assert.match(output, /case "api-json-value":/);
  assert.match(output, /case "api-json-keys":/);
  assert.match(output, /case "api-json-to-list":/);
  assert.match(output, /case "api-json-stringify":/);
  assert.match(output, /case "api-json-display":/);
  assert.match(output, /getGameJsonPath/);
  assert.match(output, /authorization\|cookie\|api\[-_\]\?key\|token\|secret/);
});

test("exported API requests reject credentials in browser headers", () => {
  const output = generateGameProject({
    level,
    blocks: [{ type: "api-request", url: "https://example.com/data", method: "GET", headers: '{"Accept":"application/json"}', responseVariable: "data", statusVariable: "status", errorVariable: "error" }],
  }).files["main.js"];
  assert.ok(output.includes("!/(authorization|cookie|api[-_]?key|token|secret)/i.test(key)"));
  assert.match(output, /body\.length > 50000/);
  assert.match(output, /raw\.length > 100000/);
});

test("exports a media picker block with type and size validation", () => {
  const output = generateGameProject({
    level,
    blocks: [{ type: "media-input", value: "photo", mediaKind: "image" }],
  }).files["main.js"];
  assert.match(output, /case "media-input":/);
  assert.match(output, /chooseGameMedia\(kind\)/);
  assert.match(output, /file\.size > 8 \* 1024 \* 1024/);
  assert.match(output, /reader\.readAsDataURL\(file\)/);
  assert.match(output, /variables\[name \+ "Name"\]/);
  assert.match(output, /variables\[name \+ "Type"\]/);
});


test("exports Supabase auth and private cloud-variable blocks with public configuration", () => {
  const authConfig = { provider: "supabase", endpoint: "https://demo.supabase.co", publicKey: "sb_publishable_demo" };
  const blocks = [
    { type: "auth-sign-in", email: "$email", password: "$password", userVariable: "user", statusVariable: "authStatus" },
    { type: "cloud-save", appId: "game-1", key: "score", data: "$score", statusVariable: "cloudStatus" },
    { type: "cloud-read", appId: "game-1", key: "score", targetVariable: "savedScore", statusVariable: "cloudStatus" },
    { type: "cloud-delete", appId: "game-1", key: "score", statusVariable: "cloudStatus" },
    { type: "auth-require-user", userVariable: "user", then: [{ type: "text", value: "Connecté" }], else: [{ type: "text", value: "Invité" }] },
  ];
  const output = generateGameProject({ level, blocks, authConfig }).files["main.js"];
  assert.doesNotThrow(() => new vm.Script(output));
  assert.match(output, /const AUTH_CONFIG =/);
  assert.match(output, /sb_publishable_demo/);
  assert.match(output, /case "auth-sign-in"/);
  assert.match(output, /case "auth-require-user"/);
  assert.match(output, /case "cloud-save"/);
  assert.match(output, /case "cloud-read"/);
  assert.match(output, /case "cloud-delete"/);
  assert.match(output, /user_id: authSession\.user\.id/);
  assert.match(output, /Configure Supabase Auth dans Motamii/);
});

test("exports Supabase realtime room blocks in standalone games", () => {
  const authConfig = { provider: "supabase", endpoint: "https://demo.supabase.co", publicKey: "sb_publishable_demo" };
  const blocks = [
    { type: "room-create", appId: "game-1", roomName: "Test", maxPlayers: 4, roomVariable: "gameRoom", codeVariable: "roomCode", statusVariable: "roomStatus" },
    { type: "room-join", roomCode: "$inviteCode", roomVariable: "gameRoom", statusVariable: "roomStatus" },
    { type: "room-get-players", roomId: "$gameRoom.room_id", playersVariable: "players", statusVariable: "roomStatus" },
    { type: "room-send-event", roomId: "$gameRoom.room_id", eventName: "player-ready", payload: "$playerData", statusVariable: "roomStatus" },
    { type: "room-listen", roomId: "$gameRoom.room_id", eventVariable: "lastEvent", playersVariable: "players", presenceVariable: "onlinePlayers", stateVariable: "remoteState", statusVariable: "roomStatus" },
    { type: "room-sync-state", roomId: "$gameRoom.room_id", state: "$gameState", intervalMs: 250, statusVariable: "roomStatus" },
    { type: "room-leave", roomId: "$gameRoom.room_id", statusVariable: "roomStatus" },
  ];
  const output = generateGameProject({ level, blocks, authConfig }).files["main.js"];
  assert.doesNotThrow(() => new vm.Script(output));
  for (const type of ["room-create", "room-join", "room-get-players", "room-send-event", "room-listen", "room-sync-state", "room-leave"]) {
    assert.match(output, new RegExp('case "' + type + '":'));
  }
  assert.match(output, /motamii_create_game_room/);
  assert.match(output, /motamii_join_game_room/);
  assert.match(output, /motamii_leave_game_room/);
  assert.match(output, /motamii_game_room_events/);
  assert.match(output, /motamii_game_room_players/);
  assert.match(output, /import\("https:\/\/esm\.sh\/@supabase\/supabase-js@2"\)/);
  assert.match(output, /channel\.track\(/);
  assert.match(output, /motamii_state_sync/);
  assert.match(output, /const stateValue = valueOf\(block\.state\)/);
  assert.match(output, /let sendingState = false/);
  assert.match(output, /async function cleanupGameRealtime\(\)/);
  assert.match(output, /Promise\.allSettled\(stops\.map/);
  assert.match(output, /void cleanupGameRealtime\(\)/);
  assert.match(output, /pagehide/);
});

test("rejects secret keys when preparing a game export", () => {
  assert.throws(() => generateGameProject({
    level,
    authConfig: { provider: "supabase", endpoint: "https://demo.supabase.co", publicKey: "service_role_secret" },
  }), /clé secrète ou administrative/);
});


test("exports imported scene background images and restores each scene background on navigation", () => {
  const withBackgroundImages = structuredClone(level);
  withBackgroundImages.scenes.start.backgroundImage = "data:image/png;base64,AAAA";
  withBackgroundImages.scenes.cave.backgroundImage = "https://example.com/cave.webp";
  const blocks = [{ type: "scene-set-background", background: "#123456" }];
  const output = generateGameProject({ level: withBackgroundImages, blocks }).files["main.js"];
  assert.doesNotThrow(() => new vm.Script(output));
  assert.match(output, /function applySceneBackground\(scene\)/);
  assert.match(output, /scene\?\.backgroundImage/);
  assert.match(output, /backgroundSize = "cover"/);
  assert.match(output, /applySceneBackground\(LEVEL\.scenes\[sceneId\]\)/);
  assert.match(output, /delete LEVEL\.scenes\[activeSceneId\]\.backgroundImage/);
  assert.ok(output.includes("data:image/png;base64,AAAA"));
  assert.ok(output.includes("https://example.com/cave.webp"));
});


test("exports text input, email validation and demo-only phone placeholders", () => {
  const { files } = generateGameProject({
    level,
    blocks: [
      { type: "text-input", value: "answer", prompt: "Ton choix ?", inputKind: "text" },
      { type: "validate-email", value: "emailValid", address: "$email" },
      { type: "generate-phone-number", value: "demoPhone" },
    ],
  });
  const source = files["main.js"];
  assert.doesNotThrow(() => new vm.Script(source));
  assert.match(source, /async function requestGameInput\(block\)/);
  assert.match(source, /field\.type = kind/);
  assert.match(source, /case "input"/);
  assert.match(source, /case "validate-email"/);
  assert.match(source, /case "generate-phone-number"/);
  assert.match(source, /\+999 /);
});


test("refuses to silently omit blocks that are not supported by 2D game exports", () => {
  assert.throws(
    () => generateGameProject({ level, blocks: [{ type: "form-view", title: "Contact" }] }),
    /formulaire web.*pas pris en charge/i,
  );
  assert.throws(
    () => generateGameProject({ level, blocks: [{ type: "unknown-future-block" }] }),
    /pas pris en charge dans les jeux 2D/i,
  );
  assert.throws(
    () => generateGameProject({ level, blocks: [{ type: "event-unknown-trigger", body: [] }] }),
    /Événement non pris en charge/i,
  );
  assert.throws(
    () => generateGameProject({ level, blocks: [{ type: "data-table", sourceList: "users", fields: "name=Nom,email=E-mail" }] }),
    /vues de données sont disponibles dans les projets web/i,
  );
});


test("exports manual physics and browser navigation helpers for games", () => {
  const { files } = generateGameProject({
    level,
    blocks: [
      { type: "physics-step", name: "hero", deltaMs: 16.67, minX: 0, maxX: 600, minY: 0, maxY: 400 },
      { type: "open-url", url: "https://example.com", target: "blank" },
      { type: "navigate-url", url: "https://example.org", target: "same" },
      { type: "get-current-url", targetVariable: "currentUrl" },
      { type: "get-url-parameter", targetVariable: "invite", parameter: "code" },
      { type: "scroll-page", destination: "top", behavior: "instant" },
      { type: "scroll-to-element", elementId: "game-viewport", behavior: "smooth", align: "center" },
    ],
  });
  const source = files["main.js"];
  assert.doesNotThrow(() => new vm.Script(source));
  for (const token of ['case "physics-step"', 'case "open-url"', 'case "navigate-url"', 'case "get-current-url"', 'case "get-url-parameter"', 'case "scroll-page"', 'case "scroll-to-element"']) {
    assert.ok(source.includes(token), "missing " + token);
  }
  assert.match(source, /noopener,noreferrer/);
  assert.match(source, /searchParams\.get/);
});

test("exports a non-deliverable example email address generator", () => {
  const { files } = generateGameProject({
    level,
    blocks: [{ type: "generate-email-address", value: "testEmail", prefix: "demo" }],
  });
  const source = files["main.js"];
  assert.doesNotThrow(() => new vm.Script(source));
  assert.match(source, /case "generate-email-address"/);
  assert.match(source, /@example\.invalid/);
});
