import { currentReadingCensus, registeredCreatorGuides } from './helpers/current-reading-library.mjs';
import { installmentStorylineIds } from './helpers/modern-timeline-installment-history.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  CATALOG_SHELVES,
  HOME_CATEGORIES,
  MARVEL_AGES_CATEGORY,
  PUBLISHING_CATEGORIES,
  STORY_TYPES,
  publishingAgeGroups,
  availableHomeCategories,
  catalogEntries,
  parseCatalog,
} from '../src/js/lib/catalog.js';
import { VIEWS } from '../src/js/lib/route.js';
import { universeDefinitions } from '../src/data/universeCatalog.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const markup = read('src/index.html');
const mainSource = read('src/js/main.js');
const homeSource = read('src/js/views/home.js');
const previewSource = read('src/js/views/preview.js');
const catalogPresentationSource = read('src/js/views/shared/catalog-presentation.js');
const source = [mainSource, homeSource, previewSource, catalogPresentationSource].join('\n');
const presentationSource = [
  source,
  read('src/js/views/library.js'),
  read('src/js/views/shared/saved-lists.js'),
  read('src/js/views/reading.js'),
].join('\n');
const rawCatalog = JSON.parse(read('src/data/catalog.json'));
const catalog = parseCatalog(rawCatalog);
const stories = catalogEntries(catalog.lists);

test('the Universe gateway counts realities even when no Reading Lists are available', () => {
  const available = availableHomeCategories([]);
  const universes = available.find(({ key }) => key === 'universes');
  assert.ok(universes);
  assert.equal(universes.route, 'universes');
  assert.equal(universes.count, universeDefinitions.length);
  assert.equal(universes.singular, 'universe');
  assert.equal(universes.plural, 'universes');
  assert.ok(VIEWS.includes('universes'));
});

test('Genres gateway counts the same eligible lists as genre browsing', () => {
  const pool = HOME_CATEGORIES.find((category) => category.key === 'genres').select(stories);
  const gateway = availableHomeCategories(stories).find((category) => category.key === 'genres');
  const eligible = catalog.lists.filter((list) => list.type !== 'screen-companion' && list.storyTypes.length);
  assert.equal(gateway.count, eligible.length);
  assert.equal(rawCatalog.lists.length, currentReadingCensus.visible);
  const expected = rawCatalog.lists.filter((list) => list.type !== 'screen-companion'
    && Array.isArray(list.storyTypes) && list.storyTypes.some((tag) => Object.hasOwn(STORY_TYPES, tag)));
  assert.deepEqual(eligible.map(({ id }) => id).sort(), expected.map(({ id }) => id).sort());
  assert.equal(gateway.count, expected.length);
  assert.equal(gateway.count, pool.reduce((total, story) => total + story.lists.length, 0));
  assert.equal(new Set(pool.flatMap((story) => story.lists.map((list) => list.id))).size, gateway.count);
});

test('Genres gateway permits untagged lists and excludes them without requiring metadata', () => {
  const { lists } = parseCatalog({ lists: [
    { id: 'tagged', name: 'Tagged', storyTypes: ['espionage'] },
    { id: 'omitted', name: 'Omitted' },
    { id: 'empty', name: 'Empty', storyTypes: [] },
    { id: 'unknown', name: 'Unknown', storyTypes: ['not-a-known-genre'] },
    { id: 'mcu', name: 'MCU', type: 'screen-companion', storyTypes: ['espionage'] },
  ].map((entry) => ({ ...rawCatalog.lists[0], type: null, storyTypes: undefined, ...entry })) });
  assert.equal(lists.length, 5, 'optional metadata never removes a catalog list');
  const entries = catalogEntries(lists);
  const selected = HOME_CATEGORIES.find(({ key }) => key === 'genres').select(entries);
  assert.deepEqual(selected.flatMap(({ lists }) => lists.map(({ id }) => id)), ['tagged']);
  assert.equal(availableHomeCategories(entries).find(({ key }) => key === 'genres').count, 1);
});

// Home projects individual readings before selecting a category, including grouped companions.
test('the MCU Prep card counts every MCU Prep list', () => {
  const select = HOME_CATEGORIES.find((category) => category.key === 'marvel-on-screen').select;
  const companions = catalog.lists.filter((list) => list.type === 'screen-companion').map((list) => list.id);
  assert.deepEqual(select(stories).flatMap((story) => story.lists.map((list) => list.id)).sort(), [...companions].sort());
  assert.equal(companions.length, currentReadingCensus.mcu);
  assert.equal(availableHomeCategories(stories).find((category) => category.key === 'marvel-on-screen').count,
    currentReadingCensus.mcu);
});

