import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildModule, buildMuModule, catalogComics, excludedPage, INPUT_PATH, inputFrom, MODULE_PATH,
  MU_INPUT_PATH, MU_MODULE_PATH, muInputFrom, selectLinks, validateInput,
  EXPORT_SOURCE, EXPORT_PROVENANCE, mergeExportInput,
  importNewCatalog, verifiedExportRows,
} from '../scripts/marvel-comics-app-links.mjs';
import { matchExportCsv, parseExportCsv } from '../scripts/lib/marvel-comics-app-export.mjs';
import { appLinkFor, appSummaryLinkFor, appViewerFor, paintSummaryLink } from '../src/js/lib/marvelComicsApp.js';
import { appIssuesUrl, appLaunchUrl, appViewerUrl, viewerKey, viewerNumber } from '../src/js/lib/marvelComicsAppUrl.js';
import { marvelComicsAppMuIssueIds } from '../src/data/marvelComicsAppMuIssues.js';
import { reviewed2025Pairs } from './helpers/reviewed-2025-viewer-links.mjs';

// Rows written for this project in the shape of the offline match file; no site markup is used.
const page = (slug) => `https://comicbookreadingorders.com/marvel/events/${slug}/`;
const viewer = (n) => `https://www.marvelcomicsapp.com/viewer/${n}`;

const thorPairs = [[33579, 15210], [33576, 15215], [33577, 15216], [33578, 15218]];
const hickman = JSON.parse(readFileSync(new URL('../src/data/hickman_full.json', import.meta.url), 'utf8'));
for (const [index, [issueId, number]] of thorPairs.entries()) {
  test(`1618 Ultimate Comics Thor #${index + 1} resolves from its existing guide and saved identity`, () => {
    const item = hickman.items[98 + index];
    assert.equal(item.issueId, issueId);
    assert.equal(item.number, String(index + 1));
    assert.equal(appLinkFor(item), viewer(number));
    assert.equal(appLinkFor(String(issueId)), viewer(number));
    assert.equal(marvelComicsAppMuIssueIds.includes(issueId), false);
    assert.equal(appLaunchUrl(new URLSearchParams(`a=${appViewerFor(item)}&i=${issueId}`)), viewer(number));
  });
}

test('1601 reviewed 2025 comics use their direct viewer instead of the MU web route', () => {
  for (const [issueId, number] of reviewed2025Pairs) {
    assert.equal(appLinkFor(issueId), viewer(number), `comic ${issueId}`);
    assert.equal(appLinkFor(String(issueId)), viewer(number), `saved comic ${issueId}`);
    assert.equal(marvelComicsAppMuIssueIds.includes(issueId), false);
    assert.equal(appLaunchUrl(new URLSearchParams(`a=${number}&i=${issueId}`)), viewer(number));
  }
});

const row = (issueId, status, links, extra = {}) => ({
  issueId, status, appLinks: links.map(viewer), pageUrl: page('fixture-event-reading-order'), ...extra,
});

test('950 selection keeps exact links and lone one-year-shift links, one number per comic', () => {
  const shift = { ambiguity: 'cover-year-shift' };
  const { links, left, refused } = selectLinks({
    rows: [
      row(1, 'exact', [101]),
      row(1, 'exact', [101], { pageUrl: page('second-fixture-reading-order') }),
      row(2, 'exact', [102]),
      row(2, 'ambiguous', [902], shift),
      row(3, 'ambiguous', [103], shift),
      row(4, 'ambiguous', [104], shift),
      row(4, 'ambiguous', [904], shift),
      row(5, 'exact', [105]),
      row(6, 'ambiguous', [106], shift),
      row(6, 'ambiguous', [], { ambiguity: 'several-candidates' }),
      row(7, 'exact', [107], { pageUrl: 'https://comicbookreadingorders.com/marvel/marvel-master-reading-order-part-1/' }),
      row(8, 'exact', [108], { pageUrl: page('marvel-legacy-reading-order') }),
      { ...row(9, 'exact', []), appLinks: ['https://www.marvelcomicsapp.com/issues/109'] },
      row(10, 'exact', [110]),
      row(11, 'exact', [110]),
      row(12, 'conflict', [112]),
      row(13, 'exact', [113]),
    ],
    conflicts: [{ issueId: 5 }],
  });
  assert.deepEqual(links.map(({ issueId, viewer: v, basis }) => [issueId, v, basis]), [
    [1, 101, 'exact'], [2, 102, 'exact'], [3, 103, 'cover-year-shift'], [13, 113, 'exact'],
  ]);
  assert.equal(links[0].pages.length, 2, 'both source pages are kept for the credit');
  assert.deepEqual(left, { conflict: 1, severalNumbers: 1, shiftedWithExact: 1, shiftedWithOtherRows: 1, sharedNumber: 2 });
  assert.deepEqual(refused, { badLink: 1, excludedPage: 2, badPage: 0 });
});

