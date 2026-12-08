import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { parseCatalog } from '../src/js/lib/catalog.js';
import { rankLists } from '../src/js/lib/listSearch.js';
import {
  createSearchListsView, comicsLine, creatorsLine, listsLine, seriesLine, OFFLINE_LINE, NAME_PAGE, TOP_PER_GROUP,
} from '../src/js/views/search-lists.js';

const catalog = parseCatalog(JSON.parse(await readFile(new URL('../src/data/catalog.json', import.meta.url), 'utf8')));
const LISTS = rankLists(catalog.lists, 'mcu prep', { guides: null }).length;

function descendants(node) {
  return typeof node === 'object' && node !== null
    ? [node, ...(node.children ?? []).flatMap(descendants)] : [];
}

function matches(node, selector) {
  return node.tag === selector;
}

function harness({
  loadCatalog = async () => catalog, online = true, seriesCount = 12, creatorCount = 2,
  nameResults = null,
} = {}) {
  let focused = null;
  const el = (tag, props = {}, children = []) => {
    const node = {
      tag, children: [], hidden: false, textContent: '', dataset: {}, attributes: {}, classes: new Set(),
      append(...next) { for (const child of next) this.children.push(child); },
      replaceChildren(...next) { this.children = []; this.append(...next); },
      setAttribute(name, value) { this.attributes[name] = value; },
      getAttribute(name) { return this.attributes[name]; },
      querySelectorAll(selector) { return descendants(this).slice(1).filter((child) => matches(child, selector)); },
      querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; },
      classList: { toggle(name, on) { if (on) node.classes.add(name); else node.classes.delete(name); } },
      focus() { focused = this; },
      ...props,
    };
    node.append(...[].concat(children));
    return node;
  };
  const group = () => ({ section: el('section', { hidden: true }), grid: el('div'), more: el('button', { hidden: true }) });
  const input = el('input');
  const nodes = {
    card: el('section', { dataset: { scope: 'top' } }),
    input,
    browse: el('section'),
    scopes: el('div', { hidden: true }),
    count: el('p', { hidden: true }),
    suggestions: el('div', { hidden: true }),
    empty: el('p', { hidden: true }),
    panes: el('div', { hidden: true }),
    lists: group(),
    universes: group(),
    series: group(),
    creators: group(),
    comics: { section: el('section', { hidden: true }), more: el('button', { hidden: true }) },
  };
  const names = (kind, total) => Array.from({ length: total }, (_, i) => ({ name: `${kind} ${i + 1}`, issueCount: i }));
  const timers = [];
  const announced = [];
  const lookups = [];
  const opened = [];
  const view = createSearchListsView({
    el,
    elements: () => nodes,
    loadCatalog,
    loadGuides: async () => null,
    searchNames: async (kind, query, { limit }) => {
      if (nameResults) return nameResults(kind, query);
      const all = names(kind, kind === 'series' ? seriesCount : creatorCount);
      return { items: all.slice(0, limit), matched: all.length };
    },
    presentation: {
      catalogRow: (list, options) => el('article', { list, options }, [el('button')]),
    },
    thumb: () => el('span'),
    universeRow: (universe) => el('article', { universe }),
    comics: { lookup: (query, options) => lookups.push({ query, ...options }) },
    openNamed: (kind, item) => opened.push([kind, item.name]),
    announce: (message) => announced.push(message),
    isOnline: () => online,
    setTimer: (fn, delay) => { const timer = { fn, delay, live: true }; timers.push(timer); return timer; },
    clearTimer: (timer) => { if (timer) timer.live = false; },
  });

  const comicStatus = (phase, query, count = 0) => view.comicStatus({
    phase, item: { name: query }, items: Array.from({ length: count }, () => ({})),
  });
  return {
    view, nodes, announced, lookups, opened, input, comicStatus,
    rows: (kind) => nodes[kind].grid.children,
    focused: () => focused,
    scopeSelect: () => nodes.scopes.querySelector('select'),
    chosen: () => nodes.scopes.querySelector('select')?.value,
    choose: (value) => {
      const select = nodes.scopes.querySelector('select');
      select.value = value;
      select.onchange();
    },
    flush: () => { for (const timer of timers.splice(0)) if (timer.live) timer.fn(); },
    timers,
  };
}

const emptyCatalog = async () => ({ lists: [] });
const emptyNames = (kind, query) => ({
  items: [], matched: 0,
  suggestions: kind === 'series' && query === 'avengres' ? ['Avengers'] : [],
});

