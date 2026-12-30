import { SCHEMA_VERSION } from '../src/js/lib/model.js';

// The harness serves its own small comic list in place of every catalog list's file, so the rows
// are read from the page rather than from the shipped data.
let visit = 0;
const opener = '#modern-timeline-feature [data-story="list:setup-to-modern-timeline"] [data-act="preview"]';

// The setup guide sits in a closed "Earlier stories (optional)" disclosure on the Modern Timeline
// (owner decision, 2026-12-29), so a reader opens it before its card is reachable.
async function openSetup(page) {
  const summary = '#modern-timeline-feature .setup-guide-disclosure > summary';
  await page.waitForSelector(summary, { visible: true });
  await page.$eval(summary, (node) => { if (!node.parentElement.open) node.click(); });
}

async function openPreview(page, covers) {
  const response = await page.goto(`${page.__origin}/?rows=${covers ? 'on' : 'off'}&visit=${visit += 1}#/catalog`, { waitUntil: 'load' });
  if (!response?.ok()) throw new Error('Preview rows page did not load');
  await openSetup(page);
  await page.waitForSelector(opener, { visible: true });
  await page.$eval(opener, (button) => button.click());
  await page.waitForFunction(() => document.querySelector('#preview')?.open
    && document.querySelector('#preview-body .preview-issue-link'));
}

