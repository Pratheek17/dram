/**
 * Dram — IndexedDB wrapper
 * Handles all CRUD operations for tastings.
 */
const DramDB = (() => {
  const DB_NAME = 'dram';
  const DB_VERSION = 1;
  const STORE = 'tastings';
  let db = null;

  function open() {
    return new Promise((resolve, reject) => {
      if (db) return resolve(db);
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = e => {
        const d = e.target.result;
        if (!d.objectStoreNames.contains(STORE)) {
          const store = d.createObjectStore(STORE, { keyPath: 'id' });
          store.createIndex('date', 'date');
          store.createIndex('category', 'category');
          store.createIndex('rating', 'rating');
          store.createIndex('name', 'name');
        }
      };
      req.onsuccess = e => { db = e.target.result; resolve(db); };
      req.onerror = e => reject(e.target.error);
    });
  }

  function tx(mode) {
    return db.transaction(STORE, mode).objectStore(STORE);
  }

  function promisify(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function getAll() {
    await open();
    return promisify(tx('readonly').getAll());
  }

  async function get(id) {
    await open();
    return promisify(tx('readonly').get(id));
  }

  async function put(tasting) {
    await open();
    return promisify(tx('readwrite').put(tasting));
  }

  async function remove(id) {
    await open();
    return promisify(tx('readwrite').delete(id));
  }

  async function exportAll() {
    const all = await getAll();
    return JSON.stringify(all, null, 2);
  }

  async function importAll(jsonStr) {
    const items = JSON.parse(jsonStr);
    if (!Array.isArray(items)) throw new Error('Invalid format');
    await open();
    const store = tx('readwrite');
    for (const item of items) {
      store.put(item);
    }
    return new Promise((resolve, reject) => {
      store.transaction.oncomplete = () => resolve(items.length);
      store.transaction.onerror = () => reject(store.transaction.error);
    });
  }

  return { open, getAll, get, put, remove, exportAll, importAll };
})();
