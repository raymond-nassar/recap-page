import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assertApprovedRelationshipReview, selectedIssueIds } from '../../scripts/author-cbh-packet.mjs';
import { compareIssueSets, issueIdsFromValue } from '../../scripts/lib/cbh-overlap.mjs';
import { validateMappingDigest } from '../../scripts/lib/cbh-inventory.mjs';
import { deriveSectionalPartMappings } from '../../scripts/lib/cbh-sectional-parts.mjs';
import { sectionalStorylinePositions } from '../../scripts/lib/sectional-orders.mjs';
import { avengersSideTrimId, beforeAvengersSideTrimIssueIds } from './avengers-side-history.mjs';

export const installmentParentId = 'civil-war-to-secret-invasion';
export const installmentPartIds = Object.freeze(Array.from({ length: 14 }, (_, index) =>
  `${installmentParentId}-part-${index + 1}`));
export const installmentSources = Object.freeze([
  { id: 'secret-wars-2015-event-tie-ins', insertionAnchor: { beforeId: 'monsters-unleashed' }, rowCount: 226 },
  { id: installmentParentId, insertionAnchor: { beforeId: 'silent-war' }, rowCount: 903 },
  { id: 'world-war-hulk', insertionAnchor: { beforeId: 'annihilation-conquest' }, rowCount: 39 },
]);
// #1594: the owner's named storylines that no existing reading already covers, in the guide's order,
// with the size each was approved at. The other seven storylines are existing readings, counted there.
// #1627 moves one comic from Civil War: The Avengers Side into each Avengers storyline, so those two
// carry one more than the bridge positions they were approved from.
export const installmentStorylines = Object.freeze([
  ['iron-man-and-captain-america-after-civil-war', 35], ['avengers-after-civil-war', 50],
  ['spider-man-after-civil-war', 22], ['street-level-heroes', 58], ['new-heroes-and-teams', 61],
  ['other-worlds-and-futures', 63], ['x-men-after-civil-war', 49], ['road-to-messiah-complex', 50],
  ['x-men-after-messiah-complex', 24], ['after-world-war-hulk', 65], ['daredevil-iron-fist-and-penance', 60],
  ['spider-man-brand-new-day', 46], ['fantastic-four-black-panther-and-silver-surfer', 39],
  ['teams-and-legends', 59], ['cosmic-heroes', 14], ['iron-man-and-captain-america-before-secret-invasion', 19],
  ['other-worlds', 36], ['odd-ones-out', 42], ['avengers-before-secret-invasion', 18],
].map(([slug, size]) => Object.freeze({ id: `${installmentParentId}-${slug}`, slug, size })));
export const installmentStorylineIds = Object.freeze(installmentStorylines.map(({ id }) => id));
export const installmentVisibleIds = Object.freeze([
  installmentSources[0].id, ...installmentPartIds, ...installmentStorylineIds, installmentSources[2].id,
]);
export const installmentIds = new Set([
  ...installmentSources.map(({ id }) => id), ...installmentPartIds, ...installmentStorylineIds,
]);
export const installmentPartSizes = Object.freeze([69, 70, 72, 63, 73, 67, 71, 18, 70, 66, 75, 46, 75, 68]);
const installmentStorylineItems = installmentStorylines.reduce((sum, { size }) => sum + size, 0);
export const installmentItemDelta = installmentSources.filter(({ id }) => id !== installmentParentId)
  .reduce((sum, entry) => sum + entry.rowCount, 0)
  + installmentPartSizes.reduce((sum, count) => sum + count, 0) + installmentStorylineItems;
// The census counts the eight service-native readings as empty metadata records, not placeholders,
// and the one storyline that carries six of them again counts them the same way.
export const installmentStorylineEmpty = Object.freeze({ rows: 6, entries: 1 });
export const installmentCompleteDelta = installmentItemDelta - 8 - installmentStorylineEmpty.rows;

export function assertInstallmentVisibleRoster(catalog) {
  const entries = catalog.lists.filter(({ id }) => installmentIds.has(id));
  assert.deepEqual(entries.map(({ id }) => id), installmentVisibleIds,
    'The installment visible roster needs both events, exactly fourteen distinct addable parts and the named storylines, never the parent.');
  for (const [index, id] of installmentPartIds.entries()) {
    const entry = entries.find((row) => row.id === id);
    assert.equal(entry.file, `civil_war_to_secret_invasion_part_${index + 1}.json`);
    assert.equal(entry.count, installmentPartSizes[index]);
  }
  for (const { id, slug, size } of installmentStorylines) {
    const entry = entries.find((row) => row.id === id);
    assert.equal(entry.file, `civil_war_to_secret_invasion_${slug.replaceAll('-', '_')}.json`);
    assert.equal(entry.count, size);
  }
}

export function beforeInstallmentOwnerManifest(manifest, recordedIds) {
  if (!Object.hasOwn(manifest, 'sectionalGuides')) return manifest;
  assert.ok(Array.isArray(manifest.sectionalGuides));
  const sectionalGuides = manifest.sectionalGuides.filter(({ id }) =>
    id !== installmentParentId || recordedIds.has(id));
  if (sectionalGuides.length === manifest.sectionalGuides.length) return manifest;
  const original = { ...manifest };
  if (sectionalGuides.length) original.sectionalGuides = sectionalGuides;
  else delete original.sectionalGuides;
  return original;
}

