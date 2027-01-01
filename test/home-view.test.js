import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createHomeView } from '../src/js/views/home.js';
import { createCreatorsView } from '../src/js/views/creators.js';
import { createCatalogPresentation } from '../src/js/views/shared/catalog-presentation.js';
import { HOME_CATEGORIES, PUBLISHING_CATEGORIES } from '../src/js/lib/catalog.js';
import { registeredCreatorGuides } from './helpers/current-reading-library.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
beforeEach((t) => t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 10, 1, 12) }));

function classList(value = '') {
  const names = new Set(value.split(/\s+/).filter(Boolean));
  return {
    contains: (name) => names.has(name),
    remove: (name) => names.delete(name),
    toggle(name, force) {
      if (force ?? !names.has(name)) names.add(name);
      else names.delete(name);
    },
  };
}

function node(props = {}, children = []) {
  const result = {
    attributes: {},
    children: [].concat(children),
    classList: classList(props.class),
    dataset: props.dataset ?? {},
    hidden: props.hidden ?? false,
    id: props.id,
    listeners: {},
    style: { setProperty(name, value) { this[name] = value; } },
    textContent: props.text ?? '',
    addEventListener(name, listener) { this.listeners[name] = listener; },
    prepend(child) { this.children.unshift(child); },
    // As the DOM does, the text is what the node now holds, so a count built from parts reads whole.
    replaceChildren(...next) {
      this.children = next;
      this.textContent = next.map((child) => (typeof child === 'string' ? child : child.textContent)).join('');
    },
    setAttribute(name, value) { this.attributes[name] = value; },
    ...props,
  };
  for (const [name, value] of Object.entries(props)) {
    if (name.startsWith('aria-')) result.attributes[name] = value;
  }
  return result;
}

function element(_tag, props = {}, children = []) {
  return { ...node(props, children), tag: _tag };
}

function findById(root, id) {
  if (!root) return null;
  if (root.id === id) return root;
  for (const child of root.children ?? []) {
    if (typeof child !== 'string') {
      const found = findById(child, id);
      if (found) return found;
    }
  }
  return null;
}

function gateway() {
  const nodes = {
    primary: node(),
    secondary: node(),
    more: node({ hidden: true }),
    status: node({ class: 'visually-hidden', hidden: false }),
  };
  return {
    nodes,
    querySelector(selector) {
      return {
        '[data-primary-paths]': nodes.primary,
        '[data-secondary-paths]': nodes.secondary,
        '[data-more-paths]': nodes.more,
        '[data-paths-status]': nodes.status,
      }[selector];
    },
  };
}

