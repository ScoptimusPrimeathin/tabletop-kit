// =============================================================
// store.js — saving data on the device (IndexedDB)
// -------------------------------------------------------------
// IndexedDB is the browser's built-in database. It survives app
// restarts and works fully offline. iOS treats it as more
// "permanent" than localStorage, which is why we use it.
//
// We keep it dead simple: one "object store" used as a key → value
// map. Keys are things like "settings", "log", "tables".
//
// IndexedDB's own API is callback-based and awkward, so we wrap
// each operation in a Promise. That lets the rest of the app
// write   const x = await get('settings');
// =============================================================

const DB_NAME = 'tabletop-kit';
const STORE = 'kv';
let dbPromise = null; // opened once, then reused

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    // Runs the first time (or when the version number goes up):
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => {
      req.result.onclose = forget; // the browser closed it on us
      resolve(req.result);
    };
    req.onerror = () => reject(req.error);
  });
  dbPromise.catch(forget); // failed to open: try afresh next time
  return dbPromise;
}
const forget = () => { dbPromise = null; };

/**
 * Do something with the database. iPadOS sometimes drops the connection
 * while the app is in the background, and then every call on the old one
 * fails. So when something goes wrong, connect again and try once more.
 *   use(store) → a request whose result we want (or nothing)
 * Everything use() does is one transaction: all of it is saved, or none.
 */
async function run(mode, use) {
  const once = async () => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      let req;
      try { req = use(tx.objectStore(STORE)); } catch (e) { tx.abort(); reject(e); return; } // or the first half would still be saved
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = tx.onabort = () => reject(tx.error || req?.error || new Error('The database stopped.')); // a full device only aborts
    });
  };
  try { return await once(); } catch { forget(); return once(); }
}

/** Read one value (undefined if not saved yet). */
export const get = (key) => run('readonly', (s) => s.get(key));

/** Save one value (any plain object/array/string/number). */
export const set = (key, value) => setAll([[key, value]]);

/** Save several values, [[key, value], …]: all of them or none. */
export const setAll = (pairs) => run('readwrite', (s) => { pairs.forEach(([key, value]) => s.put(value, key)); });

/**
 * Ask the browser not to auto-delete our data when space runs low.
 * Safari may say no; the app still works, it just means backups
 * (Settings → Export backup) matter more.
 */
export async function requestPersistence() {
  if (navigator.storage && navigator.storage.persist) {
    try { return await navigator.storage.persist(); } catch { return false; }
  }
  return false;
}
