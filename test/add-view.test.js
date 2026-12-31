import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ADD_VIEWS, LEGACY_VIEW_ALIASES, VIEWS, formatRoute, parseRoute,
} from '../src/js/lib/route.js';
import {
  addIssuesToList, createEmptyState, createList, normalizeIssue,
} from '../src/js/lib/model.js';
import {
  ComicSearchRunner, cblRowText, cblSourceSentence, cblSummary, createAddView, draftSourceRemovalQuestion,
  looksLikeCbl, mergeSearchSelection, persistSearchSelection,
} from '../src/js/views/add.js';
import { KEY, Store, ImportDraftStore, IMPORT_DRAFT_KEY } from '../src/js/storage.js';
import { wireFieldValidation } from '../src/js/views/shared/field-validation.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test('draft removal copy uses the app scope on iOS and preserves browser wording elsewhere', () => {
  assert.match(draftSourceRemovalQuestion(true), /snapshots from this app/);
  assert.match(draftSourceRemovalQuestion(false), /snapshots from this browser/);
});

// #1433: the owner approved each of these strings word for word.
test('CBL import text follows the approved wording', () => {
  const when = new Date(2026, 10, 19);
  assert.equal(
    cblSourceSentence({ name: 'Civil War', filename: 'Civil War.cbl' }, when),
    'Imported \u201cCivil War\u201d from \u201cCivil War.cbl\u201d on November 19, 2026.',
  );
  assert.equal(
    cblSourceSentence({ name: 'Civil War', filename: null }, when),
    'Imported \u201cCivil War\u201d from a pasted reading list on November 19, 2026.',
  );
  assert.equal(cblSummary(3, 2), '3 comics added. Draft saved. 2 entries need a match. Your reading progress is unchanged.');
  assert.equal(cblSummary(0, 1), 'No comics added. Draft saved. 1 entry needs a match. Your reading progress is unchanged.');
  assert.deepEqual(cblRowText({ index: 4, title: 'X-Men #1' }, {}), { title: 'Position 5: X-Men #1.', meta: 'Not checked' });
  assert.equal(cblRowText({ index: 0, title: 'A' }, { nonMarvel: true }).meta, 'This comic could not be matched.');
  assert.equal(cblRowText({ index: 0, title: 'A' }, { lossy: true }).meta, 'This comic could not be matched.');
});

test('pasted text routes to the CBL reader only when it starts with markup', () => {
  assert.equal(looksLikeCbl('\uFEFF  \n<?xml version="1.0"?><ReadingList/>'), true);
  assert.equal(looksLikeCbl('<ReadingList>'), true);
  assert.equal(looksLikeCbl('- [ ] [One](https://www.marvel.com/comics/issue/1/)'), false);
  assert.equal(looksLikeCbl(null), false);
});

test('CBL review counts each saved identity once and keeps gaps and unconfirmed saves in source order', async () => {
  const { cblReviewPositions } = await import('../src/js/lib/cblImport.js');
  const selected = (index, issueId, applied) => ({ index, title: 'Same title', choice: { issueId }, applied });
  const draft = { destination: { created: 3 }, occurrences: [
    selected(0, 7, true), { index: 1 }, selected(2, 8, true), selected(3, 7, true),
    selected(4, 9, false), selected(5, 10, true),
  ] };
  const saved = { created: 3, itemIds: [7, 8, 9] };
  const expected = { saved: 2, repeated: 1, attention: 3, firstPositions: [1, null, 3, 1, null, null] };
  assert.deepEqual(cblReviewPositions(draft, saved), expected);
  assert.equal(cblReviewPositions(draft, { ...saved, created: 4 }).attention, 6);
  assert.equal(cblReviewPositions(draft, null).saved, 0);
});

test('a late catalog load keeps a running CBL search cancellable and its Search disabled', async (t) => {
  class Node {
    constructor(attrs = {}) { Object.assign(this, attrs); this.children = []; this.parent = null; }
    append(...nodes) { for (const n of nodes) { if (typeof n === 'object') { n.remove(); n.parent = this; } this.children.push(n); } }
    replaceChildren(...nodes) { for (const n of this.children) if (typeof n === 'object') n.parent = null; this.children = []; this.append(...nodes); }
    remove() { if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; }
    after(n) { n.remove(); n.parent = this.parent; this.parent.children.splice(this.parent.children.indexOf(this) + 1, 0, n); }
    focus() {}
    addEventListener() {}
    get isConnected() { return !!this.parent; }
  }
  const el = (_tag, attrs = {}, children = []) => { const n = new Node(attrs); n.append(...[].concat(children)); return n; };
  const values = new Map();
  const reader = new Store({ storage: { getItem: (k) => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) } });
  reader.load();
  const drafts = new ImportDraftStore({ reader, locks: { request: async (_key, fn) => fn() } });
  await drafts.startCbl({
    source: { filename: 'Fixture.cbl', name: 'Fixture', date: '2026-12-01', description: 'Synthetic source.' },
    rows: [{ series: 'Fixture', number: '1', start: '2021', year: null, lossy: false, nonMarvel: false }],
  });
  let finishCatalog;
  let lookupStarted;
  const started = new Promise((resolve) => { lookupStarted = resolve; });
  const realFetch = globalThis.fetch;
  globalThis.fetch = () => new Promise((resolve) => { finishCatalog = resolve; });
  // Node 20 has no global navigator (Node 21 added it), so own the global when it is absent.
  const oldNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  if (!globalThis.navigator) Object.defineProperty(globalThis, 'navigator', { configurable: true, writable: true, value: {} });
  const nav = globalThis.navigator;
  const oldLocks = Object.getOwnPropertyDescriptor(nav, 'locks');
  Object.defineProperty(nav, 'locks', { configurable: true, value: { request: async (_key, _opts, fn) => fn({}) } });
  t.after(() => {
    globalThis.fetch = realFetch;
    if (oldLocks) Object.defineProperty(nav, 'locks', oldLocks); else delete nav.locks;
    if (oldNavigator) Object.defineProperty(globalThis, 'navigator', oldNavigator); else delete globalThis.navigator;
  });
  const field = { value: '', readOnly: false };
  const box = new Node();
  const view = createAddView({
    $: (selector) => (selector === '#import-text' ? field : box), el, importDraft: drafts,
    askConfirm: async () => true, announce() {}, ymd: (value) => value, getState: () => reader.state,
    search: {
      catalogLists: async () => [{ file: 'fixture.json' }],
      cblService: {
        baseUrl: 'https://example.test/v1',
        searchCblIssues: (_q, { signal }) => new Promise((_resolve, reject) => {
          lookupStarted();
          signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        }),
      },
    },
  });
  const progressOf = () => box.children.find((n) => n['data-cbl-progress'] !== undefined);
  const searchOf = () => box.children.find((n) => n['data-cbl-search'] !== undefined);
  view.enter('add-import');
  const button = searchOf();
  const run = button.onclick({ currentTarget: button });
  await started;
  assert.ok(progressOf());
  finishCatalog(Response.json({ items: [{ issueId: 7, title: 'Fixture #1', seriesName: 'Fixture (2021)', number: '1' }] }));
  await new Promise((resolve) => setImmediate(resolve));
  const progress = progressOf();
  assert.ok(progress, 'the rerendered report still holds the running search progress and Cancel');
  assert.equal(searchOf()?.disabled, true);
  progress.children[1].onclick();
  await run;
  assert.equal(progressOf(), undefined);
  assert.notEqual(searchOf()?.disabled, true);
});
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const html = read('src/index.html');
const main = read('src/js/main.js');
const add = read('src/js/views/add.js');
const css = read('src/styles.css');
const catalogPresentation = read('src/js/views/shared/catalog-presentation.js');

