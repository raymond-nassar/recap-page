import { releaseDateLabel } from '../src/js/lib/model.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { echoesTitle, issuePresentation, resolveIssueFocus } from '../src/js/lib/issueFocus.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(ROOT, path), 'utf8');

const issue = (issueId, title = `Issue ${issueId}`) => ({
  issueId,
  title,
  seriesName: 'Test Series',
  hydrated: true,
});

function state(overrides = {}) {
  return {
    issues: {},
    lists: {},
    read: {},
    notes: {},
    overrides: {},
    ...overrides,
  };
}

test('a byline is an echo only when it is exactly the series the heading already leads with', () => {
  assert.equal(echoesTitle('House of M (2005)', 'House of M (2005) #2'), true);
  assert.equal(echoesTitle('House of M (2005) · Brian Michael Bendis', 'House of M (2005) #2'), false, 'credits are not an echo');
  assert.equal(echoesTitle('Excalibur (2005)', 'House of M (2005) #2'), false, 'another series is not an echo');
  assert.equal(echoesTitle('House of M', 'House of M (2005) #2'), false, 'a series without its year is not the heading\'s line');
  assert.equal(echoesTitle('', 'House of M (2005) #2'), false);
  assert.equal(echoesTitle('House of M (2005)', undefined), false);
});

test('saved issues resolve without a request or state write', async () => {
  let requests = 0;
  let writes = 0;
  const saved = issue(42, 'Saved issue');
  const result = await resolveIssueFocus({
    issueId: 42,
    state: state({ issues: { 42: saved } }),
    api: { issue: async () => { requests += 1; } },
    store: { update: () => { writes += 1; } },
  });
  assert.equal(result.source, 'saved');
  assert.equal(result.issue.title, 'Saved issue');
  assert.equal(result.contextStatus, 'none');
  assert.equal(requests, 0);
  assert.equal(writes, 0);
});

test('saved-list context is valid only when the list contains the issue', async () => {
  const base = state({
    issues: { 42: issue(42) },
    lists: { a: { id: 'a', name: 'A list', itemIds: [7, 42] } },
    read: { 42: 123 },
    notes: { 42: 'Remember this' },
    overrides: { 42: 'available' },
  });
  const valid = await resolveIssueFocus({
    issueId: 42,
    context: { kind: 'list', id: 'a' },
    state: base,
  });
  assert.deepEqual(valid.context, {
    kind: 'list',
    id: 'a',
    name: 'A list',
    position: 2,
    total: 2,
    collectedIn: null,
    read: true,
    readAt: 123,
    note: 'Remember this',
    override: 'available',
  });
  assert.equal(valid.contextStatus, 'valid');

  const stale = await resolveIssueFocus({
    issueId: 42,
    context: { kind: 'list', id: 'missing' },
    state: base,
  });
  assert.equal(stale.issue.title, 'Issue 42');
  assert.equal(stale.context, null);
  assert.equal(stale.contextStatus, 'stale');
});

test('bundled-order context resolves positive and negative items by issueId', async () => {
  const catalog = { lists: [{ id: 'order-a', name: 'Order A', file: 'order_a.json' }] };
  const order = {
    items: [
      { ...issue(42), collectedIn: 'Volume one' },
      issue(-99, 'Bundled placeholder'),
    ],
  };
  const loaded = [];
  const loadOrder = async (file) => {
    loaded.push(file);
    return order;
  };
  for (const [issueId, title, position] of [[42, 'Issue 42', 1], [-99, 'Bundled placeholder', 2]]) {
    const result = await resolveIssueFocus({
      issueId,
      context: { kind: 'order', id: 'order-a' },
      state: state(),
      catalog,
      loadOrder,
      api: { issue: async () => assert.fail('bundled issues do not use the API') },
    });
    assert.equal(result.source, 'bundled');
    assert.equal(result.issue.title, title);
    assert.equal(result.context.position, position);
    assert.equal(result.context.total, 2);
    assert.equal(result.contextStatus, 'valid');
  }
  assert.deepEqual(loaded, ['order_a.json', 'order_a.json']);
});

