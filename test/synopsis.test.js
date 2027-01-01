// BL-134 and #1789: issue prose cannot be kept.
//
// #1789 removed every way to load a story summary into the app, so nothing fetches one any more. The
// guards that kept fetched prose out of storage stay, because saved data, backups and caches written
// by earlier builds can still carry it, and a metadata response can still include it. The promise
// they defend is narrow and absolute: issue prose reaches nothing durable. Not mrt.state.v2, not a
// backup, not the response cache, not the browser's own cache.
//
// Three separate mechanisms make that true and none of them is a spare. normalizeIssue drops the
// field, so no persistence path carries it. withoutSynopsis strips it before a cache write, so the
// app's own store never holds it. And no-store on the request stops the browser keeping a copy the
// app cannot reach. The purge and sanitation paths that clean what older builds left behind run when
// something is already unusual, so they get the most tests, for the reason the repository
// instructions give.

import test from 'node:test';
import assert from 'node:assert/strict';

import { withoutSynopsis, MarvelApi } from '../src/js/api.js';
import {
  CACHE_PURGE_DONE_PREFIX,
  CACHE_PURGE_KEY,
  cachePurgeMark,
  cacheCleanupFailureMessage,
  clearCacheGenerations,
  maintainCacheGeneration,
  purgeStaleCache,
  sanitizeStoredIssueDescriptions,
  writeCachePurgeMark,
} from '../src/js/main.js';
import { Store, KEY } from '../src/js/storage.js';
import {
  addIssuesToList, createEmptyState, createList, markRead,
  exportBackup, hydrationOrder, lookaheadPriority,
  withoutIssueDescriptions,
} from '../src/js/lib/model.js';

function stateWith(ids, { read = [] } = {}) {
  let state = createList(createEmptyState(), { name: 'Order' });
  const listId = state.listOrder[0];
  const items = ids.map((id) => ({ issueId: id, title: `Issue ${id}`, source: 'import' }));
  state = addIssuesToList(state, listId, items).state;
  for (const id of read) state = markRead(state, id, true);
  return { state, listId };
}

// ---------------------------------------------------------------- the ordering helper

// The bug this helper exists to prevent, stated as a test. Applying the predicate after the slice
// is correct on a first run and wrong on every one after it: the priority group shrinks as issues
// get answered, and the shortfall is made up from the remainder, which is not in reading order.
test('the lookahead counts issues that are actually wanted, not issues that happen to be first', () => {
  const ids = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const done = new Set([1, 2, 3]);
  const got = lookaheadPriority(ids, (id) => !done.has(id), 8);
  assert.deepEqual(got, [4, 5, 6, 7, 8, 9, 10, 11, 12], 'the group must still hold nine ids after three are answered');
  assert.equal(got.length, 9);
});

