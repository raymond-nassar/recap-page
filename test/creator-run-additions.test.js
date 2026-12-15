import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { approvalDigestFor } from '../scripts/lib/cbh-inventory.mjs';
import { curatedLedgerDigestFor, curatedRelationshipReportDigestFor } from '../scripts/lib/owner-guide.mjs';
import { isCreatorBrowseList, parseCatalog } from '../src/js/lib/catalog.js';
import { parseChecklist } from '../src/js/lib/markdown.js';

const read = (file) => readFile(new URL(`../src/data/${file}`, import.meta.url), 'utf8');
const json = async (file) => JSON.parse(await read(file));
const vendorManifest = json('curated-lists.json');
const visibleCatalog = json('catalog.json').then((raw) => parseCatalog(raw));
const runs = [
  {
    id: 'thor-by-jason-aaron',
    name: 'Thor by Jason Aaron',
    description: 'Thor faces a killer who hunts gods. Later, Jane Foster lifts the hammer as the realms head toward war.',
    writer: 'Jason Aaron',
    source: 'https://www.comicbookherald.com/thor-reading-order/',
    endpoints: [44198, 79409],
    orderedIssueDigest: '5d80afcd7d1a61324a9fe5f4ad833505be4e0877d8ae2e56b3e13b4629fe6663',
  },
  {
    id: 'hulk-by-peter-david',
    name: 'Hulk by Peter David',
    description: 'Bruce Banner wrestles with different sides of the Hulk, including a gray Hulk who works as a Las Vegas enforcer. He also meets a future version of himself who rules as the Maestro.',
    writer: 'Peter David',
    source: 'https://www.comicbookherald.com/question-of-the-week-do-you-have-a-hulk-reading-order/',
    endpoints: [9139, 58429],
    orderedIssueDigest: '8af3de687a9bcd7101049dc45960fc29129b31e8bd210c1ee6d2c999ab265776',
    archived: { positions: 168, repeats: 2, exclusions: [445, 487, 488, 523], nonComics: [] },
  },
  {
    id: 'jim-starlins-cosmic-saga',
    name: 'Jim Starlin\u2019s Cosmic Saga',
    description: 'Follow Adam Warlock and Thanos from their early clashes through Infinity Gauntlet, Infinity War, and Infinity Crusade.',
    writer: 'Jim Starlin',
    source: 'https://www.comicbookherald.com/adam-warlock-reading-order/',
    endpoints: [22130, 18449],
    orderedIssueDigest: '6be49c9385a6118841dd428383b14a695ccdbb25b3c4b61639d7c1afb7ebc634',
    archived: { positions: 173, repeats: 25, exclusions: [89, 119, 120], nonComics: [] },
  },
  {
    id: 'fantastic-four-by-mark-waid',
    name: 'Fantastic Four by Mark Waid',
    description: "Mark Waid and artist Mike Wieringo put Marvel's first family up against Doctor Doom and send them on a rescue mission unlike any they've faced before.",
    writer: 'Mark Waid',
    source: 'https://www.comicbookherald.com/fantastic-four-reading-order/',
    endpoints: [15583, 1709],
    orderedIssueDigest: 'dd3e9bc7352bd21abe283d47ced1b916b352ae35d02e701566423417b8e3f73d',
    archived: { positions: 40, repeats: 1, exclusions: [], nonComics: [509, 510, 518] },
  },
];

for (const run of runs) {
  test(`${run.name} appears under its writer with the approved reading order`, async () => {
    const [manifest, catalog] = await Promise.all([vendorManifest, visibleCatalog]);
    const card = catalog.lists.find(({ id }) => id === run.id);
    assert.ok(card, `${run.id} is missing from the catalog`);
    assert.ok(isCreatorBrowseList(card), `${run.id} must appear on Creators`);
    assert.equal(card.type, 'creator-run');
    assert.equal(card.name, run.name);
    assert.equal(card.description, run.description);
    assert.ok(card.writers.includes(run.writer), `${run.id} must be in the ${run.writer} filter`);
    assert.equal(card.source, run.source);
    const entry = manifest.lists.find(({ id }) => id === run.id);
    assert.ok(entry?.sourceFile);
    assert.equal(entry.out, card.file);

    const [payload, markdown] = await Promise.all([json(card.file), read(`orders/${entry.sourceFile}`)]);
    const { entries, unresolved } = parseChecklist(markdown);
    const ids = payload.items.map(({ issueId }) => issueId);
    assert.deepEqual(unresolved, []);
    assert.equal(payload.placeholders, 0);
    assert.deepEqual([ids[0], ids.at(-1)], run.endpoints);
    assert.equal(card.count, ids.length);
    assert.equal(new Set(ids).size, ids.length);
    assert.deepEqual(entries.map(({ issueId }) => issueId), ids);
    assert.deepEqual(entries.map(({ url }) => url), payload.items.map(({ url }) => url));
    if (run.orderedIssueDigest) {
      assert.equal(createHash('sha256').update(JSON.stringify(ids)).digest('hex'), run.orderedIssueDigest);
    }
  });
}

