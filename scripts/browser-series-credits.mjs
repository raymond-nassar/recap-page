// Advanced search on the Search page: one series as a whole-volume table of writers and story
// artists, with include and exclude filters. The real series index finds the series; the comics
// service is stubbed, so the scenario runs offline and controls which credits are missing.

const GEN_X = 6256;
const X_FORCE = 3633;
const W = (name) => ({ name, role: 'writer' });
const P = (name) => ({ name, role: 'penciler' });
const C = (name) => ({ name, role: 'cover artist' });
const FIXTURES = {
  [GEN_X]: [
    { id: 90001, number: '-1', creators: [W('Scott Lobdell'), P('Chris Bachalo')] },
    { id: 90002, number: '1', creators: [W('Scott Lobdell'), P('Chris Bachalo'), C('Chris Bachalo')] },
    { id: 90003, number: '2', creators: [W('Scott Lobdell'), C('Chris Bachalo')] },
    { id: 90004, number: '3', creators: [] },
    { id: 90005, number: '4', creators: [W('Scott Lobdell'), W('Jay Faerber'), P('Terry Dodson')] },
  ],
  [X_FORCE]: Array.from({ length: 12 }, (_, i) => ({
    id: 91000 + i, number: String(i + 1), creators: [W('Fabian Nicieza'), P('Greg Capullo')],
  })),
};

