import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { authorPacket } from '../scripts/author-cbh-packet.mjs';
import { issueIdsFromValue } from '../scripts/lib/cbh-overlap.mjs';
import { selectPreparationGuides } from '../scripts/prepare-cbh-batch.mjs';
import { buildReportForMapping } from '../scripts/report-order-overlap.mjs';
import {
  approvalDigestFor,
  assertMappingMatchesPacketOccurrences,
  gapEvidenceDigestFor,
  mappingDigestFor,
  packetDigestFor,
  reportDigestFor,
  sourceOccurrenceCountFor,
  sourcePositionsForPacket,
  validateFrozenPacket,
  validateInventoryState,
  validatePacketProposal,
} from '../scripts/lib/cbh-inventory.mjs';

const PAGE = 'https://www.comicbookherald.com/future-bridge/';

function row(title, number, issueId) {
  return {
    sourceIssueReference: `${title} #${number}`,
    sourceRangeReference: null,
    normalizedSeriesTitle: title,
    seriesYear: 2007,
    issueNumber: String(number),
    seriesId: 900,
    candidateIssueId: issueId,
    manualSeriesSelectionApproved: false,
    selectionNote: null,
  };
}

// A whole bridge page of five comics whose positions 2 to 3 were already shipped as a split.
function bridgePacket() {
  const packet = {
    schemaVersion: 1,
    id: 'future-bridge',
    inventoryId: 'future-bridge',
    sourceUrl: PAGE,
    sourceRetrievedAt: '2026-08-22',
    sourceBoundary: 'The whole page in source order.',
    excludedSourceReferences: [],
    expectedCount: 5,
    proposedManifest: {
      id: 'future-bridge',
      name: 'Future Bridge',
      description: 'A frozen five-issue bridge.',
      type: 'event',
      depth: 'complete',
      beginner: false,
      group: null,
      groupName: null,
      variant: null,
      sourceFile: 'future-bridge.md',
      sourcePage: PAGE,
      sourceOrigin: "Compiled for this project from Comic Book Herald's guide",
      sourceLicense: null,
      out: 'future_bridge.json',
      characters: ['Tester'],
      keywords: ['Future Bridge'],
      expect: 5,
      timeline: 2007,
      coverIssueId: 9001,
    },
    insertionAnchor: { beforeId: 'chronology-anchor' },
    sourceReview: {
      authorityType: 'human',
      authorityIdentity: 'source-owner',
      rationale: 'The visible boundary and chronology were reviewed.',
      reviewedAt: '2026-08-22T12:00:00Z',
    },
    rows: [
      row('Lead In', 1, 9001),
      row('Quiet War', 1, 9002),
      row('Quiet War', 2, 9003),
      row('Lead Out', 1, 9004),
      row('Lead Out', 2, 9005),
    ],
  };
  packet.packetDigest = packetDigestFor(packet);
  return packet;
}

function inventoryRecord() {
  return {
    position: 1,
    id: 'future-bridge',
    title: 'Future Bridge',
    url: PAGE,
    guideType: 'bridge',
    window: 'Q2',
    disposition: 'grouped-variant',
    reason: 'Shipped split: Quiet War',
    sourceRetrievedAt: '2026-08-22',
    overlapIds: [],
    catalogIds: ['quiet-war'],
    deliveryStatus: 'shipped',
  };
}

function childEntry() {
  return { id: 'quiet-war', sourcePage: PAGE, expect: 2 };
}

function childMapping(issueIds = [9002, 9003]) {
  return {
    id: 'quiet-war',
    inventoryId: 'future-bridge',
    sourceUrl: PAGE,
    approvedSourceCount: issueIds.length,
    reviewStatus: 'approved',
    rows: issueIds.map((issueId) => ({ selectedIssueId: issueId, selectedIssueIds: [issueId] })),
  };
}

function validate({
  packet = bridgePacket(),
  record = inventoryRecord(),
  entries = [childEntry()],
  mappings = [childMapping()],
} = {}) {
  return validatePacketProposal(packet, {
    inventoryRecord: record,
    catalogEntries: entries,
    containedChildMappings: mappings,
  });
}

