import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { modernTimelineLists, parseCatalog } from '../src/js/lib/catalog.js';
import { beforeCbh20IssueIds, beforeCbh20ManifestEntry } from './helpers/cbh-20-essentials-history.mjs';
import { buildComparisonReport } from '../scripts/lib/cbh-overlap.mjs';
import { curatedRelationshipReportDigestFor } from '../scripts/lib/owner-guide.mjs';
import { marvelNow2StopIds } from './helpers/current-reading-library.mjs';
import { beforeMarvelNow2OwnerLibrary } from './helpers/marvel-now-2-history.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => JSON.parse(readFileSync(join(ROOT, file), 'utf8'));
const catalog = parseCatalog(read('src/data/catalog.json'));
const ARTICLE = 'https://www.comicbookherald.com/20-essential-marvel-comics-since-secret-wars-fast-track-2016-2026/';

// The owner's 2026-12-29 rule: each run is its own stop at the end of its year, in this order.
const RUNS = [
  ['vision-2015', 2015, 12], ['all-new-wolverine', 2015, 7], ['ms-marvel-by-g-willow-wilson', 2015, 6],
  ['all-new-wolverine-after-civil-war-ii', 2016, 23], ['ms-marvel-after-civil-war-ii', 2016, 27],
  ['black-panther-by-ta-nehisi-coates', 2016, 50], ['hawkeye-by-kelly-thompson', 2016, 16],
  ['ultimates-2', 2016, 6], ['ultimates-2-after-secret-empire', 2017, 3], ['black-bolt-2017', 2017, 12],
  ['thanos-wins', 2017, 6], ['cosmic-ghost-rider-2018', 2018, 5], ['thor-after-war-of-the-realms', 2019, 4],
  ['daredevil-after-devils-reign', 2022, 14],
];

test('the 20 essentials runs sit at the end of their years and the lead-in sits before Civil War II', () => {
  const selected = modernTimelineLists(catalog.lists);
  const at = (id) => selected.findIndex((entry) => entry.id === id);
  // The Marvel NOW! 2.0 runs came later under the same rule, so they follow these in their years.
  const runIds = new Set([...RUNS.map(([id]) => id), ...marvelNow2StopIds]);
  for (const [id, year, count] of RUNS) {
    const index = at(id);
    assert.ok(index >= 0, `${id} is on the timeline`);
    const entry = selected[index];
    assert.deepEqual([entry.timeline, entry.count, entry.source], [year, count, ARTICLE], id);
    assert.deepEqual(selected.slice(index + 1).filter((other) => !runIds.has(other.id) && other.timeline <= year)
      .map((other) => other.id), [], `${id} is read after every earlier stop of ${year}`);
  }
  assert.deepEqual(RUNS.map(([id]) => at(id)), RUNS.map(([id]) => at(id)).sort((a, b) => a - b),
    'the runs keep the approved order');
  const leadIn = at('ultimates-before-civil-war-ii');
  assert.deepEqual([selected[leadIn].count, selected[leadIn + 1].id], [6, 'civil-war-ii']);
});

test('the 20 essentials history maps back only the published or the approved extension', () => {
  const thor = 'thor-before-war-of-the-realms';
  const current = read('src/data/thor_before_war_of_the_realms.json').items.map(({ issueId }) => issueId);
  const published = beforeCbh20IssueIds(thor, current);
  assert.equal(published.length, 51);
  assert.deepEqual(beforeCbh20IssueIds(thor, published), published);
  assert.throws(() => beforeCbh20IssueIds(thor, current.slice(1)), /neither the published one nor/);
  assert.throws(() => beforeCbh20IssueIds(thor, [...current].reverse()), /neither the published one nor/);
  const entry = read('src/data/curated-lists.json').lists.find(({ id }) => id === thor);
  assert.equal(beforeCbh20ManifestEntry(entry).expect, 51);
  assert.throws(() => beforeCbh20ManifestEntry({ ...entry, expect: entry.expect + 1 }), /not the approved count/);
});

// The approval binds each stop's report to the library it was compared against, and a rename on
// 2026-12-29 left fourteen of those digests stale with every other test still green. Rebuilding
// each report from the current library is what catches a library change the review has not seen.
test('every 20 essentials relationship report matches the current library it was approved against', async () => {
  const record = read('scripts/data/cbh-20-essentials-relationships.json');
  assert.equal(record.candidates.length, 15);
  for (const candidate of record.candidates) {
    const id = candidate.candidateId;
    const entry = catalog.lists.find((list) => list.id === id);
    const issueIds = read(`src/data/${entry.file}`).items.map((item) => item.issueId);
    const library = await beforeMarvelNow2OwnerLibrary(id);
    assert.equal(candidate.libraryDigest, library.libraryDigest, `${id}: library digest`);
    const report = {
      candidateId: id, ledgerDigest: null,
      ...buildComparisonReport({ candidateIds: issueIds, orders: library.orders }),
    };
    report.reportDigest = curatedRelationshipReportDigestFor(report);
    assert.equal(candidate.reportDigest, report.reportDigest, `${id}: report digest`);
    assert.deepEqual(candidate.report, report, `${id}: report`);
  }
});
