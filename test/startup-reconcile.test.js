// The startup identity move against a retained complete restore. A browser that loses localStorage
// writes after a restore finished keeps the journal and the reader's earlier bytes; the move used to
// rewrite those bytes before the journal was read, so a finishable lost restore read as foreign.
// Reproduced by lane 7's probe on 2026-12-07 with the bundled Wolverine correction; synthetic storage
// and journal, no real saved data.

import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { identityCorrections } from '../src/data/identityCorrections.js';
import { createEmptyState, createList, addIssuesToList, exportBackup, normalizeIssue, validateBackup } from '../src/js/lib/model.js';
import { createCompleteBackup } from '../src/js/lib/completeBackup.js';
import { CompleteRestore, readMarker, reconcileAtStart } from '../src/js/lib/completeRestore.js';
import { Store, KEY } from '../src/js/storage.js';

const correction = identityCorrections.find((entry) =>
  entry.catalogId === 'wolverine-reading-order' && entry.from === -1224479109 && entry.to === 16114);

function priorState() {
  const state = createEmptyState();
  state.lists.wolverine = {
    name: 'Disposable guide', description: '', catalogId: correction.catalogId,
    itemIds: [correction.from], collectedIn: {}, deferredIssueIds: [],
  };
  state.listOrder = ['wolverine'];
  state.issues[correction.from] = normalizeIssue({ issueId: correction.from, title: correction.legacyTitle });
  state.notes[correction.from] = 'Disposable note';
  state.read[correction.from] = 1700000000000;
  const checked = validateBackup(state);
  assert.equal(checked.ok, true, checked.errors.join('\n'));
  return checked.state;
}

async function incomingFile(state = null) {
  if (!state) {
    state = createList(createEmptyState(), { id: 'from-backup', name: 'Disposable restored list' });
    state = addIssuesToList(state, 'from-backup', [{ issueId: 7, title: 'Seven' }]).state;
  }
  const reader = exportBackup(state);
  delete reader.exportedAt;
  return createCompleteBackup({
    reader,
    history: { format: 'recap-page-list-history', version: 1, records: [] },
    settings: { covers: true, filter: 'all', hideDescriptions: false, readingShortcut: true, sidebarCollapsed: null, theme: 'system' },
    draft: null,
  }, { cryptoProvider: webcrypto });
}

test('a real old Gala complete backup restores its signed bytes before startup merges both placeholders', async () => {
  const entries = identityCorrections.filter(({ sameEditionGroup }) => sameEditionGroup === 'x-men-hellfire-gala-2023-1');
  let old = createEmptyState();
  for (const { catalogId, from, legacyTitle } of entries) {
    old = createList(old, { id: catalogId, catalogId, name: 'Renamed saved guide' });
    old = addIssuesToList(old, catalogId, [{ issueId: from, title: legacyTitle }]).state;
    old.read[from] = 1700000000123;
    old.notes[from] = 'Same saved note';
  }
  const file = await incomingFile(old);
  const storage = memoryStorage([]);
  const locks = fakeLocks();
  const journal = fakeJournal();
  const make = () => new CompleteRestore({
    storage, locks, journal, events: null, clock: () => 864000000,
    cryptoProvider: webcrypto, reload: () => {}, lockAnswerMs: 200,
  });
  const first = make();
  try {
    await first.start();
    await first.inspect();
    const restored = await first.restore(file.text);
    assert.equal(restored.ok, true, restored.error);
    const raw = JSON.parse(storage.getItem(KEY));
    for (const { catalogId, from } of entries) assert.deepEqual(raw.lists[catalogId].itemIds, [from]);
  } finally { await first.releaseShared(); }
  const restart = make();
  try {
    restart.start();
    const store = new Store({ storage: restart.storage });
    store.load();
    assert.deepEqual(await reconcileAtStart(restart, store), { ok: true, changed: true });
    for (const { catalogId, from, to } of entries) {
      assert.deepEqual(store.state.lists[catalogId].itemIds, [to]);
      assert.equal(store.state.notes[to], old.notes[from]);
      assert.equal(store.state.read[from], undefined);
    }
    assert.deepEqual(await reconcileAtStart(restart, store), { ok: true, changed: false });
  } finally { await restart.releaseShared(); }
});