test('a whole page may share its address with a split that is exactly one contiguous block of it', () => {
  assert.doesNotThrow(() => validate());
  assert.throws(() => validate({ mappings: [] }), /Duplicate source URL/);
});

test('the shared address stays a duplicate unless every containment fact holds', () => {
  const cases = [
    ['a different inventory id', { mappings: [{ ...childMapping(), inventoryId: 'other-page' }] }],
    ['a reordered block', { mappings: [childMapping([9003, 9002])] }],
    ['a non-contiguous block', { mappings: [childMapping([9002, 9004])] }],
    ['a block longer than its catalog entry', { mappings: [childMapping([9002, 9003, 9004])] }],
    ['a child the record does not list', { record: { ...inventoryRecord(), catalogIds: [] } }],
    ['an unapproved mapping', { mappings: [{ ...childMapping(), reviewStatus: 'draft' }] }],
    ['a sectioned child', { mappings: [{ ...childMapping(), sourceSection: 'Quiet War' }] }],
  ];
  for (const [label, options] of cases) {
    assert.throws(() => validate(options), /contained child source/, label);
  }
  const sectioned = bridgePacket();
  sectioned.inventoryId = 'parent-page';
  sectioned.packetDigest = packetDigestFor(sectioned);
  assert.throws(
    () => validate({ packet: sectioned, record: { ...inventoryRecord(), id: 'parent-page' } }),
    /contained child source|inventory/i,
  );
});

