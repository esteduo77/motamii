const LEFT_KEYS = new Set(["arrowleft", "a"]);
const RIGHT_KEYS = new Set(["arrowright", "d"]);

/** Return the horizontal velocity requested by the currently held game keys. */
export function getHorizontalSpeed(keys, speed = 220) {
  const normalized = new Set(Array.from(keys || [], (key) => String(key).toLowerCase()));
  const left = Array.from(LEFT_KEYS).some((key) => normalized.has(key));
  const right = Array.from(RIGHT_KEYS).some((key) => normalized.has(key));
  if (left === right) return 0;
  return (left ? -1 : 1) * speed;
}

/** Recognize Space as the jump key across browser keyboard event variants. */
export function isJumpKey(key, code = "") {
  return code === "Space" || key === " " || String(key).toLowerCase() === "space";
}
