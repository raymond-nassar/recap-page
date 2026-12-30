import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  addsIdentityConflict, guardIdentityImport, identityConflicts, reconcileIdentities, validateIdentityCorrections,
} from '../src/js/lib/identityReconcile.js';
import {
  addIssuesToList, createEmptyState, createList, deleteList, duplicateList, exportBackup, heldLiftTable, markRead, mergeIssueMetadata, normalizeIssue,
  setIssueNote, setIssueRating, setOverride, validateBackup, restoreList,
} from '../src/js/lib/model.js';
import { appViewerFor } from '../src/js/lib/marvelComicsApp.js';
import { taggedViewer, viewerKey } from '../src/js/lib/marvelComicsAppUrl.js';
import { launchUrl } from '../src/js/reader.js';
import { KEY, PRERESTORE_KEY, Store } from '../src/js/storage.js';
import { createCompleteBackup, parseCompleteBackup, prepareCompleteRestore } from '../src/js/lib/completeBackup.js';
import { heldLifts, identityCorrections } from '../src/data/identityCorrections.js';
import { readPublishedWolverineSuccessor } from './helpers/wolverine-correction-history.mjs';

// Disposable data only. The Wolverine numbers are the adjudicated Cable & Deadpool #44 match from
// #1601: the old guide key, its provider number and its Marvel Comics app viewer.
const OLD = -1224479109;
const PROVIDER = 16114;
const VIEWER = '9350';
const CANONICAL_TITLE = 'Cable & Deadpool (2004) #44';
const LEGACY_TITLE = 'Cable & Deadpool #44';
const WOLVERINE = 'wolverine-reading-order';
const BRIDGE = 'bridge-reading-order';
const corrections = [{
  catalogId: WOLVERINE, from: OLD, to: PROVIDER, appViewer: VIEWER,
  title: CANONICAL_TITLE, legacyTitle: LEGACY_TITLE, evidence: 'disposable',
}];
const viewerFor = (id) => (id === PROVIDER ? VIEWER : null);
const catalogIdsFor = (viewer) => (viewer === VIEWER ? [PROVIDER] : []);
const options = { corrections, viewerFor, catalogIdsFor };

const RUNAWAYS_FROM = -1200736424;
const RUNAWAYS_VIEWER = '12618';
const RUNAWAYS_KEY = viewerKey(RUNAWAYS_VIEWER);
const RUNAWAYS_TITLE = 'Runaways (2015) #1';
const WINTER_SOLDIER = 'winter-soldier-bucky-barnes-reading-order';
const runawaysOptions = {
  corrections: [{
    catalogId: WINTER_SOLDIER, from: RUNAWAYS_FROM, to: RUNAWAYS_KEY,
    appViewer: RUNAWAYS_VIEWER, title: RUNAWAYS_TITLE, legacyTitle: RUNAWAYS_TITLE,
    evidence: 'disposable verified alias',
  }],
  viewerFor: () => null,
  catalogIdsFor: () => [],
};

const FCBD_FIRST = -1103792078;
const FCBD_SECOND = -1027689073;
const FCBD_TARGET = 52986;
const FCBD_VIEWER = '12467';
const FCBD_GROUP = 'fcbd-2015-secret-wars-0';
const FCBD_TITLE = 'Disposable confirmed FCBD comic';
const FCBD_CORRECTIONS = [{
  catalogId: WINTER_SOLDIER, from: FCBD_FIRST, to: FCBD_TARGET, appViewer: FCBD_VIEWER,
  title: FCBD_TITLE, legacyTitle: 'Disposable Winter Soldier source label',
  evidence: 'disposable reviewed same-edition evidence', sameEditionGroup: FCBD_GROUP,
}, {
  catalogId: 'namor-sub-mariner-reading-order', from: FCBD_SECOND, to: FCBD_TARGET, appViewer: FCBD_VIEWER,
  title: FCBD_TITLE, legacyTitle: 'Disposable Namor source label',
  evidence: 'disposable reviewed same-edition evidence', sameEditionGroup: FCBD_GROUP,
}];
const fcbdViewerFor = (id) => (id === FCBD_TARGET ? FCBD_VIEWER : null);
const fcbdCatalogIdsFor = (viewer) => (viewer === FCBD_VIEWER ? [FCBD_TARGET] : []);
const fcbdOptions = {
  corrections: FCBD_CORRECTIONS, viewerFor: fcbdViewerFor, catalogIdsFor: fcbdCatalogIdsFor,
};

function list(name, catalogId, itemIds, extra = {}) {
  return { name, description: '', catalogId, itemIds, collectedIn: {}, deferredIssueIds: [], ...extra };
}

function issue(issueId, title, extra = {}) {
  return normalizeIssue({ issueId, title, source: 'api', ...extra });
}

// The shape a build before this release saved: the comic under the Wolverine guide's own key with
// progress on it, one neighbour either side so order is observable, and an unrelated custom list.
function oldLibrary({ withCustom = true } = {}) {
  const lists = Object.assign(Object.create(null), {
    wolverine: list('Disposable Wolverine guide', WOLVERINE, [101, OLD, 102], {
      collectedIn: { [OLD]: 'Disposable book label' }, deferredIssueIds: [OLD],
    }),
  });
  if (withCustom) lists.custom = list('Unrelated saved comics', null, [-55]);
  return {
    schemaVersion: 4, app: 'recap-page', active: null,
    listOrder: Object.keys(lists), lists,
    issues: {
      101: issue(101, 'Before'), 102: issue(102, 'After'), [OLD]: issue(OLD, LEGACY_TITLE),
      ...(withCustom ? { [-55]: issue(-55, 'Previously accepted arbitrary negative') } : {}),
    },
    read: { [OLD]: 1700000000123 },
    notes: { [OLD]: 'Disposable note from the old Wolverine guide' },
    ratings: { [OLD]: 4.5 },
    overrides: { [OLD]: 'unavailable' },
  };
}

function oldRunawaysLibrary({ destinationRecord = null, destinationHolder = false, withSourceProgress = true } = {}) {
  const lists = Object.assign(Object.create(null), {
    winter: list('Disposable Winter Soldier guide', WINTER_SOLDIER, [RUNAWAYS_FROM], {
      collectedIn: { [RUNAWAYS_FROM]: 'Disposable collected edition' },
      deferredIssueIds: [RUNAWAYS_FROM],
    }),
    catalog: list('Unrelated catalog comic', null, [12618]),
  });
  if (destinationHolder) lists.custom = list('Unrelated saved list', null, [RUNAWAYS_KEY]);
  return {
    schemaVersion: 4, app: 'recap-page', active: null,
    listOrder: Object.keys(lists), lists,
    issues: {
      [RUNAWAYS_FROM]: issue(RUNAWAYS_FROM, RUNAWAYS_TITLE, { source: 'curated' }),
      12618: issue(12618, 'Black Panther (1998) #49'),
      ...(destinationRecord ? { [RUNAWAYS_KEY]: destinationRecord } : {}),
    },
    read: withSourceProgress ? { [RUNAWAYS_FROM]: 1700000000123 } : {},
    notes: withSourceProgress ? { [RUNAWAYS_FROM]: 'Disposable Runaways note' } : {},
    ratings: withSourceProgress ? { [RUNAWAYS_FROM]: 4.5 } : {},
    overrides: withSourceProgress ? { [RUNAWAYS_FROM]: 'unavailable' } : {},
  };
}

function oldFcbdLibrary({ secondHeld = true, secondHasState = true, equalValues = true } = {}) {
  const lists = Object.assign(Object.create(null), {
    winter: list('Disposable Winter Soldier guide', WINTER_SOLDIER, [FCBD_FIRST]),
  });
  if (secondHeld) {
    lists.namor = list('Disposable Namor guide', 'namor-sub-mariner-reading-order', [FCBD_SECOND]);
  }
  const issues = { [FCBD_FIRST]: issue(FCBD_FIRST, 'Disposable Winter Soldier source label') };
  const read = { [FCBD_FIRST]: 1700000000123 };
  const notes = { [FCBD_FIRST]: 'Disposable saved note' };
  const ratings = { [FCBD_FIRST]: 4 };
  const overrides = { [FCBD_FIRST]: 'unavailable' };
  if (secondHasState) {
    issues[FCBD_SECOND] = issue(FCBD_SECOND, 'Disposable Namor source label');
    read[FCBD_SECOND] = equalValues ? read[FCBD_FIRST] : 1700000000456;
    notes[FCBD_SECOND] = equalValues ? notes[FCBD_FIRST] : 'Different disposable saved note';
    ratings[FCBD_SECOND] = equalValues ? ratings[FCBD_FIRST] : 2;
    overrides[FCBD_SECOND] = equalValues ? overrides[FCBD_FIRST] : 'available';
  }
  return {
    schemaVersion: 4, app: 'recap-page', active: null,
    listOrder: Object.keys(lists), lists, issues, read, notes, ratings, overrides,
  };
}