test('the import page and CBL flow carry every approved string', () => {
  const page = html.replace(/\s+/g, ' ');
  for (const text of [
    'Import a Reading List', 'Choose a .cbl file', 'Or paste your list below.',
    'Read on this device. Complete backups include the file and unfinished import.',
    '<span id="import-cloud-note" hidden>Cloud backups include them too.</span>',
  ]) assert.ok(page.includes(text) || page.includes(text.replace('&#39;', "'")), `index.html lacks ${text}`);
  const code = add.replace(/\\'/g, "'");
  for (const text of [
    'This reading list couldn\'t be opened. Check that it\'s a .cbl file with no more than 10,000 comics and no larger than 2 MB. Your saved lists and unfinished import are unchanged.',
    'The file picker couldn\'t open. You can paste your reading list instead.',
    'Finish any open file operation first.',
    'The details from this search could be wrong. Check them before choosing a comic.',
    'The site sees your IP address and normal connection details, not your file, filename, comic numbers or progress.',
    'The search stopped at its limit. You can still review the matches it found.',
    "Search couldn't finish and found no matches. Try again later.",
    'Search incomplete. Review the matches below.',
    "Comic search couldn't finish. Try again later.",
    'No match found. It may be listed under another title.',
    'Adding to: new list',
    'Yes adds exact matches from Recap Page. If not or unsure, choose each match yourself.',
    'It stays until you discard it. Download it in Backup & settings.',
    'No matches found. Your import is unchanged.',
    'Search for more comics', 'Pick the right comic', 'This one', 'Cancel search',
    'Only Marvel comics in this list?', 'Yes, only Marvel comics', 'No, or I\'m not sure',
  ]) assert.ok(code.includes(text), `add.js lacks ${text}`);
});

test('pasted import publishes new destination, activation, members and checked markers in one reader write', async () => {
  const values = new Map();
  const writes = [];
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { writes.push(key); values.set(key, value); },
  };
  const reader = new Store({ storage });
  reader.load();
  const draft = new ImportDraftStore({ reader, locks: { request: async (_key, fn) => fn() } });
  const result = await draft.start('- [x] [One](https://www.marvel.com/comics/issue/1/)\n- [ ] Gap\n- [ ] [Three](https://www.marvel.com/comics/issue/3/)');
  assert.equal(result.ok, true);
  assert.equal(writes.filter((key) => key === KEY).length, 1);
  assert.ok(writes.indexOf(IMPORT_DRAFT_KEY) < writes.indexOf(KEY));
  assert.equal(reader.state.active, result.listId);
  assert.deepEqual(reader.state.lists[result.listId].itemIds, [1, 3]);
  assert.ok(reader.state.read[1]);
  assert.equal(reader.state.read[3], undefined);
});

