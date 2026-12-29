// The owner-approved second visual review, item by item, in a real browser. Each scenario measures the
// phone layout the review approved at 393px, in light, dark and forced colors, and checks that the
// 1280px desktop layout it was told to leave alone is unchanged. Runs on the ephemeral port.
import { createEmptyState, createList, addIssuesToList, markRead, exportBackup } from '../src/js/lib/model.js';
import { SAVE_EDUCATION_KEY, SAVE_EDUCATION_STATE } from '../src/js/lib/saveEducation.js';
import { ratio } from './check-palette.mjs';

const KEY = 'mrt.state.v2';
const THEMES = ['light', 'dark', 'forced'];
const rgb = (value) => (value.match(/[\d.]+/g) || []).slice(0, 3).map(Number);

function progressState() {
  let state = createList(createEmptyState(), { id: 'tally', name: 'Tally fixture' });
  const series = [
    ['Started series', 9101, 3, 1],
    ['Untouched series', 9102, 2, 0],
    ['Another untouched series', 9103, 1, 0],
    ['A series read through to the end', 9104, 2, 2],
  ];
  let issueId = 910100;
  const reads = [];
  for (const [seriesName, seriesId, count, read] of series) {
    const issues = Array.from({ length: count }, (_, index) => ({
      issueId: ++issueId, title: `${seriesName} #${index + 1}`, number: String(index + 1), seriesName, seriesId, source: 'manual',
    }));
    state = addIssuesToList(state, 'tally', issues).state;
    reads.push(...issues.slice(0, read).map((issue) => issue.issueId));
  }
  for (const id of reads) state = markRead(state, id, true, 1000);
  return { ...state, active: 'tally' };
}

// Starts from blank, seeds saved data and settings, and blocks every request that leaves the origin.
export async function prepare(page, { width = 393, theme = 'light', route = 'home', state = createEmptyState(), covers = false } = {}) {
  await page.goto('about:blank');
  await page.setViewport({ width, height: width <= 700 ? 852 : 900, hasTouch: width <= 700 });
  page.__cdp ??= await page.createCDPSession();
  await page.__cdp.send('Emulation.setEmulatedMedia', { features: [
    { name: 'prefers-reduced-motion', value: 'reduce' },
    { name: 'prefers-color-scheme', value: theme === 'dark' ? 'dark' : 'light' },
    { name: 'forced-colors', value: theme === 'forced' ? 'active' : 'none' },
  ] });
  const { identifier } = await page.evaluateOnNewDocument((initial, key, educationKey, education, settings) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(initial));
    localStorage.setItem(educationKey, education);
    localStorage.setItem('mrt.settings', JSON.stringify(settings));
    window.open = () => null;
    const real = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = new URL(typeof input === 'string' ? input : input.url, location.href);
      return url.origin === location.origin ? real(input, init)
        : Promise.reject(new TypeError('The second review blocks external requests'));
    };
  }, exportBackup(state), KEY, SAVE_EDUCATION_KEY, SAVE_EDUCATION_STATE.COMPLETE,
  { covers, filter: 'all', theme: theme === 'dark' ? 'dark' : 'light' });
  await page.goto(`${page.__origin}/#/${route}`, { waitUntil: 'load' });
  return async () => {
    await page.evaluate(() => localStorage.clear());
    await page.removeScriptToEvaluateOnNewDocument(identifier);
  };
}

async function restore(page) {
  if (page.__cdp) await page.__cdp.send('Emulation.setEmulatedMedia', { features: [] }).catch(() => {});
  await page.setViewport({ width: 1280, height: 900 });
}

