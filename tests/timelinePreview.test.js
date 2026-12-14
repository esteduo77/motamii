import test from "node:test";
import assert from "node:assert/strict";
import { getTimelinePreviewState, getTimelinePreviewSprites } from "../src/engine/timelinePreview.js";

test("shows the costume active at the selected timeline position", () => {
  const result = getTimelinePreviewSprites({
    sprites: { hero: { name: "hero", appearance: "⭐", x: 10, y: 20 } },
    blocks: [{ type: "sprite-create", name: "hero", costumes: ["⭐", "🚀"], costumeDurations: [200, 300] }],
    timeMs: 250,
  });
  assert.equal(result.hero.costumeIndex, 1);
  assert.equal(result.hero.appearance, "🚀");
});

test("interpolates sprite position and rotation between keyframes", () => {
  const result = getTimelinePreviewSprites({
    sprites: { hero: { name: "hero", x: 0, y: 20, radius: 10, direction: 0 } },
    blocks: [{ type: "tween-sprite", name: "hero", keyframes: [
      { x: "100", y: "60", degrees: "90", duration: "400", easing: "linear" },
    ] }],
    timeMs: 200,
  });
  assert.equal(result.hero.x, 50);
  assert.equal(result.hero.y, 40);
  assert.equal(result.hero.direction, 45);
});

test("keeps the final keyframe values after its clip ends", () => {
  const result = getTimelinePreviewSprites({
    sprites: { hero: { name: "hero", x: 0, y: 0, radius: 12 } },
    blocks: [{ type: "tween-sprite", name: "hero", keyframes: [
      { x: "180", y: "90", duration: "300" },
    ] }],
    timeMs: 800,
  });
  assert.equal(result.hero.x, 180);
  assert.equal(result.hero.y, 90);
});

test("does not mutate the source sprites", () => {
  const sprites = { hero: { name: "hero", x: 0, y: 0, appearance: "⭐" } };
  getTimelinePreviewSprites({ sprites, blocks: [{ type: "sprite-create", name: "hero", costumes: ["⭐", "🚀"] }], timeMs: 500 });
  assert.equal(sprites.hero.appearance, "⭐");
  assert.equal(sprites.hero.costumeIndex, undefined);
});

test("switches the preview scene at the scene marker time", () => {
  const result = getTimelinePreviewState({
    scenes: { first: { id: "first", name: "Départ" }, second: { id: "second", name: "Niveau 2" } },
    initialSceneId: "first",
    blocks: [{ type: "scene-switch", name: "Niveau 2", timelineStartMs: 500 }],
    timeMs: 499,
  });
  assert.equal(result.activeSceneId, "first");
  const after = getTimelinePreviewState({
    scenes: { first: { id: "first", name: "Départ" }, second: { id: "second", name: "Niveau 2" } },
    initialSceneId: "first",
    blocks: [{ type: "scene-switch", name: "Niveau 2", timelineStartMs: 500 }],
    timeMs: 500,
  });
  assert.equal(after.activeSceneId, "second");
});

test("reports the audio clip active at the playhead without autoplaying it", () => {
  const result = getTimelinePreviewState({
    blocks: [{ id: "fx1", type: "audio-play", name: "clic", src: "assets/clic.mp3", timelineStartMs: 200, timelineDurationMs: 500 }],
    timeMs: 400,
  });
  assert.equal(result.activeAudio.length, 1);
  assert.equal(result.activeAudio[0].name, "clic");
  assert.equal(result.activeAudio[0].src, "assets/clic.mp3");
  assert.equal(result.nextAudio, null);
});

test("tracks video clip timing without starting playback while scrubbing", () => {
  const result = getTimelinePreviewState({
    blocks: [{ id: "vid1", type: "video-play", name: "intro", src: "assets/intro.mp4", timelineStartMs: 1200, timelineDurationMs: 4500 }],
    timeMs: 3000,
  });
  assert.equal(result.videoCues.length, 1);
  assert.equal(result.activeVideos.length, 1);
  assert.equal(result.activeVideos[0].name, "intro");
  assert.equal(result.activeVideos[0].src, "assets/intro.mp4");
  assert.equal(result.activeVideos[0].start, 1200);
  assert.equal(result.activeVideos[0].end, 5700);
  assert.equal(result.nextVideo, null);
});
