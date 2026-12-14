/**
 * Virtual Gun Safe interface.
 * Keep APP_BUILD in sync with sw.js.
 */
const APP_BUILD = "2026-12-14-v4";

const ui = {
  routeKey: "",
  renderedRoute: "",
  sheet: null,
  toast: null,
  toastSeq: 0,
  draft: null,
  formError: "",
  lookupResult: null,
  lookupBusy: false,
  pendingLookup: "",
  linkOpen: false,
  addedCount: 0,
  addMode: "new",
  pickSelected: {},
  selecting: false,
  selected: {},
  spareQuery: "",
  safeQuery: "",
  safeType: "",
  searchQuery: "",
  searchFilter: "all",
  sparePickQuery: "",
  destQuery: "",
  revealed: {},
  assignStatus: "planned",
  buildPartStatus: "planned",
  presetCategory: "",
  offline: false,
  updateReady: false,
  storageError: "",
  focusField: "",
  importState: null
};

let state = null;
let scrollY = 0;

const ICON = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 L8 12 L15 19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  safe: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  builds: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7 h14 M5 12 h14 M5 17 h9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  spares: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8 l8-4 8 4-8 4-8-4z M4 8 v8 l8 4 8-4 V8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="18" cy="12" r="1.6" fill="currentColor"/></svg>'
};

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

