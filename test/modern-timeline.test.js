import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { modernTimelinePosition, timelineStops } from '../src/js/views/catalog.js';
import { currentReadingCensus } from './helpers/current-reading-library.mjs';
import { installmentStorylineIds } from './helpers/modern-timeline-installment-history.mjs';
import { retiredXmenEntry, retiredXmenIds } from './helpers/xmen-era-history.mjs';
import { compareIssueSets, issueIdsFromValue } from '../scripts/lib/cbh-overlap.mjs';
import { curatedLedgerDigestFor, curatedRelationshipReportDigestFor } from '../scripts/lib/owner-guide.mjs';
import { validateApprovalDigest } from '../scripts/lib/cbh-inventory.mjs';
import { supplementItemFields } from '../scripts/lib/owner-external-supplement.mjs';

import {
  MODERN_TIMELINE_CHECKPOINTS,
  MODERN_TIMELINE_FAMILY_ERAS,
  MODERN_TIMELINE_FEATURED_ID,
  MODERN_TIMELINE_FEATURED_ROUTES,
  MODERN_TIMELINE_CHAPTER_COUNT,
  MODERN_TIMELINE_CONTINUATION_YEAR,
  MODERN_TIMELINE_START_YEAR,
  eraSections,
  groupCatalog,
  modernTimelineEventBadge,
  modernTimelineFeaturedList,
  modernTimelineFeaturedCard,
  modernTimelineEntries,
  modernTimelineLists,
  MODERN_TIMELINE_EXCLUDED_IDS,
  catalogListBrowseRoute,
  modernTimelineStories,
  parseCatalog,
  publishingCategoryStories,
  isModernTimelineChapterId,
  shelfLists,
  storyYear,
  timelineCheckpointTargets,
  timelineFamilyEraStops,
  timelineDrawOrder,
  timelineSectionStops,
} from '../src/js/lib/catalog.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const catalog = parseCatalog(JSON.parse(
  readFileSync(join(ROOT, 'src', 'data', 'catalog.json'), 'utf8'),
));
const stories = groupCatalog(catalog.lists);
const styles = readFileSync(join(ROOT, 'src', 'styles.css'), 'utf8');
const catalogPresentationSource = readFileSync(
  join(ROOT, 'src', 'js', 'views', 'shared', 'catalog-presentation.js'),
  'utf8',
);
const mainSource = readFileSync(join(ROOT, 'src', 'js', 'main.js'), 'utf8');

const story = (key, ...lists) => ({ key, lists });
const list = (id, timeline, extra = {}) => ({
  id,
  name: id,
  type: 'event',
  timeline,
  ...extra,
});

test('Siege keeps the full approved Avengers and Thunderbolts reading in the catalog, off the timeline', () => {
  const id = 'siege-dark-reign-prelude';
  const selected = modernTimelineLists(catalog.lists);
  const entry = catalog.lists.find((item) => item.id === id);
  assert.ok(entry);
  assert.equal(entry.timeline, 2010);
  assert.equal(entry.collections, 0);
  assert.equal(entry.count, 107);
  assert.match(entry.description, /prelude beginning in 2008/);
  // #1626: Dark Reign holds the prelude's 78 comics that Siege: Event and tie-ins does not, so the
  // timeline reads each comic once and a saved copy of the 107-comic list keeps its catalog id.
  assert.deepEqual(selected.filter((item) => item.timeline === 2010).map((item) => item.id), [
    'dark-reign-before-siege', 'siege-tie-ins', 'doomwar', 'second-coming', 'thanos-imperative',
    'x-men-curse-of-the-mutants', 'shadowland', 'wolverine-goes-to-hell', 'hercules-before-chaos-war', 'chaos-war',
  ]);
  assert.equal(selected.length, currentReadingCensus.modernTimeline);
  assert.equal(selected.filter((item) => item.id === id).length, 0);
  assert.ok(!selected.some((item) => item.id === 'dark-reign-avengers'));
  const payload = JSON.parse(readFileSync(join(ROOT, 'src', 'data', entry.file), 'utf8'));
  const vector = payload.items.map((item) => item.issueId);
  assert.equal(createHash('sha256').update(JSON.stringify(vector)).digest('hex'),
    'caae0c6f1f8b0e00adf52726862f387b6c814edfb1855a82e3111e3f347c2003');
  assert.deepEqual([vector[0], vector.at(-1)], [22980, 31473]);
  assert.equal(new Set(vector).size, 107);
  assert.equal(payload.placeholders, 0);
  assert.equal(payload.sectionKind, 'reading-blocks');
  assert.equal(new Set(payload.items.map((item) => item.collectedIn)).size, 7);
  assert.match(payload.items[0].collectedIn, /^Dark Reign prelude/);
  assert.match(payload.items.at(-1).collectedIn, /Siege aftermath/);
  for (const [seriesId, first, last] of [
    [6599, 1, 16], [753, 48, 64], [1866, 21, 36], [1945, 20, 35], [18527, 126, 143],
  ]) {
    const numbers = payload.items.filter((item) => item.seriesId === seriesId).map((item) => Number(item.number));
    assert.deepEqual([...numbers].sort((a, b) => a - b),
      Array.from({ length: last - first + 1 }, (_, index) => first + index), `series ${seriesId}`);
  }
  assert.deepEqual(payload.items.filter((item) => item.seriesId === 9178).map((item) => item.title), [
    'Siege (2009) #1', 'Siege (2009) #2', 'Siege (2009) #3', 'Siege (2009) #4',
  ]);
  const crossoverAt = vector.indexOf(23790);
  assert.deepEqual(vector.slice(crossoverAt, crossoverAt + 4), [23790, 23748, 23984, 23940]);
  const utopiaAt = vector.indexOf(27513);
  assert.deepEqual(vector.slice(utopiaAt, utopiaAt + 6), [27513, 26966, 24812, 26967, 24813, 27512]);
});