test('stale bundled context falls through to one positive issue request', async () => {
  let requests = 0;
  const result = await resolveIssueFocus({
    issueId: 42,
    context: { kind: 'order', id: 'missing' },
    state: state(),
    catalog: { lists: [] },
    loadOrder: async () => assert.fail('a missing catalog entry has no file to load'),
    api: {
      issue: async (id) => {
        requests += 1;
        assert.equal(id, 42);
        return issue(42, 'From API');
      },
    },
  });
  assert.equal(result.source, 'api');
  assert.equal(result.contextStatus, 'stale');
  assert.equal(result.issue.title, 'From API');
  assert.equal(requests, 1);
});

test('an unresolved negative id never makes an API request', async () => {
  let requests = 0;
  const result = await resolveIssueFocus({
    issueId: -42,
    state: state(),
    api: { issue: async () => { requests += 1; } },
  });
  assert.equal(result.source, 'unavailable');
  assert.equal(result.issue, null);
  assert.equal(requests, 0);
});

test('order failures are reported while a saved issue still renders without an API request', async () => {
  let requests = 0;
  const failure = new Error('offline');
  const result = await resolveIssueFocus({
    issueId: 42,
    context: { kind: 'order', id: 'order-a' },
    state: state({ issues: { 42: issue(42) } }),
    catalog: { lists: [{ id: 'order-a', name: 'Order A', file: 'order_a.json' }] },
    loadOrder: async () => { throw failure; },
    api: { issue: async () => { requests += 1; } },
  });
  assert.equal(result.source, 'saved');
  assert.equal(result.contextStatus, 'stale');
  assert.equal(result.contextError, failure);
  assert.equal(requests, 0);
});

test('aborted order and API work is propagated', async () => {
  const controller = new AbortController();
  const error = new DOMException('Aborted', 'AbortError');
  await assert.rejects(resolveIssueFocus({
    issueId: 42,
    context: { kind: 'order', id: 'order-a' },
    state: state(),
    catalog: { lists: [{ id: 'order-a', name: 'Order A', file: 'order_a.json' }] },
    loadOrder: async () => { throw error; },
    signal: controller.signal,
  }), { name: 'AbortError' });
});

test('presentation derives shared facts without up-next or progress actions', () => {
  const futureMuDate = `${new Date().getFullYear() + 1}-09-01`;
  const shown = issuePresentation({
    ...issue(42, 'Shared facts'),
    number: '7',
    onSale: '2026-08-26T00:00:00Z',
    pageCount: 24,
    mu: futureMuDate,
    url: 'https://www.marvel.com/comics/issue/42/test',
    creators: [
      { name: 'Writer One', role: 'writer' },
      { name: 'Cover One', role: 'cover artist' },
      { name: 'Artist One', role: 'penciler' },
    ],
  }, {
    description: 'Held for this tab.',
  });
  assert.equal(shown.title, 'Shared facts');
  assert.equal(shown.byline, 'Test Series', '#1061: credited creators move out of the byline');
  assert.equal(shown.description, 'Held for this tab.');
  assert.deepEqual(shown.facts.map(({ key, value }) => [key, value]), [
    ['Writer', 'Writer One'],
    ['Penciler', 'Artist One'],
    ['Pages', '24'],
    ['Released', releaseDateLabel('2026-08-26')],
  ], '#1061: no cover credit and no Position, by the owner\'s 2026-11-02 decisions');
  assert.equal(shown.launchable, true);
  assert.equal(shown.detailUrl, 'https://www.marvel.com/comics/issue/42/test');
  assert.equal('done' in shown, false);
  assert.equal('upNext' in shown, false);
  assert.ok(shown.facts.every(({ key, value, hint }) => !/Unlimited/.test(`${key} ${value} ${hint ?? ''}`)),
    'the retired Marvel Unlimited record is gone even when a saved date exists');
  assert.equal(issuePresentation(issue(45), { position: 2, total: 5 }).facts.some(({ key }) => key === 'Position'), false,
    'an older caller passing a position still gets no Position fact');
});