test('the bundled aliases move solitary FCBD or Runaways progress and hold both old FCBD copies', () => {
  const registered = validateIdentityCorrections(identityCorrections);
  assert.equal(registered.ok, true, registered.errors.join('\n'));
  assert.equal(appViewerFor(FCBD_TARGET), FCBD_VIEWER);
  const single = oldFcbdLibrary({ secondHeld: false, secondHasState: false });
  single.issues[FCBD_FIRST] = issue(FCBD_FIRST, 'Secret Wars (2015) #0');
  const moved = reconcileIdentities(single);
  assert.deepEqual(moved.lists.winter.itemIds, [FCBD_TARGET]);
  assert.equal(moved.notes[FCBD_TARGET], single.notes[FCBD_FIRST]);
  const both = oldFcbdLibrary({ equalValues: false });
  both.issues[FCBD_FIRST] = issue(FCBD_FIRST, 'Secret Wars (2015) #0');
  both.issues[FCBD_SECOND] = issue(FCBD_SECOND, 'Secret Wars (2015) #0');
  assert.equal(reconcileIdentities(both), both);
  const runaways = oldRunawaysLibrary();
  const tagged = reconcileIdentities(runaways);
  assert.deepEqual(tagged.lists.winter.itemIds, [RUNAWAYS_KEY]);
  assert.deepEqual(tagged.lists.catalog.itemIds, [12618]);
  assert.equal(tagged.notes[RUNAWAYS_KEY], runaways.notes[RUNAWAYS_FROM]);
});

// Item F of 5.3.0: eleven placeholders resolved by the four signed correction plans. Each is checked
// against the shipped table alone, because one faulty entry makes the whole table apply nothing.
const itemF = identityCorrections.filter(({ evidence }) => evidence?.publishedCorrectionPlanDigest);
const POWER_PACK_27 = 'power-pack-1984-27';

const galaSlots = [
  ['emma-frost-reading-order', -161133952],
  ['hope-summers-reading-order', -447689596],
];
const GALA = 115803;
const GALA_TITLE = 'X-Men: Hellfire Gala (2023) #1';

test('removal Undo preserves pre-existing Gala, published-correction and viewer conflicts', () => {
  for (const [catalogId, from, to, title, appViewer] of [
    ['emma-frost-reading-order', -161133952, GALA, GALA_TITLE],
    [WOLVERINE, OLD, PROVIDER, LEGACY_TITLE],
    [null, viewerKey(VIEWER), PROVIDER, LEGACY_TITLE, VIEWER],
  ]) {
    let before = createList(createEmptyState(), { id: 'source', name: 'Source', catalogId });
    before = addIssuesToList(before, 'source', [{ issueId: from, title, appViewer }]).state;
    before = createList(before, { id: 'mine', name: 'Mine' });
    before = addIssuesToList(before, 'mine', [{ issueId: to, title }, { issueId: 4, title: 'After' }]).state;
    before = markRead(markRead(before, from, true, 1700000000123), to, true, 1700000000456);
    before.lists.mine.collectedIn = { [to]: 'My book' };
    before.lists.mine.deferredIssueIds = [to];
    before.lists.mine.note = 'My saved list note';
    const priorConflicts = identityConflicts(before);
    assert.deepEqual([...priorConflicts], [`${from}|${to}`]);
    assert.equal(reconcileIdentities(before), before);
    const removed = deleteList(before, 'mine');
    const candidate = restoreList(removed, before.lists.mine, { index: 1 });
    assert.deepEqual(candidate, before);
    assert.equal(guardIdentityImport(removed, candidate).conflict, true, 'an import gets no Undo exemption');
    const restored = guardIdentityImport(removed, candidate, undefined, priorConflicts);
    assert.equal(restored.conflict, false, 'Undo can put back the exact pair removal hid');
    assert.deepEqual(restored.state, before, 'both saved values, positions and annotations survive exactly');
  }
});

test('viewer-only many-to-one authorization is rejected before an untagged destination can be used', () => {
  const to = viewerKey(VIEWER);
  const entries = [OLD, -2345].map((from) => ({
    ...corrections[0], from, to, appViewer: VIEWER,
    sameEditionGroup: 'disposable-viewer-pair', allowManyToOne: true,
  }));
  const checked = validateIdentityCorrections(entries);
  assert.equal(checked.ok, false);
  assert.ok(checked.errors.some((error) => error.includes('viewer-only')));
  const state = oldLibrary({ withCustom: false });
  state.issues[to] = issue(to, 'An untagged saved record');
  assert.equal(reconcileIdentities(state, { corrections: entries }), state);
});

function oldGalaLibrary(slots = galaSlots.slice(0, 1)) {
  const state = createEmptyState();
  for (const [catalogId, from] of slots) {
    state.lists[catalogId] = list('My renamed list', catalogId, [101, from, 102], {
      collectedIn: { [from]: 'A saved book label' }, deferredIssueIds: [from],
    });
    state.listOrder.push(catalogId);
    state.issues[from] = issue(from, GALA_TITLE);
    state.read[from] = 1700000000123;
    state.notes[from] = 'Keep this note';
    state.ratings[from] = 4;
    state.overrides[from] = 'unavailable';
  }
  state.issues[101] = issue(101, 'Before');
  state.issues[102] = issue(102, 'After');
  return state;
}

test('Gala corrections preserve a renamed guide and saved progress, and apply only once', () => {
  assert.equal(validateIdentityCorrections(identityCorrections).ok, true);
  for (const slot of galaSlots) {
    const [catalogId, from] = slot;
    const before = oldGalaLibrary([slot]);
    const original = JSON.stringify(before);
    const after = reconcileIdentities(before);
    assert.deepEqual(after.lists[catalogId].itemIds, [101, GALA, 102]);
    assert.equal(after.lists[catalogId].name, 'My renamed list');
    assert.deepEqual(after.lists[catalogId].deferredIssueIds, [GALA]);
    assert.equal(after.lists[catalogId].collectedIn[GALA], 'A saved book label');
    for (const field of ['read', 'notes', 'ratings', 'overrides']) {
      assert.equal(after[field][GALA], before[field][from]);
      assert.equal(after[field][from], undefined);
    }
    assert.equal(JSON.stringify(before), original);
    assert.equal(reconcileIdentities(after), after);
    const removed = oldGalaLibrary([slot]);
    removed.lists[catalogId].itemIds = [101, 102];
    removed.lists[catalogId].collectedIn = {};
    removed.lists[catalogId].deferredIssueIds = [];
    const settled = reconcileIdentities(removed);
    assert.deepEqual(settled.lists[catalogId].itemIds, [101, 102], 'a removed placeholder is not re-added');
    assert.equal(settled.notes[GALA], removed.notes[from], 'orphaned progress is still preserved');
    assert.equal(reconcileIdentities(settled), settled);
    const cleared = { ...after, read: {}, notes: {}, ratings: {}, overrides: {} };
    assert.equal(reconcileIdentities(cleared), cleared, 'retained source metadata cannot resurrect cleared progress');
  }
});