test('a lookahead of 8 means the current issue plus the next eight', () => {
  const ids = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  assert.deepEqual(lookaheadPriority(ids, () => true, 8), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test('a shorter list than the lookahead yields the list, not a padded one', () => {
  assert.deepEqual(lookaheadPriority([1, 2], () => true, 8), [1, 2]);
  assert.deepEqual(lookaheadPriority([], () => true, 8), []);
});

// hydrationOrder now shares the helper, so its first-run behaviour is pinned here rather than left
// to be noticed later. This is the case the old implementation got right, and it still has to hold.
test('hydration still asks for what you are about to read first', () => {
  const { state, listId } = stateWith([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], { read: [1, 2] });
  const order = hydrationOrder(state, listId, 2);
  assert.deepEqual(order.slice(0, 3), [3, 4, 5]);
  assert.equal(order.length, 10, 'everything still gets fetched eventually');
});

// ---------------------------------------------------------------- the cache strip

test('an issue record loses its synopsis and keeps everything else', () => {
  const stripped = withoutSynopsis({ id: 7, title: 'T', description: 'Prose.', digitalId: 42 });
  assert.equal('description' in stripped, false);
  assert.equal(stripped.title, 'T');
  assert.equal(stripped.digitalId, 42);
});

test('a search response loses the synopsis on every item', () => {
  const stripped = withoutSynopsis({ items: [{ id: 1, description: 'A.' }, { id: 2, description: 'B.' }] });
  assert.deepEqual(stripped.items.map((i) => 'description' in i), [false, false]);
  assert.deepEqual(stripped.items.map((i) => i.id), [1, 2]);
});

// The reason the strip checks the shape rather than removing the key wherever it appears. This one
// cache serves /health, /series, /creators and /search/issues, and a description on any of those
// means something else. A strip by key would have removed it, and the damage would have surfaced
// somewhere with nothing to connect it back to the synopsis feature.
test('a description that is not an issue synopsis survives the strip', () => {
  const service = { status: 'ok', description: 'The metadata service, version 3.' };
  assert.deepEqual(withoutSynopsis(service), service);

  const series = { seriesId: 19648, description: 'An editorial blurb this project wrote.' };
  assert.deepEqual(withoutSynopsis(series), series);
});

test('the strip leaves an unaffected response as the object it already was', () => {
  const untouched = { id: 7, title: 'T' };
  assert.equal(withoutSynopsis(untouched), untouched, 'an unaffected response was copied for nothing');
});

test('the strip does not choke on what a service might return instead of an object', () => {
  assert.equal(withoutSynopsis(null), null);
  assert.equal(withoutSynopsis(undefined), undefined);
  assert.equal(withoutSynopsis('text'), 'text');
});

// ------------------------------------------------------ what reaches saved state and backup files

test('a clean state crosses the persistence guard without a copy or warning', () => {
  const state = stateWith([7]).state;
  const warnings = [];
  assert.equal(withoutIssueDescriptions(state, 'Test boundary', (text) => warnings.push(text)), state);
  assert.deepEqual(warnings, []);
});

test('backup export refuses issue prose without changing its source', () => {
  const { state, listId } = stateWith([7]);
  const source = {
    ...state,
    issues: { ...state.issues, 7: { ...state.issues[7], description: 'Secret synopsis.' } },
    lists: { ...state.lists, [listId]: { ...state.lists[listId], description: 'Reader list notes.' } },
  };
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (text) => warnings.push(text);
  let backup;
  try {
    backup = exportBackup(source);
  } finally {
    console.warn = originalWarn;
  }

  assert.equal('description' in backup.issues[7], false);
  assert.equal(backup.lists[listId].description, 'Reader list notes.');
  assert.equal(source.issues[7].description, 'Secret synopsis.', 'export mutated its caller');
  assert.deepEqual(warnings, ['Backup export refused 1 issue description field.']);
});

test('state update refuses issue prose before adopting or saving the change', () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
  };
  const store = new Store({ storage });
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (text) => warnings.push(text);
  try {
    store.update((state) => ({
      ...state,
      issues: { ...state.issues, 7: { issueId: 7, title: 'Seven', description: 'Secret synopsis.' } },
      read: { ...state.read, 7: true },
    }));
  } finally {
    console.warn = originalWarn;
  }

  assert.equal(store.lastUpdateOk, true);
  assert.equal('description' in store.state.issues[7], false);
  assert.equal(store.state.read[7], true);
  assert.equal('description' in JSON.parse(values.get(KEY)).issues[7], false);
  assert.deepEqual(warnings, ['State update refused 1 issue description field.']);
});

// ---------------------------------------------------------------- what reaches the wire and the cache

function fakeResponse(body) {
  return {
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => body,
  };
}

function recordingCache() {
  return {
    written: [],
    async get() { return null; },
    async set(path, value) { this.written.push({ path, value }); },
  };
}

test('the caller gets the synopsis and the cache gets a copy without it', async () => {
  const cache = recordingCache();
  const init = [];
  const api = new MarvelApi({
    cache,
    fetch: async (_url, options) => { init.push(options); return fakeResponse({ id: 7, title: 'T', description: 'Prose.' }); },
  });

  const issue = await api.issue(7);
  assert.equal(issue.description, 'Prose.', 'the caller must still get the prose it asked for');
  assert.equal(cache.written.length, 1);
  assert.equal('description' in cache.written[0].value, false, 'the cache was given the prose');
});

// The browser's own cache is the one store this app can neither read nor clear, so the directive is
// the only thing standing between a fetched synopsis and a copy on disk that outlives the tab.
test('every request carries no-store, so the browser keeps no copy either', async () => {
  const init = [];
  const api = new MarvelApi({
    cache: recordingCache(),
    fetch: async (_url, options) => { init.push(options); return fakeResponse({ id: 7 }); },
  });

  await api.issue(7);
  assert.equal(init.length, 1);
  assert.equal(init[0].cache, 'no-store');
});

// ---------------------------------------------------------------- the one-time purge

const okCache = () => ({ cleared: 0, async clear() { this.cleared += 1; return true; } });
const brokenCache = () => ({ cleared: 0, async clear() { this.cleared += 1; return false; } });

function memoryStorage(initial = {}, { failWrite = false, ignoreWrite = false, failKey = false } = {}) {
  const values = new Map(Object.entries(initial));
  return {
    writes: [],
    values,
    get length() { return values.size; },
    key(index) {
      if (failKey) throw new Error('enumeration denied');
      return [...values.keys()][index] ?? null;
    },
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      this.writes.push([key, value]);
      if (failWrite === true || failWrite === key) throw new Error('storage full');
      if (ignoreWrite !== true && ignoreWrite !== key) values.set(key, value);
    },
  };
}

