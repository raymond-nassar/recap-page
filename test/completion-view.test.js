import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyState, createList, addIssuesToList, setDeferred, markRead, exportBackup } from '../src/js/lib/model.js';
import { Store, KEY } from '../src/js/storage.js';
import { ListHistoryStore, listHistoryIdentity } from '../src/js/lib/listHistory.js';
import { createCompletionView, LIST_FEEDBACK_URL, PRIVATE_FEEDBACK_URL } from '../src/js/views/completion.js';

const feedbackUrl = 'https://forms.cloud.microsoft/Pages/ResponsePage.aspx?id=DQSIkWdsW0yxEjajBLZtrQAAAAAAAAAAAAMAAEys2uVUMkJLVFlNTUhaUFk0NERQQzYxT0xSSDAwVy4u';

function node(props = {}, children = []) {
  const classes = new Set();
  return {
    children: [].concat(children), listeners: {}, attributes: {}, hidden: false, disabled: false,
    isConnected: true, value: '', open: false,
    classList: { toggle(name, force) { if (force) classes.add(name); else classes.delete(name); } },
    addEventListener(name, listener) { this.listeners[name] = listener; },
    setAttribute(name, value) { this.attributes[name] = value; },
    getAttribute(name) { return this.attributes[name] ?? null; },
    removeAttribute(name) { delete this.attributes[name]; },
    replaceChildren(...next) { this.children = next; },
    // As in the DOM, a node has one parent, and inserting it elsewhere takes it from the first.
    adopt(child) {
      if (child.parentElement) child.parentElement.children = child.parentElement.children.filter((entry) => entry !== child);
      child.parentElement = this;
    },
    prepend(child) { this.adopt(child); this.children.unshift(child); },
    append(child) { this.adopt(child); this.children.push(child); },
    insertBefore(child, before) {
      this.adopt(child);
      const index = this.children.indexOf(before);
      this.children.splice(index < 0 ? this.children.length : index, 0, child);
    },
    closest() { return this.hidden ? this : null; },
    focus() { this.focused = true; },
    showModal() { this.open = true; },
    close() { this.open = false; this.listeners.close?.(); },
    ...props,
  };
}

const element = (_tag, props, children) => node(props, children);

function fixture({ isIos = false, catalog: given = null } = {}) {
  let state = createList(createEmptyState(), { id: 'a', name: 'Private list name', catalogId: 'source' });
  state = addIssuesToList(state, 'a', [{ issueId: 1, title: 'One' }, { issueId: 2, title: 'Two' }, { issueId: 3, title: 'Three' }]).state;
  state = markRead(state, 1, true, 1000);
  state = setDeferred(state, 'a', 3, true);
  const records = new Map();
  const calls = { notify: [], announce: [], selected: [], opened: [], previewed: [], downloads: [], confirms: [], retry: 0, focus: 0, timeline: 0 };
  const nodes = Object.fromEntries([
    'readBody', 'listActions', 'wrapupActions', 'deferredActions', 'wrapup', 'wrapupHeading', 'status', 'complete', 'reopen',
    'collectionOpen', 'ratings', 'up', 'down', 'icons', 'downIcons', 'feedbackGuide',
    'feedbackDialog', 'feedbackClose', 'feedbackLink', 'privateFeedbackLink',
    'recommendations', 'recommendationHeading', 'suggestions', 'recommendationStatus', 'recommendationRetry',
    'recommendationBrowse', 'recommendationActions', 'moreBody', 'timelineBack', 'timelineBackLink',
    'similar', 'similarHeading', 'similarSuggestions', 'similarHint', 'collectionCount', 'collectionStatus', 'collectionSection',
    'collectionEmpty', 'collectionEmptyText', 'collectionData',
    'collectionResults', 'home', 'homeYours', 'library', 'libraryYours', 'dataSafety',
    'historyControls', 'historyStatus', 'historyExport', 'historyCopy', 'historyRetry', 'historyRestore',
    'backupHistory', 'historyTroubleshooting',
  ].map((name) => [name, node()]));
  nodes.collectionFilters = [node({ value: 'all' }), node({ value: 'enjoyed' })];
  nodes.home.append(nodes.homeYours);
  nodes.library.append(nodes.libraryYours);
  const h = { state, current: 'read', nodes, calls, fail: false, next: null, fileRefusal: null, confirmation: true };
  const history = {
    known: true, busy: false, canSave: true, seenRaw: null, writeUnavailable: null, lastError: null, completionRevision: 0,
    getRecord(_state, id) { return this.known ? records.get(id) ?? null : null; },
    isCompleted(_state, id) { return this.getRecord(_state, id)?.completedAt != null; },
    completedIds(_state, { enjoyed = false } = {}) {
      return _state.listOrder.filter((id) => this.isCompleted(_state, id) && (!enjoyed || this.getRecord(_state, id).rating === 'up'));
    },
    counts(_state) { return this.known ? { completed: this.completedIds(_state).length, enjoyed: this.completedIds(_state, { enjoyed: true }).length } : null; },
    async complete(id) {
      const identity = listHistoryIdentity(h.state.lists[id]);
      if (h.next) await h.next;
      if (h.fail) return { ok: false, error: 'Save refused' };
      records.set(id, { completedAt: 1000, rating: null });
      this.completionRevision += 1;
      return { ok: true, listId: id, identity };
    },
    async reopen(id) {
      records.set(id, { completedAt: null, rating: records.get(id)?.rating ?? null });
      this.completionRevision += 1;
      return { ok: true, listId: id, identity: listHistoryIdentity(h.state.lists[id]) };
    },
    async rate(id, rating) {
      if (h.fail) return { ok: false, error: 'Save refused' };
      records.set(id, { ...records.get(id), rating });
      return { ok: true, listId: id, identity: listHistoryIdentity(h.state.lists[id]) };
    },
    load() { calls.retry += 1; },
    exportBackup() { return 'normal history'; },
    exportStoredCopy() { return 'opaque copy'; },
    async restore(text) { calls.restored = text; return { ok: true }; },
  };
  h.history = history;
  h.records = records;
  h.resolves = async () => ({ suggestions: [], failures: [], cancelled: false });
  const catalog = given ?? { lists: [{ id: 'next', name: 'Next list' }] };
  const view = createCompletionView({
    el: element, elements: () => nodes, getState: () => h.state, getView: () => h.current,
    getListId: () => h.state.active, history,
    renderSavedLists: (_section, _results, options) => calls.selected.push(options),
    openList: (id) => calls.opened.push(id),
    showView: (name, options = {}) => { h.current = name; h.at = options.at ?? null; },
    loadCatalog: async () => catalog,
    resolveRecommendations: (options) => h.resolves(options),
    previewRecommendation: (...args) => calls.previewed.push(args),
    showTimelineStop: () => { calls.timeline += 1; },
    askConfirm: async (options) => { calls.confirms.push(options); return h.confirmation; },
    backupFileRefusal: () => h.fileRefusal,
    download: async (...args) => { calls.downloads.push(args); return true; },
    notify: (...args) => calls.notify.push(args),
    announce: (message) => calls.announce.push(message),
    focusCurrentView: () => { calls.focus += 1; },
    createIcon: (name) => node({ icon: name }),
    paintCoverUrl: (image, fallback, url) => { image.src = url; fallback.hidden = !!url; },
    isIos,
  });
  h.view = view;
  h.flush = async () => { await new Promise((resolve) => setImmediate(resolve)); await view.render(); };
  view.wire();
  return h;
}

