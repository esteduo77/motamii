/**
 * Motamii block engine — first web-generation milestone.
 * Keeps the project format independent from React so future generators can reuse it.
 */
const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);

const safeIdentifier = (value, fallback = "motamiiValue") => {
  const cleaned = String(value || "").normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9_$]/g, "_");
  const identifier = /^[a-zA-Z_$]/.test(cleaned) ? cleaned : "_" + cleaned;
  return identifier && identifier !== "_" ? identifier : fallback;
};
const quoteJs = (value) => JSON.stringify(String(value ?? ""));
// Only include blocks that generate executable behavior. Placeholder comments
// must remain warnings so exported projects are not presented as fully working.
const supportedTypes = new Set([
  "heading", "text", "button", "image", "section",
  "variable", "local-save", "local-read", "game-score",
]);

export function validateBlocks(blocks = []) {
  const errors = [];
  const warnings = [];
  const declaredVariables = new Set();
  if (!Array.isArray(blocks)) {
    return { valid: false, errors: ["La liste des blocs doit être un tableau."], warnings };
  }
  blocks.forEach((block, index) => {
    const position = "Bloc " + (index + 1);
    if (!block || typeof block !== "object") {
      errors.push(position + " : bloc invalide.");
      return;
    }
    if (!block.type) errors.push(position + " : type manquant.");
    if (block.type === "variable") {
      const variableName = safeIdentifier(block.value);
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
    if (block.type === "image" && block.value) {
      try {
        const url = new URL(block.value);
        if (!["http:", "https:"].includes(url.protocol)) {
          errors.push(position + " : seules les adresses HTTP(S) sont acceptées pour les images.");
        }
      } catch {
        errors.push(position + " : adresse d'image invalide.");
      }
    }
  });
  return { valid: errors.length === 0, errors, warnings };
}

/** Generate the first supported web output as three downloadable text files. */
export function generateWebProject({ name = "Mon projet Motamii", blocks = [] } = {}) {
  const validation = validateBlocks(blocks);
  if (!validation.valid) {
    const error = new Error("Le projet contient des erreurs.");
    error.validation = validation;
    throw error;
  }

  const title = escapeHtml(name);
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
      case "section":
        elements.push('<section class="motamii-section" id="' + id + '"><h2>' + escapeHtml(value) + "</h2></section>");
        break;
      case "variable":
        scripts.push("let " + safeIdentifier(value) + " = " +
          (block.initial !== undefined && block.initial !== "" && Number.isFinite(Number(block.initial))
            ? String(Number(block.initial)) : quoteJs(block.initial || "")) + ";");
        break;
      case "local-save":
        scripts.push("localStorage.setItem(" + quoteJs(value) + ", " + quoteJs(block.initial || "") + ");");
        break;
      case "local-read":
        scripts.push("const motamiiStored_" + (index + 1) + " = localStorage.getItem(" + quoteJs(value) + ");");
        break;
      case "navigate":
        scripts.push("// Navigation à déclencher depuis un événement utilisateur : window.location.assign(" + quoteJs(value) + ");");
        break;
      case "wait":
        scripts.push("// Bloc attendre : " + Math.max(0, Number(value) || 0) + " seconde(s).");
        break;
      case "click":
        scripts.push("// Événement au clic : cible " + quoteJs(value) + ". À associer à un bouton dans l'éditeur.");
        break;
      case "load":
        scripts.push("// Message au chargement : " + quoteJs(value));
        break;
      case "condition":
        scripts.push("// Condition à configurer dans l'éditeur : " + quoteJs(value));
        break;
      case "game-score":
        scripts.push("window.motamiiScore = " + (Number(value) || 0) + ";");
        break;
      default: break;
    }
  });

  const html = '<!doctype html>\n<html lang="fr">\n<head>\n' +
    '  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '  <meta name="description" content="Projet créé avec Motamii Studio">\n' +
    "  <title>" + title + "</title>\n  <link rel=\"stylesheet\" href=\"./styles.css\">\n</head>\n<body>\n" +
    elements.map((element) => "  " + element).join("\n") +
    '\n  <script type="module" src="./main.js"></script>\n</body>\n</html>\n';
  const javascript = '// Généré par Motamii Studio. Les fonctions non prises en charge sont signalées dans l’éditeur.\n' +
    'document.addEventListener("DOMContentLoaded", () => {\n' +
    scripts.map((line) => "  " + line).join("\n") + "\n});\n";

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
