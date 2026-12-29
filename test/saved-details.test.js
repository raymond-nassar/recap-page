import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { Store, KEY, PRERESTORE_KEY, SALVAGE_KEY } from '../src/js/storage.js';
import { addIssuesToList, createEmptyState, createList, exportBackup, markRead, migrate, upsertIssue } from '../src/js/lib/model.js';
import { captureCompleteBackup, parseCompleteBackup, prepareCompleteRestore } from '../src/js/lib/completeBackup.js';
import { createReadingStorage } from '../src/js/lib/savedDetails.js';
import { CompleteRestore, reconcileAtStart } from '../src/js/lib/completeRestore.js';
import { observeSavedWrites } from '../src/js/lib/cloudCoordinator.js';
import { saveListRevision } from '../src/js/lib/listRevisionSave.js';

function fixture() {
  const disk = new Map();
  const records = new Map();
  const raw = {
    getItem: (key) => disk.get(key) ?? null,
    setItem: (key, value) => disk.set(key, value),
    removeItem: (key) => disk.delete(key),
    get length() { return disk.size; },
    key: (i) => [...disk.keys()][i],
  };
  const database = {
    read: async (id) => records.get(id),
    write: async (id, text) => records.set(id, text),
    keys: async () => [...records.keys()],
    remove: async (id) => records.delete(id),
  };
  const options = { database, locks: { request: async (_, run) => run() }, cryptoProvider: webcrypto };
  const open = async () => {
    const storage = createReadingStorage(raw, options);
    await storage.open();
    const store = new Store({ storage });
    store.load();
    return store;
  };
  const list = createList(createEmptyState(), { name: 'Offline', id: 'offline' });
  const items = Array.from({ length: 2200 }, (_, i) => ({ issueId: i + 1, title: `Exact comic ${i}`, mu: '2000-01-01' }));
  items.push({ issueId: -500, title: 'Hand entry', source: 'manual' });
  const state = addIssuesToList(list, 'offline', items).state;
  state.overrides = { 2: 'available', 3: 'unavailable' };
  state.notes[1] = 'Remember';
  return { disk, raw, records, database, open, state };
}

test('a large library reopens offline with exact comic details and portable choices, not a writable downgrade', async () => {
  const { disk, records, open, state } = fixture();
  const before = JSON.stringify(exportBackup(state));
  disk.set(KEY, before);
  const store = await open();
  await store.updatePrepared((s) => markRead(s, 1, true, 123));
  assert.equal(store.lastUpdateOk, true);
  assert.ok(disk.get(KEY).length < before.length / 5);
  assert.throws(() => migrate(JSON.parse(disk.get(KEY))), /Unsupported schema/);
  assert.equal([...records.values()].some((text) => JSON.parse(text).prior === before), true);
  const saved = [...records];
  store.update((s) => markRead(s, 4, true, 456));
  store.update((s) => upsertIssue(s, { issueId: 10, title: 'A correction', hydrated: true }));
  assert.deepEqual([...records], saved);
  const second = await open();
  assert.equal(second.blocked, false);
  assert.deepEqual(second.state, store.state);
  const captured = await captureCompleteBackup({ storage: second.storage, cryptoProvider: webcrypto });
  assert.deepEqual(captured.backup.components.reader.issues, store.state.issues);
  assert.deepEqual(captured.backup.components.reader.overrides, state.overrides);
  assert.deepEqual(captured.backup.components.reader.read, { 1: 123, 4: 456 });
  assert.equal(captured.text.includes('detailId'), false);
});

