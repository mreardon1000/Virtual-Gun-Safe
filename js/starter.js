/**
 * Optional first-run inventory. Nothing here is written until you choose Load.
 * Edit or delete any of it afterward; it is ordinary safe data.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.SafeStarter = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  return {
    label: "Known setup",
    guns: [
      { key: "tikka", make: "Tikka", model: "T3x Lite", type: "Bolt rifle", caliber: ".308 Win", barrelLength: "22.4", notes: "" },
      { key: "savage", make: "Savage", model: "110 Apex", type: "Bolt rifle", caliber: "6.5 PRC", barrelLength: "", notes: "" },
      { key: "cz", make: "CZ", model: "457 Varmint", type: "Bolt rifle", caliber: ".22 LR", barrelLength: "20.5", notes: "" },
      { key: "ar", make: "", model: "11.5\" AR-15", type: "AR-15", caliber: "5.56 NATO", barrelLength: "11.5", notes: "Duty/prep rifle" },
      { key: "arc", make: "", model: "ARC6", type: "DMR", caliber: "6mm ARC", barrelLength: "", notes: "Compact DMR" },
      { key: "ep9", make: "Extar", model: "EP9", type: "PCC", caliber: "9mm", barrelLength: "6.5", notes: "" }
    ],
    builds: [
      {
        key: "blk",
        name: "300 BLK home defense",
        platform: "AR-15",
        notes: "Home defense AR. The Romeo 5, magnifier, and weapon light start here as planned parts. Move them if they already live somewhere else."
      }
    ],
    parts: [
      { name: "Diamondback Tactical", brand: "Vortex", category: "scope", on: { kind: "gun", key: "tikka" } },
      { name: "Crossfire II", brand: "Vortex", category: "scope", on: { kind: "gun", key: "savage" } },
      { name: "Factory mount", brand: "", category: "mount", on: { kind: "gun", key: "savage" } },
      { name: "Romeo 5", brand: "Sig Sauer", category: "red-dot", status: "planned", on: { kind: "build", key: "blk" } },
      { name: "Red dot magnifier", brand: "", category: "magnifier", status: "planned", on: { kind: "build", key: "blk" } },
      { name: "Weapon light", brand: "", category: "light", status: "planned", on: { kind: "build", key: "blk" } }
    ]
  };
});
