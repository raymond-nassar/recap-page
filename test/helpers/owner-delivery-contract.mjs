import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertApprovedRelationshipReview } from '../../scripts/author-cbh-packet.mjs';
import {
  assertMappingMatchesPacketOccurrences, CBH_SOURCE_PROVIDER, digestCanonicalJson, libraryDigestFor, reportDigestFor, sourceCountsForPacket,
  validateApprovalDigest, validateMappingDigest, validateReportDigest, withoutDiscoveryTags,
} from '../../scripts/lib/cbh-inventory.mjs';
import { buildComparisonReport } from '../../scripts/lib/cbh-overlap.mjs';
import { loadCurrentOwnerLibrary } from '../../scripts/lib/owner-current-library.mjs';
import { OWNER_PROVIDER } from '../../scripts/lib/owner-guide.mjs';
import { depthRevisions } from '../../scripts/lib/classification-depth-revisions.mjs';
import { OWNER_EVENT_PROVIDER } from '../../scripts/lib/owner-guide-registry.mjs';
import { parseChecklist } from '../../src/js/lib/markdown.js';
import { normalizeCover, OWNER_GCD_SUPPLEMENT } from '../../src/js/lib/model.js';
import { allowedCoverUrl } from '../../src/js/lib/coverHost.js';
import {
  supplementItemKind, validateOwnerExternalSupplement,
} from '../../scripts/lib/owner-external-supplement.mjs';
import {
  currentReadingCensus, registeredCuratedGuides, registeredOwnerBaselineRows, registeredOwnerContracts,
} from './current-reading-library.mjs';
import { historicalSpiderManSelectionLibraryDigest, pathsWithinLists } from './reading-choice-history.mjs';
import { beforeMcuEditorialEntry } from '../../scripts/lib/mcu-editorial.mjs';
import { descriptionRevisions } from '../../scripts/lib/description-revisions.mjs';
import { sourceCreditRevisions } from '../../scripts/lib/source-credit-revisions.mjs';
import { recordedEditorialDigest, withRetiredOrders } from './mcu-editorial-history.mjs';
import { assertXmenEraLaterPeer, beforeXmenEraManifest } from './xmen-era-history.mjs';
import { beforeIdentityEntry, beforeIdentityJson, beforeIdentityOrders, beforeIdentityText, identityRevisions } from './owner-identity-history.mjs';
import { assertCbhBaselinePayload } from '../../scripts/lib/owner-cbh-baseline.mjs';
import {
  tieInChecklistAtApproval, tieInManifestAtApproval, tieInOrdersAtApproval, tieInPayloadAtApproval,
} from './mcu-tie-in-history.mjs';
import { beforeUltimateIntroEntry, beforeUltimateIntroIssueIds } from './ultimate-marvel-intro-history.mjs';
import {
  beforeAmazingSpiderManSupplementManifest, beforeAmazingSpiderManSupplementOrders,
} from './amazing-spider-man-history.mjs';
import { wolverineLibraryAtReview } from './wolverine-correction-history.mjs';
import { descriptionManifestAtReview } from './reading-list-correction-history.mjs';
import { beforeDeadpoolAdditionsManifest, beforeDeadpoolAdditionsOrders } from './deadpool-additions-history.mjs';
import { beforeVenomChaptersManifest, beforeVenomChaptersOrders } from './venom-chapters-history.mjs';
import {
  beforePublishedCorrectionManifest, beforePublishedCorrectionOrders, beforePublishedCorrectionText,
} from './published-correction-history.mjs';
import { assertInstallmentLaterPeer, beforeInstallmentOwnerManifest } from './modern-timeline-installment-history.mjs';

const hash = (value) => createHash('sha256').update(value).digest('hex');
// Every recorded owner review predates the #1815 Venom chapters, so the live library loses them first.
const beforeVenomChapters = (library) => ({
  ...library, manifest: beforeVenomChaptersManifest(library.manifest), orders: beforeVenomChaptersOrders(library.orders),
});
function digestAtRecordedDepth(manifest, expectedDigest, calculate) {
  const current = calculate(manifest);
  if (expectedDigest == null || current === expectedDigest) return current;
  const previous = calculate(depthRevisions.undoManifest(manifest));
  return previous === expectedDigest ? previous : current;
}

