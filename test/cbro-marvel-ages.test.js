import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { approvalDigestFor } from '../scripts/lib/cbh-inventory.mjs';
import { buildComparisonReport, issueIdsFromValue } from '../scripts/lib/cbh-overlap.mjs';
import {
  curatedLedgerDigestFor, curatedRelationshipReportDigestFor,
} from '../scripts/lib/owner-guide.mjs';
import { groupCatalog, parseCatalog, publishingCategoryStories } from '../src/js/lib/catalog.js';
import { parseChecklist } from '../src/js/lib/markdown.js';
import { assertCurrentReadingRoster } from './helpers/current-reading-library.mjs';

const json = async (file) => JSON.parse(await readFile(file, 'utf8'));
const fixture = await json('test/fixtures/cbro-marvel-ages.json');
const published = fixture.guides.filter((guide) => guide.positions.some(([, id]) => id !== null));
const held = fixture.guides.filter((guide) => guide.positions.every(([, id]) => id === null));

test('Marvel Ages publishes the eight nonempty CBRO vectors without replacing existing guides', async () => {
  const [manifest, catalog] = await Promise.all([
    json('src/data/curated-lists.json'), json('src/data/catalog.json'),
  ]);
  const { lists, dropped } = parseCatalog(catalog);
  assert.equal(dropped, 0);
  const earlyModern = publishingCategoryStories(groupCatalog(lists), 'early-modern');
  for (const guide of published) {
    const entry = manifest.lists.find(({ id }) => id === guide.id);
    assert.ok(entry, guide.id);
    const [payload, ledger, markdown] = await Promise.all([
      json(`src/data/${entry.out}`),
      json(`scripts/data/curated-source-ledgers/${guide.id}.json`),
      readFile(`src/data/orders/${guide.id}.md`, 'utf8'),
    ]);
    const exact = guide.positions.filter(([, id]) => id !== null);
    assert.deepEqual(payload.items.map(({ issueId }) => issueId), exact.map(([, id]) => id), guide.id);
    assert.deepEqual(parseChecklist(markdown).entries.map((row) => [Number(row.sourceKey), row.issueId]), exact);
    assert.deepEqual(ledger.sourceRows.map((row) => [row.sourcePosition, row.selectedIssueId]), guide.positions);
    assert.equal(payload.count, exact.length);
    assert.equal(payload.placeholders, 0);
    assert.equal(new Set(payload.items.map(({ issueId }) => issueId)).size, exact.length);
    assert.deepEqual(ledger.resolvedVector, exact.map(([, id]) => id));
    for (const row of [entry, payload, lists.find(({ id }) => id === guide.id)]) {
      assert.equal(row.name ?? row.title, guide.name);
      assert.equal(row.description, guide.description);
    }
    assert.equal(entry.sourceOrigin, 'Compiled for this project from Comic Book Reading Orders');
    assert.equal(entry.sourceLicense, null);
    assert.equal(entry.sourcePage, guide.sourceUrl);
    assert.equal(entry.type, 'event');
    assert.equal(entry.timeline, guide.timeline);
    assert.equal(entry.group, null);
    assert.ok(earlyModern.some((story) => story.lists.some(({ id }) => id === guide.id)), guide.id);
    const gaps = ledger.sourceRows.filter((row) => row.selectedIssueId === null);
    assert.equal(gaps.length, guide.positions.length - exact.length);
    for (const gap of gaps) {
      assert.equal(gap.resolutionStatus, 'metadata-gap');
      assert.equal(gap.gapIssue, `https://github.com/raymond-nassar/recap-page/issues/${guide.gapIssue}`);
      assert.ok(gap.failedLookups.length > 0);
      assert.ok(gap.failedLookups.every((lookup) => lookup.status === 200 && lookup.responseSha256.length === 64));
      assert.ok(markdown.includes(gap.sourceTitle));
    }
    const refused = ledger.sourceRows.filter((row) => row.detailReceipt?.status === 404);
    assert.deepEqual(payload.items.filter((row) => row.detailsRefused).map(({ issueId }) => issueId),
      refused.map(({ selectedIssueId }) => selectedIssueId));
    assert.ok(refused.every((row) => row.identityEvidence.length > 0));
  }
  assertCurrentReadingRoster(manifest, catalog);
});

