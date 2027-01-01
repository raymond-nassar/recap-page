// The Modern Timeline's Continue bar, stop numbers and status, Home's front door and the Source of
// link reach, in a real browser. Progress is seeded as a saved copy of the fixture's first stop, the
// shape adding it from the Timeline writes, so nothing here depends on the reading screen.
// All run on the ephemeral port like every scenario not listed for the app origin.
import { createEmptyState, createList, markRead } from '../src/js/lib/model.js';

const KEY = 'mrt.state.v2';
const FIRST = [900001, 900002, 900003];
const current = '#catalog-results .catalog-card[aria-current="step"]';

function seeded(read = []) {
  let state = createList(createEmptyState(), {
    id: 'timeline-first', name: 'Browser Check Order', catalogId: 'browser-check', itemIds: FIRST,
  });
  for (const id of read) state = markRead(state, id, true, 1);
  return state;
}

async function openTimeline(page, state, width = 1280, height = 900) {
  await page.setViewport({ width, height });
  await page.goto('about:blank');
  await page.goto(`${page.__origin}/`, { waitUntil: 'load' });
  await page.evaluate((key, value) => {
    localStorage.clear();
    if (value) localStorage.setItem(key, JSON.stringify(value));
    localStorage.setItem('mrt.settings', JSON.stringify({ covers: false, theme: 'dark' }));
  }, KEY, state);
  await page.goto('about:blank');
  await page.goto(`${page.__origin}/#/catalog`, { waitUntil: 'load' });
  await page.waitForSelector(`${current} [data-timeline-position="current"]`, { timeout: 15000 });
  await page.waitForFunction(() => document.querySelector('#catalog-results [data-timeline-stop]'));
}

