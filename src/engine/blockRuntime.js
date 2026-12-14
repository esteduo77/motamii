import { getJsonArrayItems, getJsonObjectKeys, getJsonPathValue, stringifyJsonPath } from "./jsonData.js";
/**
 * Motamii runtime — deterministic interpreter for nested logic blocks.
 * No eval(), Function(), or arbitrary source execution is used.
 */

export function createPlaybackClock(initialRate = 1, initialElapsed = 0) {
  let elapsedBeforePause = Number.isFinite(Number(initialElapsed)) ? Math.max(0, Math.min(600000, Number(initialElapsed))) : 0;
  let activeSince = Date.now();
  let paused = false;
  let rate = Number.isFinite(Number(initialRate)) ? Math.min(2, Math.max(0.5, Number(initialRate))) : 1;
  const elapsed = () => elapsedBeforePause + (paused ? 0 : (Date.now() - activeSince) * rate);
  const pause = () => {
    if (!paused) { elapsedBeforePause += (Date.now() - activeSince) * rate; paused = true; }
  };
  const resume = () => {
    if (paused) { activeSince = Date.now(); paused = false; }
  };
  const setRate = (nextRate) => {
    const next = Number(nextRate);
    if (!Number.isFinite(next) || next < 0.5 || next > 2) throw new Error("La vitesse doit être comprise entre 0,5× et 2×.");
    if (!paused) elapsedBeforePause += (Date.now() - activeSince) * rate;
    rate = next;
    activeSince = Date.now();
    return rate;
  };
  const getRate = () => rate;
  const sleep = async (milliseconds, signal) => {
    let remaining = Math.max(0, Number(milliseconds) || 0);
    while (remaining > 0) {
      if (signal?.aborted) throw new Error("Exécution interrompue.");
      const before = elapsed();
      await new Promise((resolve, reject) => {
        const onAbort = () => { clearTimeout(timer); signal?.removeEventListener("abort", onAbort); reject(new Error("Exécution interrompue.")); };
        const timer = setTimeout(() => { signal?.removeEventListener("abort", onAbort); resolve(); }, 20);
        signal?.addEventListener("abort", onAbort, { once: true });
      });
      remaining -= Math.max(0, elapsed() - before);
    }
    if (signal?.aborted) throw new Error("Exécution interrompue.");
  };
  return { elapsed, pause, resume, sleep, setRate, getRate, isPaused: () => paused };
}

const DEFAULT_LIMITS = {
  maxSteps: 10000,
  maxLoopIterations: 1000,
  maxWaitMs: 30000,
};


function validateApiHeaders(headers) {
  if (!headers || typeof headers !== "object" || Array.isArray(headers) || Object.keys(headers).length > 30) return false;
  return Object.entries(headers).every(([name, value]) =>
    /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name)
    && typeof value === "string" && value.length <= 2000
    && !/(authorization|cookie|api[-_]?key|token|secret)/i.test(name)
  );
}
function isSafeApiUrl(source) {
  try { return ["http:", "https:"].includes(new URL(String(source || "")).protocol); }
  catch { return false; }
}

const cloneValue = (value) => {
  if (Array.isArray(value)) return value.map(cloneValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneValue(item)]));
  }
  return value;
};

/**
 * Advance every physics-enabled sprite in one scene and resolve circular contacts.
 * Coordinates are pixels; velocities are pixels per second.
 */
function resolvePlatformLanding(sprite, previousY, platforms, sceneId) {
  const physics = sprite.physics;
  if (!physics || physics.vy < 0) return false;
  const radius = Math.max(0, Number(sprite.radius) || 0);
  const previousBottom = previousY + radius;
  const currentBottom = sprite.y + radius;
  const platform = platforms.find((item) => {
    if (!item || (item.sceneId || "scene-1") !== (sceneId || "scene-1")) return false;
    const x = Number(item.x), y = Number(item.y), width = Number(item.width);
    return Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(width)
      && previousBottom <= y && currentBottom >= y
      && sprite.x + radius >= x && sprite.x - radius <= x + width;
  });
  if (!platform) return false;
  sprite.y = Number(platform.y) - radius;
  physics.vy = -Math.abs(physics.vy) * physics.bounce;
  physics.grounded = physics.gravity > 0;
  return true;
}

/**
 * Advance every physics-enabled sprite in one scene and resolve circular contacts
 * plus one-way platform landings. Platform coordinates use their top-left corner.
 */
export function stepPhysicsWorld(sprites, deltaMs, bounds = {}, sceneId = null, platforms = []) {
  if (!sprites || typeof sprites !== "object" || Array.isArray(sprites)) {
    throw new Error("État des sprites invalide.");
  }
  if (!Number.isFinite(deltaMs) || deltaMs <= 0 || deltaMs > 100) {
    throw new Error("Le pas physique doit être compris entre 0 et 100 ms.");
  }
  if (!Array.isArray(platforms)) throw new Error("Liste de plateformes invalide.");
  const minX = Number(bounds.minX ?? 0), maxX = Number(bounds.maxX ?? 600);
  const minY = Number(bounds.minY ?? 0), maxY = Number(bounds.maxY ?? 400);
  if (![minX, maxX, minY, maxY].every(Number.isFinite) || minX > maxX || minY > maxY) {
    throw new Error("Limites du monde physique invalides.");
  }
  const next = cloneValue(sprites);
  const activePlatforms = cloneValue(platforms).filter((item) =>
    item && (sceneId === null || (item.sceneId || "scene-1") === sceneId)
  );
  const dt = deltaMs / 1000;
  const active = Object.values(next).filter((sprite) =>
    sprite && sprite.physics && (sceneId === null || (sprite.sceneId || "scene-1") === sceneId)
  );

  for (const sprite of active) {
    const physics = sprite.physics;
    const previousY = sprite.y;
    physics.grounded = false;
    physics.vy = Math.max(-10000, Math.min(10000, physics.vy + physics.gravity * dt));
    sprite.x += physics.vx * dt;
    sprite.y += physics.vy * dt;
    const radius = Math.max(0, Number(sprite.radius) || 0);
    const left = minX + radius, right = maxX - radius;
    const top = minY + radius, bottom = maxY - radius;
    if (left > right) sprite.x = (minX + maxX) / 2;
    else if (sprite.x < left) { sprite.x = left; physics.vx = Math.abs(physics.vx) * physics.bounce; }
    else if (sprite.x > right) { sprite.x = right; physics.vx = -Math.abs(physics.vx) * physics.bounce; }
    if (top > bottom) { sprite.y = (minY + maxY) / 2; physics.vy = 0; }
    else if (sprite.y < top) { sprite.y = top; physics.vy = Math.abs(physics.vy) * physics.bounce; }
    else if (!resolvePlatformLanding(sprite, previousY, activePlatforms, sprite.sceneId || "scene-1") && sprite.y > bottom) {
      sprite.y = bottom;
      physics.vy = -Math.abs(physics.vy) * physics.bounce;
      physics.grounded = physics.gravity > 0;
    }
  }

  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i], b = active[j];
      if ((a.sceneId || "scene-1") !== (b.sceneId || "scene-1")) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const distance = Math.hypot(dx, dy);
      const minDistance = Math.max(0, Number(a.radius) || 0) + Math.max(0, Number(b.radius) || 0);
      if (distance >= minDistance) continue;
      const nx = distance > 0 ? dx / distance : 1;
      const ny = distance > 0 ? dy / distance : 0;
      const overlap = minDistance - distance;
      a.x -= nx * overlap / 2; a.y -= ny * overlap / 2;
      b.x += nx * overlap / 2; b.y += ny * overlap / 2;
      const relativeVelocity = (b.physics.vx - a.physics.vx) * nx + (b.physics.vy - a.physics.vy) * ny;
      if (relativeVelocity < 0) {
        const restitution = Math.min(a.physics.bounce, b.physics.bounce);
        const impulse = -(1 + restitution) * relativeVelocity / 2;
        a.physics.vx -= impulse * nx; a.physics.vy -= impulse * ny;
        b.physics.vx += impulse * nx; b.physics.vy += impulse * ny;
      }
    }
  }
  return next;
}

const getValue = (input, context) => {
  if (input && typeof input === "object" && input.kind === "variable") {
    return context.variables[input.name];
  }
  if (input && typeof input === "object" && input.kind === "list") {
    return context.lists[input.name];
  }
  return input;
};