function parentChildFixture({ withGapAndRepeat = false } = {}) {
  const parentPacket = bridgePacket();
  parentPacket.rows.forEach((entry, index) => {
    entry.sourceGroup = index === 1 || index === 2 ? 'Quiet War' : `Other ${index}`;
  });
  if (withGapAndRepeat) {
    parentPacket.rows = [parentPacket.rows[0], parentPacket.rows[1],
      parentPacket.rows[2], parentPacket.rows[3]];
    parentPacket.rows.forEach((entry, index) => {
      entry.sourcePosition = [1, 2, 5, 6][index];
    });
    parentPacket.expectedCount = 4;
    parentPacket.proposedManifest.expect = 4;
    parentPacket.sourceOccurrenceCount = 6;
    parentPacket.repeatedSourceReferences = [{
      sourcePosition: 3,
      canonicalRow: 2,
      sourceIssueReference: 'Quiet War #1',
      sourceRangeReference: null,
      normalizedSeriesTitle: 'Quiet War',
      seriesYear: 2007,
      issueNumber: '1',
    }];
    const gap = {
      sourcePosition: 4,
      sourceIssueReference: 'Quiet War #3',
      sourceRangeReference: null,
      sourceGroup: 'Quiet War',
      normalizedSeriesTitle: 'Quiet War',
      seriesYear: 2007,
      issueNumber: '3',
      kind: 'published-metadata-gap',
      status: 'open',
      checkedAt: '2026-08-22',
      auditBasis: 'The exact identity is not yet resolved.',
      evidenceSources: [{
        kind: 'tracking-issue',
        url: 'https://example.test/issues/1',
        retrievedAt: '2026-08-22',
      }],
    };
    gap.evidenceDigest = gapEvidenceDigestFor(gap);
    parentPacket.sourceGaps = [gap];
  }
  parentPacket.packetDigest = packetDigestFor(parentPacket);
  const parentPositions = sourcePositionsForPacket(parentPacket);
  const parentMapping = {
    id: parentPacket.id,
    inventoryId: parentPacket.inventoryId,
    packetDigest: parentPacket.packetDigest,
    sourceUrl: PAGE,
    sourceRetrievedAt: parentPacket.sourceRetrievedAt,
    sourceRetrievalStatus: 'retrieved',
    approvedSourceCount: sourceOccurrenceCountFor(parentPacket),
    excludedSourceReferences: [],
    ...(withGapAndRepeat ? {
      sourceOccurrenceCount: parentPacket.sourceOccurrenceCount,
      repeatedSourceReferences: structuredClone(parentPacket.repeatedSourceReferences),
      sourceGaps: structuredClone(parentPacket.sourceGaps),
    } : {}),
    proposedManifest: structuredClone(parentPacket.proposedManifest),
    candidateMetadata: [],
    rows: parentPacket.rows.map((entry, index) => ({
      ...entry,
      sourcePosition: parentPositions[index],
      resolutionStatus: 'exact',
      selectedIssueId: entry.candidateIssueId,
      selectedIssueIds: [entry.candidateIssueId],
    })),
  };
  parentMapping.mappingDigest = mappingDigestFor(parentMapping);
  const parentReport = {
    candidateId: parentPacket.id,
    packetDigest: parentPacket.packetDigest,
    mappingDigest: parentMapping.mappingDigest,
    libraryDigest: 'a'.repeat(64),
    peerDigests: {},
    candidateCount: parentPacket.rows.length,
    comparisonCount: 0,
    comparisons: [],
  };
  parentReport.reportDigest = reportDigestFor(parentReport);
  const review = {
    ...parentPacket.sourceReview,
    reportDigest: parentReport.reportDigest,
    packetDigest: parentPacket.packetDigest,
    mappingDigest: parentMapping.mappingDigest,
    libraryDigest: parentReport.libraryDigest,
    peerDigests: {},
    dispositions: [],
  };
  review.approvalDigest = approvalDigestFor(review);
  Object.assign(parentMapping, {
    reviewStatus: 'approved',
    packetReview: 'Independent fixture review.',
    approvedManifest: structuredClone(parentPacket.proposedManifest),
    relationshipReview: review,
  });

  const positions = withGapAndRepeat ? [2, 3, 4, 5] : [2, 3];
  const parentSource = {
    id: parentPacket.id,
    packetDigest: parentPacket.packetDigest,
    mappingDigest: parentMapping.mappingDigest,
    reportDigest: parentReport.reportDigest,
    approvalDigest: review.approvalDigest,
    sourceGroup: 'Quiet War',
    positions,
  };
  const childPacket = structuredClone(parentPacket);
  childPacket.id = 'quiet-war-focused';
  childPacket.inventoryId = childPacket.id;
  childPacket.sourceSection = 'Quiet War';
  childPacket.parentSource = structuredClone(parentSource);
  childPacket.rows = parentPacket.rows
    .filter((entry) => entry.sourceGroup === parentSource.sourceGroup)
    .map((entry) => ({
      ...entry,
      sourcePosition: positions.indexOf(parentPositions[parentPacket.rows.indexOf(entry)]) + 1,
    }));
  childPacket.expectedCount = childPacket.rows.length;
  Object.assign(childPacket.proposedManifest, {
    id: childPacket.id,
    name: 'Quiet War',
    sourceFile: `${childPacket.id}.md`,
    sourceSection: childPacket.sourceSection,
    out: 'quiet_war_focused.json',
    expect: childPacket.expectedCount,
    coverIssueId: 9002,
  });
  if (withGapAndRepeat) {
    childPacket.sourceOccurrenceCount = positions.length;
    childPacket.repeatedSourceReferences[0].sourcePosition = 2;
    childPacket.repeatedSourceReferences[0].canonicalRow = 1;
    childPacket.sourceGaps[0].sourcePosition = 3;
    childPacket.sourceGaps[0].evidenceDigest = gapEvidenceDigestFor(childPacket.sourceGaps[0]);
  }
  childPacket.packetDigest = packetDigestFor(childPacket);
  const parentRecord = {
    ...inventoryRecord(),
    disposition: 'new-order',
    deliveryStatus: 'ready',
    catalogIds: [],
  };
  const childRecord = {
    ...parentRecord,
    position: 2,
    id: childPacket.id,
    title: 'Quiet War',
    sourceSection: childPacket.sourceSection,
    parentSource: structuredClone(parentSource),
  };
  return {
    childPacket,
    childRecord,
    proof: {
      childPacket,
      parentPacket,
      parentMapping,
      parentReport,
      parentInventoryRecord: parentRecord,
      parentCatalogEntry: structuredClone(parentPacket.proposedManifest),
      parentIssueIds: parentMapping.rows.map((entry) => String(entry.selectedIssueId)),
    },
  };
}