test('universe hints name the universe number rather than an Earth designation', async () => {
  const h = harness({ loadCatalog: emptyCatalog, nameResults: emptyNames });
  await h.view.update('');
  h.view.setScope('universes');
  assert.equal(h.nodes.count.textContent, 'Type a universe name or number to find it.');
  await h.view.update('zzqx');
  assert.equal(h.nodes.count.textContent, 'No universes match. Try another name or universe number.');
  h.view.setScope('top');
  h.comicStatus('complete', 'zzqx', 0);
  assert.equal(h.nodes.empty.children[0]?.text, 'No local results match. Try another name or universe number.');
});

test('empty local scopes offer optional names once and an online Top choice stays local with input focus', async () => {
  const h = harness({ loadCatalog: emptyCatalog, nameResults: emptyNames });
  await h.view.update('avengres');
  assert.equal(h.nodes.suggestions.hidden, false);
  const button = h.nodes.suggestions.children[1];
  assert.equal(button['aria-label'], 'Search for Avengers');
  button.focus();
  h.comicStatus('complete', 'avengres', 0);
  assert.equal(h.nodes.suggestions.children[1], button, 'comic completion keeps the focused suggestion node');
  assert.equal(h.focused(), button);
  h.flush();
  assert.equal(h.announced.length, 1);
  assert.match(h.announced[0], /Did you mean Avengers\?$/);
  await button.onclick();
  assert.equal(h.input.value, 'Avengers');
  assert.equal(h.focused(), h.input);
  assert.equal(h.view.scope, 'top');
  assert.equal(h.nodes.suggestions.hidden, true);
  assert.deepEqual(h.lookups, [], 'choosing a name is not an implicit comic lookup, even online in Top');
});

test('comics found for the typed title withdraw a Top suggestion', async () => {
  const h = harness({ loadCatalog: emptyCatalog, nameResults: emptyNames });
  await h.view.update('avengres');
  assert.equal(h.nodes.suggestions.hidden, false);
  assert.equal(h.nodes.empty.hidden, false);
  h.comicStatus('complete', 'avengres', 2);
  assert.equal(h.nodes.suggestions.hidden, true);
  assert.equal(h.nodes.empty.hidden, true, 'comic matches replace the empty-result next step');
});

test('suggestions require zero matches in the selected scope, all local scopes for Top, and never Comics', async () => {
  const h = harness({
    loadCatalog: emptyCatalog,
    nameResults: (kind) => ({
      items: [], matched: kind === 'creators' ? 1 : 0,
      suggestions: kind === 'series' ? ['Avengers Assemble', 'Avengers Academy'] : [],
    }),
  });
  await h.view.update('avengres');
  assert.equal(h.nodes.suggestions.hidden, true, 'a successful Top match suppresses suggestions');
  h.view.setScope('series');
  assert.equal(h.nodes.suggestions.hidden, false);
  assert.deepEqual(h.nodes.suggestions.children.slice(1).map((button) => button.children.join('')),
    ['Avengers Assemble', 'Avengers Academy'], 'retain matcher ranking rather than sorting names again');
  assert.match(h.announced.at(-1), /^No series match\. Did you mean Avengers Assemble, Avengers Academy\?$/);
  h.view.setScope('creators');
  assert.equal(h.nodes.suggestions.hidden, true);
  h.view.setScope('comics');
  assert.equal(h.nodes.suggestions.hidden, true);
  h.view.setScope('series');
  await h.nodes.suggestions.children[1].onclick();
  assert.equal(h.view.scope, 'series', 'a choice keeps its local scope');
});

test('a failed local index suppresses Top suggestions but not another successfully loaded empty scope', async () => {
  const h = harness({
    loadCatalog: emptyCatalog,
    nameResults: (kind, query) => {
      if (kind === 'creators') throw new Error('offline index');
      return emptyNames(kind, query);
    },
  });
  await h.view.update('avengres');
  assert.equal(h.nodes.suggestions.hidden, true);
  h.view.setScope('series');
  assert.equal(h.nodes.suggestions.hidden, false);
  h.view.setScope('creators');
  assert.equal(h.nodes.suggestions.hidden, true);
  assert.match(h.nodes.count.textContent, /offline index/);
});

