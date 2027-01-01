import { readFileSync } from 'node:fs';
import { isCriticsPick } from '../src/js/lib/catalog.js';
import { criticPickNameOptions, filterByCriticPickName } from '../src/js/lib/criticPickNames.js';
import { spotlightDescriptionLayer } from './lib/description-revisions.mjs';
import { parseRoute } from '../src/js/lib/route.js';

// Owner decisions Q60 to Q62 (2026-12-03): picked lists carry a Critic's pick label on their
// card, the catalog's filter row offers Critic's picks, and Preview and the saved list page name
// and link each page that picked the list. Reviewed later additions retain their own page credits.
const catalog = JSON.parse(readFileSync(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
const picked = catalog.lists.filter(isCriticsPick);
// Unpicked lists keep the filter meaningful: a facet that matches every list is dropped by design,
// and the catalog shows its filter row only above twelve lists, so modern events pad the shelf.
const unpicked = ['x-men-age-of-x', 'agents-of-atlas-reading-order', 'muir-island-saga']
  .map((id) => catalog.lists.find((entry) => entry.id === id))
  .concat(catalog.lists.filter((list) => list.type === 'event' && !list.group && !list.recommendedBy
    && list.timeline >= 2000 && list.id !== 'x-men-age-of-x').slice(0, 6));
if (unpicked.length !== 9 || unpicked.some((list) => !list || list.recommendedBy)) {
  throw new Error('Unpicked fixture missing or picked');
}
const lists = [...picked, ...unpicked];
const orders = Object.fromEntries(lists.map((list) => [
  list.file, JSON.parse(readFileSync(new URL(`../src/data/${list.file}`, import.meta.url), 'utf8')),
]));

function creditText(list) {
  const titles = list.recommendedBy.map((page) => `"${page.title}"`);
  const joined = titles.length < 3 ? titles.join(' and ')
    : `${titles.slice(0, -1).join(', ')}, and ${titles.at(-1)}`;
  return `Picked by Comic Book Herald in ${joined}.`;
}

export const criticPicks = {
  id: 'critic-picks',
  title: "Critic's pick label, filter and linked credit",
  async run(page, t) {
    await page.setViewport({ width: 1280, height: 900 });
    const fixture = await page.evaluateOnNewDocument((fixtureLists, fixtureOrders) => {
      localStorage.setItem('mrt.settings', JSON.stringify({ covers: false }));
      const real = window.fetch.bind(window);
      window.fetch = (input, init) => {
        const url = new URL(typeof input === 'string' ? input : input.url, location.href);
        if (url.pathname.endsWith('/catalog.json')) {
          return Promise.resolve(new Response(JSON.stringify({ lists: fixtureLists, paths: [] })));
        }
        const file = url.pathname.split('/').at(-1);
        if (Object.hasOwn(fixtureOrders, file)) {
          return Promise.resolve(new Response(JSON.stringify(fixtureOrders[file])));
        }
        return real(input, init);
      };
    }, lists, orders);
    await page.goto(`${page.__origin}/#/catalog`, { waitUntil: 'load' });
    await page.waitForSelector('#catalog-results .catalog-card', { visible: true });
    // S2 (owner, 2026-12-12): the Timeline's filters start in a closed Filters disclosure, opened as a reader would.
    await page.evaluate(() => {
      const panel = document.querySelector('#catalog-filter-panel');
      if (panel && !panel.open) panel.querySelector('summary').click();
    });
    const facet = '#catalog-category option[value="critics"]';
    const pill = await page.$eval(facet, (option) => ({
      label: option.textContent, visible: option.closest('select').checkVisibility(),
    })).catch(() => null);
    t.check('the catalog category dropdown offers Critic\'s picks without a count',
      pill?.visible && pill.label === "Critic's picks", JSON.stringify(pill));

    // Keyboard reach: the category is a native select, so arrow keys change it once it has focus.
    await page.focus('#catalog-category');
    let reached = false;
    for (let step = 0; step < 4 && !reached; step++) {
      await page.keyboard.press('ArrowDown');
      reached = await page.evaluate(() => document.querySelector('#catalog-category').value === 'critics');
    }
    t.check('Critic\'s picks is reached in the category dropdown by keyboard', reached);
    if (!reached) await page.select('#catalog-category', 'critics');
    await page.waitForFunction(() => {
      const cards = [...document.querySelectorAll('#catalog-results [data-story^="list:"]')];
      return cards.length > 0 && cards.every((card) => card.querySelector('.critic-badge'));
    });
    const filtered = await page.$$eval('#catalog-results [data-story^="list:"]', (cards) => cards.map((card) => ({
      id: card.dataset.story.slice(5),
      label: card.querySelector('.critic-badge')?.textContent,
      fits: (() => {
        const box = card.querySelector('.critic-badge')?.getBoundingClientRect();
        return Boolean(box) && box.left >= 0 && box.right <= innerWidth;
      })(),
    })));
    const ids = new Set(picked.map((list) => list.id));
    t.check('filtering shows only picked lists, each labeled Critic\'s pick',
      filtered.length > 0 && filtered.every((card) => ids.has(card.id) && card.label === "Critic's pick" && card.fits),
      JSON.stringify(filtered));
    t.check('the label is words, not a control, so it adds no keyboard stop',
      await page.$$eval('#catalog-results .critic-badge', (nodes) => nodes.every((node) =>
        !node.closest('a, button') && !node.matches('[tabindex]'))));

    const contrast = await page.$eval('#catalog-results .critic-badge', (node) => {
      const rgb = (value) => value.match(/[\d.]+/g).slice(0, 4).map(Number);
      let back = node;
      while (back && (rgb(getComputedStyle(back).backgroundColor)[3] ?? 1) === 0) back = back.parentElement;
      const lum = ([r, g, b]) => [r, g, b].map((c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      }).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
      const [a, b] = [lum(rgb(getComputedStyle(node).color)), lum(rgb(getComputedStyle(back ?? document.body).backgroundColor))];
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    });
    t.check('label text meets 4.5:1 against its card', contrast >= 4.5, String(contrast));

    const cdp = await page.createCDPSession();
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
    const forced = await page.$eval('#catalog-results .critic-badge', (node) => ({
      active: matchMedia('(forced-colors: active)').matches,
      text: node.textContent, visible: node.checkVisibility(),
      border: getComputedStyle(node).borderTopStyle,
    }));
    t.check('forced colors keep the label as visible words with an outline',
      forced.active && forced.visible && forced.text === "Critic's pick" && forced.border === 'solid', JSON.stringify(forced));
    await cdp.send('Emulation.setEmulatedMedia', { features: [] });

    const first = picked.find((list) => list.id === filtered[0]?.id);
    await page.$eval(`#catalog-results [data-story="list:${first.id}"] [data-act="preview"]`, (button) => button.click());
    await page.waitForSelector('#preview[open]');
    const credit = await page.$eval('#preview-source .critic-credit', (node) => ({
      text: node.textContent,
      links: [...node.querySelectorAll('a')].map((link) => [link.textContent, link.href, link.target, link.rel]),
    })).catch(() => null);
    t.check('Preview names and links each page that picked the list',
      credit?.text === creditText(first)
      && JSON.stringify(credit.links) === JSON.stringify(first.recommendedBy.map((p) => [p.title, p.url, '_blank', 'noopener noreferrer'])),
      JSON.stringify(credit));
    await page.focus('#preview-about summary');
    await page.keyboard.press('Enter');
    await page.focus('#preview-source .critic-credit a');
    t.check('the credit link is keyboard reachable',
      await page.evaluate(() => document.activeElement.matches('.critic-credit a')));

    await page.$eval('#preview-add button[data-act="main"]', (button) => button.click());
    await page.waitForSelector('#preview-add a[data-act="main"]');
    await page.$eval('#preview-add a[data-act="main"]', (link) => link.click());
    await page.waitForSelector('#view-read:not([hidden])');
    await page.waitForFunction(() => document.querySelector('#order-desc .critic-credit'), { timeout: 10000 }).catch(() => {});
    const saved = await page.evaluate(() => document.querySelector('#order-desc .critic-credit')?.textContent ?? null);
    t.check('the saved list page carries the same credit', saved === creditText(first), String(saved));

    for (const width of [390, 360]) {
      await page.setViewport({ width, height: 900, isMobile: true });
      await page.goto(`${page.__origin}/#/catalog`, { waitUntil: 'load' });
      await page.waitForSelector('#catalog-results .catalog-card', { visible: true });
      const narrow = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > innerWidth,
        labels: [...document.querySelectorAll('#catalog-results .critic-badge')].map((node) => {
          const box = node.getBoundingClientRect();
          return box.left >= 0 && box.right <= innerWidth;
        }),
      }));
      t.check(`${width}px: labels fit without horizontal overflow`,
        !narrow.overflow && narrow.labels.every(Boolean), JSON.stringify(narrow));
    }
    await page.setViewport({ width: 1280, height: 900 });
    await page.removeScriptToEvaluateOnNewDocument(fixture.identifier);
    await page.evaluate(() => localStorage.setItem('mrt.library-links.v1', JSON.stringify({ coverage: 'every', provider: 'libby' })));
    await page.goto(`${page.__origin}/?catalog=actual#/home`, { waitUntil: 'load' });
    // Owner, 2026-12-31: Critic's Picks leads Explore, so the guide card no longer carries a shortcut
    // and the lead card is the next stop after Find a starting point.
    const shortcut = '#home-primary-paths [data-category="critics-picks"]';
    await page.waitForSelector(shortcut, { visible: true });
    t.check('New to comics? offers only Find a starting point, with no Critic\'s Picks shortcut',
      await page.$$eval('#home-new-reader a[href="#/critics-picks"]', (nodes) => nodes.length) === 0);
    await page.focus('#home-new-reader a[href="#/new-to-comics"]');
    await page.keyboard.press('Tab');
    t.check('Tab from Find a starting point reaches the Critic\'s Picks lead card', await page.$eval(shortcut, (node) => node === document.activeElement
      && node === document.querySelector('#home-primary-paths .home-path')));
    await page.keyboard.press('Enter');
    const cards = '#critics-picks-results .catalog-card';
    const expected = picked.map(({ id }) => id).sort().join();
    const shown = () => page.$$eval(cards, (nodes) => nodes.map((n) => n.dataset.story.slice(5)).sort().join());
    await page.waitForSelector(cards, { visible: true });
    const hash = await page.evaluate(() => location.hash);
    const idsOnArrival = await shown();
    t.check('the Home lead card shows every pick in the full catalog, even with a remembered library-link filter',
      parseRoute(hash)?.view === 'critics-picks' && idsOnArrival === expected, JSON.stringify({ hash, idsOnArrival, expected }));
    t.check('the page credits the stories to Comic Book Herald\'s best-of lists before the cards',
      picked.every((list) => list.recommendedBy.some(({ site }) => site === 'Comic Book Herald'))
      && await page.$eval('#view-critics-picks .head', (head) => {
        const note = head.querySelector('.publishing-description');
        return note?.checkVisibility() && /Comic Book Herald.*"Best of"/.test(note.textContent);
      }));
    for (const width of [1280, 390]) {
      await page.setViewport({ width, height: 900 });
      // The third review dropped this page's centered cover: its cards share the other guide cards'
      // layout, the cover at the start and the title beside it.
      const beside = await page.$$eval(cards, (nodes) => nodes.length > 0 && nodes.every((card) => {
        const cover = [...card.querySelector('.ocard-art').children].find((node) => node.checkVisibility());
        const art = cover?.getBoundingClientRect();
        const title = card.querySelector('.catalog-card-title').getBoundingClientRect();
        return art?.width > 0 && title.left >= art.right && title.top < art.bottom;
      }));
      t.check(`${width}px: every picks card sets its title beside its cover, like the other guide cards`, beside);
    }
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector(cards, { visible: true });
    t.check('the picks address reopens with the same full catalog selection', await shown() === expected);
    await criticPickControls(page, t, shown, expected);
    await returnToTop(page, t);
    await page.goBack();
    await page.waitForSelector(shortcut, { visible: true });
    t.check('Back returns to Home with the lead card in place', await page.evaluate(() => location.hash) === '#/home');

    // A catalog without a recommended list has nothing to lead with, so Home and the side panel both
    // drop Critic's Picks instead of offering an empty page.
    await page.goto(`${page.__origin}/?catalog=empty#/home`, { waitUntil: 'load' });
    await page.waitForSelector('#home-secondary-paths [data-category="universes"]', { visible: true });
    const none = await page.evaluate(() => ({
      card: document.querySelectorAll('[data-category="critics-picks"]').length,
      row: document.querySelector('#explore-nav li[data-section="critics-picks"]')?.hidden ?? null,
      shortcut: document.querySelectorAll('a[href="#/critics-picks"]:not([hidden])').length,
    }));
    t.check('with no picks in the catalog, Home shows no Critic\'s Picks card and the side panel hides its row',
      none.card === 0 && none.row === true, JSON.stringify(none));
  },
};