test('Creators adds one dedicated gateway without putting its runs on Home or moving shelves', () => {
  const categories = availableHomeCategories(stories);
  const creators = categories.find(({ key }) => key === 'creators');
  assert.ok(creators);
  assert.equal(creators.count, 7 + registeredCreatorGuides.length + 1);
  const selectedIds = (key) => HOME_CATEGORIES.find((category) => category.key === key).select(stories)
    .flatMap(({ lists }) => lists.map(({ id }) => id));
  const claremont = 'xmen-claremont-era';
  assert.deepEqual(selectedIds('creators'), catalog.lists
    .filter((list) => list.type === 'creator-run' || list.id === claremont).map(({ id }) => id));
  assert.equal(selectedIds('character-spotlights').filter((id) => id === claremont).length, 1);
  assert.equal(creators.route, 'creators');
  assert.equal(creators.tier, 'secondary');
  assert.ok(!markup.includes('id="home-creator-runs"'));
  assert.ok(markup.includes('id="view-creators"'));
  const ids = [...markup.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => id);
  assert.equal(new Set(ids).size, ids.length, 'the Creators panel must not duplicate an existing control ID');
  assert.deepEqual(
    catalog.lists.filter((list) => list.type === 'creator-run').map((list) => list.id),
    rawCatalog.lists.filter((list) => list.type === 'creator-run').map((list) => list.id),
  );
});

test('creator display credits correct the approved spelling without changing provider data', () => {
  const raw = rawCatalog.lists.find((list) => list.id === 'history-of-the-marvel-universe-2019');
  const parsed = catalog.lists.find((list) => list.id === raw.id);
  assert.deepEqual(parsed.writers, ['Mark Waid', "Mike O'Sullivan"]);
  assert.deepEqual(raw.writers, ['Mark Waid', "Mike O'sullivan"]);
  const source = { ...raw, writers: ['Jed Mackay', 'Other Writer'] };
  const result = parseCatalog({ lists: [source] }).lists[0];
  assert.deepEqual(result.writers, ['Jed MacKay', 'Other Writer']);
  assert.deepEqual(source.writers, ['Jed Mackay', 'Other Writer']);
});

test('the current gateway leads with Critic\'s Picks, then four Explore modes, and four secondary gateways', () => {
  const categories = availableHomeCategories(stories, HOME_CATEGORIES);
  // Marvel Ages and Genres traded places on 2026-12-12, at the owner's request. Critic's Picks took the
  // lead on 2026-12-31, also at the owner's request.
  assert.deepEqual(
    categories.map(({ key }) => key),
    [
      'critics-picks',
      'timeline',
      'marvel-ages',
      'character-spotlights',
      'marvel-on-screen',
      'genres', 'young-readers', 'universes', 'creators',
    ],
  );
  assert.deepEqual(
    categories.map(({ tier }) => tier),
    ['primary', 'primary', 'primary', 'primary', 'primary', 'secondary', 'secondary', 'secondary', 'secondary'],
  );
  const picks = categories[0];
  assert.deepEqual([picks.route, picks.heading, picks.label, picks.icon],
    ['critics-picks', "Critic's Picks", 'Recommended by Comic Book Herald', 'medal']);
  assert.equal(picks.count, HOME_CATEGORIES[0].select(stories).reduce((total, story) => total + story.lists.length, 0));

  for (const category of categories.filter(({ shelf }) => shelf)) {
    const expected = HOME_CATEGORIES.find(({ key }) => key === category.key).select(stories)
      .reduce((total, story) => total + story.lists.length, 0);
    assert.ok(expected > 0, `${category.heading} has no content`);
    assert.equal(category.count, expected, `${category.heading} reports the wrong availability`);
  }
  assert.equal(categories.find(({ key }) => key === 'timeline').count, currentReadingCensus.modernTimeline);
  // The dated X-Men Silver Age guide joins Marvel Ages; the pair it replaced were undated. The five
  // Krakoa phases and Acts of Vengeance are dated, so they join it too, and so do the bridge's
  // named storylines, dated in 2007 (#1594), where its undated parts never were. The full Disassembled
  // and Siege lists add three dated lists (#1626), and each of the owner's Modern Timeline additions
  // adds one more (#1685 to #1708). Two dated Comic Book Herald best-of pages add two more, and the six
  // owner-selected Critic's Picks runs from #1760 add six. The 5.3.0 batch adds six dated events and
  // seven dated guides; its creator runs and Age of Apocalypse selections are undated. The two Hickman
  // Avengers lead-ups to Infinity and Secret Wars, and the stretch between them, add three more, the
  // seven lead-ups to later events add seven, and the eleven lead-ups to 2020s events add eleven.
  // The eight Comic Book Reading Orders events of 5.4.0 are dated; Busiek's creator run is not.
  // In 6.0.0 Queen in Black adds one dated event; the 28 spotlights are undated. The fifteen stops
  // from the 20 essentials since Secret Wars article add fifteen dated events, and the
  // Marvel NOW! 2.0 runs add forty-nine.
  assert.equal(categories.find(({ key }) => key === 'marvel-ages').count, 312 + 1 + 15 + 49 + installmentStorylineIds.length);
  assert.equal(categories.find(({ key }) => key === 'marvel-on-screen').count, currentReadingCensus.mcu);
  assert.equal(categories.find(({ key }) => key === 'young-readers').count, 15);
});

