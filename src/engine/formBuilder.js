const TYPES = new Set(["text", "email", "number", "tel", "url", "textarea", "select", "checkbox"]);
export function parseFormFields(source = "") {
  const lines = String(source || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (lines.length > 30) throw new Error("Un formulaire est limité à 30 champs.");
  return lines.map((line, index) => {
    const parts = line.split("|").map((part) => part.trim());
    const [name, label, rawType = "text", rawRequired = "false", placeholder = "", options = ""] = parts;
    const type = rawType.toLowerCase();
    if (!/^[\p{L}_][\p{L}\p{N}_-]{0,49}$/u.test(name || "")) throw new Error("Nom de champ invalide à la ligne " + (index + 1) + ".");
    if (!label || label.length > 100 || !TYPES.has(type)) throw new Error("Libellé ou type invalide à la ligne " + (index + 1) + ".");
    const required = ["true", "oui", "1"].includes(rawRequired.toLowerCase());
    const choices = type === "select" ? options.split(";").map((item) => item.trim()).filter(Boolean).slice(0, 30) : [];
    if (type === "select" && !choices.length) throw new Error("Ajoute au moins une option au champ " + label + ".");
    return { name, label, type, required, placeholder: placeholder.slice(0, 160), options: choices };
  });
}
export function validateFormBlock(block = {}) {
  const fields = parseFormFields(block.fields || "");
  if (!String(block.title || "").trim()) throw new Error("Le formulaire doit avoir un titre.");
  if (String(block.title).length > 120) throw new Error("Le titre du formulaire est trop long.");
  return { title: String(block.title), fields, submitLabel: String(block.submitLabel || "Envoyer").slice(0, 60), successMessage: String(block.successMessage || "Merci, votre réponse a été enregistrée.").slice(0, 300) };
}
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
export function renderFormHtml(block, id = "motamii-form") {
  const config = validateFormBlock(block);
  const fields = config.fields.map((field) => {
    const required = field.required ? " required" : "";
    const label = '<label class="motamii-form-label" for="' + esc(id + "-" + field.name) + '">' + esc(field.label) + (field.required ? ' <span aria-hidden="true">*</span>' : "") + "</label>";
    const common = ' id="' + esc(id + "-" + field.name) + '" name="' + esc(field.name) + '"' + required + ' placeholder="' + esc(field.placeholder) + '"';
    if (field.type === "textarea") return '<div class="motamii-form-field">' + label + '<textarea' + common + '></textarea></div>';
    if (field.type === "select") return '<div class="motamii-form-field">' + label + '<select' + common + '>' + field.options.map((option) => '<option value="' + esc(option) + '">' + esc(option) + "</option>").join("") + "</select></div>";
    if (field.type === "checkbox") return '<div class="motamii-form-field motamii-form-check"><input type="checkbox"' + common + '><span>' + esc(field.label) + (field.required ? " *" : "") + "</span></div>";
    return '<div class="motamii-form-field">' + label + '<input type="' + esc(field.type) + '"' + common + (field.type === "number" ? ' step="any"' : "") + "></div>";
  }).join("");
  return '<section class="motamii-form-view"><h2>' + esc(config.title) + '</h2><form class="motamii-form" data-motamii-form="' + esc(id) + '">' + fields + '<button class="motamii-form-submit" type="submit">' + esc(config.submitLabel) + '</button><p class="motamii-form-status" aria-live="polite"></p></form></section>';
}
