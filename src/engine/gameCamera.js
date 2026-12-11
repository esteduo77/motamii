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
