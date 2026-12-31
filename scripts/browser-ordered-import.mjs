import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createEmptyState, createList, addIssuesToList, markRead, exportBackup } from '../src/js/lib/model.js';

const KEY = 'mrt.state.v2';
const DRAFT_KEY = 'mrt.import.draft.v1';
const click = (page, selector) => page.$eval(selector, (node) => node.click());
const source = '# Exact source\r\n\r\nprose stays\r\n- [x] [One](https://www.marvel.com/comics/issue/2092/)\r\n- [ ] Middle\r\n- [ ] [Three](https://www.marvel.com/comics/issue/2198/)\r\n';
const read = (page) => page.evaluate((readerKey, draftKey) => ({
  reader: JSON.parse(localStorage.getItem(readerKey)),
  draft: JSON.parse(localStorage.getItem(draftKey)),
}), KEY, DRAFT_KEY);

async function setup(page) {
  let initial = createList(createEmptyState(), { id: 'prefix', name: 'Prefix' });
  initial = addIssuesToList(initial, 'prefix', [{ issueId: 9, title: 'Original', collectedIn: 'Original edition' }]).state;
  initial = markRead(initial, 9, true, 20);
  await page.setViewport({ width: 1280, height: 900 });
  await page.evaluateOnNewDocument((seed, draftKey) => {
    if (!localStorage.getItem('mrt.state.v2')) localStorage.setItem('mrt.state.v2', JSON.stringify(seed));
    localStorage.setItem('mrt.settings', JSON.stringify({ covers: false }));
    const real = window.fetch.bind(window);
    window.fetch = (input, options) => {
      const url = new URL(typeof input === 'string' ? input : input.url, location.href);
      if (url.origin !== location.origin) window.__importRequests.push(url.pathname);
      if (url.pathname.endsWith('/search/issues')) {
        const q = url.searchParams.get('q');
        window.__importSearches.push(q);
        if (q === 'Stopped 2021' || q === 'Stopped 2') return Promise.reject(new TypeError('Fixture search stopped'));
        if (q === 'Fixture 2021') {
          const items = [{ id: 2093, title: 'Fixture (2021) #2', issueNumber: '2', seriesName: 'Fixture (2021)' }];
          const reply = () => new Response(JSON.stringify({ items }), { headers: { 'Content-Type': 'application/json' } });
          if (!window.__cblHold) return Promise.resolve(reply());
          return new Promise((_resolve, reject) => options?.signal?.addEventListener('abort', () => reject(options.signal.reason)));
        }
        const id = q === 'Draft (2026) #4' ? 4 : q === 'Draft (2026) #5' ? 5 : 2093;
        const items = [{
          id, title: q === 'Middle' ? 'Matched (2026) #2' : q, issueNumber: '2',
          ...(q === 'Fixture 2' ? { title: 'Fixture (2021) #2', seriesName: 'Fixture (2021)' } : {}),
        }];
        if (q === 'Middle') items.push({ id: 22, title: 'Alternative (2026) #2', issueNumber: '2' });
        return Promise.resolve(new Response(JSON.stringify({ items }), { headers: { 'Content-Type': 'application/json' } }));
      }
      if (window.__reviewCatalog && url.origin === location.origin && /^\/data\/(?!catalog\.json$).*\.json$/.test(url.pathname)) {
        return Promise.resolve(Response.json({ items: [{ issueId: 7, title: 'Saved #2', number: '2', seriesName: 'Saved (2021)' }] }));
      }
      if (url.origin === location.origin && sessionStorage.getItem('cblCatalogHold') && /^\/data\/(?!catalog\.json$)/.test(url.pathname)) {
        const items = [{ issueId: 2093, title: 'Fixture (2021) #2', number: '2', seriesName: 'Fixture (2021)' }];
        const reply = () => new Response(JSON.stringify({ items }), { headers: { 'Content-Type': 'application/json' } });
        if (window.__catalogReleased) return Promise.resolve(reply());
        return new Promise((resolve) => window.__catalogWaiters.push(() => resolve(reply())));
      }
      if (url.origin === location.origin) return real(input, options);
      return Promise.reject(new TypeError('Import fixture blocks other external requests'));
    };
    window.__importRequests = [];
    window.__importSearches = [];
    window.__catalogWaiters = [];
    window.__catalogReleased = false;
    window.__importFault = null;
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === draftKey && window.__importFault === 'prepare') return;
      if (key === draftKey && window.__importFault === 'checkpoint') {
        const old = JSON.parse(this.getItem(key) || 'null');
        const next = JSON.parse(value);
        if (old?.pending && next.pending === null) return;
      }
      return set.call(this, key, value);
    };
  }, exportBackup(initial), DRAFT_KEY);
  await page.goto(`${page.__origin}/#/add-import`, { waitUntil: 'load' });
  await page.waitForSelector('#view-add-import:not([hidden])');
}