test('replacement input cancels stale suggestions and speech before a slow new load or scope switch', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const h = harness({
    loadCatalog: emptyCatalog,
    nameResults: async (kind, query) => {
      if (query === 'hickamn') {
        await gate;
        return { items: [], matched: 0, suggestions: kind === 'creators' ? ['Jonathan Hickman'] : [] };
      }
      return emptyNames(kind, query);
    },
  });
  await h.view.update('avengres');
  const pending = h.view.update('hickamn');
  assert.equal(h.nodes.suggestions.hidden, true);
  h.flush();
  assert.deepEqual(h.announced, []);
  h.view.setScope('series');
  h.view.setScope('top');
  assert.equal(h.nodes.suggestions.hidden, true);
  assert.deepEqual(h.announced, []);
  release();
  await pending;
  h.flush();
  assert.equal(h.announced.length, 1);
  assert.match(h.announced[0], /hickamn.*Did you mean Jonathan Hickman\?$/);
  await h.view.update('');
  assert.equal(h.nodes.suggestions.hidden, true);
});

test('bundled Reading List suggestions work offline and Top deduplicates and caps names', async () => {
  const h = harness({
    online: false,
    nameResults: () => ({ items: [], matched: 0, suggestions: ['Civil War III', 'Civil War II', 'Civil War'] }),
  });
  await h.view.update('civl war');
  assert.equal(h.nodes.suggestions.children.length, 4, 'prompt and at most three unique buttons');
  assert.equal(h.nodes.suggestions.children[1].children.join(''), 'Civil War',
    'Top offers the shortest full name before longer alternatives from any group');
  h.view.setScope('lists');
  assert.equal(h.nodes.suggestions.hidden, false);
  const button = h.nodes.suggestions.children[1];
  const chosen = button.children.join('');
  await button.onclick();
  assert.equal(h.input.value, chosen);
  assert.ok(h.rows('lists').length > 0);
  assert.equal(h.nodes.suggestions.hidden, true);
  assert.deepEqual(h.lookups, []);
});
test('the count lines name an exact count, and comics only ever a count shown', () => {
  assert.equal(listsLine(1), '1 Reading List');
  assert.equal(listsLine(12), '12 Reading Lists');
  assert.equal(listsLine(0), 'No Reading Lists match');
  assert.equal(seriesLine(1), '1 series');
  assert.equal(creatorsLine(2), '2 creators');
  assert.equal(comicsLine(3), '3 comics shown.');
  assert.equal(comicsLine(50), '50 comics shown. Add words to narrow.');
  assert.equal(comicsLine(0), 'No comics match.');
});

test('an empty box shows Browse by and no scopes, and typing shows Top with three of each local group', async () => {
  const h = harness();
  await h.view.update('');
  assert.equal(h.nodes.browse.hidden, false);
  assert.equal(h.nodes.scopes.hidden, true);
  assert.equal(h.nodes.panes.hidden, true);
  await h.view.update('mcu prep');
  assert.equal(h.nodes.browse.hidden, true);
  assert.equal(h.nodes.scopes.hidden, false);
  assert.equal(h.chosen(), 'top');
  assert.equal(h.nodes.card.dataset.scope, 'top');
  assert.equal(h.nodes.count.textContent, 'Top results for “mcu prep”');
  for (const kind of ['lists', 'series']) {
    assert.equal(h.nodes[kind].section.hidden, false);
    assert.equal(h.rows(kind).length, TOP_PER_GROUP);
  }
  assert.equal(h.rows('creators').length, 2);
  assert.equal(h.nodes.lists.more.textContent, `See all ${LISTS} Reading Lists`);
  assert.equal(h.nodes.series.more.textContent, 'See all 12 series');
  assert.equal(h.nodes.creators.more.hidden, true, 'two creators need no See all');
  assert.equal(h.nodes.comics.section.hidden, true, 'comics are not looked up as the reader types');
  assert.deepEqual(h.lookups, []);
  assert.equal(h.rows('lists')[0].options.level, 'h3');
});

test('a scope switch shows the full group, keeps focus on the scope dropdown and announces its count once', async () => {
  const h = harness();
  await h.view.update('mcu prep');
  assert.equal(h.timers.filter((timer) => timer.live).length, 1, 'the typing announcement is pending');
  h.view.setScope('lists');
  assert.equal(h.chosen(), 'lists');
  assert.equal(h.focused(), h.scopeSelect());
  assert.equal(h.nodes.count.textContent, `${LISTS} Reading Lists`);
  assert.equal(h.rows('lists').length, LISTS);
  assert.equal(h.nodes.series.section.hidden, true);
  assert.equal(h.nodes.lists.more.hidden, true);
  assert.deepEqual(h.announced, [`${LISTS} Reading Lists`]);
  h.flush();
  assert.deepEqual(h.announced, [`${LISTS} Reading Lists`], 'the pending typing announcement was cancelled');
  h.view.setScope('series');
  assert.equal(h.nodes.count.textContent, '12 series');
  assert.equal(h.nodes.series.more.hidden, true, 'every series fits in one page');
  assert.deepEqual(h.lookups, [], 'no local scope sends a comic request');
});

