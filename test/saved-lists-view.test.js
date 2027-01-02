import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { addIssuesToList, createEmptyState, createList, markRead } from '../src/js/lib/model.js';
import { createSavedListsPresenter } from '../src/js/views/shared/saved-lists.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function element(tag, props = {}, children = []) {
  return { tag, props, children: [].concat(children) };
}

// A tile's element children, without the white space kept between its pieces.
const pieces = (link) => link.children.filter((child) => typeof child !== 'string');

function sectionFixture() {
  const head = {
    note: null,
    querySelector() { return this.note; },
    appendChild(node) { this.note = node; return node; },
  };
  return {
    section: {
      hidden: false,
      querySelector(selector) {
        if (selector === 'details .sec-note') return head.note ??= {};
        assert.equal(selector, '.sec-h');
        return head;
      },
    },
    head,
    results: {
      children: [],
      replaceChildren(...nodes) { this.children = nodes; },
    },
  };
}

test('Home shows compact cards with a percent and no stories while Library rows keep them, and Library warns when blocked', () => {
  const state = stateFixture();
  state.lists.empty = { name: 'Empty', itemIds: [] };
  state.lists.first.description = 'First story. Second sentence.';
  const covers = [];
  const presenter = createSavedListsPresenter({
    el: element, getState: () => state, openList: () => {}, paintCover: (...args) => covers.push(args),
  });
  const home = sectionFixture();
  const library = sectionFixture();
  const ids = ['first', 'second', 'empty'];
  const render = (target, options) => {
    presenter.render(target.section, target.results, { ids, ...options });
    return target.results.children.map((row) => row.children[0]);
  };
  const [reading, fresh, empty] = render(home, { compact: true });
  assert.equal(home.head.note.textContent, '3 Reading Lists');
  assert.equal(covers.length, 9);
  assert.equal(reading.props.class, null);
  assert.deepEqual(pieces(reading).map((part) => part.props.class), ['mosaic', 'yours-name', 'pbar', 'yours-count']);
  assert.equal(pieces(reading)[0].children.length, 3);
  assert.equal(pieces(reading)[2].children[0].props.style.width, '50.0%');
  assert.ok(!JSON.stringify(reading).includes('First story'));
  assert.equal(pieces(reading)[3].props.text, '50%');
  assert.equal(reading.props['aria-label'], 'First list. 50%. Open this list.');
  assert.equal(fresh.props['aria-label'], 'Second list. 0%. Open this list.');
  assert.equal(empty.props['aria-label'], 'Empty. 0%. Open this list.');
  const [listed] = render(library, { shelf: 'library' });
  assert.equal(listed.props.class, 'shelf-row');
  assert.ok(pieces(listed).some((part) => part.props.text === state.lists.first.description));
  assert.equal(listed.props['aria-label'], 'First list. First story. Second sentence. 1 of 2 read. Open this list.');
  assert.equal(listed.props['aria-description'], undefined);
  state.lists.first.deferredIssueIds = [2];
  const [blocked] = render(home, { compact: true });
  assert.equal(blocked.props['aria-label'], 'First list. 50%. Open this list.');
  const [counted] = render(library, { shelf: 'library' });
  assert.equal(pieces(counted).at(-1).props.text, '1 of 2 read · 1 skipped');
  assert.equal(counted.props['aria-label'], 'First list. First story. Second sentence. Only skipped issues left. 1 of 2 read · 1 skipped. Open this list.');
  assert.equal(library.head.note.textContent, '3 Reading Lists · 1 in progress · 2 not started');
  state.read[2] = 1001;
  assert.equal(pieces(render(home, { compact: true })[0]).at(-1).props.text, '100%');
  // A whole percent never reads as finished, or as untouched, when it is not.
  const share = (read, total) => {
    state.lists.big = { name: 'Big', itemIds: Array.from({ length: total }, (_, i) => 5000 + i) };
    state.read = Object.fromEntries(state.lists.big.itemIds.slice(0, read).map((id) => [id, 1]));
    presenter.render(home.section, home.results, { ids: ['big'], compact: true });
    return pieces(home.results.children[0].children[0]).at(-1).props.text;
  };
  assert.deepEqual([share(1, 300), share(299, 300), share(36, 300), share(300, 300)], ['1%', '99%', '12%', '100%']);
  assert.equal(home.head.note.textContent, '1 Reading List');
});

