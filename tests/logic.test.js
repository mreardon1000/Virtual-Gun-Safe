const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const logic = require("../js/logic");
const catalog = require("../js/catalog");
const starter = require("../js/starter");

const NOW = "2026-01-15T12:00:00.000Z";

function loaded() {
  return logic.addStarter(logic.emptyState(), starter, NOW).state;
}

test("starter is optional data with the known guns and planned 300 BLK parts", () => {
  const empty = logic.emptyState();
  assert.equal(empty.settings.starterOffered, false);
  assert.equal(logic.isEmptyInventory(empty), true);
  const state = loaded();
  assert.equal(state.guns.length, 6);
  assert.deepEqual(state.guns.map((gun) => logic.gunTitle(gun)), [
    "Tikka T3x Lite",
    "Savage 110 Apex",
    "CZ 457 Varmint",
    "11.5\" AR-15",
    "ARC6",
    "Extar EP9"
  ]);
  const tikka = state.guns[0];
  const onTikka = logic.partsFor(state, "gun", tikka.id);
  assert.equal(onTikka.length, 1);
  assert.equal(onTikka[0].name, "Diamondback Tactical");
  assert.equal(onTikka[0].brand, "Vortex");
  const savage = state.guns[1];
  const onSavage = logic.partsFor(state, "gun", savage.id).map((part) => part.name).sort();
  assert.deepEqual(onSavage, ["Crossfire II", "Factory mount"]);
  const build = state.builds.find((item) => item.name === "300 BLK home defense");
  const planned = logic.partsFor(state, "build", build.id);
  assert.equal(planned.length, 3);
  assert.deepEqual(planned.map((part) => part.location.status), ["planned", "planned", "planned"]);
  const magnifier = planned.find((part) => part.category === "magnifier");
  const light = planned.find((part) => part.category === "light");
  assert.equal(magnifier.brand, "");
  assert.equal(light.brand, "");
  assert.equal(logic.partsFor(state, "spare").length, 0);
  assert.equal(state.settings.starterOffered, true);
});

test("loading starter again adds records and does not wipe the safe", () => {
  const once = loaded();
  const twice = logic.addStarter(once, starter, NOW).state;
  assert.equal(twice.guns.length, 12);
  assert.equal(twice.builds.length, 2);
});

test("backup round-trips guns, serials, photos, and settings", () => {
  let state = loaded();
  const gun = state.guns[0];
  state = logic.updateGun(state, gun.id, {
    serial: "TIK-1,234",
    purchasePrice: 899,
    photos: [{ id: "p1", dataUrl: "data:image/jpeg;base64,aaaa" }]
  }, NOW).state;
  state = logic.normalizeState({ ...state, settings: { showSerials: true, starterOffered: true } });
  const backup = logic.buildBackup(state);
  assert.equal(backup.format, "virtual-gun-safe-backup");
  const parsed = logic.parseBackup(JSON.stringify(backup));
  assert.equal(parsed.guns[0].serial, "TIK-1,234");
  assert.equal(parsed.guns[0].photos[0].dataUrl, "data:image/jpeg;base64,aaaa");
  assert.equal(parsed.settings.showSerials, true);
  assert.deepEqual(parsed.parts.map((part) => part.name), state.parts.map((part) => part.name));
  assert.throws(() => logic.parseBackup("[]"), /not a Virtual Gun Safe backup/);
  assert.throws(() => logic.parseBackup({ format: "virtual-gun-safe-backup", version: 9, appState: {} }), /newer version/);
});

test("normalize is idempotent and parks orphan parts in spares", () => {
  const state = loaded();
  assert.deepEqual(logic.normalizeState(logic.normalizeState(state)), logic.normalizeState(state));
  const orphan = logic.normalizeState({
    ...state,
    parts: state.parts.map((part) => ({ ...part, location: { kind: "gun", id: "missing", status: null } }))
  });
  assert.ok(orphan.parts.every((part) => part.location.kind === "spare"));
});

