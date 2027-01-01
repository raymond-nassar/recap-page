// The owner-approved second visual review, item by item, in a real browser. Each scenario measures the
// phone layout the review approved at 393px, in light, dark and forced colors, and checks that the
// 1280px desktop layout it was told to leave alone is unchanged. Runs on the ephemeral port.
import { createEmptyState, createList, addIssuesToList, markRead, exportBackup, setDeferred } from '../src/js/lib/model.js';
import { SAVE_EDUCATION_KEY, SAVE_EDUCATION_STATE } from '../src/js/lib/saveEducation.js';
import { catalogCoverUrl, sourceLink } from '../src/js/lib/catalog.js';
import { creditsOnlyOwnSite } from '../src/js/views/shared/catalog-presentation.js';
import { readFileSync } from 'node:fs';
import { ratio } from './check-palette.mjs';

const KEY = 'mrt.state.v2';
const THEMES = ['light', 'dark', 'forced'];
const rgb = (value) => (value.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
const actualCatalog = JSON.parse(readFileSync(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
// Both House of M lists carry a cover address, and one list with none is renamed to match the same
// query, so a covers-on search is a mixed group. Neither House of M list shows a source link in a
// result, so the renamed list must: the first uncovered list once credited only this project's own
// site, which results leave out, and the source check then found nothing to measure (#1895).
const UNCOVERED_NAME = 'House of M without a cover';
const uncovered = actualCatalog.lists.find((list) => !catalogCoverUrl(list) && sourceLink(list) && !creditsOnlyOwnSite(list));
const searchCatalog = {
  lists: [
    ...actualCatalog.lists.filter((list) => list.id.startsWith('house-of-m')),
    ...(uncovered ? [{ ...uncovered, name: UNCOVERED_NAME }] : []),
  ],
  paths: [],
};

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
export async function prepare(page, { width = 393, theme = 'light', route = 'home', state = createEmptyState(), covers = false, catalog = null } = {}) {
  await page.goto('about:blank');
  await page.setViewport({ width, height: width <= 700 ? 852 : 900, hasTouch: width <= 700 });
  page.__cdp ??= await page.createCDPSession();
  await page.__cdp.send('Emulation.setEmulatedMedia', { features: [
    { name: 'prefers-reduced-motion', value: 'reduce' },
    { name: 'prefers-color-scheme', value: theme === 'dark' ? 'dark' : 'light' },
    { name: 'forced-colors', value: theme === 'forced' ? 'active' : 'none' },
  ] });
  const { identifier } = await page.evaluateOnNewDocument((initial, key, educationKey, education, settings, fixtureCatalog) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(initial));
    localStorage.setItem(educationKey, education);
    localStorage.setItem('mrt.settings', JSON.stringify(settings));
    window.open = () => null;
    const real = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = new URL(typeof input === 'string' ? input : input.url, location.href);
      if (fixtureCatalog && url.pathname.endsWith('/catalog.json')) return Promise.resolve(new Response(JSON.stringify(fixtureCatalog)));
      return url.origin === location.origin ? real(input, init)
        : Promise.reject(new TypeError('The second review blocks external requests'));
    };
  }, exportBackup(state), KEY, SAVE_EDUCATION_KEY, SAVE_EDUCATION_STATE.COMPLETE,
  { covers, filter: 'all', theme: theme === 'dark' ? 'dark' : 'light' }, catalog);
  await page.goto(`${page.__origin}/#/${route}`, { waitUntil: 'load' });
  return async () => {
    await page.evaluate(() => localStorage.clear());
    await page.removeScriptToEvaluateOnNewDocument(identifier);
  };
}

export async function restore(page) {
  if (page.__cdp) await page.__cdp.send('Emulation.setEmulatedMedia', { features: [] }).catch(() => {});
  await page.setViewport({ width: 1280, height: 900 });
}

