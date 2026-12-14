/**
 * Bundled quick-picks. No network. The app also remembers what you type.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.SafeCatalog = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const makes = [
    "Tikka", "Savage", "CZ", "Extar", "Ruger", "Bergara", "Browning", "Winchester", "Remington",
    "Howa", "Weatherby", "Christensen Arms", "Seekins", "Daniel Defense", "BCM", "Aero Precision",
    "Geissele", "Palmetto State Armory", "Anderson", "Faxon", "Ballistic Advantage", "Colt",
    "Smith & Wesson", "Glock", "Sig Sauer", "Beretta", "Springfield", "Walther", "HK", "FN", "IWI",
    "Canik", "Mossberg", "Benelli"
  ];

  const accessoryBrands = [
    "Vortex", "Leupold", "Nightforce", "Primary Arms", "Holosun", "Trijicon", "EOTech", "Aimpoint",
    "Burris", "Athlon", "Steiner", "Zeiss", "Swarovski", "Bushnell", "Arken", "Maven",
    "Streamlight", "SureFire", "Modlite", "Cloud Defensive", "Arisaka", "Olight", "Inforce",
    "Magpul", "B5 Systems", "BCM", "Radian", "Dead Air", "SilencerCo", "Thunder Beast",
    "Harris", "Atlas", "Timney", "TriggerTech", "LaRue", "Scalarworks", "Reptilia", "Unity"
  ];

  const brands = [];
  [...makes, ...accessoryBrands].forEach((brand) => {
    if (!brands.some((item) => item.toLowerCase() === brand.toLowerCase())) brands.push(brand);
  });

  const types = ["Bolt rifle", "AR-15", "DMR", "PCC", "Pistol", "Revolver", "Shotgun", "Semi-auto rifle", "Lever rifle"];

  const calibers = [
    ".308 Win", "6.5 PRC", ".22 LR", "5.56 NATO", ".223 Rem", "6mm ARC", "9mm", ".300 BLK",
    "6.5 Creedmoor", ".30-06 Sprg", ".270 Win", "7mm Rem Mag", ".300 Win Mag", "12 gauge", "20 gauge",
    ".45 ACP", "10mm Auto", ".40 S&W", ".380 ACP", ".357 Mag", ".38 Special", "7.62x39", ".243 Win",
    ".17 HMR", ".22 WMR", "6.5 Grendel", ".224 Valkyrie", ".350 Legend"
  ];

  const platforms = ["AR-15", "AR-10", "AK", "Bolt rifle", "PCC", "Glock", "1911", "Shotgun", "Tikka T3x", "Savage 110", "CZ 457"];

  const partNames = ["Factory mount", "Red dot magnifier", "Weapon light", "Sling", "Bipod", "Magazine"];

  function gun(make, label, extra) {
    return Object.assign({ label, make, domain: "gun", type: "", caliber: "", barrelLength: "", category: "" }, extra || {});
  }

  function part(make, label, category) {
    return { label, make, domain: "part", type: "", caliber: "", barrelLength: "", category };
  }

  const models = [
    gun("Tikka", "T3x Lite", { type: "Bolt rifle", barrelLength: "22.4" }),
    gun("Tikka", "T3x CTR", { type: "Bolt rifle", barrelLength: "20" }),
    gun("Tikka", "T3x Superlite", { type: "Bolt rifle" }),
    gun("Savage", "110 Apex", { type: "Bolt rifle" }),
    gun("Savage", "110", { type: "Bolt rifle" }),
    gun("Savage", "Axis", { type: "Bolt rifle" }),
    gun("CZ", "457 Varmint", { type: "Bolt rifle", caliber: ".22 LR", barrelLength: "20.5" }),
    gun("CZ", "457", { type: "Bolt rifle", caliber: ".22 LR" }),
    gun("CZ", "457 Pro Varmint", { type: "Bolt rifle", caliber: ".22 LR" }),
    gun("Extar", "EP9", { type: "PCC", caliber: "9mm", barrelLength: "6.5" }),
    gun("Ruger", "10/22", { type: "Semi-auto rifle", caliber: ".22 LR", barrelLength: "18.5" }),
    gun("Ruger", "American", { type: "Bolt rifle" }),
    gun("Bergara", "B-14", { type: "Bolt rifle" }),
    gun("Daniel Defense", "DDM4 V7", { type: "AR-15", caliber: "5.56 NATO", barrelLength: "16" }),
    gun("BCM", "Recce 16", { type: "AR-15", caliber: "5.56 NATO", barrelLength: "16" }),
    gun("Glock", "19", { type: "Pistol", caliber: "9mm" }),
    gun("Glock", "17", { type: "Pistol", caliber: "9mm" }),
    gun("Glock", "43X", { type: "Pistol", caliber: "9mm" }),
    gun("Sig Sauer", "P320", { type: "Pistol", caliber: "9mm" }),
    gun("Sig Sauer", "P365", { type: "Pistol", caliber: "9mm" }),
    gun("Smith & Wesson", "M&P 15", { type: "AR-15", caliber: "5.56 NATO" }),
    gun("Mossberg", "500", { type: "Shotgun", caliber: "12 gauge" }),
    gun("Mossberg", "590", { type: "Shotgun", caliber: "12 gauge" }),
    gun("Remington", "700", { type: "Bolt rifle" }),
    part("Vortex", "Diamondback Tactical", "scope"),
    part("Vortex", "Crossfire II", "scope"),
    part("Vortex", "Viper PST Gen II", "scope"),
    part("Vortex", "Strike Eagle", "scope"),
    part("Vortex", "Razor HD", "scope"),
    part("Leupold", "VX-Freedom", "scope"),
    part("Leupold", "VX-3HD", "scope"),
    part("Nightforce", "NX8", "scope"),
    part("Primary Arms", "SLx 1-6", "scope"),
    part("Sig Sauer", "Romeo 5", "red-dot"),
    part("Sig Sauer", "Romeo 4T", "red-dot"),
    part("Holosun", "510C", "red-dot"),
    part("Holosun", "507C", "red-dot"),
    part("Aimpoint", "PRO", "red-dot"),
    part("Aimpoint", "T2", "red-dot"),
    part("EOTech", "EXPS3", "red-dot"),
    part("Trijicon", "MRO", "red-dot"),
    part("Vortex", "Micro 3X", "magnifier"),
    part("Holosun", "HM3X", "magnifier"),
    part("Sig Sauer", "Juliet 3", "magnifier"),
    part("EOTech", "G45", "magnifier"),
    part("Streamlight", "HL-X", "light"),
    part("Streamlight", "ProTac Rail Mount", "light"),
    part("SureFire", "M600", "light"),
    part("Modlite", "PLHv2", "light"),
    part("Cloud Defensive", "REIN", "light"),
    part("Arisaka", "300 Series", "light"),
    part("Magpul", "MS1", "sling"),
    part("Magpul", "MOE SL", "grip"),
    part("BCM", "Gunfighter", "grip"),
    part("Harris", "S-BRM", "bipod"),
    part("SilencerCo", "Omega 300", "suppressor"),
    part("Dead Air", "Sandman", "suppressor")
  ];

  return { makes, brands, types, calibers, platforms, partNames, models };
});
