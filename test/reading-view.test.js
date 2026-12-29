import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createEmptyState,
  createList,
  addIssuesToList,
  markRead,
  setActive,
  setIssueNote,
  setListNote,
  renameList, moveItem, removeFromList, setOverride, upsertIssue, exportBackup,
  setDeferred, isDeferred, listReadingProgress, deleteList, upNext,
} from '../src/js/lib/model.js';
import { Store, KEY } from '../src/js/storage.js';
import { viewerKey } from '../src/js/lib/marvelComicsAppUrl.js';
import { DEFAULT_FILTER, READING_FILTERS } from '../src/js/lib/readingFilters.js';
import { isLaunchable } from '../src/js/reader.js';
import { eventReadingOrders, retainedEventReadingOrders } from '../src/data/eventReadingOrders.js';
import { parseRoute } from '../src/js/lib/route.js';
import { createCatalogPresentation, PROJECT_HOME } from '../src/js/views/shared/catalog-presentation.js';
import {
  createReadingView,
  commitRows,
  rowCacheKey,
  detailsState,
  detailsHint,
  DETAILS_BADGE,
  DONE_RESULT_MS,
} from '../src/js/views/reading.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
beforeEach((t) => t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 10, 1, 12) }));

function classList(value = '') {
  const names = new Set(value.split(/\s+/).filter(Boolean));
  return {
    contains: (name) => names.has(name),
    toggle(name, force) {
      if (force ?? !names.has(name)) names.add(name);
      else names.delete(name);
    },
    toString: () => [...names].join(' '),
  };
}

function attach(parent, child) {
  if (child && typeof child === 'object') child.parentNode = parent;
  return child;
}

function walk(root, visit) {
  if (!root || typeof root !== 'object') return;
  visit(root);
  for (const child of root.childNodes ?? []) walk(child, visit);
}

function openRowActions(h, id) {
  walk(h.nodes.rows, (node) => {
    if (node.dataset?.act === 'more' && (id == null || Number(node.dataset.key) === id)
      && node.getAttribute('aria-expanded') !== 'true') node.fire('click');
  });
}

function queryAll(root, selector) {
  const found = [];
  walk(root, (node) => {
    if (selector === 'summary' && node.tag === 'summary') found.push(node);
    if (selector === 'a' && node.tag === 'a') found.push(node);
    if (selector === '#reading-filters' && node.id === 'reading-filters') found.push(node);
    if (selector === '.order-strip' && node.className.split(/\s+/).includes('order-strip')) found.push(node);
    if (selector === '.row-actions' && node.classList.contains('row-actions')) found.push(node);
    if (selector === '.row-reading-options-toggle' && node.classList.contains('row-reading-options-toggle')) found.push(node);
    if (selector === 'input[name="filter"]' && node.tag === 'input' && node.name === 'filter') found.push(node);
    if (selector === '[data-act="read"]' && node.dataset?.act === 'read') found.push(node);
    if (selector === '.rg-done' && node.classList?.contains('rg-done')) found.push(node);
    if (selector === '.row-focus-title' && node.classList?.contains('row-focus-title')) found.push(node);
  });
  return found;
}

function queryOne(root, selector) {
  return queryAll(root, selector)[0] ?? null;
}

function node(props = {}, children = []) {
  const result = {
    attributes: {},
    childNodes: [],
    className: props.class ?? '',
    classList: classList(props.class ?? ''),
    dataset: { ...(props.dataset ?? {}) },
    disabled: props.disabled ?? false,
    hidden: props.hidden ?? false,
    id: props.id,
    isConnected: true,
    listeners: {},
    name: props.name,
    open: props.open ?? false,
    parentNode: null,
    get firstChild() { return this.childNodes[0] ?? null; },
    get nextElementSibling() {
      if (!this.parentNode) return null;
      const siblings = this.parentNode.childNodes;
      return siblings[siblings.indexOf(this) + 1] ?? null;
    },
    get previousElementSibling() {
      if (!this.parentNode) return null;
      const siblings = this.parentNode.childNodes;
      return siblings[siblings.indexOf(this) - 1] ?? null;
    },
    role: props.role,
    style: { setProperty(name, value) { this[name] = value; } },
    tag: props.tag ?? 'div',
    textContent: props.text ?? '',
    type: props.type,
    value: props.value ?? '',
    checked: props.checked ?? false,
    addEventListener(name, listener) {
      this.listeners[name] ??= [];
      this.listeners[name].push(listener);
    },
    append(...next) {
      for (const child of next.flat()) {
        if (child?.parentNode) {
          if (child.contains?.(globalThis.document?.activeElement)) globalThis.document.activeElement = null;
          const previous = child.parentNode.childNodes.indexOf(child);
          if (previous !== -1) child.parentNode.childNodes.splice(previous, 1);
        }
        this.childNodes.push(attach(this, child));
      }
    },
    // Done's result is placed beside a static anchor and replaced where it stands, so the stub
    // needs both sibling operations, and connection follows the node in and out of a parent.
    after(...next) {
      const parent = this.parentNode;
      if (!parent) return;
      for (const [offset, child] of next.entries()) {
        if (child?.parentNode && child.contains?.(globalThis.document?.activeElement)) globalThis.document.activeElement = null;
        child.parentNode?.childNodes.splice(child.parentNode.childNodes.indexOf(child), 1);
        parent.childNodes.splice(parent.childNodes.indexOf(this) + 1 + offset, 0, attach(parent, child));
        child.isConnected = true;
      }
    },
    before(...next) {
      const parent = this.parentNode;
      if (!parent) return;
      for (const child of next) {
        if (child?.parentNode && child.contains?.(globalThis.document?.activeElement)) globalThis.document.activeElement = null;
        child.parentNode?.childNodes.splice(child.parentNode.childNodes.indexOf(child), 1);
        parent.childNodes.splice(parent.childNodes.indexOf(this), 0, attach(parent, child));
        child.isConnected = true;
      }
    },
    replaceWith(next) {
      const parent = this.parentNode;
      if (!parent) return;
      parent.childNodes.splice(parent.childNodes.indexOf(this), 1, attach(parent, next));
      next.isConnected = true;
      this.parentNode = null;
      this.isConnected = false;
    },
    contains(target) {
      if (target === this) return true;
      return this.childNodes.some((child) => child?.contains?.(target));
    },
    fire(name, event = {}) {
      const [listener] = this.listeners[name] ?? [];
      if (!listener) return undefined;
      return listener(event);
    },
    // #874: the Web Animations call a milestone's moment makes, recorded rather than played.
    animations: [],
    animate(keyframes, options) {
      const animation = { keyframes, options };
      this.animations.push(animation);
      return animation;
    },
    focus(options) {
      if (globalThis.document) globalThis.document.activeElement = this;
      this.focused = options ?? true;
    },
    getAttribute(name) { return this.attributes[name]; },
    // A hidden ancestor hides its descendants, which is what lets the result tell an end state
    // that has been replaced by the hero from one still on screen.
    getClientRects() {
      for (let at = this; at; at = at.parentNode) if (at.hidden) return [];
      return [{}];
    },
    scrollIntoView(options) { this.scrolled = options; },
    insertBefore(next, ref) {
      const child = attach(this, next);
      const existing = this.childNodes.indexOf(child);
      if (existing !== -1) this.childNodes.splice(existing, 1);
      const at = ref == null ? this.childNodes.length : this.childNodes.indexOf(ref);
      this.childNodes.splice(at === -1 ? this.childNodes.length : at, 0, child);
      return child;
    },
    querySelector(selector) { return queryOne(this, selector); },
    querySelectorAll(selector) { return queryAll(this, selector); },
    remove() {
      if (!this.parentNode) return;
      const at = this.parentNode.childNodes.indexOf(this);
      if (at !== -1) this.parentNode.childNodes.splice(at, 1);
      this.parentNode = null;
      this.isConnected = false;
    },
    removeAttribute(name) {
      delete this.attributes[name];
      delete this[name];
    },
    replaceChildren(...next) {
      this.childNodes = [];
      this.append(...next);
    },
    setAttribute(name, value) {
      this.attributes[name] = value;
      if (name === 'class') {
        this.className = value;
        this.classList = classList(value);
      }
    },
    toggleAttribute(name, force) {
      const present = force === undefined ? !Object.hasOwn(this.attributes, name) : Boolean(force);
      if (present) this.setAttribute(name, '');
      else this.removeAttribute(name);
      return present;
    },
  };
  for (const [name, value] of Object.entries(props)) {
    if (name.startsWith('aria-')) result.attributes[name] = value;
  }
  result.append(...children);
  return result;
}