const done = (generation) => `${CACHE_PURGE_DONE_PREFIX}${generation}`;

function cleanupCache({ active = true, legacy = { status: 'deleted', blocked: false } } = {}) {
  const activeResults = Array.isArray(active) ? [...active] : null;
  return {
    clears: 0,
    deletions: 0,
    async clear() {
      this.clears += 1;
      return activeResults ? activeResults.shift() : active;
    },
    async deleteLegacy({ onBlocked } = {}) {
      this.deletions += 1;
      if (legacy.blocked) onBlocked?.();
      return legacy;
    },
  };
}

test('the purge runs once and then never again', async () => {
  const cache = okCache();
  assert.deepEqual(await purgeStaleCache(cache, 0, 1), { ran: true, cleared: true });
  assert.deepEqual(await purgeStaleCache(cache, 1, 1), { ran: false, cleared: false });
  assert.equal(cache.cleared, 1);
});

// The finding this was written for. clear() used to swallow its own failure and return nothing, so
// the caller would advance the marker over prose still sitting in the store, permanently, because
// the marker is exactly what stops the retry. Reporting the outcome is what makes the retry possible.
test('a purge that failed is not recorded as done, so the next boot tries again', async () => {
  const cache = brokenCache();
  assert.deepEqual(await purgeStaleCache(cache, 0, 1), { ran: true, cleared: false });
  assert.deepEqual(await purgeStaleCache(cache, 0, 1), { ran: true, cleared: false });
  assert.equal(cache.cleared, 2, 'a failed purge was not retried');
});

test('a marker from a newer build is left alone rather than treated as behind', async () => {
  const cache = okCache();
  assert.deepEqual(await purgeStaleCache(cache, 5, 1), { ran: false, cleared: false });
  assert.equal(cache.cleared, 0);
});

test('the dedicated purge marker migrates from the maximum valid dedicated or legacy value', () => {
  const storage = memoryStorage({
    [CACHE_PURGE_KEY]: '3',
    'mrt.settings': JSON.stringify({ cachePurge: 5 }),
  });
  assert.equal(cachePurgeMark(storage), 5);

  const dedicatedWins = memoryStorage({
    [CACHE_PURGE_KEY]: '8',
    'mrt.settings': JSON.stringify({ cachePurge: 2 }),
  });
  assert.equal(cachePurgeMark(dedicatedWins), 8);
});

test('invalid dedicated and legacy purge values are ignored explicitly', () => {
  for (const value of [
    '', '-1', '1.5', 'Infinity', 'unsafe', String(Number.MAX_SAFE_INTEGER + 1),
    true, false, [1], { value: 1 },
  ]) {
    const storage = memoryStorage({
      [CACHE_PURGE_KEY]: value,
      'mrt.settings': JSON.stringify({ cachePurge: value }),
    });
    assert.equal(cachePurgeMark(storage), 0, `accepted invalid marker ${JSON.stringify(value)}`);
  }
  assert.equal(cachePurgeMark(memoryStorage({
    [CACHE_PURGE_KEY]: '4',
    'mrt.settings': '{not json',
  })), 4, 'malformed legacy settings hid a valid dedicated marker');
});