function memoryStorage(entries) {
  const values = new Map(entries);
  const history = [new Map(values)];
  return {
    get length() { return values.size; },
    key: (index) => [...values.keys()][index] ?? null,
    getItem: (key) => values.get(key) ?? null,
    setItem(key, value) { values.set(key, String(value)); history.push(new Map(values)); },
    removeItem(key) { values.delete(key); history.push(new Map(values)); },
    rewind(index) {
      values.clear();
      for (const [key, value] of history[index]) values.set(key, value);
      history.length = index + 1;
    },
  };
}

function fakeLocks() {
  const held = [];
  const queue = [];
  const fits = (mode) => mode === 'exclusive' ? held.length === 0 : held.every((entry) => entry.mode === 'shared');
  function pump() {
    while (queue.length && fits(queue[0].mode)) {
      const next = queue.shift();
      const entry = { mode: next.mode };
      held.push(entry);
      next.resolve(entry);
    }
  }
  return {
    async request(name, options, callback) {
      const mode = options.mode ?? 'exclusive';
      let entry;
      if (options.ifAvailable) {
        if (queue.length || !fits(mode)) return callback(null);
        entry = { mode };
        held.push(entry);
      } else {
        entry = await new Promise((resolve) => { queue.push({ mode, resolve }); pump(); });
      }
      try { return await callback({ name, mode }); } finally { held.splice(held.indexOf(entry), 1); pump(); }
    },
  };
}

function fakeJournal() {
  let plan = null;
  let progress = null;
  return {
    available: true,
    async read() {
      if (plan === null && progress === null) return null;
      if (plan && progress && plan.id === progress.id) return structuredClone({ ...plan, ...progress });
      return { unmatched: true, plan: structuredClone(plan), progress: structuredClone(progress) };
    },
    async readProgress() { return structuredClone(progress); },
    async begin(record) {
      const { writes, direction, phase, finishedAt, ...rest } = record;
      plan = structuredClone(rest);
      progress = { id: record.id, writes, direction, phase, finishedAt };
    },
    async progress(record) {
      progress = { id: record.id, writes: record.writes, direction: record.direction, phase: record.phase, finishedAt: record.finishedAt };
    },
    async remove() { plan = null; progress = null; return true; },
  };
}

// A finished restore whose localStorage writes were all lost, then a fresh start that has loaded
// the reader's earlier bytes and is about to run its startup work.
async function afterLostRestore() {
  const priorRaw = JSON.stringify({ writeToken: 'disposable-prior', ...exportBackup(priorState()) });
  const storage = memoryStorage([[KEY, priorRaw]]);
  const locks = fakeLocks();
  const journal = fakeJournal();
  const make = () => new CompleteRestore({
    storage, locks, journal, events: null, clock: () => 864000000,
    cryptoProvider: webcrypto, reload: () => {}, lockAnswerMs: 200,
  });
  const first = make();
  await first.start();
  await first.inspect();
  const restored = await first.restore((await incomingFile()).text);
  assert.equal(restored.ok, true, restored.error);
  storage.rewind(0);
  await first.releaseShared();
  assert.equal(readMarker(storage).state, 'absent');
  const next = make();
  next.start();
  const store = new Store({ storage: next.storage });
  store.load();
  return { priorRaw, storage, journal, next, store };
}

test('the startup move waits for the journal and leaves a lost restore finishable', async () => {
  assert.ok(correction, 'the reviewed bundled correction must exist unchanged');
  const { priorRaw, storage, next, store } = await afterLostRestore();
  try {
    assert.equal(await reconcileAtStart(next, store), null);
    assert.equal(storage.getItem(KEY), priorRaw);
    assert.deepEqual({ kind: next.state.recovery?.kind, canFinish: next.state.recovery?.canFinish }, { kind: 'lost', canFinish: true });
    const finished = await next.recover('forward');
    assert.equal(finished.ok, true, finished.error);
    assert.equal(JSON.parse(storage.getItem(KEY)).lists['from-backup'].name, 'Disposable restored list');
  } finally { await next.releaseShared(); }
});