function validateParentChild({ childPacket, childRecord, proof }) {
  return validateFrozenPacket(childPacket, {
    inventoryRecord: childRecord,
    catalogEntries: [proof?.parentCatalogEntry].filter(Boolean),
    parentSourceProof: proof,
  });
}

test('a reviewed full section can share its existing parent page in either inventory order', () => {
  const fixture = parentChildFixture();
  assert.doesNotThrow(() => validateParentChild(fixture));
  const { childRecord, proof } = fixture;
  const proofs = new Map([[childRecord.id, proof]]);
  for (const records of [
    [proof.parentInventoryRecord, childRecord],
    [childRecord, proof.parentInventoryRecord],
  ]) {
    const ordered = records.map((entry, index) => ({ ...entry, position: index + 1 }));
    assert.doesNotThrow(() => validateInventoryState(ordered, { parentSourceProofs: proofs }));
  }
  assert.throws(() => validateParentChild({ ...fixture, proof: null }), /parent.*proof/i);

  const siblingPacket = structuredClone(fixture.childPacket);
  siblingPacket.id = 'other-focused';
  siblingPacket.inventoryId = siblingPacket.id;
  siblingPacket.sourceSection = 'Other 0';
  siblingPacket.parentSource.sourceGroup = siblingPacket.sourceSection;
  siblingPacket.parentSource.positions = [1];
  siblingPacket.rows = [{ ...proof.parentPacket.rows[0], sourcePosition: 1 }];
  siblingPacket.expectedCount = 1;
  Object.assign(siblingPacket.proposedManifest, {
    id: siblingPacket.id,
    sourceFile: `${siblingPacket.id}.md`,
    out: 'other_focused.json',
    sourceSection: siblingPacket.sourceSection,
    expect: 1,
  });
  siblingPacket.packetDigest = packetDigestFor(siblingPacket);
  const siblingRecord = {
    ...childRecord,
    id: siblingPacket.id,
    title: 'Other',
    sourceSection: siblingPacket.sourceSection,
    parentSource: siblingPacket.parentSource,
  };
  const siblings = new Map([
    ...proofs,
    [siblingRecord.id, { ...proof, childPacket: siblingPacket }],
  ]);
  const ordered = [childRecord, siblingRecord, proof.parentInventoryRecord]
    .map((entry, index) => ({ ...entry, position: index + 1 }));
  assert.doesNotThrow(() => validateInventoryState(ordered, { parentSourceProofs: siblings }));
});