const compare = (left, operator, right) => {
  switch (operator) {
    case "==": return left === right;
    case "!=": return left !== right;
    case ">": return Number(left) > Number(right);
    case ">=": return Number(left) >= Number(right);
    case "<": return Number(left) < Number(right);
    case "<=": return Number(left) <= Number(right);
    case "contains": return Array.isArray(left) || typeof left === "string"
      ? left.includes(right) : false;
    case "and": return Boolean(left) && Boolean(right);
    case "or": return Boolean(left) || Boolean(right);
    default: throw new Error("Opérateur inconnu : " + operator);
  }
};

const evaluate = (expression, context) => {
  if (!expression || typeof expression !== "object" || !expression.operator) {
    return Boolean(getValue(expression, context));
  }
  return compare(
    getValue(expression.left, context),
    expression.operator,
    getValue(expression.right, context),
  );
};

const sleep = (ms, signal, playback) => playback?.sleep
  ? playback.sleep(ms, signal)
  : new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new Error("Exécution interrompue."));
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new Error("Exécution interrompue."));
    }, { once: true });
  });

export async function runBlocks(blocks, options = {}) {
  const limits = { ...DEFAULT_LIMITS, ...options.limits };
  const resume = options.resumeSnapshot;
  if (resume !== undefined && (!resume || resume.version !== 1 || !Number.isInteger(resume.nextBlockIndex)
    || resume.nextBlockIndex < 0 || !resume.state || typeof resume.state !== "object"
    || Array.isArray(resume.state) || (resume.continuation !== undefined && (!Array.isArray(resume.continuation.path) || !Number.isInteger(resume.continuation.nextBlockIndex) || resume.continuation.nextBlockIndex < 0)))) {
    throw new Error("Instantané d’exécution invalide ou incompatible.");
  }
  const restored = resume?.state || {};
  const context = {
    variables: cloneValue(restored.variables ?? options.variables ?? {}),
    lists: cloneValue(restored.lists ?? options.lists ?? {}),
    sprites: cloneValue(restored.sprites ?? options.sprites ?? {}),
    platforms: cloneValue(restored.platforms ?? options.platforms ?? {}),
    scenes: cloneValue(restored.scenes ?? options.scenes ?? { "scene-1": { id: "scene-1", name: "Scène 1", background: "#ffffff" } }),
    activeSceneId: String(restored.activeSceneId ?? options.activeSceneId ?? "scene-1"),
    events: cloneValue(restored.events ?? []),
    output: cloneValue(restored.output ?? []),
    steps: Number.isInteger(restored.steps) && restored.steps >= 0 ? restored.steps : 0,
    stopped: false,
  };

  if (!context.scenes[context.activeSceneId]) context.activeSceneId = Object.keys(context.scenes)[0] || "scene-1";
  if (!context.scenes[context.activeSceneId]) context.scenes[context.activeSceneId] = { id: context.activeSceneId, name: "Scène 1", background: "#ffffff" };

  const notifySceneChange = () => {
    options.onScenesChange?.(cloneValue(context.scenes), context.activeSceneId, cloneValue(context.sprites));
  };
  const notifySpritesChange = () => options.onSpritesChange?.(cloneValue(context.sprites));
  const timelineStartedAt = Date.now();
  const timelineElapsed = () => options.playback?.elapsed?.() ?? (Date.now() - timelineStartedAt);
  const timelineTimers = new Set();
  const timelineTasks = [];
  const timelineActionTasks = [];
  const scheduleTimelineTask = (atMs, action) => {
    const delay = Math.max(0, atMs - timelineElapsed());
    const task = (async () => {
      await sleep(delay, options.signal, options.playback);
      if (options.signal?.aborted) throw new Error("Exécution interrompue.");
      return action();
    })();
    timelineTasks.push(task);
    return task;
  };
  const scheduleTimelineAction = (atMs, action) => {
    const delay = Math.max(0, atMs - timelineElapsed());
    const task = sleep(delay, options.signal, options.playback).then(() => {
      if (!options.signal?.aborted) action();
    }).catch((error) => {
      if (!options.signal?.aborted) options.onError?.(error);
    });
    timelineActionTasks.push(task);
    return task;
  };
  const clearTimelineTimers = () => {
    for (const timer of timelineTimers) clearTimeout(timer);
    timelineTimers.clear();
  };
  options.signal?.addEventListener("abort", clearTimelineTimers, { once: true });

  const checkExecution = () => {
    if (options.signal?.aborted) throw new Error("Exécution interrompue.");
    context.steps += 1;
    if (context.steps > limits.maxSteps) throw new Error("Limite d'instructions atteinte.");
  };

  const emitCheckpoint = (nextBlockIndex, path = []) => {
    if (typeof options.onCheckpoint !== "function") return;
    options.onCheckpoint({ version: 1, nextBlockIndex, ...(path.length ? { continuation: { path: cloneValue(path), nextBlockIndex } } : {}), state: {
      variables: cloneValue(context.variables), lists: cloneValue(context.lists), sprites: cloneValue(context.sprites),
      platforms: cloneValue(context.platforms), scenes: cloneValue(context.scenes), activeSceneId: context.activeSceneId,
      events: cloneValue(context.events), output: cloneValue(context.output), steps: context.steps,
    } });
  };
  const execute = async (stack = [], isRoot = false, startIndex = 0, path = [], checkpointable = true) => {
    if (!Array.isArray(stack)) throw new Error("Un groupe de blocs doit être une liste.");
    for (let blockIndex = startIndex; blockIndex < stack.length; blockIndex += 1) {
      const block = stack[blockIndex];
      if (block && typeof block === "object" && isRoot && block.type !== "set-sprite-scene" && block.sceneId && block.sceneId !== context.activeSceneId) continue;
      checkExecution();
      if (!block || typeof block !== "object") throw new Error("Bloc invalide.");

      switch (block.type) {
        case "set-variable":
          context.variables[block.name] = cloneValue(getValue(block.value, context));
          break;
        case "scroll-page": {
          const destination = block.destination || "top";
          const y = destination === "bottom" ? "bottom" : destination === "position" ? Number(block.y) : "top";
          if (destination === "position" && (!Number.isFinite(y) || y < 0 || y > 10000000)) throw new Error("Position de défilement invalide.");
          if (!["top", "bottom", "position"].includes(destination) || !["smooth", "instant"].includes(block.behavior || "smooth")) throw new Error("Configuration de défilement invalide.");
          options.onScroll?.({ destination: y, behavior: block.behavior || "smooth" });
          break;
        }
        case "scroll-to-element": {
          const elementId = String(block.elementId || "");
          if (!/^[A-Za-z][A-Za-z0-9_:.-]{0,79}$/.test(elementId)) throw new Error("Identifiant HTML invalide.");
          options.onScroll?.({ elementId, behavior: block.behavior || "smooth", align: block.align || "start" });
          break;
        }
        case "open-url":
        case "navigate-url": {
          let parsed;
          try { parsed = new URL(String(block.url || "")); } catch { throw new Error("URL invalide."); }
          if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Seules les URL HTTP(S) sont autorisées.");
          if (block.type === "open-url") options.onOpenUrl?.(parsed.href, block.target === "same" ? "same" : "blank");
          else options.onNavigate?.(parsed.href);
          break;
        }
        case "get-current-url":
          if (!/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(String(block.targetVariable || ""))) throw new Error("Nom de variable invalide.");
          context.variables[block.targetVariable] = String(options.currentUrl ?? "");
          break;
        case "get-url-parameter":
          if (!/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(String(block.targetVariable || "")) || !String(block.parameter || "").trim()) throw new Error("Paramètre URL invalide.");
          context.variables[block.targetVariable] = new URL(String(options.currentUrl || "https://motamii.invalid/")).searchParams.get(String(block.parameter));
          break;
        case "ai-generate":
        case "ai-summarize": {
          const endpoint = String(block.endpoint || "").trim();
          const responseVariable = String(block.responseVariable || "aiResponse").trim();
          const statusVariable = String(block.statusVariable || "aiStatus").trim();
          const errorVariable = String(block.errorVariable || "aiError").trim();
          const temperature = Number(block.temperature ?? 0.7);
          if (!isSafeApiUrl(endpoint) || ![responseVariable, statusVariable, errorVariable].every((name) => /^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(name)) || !Number.isFinite(temperature) || temperature < 0 || temperature > 1) {
            throw new Error("Configuration du bloc IA invalide.");
          }
          const fetcher = options.fetch || globalThis.fetch;
          if (typeof fetcher !== "function") throw new Error("La fonction fetch n’est pas disponible dans cet environnement.");
          try {
            const accessToken = await options.auth?.getAccessToken?.();
            const response = await fetcher(endpoint, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "Accept": "application/json",
                ...(accessToken ? { Authorization: "Bearer " + accessToken } : {}),
              },
              body: JSON.stringify({
                prompt: String(getValue(block.prompt, context) ?? ""),
                systemPrompt: String(block.systemPrompt || (block.type === "ai-summarize" ? "Résume fidèlement le texte fourni en conservant les idées principales." : "")),
                model: String(block.model || "default"),
                temperature,
              }),
              ...(options.signal ? { signal: options.signal } : {}),
            });
            const raw = await response.text();
            if (raw.length > 100000) throw new Error("La réponse du service IA dépasse la taille autorisée.");
            let data;
            try { data = raw ? JSON.parse(raw) : null; } catch { data = { text: raw }; }
            if (!response.ok) throw new Error("HTTP " + response.status);
            const answer = typeof data === "string" ? data : data?.text ?? data?.output ?? data?.response;
            if (typeof answer !== "string") throw new Error("Le service IA doit renvoyer un champ texte : text, output ou response.");
            context.variables[responseVariable] = answer.slice(0, 50000);
            context.variables[statusVariable] = "success";
            context.variables[errorVariable] = "";
          } catch (error) {
            if (options.signal?.aborted) throw error;
            context.variables[responseVariable] = "";
            context.variables[statusVariable] = "error";
            context.variables[errorVariable] = String(error?.message || error).slice(0, 1000);
          }
          break;
        }
        case "api-request": {
          const method = String(block.method || "GET").toUpperCase();
          const url = String(block.url || "").trim();
          const headers = block.headers || {};
          const responseVariable = String(block.responseVariable || "").trim();
          const statusVariable = String(block.statusVariable || "apiStatus").trim();
          const errorVariable = String(block.errorVariable || "apiError").trim();
          const body = String(block.body || "");
          if (!isSafeApiUrl(url) || !["GET", "POST", "PUT", "PATCH", "DELETE"].includes(method)
            || !responseVariable || !statusVariable || !errorVariable || !validateApiHeaders(headers)
            || body.length > 50000 || (["GET", "DELETE"].includes(method) && body)) {
            throw new Error("Configuration de requête API invalide.");
          }
          const fetcher = options.fetch || globalThis.fetch;
          if (typeof fetcher !== "function") throw new Error("La fonction fetch n’est pas disponible dans cet environnement.");
          try {
            const response = await fetcher(url, {
              method,
              headers,
              ...(body && !["GET", "DELETE"].includes(method) ? { body } : {}),
              ...(options.signal ? { signal: options.signal } : {}),
            });
            const raw = await response.text();
            let data = raw;
            try { data = raw ? JSON.parse(raw) : null; } catch {}
            context.variables[responseVariable] = cloneValue(data);
            context.variables[statusVariable] = Number(response.status) || 0;
            context.variables[errorVariable] = response.ok ? "" : "HTTP " + response.status;
          } catch (error) {
            if (options.signal?.aborted) throw error;
            context.variables[responseVariable] = null;
            context.variables[statusVariable] = 0;
            context.variables[errorVariable] = String(error?.message || error);
          }
          break;
        }
        case "cloud-variable":
        case "cloud-save": {
          if (!options.auth?.setCloudVariable) throw new Error("Configure Supabase Auth et connecte un utilisateur avant d’enregistrer une variable cloud.");
          const appId = String(block.appId || "").trim();
          const key = String(block.key || block.value || "").trim();
          if (!appId || !key) throw new Error("Identifiant d’application et nom de variable cloud obligatoires.");
          await options.auth.setCloudVariable(appId, key, getValue(block.data, context));
          context.variables[block.statusVariable || "cloudStatus"] = "saved";
          break;
        }
        case "cloud-read": {
          if (!options.auth?.getCloudVariable) throw new Error("Configure Supabase Auth et connecte un utilisateur avant de lire une variable cloud.");
          const appId = String(block.appId || "").trim();
          const key = String(block.key || "").trim();
          const target = String(block.targetVariable || "").trim();
          if (!appId || !key || !target) throw new Error("Identifiant d’application, clé cloud et variable de résultat obligatoires.");
          context.variables[target] = cloneValue(await options.auth.getCloudVariable(appId, key));
          context.variables[block.statusVariable || "cloudStatus"] = "loaded";
          break;
        }
        case "cloud-delete": {
          if (!options.auth?.deleteCloudVariable) throw new Error("Configure Supabase Auth et connecte un utilisateur avant de supprimer une variable cloud.");
          const appId = String(block.appId || "").trim();
          const key = String(block.key || "").trim();
          if (!appId || !key) throw new Error("Identifiant d’application et clé cloud obligatoires.");
          await options.auth.deleteCloudVariable(appId, key);
          context.variables[block.statusVariable || "cloudStatus"] = "deleted";
          break;
        }
        case "room-create": {
          if (!options.auth?.createGameRoom) throw new Error("Configure Supabase Auth et connecte un utilisateur avant de créer un salon.");
          const room = await options.auth.createGameRoom(block.appId, getValue(block.roomName, context), getValue(block.maxPlayers, context));
          context.variables[block.roomVariable || "gameRoom"] = cloneValue(room);
          context.variables[block.codeVariable || "roomCode"] = room?.room_code || "";
          context.variables[block.statusVariable || "roomStatus"] = "created";
          break;
        }
        case "room-join": {
          if (!options.auth?.joinGameRoom) throw new Error("Configure Supabase Auth et connecte un utilisateur avant de rejoindre un salon.");
          const room = await options.auth.joinGameRoom(getValue(block.roomCode, context));
          context.variables[block.roomVariable || "gameRoom"] = cloneValue(room);
          context.variables[block.statusVariable || "roomStatus"] = room?.status || "joined";
          break;
        }
        case "room-leave": {
          if (!options.auth?.leaveGameRoom) throw new Error("Configure Supabase Auth et connecte un utilisateur avant de quitter un salon.");
          const roomValue = getValue(block.roomId, context);
          const roomId = roomValue && typeof roomValue === "object" ? roomValue.room_id : roomValue;
          const result = await options.auth.leaveGameRoom(roomId);
          context.variables[block.statusVariable || "roomStatus"] = result?.status || "left";
          break;
        }
        case "room-get-players": {
          if (!options.auth?.listGameRoomPlayers) throw new Error("Configure Supabase Auth pour consulter les participants.");
          const roomValue = getValue(block.roomId, context);
          const roomId = roomValue && typeof roomValue === "object" ? roomValue.room_id : roomValue;
          const players = await options.auth.listGameRoomPlayers(roomId);
          context.variables[block.playersVariable || "roomPlayers"] = cloneValue(players);
          context.variables[block.statusVariable || "roomStatus"] = "players-loaded";
          break;
        }
        case "room-sync-state": {
          if (!options.auth?.sendGameRoomEvent) throw new Error("Configure Supabase Auth pour synchroniser l’état du jeu.");
          const roomValue = getValue(block.roomId, context);
          const roomId = roomValue && typeof roomValue === "object" ? roomValue.room_id : roomValue;
          const state = getValue(block.state, context);
          if (!state || typeof state !== "object" || Array.isArray(state)) throw new Error("L’état du jeu doit être un objet (positions, score, niveau…).");
          const intervalMs = Math.max(50, Math.min(2000, Number(block.intervalMs) || 100));
          const now = Date.now();
          const lastSentAt = Number(context.variables.__motamiiLastStateSyncAt || 0);
          if (now - lastSentAt >= intervalMs) {
            await options.auth.sendGameRoomEvent(roomId, "motamii-state", { state, sender: options.auth.getSession?.()?.user?.id || null, updated_at: new Date().toISOString() });
            context.variables.__motamiiLastStateSyncAt = now;
            context.variables[block.statusVariable || "roomStatus"] = "state-sent";
          } else {
            context.variables[block.statusVariable || "roomStatus"] = "state-throttled";
          }
          break;
        }
        case "room-send-event": {
          if (!options.auth?.sendGameRoomEvent) throw new Error("Configure Supabase Auth pour envoyer un événement.");
          const roomValue = getValue(block.roomId, context);
          const roomId = roomValue && typeof roomValue === "object" ? roomValue.room_id : roomValue;
          await options.auth.sendGameRoomEvent(roomId, block.eventName, getValue(block.payload, context) ?? {});
          context.variables[block.statusVariable || "roomStatus"] = "event-sent";
          break;
        }
        case "room-listen": {
          if (!options.auth?.subscribeToGameRoom) throw new Error("Configure Supabase Realtime pour écouter les événements du salon.");
          const roomValue = getValue(block.roomId, context);
          const roomId = roomValue && typeof roomValue === "object" ? roomValue.room_id : roomValue;
          const unsubscribe = await options.auth.subscribeToGameRoom(roomId, {
            onEvent: (change) => {
              const event = change?.new || change;
              if (event && event.event_name) {
                context.variables[block.eventVariable || "lastRoomEvent"] = cloneValue(event);
                if (event.event_name === "motamii-state" && event.payload?.state) {
                  context.variables[block.stateVariable || "remoteGameState"] = cloneValue(event.payload.state);
                  options.onRoomState?.(cloneValue(event.payload.state), cloneValue(context.variables));
                }
                options.onRoomEvent?.(cloneValue(event), cloneValue(context.variables));
              }
            },
            onPresenceChange: (presence) => {
              context.variables[block.presenceVariable || "roomPresence"] = cloneValue(presence);
              options.onRoomPresenceChange?.(cloneValue(presence), cloneValue(context.variables));
            },
            onPlayersChange: async () => {
              try {
                const players = await options.auth.listGameRoomPlayers(roomId);
                context.variables[block.playersVariable || "roomPlayers"] = cloneValue(players);
                options.onRoomPlayersChange?.(cloneValue(players), cloneValue(context.variables));
              } catch (error) {
                options.onRoomError?.(error);
              }
            },
            onStatus: (status, error) => {
              const state = status === "RECONNECTING" ? "reconnecting"
                : status === "RECONNECTED" || status === "CONNECTED" ? "connected"
                : status === "DISCONNECTED" || status === "CLOSED" ? "disconnected"
                : status === "PRESENCE_ERROR" ? "presence-error" : null;
              if (state) context.variables[block.statusVariable || "roomStatus"] = state;
              options.onRoomStatus?.(status, error, cloneValue(context.variables));
            },
          });
          context.variables[block.statusVariable || "roomStatus"] = "listening";
          options.onRoomSubscription?.(unsubscribe, roomId);
          break;
        }
        case "auth-require-user": {
          if (!options.auth) throw new Error("Configure Supabase Auth dans l’onglet Comptes avant de protéger une page.");
          const session = options.auth.getSession?.();
          const user = session?.user || null;
          if (block.userVariable) context.variables[block.userVariable] = user ? { id: user.id || "", email: user.email || "" } : null;
          await execute(user ? block.then || [] : block.else || []);
          break;
        }
        case "auth-sign-up":
        case "auth-sign-in": {
          if (!options.auth) throw new Error("Configure Supabase Auth dans l’onglet Comptes avant d’utiliser ces blocs.");
          const email = getValue(block.email, context);
          const password = getValue(block.password, context);
          const user = block.type === "auth-sign-up"
            ? await options.auth.signUp(email, password)
            : await options.auth.signIn(email, password);
          context.variables[block.userVariable] = user ? { id: user.id || "", email: user.email || "", created_at: user.created_at || null, display_name: user.user_metadata?.full_name || "", avatar_url: user.user_metadata?.avatar_url || "", email_confirmed_at: user.email_confirmed_at || null } : null;
          context.variables[block.statusVariable] = block.type === "auth-sign-up" && !options.auth.getSession?.() ? "pending-confirmation" : "success";
          break;
        }
        case "auth-sign-out": {
          if (!options.auth) throw new Error("Configure Supabase Auth dans l’onglet Comptes avant d’utiliser ces blocs.");
          await options.auth.signOut();
          context.variables[block.statusVariable || "authStatus"] = "signed-out";
          break;
        }
        case "auth-get-profile": {
          if (!options.auth) throw new Error("Configure Supabase Auth dans l’onglet Comptes avant d’utiliser ces blocs.");
          const user = await options.auth.getProfile();
          context.variables[block.userVariable] = user ? { id: user.id || "", email: user.email || "", created_at: user.created_at || null, display_name: user.user_metadata?.full_name || "", avatar_url: user.user_metadata?.avatar_url || "", email_confirmed_at: user.email_confirmed_at || null } : null;
          context.variables[block.statusVariable] = user ? "signed-in" : "signed-out";
          break;
        }
        case "auth-update-profile": {
          if (!options.auth?.updateProfile) throw new Error("La modification de profil nécessite le runtime Supabase Auth.");
          const displayName = getValue(block.displayName, context);
          const avatarUrl = getValue(block.avatarUrl, context);
          const profile = await options.auth.updateProfile({ displayName, avatarUrl });
          context.variables[block.statusVariable || "authStatus"] = profile ? "profile-updated" : "error";
          break;
        }
        case "auth-update-email": {
          if (!options.auth?.updateEmail) throw new Error("Le changement d’adresse e-mail nécessite le runtime Supabase Auth.");
          const result = await options.auth.updateEmail(getValue(block.email, context));
          context.variables[block.statusVariable || "authStatus"] = result?.status || "email-change-pending";
          break;
        }
        case "auth-reset-password": {
          if (!options.auth?.requestPasswordReset) throw new Error("La récupération de mot de passe nécessite le runtime Supabase Auth.");
          await options.auth.requestPasswordReset(getValue(block.email, context));
          context.variables[block.statusVariable || "authStatus"] = "reset-email-sent";
          break;
        }
        case "auth-resend-verification": {
          if (!options.auth?.resendEmailVerification) throw new Error("La vérification d’e-mail nécessite le runtime Supabase Auth.");
          await options.auth.resendEmailVerification(getValue(block.email, context));
          context.variables[block.statusVariable || "authStatus"] = "verification-email-sent";
          break;
        }
        case "api-json-value": {
          const sourceVariable = String(block.sourceVariable || "").trim();
          const targetVariable = String(block.targetVariable || "").trim();
          if (!sourceVariable || !targetVariable) throw new Error("Variables JSON manquantes.");
          const value = getJsonPathValue(context.variables[sourceVariable], block.path || "");
          context.variables[targetVariable] = value === undefined ? null : cloneValue(value);
          break;
        }
        case "api-json-keys": {
          const sourceVariable = String(block.sourceVariable || "").trim();
          const targetList = String(block.targetList || "").trim();
          if (!sourceVariable || !targetList) throw new Error("Variables de lecture des clés JSON manquantes.");
          context.lists[targetList] = getJsonObjectKeys(context.variables[sourceVariable], block.path || "");
          break;
        }
        case "api-json-to-list": {
          const sourceVariable = String(block.sourceVariable || "").trim();
          const targetList = String(block.targetList || "").trim();
          if (!sourceVariable || !targetList) throw new Error("Variables de conversion JSON en liste manquantes.");
          context.lists[targetList] = cloneValue(getJsonArrayItems(context.variables[sourceVariable], block.path || ""));
          break;
        }
        case "api-json-stringify": {
          const sourceVariable = String(block.sourceVariable || "").trim();
          const targetVariable = String(block.targetVariable || "").trim();
          if (!sourceVariable || !targetVariable) throw new Error("Variables de conversion JSON en texte manquantes.");
          context.variables[targetVariable] = stringifyJsonPath(context.variables[sourceVariable], block.path || "");
          break;
        }
        case "api-json-display": {
          const sourceVariable = String(block.sourceVariable || "").trim();
          if (!sourceVariable) throw new Error("Variable source JSON manquante.");
          const value = getJsonPathValue(context.variables[sourceVariable], block.path || "");
          context.output.push(value === undefined ? "" : (typeof value === "string" ? value : JSON.stringify(value, null, 2)));
          break;
        }

        case "change-variable":
          context.variables[block.name] = (Number(context.variables[block.name]) || 0)
            + (Number(getValue(block.value, context)) || 0);
          break;
        case "list-create":
          context.lists[block.name] = [];
          break;
        case "list-add":
          if (!Array.isArray(context.lists[block.name])) context.lists[block.name] = [];
          context.lists[block.name].push(cloneValue(getValue(block.value, context)));
          break;
        case "list-remove":
          if (Array.isArray(context.lists[block.name])) {
            const index = Number(block.index);
            if (Number.isInteger(index) && index >= 0) context.lists[block.name].splice(index, 1);
          }
          break;
        case "sprite-create": {
          const name = String(block.name || "sprite").trim();
          if (!name || name.length > 80 || context.sprites[name]) throw new Error("Nom d’objet vide, trop long ou déjà utilisé : " + name);
          const x = Number(getValue(block.x ?? 80, context));
          const y = Number(getValue(block.y ?? 80, context));
          const radius = Number(block.radius ?? 20);
          if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(radius) || radius < 1 || radius > 500) throw new Error("La position de l’objet doit être numérique et son rayon valide.");
          context.sprites[name] = { name, sceneId: context.activeSceneId, x: Math.max(-100000, Math.min(100000, x)), y: Math.max(-100000, Math.min(100000, y)), direction: 0, appearance: String(block.appearance || "⭐"), radius, costumes: Array.isArray(block.costumes) ? block.costumes.map((item) => String(item)) : [], costumeDurations: Array.isArray(block.costumeDurations) ? block.costumeDurations.map(Number) : [], costumeTimelineStarts: Array.isArray(block.costumeTimelineStarts) ? block.costumeTimelineStarts.map(Number) : [], costumeIndex: 0 };
          notifySpritesChange();
          if (context.sprites[name].visible !== false && String(context.sprites[name].sceneId || "scene-1") === context.activeSceneId) {
            options.onSpriteActivated?.(name, cloneValue(context.sprites[name]), context.activeSceneId, cloneValue(context.sprites));
          }
          break;
        }
        case "sprite-delete": {
          const name = String(block.name || "").trim();
          if (!context.sprites[name]) throw new Error("Objet introuvable : " + name);
          delete context.sprites[name];
          notifySpritesChange();
          break;
        }
        case "set-sprite-scene": {
          const name = String(block.name || "sprite").trim();
          const sceneId = String(getValue(block.sceneId, context) || "").trim();
          const sprite = context.sprites[name];
          if (!sprite) throw new Error("Objet introuvable : " + name);
          if (!sceneId || !context.scenes[sceneId]) throw new Error("Scène introuvable : " + sceneId);
          sprite.sceneId = sceneId;
          notifySpritesChange();
          if (sprite.visible !== false && sceneId === context.activeSceneId) {
            options.onSpriteActivated?.(name, cloneValue(sprite), context.activeSceneId, cloneValue(context.sprites));
          }
          break;
        }
        case "sprite-clone": {
          const sourceName = String(block.name || "").trim();
          const source = context.sprites[sourceName];
          if (!source) throw new Error("Objet à cloner introuvable : " + sourceName);
          const baseName = String(block.cloneName || (sourceName + "-copie")).trim();
          if (!baseName || baseName.length > 80) throw new Error("Nom du clone invalide.");
          let cloneName = baseName;
          let suffix = 2;
          while (context.sprites[cloneName]) {
            cloneName = baseName + "-" + suffix;
            suffix += 1;
            if (suffix > 1000) throw new Error("Impossible de trouver un nom libre pour le clone.");
          }
          const offsetX = Number(getValue(block.offsetX ?? 24, context));
          const offsetY = Number(getValue(block.offsetY ?? 24, context));
          if (!Number.isFinite(offsetX) || !Number.isFinite(offsetY)) throw new Error("Décalage du clone invalide.");
          const clone = cloneValue(source);
          clone.name = cloneName;
          clone.x = Math.max(-100000, Math.min(100000, clone.x + offsetX));
          clone.y = Math.max(-100000, Math.min(100000, clone.y + offsetY));
          context.sprites[cloneName] = clone;
          notifySpritesChange();
          if (clone.visible !== false && String(clone.sceneId || "scene-1") === context.activeSceneId) {
            options.onSpriteActivated?.(cloneName, cloneValue(clone), context.activeSceneId, cloneValue(context.sprites));
          }
          break;
        }
        case "scene-create": {
          const name = String(block.name || "").trim();
          if (!name) throw new Error("Le nom de la scène est obligatoire.");
          const applySceneCreate = () => {
            const existing = Object.values(context.scenes).find((scene) => scene.name === name);
            const id = existing?.id || name;
            if (!existing) context.scenes[id] = { id, name, background: String(block.background || "#ffffff") };
            context.activeSceneId = id;
            notifySceneChange();
          };
          if (block.timelineStartMs !== undefined) await scheduleTimelineTask(Number(block.timelineStartMs), applySceneCreate);
          else applySceneCreate();
          break;
        }
        case "scene-switch": {
          const name = String(block.name || "").trim();
          const applySceneSwitch = () => {
            const scene = context.scenes[name] || Object.values(context.scenes).find((item) => item.name === name);
            if (!scene) throw new Error("Scène introuvable : " + name);
            context.activeSceneId = scene.id;
            notifySceneChange();
          };
          if (block.timelineStartMs !== undefined) await scheduleTimelineTask(Number(block.timelineStartMs), applySceneSwitch);
          else applySceneSwitch();
          break;
        }
        case "scene-set-background": {
          const background = String(block.background || "").trim();
          if (!background) throw new Error("L’arrière-plan de la scène est obligatoire.");
          context.scenes[context.activeSceneId].background = background;
          notifySceneChange();
          break;
        }
        case "platform-create": {
          const name = String(block.name || "plateforme").trim();
          const x = Number(block.x ?? 0), y = Number(block.y ?? 300);
          const width = Number(block.width ?? 180), height = Number(block.height ?? 16);
          if (!name || ![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0 || width > 10000 || height > 10000) {
            throw new Error("Paramètres de plateforme invalides (dimensions positives, maximum 10000).");
          }
          context.platforms[name] = { name, x, y, width, height, sceneId: context.activeSceneId };
          options.onPlatformsChange?.(cloneValue(context.platforms));
          break;
        }
        case "if-sprite-grounded": {
          const name = String(block.name || "").trim();
          const sprite = context.sprites[name];
          if (!sprite) throw new Error("Objet introuvable : " + name);
          const grounded = Boolean(sprite.physics?.grounded);
          await execute(grounded ? (block.then || []) : (block.else || []));
          break;
        }
        case "set-sprite-horizontal-speed": {
          const name = String(block.name || "").trim();
          const sprite = context.sprites[name];
          const speed = Number(block.speed);
          if (!sprite) throw new Error("Objet introuvable : " + name);
          if (!sprite.physics) throw new Error("Active d’abord la physique de cet objet.");
          if (!Number.isFinite(speed) || Math.abs(speed) > 10000) throw new Error("La vitesse horizontale doit être comprise entre -10000 et 10000 px/s.");
          sprite.physics.vx = speed;
          break;
        }
        case "if-sprite-touching": {
          const firstName = String(block.name || "").trim();
          const secondName = String(block.other || "").trim();
          const first = context.sprites[firstName];
          const second = context.sprites[secondName];
          if (!first) throw new Error("Objet introuvable : " + firstName);
          if (!second) throw new Error("Objet introuvable : " + secondName);
          const sameScene = (first.sceneId || "scene-1") === (second.sceneId || "scene-1");
          const dx = first.x - second.x;
          const dy = first.y - second.y;
          const radius = (Number(first.radius) || 20) + (Number(second.radius) || 20);
          const touching = sameScene && dx * dx + dy * dy <= radius * radius;
          await execute(touching ? (block.then || []) : (block.else || []));
          break;
        }
        case "keep-sprite-in-bounds": {
          const name = String(block.name || "").trim();
          const sprite = context.sprites[name];
          if (!sprite) throw new Error("Objet introuvable : " + name);
          const minX = Number(block.minX ?? 0), maxX = Number(block.maxX ?? 600);
          const minY = Number(block.minY ?? 0), maxY = Number(block.maxY ?? 400);
          if (![minX, maxX, minY, maxY].every(Number.isFinite) || minX > maxX || minY > maxY) {
            throw new Error("Limites du terrain invalides.");
          }
          const radius = Math.max(0, Number(sprite.radius) || 0);
          sprite.x = minX + radius > maxX - radius
            ? (minX + maxX) / 2
            : Math.max(minX + radius, Math.min(maxX - radius, sprite.x));
          sprite.y = minY + radius > maxY - radius
            ? (minY + maxY) / 2
            : Math.max(minY + radius, Math.min(maxY - radius, sprite.y));
          options.onSpritesChange?.(cloneValue(context.sprites));
          break;
        }
        case "enable-sprite-physics": {
          const name = String(block.name || "").trim();
          const sprite = context.sprites[name];
          if (!sprite) throw new Error("Objet introuvable : " + name);
          const vx = Number(block.vx ?? 0), vy = Number(block.vy ?? 0);
          const gravity = Number(block.gravity ?? 900), bounce = Number(block.bounce ?? 0.5);
          if (![vx, vy, gravity, bounce].every(Number.isFinite) || Math.abs(vx) > 10000 || Math.abs(vy) > 10000 || gravity < 0 || gravity > 5000 || bounce < 0 || bounce > 1) {
            throw new Error("Paramètres physiques invalides (vitesses ±10000, gravité 0–5000, rebond 0–1).");
          }
          sprite.physics = { vx, vy, gravity, bounce, grounded: false };
          break;
        }
        case "physics-step": {
          const name = String(block.name || "").trim();
          const sprite = context.sprites[name];
          if (!sprite) throw new Error("Objet introuvable : " + name);
          if (!sprite.physics) throw new Error("Active d’abord la physique de cet objet.");
          const deltaMs = Number(block.deltaMs ?? 16.67);
          const minX = Number(block.minX ?? 0), maxX = Number(block.maxX ?? 600);
          const minY = Number(block.minY ?? 0), maxY = Number(block.maxY ?? 400);
          if (!Number.isFinite(deltaMs) || deltaMs < 1 || deltaMs > 100 || ![minX, maxX, minY, maxY].every(Number.isFinite) || minX > maxX || minY > maxY) {
            throw new Error("Pas de temps (1–100 ms) ou limites physiques invalides.");
          }
          const physics = sprite.physics;
          const dt = deltaMs / 1000;
          const previousY = sprite.y;
          physics.grounded = false;
          physics.vy = Math.min(10000, physics.vy + physics.gravity * dt);
          sprite.x += physics.vx * dt;
          sprite.y += physics.vy * dt;
          const radius = Math.max(0, Number(sprite.radius) || 0);
          const left = minX + radius, right = maxX - radius;
          const top = minY + radius, bottom = maxY - radius;
          if (left > right) sprite.x = (minX + maxX) / 2;
          else if (sprite.x < left) { sprite.x = left; physics.vx = Math.abs(physics.vx) * physics.bounce; }
          else if (sprite.x > right) { sprite.x = right; physics.vx = -Math.abs(physics.vx) * physics.bounce; }
          if (top > bottom) { sprite.y = (minY + maxY) / 2; physics.vy = 0; }
          else if (sprite.y < top) { sprite.y = top; physics.vy = Math.abs(physics.vy) * physics.bounce; }
          else if (!resolvePlatformLanding(sprite, previousY, Object.values(context.platforms), sprite.sceneId || "scene-1") && sprite.y > bottom) {
            sprite.y = bottom;
            physics.vy = -Math.abs(physics.vy) * physics.bounce;
            physics.grounded = physics.gravity > 0;
          }
          options.onSpritesChange?.(cloneValue(context.sprites));
          break;
        }
        case "jump-sprite": {
          const name = String(block.name || "").trim();
          const sprite = context.sprites[name];
          if (!sprite) throw new Error("Objet introuvable : " + name);
          if (!sprite.physics) throw new Error("Active d’abord la physique de cet objet.");
          const force = Number(block.force ?? 420);
          if (!Number.isFinite(force) || force <= 0 || force > 3000) throw new Error("La force du saut doit être comprise entre 1 et 3000.");
          if (sprite.physics.grounded) {
            sprite.physics.vy = -force;
            sprite.physics.grounded = false;
          }
          break;
        }
        case "set-sprite-image": {
          const name = String(block.name || "sprite").trim();
          const sprite = context.sprites[name];
          if (!sprite) throw new Error("Objet introuvable : " + name);
          const src = String(block.src || "").trim();
        const remote = src.startsWith("http://") || src.startsWith("https://");
        const dataImage = ["data:image/png;base64,", "data:image/jpeg;base64,", "data:image/gif;base64,", "data:image/webp;base64,"].some((prefix) => src.startsWith(prefix));
        const imagePath = src.split("?")[0].split("#")[0].toLowerCase();
        const relative = !src.includes("..") && !src.startsWith("/") && !src.includes(":") && [".png", ".jpg", ".jpeg", ".gif", ".webp"].some((extension) => imagePath.endsWith(extension));
          if (!src || (!remote && !dataImage && !relative)) throw new Error("Source d’image invalide.");
          sprite.appearance = src;
          sprite.costumes = [];
          sprite.costumeIndex = 0;
          notifySpritesChange();
          break;
        }
        case "set-sprite-size": {
          const name = String(block.name || "sprite").trim();
          const sprite = context.sprites[name];
          const width = Number(block.width), height = Number(block.height);
          if (!sprite) throw new Error("Objet introuvable : " + name);
          if (![width, height].every(Number.isFinite) || width < 1 || height < 1 || width > 2000 || height > 2000) throw new Error("Dimensions d’image invalides (1 à 2000 pixels).");
          sprite.width = width;
          sprite.height = height;
          notifySpritesChange();
          break;
        }
        case "show-sprite":
        case "hide-sprite": {
          const name = String(block.name || "sprite").trim();
          const sprite = context.sprites[name];
          if (!sprite) throw new Error("Objet introuvable : " + name);
          sprite.visible = block.type === "show-sprite";
          notifySpritesChange();
          break;
        }
        case "move-sprite": {
          const sprite = context.sprites[String(block.name || "sprite")];
          if (!sprite) throw new Error("Objet introuvable : " + String(block.name || "sprite"));
          const distance = Number(getValue(block.distance, context));
          if (!Number.isFinite(distance)) throw new Error("La distance doit être numérique.");
          const radians = sprite.direction * Math.PI / 180;
          sprite.x = Math.max(-100000, Math.min(100000, sprite.x + Math.cos(radians) * distance));
          sprite.y = Math.max(-100000, Math.min(100000, sprite.y + Math.sin(radians) * distance));
          break;
        }
        case "set-sprite-position": {
          const sprite = context.sprites[String(block.name || "sprite")];
          if (!sprite) throw new Error("Objet introuvable : " + String(block.name || "sprite"));
          const x = Number(getValue(block.x, context)), y = Number(getValue(block.y, context));
          if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error("Les coordonnées doivent être numériques.");
          sprite.x = Math.max(-100000, Math.min(100000, x));
          sprite.y = Math.max(-100000, Math.min(100000, y));
          break;
        }
        case "turn-sprite":
        case "set-sprite-direction": {
          const sprite = context.sprites[String(block.name || "sprite")];
          if (!sprite) throw new Error("Objet introuvable : " + String(block.name || "sprite"));
          const degrees = Number(getValue(block.degrees, context));
          if (!Number.isFinite(degrees)) throw new Error("L’angle doit être numérique.");
          sprite.direction = block.type === "turn-sprite"
            ? ((sprite.direction + degrees) % 360 + 360) % 360
            : ((degrees % 360) + 360) % 360;
          break;
        }
        case "set-sprite-costume":
        case "next-sprite-costume": {
          const sprite = context.sprites[String(block.name || "sprite")];
          if (!sprite) throw new Error("Objet introuvable : " + String(block.name || "sprite"));
          if (!Array.isArray(sprite.costumes) || !sprite.costumes.length) throw new Error("Aucun costume associé à cet objet.");
          const index = block.type === "next-sprite-costume"
            ? (sprite.costumeIndex + 1) % sprite.costumes.length
            : Number(block.index);
          if (!Number.isInteger(index) || index < 0 || index >= sprite.costumes.length) throw new Error("Index de costume invalide.");
          sprite.costumeIndex = index;
          sprite.appearance = sprite.costumes[index];
          options.onSpritesChange?.(cloneValue(context.sprites));
          break;
        }
        case "tween-sprite": {
          const name = String(block.name || "sprite");
          const sprite = context.sprites[name];
          if (!sprite) throw new Error("Objet introuvable : " + name);
          const duration = Number(block.duration);
          const fields = ["x", "y", "width", "height", "degrees"];
          const targets = fields.filter((field) => block[field] !== undefined);
          const startMs = Number(block.timelineStartMs ?? 0);
          if (!Number.isFinite(duration) || duration < 40 || duration > 10000 || !targets.length || !["linear", "ease-in", "ease-out", "ease-in-out"].includes(block.easing || "linear")
            || !Number.isFinite(startMs) || startMs < 0 || startMs > 600000) throw new Error("Paramètres d’image clé invalides.");
          const animate = async (scheduledStart = startMs) => {
            const starts = Object.fromEntries(targets.map((field) => [field, field === "degrees" ? Number(sprite.direction) || 0 : Number(sprite[field] ?? (field === "width" || field === "height" ? sprite.radius * 2 : 0))]));
            const ends = Object.fromEntries(targets.map((field) => [field, Number(block[field])]));
            if (targets.some((field) => !Number.isFinite(ends[field]) || (["width", "height"].includes(field) && (ends[field] < 1 || ends[field] > 2000)))) throw new Error("Valeurs cibles d’image clé invalides.");
            const ease = (t) => block.easing === "ease-in" ? t * t : block.easing === "ease-out" ? 1 - (1 - t) * (1 - t) : block.easing === "ease-in-out" ? t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2 : t;
            let progressMs = block.timelineStartMs !== undefined ? Math.max(0, Math.min(duration, timelineElapsed() - scheduledStart)) : 0;
            while (true) {
              checkExecution();
              const progress = ease(Math.min(1, progressMs / duration));
              for (const field of targets) {
                const value = starts[field] + (ends[field] - starts[field]) * progress;
                if (field === "degrees") sprite.direction = ((value % 360) + 360) % 360;
                else sprite[field] = value;
              }
              notifySpritesChange();
              if (progressMs >= duration) break;
              const waitMs = Math.min(16, duration - progressMs);
              await sleep(waitMs, options.signal, options.playback);
              progressMs = block.timelineStartMs !== undefined
                ? Math.max(progressMs, Math.min(duration, timelineElapsed() - scheduledStart))
                : Math.min(duration, progressMs + waitMs);
            }
          };
          if (block.timelineStartMs !== undefined) scheduleTimelineTask(startMs, animate);
          else await animate();
          break;
        }
        case "animate-sprite": {
          const sprite = context.sprites[String(block.name || "sprite")];
          if (!sprite) throw new Error("Objet introuvable : " + String(block.name || "sprite"));
          if (!Array.isArray(sprite.costumes) || sprite.costumes.length < 2) throw new Error("Ajoute au moins deux costumes à cet objet pour l’animer.");
          const duration = Number(block.duration);
          const loops = Number(block.loops);
          if (!Number.isFinite(duration) || duration < 40 || duration > 5000) throw new Error("La durée d’une image doit être comprise entre 40 et 5000 ms.");
          if (!Number.isInteger(loops) || loops < 1 || loops > 100) throw new Error("Le nombre de cycles doit être compris entre 1 et 100.");
          const starts = sprite.costumeTimelineStarts;
          if (Array.isArray(starts) && starts.length === sprite.costumes.length) {
            const durations = sprite.costumes.map((_costume, index) => Number(sprite.costumeDurations?.[index] ?? duration));
            if (durations.some((value) => !Number.isFinite(value) || value < 40 || value > 5000)
              || starts.some((value) => !Number.isFinite(value) || value < 0 || value > 600000)) {
              throw new Error("Placement ou durée du costume invalide.");
            }
            const cycleDuration = Math.max(...starts.map((start, index) => start + durations[index]), 40);
            for (let cycle = 0; cycle < loops; cycle += 1) {
              for (let index = 0; index < sprite.costumes.length; index += 1) {
                const atMs = Number(block.timelineStartMs ?? 0) + cycle * cycleDuration + starts[index];
                scheduleTimelineTask(atMs, () => {
                  checkExecution();
                  sprite.costumeIndex = index;
                  sprite.appearance = sprite.costumes[index];
                  notifySpritesChange();
                });
              }
            }
          } else {
            for (let cycle = 0; cycle < loops; cycle += 1) {
              for (let index = 0; index < sprite.costumes.length; index += 1) {
                checkExecution();
                sprite.costumeIndex = index;
                sprite.appearance = sprite.costumes[index];
                notifySpritesChange();
                const frameDuration = Number(sprite.costumeDurations?.[index] ?? duration);
                if (!Number.isFinite(frameDuration) || frameDuration < 40 || frameDuration > 5000) throw new Error("La durée du costume " + (index + 1) + " doit être comprise entre 40 et 5 000 ms.");
                await sleep(frameDuration, options.signal, options.playback);
              }
            }
          }
          break;
        }
        case "video-play": {
          const name = String(block.name || "video").trim();
          const src = String(block.src || "").trim();
          const volume = Number(block.volume ?? 1);
          const remote = src.startsWith("http://") || src.startsWith("https://");
          const dataVideo = ["data:video/mp4;base64,", "data:video/webm;base64,", "data:video/ogg;base64,", "data:video/x-m4v;base64,"].some((prefix) => src.startsWith(prefix));
          const videoPath = src.split("?")[0].split("#")[0].toLowerCase();
          const relative = !src.includes("..") && !src.startsWith("/") && !src.includes(":") && [".mp4", ".webm", ".ogv", ".m4v"].some((extension) => videoPath.endsWith(extension));
          if (!name || name.length > 80 || !src || (!remote && !dataVideo && !relative) || !Number.isFinite(volume) || volume < 0 || volume > 1) throw new Error("Paramètres vidéo invalides.");
          options.onVideoAction?.({ type: "play", name, src, volume, loop: Boolean(block.loop), controls: block.controls !== false });
          break;
        }
        case "video-pause":
        case "video-resume":
        case "video-stop": {
          const name = String(block.name || "video").trim();
          if (!name || name.length > 80) throw new Error("Nom vidéo invalide.");
          options.onVideoAction?.({ type: block.type.slice(6), name });
          break;
        }
        case "video-volume": {
          const name = String(block.name || "video").trim();
          const volume = Number(block.volume);
          if (!name || !Number.isFinite(volume) || volume < 0 || volume > 1) throw new Error("Volume vidéo invalide.");
          options.onVideoAction?.({ type: "volume", name, volume });
          break;
        }
        case "audio-play":
        case "music-play": {
          const channel = block.type === "music-play" ? "music" : "sound";
          const name = channel === "music" ? "music" : String(block.name || "son").trim();
          const volume = Number(block.volume ?? 1);
          if (!name || name.length > 80 || !Number.isFinite(volume) || volume < 0 || volume > 1 || !String(block.src || "").trim()) {
            throw new Error("Paramètres audio invalides.");
          }
          const startMs = Number(block.timelineStartMs ?? 0);
          const hasTimelineDuration = block.timelineDurationMs !== undefined;
          const durationMs = Number(block.timelineDurationMs ?? 700);
          if (!Number.isFinite(startMs) || startMs < 0 || startMs > 600000
            || (hasTimelineDuration && (!Number.isFinite(durationMs) || durationMs < 100 || durationMs > 600000))) {
            throw new Error("Placement ou durée du clip audio invalide.");
          }
          const play = () => options.onAudioAction?.({ type: "play", channel, name, src: String(block.src), volume, loop: channel === "music" || Boolean(block.loop) });
          const stop = () => options.onAudioAction?.({ type: "stop", channel, name });
          const elapsedAtStart = timelineElapsed();
          const clipEnd = hasTimelineDuration ? startMs + durationMs : Infinity;
          if (elapsedAtStart < clipEnd) {
            const playAtOffset = () => {
              const seekMs = Math.max(0, timelineElapsed() - startMs);
              options.onAudioAction?.({
                type: "play", channel, name, src: String(block.src), volume,
                loop: channel === "music" || Boolean(block.loop),
                ...(block.timelineStartMs !== undefined && seekMs > 0 ? { seekMs } : {}),
              });
            };
            if (startMs <= elapsedAtStart) playAtOffset();
            else scheduleTimelineAction(startMs, playAtOffset);
            if (hasTimelineDuration && (channel === "sound" || !Boolean(block.loop))) {
              if (startMs + durationMs > elapsedAtStart) scheduleTimelineAction(startMs + durationMs, stop);
            }
          }
          break;
        }
        case "audio-stop": {
          options.onAudioAction?.({ type: "stop", channel: "sound", name: String(block.name || "").trim() });
          break;
        }
        case "audio-volume": {
          const channel = block.channel === "music" ? "music" : "sound";
          const name = channel === "music" ? "music" : String(block.name || "son").trim();
          const volume = Number(block.volume);
          if (!Number.isFinite(volume) || volume < 0 || volume > 1) throw new Error("Le volume doit être compris entre 0 et 1.");
          options.onAudioAction?.({ type: "volume", channel, name, volume });
          break;
        }
        case "music-stop":
          options.onAudioAction?.({ type: "stop", channel: "music", name: "music" });
          break;
        case "media-input": {
          if (typeof options.mediaInput !== "function") throw new Error("Aucun sélecteur de média n’est configuré.");
          const media = await options.mediaInput({ kind: block.mediaKind || "all", name: block.name });
          if (media) {
            if (!media.dataUrl || !/^(image|audio|video)\//.test(String(media.type || ""))) throw new Error("Fichier média invalide.");
            context.variables[block.name] = media.dataUrl;
            context.variables[block.name + "Name"] = String(media.name || "");
            context.variables[block.name + "Type"] = String(media.type || "");
            options.onMediaSelected?.(cloneValue(media));
          }
          break;
        }
        case "input": {
          if (typeof options.input !== "function") throw new Error("Ce projet demande une saisie clavier, mais aucune fonction de saisie n\u0027est configurée.");
          const answer = await options.input(String(block.prompt || ""), { kind: ["number", "password"].includes(block.inputKind) ? block.inputKind : "text", name: block.name });
          if (block.inputKind === "number") {
            const number = Number(answer);
            if (!Number.isFinite(number)) throw new Error("La saisie doit être un nombre valide.");
            context.variables[block.name] = number;
          } else context.variables[block.name] = String(answer ?? "");
          break;
        }
        case "validate-email": {
          const name = String(block.name || "").trim();
          if (!/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(name)) throw new Error("Nom de variable de validation e-mail invalide.");
          const address = String(getValue(block.address, context) ?? "").trim();
          const valid = address.length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(address)
            && address.split("@")[0].length <= 64 && !address.includes("..");
          context.variables[name] = valid;
          break;
        }
        case "generate-phone-number": {
          const name = String(block.name || "").trim();
          if (!/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(name)) throw new Error("Nom de variable de numéro invalide.");
          const random = typeof options.random === "function" ? options.random : Math.random;
          const digits = Array.from({ length: 9 }, () => Math.floor(Math.max(0, Math.min(0.999999999, Number(random()) || 0)) * 10)).join("");
          context.variables[name] = "+999 " + digits.slice(0, 3) + " " + digits.slice(3, 6) + " " + digits.slice(6);
          break;
        }
        case "generate-email-address": {
          const name = String(block.name || "").trim();
          if (!/^[\\p{L}_$][\\p{L}\\p{N}_$-]{0,79}$/u.test(name)) throw new Error("Nom de variable d’adresse e-mail invalide.");
          const prefix = String(block.prefix || "utilisateur").toLowerCase().replace(/[^a-z0-9-]/g, "").replace(/^-+|-+$/g, "").slice(0, 24) || "utilisateur";
          const random = typeof options.random === "function" ? options.random : Math.random;
          const token = Array.from({ length: 8 }, () => Math.floor(Math.max(0, Math.min(0.999999999, Number(random()) || 0)) * 10)).join("");
          context.variables[name] = prefix + "-" + token + "@example.invalid";
          break;
        }
        case "text-concat":
          context.variables[block.name] = String(getValue(block.first, context) ?? "") + String(getValue(block.second, context) ?? "");
          break;
        case "text-length":
          context.variables[block.name] = Array.from(String(getValue(block.source, context) ?? "")).length;
          break;
        case "text-replace":
          context.variables[block.name] = String(getValue(block.source, context) ?? "").split(String(block.search ?? "")).join(String(block.replacement ?? ""));
          break;
        case "text-split":
          context.variables[block.name] = String(getValue(block.source, context) ?? "").split(String(block.separator ?? ","));
          break;
        case "if": {
          const branch = evaluate(block.condition, context) ? "then" : "else";
          const child = branch === "then" ? block.then || [] : block.else || [];
          await execute(child, false, 0, checkpointable ? [...path, { kind: "if", blockIndex, branch }] : [], checkpointable);
          break;
        }
        case "repeat": {
          const count = Math.max(0, Math.floor(Number(getValue(block.count, context)) || 0));
          if (count > limits.maxLoopIterations) throw new Error("Limite de répétitions atteinte.");
          for (let i = 0; i < count; i += 1) {
            checkExecution();
            await execute(block.body || [], false, 0, [...path, { kind: "repeat", blockIndex, iterationIndex: i }], checkpointable);
          }
          break;
        }
        case "while": {
          let iterations = 0;
          while (evaluate(block.condition, context)) {
            checkExecution();
            iterations += 1;
            if (iterations > limits.maxLoopIterations) throw new Error("Limite de répétitions atteinte.");
            await execute(block.body || [], false, 0, [...path, { kind: "while", blockIndex, iterationIndex: iterations - 1 }], checkpointable);
          }
          break;
        }
        case "wait": {
          const ms = Math.max(0, Number(getValue(block.milliseconds, context)) || 0);
          if (ms > limits.maxWaitMs) throw new Error("Durée d'attente trop longue.");
          await sleep(ms, options.signal, options.playback);
          break;
        }
        case "emit":
          context.events.push({
            name: String(block.name || "message"),
            value: cloneValue(getValue(block.value, context)),
          });
          break;
        case "log":
          context.output.push(String(getValue(block.value, context) ?? ""));
          break;
        case "stop":
          context.stopped = true;
          return;
        default:
          throw new Error("Type de bloc non pris en charge par le moteur : " + block.type);
      }
      if (context.stopped) return;
      if (checkpointable) emitCheckpoint(blockIndex + 1, path);
    }
  };

  if (resume?.continuation?.path?.length) {
    const path = resume.continuation.path;
    let stack = blocks;
    const resolved = [];
    for (const step of path) {
      const parent = stack[step.blockIndex];
      if (!parent || !Number.isInteger(step.blockIndex)) throw new Error("Chemin de reprise invalide.");
      let child;
      if (step.kind === "if" && parent.type === "if" && ["then", "else"].includes(step.branch)) {
        child = step.branch === "then" ? parent.then || [] : parent.else || [];
      } else if (step.kind === "repeat" && parent.type === "repeat" && Number.isInteger(step.iterationIndex)
        && step.iterationIndex >= 0) {
        child = parent.body || [];
      } else if (step.kind === "while" && parent.type === "while" && Number.isInteger(step.iterationIndex) && step.iterationIndex >= 0) {
        child = parent.body || [];
      } else throw new Error("Chemin de reprise invalide.");
      resolved.push({ parent, parentStack: stack, step });
      stack = child;
    }
    await execute(stack, false, resume.continuation.nextBlockIndex, path);
    for (let i = resolved.length - 1; i >= 0; i -= 1) {
      const { parent, parentStack, step } = resolved[i];
      const parentPath = path.slice(0, i);
      if (step.kind === "repeat") {
        const count = Math.max(0, Math.floor(Number(getValue(parent.count, context)) || 0));
        for (let iteration = step.iterationIndex + 1; iteration < count; iteration += 1) {
          checkExecution();
          await execute(parent.body || [], false, 0, [...parentPath, { ...step, iterationIndex: iteration }]);
        }
      } else if (step.kind === "while") {
        let iterations = step.iterationIndex + 1;
        while (evaluate(parent.condition, context)) {
          checkExecution();
          iterations += 1;
          if (iterations > limits.maxLoopIterations) throw new Error("Limite de répétitions atteinte.");
          await execute(parent.body || [], false, 0, [...parentPath, { ...step, iterationIndex: iterations - 1 }]);
        }
      }
      await execute(parentStack, i === 0, step.blockIndex + 1, parentPath);
    }
  } else {
    await execute(blocks, true, resume?.nextBlockIndex ?? 0);
  }
  if (timelineTasks.length) await Promise.all(timelineTasks);
  if (options.waitForTimelineActions && timelineActionTasks.length) await Promise.all(timelineActionTasks);
  return {
    variables: context.variables,
    lists: context.lists,
    sprites: context.sprites,
    platforms: context.platforms,
    scenes: context.scenes,
    activeSceneId: context.activeSceneId,
    events: context.events,
    output: context.output,
    steps: context.steps,
    stopped: context.stopped,
  };
}