test('an iOS read mark reuses unchanged details without parsing the whole library, including narrowed notes', async (t) => {
  const document = globalThis.document;
  globalThis.document = { documentElement: { dataset: { platform: 'ios' } } };
  t.after(() => {
    if (document === undefined) delete globalThis.document;
    else globalThis.document = document;
  });
  const { open, state } = fixture();
  state.notes[1] = 'Reader\u2019s \u4e00';
  state.issues[1].title = 'One\u2019s own';
  const guarded = new CompleteRestore({ storage: (await open()).storage, locks: null, events: null });
  await guarded.start();
  const store = new Store({ storage: observeSavedWrites(guarded.storage, () => {}) });
  store.load();
  assert.ok((await store.updatePrepared(() => state)).ok);
  store.update((s) => upsertIssue(s, { issueId: 10, title: 'Changed \u4e8c', hydrated: true }));
  const parses = t.mock.method(JSON, 'parse');
  const writes = t.mock.method(JSON, 'stringify');
  store.update((s) => markRead(s, 4, true, 456));
  const whole = parses.mock.calls.some(({ arguments: [text] }) => text.includes('Exact comic 2199'));
  const encoded = writes.mock.calls.filter(({ result }) => result?.includes('Exact comic 2199'));
  parses.mock.restore();
  writes.mock.restore();
  assert.ok(store.lastUpdateOk);
  const reopened = await open();
  assert.deepEqual(reopened.state, store.state);
  assert.ok(reopened.storage.getItem(KEY) === store.storage.getItem(KEY));
  assert.equal(whole, false, 'a mark should parse progress only');
  assert.equal(encoded.length, 1, 'only the original save should serialize the comics');
});

test('an interrupted or unverifiable switch cannot replace the original or a later writer', async () => {
  for (const mode of ['throw', 'silent', 'corrupt', 'foreign', 'lost-publication']) {
    const { disk, raw, open, database, state } = fixture();
    const prior = JSON.stringify(exportBackup(state));
    const other = JSON.stringify({ writeToken: 'other', ...exportBackup(createEmptyState()) });
    disk.set(KEY, prior);
    const store = await open();
    if (mode === 'throw') database.write = async () => { throw new Error('quota'); };
    if (mode === 'silent') database.write = async () => {};
    if (mode === 'corrupt') database.read = async () => '{}';
    if (mode === 'lost-publication') raw.setItem = () => {};
    if (mode === 'foreign') {
      const write = database.write;
      database.write = async (...args) => { await write(...args); disk.set(KEY, other); };
    }
    await store.updatePrepared((s) => markRead(s, 1, true));
    assert.equal(store.lastUpdateOk, false, mode);
    assert.equal(disk.get(KEY), mode === 'foreign' ? other : prior, mode);
  }
});

test('missing or altered saved details pause the reader without salvaging an incomplete backup', async () => {
  const { disk, open, state, records } = fixture();
  const store = await open();
  await store.updatePrepared(() => state);
  const prior = disk.get(KEY);
  for (const value of ['{}', undefined]) {
    for (const key of records.keys()) records.set(key, value);
    const second = await open();
    second.update((s) => createList(s, { name: 'Must refuse' }));
    assert.equal(second.blocked, true);
    assert.equal(second.lastUpdateOk, false);
    assert.equal(disk.get(KEY), prior);
    assert.equal(disk.size, 1);
    assert.throws(() => second.storage.getItem(KEY), /saved comic details/);
  }
});

test('large restore and Undo keep their complete prior images; erase removes unreferenced versions', async () => {
  const { disk, open, state, records } = fixture();
  const store = await open();
  await store.updatePrepared(() => state);
  const before = store.storage.getItem(KEY);
  const next = upsertIssue(state, { issueId: 4, title: 'Other version', hydrated: true });
  const res = await store.restorePrepared(JSON.stringify(exportBackup(next)), store.captureRestore());
  assert.equal(res.ok, true);
  assert.ok(disk.get(PRERESTORE_KEY).length < before.length / 5);
  const second = await open();
  assert.equal(second.state.issues[4].title, 'Other version');
  assert.equal(second.captureRestore().snapshot, before);
  assert.equal((await second.restorePrepared(second.captureRestore().snapshot, second.captureRestore(), true)).ok, true);
  assert.deepEqual((await open()).state, state);
  assert.equal(second.eraseAll().ok, true);
  await second.storage.collect();
  assert.equal(records.size, 0);
});

