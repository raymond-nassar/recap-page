import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { createPreviewView } from '../src/js/views/preview.js';
import { eventBookRows } from '../src/js/views/shared/event-reading-order.js';
import { createCatalogPresentation } from '../src/js/views/shared/catalog-presentation.js';
import { parseCatalog } from '../src/js/lib/catalog.js';
import { SECTIONAL_GUIDE_COPY } from '../src/js/lib/sectionalGuide.js';
import { eventReadingOrders } from '../src/data/eventReadingOrders.js';

function node(props = {}, children = []) {
  return {
    children: [].concat(children),
    listeners: {},
    open: false,
    addEventListener(name, listener) { this.listeners[name] = listener; },
    setAttribute(name, value) { this[name] = value; },
    removeAttribute(name) { delete this[name]; },
    close() { this.open = false; },
    replaceChildren(...next) { this.children = next; },
    showModal() { this.open = true; },
    ...props,
  };
}

const element = (_tag, props = {}, children = []) => ({ ...node(props, children), tag: _tag });
const list = (id) => ({
  id,
  name: `List ${id}`,
  description: '',
  count: 1,
  depth: 'essential',
});

test('event Preview uses distinct book placements and links to the exact issue position without saving', async (t) => {
  const previous = globalThis.document;
  globalThis.document = { activeElement: null, body: {} };
  t.after(() => { if (previous) globalThis.document = previous; else delete globalThis.document; });
  const nodes = Object.fromEntries([
    'add', 'secondary', 'body', 'close', 'description', 'dialog', 'heading', 'meta', 'paths', 'source',
  ].map((key) => [key, node()]));
  const positions = [];
  nodes.body.querySelector = (selector) => ({ focus: () => positions.push(selector) });
  const id = 'world-war-hulk';
  const { issueOrder } = eventReadingOrders[id];
  const items = issueOrder.map((issueId) => ({ issueId, title: `Comic ${issueId}` }));
  const initial = JSON.stringify(items);
  const view = createPreviewView({
    captureFocus: () => null, createIcon: () => null, el: element, elements: () => nodes,
    getState: () => ({ lists: {}, listOrder: [] }), isInLibrary: () => null,
    issueFocusAnchor: (item) => element('a', { text: item.title }),
    loadOrder: async () => ({ id, items }),
    onAdd: () => assert.fail('Presentation must not save'),
    onIssueLoadFailure: ({ error }) => { throw error; },
    presentation: { attributionLine: () => null }, restoreFocus: () => {},
  });
  await view.open({ ...list(id), count: items.length });
  const controls = () => nodes.body.children.find((child) => child.class?.includes('order-select')).children[1];
  const choose = (value) => { const select = controls(); select.value = value; select.onchange(); };
  const rows = () => nodes.body.children.find((child) => child.tag === 'ol').children;
  assert.equal(controls().value, 'issue');
  assert.equal(controls().id, 'event-order-preview');
  choose('book');
  assert.equal(controls().value, 'book');
  assert.deepEqual(rows().filter((row) => row.dataset?.sectionalPosition)
    .map((row) => row.dataset.sectionalPosition), [1, 6, 19, 22, 26, 36]);
  const [, links] = rows().at(-1).children[0].children;
  assert.equal(links.children.length, 33);
  const link = links.children[0].children[0];
  assert.equal(link.href, '#/preview/world-war-hulk?position=2');
  link.onclick({ button: 0, ctrlKey: true, preventDefault: () => assert.fail('modified click intercepted') });
  assert.equal(controls().value, 'book');
  let intercepted = false;
  link.onclick({ button: 0, preventDefault: () => { intercepted = true; } });
  assert.equal(intercepted, true);
  assert.equal(controls().value, 'issue');
  assert.equal(positions.at(-1), '[data-sectional-position="2"] a');
  assert.equal(JSON.stringify(items), initial);
});

