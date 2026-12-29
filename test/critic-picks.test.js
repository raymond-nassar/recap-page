import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { applyCriticPicks, parseCriticPicks } from '../scripts/lib/critic-picks.mjs';
import { catalogListShelf, groupCatalog, ROUTED_CATEGORIES } from '../src/js/lib/catalog.js';

const page = { site: 'Comic Book Herald', title: 'Best', url: 'https://example.test/best/', retrieved: '2026-12-03' };

test('the Critic\'s Picks page includes only credited readings across shelves, not their unpicked variants', () => {
  const readings = [
    { id: 'plain', group: 'shared', groupName: 'Shared', type: 'event' },
    { id: 'picked', group: 'shared', groupName: 'Shared', type: 'event', recommendedBy: [page] },
    { id: 'older', type: 'character-run', timeline: 1963, recommendedBy: [page] },
    { id: 'screen', type: 'screen-companion', recommendedBy: [page] },
    { id: 'invalid-credit', type: 'screen-companion', recommendedBy: [{}] },
  ];
  const category = ROUTED_CATEGORIES.find(({ route }) => route === 'critics-picks');
  assert.ok(category, 'the whole-catalog page is routable');
  const selectedIds = category.select(groupCatalog(readings)).flatMap((story) => story.lists.map((list) => list.id));
  assert.deepEqual(selectedIds.sort(), ['older', 'picked', 'screen']);
  assert.deepEqual(category.select(groupCatalog([readings[0]])), []);
});

test('critic picks resolve each list to its pages and record only site, title and address', () => {
  const picks = parseCriticPicks({ pages: { best: page }, lists: { a: ['best'] } });
  assert.deepEqual([...picks], [['a', [{ site: 'Comic Book Herald', title: 'Best', url: 'https://example.test/best/' }]]]);
});

test('a malformed critic picks file fails the run rather than dropping a credit', () => {
  const cases = [
    [{ pages: { best: { ...page, url: 'http://example.test/' } }, lists: { a: ['best'] } }, /https/],
    [{ pages: { best: { ...page, title: ' Best' } }, lists: { a: ['best'] } }, /title/],
    [{ pages: { best: { ...page, title: 'Best \u2014 ever' } }, lists: { a: ['best'] } }, /dash/],
    [{ pages: { best: { ...page, retrieved: 'today' } }, lists: { a: ['best'] } }, /retrieved/],
    [{ pages: { best: page, again: page }, lists: { a: ['best', 'again'] } }, /already recorded/],
    [{ pages: { best: page }, lists: { a: ['best', 'best'] } }, /twice/],
    [{ pages: { best: page }, lists: { a: ['missing'] } }, /unknown pages: missing/],
    [{ pages: { best: page }, lists: { a: [] } }, /at least one/],
    [{ pages: { best: page, spare: { ...page, url: 'https://example.test/spare/' } }, lists: { a: ['best'] } }, /no list names: spare/],
    [{ pages: { best: page } }, /lists object/],
  ];
  for (const [raw, message] of cases) assert.throws(() => parseCriticPicks(raw), message);
});

test('applying critic picks credits only named lists, before their source, and refuses an unknown list', () => {
  const picks = parseCriticPicks({ pages: { best: page }, lists: { a: ['best'] } });
  const entries = [{ id: 'a', name: 'A', source: 's', file: 'a.json' }, { id: 'b', name: 'B', source: 's' }];
  const [a, b] = applyCriticPicks(entries, picks);
  assert.deepEqual(Object.keys(a), ['id', 'name', 'recommendedBy', 'source', 'file']);
  assert.equal(b, entries[1]);
  assert.throws(() => applyCriticPicks([entries[1]], picks), /does not have: a/);
});

test('the committed critic picks file is valid and names eighty-six lists', async () => {
  const raw = JSON.parse(await readFile(new URL('../scripts/data/critic-picks.json', import.meta.url), 'utf8'));
  assert.equal(parseCriticPicks(raw).size, 86);
});