test('#1061 only story creators are credited, by role, in a fixed order, with unroled names kept in the byline', () => {
  const shown = issuePresentation({
    ...issue(43, 'Credits'),
    creators: [
      { name: 'Ed Itor', role: 'editor' },
      { name: 'Pen One', role: 'Penciller' },
      { name: 'Pen Two', role: 'penciler' },
      { name: 'Pen One', role: 'penciler' },
      { name: 'Odd Job', role: 'consulting  wizard' },
      { name: 'Let Ter', role: 'letterer' },
      { name: 'Col Or', role: 'colorist' },
      { name: 'Ink Er', role: 'inker' },
      { name: 'Art Ist', role: 'artist' },
      { name: 'Wri Ter', role: 'writer' },
      { name: 'Cov Pen', role: 'penciler (cover)' },
      { name: 'Cov Art', role: 'cover artist' },
      { name: '   ', role: 'writer' },
      { name: 'No Role A' },
      { name: 'No Role B', role: '' },
      { name: 'No Role C', role: null },
      { name: 'No Role D' },
    ],
  });
  assert.deepEqual(shown.facts.filter((fact) => !fact.detailsOnly && !['Pages', 'Released'].includes(fact.key))
    .map(({ key, value }) => [key, value]), [
    ['Writer', 'Wri Ter'],
    ['Artist', 'Art Ist'],
    ['Penciler', 'Pen One, Pen Two'],
    ['Inker', 'Ink Er'],
    ['Colorist', 'Col Or'],
    ['Letterer', 'Let Ter'],
  ], 'the owner chose story credits only on 2026-11-02: no editor, cover or other recorded role');
  assert.equal(shown.byline, 'Test Series · No Role A & No Role B & No Role C', 'unroled names stay as before, at most three');
  assert.equal(issuePresentation({ ...issue(44, 'Nobody'), creators: [] }).byline, 'Test Series');
});

test('the dedicated view has one heading and distinct Read, Comic page, and Story Summary actions', () => {
  const html = read('src/index.html');
  const view = html.slice(html.indexOf('<section id="view-issue"'), html.indexOf('<!-- ---------------------------------------- library hub'));
  assert.match(view, /aria-labelledby="issue-focus-h"/);
  assert.match(view, /<h1 id="issue-focus-h">Comic details<\/h1>/);
  assert.match(view, /id="btn-issue-read"/);
  assert.match(view, /id="btn-issue-info"[^>]*target="_blank"/);
  assert.match(view, /id="btn-issue-summary"[^>]*target="_blank"/);
  assert.doesNotMatch(view, /id="btn-issue-synopsis"/);
  assert.equal((view.match(/<h1/g) ?? []).length, 1);
  assert.match(view, /<div class="hero issue-focus" id="issue-focus-card" hidden>/);
});

