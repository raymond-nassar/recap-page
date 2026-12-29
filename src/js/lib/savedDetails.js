// Only the local commit uses schema 5. The store, recovery journal and portable files all see
// the exact original JSON, never an issue map that needs the network to become complete.
import { KEY, READER_RESTORE_KEYS, SALVAGE_KEY, narrowJson } from '../storage.js';
import { SCHEMA_VERSION } from './model.js';

const DATABASE = 'mrt-saved-details-v1';
const VERSIONS = 'versions';
const RETIRED = 'retired';
const RETAIN_MS = 24 * 60 * 60 * 1000;
const READER_KEYS = Object.values(READER_RESTORE_KEYS);
const LOCAL_SCHEMA = 5;
const INLINE_BYTES = 512 * 1024;
const encoder = new TextEncoder();
export const DETAILS_UNAVAILABLE = "We couldn't open your saved comic details. Reopen the app to try again.";

function unavailable(cause) {
  return Object.assign(new Error(DETAILS_UNAVAILABLE, { cause }), { name: 'SavedDetailsError' });
}

function versions(factory) {
  async function run(mode, operation) {
    const db = await new Promise((resolve, reject) => {
      const request = factory.open(DATABASE, 1);
      let active = true;
      const timer = setTimeout(() => { active = false; reject(unavailable()); }, 5000);
      request.onupgradeneeded = () => request.result.createObjectStore(VERSIONS);
      request.onerror = request.onblocked = () => {
        active = false;
        clearTimeout(timer);
        reject(unavailable());
      };
      request.onsuccess = () => {
        clearTimeout(timer);
        if (active) resolve(request.result);
        else request.result.close();
      };
    });
    try {
      return await new Promise((resolve, reject) => {
        const transaction = db.transaction(VERSIONS, mode, { durability: 'strict' });
        const request = operation(transaction.objectStore(VERSIONS));
        transaction.oncomplete = () => resolve(request.result);
        transaction.onabort = () => reject(unavailable(transaction.error));
      });
    } finally {
      db.close();
    }
  }
  return {
    read: (id) => run('readonly', (store) => store.get(id)),
    write: (id, value) => run('readwrite', (store) => store.put(value, id)),
    keys: () => run('readonly', (store) => store.getAllKeys()),
    remove: (id) => run('readwrite', (store) => store.delete(id)),
  };
}

function reference(raw) {
  if (!raw?.slice(0, 320).includes('"detailId":')) return null;
  let value;
  try { value = JSON.parse(raw); } catch { return null; }
  return value?.schemaVersion === LOCAL_SCHEMA && typeof value.detailId === 'string' ? value : null;
}

function large(text) {
  return text.length > INLINE_BYTES / 3 && (text.length > INLINE_BYTES || encoder.encode(text).length > INLINE_BYTES);
}