function element(tag, props = {}, children = []) {
  const out = node({ tag, ...props }, []);
  for (const [name, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (name === 'onclick') out.addEventListener('click', value);
    else if (name === 'style') {
      for (const [styleName, styleValue] of Object.entries(value)) out.style.setProperty(styleName, styleValue);
    } else if (!['class', 'dataset', 'hidden', 'id', 'name', 'open', 'role', 'tag', 'text', 'type', 'value', 'checked'].includes(name) && !name.startsWith('aria-')) {
      out[name] = value;
    }
  }
  out.append(...[].concat(children));
  return out;
}

function issue(issueId, title, extra = {}) {
  return {
    issueId,
    title,
    number: String(issueId),
    onSale: '2025-01-01',
    seriesName: 'Series (2025)',
    source: 'curated',
    hydrated: true,
    ...extra,
  };
}

test('saved event book view opens the exact linked comic without saving or changing progress', () => {
  const catalogId = 'secret-wars-2015-event-tie-ins';
  const { issueOrder, linked } = eventReadingOrders[catalogId];
  const targetId = issueOrder[linked[0] - 1];
  let state = createList(createEmptyState(), { id: 'event', name: 'Secret Wars', catalogId });
  state = addIssuesToList(state, 'event', issueOrder.map((id) => issue(id, `Comic ${id}`)), {}).state;
  state = setActive(markRead(state, targetId, true), 'event');
  const h = harness({ state, settings: { covers: true, filter: 'unread' } });
  try {
    h.view.wire();
    h.nodes.full.open = true;
    h.view.render();
    const find = (predicate) => {
      let found;
      walk(h.nodes.rows, (entry) => { if (!found && predicate(entry)) found = entry; });
      return found;
    };
    const book = find((entry) => entry.dataset?.act === 'event-order');
    assert.ok(book, 'exact saved issue order has a book presentation');
    assert.deepEqual(book.childNodes.map((option) => [option.value, option.textContent]),
      [['issue', 'Issue by issue'], ['book', 'Book by book']]);
    assert.equal(find((entry) => entry.dataset?.issueId === String(targetId)), undefined);
    book.value = 'book';
    book.onchange();
    const positions = [];
    walk(h.nodes.rows, (entry) => { if (entry.dataset?.act === 'event-position') positions.push(entry); });
    const [reference, ...links] = positions;
    assert.equal(reference.dataset.key, 138);
    assert.equal(links.length, 43);
    assert.deepEqual(links.map((entry) => entry.dataset.key), linked);
    links[0].fire('click', { button: 0, preventDefault() {} });
    assert.equal(globalThis.document.activeElement.dataset.issueId, String(targetId));
    const again = find((entry) => entry.dataset?.act === 'event-order');
    again.value = 'book';
    again.onchange();
    find((entry) => entry.dataset?.act === 'event-position' && entry.dataset.key === 138)
      .fire('click', { button: 0, preventDefault() {} });
    assert.equal(globalThis.document.activeElement.dataset.issueId, '52489');
    assert.equal(h.state(), state);
    assert.equal(h.calls.saveSettings, 0);
    h.view.setFilter('read');
    h.view.setFilter('unread');
    assert.equal(find((entry) => entry.dataset?.issueId === String(targetId)), undefined);
  } finally {
    h.restore();
  }
});

test('a Road to Secret Empire copy saved before or after #1594 keeps its book view', () => {
  const catalogId = 'road-to-secret-empire';
  const [before] = retainedEventReadingOrders[catalogId];
  for (const [{ issueOrder }, linkCount] of [[eventReadingOrders[catalogId], 24], [before, 67]]) {
    let state = createList(createEmptyState(), { id: 'road', name: 'Road', catalogId });
    state = addIssuesToList(state, 'road', issueOrder.map((id) => issue(id, `Comic ${id}`)), {}).state;
    const h = harness({ state: setActive(state, 'road'), settings: { covers: true } });
    try {
      h.view.wire();
      h.nodes.full.open = true;
      h.view.render();
      let book;
      walk(h.nodes.rows, (entry) => {
        if (!book && entry.dataset?.act === 'event-order') book = entry;
      });
      assert.ok(book, `a ${issueOrder.length}-comic copy has a book presentation`);
      book.value = 'book';
      book.onchange();
      const links = [];
      walk(h.nodes.rows, (entry) => { if (entry.dataset?.act === 'event-position') links.push(entry); });
      assert.equal(links.length, linkCount);
      // The address is what a new tab or a modified click opens, so it must name the comic the
      // saved copy has at that position rather than whatever the current guide holds there.
      const current = eventReadingOrders[catalogId].issueOrder;
      for (const link of links) {
        const target = issueOrder[link.dataset.key - 1];
        const route = parseRoute(link.href);
        const reached = route?.view === 'issue' ? route.issueId : current[(route?.previewPosition ?? 0) - 1];
        assert.equal(reached, target, `${issueOrder.length}-comic copy, position ${link.dataset.key}: ${link.href}`);
        if (route.view === 'issue') assert.deepEqual(route.context, { kind: 'list', id: 'road' });
      }
      let prevented = false;
      links[0].fire('click', { button: 0, ctrlKey: true, preventDefault() { prevented = true; } });
      assert.equal(prevented, false, 'a modified click is left to the browser');
      links[0].fire('click', { button: 0, preventDefault() { prevented = true; } });
      assert.equal(prevented, true, 'a plain click still opens the position in place');
    } finally {
      h.restore();
    }
  }
});

function seededState() {
  let state = createEmptyState();
  state = createList(state, { id: 'list-a', name: 'List A', description: 'First list', catalogId: 'cat-a' });
  state = createList(state, { id: 'list-b', name: 'List B', description: 'Second list', catalogId: 'cat-b' });
  state = addIssuesToList(state, 'list-a', [
    issue(1, 'Issue One'),
    issue(2, 'Issue Two', { collectedIn: 'Trade One' }),
    issue(3, 'Issue Three', { hydrated: false, collectedIn: 'Trade One' }),
  ], {}).state;
  state = addIssuesToList(state, 'list-b', [
    issue(4, 'Issue Four'),
    issue(5, 'Issue Five'),
  ], {}).state;
  state = markRead(state, 1, true);
  state = setListNote(state, 'list-a', 'List note');
  state = setIssueNote(state, 2, 'Issue note');
  state = setActive(state, 'list-a');
  return state;
}

function installDate(isoText) {
  const RealDate = Date;
  const fixed = new RealDate(isoText);
  class FakeDate extends RealDate {
    constructor(...args) {
      super(...(args.length ? args : [fixed.getTime()]));
    }
    static now() { return fixed.getTime(); }
  }
  globalThis.Date = FakeDate;
  return () => { globalThis.Date = RealDate; };
}

function harness(overrides = {}) {
  const readerStore = overrides.store;
  let state = readerStore?.state ?? overrides.state ?? seededState();
  const settings = overrides.settings ?? { covers: true, filter: DEFAULT_FILTER };
  const calls = {
    announce: [],
    announceIfSaved: [],
    announceState: [],
    clearNotice: [],
    focusCurrentView: 0,
    storeChanges: [],
    hydrate: [],
    issueFocus: [],
    launch: [],
    notify: [],
    paintBackground: 0,
    paintCover: 0,
    renderSaveEducation: 0,
    retireReaderHelp: 0,
    saveSettings: 0,
    showView: [],
  };
  let writeFailures = 0;
  const notices = new Map();
  const nodes = {
    documentElement: node({ tag: 'html' }),
    readingFilters: node({ id: 'reading-filters', tag: 'fieldset' }),
    saveEducationSettings: node({ id: 'save-education-settings', tag: 'a', href: '#/data' }),
    fullSummary: node({ tag: 'summary' }),
    fullAction: node({ id: 'full-action' }),
    orderName: node({ id: 'order-name' }),
    orderSub: node({ id: 'order-sub' }),
    orderDesc: node({ id: 'order-desc', open: true }),
    orderDescText: node({ id: 'order-desc-text' }),
    orderBookNote: node({ id: 'order-book-note', hidden: true }),
    readingOrder: node({ id: 'reading-order', hidden: true }),
    orderSource: node({ id: 'order-source' }),
    orderAppLinkCredit: node({ id: 'order-app-link-credit' }),
    orderVisit: node({ id: 'order-visit', hidden: true }),
    listNote: node({ id: 'list-note' }),
    similarHint: node({ id: 'list-similar-hint' }),
    ringArc: node({ id: 'ring-arc' }),
    ringLabel: node({ id: 'ring-label' }),
    ringSub: node({ id: 'ring-sub' }),
    hero: node({ id: 'hero' }),
    readingEmpty: node({ id: 'reading-empty', hidden: true }),
    allRead: node({ id: 'all-read', hidden: true }),
    shelfSec: node({ id: 'shelf-sec' }),
    shelfNote: node({ id: 'shelf-note' }),
    heroTitle: node({ id: 'hero-title' }),
    heroTitleLink: node({ id: 'hero-title-link', tag: 'a', text: 'Nothing up next' }),
    heroCoverLink: node({ id: 'hero-cover-link', tag: 'a', 'aria-hidden': 'true' }),
    heroImg: node({ id: 'hero-img', tag: 'img' }),
    heroFb: node({ id: 'hero-fb' }),
    heroFs: node({ id: 'hero-fs' }),
    heroFn: node({ id: 'hero-fn' }),
    heroBg: node({ id: 'hero-bg' }),
    heroBy: node({ id: 'hero-by' }),
    heroDesc: node({ id: 'hero-desc' }),
    heroFacts: node({ id: 'hero-facts' }),
    btnHeroInfo: node({ id: 'btn-hero-info', text: 'View on marvel.com', tag: 'a' }),
    btnHeroSummary: node({ id: 'btn-hero-summary', text: 'Story summary', tag: 'a', hidden: true }),
    btnHeroRead: node({ id: 'btn-hero-read', tag: 'button' }),
    heroReadingOptions: node({ id: 'hero-reading-options', hidden: true }),
    btnHeroReadingOptions: node({ id: 'btn-hero-reading-options', tag: 'button', text: 'Reading options' }),
    heroReadingOptionsList: node({ id: 'hero-reading-options-list', tag: 'ul', hidden: true }),
    // #876: the hero's progress row, kept from assistive technology because the ring reads it out.
    heroProgress: node({ id: 'hero-progress' }),
    heroProgressCount: node({ id: 'hero-progress-count', tag: 'p' }),
    heroProgressFill: node({ id: 'hero-progress-fill', tag: 'i' }),
    btnHeroDone: node({ id: 'btn-hero-done', tag: 'button' }),
    btnRenameList: node({ id: 'btn-rename-list', tag: 'button' }),
    btnListNote: node({ id: 'btn-list-note', tag: 'button' }),
    btnDeleteList: node({ id: 'btn-delete-list', tag: 'button' }),
    btnDuplicateList: node({ id: 'btn-duplicate-list', tag: 'button' }),
    btnExportMd: node({ id: 'btn-export-md', tag: 'button' }),
    btnExportOrder: node({ id: 'btn-export-order', tag: 'button' }),
    btnHydrate: node({ id: 'btn-hydrate', tag: 'button' }),
    btnCancelHydrate: node({ id: 'btn-cancel-hydrate', tag: 'button' }),
    readingBody: node({ id: 'reading-body' }),
    viewRead: node({ id: 'view-read' }),
    ringWrap: node({ id: 'ring-wrap' }),
    shelf: node({ id: 'shelf', tag: 'ul' }),
    rows: node({ id: 'rows', tag: 'ul' }),
    hydrationStatus: node({ id: 'hydration-status' }),
    allReadHeading: node({ id: 'list-wrap-up-h', tag: 'h2' }),
    wrapup: node({ id: 'list-wrap-up' }),
    viewHome: node({ id: 'view-home', hidden: true }),
    homeContinue: node({ id: 'home-continue' }),
    cheroHeading: node({ id: 'chero-h', tag: 'h2' }),
    btnCheroRead: node({ id: 'btn-chero-read', tag: 'button' }),
    btnCheroDone: node({ id: 'btn-chero-done', tag: 'button' }),
    // The wrap-up's opening line, which the completion view makes and the reading view plays.
    cheer: node({ id: 'list-wrap-up-cheer', tag: 'p' }),
  };
  nodes.full = node({ id: 'full', tag: 'details', open: overrides.fullOpen ?? true }, [nodes.fullSummary, nodes.fullAction, nodes.readingFilters]);
  nodes.listActionsSummary = node({ tag: 'summary', text: 'Reading List options' });
  nodes.listExport = node({ id: 'list-export', tag: 'details' }, [
    node({ tag: 'summary', text: 'Export' }), nodes.btnExportMd, nodes.btnExportOrder,
  ]);
  nodes.listActions = node({ id: 'list-actions', tag: 'details' }, [
    nodes.listActionsSummary,
    node({ class: 'list-actions-body' }, [
      nodes.btnRenameList, nodes.btnListNote, nodes.btnDuplicateList, nodes.listExport,
      nodes.btnHydrate, nodes.btnDeleteList,
    ]),
  ]);
  nodes.listTools = node({ class: 'list-tools' }, [nodes.listActions]);
  nodes.readingListOptions = node({ id: 'reading-list-options' }, [nodes.listTools]);
  nodes.listWork = node({ class: 'list-work' }, [
    nodes.hydrationStatus, nodes.btnCancelHydrate,
  ]);

  const selectorMap = new Map([
    ['#list-actions', nodes.listActions],
    ['#reading-list-options', nodes.readingListOptions],
    ['#reading-filters', nodes.readingFilters],
    ['#save-education-settings', nodes.saveEducationSettings],
    ['#full', nodes.full],
    ['#full > summary', nodes.fullSummary],
    ['#full-action', nodes.fullAction],
    ['#btn-rename-list', nodes.btnRenameList],
    ['#btn-list-note', nodes.btnListNote],
    ['#btn-delete-list', nodes.btnDeleteList],
    ['#btn-duplicate-list', nodes.btnDuplicateList],
    ['#btn-export-md', nodes.btnExportMd],
    ['#btn-export-order', nodes.btnExportOrder],
    ['#btn-hydrate', nodes.btnHydrate],
    ['#btn-cancel-hydrate', nodes.btnCancelHydrate],
    ['#btn-hero-read', nodes.btnHeroRead],
    ['#hero-reading-options', nodes.heroReadingOptions],
    ['#btn-hero-reading-options', nodes.btnHeroReadingOptions],
    ['#hero-reading-options-list', nodes.heroReadingOptionsList],
    ['#btn-hero-done', nodes.btnHeroDone],
    ['#reading-body', nodes.readingBody],
    ['#view-read', nodes.viewRead],
    ['#ring-wrap', nodes.ringWrap],
    ['#order-name', nodes.orderName],
    ['#order-sub', nodes.orderSub],
    ['#order-desc', nodes.orderDesc],
    ['#order-desc-text', nodes.orderDescText],
    ['#order-book-note', nodes.orderBookNote],
    ['#reading-order', nodes.readingOrder],
    ['#order-source', nodes.orderSource],
    ['#order-app-link-credit', nodes.orderAppLinkCredit],
    ['#order-visit', nodes.orderVisit],
    ['#list-note', nodes.listNote],
    ['#list-similar-hint', nodes.similarHint],
    ['#ring-arc', nodes.ringArc],
    ['#ring-label', nodes.ringLabel],
    ['#ring-sub', nodes.ringSub],
    ['#hero', nodes.hero],
    ['#reading-empty', nodes.readingEmpty],
    ['#all-read', nodes.allRead],
    ['#shelf-sec', nodes.shelfSec],
    ['#shelf-note', nodes.shelfNote],
    ['#hero-title', nodes.heroTitle],
    ['#hero-title-link', nodes.heroTitleLink],
    ['#hero-cover-link', nodes.heroCoverLink],
    ['#hero-img', nodes.heroImg],
    ['#hero-fb', nodes.heroFb],
    ['#hero-fs', nodes.heroFs],
    ['#hero-fn', nodes.heroFn],
    ['#hero-bg', nodes.heroBg],
    ['#hero-by', nodes.heroBy],
    ['#hero-desc', nodes.heroDesc],
    ['#hero-facts', nodes.heroFacts],
    ['#btn-hero-info', nodes.btnHeroInfo],
    ['#btn-hero-summary', nodes.btnHeroSummary],
    ['#shelf', nodes.shelf],
    ['#rows', nodes.rows],
    ['#hydration-status', nodes.hydrationStatus],
    ['#list-wrap-up-h', nodes.allReadHeading],
    ['#list-wrap-up', nodes.wrapup],
    ['#list-wrap-up-cheer', nodes.cheer],
    ['dialog[open]', null],
  ]);
  for (const id of ['all-deferred', 'all-deferred-h', 'all-deferred-count',
    'btn-review-deferred', 'btn-hero-defer', 'hero-first-run']) {
    nodes[id] = node({ id });
    selectorMap.set(`#${id}`, nodes[id]);
  }
  // The document nests each end-state heading in its section and the hero's two commands in one
  // group, which is what Done's result is placed against and what hiding a section hides.
  nodes.heroReadingOptions.append(nodes.btnHeroReadingOptions, nodes.heroReadingOptionsList);
  nodes.heroTooltipGroup = node({ id: 'hero-tooltip-group' }, [nodes.btnHeroRead, nodes.btnHeroDone]);
  nodes.heroPrimaryActions = node({ id: 'hero-primary-actions' }, [nodes.heroTooltipGroup, nodes.heroReadingOptions]);
  nodes.heroProgress.append(nodes.heroProgressCount, node({ class: 'glance-bar' }, [nodes.heroProgressFill]));
  nodes.heroBody = node({ class: 'hero-body' }, [nodes.heroTitle, nodes.heroPrimaryActions, nodes['hero-first-run'], nodes.heroProgress, nodes.heroFacts]);
  nodes.heroCoverLink.append(nodes.heroImg, nodes.heroFb);
  nodes.hero.append(node({ class: 'art' }, [nodes.heroCoverLink]), nodes.heroBody);
  // The heading's text is its link's, as in a document. Writing text straight into the heading
  // replaces the link, which is what the pre-5.3.0 renderer did.
  nodes.heroTitle.append(nodes.heroTitleLink);
  let heroTitleText = '';
  Object.defineProperty(nodes.heroTitle, 'textContent', {
    get() { return this.childNodes.includes(nodes.heroTitleLink) ? nodes.heroTitleLink.textContent : heroTitleText; },
    set(value) { this.childNodes = []; heroTitleText = value; },
  });
  nodes.orderDescSummary = node({ tag: 'summary', text: 'About this order' });
  nodes.orderDesc.append(nodes.orderDescSummary, nodes.orderDescText, nodes.orderBookNote);
  nodes.ringWrap.append(nodes.ringLabel, nodes.ringSub);
  nodes.headingLeft = node({ class: 'head-left' }, [nodes.orderName, nodes.orderSub, nodes.orderVisit, nodes.readingOrder, nodes.orderDesc]);
  nodes.headingRight = node({ class: 'headright' }, [nodes.ringWrap]);
  nodes.heading = node({ class: 'head' }, [nodes.headingLeft, nodes.headingRight]);
  nodes.readingOverview = node({ id: 'reading-overview' });
  nodes.readingBody.append(nodes.listWork, nodes.listNote, nodes.similarHint, nodes.hero, nodes.readingOverview,
    nodes.readingListOptions, nodes.shelfSec);
  nodes.viewRead.append(nodes.heading, nodes.readingBody);
  nodes.wrapup.append(nodes.allReadHeading);
  nodes.viewRead.append(nodes.wrapup);
  nodes['all-deferred'].append(nodes['all-deferred-h']);
  selectorMap.set('#hero-primary-actions', nodes.heroPrimaryActions);
  selectorMap.set('#reading-overview', nodes.readingOverview);
  selectorMap.set('#view-read > .head > .head-left', nodes.headingLeft);
  selectorMap.set('#view-read > .head > .headright', nodes.headingRight);
  selectorMap.set('#reading-body > .list-work', nodes.listWork);
  for (const [selector, entry] of [['#hero-progress', nodes.heroProgress], ['#hero-progress-count', nodes.heroProgressCount],
    ['#hero-progress-fill', nodes.heroProgressFill]]) selectorMap.set(selector, entry);
  // Home's Continue reading card has a Done for the same list. Its result goes after the card's
  // command row, and the card's heading takes focus when nothing is next.
  nodes.cheroActions = node({ id: 'chero-actions' }, [nodes.btnCheroRead, nodes.btnCheroDone]);
  nodes.homeContinue.append(node({ class: 'chero-body' }, [nodes.cheroHeading, nodes.cheroActions]));
  nodes.viewHome.append(nodes.homeContinue);
  for (const [selector, entry] of [['#view-home', nodes.viewHome], ['#home-continue', nodes.homeContinue],
    ['#chero-h', nodes.cheroHeading], ['#chero-actions', nodes.cheroActions],
    ['#btn-chero-read', nodes.btnCheroRead], ['#btn-chero-done', nodes.btnCheroDone]]) selectorMap.set(selector, entry);

  const documentStub = {
    activeElement: null,
    documentElement: nodes.documentElement,
    listeners: {},
    createElement(tag) { return node({ tag }); },
    createTextNode(text) { return { text, textContent: text }; },
    addEventListener(name, listener) { this.listeners[name] = listener; },
    querySelector(selector) { return selectorMap.get(selector) ?? null; },
    querySelectorAll(selector) {
      if (selector === 'input[name="filter"]') return queryAll(nodes.readingFilters, selector);
      return [];
    },
  };

  const view = createReadingView({
    $: (selector) => documentStub.querySelector(selector),
    activeListId: () => state.active,
    announce: (msg) => calls.announce.push(msg),
    announceIfSaved: (msg) => calls.announceIfSaved.push(msg),
    announceState: (name, value, msg) => calls.announceState.push({ name, value, msg }),
    askConfirm: overrides.askConfirm ?? (async () => true),
    askNote: overrides.askNote ?? (async () => null),
    askText: overrides.askText ?? (async () => null),
    clearNotice: (key) => { calls.clearNotice.push(key); notices.delete(key); },
    createIcon: (name, className) => element('svg', { className, dataset: { icon: name } }),
    detailUrl: (item) => item.url ?? `https://example.test/${item.issueId}`,
    el: element,
    fact: (key, value, className) => ({ key, value, className }),
    loadCatalog: overrides.loadCatalog,
    listAttribution: overrides.listAttribution,
    listUniverseLines: overrides.listUniverseLines ?? (() => []),
    focusCurrentView: () => { calls.focusCurrentView += 1; nodes.orderName.focus(); },
    getSettings: () => settings,
    getState: () => state,
    hydrationAnnouncement: (status) => ({ state: status?.phase ?? 'idle', msg: status?.phase ?? null }),
    isCurrent: overrides.isCurrent ?? (() => true),
    isHydrationActive: overrides.isHydrationActive ?? (() => false),
    isStateBlocked: () => readerStore?.blocked ?? false,
    isCompleted: overrides.isCompleted,
    issueFocusAnchor: (item, options) => element('a', {
      class: options.className,
      dataset: {
        focusSource: options.surface,
        issueId: String(item.issueId),
        contextId: options.context?.id ?? '',
        focusControl: options.control ?? '',
      },
    }, options.children),
    launch: (...args) => calls.launch.push(args),
    notify: (selector, msg, kind, key, action, dismiss) => {
      const notice = { selector, msg, kind, key, action, dismiss };
      calls.notify.push(notice);
      notices.set(key, notice);
    },
    onCancelHydrate: () => calls.hydrate.push('cancel'),
    onExportMarkdown: () => calls.showView.push({ export: true }),
    onHydrate: (listId) => calls.hydrate.push(listId),
    openIssueFocus: (...args) => calls.issueFocus.push(args),
    paintCover: () => { calls.paintCover += 1; },
    paintHeroBackground: () => { calls.paintBackground += 1; },
    preservingFocus: (_container, fn) => fn(),
    recordDirectProgressSave: overrides.recordDirectProgressSave ?? (() => ({ kind: 'saved' })),
    readerPresentation: overrides.readerPresentation,
    renderSaveEducation: () => { calls.renderSaveEducation += 1; },
    retireReaderHelp: () => { calls.retireReaderHelp += 1; },
    saveSettings: () => { calls.saveSettings += 1; },
    seriesOnly: (name) => name?.replace(/\s+\(.*/, '') ?? '',
    shortTitle: (title) => title,
    showView: (name, opts) => calls.showView.push({ name, opts }),
    syncHash: (opts) => calls.showView.push({ sync: opts ?? {} }),
    updateState: (updater) => {
      if (readerStore) {
        const next = readerStore.update(updater);
        return { ok: readerStore.lastUpdateOk, state: next };
      }
      if (writeFailures > 0) {
        writeFailures -= 1;
        return { ok: false, state };
      }
      state = updater(state);
      return { ok: true, state };
    },
    withSaveEducation: (msg) => msg,
    ymd: (value) => (typeof value === 'string' ? value.slice(0, 10) : ''),
  });

  const previousDocument = globalThis.document;
  const previousMatchMedia = globalThis.matchMedia;
  const previousResizeObserver = globalThis.ResizeObserver;
  const observers = [];
  globalThis.document = documentStub;
  globalThis.ResizeObserver = class {
    constructor(callback) { this.callback = callback; observers.push(this); }
    observe(target) { this.target = target; }
  };
  const phoneMedia = {
    media: '(max-width: 700px)',
    matches: overrides.phone === true,
    listeners: [],
    addEventListener(type, listener) {
      assert.equal(type, 'change');
      this.listeners.push(listener);
    },
  };
  globalThis.matchMedia = (media) => {
    // #874: a milestone asks once whether to play its moment.
    if (media === '(prefers-reduced-motion: reduce)') return { media, matches: overrides.reducedMotion === true };
    assert.equal(media, '(max-width: 700px)');
    return phoneMedia;
  };
  if (readerStore) {
    readerStore.onChange = (next, error) => {
      state = next;
      view.render();
      calls.storeChanges.push({ error, offered: notices.has('undo-remove'), blocked: readerStore.blocked });
    };
  }
  // Done's result retires on a ten-second timer. A test that wants to move time installs these
  // before pressing Done; every other test has its timer cleared on restore, so no pending timer
  // keeps the test process alive.
  const realTimers = { set: globalThis.setTimeout, clear: globalThis.clearTimeout };
  const timers = new Map();
  let clock = 0;
  let timerIds = 0;
  return {
    calls,
    nodes,
    observers,
    notices,
    settings,
    setActive(listId) { state = setActive(state, listId); },
    setPhone(matches) {
      phoneMedia.matches = matches;
      for (const listener of phoneMedia.listeners) listener(phoneMedia);
    },
    setWriteFailures(count) { writeFailures = count; },
    setDialogOpen(open) { selectorMap.set('dialog[open]', open ? node() : null); },
    state: () => state,
    view,
    useFakeTimers() {
      globalThis.setTimeout = (fn, ms = 0) => {
        timerIds += 1;
        timers.set(timerIds, { fn, at: clock + ms });
        return timerIds;
      };
      globalThis.clearTimeout = (id) => { timers.delete(id); };
    },
    advance(ms) {
      clock += ms;
      for (const [id, timer] of [...timers].sort((a, b) => a[1].at - b[1].at)) {
        if (timer.at > clock || !timers.has(id)) continue;
        timers.delete(id);
        timer.fn();
      }
    },
    pendingTimers: () => timers.size,
    restore() {
      view.retireDoneResult?.();
      globalThis.setTimeout = realTimers.set;
      globalThis.clearTimeout = realTimers.clear;
      if (previousDocument === undefined) delete globalThis.document;
      else globalThis.document = previousDocument;
      if (previousMatchMedia === undefined) delete globalThis.matchMedia;
      else globalThis.matchMedia = previousMatchMedia;
      if (previousResizeObserver === undefined) delete globalThis.ResizeObserver;
      else globalThis.ResizeObserver = previousResizeObserver;
    },
  };
}

test('About starts open on arrival, preserves collapse on redraw and resets on return or list switch', () => {
  const h = harness();
  try {
    h.view.render();
    assert.equal(h.nodes.orderDesc.open, true);
    h.nodes.orderDesc.open = false;
    h.view.render();
    assert.equal(h.nodes.orderDesc.open, false);
    h.view.enterAbout();
    assert.equal(h.nodes.orderDesc.open, true);
    h.nodes.orderDesc.open = false;
    h.setActive('list-b');
    h.view.render();
    assert.equal(h.nodes.orderDesc.open, true);
  } finally { h.restore(); }
});

test('About ignores inherited list records', () => {
  const state = seededState();
  Object.setPrototypeOf(state.lists, { inherited: { id: 'inherited', description: 'Not a saved list' } });
  const h = harness({ state });
  try {
    h.setActive('inherited');
    h.view.enterAbout();
    assert.equal(h.nodes.orderDesc.hidden, true);
    assert.equal(h.nodes.orderDescText.textContent, '');
  } finally { h.restore(); }
});

test('individual comic links do not add a source credit or an empty list introduction', () => {
  let state = createEmptyState();
  state = createList(state, { id: 'linked', name: 'Linked' });
  state = createList(state, { id: 'unlinked', name: 'Unlinked' });
  state = addIssuesToList(state, 'linked', [issue(12459, 'Linked comic')]).state;
  state = addIssuesToList(state, 'unlinked', [issue(7, 'Unlinked comic')]).state;
  state = setActive(state, 'linked');
  const h = harness({ state, fullOpen: false });
  try {
    const saved = JSON.stringify(h.state());
    h.view.render();
    assert.equal(h.nodes.orderDesc.hidden, true);
    assert.equal(h.nodes.orderAppLinkCredit.childNodes.length, 0);
    h.nodes.orderName.focus();
    h.view.render();
    assert.equal(globalThis.document.activeElement, h.nodes.orderName);
    assert.equal(JSON.stringify(h.state()), saved);
    h.setActive('unlinked');
    h.view.render();
    assert.equal(h.nodes.orderAppLinkCredit.childNodes.length, 0);
    assert.equal(h.nodes.orderDesc.hidden, true);
  } finally { h.restore(); }
});

test('About resolves exact catalog identity for source-only lists without changing saved data', async () => {
  const state = seededState();
  state.lists['list-a'].description = '';
  let resolve;
  const h = harness({
    state,
    loadCatalog: () => new Promise((done) => { resolve = done; }),
    listAttribution: (entry) => element('p', { text: entry.sourceOrigin }),
  });
  try {
    const before = JSON.stringify(h.state());
    h.view.render();
    assert.equal(h.nodes.orderDesc.hidden, false);
    assert.match(h.nodes.orderSource.childNodes[0].textContent, /Loading source credit/);
    assert.equal(h.nodes.orderVisit.hidden, true, 'no button claims a site before the entry arrives');
    h.nodes.orderDesc.open = false;
    resolve({ lists: [
      { id: 'wrong', name: 'List A', source: 'https://wrong.test/' },
      { id: 'cat-a', name: 'Catalog original name', source: 'https://comicbookherald.com/guide/', sourceOrigin: 'Full credit' },
    ] });
    await new Promise(setImmediate);
    assert.equal(h.nodes.orderDesc.hidden, false);
    assert.equal(h.nodes.orderDesc.open, false, 'async completion preserves collapse');
    assert.equal(h.nodes.orderSource.childNodes[0].textContent, 'Full credit');
    assert.equal(h.nodes.orderSource.querySelector('a'), null, 'the visit button left About');
    assert.equal(h.nodes.orderVisit.hidden, false, 'a closed About still shows the way to the source');
    assert.equal(h.nodes.orderVisit.querySelector('a').href, 'https://comicbookherald.com/guide/');
    assert.equal(heldText(h.nodes.orderVisit.querySelector('a')), 'Visit Comic Book Herald');
    assert.equal(JSON.stringify(h.state()), before);
    h.setActive('list-b');
    h.view.render();
    assert.equal(h.nodes.orderSource.childNodes.length, 1, 'old source clears immediately');
    assert.equal(h.nodes.orderVisit.hidden, true, 'old button clears immediately');
    resolve({ lists: [] });
    await new Promise(setImmediate);
    assert.equal(h.nodes.orderSource.childNodes.length, 0);
  } finally { h.restore(); }
});

test('hidden legacy X-Men lists show the approved source credit without changing saved data', async () => {
  for (const catalogId of ['xmen-claremont', 'xmen-claremont-complete']) {
    const state = seededState();
    state.lists['list-a'].catalogId = catalogId;
    state.lists['list-a'].description = '';
    const shared = createCatalogPresentation({ el: element });
    const h = harness({
      state,
      loadCatalog: async () => ({ lists: [] }),
      listAttribution: shared.attributionLine,
    });
    try {
      const before = JSON.stringify(h.state());
      h.view.render();
      await new Promise(setImmediate);
      const link = h.nodes.orderSource.querySelector('a');
      const source = 'https://www.comicbookherald.com/chris-claremont-era-x-men-reading-order-guide/';
      assert.equal(heldText(link), "Based on a reader's outline and Comic Book Herald's guide");
      assert.equal(link.href, source);
      assert.equal(h.nodes.orderVisit.querySelector('a').href, source);
      assert.equal(h.nodes.orderDesc.hidden, false);
      assert.equal(JSON.stringify(h.state()), before);
    } finally { h.restore(); }
  }
});

test('saved catalog lists show reviewed Universe scope while custom lists remain unclassified', async () => {
  const state = seededState();
  state.lists['list-b'].catalogId = null;
  const shared = createCatalogPresentation({ el: element });
  const h = harness({
    state,
    listUniverseLines: shared.listUniverseLines,
    loadCatalog: async () => ({ lists: [{
      id: 'cat-a', name: 'Original',
      universeIds: ['marvel-zombies'],
      universeScopes: {
        'marvel-zombies': { kind: 'related-realities', note: 'Includes stories in other realities.' },
      },
    }] }),
  });
  try {
    const before = JSON.stringify(h.state());
    h.view.render();
    await new Promise(setImmediate);
    const content = h.nodes.orderSource.childNodes.map(heldText).join('');
    assert.match(content, /Marvel Zombies/);
    assert.match(content, /Spans related realities: Includes stories in other realities/);
    assert.equal(h.nodes.orderSource.querySelector('a').href, '#/universe/marvel-zombies');
    assert.equal(JSON.stringify(h.state()), before);
    h.setActive('list-b');
    h.view.render();
    assert.equal(h.nodes.orderSource.childNodes.length, 0);
  } finally { h.restore(); }
});

test('source retry is latched, remains actionable after failure and settles keyboard focus', async () => {
  const pending = [];
  const h = harness({
    loadCatalog: () => new Promise((resolve, reject) => pending.push({ resolve, reject })),
    listAttribution: () => element('p', { text: 'Full credit' }),
  });
  try {
    h.view.render();
    pending[0].reject(new Error('offline'));
    await new Promise(setImmediate);
    const retry = h.nodes.orderSource.childNodes[1];
    assert.match(h.nodes.orderSource.childNodes[0].textContent, /could not be loaded: offline/);
    retry.focus();
    retry.fire('click');
    retry.fire('click');
    assert.equal(pending.length, 2);
    assert.equal(retry.getAttribute('aria-disabled'), 'true');
    assert.equal(globalThis.document.activeElement, retry);
    pending[1].reject(new Error('still offline'));
    await new Promise(setImmediate);
    assert.equal(h.nodes.orderSource.childNodes[1], retry);
    assert.equal(retry.getAttribute('aria-disabled'), undefined);
    assert.equal(h.nodes.orderVisit.hidden, true, 'a failed source shows no button beside its Retry');
    retry.fire('click');
    pending[2].resolve({ lists: [{ id: 'cat-a', name: 'Source list', source: 'https://example.org/guide/' }] });
    await new Promise(setImmediate);
    assert.equal(globalThis.document.activeElement, h.nodes.orderVisit.querySelector('a'));
    assert.equal(globalThis.document.activeElement.href, 'https://example.org/guide/');
    h.view.enterAbout();
    h.nodes.orderName.focus();
    pending[3].resolve({ lists: [{ id: 'cat-a', name: 'Source list', source: 'https://example.org/guide/' }] });
    await new Promise(setImmediate);
    assert.equal(globalThis.document.activeElement, h.nodes.orderName, 'settlement never steals focus after moving away');
  } finally { h.restore(); }
});

test('stale source results and failures cannot paint or focus a different list; empty custom lists stay quiet', async () => {
  const state = seededState();
  state.lists['list-b'].catalogId = null;
  state.lists['list-b'].description = '';
  state.lists['list-b'].itemIds = [];
  for (const fail of [false, true]) {
    let settle;
    const h = harness({ state, loadCatalog: () => new Promise((resolve, reject) => {
      settle = () => fail ? reject(new Error('late failure'))
        : resolve({ lists: [{ id: 'cat-a', name: 'Stale credit', source: 'https://example.org/' }] });
    }) });
    try {
      h.view.render();
      h.setActive('list-b');
      h.view.render();
      h.nodes.orderName.focus();
      settle();
      await new Promise(setImmediate);
      assert.equal(h.nodes.orderSource.childNodes.length, 0);
      assert.equal(h.nodes.orderDesc.hidden, true);
      assert.equal(globalThis.document.activeElement, h.nodes.orderName);
      assert.equal(h.nodes.orderVisit.querySelector('a').href, PROJECT_HOME, 'a stale source never replaces the home button');
    } finally { h.restore(); }
  }
});

test('lists without an outside website link the project home page without claiming it as their source', async () => {
  const state = seededState();
  state.lists['list-b'].catalogId = null;
  const catalog = { lists: [{ id: 'cat-a', name: 'Owner pick', source: 'https://github.com/raymond-nassar/recap-page/issues/1' }] };
  const shared = createCatalogPresentation({ el: element });
  const h = harness({ state, loadCatalog: async () => catalog, listAttribution: shared.attributionLine });
  try {
    const home = () => {
      assert.equal(h.nodes.orderVisit.hidden, false);
      const link = h.nodes.orderVisit.querySelector('a');
      assert.equal(link.href, PROJECT_HOME);
      assert.equal(heldText(link), 'Visit the Recap Page website');
      assert.equal(link.getAttribute('aria-label'), 'Visit the Recap Page website (opens in your browser)');
      assert.equal(link.target, '_blank');
      assert.equal(link.rel, 'noopener noreferrer');
    };
    h.view.render();
    await new Promise(setImmediate);
    home();
    catalog.lists = [];
    h.setActive('list-b');
    h.view.render();
    home();
    h.setActive('list-a');
    h.view.render();
    await new Promise(setImmediate);
    home();
  } finally { h.restore(); }
  const offline = harness({ state: seededState() });
  try {
    offline.view.render();
    assert.equal(offline.nodes.orderVisit.querySelector('a').href, PROJECT_HOME, 'no catalog loader still links somewhere');
  } finally { offline.restore(); }
});

function heldText(entry) {
  if (typeof entry === 'string') return entry;
  return entry.childNodes.length ? entry.childNodes.map(heldText).join('') : entry.textContent;
}

test('phone reading context follows the comic and returns to the heading without losing focus', () => {
  const state = setDeferred(seededState(), 'list-a', 3, true);
  const h = harness({ state, phone: true });
  try {
    const saved = JSON.stringify(h.state());
    h.view.wire();
    h.view.render();
    assert.deepEqual(h.nodes.readingOverview.childNodes.map((entry) => entry.id),
      ['order-sub', 'order-visit', 'ring-wrap', 'hero-progress', 'order-desc', 'list-note', 'list-similar-hint']);

    h.nodes.orderDescSummary.focus();
    h.setPhone(false);
    // The reading order switch never moves to the phone overview, and returns under the list's links.
    assert.deepEqual(h.nodes.headingLeft.childNodes.map((entry) => entry.id), ['order-name', 'order-sub', 'order-visit', 'reading-order', 'order-desc']);
    assert.deepEqual(h.nodes.headingRight.childNodes.map((entry) => entry.id), ['ring-wrap']);
    assert.equal(h.nodes.heroProgress.parentNode, h.nodes.heroBody);
    assert.ok(h.nodes.readingBody.childNodes.indexOf(h.nodes.listNote) < h.nodes.readingBody.childNodes.indexOf(h.nodes.hero));
    assert.equal(h.nodes.similarHint.parentNode, h.nodes.readingBody);
    assert.ok(h.nodes.readingBody.childNodes.indexOf(h.nodes.similarHint) < h.nodes.readingBody.childNodes.indexOf(h.nodes.hero));
    assert.equal(h.nodes.ringSub.classList.contains('visually-hidden'), false);
    assert.equal(h.nodes.orderDesc.open, true);
    assert.equal(globalThis.document.activeElement, h.nodes.orderDescSummary);

    h.setPhone(true);
    assert.equal(h.nodes.heroProgress.parentNode, h.nodes.readingOverview);
    assert.equal(h.nodes.similarHint.parentNode, h.nodes.readingOverview);
    assert.equal(h.nodes.orderDesc.open, true);
    assert.equal(globalThis.document.activeElement, h.nodes.orderDescSummary);
    assert.equal(JSON.stringify(h.state()), saved);
  } finally { h.restore(); }
});

test('one progress display: the comic panel carries the count while a comic is up next, the ring otherwise', () => {
  // The owner asked for the read count and bar to stay together in the comic panel and the repeat to
  // go (2026-12-07), so the panel is the spoken count and the ring is hidden at both widths.
  const state = setDeferred(seededState(), 'list-a', 3, true);
  const h = harness({ state, phone: true });
  try {
    h.view.wire();
    h.view.render();
    for (const phone of [true, false]) {
      h.setPhone(phone);
      assert.equal(h.nodes.ringWrap.hidden, true, `ring hidden, phone ${phone}`);
      assert.equal(h.nodes.heroProgress.hidden, false, `panel shown, phone ${phone}`);
      assert.equal(h.nodes.heroProgress.getAttribute('aria-hidden'), undefined, `panel spoken, phone ${phone}`);
      assert.equal(heldText(h.nodes.heroProgressCount), '1 of 3 read. 1 skipped', `deferred kept, phone ${phone}`);
      assert.equal(h.nodes.ringSub.classList.contains('visually-hidden'), false, `phone ${phone}`);
    }
  } finally { h.restore(); }
});

test('phone progress setup ignores inherited list keys', () => {
  for (const id of ['__proto__', 'constructor', 'toString']) {
    const state = { ...seededState(), active: id, lists: {} };
    const h = harness({ state, phone: true });
    try {
      h.view.wire();
      assert.equal(h.nodes.heroProgress.hidden, true, id);
      assert.equal(h.nodes.ringSub.classList.contains('visually-hidden'), false, id);
    } finally { h.restore(); }
  }
});

test('phone context keeps the only visible progress and reachable options when nothing is queued', () => {
  const deferred = setDeferred(setDeferred(seededState(), 'list-a', 2, true), 'list-a', 3, true);
  const empty = createList(createEmptyState(), { id: 'empty', name: 'Empty' });
  for (const [label, state, completed, expected] of [
    ['deferred', deferred, false, '1 of 3 read. 2 skipped'],
    ['completed', seededState(), true, '1 of 3 read'],
    ['empty', empty, false, 'Nothing in this list'],
  ]) {
    const h = harness({ state, phone: true, isCompleted: () => completed });
    try {
      h.view.wire();
      h.view.render();
      assert.equal(h.nodes.hero.hidden, true, label);
      assert.equal(h.nodes.heroProgress.hidden, true, label);
      assert.equal(h.nodes.ringWrap.hidden, false, `${label}: the ring returns once nothing is up next`);
      assert.equal(h.nodes.ringSub.textContent, expected, label);
      assert.equal(h.nodes.ringWrap.parentNode, h.nodes.readingOverview, label);
      assert.equal(h.nodes.readingListOptions.parentNode, h.nodes.readingBody, label);
      assert.ok(h.nodes.readingBody.childNodes.indexOf(h.nodes.readingListOptions)
        > h.nodes.readingBody.childNodes.indexOf(h.nodes.readingOverview), label);
      h.setPhone(false);
      assert.equal(h.nodes.readingListOptions.parentNode, h.nodes.readingBody, label);
      assert.ok(h.nodes.readingBody.childNodes.indexOf(h.nodes.readingListOptions)
        > h.nodes.readingBody.childNodes.indexOf(h.nodes.listNote), label);
      h.setPhone(true);
      assert.ok(h.nodes.readingBody.childNodes.indexOf(h.nodes.readingListOptions)
        > h.nodes.readingBody.childNodes.indexOf(h.nodes.readingOverview), label);
    } finally { h.restore(); }
  }
});

test('reading filter geometry reserves actual sticky clearance without changing saved state', () => {
  const h = harness();
  try {
    h.view.wire();
    const observer = h.observers.find((entry) => entry.target === h.nodes.readingFilters);
    assert.ok(observer, 'the actual filter band has no size observation');
    const before = JSON.stringify(h.state());
    for (const height of [93.75, 54, 0]) {
      h.nodes.readingFilters.getBoundingClientRect = () => ({ height });
      observer.callback();
      assert.equal(h.nodes.documentElement.style['--reading-filter-height'], `${height}px`);
      assert.equal(JSON.stringify(h.state()), before);
    }
  } finally {
    h.restore();
  }
});

test('Reading List options remain closed until opened and Escape restores focus before closing', () => {
  const h = harness();
  try {
    h.view.wire();
    assert.equal(h.nodes.listActions.open, false);
    const before = JSON.stringify(h.state());
    let open = true;
    const closing = [];
    Object.defineProperty(h.nodes.listActions, 'open', {
      get: () => open,
      set(value) {
        if (!value && open) closing.push(globalThis.document.activeElement);
        open = value;
      },
    });
    h.nodes.listExport.open = true;
    h.nodes.btnExportMd.focus();
    let prevented = false;
    h.nodes.listActions.fire('keydown', { key: 'Escape', preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
    assert.equal(h.nodes.listActions.open, false);
    assert.deepEqual(closing, [h.nodes.listActionsSummary]);
    assert.equal(h.nodes.listExport.open, true);
    assert.equal(JSON.stringify(h.state()), before);
  } finally {
    h.restore();
  }
});

test('an open row command disclosure survives its own saved-state rerender', () => {
  const h = harness();
  try {
    const findAction = (act) => {
      let found;
      walk(h.nodes.rows, (entry) => {
        if (entry.dataset?.key === 2 && entry.dataset.act === act) found = entry;
      });
      return found;
    };
    h.view.renderRows();
    findAction('more').fire('click');
    assert.equal(findAction('more').getAttribute('aria-expanded'), 'true');
    const before = JSON.stringify(h.state());
    findAction('defer').fire('click');
    h.view.renderRows();
    assert.equal(findAction('more').getAttribute('aria-expanded'), 'true');
    assert.notEqual(JSON.stringify(h.state()), before, 'Defer saved a change');
  } finally {
    h.restore();
  }
});

test('950 hero and row options share the approved choices and launch without changing progress', () => {
  let state = createList(createEmptyState(), { id: 'linked', name: 'Linked', catalogId: 'civil-war-avengers' });
  state = addIssuesToList(state, 'linked', [
    issue(4216, 'Civil War fixture', { number: '1', seriesId: 1067, digitalId: 700001 }),
    issue(12459, 'Linked fixture'),
    issue(42, 'Unlinked fixture'),
  ]).state;
  const h = harness({ state });
  const find = (root, predicate) => {
    let found;
    walk(root, (entry) => { if (predicate(entry)) found = entry; });
    return found;
  };
  const rowAction = (id, act) => find(h.nodes.rows, (entry) => Number(entry.dataset?.key) === id && entry.dataset.act === act);
  try {
    h.view.wire();
    h.view.render();
    const before = JSON.stringify(h.state());
    assert.equal(h.nodes.heroReadingOptions.hidden, false);
    assert.equal(h.nodes.btnHeroReadingOptions.getAttribute('aria-label'), 'Reading options for Civil War fixture');
    const heroChoices = h.nodes.heroReadingOptionsList.childNodes.map((item) => item.childNodes[0]);
    assert.deepEqual(heroChoices.map((choice) => choice.textContent), [
      'Marvel Comics app', 'Look for Civil War on Hoopla', 'Look for Civil War in Libby',
    ]);
    assert.deepEqual(heroChoices.slice(1).map((choice) => [choice.href, choice.target, choice.rel]), [
      ['https://www.hoopladigital.com/title/12003677', '_blank', 'noopener noreferrer'],
      ['https://share.libbyapp.com/title/4455520', '_blank', 'noopener noreferrer'],
    ]);
    h.nodes.btnHeroReadingOptions.fire('click');
    heroChoices[0].fire('click', { currentTarget: heroChoices[0] });
    assert.deepEqual(h.calls.launch.map((call) => [call[0].issueId, call[2], call[4]]), [
      [4216, 'saved', { app: true }],
    ]);

    const rowToggle = rowAction(4216, 'more');
    rowToggle.fire('click');
    const optionsToggle = rowAction(4216, 'reading-options');
    const rowOptions = optionsToggle.parentNode;
    const group = rowOptions.parentNode;
    assert.equal(group.getAttribute('aria-label'), 'Open');
    assert.equal(optionsToggle.getAttribute('aria-controls'), 'row-reading-options-list-4216');
    assert.equal(optionsToggle.getAttribute('aria-label'), 'Reading options for Civil War fixture');
    optionsToggle.fire('click');
    const rowChoices = rowOptions.childNodes[1].childNodes.map((entry) => entry.childNodes[0]);
    assert.deepEqual(rowChoices.map((choice) => choice.textContent), heroChoices.map((choice) => choice.textContent));
    rowChoices[0].fire('click', { currentTarget: rowChoices[0] });
    assert.deepEqual(h.calls.launch.at(-1).slice(2), ['saved', rowChoices[0], { app: true }]);
    let prevented = false;
    let stopped = false;
    rowChoices[0].focus();
    rowOptions.fire('keydown', {
      key: 'Escape',
      preventDefault() { prevented = true; },
      stopPropagation() { stopped = true; },
    });
    assert.ok(prevented && stopped);
    assert.equal(optionsToggle.getAttribute('aria-expanded'), 'false');
    assert.equal(rowToggle.getAttribute('aria-expanded'), 'true');
    assert.equal(globalThis.document.activeElement, optionsToggle);

    optionsToggle.fire('click');
    h.state().notes[4216] = 'Updated note';
    h.view.renderRows();
    assert.equal(rowAction(4216, 'more').getAttribute('aria-expanded'), 'true');
    assert.equal(rowAction(4216, 'reading-options').getAttribute('aria-expanded'), 'true');
    assert.equal(rowAction(12459, 'reading-options'), undefined);
    assert.equal(rowAction(42, 'reading-options'), undefined);
    assert.equal(find(h.nodes.shelf, (entry) => entry.classList?.contains('reading-options')), undefined);
    assert.equal(find(h.nodes.homeContinue, (entry) => entry.classList?.contains('reading-options')), undefined);
    h.state().notes[4216] = undefined;
    delete h.state().notes[4216];
    assert.equal(JSON.stringify(h.state()), before);
  } finally { h.restore(); }
});

test('950 hero options stay current across the former cutoff and follow their list context', () => {
  const comic = issue(4216, 'Civil War fixture', { number: '1', seriesId: 1067 });
  let state = createList(createEmptyState(), { id: 'curated', name: 'Curated', catalogId: 'civil-war-avengers' });
  state = addIssuesToList(state, 'curated', [comic]).state;
  state = createList(state, { id: 'custom', name: 'Custom' });
  state = addIssuesToList(state, 'custom', [comic]).state;
  state = setActive(state, 'curated');
  let restoreDate = installDate('2026-12-06T23:59:59.999');
  const h = harness({ state });
  const rowOptions = () => {
    openRowActions(h, 4216);
    let found;
    walk(h.nodes.rows, (entry) => { if (entry.dataset?.act === 'reading-options') found = entry; });
    return found;
  };
  try {
    h.view.wire();
    h.view.render();
    h.nodes.btnHeroReadingOptions.fire('click');
    const labels = () => h.nodes.heroReadingOptionsList.childNodes
      .map((entry) => entry.childNodes[0].textContent);
    const appChoice = h.nodes.heroReadingOptionsList.childNodes
      .find((entry) => entry.childNodes[0].textContent === 'Marvel Comics app')
      .childNodes[0];
    appChoice.focus();
    assert.deepEqual(labels(), [
      'Marvel Comics app', 'Look for Civil War on Hoopla', 'Look for Civil War in Libby',
    ]);
    assert.ok(Object.is(globalThis.document.activeElement, appChoice), 'focus stays on the app choice');
    assert.ok(rowOptions());

    restoreDate();
    restoreDate = installDate('2026-12-07T00:00:00');
    h.view.render();
    assert.deepEqual(labels(), [
      'Marvel Comics app', 'Look for Civil War on Hoopla', 'Look for Civil War in Libby',
    ]);
    assert.ok(Object.is(globalThis.document.activeElement, appChoice), 'focus stays on the app choice after refresh');
    appChoice.fire('click', { currentTarget: appChoice });
    assert.deepEqual(h.calls.launch.map((call) => call[4]), [{ app: true }]);

    h.setActive('custom');
    h.view.render();
    assert.equal(h.nodes.heroReadingOptions.hidden, true);
    assert.equal(h.nodes.heroReadingOptionsList.hidden, true);
    assert.equal(globalThis.document.activeElement, h.nodes.btnHeroRead);
    appChoice.fire('click', { currentTarget: appChoice });
    assert.equal(h.calls.launch.length, 1, 'an option from the prior list cannot launch in a new list context');
    assert.equal(rowOptions(), undefined);
  } finally {
    restoreDate();
    h.restore();
  }
});

test('950 hero options follow the next comic and an obsolete choice cannot launch after completion', () => {
  let state = createList(createEmptyState(), { id: 'next', name: 'Next' });
  state = addIssuesToList(state, 'next', [issue(12459, 'Linked fixture'), issue(42, 'Unlinked fixture')]).state;
  const h = harness({ state });
  try {
    h.view.wire();
    h.view.render();
    h.nodes.btnHeroReadingOptions.fire('click');
    const obsolete = h.nodes.heroReadingOptionsList.childNodes[0].childNodes[0];
    obsolete.focus();
    h.nodes.btnHeroDone.fire('click');
    h.view.renderHero();
    assert.equal(h.nodes.heroTitle.textContent, 'Unlinked fixture');
    assert.equal(h.nodes.heroReadingOptions.hidden, true);
    assert.equal(globalThis.document.activeElement, h.nodes.btnHeroRead);
    obsolete.fire('click', { currentTarget: obsolete });
    assert.equal(h.calls.launch.length, 0);

    h.nodes.btnHeroDone.fire('click');
    h.view.renderHero();
    assert.equal(h.nodes.hero.hidden, true);
    obsolete.fire('click', { currentTarget: obsolete });
    assert.equal(h.calls.launch.length, 0);
  } finally { h.restore(); }
});

test('950 row offers two verified library destinations even when Read is unavailable', () => {
  let state = createList(createEmptyState(), { id: 'books', name: 'Books', catalogId: 'civil-war-avengers' });
  state = addIssuesToList(state, 'books', [issue(4216, 'Civil War fixture', { number: '1', seriesId: 1067 })]).state;
  const h = harness({ state, readerPresentation: () => ({ launchable: false, temporary: false }) });
  try {
    h.view.render();
    let options;
    let open;
    openRowActions(h, 4216);
    walk(h.nodes.rows, (entry) => {
      if (entry.dataset?.act === 'reading-options') options = entry;
      if (entry.dataset?.act === 'open') open = entry;
    });
    assert.equal(open.hidden, true);
    assert.equal(options.parentNode.parentNode.hidden, false);
    assert.deepEqual(options.parentNode.childNodes[1].childNodes.map((entry) => entry.childNodes[0].textContent), [
      'Look for Civil War on Hoopla', 'Look for Civil War in Libby',
    ]);
  } finally { h.restore(); }
});

test('UX05 reorder announces the persisted comic position and never claims a failed move', () => {
  const h = harness();
  try {
    h.view.renderRows();
    const action = (id, act) => {
      openRowActions(h, id);
      let found;
      walk(h.nodes.rows, (entry) => {
        if (entry.dataset?.key === id && entry.dataset?.act === act) found = entry;
      });
      return found;
    };
    action(2, 'up').fire('click');
    assert.deepEqual(h.state().lists['list-a'].itemIds, [2, 1, 3]);
    assert.deepEqual(h.calls.announce, ['Moved Issue Two to position 1 of 3.']);
    h.setWriteFailures(1);
    action(2, 'down').fire('click');
    assert.deepEqual(h.state().lists['list-a'].itemIds, [2, 1, 3]);
    assert.equal(h.calls.announce.length, 1);
    action(2, 'up').fire('click');
    assert.equal(h.calls.announce.length, 1, 'boundary no-op is not a move');
  } finally { h.restore(); }
});

test('rows show no Marvel Unlimited date or choices, and keep a saved override untouched', () => {
  const h = harness();
  try {
    h.state().issues[2].mu = '2000-01-01';
    h.state().overrides[2] = 'unavailable';
    h.view.renderRows();
    openRowActions(h);
    const texts = [];
    const acts = [];
    walk(h.nodes.rows, (entry) => {
      for (const child of entry.childNodes ?? []) if (typeof child === 'string') texts.push(child);
      if (entry?.textContent) texts.push(entry.textContent);
      if (entry?.className?.includes?.('availability-record')) acts.push('badge');
      if (entry?.dataset?.act?.startsWith('override')) acts.push(entry.dataset.act);
      for (const name of ['aria-label', 'data-tooltip']) {
        const value = entry?.getAttribute?.(name);
        if (value) texts.push(value);
      }
    });
    assert.deepEqual(acts, []);
    assert.doesNotMatch(texts.join(' '), /Unlimited/);
    assert.equal(h.state().overrides[2], 'unavailable');
  } finally { h.restore(); }
});

test('UX-13 row commands come in named groups and keep Remove apart and last', () => {
  const h = harness();
  try {
    const panel = (id) => {
      let found;
      walk(h.nodes.rows, (entry) => { if (entry.id === `row-actions-${id}`) found = entry; });
      return found;
    };
    const acts = (entry) => {
      const out = [];
      walk(entry, (child) => { if (child.dataset?.act) out.push(child.dataset.act); });
      return out;
    };
    h.view.renderRows();
    assert.equal(panel(2).childNodes.length, 0);
    openRowActions(h, 2);
    assert.equal(panel(1).childNodes.length, 0);
    const groups = panel(2).childNodes;
    assert.deepEqual(groups.map((group) => [group.role ?? null, group.getAttribute('aria-label') ?? null, acts(group)]), [
      ['group', 'Open', ['open', 'info']],
      ['group', 'Order', ['up', 'down']],
      [null, null, ['rate']],
      [null, null, ['defer']],
      [null, null, ['remove']],
    ], 'the retired Marvel Unlimited group is gone');
    // S1: the empty note and rating prompts sit in their own group, which the stylesheet shows on phones only.
    assert.ok(groups[2].className.split(' ').includes('ract-prompts'));
    assert.ok(groups.every((group) => group.className.split(' ')[0] === 'ract-group'));
    let remove;
    walk(panel(2), (child) => { if (child.dataset?.act === 'remove') remove = child; });
    assert.ok(remove.className.split(' ').includes('mini-danger'), 'Remove keeps its danger treatment');

    openRowActions(h, 1);
    assert.deepEqual(panel(1).childNodes.filter(Boolean).map(acts), [['open', 'info'], ['up', 'down'], ['note', 'rate'], ['remove']]);
  } finally { h.restore(); }
});

test('UX05 empty lists retain Search without review filters or no-match results', () => {
  const state = createList(createEmptyState(), { id: 'empty', name: 'Empty' });
  const h = harness({ state });
  try {
    h.view.render();
    assert.equal(h.nodes.readingEmpty.hidden, false);
    assert.equal(h.nodes.full.hidden, true);
    assert.equal(h.nodes.readingFilters.hidden, true);
    assert.equal(h.nodes.rows.childNodes.length, 0);
    assert.deepEqual(h.state().read, {});
  } finally { h.restore(); }
});

test('completed lists suppress queued hero, shelf and continuation banners without hiding the full order', () => {
  const state = setDeferred(seededState(), 'list-a', 3, true);
  const h = harness({ state, isCompleted: () => true });
  try {
    const before = JSON.stringify(h.state());
    h.view.render();
    assert.equal(h.nodes.hero.hidden, true);
    assert.equal(h.nodes.shelfSec.hidden, true);
    assert.equal(h.nodes.allRead.hidden, true);
    assert.equal(h.nodes['all-deferred'].hidden, true);
    assert.equal(h.nodes.readingBody.hidden, false);
    assert.equal(h.nodes.rows.childNodes.filter((entry) => entry.className.split(/\s+/).includes('row')).length, 3);
    assert.equal(h.nodes.ringSub.textContent, '1 of 3 read. 1 skipped');
    assert.equal(JSON.stringify(h.state()), before);
  } finally { h.restore(); }
});

test('completed lists ignore hidden Enter and D shortcuts until explicitly reopened', () => {
  let completed = true;
  const h = harness({ isCompleted: () => completed });
  try {
    h.view.wire();
    h.view.wireShortcuts();
    globalThis.document.activeElement = h.nodes.orderName;
    const before = JSON.stringify(h.state());
    for (const key of ['Enter', 'd', 'D']) {
      globalThis.document.listeners.keydown({ key, preventDefault() { throw new Error('Completed shortcut acted'); } });
    }
    assert.equal(h.calls.launch.length, 0);
    assert.equal(JSON.stringify(h.state()), before);
    completed = false;
    globalThis.document.listeners.keydown({ key: 'Enter', preventDefault() {} });
    assert.equal(h.calls.launch.length, 1);
    globalThis.document.listeners.keydown({ key: 'd', preventDefault() {} });
    assert.ok(h.state().read[2]);
  } finally { h.restore(); }
});

test('completed direct hero actions are guarded while manual rows and honest library removal remain usable', async () => {
  let confirmation;
  const h = harness({
    isCompleted: () => true,
    askConfirm: async (options) => { confirmation = options; return false; },
  });
  try {
    h.view.wire();
    h.view.render();
    const before = JSON.stringify(h.state());
    for (const button of [h.nodes.btnHeroRead, h.nodes.btnHeroDone, h.nodes.heroTitleLink, h.nodes.heroCoverLink, h.nodes['btn-hero-defer']]) {
      button.fire('click', { button: 0, preventDefault() {} });
    }
    assert.equal(h.calls.launch.length, 0);
    assert.equal(h.calls.issueFocus.length, 0);
    assert.equal(JSON.stringify(h.state()), before);
    let manual;
    walk(h.nodes.rows, (entry) => {
      if (entry.dataset?.act === 'read' && Number(entry.dataset.key) === 2) manual = entry;
    });
    assert.ok(manual);
    manual.fire('click');
    assert.ok(h.state().read[2]);
    await h.nodes.btnDeleteList.fire('click');
    assert.equal(confirmation.confirmLabel, 'Remove from library');
    assert.match(confirmation.body, /personal note and custom order.*read progress is kept.*Bundled Reading Lists are unchanged/);
  } finally { h.restore(); }
});

test('reading view exports helpers and keeps forbidden dependencies out of the module', () => {
  assert.equal(typeof createReadingView, 'function');
  assert.equal(typeof commitRows, 'function');
  assert.equal(typeof rowCacheKey, 'function');
  assert.equal(typeof detailsState, 'function');
  assert.equal(typeof detailsHint, 'function');
  assert.equal(typeof DETAILS_BADGE.pending.hint, 'string');

  const main = readFileSync(join(ROOT, 'src/js/main.js'), 'utf8');
  const source = readFileSync(join(ROOT, 'src/js/views/reading.js'), 'utf8');
  assert.match(main, /const readingView = createReadingView\(\{/);
  assert.doesNotMatch(source, /\bfrom\s+['"].*(?:main|storage|api|cache|hydrate|synopsis|reader)\.js['"]/);
  assert.doesNotMatch(source, /\bfrom\s+['"]\.\/(?:issue|home|library|add|data|catalog|progress|recovery)\.js['"]/);
  assert.doesNotMatch(source, /new Store|new MarvelApi|new ResponseCache|new RateLimiter|new Hydrator|new SynopsisRunner/);
});

// #1789: nothing loads a summary any more, so a comic with no refusal to explain leaves no empty
// description box, and a comic with no verified viewer number offers no Story Summary link rather
// than a guessed one.
test('#1789 the hero hides an empty description, still shows a refusal, and links no unlinked summary through Done', () => {
  const state = seededState();
  state.issues[2] = { ...state.issues[2], hydrated: true, detailsRefused: false };
  const h = harness({ state });
  try {
    h.view.wire();
    h.view.render();
    const before = structuredClone(h.state());
    assert.equal(h.nodes.heroDesc.textContent, '');
    assert.equal(h.nodes.heroDesc.hidden, true);
    assert.equal(h.nodes.btnHeroSummary.hidden, true);
    assert.equal(h.nodes.btnHeroSummary.attributes.href, undefined);
    assert.deepEqual(structuredClone(h.state()), before, 'painting the hero changes no saved state');
    h.nodes.btnHeroDone.fire('click');
    h.view.renderHero();
    assert.equal(h.nodes.heroTitle.textContent, 'Issue Three');
    assert.equal(h.nodes.heroDesc.textContent, DETAILS_BADGE.norecord.hint);
    assert.equal(h.nodes.heroDesc.hidden, false);
    assert.equal(h.nodes.btnHeroSummary.hidden, true);
  } finally {
    h.restore();
  }
});

// Warlock Chronicles #8 as the Adam Warlock list publishes it: the provider lists it, the Grand
// Comics Database supplies its date and credits, and the owner chose a note with no label.
test('a comic with Grand Comics Database details shows its note in the description, no badge, and the linked credit', () => {
  const published = JSON.parse(readFileSync(join(ROOT, 'src/data/adam_warlock_reading_order.json'), 'utf8')).items[140];
  // The published shape, and the creator list's, where the provider refused the comic and gave no series.
  for (const comic of [published, { ...published, seriesId: null, seriesName: null, detailsRefused: true }]) {
    let state = createList(createEmptyState(), { id: 'gcd', name: 'Warlock' });
    state = addIssuesToList(state, 'gcd', [{ ...comic, source: 'curated' }, issue(18428, 'Next Issue', { seriesId: 1 })], {}).state;
    const h = harness({ state: setActive(state, 'gcd') });
    try {
      h.view.wire();
      h.view.render();
      assert.equal(h.nodes.heroTitle.textContent, 'Warlock Chronicles (1993) #8');
      assert.equal(h.nodes.heroDesc.textContent,
        'Its release date and credits come from the Grand Comics Database, shared under a Creative Commons license.');
      assert.equal(h.nodes.heroDesc.hidden, false);
      const badges = [];
      const credits = [];
      walk(h.nodes.rows, (entry) => {
        if (/\bbadge-/.test(entry.className ?? '')) badges.push(entry.className);
        if (entry.tag === 'a' && entry.href === 'https://creativecommons.org/licenses/by-sa/4.0/') credits.push(entry);
      });
      assert.deepEqual(badges, [], 'no badge and no tag');
      assert.equal(credits.length, 1, 'the list carries the linked licence credit once');
    } finally {
      h.restore();
    }
  }
});

test('#1241 the reading card hides its facts list for a comic with none and shows it for the next', () => {
  let state = createList(createEmptyState(), { id: 'bare', name: 'Bare list' });
  state = addIssuesToList(state, 'bare', [
    issue(16874, 'No Facts Annual', { onSale: null }),
    issue(16875, 'Dated Issue'),
  ], {}).state;
  const h = harness({ state: setActive(state, 'bare') });
  try {
    h.view.wire();
    h.view.render();
    const before = structuredClone(h.state());
    assert.equal(h.nodes.heroFacts.childNodes.length, 0);
    assert.equal(h.nodes.heroFacts.hidden, true, 'an empty facts list takes no space');
    assert.deepEqual(structuredClone(h.state()), before, 'hiding changes no saved state');
    h.nodes.btnHeroDone.fire('click');
    h.view.renderHero();
    assert.equal(h.nodes.heroFacts.hidden, false, 'the next comic shows its release date');
    assert.ok(h.nodes.heroFacts.childNodes.length > 0);
  } finally {
    h.restore();
  }
});

test('453 legacy temporary-link flags do not add captions or change stored rows', () => {
  let launchable = false;
  const h = harness({ readerPresentation: () => ({ launchable, temporary: launchable }) });
  try {
    h.view.wire();
    h.view.render();
    const state = JSON.stringify(h.state());
    const oldRows = [...h.nodes.rows.childNodes];
    const oldDescription = h.nodes.heroDesc.textContent;
    assert.equal(h.nodes.btnHeroRead.hidden, true);
    launchable = true;
    h.view.refreshReader();
    assert.equal(h.nodes.btnHeroRead.hidden, false);
    assert.equal(h.nodes.btnHeroRead.textContent, 'Find on Marvel Comics');
    assert.match(h.nodes.btnHeroRead.attributes['aria-label'], /^Find on Marvel Comics: Marvel Comics website to find .* \(not a single-comic link\)$/);
    assert.notDeepEqual(h.nodes.rows.childNodes, oldRows, 'effective presentation participates in cache key');
    openRowActions(h);
    const actions = [];
    walk(h.nodes.rows, (entry) => { if (entry.dataset?.act === 'open') actions.push(entry); });
    assert.ok(actions.length);
    for (const action of actions) {
      assert.equal(action.hidden, false);
      // This double keeps append() text in childNodes instead of aggregating textContent.
      assert.equal(action.textContent || action.childNodes.join(''), 'Find on Marvel Comics');
      assert.match(action.attributes['aria-label'], /Marvel Comics website to find .* \(not a single-comic link\)$/);
      action.fire('click', {});
      assert.equal(h.calls.launch.at(-1)[2], 'saved');
    }
    const notices = [];
    for (const container of [h.nodes.rows, h.nodes.shelf]) {
      walk(container, (entry) => {
        if (entry.dataset?.readerTemporary) notices.push(entry);
        if (entry.dataset?.act === 'open') {
          assert.equal(entry.textContent || entry.childNodes.join(''), 'Find on Marvel Comics');
        }
      });
    }
    assert.equal(notices.length, 0);
    launchable = false;
    h.view.refreshReader();
    assert.equal(h.nodes.heroDesc.textContent, oldDescription);
    assert.equal(JSON.stringify(h.state()), state);
  } finally {
    h.restore();
  }
});

test('a saved title-only manual comic has a website action and keeps its checkmark', () => {
  const issueId = -8;
  let state = createList(createEmptyState(), { name: 'Manual comics' });
  const listId = state.listOrder[0];
  state = addIssuesToList(state, listId, [{
    issueId,
    title: 'A manually added comic #1',
    source: 'manual',
    hydrated: true,
  }], {}).state;
  state = markRead(state, issueId, true, 1234);
  const before = JSON.stringify(state);

  const h = harness({
    state,
    readerPresentation: (issue) => ({ launchable: isLaunchable(issue), temporary: false }),
  });
  try {
    h.view.wire();
    h.view.render();
    let action;
    let checkmark;
    openRowActions(h, issueId);
    walk(h.nodes.rows, (entry) => {
      if (entry.dataset?.act === 'open') action = entry;
      if (entry.dataset?.act === 'read') checkmark = entry;
    });

    assert.ok(action);
    assert.equal(action.hidden, false);
    assert.equal(action.textContent || action.childNodes.join(''), 'Find on Marvel Comics');
    assert.match(action.attributes['aria-label'], /^Find on Marvel Comics:/);
    assert.equal(checkmark.attributes['aria-pressed'], 'true');
    action.fire('click', { preventDefault() {} });
    assert.equal(h.calls.launch.length, 1);
    assert.equal(h.calls.launch[0][0].issueId, issueId);
    assert.equal(h.state().read[issueId], 1234);
    assert.equal(JSON.stringify(h.state()), before);
  } finally {
    h.restore();
  }
});

test('wire and render build reading controls and call launch inside the same gesture turn', () => {
  const h = harness();
  const originalWindow = globalThis.window;
  const originalStyle = globalThis.getComputedStyle;
  try {
    h.view.wire();
    h.view.render();

    assert.equal(h.nodes.orderName.textContent, 'List A');
    assert.equal(h.nodes.listNote.textContent, 'List note');
    assert.equal(h.nodes.btnListNote.textContent, 'Edit note');
    assert.equal(h.nodes.heroTitle.textContent, 'Issue Two');
    assert.equal(h.nodes.btnHeroRead.textContent, 'Find on Marvel Comics');
    assert.equal(h.nodes.btnHeroRead.attributes['aria-label'],
      'Find on Marvel Comics: Marvel Comics website to find Issue Two (not a single-comic link)');
    assert.equal(h.nodes.heroReadingOptions.hidden, true);
    assert.equal(h.nodes.readingFilters.querySelectorAll('input[name="filter"]').length, READING_FILTERS.length);
    assert.equal(typeof h.nodes.btnHeroRead.listeners.click[0], 'function');

    h.calls.launch.length = 0;
    h.nodes.btnHeroRead.fire('click', { preventDefault() {} });
    assert.equal(h.calls.launch.length, 1, 'launch must happen during the click, not after a later tick');
    assert.equal(h.calls.launch[0][0].title, 'Issue Two');

    let navigationPrevented = false;
    h.nodes.saveEducationSettings.fire('click', {
      button: 0, preventDefault() { navigationPrevented = true; },
    });
    assert.equal(navigationPrevented, true);
    assert.deepEqual(h.calls.showView.at(-1), { name: 'data', opts: { push: true } });
    h.nodes.btnHydrate.fire('click');
    h.nodes.btnCancelHydrate.fire('click');
    assert.deepEqual(h.calls.hydrate, ['list-a', 'cancel']);
    let toggle;
    walk(h.nodes.rows, (control) => { if (!toggle && control.dataset?.act === 'more') toggle = control; });
    assert.ok(toggle);
    const actions = toggle.parentNode;
    const scrolls = [];
    globalThis.window = { innerHeight: 900, scrollBy: (options) => scrolls.push(options) };
    let outline = 5;
    globalThis.getComputedStyle = () => ({ outlineWidth: `${outline - 2}px`, outlineOffset: '2px' });
    toggle.getBoundingClientRect = () => ({ left: 42, right: 278, top: 120.125, bottom: 164.125 });
    const filters = h.nodes.readingFilters;
    let bounds = { left: 17, right: 303, top: 0, bottom: 133.171875 };
    filters.getBoundingClientRect = () => bounds;
    const before = JSON.stringify(h.state());
    const announcements = h.calls.announce.length;
    const launches = h.calls.launch.length;
    for (const config of [
      { bottom: 133.171875, outline: 5, delta: 115.125 - 133.171875 },
      { bottom: 280.5, outline: 9, delta: 111.125 - 280.5 },
      { bottom: 280.5, hidden: true },
      { bottom: 90 },
      { bottom: 280.5, left: 290 },
    ]) {
      outline = config.outline ?? 5;
      bounds = { left: config.left ?? 17, right: 303, top: 0, bottom: config.bottom };
      filters.hidden = config.hidden ?? false;
      toggle.fire('click');
      assert.equal(actions.classList.contains('is-open'), true);
      let prevented = false;
      const count = scrolls.length;
      actions.fire('keydown', { key: 'Escape', preventDefault() { prevented = true; } });
      assert.equal(prevented, true);
      assert.equal(globalThis.document.activeElement, toggle, 'Escape retains the exact More toggle');
      assert.equal(actions.classList.contains('is-open'), false);
      assert.deepEqual(toggle.scrolled, { block: 'nearest' }, 'nearest reveal retains bottom clearance');
      assert.deepEqual(scrolls.slice(count), config.delta === undefined ? []
        : [{ top: config.delta, left: 0, behavior: 'instant' }]);
    }
    assert.equal(JSON.stringify(h.state()), before);
    assert.equal(h.calls.announce.length, announcements);
    assert.equal(h.calls.launch.length, launches);
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
    if (originalStyle === undefined) delete globalThis.getComputedStyle;
    else globalThis.getComputedStyle = originalStyle;
    h.restore();
  }
});

test('441 Reading distinguishes empty, partial and completed lists without changing state', () => {
  for (const phase of ['empty', 'partial', 'completed']) {
    let state = createList(createEmptyState(), { id: 'empty-441', name: 'Empty 441' });
    if (phase !== 'empty') {
      state = addIssuesToList(state, 'empty-441', [issue(1, 'First'), issue(2, 'Second')]).state;
      state = markRead(state, 1, true);
      if (phase === 'completed') state = markRead(state, 2, true);
    }
    state = setActive(state, 'empty-441');
    const before = structuredClone(state);
    const h = harness({ state });
    try {
      h.view.render();
      assert.equal(h.nodes.readingEmpty.hidden, phase !== 'empty', phase);
      assert.equal(h.nodes.allRead.hidden, true, 'the shared completion view owns all-read presentation');
      assert.equal(h.nodes.hero.hidden, phase !== 'partial', phase);
      assert.equal(h.nodes.heroTitle.textContent, phase === 'partial' ? 'Second' : 'Nothing up next');
      assert.equal(h.nodes.ringSub.textContent, {
        empty: 'Nothing in this list', partial: '1 of 2 read', completed: 'All read',
      }[phase]);
      if (phase === 'partial') {
        // The hero's row carries the count with the figure set apart, and its bar to match (#876).
        const [figure, lead, end] = h.nodes.heroProgressCount.childNodes;
        assert.equal(figure.tag, 'b');
        assert.equal(figure.className, 'glance-n');
        assert.equal(figure.textContent, '1');
        assert.equal(lead, ' of 2 ');
        assert.deepEqual([end.tag, end.className, end.textContent], ['span', 'glance-end', 'read']);
        assert.equal(h.nodes.heroProgressFill.style['--glance-share'], '50.0%');
        assert.equal(h.nodes.heroProgress.attributes['aria-hidden'], undefined);
      }
      assert.equal(h.nodes.ringWrap.hidden, phase === 'partial', 'one progress display per state');
      assert.deepEqual(structuredClone(h.state()), before, 'render must not add or mark issues');
      assert.deepEqual(h.calls.launch, []);
    } finally {
      h.restore();
    }
  }
});

test('441 removing the last issue restores the empty state without deleting the list or progress', () => {
  let state = createList(createEmptyState(), { id: 'last-441', name: 'Last 441' });
  state = addIssuesToList(state, 'last-441', [issue(1, 'Last issue')]).state;
  state = markRead(state, 1, true);
  state = setActive(state, 'last-441');
  const h = harness({ state });
  try {
    h.view.render();
    assert.equal(h.nodes.allRead.hidden, true);
    let remove;
    openRowActions(h);
    walk(h.nodes.rows, (entry) => {
      if (entry.dataset?.act === 'remove') remove = entry;
    });
    assert.ok(remove, 'the rendered row must expose a real removal action');
    remove.fire('click');
    const afterRemoval = structuredClone(h.state());
    h.view.render();
    assert.equal(h.nodes.readingEmpty.hidden, false);
    assert.equal(h.nodes.allRead.hidden, true);
    assert.equal(h.nodes.hero.hidden, true);
    assert.equal(h.nodes.ringWrap.hidden, false);
    assert.deepEqual(h.state().lists['last-441'].itemIds, []);
    assert.deepEqual(h.state().read, state.read, 'removal does not discard global reading progress');
    assert.deepEqual(structuredClone(h.state()), afterRemoval, 'render is read-only after removal too');
  } finally {
    h.restore();
  }
});

test('wireShortcuts keeps Reading-local launch and done actions inside the view', () => {
  const h = harness();
  try {
    h.view.wireShortcuts();
    const event = { key: 'Enter', preventDefault() { this.prevented = true; }, altKey: false, ctrlKey: false, metaKey: false };
    globalThis.document.listeners.keydown(event);
    assert.equal(event.prevented, true);
    assert.equal(h.calls.launch.length, 1);

    const done = { key: 'd', preventDefault() { this.prevented = true; }, altKey: false, ctrlKey: false, metaKey: false };
    globalThis.document.listeners.keydown(done);
    assert.equal(done.prevented, true);
    assert.match(h.calls.announce[0], /Issue Two marked read/);
  } finally {
    h.restore();
  }
});

test('Done and D retire the reader hint, and Enter places it beside the hero Read', () => {
  const h = harness();
  try {
    h.view.wire();
    h.view.wireShortcuts();
    h.view.render();
    globalThis.document.listeners.keydown({ key: 'Enter', preventDefault() {}, altKey: false, ctrlKey: false, metaKey: false });
    assert.equal(h.calls.launch.length, 1);
    assert.equal(h.calls.launch[0][3], h.nodes.btnHeroRead, 'Enter launches what the hero offers, so its hint goes there');
    h.nodes.btnHeroRead.fire('click', { preventDefault() {} });
    assert.equal(h.calls.launch.length, 2);
    assert.equal(h.calls.launch[1][3], undefined, 'a click names its own control through the event');
    assert.equal(h.calls.retireReaderHelp, 0, 'reading and rendering leave the hint in place');
    h.nodes.btnHeroDone.fire('click');
    assert.equal(h.calls.retireReaderHelp, 1, 'Done retires the hint');
    assert.ok(h.state().read['2'], 'and still marks the comic it was pressed for');
    globalThis.document.listeners.keydown({ key: 'd', preventDefault() {}, altKey: false, ctrlKey: false, metaKey: false });
    assert.equal(h.calls.retireReaderHelp, 2, 'D retires the hint');
    assert.ok(h.state().read['3']);
  } finally {
    h.restore();
  }
});

test('disabled D leaves progress and the key alone, while re-enabled D works on Done next', () => {
  const h = harness();
  try {
    h.view.wire();
    h.view.wireShortcuts();
    h.settings.readingShortcut = false;
    globalThis.document.activeElement = { tagName: 'BUTTON' };
    const before = h.state();
    for (const key of ['d', 'D']) {
      const event = { key, preventDefault() { this.prevented = true; } };
      globalThis.document.listeners.keydown(event);
      assert.equal(event.prevented, undefined);
      assert.equal(h.state(), before);
      assert.equal(h.calls.announce.length, 0);
    }
    h.nodes.btnHeroDone.fire('click');
    assert.ok(h.state().read['2'], 'the button remains usable with D off');
    h.settings.readingShortcut = true;
    globalThis.document.listeners.keydown({ key: 'D', preventDefault() {} });
    assert.ok(h.state().read['3'], 'D still works after clicking Done next');
  } finally {
    h.restore();
  }
});

test('repeated D keydown never saves or announces another issue, but a fresh press does', () => {
  const h = harness();
  try {
    h.view.wireShortcuts();
    const press = (repeat) => {
      const event = { key: 'd', repeat, preventDefault() { this.prevented = true; } };
      globalThis.document.listeners.keydown(event);
      return event;
    };
    assert.equal(press(false).prevented, true);
    const afterFirst = h.state();
    for (let i = 0; i < 3; i += 1) {
      assert.equal(press(true).prevented, undefined);
      assert.equal(h.state(), afterFirst);
      assert.equal(h.calls.announce.length, 1);
    }
    assert.equal(press(false).prevented, true);
    assert.ok(h.state().read['3']);
    assert.equal(h.calls.announce.length, 2);
  } finally {
    h.restore();
  }
});

test('enabled reading shortcuts retain typing, modifier, dialog and native Enter guards', () => {
  let current = true;
  const h = harness({ isCurrent: () => current });
  try {
    h.view.wireShortcuts();
    const before = h.state();
    const refused = (key, extra = {}) => {
      const event = { key, ...extra, preventDefault() { this.prevented = true; } };
      globalThis.document.listeners.keydown(event);
      assert.equal(event.prevented, undefined);
      assert.equal(h.state(), before);
      assert.equal(h.calls.launch.length, 0);
    };
    for (const target of [
      { tagName: 'INPUT', type: 'search' }, { tagName: 'TEXTAREA' },
      { tagName: 'SELECT' }, { tagName: 'DIV', isContentEditable: true },
    ]) {
      globalThis.document.activeElement = target;
      refused('d');
      refused('Enter');
    }
    for (const target of [{ tagName: 'BUTTON' }, { tagName: 'A', href: 'https://example.test' }]) {
      globalThis.document.activeElement = target;
      refused('Enter');
    }
    globalThis.document.activeElement = null;
    for (const modifier of ['ctrlKey', 'altKey', 'metaKey']) refused('d', { [modifier]: true });
    h.setDialogOpen(true);
    refused('d');
    refused('Enter');
    h.setDialogOpen(false);
    current = false;
    refused('d');
    refused('Enter');
    current = true;
    globalThis.document.listeners.keydown({ key: 'Enter', preventDefault() {} });
    assert.equal(h.calls.launch.length, 1, 'unclaimed Enter still launches synchronously');
  } finally {
    h.restore();
  }
});

test('renderRows reuses cached nodes until the list, day, or cover setting changes', () => {
  const RealDate = Date;
  const restoreDate = installDate('2025-01-01T12:00:00');
  const h = harness({ fullOpen: true });
  try {
    h.view.renderRows();
    const firstRow = h.nodes.rows.childNodes.find((entry) => entry.className?.includes('row'));
    const firstPaints = h.calls.paintCover;

    h.view.renderRows();
    const secondRow = h.nodes.rows.childNodes.find((entry) => entry.className?.includes('row'));
    assert.equal(secondRow, firstRow);
    assert.equal(h.calls.paintCover, firstPaints, 'cached rows should not repaint unchanged covers');

    restoreDate();
    const restoreNextDate = installDate('2025-01-02T12:00:00');
    h.view.renderRows();
    const thirdRow = h.nodes.rows.childNodes.find((entry) => entry.className?.includes('row'));
    assert.notEqual(thirdRow, firstRow);

    h.settings.covers = false;
    h.view.renderRows();
    const fourthRow = h.nodes.rows.childNodes.find((entry) => entry.className?.includes('row'));
    assert.notEqual(fourthRow, thirdRow);
    const afterCovers = h.calls.paintCover;

    h.setActive('list-b');
    h.view.renderRows();
    const otherListRow = h.nodes.rows.childNodes.find((entry) => entry.className?.includes('row'));
    assert.notEqual(otherListRow, fourthRow);
    assert.ok(h.calls.paintCover > afterCovers);

    restoreNextDate();
  } finally {
    h.restore();
    globalThis.Date = RealDate;
  }
});

test('hydration status painting stays behind injected announcers and button state', () => {
  let hydrateActive = false;
  const h = harness({
    isHydrationActive: () => hydrateActive,
  });
  try {
    h.view.wire();
    h.view.render();

    hydrateActive = true;
    h.view.renderHydration({ phase: 'running', done: 1, total: 3 });
    assert.equal(h.nodes.hydrationStatus.hidden, false);
    assert.equal(h.nodes.hydrationStatus.textContent, 'Fetching details 1 of 3…');
    assert.deepEqual(h.calls.announceState.at(-1), { name: 'hydration', value: 'running', msg: 'running' });
    assert.equal(h.nodes.btnCancelHydrate.hidden, false);
    assert.equal(typeof h.view.renderSynopsis, 'undefined', 'there is no synopsis run left to paint');
  } finally {
    h.restore();
  }
});

test('delete keeps the chosen list buffered, ignores stale catalog ids, and clears on matching replacement', async () => {
  let resolveConfirm;
  const confirm = new Promise((resolve) => { resolveConfirm = resolve; });
  const h = harness({ askConfirm: async () => confirm });
  try {
    h.view.wire();
    const deleting = h.nodes.btnDeleteList.fire('click');
    h.setActive('list-b');
    resolveConfirm(true);
    await deleting;

    assert.equal(Boolean(h.state().lists['list-a']), false);
    assert.equal(Boolean(h.state().lists['list-b']), true);
    const notice = h.calls.notify.at(-1);
    assert.match(notice.msg, /Removed List A from your library/);

    assert.equal(h.view.forgetDeletedFor('cat-b', 'List B'), null);
    notice.action.onClick();
    assert.equal(Boolean(h.state().lists['list-a']), true, 'a stale catalog write must not spend the undo for another order');

    h.setActive('list-a');
    await h.nodes.btnDeleteList.fire('click');
    const second = h.calls.notify.at(-1);
    const message = h.view.forgetDeletedFor('cat-a', 'Catalog copy');
    assert.match(message, /Catalog copy is back from the catalog/);
    second.action.onClick();
    assert.equal(Boolean(h.state().lists['list-a']), false, 'a matching catalog replacement spends the buffered undo');
  } finally {
    h.restore();
  }
});

test('undo delete stays inside the view through retry, dismiss, and controller invalidation', async () => {
  const h = harness();
  try {
    h.view.wire();
    await h.nodes.btnDeleteList.fire('click');
    const deleted = h.calls.notify.at(-1);

    h.setWriteFailures(1);
    deleted.action.onClick();
    const failed = h.calls.notify.at(-1);
    assert.match(failed.msg, /could not be put back/);
    assert.equal(Boolean(h.state().lists['list-a']), false);

    failed.action.onClick();
    assert.equal(Boolean(h.state().lists['list-a']), true);
    assert.match(h.calls.announce.at(-1), /back in your library/);

    await h.nodes.btnDeleteList.fire('click');
    const again = h.calls.notify.at(-1);
    again.dismiss.onClick();
    again.action.onClick();
    assert.equal(Boolean(h.state().lists['list-a']), false, 'dismiss spends the undo instead of hiding its notice only');

    h.view.forgetDeleted();
    assert.equal(h.calls.clearNotice.at(-1), 'undo-delete');
  } finally {
    h.restore();
  }
});

test('arriving with no list leaves focus alone, while removing the active list still focuses Home', async () => {
  const arrival = harness({ state: createEmptyState() });
  try {
    arrival.nodes.viewRead.hidden = true;
    arrival.view.render();
    assert.equal(arrival.nodes.orderSub.textContent, 'Curated Reading Lists, tracked locally.',
      'Marvel Unlimited is gone, so the subtitle no longer promises its reader');
    assert.deepEqual(arrival.calls.showView.filter((call) => call.name), [{ name: 'home', opts: { focus: false } }],
      'boot renders before any view is shown, so there is no reading view to leave');
  } finally {
    arrival.restore();
  }

  let solo = createList(createEmptyState(), { id: 'solo', name: 'Solo' });
  solo = setActive(addIssuesToList(solo, 'solo', [issue(1, 'Issue One')], {}).state, 'solo');
  const h = removalHarness({ state: solo });
  try {
    h.calls.showView.length = 0;
    h.nodes.btnDeleteList.focus();
    await h.nodes.btnDeleteList.fire('click');
    assert.equal(Boolean(h.state().lists.solo), false);
    assert.deepEqual(h.calls.showView.filter((call) => call.name), [{ name: 'home', opts: { focus: true } }],
      'the reader was on the reading view, so the Home heading takes focus');
  } finally {
    h.restore();
  }
});

test('main constructs Reading once and delegates reading-owned work through the view', () => {
  const main = readFileSync(join(ROOT, 'src/js/main.js'), 'utf8');
  assert.equal((main.match(/const readingView = createReadingView\(\{/g) ?? []).length, 1);
  for (const pattern of [
    /readingView\.render\(\)/,
    /readingView\.wire\(\)/,
    /readingView\.wireShortcuts\(\)/,
    /readingView\.filterTraversalSnapshot\(\{ push \}\)/,
    /readingView\.currentFilter\(\)/,
    /readingView\.endFilterRun\(\{ commit: false \}\)/,
    /readingView\.setFilterAddressed\(route\.filter !== null\)/,
    /const filterFallback = view === 'universes' \|\| view === 'universe' \|\| view === 'creators'\s*\? readingView\.currentFilter\(\) : filterIfAbsent;\s*readingView\.setFilter\(route\.filter \?\? filterFallback\)/,
    /readingView\.setFullOrderFromRoute\(openFromRoute\)/,
    /readingView\.renderHydration\(status\)/,
    /readingView\.forgetDeleted\(\)/,
    /readingView\.forgetDeletedFor\(catalogId, order\.name\)/,
    /function showView\([^)]*\) \{[\s\S]*?retireReaderHelp\(\); readingView\.retireDoneResult\(\);/,
  ]) {
    assert.match(main, pattern);
  }
});

function removalHarness(overrides = {}) {
  const storage = {
    map: new Map([[KEY, JSON.stringify(exportBackup(overrides.state ?? seededState()))]]),
    writes: [],
    failWrites: 0,
    failKey: null,
    restoreMode: null,
    unreadable: false,
    thirdParty: null,
    getItem(key) {
      if (key === KEY && this.unreadable) throw new Error('Unknown saved state');
      return this.map.get(key) ?? null;
    },
    setItem(key, value) {
      this.writes.push(key);
      if (key === this.failKey || (key === KEY && this.failWrites > 0)) {
        if (key === KEY) this.failWrites -= 1;
        throw new DOMException('Refused fixture write', 'QuotaExceededError');
      }
      if (key === KEY && this.restoreMode === 'unchanged') return;
      this.map.set(key, key === KEY && this.restoreMode === 'third-party' ? this.thirdParty : String(value));
      if (key === KEY && this.restoreMode === 'unknown') this.unreadable = true;
    },
    removeItem(key) { this.map.delete(key); },
  };
  const store = new Store({ storage });
  store.load();
  const h = harness({ ...overrides, store });
  h.view.wire();
  h.view.render();
  return { ...h, store, storage };
}

function removalAction(h, issueId) {
  openRowActions(h, issueId);
  let found;
  walk(h.nodes.rows, (entry) => {
    if (entry.dataset?.act === 'remove' && Number(entry.dataset.key) === issueId) found = entry;
  });
  assert.ok(found, `Remove control for ${issueId} exists`);
  return found;
}

function removalOffer(h) {
  const notice = h.notices.get('undo-remove');
  assert.ok(notice?.action, 'the saved removal offers an actionable Undo');
  assert.equal(notice.dismiss.label, 'Dismiss');
  return notice;
}

function galaRemovalState() {
  let state = createEmptyState();
  for (const [id, catalogId, from] of [
    ['list-a', 'emma-frost-reading-order', -161133952],
    ['list-b', 'hope-summers-reading-order', -447689596],
  ]) {
    state = createList(state, { id, catalogId, name: id });
    state = addIssuesToList(state, id, [issue(1, 'Before'), issue(from, 'X-Men: Hellfire Gala (2023) #1'), issue(3, 'After')]).state;
    state = markRead(setIssueNote(state, from, 'Same saved note'), from, true, 1700000000123);
    state.lists[id].collectedIn = { [from]: `${id} book` };
    state.lists[id].deferredIssueIds = [from];
  }
  return setActive(state, 'list-a');
}

test('removal Undo preserves pre-existing conflicts and restores both removal kinds exactly', async () => {
  for (const [catalogId, from, to, title, appViewer] of [
    ['emma-frost-reading-order', -161133952, 115803, 'X-Men: Hellfire Gala (2023) #1'],
    ['wolverine-reading-order', -1224479109, 16114, 'Cable & Deadpool #44'],
    [null, viewerKey('9350'), 16114, 'Cable & Deadpool #44', '9350'],
  ]) for (const kind of ['list', 'issue']) {
    let state = createList(createEmptyState(), { id: 'source', name: 'Source', catalogId });
    state = addIssuesToList(state, 'source', [{ issueId: from, title, appViewer }]).state;
    state = createList(state, { id: 'mine', name: 'Mine' });
    state = addIssuesToList(state, 'mine', [issue(to, title), issue(4, 'After')]).state;
    state = markRead(markRead(state, from, true, 1700000000123), to, true, 1700000000456);
    state = setListNote(state, 'mine', 'My saved list note');
    state.lists.mine.collectedIn = { [to]: 'My book' };
    state.lists.mine.deferredIssueIds = [to];
    const h = removalHarness({ state: setActive(state, 'mine'), fullOpen: true });
    try {
      const before = h.state();
      if (kind === 'list') await h.nodes.btnDeleteList.fire('click');
      else removalAction(h, to).fire('click');
      const noticeKey = kind === 'list' ? 'undo-delete' : 'undo-remove';
      const offer = h.notices.get(noticeKey);
      assert.ok(offer?.action);
      offer.action.onClick();
      assert.deepEqual(h.state(), before, `${kind} Undo preserves both conflicting records and the exact saved list`);
      assert.equal(h.notices.has(noticeKey), false);
      assert.match(h.calls.announce.at(-1), /is back/);
    } finally { h.restore(); }
  }
});

test('Gala removal Undo settles both buffer kinds, retains a failed save and restores canonical focus', async () => {
  for (const kind of ['list', 'issue']) {
    const h = removalHarness({ state: galaRemovalState(), fullOpen: true });
    try {
      if (kind === 'list') await h.nodes.btnDeleteList.fire('click');
      else removalAction(h, -161133952).fire('click');
      const noticeKey = kind === 'list' ? 'undo-delete' : 'undo-remove';
      const offer = h.notices.get(noticeKey);
      assert.deepEqual(h.store.reconcileIdentities(), { ok: true, changed: true });
      const bytes = h.storage.getItem(KEY);
      h.storage.failWrites = 1;
      offer.action.onClick();
      assert.equal(h.storage.getItem(KEY), bytes);
      const retry = h.notices.get(noticeKey);
      assert.match(retry.msg, /could not be put back/);
      assert.doesNotMatch(h.calls.announce.at(-1) ?? '', /is back/);
      retry.action.onClick();
      const after = h.state();
      assert.deepEqual(after.lists['list-a'].itemIds, [1, 115803, 3]);
      assert.equal(after.lists['list-a'].collectedIn[115803], 'list-a book');
      assert.deepEqual(after.lists['list-a'].deferredIssueIds, [115803]);
      assert.equal(after.read[115803], 1700000000123);
      assert.equal(after.notes[-161133952], undefined);
      assert.equal(h.notices.has(noticeKey), false);
      assert.match(h.calls.announce.at(-1), /is back/);
      if (kind === 'issue') assert.equal(Number(globalThis.document.activeElement.dataset.key), 115803);
      const restored = h.storage.getItem(KEY);
      offer.action.onClick();
      assert.equal(h.storage.getItem(KEY), restored, 'an old control cannot repeat the insertion');
    } finally { h.restore(); }
  }
});

test('Gala removal Undo keeps both buffers on a conflict no-op and retries only after it is cleared', async () => {
  for (const kind of ['list', 'issue']) {
    const h = removalHarness({ state: galaRemovalState(), fullOpen: true });
    try {
      if (kind === 'list') await h.nodes.btnDeleteList.fire('click');
      else removalAction(h, -161133952).fire('click');
      const noticeKey = kind === 'list' ? 'undo-delete' : 'undo-remove';
      const offer = h.notices.get(noticeKey);
      assert.equal(h.store.reconcileIdentities().changed, true);
      h.store.update((state) => setIssueNote(state, -161133952, 'A different source note'));
      const bytes = h.storage.getItem(KEY);
      const writes = h.storage.writes.length;
      offer.action.onClick();
      assert.equal(h.store.lastUpdateOk, true, 'Store regards the refused unchanged candidate as a successful no-op');
      assert.equal(h.storage.getItem(KEY), bytes);
      assert.equal(h.storage.writes.length, writes);
      const retry = h.notices.get(noticeKey);
      assert.match(retry.msg, /could not be put back/);
      assert.doesNotMatch(h.calls.announce.at(-1) ?? '', /is back/);
      h.store.update((state) => setIssueNote(state, -161133952, ''));
      retry.action.onClick();
      assert.deepEqual(h.state().lists['list-a'].itemIds, [1, 115803, 3]);
      assert.equal(h.state().notes[115803], 'Same saved note');
      assert.equal(h.notices.has(noticeKey), false);
    } finally { h.restore(); }
  }
});

test('#1243 Reading List options sit above Coming up only while a comic is up next', () => {
  const h = removalHarness();
  try {
    const options = h.nodes.readingListOptions;
    const body = h.nodes.readingBody.childNodes;
    const aboveShelf = () => !h.nodes.hero.contains(options) && h.nodes.shelfSec.previousElementSibling === options
      && body.indexOf(h.nodes.hero) < body.indexOf(options);
    assert.ok(aboveShelf(), 'queued comic puts the options between its card and Coming up');
    assert.equal(options.getAttribute('data-keep-uncovered'), undefined);
    h.nodes['btn-hero-defer'].fire('click');
    h.nodes['btn-hero-defer'].fire('click');
    assert.equal(h.nodes['all-deferred'].hidden, false);
    assert.equal(h.nodes.listNote.nextElementSibling, options, 'with nothing up next the options join the list note');
    h.setPhone(true);
    assert.equal(h.nodes.readingOverview.nextElementSibling, options, 'phone keeps them after the overview');
    h.setPhone(false);
    assert.equal(h.nodes.listNote.nextElementSibling, options);
    h.store.update((state) => setDeferred(state, 'list-a', 2, false));
    assert.ok(aboveShelf(), 'resuming a comic returns the options above Coming up');
    h.nodes.shelfSec.hidden = true;
    h.setPhone(true);
    h.setPhone(false);
    assert.ok(aboveShelf(), 'a hidden Coming up still leaves the options directly under the card');
    h.store.update((state) => setActive(createList(state, { id: 'empty', name: 'Empty list' }), 'empty'));
    assert.equal(h.nodes.readingEmpty.hidden, false);
    assert.equal(h.nodes.listNote.nextElementSibling, options, 'empty list keeps the list-context placement');
    assert.equal(options.getAttribute('data-keep-uncovered'), undefined);
  } finally { h.restore(); }
});

test('#1243 rendering the hero alone keeps an empty Coming up hidden under the last comic', () => {
  const h = removalHarness({ state: markRead(markRead(seededState(), 1, true), 2, true) });
  try {
    assert.equal(h.nodes.heroTitle.textContent, h.state().issues[3].title);
    assert.equal(h.nodes.shelfSec.hidden, true, 'nothing follows the last comic');
    h.view.renderHero();
    assert.equal(h.nodes.shelfSec.hidden, true, 'a route arrival does not bring back an empty Coming up');
    assert.equal(h.nodes.shelfSec.previousElementSibling, h.nodes.readingListOptions);
  } finally { h.restore(); }
});

test('Coming up shows the next four comics while the full Reading List keeps every one', () => {
  const extra = Array.from({ length: 8 }, (_, index) => issue(10 + index, `Extra ${index + 1}`));
  const h = removalHarness({ state: addIssuesToList(seededState(), 'list-a', extra).state });
  try {
    assert.equal(h.nodes.heroTitle.textContent, 'Issue Two');
    assert.equal(h.nodes.shelf.childNodes.length, 4);
    assert.equal(h.nodes.shelfNote.textContent, '4 comics');
    assert.equal(h.nodes.shelfSec.hidden, false);
    h.nodes.full.open = true;
    h.view.renderRows();
    assert.equal(h.nodes.rows.childNodes.filter((entry) => entry.className.split(/\s+/).includes('row')).length, 11,
      'every comic, the read one included, stays in the full list');
  } finally { h.restore(); }
});

test('the up-next title and cover open the comic details, and the title is what Back returns to', () => {
  const h = removalHarness();
  try {
    const { heroTitleLink: title, heroCoverLink: cover } = h.nodes;
    assert.equal(h.nodes.heroTitle.textContent, 'Issue Two');
    const href = title.getAttribute('href');
    assert.deepEqual(parseRoute(href), { view: 'issue', issueId: 2, context: { kind: 'list', id: 'list-a' } });
    assert.equal(cover.getAttribute('href'), href, 'the cover goes to the same details');
    assert.deepEqual({ ...title.dataset }, { focusSource: 'hero', issueId: '2', contextId: 'list-a' });
    assert.equal(cover.dataset.focusSource, undefined, 'Back would land on a link hidden from assistive technology');
    const opener = { view: 'read', surface: 'hero', issueId: 2, contextId: 'list-a' };
    for (const link of [title, cover]) {
      h.calls.issueFocus.length = 0;
      let prevented = false;
      link.fire('click', { button: 0, ctrlKey: true, preventDefault() { prevented = true; } });
      assert.equal(prevented, false, 'a modified click is left to the browser');
      assert.equal(h.calls.issueFocus.length, 0);
      link.fire('click', { button: 0, preventDefault() { prevented = true; } });
      assert.equal(prevented, true);
      assert.deepEqual(h.calls.issueFocus, [[2, { kind: 'list', id: 'list-a' }, opener]]);
    }
    h.nodes.btnHeroDone.fire('click');
    h.nodes.btnHeroDone.fire('click');
    assert.equal(h.nodes.heroTitle.textContent, 'Nothing up next');
    assert.equal(title.getAttribute('href'), undefined, 'the placeholder heading is not a link');
    assert.equal(cover.getAttribute('href'), undefined);
    assert.equal(title.dataset.focusSource, undefined);
  } finally { h.restore(); }
});

test('510 Reading deferral, Done, shelf and review agree without false completion or source changes', () => {
  const h = removalHarness({ fullOpen: false, state: markRead(seededState(), 1, false) });
  try {
    const ids = [...h.state().lists['list-a'].itemIds];
    h.nodes['btn-hero-defer'].fire('click');
    assert.equal(isDeferred(h.state(), 'list-a', 1), true);
    assert.equal(h.nodes.heroTitle.textContent, h.state().issues[2].title);
    assert.equal(h.nodes.shelf.childNodes.length, 1);
    h.nodes['btn-hero-defer'].fire('click');
    h.nodes.btnHeroDone.fire('click');
    assert.equal(h.nodes.allRead.hidden, true);
    assert.equal(h.nodes['all-deferred'].hidden, false);
    assert.equal(globalThis.document.activeElement, h.nodes['all-deferred-h']);
    assert.match(h.calls.announce.at(-1), /Only skipped comics left\. 2 unread comics are skipped\./);
    assert.deepEqual(listReadingProgress(h.state(), 'list-a'), { read: 1, total: 3, deferred: 2, queued: 0 });
    assert.deepEqual(h.state().lists['list-a'].itemIds, ids);
    h.nodes['btn-review-deferred'].fire('click');
    assert.equal(h.nodes.full.open, true);
    assert.equal(h.view.currentFilter(), 'deferred');
    assert.equal(globalThis.document.activeElement.value, 'deferred');
    assert.deepEqual(h.calls.showView.at(-1), { name: 'read', opts: { push: true, focus: false } });
    const actions = [];
    openRowActions(h);
    walk(h.nodes.rows, (entry) => { if (entry.dataset?.act === 'defer') actions.push(entry); });
    assert.equal(actions.length, 2);
    actions[0].fire('click');
    assert.equal(isDeferred(h.state(), 'list-a', 1), false);
    assert.equal(h.nodes.heroTitle.textContent, h.state().issues[1].title);
    assert.deepEqual(h.state().lists['list-a'].itemIds, ids);
  } finally { h.restore(); }
});

test('510 failed deferral keeps the same hero, focus and bytes without a success announcement', () => {
  const h = removalHarness();
  try {
    h.nodes['btn-hero-defer'].focus();
    const before = h.storage.getItem(KEY);
    const title = h.nodes.heroTitle.textContent;
    h.storage.failWrites = 1;
    h.nodes['btn-hero-defer'].fire('click');
    assert.equal(h.storage.getItem(KEY), before);
    assert.equal(h.nodes.heroTitle.textContent, title);
    assert.equal(globalThis.document.activeElement, h.nodes['btn-hero-defer']);
    assert.match(h.calls.announce.at(-1), /could not be saved/);
  } finally { h.restore(); }
});

test('510 membership Undo retains later member choices and latent intent through global read changes', () => {
  const h = removalHarness();
  try {
    h.store.update((state) => setDeferred(state, 'list-a', 2));
    removalAction(h, 2).fire('click');
    const offer = removalOffer(h);
    h.store.update((state) => markRead(setDeferred(state, 'list-a', 3), 2, true, 510));
    assert.equal(removalOffer(h), offer);
    offer.action.onClick();
    assert.deepEqual(h.state().lists['list-a'].deferredIssueIds, [2, 3]);
    assert.equal(h.state().read[2], 510);
    assert.equal(listReadingProgress(h.state(), 'list-a').deferred, 1);
    h.store.update((state) => markRead(state, 2, false));
    assert.equal(listReadingProgress(h.state(), 'list-a').deferred, 2);
  } finally { h.restore(); }
});

test('444 removal Undo survives synchronous Store repaint without replaying later metadata or progress', () => {
  const h = removalHarness();
  try {
    removalAction(h, 2).fire('click');
    const offer = removalOffer(h);
    assert.equal(offer.action.label, 'Undo remove');
    assert.deepEqual(h.state().lists['list-a'].itemIds, [1, 3]);
    assert.equal(h.state().lists['list-a'].collectedIn[2], undefined);
    assert.match(offer.msg, /Reading progress was kept/);
    assert.equal(h.calls.storeChanges.length, 1, 'actual Store synchronously repainted before offering Undo');

    h.store.update((state) => {
      let next = upsertIssue(state, { issueId: 2, title: 'Later metadata', hydrated: true });
      next = markRead(next, 2, true, 444);
      next = setOverride(next, 2, 'unavailable');
      next = setIssueNote(next, 2, 'Later issue note');
      next = renameList(next, 'list-a', 'Renamed', 'Later description');
      next = setListNote(next, 'list-a', 'Later list note');
      return setActive(next, 'list-b');
    });
    const current = h.state();
    assert.equal(removalOffer(h), offer, 'independent and list-metadata changes retain the same offer');
    offer.action.onClick();
    const restored = h.state();
    assert.deepEqual(restored.lists['list-a'].itemIds, [1, 2, 3]);
    assert.equal(restored.lists['list-a'].collectedIn[2], 'Trade One');
    assert.equal(restored.lists['list-a'].name, 'Renamed');
    assert.equal(restored.lists['list-a'].note, 'Later list note');
    for (const key of ['issues', 'read', 'notes', 'overrides', 'listOrder', 'active']) {
      assert.equal(restored[key], current[key], key);
    }
    assert.equal(restored.lists['list-b'], current.lists['list-b']);
    assert.equal(h.notices.has('undo-remove'), false);
    assert.match(h.calls.announce.at(-1), /back in Renamed, in its original position/);
    assert.equal(h.calls.storeChanges.at(-1).offered, false, 'success consumed the record during repaint');
    assert.deepEqual(JSON.parse(h.storage.getItem(KEY)).lists['list-a'].itemIds, [1, 2, 3]);
  } finally { h.restore(); }
});

test('444 latest removal binds Undo and Dismiss to their own record across different active lists', () => {
  const h = removalHarness();
  try {
    removalAction(h, 2).fire('click');
    const older = removalOffer(h);
    h.store.update((state) => setActive(state, 'list-b'));
    removalAction(h, 4).fire('click');
    const latest = removalOffer(h);
    const raw = h.storage.getItem(KEY);
    older.action.onClick();
    older.dismiss.onClick();
    assert.equal(h.storage.getItem(KEY), raw, 'stale controls cannot write or spend the newer record');
    assert.equal(removalOffer(h), latest);
    latest.action.onClick();
    assert.deepEqual(h.state().lists['list-a'].itemIds, [1, 3]);
    assert.deepEqual(h.state().lists['list-b'].itemIds, [4, 5]);
    assert.equal(h.state().active, 'list-b');
    const restored = h.storage.getItem(KEY);
    latest.action.onClick();
    older.action.onClick();
    assert.equal(h.storage.getItem(KEY), restored, 'repeated controls cannot duplicate either issue');
  } finally { h.restore(); }
});

test('444 failed removal and stale row no-op preserve an earlier valid offer without announcing success', () => {
  const h = removalHarness();
  try {
    h.storage.failWrites = 1;
    removalAction(h, 2).fire('click');
    assert.equal(h.notices.has('undo-remove'), false);
    assert.deepEqual(h.state().lists['list-a'].itemIds, [1, 2, 3]);
    assert.match(h.calls.announce.at(-1), /could not be removed/);
    const row = removalAction(h, 2);
    row.fire('click');
    const offer = removalOffer(h);
    const raw = h.storage.getItem(KEY);
    const notices = h.calls.notify.length;
    row.fire('click');
    assert.equal(h.store.lastUpdateOk, true, 'actual Store calls the stale model no-op successful');
    assert.match(h.calls.announce.at(-1), /Nothing was removed/);
    h.storage.failWrites = 1;
    removalAction(h, 3).fire('click');
    assert.equal(h.store.lastUpdateOk, false);
    assert.match(h.calls.storeChanges.at(-1).error, /not saved/);
    assert.match(h.calls.announce.at(-1), /could not be removed/);
    assert.equal(h.calls.notify.length, notices);
    assert.equal(h.storage.getItem(KEY), raw);
    assert.equal(removalOffer(h), offer);
    offer.action.onClick();
    assert.deepEqual(h.state().lists['list-a'].itemIds, [1, 2, 3]);
  } finally { h.restore(); }
});

test('444 a refused Undo retains a retry only until success or explicit dismissal', () => {
  const h = removalHarness();
  try {
    for (const dismiss of [false, true]) {
      removalAction(h, 2).fire('click');
      const offer = removalOffer(h);
      const raw = h.storage.getItem(KEY);
      h.storage.failWrites = 1;
      offer.action.onClick();
      const retry = removalOffer(h);
      assert.equal(retry.action.label, 'Try again');
      assert.equal(retry.kind, 'error');
      assert.equal(h.storage.getItem(KEY), raw);
      assert.equal(h.calls.storeChanges.at(-1).offered, true, 'failed write rollback preserved the offer through repaint');
      assert.ok(h.calls.focusCurrentView > 0);
      if (dismiss) retry.dismiss.onClick();
      retry.action.onClick();
      if (dismiss) {
        assert.equal(h.storage.getItem(KEY), raw, 'dismissal spends the retry, not only its notice');
      } else {
        assert.deepEqual(h.state().lists['list-a'].itemIds, [1, 2, 3]);
      }
      assert.equal(h.notices.has('undo-remove'), false);
    }
  } finally { h.restore(); }
});

test('444 navigation, filters, disclosure and unrelated list edits do not inherently lose Undo', () => {
  let reading = true;
  const h = removalHarness({ isCurrent: () => reading });
  try {
    removalAction(h, 2).fire('click');
    const offer = removalOffer(h);
    reading = false;
    h.view.setFilter('read');
    h.view.setFullOrderFromRoute(false);
    h.store.update((state) => moveItem(setIssueNote(state, 3, 'Independent note'), 'list-b', 5, -1));
    h.view.render();
    assert.equal(removalOffer(h), offer);
    const before = h.state();
    offer.action.onClick();
    assert.deepEqual(h.state().lists['list-a'].itemIds, [1, 2, 3]);
    assert.equal(h.state().lists['list-b'], before.lists['list-b']);
    assert.equal(h.view.currentFilter(), 'read');
    assert.equal(h.nodes.full.open, false);
    assert.equal(h.state().read, before.read);
    assert.ok(h.calls.focusCurrentView > 0, 'off-route Undo uses the current view instead of a hidden row');
  } finally { h.restore(); }
});

test('444 structural source edits withdraw Undo immediately even when the list ID survives', () => {
  const edits = [
    ['reorder', (state) => moveItem(state, 'list-a', 3, -1)],
    ['add', (state) => addIssuesToList(state, 'list-a', [issue(6, 'Six')]).state],
    ['re-add removed issue', (state) => addIssuesToList(state, 'list-a', [issue(2, 'Two')]).state],
    ['remove another issue', (state) => removeFromList(state, 'list-a', 3)],
    ['edition edit', (state) => ({
      ...state,
      lists: Object.assign(Object.create(null), state.lists, {
        'list-a': { ...state.lists['list-a'], collectedIn: { 3: 'Later edition' } },
      }),
    })],
    ['same-ID replacement', (state) => ({
      ...state,
      lists: Object.assign(Object.create(null), state.lists, {
        'list-a': { ...state.lists['list-a'], itemIds: [...state.lists['list-a'].itemIds] },
      }),
    })],
  ];
  for (const [name, edit] of edits) {
    const h = removalHarness({ isCurrent: () => false });
    try {
      removalAction(h, 2).fire('click');
      const offer = removalOffer(h);
      const changes = h.calls.storeChanges.length;
      h.store.update(edit);
      assert.equal(h.calls.storeChanges.length, changes + 1, name);
      assert.equal(h.calls.storeChanges.at(-1).offered, false, name);
      assert.equal(h.notices.has('undo-remove'), false, name);
      const raw = h.storage.getItem(KEY);
      offer.action.onClick();
      assert.equal(h.storage.getItem(KEY), raw, name);
    } finally { h.restore(); }
  }
});

test('444 foreign adoption and conflicting Undo writes withdraw offers without rewriting adopted data', () => {
  for (const conflict of [false, true]) {
    const h = removalHarness({ isCurrent: () => false });
    try {
      removalAction(h, 2).fire('click');
      const offer = removalOffer(h);
      const foreign = JSON.stringify({ writeToken: 'foreign-444', ...exportBackup(h.state()) });
      h.storage.map.set(KEY, foreign);
      if (!conflict) {
        h.store.adoptForeignWrite(foreign);
        assert.equal(h.notices.has('undo-remove'), false, 'same-content adoption is still a different context');
      }
      offer.action.onClick();
      assert.equal(h.storage.getItem(KEY), foreign);
      assert.equal(h.notices.has('undo-remove'), false);
      assert.equal(h.calls.storeChanges.at(-1).offered, false);
      assert.equal(h.calls.notify.some((n) => n.action?.label === 'Try again'), false);
    } finally { h.restore(); }
  }
});

test('444 restore reconciliation distinguishes early refusals, reconstructed unchanged state and both unknown outcomes', () => {
  const cases = [
    { name: 'invalid backup', input: '{invalid', changed: false, retains: true, same: true },
    { name: 'pre-swap refusal', failKey: 'mrt.state.restore.tmp', changed: false, retains: true, same: true },
    { name: 'unchanged after swap', mode: 'unchanged', changed: false },
    { name: 'successful restore', changed: true },
    { name: 'unknown durable data', mode: 'unknown', changed: null, blocked: true, same: true },
    { name: 'third-party reconciliation', mode: 'third-party', changed: null },
  ];
  for (const entry of cases) {
    const h = removalHarness({ isCurrent: () => false });
    try {
      removalAction(h, 2).fire('click');
      const offer = removalOffer(h);
      const source = h.state().lists['list-a'];
      const changes = h.calls.storeChanges.length;
      h.storage.restoreMode = entry.mode;
      h.storage.failKey = entry.failKey;
      h.storage.thirdParty = JSON.stringify({
        writeToken: 'other-restore-444',
        ...exportBackup(renameList(h.state(), 'list-a', 'Third-party list')),
      });
      const result = h.store.restore(entry.input ?? exportBackup(h.state()));
      assert.equal(result.changed, entry.changed, entry.name);
      assert.equal(result.ok, entry.changed === true, entry.name);
      assert.equal(h.store.blocked, entry.blocked ?? false, entry.name);
      assert.equal(h.state().lists['list-a'].itemIds === source.itemIds, entry.same ?? false, entry.name);
      assert.equal(h.notices.has('undo-remove'), entry.retains ?? false, entry.name);
      if (entry.retains) {
        assert.equal(h.calls.storeChanges.length, changes, 'early refusal has no repaint or replacement');
        offer.action.onClick();
        assert.deepEqual(h.state().lists['list-a'].itemIds, [1, 2, 3]);
      } else {
        assert.equal(h.calls.storeChanges.length, changes + 1, entry.name);
        assert.equal(h.calls.storeChanges.at(-1).offered, false, entry.name);
        const raw = h.storage.map.get(KEY);
        offer.action.onClick();
        assert.equal(h.storage.map.get(KEY), raw, entry.name);
        assert.equal(h.notices.has('undo-remove'), false, entry.name);
      }
    } finally { h.restore(); }
  }
});

test('444 whole-list Undo cannot resurrect a removed-issue offer and a new view has no removal history', async () => {
  const h = removalHarness();
  try {
    removalAction(h, 2).fire('click');
    const offer = removalOffer(h);
    await h.nodes.btnDeleteList.fire('click');
    const deleted = h.notices.get('undo-delete');
    assert.ok(deleted?.action);
    assert.equal(h.notices.has('undo-remove'), false);
    deleted.action.onClick();
    assert.deepEqual(h.state().lists['list-a'].itemIds, [1, 3]);
    const raw = h.storage.getItem(KEY);
    offer.action.onClick();
    assert.equal(h.storage.getItem(KEY), raw);
    assert.equal(h.notices.has('undo-remove'), false);
    assert.equal(h.notices.has('undo-delete'), false);
    const reloaded = removalHarness({ state: h.state() });
    try {
      assert.equal(reloaded.notices.has('undo-remove'), false);
      assert.deepEqual(reloaded.state().lists['list-a'].itemIds, [1, 3]);
      assert.deepEqual(Object.keys(exportBackup(reloaded.state())), Object.keys(exportBackup(createEmptyState())));
    } finally { reloaded.restore(); }
  } finally { h.restore(); }
});

test('renderRows separates individual issues after an edition without changing saved metadata', () => {
  let state = createList(createEmptyState(), { id: 'mixed', name: 'Mixed originals' });
  state = addIssuesToList(state, 'mixed', [
    issue(1, 'First individual issue'),
    issue(2, 'First collected issue', { collectedIn: 'Edition One' }),
    issue(3, 'Later individual issue'),
    issue(4, 'Later collected issue', { collectedIn: 'Edition One' }),
  ]).state;
  const h = harness({ state, fullOpen: true });
  try {
    const original = JSON.stringify(h.state());
    h.view.renderRows();
    const headings = () => h.nodes.rows.childNodes
      .filter((entry) => entry.classList.contains('row-group'));
    assert.deepEqual(headings().map((entry) => entry.childNodes[0].textContent),
      ['Edition One', 'Individual comics', 'Edition One']);
    assert.equal(h.nodes.rows.childNodes[0].classList.contains('row'), true,
      'leading individual issues keep their existing presentation');
    const individual = headings()[1];
    assert.equal(individual.childNodes[1].textContent, '0 of 1 read');
    h.view.renderRows();
    assert.equal(headings()[1], individual, 'the individual-issue boundary is cached like an edition boundary');
    assert.equal(JSON.stringify(h.state()), original);
  } finally {
    h.restore();
  }
  for (const [edition, expected] of [[null, []], ['Edition One', ['Edition One']]]) {
    let grouped = createList(createEmptyState(), { id: 'uniform', name: 'Uniform originals' });
    grouped = addIssuesToList(grouped, 'uniform', [
      issue(1, 'Issue One', { collectedIn: edition }),
      issue(2, 'Issue Two', { collectedIn: edition }),
    ]).state;
    const uniform = harness({ state: grouped, fullOpen: true });
    try {
      uniform.view.renderRows();
      assert.deepEqual(uniform.nodes.rows.childNodes
        .filter((entry) => entry.classList.contains('row-group'))
        .map((entry) => entry.childNodes[0].textContent), expected);
    } finally {
      uniform.restore();
    }
  }
});

// UX-02 (#829): Done's visible result and Undo. Undo is recovery code in the progress path, so most
// of these press it in the states that make recovery dangerous rather than in the easy one.

function doneResultNode(h) {
  const found = [];
  for (const root of [h.nodes.hero, h.nodes.wrapup, h.nodes['all-deferred'], h.nodes.homeContinue]) {
    walk(root, (entry) => { if (entry.id === 'done-result') found.push(entry); });
  }
  assert.ok(found.length <= 1, `at most one result is on the page, found ${found.length}`);
  return found[0] ?? null;
}

function doneParts(h) {
  const result = doneResultNode(h);
  if (!result) return null;
  const [message, button = null] = result.childNodes;
  return {
    result, button, kind: result.className, message: message.textContent,
    label: button?.childNodes.filter((child) => typeof child === 'string').join('') ?? null,
    name: button?.attributes['aria-label'] ?? null,
  };
}

const nextAfter = (anchor) => anchor.parentNode.childNodes[anchor.parentNode.childNodes.indexOf(anchor) + 1];
const keyPress = (key, extra = {}) => ({
  key, altKey: false, ctrlKey: false, metaKey: false, ...extra, preventDefault() { this.prevented = true; },
});

// The saved reading data minus the two stamps every write renews, so equal means nothing a reader
// owns differs.
const withoutStamps = ({ writeToken: _token, exportedAt: _stamp, ...content }) => content;
const savedContent = (h) => JSON.stringify(withoutStamps(JSON.parse(h.storage.getItem(KEY))));

function pressDone(h) {
  h.nodes.btnHeroDone.focus();
  h.nodes.btnHeroDone.fire('click');
  return doneParts(h);
}

// The production save path answers null when the mark was not saved, which is what stops a refused
// Done from being announced. The ordinary stub always answers yes.
const savedOnly = ({ wasRead, state, issueId }) => (Object.hasOwn(state.read, issueId) === wasRead ? null : {});

test('UX-02 Done and D show one result naming the comic under the commands, and say Undo once', () => {
  const h = removalHarness();
  try {
    h.view.wireShortcuts();
    const done = pressDone(h);
    assert.ok(done, 'Done leaves a visible result');
    assert.equal(nextAfter(h.nodes.heroPrimaryActions), done.result, 'directly under Read and Done, so neither moves');
    assert.equal(done.message, 'Marked Issue Two read.');
    assert.equal(done.label, 'Undo');
    assert.equal(done.name, 'Undo: mark Issue Two unread', 'the name keeps the visible label and adds the comic');
    assert.equal(done.kind, 'notice notice-ok notice-act', 'the shared notice pattern');
    assert.equal(done.result.attributes['aria-live'] ?? done.result.role ?? null, null, 'not a second live region');
    assert.deepEqual(h.calls.announce, ['Issue Two marked read. Next up: Issue Three. Undo is available.']);
    assert.equal(h.calls.notify.length, 0, 'no notice pane says it a second time');
    assert.equal(globalThis.document.activeElement, h.nodes.btnHeroDone, 'focus stays on Done');

    globalThis.document.listeners.keydown(keyPress('d'));
    const last = doneParts(h);
    assert.equal(done.result.isConnected, false, 'the next Done retires the earlier result');
    assert.equal(last.message, 'Marked Issue Three read.');
    assert.equal(nextAfter(h.nodes.allReadHeading), last.result, 'with the hero gone it goes under the heading that replaced it');
    assert.equal(globalThis.document.activeElement, h.nodes.allReadHeading, 'the end state keeps its heading focus');
    assert.deepEqual(h.calls.announce.slice(1), ['Issue Three marked read. That is the whole order finished. Undo is available.']);
  } finally { h.restore(); }
});

test('UX-02 Undo puts back every saved byte, deferral, hero and focus, then confirms in place', () => {
  for (const [name, state] of [
    ['next comic', seededState()],
    ['nothing left queued', setDeferred(seededState(), 'list-a', 3)],
  ]) {
    const h = removalHarness({ state });
    try {
      const before = savedContent(h);
      const done = pressDone(h);
      assert.notEqual(savedContent(h), before, `${name}: Done saved`);
      done.button.focus();
      done.button.fire('click');
      assert.equal(savedContent(h), before, `${name}: Undo restores exactly what Done replaced`);
      assert.equal(h.nodes.hero.hidden, false, name);
      assert.equal(h.nodes.heroTitle.textContent, 'Issue Two', `${name}: the previous hero is back`);
      assert.equal(globalThis.document.activeElement, h.nodes.btnHeroDone, `${name}: focus returns to Done`);
      const confirmed = doneParts(h);
      assert.equal(confirmed.message, 'Marked Issue Two unread. It is up next again.', name);
      assert.equal(confirmed.button, null, `${name}: the confirmation offers nothing to press twice`);
      assert.equal(nextAfter(h.nodes.heroPrimaryActions), confirmed.result, `${name}: under the commands again`);
      assert.equal(h.calls.announce.length, 2, `${name}: one announcement for Done and one for Undo`);
      assert.equal(h.calls.announce[1], 'Marked Issue Two unread. It is up next again.', name);
    } finally { h.restore(); }
  }
});

test('UX-02 a second Undo press changes nothing and says so', () => {
  const h = removalHarness();
  try {
    const done = pressDone(h);
    done.button.fire('click');
    const undone = savedContent(h);
    const confirmation = doneResultNode(h);
    done.button.fire('click');
    assert.equal(savedContent(h), undone, 'the stale button cannot write');
    assert.equal(doneResultNode(h), confirmation, 'the confirmation stays as it was');
    assert.equal(h.calls.announce.at(-1), 'Undo is no longer available for Issue Two.');
  } finally { h.restore(); }
});

test('UX-02 any change Undo could not reverse exactly withdraws the offer on the repaint that makes it', () => {
  const edits = [
    ['reorder', (state) => moveItem(state, 'list-a', 3, -1)],
    ['add an issue', (state) => addIssuesToList(state, 'list-a', [issue(6, 'Six')]).state],
    ['remove another issue', (state) => removeFromList(state, 'list-a', 3)],
    ['defer another issue', (state) => setDeferred(state, 'list-a', 3)],
    ['marked unread another way', (state) => markRead(state, 2, false)],
    ['marked read again another way', (state) => markRead(markRead(state, 2, false), 2, true, 829)],
    ['an earlier comic marked unread', (state) => markRead(state, 1, false)],
    ['list removed', (state) => deleteList(state, 'list-a')],
    ['another list opened', (state) => setActive(state, 'list-b')],
    ['another tab saved', null],
  ];
  for (const [name, edit] of edits) {
    const h = removalHarness();
    try {
      const done = pressDone(h);
      if (edit) {
        h.store.update(edit);
      } else {
        const foreign = JSON.stringify({ writeToken: 'foreign-829', ...exportBackup(h.state()) });
        h.storage.map.set(KEY, foreign);
        h.store.adoptForeignWrite(foreign);
      }
      assert.equal(doneParts(h), null, `${name}: withdrawn`);
      assert.equal(done.result.isConnected, false, name);
      const raw = h.storage.getItem(KEY);
      done.button.fire('click');
      assert.equal(h.storage.getItem(KEY), raw, `${name}: the withdrawn button cannot write`);
      assert.equal(h.calls.announce.at(-1), 'Undo is no longer available for Issue Two.', name);
    } finally { h.restore(); }
  }
});

test('UX-02 a rename, notes and changes outside the list keep the offer, and Undo still restores exactly', () => {
  const h = removalHarness();
  try {
    const done = pressDone(h);
    h.store.update((state) => {
      let next = renameList(state, 'list-a', 'Renamed list');
      next = setListNote(next, 'list-a', 'Later list note');
      next = setIssueNote(next, 2, 'Later issue note');
      next = setOverride(next, 2, 'available');
      next = upsertIssue(next, { issueId: 3, title: 'Issue Three', hydrated: true });
      return markRead(next, 4, true, 829);
    });
    assert.equal(doneResultNode(h), done.result, 'the same offer stays');
    const edited = h.state();
    done.button.fire('click');
    const restored = h.state();
    assert.equal(restored.read[2], undefined);
    for (const key of ['issues', 'notes', 'overrides', 'lists', 'listOrder', 'active']) {
      assert.equal(restored[key], edited[key], `${key} is untouched by Undo`);
    }
    assert.equal(restored.read[4], 829, 'a read change in another list survives');
    assert.equal(h.nodes.heroTitle.textContent, 'Issue Two');
  } finally { h.restore(); }
});

test('UX-02 a refused Undo save keeps the comic read and offers Try again beside it until one succeeds', () => {
  const h = removalHarness();
  try {
    const done = pressDone(h);
    const marked = savedContent(h);
    done.button.focus();
    h.storage.failWrites = 1;
    done.button.fire('click');
    assert.equal(savedContent(h), marked, 'nothing was written');
    assert.ok(h.state().read[2], 'the comic is still marked read');
    assert.match(h.calls.storeChanges.at(-1).error, /not saved/, 'the Store reported why');
    const retry = doneParts(h);
    assert.equal(retry.message, 'Issue Two is still marked read: that change could not be saved.');
    assert.equal(retry.label, 'Try again');
    assert.equal(retry.name, 'Try again: mark Issue Two unread');
    assert.equal(retry.kind, 'notice notice-error notice-act');
    assert.equal(globalThis.document.activeElement, retry.button, 'focus moves to the retry it replaced');
    assert.equal(h.calls.announce.length, 1, 'the Store alert explains the failure, so the view adds no second announcement');
    retry.button.fire('click');
    assert.equal(h.state().read[2], undefined);
    assert.equal(doneParts(h).message, 'Marked Issue Two unread. It is up next again.');
  } finally { h.restore(); }
});

test('UX-02 another tab saving under the press refuses Undo without writing over its data', () => {
  const h = removalHarness();
  try {
    const done = pressDone(h);
    done.button.focus();
    // Written but not yet adopted: the storage event reaches this tab 50 ms later.
    const foreign = JSON.stringify({ writeToken: 'foreign-829', ...exportBackup(markRead(h.state(), 3, true, 829)) });
    h.storage.map.set(KEY, foreign);
    done.button.fire('click');
    assert.equal(h.storage.getItem(KEY), foreign, 'the other tab keeps its save');
    assert.match(h.calls.storeChanges.at(-1).error, /Another tab saved newer data/);
    const refused = doneParts(h);
    assert.equal(refused.message, 'Undo is no longer available because the Reading List changed. You can still mark Issue Two unread in the full Reading List.');
    assert.equal(refused.button, null);
    assert.equal(nextAfter(h.nodes.allReadHeading), refused.result, 'the refusal moves to where the reader now is');
    assert.equal(globalThis.document.activeElement, h.nodes.allReadHeading, 'focus leaves the removed Undo');
    assert.equal(h.calls.announce.length, 1, 'the Store alert has already spoken');
  } finally { h.restore(); }
});

test('UX-02 Undo refuses and says so when the context changed without a repaint', () => {
  let completed = false;
  const h = removalHarness({ isCompleted: () => completed });
  try {
    const done = pressDone(h);
    done.button.focus();
    completed = true;
    const before = savedContent(h);
    done.button.fire('click');
    assert.equal(savedContent(h), before);
    const refused = doneParts(h);
    assert.match(refused.message, /^Undo is no longer available because the Reading List changed\./);
    assert.equal(h.calls.announce.at(-1), refused.message, 'nothing else has explained it, so it is announced');
    assert.equal(globalThis.document.activeElement, h.nodes.btnHeroDone);
  } finally { h.restore(); }
});

test('UX-02 navigation and the set time retire the result; pointing at or focusing it holds the time', () => {
  const linger = DONE_RESULT_MS * 6;
  for (const hold of ['none', 'pointer', 'focus', 'both']) {
    const h = removalHarness();
    try {
      h.useFakeTimers();
      const { result } = pressDone(h);
      if (hold === 'pointer' || hold === 'both') result.fire('pointerenter');
      if (hold === 'focus' || hold === 'both') result.fire('focusin');
      h.advance(DONE_RESULT_MS - 1);
      assert.equal(result.isConnected, true, `${hold}: still there just before the set time`);
      h.advance(1);
      assert.equal(result.isConnected, hold !== 'none', `${hold}: retired at the set time unless held`);
      if (hold === 'none') continue;
      h.advance(linger);
      assert.equal(result.isConnected, true, `${hold}: held as long as the reader is there`);
      if (hold === 'both') {
        result.fire('pointerleave');
        h.advance(linger);
        assert.equal(result.isConnected, true, 'focus still holds it after the pointer leaves');
      }
      result.fire('focusout', { relatedTarget: doneParts(h).button });
      if (hold !== 'pointer') {
        h.advance(linger);
        assert.equal(result.isConnected, true, `${hold}: focus moving within it still holds it`);
      }
      result.fire(hold === 'pointer' ? 'pointerleave' : 'focusout', { relatedTarget: null });
      h.advance(DONE_RESULT_MS - 1);
      assert.equal(result.isConnected, true, `${hold}: the time restarts in full when the reader leaves`);
      h.advance(1);
      assert.equal(result.isConnected, false, hold);
    } finally { h.restore(); }
  }

  const h = removalHarness();
  try {
    h.useFakeTimers();
    const done = pressDone(h);
    h.view.retireDoneResult();
    assert.equal(done.result.isConnected, false, 'navigation retires it');
    assert.equal(h.pendingTimers(), 0, 'and its timer');
    h.view.render();
    assert.equal(doneParts(h), null, 'returning to the list does not bring it back');
    const raw = h.storage.getItem(KEY);
    done.button.fire('click');
    assert.equal(h.storage.getItem(KEY), raw, 'nor can its button write');
    assert.ok(h.state().read[2], 'and the mark stays saved');
  } finally { h.restore(); }
});

// Skip for now's result reuses Done's, so these press its Undo in the same dangerous states.

test('E1.10 the first-run help shows under the hero commands only while nothing in the list is read', () => {
  const h = removalHarness({ state: markRead(seededState(), 1, false) });
  try {
    const help = h.nodes['hero-first-run'];
    assert.equal(help.hidden, false, 'a list with nothing read shows it');
    pressDone(h);
    assert.equal(h.state().read[1] !== undefined, true);
    assert.equal(help.hidden, true, 'the first comic marked read hides it');
    doneParts(h).button.fire('click');
    assert.equal(h.state().read[1], undefined);
    assert.equal(help.hidden, false, 'undoing that mark leaves nothing read, so it returns');
    h.store.update((state) => setActive(state, 'list-b'));
    assert.equal(help.hidden, false, 'another list with nothing read shows it');
    h.store.update((state) => markRead(state, 5, true));
    assert.equal(help.hidden, true, 'a read comic anywhere in the active list hides it');
    h.store.update((state) => setActive(state, 'list-a'));
    assert.equal(help.hidden, false, 'the read comic belongs to the other list');
  } finally { h.restore(); }

  const seeded = removalHarness();
  try {
    assert.equal(seeded.nodes['hero-first-run'].hidden, true, 'a list with a comic read never shows it');
  } finally { seeded.restore(); }
});

function pressSkip(h) {
  h.nodes['btn-hero-defer'].focus();
  h.nodes['btn-hero-defer'].fire('click');
  const result = doneResultNode(h);
  if (!result) return null;
  const [message, undo = null, review = null] = result.childNodes;
  const text = (button) => button?.childNodes.filter((child) => typeof child === 'string').join('') ?? null;
  return {
    result, undo, review, kind: result.className, message: message.textContent,
    undoLabel: text(undo), undoName: undo?.attributes['aria-label'] ?? null, reviewLabel: text(review),
  };
}

test('E2.5 hero Skip shows a result with Undo and See skipped comics under the commands, said once', () => {
  const h = removalHarness();
  try {
    const skip = pressSkip(h);
    assert.ok(skip, 'Skip leaves a visible result');
    assert.equal(nextAfter(h.nodes.heroPrimaryActions), skip.result, 'directly under the hero commands');
    assert.equal(skip.message, 'Skipped Issue Two.');
    assert.equal(skip.undoLabel, 'Undo');
    assert.equal(skip.undoName, 'Undo, put Issue Two back in line');
    assert.equal(skip.reviewLabel, 'See skipped comics');
    assert.equal(skip.review.attributes['aria-label'], undefined, 'its visible label is its name');
    assert.equal(skip.kind, 'notice notice-ok notice-act');
    assert.deepEqual(h.calls.announce, ['Skipped Issue Two.'], 'the result adds nothing to the one announcement');
    assert.equal(globalThis.document.activeElement, h.nodes['btn-hero-defer'], 'focus stays on Skip');
    assert.equal(h.nodes.heroTitle.textContent, 'Issue Three');

    skip.review.fire('click');
    assert.equal(h.view.currentFilter(), 'deferred', 'See skipped comics opens the skipped review');
    assert.deepEqual(h.calls.showView.at(-1), { name: 'read', opts: { push: true, focus: false } });
  } finally { h.restore(); }
});

test('E2.6 Undo puts back every saved byte through the deferral path, confirms in place, and a second press does nothing', () => {
  for (const [name, state] of [
    ['next comic', seededState()],
    ['nothing left queued', setDeferred(seededState(), 'list-a', 3)],
  ]) {
    const h = removalHarness({ state });
    try {
      const before = savedContent(h);
      const skip = pressSkip(h);
      assert.equal(isDeferred(h.state(), 'list-a', 2), true, `${name}: Skip saved`);
      skip.undo.focus();
      skip.undo.fire('click');
      assert.equal(savedContent(h), before, `${name}: Undo restores exactly what Skip replaced`);
      assert.equal(h.nodes.heroTitle.textContent, 'Issue Two', `${name}: the skipped comic is up next again`);
      const confirmed = doneResultNode(h);
      assert.equal(confirmed.childNodes[0].textContent, 'Put Issue Two back in line.', name);
      assert.equal(confirmed.childNodes.length, 1, `${name}: the confirmation offers nothing to press twice`);
      assert.equal(nextAfter(h.nodes.heroPrimaryActions), confirmed, `${name}: under the commands`);
      assert.equal(globalThis.document.activeElement, h.nodes.btnHeroDone, `${name}: focus is not left on a removed button`);
      assert.deepEqual(h.calls.announce, ['Skipped Issue Two.', 'Put Issue Two back in line.'], name);

      const undone = savedContent(h);
      skip.undo.fire('click');
      assert.equal(savedContent(h), undone, `${name}: the stale Undo cannot write`);
      assert.equal(doneResultNode(h), confirmed, `${name}: the confirmation stays as it was`);
      assert.equal(h.calls.announce.length, 2, `${name}: and nothing more is said`);
    } finally { h.restore(); }
  }
});

test('E2.7 any change Undo could not reverse exactly withdraws Skip\'s offer on the repaint that makes it', () => {
  const edits = [
    ['put back in line another way', (state) => setDeferred(state, 'list-a', 2, false)],
    ['the skipped comic marked read', (state) => markRead(state, 2, true, 829)],
    ['reorder', (state) => moveItem(state, 'list-a', 3, -1)],
    ['another comic skipped', (state) => setDeferred(state, 'list-a', 3)],
    ['list removed', (state) => deleteList(state, 'list-a')],
    ['another list opened', (state) => setActive(state, 'list-b')],
    ['another tab saved', null],
  ];
  for (const [name, edit] of edits) {
    const h = removalHarness();
    try {
      const skip = pressSkip(h);
      skip.undo.focus();
      if (edit) {
        h.store.update(edit);
      } else {
        const foreign = JSON.stringify({ writeToken: 'foreign-e27', ...exportBackup(h.state()) });
        h.storage.map.set(KEY, foreign);
        h.store.adoptForeignWrite(foreign);
      }
      assert.equal(doneResultNode(h), null, `${name}: withdrawn`);
      assert.notEqual(globalThis.document.activeElement, skip.undo, `${name}: focus leaves the withdrawn Undo`);
      const raw = h.storage.getItem(KEY);
      const said = h.calls.announce.length;
      skip.undo.fire('click');
      assert.equal(h.storage.getItem(KEY), raw, `${name}: the withdrawn Undo cannot write`);
      assert.equal(h.calls.announce.length, said, `${name}: and says nothing`);
    } finally { h.restore(); }
  }
});

test('E2.7 another tab saving under the press, or a change with no repaint, refuses Undo without writing', () => {
  const h = removalHarness();
  try {
    const skip = pressSkip(h);
    skip.undo.focus();
    const foreign = JSON.stringify({ writeToken: 'foreign-e27', ...exportBackup(markRead(h.state(), 3, true, 829)) });
    h.storage.map.set(KEY, foreign);
    skip.undo.fire('click');
    assert.equal(h.storage.getItem(KEY), foreign, 'the other tab keeps its save');
    const refused = doneResultNode(h);
    assert.equal(refused.childNodes[0].textContent, 'Undo is no longer available because the Reading List changed.');
    assert.equal(refused.childNodes.length, 1, 'the refusal offers nothing to press');
    assert.equal(h.calls.announce.at(-1), 'That change could not be saved.', 'the failed save is said once');
  } finally { h.restore(); }

  let completed = false;
  const quiet = removalHarness({ isCompleted: () => completed });
  try {
    const skip = pressSkip(quiet);
    skip.undo.focus();
    completed = true;
    const before = savedContent(quiet);
    skip.undo.fire('click');
    assert.equal(savedContent(quiet), before);
    assert.equal(isDeferred(quiet.state(), 'list-a', 2), true);
    assert.equal(quiet.calls.announce.at(-1), 'Undo is no longer available because the Reading List changed.',
      'nothing else has explained it, so it is announced');
    assert.equal(globalThis.document.activeElement, quiet.nodes.btnHeroDone, 'focus leaves the removed Undo');
  } finally { quiet.restore(); }
});

test('E2.5 a refused Undo save keeps the comic skipped and the same offer until one succeeds', () => {
  const h = removalHarness();
  try {
    const skip = pressSkip(h);
    const skipped = savedContent(h);
    skip.undo.focus();
    h.storage.failWrites = 1;
    skip.undo.fire('click');
    assert.equal(savedContent(h), skipped, 'nothing was written');
    assert.equal(isDeferred(h.state(), 'list-a', 2), true, 'the comic is still skipped');
    assert.equal(doneResultNode(h), skip.result, 'the offer stands where it was');
    assert.equal(globalThis.document.activeElement, skip.undo, 'with focus on Undo');
    assert.equal(h.calls.announce.at(-1), 'That change could not be saved.');
    skip.undo.fire('click');
    assert.equal(isDeferred(h.state(), 'list-a', 2), false);
    assert.equal(doneResultNode(h).childNodes[0].textContent, 'Put Issue Two back in line.');
  } finally { h.restore(); }
});

test('E2.5 a row Skip, navigation and the next Done each leave no Skip offer behind', () => {
  const h = removalHarness();
  try {
    let rowSkip;
    openRowActions(h, 3);
    walk(h.nodes.rows, (entry) => {
      if (entry.dataset?.act === 'defer' && Number(entry.dataset.key) === 3) rowSkip = entry;
    });
    rowSkip.fire('click');
    assert.equal(isDeferred(h.state(), 'list-a', 3), true);
    assert.equal(doneResultNode(h), null, 'a row keeps its announcement only');

    const skip = pressSkip(h);
    h.view.retireDoneResult();
    assert.equal(skip.result.isConnected, false, 'navigation retires it');
    const raw = h.storage.getItem(KEY);
    skip.undo.fire('click');
    assert.equal(h.storage.getItem(KEY), raw, 'and its Undo cannot write');
  } finally { h.restore(); }

  const next = removalHarness();
  try {
    const skip = pressSkip(next);
    pressDone(next);
    assert.equal(skip.result.isConnected, false, 'the next Done retires the earlier Skip offer');
    assert.equal(doneParts(next).message, 'Marked Issue Three read.');
  } finally { next.restore(); }
});

test('UX-02 a held Enter on Done acts once, as a held D does', () => {
  const h = removalHarness();
  try {
    const held = keyPress('Enter', { repeat: true });
    h.nodes.btnHeroDone.fire('keydown', held);
    assert.equal(held.prevented, true, 'an auto-repeated Enter does not activate Done again');
    for (const press of [keyPress('Enter', { repeat: false }), keyPress(' ', { repeat: true })]) {
      h.nodes.btnHeroDone.fire('keydown', press);
      assert.equal(press.prevented, undefined, `${JSON.stringify(press.key)} keeps its native activation`);
    }
  } finally { h.restore(); }
});

test('UX-02 a refused Done offers nothing, and Undo lands on Done wherever D was pressed', () => {
  const h = removalHarness({ recordDirectProgressSave: savedOnly });
  try {
    const first = pressDone(h);
    h.storage.failWrites = 1;
    pressDone(h);
    assert.equal(h.state().read[3], undefined);
    assert.equal(doneParts(h), null, 'no result claims a mark that was not saved');
    assert.equal(first.result.isConnected, false, 'the next Done retired the earlier offer');
    assert.equal(h.calls.announce.length, 1, 'and nothing was announced for it');
  } finally { h.restore(); }

  const longer = removalHarness({
    state: addIssuesToList(seededState(), 'list-a', [issue(6, 'Issue Six'), issue(7, 'Issue Seven')]).state,
  });
  try {
    longer.view.wireShortcuts();
    const done = pressDone(longer);
    done.button.focus();
    globalThis.document.listeners.keydown(keyPress('d'));
    assert.equal(done.result.isConnected, false);
    assert.equal(globalThis.document.activeElement, longer.nodes.btnHeroDone, 'focus lands on the control the press belongs to');
    assert.equal(doneParts(longer).message, 'Marked Issue Three read. Section complete: Trade One.',
      'D on the last unread comic of a section says so in the result, #874');
    longer.nodes.btnHeroRead.focus();
    globalThis.document.listeners.keydown(keyPress('d'));
    assert.equal(globalThis.document.activeElement, longer.nodes.btnHeroRead, 'D leaves focus where it was');
    doneParts(longer).button.fire('click');
    assert.equal(longer.nodes.heroTitle.textContent, 'Issue Six');
    assert.equal(globalThis.document.activeElement, longer.nodes.btnHeroDone, 'after Undo focus is on Done, wherever D was pressed');
  } finally { longer.restore(); }
});

// UX-41 (#829): Home's Continue reading has a Done for the list its card shows, sharing the result
// and Undo above. Home paints its own card, so this mirrors only the part that matters here: Done
// hides with Read when nothing is next, as Home's render does after every save.
function homeHarness(overrides = {}) {
  let reading = false;
  const h = removalHarness({ ...overrides, isCurrent: () => reading });
  const sync = () => { h.nodes.btnCheroDone.hidden = !upNext(h.state(), h.state().active); };
  const repaint = h.store.onChange;
  h.store.onChange = (next, error) => { repaint(next, error); sync(); };
  h.nodes.viewHome.hidden = false;
  sync();
  // A change of view as showView makes it, minus the retirement it also performs.
  return { ...h, showReading() { reading = true; h.nodes.viewHome.hidden = true; } };
}

function pressHomeDone(h) {
  h.nodes.btnCheroDone.focus();
  h.view.markReadFromHome();
  return doneParts(h);
}

test('UX-41 Done on Home marks the card\'s comic with the same result under its commands, and says Undo once', () => {
  const h = homeHarness();
  try {
    const done = pressHomeDone(h);
    assert.ok(done, 'Done on Home leaves a visible result');
    assert.equal(nextAfter(h.nodes.cheroActions), done.result, 'directly under the card\'s commands, so Done does not move');
    assert.equal(done.message, 'Marked Issue Two read.');
    assert.equal(done.name, 'Undo: mark Issue Two unread');
    assert.equal(done.kind, 'notice notice-ok notice-act');
    assert.ok(h.state().read[2], 'the comic the card named is saved as read');
    assert.deepEqual(h.calls.announce, ['Issue Two marked read. Next up: Issue Three. Undo is available.']);
    assert.equal(globalThis.document.activeElement, h.nodes.btnCheroDone, 'focus stays on the Done that was pressed');
    assert.equal(h.nodes.btnCheroDone.hidden, false, 'a next comic keeps Done on the card');

    const last = pressHomeDone(h);
    assert.equal(done.result.isConnected, false, 'the next Done retires the earlier result');
    assert.equal(last.message, 'Marked Issue Three read.');
    assert.equal(nextAfter(h.nodes.cheroActions), last.result, 'the card keeps its commands, so the result stays under them');
    assert.equal(h.nodes.btnCheroDone.hidden, true, 'Done hides with Read when nothing is next');
    assert.equal(globalThis.document.activeElement, h.nodes.cheroHeading, 'focus goes to the card\'s heading');
    assert.equal(h.calls.announce.at(-1), 'Issue Three marked read. That is the whole order finished. Undo is available.');
  } finally { h.restore(); }
});

test('UX-41 Undo from Home puts back every saved byte and lands on Home\'s Done, from the end of the list too', () => {
  for (const [name, state] of [
    ['next comic', seededState()],
    ['nothing left queued', setDeferred(seededState(), 'list-a', 3)],
  ]) {
    const h = homeHarness({ state });
    try {
      const before = savedContent(h);
      const done = pressHomeDone(h);
      if (name === 'nothing left queued') {
        assert.equal(h.nodes.btnCheroDone.hidden, true, `${name}: Done hides`);
        assert.equal(globalThis.document.activeElement, h.nodes.cheroHeading, `${name}: the card's heading has focus`);
      }
      done.button.focus();
      done.button.fire('click');
      assert.equal(savedContent(h), before, `${name}: Undo restores exactly what Done replaced`);
      assert.equal(h.nodes.btnCheroDone.hidden, false, `${name}: the comic is next again`);
      assert.equal(globalThis.document.activeElement, h.nodes.btnCheroDone, `${name}: focus returns to Home's Done`);
      const confirmed = doneParts(h);
      assert.equal(confirmed.message, 'Marked Issue Two unread. It is up next again.', name);
      assert.equal(confirmed.button, null, `${name}: the confirmation offers nothing to press twice`);
      assert.equal(nextAfter(h.nodes.cheroActions), confirmed.result, `${name}: in place under the card's commands`);
      assert.equal(h.calls.announce.length, 2, `${name}: one announcement for Done and one for Undo`);
    } finally { h.restore(); }
  }
});

test('UX-41 a Home offer stands only while Home shows, and Done in either place ends the other\'s offer', () => {
  const h = homeHarness();
  try {
    h.useFakeTimers();
    const done = pressHomeDone(h);
    h.view.retireDoneResult();
    assert.equal(done.result.isConnected, false, 'leaving Home retires it, as any change of view does');
    assert.equal(h.pendingTimers(), 0, 'and its timer');
    const raw = h.storage.getItem(KEY);
    done.button.fire('click');
    assert.equal(h.storage.getItem(KEY), raw, 'its button cannot write afterwards');
    assert.equal(h.calls.announce.at(-1), 'Undo is no longer available for Issue Two.');
  } finally { h.restore(); }

  const missed = homeHarness();
  try {
    const done = pressHomeDone(missed);
    missed.showReading();
    missed.store.update((state) => setIssueNote(state, 2, 'A note, which would keep the offer on Home'));
    assert.equal(doneParts(missed), null, 'a repaint once Home has gone withdraws an offer the navigation missed');
    assert.equal(done.result.isConnected, false);
  } finally { missed.restore(); }

  const both = homeHarness({ state: addIssuesToList(seededState(), 'list-a', [issue(6, 'Issue Six')]).state });
  try {
    const home = pressHomeDone(both);
    both.nodes.btnHeroDone.focus();
    both.nodes.btnHeroDone.fire('click');
    assert.equal(home.result.isConnected, false, 'the reading view\'s Done ends the Home offer');
    const hero = doneParts(both);
    assert.equal(nextAfter(both.nodes.heroPrimaryActions), hero.result, 'and its own result is the only one');
    pressHomeDone(both);
    assert.equal(hero.result.isConnected, false, 'and Home\'s Done ends the reading view\'s');
    assert.equal(nextAfter(both.nodes.cheroActions), doneParts(both).result);
  } finally { both.restore(); }
});

test('UX-41 a change Undo could not reverse withdraws the Home offer, and a refused save offers Try again on the card', () => {
  for (const [name, edit] of [
    ['reorder', (state) => moveItem(state, 'list-a', 3, -1)],
    ['another list opened', (state) => setActive(state, 'list-b')],
    ['another tab saved', null],
  ]) {
    const h = homeHarness();
    try {
      const done = pressHomeDone(h);
      done.button.focus();
      if (edit) {
        h.store.update(edit);
      } else {
        const foreign = JSON.stringify({ writeToken: 'foreign-829', ...exportBackup(h.state()) });
        h.storage.map.set(KEY, foreign);
        h.store.adoptForeignWrite(foreign);
      }
      assert.equal(doneParts(h), null, `${name}: withdrawn`);
      assert.equal(globalThis.document.activeElement, h.nodes.btnCheroDone, `${name}: focus leaves the removed Undo for Home's Done`);
      const raw = h.storage.getItem(KEY);
      done.button.fire('click');
      assert.equal(h.storage.getItem(KEY), raw, `${name}: the withdrawn button cannot write`);
    } finally { h.restore(); }
  }

  const h = homeHarness();
  try {
    const done = pressHomeDone(h);
    done.button.focus();
    h.storage.failWrites = 1;
    done.button.fire('click');
    assert.ok(h.state().read[2], 'the comic is still marked read');
    const retry = doneParts(h);
    assert.equal(retry.message, 'Issue Two is still marked read: that change could not be saved.');
    assert.equal(retry.label, 'Try again');
    assert.equal(nextAfter(h.nodes.cheroActions), retry.result, 'in place under the card\'s commands');
    assert.equal(globalThis.document.activeElement, retry.button, 'focus moves to the retry it replaced');
    retry.button.fire('click');
    assert.equal(h.state().read[2], undefined);
    assert.equal(globalThis.document.activeElement, h.nodes.btnCheroDone, 'the retry that succeeds lands on Home\'s Done');
  } finally { h.restore(); }
});

// #855: each phase reports, or fails to report, a change to saved progress, so each carries the
// marker that keeps visual hints off it, in both places Done stands.
test('855 every phase of Done\'s result, in the reading view and on Home, is kept clear of hints', () => {
  for (const [place, make, press] of [['reading view', removalHarness, pressDone], ['Home', homeHarness, pressHomeDone]]) {
    const h = make();
    try {
      const done = press(h);
      done.button.focus();
      h.storage.failWrites = 1;
      done.button.fire('click');
      const retry = doneParts(h);
      retry.button.fire('click');
      const phases = [['offer', done], ['Try again', retry], ['confirmation', doneParts(h)]];
      assert.deepEqual(phases.map(([, parts]) => parts.kind),
        ['notice notice-ok notice-act', 'notice notice-error notice-act', 'notice notice-ok'], place);
      for (const [phase, parts] of phases) assert.equal(parts.result.dataset.keepUncovered, '', `${place}: ${phase}`);
    } finally { h.restore(); }

    const refused = make();
    try {
      const done = press(refused);
      done.button.focus();
      const foreign = JSON.stringify({ writeToken: 'foreign-855', ...exportBackup(markRead(refused.state(), 3, true, 855)) });
      refused.storage.map.set(KEY, foreign);
      done.button.fire('click');
      const parts = doneParts(refused);
      assert.equal(parts.kind, 'notice notice-warn', `${place}: the refusal`);
      assert.equal(parts.result.dataset.keepUncovered, '', `${place}: refusal`);
    } finally { refused.restore(); }
  }
});

// #874 (UX-37): Reading Journey milestones. A section of the full list, or the whole list, left with
// nothing unread by a mark is said once in that mark's own announcement, and Done's result, and drawn
// on the section heading; Undo and an unmark take it back by restoring the progress it is read from.
function journeyState() {
  let state = createList(createEmptyState(), { id: 'journey', name: 'Journey' });
  state = addIssuesToList(state, 'journey', [
    issue(11, 'Issue Eleven', { collectedIn: 'Book One' }),
    issue(12, 'Issue Twelve', { collectedIn: 'Book One' }),
    issue(13, 'Issue Thirteen', { collectedIn: 'Book Two' }),
  ]).state;
  return setActive(markRead(state, 11, true), 'journey');
}

function sectionHeads(h) {
  return h.nodes.rows.childNodes.filter((entry) => entry.classList?.contains('row-group')).map((head) => {
    const [name, count, last] = head.childNodes;
    const badge = last?.classList?.contains('rg-done') ? last : null;
    return {
      name: name.textContent, count: count.textContent, done: head.classList.contains('is-done'), badge,
      words: badge?.childNodes.filter((child) => typeof child === 'string').join('') ?? null,
      glyphHidden: badge?.childNodes[0]?.attributes['aria-hidden'] === 'true',
      bar: last?.tag === 'progress',
    };
  });
}

function rowToggle(h, issueId) {
  const found = queryAll(h.nodes.rows, '[data-act="read"]').find((entry) => Number(entry.dataset.key) === issueId);
  assert.ok(found, `the row toggle for ${issueId} exists`);
  found.fire('click');
}

test('874 Done that finishes a section says so once, draws it on the heading, and Undo takes both back', () => {
  const h = removalHarness({ state: journeyState() });
  try {
    const before = savedContent(h);
    const [start] = sectionHeads(h);
    assert.deepEqual([start.name, start.done, start.bar, start.badge], ['Book One', false, true, null]);

    const done = pressDone(h);
    assert.equal(done.message, 'Marked Issue Twelve read. Section complete: Book One.');
    assert.deepEqual(h.calls.announce,
      ['Issue Twelve marked read. Section complete: Book One. Next up: Issue Thirteen. Undo is available.'],
      'one announcement carries the milestone between the mark and what is next');
    const [finished, open] = sectionHeads(h);
    assert.deepEqual([finished.name, finished.count, finished.done, finished.bar, finished.words, finished.glyphHidden],
      ['Book One', '2 of 2 read', true, false, 'Complete', true], 'the heading says Complete in words, the tick hidden');
    assert.deepEqual([open.name, open.done, open.bar, open.badge], ['Book Two', false, true, null]);
    assert.equal(finished.badge.animations.length, 1, 'the moment plays once on the badge');
    assert.ok(finished.badge.animations[0].options.duration <= 500, 'and lasts under half a second');
    assert.equal(h.nodes.cheer.animations.length, 0, 'a section is not the whole list');

    done.button.fire('click');
    assert.equal(doneParts(h).message, 'Marked Issue Twelve unread. It is up next again.');
    const [undone] = sectionHeads(h);
    assert.deepEqual([undone.done, undone.bar, undone.badge], [false, true, null], 'Undo takes the milestone back');
    assert.equal(savedContent(h), before, 'and every saved byte with it');
    assert.equal(h.calls.announce.length, 2);
    assert.equal(h.calls.announce[1], 'Marked Issue Twelve unread. It is up next again.');
  } finally { h.restore(); }
});

test('874 D and the row toggle carry a finished section or list into their one announcement; an unmark carries none', () => {
  const h = removalHarness({ state: journeyState() });
  try {
    h.view.wireShortcuts();
    rowToggle(h, 12);
    assert.deepEqual(h.calls.announce, ['Issue Twelve marked read. Section complete: Book One.']);
    assert.equal(sectionHeads(h)[0].done, true);
    assert.equal(sectionHeads(h)[0].badge.animations.length, 1);

    rowToggle(h, 12);
    assert.equal(h.calls.announce[1], 'Issue Twelve marked unread.', 'an unmark reaches no milestone');
    assert.deepEqual([sectionHeads(h)[0].done, sectionHeads(h)[0].badge], [false, null], 'and takes the heading back');

    globalThis.document.listeners.keydown(keyPress('d'));
    assert.equal(h.calls.announce[2], 'Issue Twelve marked read. Section complete: Book One. Next up: Issue Thirteen. Undo is available.');
    assert.equal(doneParts(h).message, 'Marked Issue Twelve read. Section complete: Book One.');

    rowToggle(h, 13);
    assert.equal(h.calls.announce[3], 'Issue Thirteen marked read. That is the whole order finished.',
      'the whole list says so, which covers the section it also finished');
    assert.deepEqual(sectionHeads(h).map((head) => head.done), [true, true]);
    assert.equal(h.nodes.cheer.animations.length, 1, 'the wrap-up line has its moment');
    assert.equal(h.calls.announce.length, 4, 'one announcement for each action');
  } finally { h.restore(); }
});

test('874 with reduced motion, or the full list closed, the milestone states are drawn and nothing plays', () => {
  const reduced = removalHarness({ state: journeyState(), reducedMotion: true });
  try {
    pressDone(reduced);
    const [finished] = sectionHeads(reduced);
    assert.deepEqual([finished.done, finished.words], [true, 'Complete']);
    assert.equal(finished.badge.animations.length, 0);
  } finally { reduced.restore(); }

  const closed = removalHarness({ state: journeyState(), fullOpen: false });
  try {
    pressDone(closed);
    assert.equal(doneParts(closed).message, 'Marked Issue Twelve read. Section complete: Book One.');
    closed.nodes.full.open = true;
    closed.view.renderRows();
    const [finished] = sectionHeads(closed);
    assert.deepEqual([finished.done, finished.words], [true, 'Complete'], 'opening the list shows the finished section');
    assert.equal(finished.badge.animations.length, 0, 'without replaying a moment the reader was not looking at');
  } finally { closed.restore(); }
});