test('startup only moves an unchanged, clean legacy library once the restore check permits it', async () => {
  const { disk, open, records, state } = fixture();
  const prior = JSON.stringify(exportBackup(state));
  disk.set(KEY, prior);
  const store = await open();
  const gate = { checkedAtStart: async () => {}, mayRewriteAtStart: () => false };
  await reconcileAtStart(gate, store);
  assert.equal(disk.get(KEY), prior);
  assert.equal(records.size, 0);
  gate.mayRewriteAtStart = () => true;
  await reconcileAtStart(gate, store);
  const moved = disk.get(KEY);
  assert.ok(moved.length < prior.length / 5);
  assert.ok(store.seenToken);
  assert.equal(JSON.parse([...records.values()][0]).prior, prior);
  const next = await open();
  assert.deepEqual(next.state, state);
  await reconcileAtStart(gate, next);
  assert.equal(disk.get(KEY), moved);
});

test('legacy migration never overwrites a tokenless concurrent edit or stores old synopsis prose', async () => {
  const { disk, open, records, database, state } = fixture();
  const old = exportBackup(state);
  old.issues[2].description = 'Forbidden synopsis';
  disk.set(KEY, JSON.stringify(old));
  const gate = { checkedAtStart: async () => {}, mayRewriteAtStart: () => true };
  await reconcileAtStart(gate, await open());
  assert.equal(records.size, 0);
  delete old.issues[2].description;
  disk.set(KEY, JSON.stringify(old));
  const edited = JSON.stringify({ ...old, notes: { 1: 'Saved elsewhere' } });
  const write = database.write;
  database.write = async (...args) => { await write(...args); disk.set(KEY, edited); };
  await reconcileAtStart(gate, await open());
  assert.ok(disk.get(KEY) === edited);
});

test('a failed restore and failed rewind retain the earlier checked backup, without overwriting another tab', async () => {
  for (const foreign of [false, true]) {
    const { disk, raw, state, open } = fixture();
    const earlier = JSON.stringify(exportBackup(state));
    const newcomer = JSON.stringify(exportBackup(createEmptyState()));
    disk.set(PRERESTORE_KEY, earlier);
    const store = await open();
    await store.updatePrepared(() => markRead(state, 1, true, 456));
    const put = raw.setItem;
    let copies = 0;
    raw.setItem = (key, value) => {
      if (key === KEY) {
        if (foreign) disk.set(PRERESTORE_KEY, newcomer);
        throw new Error('quota');
      }
      if (key === PRERESTORE_KEY && ++copies > 1) throw new Error('no room for repair');
      put(key, value);
    };
    const res = await store.restorePrepared(newcomer, store.captureRestore());
    assert.equal(res.ok, false);
    const after = await open();
    if (foreign) assert.equal(after.captureRestore().snapshot, newcomer);
    else assert.ok(after.salvageCopies().some(({ key }) => after.salvageRawAt(key) === earlier));
  }
});

test('a stale confirmation cannot bring back a recovery copy removed in another tab', async () => {
  const { disk, state, open } = fixture();
  disk.set(PRERESTORE_KEY, JSON.stringify(exportBackup(state)));
  const store = await open();
  const expected = store.captureRestore();
  disk.delete(PRERESTORE_KEY);
  const result = await store.restorePrepared(JSON.stringify(exportBackup(createEmptyState())), expected);
  assert.equal(result.ok, false);
  assert.equal(result.changed, false);
  assert.equal(disk.size, 0);
});

test('a recovery-only reference is not a main commit even when it holds a readable prior', async () => {
  const { disk, state, open } = fixture();
  disk.set(KEY, JSON.stringify(exportBackup(state)));
  const store = await open();
  await store.updatePrepared((s) => markRead(s, 1, true, 456));
  const { schemaVersion, detailId } = JSON.parse(disk.get(KEY));
  const ref = JSON.stringify({ schemaVersion, detailId });
  disk.set(KEY, ref);
  const second = await open();
  assert.equal(second.detailsUnavailable, true);
  assert.equal(disk.get(KEY), ref);
});