test('an empty category stays hidden while overlapping categories remain independent', () => {
  const one = stories[0];
  const definitions = [
    {
      key: 'first',
      route: 'catalog',
      heading: 'First',
      label: 'Browse first',
      icon: 'E736',
      tier: 'primary',
      select: () => [one],
    },
    {
      key: 'overlap',
      route: 'lines',
      heading: 'Overlap',
      label: 'Browse overlap',
      icon: 'E8FD',
      tier: 'secondary',
      select: () => [one],
    },
    {
      key: 'empty',
      route: 'spotlights',
      heading: 'Empty',
      label: 'Browse empty',
      icon: 'E77B',
      tier: 'secondary',
      select: () => [],
    },
  ];

  const categories = availableHomeCategories(stories, definitions);
  assert.deepEqual(categories.map(({ key }) => key), ['first', 'overlap']);
  assert.deepEqual(categories.map(({ count }) => count), [1, 1]);
});

test('every declared category has compact UI metadata and its own browse subpage', () => {
  assert.ok(HOME_CATEGORIES.length >= CATALOG_SHELVES.length);
  assert.equal(new Set(HOME_CATEGORIES.map(({ key }) => key)).size, HOME_CATEGORIES.length);
  assert.equal(
    new Set(HOME_CATEGORIES.map(({ route }) => route)).size,
    HOME_CATEGORIES.length,
    'Home categories cannot share a generic destination',
  );

  for (const category of HOME_CATEGORIES) {
    assert.ok(VIEWS.includes(category.route), `${category.key} points to unknown route ${category.route}`);
    const generated = !category.shelf
      || PUBLISHING_CATEGORIES.some(({ route }) => route === category.route);
    assert.ok(
      generated || new RegExp(`id="view-${category.route}"`).test(markup),
      `${category.key} has no browse subpage`,
    );
    assert.ok(['primary', 'secondary'].includes(category.tier), `${category.key} has no supported tier`);
    assert.ok(/^[A-F0-9]{4,6}$/.test(category.icon)
      || read('src/icons/ui.svg').includes(`<symbol id="${category.icon}"`), `${category.key} has no local glyph`);
    for (const field of ['heading', 'label']) {
      assert.equal(typeof category[field], 'string', `${category.key} has no ${field}`);
      assert.ok(category[field].trim(), `${category.key} has an empty ${field}`);
      assert.doesNotMatch(category[field], /[.!?]$/, `${category.key} ${field} became explanatory copy`);
    }
  }
  assert.match(source, /function ensurePublishingViews\(\)/, 'publishing subpages are not generated');
});

test('publishing ages stay declared while the shared gateway owns discovery', () => {
  for (const key of ['golden', 'silver', 'bronze', 'copper']) {
    assert.ok(PUBLISHING_CATEGORIES.some((category) => category.key === key), `${key} is not declared`);
    assert.ok(!HOME_CATEGORIES.some((category) => category.key === key), `${key} remains a Home peer`);
  }
  const available = availableHomeCategories(stories);
  assert.ok(available.some(({ key }) => key === 'marvel-ages'));
  assert.ok(!available.some(({ key }) => key === 'golden'));
});

test('Marvel Ages hides when empty and shares one count derivation with its screen', () => {
  const fixture = [
    { key: 'silver-fixture', lists: [{ id: 'silver-fixture', timeline: 1961 }] },
    { key: 'modern-fixture', lists: [{ id: 'modern-fixture', timeline: 2012 }] },
    { key: 'undated-fixture', lists: [{ id: 'undated-fixture', timeline: null }] },
  ];
  const categories = availableHomeCategories(fixture, [MARVEL_AGES_CATEGORY]);
  assert.equal(categories[0].count, publishingAgeGroups(fixture).count);
  assert.equal(categories[0].count, 2);
  assert.deepEqual(availableHomeCategories([], [MARVEL_AGES_CATEGORY]), []);
});