function harness({
  catalogLoader = null,
  populated = false,
  nextIssue = { issueId: 7, title: 'Next issue', seriesName: 'Series (2026)', number: '3' },
  progress = { read: 1, total: 2 },
  readerPresentation,
  categorySelector,
} = {}) {
  const firstGateway = gateway();
  const secondGateway = gateway();
  const categoriesRoot = node();
  const nodes = {
    home: node({ hidden: false }),
    categoriesHeading: node(),
    categoriesRoot,
    continueSection: node(),
    continueHeading: node({ text: 'Continue reading' }),
    continueBar: node(),
    continueFill: node(),
    continueCount: node(),
    continueNext: node(),
    continueImage: node(),
    continueFallback: node(),
    continueSeries: node(),
    continueNumber: node(),
    continueRead: node({ text: 'Open in Marvel app' }),
    continueDone: node({ text: 'Mark read' }),
    continueOpen: node({ text: 'Open Reading List' }),
    continueDeferred: node(),
    yoursSection: node(),
    yoursList: node(),
    gateways: [firstGateway, secondGateway],
    copyrights: [node()],
  };
  const list = { id: 'a', name: 'Alpha order', itemIds: [7, 8].slice(0, progress.total) };
  const state = {
    read: Object.fromEntries(list.itemIds.slice(0, progress.read).map((id) => [id, 1])),
    listOrder: populated ? ['a'] : [],
    lists: populated ? { a: list } : {},
  };
  const calls = {
    covers: [],
    coverFallbacks: [],
    done: 0,
    failures: [],
    navigate: [],
    previews: [],
    open: 0,
    read: [],
    saved: [],
    warnings: [],
  };
  const categories = [
    {
      key: 'timeline',
      route: 'catalog',
      tier: 'primary',
      icon: 'E736',
      heading: 'Modern Timeline',
      label: 'Browse by year',
      count: 2,
    },
    {
      key: 'young-readers',
      route: 'young-readers',
      tier: 'secondary',
      icon: 'E7BE',
      heading: 'Young readers',
      label: 'Stories for kids',
      count: 1,
    },
  ];
  const catalog = {
    dropped: 0,
    lists: [{ id: 'recommended', name: 'Recommended' }],
    paths: [],
  };
  const view = createHomeView({
    categoriesForCatalog: categorySelector ?? (() => categories),
    createIcon: (name, className) => node({
      class: className, 'aria-hidden': 'true', focusable: 'false', symbol: name,
    }),
    clearCatalogNotice: () => {},
    el: element,
    elements: () => ({
      ...nodes,
      firstRun: findById(categoriesRoot, 'home-first-run'),
    }),
    getActiveListId: () => 'a',
    getState: () => state,
    hueOf: () => 'hue',
    labelledName: (label, context) => `${label}: ${context}`,
    loadCatalog: catalogLoader ?? (async () => catalog),
    onCatalogDropped: (count) => calls.warnings.push(count),
    onCatalogLoadFailure: (options) => calls.failures.push(options),
    onDone: () => { calls.done += 1; },
    onNavigateCategory: (category) => calls.navigate.push(category.route),
    onNavigateHub: (viewName) => calls.navigate.push(viewName),
    onOpen: () => { calls.open += 1; },
    onReviewDeferred: () => calls.navigate.push('deferred'),
    onRead: (...args) => calls.read.push(args),
    readerPresentation,
    paintCover: (...args) => calls.covers.push(args),
    paintCoverUrl: (...args) => calls.coverFallbacks.push(args),
    renderSavedLists: (...args) => calls.saved.push(args),
    seriesOnly: (name) => name.replace(/\s+\(.*/, ''),
    shortTitle: (name) => name,
    upNext: () => nextIssue,
  });
  return { calls, catalog, categories, nodes, state, view };
}

function creatorHarness({ catalogLoader } = {}) {
  const nodes = { filters: node(), results: node(), status: node(), emptyHome: node() };
  const catalog = { lists: [] };
  const calls = { failures: [], previews: [], clears: 0, covers: [] };
  let current = true;
  const view = createCreatorsView({
    clearCatalogNotice: () => { calls.clears += 1; },
    el: element,
    elements: () => nodes,
    hueOf: () => 'hue',
    isCurrent: () => current,
    loadCatalog: catalogLoader ?? (async () => catalog),
    onLoadFailure: (options) => calls.failures.push(options),
    onPreview: (entry) => calls.previews.push(entry.id),
    paintCoverUrl: (...args) => calls.covers.push(args),
    shortTitle: (name) => name,
  });
  return { calls, catalog, nodes, view, leave: () => { current = false; } };
}

test('Creators includes all creator runs and the existing Claremont spotlight without changing the catalog', async () => {
  const h = creatorHarness();
  const bundled = JSON.parse(readFileSync(join(ROOT, 'src/data/catalog.json'), 'utf8'));
  h.catalog.lists = bundled.lists;
  const claremont = bundled.lists.find((list) => list.id === 'xmen-claremont-era');
  const expected = bundled.lists.filter((list) => list.type === 'creator-run' || list === claremont);
  const original = JSON.stringify(h.catalog);
  await h.view.render();
  assert.equal(expected.length, 7 + registeredCreatorGuides.length + 1);
  assert.equal(claremont.type, 'character-run');
  assert.equal(h.nodes.status.hidden, true);
  assert.deepEqual(h.nodes.results.children.map((row) => row.children[0].dataset.creatorRun),
    expected.map((list) => list.id));
  const select = h.nodes.filters.children[0].children[1];
  assert.ok(select.children.some((option) => option.value === 'Chris Claremont'));
  select.value = 'Chris Claremont';
  select.onchange();
  const links = h.nodes.results.children.map((row) => row.children[0]);
  assert.deepEqual(links.map((link) => link.dataset.creatorRun),
    expected.filter((list) => list.writers.includes('Chris Claremont')).map((list) => list.id));
  const link = links.find((link) => link.dataset.creatorRun === claremont.id);
  assert.equal(link.href, '#/preview/xmen-claremont-era');
  link.onclick({ button: 0, preventDefault() {} });
  assert.deepEqual(h.calls.previews, [claremont.id]);
  assert.equal(JSON.stringify(h.catalog), original);
});

test('Creators dropdown keeps both coauthors, keeps its choice and open native preview links', async () => {
  const h = creatorHarness();
  h.catalog.lists = [
    { id: 'one', name: 'One run', type: 'creator-run', writers: ['Alpha', 'Beta'], count: 6 },
    { id: 'two', name: 'Another run', type: 'creator-run', writers: ['Gamma'], count: 1 },
    { id: 'event', name: 'Not a creator run', type: 'event', writers: ['Alpha'], count: 2 },
  ];
  await h.view.render();
  const [field] = h.nodes.filters.children;
  const [label, select] = field.children;
  assert.equal(select.tag, 'select');
  assert.equal(label.for, select.id);
  assert.deepEqual(select.children.map((option) => [option.value, option.textContent]),
    [['', 'All creators'], ['Alpha', 'Alpha'], ['Beta', 'Beta'], ['Gamma', 'Gamma']]);
  assert.equal(select.value, '');
  select.value = 'Beta';
  select.onchange();
  assert.equal(h.nodes.filters.children[0], field);
  assert.equal(h.nodes.results.children.length, 1);
  const link = h.nodes.results.children[0].children[0];
  assert.equal(link.tag, 'a');
  assert.equal(link.href, '#/preview/one');
  link.onclick({ button: 0, ctrlKey: true, preventDefault() { assert.fail('modified navigation intercepted'); } });
  assert.deepEqual(h.calls.previews, []);
  link.onclick({ button: 0, preventDefault() {} });
  assert.deepEqual(h.calls.previews, ['one']);
  select.value = '';
  select.onchange();
  assert.equal(h.nodes.results.children.length, 2);
  select.value = 'Beta';
  select.onchange();
  const opener = h.nodes.results.children[0].children[0];
  await h.view.render();
  assert.equal(h.nodes.filters.children[0].children[1], select,
    'a saved-data refresh does not detach the focused dropdown or preview opener');
  assert.equal(select.value, 'Beta');
  assert.equal(h.nodes.results.children[0].children[0], opener);
  h.calls.covers.length = 0;
  h.view.refreshCovers();
  assert.equal(h.calls.covers.length, 1, 'cover preference repaints only the displayed run');
  assert.equal(h.nodes.results.children[0].children[0], opener, 'cover changes do not replace the opener');
});

test('Creators exposes loading, catalog retry and a Home destination when empty', async () => {
  let fails = true;
  const h = creatorHarness({ catalogLoader: async () => {
    if (fails) throw new Error('test catalog failure');
    return { lists: [{ id: 'run', name: 'Run', type: 'creator-run', writers: ['Alpha'], count: 2 }] };
  } });
  const pending = h.view.render();
  assert.equal(h.nodes.status.textContent, 'Loading Reading Lists...');
  await pending;
  assert.equal(h.nodes.status.hidden, true);
  assert.equal(h.calls.failures.length, 1);
  fails = false;
  await h.calls.failures[0].retry();
  assert.equal(h.nodes.results.children.length, 1);
  assert.equal(h.calls.clears, 2);
  const empty = creatorHarness();
  await empty.view.render();
  assert.equal(empty.nodes.status.textContent, 'No creator runs here yet. Browse Reading Lists.');
  assert.equal(empty.nodes.status.hidden, false);
  assert.equal(empty.nodes.emptyHome.hidden, false);
  assert.equal(empty.nodes.filters.children.length, 0);
  assert.equal(empty.nodes.results.children.length, 0);
});

test('Creators does not publish late catalog results after leaving the page', async () => {
  let resolve;
  const h = creatorHarness({ catalogLoader: () => new Promise((done) => { resolve = done; }) });
  const pending = h.view.render();
  h.leave();
  resolve({ lists: [{ id: 'run', name: 'Run', type: 'creator-run', writers: ['Alpha'], count: 2 }] });
  await pending;
  assert.equal(h.nodes.results.children.length, 0);
  assert.equal(h.calls.failures.length, 0);
});

test('510 Home distinguishes deferred work from completion and exposes a separate review action', () => {
  const h = harness({ populated: true, nextIssue: null, progress: { read: 1, total: 2 } });
  h.state.read[7] = 510;
  h.state.lists.a.deferredIssueIds = [7, 8];
  h.view.wire();
  h.view.render();
  assert.equal(h.nodes.continueCount.textContent, '1 of 2 comics read');
  assert.equal(h.nodes.continueNext.textContent, '1 skipped comic left.');
  assert.equal(h.nodes.continueRead.hidden, true);
  assert.equal(h.nodes.continueDeferred.hidden, false);
  assert.equal(h.nodes.continueCount.children[0].textContent, '1');
  h.nodes.continueDeferred.listeners.click();
  assert.deepEqual(h.calls.navigate, ['deferred']);
  assert.deepEqual(h.calls.read, []);
  h.state.read[8] = 511;
  h.view.render();
  assert.equal(h.nodes.continueDeferred.hidden, true);
});

test('Home gateways and Continue expose native destinations without changing reading action callbacks', async () => {
  const h = harness({ populated: true });
  h.view.wire();
  h.view.render();
  await new Promise((resolve) => setImmediate(resolve));
  const link = h.nodes.gateways[0].nodes.primary.children[0].children[0];
  assert.equal(link.tag, 'a');
  assert.equal(link.href, '#/catalog');
  link.onclick({ button: 0, ctrlKey: true, preventDefault() { assert.fail('native default intercepted'); } });
  assert.deepEqual(h.calls.navigate, []);
  assert.equal(h.nodes.continueOpen.attributes.href, '#/read/a');
  h.nodes.continueOpen.listeners.click({ button: 0, metaKey: true, preventDefault() { assert.fail('native default intercepted'); } });
  assert.equal(h.calls.open, 0);
  h.nodes.continueOpen.listeners.click({ button: 0, preventDefault() {} });
  assert.equal(h.calls.open, 1);
  assert.equal(typeof h.nodes.continueRead.listeners.click, 'function');
});

test('Home offers the newcomer guide as its own card after saved lists and before Explore', () => {
  const html = readFileSync(join(ROOT, 'src/index.html'), 'utf8');
  const start = html.indexOf('<section id="view-home"');
  const end = html.indexOf('<section id="view-new-to-comics"', start);
  assert.ok(start >= 0 && end > start, 'Home markup exists');
  const home = html.slice(start, end);
  const order = ['id="home-continue"', 'id="home-yours"', 'id="home-new-reader"', 'id="home-categories"']
    .map((marker) => home.indexOf(marker));
  assert.ok(order.every((at, index) => at >= 0 && (index === 0 || at > order[index - 1])),
    'Continue reading, Your Reading Lists, the guide card, then Explore');
  const cardStart = home.indexOf('<section class="sec" id="home-new-reader"');
  const card = home.slice(cardStart, home.indexOf('</section>', cardStart));
  assert.doesNotMatch(card.slice(0, card.indexOf('>')), /\shidden\b/, 'the card shows for new and returning readers alike');
  assert.match(card, /aria-labelledby="home-new-reader-h"/);
  assert.match(card, /<h2 id="home-new-reader-h">New to comics\?<\/h2>/);
  assert.equal((card.match(/<p>/g) ?? []).length, 1, 'the only paragraph holds the button; no body sentence');
  assert.doesNotMatch(card, /Start the Modern Timeline|home-start-timeline/,
    'the Explore lead card is the Modern Timeline\'s one way in, so the guide card does not repeat it');
  const links = [...home.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)]
    .filter(([, attrs]) => /href="#\/new-to-comics"/.test(attrs));
  assert.equal(links.length, 1, 'the card replaces the small link beside Explore');
  assert.ok(card.includes(links[0][0]), 'the one guide link is the card button');
  assert.equal(links[0][2].replace(/<svg\b[\s\S]*?<\/svg>/, '').trim(), 'Find a starting point');
  assert.match(links[0][1], /class="btn primary\b/);
  assert.match(links[0][1], /data-view="new-to-comics"/);
  const picks = card.match(/<a href="#\/critics-picks" class="([^"]*)"/);
  assert.match(picks?.[1] ?? '', /^btn btn-g\b/, "Critic's Picks keeps the secondary button");
  const css = readFileSync(join(ROOT, 'src/styles.css'), 'utf8');
  const picksRules = [...css.matchAll(/[^{}]*\.home-picks-link[^{]*\{([^}]*)\}/g)].map(([, body]) => body).join(';');
  assert.doesNotMatch(picksRules, /background|border-color|color:/,
    "no fill competes with the starting point, so Critic's Picks reads as the quieter action");
  const explore = home.slice(home.indexOf('id="home-categories"'));
  assert.match(explore, /<div class="sec-h">\s*<h2 id="home-cat-h">Explore<\/h2>\s*<\/div>/);
});

