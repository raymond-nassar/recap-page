// The owner-approved third visual review, item by item, in a real browser. Each scenario measures the
// layout the review approved and reuses the second review's blank, offline page set-up. Runs on the
// ephemeral port.
import { readFileSync } from 'node:fs';
import { prepare, restore } from './browser-second-review.mjs';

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
