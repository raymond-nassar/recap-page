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
      for (const field of ['digitalId', 'mu', 'description']) {
        assert.equal(item[field], null, `${item.issueId} ${field}`);
      }
      assert.deepEqual(item.cover, { path: r.cover, ext: 'jpg' }, `${item.issueId} cover`);
    }
  }
  const covered = Object.values(payloads).flatMap((p) => p.items)
    .filter((i) => details.records.has(i.issueId)).length;
  assert.equal(covered, 9);
});

test('fields beyond the approved set are refused, including synopses', () => {
  assert.throws(() => fixture([record({ description: 'A synopsis.' })]), /malformed/);
  assert.throws(() => fixture([record({ creators: [{ name: 'Inker', role: 'inker' }] })]), /malformed/);
  assert.throws(() => fixture([record({ onSale: '2025-01-01' })]), /malformed/);
  assert.throws(() => fixture([record(), record()]), /duplicated/);
});

// Each supplied cover is kept as the owner gave it, or as the same file on the pinned host only
// with the two header answers that showed both hosts serve one image.
const cdnBase = '/u/prod/marvel/i/mg/2/e0/68c9cfbeae1f6';
const check = (host, overrides = {}) => ({
  url: `https://${host}${cdnBase}/portrait_uncanny.jpg`, checkedAt: '2026-12-05T05:35:29.913Z', method: 'HEAD', status: 200,
  headers: { 'content-type': 'image/jpeg', 'content-length': '42563', etag: '"e"', 'last-modified': 'x', location: null },
  bodyRead: false, ...overrides,
});
const marvelCover = (overrides = {}) => ({
  supplied: `https://cdn.marvel.com${cdnBase}/portrait_uncanny.jpg`, path: `https://i.annihil.us${cdnBase}`,
  headerChecks: [check('cdn.marvel.com'), check('i.annihil.us')], ...overrides,
});

test('a supplied cover is kept only in the shape its evidence supports', () => {
  const prh = 'https://images.penguinrandomhouse.com/cover/d/75960620830201811';
  assert.equal(fixture([record({ cover: { supplied: prh, path: prh } })]).records.get(1).cover, prh);
  assert.deepEqual(transcribedDetailsFor(fixture([record({ cover: marvelCover() })]), 'listed', [{ issueId: 1 }], new Set([1]))
    .get(1).cover, { path: `https://i.annihil.us${cdnBase}`, extension: 'jpg' });
  for (const cover of [
    'https://example.invalid/c.jpg',
    { supplied: 'https://example.invalid/c.jpg', path: 'https://example.invalid/c.jpg' },
    { supplied: `${prh}?w=1`, path: prh },
    { supplied: prh, path: prh, headerChecks: [] },
    marvelCover({ headerChecks: undefined }),
    marvelCover({ headerChecks: [check('cdn.marvel.com')] }),
    marvelCover({ headerChecks: [check('cdn.marvel.com'), check('i.annihil.us', { status: 404 })] }),
    marvelCover({ headerChecks: [check('cdn.marvel.com'), check('i.annihil.us', { bodyRead: true })] }),
    marvelCover({ headerChecks: [check('cdn.marvel.com'), { ...check('i.annihil.us'), headers: { ...check('i.annihil.us').headers, etag: '"other"' } }] }),
    marvelCover({ path: 'https://i.annihil.us/u/prod/marvel/i/mg/9/99/other' }),
    marvelCover({ supplied: `https://tracker.example${cdnBase}/portrait_uncanny.jpg` }),
  ]) {
    assert.throws(() => fixture([record({ cover })]), /cover|malformed/, JSON.stringify(cover));
  }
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