test('the exception fails closed for stale proof, an altered group, or another source', () => {
  const fixture = parentChildFixture();
  const cases = [
    ['parent packet', (copy) => { copy.proof.parentPacket.sourceBoundary = 'Changed.'; }],
    ['parent mapping', (copy) => { copy.proof.parentMapping.rows[1].selectedIssueId = 9999; }],
    ['parent report', (copy) => { copy.proof.parentReport.libraryDigest = 'b'.repeat(64); }],
    ['parent approval', (copy) => { copy.proof.parentMapping.relationshipReview.rationale = 'Changed.'; }],
    ['parent entry', (copy) => { copy.proof.parentCatalogEntry.sourcePage = `${PAGE}other/`; }],
    ['parent payload', (copy) => { copy.proof.parentIssueIds[1] = '9999'; }],
    ['omitted position', (copy) => { copy.childPacket.parentSource.positions.pop(); }],
    ['wrong section', (copy) => { copy.childPacket.sourceSection = 'Other 0'; }],
    ['changed row', (copy) => { copy.childPacket.rows[0].candidateIssueId = 9999; }],
  ];
  for (const [label, change] of cases) {
    const copy = structuredClone(fixture);
    change(copy);
    copy.childPacket.packetDigest = packetDigestFor(copy.childPacket);
    assert.throws(() => validateParentChild(copy), undefined, label);
  }
  const subset = structuredClone(fixture);
  subset.childPacket.parentSource.positions.shift();
  subset.childRecord.parentSource = structuredClone(subset.childPacket.parentSource);
  subset.childPacket.rows.shift();
  subset.childPacket.rows[0].sourcePosition = 1;
  subset.childPacket.expectedCount = 1;
  subset.childPacket.proposedManifest.expect = 1;
  subset.childPacket.packetDigest = packetDigestFor(subset.childPacket);
  assert.throws(() => validateParentChild(subset), /complete group/i);

  const reapprovedParent = structuredClone(fixture);
  reapprovedParent.proof.parentMapping.candidateMetadata.push({ id: 9999 });
  reapprovedParent.proof.parentMapping.mappingDigest = mappingDigestFor(reapprovedParent.proof.parentMapping);
  reapprovedParent.proof.parentReport.mappingDigest = reapprovedParent.proof.parentMapping.mappingDigest;
  reapprovedParent.proof.parentReport.reportDigest = reportDigestFor(reapprovedParent.proof.parentReport);
  Object.assign(reapprovedParent.proof.parentMapping.relationshipReview, {
    mappingDigest: reapprovedParent.proof.parentMapping.mappingDigest,
    reportDigest: reapprovedParent.proof.parentReport.reportDigest,
  });
  reapprovedParent.proof.parentMapping.relationshipReview.approvalDigest = approvalDigestFor(
    reapprovedParent.proof.parentMapping.relationshipReview,
  );
  assert.throws(() => validateParentChild(reapprovedParent), /parent source proof/i);

  const { childPacket, childRecord, proof } = fixture;
  const otherWholePage = { ...proof.parentCatalogEntry, id: 'unrelated' };
  assert.throws(() => validateFrozenPacket(childPacket, {
    inventoryRecord: childRecord,
    catalogEntries: [proof.parentCatalogEntry, otherWholePage],
    parentSourceProof: proof,
  }), /Duplicate source URL/);
  const sameSection = { ...otherWholePage, sourceSection: childPacket.sourceSection };
  assert.throws(() => validateFrozenPacket(childPacket, {
    inventoryRecord: childRecord,
    catalogEntries: [proof.parentCatalogEntry, sameSection],
    parentSourceProof: proof,
  }), /Duplicate source page and section/);
});

test('section positions retain gaps and repeats with their original evidence and target', () => {
  const fixture = parentChildFixture({ withGapAndRepeat: true });
  assert.doesNotThrow(() => validateParentChild(fixture));
  const changedGap = structuredClone(fixture);
  changedGap.childPacket.sourceGaps[0].auditBasis = 'Different evidence.';
  changedGap.childPacket.sourceGaps[0].evidenceDigest = gapEvidenceDigestFor(
    changedGap.childPacket.sourceGaps[0],
  );
  changedGap.childPacket.packetDigest = packetDigestFor(changedGap.childPacket);
  assert.throws(() => validateParentChild(changedGap), /gap.*differs/i);

  const omittedRepeat = structuredClone(fixture);
  delete omittedRepeat.childPacket.repeatedSourceReferences;
  omittedRepeat.childPacket.sourceOccurrenceCount = 3;
  omittedRepeat.childPacket.rows[1].sourcePosition = 3;
  omittedRepeat.childPacket.sourceGaps[0].sourcePosition = 2;
  omittedRepeat.childPacket.sourceGaps[0].evidenceDigest = gapEvidenceDigestFor(
    omittedRepeat.childPacket.sourceGaps[0],
  );
  omittedRepeat.childPacket.packetDigest = packetDigestFor(omittedRepeat.childPacket);
  assert.throws(() => validateParentChild(omittedRepeat), /position|occurrence/i);
});

