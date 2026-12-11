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

const supported = new Set(["condition", "repeat", "variable", "change-variable", "list-create", "list-add", "list-remove", "text-input", "text-concat", "text-length", "text-replace", "text-split", "wait", "text", "heading", "event-key-down", "event-key-up", "event-click", "event-double-click", "event-pointer-down", "event-pointer-up", "sprite-create", "move-sprite", "set-sprite-position", "turn-sprite", "set-sprite-direction", "set-sprite-costume", "next-sprite-costume", "animate-sprite", "scene-create", "scene-switch", "scene-set-background", "if-sprite-touching", "keep-sprite-in-bounds"]);

export function convertEditorBlocks(blocks = []) {
  if (!Array.isArray(blocks)) throw new Error("Les blocs du projet doivent être une liste.");
  const warnings = [];
  const convert = (items, location = "racine") => items.flatMap((block, index) => {
    const where = location + " / bloc " + (index + 1);
    if (!block || typeof block !== "object") throw new Error(where + " est invalide.");
    if (block.type.startsWith("event-")) return [];
    if (!supported.has(block.type)) {
      warnings.push(where + " (" + (block.label || block.type || "inconnu") + ") n'est pas encore exécutable.");
      return [];
    }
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
      case "keep-sprite-in-bounds": {
        const name = String(block.name || "").trim();
        if (!name) throw new Error(where + " : nom d’objet manquant.");
        const minX = Number(block.minX ?? 0), maxX = Number(block.maxX ?? 600);
        const minY = Number(block.minY ?? 0), maxY = Number(block.maxY ?? 400);
        if (![minX, maxX, minY, maxY].every(Number.isFinite) || minX > maxX || minY > maxY) throw new Error(where + " : limites du terrain invalides.");
        return [{ type: "keep-sprite-in-bounds", name, minX, maxX, minY, maxY }];
      }
      case "sprite-create": {
        const name = String(block.name || block.value || "sprite").trim();
        if (!name) throw new Error(where + " : nom d’objet manquant.");
        return [{ type: "sprite-create", name, x: parseInitialValue(block.x ?? "80"), y: parseInitialValue(block.y ?? "80"), appearance: String(block.appearance || "⭐"), costumes: Array.isArray(block.costumes) ? block.costumes.map(String) : [], radius: Number(block.radius) || 20 }];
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
      case "text-input":
        return [{ type: "input", name: String(block.value || "").trim(), prompt: String(block.prompt || ""), inputKind: block.inputKind === "number" ? "number" : "text" }];
      case "text-concat":
        return [{ type: "text-concat", name: String(block.value || "").trim(), first: parseTextValue(block.first), second: parseTextValue(block.second) }];
      case "text-length":
        return [{ type: "text-length", name: String(block.value || "").trim(), source: parseTextValue(block.source) }];
      case "text-replace":
        return [{ type: "text-replace", name: String(block.value || "").trim(), source: parseTextValue(block.source), search: String(block.search ?? ""), replacement: String(block.replacement ?? "") }];
      case "text-split":
        return [{ type: "text-split", name: String(block.value || "").trim(), source: parseTextValue(block.source), separator: String(block.separator ?? ",") }];
      case "wait": {
        const seconds = Number(block.value);
        if (!Number.isFinite(seconds) || seconds < 0) throw new Error(where + " : durée d'attente invalide.");
        return [{ type: "wait", milliseconds: seconds * 1000 }];
      }
      case "text":
      case "heading":
        return [{ type: "log", value: String(block.value ?? "") }];
      default:
        return [];
    }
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
  return blocks.filter((block) => block && ["event-key-down", "event-key-up", "event-click", "event-double-click", "event-pointer-down", "event-pointer-up"].includes(block.type))
    .map((block) => ({
      type: block.type,
      key: String(block.key || "").trim(),
      blocks: convertEditorBlocks(block.body || []).blocks,
      warnings: convertEditorBlocks(block.body || []).warnings,
    }));
}
