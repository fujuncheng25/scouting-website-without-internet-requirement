/**
 * db.js — IndexedDB wrapper for offline scouting storage
 *
 * Stores:
 *   matchRecords   - match scouting entries (status: 'pending' | 'synced' | 'failed')
 *   pitRecords     - pit scouting entries
 *   cache          - miscellaneous key/value cache (events list, teams, etc.)
 */

const DB_NAME    = 'ScoutingDB';
const DB_VERSION = 2;

let _db = null;

function openDB() {
  if (_db) return Promise.resolve(_db);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (e) => {
      const db = e.target.result;

      if (!db.objectStoreNames.contains('matchRecords')) {
        const ms = db.createObjectStore('matchRecords', { keyPath: 'localId' });
        ms.createIndex('status', 'status', { unique: false });
        ms.createIndex('teamNumber', 'teamNumber', { unique: false });
        ms.createIndex('createdAt', 'createdAt', { unique: false });
      }

      if (!db.objectStoreNames.contains('pitRecords')) {
        const ps = db.createObjectStore('pitRecords', { keyPath: 'localId' });
        ps.createIndex('status', 'status', { unique: false });
        ps.createIndex('teamNumber', 'teamNumber', { unique: false });
      }

      if (!db.objectStoreNames.contains('cache')) {
        db.createObjectStore('cache', { keyPath: 'key' });
      }
    };

    req.onsuccess = (e) => { _db = e.target.result; resolve(_db); };
    req.onerror   = (e) => reject(e.target.error);
  });
}

function txStore(storeName, mode = 'readonly') {
  return openDB().then(db => db.transaction(storeName, mode).objectStore(storeName));
}

function promisifyRequest(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
  });
}

/* ---- Generic helpers ---- */

function dbGetAll(storeName) {
  return txStore(storeName).then(store => promisifyRequest(store.getAll()));
}

function dbGet(storeName, key) {
  return txStore(storeName).then(store => promisifyRequest(store.get(key)));
}

function dbPut(storeName, record) {
  return txStore(storeName, 'readwrite').then(store => promisifyRequest(store.put(record)));
}

function dbDelete(storeName, key) {
  return txStore(storeName, 'readwrite').then(store => promisifyRequest(store.delete(key)));
}

function dbGetByIndex(storeName, indexName, value) {
  return txStore(storeName).then(store => {
    const idx = store.index(indexName);
    return promisifyRequest(idx.getAll(value));
  });
}

/* ---- Match Records ---- */

const MatchRecords = {
  generateId() {
    return 'mr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  },

  async save(record) {
    if (!record.localId) record.localId = this.generateId();
    if (!record.createdAt) record.createdAt = new Date().toISOString();
    record.status = record.status || 'pending';
    await dbPut('matchRecords', record);
    return record.localId;
  },

  getAll()              { return dbGetAll('matchRecords'); },
  get(localId)          { return dbGet('matchRecords', localId); },
  delete(localId)       { return dbDelete('matchRecords', localId); },
  getPending()          { return dbGetByIndex('matchRecords', 'status', 'pending'); },
  getSynced()           { return dbGetByIndex('matchRecords', 'status', 'synced'); },

  async markSynced(localId, serverId) {
    const rec = await this.get(localId);
    if (rec) { rec.status = 'synced'; rec.serverId = serverId; await dbPut('matchRecords', rec); }
  },
  async markFailed(localId, err) {
    const rec = await this.get(localId);
    if (rec) { rec.status = 'failed'; rec.lastError = err; await dbPut('matchRecords', rec); }
  },
};

/* ---- Pit Records ---- */

const PitRecords = {
  generateId() {
    return 'pit_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  },

  async save(record) {
    if (!record.localId) record.localId = this.generateId();
    if (!record.createdAt) record.createdAt = new Date().toISOString();
    record.status = record.status || 'pending';
    await dbPut('pitRecords', record);
    return record.localId;
  },

  getAll()        { return dbGetAll('pitRecords'); },
  get(localId)    { return dbGet('pitRecords', localId); },
  delete(localId) { return dbDelete('pitRecords', localId); },
  getPending()    { return dbGetByIndex('pitRecords', 'status', 'pending'); },

  async markSynced(localId, serverId) {
    const rec = await this.get(localId);
    if (rec) { rec.status = 'synced'; rec.serverId = serverId; await dbPut('pitRecords', rec); }
  },
  async markFailed(localId, err) {
    const rec = await this.get(localId);
    if (rec) { rec.status = 'failed'; rec.lastError = err; await dbPut('pitRecords', rec); }
  },
};

/* ---- Cache ---- */

const Cache = {
  async set(key, value, ttlSeconds = 3600) {
    await dbPut('cache', { key, value, expiresAt: Date.now() + ttlSeconds * 1000 });
  },
  async get(key) {
    const item = await dbGet('cache', key);
    if (!item) return null;
    if (item.expiresAt && Date.now() > item.expiresAt) { await dbDelete('cache', key); return null; }
    return item.value;
  },
  delete(key) { return dbDelete('cache', key); },
};
