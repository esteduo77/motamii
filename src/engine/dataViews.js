import { parseJsonPath, getJsonPathValue } from "./jsonData.js";

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);

const validName = (value) => /^[\p{L}_$][\p{L}\p{N}_$-]{0,79}$/u.test(String(value || "").trim());

export function parseDataFields(source = "name=Nom,email=E-mail") {
  const entries = String(source || "").split(/[,\n]/).map((part) => part.trim()).filter(Boolean);
  if (!entries.length || entries.length > 12) throw new Error("Indique entre 1 et 12 champs.");
  return entries.map((entry) => {
    const [pathSource, ...labelParts] = entry.split("=");
    const path = pathSource.trim();
    const label = labelParts.join("=").trim() || path;
    if (!path || path.length > 160 || !label || label.length > 60) throw new Error("Champ de données invalide.");
    try { parseJsonPath(path); } catch { throw new Error("Chemin de champ invalide ou interdit : " + path); }
    return { path, label };
  });
}

export function validateDataViewBlock(block) {
  if (!block || !["data-table", "data-cards"].includes(block.type)) throw new Error("Type de vue de données invalide.");
  const sourceList = String(block.sourceList || "").trim();
  if (!validName(sourceList)) throw new Error("Nom de liste invalide pour la vue de données.");
  const fields = parseDataFields(block.fields || "name=Nom,email=E-mail");
  const title = String(block.title || "");
  const emptyMessage = String(block.emptyMessage || "Aucune donnée à afficher.");
  if (title.length > 120 || emptyMessage.length > 160) throw new Error("Titre ou message vide trop long.");
  const titleField = String(block.titleField || fields[0].path).trim();
  const descriptionField = String(block.descriptionField || fields[1]?.path || "").trim();
  if (block.type === "data-cards") {
    try { parseJsonPath(titleField); if (descriptionField) parseJsonPath(descriptionField); } catch { throw new Error("Chemin de carte invalide ou interdit."); }
  }
  const imageField = String(block.imageField || "").trim();
  if (imageField) {
    try { parseJsonPath(imageField); } catch { throw new Error("Chemin d’image invalide ou interdit."); }
  }
  return { ...block, sourceList, fields, title, emptyMessage, titleField, descriptionField, imageField };
}

function safeImageUrl(value) {
  const source = String(value || "").trim();
  if (/^https?:\/\//i.test(source)) return source;
  if (/^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(source)) return source;
  return "";
}

export function renderDataViewHtml(block, items = []) {
  const config = validateDataViewBlock(block);
  const rows = Array.isArray(items) ? items.slice(0, 1000) : [];
  const heading = config.title ? "<h3 class=\"motamii-data-title\">" + escapeHtml(config.title) + "</h3>" : "";
  if (!rows.length) return '<section class="motamii-data-view">' + heading + '<p class="motamii-data-empty">' + escapeHtml(config.emptyMessage) + "</p></section>";
  if (config.type === "data-table") {
    const head = config.fields.map((field) => "<th scope=\"col\">" + escapeHtml(field.label) + "</th>").join("");
    const body = rows.map((item) => "<tr>" + config.fields.map((field) => "<td>" + escapeHtml(getJsonPathValue(item, field.path) ?? "") + "</td>").join("") + "</tr>").join("");
    return '<section class="motamii-data-view">' + heading + '<div class="motamii-table-scroll"><table class="motamii-data-table"><thead><tr>' + head + "</tr></thead><tbody>" + body + "</tbody></table></div></section>";
  }
  const cards = rows.map((item) => {
    const image = config.imageField ? safeImageUrl(getJsonPathValue(item, config.imageField)) : "";
    const title = getJsonPathValue(item, config.titleField);
    const description = config.descriptionField ? getJsonPathValue(item, config.descriptionField) : "";
    const details = config.fields.map((field) => "<div class=\"motamii-card-field\"><span>" + escapeHtml(field.label) + "</span><b>" + escapeHtml(getJsonPathValue(item, field.path) ?? "") + "</b></div>").join("");
    return '<article class="motamii-data-card">' + (image ? '<img loading="lazy" src="' + escapeHtml(image) + '" alt="">' : "") + '<div class="motamii-data-card-content"><h4>' + escapeHtml(title ?? "Sans titre") + "</h4>" + (description !== "" && description != null ? "<p>" + escapeHtml(description) + "</p>" : "") + details + "</div></article>";
  }).join("");
  return '<section class="motamii-data-view">' + heading + '<div class="motamii-data-grid">' + cards + "</div></section>";
}