test('MCU Prep keeps authored screen companions in inventory order on the stable route', () => {
  const category = HOME_CATEGORIES.find(({ key }) => key === 'marvel-on-screen');
  assert.ok(category, 'MCU Prep is not declared');
  assert.equal(category.heading, 'MCU Prep');
  assert.deepEqual(
    category.select(stories).map((story) => story.lists[0].id),
    catalog.lists.filter(({ type }) => type === 'screen-companion').map(({ id }) => id),
  );
  assert.equal(category.route, 'marvel-on-screen');
});

test('Home is a category gateway rather than another copy of the catalog', () => {
  const home = markup.slice(markup.indexOf('id="view-home"'), markup.indexOf('id="view-read"'));
  assert.match(home, /id="home-primary-paths"/);
  assert.match(home, /id="home-secondary-paths"/);
  assert.match(home, /id="home-more-paths"[^>]*hidden/);
  assert.match(home, /id="home-h" class="home-brand"><img class="home-wordmark home-wordmark--light"[^>]*\/><img class="home-wordmark home-wordmark--dark"[^>]*\/><span class="home-brand-text">Recap Page<\/span><\/h1>/);
  assert.doesNotMatch(home, /class="home-action"|Browse\. Choose\. Read\./);
  assert.doesNotMatch(home, /id="home-featured"|id="home-grid"|id="home-chips"|id="form-home-q"/);
  assert.doesNotMatch(home, /Featured journey|A place to start|Filter Reading Lists/);
  assert.doesNotMatch(source, /How do you want to read\?/);
});

test('Home recommends its existing Timeline destination without an introduction or Search shortcut', () => {
  assert.match(homeSource, /category\.key === 'timeline' \? 'Recommended journey' : category\.label/);
  assert.doesNotMatch(homeSource, /home-first-run|btn-home-add|Where do you want to start/);
});

// Critic's Picks leads Explore, so New to comics? keeps only its starting point (owner, 2026-12-31).
test('New to comics? offers the starting point without a second way to Critic\'s Picks', () => {
  const card = markup.slice(markup.indexOf('id="home-new-reader"'), markup.indexOf('id="home-categories"'));
  assert.match(card, /id="home-find-start"[^>]*data-view="new-to-comics"/);
  assert.doesNotMatch(card, /critics-picks|Critic's Picks/);
});

test('Home keeps returning-reader content first and renders shared discovery for both states', () => {
  const start = homeSource.indexOf('function render()');
  const body = homeSource.slice(start, homeSource.indexOf('function categoryTile', start));
  assert.match(body, /const populated = getState\(\)\.listOrder\.length > 0;/);
  assert.match(body, /renderContinue\(populated\)/);
  assert.match(body, /void renderGateways\(\)/);
});

test('Home leaves Setup recommendations and Preview actions to the browse pages', () => {
  assert.doesNotMatch(homeSource, /recommendedList|openPreview|nodes\.recommendation/);
  const start = source.indexOf('const homeView = createHomeView');
  const body = source.slice(start, source.indexOf('const libraryView', start));
  assert.notEqual(start, -1, 'the Home view binding is missing');
  assert.doesNotMatch(body, /recommendationButton|recommendedList:|openPreview:/);
});

test('Home uses concise action headings for both discovery tiers', () => {
  assert.match(markup, /id="home-cat-h"[^>]*>Explore<\/h2>/);
  assert.match(markup, /id="home-more-h">Discover more<\/h3>/);
  assert.doesNotMatch(markup, /id="browse-(?:cat|more)-h"/, 'Browse returned with a second copy of the headings');
  assert.doesNotMatch(markup, />Ways to read<|>More ways to read</);
});

test('Home holds the one category gateway, painted by the shared renderer', () => {
  assert.equal(
    [...markup.matchAll(/data-category-gateway/g)].length,
    1,
    'Home must expose the one category gateway, which Browse used to repeat',
  );
  assert.match(markup, /id="view-home"[\s\S]*?data-category-gateway/);
  assert.match(
    homeSource,
    /async function renderGateways\(\)[\s\S]*for \(const gateway of nodes\.gateways\)/,
    'the renderer no longer paints the injected category gateway',
  );
  assert.match(mainSource, /gateways: \[\.\.\.document\.querySelectorAll\('\[data-category-gateway\]'\)\]/);
  assert.doesNotMatch(source, /function renderBrowseCategories/);
});

// #897. The Reading paths card left with its page, and its place went to Young readers: a shelf of its
// own, counted in Reading Lists like the other shelves, so the path noun is no longer needed.
test('Young readers takes the retired path entry\'s place and counts its Reading Lists', () => {
  const categories = availableHomeCategories(stories);
  const entry = categories.find(({ key }) => key === 'young-readers');
  assert.deepEqual(
    {
      route: entry.route,
      shelf: entry.shelf,
      tier: entry.tier,
      heading: entry.heading,
      label: entry.label,
      count: entry.count,
    },
    {
      route: 'young-readers',
      shelf: 'young-readers',
      tier: 'secondary',
      heading: 'Young readers',
      label: 'Stories for kids',
      count: 15,
    },
  );
  assert.equal('singular' in entry || 'plural' in entry, false);
  assert.equal(HOME_CATEGORIES.some(({ key, route }) => key === 'reading-paths' || route === 'reading-paths'), false);
  assert.match(mainSource, /availableHomeCategories\(catalogEntries\(catalog\.lists\), HOME_CATEGORIES\)/);
  // Owner, 2026-12-28: Home cards show no count. Owner, 2026-12-29: the Marvel Ages era tiles drop
  // theirs too, so no tile names a count.
  assert.doesNotMatch(homeSource, /category\.singular/);
  assert.match(homeSource, /const homeTile = \(category\) => categoryTile\(category, \{ home: true \}\);/);
  assert.equal([...markup.matchAll(/data-category-gateway/g)].length, 1);
});

test('asynchronous category results expose concise polite status updates', () => {
  const gatewayStatuses = [...markup.matchAll(/<p[^>]*data-paths-status[^>]*>/g)];
  assert.equal(gatewayStatuses.length, 1, 'Home must expose one loading status for its one gateway');
  assert.ok(
    gatewayStatuses.every(([status]) => /role="status"/.test(status)),
    'Home loading results are not polite live statuses',
  );
  assert.match(homeSource, /status\.textContent = 'Loading ways to read…'/);
  assert.match(
    source,
    /class:\s*'publishing-count[^']*'[\s\S]*role:\s*'status'[\s\S]*text:\s*'Loading Reading Lists'/,
    'publishing pages do not expose one polite loading and result status',
  );
  assert.match(source, /class:\s*'rail-hint'[\s\S]*'aria-hidden':\s*'true'[\s\S]*Loading Reading Lists/);
});