async function submit(page, text = source, intoNew = false) {
  await page.evaluate((value, newList) => {
    const field = document.querySelector('#import-text');
    field.value = '';
    field.setSelectionRange(0, 0);
    const clipboard = new DataTransfer();
    clipboard.setData('text/plain', value);
    field.dispatchEvent(new ClipboardEvent('paste', { clipboardData: clipboard, bubbles: true }));
    field.value = value;
    document.querySelector('#import-text').dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector(newList ? '#import-new-list' : '#import-existing input').click();
    document.querySelector('#import-report').replaceChildren();
    document.querySelector('#form-import').requestSubmit();
  }, text, intoNew);
  await page.waitForFunction(() => document.querySelector('#import-report').textContent.length > 0);
  await page.waitForFunction(() => document.querySelector('#import-report').textContent.includes('Draft saved.')
    || document.querySelector('#import-report').textContent.includes('Import draft was not saved')
    || document.querySelector('#import-report').textContent.includes('Comics were saved')
    || document.querySelector('#import-report').textContent.includes('changed'));
}

async function resolve(page, title, explicit = false) {
  await click(page, `#import-report button[aria-label="Find match: ${title}"]`);
  if (explicit) {
    await page.waitForSelector('#import-report button[aria-label="This one: Matched (2026) #2 for Middle"]');
    await click(page, '#import-report button[aria-label="This one: Matched (2026) #2 for Middle"]');
  }
  await page.waitForFunction((name, key) => {
    const draft = JSON.parse(localStorage.getItem(key));
    return draft?.occurrences.some((entry) => entry.title === name && entry.applied);
  }, {}, title, DRAFT_KEY);
}

async function discard(page) {
  await page.bringToFront();
  await click(page, '#import-report button:nth-of-type(2)');
  await page.waitForSelector('#ask[open]');
  await click(page, '#ask-ok');
  try {
    await page.waitForFunction((key) => localStorage.getItem(key) === null, {}, DRAFT_KEY);
  } catch (error) {
    console.error('IMPORT discard-report', await page.$eval('#import-report', (node) => node.textContent));
    throw error;
  }
}

