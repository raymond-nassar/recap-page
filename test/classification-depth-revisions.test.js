import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assertApprovedRelationshipReview } from '../scripts/author-cbh-packet.mjs';
import { digestCanonicalJson, libraryDigestExcludingOrders, libraryDigestFor } from '../scripts/lib/cbh-inventory.mjs';
import { createDepthRevisions, depthRevisions } from '../scripts/lib/classification-depth-revisions.mjs';
import { retiredServiceDescriptionLayer, spotlightDescriptionLayer } from '../scripts/lib/description-revisions.mjs';
import { loadLibrarySnapshot } from '../scripts/report-order-overlap.mjs';
import { beforeIdentityJson } from './helpers/owner-identity-history.mjs';
import { descriptionManifestAtReview } from './helpers/reading-list-correction-history.mjs';
import {
  historicalReadingChoiceCatalogEntry, historicalSpiderManSelectionLibraryDigest,
} from './helpers/reading-choice-history.mjs';
import { beforeVenomChaptersManifest, beforeVenomChaptersOrders } from './helpers/venom-chapters-history.mjs';
import { beforeDeadpoolAdditionsManifest, beforeDeadpoolAdditionsOrders } from './helpers/deadpool-additions-history.mjs';
import {
  beforePublishedCorrectionManifest, beforePublishedCorrectionOrders,
} from './helpers/published-correction-history.mjs';
import { cbroSpotlightBatchIds } from './helpers/current-reading-library.mjs';

const json = async (file) => JSON.parse(await readFile(new URL(`../${file}`, import.meta.url), 'utf8'));
const record = await json('scripts/data/classification-depth-revision.json');
const manifest = await json('src/data/curated-lists.json');
const seal = (value) => {
  const body = { ...value };
  delete body.sha256;
  return { ...body, sha256: digestCanonicalJson(body) };
};

test('a depth revision reverses only the exact current identity and depth', () => {
  depthRevisions.assertLatestManifest(manifest);
  for (const edit of record.entries) {
    const entry = manifest.lists.find(({ id }) => id === edit.id);
    assert.deepEqual(depthRevisions.undoEntry(entry), { ...entry, depth: edit.before }, edit.id);
    assert.equal(entry.depth, edit.after, `${edit.id}: the input remains current`);
    assert.throws(() => depthRevisions.undoEntry({ ...entry, id: 'another-list' }), /identity/i);
    assert.throws(() => depthRevisions.undoEntry({ ...entry, out: 'another_file.json' }), /file/i);
    assert.throws(() => depthRevisions.undoEntry({ ...entry, depth: edit.before }), /current depth/i);
    assert.throws(() => depthRevisions.undoEntry({ ...entry, depth: 'complete' }), /current depth/i);
  }
  const unrelated = { id: 'unrelated', out: 'unrelated.json', depth: 'complete' };
  assert.strictEqual(depthRevisions.undoEntry(unrelated), unrelated);
  const changed = structuredClone(manifest);
  changed.lists = changed.lists.filter(({ id }) => id !== record.entries[0].id);
  assert.throws(() => depthRevisions.assertLatestManifest(changed), /missing or duplicated/i);
});

test('the revision record is pinned and rejects malformed or resealed changes', () => {
  const changed = structuredClone(record);
  changed.entries[0].support += ' Changed.';
  assert.throws(() => createDepthRevisions(seal(changed)), /pinned revision/i);
  const duplicate = structuredClone(record);
  duplicate.entries.push(structuredClone(duplicate.entries[0]));
  assert.throws(() => createDepthRevisions(seal(duplicate)), /duplicate/i);
  const unsafe = structuredClone(record);
  unsafe.entries[0].file = '../wrong.json';
  assert.throws(() => createDepthRevisions(seal(unsafe)), /file/i);
  const invalid = structuredClone(record);
  invalid.entries[0].after = 'not-a-depth';
  assert.throws(() => createDepthRevisions(seal(invalid)), /depth/i);
});

test('a captured pre-revision manifest is accepted only with its exact historical entry', () => {
  const baseline = beforeIdentityJson('src/data/curated-lists.json');
  const entry = baseline.lists.find(({ id }) => id === 'captain-america-best-of');
  assert.doesNotThrow(() => historicalSpiderManSelectionLibraryDigest({ lists: [entry] }, []));
  assert.throws(() => historicalSpiderManSelectionLibraryDigest({
    lists: [{ ...entry, name: 'Unrecorded title' }],
  }, []), /captured identity baseline/i);
});

test('historical catalog comparisons replay the exact previous reading depths', async () => {
  const catalog = await json('src/data/catalog.json');
  for (const edit of record.entries) {
    const entry = catalog.lists.find(({ id }) => id === edit.id);
    const current = { ...entry, depth: edit.after };
    assert.equal(historicalReadingChoiceCatalogEntry(current).depth, edit.before, edit.id);
  }
});

test('historical review selects old depth only when the recorded digest matches', () => {
  const entry = manifest.lists.find(({ id }) => id === 'captain-america-best-of');
  const current = { lists: [entry] };
  const vectors = [{ id: entry.id, issueIds: ['123'] }];
  const historical = depthRevisions.undoManifest(current);
  const historicalDigest = libraryDigestFor(historical, vectors);
  const currentDigest = libraryDigestFor(current, vectors);

  assert.notEqual(currentDigest, historicalDigest);
  assert.deepEqual(descriptionManifestAtReview(current, vectors, historicalDigest), historical);
  assert.deepEqual(descriptionManifestAtReview(current, vectors, currentDigest), current);
  assert.equal(descriptionManifestAtReview({
    lists: [{ ...entry, name: `${entry.name} changed` }],
  }, vectors, historicalDigest), undefined);
  assert.throws(() => descriptionManifestAtReview({
    lists: [{ ...entry, depth: 'complete' }],
  }, vectors, historicalDigest), /current depth/i);
});

