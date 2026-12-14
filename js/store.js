/**
 * One IndexedDB record for the whole safe, including photos.
 * Falls back to localStorage if IndexedDB is unavailable.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.SafeStore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const DB_NAME = "virtual-gun-safe";
  const STORE = "kv";
  const KEY = "state";
  const FALLBACK_KEY = "virtual_gun_safe_v1";

  function openDb() {
    return new Promise((resolve, reject) => {
      if (!globalThis.indexedDB) {
        reject(new Error("no-idb"));
        return;
      }
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("idb-open"));
    });
  }

  function idbGet() {
    return openDb().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const request = tx.objectStore(STORE).get(KEY);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error("idb-read"));
    }));
  }

  function idbPut(state) {
    return openDb().then((db) => new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(state, KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("idb-write"));
    }));
  }

  function readFallback() {
    try {
      const raw = localStorage.getItem(FALLBACK_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      return null;
    }
  }

  function writeFallback(state) {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(state));
  }

  async function load() {
    try {
      const stored = await idbGet();
      if (stored) return { state: stored, where: "idb" };
    } catch (err) {
      /* try localStorage */
    }
    const fallback = readFallback();
    if (fallback) return { state: fallback, where: "local" };
    return { state: null, where: "empty" };
  }

  async function save(state) {
    try {
      await idbPut(state);
      return "idb";
    } catch (err) {
      writeFallback(state);
      return "local";
    }
  }

  return { load, save, FALLBACK_KEY };
});