test('zero-match CBRO lists remain held with every source position and no empty card', async () => {
  const [manifest, catalog, batch] = await Promise.all([
    json('src/data/curated-lists.json'), json('src/data/catalog.json'),
    json('scripts/data/cbro-marvel-ages-batch.json'),
  ]);
  assert.equal(batch.sourcePositions, 328);
  assert.equal(batch.resolved, 283);
  assert.equal(batch.gaps, 45);
  const positions = fixture.guides.flatMap((guide) => guide.positions);
  assert.equal(batch.sourcePositions, positions.length);
  assert.equal(batch.resolved, positions.filter(([, id]) => id !== null).length);
  assert.equal(batch.gaps, positions.filter(([, id]) => id === null).length);
  assert.deepEqual(batch.held.map(({ id }) => id), held.map(({ id }) => id));
  for (const guide of held) {
    assert.ok(!manifest.lists.some(({ id }) => id === guide.id));
    assert.ok(!catalog.lists.some(({ id }) => id === guide.id));
    const record = batch.held.find(({ id }) => id === guide.id);
    assert.equal(record.gapIssue, `https://github.com/raymond-nassar/recap-page/issues/${guide.gapIssue}`);
    assert.deepEqual(record.sourceRows.map((row) => [row.sourcePosition, row.selectedIssueId]), guide.positions);
    assert.ok(record.sourceRows.every((row) => row.failedLookups.length > 0));
  }
});

test('CBRO source, insertion and nonempty relationships retain actual digest-bound authority', async () => {
  const batch = await json('scripts/data/cbro-marvel-ages-batch.json');
  const orders = await Promise.all(batch.reviewedPayloads.map(async ({ id, file }) => ({
    orderId: id, issueIds: issueIdsFromValue(await json(`src/data/${file}`)),
  })));
  for (const guide of published) {
    const ledger = await json(`scripts/data/curated-source-ledgers/${guide.id}.json`);
    const review = ledger.relationshipReview;
    const { report } = review;
    assert.equal(ledger.ledgerDigest, curatedLedgerDigestFor(ledger));
    assert.equal(report.reportDigest, curatedRelationshipReportDigestFor(report));
    assert.equal(review.approvalDigest, approvalDigestFor(review));
    assert.equal(review.status, 'approved');
    for (const decision of [review.sourceReview, review.insertionReview, ...review.dispositions]) {
      assert.equal(decision.decision, 'approved');
      assert.ok(['human', 'stronger-model'].includes(decision.authorityType));
      assert.ok(decision.authority && decision.rationale && Number.isFinite(Date.parse(decision.reviewedAt)));
      assert.equal(decision.ledgerDigest, ledger.ledgerDigest);
      assert.equal(decision.reportDigest, report.reportDigest);
    }
    assert.deepEqual(review.insertionReview.insertionAnchor, ledger.placement.insertionAnchor);
    assert.equal(report.comparisonCount, report.comparisons.length);
    assert.equal(report.libraryDigest, batch.reviewedLibraryDigest);
    const comparison = buildComparisonReport({
      candidateIds: ledger.resolvedVector, orders,
      peerOrders: batch.peerOrders.filter(({ orderId }) => orderId !== guide.id),
    });
    for (const field of ['candidateCount', 'comparisonCount', 'comparisons']) {
      assert.deepEqual(report[field], comparison[field], `${guide.id}: ${field}`);
    }
    const meaningful = report.comparisons.filter(({ relationship }) => relationship !== 'none');
    assert.ok(meaningful.every(({ relationship }) => relationship !== 'exact'));
    assert.deepEqual(review.dispositions.map(({ orderId, relationship, sharedCount, sharedIds }) => ({
      orderId, relationship, sharedCount, sharedIds,
    })), meaningful);
  }
});

