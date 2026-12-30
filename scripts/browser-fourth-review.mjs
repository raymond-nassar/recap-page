// The fourth visual review, consistency with a full library, item by item in a real browser. The
// layout items were approved by the coordinator and the wording items by the owner on 2026-12-29.
// Each scenario reuses the second review's blank, offline page set-up and runs on the ephemeral port.
import { prepare, restore } from './browser-second-review.mjs';
import { libraryState } from './browser-third-review.mjs';
import { readFileSync } from 'node:fs';

// The harness serves a small fixture catalog by default, so the real one is handed over explicitly.
const actualCatalog = JSON.parse(readFileSync(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));

const frames = (page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

// C3, C4, C6 and C7. Character spotlights' three dropdowns start and end together on a phone; the
// secondary disclosures, settings switches and history tools are as easy to hit as the actions
// beside them; cloud backup's buttons clear the open list of backups; and a series or creator
// result count keeps its information button beside it.
export const fourthReviewControls = {
  id: 'fourth-review-controls',
  title: 'Spotlight dropdowns line up, secondary controls reach the target, cloud actions clear the list, the result info button stays beside its count',
  async run(page, t) {
    try {
      for (const theme of ['light', 'dark', 'forced']) {
        const done = await prepare(page, { width: 393, theme, route: 'spotlights', catalog: actualCatalog });
        await page.waitForFunction(() => [...document.querySelectorAll('#view-spotlights .filter-select')]
          .filter((n) => n.getClientRects().length).length === 3, { timeout: 15000 });
        const measure = () => page.evaluate(() => ({
          selects: [...document.querySelectorAll('#view-spotlights .filter-select')].filter((n) => n.getClientRects().length).map((n) => {
            const s = n.querySelector('select').getBoundingClientRect();
            const caption = n.querySelector(':scope > :not(select)').getBoundingClientRect();
            return { left: Math.round(s.left), right: Math.round(s.right), height: s.height, captionRight: caption.right };
          }),
          overflow: document.documentElement.scrollWidth - innerWidth,
        }));
        const m = await measure();
        t.check(`spotlights 393px ${theme}: the three dropdowns start and end together and stay 44px tall`,
          new Set(m.selects.map((s) => s.left)).size === 1 && new Set(m.selects.map((s) => s.right)).size === 1
          && m.selects.every((s) => s.height >= 44), JSON.stringify(m));
        await page.evaluate(() => { document.body.style.fontSize = '200%'; });
        await frames(page);
        const large = await measure();
        t.check(`spotlights 393px ${theme} doubled text: each caption still fits before its dropdown and nothing scrolls sideways`,
          large.selects.every((s) => s.captionRight <= s.left + 1) && large.overflow <= 0, JSON.stringify(large));
        await done();
      }

      let done = await prepare(page, { width: 393, route: 'progress', state: libraryState() });
      await page.waitForSelector('#view-progress:not([hidden]) #progress-method > summary', { timeout: 15000 });
      const summaries = await page.evaluate(() => ({
        progress: document.querySelector('#progress-method > summary').getBoundingClientRect().height,
        order: parseFloat(getComputedStyle(document.querySelector('#order-desc > summary')).minHeight),
        preview: parseFloat(getComputedStyle(document.querySelector('#preview-about > summary')).minHeight),
        history: ['btn-copy-history', 'btn-retry-history'].map((id) => parseFloat(getComputedStyle(document.getElementById(id)).minHeight)),
      }));
      t.check('How counts work, both About this list summaries are 48px boxes', summaries.progress >= 48 && summaries.order >= 48 && summaries.preview >= 48, JSON.stringify(summaries));
      t.check('the two history troubleshooting buttons keep the 44px target', summaries.history.every((h) => h >= 44), JSON.stringify(summaries));
      await done();

      done = await prepare(page, { width: 393, route: 'data' });
      await page.waitForSelector('#view-data:not([hidden]) .setting-ctl.checkbox', { timeout: 15000 });
      const switches = await page.evaluate(() => [...document.querySelectorAll('#view-data .setting-ctl.checkbox')]
        .filter((n) => n.getClientRects().length).map((n) => ({ label: n.getBoundingClientRect().height, track: n.querySelector('input').getBoundingClientRect().height })));
      t.check('each settings switch label is a 44px target while its track keeps its size',
        switches.length > 0 && switches.every((s) => s.label >= 44 && s.track < 20), JSON.stringify(switches));
      // A simulated account is not part of this pass, so the disclosure is shown directly: only the
      // open state takes the gap.
      const cloud = await page.evaluate(() => {
        const list = document.getElementById('cloud-discovery'), actions = document.getElementById('cloud-backup-actions');
        document.getElementById('cloud-backup').hidden = false; list.hidden = false;
        actions.querySelector('button').hidden = false;
        const gap = () => actions.getBoundingClientRect().top - list.getBoundingClientRect().bottom;
        const closed = gap(); list.open = true; const open = gap();
        return { closed, open };
      });
      t.check('open, the list of cloud backups clears its buttons by 12px; closed, it adds no space',
        Math.round(cloud.open) >= 12 && Math.round(cloud.closed) === 0, JSON.stringify(cloud));
      await done();

      for (const [route, query] of [['add-series', 'Avengers'], ['add-creator', 'Stan']]) {
        const prefix = route.slice(4);
        done = await prepare(page, { width: 393, route });
        await page.waitForSelector(`#view-${route}:not([hidden]) #${prefix}-q`, { timeout: 15000 });
        await page.type(`#${prefix}-q`, query);
        await page.evaluate((id) => document.getElementById(id).requestSubmit(), `form-${prefix}`);
        await page.waitForSelector(`#${prefix}-results > .field-row button`, { timeout: 15000 });
        const row = await page.evaluate((id) => {
          const head = document.querySelector(`#${id} > .field-row`);
          const text = head.querySelector('p').getBoundingClientRect(), info = head.querySelector('button').getBoundingClientRect();
          return { textRight: text.right, textTop: text.top, textBottom: text.bottom, info: [info.left, info.top, info.width, info.height] };
        }, `${prefix}-results`);
        t.check(`${route} 393px: the information button stays beside the result count`,
          row.info[0] >= row.textRight && row.info[1] < row.textBottom && row.info[2] >= 44 && row.info[3] >= 44, JSON.stringify(row));
        await done();
      }
    } finally {
      await restore(page);
    }
  },
};