test('950 the permission exclusions cover the Master Reading Order and its four era pages', () => {
  for (const path of ['marvel/marvel-master-reading-order/', 'marvel/marvel-master-reading-order-part-3/',
    'marvel/events/marvel-now-reading-order/', 'marvel/all-new-all-different-marvel-reading-order-part-2/',
    'marvel/events/marvel-legacy-reading-order/', 'marvel/events/a-fresh-start-reading-order/']) {
    assert.equal(excludedPage(`https://comicbookreadingorders.com/${path}`), true, path);
  }
  assert.equal(excludedPage(page('civil-war-reading-order')), false);
});

const exportRow = (issueId, status, numbers, extra = {}) => {
  const { pageUrl: ignored, ...record } = row(issueId, status, numbers, extra);
  void ignored;
  return record;
};

const csv = (records) => '\ufeffissue_id,series_id,series_title,title,issue_number,issue_sort,publication_date,url,sort_order\r\n'
  + records.map(([id, series, number, date]) => [id, 1, series, 'Fixture title', number, number, date, viewer(id), 1]
    .map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\r\n') + '\r\n';

test('new catalog matcher reuses exact title, number and sale-year rules across the entire catalog', () => {
  const items = [
    { issueId: 1, seriesName: 'The Stars and Stripes (2020)', number: '1', onSale: '2020-03-01' },
    { issueId: 2, seriesName: 'Comma, "Hero" (2020)', number: '1.1', onSale: '2020-03-01' },
    { issueId: 3, seriesName: 'Volume (2020)', number: '1', onSale: '2020-03-01' },
    { issueId: 4, seriesName: 'Year (2020)', number: '1', onSale: '2020-10-01' },
    { issueId: 5, seriesName: 'Ambiguous (2020)', number: '1', onSale: '2020-03-01' },
    { issueId: 6, seriesName: 'Ambiguous (2019)', number: '1', onSale: '2020-05-01' },
    { issueId: -7, seriesName: 'Stand-in (2020)', number: '1', onSale: '2020-03-01' },
  ];
  const text = csv([
    [101, 'Stars & Stripes (2020 - 2021)', '01', '3/1/2020'],
    [102, 'Comma, "Hero" (2020)', '1.1', '3/1/2020'],
    [103, 'Volume Vol. 2 (2020)', '1', '3/1/2020'],
    [104, 'Year (2020)', '1', '1/1/2021'],
    [105, 'Ambiguous (2020)', '1', '3/1/2020'],
    [106, 'Stand-in (2020)', '1', '3/1/2020'],
    [107, 'Unknown (2020)', '1', '3/1/2020'],
    [108, 'Volume (2020)', '', '3/1/2020'],
    [109, 'Volume (2020)', '1', '3/1/2020'],
  ]);
  const rows = matchExportCsv(text, [...items, items[0]]);
  assert.deepEqual(rows.slice(0, 3).map(({ issueId, status }) => [issueId, status]),
    [[1, 'exact'], [2, 'exact'], [3, 'exact']]);
  assert.equal(rows[3].ambiguity, 'cover-year-shift');
  assert.equal(rows[4].status, 'ambiguous', 'an old and a new identity cannot be distinguished');
  assert.deepEqual(rows.slice(5, 8).map((record) => record.status), ['unmatched', 'unmatched', 'unmatched']);
  const selection = selectLinks({ source: EXPORT_SOURCE, rows });
  assert.deepEqual(selection.links.map((link) => link.issueId), [1, 2], 'multiple exact numbers remain a conflict');
  assert.equal(selection.left.severalNumbers, 1);
  for (const bad of [
    text.replace('issue_id,', 'unknown,'),
    text.replace('"101"', '"0"'),
    text.replace(viewer(101), 'https://example.invalid/viewer/101'),
    text.replace('"109"', '"103"').replace(viewer(109), viewer(103)),
    text.replace('"3/1/2020"', '"2/30/2020"'),
    text + '"unclosed',
    text.replace('"Fixture title"', '"closed"x'),
    text.replace('"Fixture title",', ''),
  ]) assert.throws(() => parseExportCsv(bad), /export|Export/);
});

const details = (id, slug) => `https://www.marvel.com/comics/issue/${id}/${slug}`;

test('catalog matching fills a field an earlier appearance left blank only when the others agree', () => {
  // Avengers (1963) #1 first appears with no series name, which hid its exact export row.
  const comics = catalogComics([
    { issueId: 1, number: '1', onSale: '1963-09-01' },
    { issueId: 1, seriesName: 'Avengers (1963 - 1996)', number: '1', onSale: '1963-09-01' },
    { issueId: 2, number: '8', onSale: '1964-09-01' },
    { issueId: 2, seriesName: 'Avengers (1963 - 1996)' },
    { issueId: 2, seriesName: 'Avengers (1998 - 2004)' },
  ]);
  assert.equal(comics[0].seriesName, 'Avengers (1963 - 1996)');
  assert.equal(comics[1].seriesName, undefined, 'disagreeing appearances leave the series unknown');
  const rows = matchExportCsv(csv([
    [2536, 'Avengers (1963 - 1996)', '1', '9/1/1963'],
    [2549, 'Avengers (1963 - 1996)', '8', '9/1/1964'],
  ]), comics);
  assert.deepEqual(rows.map(({ issueId, status }) => [issueId, status]), [[1, 'exact'], [undefined, 'unmatched']]);
});

for (const [name, later] of [
  ['number', { number: '2', onSale: '1963-09-01' }],
  ['year', { number: '1', onSale: '1964-09-01' }],
]) {
  test(`a later appearance with a conflicting ${name} fills nothing`, () => {
    const occurrences = [
      { issueId: 1, number: '1', onSale: '1963-09-01' },
      { issueId: 1, seriesName: 'Avengers (1963 - 1996)', ...later },
    ];
    const comics = catalogComics(occurrences);
    assert.equal(comics[0].seriesName, undefined);
    const rows = matchExportCsv(csv([[2536, 'Avengers (1963 - 1996)', '1', '9/1/1963']]), comics, occurrences);
    assert.deepEqual(rows.map(({ status }) => status), ['unmatched']);
  });
}

test('a date written with a time of day is not a conflicting date', () => {
  const [comic] = catalogComics([
    { issueId: 1, number: '1', onSale: '2007-06-20T00:00:00+0000' },
    { issueId: 1, seriesName: 'Star-Team (2007)', number: '1', onSale: '2007-06-20' },
  ]);
  assert.equal(comic.seriesName, 'Star-Team (2007)');
});

test('exact details slug supplies a missing viewer without needing a catalog title or date', () => {
  const items = [{ issueId: 1 }, { issueId: 2, findOnly: true }];
  const occurrences = [...items,
    { issueId: 1, url: details(1, 'star-team_2010_8') },
    { issueId: 2, url: details(2, 'star-team_2010_9') }];
  const text = csv([[101, 'Star-Team (2010 - 2019)', '8', '6/3/2017'],
    [102, 'Star-Team (2010 - 2019)', '9', '7/3/2017']]);
  const rows = matchExportCsv(text, items, occurrences);
  const input = inputFrom({ rows: [] });
  const mu = { status: 'owner-approved', asOf: '2026-11-18',
    approvedGroups: ['unknown-unlimited'], issueIds: [1] };
  const result = importNewCatalog(input, mu, items, rows);
  assert.deepEqual(result.input.links, [
    { issueId: 1, viewer: 101, basis: 'exact', match: 'details-slug', source: EXPORT_SOURCE },
  ]);
  assert.deepEqual(result.muInput.issueIds, [1]);
  assert.match(buildMuModule(result.muInput, items, result.input.links), /marvelComicsAppMuIssueIds = \[\];/);
  const [link] = result.input.links;
  assert.match(validateInput({ ...result.input, links: [{ ...link, match: 'guessed' }] }).join('\n'), /invalid details-slug/);
});

test('details slug matching leaves unrelated, nonunique, and contradictory evidence unresolved', () => {
  const titles = [
    'Different', 'Wrong ID', 'Two Comics', 'Two Viewers', 'Two Slugs', 'Reprint',
    'Wrong Issue', 'Variant', 'Host', 'Already Tagged', 'Wrong Volume', 'Carry',
  ];
  const text = csv(titles.map((title, i) => [101 + i, `${title} (2020)`, '1', '3/1/2020'])
    .concat([[125, 'Two Viewers (2020)', '1', '4/1/2020'], [126, 'Carry (2021)', '1', '4/1/2021']]));
  const items = [
    { issueId: 1, url: details(1, 'the_different_2020_1') },
    { issueId: 2, url: details(50, 'wrong_id_2020_1') },
    { issueId: 3, url: details(3, 'two_comics_2020_1') },
    { issueId: 30, url: details(30, 'two_comics_2020_1') },
    { issueId: 4, url: details(4, 'two_viewers_2020_1') },
    { issueId: 5, url: details(5, 'two_slugs_2020_1') },
    { issueId: 5, url: details(5, 'two_slugs_2021_1') },
    { issueId: 6, url: details(6, 'reprint_2020_1'), onSale: '2024-01-01' },
    { issueId: 7, url: details(7, 'wrong_issue_2020_1'), number: '1.1' },
    { issueId: 8, url: details(8, 'variant_2020_1'), variantLabel: 'Variant' },
    { issueId: 9, url: details(9, 'host_2020_1').replace('www.marvel.com', 'marvel.example') },
    { issueId: 10, url: details(10, 'already_tagged_2020_1') },
    { issueId: viewerKey(110), appViewer: 110 },
    { issueId: 11, url: details(11, 'wrong_volume_2021_1') },
    { issueId: 12, url: details(12, 'carry_2021_1'), seriesName: 'Carry', number: '1', onSale: '2020-03-01' },
  ];
  const rows = matchExportCsv(text, items);
  const { links } = selectLinks({ source: EXPORT_SOURCE, rows });
  assert.deepEqual(links, [{ issueId: 12, viewer: 112, basis: 'exact', source: EXPORT_SOURCE }]);
});

test('Ultimate X-Men #21 has a direct viewer in both saved and catalog records', () => {
  const list = JSON.parse(readFileSync(new URL('../src/data/new_ultimate_universe.json', import.meta.url), 'utf8'));
  const item = list.items.find(({ issueId }) => issueId === 113918);
  assert.ok(item);
  assert.equal(appLinkFor(item), viewer(23890));
  assert.equal(appLinkFor(String(item.issueId)), viewer(23890));
  assert.equal(marvelComicsAppMuIssueIds.includes(item.issueId), false);
  assert.equal(appLaunchUrl(new URLSearchParams(`a=${appViewerFor(item)}&i=${item.issueId}`)), viewer(23890));
});

test('new catalog import gives verified viewer links precedence over frozen fallbacks', () => {
  const base = inputFrom({ rows: [row(1, 'exact', [101])] });
  const items = [
    { issueId: 1 }, { issueId: 2 }, { issueId: 3 }, { issueId: 4 }, { issueId: 5 }, { issueId: 6 },
  ];
  const mu = { status: 'owner-approved', asOf: '2026-11-18',
    approvedGroups: ['unknown-unlimited'], excludedIssueIds: [3], issueIds: [2, 6] };
  const rows = [
    exportRow(1, 'exact', [901]), exportRow(2, 'exact', [902]), exportRow(3, 'exact', [903]),
    exportRow(4, 'exact', [104]), exportRow(5, 'ambiguous', [105], { ambiguity: 'cover-year-shift' }),
  ];
  assert.throws(() => buildMuModule(mu, items, base.links), /do not match/);
  const result = importNewCatalog(base, mu, items, rows);
  assert.deepEqual(result.input.links, [base.links[0],
    { issueId: 2, viewer: 902, basis: 'exact', source: EXPORT_SOURCE },
    { issueId: 3, viewer: 903, basis: 'exact', source: EXPORT_SOURCE },
    { issueId: 4, viewer: 104, basis: 'exact', source: EXPORT_SOURCE }]);
  assert.deepEqual(result.muInput, { ...mu, unapprovedIssueIds: [5] });
  assert.equal(result.added, 3);
  assert.equal(result.unapproved, 1);
  const fallbackModule = buildMuModule(result.muInput, items, result.input.links);
  assert.match(fallbackModule, /export const marvelComicsAppMuIssueIds = \[\s*6,\s*\];/,
    'legacy fallback approval remains recorded except where a verified viewer link supersedes it');
  assert.deepEqual(importNewCatalog(result.input, result.muInput, items, rows),
    { ...result, added: 0 }, 'repeated runs preserve input bytes and do not broaden approval');
  const next = importNewCatalog(result.input, result.muInput, items, [...rows, exportRow(6, 'exact', [106])]);
  assert.equal(next.added, 1);
  assert.deepEqual(next.muInput.unapprovedIssueIds, [5], 'a held comic can later obtain an exact match');
  assert.match(buildMuModule(next.muInput, items, next.input.links),
    /export const marvelComicsAppMuIssueIds = \[\];/);
  assert.deepEqual(next.input.exportSelection, result.input.exportSelection, 'first import accounting is retained');
  assert.throws(() => importNewCatalog(base, mu, items, [exportRow(4, 'exact', [101])]), /used by two comics/);
  for (const pending of [[2], [3], [1], [999], [5, 5], [6, 5], ['5']]) {
    assert.throws(() => buildMuModule({ ...result.muInput, unapprovedIssueIds: pending },
      items, result.input.links), /Refusing/);
  }
  assert.throws(() => buildMuModule({ ...result.muInput, issueIds: [] }, items, result.input.links), /do not match/);
  assert.deepEqual(base.links.map((link) => link.viewer), [101], 'original viewer links are not mutated');
  assert.deepEqual(mu.issueIds, [2, 6], 'fallback approval is not mutated');
});

test('new catalog import refuses a different private export before matching', () => {
  assert.throws(() => verifiedExportRows(Buffer.from(csv([[101, 'Fixture (2020)', '1', '3/1/2020']])), []),
    /SHA-256 differs/);
});

test('new catalog import does not turn a Find-only comic into a direct or legacy link', () => {
  const base = inputFrom({ rows: [row(1, 'exact', [101])] });
  const items = [{ issueId: 1 }, { issueId: 2 }, { issueId: 3 }, { issueId: 4 }, { issueId: 2, findOnly: true }];
  const mu = { status: 'owner-approved', asOf: '2026-11-18',
    approvedGroups: ['unknown-unlimited'], issueIds: [] };
  const rows = [exportRow(2, 'exact', [102]), exportRow(3, 'exact', [103]), exportRow(4, 'exact', [102])];
  const result = importNewCatalog(base, mu, items, rows);
  assert.deepEqual(result.input.links.map(({ issueId, viewer: number }) => [issueId, number]),
    [[1, 101], [3, 103]], 'the held match still participates in collision detection');
  assert.deepEqual(result.muInput.unapprovedIssueIds, [2, 4]);
  const verifiedHold = rows.slice(0, 2);
  assert.deepEqual(importNewCatalog(result.input, result.muInput, items, verifiedHold), { ...result, added: 0 });
  const invalid = mergeExportInput(base, { source: EXPORT_SOURCE, rows: verifiedHold });
  assert.throws(() => buildMuModule(result.muInput, items, invalid.links), /Find-only comic 2/);
  assert.throws(() => buildMuModule({ ...mu, issueIds: [2], unapprovedIssueIds: [4] }, items, result.input.links),
    /Find-only comic 2/);
});

test('new catalog import leaves a viewer already held by a viewer-only guide comic to that comic', () => {
  // Blood Hunt lists Midnight Sons: Blood Hunt #1 by its viewer alone. Linking the same viewer to the
  // provider number a later guide resolved would give that comic a second checkmark (#1601).
  const base = inputFrom({ rows: [row(1, 'exact', [101])] });
  const held = { issueId: viewerKey(102), appViewer: 102 };
  const items = [{ issueId: 1 }, { issueId: 2 }, { issueId: 3 }, held];
  const mu = { status: 'owner-approved', asOf: '2026-11-18', approvedGroups: ['unknown-unlimited'], issueIds: [] };
  const rows = [exportRow(2, 'exact', [102]), exportRow(3, 'exact', [103])];
  const result = importNewCatalog(base, mu, items, rows);
  assert.deepEqual(result.input.links.map(({ issueId, viewer: number }) => [issueId, number]), [[1, 101], [3, 103]]);
  assert.deepEqual(result.muInput.unapprovedIssueIds, [2]);
  const untagged = importNewCatalog(base, mu, [{ issueId: 1 }, { issueId: 2 }, { issueId: 3 },
    { issueId: viewerKey(102) }], rows);
  assert.equal(untagged.added, 2, 'a key without its own viewer field holds nothing');
});

test('private export merges exact selections without extending the year-shift approval', () => {
  const base = inputFrom({ rows: [row(1, 'exact', [101]), row(2, 'exact', [102])] });
  const matches = {
    source: EXPORT_SOURCE,
    rows: [
      exportRow(1, 'exact', [201]), exportRow(3, 'exact', [203]),
      exportRow(2, 'ambiguous', [202], { ambiguity: 'cover-year-shift' }),
      exportRow(4, 'exact', [204]), exportRow(5, 'exact', [205]), exportRow(5, 'exact', [206]),
      exportRow(6, 'unmatched', [207]),
    ],
    conflicts: [{ issueId: 4 }],
  };
  const merged = mergeExportInput(base, matches);
  assert.deepEqual(merged.links, [
    { issueId: 1, viewer: 201, basis: 'exact', source: EXPORT_SOURCE },
    base.links[1],
    { issueId: 3, viewer: 203, basis: 'exact', source: EXPORT_SOURCE },
  ]);
  assert.deepEqual(base.links.map((link) => link.viewer), [101, 102], 'input is not mutated');
  assert.deepEqual(merged.sources[EXPORT_SOURCE], EXPORT_PROVENANCE);
  assert.deepEqual(validateInput(merged), []);
  assert.equal(merged.counts.total, 3);
  assert.equal(merged.exportSelection.leftOut.conflict, 1);
  assert.equal(merged.exportSelection.leftOut.severalNumbers, 1);
  assert.deepEqual(mergeExportInput(merged, matches), merged, 'reimport is deterministic');
  assert.throws(() => mergeExportInput(base, {
    source: EXPORT_SOURCE, rows: [exportRow(3, 'exact', [102])],
  }), /used by two comics/, 'cross-source collisions cannot replace a different comic');
});

test('private export preserves refusals and requires its own exact source record', () => {
  const base = inputFrom({ rows: [] });
  const input = mergeExportInput(base, { source: EXPORT_SOURCE, rows: [exportRow(1, 'exact', [101])] });
  for (const change of [
    { sources: {} },
    { sources: { [EXPORT_SOURCE]: { ...EXPORT_PROVENANCE, sha256: 'unverified' } } },
    { links: [{ ...input.links[0], source: 'invented' }] },
    { links: [{ ...input.links[0], basis: 'cover-year-shift' }] },
    { links: [{ ...input.links[0], pages: [0] }] },
  ]) assert.throws(() => buildModule({ ...input, ...change }), /Refusing/);
  for (const bad of [
    { ...exportRow(1, 'exact', []), appLinks: ['https://www.marvelcomicsapp.com/issues/101'] },
    { ...exportRow(1, 'exact', [101]), pageUrl: page('marvel-legacy-reading-order') },
  ]) assert.throws(() => mergeExportInput(base, { source: EXPORT_SOURCE, rows: [bad] }), /Refusing export rows/);
  const shared = mergeExportInput(base, {
    source: EXPORT_SOURCE, rows: [exportRow(1, 'exact', [101]), exportRow(2, 'exact', [101])],
  });
  assert.deepEqual(shared.links, []);
  assert.equal(shared.exportSelection.leftOut.sharedNumber, 2);
  assert.throws(() => selectLinks({ source: 'invented', rows: [] }), /Unknown/);
});

test('1618 maintainer pairings require their own dated Issue provenance and reject collisions', () => {
  const source = 'maintainer-issue-1618';
  const record = {
    kind: 'maintainer-supplied',
    issue: 'https://github.com/raymond-nassar/recap-page/issues/1618',
    receivedAt: '2026-11-30',
  };
  const supplied = { issueId: 2, viewer: 102, basis: 'maintainer-supplied', source };
  const base = inputFrom({ rows: [row(1, 'exact', [101])] });
  const input = {
    ...base, sources: { [source]: record },
    counts: { ...base.counts, maintainerSupplied: 1, total: 2 },
    links: [...base.links, supplied],
  };
  assert.deepEqual(validateInput(input), []);
  assert.match(buildModule(input), /\[2,102\]/);
  for (const change of [
    { sources: {} },
    { sources: { [source]: { ...record, kind: 'export' } } },
    { sources: { [source]: { ...record, issue: 'https://example.invalid/issues/1618' } } },
    { sources: { [source]: { ...record, issue: record.issue.replace('1618', '1619') } } },
    { sources: { [source]: { ...record, receivedAt: '' } } },
    { sources: { [source]: { ...record, receivedAt: '2026-02-30' } } },
    { sources: { 'maintainer-issue-01618': record } },
    { links: [...base.links, { ...supplied, basis: 'exact' }] },
    { links: [...base.links, { ...supplied, source: EXPORT_SOURCE }] },
    { links: [...base.links, { ...supplied, source: undefined, pages: [0] }] },
    { links: [...base.links, { ...supplied, pages: [0] }] },
    { links: [...base.links, { ...supplied, viewer: 101 }] },
    { links: [...base.links, supplied, { ...supplied, issueId: 3 }] },
    { links: [...base.links, supplied, { ...supplied, viewer: 103 }] },
  ]) assert.throws(() => buildModule({ ...input, ...change }), /Refusing/, JSON.stringify(change));
  const merged = mergeExportInput(input, { source: EXPORT_SOURCE, rows: [exportRow(3, 'exact', [103])] });
  assert.deepEqual(merged.links, [...input.links, { issueId: 3, viewer: 103, basis: 'exact', source: EXPORT_SOURCE }]);
  assert.deepEqual(merged.sources[source], record);
  assert.equal(merged.counts.maintainerSupplied, 1);
  assert.throws(() => mergeExportInput(input, {
    source: EXPORT_SOURCE, rows: [exportRow(3, 'exact', [102])],
  }), /used by two comics/);
  const replaced = mergeExportInput(input, { source: EXPORT_SOURCE, rows: [exportRow(2, 'exact', [104])] });
  assert.equal(replaced.counts.maintainerSupplied, 0, 'later source selection cannot leave stale accounting');
});

test('950 validation refuses a link that is not a published viewer link', () => {
  const good = { pages: [page('fixture-event-reading-order')], links: [{ issueId: 1, viewer: 5, basis: 'exact', pages: [0] }] };
  assert.deepEqual(validateInput(good), []);
  for (const links of [
    [{ issueId: 1, viewer: 0, basis: 'exact', pages: [0] }],
    [{ issueId: 1, viewer: 5, basis: 'guess', pages: [0] }],
    [{ issueId: 1, viewer: 5, basis: 'exact', pages: [1] }],
    [{ issueId: 2, viewer: 5, basis: 'exact', pages: [0] }, { issueId: 1, viewer: 6, basis: 'exact', pages: [0] }],
    [{ issueId: 1, viewer: 5, basis: 'exact', pages: [0] }, { issueId: 2, viewer: 5, basis: 'exact', pages: [0] }],
  ]) {
    assert.notDeepEqual(validateInput({ ...good, links }), [], JSON.stringify(links));
    assert.throws(() => buildModule({ ...good, links }), /Refusing/);
  }
  assert.notDeepEqual(validateInput({ ...good, pages: [page('marvel-legacy-reading-order')] }), []);
  assert.equal(inputFrom({ rows: [] }).counts.total, 0);
});

test('950 the bundled module is current with its input and every comic resolves to its own link', () => {
  const input = JSON.parse(readFileSync(INPUT_PATH, 'utf8'));
  assert.deepEqual(validateInput(input), []);
  assert.equal(readFileSync(MODULE_PATH, 'utf8').replace(/\r\n/g, '\n'), buildModule(input));
  assert.equal(input.counts.total, input.links.length);
  assert.equal(input.counts.exact + input.counts.coverYearShift + (input.counts.maintainerSupplied ?? 0), input.counts.total);
  for (const link of input.links) assert.equal(appViewerFor(link.issueId), String(link.viewer));
  assert.equal(appViewerFor('12459'), appViewerFor(12459), 'saved comics are keyed by string');
  assert.equal(appViewerFor(42), null);
  for (const value of [null, undefined, '012459', 0, -1, 1.5, {}]) assert.equal(appViewerFor(value), null);
});

test('950 viewer numbers only ever rebuild the published link shape', () => {
  assert.equal(appViewerUrl(18255), viewer(18255));
  assert.equal(appViewerUrl('18255'), viewer(18255));
  for (const value of ['0', '012', '1/2', '1234567890', 'https://evil.example', null, '', ' 5']) {
    assert.equal(appViewerUrl(value), null, String(value));
    assert.equal(viewerNumber(value), null, String(value));
  }
});

test('1789 the story summary address takes the viewer number and refuses whatever the viewer refuses', () => {
  assert.equal(appIssuesUrl(22129), 'https://www.marvelcomicsapp.com/issues/22129');
  assert.equal(appIssuesUrl('22129'), 'https://www.marvelcomicsapp.com/issues/22129');
  for (const value of ['0', '012', '1/2', '1234567890', 'https://evil.example', null, '', ' 5', undefined, {}]) {
    assert.equal(appIssuesUrl(value), null, String(value));
  }
});

// The summary page must be the same comic Read opens, so both addresses come from one viewer number.
test('1789 a comic links its story summary from the number Read uses, and a comic without one gets none', () => {
  const list = JSON.parse(readFileSync(new URL('../src/data/new_ultimate_universe.json', import.meta.url), 'utf8'));
  const item = list.items.find(({ issueId }) => issueId === 113918);
  assert.equal(appLinkFor(item), viewer(23890));
  assert.equal(appSummaryLinkFor(item), 'https://www.marvelcomicsapp.com/issues/23890');
  const tagged = { issueId: viewerKey(18255), appViewer: '18255', title: 'Tagged (2020) #1' };
  assert.equal(appSummaryLinkFor(tagged), appLinkFor(tagged).replace('/viewer/', '/issues/'));
  assert.equal(appSummaryLinkFor({ issueId: 11185, title: 'Unlinked' }), null);
  assert.equal(appSummaryLinkFor({ issueId: -1001, title: 'Hand added' }), null);
  assert.equal(appSummaryLinkFor(null), null);
});

function fakeLink(text = '\n  Story summary\n  ') {
  const attributes = new Map([['href', 'https://stale.example/'], ['aria-label', 'Stale']]);
  return {
    hidden: false,
    textContent: text,
    get href() { return attributes.get('href'); },
    set href(value) { attributes.set('href', value); },
    getAttribute: (name) => attributes.get(name) ?? null,
    setAttribute: (name, value) => attributes.set(name, String(value)),
    removeAttribute: (name) => attributes.delete(name),
    hasAttribute: (name) => attributes.has(name),
  };
}

// A stale address left on a hidden link would still be followed by anything that reads the href, so
// a comic without a viewer strips it rather than only hiding the link.
test('1789 the Story Summary link is painted for a linked comic and hidden and stripped otherwise', () => {
  const list = JSON.parse(readFileSync(new URL('../src/data/new_ultimate_universe.json', import.meta.url), 'utf8'));
  const item = { ...list.items.find(({ issueId }) => issueId === 113918), title: 'Ultimate X-Men (2024) #21' };
  for (const issue of [null, { issueId: 11185, title: 'Unlinked' }]) {
    const link = fakeLink();
    paintSummaryLink(link, issue);
    assert.equal(link.hidden, true);
    assert.equal(link.hasAttribute('href'), false);
    assert.equal(link.hasAttribute('aria-label'), false);
  }
  const link = fakeLink();
  link.hidden = true;
  paintSummaryLink(link, item);
  assert.equal(link.hidden, false);
  assert.equal(link.href, 'https://www.marvelcomicsapp.com/issues/23890');
  assert.equal(link.getAttribute('aria-label'), 'Story summary: Ultimate X-Men (2024) #21 on Marvel Comics');
  assert.doesNotThrow(() => paintSummaryLink(null, item));
});

test('1601 the launch builds no Marvel Unlimited address, whatever the query carries', () => {
  // #950 used to turn a checked m number into a marvelcomicsapp.com/mu/issues address. That route is
  // retired, so an m-only query launches nothing in the app and only a single a still opens a viewer.
  for (const query of ['m=10441&i=10441', 'm=10441', 'm=10441&i=42', 'm=10441&m=10441&i=10441',
    'm=10441&i=10441&i=42', 'm=012&i=012', 'm=0&i=0']) {
    assert.equal(appLaunchUrl(new URLSearchParams(query)), null, query);
  }
  assert.equal(appLaunchUrl(new URLSearchParams('a=18255&m=10441&i=10441')), viewer(18255));
  assert.equal(appLaunchUrl(new URLSearchParams('a=18255&a=18255')), null, 'a repeated viewer is refused');
  assert.equal(appLaunchUrl(new URLSearchParams('a=012')), null);
});

test('950 MU selection freezes only approved positive unlinked comics and refuses other inputs', () => {
  const items = [
    { issueId: 10441, mu: '2008-04-30', digitalId: 10002 },
    { issueId: 4, mu: null, digitalId: null },
    { issueId: 5, mu: '1963-03-01', digitalId: 5 },
    { issueId: 6, mu: '2026-12-01', digitalId: 6 },
    { issueId: 7, mu: '2020-01-01', digitalId: null },
    { issueId: -8, mu: '2020-01-01', digitalId: 8 },
    { issueId: 12459, mu: '2020-01-01', digitalId: 9 },
  ];
  const links = [{ issueId: 12459, viewer: 18255 }];
  const asOf = '2026-11-18';
  const approved = muInputFrom(items, links, ['recorded-unlimited'], asOf);
  assert.deepEqual(approved.issueIds, [10441]);
  const all = muInputFrom([...items, items[0]], links, ['recorded-unlimited', 'unknown-unlimited'], asOf);
  assert.deepEqual(all.issueIds, [4, 5, 6, 7, 10441], 'sorted, unique, no stand-ins or viewer-linked comics');
  assert.match(buildMuModule(approved, items, links), /10441/);
  assert.deepEqual(muInputFrom(items, links, ['recorded-unlimited'], asOf, [10441]).issueIds, []);
  assert.throws(() => muInputFrom(items, links, ['unreviewed'], asOf), /Unknown/);
  for (const issueIds of [[-8], [12459], [999], [4], [10441, 10441], [7, 4], ['10441'], [1234567890]]) {
    assert.throws(() => buildMuModule({ ...approved, issueIds }, items, links), /Refusing/, JSON.stringify(issueIds));
  }
  assert.throws(() => buildMuModule({ ...approved, excludedIssueIds: [10441] }, items, links), /excluded/);
  assert.throws(() => buildMuModule({ ...approved, issueIds: [] }, items, links), /do not match/);
  assert.throws(() => buildMuModule({ ...approved, status: 'awaiting-owner-handcheck' }, items, links), /pending/);
  assert.throws(() => buildMuModule({ ...approved, approvedGroups: ['unreviewed'] }, items, links), /group/);
});

test('950 the bundled MU set is current and frozen to its approval record, but gives no comic a link', () => {
  const approval = JSON.parse(readFileSync(MU_INPUT_PATH, 'utf8'));
  const input = JSON.parse(readFileSync(INPUT_PATH, 'utf8'));
  assert.equal(readFileSync(MU_MODULE_PATH, 'utf8').replace(/\r\n/g, '\n'),
    buildMuModule(approval, catalogComics(), input.links));
  // The approval record stays frozen; a number that later gains a verified viewer leaves the module
  // and must open exactly that viewer instead.
  const viewers = new Map(input.links.map((link) => [link.issueId, link.viewer]));
  const superseded = approval.issueIds.filter((id) => viewers.has(id));
  assert.deepEqual(marvelComicsAppMuIssueIds, approval.issueIds.filter((id) => !viewers.has(id)));
  for (const id of superseded) assert.equal(appLinkFor(id), viewer(viewers.get(id)));
  assert.deepEqual(approval.excludedIssueIds, [11185]);
  assert.equal(appLinkFor(11185), null);
  // #1601: an MU-only comic is not a direct link any more, so it shows Find on Marvel Comics.
  for (const id of marvelComicsAppMuIssueIds) {
    assert.equal(appViewerFor(id), null);
    assert.equal(appLinkFor(id), null);
    assert.equal(appLinkFor(String(id)), null);
  }
  for (const link of input.links) assert.equal(appLinkFor(link.issueId), viewer(link.viewer));
  for (const id of [-1001, 999999999, '010441', undefined, {}]) assert.equal(appLinkFor(id), null);
});

const armageddon = JSON.parse(readFileSync(new URL('../src/data/avengers_armageddon.json', import.meta.url), 'utf8'));
const armageddonPairs = [
  [130523, 36959], [132862, 25698],
  [134097, 36240], [134098, 36241], [134099, 36383], [134100, 36862], [134101, 36924],
  [134111, 25621], [134112, 36190], [134113, 25623], [134114, 36192], [135239, 25669],
];
for (const [issueId, number] of armageddonPairs) {
  test(`1427 comic ${issueId} opens its supplied viewer from the guide and saved identity`, () => {
    const item = armageddon.items.find((issue) => issue.issueId === issueId);
    assert.ok(item);
    assert.equal(appLinkFor(item), viewer(number));
    assert.equal(appLinkFor(String(issueId)), viewer(number));
    assert.equal(marvelComicsAppMuIssueIds.includes(issueId), false);
    assert.equal(appLaunchUrl(new URLSearchParams(`a=${appViewerFor(item)}&i=${issueId}`)), viewer(number));
  });
}

test('1821 the Last Rites Infinity Comic opens the viewer the owner supplied from its guide and saved identity', () => {
  const fall = JSON.parse(readFileSync(new URL('../src/data/krakoa_before_fall_of_the_house_of_x.json', import.meta.url), 'utf8'));
  const item = fall.items.find((issue) => issue.issueId === 114387);
  assert.equal(item.identityEvidenceKind, 'owner-confirmed-identity');
  assert.equal(appLinkFor(item), viewer(23332));
  assert.equal(appLinkFor('114387'), viewer(23332));
  assert.equal(appLaunchUrl(new URLSearchParams(`a=${appViewerFor(item)}&i=114387`)), viewer(23332));
});

// #1864: the export paired these five comics with the same-numbered issue of the other volume of
// the same name. Each corrected viewer is the issue the comic's own Marvel Comics page redirects to,
// checked 2026-12-28 and 2026-12-29 and recorded on the Issue before the table changed.
test('the five #1864 comics open their own volume in the Marvel Comics app', () => {
  const input = JSON.parse(readFileSync(new URL('../scripts/data/marvel-comics-app-links/links.json', import.meta.url), 'utf8'));
  const corrected = [[56214, 27365], [56215, 27366], [76790, 32047], [76791, 32048], [76792, 32054]];
  for (const [issueId, viewer] of corrected) {
    assert.deepEqual(input.links.find((link) => link.issueId === issueId),
      { issueId, viewer, basis: 'maintainer-supplied', source: 'maintainer-issue-1864' });
    assert.equal(appViewerFor(issueId), String(viewer));
  }
  assert.equal(input.sources['maintainer-issue-1864'].issue, 'https://github.com/raymond-nassar/recap-page/issues/1864');
  const wrongVolume = new Set([12286, 12288, 30317, 30318, 30319]);
  assert.deepEqual(input.links.filter((link) => wrongVolume.has(link.viewer)), []);
});