function serialLocks() {
  const names = [];
  let tail = Promise.resolve();
  return {
    names,
    request(name, callback) {
      names.push(name);
      const result = tail.then(callback);
      tail = result.catch(() => {});
      return result;
    },
  };
}

test('writing the marker migrates legacy state into a completion record and never moves backwards', async () => {
  const storage = memoryStorage({ 'mrt.settings': JSON.stringify({ cachePurge: 3 }) });
  const locks = serialLocks();
  assert.equal(await writeCachePurgeMark(storage, 1, locks), 3);
  assert.deepEqual(storage.writes, [[done(3), '1'], [CACHE_PURGE_KEY, '3']]);

  assert.equal(await writeCachePurgeMark(storage, 2, locks), 3);
  assert.equal(storage.writes.length, 2, 'an idempotent lower write touched storage again');
  assert.deepEqual(locks.names, [CACHE_PURGE_KEY, CACHE_PURGE_KEY]);
});

test('current tabs serialize marker updates so a lower generation cannot win a race', async () => {
  const storage = memoryStorage();
  const locks = serialLocks();
  await Promise.all([
    writeCachePurgeMark(storage, 5, locks),
    writeCachePurgeMark(storage, 1, locks),
  ]);
  assert.equal(storage.getItem(CACHE_PURGE_KEY), '5');
  assert.equal(cachePurgeMark(storage), 5);
});

// #1927: a Web Lock orders the callbacks but does not refresh another renderer's view of
// localStorage. Measured in Edge 159, the lower writer still read 1 after the higher one wrote 5,
// and its compatibility value durably replaced 5 with 3. The completion record for 5 is never
// rewritten or removed, so a writer with that stale view cannot lower what the reader answers.
test('a writer that cannot see a higher completion still leaves the higher generation authoritative', async () => {
  const storage = memoryStorage();
  await writeCachePurgeMark(storage, 5, serialLocks());
  // This renderer's own map: it has not received 5, but it sees its own writes at once.
  const seen = new Map([[CACHE_PURGE_KEY, '1'], [done(1), '1']]);
  const view = {
    get length() { return seen.size; },
    key: (index) => [...seen.keys()][index] ?? null,
    getItem: (key) => seen.get(key) ?? null,
    setItem: (key, value) => { seen.set(key, value); storage.setItem(key, value); },
  };
  assert.equal(await writeCachePurgeMark(view, 3, serialLocks()), 3);
  assert.equal(storage.getItem(CACHE_PURGE_KEY), '3', 'the compatibility value is where the stale write lands');
  assert.equal(storage.getItem(done(5)), '1');
  assert.equal(cachePurgeMark(storage), 5);
});

test('a lower request adds no record once a higher completion is visible', async () => {
  const storage = memoryStorage({ [done(5)]: '1', [CACHE_PURGE_KEY]: '5' });
  assert.equal(await writeCachePurgeMark(storage, 3, serialLocks()), 5);
  assert.deepEqual(storage.writes, []);
});

test('a high compatibility value alone is read and made a durable completion', async () => {
  const storage = memoryStorage({ [CACHE_PURGE_KEY]: '7' });
  assert.equal(cachePurgeMark(storage), 7);
  assert.equal(await writeCachePurgeMark(storage, 1, serialLocks()), 7);
  assert.deepEqual(storage.writes, [[done(7), '1']]);
});

test('completion records count only with a canonical safe suffix and the exact value 1', () => {
  for (const [key, value] of [
    [done(0), '1'], [done('07'), '1'], [done('1.5'), '1'], [done('-3'), '1'], [done(''), '1'],
    [done('9e3'), '1'], [done(String(Number.MAX_SAFE_INTEGER + 1)), '1'], [`${done(4)} `, '1'],
    [done(4), 'true'], [done(4), '4'], [done(4), ''], [done(4), ' 1'],
  ]) {
    assert.equal(cachePurgeMark(memoryStorage({ [key]: value })), 0, `accepted ${JSON.stringify([key, value])}`);
  }
  assert.equal(cachePurgeMark(memoryStorage({ [done(Number.MAX_SAFE_INTEGER)]: '1' })), Number.MAX_SAFE_INTEGER);
  assert.equal(cachePurgeMark(memoryStorage({ [done(2)]: '1', [done(6)]: '1', 'mrt.cache-purge.donex.9': '1' })), 6);
});