test('Gala compatible merge preserves both guides, copies and deleted-list progress and permits Krakoa', () => {
  const both = oldGalaLibrary(galaSlots);
  const [emma, hope] = galaSlots;
  both.lists[hope[0]].collectedIn[hope[1]] = 'A different book in this list';
  both.lists[hope[0]].deferredIssueIds = [];
  const copied = duplicateList(both, emma[0]).state;
  const deleted = deleteList(both, hope[0]);
  for (const before of [both, copied, deleted, deleteList(deleted, emma[0])]) {
    const original = JSON.stringify(before);
    const after = reconcileIdentities(before);
    for (const [id, saved] of Object.entries(before.lists)) {
      assert.deepEqual(after.lists[id].itemIds, saved.itemIds.map((key) => galaSlots.some(([, from]) => from === key) ? GALA : key));
      const source = galaSlots.find(([, from]) => saved.itemIds.includes(from))[1];
      assert.equal(after.lists[id].collectedIn[GALA], saved.collectedIn[source]);
      assert.deepEqual(after.lists[id].deferredIssueIds, saved.deferredIssueIds.map(() => GALA));
      assert.equal(after.lists[id].name, saved.name);
    }
    assert.deepEqual(after.listOrder, before.listOrder);
    assert.equal(after.active, before.active);
    for (const [, from] of galaSlots) {
      assert.equal(after.issues[from], before.issues[from], 'source metadata stays intact');
      for (const field of ['read', 'notes', 'ratings', 'overrides']) {
        assert.equal(after[field][GALA], both[field][from]);
        assert.equal(after[field][from], undefined);
      }
    }
    assert.equal(JSON.stringify(before), original);
    assert.equal(reconcileIdentities(after), after);
    const shell = createList(after, { id: 'krakoa', name: 'Krakoa', catalogId: 'krakoa-before-fall-of-the-house-of-x' });
    const payload = JSON.parse(readFileSync(new URL('../src/data/krakoa_before_fall_of_the_house_of_x.json', import.meta.url)));
    const imported = addIssuesToList(shell, 'krakoa', payload.items).state;
    const accepted = guardIdentityImport(after, imported);
    assert.equal(accepted.conflict, false);
    assert.deepEqual(accepted.state.lists.krakoa.itemIds, payload.items.map(({ issueId }) => issueId));
    assert.equal(accepted.state.read[GALA], both.read[emma[1]]);
  }
});

test('Gala merge carries one-sided or equal values without preferring an existing canonical record', () => {
  const sources = galaSlots.map(([, from]) => from);
  const ids = [...sources, GALA];
  for (const field of ['read', 'notes', 'ratings', 'overrides']) {
    for (const present of [[], [ids[0]], [ids[1]], [GALA], sources, [ids[0], GALA], ids]) {
      const before = oldGalaLibrary(galaSlots);
      const value = before[field][ids[0]];
      before[field] = Object.fromEntries(present.map((id) => [id, value]));
      before.issues[GALA] = issue(GALA, GALA_TITLE, { pageCount: 80, digitalId: 64741, onSale: '2023-07-26' });
      const after = reconcileIdentities(before);
      assert.deepEqual(after[field], present.length ? { [GALA]: value } : {}, `${field}: ${present}`);
      assert.equal(after.issues[GALA], before.issues[GALA], 'existing metadata is not blended');
    }
  }
});

test('Gala whole-group conflicts preserve every value and refuse a new canonical import', () => {
  const [, hope] = galaSlots;
  const alternatives = { read: 1700000000001, notes: 'Different note', ratings: 1.5, overrides: 'available' };
  for (const [field, different] of Object.entries(alternatives)) {
    for (const id of [hope[1], GALA]) {
      const before = oldGalaLibrary(galaSlots);
      if (id === GALA) before.issues[GALA] = issue(GALA, GALA_TITLE);
      if (field === 'read') for (const [, from] of galaSlots) before.read[from] = 1700000000000;
      before[field][id] = different;
      const bytes = JSON.stringify(before);
      assert.equal(reconcileIdentities(before), before, `${field}: ${id}`);
      assert.equal(JSON.stringify(before), bytes);
      const shell = createList(before, { id: 'later', name: 'Later' });
      const imported = addIssuesToList(shell, 'later', [{ issueId: GALA, title: GALA_TITLE }]).state;
      assert.deepEqual(guardIdentityImport(before, imported), { state: before, conflict: true, comic: GALA_TITLE });
    }
  }
});

test('Gala merge holds missing identity evidence, duplicate positions and conflicting list associations', () => {
  const [emma, hope] = galaSlots;
  const changes = [
    (state) => { delete state.issues[emma[1]]; },
    (state) => { state.issues[emma[1]].title = 'A different comic'; },
    (state) => { state.lists[emma[0]].itemIds.push(hope[1]); },
    (state) => { state.lists[emma[0]].itemIds.push(GALA); },
    (state) => { state.lists[emma[0]].collectedIn[GALA] = 'A different association'; },
    (state) => { state.lists[emma[0]].itemIds = [101, 102]; },
  ];
  for (const change of changes) {
    const before = oldGalaLibrary(galaSlots);
    change(before);
    assert.equal(reconcileIdentities(before), before);
  }
});

test('many-to-one authorization requires the whole group and one coherent destination identity', () => {
  const entries = identityCorrections.filter(({ to }) => to === GALA);
  for (const change of [
    (rows) => { delete rows[0].allowManyToOne; },
    (rows) => { rows[0].allowManyToOne = 'true'; },
    (rows) => { delete rows[0].sameEditionGroup; },
    (rows) => { rows[0].title = 'Another comic'; },
    (rows) => { rows[0].appViewer = '999'; },
  ]) {
    const rows = structuredClone(entries);
    change(rows);
    assert.equal(validateIdentityCorrections(rows).ok, false);
    const before = oldGalaLibrary(galaSlots);
    assert.equal(reconcileIdentities(before, { corrections: rows }), before);
  }
});

test('an authorized group also preflights a held tagged viewer before moving any saved value', () => {
  const entries = FCBD_CORRECTIONS.map((entry) => ({ ...entry, allowManyToOne: true }));
  const state = createEmptyState();
  const ids = [FCBD_FIRST, FCBD_SECOND, viewerKey(FCBD_VIEWER)];
  for (const [index, id] of ids.entries()) {
    const title = entries[index]?.legacyTitle ?? FCBD_TITLE;
    state.issues[id] = issue(id, title, index === 2 ? { appViewer: FCBD_VIEWER } : {});
    state.lists[index] = list('A copy', null, [id]);
    state.listOrder.push(String(index));
    state.notes[id] = index === 2 ? 'Conflicting viewer note' : 'Same source note';
  }
  const opts = { ...fcbdOptions, corrections: entries };
  assert.equal(reconcileIdentities(state, opts), state);
  state.notes[ids[2]] = state.notes[ids[0]];
  const after = reconcileIdentities(state, opts);
  for (const saved of Object.values(after.lists)) assert.deepEqual(saved.itemIds, [FCBD_TARGET]);
  assert.deepEqual(after.notes, { [FCBD_TARGET]: 'Same source note' });
});

test('Gala Store merge is one write, repeats without writing and leaves both sources on write failure', () => {
  const old = validateBackup(oldGalaLibrary(galaSlots)).state;
  const raw = JSON.stringify({ ...exportBackup(old), writeToken: 'gala-old' });
  const storage = memoryStorage({ [KEY]: raw });
  const write = storage.setItem;
  let writes = 0;
  let fail = true;
  storage.setItem = (key, value) => {
    if (key === KEY) {
      writes += 1;
      if (fail) throw new Error('disposable quota');
    }
    write(key, value);
  };
  const store = new Store({ storage });
  store.load();
  const before = store.state;
  assert.equal(store.reconcileIdentities().ok, false);
  assert.equal(store.state, before);
  assert.equal(storage.getItem(KEY), raw);
  fail = false;
  writes = 0;
  assert.deepEqual(store.reconcileIdentities(), { ok: true, changed: true });
  assert.equal(writes, 1);
  assert.deepEqual(store.reconcileIdentities(), { ok: true, changed: false });
  assert.equal(writes, 1);
  const saved = JSON.parse(storage.getItem(KEY));
  for (const [catalogId, from] of galaSlots) {
    assert.deepEqual(saved.lists[catalogId].itemIds, [101, GALA, 102]);
    assert.equal(saved.notes[from], undefined);
    assert.deepEqual(saved.issues[from], old.issues[from]);
  }
});