test('Hickman Avengers lead-ups sit just before Infinity, Original Sin and Secret Wars and repeat no timeline comic', () => {
  const selected = modernTimelineLists(catalog.lists);
  const at = (id) => selected.findIndex((item) => item.id === id);
  const items = (id) => JSON.parse(readFileSync(join(ROOT, 'src', 'data',
    catalog.lists.find((item) => item.id === id).file), 'utf8')).items;
  const label = (item) => item.title.replace(/^(New )?Avengers (World )?\((2012|2013|2014)\) #/,
    (_, isNew, world) => (isNew ? 'NA' : world ? 'AW' : 'A'));
  const range = (prefix, first, last) => Array.from({ length: last - first + 1 }, (_, i) => `${prefix}${first + i}`);
  // Comic Book Herald's Secret Wars guide, section VI, retrieved 2026-12-12. Avengers #14 to #17
  // follow at positions 21 to 24 and are left to the Infinity list, which already reads them.
  const before = [...range('NA', 1, 3), ...range('A', 1, 6), ...range('NA', 4, 6), ...range('A', 7, 13), 'NA7'];
  const timeRunsOut = ['AW17', 'A34.1', 'A34.2', 'A35', 'NA24', 'AW18', 'AW19', 'A36', 'NA25', 'A37', 'NA26',
    'A38', 'AW20', 'AW21', 'NA27', 'A39', 'NA28', 'A40', 'NA29', 'A41', 'NA30', 'A42', 'NA31', 'NA32', 'A43',
    'NA33', 'A44'];
  // The section names position 45 only as New Avengers Annual #1; the owner chose the 2014 annual
  // (#1813). The optional Captain America detour at 58 and 59 was left out by the owner's choice.
  const road = ['A24', 'NA14', 'NA15', 'New Avengers Annual (2014) #1', 'A25', 'A26', 'A27', 'A28', ...range('NA', 16, 23)];
  const positions = (first, last, skip = []) => range('', first, last).map(Number)
    .filter((position) => !skip.includes(position));
  for (const [id, event, vector, sourcePositions] of [
    ['avengers-before-infinity', 'infinity', before, positions(1, 20)],
    ['avengers-road-to-time-runs-out', 'original-sin', road, positions(42, 57)],
    ['avengers-time-runs-out', 'secret-wars-2015-event-tie-ins', timeRunsOut, positions(60, 86)],
  ]) {
    assert.ok(at(id) >= 0, `${id} is on the timeline`);
    assert.equal(at(event), at(id) + 1, `${id} leads straight into ${event}`);
    assert.equal(selected[at(id)].timeline, selected[at(event)].timeline);
    assert.deepEqual(items(id).map(label), vector, id);
    const checklist = readFileSync(join(ROOT, 'src', 'data', 'orders', `${id}.md`), 'utf8');
    assert.deepEqual([...checklist.matchAll(/mrt:source-occurrence=(\d+)/g)].map((match) => Number(match[1])),
      sourcePositions, `${id} keeps its section VI positions`);
    const own = new Set(items(id).map((item) => item.issueId));
    for (const other of selected) if (other.id !== id) {
      assert.deepEqual(items(other.id).filter((item) => own.has(item.issueId)).map((item) => item.title), [],
        `${id} repeats a comic ${other.id} already reads`);
    }
  }
  const roadChecklist = readFileSync(join(ROOT, 'src', 'data', 'orders', 'avengers-road-to-time-runs-out.md'), 'utf8');
  assert.doesNotMatch(roadChecklist, /Unresolved source positions/);
  assert.deepEqual(items('infinity').filter((item) => /^Avengers \(2012\) #1[4-7]$/.test(item.title))
    .map((item) => item.title), range('Avengers (2012) #', 14, 17));
});

// Each lead-up keeps the source positions it publishes, so a dropped, moved or renumbered comic
// fails here rather than reading as a shorter list. Positions and gaps were derived from the
// Comic Book Herald sections each checklist names, retrieved on 2026-12-12. The 20 essentials since
// Secret Wars article extended three of them with rows that carry no source position; the fourth
// number counts those rows so the extension cannot grow or shrink unseen.
test('event lead-ups sit just before their events, keep their source positions and repeat no timeline comic', () => {
  const selected = modernTimelineLists(catalog.lists);
  const at = (id) => selected.findIndex((item) => item.id === id);
  const items = (id) => JSON.parse(readFileSync(join(ROOT, 'src', 'data',
    catalog.lists.find((item) => item.id === id).file), 'utf8')).items;
  const span = (first, last) => Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const leadUps = [
    ['thor-before-war-of-the-realms', 'venom-before-absolute-carnage', span(1, 51), 25],
    ['venom-before-absolute-carnage', 'war-of-the-realms', span(1, 18)],
    ['eternals-before-judgment-day', 'judgment-day', [...span(7, 17), 21]],
    ['venom-before-king-in-black', 'king-in-black', [1, 2, ...span(4, 26)]],
    ['uncanny-avengers-before-axis', 'axis', span(1, 23)],
    ['hercules-before-chaos-war', 'chaos-war', span(13, 44)],
    ['skrulls-before-empyre', 'empyre', span(44, 49)],
    ['krakoa-before-x-of-swords', 'x-of-swords', span(1, 16).filter((position) => position !== 8)],
    ['avengers-before-heroes-reborn', 'heroes-reborn-2021', [...span(7, 12), ...span(21, 45)]],
    ['guardians-of-the-galaxy-before-the-last-annihilation', 'last-annihilation', [...span(1, 5), ...span(7, 14)]],
    ['doctor-strange-before-the-death-of-doctor-strange', 'death-of-doctor-strange', span(18, 27)],
    ['krakoa-before-inferno', 'x-men-inferno', [...span(1, 6), 8]],
    ['daredevil-before-devils-reign', 'devils-reign', span(14, 50)],
    // Mary Jane & Black Cat: Beyond, road position 20, is read after Amazing Spider-Man #87 as the
    // Spider-Man guide's Beyond volume places it.
    ['spider-man-and-madelyne-pryor-before-dark-web', 'dark-web',
      [...span(1, 13), 20, ...span(14, 19), ...span(21, 24), ...span(27, 34), ...span(36, 46), ...span(48, 52)]],
    ['spider-man-before-gang-war', 'gang-war', span(11, 20)],
    ['krakoa-before-fall-of-the-house-of-x', 'fall-house-x-rise-powers-x',
      [1, 2, 6, ...span(13, 23), 26, 29, 34, 36, 37, 42, 100, 101, 113, 114, 116, 131, 141, 144, 146]],
    ['blade-and-moon-knight-before-blood-hunt', 'blood-hunt', [...span(8, 34), ...span(36, 39), 45], 23],
    ['doctor-doom-before-one-world-under-doom', 'one-world-under-doom', [1, 2, 3, 5], 16],
  ];
  for (const [id, next, sourcePositions, articleRows = 0] of leadUps) {
    assert.ok(at(id) >= 0, `${id} is on the timeline`);
    assert.equal(at(next), at(id) + 1, `${id} leads straight into ${next}`);
    assert.equal(items(id).length, sourcePositions.length + articleRows, id);
    const checklist = readFileSync(join(ROOT, 'src', 'data', 'orders', `${id}.md`), 'utf8');
    assert.deepEqual([...checklist.matchAll(/mrt:source-occurrence=(\d+)/g)].map((match) => Number(match[1])),
      sourcePositions, `${id} keeps its source positions`);
    const own = new Set(items(id).map((item) => item.issueId));
    for (const other of selected) if (other.id !== id) {
      assert.deepEqual(items(other.id).filter((item) => own.has(item.issueId)).map((item) => item.title), [],
        `${id} repeats a comic ${other.id} already reads`);
    }
  }
  assert.equal(selected[at('thor-before-war-of-the-realms')].timeline, selected[at('war-of-the-realms')].timeline);
  for (const [id, next] of leadUps.slice(1)) assert.equal(selected[at(id)].timeline, selected[at(next)].timeline, id);
  const hercules = readFileSync(join(ROOT, 'src', 'data', 'orders', 'hercules-before-chaos-war.md'), 'utf8');
  // #1814: the owner chose record 29277 for the guide's "Siege Of Olympus Prologue" and kept it at
  // position 38, between Incredible Hercules #141 and Fall of an Avenger #1, so no gap is left.
  assert.match(hercules, /<!-- mrt:source-occurrence=38 -->\]\(https:\/\/www\.marvel\.com\/comics\/issue\/29277\//);
  assert.deepEqual(items('hercules-before-chaos-war').slice(24, 27).map((item) => item.issueId), [28315, 29277, 30722]);
  assert.doesNotMatch(hercules, /Unresolved source positions|issues\/1814/);
  const fall = readFileSync(join(ROOT, 'src', 'data', 'orders', 'krakoa-before-fall-of-the-house-of-x.md'), 'utf8');
  // #1821: the owner named the Last Rites Infinity Comic, and chose the standard Gala over its vertical
  // Infinity Comics edition, 106802, so positions 21 and 22 are these two comics and no gap is left.
  assert.match(fall, /<!-- mrt:source-occurrence=21 --> <!-- mrt:identity-evidence=owner-confirmed-identity -->\]\(https:\/\/www\.marvel\.com\/comics\/issue\/114387\//);
  assert.deepEqual(items('krakoa-before-fall-of-the-house-of-x').slice(11, 13).map((item) => item.issueId), [114387, 115803]);
  assert.doesNotMatch(fall, /Unresolved source positions|issues\/1821/);
});

test('lead-up names agree in discovery, payloads, checklists and the generated guide index', () => {
  const manifest = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'curated-lists.json'), 'utf8'));
  const index = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'rated-guide-index.json'), 'utf8'));
  for (const [id, name] of [
    ['krakoa-before-x-of-swords', 'The Road to X of Swords'],
    ['avengers-before-heroes-reborn', 'Road to Heroes Reborn'],
    ['doctor-strange-before-the-death-of-doctor-strange', 'Prelude to The Death of Doctor Strange'],
    ['krakoa-before-inferno', 'The Road to X-Men Inferno'],
    ['daredevil-before-devils-reign', "The Road to Devil's Reign"],
    ['spider-man-and-madelyne-pryor-before-dark-web', 'The Road to Dark Web'],
    ['spider-man-before-gang-war', 'The Road to Gang War'],
    ['krakoa-before-fall-of-the-house-of-x', 'Before the Fall'],
    ['blade-and-moon-knight-before-blood-hunt', 'The Road to Blood Hunt'],
    ['doctor-doom-before-one-world-under-doom', 'The Road to One World Under Doom'],
    ['venom-before-absolute-carnage', 'Road To Absolute Carnage'],
  ]) {
    const entry = catalog.lists.find((row) => row.id === id);
    const source = manifest.lists.find((row) => row.id === id);
    assert.equal(entry.name, name, `${id} discovery name`);
    assert.equal(source.name, name, `${id} source name`);
    assert.equal(JSON.parse(readFileSync(join(ROOT, 'src', 'data', entry.file), 'utf8')).name, name, `${id} saved-list name`);
    assert.equal(readFileSync(join(ROOT, 'src', 'data', 'orders', source.sourceFile), 'utf8').split(/\r?\n/)[0],
      `# ${name}: Issue-by-Issue Reading Checklist`, `${id} checklist heading`);
    assert.equal(index.guides.find((row) => row[0] === id)[1], name, `${id} generated guide name`);
  }
  const darkWeb = readFileSync(join(ROOT, 'src', 'data', 'orders', 'spider-man-and-madelyne-pryor-before-dark-web.md'), 'utf8');
  assert.ok(darkWeb.includes('The Road to X-Men Inferno'));
  assert.ok(!darkWeb.includes('Krakoa before Inferno'));
});