function safeSrc(url) {
  const s = String(url || "").trim();
  if (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(s)) return s;
  if (/^https?:\/\//i.test(s)) return s;
  return "";
}

function currentRoute() {
  const parts = (location.hash || "#/safe").replace(/^#/, "").split("/").filter(Boolean);
  const [a, b, c] = parts;
  if (!a || a === "safe") return { name: "safe" };
  if (a === "guns" && b === "new") return { name: "gun-form", id: null };
  if (a === "guns" && b && c === "edit") return { name: "gun-form", id: b };
  if (a === "guns" && b && c === "add") return { name: "add-parts", target: "gun", id: b };
  if (a === "guns" && b) return { name: "gun", id: b };
  if (a === "guns") return { name: "safe" };
  if (a === "builds" && (!b || b === "")) return { name: "builds" };
  if (a === "builds" && b === "new") return { name: "build-form", id: null };
  if (a === "builds" && b && c === "edit") return { name: "build-form", id: b };
  if (a === "builds" && b && c === "add") return { name: "add-parts", target: "build", id: b };
  if (a === "builds" && b) return { name: "build", id: b };
  if (a === "spares" && b === "add") return { name: "add-parts", target: "spare", id: null };
  if (a === "spares") return { name: "spares" };
  if (a === "parts" && b && c === "edit") return { name: "part-form", id: b };
  if (a === "parts" && b) return { name: "part", id: b };
  if (a === "more") return { name: "more" };
  return { name: "safe" };
}

function onRouteChange() {
  const key = location.hash || "#/safe";
  if (ui.routeKey === key) return;
  ui.routeKey = key;
  ui.draft = null;
  ui.formError = "";
  ui.lookupResult = null;
  ui.lookupBusy = false;
  ui.lookedUpUrl = "";
  ui.addedCount = 0;
  ui.addMode = "new";
  ui.pickSelected = {};
  ui.sparePickQuery = "";
  ui.buildPartStatus = "planned";
  ui.linkOpen = Boolean(ui.pendingLookup);
  if (ui.toast && !ui.toast.undo) ui.toast = null;
  if (!key.startsWith("#/spares")) {
    ui.selecting = false;
    ui.selected = {};
  }
  if (ui.sheet && ui.sheet.type !== "starter") ui.sheet = null;
}

function go(hash) {
  if ((location.hash || "#/safe") === hash) render();
  else location.hash = hash;
}

function saveStore() {
  return SafeStore.save(state).catch(() => {
    ui.storageError = "Couldn't save on this phone. Export a backup before you leave.";
    render();
  });
}

function commit(next) {
  state = next;
  return saveStore();
}

function flash(text, undo) {
  const id = ++ui.toastSeq;
  ui.toast = { id, text, undo: undo || null };
  setTimeout(() => {
    if (ui.toast && ui.toast.id === id) {
      ui.toast = null;
      render();
    }
  }, undo ? 7000 : 2400);
}

function ensureDraft(factory) {
  if (!ui.draft) ui.draft = factory();
  return ui.draft;
}

function syncDraft() {
  if (!ui.draft) return;
  document.querySelectorAll("input[data-field], textarea[data-field]").forEach((el) => {
    if (!(el.dataset.field in ui.draft)) return;
    if (typeof ui.draft[el.dataset.field] === "string") ui.draft[el.dataset.field] = el.value;
  });
}

function gunById(id) {
  return state.guns.find((gun) => gun.id === id) || null;
}

function buildById(id) {
  return state.builds.find((build) => build.id === id) || null;
}

function partById(id) {
  return state.parts.find((part) => part.id === id) || null;
}

function partHome(part) {
  if (!part) return "#/spares";
  if (part.location.kind === "gun") return `#/guns/${part.location.id}`;
  if (part.location.kind === "build") return `#/builds/${part.location.id}`;
  return "#/spares";
}

function targetInfo(kind, id) {
  if (kind === "spare") return { title: "Spare parts", href: "#/spares" };
  if (kind === "gun") {
    const gun = gunById(id);
    return gun ? { title: SafeLogic.gunTitle(gun), href: `#/guns/${id}` } : null;
  }
  const build = buildById(id);
  return build ? { title: build.name || "Untitled build", href: `#/builds/${id}` } : null;
}

function blankGunDraft() {
  return {
    make: "", model: "", type: "", caliber: "", barrelLength: "", serial: "",
    purchaseDate: "", purchasePrice: "", notes: "", photos: [], link: ""
  };
}

function gunToDraft(gun) {
  return {
    make: gun.make,
    model: gun.model,
    type: gun.type,
    caliber: gun.caliber,
    barrelLength: gun.barrelLength,
    serial: gun.serial,
    purchaseDate: gun.purchaseDate,
    purchasePrice: gun.purchasePrice == null ? "" : String(gun.purchasePrice),
    notes: gun.notes,
    photos: gun.photos.map((photo) => ({ id: photo.id, dataUrl: photo.dataUrl })),
    link: ""
  };
}

function blankPartDraft() {
  const category = ui.presetCategory || "";
  ui.presetCategory = "";
  return {
    name: "", brand: "", category, quantity: "1", price: "", platform: "",
    notes: "", link: "", photo: ""
  };
}

function partToDraft(part) {
  return {
    name: part.name,
    brand: part.brand,
    category: part.category,
    quantity: String(part.quantity || 1),
    price: part.price == null ? "" : String(part.price),
    platform: part.platform,
    notes: part.notes,
    link: part.link,
    photo: part.photo || ""
  };
}

function blankBuildDraft() {
  return { name: "", platform: "", notes: "", link: "" };
}

function selectedIds() {
  return Object.keys(ui.selected).filter((id) => ui.selected[id]);
}

function pickedIds() {
  return Object.keys(ui.pickSelected).filter((id) => ui.pickSelected[id]);
}

function visibleGuns() {
  const q = ui.safeQuery.trim().toLowerCase();
  return state.guns.filter((gun) => {
    if (ui.safeType && gun.type !== ui.safeType) return false;
    if (!q) return true;
    return [gun.make, gun.model, gun.caliber, gun.type, gun.barrelLength, gun.notes].join(" ").toLowerCase().includes(q);
  });
}

function visibleSpares() {
  const q = ui.spareQuery.trim().toLowerCase();
  return SafeLogic.partsFor(state, "spare").filter((part) => {
    if (!q) return true;
    return [part.name, part.brand, SafeLogic.categoryLabel(part.category), part.platform, part.notes].join(" ").toLowerCase().includes(q);
  });
}

function partLine(part) {
  const bits = [];
  if (part.brand) bits.push(part.brand);
  bits.push(SafeLogic.categoryLabel(part.category));
  if (part.quantity > 1) bits.push(`×${part.quantity}`);
  if (part.price != null) bits.push(SafeLogic.formatMoney(part.price));
  if (part.platform) bits.push(part.platform);
  return bits.filter(Boolean).join(" · ");
}

function costLine(costs) {
  if (!costs.count) return "No parts yet";
  if (!costs.total && costs.unpriced === costs.count) return `${costs.count} parts · prices not set`;
  return `${SafeLogic.formatMoney(costs.total)} total · ${SafeLogic.formatMoney(costs.spent)} spent · ${SafeLogic.formatMoney(costs.remaining)} left`;
}

function safeSummaryLine() {
  const sum = SafeLogic.summary(state);
  const bits = [
    `${sum.guns} gun${sum.guns === 1 ? "" : "s"}`,
    `${sum.attachments} on guns`
  ];
  bits.push(sum.hasPrice ? SafeLogic.formatMoney(sum.safeValue) : "No prices yet");
  return bits.join(" · ");
}

function spareStat() {
  const sum = SafeLogic.summary(state);
  const value = sum.spareValue ? SafeLogic.formatMoney(sum.spareValue) : "No prices yet";
  return `${sum.spareLines} lines · ${sum.spareQty} pcs · ${value}`;
}

function guessCategory(name) {
  const n = String(name || "").toLowerCase();
  if (n.includes("magnifier")) return "magnifier";
  if (n.includes("red dot") || n.includes("romeo") || n.includes("holosun") || n.includes("eotech") || n.includes("aimpoint")) return "red-dot";
  if (n.includes("scope") || n.includes("riflescope")) return "scope";
  if (n.includes("light")) return "light";
  if (n.includes("laser")) return "laser";
  if (n.includes("sling")) return "sling";
  if (n.includes("bipod")) return "bipod";
  if (n.includes("suppressor") || n.includes("silencer")) return "suppressor";
  if (n.includes("mount")) return "mount";
  if (n.includes("magazine") || n.includes("pmag")) return "magazine";
  return "";
}

function field(opts) {
  const value = ui.draft && ui.draft[opts.name] != null ? ui.draft[opts.name] : "";
  const form = opts.form ? ` form="${opts.form}"` : "";
  const suggest = opts.suggest ? ` data-suggest="${opts.suggest}"` : "";
  const attrs = opts.attrs || 'autocomplete="off"';
  const control = opts.multiline
    ? `<textarea data-field="${opts.name}"${form}${suggest} rows="${opts.rows || 3}" ${attrs}>${esc(value)}</textarea>`
    : `<input data-field="${opts.name}"${form}${suggest} value="${esc(value)}" ${attrs}>`;
  return `<label class="field"><span>${esc(opts.label)}</span>${control}<div class="suggest"></div></label>`;
}

function chips(items, selected, action) {
  return `<div class="chips">${items.map((item) => {
    const on = selected === item.id;
    return `<button type="button" class="chip${on ? " on" : ""}" data-action="${action}" data-value="${esc(item.id)}" aria-pressed="${on}">${esc(item.label)}</button>`;
  }).join("")}</div>`;
}

function statusSeg(selected, action, id) {
  return `<div class="seg" role="group" aria-label="Status">${SafeLogic.STATUSES.map((item) => {
    const on = selected === item.id;
    return `<button type="button" class="seg-btn ${item.id}${on ? " on" : ""}" data-action="${action}" data-status="${item.id}" data-id="${esc(id || "")}" aria-pressed="${on}">${item.label}</button>`;
  }).join("")}</div>`;
}

function suggestHtml(input) {
  const kind = input.dataset.suggest;
  const query = input.value || "";
  if (kind === "gun-model" || kind === "part-model") {
    const domain = kind === "gun-model" ? "gun" : "part";
    const make = domain === "gun" && ui.draft ? ui.draft.make : "";
    const models = SafeLogic.modelSuggestions(state, query, SafeCatalog, domain, make);
    if (!models.length) return "";
    return models.map((model) => {
      const sub = domain === "gun"
        ? [model.make, model.type, model.caliber, model.barrelLength ? SafeLogic.barrelLabel(model.barrelLength) : ""].filter(Boolean).join(" · ")
        : [model.make, model.category ? SafeLogic.categoryLabel(model.category) : ""].filter(Boolean).join(" · ");
      return `<button type="button" class="suggest-btn" data-action="use-model" data-domain="${esc(domain)}" data-make="${esc(model.make || "")}" data-model="${esc(model.label || "")}" data-type="${esc(model.type || "")}" data-caliber="${esc(model.caliber || "")}" data-barrel="${esc(model.barrelLength || "")}" data-category="${esc(model.category || "")}"><span>${esc(model.label || "")}</span>${sub ? `<small>${esc(sub)}</small>` : ""}</button>`;
    }).join("");
  }
  const map = { make: "make", caliber: "caliber", brand: "brand", platform: "platform", type: "type" };
  const list = SafeLogic.suggestionsFor(state, map[kind] || kind, query, SafeCatalog);
  if (!list.length) return "";
  return list.map((value) => `<button type="button" class="suggest-btn" data-action="use-value" data-field="${esc(input.dataset.field)}" data-value="${esc(value)}">${esc(value)}</button>`).join("");
}

function page(opts) {
  document.title = opts.title ? `${opts.title} · Gun Safe` : "Gun Safe";
  const offline = ui.offline ? '<span class="pill">Offline</span>' : "";
  const update = ui.updateReady
    ? '<div class="update"><span>Update ready</span><button type="button" class="btn btn-small btn-primary" data-action="reload-app">Reload</button></div>'
    : "";
  const error = ui.storageError ? `<p class="form-error">${esc(ui.storageError)}</p>` : "";
  const head = opts.head ? `<div class="screen-head">${opts.head}</div>` : "";
  return `<div class="frame${ui.sheet ? " locked" : ""}">
    ${update}
    <header class="top">
      ${opts.back ? `<a class="icon-btn" href="${esc(opts.back)}" aria-label="Back">${ICON.back}</a>` : ""}
      <div class="top-title"><h1>${esc(opts.title || "")}</h1>${offline}</div>
      <div class="top-actions">${opts.actions || ""}</div>
    </header>
    ${toastHtml()}
    ${head}
    <main class="main" ${opts.test ? `data-testid="${opts.test}"` : ""}>${error}${opts.body || ""}</main>
    ${opts.footer || ""}
    ${opts.hideTabs ? "" : tabs(opts.tab)}
    ${sheetHtml()}
  </div>`;
}

function tabs(active) {
  const items = [
    ["safe", "#/safe", "Safe", ICON.safe],
    ["builds", "#/builds", "Builds", ICON.builds],
    ["spares", "#/spares", "Spares", ICON.spares],
    ["more", "#/more", "More", ICON.more]
  ];
  return `<nav class="tabs" aria-label="Sections">${items.map(([id, href, label, icon]) => {
    const on = active === id;
    return `<a class="tab${on ? " on" : ""}" href="${href}" ${on ? 'aria-current="page"' : ""}>${icon}<span>${label}</span></a>`;
  }).join("")}</nav>`;
}

function toastHtml() {
  if (!ui.toast) return "";
  const undo = ui.toast.undo ? '<button type="button" data-action="undo">Undo</button>' : "";
  return `<div class="toast" role="status">${esc(ui.toast.text)}${undo}</div>`;
}

function sheetHtml() {
  if (!ui.sheet) return "";
  if (ui.sheet.type === "starter") return starterSheet();
  if (ui.sheet.type === "assign") return assignSheet(ui.sheet.ids || []);
  if (ui.sheet.type === "photo") {
    const src = safeSrc(ui.sheet.src);
    return `<div class="backdrop" data-action="close-sheet"></div><div class="sheet photo-sheet" role="dialog"><img alt="Saved photo" src="${esc(src)}"><button type="button" class="btn btn-ghost btn-block" data-action="close-sheet">Close</button></div>`;
  }
  if (ui.sheet.type === "confirm") return confirmSheet(ui.sheet);
  return "";
}

function starterSheet() {
  return `<div class="backdrop"></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="starter-title" data-testid="starter-sheet">
      <h2 id="starter-title">Load your known setup?</h2>
      <p>Tikka T3x Lite, Savage 110 Apex, CZ 457 Varmint, an 11.5" AR-15, the ARC6, and the Extar EP9, plus a 300 BLK home defense build.</p>
      <p class="hint">The Romeo 5, magnifier, and weapon light start as planned parts on that build. You can edit or delete any of it. Nothing is loaded until you tap below.</p>
      <button type="button" class="btn btn-primary btn-block" data-action="load-starter" data-testid="starter-load">Load setup</button>
      <button type="button" class="btn btn-ghost btn-block" data-action="skip-starter" data-testid="starter-skip">Start empty</button>
    </div>`;
}

function confirmSheet(sheet) {
  return `<div class="backdrop" data-action="close-sheet"></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
      <h2 id="confirm-title">${esc(sheet.title || "")}</h2>
      <p>${esc(sheet.body || "")}</p>
      <button type="button" class="btn ${sheet.danger ? "btn-danger" : "btn-primary"} btn-block" data-action="confirm-sheet">${esc(sheet.confirm || "Confirm")}</button>
      <button type="button" class="btn btn-ghost btn-block" data-action="close-sheet">Cancel</button>
    </div>`;
}

function assignSheet(ids) {
  const q = ui.destQuery.trim().toLowerCase();
  const guns = state.guns.filter((gun) => !q || `${SafeLogic.gunTitle(gun)} ${gun.caliber}`.toLowerCase().includes(q));
  const builds = state.builds.filter((build) => build.status !== "complete" && (!q || `${build.name} ${build.platform}`.toLowerCase().includes(q)));
  const gunRows = guns.map((gun) => destButton("gun", gun.id, SafeLogic.gunTitle(gun), SafeLogic.gunSubtitle(gun) || `${SafeLogic.partsFor(state, "gun", gun.id).length} on it`)).join("");
  const buildRows = builds.map((build) => destButton("build", build.id, build.name || "Untitled build", build.platform || "Build")).join("");
  return `<div class="backdrop" data-action="close-sheet"></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="assign-title" data-testid="assign-sheet">
      <div class="sheet-handle" aria-hidden="true"></div>
      <h2 id="assign-title">${ids.length === 1 ? "Move part" : `Assign ${ids.length} parts`}</h2>
      <p class="hint">Tap where they should go. A build uses the status you pick here.</p>
      ${statusSeg(ui.assignStatus, "assign-status")}
      <input class="filter" data-preserve="1" data-preserve-key="dest-filter" data-filter="dest" placeholder="Filter guns and builds" value="${esc(ui.destQuery)}" aria-label="Filter destinations">
      <h3>Guns</h3>
      <div class="list">${gunRows || '<p class="muted">No guns yet.</p>'}</div>
      <h3>Builds</h3>
      <div class="list">${buildRows || '<p class="muted">No active builds.</p>'}</div>
      <button type="button" class="btn btn-ghost btn-block" data-action="assign-to" data-kind="spare" data-id="">Spare parts</button>
    </div>`;
}

function destButton(kind, id, title, sub) {
  return `<button type="button" class="dest" data-action="assign-to" data-kind="${kind}" data-id="${esc(id)}"><span>${esc(title)}</span><small>${esc(sub)}</small></button>`;
}

function meter(costs) {
  if (!costs.total) return "";
  const pct = Math.max(0, Math.min(100, Math.round((costs.spent / costs.total) * 100)));
  return `<div class="meter" aria-hidden="true"><span style="width:${pct}%"></span></div>`;
}

function costBlock(parts) {
  const costs = SafeLogic.buildCosts(parts);
  if (!costs.count) return '<p class="hint">No parts on this build yet.</p>';
  const headline = costs.total ? SafeLogic.formatMoney(costs.total) : "No prices yet";
  const extra = costs.unpriced ? ` ${costs.unpriced} part${costs.unpriced === 1 ? "" : "s"} have no price.` : "";
  return `<div class="card stack">
    <p class="money">${esc(headline)} <span>total</span></p>
    <p class="muted">${esc(SafeLogic.formatMoney(costs.spent) || "$0.00")} spent · ${esc(SafeLogic.formatMoney(costs.remaining) || "$0.00")} left</p>
    ${meter(costs)}
    <p class="hint">Spent counts ordered and installed. Left is still planned.${esc(extra)}</p>
  </div>`;
}

function missing(message, href) {
  return page({
    title: "Missing",
    back: href,
    hideTabs: true,
    body: `<div class="empty"><p>${esc(message)}</p><a class="btn btn-primary" href="${esc(href)}">Go back</a></div>`
  });
}

function view() {
  const route = currentRoute();
  if (route.name === "safe") return renderSafe();
  if (route.name === "gun") return renderGun(route.id);
  if (route.name === "gun-form") return renderGunForm(route.id);
  if (route.name === "builds") return renderBuilds();
  if (route.name === "build") return renderBuild(route.id);
  if (route.name === "build-form") return renderBuildForm(route.id);
  if (route.name === "spares") return renderSpares();
  if (route.name === "add-parts") return renderAddParts(route.target, route.id);
  if (route.name === "part") return renderPart(route.id);
  if (route.name === "part-form") return renderPartForm(route.id);
  return renderMore();
}

function renderSafe() {
  const guns = visibleGuns();
  const types = [];
  state.guns.forEach((gun) => {
    if (gun.type && !types.includes(gun.type)) types.push(gun.type);
  });
  const typeChips = [`<button type="button" class="chip${ui.safeType ? "" : " on"}" data-action="safe-type" data-value="">All</button>`]
    .concat(types.map((type) => `<button type="button" class="chip${ui.safeType === type ? " on" : ""}" data-action="safe-type" data-value="${esc(type)}">${esc(type)}</button>`))
    .join("");
  const cards = guns.length
    ? guns.map(gunCard).join("")
    : `<div class="empty"><p>${state.guns.length ? "Nothing matches that filter." : "The safe is empty."}</p>${state.guns.length ? "" : '<a class="btn btn-primary" href="#/guns/new">Add a gun</a>'}</div>`;
  return page({
    tab: "safe",
    title: "Safe",
    test: "safe-screen",
    actions: '<a class="btn btn-primary btn-small" href="#/guns/new">Add</a>',
    head: `
      <p class="statline">${esc(safeSummaryLine())}</p>
      <input class="filter" data-preserve="1" data-preserve-key="safe-filter" data-filter="safe" placeholder="Filter the safe" value="${esc(ui.safeQuery)}" aria-label="Filter the safe">
      ${types.length ? `<div class="chips-scroll" role="group" aria-label="Gun type">${typeChips}</div>` : ""}`,
    body: `<div class="list">${cards}</div>`
  });
}

function gunCard(gun) {
  const parts = SafeLogic.partsFor(state, "gun", gun.id);
  const names = parts.slice(0, 3).map((part) => part.name).join(", ");
  const photo = gun.photos[0] && safeSrc(gun.photos[0].dataUrl);
  const thumb = photo
    ? `<img class="thumb" alt="" src="${esc(photo)}">`
    : `<span class="mono" aria-hidden="true">${esc((gun.make || gun.model || "?").slice(0, 1).toUpperCase())}</span>`;
  return `<a class="card card-link" href="#/guns/${esc(gun.id)}">${thumb}<span class="card-copy"><strong>${esc(SafeLogic.gunTitle(gun))}</strong><span class="muted">${esc(SafeLogic.gunSubtitle(gun) || "No details yet")}</span><span class="muted">${parts.length ? esc(names) : "No attachments"}</span></span></a>`;
}

function renderGun(id) {
  const gun = gunById(id);
  if (!gun) return missing("That gun isn't on this phone.", "#/safe");
  const parts = SafeLogic.partsFor(state, "gun", id);
  const photos = gun.photos.map((photo) => {
    const src = safeSrc(photo.dataUrl);
    if (!src) return "";
    return `<button type="button" class="photo-btn" data-action="open-photo" data-photo-id="${esc(photo.id)}" data-owner="${esc(gun.id)}"><img alt="Photo of ${esc(SafeLogic.gunTitle(gun))}" src="${esc(src)}"></button>`;
  }).join("");
  const rows = parts.map((part) => `<div class="card part-row">${partThumb(part)}<a class="card-copy" href="#/parts/${esc(part.id)}"><strong>${esc(part.name || "Untitled part")}</strong><span class="muted">${esc(partLine(part))}</span></a><button type="button" class="btn btn-small btn-ghost" data-action="open-move" data-id="${esc(part.id)}">Move</button></div>`).join("");
  return page({
    tab: "safe",
    title: SafeLogic.gunTitle(gun),
    back: "#/safe",
    test: "gun-screen",
    body: `<div class="column">
      ${photos ? `<div class="photo-row">${photos}</div>` : ""}
      <dl class="spec">
        <div><dt>Caliber</dt><dd>${esc(gun.caliber || "—")}</dd></div>
        <div><dt>Barrel</dt><dd>${esc(SafeLogic.barrelLabel(gun.barrelLength) || "—")}</dd></div>
        <div><dt>Type</dt><dd>${esc(gun.type || "—")}</dd></div>
        <div><dt>Paid</dt><dd>${gun.purchasePrice != null ? esc(SafeLogic.formatMoney(gun.purchasePrice)) : "—"}</dd></div>
      </dl>
      ${serialBlock(gun)}
      ${gun.purchaseDate ? `<p class="muted">Purchased ${esc(gun.purchaseDate)}</p>` : ""}
      ${gun.notes ? `<p class="notes">${esc(gun.notes)}</p>` : ""}
      <div class="section-head"><h2>On this gun</h2></div>
      ${parts.length ? `<div class="list">${rows}</div>` : '<p class="hint">Add parts straight onto this gun, or pick some that are already in Spare parts.</p>'}
      <div class="stack tight">
        <a class="btn btn-primary btn-block" href="#/guns/${esc(id)}/add">Add part</a>
        <a class="btn btn-ghost btn-block" href="#/guns/${esc(id)}/edit">Edit gun</a>
        <button type="button" class="btn btn-ghost btn-block" data-action="duplicate-gun" data-id="${esc(id)}">Duplicate</button>
        <button type="button" class="btn btn-danger btn-block" data-action="ask-delete-gun" data-id="${esc(id)}">Delete gun</button>
      </div>
    </div>`
  });
}

function serialBlock(gun) {
  if (!gun.serial) return '<p class="muted">No serial saved. It stays hidden on the list either way.</p>';
  const shown = state.settings.showSerials || ui.revealed[gun.id];
  const text = shown ? gun.serial : SafeLogic.maskSerial(gun.serial);
  const button = state.settings.showSerials
    ? ""
    : `<button type="button" class="btn btn-small btn-ghost" data-action="reveal-serial" data-id="${esc(gun.id)}">${shown ? "Hide" : "Show"}</button>`;
  return `<div class="serial"><div><span>Serial</span><strong>${esc(text)}</strong></div>${button}</div>`;
}

function renderGunForm(id) {
  const existing = id ? gunById(id) : null;
  if (id && !existing) return missing("That gun isn't on this phone.", "#/safe");
  const draft = ensureDraft(() => (existing ? gunToDraft(existing) : blankGunDraft()));
  const typeItems = SafeLogic.GUN_TYPES.map((type) => ({ id: type, label: type }));
  const caliberItems = SafeLogic.QUICK_CALIBERS.map((caliber) => ({ id: caliber, label: caliber }));
  const photos = (draft.photos || []).map((photo) => {
    const src = safeSrc(photo.dataUrl);
    if (!src) return "";
    return `<span class="photo-thumb"><img alt="" src="${esc(src)}"><button type="button" data-action="remove-photo" data-id="${esc(photo.id)}">Remove</button></span>`;
  }).join("");
  return page({
    title: existing ? "Edit gun" : "Add gun",
    back: existing ? `#/guns/${id}` : "#/safe",
    hideTabs: true,
    test: "gun-form",
    footer: `<form id="gun-form" data-action="save-gun"></form><div class="formbar"><button type="submit" form="gun-form" class="btn btn-primary btn-block">${existing ? "Save gun" : "Add gun"}</button></div>`,
    body: `<div class="stack column">
      ${linkBox()}
      ${ui.formError ? `<p class="form-error">${esc(ui.formError)}</p>` : ""}
      ${field({ name: "make", label: "Make", form: "gun-form", suggest: "make", attrs: 'autocomplete="off" autocapitalize="words"' })}
      ${field({ name: "model", label: "Model", form: "gun-form", suggest: "gun-model", attrs: 'autocomplete="off" autocapitalize="words"' })}
      <div class="field"><span>Type</span>${chips(typeItems, draft.type, "set-draft-type")}</div>
      ${field({ name: "type", label: "Type, if it isn't listed", form: "gun-form", suggest: "type" })}
      <div class="field"><span>Caliber</span>${chips(caliberItems, draft.caliber, "set-draft-caliber")}</div>
      ${field({ name: "caliber", label: "Caliber", form: "gun-form", suggest: "caliber" })}
      ${field({ name: "barrelLength", label: "Barrel length", form: "gun-form", attrs: 'inputmode="decimal" placeholder="22.4" autocomplete="off"' })}
      ${field({ name: "serial", label: "Serial, optional", form: "gun-form", attrs: 'autocomplete="off" autocapitalize="characters" spellcheck="false" autocorrect="off" data-lpignore="true"' })}
      <p class="hint">Serials stay masked on this phone unless you show them. They are included in a backup and in the insurance CSV.</p>
      <div class="row2">
        ${field({ name: "purchaseDate", label: "Purchase date", form: "gun-form", attrs: 'type="date" autocomplete="off"' })}
        ${field({ name: "purchasePrice", label: "Price", form: "gun-form", attrs: 'inputmode="decimal" placeholder="Optional" autocomplete="off"' })}
      </div>
      ${field({ name: "notes", label: "Notes", form: "gun-form", multiline: true })}
      <div class="field"><span>Photos</span><div class="photo-row">${photos}</div>
        <div class="row-actions">
          <button type="button" class="btn btn-ghost" data-action="open-camera">Camera</button>
          <button type="button" class="btn btn-ghost" data-action="open-library">Library</button>
        </div>
        <input id="camera-input" type="file" accept="image/*" capture="environment" data-action="pick-photos" hidden>
        <input id="library-input" type="file" accept="image/*" data-action="pick-photos" multiple hidden>
      </div>
    </div>`
  });
}

function renderBuilds() {
  const active = state.builds.filter((build) => build.status !== "complete");
  const done = state.builds.filter((build) => build.status === "complete");
  const body = state.builds.length
    ? `${active.length ? `<div class="list">${active.map(buildCard).join("")}</div>` : '<p class="hint">No builds in progress.</p>'}
       ${done.length ? `<h2 class="group">Completed</h2><div class="list">${done.map(buildCard).join("")}</div>` : ""}`
    : '<div class="empty"><p>No builds yet.</p><a class="btn btn-primary" href="#/builds/new">Start a build</a></div>';
  return page({
    tab: "builds",
    title: "Builds",
    test: "builds-screen",
    actions: '<a class="btn btn-primary btn-small" href="#/builds/new">Add</a>',
    body
  });
}

function buildCard(build) {
  const parts = SafeLogic.partsFor(state, "build", build.id);
  const costs = SafeLogic.buildCosts(parts);
  return `<a class="card card-link stack" href="#/builds/${esc(build.id)}"><span class="card-copy"><strong>${esc(build.name || "Untitled build")}</strong><span class="muted">${esc(build.platform || "No platform")}${build.status === "complete" ? " · Complete" : ""}</span><span class="muted">${esc(costLine(costs))}</span></span>${meter(costs)}</a>`;
}

function renderBuild(id) {
  const build = buildById(id);
  if (!build) return missing("That build isn't on this phone.", "#/builds");
  const parts = SafeLogic.partsFor(state, "build", id);
  const rows = parts.map((part) => `<div class="card stack"><div class="part-row">${partThumb(part)}<a class="card-copy" href="#/parts/${esc(part.id)}"><strong>${esc(part.name || "Untitled part")}</strong><span class="muted">${esc(partLine(part))}</span></a></div>${statusSeg(part.location.status, "set-status", part.id)}<button type="button" class="btn btn-small btn-ghost" data-action="open-move" data-id="${esc(part.id)}">Move</button></div>`).join("");
  const gunLink = build.convertedGunId && gunById(build.convertedGunId)
    ? `<a class="btn btn-ghost btn-block" href="#/guns/${esc(build.convertedGunId)}">Open the gun in the safe</a>`
    : "";
  const complete = build.status === "complete"
    ? gunLink
    : `<button type="button" class="btn btn-primary btn-block" data-action="ask-complete" data-id="${esc(id)}">Mark complete and add to safe</button>`;
  return page({
    tab: "builds",
    title: build.name || "Build",
    back: "#/builds",
    test: "build-screen",
    body: `<div class="stack column">
      <p class="muted">${esc(build.platform || "No platform yet")}</p>
      ${build.notes ? `<p class="notes">${esc(build.notes)}</p>` : ""}
      ${costBlock(parts)}
      <div class="section-head"><h2>Parts</h2></div>
      ${parts.length ? `<div class="list">${rows}</div>` : '<p class="hint">Add new parts here, or pull them from Spare parts.</p>'}
      <a class="btn btn-primary btn-block" href="#/builds/${esc(id)}/add">Add part</a>
      ${complete}
      <a class="btn btn-ghost btn-block" href="#/builds/${esc(id)}/edit">Edit build</a>
      <button type="button" class="btn btn-ghost btn-block" data-action="duplicate-build" data-id="${esc(id)}">Duplicate</button>
      <button type="button" class="btn btn-danger btn-block" data-action="ask-delete-build" data-id="${esc(id)}">Delete build</button>
    </div>`
  });
}

function renderBuildForm(id) {
  const existing = id ? buildById(id) : null;
  if (id && !existing) return missing("That build isn't on this phone.", "#/builds");
  ensureDraft(() => (existing
    ? { name: existing.name, platform: existing.platform, notes: existing.notes, link: "" }
    : blankBuildDraft()));
  return page({
    title: existing ? "Edit build" : "New build",
    back: existing ? `#/builds/${id}` : "#/builds",
    hideTabs: true,
    test: "build-form",
    footer: `<form id="build-form" data-action="save-build"></form><div class="formbar"><button type="submit" form="build-form" class="btn btn-primary btn-block">${existing ? "Save build" : "Create build"}</button></div>`,
    body: `<div class="stack column">
      ${linkBox()}
      ${ui.formError ? `<p class="form-error">${esc(ui.formError)}</p>` : ""}
      <p class="hint">A build does not need a base gun. Name it, then add parts one by one on the next screen.</p>
      ${field({ name: "name", label: "Name", form: "build-form", attrs: 'autocomplete="off" autocapitalize="words"' })}
      ${field({ name: "platform", label: "Platform", form: "build-form", suggest: "platform", attrs: 'autocomplete="off" autocapitalize="words" placeholder="AR-15"' })}
      ${field({ name: "notes", label: "Notes", form: "build-form", multiline: true })}
    </div>`
  });
}

function renderSpares() {
  if (ui.selecting) {
    const count = selectedIds().length;
    return page({
      tab: "spares",
      title: `${count} selected`,
      test: "spares-screen",
      hideTabs: true,
      actions: '<button type="button" class="btn btn-small btn-ghost" data-action="cancel-select">Cancel</button>',
      footer: `<div class="formbar"><button type="button" class="btn btn-primary btn-block" data-action="open-assign" ${count ? "" : "disabled"}>Assign to a gun or build</button></div>`,
      head: `<div class="row-actions"><button type="button" class="text-btn" data-action="select-shown">Select shown</button><button type="button" class="text-btn" data-action="select-none">Clear</button></div>`,
      body: spareList(true)
    });
  }
  const quick = SafeLogic.CATEGORIES.map((cat) => `<button type="button" class="chip" data-action="quick-add" data-category="${cat.id}">${esc(cat.label)}</button>`).join("");
  return page({
    tab: "spares",
    title: "Spare parts",
    test: "spares-screen",
    actions: '<button type="button" class="btn btn-small btn-ghost" data-action="start-select">Select</button><a class="btn btn-primary btn-small" href="#/spares/add">Add</a>',
    head: `
      <p class="statline">${esc(spareStat())}</p>
      <p class="hint">Add everything here first, then select a batch and assign it to one gun or build.</p>
      <input class="filter" data-preserve="1" data-preserve-key="spare-filter" data-filter="spare" placeholder="Filter spare parts" value="${esc(ui.spareQuery)}" aria-label="Filter spare parts">
      <p class="label">Quick add</p>
      <div class="chips-scroll" aria-label="Quick add by category">${quick}</div>`,
    body: spareList(false)
  });
}

function spareList(selecting) {
  const parts = visibleSpares();
  if (!parts.length) {
    if (ui.spareQuery) return '<p class="empty">Nothing matches that filter.</p>';
    return '<div class="empty"><p>Spare parts is empty.</p><p class="hint">This is the fast path: enter a pile of gear, then assign it later.</p><a class="btn btn-primary" href="#/spares/add">Add parts</a></div>';
  }
  return SafeLogic.CATEGORIES.map((cat) => {
    const items = parts.filter((part) => part.category === cat.id);
    if (!items.length) return "";
    return `<h2 class="group">${esc(cat.label)}</h2><div class="list">${items.map((part) => spareRow(part, selecting)).join("")}</div>`;
  }).join("");
}

function partThumb(part) {
  const src = safeSrc(part && part.photo);
  const letter = String((part && (part.name || part.brand)) || SafeLogic.categoryLabel(part && part.category) || "?").trim().slice(0, 1).toUpperCase() || "?";
  if (!src) return `<span class="mono" aria-hidden="true">${esc(letter)}</span>`;
  return `<img class="thumb" alt="" src="${esc(src)}" loading="lazy" decoding="async" data-letter="${esc(letter)}">`;
}

function spareRow(part, selecting) {
  if (selecting) {
    const on = Boolean(ui.selected[part.id]);
    return `<button type="button" class="card pick${on ? " on" : ""}" data-action="toggle-selected" data-id="${esc(part.id)}" aria-pressed="${on}"><span class="check${on ? " on" : ""}"></span>${partThumb(part)}<span class="card-copy"><strong>${esc(part.name || "Untitled part")}</strong><span class="muted">${esc(partLine(part))}</span></span></button>`;
  }
  return `<div class="card part-row">${partThumb(part)}<a class="card-copy" href="#/parts/${esc(part.id)}"><strong>${esc(part.name || "Untitled part")}</strong><span class="muted">${esc(partLine(part))}</span></a><button type="button" class="btn btn-small btn-ghost" data-action="open-move" data-id="${esc(part.id)}">Move</button></div>`;
}

function renderAddParts(kind, id) {
  const target = targetInfo(kind, id);
  if (!target) return missing("That item isn't on this phone.", "#/spares");
  const draft = ensureDraft(() => blankPartDraft());
  const status = kind === "build"
    ? `<div class="stack tight"><p class="label">Mark these parts</p>${statusSeg(ui.buildPartStatus, "build-part-status")}</div>`
    : "";
  const toggle = kind === "spare" ? "" : `<div class="seg" role="group" aria-label="How to add parts"><button type="button" class="seg-btn${ui.addMode !== "spares" ? " on" : ""}" data-action="add-mode" data-mode="new">New part</button><button type="button" class="seg-btn${ui.addMode === "spares" ? " on" : ""}" data-action="add-mode" data-mode="spares">From spares</button></div>`;
  if (kind !== "spare" && ui.addMode === "spares") {
    const count = pickedIds().length;
    return page({
      title: "Add parts",
      back: target.href,
      hideTabs: true,
      test: "add-part-screen",
      footer: `<div class="formbar"><button type="button" class="btn btn-primary btn-block" data-action="add-picked" ${count ? "" : "disabled"}>${count ? `Add ${count} to ${esc(target.title)}` : "Select spare parts"}</button><button type="button" class="btn btn-ghost btn-block" data-action="done-add">Done</button></div>`,
      body: `<div class="stack column">${toggle}${status}<p class="hint">These are already in Spare parts. Check the ones that belong on ${esc(target.title)}.</p>${sparePicker(target)}</div>`
    });
  }
  const counter = ui.addedCount
    ? `<p class="hint">Added ${ui.addedCount}${ui.addedCount === 1 ? ". Category and brand stay filled for the next one." : "."}</p>`
    : "";
  return page({
    title: kind === "spare" ? "Add spare parts" : "Add parts",
    back: target.href,
    hideTabs: true,
    test: "add-part-screen",
    footer: `<form id="part-form" data-action="save-part"></form><div class="formbar">${counter}<button type="submit" form="part-form" class="btn btn-primary btn-block">Save and add another</button><button type="button" class="btn btn-ghost btn-block" data-action="done-add">Done</button></div>`,
    body: `<div class="stack column">
      ${toggle}
      ${status}
      ${linkBox()}
      <p class="hint">${kind === "spare" ? "The form stays open so you can enter the next part." : `New parts go straight onto ${esc(target.title)}.`} Or pick a category and type a name.</p>
      ${ui.formError ? `<p class="form-error">${esc(ui.formError)}</p>` : ""}
      <div class="field"><span>Category</span>${chips(SafeLogic.CATEGORIES, draft.category, "set-draft-category")}</div>
      ${field({ name: "name", label: "Name", form: "part-form", suggest: "part-model", attrs: 'autocomplete="off" autocapitalize="words"' })}
      ${field({ name: "brand", label: "Brand", form: "part-form", suggest: "brand", attrs: 'autocomplete="off" autocapitalize="words"' })}
      <div class="row2">${qtyControl("part-form")}${field({ name: "price", label: "Price", form: "part-form", attrs: 'inputmode="decimal" placeholder="Optional" autocomplete="off"' })}</div>
      ${kind === "spare" ? field({ name: "platform", label: "Fits platform", form: "part-form", suggest: "platform", attrs: 'autocomplete="off" placeholder="AR-15, optional"' }) : ""}
      ${field({ name: "notes", label: "Notes", form: "part-form", attrs: 'autocomplete="off" placeholder="Optional"' })}
    </div>`
  });
}

function qtyControl(form) {
  return `<div class="field"><span>Quantity</span><div class="qty"><button type="button" data-action="draft-qty" data-dir="-1" aria-label="Decrease quantity">−</button><input data-field="quantity" form="${form}" inputmode="numeric" value="${esc(ui.draft.quantity)}" aria-label="Quantity"><button type="button" data-action="draft-qty" data-dir="1" aria-label="Increase quantity">+</button></div></div>`;
}

function linkBox() {
  return `<div class="link-box" data-testid="link-box">
    <label class="field"><span>Product link</span>
      <div class="link-row">
        <input data-field="link" data-autolookup="1" inputmode="url" enterkeyhint="search" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Paste a product link" value="${esc((ui.draft && ui.draft.link) || "")}">
        <button type="button" class="btn btn-primary" data-action="paste-link">Paste</button>
      </div>
    </label>
    <p class="hint">Paste a link and the name fills in. Only the link is looked up. Your inventory stays on this phone.</p>
    <button type="button" class="btn btn-ghost btn-block" data-action="lookup" ${ui.lookupBusy ? "disabled" : ""}>${ui.lookupBusy ? "Looking up…" : "Look up"}</button>
    ${lookupCard()}
  </div>`;
}

function lookupCard() {
  const result = ui.lookupResult;
  if (!result) return "";
  const img = result.imageUrl && safeSrc(result.imageUrl);
  const price = result.price != null ? SafeLogic.formatMoney(result.price) : "";
  const bits = [result.brand, price, result.asin ? `ASIN ${result.asin}` : ""].filter(Boolean);
  return `<div class="preview" data-testid="lookup-result">
    ${img ? `<img alt="" src="${esc(img)}" loading="lazy">` : ""}
    <div class="stack tight">
      <strong>${esc(result.name || "No name")}</strong>
      ${bits.length ? `<p class="muted">${esc(bits.join(" · "))}</p>` : ""}
      <p class="hint">${esc(result.message || "")}</p>
      <div class="row-actions">
        <button type="button" class="btn btn-small btn-primary" data-action="use-lookup">Use these details</button>
        <button type="button" class="btn btn-small btn-ghost" data-action="clear-lookup">Clear</button>
      </div>
    </div>
  </div>`;
}

function sparePicker() {
  const q = (ui.sparePickQuery || "").trim().toLowerCase();
  let parts = SafeLogic.partsFor(state, "spare");
  if (q) {
    parts = parts.filter((part) => [part.name, part.brand, SafeLogic.categoryLabel(part.category), part.platform].join(" ").toLowerCase().includes(q));
  }
  const rows = parts.map((part) => {
    const on = Boolean(ui.pickSelected[part.id]);
    return `<button type="button" class="card pick${on ? " on" : ""}" data-action="toggle-pick" data-id="${esc(part.id)}" aria-pressed="${on}"><span class="check${on ? " on" : ""}"></span>${partThumb(part)}<span class="card-copy"><strong>${esc(part.name || "Untitled part")}</strong><span class="muted">${esc(partLine(part))}</span></span></button>`;
  }).join("");
  return `<input class="filter" data-preserve="1" data-preserve-key="pick-filter" data-filter="pick" placeholder="Search spare parts" value="${esc(ui.sparePickQuery || "")}" aria-label="Search spare parts">
    <div class="row-actions"><button type="button" class="text-btn" data-action="pick-shown">Select shown</button><button type="button" class="text-btn" data-action="pick-none">Clear</button></div>
    <div class="list">${rows || '<p class="empty">Nothing in Spare parts matches. Switch to New part, or add spares first.</p>'}</div>`;
}

function renderPart(id) {
  const part = partById(id);
  if (!part) return missing("That part isn't on this phone.", "#/spares");
  const photo = safeSrc(part.photo);
  const history = part.history.slice().reverse().map((item) => `<li><span>${esc(item.text)}</span><time>${esc(formatWhen(item.at))}</time></li>`).join("");
  const where = SafeLogic.locationLabel(state, part.location);
  return page({
    tab: part.location.kind === "spare" ? "spares" : part.location.kind === "build" ? "builds" : "safe",
    title: part.name || "Part",
    back: partHome(part),
    test: "part-screen",
    body: `<div class="stack column">
      <p class="where">${esc(where)}</p>
      <p class="muted">${esc(partLine(part))}</p>
      ${part.location.kind === "build" ? statusSeg(part.location.status, "set-status", part.id) : ""}
      <div class="qty lg"><button type="button" data-action="qty-part" data-dir="-1" data-id="${esc(id)}" aria-label="Decrease quantity">−</button><strong>${esc(String(part.quantity || 1))}</strong><button type="button" data-action="qty-part" data-dir="1" data-id="${esc(id)}" aria-label="Increase quantity">+</button></div>
      ${photo ? `<button type="button" class="photo-btn hero-btn" data-action="open-photo" data-part="${esc(id)}"><img alt="" src="${esc(photo)}"></button>` : ""}
      ${part.notes ? `<p class="notes">${esc(part.notes)}</p>` : ""}
      ${part.link ? `<a class="btn btn-ghost btn-block" href="${esc(part.link)}" target="_blank" rel="noopener noreferrer">${esc(linkHost(part.link))}</a>` : ""}
      <button type="button" class="btn btn-primary btn-block" data-action="open-move" data-id="${esc(id)}">Move</button>
      <a class="btn btn-ghost btn-block" href="#/parts/${esc(id)}/edit">Edit</a>
      <button type="button" class="btn btn-ghost btn-block" data-action="duplicate-part" data-id="${esc(id)}">Duplicate into spares</button>
      ${history ? `<h2 class="group">Where it's been</h2><ol class="history">${history}</ol>` : ""}
      <button type="button" class="btn btn-danger btn-block" data-action="ask-delete-part" data-id="${esc(id)}">Delete part</button>
    </div>`
  });
}

function renderPartForm(id) {
  const part = partById(id);
  if (!part) return missing("That part isn't on this phone.", "#/spares");
  const draft = ensureDraft(() => partToDraft(part));
  const photo = safeSrc(draft.photo);
  return page({
    title: "Edit part",
    back: `#/parts/${id}`,
    hideTabs: true,
    test: "part-form",
    footer: `<form id="part-edit-form" data-action="save-part-edit"></form><div class="formbar"><button type="submit" form="part-edit-form" class="btn btn-primary btn-block">Save part</button></div>`,
    body: `<div class="stack column">
      ${linkBox()}
      ${ui.formError ? `<p class="form-error">${esc(ui.formError)}</p>` : ""}
      <div class="field"><span>Category</span>${chips(SafeLogic.CATEGORIES, draft.category, "set-draft-category")}</div>
      ${field({ name: "name", label: "Name", form: "part-edit-form", suggest: "part-model" })}
      ${field({ name: "brand", label: "Brand", form: "part-edit-form", suggest: "brand" })}
      <div class="row2">${qtyControl("part-edit-form")}${field({ name: "price", label: "Price", form: "part-edit-form", attrs: 'inputmode="decimal" placeholder="Optional" autocomplete="off"' })}</div>
      ${field({ name: "platform", label: "Fits platform", form: "part-edit-form", suggest: "platform" })}
      ${field({ name: "notes", label: "Notes", form: "part-edit-form", multiline: true })}
      <div class="field"><span>Photo</span>
        ${photo ? `<img class="hero" alt="" src="${esc(photo)}"><button type="button" class="btn btn-ghost" data-action="clear-part-photo">Remove photo</button>` : ""}
        <button type="button" class="btn btn-ghost" data-action="open-part-photo">Add photo</button>
        <input id="part-photo-input" type="file" accept="image/*" data-action="pick-part-photo" hidden>
      </div>
    </div>`
  });
}

function renderMore() {
  const q = ui.searchQuery.trim();
  const results = q ? SafeLogic.searchRecords(state, q, ui.searchFilter) : [];
  const filters = [
    ["all", "All"],
    ["guns", "Guns"],
    ["parts", "Parts"],
    ["builds", "Builds"]
  ].map(([id, label]) => `<button type="button" class="chip${ui.searchFilter === id ? " on" : ""}" data-action="search-filter" data-value="${id}">${label}</button>`).join("");
  const resultHtml = !q ? "" : results.length
    ? `<div class="list">${results.map(resultRow).join("")}</div>`
    : '<p class="empty">Nothing matches.</p>';
  const sum = SafeLogic.summary(state);
  return page({
    tab: "more",
    title: "More",
    test: "more-screen",
    head: `
      <input class="filter" data-preserve="1" data-preserve-key="global-search" data-filter="search" placeholder="Search guns, parts, and builds" value="${esc(ui.searchQuery)}" aria-label="Search everything">
      <div class="chips-scroll" role="group" aria-label="Search filter">${filters}</div>`,
    body: `<div class="stack column">
      ${resultHtml}
      <div class="card stack">
        <div class="kv"><span>Guns</span><strong>${sum.guns}</strong></div>
        <div class="kv"><span>On guns</span><strong>${sum.attachments}</strong></div>
        <div class="kv"><span>Spare parts</span><strong>${sum.spareQty}</strong></div>
        <div class="kv"><span>Active builds</span><strong>${sum.activeBuilds}</strong></div>
        <div class="kv"><span>Safe total</span><strong>${esc(sum.hasPrice ? SafeLogic.formatMoney(sum.safeValue) : "—")}</strong></div>
        <p class="hint">The total is purchase prices plus priced attachments and spare parts. Build budgets stay on each build.</p>
      </div>
      <button type="button" class="card toggle" data-action="toggle-serials" aria-pressed="${state.settings.showSerials}"><span>Show serial numbers</span><strong>${state.settings.showSerials ? "On" : "Off"}</strong></button>
      <button type="button" class="btn btn-ghost btn-block" data-action="ask-export-json">Export backup</button>
      <button type="button" class="btn btn-ghost btn-block" data-action="pick-import">Import backup</button>
      <input id="import-file" type="file" accept="application/json,.json" data-action="import-file" hidden>
      <button type="button" class="btn btn-ghost btn-block" data-action="ask-export-csv">Export insurance CSV</button>
      <button type="button" class="btn btn-ghost btn-block" data-action="ask-starter">Load known setup</button>
      <details class="card">
        <summary>Add to your home screen</summary>
        <p>iPhone: in Safari, tap Share, then Add to Home Screen. Open Gun Safe from the icon once while you are online.</p>
        <p>Android: in Chrome, use Install app or Add to Home screen. After that it opens offline. Sharing a product link into the installed app can fill the spare-parts form. On iPhone, paste the link instead.</p>
      </details>
      <div class="card stack">
        <p>Your inventory stays on this phone. There is no account. Serial numbers and photos are not uploaded.</p>
        <p class="hint">Looking up a product link sends only that link to microlink.io. If the lookup fails, the name is read from the link on this phone.</p>
      </div>
      <button type="button" class="btn btn-danger btn-block" data-action="ask-erase">Erase this phone</button>
      <p class="muted center">Version ${esc(APP_BUILD)}</p>
    </div>`
  });
}

function resultRow(hit) {
  const href = hit.kind === "gun" ? `#/guns/${hit.id}` : hit.kind === "build" ? `#/builds/${hit.id}` : `#/parts/${hit.id}`;
  let sub = hit.subtitle || "";
  if (hit.serialOnly && !state.settings.showSerials) sub = [sub, "Serial matches"].filter(Boolean).join(" · ");
  const kind = hit.kind === "gun" ? "Gun" : hit.kind === "build" ? "Build" : "Part";
  return `<a class="card card-link" href="${esc(href)}"><span class="card-copy"><span class="pill">${kind}</span><strong>${esc(hit.title)}</strong><span class="muted">${esc(sub)}</span></span></a>`;
}

function formatWhen(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function linkHost(link) {
  try {
    return new URL(link).hostname.replace(/^www\./, "");
  } catch (err) {
    return "Product link";
  }
}

function dateStamp() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function render() {
  const route = location.hash || "#/safe";
  const main = document.querySelector(".main");
  const active = document.activeElement;
  let focusRestore = null;
  if (active && active.dataset && active.dataset.preserve === "1") {
    focusRestore = {
      key: active.dataset.preserveKey,
      start: active.selectionStart,
      end: active.selectionEnd
    };
  }
  if (ui.renderedRoute === route && main) scrollY = main.scrollTop;
  else scrollY = 0;
  ui.renderedRoute = route;
  const root = document.getElementById("app");
  try {
    root.innerHTML = view();
  } catch (err) {
    console.error(err);
    root.innerHTML = '<div class="frame"><p class="boot">This screen hit a problem.</p><p class="boot"><a href="#/safe">Back to the safe</a></p></div>';
    return;
  }
  const next = document.querySelector(".main");
  if (next) next.scrollTop = scrollY;
  if (ui.focusField) {
    const el = document.querySelector(`[data-field="${CSS.escape(ui.focusField)}"]`);
    ui.focusField = "";
    if (el) el.focus();
  } else if (focusRestore) {
    const el = document.querySelector(`[data-preserve-key="${focusRestore.key}"]`);
    if (el) {
      el.focus();
      if (typeof el.setSelectionRange === "function" && focusRestore.start != null) {
        el.setSelectionRange(focusRestore.start, focusRestore.end);
      }
    }
  }
  if (ui.pendingLookup) {
    const url = ui.pendingLookup;
    ui.pendingLookup = "";
    if (ui.draft) ui.draft.link = url;
    ui.linkOpen = true;
    lookup(url);
  }
}

function locationForAdd(route) {
  if (route.target === "gun") return { kind: "gun", id: route.id, status: null };
  if (route.target === "build") return { kind: "build", id: route.id, status: ui.buildPartStatus || "planned" };
  return { kind: "spare", id: null, status: null };
}

function parsedPrice(raw) {
  if (!String(raw || "").trim()) return { ok: true, price: null };
  const price = SafeLogic.normalizePrice(raw);
  if (price == null) return { ok: false, price: null };
  return { ok: true, price };
}

function rememberPart(draft) {
  state = SafeLogic.remember(state, {
    brands: draft.brand,
    names: draft.name,
    platforms: draft.platform
  });
}

function saveNewPart() {
  const draft = ui.draft;
  if (!draft.category) {
    ui.formError = "Pick a category.";
    render();
    return;
  }
  if (!draft.name.trim()) {
    ui.formError = "Add a name.";
    ui.focusField = "name";
    render();
    return;
  }
  const price = parsedPrice(draft.price);
  if (!price.ok) {
    ui.formError = "Enter a price like 249, or leave it blank.";
    render();
    return;
  }
  let link = "";
  if (draft.link.trim()) {
    link = SafeLogic.extractUrl(draft.link);
    if (!link) {
      ui.formError = "That link doesn't look right.";
      render();
      return;
    }
  }
  const route = currentRoute();
  const result = SafeLogic.addPart(state, {
    name: draft.name,
    brand: draft.brand,
    category: draft.category,
    quantity: draft.quantity,
    price: price.price,
    platform: draft.platform,
    notes: draft.notes,
    link,
    photo: draft.photo,
    location: locationForAdd(route)
  });
  if (!result.id) {
    ui.formError = "That gun or build is no longer here.";
    render();
    return;
  }
  state = result.state;
  rememberPart(draft);
  saveStore();
  const category = draft.category;
  const brand = draft.brand;
  const platform = draft.platform;
  ui.addedCount += 1;
  ui.formError = "";
  ui.lookupResult = null;
  ui.lookedUpUrl = "";
  ui.draft = {
    name: "",
    brand,
    category,
    quantity: "1",
    price: "",
    platform,
    notes: "",
    link: "",
    photo: ""
  };
  ui.focusField = "name";
  render();
}

function saveGun() {
  const draft = ui.draft;
  if (!draft.make.trim() && !draft.model.trim()) {
    ui.formError = "Add a make or a model.";
    ui.focusField = "make";
    render();
    return;
  }
  const price = parsedPrice(draft.purchasePrice);
  if (!price.ok) {
    ui.formError = "Enter a price like 750, or leave it blank.";
    render();
    return;
  }
  const fields = {
    make: draft.make,
    model: draft.model,
    type: draft.type,
    caliber: draft.caliber,
    barrelLength: draft.barrelLength,
    serial: draft.serial,
    purchaseDate: draft.purchaseDate,
    purchasePrice: price.price,
    notes: draft.notes,
    photos: draft.photos
  };
  const route = currentRoute();
  const result = route.id ? SafeLogic.updateGun(state, route.id, fields) : SafeLogic.addGun(state, fields);
  state = SafeLogic.remember(result.state, {
    makes: fields.make,
    models: fields.model,
    calibers: fields.caliber,
    types: fields.type
  });
  saveStore();
  go(route.id ? `#/guns/${route.id}` : `#/guns/${result.id}`);
}

function saveBuild() {
  const draft = ui.draft;
  if (!draft.name.trim()) {
    ui.formError = "Add a name.";
    ui.focusField = "name";
    render();
    return;
  }
  const route = currentRoute();
  const fields = { name: draft.name, platform: draft.platform, notes: draft.notes };
  const result = route.id ? SafeLogic.updateBuild(state, route.id, fields) : SafeLogic.addBuild(state, fields);
  state = SafeLogic.remember(result.state, { platforms: fields.platform });
  saveStore();
  go(`#/builds/${route.id || result.id}`);
}

function savePartEdit() {
  const route = currentRoute();
  const draft = ui.draft;
  if (!draft.name.trim()) {
    ui.formError = "Add a name.";
    ui.focusField = "name";
    render();
    return;
  }
  const price = parsedPrice(draft.price);
  if (!price.ok) {
    ui.formError = "Enter a price like 249, or leave it blank.";
    render();
    return;
  }
  let link = "";
  if (draft.link.trim()) {
    link = SafeLogic.extractUrl(draft.link);
    if (!link) {
      ui.formError = "That link doesn't look right.";
      render();
      return;
    }
  }
  const result = SafeLogic.updatePart(state, route.id, {
    name: draft.name,
    brand: draft.brand,
    category: draft.category || "other",
    quantity: draft.quantity,
    price: price.price,
    platform: draft.platform,
    notes: draft.notes,
    link,
    photo: draft.photo
  });
  state = result.state;
  rememberPart(draft);
  saveStore();
  go(`#/parts/${route.id}`);
}

function applyMove(ids, kind, id) {
  const location = {
    kind,
    id: id || null,
    status: kind === "build" ? (ui.assignStatus || "planned") : null
  };
  const result = SafeLogic.moveParts(state, ids, location);
  ui.sheet = null;
  if (result.missing) {
    flash("That destination isn't on this phone anymore.");
    render();
    return;
  }
  if (!result.undo.length) {
    flash("Already there.");
    render();
    return;
  }
  state = result.state;
  saveStore();
  ui.selecting = false;
  ui.selected = {};
  ui.pickSelected = {};
  const label = SafeLogic.locationLabel(state, result.state.parts.find((part) => part.id === result.undo[0].id).location);
  flash(`Moved ${result.undo.length} to ${label}`, result.undo);
  render();
}

let linkTimer = 0;
let lookupSeq = 0;
let lookupAbort = null;

function readyProductUrl(value) {
  const url = SafeLogic.extractUrl(value || "");
  if (!url) return "";
  try {
    const host = new URL(url).hostname;
    if (!host.includes(".") || host.length < 4) return "";
  } catch (err) {
    return "";
  }
  return url;
}

function maybeAutoLookup(raw, immediate) {
  const url = readyProductUrl(raw);
  if (!url || url === ui.lookedUpUrl) return;
  clearTimeout(linkTimer);
  const run = () => {
    if (ui.draft) ui.draft.link = url;
    lookup(url);
  };
  if (immediate) run();
  else linkTimer = setTimeout(run, 700);
}

function fillEmpty(key, value) {
  if (!ui.draft || value == null || value === "") return;
  if (String(ui.draft[key] || "").trim()) return;
  ui.draft[key] = value;
}

function applyListing(result, overwrite) {
  if (!ui.draft || !result) return;
  const match = result.match || SafeLogic.matchListing(result.name, result.brand, SafeCatalog);
  const route = currentRoute();
  const set = (key, value) => {
    if (value == null || value === "") return;
    if (overwrite) ui.draft[key] = value;
    else fillEmpty(key, value);
  };
  if (route.name === "gun-form") {
    set("make", match.make);
    set("model", match.model || result.name);
    set("caliber", match.caliber);
    set("type", match.type);
    set("barrelLength", match.barrelLength);
    if (result.price != null && (overwrite || !String(ui.draft.purchasePrice || "").trim())) {
      ui.draft.purchasePrice = String(result.price);
    }
    if (result.imageUrl && (overwrite || !(ui.draft.photos || []).length)) {
      ui.draft.photos = [{ id: SafeLogic.createId("photo"), dataUrl: result.imageUrl }];
    }
    return;
  }
  if (route.name === "build-form") {
    const named = [match.make, match.model].filter(Boolean).join(" ") || result.name;
    set("name", named);
    set("platform", match.platform);
    return;
  }
  set("name", result.name);
  set("brand", result.brand || match.brand);
  set("category", match.category || guessCategory(`${result.name} ${result.brand}`));
  if (result.price != null && (overwrite || !String(ui.draft.price || "").trim())) {
    ui.draft.price = String(result.price);
  }
  if (result.imageUrl && (overwrite || !ui.draft.photo)) ui.draft.photo = result.imageUrl;
}

function lookupMessage(result) {
  if (!result) return "That link couldn't be read.";
  if (result.note) return `${result.note} Only the link was sent.`;
  if (result.price == null) return "Couldn't read the price from this site. Enter it manually. Only the link was sent.";
  return "Review this before saving. Only the link was sent.";
}

async function shrinkProductImage(url) {
  if (!url || String(url).startsWith("data:")) return url;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(url, { mode: "cors", referrerPolicy: "no-referrer", signal: controller.signal });
    if (!response.ok) return url;
    const blob = await response.blob();
    if (!blob.type.startsWith("image/")) return url;
    const file = new File([blob], "product.jpg", { type: blob.type || "image/jpeg" });
    return await resizeImage(file, 200, 0.7);
  } catch (err) {
    return url;
  } finally {
    clearTimeout(timer);
  }
}

async function pasteLink() {
  let text = "";
  try {
    if (navigator.clipboard && typeof navigator.clipboard.readText === "function") {
      text = await navigator.clipboard.readText();
    }
  } catch (err) {
    text = "";
  }
  const url = SafeLogic.extractUrl(text || "");
  if (url) {
    if (ui.draft) ui.draft.link = url;
    lookup(url);
    return;
  }
  ui.focusField = "link";
  if (String(text || "").trim()) {
    if (ui.draft) ui.draft.link = String(text).trim();
    ui.formError = "That clipboard text doesn't include a link.";
    render();
    return;
  }
  flash("Tap the link field and paste. This phone didn't share the clipboard.");
  render();
}

async function lookup(raw) {
  const url = SafeLogic.extractUrl(raw || (ui.draft && ui.draft.link) || "");
  if (!url) {
    ui.formError = "That doesn't look like a link.";
    ui.lookupBusy = false;
    render();
    return;
  }
  const draftMark = ui.draft;
  const seq = ++lookupSeq;
  if (lookupAbort) lookupAbort.abort();
  const controller = new AbortController();
  lookupAbort = controller;
  if (ui.draft) ui.draft.link = url;
  ui.lookedUpUrl = url;
  ui.lookupBusy = true;
  ui.lookupResult = null;
  ui.formError = "";
  render();
  let result = null;
  let message = "";
  if (!navigator.onLine) {
    result = SafeLogic.fallbackFromUrl(url, SafeCatalog.brands);
    message = "You're offline, so this name comes from the link itself. Nothing was sent.";
  } else {
    try {
      const timer = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(SafeLogic.microlinkRequestUrl(url), {
        signal: controller.signal,
        referrerPolicy: "no-referrer",
        cache: "no-store"
      });
      clearTimeout(timer);
      const json = await response.json().catch(() => null);
      result = SafeLogic.metaFromMicrolink(json, url, SafeCatalog.brands);
      if (result && !message) message = lookupMessage(result);
    } catch (err) {
      if (seq !== lookupSeq) return;
      result = null;
    }
    if (!result) {
      result = SafeLogic.fallbackFromUrl(url, SafeCatalog.brands);
      if (result) {
        result.priceStatus = "unavailable";
        result.note = "The lookup didn't finish, so this name comes from the link. Enter the price manually.";
      }
      message = result ? result.note : "That link couldn't be read.";
    }
  }
  if (seq !== lookupSeq || ui.draft !== draftMark) return;
  ui.lookupBusy = false;
  if (!result) {
    ui.formError = "That link couldn't be read.";
    render();
    return;
  }
  if (result.imageUrl && result.priceStatus !== "blocked") {
    result.imageUrl = await shrinkProductImage(result.imageUrl);
  }
  if (seq !== lookupSeq || ui.draft !== draftMark) return;
  result.message = message || lookupMessage(result);
  result.match = SafeLogic.matchListing(result.name, result.brand, SafeCatalog);
  ui.lookupResult = result;
  applyListing(result, false);
  render();
}

function useLookup() {
  const result = ui.lookupResult;
  if (!result || !ui.draft) return;
  applyListing(result, true);
  render();
}

function clearLookup() {
  const result = ui.lookupResult;
  if (result && ui.draft) {
    if (ui.draft.name === (result.name || "")) ui.draft.name = "";
    if (ui.draft.brand === (result.brand || "")) ui.draft.brand = "";
    if (String(ui.draft.price) === (result.price == null ? "" : String(result.price))) ui.draft.price = "";
    if (ui.draft.photo === (result.imageUrl || "")) ui.draft.photo = "";
  }
  ui.lookupResult = null;
  render();
}

async function resizeImage(file, maxEdge = 1280, quality = 0.72) {
  if (file.size > 15 * 1024 * 1024) throw new Error("That photo is too large.");
  const source = await loadBitmap(file);
  const scale = Math.min(1, maxEdge / Math.max(source.width, source.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
  if (source.close) source.close();
  return canvas.toDataURL("image/jpeg", quality);
}

function loadBitmap(file) {
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(file).catch(() => loadImageElement(file));
  }
  return loadImageElement(file);
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Couldn't read that photo. Try a JPEG or PNG."));
    };
    img.src = url;
  });
}