test('Future Imperfect cross-references Battleworld #4 without counting a second comic', () => {
  const catalogId = 'secret-wars-2015-event-tie-ins';
  const layout = eventReadingOrders[catalogId];
  const title = 'Secret Wars: Battleworld (2015) #4';
  const items = layout.issueOrder.map((issueId) => ({ issueId, title: issueId === 52489 ? title : `Comic ${issueId}` }));
  const opened = [];
  const rows = eventBookRows(element, layout, items, {
    catalogId, heading: 'h3', groupClass: 'book-group',
    issueRow: (item) => element('li', { issueId: item.issueId }),
    openPosition: (position) => { opened.push(position); return true; },
  });
  const start = rows.findIndex((row) => row.children[0]?.text === 'Future Imperfect');
  const end = rows.findIndex((row) => row.children[0]?.text === 'Spider-Man: Renew Your Vows');
  assert.ok(start >= 0 && end > start);
  const bookRows = rows.slice(start + 1, end);
  assert.equal(bookRows.filter((row) => row.issueId).length, 5);
  assert.equal(rows.filter((row) => row.issueId === 52489).length, 1);
  assert.equal(rows.at(-1).children[0].children[1].children.length, 43);
  const link = bookRows.find((row) => row.children.length)?.children[0];
  assert.equal(link?.children[0], title);
  assert.equal(link.href, '#/preview/secret-wars-2015-event-tie-ins?position=138');
  link.onclick({ button: 0, ctrlKey: true, preventDefault: () => assert.fail('modified click intercepted') });
  assert.deepEqual(opened, []);
  let intercepted = false;
  link.onclick({ button: 0, preventDefault: () => { intercepted = true; } });
  assert.deepEqual(opened, [138]);
  assert.equal(intercepted, true);
});

test('Secret Empire Preview links to the separate Road and preserves both exact book layouts', async (t) => {
  const previous = globalThis.document;
  globalThis.document = { activeElement: null, body: {} };
  t.after(() => { if (previous) globalThis.document = previous; else delete globalThis.document; });
  const read = (file) => JSON.parse(readFileSync(new URL(`../src/data/${file}`, import.meta.url), 'utf8'));
  const { lists } = parseCatalog(read('catalog.json'));
  const event = lists.find(({ id }) => id === 'secret-empire-event');
  const road = lists.find(({ id }) => id === 'road-to-secret-empire');
  assert.ok(event && road);
  const nodes = Object.fromEntries([
    'add', 'secondary', 'body', 'close', 'description', 'dialog', 'heading', 'meta', 'paths', 'source',
  ].map((key) => [key, node()]));
  nodes.body.querySelector = () => null;
  const follows = [];
  const view = createPreviewView({
    captureFocus: () => null, createIcon: () => null, el: element, elements: () => nodes,
    getState: () => ({ lists: {}, listOrder: [] }), isInLibrary: () => null,
    issueFocusAnchor: (item) => element('a', { text: item.title }),
    loadOrder: async (file) => read(file),
    onAdd: () => assert.fail('Preview navigation must not save'),
    onFollowSectional: (id, position) => { follows.push([id, position]); return true; },
    onIssueLoadFailure: ({ error }) => { throw error; },
    presentation: { attributionLine: () => null }, restoreFocus: () => {},
  });
  function all({ children = [] }) {
    return children.filter((child) => child && typeof child === 'object').flatMap((child) => [child, ...all(child)]);
  }
  await view.open(event);
  const link = all(nodes.body).find(({ dataset }) => dataset?.act === 'guide-link');
  assert.ok(link, 'the event must link to the separately addable Road');
  assert.equal(link.href, '#/preview/road-to-secret-empire');
  await link.onclick({ button: 0, ctrlKey: true, preventDefault: () => assert.fail('modified click intercepted') });
  assert.deepEqual(follows, []);
  await link.onclick({ button: 0, currentTarget: link, preventDefault() {} });
  assert.deepEqual(follows, [[road.id, undefined]]);

  for (const [entry, titleCount, positions, linkCount] of [
    [event, 20, [], 85],
    // #1594: Road keeps 36 comics, and both books it expands keep all six of theirs.
    [road, 14, Array.from({ length: 12 }, (_, index) => 9 + index), 24],
  ]) {
    await view.open(entry);
    const book = all(nodes.body).find(({ dataset }) => dataset?.act === 'event-order');
    assert.ok(book, 'real generated issue vector must enable the book view');
    book.value = 'book';
    book.onchange();
    const rows = nodes.body.children.find((child) => child.tag === 'ol').children;
    const titles = rows.filter(({ class: className }) => className === 'preview-group rail-hint');
    assert.equal(titles.length, titleCount);
    assert.deepEqual(rows.flatMap(({ dataset }) => dataset?.sectionalPosition ?? []), positions);
    const links = all({ children: rows }).filter(({ dataset }) => dataset?.act === 'event-position');
    assert.equal(links.length, linkCount);
    assert.deepEqual([...positions, ...links.map(({ dataset }) => dataset.key)].sort((a, b) => a - b),
      Array.from({ length: entry.count }, (_, index) => index + 1));
    if (entry === road) {
      for (const title of ['All-New Captain America: Fear Him', 'Captain America: Steve Rogers Vol. 1: Hail Hydra']) {
        const row = titles.find(({ text }) => text === title);
        assert.ok(row);
        assert.deepEqual(row.children, []);
      }
    }
  }

  // #1594: the issue order says, without a link, where each run of moved comics is read instead.
  await view.open(road);
  const issueRows = nodes.body.children.find((child) => child.tag === 'ol').children;
  const pointers = [];
  issueRows.forEach(({ text, dataset }, index) => {
    if (/^The next comics are in /.test(text ?? '')) {
      const next = issueRows.slice(index).find((row) => row.dataset?.sectionalPosition);
      pointers.push([next.dataset.sectionalPosition, text.slice('The next comics are in '.length, -1)]);
      assert.equal(dataset?.act, undefined);
    }
  });
  const [axis, standoff, civilWarII] = ['AXIS', 'Avengers: Standoff', 'Civil War II'];
  assert.deepEqual(pointers, [
    [2, axis], [2, standoff], [7, axis], [27, standoff],
    [28, standoff], [28, civilWarII], [28, standoff], [28, civilWarII], [28, standoff], [31, civilWarII],
  ]);
});

