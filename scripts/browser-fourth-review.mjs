// The fourth visual review, consistency with a full library, item by item in a real browser. The
// layout items were approved by the coordinator and the wording items by the owner on 2026-12-29.
// Each scenario reuses the second review's blank, offline page set-up and runs on the ephemeral port.
import { prepare, restore } from './browser-second-review.mjs';
import { libraryState } from './browser-third-review.mjs';
import { LIST_HISTORY_FORMAT, LIST_HISTORY_KEY } from '../src/js/lib/listHistory.js';
import { readFileSync } from 'node:fs';
import { addIssuesToList, createEmptyState, createList, setActive } from '../src/js/lib/model.js';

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

// C5. After Mark read on a phone, the confirmation is one block inset past its mark and Undo starts
// the next line at the notice's edge. On a desktop the sentence and Undo still share a line, and
// Undo still hands focus back to Mark read.
function readState() {
  let state = createList(createEmptyState(), { id: 'fourth-c5', name: 'Fourth review reading list' });
  state = addIssuesToList(state, 'fourth-c5', Array.from({ length: 3 }, (_, index) => ({
    issueId: 940100 + index, number: String(index + 1), seriesName: 'Secret Wars: Battleworld Chronicles', seriesId: 9401, source: 'manual',
    title: `Secret Wars: Battleworld Chronicles of the Last Incursion (2015) #${index + 1}`,
  }))).state;
  return setActive(state, 'fourth-c5');
}

export const fourthReviewUndo = {
  id: 'fourth-review-undo',
  title: 'The read confirmation is one inset block with Undo below it on a phone, unchanged on a desktop',
  async run(page, t) {
    try {
      for (const [width, theme] of [[393, 'light'], [393, 'forced'], [1280, 'light']]) {
        const done = await prepare(page, { width, theme, route: 'read/fourth-c5', state: readState() });
        await page.waitForSelector('#view-read:not([hidden]) #btn-hero-done', { visible: true, timeout: 15000 });
        await page.evaluate(() => document.getElementById('btn-hero-done').click());
        await page.waitForSelector('#done-result button', { visible: true, timeout: 15000 });
        const m = await page.evaluate(() => {
          const note = document.getElementById('done-result');
          const grow = note.querySelector('.grow');
          const button = note.querySelector('button');
          const mark = getComputedStyle(note, '::before');
          const lines = [...grow.getClientRects()].map((r) => Math.round(r.left));
          const box = note.getBoundingClientRect(), text = grow.getBoundingClientRect(), undo = button.getBoundingClientRect();
          const range = document.createRange(); range.selectNodeContents(grow);
          const textLines = [...range.getClientRects()].map((r) => Math.round(r.left));
          return {
            display: getComputedStyle(grow).display, lines, textLines,
            markRight: Math.round(box.left + parseFloat(mark.left) + parseFloat(mark.width)),
            contentLeft: Math.round(box.left + note.clientLeft + parseFloat(getComputedStyle(note).paddingLeft)),
            undo: [Math.round(undo.left), Math.round(undo.top), undo.height], textBottom: Math.round(text.bottom),
            textRight: Math.round(text.right),
          };
        });
        if (width === 393) {
          t.check(`393px ${theme}: every line of the read confirmation starts past its mark`,
            m.display === 'block' && m.textLines.length > 1 && m.textLines.every((left) => left >= m.markRight), JSON.stringify(m));
          t.check(`393px ${theme}: Undo starts its own line at the notice's edge and keeps the 44px target`,
            Math.abs(m.undo[0] - m.contentLeft) <= 1 && m.undo[1] >= m.textBottom && m.undo[2] >= 44, JSON.stringify(m));
        } else {
          t.check('1280px: Undo still follows the sentence on its last line', m.display === 'inline' && m.undo[1] < m.textBottom, JSON.stringify(m));
        }
        await page.evaluate(() => document.querySelector('#done-result button').click());
        await page.waitForFunction(() => document.activeElement?.id === 'btn-hero-done', { timeout: 15000 }).catch(() => {});
        t.check(`${width}px ${theme}: Undo still returns focus to Mark read`,
          await page.evaluate(() => document.activeElement?.id === 'btn-hero-done'));
        await done();
      }
    } finally {
      await restore(page);
    }
  },
};