test('a real old Gala reader backup restores twice and Undo restore and salvage use the same correction', () => {
  const checked = validateBackup(oldGalaLibrary(galaSlots));
  assert.equal(checked.ok, true);
  const backup = JSON.stringify(exportBackup(checked.state));
  const storage = memoryStorage({ [KEY]: JSON.stringify({ ...exportBackup(checked.state), writeToken: 'old-gala' }) });
  const store = new Store({ storage });
  store.load();
  for (let index = 0; index < 2; index += 1) {
    const result = store.restore(backup);
    assert.equal(result.ok, true, JSON.stringify(result));
    for (const [catalogId, from] of galaSlots) {
      assert.deepEqual(store.state.lists[catalogId].itemIds, [101, GALA, 102]);
      assert.equal(store.state.read[GALA], checked.state.read[from]);
      assert.equal(store.state.read[from], undefined);
    }
    if (index === 0) {
      assert.equal(store.undoRestore().ok, true);
      assert.equal(store.state.notes[GALA], checked.state.notes[galaSlots[0][1]]);
    }
  }
  const salvageStorage = memoryStorage({ [KEY]: backup });
  const salvage = new Store({ storage: salvageStorage });
  salvage.load();
  assert.equal(salvage.salvage(), true);
  const archiveKey = salvage.salvageKey;
  assert.equal(salvage.restore(salvage.salvageRawAt(archiveKey)).ok, true);
  assert.equal(salvageStorage.getItem(archiveKey), backup);
  assert.equal(salvage.state.notes[GALA], checked.state.notes[galaSlots[0][1]]);
});

function itemFLibrary(holdings) {
  const lists = Object.create(null);
  const issues = {};
  const read = {};
  for (const [catalogId, ids] of holdings) {
    lists[catalogId] = list(`Disposable ${catalogId}`, catalogId, ids);
    for (const id of ids) {
      issues[id] = issue(id, itemF.find(({ from }) => from === id)?.legacyTitle ?? 'Disposable comic');
      read[id] = 1700000000000 + Math.abs(id % 1000);
    }
  }
  return {
    schemaVersion: 4, app: 'recap-page', active: null,
    listOrder: Object.keys(lists), lists, issues, read, notes: {}, ratings: {}, overrides: {},
  };
}

test('item F moves each guide\'s own placeholder alone and holds both saved Power Pack #27 copies', () => {
  const registered = validateIdentityCorrections(identityCorrections);
  assert.equal(registered.ok, true, registered.errors.join('\n'));
  assert.equal(itemF.length, 11);
  for (const { catalogId, from, to } of itemF) {
    const saved = itemFLibrary([[catalogId, [-55, from]]]);
    const moved = reconcileIdentities(saved);
    assert.deepEqual(moved.lists[catalogId].itemIds, [-55, to], `${catalogId} ${from}`);
    assert.equal(moved.read[to], saved.read[from]);
    assert.equal(moved.read[from], undefined);
    // The same key saved under any other guide is not that guide's placeholder, so it stays put.
    const elsewhere = itemFLibrary([['disposable-other-guide', [from]]]);
    assert.equal(reconcileIdentities(elsewhere), elsewhere, `${catalogId} ${from} outside its guide`);
  }
  const group = itemF.filter(({ sameEditionGroup }) => sameEditionGroup === POWER_PACK_27);
  assert.deepEqual(group.map(({ to }) => to), [40978, 40978]);
  const [claremont, apocalypse] = group;
  const sibling = itemF.find(({ catalogId, sameEditionGroup }) => catalogId === apocalypse.catalogId && !sameEditionGroup);
  const both = itemFLibrary([[claremont.catalogId, [claremont.from]], [apocalypse.catalogId, [apocalypse.from, sibling.from]]]);
  const held = reconcileIdentities(both);
  assert.deepEqual(held.lists[claremont.catalogId].itemIds, [claremont.from]);
  assert.deepEqual(held.lists[apocalypse.catalogId].itemIds, [apocalypse.from, sibling.to]);
  assert.equal(held.read[claremont.from], both.read[claremont.from]);
  assert.equal(held.read[apocalypse.from], both.read[apocalypse.from]);
  assert.equal(held.issues[40978], undefined);
});

test('an untagged legacy integer in the viewer range never acquires a viewer', () => {
  const record = normalizeIssue({ issueId: -8000000000012618, title: 'Unrelated legacy comic' });
  assert.equal(record.appViewer, undefined);
  assert.equal(taggedViewer(record), null);
  const state = { ...oldLibrary({ withCustom: false }), issues: { [record.issueId]: record } };
  state.lists.wolverine = list('Hand made', null, [record.issueId]);
  assert.equal(reconcileIdentities(state, { catalogIdsFor: () => [12618], viewerFor: () => '12618' }), state);
});

test('a viewer-tagged comic is refused onto an untagged record with the same integer, and the reverse', () => {
  const key = viewerKey('12618');
  const base = oldLibrary({ withCustom: false });
  base.issues[key] = issue(key, 'Unrelated untagged comic');
  base.lists.custom = list('Hand made', null, [key]);
  base.listOrder.push('custom');
  const tagged = { issueId: key, appViewer: '12618', title: 'Runaways #1' };
  const refused = addIssuesToList(base, 'wolverine', [{ issueId: 1, title: 'Fine' }, tagged]);
  assert.equal(refused.state, base);
  assert.equal(refused.added, 0);
  assert.deepEqual(refused.collisions, [key]);
  assert.equal(base.issues[key].title, 'Unrelated untagged comic');

  const taggedBase = { ...base, issues: { ...base.issues, [key]: normalizeIssue(tagged) } };
  const reverse = addIssuesToList(taggedBase, 'wolverine', [{ issueId: key, title: 'Untagged copy' }]);
  assert.equal(reverse.state, taggedBase);
  assert.deepEqual(reverse.collisions, [key]);

  const same = addIssuesToList(taggedBase, 'wolverine', [tagged]);
  assert.equal(same.collisions, undefined);
  assert.equal(same.added, 1);
});

test('an old Wolverine library moves to the provider number with order, progress and choices kept', () => {
  const before = oldLibrary();
  const after = reconcileIdentities(before, options);
  assert.notEqual(after, before);
  assert.deepEqual(after.lists.wolverine.itemIds, [101, PROVIDER, 102]);
  assert.deepEqual(after.lists.wolverine.collectedIn, { [PROVIDER]: 'Disposable book label' });
  assert.deepEqual(after.lists.wolverine.deferredIssueIds, [PROVIDER]);
  assert.equal(after.read[PROVIDER], 1700000000123);
  assert.equal(after.notes[PROVIDER], 'Disposable note from the old Wolverine guide');
  assert.equal(after.ratings[PROVIDER], 4.5);
  assert.equal(after.overrides[PROVIDER], 'unavailable');
  for (const key of ['read', 'notes', 'ratings', 'overrides']) assert.equal(Object.hasOwn(after[key], OLD), false);
  assert.deepEqual(after.issues[OLD], before.issues[OLD], 'the old record is kept as saved');
  assert.deepEqual(after.lists.custom, before.lists.custom);
  assert.equal(reconcileIdentities(after, options), after, 'a second pass changes nothing');
  assert.equal(before.lists.wolverine.itemIds[1], OLD, 'the input is not mutated');
});

test('equal values on both records join; differing values preserve both untouched', () => {
  const equal = oldLibrary();
  equal.issues[PROVIDER] = issue(PROVIDER, CANONICAL_TITLE);
  equal.notes[PROVIDER] = equal.notes[OLD];
  const joined = reconcileIdentities(equal, options);
  assert.equal(joined.lists.wolverine.itemIds[1], PROVIDER);
  assert.equal(joined.notes[PROVIDER], equal.notes[OLD]);

  const differing = oldLibrary();
  differing.issues[PROVIDER] = issue(PROVIDER, CANONICAL_TITLE);
  differing.notes[PROVIDER] = 'Different disposable note, must not be replaced';
  differing.ratings[PROVIDER] = 1;
  assert.equal(reconcileIdentities(differing, options), differing);
});

test('a holder outside the correcting guide, or no holder at all, blocks the move', () => {
  const shared = oldLibrary();
  shared.lists.custom = list('Unrelated saved comics', null, [-55, OLD]);
  assert.equal(reconcileIdentities(shared, options), shared);

  // A deleted list keeps its comics' progress, so an orphan is not proof of a match.
  const orphan = oldLibrary();
  orphan.lists = Object.assign(Object.create(null), { custom: orphan.lists.custom });
  orphan.listOrder = ['custom'];
  assert.equal(reconcileIdentities(orphan, options), orphan);

  const orphanTagged = oldLibrary();
  const key = viewerKey(VIEWER);
  orphanTagged.issues[key] = normalizeIssue({ issueId: key, appViewer: VIEWER, title: 'Cable & Deadpool #44' });
  orphanTagged.notes[key] = 'Orphaned viewer note';
  assert.equal(reconcileIdentities(orphanTagged, { corrections: [], viewerFor, catalogIdsFor }), orphanTagged);
});