test('sectional Preview follows the exact part position and retains the current guide on failure', async (t) => {
  const previous = globalThis.document;
  globalThis.document = { activeElement: null, body: {} };
  t.after(() => { if (previous) globalThis.document = previous; else delete globalThis.document; });
  const nodes = Object.fromEntries([
    'add', 'secondary', 'body', 'close', 'description', 'dialog', 'heading', 'meta', 'paths', 'source',
  ].map((key) => [key, node()]));
  const items = [{ issueId: 31, title: 'First' }, { issueId: 32, title: 'Second' }];
  const calls = [];
  nodes.body.querySelector = (selector) => ({ focus: () => calls.push(selector) });
  const view = createPreviewView({
    captureFocus: () => null, createIcon: () => null, el: element, elements: () => nodes,
    getState: () => ({ lists: {}, listOrder: [] }), isInLibrary: () => null,
    issueFocusAnchor: (item) => element('a', { text: item.title }),
    loadOrder: async () => ({ items }),
    onFollowSectional: (id, position) => { calls.push([id, position]); return false; },
    onIssueLoadFailure: ({ error }) => { throw error; },
    presentation: { attributionLine: () => null },
    restoreFocus: () => {},
  });
  const part = {
    ...list('bridge-part-2'), count: 2,
    sectionalPart: {
      issueIds: [31, 32],
      steps: [
        { kind: 'position', localPosition: 1 }, { kind: 'pause', copy: 'pauseReturn' },
        { kind: 'position', localPosition: 2 },
        { kind: 'return-point', title: 'Iron Man', catalogId: 'bridge-part-1', localPosition: 6 },
      ],
    },
  };
  await view.open(part, { position: 2 });
  assert.deepEqual(calls, ['[data-sectional-position="2"] a']);
  const [first, pause, second, resume] = nodes.body.children[0].children;
  assert.equal(first.dataset.sectionalPosition, 1);
  assert.equal(pause.text, SECTIONAL_GUIDE_COPY.pauseReturn);
  assert.equal(second.dataset.sectionalPosition, 2);
  const [returnLink, status] = resume.children;
  assert.equal(returnLink.href, '#/preview/bridge-part-1?position=6');
  await returnLink.onclick({ button: 0, currentTarget: returnLink, preventDefault() {} });
  assert.deepEqual(calls.at(-1), ['bridge-part-1', 6]);
  assert.equal(status.textContent, SECTIONAL_GUIDE_COPY.linkFailed);
  assert.equal(nodes.dialog.open, true);
  await view.open({ ...part, sectionalPart: { ...part.sectionalPart, issueIds: [32, 31] } });
  assert.equal(nodes.body.children[0].text, SECTIONAL_GUIDE_COPY.linkFailed);
});