// C1. From 380px a phone reading-list row puts its title beside the checkbox and cover, with the
// actions across the full width below so the open menu keeps its room; narrower phones stay stacked.
export const fourthReviewRows = {
  id: 'fourth-review-rows',
  title: 'Phone reading-list rows put the title beside the cover from 380px and keep the full-width actions',
  async run(page, t) {
    try {
      for (const [width, theme] of [[393, 'light'], [393, 'dark'], [393, 'forced'], [380, 'light'], [379, 'light'], [700, 'light']]) {
        const done = await prepare(page, { width, theme, route: 'read/fourth-c5', state: readState() });
        await page.waitForSelector('#view-read:not([hidden]) #btn-hero-done', { visible: true, timeout: 15000 });
        await page.evaluate(() => document.querySelector('#full > summary').click());
        await page.waitForSelector('#rows .row', { visible: true, timeout: 15000 });
        await frames(page);
        const measure = () => page.evaluate(() => {
          const row = document.querySelector('#rows .row');
          const box = row.getBoundingClientRect();
          const cover = row.querySelector('.thumb').getBoundingClientRect();
          const info = row.querySelector('.row-info').getBoundingClientRect();
          const actions = row.querySelector('.row-actions').getBoundingClientRect();
          const panel = row.querySelector('.row-actions > .ract')?.getBoundingClientRect();
          const inner = box.width - row.clientLeft * 2 - parseFloat(getComputedStyle(row).paddingLeft) * 2;
          return {
            coverRight: cover.right, coverTop: cover.top, coverBottom: cover.bottom, info: [info.left, info.top, info.bottom],
            actions: [actions.width, actions.top], inner, panel: panel && panel.width, overflow: document.documentElement.scrollWidth - innerWidth,
          };
        });
        const m = await measure();
        const beside = m.info[0] >= m.coverRight && m.info[1] < m.coverBottom;
        if (width >= 380) {
          t.check(`${width}px ${theme}: the title sits beside the cover`, beside, JSON.stringify(m));
        } else {
          t.check(`${width}px: narrower phones keep the title below the cover`, !beside && m.info[1] >= m.coverBottom, JSON.stringify(m));
        }
        t.check(`${width}px ${theme}: the actions take the row's full width below the title`,
          Math.abs(m.actions[0] - m.inner) <= 1 && m.actions[1] >= m.info[2] - 1 && m.overflow <= 0, JSON.stringify(m));
        await page.evaluate(() => document.querySelector('#rows .row .row-actions-toggle').click());
        await frames(page);
        const open = await measure();
        t.check(`${width}px ${theme}: the open menu keeps the row's full width`,
          open.panel >= Math.min(open.inner, 36 * 16) - 1 && open.overflow <= 0, JSON.stringify(open));
        await done();
      }
    } finally {
      await restore(page);
    }
  },
};

// C2. A saved list is a horizontal spine on Home, in Library and on Completed: covers at the left,
// title and bar beside them and the count and state on one line below the bar. A desktop shelf holds
// three to a row where three 18rem cards fit, as on Home, and two in Library's narrower column, with
// every card in a row the same height. A long title wraps rather than being cut, Completed keeps its
// dated line, and doubled text takes fewer columns and never runs out of its card.
function shelf(page, section) {
  return page.evaluate((id) => {
    const cards = [...document.querySelectorAll(`#${id} .yours a`)].filter((a) => a.getClientRects().length);
    const r = (node) => node && node.getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth - innerWidth,
      cards: cards.map((a) => {
        const box = r(a), covers = r(a.querySelector('.mosaic')), name = r(a.querySelector('.yours-name')), bar = r(a.querySelector('.pbar'));
        const count = r(a.querySelector('.yours-count')), badge = r(a.querySelector('.badge')), detail = r(a.querySelector('.yours-detail'));
        const parts = [name, bar, count, badge, detail].filter(Boolean);
        return {
          left: Math.round(box.left), top: Math.round(box.top), height: Math.round(box.height),
          beside: parts.every((part) => part.left >= covers.right),
          barUnderName: Math.abs(bar.left - name.left) < 1 && bar.top >= name.bottom - 1,
          countLine: count.top >= bar.bottom - 1 && (!badge || Math.abs(badge.top - count.top) < 4),
          detailBelow: !detail || detail.top >= count.bottom - 1,
          inside: parts.concat(covers).every((part) => part.right <= box.right + .5 && part.bottom <= box.bottom + .5),
          clipped: a.querySelector('.yours-name').scrollWidth > a.querySelector('.yours-name').clientWidth + 1,
        };
      }),
    };
  }, section);
}

