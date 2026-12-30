import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openIssueActions } from './browser-owner-guide.mjs';
import { parseChecklist } from '../src/js/lib/markdown.js';
import { placeholderId } from './lib/placeholder-id.mjs';
import { buildMarkdown } from './author-cbh-packet.mjs';
import { digestCanonicalJson } from './lib/cbh-inventory.mjs';

const id = 'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order';
const name = 'Apocalypse / X-Men: Age of Apocalypse';
const packet = JSON.parse(readFileSync(new URL(`./data/cbh-packets/${id}.json`, import.meta.url)));
const mapping = JSON.parse(readFileSync(new URL(`./data/cbh-mappings/${id}.json`, import.meta.url)));
const currentMapping = JSON.parse(readFileSync(new URL(`./data/owner-mappings/${id}.json`, import.meta.url)));
const ledger = JSON.parse(readFileSync(new URL(`./data/cbh-source-ledgers/${id}.json`, import.meta.url)));
const payload = JSON.parse(readFileSync(new URL(
  '../src/data/the_complete_marvel_reading_order_guide_age_of_apocalypse_reading_order.json',
  import.meta.url,
)));
// Item F's pinned plan resolved every placeholder and omitted four source positions. It is read from
// the tree rather than from Git history, so a checkout without history still starts.
const correction = JSON.parse(readFileSync(new URL(
  `./data/cbh-source-ledgers/${id}-published-correction-v1/correction-plan.json`, import.meta.url,
)));
assert.equal(digestCanonicalJson(correction),
  '8d5da1ca38e426d7c18190a49a29e54e6c602c46348dc3ce98f79ced49ab6dab');
const omitted = new Set(correction.operations.filter((op) => op.kind === 'omit').map((op) => op.sourcePosition));
const parsed = parseChecklist(readFileSync(new URL(`../src/data/orders/${id}.md`, import.meta.url), 'utf8'));
const authored = [...parsed.entries, ...parsed.unresolved].sort((a, b) => a.index - b.index);
const ledgerSelected = ledger.selectedOccurrences.filter((entry) => entry.disposition !== 'backward-repeat');
const selected = ledgerSelected.filter((entry) => !omitted.has(entry.selectedPosition));
const expected = authored.map((entry) => ({
  index: entry.index,
  issueId: entry.issueId ?? placeholderId(id, entry.title, entry.sourceKey),
  title: entry.title,
  section: entry.section,
  sourceKey: entry.sourceKey,
}));
const vector = (rows) => rows.map(({ index, issueId, title, section }) => ({
  index, issueId, title, section,
}));

assert.equal(ledger.printedProvenance.length, 281);
assert.equal(ledger.selectedOccurrences.length, 275);
assert.equal(packet.repeatedSourceReferences.length, 13);
assert.equal(ledgerSelected.length, correction.before.count);
assert.deepEqual([...omitted], [15, 21, 273, 274]);
assert.equal(selected.length, correction.approved.count);
assert.equal(authored.length, 258);
assert.equal(parseChecklist(buildMarkdown(mapping)).unresolved.length, 16);
assert.deepEqual(currentMapping.sourceGaps.map((gap) => gap.sourcePosition),
  correction.operations.map((op) => op.sourcePosition));
assert.equal(parsed.unresolved.length, 0);
assert.equal(digestCanonicalJson(payload.items.map((item) => item.issueId)), correction.approved.vectorDigest);
// No placeholder remains after item F, so the gap checks below cover an empty set on purpose.
assert.equal(expected.filter((row) => row.issueId < 0).length, 0);
assert.deepEqual(mapping.rows.map((row) => row.sourcePosition),
  packet.rows.map((row) => row.sourcePosition));
assert.deepEqual(expected.map((row) => Number(row.sourceKey)), selected.map((row) => row.selectedPosition));
assert.deepEqual(vector(expected), payload.items.map((item, index) => ({
  index, issueId: item.issueId, title: item.title, section: item.collectedIn,
})));
assert.deepEqual(
  packet.repeatedSourceReferences.map((row) => row.sourcePosition),
  ledger.selectedOccurrences.filter((row) => row.disposition === 'backward-repeat')
    .map((row) => row.selectedPosition),
);

function checkVector(t, label, actual) {
  const mismatches = actual.flatMap((row, index) =>
    JSON.stringify(row) === JSON.stringify(vector(expected)[index])
      ? [] : [{ position: index + 1, expected: vector(expected)[index], actual: row }]);
  t.check(label, actual.length === expected.length && mismatches.length === 0,
    JSON.stringify({ count: actual.length, mismatches: mismatches.slice(0, 3) }));
}