// Every recorded owner review predates item F, so its four signed vectors are restored first.
const libraryAtTieInApproval = (library, contract) => ({
  ...library,
  manifest: tieInManifestAtApproval(beforePublishedCorrectionManifest(library.manifest), contract),
  orders: tieInOrdersAtApproval(beforePublishedCorrectionOrders(library.orders), contract),
});

// An owner review records every current path, including one naming the guide under review or a
// peer reviewed beside it, so a rebuilt record drops only a path naming a list that review never saw.
export function recordedOwnerManifest(manifest, recordedIds, { candidateId, peerIds = [] }) {
  manifest = beforeInstallmentOwnerManifest(manifest, recordedIds);
  manifest = beforeXmenEraManifest(manifest, recordedIds);
  const lists = manifest.lists.filter((row) => recordedIds.has(row.id) && !peerIds.includes(row.id));
  return {
    ...manifest,
    lists,
    ...(Object.hasOwn(manifest, 'paths')
      ? { paths: pathsWithinLists(manifest.paths, lists, [candidateId, ...peerIds]) } : {}),
  };
}

export async function assertOwnerDeliveryContract(contract, {
  root = fileURLToPath(new URL('../..', import.meta.url)),
  contracts = registeredOwnerContracts,
  peerCount = currentReadingCensus.peers,
  readJson = null,
  readText = null,
} = {}) {
  const text = readText ?? ((name) => readFile(path.join(root, name), 'utf8'));
  const json = readJson ?? (async (name) => JSON.parse(await text(name)));
  if (contract.sourceProvider === CBH_SOURCE_PROVIDER.id) {
    return assertCbhOwnerBaselineContract(contract, { root, text, json, peerCount, contracts });
  }
  const { id } = contract;
  const event = contract.surface === 'modern-timeline';
  const provider = event ? OWNER_EVENT_PROVIDER : (contract.sourceOrigin
    ? { ...OWNER_PROVIDER, sourceOrigin: contract.sourceOrigin }
    : OWNER_PROVIDER);
  const [sourceText, packet, mapping, report, manifest, catalog, markdown] = await Promise.all([
    text(`scripts/data/owner-selections/${id}.json`), json(`scripts/data/owner-packets/${id}.json`),
    json(`scripts/data/owner-mappings/${id}.json`), json(`scripts/data/owner-overlaps/${id}.json`),
    json('src/data/curated-lists.json'), json('src/data/catalog.json'),
    text(`src/data/orders/${id}.md`).then((value) => tieInChecklistAtApproval(id, value, contract)),
  ]);
  const source = JSON.parse(sourceText);
  const publishedPayload = await json(`src/data/${packet.proposedManifest.out}`);
  const currentPayload = tieInPayloadAtApproval(publishedPayload, contract);
  const currentCatalog = catalog.lists.find((row) => row.id === id);
  sourceCreditRevisions.assertLatest(currentPayload, packet.proposedManifest.out);
  sourceCreditRevisions.assertLatest(currentCatalog, packet.proposedManifest.out);
  const payload = descriptionRevisions.undoEntry(sourceCreditRevisions.undo(currentPayload, packet.proposedManifest.out));
  const expectedIds = contract.rows.map((row) => row[1]);
  const expectedPositions = contract.rows.map((row) => row[0]);
  const expectedGroups = contract.rows.map((row) => row[3] == null ? null : contract.groups[row[3]]);
  // Fresh Windows checkouts convert generated LF source JSON to CRLF without changing its approved content.
  assert.equal(hash(sourceText.replace(/\r\n/g, '\n')), contract.sourceSha256);
  assert.equal(packet.sourceContentSha256, contract.sourceSha256);
  assert.equal(
    packet.sourceIssueBearingBlocksSha256,
    contract.sourceIssueBearingBlocksSha256 ?? digestCanonicalJson(source.rows),
  );
  assert.deepEqual(sourceCountsForPacket(packet), contract.sourceCounts);
  assertMappingMatchesPacketOccurrences(packet, mapping);
  assert.deepEqual(mapping.rows.map((row) => row.selectedIssueId), expectedIds);
  assert.deepEqual(mapping.rows.map((row) => row.sourcePosition), expectedPositions);
  assert.equal(mapping.relationshipReview.proposalDigest, contract.proposalDigest);
  assert.equal(mapping.relationshipReview.approvalDigest, contract.approvalDigest);
  const parsed = parseChecklist(markdown);
  assert.deepEqual(parsed.unresolved, []);
  assert.deepEqual(parsed.entries.map((row) => row.issueId), expectedIds);
  assert.deepEqual(parsed.entries.map((row) => Number(row.sourceKey)), expectedPositions);
  assert.deepEqual(parsed.entries.map((row) => row.section), expectedGroups);
  assert.deepEqual(parsed.entries.map((row) => row.identityEvidenceKind ?? null),
    mapping.rows.map((row) => row.identityEvidenceKind ?? null));
  assert.deepEqual(payload.items.map((row) => row.issueId), expectedIds);
  assert.deepEqual(payload.items.map((row) => row.collectedIn ?? null), expectedGroups);
  assert.deepEqual(payload.items.map((row) => row.title), contract.rows.map((row) => row[2]));
  assert.deepEqual([payload.count, payload.placeholders, payload.unresolved], [expectedIds.length, 0, []]);
  assert.ok(payload.items.every((row) => row.description === null && !row.placeholder));
  for (const [index, item] of payload.items.entries()) {
    const row = mapping.rows[index];
    if (Object.hasOwn(row, 'externalMetadataSupplement')) {
      assert.equal(row.identityEvidenceKind, 'owner-confirmed-identity',
        'Only an owner-confirmed identity may carry an external metadata supplement.');
    }
    if (row.identityEvidenceKind === 'owner-confirmed-identity') {
      assert.equal(item.detailsRefused, true);
      assert.equal(item.identityEvidenceKind, 'owner-confirmed-identity');
      assert.equal(item.url, row.marvelIssueUrl);
      assert.equal(item.seriesId, null);
      assert.equal(item.seriesName, null);
      assert.equal(item.mu, null);
      assert.equal(item.digitalId, null);
      assert.equal(item.description, null);
      assert.equal(mapping.candidateMetadata.some((candidate) => candidate.id === item.issueId), false);
      if (Object.hasOwn(row, 'externalMetadataSupplement')) {
        // The owner approved outside details for this comic; every one must match the recorded
        // supplement exactly and the cover must stay an address on the pinned host.
        const { fields } = validateOwnerExternalSupplement(row);
        assert.equal(item.metadataSourceKind, supplementItemKind(row));
        assert.deepEqual(item.cover, fields.cover ?? null);
        assert.equal(item.onSale, fields.onSale ?? null);
        assert.equal(item.pageCount, fields.pageCount ?? null);
        assert.deepEqual(item.creators, fields.creators ?? []);
        if (item.cover) assert.ok(allowedCoverUrl(item.cover.path), 'A supplemented cover must be on the pinned host.');
        continue;
      }
      assert.equal(Object.hasOwn(item, 'metadataSourceKind'), false);
      assert.equal(item.onSale, null);
      assert.equal(item.cover, null);
      assert.equal(item.pageCount, null);
      assert.deepEqual(item.creators, []);
      continue;
    }
    assert.equal(Object.hasOwn(item, 'metadataSourceKind'), false);
    assert.ok(!item.detailsRefused);
    const metadata = mapping.candidateMetadata.find((row) => row.id === item.issueId)?.providerProjection;
    assert.ok(metadata, 'Every published original needs its approved metadata projection.');
    assert.equal(item.digitalId, metadata.digitalId);
    assert.equal(item.seriesId, metadata.seriesId);
    assert.equal(item.onSale, metadata.onSaleDate);
    assert.equal(item.mu, metadata.unlimitedDate);
    assert.equal(item.pageCount, metadata.pageCount);
    assert.deepEqual(item.cover, normalizeCover(metadata.cover));
    assert.deepEqual(item.creators, (metadata.creators ?? [])
      .filter((credit) => /writer|penciler|artist/i.test(credit.role))
      .map(({ name, role }) => ({ name, role })));
  }
  assert.equal(payload.description === contract.description
    ? payload.description : beforeMcuEditorialEntry(payload).description, contract.description);
  assert.equal(payload.sourceOrigin, contract.sourceOrigin ?? provider.sourceOrigin);
  assert.equal(payload.sourceLicense, null);
  assert.equal(payload.source, contract.sourceUrl);
  if (event) {
    const entry = manifest.lists.find((row) => row.id === id);
    assert.equal(entry.type, 'event');
    assert.equal(entry.timeline, contract.timeline);
    assert.equal(payload.sourceSection, contract.sourceSection);
    assert.deepEqual(source.rows.map((row) => row.annotation), contract.annotations);
  }
  const approvalManifest = tieInManifestAtApproval(manifest, contract);
  const currentEntry = withoutDiscoveryTags(descriptionRevisions.undoEntry(
    approvalManifest.lists.find((row) => row.id === id),
  ));
  assert.deepEqual(currentEntry.description === packet.proposedManifest.description
    ? currentEntry : beforeMcuEditorialEntry(currentEntry), packet.proposedManifest);
  assert.equal(catalog.lists.filter((row) => row.id === id).length, 1);
  assert.equal(sourceCreditRevisions.undo(currentCatalog, packet.proposedManifest.out).source, contract.sourceUrl);
  assert.equal(
    catalog.lists.find((row) => row.id === id).ownerConfirmedIdentityCount ?? 0,
    mapping.rows.filter((row) => row.identityEvidenceKind === 'owner-confirmed-identity').length,
  );
  assert.equal(
    catalog.lists.find((row) => row.id === id).ownerSupplementedCount ?? 0,
    mapping.rows.filter((row) => Object.hasOwn(row, 'externalMetadataSupplement')).length,
  );
  assert.equal(
    catalog.lists.find((row) => row.id === id).ownerGcdSupplementedCount ?? 0,
    mapping.rows.filter((row) => Object.hasOwn(row, 'externalMetadataSupplement')
      && supplementItemKind(row) === OWNER_GCD_SUPPLEMENT).length,
  );

  const library = libraryAtTieInApproval(beforeVenomChapters(await loadCurrentOwnerLibrary(id, { root })), contract);
  const current = buildComparisonReport({ candidateIds: expectedIds, orders: library.orders });
  const recordedIds = new Set(report.comparisons.map((row) => row.orderId));
  const peerIds = contract.peerIds ?? [];
  assert.equal(new Set(peerIds).size, peerIds.length);
  assert.ok(!peerIds.includes(id));
  assert.deepEqual(Object.keys(report.peerDigests).sort(), [...peerIds].sort());
  const peerMappings = await Promise.all(peerIds.map(async (peerId) => {
    assert.ok(contracts.some((entry) => entry.id === peerId), 'Selected peers require independent registered contracts.');
    let peer = await json(`scripts/data/owner-mappings/${peerId}.json`);
    assert.equal(peer.id, peerId);
    if (identityRevisions.guides.some((entry) => entry.id === peerId)
      && peer.mappingDigest !== report.peerDigests[peerId]) {
      peer = beforeIdentityJson(`scripts/data/owner-mappings/${peerId}.json`);
      assert.equal(peer.mappingDigest, report.peerDigests[peerId]);
    }
    return peer;
  }));
  const reviewedManifest = recordedOwnerManifest(library.manifest, recordedIds, { candidateId: id, peerIds });
  const reviewedOrders = withRetiredOrders(library.orders.filter((row) =>
    recordedIds.has(row.orderId) && !peerIds.includes(row.orderId)), recordedIds);
  const vectorsFor = (orders) => orders.map((row) => ({ id: row.orderId, issueIds: row.issueIds.map(String) }));
  const reviewedLibrary = (manifest, orders) => {
    const at = wolverineLibraryAtReview(manifest, orders, report.libraryDigest);
    const matchedManifest = descriptionManifestAtReview(at.manifest, vectorsFor(at.orders), report.libraryDigest);
    return { at, matchedManifest };
  };
  // Every review recorded before Team-Up #9 joined the Intro saw the 121-comic Intro. Today's Intro
  // is used only when the report's own digest names it, as a review made after the change would.
  const beforeIntro = (manifest, orders) => [
    { ...manifest, lists: manifest.lists.map(beforeUltimateIntroEntry) },
    orders.map((row) => (row.orderId === 'ultimate-marvel-intro'
      ? { ...row, issueIds: beforeUltimateIntroIssueIds(row.issueIds) } : row)),
  ];
  // A review signed before the owner's seven Deadpool additions matched its description layer
  // against the sealed 38-row guide, so the additions are removed before that layer is matched, and
  // only a candidate that restores the review's own digest is kept.
  const withoutDeadpoolAdditions = (manifest, orders) => [
    beforeDeadpoolAdditionsManifest(manifest), beforeDeadpoolAdditionsOrders(orders),
  ];
  const candidates = [
    [reviewedManifest, reviewedOrders],
    withoutDeadpoolAdditions(reviewedManifest, reviewedOrders),
    beforeIntro(reviewedManifest, reviewedOrders),
    withoutDeadpoolAdditions(...beforeIntro(reviewedManifest, reviewedOrders)),
  ];
  let review = null;
  for (const [manifest, orders] of candidates) {
    review = reviewedLibrary(manifest, orders);
    if (review.matchedManifest) break;
  }
  if (!review.matchedManifest) review = reviewedLibrary(...candidates[2]);
  const wolverineLibrary = review.at;
  const { manifest: liveRecordedManifest, orders: liveRecordedOrders } = wolverineLibrary;
  const expandedReview = Boolean(review.matchedManifest);
  const recordedOrders = expandedReview ? liveRecordedOrders : beforeAmazingSpiderManSupplementOrders(liveRecordedOrders);
  const recordedManifest = review.matchedManifest
    ?? descriptionRevisions.undoManifest(beforeAmazingSpiderManSupplementManifest(liveRecordedManifest));
  const digestLibrary = contract.libraryDigest == null
    ? historicalSpiderManSelectionLibraryDigest
    : (manifest, orders) => digestAtRecordedDepth(manifest, contract.libraryDigest,
      (candidate) => recordedEditorialDigest(candidate, orders));
  const identityUpdate = identityRevisions.guides.some((entry) => entry.id === id);
  const cutoff = identityUpdate ? mapping.relationshipReview.reviewedAt : '';
  const libraryDigestOf = (atManifest, atOrders) => {
    const recordedVectors = vectorsFor(atOrders);
    const identityManifest = {
      ...atManifest, lists: atManifest.lists.map((entry) => beforeIdentityEntry(entry, cutoff)),
    };
    const identityVectors = beforeIdentityOrders(recordedVectors, cutoff);
    const recordedCurrentDigest = expandedReview ? null : digestAtRecordedDepth(identityManifest, contract.libraryDigest,
      (candidate) => libraryDigestFor(candidate, identityVectors));
    // A guide reviewed after every recorded identity and editorial revision saw today's library as it
    // stood, so its recorded subset needs no historical reconstruction. Only its own stated digest can
    // select this, and the digest must still match.
    const plainRecordedDigest = expandedReview ? null : digestAtRecordedDepth(atManifest, contract.libraryDigest,
      (candidate) => libraryDigestFor(candidate, recordedVectors));
    return expandedReview ? report.libraryDigest : registeredOwnerBaselineRows.has(id)
      ? report.libraryDigest
      : (contract.libraryDigest === recordedCurrentDigest
        ? recordedCurrentDigest
        : (contract.libraryDigest != null && contract.libraryDigest === plainRecordedDigest
          ? plainRecordedDigest : digestLibrary(atManifest, recordedVectors, { presentIds: [id, ...peerIds] })));
  };
  let currentLibraryDigest = libraryDigestOf(recordedManifest, recordedOrders);
  // A review signed before the owner's seven Deadpool additions saw the sealed 38-row guide, so the
  // additions are removed only when that, and nothing else, restores the review's own digest.
  if (contract.libraryDigest != null && currentLibraryDigest !== contract.libraryDigest) {
    const priorDigest = libraryDigestOf(beforeDeadpoolAdditionsManifest(recordedManifest),
      beforeDeadpoolAdditionsOrders(recordedOrders));
    if (priorDigest === contract.libraryDigest) currentLibraryDigest = priorDigest;
  }
  if (contract.libraryDigest != null) assert.equal(currentLibraryDigest, contract.libraryDigest);
  const currentComparisonOrders = withRetiredOrders(
    library.orders.filter((row) => recordedIds.has(row.orderId)), recordedIds,
  );
  const comparisonOrders = wolverineLibrary.projectOrders(currentComparisonOrders);
  assert.deepEqual(buildComparisonReport({
    candidateIds: expectedIds,
    orders: expandedReview ? comparisonOrders : beforeAmazingSpiderManSupplementOrders(comparisonOrders),
  }).comparisons, report.comparisons);
  assert.equal(current.comparisonCount, peerCount);
  assertApprovedRelationshipReview({
    packet, mapping, report, currentLibraryDigest,
    peerMappings,
    expectedOrderIds: [...recordedOrders.map((row) => row.orderId), ...peerIds], packetValidation: { provider },
  });
  for (const later of (registeredOwnerBaselineRows.has(id)
    ? [] : current.comparisons.filter((row) => !recordedIds.has(row.orderId)))) {
    await assertRegisteredLaterPeer(id, later, {
      contracts, json, candidateIds: expectedIds,
      currentCandidateIds: publishedPayload.items.map(({ issueId }) => issueId),
    });
  }
}

