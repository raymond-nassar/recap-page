import test from 'node:test';
import assert from 'node:assert/strict';
import { createReadingOrderSwitch } from '../src/js/views/reading-order-switch.js';
import { bookOrderOf, bookSectionsOf, currentReadingOrder, READING_ORDER_CHOICES } from '../src/js/lib/readingOrderChoices.js';
import { readingOrderArrangement } from '../src/js/lib/listCorrection.js';

const [choice] = READING_ORDER_CHOICES;
const settle = () => new Promise((resolve) => setImmediate(resolve));

function node(id, extra = {}) {
  return {
    id, hidden: false, disabled: false, textContent: '', attributes: {}, events: {}, dataset: {}, ...extra,
    setAttribute(name, value) { this.attributes[name] = value; },
    getAttribute(name) { return this.attributes[name] ?? null; },
    addEventListener(name, callback) { this.events[name] = callback; },
    contains(other) { return other === this || (this.children ?? []).includes(other); },
    focus() { globalThis.document.activeElement = this; },
    click() { this.events.click?.(); },
    pick(value) { this.value = value; this.events.change?.(); },
  };
}

function fixture({ read = [], itemIds = choice.issueOrder, catalogId = choice.catalogId, answer = true, save, log } = {}) {
  const select = node('reading-order-select', { value: 'issue' });
  const nodes = {
    'reading-order': node('reading-order', { children: [select] }),
    'reading-order-select': select,
    'reading-order-hint': node('reading-order-hint'),
    'reading-order-status': node('reading-order-status'),
    'order-name': node('order-name'),
  };
  globalThis.document = { activeElement: null };
  const issues = Object.fromEntries(choice.issueOrder.map((id) => [id, { issueId: id, title: `Comic ${id}` }]));
  let state = {
    lists: { wotr: { id: 'wotr', catalogId, itemIds: [...itemIds], collectedIn: {}, deferredIssueIds: [] } },
    issues, read: Object.fromEntries(read.map((id) => [id, 1])), notes: {}, ratings: {},
  };
  let writable = true;
  let questions = [];
  let respond = () => answer;
  const saves = [];
  const view = createReadingOrderSwitch({
    $: (selector) => nodes[selector.replace(/^#/, '')],
    getState: () => state, activeListId: () => 'wotr', isCurrent: () => true,
    canSave: () => writable, getDatasetEpoch: () => 0, log,
    askConfirm: async (options) => { questions.push(options); return respond(options); },
    saveSwitch: (id, signature, order) => {
      saves.push({ id, signature, order });
      if (save) return save();
      const list = state.lists[id];
      state = { ...state, lists: { ...state.lists, [id]: readingOrderArrangement(list, choice, order) } };
      view.render();
      return { ok: true, changed: true };
    },
  });
  view.wire();
  view.render();
  return {
    nodes, view, saves, questions: () => questions,
    state: () => state, setState: (next) => { state = next; view.render(); },
    setWritable: (value) => { writable = value; view.render(); },
    respondWith: (fn) => { respond = fn; questions = []; },
  };
}

test('the switch shows only on a list with both orders and marks the order the list is in', () => {
  try {
    const plain = fixture({ catalogId: 'house-of-m' });
    assert.equal(plain.nodes['reading-order'].hidden, true);
    const f = fixture();
    assert.equal(f.nodes['reading-order'].hidden, false);
    assert.equal(f.nodes['reading-order-select'].value, 'issue');
    assert.equal(f.nodes['reading-order-hint'].textContent,
      'Every comic in the order it happens in the story. Switching keeps everything you have read, your notes and your ratings.');
    f.setWritable(false);
    assert.equal(f.nodes['reading-order-select'].disabled, true);
  } finally { delete globalThis.document; }
});

test('a valid sectional order leaves the issue view usable without offering a two-way switch', async () => {
  const { unbooked, ...base } = choice;
  const split = {
    ...base, catalogId: 'sectional-switch-test',
    bookSteps: base.books.map(({ name }) => ({ book: name })),
    issueOrderOnly: base.issueOrder.filter((id) => unbooked.includes(id)),
  };
  READING_ORDER_CHOICES.push(split);
  try {
    assert.equal(bookSectionsOf(split).issueOrderOnly.length, unbooked.length);
    assert.equal(currentReadingOrder({ itemIds: split.issueOrder }, split), null);
    const f = fixture({ catalogId: split.catalogId, itemIds: split.issueOrder });
    assert.equal(f.nodes['reading-order'].hidden, true);
    f.nodes['reading-order-select'].focus();
    f.view.render();
    assert.equal(globalThis.document.activeElement, f.nodes['order-name']);
    f.nodes['reading-order-select'].pick('book');
    f.nodes['reading-order-select'].pick('issue');
    await settle();
    assert.equal(f.questions().length, 0);
    assert.equal(f.saves.length, 0);
    assert.deepEqual(f.state().lists.wotr.itemIds, split.issueOrder);
    assert.throws(() => bookOrderOf(split), /no single book order/);
    for (const invalid of [
      { ...split, issueOrder: [...split.issueOrder, split.issueOrder[0]] },
      { ...split, issueOrderOnly: split.issueOrderOnly.slice(1) },
      { ...split, issueOrderOnly: [...split.issueOrderOnly].reverse() },
      { ...base, issueOrderOnly: [] },
    ]) {
      assert.throws(() => currentReadingOrder({ itemIds: [split.issueOrder[0]] }, invalid), Error);
    }
  } finally {
    READING_ORDER_CHOICES.splice(READING_ORDER_CHOICES.indexOf(split), 1);
    delete globalThis.document;
  }
});

test('a switch that leaves the next comic in place saves without asking', async () => {
  try {
    const f = fixture({ read: choice.issueOrder.filter((id) => id !== 71271) });
    f.nodes['reading-order-select'].pick('book');
    await settle();
    assert.equal(f.questions().length, 0);
    assert.deepEqual(f.saves.map(({ order }) => order), ['book']);
    assert.deepEqual(f.state().lists.wotr.itemIds, bookOrderOf(choice));
    assert.equal(f.nodes['reading-order-select'].value, 'book');
    assert.equal(f.nodes['reading-order-status'].textContent, 'Your list is now book by book.');
  } finally { delete globalThis.document; }
});

test('a switch that moves the next comic asks first, and saves nothing when declined', async () => {
  try {
    const f = fixture({ answer: false });
    f.nodes['reading-order-select'].pick('book');
    await settle();
    assert.equal(f.questions().length, 1);
    assert.equal(f.questions()[0].title, 'Switch to book by book?');
    assert.equal(f.questions()[0].body,
      'Your next comic changes from Comic 69970 to Comic 71271. Switching keeps everything you have read, your notes and your ratings.');
    assert.equal(f.saves.length, 0);
    assert.deepEqual(f.state().lists.wotr.itemIds, choice.issueOrder);
  } finally { delete globalThis.document; }
});

test('a list the reader arranged themselves asks before it is put back in order', async () => {
  try {
    const ids = [...choice.issueOrder];
    [ids[3], ids[4]] = [ids[4], ids[3]];
    const f = fixture({ itemIds: ids, read: choice.issueOrder.filter((id) => id !== 69970) });
    assert.equal(f.nodes['reading-order-select'].value, 'custom');
    f.nodes['reading-order-select'].pick('issue');
    await settle();
    assert.match(f.questions()[0].body, /^You arranged this list yourself\. Switching puts every comic in issue by issue order\./);
    assert.deepEqual(f.state().lists.wotr.itemIds, choice.issueOrder);
  } finally { delete globalThis.document; }
});

test('a list that changes while the question is open is not switched', async () => {
  try {
    const f = fixture();
    let release;
    f.respondWith(() => new Promise((resolve) => { release = resolve; }));
    f.nodes['reading-order-select'].pick('book');
    await settle();
    const list = f.state().lists.wotr;
    f.setState({ ...f.state(), lists: { wotr: { ...list, itemIds: list.itemIds.slice(1) } } });
    release(true);
    await settle();
    assert.equal(f.saves.length, 0);
    assert.equal(f.nodes['reading-order-status'].textContent, 'Your list changed. Choose the order again.');
  } finally { delete globalThis.document; }
});

test('a failed save shows its plain message, keeps the detail off the screen, and leaves the list as it was', async () => {
  try {
    const logged = [];
    const f = fixture({
      read: choice.issueOrder.filter((id) => id !== 71271),
      save: () => ({ ok: false, error: 'The update could not be verified (read unavailable).', reason: 'paused' }),
      log: (...args) => logged.push(args),
    });
    f.nodes['reading-order-select'].pick('book');
    await settle();
    assert.equal(f.saves.length, 1);
    assert.equal(f.nodes['reading-order-status'].textContent,
      'Saving has stopped to keep your reading safe. Close and reopen the app to check your list.');
    assert.equal(f.nodes['reading-order-select'].value, 'issue');
    assert.deepEqual(logged, [['Recap Page did not switch the reading order:', 'The update could not be verified (read unavailable).']]);
  } finally { delete globalThis.document; }
});

test('a save result with no plain message of its own falls back to saying nothing changed', async () => {
  try {
    const f = fixture({
      read: choice.issueOrder.filter((id) => id !== 71271),
      save: () => ({ ok: false, error: 'The list was not changed (render failed).', reason: 'not-changed' }),
      log: () => {},
    });
    f.nodes['reading-order-select'].pick('book');
    await settle();
    assert.equal(f.nodes['reading-order-status'].textContent, 'The order could not be changed. Your list is just as it was.');
  } finally { delete globalThis.document; }
});

test('a save that fails outright asks the reader to reopen the app, without the technical detail', async () => {
  try {
    const logged = [];
    const f = fixture({
      read: choice.issueOrder.filter((id) => id !== 71271),
      save: () => { throw new Error('storage exploded'); },
      log: (...args) => logged.push(args),
    });
    f.nodes['reading-order-select'].pick('book');
    await settle();
    assert.equal(f.nodes['reading-order-status'].textContent,
      'We could not confirm the new order was saved. Close and reopen the app to check your list.');
    assert.equal(logged.length, 1);
    assert.equal(logged[0][1].message, 'storage exploded');
  } finally { delete globalThis.document; }
});

test('the order picker shows the pick while the question is open and goes back to the saved order on a refusal', async () => {
  try {
    const f = fixture();
    let release;
    f.respondWith(() => new Promise((resolve) => { release = resolve; }));
    f.nodes['reading-order-select'].pick('book');
    await settle();
    assert.equal(f.nodes['reading-order-select'].value, 'book');
    assert.equal(f.nodes['reading-order-select'].attributes['aria-disabled'], 'true');
    release(false);
    await settle();
    assert.equal(f.saves.length, 0);
    assert.equal(f.nodes['reading-order-select'].value, 'issue');
    assert.equal(f.nodes['reading-order-select'].attributes['aria-disabled'], 'false');
  } finally { delete globalThis.document; }
});

// Owner wording (2026-12-07): the hidden option shown for a hand-arranged list reads "Your order".
test('the reading order menu names a hand-arranged list Your order', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../src/index.html', import.meta.url), 'utf8');
  assert.match(html, /<option value="custom" disabled hidden>Your order<\/option>/);
});
