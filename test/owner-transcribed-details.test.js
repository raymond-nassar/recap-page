import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import {
  assertTranscribedDetailsConsumed,
  parseOwnerTranscribedDetails,
  transcribedDetailsFor,
} from '../scripts/lib/owner-transcribed-details.mjs';

const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));
const doc = await readJson('scripts/data/owner-transcribed-marvel-details.json');
const payloads = {
  'ultimate-spider-man-2024': await readJson('src/data/ultimate_spider_man_2024.json'),
  'the-ultimates-by-deniz-camp': await readJson('src/data/the_ultimates_by_deniz_camp.json'),
};

const record = (overrides = {}) => ({
  issueId: 1, seriesId: 2, seriesName: 'Series (2024 - Present)', onSale: '2025-01-01T00:00:00+0000',
  pageCount: 20, creators: [{ name: 'Writer', role: 'writer' }], ...overrides,
});
const fixture = (records = [record()], orders = ['listed']) => parseOwnerTranscribedDetails({
  note: '', source: '', sourceIssue: '', transcribedBy: '', received: '', orders, records,
});

test('the approval covers exactly the nine refused comics in the two named orders', () => {
  const details = parseOwnerTranscribedDetails(doc);
  assert.deepEqual([...details.orders], Object.keys(payloads));
  assert.deepEqual([...details.records.keys()],
    [113900, 113901, 113935, 113936, 113937, 113938, 113939, 113940, 113941]);
  assert.equal(doc.sourceIssue, 'https://github.com/raymond-nassar/recap-page/issues/1760');
});

test('each transcribed comic is published with its facts and nothing the owner did not supply', () => {
  const details = parseOwnerTranscribedDetails(doc);
  for (const payload of Object.values(payloads)) {
    for (const item of payload.items.filter((i) => details.records.has(i.issueId))) {
      const r = details.records.get(item.issueId);
      assert.equal(item.seriesId, r.seriesId, `${item.issueId} series`);
      assert.equal(item.seriesName, r.seriesName);
      assert.equal(item.onSale, r.onSale);
      assert.equal(item.pageCount, r.pageCount);
      assert.deepEqual(item.creators, r.creators);
      assert.equal(item.detailsRefused, true);
      for (const field of ['cover', 'digitalId', 'mu', 'description']) {
        assert.equal(item[field], null, `${item.issueId} ${field}`);
      }
    }
  }
  const covered = Object.values(payloads).flatMap((p) => p.items)
    .filter((i) => details.records.has(i.issueId)).length;
  assert.equal(covered, 9);
});

test('fields beyond the approved set are refused, including cover addresses and synopses', () => {
  assert.throws(() => fixture([record({ cover: 'https://example.invalid/c.jpg' })]), /malformed/);
  assert.throws(() => fixture([record({ creators: [{ name: 'Inker', role: 'inker' }] })]), /malformed/);
  assert.throws(() => fixture([record({ onSale: '2025-01-01' })]), /malformed/);
  assert.throws(() => fixture([record(), record()]), /duplicated/);
});

test('a record applies only to a listed order and only where the provider refused the comic', () => {
  const details = fixture();
  assert.equal(transcribedDetailsFor(details, 'other', [{ issueId: 1 }], new Set([1])).size, 0);
  assert.equal(transcribedDetailsFor(details, 'listed', [{ issueId: 1 }], new Set([1])).get(1).onSaleDate,
    '2025-01-01T00:00:00+0000');
  assert.throws(() => transcribedDetailsFor(details, 'listed', [{ issueId: 1 }], new Set()), /provider details/);
});

test('an unused record fails a run that vendored every listed order, but not a partial run', () => {
  const details = fixture();
  assert.throws(() => assertTranscribedDetailsConsumed(details, new Set(['listed']), new Set()), /not used/);
  assert.doesNotThrow(() => assertTranscribedDetailsConsumed(details, new Set(['elsewhere']), new Set()));
  assert.doesNotThrow(() => assertTranscribedDetailsConsumed(details, new Set(['listed']), new Set([1])));
});