test('iOS completion history describes app-local history', async () => {
  const h = fixture({ isIos: true });
  await h.view.render();
  assert.match(h.nodes.historyStatus.textContent, /This history is private to this app\./);
  assert.doesNotMatch(h.nodes.historyStatus.textContent, /browser/i);
});

function useLegacyReader(h, schemaVersion, replaceAfterSave = false) {
  const initial = schemaVersion === 1 ? {
    schemaVersion: 1,
    lists: [{ name: 'Legacy list', items: Object.values(h.state.issues).map((issue) => ({
      ...issue, read: !!h.state.read[issue.issueId], readAt: h.state.read[issue.issueId],
    })) }],
  } : {
    ...exportBackup(h.state), schemaVersion,
    lists: { ...h.state.lists, a: { ...h.state.lists.a, created: 0 } },
  };
  const map = new Map([[KEY, JSON.stringify(initial)]]);
  const storage = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
  const reader = new Store({ storage });
  reader.load();
  Object.defineProperty(h, 'state', { get: () => reader.state });
  let replaced = false;
  const history = new ListHistoryStore({
    readerStore: reader, locks: { request: async (_name, operation) => operation() }, clock: () => 3000,
    onChange(value) {
      if (!replaceAfterSave || replaced || ![...value.records.values()].some((record) => record.completedAt != null)) return;
      replaced = true;
      const id = reader.state.active;
      reader.update((state) => ({
        ...state, lists: { ...state.lists, [id]: { ...state.lists[id], created: state.lists[id].created + 1, note: 'Replacement note' } },
      }));
    },
  });
  history.load();
  for (const method of ['getRecord', 'isCompleted', 'completedIds', 'counts', 'complete', 'reopen', 'rate']) {
    h.history[method] = history[method].bind(history);
  }
  for (const property of ['known', 'busy', 'canSave', 'seenRaw', 'writeUnavailable', 'lastError', 'completionRevision']) {
    Object.defineProperty(h.history, property, { get: () => history[property] });
  }
  return { reader, history, map };
}

test('wrap-up completes and reopens at the existing visibility boundaries without reader-data mutation', async () => {
  const h = fixture();
  const before = JSON.stringify(h.state);
  await h.view.render();
  assert.equal(h.nodes.complete.hidden, false);
  assert.equal(h.state.read[1], 1000);
  assert.equal(h.state.lists.a.itemIds.length, 3);
  assert.deepEqual(h.state.lists.a.deferredIssueIds, [3]);
  assert.equal(h.nodes.wrapup.hidden, true);
  const allRead = fixture();
  for (const id of allRead.state.lists.a.itemIds) allRead.state = markRead(allRead.state, id, true, 2000);
  await allRead.view.render();
  assert.equal(allRead.nodes.wrapup.hidden, false);
  h.nodes.complete.listeners.click();
  await h.flush();
  assert.equal(h.nodes.complete.hidden, true);
  assert.equal(h.nodes.reopen.hidden, false);
  assert.equal(h.nodes.wrapup.hidden, false);
  assert.equal(h.nodes.reopen.focused, true);
  assert.equal(JSON.stringify(h.state), before);
  h.nodes.up.listeners.click();
  await h.flush();
  assert.equal(h.nodes.up.attributes['aria-pressed'], 'true');
  h.nodes.reopen.listeners.click();
  await h.flush();
  assert.equal(h.nodes.complete.hidden, false);
  assert.equal(h.nodes.complete.focused, true);
  assert.equal(h.history.getRecord(h.state, 'a').rating, 'up');
  assert.equal(JSON.stringify(h.state), before);

  const originalNow = Date.now;
  try {
    for (const [version, replace] of [[2, false], [3, false], [1, false], [1, true]]) {
      Date.now = () => 1000;
      const legacy = fixture();
      const native = useLegacyReader(legacy, version, replace);
      await legacy.view.render();
      const oldId = legacy.state.active;
      assert.equal(legacy.state.lists[oldId].created, 1000);
      Date.now = () => 2000;
      legacy.nodes.complete.listeners.click();
      await legacy.flush();
      const id = native.reader.state.active;
      assert.equal(JSON.parse(native.map.get(KEY)).lists[id].created, replace ? 2001 : 2000);
      assert.equal(native.history.isCompleted(native.reader.state, id), !replace);
      assert.equal(legacy.calls.announce.length, replace ? 0 : 1, `schema ${version}, replacement ${replace}`);
      assert.equal(legacy.nodes.reopen.focused === true, !replace, `schema ${version}, replacement ${replace}`);
      assert.equal(id === oldId, version !== 1);
    }
  } finally { Date.now = originalNow; }
});

test('healthy history keeps exceptional tools disclosed and incidents open without moving focus', async () => {
  const h = fixture();
  await h.view.render();
  assert.equal(h.nodes.library.children[0], h.nodes.libraryYours);
  const gateway = h.nodes.library.children.find((section) => section.id === 'library-completed');
  assert.ok(gateway);
  assert.equal(gateway.hidden, true, 'zero completed history does not lead active reading');
  await h.history.complete('a');
  await h.view.render();
  // Completed lists belong in the Library, not on Home (owner, 2026-12-12).
  assert.equal(h.nodes.home.children.some((section) => section.id === 'home-completed'), false);
  const browse = gateway.children.find((child) => child.id === 'library-completed-browse');
  // It opens Home's reading-list categories, which its label promises (UX-15, #830).
  assert.equal(browse.href, '#/browse');
  assert.equal(browse.hidden, false);
  browse.onclick({ button: 0, ctrlKey: true, preventDefault() { assert.fail('native default intercepted'); } });
  browse.onclick({ button: 0, preventDefault() {} });
  assert.equal(h.current, 'home');
  assert.equal(h.at, 'categories');
  assert.equal(h.nodes.historyTroubleshooting.open, false);
  assert.ok(h.nodes.backupHistory.children.includes(h.nodes.historyControls));
  h.history.known = false;
  h.history.lastError = 'Saved history could not be read';
  await h.view.render();
  assert.equal(browse.hidden, true, 'unknown history is not all-completed');
  assert.equal(h.nodes.historyTroubleshooting.open, true);
  assert.match(h.nodes.historyStatus.textContent, /could not be read/);
  assert.equal(h.nodes.historyRetry.disabled, false);
  assert.equal(h.nodes.historyCopy.disabled, false);
  assert.equal(h.nodes.historyRetry.focused, undefined, 'passive errors must not steal focus');
});