function stateFixture() {
  let state = createEmptyState();
  state = createList(state, { id: 'first', name: 'First list' });
  state = addIssuesToList(state, 'first', [
    { issueId: 1, title: 'One', seriesName: 'Alpha' },
    { issueId: 2, title: 'Two', seriesName: 'Alpha' },
  ]).state;
  state = markRead(state, 1, true, 1000);
  state = createList(state, { id: 'second', name: 'Second list' });
  state = addIssuesToList(state, 'second', [
    { issueId: 3, title: 'Three', seriesName: 'Beta' },
  ]).state;
  return state;
}

test('saved-list selection scopes active cards and its progress summary without changing default data', () => {
  const state = stateFixture();
  const before = JSON.stringify(state);
  const presenter = createSavedListsPresenter({
    el: element, getState: () => state, openList: () => {}, paintCover: () => {},
  });
  const target = sectionFixture();
  presenter.render(target.section, target.results, { ids: ['second'] });
  assert.equal(target.results.children.length, 1);
  assert.equal(target.head.note.textContent, '1 Reading List · 1 not started');
  assert.equal(target.results.children[0].children[0].children[1].props.text, 'Second list');
  presenter.render(target.section, target.results, { ids: [] });
  assert.equal(target.section.hidden, true);
  assert.equal(JSON.stringify(state), before);
});

test('completed-list presentation overrides status and details without falsifying partial read or deferred counts', () => {
  const state = stateFixture();
  state.lists.first.deferredIssueIds = [2];
  const presenter = createSavedListsPresenter({
    el: element, getState: () => state, openList: () => {}, paintCover: () => {},
  });
  const target = sectionFixture();
  presenter.render(target.section, target.results, {
    ids: ['first'],
    status: () => ({ text: 'Completed', className: 'badge-done' }),
    detail: () => 'Enjoyed. Completed today',
    summary: () => '1 completed list',
  });
  const button = target.results.children[0].children[0];
  assert.equal(pieces(button)[3].props.text, '1 / 2. 1 skipped');
  assert.equal(pieces(button)[4].props.text, 'Completed');
  assert.equal(pieces(button)[5].props.text, 'Enjoyed. Completed today');
  // #905: the tile's text in the order it is shown, then what the count means.
  assert.equal(button.props['aria-label'],
    'First list. 1 / 2. 1 skipped. Completed. Enjoyed. Completed today. 1 of 2 comics read. Open this list.');
  assert.equal(target.head.note.textContent, '1 completed list');
  state.lists.first.description = 'First story.';
  presenter.render(target.section, target.results, { ids: ['first'] });
  assert.ok(target.results.children[0].children[0].props['aria-label'].startsWith('First list. First story. 1 / 2.'));
});

test('one saved-list presenter paints Home and Library and delegates opening', () => {
  let state = stateFixture();
  const opened = [];
  const covers = [];
  const presenter = createSavedListsPresenter({
    el: element,
    getState: () => state,
    openList: (id) => opened.push(id),
    paintCover: (...args) => covers.push(args),
  });
  const home = sectionFixture();
  const library = sectionFixture();

  presenter.render(home.section, home.results);
  presenter.render(library.section, library.results);

  assert.equal(home.section.hidden, false);
  assert.equal(home.head.note.props.text, undefined);
  assert.equal(home.head.note.textContent, '2 Reading Lists · 1 in progress · 1 not started');
  assert.equal(library.head.note.textContent, home.head.note.textContent);
  assert.deepEqual(
    library.results.children.map((item) => item.children[0].children[1].props.text),
    home.results.children.map((item) => item.children[0].children[1].props.text),
  );
  assert.equal(
    home.results.children[0].children[0].props['aria-label'],
    'First list. 1 / 2. Reading. 1 of 2 comics read. Open this list.',
  );
  // The visible text, read off the tile in order and stripped as speech input strips it, is one run
  // at the start of the name. A name with words spliced between its pieces fails this (#905).
  const words = (text) => String(text).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).join(' ');
  const shown = pieces(home.results.children[0].children[0])
    .filter((part) => part.props['aria-hidden'] !== 'true')
    .map((part) => part.props.text).join(' ');
  assert.ok(words(home.results.children[0].children[0].props['aria-label']).startsWith(words(shown)), shown);
  // Separate words in the tile's own text, as well as in its name, for anything reading the text.
  assert.deepEqual(home.results.children[0].children[0].children.filter((child) => typeof child === 'string'), [' ', ' ']);
  home.results.children[1].children[0].props.onclick();
  assert.deepEqual(opened, ['second']);
  assert.equal(covers.length, 12);

  state = createEmptyState();
  presenter.render(home.section, home.results);
  assert.equal(home.section.hidden, true);
});