// A ledger is the record its relationship review approves, so a payload that drifts from it, as the
// Road ledger once did by holding 15 comics while the list published 16, would carry an approval for
// a list nobody reads.
test('each event lead-up publishes exactly its ledger vector and keeps every shared list approved', () => {
  for (const id of ['avengers-before-infinity', 'avengers-road-to-time-runs-out', 'avengers-time-runs-out',
    'thor-before-war-of-the-realms', 'venom-before-absolute-carnage', 'eternals-before-judgment-day',
    'venom-before-king-in-black', 'uncanny-avengers-before-axis', 'hercules-before-chaos-war', 'skrulls-before-empyre',
    'krakoa-before-x-of-swords', 'krakoa-before-inferno', 'krakoa-before-fall-of-the-house-of-x',
    'daredevil-before-devils-reign', 'blade-and-moon-knight-before-blood-hunt', 'doctor-doom-before-one-world-under-doom',
    'avengers-before-heroes-reborn', 'doctor-strange-before-the-death-of-doctor-strange',
    'guardians-of-the-galaxy-before-the-last-annihilation', 'spider-man-and-madelyne-pryor-before-dark-web',
    'spider-man-before-gang-war']) {
    const ledger = JSON.parse(readFileSync(join(ROOT, 'scripts', 'data', 'curated-source-ledgers', `${id}.json`), 'utf8'));
    const payloadItems = JSON.parse(readFileSync(join(ROOT, 'src', 'data',
      catalog.lists.find((item) => item.id === id).file), 'utf8')).items;
    const vector = payloadItems.map((item) => item.issueId);
    assert.deepEqual(ledger.resolvedVector, vector, id);
    assert.deepEqual(ledger.sourceRows.map((row) => row.selectedIssueId), vector, id);
    // An owner-confirmed row publishes only what its ledger records, never a provider detail.
    for (const row of ledger.sourceRows) {
      const item = payloadItems.find((candidate) => candidate.issueId === row.selectedIssueId);
      assert.equal(item.identityEvidenceKind, row.identityEvidenceKind === 'owner-confirmed-identity'
        ? 'owner-confirmed-identity' : undefined, `${id} ${row.selectedIssueId}`);
      if (Object.hasOwn(row, 'externalMetadataSupplement')) {
        assert.deepEqual(item, { ...item, ...supplementItemFields(row), mu: null, digitalId: null, url: row.marvelIssueUrl },
          `${id} ${row.selectedIssueId}`);
      }
    }
    assert.equal(ledger.resolvedVectorSha256, createHash('sha256').update(JSON.stringify(vector)).digest('hex'), id);
    assert.equal(ledger.counts.resolved, vector.length, id);
    assert.equal(ledger.counts.intendedPositions, vector.length + ledger.sourceGaps.length, id);
    assert.equal(ledger.ledgerDigest, curatedLedgerDigestFor(ledger), id);
    const { report } = ledger.relationshipReview;
    assert.equal(report.ledgerDigest, ledger.ledgerDigest, id);
    assert.equal(report.candidateCount, vector.length, id);
    assert.equal(report.reportDigest, curatedRelationshipReportDigestFor(report), id);
    // Every list a lead-up shares comics with needs its own approved keep-both record, bound to the
    // ledger and report as they stand now.
    const review = ledger.relationshipReview;
    assert.equal(review.status, 'approved', id);
    validateApprovalDigest(review, ledger.id);
    const shared = report.comparisons.filter((comparison) => comparison.relationship !== 'none');
    assert.deepEqual(review.dispositions.map((entry) => [entry.orderId, entry.relationship, entry.sharedCount,
      entry.sharedIds, entry.decision, entry.disposition, entry.ledgerDigest, entry.reportDigest]),
    shared.map((comparison) => [comparison.orderId, comparison.relationship, comparison.sharedCount,
      comparison.sharedIds, 'approved', 'retain-both', ledger.ledgerDigest, report.reportDigest]), id);
  }
});