test('a storage that refuses enumeration falls back to the values it can read', () => {
  const storage = memoryStorage({ [CACHE_PURGE_KEY]: '2', [done(9)]: '1' }, { failKey: true });
  assert.equal(cachePurgeMark(storage), 2);
});

test('a completion record that cannot be read is a failure, not a missing record', async () => {
  const storage = memoryStorage({ [done(4)]: '1' });
  const read = storage.getItem.bind(storage);
  storage.getItem = (key) => {
    if (key === done(4)) throw new Error('read denied');
    return read(key);
  };
  assert.throws(() => cachePurgeMark(storage), /read denied/);
  await assert.rejects(() => writeCachePurgeMark(storage, 1, serialLocks()), /read denied/);
  assert.deepEqual(storage.writes, []);
});

test('a failed or unverified completion record is surfaced before the compatibility value', async () => {
  const full = memoryStorage({}, { failWrite: done(1) });
  await assert.rejects(() => writeCachePurgeMark(full, 1, serialLocks()), /storage full/);
  assert.deepEqual(full.writes, [[done(1), '1']]);
  const ignored = memoryStorage({}, { ignoreWrite: done(1) });
  await assert.rejects(() => writeCachePurgeMark(ignored, 1, serialLocks()), /could not be verified/i);
  assert.equal(ignored.getItem(CACHE_PURGE_KEY), null);
  const mirror = memoryStorage({}, { ignoreWrite: CACHE_PURGE_KEY });
  await assert.rejects(() => writeCachePurgeMark(mirror, 1, serialLocks()), /could not be verified/i);
});