test('rechecking a version also detects removal after an earlier successful read', async () => {
  const { open, records, state, disk } = fixture();
  const store = await open();
  await store.updatePrepared(() => state);
  const saved = disk.get(KEY);
  records.clear();
  await store.storage.open();
  assert.throws(() => store.storage.getItem(KEY), /saved comic details/);
  store.update((s) => markRead(s, 1, true));
  assert.ok(store.detailsUnavailable && store.blocked);
  assert.ok(saved === disk.get(KEY));
});

test('a large published list update fits without writing a large inline delta', async () => {
  const { raw, disk, open, state } = fixture();
  const store = await open();
  const list = createList(createEmptyState(), { name: 'Offline', id: 'offline' });
  store.update(() => addIssuesToList(list, 'offline', [state.issues[1]]).state);
  const put = raw.setItem;
  raw.setItem = (key, value) => {
    if (value.length > 100000) throw new Error('quota');
    put(key, value);
  };
  const result = await saveListRevision(store, 'offline', JSON.stringify(store.state.lists.offline),
    Object.values(state.issues).filter((comic) => comic.issueId > 0));
  assert.equal(result.ok, true, result.error);
  assert.ok(disk.get(KEY).length < 100000);
  assert.equal((await open()).state.issues[2200].title, 'Exact comic 2199');
});

test('comic details stay inline through 512 KiB of UTF-8 and move on the next byte', async () => {
  const { disk, records, open } = fixture();
  const list = createList(createEmptyState(), { name: 'Limit', id: 'limit' });
  const items = Array.from({ length: 1500 }, (_, i) => ({ issueId: i + 1, title: `\u2605 ${i}` }));
  const state = addIssuesToList(list, 'limit', items).state;
  const limit = 512 * 1024;
  const padding = limit - Buffer.byteLength(JSON.stringify(state.issues));
  for (const [i, issue] of Object.values(state.issues).entries()) {
    issue.title += 'a'.repeat(Math.floor(padding / items.length) + Number(i < padding % items.length));
  }
  assert.equal(Buffer.byteLength(JSON.stringify(state.issues)), limit);
  const store = await open();
  assert.ok((await store.updatePrepared(() => state)).ok);
  assert.equal(records.size, 0);
  assert.deepEqual(JSON.parse(disk.get(KEY)).issues, state.issues);

  const next = upsertIssue(state, { ...state.issues[1], title: `${state.issues[1].title}!` });
  assert.equal(Buffer.byteLength(JSON.stringify(next.issues)), limit + 1);
  assert.ok((await store.updatePrepared(() => next)).ok);
  assert.ok(records.has(JSON.parse(disk.get(KEY)).detailId));
  assert.deepEqual((await open()).state.issues, next.issues);
});

test('a library large only because of notes needs no details database or lock', async () => {
  const { raw, disk } = fixture();
  const storage = createReadingStorage(raw, { locks: null, database: null });
  const store = new Store({ storage });
  store.load();
  const state = createEmptyState();
  for (let i = 1; i <= 1000; i++) state.notes[i] = 'note '.repeat(115);
  await store.updatePrepared(() => state);
  assert.ok(store.lastUpdateOk);
  assert.deepEqual(JSON.parse(disk.get(KEY)).notes, state.notes);
  assert.ok(store.eraseAll().ok);
  await storage.collect();
});

test('a missing main write during migration retains the verified prior even if the key disappears', async () => {
  const { disk, state, raw, open } = fixture();
  const prior = JSON.stringify(exportBackup(state));
  disk.set(KEY, prior);
  const store = await open();
  const put = raw.setItem;
  raw.setItem = (key, text) => key === KEY ? disk.delete(KEY) : put(key, text);
  await store.moveDetailsAtStart(() => true);
  const next = await open();
  assert.ok(next.salvageCopies().some(({ key }) => next.salvageRawAt(key) === prior));
});