test('UX-20 the issue card leads its text column with one action row: Read, Mark as read, Add note, Rate', () => {
  const html = read('src/index.html');
  const view = html.slice(html.indexOf('<section id="view-issue"'), html.indexOf('<!-- ---------------------------------------- library hub'));
  const row = view.match(/<div class="issue-reading-controls">\s*<div class="cta issue-actions">([\s\S]*?)<\/div>\s*<\/div>\s*<div class="art">/)?.[1];
  assert.ok(row, 'one action row opens the reading controls, ahead of the cover');
  const commands = ['btn-issue-read', 'btn-issue-mark-read', 'btn-issue-note', 'issue-rating-trigger'];
  assert.deepEqual([...row.matchAll(/id="([^"]+)"/g)].map((match) => match[1]).filter((id) => commands.includes(id)), commands);
  assert.match(row, /<div class="cta" id="issue-saved-actions" hidden>/, 'the saved actions keep the wrapper the view hides');
  assert.match(row, /<div id="issue-rating-root" class="issue-rating" hidden>/, 'so does the rating');
  const body = view.slice(view.indexOf('<div class="hero-body">'));
  for (const id of ['issue-saved-actions', 'btn-issue-mark-read', 'btn-issue-note', 'issue-rating-root', 'issue-rating-trigger']) {
    assert.doesNotMatch(body, new RegExp(`id="${id}"`), `${id} moved out of the text body into the row`);
  }
  assert.ok(view.indexOf('class="cta issue-actions"') < view.indexOf('id="issue-focus-img"'), 'the row stays ahead of the cover');
  assert.ok(view.indexOf('id="issue-focus-facts"') < view.indexOf('id="btn-issue-info"'), 'the details and links follow');

  const css = read('src/styles.css');
  assert.match(css, /\.issue-reading-controls \{ grid-column: 2; grid-row: 1; \}/, 'the row tops the text column');
  assert.match(css, /\.issue-focus \.hero-in > \.art \{ grid-column: 1; grid-row: 1 \/ span 2; \}/);
  assert.match(css, /\.issue-focus \.hero-body \{ grid-column: 2; grid-row: 2; align-self: start; \}/);
  assert.match(css, /#issue-saved-actions, #issue-rating-root \{ display: contents; \}/);
  assert.match(css, /#issue-saved-actions\[hidden\], #issue-rating-root\[hidden\] \{ display: none; \}/,
    'a hidden wrapper stays hidden, which the flex display of .cta used to override');
  const narrow = css.slice(css.indexOf('.issue-focus .hero-in { grid-template-rows: none;'), css.indexOf('.byline {'));
  assert.match(narrow, /\.issue-focus \.hero-in > \.art, \.issue-focus \.hero-body, \.issue-reading-controls \{ grid-column: auto; grid-row: auto; \}/,
    'one column on narrow screens keeps the reading order: the row, the cover, then the text');
  assert.match(narrow, /#btn-issue-read \{ min-height: var\(--target-touch\); width: 100%; justify-content: center; \}/);
  assert.doesNotMatch(css, /\.issue-reading-controls \.btn \{/, 'only Read spans the narrow row');
});

test('an issue route branches before list adoption and never calls setActive', () => {
  const main = read('src/js/main.js');
  const branch = main.slice(main.indexOf('function applyRoute'), main.indexOf('if (route.listId'));
  assert.match(branch, /route\.view === 'issue'/);
  assert.match(branch, /showView\('issue'/);
  assert.doesNotMatch(branch, /setActive|store\.update/);
});

test('every issue-bearing surface uses the shared focus route while retaining reading and selection actions', () => {
  const reading = read('src/js/views/reading.js');
  const add = read('src/js/views/add.js');
  const previewView = read('src/js/views/preview.js');
  const shelf = reading.slice(reading.indexOf('function renderShelf'), reading.indexOf('function renderRows'));
  assert.match(shelf, /surface: 'coming'/);
  assert.match(shelf, /class: 'tile-read'/);
  assert.match(shelf, /launch\(item, e\)/);

  const preview = previewView.slice(previewView.indexOf('async function loadIssues'), previewView.indexOf('async function open'));
  assert.match(preview, /kind: 'order', id: list\.id/);
  assert.match(preview, /surface: 'preview'/);

  const rows = reading.slice(reading.indexOf('function renderRows'));
  assert.match(rows, /surface: 'full-order'/);
  assert.match(rows, /kind: 'list', id/);
  assert.match(rows, /control: 'cover'/);
  assert.match(rows, /control: 'title'/);
  assert.match(rows, /launch\(item, e\)/);

  const searchStart = add.indexOf('function renderResults');
  const searchEnd = add.indexOf('  for (const config of searches)', searchStart);
  assert.notEqual(searchStart, -1);
  assert.ok(searchEnd > searchStart);
  const search = add.slice(searchStart, searchEnd);
  assert.match(search, /surface: 'search'/);
  assert.match(search, /checkbox\.addEventListener\('change'/);
  assert.match(search, /if \(checkbox\.checked\) selectComics\(\[item\]\)/);
  assert.match(add, /selected\.set\(item\.issueId, mergeIssueMetadata\(selected\.get\(item\.issueId\), item\)\)/);
  assert.doesNotMatch(search, /saveSelection\(/);
  assert.match(add, /const submitted = \[\.\.\.selected\.values\(\)\]/);
  assert.match(add, /result = await saveSelection\(submitted, destination\)/);

  const library = read('src/js/views/library.js');
  assert.match(library, /view\.value === 'library-read'/);
  assert.match(library, /surface: view\.value === 'library-read' \? 'everything-read'\s*: view\.value === 'library-missing' \? 'missing-details' : 'added-by-hand'/);
  assert.doesNotMatch(library, /kind: 'list'/);
});

test('manual Library Issue links remain unscoped so duplicate list names cannot invent Issue context', () => {
  const library = read('src/js/views/library.js');
  assert.match(library, /issueFocusAnchor\(issue, \{/);
  assert.match(library, /'added-by-hand'/);
  assert.doesNotMatch(library, /context:|kind: 'list'/);
  assert.match(library, /getState\(\)\.lists\[id\]\?\.itemIds\.includes\(issue\.issueId\)/);
});

test('same-tab focus navigation stores an ephemeral opener and pushes exactly one destination', () => {
  const main = read('src/js/main.js');
  const navigate = main.slice(main.indexOf('function openIssueFocus'), main.indexOf('function issueFocusAnchor'));
  assert.match(navigate, /history\.replaceState\(\{ \.\.\.current, issueFocusOpener: opener \}/);
  assert.match(navigate, /navigationPosition\.push\(href\)/);
  assert.doesNotMatch(navigate, /localStorage|store\.update/);
  const restore = main.slice(main.indexOf('async function restoreIssueFocusOpener'), main.indexOf('function loadBundledOrder'));
  assert.match(restore, /target\.focus\(\)/);
  assert.match(restore, /focusViewHeading\(view\)/);
  const sync = main.slice(main.indexOf('function syncHash'), main.indexOf('function applyRoute'));
  assert.match(sync, /const stale = \['issueFocusOpener', 'universeOpener', 'seriesOpener', 'issueGuideOpener'\]/);
  assert.match(sync, /key !== keptOpener && Object\.hasOwn\(current, key\)/);
  assert.match(sync, /stale\.forEach\(\(key\) => delete current\[key\]\)/);
  assert.match(sync, /history\.replaceState\(Object\.keys\(current\)\.length \? current : null/);
});

test('leaving issue focus cancels pending detail work', () => {
  const main = read('src/js/main.js');
  const show = main.slice(main.indexOf('function showView'), main.indexOf('function railParentView'));
  assert.match(show, /next !== 'issue' && view === 'issue'/);
  assert.match(show, /issueView\.cancel\(\)/);
});

test('issue focus repaints dynamic breadcrumbs only after context validation', () => {
  const main = read('src/js/main.js');
  const construction = main.slice(main.indexOf('const issueView = createIssueView'), main.indexOf('const progressView'));
  assert.match(construction, /result\.contextStatus === 'valid' && result\.context\?\.kind === 'order'/);
  assert.match(construction, /catalogListBrowseRoute\(catalog\?\.lists, result\.context\.id\)/);
  assert.match(construction, /renderBreadcrumbs,/);
  const issueView = read('src/js/views/issue.js');
  assert.ok((issueView.match(/renderBreadcrumbs\(\)/g) ?? []).length >= 2);
});