export function importScenarios({ preparePage }) {
  return [
    {
      id: 'cbl-import-draft',
      title: 'CBL input is parsed inertly and an explicit unique match never starts hydration',
      async run(page, t) {
        await setup(page);
        const parsed = await page.evaluate(async () => {
          const { parseCbl } = await import('/js/lib/cblImport.js');
          const xml = '<ReadingList><!-- <!DOCTYPE allowed in a comment> --><Books>'
            + '<Book Series="Fixture (&#x1F4D6;)" Number="2" Volume="2021" Year="2022"/>'
            + '<Book Series="Fixture&#xA;[x]" Number="3"/><Book Series="Other" Number="1" Publisher="Other"/>'
            + '</Books></ReadingList>';
          const book = '<Book Series="Fixture" Number="2"/>';
          const wrap = (content) => `<ReadingList><Books>${content}</Books></ReadingList>`;
          const invalid = [
            `<!DOCTYPE ReadingList>${wrap(book)}`, `<?xml-stylesheet href="https://example.test/"?>${wrap(book)}`,
            wrap(book.repeat(10_001)), wrap('<TooDeep>'.repeat(33) + '</TooDeep>'.repeat(33)),
            wrap(book.slice(0, -2)), wrap(''), wrap('<Book><Title></Book>'),
          ];
          return {
            rows: parseCbl(xml),
            maxRows: parseCbl(wrap(book.repeat(10_000))).length,
            refused: invalid.map((value) => {
              try { parseCbl(value); return false; } catch { return true; }
            }),
          };
        });
        t.check('XML preserves ordered rows and refuses declarations, processing instructions, caps and malformed text',
          parsed.maxRows === 10_000 && parsed.refused.every(Boolean) && parsed.rows.map((row) => row.number).join() === '2,3,1'
          && parsed.rows[0].series.codePointAt(9) === 0x1f4d6 && parsed.rows[1].lossy && parsed.rows[2].nonMarvel);
        await page.evaluate(async () => {
          const { encodeCblSource } = await import('/js/lib/cblImport.js');
          const { DRAFT_FORMAT, DRAFT_VERSION, sourceOccurrences } = await import('/js/lib/importDraft.js');
          const rawText = encodeCblSource({
            filename: 'Fixture.cbl', name: 'Fixture', date: '2026-11-30', description: 'Synthetic source sentence.',
          }, [{ series: 'Fixture', number: '2', start: '2021', year: null, lossy: false, nonMarvel: false }]);
          const savedReader = JSON.parse(localStorage.getItem('mrt.state.v2'));
          localStorage.setItem('mrt.import.draft.v1', JSON.stringify({
            format: DRAFT_FORMAT, version: DRAFT_VERSION, rawText, occurrences: sourceOccurrences(rawText),
            incarnation: 'fixture', revision: 'r1', previousSources: [],
            destination: { id: 'from-cbl', name: 'Fixture', created: 1, newList: true, prefix: [] },
            pending: null, paused: false, expected: null, readerToken: savedReader.writeToken ?? null,
          }));
        });
        await page.goto(`${page.__origin}/?cbl-evidence=home`, { waitUntil: 'load' });
        t.check('boot on Home with a retained CBL draft makes no metadata request',
          await page.evaluate(() => window.__importRequests.length === 0));
        await page.goto(`${page.__origin}/?cbl-evidence=import#/add-import`, { waitUntil: 'load' });
        const find = '#import-report button[aria-label="Find match: Fixture (2021) #2"]';
        await page.waitForSelector(find);
        t.check('opening a retained CBL draft makes no metadata request', await page.evaluate(() => window.__importRequests.length === 0));
        await click(page, find);
        await page.waitForSelector('#import-report button[aria-label^="This one:"]');
        let saved = await read(page);
        t.check('even a single search result waits for selection beneath the approved warning',
          !saved.draft.occurrences[0].applied
          && await page.$eval('#import-report', (node) => node.textContent.includes('The details from this search could be wrong. Check them before choosing a comic.')));
        await click(page, '#import-report button[aria-label^="This one:"]');
        await page.waitForFunction(() => JSON.parse(localStorage.getItem('mrt.import.draft.v1')).occurrences[0].applied);
        saved = await read(page);
        t.check('Find match searches title plus number, and publication starts no automatic hydration',
          await page.evaluate(() => window.__importRequests.join() === '/v1/search/issues' && window.__importSearches.join() === 'Fixture 2')
          && saved.reader.lists['from-cbl'].itemIds.join() === '2093'
          && saved.reader.lists['from-cbl'].description === 'Synthetic source sentence.');
        t.check('when no positions need attention the saved position is visible in All positions',
          await page.$eval('#import-report', (box) => box.querySelector('input[name="cbl-review"]:checked')?.value === 'all'
            && box.querySelector('[data-cbl-position="1"]:not([hidden])')?.textContent.includes('In list')));

        await discard(page);
        await page.setViewport({ width: 390, height: 844 });
        await page.evaluate(() => {
          window.__reviewCatalog = true;
          window.__importSearches.length = 0;
          window.__importRequests.length = 0;
          const xml = `<ReadingList><Books>${['Saved', 'Saved', 'Fixture', 'Empty', 'Stopped', 'Later']
            .map((series) => `<Book Series="${series}" Number="2" Volume="2021"/>`).join('')}</Books></ReadingList>`;
          const files = new DataTransfer();
          files.items.add(new File([xml], 'Six positions.cbl'));
          const input = document.querySelector('#import-cbl-file');
          input.files = files.files;
          input.dispatchEvent(new Event('change'));
        });
        await page.waitForSelector('#ask[open]');
        await click(page, '#ask-ok');
        await page.waitForFunction(() => JSON.parse(localStorage.getItem('mrt.import.draft.v1'))?.occurrences[0].applied);
        const filter = 'input[name="cbl-review"]';
        const state = () => page.$eval('#import-report', (box) => ({
          rows: [...box.querySelectorAll('[data-cbl-position]')].filter((row) => !row.hidden).map((row) => row.textContent),
          summary: box.querySelector('[data-cbl-summary]')?.textContent,
          selection: box.querySelector('input[name="cbl-review"]:checked')?.value,
        }));
        const before = await read(page);
        const initial = await state();
        t.check('opening shows only the four positions needing attention, with original numbers',
          initial.selection === 'attention' && initial.summary === 'In list: 1 · Repeats: 1 · To review: 4'
          && initial.rows.length === 4 && initial.rows.every((text, i) => text.includes(`Position ${i + 3}:`) && text.includes('Not checked')));
        await page.focus(`${filter}:checked`);
        await page.keyboard.press('ArrowRight');
        const all = await state();
        t.check('keyboard selection shows every source position, keeps focus and mutates neither save nor search',
          all.rows.length === 6 && all.rows[0].includes('In list') && all.rows[1].includes('Repeat of position 1')
          && all.rows.every((text, i) => text.includes(`Position ${i + 1}:`))
          && JSON.stringify(await read(page)) === JSON.stringify(before)
          && await page.evaluate(() => document.activeElement.value === 'all' && window.__importRequests.length === 0
            && document.documentElement.scrollWidth <= innerWidth));
        await click(page, '[data-cbl-search]');
        await page.waitForSelector('#ask[open]');
        await click(page, '#ask-ok');
        await page.waitForFunction(() => document.querySelector('#import-report').textContent.includes("Search didn't finish"));
        const looked = await state();
        t.check('batch search distinguishes a choice, an empty reply, a failed search and an unsent position',
          ['Choose a comic', 'No match found. It may be listed under another title.', "Search didn't finish", 'Not checked'].every((s, i) => looked.rows[i + 2].includes(s))
          && await page.evaluate(() => window.__importSearches.join() === 'Fixture 2021,Empty 2021,Stopped 2021')
          && JSON.stringify(await read(page)) === JSON.stringify(before));
        // #1710: a blocked service error reaches the page as this same TypeError, so it must not blame the connection.
        await click(page, '#import-report button[aria-label="Find match: Stopped (2021) #2"]');
        await page.waitForSelector('[data-cbl-position="5"] .notice-error');
        t.check('a Find match that cannot finish says so without blaming the connection',
          await page.$eval('[data-cbl-position="5"] .notice-error', (node) => node.textContent === "Comic search couldn't finish. Try again later.")
          && JSON.stringify(await read(page)) === JSON.stringify(before));
        const choose = '[data-cbl-position="3"] [data-cbl-choices] button[aria-label^="This one:"]';
        await page.evaluate(() => { window.__importFault = 'checkpoint'; });
        await page.focus(choose);
        await click(page, choose);
        await page.waitForFunction(() => document.activeElement.id === 'import-report');
        const pending = await read(page);
        t.check('a refused draft checkpoint leaves the chosen comic under Needs attention until Resume confirms it',
          pending.draft.pending && !pending.draft.occurrences[2].applied
          && (await state()).summary === 'In list: 1 · Repeats: 1 · To review: 4'
          && await page.$eval('#import-report', (box) => box.textContent.includes('Comics were saved, but the draft checkpoint did not finish.')));
        await page.evaluate(() => {
          window.__importFault = null;
          [...document.querySelectorAll('#import-report button')].find((button) => button.textContent === 'Resume saved import').click();
        });
        await page.waitForFunction(() => JSON.parse(localStorage.getItem('mrt.import.draft.v1')).occurrences[2].applied);
        const after = await read(page);
        t.check('only the confirmed choice changes the summary; all six source positions survive',
          (await state()).summary === 'In list: 2 · Repeats: 1 · To review: 3'
          && after.draft.rawText === before.draft.rawText && after.draft.occurrences.length === 6
          && after.reader.lists[after.draft.destination.id].itemIds.join() === '7,2093',
          await page.$eval('#import-report', (box) => box.querySelector('.notice')?.textContent));
        await page.reload({ waitUntil: 'load' });
        const reopened = await state();
        t.check('opening again forgets temporary search evidence, not the saved matches or repeat',
          reopened.selection === 'attention' && reopened.rows.length === 3 && reopened.rows.every((text) => text.includes('Not checked'))
          && reopened.summary === 'In list: 2 · Repeats: 1 · To review: 3'
          && await page.evaluate(() => window.__importRequests.length === 0));
      },
    },
    {
      id: 'cbl-import-file',
      title: 'A chosen .cbl file asks first, sends nothing until consent, and a search can be cancelled',
      async run(page, t) {
        await setup(page);
        const file = join(mkdtempSync(join(tmpdir(), 'cbl-')), 'Synthetic.cbl');
        writeFileSync(file, '<ReadingList><Name>Synthetic</Name><Books>'
          + '<Book Series="Fixture" Number="2" Volume="2021"/></Books></ReadingList>');
        const input = await page.$('#import-cbl-file');
        await input.uploadFile(file);
        await page.waitForSelector('#ask[open]');
        t.check('the Marvel question opens with the approved answers and focuses the cautious one',
          await page.evaluate(() => document.querySelector('#ask-title').textContent === 'Only Marvel comics in this list?'
            && document.querySelector('#ask-body').textContent === 'Yes adds exact matches from Recap Page. If not or unsure, choose each match yourself.'
            && document.querySelector('#ask-ok').textContent === 'Yes, only Marvel comics'
            && document.activeElement === document.querySelector('#ask-alternate')
            && document.activeElement.textContent === 'No, or I\'m not sure'));
        await click(page, '#ask-alternate');
        await page.waitForSelector('#import-report button[data-cbl-search]');
        const report = await page.$eval('#import-report', (node) => node.textContent);
        t.check('the summary and the unmatched row use the approved wording, with no request made',
          report.includes('No comics added. Draft saved. 1 entry needs a match. Your reading progress is unchanged.')
          && report.includes('Position 1: Fixture (2021) #2.') && report.includes('Not checked')
          && await page.evaluate(() => window.__importRequests.filter((path) => !path.endsWith('/health')).length === 0));
        const description = await page.evaluate(async () => {
          const { decodeCblSource } = await import('/js/lib/cblImport.js');
          return decodeCblSource(JSON.parse(localStorage.getItem('mrt.import.draft.v1')).rawText).source.description;
        });
        t.check('the draft records the approved source sentence with the file name',
          /^Imported \u201cSynthetic\u201d from \u201cSynthetic\.cbl\u201d on [A-Z][a-z]+ \d{1,2}, \d{4}\.$/.test(description));

        await page.waitForSelector('#import-report button[data-cbl-search]:not([disabled])');
        await click(page, '#import-report button[data-cbl-search]');
        await page.waitForSelector('#ask[open]');
        const consent = await page.evaluate(() => ({
          title: document.querySelector('#ask-title').textContent,
          body: document.querySelector('#ask-body').textContent,
          ok: document.querySelector('#ask-ok').textContent,
          requests: window.__importRequests.filter((path) => !path.endsWith('/health')).length,
        }));
        t.check('consent names the service and the series and year it will send, before any request',
          /^Send these series and years to \S+\?$/.test(consent.title) && consent.ok === 'Search' && consent.requests === 0
          && consent.body === 'The site sees your IP address and normal connection details, not your file, filename, comic numbers or progress. Fixture (2021)');
        await click(page, '#ask-cancel');
        await page.waitForFunction(() => !document.querySelector('#ask[open]'));
        t.check('declining consent sends nothing', await page.evaluate(() => window.__importRequests.filter((path) => !path.endsWith('/health')).length === 0));

        await page.evaluate(() => { window.__cblHold = true; });
        await page.waitForSelector('#import-report button[data-cbl-search]:not([disabled])');
        await click(page, '#import-report button[data-cbl-search]');
        await page.waitForSelector('#ask[open]');
        await click(page, '#ask-ok');
        await page.waitForFunction(() => window.__importSearches.includes('Fixture 2021'));
        await page.waitForSelector('[data-cbl-progress] button');
        t.check('the search sends the series and year only, and offers Cancel search',
          await page.evaluate(() => window.__importSearches.join() === 'Fixture 2021'
            && document.querySelector('[data-cbl-progress] button').textContent === 'Cancel search'));
        await click(page, '[data-cbl-progress] button');
        await page.waitForFunction(() => !document.querySelector('[data-cbl-progress]'));
        t.check('a cancelled search shows no result and changes nothing',
          !(await page.$('[data-cbl-choices]')) && !(await read(page)).draft.occurrences[0].choice);

        await page.evaluate(() => { window.__cblHold = false; });
        await page.waitForSelector('#import-report button[data-cbl-search]:not([disabled])');
        await click(page, '#import-report button[data-cbl-search]');
        await page.waitForSelector('#ask[open]');
        await click(page, '#ask-ok');
        await page.waitForSelector('[data-cbl-choices] button[aria-label^="This one:"]');
        t.check('search results ask for a choice beneath the approved warning',
          await page.$eval('[data-cbl-choices]', (node) => node.textContent.includes('Pick the right comic')
            && node.textContent.includes('The details from this search could be wrong. Check them before choosing a comic.')));
        await click(page, '[data-cbl-choices] button[aria-label^="This one:"]');
        await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).occurrences[0].applied, {}, DRAFT_KEY);
        t.check('choosing a result saves it and starts no other request',
          await page.evaluate(() => window.__importRequests.filter((path) => !path.endsWith('/health')).length === 2));
      },
    },
    {
      id: 'cbl-import-late-catalog',
      title: 'A catalog that finishes loading during a CBL search keeps Cancel search and a disabled Search',
      async run(page, t) {
        await setup(page);
        await page.evaluate(async () => {
          const { encodeCblSource } = await import('/js/lib/cblImport.js');
          const { DRAFT_FORMAT, DRAFT_VERSION, sourceOccurrences } = await import('/js/lib/importDraft.js');
          const rawText = encodeCblSource({
            filename: 'Fixture.cbl', name: 'Fixture', date: '2026-12-01', description: 'Synthetic source sentence.',
          }, [{ series: 'Fixture', number: '2', start: '2021', year: null, lossy: false, nonMarvel: false }]);
          const savedReader = JSON.parse(localStorage.getItem('mrt.state.v2'));
          localStorage.setItem('mrt.import.draft.v1', JSON.stringify({
            format: DRAFT_FORMAT, version: DRAFT_VERSION, rawText, occurrences: sourceOccurrences(rawText),
            incarnation: 'late-catalog', revision: 'r1', previousSources: [],
            destination: { id: 'from-cbl', name: 'Fixture', created: 1, newList: true, prefix: [] },
            pending: null, paused: false, expected: null, readerToken: savedReader.writeToken ?? null,
          }));
          sessionStorage.setItem('cblCatalogHold', '1');
        });
        await page.goto(`${page.__origin}/?cbl-evidence=late-catalog#/add-import`, { waitUntil: 'load' });
        await page.waitForSelector('#import-report button[data-cbl-search]:not([disabled])');
        await page.evaluate(() => { window.__cblHold = true; });
        await click(page, '#import-report button[data-cbl-search]');
        await page.waitForSelector('#ask[open]');
        await click(page, '#ask-ok');
        await page.waitForSelector('[data-cbl-progress] button');
        await page.waitForFunction(() => window.__importSearches.includes('Fixture 2021'));
        t.check('the search is running while the reopened draft is still loading its catalog',
          await page.evaluate(() => window.__catalogWaiters.length > 0 && !document.querySelector('[data-cbl-choices]')));
        await page.evaluate(() => {
          window.__catalogReleased = true;
          for (const release of window.__catalogWaiters.splice(0)) release();
        });
        await page.waitForSelector('[data-cbl-choices]');
        t.check('after the late catalog rerenders the report, Cancel search is still there and Search is disabled',
          await page.evaluate(() => document.querySelector('#import-report [data-cbl-progress] button')?.textContent === 'Cancel search'
            && document.querySelector('#import-report button[data-cbl-search]')?.disabled === true));
        await click(page, '#import-report [data-cbl-progress] button');
        await page.waitForFunction(() => !document.querySelector('[data-cbl-progress]'));
        await page.waitForSelector('#import-report button[data-cbl-search]:not([disabled])');
        t.check('Cancel search stops the running search, saves no choice and enables Search again',
          !(await read(page)).draft.occurrences[0].choice
          && await page.evaluate(() => window.__importSearches.filter((q) => q === 'Fixture 2021').length === 1));
        await page.evaluate(() => sessionStorage.removeItem('cblCatalogHold'));
      },
    },
    {
      id: 'ordered-import',
      title: 'Pasted gaps resolve at exact original positions with explicit duplicate provenance',
      async run(page, t) {
        await setup(page);
        await submit(page);
        let saved = await read(page);
        t.check('linked first and third publish immediately after preserved prefix', saved.reader.lists.prefix.itemIds.join() === '9,2092,2198');
        t.check('exact raw source and all physical positions survive partial publication',
          saved.draft.rawText === source && saved.draft.occurrences.map((row) => row.line).join() === '4,5,6');
        await resolve(page, 'Middle', true);
        saved = await read(page);
        t.check('explicit middle selection fills #1/#2/#3 rather than appending', saved.reader.lists.prefix.itemIds.join() === '9,2092,2093,2198');
        t.check('blank flags preserve shared read markers and original edition', saved.reader.read[9] === 20
          && Boolean(saved.reader.read[2092]) && saved.reader.lists.prefix.collectedIn[9] === 'Original edition');
        t.check('async row replacement places focus on described report', await page.evaluate(() => document.activeElement.id === 'import-report'));
        await discard(page);
        const reverse = '## Early\r\n- [ ] Draft (2026) #4\r\n- [ ] Draft (2026) #5\r\n- [ ] [One](https://www.marvel.com/comics/issue/2092/)\r\n## Late\r\n- [ ] [Five](https://www.marvel.com/comics/issue/5/)\r\n- [ ] [Original](https://www.marvel.com/comics/issue/9/)';
        await submit(page, reverse, true);
        await resolve(page, 'Draft (2026) #5');
        await resolve(page, 'Draft (2026) #4');
        saved = await read(page);
        const list = saved.reader.lists[saved.draft.destination.id];
        t.check('two reverse-resolved gaps and earlier duplicate have exact eventual source order', list.itemIds.join() === '4,5,2092,9');
        t.check('duplicate provenance stays complete and first edition wins only for owned membership',
          saved.draft.occurrences.length === 5 && list.collectedIn[5] === 'Early' && saved.reader.read[9] === 20);
        t.check('existing destination order is not relocated by another import', saved.reader.lists.prefix.itemIds.join() === '9,2092,2093,2198');
        await discard(page);
        const annotated = '- [ ] Draft (2026) #4 <!-- mrt:legacy-identity-key=Old%20Title -->';
        await submit(page, annotated, true);
        saved = await read(page);
        const visible = await page.$eval('#import-report .result-title', (node) => node.textContent);
        t.check('annotated source stays compatible with older drafts while the visible title is clean',
          saved.draft.occurrences[0].title === annotated.slice('- [ ] '.length) && visible === 'Draft (2026) #4');
        await click(page, '#import-report button[aria-label="Find match: Draft (2026) #4"]');
        await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key))?.occurrences[0].applied, {}, DRAFT_KEY);
        saved = await read(page);
        const query = await page.evaluate(() => window.__importSearches.at(-1));
        t.check('matching uses the clean title without changing the saved source',
          query === 'Draft (2026) #4' && saved.draft.rawText === annotated && saved.draft.occurrences[0].choice.title === query);
      },
    },
    {
      id: 'import-draft-lifecycle',
      title: 'Import source survives failed checkpoints, reload, transfer, stale tabs and real offline arrival',
      async run(page, t) {
        await setup(page);
        await page.evaluate(() => { window.__importFault = 'prepare'; });
        await submit(page);
        let saved = await read(page);
        t.check('unverified source prepare does not publish comics', saved.draft === null && saved.reader.lists.prefix.itemIds.join() === '9');
        t.check('unsaved source remains exact, editable and departure-guarded', await page.evaluate((raw) => {
          const field = document.querySelector('#import-text');
          const event = new Event('beforeunload', { cancelable: true });
          window.dispatchEvent(event);
          return field.value === raw.replace(/\r\n?/g, '\n') && !field.readOnly && event.defaultPrevented;
        }, source));
        await page.evaluate(() => { window.__importFault = null; });
        await submit(page);
        console.log('IMPORT lifecycle-stage=normal-submit');
        await page.reload({ waitUntil: 'load' });
        console.log('IMPORT lifecycle-stage=reloaded');
        await page.waitForSelector('#view-add-import:not([hidden])');
        t.check('fresh document resumes exact source without provider data', await page.$eval('#import-text', (node, raw) => node.value === raw.replace(/\r\n?/g, '\n') && node.readOnly, source)
          && (await read(page)).draft.rawText === source);
        saved = await read(page);
        const exported = JSON.stringify(saved.draft);
        const rawReader = await page.evaluate((key) => localStorage.getItem(key), KEY);
        await page.goto(`${page.__origin}/#/data`, { waitUntil: 'load' });
        await page.waitForSelector('#view-data:not([hidden])');
        t.check('complete transfer explicitly includes separately labeled draft file',
          await page.$eval('#view-data', (node) => node.textContent.includes('It holds your pasted lists and chosen matches') && node.textContent.includes('Only this backup and a complete backup include it.')));
        await page.evaluate((text) => {
          const input = document.querySelector('#restore-draft');
          const transfer = new DataTransfer();
          transfer.items.add(new File([text], 'import.json', { type: 'application/json' }));
          input.files = transfer.files;
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }, exported);
        await page.waitForSelector('#ask[open]');
        await click(page, '#ask-ok');
        await page.waitForFunction(() => document.querySelector('#draft-transfer-report').textContent.includes('restored'));
        saved = await read(page);
        t.check('separate draft restore mints new permission and preserves old source without changing reader',
          JSON.stringify(saved.draft) !== exported && saved.draft.previousSources.includes(exported)
          && await page.evaluate((key, raw) => localStorage.getItem(key) === raw, KEY, rawReader));
        await page.goto(`${page.__origin}/#/add-import`, { waitUntil: 'load' });
        await page.waitForSelector('#view-add-import:not([hidden])');
        await click(page, '#import-report button:first-of-type');
        try {
          await page.waitForSelector('#import-report button[aria-label="Find match: Middle"]');
        } catch (error) {
          console.error('IMPORT resume-report', await page.$eval('#import-report', (node) => node.textContent));
          throw error;
        }
        const other = await page.browserContext().newPage();
        console.log('IMPORT lifecycle-stage=resumed-transfer');
        try {
          await preparePage(other, page.__origin, page.__mutation);
          await setup(other);
          console.log('IMPORT lifecycle-stage=other-tab');
          await discard(page);
          console.log('IMPORT lifecycle-stage=discarded');
          await other.waitForFunction((key) => localStorage.getItem(key) === null, {}, DRAFT_KEY);
          await other.bringToFront();
          await other.waitForFunction(() => !document.querySelector('#import-report button[aria-label^="Find match"]'));
          t.check('cross-tab removal withdraws durable gap actions', await other.$eval('#import-report', (node) => !node.querySelector('button[aria-label^="Find match"]')));
        } finally {
          await other.close();
          await page.bringToFront();
        }
        await page.evaluate(() => { window.__importFault = 'checkpoint'; });
        await submit(page, '- [x] [One](https://www.marvel.com/comics/issue/2092/)\n- [ ] Middle', true);
        saved = await read(page);
        t.check('saved comics plus failed checkpoint is reported distinctly with pending source', Boolean(saved.draft.pending)
          && await page.$eval('#import-report', (node) => node.textContent.includes('Comics were saved')));
        await page.evaluate(async (key) => {
          const { Store } = await import('/js/storage.js');
          const { markRead } = await import('/js/lib/model.js');
          const reader = new Store();
          reader.load();
          reader.update((state) => markRead(state, 2092, false));
          window.dispatchEvent(new StorageEvent('storage', { key, newValue: localStorage.getItem(key) }));
        }, KEY);
        await page.reload({ waitUntil: 'load' });
        await page.waitForSelector('#import-report button:first-of-type');
        await click(page, '#import-report button:first-of-type');
        await page.waitForFunction(() => document.querySelector('#import-report').textContent.includes('uncertain'));
        saved = await read(page);
        t.check('return-to-before after deliberate unread refuses historical marker replay', !saved.reader.read[2092]
          && Boolean(saved.draft.pending) && saved.draft.rawText.includes('Middle'));
        await discard(page);
        await submit(page, source, true);
        const offline = await page.browserContext().newPage();
        const responses = [];
        let workerSession;
        let pageSession;
        try {
          await offline.setViewport({ width: 1280, height: 900 });
          await offline.setBypassServiceWorker(false);
          await offline.setCacheEnabled(false);
          await offline.setRequestInterception(true);
          offline.on('request', (request) => new URL(request.url()).origin === page.__origin ? request.continue() : request.abort());
          console.log('IMPORT lifecycle-stage=real-worker');
          await offline.goto(`${page.__origin}/#/add-import`, { waitUntil: 'load' });
          await offline.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
          await offline.reload({ waitUntil: 'load' });
          await offline.waitForFunction(async () => {
            const names = await caches.keys();
            for (const name of names.filter((value) => value.startsWith('mrt-offline-'))) {
              const cache = await caches.open(name);
              if (await cache.match('/js/lib/importDraft.js')) return true;
            }
            return false;
          });
          const target = await page.browser().waitForTarget((candidate) => candidate.type() === 'service_worker'
            && candidate.browserContext() === page.browserContext() && candidate.url() === `${page.__origin}/sw.js`);
          workerSession = await target.createCDPSession();
          await workerSession.send('Network.enable');
          await workerSession.send('Network.emulateNetworkConditions', {
            offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
          });
          await offline.setOfflineMode(true);
          pageSession = await offline.createCDPSession();
          await pageSession.send('Network.enable');
          await pageSession.send('Network.setCacheDisabled', { cacheDisabled: true });
          pageSession.on('Network.responseReceived', ({ response }) => {
            if (response.fromServiceWorker === true) responses.push(new URL(response.url).pathname);
          });
          await offline.goto('about:blank');
          await offline.goto(`${page.__origin}/#/add-import`, { waitUntil: 'load' });
          await offline.waitForSelector('#import-report button[aria-label="Find match: Middle"]');
          const exactSource = await offline.$eval('#import-text', (node, raw) => node.value === raw.replace(/\r\n?/g, '\n'), source);
          t.check('fresh real-worker offline document retains exact draft with no network matching',
            exactSource && responses.includes('/') && responses.includes('/js/lib/importDraft.js'),
            JSON.stringify({ exactSource, responses }));
        } finally {
          if (workerSession) {
            await workerSession.send('Network.emulateNetworkConditions', {
              offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1,
            });
            await workerSession.detach();
          }
          if (pageSession) await pageSession.detach();
          await offline.close();
          await page.bringToFront();
        }
        await page.goto(`${page.__origin}/#/data`, { waitUntil: 'load' });
        await page.waitForSelector('#btn-wipe');
        await click(page, '#danger-zone > summary');
        await click(page, '#btn-wipe');
        await page.waitForSelector('#ask[open]');
        await click(page, '#ask-cancel');
        await page.waitForFunction(() => !document.querySelector('#ask').open && !document.querySelector('#btn-wipe').disabled);
        t.check('cancelled erase preserves draft and returns focus', Boolean((await read(page)).draft)
          && await page.evaluate(() => document.activeElement.id === 'btn-wipe'));
        await click(page, '#btn-wipe');
        await page.waitForSelector('#ask[open]');
        await click(page, '#ask-ok');
        await page.waitForFunction((key) => localStorage.getItem(key) === null, {}, DRAFT_KEY);
        t.check('verified erase removes source only after empty reader', Object.keys((await read(page)).reader.lists).length === 0);
      },
    },
  ];
}

export const importMutations = [
  {
    id: 'ordered-import-appends-gap', breaks: 'ordered-import',
    why: 'later matched source position appends instead of projecting original order',
    rewriteModel: (text) => text.replace('const itemIds = destination.prefix.concat(owned);', 'const itemIds = list.itemIds;'),
  },
  {
    id: 'import-draft-reload-omits-source', breaks: 'import-draft-lifecycle',
    why: 'fresh document discards the loaded source record',
    rewriteStorage: (text) => text.replace('const draft = raw === null ? null : validateImportDraft(raw);', 'const draft = null;'),
  },
  {
    id: 'import-draft-unverified-prepare', breaks: 'import-draft-lifecycle',
    why: 'unchanged storage falsely confirms saved source and withdraws the unsaved guard',
    rewriteStorage: (text) => text.replace('if (actual === raw) {', 'if (actual === raw || actual === previous) {'),
  },
];