async function shareOrDownload(filename, text, type) {
  const file = new File([text], filename, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }
  }
  const blob = new Blob([text], { type });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1500);
}

function loadStarter() {
  const result = SafeLogic.addStarter(state, SafeStarter);
  commit(result.state);
  ui.sheet = null;
  flash("Loaded the known setup. Edit or delete anything.");
  go("#/safe");
}

function skipStarter() {
  commit(SafeLogic.markStarterOffered(state));
  ui.sheet = null;
  render();
}

function ask(sheet) {
  ui.sheet = sheet;
  render();
}

function runConfirm() {
  const sheet = ui.sheet;
  if (!sheet) return;
  const action = sheet.action;
  const id = sheet.id;
  ui.sheet = null;
  if (action === "load-starter") {
    loadStarter();
    return;
  }
  if (action === "delete-gun") {
    commit(SafeLogic.deleteGun(state, id).state);
    flash("Gun deleted. Its parts are in Spare parts.");
    go("#/safe");
    return;
  }
  if (action === "delete-part") {
    const part = partById(id);
    const home = partHome(part);
    commit(SafeLogic.deletePart(state, id).state);
    flash("Part deleted.");
    go(home);
    return;
  }
  if (action === "delete-build") {
    commit(SafeLogic.deleteBuild(state, id).state);
    flash("Build deleted. Its parts are in Spare parts.");
    go("#/builds");
    return;
  }
  if (action === "complete-build") {
    const result = SafeLogic.completeBuild(state, id);
    commit(result.state);
    flash(result.already ? "This build is already in the safe." : "Added to the safe. Installed parts moved onto the gun.");
    if (result.gunId) go(`#/guns/${result.gunId}`);
    else render();
    return;
  }
  if (action === "erase") {
    state = SafeLogic.emptyState();
    ui.revealed = {};
    ui.selecting = false;
    ui.selected = {};
    saveStore();
    ui.sheet = { type: "starter" };
    go("#/safe");
    return;
  }
  if (action === "do-import" && ui.importState) {
    state = ui.importState;
    ui.importState = null;
    ui.revealed = {};
    ui.selecting = false;
    saveStore();
    flash("Backup restored on this phone.");
    go("#/safe");
    return;
  }
  if (action === "do-export-json") {
    const backup = SafeLogic.buildBackup(state);
    shareOrDownload(`virtual-gun-safe-${dateStamp()}.json`, JSON.stringify(backup, null, 2), "application/json");
    render();
    return;
  }
  if (action === "do-export-csv") {
    const csv = `\uFEFF${SafeLogic.insuranceCsv(state)}`;
    shareOrDownload(`virtual-gun-safe-insurance-${dateStamp()}.csv`, csv, "text/csv");
    render();
    return;
  }
  render();
}