test('P04 Preview shows the mixed guide universe and its scope without changing the guide', async () => {
  globalThis.document = { activeElement: null, body: {} };
  try {
    const nodes = Object.fromEntries([
      'about', 'add', 'secondary', 'body', 'close', 'description', 'dialog', 'heading', 'meta', 'paths', 'source',
    ].map((key) => [key, node()]));
    const presentation = createCatalogPresentation({
      el: element, hueOf: () => 0, isInLibrary: () => false, paintCoverUrl: () => {},
      shortTitle: (title) => title, onUniverse: () => {},
    });
    const entry = {
      ...list('mixed'),
      universeIds: ['marvel-zombies'],
      universeScopes: {
        'marvel-zombies': { kind: 'related-realities', note: 'Includes stories in other realities.' },
      },
    };
    const before = JSON.stringify(entry);
    const view = createPreviewView({
      captureFocus: () => null, createIcon: () => null, el: element, elements: () => nodes,
      getState: () => ({ lists: {}, listOrder: [] }), isInLibrary: () => null,
      issueFocusAnchor: () => node(), loadOrder: async () => ({ items: [] }),
      onClose: async () => {}, onIssueLoadFailure: ({ error }) => { throw error; },
      presentation, restoreFocus: () => {},
    });
    await view.open(entry);
    const flatten = (value) => typeof value === 'string' ? value
      : value?.text ?? value?.textContent ?? value?.children?.map(flatten).join('') ?? '';
    assert.match(nodes.source.children.map(flatten).join(''), /Marvel Zombies/);
    assert.match(nodes.source.children.map(flatten).join(''), /Spans related realities: Includes stories/);
    assert.equal(nodes.about.hidden, false);
    assert.equal(JSON.stringify(entry), before);
  } finally {
    delete globalThis.document;
  }
});

test('Preview rejects an older issue response after a newer selection opens', async () => {
  globalThis.document = { activeElement: null, body: {} };
  const nodes = {
    about: node(),
    add: node(),
    secondary: node(),
    body: node(),
    close: node(),
    description: node(),
    dialog: node(),
    heading: node(),
    meta: node(),
    paths: node(),
    source: node(),
  };
  const pending = new Map();
  const focused = [];
  const state = { lists: {}, listOrder: [] };
  const view = createPreviewView({
    captureFocus: () => null, createIcon: () => null,
    el: element,
    elements: () => nodes,
    getState: () => state,
    isInLibrary: () => null,
    issueFocusAnchor: (issue) => {
      focused.push(issue.issueId);
      return node();
    },
    loadOrder: (file) => new Promise((resolve) => pending.set(file, resolve)),
    onAdd: async () => null,
    onClose: async () => {},
    onIssueLoadFailure: async () => {},
    onOpen: () => {},
    presentation: {
      attributionLine: (entry) => node({ textContent: `Source of ${entry.id}` }),
      markOwnedPaths: () => {},
      pathChooser: () => node(),
    },
    restoreFocus: () => {},
  });

  const first = view.open({ ...list('one'), file: 'one.json' });
  assert.equal(nodes.about.open, false);
  nodes.about.open = true;
  const second = view.open({ ...list('two'), file: 'two.json' });
  assert.equal(nodes.about.open, false, 'each Preview arrival resets expansion');
  pending.get('two.json')({ items: [{ issueId: 2, title: 'Two' }] });
  await second;
  pending.get('one.json')({ items: [{ issueId: 1, title: 'One' }] });
  await first;

  assert.deepEqual(focused, [2]);
  assert.equal(nodes.heading.textContent, 'List two');
  assert.equal(nodes.source.children[0].textContent, 'Source of two');
});

