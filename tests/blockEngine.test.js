import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {
  generateWebProject,
  parseProject,
  serializeProject,
  validateBlocks,
} from "../src/engine/blockEngine.js";

test("validates the blocks currently supported by the web generator", () => {
  const result = validateBlocks([
    { type: "heading", value: "Bonjour" },
    { type: "button", value: "Continuer", action: "OK" },
  ]);
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
});

test("rejects unsafe or invalid image URLs", () => {
  const result = validateBlocks([{ type: "image", value: "javascript:alert(1)" }]);
  assert.equal(result.valid, false);
  assert.match(result.errors[0], /HTTP\(S\)/);
});

test("generates separate HTML, CSS and JavaScript files", () => {
  const result = generateWebProject({
    name: "Démo Motamii",
    blocks: [
      { type: "heading", value: "<script>alert(1)</script>" },
      { type: "button", value: "Clique", action: "Bonjour" },
      { type: "variable", value: "score total", initial: "12" },
    ],
  });
  assert.match(result.files["index.html"], /&lt;script&gt;/);
  assert.match(result.files["index.html"], /styles\.css/);
  assert.match(result.files["main.js"], /addEventListener/);
  assert.match(result.files["main.js"], /motamiiVars\["score total"\]/);
  assert.match(result.files["styles.css"], /motamii-button/);
});

test("reports unsupported cloud and multiplayer blocks instead of pretending they work", () => {
  const result = validateBlocks([{ type: "multiplayer", value: "room-1" }]);
  assert.equal(result.valid, true);
  assert.equal(result.warnings.length, 1);
});

test("serializes and restores a Motamii project", () => {
  const project = { name: "Essai", type: "site", blocks: [{ id: 1, type: "text", value: "Salut" }] };
  assert.deepEqual(parseProject(serializeProject(project)), {
    format: "motamii-project",
    version: 1,
    ...project,
  });
});

test("warns when web blocks export placeholders instead of executable behavior", () => {
  const result = validateBlocks([
    { type: "click", value: "submit" },
    { type: "load", value: "ready" },
    { type: "navigate", value: "https://example.com" },
  ]);
  assert.equal(result.valid, true);
  assert.equal(result.warnings.length, 3);
});

test("exports nested conditions and repeat loops as executable JavaScript", () => {
  const result = generateWebProject({
    blocks: [
      { type: "variable", value: "score", initial: "2" },
      {
        type: "condition",
        value: "score > 0",
        then: [{
          type: "repeat",
          value: "3",
          body: [{ type: "text", value: "Gagné" }],
        }],
        else: [{ type: "text", value: "Perdu" }],
      },
    ],
  });
  const js = result.files["main.js"];
  assert.match(js, /if \(motamiiVars\["score"\] > 0\)/);
  assert.match(js, /for \(let motamiiLoop_/);
  assert.match(js, /node\.textContent = "Gagné"/);
  assert.match(js, /node\.textContent = "Perdu"/);
  assert.doesNotMatch(js, /Condition à configurer|Bloc attendre/);
});

test("validates nested blocks and reports unsupported nested extensions", () => {
  const result = validateBlocks([{
    type: "condition",
    value: "score > 0",
    then: [{ type: "multiplayer", value: "room" }],
  }]);
  assert.equal(result.valid, true);
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /ALORS/);
});

test("rejects malformed nested conditions rather than exporting a placeholder", () => {
  const result = validateBlocks([{
    type: "condition",
    value: "score + 1",
    then: [{ type: "text", value: "OK" }],
  }]);
  assert.equal(result.valid, false);
  assert.match(result.errors[0], /condition invalide/);
});

test("exports wait blocks as asynchronous delays without warnings", () => {
  const result = generateWebProject({ blocks: [{ type: "wait", value: "1" }] });
  assert.equal(result.validation.warnings.length, 0);
  assert.match(result.files["main.js"], /setTimeout\(resolve, 1000\)/);
});