export const seriesCredits = {
  id: 'series-credits',
  title: 'Advanced search shows a whole series as a credits table with honest filters and stopping',
  async run(page, t) {
    const errors = [];
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewport({ width: 1280, height: 900 });
    await page.evaluateOnNewDocument((fixtures, slowSeries) => {
      localStorage.setItem('mrt.settings', JSON.stringify({ covers: false }));
      const real = window.fetch.bind(window);
      const byIssue = new Map();
      for (const [seriesId, rows] of Object.entries(fixtures)) {
        for (const row of rows) byIssue.set(row.id, { ...row, seriesId: Number(seriesId) });
      }
      window.__seriesCreditsRequests = [];
      const json = (body) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
      const shape = (row, withCredits) => ({
        id: row.id,
        title: `Fixture #${row.number}`,
        issueNumber: row.number,
        seriesId: row.seriesId,
        ...(withCredits ? { creators: row.creators } : {}),
      });
      window.fetch = (input, init) => {
        const url = new URL(typeof input === 'string' ? input : input.url, location.href);
        if (url.origin === location.origin) return real(input, init);
        window.__seriesCreditsRequests.push(url.pathname);
        const list = /\/series\/(\d+)\/issues$/.exec(url.pathname);
        if (list) {
          const rows = fixtures[list[1]] ?? [];
          return Promise.resolve(json({
            items: rows.map((row) => shape({ ...row, seriesId: Number(list[1]) }, false)),
            total: rows.length,
            has_next: false,
          }));
        }
        const one = /\/issues\/(\d+)$/.exec(url.pathname);
        if (one && byIssue.has(Number(one[1]))) {
          const row = byIssue.get(Number(one[1]));
          const reply = () => json(shape(row, true));
          if (row.seriesId !== slowSeries) return Promise.resolve(reply());
          // The slow series answers each issue after a pause, so Stop can land mid-load.
          return new Promise((resolve, reject) => {
            const timer = setTimeout(() => resolve(reply()), 400);
            init?.signal?.addEventListener('abort', () => {
              clearTimeout(timer);
              reject(new DOMException('Aborted', 'AbortError'));
            });
          });
        }
        return Promise.resolve(new Response('{}', { status: 404 }));
      };
    }, FIXTURES, X_FORCE);

    await page.goto(`${page.__origin}/#/add`, { waitUntil: 'load' });
    await page.waitForSelector('#search-advanced');
    const closed = await page.$eval('#search-advanced', (node) => ({
      open: node.open, summary: node.querySelector('summary')?.textContent.trim(),
    }));
    t.check('Advanced search starts closed under Search', closed.open === false && Boolean(closed.summary),
      JSON.stringify(closed));
    await page.$eval('#search-advanced summary', (node) => node.click());
    await page.waitForSelector('#series-credits-q', { visible: true });

    const clearing = await page.evaluate(() => ['#search-q', '#series-credits-q'].map((selector) => {
      const input = document.querySelector(selector);
      const button = input.parentElement.querySelector('.field-clear');
      const before = Boolean(button) && button.hidden;
      input.value = 'Gen';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const shown = Boolean(button) && !button.hidden && button.getAttribute('aria-label') === 'Clear search';
      button?.click();
      return { selector, before, shown, emptied: input.value === '', hidden: Boolean(button?.hidden), focused: document.activeElement === input };
    }));
    t.check('Search and the series field each get a Clear search button that empties the field and keeps focus there',
      clearing.every((c) => c.before && c.shown && c.emptied && c.hidden && c.focused), JSON.stringify(clearing));

    const find = async (query) => {
      await page.$eval('#series-credits-q', (node, value) => { node.value = value; }, query);
      await page.$eval('.series-credits-find', (node) => node.requestSubmit());
    };
    await find('Generation X');
    await page.waitForSelector(`#series-credits [data-series="${GEN_X}"]`);
    await page.$eval(`#series-credits [data-series="${GEN_X}"]`, (node) => node.click());
    await page.waitForFunction(() => document.querySelectorAll('#series-credits .series-credits-table tbody tr').length === 5);

    const readTables = () => page.$$eval('#series-credits .series-credits-table', (nodes) => nodes.map((table) => ({
      caption: table.caption?.textContent.trim(),
      rows: [...table.tBodies[0].rows].map((row) => [...row.cells].map((cell) => ({
        text: cell.textContent.trim(), missing: cell.classList.contains('series-credits-missing'),
      }))),
    })));
    const full = await readTables();
    const rows = full[0]?.rows ?? [];
    t.check('the whole volume is one table in issue order, starting with #-1',
      full.length === 1 && rows.map((row) => row[0].text).join(' ') === '#-1 #1 #2 #3 #4',
      JSON.stringify(full));
    t.check('co-writers are both listed and cover credits never fill the artist column',
      rows[4]?.[1].text === 'Scott Lobdell, Jay Faerber' && rows[2]?.[2].missing && rows[2]?.[1].text === 'Scott Lobdell',
      JSON.stringify(rows.slice(2)));
    t.check('an issue with no credits keeps its row with both cells marked missing',
      rows[3]?.[1].missing && rows[3]?.[2].missing, JSON.stringify(rows[3]));
    const header = await page.$eval('#series-credits .series-credits-table', (table) => ({
      cols: [...table.tHead.rows[0].cells].map((cell) => cell.getAttribute('scope')),
      rowHeads: [...table.tBodies[0].rows].every((row) => row.cells[0].tagName === 'TH' && row.cells[0].getAttribute('scope') === 'row'),
    }));
    t.check('the table has column and row headers', header.cols.join() === 'col,col,col' && header.rowHeads,
      JSON.stringify(header));
    const status = await page.$eval('#series-credits .series-credits-status', (node) => node.textContent.trim());
    const retryShown = await page.$$eval('#series-credits .series-credits-actions button', (nodes) => nodes.filter((node) => !node.hidden).length);
    t.check('a complete load says so and offers nothing to retry', /5/.test(status) && retryShown === 0,
      JSON.stringify({ status, retryShown }));

    await page.select('#series-credits-artist', 'Chris Bachalo');
    const byArtist = await readTables();
    t.check('an artist filter keeps confirmed matches apart from issues with no story art recorded',
      byArtist.length === 2
      && byArtist[0].rows.map((row) => row[0].text).join(' ') === '#-1 #1'
      && byArtist[1].rows.map((row) => row[0].text).join(' ') === '#2 #3',
      JSON.stringify(byArtist.map((table) => [table.caption, table.rows.map((row) => row[0].text)])));

    await page.select('#series-credits-artist', '');
    await page.select('#series-credits-writer-mode', 'exclude');
    await page.select('#series-credits-writer', 'Jay Faerber');
    const notFaerber = await readTables();
    t.check('excluding a co-writer removes the co-written issue and leaves the unknown one separate',
      notFaerber[0]?.rows.map((row) => row[0].text).join(' ') === '#-1 #1 #2'
      && notFaerber[1]?.rows.map((row) => row[0].text).join(' ') === '#3',
      JSON.stringify(notFaerber.map((table) => table.rows.map((row) => row[0].text))));

    await page.select('#series-credits-artist-mode', 'include');
    await page.select('#series-credits-artist', 'Terry Dodson');
    const both = await readTables();
    const noMatch = await page.$$eval('#series-credits .series-credits-tables > p', (nodes) => nodes.length);
    t.check('with both filters set, an issue must pass both, and unknowns stay apart',
      noMatch === 1 && both.length === 1 && both[0].rows.map((row) => row[0].text).join(' ') === '#2 #3',
      JSON.stringify({ noMatch, tables: both.map((table) => table.rows.map((row) => row[0].text)) }));

    await page.$eval('#series-credits .series-credits-filters button', (node) => node.click());
    const cleared = await readTables();
    const selects = await page.$$eval('#series-credits-writer, #series-credits-artist', (nodes) => nodes.map((node) => node.value));
    t.check('Clear filters restores the full table', cleared.length === 1 && cleared[0].rows.length === 5
      && selects.every((value) => value === ''), JSON.stringify({ tables: cleared.length, selects }));

    await find('X-Force (1991');
    await page.waitForSelector(`#series-credits [data-series="${X_FORCE}"]`);
    await page.$eval(`#series-credits [data-series="${X_FORCE}"]`, (node) => node.click());
    await page.waitForFunction(() => Number(document.querySelector('#series-credits progress')?.value) >= 2);
    await page.$eval('#series-credits .series-credits-actions button:not([hidden])', (node) => node.click());
    await page.waitForFunction(() => document.querySelector('#series-credits progress')?.hidden);
    const stopped = await readTables();
    const stoppedStatus = await page.$eval('#series-credits .series-credits-status', (node) => node.textContent.trim());
    const pending = stopped[0]?.rows.filter((row) => row[1].missing).length ?? 0;
    t.check('Stop keeps the loaded rows, marks the rest as not checked and calls the table incomplete',
      stopped[0]?.rows.length === 12 && pending > 0 && pending < 12 && /incomplete/i.test(stoppedStatus),
      JSON.stringify({ rows: stopped[0]?.rows.length, pending, stoppedStatus }));

    const requests = await page.evaluate(() => window.__seriesCreditsRequests);
    t.check('the panel asks the comics service only for the issue list and each issue',
      requests.every((path) => /\/series\/\d+\/issues$|\/issues\/\d+$|\/health$/.test(path)), JSON.stringify(requests.slice(0, 5)));
    t.check('no browser error', errors.length === 0, JSON.stringify(errors.slice(0, 3)));
  },
};