test("multi-assign moves several spares onto one gun and undo restores them", () => {
  let state = loaded();
  const a = logic.addPart(state, { name: "PMAG", category: "magazine", quantity: 5, location: { kind: "spare" } }, NOW);
  state = a.state;
  const b = logic.addPart(state, { name: "Sling", category: "sling", location: { kind: "spare" } }, NOW);
  state = b.state;
  const gun = state.guns.find((item) => item.model === "EP9");
  const moved = logic.moveParts(state, [a.id, b.id], { kind: "gun", id: gun.id }, NOW);
  assert.equal(moved.undo.length, 2);
  assert.ok(logic.partsFor(moved.state, "gun", gun.id).every((part) => part.location.kind === "gun"));
  const pmag = moved.state.parts.find((part) => part.id === a.id);
  assert.equal(pmag.quantity, 5);
  assert.match(pmag.history.at(-1).text, /Extar EP9/);
  const restored = logic.restoreParts(moved.state, moved.undo, NOW);
  assert.equal(restored.parts.find((part) => part.id === a.id).location.kind, "spare");
  const again = logic.moveParts(restored, [a.id], { kind: "spare" }, NOW);
  assert.equal(again.undo.length, 0);
});

test("assigning to a build records the chosen status", () => {
  let state = loaded();
  const added = logic.addPart(state, { name: "Charging handle", category: "other", location: { kind: "spare" } }, NOW);
  state = added.state;
  const build = state.builds[0];
  const moved = logic.moveParts(state, [added.id], { kind: "build", id: build.id, status: "ordered" }, NOW);
  const part = moved.state.parts.find((item) => item.id === added.id);
  assert.equal(part.location.status, "ordered");
  assert.match(part.history.at(-1).text, /Ordered/);
});

test("build totals split spent and remaining", () => {
  let state = loaded();
  const build = state.builds[0];
  const planned = logic.partsFor(state, "build", build.id)[0];
  state = logic.updatePart(state, planned.id, { price: 10, quantity: 3 }, NOW).state;
  const installed = logic.addPart(state, {
    name: "Brace",
    category: "stock",
    price: 5,
    quantity: 2,
    location: { kind: "build", id: build.id, status: "installed" }
  }, NOW);
  state = installed.state;
  const costs = logic.buildCosts(logic.partsFor(state, "build", build.id));
  assert.equal(costs.remaining, 30);
  assert.equal(costs.spent, 10);
  assert.equal(costs.total, 40);
  assert.ok(costs.unpriced >= 2);
});

test("completing a build moves only installed parts onto the new gun", () => {
  let state = loaded();
  const build = state.builds[0];
  const romeo = logic.partsFor(state, "build", build.id).find((part) => part.name === "Romeo 5");
  state = logic.setPartStatus(state, romeo.id, "installed", NOW).state;
  const done = logic.completeBuild(state, build.id, NOW);
  const gun = done.state.guns.find((item) => item.id === done.gunId);
  assert.equal(gun.model, "300 BLK home defense");
  assert.equal(gun.type, "AR-15");
  assert.equal(gun.caliber, ".300 BLK");
  assert.equal(logic.partsFor(done.state, "gun", gun.id).map((part) => part.name).join(","), "Romeo 5");
  const still = logic.partsFor(done.state, "build", build.id).map((part) => part.name).sort();
  assert.deepEqual(still, ["Red dot magnifier", "Weapon light"]);
  const second = logic.completeBuild(done.state, build.id, NOW);
  assert.equal(second.already, true);
  assert.equal(second.state.guns.length, done.state.guns.length);
});

test("deleting a gun releases its attachments to spare parts", () => {
  let state = loaded();
  const tikka = state.guns[0];
  state = logic.deleteGun(state, tikka.id, NOW).state;
  assert.ok(state.parts.some((part) => part.name === "Diamondback Tactical" && part.location.kind === "spare"));
  assert.equal(state.guns.some((gun) => gun.id === tikka.id), false);
});