test('a held viewer-only comic joins its one catalog number when the table later pairs them', () => {
  const key = viewerKey(VIEWER);
  const state = oldLibrary({ withCustom: false });
  state.issues[key] = normalizeIssue({ issueId: key, appViewer: VIEWER, title: 'Cable & Deadpool #44' });
  state.lists.viewer = list('Reader copy', null, [key]);
  state.listOrder.push('viewer');
  state.read[key] = 5;
  const after = reconcileIdentities(state, { corrections: [], viewerFor, catalogIdsFor });
  assert.deepEqual(after.lists.viewer.itemIds, [PROVIDER]);
  assert.equal(after.read[PROVIDER], 5);
  assert.equal(after.issues[PROVIDER].appViewer, undefined);
  assert.deepEqual(after.issues[key], state.issues[key]);
  const twice = reconcileIdentities(state, { corrections: [], viewerFor, catalogIdsFor: () => [PROVIDER, 999] });
  assert.equal(twice, state, 'a viewer the table pairs with two numbers joins nothing');
});

test('a fresh bridge guide and an old Wolverine library converge on one checkmark', () => {
  const before = oldLibrary();
  before.lists.bridge = list('Bridge guide', BRIDGE, []);
  before.listOrder.push('bridge');
  const imported = addIssuesToList(before, 'bridge', [{ issueId: 201, title: 'First' }, { issueId: PROVIDER, title: 'Cable & Deadpool #44' }]).state;
  const after = reconcileIdentities(imported, options);
  assert.equal(addsIdentityConflict(before, after, options), false);
  assert.deepEqual(after.lists.bridge.itemIds, [201, PROVIDER]);
  assert.deepEqual(after.lists.wolverine.itemIds, [101, PROVIDER, 102]);
  assert.equal(after.notes[PROVIDER], 'Disposable note from the old Wolverine guide');
  assert.equal(identityConflicts(after, options).size, 0);
});

test('an import that would leave two usable checkmarks for one comic is detected before writing', () => {
  const before = oldLibrary();
  before.issues[PROVIDER] = issue(PROVIDER, CANONICAL_TITLE);
  before.notes[PROVIDER] = 'Different disposable note, must not be replaced';
  assert.equal(identityConflicts(before, options).size, 0, 'an unheld record is not yet a second checkmark');
  before.lists.bridge = list('Bridge guide', BRIDGE, []);
  before.listOrder.push('bridge');
  const imported = reconcileIdentities(addIssuesToList(before, 'bridge', [{ issueId: PROVIDER, title: 'Cable & Deadpool #44' }]).state, options);
  assert.equal(addsIdentityConflict(before, imported, options), true);
  assert.deepEqual([...identityConflicts(imported, options)], [`${OLD}|${PROVIDER}`]);
});

test('a copied legacy source label blocks a duplicate corrected import before any shell is saved', () => {
  const original = oldLibrary({ withCustom: false });
  const { state: copied, listId: copyId } = duplicateList(original, 'wolverine');
  const before = deleteList(copied, 'wolverine');

  const shell = createList(before, { id: 'bridge', name: 'Bridge guide', catalogId: BRIDGE });
  const imported = addIssuesToList(shell, 'bridge', [
    { issueId: PROVIDER, title: CANONICAL_TITLE },
  ]).state;
  const after = reconcileIdentities(imported, options);

  assert.equal(before.lists[copyId].catalogId, null);
  assert.equal(before.lists[copyId].itemIds.includes(OLD), true);
  assert.equal(addsIdentityConflict(before, after, options), true);
  assert.deepEqual([...identityConflicts(after, options)], [`${OLD}|${PROVIDER}`]);
  const guarded = guardIdentityImport(before, imported, options);
  assert.equal(guarded.conflict, true);
  assert.equal(guarded.comic, before.issues[OLD].title, 'the refusal can name the conflicting comic (#1831)');
  assert.equal(guarded.state, before);
  assert.equal(guarded.state.lists.bridge, undefined, 'the refused import never leaves a list shell');
  assert.deepEqual(guarded.state, before, 'the saved in-memory state is unchanged');

  const unrelated = {
    ...before,
    issues: { ...before.issues, [OLD]: issue(OLD, 'Different comic at the same old key') },
  };
  const unrelatedShell = createList(unrelated, { id: 'bridge', name: 'Bridge guide', catalogId: BRIDGE });
  const unrelatedImport = addIssuesToList(unrelatedShell, 'bridge', [
    { issueId: PROVIDER, title: CANONICAL_TITLE },
  ]).state;
  assert.equal(addsIdentityConflict(unrelated, reconcileIdentities(unrelatedImport, options), options), false);

  const canonicalOnly = {
    ...before,
    issues: { ...before.issues, [OLD]: issue(OLD, CANONICAL_TITLE) },
  };
  const canonicalShell = createList(canonicalOnly, { id: 'bridge', name: 'Bridge guide', catalogId: BRIDGE });
  const canonicalImport = addIssuesToList(canonicalShell, 'bridge', [
    { issueId: PROVIDER, title: CANONICAL_TITLE },
  ]).state;
  assert.equal(guardIdentityImport(canonicalOnly, canonicalImport, options).conflict, false);
});

test('a verified old Runaways placeholder moves to the tagged viewer identity and launches directly', () => {
  const before = oldRunawaysLibrary();
  const after = reconcileIdentities(before, runawaysOptions);
  const key = RUNAWAYS_KEY;
  assert.notEqual(after, before);
  assert.deepEqual(after.lists.winter.itemIds, [key]);
  assert.deepEqual(after.lists.winter.collectedIn, { [key]: 'Disposable collected edition' });
  assert.deepEqual(after.lists.winter.deferredIssueIds, [key]);
  assert.equal(after.read[key], 1700000000123);
  assert.equal(after.notes[key], 'Disposable Runaways note');
  assert.equal(after.ratings[key], 4.5);
  assert.equal(after.overrides[key], 'unavailable');
  for (const field of ['read', 'notes', 'ratings', 'overrides']) assert.equal(Object.hasOwn(after[field], RUNAWAYS_FROM), false);
  assert.deepEqual(after.issues[RUNAWAYS_FROM], before.issues[RUNAWAYS_FROM]);
  assert.equal(after.issues[key].appViewer, RUNAWAYS_VIEWER);
  assert.equal(taggedViewer(after.issues[key]), RUNAWAYS_VIEWER);
  assert.equal(appViewerFor(after.issues[key]), RUNAWAYS_VIEWER);
  assert.equal(after.lists.catalog.itemIds[0], 12618);
  assert.equal(after.issues[12618].title, 'Black Panther (1998) #49');
  assert.equal(reconcileIdentities(after, runawaysOptions), after);

  const launch = new URL(launchUrl(after.issues[key], 'http://127.0.0.1:8787'));
  assert.equal(launch.searchParams.get('a'), RUNAWAYS_VIEWER);
  for (const legacy of ['d', 'i', 'm', 'u', 'p']) assert.equal(launch.searchParams.has(legacy), false);
});

test('an untagged record at the viewer-only destination blocks a legacy move and import', () => {
  const unrelated = issue(RUNAWAYS_KEY, 'Unrelated negative comic', { source: 'manual' });
  const orphan = oldRunawaysLibrary({ destinationRecord: unrelated, withSourceProgress: false });
  assert.equal(reconcileIdentities(orphan, runawaysOptions), orphan, 'an orphan record is not safe to repurpose');

  const before = oldRunawaysLibrary({ destinationRecord: unrelated, destinationHolder: true, withSourceProgress: false });
  before.read[RUNAWAYS_KEY] = 1700000000999;
  const refused = reconcileIdentities(before, runawaysOptions);
  assert.equal(refused, before);
  assert.equal(refused.lists.winter.itemIds[0], RUNAWAYS_FROM);
  assert.equal(refused.lists.custom.itemIds[0], RUNAWAYS_KEY);
  assert.deepEqual(refused.issues[RUNAWAYS_KEY], unrelated);
  assert.equal(refused.read[RUNAWAYS_KEY], 1700000000999);
  assert.equal(refused.read[RUNAWAYS_FROM], undefined);

  const shell = createList(before, { id: 'runaways-copy', name: 'Runaways copy', catalogId: null });
  const attempted = addIssuesToList(shell, 'runaways-copy', [{
    issueId: RUNAWAYS_KEY, appViewer: RUNAWAYS_VIEWER, title: RUNAWAYS_TITLE,
  }]);
  assert.deepEqual(attempted.collisions, [RUNAWAYS_KEY]);
  assert.equal(attempted.state, shell);
  assert.deepEqual(before.lists.winter.itemIds, [RUNAWAYS_FROM]);
  assert.deepEqual(before.issues[RUNAWAYS_KEY], unrelated);
});