test('the child mapping binds its parent evidence in the normal digest contract', () => {
  const fixture = parentChildFixture();
  const mapping = structuredClone(fixture.proof.parentMapping);
  mapping.id = fixture.childPacket.id;
  mapping.parentSource = structuredClone(fixture.childPacket.parentSource);
  mapping.packetDigest = fixture.childPacket.packetDigest;
  mapping.approvedSourceCount = 2;
  mapping.rows = mapping.rows.slice(1, 3).map((entry, index) => ({
    ...entry, sourcePosition: index + 1,
  }));
  mapping.mappingDigest = mappingDigestFor(mapping);
  assert.doesNotThrow(() => assertMappingMatchesPacketOccurrences(fixture.childPacket, mapping));
  const previousDigest = mapping.mappingDigest;
  mapping.parentSource.positions[0] = 1;
  assert.notEqual(mappingDigestFor(mapping), previousDigest);
  assert.throws(() => assertMappingMatchesPacketOccurrences(fixture.childPacket, mapping), /parent/i);
});

test('the published 1980s overview proves its complete Wolverine section', async () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const parentId = 'the-55-best-marvel-comics-of-the-1980s';
  const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));
  const [parentPacket, parentMapping, parentReport, records, manifest] = await Promise.all([
    readJson(path.join(root, 'scripts', 'data', 'cbh-packets', `${parentId}.json`)),
    readJson(path.join(root, 'scripts', 'data', 'cbh-mappings', `${parentId}.json`)),
    readJson(path.join(root, 'scripts', 'data', 'cbh-overlaps', `${parentId}.json`)),
    readJson(path.join(root, 'scripts', 'data', 'cbh-supplemental-inventory.json')),
    readJson(path.join(root, 'src', 'data', 'curated-lists.json')),
  ]);
  const parentCatalogEntry = manifest.lists.find((entry) => entry.id === parentId);
  const parentPayload = await readJson(path.join(root, 'src', 'data', parentCatalogEntry.out));
  const positions = [98, 99, 100, 101];
  const parentSource = {
    id: parentId,
    packetDigest: parentPacket.packetDigest,
    mappingDigest: parentMapping.mappingDigest,
    reportDigest: parentReport.reportDigest,
    approvalDigest: parentMapping.relationshipReview.approvalDigest,
    sourceGroup: '21) Wolverine',
    positions,
  };
  const childPacket = {
    schemaVersion: 1,
    id: 'fixture-wolverine-1982',
    inventoryId: 'fixture-wolverine-1982',
    sourceUrl: parentPacket.sourceUrl,
    sourceSection: parentSource.sourceGroup,
    parentSource,
    sourceRetrievedAt: parentPacket.sourceRetrievedAt,
    sourceBoundary: 'The complete Wolverine section of the reviewed overview.',
    excludedSourceReferences: [],
    expectedCount: positions.length,
    proposedManifest: {
      ...parentPacket.proposedManifest,
      id: 'fixture-wolverine-1982',
      name: 'Wolverine (1982)',
      sourceFile: 'fixture-wolverine-1982.md',
      sourceSection: parentSource.sourceGroup,
      out: 'fixture_wolverine_1982.json',
      expect: positions.length,
      coverIssueId: 12168,
    },
    insertionAnchor: parentPacket.insertionAnchor,
    sourceReview: parentPacket.sourceReview,
    rows: positions.map((position, index) => ({
      ...parentPacket.rows.find((entry) => entry.sourcePosition === position),
      sourcePosition: index + 1,
    })),
  };
  childPacket.packetDigest = packetDigestFor(childPacket);
  const parentInventoryRecord = records.find((entry) => entry.id === parentId);
  const childRecord = {
    ...parentInventoryRecord,
    id: childPacket.id,
    title: childPacket.proposedManifest.name,
    sourceSection: childPacket.sourceSection,
    parentSource,
  };
  assert.deepEqual(childPacket.rows.map((entry) => entry.candidateIssueId), [
    12168, 12169, 12170, 12171,
  ]);
  assert.doesNotThrow(() => validateParentChild({
    childPacket,
    childRecord,
    proof: {
      parentPacket,
      parentMapping,
      parentReport,
      parentInventoryRecord,
      parentCatalogEntry,
      parentIssueIds: issueIdsFromValue(parentPayload).map(String),
    },
  }));
});