function readRows(page) {
  return page.$$eval('#preview-body li', (rows) => rows.filter((row) => row.querySelector('.preview-issue-link'))
    .map((row) => {
      const link = row.querySelector('.preview-issue-link');
      const cover = row.querySelector('.preview-cov');
      const focusable = [...row.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')]
        .filter((node) => node.tabIndex >= 0 && node.checkVisibility());
      const mark = row.querySelector('.preview-read');
      return {
        href: link.getAttribute('href'),
        title: link.textContent,
        clamp: getComputedStyle(link).webkitLineClamp,
        coverHidden: cover?.getAttribute('aria-hidden') === 'true',
        coverAlt: cover?.querySelector('img')?.getAttribute('alt'),
        coverShown: Boolean(cover?.checkVisibility()),
        coverFocusable: Boolean(cover && [...cover.querySelectorAll('*')].some((node) => node.tabIndex >= 0)),
        focusable: focusable.length,
        firstFocusable: focusable[0] === link,
        mark: mark?.textContent ?? null,
        markVisible: Boolean(mark?.checkVisibility()),
      };
    }));
}

async function checkComparison(page, t) {
  const root = '#preview-compare';
  const base = 'browser-check-three-short';
  const other = 'browser-check-three-main';
  const distant = 'browser-check-two';
  const suggested = `${root} button[aria-label="Compare with Third Stop: The Long Way"]`;
  await page.evaluateOnNewDocument((baseId, otherId, distantId) => {
    const mode = new URL(location.href).searchParams.get('compare');
    if (!mode) return;
    const original = window.fetch.bind(window);
    const fixture = new Map([[baseId, 'comparison_base.json'], [otherId, 'comparison_other.json'],
      [distantId, 'comparison_distant.json']]);
    const row = (issueId) => ({ issueId, title: `Comparison Comic ${issueId}` });
    window.__compareRequests = { base: 0, other: 0, distant: 0 };
    window.fetch = async (input, init) => {
      const path = String(input?.url ?? input);
      if (path.endsWith('data/catalog.json')) {
        const catalog = await (await original(input, init)).json();
        return Response.json({ ...catalog, lists: catalog.lists.map((list) => ({
          ...list, file: fixture.get(list.id) ?? list.file,
        })) });
      }
      if (path.endsWith(fixture.get(baseId))) {
        const attempt = ++window.__compareRequests.base;
        const id = mode === 'base-mismatch' && attempt === 1 ? otherId : baseId;
        return Response.json({ id, items: [row(82501), row(82501), row(82502)] });
      }
      if (path.endsWith(fixture.get(otherId))) {
        if (++window.__compareRequests.other === 1 && mode !== 'base-mismatch') return new Response(null, { status: 503 });
        const extras = Array.from({ length: 21 }, (_, i) => row(82503 + i));
        return Response.json({ id: otherId, items: [row(82501), ...extras, extras[0],
          { ...row(-82524), placeholder: true }] });
      }
      if (path.endsWith(fixture.get(distantId))) {
        window.__compareRequests.distant += 1;
        return new Promise((resolve) => {
          window.__finishDistant = () => resolve(Response.json({ id: distantId, items: [row(82501)] }));
        });
      }
      return original(input, init);
    };
  }, base, other, distant);
  await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('mrt.state.v2'));
    state.read[82503] = 123456789;
    localStorage.setItem('mrt.state.v2', JSON.stringify(state));
  });
  await page.setViewport({ width: 320, height: 800 });
  await page.emulateMediaFeatures([{ name: 'forced-colors', value: 'active' }, { name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.goto(`${page.__origin}/?compare=1#/preview/${base}`, { waitUntil: 'load' });
  await page.waitForSelector('#preview[open] #preview-body .preview-issue-link');
  const before = await page.$eval(root, (details) => ({
    state: localStorage.getItem('mrt.state.v2'),
    open: details.open, requests: { ...window.__compareRequests },
  }));
  t.check('Preview loads only its own list and starts with comparison closed',
    !before.open && before.requests.base === 1 && before.requests.other === 0, JSON.stringify(before.requests));
  await page.focus(`${root} > summary`);
  await page.keyboard.press('Enter');
  await page.waitForSelector(suggested, { visible: true });
  t.check('opening comparison keeps focus and suggests its other edition first',
    await page.$eval(root, (details) => details.querySelector('summary') === document.activeElement
      && details.querySelector('h3')?.textContent === 'Other versions of this guide'));

  const search = (value) => page.$eval('#preview-guide-search', (input, text) => {
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
  await search('no-such-reading-guide');
  t.check('a name search with no matches keeps the suggested edition and explains the empty search',
    await page.$eval(root, (details) => details.querySelectorAll('.guide-compare-choices button').length === 1
      && details.querySelector('.guide-compare-search-status').textContent === 'No guides match that name. Try different words.'));
  await search('a');
  t.check('a broad search caps the matching rows at 10, apart from the suggested edition',
    await page.$eval(root, (details) => details.querySelectorAll('.guide-compare-choices button').length === 11
      && details.querySelector('.guide-compare-search-status').textContent
        === 'Only the first 10 matches are shown. Add another word to narrow the list.'));
  await search('SECOND STOP');
  const pickDistant = `${root} button[aria-label="Compare with Second Stop"]`;
  await page.waitForSelector(pickDistant, { visible: true });

  await page.focus(suggested);
  await page.keyboard.press('Enter');
  const retry = `${root} .guide-compare-actions button`;
  await page.waitForSelector(retry, { visible: true });
  t.check('a comparison load failure keeps the search and focuses a retry without rendering counts',
    await page.$eval(retry, (button) => button === document.activeElement
      && document.querySelector('.guide-compare-result').childElementCount === 0
      && document.querySelector('#preview-guide-search').value === 'SECOND STOP'));
  await page.keyboard.press('Enter');
  const result = `${root} .guide-compare-result`;
  await page.waitForFunction(() => document.activeElement?.textContent === 'Guide comparison');
  const counts = await page.$eval(result, (node) => ({
    counts: [...node.querySelectorAll(':scope > div')].map((group) => [...group.querySelectorAll(':scope > p')].map((p) => p.textContent)),
    gap: node.textContent.includes("We couldn't tell which comics some entries in Third Stop: The Long Way refer to, so they're not counted."),
    requests: { ...window.__compareRequests },
  }));
  t.check('retry reuses the base payload and compares distinct exact comics and shared read marks',
    JSON.stringify(counts.counts) === JSON.stringify([['1 comic'], ['1 comic', '1 not marked read'], ['21 comics', '20 not marked read']])
    && counts.gap && counts.requests.base === 1 && counts.requests.other === 2, JSON.stringify(counts));

  const extras = `${result} > div:last-child details`;
  await page.$eval(`${extras} > summary`, (summary) => summary.click());
  const more = `${extras} button[aria-label="Show more comics: Only in Third Stop: The Long Way"]`;
  await page.waitForSelector(more, { visible: true });
  t.check('expanding a group initially renders only 20 names',
    await page.$$eval(`${extras} li`, (titles) => titles.length === 20));
  await page.$eval(more, (button) => button.click());
  t.check('paging appends the last distinct comic, announces it, and keeps focus nearby',
    await page.$eval(extras, (detail) => detail.querySelectorAll('li').length === 21
      && detail.querySelector('[role="status"]').textContent === 'Showing 21 of 21 comics.'
      && document.activeElement === detail.querySelector('li:last-child')));
  const layout = await page.$eval(root, (details) => ({
    overflow: details.closest('dialog').scrollWidth - details.closest('dialog').clientWidth,
    controls: [...details.querySelectorAll('summary, input, button:not([hidden])')]
      .filter((node) => node.checkVisibility()).every((node) => node.getBoundingClientRect().height >= 44),
  }));
  t.check('320px forced colors: the comparison fits the modal and retains full-height controls',
    layout.overflow <= 1 && layout.controls, JSON.stringify(layout));

  await page.$eval(pickDistant, (button) => button.click());
  await page.waitForFunction(() => window.__compareRequests.distant === 1);
  await page.focus(`${root} > summary`);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !document.querySelector('#preview-compare').open);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => {
    window.__finishDistant();
    resolve();
  }))));
  await page.keyboard.press('Enter');
  t.check('folding during a pending selection keeps the search and does not paint its late response',
    await page.$eval(root, (details) => details.open && details.querySelector('input').value === 'SECOND STOP'
      && !details.querySelector('.guide-compare-result h3')));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#preview')?.open);
  t.check('comparison leaves saved data unchanged',
    await page.evaluate((state) => localStorage.getItem('mrt.state.v2') === state, before.state));

  await page.goto(`${page.__origin}/?compare=base-mismatch#/preview/${base}`, { waitUntil: 'load' });
  await page.waitForSelector('#preview[open] #preview-body .preview-issue-link');
  await page.$eval(`${root} > summary`, (summary) => summary.click());
  await page.waitForSelector(suggested, { visible: true });
  await page.$eval(suggested, (button) => button.click());
  await page.waitForSelector(retry, { visible: true });
  await page.$eval(retry, (button) => button.click());
  await page.waitForSelector(`${result} h3`, { visible: true });
  t.check('a mismatched base order can retry through Preview and then produce counts',
    await page.evaluate(() => window.__compareRequests.base === 2 && window.__compareRequests.other === 2));
}