// Item 3. A Reading List group with no supplied cover drops the repeated app icon, a group with covers
// keeps its column whether or not the images load, and on a phone each result's words take a full row
// above its action, with a title and source link at least 44px tall.
export const secondReviewSearch = {
  id: 'second-review-search',
  title: 'Search drops the repeated icon column only when no list has a cover, and gives a phone result its own row',
  async run(page, t) {
    t.check('the fixture finds an uncovered list whose search result shows an outside source link',
      Boolean(uncovered), 'no catalog list without a cover has a source link that results show');
    if (!uncovered) return;
    try {
      for (const [width, theme, covers] of [[393, 'light', false], [393, 'dark', false], [393, 'forced', false], [393, 'light', true], [1280, 'light', false], [1280, 'dark', true]]) {
        const done = await prepare(page, { width, theme, route: 'add-search', covers, catalog: searchCatalog });
        await page.waitForSelector('#view-add-search:not([hidden])');
        await page.evaluate(() => document.fonts.ready);
        await page.$eval('#search-q', (input) => { input.value = 'house of m'; input.dispatchEvent(new Event('input', { bubbles: true })); });
        await page.waitForFunction(() => document.querySelectorAll('#search-lists-results .catalog-row').length >= 2, { timeout: 8000 })
          .catch(async (error) => { console.log('DEBUG', await page.evaluate(() => JSON.stringify({ hash: location.hash, q: document.querySelector('#search-q')?.value, parent: document.querySelector('#search-q')?.closest('.view')?.id, panes: document.querySelector('#search-panes')?.hidden, rows: document.querySelectorAll('#search-lists-results .catalog-row').length, lists: document.querySelector('#search-lists')?.hidden, count: document.querySelector('#search-count')?.textContent }))); throw error; });
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const m = await page.evaluate((uncoveredName) => {
          const rect = (node) => { if (!node) return null; const r = node.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
          const row = document.querySelector('#search-lists-results .catalog-row');
          const sourced = [...document.querySelectorAll('#search-lists-results .catalog-row')]
            .find((card) => card.querySelector('.catalog-card-preview')?.textContent.trim() === uncoveredName);
          return {
            thumbs: [...document.querySelectorAll('#search-lists-results .search-thumb')].map((node) => node.getClientRects().length > 0),
            row: rect(row), main: rect(row.querySelector('.result-main')), action: rect(row.querySelector(':scope > .btn')),
            title: rect(row.querySelector('.catalog-card-preview')), source: rect(sourced?.querySelector('.result-source a')),
            // iOS retargets a tap within 15 points of a control onto it, so each count and badge
            // under a title is measured from the center of its text, where the iOS check taps.
            passive: [...document.querySelectorAll('#search-lists-results .catalog-row')].flatMap((card) => {
              const controls = [...card.querySelectorAll('.catalog-card-preview, .result-source a, :scope > .btn')]
                .filter((node) => node.getClientRects().length).map((node) => node.getBoundingClientRect());
              return [...card.querySelectorAll('.result-main > .result-meta, .catalog-card-badges .badge')]
                .filter((node) => node.getClientRects().length).map((node) => {
                  const range = document.createRange();
                  range.selectNodeContents(node);
                  const text = range.getClientRects()[0];
                  const x = text.x + text.width / 2;
                  const y = text.y + text.height / 2;
                  const clearance = Math.min(...controls.map((box) => Math.hypot(
                    Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom))));
                  return { text: node.textContent.trim(), badge: node.classList.contains('badge'), clearance: Math.round(clearance * 100) / 100 };
                });
            }),
            padding: parseFloat(getComputedStyle(row).paddingLeft) + parseFloat(getComputedStyle(row).paddingRight)
              + parseFloat(getComputedStyle(row).borderLeftWidth) * 2,
            overflow: document.documentElement.scrollWidth - innerWidth,
          };
        }, UNCOVERED_NAME);
        const label = `${width}px ${theme} covers ${covers ? 'on' : 'off'}`;
        t.check(covers ? `${label}: every result keeps its cover column, loaded or not` : `${label}: no result draws the repeated icon column`,
          m.thumbs.length >= 2 && m.thumbs.every((shown) => shown === covers), JSON.stringify(m.thumbs));
        if (width === 393) {
          t.check(`${label}: the words take the full row and the action sits below them`,
            Math.abs(m.main.width - (m.row.width - m.padding)) <= 1 && m.action.top >= m.main.bottom, JSON.stringify(m));
          t.check(`${label}: the title and the source link are each at least 44px tall`,
            m.title.height >= 44 && m.source?.height >= 44, JSON.stringify({ title: m.title, source: m.source }));
          t.check(`${label}: every comic count and badge keeps its center more than 15px from the row's controls`,
            m.passive.some((line) => line.badge) && m.passive.filter((line) => !line.badge).length >= 2
              && m.passive.every((line) => line.clearance > 15), JSON.stringify({ passive: m.passive, row: m.row.height }));
          if (!covers) t.check(`${label}: the first result is no taller than 200px`, m.row.height <= 200, String(m.row.height));
        } else {
          t.check(`${label}: the desktop keeps the action on the words' line`,
            m.action.top < m.main.bottom && m.action.left >= m.main.right, JSON.stringify(m));
        }
        t.check(`${label}: nothing scrolls sideways`, m.overflow <= 0, String(m.overflow));
        await done();
      }
    } finally {
      await restore(page);
    }
  },
};

