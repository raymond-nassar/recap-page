import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { approvalDigestFor } from '../scripts/lib/cbh-inventory.mjs';
import {
  curatedLedgerDigestFor, curatedRelationshipReportDigestFor,
} from '../scripts/lib/owner-guide.mjs';
import { parseCatalog } from '../src/js/lib/catalog.js';
import { parseChecklist } from '../src/js/lib/markdown.js';

const json = async (file) => JSON.parse(await readFile(file, 'utf8'));
const id = 'avengers-by-kurt-busiek';

test('Avengers by Kurt Busiek publishes all 77 owner positions in order with the story-arc sections', async () => {
  const [manifest, catalog, ledger, markdown] = await Promise.all([
    json('src/data/curated-lists.json'), json('src/data/catalog.json'),
    json(`scripts/data/curated-source-ledgers/${id}.json`), readFile(`src/data/orders/${id}.md`, 'utf8'),
  ]);
  const entry = manifest.lists.find((row) => row.id === id);
  assert.ok(entry);
  const payload = await json(`src/data/${entry.out}`);
  assert.equal(ledger.sourceRows.length, 77);
  assert.deepEqual(ledger.sourceRows.map(({ sourcePosition }) => sourcePosition),
    Array.from({ length: 77 }, (_, i) => i + 1));
  const vector = ledger.sourceRows.map(({ selectedIssueId }) => selectedIssueId);
  assert.equal(new Set(vector).size, 77);
  assert.deepEqual(ledger.resolvedVector, vector);
  assert.deepEqual(payload.items.map(({ issueId }) => issueId), vector);
  const entries = parseChecklist(markdown).entries;
  assert.deepEqual(entries.map(({ issueId }) => issueId), vector);
  assert.deepEqual(entries.map(({ section }) => section), ledger.sourceRows.map(({ sourceStoryArc }) => sourceStoryArc));
  assert.deepEqual(payload.items.map(({ collectedIn }) => collectedIn ?? null),
    ledger.sourceRows.map(({ sourceStoryArc }) => sourceStoryArc));
  const issuePath = (url) => new URL(url).pathname.split('/').slice(0, 4).join('/');
  for (const row of ledger.sourceRows) {
    assert.equal(row.resolutionStatus, 'exact');
    assert.equal(issuePath(row.marvelIssueUrl), `/comics/issue/${row.selectedIssueId}`);
    if (row.sourceMarvelLink) assert.equal(issuePath(row.sourceMarvelLink), `/comics/issue/${row.selectedIssueId}`);
  }
  assert.equal(payload.placeholders, 0);
  assert.equal(entry.type, 'creator-run');
  assert.equal(entry.sourceOrigin, "Compiled for this project from Comic Book Herald's guide, with owner-selected additions");
  assert.deepEqual(entry, ledger.proposedManifest);
  assert.equal(ledger.source.reconciliation.onSourcePage + ledger.source.reconciliation.ownerAdditions.length, 77);
  assert.equal(entry.sourceLicense, null);
  assert.equal(entry.sourcePage, ledger.source.url);
  assert.equal(entry.name, ledger.approvedCopy.title);
  assert.equal(entry.description, ledger.approvedCopy.description);
  assert.ok(!entry.universeIds?.length);
  const { lists, dropped } = parseCatalog(catalog);
  assert.equal(dropped, 0);
  assert.equal(lists.find((row) => row.id === id)?.name, entry.name);
});

test('Avengers by Kurt Busiek keeps digest-bound approval for every shared-comic relationship', async () => {
  const ledger = await json(`scripts/data/curated-source-ledgers/${id}.json`);
  const review = ledger.relationshipReview;
  assert.equal(ledger.ledgerDigest, curatedLedgerDigestFor(ledger));
  assert.equal(review.report.reportDigest, curatedRelationshipReportDigestFor(review.report));
  assert.equal(review.approvalDigest, approvalDigestFor(review));
  assert.equal(review.status, 'approved');
  const meaningful = review.report.comparisons.filter(({ relationship }) => relationship !== 'none');
  assert.ok(meaningful.some(({ orderId, relationship }) =>
    orderId === 'avengers-ultron-unlimited' && relationship === 'existing-subset'));
  assert.ok(meaningful.every(({ relationship }) => relationship !== 'exact'));
  assert.deepEqual(review.dispositions.map(({ orderId, relationship, sharedCount, sharedIds }) => ({
    orderId, relationship, sharedCount, sharedIds,
  })), meaningful);
  for (const decision of [review.sourceReview, ...review.dispositions]) {
    assert.equal(decision.decision, 'approved');
    assert.ok(['human', 'stronger-model'].includes(decision.authorityType));
    assert.equal(decision.ledgerDigest, ledger.ledgerDigest);
    assert.equal(decision.reportDigest, review.report.reportDigest);
  }
});