test('invalid completion backup gives unchanged history and next action without replacement', async () => {
  const h = fixture();
  h.current = 'data';
  h.nodes.historyRestore.files = [{ text: async () => 'not history JSON' }];
  await h.nodes.historyRestore.listeners.change({ target: h.nodes.historyRestore });
  assert.equal(h.calls.restored, undefined);
  assert.match(h.calls.notify.at(-1)[1], /^Completion history is unchanged\..*Choose a completion-history JSON backup/);
  assert.equal(h.nodes.historyRestore.disabled, false);
});

test('compact completion status exposes unavailable actions without healthy explanatory prose', async () => {
  const h = fixture();
  await h.history.complete('a');
  await h.view.render();
  assert.equal(h.nodes.status.hidden, true);
  assert.equal(h.nodes.status.textContent, '');
  for (const failure of [
    { known: false, lastError: 'History could not be read', writeUnavailable: null },
    { known: true, lastError: null, writeUnavailable: 'History is read-only' },
    { known: true, lastError: 'Save failed', writeUnavailable: null },
  ]) {
    Object.assign(h.history, failure, { canSave: false });
    await h.view.render();
    assert.equal(h.nodes.wrapup.hidden, false);
    assert.equal(h.nodes.status.hidden, false);
    assert.equal(h.nodes.status.textContent, failure.lastError || failure.writeUnavailable);
    assert.equal(h.nodes.reopen.disabled, true);
    assert.equal(h.nodes.up.disabled, true);
    Object.assign(h.history, { known: true, lastError: null, writeUnavailable: null, canSave: true });
    await h.view.render();
    assert.equal(h.nodes.status.hidden, true);
    assert.equal(h.nodes.status.textContent, '');
    assert.equal(h.nodes.reopen.disabled, false);
  }
});

test('completed gallery selects intentional and enjoyed records with truthful status details', async () => {
  const h = fixture();
  h.state = createList(h.state, { id: 'b', name: 'Second' });
  h.records.set('a', { completedAt: 1000, rating: 'up' });
  h.records.set('b', { completedAt: 2000, rating: 'down' });
  h.current = 'completed';
  await h.view.render();
  assert.deepEqual(h.calls.selected.at(-1).ids, ['a', 'b']);
  // D2 (fourth review): the dated detail says Completed, so the card drops the badge, and the section
  // note stays empty while it would only repeat the page's own total.
  assert.equal(h.calls.selected.at(-1).status(), false);
  assert.equal(h.calls.selected.at(-1).summary(), '');
  assert.match(h.calls.selected.at(-1).detail(h.state, 'a'), /^Enjoyed\. Completed/);
  h.nodes.collectionFilters[1].listeners.change();
  assert.deepEqual(h.calls.selected.at(-1).ids, ['a']);
  assert.equal(h.calls.selected.at(-1).summary(), '');
  assert.match(h.nodes.collectionCount.textContent, /2 completed.*1 enjoyed/);
  h.history.known = false;
  h.history.lastError = 'Cannot read saved history';
  await h.view.render();
  assert.match(h.nodes.collectionCount.textContent, /unavailable, not an empty/);
  assert.match(h.nodes.collectionStatus.textContent, /Cannot read saved history/);
});

test('an empty completed collection uses the shared empty state and offers Backup & settings only when history is unreadable', async () => {
  const h = fixture();
  h.current = 'completed';
  await h.view.render();
  assert.equal(h.nodes.collectionEmpty.hidden, false);
  assert.equal(h.nodes.collectionEmptyText.textContent, 'Reading Lists you finish will show here.');
  assert.equal(h.nodes.collectionStatus.hidden, true);
  assert.equal(h.nodes.collectionData.hidden, true);
  h.nodes.collectionFilters[1].listeners.change();
  assert.equal(h.nodes.collectionEmptyText.textContent, 'Lists you mark as enjoyed will show here.');
  h.history.known = false;
  h.history.lastError = 'Cannot read saved history';
  await h.view.render();
  assert.equal(h.nodes.collectionEmpty.hidden, true);
  assert.equal(h.nodes.collectionStatus.hidden, false);
  assert.equal(h.nodes.collectionData.hidden, false);
  h.history.known = true;
  h.records.set('a', { completedAt: 1000, rating: 'up' });
  await h.view.render();
  assert.equal(h.nodes.collectionEmpty.hidden, true);
  assert.equal(h.nodes.collectionData.hidden, true);
});

test('thumb feedback remains opt-in, clears selected choices and restores dialog focus', async () => {
  const h = fixture();
  const before = JSON.stringify(h.state);
  assert.deepEqual(h.nodes.icons.children.map((child) => child.icon), ['thumb-up']);
  assert.deepEqual(h.nodes.downIcons.children.map((child) => child.icon), ['thumb-down']);
  await h.history.complete('a');
  await h.view.render();
  h.nodes.down.listeners.click();
  await h.flush();
  assert.equal(h.nodes.down.attributes['aria-pressed'], 'true');
  assert.equal(h.nodes.feedbackDialog.open, false, 'negative enjoyment saves without opening reporting');
  assert.equal(LIST_FEEDBACK_URL, feedbackUrl);
  assert.equal(h.nodes.feedbackLink.href, feedbackUrl);
  assert.equal(h.nodes.privateFeedbackLink.href, PRIVATE_FEEDBACK_URL);
  const destination = new URL(h.nodes.feedbackLink.href);
  assert.equal(destination.protocol, 'https:');
  assert.deepEqual([...destination.searchParams.keys()], ['id']);
  assert.equal(destination.hash, '');
  assert.equal(h.nodes.feedbackLink.href.includes(h.state.lists.a.name), false);
  h.nodes.feedbackGuide.listeners.click();
  h.nodes.feedbackDialog.listeners.cancel({ preventDefault() {} });
  assert.equal(h.nodes.feedbackDialog.open, false);
  assert.equal(h.nodes.feedbackGuide.focused, true);
  h.nodes.feedbackGuide.listeners.click();
  assert.equal(h.nodes.feedbackDialog.open, true);
  assert.equal(h.records.get('a').rating, 'down');
  h.nodes.feedbackClose.listeners.click();
  assert.equal(h.nodes.feedbackDialog.open, false);
  assert.equal(h.nodes.feedbackGuide.focused, true);
  assert.equal(JSON.stringify(h.state), before, 'report instructions never attach or change reading data');
  h.nodes.down.listeners.click();
  await h.flush();
  assert.equal(h.nodes.down.attributes['aria-pressed'], 'false');
  assert.equal(h.nodes.feedbackDialog.open, false);
  h.fail = true;
  const announcements = h.calls.announce.length;
  h.nodes.down.listeners.click();
  await h.flush();
  assert.equal(h.nodes.down.attributes['aria-pressed'], 'false');
  assert.equal(h.calls.announce.length, announcements);
  assert.equal(h.nodes.feedbackDialog.open, false, 'failed rating does not open instructions either');
});

