import { parseLevelProject } from "./levelSerializer.js";
import { convertEditorBlocks, getEditorEventHandlers } from "./editorRuntime.js";
import { validateAuthConfig } from "./authConfig.js";

const safeJson = (value) => JSON.stringify(value)
  .replace(/</g, "\\u003c")
  .replace(/\\u2028/g, "\\u2028")
  .replace(/\\u2029/g, "\\u2029");

export function generateGameProject({ name = "Jeu Motamii", level, blocks = [], authConfig = null } = {}) {
  const project = parseLevelProject(level);
  const runtimeAuthConfig = authConfig ? validateAuthConfig(authConfig) : null;
  if (runtimeAuthConfig && runtimeAuthConfig.provider !== "supabase") throw new Error("Les jeux exportés prennent actuellement en charge Supabase Auth uniquement.");
  const collectNestedBlocks = (items) => (items || []).flatMap((block) => block && typeof block === "object"
    ? [block, ...collectNestedBlocks(block.then), ...collectNestedBlocks(block.else), ...collectNestedBlocks(block.body)]
    : []);
  const allEditorBlocks = collectNestedBlocks(blocks);
  const compiled = convertEditorBlocks(blocks);
  const supportedEventTypes = new Set([
    "event-key-down", "event-key-up", "event-click", "event-double-click",
    "event-pointer-down", "event-pointer-up", "event-scene-enter", "event-sprite-enter",
  ]);
  const eventBlocks = allEditorBlocks.filter((block) => String(block.type || "").startsWith("event-"));
  const unsupportedEvents = eventBlocks
    .filter((block) => !supportedEventTypes.has(block.type))
    .map((block) => "Événement non pris en charge : " + block.type);
  const unsupportedViews = allEditorBlocks
    .filter((block) => ["data-table", "data-cards"].includes(block.type))
    .map((block) => block.type + " : les vues de données sont disponibles dans les projets web, pas dans les jeux 2D.");
  const eventRecords = getEditorEventHandlers(blocks);
  const eventWarnings = eventRecords.flatMap((handler) => handler.warnings || []);
  const exportWarnings = [...compiled.warnings, ...eventWarnings, ...unsupportedEvents, ...unsupportedViews];
  if (exportWarnings.length) {
    const error = new Error("Export interrompu : certains blocs ne sont pas pris en charge dans les jeux 2D. " + exportWarnings.join(" "));
    error.warnings = exportWarnings;
    throw error;
  }
  const eventHandlers = eventRecords.map(({ type, key, sceneId, spriteName, blocks: body }) => ({ type, key, sceneId, spriteName, blocks: body }));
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
      <div class="game-playback-controls" aria-label="Commandes de lecture">
        <button type="button" id="game-playback-toggle" aria-pressed="false">Pause</button>
        <button type="button" id="game-checkpoint-previous" aria-label="Point de sauvegarde précédent" disabled>Précédent</button>
        <button type="button" id="game-checkpoint-next" aria-label="Point de sauvegarde suivant" disabled>Suivant</button>
        <label for="game-timeline-seek">Position</label>
        <input id="game-timeline-seek" type="range" min="0" max="60000" step="50" value="0">
        <output id="game-timeline-position">0,0 s</output>
      </div>
      <div class="game-touch-controls" aria-label="Commandes tactiles">
        <div class="game-touch-directions">
          <button type="button" data-game-key="arrowleft" aria-label="Aller à gauche">←</button>
          <button type="button" data-game-key="arrowright" aria-label="Aller à droite">→</button>
        </div>
        <button type="button" class="game-touch-jump" data-game-key=" " aria-label="Sauter">SAUT</button>
      </div>
    </div>
    <section class="sprite-script-panel" aria-label="Commandes des scripts de sprites">
      <div class="sprite-script-heading"><strong>Scripts des sprites</strong><span id="sprite-script-status" aria-live="polite">Aucun script lancé</span></div>
      <div class="sprite-script-actions">
        <label for="sprite-script-picker">Sprite</label>
        <select id="sprite-script-picker" aria-label="Choisir un sprite"></select>
        <button type="button" id="sprite-script-start">Démarrer</button>
        <button type="button" id="sprite-script-pause">Pause</button>
        <button type="button" id="sprite-script-resume">Reprendre</button>
        <button type="button" id="sprite-script-stop">Arrêter</button>
        <button type="button" id="sprite-script-pause-all">Pause tout</button>
        <button type="button" id="sprite-script-resume-all">Reprendre tout</button>
        <button type="button" id="sprite-script-stop-all">Arrêter tout</button>
      </div>
    </section>
    <p class="game-help">Déplacement : ← → ou A / D · Saut : Espace (clavier ou commandes tactiles)</p>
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
.game-help{color:#cbd5e1;font-size:13px}
.game-playback-controls{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;padding:10px 12px;border-radius:10px;background:#1f2937;color:#e5e7eb;font-size:13px}
.game-playback-controls button{border:0;border-radius:7px;padding:7px 12px;background:#7658ee;color:white;font:inherit;cursor:pointer}
.game-playback-controls input{flex:1;min-width:120px;accent-color:#9b87f5}
.game-playback-controls output{min-width:48px;text-align:right;font-variant-numeric:tabular-nums}
.sprite-script-panel{margin-top:12px;padding:14px;border:1px solid #dbe2ef;border-radius:12px;background:#fff;color:#1f2937}
.sprite-script-heading{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:10px;font-size:14px}
#sprite-script-status{color:#64748b}
.sprite-script-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.sprite-script-actions label{font-size:13px;color:#475569}
.sprite-script-actions select,.sprite-script-actions button{min-height:36px;border:1px solid #cbd5e1;border-radius:8px;padding:6px 10px;background:#f8fafc;color:#1e293b;font:inherit}
.sprite-script-actions button{cursor:pointer}
.sprite-script-actions button:hover{background:#ede9fe;border-color:#a78bfa}
.sprite-script-actions button:focus-visible,.sprite-script-actions select:focus-visible{outline:2px solid #8b5cf6;outline-offset:2px}
@media(max-width:600px){.sprite-script-actions select{flex:1;min-width:130px}}
.game-touch-controls{position:absolute;z-index:10;left:12px;right:12px;bottom:12px;display:flex;align-items:flex-end;justify-content:space-between;pointer-events:none;touch-action:none}
.game-touch-directions{display:flex;gap:9px}
.game-touch-controls button{width:54px;height:54px;border:1px solid #ffffff66;border-radius:15px;background:#222638dc;color:#fff;font-size:25px;font-weight:700;box-shadow:0 3px 12px #0005;pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none}
.game-touch-controls button:active{background:#7658ee;border-color:#b7a5ff}
.game-touch-controls .game-touch-jump{width:70px;font-size:12px;letter-spacing:.5px}
@media (hover:hover) and (pointer:fine){.game-touch-controls{opacity:.55}}
`;

  const js = `// Moteur autonome Motamii : scènes, sprites, plateformes, physique et contrôles.
const LEVEL = ${safeJson(project)};
const PROGRAM = ${safeJson(compiled.blocks)};
const EVENTS = ${safeJson(eventHandlers)};
const AUTH_CONFIG = ${safeJson(runtimeAuthConfig)};
(() => {
  const viewport = document.getElementById("game-viewport");
  const world = document.getElementById("game-world");
  const navigation = document.getElementById("scene-navigation");
  let activeSceneId = LEVEL.activeSceneId;
  const sprites = new Map();
  const platforms = new Map();
  const audioPlayers = new Map();
  const videoPlayers = new Map();
  const keys = new Set();
  const variables = Object.create(null);
  const lists = Object.create(null);
  const costumeControlled = new Set();
  let instructionCount = 0;
  let stopped = false;
  let timelineOffsetMs = 0;
  let timelineAnchor = performance.now();
  let timelinePaused = false;
  let timelineGeneration = 0;
  const timelineTimers = new Map();
  const timelineTasks = [];
  const mediaTimelineOffsets = new Map();
  const mediaTimelineTiming = new WeakMap();
  const activeMediaBlocks = new Map();
  const activeTimelineTweens = new Map();
  const timelineTweenOrigins = new WeakMap();
  const playbackToggle = document.getElementById("game-playback-toggle");
  const timelineSeek = document.getElementById("game-timeline-seek");
  const timelinePosition = document.getElementById("game-timeline-position");
  const previousCheckpointButton = document.getElementById("game-checkpoint-previous");
  const nextCheckpointButton = document.getElementById("game-checkpoint-next");
  const mediaPlayingBeforePause = new Set();

  function timelineElapsed() {
    return Math.max(0, timelineOffsetMs + (timelinePaused ? 0 : performance.now() - timelineAnchor));
  }

  function updatePlaybackControls() {
    if (playbackToggle) {
      playbackToggle.textContent = timelinePaused ? "Reprendre" : "Pause";
      playbackToggle.setAttribute("aria-pressed", String(timelinePaused));
    }
    if (timelineSeek) timelineSeek.value = String(Math.min(Number(timelineSeek.max) || 60000, timelineElapsed()));
    if (timelinePosition) timelinePosition.textContent = (timelineElapsed() / 1000).toFixed(1).replace(".", ",") + " s";
    const currentIndex = getCurrentCheckpointIndex();
    if (previousCheckpointButton) previousCheckpointButton.disabled = !timelinePaused || currentIndex <= 0;
    if (nextCheckpointButton) nextCheckpointButton.disabled = !timelinePaused || currentIndex < 0 || currentIndex >= runtimeCheckpoints.length - 1;
  }

  function pauseTimeline() {
    if (stopped || timelinePaused) return;
    timelineOffsetMs = timelineElapsed();
    timelinePaused = true;
    for (const [key, player] of audioPlayers) {
      if (!player.paused && !player.ended) mediaPlayingBeforePause.add("audio:" + key);
      player.pause();
    }
    for (const [key, player] of videoPlayers) {
      if (!player.paused && !player.ended) mediaPlayingBeforePause.add("video:" + key);
      player.pause();
    }
    updatePlaybackControls();
  }

  function resumeTimeline() {
    if (stopped || !timelinePaused) return;
    timelineAnchor = performance.now();
    timelinePaused = false;
    for (const [key, player] of audioPlayers) {
      if (mediaPlayingBeforePause.has("audio:" + key)) {
        const playback = player.play();
        if (playback && typeof playback.catch === "function") playback.catch(() => {});
      }
    }
    for (const [key, player] of videoPlayers) {
      if (mediaPlayingBeforePause.has("video:" + key)) {
        const playback = player.play();
        if (playback && typeof playback.catch === "function") playback.catch(() => {});
      }
    }
    mediaPlayingBeforePause.clear();
    updatePlaybackControls();
  }

  function cancelTimelineTasks() {
    timelineGeneration += 1;
    for (const [timer, resolve] of timelineTimers) {
      window.clearTimeout(timer);
      resolve();
    }
    timelineTimers.clear();
    mediaPlayingBeforePause.clear();
    for (const player of audioPlayers.values()) { player.pause(); try { player.currentTime = 0; } catch {} }
    audioPlayers.clear();
    for (const player of videoPlayers.values()) { player.pause(); player.remove(); }
    videoPlayers.clear();
    return timelineGeneration;
  }

  function seekTimeline(milliseconds) {
    if (!timelinePaused || stopped) return false;
    const target = Number(milliseconds);
    if (!Number.isFinite(target) || target < 0 || target > 60000) return false;
    cancelTimelineTasks();
    timelineOffsetMs = target;
    timelineAnchor = performance.now();
    const restored = restoreRuntimeCheckpoint(target);
    if (restored) rescheduleTimelineActions(target);
    updatePlaybackControls();
    return true;
  }

  function timelineSleep(ms, generation = timelineGeneration) {
    return new Promise((resolve) => {
      if (stopped || generation !== timelineGeneration || ms <= 0) { resolve(); return; }
      const target = timelineElapsed() + ms;
      let timer;
      const check = () => {
        if (timer !== undefined) timelineTimers.delete(timer);
        if (stopped || generation !== timelineGeneration || timelineElapsed() >= target) {
          if (timer !== undefined) { window.clearTimeout(timer); timelineTimers.delete(timer); }
          resolve();
          return;
        }
        timer = window.setTimeout(check, 16);
        timelineTimers.set(timer, resolve);
      };
      check();
    });
  }

  function scheduleTimelineTask(startAtMs, action) {
    const generation = timelineGeneration;
    const task = (async () => {
      const delay = Math.max(0, Number(startAtMs) - timelineElapsed());
      if (delay > 0) await timelineSleep(delay, generation);
      if (!stopped && generation === timelineGeneration) await action();
    })();
    timelineTasks.push(task);
    return task;
  }

  async function waitForTimelineTasks() {
    while (timelineTasks.length) await Promise.all(timelineTasks.splice(0));
  }

  function resolveMediaTimeline(block) {
    if (block && typeof block === "object" && mediaTimelineTiming.has(block)) return mediaTimelineTiming.get(block);
    const track = block.type === "video-play" ? "video" : block.type;
    const fallbackDuration = track === "video" ? 3000 : 700;
    const rawDuration = Number(block.timelineDurationMs);
    const duration = Math.min(track === "video" ? 600000 : 10000, Math.max(100, Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : fallbackDuration));
    const offset = mediaTimelineOffsets.get(track) || 0;
    const rawStart = Number(block.timelineStartMs);
    const start = block.timelineStartMs !== undefined && Number.isFinite(rawStart) ? Math.max(0, rawStart) : offset;
    mediaTimelineOffsets.set(track, Math.max(offset, start + duration));
    const timing = { start, duration };
    if (block && typeof block === "object") mediaTimelineTiming.set(block, timing);
    return timing;
  }

  function scheduleMediaBlock(block, fromTime = timelineElapsed()) {
    const timing = resolveMediaTimeline(block);
    if (fromTime >= timing.start + timing.duration) return;
    const scheduledStart = Math.max(timing.start, fromTime);
    const seekMs = Math.max(0, fromTime - timing.start);
    if (block.type === "video-play") {
      const name = block.name || "video";
      scheduleTimelineTask(scheduledStart, () => {
        applyVideoAction({ type: "play", name, src: block.src, volume: block.volume, loop: block.loop, controls: block.controls, seekMs });
      });
      scheduleTimelineTask(timing.start + timing.duration, () => applyVideoAction({ type: "stop", name }));
      return;
    }
    const channel = block.type === "music-play" ? "music" : "sound";
    const name = channel === "music" ? "music" : block.name;
    scheduleTimelineTask(scheduledStart, () => {
      applyAudioAction({ type: "play", channel, name, src: block.src, volume: block.volume, loop: channel === "music" || block.loop, seekMs });
    });
    scheduleTimelineTask(timing.start + timing.duration, () => applyAudioAction({ type: "stop", channel, name }));
  }

  function scheduleTimelineTween(block) {
    const entry = sprites.get(String(block.name || "sprite"));
    if (!entry) return;
    const duration = Number(block.duration), fields = ["x", "y", "width", "height", "degrees"];
    const targets = fields.filter((field) => block[field] !== undefined);
    if (!Number.isFinite(duration) || duration < 40 || duration > 10000 || !targets.length || !["linear", "ease-in", "ease-out", "ease-in-out"].includes(block.easing || "linear")) return;
    const starts = timelineTweenOrigins.get(block) || Object.fromEntries(targets.map((field) => [field, field === "degrees" ? Number(entry.sprite.direction) || 0 : Number(entry.sprite[field] ?? (field === "width" || field === "height" ? entry.sprite.radius * 2 : 0))]));
    if (!timelineTweenOrigins.has(block)) timelineTweenOrigins.set(block, starts);
    const ends = Object.fromEntries(targets.map((field) => [field, Number(block[field])]));
    if (targets.some((field) => !Number.isFinite(ends[field]) || (["width", "height"].includes(field) && (ends[field] < 1 || ends[field] > 2000)))) return;
    const generation = timelineGeneration;
    const animate = async () => {
      if (generation !== timelineGeneration) return;
      const elapsed = block.timelineStartMs === undefined ? 0 : Math.max(0, timelineElapsed() - Number(block.timelineStartMs));
      if (elapsed >= duration) {
        for (const field of targets) { if (field === "degrees") entry.sprite.direction = ((ends[field] % 360) + 360) % 360; else entry.sprite[field] = ends[field]; }
        renderSprite(entry); return;
      }
      const remaining = duration - elapsed;
      const steps = Math.max(1, Math.ceil(remaining / 16));
      const ease = (t) => block.easing === "ease-in" ? t * t : block.easing === "ease-out" ? 1 - (1 - t) * (1 - t) : block.easing === "ease-in-out" ? t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2 : t;
      const initialProgress = elapsed / duration;
      for (let step = 1; step <= steps && !stopped && generation === timelineGeneration; step += 1) {
        const progress = ease(initialProgress + (1 - initialProgress) * step / steps);
        for (const field of targets) {
          const value = starts[field] + (ends[field] - starts[field]) * progress;
          if (field === "degrees") entry.sprite.direction = ((value % 360) + 360) % 360; else entry.sprite[field] = value;
        }
        renderSprite(entry);
        await timelineSleep(Math.min(16, remaining / steps), generation);
        if (generation !== timelineGeneration) return;
      }
    };
    return block.timelineStartMs !== undefined ? scheduleTimelineTask(block.timelineStartMs, animate) : animate();
  }

  function rescheduleTimelineActions(targetTime) {
    for (const block of activeMediaBlocks.values()) scheduleMediaBlock(block, targetTime);
    for (const block of activeTimelineTweens.values()) scheduleTimelineTween(block);
  }

  function valueOf(input) {
    if (input && typeof input === "object" && input.kind === "variable") return variables[input.name];
    if (input && typeof input === "object" && input.kind === "list") return lists[input.name];
    return input;
  }

  async function requestGameInput(block) {
    const name = String(block.name || "").trim();
    if (!/^[\\p{L}_$][\\p{L}\\p{N}_$-]{0,79}$/u.test(name)) throw new Error("Nom de variable de saisie invalide.");
    const kind = ["number", "password"].includes(block.inputKind) ? block.inputKind : "text";
    const overlay = document.createElement("div");
    overlay.setAttribute("role", "presentation");
    Object.assign(overlay.style, {
      position: "fixed", inset: "0", zIndex: "2147483000", display: "grid",
      placeItems: "center", padding: "20px", background: "rgba(12,18,32,.68)",
    });
    const form = document.createElement("form");
    form.setAttribute("role", "dialog");
    form.setAttribute("aria-modal", "true");
    form.setAttribute("aria-label", String(block.prompt || "Saisie"));
    Object.assign(form.style, {
      display: "grid", gap: "14px", width: "min(100%,420px)", padding: "22px",
      borderRadius: "14px", background: "#fff", color: "#182033",
      boxShadow: "0 18px 60px #0005", font: "16px system-ui,sans-serif",
    });
    const label = document.createElement("label");
    label.textContent = String(block.prompt || "Entre une valeur");
    label.style.fontWeight = "650";
    const field = document.createElement("input");
    field.type = kind;
    field.autocomplete = kind === "password" ? "current-password" : "off";
    field.inputMode = kind === "number" ? "decimal" : "text";
    Object.assign(field.style, {
      width: "100%", minHeight: "46px", padding: "10px 12px",
      border: "1px solid #cbd2df", borderRadius: "8px", font: "inherit",
    });
    label.append(field);
    const actions = document.createElement("div");
    Object.assign(actions.style, { display: "flex", justifyContent: "flex-end", gap: "8px" });
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "Annuler";
    const submit = document.createElement("button");
    submit.type = "submit";
    submit.textContent = "Valider";
    for (const button of [cancel, submit]) Object.assign(button.style, {
      minHeight: "42px", padding: "8px 14px", border: "0", borderRadius: "8px",
      background: button === submit ? "#7658ee" : "#edf0f5",
      color: button === submit ? "#fff" : "#273247", font: "inherit", cursor: "pointer",
    });
    actions.append(cancel, submit);
    form.append(label, actions);
    overlay.append(form);
    document.body.append(overlay);
    return await new Promise((resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        overlay.remove();
        resolve(value);
      };
      cancel.addEventListener("click", () => finish(null));
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (kind === "number") {
          const number = Number(field.value);
          if (!field.value.trim() || !Number.isFinite(number)) {
            field.setCustomValidity("Entre un nombre valide.");
            field.reportValidity();
            return;
          }
          finish(number);
        } else finish(field.value);
      });
      overlay.addEventListener("keydown", (event) => {
        if (event.key === "Escape") { event.preventDefault(); finish(null); }
      });
      field.addEventListener("input", () => field.setCustomValidity(""));
      field.focus();
    });
  }

  let authSession = null;
  function requireAuthConfig() {
    if (!AUTH_CONFIG || AUTH_CONFIG.provider !== "supabase") throw new Error("Configure Supabase Auth dans Motamii avant d’utiliser ces blocs.");
    if (!/^https:\\/\\//i.test(AUTH_CONFIG.endpoint || "") || !AUTH_CONFIG.publicKey || /(service[_ -]?role|secret|private|admin)/i.test(AUTH_CONFIG.publicKey)) {
      throw new Error("La configuration Supabase publique de ce jeu est invalide.");
    }
    return AUTH_CONFIG;
  }
  async function authRequest(path, options = {}) {
    const config = requireAuthConfig();
    if (options.authenticated && authSession?.refresh_token) {
      const expiresAt = Number(authSession.expires_at || 0);
      if (expiresAt && expiresAt * 1000 <= Date.now() + 60000) {
        const refreshed = await authRequest("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: authSession.refresh_token } });
        if (!refreshed?.access_token) throw new Error("La session Supabase n’a pas pu être renouvelée.");
        authSession = { ...authSession, ...refreshed, expires_at: refreshed.expires_at || Math.floor(Date.now() / 1000 + Number(refreshed.expires_in || 3600)) };
      }
    }
    const headers = { apikey: config.publicKey, Accept: "application/json", ...(options.headers || {}) };
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    if (options.authenticated && authSession && authSession.access_token) headers.Authorization = "Bearer " + authSession.access_token;
    const response = await fetch(config.endpoint + path, {
      method: options.method || "GET",
      headers,
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
    const raw = await response.text();
    let data = null;
    try { data = raw ? JSON.parse(raw) : null; } catch { data = { message: raw || "Réponse illisible du fournisseur." }; }
    if (!response.ok) throw new Error(String(data?.msg || data?.message || data?.error_description || data?.error || ("Erreur Supabase HTTP " + response.status)).slice(0, 500));
    return data;
  }
  async function runAuthOperation(statusVariable, operation) {
    try { await operation(); variables[statusVariable] = "ok"; }
    catch (error) { variables[statusVariable] = "error: " + String(error?.message || error).slice(0, 400); }
  }
  async function runCloudOperation(statusVariable, operation) {
    try { await operation(); variables[statusVariable] = "ok"; }
    catch (error) { variables[statusVariable] = "error: " + String(error?.message || error).slice(0, 400); }
  }

  let realtimeClientPromise = null;
  const roomSubscriptions = new Map();
  const roomSyncLoops = new Map();
  async function getRealtimeClient() {
    if (!authSession?.access_token || !authSession?.user?.id) throw new Error("Connecte un utilisateur avant d’utiliser le multijoueur.");
    const config = requireAuthConfig();
    if (!realtimeClientPromise) {
      realtimeClientPromise = import("https://esm.sh/@supabase/supabase-js@2")
        .then(({ createClient }) => createClient(config.endpoint, config.publicKey, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
          global: { headers: { "X-Client-Info": "motamii-game-runtime" } },
        }))
        .catch((error) => { realtimeClientPromise = null; throw new Error("Impossible de charger le client temps réel Supabase : " + String(error?.message || error).slice(0, 240)); });
    }
    const client = await realtimeClientPromise;
    if (authSession.refresh_token && Number(authSession.expires_at || 0) * 1000 <= Date.now() + 60000) {
      const refreshed = await authRequest("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: authSession.refresh_token } });
      if (!refreshed?.access_token) throw new Error("La session Supabase n’a pas pu être renouvelée.");
      authSession = { ...authSession, ...refreshed, expires_at: refreshed.expires_at || Math.floor(Date.now() / 1000 + Number(refreshed.expires_in || 3600)) };
    }
    await client.realtime.setAuth(authSession.access_token);
    return client;
  }
  function roomUuid(value) {
    const id = String(value || "").trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new Error("Identifiant de salon invalide.");
    return id;
  }
  async function roomRequest(path, options = {}) {
    if (!authSession?.access_token) throw new Error("Connecte un utilisateur avant d’utiliser les salons.");
    return authRequest(path, { ...options, authenticated: true });
  }
  async function stopRoomSubscription(roomId) {
    const id = roomUuid(roomId);
    const timer = roomSyncLoops.get(id);
    if (timer) { clearInterval(timer); roomSyncLoops.delete(id); }
    const stop = roomSubscriptions.get(id);
    roomSubscriptions.delete(id);
    if (stop) await stop();
  }
  async function cleanupGameRealtime() {
    for (const timer of roomSyncLoops.values()) clearInterval(timer);
    roomSyncLoops.clear();
    const stops = [...roomSubscriptions.values()];
    roomSubscriptions.clear();
    await Promise.allSettled(stops.map((stop) => Promise.resolve().then(stop)));
  }
  async function subscribeGameRoom(roomId, block) {
    const id = roomUuid(roomId);
    await stopRoomSubscription(id);
    const client = await getRealtimeClient();
    const channel = client.channel("motamii-room:" + id, { config: { private: true, presence: { key: String(authSession.user.id) } } });
    channel
      .on("postgres_changes", { event: "*", schema: "public", table: "motamii_game_room_events", filter: "room_id=eq." + id }, (change) => {
        const row = change.new || change.old || {};
        if (row.event_name) variables[block.eventVariable || "lastRoomEvent"] = { name: row.event_name, payload: row.payload ?? null, senderId: row.sender_id || null, createdAt: row.created_at || null };
        if (row.event_name === "motamii_state_sync") variables[block.stateVariable || "remoteGameState"] = row.payload?.state ?? row.payload ?? null;
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "motamii_game_room_players", filter: "room_id=eq." + id }, async () => {
        try {
          const query = new URLSearchParams({ select: "user_id,player_role,joined_at", room_id: "eq." + id, order: "joined_at.asc" });
          variables[block.playersVariable || "roomPlayers"] = await roomRequest("/rest/v1/motamii_game_room_players?" + query.toString());
        } catch (error) { variables[block.statusVariable || "roomStatus"] = "error: " + String(error?.message || error).slice(0, 300); }
      })
      .on("presence", { event: "sync" }, () => {
        variables[block.presenceVariable || "roomPresence"] = Object.values(channel.presenceState() || {}).flat();
      })
      .on("presence", { event: "join" }, () => { variables[block.presenceVariable || "roomPresence"] = Object.values(channel.presenceState() || {}).flat(); })
      .on("presence", { event: "leave" }, () => { variables[block.presenceVariable || "roomPresence"] = Object.values(channel.presenceState() || {}).flat(); });
    const unsubscribe = await new Promise((resolve, reject) => {
      let settled = false;
      channel.subscribe(async (status, error) => {
        if (status === "SUBSCRIBED") {
          try {
            await channel.track({ user_id: authSession.user.id, online_at: new Date().toISOString() });
            variables[block.statusVariable || "roomStatus"] = "connected";
            if (!settled) { settled = true; resolve(async () => { await client.removeChannel(channel); }); }
          } catch (trackError) {
            variables[block.statusVariable || "roomStatus"] = "error: " + String(trackError?.message || trackError).slice(0, 300);
            if (!settled) { settled = true; reject(trackError); }
          }
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          variables[block.statusVariable || "roomStatus"] = "reconnecting";
          if (!settled) { settled = true; reject(error || new Error("Connexion temps réel impossible.")); }
        } else if (status === "CLOSED") {
          variables[block.statusVariable || "roomStatus"] = "disconnected";
          if (!settled) { settled = true; reject(error || new Error("Canal fermé avant connexion.")); }
        }
      });
    });
    roomSubscriptions.set(id, unsubscribe);
    const query = new URLSearchParams({ select: "user_id,player_role,joined_at", room_id: "eq." + id, order: "joined_at.asc" });
    variables[block.playersVariable || "roomPlayers"] = await roomRequest("/rest/v1/motamii_game_room_players?" + query.toString());
    variables[block.presenceVariable || "roomPresence"] = Object.values(channel.presenceState() || {}).flat();
    return true;
  }
  async function chooseGameMedia(kind = "all") {
    const accepted = {
      image: "image/png,image/jpeg,image/webp,image/gif",
      audio: "audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/aac,audio/webm",
      video: "video/mp4,video/webm,video/ogg,video/x-m4v",
      all: "image/png,image/jpeg,image/webp,image/gif,audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/aac,audio/webm,video/mp4,video/webm,video/ogg,video/x-m4v",
    };
    if (!Object.prototype.hasOwnProperty.call(accepted, kind)) throw new Error("Type de média non pris en charge.");
    return new Promise((resolve, reject) => {
      const picker = document.createElement("input");
      picker.type = "file";
      picker.accept = accepted[kind];
      picker.hidden = true;
      document.body.appendChild(picker);
      let settled = false;
      const finish = (value, error) => {
        if (settled) return;
        settled = true;
        picker.remove();
        if (error) reject(error);
        else resolve(value);
      };
      picker.addEventListener("cancel", () => finish(null), { once: true });
      picker.addEventListener("change", () => {
        const file = picker.files && picker.files[0];
        if (!file) return finish(null);
        if (!Object.values(accepted).some((types) => types.split(",").includes(file.type))
          || (kind !== "all" && !file.type.startsWith(kind + "/"))) {
          return finish(null, new Error("Le type de fichier choisi ne correspond pas au bloc."));
        }
        if (file.size > 8 * 1024 * 1024) return finish(null, new Error("Le fichier média dépasse la limite de 8 Mo."));
        const reader = new FileReader();
        reader.onerror = () => finish(null, new Error("Impossible de lire ce fichier média."));
        reader.onload = () => finish({
          dataUrl: String(reader.result || ""),
          name: String(file.name || "").slice(0, 255),
          type: file.type,
        });
        reader.readAsDataURL(file);
      }, { once: true });
      picker.click();
    });
  }

  function parseGameJsonPath(path = "") {
    const source = String(path ?? "").trim();
    if (!source) return [];
    const parts = source.replaceAll("[", ".").replaceAll("]", "").split(".");
    const forbidden = new Set(["__proto__", "prototype", "constructor"]);
    if (parts.some((part) => !part || forbidden.has(part))) throw new Error("Chemin JSON invalide ou interdit.");
    return parts;
  }

  function getGameJsonPath(source, path = "") {
    let value = source;
    for (const key of parseGameJsonPath(path)) {
      if (value === null || value === undefined || !Object.prototype.hasOwnProperty.call(Object(value), key)) return undefined;
      value = value[key];
    }
    return value;
  }

  function applyAudioAction(action) {
    const key = action.channel === "music" ? "music" : "sound:" + action.name;
    if (action.type === "stop") {
      const targets = action.channel === "sound" && !action.name
        ? Array.from(audioPlayers.keys()).filter((item) => item.startsWith("sound:"))
        : [key];
      for (const target of targets) {
        const player = audioPlayers.get(target);
        if (player) { player.pause(); player.currentTime = 0; audioPlayers.delete(target); }
      }
      return;
    }
    if (action.type === "volume") {
      const player = audioPlayers.get(key);
      if (player) player.volume = Math.max(0, Math.min(1, Number(action.volume)));
      return;
    }
    if (action.type === "play") {
      const previous = audioPlayers.get(key);
      if (previous) { previous.pause(); previous.currentTime = 0; }
      const player = new Audio(action.src);
      player.preload = "auto";
      player.loop = Boolean(action.loop);
      player.volume = Math.max(0, Math.min(1, Number(action.volume)));
      if (Number(action.seekMs) > 0) {
        const seekSeconds = Number(action.seekMs) / 1000;
        const applySeek = () => { try { player.currentTime = seekSeconds; } catch {} };
        player.addEventListener("loadedmetadata", applySeek, { once: true });
        applySeek();
      }
      audioPlayers.set(key, player);
      const playback = player.play();
      if (playback && typeof playback.catch === "function") playback.catch((error) => console.warn("Lecture audio impossible :", error));
    }
  }

  function applyVideoAction(action) {
    const current = videoPlayers.get(action.name);
    if (action.type === "pause") { if (current) current.pause(); return; }
    if (action.type === "resume") {
      if (current) {
        const playback = current.play();
        if (playback && typeof playback.catch === "function") playback.catch((error) => console.warn("Lecture vidéo impossible :", error));
      }
      return;
    }
    if (action.type === "stop") {
      if (current) {
        current.pause();
        try { current.currentTime = 0; } catch {}
        current.removeAttribute("src");
        current.load();
        current.remove();
        videoPlayers.delete(action.name);
      }
      return;
    }
    if (action.type === "volume") { if (current) current.volume = Math.max(0, Math.min(1, Number(action.volume))); return; }
    if (action.type === "play") {
      if (current) { current.pause(); current.remove(); }
      const player = document.createElement("video");
      player.src = action.src;
      player.controls = action.controls !== false;
      player.playsInline = true;
      player.preload = "metadata";
      player.loop = Boolean(action.loop);
      player.volume = Math.max(0, Math.min(1, Number(action.volume)));
      if (Number(action.seekMs) > 0) {
        const seekSeconds = Number(action.seekMs) / 1000;
        const applySeek = () => { try { player.currentTime = seekSeconds; } catch {} };
        player.addEventListener("loadedmetadata", applySeek, { once: true });
        applySeek();
      }
      player.className = "motamii-video-player";
      player.dataset.videoName = action.name;
      player.style.position = "absolute";
      player.style.right = "12px";
      player.style.bottom = "12px";
      player.style.width = "min(360px, calc(100% - 24px))";
      player.style.maxHeight = "42%";
      player.style.zIndex = "20";
      player.style.background = "#000";
      player.style.borderRadius = "8px";
      player.style.objectFit = "contain";
      viewport.appendChild(player);
      videoPlayers.set(action.name, player);
      const playback = player.play();
      if (playback && typeof playback.catch === "function") playback.catch((error) => console.warn("Lecture vidéo impossible :", error));
    }
  }

  function cleanupGameMedia() {
    for (const player of audioPlayers.values()) {
      try { player.pause(); player.currentTime = 0; } catch {}
    }
    audioPlayers.clear();
    for (const player of videoPlayers.values()) {
      try { player.pause(); player.removeAttribute("src"); player.load(); player.remove(); } catch {}
    }
    videoPlayers.clear();
  }
  window.addEventListener("pagehide", () => {
    cleanupGameMedia();
    void cleanupGameRealtime();
  }, { once: true });

  function testCondition(condition) {
    if (!condition || typeof condition !== "object" || !condition.operator) return Boolean(valueOf(condition));
    const left = valueOf(condition.left), right = valueOf(condition.right);
    switch (condition.operator) {
      case "==": return left === right;
      case "!=": return left !== right;
      case ">": return Number(left) > Number(right);
      case ">=": return Number(left) >= Number(right);
      case "<": return Number(left) < Number(right);
      case "<=": return Number(left) <= Number(right);
      case "contains": return Array.isArray(left) || typeof left === "string" ? left.includes(right) : false;
      default: return false;
    }
  }

  async function runScript(script, lifecycle = null) {
    const generation = timelineGeneration;
    let steps = 0;
    let stoppedHere = false;
    async function execute(stack, isRoot = false) {
      for (const block of stack || []) {
        if (isRoot && block && block.type !== "set-sprite-scene" && block.sceneId && block.sceneId !== activeSceneId) continue;
        steps += 1;
        instructionCount += 1;
        if (steps > 10000 || instructionCount > 100000) throw new Error("Limite d’instructions atteinte.");
        if (stoppedHere || generation !== timelineGeneration || lifecycle?.stopped) return;
        if (lifecycle) await lifecycle.waitWhilePaused();
        if (stoppedHere || generation !== timelineGeneration || lifecycle?.stopped) return;
        switch (block.type) {
          case "media-input": {
            const name = String(block.name || "").trim();
            const kind = String(block.mediaKind || "all");
            if (!/^[\\p{L}_$][\\p{L}\\p{N}_$-]{0,79}$/u.test(name)) throw new Error("Nom de variable média invalide.");
            const media = await chooseGameMedia(kind);
            if (media) {
              variables[name] = media.dataUrl;
              variables[name + "Name"] = media.name;
              variables[name + "Type"] = media.type;
            }
            break;
          }
          case "auth-sign-up":
          case "auth-sign-in": {
            const statusVariable = String(block.statusVariable || "authStatus");
            const userVariable = String(block.userVariable || "authUser");
            await runAuthOperation(statusVariable, async () => {
              const email = String(valueOf(block.email) ?? "").trim();
              const password = String(valueOf(block.password) ?? "");
              if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email) || password.length < 6 || password.length > 256) throw new Error("Adresse e-mail ou mot de passe invalide.");
              const data = block.type === "auth-sign-up"
                ? await authRequest("/auth/v1/signup", { method: "POST", body: { email, password } })
                : await authRequest("/auth/v1/token?grant_type=password", { method: "POST", body: { email, password } });
              if (data?.access_token && data?.user) authSession = data;
              variables[userVariable] = data?.user || data || null;
              if (block.type === "auth-sign-in" && !authSession) throw new Error("Le fournisseur n’a pas retourné de session valide.");
            });
            break;
          }
          case "auth-sign-out": {
            const statusVariable = String(block.statusVariable || "authStatus");
            await runAuthOperation(statusVariable, async () => {
              if (authSession?.access_token) await authRequest("/auth/v1/logout", { method: "POST", authenticated: true });
              authSession = null;
            });
            break;
          }
          case "auth-get-profile": {
            const statusVariable = String(block.statusVariable || "authStatus");
            const userVariable = String(block.userVariable || "authUser");
            await runAuthOperation(statusVariable, async () => {
              if (!authSession?.access_token) { variables[userVariable] = null; return; }
              const user = await authRequest("/auth/v1/user", { authenticated: true });
              authSession.user = user;
              variables[userVariable] = user;
            });
            break;
          }
          case "auth-require-user": {
            const user = authSession?.user || null;
            variables[block.userVariable || "authUser"] = user;
            await execute(user ? (block.then || []) : (block.else || []));
            break;
          }
          case "auth-update-profile": {
            const statusVariable = String(block.statusVariable || "authStatus");
            await runAuthOperation(statusVariable, async () => {
              if (!authSession?.access_token) throw new Error("Connecte un utilisateur avant de modifier son profil.");
              const displayName = String(valueOf(block.displayName) ?? "").trim().slice(0, 80);
              const avatarUrl = String(valueOf(block.avatarUrl) ?? "").trim();
              if (avatarUrl && (!/^https:\\/\\//i.test(avatarUrl) || avatarUrl.length > 2048)) throw new Error("L’avatar doit être une URL HTTPS valide.");
              const user = await authRequest("/auth/v1/user", { method: "PUT", authenticated: true, body: { data: { full_name: displayName, avatar_url: avatarUrl } } });
              authSession.user = user;
            });
            break;
          }
          case "auth-update-email": {
            const statusVariable = String(block.statusVariable || "authStatus");
            await runAuthOperation(statusVariable, async () => {
              if (!authSession?.access_token) throw new Error("Connecte un utilisateur avant de modifier ton adresse e-mail.");
              const email = String(valueOf(block.email) ?? "").trim();
              if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) throw new Error("Adresse e-mail invalide.");
              await authRequest("/auth/v1/user", { method: "PUT", authenticated: true, body: { email } });
            });
            break;
          }
          case "auth-reset-password":
          case "auth-resend-verification": {
            const statusVariable = String(block.statusVariable || "authStatus");
            await runAuthOperation(statusVariable, async () => {
              const email = String(valueOf(block.email) ?? "").trim();
              if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) throw new Error("Adresse e-mail invalide.");
              const path = block.type === "auth-reset-password" ? "/auth/v1/recover" : "/auth/v1/resend";
              const body = block.type === "auth-reset-password" ? { email } : { type: "signup", email };
              await authRequest(path, { method: "POST", body });
            });
            break;
          }
          case "cloud-variable":
          case "cloud-save": {
            const statusVariable = String(block.statusVariable || "cloudStatus");
            await runCloudOperation(statusVariable, async () => {
              if (!authSession?.access_token || !authSession.user?.id) throw new Error("Connecte un utilisateur avant d’enregistrer une variable cloud.");
              const appId = String(block.appId || "").trim();
              const key = String(block.key || "").trim();
              if (!appId || appId.length > 120 || !key || key.length > 120) throw new Error("Identifiant d’application ou clé cloud invalide.");
              const value = valueOf(block.data);
              const payload = { user_id: authSession.user.id, app_id: appId, variable_key: key, value: value === undefined ? null : value, updated_at: new Date().toISOString() };
              if (JSON.stringify(payload).length > 50000) throw new Error("La valeur cloud dépasse la taille maximale autorisée.");
              await authRequest("/rest/v1/motamii_user_variables?on_conflict=user_id%2Capp_id%2Cvariable_key", {
                method: "POST", authenticated: true, headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: payload,
              });
            });
            break;
          }
          case "cloud-read": {
            const statusVariable = String(block.statusVariable || "cloudStatus");
            await runCloudOperation(statusVariable, async () => {
              if (!authSession?.access_token) throw new Error("Connecte un utilisateur avant de lire une variable cloud.");
              const query = new URLSearchParams({ select: "value", app_id: "eq." + String(block.appId || ""), variable_key: "eq." + String(block.key || ""), limit: "1" });
              const rows = await authRequest("/rest/v1/motamii_user_variables?" + query.toString(), { authenticated: true });
              variables[block.targetVariable || "cloudValue"] = Array.isArray(rows) && rows.length ? rows[0].value : null;
            });
            break;
          }
          case "cloud-delete": {
            const statusVariable = String(block.statusVariable || "cloudStatus");
            await runCloudOperation(statusVariable, async () => {
              if (!authSession?.access_token) throw new Error("Connecte un utilisateur avant de supprimer une variable cloud.");
              const query = new URLSearchParams({ app_id: "eq." + String(block.appId || ""), variable_key: "eq." + String(block.key || "") });
              await authRequest("/rest/v1/motamii_user_variables?" + query.toString(), { method: "DELETE", authenticated: true });
            });
            break;
          }
          case "room-create": {
            const statusVariable = block.statusVariable || "roomStatus";
            try {
              if (!authSession?.access_token) throw new Error("Connecte un utilisateur avant de créer un salon.");
              const room = await roomRequest("/rest/v1/rpc/motamii_create_game_room", { method: "POST", body: {
                p_app_id: String(block.appId || "").trim(), p_room_name: String(block.roomName || "Salon de jeu").trim(), p_max_players: Number(block.maxPlayers || 8),
              } });
              const result = Array.isArray(room) ? room[0] : room;
              if (!result?.room_id || !result?.room_code) throw new Error("Supabase n’a pas retourné les informations du salon.");
              variables[block.roomVariable || "gameRoom"] = result;
              variables[block.codeVariable || "roomCode"] = result.room_code;
              variables[statusVariable] = "created";
            } catch (error) { variables[statusVariable] = "error: " + String(error?.message || error).slice(0, 400); }
            break;
          }
          case "room-join": {
            const statusVariable = block.statusVariable || "roomStatus";
            try {
              const room = await roomRequest("/rest/v1/rpc/motamii_join_game_room", { method: "POST", body: { p_room_code: String(valueOf(block.roomCode) || "").trim() } });
              const result = Array.isArray(room) ? room[0] : room;
              if (!result?.room_id) throw new Error("Salon introuvable ou complet.");
              variables[block.roomVariable || "gameRoom"] = result;
              variables[statusVariable] = "joined";
            } catch (error) { variables[statusVariable] = "error: " + String(error?.message || error).slice(0, 400); }
            break;
          }
          case "room-leave": {
            const statusVariable = block.statusVariable || "roomStatus";
            try {
              const roomId = valueOf(block.roomId);
              await roomRequest("/rest/v1/rpc/motamii_leave_game_room", { method: "POST", body: { p_room_id: roomUuid(roomId) } });
              await stopRoomSubscription(roomId);
              variables[statusVariable] = "left";
            } catch (error) { variables[statusVariable] = "error: " + String(error?.message || error).slice(0, 400); }
            break;
          }
          case "room-get-players": {
            const statusVariable = block.statusVariable || "roomStatus";
            try {
              const roomId = roomUuid(valueOf(block.roomId));
              const query = new URLSearchParams({ select: "user_id,player_role,joined_at", room_id: "eq." + roomId, order: "joined_at.asc" });
              variables[block.playersVariable || "roomPlayers"] = await roomRequest("/rest/v1/motamii_game_room_players?" + query.toString());
              variables[statusVariable] = "ok";
            } catch (error) { variables[statusVariable] = "error: " + String(error?.message || error).slice(0, 400); }
            break;
          }
          case "room-send-event": {
            const statusVariable = block.statusVariable || "roomStatus";
            try {
              const roomId = roomUuid(valueOf(block.roomId));
              const eventName = String(block.eventName || "").trim();
              const payload = valueOf(block.payload) ?? {};
              if (!/^[A-Za-z0-9_.:-]{1,64}$/.test(eventName) || JSON.stringify(payload).length > 16000) throw new Error("Événement invalide ou trop volumineux.");
              await roomRequest("/rest/v1/motamii_game_room_events", { method: "POST", headers: { Prefer: "return=minimal" }, body: {
                room_id: roomId, sender_id: authSession.user.id, event_name: eventName, payload,
              } });
              variables[statusVariable] = "sent";
            } catch (error) { variables[statusVariable] = "error: " + String(error?.message || error).slice(0, 400); }
            break;
          }
          case "room-listen": {
            const statusVariable = block.statusVariable || "roomStatus";
            try { await subscribeGameRoom(valueOf(block.roomId), block); }
            catch (error) { variables[statusVariable] = "error: " + String(error?.message || error).slice(0, 400); }
            break;
          }
          case "room-sync-state": {
            const statusVariable = block.statusVariable || "roomStatus";
            try {
              const roomId = roomUuid(valueOf(block.roomId));
              const intervalMs = Math.max(100, Math.min(2000, Number(block.intervalMs || 250)));
              let sendingState = false;
              const sendState = async () => {
                if (!authSession?.access_token || stopped || sendingState) return;
                sendingState = true;
                try {
                  const stateValue = valueOf(block.state);
                  const encoded = JSON.stringify(stateValue ?? null);
                  if (encoded.length > 16000) throw new Error("État synchronisé trop volumineux.");
                  await roomRequest("/rest/v1/motamii_game_room_events", { method: "POST", headers: { Prefer: "return=minimal" }, body: {
                    room_id: roomId, sender_id: authSession.user.id, event_name: "motamii_state_sync", payload: { state: stateValue ?? null },
                  } });
                } finally {
                  sendingState = false;
                }
              };
              const previous = roomSyncLoops.get(roomId);
              if (previous) clearInterval(previous);
              await sendState();
              roomSyncLoops.set(roomId, setInterval(() => { sendState().catch((error) => { variables[statusVariable] = "error: " + String(error?.message || error).slice(0, 300); }); }, intervalMs));
              variables[statusVariable] = "syncing";
            } catch (error) { variables[statusVariable] = "error: " + String(error?.message || error).slice(0, 400); }
            break;
          }
          case "api-request": {
            const method = String(block.method || "GET").toUpperCase();
            const responseVariable = String(block.responseVariable || "").trim();
            const statusVariable = String(block.statusVariable || "apiStatus").trim();
            const errorVariable = String(block.errorVariable || "apiError").trim();
            const body = String(block.body || "");
            let url;
            try { url = new URL(String(block.url || "")); } catch { throw new Error("URL API invalide."); }
            const headers = block.headers || {};
            const validHeaders = headers && typeof headers === "object" && !Array.isArray(headers)
              && Object.keys(headers).length <= 30
              && Object.entries(headers).every(([key, value]) =>
                /^[!#$%&'*+.^_|~0-9A-Za-z-]+$/.test(key) && typeof value === "string"
                && value.length <= 2000 && !/(authorization|cookie|api[-_]?key|token|secret)/i.test(key));
            if (!["http:", "https:"].includes(url.protocol)
              || !["GET", "POST", "PUT", "PATCH", "DELETE"].includes(method)
              || !responseVariable || !statusVariable || !errorVariable || !validHeaders
              || body.length > 50000 || (["GET", "DELETE"].includes(method) && body)) {
              throw new Error("Configuration de requête API invalide.");
            }
            try {
              const response = await fetch(url.href, {
                method,
                headers,
                ...(body && !["GET", "DELETE"].includes(method) ? { body } : {}),
              });
              const raw = await response.text();
              if (raw.length > 100000) throw new Error("La réponse API dépasse la taille autorisée.");
              let data = raw;
              try { data = raw ? JSON.parse(raw) : null; } catch {}
              variables[responseVariable] = data;
              variables[statusVariable] = Number(response.status) || 0;
              variables[errorVariable] = response.ok ? "" : "HTTP " + response.status;
            } catch (error) {
              variables[responseVariable] = null;
              variables[statusVariable] = 0;
              variables[errorVariable] = String(error?.message || error).slice(0, 1000);
            }
            break;
          }
          case "api-json-value": {
            const value = getGameJsonPath(variables[block.sourceVariable], block.path || "");
            variables[block.targetVariable] = value === undefined ? null : value;
            break;
          }
          case "api-json-keys": {
            const value = getGameJsonPath(variables[block.sourceVariable], block.path || "");
            if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Le chemin choisi ne désigne pas un objet JSON.");
            lists[block.targetList] = Object.keys(value);
            break;
          }
          case "api-json-to-list": {
            const value = getGameJsonPath(variables[block.sourceVariable], block.path || "");
            if (!Array.isArray(value)) throw new Error("Le chemin choisi ne désigne pas une liste JSON.");
            if (value.length > 10000) throw new Error("Cette liste dépasse la limite de 10 000 éléments.");
            lists[block.targetList] = value;
            break;
          }
          case "api-json-stringify": {
            const value = getGameJsonPath(variables[block.sourceVariable], block.path || "");
            variables[block.targetVariable] = value === undefined ? "" : JSON.stringify(value, null, 2);
            break;
          }
          case "api-json-display": {
            const value = getGameJsonPath(variables[block.sourceVariable], block.path || "");
            console.log(value === undefined ? "" : (typeof value === "string" ? value : JSON.stringify(value, null, 2)));
            break;
          }
          case "set-variable": variables[block.name] = valueOf(block.value); break;
          case "change-variable": variables[block.name] = (Number(variables[block.name]) || 0) + (Number(valueOf(block.value)) || 0); break;
          case "list-create": lists[block.name] = []; break;
          case "list-add": if (!Array.isArray(lists[block.name])) lists[block.name] = []; lists[block.name].push(valueOf(block.value)); break;
          case "list-remove": if (Array.isArray(lists[block.name])) lists[block.name].splice(block.index, 1); break;
          case "video-play":
            if (block.timelineStartMs === undefined || !activeMediaBlocks.has(block)) {
              activeMediaBlocks.set(block, block);
              scheduleMediaBlock(block);
            }
            break;
          case "video-pause":
          case "video-resume":
          case "video-stop":
            applyVideoAction({ type: block.type.slice(6), name: block.name || "video" });
            break;
          case "video-volume":
            applyVideoAction({ type: "volume", name: block.name || "video", volume: block.volume });
            break;
          case "audio-play":
          case "music-play":
            if (block.timelineStartMs === undefined || !activeMediaBlocks.has(block)) {
              activeMediaBlocks.set(block, block);
              scheduleMediaBlock(block);
            }
            break;
          case "audio-stop":
            applyAudioAction({ type: "stop", channel: "sound", name: block.name });
            break;
          case "audio-volume":
            applyAudioAction({ type: "volume", channel: block.channel, name: block.name, volume: block.volume });
            break;
          case "music-stop":
            applyAudioAction({ type: "stop", channel: "music", name: "music" });
            break;
          case "input": {
            const answer = await requestGameInput(block);
            variables[block.name] = answer;
            break;
          }
          case "validate-email": {
            const name = String(block.name || "").trim();
            if (!/^[\\p{L}_$][\\p{L}\\p{N}_$-]{0,79}$/u.test(name)) throw new Error("Nom de variable de validation e-mail invalide.");
            const address = String(valueOf(block.address) ?? "").trim();
            variables[name] = address.length <= 254 && /^[^\\s@<>]+@[^\\s@<>]+\\.[^\\s@<>]{2,}$/.test(address)
              && address.split("@")[0].length <= 64 && !address.includes("..");
            break;
          }
          case "generate-phone-number": {
            const name = String(block.name || "").trim();
            if (!/^[\\p{L}_$][\\p{L}\\p{N}_$-]{0,79}$/u.test(name)) throw new Error("Nom de variable de numéro invalide.");
            const digits = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10)).join("");
            variables[name] = "+999 " + digits.slice(0, 3) + " " + digits.slice(3, 6) + " " + digits.slice(6);
            break;
          }
          case "generate-email-address": {
            const name = String(block.name || "").trim();
            if (!/^[\\\\p{L}_$][\\\\p{L}\\\\p{N}_$-]{0,79}$/u.test(name)) throw new Error("Nom de variable d’adresse e-mail invalide.");
            const prefix = String(block.prefix || "utilisateur").toLowerCase().replace(/[^a-z0-9-]/g, "").replace(/^-+|-+$/g, "").slice(0, 24) || "utilisateur";
            const token = Array.from({ length: 8 }, () => Math.floor(Math.random() * 10)).join("");
            variables[name] = prefix + "-" + token + "@example.invalid";
            break;
          }
          case "text-concat": variables[block.name] = String(valueOf(block.first) ?? "") + String(valueOf(block.second) ?? ""); break;
          case "text-length": variables[block.name] = Array.from(String(valueOf(block.source) ?? "")).length; break;
          case "text-replace": variables[block.name] = String(valueOf(block.source) ?? "").split(String(block.search ?? "")).join(String(block.replacement ?? "")); break;
          case "text-split": variables[block.name] = String(valueOf(block.source) ?? "").split(String(block.separator ?? ",")); break;
          case "ai-generate":
          case "ai-summarize": {
            const endpoint = String(block.endpoint || "").trim();
            const responseVariable = String(block.responseVariable || "aiResponse").trim();
            const statusVariable = String(block.statusVariable || "aiStatus").trim();
            const errorVariable = String(block.errorVariable || "aiError").trim();
            const temperature = Number(block.temperature ?? 0.7);
            const validName = (name) => /^[\\p{L}_$][\\p{L}\\p{N}_$-]{0,79}$/u.test(name);
            let parsed;
            try { parsed = new URL(endpoint); } catch { throw new Error("Adresse du service IA invalide."); }
            if (!["http:", "https:"].includes(parsed.protocol)
              || ![responseVariable, statusVariable, errorVariable].every(validName)
              || !Number.isFinite(temperature) || temperature < 0 || temperature > 1
              || String(block.prompt ?? "").length > 12000
              || String(block.systemPrompt || "").length > 4000) {
              throw new Error("Configuration du bloc IA invalide.");
            }
            try {
              if (authSession?.access_token) await authRequest("/auth/v1/user", { authenticated: true });
              const response = await fetch(parsed.href, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "Accept": "application/json",
                  ...(authSession?.access_token ? { Authorization: "Bearer " + authSession.access_token } : {}),
                },
                body: JSON.stringify({
                  prompt: String(valueOf(block.prompt) ?? ""),
                  systemPrompt: String(block.systemPrompt || (block.type === "ai-summarize" ? "Résume fidèlement le texte fourni en conservant les informations essentielles. Réponds dans la même langue." : "")),
                  model: String(block.model || "default"),
                  temperature,
                }),
              });
              const raw = await response.text();
              if (raw.length > 100000) throw new Error("La réponse du service IA dépasse la taille autorisée.");
              let data;
              try { data = raw ? JSON.parse(raw) : null; } catch { data = { text: raw }; }
              if (!response.ok) throw new Error("HTTP " + response.status);
              const answer = typeof data === "string" ? data : data?.text ?? data?.output ?? data?.response;
              if (typeof answer !== "string") throw new Error("Le service IA doit renvoyer un champ texte : text, output ou response.");
              variables[responseVariable] = answer.slice(0, 50000);
              variables[statusVariable] = "success";
              variables[errorVariable] = "";
            } catch (error) {
              variables[responseVariable] = "";
              variables[statusVariable] = "error";
              variables[errorVariable] = String(error?.message || error).slice(0, 1000);
            }
            break;
          }
          case "sprite-create": {
            const name = String(block.name || "").trim();
            const x = Number(valueOf(block.x)), y = Number(valueOf(block.y));
            const radius = Number(block.radius ?? 20);
            if (!name || name.length > 80 || sprites.has(name)) throw new Error("Nom d’objet vide, trop long ou déjà utilisé : " + name);
            if (![x, y, radius].every(Number.isFinite) || radius < 1 || radius > 500) throw new Error("Position ou rayon du nouvel objet invalide.");
            const sprite = {
              name, x: Math.max(-100000, Math.min(100000, x)),
              y: Math.max(-100000, Math.min(100000, y)),
              direction: 0, appearance: String(block.appearance || "⭐"),
              costumes: Array.isArray(block.costumes) ? block.costumes.map(String) : [],
              costumeDurations: Array.isArray(block.costumeDurations) ? block.costumeDurations.map(Number) : [],
              costumeTimelineStarts: Array.isArray(block.costumeTimelineStarts) ? block.costumeTimelineStarts.map(Number) : [],
              costumeIndex: 0, radius, sceneId: activeSceneId,
            };
            LEVEL.sprites[name] = sprite;
            createSpriteNode(name, sprite);
            if (sprite.visible !== false && String(sprite.sceneId || "scene-1") === activeSceneId) {
              void runEvent("event-sprite-enter", name);
            }
            break;
          }
          case "sprite-delete": {
            const name = String(block.name || "").trim();
            const entry = sprites.get(name);
            if (!entry) throw new Error("Objet introuvable : " + name);
            stopSpriteScript(name);
            entry.node.remove();
            sprites.delete(name);
            spriteScriptOrigins.delete(name);
            delete LEVEL.sprites[name];
            costumeControlled.delete(name);
            if (name === controlledName) {
              controlledName = null;
              controlledPhysics = null;
              keys.clear();
            }
            updateCamera();
            break;
          }
          case "sprite-clone": {
            const sourceName = String(block.name || "").trim();
            const source = sprites.get(sourceName);
            if (!source) throw new Error("Objet à cloner introuvable : " + sourceName);
            const baseName = String(block.cloneName || (sourceName + "-copie")).trim();
            if (!baseName || baseName.length > 80) throw new Error("Nom du clone invalide.");
            let cloneName = baseName;
            let suffix = 2;
            while (sprites.has(cloneName)) {
              cloneName = baseName + "-" + suffix;
              suffix += 1;
              if (suffix > 1000) throw new Error("Impossible de trouver un nom libre pour le clone.");
            }
            const offsetX = Number(valueOf(block.offsetX ?? 24));
            const offsetY = Number(valueOf(block.offsetY ?? 24));
            if (![offsetX, offsetY].every(Number.isFinite)) throw new Error("Décalage du clone invalide.");
            const clone = JSON.parse(JSON.stringify(source.sprite));
            clone.name = cloneName;
            clone.x = Math.max(-100000, Math.min(100000, clone.x + offsetX));
            clone.y = Math.max(-100000, Math.min(100000, clone.y + offsetY));
            clone.sceneId = source.sprite.sceneId || activeSceneId;
            LEVEL.sprites[cloneName] = clone;
            spriteScriptOrigins.set(cloneName, spriteScriptOrigins.get(sourceName) || sourceName);
            createSpriteNode(cloneName, clone);
            if (costumeControlled.has(sourceName)) costumeControlled.add(cloneName);
            if (clone.visible !== false && String(clone.sceneId || "scene-1") === activeSceneId) {
              void runEvent("event-sprite-enter", cloneName);
            }
            break;
          }
          case "set-sprite-image": {
            const name = String(block.name || "sprite").trim();
            const entry = sprites.get(name);
            const src = String(block.src || "").trim();
            const remote = src.startsWith("http://") || src.startsWith("https://");
            const dataImage = ["data:image/png;base64,", "data:image/jpeg;base64,", "data:image/gif;base64,", "data:image/webp;base64,"].some((prefix) => src.startsWith(prefix));
            const imagePath = src.split("?")[0].split("#")[0].toLowerCase();
            const relative = !src.includes("..") && !src.startsWith("/") && !src.includes(":") && [".png", ".jpg", ".jpeg", ".gif", ".webp"].some((extension) => imagePath.endsWith(extension));
            if (!entry) throw new Error("Objet introuvable : " + name);
            if (!src || (!remote && !dataImage && !relative)) throw new Error("Source d’image invalide.");
            entry.sprite.appearance = src;
            entry.sprite.costumes = [];
            entry.sprite.costumeIndex = 0;
            renderSprite(entry);
            break;
          }
          case "set-sprite-size": {
            const name = String(block.name || "sprite").trim();
            const entry = sprites.get(name);
            const width = Number(block.width), height = Number(block.height);
            if (!entry) throw new Error("Objet introuvable : " + name);
            if (![width, height].every(Number.isFinite) || width < 1 || height < 1 || width > 2000 || height > 2000) throw new Error("Dimensions d’image invalides (1 à 2000 pixels).");
            entry.sprite.width = width;
            entry.sprite.height = height;
            renderSprite(entry);
            break;
          }
          case "show-sprite":
          case "hide-sprite": {
            const name = String(block.name || "sprite").trim();
            const entry = sprites.get(name);
            if (!entry) throw new Error("Objet introuvable : " + name);
            entry.sprite.visible = block.type === "show-sprite";
            renderSprite(entry);
            if (block.type === "hide-sprite") stopSpriteScript(name);
            else if (String(entry.sprite.sceneId || "scene-1") === activeSceneId) {
              void runEvent("event-sprite-enter", name);
            }
            break;
          }
          case "set-sprite-scene": {
            const name = String(block.name || "sprite").trim();
            const sceneId = String(valueOf(block.sceneId) || "").trim();
            if (!sprites.has(name)) throw new Error("Objet introuvable : " + name);
            if (!LEVEL.scenes[sceneId]) throw new Error("Scène introuvable : " + sceneId);
            moveSpriteToScene(name, sceneId);
            break;
          }
          case "move-sprite": {
            const entry = sprites.get(String(block.name || "sprite"));
            if (!entry) throw new Error("Objet introuvable : " + String(block.name || "sprite"));
            const distance = Number(valueOf(block.distance));
            if (!Number.isFinite(distance)) throw new Error("La distance doit être numérique.");
            const radians = (Number(entry.sprite.direction) || 0) * Math.PI / 180;
            entry.sprite.x = Math.max(-100000, Math.min(100000, entry.sprite.x + Math.cos(radians) * distance));
            entry.sprite.y = Math.max(-100000, Math.min(100000, entry.sprite.y + Math.sin(radians) * distance));
            renderSprite(entry);
            break;
          }
          case "set-sprite-position": {
            const entry = sprites.get(String(block.name || "sprite"));
            if (!entry) throw new Error("Objet introuvable : " + String(block.name || "sprite"));
            const x = Number(valueOf(block.x)), y = Number(valueOf(block.y));
            if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error("Les coordonnées doivent être numériques.");
            entry.sprite.x = Math.max(-100000, Math.min(100000, x));
            entry.sprite.y = Math.max(-100000, Math.min(100000, y));
            renderSprite(entry);
            break;
          }
          case "turn-sprite":
          case "set-sprite-direction": {
            const entry = sprites.get(String(block.name || "sprite"));
            if (!entry) throw new Error("Objet introuvable : " + String(block.name || "sprite"));
            const degrees = Number(valueOf(block.degrees));
            if (!Number.isFinite(degrees)) throw new Error("L’angle doit être numérique.");
            entry.sprite.direction = block.type === "turn-sprite"
              ? ((entry.sprite.direction + degrees) % 360 + 360) % 360
              : ((degrees % 360) + 360) % 360;
            renderSprite(entry);
            break;
          }
          case "set-sprite-costume":
          case "next-sprite-costume": {
            const entry = sprites.get(String(block.name || "sprite"));
            if (!entry) throw new Error("Objet introuvable : " + String(block.name || "sprite"));
            const costumes = entry.sprite.costumes;
            if (!Array.isArray(costumes) || !costumes.length) throw new Error("Aucun costume associé à cet objet.");
            const index = block.type === "next-sprite-costume"
              ? ((entry.sprite.costumeIndex || 0) + 1) % costumes.length
              : Number(block.index);
            if (!Number.isInteger(index) || index < 0 || index >= costumes.length) throw new Error("Index de costume invalide.");
            entry.sprite.costumeIndex = index;
            entry.sprite.appearance = costumes[index];
            costumeControlled.add(entry.sprite.name);
            renderSprite(entry);
            break;
          }
          case "tween-sprite": {
            if (block.timelineStartMs !== undefined) {
              if (!activeTimelineTweens.has(block)) {
                activeTimelineTweens.set(block, block);
                scheduleTimelineTween(block);
              }
            } else {
              const tweenTask = scheduleTimelineTween(block);
              if (tweenTask) await tweenTask;
            }
            break;
          }
          case "animate-sprite": {
            const entry = sprites.get(String(block.name || "sprite"));
            if (!entry) throw new Error("Objet introuvable : " + String(block.name || "sprite"));
            const costumes = entry.sprite.costumes;
            const duration = Number(block.duration), loops = Number(block.loops);
            if (!Array.isArray(costumes) || costumes.length < 2) throw new Error("Ajoute au moins deux costumes à cet objet pour l’animer.");
            if (!Number.isFinite(duration) || duration < 40 || duration > 5000 || !Number.isInteger(loops) || loops < 1 || loops > 100) throw new Error("Paramètres d’animation invalides.");
            costumeControlled.add(entry.sprite.name);
            const generation = timelineGeneration;
            const playCostumes = async () => {
              if (generation !== timelineGeneration) return;
              const frameStarts = entry.sprite.costumeTimelineStarts;
              if (Array.isArray(frameStarts) && frameStarts.length === costumes.length) {
                const cycleDuration = costumes.reduce((sum, _costume, frame) => sum + Number(entry.sprite.costumeDurations?.[frame] ?? duration), 0);
                for (let cycle = 0; cycle < loops && generation === timelineGeneration; cycle += 1) {
                  for (let index = 0; index < costumes.length && generation === timelineGeneration; index += 1) {
                    const frameDuration = Number(entry.sprite.costumeDurations?.[index] ?? duration);
                    if (!Number.isFinite(frameDuration) || frameDuration < 40 || frameDuration > 5000) throw new Error("Durée de costume invalide.");
                    scheduleTimelineTask(Number(frameStarts[index]) + cycle * cycleDuration, async () => {
                      entry.sprite.costumeIndex = index; entry.sprite.appearance = costumes[index]; renderSprite(entry);
                    });
                  }
                }
                return;
              }
              for (let cycle = 0; cycle < loops && generation === timelineGeneration; cycle += 1) {
                for (let index = 0; index < costumes.length && !stopped && generation === timelineGeneration; index += 1) {
                  if (steps > 10000) throw new Error("Limite d’instructions atteinte.");
                  entry.sprite.costumeIndex = index; entry.sprite.appearance = costumes[index]; renderSprite(entry);
                  const frameDuration = Number(entry.sprite.costumeDurations?.[index] ?? duration);
                  if (!Number.isFinite(frameDuration) || frameDuration < 40 || frameDuration > 5000) throw new Error("Durée de costume invalide.");
                  await timelineSleep(frameDuration, generation);
                }
              }
            };
            if (block.timelineStartMs !== undefined || (Array.isArray(entry.sprite.costumeTimelineStarts) && entry.sprite.costumeTimelineStarts.length === costumes.length)) scheduleTimelineTask(block.timelineStartMs ?? 0, playCostumes);
            else await playCostumes();
            break;
          }
          case "if-sprite-touching": {
            const first = sprites.get(String(block.name || ""));
            const second = sprites.get(String(block.other || ""));
            const touching = Boolean(first && second &&
              (first.sprite.sceneId || "scene-1") === (second.sprite.sceneId || "scene-1") &&
              Math.hypot(second.sprite.x - first.sprite.x, second.sprite.y - first.sprite.y) <=
                (Number(first.sprite.radius) || 20) + (Number(second.sprite.radius) || 20));
            await execute(touching ? block.then : block.else || []);
            break;
          }
          case "if-sprite-grounded": {
            const entry = sprites.get(String(block.name || ""));
            if (!entry) throw new Error("Objet introuvable : " + String(block.name || ""));
            await execute(entry.sprite.physics && entry.sprite.physics.grounded ? block.then : block.else || []);
            break;
          }
          case "keep-sprite-in-bounds": {
            const entry = sprites.get(String(block.name || ""));
            if (!entry) throw new Error("Objet introuvable : " + String(block.name || ""));
            const radius = Number(entry.sprite.radius) || 20;
            const minX = Number(block.minX), maxX = Number(block.maxX);
            const minY = Number(block.minY), maxY = Number(block.maxY);
            if (![minX, maxX, minY, maxY].every(Number.isFinite) || minX > maxX || minY > maxY) throw new Error("Limites du terrain invalides.");
            entry.sprite.x = Math.max(minX + radius, Math.min(maxX - radius, entry.sprite.x));
            entry.sprite.y = Math.max(minY + radius, Math.min(maxY - radius, entry.sprite.y));
            renderSprite(entry);
            break;
          }
          case "enable-sprite-physics": {
            const entry = sprites.get(String(block.name || ""));
            if (!entry) throw new Error("Objet introuvable : " + String(block.name || ""));
            const values = [Number(block.vx), Number(block.vy), Number(block.gravity), Number(block.bounce)];
            if (!values.every(Number.isFinite) || values[2] < 0 || values[3] < 0 || values[3] > 1) throw new Error("Paramètres physiques invalides.");
            entry.sprite.physics = { vx: values[0], vy: values[1], gravity: values[2], bounce: values[3], grounded: false };
            break;
          }
          case "physics-step": {
            const entry = sprites.get(String(block.name || ""));
            if (!entry || !entry.sprite.physics) throw new Error("Objet physique introuvable : " + String(block.name || ""));
            const deltaMs = Number(block.deltaMs ?? 16.67);
            const minX = Number(block.minX ?? 0), maxX = Number(block.maxX ?? 600);
            const minY = Number(block.minY ?? 0), maxY = Number(block.maxY ?? 400);
            if (!Number.isFinite(deltaMs) || deltaMs < 1 || deltaMs > 100 || ![minX, maxX, minY, maxY].every(Number.isFinite) || minX > maxX || minY > maxY) {
              throw new Error("Pas de temps (1–100 ms) ou limites physiques invalides.");
            }
            const sprite = entry.sprite;
            const physics = sprite.physics;
            const dt = deltaMs / 1000;
            const radius = Math.max(0, Number(sprite.radius) || 0);
            const previousY = sprite.y;
            physics.grounded = false;
            physics.vy = Math.min(10000, physics.vy + physics.gravity * dt);
            sprite.x += physics.vx * dt;
            sprite.y += physics.vy * dt;
            const left = minX + radius, right = maxX - radius;
            const top = minY + radius, bottom = maxY - radius;
            if (left > right) sprite.x = (minX + maxX) / 2;
            else if (sprite.x < left) { sprite.x = left; physics.vx = Math.abs(physics.vx) * physics.bounce; }
            else if (sprite.x > right) { sprite.x = right; physics.vx = -Math.abs(physics.vx) * physics.bounce; }
            if (top > bottom) { sprite.y = (minY + maxY) / 2; physics.vy = 0; }
            else if (sprite.y < top) { sprite.y = top; physics.vy = Math.abs(physics.vy) * physics.bounce; }
            else if (physics.vy >= 0) {
              for (const { platform } of platforms.values()) {
                if ((platform.sceneId || "scene-1") !== activeSceneId) continue;
                const horizontal = sprite.x + radius > platform.x && sprite.x - radius < platform.x + platform.width;
                if (horizontal && previousY + radius <= platform.y && sprite.y + radius >= platform.y) {
                  sprite.y = platform.y - radius;
                  physics.vy = 0;
                  physics.grounded = true;
                }
              }
            }
            if (sprite.y >= bottom) { sprite.y = bottom; physics.vy = -Math.abs(physics.vy) * physics.bounce; }
            renderSprite(entry);
            updateCamera();
            break;
          }
          case "jump-sprite": {
            const entry = sprites.get(String(block.name || ""));
            if (!entry || !entry.sprite.physics) throw new Error("Objet physique introuvable : " + String(block.name || ""));
            const force = Number(block.force);
            if (!Number.isFinite(force) || force <= 0 || force > 3000) throw new Error("Force de saut invalide.");
            if (entry.sprite.physics.grounded) {
              entry.sprite.physics.vy = -force;
              entry.sprite.physics.grounded = false;
            }
            break;
          }
          case "set-sprite-horizontal-speed": {
            const entry = sprites.get(String(block.name || ""));
            const speed = Number(block.speed);
            if (!entry || !entry.sprite.physics) throw new Error("Objet physique introuvable : " + String(block.name || ""));
            if (!Number.isFinite(speed) || Math.abs(speed) > 10000) throw new Error("Vitesse horizontale invalide.");
            entry.sprite.physics.vx = speed;
            break;
          }
          case "scene-create": {
            const name = String(block.name || "").trim();
            if (!name) throw new Error("Nom de scène manquant.");
            const createScene = () => {
              const id = "runtime-scene-" + name.toLowerCase().replace(/[^a-z0-9_-]+/g, "-");
              if (LEVEL.scenes[id] || Object.values(LEVEL.scenes).some((scene) => scene.name === name)) throw new Error("Cette scène existe déjà : " + name);
              LEVEL.scenes[id] = { id, name, background: String(block.background || "#ffffff") };
              renderNavigation();
            };
            if (block.timelineStartMs !== undefined) scheduleTimelineTask(block.timelineStartMs, createScene);
            else createScene();
            break;
          }
          case "scene-switch": {
            const name = String(block.name || "").trim();
            const switchToScene = () => {
              const scene = Object.values(LEVEL.scenes).find((item) => item.id === name || item.name === name);
              if (!scene) throw new Error("Scène introuvable : " + name);
              switchScene(scene.id);
            };
            if (block.timelineStartMs !== undefined) scheduleTimelineTask(block.timelineStartMs, switchToScene);
            else switchToScene();
            break;
          }
          case "scene-set-background": {
            const background = String(block.background || "").trim();
            if (!background || background.length > 100) throw new Error("Arrière-plan invalide.");
            LEVEL.scenes[activeSceneId].background = background;
            delete LEVEL.scenes[activeSceneId].backgroundImage;
            applySceneBackground(LEVEL.scenes[activeSceneId]);
            renderNavigation();
            break;
          }
          case "platform-create": {
            const name = String(block.name || "").trim();
            const values = [Number(block.x), Number(block.y), Number(block.width), Number(block.height)];
            if (!name || !values.every(Number.isFinite) || values[2] <= 0 || values[3] <= 0 || values[2] > 10000 || values[3] > 10000) throw new Error("Paramètres de plateforme invalides.");
            const node = document.createElement("div");
            node.className = "game-platform";
            node.style.left = values[0] + "px";
            node.style.top = values[1] + "px";
            node.style.width = values[2] + "px";
            node.style.height = values[3] + "px";
            world.append(node);
            platforms.set(name, { node, platform: { name, sceneId: activeSceneId, x: values[0], y: values[1], width: values[2], height: values[3] } });
            break;
          }
          case "scroll-page": {
            const destination = block.destination || "top";
            const top = destination === "bottom" ? document.documentElement.scrollHeight
              : destination === "position" ? Number(block.y) : 0;
            window.scrollTo({ top: Math.max(0, top), behavior: block.behavior === "instant" ? "instant" : "smooth" });
            break;
          }
          case "scroll-to-element": {
            const element = document.getElementById(String(block.elementId || ""));
            if (element) element.scrollIntoView({ behavior: block.behavior === "instant" ? "instant" : "smooth", block: block.align || "start" });
            break;
          }
          case "open-url":
          case "navigate-url": {
            const url = new URL(String(block.url || ""));
            if (!["http:", "https:"].includes(url.protocol)) throw new Error("Seules les URL HTTP(S) sont autorisées.");
            if (block.target === "same") window.location.assign(url.href);
            else window.open(url.href, "_blank", "noopener,noreferrer");
            break;
          }
          case "get-current-url": {
            const name = String(block.targetVariable || "").trim();
            if (!/^[\\p{L}_$][\\p{L}\\p{N}_$-]{0,79}$/u.test(name)) throw new Error("Nom de variable URL invalide.");
            variables[name] = window.location.href;
            break;
          }
          case "get-url-parameter": {
            const name = String(block.targetVariable || "").trim();
            const parameter = String(block.parameter || "").trim();
            if (!/^[\\p{L}_$][\\p{L}\\p{N}_$-]{0,79}$/u.test(name) || !parameter) throw new Error("Paramètre URL invalide.");
            variables[name] = new URL(window.location.href).searchParams.get(parameter) ?? "";
            break;
          }
          case "log": console.log(String(valueOf(block.value) ?? "")); break;
          case "if": await execute(testCondition(block.condition) ? block.then : block.else || []); break;
          case "repeat": {
            const count = Math.max(0, Math.floor(Number(valueOf(block.count)) || 0));
            if (count > 1000) throw new Error("Limite de répétitions atteinte.");
            for (let i = 0; i < count && !stoppedHere; i += 1) await execute(block.body || []);
            break;
          }
          case "wait": {
            const ms = Math.max(0, Number(valueOf(block.milliseconds)) || 0);
            if (ms > 30000) throw new Error("Durée d’attente trop longue.");
            if (lifecycle) await lifecycle.wait(ms);
            else await new Promise((resolve) => window.setTimeout(resolve, ms));
            break;
          }
          case "stop": stoppedHere = true; break;
          default: break;
        }
        recordRuntimeCheckpoint(block.type);
      }
    }
    await execute(script, true);
    await waitForTimelineTasks();
    return { stopped: stoppedHere };
  }

  const spriteScriptLifecycles = new Map();
  const spriteScriptOrigins = new Map();

  function createSpriteLifecycle(name) {
    const lifecycle = {
      paused: false, stopped: false, elapsed: 0, pauseStarted: 0,
      async waitWhilePaused() {
        while (lifecycle.paused && !lifecycle.stopped && !stopped) {
          await new Promise((resolve) => window.setTimeout(resolve, 16));
        }
      },
      async wait(milliseconds) {
        let remaining = Math.max(0, Number(milliseconds) || 0);
        let previous = performance.now();
        while (remaining > 0 && !lifecycle.stopped && !stopped) {
          await lifecycle.waitWhilePaused();
          if (lifecycle.stopped || stopped) return;
          const started = performance.now();
          await new Promise((resolve) => window.setTimeout(resolve, Math.min(16, remaining)));
          const now = performance.now();
          if (!lifecycle.paused) remaining -= Math.max(0, now - started);
          previous = now;
        }
      },
    };
    return lifecycle;
  }

  function startSpriteScript(spriteName) {
    const name = String(spriteName || "");
    const originName = spriteScriptOrigins.get(name) || name;
    const spriteEntry = sprites.get(name);
    if (!spriteEntry || spriteEntry.sprite.visible === false ||
        String(spriteEntry.sprite.sceneId || "scene-1") !== String(activeSceneId)) return false;
    const handler = EVENTS.find((item) => item.type === "event-sprite-enter" &&
      item.spriteName === originName &&
      (!item.sceneId || String(item.sceneId) === String(spriteEntry.sprite.sceneId || "scene-1")));
    if (!handler) return false;
    const current = spriteScriptLifecycles.get(name);
    if (current && !current.stopped) return false;
    const lifecycle = createSpriteLifecycle(name);
    spriteScriptLifecycles.set(name, lifecycle);
    Promise.resolve(runScript(handler.blocks, lifecycle)).catch((error) => {
      console.error("Erreur dans le script du sprite " + name + " :", error);
    }).finally(() => {
      if (spriteScriptLifecycles.get(name) === lifecycle) lifecycle.finished = true;
    });
    return true;
  }

  function pauseSpriteScript(name) {
    const entry = spriteScriptLifecycles.get(String(name || ""));
    if (!entry || entry.stopped || entry.finished || entry.paused) return false;
    entry.paused = true;
    return true;
  }

  function resumeSpriteScript(name) {
    const entry = spriteScriptLifecycles.get(String(name || ""));
    if (!entry || entry.stopped || entry.finished || !entry.paused) return false;
    entry.paused = false;
    return true;
  }

  function stopSpriteScript(name) {
    const entry = spriteScriptLifecycles.get(String(name || ""));
    if (!entry || entry.stopped || entry.finished) return false;
    entry.stopped = true;
    entry.paused = false;
    return true;
  }

  function pauseAllSpriteScripts() {
    let count = 0;
    for (const name of spriteScriptLifecycles.keys()) if (pauseSpriteScript(name)) count += 1;
    return count;
  }

  function resumeAllSpriteScripts() {
    let count = 0;
    for (const name of spriteScriptLifecycles.keys()) if (resumeSpriteScript(name)) count += 1;
    return count;
  }

  function stopAllSpriteScripts() {
    let count = 0;
    for (const name of spriteScriptLifecycles.keys()) if (stopSpriteScript(name)) count += 1;
    return count;
  }

  function getSpriteScriptStatuses() {
    return Object.fromEntries([...spriteScriptLifecycles].map(([name, entry]) => [name,
      entry.stopped ? "stopped" : entry.finished ? "finished" : entry.paused ? "paused" : "running"
    ]));
  }

  async function runEvent(type, key) {
    if (type === "event-sprite-enter") {
      startSpriteScript(String(key || ""));
      return;
    }
    for (const handler of EVENTS) {
      if (handler.type !== type) continue;
      if ((type === "event-key-down" || type === "event-key-up") &&
          handler.key && handler.key.toLowerCase() !== String(key || "").toLowerCase()) continue;
      if (type === "event-scene-enter" && handler.sceneId !== String(key || "")) continue;
      if (type === "event-sprite-enter") continue;
      try {
        if (type === "event-sprite-enter") startSpriteScript(handler.spriteName || key);
        else await runScript(handler.blocks);
      } catch (error) { console.error("Erreur dans un bloc Motamii :", error); }
    }
  }

  function updateSpriteScriptControls() {
    const picker = document.getElementById("sprite-script-picker");
    const status = document.getElementById("sprite-script-status");
    if (!picker || !status) return;
    const selected = picker.value;
    const names = Object.keys(LEVEL.sprites);
    picker.replaceChildren();
    for (const name of names) {
      const option = document.createElement("option");
      option.value = name;
      option.textContent = name;
      picker.append(option);
    }
    if (names.includes(selected)) picker.value = selected;
    const current = getSpriteScriptStatuses();
    const activeCount = Object.values(current).filter((value) => value === "running" || value === "paused").length;
    const selectedState = current[picker.value] || "non démarré";
    status.textContent = activeCount + " script(s) actif(s) · " + (picker.value || "Aucun sprite") + " : " + selectedState;
  }

  function bindSpriteScriptControls() {
    const picker = document.getElementById("sprite-script-picker");
    if (!picker) return;
    const bind = (id, action) => {
      const button = document.getElementById(id);
      if (button) button.addEventListener("click", () => {
        const name = picker.value;
        if (id.endsWith("-all")) action();
        else if (name) action(name);
        updateSpriteScriptControls();
      });
    };
    bind("sprite-script-start", startSpriteScript);
    bind("sprite-script-pause", pauseSpriteScript);
    bind("sprite-script-resume", resumeSpriteScript);
    bind("sprite-script-stop", stopSpriteScript);
    bind("sprite-script-pause-all", pauseAllSpriteScripts);
    bind("sprite-script-resume-all", resumeAllSpriteScripts);
    bind("sprite-script-stop-all", stopAllSpriteScripts);
    picker.addEventListener("change", updateSpriteScriptControls);
    updateSpriteScriptControls();
    window.setInterval(updateSpriteScriptControls, 250);
  }

  let controlledName = LEVEL.controlledSpriteName;
  const controlledEntry = controlledName ? LEVEL.sprites[controlledName] : null;
  if (controlledEntry && !controlledEntry.physics) {
    controlledEntry.physics = { vx: 0, vy: 0, gravity: 1200, bounce: 0, grounded: false };
  }
  let controlledPhysics = controlledEntry && controlledEntry.physics;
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
    const imagePath = appearance.split(/[?#]/)[0].toLowerCase();
    const isImage = appearance.startsWith("data:image/") || appearance.startsWith("http://") ||
      appearance.startsWith("https://") || [".png", ".jpg", ".jpeg", ".gif", ".webp"].some((extension) => imagePath.endsWith(extension));
    if (isImage) {
      const image = document.createElement("img");
      image.alt = "";
      image.src = appearance;
      node.append(image);
    } else {
      node.textContent = appearance;
    }
  }

  function createSpriteNode(key, sprite) {
    const node = document.createElement("div");
    node.className = "game-sprite";
    node.style.width = Math.max(1, Number(sprite.width) || (Number(sprite.radius) || 20) * 2) + "px";
    node.style.height = Math.max(1, Number(sprite.height) || (Number(sprite.radius) || 20) * 2) + "px";
    node.setAttribute("aria-label", sprite.name || key);
    world.append(node);
    const entry = { node, sprite };
    sprites.set(key, entry);
    renderSprite(entry);
    node.hidden = sprite.visible === false || (sprite.sceneId || "scene-1") !== activeSceneId;
    node.addEventListener("click", () => runEvent("event-click", key));
    node.addEventListener("dblclick", () => runEvent("event-double-click", key));
    node.addEventListener("pointerdown", () => runEvent("event-pointer-down", key));
    node.addEventListener("pointerup", () => runEvent("event-pointer-up", key));
    return entry;
  }

  for (const [key, sprite] of Object.entries(LEVEL.sprites)) createSpriteNode(key, sprite);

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
    node.style.width = Math.max(1, Number(sprite.width) || (Number(sprite.radius) || 20) * 2) + "px";
    node.style.height = Math.max(1, Number(sprite.height) || (Number(sprite.radius) || 20) * 2) + "px";
    node.hidden = sprite.visible === false || (sprite.sceneId || "scene-1") !== activeSceneId;
    addAppearance(node, costume || sprite.appearance);
  }

  function applySceneBackground(scene) {
    const background = String(scene?.background || "#fff");
    const image = typeof scene?.backgroundImage === "string" ? scene.backgroundImage : "";
    viewport.style.backgroundColor = background;
    viewport.style.backgroundImage = image ? "url(" + JSON.stringify(image) + ")" : "none";
    viewport.style.backgroundPosition = "center";
    viewport.style.backgroundSize = "cover";
    viewport.style.backgroundRepeat = "no-repeat";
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

  async function runSceneSpriteEvents(sceneId) {
    for (const [spriteName, entry] of sprites.entries()) {
      if (activeSceneId !== sceneId) break;
      if (entry.sprite.visible !== false && String(entry.sprite.sceneId || "scene-1") === String(sceneId)) {
        await runEvent("event-sprite-enter", spriteName);
      }
    }
  }

  function moveSpriteToScene(spriteName, sceneId) {
    const name = String(spriteName || "");
    const targetSceneId = String(sceneId || "");
    const entry = sprites.get(name);
    if (!entry || !LEVEL.scenes[targetSceneId]) return false;
    const previousSceneId = String(entry.sprite.sceneId || "scene-1");
    if (previousSceneId === targetSceneId) return true;
    stopSpriteScript(name);
    entry.sprite.sceneId = targetSceneId;
    renderSprite(entry);
    if (name === controlledName && targetSceneId !== activeSceneId) {
      controlledName = null;
      controlledPhysics = null;
      keys.clear();
    }
    if (entry.sprite.visible !== false && targetSceneId === String(activeSceneId)) {
      startSpriteScript(name);
    }
    updateCamera();
    return true;
  }

  function switchScene(sceneId) {
    if (!LEVEL.scenes[sceneId]) return;
    const sceneChanged = activeSceneId !== sceneId;
    const previousSceneId = activeSceneId;
    activeSceneId = sceneId;
    for (const [spriteName, entry] of sprites.entries()) {
      if (String(entry.sprite.sceneId || "scene-1") === String(previousSceneId) &&
          String(entry.sprite.sceneId || "scene-1") !== String(sceneId)) {
        stopSpriteScript(spriteName);
      }
    }
    keys.clear();
    applySceneBackground(LEVEL.scenes[sceneId]);
    for (const entry of sprites.values()) {
      entry.node.hidden = entry.sprite.visible === false || (entry.sprite.sceneId || "scene-1") !== sceneId;
    }
    for (const entry of platforms.values()) {
      entry.node.hidden = (entry.platform.sceneId || "scene-1") !== sceneId;
    }
    renderNavigation();
    updateCamera();
    if (sceneChanged) {
      void (async () => {
        await runEvent("event-scene-enter", sceneId);
        if (activeSceneId === sceneId) await runSceneSpriteEvents(sceneId);
      })();
    }
  }

  const runtimeCheckpoints = [];
  let activeCheckpointIndex = -1;
  let executionSequence = 0;
  const replaySafeBlockTypes = new Set([
    "set-variable", "change-variable", "list-create", "list-add", "list-remove",
    "text-concat", "text-length", "text-replace", "text-split",
    "sprite-create", "sprite-delete", "sprite-clone", "set-sprite-image",
    "set-sprite-size", "show-sprite", "hide-sprite", "move-sprite",
    "set-sprite-position", "turn-sprite", "set-sprite-direction",
    "set-sprite-costume", "next-sprite-costume", "keep-sprite-in-bounds",
    "enable-sprite-physics", "jump-sprite", "set-sprite-horizontal-speed",
    "scene-create", "scene-switch", "scene-set-background", "platform-create",
    "if", "if-sprite-touching", "if-sprite-grounded", "repeat", "stop",
  ]);

  function getCurrentCheckpointIndex() {
    if (timelinePaused && activeCheckpointIndex >= 0) return activeCheckpointIndex;
    return runtimeCheckpoints.reduce((found, checkpoint, index) =>
      checkpoint.atMs <= timelineElapsed() ? index : found, -1);
  }

  function cloneRuntimeValue(value) {
    return JSON.parse(JSON.stringify(value === undefined ? null : value));
  }

  function recordRuntimeCheckpoint(blockType = null) {
    const sequence = blockType ? ++executionSequence : executionSequence;
    const snapshot = {
      sequence,
      blockType,
      replaySafe: blockType === null || replaySafeBlockTypes.has(blockType),
      atMs: timelineElapsed(),
      variables: cloneRuntimeValue(variables),
      lists: cloneRuntimeValue(lists),
      sprites: Array.from(sprites.entries()).map(([key, entry]) => [key, cloneRuntimeValue(entry.sprite)]),
      platforms: Array.from(platforms.entries()).map(([key, entry]) => [key, cloneRuntimeValue(entry.platform)]),
      scenes: cloneRuntimeValue(LEVEL.scenes),
      activeSceneId,
      controlledName,
      costumeControlled: Array.from(costumeControlled),
    };
    runtimeCheckpoints.push(snapshot);
    activeCheckpointIndex = runtimeCheckpoints.length - 1;
    if (runtimeCheckpoints.length > 500) {
      const removed = runtimeCheckpoints.length - 500;
      runtimeCheckpoints.splice(1, removed);
      activeCheckpointIndex = Math.max(0, activeCheckpointIndex - removed);
    }
  }

  function jumpToCheckpoint(index) {
    if (!timelinePaused || stopped) return false;
    const checkpoint = runtimeCheckpoints[index];
    if (!checkpoint) return false;
    cancelTimelineTasks();
    timelineOffsetMs = checkpoint.atMs;
    timelineAnchor = performance.now();
    const restored = restoreRuntimeCheckpoint(checkpoint);
    if (restored) rescheduleTimelineActions(checkpoint.atMs);
    activeCheckpointIndex = index;
    updatePlaybackControls();
    return restored;
  }

  function restoreRuntimeCheckpoint(target) {
    let selected = target && typeof target === "object" ? target : runtimeCheckpoints[0];
    if (!target || typeof target !== "object") {
      for (const checkpoint of runtimeCheckpoints) {
        if (checkpoint.atMs <= target && (!selected || checkpoint.atMs > selected.atMs)) selected = checkpoint;
      }
    }
    if (!selected) return false;
    activeCheckpointIndex = runtimeCheckpoints.indexOf(selected);

    for (const key of Object.keys(variables)) delete variables[key];
    Object.assign(variables, cloneRuntimeValue(selected.variables));
    for (const key of Object.keys(lists)) delete lists[key];
    Object.assign(lists, cloneRuntimeValue(selected.lists));

    for (const entry of sprites.values()) entry.node.remove();
    sprites.clear();
    for (const key of Object.keys(LEVEL.sprites)) delete LEVEL.sprites[key];
    for (const [key, sprite] of selected.sprites) {
      const restored = cloneRuntimeValue(sprite);
      LEVEL.sprites[key] = restored;
      createSpriteNode(key, restored);
    }
    for (const entry of platforms.values()) entry.node.remove();
    platforms.clear();
    for (const [key, platform] of selected.platforms) {
      const node = document.createElement("div");
      node.className = "game-platform";
      node.style.left = platform.x + "px";
      node.style.top = platform.y + "px";
      node.style.width = platform.width + "px";
      node.style.height = platform.height + "px";
      world.append(node);
      platforms.set(key, { node, platform: cloneRuntimeValue(platform) });
    }
    for (const key of Object.keys(LEVEL.scenes)) delete LEVEL.scenes[key];
    Object.assign(LEVEL.scenes, cloneRuntimeValue(selected.scenes));
    activeSceneId = selected.activeSceneId;
    controlledName = selected.controlledName;
    controlledPhysics = controlledName && sprites.get(controlledName)?.sprite.physics || null;
    costumeControlled.clear();
    for (const name of selected.costumeControlled) costumeControlled.add(name);
    keys.clear();
    switchScene(activeSceneId);
    return true;
  }

  function isGameKeyTarget(target) {
    return target === viewport || target === document.body || target === document.documentElement;
  }

  window.addEventListener("keydown", (event) => {
    if (!isGameKeyTarget(event.target)) return;
    runEvent("event-key-down", event.key);
    const key = event.key.toLowerCase();
    if (["arrowleft", "arrowright", " ", "a", "d"].includes(key)) {
      event.preventDefault();
      keys.add(key);
      viewport.focus({ preventScroll: true });
    }
  });

  window.addEventListener("keyup", (event) => {
    runEvent("event-key-up", event.key);
    keys.delete(event.key.toLowerCase());
  });

  window.addEventListener("blur", () => keys.clear());
  viewport.addEventListener("pointerdown", (event) => {
    if (!event.target.closest(".game-touch-controls")) viewport.focus({ preventScroll: true });
  });

  for (const button of viewport.querySelectorAll("[data-game-key]")) {
    const key = button.dataset.gameKey;
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      button.setPointerCapture?.(event.pointerId);
      const wasPressed = keys.has(key);
      keys.add(key);
      if (!wasPressed) runEvent("event-key-down", key === " " ? " " : key);
    });
    const release = (event) => {
      event.preventDefault();
      event.stopPropagation();
      keys.delete(key);
      runEvent("event-key-up", key === " " ? " " : key);
    };
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", (event) => {
      if (keys.has(key)) release(event);
    });
  }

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
      if ((sprite.sceneId || "scene-1") !== activeSceneId || costumeControlled.has(sprite.name) ||
          !Array.isArray(sprite.costumes) || sprite.costumes.length < 2) continue;
      sprite.costumeIndex = ((sprite.costumeIndex || 0) + steps) % sprite.costumes.length;
      renderSprite(entry);
    }
  }

  function frame(timestamp) {
    const delta = previousFrame ? Math.min((timestamp - previousFrame) / 1000, 0.05) : 0;
    previousFrame = timestamp;
    if (delta > 0 && !timelinePaused) {
      updatePhysics(delta);
      resolveSpriteCollisions();
      advanceCostumes(delta * 1000);
      updateCamera();
    }
    animationFrame = window.requestAnimationFrame(frame);
  }

  if (playbackToggle) playbackToggle.addEventListener("click", () => timelinePaused ? resumeTimeline() : pauseTimeline());
  if (previousCheckpointButton) previousCheckpointButton.addEventListener("click", () => {
    const currentIndex = getCurrentCheckpointIndex();
    if (currentIndex > 0) jumpToCheckpoint(currentIndex - 1);
  });
  if (nextCheckpointButton) nextCheckpointButton.addEventListener("click", () => {
    const currentIndex = getCurrentCheckpointIndex();
    if (currentIndex >= 0 && currentIndex < runtimeCheckpoints.length - 1) jumpToCheckpoint(currentIndex + 1);
  });
  if (timelineSeek) timelineSeek.addEventListener("input", () => {
    const target = Number(timelineSeek.value);
    if (!timelinePaused) pauseTimeline();
    seekTimeline(target);
  });
  window.addEventListener("resize", updateCamera);
  const playbackUiTimer = window.setInterval(updatePlaybackControls, 100);
  switchScene(activeSceneId);
  bindSpriteScriptControls();
  void (async () => {
    await runEvent("event-scene-enter", activeSceneId);
    if (activeSceneId === LEVEL.activeSceneId) await runSceneSpriteEvents(activeSceneId);
  })();
  recordRuntimeCheckpoint();
  runScript(PROGRAM).catch((error) => console.error("Erreur dans le programme Motamii :", error));
  viewport.focus({ preventScroll: true });
  animationFrame = window.requestAnimationFrame(frame);
  window.motamiiGame = {
    switchScene,
    moveSpriteToScene,
    getActiveScene: () => activeSceneId,
    getLevel: () => LEVEL,
    getVariables: () => ({ ...variables }),
    getLists: () => ({ ...lists }),
    getPlaybackState: () => ({ paused: timelinePaused, elapsedMs: timelineElapsed() }),
    startSpriteScript,
    pauseSpriteScript,
    resumeSpriteScript,
    stopSpriteScript,
    pauseAllSpriteScripts,
    resumeAllSpriteScripts,
    stopAllSpriteScripts,
    getSpriteScriptStatuses,
    getCheckpoints: () => runtimeCheckpoints.map(({ atMs, sequence, blockType, replaySafe }, index) => ({ index, atMs, sequence, blockType, replaySafe })),
    getReplayJournal: () => runtimeCheckpoints
      .map((checkpoint, index) => checkpoint.blockType ? ({
        index,
        atMs: checkpoint.atMs,
        sequence: checkpoint.sequence,
        blockType: checkpoint.blockType,
        replaySafe: checkpoint.replaySafe,
        replayReason: checkpoint.replaySafe
          ? "Bloc local déterministe dans le périmètre actuel."
          : "Bloc non rejoué automatiquement : il peut produire un effet externe ou son comportement n'est pas encore vérifié.",
      }) : null)
      .filter(Boolean),
    getReplaySafetySummary: () => {
      const entries = runtimeCheckpoints.filter((checkpoint) => checkpoint.blockType);
      const safeCount = entries.filter((checkpoint) => checkpoint.replaySafe).length;
      const unsafeCount = entries.length - safeCount;
      const latestUnsafe = [...entries].reverse().find((checkpoint) => !checkpoint.replaySafe) || null;
      return {
        total: entries.length,
        safe: safeCount,
        unsafe: unsafeCount,
        canReplayAll: unsafeCount === 0,
        latestUnsafe: latestUnsafe ? {
          sequence: latestUnsafe.sequence,
          blockType: latestUnsafe.blockType,
          atMs: latestUnsafe.atMs,
        } : null,
      };
    },
    restoreCheckpoint: (index) => jumpToCheckpoint(Number(index)),
    previousCheckpoint: () => {
      const currentIndex = getCurrentCheckpointIndex();
      return currentIndex > 0 ? jumpToCheckpoint(currentIndex - 1) : false;
    },
    nextCheckpoint: () => {
      const currentIndex = getCurrentCheckpointIndex();
      return currentIndex >= 0 && currentIndex < runtimeCheckpoints.length - 1
        ? jumpToCheckpoint(currentIndex + 1) : false;
    },
    pause: pauseTimeline,
    resume: resumeTimeline,
    seek: seekTimeline,
    run: () => runScript(PROGRAM),
    stop: () => { stopped = true; void cleanupGameRealtime(); stopAllSpriteScripts(); window.clearInterval(playbackUiTimer); if (animationFrame) window.cancelAnimationFrame(animationFrame); for (const [timer, resolve] of timelineTimers) { window.clearTimeout(timer); resolve(); } timelineTimers.clear(); keys.clear(); for (const player of audioPlayers.values()) player.pause(); audioPlayers.clear(); for (const player of videoPlayers.values()) { player.pause(); player.remove(); } videoPlayers.clear(); mediaPlayingBeforePause.clear(); },
  };
})();`;

  return { level: project, files: { "index.html": html, "styles.css": css, "main.js": js } };
}