// Item 1. On a phone a Creators or Young readers guide sets its title beside its cover when 12rem and
// 12em remain for the words, and keeps the stack at larger text; the desktop layout is untouched.
export const secondReviewGuides = {
  id: 'second-review-guides',
  title: 'Creators and Young readers guides set the title beside the cover on a phone when there is room',
  async run(page, t) {
    try {
      for (const [route, list, limit] of [['creators', '#creator-run-results', 190], ['young-readers', '#young-readers-results', 330]]) {
        for (const [width, theme] of [[393, 'light'], [393, 'dark'], [393, 'forced'], [1280, 'light']]) {
          const done = await prepare(page, { width, theme, route });
          await page.waitForSelector(`#view-${route}:not([hidden]) ${list} .catalog-card .catalog-card-title`);
          await page.evaluate(() => document.fonts.ready);
          const measure = () => page.evaluate((selector) => {
            const rect = (node) => { if (!node) return null; const r = node.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
            const card = document.querySelector(`${selector} .catalog-card`);
            const title = card.querySelector('.catalog-card-title');
            const sources = [...document.querySelectorAll(`${selector} .result-source`)];
            return {
              card: rect(card), art: rect(card.querySelector('.ocard-art')), title: rect(title),
              button: rect(card.querySelector('.catalog-card-preview')),
              text: { grow: getComputedStyle(card.querySelector('.catalog-card-text')).flexGrow },
              clipped: [...card.querySelectorAll('.catalog-card-text *')].some((node) => node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflow !== 'visible'),
              sourcesShown: sources.every((node) => node.getClientRects().length > 0),
              overflow: document.documentElement.scrollWidth - innerWidth,
            };
          }, list);
          const m = await measure();
          const label = `${route} ${width}px ${theme}`;
          const beside = (x) => x.title.left >= x.art.right && x.title.top < x.art.bottom;
          if (width === 393) {
            t.check(`${label}: the first guide's title sits beside its cover`, beside(m), JSON.stringify(m));
            t.check(`${label}: the first guide is no taller than ${limit}px`, m.card.height <= limit, String(m.card.height));
            if (m.button) t.check(`${label}: the title button is at least 44px tall`, m.button.height >= 44, JSON.stringify(m.button));
            t.check(`${label}: sources stay visible and nothing is clipped`, m.sourcesShown && !m.clipped, JSON.stringify(m));
            // Doubling the reader's text size leaves less than 12em for the words, so the stack returns.
            await page.evaluate(() => { document.body.style.fontSize = '200%'; });
            await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
            const large = await measure();
            t.check(`${label}: at double text the title moves below the cover`, large.title.top >= large.art.bottom, JSON.stringify(large));
            t.check(`${label}: at double text nothing scrolls sideways`, large.overflow <= 0, String(large.overflow));
          } else {
            t.check(`${label}: the desktop text column keeps its own width`, m.text.grow === '0' && beside(m), JSON.stringify(m));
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

// Item 4. On a phone Preview's two foot actions share one row at a 44px minimum and Close is a 44px
// target; the desktop foot keeps its natural widths.
export const secondReviewPreview = {
  id: 'second-review-preview',
  title: 'Preview puts its two actions on one row on a phone and gives Close a 44px target',
  async run(page, t) {
    try {
      for (const [width, theme] of [[393, 'light'], [393, 'dark'], [393, 'forced'], [1280, 'light']]) {
        const done = await prepare(page, { width, theme, route: 'add-search', catalog: searchCatalog });
        await page.waitForSelector('#view-add-search:not([hidden])');
        await page.$eval('#search-q', (input) => { input.value = 'house of m'; input.dispatchEvent(new Event('input', { bubbles: true })); });
        await page.waitForSelector('#search-lists-results [data-story="list:house-of-m"] .catalog-card-preview');
        await page.$eval('#search-lists-results [data-story="list:house-of-m"] .catalog-card-preview', (button) => button.click());
        await page.waitForFunction(() => document.querySelector('#preview')?.open
          && document.querySelectorAll('#preview .preview-foot .btn').length >= 2
          && [...document.querySelectorAll('#preview .preview-foot .btn')].every((button) => button.textContent.trim()));
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const measure = () => page.evaluate(() => {
          const rect = (node) => { const r = node.getBoundingClientRect(); return { top: Math.round(r.top), left: r.left, right: r.right, width: r.width, height: r.height }; };
          const foot = document.querySelector('#preview .preview-foot');
          return {
            foot: { ...rect(foot), content: foot.clientWidth - parseFloat(getComputedStyle(foot).paddingLeft) - parseFloat(getComputedStyle(foot).paddingRight) }, dialog: rect(document.querySelector('#preview')),
            buttons: [...foot.querySelectorAll('.btn')].filter((node) => node.getClientRects().length).map((node) => ({ text: node.textContent.trim(), ...rect(node) })),
            close: rect(document.querySelector('#preview-close')),
            overflow: document.querySelector('#preview').scrollWidth - document.querySelector('#preview').clientWidth,
          };
        });
        const label = `${width}px ${theme}`;
        // The transient checking label can fit beside Add. Exercise the longer unsupported state explicitly.
        await page.evaluate(() => {
          document.querySelector('#preview-offline [data-act="offline"]').textContent = 'Offline preparation unavailable';
          document.querySelector('#preview-offline-status [role="status"]').textContent = 'Offline preparation is not supported in this browser.';
        });
        const long = await measure();
        if (width === 393) {
          t.check(`${label}: a long offline state stacks, each action a full row at least 44px tall`,
            long.buttons.length === 2 && long.buttons.every((button) => button.height >= 44 && Math.abs(button.width - long.foot.content) <= 1)
            && long.buttons[0].top !== long.buttons[1].top, JSON.stringify(long.buttons));
        }
        // The idle state, the app's own label with no explanation beside it, as most readers see it.
        await page.evaluate(() => {
          const action = document.querySelector('#preview-offline [data-act="offline"]');
          action.textContent = 'Make available offline';
          action.disabled = false;
          document.querySelector('#preview-offline-status [role="status"]').textContent = '';
        });
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const m = await measure();
        t.check(`${label}: Close is at least 44px tall`, m.close.height >= 44, JSON.stringify(m.close));
        t.check(`${label}: every foot action is at least 44px tall`, m.buttons.every((button) => button.height >= 44), JSON.stringify(m.buttons));
        t.check(`${label}: the two foot actions share one row`, new Set(m.buttons.map((button) => button.top)).size === 1, JSON.stringify(m.buttons));
        if (width === 393) {
          t.check(`${label}: the two actions fill the foot between them and the foot is no taller than 100px`,
            m.buttons.length === 2 && m.foot.height <= 100
            && Math.abs(m.buttons[1].right - m.buttons[0].left - m.foot.content) <= 1, JSON.stringify(m));
        } else {
          t.check(`${label}: the desktop actions keep their natural widths`,
            m.buttons.reduce((sum, button) => sum + button.width, 0) < m.foot.content / 2, JSON.stringify(m));
        }
        t.check(`${label}: nothing in Preview scrolls sideways`, m.overflow <= 0, String(m.overflow));
        await page.keyboard.press('Escape');
        await done();
      }
    } finally {
      await restore(page);
    }
  },
};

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

// Item 2 fixtures: credits with no description, a refused lookup whose description is a hint, and a
// comic with no facts at all. Only the first may set the credits beside the cover.
function creditsState() {
  let state = createList(createEmptyState(), { id: 'credits', name: 'Credits fixture' });
  const base = { seriesName: 'Credits Series (2001)', seriesId: 9201, source: 'manual' };
  state = addIssuesToList(state, 'credits', [
    { ...base, issueId: 920101, title: 'Credits Series (2001) #1', number: '1', hydrated: true, onSale: '2001-05-02T00:00:00-0400', pageCount: 32,
      creators: [{ name: 'Brian Michael Bendis', role: 'writer' }, { name: 'Olivier Coipel', role: 'penciler' }] },
    { ...base, issueId: 920102, title: 'Credits Series (2001) #2', number: '2', hydrated: false, detailsRefused: true },
    { ...base, issueId: 920103, title: 'Credits Series (2001) #3', number: '3', hydrated: true },
  ]).state;
  return { ...state, active: 'credits' };
}

async function measureCredits(page) {
  await page.waitForSelector('#issue-focus-card:not([hidden])');
  await page.waitForFunction(() => document.querySelector('#issue-focus-h')?.textContent.trim().length > 0);
  return page.evaluate(() => {
    const box = (node) => {
      if (!node || node.hidden || getComputedStyle(node).display === 'none') return null;
      const r = node.getBoundingClientRect();
      return { top: Math.round(r.top + scrollY), bottom: Math.round(r.bottom + scrollY), left: Math.round(r.left), right: Math.round(r.right) };
    };
    const card = document.querySelector('#issue-focus-card');
    return {
      controls: box(card.querySelector('.issue-reading-controls')),
      art: box(card.querySelector('.hero-in > .art')),
      byline: box(document.querySelector('#issue-focus-by')),
      facts: box(document.querySelector('#issue-focus-facts')),
      desc: box(document.querySelector('#issue-focus-desc')),
      bylineEcho: (() => {
        const by = document.querySelector('#issue-focus-by');
        return by.hidden && !!by.textContent
          && document.querySelector('#issue-focus-h').textContent.trim().startsWith(`${by.textContent} #`);
      })(),
      columns: getComputedStyle(card.querySelector('.hero-in')).gridTemplateColumns,
      cta: box(card.querySelector('.hero-body > .cta')),
      factsDisplay: getComputedStyle(document.querySelector('#issue-focus-facts')).display,
      factCount: document.querySelectorAll('#issue-focus-facts > div').length,
      targets: [...card.querySelectorAll('.issue-reading-controls button, .hero-body > .cta a')]
        .filter((node) => !node.hidden && node.getClientRects().length)
        .map((node) => Math.round(node.getBoundingClientRect().height)),
      order: [...card.querySelectorAll('button, a[href]')].filter((node) => node.getClientRects().length).map((node) => node.id || node.textContent.trim()),
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
}

export const secondReviewCredits = {
  id: 'second-review-credits',
  title: 'Second review item 2: a phone sets credits beside the cover only when they and room for names are there',
  async run(page, t) {
    try {
      // Reading journey item 2 (owner, 2026-12-28) hides a series line that only repeats the heading, as
      // each title here does, so the line is checked where it shows and must otherwise be that hidden
      // echo. With it hidden, the card's column count is what tells the beside layout from the stack.
      const seriesLine = (m, placed) => (m.byline ? placed(m.byline) : m.bylineEcho);
      const oneColumn = (m) => m.columns.trim().split(/\s+/).length === 1;
      const beside = (m) => m.art && m.facts && m.facts.left >= m.art.right && m.facts.top < m.art.bottom
        && seriesLine(m, (node) => node.left >= m.art.right && node.top < m.art.bottom);
      const stacked = (m, node) => m.art && node && node.top >= m.art.bottom;
      for (const theme of THEMES) {
        let done = await prepare(page, { theme, route: 'issue/920101?list=credits', state: creditsState() });
        let m = await measureCredits(page);
        t.check(`393px ${theme}: the credit pairs sit beside the cover, as the series line does when it shows`, beside(m), JSON.stringify(m));
        t.check(`393px ${theme}: the credit pairs form one stack`,
          m.factsDisplay === 'grid' && m.factCount >= 3 && m.facts.right - m.facts.left > 0, JSON.stringify([m.factsDisplay, m.factCount, m.facts]));
        t.check(`393px ${theme}: the reading actions stay first and full width above the cover`,
          m.controls.bottom <= m.art.top, JSON.stringify([m.controls, m.art]));
        t.check(`393px ${theme}: the links stay together below the cover and the credits`,
          m.cta.top >= Math.max(m.art.bottom, m.facts.bottom), JSON.stringify([m.cta, m.art, m.facts]));
        t.check(`393px ${theme}: every control keeps a 44px target and nothing scrolls sideways`,
          m.targets.length > 0 && m.targets.every((h) => h >= 44) && m.overflow <= 0, JSON.stringify([m.targets, m.overflow]));
        const order = m.order.join('|');
        await done();

        done = await prepare(page, { theme, route: 'issue/920102?list=credits', state: creditsState() });
        m = await measureCredits(page);
        t.check(`393px ${theme}: a comic with a description keeps today's stack`,
          m.desc !== null && stacked(m, m.desc) && oneColumn(m) && seriesLine(m, (node) => stacked(m, node)), JSON.stringify(m));
        await done();

        done = await prepare(page, { theme, route: 'issue/920103?list=credits', state: creditsState() });
        m = await measureCredits(page);
        t.check(`393px ${theme}: a comic with no credits keeps today's stack`,
          m.factCount === 0 && oneColumn(m) && seriesLine(m, (node) => stacked(m, node)), JSON.stringify(m));
        await done();

        done = await prepare(page, { theme, route: 'issue/920101?list=credits', state: creditsState() });
        await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
        m = await measureCredits(page);
        t.check(`393px ${theme}: with text at 200 percent the credits return below the cover`,
          oneColumn(m) && seriesLine(m, (node) => stacked(m, node)) && stacked(m, m.facts) && m.overflow <= 0, JSON.stringify(m));
        await done();

        done = await prepare(page, { width: 1280, theme, route: 'issue/920101?list=credits', state: creditsState() });
        m = await measureCredits(page);
        t.check(`1280px ${theme}: the desktop keeps its cover column and its row of facts`,
          m.factsDisplay === 'flex' && m.facts.left >= m.art.right && m.controls.left >= m.art.right, JSON.stringify(m));
        t.check(`1280px ${theme}: focus order matches the phone`, m.order.join('|') === order, JSON.stringify([m.order, order]));
        await done();
      }
    } finally {
      await restore(page);
    }
  },
};

// Reading journey fixtures: the House of M list saved with its first comic read, as the owner's review
// walked it, Home to the list to the comic.
const houseOfM = JSON.parse(readFileSync(new URL('../src/data/house_of_m.json', import.meta.url), 'utf8'));
const houseEntry = actualCatalog.lists.find((list) => list.id === 'house-of-m');
function journeyState({ skipNext = false } = {}) {
  let state = createList(createEmptyState(), { id: 'house-of-m', name: houseEntry.name, catalogId: 'house-of-m' });
  state = addIssuesToList(state, 'house-of-m', houseOfM.items).state;
  state = markRead(state, houseOfM.items[0].issueId, true, 1000);
  if (skipNext) state = setDeferred(state, 'house-of-m', houseOfM.items[1].issueId, true);
  return { ...state, active: 'house-of-m' };
}


export const readingJourney = {
  id: 'reading-journey',
  title: 'Reading journey: the next comic leads Home, the list and the comic without echoes, at phone and desktop',
  async run(page, t) {
    try {
      for (const theme of THEMES) {
        for (const width of [393, 1280]) {
          const label = `${width}px ${theme}`;
          const done = await prepare(page, { width, theme, route: 'home', state: journeyState() });
          await page.waitForSelector('#home-continue:not([hidden]) #btn-chero-done');
          const home = await page.evaluate(() => {
            const rect = (node) => { if (!node || !node.getClientRects().length) return null; const r = node.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), width: r.width, height: r.height }; };
            const probe = document.createElement('span');
            probe.style.color = 'var(--text)';
            document.body.append(probe);
            const text = getComputedStyle(probe).color;
            probe.remove();
            const next = document.querySelector('#chero-next');
            const card = document.querySelector('#home-continue');
            const open = document.querySelector('#btn-chero-open');
            return {
              listSize: getComputedStyle(document.querySelector('#chero-h')).fontSize,
              nextSize: getComputedStyle(next).fontSize, nextWeight: getComputedStyle(next).fontWeight,
              nextColor: getComputedStyle(next).color, text, nextText: next.textContent,
              padding: getComputedStyle(card).paddingTop,
              read: rect(document.querySelector('#btn-chero-read')), done: rect(document.querySelector('#btn-chero-done')),
              doneText: document.querySelector('#btn-chero-done').textContent.trim(),
              row: rect(document.querySelector('.chero-primary-actions')),
              openBg: getComputedStyle(open).backgroundColor, openDecoration: getComputedStyle(open).textDecorationLine,
            };
          });
          t.check(`${label}: Home leads with the next comic at the subtitle size, as large as the list name, in weight 600`,
            home.nextSize === '20px' && home.listSize === '20px' && Number(home.nextWeight) >= 600 && /^Next: /.test(home.nextText),
            JSON.stringify(home));
          if (theme !== 'forced') t.check(`${label}: the next comic is drawn in the page's text color`, home.nextColor === home.text, JSON.stringify([home.nextColor, home.text]));
          t.check(`${label}: Home's button reads Mark read`, home.doneText === 'Mark read', home.doneText);
          if (width === 393) {
            const shared = home.read.top === home.done.top && Math.abs(home.read.width - home.done.width) <= 1
              && home.done.right - home.read.left >= home.row.width - 1;
            const ownRows = [home.read, home.done].every((button) => button.width >= home.row.width - 1);
            t.check(`${label}: the Home card pads by 16px and its two buttons fill their rows, half and half or one each`,
              home.padding === '16px' && (shared || ownRows) && home.read.height >= 48 && home.done.height >= 48,
              JSON.stringify(home));
            if (theme !== 'forced') {
              t.check(`${label}: Open the list keeps its quieter link look`,
                home.openBg === 'rgba(0, 0, 0, 0)' && home.openDecoration.includes('underline'), JSON.stringify([home.openBg, home.openDecoration]));
            }
          }

          await page.evaluate(() => { location.hash = '#/read'; });
          await page.waitForSelector('#view-read:not([hidden]) #hero:not([hidden]) #hero-title-link[href]');
          const read = await page.evaluate(() => {
            const rect = (node) => { if (!node || !node.getClientRects().length) return null; const r = node.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), width: r.width, height: r.height }; };
            const link = document.querySelector('#hero-title-link');
            const range = document.createRange();
            range.selectNodeContents(link);
            const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
            const tiles = [...document.querySelectorAll('#shelf .tile-read')].map((button) => {
              const r = document.createRange();
              r.selectNodeContents(button);
              return { width: rect(button.closest('.tile'))?.width, lines: new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size };
            });
            return {
              titleSize: getComputedStyle(document.querySelector('#hero-title')).fontSize,
              title: link.textContent, link: rect(link), lines, overflow: link.scrollWidth - link.clientWidth,
              byHidden: document.querySelector('#hero-by').hidden, byText: document.querySelector('#hero-by').textContent,
              doneText: document.querySelector('#btn-hero-done').textContent.trim(), tiles,
            };
          });
          t.check(`${label}: the list's button reads Mark read`, read.doneText === 'Mark read', read.doneText);
          t.check(`${label}: the list hides a series line that only repeats its heading`,
            read.byText === 'House of M (2005)' && read.byHidden === true && read.title === 'House of M (2005) #2', JSON.stringify(read));
          if (width === 393) {
            t.check(`${label}: the list's next comic is a one-line title-size link with a 44px target and its number`,
              read.titleSize === '28px' && read.lines === 1 && read.link.height >= 44 && read.overflow <= 0, JSON.stringify(read));
          } else {
            t.check(`${label}: Coming up gives each tile 144px and every label one line`,
              read.tiles.length > 0 && read.tiles.every((tile) => tile.width >= 140 && tile.lines === 1), JSON.stringify(read.tiles));
          }

          await page.evaluate(() => { document.querySelector('#full > summary').click(); });
          await page.waitForSelector('#full[open] #reading-filters .fp');
          const full = await page.evaluate(() => {
            const rect = (node) => { if (!node || !node.getClientRects().length) return null; const r = node.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), width: r.width, height: r.height }; };
            const action = document.querySelector('#full-action');
            return {
              action: rect(action), actionText: action.textContent.trim(), actionHidden: action.closest('[aria-hidden="true"]') !== null,
              actionDisplay: getComputedStyle(action).display, chev: rect(document.querySelector('#full .chev')),
              heading: rect(document.querySelector('#full-heading')),
              pills: [...document.querySelectorAll('#reading-filters .fp:not([hidden]) > span')].map((span) => rect(span)),
            };
          });
          t.check(`${label}: the open Full Reading List says its name once, keeps Hide for a screen reader and keeps the chevron`,
            full.action && full.action.width <= 1 && full.action.height <= 1 && /^Hide/.test(full.actionText) && !full.actionHidden
            && full.actionDisplay !== 'none' && full.chev && full.chev.width > 0 && full.chev.top < full.heading.bottom, JSON.stringify(full));
          t.check(`${label}: every list filter keeps a 44 by 44 target`,
            full.pills.length > 0 && full.pills.every((pill) => pill.width >= 44 && pill.height >= 44), JSON.stringify(full.pills));
          await page.evaluate(() => { document.querySelector('#full > summary').click(); });
          const closed = await page.evaluate(() => ({ text: document.querySelector('#full-action').textContent.trim(), width: document.querySelector('#full-action').getBoundingClientRect().width }));
          t.check(`${label}: the closed list still shows View all`, /^View all/.test(closed.text) && closed.width > 1, JSON.stringify(closed));

          await page.evaluate(() => { document.querySelector('#hero-title-link').click(); });
          await page.waitForFunction(() => document.querySelector('#issue-focus-h')?.textContent.trim() === 'House of M (2005) #2'
            && !document.querySelector('#issue-focus-card').hidden);
          const issue = await page.evaluate(() => {
            const rect = (node) => { if (!node || !node.getClientRects().length) return null; const r = node.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), width: r.width, height: r.height }; };
            const crumbs = [...document.querySelectorAll('#view-issue .breadcrumb a')].filter((a) => a.getClientRects().length).map((a) => a.textContent.trim());
            const context = document.querySelector('#issue-focus-context');
            return {
              crumbs, contextText: context.textContent.trim(), contextHidden: context.hidden,
              byHidden: document.querySelector('#issue-focus-by').hidden,
              art: rect(document.querySelector('#issue-focus-card .hero-in > .art')), facts: rect(document.querySelector('#issue-focus-facts')),
              open: rect(document.querySelector('#btn-issue-read')),
              mark: rect(document.querySelector('#btn-issue-mark-read')), note: rect(document.querySelector('#btn-issue-note')),
              rating: rect(document.querySelector('#issue-rating-root:not([hidden]) .rating-trigger')),
              row: rect(document.querySelector('.issue-actions')),
            };
          });
          t.check(`${label}: the comic hides the list name the visible breadcrumb already links to`,
            issue.crumbs.includes(houseEntry.name) && issue.contextText === houseEntry.name && issue.contextHidden, JSON.stringify(issue));
          t.check(`${label}: the comic hides a series line that only repeats its heading`, issue.byHidden === true, JSON.stringify(issue));
          if (width === 393) {
            t.check(`${label}: with the series line gone the credits start level with the cover`,
              issue.facts.left >= issue.art.right && Math.abs(issue.facts.top - issue.art.top) <= 1, JSON.stringify([issue.art, issue.facts]));
            t.check(`${label}: Mark read and Add note share the row below the open button half and half, 48px tall`,
              issue.mark.top === issue.note.top && issue.mark.top >= issue.open.bottom && Math.abs(issue.mark.width - issue.note.width) <= 1
              && issue.note.right - issue.mark.left >= issue.row.width - 1 && issue.mark.height >= 48 && issue.note.height >= 48,
              JSON.stringify(issue));
            if (issue.rating) t.check(`${label}: the rating stays on its own row`, issue.rating.top >= issue.mark.bottom, JSON.stringify(issue.rating));
          }
          await done();
        }
        const done = await prepare(page, { theme, route: `issue/${houseOfM.items[1].issueId}?list=house-of-m`, state: journeyState({ skipNext: true }) });
        await page.waitForFunction(() => /Skipped/.test(document.querySelector('#issue-focus-context')?.textContent ?? ''));
        const skipped = await page.evaluate(() => ({ hidden: document.querySelector('#issue-focus-context').hidden, text: document.querySelector('#issue-focus-context').textContent }));
        t.check(`393px ${theme}: a skipped comic keeps its context line, which says more than the breadcrumb`, skipped.hidden === false, JSON.stringify(skipped));
        await done();
      }
    } finally {
      await restore(page);
    }
  },
};