test('pending completion cannot steal focus or show stale suggestions after navigation or identity replacement', async () => {
  const h = fixture();
  let release;
  h.next = new Promise((resolve) => { release = resolve; });
  h.nodes.complete.listeners.click();
  assert.equal(h.nodes.complete.disabled, false, 'pending, not natively disabled, so it keeps focus (#864)');
  assert.equal(h.nodes.complete.getAttribute('aria-disabled'), 'true');
  h.current = 'home';
  release();
  await h.flush();
  assert.equal(h.nodes.reopen.focused, undefined);
  assert.deepEqual(h.calls.announce, []);
  const replaced = fixture();
  const hold = {};
  replaced.next = new Promise((resolve) => { hold.resolve = resolve; });
  replaced.nodes.complete.listeners.click();
  replaced.state = {
    ...replaced.state,
    lists: { ...replaced.state.lists, a: { ...replaced.state.lists.a, created: replaced.state.lists.a.created + 1 } },
  };
  hold.resolve();
  await replaced.flush();
  assert.deepEqual(replaced.calls.announce, []);
  assert.equal(replaced.nodes.reopen.focused, undefined);
  h.current = 'read';
  const pending = [];
  const signals = [];
  h.resolves = (options) => {
    signals.push(options.signal);
    return new Promise((resolve) => pending.push(resolve));
  };
  const first = h.view.render();
  await new Promise((resolve) => setImmediate(resolve));
  const oldIdentity = listHistoryIdentity(h.state.lists.a);
  h.state = { ...h.state, lists: { ...h.state.lists, a: { ...h.state.lists.a, created: h.state.lists.a.created + 1 } } };
  assert.notEqual(listHistoryIdentity(h.state.lists.a), oldIdentity);
  const second = h.view.render();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(signals[0].aborted, true);
  pending[1]({ suggestions: [], failures: [], cancelled: false });
  await second;
  pending[0]({ suggestions: [{ catalogId: 'next', name: 'Stale', reasons: [] }], failures: [], cancelled: false });
  await first;
  assert.deepEqual(h.nodes.suggestions.children, []);
});

test('Start reading offers one card that opens a saved list or previews an unsaved one, and exposes failures with retry', async () => {
  const h = fixture();
  await h.history.complete('a');
  h.resolves = async () => ({
    suggestions: [
      { catalogId: 'next', name: 'Saved next', savedListId: 'b', reasons: [{ text: 'Next in a Reading Path.' }] },
      { catalogId: 'next', name: 'Unsaved next', reasons: [{ text: 'Includes comics by a verified writer.' }] },
    ],
    failures: [{ message: 'Candidate metadata could not be loaded.' }], cancelled: false,
  });
  const announced = h.calls.announce.length;
  await h.view.render();
  // #897 item 2: a path's next stop is offered by its own text, with no announcement of its own.
  assert.equal(h.calls.announce.length, announced);
  assert.equal(h.nodes.recommendationHeading.textContent, 'Start reading');
  assert.equal(h.nodes.recommendationHeading.hidden, false);
  assert.equal(h.nodes.suggestions.children.length, 1, 'one card, from the first suggestion the app found');
  const [line, kept] = h.nodes.suggestions.children[0].children;
  assert.equal(line.text, 'Saved next. Next in a Reading Path.');
  assert.equal(kept.text, 'Open this list');
  assert.equal(kept['aria-label'], 'Open this list: Saved next');
  assert.equal(kept.class, 'btn', 'the card is the one primary next step');
  kept.onclick();
  assert.deepEqual(h.calls.opened, ['b']);
  assert.match(h.nodes.recommendationStatus.textContent, /Candidate metadata could not be loaded/);
  assert.equal(h.nodes.recommendationRetry.hidden, false);
  assert.equal(h.nodes.recommendationStatus.hidden, false);
  h.resolves = async () => ({
    suggestions: [{ catalogId: 'next', name: 'Unsaved next', reasons: [{ text: 'Includes comics by a verified writer' }] }],
    failures: [], cancelled: false,
  });
  await h.view.refreshRecommendations({ force: true });
  const [unsavedLine, preview] = h.nodes.suggestions.children[0].children;
  assert.equal(unsavedLine.text, 'Unsaved next. Includes comics by a verified writer.');
  assert.equal(preview.text, 'Preview this list');
  assert.equal(preview['aria-label'], 'Preview this list: Unsaved next');
  preview.onclick();
  assert.equal(h.calls.previewed[0][0].id, 'next');
  assert.equal(h.nodes.recommendationStatus.hidden, true);
  assert.equal(h.nodes.recommendationStatus.textContent, '');
  let release;
  h.resolves = () => new Promise((resolve) => { release = resolve; });
  const loading = h.view.refreshRecommendations({ force: true });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(h.nodes.recommendationStatus.hidden, false);
  assert.match(h.nodes.recommendationStatus.textContent, /Finding/);
  assert.equal(h.nodes.recommendationHeading.hidden, true, 'no heading names a card that is not known yet');
  assert.equal(h.nodes.recommendationRetry.hidden, true);
  release({ suggestions: [], failures: [{ message: 'Retry failed' }], cancelled: false });
  await loading;
  assert.equal(h.nodes.recommendationStatus.hidden, false);
  assert.match(h.nodes.recommendationStatus.textContent, /Retry failed/);
  assert.equal(h.nodes.recommendationRetry.hidden, false);
  h.resolves = async () => { throw new Error('HTTP 503'); };
  await h.view.refreshRecommendations({ force: true });
  assert.equal(h.nodes.recommendationStatus.hidden, false);
  assert.equal(h.nodes.recommendationStatus.textContent, 'We could not look up what to read next. Try again, or browse Reading Lists.');
  assert.equal(h.nodes.recommendationHeading.hidden, true);
  assert.equal(h.nodes.recommendationRetry.hidden, false);
  h.resolves = async () => ({
    suggestions: [{ catalogId: 'next', name: 'Recovered next', reasons: [{ text: 'Next in a Reading Path.' }] }],
    failures: [], cancelled: false,
  });
  await h.view.refreshRecommendations({ force: true });
  assert.equal(h.nodes.suggestions.children.length, 1);
  assert.equal(h.nodes.recommendationStatus.hidden, true);
  assert.equal(h.nodes.recommendationStatus.textContent, '');
  assert.equal(h.nodes.recommendationRetry.hidden, true);
  await h.history.reopen('a');
  await h.view.render();
  kept.onclick();
  assert.deepEqual(h.calls.opened, ['b'], 'retained old DOM actions are refused after reopening');
});

const similarCatalog = {
  lists: [
    { id: 'source', name: 'Source story', storyTypes: ['espionage'], tones: ['dark'] },
    { id: 'next', name: 'Path next stop', storyTypes: ['espionage'], tones: ['dark'] },
    { id: 'alike', name: 'Alike story', storyTypes: ['espionage'], tones: ['dark'] },
    { id: 'plain', name: 'Plain story', storyTypes: ['espionage'] },
    { id: 'apart', name: 'Apart story', storyTypes: ['comedy'], tones: ['dark'] },
  ],
};
const settle = () => new Promise((resolve) => setImmediate(resolve));
const cardNames = (h) => h.nodes.similarSuggestions.children.map((card) => card.children[0].text);