test('Preview puts its visit button outside About on every list, and hides a genuinely empty About', async () => {
  const nodes = Object.fromEntries([
    'about', 'add', 'secondary', 'body', 'close', 'description', 'dialog', 'heading', 'meta', 'paths', 'source', 'visit',
  ].map((key) => [key, node()]));
  const view = createPreviewView({
    captureFocus: () => null, createIcon: () => null, el: element, elements: () => nodes,
    getState: () => ({ lists: {}, listOrder: [] }), isInLibrary: () => null,
    issueFocusAnchor: () => node(), loadOrder: async () => ({ items: [] }),
    onClose: async () => {}, onIssueLoadFailure: ({ error }) => { throw error; },
    presentation: { attributionLine: (entry) => (entry.source ? element('p', { textContent: 'Credit' }) : null) },
    restoreFocus: () => {},
  });
  await view.open({ ...list('source-only'), source: 'https://comicbookreadingorders.com/guide/' });
  assert.equal(nodes.about.hidden, false);
  assert.equal(nodes.description.hidden, true);
  assert.equal(nodes.source.children.length, 1, 'About holds the credit line, not the button');
  assert.equal(nodes.visit.children[0].href, 'https://comicbookreadingorders.com/guide/');
  assert.equal(nodes.visit.children[0].children.join(''), 'Visit Comic Book Reading Orders');
  nodes.about.open = false;
  view.syncAdd();
  assert.equal(nodes.about.open, false);
  await view.open({ ...list('story-only'), description: 'A story without a source.' });
  assert.equal(nodes.description.hidden, false);
  assert.equal(nodes.about.hidden, true);
  await view.open(list('empty'));
  assert.equal(nodes.about.hidden, true);
  assert.equal(nodes.source.children.length, 0);
  assert.equal(nodes.visit.children.length, 0, 'a list with no outside website shows no Visit button');
  assert.equal(nodes.visit.hidden, true);
});

test('Preview separates individual issues after an edition without changing original order', async () => {
  const nodes = {
    add: node(),
    secondary: node(),
    body: node(),
    close: node(),
    description: node(),
    dialog: node(),
    heading: node(),
    meta: node(),
    paths: node(),
    source: node(),
  };
  const items = [
    { issueId: 1, title: 'First individual issue' },
    { issueId: 2, title: 'First collected issue', collectedIn: 'Edition One' },
    { issueId: 3, title: 'Later individual issue' },
    { issueId: 4, title: 'Later collected issue', collectedIn: 'Edition One' },
  ];
  let requestedItems = items;
  const focused = [];
  const state = { lists: {}, listOrder: [] };
  const view = createPreviewView({
    captureFocus: () => null, createIcon: () => null,
    el: element,
    elements: () => nodes,
    getState: () => state,
    isInLibrary: () => null,
    issueFocusAnchor: (entry) => {
      focused.push(entry.issueId);
      return node();
    },
    loadOrder: async () => ({ items: requestedItems }),
    onAdd: async () => null,
    onClose: async () => {},
    onIssueLoadFailure: async (failure) => { throw failure.error; },
    onOpen: () => {},
    presentation: {
      attributionLine: () => null,
      markOwnedPaths: () => {},
      pathChooser: () => node(),
    },
    restoreFocus: () => {},
  });

  await view.open({ ...list('mixed'), count: 4, file: 'mixed.json' });

  const rows = nodes.body.children[0].children;
  assert.deepEqual(rows.filter((entry) => entry.class === 'preview-group')
    .map((entry) => entry.children[0].text),
  ['Edition One', 'Individual comics', 'Edition One']);
  assert.deepEqual(focused, [1, 2, 3, 4]);
  assert.notEqual(rows[0].class, 'preview-group', 'leading individual issues keep their existing presentation');
  assert.deepEqual(items.map((entry) => entry.collectedIn ?? null),
    [null, 'Edition One', null, 'Edition One']);

  requestedItems = items.map(({ issueId, title }) => ({ issueId, title }));
  await view.open({ ...list('individual'), count: 4, file: 'individual.json' });
  assert.equal(nodes.body.children[0].children
    .filter((entry) => entry.class === 'preview-group').length, 0);

  requestedItems = items.map((entry) => ({ ...entry, collectedIn: 'Edition One' }));
  await view.open({ ...list('collected'), count: 4, file: 'collected.json' });
  assert.deepEqual(nodes.body.children[0].children
    .filter((entry) => entry.class === 'preview-group')
    .map((entry) => entry.children[0].text), ['Edition One']);
});