test('Dark Reign is the Siege prelude in its order without a comic Siege: Event and tie-ins reads (#1626)', () => {
  const payload = (id) => JSON.parse(readFileSync(join(ROOT, 'src', 'data',
    catalog.lists.find((item) => item.id === id).file), 'utf8')).items.map((item) => item.issueId);
  const siege = new Set(payload('siege-tie-ins'));
  const prelude = payload('siege-dark-reign-prelude');
  const dark = payload('dark-reign-before-siege');
  assert.deepEqual(dark, prelude.filter((issueId) => !siege.has(issueId)));
  assert.equal(dark.length, 78);
  assert.equal(prelude.length - dark.length, 29);
  assert.equal(new Set(dark).size, dark.length);
});

test('Siege retains exact source accounting and human authority for the complete approved library snapshot', () => {
  const ledger = JSON.parse(readFileSync(join(ROOT, 'scripts', 'data', 'curated-source-ledgers',
    'siege-dark-reign-prelude.json'), 'utf8'));
  assert.equal(ledger.ledgerDigest, curatedLedgerDigestFor(ledger));
  assert.equal(ledger.ledgerDigest, '2eedf17039c6e7092568c8ec01977d15ec2b62a7ab73aaa70594d02fb80775d9');
  assert.deepEqual(ledger.sourceRows.map((row) => row.sourcePosition),
    Array.from({ length: 107 }, (_, index) => index + 1));
  assert.deepEqual(ledger.sourceRows.map((row) => row.selectedIssueId), ledger.resolvedVector);
  assert.deepEqual(ledger.counts, { intendedPositions: 107, resolved: 107, gaps: 0, repeats: 1 });
  assert.equal(ledger.repeats[0].sourceReference, 'Avengers: The Initiative #31');
  assert.deepEqual(ledger.sourceGaps, []);
  const review = ledger.relationshipReview;
  const report = review.report;
  assert.equal(report.reportDigest, '840cdb966b2724af5b3b29afa3784c77d677b5151ede829dad23fb9741cbaa48');
  assert.equal(report.reportDigest, curatedRelationshipReportDigestFor(report));
  assert.equal(report.ledgerDigest, ledger.ledgerDigest);
  validateApprovalDigest(review, ledger.id);
  assert.equal(review.sourceReview.authorityType, 'human');
  assert.equal(review.sourceReview.authorityIdentity, 'raymond-nassar');
  assert.equal(review.sourceReview.ledgerDigest, ledger.ledgerDigest);
  assert.equal(review.sourceReview.reportDigest, report.reportDigest);
  const peers = new Map();
  const manifest = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'curated-lists.json'), 'utf8'));
  for (const entry of manifest.lists) if (entry.id !== ledger.id) {
    peers.set(entry.id, JSON.parse(readFileSync(join(ROOT, 'src', 'data', entry.out), 'utf8')));
  }
  for (const entry of catalog.lists) if (entry.id !== ledger.id) {
    peers.set(entry.id, JSON.parse(readFileSync(join(ROOT, 'src', 'data', entry.file), 'utf8')));
  }
  // The sealed report predates the X-Men era replacement; its retired peers keep their payloads.
  for (const id of retiredXmenIds) if (!peers.has(id)) {
    peers.set(id, JSON.parse(readFileSync(join(ROOT, 'src', 'data', retiredXmenEntry(id).out), 'utf8')));
  }
  assert.equal(report.comparisonCount, 340);
  assert.equal(report.comparisons.length, report.comparisonCount);
  assert.equal(new Set(report.comparisons.map((item) => item.orderId)).size, report.comparisonCount);
  assert.equal(report.comparisons.filter((item) => item.relationship === 'partial').length, 21);
  assert.equal(review.dispositions.length, report.comparisonCount);
  for (const comparison of report.comparisons) {
    const payload = peers.get(comparison.orderId);
    assert.ok(payload);
    assert.deepEqual(comparison, {
      orderId: comparison.orderId,
      ...compareIssueSets(ledger.resolvedVector.map(String), issueIdsFromValue(payload)),
    });
    const authority = review.dispositions.find((item) => item.orderId === comparison.orderId);
    assert.equal(authority.decision, 'approved');
    assert.equal(authority.ledgerDigest, ledger.ledgerDigest);
    assert.equal(authority.reportDigest, report.reportDigest);
    assert.equal(authority.authorityType, comparison.relationship === 'none' ? 'policy' : 'human');
    if (comparison.relationship === 'partial') assert.equal(authority.authority, 'raymond-nassar');
    assert.deepEqual(authority.sharedIds, comparison.sharedIds);
  }
});

test('intentional completion advances timeline positioning without changing actual partial comic progress', () => {
  const sequence = [story('first', list('one', 2004)), story('second', list('two', 2005))];
  const state = {
    lists: { saved: { id: 'saved', catalogId: 'one', itemIds: [1, 2] } },
    listOrder: ['saved'], read: { 1: 12345 },
  };
  const before = JSON.stringify(state);
  assert.equal(modernTimelinePosition(state, sequence).storyKey, 'list:one');
  const position = modernTimelinePosition(state, sequence, { isCompleted: (_state, id) => id === 'saved' });
  assert.equal(position.storyKey, 'list:two');
  assert.equal(position.completed, 1);
  assert.equal(position.total, 2);
  assert.equal(JSON.stringify(state), before);
});

test('explicit completion can finish saved empty stops while reopening restores default timeline positioning', () => {
  const sequence = [story('first', list('one', 2004))];
  const state = {
    lists: { saved: { id: 'saved', catalogId: 'one', itemIds: [] } },
    listOrder: ['saved'], read: {},
  };
  assert.equal(modernTimelinePosition(state, sequence).kind, 'current');
  assert.deepEqual(modernTimelinePosition(state, sequence, { isCompleted: () => true }), {
    kind: 'complete', completed: 1, total: 1,
  });
  assert.equal(modernTimelinePosition(state, sequence, { isCompleted: () => false }).kind, 'current');
  assert.deepEqual(state.read, {});
});

test('the app-selected Modern Timeline opens in 1998 and resumes in 2004', () => {
  const selected = modernTimelineStories([
    story('older', list('older', 1997)),
    story('opening', list('marvel-knights-to-planet-x-01', 1998)),
    story('other-1998', list('other-1998', 1998)),
    story('before-continuation', list('before-continuation', 2003)),
    story('continuation', list('continuation', 2004)),
    story('later', list('later', 2024)),
    story('undated', list('undated', null)),
    story('wrong-kind', list('wrong-kind', 2004, { type: 'creator-run' })),
    story('split', list('split-old', 1997), list('split-new', 1998)),
  ]);

  assert.equal(MODERN_TIMELINE_START_YEAR, 1998);
  assert.equal(MODERN_TIMELINE_CONTINUATION_YEAR, 2004);
  assert.deepEqual(selected.map(({ key }) => key), ['opening', 'continuation', 'later']);
});

