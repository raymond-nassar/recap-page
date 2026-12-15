import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {
  deriveGcdFields, loadGcdRecords, validateGcdRecords,
} from '../scripts/lib/gcd-issue-records.mjs';
import {
  PROVIDER_GCD_BINDINGS, isBoundLine, loadProviderGcdRows, reviewedRowFor, validateProviderGcdRow,
  validateProviderGcdRows, withProviderGcdDetails,
} from '../scripts/lib/provider-gcd-details.mjs';
import { applyProviderGcdDetails } from '../scripts/apply-provider-gcd-details.mjs';
import { catalogWriters } from '../scripts/vendor-orders.mjs';
import {
  countOrderGaps, mergeIssueMetadata, normalizeIssue, orderGapSentences,
} from '../src/js/lib/model.js';
import { DETAILS_BADGE, detailsHint, detailsState } from '../src/js/views/reading.js';
import { hasGcdDetails } from '../src/js/views/shared/details-credit.js';

const json = async (file) => JSON.parse(await readFile(new URL(`../${file}`, import.meta.url), 'utf8'));
const NOTE = 'Its release date and credits come from the Grand Comics Database, shared under a Creative Commons license.';
const CREDITS = [
  { name: 'Tom Raney', role: 'cover artist' },
  { name: 'Andy Smith', role: 'penciler' },
  { name: 'Jim Starlin', role: 'writer' },
];
const SERIES = { seriesId: 6686, seriesName: 'Warlock Chronicles (1993 - 1994)' };
// The creator list's provider record gave the comic no series, and the route never adds one.
const NO_SERIES = { seriesId: null, seriesName: null };
// Its provider refused details for it, and that refusal stays recorded beside the database's.
const LISTS = [
  { id: 'adam-warlock-reading-order', file: 'src/data/adam_warlock_reading_order.json', checklist: 'src/data/orders/adam-warlock-reading-order.md', at: 140, rowIndex: 140, series: SERIES, refused: undefined },
  { id: 'thanos-reading-order', file: 'src/data/thanos_reading_order.json', checklist: 'src/data/orders/thanos-reading-order.md', at: 126, rowIndex: 126, series: SERIES, refused: undefined },
  { id: 'jim-starlins-cosmic-saga', file: 'src/data/jim_starlins_cosmic_saga.json', checklist: 'src/data/orders/jim-starlins-cosmic-saga.md', at: 124, rowIndex: null, series: NO_SERIES, refused: true },
];
// The item as the provider left it: the route adds exactly these three fields and nothing else.
const unapplied = ({ metadataSourceKind: _kind, ...item }) => ({ ...item, onSale: null, creators: [] });

test('only the main story of Warlock Chronicles #8 is credited, and no other record moves', () => {
  const file = loadGcdRecords();
  const record = file.records.find((candidate) => candidate.gcdIssueId === 54629);
  assert.deepEqual(record.creditSequences, [0, 1]);
  assert.deepEqual(deriveGcdFields(record), { onSale: '1993-12-07T00:00:00+0000', creators: CREDITS });
  // Without the choice, the Razorline preview's three writers would be credited on the comic.
  const everyStory = { ...record };
  delete everyStory.creditSequences;
  assert.deepEqual(deriveGcdFields(everyStory).creators.filter((c) => c.role === 'writer').map((c) => c.name),
    ['Jim Starlin', 'Clive Barker', 'Fred Burke', 'Frank Lovece']);
  const others = file.records.filter((candidate) => candidate.gcdIssueId !== 54629);
  assert.equal(others.length, 12);
  assert.ok(others.every((candidate) => !Object.hasOwn(candidate, 'creditSequences')));
  const digest = createHash('sha256')
    .update(JSON.stringify(others.map((candidate) => ({ id: candidate.gcdIssueId, ...deriveGcdFields(candidate) }))))
    .digest('hex');
  assert.equal(digest, '2950e577053bed5453b7aa2b4a397fa5e6e18647a2d9bd45cae28f7ec0451ef4');
});

