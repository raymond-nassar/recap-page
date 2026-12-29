import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { assertApprovedRelationshipReview, buildMarkdown } from '../scripts/author-cbh-packet.mjs';
import { libraryDigestExcludingOrders, withoutDiscoveryTags } from '../scripts/lib/cbh-inventory.mjs';
import { depthRevisions } from '../scripts/lib/classification-depth-revisions.mjs';
import { buildComparisonReport } from '../scripts/lib/cbh-overlap.mjs';
import { mappedTrackingId } from '../scripts/lib/cbh-service-identity.mjs';
import { retiredServiceDescriptionLayer, spotlightDescriptionLayer } from '../scripts/lib/description-revisions.mjs';
import { loadLibrarySnapshot } from '../scripts/report-order-overlap.mjs';
import { parseChecklist } from '../src/js/lib/markdown.js';
import { beforeVenomChaptersManifest, beforeVenomChaptersOrders } from './helpers/venom-chapters-history.mjs';
import { beforeDeadpoolAdditionsManifest, beforeDeadpoolAdditionsOrders } from './helpers/deadpool-additions-history.mjs';
import {
  beforePublishedCorrectionManifest, beforePublishedCorrectionManifestEntry, beforePublishedCorrectionOrders,
  beforePublishedCorrectionText,
} from './helpers/published-correction-history.mjs';
import { cbroSpotlightBatchIds } from './helpers/current-reading-library.mjs';

const ids = ['blade', 'carnage', 'daredevil', 'ghost-rider', 'hawkeye', 'hulk', 'kang',
  'loki', 'magneto', 'moon-knight', 'sinister-six', 'venom', 'wolverine'].map((id) => `${id}-best-of`);