test('list selection preserves order and never splits a grouped story', () => {
  const lists = [
    list('older', 1997),
    list('marvel-knights-to-planet-x-01', 1998),
    list('other-1998', 1998),
    list('split-old', 1997, { group: 'split' }),
    list('split-new', 1998, { group: 'split' }),
    list('continuation', 2004),
  ];

  assert.deepEqual(
    modernTimelineLists(lists).map(({ id }) => id),
    ['marvel-knights-to-planet-x-01', 'continuation'],
  );
});

test('a comic opened from the featured Setup preview names Modern Timeline as where it came from', async () => {
  const { breadcrumbHierarchy } = await import('../src/js/lib/route.js');
  assert.equal(catalogListBrowseRoute(catalog.lists, MODERN_TIMELINE_FEATURED_ID), 'catalog');
  const trail = breadcrumbHierarchy({
    view: 'issue',
    issueTitle: 'Marvels Annotated (2019) #1',
    context: { kind: 'order', id: MODERN_TIMELINE_FEATURED_ID, shelf: 'catalog' },
  });
  assert.deepEqual(trail.map(({ label }) => label), ['Home', 'Modern Timeline', 'Marvels Annotated (2019) #1']);
  assert.equal(catalogListBrowseRoute(catalog.lists.filter((entry) => entry.id !== MODERN_TIMELINE_FEATURED_ID),
    MODERN_TIMELINE_FEATURED_ID), null, 'a catalog without the featured list has no route for it');
});

test('the four shorter readings leave the timeline but keep their stories and catalog homes (#1627)', () => {
  const ids = modernTimelineLists(catalog.lists).map(({ id }) => id);
  const keys = modernTimelineStories(stories).map(({ key }) => key);
  for (const id of MODERN_TIMELINE_EXCLUDED_IDS) {
    assert.ok(catalog.lists.some((entry) => entry.id === id), `${id} stays in the catalog`);
    assert.equal(ids.includes(id), false, `${id} is off the timeline`);
    assert.equal(catalogListBrowseRoute(catalog.lists, id), 'genres', `${id} browses to Genres`);
  }
  for (const [group, kept] of [['house-of-m', 'house-of-m'], ['civil-war', 'civil-war'],
    ['secret-invasion', 'secret-invasion']]) {
    assert.ok(keys.includes(group), `the ${group} story stays on the timeline`);
    assert.ok(ids.includes(kept), `${kept} stays on the timeline`);
  }
  assert.ok(ids.includes('avengers-armageddon'));
  const synthetic = modernTimelineStories([
    story('pair', list('civil-war-essential', 2006), list('whole', 2006)),
    story('alone', list('captain-america-2025-dooms-shadow', 2025)),
  ]);
  assert.deepEqual(synthetic.map((entry) => [entry.key, entry.name, entry.lists.map(({ id }) => id)]),
    [['pair', null, ['whole']]], 'a story keeps its other readings and a story with none left is gone');
});

test('the chapter family predicate is bounded to the 78 generated ids', () => {
  assert.equal(MODERN_TIMELINE_CHAPTER_COUNT, 78);
  assert.equal(isModernTimelineChapterId('marvel-knights-to-planet-x-01'), true);
  assert.equal(isModernTimelineChapterId('marvel-knights-to-planet-x-78'), true);
  for (const id of [
    'marvel-knights-to-planet-x',
    'marvel-knights-to-planet-x-00',
    'marvel-knights-to-planet-x-79',
    'marvel-knights-to-planet-x-1',
    'other-01',
  ]) {
    assert.equal(isModernTimelineChapterId(id), false, id);
  }
});

test('the featured guide resolves the existing catalog entry and no substitute', () => {
  const featured = modernTimelineFeaturedList(catalog.lists);
  assert.equal(MODERN_TIMELINE_FEATURED_ID, 'setup-to-modern-timeline');
  assert.equal(featured?.id, MODERN_TIMELINE_FEATURED_ID);
  assert.equal(featured?.type, 'era');
  assert.equal(featured?.timeline, null);
  assert.equal(catalog.lists.filter(({ id }) => id === MODERN_TIMELINE_FEATURED_ID).length, 1);
  assert.equal(modernTimelineFeaturedList([]), null);
});

test('both setup card placements resolve the same existing catalog identity', () => {
  const featured = modernTimelineFeaturedList(catalog.lists);
  assert.deepEqual(
    MODERN_TIMELINE_FEATURED_ROUTES,
    ['catalog', 'age-marvel-knights-heroes-return'],
  );
  for (const route of MODERN_TIMELINE_FEATURED_ROUTES) {
    assert.equal(modernTimelineFeaturedCard(catalog.lists, route), featured);
  }
  assert.equal(modernTimelineFeaturedCard(catalog.lists, 'age-event-era'), null);
  assert.equal(modernTimelineFeaturedCard([], 'catalog'), null);
});