// The owner asked for a character and team dropdown plus a search on this page (2026-12-07). Both
// narrow only this page, and the search's X empties it and hands focus back to the field.
async function criticPickControls(page, t, shown, expected) {
  const options = criticPickNameOptions(picked);
  const offered = await page.$$eval('#critics-picks-name option', (nodes) => nodes.map((n) => [n.value, n.textContent]));
  t.check('the picker resets to every character and team and then lists names with their counts',
    JSON.stringify(offered) === JSON.stringify([['', 'All characters and teams'],
      ...options.map(({ name, count }) => [name, `${name} (${count})`])]), JSON.stringify(offered));
  t.check('the picker is labeled Character or team', await page.$eval('label[for="critics-picks-name"]',
    (label) => label.textContent.trim()) === 'Character or team');
  const hulk = options.find(({ name }) => name === 'Hulk') ?? options[0];
  await page.select('#critics-picks-name', hulk.name);
  const narrowed = filterByCriticPickName(picked, hulk.name).map(({ id }) => id).sort().join();
  await page.waitForFunction((cards, want) => [...document.querySelectorAll(cards)]
    .map((n) => n.dataset.story.slice(5)).sort().join() === want, { timeout: 5000 },
  '#critics-picks-results .catalog-card', narrowed).catch(() => null);
  t.check(`choosing ${hulk.name} shows only the picks that name it`, await shown() === narrowed && narrowed.length > 0,
    JSON.stringify({ shown: await shown(), narrowed }));
  await page.select('#critics-picks-name', '');
  await page.waitForFunction((cards, n) => document.querySelectorAll(cards).length === n, { timeout: 5000 },
    '#critics-picks-results .catalog-card', picked.length).catch(() => null);
  t.check('All characters and teams brings every pick back', await shown() === expected);
  t.check('the search is labeled Search Critic\'s Picks', await page.$eval('label[for="critics-picks-q"]',
    (label) => label.textContent.trim()) === "Search Critic's Picks");
  const clear = '#critics-picks-q + .field-clear';
  t.check('the X stays hidden while the search is empty', await page.$eval(clear, (b) => b.hidden));
  const first = picked.find((list) => list.id === expected.split(',')[0]);
  await page.type('#critics-picks-q', first.name);
  await page.waitForFunction((cards, n) => document.querySelectorAll(cards).length < n, { timeout: 5000 },
    '#critics-picks-results .catalog-card', picked.length).catch(() => null);
  const searched = await shown();
  t.check('typing a name narrows the picks and keeps the match', searched.split(',').includes(first.id)
    && searched !== expected, searched);
  t.check('the X appears with an accessible name once there is text', await page.$eval(clear,
    (b) => !b.hidden && b.getAttribute('aria-label') === 'Clear search'));
  await page.$eval(clear, (b) => b.click());
  await page.waitForFunction((cards, n) => document.querySelectorAll(cards).length === n, { timeout: 5000 },
    '#critics-picks-results .catalog-card', picked.length).catch(() => null);
  t.check('the X empties the search, restores every pick and returns focus to the field',
    await page.$eval('#critics-picks-q', (q) => q.value === '' && q === document.activeElement) && await shown() === expected);
}