test("warns when visual controls are nested where the generator cannot render them", () => {
  const result = validateBlocks([{
    type: "condition",
    value: "score > 0",
    then: [{ type: "button", value: "Continuer" }],
  }]);
  assert.equal(result.valid, true);
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /bloc visuel/);
});


test("web generator embeds images from data URLs and safe relative paths", () => {
  const dataImage = "data:image/png;base64,AAAA";
  const dataResult = generateWebProject({ blocks: [
    { type: "image", value: dataImage, alt: "Importée" },
    { type: "image", value: "assets/photo.webp", alt: "Photo locale" },
  ] });
  assert.match(dataResult.files["index.html"], /data:image\/png;base64,AAAA/);
  assert.match(dataResult.files["index.html"], /assets\/photo\.webp/);
  assert.equal(validateBlocks([{ type: "image", value: "../secret.png" }]).valid, false);
  assert.equal(validateBlocks([{ type: "image", value: "javascript:alert(1)" }]).valid, false);
});

test("web generator renders video and exports named playback controls", () => {
  const result = generateWebProject({ blocks: [
    { type: "video-play", name: "intro", src: "media/intro.mp4", volume: 0.8, loop: true, controls: true },
    { type: "video-pause", name: "intro" },
    { type: "video-resume", name: "intro" },
    { type: "video-volume", name: "intro", volume: 0.4 },
    { type: "video-stop", name: "intro" },
  ] });
  const html = result.files["index.html"];
  const js = result.files["main.js"];
  assert.match(html, /<video/);
  assert.match(html, /data-motamii-video="intro"/);
  assert.match(html, /media\/intro\.mp4/);
  assert.match(html, /controls/);
  assert.match(html, /loop/);
  assert.match(js, /player\.pause\(\)/);
  assert.match(js, /player\.currentTime = 0/);
  assert.match(js, /player\.volume = 0\.4/);
  assert.match(js, /player\.play\(\)/);
  assert.equal(result.validation.warnings.length, 0);
});

test("web generator rejects unsafe video URLs and invalid volume", () => {
  assert.equal(validateBlocks([{ type: "video-play", src: "javascript:alert(1)" }]).valid, false);
  assert.equal(validateBlocks([{ type: "video-play", src: "../private.mp4" }]).valid, false);
  assert.equal(validateBlocks([{ type: "video-play", src: "clip.mp4", volume: 2 }]).valid, false);
  assert.equal(validateBlocks([{ type: "video-volume", volume: -0.1 }]).valid, false);
});


