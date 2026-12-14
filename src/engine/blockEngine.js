import { parseJsonPath } from "./jsonData.js";
import { validateDataViewBlock, getDataViewRuntimeSource } from "./dataViews.js";
import { validateFormBlock, renderFormHtml } from "./formBuilder.js";

/**
 * Motamii block engine — web project generator.
 * The generator stays independent from React so other editors can reuse it.
 */
const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);
const quoteJs = (value) => JSON.stringify(value ?? "");
const supportedTypes = new Set([
  "heading", "text", "button", "image", "section",
  "variable", "local-save", "local-read", "game-score", "text-input", "generate-phone-number", "generate-email-address", "media-input", "list-create", "list-add", "list-remove", "api-json-to-list", "api-json-keys", "api-json-stringify", "api-json-display", "data-table", "data-cards", "form-view",
  "condition", "repeat", "wait", "auth-sign-up", "auth-sign-in", "auth-sign-out", "auth-get-profile", "auth-require-user", "auth-update-profile", "auth-update-email", "auth-reset-password", "auth-resend-verification",
  "video-play", "video-pause", "video-resume", "video-stop", "video-volume",
  "api-request", "api-json-value", "scroll-page", "scroll-to-element", "open-url", "navigate-url", "get-current-url", "get-url-parameter", "create-link",
]);

function isSafeMediaSource(source, kind) {
  const value = String(source || "").trim();
  if (value.startsWith("http://") || value.startsWith("https://")) return true;
  const dataPrefixes = kind === "image"
    ? ["data:image/png;base64,", "data:image/jpeg;base64,", "data:image/gif;base64,", "data:image/webp;base64,"]
    : ["data:video/mp4;base64,", "data:video/webm;base64,", "data:video/ogg;base64,", "data:video/x-m4v;base64,"];
  if (dataPrefixes.some((prefix) => value.startsWith(prefix))) return true;
  if (value.includes("..") || value.startsWith("/") || value.includes(":")) return false;
  const path = value.split("?")[0].split("#")[0].toLowerCase();
  const extensions = kind === "image" ? [".png", ".jpg", ".jpeg", ".gif", ".webp"] : [".mp4", ".webm", ".ogv", ".m4v"];
  return extensions.some((extension) => path.endsWith(extension));
}


function parseApiHeaders(source) {
  let headers;
  try { headers = JSON.parse(String(source || "{}")); } catch { return null; }
  if (!headers || typeof headers !== "object" || Array.isArray(headers)) return null;
  const entries = Object.entries(headers);
  if (entries.length > 30) return null;
  for (const [name, value] of entries) {
    if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name) || typeof value !== "string" || value.length > 2000) return null;
    if (/(authorization|cookie|api[-_]?key|token|secret)/i.test(name)) return null;
  }
  return headers;
}
function isSafeApiUrl(source) {
  try { const url = new URL(String(source || "")); return ["http:", "https:"].includes(url.protocol); }
  catch { return false; }
}
function parseCondition(source) {
  const match = String(source || "").trim().match(/^([a-zA-Z_$][\w$-]*)\s*(==|!=|>=|<=|>|<)\s*(.+)$/);
  if (!match) return null;
  const parseOperand = (raw) => {
    const value = raw.trim();
    if (/^-?(?:\d+\.?\d*|\.\d+)$/.test(value)) return value;
    if (value === "true" || value === "false" || value === "null") return value;
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      return quoteJs(value.slice(1, -1));
    }
    if (/^[a-zA-Z_$][\w$-]*$/.test(value)) return "motamiiVars[" + quoteJs(value) + "]";
    return null;
  };
  const right = parseOperand(match[3]);
  if (right === null) return null;
  const operator = match[2] === "==" ? "===" : match[2] === "!=" ? "!==" : match[2];
  return "motamiiVars[" + quoteJs(match[1]) + "] " + operator + " " + right;
}

function walkBlocks(blocks, visit, path = "Bloc") {
  blocks.forEach((block, index) => {
    const position = path + " " + (index + 1);
    visit(block, position);
    if (block && block.type === "condition") {
      walkBlocks(Array.isArray(block.then) ? block.then : [], visit, position + " / ALORS");
      walkBlocks(Array.isArray(block.else) ? block.else : [], visit, position + " / SINON");
    } else if (block && block.type === "repeat") {
      walkBlocks(Array.isArray(block.body) ? block.body : [], visit, position + " / FAIRE");
    } else if (block && block.type === "auth-require-user") {
      walkBlocks(Array.isArray(block.then) ? block.then : [], visit, position + " / CONNECTÉ");
      walkBlocks(Array.isArray(block.else) ? block.else : [], visit, position + " / NON CONNECTÉ");
    }
  });
}