test('all-read and explicit completion start the next Timeline stop by its number, before If you liked this, with catalog covers', async () => {
  for (const explicit of [false, true]) {
    const catalog = {
      lists: similarCatalog.lists.map((entry, index) => ({
        ...entry,
        ...(index < 2 ? { type: 'event', timeline: 2005 + index } : {}),
        cover: { path: `https://i.annihil.us/u/prod/marvel/i/mg/${entry.id}`, ext: 'jpg' },
      })),
    };
    const h = fixture({ catalog });
    const before = JSON.stringify(h.state);
    if (explicit) await h.history.complete('a');
    else for (const id of h.state.lists.a.itemIds) h.state = markRead(h.state, id, true, 2000);
    const reader = JSON.stringify(h.state);
    h.resolves = async () => ({
      suggestions: [
        { catalogId: 'alike', name: 'Alike story', reasons: [{ type: 'same-writer', text: 'Same writer' }] },
        { catalogId: 'next', name: 'Path next stop', reasons: [{ type: 'modern-timeline', text: 'Next in Modern Timeline', position: 13, total: 222 }] },
      ],
      failures: [], cancelled: false,
    });
    await h.view.render();
    assert.equal(h.nodes.recommendations.hidden, false);
    assert.equal(h.nodes.recommendationHeading.textContent, 'Start reading');
    assert.equal(h.nodes.suggestions.children.length, 1, 'a same-writer list never stands in for the next stop');
    const [next] = h.nodes.suggestions.children;
    assert.equal(next.children[0].text, 'Stop 13 of 222: Path next stop. Next on the Modern Timeline.');
    assert.equal(next.children[1].class, 'btn');
    assert.deepEqual(cardNames(h), ['Alike story', 'Plain story']);
    assert.equal(h.nodes.similarHeading.textContent, 'If you liked this');
    assert.equal(h.nodes.timelineBack.hidden, false, 'Back to the Timeline is offered for a Timeline stop');
    assert.equal(h.nodes.recommendationBrowse.parentElement, h.nodes.moreBody, 'Browse waits in More behind the card');
    for (const cover of [next.children[2], ...h.nodes.similarSuggestions.children.map((card) => card.children[3])]) {
      assert.match(cover.children[0].src, /^https:\/\/i\.annihil\.us\/.*\/portrait_incredible\.jpg$/);
    }
    assert.equal(JSON.stringify(h.state), reader, 'discovery does not write reader progress');
    assert.equal(h.history.isCompleted(h.state, 'a'), explicit, 'all-read does not silently complete the list');
    if (explicit) assert.equal(reader, before);
  }
});

test('a finished Timeline with no later stop says it ends here for now, without claiming every stop is read', async () => {
  const h = fixture({ catalog: { lists: [{ id: 'source', type: 'event', timeline: 2005 }] } });
  for (const id of h.state.lists.a.itemIds) h.state = markRead(h.state, id, true, 2000);
  await h.view.render();
  assert.equal(h.nodes.recommendationHeading.textContent, 'That was the last stop so far');
  assert.equal(h.nodes.recommendationHeading.hidden, false);
  assert.equal(h.nodes.suggestions.children.length, 0);
  assert.equal(h.nodes.recommendationStatus.textContent, 'The Modern Timeline ends here for now. Browse Reading Lists to keep reading.');
  // The resolver looks only after this stop, so an earlier skipped stop may still be unread.
  assert.doesNotMatch(`${h.nodes.recommendationHeading.textContent} ${h.nodes.recommendationStatus.textContent}`, /\bevery\b|\bnothing\b/i);
  assert.equal(h.nodes.recommendationRetry.hidden, true);
  assert.equal(h.nodes.recommendationBrowse.parentElement, h.nodes.recommendationActions, 'Browse stands beside the message');
  assert.equal(h.nodes.timelineBack.hidden, false, 'Back to the Timeline finds any stop skipped earlier');
});

// A year is not a place on the Modern Timeline: Kree-Skrull War starts in 1971 and is not on it, and
// neither is a character run that starts in 2005. Both read as Timeline stops while the view asked
// only whether the catalog entry had a year.
test('a dated list that is not on the Modern Timeline starts with the first suggestion and offers no Back to the Timeline', async () => {
  for (const source of [{ type: 'event', timeline: 1971 }, { type: 'character-run', timeline: 2005 }]) {
    const label = `${source.type} ${source.timeline}`;
    const h = fixture({
      catalog: { lists: [{ id: 'source', ...source }, { id: 'next', type: 'event', timeline: 2006 }, { id: 'alike' }] },
    });
    for (const id of h.state.lists.a.itemIds) h.state = markRead(h.state, id, true, 2000);
    h.resolves = async () => ({
      suggestions: [
        { catalogId: 'alike', name: 'Alike story', reasons: [{ type: 'same-writer', text: 'Includes comics by a writer' }] },
        { catalogId: 'next', name: 'Path next stop', reasons: [{ type: 'reading-path', text: 'Next in a path' }] },
      ],
      failures: [], cancelled: false,
    });
    await h.view.render();
    assert.equal(h.nodes.recommendationHeading.textContent, 'Start reading', label);
    assert.equal(h.nodes.recommendationHeading.hidden, false, label);
    assert.deepEqual(h.nodes.suggestions.children.map((card) => card.children[0].text),
      ['Alike story. Includes comics by a writer.'], label);
    assert.equal(h.nodes.recommendationStatus.textContent, '', label);
    assert.equal(h.nodes.recommendationStatus.hidden, true, label);
    assert.equal(h.nodes.timelineBack.hidden, true, `${label}: the list is not on the Timeline`);
  }
});

test('with nothing to suggest off the Modern Timeline, one plain line and Browse stand in for the card', async () => {
  const h = fixture({ catalog: { lists: [{ id: 'source', type: 'event', timeline: 1971 }, { id: 'next' }] } });
  for (const id of h.state.lists.a.itemIds) h.state = markRead(h.state, id, true, 2000);
  await h.view.render();
  const shown = (label) => {
    assert.equal(h.nodes.recommendations.hidden, false, label);
    return h.nodes.recommendationHeading.hidden === false;
  };
  assert.equal(shown('empty'), false, 'no heading over nothing');
  assert.equal(h.nodes.recommendationStatus.textContent, 'We have no suggestion after this one yet. Browse Reading Lists to pick your next read.');
  assert.equal(h.nodes.recommendationBrowse.parentElement, h.nodes.recommendationActions);
  h.resolves = async () => ({ suggestions: [], failures: [{ message: 'Retry failed' }], cancelled: false });
  await h.view.refreshRecommendations({ force: true });
  assert.equal(shown('partial failure'), false);
  assert.match(h.nodes.recommendationStatus.textContent, /Retry failed/);
  assert.equal(h.nodes.recommendationRetry.hidden, false);
  h.resolves = async () => { throw new Error('offline'); };
  await h.view.refreshRecommendations({ force: true });
  assert.equal(shown('thrown'), false);
  assert.doesNotMatch(h.nodes.recommendationStatus.textContent, /offline|HTTP/);
  assert.equal(h.nodes.recommendationBrowse.parentElement, h.nodes.recommendationActions, 'Browse stays visible after an error');
  h.resolves = async () => ({
    suggestions: [{ catalogId: 'next', name: 'Later story', reasons: [{ type: 'same-writer', text: 'Same writer' }] }],
    failures: [], cancelled: false,
  });
  await h.view.refreshRecommendations({ force: true });
  assert.equal(shown('suggested'), true);
  assert.equal(h.nodes.suggestions.children.length, 1);
  assert.equal(h.nodes.recommendationBrowse.parentElement, h.nodes.moreBody, 'with a card to start, Browse moves into More');
});