test('the scopes are one labelled dropdown with the existing names, kept across repaints', async () => {
  const h = harness();
  await h.view.update('mcu prep');
  const select = h.scopeSelect();
  const label = h.nodes.scopes.querySelector('label');
  assert.equal(label.text, 'Show results for');
  assert.equal(label.for, select.id);
  assert.deepEqual(select.children.map((option) => [option.value, option.text]), [
    ['top', 'Top'], ['lists', 'Reading Lists'], ['universes', 'Universes'],
    ['series', 'Series'], ['creators', 'Creators'], ['comics', 'Comics'],
  ]);
  h.choose('series');
  assert.equal(h.nodes.card.dataset.scope, 'series');
  assert.equal(h.nodes.count.textContent, '12 series');
  assert.deepEqual(h.lookups, [], 'a local scope chosen from the dropdown sends nothing');
  await h.view.update('mcu prep x');
  assert.equal(h.scopeSelect(), select, 'typing repaints without replacing the dropdown');
  assert.equal(h.chosen(), 'series');
  h.choose('comics');
  assert.deepEqual(h.lookups.map((lookup) => lookup.query), ['mcu prep x'], 'opening Comics looks the query up once');
});

test('a comic lookup settling leaves the local rows standing, so a reader working down them keeps focus', async () => {
  const h = harness();
  await h.view.update('mcu prep');
  const rows = [...h.rows('lists'), ...h.rows('series')];
  h.view.submit();
  h.comicStatus('running', 'mcu prep');
  h.comicStatus('complete', 'mcu prep', 3);
  const after = [...h.rows('lists'), ...h.rows('series')];
  assert.ok(after.length === rows.length && after.every((row, i) => row === rows[i]), 'the same row nodes, not rebuilt copies');
});

test('Comics is looked up once per query: on first opening the scope or on Enter, never on a switch', async () => {
  const h = harness();
  await h.view.update('spider ');
  h.view.setScope('comics');
  assert.deepEqual(h.lookups, [{ query: 'spider' }]);
  assert.deepEqual(h.announced, [], 'the lookup speaks its own busy notice, so the switch says nothing over it');
  h.comicStatus('running', 'spider');
  assert.equal(h.nodes.count.textContent, 'Looking up comics…');
  h.comicStatus('complete', 'spider', 50);
  assert.equal(h.nodes.count.textContent, '50 comics shown. Add words to narrow.');
  assert.equal(h.nodes.comics.section.hidden, false);
  for (const scope of ['top', 'lists', 'comics', 'creators', 'comics']) h.view.setScope(scope);
  h.view.submit();
  assert.equal(h.lookups.length, 1, 'switching and pressing Enter again send nothing');
  h.view.setScope('top');
  assert.equal(h.nodes.comics.section.hidden, false, 'Top shows the first comics once looked up');
  assert.ok(h.nodes.panes.classes.has('has-comics'));
  assert.equal(h.nodes.comics.more.hidden, false);
  assert.equal(h.nodes.comics.more.textContent, 'See all 50 comics');
  assert.match(h.announced.at(-1), /, 50 comics shown\.$/);
  await h.view.update('hulk');
  assert.equal(h.nodes.comics.section.hidden, true, 'a new query hides the last query’s comics');
  h.view.submit();
  assert.deepEqual(h.lookups.at(-1), { query: 'hulk', reveal: false }, 'Top lists comics last, so Enter there must not scroll to them (#1712)');
  h.comicStatus('failed', 'hulk');
  h.view.submit();
  assert.equal(h.lookups.length, 3, 'a failed lookup can be tried again');
});

test('Enter in Comics still scrolls to the comics it looks up', async () => {
  const h = harness();
  await h.view.update('thor');
  h.view.setScope('comics');
  h.comicStatus('failed', 'thor');
  h.view.submit();
  assert.deepEqual(h.lookups.at(-1), { query: 'thor', reveal: true });
});