test("duplicate keeps the physical item unique", () => {
  let state = loaded();
  const tikka = state.guns[0];
  state = logic.updateGun(state, tikka.id, { serial: "SECRET" }, NOW).state;
  const copy = logic.duplicateGun(state, tikka.id, NOW);
  const cloned = copy.state.guns.find((gun) => gun.id === copy.id);
  assert.equal(cloned.serial, "");
  assert.equal(cloned.make, "Tikka");
  assert.equal(logic.partsFor(copy.state, "gun", copy.id).length, 0);
  const part = copy.state.parts[0];
  const dupPart = logic.duplicatePart(copy.state, part.id, NOW);
  assert.equal(dupPart.state.parts.find((item) => item.id === dupPart.id).location.kind, "spare");
});

test("search finds calibers and hides serial-only matches behind a flag", () => {
  let state = loaded();
  const hits = logic.searchRecords(state, "6.5 prc", "all");
  assert.ok(hits.some((hit) => hit.title === "Savage 110 Apex"));
  const tikka = state.guns[0];
  state = logic.updateGun(state, tikka.id, { serial: "ZZ-999" }, NOW).state;
  const serialHits = logic.searchRecords(state, "zz-999", "guns");
  assert.equal(serialHits[0].serialOnly, true);
  assert.equal(serialHits[0].subtitle.includes("ZZ-999"), false);
});