test('preparation and authoring require the same pinned parent proof and a fresh child review', async (t) => {
  const fixture = parentChildFixture();
  const { childPacket, childRecord, proof } = fixture;
  const tmp = await mkdtemp(path.join(tmpdir(), 'parent-child-cbh-'));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const options = {
    publicationRoot: tmp,
    payloadDir: tmp,
    manifestFile: path.join(tmp, 'manifest.json'),
    mappingsDir: path.join(tmp, 'mappings'),
    packetsDir: path.join(tmp, 'packets'),
    overlapsDir: path.join(tmp, 'reports'),
    ordersDir: path.join(tmp, 'orders'),
    inventoryPaths: [path.join(tmp, 'inventory.json')],
    includeLater: true,
  };
  await Promise.all(['mappingsDir', 'packetsDir', 'overlapsDir'].map((key) => mkdir(options[key])));
  const file = (directory, id) => path.join(options[directory], `${id}.json`);
  const put = (target, value) => writeFile(target, JSON.stringify(value), 'utf8');
  const anchor = {
    ...proof.parentCatalogEntry,
    id: 'chronology-anchor',
    name: 'Chronology Anchor',
    sourcePage: 'https://www.comicbookherald.com/chronology-anchor/',
    sourceFile: 'chronology-anchor.md',
    out: 'chronology_anchor.json',
    coverIssueId: 9990,
    expect: 1,
  };
  const before = { lists: [proof.parentCatalogEntry, anchor] };
  const payload = (ids) => ({ items: ids.map((issueId) => ({ issueId })) });
  const mapping = {
    id: childPacket.id,
    inventoryId: childPacket.inventoryId,
    packetDigest: childPacket.packetDigest,
    sourceUrl: childPacket.sourceUrl,
    sourceSection: childPacket.sourceSection,
    parentSource: structuredClone(childPacket.parentSource),
    sourceRetrievedAt: childPacket.sourceRetrievedAt,
    sourceRetrievalStatus: 'retrieved',
    approvedSourceCount: childPacket.rows.length,
    excludedSourceReferences: [],
    proposedManifest: structuredClone(childPacket.proposedManifest),
    candidateMetadata: [],
    rows: childPacket.rows.map((entry, index) => ({
      ...entry,
      sourcePosition: index + 1,
      resolutionStatus: 'exact',
      selectedIssueId: entry.candidateIssueId,
      selectedIssueIds: [entry.candidateIssueId],
      marvelIssueUrl: `https://www.marvel.com/comics/issue/${entry.candidateIssueId}/quiet_war`,
      resolvedIssueTitle: `${entry.normalizedSeriesTitle} (${entry.seriesYear}) #${entry.issueNumber}`,
    })),
  };
  mapping.mappingDigest = mappingDigestFor(mapping);
  const parentPacketPath = file('packetsDir', proof.parentPacket.id);
  const parentMappingPath = file('mappingsDir', proof.parentPacket.id);
  const parentReportPath = file('overlapsDir', proof.parentPacket.id);
  const childPacketPath = file('packetsDir', childPacket.id);
  const childMappingPath = file('mappingsDir', childPacket.id);
  const childReportPath = file('overlapsDir', childPacket.id);
  const parentPayloadPath = path.join(tmp, proof.parentCatalogEntry.out);
  await Promise.all([
    put(options.manifestFile, before),
    put(options.inventoryPaths[0], [proof.parentInventoryRecord, childRecord]),
    put(parentPayloadPath, payload(proof.parentIssueIds)),
    put(path.join(tmp, anchor.out), payload([9990])),
    put(parentPacketPath, proof.parentPacket),
    put(parentMappingPath, proof.parentMapping),
    put(parentReportPath, proof.parentReport),
    put(childPacketPath, childPacket),
    put(childMappingPath, mapping),
  ]);
  const prepare = () => selectPreparationGuides([childPacket.id], {
    ...options,
    manifestPath: options.manifestFile,
  });
  const author = () => authorPacket([childPacket.id], options);
  assert.equal((await prepare())[0].id, childPacket.id);
  const reversedInventory = [childRecord, proof.parentInventoryRecord]
    .map((entry, index) => ({ ...entry, position: index + 1 }));
  await put(options.inventoryPaths[0], reversedInventory);
  assert.equal((await prepare())[0].id, childPacket.id);

  const report = await buildReportForMapping(childMappingPath, [], {
    ...options,
    excludedOrderIds: [],
  });
  const review = {
    ...childPacket.sourceReview,
    reportDigest: report.reportDigest,
    packetDigest: report.packetDigest,
    mappingDigest: report.mappingDigest,
    libraryDigest: report.libraryDigest,
    peerDigests: report.peerDigests,
    dispositions: report.comparisons.map(({ orderId, relationship }) => ({
      ...childPacket.sourceReview,
      orderId,
      relationship,
      decision: 'approved',
      authorityType: relationship === 'none' ? 'policy' : 'human',
    })),
  };
  review.approvalDigest = approvalDigestFor(review);
  await put(childReportPath, report);
  await assert.rejects(author(), /not approved/);
  Object.assign(mapping, {
    reviewStatus: 'approved',
    packetReview: 'Independent child review.',
    approvedManifest: structuredClone(childPacket.proposedManifest),
    relationshipReview: review,
  });
  await put(childMappingPath, mapping);

  const staleReport = { ...proof.parentReport, libraryDigest: 'b'.repeat(64) };
  await put(parentReportPath, staleReport);
  await assert.rejects(prepare(), /report digest is stale/i);
  await assert.rejects(author(), /report digest is stale/i);
  await put(parentReportPath, proof.parentReport);
  await rm(parentReportPath);
  await assert.rejects(author(), /publication preflight unanswered/i);
  await put(parentReportPath, proof.parentReport);

  const changedChildMapping = structuredClone(mapping);
  changedChildMapping.candidateMetadata.push({ id: 9999 });
  changedChildMapping.mappingDigest = mappingDigestFor(changedChildMapping);
  await put(childMappingPath, changedChildMapping);
  await assert.rejects(author(), /report mapping digest is stale/i);
  const changedSource = structuredClone(mapping);
  changedSource.rows[0].issueNumber = '99';
  changedSource.mappingDigest = mappingDigestFor(changedSource);
  await put(childMappingPath, changedSource);
  await assert.rejects(author(), /mapping differs from its reviewed parent issue/i);
  await put(childMappingPath, mapping);

  const otherInventory = path.join(tmp, 'other-inventory.json');
  const unrelated = {
    ...proof.parentInventoryRecord,
    id: 'another-overview',
    position: 1,
  };
  await put(otherInventory, [unrelated]);
  options.inventoryPaths.push(otherInventory);
  await assert.rejects(prepare(), /Duplicate source URL/);
  await assert.rejects(author(), /Duplicate source URL/);
  await put(otherInventory, [{ ...unrelated, sourceSection: childPacket.sourceSection }]);
  await assert.rejects(prepare(), /Duplicate source page and section/);
  await assert.rejects(author(), /Duplicate source page and section/);
  options.inventoryPaths.pop();

  assert.deepEqual(await author(), { guides: 1, rows: 2, manifestEntries: 3 });
  const after = JSON.parse(await readFile(options.manifestFile, 'utf8'));
  assert.deepEqual(after.lists.find((entry) => entry.id === proof.parentPacket.id), before.lists[0]);
  assert.deepEqual(JSON.parse(await readFile(parentPayloadPath, 'utf8')), payload(proof.parentIssueIds));
  assert.ok(after.lists.some((entry) => entry.id === childPacket.id));
});