function openMove(id) {
  ui.destQuery = "";
  ui.assignStatus = "planned";
  ui.sheet = { type: "assign", ids: [id] };
  render();
}

function onClick(event) {
  const el = event.target.closest("[data-action]");
  if (!el) return;
  if (ui.draft) syncDraft();
  const action = el.dataset.action;
  const id = el.dataset.id || "";
  if (action === "use-value") {
    if (ui.draft && el.dataset.field) ui.draft[el.dataset.field] = el.dataset.value || "";
    render();
    return;
  }
  if (action === "use-model") {
    if (ui.draft) {
      if (el.dataset.domain === "part") {
        if (el.dataset.make) ui.draft.brand = el.dataset.make;
        if (el.dataset.model) ui.draft.name = el.dataset.model;
        if (el.dataset.category) ui.draft.category = el.dataset.category;
      } else {
        if (el.dataset.make) ui.draft.make = el.dataset.make;
        if (el.dataset.model) ui.draft.model = el.dataset.model;
        if (el.dataset.type) ui.draft.type = el.dataset.type;
        if (el.dataset.caliber) ui.draft.caliber = el.dataset.caliber;
        if (el.dataset.barrel) ui.draft.barrelLength = el.dataset.barrel;
      }
    }
    render();
    return;
  }
  if (action === "set-draft-category" || action === "set-draft-type" || action === "set-draft-caliber") {
    const key = action === "set-draft-category" ? "category" : action === "set-draft-type" ? "type" : "caliber";
    if (ui.draft) ui.draft[key] = el.dataset.value || "";
    render();
    return;
  }
  if (action === "draft-qty") {
    const n = parseInt(ui.draft && ui.draft.quantity, 10) || 1;
    ui.draft.quantity = String(Math.min(999, Math.max(1, n + Number(el.dataset.dir || 0))));
    render();
    return;
  }
  if (action === "paste-link") {
    pasteLink();
    return;
  }
  if (action === "lookup") {
    lookup(ui.draft && ui.draft.link);
    return;
  }
  if (action === "use-lookup") {
    useLookup();
    return;
  }
  if (action === "clear-lookup") {
    clearLookup();
    return;
  }
  if (action === "done-add") {
    const route = currentRoute();
    const target = targetInfo(route.target, route.id);
    go(target ? target.href : "#/spares");
    return;
  }
  if (action === "add-mode") {
    ui.addMode = el.dataset.mode === "spares" ? "spares" : "new";
    render();
    return;
  }
  if (action === "build-part-status") {
    ui.buildPartStatus = el.dataset.status || "planned";
    render();
    return;
  }
  if (action === "toggle-pick") {
    ui.pickSelected[id] = !ui.pickSelected[id];
    render();
    return;
  }
  if (action === "pick-shown") {
    const q = (ui.sparePickQuery || "").trim().toLowerCase();
    SafeLogic.partsFor(state, "spare").forEach((part) => {
      const blob = [part.name, part.brand, SafeLogic.categoryLabel(part.category), part.platform].join(" ").toLowerCase();
      if (!q || blob.includes(q)) ui.pickSelected[part.id] = true;
    });
    render();
    return;
  }
  if (action === "pick-none") {
    ui.pickSelected = {};
    render();
    return;
  }
  if (action === "add-picked") {
    const ids = pickedIds();
    if (!ids.length) return;
    const route = currentRoute();
    const result = SafeLogic.moveParts(state, ids, locationForAdd(route));
    if (!result.undo.length) {
      flash(result.missing ? "That destination is gone." : "Already there.");
      render();
      return;
    }
    state = result.state;
    saveStore();
    ui.pickSelected = {};
    const label = targetInfo(route.target, route.id);
    flash(`Added ${result.undo.length} to ${label ? label.title : "the list"}`, result.undo);
    render();
    return;
  }
  if (action === "start-select") {
    if (!SafeLogic.partsFor(state, "spare").length) {
      flash("Add a part before selecting.");
      render();
      return;
    }
    ui.selecting = true;
    ui.selected = {};
    render();
    return;
  }
  if (action === "cancel-select") {
    ui.selecting = false;
    ui.selected = {};
    render();
    return;
  }
  if (action === "toggle-selected") {
    ui.selected[id] = !ui.selected[id];
    render();
    return;
  }
  if (action === "select-shown") {
    visibleSpares().forEach((part) => {
      ui.selected[part.id] = true;
    });
    render();
    return;
  }
  if (action === "select-none") {
    ui.selected = {};
    render();
    return;
  }
  if (action === "open-assign") {
    const ids = selectedIds();
    if (!ids.length) return;
    ui.destQuery = "";
    ui.assignStatus = "planned";
    ui.sheet = { type: "assign", ids };
    render();
    return;
  }
  if (action === "assign-status") {
    ui.assignStatus = el.dataset.status || "planned";
    render();
    return;
  }
  if (action === "assign-to") {
    const ids = (ui.sheet && ui.sheet.ids) || [];
    applyMove(ids, el.dataset.kind || "spare", el.dataset.id || "");
    return;
  }
  if (action === "open-move") {
    openMove(id);
    return;
  }
  if (action === "close-sheet") {
    ui.sheet = null;
    ui.importState = null;
    render();
    return;
  }
  if (action === "confirm-sheet") {
    runConfirm();
    return;
  }
  if (action === "load-starter") {
    loadStarter();
    return;
  }
  if (action === "skip-starter") {
    skipStarter();
    return;
  }
  if (action === "quick-add") {
    ui.presetCategory = el.dataset.category || "";
    ui.draft = null;
    ui.addedCount = 0;
    if ((location.hash || "") === "#/spares/add") {
      ui.draft = blankPartDraft();
      render();
    } else {
      location.hash = "#/spares/add";
    }
    return;
  }
  if (action === "safe-type") {
    ui.safeType = el.dataset.value || "";
    render();
    return;
  }
  if (action === "search-filter") {
    ui.searchFilter = el.dataset.value || "all";
    render();
    return;
  }
  if (action === "reveal-serial") {
    ui.revealed[id] = !ui.revealed[id];
    render();
    return;
  }
  if (action === "set-status") {
    commit(SafeLogic.setPartStatus(state, id, el.dataset.status).state);
    render();
    return;
  }
  if (action === "qty-part") {
    commit(SafeLogic.changeQty(state, id, Number(el.dataset.dir || 0)).state);
    render();
    return;
  }
  if (action === "duplicate-gun") {
    const result = SafeLogic.duplicateGun(state, id);
    commit(result.state);
    flash("Copy added. Serial, price, photos, and attachments stay on the original.");
    if (result.id) go(`#/guns/${result.id}`);
    return;
  }
  if (action === "duplicate-part") {
    const result = SafeLogic.duplicatePart(state, id);
    commit(result.state);
    flash("Copy added to Spare parts.");
    go("#/spares");
    return;
  }
  if (action === "duplicate-build") {
    const result = SafeLogic.duplicateBuild(state, id);
    commit(result.state);
    flash("Copy added without the parts. Those stay on the original.");
    if (result.id) go(`#/builds/${result.id}`);
    return;
  }
  if (action === "ask-delete-gun") {
    ask({
      type: "confirm",
      title: "Delete this gun?",
      body: "Its attachments move to Spare parts. Photos and the serial stored for this gun are removed from the phone.",
      confirm: "Delete gun",
      danger: true,
      action: "delete-gun",
      id
    });
    return;
  }
  if (action === "ask-delete-part") {
    ask({
      type: "confirm",
      title: "Delete this part?",
      body: "It is removed from this phone. A backup you already exported is not changed.",
      confirm: "Delete part",
      danger: true,
      action: "delete-part",
      id
    });
    return;
  }
  if (action === "ask-delete-build") {
    ask({
      type: "confirm",
      title: "Delete this build?",
      body: "Parts on the build move to Spare parts. A gun already created from it stays in the safe.",
      confirm: "Delete build",
      danger: true,
      action: "delete-build",
      id
    });
    return;
  }
  if (action === "ask-complete") {
    const build = buildById(id);
    const parts = SafeLogic.partsFor(state, "build", id);
    const installed = parts.filter((part) => part.location.status === "installed").length;
    const rest = parts.length - installed;
    ask({
      type: "confirm",
      title: "Add this build to the safe?",
      body: `Creates a gun named “${build ? build.name : "this build"}”. ${installed} installed part${installed === 1 ? "" : "s"} move onto it. ${rest} planned or ordered part${rest === 1 ? "" : "s"} stay on the build. Part prices stay on the parts.`,
      confirm: "Add to safe",
      action: "complete-build",
      id
    });
    return;
  }
  if (action === "ask-starter") {
    if (SafeLogic.isEmptyInventory(state)) {
      ui.sheet = { type: "starter" };
      render();
      return;
    }
    ask({
      type: "confirm",
      title: "Add the known setup?",
      body: "This adds the Tikka, Savage, CZ, 11.5 inch AR-15, ARC6, Extar EP9, and the 300 BLK build alongside what is already here. It does not replace your safe.",
      confirm: "Add setup",
      action: "load-starter"
    });
    return;
  }
  if (action === "toggle-serials") {
    state = SafeLogic.normalizeState({
      ...state,
      settings: { ...state.settings, showSerials: !state.settings.showSerials }
    });
    saveStore();
    render();
    return;
  }
  if (action === "ask-export-json") {
    ask({
      type: "confirm",
      title: "Export a backup?",
      body: "The file contains your inventory, photos, and serial numbers. Keep it somewhere private. Nothing is uploaded.",
      confirm: "Export backup",
      action: "do-export-json"
    });
    return;
  }
  if (action === "ask-export-csv") {
    ask({
      type: "confirm",
      title: "Export an insurance CSV?",
      body: "This spreadsheet includes serial numbers. Keep the file private.",
      confirm: "Export CSV",
      action: "do-export-csv"
    });
    return;
  }
  if (action === "pick-import") {
    const input = document.getElementById("import-file");
    if (input) input.click();
    return;
  }
  if (action === "ask-erase") {
    ask({
      type: "confirm",
      title: "Erase the safe on this phone?",
      body: "This deletes guns, parts, photos, and serials stored here. A backup file you already saved is not deleted.",
      confirm: "Erase",
      danger: true,
      action: "erase"
    });
    return;
  }
  if (action === "open-camera") {
    const input = document.getElementById("camera-input");
    if (input) input.click();
    return;
  }
  if (action === "open-library") {
    const input = document.getElementById("library-input");
    if (input) input.click();
    return;
  }
  if (action === "open-part-photo") {
    const input = document.getElementById("part-photo-input");
    if (input) input.click();
    return;
  }
  if (action === "remove-photo" && ui.draft) {
    ui.draft.photos = (ui.draft.photos || []).filter((photo) => photo.id !== id);
    render();
    return;
  }
  if (action === "clear-part-photo" && ui.draft) {
    ui.draft.photo = "";
    render();
    return;
  }
  if (action === "open-photo") {
    let src = "";
    if (el.dataset.part) {
      const part = partById(el.dataset.part);
      src = part ? part.photo : "";
    } else if (el.dataset.photoId && el.dataset.owner) {
      const gun = gunById(el.dataset.owner);
      const found = gun && gun.photos.find((photo) => photo.id === el.dataset.photoId);
      src = found ? found.dataUrl : "";
    }
    if (src) {
      ui.sheet = { type: "photo", src };
      render();
    }
    return;
  }
  if (action === "undo" && ui.toast && ui.toast.undo) {
    state = SafeLogic.restoreParts(state, ui.toast.undo);
    saveStore();
    ui.toast = null;
    flash("Undone");
    render();
    return;
  }
  if (action === "reload-app") {
    ui.acceptedUpdate = true;
    navigator.serviceWorker.getRegistration().then((reg) => {
      if (reg && reg.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
      else location.reload();
    }).catch(() => location.reload());
  }
}

async function onChange(event) {
  const input = event.target;
  if (!input.dataset) return;
  if (input.dataset.action === "pick-photos") {
    const files = [...(input.files || [])];
    input.value = "";
    if (!ui.draft) return;
    for (let i = 0; i < files.length; i += 1) {
      if (ui.draft.photos.length >= 8) {
        ui.formError = "Eight photos is the limit on a gun.";
        break;
      }
      try {
        const dataUrl = await resizeImage(files[i]);
        ui.draft.photos.push({ id: SafeLogic.createId("photo"), dataUrl });
        ui.formError = "";
      } catch (err) {
        ui.formError = err.message || "Couldn't read that photo.";
      }
    }
    render();
    return;
  }
  if (input.dataset.action === "pick-part-photo") {
    const file = input.files && input.files[0];
    input.value = "";
    if (!file || !ui.draft) return;
    try {
      ui.draft.photo = await resizeImage(file);
      ui.formError = "";
    } catch (err) {
      ui.formError = err.message || "Couldn't read that photo.";
    }
    render();
    return;
  }
  if (input.dataset.action === "import-file") {
    const file = input.files && input.files[0];
    input.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = SafeLogic.parseBackup(text);
      ui.importState = parsed;
      ask({
        type: "confirm",
        title: "Replace this phone's safe?",
        body: `${parsed.guns.length} guns, ${parsed.parts.length} parts, and ${parsed.builds.length} builds. This replaces what is on this phone.`,
        confirm: "Replace",
        danger: true,
        action: "do-import"
      });
    } catch (err) {
      flash(err.message || "That file couldn't be read.");
      render();
    }
  }
}