test('a missing lock and a failed or ineffective marker write are surfaced', async () => {
  await assert.rejects(
    () => writeCachePurgeMark(memoryStorage(), 1, null),
    /lock/i,
  );
  const previous = globalThis.document;
  globalThis.document = { documentElement: { dataset: { platform: 'ios' } } };
  try {
    await assert.rejects(
      () => writeCachePurgeMark(memoryStorage(), 1, null),
      /App storage locking is unavailable/,
    );
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
  await assert.rejects(
    () => writeCachePurgeMark(memoryStorage({}, { failWrite: true }), 1, serialLocks()),
    /storage full/,
  );
  await assert.rejects(
    () => writeCachePurgeMark(memoryStorage({}, { ignoreWrite: true }), 1, serialLocks()),
    /could not be verified/i,
  );
});

test('a current marker preserves active cache entries but still retires the legacy database', async () => {
  const cache = cleanupCache();
  assert.deepEqual(await maintainCacheGeneration(cache, 1, 1), {
    ran: false,
    activeCleared: true,
    legacy: { status: 'deleted', blocked: false },
  });
  assert.equal(cache.clears, 0);
  assert.equal(cache.deletions, 1);
});

test('automatic cleanup treats entirely unavailable IndexedDB as nothing reachable to remove', async () => {
  const cache = {
    available: false,
    async clear() { return false; },
    async deleteLegacy() {
      return { status: 'unavailable', blocked: false, error: null };
    },
  };
  const result = await maintainCacheGeneration(cache, 0, 1);

  assert.deepEqual(result, {
    ran: true,
    activeCleared: true,
    storageUnavailable: true,
    legacy: { status: 'unavailable', blocked: false, error: null },
  });
  assert.equal(cacheCleanupFailureMessage(result), '');

  const storage = memoryStorage();
  await writeCachePurgeMark(storage, 1, serialLocks());
  assert.equal(storage.getItem(CACHE_PURGE_KEY), '1');
});

test('automatic cleanup also completes when the retained IndexedDB factory denies all access', async () => {
  for (const name of ['SecurityError', 'InvalidStateError']) {
    const cache = {
      available: false,
      async clear() { return false; },
      async deleteLegacy() {
        return {
          status: 'failed',
          blocked: false,
          error: Object.assign(new Error('storage denied'), { name }),
        };
      },
    };
    const result = await maintainCacheGeneration(cache, 0, 1);
    assert.equal(result.storageUnavailable, true, `${name} was treated as a permanent failure`);
    assert.equal(result.activeCleared, true);
    assert.equal(cacheCleanupFailureMessage(result), '');
  }

  const genericFailure = await maintainCacheGeneration({
    available: false,
    async clear() { return false; },
    async deleteLegacy() {
      return { status: 'failed', blocked: false, error: new Error('disk failure') };
    },
  }, 0, 1);
  assert.equal(genericFailure.storageUnavailable, undefined);
  assert.equal(cacheCleanupFailureMessage(genericFailure), "Couldn't clear saved comic details. Couldn't remove details saved by an older version.");
});

test('a current legacy marker probes denied active storage before migrating silently', async () => {
  const cache = {
    available: true,
    opens: 0,
    async clear() {
      throw new Error('a current marker must not clear active entries');
    },
    async deleteLegacy() {
      return {
        status: 'failed',
        blocked: false,
        error: Object.assign(new Error('storage denied'), { name: 'SecurityError' }),
      };
    },
    async open() {
      this.opens += 1;
      this.available = false;
      return null;
    },
  };
  const first = await maintainCacheGeneration(cache, 1, 1);
  assert.equal(first.storageUnavailable, true);
  assert.equal(cacheCleanupFailureMessage(first), '');
  assert.equal(cache.opens, 1);

  const second = await maintainCacheGeneration(cache, 1, 1);
  assert.equal(second.storageUnavailable, true);
  assert.equal(cache.opens, 1, 'repeat startup probed storage after denial was already known');
});

test('a successful legacy delete cannot hide an active-cache clear failure', async () => {
  const cache = {
    available: false,
    clears: 0,
    async clear() {
      this.clears += 1;
      return false;
    },
    async deleteLegacy() {
      return { status: 'deleted', blocked: false };
    },
  };
  const result = await maintainCacheGeneration(cache, 0, 1);
  assert.equal(cache.clears, 2);
  assert.equal(result.storageUnavailable, undefined);
  assert.equal(result.activeCleared, false);
  assert.match(cacheCleanupFailureMessage(result), /Couldn't clear saved comic details\./);
});

test('generation maintenance reports active clear failure, blocked cleanup, and deletion failure', async (t) => {
  const warnings = [];
  t.mock.method(console, 'warn', (...args) => { warnings.push(args); });
  let blocked = 0;
  const partial = cleanupCache({
    active: false,
    legacy: { status: 'deleted', blocked: true },
  });
  assert.deepEqual(
    await maintainCacheGeneration(partial, 0, 1, { onLegacyBlocked: () => { blocked += 1; } }),
    {
      ran: true,
      activeCleared: false,
      legacy: { status: 'deleted', blocked: true },
    },
  );
  assert.equal(blocked, 1);

  const failed = cleanupCache({ legacy: { status: 'failed', blocked: false, error: new Error('delete failed') } });
  const result = await clearCacheGenerations(failed);
  assert.equal(result.activeCleared, true);
  assert.equal(result.legacy.status, 'failed');
  assert.match(result.legacy.error.message, /delete failed/);
  // #1818: the raw error leaves the sentence but stays in the console.
  assert.equal(cacheCleanupFailureMessage(result), "Couldn't remove details saved by an older version.");
  assert.equal(warnings.at(-1)[1], result.legacy.error);
});

test('automatic generation purge final-clears writes arriving during legacy deletion', async () => {
  for (const blocked of [false, true]) {
    const cache = cleanupCache({
      active: [true, false],
      legacy: { status: 'deleted', blocked },
    });
    const result = await maintainCacheGeneration(cache, 0, 1);
    assert.equal(cache.clears, 2, `automatic ${blocked ? 'blocked' : 'unblocked'} deletion skipped the final clear`);
    assert.equal(result.activeCleared, false);
  }
});

test('manual cleanup clears the active generation again after a blocked legacy deletion', async () => {
  const cache = cleanupCache({
    active: [true, false],
    legacy: { status: 'deleted', blocked: true },
  });
  const result = await clearCacheGenerations(cache);
  assert.equal(cache.clears, 2);
  assert.equal(result.activeCleared, false, 'a failed final clear was reported as successful');
});

test('manual cleanup final-clears active writes that arrive during an unblocked deletion', async () => {
  const cache = cleanupCache({
    active: [true, false],
    legacy: { status: 'deleted', blocked: false },
  });
  const result = await clearCacheGenerations(cache);
  assert.equal(cache.clears, 2);
  assert.equal(result.activeCleared, false, 'an unblocked deletion skipped the final active clear');
});

test('foreign saved-state prose is removed independently of the cache marker', () => {
  const raw = JSON.stringify({
    ...createEmptyState(),
    issues: { 7: { issueId: 7, title: 'Seven', description: 'Legacy synopsis.' } },
  });
  const storage = memoryStorage({ [KEY]: raw });
  const readerStore = new Store({ storage });
  readerStore.load();

  const result = sanitizeStoredIssueDescriptions(readerStore, raw);
  assert.deepEqual(result, { needed: true, cleared: true });
  assert.equal('description' in JSON.parse(storage.getItem(KEY)).issues[7], false);
});

test('boot sanitation resynchronizes the live store so the first real edit is not refused', () => {
  const raw = JSON.stringify({
    ...createEmptyState(),
    issues: { 7: { issueId: 7, title: 'Seven', description: 'Legacy synopsis.' } },
  });
  const storage = memoryStorage({ [KEY]: raw });
  const readerStore = new Store({ storage });
  readerStore.load();

  assert.deepEqual(
    sanitizeStoredIssueDescriptions(readerStore, raw, { adoptCurrent: true }),
    { needed: true, cleared: true },
  );
  readerStore.update((state) => ({ ...state, read: { ...state.read, 7: true } }));
  assert.equal(readerStore.lastUpdateOk, true);
  assert.equal(JSON.parse(storage.getItem(KEY)).read[7], true);
});

test('a late startup cleanup rereading our own edit preserves the list used by removal Undo', () => {
  const storage = memoryStorage({});
  const reader = new Store({ storage });
  reader.load();
  reader.update((state) => ({
    ...state,
    lists: { fixture: { id: 'fixture', name: 'Fixture', itemIds: [7], collectedIn: {} } },
    listOrder: ['fixture'], active: 'fixture',
  }));
  const { itemIds, collectedIn } = reader.state.lists.fixture;
  sanitizeStoredIssueDescriptions(reader, storage.getItem(KEY), { adoptCurrent: true });
  assert.equal(reader.state.lists.fixture.itemIds, itemIds);
  assert.equal(reader.state.lists.fixture.collectedIn, collectedIn);
});

test('foreign saved-state prose is sanitized without disturbing a blocked recovery incident', () => {
  const recoveryRaw = JSON.stringify({ schemaVersion: 99, marker: 'recovery bytes' });
  const storage = memoryStorage({ [KEY]: recoveryRaw });
  const readerStore = new Store({ storage });
  readerStore.load();
  assert.equal(readerStore.blocked, true);
  const salvageKey = readerStore.salvageKey;

  const foreignRaw = JSON.stringify({
    ...createEmptyState(),
    issues: { 7: { issueId: 7, title: 'Seven', description: 'Legacy synopsis.' } },
  });
  storage.setItem(KEY, foreignRaw);
  const failures = [];
  const result = sanitizeStoredIssueDescriptions(readerStore, foreignRaw, {
    onFailure: (error) => failures.push(error),
  });

  assert.deepEqual(result, { needed: true, cleared: true });
  assert.deepEqual(failures, []);
  assert.equal(readerStore.blocked, true, 'sanitation cleared the unrelated recovery latch');
  assert.equal(storage.getItem(salvageKey), recoveryRaw, 'sanitation changed the recovery copy');
  assert.equal('description' in JSON.parse(storage.getItem(KEY)).issues[7], false);
});

test('a failed saved-state sanitation is reported and remains retryable', () => {
  const raw = JSON.stringify({
    ...createEmptyState(),
    issues: { 7: { issueId: 7, title: 'Seven', description: 'Legacy synopsis.' } },
  });
  const storage = memoryStorage({ [KEY]: raw }, { failWrite: true });
  const readerStore = new Store({ storage });
  readerStore.load();
  const failures = [];

  assert.deepEqual(
    sanitizeStoredIssueDescriptions(readerStore, raw, {
      onFailure: (error) => failures.push(error),
    }),
    { needed: true, cleared: false },
  );
  assert.equal(failures.length, 1);
  assert.match(failures[0], /could not save/i);
  assert.equal(JSON.parse(storage.getItem(KEY)).issues[7].description, 'Legacy synopsis.');
});

test('a silently ignored saved-state sanitation is detected by reading durable state back', () => {
  const raw = JSON.stringify({
    ...createEmptyState(),
    issues: { 7: { issueId: 7, title: 'Seven', description: 'Legacy synopsis.' } },
  });
  const storage = memoryStorage({ [KEY]: raw }, { ignoreWrite: true });
  const readerStore = new Store({ storage });
  readerStore.load();
  const failures = [];

  assert.deepEqual(
    sanitizeStoredIssueDescriptions(readerStore, raw, {
      onFailure: (error) => failures.push(error),
    }),
    { needed: true, cleared: false },
  );
  assert.deepEqual(failures, ["That change wasn't saved. Try again."]);
  assert.equal(JSON.parse(storage.getItem(KEY)).issues[7].description, 'Legacy synopsis.');
});

test('a queued old sanitation event cannot overwrite newer tokenless saved data', () => {
  const olderRaw = JSON.stringify({
    ...createEmptyState(),
    issues: { 7: { issueId: 7, title: 'Seven', description: 'Older synopsis.' } },
  });
  const newerRaw = JSON.stringify({
    ...createEmptyState(),
    issues: { 8: { issueId: 8, title: 'Eight', description: 'Newer synopsis.' } },
  });
  const storage = memoryStorage({ [KEY]: olderRaw });
  const readerStore = new Store({ storage });
  readerStore.load();
  storage.setItem(KEY, newerRaw);

  assert.deepEqual(
    sanitizeStoredIssueDescriptions(readerStore, olderRaw),
    { needed: true, cleared: true },
  );
  const durable = JSON.parse(storage.getItem(KEY));
  assert.equal('7' in durable.issues, false, 'the queued old event replaced newer saved data');
  assert.equal(durable.issues[8].title, 'Eight');
  assert.equal('description' in durable.issues[8], false);
});

test('unsupported current foreign state is preserved and its sanitation failure is surfaced', () => {
  const raw = JSON.stringify({
    schemaVersion: 99,
    issues: { 7: { issueId: 7, description: 'Unknown-schema synopsis.' } },
  });
  const storage = memoryStorage({ [KEY]: raw });
  const readerStore = new Store({ storage });
  const failures = [];

  assert.deepEqual(
    sanitizeStoredIssueDescriptions(readerStore, raw, {
      onFailure: (error) => failures.push(error),
    }),
    { needed: true, cleared: false },
  );
  assert.equal(storage.getItem(KEY), raw);
  assert.equal(failures.length, 1);
  assert.match(failures[0], /unsupported schema|could not be read safely/i);
});

test('saved data changing during sanitation is re-read and only the newer bytes are cleaned', () => {
  const firstRaw = JSON.stringify({
    ...createEmptyState(),
    issues: { 7: { issueId: 7, title: 'Seven', description: 'First synopsis.' } },
  });
  const newerRaw = JSON.stringify({
    ...createEmptyState(),
    issues: { 8: { issueId: 8, title: 'Eight', description: 'Newer synopsis.' } },
  });
  let current = firstRaw;
  let reads = 0;
  const storage = {
    getItem() {
      reads += 1;
      if (reads === 2) current = newerRaw;
      return current;
    },
    setItem(_key, value) {
      current = value;
    },
  };
  const readerStore = new Store({ storage });
  const failures = [];

  assert.deepEqual(
    sanitizeStoredIssueDescriptions(readerStore, firstRaw, {
      onFailure: (error) => failures.push(error),
    }),
    { needed: true, cleared: true },
  );
  const durable = JSON.parse(current);
  assert.deepEqual(failures, []);
  assert.equal('7' in durable.issues, false);
  assert.equal(durable.issues[8].title, 'Eight');
  assert.equal('description' in durable.issues[8], false);
});
