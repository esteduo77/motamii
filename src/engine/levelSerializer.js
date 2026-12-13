const FORMAT = "motamii-level";
const VERSION = 1;
const PARALLAX_PRESETS = new Set(["none", "forest", "sunset"]);

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function finiteNumber(value, label, min = -100000, max = 100000) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) {
    throw new TypeError(`Valeur invalide pour ${label}.`);
  }
  return number;
}

function cleanSprite(sprite, key, sceneIds) {
  if (!isRecord(sprite)) throw new TypeError("Sprite invalide.");
  const name = String(sprite.name || key).trim();
  if (!name) throw new TypeError("Un sprite doit avoir un nom.");
  const sceneId = String(sprite.sceneId || "scene-1");
  if (!sceneIds.has(sceneId)) throw new TypeError(`Scène inconnue pour le sprite « ${name} ».`);
  const costumes = Array.isArray(sprite.costumes) ? sprite.costumes.map(String) : [];
  const costumeIndex = Number.isInteger(sprite.costumeIndex) ? sprite.costumeIndex : 0;
  if (costumes.length && (costumeIndex < 0 || costumeIndex >= costumes.length)) {
    throw new TypeError(`Index de costume invalide pour « ${name} ».`);
  }
  const result = {
    name,
    sceneId,
    x: finiteNumber(sprite.x, "position X"),
    y: finiteNumber(sprite.y, "position Y"),
    direction: finiteNumber(sprite.direction ?? 0, "direction", -360000, 360000),
    appearance: String(sprite.appearance ?? "⭐"),
    radius: finiteNumber(sprite.radius ?? 20, "rayon", 1, 500),
    costumes,
    costumeIndex,
  };
  if (sprite.width !== undefined) result.width = finiteNumber(sprite.width, "largeur d’image", 1, 2000);
  if (sprite.height !== undefined) result.height = finiteNumber(sprite.height, "hauteur d’image", 1, 2000);
  if (sprite.visible !== undefined) result.visible = Boolean(sprite.visible);
  if (isRecord(sprite.physics)) {
    result.physics = {
      vx: finiteNumber(sprite.physics.vx ?? 0, "vitesse X", -100000, 100000),
      vy: finiteNumber(sprite.physics.vy ?? 0, "vitesse Y", -100000, 100000),
      gravity: finiteNumber(sprite.physics.gravity ?? 0, "gravité", -100000, 100000),
      bounce: finiteNumber(sprite.physics.bounce ?? 0, "rebond", 0, 1),
      grounded: Boolean(sprite.physics.grounded),
    };
  }
  return result;
}

function normalizeLevel(input) {
  if (!isRecord(input)) throw new TypeError("Le fichier de niveau doit contenir un objet JSON.");
  const source = input.format === FORMAT && input.version === VERSION ? input : input;
  if (source.format !== FORMAT) throw new TypeError("Ce fichier n’est pas un niveau Motamii.");
  if (source.version !== VERSION) throw new TypeError("Version de niveau Motamii non prise en charge.");
  const worldSize = source.worldSize;
  if (!isRecord(worldSize)) throw new TypeError("Dimensions du monde manquantes.");
  const width = finiteNumber(worldSize.width, "largeur du monde", 640, 10000);
  const height = finiteNumber(worldSize.height, "hauteur du monde", 420, 10000);
  if (!isRecord(source.scenes) || !Object.keys(source.scenes).length) {
    throw new TypeError("Le niveau doit contenir au moins une scène.");
  }
  const scenes = {};
  for (const [id, scene] of Object.entries(source.scenes)) {
    if (!isRecord(scene)) throw new TypeError("Scène invalide.");
    const name = String(scene.name || id).trim();
    if (!name) throw new TypeError("Une scène doit avoir un nom.");
    const normalizedScene = { id, name, background: String(scene.background || "#ffffff") };
    if (scene.backgroundImage !== undefined && scene.backgroundImage !== "") {
      const backgroundImage = String(scene.backgroundImage);
      if (!/^(?:data:image\/(?:png|jpeg|webp|gif);base64,|https?:\/\/)/i.test(backgroundImage)) {
        throw new TypeError("Image d’arrière-plan invalide.");
      }
      if (backgroundImage.length > 12 * 1024 * 1024) throw new TypeError("Image d’arrière-plan trop volumineuse.");
      normalizedScene.backgroundImage = backgroundImage;
    }
    scenes[id] = normalizedScene;
  }
  const sceneIds = new Set(Object.keys(scenes));
  const activeSceneId = String(source.activeSceneId || sceneIds.values().next().value);
  if (!sceneIds.has(activeSceneId)) throw new TypeError("La scène active n’existe pas.");
  if (!isRecord(source.sprites) || !isRecord(source.platforms)) {
    throw new TypeError("Les sprites et plateformes doivent être des objets.");
  }
  const sprites = {};
  for (const [key, sprite] of Object.entries(source.sprites)) sprites[key] = cleanSprite(sprite, key, sceneIds);
  const platforms = {};
  for (const [key, platform] of Object.entries(source.platforms)) {
    if (!isRecord(platform)) throw new TypeError("Plateforme invalide.");
    const name = String(platform.name || key).trim();
    const sceneId = String(platform.sceneId || "scene-1");
    if (!name || !sceneIds.has(sceneId)) throw new TypeError("Nom ou scène de plateforme invalide.");
    platforms[key] = {
      name,
      sceneId,
      x: finiteNumber(platform.x, "position X de plateforme"),
      y: finiteNumber(platform.y, "position Y de plateforme"),
      width: finiteNumber(platform.width, "largeur de plateforme", 10, 2000),
      height: finiteNumber(platform.height, "hauteur de plateforme", 10, 2000),
    };
  }
  const parallaxPreset = String(source.parallaxPreset || "none");
  if (!PARALLAX_PRESETS.has(parallaxPreset)) throw new TypeError("Réglage de parallaxe inconnu.");
  const controlledSpriteName = String(source.controlledSpriteName || "");
  if (controlledSpriteName && !sprites[controlledSpriteName]) {
    throw new TypeError("Le personnage contrôlé n’existe pas dans les sprites.");
  }
  return {
    format: FORMAT,
    version: VERSION,
    worldSize: { width, height },
    scenes,
    activeSceneId,
    sprites,
    platforms,
    controlledSpriteName,
    camera: { follow: controlledSpriteName || "automatic" },
    parallaxPreset,
  };
}

export function createLevelProject(state) {
  return normalizeLevel({
    format: FORMAT,
    version: VERSION,
    worldSize: state.worldSize,
    scenes: state.scenes,
    activeSceneId: state.activeSceneId,
    sprites: state.sprites,
    platforms: state.platforms,
    controlledSpriteName: state.controlledSpriteName,
    parallaxPreset: state.parallaxPreset,
  });
}

export function serializeLevelProject(state) {
  return JSON.stringify(createLevelProject(state), null, 2);
}

export function parseLevelProject(json) {
  let parsed;
  try {
    parsed = typeof json === "string" ? JSON.parse(json) : json;
  } catch {
    throw new TypeError("Le fichier de niveau contient un JSON illisible.");
  }
  return normalizeLevel(parsed);
}
