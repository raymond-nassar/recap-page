import { SCHEMA_VERSION } from '../src/js/lib/model.js';

// The harness serves its own small comic list in place of every catalog list's file, so the rows
// are read from the page rather than from the shipped data.
let visit = 0;
const opener = '#modern-timeline-feature [data-story="list:setup-to-modern-timeline"] [data-act="preview"]';

async function openPreview(page, covers) {
  const response = await page.goto(`${page.__origin}/?rows=${covers ? 'on' : 'off'}&visit=${visit += 1}#/catalog`, { waitUntil: 'load' });
  if (!response?.ok()) throw new Error('Preview rows page did not load');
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

    await page.setViewport({ width: 1280, height: 900 });
    coverRequests.length = 0;
    await openPreview(page, false);
    const off = await readRows(page);
    t.check('Covers off hides every preview cover and requests no cover image',
      off.every((row) => !row.coverShown) && coverRequests.length === 0, JSON.stringify(coverRequests.slice(0, 3)));
    t.check('Covers off keeps the Read mark and one keyboard stop per row',
      off[0].mark === '\u2713 Read' && off.every((row) => row.focusable === 1));
  },
};