for (const { id, name, source, archived } of runs.filter((run) => run.archived)) {
  test(`${name} retains repeated and omitted positions in its reviewed source record`, async () => {
    const file = new URL(`../scripts/data/curated-source-ledgers/${id}.json`, import.meta.url);
    const ledger = JSON.parse(await readFile(file, 'utf8'));
    assert.equal(ledger.source.url, source);
    assert.deepEqual(ledger.sourceRows.map(({ sourcePosition }) => sourcePosition),
      Array.from({ length: archived.positions }, (_, index) => index + 1));
    const rowsByStatus = (status) => ledger.sourceRows.filter(({ resolutionStatus }) => resolutionStatus === status);
    assert.deepEqual(rowsByStatus('exact').map(({ selectedIssueId }) => selectedIssueId), ledger.resolvedVector);
    const repeats = rowsByStatus('repeat');
    assert.equal(repeats.length, archived.repeats);
    for (const repeat of repeats) {
      assert.ok(repeat.canonicalSourcePosition > 0 && repeat.canonicalSourcePosition < repeat.sourcePosition);
      const original = ledger.sourceRows[repeat.canonicalSourcePosition - 1];
      assert.equal(original.resolutionStatus, 'exact');
      assert.equal(original.selectedIssueId, repeat.selectedIssueId);
    }
    const exclusions = rowsByStatus('prior-owner-exclusion');
    assert.deepEqual(exclusions.map(({ parentPosition }) => parentPosition), archived.exclusions);
    for (const { resolution } of exclusions) assert.equal(resolution.resolutionKind, 'source-exclusion');
    const nonComics = rowsByStatus('non-comic-reference');
    assert.deepEqual(nonComics.map(({ parentPosition }) => parentPosition), archived.nonComics);
    for (const { reason } of nonComics) assert.ok(reason);
  });
}

test('Thor by Jason Aaron accounts for every pasted position as read, repeated or outside the run', async () => {
  const file = new URL('../scripts/data/curated-source-ledgers/thor-by-jason-aaron.json', import.meta.url);
  const ledger = JSON.parse(await readFile(file, 'utf8'));
  const inScope = ledger.sourceRows.map(({ sourcePosition }) => sourcePosition);
  const outside = ledger.outsideScope.map(({ sourcePosition }) => sourcePosition);
  assert.deepEqual([...inScope, ...outside].sort((left, right) => left - right),
    Array.from({ length: 215 }, (_, index) => index + 1));
  assert.ok(ledger.outsideScope.every(({ reason }) => reason));
  const exact = ledger.sourceRows.filter(({ resolutionStatus }) => resolutionStatus === 'exact');
  assert.deepEqual(exact.map(({ selectedIssueId }) => selectedIssueId), ledger.resolvedVector);
  for (const repeat of ledger.sourceRows.filter(({ resolutionStatus }) => resolutionStatus === 'repeat')) {
    const original = ledger.sourceRows.find(({ sourcePosition }) => sourcePosition === repeat.canonicalSourcePosition);
    assert.equal(original.resolutionStatus, 'exact');
    assert.equal(original.selectedIssueId, repeat.selectedIssueId);
  }
});

for (const { id, name } of runs) {
  test(`${name} carries an approved review of every comic it shares with another list`, async () => {
    const file = new URL(`../scripts/data/curated-source-ledgers/${id}.json`, import.meta.url);
    const ledger = JSON.parse(await readFile(file, 'utf8'));
    const review = ledger.relationshipReview;
    assert.equal(ledger.ledgerDigest, curatedLedgerDigestFor(ledger));
    assert.equal(review.report.reportDigest, curatedRelationshipReportDigestFor(review.report));
    assert.equal(review.approvalDigest, approvalDigestFor(review));
    assert.equal(review.status, 'approved');
    const shared = review.report.comparisons.filter(({ relationship }) => relationship !== 'none');
    assert.ok(shared.every(({ relationship }) => relationship !== 'exact'));
    assert.deepEqual(review.dispositions.map(({ orderId, relationship, sharedCount, sharedIds }) => ({
      orderId, relationship, sharedCount, sharedIds,
    })), shared);
    for (const decision of [review.sourceReview, ...review.dispositions]) {
      assert.equal(decision.decision, 'approved');
      assert.ok(['human', 'stronger-model'].includes(decision.authorityType));
      assert.equal(decision.ledgerDigest, ledger.ledgerDigest);
      assert.equal(decision.reportDigest, review.report.reportDigest);
    }
  });
}
