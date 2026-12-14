import { parseJsonPath } from "./jsonData.js";
import { validateDataViewBlock } from "./dataViews.js";
import { runBlocks } from "./blockRuntime.js";

function parseOperand(source) {
  const value = String(source ?? "").trim();
  if (!value) throw new Error("Valeur manquante dans la condition.");
  if (/^-?(?:\d+\.?\d*|\.\d+)$/.test(value)) return Number(value);
  if (value === "true") return true;
  if (value === "false") return false;
  if (value === "null") return null;
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    return value.slice(1, -1);
  }
  if (/^[\p{L}_$][\p{L}\p{N}_$-]*$/u.test(value)) {
    return { kind: "variable", name: value };
  }
  throw new Error("Valeur de condition invalide : " + value);
}

export function parseEditorCondition(source) {
  const match = String(source || "").trim().match(/^(.+?)\s*(contains|==|!=|>=|<=|>|<)\s*(.+)$/);
  if (!match) throw new Error("Condition invalide. Exemple : score > 0.");
  const leftSource = match[1].trim();
  const isList = leftSource.startsWith("@");
  const leftName = (isList ? leftSource.slice(1) : leftSource).replace(/^["']|["']$/g, "");
  if (!leftName) throw new Error("Variable ou liste manquante dans la condition.");
  return {
    left: { kind: isList ? "list" : "variable", name: leftName },
    operator: match[2],
    right: parseOperand(match[3]),
  };
}

function isValidRoomPayload(value) {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    return parsed !== undefined && JSON.stringify(parsed).length <= 16000;
  } catch {
    return false;
  }
}

function parseTextValue(value) {
  const text = String(value ?? "");
  if (text.startsWith("$")) return { kind: "variable", name: text.slice(1) };
  return text;
}

function parseInitialValue(value) {
  if (value === undefined || value === null || value === "") return "";
  const text = String(value).trim();
  if (/^-?(?:\d+\.?\d*|\.\d+)$/.test(text)) return Number(text);
  if (text === "true") return true;
  if (text === "false") return false;
  return String(value);
}

const supported = new Set(["condition", "repeat", "media-input", "cloud-variable", "cloud-save", "cloud-read", "cloud-delete", "room-create", "room-join", "room-leave", "room-get-players", "room-send-event", "room-sync-state", "room-listen", "variable", "change-variable", "list-create", "list-add", "list-remove", "text-input", "ai-generate", "ai-summarize", "validate-email", "generate-phone-number", "generate-email-address", "text-concat", "text-length", "text-replace", "text-split", "wait", "text", "heading", "event-key-down", "event-key-up", "event-click", "event-double-click", "event-pointer-down", "event-pointer-up", "event-scene-enter", "event-sprite-enter", "sprite-create", "sprite-delete", "sprite-clone", "set-sprite-scene", "set-sprite-image", "set-sprite-size", "show-sprite", "hide-sprite", "move-sprite", "set-sprite-position", "turn-sprite", "set-sprite-direction", "set-sprite-costume", "next-sprite-costume", "animate-sprite", "tween-sprite", "scene-create", "scene-switch", "scene-set-background", "if-sprite-touching", "if-sprite-grounded", "keep-sprite-in-bounds", "enable-sprite-physics", "physics-step", "jump-sprite", "platform-create", "set-sprite-horizontal-speed", "audio-play", "audio-stop", "audio-volume", "music-play", "music-stop", "video-play", "video-pause", "video-resume", "video-stop", "video-volume", "api-request", "api-json-value", "api-json-keys", "api-json-to-list", "api-json-stringify", "api-json-display", "auth-sign-up", "auth-sign-in", "auth-sign-out", "auth-get-profile", "auth-require-user", "auth-update-profile", "auth-update-email", "auth-reset-password", "auth-resend-verification", "data-table", "data-cards", "form-view", "scroll-page", "scroll-to-element", "open-url", "navigate-url", "get-current-url", "get-url-parameter"]);

export function convertEditorBlocks(blocks = []) {
  if (!Array.isArray(blocks)) throw new Error("Les blocs du projet doivent être une liste.");
  const warnings = [];
  const convert = (items, location = "racine") => items.flatMap((block, index) => {
    const where = location + " / bloc " + (index + 1);
    if (!block || typeof block !== "object") throw new Error(where + " est invalide.");
    if (block.type.startsWith("event-")) return [];
    if (block.type === "form-view") {
      warnings.push(where + " (formulaire web) n'est pas pris en charge dans un jeu 2D exporté.");
      return [];
    }
    if (!supported.has(block.type)) {
      warnings.push(where + " (" + (block.label || block.type || "inconnu") + ") n'est pas encore exécutable.");
      return [];
    }
    const converted = (() => {
      switch (block.type) {
      case "condition":
        return [{
          type: "if",
          condition: parseEditorCondition(block.value),
          then: convert(block.then || [], where + " / ALORS"),
          else: convert(block.else || [], where + " / SINON"),
        }];
      case "repeat": {
        const count = Number(block.value);
        if (!Number.isFinite(count) || count < 0) throw new Error(where + " : nombre de répétitions invalide.");
        return [{ type: "repeat", count, body: convert(block.body || [], where + " / FAIRE") }];
      }
      case "cloud-variable":
      case "cloud-save": {
        const appId = String(block.appId || "").trim();
        const key = String(block.key || block.value || "").trim();
        const statusVariable = String(block.statusVariable || "cloudStatus").trim();
        if (!appId || appId.length > 120 || !key || key.length > 120 || !/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(statusVariable)) throw new Error(where + " : identifiant d’application, clé cloud ou variable de statut invalide.");
        const source = String(block.data ?? block.initial ?? "");
        const data = source.startsWith("$") ? { kind: "variable", name: source.slice(1) } : parseInitialValue(source);
        return [{ type: block.type, appId, key, data, statusVariable }];
      }
      case "cloud-read": {
        const appId = String(block.appId || "").trim();
        const key = String(block.key || "").trim();
        const targetVariable = String(block.targetVariable || "cloudValue").trim();
        const statusVariable = String(block.statusVariable || "cloudStatus").trim();
        if (!appId || appId.length > 120 || !key || key.length > 120 || !/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(targetVariable) || !/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(statusVariable)) throw new Error(where + " : paramètres de lecture cloud invalides.");
        return [{ type: "cloud-read", appId, key, targetVariable, statusVariable }];
      }
      case "cloud-delete": {
        const appId = String(block.appId || "").trim();
        const key = String(block.key || "").trim();
        const statusVariable = String(block.statusVariable || "cloudStatus").trim();
        if (!appId || appId.length > 120 || !key || key.length > 120 || !/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(statusVariable)) throw new Error(where + " : paramètres de suppression cloud invalides.");
        return [{ type: "cloud-delete", appId, key, statusVariable }];
      }
      case "room-create": {
        const appId = String(block.appId || "").trim();
        const roomName = parseTextValue(block.roomName ?? "Salon de jeu");
        const maxPlayers = Number(block.maxPlayers ?? 8);
        const roomVariable = String(block.roomVariable || "gameRoom").trim();
        const codeVariable = String(block.codeVariable || "roomCode").trim();
        const statusVariable = String(block.statusVariable || "roomStatus").trim();
        const validName = (name) => /^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(name);
        if (!appId || appId.length > 120 || !Number.isInteger(maxPlayers) || maxPlayers < 2 || maxPlayers > 16 || !validName(roomVariable) || !validName(codeVariable) || !validName(statusVariable)) throw new Error(where + " : paramètres de création de salon invalides.");
        return [{ type: "room-create", appId, roomName, maxPlayers, roomVariable, codeVariable, statusVariable }];
      }
      case "room-join": {
        const roomCode = parseTextValue(block.roomCode ?? block.value ?? "");
        const roomVariable = String(block.roomVariable || "gameRoom").trim();
        const statusVariable = String(block.statusVariable || "roomStatus").trim();
        const validName = (name) => /^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(name);
        if (!roomCode || !validName(roomVariable) || !validName(statusVariable)) throw new Error(where + " : paramètres de connexion au salon invalides.");
        return [{ type: "room-join", roomCode, roomVariable, statusVariable }];
      }
      case "room-leave": {
        const roomId = parseTextValue(block.roomId ?? "$gameRoom.room_id");
        const statusVariable = String(block.statusVariable || "roomStatus").trim();
        if (!roomId || !/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(statusVariable)) throw new Error(where + " : paramètres de sortie du salon invalides.");
        return [{ type: "room-leave", roomId, statusVariable }];
      }
      case "room-get-players": {
        const roomId = parseTextValue(block.roomId ?? "$gameRoom.room_id");
        const playersVariable = String(block.playersVariable || "roomPlayers").trim();
        const statusVariable = String(block.statusVariable || "roomStatus").trim();
        const validName = (name) => /^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(name);
        if (!roomId || !validName(playersVariable) || !validName(statusVariable)) throw new Error(where + " : paramètres de lecture des joueurs invalides.");
        return [{ type: "room-get-players", roomId, playersVariable, statusVariable }];
      }
      case "room-sync-state": {
        const roomId = parseTextValue(block.roomId ?? "$gameRoom.room_id");
        const state = parseTextValue(block.state ?? "$gameState");
        const intervalMs = Number(block.intervalMs ?? 100);
        const statusVariable = String(block.statusVariable || "roomStatus").trim();
        if (!roomId || !state || !Number.isFinite(intervalMs) || intervalMs < 50 || intervalMs > 2000 || !/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(statusVariable)) throw new Error(where + " : paramètres de synchronisation invalides.");
        return [{ type: "room-sync-state", roomId, state, intervalMs, statusVariable }];
      }
      case "room-send-event": {
        const roomId = parseTextValue(block.roomId ?? "$gameRoom.room_id");
        const eventName = String(block.eventName || "").trim();
        const payloadSource = parseTextValue(block.payload ?? "{}");
        let payload = payloadSource;
        if (typeof payloadSource === "string") {
          try { payload = JSON.parse(payloadSource); } catch { payload = payloadSource; }
        }
        const statusVariable = String(block.statusVariable || "roomStatus").trim();
        if (!roomId || !/^[A-Za-z0-9_.:-]{1,64}$/.test(eventName) || !isValidRoomPayload(payloadSource) || !/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(statusVariable)) throw new Error(where + " : paramètres d’événement invalides.");
        return [{ type: "room-send-event", roomId, eventName, payload, statusVariable }];
      }
      case "room-listen": {
        const roomId = parseTextValue(block.roomId ?? "$gameRoom.room_id");
        const eventVariable = String(block.eventVariable || "lastRoomEvent").trim();
        const playersVariable = String(block.playersVariable || "roomPlayers").trim();
        const presenceVariable = String(block.presenceVariable || "roomPresence").trim();
        const stateVariable = String(block.stateVariable || "remoteGameState").trim();
        const statusVariable = String(block.statusVariable || "roomStatus").trim();
        const validName = (name) => /^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(name);
        if (!roomId || !validName(eventVariable) || !validName(playersVariable) || !validName(presenceVariable) || !validName(stateVariable) || !validName(statusVariable)) throw new Error(where + " : paramètres d’écoute invalides.");
        return [{ type: "room-listen", roomId, eventVariable, playersVariable, presenceVariable, stateVariable, statusVariable }];
      }
      case "variable":
        return [{ type: "set-variable", name: String(block.value || "").trim(), value: parseInitialValue(block.initial) }];
      case "change-variable":
        return [{ type: "change-variable", name: String(block.value || "").trim(), value: parseInitialValue(block.amount) }];
      case "list-create":
        return [{ type: "list-create", name: String(block.value || "").trim() }];
      case "list-add": {
        const item = String(block.item ?? "");
        const value = item.startsWith("$") ? { kind: "variable", name: item.slice(1) } : parseInitialValue(item);
        return [{ type: "list-add", name: String(block.value || "").trim(), value }];
      }
      case "list-remove": {
        const index = Number(block.index);
        if (!Number.isInteger(index) || index < 0) throw new Error(where + " : index de liste invalide.");
        return [{ type: "list-remove", name: String(block.value || "").trim(), index }];
      }
      case "scene-create": {
        const name = String(block.name || "").trim();
        if (!name) throw new Error(where + " : nom de scène manquant.");
        return [{ type: "scene-create", name, background: String(block.background || "#ffffff") }];
      }
      case "scene-switch": {
        const name = String(block.name || block.value || "").trim();
        if (!name) throw new Error(where + " : nom de scène manquant.");
        return [{ type: "scene-switch", name }];
      }
      case "scene-set-background": {
        const background = String(block.background || block.value || "").trim();
        if (!background) throw new Error(where + " : arrière-plan manquant.");
        return [{ type: "scene-set-background", background }];
      }
      case "if-sprite-touching": {
        const name = String(block.name || "").trim();
        const other = String(block.other || "").trim();
        if (!name || !other || name === other) throw new Error(where + " : choisis deux objets différents pour tester le contact.");
        return [{ type: "if-sprite-touching", name, other, then: convert(block.then || [], where + " / SI CONTACT"), else: convert(block.else || [], where + " / SINON") }];
      }
      case "if-sprite-grounded": {
        const name = String(block.name || "").trim();
        if (!name) throw new Error(where + " : nom d’objet manquant.");
        return [{ type: "if-sprite-grounded", name, then: convert(block.then || [], where + " / AU SOL"), else: convert(block.else || [], where + " / EN L’AIR") }];
      }
      case "platform-create": {
        const name = String(block.name || "").trim();
        const x = Number(block.x ?? 0), y = Number(block.y ?? 300);
        const width = Number(block.width ?? 180), height = Number(block.height ?? 16);
        if (!name || ![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0 || width > 10000 || height > 10000) throw new Error(where + " : paramètres de plateforme invalides.");
        return [{ type: "platform-create", name, x, y, width, height }];
      }
      case "set-sprite-horizontal-speed": {
        const name = String(block.name || "").trim(), speed = Number(block.speed);
        if (!name || !Number.isFinite(speed) || Math.abs(speed) > 10000) throw new Error(where + " : vitesse horizontale invalide.");
        return [{ type: "set-sprite-horizontal-speed", name, speed }];
      }
      case "keep-sprite-in-bounds": {
        const name = String(block.name || "").trim();
        if (!name) throw new Error(where + " : nom d’objet manquant.");
        const minX = Number(block.minX ?? 0), maxX = Number(block.maxX ?? 600);
        const minY = Number(block.minY ?? 0), maxY = Number(block.maxY ?? 400);
        if (![minX, maxX, minY, maxY].every(Number.isFinite) || minX > maxX || minY > maxY) throw new Error(where + " : limites du terrain invalides.");
        return [{ type: "keep-sprite-in-bounds", name, minX, maxX, minY, maxY }];
      }
      case "enable-sprite-physics": {
        const name = String(block.name || "").trim();
        const vx = Number(block.vx ?? 0), vy = Number(block.vy ?? 0);
        const gravity = Number(block.gravity ?? 900), bounce = Number(block.bounce ?? 0.5);
        if (!name || ![vx, vy, gravity, bounce].every(Number.isFinite) || Math.abs(vx) > 10000 || Math.abs(vy) > 10000 || gravity < 0 || gravity > 5000 || bounce < 0 || bounce > 1) throw new Error(where + " : paramètres physiques invalides.");
        return [{ type: "enable-sprite-physics", name, vx, vy, gravity, bounce }];
      }
      case "physics-step": {
        const name = String(block.name || "").trim();
        const deltaMs = Number(block.deltaMs ?? 16.67);
        const minX = Number(block.minX ?? 0), maxX = Number(block.maxX ?? 600);
        const minY = Number(block.minY ?? 0), maxY = Number(block.maxY ?? 400);
        if (!name || !Number.isFinite(deltaMs) || deltaMs < 1 || deltaMs > 100 || ![minX, maxX, minY, maxY].every(Number.isFinite) || minX > maxX || minY > maxY) throw new Error(where + " : pas de temps ou limites physiques invalides.");
        return [{ type: "physics-step", name, deltaMs, minX, maxX, minY, maxY }];
      }
      case "jump-sprite": {
        const name = String(block.name || "").trim(), force = Number(block.force ?? 420);
        if (!name || !Number.isFinite(force) || force <= 0 || force > 3000) throw new Error(where + " : force de saut invalide.");
        return [{ type: "jump-sprite", name, force }];
      }
      case "sprite-create": {
        const name = String(block.name || block.value || "sprite").trim();
        const x = Number(block.x ?? 80), y = Number(block.y ?? 80), radius = Number(block.radius ?? 20);
        if (!name || name.length > 80 || ![x, y, radius].every(Number.isFinite) || radius < 1 || radius > 500) throw new Error(where + " : nom, position ou rayon d’objet invalide.");
        const costumes = Array.isArray(block.costumes) ? block.costumes.map(String) : [];
        const result = { type: "sprite-create", name, x, y, appearance: String(block.appearance || "⭐"), costumes, radius };
        if (Array.isArray(block.costumeDurations)) {
          if (block.costumeDurations.length !== costumes.length || block.costumeDurations.some((value) => !Number.isFinite(Number(value)) || Number(value) < 40 || Number(value) > 5000)) throw new Error(where + " : chaque durée de costume doit être comprise entre 40 et 5 000 ms.");
          result.costumeDurations = block.costumeDurations.map(Number);
        }
        if (Array.isArray(block.costumeTimelineStarts)) {
          if (block.costumeTimelineStarts.length !== costumes.length || block.costumeTimelineStarts.some((value) => !Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 600000)) throw new Error(where + " : chaque placement de costume doit être compris entre 0 et 600 000 ms.");
          result.costumeTimelineStarts = block.costumeTimelineStarts.map(Number);
        }
        return [result];
      }
      case "sprite-delete": {
        const name = String(block.name || "").trim();
        if (!name) throw new Error(where + " : nom d’objet manquant.");
        return [{ type: "sprite-delete", name }];
      }
      case "sprite-clone": {
        const name = String(block.name || "").trim();
        const cloneName = String(block.cloneName || (name + "-copie")).trim();
        const offsetX = Number(block.offsetX ?? 24), offsetY = Number(block.offsetY ?? 24);
        if (!name || !cloneName || cloneName.length > 80 || ![offsetX, offsetY].every(Number.isFinite)) throw new Error(where + " : paramètres de clonage invalides.");
        return [{ type: "sprite-clone", name, cloneName, offsetX, offsetY }];
      }
      case "set-sprite-scene": {
        const name = String(block.name || "sprite").trim();
        const sceneId = String(block.sceneId || "").trim();
        if (!name || !sceneId || sceneId.length > 120) throw new Error(where + " : indique un objet et l’identifiant de la scène de destination.");
        return [{ type: "set-sprite-scene", name, sceneId }];
      }
      case "set-sprite-image": {
        const name = String(block.name || "sprite").trim();
        const src = String(block.src || block.value || "").trim();
        const remote = src.startsWith("http://") || src.startsWith("https://");
        const dataImage = ["data:image/png;base64,", "data:image/jpeg;base64,", "data:image/gif;base64,", "data:image/webp;base64,"].some((prefix) => src.startsWith(prefix));
        const imagePath = src.split("?")[0].split("#")[0].toLowerCase();
        const relative = !src.includes("..") && !src.startsWith("/") && !src.includes(":") && [".png", ".jpg", ".jpeg", ".gif", ".webp"].some((extension) => imagePath.endsWith(extension));
        if (!name || !src || (!remote && !dataImage && !relative)) throw new Error(where + " : image invalide. Utilise une URL HTTP(S), un fichier image importé ou un chemin PNG/JPG/GIF/WebP relatif.");
        return [{ type: "set-sprite-image", name, src }];
      }
      case "set-sprite-size": {
        const name = String(block.name || "sprite").trim();
        const width = Number(block.width), height = Number(block.height);
        if (!name || ![width, height].every(Number.isFinite) || width < 1 || height < 1 || width > 2000 || height > 2000) throw new Error(where + " : dimensions d’image invalides (1 à 2000 pixels).");
        return [{ type: "set-sprite-size", name, width, height }];
      }
      case "show-sprite":
      case "hide-sprite": {
        const name = String(block.name || "sprite").trim();
        if (!name) throw new Error(where + " : nom d’objet manquant.");
        return [{ type: block.type, name }];
      }
      case "move-sprite": {
        const distance = Number(block.distance);
        if (!Number.isFinite(distance)) throw new Error(where + " : distance invalide.");
        return [{ type: "move-sprite", name: String(block.name || "sprite").trim(), distance }];
      }
      case "set-sprite-position": {
        const x = Number(block.x), y = Number(block.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(where + " : coordonnées invalides.");
        return [{ type: "set-sprite-position", name: String(block.name || "sprite").trim(), x, y }];
      }
      case "turn-sprite":
      case "set-sprite-direction": {
        const degrees = Number(block.degrees);
        if (!Number.isFinite(degrees)) throw new Error(where + " : angle invalide.");
        return [{ type: block.type, name: String(block.name || "sprite").trim(), degrees }];
      }
      case "set-sprite-costume": {
        const index = Number(block.index);
        if (!Number.isInteger(index) || index < 0) throw new Error(where + " : index de costume invalide.");
        return [{ type: "set-sprite-costume", name: String(block.name || "sprite").trim(), index }];
      }
      case "next-sprite-costume":
        return [{ type: "next-sprite-costume", name: String(block.name || "sprite").trim() }];
      case "animate-sprite": {
        const duration = Number(block.duration), loops = Number(block.loops);
        if (!Number.isFinite(duration) || duration < 40 || duration > 5000) throw new Error(where + " : durée d’image invalide (40 à 5000 ms).");
        if (!Number.isInteger(loops) || loops < 1 || loops > 100) throw new Error(where + " : nombre de cycles invalide (1 à 100).");
        return [{ type: "animate-sprite", name: String(block.name || "sprite").trim(), duration, loops }];
      }
      case "tween-sprite": {
        const name = String(block.name || "sprite").trim();
        const convertFrame = (frame, index) => {
          const duration = Number(frame.duration ?? block.duration);
          const easing = String(frame.easing || block.easing || "linear");
          const result = { type: "tween-sprite", name, duration, easing };
          if (frame.timelineStartMs !== undefined) {
            const timelineStartMs = Number(frame.timelineStartMs);
            if (!Number.isFinite(timelineStartMs) || timelineStartMs < 0 || timelineStartMs > 600000) throw new Error(where + " : placement d’image clé invalide.");
            result.timelineStartMs = timelineStartMs;
          }
          let targets = 0;
          for (const field of ["x", "y", "width", "height", "degrees"]) {
            if (frame[field] === undefined || frame[field] === null || frame[field] === "") continue;
            const value = Number(frame[field]);
            const max = field === "width" || field === "height" ? 2000 : 100000;
            const min = field === "width" || field === "height" ? 1 : -100000;
            if (!Number.isFinite(value) || value < min || value > max) throw new Error(where + " : valeur cible invalide pour " + field + " dans l’image clé " + (index + 1) + ".");
            result[field] = value; targets += 1;
          }
          if (!name || !Number.isFinite(duration) || duration < 40 || duration > 10000 || targets === 0 || !["linear", "ease-in", "ease-out", "ease-in-out"].includes(easing)) throw new Error(where + " : paramètres d’image clé invalides (durée 40 à 10 000 ms, au moins une cible et accélération reconnue).");
          return result;
        };
        if (Array.isArray(block.keyframes)) {
          if (block.keyframes.length < 1 || block.keyframes.length > 30) throw new Error(where + " : une séquence doit contenir de 1 à 30 images clés.");
          return block.keyframes.map(convertFrame);
        }
        return [convertFrame(block, 0)];
      }
      case "audio-play":
      case "music-play": {
        const src = String(block.src || block.value || "").trim();
        const isRemote = /^https?:\/\//i.test(src);
        const isRelativeAudio = /^(?!.*\.\.)(?:\.\/)?[\w.-]+(?:\/[\w.-]+)*\.(?:mp3|wav|ogg|m4a|aac|webm)(?:[?#][^\s]*)?$/i.test(src);
        if (!src || (!isRemote && !isRelativeAudio)) throw new Error(where + " : indique une URL HTTP(S) ou un chemin audio relatif valide (MP3, WAV, OGG, M4A, AAC ou WebM).");
        const volume = Number(block.volume ?? 1);
        if (!Number.isFinite(volume) || volume < 0 || volume > 1) throw new Error(where + " : le volume doit être compris entre 0 et 1.");
        const name = block.type === "music-play" ? "music" : String(block.name || "son").trim();
        if (!name || name.length > 80) throw new Error(where + " : nom audio invalide.");
        const timelineStartMs = block.timelineStartMs === undefined ? undefined : Number(block.timelineStartMs);
        const timelineDurationMs = block.timelineDurationMs === undefined ? undefined : Number(block.timelineDurationMs);
        if (timelineStartMs !== undefined && (!Number.isFinite(timelineStartMs) || timelineStartMs < 0 || timelineStartMs > 600000)) throw new Error(where + " : début de piste audio invalide.");
        if (timelineDurationMs !== undefined && (!Number.isFinite(timelineDurationMs) || timelineDurationMs < 100 || timelineDurationMs > 10000)) throw new Error(where + " : durée de piste audio invalide.");
        return [{
          type: block.type, name, src, volume, loop: block.type === "music-play" || Boolean(block.loop),
          ...(timelineStartMs !== undefined ? { timelineStartMs } : {}),
          ...(timelineDurationMs !== undefined ? { timelineDurationMs } : {}),
        }];
      }
      case "video-play": {
        const src = String(block.src || block.value || "").trim();
        const remote = src.startsWith("http://") || src.startsWith("https://");
        const dataVideo = ["data:video/mp4;base64,", "data:video/webm;base64,", "data:video/ogg;base64,", "data:video/x-m4v;base64,"].some((prefix) => src.startsWith(prefix));
        const videoPath = src.split("?")[0].split("#")[0].toLowerCase();
        const relative = !src.includes("..") && !src.startsWith("/") && !src.includes(":") && [".mp4", ".webm", ".ogv", ".m4v"].some((extension) => videoPath.endsWith(extension));
        const volume = Number(block.volume ?? 1);
        const name = String(block.name || "video").trim();
        if (!src || (!remote && !dataVideo && !relative)) throw new Error(where + " : indique une URL HTTP(S) ou un chemin vidéo relatif valide (MP4, WebM, OGV ou M4V).");
        if (!name || name.length > 80) throw new Error(where + " : nom vidéo invalide.");
        if (!Number.isFinite(volume) || volume < 0 || volume > 1) throw new Error(where + " : le volume vidéo doit être compris entre 0 et 1.");
        const timelineStartMs = block.timelineStartMs === undefined ? undefined : Number(block.timelineStartMs);
        const timelineDurationMs = block.timelineDurationMs === undefined ? undefined : Number(block.timelineDurationMs);
        if (timelineStartMs !== undefined && (!Number.isFinite(timelineStartMs) || timelineStartMs < 0 || timelineStartMs > 600000)) throw new Error(where + " : début de piste vidéo invalide.");
        if (timelineDurationMs !== undefined && (!Number.isFinite(timelineDurationMs) || timelineDurationMs < 100 || timelineDurationMs > 600000)) throw new Error(where + " : durée de piste vidéo invalide.");
        return [{
          type: "video-play", name, src, volume, loop: Boolean(block.loop), controls: block.controls !== false,
          ...(timelineStartMs !== undefined ? { timelineStartMs } : {}),
          ...(timelineDurationMs !== undefined ? { timelineDurationMs } : {}),
        }];
      }
      case "video-pause":
      case "video-resume":
      case "video-stop": {
        const name = String(block.name || "video").trim();
        if (!name || name.length > 80) throw new Error(where + " : nom vidéo invalide.");
        return [{ type: block.type, name }];
      }
      case "video-volume": {
        const name = String(block.name || "video").trim();
        const volume = Number(block.volume);
        if (!Number.isFinite(volume) || volume < 0 || volume > 1) throw new Error(where + " : le volume vidéo doit être compris entre 0 et 1.");
        return [{ type: "video-volume", name, volume }];
      }
      case "audio-stop": {
        const name = String(block.name || "").trim();
        return [{ type: "audio-stop", name }];
      }
      case "audio-volume": {
        const channel = block.channel === "music" ? "music" : "sound";
        const name = String(block.name || "son").trim();
        const volume = Number(block.volume);
        if (!Number.isFinite(volume) || volume < 0 || volume > 1) throw new Error(where + " : le volume doit être compris entre 0 et 1.");
        return [{ type: "audio-volume", channel, name, volume }];
      }
      case "music-stop":
        return [{ type: "music-stop" }];
      case "media-input": {
        const name = String(block.value || "").trim();
        const mediaKind = block.mediaKind || "all";
        if (!/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(name)) throw new Error(where + " : nom de variable média invalide.");
        if (!["image", "audio", "video", "all"].includes(mediaKind)) throw new Error(where + " : type de média invalide.");
        return [{ type: "media-input", name, mediaKind }];
      }
      case "ai-generate":
      case "ai-summarize": {
        const endpoint = String(block.endpoint || "").trim();
        const responseVariable = String(block.responseVariable || "aiResponse").trim();
        const statusVariable = String(block.statusVariable || "aiStatus").trim();
        const errorVariable = String(block.errorVariable || "aiError").trim();
        const model = String(block.model || "default").trim();
        const systemPrompt = String(block.systemPrompt || (block.type === "ai-summarize" ? "Résume fidèlement le texte fourni en conservant les informations essentielles. Réponds dans la même langue." : ""));
        const temperature = Number(block.temperature ?? 0.7);
        let parsed;
        try { parsed = new URL(endpoint); } catch { throw new Error(where + " : adresse du service IA invalide."); }
        if (!["http:", "https:"].includes(parsed.protocol)) throw new Error(where + " : adresse du service IA invalide.");
        if ( ![responseVariable, statusVariable, errorVariable].every((name) => /^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(name)) || !model || model.length > 80 || systemPrompt.length > 4000 || !Number.isFinite(temperature) || temperature < 0 || temperature > 1 || String(block.prompt || "").length > 12000) {
          throw new Error(where + " : paramètres du bloc IA invalides.");
        }
        return [{ type: "ai-generate", endpoint: parsed.href, prompt: parseTextValue(block.prompt || ""), systemPrompt, model, temperature, responseVariable, statusVariable, errorVariable }];
      }
      case "text-input":
        return [{ type: "input", name: String(block.value || "").trim(), prompt: String(block.prompt || ""), inputKind: ["number", "password"].includes(block.inputKind) ? block.inputKind : "text" }];
      case "validate-email": {
        const name = String(block.value || "").trim();
        const address = String(block.address || "").trim();
        if (!/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(name) || !address) throw new Error(where + " : adresse e-mail et variable résultat obligatoires.");
        return [{ type: "validate-email", name, address: parseTextValue(address) }];
      }
      case "generate-phone-number": {
        const name = String(block.value || "").trim();
        if (!/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(name)) throw new Error(where + " : nom de variable de numéro invalide.");
        return [{ type: "generate-phone-number", name }];
      }
      case "generate-email-address": {
        const name = String(block.value || "").trim();
        const prefix = String(block.prefix || "utilisateur").toLowerCase().replace(/[^a-z0-9-]/g, "").replace(/^-+|-+$/g, "").slice(0, 24) || "utilisateur";
        if (!/^[\\p{L}_$][\\p{L}\\p{N}_$-]{0,79}$/u.test(name)) throw new Error(where + " : nom de variable d’adresse e-mail invalide.");
        return [{ type: "generate-email-address", name, prefix }];
      }
      case "text-concat":
        return [{ type: "text-concat", name: String(block.value || "").trim(), first: parseTextValue(block.first), second: parseTextValue(block.second) }];
      case "text-length":
        return [{ type: "text-length", name: String(block.value || "").trim(), source: parseTextValue(block.source) }];
      case "text-replace":
        return [{ type: "text-replace", name: String(block.value || "").trim(), source: parseTextValue(block.source), search: String(block.search ?? ""), replacement: String(block.replacement ?? "") }];
      case "text-split":
        return [{ type: "text-split", name: String(block.value || "").trim(), source: parseTextValue(block.source), separator: String(block.separator ?? ",") }];
      case "scroll-page": {
        const destination = block.destination || "top";
        const y = Number(block.y ?? 0);
        const behavior = block.behavior || "smooth";
        if (!["top", "bottom", "position"].includes(destination) || !["smooth", "instant"].includes(behavior) || (destination === "position" && (!Number.isFinite(y) || y < 0 || y > 10000000))) throw new Error(where + " : paramètres de défilement invalides.");
        return [{ type: "scroll-page", destination, y, behavior }];
      }
      case "scroll-to-element": {
        const elementId = String(block.elementId || "");
        const behavior = block.behavior || "smooth";
        const align = block.align || "start";
        if (!/^[A-Za-z][A-Za-z0-9_:.-]{0,79}$/.test(elementId) || !["smooth", "instant"].includes(behavior) || !["start", "center", "end", "nearest"].includes(align)) throw new Error(where + " : identifiant ou alignement de défilement invalide.");
        return [{ type: "scroll-to-element", elementId, behavior, align }];
      }
      case "open-url":
      case "navigate-url": {
        let parsed;
        try { parsed = new URL(String(block.url || "")); } catch { throw new Error(where + " : URL invalide."); }
        if (!["http:", "https:"].includes(parsed.protocol)) throw new Error(where + " : seules les URL HTTP(S) sont autorisées.");
        return [{ type: block.type, url: parsed.href, target: block.target === "same" ? "same" : "blank" }];
      }
      case "get-current-url": {
        const targetVariable = String(block.targetVariable || "").trim();
        if (!/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(targetVariable)) throw new Error(where + " : nom de variable invalide.");
        return [{ type: "get-current-url", targetVariable }];
      }
      case "get-url-parameter": {
        const targetVariable = String(block.targetVariable || "").trim();
        const parameter = String(block.parameter || "").trim();
        if (!/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(targetVariable) || !parameter) throw new Error(where + " : paramètre URL invalide.");
        return [{ type: "get-url-parameter", targetVariable, parameter }];
      }
      case "auth-require-user": {
        const userVariable = String(block.userVariable || "authUser").trim();
        if (!/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(userVariable)) throw new Error(where + " : nom de variable utilisateur invalide.");
        return [{ type: block.type, userVariable, then: convert(block.then || [], where + " / CONNECTÉ"), else: convert(block.else || [], where + " / NON CONNECTÉ") }];
      }
      case "auth-sign-up":
      case "auth-sign-in": {
        const email = String(block.email || "").trim();
        const password = String(block.password || "");
        const userVariable = String(block.userVariable || "authUser").trim();
        const statusVariable = String(block.statusVariable || "authStatus").trim();
        if (!email || !password.startsWith("$") || !/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(userVariable) || !/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(statusVariable)) throw new Error(where + " : renseigne l’e-mail, le mot de passe et des noms de variables valides.");
        return [{ type: block.type, email: parseTextValue(email), password: parseTextValue(password), userVariable, statusVariable }];
      }
      case "auth-sign-out": {
        const statusVariable = String(block.statusVariable || "authStatus").trim();
        if (!/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(statusVariable)) throw new Error(where + " : nom de variable de statut invalide.");
        return [{ type: block.type, statusVariable }];
      }
      case "auth-get-profile": {
        const userVariable = String(block.userVariable || "authUser").trim();
        const statusVariable = String(block.statusVariable || "authStatus").trim();
        if (!/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(userVariable) || !/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(statusVariable)) throw new Error(where + " : noms de variables de profil invalides.");
        return [{ type: block.type, userVariable, statusVariable }];
      }
      case "auth-update-profile": {
        const displayName = String(block.displayName || "");
        const avatarUrl = String(block.avatarUrl || "");
        const statusVariable = String(block.statusVariable || "authStatus").trim();
        if (displayName.length > 80 || avatarUrl.length > 2048 || (avatarUrl && !avatarUrl.startsWith("$") && !/^https:\/\//i.test(avatarUrl)) || !/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(statusVariable)) throw new Error(where + " : nom, URL d’avatar ou variable de statut invalide.");
        return [{ type: block.type, displayName: parseTextValue(displayName), avatarUrl: parseTextValue(avatarUrl), statusVariable }];
      }
      case "auth-update-email": {
        const email = String(block.email || "").trim();
        const statusVariable = String(block.statusVariable || "authStatus").trim();
        if (!(email.startsWith("$") ? /^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(email.slice(1)) : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || email.length > 320 || !/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(statusVariable)) throw new Error(where + " : adresse e-mail ou variable de statut invalide.");
        return [{ type: block.type, email: parseTextValue(email), statusVariable }];
      }
      case "auth-reset-password":
      case "auth-resend-verification": {
        const email = String(block.email || "").trim();
        const statusVariable = String(block.statusVariable || "authStatus").trim();
        if (!email || !/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(statusVariable)) throw new Error(where + " : renseigne l’e-mail et une variable de statut valide.");
        return [{ type: block.type, email: parseTextValue(email), statusVariable }];
      }
      case "api-request": {
        const url = String(block.url || "").trim();
        let parsedUrl;
        try { parsedUrl = new URL(url); } catch { throw new Error(where + " : URL API invalide."); }
        const method = String(block.method || "GET").toUpperCase();
        if (!["http:", "https:"].includes(parsedUrl.protocol) || !["GET", "POST", "PUT", "PATCH", "DELETE"].includes(method)) throw new Error(where + " : utilise une URL HTTP(S) et une méthode GET, POST, PUT, PATCH ou DELETE.");
        let headers;
        try { headers = JSON.parse(String(block.headers || "{}")); } catch { throw new Error(where + " : en-têtes au format JSON invalide."); }
        if (!headers || typeof headers !== "object" || Array.isArray(headers) || Object.keys(headers).length > 30
          || !Object.entries(headers).every(([key, value]) => /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(key) && typeof value === "string" && value.length <= 2000 && !/(authorization|cookie|api[-_]?key|token|secret)/i.test(key))) {
          throw new Error(where + " : en-têtes invalides. Les champs d’authentification et secrets ne sont pas acceptés dans le navigateur.");
        }
        const body = String(block.body || "");
        if (body.length > 50000 || (["GET", "DELETE"].includes(method) && body)) throw new Error(where + " : corps de requête invalide (50 Ko maximum, sans GET/DELETE).");
        const responseVariable = String(block.responseVariable || "").trim();
        const statusVariable = String(block.statusVariable || "apiStatus").trim();
        const errorVariable = String(block.errorVariable || "apiError").trim();
        if (![responseVariable, statusVariable, errorVariable].every((name) => name && name.length <= 80)) throw new Error(where + " : noms de variables de réponse invalides.");
        return [{ type: "api-request", url, method, headers, body, responseVariable, statusVariable, errorVariable }];
      }
      case "api-json-value": {
        const sourceVariable = String(block.sourceVariable || "").trim();
        const targetVariable = String(block.targetVariable || "").trim();
        const path = String(block.path || "").trim();
        if (![sourceVariable, targetVariable].every((name) => /^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(name))) throw new Error(where + " : variables JSON invalides.");
        try { parseJsonPath(path); } catch { throw new Error(where + " : chemin JSON invalide ou interdit."); }
        return [{ type: "api-json-value", sourceVariable, targetVariable, path }];
      }
      case "api-json-keys":
      case "api-json-to-list": {
        const sourceVariable = String(block.sourceVariable || "").trim();
        const targetList = String(block.targetList || "").trim();
        const path = String(block.path || "").trim();
        if (![sourceVariable, targetList].every((name) => /^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(name))) throw new Error(where + " : variables ou liste JSON invalides.");
        try { parseJsonPath(path); } catch { throw new Error(where + " : chemin JSON invalide ou interdit."); }
        return [{ type: block.type, sourceVariable, targetList, path }];
      }
      case "api-json-stringify": {
        const sourceVariable = String(block.sourceVariable || "").trim();
        const targetVariable = String(block.targetVariable || "").trim();
        const path = String(block.path || "").trim();
        if (![sourceVariable, targetVariable].every((name) => /^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(name))) throw new Error(where + " : variables JSON invalides.");
        try { parseJsonPath(path); } catch { throw new Error(where + " : chemin JSON invalide ou interdit."); }
        return [{ type: "api-json-stringify", sourceVariable, targetVariable, path }];
      }
      case "api-json-display": {
        const sourceVariable = String(block.sourceVariable || "").trim();
        const path = String(block.path || "").trim();
        if (!/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(sourceVariable)) throw new Error(where + " : variable JSON invalide.");
        try { parseJsonPath(path); } catch { throw new Error(where + " : chemin JSON invalide ou interdit."); }
        return [{ type: "api-json-display", sourceVariable, path }];
      }
      case "data-table":
      case "data-cards":
        try { validateDataViewBlock(block); } catch (error) { throw new Error(where + " : " + error.message); }
        return [];
      case "wait": {
        const milliseconds = block.milliseconds !== undefined ? Number(block.milliseconds) : Number(block.value) * 1000;
        if (!Number.isFinite(milliseconds) || milliseconds < 0) throw new Error(where + " : durée d'attente invalide.");
        return [{ type: "wait", milliseconds }];
      }
      case "text":
      case "heading":
        return [{ type: "log", value: String(block.value ?? "") }];
      default:
        return [];
      }
    })();
    return converted.map((item) => block.sceneId && block.type !== "set-sprite-scene" ? { ...item, sceneId: block.sceneId } : item);
  });
  return { blocks: convert(blocks), warnings };
}

export async function runEditorProject(blocks, options = {}) {
  const converted = convertEditorBlocks(blocks);
  const result = await runBlocks(converted.blocks, options);
  return { ...result, warnings: converted.warnings };
}


/** Return validated event scripts declared at the project root. */
export function getEditorEventHandlers(blocks = []) {
  if (!Array.isArray(blocks)) throw new Error("Les blocs du projet doivent être une liste.");
  return blocks.filter((block) => block && ["event-key-down", "event-key-up", "event-click", "event-double-click", "event-pointer-down", "event-pointer-up", "event-scene-enter", "event-sprite-enter"].includes(block.type))
    .map((block) => {
      const converted = convertEditorBlocks(block.body || []);
      return {
        type: block.type,
        key: String(block.key || "").trim(),
        sceneId: block.type === "event-scene-enter" ? String(block.sceneId || "") : "",
        spriteName: block.type === "event-sprite-enter" ? String(block.spriteName || "").trim() : "",
        blocks: converted.blocks,
        warnings: converted.warnings,
      };
    });
}
