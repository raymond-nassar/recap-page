// The owner-approved third visual review, item by item, in a real browser. Each scenario measures the
// layout the review approved and reuses the second review's blank, offline page set-up. Runs on the
// ephemeral port.
import { readFileSync } from 'node:fs';
import { prepare, restore } from './browser-second-review.mjs';
import { createEmptyState, createList, addIssuesToList, markRead } from '../src/js/lib/model.js';

// The harness serves a small fixture catalog by default, so the real one is handed over explicitly.
const actualCatalog = JSON.parse(readFileSync(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));

const frames = (page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

// Item 2. The browse pages, the Modern Timeline and Character spotlights share the guide cards' phone
// layout: the title sits beside the cover when 12rem and 12em remain, the stack returns at double
// text, and Critic's Picks no longer stacks a centered cover on the desktop.
export const thirdReviewCovers = {
  id: 'third-review-covers',
  title: 'Browse, timeline and spotlight cards set the title beside the cover on a phone when there is room',
  async run(page, t) {
    try {
      const routes = [
        ['genres', '#genres-results'], ['age-bronze', '#age-bronze-results'],
        ['marvel-on-screen', '#marvel-on-screen-results'], ['critics-picks', '#critics-picks-results'],
        ['catalog', '#catalog-results'], ['spotlights', '#spotlights-results'],
      ];
      for (const [route, list] of routes) {
        for (const [width, theme] of [[393, 'light'], [393, 'dark'], [393, 'forced'], [1280, 'light']]) {
          if (theme !== 'light' && !['genres', 'catalog'].includes(route)) continue;
          const done = await prepare(page, { width, theme, route, catalog: actualCatalog });
          const card = `#view-${route}:not([hidden]) ${list} .catalog-card:not(.placement-card)`;
          await page.waitForSelector(`${card} .catalog-card-title`, { timeout: 15000 });
          await page.evaluate(() => document.fonts.ready);
          const measure = () => page.evaluate((selector) => {
            const rect = (node) => { if (!node) return null; const r = node.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
            const node = document.querySelector(selector);
            return {
              card: rect(node), art: rect(node.querySelector('.ocard-art')), title: rect(node.querySelector('.catalog-card-title')),
              button: rect(node.querySelector('.catalog-card-preview')),
              actionsBelow: node.querySelector('.catalog-card-actions').getBoundingClientRect().top
                >= node.querySelector('.catalog-card-main').getBoundingClientRect().bottom - 1,
              overflow: document.documentElement.scrollWidth - innerWidth,
            };
          }, card);
          const m = await measure();
          const label = `${route} ${width}px ${theme}`;
          const beside = (x) => x.title.left >= x.art.right && x.title.top < x.art.bottom;
          t.check(`${label}: the first card's title sits beside its cover, with its actions below`,
            beside(m) && m.actionsBelow, JSON.stringify(m));
          if (width === 393) {
            t.check(`${label}: the title button is at least 44px tall`, m.button.height >= 44, JSON.stringify(m.button));
            await page.evaluate(() => { document.body.style.fontSize = '200%'; });
            await frames(page);
            const large = await measure();
            t.check(`${label}: at double text the title moves below the cover`, large.title.top >= large.art.bottom, JSON.stringify(large));
            t.check(`${label}: at double text nothing scrolls sideways`, large.overflow <= 0, String(large.overflow));
          }
          t.check(`${label}: nothing scrolls sideways`, m.overflow <= 0, String(m.overflow));
          await done();
        }
      }
    } finally {
      await restore(page);
    }
  },
};

// Item 3. On a phone each timeline node sits centered on the rail and on its own line, clear of the
// period name and the year beside it, with no stub running into the year. The first period, the
// first Modern Timeline family and an empty year are each checked.
export const thirdReviewTimeline = {
  id: 'third-review-timeline',
  title: 'Timeline nodes on a phone sit on the rail, centered on their line and clear of their text',
  async run(page, t) {
    try {
      for (const [route, list] of [['age-bronze', '#age-bronze-results'], ['catalog', '#catalog-results']]) {
        for (const [width, theme] of [[393, 'light'], [393, 'dark'], [393, 'forced'], [360, 'light']]) {
          const done = await prepare(page, { width, theme, route, catalog: actualCatalog });
          const root = `#view-${route}:not([hidden]) ${list}`;
          await page.waitForSelector(`${root} .timeline-year-marker`, { timeout: 15000 });
          await page.evaluate(() => document.fonts.ready);
          const m = await page.evaluate((selector) => {
            const flow = document.querySelector(`${selector} .timeline-flow`);
            const rail = getComputedStyle(flow, '::before');
            const railX = flow.getBoundingClientRect().left + parseFloat(rail.left) + parseFloat(rail.width) / 2;
            const dot = (host, text) => {
              const b = host.getBoundingClientRect(), s = getComputedStyle(host, '::after');
              const w = parseFloat(s.width) + parseFloat(s.borderLeftWidth) + parseFloat(s.borderRightWidth);
              const h = parseFloat(s.height) + parseFloat(s.borderTopWidth) + parseFloat(s.borderBottomWidth);
              const left = b.left + parseFloat(s.left), top = b.top + parseFloat(s.top);
              const r = text.getBoundingClientRect();
              return { center: left + w / 2, right: left + w, middle: top + h / 2,
                textLeft: r.left, textMiddle: r.top + r.height / 2,
                stem: getComputedStyle(host, '::before').display };
            };
            const out = { railX, items: [] };
            const era = flow.querySelector('.timeline-era:has(> .timeline-era-head)');
            if (era) {
              const title = era.querySelector('.timeline-era-head .shelf-section-title');
              const range = document.createRange(); range.selectNodeContents(title);
              out.items.push({ kind: 'period', ...dot(era.querySelector('.timeline-era-node'), { getBoundingClientRect: () => range.getClientRects()[0] }) });
            }
            const year = flow.querySelector('.timeline-year-marker:not(.is-empty)');
            out.items.push({ kind: 'year', ...dot(year, year.querySelector('.timeline-year-label')) });
            const empty = flow.querySelector('.timeline-year-marker.is-empty');
            if (empty) {
              const range = document.createRange(); range.selectNodeContents(empty);
              out.items.push({ kind: 'empty year', ...dot(empty, { getBoundingClientRect: () => range.getClientRects()[0] }) });
            }
            const family = flow.querySelector('.timeline-family-era');
            if (family) {
              const row = family.closest('.timeline-year-row');
              const marker = row.querySelector('.timeline-year-marker');
              out.items.push({ kind: 'family year', ...dot(marker, marker.firstElementChild ?? marker) });
              out.familyLeft = family.getBoundingClientRect().left;
            }
            out.overflow = document.documentElement.scrollWidth - innerWidth;
            return out;
          }, root);
          const label = `${route} ${width}px ${theme}`;
          t.check(`${label}: an empty year and a period or family are both measured`,
            m.items.some((x) => x.kind === 'empty year') && m.items.some((x) => x.kind === 'period' || x.kind === 'family year'),
            JSON.stringify(m.items.map((x) => x.kind)));
          for (const item of m.items) {
            t.check(`${label}: the ${item.kind} node is centered on the rail`, Math.abs(item.center - m.railX) <= 1.5, JSON.stringify({ rail: m.railX, ...item }));
            t.check(`${label}: the ${item.kind} node is centered on its line`, Math.abs(item.middle - item.textMiddle) <= 2, JSON.stringify(item));
            t.check(`${label}: the ${item.kind} node keeps at least 8px from its text`, item.textLeft - item.right >= 8, JSON.stringify(item));
            if (item.kind !== 'period') t.check(`${label}: no stub runs from the ${item.kind} node into its text`, item.stem === 'none', item.stem);
          }
          t.check(`${label}: nothing scrolls sideways`, m.overflow <= 0, String(m.overflow));
          await done();
        }
      }
    } finally {
      await restore(page);
    }
  },
};

// A small saved library: two hand-built lists, one partly read, so Home and Library show saved-list
// cards, Everything read has entries and Added by hand is populated.
export function libraryState({ lists = 2 } = {}) {
  let state = createEmptyState();
  let issueId = 930100;
  for (let n = 1; n <= lists; n += 1) {
    const id = `third-${n}`;
    state = createList(state, { id, name: `Third review list ${n}` });
    const issues = Array.from({ length: 4 }, (_, index) => ({
      issueId: ++issueId, title: `Third review series ${n} #${index + 1}`, number: String(index + 1),
      seriesName: `Third review series ${n}`, seriesId: 9300 + n, source: 'manual',
    }));
    state = addIssuesToList(state, id, issues).state;
    if (n === 1) for (const issue of issues.slice(0, 2)) state = markRead(state, issue.issueId, true, 1000 + issue.issueId);
  }
  return state;
}

// Item 4. On a wide screen the five browsing pages stop at Home's 72rem and their tinted header fills
// that span with its 16px bleed, Your Reading Lists ends on Home's shared edge, and the three category
// pages that read as a column are unchanged.
export const thirdReviewWidths = {
  id: 'third-review-widths',
  title: 'Browsing pages and Your Reading Lists stop at Home\'s 72rem, with the header across the same span',
  async run(page, t) {
    try {
      const cap = 72 * 16;
      for (const route of ['genres', 'marvel-ages', 'marvel-on-screen', 'creators', 'universes', 'catalog', 'spotlights']) {
        const done = await prepare(page, { width: 1600, route, catalog: actualCatalog });
        await page.waitForFunction((id) => document.getElementById(id)?.hidden === false, { timeout: 15000 }, `view-${route}`);
        const m = await page.evaluate((id) => {
          const view = document.getElementById(id).getBoundingClientRect();
          const head = document.querySelector(`#${id} > .head`).getBoundingClientRect();
          return { view: [view.left, view.right, view.width], head: [head.left, head.right] };
        }, `view-${route}`);
        if (['catalog', 'spotlights'].includes(route)) {
          t.check(`${route}: the reading-column page keeps its 876px column`, Math.round(m.view[2]) === 876, JSON.stringify(m));
        } else {
          t.check(`${route}: the browsing area stops at 72rem`, Math.round(m.view[2]) === cap, JSON.stringify(m));
          t.check(`${route}: the header bleeds 16px past the browsing area on each side`,
            Math.round(m.view[0] - m.head[0]) === 16 && Math.round(m.head[1] - m.view[1]) === 16, JSON.stringify(m));
        }
        await done();
      }
      const done = await prepare(page, { width: 1600, route: 'home', state: libraryState(), catalog: actualCatalog });
      await page.waitForSelector('#home-yours:not([hidden]) #home-yours-list > li', { timeout: 15000 });
      const home = await page.evaluate(() => ({
        yours: document.getElementById('home-yours').getBoundingClientRect().right,
        categories: document.querySelector('#view-home .home-categories').getBoundingClientRect().right,
      }));
      t.check('Home: Your Reading Lists ends on the same edge as the categories', Math.abs(home.yours - home.categories) <= 1, JSON.stringify(home));
      await done();
    } finally {
      await restore(page);
    }
  },
};

// Item 5. On a phone Everything read and Added by hand show their counts as one bordered tally with
// the figure first, the "In" before a comic's lists sits level with its links, and at doubled text
// the saved-list count on Home and Library wraps rather than squeezing its heading.
export const thirdReviewLibrary = {
  id: 'third-review-library',
  title: 'Library pages share one compact tally on a phone, and their headings wrap at doubled text',
  async run(page, t) {
    try {
      for (const theme of ['light', 'dark', 'forced']) {
        for (const route of ['library-read', 'library-manual']) {
          const done = await prepare(page, { width: 393, theme, route, state: libraryState() });
          await page.waitForSelector(`#view-${route}:not([hidden]) .sumbar`, { timeout: 15000 });
          const m = await page.evaluate((id) => {
            const box = (n) => n.getBoundingClientRect();
            const bar = document.querySelector(`#${id} .sumbar`);
            const cells = [...bar.querySelectorAll('.sumcell')].map((cell) => {
              const fig = box(cell.querySelector('.sumfig')), lab = box(cell.querySelector('.sumlab'));
              return { figureFirst: fig.right <= lab.left + 1 && fig.top < lab.bottom && lab.top < fig.bottom,
                border: getComputedStyle(cell).borderTopStyle, height: box(cell).height };
            });
            const links = document.querySelector(`#${id} .library-list-links`);
            const text = (n) => { const r = document.createRange(); r.selectNodeContents(n); return r.getClientRects()[0]; };
            const prefix = links && text(links.querySelector('span')), link = links && text(links.querySelector('a'));
            return { bar: box(bar).height, barBorder: getComputedStyle(bar).borderTopStyle, cells,
              inOffset: links ? Math.abs((prefix.top + prefix.height / 2) - (link.top + link.height / 2)) : null };
          }, `view-${route}`);
          const label = `${route} 393px ${theme}`;
          t.check(`${label}: the counts are one bordered group of three rows, not three cards`,
            m.barBorder === 'solid' && m.cells.length === 3 && m.cells.every((cell) => cell.border === 'none') && m.bar <= 130,
            JSON.stringify(m));
          t.check(`${label}: each figure comes first on its row`, m.cells.every((cell) => cell.figureFirst), JSON.stringify(m.cells));
          t.check(`${label}: "In" sits level with the list link beside it`, m.inOffset !== null && m.inOffset <= 2, String(m.inOffset));
          await done();
        }
      }
      for (const route of ['home', 'library']) {
        const done = await prepare(page, { width: 360, route, state: libraryState() });
        const section = route === 'home' ? '#home-yours' : '#library-yours';
        await page.waitForSelector(`${section}:not([hidden]) .yours > li`, { timeout: 15000 });
        await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
        await frames(page);
        const m = await page.evaluate((selector) => {
          const head = document.querySelector(`${selector} > .sec-h`);
          const h2 = head.querySelector('h2').getBoundingClientRect(), count = head.querySelector('span');
          const words = document.createRange();
          words.selectNodeContents(head.querySelector('h2'));
          const lines = new Set([...words.getClientRects()].map((rect) => Math.round(rect.top))).size;
          return { wraps: getComputedStyle(head).flexWrap, h2: [h2.width, h2.right], head: head.getBoundingClientRect().right, lines,
            count: count ? count.getBoundingClientRect().top >= h2.bottom - 1 : null, overflow: document.documentElement.scrollWidth - innerWidth };
        }, section);
        // Home's count is short enough to sit beside an unbroken heading, which is not a squeeze.
        t.check(`${route} 360px doubled text: the saved-list heading wraps its count instead of squeezing`,
          m.wraps === 'wrap' && m.h2[1] <= m.head + 1 && (m.count !== false || m.lines === 1) && m.overflow <= 0, JSON.stringify(m));
        await done();
      }
    } finally {
      await restore(page);
    }
  },
};

// Items 6 and 7. Completed's pills clear the empty message by 12px, and they and the library-link
// pills are 44px targets; MCU Prep's sort fills its row when it stacks under the search; and Search
// comics, Find a series and Browse a creator drop the extra panel around their one form.
export const thirdReviewControls = {
  id: 'third-review-controls',
  title: 'Filter pills keep 44px targets and their gap, MCU Prep sort fills its row, single searches drop the panel',
  async run(page, t) {
    try {
      for (const theme of ['light', 'dark', 'forced']) {
        let done = await prepare(page, { width: 393, theme, route: 'completed' });
        await page.waitForSelector('#view-completed:not([hidden]) #completed-empty:not([hidden])', { timeout: 15000 });
        const completed = await page.evaluate(() => ({
          pills: [...document.querySelectorAll('#view-completed .completion-filters .fp > span')].map((n) => n.getBoundingClientRect().height),
          gap: document.getElementById('completed-empty').getBoundingClientRect().top
            - document.querySelector('#view-completed .completion-filters').getBoundingClientRect().bottom,
        }));
        t.check(`completed 393px ${theme}: each pill is at least 44px tall`, completed.pills.length > 0 && completed.pills.every((h) => h >= 44), JSON.stringify(completed));
        t.check(`completed 393px ${theme}: the pills sit at least 12px above the empty message`, completed.gap >= 12, JSON.stringify(completed));
        await done();

        done = await prepare(page, { width: 393, theme, route: 'catalog', catalog: actualCatalog });
        await page.waitForSelector('#catalog-links .fp > span', { timeout: 15000 });
        const links = await page.$$eval('#catalog-links .fp > span', (nodes) => nodes.map((n) => n.getBoundingClientRect().height).filter((h) => h > 0));
        t.check(`library links 393px ${theme}: each pill is at least 44px tall`, links.every((h) => h >= 44), JSON.stringify(links));
        await done();
      }

      let done = await prepare(page, { width: 393, route: 'marvel-on-screen', catalog: actualCatalog });
      await page.waitForSelector('#view-marvel-on-screen:not([hidden]) .mcu-prep-sort', { timeout: 15000 });
      const mcu = await page.evaluate(() => {
        const box = (s) => document.querySelector(`#view-marvel-on-screen ${s}`).getBoundingClientRect();
        return { sort: box('.mcu-prep-sort').width, search: box('.mcu-prep-search').width, row: box('.mcu-prep-controls').width };
      });
      t.check('MCU Prep 393px: the stacked sort fills its row like the search', Math.abs(mcu.sort - mcu.row) <= 1 && Math.abs(mcu.search - mcu.row) <= 1, JSON.stringify(mcu));
      await done();
      done = await prepare(page, { width: 1280, route: 'marvel-on-screen', catalog: actualCatalog });
      await page.waitForSelector('#view-marvel-on-screen:not([hidden]) .mcu-prep-sort', { timeout: 15000 });
      const wide = await page.evaluate(() => document.querySelector('#view-marvel-on-screen .mcu-prep-sort').getBoundingClientRect().width);
      t.check('MCU Prep 1280px: beside the search the sort keeps its 15rem', Math.abs(wide - 240) <= 2, String(wide));
      await done();

      for (const [route, form] of [['add-search', '#view-add-search > .search-page'], ['add-series', '#sec-series'], ['add-creator', '#sec-creator']]) {
        done = await prepare(page, { width: 393, route });
        await page.waitForFunction((id, selector) => document.getElementById(id)?.hidden === false && document.querySelector(selector), { timeout: 15000 }, `view-${route}`, form);
        const m = await page.evaluate((selector) => {
          const s = getComputedStyle(document.querySelector(selector));
          return { border: s.borderTopStyle, padding: s.paddingLeft, background: s.backgroundColor };
        }, form);
        t.check(`${route} 393px: the single search form sits on the page without its own panel`,
          m.border === 'none' && m.padding === '0px' && m.background === 'rgba(0, 0, 0, 0)', JSON.stringify(m));
        await done();
      }
    } finally {
      await restore(page);
    }
  },
};

// B2. On Critic's Picks every card is a pick, so its badge is hidden there, with no empty badge row
// left behind; another page still names a critic's pick.
export const thirdReviewCriticBadge = {
  id: 'third-review-critic-badge',
  title: 'Critic\'s Picks hides the badge every card would repeat, and other pages keep it',
  async run(page, t) {
    try {
      for (const [width, theme] of [[393, 'light'], [393, 'forced'], [1280, 'dark']]) {
        let done = await prepare(page, { width, theme, route: 'critics-picks', catalog: actualCatalog });
        await page.waitForSelector('#view-critics-picks:not([hidden]) #critics-picks-results .catalog-card-title', { timeout: 15000 });
        const picks = await page.evaluate(() => {
          const cards = [...document.querySelectorAll('#critics-picks-results .catalog-card')];
          const shown = (n) => n.getClientRects().length > 0;
          return { cards: cards.length, badges: cards.filter((c) => [...c.querySelectorAll('.critic-badge')].some(shown)).length,
            emptyRows: cards.filter((c) => [...c.querySelectorAll('.catalog-card-badges')].some((row) => shown(row) && ![...row.children].some(shown))).length };
        });
        t.check(`critics-picks ${width}px ${theme}: no card shows the Critic's pick badge or an empty badge row`,
          picks.cards > 0 && picks.badges === 0 && picks.emptyRows === 0, JSON.stringify(picks));
        await done();
        done = await prepare(page, { width, theme, route: 'genres', catalog: actualCatalog });
        await page.waitForSelector('#view-genres:not([hidden]) #genres-results .catalog-card-title', { timeout: 15000 });
        const elsewhere = await page.evaluate(() => [...document.querySelectorAll('#genres-results .critic-badge')].filter((n) => n.getClientRects().length > 0).length);
        t.check(`genres ${width}px ${theme}: a critic's pick still says so`, elsewhere > 0, String(elsewhere));
        await done();
      }
    } finally {
      await restore(page);
    }
  },
};
