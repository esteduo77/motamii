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


export function getDataViewRuntimeSource() {
  return String.raw`const motamiiLists = Object.create(null);
function motamiiDataValue(item, path) { const keys = String(path || "").replace(/\\[(\\d+)\\]/g, ".$1").split(".").filter(Boolean); return keys.reduce((value, key) => value != null && Object.prototype.hasOwnProperty.call(Object(value), key) ? value[key] : undefined, item); }
function motamiiRenderDataView(id, type, config) {
  const host = document.getElementById(id);
  if (!host) return;
  const items = Array.isArray(motamiiLists[config.sourceList]) ? motamiiLists[config.sourceList].slice(0, 1000) : [];
  const section = document.createElement("section");
  section.className = "motamii-data-view";
  if (config.title) { const title = document.createElement("h3"); title.className = "motamii-data-title"; title.textContent = config.title; section.append(title); }
  if (!items.length) { const empty = document.createElement("p"); empty.className = "motamii-data-empty"; empty.textContent = config.emptyMessage || "Aucune donnée à afficher."; section.append(empty); host.replaceChildren(section); return; }
  if (type === "data-table") {
    const scroll = document.createElement("div"); scroll.className = "motamii-table-scroll";
    const table = document.createElement("table"); table.className = "motamii-data-table";
    const thead = document.createElement("thead"); const header = document.createElement("tr");
    config.fields.forEach((field) => { const th = document.createElement("th"); th.scope = "col"; th.textContent = field.label; header.append(th); });
    thead.append(header);
    const tbody = document.createElement("tbody");
    items.forEach((item) => { const row = document.createElement("tr"); config.fields.forEach((field) => { const cell = document.createElement("td"); cell.textContent = String(motamiiDataValue(item, field.path) ?? ""); row.append(cell); }); tbody.append(row); });
    table.append(thead, tbody); scroll.append(table); section.append(scroll);
  } else {
    const grid = document.createElement("div"); grid.className = "motamii-data-grid";
    items.forEach((item) => {
      const card = document.createElement("article"); card.className = "motamii-data-card";
      const imageValue = config.imageField ? String(motamiiDataValue(item, config.imageField) || "") : "";
      if (/^https?:\/\//i.test(imageValue) || /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(imageValue)) { const image = document.createElement("img"); image.loading = "lazy"; image.src = imageValue; image.alt = ""; card.append(image); }
      const content = document.createElement("div"); content.className = "motamii-data-card-content";
      const heading = document.createElement("h4"); heading.textContent = String(motamiiDataValue(item, config.titleField) ?? "Sans titre"); content.append(heading);
      if (config.descriptionField) { const description = motamiiDataValue(item, config.descriptionField); if (description != null && description !== "") { const paragraph = document.createElement("p"); paragraph.textContent = String(description); content.append(paragraph); } }
      config.fields.forEach((field) => { const line = document.createElement("div"); line.className = "motamii-card-field"; const label = document.createElement("span"); label.textContent = field.label; const value = document.createElement("b"); value.textContent = String(motamiiDataValue(item, field.path) ?? ""); line.append(label, value); content.append(line); });
      card.append(content); grid.append(card);
    });
    section.append(grid);
  }
  host.replaceChildren(section);
}
`;
}
