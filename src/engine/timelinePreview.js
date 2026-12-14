export function getTimelinePreviewState({ sprites = {}, scenes = {}, initialSceneId = "scene-1", blocks = [], timeMs = 0 } = {}) {
  const time = Math.max(0, Number(timeMs) || 0);
  const result = Object.fromEntries(Object.entries(sprites).map(([name, sprite]) => [name, { ...sprite }]));
  const flat = [];
  const visit = (items) => (items || []).forEach((block) => {
    flat.push(block);
    visit(block.then);
    visit(block.else);
    visit(block.body);
  });
  visit(blocks);

  for (const block of flat) {
    if (block.type !== "sprite-create" || !Array.isArray(block.costumes) || !block.costumes.length) continue;
    const sprite = result[String(block.name || "sprite")];
    if (!sprite) continue;
    let offset = 0;
    let chosen = 0;
    let chosenStart = -1;
    block.costumes.forEach((_costume, index) => {
      const explicit = block.costumeTimelineStarts?.[index];
      const start = explicit !== undefined && Number.isFinite(Number(explicit)) ? Math.max(0, Number(explicit)) : offset;
      const duration = Math.min(5000, Math.max(40, Number(block.costumeDurations?.[index]) || 180));
      if (start <= time && start >= chosenStart) { chosen = index; chosenStart = start; }
      offset = Math.max(offset, start + duration);
    });
    sprite.costumeIndex = chosen;
    sprite.appearance = String(block.costumes[chosen] ?? sprite.appearance ?? "");
  }

  for (const block of flat) {
    if (block.type !== "tween-sprite" || !Array.isArray(block.keyframes)) continue;
    const sprite = result[String(block.name || "sprite")];
    if (!sprite) continue;
    const values = {
      x: Number(sprite.x) || 0, y: Number(sprite.y) || 0,
      width: Number(sprite.width) || (Number(sprite.radius) || 20) * 2,
      height: Number(sprite.height) || (Number(sprite.radius) || 20) * 2,
      degrees: Number(sprite.direction) || 0,
    };
    let offset = 0;
    for (const frame of block.keyframes) {
      const explicit = Number(frame.timelineStartMs);
      const start = frame.timelineStartMs !== undefined && Number.isFinite(explicit) ? Math.max(0, explicit) : offset;
      const duration = Math.min(10000, Math.max(40, Number(frame.duration) || 600));
      const end = start + duration;
      const targets = {};
      for (const field of ["x", "y", "width", "height", "degrees"]) {
        if (frame[field] === "" || frame[field] === undefined || frame[field] === null) continue;
        const value = Number(frame[field]);
        if (Number.isFinite(value)) targets[field] = value;
      }
      if (time >= start) {
        let progress = Math.min(1, Math.max(0, (time - start) / duration));
        if (frame.easing === "ease-in") progress *= progress;
        else if (frame.easing === "ease-out") progress = 1 - (1 - progress) * (1 - progress);
        else if (frame.easing === "ease-in-out") progress = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2;
        for (const [field, target] of Object.entries(targets)) values[field] += (target - values[field]) * progress;
      }
      if (time >= end) for (const [field, target] of Object.entries(targets)) values[field] = target;
      offset = Math.max(offset, end);
    }
    sprite.x = values.x; sprite.y = values.y; sprite.width = values.width; sprite.height = values.height;
    sprite.direction = ((values.degrees % 360) + 360) % 360;
  }

  let sceneOffset = 0;
  let activeSceneId = initialSceneId;
  const sceneEvents = flat.filter((block) => ["scene-switch", "scene-create"].includes(block.type)).map((block) => {
    const explicit = Number(block.timelineStartMs);
    const start = block.timelineStartMs !== undefined && Number.isFinite(explicit) ? Math.max(0, explicit) : sceneOffset;
    sceneOffset = Math.max(sceneOffset, start + 120);
    const scene = scenes[String(block.name || "")] || Object.values(scenes).find((item) => item.name === String(block.name || ""));
    return { block, start, sceneId: scene?.id || (block.type === "scene-create" ? String(block.name || initialSceneId) : null) };
  }).filter((event) => event.sceneId).sort((a, b) => a.start - b.start);
  for (const event of sceneEvents) if (event.start <= time) activeSceneId = event.sceneId;

  const audioOffsets = new Map();
  const audioCues = flat.filter((block) => ["audio-play", "music-play"].includes(block.type)).map((block, index) => {
    const track = block.type;
    const explicit = Number(block.timelineStartMs);
    const duration = Math.min(10000, Math.max(100, Number(block.timelineDurationMs) || 700));
    const offset = audioOffsets.get(track) || 0;
    const start = block.timelineStartMs !== undefined && Number.isFinite(explicit) ? Math.max(0, explicit) : offset;
    audioOffsets.set(track, Math.max(offset, start + duration));
    return {
      id: block.id || block.name || "audio-" + index,
      name: block.type === "music-play" ? "Musique" : String(block.name || "Son " + (index + 1)),
      src: String(block.src || ""),
      channel: block.type === "music-play" ? "music" : "sound",
      start, end: start + duration,
      active: time >= start && time < start + duration,
      started: time >= start,
    };
  });
  const activeAudio = audioCues.filter((cue) => cue.active);
  const nextAudio = audioCues.filter((cue) => cue.start > time).sort((a, b) => a.start - b.start)[0] || null;
  let videoOffset = 0;
  const videoCues = flat.filter((block) => block.type === "video-play").map((block, index) => {
    const explicit = Number(block.timelineStartMs);
    const duration = Math.min(600000, Math.max(100, Number(block.timelineDurationMs) || 3000));
    const start = block.timelineStartMs !== undefined && Number.isFinite(explicit) ? Math.max(0, explicit) : videoOffset;
    videoOffset = Math.max(videoOffset, start + duration);
    return {
      id: block.id || block.name || "video-" + index,
      name: String(block.name || "Vidéo " + (index + 1)),
      src: String(block.src || ""),
      start, end: start + duration,
      active: time >= start && time < start + duration,
      started: time >= start,
    };
  });
  const activeVideos = videoCues.filter((cue) => cue.active);
  const nextVideo = videoCues.filter((cue) => cue.start > time).sort((a, b) => a.start - b.start)[0] || null;
  return { sprites: result, activeSceneId, audioCues, activeAudio, nextAudio, videoCues, activeVideos, nextVideo };
}

export function getTimelinePreviewSprites(options = {}) {
  return getTimelinePreviewState(options).sprites;
}