test('Back to the Timeline opens the Timeline at the current stop on a plain click only', async () => {
  const h = fixture();
  h.view.wire();
  let prevented = 0;
  const click = (extra = {}) => h.nodes.timelineBackLink.listeners.click({ button: 0, preventDefault() { prevented += 1; }, ...extra });
  click({ ctrlKey: true });
  assert.equal(h.calls.timeline, 0, 'a new-tab click is left to the browser');
  click();
  assert.equal(h.calls.timeline, 1);
  assert.equal(prevented, 1);
});

test('after Did not enjoy, the picks are headed Other lists to try, and the heading returns when the choice is cleared', async () => {
  const h = fixture({ catalog: similarCatalog });
  h.state = markRead(markRead(h.state, 2, true, 1001), 3, true, 1002);
  await h.history.complete('a');
  await h.view.render();
  await settle();
  assert.equal(h.nodes.similarHeading.textContent, 'If you liked this');
  await h.history.rate('a', 'down');
  await h.view.render();
  assert.equal(h.nodes.similarHeading.textContent, 'Other lists to try');
  await h.history.rate('a', null);
  await h.view.render();
  assert.equal(h.nodes.similarHeading.textContent, 'If you liked this');
});

test('#1060: similar stories follow the next stop without repeating it, and wait for it to settle', async () => {
  const h = fixture({ catalog: similarCatalog });
  h.state = markRead(markRead(h.state, 2, true, 1001), 3, true, 1002);
  await h.view.render();
  await settle();
  assert.equal(h.nodes.similar.hidden, false, 'every comic read shows the section before Mark as Completed');
  assert.deepEqual(cardNames(h), ['Alike story', 'Path next stop', 'Plain story']);
  assert.equal(h.nodes.similarHint.hidden, true);

  await h.history.complete('a');
  let release;
  h.resolves = () => new Promise((resolve) => { release = resolve; });
  const loading = h.view.render();
  await settle();
  assert.equal(h.nodes.similar.hidden, true, 'hidden while What to read next is still resolving');
  release({ suggestions: [{ catalogId: 'next', name: 'Path next stop', reasons: [] }], failures: [], cancelled: false });
  await loading;
  assert.equal(h.nodes.similar.hidden, false);
  assert.deepEqual(cardNames(h), ['Alike story', 'Plain story'], 'the next stop appears once, under What to read next');
  const card = h.nodes.similarSuggestions.children[0];
  assert.deepEqual(card.children[1].children.map((reason) => reason.text), ['Same genre: Espionage', 'Same tone: Dark']);
  card.children[2].onclick();
  assert.equal(h.calls.previewed.at(-1)[0].id, 'alike');
});

test('#1060: one quiet similar story appears only near the end of a list', async () => {
  const h = fixture({ catalog: similarCatalog });
  await h.view.render();
  await settle();
  assert.equal(h.nodes.similarHint.hidden, true, 'two unread of three is not near the end');
  h.state = markRead(h.state, 2, true, 1001);
  await h.view.render();
  await settle();
  assert.equal(h.nodes.similarHint.hidden, false);
  assert.equal(h.nodes.similar.hidden, true);
  const button = h.nodes.similarHint.children[1];
  assert.equal(button.text, 'Alike story');
  button.onclick();
  assert.equal(h.calls.previewed.at(-1)[0].id, 'alike');
  h.state = markRead(h.state, 3, true, 1002);
  await h.view.render();
  assert.equal(h.nodes.similarHint.hidden, true, 'the line gives way to the section once every comic is read');
  h.current = 'library';
  await h.view.render();
  assert.equal(h.nodes.similar.hidden, true);
});

test('#1060: on a 20-issue list the line waits for the last tenth, not the last three', async () => {
  const h = fixture({ catalog: similarCatalog });
  h.state = setDeferred(h.state, 'a', 3, false);
  h.state = addIssuesToList(h.state, 'a', Array.from({ length: 17 }, (_, index) => (
    { issueId: index + 4, title: `Issue ${index + 4}` }
  ))).state;
  assert.equal(h.state.lists.a.itemIds.length, 20);
  for (let id = 2; id <= 17; id += 1) h.state = markRead(h.state, id, true, 1000 + id);
  await h.view.render();
  await settle();
  assert.equal(h.nodes.similarHint.hidden, true, 'three unread of twenty is not yet near the end');
  h.state = markRead(h.state, 18, true, 1018);
  await h.view.render();
  await settle();
  assert.equal(h.nodes.similarHint.hidden, false, 'two unread of twenty is near the end');
  assert.equal(h.nodes.similarHint.children[1].text, 'Alike story');
});

test('#1060: More like this still appears when What to read next fails or has nothing', async () => {
  for (const [label, resolves] of [
    ['failed', async () => { throw new Error('offline'); }],
    ['empty', async () => ({ suggestions: [], failures: [], cancelled: false })],
  ]) {
    const h = fixture({ catalog: similarCatalog });
    h.state = markRead(markRead(h.state, 2, true, 1001), 3, true, 1002);
    await h.history.complete('a');
    h.resolves = resolves;
    await h.view.render();
    await settle();
    assert.equal(h.nodes.similar.hidden, false, `${label}: the section still appears`);
    assert.deepEqual(cardNames(h), ['Alike story', 'Path next stop', 'Plain story'], label);
  }
});

test('history controls separate backups, bound file reads and confirm only valid history replacement', async () => {
  const h = fixture();
  h.current = 'data';
  h.nodes.historyExport.listeners.click();
  h.nodes.historyCopy.listeners.click();
  await h.flush();
  assert.deepEqual(h.calls.downloads.map((args) => args[1]), ['normal history', 'opaque copy']);
  let read = 0;
  const file = { text: async () => { read += 1; return JSON.stringify({ format: 'recap-page-list-history', version: 1, records: [] }); } };
  h.nodes.historyRestore.files = [file];
  h.fileRefusal = 'That file is 25.0 MB. The limit is 8.0 MB. Nothing was changed.';
  h.nodes.historyRestore.listeners.change({ target: h.nodes.historyRestore });
  await h.flush();
  assert.equal(read, 0);
  assert.equal(h.calls.notify.at(-1)[1], h.fileRefusal);
  h.fileRefusal = null;
  h.nodes.historyRestore.listeners.change({ target: h.nodes.historyRestore });
  await h.flush();
  assert.equal(read, 1);
  assert.equal(h.calls.confirms.length, 1);
  assert.match(h.calls.confirms[0].body, /no automatic Undo/);
  assert.ok(h.calls.restored);
  h.nodes.historyRetry.listeners.click();
  assert.equal(h.calls.retry, 1);
  h.history.known = false;
  h.history.seenRaw = undefined;
  await h.view.render();
  assert.equal(h.nodes.historyExport.disabled, true);
  assert.equal(h.nodes.historyRestore.disabled, true);
  assert.equal(h.nodes.historyCopy.disabled, false);
});