test('a credit choice must choose: some sequences, in order, held by the record, with a story', () => {
  const file = loadGcdRecords();
  const refused = (creditSequences, pattern) => {
    const copy = structuredClone(file);
    copy.records.find((record) => record.gcdIssueId === 54629).creditSequences = creditSequences;
    assert.throws(() => validateGcdRecords(copy), pattern);
  };
  refused([], /must name sequences/);
  refused([1, 0], /ascending/);
  refused([0, 0], /ascending/);
  refused([0, 9], /does not hold/);
  refused([0], /include a comic story/);
  refused([0, 1, 2], /chooses nothing/);
  refused('0,1', /must name sequences/);
});

test('each record is one approved binding at its reviewed row, with the read that found no cover', async () => {
  const rows = loadProviderGcdRows();
  assert.deepEqual([...rows.keys()], LISTS.map(({ id }) => id));
  for (const { id, rowIndex } of LISTS) {
    const bound = rows.get(id).get('23490');
    assert.equal(bound.rowIndex, rowIndex);
    assert.deepEqual(bound.fields, { onSale: '1993-12-07T00:00:00+0000', creators: CREDITS, metadataSourceKind: 'provider-gcd-supplement' });
  }
  assert.deepEqual(PROVIDER_GCD_BINDINGS.map(({ listId, sourcePosition }) => [listId, sourcePosition]),
    [['adam-warlock-reading-order', 168], ['thanos-reading-order', 176], ['jim-starlins-cosmic-saga', 152]]);

  const file = await json('scripts/data/owner-gcd/provider-rows.json');
  const row = file.rows[0];
  const reviewedRow = reviewedRowFor(row.listId, row.sourcePosition).row;
  const refused = (change, pattern, reviewed = reviewedRow) => {
    const copy = structuredClone(row);
    change(copy);
    assert.throws(() => validateProviderGcdRow(copy, { reviewedRow: reviewed }), pattern);
  };
  refused((r) => { r.sourcePosition = 167; }, /not a binding the owner approved/);
  refused((r) => { r.listId = 'abomination-reading-order'; }, /not a binding the owner approved/);
  refused((r) => { r.issueId = 16874; }, /not a binding the owner approved/);
  refused((r) => { r.seriesId = 6686; }, /unsupported or missing fields/);
  refused((r) => { r.onSale = '1993-12-07T00:00:00+0000'; }, /unsupported or missing fields/);
  refused((r) => { r.gcdIssueUrl = 'https://www.comics.org/issue/2268856/'; }, /must name Grand Comics Database issue 54629/);
  refused((r) => { r.coverRead.coverAddress = 'https://i.annihil.us/u/prod/marvel/i/mg/1/a0/abc'; }, /own decision and note/);
  refused((r) => { r.coverRead.finalUrl = 'https://www.marvel.com/comics'; }, /redirected/);
  refused((r) => { r.coverRead.url = 'https://read.marvel.com/#/book/1'; }, /own marvel.com page/);
  refused((r) => { r.retrievedAt = '2026-12-14'; }, /cannot predate/);
  refused(() => {}, /different comic/, { ...reviewedRow, selectedIssueId: 23491 });
  refused(() => {}, /owner supplement route/, { ...reviewedRow, identityEvidenceKind: 'owner-confirmed-identity' });
  refused(() => {}, /not Warlock Chronicles \(1994\) #8/, { ...reviewedRow, resolvedIssueTitle: 'Warlock Chronicles (1994) #8' });
  assert.throws(() => validateProviderGcdRows({ ...file, decisions: file.decisions.slice(0, 2) }));
  assert.throws(() => validateProviderGcdRows({ ...file, rows: [row, row] }), /twice/);
});

test('the published rows gain only a date, credits and their source, and a second apply refuses', async () => {
  const rows = loadProviderGcdRows();
  const manifest = await json('src/data/curated-lists.json');
  for (const { id, file, checklist, at, series, refused } of LISTS) {
    const payload = await json(file);
    const item = payload.items[at];
    assert.equal(payload.items.filter((candidate) => candidate.issueId === 23490).length, 1);
    assert.deepEqual({
      seriesId: item.seriesId, seriesName: item.seriesName, mu: item.mu, digitalId: item.digitalId,
      cover: item.cover, pageCount: item.pageCount, onSale: item.onSale, creators: item.creators,
      metadataSourceKind: item.metadataSourceKind, detailsRefused: item.detailsRefused,
    }, {
      ...series, mu: null, digitalId: null,
      cover: null, pageCount: null, onSale: '1993-12-07T00:00:00+0000', creators: CREDITS,
      metadataSourceKind: 'provider-gcd-supplement', detailsRefused: refused,
    });
    const order = manifest.lists.find((entry) => entry.id === id);
    const text = await readFile(new URL(`../${checklist}`, import.meta.url), 'utf8');
    const before = { ...payload, items: payload.items.map((candidate, i) => (i === at ? unapplied(candidate) : candidate)) };
    assert.deepEqual(applyProviderGcdDetails({ order, payload: before, checklist: text, rows: rows.get(id) }), payload);
    assert.throws(() => applyProviderGcdDetails({ order, payload, checklist: text, rows: rows.get(id) }), /already has details/);
    assert.throws(() => applyProviderGcdDetails({ order: { ...order, out: 'elsewhere.json' }, payload: before, checklist: text, rows: rows.get(id) }),
      /LICENSE does not name its payload/);

    // The reader is told the same about gaps, and the catalog names the same writers, either way.
    assert.deepEqual(countOrderGaps(payload), countOrderGaps(before));
    assert.deepEqual(orderGapSentences(payload), orderGapSentences(before));
    assert.deepEqual(catalogWriters(payload), catalogWriters(before));
    assert.deepEqual(catalogWriters({ items: [payload.items[at]] }), [], 'database credits never reach the catalog');
    const uncredited = { ...payload.items[at] };
    delete uncredited.metadataSourceKind;
    assert.deepEqual(catalogWriters({ items: [uncredited] }), ['Jim Starlin'], 'the control: the same credits from the provider count');
    assert.equal(hasGcdDetails(payload.items), true);
    assert.equal(hasGcdDetails(before.items), false);
  }
});

test('a record is bound to one line and refuses a comic that already has details', () => {
  const bound = { sourcePosition: 176, rowIndex: 126 };
  const line = { issueId: 23490, index: 126 };
  assert.equal(isBoundLine(line, [line], bound), true);
  assert.equal(isBoundLine({ ...line, index: 125 }, [{ ...line, index: 125 }], bound), false);
  assert.equal(isBoundLine(line, [line, { issueId: 23490, index: 200 }], bound), false, 'a repeated comic is refused');
  assert.equal(isBoundLine({ ...line, sourceKey: '176', index: 3 }, [{ ...line, sourceKey: '176', index: 3 }], bound), true);
  assert.equal(isBoundLine({ ...line, sourceKey: '175' }, [{ ...line, sourceKey: '175' }], bound), false);
  assert.equal(isBoundLine({ ...line, sourceKey: undefined }, [line], { sourcePosition: 152, rowIndex: null }), false);

  const fields = { onSale: '1993-12-07T00:00:00+0000', creators: CREDITS, metadataSourceKind: 'provider-gcd-supplement' };
  const bare = { issueId: 23490, seriesId: null, onSale: null, cover: null, creators: [], detailsRefused: true };
  const applied = withProviderGcdDetails(bare, fields, { orderId: 'x', shareAlike: true });
  assert.deepEqual(applied, { ...bare, ...fields }, 'a refusal and an empty series stay as recorded');
  const refuses = (item, pattern) => assert.throws(() => withProviderGcdDetails(item, fields, { orderId: 'x', shareAlike: true }), pattern);
  refuses({ ...bare, cover: { path: 'https://i.annihil.us/u/prod/marvel/i/mg/1/a0/abc', ext: 'jpg' } }, /already has details/);
  refuses({ ...bare, onSale: '1993-12-01T00:00:00-0500' }, /already has details/);
  refuses({ ...bare, creators: [{ name: 'Someone', role: 'writer' }] }, /already has details/);
  refuses({ ...bare, identityEvidenceKind: 'owner-confirmed-identity' }, /not a provider-backed comic/);
  refuses({ ...bare, issueId: -23490 }, /not a provider-backed comic/);
  assert.throws(() => withProviderGcdDetails(bare, fields, { orderId: 'x', shareAlike: false }), /share-alike/);
});

test('the kind survives only on the comic it was written for, and provider details withdraw it', async () => {
  const published = (await json('src/data/thanos_reading_order.json')).items[126];
  const stored = normalizeIssue({ ...published, source: 'curated' });
  assert.equal(stored.metadataSourceKind, 'provider-gcd-supplement');
  for (const forged of [
    { ...published, identityEvidenceKind: 'owner-confirmed-identity' },
    { ...published, cover: { path: 'https://i.annihil.us/u/prod/marvel/i/mg/1/a0/abc', ext: 'jpg' } },
    { ...published, creators: [] },
    { ...published, onSale: null },
    { ...published, issueId: -8000000000000001 },
    { issueId: 1, title: 'Other', metadataSourceKind: 'provider-gcd-supplement' },
  ]) {
    assert.equal(Object.hasOwn(normalizeIssue(forged) ?? {}, 'metadataSourceKind'), false, JSON.stringify(forged).slice(0, 80));
  }

  // Another list's bare copy changes nothing, in either order.
  const bare = normalizeIssue({ ...unapplied(published), source: 'curated' });
  assert.equal(mergeIssueMetadata(stored, bare).metadataSourceKind, 'provider-gcd-supplement');
  assert.equal(mergeIssueMetadata(bare, stored).metadataSourceKind, 'provider-gcd-supplement');
  // Provider details, in either order, replace every database field and the note with them.
  const provider = normalizeIssue({
    ...unapplied(published), onSale: '1993-12-01T00:00:00-0500', digitalId: 99,
    creators: [{ name: 'Jim Starlin', role: 'writer' }], hydrated: true,
  });
  for (const merged of [mergeIssueMetadata(stored, provider), mergeIssueMetadata(provider, stored)]) {
    assert.equal(Object.hasOwn(merged, 'metadataSourceKind'), false);
    assert.equal(merged.onSale, '1993-12-01T00:00:00-0500');
    assert.deepEqual(merged.creators, [{ name: 'Jim Starlin', role: 'writer' }]);
    assert.equal(detailsHint(merged), '');
  }
  const coverOnly = normalizeIssue({ ...unapplied(published), cover: { path: 'https://i.annihil.us/u/prod/marvel/i/mg/1/a0/abc', ext: 'jpg' } });
  const withdrawn = mergeIssueMetadata(stored, coverOnly);
  assert.equal(Object.hasOwn(withdrawn, 'metadataSourceKind'), false);
  assert.deepEqual([withdrawn.onSale, withdrawn.creators], [null, []], 'no database detail is left without its credit');
});

test('the comic shows the approved note in its description and no label', async () => {
  const published = (await json('src/data/adam_warlock_reading_order.json')).items[140];
  const hydratedCopy = normalizeIssue({ ...published, source: 'curated' });
  const refusedCopy = normalizeIssue({ ...published, seriesId: null, seriesName: null, detailsRefused: true, source: 'curated' });
  assert.equal(hydratedCopy.hydrated, true);
  assert.equal(refusedCopy.hydrated, false);
  for (const copy of [hydratedCopy, refusedCopy]) {
    assert.equal(detailsHint(copy), NOTE);
    assert.equal(detailsState(copy), null, 'no badge and no tag');
  }
  // Without the kind, the refused copy is the ordinary refusal again.
  const plain = { ...refusedCopy };
  delete plain.metadataSourceKind;
  assert.equal(detailsState(plain), 'norecord');
  assert.equal(detailsHint(plain), DETAILS_BADGE.norecord.hint);
  assert.ok(!/[\u2013\u2014]/.test(NOTE));
});