export const previewRows = {
  id: 'preview-rows',
  title: 'Preview rows show a decorative cover and Read mark, and a comic opened from them names Modern Timeline',
  async run(page, t) {
    await page.evaluateOnNewDocument(() => {
      const covers = new URL(location.href).searchParams.get('rows');
      if (covers) localStorage.setItem('mrt.settings', JSON.stringify({ covers: covers === 'on' }));
    });
    const coverRequests = [];
    page.on('request', (request) => {
      if (new URL(request.url()).hostname === 'i.annihil.us') coverRequests.push(request.url());
    });

    await page.setViewport({ width: 1280, height: 900 });
    await openPreview(page, true);
    const unread = await readRows(page);
    t.check('with nothing read, no row carries Read and no summary is shown',
      unread.length > 1 && unread.every((row) => row.mark === null)
      && await page.$$eval('#preview-body .preview-read-summary', (nodes) => nodes.length === 0),
      JSON.stringify(unread.map((row) => row.mark)));
    const firstHref = unread[0].href;
    const readId = Number(/#\/issue\/(\d+)/.exec(firstHref)?.[1]);
    await page.evaluate((schemaVersion, id) => {
      localStorage.setItem('mrt.state.v2', JSON.stringify({
        schemaVersion, issues: {}, lists: {}, listOrder: [], active: null,
        read: { [id]: 123456789 }, notes: {}, overrides: {},
      }));
    }, SCHEMA_VERSION, readId);

    for (const [width, height] of [[1280, 900], [390, 844]]) {
      await page.setViewport({ width, height });
      await openPreview(page, true);
      const before = await page.evaluate(() => localStorage.getItem('mrt.state.v2'));
      const rows = await readRows(page);
      t.check(`${width}px: every row has a decorative cover hidden from assistive technology and the keyboard`,
        rows.every((row) => row.coverHidden && row.coverAlt === '' && row.coverShown && !row.coverFocusable),
        JSON.stringify(rows.slice(0, 2)));
      t.check(`${width}px: each row is one keyboard stop, its title link`,
        rows.every((row) => row.focusable === 1 && row.firstFocusable), JSON.stringify(rows.map((row) => row.focusable)));
      t.check(`${width}px: only the comic already read carries the check mark and Read`,
        rows[0].mark === '\u2713 Read' && rows[0].markVisible && rows.slice(1).every((row) => row.mark === null),
        JSON.stringify(rows.map((row) => row.mark)));
      t.check(`${width}px: the summary counts what is read, above the list`,
        await page.$eval('#preview-body', (body) => {
          const summary = body.querySelector('.preview-read-summary');
          const list = body.querySelector('ol');
          return summary?.textContent === `1 of ${list?.querySelectorAll('.preview-issue-link').length} read`
            && Boolean(summary.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING);
        }));
      t.check(`${width}px: titles are clamped to two lines and keep their full text`,
        rows.every((row, index) => row.clamp === '2' && row.title === unread[index].title && row.title.length > 0));
      t.check(`${width}px: opening Preview writes nothing to saved data`,
        await page.evaluate((state) => localStorage.getItem('mrt.state.v2') === state, before));

      await page.$eval(`#preview-body .preview-issue-link[href="${firstHref}"]`, (link) => link.click());
      await page.waitForSelector('#view-issue:not([hidden])');
      const crumbs = await page.$$eval('#view-issue .breadcrumb li', (items) => items.map((item) => item.textContent.trim()));
      t.check(`${width}px: a comic opened from the Setup preview names Home / Modern Timeline`,
        crumbs[0] === 'Home' && crumbs[1] === 'Modern Timeline', JSON.stringify(crumbs));
      await page.goBack();
      await page.waitForFunction((href) => document.querySelector('#preview')?.open
        && document.activeElement?.getAttribute('href') === href, {}, firstHref);
      t.check(`${width}px: Back reopens the preview with focus on the comic's link`, true);
    }

    // The card's visible Preview (E4.9) is a second way to the same preview the title opens, for a
    // reader who does not guess that a heading is a button.
    const visible = '#modern-timeline-feature [data-story="list:setup-to-modern-timeline"] .catalog-card-preview-action';
    for (const [width, height] of [[1280, 900], [390, 844]]) {
      await page.setViewport({ width, height });
      const response = await page.goto(`${page.__origin}/?rows=on&visit=${visit += 1}#/catalog`, { waitUntil: 'load' });
      if (!response?.ok()) throw new Error('Visible Preview page did not load');
      await openSetup(page);
      await page.waitForSelector(visible, { visible: true });
      const button = await page.$eval(visible, (node) => {
        const rect = node.getBoundingClientRect();
        return {
          text: node.textContent.trim(), name: node.getAttribute('aria-label'), height: rect.height,
          left: rect.left, right: rect.right, viewport: innerWidth, page: document.documentElement.scrollWidth,
        };
      });
      t.check(`${width}px: the setup card shows a visible Preview named for its list, whole and full size`,
        button.text === 'Preview' && button.name === 'Preview Setup to Modern Timeline' && button.height >= 44
        && button.left >= 0 && button.right <= button.viewport && button.page <= button.viewport,
        JSON.stringify(button));
      // A real press focuses the button first; a scripted click alone would not.
      await page.$eval(visible, (node) => { node.focus(); node.click(); });
      await page.waitForFunction(() => document.querySelector('#preview')?.open
        && document.querySelector('#preview-body .preview-issue-link'));
      const opened = await page.evaluate(() => ({
        heading: document.querySelector('#preview-h')?.textContent.trim(),
        first: document.querySelector('#preview-body .preview-issue-link')?.getAttribute('href'),
      }));
      await page.$eval('#preview-close', (node) => node.click());
      await page.waitForFunction(() => !document.querySelector('#preview')?.open);
      const returned = await page.evaluate((selector) => ({
        same: document.activeElement === document.querySelector(selector),
        active: document.activeElement?.outerHTML.slice(0, 160),
      }), visible);
      t.check(`${width}px: the visible Preview opens the Setup preview and Close returns focus to it`,
        opened.heading === 'Setup to Modern Timeline' && opened.first === firstHref && returned.same,
        JSON.stringify({ opened, returned }));
    }

    await page.setViewport({ width: 1280, height: 900 });
    coverRequests.length = 0;
    await openPreview(page, false);
    const off = await readRows(page);
    t.check('Covers off hides every preview cover and requests no cover image',
      off.every((row) => !row.coverShown) && coverRequests.length === 0, JSON.stringify(coverRequests.slice(0, 3)));
    t.check('Covers off keeps the Read mark and one keyboard stop per row',
      off[0].mark === '\u2713 Read' && off.every((row) => row.focusable === 1));
    await checkComparison(page, t);
  },
};