test('shared saved lists never depend on Library and main composes both consumers', () => {
  const shared = readFileSync(join(ROOT, 'src/js/views/shared/saved-lists.js'), 'utf8');
  const main = readFileSync(join(ROOT, 'src/js/main.js'), 'utf8');
  assert.doesNotMatch(shared, /views\/library|lib\/library/);
  assert.match(main, /const savedLists = createSavedListsPresenter\(\{/);
  assert.match(main, /openList: openSavedList/);
  assert.match(main, /function selectSavedList[\s\S]*activeListId\(\) === id[\s\S]*setActive\(state, id\)[\s\S]*return store\.lastUpdateOk/);
  assert.match(main, /function openSavedList[\s\S]*!selectSavedList\(id\)[\s\S]*showView\('read', \{ push: true \}\)/);
  assert.match(main, /renderSavedLists: \(section, results\) => savedLists\.render\(section, results, \{[^}]*ids: listHistory\.activeIds\(store\.state\)[^}]*\}\)/);
  // The owner's 6.0.0 Home: cards in the responsive grid with a heading summary, no stories and no
  // link to Library beside the heading. Library keeps its rows.
  const homeCall = main.match(/renderSavedLists: \(section, results\) => savedLists\.render\(section, results, \{([^}]*)\}\)/)[1];
  assert.match(homeCall, /compact: true/);
  assert.doesNotMatch(homeCall, /shelf:/);
  const html = readFileSync(join(ROOT, 'src/index.html'), 'utf8');
  assert.match(html, /<div class="sec-h"><h2 id="yours-h">Your Reading Lists<\/h2><\/div>/);
  assert.match(main, /const homeView = createHomeView\(\{/);
  assert.match(main, /function renderLibraryHub\([\s\S]*savedLists\.render\(/);
  assert.doesNotMatch(main, /savedLists\?\.(?:render)|if \(savedLists\)/);
});

test('saved-list tiles keep native destinations while same-tab opening retains its existing selection callback', () => {
  const state = stateFixture();
  const opened = [];
  const presenter = createSavedListsPresenter({
    el: element, getState: () => state, openList: (id) => opened.push(id), paintCover: () => {},
  });
  const target = sectionFixture();
  presenter.render(target.section, target.results);
  const link = target.results.children[0].children[0];
  assert.equal(link.tag, 'a');
  assert.equal(link.props.href, '#/read/first');
  let prevented = false;
  link.props.onclick({ button: 0, ctrlKey: true, preventDefault() { prevented = true; } });
  assert.equal(prevented, false);
  assert.deepEqual(opened, []);
  link.props.onclick({ button: 0, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.deepEqual(opened, ['first']);
});

test('a completed card can drop its badge and an empty section note is hidden', () => {
  const state = stateFixture();
  const presenter = createSavedListsPresenter({
    el: element, getState: () => state, openList: () => {}, paintCover: () => {},
  });
  const target = sectionFixture();
  presenter.render(target.section, target.results, {
    ids: ['first'], status: () => false, detail: () => 'Completed today', summary: () => '',
  });
  const link = target.results.children[0].children[0];
  assert.deepEqual(pieces(link).map((part) => part.props.class),
    ['mosaic', 'yours-name', 'pbar', 'yours-count', 'yours-detail']);
  assert.equal(link.props['aria-label'], 'First list. 1 / 2. Completed today. 1 of 2 comics read. Open this list.');
  assert.equal(target.head.note.hidden, true);
  presenter.render(target.section, target.results, { ids: ['first'], summary: () => '1 list enjoyed' });
  assert.equal(target.head.note.hidden, false);
});
