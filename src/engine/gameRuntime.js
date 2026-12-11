import { parseLevelProject } from "./levelSerializer.js";

const safeJson = (value) => JSON.stringify(value)
  .replace(/</g, "\\u003c")
  .replace(/\\u2028/g, "\\u2028")
  .replace(/\\u2029/g, "\\u2029");

export function generateGameProject({ name = "Jeu Motamii", level } = {}) {
  const project = parseLevelProject(level);
  const escape = (value) => String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);

  const html = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escape(name)}</title>
  <link rel="stylesheet" href="./styles.css">
</head>
<body>
  <main class="game-shell">
    <nav id="scene-navigation" class="scene-navigation" aria-label="Scènes du jeu"></nav>
    <div id="game-viewport" class="game-viewport" tabindex="0" aria-label="Zone de jeu. Utilisez les flèches ou A et D pour bouger, Espace pour sauter.">
      <div id="game-world" class="game-world"></div>
    </div>
    <p class="game-help">Déplacement : ← → ou A / D · Saut : Espace</p>
  </main>
  <script src="./main.js"></script>
</body>
</html>`;

  const css = `:root{font-family:system-ui,Arial,sans-serif;background:#111827}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px}
.game-shell{width:min(100%,1100px)}
.scene-navigation{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
.scene-navigation button{border:0;border-radius:8px;padding:9px 14px;background:#374151;color:white;font:inherit;cursor:pointer}
.scene-navigation button[aria-current="page"]{background:#7658ee}
.game-viewport{width:100%;height:min(70vh,620px);min-height:320px;overflow:hidden;position:relative;border-radius:14px;background:white;outline:none}
.game-viewport:focus-visible{box-shadow:0 0 0 3px #a78bfa}
.game-world{position:absolute;left:0;top:0;transform-origin:top left;will-change:transform}
.game-sprite{position:absolute;display:grid;place-items:center;overflow:hidden;white-space:nowrap;user-select:none;transform:translate(-50%,-50%);font-size:40px}
.game-sprite img{width:100%;height:100%;object-fit:contain;pointer-events:none}
.game-platform{position:absolute;border-radius:5px;background:#72563c;border:1px solid #4b3828}
.game-help{color:#cbd5e1;font-size:13px}`;

  const js = `// Moteur autonome Motamii : scènes, sprites, plateformes, physique et contrôles.
const LEVEL = ${safeJson(project)};
(() => {
  const viewport = document.getElementById("game-viewport");
  const world = document.getElementById("game-world");
  const navigation = document.getElementById("scene-navigation");
  let activeSceneId = LEVEL.activeSceneId;
  const sprites = new Map();
  const platforms = new Map();
  const keys = new Set();
  const controlledName = LEVEL.controlledSpriteName;
  const controlledEntry = controlledName ? LEVEL.sprites[controlledName] : null;
  if (controlledEntry && !controlledEntry.physics) {
    controlledEntry.physics = { vx: 0, vy: 0, gravity: 1200, bounce: 0, grounded: false };
  }
  const controlledPhysics = controlledEntry && controlledEntry.physics;
  const moveSpeed = 220;
  const jumpSpeed = 520;
  let previousFrame = 0;
  let animationFrame = 0;
  let costumeClock = 0;
  const costumeInterval = 180;

  world.style.width = LEVEL.worldSize.width + "px";
  world.style.height = LEVEL.worldSize.height + "px";

  function addAppearance(node, value) {
    node.replaceChildren();
    const appearance = String(value || "⭐");
    if (/^(data:image\\/(?:png|jpeg|gif|webp|svg\\+xml);|https?:\\/\\/)/i.test(appearance)) {
      const image = document.createElement("img");
      image.alt = "";
      image.src = appearance;
      node.append(image);
    } else {
      node.textContent = appearance;
    }
  }

  for (const [key, sprite] of Object.entries(LEVEL.sprites)) {
    const node = document.createElement("div");
    node.className = "game-sprite";
    node.style.width = Math.max(24, sprite.radius * 2) + "px";
    node.style.height = Math.max(24, sprite.radius * 2) + "px";
    world.append(node);
    sprites.set(key, { node, sprite });
    renderSprite(sprites.get(key));
  }

  for (const [key, platform] of Object.entries(LEVEL.platforms)) {
    const node = document.createElement("div");
    node.className = "game-platform";
    node.style.left = platform.x + "px";
    node.style.top = platform.y + "px";
    node.style.width = platform.width + "px";
    node.style.height = platform.height + "px";
    node.setAttribute("aria-label", platform.name || key);
    world.append(node);
    platforms.set(key, { node, platform });
  }

  function renderSprite(entry) {
    const { node, sprite } = entry;
    node.style.left = sprite.x + "px";
    node.style.top = sprite.y + "px";
    node.style.rotate = (sprite.direction || 0) + "deg";
    const costume = Array.isArray(sprite.costumes) && sprite.costumes.length
      ? sprite.costumes[sprite.costumeIndex || 0]
      : sprite.appearance;
    addAppearance(node, costume || sprite.appearance);
  }

  function renderNavigation() {
    navigation.replaceChildren();
    for (const scene of Object.values(LEVEL.scenes)) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = scene.name;
      if (scene.id === activeSceneId) button.setAttribute("aria-current", "page");
      button.addEventListener("click", () => switchScene(scene.id));
      navigation.append(button);
    }
  }

  function updateCamera() {
    const width = viewport.clientWidth;
    const height = viewport.clientHeight;
    const chosen = controlledName && sprites.get(controlledName);
    const target = chosen && chosen.sprite.sceneId === activeSceneId
      ? chosen.sprite
      : Array.from(sprites.values()).map((entry) => entry.sprite).find((sprite) =>
        (sprite.sceneId || "scene-1") === activeSceneId && sprite.physics);
    let x = target ? target.x - width / 2 : 0;
    let y = target ? target.y - height / 2 : 0;
    x = Math.max(0, Math.min(LEVEL.worldSize.width - width, x));
    y = Math.max(0, Math.min(LEVEL.worldSize.height - height, y));
    world.style.transform = "translate(" + (-x) + "px," + (-y) + "px)";
  }

  function switchScene(sceneId) {
    if (!LEVEL.scenes[sceneId]) return;
    activeSceneId = sceneId;
    keys.clear();
    viewport.style.background = LEVEL.scenes[sceneId].background || "#fff";
    for (const entry of sprites.values()) {
      entry.node.hidden = (entry.sprite.sceneId || "scene-1") !== sceneId;
    }
    for (const entry of platforms.values()) {
      entry.node.hidden = (entry.platform.sceneId || "scene-1") !== sceneId;
    }
    renderNavigation();
    updateCamera();
  }

  function isGameKeyTarget(target) {
    return target === viewport || target === document.body || target === document.documentElement;
  }

  window.addEventListener("keydown", (event) => {
    if (!isGameKeyTarget(event.target)) return;
    const key = event.key.toLowerCase();
    if (["arrowleft", "arrowright", " ", "a", "d"].includes(key)) {
      event.preventDefault();
      keys.add(key);
      viewport.focus({ preventScroll: true });
    }
  });

  window.addEventListener("keyup", (event) => {
    keys.delete(event.key.toLowerCase());
  });

  window.addEventListener("blur", () => keys.clear());
  viewport.addEventListener("pointerdown", () => viewport.focus({ preventScroll: true }));

  function updatePhysics(deltaSeconds) {
    for (const [key, entry] of sprites) {
      const sprite = entry.sprite;
      const physics = sprite.physics;
      if (!physics || (sprite.sceneId || "scene-1") !== activeSceneId) continue;

      if (key === controlledName) {
        const left = keys.has("arrowleft") || keys.has("a");
        const right = keys.has("arrowright") || keys.has("d");
        physics.vx = left === right ? 0 : (left ? -moveSpeed : moveSpeed);
        if ((keys.has(" ") ) && physics.grounded) {
          physics.vy = -jumpSpeed;
          physics.grounded = false;
        }
      }

      const radius = sprite.radius || 20;
      const oldX = sprite.x;
      const oldY = sprite.y;
      const oldBottom = oldY + radius;
      physics.vy += (physics.gravity || 0) * deltaSeconds;
      sprite.x += (physics.vx || 0) * deltaSeconds;
      sprite.y += physics.vy * deltaSeconds;
      physics.grounded = false;

      const minX = radius;
      const maxX = LEVEL.worldSize.width - radius;
      if (sprite.x < minX) { sprite.x = minX; if (physics.vx < 0) physics.vx = 0; }
      if (sprite.x > maxX) { sprite.x = maxX; if (physics.vx > 0) physics.vx = 0; }

      if (physics.vy >= 0) {
        const newBottom = sprite.y + radius;
        for (const { platform } of platforms.values()) {
          if ((platform.sceneId || "scene-1") !== activeSceneId) continue;
          const horizontalOverlap = sprite.x + radius > platform.x &&
            sprite.x - radius < platform.x + platform.width;
          const crossedTop = oldBottom <= platform.y && newBottom >= platform.y;
          if (horizontalOverlap && crossedTop) {
            sprite.y = platform.y - radius;
            physics.vy = 0;
            physics.grounded = true;
          }
        }
      }

      const floor = LEVEL.worldSize.height - radius;
      if (sprite.y >= floor) {
        sprite.y = floor;
        if (physics.vy > 0) physics.vy = 0;
        physics.grounded = true;
      }
      if (sprite.y < radius) {
        sprite.y = radius;
        if (physics.vy < 0) physics.vy = 0;
      }
      if (sprite.x !== oldX || sprite.y !== oldY) renderSprite(entry);
    }
  }

  function resolveSpriteCollisions() {
    const active = Array.from(sprites.values()).filter(({ sprite }) =>
      sprite.physics && (sprite.sceneId || "scene-1") === activeSceneId
    );
    for (let i = 0; i < active.length; i += 1) {
      for (let j = i + 1; j < active.length; j += 1) {
        const first = active[i].sprite;
        const second = active[j].sprite;
        const dx = second.x - first.x;
        const dy = second.y - first.y;
        const distance = Math.hypot(dx, dy);
        const minDistance = (first.radius || 20) + (second.radius || 20);
        if (distance >= minDistance) continue;

        const nx = distance > 0.0001 ? dx / distance : 1;
        const ny = distance > 0.0001 ? dy / distance : 0;
        const overlap = minDistance - distance;
        first.x -= nx * overlap / 2;
        first.y -= ny * overlap / 2;
        second.x += nx * overlap / 2;
        second.y += ny * overlap / 2;

        const firstPhysics = first.physics;
        const secondPhysics = second.physics;
        const relativeVelocity = (secondPhysics.vx - firstPhysics.vx) * nx +
          (secondPhysics.vy - firstPhysics.vy) * ny;
        if (relativeVelocity < 0) {
          const restitution = Math.min(firstPhysics.bounce || 0, secondPhysics.bounce || 0);
          const impulse = -(1 + restitution) * relativeVelocity / 2;
          firstPhysics.vx -= impulse * nx;
          firstPhysics.vy -= impulse * ny;
          secondPhysics.vx += impulse * nx;
          secondPhysics.vy += impulse * ny;
          if (ny < -0.5) secondPhysics.grounded = true;
          if (ny > 0.5) firstPhysics.grounded = true;
        }
        renderSprite(active[i]);
        renderSprite(active[j]);
      }
    }
  }

  function advanceCostumes(deltaMs) {
    costumeClock += deltaMs;
    if (costumeClock < costumeInterval) return;
    const steps = Math.floor(costumeClock / costumeInterval);
    costumeClock %= costumeInterval;
    for (const entry of sprites.values()) {
      const { sprite } = entry;
      if ((sprite.sceneId || "scene-1") !== activeSceneId ||
          !Array.isArray(sprite.costumes) || sprite.costumes.length < 2) continue;
      sprite.costumeIndex = ((sprite.costumeIndex || 0) + steps) % sprite.costumes.length;
      renderSprite(entry);
    }
  }

  function frame(timestamp) {
    const delta = previousFrame ? Math.min((timestamp - previousFrame) / 1000, 0.05) : 0;
    previousFrame = timestamp;
    if (delta > 0) {
      updatePhysics(delta);
      resolveSpriteCollisions();
      advanceCostumes(delta * 1000);
      updateCamera();
    }
    animationFrame = window.requestAnimationFrame(frame);
  }

  window.addEventListener("resize", updateCamera);
  switchScene(activeSceneId);
  viewport.focus({ preventScroll: true });
  animationFrame = window.requestAnimationFrame(frame);
  window.motamiiGame = {
    switchScene,
    getActiveScene: () => activeSceneId,
    getLevel: () => LEVEL,
    stop: () => { if (animationFrame) window.cancelAnimationFrame(animationFrame); keys.clear(); },
  };
})();`;

  return { level: project, files: { "index.html": html, "styles.css": css, "main.js": js } };
}