test('history replacement exceptions distinguish pre-replacement and uncertain outcomes', async () => {
  for (const phase of ['before', 'unchanged', 'changed']) {
    const h = fixture();
    h.current = 'data';
    let savedHistory = 'before';
    let restoreCalls = 0;
    h.history.restore = async () => {
      restoreCalls += 1;
      if (phase === 'changed') savedHistory = 'after';
      throw new Error('restore failed');
    };
    const input = h.nodes.historyRestore;
    input.value = 'chosen';
    input.files = [{
      text: async () => {
        if (phase === 'before') throw new Error('file read failed');
        return JSON.stringify({ format: 'recap-page-list-history', version: 1, records: [] });
      },
    }];
    input.listeners.change({ target: input });
    await h.flush();
    assert.equal(restoreCalls, phase === 'before' ? 0 : 1, phase);
    assert.equal(savedHistory, phase === 'changed' ? 'after' : 'before', phase);
    assert.equal(input.value, '', phase);
    assert.equal(input.getAttribute('aria-invalid'), phase === 'before' ? 'true' : null, phase);
    assert.deepEqual(h.calls.notify.at(-1), ['#history-report', phase === 'before'
      ? 'Completion history is unchanged. Choose a completion-history JSON backup from this app and try again. file read failed'
      : 'We couldn\'t confirm whether your completion history was restored. Check your saved history before trying again.', 'error'], phase);
  }
});

// #858: a disabled button cannot keep focus, so a rating save in flight marks both rating buttons
// unavailable with aria-disabled instead, and change() refuses a second press until it settles.
test('858 a rating save in flight keeps both rating buttons focusable but unavailable, and ignores a second press', async () => {
  const h = fixture();
  await h.history.complete('a');
  await h.view.render();
  const saves = [];
  const rate = h.history.rate.bind(h.history);
  h.history.rate = (id, rating) => new Promise((resolve) => { saves.push(() => resolve(rate(id, rating))); });
  h.nodes.down.listeners.click();
  for (const button of [h.nodes.up, h.nodes.down]) {
    assert.equal(button.disabled, false, 'not natively disabled, so a focused button keeps focus');
    assert.equal(button.getAttribute('aria-disabled'), 'true', 'exposed as unavailable while the save is in flight');
  }
  assert.equal(h.nodes.reopen.disabled, false, 'Reopen is pending the same way while a rating saves (#864)');
  assert.equal(h.nodes.reopen.getAttribute('aria-disabled'), 'true');
  h.nodes.down.listeners.click();
  h.nodes.up.listeners.click();
  assert.equal(saves.length, 1, 'a press during the save starts nothing');
  saves[0]();
  await h.flush();
  for (const button of [h.nodes.up, h.nodes.down]) {
    assert.equal(button.disabled, false);
    assert.equal(button.getAttribute('aria-disabled'), null, 'available again once the save settles');
  }
  assert.equal(h.nodes.down.attributes['aria-pressed'], 'true');
  assert.equal(h.records.get('a').rating, 'down');
  assert.deepEqual(h.calls.announce, ['Enjoyment saved: did not enjoy.'], 'one save, said once');
});

test('858 a busy history holds the rating buttons the same way, and one that cannot save keeps the native disable', async () => {
  const h = fixture();
  await h.history.complete('a');
  let saves = 0;
  h.history.rate = async () => { saves += 1; return { ok: true }; };
  Object.assign(h.history, { busy: true, canSave: false });
  await h.view.render();
  assert.equal(h.nodes.down.disabled, false);
  assert.equal(h.nodes.down.getAttribute('aria-disabled'), 'true');
  h.nodes.down.listeners.click();
  await h.flush();
  assert.equal(saves, 0, 'nothing starts a second save while another holds the history');
  Object.assign(h.history, { busy: false, canSave: true });
  await h.view.render();
  assert.equal(h.nodes.down.disabled, false);
  assert.equal(h.nodes.down.getAttribute('aria-disabled'), null);
  Object.assign(h.history, { canSave: false });
  await h.view.render();
  assert.equal(h.nodes.down.disabled, true, 'a history that cannot save at all still disables the button');
  assert.equal(h.nodes.down.getAttribute('aria-disabled'), null);
});

// #864: Complete and Reopen lost focus to the page the same way, and nothing brought it back after a
// refused save. They are pending like the rating buttons now, and their success still hands focus to
// the command that replaces them.
test('864 a Complete save in flight keeps all four commands focusable but unavailable, ignores a second press, then focuses Reopen', async () => {
  const h = fixture();
  await h.view.render();
  let saves = 0;
  const complete = h.history.complete.bind(h.history);
  h.history.complete = (id) => { saves += 1; return complete(id); };
  let release;
  h.next = new Promise((resolve) => { release = resolve; });
  h.nodes.complete.listeners.click();
  for (const button of [h.nodes.complete, h.nodes.reopen, h.nodes.up, h.nodes.down]) {
    assert.equal(button.disabled, false, 'not natively disabled, so a focused command keeps focus');
    assert.equal(button.getAttribute('aria-disabled'), 'true', 'exposed as unavailable while the save is in flight');
  }
  h.nodes.complete.listeners.click();
  assert.equal(saves, 1, 'a press during the save starts nothing');
  release();
  await h.flush();
  assert.equal(h.nodes.complete.hidden, true);
  assert.equal(h.nodes.reopen.hidden, false);
  for (const button of [h.nodes.complete, h.nodes.reopen]) {
    assert.equal(button.disabled, false);
    assert.equal(button.getAttribute('aria-disabled'), null, 'available again once the save settles');
  }
  assert.equal(h.nodes.reopen.focused, true, 'focus moves to Reopen, as before');
  assert.deepEqual(h.calls.announce, ['Reading List marked as completed. Comic progress and notes are unchanged.']);
});

test('864 a Reopen save in flight holds the commands the same way, then focuses Complete', async () => {
  const h = fixture();
  await h.history.complete('a');
  await h.view.render();
  const saves = [];
  const reopen = h.history.reopen.bind(h.history);
  h.history.reopen = (id) => new Promise((resolve) => { saves.push(() => resolve(reopen(id))); });
  h.nodes.reopen.listeners.click();
  assert.equal(h.nodes.reopen.disabled, false);
  assert.equal(h.nodes.reopen.getAttribute('aria-disabled'), 'true');
  h.nodes.reopen.listeners.click();
  assert.equal(saves.length, 1, 'a press during the save starts nothing');
  saves[0]();
  await h.flush();
  assert.equal(h.nodes.reopen.hidden, true);
  assert.equal(h.nodes.complete.hidden, false);
  assert.equal(h.nodes.complete.getAttribute('aria-disabled'), null);
  assert.equal(h.nodes.complete.focused, true, 'focus moves to Complete, as before');
  assert.deepEqual(h.calls.announce, ['Reading List reopened. Comic progress and your enjoyment choice are unchanged.']);
});