// The owner chose an arrow-only floating button named Return to top (2026-12-07).
async function returnToTop(page, t) {
  await page.setViewport({ width: 1280, height: 500 });
  const button = '.return-to-top';
  await page.evaluate(() => window.scrollTo(0, 0));
  await new Promise((done) => setTimeout(done, 150));
  t.check('Return to top is hidden at the top of the page', await page.$eval(button, (b) => b.hidden).catch(() => null) === true);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForFunction((sel) => document.querySelector(sel)?.hidden === false, { timeout: 5000 }, button).catch(() => null);
  const shownButton = await page.$eval(button, (b) => ({ hidden: b.hidden, name: b.getAttribute('aria-label'),
    title: b.title, text: b.textContent.trim(), visible: b.checkVisibility() })).catch(() => null);
  t.check('Return to top appears after scrolling, named Return to top with an arrow only',
    shownButton && !shownButton.hidden && shownButton.visible && shownButton.name === 'Return to top'
    && shownButton.title === 'Return to top' && !/[a-z]/i.test(shownButton.text), JSON.stringify(shownButton));
  await page.$eval(button, (b) => b.click());
  await page.waitForFunction(() => window.scrollY === 0, { timeout: 5000 }).catch(() => null);
  t.check('Return to top scrolls up and moves focus to the page heading', await page.evaluate(() => window.scrollY === 0
    && document.activeElement?.id === 'critics-picks-h'));
  await page.setViewport({ width: 1280, height: 900 });
}