// Later publications cannot change an earlier guide's frozen report. Check their new relationships
// against the later source's approval, including the parent approval for a derived bridge part,
// except for curated additions whose roster and counts are registered separately.
async function assertRegisteredLaterPeer(id, later, { contracts, json, candidateIds, currentCandidateIds }) {
  if (await assertInstallmentLaterPeer(id, later, { json, candidateIds, currentCandidateIds })) return;
  if (registeredCuratedGuides.some((entry) => entry.id === later.orderId)) return;
  if (assertXmenEraLaterPeer(id, later)) return;
  const laterContract = contracts.find((entry) => entry.id === later.orderId);
  assert.ok(laterContract, `${later.orderId}: unregistered later peers require a new bounded relationship review.`);
  const laterReport = await json(`scripts/data/owner-overlaps/${later.orderId}.json`);
  const laterMapping = await json(`scripts/data/owner-mappings/${later.orderId}.json`);
  validateMappingDigest(laterMapping);
  validateReportDigest(laterReport);
  validateApprovalDigest(laterMapping.relationshipReview, later.orderId);
  assert.equal(laterMapping.reviewStatus, 'approved');
  assert.equal(laterMapping.relationshipReview.approvalDigest, laterContract.approvalDigest);
  assert.equal(laterMapping.relationshipReview.reportDigest, laterReport.reportDigest);
  const reciprocal = laterReport.comparisons.find((row) => row.orderId === id);
  const authority = laterMapping.relationshipReview.dispositions.find((row) => row.orderId === id);
  assert.ok(reciprocal, 'New owner authority must include the complete earlier library.');
  assert.ok(authority, 'New owner authority needs an explicit reciprocal disposition.');
  assert.equal(authority.decision, 'approved');
  assert.equal(authority.relationship, reciprocal.relationship);
  assert.equal(authority.sharedCount, reciprocal.sharedCount);
  assert.deepEqual(authority.sharedIds, reciprocal.sharedIds);
  if (later.relationship !== 'none') {
    assert.ok(['human', 'stronger-model'].includes(authority.authorityType));
  }
  const inverse = { none: 'none', partial: 'partial', 'candidate-subset': 'existing-subset', 'existing-subset': 'candidate-subset' };
  assert.equal(later.relationship, inverse[reciprocal.relationship]);
  assert.equal(later.sharedCount, reciprocal.sharedCount);
  assert.deepEqual([...later.sharedIds].sort(), [...reciprocal.sharedIds].sort());
}