const readBar = (page) => page.evaluate(() => {
  const section = document.querySelector('#catalog-next');
  const shown = (node) => Boolean(node && !node.hidden && node.checkVisibility({ visibilityProperty: true }));
  const go = document.querySelector('#catalog-next-go');
  const box = go?.getBoundingClientRect();
  return {
    shown: shown(section),
    heading: document.querySelector('#catalog-next-h')?.textContent.trim() ?? null,
    stop: shown(document.querySelector('#catalog-next-stop')) ? document.querySelector('#catalog-next-stop').textContent.trim() : null,
    progress: shown(document.querySelector('#catalog-next-progress')) ? document.querySelector('#catalog-next-progress').textContent.trim() : null,
    go: shown(go) ? go.textContent.trim() : null,
    goHeight: box?.height ?? 0,
    height: section?.getBoundingClientRect().height ?? 0,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
});

const readStops = (page) => page.$$eval('#catalog-results .catalog-card', (cards) => cards.map((card) => ({
  story: card.dataset.story,
  current: card.getAttribute('aria-current') === 'step',
  number: card.querySelector('[data-timeline-stop] .timeline-stop-number')?.textContent.trim() ?? null,
  status: card.querySelector('[data-timeline-stop] .timeline-stop-status')?.textContent.trim() ?? null,
  check: Boolean(card.querySelector('[data-timeline-stop] .timeline-stop-status svg')),
})));

export const timelineNextStop = {
  id: 'timeline-next-stop',
  title: 'the Modern Timeline names the next stop, numbers every stop and marks what is read',
  async run(page, t) {
    await openTimeline(page, null);
    const fresh = await readBar(page);
    const freshStops = await readStops(page);
    t.check('with nothing read the Continue bar stays hidden', !fresh.shown, JSON.stringify(fresh));
    const numbers = freshStops.map((stop) => stop.number).filter(Boolean);
    t.check('every stop is numbered once, rising down the page from Stop 1',
      numbers[0] === 'Stop 1' && numbers.every((value, index) => value === `Stop ${index + 1}`)
      && freshStops.every((stop) => !stop.status), JSON.stringify(freshStops.slice(0, 4)));

    await openTimeline(page, seeded([FIRST[0]]));
    const partial = await readBar(page);
    const partialStops = await readStops(page);
    const total = numbers.length;
    t.check('a stop partly read names itself as the next stop with its progress',
      partial.shown && partial.heading === 'Your next stop'
      && partial.stop === `Stop 1 of ${total}: Browser Check Order`
      && partial.progress === '1 of 3 read' && partial.go === 'Go to this stop',
      JSON.stringify(partial));
    t.check('the current stop stays marked without repeating the next-stop progress on cards',
      partialStops.filter((stop) => stop.current).length === 1 && partialStops[0].current
      && partialStops.every((stop) => !stop.status), JSON.stringify(partialStops.slice(0, 3)));

    await page.$eval('#catalog-next-go', (button) => button.click());
    await page.waitForFunction((selector) => document.activeElement?.closest(selector), {}, current);
    t.check('Go to this stop moves focus to the current card', true);

    await page.$eval('#catalog-q', (input) => {
      input.value = 'zzzz no such stop';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForFunction((selector) => !document.querySelector(selector)?.checkVisibility(), { timeout: 5000 }, current)
      .catch(() => {});
    t.check('a search that matches nothing hides the current stop',
      await page.evaluate((selector) => !document.querySelector(selector)?.checkVisibility(), current));
    await page.$eval('#catalog-next-go', (button) => button.click());
    await page.waitForFunction((selector) => document.activeElement?.closest(selector)?.checkVisibility(),
      { timeout: 5000 }, current).catch(() => {});
    t.check('when a search hides the stop, Go to this stop clears it and still lands on the stop',
      await page.evaluate((selector) => Boolean(document.activeElement?.closest(selector)?.checkVisibility()), current),
      await page.evaluate(() => JSON.stringify({ q: document.querySelector('#catalog-q')?.value, focus: document.activeElement?.outerHTML.slice(0, 120) })));

    await openTimeline(page, seeded(FIRST));
    const advanced = await readBar(page);
    const advancedStops = await readStops(page);
    const done = advancedStops.find((stop) => stop.story === 'list:browser-check');
    t.check('a finished stop moves the bar on, with no progress line for a stop not started',
      advanced.shown && advanced.stop?.startsWith(`Stop 2 of ${total}: `) && advanced.progress === null,
      JSON.stringify(advanced));
    t.check('the bar keeps one height whether or not the stop is started, so the stops below never shift',
      advanced.height > 0 && Math.abs(advanced.height - partial.height) < 0.5, JSON.stringify([partial.height, advanced.height]));
    t.check('the finished stop says Read with a check, and the next stop says nothing yet',
      done?.status === 'Read' && done.check
      && !advancedStops.find((stop) => stop.current)?.status, JSON.stringify(advancedStops.slice(0, 3)));

    await openTimeline(page, seeded([FIRST[0]]), 390, 844);
    const narrow = await readBar(page);
    t.check('390px: the bar fits without widening the page and its button is a full target',
      narrow.shown && !narrow.overflow && narrow.goHeight >= 44, JSON.stringify(narrow));
  },
};

export const sourceLinkReach = {
  id: 'source-link-reach',
  title: 'each Source of link on a catalog card is a full-height target without moving the card',
  async run(page, t) {
    for (const [width, height] of [[1280, 900], [390, 844]]) {
      await openTimeline(page, null, width, height);
      const links = await page.$$eval('#catalog-results .result-source a', (nodes) => nodes
        .filter((node) => node.checkVisibility())
        .map((node) => {
          const box = node.getBoundingClientRect();
          const text = node.closest('.result-source').getBoundingClientRect();
          return { height: box.height, line: text.height };
        }));
      t.check(`${width}px: at least one Source of link is drawn`, links.length > 0);
      t.check(`${width}px: every Source of link is at least 44 pixels tall`,
        links.length > 0 && links.every((link) => link.height >= 44), JSON.stringify(links.slice(0, 3)));
      t.check(`${width}px: the padding reaches past the line rather than growing it`,
        links.every((link) => link.line < 44), JSON.stringify(links.slice(0, 3)));
      t.check(`${width}px: the page does not widen`,
        await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    }
  },
};

export const homeFrontDoor = {
  id: 'home-front-door',
  title: 'Home leads with the Modern Timeline card, and the guide card offers the starting point first',
  async run(page, t) {
    // Owner, 2026-12-28: the Modern Timeline leads Explore as a full-width card on a desktop, its title
    // first with "Recommended journey" beneath, and the guide card no longer repeats it, so Find a
    // starting point is the guide card's one filled button whether or not anything is saved. Critic's
    // Picks took the lead on 2026-12-31 (home-category-gateway checks it), so this fixture, which
    // recommends nothing, holds the Timeline's lead as the layout Home falls back to.
    const readDoor = () => page.evaluate(() => {
      const find = document.querySelector('#home-find-start');
      const lead = document.querySelector('#home-primary-paths [data-category="timeline"]');
      const items = [...document.querySelectorAll('#home-primary-paths > li')];
      const grid = document.querySelector('#home-primary-paths').getBoundingClientRect();
      const boxes = items.map((item) => item.getBoundingClientRect());
      const title = lead?.querySelector('.home-path-title');
      const label = lead?.querySelector('.home-path-label');
      return {
        start: document.querySelector('#home-start-timeline') !== null,
        guideTimeline: document.querySelector('#home-new-reader').textContent.includes('Modern Timeline'),
        findPrimary: Boolean(find?.classList.contains('primary')),
        findVisible: Boolean(find?.checkVisibility()),
        leadFirst: items[0]?.contains(lead) ?? false,
        titleFirst: Boolean(title && label && (title.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING)
          && label.textContent.trim() === 'Recommended journey'
          && title.getBoundingClientRect().bottom <= label.getBoundingClientRect().top + 1),
        noCount: document.querySelector('#home-categories .home-path-count') === null,
        leadSpans: Math.abs(boxes[0].width - grid.width) <= 1,
        restShareRow: boxes.length === 4 && boxes.slice(1).every((box) => Math.abs(box.top - boxes[1].top) <= 1)
          && boxes[1].top >= boxes[0].bottom,
        stacked: boxes.every((box, index) => index === 0 || box.top >= boxes[index - 1].bottom),
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    });
    const openHome = async (state, width) => {
      await page.setViewport({ width, height: 900 });
      await page.goto('about:blank');
      await page.goto(`${page.__origin}/`, { waitUntil: 'load' });
      await page.evaluate((key, value) => {
        localStorage.clear();
        if (value) localStorage.setItem(key, JSON.stringify(value));
      }, KEY, state);
      await page.goto('about:blank');
      await page.goto(`${page.__origin}/#/home`, { waitUntil: 'load' });
      await page.waitForSelector('#home-primary-paths [data-category="timeline"]', { timeout: 15000 });
    };

    for (const [state, name] of [[null, 'with nothing saved'], [seeded(), 'with a saved list']]) {
      for (const width of [1280, 390]) {
        await openHome(state, width);
        const door = await readDoor();
        t.check(`${width}px ${name}: Find a starting point is the guide card's filled button and the card does not repeat the Timeline`,
          !door.start && !door.guideTimeline && door.findPrimary && door.findVisible && !door.overflow, JSON.stringify(door));
        t.check(`${width}px ${name}: the Modern Timeline card leads Explore, title first, with no count`,
          door.leadFirst && door.titleFirst && door.noCount, JSON.stringify(door));
        t.check(width === 1280
          ? `${width}px ${name}: the Modern Timeline card takes the full row and the other three share the next`
          : `${width}px ${name}: the four Explore cards stack in one column`,
        width === 1280 ? door.leadSpans && door.restShareRow : door.stacked && door.leadSpans, JSON.stringify(door));
      }
    }
    await page.$eval('#home-primary-paths [data-category="timeline"]', (link) => link.click());
    await page.waitForSelector('#view-catalog:not([hidden])', { timeout: 15000 });
    t.check('the Modern Timeline card opens the Timeline', await page.evaluate(() => location.hash.startsWith('#/catalog')));
  },
};

export const timelineNextMutations = [
  {
    id: 'timeline-next-never-shown',
    breaks: 'timeline-next-stop',
    why: 'the bar must appear once something on the Timeline is read',
    rewriteCatalogView: (source) => source.replace(
      'nodes.section.hidden = !started || (!complete && !stop);',
      'nodes.section.hidden = true;',
    ),
  },
  {
    id: 'timeline-stop-progress-dropped',
    breaks: 'timeline-next-stop',
    why: 'the bar and the current card must say how much of a partly read stop is read',
    rewriteCatalogView: (source) => source.replace(
      'read: progress.read,',
      'read: 0,',
    ),
  },
  {
    id: 'source-link-reach-removed',
    breaks: 'source-link-reach',
    why: 'without its own padding a Source of link is one line of text tall',
    rewriteStyles: (source) => source.replace(
      '.result-source a { padding-block: var(--source-link-reach); }',
      '.result-source a { }',
    ),
  },
  {
    id: 'home-lead-card-unspanned',
    breaks: 'home-front-door',
    why: 'on a desktop with no picks the Modern Timeline card must take the full row above the other three',
    rewriteStyles: (source) => source.replace(
      '#home-categories .home-paths-primary:not(:has([data-category="critics-picks"])) > li:has(> [data-category="timeline"]) { grid-column: 1 / -1; }',
      '',
    ),
  },
];
