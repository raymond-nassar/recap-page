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