test('offline, the local scopes still work and Comics says it needs a connection without a request', async () => {
  const h = harness({ online: false });
  await h.view.update('mcu prep');
  assert.equal(h.rows('lists').length, TOP_PER_GROUP);
  h.view.setScope('comics');
  assert.equal(h.nodes.count.textContent, OFFLINE_LINE);
  assert.equal(h.announced.at(-1), OFFLINE_LINE);
  h.view.submit();
  assert.deepEqual(h.lookups, []);
  h.view.setScope('creators');
  assert.equal(h.nodes.count.textContent, '2 creators');
});

test('local scopes keep Enter local, and only the visible current comic query may speak', async () => {
  const h = harness();
  await h.view.update('spider');
  const status = { item: { name: 'spider' } };
  assert.equal(h.view.canReportComicStatus(status), true);
  for (const scope of ['lists', 'series', 'creators']) {
    h.view.setScope(scope);
    h.flush();
    const before = [...h.announced];
    h.view.submit();
    assert.deepEqual(h.lookups, [], scope);
    assert.deepEqual(h.announced, before, scope);
    assert.equal(h.view.scope, scope);
    assert.equal(h.view.canReportComicStatus(status), false);
  }
  h.view.setScope('top');
  assert.equal(h.view.canReportComicStatus(status), true);
  await h.view.update('spider-man');
  assert.equal(h.view.canReportComicStatus(status), false);
  assert.equal(h.view.canReportComicStatus({ item: { name: 'spider-man' } }), true);
});

test('a Browse tile chooses its scope, gives the reader the box and shows a hint rather than nothing', async () => {
  const h = harness();
  await h.view.update('');
  h.view.startScope('series', h.input);
  assert.equal(h.focused(), h.input);
  assert.equal(h.chosen(), 'series');
  assert.equal(h.nodes.scopes.hidden, false);
  assert.equal(h.nodes.browse.hidden, true);
  assert.equal(h.nodes.count.textContent, 'Type a series name to find it.');
  assert.deepEqual(h.announced, []);
  h.view.setScope('top');
  assert.equal(h.nodes.scopes.hidden, true, 'Top with an empty box returns to Browse by');
  assert.equal(h.focused(), h.input, 'focus goes to the box, not to the hidden scope dropdown');
  h.view.startScope('series', h.input);
  await h.view.update('spi');
  assert.equal(h.nodes.count.textContent, '12 series');
});

test('choosing a series or creator opens its screen, and Show more pages through the names', async () => {
  const h = harness({ seriesCount: 90 });
  await h.view.update('spider');
  h.rows('creators')[0].children.at(-1).onclick();
  assert.deepEqual(h.opened, [['creator', 'creators 1']]);
  h.view.setScope('series');
  assert.equal(h.rows('series').length, NAME_PAGE);
  assert.equal(h.nodes.series.more.hidden, false);
  await h.view.showMore('series');
  assert.equal(h.rows('series').length, NAME_PAGE * 2);
  assert.equal(h.focused(), h.rows('series')[NAME_PAGE].children.at(-1));
  h.rows('series')[0].children.at(-1).onclick();
  assert.deepEqual(h.opened.at(-1), ['series', 'series 1']);
});

test('typing announces once, after the pause, for the latest query', async () => {
  const h = harness();
  await h.view.update('m');
  await h.view.update('mcu prep');
  assert.deepEqual(h.announced, []);
  assert.ok(h.timers.every((timer) => timer.delay === 500));
  h.flush();
  assert.deepEqual(h.announced, [`Top results for “mcu prep”. ${LISTS} Reading Lists, No universes match, 12 series, 2 creators.`]);
  await h.view.update('mcu');
  await h.view.update('');
  h.flush();
  assert.equal(h.announced.length, 1, 'clearing the box cancels a pending announcement');
});

test('a slower earlier load cannot overwrite a later query', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let calls = 0;
  const h = harness({ loadCatalog: () => (calls++ === 0 ? gate.then(() => ({ lists: [] })) : Promise.resolve(catalog)) });
  const earlier = h.view.update('mcu prep');
  await h.view.update('House of M');
  const latest = h.rows('lists').map((row) => row.list.id);
  assert.equal(latest[0], 'house-of-m');
  release();
  await earlier;
  assert.deepEqual(h.rows('lists').map((row) => row.list.id), latest);
});

test('a late local catalog load keeps an already focused Universe result', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const h = harness({ loadCatalog: () => gate.then(() => ({ lists: [] })) });
  const pending = h.view.update('Earth1610');
  const result = h.rows('universes')[0];
  assert.equal(result.universe.id, 'ultimate-marvel');
  result.focus();
  release();
  await pending;
  assert.equal(h.rows('universes')[0], result);
  assert.equal(h.focused(), result);
});