// Items 5 and 6. A phone's three Progress counts are one card, label first and figure last on each
// row, every series bar starts at the same x, and the unstarted rows draw no badge but still say so.
export const secondReviewProgress = {
  id: 'second-review-progress',
  title: 'Progress reads as one tally on a phone and the unstarted rows carry no repeated badge',
  async run(page, t) {
    try {
      for (const width of [393, 1280]) {
        for (const theme of THEMES) {
          const done = await prepare(page, { width, theme, route: 'progress', state: progressState() });
          await page.waitForSelector('#view-progress:not([hidden]) #series-progress .sumbar');
          const m = await page.evaluate(() => {
            const box = (node) => { const r = node.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
            const bar = document.querySelector('#series-progress .sumbar');
            const cells = [...bar.querySelectorAll('.sumcell')].map((cell) => ({
              label: cell.querySelector('.sumlab').textContent,
              lab: box(cell.querySelector('.sumlab')),
              fig: box(cell.querySelector('.sumfig')),
              border: getComputedStyle(cell).borderTopWidth,
            }));
            const style = getComputedStyle(bar);
            const bars = [...document.querySelectorAll('#series-progress .result progress')].map((node) => ({
              left: Math.round(node.getBoundingClientRect().left), width: node.getBoundingClientRect().width,
              row: node.closest('.result').getBoundingClientRect().width,
            }));
            const groups = [...document.querySelectorAll('#series-progress .lgroup')].map((group) => ({
              heading: group.querySelector('.lgroup-h').firstChild.textContent.trim(),
              badges: [...group.querySelectorAll('.badge')].map((badge) => ({
                text: badge.textContent, className: badge.className, width: badge.getBoundingClientRect().width,
                display: getComputedStyle(badge).display, hiddenFromAt: badge.closest('[aria-hidden="true"]') !== null,
              })),
              rows: group.querySelectorAll('.result').length,
            }));
            const lab = document.querySelector('#series-progress .sumlab');
            return {
              height: bar.getBoundingClientRect().height, barBorder: style.borderTopWidth, barBorderStyle: style.borderTopStyle,
              barBg: style.backgroundColor, labColor: getComputedStyle(lab).color, cells, bars, groups,
              overflow: document.documentElement.scrollWidth - innerWidth,
            };
          });
          const labels = m.cells.map((cell) => cell.label);
          t.check(`${width}px ${theme}: the counts carry the approved sentence-case labels`,
            JSON.stringify(labels) === JSON.stringify(['Series', 'Tracked comics read', 'Series fully read']), JSON.stringify(labels));
          if (width === 393) {
            t.check(`393px ${theme}: the three counts are one framed card no taller than 120px, not three`,
              m.height <= 120 && parseFloat(m.barBorder) >= 1 && m.barBorderStyle !== 'none'
              && m.cells.every((cell) => parseFloat(cell.border) === 0), JSON.stringify({ height: m.height, barBorder: m.barBorder, cells: m.cells.map((c) => c.border) }));
            t.check(`393px ${theme}: each row leads with its label and ends with its figure on one line`,
              m.cells.every((cell) => cell.lab.right <= cell.fig.left && cell.fig.top < cell.lab.bottom && cell.fig.bottom > cell.lab.top),
              JSON.stringify(m.cells.map((c) => [c.lab, c.fig])));
            const lefts = new Set(m.bars.map((bar) => bar.left));
            t.check(`393px ${theme}: every series bar starts at the same x with the same width`,
              m.bars.length === 4 && lefts.size === 1 && new Set(m.bars.map((bar) => Math.round(bar.width))).size === 1,
              JSON.stringify(m.bars));
            if (theme !== 'forced') {
              const contrast = ratio(rgb(m.labColor), rgb(m.barBg));
              t.check(`393px ${theme}: the labels clear 4.5:1 on the card`, contrast >= 4.5, contrast.toFixed(2));
            }
          } else {
            t.check(`1280px ${theme}: the desktop keeps three framed cells across one row`,
              m.cells.every((cell) => parseFloat(cell.border) >= 1) && new Set(m.cells.map((cell) => Math.round(cell.fig.top))).size === 1
              && parseFloat(m.barBorder) === 0, JSON.stringify({ cells: m.cells.map((c) => [c.border, c.fig.top]), barBorder: m.barBorder }));
          }
          t.check(`${width}px ${theme}: nothing scrolls sideways`, m.overflow <= 0, String(m.overflow));
          const unstarted = m.groups.find((group) => group.heading === 'Not started');
          const finished = m.groups.find((group) => group.heading !== 'Not started' && group.badges.some((badge) => badge.className.includes('badge-done')));
          t.check(`${width}px ${theme}: the Not started group draws no badge but every row still says Not started`,
            unstarted?.rows === 2 && unstarted.badges.length === 2
            && unstarted.badges.every((badge) => badge.text === 'Not started' && badge.width <= 1 && badge.display !== 'none' && !badge.hiddenFromAt),
            JSON.stringify(unstarted));
          t.check(`${width}px ${theme}: the Fully read badge stays drawn`,
            finished?.badges.every((badge) => badge.width > 1), JSON.stringify(finished));
          await done();
        }
      }
    } finally {
      await restore(page);
    }
  },
};