test('historical review reconstruction preserves other changes and current approvals bind new depth', async () => {
  const ids = ['blade', 'carnage', 'daredevil', 'ghost-rider', 'hawkeye', 'hulk', 'kang',
    'loki', 'magneto', 'moon-knight', 'sinister-six', 'venom', 'wolverine'].map((id) => `${id}-best-of`);
  const later = ['x-men-red-2022', 'doom-2024', 'fantastic-four-by-ryan-north',
    'ultimate-spider-man-2024', 'the-ultimates-by-deniz-camp', 'aliens-vs-avengers',
    'fear-itself', 'avengers-vs-x-men', 'age-of-ultron', 'infinity', 'decimation', 'original-sin',
    'wolverine-1982', 'silver-surfer-thanos-quest', 'weapon-x-1991', 'hulk-future-imperfect-1992',
    'wolverine-1988-100', 'inhumans-1998', 'avengers-ultron-unlimited',
    'daredevil-by-frank-miller', 'fantastic-four-by-john-byrne', 'new-avengers-2004-by-brian-michael-bendis',
    'new-avengers-2010-by-brian-michael-bendis', 'punisher-by-garth-ennis',
    'ultimate-comics-spider-man-by-brian-michael-bendis', 'ultimate-spider-man-by-brian-michael-bendis',
    'age-of-apocalypse-selected-stories', 'captain-america-by-ed-brubaker',
    'thor-by-walt-simonson', 'new-avengers-2013-by-jonathan-hickman', 'silver-surfer-by-dan-slott',
    'hawkeye-by-matt-fraction', 'new-x-men-by-grant-morrison', 'daredevil-by-brian-michael-bendis',
    'avengers-before-infinity', 'avengers-time-runs-out', 'avengers-road-to-time-runs-out',
    'thor-before-war-of-the-realms', 'venom-before-absolute-carnage', 'eternals-before-judgment-day', 'venom-before-king-in-black', 'uncanny-avengers-before-axis', 'hercules-before-chaos-war', 'skrulls-before-empyre', 'krakoa-before-x-of-swords', 'krakoa-before-inferno', 'krakoa-before-fall-of-the-house-of-x',
    'daredevil-before-devils-reign', 'blade-and-moon-knight-before-blood-hunt', 'doctor-doom-before-one-world-under-doom',
    'avengers-before-heroes-reborn', 'doctor-strange-before-the-death-of-doctor-strange',
    'guardians-of-the-galaxy-before-the-last-annihilation', 'spider-man-and-madelyne-pryor-before-dark-web',
    'spider-man-before-gang-war',
    'infinity-gauntlet', 'infinity-war', 'infinity-crusade', 'maximum-carnage', 'siege-of-darkness',
    'over-the-edge', 'age-of-apocalypse', 'heroes-reborn-1996-cbro', 'avengers-by-kurt-busiek',
    'hulk-by-peter-david', 'jim-starlins-cosmic-saga', 'fantastic-four-by-mark-waid', 'thor-by-jason-aaron',
    ...cbroSpotlightBatchIds];
  const snapshot = await loadLibrarySnapshot();
  const library = {
    ...snapshot,
    manifest: beforeDeadpoolAdditionsManifest(beforePublishedCorrectionManifest(beforeVenomChaptersManifest(snapshot.manifest))),
    orderIssueIds: beforeDeadpoolAdditionsOrders(beforePublishedCorrectionOrders(beforeVenomChaptersOrders(snapshot.orderIssueIds))),
  };
  const current = spotlightDescriptionLayer.undoManifest(retiredServiceDescriptionLayer.undoManifest(library.manifest));
  const old = depthRevisions.undoManifest(current);
  const excluded = [...ids, ...later];
  const historicalDigest = libraryDigestExcludingOrders({ ...library, manifest: old }, excluded);
  const currentDigest = libraryDigestExcludingOrders({ ...library, manifest: current }, excluded);
  const [packet, mapping, report, inventory] = await Promise.all([
    json('scripts/data/cbh-packets/blade-best-of.json'),
    json('scripts/data/cbh-mappings/blade-best-of.json'),
    json('scripts/data/cbh-overlaps/blade-best-of.json'),
    json('scripts/data/cbh-character-inventory.json'),
  ]);
  assert.equal(historicalDigest, report.libraryDigest);
  assert.notEqual(currentDigest, historicalDigest);
  assert.throws(() => assertApprovedRelationshipReview({
    packet, mapping, report, currentLibraryDigest: currentDigest,
    packetValidation: { inventoryRecord: inventory.find(({ id }) => id === packet.inventoryId) },
  }), /library changed since relationship review/);

  const changed = {
    ...current,
    lists: current.lists.map((entry) => entry.id === 'thor-best-of'
      ? { ...entry, name: `${entry.name} changed` } : entry),
  };
  const reconstructed = depthRevisions.undoManifest(changed);
  assert.equal(reconstructed.lists.find(({ id }) => id === 'thor-best-of').name, 'The Best of Thor changed');
  assert.notEqual(libraryDigestExcludingOrders({ ...library, manifest: reconstructed }, excluded), historicalDigest);
});
