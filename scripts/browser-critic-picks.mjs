import { readFileSync } from 'node:fs';
import { firstSentence, isCriticsPick } from '../src/js/lib/catalog.js';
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
    const facet = 'input[name="catalog-category"][value="critics"]';
    const pill = await page.$eval(facet, (input) => ({
      label: input.closest('label').textContent, visible: input.closest('label').checkVisibility(),
    })).catch(() => null);
    const count = Number(pill?.label?.match(/\((\d+)\)$/)?.[1]);
    t.check('the catalog filter row offers Critic\'s picks with its count',
      pill?.visible && /^Critic's picks \(\d+\)$/.test(pill.label) && count > 0 && count <= picked.length, JSON.stringify(pill));

    // Keyboard reach: the filter is a radio in the existing group, chosen with arrow keys and Space.
    await page.focus('input[name="catalog-category"][value="all"]');
    let reached = false;
    for (let step = 0; step < 4 && !reached; step++) {
      await page.keyboard.press('ArrowRight');
      reached = await page.evaluate((selector) => document.activeElement.matches(selector), facet);
    }
    t.check('Critic\'s picks is reached from the filter group by keyboard', reached);
    if (!reached) await page.$eval(facet, (input) => input.click());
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
    const shortcut = '#home-new-reader a[href="#/critics-picks"]';
    await page.focus('#home-new-reader a[href="#/new-to-comics"]');
    await page.keyboard.press('Tab');
    t.check('Tab from Find a starting point reaches Critic\'s Picks', await page.$eval(shortcut, (node) => node === document.activeElement));
    await page.keyboard.press('Enter');
    const cards = '#critics-picks-results .catalog-card';
    const expected = picked.map(({ id }) => id).sort().join();
    const shown = () => page.$$eval(cards, (nodes) => nodes.map((n) => n.dataset.story.slice(5)).sort().join());
    await page.waitForSelector(cards, { visible: true });
    const hash = await page.evaluate(() => location.hash);
    const idsOnArrival = await shown();
    t.check('the Home shortcut shows every pick in the full catalog, even with a remembered library-link filter',
      parseRoute(hash)?.view === 'critics-picks' && idsOnArrival === expected, JSON.stringify({ hash, idsOnArrival, expected }));
    t.check('the page credits the stories to Comic Book Herald\'s best-of lists before the cards',
      picked.every((list) => list.recommendedBy.some(({ site }) => site === 'Comic Book Herald'))
      && await page.$eval('#view-critics-picks .head', (head) => {
        const note = head.querySelector('.publishing-description');
        return note?.checkVisibility() && /Comic Book Herald.*"Best of"/.test(note.textContent);
      }));
    for (const width of [1280, 390]) {
      await page.setViewport({ width, height: 900 });
      const centered = await page.$$eval(cards, (nodes) => nodes.length > 0 && nodes.every((card) => {
        const cover = [...card.querySelector('.ocard-art').children].find((node) => node.checkVisibility());
        const art = cover?.getBoundingClientRect();
        const box = card.getBoundingClientRect();
        return art?.width > 0 && Math.abs((art.left - box.left) - (box.right - art.right)) <= 1;
      }));
      t.check(`${width}px: every visible cover is horizontally centered in its own picks card`, centered);
    }
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector(cards, { visible: true });
    t.check('the picks address reopens with the same full catalog selection', await shown() === expected);
    await page.goBack();
    await page.waitForSelector(shortcut, { visible: true });
  },
};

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
      t.check(`${entry.id}: actual card has only the approved opening`,
        card?.description === firstSentence(entry.description), JSON.stringify(card));
      if (ids.includes(entry.id)) t.check(`${entry.id}: actual card is a Critic's pick`,
        card?.credit === "Critic's pick", JSON.stringify(card));
    }
    await page.$eval('input[name="spotlights-kind"][value="best-of"]', (input) => input.click());
    await page.waitForFunction(() => document.querySelectorAll('#spotlights-results .catalog-card').length === 23);
    const shown = await page.$$eval('#spotlights-results .catalog-card', (nodes) => nodes.map((node) => node.dataset.story?.slice(5)));
    t.check('Best of includes all thirteen new guides exactly once', ids.every((id) => shown.filter((x) => x === id).length === 1));
    for (const entry of affected) {
      await page.goto(`${page.__origin}/?catalog=actual&covers=off#/spotlights`, { waitUntil: 'load' });
      await page.waitForSelector('input[name="spotlights-kind"][value="all"]');
      await page.$eval('input[name="spotlights-kind"][value="all"]', (input) => input.click());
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
