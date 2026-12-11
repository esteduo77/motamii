const FORBIDDEN_KEYS = new Set(["__proto__", "prototype", "constructor"]);

export function parseJsonPath(path = "") {
  const source = String(path ?? "").trim();
  if (!source) return [];
  const normalized = source.replace(/\[(\d+)\]/g, ".$1");
  const parts = normalized.split(".");
  if (parts.some((part) => !part || FORBIDDEN_KEYS.has(part))) throw new Error("Chemin JSON invalide ou interdit.");
  return parts;
}

export function getJsonPathValue(source, path = "") {
  let value = source;
  for (const key of parseJsonPath(path)) {
    if (value === null || value === undefined || !Object.prototype.hasOwnProperty.call(Object(value), key)) return undefined;
    value = value[key];
  }
  return value;
}

export function getJsonObjectKeys(source, path = "") {
  const value = getJsonPathValue(source, path);
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Le chemin choisi ne désigne pas un objet JSON.");
  return Object.keys(value);
}

export function getJsonArrayItems(source, path = "") {
  const value = getJsonPathValue(source, path);
  if (!Array.isArray(value)) throw new Error("Le chemin choisi ne désigne pas une liste JSON.");
  if (value.length > 10000) throw new Error("Cette liste dépasse la limite de 10 000 éléments.");
  return value;
}

export function stringifyJsonPath(source, path = "") {
  const value = getJsonPathValue(source, path);
  if (value === undefined) return "";
  return JSON.stringify(value, null, 2);
}