test("web generator exports API fetch requests and safe JSON path extraction", () => {
  const result = generateWebProject({ blocks: [
    { type: "api-request", url: "https://api.example.test/items", method: "POST", headers: '{"Content-Type":"application/json"}', body: '{"name":"test"}', responseVariable: "payload", statusVariable: "httpStatus", errorVariable: "requestError" },
    { type: "api-json-value", sourceVariable: "payload", path: "data.item.name", targetVariable: "itemName" },
  ] });
  const js = result.files["main.js"];
  assert.match(js, /fetch\("https:\/\/api\.example\.test\/items"/);
  assert.match(js, /method: "POST"/);
  assert.match(js, /motamiiVars\["payload"\]/);
  assert.match(js, /motamiiVars\["httpStatus"\]/);
  assert.match(js, /motamiiVars\["requestError"\]/);
  assert.match(js, /\["data","item","name"\]/);
  assert.doesNotThrow(() => new vm.Script(js));
  assert.equal(result.validation.warnings.length, 0);
});

test("web generator rejects secret API headers, unsafe URLs and invalid JSON paths", () => {
  assert.equal(validateBlocks([{ type: "api-request", url: "javascript:alert(1)", responseVariable: "data" }]).valid, false);
  assert.equal(validateBlocks([{ type: "api-request", url: "https://api.example.test", headers: '{"Authorization":"Bearer x"}', responseVariable: "data" }]).valid, false);
  assert.equal(validateBlocks([{ type: "api-json-value", sourceVariable: "data", path: "constructor.prototype", targetVariable: "value" }]).valid, false);
});


test("exports safe navigation, scrolling, URL variables and encoded links", () => {
  const result = generateWebProject({ blocks: [
    { type: "scroll-page", destination: "bottom", behavior: "smooth" },
    { type: "scroll-page", destination: "position", y: "240", behavior: "instant" },
    { type: "scroll-to-element", elementId: "contact", align: "center" },
    { type: "open-url", url: "https://example.com/path", target: "blank" },
    { type: "navigate-url", url: "https://example.org" },
    { type: "get-current-url", targetVariable: "currentUrl" },
    { type: "get-url-parameter", parameter: "id", targetVariable: "pageId" },
    { type: "create-link", url: "https://example.com/?a=1&b=2", text: '<Voir "ici">', target: "blank" },
  ] });
  const html = result.files["index.html"], js = result.files["main.js"];
  assert.match(html, /target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /&lt;Voir &quot;ici&quot;&gt;/);
  assert.match(html, /a=1&amp;b=2/);
  assert.match(js, /window\.scrollTo/);
  assert.match(js, /scrollIntoView/);
  assert.match(js, /window\.open/);
  assert.match(js, /window\.location\.assign/);
  assert.match(js, /window\.location\.href/);
  assert.match(js, /URLSearchParams/);
  assert.doesNotThrow(() => new vm.Script(js.replace('document.addEventListener("DOMContentLoaded", async () => {', 'async function motamiiTest() {').replace(/\}\);\s*$/, '}')));
});

test("rejects unsafe navigation protocols and malformed scroll targets", () => {
  for (const type of ["open-url", "navigate-url", "create-link"]) {
    assert.equal(validateBlocks([{ type, url: "javascript:alert(1)", text: "lien" }]).valid, false);
  }
  assert.equal(validateBlocks([{ type: "scroll-to-element", elementId: "bad id" }]).valid, false);
});

test("exports integrated text and numeric input fields into standalone web apps", () => {
  const result = generateWebProject({ blocks: [
    { type: "text-input", value: "pseudo", prompt: "Quel est ton pseudo ?", inputKind: "text" },
    { type: "text-input", value: "age", prompt: "Quel âge as-tu ?", inputKind: "number" },
  ] });
  const js = result.files["main.js"], css = result.files["styles.css"];
  assert.match(js, /function motamiiInput\(prompt, kind = "text"\)/);
  assert.match(js, /field\.inputMode = kind === "number" \? "decimal" : "text"/);
  assert.match(js, /motamiiVars\["pseudo"\] = answer/);
  assert.match(js, /motamiiVars\["age"\] = answer/);
  assert.match(js, /finish\(kind === "number" \? Number\(value\) : value\)/);
  assert.match(js, /cancel\.addEventListener/);
  assert.match(css, /motamii-input-dialog/);
  assert.doesNotThrow(() => new vm.Script(js));
  assert.equal(result.validation.warnings.length, 0);
});

test("rejects invalid text-input variable names and input modes", () => {
  assert.equal(validateBlocks([{ type: "text-input", value: "", inputKind: "text" }]).valid, false);
  assert.equal(validateBlocks([{ type: "text-input", value: "answer", inputKind: "password" }]).valid, true);
  assert.equal(validateBlocks([{ type: "text-input", value: "answer", inputKind: "unknown" }]).valid, false);
});

test("exports local media selection, file validation and media preview", () => {
  const result = generateWebProject({ blocks: [
    { type: "media-input", value: "photo", mediaKind: "image" },
    { type: "media-input", value: "clip", mediaKind: "video" },
  ] });
  const js = result.files["main.js"], css = result.files["styles.css"];
  assert.match(js, /function motamiiSelectMedia\(kind = "all"\)/);
  assert.match(js, /picker\.accept = kind === "all" \? "image\/\*,audio\/\*,video\/\*"/);
  assert.match(js, /motamiiVars\["photo"\] = media\.dataUrl/);
  assert.match(js, /motamiiRenderMedia\(media\)/);
  assert.match(js, /file\.size > 10 \* 1024 \* 1024/);
  assert.match(css, /motamii-media-item/);
  assert.doesNotThrow(() => new vm.Script(js));
  assert.equal(result.validation.warnings.length, 0);
});