async function renderedRows(page, view) {
  return page.$$eval(view === 'preview' ? '#preview-body .preview-list > li' : '#rows > li',
    (nodes, mode) => {
      let section = null;
      const rows = [];
      const headings = [];
      for (const node of nodes) {
        const heading = node.querySelector(mode === 'preview' ? '.preview-group h4' : '.row-group .rg-name');
        if (heading) {
          section = heading.textContent.trim();
          headings.push(section);
          continue;
        }
        const issue = node.querySelector(mode === 'preview' ? '.preview-issue-link' : '.rt');
        if (!issue) continue;
        rows.push({
          index: rows.length,
          issueId: Number(issue.dataset.issueId),
          title: issue.textContent.trim(),
          section,
        });
      }
      return { rows, headings };
    }, view);
}

async function storedRows(page) {
  return page.evaluate((catalogId) => {
    const state = JSON.parse(localStorage.getItem('mrt.state.v2'));
    const lists = Object.values(state.lists).filter((list) => list.catalogId === catalogId);
    const list = lists[0];
    return {
      matches: lists.length,
      rows: (list?.itemIds ?? []).map((issueId, index) => ({
        index, issueId, title: state.issues[issueId]?.title,
        section: list.collectedIn[issueId] ?? null,
      })),
    };
  }, id);
}