test('Preview keeps interior padding open, and after an add makes Open list the next step and keeps its success', async () => {
  globalThis.document = { activeElement: null, body: {} };
  const realSetTimeout = globalThis.setTimeout;
  try {
    const nodes = Object.fromEntries([
      'add', 'secondary', 'body', 'close', 'description', 'dialog', 'heading', 'meta', 'paths', 'source',
    ].map((key) => [key, node()]));
    nodes.dialog.getBoundingClientRect = () => ({ left: 10, top: 20, right: 110, bottom: 120 });
    let saved = false;
    let opened = 0;
    const state = { lists: {}, listOrder: [] };
    const view = createPreviewView({
      captureFocus: () => null, createIcon: () => null, el: element, elements: () => nodes, getState: () => state,
      isInLibrary: () => saved ? { id: 'saved', itemIds: [1, 2, 3] } : null,
      issueFocusAnchor: () => node(), loadOrder: async () => ({ items: [] }),
      onAdd: async () => { saved = true; return 'saved'; },
      onClose: async () => {}, onIssueLoadFailure: async (failure) => { throw failure.error; },
      onOpen: () => { opened += 1; },
      presentation: { attributionLine: () => null }, restoreFocus: () => {},
    });
    view.wire();
    await view.open(list('one'));
    nodes.dialog.listeners.click({ target: nodes.dialog, clientX: 11, clientY: 21 });
    assert.equal(nodes.dialog.open, true);
    // UX-12 (#830): the success line used to give way to "In library" after 1.5s, while it was read.
    const timers = [];
    globalThis.setTimeout = (...args) => { timers.push(args); return 0; };
    await nodes.add.children[0].onclick({ currentTarget: nodes.add.children[0] });
    globalThis.setTimeout = realSetTimeout;
    assert.equal(timers.length, 0, 'nothing is scheduled to replace the success line');
    assert.equal(nodes.add.children[0].children[0], 'Open list');
    assert.equal(nodes.add.children[0].tag, 'a');
    assert.equal(nodes.add.children[0].class, 'btn', 'Open list is the primary action');
    assert.equal(nodes.add.children[0].href, '#/read/saved');
    nodes.add.children[0].onclick({ button: 0, ctrlKey: true, preventDefault() { assert.fail('native default intercepted'); } });
    assert.equal(opened, 0);
    assert.match(nodes.add.children[0]['aria-label'], /^Open list: List one$/);
    assert.equal(nodes.secondary.children[0].text, 'Added to your Library: 3 comics.');
    assert.equal(nodes.secondary.children[0].role, 'status', 'the page announcer is behind the modal, so the dialog says it');
    view.syncAdd();
    assert.equal(nodes.secondary.children[0].text, 'Added to your Library: 3 comics.', 'a repaint keeps the success line');
    nodes.add.children[0].onclick();
    assert.equal(opened, 1);
    nodes.dialog.listeners.click({ target: nodes.dialog, clientX: 9, clientY: 21 });
    assert.equal(nodes.dialog.open, false);
    view.invalidate();
  } finally {
    globalThis.setTimeout = realSetTimeout;
    delete globalThis.document;
  }
});

// #830: Preview's foot is held in view while its list scrolls, so it holds the actions only. The offline
// status reads just above them, with the list, and is still announced as it changes.
test('Preview puts its offline status above the held actions, not among them', async () => {
  globalThis.document = { activeElement: null, body: {} };
  try {
    const nodes = Object.fromEntries([
      'add', 'secondary', 'body', 'close', 'description', 'dialog', 'heading', 'meta', 'offline', 'offlineStatus', 'paths', 'source',
    ].map((key) => [key, node()]));
    const withAttributes = (tag, props, children) => ({
      ...element(tag, props, children),
      setAttribute(name, value) { this[name] = value; },
    });
    const view = createPreviewView({
      captureFocus: () => null, createIcon: () => null, el: withAttributes, elements: () => nodes, getState: () => ({ lists: {}, listOrder: [] }),
      isInLibrary: () => null, issueFocusAnchor: () => node(), loadOrder: async () => ({ items: [] }),
      onAdd: async () => null, onClose: async () => {}, onIssueLoadFailure: async (failure) => { throw failure.error; },
      onOpen: () => {}, presentation: { attributionLine: () => null }, restoreFocus: () => {},
    });
    await view.open(list('one'));
    assert.deepEqual(nodes.offline.children.map((child) => child.tag), ['button', 'button']);
    assert.equal(nodes.offline.children[0].dataset.act, 'offline');
    assert.equal(nodes.offlineStatus.children.length, 1);
    const [status] = nodes.offlineStatus.children;
    assert.equal(status.role, 'status');
    assert.equal(status['aria-live'], 'polite');
    assert.equal(status.textContent, 'Offline preparation is not available in this browser.');
    view.invalidate();

    const iosNodes = Object.fromEntries([
      'add', 'secondary', 'body', 'close', 'description', 'dialog', 'heading', 'meta', 'offline', 'offlineStatus', 'paths', 'source',
    ].map((key) => [key, node()]));
    const iosView = createPreviewView({
      isIos: true,
      captureFocus: () => null, createIcon: () => null, el: withAttributes, elements: () => iosNodes,
      getState: () => ({ lists: {}, listOrder: [] }),
      isInLibrary: () => null, issueFocusAnchor: () => node(), loadOrder: async () => ({ items: [] }),
      onAdd: async () => null, onClose: async () => {}, onIssueLoadFailure: async (failure) => { throw failure.error; },
      offlineContent: { readiness: async () => ({ state: 'unsupported', error: 'This browser does not support offline app storage.' }) },
      onOpen: () => {}, presentation: { attributionLine: () => null }, restoreFocus: () => {},
    });
    await iosView.open(list('two'));
    assert.equal(iosNodes.offlineStatus.children[0].textContent, 'Offline preparation is not available in this app.');
    iosView.invalidate();
  } finally {
    delete globalThis.document;
  }
});