test('invalid recovery bytes do not prevent a verified large replacement or get treated as a library', async () => {
  const { disk, open, state } = fixture();
  const corrupt = '{"writeToken":"broken"' + ' '.repeat(530000);
  disk.set(KEY, corrupt);
  const store = await open();
  assert.ok(store.blocked);
  const result = await store.restorePrepared(JSON.stringify(exportBackup(state)), store.captureRestore());
  assert.ok(result.ok, result.errors.join(' '));
  const next = await open();
  assert.deepEqual(next.state, state);
  assert.ok(next.captureRestore().snapshot === corrupt);
});

test('a startup reread of the same bytes cannot cancel the verified move, but an intervening edit can', async () => {
  for (const edited of [false, true]) {
    const { disk, database, open, state } = fixture();
    const prior = JSON.stringify(exportBackup(state));
    disk.set(KEY, prior);
    const store = await open();
    const write = database.write;
    database.write = async (...args) => {
      await write(...args);
      if (edited) store.update((s) => markRead(s, 1, true, 789));
      else store.adoptForeignWrite(prior);
    };
    await reconcileAtStart({ checkedAtStart: async () => {}, mayRewriteAtStart: () => true }, store);
    if (!edited) assert.equal(JSON.parse(disk.get(KEY)).schemaVersion, 5);
    else assert.equal((await open()).state.read[1], 789);
  }
});

test('a crash after two more preparations can reopen the last flushed local commit', async () => {
  const { disk, state, records, open } = fixture();
  const store = await open();
  await store.updatePrepared(() => state);
  const flushed = disk.get(KEY);
  for (const title of ['Next', 'Newest']) {
    await store.updatePrepared((s) => upsertIssue(s, { issueId: 20, title, hydrated: true }));
    assert.equal(store.lastUpdateOk, true);
  }
  disk.set(KEY, flushed);
  const reopened = await open();
  assert.equal(reopened.blocked, false);
  assert.equal(reopened.state.issues[20].title, state.issues[20].title);
  await reopened.storage.collect();
  assert.equal(records.size, 1, 'explicit cleanup keeps the live version only');
});

test('a damaged write of the local migration result retains a discoverable exact recovery copy', async () => {
  const { disk, state, raw, open } = fixture();
  const prior = JSON.stringify(exportBackup(state));
  disk.set(KEY, prior);
  const store = await open();
  const put = raw.setItem;
  raw.setItem = (key, text) => put(key, key === KEY ? text.slice(0, 90) : text);
  await store.moveDetailsAtStart(() => true);
  assert.ok(store.saveUncertain);
  const next = await open();
  assert.ok(next.blocked);
  assert.ok(next.salvageCopies().some(({ key }) => next.salvageRawAt(key) === prior));
  await next.storage.collect();
  assert.ok((await open()).salvageCopies().some(({ key }) => next.salvageRawAt(key) === prior));
});