// The owner credited the 20 essentials article on its fifteen new stops, the four stops it extended and
// the lists already in the app that it recommends. As on 2026-12-04, a credit names the page and never a range.
test('the 20 essentials since Secret Wars article credits exactly the forty-six approved lists', async () => {
  const raw = JSON.parse(await readFile(new URL('../scripts/data/critic-picks.json', import.meta.url), 'utf8'));
  const url = 'https://www.comicbookherald.com/20-essential-marvel-comics-since-secret-wars-fast-track-2016-2026/';
  const credited = [...parseCriticPicks(raw)].filter(([, credits]) => credits.some((credit) => credit.url === url));
  assert.deepEqual(credited.map(([id]) => id).sort(), [
    'all-new-wolverine', 'all-new-wolverine-after-civil-war-ii', 'avengers-armageddon',
    'black-bolt-2017', 'black-panther-by-ta-nehisi-coates', 'blade-and-moon-knight-before-blood-hunt',
    'blood-hunt', 'captain-america-2025-dooms-shadow', 'captain-america-2025-hells-angel',
    'captain-america-2025-our-secret-wars', 'cosmic-ghost-rider-2018', 'daredevil-after-devils-reign',
    'daredevil-before-devils-reign', 'devils-reign', 'doctor-doom-before-one-world-under-doom',
    'donny-cates-marvel-universe-reading-order-2017', 'eternals-before-judgment-day',
    'fantastic-four-by-ryan-north', 'hawkeye-by-kelly-thompson', 'hickman-x-men', 'immortal-hulk',
    'judgment-day', 'king-in-black', 'krakoa-dawn-of-x', 'krakoa-destiny-of-x', 'krakoa-fall-of-x',
    'krakoa-house-of-x-powers-of-x', 'krakoa-reign-of-x', 'moon-knight-fist-of-khonshu',
    'ms-marvel-after-civil-war-ii', 'ms-marvel-by-g-willow-wilson', 'new-ultimate-universe',
    'new-ultimate-universe-trades', 'one-world-under-doom', 'secret-empire-event', 'thanos-wins',
    'the-ultimates-by-deniz-camp', 'thor-after-war-of-the-realms', 'thor-before-war-of-the-realms',
    'ultimate-spider-man-2024', 'ultimates-2', 'ultimates-2-after-secret-empire',
    'ultimates-before-civil-war-ii', 'venom-before-king-in-black', 'vision-2015', 'war-of-the-realms',
  ]);
  for (const [, credits] of credited) {
    assert.deepEqual(credits.filter((credit) => credit.url === url), [{
      site: 'Comic Book Herald', title: '20 Essential Marvel Comics Since Secret Wars Fast Track (2016 - 2026)', url,
    }]);
  }
});

test('Marvels credits both articles that pick its original four issues', async () => {
  const raw = JSON.parse(await readFile(new URL('../scripts/data/critic-picks.json', import.meta.url), 'utf8'));
  const credits = parseCriticPicks(raw).get('marvels-1994');
  assert.deepEqual(credits.map(({ url }) => url), [
    'https://www.comicbookherald.com/the-25-essential-trades-to-marvel-comics-from-1961-to-2000/',
    'https://www.comicbookherald.com/the-80-best-marvel-comics-in-80-years/',
  ]);
  const payload = JSON.parse(await readFile(new URL('../src/data/marvels_1994.json', import.meta.url), 'utf8'));
  assert.deepEqual(payload.items.map(({ issueId }) => issueId), [10280, 10281, 10282, 10283]);
});

for (const [id, title, url] of [
  [
    'the-25-essential-trades-to-marvel-comics-from-1961-to-2000',
    'The 25 Essential Trades to Marvel Comics From 1961 to 2000',
    'https://www.comicbookherald.com/the-25-essential-trades-to-marvel-comics-from-1961-to-2000/',
  ],
  [
    'the-55-best-marvel-comics-of-the-1980s',
    'The 55 Best Marvel Comics of the 1980s',
    'https://www.comicbookherald.com/the-55-best-marvel-comics-of-the-1980s/',
  ],
  [
    'the-best-marvel-cosmic-stories-of-all-time',
    'The Best Marvel Cosmic Stories Of All Time!',
    'https://www.comicbookherald.com/the-best-marvel-cosmic-stories-of-all-time/',
  ],
  [
    'deadpool-best-of',
    'Deadpool Reading Order',
    'https://www.comicbookherald.com/deadpool-reading-order/',
  ],
]) {
  test(`${id} is credited to its own best-of source`, async () => {
    const raw = JSON.parse(await readFile(new URL('../scripts/data/critic-picks.json', import.meta.url), 'utf8'));
    const credits = parseCriticPicks(raw).get(id);
    assert.ok(credits?.some((credit) => credit.site === 'Comic Book Herald' && credit.title === title && credit.url === url));
  });
}

// #1760: these are whole runs and one-shots chosen for Critic's Picks, not character guides. Typed as
// character runs, three of them joined Character Spotlights and the starting-point question then
// offered "DOOM (2024)" beside "Doctor Doom" and "Aliens vs Avengers" as a character.
test('the six Critic\'s Picks additions stay off Character Spotlights', async () => {
  const catalog = JSON.parse(await readFile(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
  const added = ['x-men-red-2022', 'fantastic-four-by-ryan-north', 'ultimate-spider-man-2024',
    'the-ultimates-by-deniz-camp', 'doom-2024', 'aliens-vs-avengers'];
  assert.deepEqual(added.map((id) => [id, catalogListShelf(catalog.lists, id)]),
    added.map((id) => [id, id === 'x-men-red-2022' ? 'catalog' : 'lines']));
});