test('the shared el() helper writes aria-hidden="true" for a true ARIA value and an empty value for HTML booleans', () => {
  const main = readFileSync(join(ROOT, 'src/js/main.js'), 'utf8');
  const source = main.match(/\nfunction el\(tag, props = \{\}, children = \[\]\) \{[\s\S]*?\n\}\r?\n/)?.[0];
  assert.ok(source, 'main.js keeps its el() helper');
  const document = {
    createElement: (tag) => ({
      tag, attributes: {}, dataset: {}, style: {}, children: [],
      setAttribute(name, value) { this.attributes[name] = value; },
      append(child) { this.children.push(child); },
      addEventListener() {},
    }),
    createTextNode: (text) => ({ text }),
  };
  const el = new Function('document', `${source}; return el;`)(document);
  const node = el('span', { class: 'init', 'aria-hidden': true, hidden: true, disabled: true, 'aria-label': 'Cover' });
  assert.equal(node.attributes['aria-hidden'], 'true', 'aria-hidden="" does not hide decorative cover letters');
  assert.equal(node.attributes.hidden, '');
  assert.equal(node.attributes.disabled, '');
  assert.equal(node.attributes['aria-label'], 'Cover');
});

test('the no-list Library state owns the guide link, not an empty saved list', () => {
  const html = readFileSync(join(ROOT, 'src/index.html'), 'utf8');
  const start = html.indexOf('<section class="empty-state" id="library-empty"');
  const end = html.indexOf('</section>', start);
  assert.ok(start >= 0 && end > start, 'the existing Library empty state exists');
  const empty = html.slice(start, end);
  assert.match(empty, /<a\b[^>]*href="#\/new-to-comics"[^>]*>New to comics\? Start here<\/a>/,
    'the zero-list Library state has its guide link');
  // One next step (owner, 2026-12-28): Search stays in the menu rather than in the empty state.
  assert.deepEqual([...empty.matchAll(/class="btn[^"]*"[^>]*>([^<]+)</g)].map((match) => match[1]), ['Browse Reading Lists']);
  assert.doesNotMatch(empty, /Reading Lists you add will show here/);
  const main = readFileSync(join(ROOT, 'src/js/main.js'), 'utf8');
  assert.match(main, /\$\('#library-empty'\)\.hidden = store\.state\.listOrder\.length !== 0;/,
    'the existing saved-list count remains authoritative');
});

test('Home view owns focused first-run choices, saved lists, and shared gateways', async () => {
  const h = harness();
  h.view.render();
  await new Promise((resolve) => setImmediate(resolve));

  const firstRun = findById(h.nodes.categoriesRoot, 'home-first-run');
  assert.equal(firstRun, null);
  assert.equal(h.nodes.continueSection.hidden, true);
  assert.equal(h.nodes.continueHeading.textContent, 'Continue reading');
  assert.equal(h.calls.saved.length, 1);

  for (const gatewayEntry of h.nodes.gateways) {
    assert.equal(gatewayEntry.nodes.primary.children.length, 1);
    assert.equal(gatewayEntry.nodes.secondary.children.length, 1);
    assert.equal(gatewayEntry.nodes.more.hidden, false);
    assert.equal(gatewayEntry.nodes.status.textContent, '');
    assert.equal(gatewayEntry.nodes.status.hidden, true);
  }
  const tile = h.nodes.gateways[0].nodes.primary.children[0].children[0];
  // #905: the title and its subtitle in the order the card shows them, with no count (owner, 2026-12-28).
  assert.equal(tile.attributes['aria-label'], 'Modern Timeline. Recommended journey.');
  // And the card's own text keeps them apart as words, which a reader of the text, the axe rules
  // pass among them, would otherwise run together as "Modern TimelineRecommended journey".
  const text = (part) => (typeof part === 'string' ? part : part.textContent || part.children.map(text).join(''));
  const copy = tile.children.find((child) => child.classList?.contains('home-path-copy'));
  assert.equal(text(copy), 'Modern Timeline Recommended journey');
  tile.onclick();
  assert.deepEqual(h.calls.navigate, ['catalog']);

  assert.equal(findById(h.nodes.categoriesRoot, 'btn-home-add'), null);
  assert.deepEqual(h.calls.navigate, ['catalog']);
});

// The iOS first-run check finds this tile by its exact name, and those Swift tests run only in CI's
// iOS jobs: in run 52506280489 it still expected the count-first name and failed on iPhone and iPad.
test('the iOS first-run check expects the name Home gives the Modern Timeline tile', async () => {
  const timeline = HOME_CATEGORIES.find(({ key }) => key === 'timeline');
  const h = harness({ categorySelector: () => [{ ...timeline, count: 152 }] });
  h.view.render();
  await new Promise((resolve) => setImmediate(resolve));
  const tile = h.nodes.gateways[0].nodes.primary.children[0].children[0];
  assert.equal(tile.dataset.category, 'timeline');
  const swift = readFileSync(join(ROOT, 'packaging/ios/RecapPageUITests/PresentationUITests.swift'), 'utf8');
  assert.equal(swift.match(/static let firstRunTileName = "([^"\\]*)"/)?.[1], tile.attributes['aria-label'],
    'PresentationUITests.swift expects the name Home renders for the recommended tile');
});

test('a period tile shows its name, then its dates, with no emblem or count, and is named in that order', () => {
  // Owner, 2026-12-29: Marvel Ages and Modern Age cards lead with the period's name and drop the
  // hourglass and the Reading List count.
  const icons = [];
  const view = createHomeView({
    el: (tag, props = {}, children = []) => ({ tag, props, children: [children].flat() }),
    createIcon: (name, className) => { icons.push(className); return { tag: 'svg', props: { class: className }, children: [] }; },
  });
  const silver = PUBLISHING_CATEGORIES.find(({ key }) => key === 'silver');
  const tile = view.categoryTile({ ...silver, count: 5, tier: 'secondary' }).children[0];
  const copy = tile.children.find((child) => child.props?.class === 'home-path-copy');
  assert.deepEqual(copy.children.map(({ props }) => props.class), ['home-path-title', 'eyebrow home-path-label']);
  assert.deepEqual(icons, ['gi home-path-arrow']);
  assert.ok(tile.props['aria-label'].startsWith('Silver Age'), tile.props['aria-label']);
  assert.doesNotMatch(tile.props['aria-label'], /Reading List/);
});

test('Home has no introductory or global Search shortcut before or after adding a list', () => {
  const h = harness({ catalogLoader: () => new Promise(() => {}) });
  const before = structuredClone(h.state);
  h.view.render();
  const firstRun = findById(h.nodes.categoriesRoot, 'home-first-run');
  assert.equal(firstRun, null);
  assert.equal(findById(h.nodes.categoriesRoot, 'btn-home-add'), null);
  assert.equal(findById(h.nodes.categoriesRoot, 'btn-home-browse'), null);
  assert.deepEqual(h.calls.navigate, []);
  assert.deepEqual(h.state, before);
  h.state.listOrder.push('a');
  h.state.lists.a = { id: 'a', name: 'Alpha order', itemIds: [] };
  h.view.render();
  assert.equal(findById(h.nodes.categoriesRoot, 'home-first-run'), null);
});

test('the guide card offers only the starting point and Critic\'s Picks, saved lists or not', () => {
  const h = harness({ catalogLoader: () => new Promise(() => {}) });
  const findStart = node({ class: 'btn primary' });
  Object.assign(h.nodes, { findStart });
  h.view.render();
  assert.equal(findStart.classList.contains('primary'), true, 'no saved list');
  assert.equal(findStart.classList.contains('btn-g'), false);

  h.state.listOrder.push('a');
  h.state.lists.a = { id: 'a', name: 'Alpha order', itemIds: [] };
  h.view.render();
  assert.equal(findStart.classList.contains('primary'), true, 'a saved list');
  assert.equal(findStart.classList.contains('btn-g'), false);

  const html = readFileSync(join(ROOT, 'src/index.html'), 'utf8');
  assert.doesNotMatch(html, /id="home-start-timeline"/);
  assert.match(html, /<a href="#\/new-to-comics" class="btn primary" id="home-find-start" data-view="new-to-comics">/);
});

test('Home Explore heading stays visible as Reading Lists are added and removed', () => {
  const h = harness({ catalogLoader: () => new Promise(() => {}) });
  h.view.render();
  assert.equal(h.nodes.categoriesHeading.classList.contains('visually-hidden'), false, 'no saved lists');

  h.state.listOrder.push('a');
  h.state.lists.a = { id: 'a', name: 'Alpha order', itemIds: [] };
  h.view.render();
  assert.equal(h.nodes.categoriesHeading.classList.contains('visually-hidden'), false, 'one saved list');
  assert.equal(h.nodes.home.classList.contains('has-library'), true);

  h.state.listOrder.length = 0;
  delete h.state.lists.a;
  h.view.render();
  assert.equal(h.nodes.categoriesHeading.classList.contains('visually-hidden'), false, 'after removal');
  assert.equal(h.nodes.home.classList.contains('has-library'), false);
});

test('453 Home refresh uses effective launchability and saved provenance without repainting gateways', () => {
  let temporary = false;
  const h = harness({
    populated: true,
    nextIssue: { issueId: -7, title: 'Manual comic', seriesName: '' },
    readerPresentation: (_issue, source) => {
      assert.equal(source, 'saved');
      return { launchable: temporary, temporary };
    },
  });
  h.view.wire();
  h.view.render();
  assert.equal(h.nodes.continueRead.hidden, false);
  assert.equal(h.nodes.continueRead.disabled, true);
  temporary = true;
  h.view.refreshReader();
  assert.equal(h.nodes.continueRead.hidden, false);
  assert.equal(h.nodes.continueRead.disabled, false);
  assert.equal(h.nodes.continueRead.textContent, 'Find on Marvel Comics');
  assert.equal(h.nodes.continueRead.attributes['aria-label'], 'Find on Marvel Comics: Marvel Comics website to find Manual comic (not a single-comic link)');
  assert.doesNotMatch(h.nodes.continueRead.attributes['aria-label'], /Unlimited|December/);
  assert.equal(h.nodes.continueNext.textContent, 'Next: Manual comic');
  h.nodes.continueRead.listeners.click({});
  assert.equal(h.calls.read.at(-1)[2], 'saved');
  assert.equal(h.calls.read.at(-1)[0].digitalId, undefined);
  temporary = false;
  h.view.refreshReader();
  assert.equal(h.nodes.continueRead.disabled, true);
  assert.doesNotMatch(h.nodes.continueNext.textContent, /temporary/);
});

test('Home view paints populated Continue details and accessible actions', () => {
  const h = harness({ populated: true });
  h.view.render();

  assert.equal(h.nodes.categoriesHeading.classList.contains('visually-hidden'), false);
  assert.equal(findById(h.nodes.categoriesRoot, 'home-first-run'), null);
  assert.equal(h.nodes.continueSection.hidden, false);
  assert.equal(h.nodes.continueHeading.textContent, 'Alpha order');
  // The count is the card's one reading of its progress (#876): the read figure leads it, and the bar
  // repeats it for the eye with no progress semantics of its own, which the markup hides.
  assert.equal(h.nodes.continueCount.textContent, '1 of 2 comics read');
  assert.equal(h.nodes.continueCount.children[0].textContent, '1');
  assert.equal(h.nodes.continueCount.children[0].classList.contains('glance-n'), true);
  assert.deepEqual(Object.keys(h.nodes.continueBar.attributes), []);
  assert.equal(h.nodes.continueBar.hidden, false);
  assert.equal(h.nodes.continueFill.style['--glance-share'], '50.0%');
  assert.equal(h.nodes.continueNext.textContent, 'Next: Next issue');
  assert.equal(h.nodes.continueSeries.textContent, 'Series');
  assert.equal(h.nodes.continueNumber.textContent, '#3');
  assert.equal(h.nodes.continueRead.textContent, 'Find on Marvel Comics');
  assert.equal(h.nodes.continueRead.attributes['aria-label'], 'Find on Marvel Comics: Marvel Comics website to find Next issue (not a single-comic link)');
  assert.equal(h.nodes.continueOpen.attributes['aria-label'], 'Open Reading List: Alpha order');
  assert.equal(h.calls.covers.length, 1);

  // #1601: a comic the bundled table links, or a viewer-tagged comic, keeps the plain Read label.
  for (const nextIssue of [
    { issueId: 52447, title: 'Linked issue', seriesName: 'Series', number: '1' },
    { issueId: -(8e15 + 4879), appViewer: 4879, title: 'Viewer issue', seriesName: 'Series', number: '1' },
  ]) {
    const linked = harness({ populated: true, nextIssue });
    linked.view.render();
    assert.equal(linked.nodes.continueRead.textContent, 'Open in Marvel app', nextIssue.title);
    assert.equal(linked.nodes.continueRead.attributes['aria-label'], `Open in Marvel app: ${nextIssue.title}`);
  }
  // An untagged key in the viewer range is not decoded into a viewer.
  const untagged = harness({ populated: true, nextIssue: { issueId: -8000000000012618, title: 'Old comic', seriesName: '' } });
  untagged.view.render();
  assert.equal(untagged.nodes.continueRead.textContent, 'Find on Marvel Comics');
});

test('446 Setup stays on contextual browse pages without gating direct entry from Home', async () => {
  const h = harness();
  h.view.render();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(findById(h.nodes.categoriesRoot, 'home-recommended'), null);
  const timeline = h.nodes.gateways[0].nodes.primary.children[0].children[0];
  timeline.onclick();
  assert.deepEqual(h.calls.navigate, ['catalog']);
  assert.deepEqual(h.state.listOrder, []);

  const list = {
    id: 'setup-to-modern-timeline',
    name: 'Setup to Modern Timeline',
    description: 'Earlier stories.',
    count: 21,
  };
  let feature;
  const presentation = createCatalogPresentation({
    el: element,
    elements: { query: (selector) => selector.endsWith('-results')
      ? { before: (value) => { feature = value; } }
      : null },
    hueOf: () => 0,
    isInLibrary: () => false,
    onPreview: () => {},
    paintCoverUrl: () => {},
    shortTitle: (title) => title,
  });
  // Owner decision, 2026-12-29: on the Modern Timeline the earlier stories are one closed
  // disclosure named "Earlier stories (optional)" that holds the card, with no intro or About.
  presentation.ensureSetupGuideFeature([list], 'catalog', (lists) => lists[0]);
  assert.equal(feature.children.length, 1);
  const [disclosure] = feature.children;
  assert.equal(disclosure.tag, 'details');
  assert.notEqual(disclosure.open, true);
  assert.equal(disclosure.children[0].textContent, 'Earlier stories (optional)');
  assert.equal(disclosure.children.length, 2);
  assert.equal(findById(disclosure, 'modern-timeline-feature-h').textContent, list.name);
  for (const surface of ['age-marvel-knights-heroes-return']) {
    presentation.ensureSetupGuideFeature([list], surface, (lists) => lists[0]);
    const intro = feature.children[0].children[1].textContent;
    assert.match(intro, /^An optional guide to earlier stories\..*directly\./);
    const help = feature.children[0].children[2];
    assert.notEqual(help.open, true);
    assert.equal(help.children[0].textContent, 'About this starting point');
    const copy = help.children[1].textContent;
    assert.match(copy, /^New to Marvel\? .*historical context.*characters and events/);
    assert.match(copy, /optional;/);
    assert.match(copy, /you can enter this age directly\./);
    assert.doesNotMatch(copy, /Read this orientation guide first/);
    assert.equal(feature.dataset.featuredList, list.id);
    assert.equal(findById(feature, `${feature.id}-h`).textContent, list.name);
  }
});

test('Home view completion state removes the read action without inventing a next issue', () => {
  const h = harness({ populated: true, nextIssue: null, progress: { read: 2, total: 2 } });
  h.view.render();

  assert.equal(h.nodes.continueNext.textContent, 'All comics read.');
  assert.equal(h.nodes.continueRead.hidden, true);
  assert.equal(h.nodes.continueSeries.textContent, 'Alpha order');
  assert.equal(h.nodes.continueNumber.textContent, '');
  assert.equal(h.nodes.continueCount.textContent, '2 of 2 comics read');
  assert.equal(h.nodes.continueFill.style['--glance-share'], '100.0%');
  assert.equal(h.calls.coverFallbacks.length, 1);
});

test('Continue distinguishes a finished main event from the full list and keeps the list reachable', () => {
  const h = harness({ populated: true, nextIssue: null });
  const core = [21034, 21252, 21398, 21572, 21767, 22001, 22332, 22527];
  Object.assign(h.state.lists.a, {
    catalogId: 'secret-invasion', itemIds: [...core, 42], mainEventOnly: true, deferredIssueIds: [42],
  });
  h.state.read = Object.fromEntries(core.map((id) => [id, 1]));
  h.view.wire();
  h.view.render();
  assert.equal(h.nodes.continueNext.textContent, 'Main event complete');
  assert.equal(h.nodes.continueCount.textContent, '8 of 8 comics read');
  assert.equal(h.nodes.continueDeferred.hidden, true);
  h.nodes.continueOpen.listeners.click();
  assert.equal(h.calls.open, 1);
  h.state.lists.a.mainEventOnly = false;
  h.view.render();
  assert.equal(h.nodes.continueNext.textContent, '1 skipped comic left.');
  assert.equal(h.nodes.continueCount.textContent, '8 of 9 comics read');
  assert.equal(h.nodes.continueDeferred.hidden, false);
});

test('441 Home describes an empty saved list without claiming completion or changing its contents', () => {
  const h = harness({ populated: true, nextIssue: null, progress: { read: 0, total: 0 } });
  h.state.lists.a.itemIds = [];
  const before = structuredClone(h.state);
  h.view.wire();
  h.view.render();

  assert.equal(h.nodes.continueSection.hidden, false);
  assert.equal(h.nodes.continueNext.textContent, 'No comics yet.');
  assert.equal(h.nodes.continueSection.classList.contains('continue-empty'), true);
  assert.equal(h.nodes.continueRead.hidden, true);
  assert.equal(h.nodes.continueCount.hidden, true);
  // An empty list has no progress to draw, so its bar goes, as it always has.
  assert.equal(h.nodes.continueFill.style['--glance-share'], '0%');
  assert.equal(h.nodes.continueBar.hidden, true);
  assert.equal(h.nodes.continueOpen.attributes['aria-label'], 'Open Reading List: Alpha order');
  h.nodes.continueRead.listeners.click({});
  h.nodes.continueOpen.listeners.click();
  assert.equal(h.calls.read.length, 0);
  assert.equal(h.calls.open, 1);
  assert.deepEqual(h.calls.navigate, []);
  assert.deepEqual(h.state, before);
});

test('Home view wires only local controls and delegates controller effects', () => {
  const h = harness({ populated: true });
  h.view.wire();
  const event = {};
  h.nodes.continueRead.listeners.click(event);
  h.nodes.continueOpen.listeners.click();

  assert.equal(h.calls.read.length, 1);
  assert.equal(h.calls.read[0][0].title, 'Next issue');
  assert.equal(h.calls.read[0][1], event);
  assert.equal(h.calls.open, 1);
});

test('a newer gateway render makes an earlier catalog failure stale', async () => {
  let rejectCatalog;
  const catalogLoad = new Promise((resolve, reject) => {
    rejectCatalog = reject;
  });
  const h = harness({ catalogLoader: () => catalogLoad });

  const firstRender = h.view.renderGateways();
  const secondRender = h.view.renderGateways();
  rejectCatalog(new Error('catalog failed'));
  await Promise.all([firstRender, secondRender]);

  assert.equal(h.calls.failures.length, 2);
  assert.equal(h.calls.failures[0].isCurrent(), false);
  assert.equal(h.calls.failures[1].isCurrent(), true);
});

test('Home keeps the local Universe gateway when the Reading List catalog fails', async () => {
  const h = harness({
    catalogLoader: async () => { throw new Error('offline'); },
    categorySelector: (catalog) => catalog.lists.length ? [] : [{
      key: 'universes', route: 'universes', tier: 'secondary', icon: 'universes',
      heading: 'Universes', label: 'Browse realities', count: 31, plural: 'universes',
    }],
  });
  await h.view.renderGateways();
  const gateway = h.nodes.gateways[0].nodes;
  assert.equal(gateway.more.hidden, false);
  const link = gateway.secondary.children[0].children[0];
  assert.equal(link.href, '#/universes');
  assert.equal(link.attributes['aria-label'], 'Universes. Browse realities.');
  assert.equal(h.calls.failures.length, 1);
});

test('main constructs Home once while the view has no controller or concrete-view dependency', () => {
  const main = readFileSync(join(ROOT, 'src/js/main.js'), 'utf8');
  const source = readFileSync(join(ROOT, 'src/js/views/home.js'), 'utf8');

  assert.match(main, /const homeView = createHomeView\(\{/);
  assert.match(main, /if \(next === 'home'\) homeView\.render\(\);/);
  assert.doesNotMatch(main, /next === 'browse'/, 'Browse returned as a view with a gateway of its own');
  assert.match(main, /homeView\.wire\(\);/);
  assert.match(main, /homeView\.categoryTile\(/);
  assert.doesNotMatch(main, /homeView\?\.(?:render|renderGateways|categoryTile|wire)|if \(homeView\)/);
  assert.doesNotMatch(source, /(?:main|storage)\.js|views\/(?:issue|library|progress)\.js/);
});

// UX-41 (#829). Continue reading offered Read but not Done, so finishing the loop from Home meant
// opening the list. Done now sits beside Read for the comic the card names, sharing the reading
// view's result and Undo; Home only shows it and hands the press on.
test('UX-41 Continue reading offers Done beside Read whenever a comic is next, even when Read cannot launch', () => {
  let launchable = false;
  const h = harness({ populated: true, readerPresentation: () => ({ launchable, temporary: false }) });
  h.view.wire();
  h.view.render();
  assert.equal(h.nodes.continueRead.disabled, true, 'Read waits for a reader link');
  assert.equal(h.nodes.continueDone.hidden, false, 'Done shows with Read');
  assert.notEqual(h.nodes.continueDone.disabled, true, 'marking a comic read needs no reader link');
  launchable = true;
  h.view.refreshReader();
  assert.equal(h.nodes.continueDone.hidden, false);
  for (const [name, options, setup] of [
    ['finished', { nextIssue: null, progress: { read: 2, total: 2 } }],
    ['only deferred left', { nextIssue: null, progress: { read: 1, total: 2 } }, (state) => { state.lists.a.deferredIssueIds = [8]; }],
    ['empty', { nextIssue: null, progress: { read: 0, total: 0 } }, (state) => { state.lists.a.itemIds = []; }],
  ]) {
    const quiet = harness({ populated: true, ...options });
    setup?.(quiet.state);
    quiet.view.render();
    assert.equal(quiet.nodes.continueRead.hidden, true, `${name}: no Read`);
    assert.equal(quiet.nodes.continueDone.hidden, true, `${name}: no Done either`);
  }
});

test('UX-41 Done on Continue reading hands on one press and ignores a held Enter', () => {
  const h = harness({ populated: true });
  h.view.wire();
  h.view.render();
  h.nodes.continueDone.listeners.click({});
  assert.equal(h.calls.done, 1, 'one press, one Done');
  assert.deepEqual(h.calls.read, [], 'Done does not launch the reader');
  const press = (key, repeat) => ({ key, repeat, preventDefault() { this.prevented = true; } });
  const held = press('Enter', true);
  h.nodes.continueDone.listeners.keydown(held);
  assert.equal(held.prevented, true, 'an auto-repeated Enter does not activate Done again');
  for (const fresh of [press('Enter', false), press(' ', true)]) {
    h.nodes.continueDone.listeners.keydown(fresh);
    assert.equal(fresh.prevented, undefined, `${JSON.stringify(fresh.key)} keeps its native activation`);
  }
});

test('UX-41 Home\'s Done follows Read as a secondary command, named as the hero\'s is', () => {
  const html = readFileSync(join(ROOT, 'src/index.html'), 'utf8');
  const card = html.match(/<section id="home-continue"[\s\S]*?\n {12}<\/section>/)?.[0] ?? '';
  assert.match(card, /<h2 id="chero-h" tabindex="-1">/, 'the card heading can take focus when Done goes');
  const row = card.match(/<div class="cta" id="chero-actions">([\s\S]*?)<\/div>/)?.[1] ?? '';
  const buttons = [...row.matchAll(/<button([^>]*)>([^<]*)<\/button>/g)]
    .map(([, attributes, label]) => ({ attributes, label: label.trim() }));
  assert.deepEqual(buttons.slice(0, 2).map(({ label }) => label), ['Open in Marvel app', 'Mark read'], 'Done sits directly after Read');
  const [read, done] = buttons;
  assert.match(read.attributes, /class="btn"/, 'Read stays the primary command');
  assert.equal(buttons.filter(({ attributes }) => /class="btn"/.test(attributes)).length, 1, 'and the only one');
  assert.match(done.attributes, /id="btn-chero-done"/);
  assert.match(done.attributes, /class="btn btn-g"/, 'Done is secondary');
  // The label says what Done does, so neither Done carries a description that repeats it.
  assert.doesNotMatch(done.attributes, /aria-describedby/);
  assert.doesNotMatch(html, /id="(?:chero|hero)-done-help"/);
  // The hero's hint names the D shortcut and goes when D is off; D never acts on Home.
  assert.doesNotMatch(done.attributes, /has-tooltip|data-tooltip|aria-keyshortcuts/);
});