test("insurance csv includes serials and escapes formulas", () => {
  let state = loaded();
  state = logic.updateGun(state, state.guns[0].id, { serial: "AB,12", notes: "He said \"ok\"" }, NOW).state;
  state = logic.addPart(state, { name: "=HYPERLINK(\"http://evil\")", category: "other", location: { kind: "spare" } }, NOW).state;
  const csv = logic.insuranceCsv(state);
  assert.match(csv, /AB,12/);
  assert.match(csv, /He said ""ok""/);
  assert.match(csv, /'=HYPERLINK/);
  assert.match(csv, /Tikka T3x Lite/);
});

test("mask serial and money formatting", () => {
  assert.equal(logic.maskSerial(""), "");
  assert.equal(logic.maskSerial("AB"), "••••");
  assert.equal(logic.maskSerial("ABC1234"), "••••1234");
  assert.equal(logic.formatMoney(1299.5), "$1,299.50");
  assert.equal(logic.formatMoney(null), "");
});

test("suggestions prefer what you have typed before", () => {
  let state = logic.remember(logic.emptyState(), { makes: "Tikka", models: "Custom Rifle" });
  const makes = logic.suggestionsFor(state, "make", "ti", catalog);
  assert.equal(makes[0], "Tikka");
  const models = logic.modelSuggestions(state, "t3", catalog, "gun", "Tikka");
  const lite = models.find((model) => model.label === "T3x Lite");
  assert.ok(lite);
  assert.equal(lite.barrelLength, "22.4");
  assert.ok(models.every((model) => !model.make || model.make === "Tikka"));
  const parts = logic.modelSuggestions(state, "romeo", catalog, "part", "");
  const romeo = parts.find((model) => model.label === "Romeo 5");
  assert.equal(romeo.make, "Sig Sauer");
  assert.equal(romeo.category, "red-dot");
});

test("link fallback reads a retailer slug and microlink requests only the url", () => {
  const fallback = logic.fallbackFromUrl(
    "https://www.primaryarms.com/vortex-diamondback-tactical-4-16x44-ffp",
    catalog.brands
  );
  assert.equal(fallback.name, "Vortex Diamondback Tactical 4-16x44 FFP");
  assert.equal(fallback.brand, "Vortex");
  assert.equal(fallback.source, "url");
  const weak = logic.fallbackFromUrl("https://www.amazon.com/dp/B0EXAMPLE", catalog.brands);
  assert.match(weak.name, /amazon\.com/);
  const shared = logic.extractUrl("Check this https://vortexoptics.com/vortex-diamondback-tactical-4-16x44-ffp-riflescope.html.");
  assert.equal(shared, "https://vortexoptics.com/vortex-diamondback-tactical-4-16x44-ffp-riflescope.html");
  const sheet = logic.extractUrl("Savage 110 Apex\nhttps://www.example.com/savage-110-apex-65-prc?ref=share\nFrom the share sheet");
  assert.equal(sheet, "https://www.example.com/savage-110-apex-65-prc?ref=share");
  const tikka = logic.matchListing("Tikka T3x Lite Stainless .308 Win", "", catalog);
  assert.equal(tikka.make, "Tikka");
  assert.equal(tikka.model, "T3x Lite");
  assert.equal(tikka.caliber, ".308 Win");
  assert.equal(tikka.type, "Bolt rifle");
  assert.equal(tikka.barrelLength, "22.4");
  const apex = logic.matchListing("Savage 110 Apex Hunter 6.5 PRC", "", catalog);
  assert.equal(apex.make, "Savage");
  assert.equal(apex.model, "110 Apex");
  assert.equal(apex.caliber, "6.5 PRC");
  const scope = logic.matchListing("Diamondback Tactical 4-16x44 FFP", "Vortex", catalog);
  assert.equal(scope.brand, "Vortex");
  assert.equal(scope.category, "scope");
  assert.equal(scope.model, "Diamondback Tactical");
  const request = new URL(logic.microlinkRequestUrl(shared));
  assert.equal(`${request.origin}${request.pathname}`, "https://api.microlink.io/");
  assert.equal(request.searchParams.get("url"), shared);
  const extraKeys = [...request.searchParams.keys()].filter((key) => key !== "url");
  assert.ok(extraKeys.length > 0);
  assert.ok(extraKeys.every((key) => key.startsWith("data.")));
  assert.equal(logic.amazonAsin("https://www.amazon.com/Vortex-Optics-Diamondback-Riflescope/dp/B0028NA8Q8"), "B0028NA8Q8");
  assert.equal(logic.amazonAsin("https://www.amazon.com/dp/B07T9GK7SR?ref=share"), "B07T9GK7SR");
  assert.equal(logic.amazonAsin("https://www.amazon.com/clp/B00HYRGN80"), "B00HYRGN80");
  assert.equal(logic.amazonAsin("https://www.midwayusa.com/product/1018392279"), "");
  const slugName = logic.fallbackFromUrl("https://www.amazon.com/Vortex-Optics-Diamondback-Riflescope/dp/B0028NA8Q8", catalog.brands);
  assert.equal(slugName.name, "Vortex Optics Diamondback Riflescope");
  const blocked = logic.metaFromMicrolink({
    status: "fail",
    code: "EPROXYNEEDED",
    data: { url: "antibot protection" }
  }, "https://www.cabelas.com/p/vortex-diamondback-rifle-scope", catalog.brands);
  assert.equal(blocked.priceStatus, "blocked");
  assert.equal(blocked.price, null);
  assert.match(blocked.note, /blocked the lookup/);
  assert.match(blocked.name, /Diamondback/);
  const midway = logic.metaFromMicrolink({
    status: "success",
    data: {
      title: "Vortex Optics Diamondback Tactical Rifle Scope 3-9x 40mm",
      url: "https://www.midwayusa.com/product/1018392279",
      image: { url: "https://media.example/scope.jpg" },
      ld: [JSON.stringify({ "@type": "Product", offers: { "@type": "Offer", price: 125.99, priceCurrency: "USD" } })]
    }
  }, "https://www.midwayusa.com/product/1018392279", catalog.brands);
  assert.equal(midway.price, 125.99);
  assert.equal(midway.priceStatus, "found");
  const arms = logic.metaFromMicrolink({
    status: "success",
    data: {
      title: "SIG Sauer Romeo 5 Gen 2 Red Dot Sight",
      priceMeta: "159.99",
      lead: "$159.99"
    }
  }, "https://www.primaryarms.com/sig-sauer-romeo-5-gen-ii-2-moa-green-dot-sight", catalog.brands);
  assert.equal(arms.price, 159.99);
  const short = logic.metaFromMicrolink({
    status: "success",
    data: {
      title: "Vortex Crossfire II Second Focal Plane Riflescopes",
      url: "https://www.amazon.com/clp/B00HYRGN80",
      image: { url: "https://m.media-amazon.com/images/I/scope.jpg" },
      amazon: "$139.00"
    }
  }, "https://amzn.to/3pW9MpE", catalog.brands);
  assert.equal(short.price, 139);
  assert.equal(short.asin, "B00HYRGN80");
  assert.equal(short.imageUrl, "https://m.media-amazon.com/images/I/scope.jpg");
  const dp = logic.metaFromMicrolink({
    status: "fail",
    code: "EPROXYNEEDED",
    message: "antibot protection"
  }, "https://www.amazon.com/Vortex-Optics-Diamondback-Riflescope/dp/B0028NA8Q8", catalog.brands);
  assert.equal(dp.priceStatus, "blocked");
  assert.equal(dp.asin, "B0028NA8Q8");
  assert.equal(dp.name, "Vortex Optics Diamondback Riflescope");
  assert.equal(dp.price, null);
  const bare = logic.metaFromMicrolink({
    status: "fail",
    code: "EPROXYNEEDED"
  }, "https://www.amazon.com/dp/B07T9GK7SR", catalog.brands);
  assert.equal(bare.asin, "B07T9GK7SR");
  assert.equal(bare.name, "Amazon B07T9GK7SR");
  assert.equal(bare.priceStatus, "blocked");
  const meta = logic.metaFromMicrolink({
    status: "success",
    data: {
      title: "Diamondback Tactical 4-16x44 FFP",
      publisher: "opticsplanet.com",
      description: "On sale for $339.49 today",
      image: { url: "https://example.com/scope.jpg" }
    }
  }, "https://vortexoptics.com/vortex-diamondback-tactical-4-16x44-ffp-riflescope.html", catalog.brands);
  assert.equal(meta.name, "Diamondback Tactical 4-16x44 FFP");
  assert.equal(meta.brand, "Vortex");
  assert.equal(meta.price, 339.49);
  assert.equal(meta.imageUrl, "https://example.com/scope.jpg");
  assert.equal(logic.metaFromMicrolink({ status: "success", data: { title: "Page not found" } }, shared, catalog.brands), null);
});

test("static files use relative paths so Pages and preview hosts both work", () => {
  const root = path.join(__dirname, "..");
  ["index.html", "styles.css", "manifest.webmanifest", "sw.js"].forEach((file) => {
    const text = fs.readFileSync(path.join(root, file), "utf8");
    assert.doesNotMatch(text, /(?:src|href)\s*=\s*["']\//);
    assert.doesNotMatch(text, /url\(\s*["']?\//);
  });
  const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  const app = fs.readFileSync(path.join(root, "js/app.js"), "utf8");
  const swBuild = sw.match(/APP_BUILD = "([^"]+)"/)[1];
  const appBuild = app.match(/APP_BUILD = "([^"]+)"/)[1];
  assert.equal(swBuild, appBuild);
  fs.readdirSync(path.join(root, "js")).filter((file) => file.endsWith(".js")).forEach((file) => {
    assert.match(sw, new RegExp(`\\./js/${file}`));
  });
  assert.match(fs.readFileSync(path.join(root, "index.html"), "utf8"), /manifest\.webmanifest/);
  assert.doesNotMatch(fs.readFileSync(path.join(root, "index.html"), "utf8"), /google|analytics|gtag/i);
});
