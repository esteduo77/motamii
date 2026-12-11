/**
 * Compute a centered camera offset that follows a target while staying
 * inside the world boundaries.
 */
export function getCameraOffset({
  targetX = 0,
  targetY = 0,
  viewportWidth = 800,
  viewportHeight = 420,
  worldWidth = 2000,
  worldHeight = 1200,
} = {}) {
  const values = [targetX, targetY, viewportWidth, viewportHeight, worldWidth, worldHeight];
  if (!values.every(Number.isFinite)) throw new TypeError("Camera dimensions and target coordinates must be finite numbers.");
  const width = Math.max(1, viewportWidth);
  const height = Math.max(1, viewportHeight);
  const maxX = Math.max(0, worldWidth - width);
  const maxY = Math.max(0, worldHeight - height);
  return {
    x: Math.min(maxX, Math.max(0, targetX - width / 2)),
    y: Math.min(maxY, Math.max(0, targetY - height / 2)),
  };
}


const PARALLAX_PRESETS = {
  none: [],
  forest: [
    { id: "forest-far", label: "Montagnes lointaines", speed: 0.16, color: "#8da9bd", opacity: 0.48, shape: "mountains" },
    { id: "forest-mid", label: "Collines", speed: 0.38, color: "#789b78", opacity: 0.58, shape: "hills" },
    { id: "forest-near", label: "Végétation proche", speed: 0.72, color: "#456b50", opacity: 0.72, shape: "hills" },
  ],
  sunset: [
    { id: "sunset-far", label: "Montagnes lointaines", speed: 0.12, color: "#d99b83", opacity: 0.52, shape: "mountains" },
    { id: "sunset-mid", label: "Collines", speed: 0.36, color: "#a86e78", opacity: 0.62, shape: "hills" },
    { id: "sunset-near", label: "Premier plan", speed: 0.7, color: "#604d70", opacity: 0.76, shape: "hills" },
  ],
};

/** Return independent, ordered parallax layers for a built-in scene preset. */
export function getParallaxLayers(preset = "forest") {
  const layers = PARALLAX_PRESETS[preset];
  if (!layers) throw new RangeError("Unknown parallax preset.");
  return layers.map((layer) => ({ ...layer }));
}

/** Scale camera movement by a layer's depth factor (0 = fixed, 1 = world speed). */
export function getParallaxOffset(cameraOffset = {}, speed = 1) {
  const x = cameraOffset.x ?? 0;
  const y = cameraOffset.y ?? 0;
  if (![x, y, speed].every(Number.isFinite)) {
    throw new TypeError("Parallax offsets and speed must be finite numbers.");
  }
  if (speed < 0 || speed > 1) throw new RangeError("Parallax speed must be between 0 and 1.");
  return { x: x * speed, y: y * speed };
}
