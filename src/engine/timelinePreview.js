export function getTimelinePreviewSprites({ sprites = {}, blocks = [], timeMs = 0 } = {}) {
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
      const startValue = Number(block.costumeTimelineStarts?.[index]);
      const start = Number.isFinite(startValue) && block.costumeTimelineStarts?.[index] !== undefined
        ? Math.max(0, startValue)
        : offset;
      const duration = Math.min(5000, Math.max(40, Number(block.costumeDurations?.[index]) || 180));
      if (start <= time && start >= chosenStart) {
        chosen = index;
        chosenStart = start;
      }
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
      x: Number(sprite.x) || 0,
      y: Number(sprite.y) || 0,
      width: Number(sprite.width) || (Number(sprite.radius) || 20) * 2,
      height: Number(sprite.height) || (Number(sprite.radius) || 20) * 2,
      degrees: Number(sprite.direction) || 0,
    };
    let offset = 0;
    for (const frame of block.keyframes) {
      const explicitStart = Number(frame.timelineStartMs);
      const start = frame.timelineStartMs !== undefined && Number.isFinite(explicitStart)
        ? Math.max(0, explicitStart)
        : offset;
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
        else if (frame.easing === "ease-in-out") progress = progress < 0.5
          ? 2 * progress * progress
          : 1 - Math.pow(-2 * progress + 2, 2) / 2;
        for (const [field, target] of Object.entries(targets)) {
          values[field] = values[field] + (target - values[field]) * progress;
        }
      }
      if (time >= end) {
        for (const [field, target] of Object.entries(targets)) values[field] = target;
      }
      offset = Math.max(offset, end);
    }
    sprite.x = values.x;
    sprite.y = values.y;
    sprite.width = values.width;
    sprite.height = values.height;
    sprite.direction = ((values.degrees % 360) + 360) % 360;
  }
  return result;
}
