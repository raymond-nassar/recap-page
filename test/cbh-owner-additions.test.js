import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { authorPacket, buildMarkdown, manifestEntryForMapping } from '../scripts/author-cbh-packet.mjs';
import { approvalDigestFor, digestCanonicalJson } from '../scripts/lib/cbh-inventory.mjs';
import { composeOwnerAdditions, ownerAdditionsDigestFor } from '../scripts/lib/cbh-owner-additions.mjs';
import { buildReportForMapping } from '../scripts/report-order-overlap.mjs';
import { parseChecklist } from '../src/js/lib/markdown.js';
import { validateVendoredCatalog } from '../scripts/vendor-orders.mjs';
import { cbroSpotlightBatchComparison, cbroSpotlightBatchIds } from './helpers/current-reading-library.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const mapping = JSON.parse(readFileSync(new URL('../scripts/data/cbh-mappings/deadpool-best-of.json', import.meta.url), 'utf8'));
const NOTE = "We added seven comics to Comic Book Herald's picks to finish three stories.";
const DECISION = 'Owner decision fixture';

// Fixture identities only: the reviewed Marvel ids arrive with the real additions file.
function row(id, series, year, number) {
  return {
    sourceIssueReference: `${series} (${year}) #${number}`,
    normalizedSeriesTitle: series,
    seriesYear: year,
    issueNumber: String(number),
    resolutionStatus: 'exact',
    selectedIssueId: id,
    marvelIssueUrl: `https://www.marvel.com/comics/issue/${id}/fixture`,
    resolvedIssueTitle: `${series} (${year}) #${number}`,
  };
}

function groups() {
  return [
    { afterSourcePosition: 9, story: 'The Circle Chase', rows: [row(900001, 'Deadpool: The Circle Chase', 1993, 4)] },
    { afterSourcePosition: 20, story: 'Uncanny X-Force', rows: [3, 4].map((n) => row(900001 + n, 'Uncanny X-Force', 2010, n)) },
    { afterSourcePosition: 24, story: 'Deadpool (2012)', rows: [3, 4, 5, 6].map((n) => row(900010 + n, 'Deadpool', 2012, n)) },
  ];
}

function vectorFor(additionGroups) {
  const after = new Map(additionGroups.map((group) => [group.afterSourcePosition, group.rows]));
  return mapping.rows.flatMap((base) => [base, ...(after.get(base.sourcePosition) ?? [])])
    .map((item) => String(item.selectedIssueId));
}

// Builds a self-consistent file, then a registry that approves exactly it, so each test can break
// one side and see which binding holds.
function fixture(edit = () => {}) {
  const additions = {
    schemaVersion: 1,
    id: mapping.id,
    packetDigest: mapping.packetDigest,
    mappingDigest: mapping.mappingDigest,
    ownerDecision: {
      authorityType: 'human', authorityIdentity: 'repository owner', reference: DECISION, decidedAt: '2026-12-07',
    },
    readingNote: NOTE,
    groups: groups(),
    sharedWith: {},
  };
  edit(additions);
  additions.composedVectorDigest = digestCanonicalJson(vectorFor(additions.groups));
  additions.additionsDigest = ownerAdditionsDigestFor(additions);
  const approvals = {
    [mapping.id]: {
      decisionReference: DECISION,
      readingNote: NOTE,
      additionsDigest: additions.additionsDigest,
      composedVectorDigest: additions.composedVectorDigest,
    },
  };
  return { additions, approvals };
}

test('owner additions follow the stories they finish and strip back to the sealed rows', () => {
  const { additions, approvals } = fixture();
  const composed = composeOwnerAdditions(mapping, additions, { approvals, otherOrders: [] });
  assert.equal(composed.addedCount, 7);
  assert.equal(composed.vector.length, 45);
  const at = (id) => composed.vector.indexOf(String(id));
  assert.equal(at(900001), at(8455) + 1);
  assert.equal(at(900004), at(32581) + 1);
  assert.equal(at(900005), at(32581) + 2);
  assert.equal(at(900013), at(43801) + 1);
  assert.equal(at(900016), at(43801) + 4);
  assert.deepEqual(composed.vector.filter((id) => !id.startsWith('9000')),
    mapping.rows.map((item) => String(item.selectedIssueId)));

  // The sealed approved manifest keeps the 38 its frozen proposal reviewed; the composed 45 is
  // derived. A sealed manifest rewritten to 45 would also fail the frozen-proposal check.
  const entry = manifestEntryForMapping(mapping, { ownerAdditions: composed });
  assert.equal(entry.expect, 45);
  assert.equal(entry.readingNote, NOTE);
  const rewritten = { ...mapping, approvedManifest: { ...mapping.approvedManifest, expect: 45 } };
  assert.throws(() => manifestEntryForMapping(rewritten, { ownerAdditions: composed }),
    /keep the sealed published count under owner additions/);
  const lines = buildMarkdown(mapping, { ownerAdditions: composed }).split('\n');
  const line = (id) => lines.findIndex((text) => text.includes(`/comics/issue/${id}/`));
  assert.equal(line(900001), line(8455) + 1);
  assert.equal(line(900013), line(43801) + 1);
  assert.doesNotMatch(lines[line(900001)], /source-occurrence/);
  assert.equal(lines.filter((text) => text.startsWith('- [ ]')).length, 45);
});