async function assertCbhOwnerBaselineContract(contract, { root, text, json, peerCount, contracts }) {
  const { id } = contract;
  const [sourceText, packet, mapping, report, markdown, manifest, catalog] = await Promise.all([
    text(`scripts/data/owner-selections/${id}.json`),
    json(`scripts/data/owner-packets/${id}.json`),
    json(`scripts/data/owner-mappings/${id}.json`),
    json(`scripts/data/owner-overlaps/${id}.json`),
    text(`src/data/orders/${id}.md`).then((value) => tieInChecklistAtApproval(id,
      beforePublishedCorrectionText(`src/data/orders/${id}.md`, value), contract)),
    json('src/data/curated-lists.json'), json('src/data/catalog.json'),
  ]);
  const payloadFile = `src/data/${packet.proposedManifest.out}`;
  const payload = await json(payloadFile);
  // The captured baseline predates item F, so only its signed result is mapped back for that check.
  const baselinePayload = JSON.parse(beforePublishedCorrectionText(payloadFile, JSON.stringify(payload)));
  // Emperor Doom later filled Namor's position 369 in the CBH files, after this baseline's approval.
  const publishedJson = async (file) => JSON.parse(beforePublishedCorrectionText(file, await text(file)));
  const originalPacket = await publishedJson(`scripts/data/cbh-packets/${id}.json`);
  const originalMapping = await publishedJson(`scripts/data/cbh-mappings/${id}.json`);
  assert.deepEqual(packet.sourceReview, originalPacket.sourceReview);
  const identities = mapping.rows.filter((row) => row.identityEvidenceKind === 'owner-confirmed-identity');
  const identityPositions = new Set(identities.map((row) => row.sourcePosition));
  assert.deepEqual(mapping.rows.filter((row) => !identityPositions.has(row.sourcePosition)), originalMapping.rows);
  assert.ok(identities.every((row) => originalPacket.sourceGaps.some((gap) =>
    gap.sourcePosition === row.sourcePosition)));
  assert.deepEqual(packet.sourceGaps, originalPacket.sourceGaps.filter((gap) =>
    !identityPositions.has(gap.sourcePosition)));
  assert.equal(mapping.reviewStatus, 'approved');
  assert.equal(hash(sourceText.replace(/\r\n/g, '\n')), contract.sourceSha256);
  assert.equal(packet.sourceContentSha256, originalPacket.sourceContentSha256);
  assert.equal(packet.sourceIssueBearingBlocksSha256, contract.sourceIssueBearingBlocksSha256);
  assert.deepEqual(sourceCountsForPacket(packet), contract.sourceCounts);
  assertMappingMatchesPacketOccurrences(packet, mapping);
  assertCbhBaselinePayload(contract, mapping, baselinePayload, markdown);
  assert.equal(descriptionRevisions.undoEntry(payload).description, contract.description);
  assert.equal(payload.sourceOrigin, contract.sourceOrigin);
  assert.equal(contract.sourceOrigin, CBH_SOURCE_PROVIDER.sourceOrigin);
  const approvalManifest = tieInManifestAtApproval(beforePublishedCorrectionManifest(manifest), contract);
  const approvalEntry = withoutDiscoveryTags(descriptionRevisions.undoEntry(
    approvalManifest.lists.find((entry) => entry.id === id),
  ));
  assert.deepEqual(approvalEntry, packet.proposedManifest);
  assert.equal(catalog.lists.filter((entry) => entry.id === id).length, 1);
  for (const [file, digest] of Object.entries(contract.cbhBaseline.files)) {
    assert.equal(hash(beforeIdentityText(file, contract.cbhBaseline.sourceCommit).replace(/\r\n/g, '\n')), digest, file);
  }
  const library = libraryAtTieInApproval(beforeVenomChapters(await loadCurrentOwnerLibrary(id, { root })), contract);
  const publication = identityRevisions.guides.filter((revision) =>
    revision.id === id && revision.placeholderReplacement).at(-1);
  if (publication) assert.equal(mapping.relationshipReview.reviewedAt, publication.generatedAt);
  const allOrders = beforeIdentityOrders(library.orders, '',
    identityRevisions.guides.filter((revision) => revision.placeholderReplacement
      && revision.publicationOrder > (publication?.publicationOrder ?? 0)));
  // The recorded report covers the library this guide was reviewed against. Anything published
  // since is held to the same registered-later-peer rule as an ordinary owner guide.
  const recordedIds = new Set(report.comparisons.map((entry) => entry.orderId));
  const { manifest: liveRecordedManifest, orders: liveRecordedOrders } = wolverineLibraryAtReview(
    recordedOwnerManifest(library.manifest, recordedIds, { candidateId: id }),
    withRetiredOrders(allOrders.filter((entry) => recordedIds.has(entry.orderId)), recordedIds),
    report.libraryDigest,
  );
  const liveVectors = liveRecordedOrders.map((entry) => ({ id: entry.orderId, issueIds: entry.issueIds.map(String) }));
  const matchedManifest = descriptionManifestAtReview(liveRecordedManifest, liveVectors, report.libraryDigest);
  const expandedReview = Boolean(matchedManifest);
  let orders = expandedReview ? liveRecordedOrders : beforeAmazingSpiderManSupplementOrders(liveRecordedOrders);
  const recordedManifest = matchedManifest
    ?? descriptionRevisions.undoManifest(beforeAmazingSpiderManSupplementManifest(liveRecordedManifest));
  const libraryDigestAtReview = (manifest, peerOrders) => {
    const vectors = peerOrders.map((entry) => ({ id: entry.orderId, issueIds: entry.issueIds.map(String) }));
    return digestAtRecordedDepth(manifest, report.libraryDigest,
      (candidate) => libraryDigestFor(candidate, vectors));
  };
  let libraryDigest = libraryDigestAtReview(recordedManifest, orders);
  if (libraryDigest !== report.libraryDigest) {
    const beforeAdditions = beforeDeadpoolAdditionsOrders(orders);
    const priorDigest = libraryDigestAtReview(beforeDeadpoolAdditionsManifest(recordedManifest), beforeAdditions);
    if (priorDigest === report.libraryDigest) {
      libraryDigest = priorDigest;
      orders = beforeAdditions;
    }
  }
  const current = {
    candidateId: id, packetDigest: mapping.packetDigest, mappingDigest: mapping.mappingDigest,
    libraryDigest, peerDigests: {}, sourceCounts: sourceCountsForPacket(mapping),
    ...buildComparisonReport({ candidateIds: mapping.rows.map((row) => row.selectedIssueId), orders }),
  };
  current.reportDigest = reportDigestFor(current);
  assert.deepEqual(current, report);
  const full = buildComparisonReport({ candidateIds: mapping.rows.map((row) => row.selectedIssueId), orders: allOrders });
  assert.equal(full.comparisonCount, peerCount);
  for (const later of full.comparisons.filter((entry) => !recordedIds.has(entry.orderId))) {
    await assertRegisteredLaterPeer(id, later, {
      contracts, json, candidateIds: mapping.rows.map((row) => row.selectedIssueId),
      currentCandidateIds: payload.items.map(({ issueId }) => issueId),
    });
  }
  assert.equal(contract.proposalDigest, mapping.relationshipReview.proposalDigest);
  assert.equal(contract.approvalDigest, mapping.relationshipReview.approvalDigest);
  assertApprovedRelationshipReview({
    packet, mapping, report, currentLibraryDigest: current.libraryDigest,
    expectedOrderIds: current.comparisons.map((entry) => entry.orderId),
    packetValidation: { provider: CBH_SOURCE_PROVIDER },
  });
}