test('the setup feature uses the shared card renderer instead of the old plain action', () => {
  assert.match(
    catalogPresentationSource,
    /catalogCard\(story, \{\s*surface,\s*report: `#\$\{surface\}-report`,/,
  );
  assert.doesNotMatch(catalogPresentationSource, /btn-modern-timeline-feature/);
  assert.doesNotMatch(catalogPresentationSource, /class: 'notice notice-act modern-timeline-feature'/);
});

test('the shipped Modern Timeline carries all chapters into the Avengers era', () => {
  const selectedLists = modernTimelineLists(catalog.lists);
  const selectedStories = modernTimelineStories(stories);
  const sections = eraSections(selectedStories);
  const datedSections = sections.filter(({ span, fallback }) => span && !fallback);
  const latestSection = sections.find(({ key }) => key === 'doom-armageddon');
  const excluded = shelfLists(catalog.lists, 'catalog')
    .filter(({ id, timeline }) => (
      timeline >= MODERN_TIMELINE_START_YEAR
      && timeline < MODERN_TIMELINE_CONTINUATION_YEAR
      && !isModernTimelineChapterId(id)
    ));
  const periodIds = new Set(
    publishingCategoryStories(stories, 'marvel-knights-heroes-return')
      .flatMap(({ lists }) => lists.map(({ id }) => id)),
  );
  const olderEvents = shelfLists(catalog.lists, 'catalog')
    .filter(({ timeline }) => timeline < MODERN_TIMELINE_START_YEAR);

  const chapters = selectedLists.filter(({ id }) => isModernTimelineChapterId(id));
  assert.equal(selectedLists.length, currentReadingCensus.modernTimeline);
  assert.equal(selectedStories.length, currentReadingCensus.modernTimelineStories);
  assert.deepEqual(
    selectedLists.filter(({ id }) =>
      ['world-war-hulk', 'secret-wars-2015-event-tie-ins'].includes(id)).map(({ id, timeline }) => [id, timeline]),
    [['world-war-hulk', 2007], ['secret-wars-2015-event-tie-ins', 2015]],
  );
  assert.equal(selectedLists.some(({ sectionalPart }) => sectionalPart), false);
  assert.equal(catalog.sectionalGroups.length, 1);
  assert.equal(catalog.sectionalGroups[0].options.length, 14);
  const timelineIds = selectedLists.map(({ id }) => id);
  assert.deepEqual(timelineIds.slice(timelineIds.indexOf('empyre') + 1, timelineIds.indexOf('empyre') + 3),
    ['krakoa-before-x-of-swords', 'x-of-swords'], 'Empyre keeps its source place before X of Swords and its lead-up');
  assert.deepEqual(selectedLists.slice(-6).map(({ id, timeline }) => [id, timeline]), [
    ['one-world-under-doom', 2025],
    ['x-manhunt', 2025],
    ['imperial', 2025],
    ['x-men-age-of-revelation', 2025],
    ['avengers-armageddon', 2026],
    ['queen-in-black', 2026],
  ]);
  const doomStory = selectedStories.find(({ key }) => key === 'list:one-world-under-doom');
  assert.equal(selectedStories.at(-1).key, 'list:queen-in-black');
  assert.equal(doomStory.lists.length, 1);
  assert.equal(doomStory.lists[0].description.includes(
    'Doctor Strange of Asgard (2025) #1-5 is an optional tie-in.',
  ), true);
  assert.equal(doomStory.lists[0].description.includes(
    'Read Fantastic Four (2025) #1-3 together.',
  ), true);
  assert.equal(latestSection?.heading, 'From Doom to Armageddon');
  assert.ok(['list:one-world-under-doom', 'list:captain-america-2025-our-secret-wars',
    'list:avengers-armageddon']
    .every((key) => latestSection.stories.some((story) => story.key === key)));
  // Weapon X (1991), authored from round R, was the fortieth event dated before the timeline starts;
  // the eight Comic Book Reading Orders events of 5.4.0, dated 1991 to 1996, make 48.
  assert.equal(olderEvents.length, 48);
  assert.deepEqual(
    selectedStories.slice(0, 2).map(({ lists: [first] }) => [first.name, first.timeline]),
    [
      ['Daredevil & Black Widow Opening Sequence', 1998],
      ['Punisher: Welcome Back Frank', 2000],
    ],
  );
  assert.ok(selectedLists.every(({ id, type, timeline }) => (
    (type === 'event' || (id === 'road-to-secret-empire' && type === 'era')
      || (installmentStorylineIds.includes(id) && type === 'era'))
    && (
      timeline >= MODERN_TIMELINE_CONTINUATION_YEAR
      || (isModernTimelineChapterId(id) && timeline >= MODERN_TIMELINE_START_YEAR)
    )
  )));
  assert.equal(chapters.length, 78);
  assert.deepEqual(
    Object.fromEntries([1998, 1999, 2000, 2001, 2002, 2003, 2004].map((year) => [
      year,
      chapters.filter((list) => list.timeline === year).length,
    ])),
    {
      1998: 1, 1999: 0, 2000: 2, 2001: 16, 2002: 24, 2003: 32, 2004: 3,
    },
  );
  for (const year of [1998, 2000, 2001, 2002, 2003, 2004]) {
    const ordinals = chapters
      .filter((list) => list.timeline === year)
      .map((list) => Number(list.id.slice(-2)));
    assert.ok(ordinals.every((ordinal, index) => index === 0 || ordinal > ordinals[index - 1]));
  }
  assert.ok(selectedLists.some(({ id }) => id === 'avengers-disassembled-tie-ins'));
  assert.equal(selectedLists.some(({ id }) => id === 'avengers-disassembled'), false,
    'the five-comic Avengers Disassembled leaves the timeline for its full version (#1626)');
  assert.equal(selectedLists.some(({ id }) => id === 'operation-zero-tolerance'), false);
  assert.equal(selectedLists.some(({ id }) => id === MODERN_TIMELINE_FEATURED_ID), false);
  assert.deepEqual(
    excluded.map(({ id }) => id),
    ['spider-man-identity-crisis', 'hunt-for-xavier', 'eighth-day', 'magneto-war', 'avengers-ultron-unlimited',
      'maximum-security', 'marvel-1602'],
  );
  assert.ok(excluded.every(({ id }) => periodIds.has(id)));
  assert.equal(datedSections[0].from, MODERN_TIMELINE_START_YEAR);
  assert.equal(datedSections[0].to, 2003);
  assert.equal(datedSections[1].from, MODERN_TIMELINE_CONTINUATION_YEAR);
  assert.equal(datedSections[0].from, datedSections[0].span.from);
  assert.ok(datedSections.every(({ from, to, span }) => (
    from === span.from && to === span.to
  )), 'a rendered era includes empty years before its first or after its last selected story');
});

test("Hell's Angel stays in Marvel Ages and Genres without becoming a timeline stop", () => {
  const id = 'captain-america-2025-hells-angel';
  assert.ok(catalog.lists.some((entry) => entry.id === id));
  assert.ok(!modernTimelineLists(catalog.lists).some((entry) => entry.id === id));
  for (const age of ['modern', 'current']) {
    assert.ok(publishingCategoryStories(stories, age)
      .some(({ lists }) => lists.some((entry) => entry.id === id)), age);
  }
  assert.ok(shelfLists(catalog.lists, 'catalog').some((entry) => entry.id === id));
});

test('only Modern Timeline era descriptions opt out of the shared prose measure', () => {
  assert.match(
    styles,
    /\.shelf-section-blurb \{[^}]*max-width: 64ch;[^}]*\}/,
  );
  assert.match(
    styles,
    /#catalog-results \.timeline-era-head \.shelf-section-blurb \{ max-width: none; \}/,
  );
  assert.match(
    styles,
    /\.timeline-era-head \{ border-color: CanvasText; border-left-color: Highlight; \}/,
  );
  assert.match(
    styles,
    /\.timeline-era-head \.shelf-section-blurb \{ color: CanvasText; \}/,
  );
});