test('a corrected Runaways import shares the verified tagged identity with old progress', () => {
  const before = oldRunawaysLibrary();
  const shell = createList(before, { id: 'runaways-copy', name: 'Runaways copy', catalogId: null });
  const imported = addIssuesToList(shell, 'runaways-copy', [{
    issueId: RUNAWAYS_KEY, appViewer: RUNAWAYS_VIEWER, title: RUNAWAYS_TITLE,
  }]);
  assert.equal(imported.collisions, undefined);
  const guarded = guardIdentityImport(before, imported.state, runawaysOptions);
  assert.equal(guarded.conflict, false);
  assert.deepEqual(guarded.state.lists.winter.itemIds, [RUNAWAYS_KEY]);
  assert.deepEqual(guarded.state.lists['runaways-copy'].itemIds, [RUNAWAYS_KEY]);
  assert.equal(guarded.state.notes[RUNAWAYS_KEY], 'Disposable Runaways note');
  assert.equal(guarded.state.issues[RUNAWAYS_KEY].appViewer, RUNAWAYS_VIEWER);
  assert.equal(identityConflicts(guarded.state, runawaysOptions).size, 0);
});

test('old reader and complete backups reconcile Runaways through their restore paths', async () => {
  const legacy = validateBackup(oldRunawaysLibrary());
  assert.equal(legacy.ok, true, legacy.errors.join('\n'));
  const reader = exportBackup(legacy.state);
  const readerStorage = memoryStorage({});
  const readerStore = new Store({ storage: readerStorage });
  readerStore.load();
  const restoredReader = readerStore.restore(JSON.stringify(reader));
  assert.equal(restoredReader.ok, true, JSON.stringify(restoredReader));
  assert.deepEqual(readerStore.state.lists.winter.itemIds, [RUNAWAYS_KEY]);
  assert.equal(readerStore.state.notes[RUNAWAYS_KEY], 'Disposable Runaways note');
  assert.equal(readerStore.state.issues[RUNAWAYS_KEY].appViewer, RUNAWAYS_VIEWER);

  const completeReader = { ...reader };
  delete completeReader.exportedAt;
  const components = {
    draft: null,
    history: { format: 'recap-page-list-history', records: [], version: 1 },
    reader: completeReader,
    settings: { covers: true, filter: 'all', hideDescriptions: false, readingShortcut: true, sidebarCollapsed: null, theme: 'system' },
  };
  const { text } = await createCompleteBackup(components, { cryptoProvider: webcrypto });
  const parsed = await parseCompleteBackup(text, { cryptoProvider: webcrypto });
  const prepared = prepareCompleteRestore({
    backup: parsed, storage: memoryStorage({}), isExclusive: () => true,
  });
  const restoredReaderValue = prepared.owners.find((owner) => owner.owner === 'reader').value;
  const completeStorage = memoryStorage({ [KEY]: restoredReaderValue });
  const store = new Store({ storage: completeStorage });
  store.load();
  assert.deepEqual(store.state.lists.winter.itemIds, [RUNAWAYS_FROM], 'the verified backup is not rewritten before application startup');
  assert.deepEqual(store.reconcileIdentities(), { ok: true, changed: true });
  assert.deepEqual(store.state.lists.winter.itemIds, [RUNAWAYS_KEY]);
  assert.equal(store.state.notes[RUNAWAYS_KEY], 'Disposable Runaways note');
  assert.equal(store.state.issues[RUNAWAYS_KEY].appViewer, RUNAWAYS_VIEWER);
  assert.equal(JSON.parse(completeStorage.values.get(KEY)).issues[RUNAWAYS_KEY].appViewer, RUNAWAYS_VIEWER);
});

test('a shared destination requires one coherent reviewed same-edition group', () => {
  assert.equal(validateIdentityCorrections(FCBD_CORRECTIONS, { viewerFor: fcbdViewerFor }).ok, true);

  const ungrouped = FCBD_CORRECTIONS.map((entry) => {
    const copy = { ...entry };
    delete copy.sameEditionGroup;
    return copy;
  });
  assert.equal(validateIdentityCorrections(ungrouped, { viewerFor: fcbdViewerFor }).ok, false,
    'a generic many-to-one correction remains invalid');
  assert.equal(validateIdentityCorrections([FCBD_CORRECTIONS[0]], { viewerFor: fcbdViewerFor }).ok, false,
    'a group with only one old identity is not a group');

  const wrongTarget = FCBD_CORRECTIONS.map((entry) => ({ ...entry }));
  wrongTarget[1].to = FCBD_TARGET + 1;
  delete wrongTarget[1].appViewer;
  assert.equal(validateIdentityCorrections(wrongTarget, { viewerFor: fcbdViewerFor }).ok, false,
    'one same-edition group cannot point to different destinations');
});

test('one saved identity in a reviewed same-edition group can move to the shared comic', () => {
  const before = oldFcbdLibrary({ secondHeld: false, secondHasState: false });
  const shell = createList(before, { id: 'secret-wars-copy', name: 'Secret Wars copy', catalogId: null });
  const imported = addIssuesToList(shell, 'secret-wars-copy', [{ issueId: FCBD_TARGET, title: FCBD_TITLE }]);
  const guarded = guardIdentityImport(before, imported.state, fcbdOptions);

  assert.equal(guarded.conflict, false);
  assert.deepEqual(guarded.state.lists.winter.itemIds, [FCBD_TARGET]);
  assert.deepEqual(guarded.state.lists['secret-wars-copy'].itemIds, [FCBD_TARGET]);
  assert.equal(guarded.state.notes[FCBD_TARGET], 'Disposable saved note');
  assert.equal(guarded.state.read[FCBD_TARGET], 1700000000123);
  assert.equal(guarded.state.ratings[FCBD_TARGET], 4);
  assert.equal(guarded.state.overrides[FCBD_TARGET], 'unavailable');
});

test('two saved identities in a same-edition group stay separate, including an orphaned record', () => {
  for (const before of [
    oldFcbdLibrary({ equalValues: true }),
    oldFcbdLibrary({ secondHeld: false, secondHasState: true, equalValues: false }),
  ]) {
    const snapshot = JSON.stringify(before);
    const after = reconcileIdentities(before, fcbdOptions);
    assert.equal(after, before);
    assert.equal(JSON.stringify(after), snapshot);
  }
});

test('a same-edition conflict also keeps its tagged app identity separate', () => {
  const before = oldFcbdLibrary({ equalValues: true });
  const appId = viewerKey(FCBD_VIEWER);
  before.issues[appId] = issue(appId, FCBD_TITLE, { appViewer: FCBD_VIEWER });
  before.lists.app = list('Disposable app-saved comic', null, [appId]);
  before.listOrder.push('app');
  const snapshot = JSON.stringify(before);

  const after = reconcileIdentities(before, fcbdOptions);
  assert.equal(after, before);
  assert.equal(JSON.stringify(after), snapshot);
  assert.ok(identityConflicts(after, fcbdOptions).has(`${FCBD_FIRST}|${appId}`));
  assert.ok(identityConflicts(after, fcbdOptions).has(`${FCBD_SECOND}|${appId}`));
});

test('an import cannot add a third checkmark to two saved same-edition identities', () => {
  const before = oldFcbdLibrary({ equalValues: true });
  const snapshot = JSON.stringify(before);
  const shell = createList(before, { id: 'secret-wars-copy', name: 'Secret Wars copy', catalogId: null });
  const imported = addIssuesToList(shell, 'secret-wars-copy', [{ issueId: FCBD_TARGET, title: FCBD_TITLE }]);
  const guarded = guardIdentityImport(before, imported.state, fcbdOptions);

  assert.equal(guarded.conflict, true);
  assert.equal(guarded.state, before);
  assert.equal(JSON.stringify(before), snapshot);
  assert.equal(before.lists['secret-wars-copy'], undefined);
});