export function validateBlocks(blocks = []) {
  const errors = [];
  const warnings = [];
  const declaredVariables = new Set();
  if (!Array.isArray(blocks)) {
    return { valid: false, errors: ["La liste des blocs doit être un tableau."], warnings };
  }
  walkBlocks(blocks, (block, position) => {
    if (!block || typeof block !== "object" || Array.isArray(block)) {
      errors.push(position + " : bloc invalide.");
      return;
    }
    if (!block.type) errors.push(position + " : type manquant.");
    if (["data-table", "data-cards"].includes(block.type)) {
      try { validateDataViewBlock(block); } catch (error) { errors.push(position + " : " + error.message); }
    }
    if (block.type === "form-view") {
      try { validateFormBlock(block); } catch (error) { errors.push(position + " : " + error.message); }
    }
    if (["api-json-value", "api-json-keys", "api-json-to-list", "api-json-stringify", "api-json-display"].includes(block.type)) {
      const names = [block.sourceVariable];
      if (["api-json-value", "api-json-stringify"].includes(block.type)) names.push(block.targetVariable);
      if (["api-json-keys", "api-json-to-list"].includes(block.type)) names.push(block.targetList);
      if (!names.every((name) => /^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(String(name || "")))) errors.push(position + " : variables ou liste JSON invalides.");
      try { parseJsonPath(block.path || ""); } catch { errors.push(position + " : chemin JSON invalide ou interdit."); }
    }
    if (block.type === "api-request") {
      const method = String(block.method || "GET").toUpperCase();
      const headers = parseApiHeaders(block.headers);
      const url = String(block.url || "").trim();
      if (!isSafeApiUrl(url) || !["GET", "POST", "PUT", "PATCH", "DELETE"].includes(method) || headers === null
        || String(block.body || "").length > 50000 || (["GET", "DELETE"].includes(method) && String(block.body || ""))
        || ![block.responseVariable, block.statusVariable || "apiStatus", block.errorVariable || "apiError"].every((name) => /^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(String(name || "")))) {
        errors.push(position + " : paramètres de requête API invalides. Vérifie URL HTTP(S), méthode, en-têtes sans secrets, corps et variables de résultat.");
      }
    }
    if (block.type === "media-input") {
      if (!/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(String(block.value || ""))) errors.push(position + " : nom de variable média invalide.");
      if (!["image", "audio", "video", "all"].includes(block.mediaKind || "all")) errors.push(position + " : type de média invalide.");
    }
    if (block.type === "text-input") {
      if (!/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(String(block.value || ""))) errors.push(position + " : nom de variable de saisie invalide.");
      if (!["text", "number", "password"].includes(block.inputKind || "text")) errors.push(position + " : type de saisie invalide.");
      if (String(block.prompt || "").length > 500) errors.push(position + " : question trop longue (500 caractères maximum).");
    }
    if (block.type === "generate-phone-number" && !/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(String(block.value || ""))) errors.push(position + " : nom de variable de numéro invalide.");
    if (block.type === "generate-email-address" && (!/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(String(block.value || "")) || String(block.prefix || "utilisateur").length > 24)) errors.push(position + " : nom de variable ou préfixe d’adresse e-mail invalide.");
    if (block.type === "auth-require-user" && !/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(String(block.userVariable || "authUser"))) errors.push(position + " : nom de variable utilisateur invalide.");
    if (["auth-sign-up", "auth-sign-in"].includes(block.type)) {
      if (!String(block.email || "").trim() || !String(block.password || "").startsWith("$")) errors.push(position + " : indique un e-mail et un mot de passe provenant d’une variable ($password).");
      if (!/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(String(block.userVariable || "authUser")) || !/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(String(block.statusVariable || "authStatus"))) errors.push(position + " : variables de résultat invalides.");
    }
    if (block.type === "auth-get-profile" && (!/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(String(block.userVariable || "authUser")) || !/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(String(block.statusVariable || "authStatus")))) errors.push(position + " : variables de profil invalides.");
    if (block.type === "auth-update-profile") {
      if (String(block.displayName || "").length > 500 || String(block.avatarUrl || "").length > 2048 || (block.avatarUrl && !String(block.avatarUrl).startsWith("$") && !/^https:\/\//i.test(String(block.avatarUrl)))) errors.push(position + " : nom ou URL d’avatar invalide (HTTPS requis).");
      if (!/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(String(block.statusVariable || "authStatus"))) errors.push(position + " : variable de statut invalide.");
    }
    if (block.type === "auth-update-email") {
      const email = String(block.email || "").trim();
      if (!(email.startsWith("$") ? /^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(email.slice(1)) : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || email.length > 320) errors.push(position + " : adresse e-mail ou variable invalide.");
      if (!/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(String(block.statusVariable || "authStatus"))) errors.push(position + " : variable de statut invalide.");
    }
    if (["auth-reset-password", "auth-resend-verification"].includes(block.type)) {
      if (!String(block.email || "").trim() || !/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(String(block.statusVariable || "authStatus"))) errors.push(position + " : adresse e-mail ou variable de statut manquante.");
    }
    if (block.type === "variable") {
      const variableName = String(block.value || "").trim();
      if (!variableName) errors.push(position + " : nom de variable manquant.");
      if (declaredVariables.has(variableName)) errors.push(position + " : la variable " + variableName + " est déclarée plusieurs fois.");
      declaredVariables.add(variableName);
    }
    if (block.type && !supportedTypes.has(block.type)) {
      warnings.push(position + " (" + (block.label || block.type) + ") : cette fonction nécessite encore son moteur dédié.");
    }
    if (["heading", "text", "button", "image", "section"].includes(block.type)
      && typeof block.value !== "string") {
      errors.push(position + " : le contenu doit être du texte.");
    }
    if (block.type === "image" && block.value && !isSafeMediaSource(block.value, "image")) {
      errors.push(position + " : image invalide. Utilise une URL HTTP(S), une Data URL image prise en charge ou un chemin relatif sûr (PNG, JPG, GIF, WebP).");
    }
    if (["open-url", "navigate-url", "create-link"].includes(block.type)) {
      const url = String(block.url || "").trim();
      let safe = false;
      try { safe = ["http:", "https:"].includes(new URL(url).protocol); } catch {}
      if (!safe) errors.push(position + " : URL invalide (HTTP ou HTTPS requis).");
      if (block.type === "create-link" && !String(block.text || "").trim()) errors.push(position + " : texte du lien manquant.");
    }
    if (block.type === "scroll-page") {
      if (!["top", "bottom", "position"].includes(block.destination || "top")) errors.push(position + " : destination de défilement invalide.");
      if ((block.destination || "top") === "position" && (!Number.isFinite(Number(block.y)) || Number(block.y) < 0 || Number(block.y) > 10000000)) errors.push(position + " : position Y invalide.");
      if (!["smooth", "instant"].includes(block.behavior || "smooth")) errors.push(position + " : comportement de défilement invalide.");
    }
    if (block.type === "scroll-to-element" && !/^[A-Za-z][A-Za-z0-9_:.\-]{0,79}$/.test(String(block.elementId || ""))) errors.push(position + " : identifiant HTML invalide.");
    if (["get-current-url", "get-url-parameter"].includes(block.type) && !/^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(String(block.targetVariable || ""))) errors.push(position + " : nom de variable invalide.");
    if (block.type === "get-url-parameter" && !String(block.parameter || "").trim()) errors.push(position + " : nom du paramètre URL manquant.");
    if (block.type === "api-request") {
      const method = String(block.method || "GET").toUpperCase();
      if (!isSafeApiUrl(block.url)) errors.push(position + " : URL API invalide (HTTP ou HTTPS requis).");
      if (!["GET", "POST", "PUT", "PATCH", "DELETE"].includes(method)) errors.push(position + " : méthode HTTP non autorisée.");
      if (!String(block.responseVariable || "").trim()) errors.push(position + " : indique une variable pour stocker la réponse.");
      if (!String(block.statusVariable || "apiStatus").trim()) errors.push(position + " : indique une variable pour le statut HTTP.");
      if (!String(block.errorVariable || "apiError").trim()) errors.push(position + " : indique une variable pour les erreurs.");
      if (!parseApiHeaders(block.headers)) errors.push(position + " : en-têtes JSON invalides ou contenant un champ sensible interdit.");
      if (String(block.body || "").length > 50000) errors.push(position + " : corps de requête trop volumineux (50 Ko maximum).");
      if (["GET", "DELETE"].includes(method) && String(block.body || "").trim()) errors.push(position + " : cette méthode ne prend pas de corps dans ce bloc.");
    }
    if (block.type === "api-json-value") {
      const path = String(block.path || "").trim();
      if (!String(block.sourceVariable || "").trim() || !String(block.targetVariable || "").trim()) errors.push(position + " : indique les variables source et résultat.");
      if (!path || path.split(".").some((part) => !part || ["__proto__", "prototype", "constructor"].includes(part))) errors.push(position + " : chemin JSON invalide.");
    }
    if (block.type === "video-play") {
      if (!isSafeMediaSource(block.src, "video")) errors.push(position + " : vidéo invalide. Utilise une URL HTTP(S), une Data URL vidéo prise en charge ou un chemin relatif sûr (MP4, WebM, OGV, M4V).");
      const volume = Number(block.volume ?? 1);
      if (!Number.isFinite(volume) || volume < 0 || volume > 1) errors.push(position + " : le volume vidéo doit être compris entre 0 et 1.");
      if (String(block.name || "video").length > 80) errors.push(position + " : nom vidéo trop long.");
    }
    if (["video-pause", "video-resume", "video-stop", "video-volume"].includes(block.type)) {
      if (String(block.name || "video").length > 80) errors.push(position + " : nom vidéo trop long.");
      if (block.type === "video-volume" && (!Number.isFinite(Number(block.volume)) || Number(block.volume) < 0 || Number(block.volume) > 1)) errors.push(position + " : le volume vidéo doit être compris entre 0 et 1.");
    }
    if (position.includes("/") && ["button", "image", "section"].includes(block.type)) {
      warnings.push(position + " : ce bloc visuel n'est pas encore généré à l'intérieur d'une structure logique.");
    }
    if (block.type === "condition" && !parseCondition(block.value)) {
      errors.push(position + " : condition invalide. Utilise une comparaison simple, par exemple score > 0.");
    }
    if (block.type === "repeat" && (!Number.isFinite(Number(block.value)) || Number(block.value) < 0)) {
      errors.push(position + " : le nombre de répétitions doit être positif ou nul.");
    }
  });
  return { valid: errors.length === 0, errors, warnings };
}

function initialValue(block) {
  const value = block.initial ?? "";
  if (value !== "" && Number.isFinite(Number(value))) return String(Number(value));
  return quoteJs(value);
}

function compileStatements(blocks, path = "root") {
  const statements = [];
  blocks.forEach((block, index) => {
    const id = path + "_" + index;
    switch (block.type) {
      case "variable":
        statements.push("motamiiVars[" + quoteJs(String(block.value || "")) + "] = " + initialValue(block) + ";");
        break;
      case "list-create":
        statements.push("motamiiLists[" + quoteJs(String(block.value || "").trim()) + "] = [];");
        break;
      case "list-add": {
        const listName = String(block.value || "").trim();
        const item = String(block.item ?? "");
        const itemCode = item.startsWith("$") ? "motamiiVars[" + quoteJs(item.slice(1)) + "]" : quoteJs(item);
        statements.push("(motamiiLists[" + quoteJs(listName) + "] ||= []).push(" + itemCode + ");");
        break;
      }
      case "list-remove": {
        const listName = String(block.value || "").trim();
        statements.push("if (Array.isArray(motamiiLists[" + quoteJs(listName) + "])) motamiiLists[" + quoteJs(listName) + "].splice(" + Math.max(0, Math.floor(Number(block.index) || 0)) + ", 1);");
        break;
      }
      case "api-json-to-list": {
        const pathKeys = quoteJs(parseJsonPath(block.path || ""));
        const source = quoteJs(String(block.sourceVariable || "").trim());
        const target = quoteJs(String(block.targetList || "").trim());
        statements.push("{ let dataValue = motamiiVars[" + source + "]; for (const key of " + pathKeys + ") { if (dataValue == null || !Object.prototype.hasOwnProperty.call(Object(dataValue), key)) { dataValue = undefined; break; } dataValue = dataValue[key]; } motamiiLists[" + target + "] = Array.isArray(dataValue) ? dataValue.slice(0, 10000) : []; }");
        break;
      }
      case "data-table":
      case "data-cards": {
        const config = validateDataViewBlock(block);
        const mountId = path === "root" ? "motamii-block-" + (index + 1) : id;
        const runtimeConfig = { sourceList: config.sourceList, title: config.title, fields: config.fields, emptyMessage: config.emptyMessage, titleField: config.titleField, descriptionField: config.descriptionField, imageField: config.imageField };
        statements.push("motamiiRenderDataView(" + quoteJs(mountId) + ", " + quoteJs(block.type) + ", " + quoteJs(runtimeConfig) + ");");
        break;
      }
      case "media-input": {
        const variableName = String(block.value || "").trim();
        const kind = block.mediaKind || "all";
        statements.push("{ const media = await motamiiSelectMedia(" + quoteJs(kind) + "); if (media) { motamiiVars[" + quoteJs(variableName) + "] = media.dataUrl; motamiiVars[" + quoteJs(variableName + "Name") + "] = media.name; motamiiVars[" + quoteJs(variableName + "Type") + "] = media.type; motamiiRenderMedia(media); } }");
        break;
      }
      case "text-input": {
        const variableName = String(block.value || "").trim();
        statements.push("{ const answer = await motamiiInput(" + quoteJs(block.prompt || (block.inputKind === "number" ? "Saisis un nombre :" : "Saisis un texte :")) + ", " + quoteJs(block.inputKind || "text") + "); if (answer !== null) motamiiVars[" + quoteJs(variableName) + "] = answer; }");
        break;
      }
      case "generate-phone-number": {
        const variableName = String(block.value || "").trim();
        statements.push("{ const digits = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10)).join(\"\"); motamiiVars[" + quoteJs(variableName) + "] = \"+999 \" + digits.slice(0, 3) + \" \" + digits.slice(3, 6) + \" \" + digits.slice(6); }");
        break;
      }
      case "generate-email-address": {
        const variableName = String(block.value || "").trim();
        const prefix = String(block.prefix || "utilisateur").toLowerCase().replace(/[^a-z0-9-]/g, "").replace(/^-+|-+$/g, "").slice(0, 24) || "utilisateur";
        statements.push("{ const token = Math.random().toString(36).slice(2, 10).padEnd(8, \"0\"); motamiiVars[" + quoteJs(variableName) + "] = " + quoteJs(prefix + "-") + " + token + \"@example.invalid\"; }");
        break;
      }
      case "auth-sign-up":
      case "auth-sign-in": {
        const email = String(block.email || "").trim();
        const emailCode = email.startsWith("$") ? "String(motamiiVars[" + quoteJs(email.slice(1)) + "] ?? \"\" )" : quoteJs(email);
        const passwordVariable = String(block.password || "").slice(1);
        const userVariable = String(block.userVariable || "authUser");
        const statusVariable = String(block.statusVariable || "authStatus");
        statements.push("{ const authResult = await motamiiAuth." + (block.type === "auth-sign-up" ? "signUp" : "signIn") + "(" + emailCode + ", String(motamiiVars[" + quoteJs(passwordVariable) + "] ?? \"\")); motamiiVars[" + quoteJs(userVariable) + "] = authResult.user; motamiiVars[" + quoteJs(statusVariable) + "] = authResult.status; }");
        break;
      }
      case "auth-sign-out":
        statements.push("await motamiiAuth.signOut(); motamiiVars[" + quoteJs(String(block.statusVariable || "authStatus")) + "] = \"signed-out\";");
        break;
      case "auth-get-profile":
        statements.push("{ const profile = await motamiiAuth.getProfile(); motamiiVars[" + quoteJs(String(block.userVariable || "authUser")) + "] = profile; motamiiVars[" + quoteJs(String(block.statusVariable || "authStatus")) + "] = profile ? \"signed-in\" : \"signed-out\"; }");
        break;
      case "auth-update-profile": {
        const name = String(block.displayName || "");
        const avatar = String(block.avatarUrl || "");
        const nameCode = name.startsWith("$") ? "String(motamiiVars[" + quoteJs(name.slice(1)) + "] ?? \"\")" : quoteJs(name);
        const avatarCode = avatar.startsWith("$") ? "String(motamiiVars[" + quoteJs(avatar.slice(1)) + "] ?? \"\")" : quoteJs(avatar);
        statements.push("{ await motamiiAuth.updateProfile(" + nameCode + ", " + avatarCode + "); motamiiVars[" + quoteJs(String(block.statusVariable || "authStatus")) + "] = \"profile-updated\"; }");
        break;
      }
      case "auth-update-email": {
        const email = String(block.email || "");
        const emailCode = email.startsWith("$") ? "String(motamiiVars[" + quoteJs(email.slice(1)) + "] ?? \"\")" : quoteJs(email);
        statements.push("{ const emailChange = await motamiiAuth.updateEmail(" + emailCode + "); motamiiVars[" + quoteJs(String(block.statusVariable || "authStatus")) + "] = emailChange.status; }");
        break;
      }
      case "auth-reset-password":
      case "auth-resend-verification": {
        const email = String(block.email || "");
        const emailCode = email.startsWith("$") ? "String(motamiiVars[" + quoteJs(email.slice(1)) + "] ?? \"\")" : quoteJs(email);
        statements.push("await motamiiAuth." + (block.type === "auth-reset-password" ? "requestPasswordReset" : "resendEmailVerification") + "(" + emailCode + "); motamiiVars[" + quoteJs(String(block.statusVariable || "authStatus")) + "] = " + quoteJs(block.type === "auth-reset-password" ? "reset-email-sent" : "verification-email-sent") + ";");
        break;
      }
      case "auth-require-user": {
        const userVariable = String(block.userVariable || "authUser");
        statements.push("{ const currentUser = await motamiiAuth.getProfile(); motamiiVars[" + quoteJs(userVariable) + "] = currentUser; if (currentUser) {");
        statements.push(compileStatements(block.then || [], id + "_authenticated"));
        if ((block.else || []).length) { statements.push("} else {"); statements.push(compileStatements(block.else || [], id + "_anonymous")); }
        statements.push("} }");
        break;
      }
      case "condition":
        statements.push("if (" + parseCondition(block.value) + ") {");
        statements.push(compileStatements(block.then || [], id + "_then"));
        if ((block.else || []).length) {
          statements.push("} else {");
          statements.push(compileStatements(block.else || [], id + "_else"));
        }
        statements.push("}");
        break;
      case "repeat": {
        const count = Math.min(10000, Math.max(0, Math.floor(Number(block.value) || 0)));
        const loopName = "motamiiLoop_" + id.replace(/[^a-zA-Z0-9_$]/g, "_");
        statements.push("for (let " + loopName + " = 0; " + loopName + " < " + count + "; " + loopName + " += 1) {");
        statements.push(compileStatements(block.body || [], id + "_body"));
        statements.push("}");
        break;
      }
      case "wait": {
        const milliseconds = Math.min(30000, Math.max(0, Number(block.value) || 0) * 1000);
        statements.push("await new Promise((resolve) => setTimeout(resolve, " + milliseconds + "));");
        break;
      }
      case "local-save":
        statements.push("localStorage.setItem(" + quoteJs(block.value) + ", " + quoteJs(block.initial || "") + ");");
        break;
      case "local-read":
        statements.push("motamiiVars[" + quoteJs("stored_" + id) + "] = localStorage.getItem(" + quoteJs(block.value) + ");");
        break;
      case "video-play":
        statements.push("{ const player = Array.from(document.querySelectorAll('video[data-motamii-video]')).find((item) => item.dataset.motamiiVideo === " + quoteJs(block.name || "video") + "); if (player) { player.volume = " + Number(block.volume ?? 1) + "; const playback = player.play(); if (playback?.catch) playback.catch(() => {}); } }");
        break;
      case "video-pause":
      case "video-resume":
      case "video-stop":
        statements.push("{ const player = Array.from(document.querySelectorAll('video[data-motamii-video]')).find((item) => item.dataset.motamiiVideo === " + quoteJs(block.name || "video") + "); if (player) { " + (block.type === "video-pause" ? "player.pause();" : block.type === "video-resume" ? "const playback = player.play(); if (playback?.catch) playback.catch(() => {});" : "player.pause(); player.currentTime = 0;") + " } }");
        break;
      case "video-volume":
        statements.push("{ const player = Array.from(document.querySelectorAll('video[data-motamii-video]')).find((item) => item.dataset.motamiiVideo === " + quoteJs(block.name || "video") + "); if (player) player.volume = " + Number(block.volume) + "; }");
        break;
      case "scroll-page": {
        const destination = block.destination || "top";
        const top = destination === "bottom" ? "Math.max(0, document.documentElement.scrollHeight - window.innerHeight)" : destination === "position" ? String(Number(block.y)) : "0";
        statements.push("window.scrollTo({ top: " + top + ", behavior: " + quoteJs(block.behavior || "smooth") + " });");
        break;
      }
      case "scroll-to-element":
        statements.push("document.getElementById(" + quoteJs(block.elementId) + ")?.scrollIntoView({ behavior: " + quoteJs(block.behavior || "smooth") + ", block: " + quoteJs(block.align || "start") + " });");
        break;
      case "open-url":
        statements.push("window.open(" + quoteJs(block.url) + ", " + quoteJs(block.target === "same" ? "_self" : "_blank") + ", " + quoteJs(block.target === "same" ? "" : "noopener,noreferrer") + ");");
        break;
      case "navigate-url":
        statements.push("window.location.assign(" + quoteJs(block.url) + ");");
        break;
      case "get-current-url":
        statements.push("motamiiVars[" + quoteJs(block.targetVariable) + "] = window.location.href;");
        break;
      case "get-url-parameter":
        statements.push("motamiiVars[" + quoteJs(block.targetVariable) + "] = new URLSearchParams(window.location.search).get(" + quoteJs(block.parameter) + ");");
        break;
      case "api-request": {
        const method = String(block.method || "GET").toUpperCase();
        const headers = parseApiHeaders(block.headers);
        const body = String(block.body || "");
        const responseVariable = String(block.responseVariable).trim();
        const statusVariable = String(block.statusVariable || "apiStatus").trim();
        const errorVariable = String(block.errorVariable || "apiError").trim();
        statements.push("try { const apiResponse = await fetch(" + quoteJs(block.url) + ", { method: " + quoteJs(method) + ", headers: " + quoteJs(headers) + ", signal: AbortSignal.timeout(15000)" + (body && !["GET", "DELETE"].includes(method) ? ", body: " + quoteJs(body) : "") + " }); const apiRaw = await apiResponse.text(); let apiData; try { apiData = apiRaw ? JSON.parse(apiRaw) : null; } catch { apiData = apiRaw; } motamiiVars[" + quoteJs(responseVariable) + "] = apiData; motamiiVars[" + quoteJs(statusVariable) + "] = apiResponse.status; motamiiVars[" + quoteJs(errorVariable) + "] = apiResponse.ok ? \"\" : \"HTTP \" + apiResponse.status; } catch (apiFailure) { motamiiVars[" + quoteJs(responseVariable) + "] = null; motamiiVars[" + quoteJs(statusVariable) + "] = 0; motamiiVars[" + quoteJs(errorVariable) + "] = String(apiFailure?.message || apiFailure); }");
        break;
      }
      case "api-json-value": {
        const keys = quoteJs(parseJsonPath(block.path || ""));
        const source = quoteJs(String(block.sourceVariable || "").trim());
        const target = quoteJs(String(block.targetVariable || "").trim());
        statements.push("{ let apiValue = motamiiVars[" + source + "]; for (const apiKey of " + keys + ") { if (apiValue == null || !Object.prototype.hasOwnProperty.call(Object(apiValue), apiKey)) { apiValue = undefined; break; } apiValue = apiValue[apiKey]; } motamiiVars[" + target + "] = apiValue; }");
        break;
      }
      case "api-json-keys": {
        const keys = quoteJs(parseJsonPath(block.path || ""));
        const source = quoteJs(String(block.sourceVariable || "").trim());
        const target = quoteJs(String(block.targetList || "").trim());
        statements.push("{ let apiValue = motamiiVars[" + source + "]; for (const apiKey of " + keys + ") { if (apiValue == null || !Object.prototype.hasOwnProperty.call(Object(apiValue), apiKey)) { apiValue = undefined; break; } apiValue = apiValue[apiKey]; } motamiiLists[" + target + "] = apiValue && typeof apiValue === \"object\" && !Array.isArray(apiValue) ? Object.keys(apiValue) : []; }");
        break;
      }
      case "api-json-stringify": {
        const keys = quoteJs(parseJsonPath(block.path || ""));
        const source = quoteJs(String(block.sourceVariable || "").trim());
        const target = quoteJs(String(block.targetVariable || "").trim());
        statements.push("{ let apiValue = motamiiVars[" + source + "]; for (const apiKey of " + keys + ") { if (apiValue == null || !Object.prototype.hasOwnProperty.call(Object(apiValue), apiKey)) { apiValue = undefined; break; } apiValue = apiValue[apiKey]; } motamiiVars[" + target + "] = apiValue === undefined ? \"\" : JSON.stringify(apiValue, null, 2); }");
        break;
      }
      case "api-json-display": {
        const keys = quoteJs(parseJsonPath(block.path || ""));
        const source = quoteJs(String(block.sourceVariable || "").trim());
        statements.push("{ let apiValue = motamiiVars[" + source + "]; for (const apiKey of " + keys + ") { if (apiValue == null || !Object.prototype.hasOwnProperty.call(Object(apiValue), apiKey)) { apiValue = undefined; break; } apiValue = apiValue[apiKey]; } const node = document.createElement('pre'); node.textContent = apiValue === undefined ? \"\" : (typeof apiValue === 'string' ? apiValue : JSON.stringify(apiValue, null, 2)); document.getElementById('motamii-runtime-output')?.append(node); }");
        break;
      }
      case "game-score":
        statements.push("window.motamiiScore = " + (Number(block.value) || 0) + ";");
        break;
      case "text":
      case "heading": {
        if (path !== "root") {
          const tag = block.type === "heading" ? "h2" : "p";
          statements.push("{ const node = document.createElement(" + quoteJs(tag) + "); node.textContent = " + quoteJs(block.value) + "; document.getElementById('motamii-runtime-output')?.append(node); }");
        }
        break;
      }
      default:
        break;
    }
  });
  return statements.filter(Boolean).join("\n");
}

/** Generate HTML, CSS and JavaScript files for a supported web project. */
export function generateWebProject({ name = "Mon projet Motamii", blocks = [], authConfig = null } = {}) {
  const validation = validateBlocks(blocks);
  let usesAuth = false;
  walkBlocks(blocks, (block) => { if (block && ["auth-sign-up", "auth-sign-in", "auth-sign-out", "auth-get-profile", "auth-require-user", "auth-update-profile", "auth-update-email", "auth-reset-password", "auth-resend-verification"].includes(block.type)) usesAuth = true; });
  if (usesAuth && (!authConfig || authConfig.provider !== "supabase" || !/^https:\/\//i.test(String(authConfig.endpoint || "")) || !String(authConfig.publicKey || "").trim() || /(service[_ -]?role|secret|private|admin)/i.test(String(authConfig.publicKey)))) {
    const error = new Error("Configure Supabase Auth avec une URL HTTPS et une clé anon/publishable publique avant l’export.");
    error.validation = { valid: false, errors: [error.message], warnings: validation.warnings };
    throw error;
  }
  if (!validation.valid) {
    const error = new Error("Le projet contient des erreurs.");
    error.validation = validation;
    throw error;
  }

  const elements = [];
  const scripts = [];
  const styles = [
    ":root{font-family:Inter,system-ui,Arial,sans-serif;color:#182033;background:#fff}",
    "*{box-sizing:border-box}",
    "body{max-width:960px;margin:0 auto;padding:clamp(20px,5vw,64px);line-height:1.6}",
    "h1{font-size:clamp(2rem,6vw,3.5rem);line-height:1.1}",
    "p{color:#596273}",
    ".motamii-button{border:0;border-radius:10px;padding:12px 20px;background:#7658ee;color:#fff;font:inherit;cursor:pointer}",
    ".motamii-section{margin:20px 0;padding:24px;border-radius:14px;background:#f2efff}",
    "img{display:block;max-width:100%;height:auto;border-radius:12px}",
    ".motamii-video{display:block;width:100%;max-width:100%;max-height:70vh;margin:16px 0;background:#000;border-radius:12px}",
    ".motamii-recovery-root:not([hidden]){max-width:480px;margin:8vh auto;padding:28px;border:1px solid #e5e7ef;border-radius:16px;background:#fff;box-shadow:0 12px 40px #18203318}",
    ".motamii-recovery-form{display:grid;gap:14px}",
    ".motamii-recovery-form label{display:grid;gap:6px;font-weight:600}",
    ".motamii-recovery-form input{width:100%;min-height:46px;padding:10px 12px;border:1px solid #cbd2df;border-radius:9px;font:inherit}",
    ".motamii-recovery-form button{min-height:44px;padding:10px 16px;border:0;border-radius:9px;background:#7658ee;color:#fff;font:inherit;cursor:pointer}",
    ".motamii-input-backdrop{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:20px;background:#10182888}",
    ".motamii-input-dialog{width:min(100%,420px);display:grid;gap:18px;padding:24px;border:1px solid #dce2ea;border-radius:16px;background:#fff;color:#182033;box-shadow:0 20px 60px #0003}",
    ".motamii-input-title{display:grid;gap:10px;font-weight:650}",
    ".motamii-input-field{width:100%;min-height:46px;padding:10px 12px;border:1px solid #cbd2df;border-radius:9px;font:inherit;font-size:16px}",
    ".motamii-input-actions{display:flex;justify-content:flex-end;gap:9px}",
    ".motamii-input-actions button{border:0;border-radius:8px;padding:10px 16px;font:inherit;cursor:pointer}",
    ".motamii-input-cancel{background:#edf0f5;color:#273247}",
    ".motamii-input-submit{background:#7658ee;color:#fff}",
    ".motamii-media-item{display:block;max-width:100%;max-height:70vh;margin:16px 0;border-radius:12px}",
    ".motamii-media-caption{margin:8px 0;color:#596273;font-size:12px}",
    ".motamii-data-view{margin:18px 0;padding:16px;border:1px solid #e5e7ef;border-radius:14px;background:#fff;color:#182033}",
    ".motamii-data-title{margin:0 0 12px;font-size:1.15rem}",
    ".motamii-data-empty{padding:16px;border:1px dashed #cbd2df;border-radius:9px;color:#687386;text-align:center}",
    ".motamii-table-scroll{max-width:100%;overflow-x:auto}",
    ".motamii-data-table{width:100%;border-collapse:collapse;font-size:.92rem}",
    ".motamii-data-table th,.motamii-data-table td{padding:10px 12px;border-bottom:1px solid #e9ebf2;text-align:left;vertical-align:top}",
    ".motamii-data-table th{background:#f5f4fb;color:#514b70}",
    ".motamii-data-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:12px}",
    ".motamii-data-card{overflow:hidden;border:1px solid #e5e7ef;border-radius:12px;background:#fff}",
    ".motamii-data-card>img{display:block;width:100%;height:140px;object-fit:cover;background:#f3f4f8}",
    ".motamii-data-card-content{padding:13px}",
    ".motamii-card-field{display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-top:1px solid #eef0f4;font-size:.82rem}",
    ".motamii-form-view{margin:22px 0;padding:22px;border:1px solid #e5e7ef;border-radius:14px;background:#fff}",
    ".motamii-form{display:grid;gap:14px;max-width:640px}",
    ".motamii-form-field{display:grid;gap:6px;font-weight:600}",
    ".motamii-form-field input,.motamii-form-field textarea,.motamii-form-field select{width:100%;min-height:44px;padding:10px 12px;border:1px solid #cbd2df;border-radius:9px;font:inherit;font-weight:400}",
    ".motamii-form-field textarea{min-height:110px;resize:vertical}",
    ".motamii-form-check{display:flex;align-items:center;gap:10px}",
    ".motamii-form-check input{width:18px;min-height:18px}",
    ".motamii-form-submit{justify-self:start;border:0;border-radius:9px;padding:11px 18px;background:#7658ee;color:#fff;font:inherit;cursor:pointer}",
    ".motamii-form-status{min-height:1.5em;color:#24734a}",
  ];

  blocks.forEach((block, index) => {
    const id = "motamii-block-" + (index + 1);
    const value = block.value ?? "";
    switch (block.type) {
      case "heading": elements.push('<h1 id="' + id + '">' + escapeHtml(value) + "</h1>"); break;
      case "text": elements.push('<p id="' + id + '">' + escapeHtml(value) + "</p>"); break;
      case "button":
        elements.push('<button class="motamii-button" id="' + id + '" type="button">' + escapeHtml(value) + "</button>");
        if (block.action) scripts.push('document.getElementById(' + quoteJs(id) + ')?.addEventListener("click", () => { window.alert(' + quoteJs(block.action) + '); });');
        break;
      case "image":
        elements.push('<img id="' + id + '" src="' + escapeHtml(value) + '" alt="' + escapeHtml(block.alt || "") + '" loading="lazy">');
        break;
      case "video-play":
        elements.push('<video class="motamii-video" data-motamii-video="' + escapeHtml(block.name || "video") + '" src="' + escapeHtml(block.src) + '"' + (block.controls === false ? "" : " controls") + (block.loop ? " loop" : "") + ' playsinline preload="metadata"></video>');
        if (block.volume !== undefined) scripts.push("document.querySelector('[data-motamii-video=' + CSS.escape(" + quoteJs(block.name || "video") + ") + ']')?.setAttribute('data-motamii-volume', " + quoteJs(String(block.volume)) + ");");
        break;
      case "create-link":
        elements.push('<a id="' + id + '" href="' + escapeHtml(block.url) + '"' + (block.target === "blank" ? ' target="_blank" rel="noopener noreferrer"' : "") + '>' + escapeHtml(block.text) + '</a>');
        break;
      case "section":
        elements.push('<section class="motamii-section" id="' + id + '"><h2>' + escapeHtml(value) + "</h2></section>");
        break;
      case "form-view": {
        const formConfig = validateFormBlock(block);
        elements.push(renderFormHtml(block, id));
        scripts.push("document.querySelector('[data-motamii-form=' + CSS.escape(" + quoteJs(id) + ") + ']')?.addEventListener(\"submit\", (event) => { event.preventDefault(); const form = event.currentTarget; if (!form.reportValidity()) return; const values = Object.fromEntries(new FormData(form).entries()); form.querySelector(\".motamii-form-status\").textContent = " + quoteJs(formConfig.successMessage) + "; form.dispatchEvent(new CustomEvent(\"motamii:submit\", { detail: values, bubbles: true })); });");
        break;
      }
      case "data-table":
      case "data-cards":
        elements.push('<div id="' + id + '" class="motamii-data-mount"></div>');
        break;
      default:
        break;
    }
  });

  const logic = compileStatements(blocks);
  if (usesAuth) elements.push('<main id="motamii-recovery-root" class="motamii-recovery-root" hidden></main>');
  const html = '<!doctype html>\n<html lang="fr">\n<head>\n' +
    '  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '  <meta name="description" content="Projet créé avec Motamii Studio">\n' +
    "  <title>" + escapeHtml(name) + "</title>\n  <link rel=\"stylesheet\" href=\"./styles.css\">\n</head>\n<body>\n" +
    elements.map((element) => "  " + element).join("\n") +
    '\n  <div id="motamii-media-output"></div>\n  <div id="motamii-runtime-output" aria-live="polite"></div>\n  <script type="module" src="./main.js"></script>\n</body>\n</html>\n';
  const authRuntimeCode = usesAuth ? "function createMotamiiAuth(config) {\n  let session = null; let refreshTimer = null;\n  const profile = (user) => user ? { id: user.id || \"\", email: user.email || \"\", created_at: user.created_at || null, display_name: user.user_metadata && user.user_metadata.full_name || \"\", avatar_url: user.user_metadata && user.user_metadata.avatar_url || \"\", email_confirmed_at: user.email_confirmed_at || null } : null;\n  const request = async (path, method = \"GET\", body, authenticated = false) => {\n    const headers = { apikey: config.publicKey, Accept: \"application/json\" }; if (body !== undefined) headers[\"Content-Type\"] = \"application/json\";\n    if (authenticated && session && session.access_token) headers.Authorization = \"Bearer \" + session.access_token;\n    const response = await fetch(config.endpoint + path, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });\n    const raw = await response.text(); let data = null; try { data = raw ? JSON.parse(raw) : null; } catch { data = { message: raw }; }\n    if (!response.ok) throw new Error(String(data && (data.msg || data.message || data.error_description || data.error) || \"Erreur Supabase (\" + response.status + \").\").slice(0, 500)); return data;\n  };\n  const setSession = (value) => { session = value || null; if (refreshTimer) clearTimeout(refreshTimer); refreshTimer = null;\n    if (session && session.refresh_token && session.expires_in) { const delay = Math.max(10000, (Number(session.expires_in) - 60) * 1000); refreshTimer = setTimeout(async () => { try { setSession(await request(\"/auth/v1/token?grant_type=refresh_token\", \"POST\", { refresh_token: session.refresh_token })); } catch { setSession(null); } }, delay); }\n  };\n  return {\n    async signUp(email, password) { const data = await request(\"/auth/v1/signup\", \"POST\", { email: String(email).trim(), password: String(password) }); if (data && data.access_token) setSession(data); return { user: profile(data && (data.user || data)), status: data && data.access_token ? \"success\" : \"pending-confirmation\" }; },\n    async signIn(email, password) { const data = await request(\"/auth/v1/token?grant_type=password\", \"POST\", { email: String(email).trim(), password: String(password) }); if (!data || !data.access_token || !data.user) throw new Error(\"Supabase n’a pas retourné de session valide.\"); setSession(data); return { user: profile(data.user), status: \"success\" }; },\n    async signOut() { try { if (session && session.access_token) await request(\"/auth/v1/logout\", \"POST\", undefined, true); } finally { setSession(null); } },\n    async getProfile() { if (!session || !session.access_token) return null; const data = await request(\"/auth/v1/user\", \"GET\", undefined, true); return profile(data && (data.user || data)); },\n    async updateProfile(displayName, avatarUrl) { if (!session || !session.access_token) throw new Error(\"Connecte-toi avant de modifier ton profil.\"); const name = String(displayName || \"\").trim().slice(0, 80); const avatar = String(avatarUrl || \"\").trim(); if (avatar && (!/^https:\\/\\//i.test(avatar) || avatar.length > 2048)) throw new Error(\"L’avatar doit être une URL HTTPS valide.\"); await request(\"/auth/v1/user\", \"PUT\", { data: { full_name: name, avatar_url: avatar } }, true); },\n    async updateEmail(email) { if (!session || !session.access_token) throw new Error(\"Connecte-toi avant de modifier ton adresse e-mail.\"); const value = String(email || \"\").trim(); if (value.length > 320 || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(value)) throw new Error(\"Adresse e-mail invalide.\"); await request(\"/auth/v1/user\", \"PUT\", { email: value }, true); return { status: \"email-change-pending\" }; },\n    async requestPasswordReset(email) {\n      const redirectTo = window.location.href.split(/[?#]/)[0];\n      await request(\"/auth/v1/recover?redirect_to=\" + encodeURIComponent(redirectTo), \"POST\", { email: String(email).trim() });\n    },\n    async updatePassword(password) {\n      if (!session || !session.access_token) throw new Error(\"Ouvre d’abord le lien de récupération reçu par e-mail.\");\n      const value = String(password || \"\");\n      if (value.length < 6 || value.length > 256) throw new Error(\"Le mot de passe doit contenir entre 6 et 256 caractères.\");\n      await request(\"/auth/v1/user\", \"PUT\", { password: value }, true);\n    },\n    async handleRecoveryLink() {\n      const params = new URLSearchParams(window.location.search);\n      const hash = new URLSearchParams(window.location.hash.slice(1));\n      let recoverySession = null;\n      try {\n        if (params.get(\"type\") === \"recovery\" && params.get(\"token_hash\")) recoverySession = await request(\"/auth/v1/verify\", \"POST\", { token_hash: params.get(\"token_hash\"), type: \"recovery\" });\n        else if (hash.get(\"type\") === \"recovery\" && hash.get(\"access_token\")) recoverySession = { access_token: hash.get(\"access_token\"), refresh_token: hash.get(\"refresh_token\"), expires_in: Number(hash.get(\"expires_in\") || 3600), token_type: hash.get(\"token_type\") || \"bearer\" };\n        else return false;\n        if (!recoverySession || !recoverySession.access_token) throw new Error(\"Le lien de récupération est invalide ou expiré.\");\n        setSession(recoverySession);\n        const cleanUrl = new URL(window.location.href); cleanUrl.searchParams.delete(\"token_hash\"); cleanUrl.searchParams.delete(\"type\"); cleanUrl.hash = \"\";\n        window.history.replaceState({}, document.title, cleanUrl.pathname + cleanUrl.search);\n      } catch (error) { const root = document.getElementById(\"motamii-recovery-root\"); if (root) { root.hidden = false; root.textContent = String(error.message || \"Impossible de vérifier le lien.\"); } return true; }\n      const root = document.getElementById(\"motamii-recovery-root\"); if (!root) return true; root.hidden = false;\n      const form = document.createElement(\"form\"); form.className = \"motamii-recovery-form\";\n      const title = document.createElement(\"h1\"); title.textContent = \"Choisir un nouveau mot de passe\";\n      const firstLabel = document.createElement(\"label\"); firstLabel.textContent = \"Nouveau mot de passe\";\n      const first = document.createElement(\"input\"); first.type = \"password\"; first.minLength = 6; first.maxLength = 256; first.required = true; first.autocomplete = \"new-password\";\n      const secondLabel = document.createElement(\"label\"); secondLabel.textContent = \"Confirmer le mot de passe\";\n      const second = document.createElement(\"input\"); second.type = \"password\"; second.minLength = 6; second.maxLength = 256; second.required = true; second.autocomplete = \"new-password\";\n      const submit = document.createElement(\"button\"); submit.type = \"submit\"; submit.textContent = \"Enregistrer le nouveau mot de passe\";\n      const status = document.createElement(\"p\"); status.setAttribute(\"role\", \"status\"); status.setAttribute(\"aria-live\", \"polite\");\n      firstLabel.append(first); secondLabel.append(second); form.append(title, firstLabel, secondLabel, submit, status); root.replaceChildren(form);\n      form.addEventListener(\"submit\", async (event) => { event.preventDefault(); if (first.value !== second.value) { status.textContent = \"Les deux mots de passe ne correspondent pas.\"; return; } submit.disabled = true; status.textContent = \"Enregistrement en cours…\"; try { await this.updatePassword(first.value); form.replaceChildren(title); status.textContent = \"Ton mot de passe a été modifié. Tu peux maintenant te connecter.\"; root.append(status); } catch (error) { status.textContent = String(error.message || \"La mise à jour a échoué.\"); submit.disabled = false; } first.value = \"\"; second.value = \"\"; });\n      return true;\n    },\n    async handleEmailVerificationLink() {\n      const params = new URLSearchParams(window.location.search);\n      const hash = new URLSearchParams(window.location.hash.slice(1));\n      const root = document.getElementById(\"motamii-recovery-root\");\n      const tokenHash = params.get(\"token_hash\");\n      const type = params.get(\"type\") || hash.get(\"type\");\n      if (![\"signup\", \"email_change\"].includes(type) || (!tokenHash && !hash.get(\"access_token\"))) return false;\n      if (!root) return true;\n      root.hidden = false;\n      try {\n        let verification = null;\n        if (tokenHash) verification = await request(\"/auth/v1/verify\", \"POST\", { token_hash: tokenHash, type });\n        else verification = { access_token: hash.get(\"access_token\"), refresh_token: hash.get(\"refresh_token\"), expires_in: Number(hash.get(\"expires_in\") || 3600), token_type: hash.get(\"token_type\") || \"bearer\" };\n        if (!verification || (!verification.user && !verification.access_token)) throw new Error(\"Supabase n’a pas confirmé cette adresse e-mail.\");\n        if (verification.access_token) setSession(verification);\n        const cleanUrl = new URL(window.location.href);\n        cleanUrl.searchParams.delete(\"token_hash\"); cleanUrl.searchParams.delete(\"type\"); cleanUrl.hash = \"\";\n        window.history.replaceState({}, document.title, cleanUrl.pathname + cleanUrl.search);\n        const title = document.createElement(\"h1\"); title.textContent = type === \"email_change\" ? \"Nouvelle adresse e-mail confirmée\" : \"Adresse e-mail confirmée\";\n        const message = document.createElement(\"p\"); message.textContent = type === \"email_change\" ? \"La nouvelle adresse e-mail est maintenant confirmée.\" : \"Ton adresse e-mail a été vérifiée. Tu peux maintenant te connecter à ton compte.\";\n        root.replaceChildren(title, message);\n      } catch (error) {\n        const title = document.createElement(\"h1\"); title.textContent = \"Vérification impossible\";\n        const message = document.createElement(\"p\"); message.setAttribute(\"role\", \"alert\"); message.textContent = String(error.message || \"Le lien est invalide ou expiré.\");\n        root.replaceChildren(title, message);\n        const cleanUrl = new URL(window.location.href); cleanUrl.searchParams.delete(\"token_hash\"); cleanUrl.searchParams.delete(\"type\"); cleanUrl.hash = \"\";\n        window.history.replaceState({}, document.title, cleanUrl.pathname + cleanUrl.search);\n      }\n      return true;\n    },\n    async resendEmailVerification(email) { await request(\"/auth/v1/resend\", \"POST\", { type: \"signup\", email: String(email).trim() }); }\n  };\n}\nconst motamiiAuth = createMotamiiAuth(__AUTH_CONFIG__);\n".replace("__AUTH_CONFIG__", JSON.stringify({ endpoint: String(authConfig.endpoint).replace(/\/$/, ""), publicKey: String(authConfig.publicKey) })) : "const motamiiAuth = null;";
  const javascript = '// Généré par Motamii Studio. Les structures logiques imbriquées sont exécutées dans ce fichier.\n' +
    'const motamiiVars = Object.create(null);\n' +
    authRuntimeCode + '\n' +
    getDataViewRuntimeSource() +
    'function motamiiInput(prompt, kind = "text") { return new Promise((resolve) => { const backdrop = document.createElement("div"); backdrop.className = "motamii-input-backdrop"; const form = document.createElement("form"); form.className = "motamii-input-dialog"; form.setAttribute("role", "dialog"); form.setAttribute("aria-modal", "true"); const title = document.createElement("label"); title.className = "motamii-input-title"; title.textContent = String(prompt || (kind === "number" ? "Saisis un nombre :" : kind === "password" ? "Saisis ton mot de passe :" : "Saisis un texte :")); const field = document.createElement("input"); field.type = kind === "number" ? "number" : kind === "password" ? "password" : "text"; field.inputMode = kind === "number" ? "decimal" : "text"; if (kind === "number") field.step = "any"; field.required = true; field.className = "motamii-input-field"; title.append(field); const actions = document.createElement("div"); actions.className = "motamii-input-actions"; const cancel = document.createElement("button"); cancel.type = "button"; cancel.textContent = "Annuler"; cancel.className = "motamii-input-cancel"; const submit = document.createElement("button"); submit.type = "submit"; submit.textContent = "Valider"; submit.className = "motamii-input-submit"; actions.append(cancel, submit); form.append(title, actions); backdrop.append(form); document.body.append(backdrop); const finish = (value) => { backdrop.remove(); resolve(value); }; cancel.addEventListener("click", () => finish(null)); backdrop.addEventListener("click", (event) => { if (event.target === backdrop) finish(null); }); form.addEventListener("submit", (event) => { event.preventDefault(); if (!field.reportValidity()) return; const value = field.value; if (kind === "number" && (value.trim() === "" || !Number.isFinite(Number(value)))) { field.setCustomValidity("Saisis un nombre valide."); field.reportValidity(); return; } finish(kind === "number" ? Number(value) : value); }); field.addEventListener("input", () => field.setCustomValidity("")); field.focus(); }); }\n' +
    "function motamiiSelectMedia(kind = \"all\") { return new Promise((resolve) => { const picker = document.createElement(\"input\"); picker.type = \"file\"; picker.accept = kind === \"all\" ? \"image/*,audio/*,video/*\" : kind + \"/*\"; picker.hidden = true; document.body.append(picker); const finish = (value) => { picker.remove(); resolve(value); }; picker.addEventListener(\"change\", () => { const file = picker.files && picker.files[0]; if (!file) return finish(null); if (!/^(image|audio|video)\\//.test(file.type) || (kind !== \"all\" && !file.type.startsWith(kind + \"/\")) || file.size > 10 * 1024 * 1024) return finish(null); const reader = new FileReader(); reader.onload = () => finish({ dataUrl: String(reader.result), name: file.name, type: file.type, size: file.size }); reader.onerror = () => finish(null); reader.readAsDataURL(file); }); picker.addEventListener(\"cancel\", () => finish(null)); picker.click(); }); }\nfunction motamiiRenderMedia(media) { const host = document.getElementById(\"motamii-media-output\"); if (!host) return; const element = document.createElement(media.type.startsWith(\"image/\") ? \"img\" : media.type.startsWith(\"video/\") ? \"video\" : \"audio\"); element.className = \"motamii-media-item\"; element.src = media.dataUrl; if (element.tagName !== \"IMG\") element.controls = true; if (element.tagName === \"VIDEO\") element.playsInline = true; const caption = document.createElement(\"p\"); caption.className = \"motamii-media-caption\"; caption.textContent = media.name; host.replaceChildren(caption, element); }\n" +
    'document.addEventListener("DOMContentLoaded", async () => {\n' +
    '  if (motamiiAuth && await motamiiAuth.handleRecoveryLink()) return;\n' +
    '  if (motamiiAuth && await motamiiAuth.handleEmailVerificationLink()) return;\n' +
    '  document.querySelectorAll("[data-motamii-volume]").forEach((player) => { player.volume = Number(player.dataset.motamiiVolume); const playback = player.play(); if (playback?.catch) playback.catch(() => {}); });\n' +
    (scripts.length ? scripts.map((line) => "  " + line).join("\n") + "\n" : "") +
    (logic ? logic.split("\n").map((line) => "  " + line).join("\n") + "\n" : "") +
    '});\n';

  return {
    validation,
    files: {
      "index.html": html,
      "styles.css": styles.join(";\n") + ";\n",
      "main.js": javascript,
    },
  };
}

export function serializeProject({ name = "Mon projet Motamii", type = "site", blocks = [] } = {}) {
  return JSON.stringify({ format: "motamii-project", version: 1, name, type, blocks }, null, 2);
}

export function parseProject(source) {
  const project = JSON.parse(source);
  if (project?.format !== "motamii-project" || project.version !== 1 || !Array.isArray(project.blocks)) {
    throw new Error("Ce fichier n'est pas un projet Motamii compatible.");
  }
  return project;
}