test('a catalog failure shows a notice in the Reading Lists scope only', async () => {
  const h = harness({ loadCatalog: async () => { throw new Error('HTTP 500'); } });
  await h.view.update('mcu prep');
  h.view.setScope('lists');
  assert.equal(h.nodes.count.textContent, 'Reading Lists could not be loaded: HTTP 500.');
  h.view.setScope('series');
  assert.equal(h.nodes.count.textContent, '12 series');
});

test('Universe names, aliases and Earth forms are local search results with exact counts', async () => {
  const h = harness({ loadCatalog: async () => { throw new Error('offline'); }, nameResults: () => ({ items: [], matched: 0 }) });
  for (const [query, expected] of [
    ['Earth1610', 'ultimate-marvel'], ['Ultimate Marvel', 'ultimate-marvel'], ['MC2', 'mc2'],
    ['Marvel Comics 2', 'mc2'], ['Earth-982', 'mc2'], ['2099', 'marvel-2099'],
    ['Earth-65', 'spider-gwen'], ['Spider-Gwen', 'spider-gwen'],
  ]) {
    await h.view.update(query);
    assert.equal(h.rows('universes')[0].universe.id, expected, query);
    h.view.setScope('universes');
    assert.equal(h.nodes.count.textContent, '1 universe', query);
    assert.deepEqual(h.lookups, [], query);
    h.view.setScope('top');
  }
  await h.view.update('Ultimate');
  h.view.setScope('universes');
  assert.equal(h.nodes.count.textContent, '2 universes');
  assert.deepEqual(h.rows('universes').map(({ universe }) => universe.id).sort(), ['ultimate-marvel', 'ultimate-universe']);
  await h.view.update('not a known reality');
  assert.match(h.nodes.count.textContent, /No universes match.*Try/i);
  h.view.setScope('top');
  assert.equal(h.nodes.empty.hidden, true, 'a catalog failure is not presented as an empty result');
  assert.deepEqual(h.lookups, []);
});

test('an empty Top search gives a next step when all local groups were searched', async () => {
  const h = harness({ loadCatalog: emptyCatalog, nameResults: () => ({ items: [], matched: 0 }) });
  await h.view.update('unfindable');
  assert.equal(h.nodes.empty.hidden, false);
  const parts = descendants(h.nodes.empty);
  assert.ok(parts.some((node) => /Try another/i.test(node.text ?? '')), 'the existing message stays');
  assert.deepEqual(
    parts.filter((node) => node.tag === 'a').map((node) => [node.text, node.href]),
    [['Import a Reading List', '#/add-import'], ['Add a comic by hand', '#/add-manual']],
  );
  await h.view.update('still unfindable');
  assert.equal(descendants(h.nodes.empty).filter((node) => node.tag === 'a').length, 2, 'the links are not duplicated');
});

test('typing and switching make no network request and write no storage or history entry', async () => {
  const originals = {
    fetch: globalThis.fetch, localStorage: globalThis.localStorage, history: globalThis.history,
    indexedDB: globalThis.indexedDB, sessionStorage: globalThis.sessionStorage,
  };
  const calls = [];
  const spy = (name) => () => { calls.push(name); return undefined; };
  globalThis.fetch = async (...args) => { calls.push(`fetch ${args[0]}`); throw new Error('no network'); };
  const storage = (name) => ({ setItem: spy(`${name}.setItem`), removeItem: spy(`${name}.removeItem`), getItem: () => null });
  globalThis.localStorage = storage('localStorage');
  globalThis.sessionStorage = storage('sessionStorage');
  globalThis.indexedDB = { open: spy('indexedDB.open') };
  globalThis.history = { pushState: spy('history.pushState'), replaceState: spy('history.replaceState') };
  try {
    const h = harness();
    for (const query of ['s', 'sp', 'spider', 'spider-man 2099', '', 'mcu prep']) await h.view.update(query);
    for (const scope of ['lists', 'series', 'creators', 'top']) h.view.setScope(scope);
    const spelling = harness({ loadCatalog: emptyCatalog, nameResults: emptyNames });
    await spelling.view.update('avengres');
    await spelling.nodes.suggestions.children[1].onclick();
    assert.deepEqual(spelling.lookups, []);
    h.flush();
    assert.deepEqual(calls, []);
    assert.deepEqual(h.lookups, []);
  } finally {
    for (const [key, value] of Object.entries(originals)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});
