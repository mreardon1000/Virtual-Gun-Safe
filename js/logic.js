/**
 * Inventory, backup, CSV, and link-parsing helpers.
 * No DOM and no network. Safe to run in the browser and in Node tests.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.SafeLogic = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const SCHEMA_VERSION = 1;
  const BACKUP_FORMAT = "virtual-gun-safe-backup";
  const BACKUP_VERSION = 1;

  const CATEGORIES = [
    { id: "scope", label: "Scope" },
    { id: "red-dot", label: "Red dot" },
    { id: "magnifier", label: "Magnifier" },
    { id: "light", label: "Light" },
    { id: "laser", label: "Laser" },
    { id: "suppressor", label: "Suppressor" },
    { id: "sling", label: "Sling" },
    { id: "mount", label: "Mount" },
    { id: "bipod", label: "Bipod" },
    { id: "magazine", label: "Magazine" },
    { id: "muzzle", label: "Muzzle" },
    { id: "stock", label: "Stock" },
    { id: "grip", label: "Grip" },
    { id: "trigger", label: "Trigger" },
    { id: "other", label: "Other" }
  ];

  const GUN_TYPES = ["Bolt rifle", "AR-15", "DMR", "PCC", "Pistol", "Revolver", "Shotgun", "Semi-auto rifle", "Lever rifle"];

  const QUICK_CALIBERS = [".308 Win", "6.5 PRC", ".22 LR", "5.56 NATO", "6mm ARC", "9mm", ".300 BLK", "6.5 Creedmoor"];

  const STATUSES = [
    { id: "planned", label: "Planned" },
    { id: "ordered", label: "Ordered" },
    { id: "installed", label: "Installed" }
  ];

  const CALIBER_PATTERNS = [
    [/300\s*(blk|blackout|aac)/i, ".300 BLK"],
    [/6\.?5\s*prc/i, "6.5 PRC"],
    [/6\.?5\s*(creedmoor|cm)\b/i, "6.5 Creedmoor"],
    [/6\s*mm\s*arc/i, "6mm ARC"],
    [/5\.56|\.223|\b223\s*rem/i, "5.56 NATO"],
    [/7\.62\s*x\s*51|\.308|\b308\b/i, ".308 Win"],
    [/\.22\s*lr|\b22\s*lr\b/i, ".22 LR"],
    [/\b9\s*mm\b|\b9x19\b/i, "9mm"],
    [/\.45\s*acp/i, ".45 ACP"],
    [/12\s*ga(uge)?/i, "12 gauge"]
  ];

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function createId(prefix) {
    let rand = "";
    if (globalThis.crypto && typeof crypto.randomUUID === "function") {
      rand = crypto.randomUUID().slice(0, 8);
    } else {
      rand = Math.random().toString(36).slice(2, 10);
    }
    return `${prefix}_${Date.now().toString(36)}_${rand}`;
  }

  function stamp(now) {
    return now || new Date().toISOString();
  }

  function clip(value, max) {
    return String(value ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, max);
  }

  function roundMoney(value) {
    return Math.round(Number(value) * 100) / 100;
  }

  function normalizePrice(value) {
    if (value == null || value === "") return null;
    const n = typeof value === "number" ? value : Number(String(value).replace(/[$,\s]/g, ""));
    if (!Number.isFinite(n) || n < 0 || n > 1000000) return null;
    return roundMoney(n);
  }

  function normalizeQty(value) {
    const n = parseInt(value, 10);
    if (!Number.isFinite(n) || n < 1) return 1;
    return Math.min(999, n);
  }

  function normalizeDate(value) {
    const s = String(value || "").trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
  }

  function categoryLabel(id) {
    const found = CATEGORIES.find((item) => item.id === id);
    return found ? found.label : "Other";
  }

  function normalizeCategory(value) {
    const id = String(value || "").trim();
    return CATEGORIES.some((item) => item.id === id) ? id : "other";
  }

  function statusLabel(status) {
    const found = STATUSES.find((item) => item.id === status);
    return found ? found.label : "";
  }

  function normalizeStatus(status) {
    if (status === "ordered" || status === "installed" || status === "planned") return status;
    return "planned";
  }

  function emptyMemory() {
    return { makes: [], models: [], calibers: [], brands: [], platforms: [], names: [], types: [] };
  }

  function emptyState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      guns: [],
      parts: [],
      builds: [],
      memory: emptyMemory(),
      settings: { showSerials: false, starterOffered: false }
    };
  }

  function safeImage(value) {
    const s = String(value || "").trim();
    if (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(s)) return s.slice(0, 2000000);
    if (/^https?:\/\//i.test(s)) return s.slice(0, 2000);
    return "";
  }

  function normalizePhotos(photos) {
    if (!Array.isArray(photos)) return [];
    return photos.slice(0, 8).map((photo, index) => ({
      id: clip(photo && photo.id, 40) || `photo_${index}`,
      dataUrl: safeImage(photo && photo.dataUrl)
    })).filter((photo) => photo.dataUrl);
  }

  function normalizeHistory(list) {
    if (!Array.isArray(list)) return [];
    return list.slice(-40).map((item) => ({
      at: typeof item.at === "string" ? item.at.slice(0, 40) : "",
      text: clip(item && item.text, 200)
    })).filter((item) => item.text);
  }

  function normalizeLocation(location) {
    const kind = location && (location.kind === "gun" || location.kind === "build" || location.kind === "spare")
      ? location.kind
      : "spare";
    if (kind === "spare") return { kind: "spare", id: null, status: null };
    const id = clip(location.id, 80);
    if (!id) return { kind: "spare", id: null, status: null };
    return {
      kind,
      id,
      status: kind === "build" ? normalizeStatus(location.status) : null
    };
  }

  function normalizeGun(raw) {
    const src = raw || {};
    return {
      id: clip(src.id, 80) || createId("gun"),
      make: clip(src.make, 80),
      model: clip(src.model, 80),
      type: clip(src.type, 40),
      caliber: clip(src.caliber, 40),
      barrelLength: clip(src.barrelLength, 20),
      serial: clip(src.serial, 80),
      purchaseDate: normalizeDate(src.purchaseDate),
      purchasePrice: normalizePrice(src.purchasePrice),
      notes: clip(src.notes, 4000),
      photos: normalizePhotos(src.photos),
      createdAt: clip(src.createdAt, 40),
      updatedAt: clip(src.updatedAt, 40)
    };
  }

  function normalizePart(raw) {
    const src = raw || {};
    return {
      id: clip(src.id, 80) || createId("part"),
      name: clip(src.name, 120),
      brand: clip(src.brand, 80),
      category: normalizeCategory(src.category),
      quantity: normalizeQty(src.quantity),
      platform: clip(src.platform, 80),
      notes: clip(src.notes, 4000),
      price: normalizePrice(src.price),
      link: /^https?:\/\//i.test(String(src.link || "").trim()) ? clip(src.link, 2000) : "",
      photo: safeImage(src.photo),
      location: normalizeLocation(src.location),
      history: normalizeHistory(src.history),
      createdAt: clip(src.createdAt, 40),
      updatedAt: clip(src.updatedAt, 40)
    };
  }

  function normalizeBuild(raw) {
    const src = raw || {};
    const status = src.status === "complete" ? "complete" : "active";
    return {
      id: clip(src.id, 80) || createId("build"),
      name: clip(src.name, 80),
      platform: clip(src.platform, 80),
      notes: clip(src.notes, 4000),
      status,
      completedAt: status === "complete" ? clip(src.completedAt, 40) : "",
      convertedGunId: status === "complete" ? clip(src.convertedGunId, 80) : "",
      createdAt: clip(src.createdAt, 40),
      updatedAt: clip(src.updatedAt, 40)
    };
  }

  function normalizeMemory(memory) {
    const src = memory || {};
    const next = emptyMemory();
    Object.keys(next).forEach((key) => {
      const list = Array.isArray(src[key]) ? src[key] : [];
      const seen = new Set();
      list.forEach((item) => {
        const value = clip(item, 80);
        if (!value || seen.has(value.toLowerCase())) return;
        seen.add(value.toLowerCase());
        next[key].push(value);
      });
      next[key] = next[key].slice(0, 40);
    });
    return next;
  }

  function claimId(id, seen, prefix) {
    let next = clip(id, 80);
    if (!next || seen.has(next)) next = createId(prefix);
    while (seen.has(next)) next = createId(prefix);
    seen.add(next);
    return next;
  }

  function normalizeState(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const gunSeen = new Set();
    const guns = (Array.isArray(src.guns) ? src.guns : []).slice(0, 400).map((gun) => {
      const normalized = normalizeGun(gun);
      normalized.id = claimId(normalized.id, gunSeen, "gun");
      return normalized;
    });
    const buildSeen = new Set();
    const builds = (Array.isArray(src.builds) ? src.builds : []).slice(0, 200).map((build) => {
      const normalized = normalizeBuild(build);
      normalized.id = claimId(normalized.id, buildSeen, "build");
      if (normalized.convertedGunId && !gunSeen.has(normalized.convertedGunId)) normalized.convertedGunId = "";
      return normalized;
    });
    const partSeen = new Set();
    const parts = (Array.isArray(src.parts) ? src.parts : []).slice(0, 2000).map((part) => {
      const normalized = normalizePart(part);
      normalized.id = claimId(normalized.id, partSeen, "part");
      if (normalized.location.kind === "gun" && !gunSeen.has(normalized.location.id)) {
        normalized.location = { kind: "spare", id: null, status: null };
      }
      if (normalized.location.kind === "build" && !buildSeen.has(normalized.location.id)) {
        normalized.location = { kind: "spare", id: null, status: null };
      }
      return normalized;
    });
    const settingsSrc = src.settings && typeof src.settings === "object" ? src.settings : {};
    return {
      schemaVersion: SCHEMA_VERSION,
      guns,
      parts,
      builds,
      memory: normalizeMemory(src.memory),
      settings: {
        showSerials: Boolean(settingsSrc.showSerials),
        starterOffered: Boolean(settingsSrc.starterOffered)
      }
    };
  }

  function isEmptyInventory(state) {
    return !state.guns.length && !state.parts.length && !state.builds.length;
  }

  function gunTitle(gun) {
    const name = [gun && gun.make, gun && gun.model].map((part) => String(part || "").trim()).filter(Boolean).join(" ");
    return name || "Untitled gun";
  }

  function barrelLabel(value) {
    const v = String(value || "").trim();
    if (!v) return "";
    if (/in|″|"|”/i.test(v)) return v;
    return `${v} in`;
  }

  function gunSubtitle(gun) {
    return [gun.caliber, barrelLabel(gun.barrelLength), gun.type].filter(Boolean).join(" · ");
  }

  function partSubtitle(part) {
    return [part.brand, categoryLabel(part.category), part.platform].filter(Boolean).join(" · ");
  }

  function locationLabel(state, location) {
    if (!location || location.kind === "spare") return "Spare parts";
    if (location.kind === "gun") {
      const gun = (state.guns || []).find((item) => item.id === location.id);
      return gun ? gunTitle(gun) : "a gun";
    }
    const build = (state.builds || []).find((item) => item.id === location.id);
    const name = build && build.name ? build.name : "a build";
    const status = statusLabel(location.status);
    return status ? `${name} · ${status}` : name;
  }

  function maskSerial(serial) {
    const s = String(serial || "").trim();
    if (!s) return "";
    if (s.length <= 4) return "••••";
    return `••••${s.slice(-4)}`;
  }

  function formatMoney(value) {
    if (value == null || !Number.isFinite(Number(value))) return "";
    return Number(value).toLocaleString("en-US", { style: "currency", currency: "USD" });
  }

  function lineValue(part) {
    if (!part || part.price == null) return 0;
    return part.price * (part.quantity || 1);
  }

  function partsFor(state, kind, id) {
    return (state.parts || []).filter((part) => {
      if (part.location.kind !== kind) return false;
      if (kind === "spare") return true;
      return part.location.id === id;
    });
  }

  function summary(state) {
    const parts = state.parts || [];
    const onGuns = parts.filter((part) => part.location.kind === "gun");
    const spares = parts.filter((part) => part.location.kind === "spare");
    const gunValue = state.guns.reduce((sum, gun) => sum + (gun.purchasePrice || 0), 0);
    const attachmentValue = onGuns.reduce((sum, part) => sum + lineValue(part), 0);
    const spareValue = spares.reduce((sum, part) => sum + lineValue(part), 0);
    const hasPrice = state.guns.some((gun) => gun.purchasePrice != null)
      || parts.some((part) => part.price != null && part.location.kind !== "build");
    return {
      guns: state.guns.length,
      attachments: onGuns.length,
      spareLines: spares.length,
      spareQty: spares.reduce((sum, part) => sum + (part.quantity || 1), 0),
      activeBuilds: state.builds.filter((build) => build.status !== "complete").length,
      completedBuilds: state.builds.filter((build) => build.status === "complete").length,
      gunValue: roundMoney(gunValue),
      attachmentValue: roundMoney(attachmentValue),
      spareValue: roundMoney(spareValue),
      safeValue: roundMoney(gunValue + attachmentValue + spareValue),
      hasPrice
    };
  }

  function buildCosts(parts) {
    let total = 0;
    let spent = 0;
    let remaining = 0;
    let unpriced = 0;
    (parts || []).forEach((part) => {
      if (part.price == null) {
        unpriced += 1;
        return;
      }
      const line = part.price * (part.quantity || 1);
      total += line;
      const status = part.location && part.location.status;
      if (status === "ordered" || status === "installed") spent += line;
      else remaining += line;
    });
    return {
      total: roundMoney(total),
      spent: roundMoney(spent),
      remaining: roundMoney(remaining),
      unpriced,
      count: (parts || []).length
    };
  }

  function remember(state, patch) {
    const next = clone(state);
    ["makes", "models", "calibers", "brands", "platforms", "names", "types"].forEach((key) => {
      const value = clip(patch && patch[key], 80);
      if (!value) return;
      const list = (next.memory[key] || []).filter((item) => item.toLowerCase() !== value.toLowerCase());
      list.unshift(value);
      next.memory[key] = list.slice(0, 40);
    });
    return next;
  }

  function suggestionsFor(state, kind, query, catalog) {
    const q = String(query || "").trim().toLowerCase();
    const memoryKey = { make: "makes", caliber: "calibers", brand: "brands", platform: "platforms", type: "types", partName: "names" }[kind];
    const baseKey = { make: "makes", caliber: "calibers", brand: "brands", platform: "platforms", type: "types", partName: "partNames" }[kind];
    const memory = (memoryKey && state.memory && state.memory[memoryKey]) || [];
    let base = (catalog && baseKey && catalog[baseKey]) || [];
    if (kind === "type" && (!base || !base.length)) base = GUN_TYPES;
    const merged = [];
    [...memory, ...base].forEach((item) => {
      const value = String(item || "").trim();
      if (!value) return;
      if (merged.some((existing) => existing.toLowerCase() === value.toLowerCase())) return;
      merged.push(value);
    });
    const list = q ? merged.filter((item) => item.toLowerCase().includes(q)) : merged.slice();
    if (!q) return list.slice(0, 8);
    list.sort((a, b) => {
      const aMem = memory.some((item) => String(item).toLowerCase() === a.toLowerCase()) ? 0 : 1;
      const bMem = memory.some((item) => String(item).toLowerCase() === b.toLowerCase()) ? 0 : 1;
      if (aMem !== bMem) return aMem - bMem;
      const aStart = q && a.toLowerCase().startsWith(q) ? 0 : 1;
      const bStart = q && b.toLowerCase().startsWith(q) ? 0 : 1;
      if (aStart !== bStart) return aStart - bStart;
      return a.localeCompare(b);
    });
    return list.slice(0, 8);
  }

  function modelSuggestions(state, query, catalog, domain, make) {
    const q = String(query || "").trim().toLowerCase();
    const models = (catalog && catalog.models) || [];
    const catalogHits = models.filter((model) => model && model.domain === domain);
    const memoryKey = domain === "gun" ? "models" : "names";
    const memory = (state.memory && state.memory[memoryKey]) || [];
    const extras = memory.filter((name) => !catalogHits.some((model) => String(model.label).toLowerCase() === String(name).toLowerCase()))
      .map((name) => ({ label: name, make: "", domain, memory: true }));
    let list = [...catalogHits, ...extras];
    if (q) {
      list = list.filter((model) => String(model.label || "").toLowerCase().includes(q)
        || String(model.make || "").toLowerCase().includes(q));
    }
    const preferred = String(make || "").trim().toLowerCase();
    if (!q && !preferred) return list.slice(0, 8);
    list.sort((a, b) => {
      const aMake = preferred && String(a.make || "").toLowerCase() === preferred ? 0 : 1;
      const bMake = preferred && String(b.make || "").toLowerCase() === preferred ? 0 : 1;
      if (aMake !== bMake) return aMake - bMake;
      const aStart = q && String(a.label).toLowerCase().startsWith(q) ? 0 : 1;
      const bStart = q && String(b.label).toLowerCase().startsWith(q) ? 0 : 1;
      if (aStart !== bStart) return aStart - bStart;
      return String(a.label).localeCompare(String(b.label));
    });
    return list.slice(0, 8);
  }

  function addGun(state, input, now) {
    const next = clone(state);
    const when = stamp(now);
    const gun = normalizeGun({ ...input, id: createId("gun"), photos: input && input.photos, createdAt: when, updatedAt: when });
    next.guns.unshift(gun);
    return { state: normalizeState(next), id: gun.id };
  }

  function updateGun(state, id, input, now) {
    const next = clone(state);
    const index = next.guns.findIndex((gun) => gun.id === id);
    if (index === -1) return { state: normalizeState(next) };
    const current = next.guns[index];
    next.guns[index] = normalizeGun({
      ...current,
      ...input,
      id: current.id,
      photos: input && Object.prototype.hasOwnProperty.call(input, "photos") ? input.photos : current.photos,
      createdAt: current.createdAt,
      updatedAt: stamp(now)
    });
    return { state: normalizeState(next) };
  }

  function deleteGun(state, id, now) {
    const next = clone(state);
    const when = stamp(now);
    next.parts.forEach((part) => {
      if (part.location.kind === "gun" && part.location.id === id) {
        part.history = normalizeHistory([...part.history, { at: when, text: "Moved to Spare parts" }]);
        part.location = { kind: "spare", id: null, status: null };
        part.updatedAt = when;
      }
    });
    next.guns = next.guns.filter((gun) => gun.id !== id);
    next.builds.forEach((build) => {
      if (build.convertedGunId === id) build.convertedGunId = "";
    });
    return { state: normalizeState(next) };
  }

  function duplicateGun(state, id, now) {
    const next = clone(state);
    const gun = next.guns.find((item) => item.id === id);
    if (!gun) return { state: normalizeState(next), id: null };
    const when = stamp(now);
    const copy = normalizeGun({
      ...gun,
      id: createId("gun"),
      serial: "",
      purchaseDate: "",
      purchasePrice: null,
      photos: [],
      createdAt: when,
      updatedAt: when
    });
    next.guns.unshift(copy);
    return { state: normalizeState(next), id: copy.id };
  }

  function destinationMissing(state, location) {
    if (location.kind === "gun") return !state.guns.some((gun) => gun.id === location.id);
    if (location.kind === "build") return !state.builds.some((build) => build.id === location.id);
    return false;
  }

  function addPart(state, input, now) {
    const next = clone(state);
    const when = stamp(now);
    const location = normalizeLocation(input && input.location);
    if (destinationMissing(next, location)) return { state: normalizeState(next), id: null, missing: true };
    const part = normalizePart({
      ...input,
      id: createId("part"),
      location,
      createdAt: when,
      updatedAt: when,
      history: [{ at: when, text: `Added to ${locationLabel(next, location)}` }]
    });
    next.parts.push(part);
    return { state: normalizeState(next), id: part.id, missing: false };
  }

  function updatePart(state, id, input, now) {
    const next = clone(state);
    const part = next.parts.find((item) => item.id === id);
    if (!part) return { state: normalizeState(next) };
    const location = part.location;
    const history = part.history;
    const createdAt = part.createdAt;
    const photo = input && Object.prototype.hasOwnProperty.call(input, "photo") ? input.photo : part.photo;
    Object.assign(part, normalizePart({
      ...part,
      ...input,
      id: part.id,
      location,
      history,
      photo,
      createdAt,
      updatedAt: stamp(now)
    }));
    return { state: normalizeState(next) };
  }

  function deletePart(state, id) {
    const next = clone(state);
    next.parts = next.parts.filter((part) => part.id !== id);
    return { state: normalizeState(next) };
  }

  function duplicatePart(state, id, now) {
    const next = clone(state);
    const part = next.parts.find((item) => item.id === id);
    if (!part) return { state: normalizeState(next), id: null };
    const when = stamp(now);
    const location = { kind: "spare", id: null, status: null };
    const copy = normalizePart({
      ...part,
      id: createId("part"),
      location,
      createdAt: when,
      updatedAt: when,
      history: [{ at: when, text: "Added to Spare parts" }]
    });
    next.parts.push(copy);
    return { state: normalizeState(next), id: copy.id };
  }

  function moveParts(state, ids, location, now) {
    const next = clone(state);
    const loc = normalizeLocation(location);
    if (destinationMissing(next, loc)) return { state: normalizeState(state), undo: [], missing: true };
    const when = stamp(now);
    const label = `Moved to ${locationLabel(next, loc)}`;
    const undo = [];
    (ids || []).forEach((id) => {
      const part = next.parts.find((item) => item.id === id);
      if (!part) return;
      const samePlace = part.location.kind === loc.kind && (part.location.id || null) === (loc.id || null);
      const sameStatus = (part.location.status || null) === (loc.status || null);
      if (samePlace && sameStatus) return;
      undo.push({ id: part.id, location: clone(part.location), history: clone(part.history) });
      if (!samePlace) part.history = normalizeHistory([...part.history, { at: when, text: label }]);
      part.location = clone(loc);
      part.updatedAt = when;
    });
    return { state: normalizeState(next), undo, missing: false };
  }

  function restoreParts(state, snapshots, now) {
    const next = clone(state);
    const when = stamp(now);
    (snapshots || []).forEach((snap) => {
      const part = next.parts.find((item) => item.id === snap.id);
      if (!part) return;
      part.location = normalizeLocation(snap.location);
      part.history = normalizeHistory(snap.history);
      part.updatedAt = when;
    });
    return normalizeState(next);
  }

  function setPartStatus(state, id, status, now) {
    const next = clone(state);
    const part = next.parts.find((item) => item.id === id);
    if (!part || part.location.kind !== "build") return { state: normalizeState(next) };
    part.location = { kind: "build", id: part.location.id, status: normalizeStatus(status) };
    part.updatedAt = stamp(now);
    return { state: normalizeState(next) };
  }

  function changeQty(state, id, delta, now) {
    const next = clone(state);
    const part = next.parts.find((item) => item.id === id);
    if (!part) return { state: normalizeState(next) };
    part.quantity = Math.min(999, Math.max(1, (part.quantity || 1) + delta));
    part.updatedAt = stamp(now);
    return { state: normalizeState(next) };
  }

  function addBuild(state, input, now) {
    const next = clone(state);
    const when = stamp(now);
    const build = normalizeBuild({
      ...input,
      id: createId("build"),
      status: "active",
      completedAt: "",
      convertedGunId: "",
      createdAt: when,
      updatedAt: when
    });
    next.builds.unshift(build);
    return { state: normalizeState(next), id: build.id };
  }

  function updateBuild(state, id, input, now) {
    const next = clone(state);
    const build = next.builds.find((item) => item.id === id);
    if (!build) return { state: normalizeState(next) };
    const status = build.status;
    const completedAt = build.completedAt;
    const convertedGunId = build.convertedGunId;
    Object.assign(build, normalizeBuild({
      ...build,
      ...input,
      id: build.id,
      status,
      completedAt,
      convertedGunId,
      createdAt: build.createdAt,
      updatedAt: stamp(now)
    }));
    return { state: normalizeState(next) };
  }

  function deleteBuild(state, id, now) {
    const next = clone(state);
    const when = stamp(now);
    next.parts.forEach((part) => {
      if (part.location.kind === "build" && part.location.id === id) {
        part.history = normalizeHistory([...part.history, { at: when, text: "Moved to Spare parts" }]);
        part.location = { kind: "spare", id: null, status: null };
        part.updatedAt = when;
      }
    });
    next.builds = next.builds.filter((build) => build.id !== id);
    return { state: normalizeState(next) };
  }

  function duplicateBuild(state, id, now) {
    const next = clone(state);
    const build = next.builds.find((item) => item.id === id);
    if (!build) return { state: normalizeState(next), id: null };
    const when = stamp(now);
    const copy = normalizeBuild({
      ...build,
      id: createId("build"),
      name: clip(`${build.name} copy`, 80),
      status: "active",
      completedAt: "",
      convertedGunId: "",
      createdAt: when,
      updatedAt: when
    });
    next.builds.unshift(copy);
    return { state: normalizeState(next), id: copy.id };
  }

  function detectCaliber(text) {
    const src = String(text || "");
    for (let i = 0; i < CALIBER_PATTERNS.length; i += 1) {
      if (CALIBER_PATTERNS[i][0].test(src)) return CALIBER_PATTERNS[i][1];
    }
    return "";
  }

  function detectBarrel(text) {
    const match = String(text || "").match(/(\d{1,2}(?:\.\d+)?)\s*(?:"|″|in\b|inch)/i);
    return match ? match[1] : "";
  }

  function typeFromPlatform(platform) {
    const p = String(platform || "").toLowerCase();
    if (!p.trim()) return "";
    if (p.includes("ar-15") || p.includes("ar15")) return "AR-15";
    if (p.includes("pcc")) return "PCC";
    if (p.includes("dmr")) return "DMR";
    if (p.includes("pistol")) return "Pistol";
    if (p.includes("revolver")) return "Revolver";
    if (p.includes("shotgun")) return "Shotgun";
    if (p.includes("bolt")) return "Bolt rifle";
    if (p.includes("lever")) return "Lever rifle";
    return "Semi-auto rifle";
  }

  function completeBuild(state, buildId, now) {
    const next = clone(state);
    const build = next.builds.find((item) => item.id === buildId);
    if (!build) return { state: normalizeState(next), gunId: null, already: false };
    if (build.status === "complete" && build.convertedGunId && next.guns.some((gun) => gun.id === build.convertedGunId)) {
      return { state: normalizeState(next), gunId: build.convertedGunId, already: true };
    }
    const when = stamp(now);
    const gunId = createId("gun");
    const gun = normalizeGun({
      id: gunId,
      make: "",
      model: build.name,
      type: typeFromPlatform(build.platform),
      caliber: detectCaliber(`${build.name} ${build.platform}`),
      barrelLength: detectBarrel(build.name),
      serial: "",
      purchaseDate: "",
      purchasePrice: null,
      notes: [build.notes, "Converted from a build."].filter(Boolean).join("\n"),
      photos: [],
      createdAt: when,
      updatedAt: when
    });
    next.guns.unshift(gun);
    next.parts.forEach((part) => {
      if (part.location.kind !== "build" || part.location.id !== build.id) return;
      if (part.location.status !== "installed") return;
      part.history = normalizeHistory([...part.history, { at: when, text: `Moved to ${gunTitle(gun)}` }]);
      part.location = { kind: "gun", id: gunId, status: null };
      part.updatedAt = when;
    });
    build.status = "complete";
    build.completedAt = when;
    build.convertedGunId = gunId;
    build.updatedAt = when;
    return { state: normalizeState(next), gunId, already: false };
  }

  function addStarter(state, blueprint, now) {
    const next = clone(state);
    const when = stamp(now);
    const spec = blueprint || { guns: [], builds: [], parts: [] };
    const gunIds = {};
    const buildIds = {};
    (spec.builds || []).forEach((item) => {
      const id = createId("build");
      buildIds[item.key] = id;
      next.builds.push(normalizeBuild({
        id,
        name: item.name,
        platform: item.platform,
        notes: item.notes,
        status: "active",
        createdAt: when,
        updatedAt: when
      }));
    });
    (spec.guns || []).forEach((item) => {
      const id = createId("gun");
      gunIds[item.key] = id;
      next.guns.push(normalizeGun({
        id,
        make: item.make,
        model: item.model,
        type: item.type,
        caliber: item.caliber,
        barrelLength: item.barrelLength,
        notes: item.notes,
        serial: "",
        purchaseDate: "",
        purchasePrice: null,
        photos: [],
        createdAt: when,
        updatedAt: when
      }));
    });
    (spec.parts || []).forEach((item) => {
      let location = { kind: "spare", id: null, status: null };
      if (item.on && item.on.kind === "gun" && gunIds[item.on.key]) {
        location = { kind: "gun", id: gunIds[item.on.key], status: null };
      } else if (item.on && item.on.kind === "build" && buildIds[item.on.key]) {
        location = { kind: "build", id: buildIds[item.on.key], status: normalizeStatus(item.status || "planned") };
      }
      next.parts.push(normalizePart({
        name: item.name,
        brand: item.brand,
        category: item.category,
        quantity: item.quantity || 1,
        platform: item.platform || "",
        notes: item.notes || "",
        price: item.price == null ? null : item.price,
        link: item.link || "",
        photo: "",
        location,
        history: [{ at: when, text: `Added to ${locationLabel(next, location)}` }],
        createdAt: when,
        updatedAt: when
      }));
    });
    next.settings.starterOffered = true;
    const normalized = normalizeState(next);
    return {
      state: normalized,
      counts: {
        guns: (spec.guns || []).length,
        builds: (spec.builds || []).length,
        parts: (spec.parts || []).length
      }
    };
  }

  function markStarterOffered(state) {
    const next = clone(state);
    next.settings.starterOffered = true;
    return normalizeState(next);
  }

  function searchRecords(state, query, filter) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return [];
    const want = filter && filter !== "all" ? filter : "all";
    const results = [];
    if (want === "all" || want === "guns") {
      state.guns.forEach((gun) => {
        const text = [gun.make, gun.model, gun.type, gun.caliber, gun.barrelLength, gun.notes].join(" ").toLowerCase();
        const serialHit = Boolean(gun.serial && gun.serial.toLowerCase().includes(q));
        if (!text.includes(q) && !serialHit) return;
        results.push({
          kind: "gun",
          id: gun.id,
          title: gunTitle(gun),
          subtitle: gunSubtitle(gun),
          serialOnly: serialHit && !text.includes(q)
        });
      });
    }
    if (want === "all" || want === "parts") {
      state.parts.forEach((part) => {
        const blob = [part.name, part.brand, categoryLabel(part.category), part.platform, part.notes, part.link].join(" ").toLowerCase();
        if (!blob.includes(q)) return;
        results.push({
          kind: "part",
          id: part.id,
          title: part.name || "Untitled part",
          subtitle: [partSubtitle(part), locationLabel(state, part.location)].filter(Boolean).join(" · "),
          serialOnly: false
        });
      });
    }
    if (want === "all" || want === "builds") {
      state.builds.forEach((build) => {
        const names = partsFor(state, "build", build.id).map((part) => part.name).join(" ");
        const blob = [build.name, build.platform, build.notes, names].join(" ").toLowerCase();
        if (!blob.includes(q)) return;
        results.push({
          kind: "build",
          id: build.id,
          title: build.name || "Untitled build",
          subtitle: [build.platform, build.status === "complete" ? "Complete" : "In progress"].filter(Boolean).join(" · "),
          serialOnly: false
        });
      });
    }
    return results.slice(0, 80);
  }

  function csvCell(value) {
    let str = String(value ?? "");
    if (/^[=+\-@]/.test(str)) str = `'${str}`;
    if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  }

  function insuranceCsv(state) {
    const headers = ["Record", "Name", "Make", "Model", "Brand", "Category", "Type", "Caliber", "Barrel", "Serial", "Quantity", "Platform", "Location", "Status", "Purchase date", "Unit price", "Link", "Notes"];
    const lines = [headers.join(",")];
    state.guns.forEach((gun) => {
      lines.push([
        "Gun", gunTitle(gun), gun.make, gun.model, "", "", gun.type, gun.caliber, gun.barrelLength, gun.serial,
        "1", "", "Safe", "", gun.purchaseDate, gun.purchasePrice == null ? "" : String(gun.purchasePrice), "", gun.notes
      ].map(csvCell).join(","));
    });
    state.parts.forEach((part) => {
      lines.push([
        "Part", part.name, "", "", part.brand, categoryLabel(part.category), "", "", "", "",
        String(part.quantity || 1), part.platform, locationLabel(state, part.location),
        part.location.kind === "build" ? statusLabel(part.location.status) : "",
        "", part.price == null ? "" : String(part.price), part.link, part.notes
      ].map(csvCell).join(","));
    });
    state.builds.forEach((build) => {
      lines.push([
        "Build", build.name, "", "", "", "", "", "", "", "", "", build.platform,
        build.status === "complete" ? "Complete" : "In progress", "", "", "", "", build.notes
      ].map(csvCell).join(","));
    });
    return lines.join("\n");
  }

  function buildBackup(state) {
    return {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      appState: clone(normalizeState(state))
    };
  }

  function parseBackup(input) {
    let data = input;
    if (typeof input === "string") {
      if (input.length > 40000000) throw new Error("That backup is too large for this phone.");
      try {
        data = JSON.parse(input);
      } catch (err) {
        throw new Error("That file is not valid JSON.");
      }
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("That file is not a Virtual Gun Safe backup.");
    }
    if (data.format !== BACKUP_FORMAT) throw new Error("That file is not a Virtual Gun Safe backup.");
    const version = Number(data.version);
    if (!version || version > BACKUP_VERSION) {
      throw new Error("This backup is from a newer version of Virtual Gun Safe.");
    }
    if (!data.appState || typeof data.appState !== "object") {
      throw new Error("This backup does not contain a safe.");
    }
    return normalizeState(data.appState);
  }

  function extractUrl(text) {
    const match = String(text || "").match(/https?:\/\/[^\s<>"']+/i);
    if (!match) return "";
    return match[0].replace(/[),.;]+$/g, "").slice(0, 2000);
  }

  function phraseInText(text, phrase) {
    const needle = String(phrase || "").trim();
    if (needle.length < 2) return false;
    const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(String(text || ""));
  }

  function bestLabeled(text, items) {
    const hits = (items || []).filter((item) => item && phraseInText(text, item.label));
    hits.sort((a, b) => String(b.label).length - String(a.label).length);
    return hits[0] || null;
  }

  function matchListing(title, brandHint, catalog) {
    const src = catalog || {};
    const text = `${title || ""} ${brandHint || ""}`.replace(/\s+/g, " ").trim();
    const make = brandInText(text, src.makes || []);
    const models = src.models || [];
    const gunModels = models.filter((item) => item && item.domain === "gun");
    const scopedGuns = make
      ? gunModels.filter((item) => !item.make || String(item.make).toLowerCase() === make.toLowerCase())
      : gunModels;
    const gunHit = bestLabeled(text, scopedGuns) || bestLabeled(text, gunModels);
    const partHit = bestLabeled(text, models.filter((item) => item && item.domain === "part"));
    const caliber = detectCaliber(text) || (gunHit && gunHit.caliber) || "";
    let platform = "";
    (src.platforms || []).forEach((item) => {
      if (!platform && phraseInText(text, item)) platform = item;
    });
    if (!platform && gunHit && (src.platforms || []).some((item) => String(item).toLowerCase() === String(gunHit.type || "").toLowerCase())) {
      platform = gunHit.type;
    }
    const brand = (partHit && partHit.make) || brandInText(text, src.brands || []) || String(brandHint || "").trim();
    return {
      make: make || (gunHit && gunHit.make) || "",
      model: (gunHit && gunHit.label) || (partHit && partHit.label) || "",
      caliber,
      type: (gunHit && gunHit.type) || "",
      barrelLength: (gunHit && gunHit.barrelLength) || "",
      brand,
      category: (partHit && partHit.category) || "",
      platform: platform || ""
    };
  }

  function titleCaseWord(word) {
    if (!word) return "";
    if (/^(ii|iii|iv|ffp|sfp|moa|mrad|mrads|ar|lr|prc|blk|pcc|dmr|hd|lpvo)$/i.test(word)) {
      return word.toUpperCase();
    }
    if (/\d/.test(word)) {
      return word.replace(/[a-z]+/gi, (letters) => (letters.toLowerCase() === "x" ? "x" : letters));
    }
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  }

  function humanizeSlug(slug) {
    let text = "";
    try {
      text = decodeURIComponent(String(slug || ""));
    } catch (err) {
      text = String(slug || "");
    }
    text = text.replace(/\.(html?|php|aspx)$/i, "");
    text = text.replace(/(\d)-(\d)/g, "$1#$2");
    text = text.replace(/[-_+]+/g, " ");
    text = text.replace(/#/g, "-");
    text = text.replace(/\b\d{6,}\b/g, " ");
    text = text.replace(/\s+/g, " ").trim();
    return text.split(" ").map(titleCaseWord).filter(Boolean).join(" ");
  }

  function brandInText(text, brands) {
    const hay = String(text || "");
    const sorted = [...(brands || [])].sort((a, b) => b.length - a.length);
    for (let i = 0; i < sorted.length; i += 1) {
      const brand = String(sorted[i] || "").trim();
      if (brand.length < 2) continue;
      const needle = brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`(^|[^a-z0-9])${needle}([^a-z0-9]|$)`, "i");
      if (re.test(hay)) return brand;
    }
    return "";
  }

  function brandFromHost(hostname, brands) {
    const host = String(hostname || "").toLowerCase().replace(/^www\./, "");
    const sorted = [...(brands || [])].sort((a, b) => b.length - a.length);
    for (let i = 0; i < sorted.length; i += 1) {
      const brand = String(sorted[i] || "").trim();
      const compact = brand.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (compact.length < 4) continue;
      if (host.includes(compact)) return brand;
    }
    return "";
  }

  function bestSlug(pathname) {
    const parts = String(pathname || "").split("/").filter(Boolean);
    let best = "";
    let bestScore = 0;
    parts.forEach((part) => {
      const cleaned = part.replace(/\.(html?|php|aspx)$/i, "");
      const words = cleaned.split(/[-_+]/).filter((word) => /[a-z]/i.test(word) && word.length > 1);
      if (words.length > bestScore) {
        bestScore = words.length;
        best = cleaned;
      }
    });
    return bestScore >= 2 ? best : "";
  }

  function fallbackFromUrl(raw, brands) {
    const extracted = extractUrl(raw) || String(raw || "").trim();
    let url;
    try {
      url = new URL(extracted);
    } catch (err) {
      return null;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    const brandList = brands || [];
    const slug = bestSlug(url.pathname);
    const name = slug ? humanizeSlug(slug) : "";
    const host = url.hostname.replace(/^www\./, "");
    const brand = brandInText(name, brandList) || brandFromHost(host, brandList) || "";
    return {
      name: clip(name || `Product from ${host}`, 180),
      brand,
      price: null,
      imageUrl: "",
      source: "url",
      link: url.toString().slice(0, 2000)
    };
  }

  function cleanTitle(title) {
    let text = String(title || "").replace(/[®™]/g, "").replace(/\s+/g, " ").trim();
    text = text.replace(/\s+[|\-–—]\s+.*(amazon|primary arms|midway|opticsplanet|brownells|eurooptic|palmetto|cabela|bass pro|sportsman).*$/i, "");
    return clip(text, 180);
  }

  function parsePrice(value) {
    if (value == null || value === "") return null;
    if (typeof value === "number" && Number.isFinite(value)) return normalizePrice(value);
    const match = String(value).replace(/,/g, "").match(/(\d+(?:\.\d{1,2})?)/);
    if (!match) return null;
    return normalizePrice(match[1]);
  }

  function priceFromText(text) {
    const match = String(text || "").match(/\$\s?(\d{1,3}(?:,\d{3})+|\d{1,5})(?:\.(\d{2}))?/);
    if (!match) return null;
    return parsePrice(match[0]);
  }

  function usablePrice(value) {
    const n = parsePrice(value);
    if (n == null || n < 0.5 || n >= 100000) return null;
    return n;
  }

  function pricesFromJsonLd(ld) {
    const blocks = Array.isArray(ld) ? ld : (ld ? [ld] : []);
    const found = [];
    function consider(node) {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) {
        node.forEach(consider);
        return;
      }
      const type = String(node["@type"] || "");
      if (/offer/i.test(type)) {
        const n = usablePrice(node.lowPrice != null ? node.lowPrice : node.price);
        if (n != null) found.push(n);
      }
      if (node["@graph"]) consider(node["@graph"]);
      if (node.offers) consider(node.offers);
      if (node.priceSpecification) consider(node.priceSpecification);
    }
    blocks.forEach((block) => {
      if (typeof block === "string") {
        try {
          consider(JSON.parse(block));
        } catch (err) {
          /* ignore a script that is not JSON */
        }
        return;
      }
      consider(block);
    });
    return found;
  }

  function amazonAsin(url) {
    let host = "";
    let text = String(url || "");
    try {
      const parsed = new URL(text);
      host = parsed.hostname.replace(/^www\./, "");
      text = `${parsed.pathname}${parsed.search}`;
    } catch (err) {
      return "";
    }
    if (!/(^|\.)amazon\.[a-z.]+$/i.test(host) && host !== "amzn.to") return "";
    const match = text.match(/\/(?:dp|gp\/product|gp\/aw\/d|product)\/([A-Z0-9]{10})(?:[/?#]|$)/i)
      || text.match(/\/clp\/([A-Z0-9]{10})(?:[/?#]|$)/i)
      || text.match(/[?&]asin=([A-Z0-9]{10})(?:&|$)/i);
    return match ? match[1].toUpperCase() : "";
  }

  function siteHost(url) {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch (err) {
      return "this site";
    }
  }

  function isWallTitle(title) {
    return /gdpr|captcha|access denied|just a moment|robot check|are you a human|pardon our interruption|attention required|verify you are human|enable javascript/i.test(String(title || ""));
  }

  function isBlockedLookup(json) {
    if (!json || typeof json !== "object") return false;
    if (json.code === "EPROXYNEEDED") return true;
    const blob = `${json.message || ""} ${JSON.stringify(json.data || "")}`;
    return /antibot|captcha|cloudflare|akamai/i.test(blob);
  }

  function imageFromMeta(data) {
    const image = data && data.image;
    const url = typeof image === "string" ? image : image && image.url;
    if (typeof url === "string" && /^https?:\/\//i.test(url)) return url.slice(0, 2000);
    return "";
  }

  function blockedListing(pageUrl, brands) {
    const fallback = fallbackFromUrl(pageUrl, brands) || {
      name: "Product",
      brand: "",
      price: null,
      imageUrl: "",
      source: "url",
      link: clip(pageUrl, 2000)
    };
    const host = siteHost(pageUrl);
    const asin = amazonAsin(pageUrl);
    const name = asin && /amazon\.com/i.test(fallback.name || "") ? `Amazon ${asin}` : fallback.name;
    return {
      ...fallback,
      name,
      price: null,
      imageUrl: "",
      priceStatus: "blocked",
      asin,
      note: `Couldn't read the price from ${host}. The site blocked the lookup. Enter it manually.`
    };
  }

  function metaFromMicrolink(json, pageUrl, brands) {
    if (isBlockedLookup(json)) return blockedListing(pageUrl, brands);
    if (!json || json.status !== "success" || !json.data) return null;
    const data = json.data;
    const resolved = typeof data.url === "string" && /^https?:\/\//i.test(data.url) ? data.url : pageUrl;
    const title = cleanTitle(data.title);
    if (!title || /^page not found$/i.test(title)) return null;
    if (isWallTitle(title)) {
      const blocked = blockedListing(resolved || pageUrl, brands);
      blocked.asin = amazonAsin(resolved) || amazonAsin(pageUrl) || blocked.asin;
      if (resolved && resolved !== pageUrl) blocked.link = clip(resolved, 2000);
      return blocked;
    }
    let host = "";
    try {
      host = new URL(pageUrl).hostname;
    } catch (err) {
      host = "";
    }
    const brand = brandInText(title, brands) || brandFromHost(host, brands) || brandFromHost(String(data.publisher || ""), brands) || "";
    const description = String(data.description || "");
    const ldPrice = pricesFromJsonLd(data.ld)[0];
    const price = usablePrice(ldPrice)
      || usablePrice(data.priceMeta)
      || usablePrice(data.lowPrice)
      || usablePrice(data.priceText)
      || usablePrice(data.amazon)
      || usablePrice(data.magento)
      || usablePrice(data.lead)
      || usablePrice(data.price)
      || priceFromText(description)
      || priceFromText(title);
    const asin = amazonAsin(resolved) || amazonAsin(pageUrl);
    let name = title;
    if (asin && /amazon\./i.test(resolved) && (!name || isWallTitle(name))) {
      const fromSlug = fallbackFromUrl(resolved, brands);
      name = (fromSlug && fromSlug.name && !/amazon\.com/i.test(fromSlug.name)) ? fromSlug.name : `Amazon ${asin}`;
    }
    return {
      name,
      brand,
      price,
      imageUrl: imageFromMeta(data),
      source: "lookup",
      link: clip(resolved || pageUrl, 2000),
      priceStatus: price == null ? "unavailable" : "found",
      asin,
      note: price == null
        ? `Couldn't read the price from ${siteHost(resolved || pageUrl)}. Enter it manually.`
        : ""
    };
  }

  function microlinkRequestUrl(productUrl) {
    const endpoint = new URL("https://api.microlink.io/");
    const params = {
      url: productUrl,
      "data.priceMeta.0.selector": 'meta[property="product:price:amount"]',
      "data.priceMeta.0.attr": "content",
      "data.priceMeta.1.selector": 'meta[property="og:price:amount"]',
      "data.priceMeta.1.attr": "content",
      "data.priceMeta.2.selector": 'meta[itemprop="price"]',
      "data.priceMeta.2.attr": "content",
      "data.priceMeta.3.selector": '[itemprop="price"]',
      "data.priceMeta.3.attr": "content",
      "data.priceText.selector": '[itemprop="price"]',
      "data.priceText.attr": "text",
      "data.lowPrice.selector": '[itemprop="lowPrice"]',
      "data.lowPrice.attr": "content",
      "data.amazon.selector": ".a-price .a-offscreen",
      "data.amazon.attr": "text",
      "data.magento.selector": "[data-price-amount]",
      "data.magento.attr": "data-price-amount",
      "data.lead.selector": ".product-views-price-lead",
      "data.lead.attr": "text",
      "data.ld.selectorAll": 'script[type="application/ld+json"]',
      "data.ld.attr": "text"
    };
    Object.keys(params).forEach((key) => endpoint.searchParams.set(key, params[key]));
    return endpoint.toString();
  }

  return {
    SCHEMA_VERSION,
    BACKUP_FORMAT,
    BACKUP_VERSION,
    CATEGORIES,
    GUN_TYPES,
    QUICK_CALIBERS,
    STATUSES,
    clone,
    createId,
    emptyState,
    normalizeState,
    isEmptyInventory,
    gunTitle,
    gunSubtitle,
    barrelLabel,
    partSubtitle,
    categoryLabel,
    statusLabel,
    locationLabel,
    maskSerial,
    formatMoney,
    partsFor,
    summary,
    buildCosts,
    remember,
    suggestionsFor,
    modelSuggestions,
    addGun,
    updateGun,
    deleteGun,
    duplicateGun,
    addPart,
    updatePart,
    deletePart,
    duplicatePart,
    moveParts,
    restoreParts,
    setPartStatus,
    changeQty,
    addBuild,
    updateBuild,
    deleteBuild,
    duplicateBuild,
    detectCaliber,
    detectBarrel,
    typeFromPlatform,
    completeBuild,
    addStarter,
    markStarterOffered,
    searchRecords,
    insuranceCsv,
    buildBackup,
    parseBackup,
    extractUrl,
    amazonAsin,
    matchListing,
    humanizeSlug,
    brandInText,
    fallbackFromUrl,
    metaFromMicrolink,
    microlinkRequestUrl,
    normalizePrice
  };
});