export async function checkAgeOfApocalypseActualData(page, t) {
  const externalRequests = [];
  const browserErrors = [];
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== page.__origin) {
      externalRequests.push(request.url());
    }
  });
  page.on('pageerror', (err) => browserErrors.push(err.message));
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('mrt.settings', JSON.stringify({ covers: false }));
    window.__mrtBlockExternal = true;
  });

  await page.goto(`${page.__origin}/?catalog=actual#/home`, { waitUntil: 'load' });
  await page.$eval('.brand[data-view="home"]', (node) => node.click());
  await page.waitForSelector('#view-home [data-category="character-spotlights"]');
  await page.$eval('#view-home [data-category="character-spotlights"]', (node) => node.click());
  await page.waitForSelector('#spotlights-q');
  await page.$eval('#spotlights-q', (input) => {
    input.value = 'Apocalypse';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const selector = `#spotlights-results [data-story="list:${id}"]`;
  await page.waitForSelector(selector);
  const card = await page.$eval(selector, (node) => ({
    name: node.querySelector('.catalog-card-title')?.textContent.trim(),
    text: node.textContent,
    source: node.querySelector('a[href*="comicbookherald.com"]')?.href,
    importLabel: node.querySelector('[data-act="import"]')?.getAttribute('aria-label'),
  }));
  t.check(`the ${expected.length}-position credited AoA guide is discoverable as one character guide`,
    card.name === name && card.text.includes(`${expected.length} comics`)
      && card.source === packet.sourceUrl && card.importLabel === `Add to library: ${name}`,
    JSON.stringify(card));

  await page.$eval(`${selector} [data-act="preview"]`, (node) => node.click());
  await page.waitForFunction((count) =>
    document.querySelectorAll('#preview[open] .preview-issue-link').length === count, {}, expected.length);
  const preview = await renderedRows(page, 'preview');
  checkVector(t, `Preview renders all ${expected.length} identities, titles, positions and groups`, preview.rows);
  t.check('preview has neutral history and later-AoA group, not a false universal Earth-616 label',
    preview.headings.some((heading) => heading.includes('Apocalypse history and later Age of Apocalypse stories'))
      && !preview.headings.some((heading) => heading === 'Earth-616'));
  const gaps = expected.filter((row) => row.issueId < 0);
  const previewGaps = await page.$$eval('#preview-body .preview-issue-link', (nodes, ids) =>
    nodes.filter((node) => ids.includes(Number(node.dataset.issueId))).map((node) => ({
      issueId: Number(node.dataset.issueId),
      index: Number(node.closest('li')?.querySelector('.pn')?.textContent) - 1,
      href: node.getAttribute('href'),
    })), gaps.map((row) => row.issueId));
  t.check(`all ${gaps.length} unresolved preview positions have no fabricated issue links`,
    previewGaps.length === gaps.length && previewGaps.every((row) => (
      row.index === expected.find((entry) => entry.issueId === row.issueId)?.index
        && !/^https?:/.test(row.href ?? '')
    )), JSON.stringify(previewGaps));

  await page.$eval('#preview-add [data-act="main"]', (node) => node.click());
  await page.waitForFunction(() => document.querySelector('#preview-add [data-act="main"]')
    ?.textContent.includes('Open'));
  const imported = await storedRows(page);
  t.check('import creates exactly one AoA guide', imported.matches === 1);
  checkVector(t, `import persists the exact ${expected.length}-title, ID, position and group vector`, imported.rows);

  await page.$eval('#preview-add [data-act="main"]', (node) => node.click());
  await page.waitForFunction((title) => !document.querySelector('#view-read')?.hidden
    && document.querySelector('#order-name')?.textContent.trim() === title, {}, name);
  await page.evaluate(() => { document.querySelector('#full').open = true; });
  await page.waitForFunction((count) => document.querySelectorAll('#rows .row').length === count, {}, expected.length);
  const reading = await renderedRows(page, 'reading');
  checkVector(t, `Reading List renders all ${expected.length} originals in order`, reading.rows);
  t.check('Reading List retains neutral history and later-AoA heading',
    reading.headings.some((heading) => heading.includes('Apocalypse history and later Age of Apocalypse stories')));
  await openIssueActions(page, gaps.map((row) => row.issueId));
  const gapActions = await page.$$eval('#rows .row .rt', (nodes, ids) =>
    nodes.filter((node) => ids.includes(Number(node.dataset.issueId))).map((node) => ({
      issueId: Number(node.dataset.issueId),
      action: node.closest('.row')?.querySelector('.ract button[data-act="open"]:not([hidden])')?.textContent.trim(),
      hasInfo: !!node.closest('.row')?.querySelector('.ract a[data-act="info"]'),
    })), gaps.map((row) => row.issueId));
  t.check(`all ${gaps.length} unresolved originals offer Find on Marvel Comics but no fabricated issue page`,
    gapActions.length === gaps.length && gapActions.every((row) => row.action === 'Find on Marvel Comics' && !row.hasInfo),
    JSON.stringify(gapActions));

  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction((title) =>
    document.querySelector('#order-name')?.textContent.trim() === title, {}, name);
  await page.evaluate(() => { document.querySelector('#full').open = true; });
  await page.waitForFunction((count) => document.querySelectorAll('#rows .row').length === count, {}, expected.length);
  const reloaded = await renderedRows(page, 'reading');
  checkVector(t, `reload preserves all ${expected.length} rendered positions and sections`, reloaded.rows);
  const persisted = await storedRows(page);
  t.check('reload retains exactly one AoA guide', persisted.matches === 1);
  checkVector(t, 'reload retains all persisted identities, titles, groups and gaps', persisted.rows);

  const bySource = new Map(expected.map((row) => [Number(row.sourceKey), row.issueId]));
  t.check('all 13 backward references point to their actual imported and reloaded originals',
    packet.repeatedSourceReferences.every((repeat) => {
      const target = packet.rows[repeat.canonicalRow - 1];
      const mapped = mapping.rows[repeat.canonicalRow - 1];
      const occurrence = ledger.selectedOccurrences[repeat.sourcePosition - 1];
      const issueId = mapped?.selectedIssueId;
      return !!target && target.sourcePosition === mapped.sourcePosition
        && occurrence?.disposition === 'backward-repeat'
        && occurrence.firstSelectedPosition === target.sourcePosition
        && !bySource.has(repeat.sourcePosition)
        && bySource.get(target.sourcePosition) === issueId
        && imported.rows.filter((row) => row.issueId === issueId).length === 1
        && persisted.rows.filter((row) => row.issueId === issueId).length === 1;
    }));
  t.check('the owner-removed Ashcan and X-Man #-1 are absent rather than substituted, and The Chosen still ends the list',
    !bySource.has(15) && !bySource.has(21) && expected.at(-1).issueId === 17701);
  t.check('2025 X-Men of Apocalypse #1-4 resolve to their exact identities and the mistaken #5 and #6 stay omitted',
    expected.slice(-5, -1).map((row) => row.title).every((title, index) => (
      title === `X-Men of Apocalypse (2025) #${index + 1}`
    )) && expected.slice(-5, -1).map((row) => row.issueId).join() === '126993,126994,126995,126996'
      && !bySource.has(273) && !bySource.has(274));
  t.check('Tales and X-Men 2004 resolutions preserve their exact identities',
    bySource.get(18) === 18796 && bySource.get(19) === 18797
      && [3534, 3539, 3945, 4068, 4181, 4281].every(
        (issueId, index) => bySource.get(166 + index) === issueId,
      ));
  t.check('no external requests or page errors occur in the local-only journey',
    externalRequests.length === 0 && browserErrors.length === 0,
    JSON.stringify({ externalRequests, browserErrors }));
}