test('Preview rows show a decorative cover, a Read mark only on read comics and a read summary only once one is read', async (t) => {
  const previous = globalThis.document;
  globalThis.document = { activeElement: null, body: {} };
  t.after(() => { if (previous) globalThis.document = previous; else delete globalThis.document; });
  const items = [
    { issueId: 1, title: 'Comic 1' }, { issueId: 2, title: 'Comic 2' },
    { issueId: 3, title: 'Comic 3' }, { issueId: 2, title: 'Comic 2' },
  ];
  const painted = [];
  let state = { lists: {}, listOrder: [], read: {} };
  const nodes = Object.fromEntries([
    'add', 'secondary', 'body', 'close', 'description', 'dialog', 'heading', 'meta', 'paths', 'source',
  ].map((key) => [key, node()]));
  nodes.body.querySelector = () => null;
  const view = createPreviewView({
    captureFocus: () => null, createIcon: () => null, el: element, elements: () => nodes,
    getState: () => state, isInLibrary: () => null,
    issueFocusAnchor: (item, { children }) => element('a', { class: 'preview-issue-link' }, [children]),
    loadOrder: async () => ({ id: 'house-of-m', items }),
    onAdd: () => assert.fail('Preview must not save'),
    onIssueLoadFailure: ({ error }) => { throw error; },
    paintCover: (img, fallback, item, variant) => painted.push([img, fallback, item.issueId, variant]),
    presentation: { attributionLine: () => null }, restoreFocus: () => {},
  });
  const all = ({ children = [] }) => children
    .filter((child) => child && typeof child === 'object').flatMap((child) => [child, ...all(child)]);
  const text = (n) => (typeof n === 'string' ? n : (n.text ?? '') + (n.children ?? []).map(text).join(''));
  const rows = () => nodes.body.children.find((child) => child.tag === 'ol').children;
  const summary = () => nodes.body.children.find((child) => child.class === 'preview-read-summary');

  await view.open({ ...list('house-of-m'), count: items.length });
  assert.equal(summary(), undefined, 'no summary before anything is read');
  assert.equal(rows().length, 4);
  for (const row of rows()) {
    assert.equal(all(row).filter((child) => child.tag === 'a').length, 1, 'one keyboard stop per row');
    const cover = all(row).find((child) => child.class === 'preview-cov');
    assert.equal(cover['aria-hidden'], true, 'the cover is decorative');
    assert.equal(all(cover).find((child) => child.tag === 'img').alt, '');
    assert.equal(all(row).some((child) => child.class === 'preview-read'), false, 'an unread comic has no mark');
  }
  assert.deepEqual(painted.map(([, , id, variant]) => [id, variant]),
    items.map(({ issueId }) => [issueId, 'portrait_incredible']));

  state = { ...state, read: { 2: '2026-12-01T00:00:00.000Z' } };
  await view.open({ ...list('house-of-m'), count: items.length });
  assert.equal(text(summary()), '2 of 4 read');
  const marked = rows().map((row) => all(row).find((child) => child.class === 'preview-read'));
  assert.deepEqual(marked.map(Boolean), [false, true, false, true], 'a repeat shows the same read state');
  const [check, label] = marked[1].children;
  assert.equal(check['aria-hidden'], true);
  assert.equal(text(check), '\u2713');
  assert.equal(label, ' Read');
});