test('Age of Apocalypse retains its two source sections and the reviewed source-refresh limitations', async () => {
  const [age, crusade, markdown] = await Promise.all([
    json('scripts/data/curated-source-ledgers/age-of-apocalypse.json'),
    json('scripts/data/curated-source-ledgers/infinity-crusade.json'),
    readFile('src/data/orders/age-of-apocalypse.md', 'utf8'),
  ]);
  assert.deepEqual([...new Set(parseChecklist(markdown).entries.map(({ section }) => section))],
    ['Legion Quest', 'Age of Apocalypse']);
  assert.equal(age.sourceRows[13].sourceIssueQualifier, '(one-shot)');
  assert.equal(age.sourceRows[14].sourceIssueQualifier, '(one-shot)');
  assert.match(crusade.source.retrievedAt, /^2026-12-03/);
  assert.match(crusade.source.refreshAttempt.result, /ETIMEDOUT.*no retry/);
});

test('the owner-approved Bloodlines match fills only position 14 and preserves the initial overlap review', async () => {
  const file = 'scripts/data/curated-source-ledgers/age-of-apocalypse.json';
  const originalRevision = '431bf10faf5f2cdf16be1e99bf079750a5ea2244';
  const [age, batch] = await Promise.all([json(file), json('scripts/data/cbro-marvel-ages-batch.json')]);
  const original = JSON.parse(execFileSync('git', ['show', `${originalRevision}:${file}`], { encoding: 'utf8' }));
  const before = original.relationshipReview.report;
  assert.deepEqual(age.counts, { sourcePositions: 59, resolved: 57, gaps: 2, repeats: 0 });
  assert.deepEqual(age.previousPublication, {
    revision: originalRevision, ledgerDigest: original.ledgerDigest, reportDigest: before.reportDigest,
  });
  assert.equal(original.ledgerDigest, curatedLedgerDigestFor(original));
  assert.equal(before.reportDigest, curatedRelationshipReportDigestFor(before));
  assert.equal(original.relationshipReview.approvalDigest, approvalDigestFor(original.relationshipReview));
  assert.deepEqual(batch.peerOrders.find(({ orderId }) => orderId === age.id).issueIds,
    original.resolvedVector.map(String));

  const [bloodlines, unresolved] = age.sourceRows.slice(13, 15);
  assert.equal(bloodlines.sourceTitle, 'Tales from the Age of Apocalypse: Sinister Bloodlines #1');
  assert.equal(bloodlines.resolvedIssueTitle, 'Tales from the Age of Apocalypse: Sinster Bloodlines (1997) #1');
  assert.equal(bloodlines.selectedIssueId, 18797);
  assert.deepEqual(bloodlines.failedLookups, original.sourceRows[13].failedLookups);
  assert.deepEqual(unresolved, { ...original.sourceRows[14], unconfirmedCandidateIssueId: 18796 });
  assert.deepEqual(age.sourceRows.filter(({ selectedIssueId }) => selectedIssueId === null)
    .map(({ sourcePosition }) => sourcePosition), [15, 17]);

  const changed = age.relationshipReview.report.comparisons.filter((row, i) => (
    JSON.stringify(row) !== JSON.stringify(before.comparisons[i])
  ));
  assert.deepEqual(changed.map(({ orderId, relationship, sharedCount }) => [orderId, relationship, sharedCount]), [
    ['the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order', 'partial', 50],
  ]);
  const earlier = before.comparisons.find(({ orderId }) => orderId === changed[0].orderId);
  assert.equal(earlier.sharedCount, 49);
  assert.deepEqual(changed[0].sharedIds.filter((id) => !earlier.sharedIds.includes(id)), ['18797']);
});