test('both unresolved match paths delegate captured source position to the same durable publisher', () => {
  const resolving = add.slice(add.indexOf('  function unresolvedRow'), add.indexOf('  function showImportResult'));
  assert.equal((resolving.match(/importDraft\.resolve\(entry\.index,/g) ?? []).length, 2);
  assert.match(resolving, /importDraft\.isCurrent\(expected\)/);
  assert.doesNotMatch(resolving, /addIssuesToList|markRead/);
  assert.match(resolving, /Find match/);
  assert.match(resolving, /This one/);
  assert.match(add, /wireFieldValidation\(\{[\s\S]*field: \$\('#import-text'\)/);
  assert.match(add, /selected\.size && \$\('#import-text'\)\.value === displayedSource/);
});

test('field validation preserves hints, expands containing disclosures and resets invalid state', () => {
  const listeners = {};
  const attributes = { 'aria-describedby': 'existing-hint' };
  const outer = { tagName: 'DETAILS', open: false, parentElement: null };
  const inner = { tagName: 'DETAILS', open: false, parentElement: outer };
  const field = {
    parentElement: inner, focused: false,
    getAttribute: (name) => attributes[name] ?? null,
    setAttribute: (name, value) => { attributes[name] = value; },
    removeAttribute: (name) => { delete attributes[name]; },
    addEventListener: (name, handler) => { listeners[name] = handler; },
    focus() { this.focused = true; },
  };
  let message;
  const validation = wireFieldValidation({
    field, reportId: 'error', reportError: (text) => { message = text; }, invalidMessage: 'Complete the address.',
  });
  let prevented = false;
  listeners.invalid({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(message, 'Complete the address.');
  assert.equal(attributes['aria-describedby'], 'existing-hint error');
  assert.equal(attributes['aria-invalid'], 'true');
  assert.equal(field.focused && inner.open && outer.open, true);
  listeners.input();
  assert.equal(attributes['aria-invalid'], undefined);
  validation.fail('Custom error.');
  assert.equal(message, 'Custom error.');
});

function prose(text) {
  return text
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function page(view) {
  const start = html.indexOf(`<section id="view-${view}" class="view" hidden`);
  assert.notEqual(start, -1, `the source must still carry #view-${view}`);
  const next = html.indexOf('\n          <section id="view-', start + 1);
  assert.notEqual(next, -1, `#view-${view} must still be followed by another view`);
  return html.slice(start, next);
}

// The search card is written into the Search tab and moved under whichever of #/add and
// #/add-search is shown, so the older address is checked as the page a reader sees there.
const pages = new Map(ADD_VIEWS.map((view) => [
  view, view === 'add-search' ? `${page(view)}\n${page('add')}` : page(view),
]));
const allPages = [...pages.values()].join('\n');

function controlledPages() {
  const runs = [];
  return {
    runs,
    load(item, { signal, onPage }) {
      let finish;
      let fail;
      let loaded = 0;
      const pending = new Promise((resolve, reject) => {
        finish = resolve;
        fail = reject;
      });
      runs.push({
        item,
        signal,
        finish,
        fail,
        async page(items, total) {
          loaded += items.length;
          await onPage(items, { loaded, total });
        },
      });
      return pending;
    },
  };
}

const issue = (id, day = id) => ({
  issueId: id,
  title: `Issue ${id}`,
  number: String(id),
  onSale: `2026-01-${String(day).padStart(2, '0')}T00:00:00+0000`,
  source: 'api',
});

function listState(ids = []) {
  let state = createList(createEmptyState(), { name: 'Reading List' });
  const listId = state.listOrder[0];
  state = addIssuesToList(state, listId, ids.map((id) => issue(id))).state;
  return { state, listId };
}

test('saving a selection preserves existing order and sorts only the selected comics', () => {
  const { state: initial, listId } = listState([90, 91]);
  const result = mergeSearchSelection(initial, [
    issue(4), issue(2), issue(3), issue(1), issue(2),
  ], { listId });

  assert.deepEqual(result.state.lists[listId].itemIds, [90, 91, 1, 2, 3, 4]);
  assert.equal(result.state.listOrder.length, 1);
  assert.deepEqual(
    { added: result.added, skipped: result.skipped },
    { added: 4, skipped: 0 },
  );
});

test('a named new Reading List does not use or alter the active list', () => {
  const { state, listId } = listState([90]);
  const result = mergeSearchSelection(state, [issue(2), issue(1)], { name: '  Brubaker picks  ' });

  assert.equal(result.error, null);
  assert.notEqual(result.listId, listId);
  assert.equal(result.listName, 'Brubaker picks');
  assert.equal(result.state.active, result.listId);
  assert.deepEqual(result.state.lists[result.listId].itemIds, [1, 2]);
  assert.strictEqual(result.state.lists[listId], state.lists[listId]);
  assert.equal(result.state.issues[1].mu, null);
});

test('selected duplicates keep shared progress, notes, overrides and richer saved metadata', () => {
  const { state: initial, listId } = listState([90, 91, 2]);
  const state = {
    ...initial,
    issues: {
      ...initial.issues,
      2: { ...initial.issues[2], digitalId: 42, mu: '2026-02-01', hydrated: true },
    },
    read: { 2: 1234 },
    notes: { 2: 'Keep this note' },
    overrides: { 2: 'unavailable' },
    lists: Object.assign(Object.create(null), initial.lists, {
      [listId]: { ...initial.lists[listId], deferredIssueIds: [90], collectedIn: { 90: 'A book' } },
    }),
  };
  const result = mergeSearchSelection(state, [issue(2), issue(1)], { listId });

  assert.deepEqual(result.state.lists[listId].itemIds, [90, 91, 2, 1]);
  assert.deepEqual(result.state.lists[listId].deferredIssueIds, [90]);
  assert.deepEqual(result.state.lists[listId].collectedIn, { 90: 'A book' });
  for (const key of ['read', 'notes', 'overrides']) assert.strictEqual(result.state[key], state[key]);
  assert.equal(result.state.issues[2].digitalId, 42);
  assert.equal(result.state.issues[2].mu, '2026-02-01');
  assert.equal(result.state.issues[2].hydrated, true);
  assert.deepEqual({ added: result.added, skipped: result.skipped }, { added: 1, skipped: 1 });
});

test('unsaved duplicate selections retain richer metadata in either input order', () => {
  const rich = {
    ...issue(1),
    seriesName: 'Shared series',
    digitalId: 42,
    mu: '2026-02-01',
    pageCount: 32,
    creators: [{ name: 'A creator', role: 'writer' }],
    hydrated: true,
  };
  const sparse = { issueId: 1, title: rich.title, hydrated: false };
  for (const items of [[rich, sparse], [sparse, rich]]) {
    const result = mergeSearchSelection(createEmptyState(), items, { name: 'Shared picks' });
    assert.deepEqual(result.state.issues[1], normalizeIssue(rich));
    assert.deepEqual(result.state.lists[result.listId].itemIds, [1]);
    assert.deepEqual({ added: result.added, skipped: result.skipped }, { added: 1, skipped: 0 });
  }
});

test('invalid selections, names and deleted destinations never create a fallback list', () => {
  const { state } = listState([90]);
  for (const [items, destination, error] of [
    [[], { name: 'Empty' }, /Select at least/],
    [[{ issueId: 0 }], { name: 'Invalid' }, /valid issue ID/],
    [[issue(1)], { name: '  ' }, /Name the new/],
    [[issue(1)], { name: 'x'.repeat(201) }, /200 characters/],
    [[issue(1)], { listId: 'deleted', name: 'Do not create this' }, /List removed/],
    [[issue(1)], { listId: '__proto__' }, /List removed/],
  ]) {
    const result = mergeSearchSelection(state, items, destination);
    assert.strictEqual(result.state, state);
    assert.equal(result.added, 0);
    assert.match(result.error, error);
  }
});

test('a real destination named like an object prototype remains selectable', () => {
  const state = createList(createEmptyState(), { id: '__proto__', name: 'A restored list' });
  const result = mergeSearchSelection(state, [issue(1)], { listId: '__proto__' });
  assert.equal(result.error, null);
  assert.deepEqual(result.state.lists.__proto__.itemIds, [1]);
});

test('a refused selection rolls new-list creation and comics back in one write', async () => {
  const saved = new Map();
  let writes = 0;
  let education = 0;
  const storage = {
    getItem: (key) => saved.get(key) ?? null,
    setItem(key, value) {
      writes += 1;
      const state = JSON.parse(value);
      if (Object.values(state.lists).some((list) => list.itemIds.length > 0)) {
        const error = new Error('full');
        error.name = 'QuotaExceededError';
        throw error;
      }
      saved.set(key, value);
    },
    removeItem: (key) => saved.delete(key),
  };
  const store = new Store({ storage });
  store.load();

  const result = await persistSearchSelection(
    store,
    [issue(1)],
    { name: 'Brubaker picks' },
    () => { education += 1; },
  );

  assert.equal(writes, 1, 'list creation and selected membership were split across writes');
  assert.equal(store.state.listOrder.length, 0, 'a refused save left an empty list behind');
  assert.equal(saved.has(KEY), false, 'a refused save changed the saved reading data');
  assert.equal(result.ok, false);
  assert.equal(result.listId, null, 'a phantom new destination escaped after refusal');
  assert.equal(education, 0, 'a failed save consumed save education');
  assert.equal(result.added, 0);
  assert.match(result.error, /full|storage/i);
});

test('an unreadable save result does not claim the selection was refused', async () => {
  let written = false;
  const store = new Store({ storage: {
    getItem() {
      if (written) throw new Error('unreadable');
      return null;
    },
    setItem() { written = true; },
  } });
  store.load();
  const result = await persistSearchSelection(store, [issue(2)], { name: 'My comics' });
  assert.equal(result.ok, false);
  assert.equal(result.uncertain, true);
  assert.match(result.error, /couldn't check whether/);
});

test('a successful selection records education only after its one durable write', async () => {
  const saved = new Map();
  let writes = 0;
  const store = new Store({ storage: {
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => { writes += 1; saved.set(key, value); },
  } });
  store.load();
  const result = await persistSearchSelection(store, [issue(2), issue(1)], { name: 'My comics' }, (status) => {
    const onDisk = JSON.parse(saved.get(KEY));
    assert.deepEqual(onDisk.lists[status.listId].itemIds, [1, 2]);
    assert.equal(status.added, 2);
    return 'recorded';
  });
  assert.equal(writes, 1);
  assert.equal(result.ok, true);
  assert.equal(result.transition, 'recorded');
});

test('a stale tab refuses its selection and adopts the other tab without a phantom list', async () => {
  const saved = new Map();
  const storage = {
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
  };
  const stale = new Store({ storage });
  const current = new Store({ storage });
  stale.load();
  current.load();
  const other = await persistSearchSelection(current, [issue(1)], { name: 'Other tab' });
  let education = 0;
  const refused = await persistSearchSelection(stale, [issue(2)], { name: 'Not saved' }, () => { education += 1; });

  assert.equal(refused.ok, false);
  assert.equal(refused.added, 0);
  assert.equal(education, 0);
  assert.deepEqual(stale.state.listOrder, [other.listId]);
  assert.equal(stale.state.issues[2], undefined);
  assert.equal(JSON.parse(saved.get(KEY)).lists[other.listId].name, 'Other tab');
});

test('a comic preview completes with deduplicated chronological results, without a writer', async () => {
  const api = controlledPages();
  const statuses = [];
  const runner = new ComicSearchRunner({
    load: api.load,
    onStatus: (status) => statuses.push(status),
  });

  const pending = runner.start({ id: 1, name: 'Complete', issueCount: 999 });
  await api.runs[0].page([issue(2), issue(1), issue(2)], 3);
  api.runs[0].finish();
  const result = await pending;

  assert.equal(result.phase, 'complete');
  assert.deepEqual(result.items.map((item) => item.issueId), [1, 2]);
  assert.equal(result.received, 3);
  assert.equal(result.total, 3, 'an older name-index count overruled the API');
  assert.equal(runner.savePage, undefined);
  assert.deepEqual(statuses.map((status) => status.phase), ['running', 'running', 'complete']);
});

test('duplicate preview pages retain richer metadata before selection', async () => {
  const rich = { ...issue(1), mu: '2026-02-01', digitalId: 42, hydrated: true };
  const runner = new ComicSearchRunner({
    load: async (_item, { onPage }) => {
      await onPage([rich], { loaded: 1, total: 2 });
      await onPage([{ issueId: 1, title: rich.title, hydrated: false }], { loaded: 2, total: 2 });
    },
  });
  const result = await runner.start({ name: 'Repeated comic' });
  assert.equal(result.phase, 'complete');
  assert.deepEqual(result.items, [normalizeIssue(rich)]);
});

test('cancel retires immediately and stale preview work cannot mutate its replacement', async () => {
  const api = controlledPages();
  const statuses = [];
  const runner = new ComicSearchRunner({
    load: api.load,
    onStatus: (status) => statuses.push(status),
  });

  const first = runner.start({ id: 1, name: 'First', issueCount: 3 });
  await api.runs[0].page([issue(1)], 3);
  const cancelled = runner.cancel();

  assert.equal(cancelled.phase, 'cancelled');
  assert.deepEqual(cancelled.items.map((item) => item.issueId), [1]);
  assert.equal(runner.active, false, 'Cancel waited for the old transport to settle');

  const second = runner.start({ id: 2, name: 'Second', issueCount: 1 });
  assert.equal(runner.active, true, 'the replacement did not start immediately');
  const replacement = runner.current;

  await api.runs[0].page([issue(2)], 3);
  api.runs[0].finish();
  await first;
  assert.equal(runner.current, replacement, 'old teardown cleared replacement ownership');

  await api.runs[1].page([issue(9)], 1);
  api.runs[1].finish();
  const completed = await second;

  assert.deepEqual(completed.items.map((item) => item.issueId), [9]);
  assert.equal(completed.phase, 'complete');
  assert.equal(statuses.at(-1).item.name, 'Second', 'old status replaced the new run');
});

test('zero-page cancellation and partial failures remain distinct read-only previews', async () => {
  const zeroApi = controlledPages();
  const zeroStatuses = [];
  const zero = new ComicSearchRunner({
    load: zeroApi.load,
    onStatus: (status) => zeroStatuses.push(status),
  });
  const zeroPending = zero.start({ id: 1, name: 'Zero' });
  zero.cancel();
  zeroApi.runs[0].finish();
  const cancelled = await zeroPending;

  assert.equal(cancelled.phase, 'cancelled');
  assert.deepEqual(cancelled.items, []);
  assert.equal(zeroStatuses.at(-1).phase, 'cancelled');

  const failedApi = controlledPages();
  const failedStatuses = [];
  const failed = new ComicSearchRunner({
    load: failedApi.load,
    onStatus: (status) => failedStatuses.push(status),
  });
  const failedPending = failed.start({ id: 2, name: 'Failed' });
  await failedApi.runs[0].page([issue(2)], 3);
  failedApi.runs[0].fail(new TypeError('offline'));
  const failure = await failedPending;

  assert.equal(failure.phase, 'failed');
  assert.deepEqual(failure.items.map((item) => item.issueId), [2]);
  assert.equal(failedStatuses.at(-1).phase, 'failed');
});

test('a provider that stops short cannot label a partial preview complete', async () => {
  const runner = new ComicSearchRunner({
    load: async (_item, { onPage }) => {
      await onPage([issue(1)], { loaded: 1, total: 2 });
    },
  });

  const result = await runner.start({ id: 1, name: 'No room' });

  assert.equal(result.phase, 'failed');
  assert.equal(result.received, 1);
  assert.deepEqual(result.items.map((item) => item.issueId), [1]);
  assert.match(result.error.message, /before every comic loaded/);
});

test('plain issue searches use the same preview normalization and refuse invalid IDs', async () => {
  const runner = new ComicSearchRunner({ load: async () => [issue(2), issue(1)] });
  const result = await runner.start({ name: 'Issues' });
  assert.equal(result.phase, 'complete');
  assert.deepEqual(result.items.map((item) => item.issueId), [1, 2]);
  const invalid = new ComicSearchRunner({ load: async () => [{ issueId: 0 }] });
  const failed = await invalid.start({ name: 'Invalid' });
  assert.equal(failed.phase, 'failed');
  assert.match(failed.error.message, /valid issue ID/);
});

test('all search surfaces share selection controls rather than immediate Add actions', () => {
  assert.match(add, /const selected = new Map\(\)/);
  assert.match(add, /config\.runner = new ComicSearchRunner/);
  assert.match(add, /label: `Cancel \$\{config\.kind\} search`/);
  assert.match(add, /if \(focusedCancel\) \$\(config\.input\)\.focus/);
  assert.match(add, /if \(config\.epoch !== epoch\) return/);
  assert.match(add, /matched === 1 && items\.length === 1/);
  assert.match(add, /beforeunload/);
  assert.doesNotMatch(add, /savePage|onAdd|addToActive|LongAddRunner|Add all issues/);
});

test('search saving opens from the selection bar without moving checkbox focus', () => {
  assert.match(add, /const toggle = el\('button', \{\s*type: 'button', class: 'btn comic-save-toggle', hidden: true,\s*'aria-expanded': 'false', 'aria-controls': `\$\{prefix\}-save-panel`,\s*\}, 'Save selected comics'\)/);
  assert.match(add, /const panel = el\('div', \{ id: `\$\{prefix\}-save-panel`, class: 'stack comic-save', hidden: true \}/);
  assert.match(add, /builder\.toggle\.hidden = selected\.size === 0/);
  assert.match(add, /if \(!selected\.size\) setSaveOpen\(builder, false\)/);
  assert.match(add, /builder\.host\.hidden = selected\.size === 0 && builder\.report\.childElementCount === 0/);
  const checkbox = add.slice(add.indexOf("checkbox.addEventListener('change'"), add.indexOf('const metadata ='));
  assert.doesNotMatch(checkbox, /\.focus\(|setSaveOpen/);
});

test('the selection bar keeps the page order: results, then count, Clear, Save and the form', () => {
  assert.match(add, /el\('div', \{ class: 'field-row comic-selection-tools' \}, \[selectionCount, clear, toggle\]\),\s*panel,/);
  assert.match(add, /class: 'btn comic-clear has-tooltip'/);
  assert.match(add, /\$\(config\.barAfter \?\? config\.results\)\.after\(host\)/);
  assert.doesNotMatch(add, /\.before\(host\)/);
  // On Search the bar follows every scope's results rather than the comics pane alone (#1204).
  assert.match(add, /barAfter: '#search-panes'/);
  // A failed name reveals the form before focusing its field, as the Add view's other fields do.
  const save = add.slice(add.indexOf('async function saveSelected'), add.indexOf('  function createBuilder'));
  assert.match(save, /setSaveOpen\(builder, true\);\s*builder\.validation\.fail/);
});

test('the selection bar keeps its measurements while hidden, and only a shown bar uses them', () => {
  assert.match(add, /root\.style\.setProperty\('--comic-selection-height'/);
  assert.match(add, /root\.style\.setProperty\('--comic-selection-width', `\$\{width\}px`\)/);
  // Back from an issue's details focuses a title in the frame the bar returns, before any
  // measurement, so a value dropped on the way out left that title under the bar.
  assert.doesNotMatch(add, /removeProperty\('--comic-selection-(?:width|height)'\)/);
  const shown = ':root:has(.view:not([hidden]) .comic-builder:not([hidden]))';
  const uses = css.split(/\r?\n/).filter((line) => /var\(--comic-selection-height/.test(line));
  assert.ok(uses.length >= 3, 'the bar height has lost a consumer');
  for (const selector of [`${shown} {`, `${shown} main::after {`]) {
    assert.ok(css.includes(selector), `${selector} is no longer gated on a shown bar`);
  }
  assert.match(css, /:root:has\(\.view:not\(\[hidden\]\) \.comic-builder:not\(\[hidden\]\) :focus\) \{ scroll-padding-bottom: 0; \}/);
  assert.doesNotMatch(css, /^\s*html \{[^}]*--comic-selection-height/m, 'the page padding uses the bar height without a shown bar');
});

test('a current search retires shared save feedback without discarding the draft', () => {
  const begin = add.slice(add.indexOf('  function beginSearch'), add.indexOf('  function wireNameSearch'));
  assert.match(begin, /clearSelectionReports\(\)/);
  assert.doesNotMatch(begin, /selected\.clear|destinationId =|draftName =/);
  assert.match(add, /text: item\.issueCount == null \? 'An unknown number of comics' : comics\(item\.issueCount\)/);
  assert.match(add, /matches\.length === 1 \? 'matches' : 'match'/);
});

test('the Add hub groups five routes with five dedicated pages', () => {
  assert.deepEqual(ADD_VIEWS, ['add-search', 'add-series', 'add-creator', 'add-import', 'add-manual']);
  const hub = page('add');
  for (const view of ADD_VIEWS) {
    assert.ok(VIEWS.includes(view), `${view} is showable but not routable`);
    assert.match(pages.get(view), new RegExp(`<h1 id="${view}-h">`), `${view} has no page heading`);
  }
  // Search carries the search card itself (#1204): its Series and Creators tiles press a scope
  // and a chosen name opens that page, so only the two pages the box cannot reach are linked.
  for (const view of ['add-import', 'add-manual']) {
    assert.match(hub, new RegExp(`data-view="${view}"`), `${view} has no Search link`);
  }
  for (const scope of ['series', 'creators']) {
    assert.match(hub, new RegExp(`data-scope-tile="${scope}"`), `the ${scope} tile no longer presses its scope`);
  }
  assert.match(html, /class="ri" data-view="add"/, 'the rail has no Add hub entry');
  assert.match(html, /class="ri" data-view="add"[\s\S]*?<span class="lbl">Search<\/span>/);
  assert.match(html, /class="mobile-link" data-view="add"[\s\S]*?<span>Search<\/span>/, 'the phone bar names Search');
  assert.match(hub, /<h1 id="add-h">Search<\/h1>/);
});

test('search uses selection while manual and curated Add labels stay intact', () => {
  assert.match(catalogPresentation, /const CATALOG_ADD = 'Add to library'/);
  assert.match(allPages, />Add comic<\/button>/);
  assert.match(add, /\}, 'Browse comics'\)/);
  assert.match(add, /textContent = `Select all \$\{comics\(matches\.length\)\}`/);
});

test('the Add address opens the hub while old child addresses stay valid', () => {
  assert.equal(VIEWS.includes('add'), true);
  assert.equal(LEGACY_VIEW_ALIASES.add, undefined);
  assert.deepEqual(parseRoute('#/add'), { view: 'add', listId: null, filter: null, full: false });
  assert.equal(formatRoute({ view: 'add' }), '#/add');
  for (const view of ADD_VIEWS) {
    assert.deepEqual(parseRoute(`#/${view}`), { view, listId: null, filter: null, full: false });
  }
});

test('series and creator indexes warm when their pages open by any route', () => {
  assert.match(
    main,
    /view = next;\s*addView\.enter\(next\);/,
    'view entry no longer starts the relevant name index',
  );
  assert.match(
    add,
    /function enter\(name\)[\s\S]*name === 'add-series' \? 'series' : name === 'add-creator' \? 'creators'/,
    'the two name-search pages no longer map to their indexes',
  );
  assert.doesNotMatch(
    add,
    /addEventListener\('(pointerenter|focusin)', warm/,
    'index warming still depends on pointer or focus entry',
  );
});


test('the manual page keeps the 2025 boundary in one compact sentence', () => {
  const manual = prose(pages.get('add-manual'));
  assert.match(manual, /\b2025\b/i, 'the hand-entry card no longer names the 2025 boundary');
  assert.match(
    manual,
    /Search ends in 2025\. Add newer or missing comics here/i,
    'the hand-entry card no longer says search misses issues beyond the snapshot',
  );
  assert.doesNotMatch(manual, /availability/i);
});

test('the manual lookup names Marvel Fandom and keeps its privacy detail behind a disclosure', () => {
  const hintMatch = pages.get('add-manual').match(
    /<button[^>]*id="btn-manual-lookup"[^>]*>Look up on Marvel Fandom<\/button>\s*<details class="field-disclosure">\s*<summary>What lookup sends<\/summary>\s*<p class="rail-hint">([\s\S]*?)<\/p>\s*<\/details>\s*<div id="manual-candidates" class="results"><\/div>/,
  );
  assert.ok(hintMatch, 'the manual lookup privacy detail is no longer behind its disclosure');
  const hint = prose(hintMatch[1]);
  assert.match(
    hint,
    /only the title[^.]*sent to Marvel Fandom/i,
    'the lookup detail no longer says the typed title goes to Marvel Fandom',
  );
  assert.match(
    hint,
    /community site[^.]*Marvel does not run/i,
    'the lookup hint no longer says the wiki is a community site Marvel does not run',
  );
  assert.match(
    hint,
    /lists[^.]*progress[^.]*stay here/i,
    'the lookup hint no longer says lists and reading progress stay out of the request',
  );
});

test('only manual entry implies an active destination; paste offers a choice at submission', () => {
  for (const [view, source] of pages) {
    assert.doesNotMatch(source, /<div class="sub add-target">/, `${view} still repeats its destination in the header`);
    if (view === 'add-import') {
      assert.doesNotMatch(source, /\badd-target\b/);
      assert.match(source, /<fieldset id="import-target">[\s\S]*id="import-new-list" checked[\s\S]*id="import-existing-name"[\s\S]*<\/fieldset>\s*<button type="submit"/);
    } else if (view === 'add-manual') {
      assert.match(
        source,
        /<section class="card card-static addpri add-page"[^>]*>\s*<p class="add-destination add-target"><\/p>/,
        `${view} lost its existing destination`,
      );
    } else {
      assert.doesNotMatch(source, /\badd-target\b/, `${view} still implies an automatic destination`);
      assert.doesNotMatch(source, /comic-search-hint/);
      assert.match(source, /aria-describedby="(?:search|series|creator)-help"/);
      assert.match(source, /class="visually-hidden">Choose a list or create one/);
    }
  }
  assert.match(add, /Adding to: \$\{target\.name\}/, 'the compact destination no longer names the current list');
  assert.doesNotMatch(
    add,
    /already in your library\. \$\{destination\}/,
    'search summaries still repeat the destination below the card badge',
  );
});

test('the five Add pages reserve primary styling for paste and manual saves', () => {
  const worded = allPages.match(/class="btn"/g) ?? [];
  const searches = allPages.match(/class="btn btn-g btn-icon[^"]*"/g) ?? [];
  assert.equal(worded.length, 2);
  assert.equal(searches.length, 3, 'the three search submits are secondary icon-only controls');
});

test('every icon-only search button carries a name, tooltip and accessible description', () => {
  const buttons = allPages.match(/<button[^>]*class="btn btn-g btn-icon[^"]*"[^>]*>/g) ?? [];
  assert.equal(buttons.length, 3);
  for (const button of buttons) {
    assert.match(button, /class="[^"]*\bhas-tooltip\b/, `no tooltip hook on ${button}`);
    assert.match(button, /data-tooltip="[^"]+"/, `no tooltip on ${button}`);
    assert.doesNotMatch(button, /\btitle="/, `native title remains on ${button}`);
    assert.match(button, /aria-label="[^"]+"/, `no accessible name on ${button}`);
    assert.match(button, /aria-describedby="[^"]+"/, `no accessible description on ${button}`);
  }
});

test('each Add page starts at h1 and skips no heading level', () => {
  for (const [view, source] of pages) {
    const levels = [...source.matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
    assert.equal(levels[0], 1, `${view} does not start at h1`);
    for (let i = 1; i < levels.length; i += 1) {
      assert.ok(levels[i] <= levels[i - 1] + 1, `${view} skips from h${levels[i - 1]} to h${levels[i]}`);
    }
  }
});

test('the paste page shows both Markdown states and explains them in the example', () => {
  const source = prose(pages.get('add-import'));
  assert.match(source, /- \[ \]/, 'the example has no unread checklist line');
  assert.match(source, /- \[x\]/i, 'the example has no already-read checklist line');
  assert.match(source, /\[x\] = already read/i, 'the ticked state is not explained');
  assert.match(source, /links are optional/i, 'the example makes links look required');
});

test('the optional comic details address is behind a disclosure on the manual page', () => {
  const source = pages.get('add-manual');
  assert.match(
    source,
    /<details class="field-disclosure">[\s\S]*?<summary>Add a comic details link \(optional\)<\/summary>[\s\S]*?id="manual-url"/,
    'the address field is standing open or its disclosure lost its label',
  );
});

test('every repeated Add view row action keeps the paired grey secondary classes', () => {
  // `btn-g` changes colours only. The base `btn` carries the padding, radius, inline-flex layout and
  // 44 pixel target, so writing `btn-g` on its own silently drops the button shape while still
  // looking plausibly styled in a code review.
  const sites = [
    [
      'select-all comics button',
      /const selectAll = el\('button', \{\s*type: 'button', class: 'btn btn-g(?: [^']*)?'/,
    ],
    [
      'show-more comics button',
      /const more = el\('button', \{ type: 'button', class: 'btn btn-g'/,
    ],
    [
      'creator and series Browse comics button',
      /function wireNameSearch[\s\S]*?class: 'btn btn-g'[\s\S]*?\}, 'Browse comics'\)/,
    ],
    [
      'unresolvedRow This one button',
      /function unresolvedRow[\s\S]*?type: 'button', class: 'btn btn-g'[\s\S]*?\}, 'This one'\)/,
    ],
    [
      'doManualLookup Use this button',
      /async function doManualLookup[\s\S]*?el\('button', \{[\s\S]*?class: 'btn btn-g',[\s\S]*?onclick: \(\) => acceptManualMatch\(candidate\),[\s\S]*?\}, 'Use this'\)/,
    ],
  ];
  for (const [site, rx] of sites) assert.match(add, rx, `${site} no longer uses the paired grey button classes`);
});

test('a failed comic search says what it kept before the reason, speaks that much, and keeps the raw error under Show details', async (t) => {
  const oldDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, writable: true, value: { activeElement: null, body: {}, querySelectorAll: () => [] } });
  t.after(() => {
    if (oldDocument) Object.defineProperty(globalThis, 'document', oldDocument); else delete globalThis.document;
  });
  const texts = (node) => (typeof node === 'object' && node ? [node.text, ...node.children.flatMap(texts)] : []);
  const node = (attrs = {}, children = []) => ({
    value: '', dataset: {}, ...attrs, children: [].concat(children),
    append(...next) { this.children.push(...next); },
    replaceChildren(...next) { this.children = next; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    contains() { return false; },
    before() {}, after() {}, remove() {}, addEventListener() {}, setAttribute() {}, removeAttribute() {},
    classList: { add() {}, remove() {}, toggle() {} },
    focus() {},
  });
  const box = node();
  const field = node({ value: '' });
  let fail;
  const said = [];
  const view = createAddView({
    $: (selector) => (selector === '#search-q' ? field : box),
    el: (tag, attrs, children) => node({ tag, ...attrs }, children),
    announce: (text) => said.push(text), notify() {}, friendly: () => 'You are offline.', issueFocusAnchor: () => node(),
    seriesUniverseLines: () => [], noticeEl: () => node(), getState: () => ({ lists: {}, listOrder: [], issues: {} }),
    search: { issues: (_name, { onPage }) => fail(onPage) },
  });
  const run = async (query, pages, total = 5, error = new TypeError('Failed to fetch')) => {
    said.length = 0;
    fail = async (onPage) => {
      for (const page of pages) await onPage(page, { loaded: page.length, total });
      throw error;
    };
    view.lookupComics(query);
    await new Promise((resolve) => setImmediate(resolve));
    const details = box.children.find((child) => child.tag === 'details');
    return {
      text: texts(box).find((text) => /^(Couldn't load|Check your connection)/.test(text ?? '')),
      details: details && texts(details).filter(Boolean),
      said: said.filter((text) => /^(Couldn't load|Check your connection)/.test(text)),
      hint: texts(box).some((text) => /^No comics (to show|found)/.test(text)),
    };
  };
  const none = await run('Nothing', []);
  // D4 (fourth review): no connection and nothing loaded gives one next step, shown and spoken alike.
  assert.equal(none.text, 'Check your connection and search again. Your saved lists still work.');
  assert.deepEqual(none.said, ['Check your connection and search again. Your saved lists still work.']);
  assert.deepEqual(none.details, ['Show details', 'TypeError: Failed to fetch']);
  assert.equal(none.hint, false);
  const broken = await run('Broken', [], 5, new Error('Server error'));
  assert.equal(broken.text, "Couldn't load the comics. You are offline. Try searching again.");
  assert.deepEqual(broken.said, ["Couldn't load the comics. You are offline."]);
  assert.equal(broken.hint, false);
  const one = [{ issueId: 1, title: 'Some #1', seriesName: 'Some (2020)', number: '1' }];
  const some = await run('Some', [one]);
  assert.equal(some.text, "Couldn't load all the comics. Showing 1 of 5. You are offline. Choose a result below or search again for the rest.");
  assert.deepEqual(some.said, ["Couldn't load all the comics. Showing 1 of 5."]);
  const unknown = await run('Unknown', [one], null);
  assert.match(unknown.text, /^Couldn't load all the comics\. Showing 1 comic\. You are offline\./);
});

test('composition constructs one Add boundary and delegates its lifecycle', () => {
  assert.equal((main.match(/createAddView\(\{/g) ?? []).length, 1);
  for (const method of ['enter', 'renderDestination', 'wire']) {
    assert.equal(
      (main.match(new RegExp(`addView\\.${method}\\(`, 'g')) ?? []).length,
      1,
      `main must delegate Add ${method} exactly once`,
    );
  }
  assert.doesNotMatch(main, /function (renderResults|doImport|unresolvedRow|doManual)\(/);
  assert.doesNotMatch(
    add,
    /from ['"](?:\.\.\/(?:api|cache|hydrate|main|storage|synopsis)\.js|\.\.\/lib\/limiter\.js|\.\/(?!shared\/))/,
    'Add must receive controller services and sibling views through composition',
  );
  for (const owner of ['Store', 'MarvelApi', 'ResponseCache', 'RateLimiter', 'Hydrator']) {
    assert.match(main, new RegExp(`new ${owner}\\(`), `${owner} construction left main`);
    assert.doesNotMatch(add, new RegExp(`new ${owner}\\(`), `${owner} construction moved into Add`);
  }

  const warmed = [];
  const view = createAddView({
    search: {
      creatorIssues() {},
      seriesIssues() {},
    },
    warmNameIndex: (kind) => warmed.push(kind),
  });
  assert.deepEqual(
    Object.keys(view).sort(),
    ['cancelRoutedSeries', 'enter', 'lookupComics', 'openNamed', 'openSeriesById', 'renderDestination', 'wire'],
  );
  view.enter('add-series');
  view.enter('add-creator');
  view.enter('add-import');
  assert.deepEqual(warmed, ['series', 'creators']);
});