test('a correction table with any fault applies nothing', () => {
  assert.equal(validateIdentityCorrections(corrections, { viewerFor }).ok, true);
  // The Wolverine correction now bundles this exact pair, so prove the refusal with a lookup that
  // has no viewer for the provider rather than relying on the bundled table lacking it.
  assert.equal(validateIdentityCorrections(corrections).ok, true, 'the bundled table pairs this viewer');
  assert.equal(validateIdentityCorrections(corrections, { viewerFor: () => null }).ok, false,
    'a positive destination is refused when the supplied resolver does not pair its viewer');
  assert.equal(validateIdentityCorrections(corrections, { viewerFor: () => '9351' }).ok, false);
  const missingLegacyTitle = { ...corrections[0] };
  delete missingLegacyTitle.legacyTitle;
  assert.equal(validateIdentityCorrections([missingLegacyTitle], { viewerFor }).ok, false);
  const bad = [...corrections, { catalogId: WOLVERINE, from: 102, to: 101, title: 'No evidence' }];
  assert.equal(validateIdentityCorrections(bad, { viewerFor }).ok, false);
  const state = oldLibrary();
  assert.equal(reconcileIdentities(state, { ...options, corrections: bad }), state);
});

function memoryStorage(initial, { failWrites = false } = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      if (failWrites) throw new Error('disposable quota');
      values.set(key, value);
    },
    removeItem: (key) => values.delete(key),
  };
}

test('the vendored Secret Empire and Wolverine orders share X-Men Gold progress through import and backup', () => {
  const readOrder = (file) => JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8'));
  const event = readOrder('secret_empire_event.json');
  const current = readOrder('wolverine_reading_order.json');
  const published = JSON.parse(readPublishedWolverineSuccessor('src/data/wolverine_reading_order.json'));
  const oldKeys = [-1293566736, -1377454831];
  const keys = [viewerKey('28965'), viewerKey('28960')];
  const vector = ({ items }) => items.map(({ issueId }) => issueId);
  assert.deepEqual(vector(event).slice(26, 28), keys);
  assert.deepEqual(vector(current).slice(1166, 1168), keys);
  const add = (state, order) => addIssuesToList(
    createList(state, { id: order.id, name: order.name, catalogId: order.id }), order.id, order.items,
  ).state;
  for (const [first, second, progressKeys] of [
    [event, current, keys], [published, event, oldKeys],
  ]) {
    let before = add(createEmptyState(), first);
    for (const [index, key] of progressKeys.entries()) {
      before = markRead(before, key, true, 1700000000000 + index);
      before = setIssueNote(before, key, `Kept note ${index}`);
      before = setIssueRating(before, key, index + 3);
      before = setOverride(before, key, 'unavailable');
    }
    const guarded = guardIdentityImport(before, add(before, second));
    assert.equal(guarded.conflict, false, first.id);
    const store = new Store({ storage: memoryStorage({}) });
    store.load();
    assert.equal(store.restore(JSON.stringify(exportBackup(guarded.state))).ok, true, first.id);
    assert.deepEqual(store.state.lists[event.id].itemIds, vector(event));
    assert.deepEqual(store.state.lists[current.id].itemIds, vector(current));
    for (const [index, key] of keys.entries()) {
      assert.equal(store.state.read[key], 1700000000000 + index);
      assert.equal(store.state.notes[key], `Kept note ${index}`);
      assert.equal(store.state.ratings[key], index + 3);
      assert.equal(store.state.overrides[key], 'unavailable');
      for (const map of ['read', 'notes', 'ratings', 'overrides']) {
        assert.ok(!Object.hasOwn(store.state[map], oldKeys[index]), `${first.id} retained an old ${map} key`);
      }
    }
  }
  let conflict = add(add(createEmptyState(), published), event);
  conflict = setIssueNote(conflict, oldKeys[0], 'Wolverine note');
  conflict = setIssueNote(conflict, keys[0], 'Event note');
  const protectedState = reconcileIdentities(conflict);
  assert.deepEqual(protectedState.lists[current.id].itemIds.slice(1166, 1168), [oldKeys[0], keys[1]]);
  assert.equal(protectedState.notes[oldKeys[0]], 'Wolverine note');
  assert.equal(protectedState.notes[keys[0]], 'Event note');
});

test('the store moves a saved library once, and a repeated load moves nothing', () => {
  const storage = memoryStorage({ [KEY]: JSON.stringify(oldLibrary()) });
  const first = new Store({ storage });
  first.load();
  assert.deepEqual(first.reconcileIdentities(options), { ok: true, changed: true });
  const saved = JSON.parse(storage.values.get(KEY));
  assert.deepEqual(saved.lists.wolverine.itemIds, [101, PROVIDER, 102]);
  const second = new Store({ storage });
  second.load();
  assert.deepEqual(second.reconcileIdentities(options), { ok: true, changed: false });
});

test('a failed reconcile write keeps the saved data and reports the save failure', () => {
  const raw = JSON.stringify(oldLibrary());
  const storage = memoryStorage({ [KEY]: raw });
  const changes = [];
  const store = new Store({ storage, onChange: (state, error) => changes.push(error) });
  store.load();
  const before = store.state;
  storage.setItem = () => { throw new Error('disposable quota'); };
  assert.deepEqual(store.reconcileIdentities(options), { ok: false, changed: false });
  assert.equal(storage.values.get(KEY), raw);
  assert.equal(store.state, before);
  assert.equal(store.lastUpdateOk, false);
  assert.ok(store.lastError, 'the failure is not silent');
  assert.ok(changes.at(-1), 'the failure reaches the same onChange path an ordinary save uses');
});

test('a held conflict is not a failure and writes nothing', () => {
  const state = oldLibrary();
  state.issues[PROVIDER] = issue(PROVIDER, 'Cable & Deadpool (2004) #44');
  state.notes[PROVIDER] = 'Different disposable note, must not be replaced';
  state.lists.custom.itemIds.push(PROVIDER);
  const raw = JSON.stringify(state);
  const storage = memoryStorage({ [KEY]: raw });
  const store = new Store({ storage });
  store.load();
  assert.deepEqual(store.reconcileIdentities(options), { ok: true, changed: false });
  assert.equal(storage.values.get(KEY), raw);
  assert.equal(store.lastError, null);
});

test('a complete backup made from an old library still verifies unchanged, and tampering is refused', async () => {
  // Read through the store without reconciling, which is the form a save made before this release
  // holds and the form a complete backup of it signs.
  const store = new Store({ storage: memoryStorage({ [KEY]: JSON.stringify(oldLibrary()) }) });
  store.load();
  const reader = exportBackup(store.state);
  delete reader.exportedAt;
  const components = {
    draft: null,
    history: { format: 'recap-page-list-history', records: [], version: 1 },
    reader,
    settings: { covers: true, filter: 'all', hideDescriptions: false, readingShortcut: true, sidebarCollapsed: null, theme: 'system' },
  };
  const { text } = await createCompleteBackup(components, { cryptoProvider: webcrypto });
  const parsed = await parseCompleteBackup(text, { cryptoProvider: webcrypto });
  assert.deepEqual(parsed.components.reader.lists.wolverine.itemIds, [101, OLD, 102]);
  assert.equal(parsed.components.reader.notes[OLD], 'Disposable note from the old Wolverine guide');
  const tampered = text.replace('Disposable note from the old Wolverine guide', 'Changed note');
  await assert.rejects(parseCompleteBackup(tampered, { cryptoProvider: webcrypto }));
});

// Find-only hold decisions. 52466 is Secret Wars Journal (2015) #4, one of the 25 comics the
// approved Secret Wars correction lifted; 990001 is a disposable held comic no table names.
const SW = 'secret-wars-2015-event-tie-ins';
const LIFTED = 52466;
const LIFTED_URL = 'https://www.marvel.com/comics/issue/52466/';
const OTHER = 990001;
const liftEntry = (state) => ({
  catalogId: SW, issueId: LIFTED, url: LIFTED_URL, title: 'Secret Wars Journal (2015) #4', planDigest: 'a'.repeat(64), state,
});
const tableOf = (entries) => heldLiftTable(entries);