function parseReader(text) {
  try { return JSON.parse(text); } catch (error) {
    // A recovery copy is allowed to be invalid JSON. It must never be used as a detail base.
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}

function fullReader(reader) {
  return reader?.writeToken && reader.issues && typeof reader.issues === 'object' && !Array.isArray(reader.issues)
    && reader.lists && reader.read && reader.notes && reader.overrides && reader.ratings && Array.isArray(reader.listOrder);
}

function largeReader(text) {
  if (!text || !large(text)) return null;
  const reader = parseReader(text);
  return reader?.schemaVersion === SCHEMA_VERSION && reader.issues && large(JSON.stringify(reader.issues))
    && !Object.values(reader.issues).some((issue) => issue && Object.hasOwn(issue, 'description')) ? reader : null;
}

function expand(local, record) {
  if (!record) throw unavailable();
  if (typeof record.copy === 'string' && Object.keys(local).length === 2) return record.copy;
  if (typeof record.prior === 'string' && Object.keys(local).length === 2) return record.prior;
  const { removed, plain, ...reader } = local;
  delete reader.detailId;
  if (!fullReader(reader) || !Array.isArray(removed) || !record.issues
      || removed.some((key) => !Object.hasOwn(record.issues, key))) throw unavailable();
  reader.schemaVersion = SCHEMA_VERSION;
  reader.issues = { ...record.issues, ...reader.issues };
  for (const key of removed) delete reader.issues[key];
  const text = JSON.stringify(reader);
  return plain ? text : narrowJson(text);
}

function pack(reader, id, record) {
  const changes = {};
  for (const [key, issue] of Object.entries(reader.issues)) {
    if (JSON.stringify(issue) !== JSON.stringify(record.issues[key])) changes[key] = issue;
  }
  const removed = Object.keys(record.issues).filter((key) => !Object.hasOwn(reader.issues, key));
  return envelope(reader, id, changes, removed);
}

function envelope(reader, id, issues, removed) {
  const { writeToken, schemaVersion, ...rest } = reader;
  if (schemaVersion !== SCHEMA_VERSION) throw unavailable();
  return { writeToken, schemaVersion: LOCAL_SCHEMA, detailId: id, removed, ...rest, issues };
}

export function createReadingStorage(raw, {
  database = versions(globalThis.indexedDB), locks = globalThis.navigator?.locks, cryptoProvider = globalThis.crypto,
} = {}) {
  if (!raw) return raw;
  const loaded = new Map();
  const cache = new Map();
  const prepared = new Map();
  // Versions the database answered for without holding them intact. Chromium erases a store that
  // reports corruption and leaves localStorage alone, so reopening never brings these back, unlike a
  // database that did not answer at all.
  const gone = new Set();
  const isGone = (id) => gone.has(id) && !loaded.has(id);
  function keys() {
    const all = [...READER_KEYS];
    for (let i = 0; i < raw.length; i += 1) {
      const key = raw.key(i);
      if (key?.startsWith(SALVAGE_KEY)) all.push(key);
    }
    return all;
  }

  const needsMigration = () => Boolean(largeReader(raw.getItem(KEY)));

  async function address(text) {
    const digest = await cryptoProvider.subtle.digest('SHA-256', encoder.encode(text));
    return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, '0')).join('');
  }

  async function stage(record) {
    const text = JSON.stringify(record);
    const id = await address(text);
    const existing = await database.read(id);
    if (existing === undefined) {
      await database.write(id, text);
      if (await database.read(id) !== text) throw unavailable();
    } else if (existing !== text) throw unavailable();
    loaded.set(id, JSON.parse(text));
    return id;
  }

  function getItem(key) {
    const physical = raw.getItem(key);
    if (!READER_KEYS.includes(key) && !key.startsWith(SALVAGE_KEY)) return physical;
    const cached = cache.get(key);
    if (cached && cached.physical === physical && (!cached.local || loaded.has(cached.local.detailId))) return cached.logical;
    const local = reference(physical);
    if (key === KEY && local && !local.writeToken) throw unavailable();
    // A recovery slot whose version is gone reads as the bytes it holds, so it can still be listed,
    // downloaded or replaced. Only the main slot is saved over or exported, so only it refuses.
    if (local && key !== KEY && isGone(local.detailId)) return physical;
    const logical = local ? expand(local, loaded.get(local.detailId)) : physical;
    cache.set(key, { physical, logical, local });
    return logical;
  }

  function setItem(key, text, options) {
    if (!READER_KEYS.includes(key) && !key.startsWith(SALVAGE_KEY)) return raw.setItem(key, text);
    let local = prepared.get(text);
    if (key === KEY && local && !local.writeToken) local = null;
    const cached = cache.get(key);
    const current = cached?.local;
    if (!local && key === KEY && current && text.startsWith('{"writeToken":') && large(text)) {
      const record = loaded.get(current.detailId);
      // Ordinary read marks leave all comic bytes unchanged. Compare that part directly instead
      // of parsing thousands of comics and serializing each one twice just to find no changes.
      const prefix = ',"issues":';
      const start = text.indexOf(prefix) + prefix.length;
      const previous = cached.logical;
      const oldStart = previous.indexOf(prefix) + prefix.length;
      const length = previous.indexOf(',"read":', oldStart) - oldStart;
      // Only the reader's own serializer guarantees canonical bytes, including the iOS
      // spelling. Journal replay may need to preserve a different spelling verbatim.
      if (options?.fromReader && record?.issues && start > prefix.length && length > 0
        && text.startsWith(',"read":', start + length)
        && text.slice(start, start + length) === previous.slice(oldStart, oldStart + length)) {
        const progress = text.slice(0, start) + '{}' + text.slice(start + length);
        const reader = parseReader(progress);
        if (fullReader(reader) && reader.schemaVersion === SCHEMA_VERSION) {
          local = envelope(reader, current.detailId, current.issues, current.removed);
          const physical = narrowJson(JSON.stringify(local));
          raw.setItem(key, physical);
          cache.set(key, { physical, logical: text, local });
          return;
        }
      }
      const reader = parseReader(text);
      if (record?.issues && fullReader(reader) && reader.schemaVersion === SCHEMA_VERSION && Object.keys(reader.issues).length) {
        local = pack(reader, current.detailId, record);
      }
    }
    if (!local) return raw.setItem(key, text);
    const record = loaded.get(local.detailId);
    if (expand(local, record) !== text) {
      local = { ...local, plain: true };
      if (expand(local, record) !== text) return raw.setItem(key, text);
    }
    const physical = narrowJson(JSON.stringify(local));
    raw.setItem(key, physical);
    cache.set(key, { physical, logical: text, local });
  }

  async function open() {
    let all;
    try { all = keys(); } catch (error) {
      console.warn(DETAILS_UNAVAILABLE, error);
      all = READER_KEYS;
    }
    for (const key of all) {
      let ref;
      try {
        ref = reference(raw.getItem(key));
        if (!ref) continue;
        const text = await database.read(ref.detailId);
        if (typeof text !== 'string' || await address(text) !== ref.detailId) {
          gone.add(ref.detailId);
          throw unavailable();
        }
        loaded.set(ref.detailId, JSON.parse(text));
        gone.delete(ref.detailId);
      } catch (error) {
        // A failed lookup must stay a refused read, not the absence of the local key.
        if (ref) loaded.delete(ref.detailId);
        cache.delete(key);
        console.warn(DETAILS_UNAVAILABLE, error);
      }
    }
  }

  async function prune(erase = false) {
    const ids = await database.keys();
    const live = new Set(keys().map((key) => reference(raw.getItem(key))?.detailId));
    // A killed browser can reopen an earlier batch of localStorage writes even after several
    // successful database commits. Count from first observed disuse, not creation of the version.
    const retired = ids.includes(RETIRED) ? await database.read(RETIRED) : {};
    const keep = {};
    const now = Date.now();
    for (const id of ids) {
      if (id === RETIRED || live.has(id)) continue;
      loaded.delete(id);
      const since = retired[id] ?? now;
      if (!erase && now - since < RETAIN_MS) keep[id] = since;
      else {
        await database.remove(id);
        if (await database.read(id) !== undefined) throw unavailable();
      }
    }
    if (Object.keys(keep).length) await database.write(RETIRED, keep);
    else if (ids.includes(RETIRED)) await database.remove(RETIRED);
  }

  // Publication and collection share one lock across tabs. A progress-only edit can only
  // reuse the current version, never revive a version the collector has retired.
  async function prepare(writes, publish) {
    const candidates = [];
    for (const { key, value } of writes) {
      if (typeof value !== 'string' || !large(value)) continue;
      if (key !== KEY) candidates.push({ key, value });
      else if (value.startsWith('{"writeToken":')) {
        const reader = largeReader(value);
        if (fullReader(reader)) candidates.push({ key, value, reader });
      }
    }
    if (!candidates.length) return publish();
    if (!locks?.request) throw unavailable();
    const before = raw.getItem(KEY);
    return locks.request(DATABASE, async () => {
      try {
        // An earlier commit may still be the one the browser reopens after a crash.
        // Collect before preparing its successor, never between a swap and its acknowledgement.
        await prune();
        for (const { key, value, reader } of candidates) {
          if (key !== KEY || prepared.has(value)) continue;
          const prior = largeReader(before) ? before : null;
          const id = await stage({ issues: reader.issues, prior });
          if (prior) prepared.set(prior, { schemaVersion: LOCAL_SCHEMA, detailId: id });
          const local = envelope(reader, id, {}, []);
          if (expand(local, loaded.get(id)) !== value) {
            local.plain = true;
            if (expand(local, loaded.get(id)) !== value) continue;
          }
          prepared.set(value, local);
        }
        for (const { key, value } of candidates) {
          if (key === KEY || prepared.has(value)) continue;
          prepared.set(value, { schemaVersion: LOCAL_SCHEMA, detailId: await stage({ copy: value }) });
        }
        if (before !== raw.getItem(KEY)) throw unavailable();
        return await publish(prepared.has(before) ? before : null);
      } finally {
        prepared.clear();
      }
    });
  }

  // The bytes a reading-data slot holds when the version they name is gone, else null. Recovery
  // keeps these aside before replacing them; nothing else may treat them as a library.
  function lost(key) {
    if (!READER_KEYS.includes(key) && !key.startsWith(SALVAGE_KEY)) return null;
    const physical = raw.getItem(key);
    const local = reference(physical);
    return local && isGone(local.detailId) ? physical : null;
  }

  return {
    open, prepare, getItem, setItem, needsMigration, lost,
    async collect() {
      if (locks?.request) return locks.request(DATABASE, () => prune(true));
      // No version can be published without the lock. Do not claim to have removed any that
      // another browser version previously wrote when we cannot collect them safely.
      if (database && (await database.keys()).length) throw unavailable();
    },
    get length() { return raw.length; },
    key: (i) => raw.key(i),
    removeItem(key) { raw.removeItem(key); cache.delete(key); },
    clear() { raw.clear(); cache.clear(); loaded.clear(); },
  };
}
