import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { approvalDigestFor } from '../scripts/lib/cbh-inventory.mjs';
import { curatedLedgerDigestFor, curatedRelationshipReportDigestFor } from '../scripts/lib/owner-guide.mjs';
import { parseChecklist } from '../src/js/lib/markdown.js';

const json = async (file) => JSON.parse(await readFile(file, 'utf8'));
const APPROVAL = 'scripts/data/cbro-spotlights-batch-approval.json';
const manifest = await json('src/data/curated-lists.json');
const spotlights = manifest.lists.filter(({ id, sourceOrigin }) => id.endsWith('-spotlight')
  && sourceOrigin === 'Compiled for this project from Comic Book Reading Orders');

test('the 28 Comic Book Reading Orders spotlights publish exactly their resolved source rows', async () => {
  assert.equal(spotlights.length, 28);
  let positions = 0;
  let published = 0;
  let gaps = 0;
  for (const entry of spotlights) {
    const [ledger, payload, markdown] = await Promise.all([
      json(`scripts/data/curated-source-ledgers/${entry.id}.json`), json(`src/data/${entry.out}`),
      readFile(`src/data/orders/${entry.sourceFile}`, 'utf8'),
    ]);
    const exact = ledger.resolvedVector.map(Number);
    assert.deepEqual(payload.items.map(({ issueId }) => issueId), exact, entry.id);
    assert.deepEqual(parseChecklist(markdown).entries.map(({ issueId }) => issueId), exact, entry.id);
    assert.equal(parseChecklist(markdown).unresolved.length, 0, entry.id);
    assert.equal(entry.expect, exact.length);
    assert.equal(payload.placeholders, 0);
    assert.equal(entry.type, 'character-run');
    assert.equal(entry.spotlightKind, 'other');
    assert.equal(entry.sourcePage, ledger.source.url);
    assert.match(entry.sourcePage, /^https:\/\/comicbookreadingorders\.com\/marvel\/characters\//);
    const rows = ledger.sourceRows;
    const gapRows = rows.filter(({ resolutionStatus }) => resolutionStatus === 'metadata-gap');
    assert.equal(entry.depth, gapRows.length ? 'partial' : 'complete', entry.id);
    for (const gap of gapRows) {
      assert.equal(gap.selectedIssueId, null);
      assert.ok(gap.failedLookups.length > 0, `${entry.id} position ${gap.sourcePosition} keeps its lookups`);
      assert.ok(gap.gapIssue || gap.sourceViewer, `${entry.id} position ${gap.sourcePosition} is tracked`);
    }
    positions += rows.length;
    published += exact.length;
    gaps += gapRows.length;
  }
  assert.deepEqual({ positions, published, gaps }, { positions: 7793, published: 7650, gaps: 139 });
});

test('every spotlight review is copied from the committed independent batch approval', async () => {
  // The approval is bound to the reviewer's LF bytes, so a CRLF checkout is hashed as committed.
  const bytes = Buffer.from((await readFile(APPROVAL, 'utf8')).replace(/\r\n/g, '\n'), 'utf8');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const approval = JSON.parse(bytes.toString('utf8'));
  assert.equal(approval.approvalDigest, approvalDigestFor(approval));
  assert.equal(approval.status, 'approved');
  assert.equal(approval.authorityType, 'stronger-model');
  for (const entry of spotlights) {
    const ledger = await json(`scripts/data/curated-source-ledgers/${entry.id}.json`);
    const review = ledger.relationshipReview;
    const candidate = approval.candidates.find(({ candidateId }) => candidateId === entry.id);
    assert.equal(ledger.ledgerDigest, curatedLedgerDigestFor(ledger));
    assert.equal(ledger.ledgerDigest, candidate.ledgerDigest);
    assert.equal(review.report.reportDigest, curatedRelationshipReportDigestFor(review.report));
    assert.equal(review.report.reportDigest, candidate.reportDigest);
    assert.equal(review.approvalDigest, approvalDigestFor(review));
    assert.deepEqual(review.batchApproval, { file: APPROVAL, sha256, approvalDigest: approval.approvalDigest });
    for (const field of ['status', 'reviewer', 'authorityType', 'authorityIdentity', 'reviewedAt',
      'sourceReview', 'resolutionReview']) {
      assert.deepEqual(review[field], approval[field], `${entry.id}: ${field}`);
    }
    assert.deepEqual(review.dispositions, candidate.dispositions);
    assert.deepEqual(review.dispositions.map(({ orderId, relationship, sharedIds }) => ({ orderId, relationship, sharedIds })),
      review.report.comparisons.filter(({ relationship }) => relationship !== 'none')
        .map(({ orderId, relationship, sharedIds }) => ({ orderId, relationship, sharedIds })));
  }
});

test('Queen in Black publishes its 18 owner-confirmed comics after Avengers: Armageddon', async () => {
  const entry = manifest.lists.find(({ id }) => id === 'queen-in-black');
  const at = manifest.lists.indexOf(entry);
  assert.equal(manifest.lists[at - 1].id, 'avengers-armageddon');
  assert.equal(entry.type, 'event');
  assert.equal(entry.timeline, 2026);
  assert.equal(entry.depth, 'partial');
  assert.equal(entry.sourcePage, 'https://github.com/raymond-nassar/recap-page/issues/1543');
  const [payload, markdown, venom, approval] = await Promise.all([
    json(`src/data/${entry.out}`), readFile('src/data/orders/queen-in-black.md', 'utf8'),
    json('src/data/venom_reading_order.json'), json(APPROVAL),
  ]);
  const checklist = parseChecklist(markdown).entries.map(({ issueId }) => issueId);
  assert.deepEqual(payload.items.map(({ issueId }) => issueId), checklist);
  assert.equal(checklist.length, 18);
  assert.ok(checklist.includes(135830), 'position 12 is published as QUEEN IN BLACK: THOR (2026) #1');
  const venomIds = new Set(venom.items.map(({ issueId }) => issueId));
  assert.ok(checklist.every((id) => venomIds.has(id)), 'every comic shares its checkmark with the Venom guide');
  const candidate = approval.candidates.find(({ candidateId }) => candidateId === 'queen-in-black');
  assert.deepEqual(candidate.dispositions.map(({ orderId, relationship }) => [orderId, relationship]),
    [['venom-reading-order', 'candidate-subset']]);
});