test('864 when Complete cannot be seen, as in the closed Android Reading List options sheet, a successful Reopen focuses the view heading', async () => {
  const h = fixture();
  await h.history.complete('a');
  await h.view.render();
  h.nodes.complete.checkVisibility = () => false;
  h.nodes.reopen.listeners.click();
  await h.flush();
  assert.equal(h.nodes.complete.hidden, false);
  assert.equal(h.nodes.complete.focused, undefined, 'not focused where it cannot be seen');
  assert.equal(h.calls.focus, 1, 'the view heading takes focus instead of the page');
  assert.deepEqual(h.calls.announce, ['Reading List reopened. Comic progress and your enjoyment choice are unchanged.']);
});

test('864 a refused Complete stays shown, available and focused, unless the refusal hid it', async () => {
  const h = fixture();
  await h.view.render();
  h.fail = true;
  h.nodes.complete.listeners.click();
  assert.equal(h.nodes.complete.getAttribute('aria-disabled'), 'true');
  await h.flush();
  assert.equal(h.nodes.complete.hidden, false);
  assert.equal(h.nodes.complete.disabled, false);
  assert.equal(h.nodes.complete.getAttribute('aria-disabled'), null);
  assert.equal(h.calls.focus, 0, 'focus is left on the command rather than moved to the heading');
  assert.equal(h.nodes.reopen.focused, undefined);
  assert.deepEqual(h.calls.announce, []);
  // Another tab completed the list while this save waited, so the refusal shows Reopen instead.
  h.history.complete = async (id) => {
    h.records.set(id, { completedAt: 2000, rating: null });
    return { ok: false, error: 'Another tab changed completion history.' };
  };
  h.nodes.complete.listeners.click();
  await h.flush();
  assert.equal(h.nodes.complete.hidden, true);
  assert.equal(h.calls.focus, 1, 'with the pressed command gone, focus goes to the view heading, as before');
  assert.equal(h.nodes.reopen.focused, undefined);
  assert.deepEqual(h.calls.announce, []);
});

// #874 (UX-37): the wrap-up opens with one display line while every comic in the list is read, and
// loses it the moment one is not, whether or not the list has been marked as completed.
test('874 the wrap-up opens with the All read line exactly while every comic in the list is read', async () => {
  const h = fixture();
  const [cheer] = h.nodes.wrapup.children;
  assert.deepEqual([cheer.id, cheer.class, cheer.text], ['list-wrap-up-cheer', 'wrapup-cheer', 'All read!'],
    'the line comes first in the card, before its heading');
  await h.view.render();
  assert.equal(cheer.hidden, true, 'one comic unread and one deferred');
  h.state = markRead(markRead(h.state, 2, true, 2000), 3, true, 3000);
  await h.view.render();
  assert.deepEqual([h.nodes.wrapup.hidden, cheer.hidden], [false, false]);
  await h.view.render();
  assert.equal(cheer.hidden, false, 'a repaint keeps it');
  h.nodes.complete.listeners.click();
  await h.flush();
  assert.deepEqual([h.nodes.wrapupHeading.textContent, cheer.hidden], ['Reading List completed', false],
    'marking the list completed keeps the line while every comic is read');
  h.state = markRead(h.state, 3, false);
  await h.view.render();
  assert.deepEqual([h.nodes.wrapup.hidden, cheer.hidden], [false, true],
    'an unmark takes the line back, though the completed card stays');
  const before = JSON.stringify(h.state);
  await h.view.render();
  assert.equal(JSON.stringify(h.state), before, 'drawing it writes nothing');
});

// UX-19 (#830): Mark as Completed lives in Reading List options while comics are queued, so Read comes before it,
// and moves beside the hero once nothing is queued: the wrap-up when every comic is read, Nothing queued
// when the rest are deferred. One element moves, so it keeps its listeners and its saving contract.
test('UX-19 Mark as Completed sits in Reading List options while comics are queued, and beside the hero once nothing is', async () => {
  const h = fixture();
  const home = () => ['listActions', 'wrapupActions', 'deferredActions']
    .filter((name) => h.nodes[name].children.includes(h.nodes.complete));
  await h.view.render();
  assert.deepEqual(home(), ['listActions'], 'one comic is queued');
  assert.equal(h.nodes.listActions.children[0], h.nodes.complete, 'first in Reading List options, before its hairline');
  h.state = markRead(h.state, 2, true, 2000);
  await h.view.render();
  assert.deepEqual(home(), ['deferredActions'], 'the last unread comic is deferred, so Nothing queued holds it');
  assert.equal(h.nodes.deferredActions.children.at(-1), h.nodes.complete, 'after See skipped comics');
  h.state = markRead(h.state, 3, true, 3000);
  await h.view.render();
  assert.deepEqual(home(), ['wrapupActions'], 'every comic is read, so the wrap-up holds it');
  assert.equal(h.nodes.wrapupActions.children[0], h.nodes.complete);
  h.state = markRead(h.state, 3, false);
  h.state = setDeferred(h.state, 'a', 3, false);
  await h.view.render();
  assert.deepEqual(home(), ['listActions'], 'a comic queued again sends it back');
  const empty = fixture();
  for (const id of [2, 3]) empty.state = markRead(empty.state, id, true, 4000);
  await empty.view.render();
  assert.ok(empty.nodes.wrapupActions.children.includes(empty.nodes.complete));
  empty.state = { ...createList(empty.state, { id: 'b', name: 'Empty list' }), active: 'b' };
  await empty.view.render();
  const emptyHome = ['listActions', 'wrapupActions', 'deferredActions']
    .filter((name) => empty.nodes[name].children.includes(empty.nodes.complete));
  assert.deepEqual(emptyHome, ['listActions'],
    'an empty list has nothing queued, but nothing to wrap up either, so it keeps Reading List options');
  h.nodes.complete.listeners.click();
  await h.flush();
  assert.equal(h.nodes.complete.hidden, true, 'the moved element still completes the list');
});

test('UX-19 a move while Mark as Completed holds focus hands focus to it again, or to the view heading where its home is closed', async () => {
  const h = fixture();
  const page = { activeElement: null };
  h.nodes.complete.ownerDocument = page;
  h.nodes.complete.focus = () => { page.activeElement = h.nodes.complete; };
  await h.view.render();
  page.activeElement = h.nodes.complete;
  h.state = markRead(h.state, 2, true, 2000);
  await h.view.render();
  assert.equal(page.activeElement, h.nodes.complete, 'focus follows it into Nothing queued');
  assert.equal(h.calls.focus, 0);
  h.nodes.complete.checkVisibility = () => false;
  h.state = markRead(h.state, 2, false);
  await h.view.render();
  assert.equal(h.calls.focus, 1, 'back in closed Reading List options it cannot be seen, so the heading takes focus');
  page.activeElement = null;
  h.state = markRead(h.state, 2, true, 2000);
  await h.view.render();
  assert.equal(h.calls.focus, 1, 'a move it does not hold focus through moves no focus');
});