test('an unreadable journal skips the move, and a later readable start still finds the lost restore', async () => {
  const { priorRaw, storage, journal, next, store } = await afterLostRestore();
  try {
    const read = journal.read;
    journal.read = async () => { throw new Error('injected temporary journal read failure'); };
    assert.equal(await reconcileAtStart(next, store), null);
    assert.equal(storage.getItem(KEY), priorRaw);
    journal.read = read;
    await next.inspect();
    assert.deepEqual({ kind: next.state.recovery?.kind, canFinish: next.state.recovery?.canFinish }, { kind: 'lost', canFinish: true });
  } finally { await next.releaseShared(); }
});

test('with no restore journal at all the move still runs at startup', async () => {
  const priorRaw = JSON.stringify({ writeToken: 'disposable-prior', ...exportBackup(priorState()) });
  const storage = memoryStorage([[KEY, priorRaw]]);
  const restore = new CompleteRestore({
    storage, locks: fakeLocks(), journal: { available: false }, events: null, clock: () => 864000000,
    cryptoProvider: webcrypto, reload: () => {}, lockAnswerMs: 200,
  });
  restore.start();
  const store = new Store({ storage: restore.storage });
  store.load();
  try {
    assert.deepEqual(await reconcileAtStart(restore, store), { ok: true, changed: true });
    assert.equal(store.state.notes[correction.to], 'Disposable note');
  } finally { await restore.releaseShared(); }
});

test('every automatic startup writer shares one check, and a lost restore refuses all of them', async () => {
  const { priorRaw, storage, next, store } = await afterLostRestore();
  try {
    const check = next.checkedAtStart();
    assert.equal(next.checkedAtStart(), check);
    await check;
    assert.equal(next.mayRewriteAtStart(), false);
    assert.equal(next.state.recovery?.kind, 'lost');
    assert.equal(await reconcileAtStart(next, store), null);
    assert.equal(storage.getItem(KEY), priorRaw);
  } finally { await next.releaseShared(); }
});

test('a startup check that fails blocks automatic writes, says so, and rejects the move', async () => {
  const { priorRaw, storage, next, store } = await afterLostRestore();
  try {
    const failure = new Error('injected startup check failure');
    next.inspect = async () => { throw failure; };
    const state = await next.checkedAtStart();
    assert.equal(next.startCheckError, failure);
    assert.equal(next.mayRewriteAtStart(), false);
    assert.match(state.unavailableReason ?? '', /could not check for an unfinished complete restore/);
    await assert.rejects(reconcileAtStart(next, store), failure);
    assert.equal(storage.getItem(KEY), priorRaw);
  } finally { await next.releaseShared(); }
});

test('an ordinary start lets the automatic writers through once the check has run', async () => {
  const priorRaw = JSON.stringify({ writeToken: 'disposable-prior', ...exportBackup(priorState()) });
  const storage = memoryStorage([[KEY, priorRaw]]);
  const restore = new CompleteRestore({
    storage, locks: fakeLocks(), journal: fakeJournal(), events: null, clock: () => 864000000,
    cryptoProvider: webcrypto, reload: () => {}, lockAnswerMs: 200,
  });
  restore.start();
  try {
    assert.equal(restore.state.phase, 'pending');
    await restore.checkedAtStart();
    assert.equal(restore.mayRewriteAtStart(), true);
    assert.equal(restore.startCheckError, null);
  } finally { await restore.releaseShared(); }
});
test('a failed startup check keeps automatic writes blocked even after a later read succeeds', async () => {
  const storage = memoryStorage([[KEY, JSON.stringify({ writeToken: 'disposable-prior', ...exportBackup(priorState()) })]]);
  const restore = new CompleteRestore({
    storage, locks: fakeLocks(), journal: fakeJournal(), events: null, clock: () => 864000000,
    cryptoProvider: webcrypto, reload: () => {}, lockAnswerMs: 200,
  });
  restore.start();
  try {
    const inspect = restore.inspect.bind(restore);
    restore.inspect = async () => { throw new Error('injected startup check failure'); };
    await restore.checkedAtStart();
    restore.inspect = inspect;
    await restore.inspect();
    assert.equal(restore.journalUnchecked, false);
    assert.equal(restore.mayRewriteAtStart(), false);
  } finally { await restore.releaseShared(); }
});