test('rendered categories navigate explicitly instead of relying on boot-time bindings', () => {
  const start = homeSource.indexOf('function categoryTile');
  assert.notEqual(start, -1, 'the category tile renderer is missing');
  const body = homeSource.slice(start, homeSource.indexOf('async function renderGateways', start));
  assert.match(body, /href: formatRoute\(\{ view: category\.route \}\)/);
  assert.match(body, /isPlainNavigation\(event\)[\s\S]*onNavigateCategory\(category\)/);
  assert.match(mainSource, /onNavigateCategory: \(category\) => \{[\s\S]*navigateTo\(category\.route\)/);
});

test('Preview Open closes its modal before navigating to an existing Reading List', () => {
  const start = previewSource.indexOf('function addButton');
  assert.notEqual(start, -1, 'the catalog action renderer is missing');
  const body = previewSource.slice(start, previewSource.indexOf('function syncAdd', start));
  assert.match(body, /href: formatRoute\(\{ view: 'read', listId: inLibrary\.id \}\)/);
  assert.match(body, /isPlainNavigation\(event\)[\s\S]*if \(isCurrent\(previewSession\)\) return onOpen\(list, inLibrary, previewSession\.mainEventOnly\);/);
  assert.match(
    mainSource,
    /if \(\$\('#preview'\)\.open\) \$\('#preview'\)\.close\(\);\s*showView\('read',\s*\{\s*push:\s*true,\s*capturePosition:\s*false\s*\}\)/,
    'Preview remains open over the Reading List it navigates to',
  );
});

test('successful additions point people to Library rather than the fixed rail', () => {
  assert.match(source, /It is now in your Library\./);
  assert.doesNotMatch(source, /It is now in your sidebar\./);
});

test('every cover the app builds remains lazy after Home stops drawing catalog cards', () => {
  const images = [...presentationSource.matchAll(/el\('img',\s*\{([^}]*)\}/g)].map((match) => match[1]);
  assert.ok(images.length >= 4, `expected the app to build at least four images, saw ${images.length}`);
  const eager = images.filter((attributes) => !/loading:\s*'lazy'/.test(attributes));
  assert.deepEqual(eager, [], `these images are fetched before they are wanted: ${eager.join(' | ')}`);
});