// Critic's Picks lists merged after this approval are local curated additions, which the
// batch guide holds outside any frozen peer digest, so the replay leaves them out.
const laterCuratedAdditions = ['x-men-red-2022', 'doom-2024', 'fantastic-four-by-ryan-north',
  'ultimate-spider-man-2024', 'the-ultimates-by-deniz-camp', 'aliens-vs-avengers',
  'fear-itself', 'avengers-vs-x-men', 'age-of-ultron', 'infinity', 'decimation', 'original-sin',
  'wolverine-1982', 'silver-surfer-thanos-quest', 'weapon-x-1991', 'hulk-future-imperfect-1992',
  'wolverine-1988-100', 'inhumans-1998', 'avengers-ultron-unlimited',
  'daredevil-by-frank-miller', 'fantastic-four-by-john-byrne', 'new-avengers-2004-by-brian-michael-bendis',
  'new-avengers-2010-by-brian-michael-bendis', 'punisher-by-garth-ennis',
  'ultimate-comics-spider-man-by-brian-michael-bendis', 'ultimate-spider-man-by-brian-michael-bendis',
  'age-of-apocalypse-selected-stories', 'captain-america-by-ed-brubaker', 'thor-by-walt-simonson',
  'new-avengers-2013-by-jonathan-hickman', 'silver-surfer-by-dan-slott', 'hawkeye-by-matt-fraction',
  'new-x-men-by-grant-morrison', 'daredevil-by-brian-michael-bendis',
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
const json = async (file) => JSON.parse(await readFile(new URL(`../${file}`, import.meta.url), 'utf8'));
// This delivery predates item F, which later filled the four Wolverine gaps in place.
const beforeF = async (file) => beforePublishedCorrectionText(file, await readFile(new URL(`../${file}`, import.meta.url), 'utf8'));
const packets = await Promise.all(ids.map((id) => json(`scripts/data/cbh-packets/${id}.json`)));
const mappings = await Promise.all(ids.map((id) => json(`scripts/data/cbh-mappings/${id}.json`)));
const reports = await Promise.all(ids.map((id) => json(`scripts/data/cbh-overlaps/${id}.json`)));
const manifest = await json('src/data/curated-lists.json');
const catalog = await json('src/data/catalog.json');
const inventory = await json('scripts/data/cbh-character-inventory.json');

test('thirteen ranked Spotlights preserve 694 exact rows, four gaps, one repeat and one exclusion', async () => {
  assert.deepEqual(packets.map((packet) => packet.rows.length), [16, 55, 110, 88, 35, 85, 57, 53, 29, 28, 30, 41, 67]);
  const note = "These comics follow the order of Comic Book Herald's list, not the order they came out.";
  for (const [index, packet] of packets.entries()) {
    const mapping = mappings[index];
    const entry = manifest.lists.find(({ id }) => id === packet.id);
    const card = catalog.lists.find(({ id }) => id === packet.id);
    const payload = JSON.parse(await beforeF(`src/data/${entry.out}`));
    const markdown = await beforeF(`src/data/orders/${entry.sourceFile}`);
    const parsed = parseChecklist(markdown);
    assert.deepEqual(depthRevisions.undoEntry(withoutDiscoveryTags(beforePublishedCorrectionManifestEntry(entry))), packet.proposedManifest);
    assert.equal(card.spotlightKind, 'best-of');
    assert.equal(card.type, 'character-run');
    assert.equal(card.recommendedBy.length, 1);
    assert.equal(card.recommendedBy[0].url, packet.sourceUrl);
    assert.ok(card.description.endsWith(note));
    assert.equal(payload.description, card.description);
    assert.equal(markdown.replace(/\r\n/g, '\n'), buildMarkdown(mapping));
    const expected = mapping.rows.map(mappedTrackingId);
    assert.deepEqual(payload.items.map(({ issueId }) => issueId), expected, `${packet.id}: output order`);
    assert.deepEqual(parsed.entries.map(({ issueId }) => issueId), expected, `${packet.id}: checklist order`);
    assert.equal(payload.items.filter((item) => item.placeholder).length, 0);
    assert.equal(inventory.find((row) => row.id === packet.inventoryId).deliveryStatus, 'shipped');
  }
  assert.deepEqual(packets.flatMap((packet) => (packet.sourceGaps ?? []).map((gap) => [packet.id, gap.sourcePosition])),
    [26, 27, 28, 29].map((position) => ['wolverine-best-of', position]));
  const moon = packets[ids.indexOf('moon-knight-best-of')];
  assert.equal(moon.repeatedSourceReferences.length, 1);
  assert.equal(moon.repeatedSourceReferences[0].sourcePosition, 25);
  const kang = packets[ids.indexOf('kang-best-of')];
  assert.deepEqual(kang.excludedSourceRows.map((row) => row.sourcePosition), [58]);
});

test('all 5746 source, visible-child and peer relationships retain the actual independent approval', async () => {
  // This approval predates the owner's seven Deadpool additions, so it saw the sealed 38-row guide.
  const snapshot = await loadLibrarySnapshot();
  const library = {
    ...snapshot,
    manifest: beforeDeadpoolAdditionsManifest(beforePublishedCorrectionManifest(beforeVenomChaptersManifest(snapshot.manifest))),
    orderIssueIds: beforeDeadpoolAdditionsOrders(beforePublishedCorrectionOrders(beforeVenomChaptersOrders(snapshot.orderIssueIds))),
  };
  library.manifest = depthRevisions.undoManifest(
    spotlightDescriptionLayer.undoManifest(retiredServiceDescriptionLayer.undoManifest(library.manifest)));
  const digest = libraryDigestExcludingOrders(library, [...ids, ...laterCuratedAdditions]);
  assert.equal(digest, '1e901cda12e03ccc6df6d85d8de0404e1378deec37cc6f0639882ee15eea7c85');
  const allOrders = beforeVenomChaptersOrders(await Promise.all([
    ...catalog.lists.map((entry) => ({ id: entry.id, file: entry.file })),
    ...manifest.lists.filter((entry) => entry.catalog === false).map((entry) => ({ id: entry.id, file: entry.out })),
  ].filter((entry) => !laterCuratedAdditions.includes(entry.id)).map(async (entry) => ({
    orderId: entry.id, issueIds: (await json(`src/data/${entry.file}`)).items.map(({ issueId }) => String(issueId)),
  }))));
  assert.equal(new Set(allOrders.map((order) => order.orderId)).size, 443);
  const totals = {};
  for (const [index, packet] of packets.entries()) {
    const mapping = mappings[index];
    const report = reports[index];
    assertApprovedRelationshipReview({
      packet, mapping, report, currentLibraryDigest: digest,
      peerMappings: mappings.filter((peer) => peer.id !== packet.id),
      expectedOrderIds: [...library.lists.filter((entry) => !ids.includes(entry.id)
        && !laterCuratedAdditions.includes(entry.id)).map((entry) => entry.id),
      ...ids.filter((id) => id !== packet.id)],
      packetValidation: { inventoryRecord: inventory.find((row) => row.id === packet.inventoryId) },
    });
    assert.equal(mapping.relationshipReview.authorityType, 'stronger-model');
    assert.equal(mapping.supplementalDispositions.length, 111);
    const approved = [...mapping.relationshipReview.dispositions, ...mapping.supplementalDispositions];
    const comparisons = buildComparisonReport({
      candidateIds: mapping.rows.map((row) => String(mappedTrackingId(row))),
      orders: allOrders.filter((order) => order.orderId !== packet.id),
    }).comparisons;
    assert.equal(comparisons.length, 442);
    assert.equal(new Set(approved.map((row) => row.orderId)).size, 442);
    for (const comparison of comparisons) {
      const decision = approved.find((row) => row.orderId === comparison.orderId);
      assert.equal(decision.relationship, comparison.relationship, `${packet.id}: ${comparison.orderId}`);
      assert.equal(decision.sharedCount, comparison.sharedCount);
      assert.equal(decision.decision, 'approved');
      totals[comparison.relationship] = (totals[comparison.relationship] ?? 0) + 1;
    }
  }
  assert.deepEqual(totals, { none: 5613, partial: 127, 'existing-subset': 4, 'candidate-subset': 2 });
});

test('Fog and the service-only Carnage issue preserve their distinct exact identities', async () => {
  const daredevil = mappings[ids.indexOf('daredevil-best-of')];
  const packet = packets[ids.indexOf('daredevil-best-of')];
  const fog = daredevil.rows.find((row) => row.sourcePosition === 64);
  assert.equal(fog.selectedIssueId, 8208);
  assert.equal(fog.seriesId, 2002);
  assert.deepEqual(daredevil.sourceGapResolutions, packet.sourceGapResolutions);
  assert.equal(fog.selectionNote, packet.rows.find((row) => row.candidateIssueId === 8208).selectionNote);
  const carnage = mappings[ids.indexOf('carnage-best-of')];
  const row = carnage.rows.find((item) => item.sourcePosition === 52);
  assert.equal(row.selectedIssueId, null);
  const payload = await json('src/data/carnage_best_of.json');
  const comic = payload.items.find((item) => item.issueId === mappedTrackingId(row));
  assert.equal(comic.url, 'https://www.marvelcomicsapp.com/viewer/13474');
  assert.equal(comic.seriesId, null);
  assert.equal(comic.digitalId, null);
});