// A reader who saved the guide before the lift: both comics held, with progress on them and a saved
// title that differs from the table's, so a lift that rewrote the title would show.
function heldLibrary() {
  let state = createList(createEmptyState(), { id: 'sw', name: 'Secret Wars', catalogId: SW });
  state = createList(state, { id: 'mine', name: 'Mine' });
  const items = [
    { issueId: LIFTED, title: 'Saved title #4', series: 'Secret Wars Journal', findOnly: true },
    { issueId: OTHER, title: 'Disposable held #1', series: 'Disposable', findOnly: true },
  ];
  state = addIssuesToList(state, 'sw', items, { lifts: new Map() }).state;
  state = addIssuesToList(state, 'mine', [items[0]], { lifts: new Map() }).state;
  state = markRead(state, LIFTED, true, 1700000000000);
  state = setIssueNote(state, LIFTED, 'Disposable note');
  state = setIssueRating(state, LIFTED, 4);
  return state;
}

test('the bundled hold table is the approved Secret Wars lift, and no shipped guide disagrees with it', () => {
  const plan = JSON.parse(readFileSync(new URL('../scripts/data/cbh-source-ledgers/secret-wars-2015-event-tie-ins-published-correction-v1/correction-plan.json', import.meta.url), 'utf8'));
  assert.equal(plan.approved?.decision, 'approved');
  const table = heldLiftTable();
  assert.equal(table.size, heldLifts.length);
  assert.deepEqual([...table.values()].map(({ issueId, url, title, state }) => [issueId, url, title, state]),
    plan.operations.filter(({ kind }) => kind === 'lift-hold').sort((a, b) => a.issueId - b.issueId)
      .map(({ issueId, url, title }) => [issueId, url, title, 'lifted']));
  const catalog = JSON.parse(readFileSync(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
  let seen = 0;
  for (const { file } of catalog.lists) {
    const items = JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8')).items ?? [];
    for (const item of items) {
      const entry = table.get(item.issueId);
      if (!entry) continue;
      seen += 1;
      if (entry.state === 'lifted') assert.ok(item.findOnly !== true && item.url === entry.url, `${file} ${item.issueId}`);
      else assert.equal(item.findOnly, true, `${file} ${item.issueId}`);
    }
  }
  assert.equal(seen, 25);
});

test('a faulty hold table applies none of its entries', () => {
  const good = liftEntry('lifted');
  for (const bad of [
    null, {}, [good, good], [good, { ...good, issueId: OTHER }], [good, { ...good, issueId: -5, url: 'https://www.marvel.com/comics/issue/-5/' }],
    [good, { ...liftEntry('lifted'), issueId: OTHER, url: 'https://www.marvel.com/comics/issue/990001/', state: 'maybe' }],
    [{ ...good, planDigest: 'short' }], [{ ...good, title: ' ' }], [{ ...good, catalogId: '' }],
  ]) {
    assert.equal(tableOf(bad).size, 0, JSON.stringify(bad));
    const state = heldLibrary();
    assert.equal(reconcileIdentities(state, { lifts: tableOf(bad) }), state);
  }
});

test('reconcile lifts a held table comic in every list, keeps everything else, and repeats without change', () => {
  const before = heldLibrary();
  const after = reconcileIdentities(before, { lifts: tableOf([liftEntry('lifted')]) });
  const expected = { ...before.issues[LIFTED], url: LIFTED_URL };
  delete expected.findOnly;
  assert.deepEqual(after.issues[LIFTED], expected);
  assert.equal(after.issues[LIFTED].title, 'Saved title #4');
  assert.equal(after.issues[OTHER], before.issues[OTHER]);
  for (const section of ['lists', 'read', 'notes', 'ratings', 'overrides']) assert.deepEqual(after[section], before[section], section);
  assert.equal(reconcileIdentities(after, { lifts: tableOf([liftEntry('lifted')]) }), after);
  // The bundled table carries the same decision for this comic.
  assert.deepEqual(reconcileIdentities(before).issues[LIFTED], after.issues[LIFTED]);
});

test('a held comic outside the table stays held through reconcile and through a refresh carrying an address', () => {
  const before = heldLibrary();
  const after = reconcileIdentities(before);
  assert.equal(after.issues[OTHER].findOnly, true);
  assert.equal(after.issues[OTHER].url, null);
  const refresh = normalizeIssue({ issueId: OTHER, title: 'Disposable held #1', series: 'Disposable' });
  assert.equal(typeof refresh.url, 'string');
  const merged = addIssuesToList(after, 'mine', [refresh]).state.issues[OTHER];
  assert.equal(merged.findOnly, true);
  assert.equal(merged.url, null);
});

test('merges keep a lifted comic lifted, change only its address and hold, and never its title', () => {
  const lifts = tableOf([liftEntry('lifted')]);
  const held = normalizeIssue({ issueId: LIFTED, title: 'Old backup title #4', series: 'Secret Wars Journal', findOnly: true });
  const linked = normalizeIssue({ issueId: LIFTED, title: 'Saved title #4', series: 'Secret Wars Journal', url: LIFTED_URL });
  for (const [previous, incoming] of [[held, linked], [linked, held], [held, held]]) {
    const merged = mergeIssueMetadata(previous, incoming, lifts);
    assert.equal(merged.findOnly, undefined);
    assert.equal(merged.url, LIFTED_URL);
    assert.equal(merged.title, incoming.title);
  }
  const fresh = mergeIssueMetadata(undefined, held, lifts);
  assert.equal(fresh.url, LIFTED_URL);
  assert.equal(fresh.title, 'Old backup title #4');
  // An older backup or guide copy arriving over a lifted saved comic, kept as saved.
  const saved = reconcileIdentities(heldLibrary(), { lifts });
  const kept = addIssuesToList(saved, 'mine', [held], { preserveExisting: true, lifts }).state.issues[LIFTED];
  assert.equal(kept.findOnly, undefined);
  assert.equal(kept.url, LIFTED_URL);
  assert.equal(kept.title, 'Saved title #4');
});

test('a hold put back later reaches lifted copies, and nothing that arrives lifts it again', () => {
  const lifted = reconcileIdentities(heldLibrary(), { lifts: tableOf([liftEntry('lifted')]) });
  const held = tableOf([liftEntry('held')]);
  const again = reconcileIdentities(lifted, { lifts: held });
  assert.equal(again.issues[LIFTED].findOnly, true);
  assert.equal(again.issues[LIFTED].url, null);
  assert.equal(again.issues[LIFTED].title, 'Saved title #4');
  for (const section of ['lists', 'read', 'notes', 'ratings']) assert.deepEqual(again[section], lifted[section], section);
  assert.equal(reconcileIdentities(again, { lifts: held }), again);
  const old = normalizeIssue({ issueId: LIFTED, title: 'Saved title #4', series: 'Secret Wars Journal', url: LIFTED_URL });
  for (const preserveExisting of [true, false]) {
    const merged = addIssuesToList(again, 'mine', [old], { preserveExisting, lifts: held }).state.issues[LIFTED];
    assert.equal(merged.findOnly, true);
    assert.equal(merged.url, null);
  }
});

test('restoring a backup saved before the lift writes the lifted comic once and keeps the old bytes aside', () => {
  const backup = JSON.stringify(exportBackup(heldLibrary()));
  const prior = JSON.stringify({ ...exportBackup(createEmptyState()), writeToken: 'empty' });
  const storage = memoryStorage({ [KEY]: prior });
  const store = new Store({ storage });
  store.load();
  assert.equal(store.restore(backup).ok, true);
  const saved = JSON.parse(storage.getItem(KEY));
  assert.equal(saved.issues[LIFTED].url, LIFTED_URL);
  assert.equal(saved.issues[LIFTED].findOnly, undefined);
  assert.equal(saved.issues[OTHER].findOnly, true);
  assert.equal(saved.read[LIFTED], 1700000000000);
  assert.equal(storage.getItem(PRERESTORE_KEY), prior);
  // A start over saved data that is still held lifts it in one write, and a refused write changes nothing.
  const raw = JSON.stringify({ ...exportBackup(heldLibrary()), writeToken: 'held' });
  const failing = memoryStorage({ [KEY]: raw }, { failWrites: true });
  const refused = new Store({ storage: failing });
  refused.load();
  assert.equal(refused.reconcileIdentities().ok, false);
  assert.equal(failing.getItem(KEY), raw);
  const working = memoryStorage({ [KEY]: raw });
  const started = new Store({ storage: working });
  started.load();
  assert.deepEqual(started.reconcileIdentities(), { ok: true, changed: true });
  assert.equal(JSON.parse(working.getItem(KEY)).issues[LIFTED].url, LIFTED_URL);
  assert.deepEqual(started.reconcileIdentities(), { ok: true, changed: false });
});