test('Modern Timeline position keeps visible semantics and joins the Store render path', () => {
  assert.match(catalogPresentationSource, /function paintTimelinePosition\(/);
  assert.match(catalogPresentationSource, /setAttribute\('aria-current', 'step'\)/);
  assert.match(catalogPresentationSource, /text: 'You are here'/);
  assert.match(styles, /\.timeline-position-current \{/);
  assert.match(styles, /\.timeline-position-status \{/);
  assert.match(styles, /\.timeline-position-label \{ border-color: Highlight; color: CanvasText; \}/);
  assert.match(styles, /\.timeline-position-status \{ border-color: Highlight; background: Canvas; color: CanvasText; \}/);

  const renderAll = mainSource.slice(
    mainSource.indexOf('function renderAll()'),
    mainSource.indexOf('// ------------------------------------------------------------------ boot'),
  );
  assert.match(renderAll, /catalogView\.refreshProgress\(\)/);
  assert.match(mainSource, /getState: \(\) => store\.state/);
  assert.match(mainSource, /isCurrent: \(key\) => view === key/);
});

// #1603. The whole timeline as the view draws it: every stop, any bridge still offered as a chooser
// drawn as one stop, and a retired guide's storylines as cards in its section's year (#1594).
function wholeTimeline() {
  const mine = modernTimelineLists(catalog.lists);
  const stopIds = new Set(mine.map((entry) => entry.id));
  const placements = (catalog.sectionalGroups ?? []).filter((group) => !group.retired);
  const placed = new Set(placements.flatMap((placement) => placement.options
    .filter((option) => stopIds.has(option.list.id)).map((option) => option.list.id)));
  return timelineDrawOrder(eraSections([
    ...modernTimelineEntries(mine).filter((entry) => !entry.lists.some((item) => placed.has(item.id))),
    ...placements.map((placement) => ({ ...placement, lists: placement.options.map((option) => option.list) })),
  ]));
}
const timelineSections = () => (catalog.sectionalGroups ?? [])
  .flatMap((group) => (group.retired && group.section ? [group.section] : []));
const readingIds = (entry) => [entry.key, ...entry.lists.map((item) => item.id)];

test('every Timeline stop number lands on exactly one drawn card, and the numbers rise down the page', () => {
  const canonical = groupCatalog(modernTimelineLists(catalog.lists));
  const stops = timelineStops({ listOrder: [], lists: {}, read: {} }, canonical);
  const byKey = new Map(stops.map((stop) => [stop.numberKey, stop.number]));
  // A card stands for a stop by its own key, or by the stop it carries when it is a chooser.
  const drawn = wholeTimeline().map((entry) => byKey.get(entry.stopKey ?? entry.key)
    ?? byKey.get(entry.lists.map((list) => `list:${list.id}`).find((key) => byKey.has(key))));
  const numbered = drawn.filter((number) => number !== undefined);
  assert.equal(numbered.length, canonical.length, 'every stop is numbered once');
  assert.equal(new Set(numbered).size, canonical.length, 'no number appears twice');
  assert.ok(numbered.every((number, index) => index === 0 || number > numbered[index - 1]),
    'numbers rise in the order the cards are drawn');
});

test('Jump to a section offers every CBH period in source order, each at its own stop on the timeline', () => {
  const whole = wholeTimeline();
  const targets = timelineCheckpointTargets(whole, whole);
  assert.deepEqual(targets.map((target) => [target.name, target.year]), [
    ['Marvel Knights to Planet X', 1998], ['Avengers Disassembled', 2004], ['Civil War', 2006],
    ['The Initiative', 2007], ['Secret Invasion', 2008], ['Dark Reign', 2008], ['The Heroic Age', 2010],
    ['Marvel NOW!', 2012], ['All-New, All-Different Marvel', 2016], ['Marvel NOW! 2.0', 2016],
    ['Marvel Legacy', 2018], ['Fresh Start Part 1', 2018], ['Fresh Start Part 2', 2021],
  ]);
  assert.equal(targets.length, MODERN_TIMELINE_CHECKPOINTS.length, 'every period start is on the timeline');
  const rank = (key) => whole.findIndex((entry) => entry.key === key);
  const ranks = targets.map((target) => rank(target.before));
  assert.ok(ranks.every((value, index) => value >= 0 && (index === 0 || value > ranks[index - 1])),
    'each marker is a distinct real stop, later than the one before it');
  for (const target of targets) {
    const entry = whole[rank(target.before)];
    assert.ok(readingIds(entry).includes(target.start), `${target.name} starts at ${target.start}`);
    assert.equal(storyYear(entry), target.year, `${target.name} is drawn in its year`);
  }
  const dark = targets.find((target) => target.key === 'dark-reign');
  assert.ok(!readingIds(whole[rank(dark.before)]).includes('siege-tie-ins'), 'Siege is never called Dark Reign');
  const disassembled = targets.find((target) => target.key === 'avengers-disassembled');
  assert.deepEqual(readingIds(whole[rank(disassembled.before)]).filter((id) => id.startsWith('avengers-disassembled')),
    ['avengers-disassembled-tie-ins'], 'the 2004 jump opens the full reading (#1626)');
  const initiative = targets.find((target) => target.key === 'the-initiative');
  const invasion = rank(targets.find((t) => t.key === 'secret-invasion').before);
  const [section] = timelineSections();
  const members = section.lists.map(({ id }) => whole.findIndex((entry) => readingIds(entry).includes(id)));
  assert.equal(members[0], rank(initiative.before), 'The Initiative opens on the bridge\'s first storyline');
  assert.ok(members.every((at, index) => at > (members[index - 1] ?? -1) && at < invasion),
    'every bridge storyline reads inside The Initiative, in the guide\'s order');
  assert.equal(rank('placement:civil-war-to-secret-invasion'), -1, 'the retired chooser is not drawn');
  const fresh = rank(targets.find((target) => target.key === 'fresh-start').before);
  const later = rank(targets.at(-1).before);
  assert.ok(whole.slice(fresh, later).every((entry) => storyYear(entry) < 2022),
    'Fresh Start closes before the 2022 stops, as the source\'s first part does');
  assert.ok(whole.slice(later).some((entry) => Number(entry.lists[0].timeline) >= 2025),
    'the timeline carries on past Fresh Start');
  const last = whole.at(-1);
  assert.deepEqual(timelineCheckpointTargets(whole, [last]).map((target) => target.key), ['fresh-start-2'],
    'the latest stop on the timeline sits in a section, so no stop is past the last jump');
});

test('the Civil War to Secret Invasion heading leads its storylines on the whole timeline only (#1594)', () => {
  const whole = wholeTimeline();
  const sections = timelineSections();
  assert.equal(sections.length, 1, 'one retired guide draws a heading');
  const stops = timelineSectionStops(whole, sections);
  assert.deepEqual(stops.map(({ name, year }) => [name, year]), [['Civil War to Secret Invasion', 2007]]);
  const first = whole.findIndex((entry) => readingIds(entry).includes(sections[0].lists[0].id));
  const ahead = whole[first - 1];
  assert.equal(stops[0].after, storyYear(ahead) === 2007 ? ahead.key : null,
    'the heading sits straight before the first storyline');
  assert.equal(sections[0].lists.length, 26, 'all 26 approved storylines sit under it');
  assert.deepEqual(timelineSectionStops(whole, sections, { narrowed: true }), [], 'a search draws no heading');
});

test('a search or filter moves a period\'s marker within it, or drops only that period', () => {
  const at = (key, year) => ({ key, year, lists: [{ id: key, timeline: year }] });
  const order = [at('a', 2007), at('b', 2007), at('c', 2008), at('d', 2008), at('e', 2008), at('f', 2025)];
  const checkpoints = [
    { key: 'one', name: 'One', year: 2007, start: 'a' },
    { key: 'two', name: 'Two', year: 2008, start: 'c' },
    { key: 'three', name: 'Three', year: 2008, start: 'e' },
  ];
  const keys = (drawn) => timelineCheckpointTargets(order, drawn, checkpoints, { year: 2025, start: null })
    .map((t) => [t.key, t.before]);
  assert.deepEqual(keys(order), [['one', 'a'], ['two', 'c'], ['three', 'e']]);
  assert.deepEqual(keys([order[1], order[3], order[5]]), [['one', 'b'], ['two', 'd']],
    'a marker moves to the next stop in its period, and an emptied period is left out');
  assert.deepEqual(keys([order[5]]), [], 'a stop past a closed last period never takes its marker');
  assert.deepEqual(timelineCheckpointTargets(order, [order[5]], checkpoints).map((t) => t.key), ['three'],
    'an open last period runs to the end of the timeline');
  assert.deepEqual(timelineCheckpointTargets(order, order, [
    checkpoints[0], { ...checkpoints[1], start: 'missing' }, checkpoints[2],
  ]).map((t) => [t.key, t.before]), [['one', 'a'], ['three', 'e']], 'a period missing its start is no dead jump');
});

test('the two family eras are stops in the whole timeline, never jumps, and claim no event around them', () => {
  const whole = wholeTimeline();
  const eras = timelineFamilyEraStops(whole);
  assert.deepEqual(eras.map((era) => [era.name, era.year, era.after]), [
    ['Reign of X', 2020, 'list:king-in-black'],
    ['X-Men: Fall of X', 2023, null],
  ], 'Reign of X follows King in Black as the source lists it, and Fall of X leads 2023 after Sins of Sinister');
  const menu = new Set(MODERN_TIMELINE_CHECKPOINTS.flatMap((checkpoint) => [checkpoint.key, checkpoint.name]));
  assert.ok(MODERN_TIMELINE_FAMILY_ERAS.every((era) => !menu.has(era.key) && !menu.has(era.name)),
    'neither era is a jump destination');
  const ids = new Set(catalog.lists.map((entry) => entry.id));
  assert.ok(MODERN_TIMELINE_FAMILY_ERAS.every((era) => !ids.has(era.key)), 'neither era is a catalog id');
  assert.equal(whole.find((entry) => readingIds(entry).includes('fall-house-x-rise-powers-x'))?.lists[0].name,
    'Fall of the House of X & Rise of the Powers of X', 'the 2024 finale keeps its own name');
  assert.deepEqual(timelineFamilyEraStops(whole, { narrowed: true }), [], 'a search or filter draws no era');
  assert.deepEqual(timelineFamilyEraStops(whole.filter((entry) => !readingIds(entry).includes('king-in-black')))
    .map((era) => era.key), ['fall-of-x'], 'an era whose source neighbour is gone is dropped, not guessed at');
});

test('a family era draws as a named stop with no control, and the readings beside it stay cards', () => {
  const eraBlock = catalogPresentationSource.slice(
    catalogPresentationSource.indexOf('const eraStop = (era) =>'),
    catalogPresentationSource.indexOf('for (const section of sections)'),
  );
  assert.match(eraBlock, /class: 'timeline-family-era'/);
  assert.doesNotMatch(eraBlock, /era\.period|timeline-family-era-period/, 'periods stay in provenance, not visible copy');
  assert.doesNotMatch(eraBlock, /button|tabindex|catalog-card|href/, 'nothing in an era can be added, opened or focused');
  assert.match(styles, /\.timeline-family-era \{[^}]*dashed/);
});

test('an event carries its scale once, on its own card, and ordinary stops carry nothing', () => {
  const whole = wholeTimeline();
  const badgeOf = (id) => modernTimelineEventBadge(whole.find((entry) => readingIds(entry).includes(id)));
  assert.deepEqual(badgeOf('civil-war'), { kind: 'major', label: 'Major event' });
  assert.deepEqual(badgeOf('secret-wars-2015-event-tie-ins'), { kind: 'major', label: 'Major event' });
  assert.deepEqual(badgeOf('siege-tie-ins'), { kind: 'major', label: 'Major event' });
  assert.deepEqual(badgeOf('avengers-disassembled-tie-ins'), { kind: 'major', label: 'Major event' });
  assert.equal(badgeOf('dark-reign-before-siege'), null, 'Dark Reign is a period, not an event');
  assert.deepEqual(badgeOf('x-of-swords'), { kind: 'family', label: 'X-Men event' });
  assert.deepEqual(badgeOf('spider-verse'), { kind: 'family', label: 'Spider-Man event' });
  assert.deepEqual(badgeOf('chaos-war'), { kind: 'major', label: 'Major event' });
  assert.deepEqual(badgeOf('monsters-unleashed'), { kind: 'major', label: 'Major event' });
  assert.deepEqual(badgeOf('empyre'), { kind: 'major', label: 'Major event' });
  assert.deepEqual(badgeOf('blood-hunt'), { kind: 'major', label: 'Major event' });
  for (const id of ['war-of-kings', 'realm-of-kings']) {
    assert.equal(badgeOf(id), null, `${id} crosses several families, so a setting is not its family`);
  }
  assert.equal(badgeOf('civil-war-to-secret-invasion-street-level-heroes'), null, 'a bridge storyline is not an event');
  assert.equal(badgeOf('marvel-knights-to-planet-x-01'), null, 'an ordinary run is not an event');
  // The owner's Fantastic Four by Jonathan Hickman is a timeline reading of its own (#1685); the
  // creator-run readings #1627 took off the timeline stay off it.
  const creatorRunReadings = ['hickman-full', 'hickman-minimal', 'hickman-x-men', 'avengers-doomsday-secret-wars'];
  assert.ok(!whole.some((entry) => readingIds(entry).some((id) => creatorRunReadings.includes(id))),
    'the Hickman creator-run readings are not on the timeline');
  const labels = new Set(whole.map(modernTimelineEventBadge).filter(Boolean).map((badge) => badge.label));
  assert.ok(!labels.has('Family event'));
  assert.ok([...labels].every((label) => label === 'Major event' || / event$/.test(label)));
});

test('re-authoring Absolute Carnage keeps its published tags and its place before Captain Marvel: Re-Entry', () => {
  // The generic packet author route rebuilds an entry without storyTypes or tones and inserts it
  // at the packet's anchor, which put this guide after Captain Marvel: Re-Entry and out of Genres.
  const manifest = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'curated-lists.json'), 'utf8')).lists;
  const at = manifest.findIndex((entry) => entry.id === 'absolute-carnage');
  const entry = manifest[at];
  assert.equal(manifest[at + 1].id, 'captain-marvel-re-entry');
  assert.deepEqual(entry.storyTypes, ['horror', 'science-fiction']);
  assert.deepEqual(entry.tones, ['dark']);
  const keys = Object.keys(entry);
  assert.deepEqual(keys.slice(keys.indexOf('depth'), keys.indexOf('depth') + 3), ['depth', 'storyTypes', 'tones']);
  const published = catalog.lists.find((list) => list.id === 'absolute-carnage');
  assert.deepEqual(published.storyTypes, ['horror', 'science-fiction']);
  assert.deepEqual(published.tones, ['dark']);
});