test("rejects invalid media input variable names and media kinds", () => {
  assert.equal(validateBlocks([{ type: "media-input", value: "", mediaKind: "image" }]).valid, false);
  assert.equal(validateBlocks([{ type: "media-input", value: "asset", mediaKind: "document" }]).valid, false);
});


test("exports data lists into responsive tables and cards using safe DOM text", () => {
  const result = generateWebProject({ blocks: [
    { type: "list-create", value: "users" },
    { type: "list-add", value: "users", item: "Ada" },
    { type: "api-request", url: "https://api.example.test/users", method: "GET", headers: "{}", responseVariable: "payload", statusVariable: "status", errorVariable: "error" },
    { type: "api-json-to-list", sourceVariable: "payload", path: "data.users", targetList: "users" },
    { type: "data-table", sourceList: "users", title: "Utilisateurs", fields: "name=Nom,email=E-mail", emptyMessage: "Aucun résultat" },
    { type: "data-cards", sourceList: "users", title: "Cartes", fields: "email=E-mail", titleField: "name", descriptionField: "email", imageField: "avatar" },
  ] });
  const html = result.files["index.html"], js = result.files["main.js"], css = result.files["styles.css"];
  assert.match(html, /motamii-data-mount/);
  assert.match(js, /const motamiiLists = Object\.create\(null\)/);
  assert.match(js, /motamiiLists\["users"\]/);
  assert.match(js, /motamiiRenderDataView\("motamii-block-5", "data-table"/);
  assert.match(js, /motamiiRenderDataView\("motamii-block-6", "data-cards"/);
  assert.match(js, /textContent/);
  assert.match(js, /data:image/);
  assert.match(css, /motamii-data-grid/);
  assert.doesNotThrow(() => new vm.Script(js));
  assert.equal(result.validation.warnings.length, 0);
});

test("rejects unsafe data view fields and invalid list sources", () => {
  assert.equal(validateBlocks([{ type: "data-table", sourceList: "bad name", fields: "name=Nom" }]).valid, false);
  assert.equal(validateBlocks([{ type: "data-cards", sourceList: "items", fields: "__proto__.x=Champ" }]).valid, false);
  assert.equal(validateBlocks([{ type: "api-json-to-list", sourceVariable: "payload", targetList: "items", path: "constructor.prototype" }]).valid, false);
});

test("exports accessible forms with safe field markup and submit handling", () => {
  const result = generateWebProject({ blocks: [
    { type: "form-view", title: "Contact", fields: "name|Nom|text|true|Votre nom\nemail|E-mail|email|true\nmessage|Message|textarea|false", submitLabel: "Envoyer", successMessage: "Merci !" },
  ] });
  const html = result.files["index.html"];
  const js = result.files["main.js"];
  assert.match(html, /motamii-form-view/);
  assert.match(html, /type="email"/);
  assert.match(html, /name="message"/);
  assert.match(js, /motamii:submit/);
  assert.match(js, /Merci !/);
  assert.doesNotThrow(() => new vm.Script(js));
  assert.equal(result.validation.warnings.length, 0);
});

test("rejects invalid form definitions during web export", () => {
  assert.equal(validateBlocks([{ type: "form-view", title: "", fields: "name|Nom|text" }]).valid, false);
  assert.equal(validateBlocks([{ type: "form-view", title: "Contact", fields: "role|Rôle|select" }]).valid, false);
});

test("recognizes authentication blocks as supported by the standalone web generator", () => {
  const result = validateBlocks([{ type: "auth-require-user", then: [{ type: "text", value: "Privé" }] }]);
  assert.equal(result.valid, true);
  assert.equal(result.warnings.some((warning) => /auth-require-user/.test(warning)), false);
});

test("exports Supabase sign-in, session refresh and authenticated branches", () => {
  const result = generateWebProject({
    name: "Auth export",
    authConfig: { provider: "supabase", endpoint: "https://demo.supabase.co", publicKey: "sb_publishable_demo_key" },
    blocks: [
      { type: "variable", value: "email", initial: "member@example.com" },
      { type: "text-input", value: "password", prompt: "Mot de passe", inputKind: "password" },
      { type: "auth-sign-in", email: "$email", password: "$password", userVariable: "user", statusVariable: "status" },
      { type: "auth-require-user", userVariable: "currentUser", then: [{ type: "text", value: "Espace privé" }], else: [{ type: "text", value: "Connexion requise" }] },
      { type: "auth-sign-out", statusVariable: "status" },
    ],
  });
  assert.match(result.files["main.js"], /auth\/v1\/token\?grant_type=password/);
  assert.match(result.files["main.js"], /grant_type=refresh_token/);
  assert.match(result.files["main.js"], /auth\/v1\/logout/);
  assert.match(result.files["main.js"], /Espace privé/);
  assert.match(result.files["main.js"], /Connexion requise/);
  assert.match(result.files["main.js"], /sb_publishable_demo_key/);
  assert.doesNotMatch(result.files["main.js"], /service_role/i);
  assert.doesNotMatch(result.files["main.js"], /temporary-test-value/);
  assert.match(result.files["main.js"], /field\.type = kind === "number" \? "number" : kind === "password" \? "password" : "text"/);
  assert.doesNotThrow(() => new vm.Script(result.files["main.js"]));
});

test("requires a public Supabase configuration before exporting authentication blocks", () => {
  assert.throws(() => generateWebProject({
    blocks: [{ type: "auth-get-profile", userVariable: "user", statusVariable: "status" }],
  }), /Configure Supabase Auth/);
  assert.throws(() => generateWebProject({
    authConfig: { provider: "supabase", endpoint: "https://demo.supabase.co", publicKey: "service_role_secret" },
    blocks: [{ type: "auth-get-profile", userVariable: "user", statusVariable: "status" }],
  }), /Configure Supabase Auth/);
});

test("exports profile editing, password recovery and email verification", () => {
  const result = generateWebProject({
    authConfig: { provider: "supabase", endpoint: "https://demo.supabase.co", publicKey: "sb_publishable_demo_key" },
    blocks: [
      { type: "variable", value: "email", initial: "member@example.com" },
      { type: "variable", value: "displayName", initial: "Member" },
      { type: "variable", value: "avatarUrl", initial: "https://cdn.example.com/avatar.png" },
      { type: "auth-update-profile", displayName: "$displayName", avatarUrl: "$avatarUrl", statusVariable: "profileStatus" },
      { type: "auth-reset-password", email: "$email", statusVariable: "resetStatus" },
      { type: "auth-resend-verification", email: "$email", statusVariable: "verifyStatus" },
    ],
  });
  const js = result.files["main.js"];
  assert.match(js, /auth\/v1\/user/);
  assert.match(js, /auth\/v1\/recover/);
  assert.match(result.files["index.html"], /motamii-recovery-root/);
  assert.ok(js.includes("auth/v1/verify"));
  assert.match(js, /handleRecoveryLink/);
  assert.match(js, /Choisir un nouveau mot de passe/);
  assert.match(js, /Confirmer le mot de passe/);
  assert.match(js, /redirect_to=/);
  assert.match(js, /type = "password"/);
  assert.match(js, /Les deux mots de passe ne correspondent pas/);
  assert.match(js, /auth\/v1\/resend/);
  assert.match(js, /handleEmailVerificationLink/);
  assert.match(js, /Adresse e-mail confirmée/);
  assert.match(js, /Vérification impossible/);
  assert.match(js, /token_hash: tokenHash/);
  assert.match(js, /type: "signup"/);
  assert.match(js, /profile-updated/);
  assert.match(js, /verification-email-sent/);
  assert.doesNotThrow(() => new vm.Script(js));
});

test("exports authenticated email changes and email-change verification callbacks", () => {
  const result = generateWebProject({
    authConfig: { provider: "supabase", endpoint: "https://demo.supabase.co", publicKey: "sb_publishable_demo_key" },
    blocks: [
      { type: "variable", value: "newEmail", initial: "new@example.com" },
      { type: "auth-update-email", email: "$newEmail", statusVariable: "emailStatus" },
    ],
  });
  const js = result.files["main.js"];
  assert.match(js, /auth\/v1\/user/);
  assert.match(js, /email-change-pending/);
  assert.match(js, /email_change/);
  assert.match(js, /Nouvelle adresse e-mail confirmée/);
  assert.doesNotThrow(() => new vm.Script(js));
  assert.equal(validateBlocks([{ type: "auth-update-email", email: "not-an-email" }]).valid, false);
});

test("exports all JSON helper blocks in web projects with safe nested paths", () => {
  const result = generateWebProject({ blocks: [
    { type: "variable", value: "apiResponse", initial: { records: [{ name: "Motamii" }], meta: { page: 1, total: 3 } } },
    { type: "api-json-value", sourceVariable: "apiResponse", path: "records[0].name", targetVariable: "firstName" },
    { type: "api-json-keys", sourceVariable: "apiResponse", path: "meta", targetList: "metaKeys" },
    { type: "api-json-to-list", sourceVariable: "apiResponse", path: "records", targetList: "records" },
    { type: "api-json-stringify", sourceVariable: "apiResponse", path: "meta", targetVariable: "metaText" },
    { type: "api-json-display", sourceVariable: "apiResponse", path: "records[0]" },
  ] });
  const js = result.files["main.js"];
  assert.match(js, /motamiiVars\["firstName"\]/);
  assert.match(js, /motamiiLists\["metaKeys"\]/);
  assert.match(js, /motamiiLists\["records"\]/);
  assert.match(js, /motamiiVars\["metaText"\]/);
  assert.match(js, /document\.createElement\('pre'\)/);
  assert.match(js, /records.*0.*name/);
  assert.doesNotThrow(() => new vm.Script(js));
  assert.equal(validateBlocks([
    { type: "api-json-keys", sourceVariable: "apiResponse", targetList: "keys", path: "meta" },
    { type: "api-json-stringify", sourceVariable: "apiResponse", targetVariable: "json", path: "meta" },
    { type: "api-json-display", sourceVariable: "apiResponse", path: "meta" },
  ]).valid, true);
});

test("rejects prototype-polluting paths in web JSON helpers", () => {
  assert.equal(validateBlocks([
    { type: "api-json-keys", sourceVariable: "data", targetList: "keys", path: "__proto__.constructor" },
  ]).valid, false);
});

test("exports a fictional non-routable phone number generator", () => {
  const result = generateWebProject({ blocks: [
    { type: "generate-phone-number", value: "phoneNumber" },
  ] });
  const js = result.files["main.js"];
  assert.match(js, /Array\.from\(\{ length: 9 \}/);
  assert.match(js, /\+999/);
  assert.match(js, /motamiiVars\["phoneNumber"\]/);
  assert.doesNotThrow(() => new vm.Script(js));
  assert.equal(validateBlocks([{ type: "generate-phone-number", value: "" }]).valid, false);
});

test("exports a non-deliverable example email address generator for web projects", () => {
  const result = generateWebProject({ blocks: [
    { type: "generate-email-address", value: "testEmail", prefix: "demo" },
  ] });
  const js = result.files["main.js"];
  assert.match(js, /@example\.invalid/);
  assert.match(js, /motamiiVars\["testEmail"\]/);
  assert.doesNotThrow(() => new vm.Script(js));
  assert.equal(validateBlocks([{ type: "generate-email-address", value: "" }]).valid, false);
});