test('owner additions may not reuse a published, repeated or excluded source identity', () => {
  const cases = [
    ['excluded Deadpool MAX', (item) => Object.assign(item, row(900099, 'Deadpool MAX', 2010, 1))],
    ['repeated Killustrated', (item) => Object.assign(item, row(900099, 'Deadpool Killustrated', 2013, 1))],
    ['published issue id', (item) => { item.selectedIssueId = 8455; item.marvelIssueUrl = 'https://www.marvel.com/comics/issue/8455/x'; }],
  ];
  for (const [label, change] of cases) {
    const { additions, approvals } = fixture((draft) => change(draft.groups[0].rows[0]));
    assert.throws(() => composeOwnerAdditions(mapping, additions, { approvals }),
      /overlaps an identity the source already published, repeated or excluded/, label);
  }
});

test('the vendored catalog carries only the approved note on a list with owner additions', () => {
  const raw = JSON.parse(readFileSync(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
  const { approvals } = fixture();
  const withNote = (edit) => ({
    lists: raw.lists.map((entry) => (entry.id === mapping.id ? edit({ ...entry }) : entry)),
  });
  const options = { ownerAdditionApprovals: approvals };
  assert.doesNotThrow(() => validateVendoredCatalog(withNote((entry) => ({ ...entry, readingNote: NOTE })), new Map(), options));
  // A hand edit to the manifest after authoring is the untrusted route: it passes the runtime's
  // plain-text check, so only the reviewed registry can refuse it.
  for (const edit of [
    (entry) => ({ ...entry, readingNote: 'We added seven comics.' }),
    (entry) => { delete entry.readingNote; return entry; },
  ]) {
    assert.throws(() => validateVendoredCatalog(withNote(edit), new Map(), options),
      /deadpool-best-of reading note differs from the approved owner additions note/);
  }
});

test('review binds the owner decision, the exact additions and the composed vector', () => {
  const { additions, approvals } = fixture();
  assert.throws(() => composeOwnerAdditions(mapping, additions, { approvals: {} }), /no reviewed owner additions approval/);

  const selfApproved = fixture((draft) => { draft.ownerDecision.reference = 'Approved by me'; }).additions;
  assert.throws(() => composeOwnerAdditions(mapping, selfApproved, { approvals }), /differs from the reviewed decision/);

  const moved = fixture((draft) => { draft.groups[2].afterSourcePosition = 25; }).additions;
  assert.throws(() => composeOwnerAdditions(mapping, moved, { approvals }), /differ from review/);

  const stale = { ...additions, readingNote: NOTE };
  stale.groups = groups();
  stale.groups[0].rows[0].resolvedIssueTitle = 'Changed';
  assert.throws(() => composeOwnerAdditions(mapping, stale, { approvals }), /digest is stale/);

  assert.throws(() => composeOwnerAdditions(mapping, additions, {
    approvals, otherOrders: [{ id: 'some-list', issueIds: [900013] }],
  }), /share comics with other lists that review did not see/);
});

// The real authoring route, from sealed source files to the written manifest and checklist, so the
// seam between the frozen-proposal check and the composed count is exercised end to end. Only the
// relationship review is re-signed, against this temporary library, as the batch fixtures do.
test('the authoring route publishes the sealed 38 with the seven reviewed additions as 45', async (t) => {
  const tmp = await mkdtemp(path.join(tmpdir(), 'owner-additions-'));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const id = mapping.id;
  const dir = (...parts) => path.join(tmp, ...parts);
  const options = {
    publicationRoot: tmp, payloadDir: dir('src', 'data'), manifestFile: dir('src', 'data', 'curated-lists.json'),
    mappingsDir: dir('mappings'), packetsDir: dir('packets'), overlapsDir: dir('reports'),
    ownerAdditionsDir: dir('additions'), ordersDir: dir('orders'),
  };
  await Promise.all([dir('src', 'data'), dir('scripts', 'data'), options.mappingsDir, options.packetsDir,
    options.overlapsDir, options.ownerAdditionsDir].map((folder) => mkdir(folder, { recursive: true })));
  const real = (...parts) => path.join(ROOT, ...parts);
  const current = JSON.parse(await readFile(real('src', 'data', 'curated-lists.json'), 'utf8'));
  // The 5.5.0 spotlight batch came after this review and shares some of the additions. Its own batch
  // review approved those shared comics, so the route runs against the library the additions saw.
  const batchShared = Object.fromEntries(cbroSpotlightBatchIds
    .map((laterId) => [laterId, cbroSpotlightBatchComparison(laterId, id).sharedIds
      .filter((issueId) => ['8456', '32585', '32586', '44870', '46038', '46040', '46042'].includes(issueId))])
    .filter(([, shared]) => shared.length));
  assert.deepEqual(Object.keys(batchShared), ['apocalypse-spotlight', 'deadpool-spotlight', 'psylocke-spotlight']);
  assert.equal(batchShared['deadpool-spotlight'].length, 7);
  const manifest = { ...current, lists: current.lists.filter((entry) => !cbroSpotlightBatchIds.includes(entry.id)) };
  await Promise.all([
    writeFile(options.manifestFile, JSON.stringify(manifest, null, 2), 'utf8'),
    ...manifest.lists.map((entry) => entry.out || `${entry.id}.json`)
      .map((file) => copyFile(real('src', 'data', file), dir('src', 'data', file))),
    ...['modern', 'supplemental', 'character', 'ultimate', 'young-readers', 'mcu-companion']
      .map((kind) => `cbh-${kind}-inventory.json`)
      .map((file) => copyFile(real('scripts', 'data', file), dir('scripts', 'data', file))),
    copyFile(real('scripts', 'data', 'cbh-packets', `${id}.json`), path.join(options.packetsDir, `${id}.json`)),
    copyFile(real('scripts', 'data', 'cbh-owner-additions', `${id}.json`), path.join(options.ownerAdditionsDir, `${id}.json`)),
  ]);
  const sealed = structuredClone(mapping);
  const mappingFile = path.join(options.mappingsDir, `${id}.json`);
  await writeFile(mappingFile, JSON.stringify(sealed), 'utf8');
  const report = await buildReportForMapping(mappingFile, [], options);
  await writeFile(path.join(options.overlapsDir, `${id}.json`), JSON.stringify(report), 'utf8');
  const reviewer = { authorityType: 'human', authorityIdentity: 'Fixture review', rationale: 'Fixture', reviewedAt: '2026-12-07T00:00:00Z' };
  const review = {
    ...sealed.relationshipReview, ...reviewer, reportDigest: report.reportDigest,
    libraryDigest: report.libraryDigest, peerDigests: report.peerDigests,
    dispositions: report.comparisons.map(({ orderId, relationship }) => ({ ...reviewer, orderId, relationship, decision: 'approved' })),
  };
  delete review.approvalDigest;
  review.approvalDigest = approvalDigestFor(review);
  sealed.relationshipReview = review;
  assert.equal(sealed.approvedManifest.expect, 38);
  await writeFile(mappingFile, JSON.stringify(sealed), 'utf8');

  await authorPacket([id], options);
  const written = JSON.parse(await readFile(options.manifestFile, 'utf8')).lists.find((entry) => entry.id === id);
  assert.equal(written.expect, 45);
  assert.equal(written.readingNote, NOTE);
  const ids = parseChecklist(await readFile(path.join(options.ordersDir, `${id}.md`), 'utf8'))
    .entries.map(({ issueId }) => String(issueId));
  assert.equal(ids.length, 45);
  assert.equal(ids[ids.indexOf('8455') + 1], '8456');
  assert.deepEqual(ids.slice(ids.indexOf('32581') + 1, ids.indexOf('32581') + 3), ['32585', '32586']);
  assert.equal(ids[ids.indexOf('43801') + 1], '44870');
});