export const essentialSpotlights = {
  id: 'essential-spotlights',
  title: 'Thirteen actual ranked Spotlights and fifteen exact description rewrites',
  async run(page, t) {
    const ids = ['blade', 'carnage', 'daredevil', 'ghost-rider', 'hawkeye', 'hulk', 'kang',
      'loki', 'magneto', 'moon-knight', 'sinister-six', 'venom', 'wolverine'].map((id) => `${id}-best-of`);
    const affected = [...ids, ...spotlightDescriptionLayer.entries.map((entry) => entry.id)]
      .map((id) => catalog.lists.find((entry) => entry.id === id));
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto(`${page.__origin}/?catalog=actual&covers=off#/spotlights`, { waitUntil: 'load' });
    await page.waitForSelector('#spotlights-results .catalog-card');
    const cards = await page.$$eval('#spotlights-results .catalog-card', (nodes) => nodes.map((node) => ({
      id: node.dataset.story?.slice(5),
      description: node.querySelector('.catalog-card-desc')?.textContent.trim(),
      credit: node.querySelector('.critic-badge')?.textContent,
    })));
    for (const entry of affected) {
      const card = cards.find((candidate) => candidate.id === entry.id);
      t.check(`${entry.id}: actual card shows the complete story`,
        card && card.description === entry.description, JSON.stringify(card));
      if (ids.includes(entry.id)) t.check(`${entry.id}: actual card is a Critic's pick`,
        card?.credit === "Critic's pick", JSON.stringify(card));
    }
    await page.select('select[name="spotlights-kind"]', 'best-of');
    await page.waitForFunction(() => document.querySelectorAll('#spotlights-results .catalog-card').length === 23);
    const shown = await page.$$eval('#spotlights-results .catalog-card', (nodes) => nodes.map((node) => node.dataset.story?.slice(5)));
    t.check('Best of includes all thirteen new guides exactly once', ids.every((id) => shown.filter((x) => x === id).length === 1));
    for (const entry of affected) {
      await page.goto(`${page.__origin}/?catalog=actual&covers=off#/spotlights`, { waitUntil: 'load' });
      await page.waitForSelector('select[name="spotlights-kind"]');
      await page.select('select[name="spotlights-kind"]', 'all');
      const selector = `#spotlights-results [data-story="list:${entry.id}"] [data-act="preview"]`;
      await page.waitForSelector(selector);
      await page.$eval(selector, (button) => button.click());
      await page.waitForSelector('#preview[open]');
      const description = await page.$eval('#preview-desc', (node) => node.textContent.trim());
      t.check(`${entry.id}: Preview keeps the complete approved text`, description === entry.description, description);
      if (!ids.includes(entry.id)) continue;
      const vector = orders[entry.file].items.map((item) => item.issueId);
      // The description is written as Preview opens, but the comic list replaces a loading line only
      // after the order file loads (#1776), so wait for the full list before reading its order.
      const links = '#preview-body .preview-issue-link';
      await page.waitForFunction((sel, count) => document.querySelectorAll(sel).length >= count,
        { timeout: 15000 }, links, vector.length).catch(() => {});
      const preview = await page.$$eval(links, (nodes) => nodes.map((node) => Number(node.dataset.issueId)));
      t.check(`${entry.id}: Preview follows the approved order`, JSON.stringify(preview) === JSON.stringify(vector),
        JSON.stringify({ expected: vector, seen: preview }));
      await page.$eval('#preview-add button[data-act="main"]', (button) => button.click());
      await page.waitForSelector('#preview-add a[data-act="main"]');
      await page.$eval('#preview-add a[data-act="main"]', (link) => link.click());
      await page.waitForSelector('#view-read:not([hidden])');
      await page.$eval('#full', (node) => { node.open = true; });
      await page.waitForSelector('#rows .rt');
      const saved = await page.$$eval('#rows .rt', (nodes) => nodes.map((node) => Number(node.dataset.issueId)));
      const readDescription = await page.$eval('#order-desc-text', (node) => node.textContent.trim());
      t.check(`${entry.id}: reading page keeps the description and exact order`,
        readDescription === entry.description && JSON.stringify(saved) === JSON.stringify(vector),
        JSON.stringify({ readDescription, saved }));
    }
  },
};
