// #875: every Marvel era tile wears its own accent, and no category tile's wash reaches far enough under
// its text to take it below 4.5:1. Runs on the ephemeral port like every scenario not listed for the
// app origin.
import { readFileSync } from 'node:fs';

import { ERA_TILES } from './check-palette.mjs';
import { HOME_TILE_PARTS, PERIOD_TILE_PARTS, tileContrast } from './lib/painted-contrast.mjs';
import { PUBLISHING_CATEGORIES, isPublishingCategoryLeaf } from '../src/js/lib/catalog.js';
import { formatRoute } from '../src/js/lib/route.js';

const bundled = JSON.parse(readFileSync(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
// The bundled catalog has no Golden Age Reading List yet, so one fixture entry stands in for it. That
// puts all eleven era tiles and all six Home categories on screen at once.
const CATALOG = {
  ...bundled,
  lists: [...bundled.lists, {
    id: 'golden-age-fixture', file: 'golden-age-fixture.json', name: 'Golden Age Fixture', count: 3,
    placeholderCount: 0, emptyRecordCount: 0, type: 'event', depth: 'complete', timeline: 1941,
  }],
};
const ERAS = PUBLISHING_CATEGORIES.filter(isPublishingCategoryLeaf);
const ERA_SELECTOR = '.marvel-ages-group .home-path';
const VIEWS = [
  ['home', '#view-home .home-path'],
  ['browse', '#view-home .home-path'],
  ['marvel-ages', ERA_SELECTOR],
  ['age-modern', '#age-modern-category-list .home-path'],
];

async function open(page, { width = 1280, root = 100, forced = false } = {}) {
  if (!page.__categoryAccents) {
    page.__categoryAccents = await page.createCDPSession();
    await page.evaluateOnNewDocument((catalog) => {
      const real = window.fetch.bind(window);
      window.fetch = (input, init) => {
        const url = new URL(typeof input === 'string' ? input : input.url, location.href);
        if (!url.pathname.endsWith('/data/catalog.json')) return real(input, init);
        return Promise.resolve(new Response(JSON.stringify(catalog), { headers: { 'content-type': 'application/json' } }));
      };
    }, CATALOG);
  }
  // Hover lifts a tile through a transition, which reduced motion settles at once.
  await page.__categoryAccents.send('Emulation.setEmulatedMedia', { features: [
    { name: 'prefers-reduced-motion', value: 'reduce' },
    { name: 'forced-colors', value: forced ? 'active' : 'none' },
  ] });
  await page.setViewport({ width, height: 900 });
  // From a blank page, so the app always loads afresh: moving to #/home from another of its routes
  // is a navigation within the document, which would keep the root size and theme set before it.
  await page.goto('about:blank');
  await page.goto(`${page.__origin}/#/home`, { waitUntil: 'networkidle0' });
  await page.evaluate((size) => { document.documentElement.style.fontSize = size === 100 ? '' : `${size}%`; }, root);
}

async function show(page, view, selector) {
  await page.evaluate((name) => { location.hash = `#/${name}`; }, view);
  await page.waitForFunction((tiles) => {
    const found = [...document.querySelectorAll(tiles)];
    return found.length > 0 && found.every((tile) => tile.getClientRects().length > 0);
  }, { timeout: 15000 }, selector);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

const theme = (page, name) => page.evaluate((value) => { document.documentElement.dataset.theme = value; }, name);

async function point(page, selector) {
  const centre = await page.$eval(selector, (node) => {
    node.scrollIntoView({ block: 'center' });
    const box = node.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  await page.mouse.move(centre.x, centre.y);
}

// What each era tile paints, beside what its own era's channel resolves to in the current theme. The
// tiles wear their edge and tint, and hover deepens the tint without lifting the tile. They carry no
// emblem since the owner's decision of 2026-12-29, so a tile's icon reads as null.
function painted(page, selector, hover = false) {
  return page.$$eval(selector, (tiles, eras, pointed) => tiles.map((tile) => {
    const token = eras.find(([key]) => key === tile.dataset.category)?.[2];
    const channel = token ? getComputedStyle(document.documentElement).getPropertyValue(token).trim() : '';
    const rgb = channel.split(/\s+/).join(', ');
    const style = getComputedStyle(tile);
    return {
      key: tile.dataset.category,
      edge: getComputedStyle(tile, '::before').backgroundColor,
      icon: tile.querySelector('.home-path-icon') ? getComputedStyle(tile.querySelector('.home-path-icon')).color : null,
      tint: style.backgroundImage.match(/rgba?\([^)]*\)/)?.[0] ?? style.backgroundImage,
      border: style.borderTopColor,
      moved: style.transform !== 'none',
      expected: channel ? {
        edge: `rgb(${rgb})`,
        tint: `rgba(${rgb}, ${pointed ? 0.19 : 0.13})`,
        border: pointed ? `rgba(${rgb}, 0.68)` : null,
      } : null,
    };
  }), ERA_TILES, hover);
}

export const eraAccents = {
  id: 'era-accents',
  title: 'every Marvel era tile wears its own accent as edge and tint, with no emblem, in every theme',
  async run(page, t) {
    for (const width of [1280, 390]) {
      await open(page, { width });
      await show(page, 'marvel-ages', ERA_SELECTOR);
      const tiles = await page.$$eval(ERA_SELECTOR, (nodes) => nodes.map((node) => ({
        key: node.dataset.category,
        list: node.closest('ul')?.id,
        title: node.querySelector('.home-path-title')?.textContent.trim(),
        href: node.getAttribute('href'),
      })));
      t.check(`${width}px: the eleven era tiles keep their order, lists, names and links`,
        JSON.stringify(tiles) === JSON.stringify(ERAS.map(({ key, parent, heading, route }) => ({
          key,
          list: parent === null ? 'marvel-ages-earlier-list' : 'marvel-ages-modern-list',
          title: heading,
          href: formatRoute({ view: route }),
        }))), JSON.stringify(tiles));
      for (const name of ['dark', 'light']) {
        await theme(page, name);
        const rest = await painted(page, ERA_SELECTOR);
        t.check(`${width}px ${name}: each era tile draws its edge and tint from its own era's channel and shows no emblem`,
          rest.length === ERAS.length && rest.every(({ edge, icon, tint, expected }) => expected
            && edge === expected.edge && icon === null && tint === expected.tint),
          JSON.stringify(rest));
        t.check(`${width}px ${name}: the eleven era tiles show eleven different accents`,
          new Set(rest.map(({ edge }) => edge)).size === ERAS.length, JSON.stringify(rest.map(({ key, edge }) => [key, edge])));
        const pointed = [];
        for (const { key } of rest) {
          const tile = `${ERA_SELECTOR}[data-category="${key}"]`;
          await point(page, tile);
          pointed.push({ ...(await painted(page, tile, true))[0], pointed: await page.$eval(tile, (node) => node.matches(':hover')) });
        }
        await page.mouse.move(0, 0);
        t.check(`${width}px ${name}: pointing at an era tile deepens its own tint and borders it in its own accent without a lift`,
          pointed.every(({ tint, border, moved, expected, pointed: hovered }) => hovered && expected
            && tint === expected.tint && border === expected.border && !moved),
          JSON.stringify(pointed));
        const dates = await tileContrast(page, ERA_SELECTOR, { hover: true, parts: PERIOD_TILE_PARTS });
        const low = dates.filter((row) => row.ratio < row.floor || !row.pointed);
        t.check(`${width}px ${name}: every era's dates clear 4.5:1 against the painted wash they sit on, pointed at`,
          dates.length === ERAS.length && low.length === 0,
          JSON.stringify(dates.map(({ key, ratio, background, pointed: hovered }) => [key, Number(ratio.toFixed(2)), background, hovered])));
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
      t.check(`${width}px: Marvel Ages does not scroll sideways`, !overflow);
    }

    await open(page, { width: 1280 });
    await show(page, 'age-modern', '#age-modern-category-list .home-path');
    for (const name of ['dark', 'light']) {
      await theme(page, name);
      const modern = await painted(page, '#age-modern-category-list .home-path');
      t.check(`${name}: Modern Age draws each period in the accent it wears on Marvel Ages`,
        modern.length === ERAS.filter(({ parent }) => parent === 'modern').length
        && modern.every(({ edge, icon, tint, expected }) => expected && edge === expected.edge && icon === null
          && tint === expected.tint), JSON.stringify(modern));
    }

    await open(page, { width: 1280, forced: true });
    await show(page, 'marvel-ages', ERA_SELECTOR);
    const forced = await painted(page, ERA_SELECTOR);
    t.check('forced colors give every era tile one system color for its edge, with no emblem and no tint',
      forced.length === ERAS.length && new Set(forced.map(({ edge }) => edge)).size === 1
      && forced.every(({ icon }) => icon === null)
      && forced.every(({ tint }) => tint.split(',').every((layer) => layer.trim() === 'none')),
      JSON.stringify(forced.map(({ key, edge, icon, tint }) => ({ key, edge, icon, tint }))));
    await open(page, { width: 1280 });
  },
};

// Hover is the wash at its strongest, deepest and furthest reaching, so a line that clears 4.5:1 there
// clears it at rest. 620px is the widest a tile gets in the single column, where the wash's diagonal
// is longest, and before #875 capped the wash it took the count on five of Home's six cards below the
// floor in the dark theme.
export const categoryWashContrast = {
  id: 'category-wash-contrast',
  title: 'no category tile\'s hover wash takes its eyebrow or count below 4.5:1',
  async run(page, t) {
    for (const [width, root] of [[1280, 100], [760, 100], [620, 100], [390, 100], [1280, 200], [760, 200], [390, 200], [1440, 100], [1024, 100]]) {
      await open(page, { width, root });
      const compactDesktop = width === 1440 || width === 1024;
      for (const [view, selector] of compactDesktop ? VIEWS.slice(0, 1) : VIEWS) {
        await show(page, view, selector);
        for (const name of ['dark', 'light']) {
          await theme(page, name);
          const tiles = selector === '#view-home .home-path' ? HOME_TILE_PARTS : PERIOD_TILE_PARTS;
          const rows = await tileContrast(page, selector, {
            hover: true, parts: compactDesktop ? [...tiles, ['title', '.home-path-title', 4.5]] : tiles.filter(([part]) => part !== 'icon'),
          });
          const low = rows.filter((row) => row.ratio < row.floor || !row.pointed);
          t.check(`${view} ${name} ${width}px at ${root}% text: ${compactDesktop ? 'all card text and icons clear their contrast floors' : 'every eyebrow and count clears 4.5:1'} on the hover wash`,
            rows.length > 0 && low.length === 0,
            JSON.stringify(low.map(({ key, part, ratio, background, pointed }) => [key, part, Number(ratio.toFixed(2)), background, pointed])));
        }
      }
    }
    await open(page, { width: 1280 });
  },
};

// What each Home category card's own page paints in its header, beside the channel the card wears.
// The cards are read first and their links followed, so a card added later is held to the same rule.
async function pageHeaders(page) {
  await show(page, 'home', '#view-home .home-path');
  const cards = await page.$$eval('#view-home .home-path', (nodes) => nodes.map((card) => ({
    key: card.dataset.category,
    href: card.getAttribute('href'),
    channel: getComputedStyle(card).getPropertyValue('--home-path-line').trim().split(/\s+/).join(', '),
  })));
  const rows = [];
  for (const card of cards) {
    const view = `view-${card.href.replace(/^#\//, '')}`;
    await page.evaluate((href) => { location.hash = href; }, card.href);
    await page.waitForFunction((id) => document.getElementById(id)?.hidden === false, { timeout: 15000 }, view);
    rows.push({ ...card, view, ...(await page.evaluate((id) => {
      const head = document.querySelector(`#${id} > .head`);
      const edge = getComputedStyle(head, '::before');
      return {
        edge: edge.content === 'none' ? 'none' : edge.backgroundColor,
        edgeHeight: edge.height,
        wash: getComputedStyle(head).backgroundImage,
        tint: getComputedStyle(head).backgroundColor,
        width: Math.round(head.getBoundingClientRect().width),
        title: getComputedStyle(head.querySelector('h1')).color,
        text: getComputedStyle(document.body).color,
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    }, view)) });
  }
  return rows;
}

export const categoryPageHeaders = {
  id: 'category-page-headers',
  title: 'every Home category page, Critic\'s Picks, Universes and Creators included, wears its card\'s color as a top bar over a soft wash',
  async run(page, t) {
    for (const width of [1280, 390]) {
      await open(page, { width });
      for (const name of ['dark', 'light']) {
        await theme(page, name);
        const rows = await pageHeaders(page);
        const keys = rows.map(({ key }) => key);
        t.check(`${width}px ${name}: Critic's Picks, Universes and Creators are among the Home category pages checked`,
          rows.length === 9 && keys.includes('critics-picks') && keys.includes('universes') && keys.includes('creators'), JSON.stringify(keys));
        // The wash is one flat tint of the card's color across the header, not a diagonal fade from
        // its corner, which left a smudge behind the start of the title.
        const wrong = rows.filter(({ channel, edge, edgeHeight, wash, tint }) => !channel
          || edge !== `rgb(${channel})` || edgeHeight !== '4px' || wash !== 'none' || tint !== `rgba(${channel}, 0.06)`);
        t.check(`${width}px ${name}: each category page draws its top bar and wash from its own card's color`,
          wrong.length === 0, JSON.stringify(wrong));
        // Five category pages are browsing grids that stop at Home's 72rem, and their headers fill that
        // span (owner, 2026-12-29); the other four keep the reading column. Within each group the bar
        // keeps one length, and on a phone every header is the same width.
        const browsing = new Set(['view-genres', 'view-marvel-ages', 'view-marvel-on-screen', 'view-creators', 'view-universes']);
        const groups = [rows.filter(({ view: id }) => browsing.has(id)), rows.filter(({ view: id }) => !browsing.has(id))];
        t.check(`${width}px ${name}: the category page headers share one width within each group`,
          groups[0].length === 5 && groups.every((group) => new Set(group.map(({ width: w }) => w)).size === 1)
          && (width > 1200 ? groups[0][0].width > groups[1][0].width : groups[0][0].width === groups[1][0].width),
          JSON.stringify(rows.map(({ key, width: w }) => [key, w])));
        t.check(`${width}px ${name}: the nine category pages show nine different top bars`,
          new Set(rows.map(({ edge }) => edge)).size === rows.length, JSON.stringify(rows.map(({ key, edge }) => [key, edge])));
        t.check(`${width}px ${name}: every category page title keeps the text color`,
          rows.every(({ title, text }) => title === text), JSON.stringify(rows.map(({ key, title, text }) => [key, title, text])));
        t.check(`${width}px ${name}: no category page scrolls sideways`,
          rows.every(({ overflow }) => !overflow), JSON.stringify(rows.filter(({ overflow }) => overflow).map(({ key }) => key)));
      }
    }

    await open(page, { width: 1280, forced: true });
    const forced = await pageHeaders(page);
    t.check('forced colors give every category page header one system color for its top bar and no wash',
      forced.length === 9 && new Set(forced.map(({ edge }) => edge)).size === 1 && forced[0].edge !== 'none'
      && forced.every(({ wash }) => wash === 'none'),
      JSON.stringify(forced.map(({ key, edge, wash }) => ({ key, edge, wash }))));
    // Forced colors repaint every background with the system color before it can be read, so the
    // tint would look absent whether or not the stylesheet removes it. Opting the headers out of that
    // repaint exposes the author's forced-colors rule, which must leave no tint at all. The opt-out is
    // set on each header's own style, because the app's content security policy blocks an injected
    // style element: that one never applied, and the check read the system Canvas color at alpha 0,
    // which matched the expected string only where the default color scheme was dark. CI read
    // rgba(255, 255, 255, 0) on 2026-12-30 (WACK 52798114216) and failed a stylesheet that was right.
    const optedOut = await page.$$eval('[id^="view-"] > .head', (heads) => heads.map((head) => {
      head.style.setProperty('forced-color-adjust', 'none', 'important');
      return getComputedStyle(head).forcedColorAdjust;
    }));
    t.check('forced colors: every category header can be opted out of the system repaint for reading',
      optedOut.length >= 9 && optedOut.every((value) => value === 'none'), JSON.stringify(optedOut));
    const authored = await pageHeaders(page);
    const alpha = (color) => {
      if (color === 'transparent') return 0;
      const parts = /^rgba?\(([^)]*)\)$/.exec(color)?.[1].split(/[\s,/]+/).filter(Boolean);
      return parts?.length === 4 ? Number(parts[3]) : parts?.length === 3 ? 1 : NaN;
    };
    t.check('forced colors: the stylesheet itself removes each category header\'s tint',
      authored.length === 9 && authored.every(({ tint }) => alpha(tint) === 0),
      JSON.stringify(authored.map(({ key, tint }) => [key, tint])));
    await open(page, { width: 1280 });
  },
};

// Each script is handed to the page as source text, so it carries its rules inside it: a closure over a
// variable here would arrive in the page without that variable. It also runs on the blank page every
// scenario here opens from, which has no stylesheet to change.
export const categoryAccentMutations = [
  {
    id: 'era-accents-shared', breaks: 'era-accents',
    why: 'every era tile falls back to the one purple accent all of them used to share',
    script: () => {
      addEventListener('load', () => {
        const sheet = [...document.styleSheets].find((entry) => entry.href?.endsWith('styles.css'));
        if (!sheet) return;
        sheet.insertRule('.marvel-ages-group .home-path, #age-modern-category-list .home-path { --home-path-line: var(--accent-line) !important; }', sheet.cssRules.length);
      });
    },
  },
  {
    id: 'era-metals-swapped', breaks: 'era-accents',
    why: 'the Golden Age and Silver Age tiles wear each other\'s metal',
    script: () => {
      addEventListener('load', () => {
        const sheet = [...document.styleSheets].find((entry) => entry.href?.endsWith('styles.css'));
        if (!sheet) return;
        sheet.insertRule('.home-path[data-category="golden"] { --home-path-line: var(--silver-line) !important; }', sheet.cssRules.length);
        sheet.insertRule('.home-path[data-category="silver"] { --home-path-line: var(--gold-line) !important; }', sheet.cssRules.length);
      });
    },
  },
  {
    id: 'category-wash-uncapped', breaks: 'category-wash-contrast',
    why: 'the wash fades over a share of each tile\'s diagonal again, so on a wide tile it reaches the count',
    script: () => {
      addEventListener('load', () => {
        const sheet = [...document.styleSheets].find((entry) => entry.href?.endsWith('styles.css'));
        if (!sheet) return;
        sheet.insertRule('.home-path { background: linear-gradient(145deg, rgb(var(--home-path-line) / 13%), transparent 62%), var(--card); }', sheet.cssRules.length);
        sheet.insertRule('.home-path:hover { background: linear-gradient(145deg, rgb(var(--home-path-line) / 19%), transparent 68%), var(--card-2); }', sheet.cssRules.length);
      });
    },
  },
  {
    id: 'category-page-headers-swapped', breaks: 'category-page-headers',
    why: 'the Universes and Creators pages wear each other\'s card color',
    script: () => {
      addEventListener('load', () => {
        const sheet = [...document.styleSheets].find((entry) => entry.href?.endsWith('styles.css'));
        if (!sheet) return;
        sheet.insertRule('#view-universes { --page-line: var(--cyan-line) !important; }', sheet.cssRules.length);
        sheet.insertRule('#view-creators { --page-line: var(--copper-line) !important; }', sheet.cssRules.length);
      });
    },
  },
];