function consumeShare() {
  const params = new URLSearchParams(location.search);
  const raw = [params.get("url"), params.get("text"), params.get("title")].filter(Boolean).join("\n");
  const url = SafeLogic.extractUrl(raw);
  if (!url) return;
  ui.pendingLookup = url;
  ui.linkOpen = true;
  history.replaceState(null, "", `${location.pathname}#/spares/add`);
}

function registerSW() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.addEventListener("message", (event) => {
    if (event.data && event.data.type === "VERSION" && event.data.build !== APP_BUILD) {
      ui.updateReady = true;
      render();
    }
  });
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (ui.acceptedUpdate) location.reload();
  });
  navigator.serviceWorker.register("./sw.js").then((reg) => {
    const watch = (worker) => {
      if (!worker) return;
      worker.addEventListener("statechange", () => {
        if (worker.state === "installed" && navigator.serviceWorker.controller) {
          ui.updateReady = true;
          render();
        }
      });
    };
    watch(reg.installing);
    if (reg.waiting && navigator.serviceWorker.controller) ui.updateReady = true;
    reg.addEventListener("updatefound", () => watch(reg.installing));
  }).catch(() => {});
}

async function boot() {
  const loaded = await SafeStore.load();
  state = loaded.state ? SafeLogic.normalizeState(loaded.state) : SafeLogic.emptyState();
  if (loaded.state && JSON.stringify(loaded.state) !== JSON.stringify(state)) saveStore();
  consumeShare();
  if (!location.hash) history.replaceState(null, "", `${location.pathname}${location.search}#/safe`);
  ui.routeKey = location.hash || "#/safe";
  ui.offline = typeof navigator !== "undefined" && navigator.onLine === false;
  if (!state.settings.starterOffered && SafeLogic.isEmptyInventory(state) && !ui.pendingLookup) {
    ui.sheet = { type: "starter" };
  }
  const app = document.getElementById("app");
  app.addEventListener("error", (event) => {
    const img = event.target;
    if (!img || img.tagName !== "IMG" || !img.classList.contains("thumb")) return;
    const span = document.createElement("span");
    span.className = "mono";
    span.setAttribute("aria-hidden", "true");
    span.textContent = img.getAttribute("data-letter") || "?";
    img.replaceWith(span);
  }, true);
  app.addEventListener("click", onClick);
  app.addEventListener("submit", (event) => {
    event.preventDefault();
    if (ui.draft) syncDraft();
    const action = event.target.dataset.action;
    if (action === "save-part") saveNewPart();
    if (action === "save-gun") saveGun();
    if (action === "save-build") saveBuild();
    if (action === "save-part-edit") savePartEdit();
  });
  app.addEventListener("change", onChange);
  app.addEventListener("input", (event) => {
    const target = event.target;
    if (target.dataset.field && ui.draft && typeof ui.draft[target.dataset.field] === "string") {
      ui.draft[target.dataset.field] = target.value;
      const box = target.closest(".field") && target.closest(".field").querySelector(".suggest");
      if (box && target.dataset.suggest) box.innerHTML = suggestHtml(target);
      const err = document.querySelector(".form-error");
      if (err) err.remove();
      ui.formError = "";
      if (target.dataset.autolookup) maybeAutoLookup(target.value, false);
      return;
    }
    if (target.dataset.filter) {
      const key = {
        safe: "safeQuery",
        spare: "spareQuery",
        search: "searchQuery",
        pick: "sparePickQuery",
        dest: "destQuery"
      }[target.dataset.filter];
      if (key) ui[key] = target.value;
      render();
    }
  });
  app.addEventListener("paste", (event) => {
    const target = event.target;
    if (!target.dataset || !target.dataset.autolookup) return;
    const text = event.clipboardData && event.clipboardData.getData("text");
    if (!text) return;
    const url = SafeLogic.extractUrl(text);
    if (!url) return;
    event.preventDefault();
    target.value = url;
    if (ui.draft) ui.draft.link = url;
    maybeAutoLookup(url, true);
  });
  app.addEventListener("focusin", (event) => {
    if (!event.target.dataset || !event.target.dataset.suggest) return;
    const box = event.target.closest(".field") && event.target.closest(".field").querySelector(".suggest");
    if (box) box.innerHTML = suggestHtml(event.target);
  });
  app.addEventListener("pointerdown", (event) => {
    if (event.target.closest("[data-action='use-value'], [data-action='use-model']")) event.preventDefault();
  }, true);
  window.addEventListener("hashchange", () => {
    onRouteChange();
    render();
  });
  window.addEventListener("online", () => {
    ui.offline = false;
    render();
  });
  window.addEventListener("offline", () => {
    ui.offline = true;
    render();
  });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && ui.sheet && ui.sheet.type !== "starter") {
      ui.sheet = null;
      ui.importState = null;
      render();
    }
  });
  render();
  registerSW();
}

boot().catch(() => {
  const root = document.getElementById("app");
  if (root) {
    root.innerHTML = '<div class="frame"><p class="boot">Gun Safe could not open storage on this phone.</p></div>';
  }
});
