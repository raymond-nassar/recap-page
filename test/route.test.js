import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  VIEWS, breadcrumbHierarchy, formatRoute, parseRoute, routeTitle, isPlainNavigation,
} from '../src/js/lib/route.js';
import {
  CATALOG_SHELVES, HOME_CATEGORIES, PUBLISHING_CATEGORIES,
} from '../src/js/lib/catalog.js';
import { LIBRARY_VIEWS } from '../src/js/lib/library.js';
import { READING_FILTERS, DEFAULT_FILTER } from '../src/js/lib/readingFilters.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const reading = read('src/js/views/reading.js');

// assert.match prints the whole subject on failure, and main.js is 120 KB, which buries the run.
// These say what was looked for instead.
const has = (text, re, what) => assert.ok(re.test(text), `expected to find ${what}`);
const lacks = (text, re, what) => assert.ok(!re.test(text), `expected not to find ${what}`);

test('main.js preserves synchronous route updates and animates only an arriving focused view', () => {
  const main = read('src/js/main.js');
  lacks(main, /startViewTransition|runViewTransition|showViewNow/, 'the deferred View Transitions wrapper');
  has(main, /^function showView\(next,/m, 'a synchronous route update');
  has(main, /const shouldAnimateArrival = focus && next !== view;/, 'the changed destination and focus gate');
  has(main, /panel\.classList\.toggle\('view-entering', name === next && shouldAnimateArrival\)/,
    'the incoming-view class applied within the synchronous update');
});

test('incoming-view CSS uses the fast opacity animation and reduced motion disables it', () => {
  const css = read('src/styles.css');
  has(css, /\.view\.view-entering\s*\{\s*animation:\s*view-enter var\(--motion-fast\) ease both;/,
    'the fast incoming-view animation');
  has(css, /@keyframes view-enter\s*\{\s*from\s*\{\s*opacity:\s*0;\s*\}\s*to\s*\{\s*opacity:\s*1;\s*\}/,
    'the opacity-only keyframes');
  has(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\*, \*::before, \*::after \{ transition: none !important; animation: none !important;/,
    'the existing reduced-motion animation override');
});

test('route titles identify the current view list and resolved issue without invented metadata', () => {
  assert.equal(routeTitle({ view: 'home' }), 'Home | Recap Page');
  assert.equal(routeTitle({ view: 'library-manual' }), 'Added by hand | Recap Page');
  assert.equal(routeTitle({ view: 'read', list: { name: 'My reading list' } }), 'My reading list | Recap Page');
  assert.equal(routeTitle({ view: 'issue', issueTitle: 'Hand entered comic' }), 'Hand entered comic | Recap Page');
  assert.equal(routeTitle({ view: 'issue' }), 'Comic details | Recap Page');
  assert.equal(routeTitle({ view: 'issue', issueTitle: 'Comic unavailable' }), 'Comic unavailable | Recap Page');
  assert.equal(routeTitle({ view: 'read' }), 'Reading List | Recap Page');
  assert.equal(routeTitle({ view: 'about' }), 'About this app | Recap Page');
});

test('destination interception leaves modifiers middle click and prevented defaults native', () => {
  assert.equal(isPlainNavigation({ button: 0 }), true);
  for (const key of ['ctrlKey', 'metaKey', 'shiftKey', 'altKey', 'defaultPrevented']) {
    assert.equal(isPlainNavigation({ button: 0, [key]: true }), false, key);
  }
  assert.equal(isPlainNavigation({ button: 1 }), false);
  assert.equal(formatRoute({ view: 'read', listId: 'manual/a' }), '#/read/manual%2Fa');
});

test('Universe addresses keep discovery state separate from saved list and reading filters', () => {
  const index = {
    view: 'universes', universeQuery: 'Earth 1610', universeSort: 'alphabetical',
  };
  const hash = formatRoute({ ...index, listId: 'saved-list', filter: 'unread' });
  assert.equal(hash, '#/universes?q=Earth+1610&sort=alphabetical');
  assert.deepEqual(parseRoute(hash), index);
  assert.equal(formatRoute({ view: 'universes' }), '#/universes');
  assert.deepEqual(parseRoute('#/universes?sort=bad&sort=alphabetical&q=a&q=b'), {
    view: 'universes', universeQuery: '', universeSort: 'publication-history',
  });
  assert.equal(parseRoute('#/universes/list-id'), null);

  const detail = { view: 'universe', universeId: 'ultimate-marvel' };
  assert.equal(formatRoute({ ...detail, listId: 'saved-list', filter: 'unread' }), '#/universe/ultimate-marvel');
  assert.deepEqual(parseRoute('#/universe/ultimate-marvel?filter=unread&list=other'), detail);
  assert.deepEqual(parseRoute('#/universe/unknown-reality'), { view: 'universe', universeId: 'unknown-reality' });
  for (const bad of ['#/universe', '#/universe/', '#/universe/Not-valid', '#/universe/a/b', '#/universe/%ZZ']) {
    assert.equal(parseRoute(bad), null, bad);
  }
  assert.equal(formatRoute({ view: 'universe', universeId: '../other' }), '');
});

test('P04 exact series routes round trip without adopting a saved list or reading filter', () => {
  const route = { view: 'add-series', seriesId: 2258 };
  assert.equal(formatRoute({ ...route, listId: 'other', filter: 'unread' }), '#/series/2258');
  assert.deepEqual(parseRoute('#/series/2258'), route);
  for (const hash of [
    '#/series', '#/series/0', '#/series/-1', '#/series/01', '#/series/1e3',
    '#/series/9007199254740992', '#/series/2258/extra', '#/series/2258?filter=unread',
  ]) assert.equal(parseRoute(hash), null, hash);
  for (const seriesId of [0, -1, '01', '1e3', Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(formatRoute({ view: 'add-series', seriesId }), '', String(seriesId));
  }
});

test('Universe detail identifies the destination in its title and breadcrumb', () => {
  const universe = { name: 'Ultimate Marvel' };
  assert.equal(routeTitle({ view: 'universe', universe }), 'Ultimate Marvel | Recap Page');
  assert.deepEqual(breadcrumbHierarchy({ view: 'universe', universe }), [
    { label: 'Home', href: '#/browse' },
    { label: 'Universes', href: '#/universes' },
    { label: 'Ultimate Marvel', current: true },
  ]);
  assert.equal(routeTitle({ view: 'universe' }), 'Universe not found | Recap Page');
});

test('new-to-comics keeps route context and returns its Home breadcrumb to Explore', () => {
  assert.ok(VIEWS.includes('new-to-comics'), 'new-to-comics is a registered view');
  const hash = formatRoute({ view: 'new-to-comics', listId: 'list/a', filter: 'unread' });
  assert.deepEqual(parseRoute(hash), {
    view: 'new-to-comics', listId: 'list/a', filter: 'unread', full: false,
  });
  assert.deepEqual(breadcrumbHierarchy({ view: 'new-to-comics' }), [
    { label: 'Home', href: '#/browse' },
    { label: 'New to comics?', current: true },
  ]);
  assert.equal(routeTitle({ view: 'new-to-comics' }), 'New to comics? | Recap Page');
});

test('guide book previews have bookmarkable catalog addresses without saved-list or filter state', () => {
  for (const id of ['history-of-the-marvel-universe-2019', 'marvels-1994']) {
    const hash = formatRoute({
      view: 'new-to-comics', previewId: id, listId: 'unrelated', filter: 'unread',
    });
    assert.equal(hash, `#/preview/${id}`);
    assert.deepEqual(parseRoute(hash), { view: 'new-to-comics', previewId: id });
  }
  for (const hash of [
    '#/preview', '#/preview/', '#/preview/../read', '#/preview/Marvels',
    '#/preview/marvels-1994?filter=unread', '#/preview/marvels-1994/extra',
  ]) assert.equal(parseRoute(hash), null, hash);
  for (const previewId of ['', '../read', 'Marvels', 'marvels?x']) {
    assert.equal(formatRoute({ view: 'new-to-comics', previewId }), '', previewId);
  }
});

test('a sectional return address names exactly one positive local position', () => {
  const id = 'bridge-part-1';
  const address = `#/preview/${id}`;
  const route = { view: 'new-to-comics', previewId: id, previewPosition: 22 };
  assert.equal(formatRoute(route), `${address}?position=22`);
  assert.deepEqual(parseRoute(formatRoute(route)), route);
  for (const query of ['position=0', 'position=01', 'position=-1', 'position=1.5', 'position=9007199254740992',
    'position=1&position=2', 'position=1&filter=pending', 'position=']) {
    assert.equal(parseRoute(`${address}?${query}`), null, query);
  }
});

test('new-to-comics has a named static panel and a native Genres destination', () => {
  const html = read('src/index.html');
  const start = html.indexOf('<section id="view-new-to-comics"');
  assert.notEqual(start, -1, 'new-to-comics panel exists');
  const end = html.indexOf('<!-- ---------------------------------------- reading view -->', start);
  assert.notEqual(end, -1, 'the guide is a distinct static panel');
  const guide = html.slice(start, end);
  has(guide, /aria-labelledby="new-to-comics-h"/, 'guide heading association');
  has(guide, /<h1 id="new-to-comics-h">New to comics\?<\/h1>/, 'guide heading');
  has(guide, /<a\b[^>]*href="#\/genres"[^>]*>[^<]+<\/a>/, 'native Genres starter destination');
});

test('About explains how to get around and links to the other app pages', () => {
  const html = read('src/index.html');
  const start = html.indexOf('<section id="view-new-to-comics"');
  const guide = html.slice(start, html.indexOf('<!-- ---------------------------------------- reading view -->', start));
  const aboutStart = html.indexOf('<section id="view-about"');
  const about = html.slice(aboutStart, html.indexOf('<section id="view-completed"', aboutStart));
  assert.match(about, /<h2 id="guide-app-h">Getting around Recap Page<\/h2>/, 'About has the Getting around card');
  assert.doesNotMatch(guide, /Getting around Recap Page/, 'the guide no longer repeats the card');
  const sectionStart = about.indexOf('aria-labelledby="guide-app-h"');
  const orientation = about.slice(sectionStart, about.indexOf('</section>', sectionStart));
  assert.match(orientation, /<ul>[\s\S]*<li>/, 'app orientation is a short list');
  const pages = [
    ['home', 'Home'], ['catalog', 'Modern Timeline'], ['genres', 'Genres'],
    ['spotlights', 'Character spotlights'], ['marvel-on-screen', 'MCU Prep'],
    ['marvel-ages', 'Marvel Ages'], ['young-readers', 'Young readers'],
    ['universes', 'Universes'], ['creators', 'Creators'],
    ['library', 'Library'], ['add', 'Search'], ['data', 'Backup &amp; settings'],
  ];
  const bullets = [...orientation.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(([, text]) => text);
  assert.equal(bullets.length, pages.length + 1, 'each page has its own bullet plus the reading explanation');
  for (const [index, [view, label]] of pages.entries()) {
    assert.ok(orientation.includes(`href="#/${view}" data-view="${view}">${label}</a>`),
      `${label} must link to its page`);
    assert.equal([...bullets[index].matchAll(/<a\b/g)].length, 1, `${label} has its own bullet`);
    assert.ok(bullets[index].includes(`href="#/${view}"`), `${label} stays in app order`);
  }
  assert.equal(bullets.at(-1),
    'Save a list. Open in Marvel app opens Marvel outside this app; Mark read saves your place. The app does not contain comics.');
});

test('new-to-comics links its sources safely and credits the basics in About', () => {
  const html = read('src/index.html');
  const start = html.indexOf('<section id="view-new-to-comics"');
  assert.notEqual(start, -1, 'guide exists before its external links are inspected');
  const guide = html.slice(start, html.indexOf('<!-- ---------------------------------------- reading view -->', start));
  const links = [...guide.matchAll(/<a\b([^>]*)>([^<]+)<\/a>/g)].map(([, attrs, label]) => ({ attrs, label }));
  const expected = [
    'https://www.marvelcomicsapp.com/',
    'https://www.hoopladigital.com/search?kindId=10&amp;publisherName=Marvel',
    'https://resources.overdrive.com/library/libby-features/comics-graphic-novels/',
    'https://www.reddit.com/r/Marvel/wiki/faq/#wiki_introduction_to_comics',
    'https://www.reddit.com/r/Marvel/wiki/faq#wiki_starter_recommendations',
    'https://www.reddit.com/r/Marvel/wiki/faq/#wiki_events.2Fcrossovers',
    'https://www.youtube.com/watch?v=FYnkpCfKuDw',
    'https://www.youtube.com/watch?v=XnBG7-4-k00',
  ];
  for (const href of expected) {
    const link = links.find(({ attrs }) => attrs.includes(`href="${href}"`));
    assert.ok(link, `guide links to ${href}`);
    assert.match(link.attrs, /target="_blank"/, `${link.label} opens separately`);
    assert.match(link.attrs, /rel="noopener noreferrer"/, `${link.label} disowns its opener`);
  }
  assert.ok(guide.includes(
    '<li><a href="https://www.youtube.com/watch?v=XnBG7-4-k00" target="_blank" rel="noopener noreferrer">Where To Start With Marvel Comics Right Now! (2025!)</a>, a video by Comic Book Herald</li>',
  ), 'the requested video keeps its approved title and byline');
  assert.doesNotMatch(guide, /Basics adapted from the r\/Marvel wiki/,
    'the guide no longer carries its attribution');
  const aboutStart = html.indexOf('<section id="view-about"');
  const about = html.slice(aboutStart, html.indexOf('<section id="view-completed"', aboutStart));
  assert.ok(about.includes('<p class="rail-hint">Basics adapted from the r/Marvel wiki.</p>'),
    'About carries the original attribution');
  assert.match(guide, /optional/i, 'the suggested books are optional');
});

test('completed lists have a real bookmarkable panel at the unchanged reading-data origin', () => {
  assert.ok(VIEWS.includes('completed'));
  const hash = formatRoute({ view: 'completed', listId: 'my/list' });
  assert.equal(parseRoute(hash).view, 'completed');
  assert.equal(parseRoute(hash).listId, 'my/list');
  assert.equal(new URL(hash, 'http://127.0.0.1:8787/').origin, 'http://127.0.0.1:8787');
  has(read('src/index.html'), /id="view-completed"[^>]*aria-labelledby="completed-h"/, 'real completed panel');
});

test('completed breadcrumbs and rail selection are owned by Library', () => {
  assert.deepEqual(breadcrumbHierarchy({ view: 'completed' }), [
    { label: 'Home', href: '#/home' },
    { label: 'Library', href: '#/library' },
    { label: 'Completed lists', current: true },
  ]);
  has(read('src/js/main.js'), /next === 'completed'[\s\S]*return 'library'/, 'Library-owned completed rail selection');
});

test('every view the rail can reach survives a round trip', () => {
  for (const view of VIEWS.filter((name) => name !== 'issue' && name !== 'universe')) {
    const parsed = parseRoute(formatRoute({ view }));
    if (view === 'creators') {
      assert.deepEqual(parsed, { view });
      continue;
    }
    if (view === 'universes') {
      assert.deepEqual(parsed, { view, universeQuery: '', universeSort: 'publication-history' });
      continue;
    }
    assert.deepEqual(parsed, {
      view, listId: null, filter: null, full: false,
      ...(view === 'library-rated' ? {
        rated: {
          min: null, q: '', character: '', sort: 'rating',
        },
      } : {}),
    }, `round trip failed for ${view}`);
  }
});

test('Creators is a dedicated browse route, not a saved list or reading filter', () => {
  assert.equal(formatRoute({ view: 'creators', listId: 'saved', filter: 'pending' }), '#/creators');
  assert.deepEqual(parseRoute('#/creators?filter=pending'), { view: 'creators' });
  assert.equal(parseRoute('#/creators/saved'), null);
  assert.deepEqual(breadcrumbHierarchy({ view: 'creators' }), [
    { label: 'Home', href: '#/browse' },
    { label: 'Creators', current: true },
  ]);
});

test('signed issue ids and one optional context survive a canonical round trip', () => {
  for (const issueId of [1, -1, -1722450000000, Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER]) {
    assert.deepEqual(parseRoute(formatRoute({ view: 'issue', issueId })), {
      view: 'issue',
      issueId,
      context: null,
    });
  }
  assert.equal(
    formatRoute({ view: 'issue', issueId: 123, context: { kind: 'list', id: 'list/a b' } }),
    '#/issue/123?list=list%2Fa+b',
  );
  assert.deepEqual(parseRoute('#/issue/123?list=list%2Fa+b'), {
    view: 'issue',
    issueId: 123,
    context: { kind: 'list', id: 'list/a b' },
  });
  assert.deepEqual(parseRoute('#/issue/-42?order=house-of-m'), {
    view: 'issue',
    issueId: -42,
    context: { kind: 'order', id: 'house-of-m' },
  });
});

test('invalid issue ids are not routes and are never formatted', () => {
  for (const hash of [
    '#/issue', '#/issue/', '#/issue/abc', '#/issue/0', '#/issue/-0', '#/issue/+1',
    '#/issue/01', '#/issue/-01', '#/issue/1.5', '#/issue/1e3',
    `#/issue/${Number.MAX_SAFE_INTEGER + 1}`, '#/issue/1/extra',
  ]) {
    assert.equal(parseRoute(hash), null, `expected null for ${hash}`);
  }
  for (const id of [null, undefined, 0, -0, 1.5, Number.MAX_SAFE_INTEGER + 1, '01', '+1', '1e3']) {
    assert.equal(formatRoute({ view: 'issue', issueId: id }), '', `expected no route for ${id}`);
  }
});

test('an invalid issue context is dropped without refusing the issue', () => {
  for (const hash of [
    '#/issue/123?list=',
    '#/issue/123?order=',
    '#/issue/123?list=a&order=b',
    '#/issue/123?list=a&list=b',
    '#/issue/123?other=a',
    '#/issue/123?list=a&other=b',
  ]) {
    assert.deepEqual(parseRoute(hash), { view: 'issue', issueId: 123, context: null });
  }
  assert.equal(
    formatRoute({ view: 'issue', issueId: 123, context: { kind: 'other', id: 'a' } }),
    '#/issue/123',
  );
});

test('every publishing category has a direct route and generated panel contract', () => {
  const main = read('src/js/main.js');
  for (const { route } of PUBLISHING_CATEGORIES) {
    assert.ok(VIEWS.includes(route), `${route} is not routable`);
    assert.deepEqual(parseRoute(`#/${route}`), {
      view: route, listId: null, filter: null, full: false,
    });
  }
  has(main, /id:\s*`view-\$\{category\.route\}`/, 'registry-derived publishing panel ids');
  has(main, /id:\s*`\$\{category\.route\}-h`/, 'registry-derived publishing heading ids');
  has(main, /id:\s*`\$\{category\.route\}-report`/, 'registry-derived publishing report ids');
  has(main, /id:\s*`\$\{category\.route\}-results`/, 'registry-derived publishing result ids');
  has(main, /root\.insertBefore\(el\('section',[\s\S]*?\), \$\('\.app-footer'\)\)/,
    'publishing panels inserted before the footer');
});

test('Marvel Ages has one generated route without changing publishing hashes', () => {
  const category = HOME_CATEGORIES.find(({ key }) => key === 'marvel-ages');
  assert.equal(category?.route, 'marvel-ages');
  assert.ok(VIEWS.includes(category.route));
  assert.deepEqual(parseRoute('#/marvel-ages'), {
    view: 'marvel-ages',
    listId: null,
    filter: null,
    full: false,
  });
  assert.equal(formatRoute({ view: category.route }), '#/marvel-ages');
  assert.deepEqual(
    PUBLISHING_CATEGORIES.map(({ route }) => route),
    [
      'age-golden',
      'age-silver',
      'age-bronze',
      'age-copper',
      'age-modern',
      'age-early-modern',
      'age-marvel-knights-heroes-return',
      'age-event-era',
      'age-marvel-now',
      'age-all-new-all-different',
      'age-fresh-start',
      'age-current',
    ],
  );
});

test('the compatible catalog route remains Modern Timeline', () => {
  assert.deepEqual(parseRoute('#/catalog'), {
    view: 'catalog', listId: null, filter: null, full: false,
  });
  const markup = read('src/index.html');
  assert.equal(HOME_CATEGORIES.find(({ route }) => route === 'catalog')?.heading, 'Modern Timeline');
  has(markup, /id="catalog-h">Modern Timeline<\/h1>/, 'Modern Timeline page heading');
  // The page header is the title and at most one short line (owner, 2026-12-29): no eyebrow above
  // the title, and the whole timeline's progress is the one line under it.
  has(markup, /<div class="head"><div class="head-left">\s*<h1 id="catalog-h">Modern Timeline<\/h1>\s*<!--[^>]*-->\s*<p class="sub" id="catalog-progress" hidden><\/p>\s*<\/div><\/div>/,
    'the Timeline heading stands alone with one progress line under it');
  has(markup, /<section id="view-catalog" class="view" hidden aria-labelledby="catalog-h">/,
    'the region remains named only by the Timeline heading');
});

// One rule for every page header (owner, 2026-12-29): a title plus at most one short line, and no
// colored eyebrow line above a title that already names the page.
test('no page header puts an eyebrow above its title', () => {
  const markup = read('src/index.html');
  const heads = [...markup.matchAll(/<div class="head">([\s\S]*?)<h1 id="([^"]+)"/g)];
  assert.ok(heads.length >= 10, `${heads.length} page headers found`);
  const eyebrowed = heads.filter(([, before]) => /class="eyebrow"/.test(before)).map(([, , id]) => id);
  assert.deepEqual(eyebrowed, []);
});

test('the library views are routable, not just the seven typed ones', () => {
  for (const { value } of LIBRARY_VIEWS) {
    assert.ok(VIEWS.includes(value), `${value} is showable but not routable`);
    assert.deepEqual(parseRoute(formatRoute({ view: value })), {
      view: value, listId: null, filter: null, full: false,
    });
  }
});

test('every routable view has one stable hierarchy and Home has none', () => {
  const expected = new Map([
    ['library', ['Home', 'Library']],
    ['read', ['Home', 'Library', 'Saved name']],
    ['progress', ['Home', 'Library', 'Progress by series']],
    ['completed', ['Home', 'Library', 'Completed lists']],
    ['library-read', ['Home', 'Library', 'Everything read']],
    ['library-manual', ['Home', 'Library', 'Added by hand']],
    ['library-missing', ['Home', 'Library', 'Missing details']],
    ['library-rated', ['Home', 'Library', 'Your ratings']],
    ['add', ['Home', 'Search']],
    ['data', ['Home', 'Backup & settings']],
    ['about', ['Home', 'About this app']],
    ['new-to-comics', ['Home', 'New to comics?']],
    ['marvel-on-screen', ['Home', 'MCU Prep']],
    ['marvel-ages', ['Home', 'Marvel Ages']],
    ['genres', ['Home', 'Genres']],
    ['library-links', ['Home', 'Library links']],
    ['critics-picks', ['Home', "Critic's Picks"]],
    ['universes', ['Home', 'Universes']],
    ['creators', ['Home', 'Creators']],
    ['universe', ['Home', 'Universes', 'Universe not found']],
    ['issue', ['Home', 'Comic details']],
  ]);
  for (const shelf of CATALOG_SHELVES) {
    expected.set(shelf.key, ['Home', shelf.heading]);
  }
  for (const [view, label] of [
    ['add-search', 'Search comics'],
    ['add-series', 'Find a series'],
    ['add-creator', 'Browse a creator'],
    ['add-import', 'Import a Reading List'],
    ['add-manual', 'Add a comic by hand'],
  ]) {
    expected.set(view, ['Home', 'Search', label]);
  }
  for (const category of PUBLISHING_CATEGORIES) {
    const labels = ['Home', 'Marvel Ages'];
    if (category.parent) {
      labels.push(PUBLISHING_CATEGORIES.find(({ key }) => key === category.parent).heading);
    }
    expected.set(category.route, [...labels, category.heading]);
  }

  assert.deepEqual(breadcrumbHierarchy({ view: 'home' }), []);
  for (const view of VIEWS.filter((candidate) => candidate !== 'home')) {
    const trail = breadcrumbHierarchy({
      view,
      list: view === 'read' ? { id: 'saved', name: 'Saved name' } : null,
    });
    assert.deepEqual(
      trail.map(({ label }) => label),
      expected.get(view),
      `${view} has the wrong hierarchy`,
    );
    assert.equal(trail.at(-1).current, true, `${view} has no plain current item`);
    assert.equal('href' in trail.at(-1), false, `${view} links to itself`);
    assert.ok(trail.slice(0, -1).every(({ href }) => href?.startsWith('#/')), `${view} has a non-link ancestor`);
  }
});

test('dynamic Reading List and issue hierarchies use only validated context', () => {
  assert.deepEqual(
    breadcrumbHierarchy({ view: 'read', list: { id: 'list/a', name: 'A saved list' } }),
    [
      { label: 'Home', href: '#/home' },
      { label: 'Library', href: '#/library' },
      { label: 'A saved list', current: true },
    ],
  );
  assert.deepEqual(
    breadcrumbHierarchy({
      view: 'issue',
      issueTitle: 'A loaded issue',
      context: { kind: 'list', id: 'list/a', name: 'A saved list' },
    }),
    [
      { label: 'Home', href: '#/home' },
      { label: 'Library', href: '#/library' },
      { label: 'A saved list', href: '#/read/list%2Fa' },
      { label: 'A loaded issue', current: true },
    ],
  );
  assert.deepEqual(
    breadcrumbHierarchy({
      view: 'issue',
      issueTitle: 'A bundled issue',
      context: { kind: 'order', id: 'order-a', name: 'Transient Preview title', shelf: 'lines' },
    }).map(({ label }) => label),
    ['Home', 'Genres', 'A bundled issue'],
  );
  // MCU Prep is a Home category rather than a shelf, and an issue opened from one of its lists
  // names it (#1066).
  const companionCrumbs = breadcrumbHierarchy({
    view: 'issue',
    issueTitle: 'A companion issue',
    context: { kind: 'order', id: 'order-b', shelf: 'marvel-on-screen' },
  });
  assert.deepEqual(companionCrumbs.map(({ label }) => label), ['Home', 'MCU Prep', 'A companion issue']);
  assert.equal(companionCrumbs[1].href, formatRoute({ view: 'marvel-on-screen' }));
  assert.equal(companionCrumbs[2].current, true);
  for (const context of [
    null,
    { kind: 'list', id: 'missing', name: '' },
    { kind: 'order', id: '', shelf: 'lines' },
    { kind: 'order', shelf: 'lines' },
    { kind: 'order', id: 'missing', shelf: 'missing' },
    { kind: 'order', id: 'order-c', shelf: 'marvel-ages' },
  ]) {
    assert.deepEqual(
      breadcrumbHierarchy({ view: 'issue', issueTitle: 'Resolved title', context }).map(({ label }) => label),
      ['Home', 'Resolved title'],
    );
  }
});

test('a newcomer guide book issue links back to its actual guide and preview', () => {
  assert.deepEqual(breadcrumbHierarchy({
    view: 'issue',
    issueTitle: 'Marvels (1994) #1',
    context: {
      kind: 'order',
      id: 'marvels-1994',
      name: 'Marvels (1994)',
      shelf: 'new-to-comics',
    },
  }), [
    { label: 'Home', href: '#/browse' },
    { label: 'New to comics?', href: '#/new-to-comics' },
    { label: 'Marvels (1994)', href: '#/preview/marvels-1994' },
    { label: 'Marvels (1994) #1', current: true },
  ]);
});

test('a list id rides along and comes back intact', () => {
  const hash = formatRoute({ view: 'read', listId: 'list-mabc123-x7y2z9' });
  assert.equal(hash, '#/read/list-mabc123-x7y2z9');
  assert.deepEqual(parseRoute(hash), {
    view: 'read', listId: 'list-mabc123-x7y2z9', filter: null, full: false,
  });
});

// createList accepts a caller-supplied id, so an id containing a slash or a space is reachable
// without a bug anywhere. Encoding it is what keeps it from being read back as a third segment.
test('a list id needing escapes survives a round trip', () => {
  for (const id of ['a/b', 'a b', 'a%b', 'a#b', 'ünïcødé', 'a?b']) {
    const parsed = parseRoute(formatRoute({ view: 'read', listId: id }));
    assert.deepEqual(parsed, {
      view: 'read', listId: id, filter: null, full: false,
    }, `round trip failed for ${id}`);
  }
});

test('the skip link target is not a route', () => {
  assert.equal(parseRoute('#main'), null);
});

// #main alone does not prove the prefix guard: strip the guard and "#main" still parses to nothing,
// because "ain" is not a view. What the guard really stops is a foreign anchor whose third
// character onwards happens to spell a view, which without it would be adopted as that view.
test('a foreign anchor is refused even when it spells a view name past the prefix', () => {
  for (const hash of ['#zread', '#ahome', '#-about', '#!/read']) {
    assert.equal(parseRoute(hash), null, `expected null for ${hash}`);
  }
});

// The claim above is only worth anything while index.html really ships that link, so this reads it
// rather than trusting the test's own memory of it.
test('index.html still ships the #main skip link the parser is guarding against', () => {
  const html = read('src/index.html');
  has(html, /class="skip-link" href="#main"/, 'the skip link');
  has(html, /<main id="main"/, 'the skip link target');
});

test('anything that is not one of our routes is refused', () => {
  for (const hash of ['', '#', '#/', '#main', '#read', '#!/read', '/read', 'read', '#//read']) {
    assert.equal(parseRoute(hash), null, `expected null for ${JSON.stringify(hash)}`);
  }
});

test('a hash that is not a string is refused rather than thrown at', () => {
  for (const hash of [null, undefined, 42, {}, []]) {
    assert.equal(parseRoute(hash), null);
  }
});

test('an unknown view is refused, so a renamed view degrades to the fallback', () => {
  assert.equal(parseRoute('#/settings'), null);
  assert.equal(parseRoute('#/read2'), null);
  assert.equal(parseRoute('#/READ'), null);
});

test('a third segment is refused rather than quietly ignored', () => {
  assert.equal(parseRoute('#/read/list-a/extra'), null);
});

// ------------------------------------------------------------------ the reading filter

test('a chosen filter rides along and comes back intact', () => {
  const hash = formatRoute({ view: 'read', listId: 'list-a', filter: 'unread' });
  assert.equal(hash, '#/read/list-a?filter=unread');
  assert.deepEqual(parseRoute(hash), {
    view: 'read', listId: 'list-a', filter: 'unread', full: false,
  });
});

// The whole reason the filter is a query and not a third path segment. If the default were written
// out, every address the app emits would change shape, and every link shared or bookmarked under
// BL-036 would stop matching the one it writes today.
test('the default filter is written nowhere, so an unfiltered address is unchanged', () => {
  assert.equal(formatRoute({ view: 'read', listId: 'list-a', filter: DEFAULT_FILTER }), '#/read/list-a');
  assert.equal(formatRoute({ view: 'read', listId: 'list-a' }), '#/read/list-a');
  assert.equal(formatRoute({ view: 'about', filter: DEFAULT_FILTER }), '#/about');
});

test('every filter the app offers is routable, so adding one needs no edit here', () => {
  for (const { value } of READING_FILTERS) {
    const parsed = parseRoute(formatRoute({ view: 'read', listId: 'list-a', filter: value }));
    const expected = value === DEFAULT_FILTER ? null : value;
    assert.deepEqual(parsed, {
      view: 'read', listId: 'list-a', filter: expected, full: false,
    }, `round trip failed for ${value}`);
  }
});

test('the popularity sort round trips on the spotlights route', () => {
  const hash = formatRoute({ view: 'spotlights', sort: 'popularity' });
  assert.equal(hash, '#/spotlights?sort=popularity');
  assert.deepEqual(parseRoute(hash), {
    view: 'spotlights', listId: null, filter: null, full: false, sort: 'popularity',
  });
});

test('the popularity sort coexists with the reading filter query', () => {
  const hash = formatRoute({ view: 'spotlights', filter: 'unread', sort: 'popularity' });
  assert.equal(hash, '#/spotlights?filter=unread&sort=popularity');
  assert.deepEqual(parseRoute(hash), {
    view: 'spotlights', listId: null, filter: 'unread', full: false, sort: 'popularity',
  });
});

test('an unknown spotlights sort is dropped without breaking the route', () => {
  assert.deepEqual(parseRoute('#/spotlights?sort=bogus'), {
    view: 'spotlights', listId: null, filter: null, full: false,
  });
  assert.equal(formatRoute({ view: 'spotlights', sort: 'bogus' }), '#/spotlights');
});

// A stale link from an older build names a view the reader can still be taken to, so the filter is
// refused and the route is not. Refusing the whole route would answer a dropped filter by refusing
// to navigate at all, and the address self-corrects on the next sync either way.
test('an unknown filter is dropped without taking the route down with it', () => {
  for (const hash of ['#/read/list-a?filter=bogus', '#/read/list-a?filter=', '#/read/list-a?other=unread', '#/read/list-a?']) {
    assert.deepEqual(parseRoute(hash), {
      view: 'read', listId: 'list-a', filter: null, full: false,
    }, `expected no filter for ${hash}`);
  }
});

test('an unknown filter is never written into an address either', () => {
  assert.equal(formatRoute({ view: 'read', listId: 'list-a', filter: 'bogus' }), '#/read/list-a');
  assert.equal(formatRoute({ view: 'read', listId: 'list-a', filter: 42 }), '#/read/list-a');
});

// createList accepts a caller-supplied id, so an id holding a question mark is reachable without a
// bug anywhere. It arrives here as %3F, which is why parseRoute splits on the first `?` before
// decoding: decoding first would turn that id back into a `?` and cut the path at it.
test('a list id holding a question mark is not read as the start of the filter', () => {
  const hash = formatRoute({ view: 'read', listId: 'a?b', filter: 'unread' });
  assert.equal(hash, '#/read/a%3Fb?filter=unread');
  assert.deepEqual(parseRoute(hash), {
    view: 'read', listId: 'a?b', filter: 'unread', full: false,
  });
});

test('a filter cannot smuggle in a path segment', () => {
  assert.deepEqual(parseRoute('#/read/list-a?filter=un/read'), {
    view: 'read', listId: 'list-a', filter: null, full: false,
  });
});

test('a filter on a view with no list needs no placeholder in its place', () => {
  const hash = formatRoute({ view: 'progress', filter: 'unread' });
  assert.equal(hash, '#/progress?filter=unread');
  assert.deepEqual(parseRoute(hash), {
    view: 'progress', listId: null, filter: 'unread', full: false,
  });
});

test('a malformed percent escape is refused rather than throwing', () => {
  assert.equal(parseRoute('#/read/%E0%A4%A'), null);
  assert.equal(parseRoute('#/%'), null);
});

test('a trailing slash reads as no list rather than an empty one', () => {
  assert.deepEqual(parseRoute('#/read/'), {
    view: 'read', listId: null, filter: null, full: false,
  });
});

test('full Reading List intent is canonical only on reading routes', () => {
  assert.equal(formatRoute({ view: 'read', listId: 'list-a', full: true }), '#/read/list-a?full=1');
  assert.equal(
    formatRoute({
      view: 'read', listId: 'list-a', filter: 'unread', full: true,
    }),
    '#/read/list-a?filter=unread&full=1',
  );
  assert.deepEqual(parseRoute('#/read/list-a?full=1'), {
    view: 'read', listId: 'list-a', filter: null, full: true,
  });
  assert.deepEqual(parseRoute('#/read/list-a?filter=unread&full=1'), {
    view: 'read', listId: 'list-a', filter: 'unread', full: true,
  });
  for (const hash of [
    '#/read/list-a?full=', '#/read/list-a?full=0', '#/read/list-a?full=true',
    '#/read/list-a?full=1&full=1',
  ]) {
    assert.equal(parseRoute(hash).full, false, hash);
  }
  assert.equal(formatRoute({ view: 'about', full: true }), '#/about');
  assert.equal(parseRoute('#/about?full=1').full, false);
});

test('formatting an unknown view yields nothing to write', () => {
  assert.equal(formatRoute({ view: 'nope' }), '');
  assert.equal(formatRoute({}), '');
  assert.equal(formatRoute(), '');
});

// main.js cannot be imported here, because it reads `document` at module scope. Its wiring is
// checked as text, which is the convention the library view tests already use.
test('main.js takes its view list from the route module rather than keeping a second copy', () => {
  const main = read('src/js/main.js');
  has(main, /import \{[^}]*VIEWS[^}]*\} from '\.\/lib\/route\.js'/, 'VIEWS imported from route.js');
  lacks(main, /const VIEWS = \[/, 'a second VIEWS declaration in main.js');
});

// Asserting the handler's body, not just that a listener exists. Removing the applyRoute call
// leaves both the listener and the boot read in place, so a check for those two strings alone
// stays green while Back and Forward silently stop working. Measured against that exact mutation.
test('main.js listens for hashchange and acts on the route it reads', () => {
  const main = read('src/js/main.js');
  has(
    main,
    /addEventListener\('hashchange',[^)]*\(\) => \{\s*const aboutTraversal = aboutTraversalHash === location\.hash;\s*aboutTraversalHash = null;\s*acknowledgedHash = location\.hash;\s*const route = parseRoute\(location\.hash\);\s*if \(route\) \{\s*navigationPosition\.beginRestore\(\);\s*applyRoute\(route, \{ focus: true,/,
    'a hashchange handler that reads the route and applies it with focus',
  );
  has(main, /const bootRoute = parseRoute\(location\.hash\)/, 'the boot read of location.hash');
});

// The passive path must never push. A reader who marks twenty comics read and then presses Back
// once should leave the view they were on, not walk back through twenty identical entries.
test('main.js writes the hash passively with replaceState, not by assignment', () => {
  const main = read('src/js/main.js');
  has(main, /history\.replaceState/, 'a replaceState call for passive syncs');
});

// Choosing a filter is the deliberate act this whole scheme exists for, so it has to push. A
// replace here would leave Back unable to undo a filter change, which is the task BL-037 left open.
//
// The order of the three statements is the assertion, not their presence. Committing after setFilter
// rather than before it formats the traversal's entry from the filter that is replacing it, so it
// writes what the push below was going to write, and that push then matches the address already
// showing and writes nothing. The traversal's result is not misplaced, it is never recorded at all,
// and the path that reaches this is a click carrying no pointerdown, which is what assistive
// technology produces and the only reason the commit is here.
test('main.js commits, then sets, then pushes when a filter is chosen', () => {
  const handler = reading.slice(reading.indexOf("radio.addEventListener('change'"), reading.indexOf("const group = $('#reading-filters')"));
  has(
    handler,
    /endFilterRun\(\{ commit: true \}\);[\s\S]*?setFilter\(e\.target\.value\);[\s\S]*?syncHash\(\{ push: true \}\);/,
    'the else branch committing any open traversal before it adopts the new filter and pushes',
  );
});

// Arrow keys move a radio group one stop at a time and fire change at every stop, so pushing on
// each one made Back walk a keyboard reader back through filters they only passed over. Measured in
// Edge on this tree before the fix: three presses of ArrowRight left three entries and one Back
// landed two filters short. The traversal now writes nothing until it ends and then writes one.
test('a keyboard traversal holds its write until it ends', () => {
  has(reading, /radio\.addEventListener\('keydown', \(e\) => \{\s*if \(e\.key\.startsWith\('Arrow'\) && !e\.ctrlKey && !e\.altKey && !e\.metaKey\) arrowing = true;/,
    'an arrow key with no modifier setting the traversal flag before the change it produces');
  const handler = reading.slice(reading.indexOf("radio.addEventListener('change'"), reading.indexOf("const group = $('#reading-filters')"));
  has(handler, /if \(arrowing\) \{/, 'the handler branching on whether an arrow key produced the change');
  has(handler, /filterRunBase = filter;\s*filterRunAddressed = filterAddressed;\s*filterRunOpen = true;/,
    'the traversal recording the filter and its address origin before the first stop moves it');
  lacks(handler, /if \(arrowing\)[\s\S]*?syncHash\(\{ push: true \}\);[\s\S]*?\} else \{/,
    'no write on the arrow branch, which is the whole of holding it until the traversal ends');
  has(handler, /arrowing = false;/, 'the arrow flag being cleared by the change it fired');
});

// The address lags the rows for as long as a traversal is open, and something else can write in that
// window: every store.update reaches renderAll, which syncs, and background hydration writes on a
// timer. Formatting a passive sync with the live filter would replace the entry the reader arrived
// on with the half-chosen address and destroy the thing Back exists to return to.
test('a passive sync during a traversal writes the address the traversal began from', () => {
  const main = read('src/js/main.js');
  const body = main.slice(main.indexOf('function syncHash'), main.indexOf('function applyRoute'));
  has(body, /const \{ shown, showFilter \} = readingView\.filterTraversalSnapshot\(\{ push \}\);/,
    'a passive sync asking the reading view for the base filter rather than reading transient state itself');
  lacks(body, /const currentFilter = readingView\.currentFilter\(\);/,
    'a passive sync not consulting the transient filter after taking its traversal snapshot');
  has(body, /formatRoute\(\{[\s\S]*?view,[\s\S]*?listId: activeListId\(\),[\s\S]*?filter: showFilter \? shown : DEFAULT_FILTER,[\s\S]*?full: view === 'read' && \$\('#full'\)\.open && !\(showFilter && shown !== DEFAULT_FILTER\),[\s\S]*?sort,/,
    'both filter and disclosure state being built from the same traversal snapshot');
});

// A traversal that is left and returned to is two traversals, and moving between radios inside the
// group is not leaving it, so the check has to look at where focus went. Leaving is also when the
// traversal's one entry gets written, so these listeners commit rather than discard.
test('leaving the filter group commits the traversal, and moving inside it does not', () => {
  has(reading, /group\.addEventListener\('focusout', \(e\) => \{\s*if \(e\.relatedTarget && group\.contains\(e\.relatedTarget\)\) return;\s*arrowing = false;\s*endFilterRun\(\{ commit: true \}\);/,
    'a focusout that commits the run only when focus left the group');
  has(reading, /group\.addEventListener\('pointerdown', \(\) => \{\s*arrowing = false;\s*endFilterRun\(\{ commit: true \}\);/,
    'a pointer press committing the run, which is the only listener a press on the checked radio reaches');
});

// Committing is what writes the traversal's entry, so it has to push. Discarding must not write at
// all, because the only caller that discards is applyRoute, where the address is already correct.
test('ending a traversal writes one entry when it commits and none when it does not', () => {
  const body = reading.slice(reading.indexOf('function endFilterRun'), reading.indexOf('function wire()'));
  has(body, /if \(!filterRunOpen\) return;/, 'ending a traversal that is not open doing nothing');
  has(body, /filterRunOpen = false;\s*filterRunBase = null;\s*filterRunAddressed = false;/,
    'all traversal variables being cleared');
  has(body, /if \(commit\) \{\s*filterAddressed = true;\s*syncHash\(\{ push: true \}\);/,
    'a commit making the chosen filter explicit and pushing it');
});

// Back is a navigation and a traversal cannot span one. The landing address is authoritative, so the
// traversal is discarded rather than committed: committing would write over the address Back chose.
//
// Position is the assertion here too. Moved below showView, the run is still open when showView's
// trailing sync runs, so that sync formats from filterRunBase and the address is left claiming a
// filter the rows are not showing. Modelled sequence: pending in force, one ArrowRight, then
// Alt+Left, which reaches applyRoute with the run genuinely open. It leaves a persistent
// address-versus-rows disagreement and two adjacent identical entries, which is the dead Back this
// design exists to close.
test('applyRoute discards any open traversal, and does it before showView', () => {
  const main = read('src/js/main.js');
  const body = main.slice(main.indexOf('function applyRoute'), main.indexOf('function showView'));
  has(
    body,
    /readingView\.setFilter\([\s\S]*?readingView\.endFilterRun\(\{ commit: false \}\);[\s\S]*?showView\(route\.view/,
    'applyRoute discarding the run after setFilter and before showView',
  );
});

// `store.state.lists` is a plain object, so a bare lookup answers `__proto__`, `constructor` and
// `toString` with something from Object.prototype. Measured on this tree before the fix: opening
// `#/read/__proto__` persisted `active: "__proto__"` and threw a TypeError out of listProgress, and
// the stored id made the same throw happen on the next boot, during module evaluation.
test('a list id naming a prototype member cannot be adopted from an address', () => {
  const main = read('src/js/main.js');
  const add = read('src/js/views/add.js');
  const progress = read('src/js/views/progress.js');
  has(main, /Object\.hasOwn\(store\.state\.lists, route\.listId\)/, 'applyRoute asking whether the list is really there');
  has(main, /Object\.hasOwn\(store\.state\.lists, activeListId\(\) \?\? ''\)/, 'showView asking the same question');
  lacks(main, /store\.state\.lists\[route\.listId\]/, 'a bare lookup of a list id from an address');
  // The bare lookups that remain read an id already in storage, which no address can now put there.
  // They are reachable only from a hand-edited state file, through coerce, and that is BL-068. The
  // count is asserted so one added on the address path cannot hide among them. The destination-copy
  // simplification removed one redundant lookup from renderAll and left the shared formatter's
  // lookup in place, reducing this count from seven without changing which ids can reach storage.
  // Progress and Reading now receive the stored id and state from the controller, so their
  // equivalent lookups are counted in the extracted views rather than in main.js alone. A fresh
  // launch now opens Home without asking whether the stored list exists, which removed the boot
  // fallback's lookup and reduced this count from six. Removing story summary loading (#1789) took
  // the synopsis lookups out of main.js and the Reading view, reducing it from five.
  const bare = [...main.matchAll(/store\.state\.lists\[activeListId\(\)\]/g)];
  const addBare = [...add.matchAll(/getState\(\)\.lists\[getActiveListId\(\)\]/g)];
  const progressBare = [...progress.matchAll(/state\.lists\[activeId\]/g)];
  const readingBare = [...reading.matchAll(/getState\(\)\.lists\[activeListId\(\)\]/g)];
  assert.equal(
    bare.length + addBare.length + progressBare.length + readingBare.length,
    3,
    'a bare list lookup was added or removed without deciding about BL-068',
  );
});

test('Reading options reject inherited list keys for their choices and launches', () => {
  has(reading, /function ownList\(id\) \{[\s\S]*?Object\.hasOwn\(lists, id \?\? ''\) \? lists\[id\] : null;/,
    'the Reading options lookups rejecting inherited list keys');
  has(reading, /ownList\(activeListId\(\)\)\?\.catalogId/, 'the hero options using the guarded list');
  has(reading, /ownList\(listId\)\?\.catalogId/, 'the row options using the guarded list');
  has(reading, /ownList\(listId\)\?\.itemIds\.includes\(issue\.issueId\)/, 'the row launch checking the guarded list');
});

// Assigning location.hash fires hashchange, which re-runs applyRoute and moves focus to the view
// heading. For a filter radio that throws the keyboard out of the control just pressed. Measured in
// Edge: pushState fires no hashchange, and Back over an entry it made still does.
test('main.js pushes with pushState rather than by assigning the hash', () => {
  const main = read('src/js/main.js');
  has(main, /navigationPosition\.push\(next\)/, 'per-entry pushState navigation');
  has(read('src/js/lib/navigationPosition.js'), /history\.pushState\(\{ readingPosition: \{ depth, x: 0, y: 0 \} \}, '', url\)/, 'a new position for deliberate navigation');
  lacks(main, /location\.hash = /, 'an assignment to location.hash');
});

// Back normally restores All for an omitted filter; boot preserves the stored setting. Universe
// routes carry no filter, so returning from them instead keeps the current setting.
test('main.js reads an absent filter as All on Back but as the stored one at boot', () => {
  const main = read('src/js/main.js');
  has(main, /applyRoute\(bootRoute, \{ focus: false, filterIfAbsent: readingView\.currentFilter\(\), aboutTraversal, keepList \}\)/, 'boot falling back to the restored filter');
  has(main, /applyRoute\(route, \{ focus: true, filterIfAbsent: DEFAULT_FILTER, aboutTraversal \}\)/, 'hashchange falling back to the default');
});

test('route application separates explicit disclosure intent from restored filter state', () => {
  const main = read('src/js/main.js');
  const body = main.slice(main.indexOf('function applyRoute'), main.indexOf('function showView'));
  has(body, /const openFromRoute = route\.full === true \|\| route\.filter !== null;/,
    'opening derived from explicit parsed route fields');
  has(body, /readingView\.setFilterAddressed\(route\.filter !== null\);/,
    'route application remembering whether the effective filter was explicit');
  has(body, /const filterFallback = view === 'universes' \|\| view === 'universe' \|\| view === 'creators'\s*\? readingView\.currentFilter\(\) : filterIfAbsent;\s*readingView\.setFilter\(route\.filter \?\? filterFallback\);/,
    'explicit filters taking precedence while Universe and Creators navigation preserves the existing filter');
  has(body, /if \(route\.view === 'read'\)/, 'disclosure changes restricted to the reading route');
  has(main, /if \(!routeReady \|\| applyingRoute\) return;/,
    'history synchronization suppressed during route application');
  has(reading, /applyingRouteToDisclosure = true;\s*full\.open = open;/,
    'a route-origin marker set before changing native disclosure state');
  has(main, /filter: showFilter \? shown : DEFAULT_FILTER,/,
    'passive synchronization omitting a restored-only filter');
  const toggle = reading.slice(reading.indexOf("$('#full').addEventListener('toggle'"), reading.indexOf('const radios ='));
  has(toggle, /const routeDriven = applyingRouteToDisclosure;/, 'toggle origin captured');
  has(toggle, /if \(!routeDriven\) syncHash\(\);/, 'only a user toggle synchronizing the URL');
});

// One path in and out of the filter, so a route cannot move the rows without moving the radio, and
// a radio cannot move the rows without storing the choice.
test('nothing sets the filter behind setFilter back', () => {
  const body = reading.slice(reading.indexOf('function setFilter'), reading.indexOf('function endFilterRun'));
  has(body, /getSettings\(\)\.filter = wanted;/, 'setFilter storing the choice');
  has(body, /radio\.checked = true;/, 'setFilter moving the radio');
  has(body, /renderRows\(\);/, 'setFilter re-rendering the rows');
  // wire restores from settings before any radio exists to read, and corrects an
  // unrecognised stored value, which is a job setFilter does not have. Every other write is a bug.
  const writes = [...reading.matchAll(/^\s*filter = /gm)];
  assert.equal(writes.length, 2, 'the filter is written somewhere other than setFilter and the restore');
});

// #897 retired the Reading paths page. Its addresses still parse, to Modern Timeline following the
// path they name, so bookmarks and Back entries keep working, and the app never writes one again.
test('a Reading paths address opens Modern Timeline following the path it names', () => {
  for (const hash of [
    '#/reading-paths?path=x-men-messiah-to-avx',
    '#/reading-paths/x-men-messiah-to-avx',
    '#/reading-paths/x-men-messiah-to-avx?path=modern-avengers',
  ]) {
    assert.deepEqual(parseRoute(hash), {
      view: 'catalog', listId: null, filter: null, full: false, pathId: 'x-men-messiah-to-avx', orFirstPath: true,
    }, hash);
  }
  assert.equal(formatRoute({ view: 'reading-paths', pathId: 'x-men-messiah-to-avx' }), '');
  assert.equal(VIEWS.includes('reading-paths'), false);
  assert.deepEqual(breadcrumbHierarchy({ view: 'reading-paths' }), []);
  assert.equal(
    formatRoute({
      view: 'catalog',
      listId: 'saved-list',
      filter: 'unread',
      full: true,
      sort: 'popularity',
      pathId: 'x-men-messiah-to-avx',
    }),
    '#/catalog/saved-list?filter=unread&path=x-men-messiah-to-avx',
  );
});

// The page showed its first path for an address naming none it held, so the Timeline follows the
// first path for one, and the view corrects the address once the catalog says which that is.
test('a bare or unusable Reading paths address follows the first path', () => {
  for (const hash of [
    '#/reading-paths',
    '#/reading-paths/',
    '#/reading-paths?path=',
    '#/reading-paths?path=one&path=two',
    '#/reading-paths?path=Uppercase',
    '#/reading-paths?path=has%20space',
    '#/reading-paths/Uppercase',
  ]) {
    assert.deepEqual(parseRoute(hash), {
      view: 'catalog', listId: null, filter: null, full: false, pathId: null, orFirstPath: true,
    }, hash);
  }
  assert.equal(parseRoute('#/reading-paths/one/two'), null);
});

test('the Modern Timeline carries the path it follows, while a path query on another view is ignored', () => {
  assert.equal(parseRoute('#/reading-paths?path=modern-avengers&other=value').pathId, 'modern-avengers');
  // #897: the Modern Timeline follows a bundled path, so its address carries the choice, beside the
  // active list as every view's does.
  assert.deepEqual(parseRoute('#/catalog?path=modern-avengers'), {
    view: 'catalog', listId: null, filter: null, full: false, pathId: 'modern-avengers',
  });
  assert.equal(formatRoute({ view: 'catalog', pathId: 'modern-avengers' }), '#/catalog?path=modern-avengers');
  assert.equal(
    formatRoute({ view: 'catalog', listId: 'house-of-m', pathId: 'modern-avengers' }),
    '#/catalog/house-of-m?path=modern-avengers',
  );
  assert.deepEqual(parseRoute('#/catalog/house-of-m?path=modern-avengers&other=value'), {
    view: 'catalog', listId: 'house-of-m', filter: null, full: false, pathId: 'modern-avengers',
  });
  for (const unusable of ['#/catalog?path=Modern-Avengers', '#/catalog?path=a&path=b', '#/catalog?path=', '#/catalog?path=a%20b']) {
    assert.equal(Object.hasOwn(parseRoute(unusable), 'pathId'), false, unusable);
  }
  assert.deepEqual(parseRoute('#/lines?path=modern-avengers'), {
    view: 'genres', listId: null, filter: null, full: false,
  });
  assert.equal(formatRoute({ view: 'lines', pathId: 'modern-avengers' }), '#/genres');
});

const HOME_CARDS = 'categories';

test('Browse is no view, and its address opens Home at the category cards it showed', () => {
  // #831 removed Browse, which showed exactly Home's six category cards. Bookmarks, Back entries
  // and the links that led there keep working, and land on those cards rather than the top of Home.
  assert.equal(VIEWS.includes('browse'), false);
  lacks(read('src/index.html'), /id="view-browse"|data-view="browse"/, 'a Browse panel or link');
  assert.deepEqual(parseRoute('#/browse'), {
    view: 'home', listId: null, filter: null, full: false, at: HOME_CARDS,
  });
  assert.deepEqual(parseRoute('#/browse/list-a?filter=unread'), {
    view: 'home', listId: 'list-a', filter: 'unread', full: false, at: HOME_CARDS,
  });
  assert.equal(formatRoute({ view: 'home', at: HOME_CARDS }), '#/browse');
  assert.equal(formatRoute({ view: 'home', at: HOME_CARDS, listId: 'list-a', filter: 'unread' }), '#/browse/list-a?filter=unread');
  assert.equal(formatRoute({ view: 'home' }), '#/home');
  assert.equal('at' in parseRoute('#/home'), false);
  assert.equal(formatRoute({ view: 'catalog', at: HOME_CARDS }), '#/catalog', 'only Home has the cards section');
  assert.equal(routeTitle({ view: 'home' }), 'Home | Recap Page');
  assert.equal(routeTitle({ view: 'add' }), 'Search | Recap Page');
});

test('a category trail returns to the cards, and every other trail to the top of Home', () => {
  const cards = { label: 'Home', href: '#/browse' };
  const top = { label: 'Home', href: '#/home' };
  for (const view of [...HOME_CATEGORIES.map(({ route }) => route), ...PUBLISHING_CATEGORIES.map(({ route }) => route)]) {
    assert.deepEqual(breadcrumbHierarchy({ view })[0], cards, view);
  }
  assert.deepEqual(breadcrumbHierarchy({
    view: 'issue', issueTitle: 'A bundled issue', context: { kind: 'order', id: 'order-a', shelf: 'catalog' },
  })[0], cards);
  for (const view of ['library', 'add', 'add-search', 'data', 'about', 'completed']) {
    assert.deepEqual(breadcrumbHierarchy({ view })[0], top, view);
  }
  assert.deepEqual(breadcrumbHierarchy({ view: 'issue', issueTitle: 'Resolved title' })[0], top);
});

// #897 moved following a path onto Modern Timeline. The address's path, and the retired page's
// fallback to the first path, reach the view before it renders, the view settles them only in the
// render that is still current, and a corrected address replaces the entry rather than adding one.
test('the Timeline keeps the path an address asks for while only the current render may settle it', () => {
  const main = read('src/js/main.js');
  const timeline = read('src/js/views/catalog.js');
  has(main, /catalogView\.setFollowedPath\(route\.pathId \?\? null, \{\s*orFirst: route\.orFirstPath === true,\s*opener: focus \? history\.state\?\.pathStopOpener \?\? null : null,\s*\}\);/,
    'route application handing the requested path, its fallback and a stop to return to, to the Timeline');
  has(timeline, /const current = \(\) => generation === generationByShelf\.get\(key\) && isCurrent\(key\) && isRequestCurrent\(\);/,
    'a render generation captured before asynchronous catalog loading');
  has(timeline, /catalog = await loadCatalog\(\);[\s\S]*?if \(!current\(\)\) return;\s*\r?\n\s*if \(catalog\.dropped\)/,
    'stale or hidden render continuations being refused before a path is settled');
  has(timeline, /if \(key === 'catalog' && \(retired \|\| state\.path !== \(followed\?\.id \?\? null\)\)\) \{\s*state\.path = followed\?\.id \?\? null;\s*onFollowCanonical\(\);/,
    'post-load fallback and retired addresses canonicalized');
  has(main, /onFollowCanonical: \(\) => syncHash\(\),/, 'the corrected address replacing rather than pushing');
  has(main, /function renderAll\(\) \{[\s\S]*?catalogView\.refreshProgress\(\);/,
    'every render, an adopted cross-tab write among them, refreshing the followed path\'s position');
  lacks(main, /readingPathsView|requestedReadingPathId|readingPathOpener/, 'the retired page\'s controller state');
});

test('the ratings browser address carries only its own filters and omits defaults', () => {
  assert.equal(formatRoute({ view: 'library-rated' }), '#/library-rated');
  assert.equal(formatRoute({
    view: 'library-rated', rated: { min: 4, q: '', character: '', sort: 'rating' },
  }), '#/library-rated?min=4');
  const href = formatRoute({
    view: 'library-rated',
    listId: 'list-a',
    filter: 'unread',
    rated: { min: 3.5, q: ' Spider ', character: 'Black Widow', sort: 'title' },
  });
  assert.equal(href, '#/library-rated?min=3.5&q=Spider&character=Black+Widow&sort=title');
  assert.deepEqual(parseRoute(href), {
    view: 'library-rated',
    listId: null,
    filter: null,
    full: false,
    rated: {
      min: 3.5, q: 'Spider', character: 'Black Widow', sort: 'title',
    },
  });
  assert.equal(routeTitle({ view: 'library-rated' }), 'Your ratings | Recap Page');
});

test('a malformed or repeated ratings filter falls back to its own default only', () => {
  const parsed = parseRoute('#/library-rated?min=4.25&q=a&q=b&character=Thor&sort=newest&filter=unread');
  assert.deepEqual(parsed.rated, {
    min: null, q: '', character: 'Thor', sort: 'rating',
  });
  assert.equal(parsed.filter, null);
  assert.equal(parseRoute('#/library-rated?min=0').rated.min, null);
  assert.equal(parseRoute('#/library-rated?min=5').rated.min, 5);
  assert.equal(parseRoute(`#/library-rated?q=${'x'.repeat(500)}`).rated.q, '');
  assert.equal(parseRoute('#/library-rated/list-a'), null);
});

test('Genres carries one known genre and tone in its address and nothing else', () => {
  const base = {
    view: 'genres', listId: null, filter: null, full: false,
  };
  assert.equal(formatRoute({ view: 'genres', storyType: 'espionage', tone: 'dark' }),
    '#/genres?type=espionage&tone=dark');
  assert.equal(formatRoute({ view: 'genres', storyType: 'nope', tone: 'grim' }), '#/genres');
  assert.equal(formatRoute({ view: 'marvel-ages', storyType: 'espionage', tone: 'dark' }), '#/marvel-ages');
  assert.deepEqual(parseRoute('#/genres?type=espionage&tone=dark'),
    { ...base, storyType: 'espionage', tone: 'dark' });
  assert.deepEqual(parseRoute('#/genres?type=toString&tone=__proto__'), base);
  assert.deepEqual(parseRoute('#/genres?type=espionage&type=horror&tone=dark'), { ...base, tone: 'dark' });
  assert.deepEqual(parseRoute('#/marvel-ages?type=espionage'), { ...base, view: 'marvel-ages' });
});

test('retired Storylines addresses open Genres with or without a query', () => {
  const base = { view: 'genres', listId: null, filter: null, full: false };
  assert.equal(VIEWS.includes('lines'), false);
  assert.equal(VIEWS.includes('storylines'), false);
  for (const hash of [
    '#/lines',
    '#/storylines',
    '#/lines?search=Spider-Man&unknown=value',
    '#/storylines?search=Spider-Man&unknown=value',
  ]) {
    assert.deepEqual(parseRoute(hash), base, hash);
  }
  assert.deepEqual(parseRoute('#/lines/saved-list?filter=unread'), {
    ...base, listId: 'saved-list', filter: 'unread',
  });
  assert.deepEqual(parseRoute('#/storylines?type=espionage&tone=dark'), {
    ...base, storyType: 'espionage', tone: 'dark',
  });
  assert.equal(formatRoute({ view: 'lines' }), '#/genres');
  assert.equal(formatRoute({ view: 'storylines' }), '#/genres');
});