function shelfState() {
  const state = libraryState({ lists: 7 });
  state.lists['third-3'].name = 'Secret Wars (2015): Event and tie-ins, with every crossover issue in reading order';
  return state;
}

export const fourthReviewShelf = {
  id: 'fourth-review-shelf',
  title: 'Saved lists read as a horizontal spine, three to a desktop row at most, with Completed keeping its date',
  async run(page, t) {
    const verdict = (label, m, { columns, equalRows = false }) => {
      const lefts = new Set(m.cards.map((c) => c.left));
      t.check(`${label}: covers lead and the title, bar, count and state sit beside them`,
        m.cards.length > 0 && m.cards.every((c) => c.beside && c.barUnderName && c.countLine && c.detailBelow), JSON.stringify(m));
      t.check(`${label}: ${columns} to a row, nothing cut or outside its card, no sideways scroll`,
        lefts.size === columns && m.cards.every((c) => c.inside && !c.clipped) && m.overflow <= 0, JSON.stringify(m));
      if (equalRows) {
        const tops = [...new Set(m.cards.map((c) => c.top))];
        t.check(`${label}: every card in a row is the same height`,
          tops.every((top) => new Set(m.cards.filter((c) => c.top === top).map((c) => c.height)).size === 1), JSON.stringify(m));
      }
    };
    try {
      for (const [width, theme, route, section, columns] of [
        [1280, 'light', 'home', 'home-yours', 3], [1280, 'dark', 'library', 'library-yours', 2],
        [393, 'light', 'home', 'home-yours', 1], [393, 'forced', 'library', 'library-yours', 1],
      ]) {
        const done = await prepare(page, { width, theme, route, state: shelfState() });
        await page.waitForSelector(`#${section} .yours a`, { visible: true, timeout: 15000 });
        await frames(page);
        verdict(`${route} ${width}px ${theme}`, await shelf(page, section), { columns, equalRows: width > 700 });
        if (route === 'home' && width === 1280) {
          // Larger text alone, not the root size, so the cards' floor grows while the page width holds.
          await page.evaluate(() => { document.body.style.fontSize = '200%'; });
          await frames(page);
          const large = await shelf(page, section);
          t.check('home 1280px doubled text: the shelf takes fewer, wider columns with nothing cut',
            new Set(large.cards.map((c) => c.left)).size < 3 && large.cards.every((c) => c.inside && !c.clipped) && large.overflow <= 0,
            JSON.stringify(large));
        }
        if (width === 393) {
          await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
          await frames(page);
          const large = await shelf(page, section);
          t.check(`${route} 393px ${theme} doubled text: every piece stays inside its card without sideways scroll`,
            large.cards.every((c) => c.inside && !c.clipped) && large.overflow <= 0, JSON.stringify(large));
        }
        await done();
      }
      // Completed keeps its dated line beneath the count.
      const state = shelfState();
      const history = { format: `${LIST_HISTORY_FORMAT}`, version: 1, records: ['third-1', 'third-2'].map((listId, index) => ({
        listId, created: state.lists[listId].created, catalogId: null, completedAt: Date.UTC(2026, 11, 28 + index), rating: index ? null : 'up',
      })) };
      const seeded = await page.evaluateOnNewDocument((key, value) => {
        if (!localStorage.getItem(key)) localStorage.setItem(key, value);
      }, LIST_HISTORY_KEY, JSON.stringify(history));
      for (const width of [1280, 393]) {
        const done = await prepare(page, { width, route: 'completed', state });
        await page.waitForSelector('#completed-list a', { visible: true, timeout: 15000 });
        await frames(page);
        const m = await shelf(page, 'view-completed');
        t.check(`completed ${width}px: each card keeps its dated line below the count, beside the covers`,
          m.cards.length === 2 && m.cards.every((c) => c.beside && c.detailBelow && c.inside) && m.overflow <= 0
          && await page.evaluate(() => [...document.querySelectorAll('#completed-list .yours-detail')].every((n) => /Completed /.test(n.textContent))),
          JSON.stringify(m));
        await done();
      }
      await page.removeScriptToEvaluateOnNewDocument(seeded.identifier);
    } finally {
      await restore(page);
    }
  },
};