const approvalDigests = new Map([
  ['secret-wars-2015-event-tie-ins', 'ee7b3ac9b09dfa824df1e6cdfd1451de5e45ec99001c6b95686a18a4eec2ce05'],
  ['world-war-hulk', 'cb412f5d8cd02c59a3c104b854fd37bba1ce8d9078360ed04c41372af40dbb91'],
  [installmentParentId, '22c49553840bb72f5787f301ca7e366a95738b9370344af26092071298cad4f4'],
]);
const authoritiesByReader = new WeakMap();

async function installmentAuthority(id, json) {
  if (!authoritiesByReader.has(json)) authoritiesByReader.set(json, new Map());
  const authorities = authoritiesByReader.get(json);
  if (!authorities.has(id)) authorities.set(id, (async () => {
    const [packet, mapping, report] = await Promise.all([
      json(`scripts/data/cbh-packets/${id}.json`),
      json(`scripts/data/cbh-mappings/${id}.json`),
      json(`scripts/data/cbh-overlaps/${id}.json`),
    ]);
    assert.equal(mapping.relationshipReview.approvalDigest, approvalDigests.get(id),
      `${id}: later-peer authority must remain the independently reviewed installment approval.`);
    const peerMappings = await Promise.all(Object.keys(report.peerDigests)
      .map((peerId) => json(`scripts/data/cbh-mappings/${peerId}.json`)));
    assertApprovedRelationshipReview({
      packet, mapping, report, peerMappings, currentLibraryDigest: report.libraryDigest,
      expectedOrderIds: report.comparisons.map(({ orderId }) => orderId),
    });
    return { packet, mapping, report };
  })());
  return authorities.get(id);
}

export async function assertInstallmentLaterPeer(candidateId, later, { json, candidateIds, currentCandidateIds }) {
  if (!installmentIds.has(later.orderId)) return false;
  const partIndex = installmentPartIds.indexOf(later.orderId);
  const storyline = installmentStorylines.find(({ id }) => id === later.orderId);
  const sourceId = partIndex < 0 && !storyline ? later.orderId : installmentParentId;
  const { packet, mapping, report } = await installmentAuthority(sourceId, json);
  const reciprocal = report.comparisons.find(({ orderId }) => orderId === candidateId);
  const disposition = mapping.relationshipReview.dispositions.find(({ orderId }) => orderId === candidateId);
  assert.ok(reciprocal && disposition, `${sourceId}: later authority must include the earlier owner guide.`);
  assert.equal(disposition.decision, 'approved');
  assert.equal(disposition.relationship, reciprocal.relationship);
  assert.equal(disposition.sharedCount, reciprocal.sharedCount);
  assert.deepEqual(disposition.sharedIds, reciprocal.sharedIds);
  const sourceKeys = selectedIssueIds(mapping);
  assert.deepEqual(reciprocal, {
    orderId: candidateId, ...compareIssueSets(sourceKeys, currentCandidateIds),
  }, `${sourceId}: reciprocal authority must still describe the actual owner vector.`);
  let keys = sourceKeys;
  if (partIndex >= 0) {
    const part = await json(`scripts/data/cbh-mappings/${later.orderId}.json`);
    validateMappingDigest(part);
    const derived = deriveSectionalPartMappings({
      packet, mapping, ...packet.sectionalGuide,
    })[partIndex].mapping;
    assert.deepEqual(part, derived, 'A part derives authority from its approved parent, never a separate source approval.');
    assert.equal(part.rows.length, installmentPartSizes[partIndex]);
    keys = selectedIssueIds(part);
    const payload = await json(`src/data/civil_war_to_secret_invasion_part_${partIndex + 1}.json`);
    assert.deepEqual(issueIdsFromValue(payload), keys.map(String),
      `${later.orderId}: an addable part must keep its exact approved source identities.`);
  }
  if (storyline) {
    // Read the live guide: a caller's reader may serve a manifest from before the guide existed.
    const manifest = JSON.parse(await readFile(new URL('../../src/data/curated-lists.json', import.meta.url), 'utf8'));
    const guide = manifest.sectionalGuides.find(({ id }) => id === installmentParentId);
    const own = sectionalStorylinePositions(guide)
      .find(({ listId }) => listId === later.orderId);
    assert.ok(own, `${later.orderId}: a storyline takes its positions from the signed parent guide.`);
    // An addition is approved by the list it left, so it must be the comic that list held at the
    // recorded position before the trim.
    const additions = own.entry.additions ?? [];
    const lender = additions.length ? beforeAvengersSideTrimIssueIds(
      issueIdsFromValue(await json(`src/data/${avengersSideTrimId.replaceAll('-', '_')}.json`))) : [];
    keys = own.positions.flatMap((position) => [sourceKeys[position - 1],
      ...additions.filter(({ after }) => after === position).map(({ issueId, from }) => {
        assert.equal(from.listId, avengersSideTrimId, `${later.orderId}: an addition comes only from the trimmed list.`);
        assert.equal(lender[from.position - 1], String(issueId), `${later.orderId}: comic ${issueId} must be the trimmed list's position ${from.position}.`);
        return typeof sourceKeys[0] === 'number' ? issueId : String(issueId);
      })]);
    assert.equal(keys.length, storyline.size);
    const payload = await json(`src/data/civil_war_to_secret_invasion_${storyline.slug.replaceAll('-', '_')}.json`);
    assert.deepEqual(issueIdsFromValue(payload), keys.map(String),
      `${later.orderId}: a storyline must keep its exact approved source identities.`);
  }
  assert.deepEqual(later, {
    orderId: later.orderId, ...compareIssueSets(candidateIds, keys),
  }, `${later.orderId}: current overlap must be the exact projection of the approved later source.`);
  return true;
}