test('a later success cannot claim an earlier refused prepared update was saved', async () => {
  const { open, raw, disk } = fixture();
  const store = await open();
  const write = raw.setItem;
  raw.setItem = () => {};
  const first = store.updatePrepared((s) => createList(s, { id: 'first', name: 'First' }));
  raw.setItem = write;
  const second = store.updatePrepared((s) => createList(s, { id: 'second', name: 'Second' }));
  const [refused, saved] = await Promise.all([first, second]);
  assert.equal(refused.ok, false);
  assert.match(refused.error, /wasn't saved/);
  assert.equal(saved.ok, true);
  assert.deepEqual(JSON.parse(disk.get(KEY)).listOrder, ['second']);
});

test('replaying a legacy journal can put a nonstandard prior value back verbatim', async () => {
  const { open, disk, state } = fixture();
  const store = await open();
  await store.updatePrepared(() => state);
  const storage = store.storage;
  const current = storage.getItem(KEY);
  for (const prior of ['{"writeToken":"bad"' + ' '.repeat(540000),
    JSON.stringify({ writeToken: 'prior', schemaVersion: 4, issues: state.issues })]) {
    await storage.prepare([{ key: KEY, value: prior }], () => storage.setItem(KEY, prior));
    assert.equal(disk.get(KEY), prior);
    await storage.prepare([{ key: KEY, value: current }], () => storage.setItem(KEY, current));
    assert.equal(storage.getItem(KEY), current);
  }
});

// Chromium erases an IndexedDB store that reports corruption and leaves localStorage alone, so a
// large library can open with its comic details gone for good (review r5088980032 on #1884).
function library(count, name) {
  const id = name.toLowerCase();
  const items = Array.from({ length: count }, (_, i) => ({ issueId: i + 1, title: `${name} comic ${i}`, mu: '2000-01-01' }));
  return addIssuesToList(createList(createEmptyState(), { name, id }), id, items).state;
}

const keptCopies = (disk) => [...disk.keys()].filter((key) => key.startsWith(SALVAGE_KEY)).map((key) => disk.get(key));

for (const [label, damage] of [
  ['removed', (records) => records.clear()],
  ['altered', (records) => { for (const id of records.keys()) records.set(id, '{}'); }],
]) {
  test(`comic details ${label} for good let the reader start fresh, keeping what is left byte for byte`, async () => {
    const { disk, records, open } = fixture();
    const first = await open();
    await first.updatePrepared(() => markRead(library(2200, 'Large'), 1, true, 5));
    const complete = await captureCompleteBackup({ storage: first.storage, cryptoProvider: webcrypto });
    const backup = await parseCompleteBackup(complete.text, { cryptoProvider: webcrypto });
    const stored = disk.get(KEY);
    damage(records);
    const store = await open();
    assert.ok(store.blocked && store.detailsLost);
    assert.match(store.blockedReason, /^Your library's comic details are missing from this browser, and reopening won't bring them back\./);
    store.update((s) => createList(s, { name: 'Must refuse' }));
    assert.equal(store.lastUpdateOk, false, 'ordinary saves stay paused');
    await assert.rejects(captureCompleteBackup({ storage: store.storage, cryptoProvider: webcrypto }));
    assert.throws(() => prepareCompleteRestore({ backup, storage: store.storage, isExclusive: () => true }), {
      message: "Your library's comic details are missing. Start fresh first, then restore this backup. Nothing was replaced.",
    });
    assert.equal(disk.size, 1, 'nothing is written before the reader chooses');
    assert.equal(store.salvagedRaw(), stored, 'Download offers the stored bytes');
    assert.deepEqual(store.salvageCopies(), []);
    assert.equal(store.startFresh(), true, store.lastError);
    assert.deepEqual(JSON.parse(store.storage.getItem(KEY)).listOrder, []);
    assert.deepEqual(keptCopies(disk), [stored], 'starting fresh keeps the stored bytes aside');
    assert.ok(!store.detailsUnavailable && !store.detailsLost);
    const reopened = await open();
    assert.equal(reopened.blocked, false, 'no second offer after the choice');
    assert.equal(reopened.salvageCopies()?.length, 1);
  });
}

test('a details database that does not answer still refuses every replacement and keeps nothing aside', async () => {
  const { disk, database, open } = fixture();
  const first = await open();
  await first.updatePrepared(() => library(2200, 'Large'));
  const stored = disk.get(KEY);
  database.read = async () => { throw Object.assign(new Error('timeout'), { name: 'SavedDetailsError' }); };
  const store = await open();
  assert.ok(store.blocked && store.detailsUnavailable && !store.detailsLost);
  assert.match(store.blockedReason, /Reopen the app to try again/);
  assert.equal(store.captureRestore().ok, false);
  assert.equal(store.startFresh(), false);
  assert.equal(disk.size, 1, 'nothing is set aside for a failure that reopening can fix');
  assert.equal(disk.get(KEY), stored);
});

test('a saved copy whose comic details are gone no longer blocks restoring a backup', async () => {
  const { disk, records, open } = fixture();
  const first = await open();
  await first.updatePrepared(() => library(2200, 'Large'));
  assert.ok((await first.restorePrepared(JSON.stringify(exportBackup(library(5, 'Small'))), first.captureRestore())).ok);
  const snapshot = disk.get(PRERESTORE_KEY);
  assert.ok(snapshot.includes('"detailId":'));
  records.clear();
  const store = await open();
  assert.equal(store.blocked, false);
  const expected = store.captureRestore();
  assert.equal(expected.ok, true, expected.errors?.join(' '));
  assert.equal(expected.snapshot, snapshot, 'the lost copy reads as its stored bytes');
  assert.equal(store.restoreOffer().summary, "This saved copy's comic details are missing, so it can't be restored.");
  assert.equal(store.restoreOffer().unrestorable, true);
  const result = await store.restorePrepared(JSON.stringify(exportBackup(library(3, 'Backup'))), expected);
  assert.equal(result.ok, true, result.errors?.join(' '));
  assert.deepEqual(JSON.parse(store.storage.getItem(KEY)).listOrder, ['backup']);
});

test('a backup replaces a library whose comic details are gone, keeping what was left and the saved copy', async () => {
  const { disk, records, open } = fixture();
  const first = await open();
  await first.updatePrepared(() => library(5, 'Small'));
  assert.ok((await first.restorePrepared(JSON.stringify(exportBackup(library(2200, 'Large'))), first.captureRestore())).ok);
  const stored = disk.get(KEY);
  const snapshot = disk.get(PRERESTORE_KEY);
  assert.ok(stored.includes('"detailId":') && !snapshot.includes('"detailId":'), 'a lost library beside a restorable saved copy');
  records.clear();
  const store = await open();
  const expected = store.captureRestore();
  assert.equal(expected.ok, true, expected.errors?.join(' '));
  assert.equal(expected.lost, true);
  assert.equal(expected.main, stored);
  const result = await store.restorePrepared(JSON.stringify(exportBackup(library(2300, 'Backup'))), expected);
  assert.equal(result.ok, true, result.errors?.join(' '));
  assert.deepEqual(JSON.parse(store.storage.getItem(KEY)).listOrder, ['backup']);
  assert.ok(disk.get(KEY).includes('"detailId":'), 'the large backup keeps its details in the database');
  assert.deepEqual(keptCopies(disk), [stored], 'what was left is kept byte for byte');
  assert.equal(disk.get(PRERESTORE_KEY), snapshot, 'the saved copy that still restores is untouched');
  const offer = store.restoreOffer();
  assert.equal(offer.kind, 'copy', 'no Undo is offered to a library that cannot be restored');
  assert.match(offer.summary, /^1 lists, 5 comics/);
  store.update((s) => markRead(s, 1, true, 7));
  assert.equal(store.lastUpdateOk, true, 'saving resumes');
  assert.equal((await open()).blocked, false);
});

test('a library whose comic details are gone is never replaced unless its kept copy reads back', async () => {
  const { disk, raw, records, open } = fixture();
  const first = await open();
  await first.updatePrepared(() => library(2200, 'Large'));
  const stored = disk.get(KEY);
  records.clear();
  const setItem = raw.setItem;
  raw.setItem = (key, value) => { if (!key.startsWith(SALVAGE_KEY)) setItem(key, value); };
  const store = await open();
  const expected = store.captureRestore();
  assert.equal(expected.lost, true);
  const result = await store.restorePrepared(JSON.stringify(exportBackup(library(3, 'Backup'))), expected);
  assert.equal(result.ok, false);
  assert.equal(result.changed, false);
  assert.equal(disk.get(KEY), stored);
  assert.equal(store.startFresh(), false);
  assert.equal(disk.get(KEY), stored);
  assert.ok(store.blocked && store.detailsLost);
});
