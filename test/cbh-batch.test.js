import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FIRST_PACKET_IDS,
  assertApprovedRelationshipReview,
  assertCompleteOverlapReport,
  authorPacket,
  authorIdsFromArgs,
  buildMarkdown,
  existingEntriesForPacket,
  includeLaterFromArgs,
  laterOrderIdsForAuthor,
  manifestEntryForMapping,
  mergePacketEntries,
  mergePublishedWolverineCorrection,
  metadataCacheDirFromArgs,
  peerIdsFromArgs,
  wolverine18PeerEvidenceFromArgs,
  wolverine18PeerMappingPaths,
  wolverineGapDeltaDigestFromArgs,
} from '../scripts/author-cbh-packet.mjs';
import {
  approvalDigestFor,
  assertGapTransition,
  assertMappingMatchesPacketOccurrences,
  gapEvidenceDigestFor,
  libraryDigestFor,
  mappingDigestFor,
  packetDigestFor,
  reportDigestFor,
  sourceGapResolutionDigestFor,
  sourceOccurrenceCountFor,
  sourcePositionsForPacket,
  validateBatchNoDuplicates,
  validateFrozenPacket,
  validateInventory,
  validateInventoryState,
  withoutDiscoveryTags,
} from '../scripts/lib/cbh-inventory.mjs';
import { parseChecklist } from '../src/js/lib/markdown.js';
import { parseManifest } from '../src/js/lib/curated.js';
import { CBH_LATER_ORDER_IDS } from '../scripts/lib/cbro-evidence.mjs';
import {
  historicalReadingChoiceManifest,
  historicalReadingChoiceIssueIds,
} from './helpers/reading-choice-history.mjs';
import { descriptionRevisions } from '../scripts/lib/description-revisions.mjs';
import { deriveSectionalPartMappings } from '../scripts/lib/cbh-sectional-parts.mjs';
import { buildReportForMapping } from '../scripts/report-order-overlap.mjs';
import {
  buildPreparedGuideMapping,
  selectPreparationGuides,
} from '../scripts/prepare-cbh-batch.mjs';
import { resolveMapping } from '../scripts/resolve-cbh-order.mjs';
import { issueIdsFromValue } from '../scripts/lib/cbh-overlap.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(root, 'src', 'data');
const mappingsDir = path.join(root, 'scripts', 'data', 'cbh-mappings');
const overlapsDir = path.join(root, 'scripts', 'data', 'cbh-overlaps');
const PACKET_IDS = FIRST_PACKET_IDS;

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'));
}

// The shipped supplemental inventory holds a reviewed section of a published parent page, and
// validateInventoryState refuses any such record without the proof preparation assembles.
async function shippedParentSourceProofs(records) {
  const manifest = await readJson(path.join(dataDir, 'curated-lists.json'));
  const packet = (id) => readJson(path.join(root, 'scripts', 'data', 'cbh-packets', `${id}.json`));
  const proofs = new Map();
  for (const record of records.filter((entry) => entry.parentSource != null)) {
    const parentId = record.parentSource.id;
    const [entry] = manifest.lists.filter((candidate) => candidate.id === parentId);
    const [childPacket, parentPacket, parentMapping, parentReport, parentPayload] = await Promise.all([
      packet(record.id),
      packet(parentId),
      readJson(path.join(mappingsDir, `${parentId}.json`)),
      readJson(path.join(overlapsDir, `${parentId}.json`)),
      readJson(path.join(dataDir, entry.out)),
    ]);
    proofs.set(record.id, {
      childPacket,
      parentPacket,
      parentMapping,
      parentReport,
      parentInventoryRecord: records.find((candidate) => candidate.id === parentId),
      parentCatalogEntry: entry,
      parentIssueIds: issueIdsFromValue(parentPayload).map(String),
    });
  }
  return proofs;
}

function mappingIds(mapping) {
  return mapping.rows.map((row) => String(row.selectedIssueId));
}

function genericPacket({ withRepeat = false } = {}) {
  const packet = {
    schemaVersion: 1,
    id: 'future-event',
    inventoryId: 'future-event',
    sourceUrl: 'https://www.comicbookherald.com/future-event/',
    sourceRetrievedAt: '2026-08-22',
    sourceBoundary: 'The explicit issue-by-issue reading-order section.',
    excludedSourceReferences: [],
    expectedCount: 2,
    proposedManifest: {
      id: 'future-event',
      name: 'Future Event',
      description: 'A frozen two-issue event.',
      type: 'event',
      depth: 'complete',
      beginner: false,
      group: null,
      groupName: null,
      variant: null,
      sourceFile: 'future-event.md',
      sourcePage: 'https://www.comicbookherald.com/future-event/',
      sourceOrigin: "Compiled for this project from Comic Book Herald's guide",
      sourceLicense: null,
      out: 'future_event.json',
      characters: ['Tester'],
      keywords: ['Future Event'],
      expect: 2,
      timeline: 2026,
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
      {
        sourceIssueReference: 'Future Event #1',
        sourceRangeReference: null,
        normalizedSeriesTitle: 'Future Event',
        seriesYear: 2026,
        issueNumber: '1',
        seriesId: 900,
        candidateIssueId: 9001,
        manualSeriesSelectionApproved: false,
        selectionNote: null,
      },
      {
        sourceIssueReference: 'Future Event #2',
        sourceRangeReference: null,
        normalizedSeriesTitle: 'Future Event',
        seriesYear: 2026,
        issueNumber: '2',
        seriesId: 900,
        candidateIssueId: 9002,
        manualSeriesSelectionApproved: false,
        selectionNote: null,
      },
    ],
  };
  if (withRepeat) {
    packet.sourceOccurrenceCount = 3;
    packet.repeatedSourceReferences = [{
      sourcePosition: 2,
      canonicalRow: 1,
      sourceIssueReference: 'Future Event #1',
      sourceRangeReference: 'Future Event #1 to #2, then #1 again',
      normalizedSeriesTitle: 'Future Event',
      seriesYear: 2026,
      issueNumber: '1',
    }];
  }
  packet.packetDigest = packetDigestFor(packet);
  return packet;
}

function genericGapPacket(kind = 'published-metadata-gap') {
  const packet = genericPacket();
  const missingRow = packet.rows.pop();
  packet.expectedCount = 1;
  packet.proposedManifest.expect = 1;
  packet.sourceOccurrenceCount = 2;
  packet.sourceGaps = [{
    sourcePosition: 2,
    sourceIssueReference: missingRow.sourceIssueReference,
    sourceRangeReference: missingRow.sourceRangeReference,
    normalizedSeriesTitle: missingRow.normalizedSeriesTitle,
    seriesYear: missingRow.seriesYear,
    issueNumber: missingRow.issueNumber,
    kind,
    status: kind === 'published-metadata-gap' ? 'open' : 'closed',
    checkedAt: '2026-08-26',
    auditBasis: kind === 'published-metadata-gap'
      ? 'The exact identity remains unresolved.'
      : 'The owner confirmed this comic is unavailable.',
    evidenceSources: [{
      kind: 'tracking-issue',
      url: 'https://example.test/issues/1',
      retrievedAt: '2026-08-26',
    }],
  }];
  packet.sourceGaps[0].evidenceDigest = gapEvidenceDigestFor(packet.sourceGaps[0]);
  packet.packetDigest = packetDigestFor(packet);
  return packet;
}

function genericGapMapping(packet) {
  const mapping = genericMapping(genericPacket());
  mapping.packetDigest = packet.packetDigest;
  mapping.approvedSourceCount = packet.sourceOccurrenceCount;
  mapping.sourceOccurrenceCount = packet.sourceOccurrenceCount;
  mapping.sourceGaps = structuredClone(packet.sourceGaps);
  mapping.proposedManifest = structuredClone(packet.proposedManifest);
  mapping.rows = mapping.rows.slice(0, 1);
  mapping.mappingDigest = mappingDigestFor(mapping);
  return mapping;
}

function genericMapping(packet, id = packet.id) {
  const sourcePositions = sourcePositionsForPacket(packet);
  const rows = [1, 2].map((issueNumber, index) => ({
    sourcePosition: sourcePositions[index],
    sourceIssueReference: `Future Event #${issueNumber}`,
    sourceRangeReference: null,
    normalizedSeriesTitle: 'Future Event',
    seriesYear: 2026,
    issueNumber: String(issueNumber),
    seriesId: 900,
    candidateIssueId: 9000 + issueNumber,
    manualSeriesSelectionApproved: false,
    resolutionStatus: 'exact',
    candidateIssueIds: [String(9000 + issueNumber)],
    selectedIssueId: 9000 + issueNumber,
    marvelIssueUrl: `https://www.marvel.com/comics/issue/${9000 + issueNumber}/future_event_${issueNumber}`,
    resolvedIssueTitle: `Future Event (2026) #${issueNumber}`,
    note: 'Exact reviewed metadata identity.',
  }));
  const mapping = {
    id,
    inventoryId: id,
    packetDigest: packet.packetDigest,
    sourceUrl: packet.sourceUrl,
    sourceRetrievedAt: packet.sourceRetrievedAt,
    sourceRetrievalStatus: 'retrieved',
    approvedSourceCount: packet.sourceOccurrenceCount ?? rows.length,
    excludedSourceReferences: [],
    ...(packet.sourceOccurrenceCount == null
      ? {}
      : {
        sourceOccurrenceCount: packet.sourceOccurrenceCount,
        repeatedSourceReferences: structuredClone(packet.repeatedSourceReferences),
        ...(packet.sourceGapResolutions == null
          ? {}
          : { sourceGapResolutions: structuredClone(packet.sourceGapResolutions) }),
      }),
    proposedManifest: packet.proposedManifest,
    candidateMetadata: rows.map((row) => ({
      id: row.selectedIssueId,
      issueTitle: row.resolvedIssueTitle,
      detailUrl: row.marvelIssueUrl,
    })),
    rows,
  };
  mapping.mappingDigest = mappingDigestFor(mapping);
  return mapping;
}

test('the approved Blood Hunt source stays on its supplemental registration and still fails closed', async (t) => {
  const supplementalFile = path.join(root, 'scripts', 'data', 'cbh-supplemental-inventory.json');
  const supplemental = await readJson(supplementalFile);
  validateInventoryState(supplemental, { parentSourceProofs: await shippedParentSourceProofs(supplemental) });
  assert.deepEqual(supplemental.map((entry) => entry.id), [
    'blood-hunt',
    'the-25-essential-trades-to-marvel-comics-from-1961-to-2000',
    'the-55-best-marvel-comics-of-the-1980s',
    'the-best-marvel-cosmic-stories-of-all-time',
    'weapon-x-1991',
    'hulk-future-imperfect-1992',
    'inhumans-1998',
    'avengers-ultron-unlimited',
    'silver-surfer-thanos-quest',
    'x-factor-x-aminations',
    'wolverine-1988-100',
    'deadpool-1997-first-eleven-and-annual',
    'wolverine-1982',
  ]);
  const record = supplemental[0];
  assert.equal(record.guideType, 'event');
  assert.equal(record.deliveryStatus, 'ready');
  assert.equal(record.url, 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/marvel-blood-hunt/');
  const baseline = await readJson(path.join(root, 'scripts', 'data', 'cbh-modern-inventory.json'));
  assert.deepEqual(validateInventory(baseline), {
    event: 42, era: 14, 'sub-guide': 14, bridge: 10, 'fast-track': 3, commerce: 3,
  });
  assert.equal(baseline.length, 86);
  assert.equal(baseline[83].id, 'blood-hunt-commerce');
  assert.equal(baseline[83].guideType, 'commerce');
  assert.equal(baseline[83].disposition, 'excluded');
  assert.match(baseline[83].url, /^https:\/\/www\.amazon\.com\//);
  assert.ok(!baseline.some((entry) => entry.id === record.id));

  const tmp = await mkdtemp(path.join(tmpdir(), 'supplemental-cbh-'));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const options = {
    publicationRoot: tmp, payloadDir: tmp, manifestFile: path.join(tmp, 'manifest.json'),
    mappingsDir: path.join(tmp, 'mappings'), packetsDir: path.join(tmp, 'packets'),
    overlapsDir: path.join(tmp, 'reports'), ordersDir: path.join(tmp, 'orders'),
  };
  const inventoryDir = path.join(tmp, 'scripts', 'data');
  await Promise.all([
    mkdir(inventoryDir, { recursive: true }),
    ...['mappingsDir', 'packetsDir', 'overlapsDir'].map((key) => mkdir(options[key])),
  ]);
  const put = (file, value) => writeFile(file, JSON.stringify(value), 'utf8');
  const inventories = [
    'cbh-modern-inventory.json', 'cbh-character-inventory.json', 'cbh-ultimate-inventory.json',
    'cbh-young-readers-inventory.json', 'cbh-mcu-companion-inventory.json', 'cbh-supplemental-inventory.json',
  ];
  await Promise.all(inventories.map(async (file) => writeFile(
    path.join(inventoryDir, file), await readFile(path.join(root, 'scripts', 'data', file)),
  )));

  const packetFile = path.join(options.packetsDir, `${record.id}.json`);
  const mappingFile = path.join(options.mappingsDir, `${record.id}.json`);
  await Promise.all([
    writeFile(packetFile, await readFile(path.join(root, 'scripts', 'data', 'cbh-packets', `${record.id}.json`))),
    writeFile(mappingFile, await readFile(path.join(mappingsDir, `${record.id}.json`))),
    put(options.manifestFile, { lists: [] }),
  ]);
  const report = await buildReportForMapping(mappingFile, [], {
    manifestFile: options.manifestFile, payloadDir: options.payloadDir,
  });
  await put(path.join(options.overlapsDir, `${record.id}.json`), report);
  const prepare = (extra = {}) => selectPreparationGuides([record.id], {
    packetsDir: options.packetsDir, manifestPath: options.manifestFile, ...extra,
  });
  const author = (extra = {}) => authorPacket([record.id], { ...options, ...extra });
  await t.test('named preparation selects the reviewed 55-entry packet from the supplemental inventory', async () => {
    const [guide] = await selectPreparationGuides([record.id]);
    assert.equal(guide.id, record.id);
    assert.equal(guide.isFrozenPacket, true);
    assert.equal(guide.approvedSourceCount, 55);
  });
  await t.test('the same packet with a pending mapping still cannot author', async () => {
    const pendingDir = path.join(tmp, 'pending-mappings');
    await mkdir(pendingDir);
    const { relationshipReview, approvedManifest, ...approved } = await readJson(mappingFile);
    assert.ok(relationshipReview && approvedManifest, 'The shipped mapping must carry its approval.');
    await put(path.join(pendingDir, `${record.id}.json`), { ...approved, reviewStatus: 'pending-independent-review' });
    await assert.rejects(author({ mappingsDir: pendingDir }), /blood-hunt is not approved/);
  });
  await t.test('both routes refuse the same reviewed packet when its registration is blocked', async () => {
    const blockedFile = path.join(tmp, 'blocked.json');
    await put(blockedFile, [{ ...record, deliveryStatus: 'blocked' }]);
    const extra = { inventoryPaths: [blockedFile] };
    const blocked = /blood-hunt inventory record is not eligible for preparation/;
    await assert.rejects(prepare(extra), blocked);
    await assert.rejects(author(extra), blocked);
  });
  await t.test('wrong source and duplicate identity fail closed in both routes', async () => {
    const wrongFile = path.join(tmp, 'wrong-source.json');
    await put(wrongFile, [{ ...record, url: baseline[83].url }]);
    await assert.rejects(prepare({ inventoryPaths: [wrongFile] }), /source URL differs from inventory/);
    await assert.rejects(author({ inventoryPaths: [wrongFile] }), /source URL differs from inventory/);
    const duplicateFile = path.join(tmp, 'duplicate.json');
    await put(duplicateFile, supplemental);
    const inventoryPaths = [path.join(inventoryDir, 'cbh-supplemental-inventory.json'), duplicateFile];
    await assert.rejects(prepare({ inventoryPaths }), /exists in multiple maintained inventories/);
    await assert.rejects(author({ inventoryPaths }), /ambiguous inventory source identity/);
  });
  await t.test('legacy and other-program selections stay unchanged', async () => {
    const legacy = await selectPreparationGuides(['minimum-carnage']);
    assert.deepEqual(legacy.map((guide) => guide.id), ['minimum-carnage']);
    assert.equal(legacy[0].isFrozenPacket, undefined);
    const oldPaths = inventories.slice(0, 4).map((file) => path.join(root, 'scripts', 'data', file));
    const legacyBatchGuard = /legacy batch includes registered child sources: realm-of-kings/;
    await assert.rejects(selectPreparationGuides(null, { inventoryPaths: oldPaths }), legacyBatchGuard);
    await assert.rejects(selectPreparationGuides(null), legacyBatchGuard);
    const programPaths = oldPaths.slice(1);
    const otherPrograms = await Promise.all(programPaths.map(readJson));
    assert.ok(otherPrograms.flat().every((entry) => entry.id !== record.id));
    await assert.rejects(prepare({ inventoryPaths: programPaths }), /unknown inventory id blood-hunt/);
    await assert.rejects(author({
      inventoryPaths: inventories.slice(1, 4).map((file) => path.join(inventoryDir, file)),
    }), /unknown inventory record/);
  });
});

test('shorter guides reserve their actual source sections and are ready only once approved', async () => {
  const supplemental = await readJson(path.join(root, 'scripts', 'data', 'cbh-supplemental-inventory.json'));
  const parentSourceProofs = await shippedParentSourceProofs(supplemental);
  const eightyYears = 'https://www.comicbookherald.com/the-80-best-marvel-comics-in-80-years/';
  const best100 = 'https://www.comicbookherald.com/best-100-marvel-comics-from-1998-to-2015/';
  const expected = [
    { id: 'weapon-x-1991', url: eightyYears, sourceSection: '1991:', deliveryStatus: 'ready' },
    { id: 'hulk-future-imperfect-1992', url: eightyYears, sourceSection: '1992:', deliveryStatus: 'ready' },
    { id: 'inhumans-1998', url: best100, sourceSection: 'Inhumans', deliveryStatus: 'ready' },
    { id: 'avengers-ultron-unlimited', url: eightyYears, sourceSection: '1999:', deliveryStatus: 'ready' },
    { id: 'silver-surfer-thanos-quest', url: eightyYears, sourceSection: '1990:', deliveryStatus: 'ready' },
    { id: 'x-factor-x-aminations', url: eightyYears, sourceSection: '1993:', deliveryStatus: 'pending' },
    { id: 'wolverine-1988-100', url: eightyYears, sourceSection: '1996:', deliveryStatus: 'ready' },
    { id: 'deadpool-1997-first-eleven-and-annual', url: eightyYears, sourceSection: '1997:', deliveryStatus: 'pending' },
  ];
  for (const { id, url, sourceSection, deliveryStatus } of expected) {
    const record = supplemental.find((entry) => entry.id === id);
    assert.ok(record, `${id} must have a maintained source registration`);
    assert.equal(record.url, url);
    assert.equal(record.sourceSection, sourceSection);
    assert.equal(record.disposition, 'new-order');
    assert.equal(record.deliveryStatus, deliveryStatus);
    assert.deepEqual(record.catalogIds, []);
  }
  assert.doesNotThrow(() => validateInventoryState(supplemental, { parentSourceProofs }));

  const existing = supplemental.find((entry) => entry.id === 'weapon-x-1991');
  const wholePage = { ...existing };
  delete wholePage.sourceSection;
  const duplicate = { ...existing, id: 'duplicate-source-section', position: supplemental.length + 1 };
  assert.throws(() => validateInventoryState([...supplemental, duplicate], { parentSourceProofs }), /Duplicate inventory source section/);
  const parent = { ...wholePage, id: 'whole-eighty-years', position: supplemental.length + 1 };
  assert.throws(() => validateInventoryState([...supplemental, parent], { parentSourceProofs }), /Duplicate inventory url/);
});

test('sectional authoring installs one hidden parent and its bound spec, never independent source parts', async (t) => {
  const tmp = await mkdtemp(path.join(tmpdir(), 'sectional-author-'));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const options = {
    publicationRoot: tmp, payloadDir: tmp, manifestFile: path.join(tmp, 'manifest.json'),
    mappingsDir: path.join(tmp, 'mappings'), packetsDir: path.join(tmp, 'packets'),
    overlapsDir: path.join(tmp, 'reports'), ordersDir: path.join(tmp, 'orders'),
    inventoryPaths: [path.join(tmp, 'inventory.json')],
  };
  await Promise.all(['mappingsDir', 'packetsDir', 'overlapsDir'].map((key) => mkdir(options[key])));
  const put = (file, value) => writeFile(file, JSON.stringify(value), 'utf8');
  const packet = genericPacket();
  const exemplar = genericMapping(packet).rows[0];
  const selectedIds = Array.from({ length: 36 }, (_, index) => 9001 + index);
  packet.rows = selectedIds.map((candidateIssueId, index) => ({
    ...packet.rows[0], candidateIssueId, issueNumber: String(index + 1),
    sourceIssueReference: `Future Event #${index + 1}`,
  }));
  packet.expectedCount = selectedIds.length;
  Object.assign(packet.proposedManifest, {
    type: 'era', depth: 'selected', expect: 36, catalog: false, sectionKind: 'reading-blocks',
  });
  packet.sectionalGuide = {
    id: packet.id, name: packet.proposedManifest.name, year: packet.proposedManifest.timeline,
    layout: { guideId: packet.id, positionCount: 36 }, protectedRanges: [], collections: [],
    parts: [[1, 18], [19, 36]].map(([first, last]) => ({
      first, last, issueIds: selectedIds.slice(first - 1, last),
      description: `Read from Future Event (2026) #${first} through Future Event (2026) #${last}.`,
    })),
  };
  packet.packetDigest = packetDigestFor(packet);
  const rows = packet.rows.map((row, index) => ({
    ...exemplar, ...row, sourcePosition: index + 1, selectedIssueId: row.candidateIssueId,
    selectedIssueIds: [row.candidateIssueId],
    resolvedIssueTitle: `Future Event (2026) #${index + 1}`,
    marvelIssueUrl: `https://www.marvel.com/comics/issue/${row.candidateIssueId}/future_event`,
  }));
  const mapping = {
    ...genericMapping(genericPacket()), packetDigest: packet.packetDigest,
    proposedManifest: packet.proposedManifest, approvedSourceCount: rows.length, rows,
  };
  mapping.mappingDigest = mappingDigestFor(mapping);
  const derived = deriveSectionalPartMappings({ packet, mapping, ...packet.sectionalGuide });
  options.peerIds = derived.map((part) => part.mapping.id);
  const mappingPath = (id) => path.join(options.mappingsDir, `${id}.json`);
  const anchor = {
    id: 'chronology-anchor', name: 'Chronology Anchor', type: 'era', depth: 'selected',
    sourcePage: packet.sourceUrl, sourceFile: 'chronology-anchor.md',
    sourceOrigin: packet.proposedManifest.sourceOrigin, out: 'chronology_anchor.json', expect: 2,
  };
  const before = { lists: [anchor] };
  const child = {
    id: anchor.id, inventoryId: packet.id, approvedSourceCount: 2,
    sourceUrl: packet.sourceUrl, reviewStatus: 'approved', rows: rows.slice(0, 2),
  };
  const anchorPayload = path.join(tmp, anchor.out);
  const orderPayload = (ids) => ({ items: ids.map((issueId) => ({ issueId })) });
  await Promise.all([
    put(options.manifestFile, before), put(anchorPayload, orderPayload([9001, 9002])),
    put(options.inventoryPaths[0], [{ id: packet.id, url: packet.sourceUrl, catalogIds: [anchor.id] }]),
    put(path.join(options.packetsDir, `${packet.id}.json`), packet), put(mappingPath(packet.id), mapping),
    put(mappingPath(anchor.id), child),
    ...derived.map((part) => put(mappingPath(part.mapping.id), part.mapping)),
  ]);
  const report = await buildReportForMapping(mappingPath(packet.id), options.peerIds.map(mappingPath), options);
  const reviewer = packet.sourceReview;
  const review = {
    ...reviewer, reportDigest: report.reportDigest, packetDigest: report.packetDigest,
    libraryDigest: report.libraryDigest, mappingDigest: report.mappingDigest, peerDigests: report.peerDigests,
    dispositions: report.comparisons.map(({ orderId, relationship }) => ({
      ...reviewer, orderId, relationship, decision: 'approved',
    })),
  };
  review.approvalDigest = approvalDigestFor(review);
  Object.assign(mapping, {
    packetReview: 'Fixture independent review', reviewStatus: 'approved',
    approvedManifest: packet.proposedManifest, relationshipReview: review,
  });
  await Promise.all([
    put(mappingPath(packet.id), mapping), put(path.join(options.overlapsDir, `${packet.id}.json`), report),
  ]);
  const act = (overrides = {}) => authorPacket([packet.id], { ...options, ...overrides });
  await assert.rejects(() => act({ peerIds: [options.peerIds[0]] }), /part-2 requires its exact derived/);
  await put(anchorPayload, orderPayload([9002, 9001]));
  await assert.rejects(() => act(), /differs from its shipped issue vector/);
  await put(anchorPayload, orderPayload([9001, 9002]));
  const packetFile = path.join(options.packetsDir, `${packet.id}.json`);
  const changedLayout = structuredClone(packet);
  changedLayout.sectionalGuide.parts[0].issueIds.reverse();
  await put(packetFile, changedLayout);
  await assert.rejects(() => act(), /source issue vector changed/);
  assert.deepEqual(await readJson(options.manifestFile), before);
  await assert.rejects(() => readFile(path.join(options.ordersDir, 'future-event.md')), { code: 'ENOENT' });
  await put(packetFile, packet);
  assert.deepEqual(await act(), { guides: 1, rows: 36, manifestEntries: 2 });
  const manifest = await readJson(options.manifestFile);
  assert.deepEqual(manifest.lists, [packet.proposedManifest, anchor]);
  assert.deepEqual(manifest.sectionalGuides, [packet.sectionalGuide]);
  const checklist = parseChecklist(await readFile(path.join(options.ordersDir, 'future-event.md'), 'utf8'));
  assert.deepEqual(checklist.entries.map(({ issueId }) => Number(issueId)), selectedIds);
});

function genericEvidence({
  relationship = 'none',
  dispositionAuthority = relationship === 'none' ? 'policy' : 'human',
  withPeer = false,
  withRepeat = false,
} = {}) {
  const packet = genericPacket({ withRepeat });
  const mapping = genericMapping(packet);
  const peerMappings = withPeer
    ? [{
      ...genericMapping({
        ...packet,
        packetDigest: 'b'.repeat(64),
      }, 'peer-event'),
      packetDigest: 'b'.repeat(64),
    }]
    : [];
  if (withPeer) peerMappings[0].mappingDigest = mappingDigestFor(peerMappings[0]);
  const peerDigests = Object.fromEntries(peerMappings.map((peer) => [peer.id, peer.mappingDigest]));
  const comparisons = [
    {
      orderId: 'existing',
      relationship,
      sharedCount: relationship === 'none' ? 0 : 1,
      sharedIds: relationship === 'none' ? [] : ['9001'],
    },
    ...(withPeer ? [{
      orderId: 'peer-event',
      relationship: 'none',
      sharedCount: 0,
      sharedIds: [],
    }] : []),
  ];
  const report = {
    candidateId: packet.id,
    packetDigest: packet.packetDigest,
    mappingDigest: mapping.mappingDigest,
    libraryDigest: 'c'.repeat(64),
    peerDigests,
    candidateCount: 2,
    comparisonCount: comparisons.length,
    comparisons,
  };
  report.reportDigest = reportDigestFor(report);
  const reviewedAt = '2026-08-22T13:00:00Z';
  const dispositions = comparisons.map((comparison) => ({
    orderId: comparison.orderId,
    relationship: comparison.relationship,
    decision: 'approved',
    rationale: comparison.relationship === 'none'
      ? 'No shared issues require an exception.'
      : 'The narrower and broader paths serve distinct reviewed purposes.',
    authorityType: comparison.orderId === 'existing' ? dispositionAuthority : 'policy',
    authorityIdentity: comparison.orderId === 'existing' ? 'relationship-reviewer' : 'relationship-policy-v1',
    reviewedAt,
  }));
  const relationshipReview = {
    reportDigest: report.reportDigest,
    packetDigest: packet.packetDigest,
    mappingDigest: mapping.mappingDigest,
    libraryDigest: report.libraryDigest,
    peerDigests,
    dispositions,
    authorityType: 'human',
    authorityIdentity: 'relationship-reviewer',
    rationale: 'Every current library and peer comparison was reviewed.',
    reviewedAt,
  };
  relationshipReview.approvalDigest = approvalDigestFor(relationshipReview);
  Object.assign(mapping, {
    reviewStatus: 'approved',
    packetReview: 'central source review',
    approvedManifest: structuredClone(packet.proposedManifest),
    relationshipReview,
  });
  return {
    packet,
    mapping,
    report,
    peerMappings,
    currentLibraryDigest: report.libraryDigest,
    expectedOrderIds: comparisons.map((comparison) => comparison.orderId),
  };
}

function refreshEvidenceDigests(evidence) {
  evidence.mapping.mappingDigest = mappingDigestFor(evidence.mapping);
  evidence.report.packetDigest = evidence.packet.packetDigest;
  evidence.report.mappingDigest = evidence.mapping.mappingDigest;
  evidence.report.reportDigest = reportDigestFor(evidence.report);
  Object.assign(evidence.mapping.relationshipReview, {
    reportDigest: evidence.report.reportDigest,
    packetDigest: evidence.packet.packetDigest,
    mappingDigest: evidence.mapping.mappingDigest,
  });
  evidence.mapping.relationshipReview.approvalDigest = approvalDigestFor(
    evidence.mapping.relationshipReview,
  );
}

function packetForOccurrenceShape(uniqueCount, repeated) {
  const packet = genericPacket();
  packet.id = 'occurrence-shape';
  packet.inventoryId = packet.id;
  packet.sourceUrl = 'https://www.comicbookherald.com/occurrence-shape/';
  packet.proposedManifest = {
    ...packet.proposedManifest,
    id: packet.id,
    sourceFile: `${packet.id}.md`,
    sourcePage: packet.sourceUrl,
    out: 'occurrence_shape.json',
    expect: uniqueCount,
  };
  packet.expectedCount = uniqueCount;
  packet.rows = Array.from({ length: uniqueCount }, (_, index) => ({
    sourceIssueReference: `Placeholder Series ${index + 1} #1`,
    sourceRangeReference: `Placeholder source block ${index + 1}`,
    normalizedSeriesTitle: `Placeholder Series ${index + 1}`,
    seriesYear: 2000,
    issueNumber: '1',
    seriesId: 100000 + index,
    candidateIssueId: 200000 + index,
    manualSeriesSelectionApproved: false,
    selectionNote: null,
  }));
  for (const item of repeated) {
    const row = packet.rows[item.canonicalRow - 1];
    Object.assign(row, {
      sourceIssueReference: item.sourceIssueReference,
      sourceRangeReference: item.canonicalRangeReference,
      normalizedSeriesTitle: item.normalizedSeriesTitle,
      seriesYear: item.seriesYear,
      issueNumber: item.issueNumber,
    });
  }
  packet.sourceOccurrenceCount = uniqueCount + repeated.length;
  packet.repeatedSourceReferences = repeated.map((item) => {
    const row = packet.rows[item.canonicalRow - 1];
    return {
      sourcePosition: item.sourcePosition,
      canonicalRow: item.canonicalRow,
      sourceIssueReference: item.sourceIssueReference,
      sourceRangeReference: item.repeatedRangeReference,
      normalizedSeriesTitle: row.normalizedSeriesTitle,
      seriesYear: row.seriesYear,
      issueNumber: row.issueNumber,
    };
  });
  packet.packetDigest = packetDigestFor(packet);
  return packet;
}

test('open source gaps close only as the same exact identity, a reviewed repeat, or an availability exclusion', () => {
  const openPacket = genericGapPacket();
  const historicalDaredevilPacket = structuredClone(openPacket);
  historicalDaredevilPacket.id = 'daredevil-reading-order';
  historicalDaredevilPacket.inventoryId = historicalDaredevilPacket.id;
  historicalDaredevilPacket.sourceUrl =
    'https://www.comicbookherald.com/daredevil-reading-order/';
  historicalDaredevilPacket.proposedManifest.id = historicalDaredevilPacket.id;
  historicalDaredevilPacket.proposedManifest.sourceFile = 'daredevil-reading-order.md';
  historicalDaredevilPacket.proposedManifest.sourcePage =
    historicalDaredevilPacket.sourceUrl;
  historicalDaredevilPacket.proposedManifest.out = 'daredevil_reading_order.json';
  historicalDaredevilPacket.packetDigest = packetDigestFor(historicalDaredevilPacket);
  assert.throws(
    () => validateFrozenPacket(historicalDaredevilPacket),
    /resolution ledger differs from its approved transition evidence/i,
  );
  assert.doesNotThrow(() => validateFrozenPacket(
    historicalDaredevilPacket,
    { enforceApprovedResolutionDigest: false },
  ));

  const legacyPacketWithResolution = genericPacket();
  delete legacyPacketWithResolution.sourceOccurrenceCount;
  delete legacyPacketWithResolution.repeatedSourceReferences;
  legacyPacketWithResolution.sourceGapResolutions = [{ entirely: 'invalid and unauthenticated' }];
  legacyPacketWithResolution.packetDigest = packetDigestFor(legacyPacketWithResolution);
  assert.throws(
    () => validateFrozenPacket(legacyPacketWithResolution),
    /sourceOccurrenceCount and supplemental source rows must appear together/i,
  );

  const exactPacket = genericPacket();
  const exactMapping = genericMapping(exactPacket);
  assert.doesNotThrow(() => assertGapTransition(openPacket, exactPacket, exactMapping));

  const aliasedGapPacket = genericGapPacket();
  Object.assign(aliasedGapPacket.sourceGaps[0], {
    sourceIssueReference: 'Daredevil/Spider-Man (OGN)',
    sourceRangeReference: 'Daredevil/Spider-Man\nCollects: Ogn',
    normalizedSeriesTitle: 'Daredevil/Spider-Man',
    seriesYear: null,
    issueNumber: 'OGN',
  });
  aliasedGapPacket.sourceGaps[0].evidenceDigest = gapEvidenceDigestFor(
    aliasedGapPacket.sourceGaps[0],
  );
  aliasedGapPacket.packetDigest = packetDigestFor(aliasedGapPacket);

  const repeatedPacket = structuredClone(aliasedGapPacket);
  delete repeatedPacket.sourceGaps;
  Object.assign(repeatedPacket.rows[0], {
    sourceIssueReference: 'Spider-Man/Daredevil #1',
    normalizedSeriesTitle: 'Spider-Man/Daredevil',
    seriesYear: 2002,
    issueNumber: '1',
    seriesId: 3687,
    candidateIssueId: 18826,
  });
  repeatedPacket.repeatedSourceReferences = [{
    sourcePosition: 2,
    canonicalRow: 1,
    sourceIssueReference: aliasedGapPacket.sourceGaps[0].sourceIssueReference,
    sourceRangeReference: aliasedGapPacket.sourceGaps[0].sourceRangeReference,
    normalizedSeriesTitle: repeatedPacket.rows[0].normalizedSeriesTitle,
    seriesYear: repeatedPacket.rows[0].seriesYear,
    issueNumber: repeatedPacket.rows[0].issueNumber,
  }];
  repeatedPacket.sourceGapResolutions = [{
    sourcePosition: 2,
    previousSourceIssueReference: aliasedGapPacket.sourceGaps[0].sourceIssueReference,
    previousSourceRangeReference: aliasedGapPacket.sourceGaps[0].sourceRangeReference,
    previousNormalizedSeriesTitle: aliasedGapPacket.sourceGaps[0].normalizedSeriesTitle,
    previousSeriesYear: aliasedGapPacket.sourceGaps[0].seriesYear,
    previousIssueNumber: aliasedGapPacket.sourceGaps[0].issueNumber,
    resolutionKind: 'canonical-repeat',
    canonicalRow: 1,
    selectedIssueId: 18826,
    resolvedNormalizedSeriesTitle: 'Spider-Man/Daredevil',
    resolvedSeriesYear: 2002,
    resolvedIssueNumber: '1',
    checkedAt: '2026-08-30',
    auditBasis: 'The provider identifies the reversed-title source alias as this canonical one-shot.',
    evidenceSources: [{
      kind: 'metadata-api-issue',
      url: 'https://marvel.emreparker.com/v1/issues/18826',
      retrievedAt: '2026-08-30',
    }],
  }];
  repeatedPacket.sourceGapResolutions[0].evidenceDigest = sourceGapResolutionDigestFor(
    repeatedPacket.sourceGapResolutions[0],
  );
  const legacyResolutionPacket = structuredClone(repeatedPacket);
  delete legacyResolutionPacket.sourceGapResolutions[0].resolvedNormalizedSeriesTitle;
  delete legacyResolutionPacket.sourceGapResolutions[0].resolvedSeriesYear;
  delete legacyResolutionPacket.sourceGapResolutions[0].resolvedIssueNumber;
  legacyResolutionPacket.sourceGapResolutions[0].evidenceDigest = sourceGapResolutionDigestFor(
    legacyResolutionPacket.sourceGapResolutions[0],
  );
  legacyResolutionPacket.packetDigest = packetDigestFor(legacyResolutionPacket);
  assert.throws(
    () => validateFrozenPacket(legacyResolutionPacket),
    /resolvedNormalizedSeriesTitle/i,
  );
  assert.doesNotThrow(() => validateFrozenPacket(legacyResolutionPacket, {
    enforceApprovedResolutionDigest: false,
    allowLegacySourceGapResolutions: true,
  }));
  repeatedPacket.packetDigest = packetDigestFor(repeatedPacket);
  const repeatedMapping = genericMapping(repeatedPacket);
  repeatedMapping.rows = repeatedMapping.rows.slice(0, 1);
  Object.assign(repeatedMapping.rows[0], {
    sourceIssueReference: repeatedPacket.rows[0].sourceIssueReference,
    normalizedSeriesTitle: repeatedPacket.rows[0].normalizedSeriesTitle,
    seriesYear: repeatedPacket.rows[0].seriesYear,
    issueNumber: repeatedPacket.rows[0].issueNumber,
    seriesId: repeatedPacket.rows[0].seriesId,
    candidateIssueId: repeatedPacket.rows[0].candidateIssueId,
    candidateIssueIds: ['18826'],
    selectedIssueId: 18826,
    marvelIssueUrl: 'https://www.marvel.com/comics/issue/18826/spider-mandaredevil_2002_1',
    resolvedIssueTitle: 'Spider-Man/Daredevil (2002) #1',
  });
  repeatedMapping.candidateMetadata = [{
    id: 18826,
    issueTitle: 'Spider-Man/Daredevil (2002) #1',
    seriesTitle: 'Spider-Man/Daredevil',
    seriesYear: 2002,
    issueNumber: '1',
    detailUrl: 'https://www.marvel.com/comics/issue/18826/spider-mandaredevil_2002_1',
  }];
  repeatedMapping.mappingDigest = mappingDigestFor(repeatedMapping);
  assert.doesNotThrow(() => assertGapTransition(
    aliasedGapPacket,
    repeatedPacket,
    repeatedMapping,
  ));

  const mismatchedIssuePacket = structuredClone(repeatedPacket);
  mismatchedIssuePacket.sourceGapResolutions[0].selectedIssueId = 999999;
  mismatchedIssuePacket.sourceGapResolutions[0].evidenceDigest = sourceGapResolutionDigestFor(
    mismatchedIssuePacket.sourceGapResolutions[0],
  );
  mismatchedIssuePacket.packetDigest = packetDigestFor(mismatchedIssuePacket);
  const mismatchedIssueMapping = structuredClone(repeatedMapping);
  mismatchedIssueMapping.packetDigest = mismatchedIssuePacket.packetDigest;
  mismatchedIssueMapping.sourceGapResolutions = structuredClone(
    mismatchedIssuePacket.sourceGapResolutions,
  );
  mismatchedIssueMapping.mappingDigest = mappingDigestFor(mismatchedIssueMapping);
  assert.throws(
    () => assertMappingMatchesPacketOccurrences(
      mismatchedIssuePacket,
      mismatchedIssueMapping,
    ),
    /selectedIssueId differs from its canonical mapping row/i,
  );
  const mismatchedRepeatIdentity = structuredClone(repeatedMapping);
  mismatchedRepeatIdentity.rows[0].normalizedSeriesTitle = 'Completely Different Comic';
  mismatchedRepeatIdentity.candidateMetadata[0].seriesTitle = 'Completely Different Comic';
  mismatchedRepeatIdentity.mappingDigest = mappingDigestFor(mismatchedRepeatIdentity);
  assert.throws(
    () => assertMappingMatchesPacketOccurrences(repeatedPacket, mismatchedRepeatIdentity),
    /selectedIssueId differs from its canonical mapping row/i,
  );

  for (const field of ['sourceIssueReference', 'sourceRangeReference']) {
    const changedRepeatPacket = structuredClone(repeatedPacket);
    changedRepeatPacket.repeatedSourceReferences[0][field] += ' changed';
    changedRepeatPacket.packetDigest = packetDigestFor(changedRepeatPacket);
    assert.throws(
      () => assertGapTransition(aliasedGapPacket, changedRepeatPacket, repeatedMapping),
      /does not match its resolved repeated source reference/i,
    );
  }

  const missingResolutionPacket = structuredClone(repeatedPacket);
  delete missingResolutionPacket.sourceGapResolutions;
  missingResolutionPacket.packetDigest = packetDigestFor(missingResolutionPacket);
  const missingResolutionMapping = structuredClone(repeatedMapping);
  delete missingResolutionMapping.sourceGapResolutions;
  missingResolutionMapping.packetDigest = missingResolutionPacket.packetDigest;
  missingResolutionMapping.mappingDigest = mappingDigestFor(missingResolutionMapping);
  assert.throws(
    () => assertGapTransition(
      aliasedGapPacket,
      missingResolutionPacket,
      missingResolutionMapping,
    ),
    /cannot become a canonical repeat/i,
  );

  const unrelatedGapPacket = structuredClone(aliasedGapPacket);
  Object.assign(unrelatedGapPacket.sourceGaps[0], {
    sourceIssueReference: 'Defenders #11',
    sourceRangeReference: 'Defenders Vol. 2\nCollects: Defenders 6-11',
    normalizedSeriesTitle: 'Defenders',
    seriesYear: 2017,
    issueNumber: '11',
  });
  unrelatedGapPacket.sourceGaps[0].evidenceDigest = gapEvidenceDigestFor(
    unrelatedGapPacket.sourceGaps[0],
  );
  unrelatedGapPacket.packetDigest = packetDigestFor(unrelatedGapPacket);
  assert.throws(
    () => assertGapTransition(unrelatedGapPacket, repeatedPacket, repeatedMapping),
    /mismatched repeat resolution evidence/i,
  );

  const annualGapPacket = genericGapPacket();
  Object.assign(annualGapPacket.sourceGaps[0], {
    sourceIssueReference: "Daredevil/Deadpool Annual '97",
    sourceRangeReference: "Daredevil Epic Collection: Widow's Kiss\nCollects: Daredevil #365 to #380, Daredevil/Deadpool Annual '97",
    normalizedSeriesTitle: 'Daredevil/Deadpool Annual',
    seriesYear: 1997,
    issueNumber: "Annual '97",
  });
  annualGapPacket.sourceGaps[0].evidenceDigest = gapEvidenceDigestFor(
    annualGapPacket.sourceGaps[0],
  );
  annualGapPacket.packetDigest = packetDigestFor(annualGapPacket);
  const annualPacket = genericPacket();
  Object.assign(annualPacket.rows[1], {
    sourceIssueReference: "Daredevil/Deadpool Annual '97",
    sourceRangeReference: annualGapPacket.sourceGaps[0].sourceRangeReference,
    normalizedSeriesTitle: 'Daredevil/Deadpool Annual',
    seriesYear: 1997,
    issueNumber: '1',
    seriesId: null,
    candidateIssueId: 43192,
    manualSeriesSelectionApproved: true,
    selectionNote: 'The owner supplied the exact official Marvel Unlimited issue page.',
  });
  annualPacket.sourceGapResolutions = [{
    sourcePosition: 2,
    previousSourceIssueReference: annualGapPacket.sourceGaps[0].sourceIssueReference,
    previousSourceRangeReference: annualGapPacket.sourceGaps[0].sourceRangeReference,
    previousNormalizedSeriesTitle: annualGapPacket.sourceGaps[0].normalizedSeriesTitle,
    previousSeriesYear: annualGapPacket.sourceGaps[0].seriesYear,
    previousIssueNumber: annualGapPacket.sourceGaps[0].issueNumber,
    resolutionKind: 'exact-issue',
    selectedIssueId: 43192,
    resolvedNormalizedSeriesTitle: 'Daredevil/Deadpool Annual',
    resolvedSeriesYear: 1997,
    resolvedIssueNumber: '1',
    checkedAt: '2026-08-30',
    auditBasis: 'The owner supplied the exact official Marvel Unlimited issue page.',
    evidenceSources: [{
      kind: 'official-marvel-issue',
      url: 'https://www.marvel.com/comics/issue/43192/daredevildeadpool_annual_1997_1',
      retrievedAt: '2026-08-30',
    }],
  }];
  annualPacket.sourceGapResolutions[0].evidenceDigest = sourceGapResolutionDigestFor(
    annualPacket.sourceGapResolutions[0],
  );
  annualPacket.sourceOccurrenceCount = 2;
  annualPacket.packetDigest = packetDigestFor(annualPacket);
  const annualMapping = genericMapping(annualPacket);
  Object.assign(annualMapping.rows[1], {
    sourceIssueReference: annualPacket.rows[1].sourceIssueReference,
    sourceRangeReference: annualPacket.rows[1].sourceRangeReference,
    normalizedSeriesTitle: annualPacket.rows[1].normalizedSeriesTitle,
    seriesYear: annualPacket.rows[1].seriesYear,
    issueNumber: annualPacket.rows[1].issueNumber,
    seriesId: null,
    candidateIssueId: 43192,
    manualSeriesSelectionApproved: true,
    selectionNote: 'The owner supplied the exact official Marvel Unlimited issue page.',
    candidateIssueIds: ['43192'],
    selectedIssueId: 43192,
    marvelIssueUrl: 'https://www.marvel.com/comics/issue/43192/daredevildeadpool_annual_1997_1',
    resolvedIssueTitle: 'Daredevil/Deadpool Annual (1997) #1',
  });
  annualMapping.candidateMetadata[1] = {
    id: 43192,
    issueTitle: 'Daredevil/Deadpool Annual (1997) #1',
    seriesTitle: 'Daredevil/Deadpool Annual',
    seriesYear: 1997,
    issueNumber: '1',
    detailUrl: 'https://www.marvel.com/comics/issue/43192/daredevildeadpool_annual_1997_1',
  };
  annualMapping.mappingDigest = mappingDigestFor(annualMapping);
  assert.doesNotThrow(() => assertGapTransition(
    annualGapPacket,
    annualPacket,
    annualMapping,
  ));
  const mismatchedAnnualUrl = structuredClone(annualMapping);
  mismatchedAnnualUrl.rows[1].marvelIssueUrl =
    'https://www.marvel.com/comics/issue/18826/spider-mandaredevil_2002_1';
  mismatchedAnnualUrl.mappingDigest = mappingDigestFor(mismatchedAnnualUrl);
  assert.throws(
    () => assertMappingMatchesPacketOccurrences(annualPacket, mismatchedAnnualUrl),
    /Marvel issue URL differs from selectedIssueId/i,
  );
  const mismatchedAnnualIdentity = structuredClone(annualMapping);
  mismatchedAnnualIdentity.rows[1].normalizedSeriesTitle = 'Completely Different Comic';
  mismatchedAnnualIdentity.mappingDigest = mappingDigestFor(mismatchedAnnualIdentity);
  assert.throws(
    () => assertMappingMatchesPacketOccurrences(annualPacket, mismatchedAnnualIdentity),
    /differs from its resolved packet and mapping identity/i,
  );

  const exclusionPacket = structuredClone(openPacket);
  const excludedGap = exclusionPacket.sourceGaps.pop();
  delete exclusionPacket.sourceGaps;
  exclusionPacket.excludedSourceRows = [{
    sourcePosition: excludedGap.sourcePosition,
    sourceIssueReference: excludedGap.sourceIssueReference,
    reason: 'The owner confirmed this source issue is unavailable on Marvel Unlimited.',
    decisionScope: 'Owner-authorized Marvel Unlimited exclusion',
  }];
  exclusionPacket.sourceGapResolutions = [{
    sourcePosition: excludedGap.sourcePosition,
    previousSourceIssueReference: excludedGap.sourceIssueReference,
    previousSourceRangeReference: excludedGap.sourceRangeReference,
    previousNormalizedSeriesTitle: excludedGap.normalizedSeriesTitle,
    previousSeriesYear: excludedGap.seriesYear,
    previousIssueNumber: excludedGap.issueNumber,
    resolutionKind: 'source-exclusion',
    exclusionReason: exclusionPacket.excludedSourceRows[0].reason,
    decisionScope: exclusionPacket.excludedSourceRows[0].decisionScope,
    checkedAt: '2026-08-30',
    auditBasis: 'The owner authorized omission of issues unavailable on Marvel Unlimited.',
    evidenceSources: [{
      kind: 'owner-availability-review',
      url: 'https://github.com/raymond-nassar/recap-page/issues/287',
      retrievedAt: '2026-08-30',
    }],
  }];
  exclusionPacket.sourceGapResolutions[0].evidenceDigest = sourceGapResolutionDigestFor(
    exclusionPacket.sourceGapResolutions[0],
  );
  exclusionPacket.packetDigest = packetDigestFor(exclusionPacket);
  const exclusionMapping = genericGapMapping(exclusionPacket);
  delete exclusionMapping.sourceGaps;
  exclusionMapping.excludedSourceRows = structuredClone(exclusionPacket.excludedSourceRows);
  exclusionMapping.sourceGapResolutions = structuredClone(exclusionPacket.sourceGapResolutions);
  exclusionMapping.mappingDigest = mappingDigestFor(exclusionMapping);
  assert.doesNotThrow(() => assertGapTransition(
    openPacket,
    exclusionPacket,
    exclusionMapping,
  ));

  const invalidRepeatPacket = structuredClone(repeatedPacket);
  invalidRepeatPacket.repeatedSourceReferences[0].canonicalRow = 2;
  invalidRepeatPacket.packetDigest = packetDigestFor(invalidRepeatPacket);
  assert.throws(
    () => assertGapTransition(aliasedGapPacket, invalidRepeatPacket, repeatedMapping),
    /canonicalRow must name a canonical packet row/i,
  );

  const yearlessGap = structuredClone(openPacket);
  yearlessGap.sourceGaps[0].seriesYear = null;
  yearlessGap.sourceGaps[0].evidenceDigest = gapEvidenceDigestFor(yearlessGap.sourceGaps[0]);
  yearlessGap.packetDigest = packetDigestFor(yearlessGap);
  assert.doesNotThrow(() => validateFrozenPacket(yearlessGap));
  assert.notEqual(yearlessGap.sourceGaps[0].evidenceDigest, openPacket.sourceGaps[0].evidenceDigest);

  const namedWorkGap = structuredClone(openPacket);
  namedWorkGap.sourceGaps[0].sourceIssueReference = 'Named Source Work';
  namedWorkGap.sourceGaps[0].normalizedSeriesTitle = 'Named Source Work';
  namedWorkGap.sourceGaps[0].seriesYear = null;
  namedWorkGap.sourceGaps[0].issueNumber = null;
  namedWorkGap.sourceGaps[0].evidenceDigest = gapEvidenceDigestFor(namedWorkGap.sourceGaps[0]);
  namedWorkGap.packetDigest = packetDigestFor(namedWorkGap);
  assert.doesNotThrow(() => validateFrozenPacket(namedWorkGap));

  const unavailablePacket = genericGapPacket('availability-exclusion');
  const unavailableMapping = genericGapMapping(unavailablePacket);
  assert.doesNotThrow(() => assertGapTransition(openPacket, unavailablePacket, unavailableMapping));

  assert.throws(
    () => assertGapTransition(unavailablePacket, exactPacket, exactMapping),
    /closed source gap.*cannot become exact/i,
  );

  const changedIdentity = structuredClone(unavailablePacket);
  changedIdentity.sourceGaps[0].issueNumber = '3';
  changedIdentity.sourceGaps[0].evidenceDigest = gapEvidenceDigestFor(changedIdentity.sourceGaps[0]);
  changedIdentity.packetDigest = packetDigestFor(changedIdentity);
  assert.throws(
    () => assertGapTransition(openPacket, changedIdentity, genericGapMapping(changedIdentity)),
    /changed identity or disposition/i,
  );
});

test('the final Thanos artifacts conserve every source position and publish only dispositioned issues', async () => {
  const packet = await readJson(path.join(root, 'scripts', 'data', 'cbh-packets', 'thanos-reading-order.json'));
  const mapping = await readJson(path.join(mappingsDir, 'thanos-reading-order.json'));
  const report = await readJson(path.join(overlapsDir, 'thanos-reading-order.json'));
  const payload = await readJson(path.join(dataDir, 'thanos_reading_order.json'));
  const manifest = await readJson(path.join(dataDir, 'curated-lists.json'));
  const markdown = await readFile(path.join(dataDir, 'orders', 'thanos-reading-order.md'), 'utf8');
  const exclusions = [
    "Logan's Run #6",
    'Spidey Super Stories #39',
    'Deathlok #16',
    'Silver Sable & The Wild Pack #4',
    'Silver Sable & The Wild Pack #5',
    'Nomad #7',
    'Sleepwalker #18',
  ];
  const sparseIssueIds = [18261, 18262, 18263, 12648, 12650, 12651, 12652, 18925, 18926, 18927, 18929, 23490];
  const resolvedPositions = [
    [114, 18261],
    [115, 18262],
    [116, 18263],
    [117, 12650],
    [118, 12651],
    [119, 12652],
    [125, 18925],
    [126, 18926],
    [127, 18927],
    [128, 18929],
    [137, 12648],
    [176, 23490],
  ];

  assert.doesNotThrow(() => validateFrozenPacket(packet));
  assert.deepEqual({
    occurrences: packet.sourceOccurrenceCount,
    identities: packet.rows.length + packet.sourceGaps.length,
    published: packet.rows.length,
    exclusions: packet.sourceGaps.length,
    repeats: packet.repeatedSourceReferences.length,
  }, {
    occurrences: 321,
    identities: 279,
    published: 272,
    exclusions: 7,
    repeats: 42,
  });
  assert.deepEqual(packet.sourceGaps.map((gap) => gap.sourceIssueReference), exclusions);
  assert.ok(packet.sourceGaps.every((gap) => gap.kind === 'availability-exclusion' && gap.status === 'closed'));
  assert.deepEqual(report.sourceCounts, mapping.relationshipReview.sourceCounts);
  assert.equal(report.comparisonCount, 138);
  assert.equal(mapping.relationshipReview.dispositions.length, 138);
  assert.equal(mapping.rows.length, 272);
  assert.deepEqual(
    mapping.rows
      .filter((row) => sparseIssueIds.includes(Number(row.selectedIssueId)))
      .map((row) => [row.sourcePosition, Number(row.selectedIssueId)]),
    resolvedPositions,
  );
  assert.equal(payload.items.length, 272);
  assert.equal(manifest.lists.find((entry) => entry.id === packet.id).expect, 272);
  assert.deepEqual(
    payload.items.filter((item) => sparseIssueIds.includes(item.issueId)).map((item) => item.issueId).sort((a, b) => a - b),
    [...sparseIssueIds].sort((a, b) => a - b),
  );
  for (const exclusion of exclusions) {
    assert.equal(markdown.includes(exclusion), false, `${exclusion} leaked into the published checklist`);
  }
});

for (const [id, orderSource] of [
  ['empyre', /retained \[Comic Book Herald Empyre checklist\]\([^)]+\), retrieved 2026-08-22/],
  ['blood-hunt', /supplied checklist transcription attributed to .*Comic Book Herald.*, received 2026-11-26, not a fresh page retrieval/],
]) {
  test(`${id} checklist trail distinguishes the order source from offline comic evidence`, async () => {
    const mapping = await readJson(path.join(mappingsDir, `${id}.json`));
    const markdown = buildMarkdown(mapping);
    const checklist = await readFile(path.join(dataDir, 'orders', `${id}.md`), 'utf8');
    assert.match(markdown, orderSource, id);
    assert.ok(markdown.includes(`](${mapping.sourceUrl})`), id);
    assert.match(markdown, /retained provider and published data/, id);
    assert.match(markdown, /offline export credited to werhsdnas of the Continuity Guide Discord/, id);
    assert.equal(markdown, checklist.replace(/\r\n/g, '\n'), id);
  });
}

test('repeated source references stay explicit, canonical, fresh, and unique', () => {
  const evidence = genericEvidence({ withRepeat: true });
  assert.doesNotThrow(() => validateFrozenPacket(evidence.packet));
  assert.deepEqual(sourcePositionsForPacket(evidence.packet), [1, 3]);
  assert.equal(evidence.mapping.approvedSourceCount, 3);
  assert.deepEqual(evidence.mapping.rows.map((row) => row.sourcePosition), [1, 3]);
  assert.doesNotThrow(() => assertApprovedRelationshipReview(evidence));

  const markdown = buildMarkdown(evidence.mapping);
  assert.match(markdown, /3 issue occurrences, including 1 intentional repeat.*lists each distinct comic once at its first source occurrence/);
  assert.match(markdown, /No source commentary or images are copied\./);
  assert.equal(parseChecklist(markdown).entries.length, 2);

  const oldPacket = genericPacket();
  assert.equal(Object.hasOwn(oldPacket, 'sourceOccurrenceCount'), false);
  assert.equal(packetDigestFor(oldPacket), oldPacket.packetDigest);
  assert.equal(buildMarkdown(genericEvidence().mapping).includes('intentional repeats'), false);

  const groupedMapping = structuredClone(evidence.mapping);
  groupedMapping.rows[0].sourceGroup = 'First source section';
  groupedMapping.rows[1].sourceGroup = 'Second source section';
  const groupedMarkdown = buildMarkdown(groupedMapping);
  assert.match(groupedMarkdown, /## First source section\n- \[ \]/);
  assert.match(groupedMarkdown, /## Second source section\n- \[ \]/);

  const halfPresent = structuredClone(evidence.packet);
  delete halfPresent.repeatedSourceReferences;
  halfPresent.packetDigest = packetDigestFor(halfPresent);
  assert.throws(() => validateFrozenPacket(halfPresent), /must appear together/i);

  const inverseHalfPresent = structuredClone(evidence.packet);
  delete inverseHalfPresent.sourceOccurrenceCount;
  inverseHalfPresent.packetDigest = packetDigestFor(inverseHalfPresent);
  assert.throws(() => validateFrozenPacket(inverseHalfPresent), /must appear together/i);

  const empty = structuredClone(evidence.packet);
  empty.repeatedSourceReferences = [];
  empty.sourceOccurrenceCount = 2;
  empty.packetDigest = packetDigestFor(empty);
  assert.throws(() => validateFrozenPacket(empty), /must be a non-empty array/i);

  const wrongCount = structuredClone(evidence.packet);
  wrongCount.sourceOccurrenceCount = 4;
  wrongCount.packetDigest = packetDigestFor(wrongCount);
  assert.throws(() => validateFrozenPacket(wrongCount), /must equal exact rows plus supplemental source rows/i);

  const forward = structuredClone(evidence.packet);
  forward.repeatedSourceReferences[0].canonicalRow = 2;
  forward.packetDigest = packetDigestFor(forward);
  assert.throws(() => validateFrozenPacket(forward), /must target an earlier canonical row/i);

  const duplicatePosition = structuredClone(evidence.packet);
  duplicatePosition.sourceOccurrenceCount = 4;
  duplicatePosition.repeatedSourceReferences.push({
    ...structuredClone(duplicatePosition.repeatedSourceReferences[0]),
    canonicalRow: 1,
  });
  duplicatePosition.packetDigest = packetDigestFor(duplicatePosition);
  assert.throws(() => validateFrozenPacket(duplicatePosition), /duplicate repeated source position/i);

  const outOfRangePosition = structuredClone(evidence.packet);
  outOfRangePosition.repeatedSourceReferences[0].sourcePosition = 4;
  outOfRangePosition.packetDigest = packetDigestFor(outOfRangePosition);
  assert.throws(() => validateFrozenPacket(outOfRangePosition), /outside the source occurrence count/i);

  const outOfRangeCanonicalRow = structuredClone(evidence.packet);
  outOfRangeCanonicalRow.repeatedSourceReferences[0].canonicalRow = 3;
  outOfRangeCanonicalRow.packetDigest = packetDigestFor(outOfRangeCanonicalRow);
  assert.throws(() => validateFrozenPacket(outOfRangeCanonicalRow), /must name a canonical packet row/i);

  const identityMismatch = structuredClone(evidence.packet);
  identityMismatch.repeatedSourceReferences[0].issueNumber = '2';
  identityMismatch.packetDigest = packetDigestFor(identityMismatch);
  assert.throws(() => validateFrozenPacket(identityMismatch), /issueNumber differs from canonical row/i);

  const missingField = structuredClone(evidence.packet);
  delete missingField.repeatedSourceReferences[0].sourceIssueReference;
  missingField.packetDigest = packetDigestFor(missingField);
  assert.throws(() => validateFrozenPacket(missingField), /missing required fields: sourceIssueReference/i);

  const emptyIssueReference = structuredClone(evidence.packet);
  emptyIssueReference.repeatedSourceReferences[0].sourceIssueReference = ' ';
  emptyIssueReference.packetDigest = packetDigestFor(emptyIssueReference);
  assert.throws(() => validateFrozenPacket(emptyIssueReference), /sourceIssueReference must be a non-empty string/i);

  const invalidRangeReference = structuredClone(evidence.packet);
  invalidRangeReference.repeatedSourceReferences[0].sourceRangeReference = 42;
  invalidRangeReference.packetDigest = packetDigestFor(invalidRangeReference);
  assert.throws(() => validateFrozenPacket(invalidRangeReference), /sourceRangeReference must be a non-empty string/i);

  const unsupportedField = structuredClone(evidence.packet);
  unsupportedField.repeatedSourceReferences[0].reason = 'Already represented';
  unsupportedField.packetDigest = packetDigestFor(unsupportedField);
  assert.throws(() => validateFrozenPacket(unsupportedField), /unsupported fields: reason/i);

  const accidentalDuplicate = genericPacket();
  accidentalDuplicate.rows[1] = structuredClone(accidentalDuplicate.rows[0]);
  accidentalDuplicate.packetDigest = packetDigestFor(accidentalDuplicate);
  assert.throws(() => validateFrozenPacket(accidentalDuplicate), /duplicate canonical packet identity/i);

  const stalePacket = structuredClone(evidence.packet);
  stalePacket.repeatedSourceReferences[0].sourceRangeReference = 'Changed later';
  assert.throws(() => validateFrozenPacket(stalePacket), /packet digest is stale/i);

  const wrongPosition = genericEvidence({ withRepeat: true });
  wrongPosition.mapping.rows[1].sourcePosition = 2;
  refreshEvidenceDigests(wrongPosition);
  assert.throws(
    () => assertApprovedRelationshipReview(wrongPosition),
    /mapping row 2 sourcePosition differs from its frozen packet/i,
  );

  const wrongApprovedCount = genericEvidence({ withRepeat: true });
  wrongApprovedCount.mapping.approvedSourceCount = 2;
  refreshEvidenceDigests(wrongApprovedCount);
  assert.throws(
    () => assertApprovedRelationshipReview(wrongApprovedCount),
    /approvedSourceCount differs from its frozen source occurrence count/i,
  );

  const declaredLegacyPositions = structuredClone(evidence.packet);
  declaredLegacyPositions.rows[0].sourcePosition = 1;
  declaredLegacyPositions.rows[1].sourcePosition = 3;
  declaredLegacyPositions.packetDigest = packetDigestFor(declaredLegacyPositions);
  assert.doesNotThrow(() => validateFrozenPacket(declaredLegacyPositions));

  const driftedLegacyPosition = structuredClone(declaredLegacyPositions);
  driftedLegacyPosition.rows[1].sourcePosition = 4;
  driftedLegacyPosition.packetDigest = packetDigestFor(driftedLegacyPosition);
  assert.throws(
    () => validateFrozenPacket(driftedLegacyPosition),
    /outside the source occurrence count|do not cover the source occurrence count/i,
  );

  const divergentMirror = genericEvidence({ withRepeat: true });
  divergentMirror.mapping.repeatedSourceReferences[0].sourceRangeReference = 'Different source block';
  refreshEvidenceDigests(divergentMirror);
  assert.throws(
    () => assertApprovedRelationshipReview(divergentMirror),
    /mapping source position evidence differs from its frozen packet/i,
  );
});

test('excluded source rows conserve exact positions without changing legacy packets', () => {
  const packet = packetForOccurrenceShape(2, []);
  delete packet.repeatedSourceReferences;
  packet.sourceOccurrenceCount = 3;
  packet.excludedSourceRows = [{
    sourcePosition: 2,
    sourceIssueReference: 'Licensed Tie-In #1',
    reason: 'User-approved guide-scoped exclusion.',
    decisionScope: 'test-release',
  }];
  packet.packetDigest = packetDigestFor(packet);
  assert.doesNotThrow(() => validateFrozenPacket(packet));
  assert.deepEqual(sourcePositionsForPacket(packet), [1, 3]);
  assert.equal(sourceOccurrenceCountFor(packet), 3);

  const wrongCount = structuredClone(packet);
  wrongCount.sourceOccurrenceCount = 2;
  wrongCount.packetDigest = packetDigestFor(wrongCount);
  assert.throws(
    () => validateFrozenPacket(wrongCount),
    /exact rows plus supplemental source rows/i,
  );

  const duplicatePosition = structuredClone(packet);
  duplicatePosition.sourceOccurrenceCount = 4;
  duplicatePosition.excludedSourceRows.push({
    ...duplicatePosition.excludedSourceRows[0],
    sourceIssueReference: 'Licensed Tie-In #2',
  });
  duplicatePosition.packetDigest = packetDigestFor(duplicatePosition);
  assert.throws(
    () => validateFrozenPacket(duplicatePosition),
    /duplicate supplemental source position/i,
  );

  const unordered = structuredClone(packet);
  unordered.sourceOccurrenceCount = 4;
  unordered.excludedSourceRows = [
    { ...unordered.excludedSourceRows[0], sourcePosition: 3 },
    {
      ...unordered.excludedSourceRows[0],
      sourcePosition: 2,
      sourceIssueReference: 'Licensed Tie-In #2',
    },
  ];
  unordered.packetDigest = packetDigestFor(unordered);
  assert.throws(() => validateFrozenPacket(unordered), /must be in sourcePosition order/i);

  const unsupported = structuredClone(packet);
  unsupported.excludedSourceRows[0].marvelIssueId = 1;
  unsupported.packetDigest = packetDigestFor(unsupported);
  assert.throws(() => validateFrozenPacket(unsupported), /unsupported fields: marvelIssueId/i);

  const missingScope = structuredClone(packet);
  delete missingScope.excludedSourceRows[0].decisionScope;
  missingScope.packetDigest = packetDigestFor(missingScope);
  assert.throws(() => validateFrozenPacket(missingScope), /missing required fields: decisionScope/i);

  const legacy = genericPacket();
  assert.equal(Object.hasOwn(legacy, 'sourceOccurrenceCount'), false);
  assert.equal(Object.hasOwn(legacy, 'excludedSourceRows'), false);
  assert.deepEqual(sourcePositionsForPacket(legacy), [1, 2]);
});

test('gap-tolerant checklists omit unresolved positions when the manifest counts exact rows', () => {
  const mapping = genericEvidence().mapping;
  mapping.rows[0].sourceGroup = 'First section';
  mapping.rows[1].sourcePosition = 3;
  mapping.rows[1].sourceGroup = 'Second section';
  mapping.sourceGaps = [{
    sourcePosition: 2,
    sourceIssueReference: 'Missing Issue #1',
    sourceRangeReference: null,
    sourceGroup: 'Gap-only section',
  }];
  const gaps = structuredClone(mapping.sourceGaps);

  const markdown = buildMarkdown(mapping);
  const parsed = parseChecklist(markdown);
  assert.deepEqual(parsed.entries.map((entry) => String(entry.issueId)), ['9001', '9002']);
  assert.deepEqual(parsed.unresolved, []);
  assert.doesNotMatch(markdown, /Missing Issue #1|Gap-only section/);
  assert.match(markdown, /## First section\n- \[ \]/);
  assert.match(markdown, /## Second section\n- \[ \]/);
  assert.deepEqual(mapping.sourceGaps, gaps);
});

test('a trade-level anthology expansion is bound to the packet and mapping digests', () => {
  const packet = genericPacket();
  const previousPacketDigest = packet.packetDigest;
  packet.sourceExpansion = {
    kind: 'trade-anthology-index',
    name: 'League of Comic Geeks',
    url: 'https://leagueofcomicgeeks.com/comic/9488865/realm-of-kings-hc',
    retrievedAt: '2026-11-07',
  };
  packet.packetDigest = packetDigestFor(packet);
  assert.notEqual(packet.packetDigest, previousPacketDigest);
  assert.doesNotThrow(() => validateFrozenPacket(packet));

  const mapping = genericMapping(packet);
  const previousMappingDigest = mapping.mappingDigest;
  mapping.sourceExpansion = structuredClone(packet.sourceExpansion);
  mapping.mappingDigest = mappingDigestFor(mapping);
  assert.notEqual(mapping.mappingDigest, previousMappingDigest);
  assert.doesNotThrow(() => assertMappingMatchesPacketOccurrences(packet, mapping));

  const changed = structuredClone(mapping);
  changed.sourceExpansion.url = 'https://example.com/another-index';
  assert.notEqual(mappingDigestFor(changed), mapping.mappingDigest);
  assert.throws(
    () => assertMappingMatchesPacketOccurrences(packet, changed),
    /mapping source expansion differs from its frozen packet/i,
  );
  delete changed.sourceExpansion;
  assert.throws(
    () => assertMappingMatchesPacketOccurrences(packet, changed),
    /mapping source expansion differs from its frozen packet/i,
  );

  for (const [field, value] of [
    ['kind', 'unrecognized'],
    ['name', ' '],
    ['name', '<script>'],
    ['url', 'http://example.com/index'],
    ['url', 'https://example.com/index)'],
    ['retrievedAt', 'not-a-date'],
    ['retrievedAt', '2026-02-31'],
  ]) {
    const invalid = structuredClone(packet);
    invalid.sourceExpansion[field] = value;
    invalid.packetDigest = packetDigestFor(invalid);
    assert.throws(() => validateFrozenPacket(invalid), /sourceExpansion/i);
  }
  const unexpected = structuredClone(packet);
  unexpected.sourceExpansion.extra = 'unsupported';
  unexpected.packetDigest = packetDigestFor(unexpected);
  assert.throws(() => validateFrozenPacket(unexpected), /sourceExpansion.*unsupported fields/i);
});

test('a trade-level anthology checklist credits its numbered index without claiming CBH issue order', () => {
  const mapping = genericEvidence().mapping;
  const historical = buildMarkdown(mapping);
  assert.match(historical, /transcribes only issue-bearing references/);

  mapping.sourceExpansion = {
    kind: 'trade-anthology-index',
    name: 'League of Comic Geeks',
    url: 'https://leagueofcomicgeeks.com/comic/9488865/realm-of-kings-hc',
    retrievedAt: '2026-11-07',
  };
  const markdown = buildMarkdown(mapping);
  assert.match(markdown, /Comic Book Herald.*collected editions rather than a complete issue sequence/);
  assert.match(markdown, /\[League of Comic Geeks\]\(https:\/\/leagueofcomicgeeks\.com\/comic\/9488865\/realm-of-kings-hc\)/);
  assert.match(markdown, /2026-11-07/);
  assert.match(markdown, /not verified as the physical order/);
  assert.doesNotMatch(markdown, /transcribes only issue-bearing references|preserves its source order/);
  assert.deepEqual(parseChecklist(markdown).entries.map((entry) => String(entry.issueId)), ['9001', '9002']);
});

test('gap-tolerant repeat notes distinguish resolved comics from omitted gaps', () => {
  const mapping = genericEvidence({ withRepeat: true }).mapping;
  mapping.sourceOccurrenceCount = 4;
  mapping.sourceGaps = [{
    sourcePosition: 4,
    sourceIssueReference: 'Missing Issue #1',
    sourceRangeReference: null,
  }];

  const markdown = buildMarkdown(mapping);
  assert.match(markdown, /each resolved comic once at its first source occurrence/);
  assert.doesNotMatch(markdown, /Missing Issue #1/);
  assert.deepEqual(parseChecklist(markdown).entries.map((entry) => String(entry.issueId)), ['9001', '9002']);
});

test('existing Thanos checklist keeps its exact issue sequence and excludes its recorded gaps', async () => {
  const id = 'thanos-reading-order';
  const mapping = await readJson(path.join(mappingsDir, `${id}.json`));
  const shipped = parseChecklist(await readFile(path.join(dataDir, 'orders', `${id}.md`), 'utf8'));
  const generated = parseChecklist(buildMarkdown(mapping));

  assert.equal(mapping.sourceGaps.length, 7);
  assert.equal(mapping.approvedManifest.expect, mapping.rows.length);
  assert.deepEqual(generated.unresolved, []);
  assert.deepEqual(generated.entries.map((entry) => entry.issueId), shipped.entries.map((entry) => entry.issueId));
});

test('checklist gap copy normalizes each typographic dash independently', () => {
  const mapping = genericEvidence().mapping;
  mapping.sourceGaps = [{
    sourcePosition: 3,
    sourceIssueReference: 'Gap \u2013 source \u2014 #1',
    sourceRangeReference: null,
  }];
  mapping.approvedManifest.expect = mapping.rows.length + mapping.sourceGaps.length;
  const markdown = buildMarkdown(mapping);
  assert.match(markdown, /- \[ \] Gap - source - #1 <!-- mrt:source-occurrence=3 -->/);
  assert.deepEqual(parseChecklist(markdown).unresolved.map((entry) => entry.sourceKey), ['3']);
});

test('the three blocked source shapes reconstruct one unique first-occurrence sequence', () => {
  const ironMan = packetForOccurrenceShape(813, [
    {
      sourcePosition: 716,
      canonicalRow: 708,
      sourceIssueReference: 'Tony Stark: Iron Man #15',
      canonicalRangeReference: 'Tony Stark: Iron Man #12 to #16',
      repeatedRangeReference: 'Tony Stark: Iron Man #15 to #19',
      normalizedSeriesTitle: 'Tony Stark: Iron Man',
      seriesYear: 2018,
      issueNumber: '15',
    },
    {
      sourcePosition: 717,
      canonicalRow: 709,
      sourceIssueReference: 'Tony Stark: Iron Man #16',
      canonicalRangeReference: 'Tony Stark: Iron Man #12 to #16',
      repeatedRangeReference: 'Tony Stark: Iron Man #15 to #19',
      normalizedSeriesTitle: 'Tony Stark: Iron Man',
      seriesYear: 2018,
      issueNumber: '16',
    },
  ]);
  const oldManLogan = packetForOccurrenceShape(96, [
    {
      sourcePosition: 47,
      canonicalRow: 39,
      sourceIssueReference: 'Old Man Logan #19',
      canonicalRangeReference: 'Old Man Logan #14 to #19',
      repeatedRangeReference: 'Old Man Logan #19 to #25',
      normalizedSeriesTitle: 'Old Man Logan',
      seriesYear: 2016,
      issueNumber: '19',
    },
    {
      sourcePosition: 60,
      canonicalRow: 52,
      sourceIssueReference: 'Old Man Logan #25',
      canonicalRangeReference: 'Old Man Logan #19 to #25',
      repeatedRangeReference: 'Old Man Logan #25 to #30',
      normalizedSeriesTitle: 'Old Man Logan',
      seriesYear: 2016,
      issueNumber: '25',
    },
  ]);
  const planetHulkRows = [27, 29, 31, 34, 36];
  const planetHulk = packetForOccurrenceShape(104, planetHulkRows.map((canonicalRow, index) => ({
    sourcePosition: 39 + index,
    canonicalRow,
    sourceIssueReference: `World War Hulk #${index + 1}`,
    canonicalRangeReference: 'The explicit Greg Pak interleaved order',
    repeatedRangeReference: 'World War Hulk #1 to #5',
    normalizedSeriesTitle: 'World War Hulk',
    seriesYear: 2007,
    issueNumber: String(index + 1),
  })));

  for (const packet of [ironMan, oldManLogan, planetHulk]) {
    assert.doesNotThrow(() => validateFrozenPacket(packet));
    assert.equal(
      packet.sourceOccurrenceCount,
      packet.rows.length + packet.repeatedSourceReferences.length,
    );
  }
  const ironPositions = sourcePositionsForPacket(ironMan);
  assert.equal(ironPositions[709], 710);
  assert.equal(ironPositions[715], 718);
  const oldManPositions = sourcePositionsForPacket(oldManLogan);
  assert.equal(oldManPositions[38], 39);
  assert.equal(oldManPositions[46], 48);
  assert.equal(oldManPositions[51], 53);
  assert.equal(oldManPositions[58], 61);
  const planetPositions = sourcePositionsForPacket(planetHulk);
  assert.equal(planetPositions[35], 36);
  assert.equal(planetPositions[38], 44);
});

test('the approved Comic Book Herald packet stays exact through every generated surface', async () => {
  const manifest = await readJson(path.join(dataDir, 'curated-lists.json'));
  const catalog = await readJson(path.join(dataDir, 'catalog.json'));
  const inventory = await readJson(path.join(root, 'scripts', 'data', 'cbh-modern-inventory.json'));
  assert.equal(
    existingEntriesForPacket(manifest.lists, PACKET_IDS).length,
    manifest.lists.length - PACKET_IDS.length,
  );

  for (const id of PACKET_IDS) {
    const mapping = await readJson(path.join(mappingsDir, `${id}.json`));
    const approved = manifestEntryForMapping(mapping);
    const manifestEntry = manifest.lists.find((entry) => entry.id === id);
    const catalogEntry = catalog.lists.find((entry) => entry.id === id);
    const markdown = await readFile(path.join(dataDir, 'orders', approved.sourceFile), 'utf8');
    const parsed = parseChecklist(markdown);
    const generated = await readJson(path.join(dataDir, approved.out));
    const expectedIds = mappingIds(mapping);
    const inventoryEntry = inventory.find((entry) => entry.id === id);
    const candidatesById = new Map(mapping.candidateMetadata.map((candidate) => (
      [String(candidate.id), candidate]
    )));

    assert.ok(manifestEntry, `${id} is missing from the curated manifest`);
    assert.ok(catalogEntry, `${id} is missing from the generated catalog`);
    assert.equal(mapping.reviewStatus, 'approved');
    assert.equal(inventoryEntry.deliveryStatus, 'shipped');
    assert.deepEqual(inventoryEntry.catalogIds, [id]);
    assert.deepEqual(inventoryEntry.overlapIds, []);
    assert.match(inventoryEntry.reason, /^Shipped:/);
    for (const row of mapping.rows) {
      const candidate = candidatesById.get(String(row.selectedIssueId));
      if (!candidate?.manualSeriesSelection) continue;
      assert.equal(candidate.manualSeriesSelectionApproved, true, `${id} has an unapproved series-title mismatch`);
      assert.equal(row.manualSeriesSelectionApproved, true, `${id} row lacks explicit manual series approval`);
      assert.ok(row.note.trim(), `${id} manual series selection has no note`);
    }
    assert.equal(mapping.packetReview, '.copilot-tracking/reviews/logs/2026-08-21/modern-marvel-continuity-guides-packet-review.md');
    assert.deepEqual(withoutDiscoveryTags(descriptionRevisions.undoEntry(manifestEntry)), approved, `${id} manifest fields differ from the approved packet`);
    assert.equal(Object.hasOwn(manifestEntry, 'coverSourcePosition'), false);
    assert.equal(Object.hasOwn(manifestEntry, 'coverSourceReference'), false);
    assert.equal(parsed.unresolved.length, 0, `${id} has unresolved Markdown rows`);
    assert.equal(/^## /m.test(markdown), false, `${id} invents an unapproved grouping heading`);
    assert.deepEqual(parsed.entries.map((entry) => String(entry.issueId)), expectedIds, `${id} Markdown sequence drifted`);
    assert.deepEqual(generated.items.map((item) => String(item.issueId)), expectedIds, `${id} generated sequence drifted`);
    assert.equal(generated.count, expectedIds.length);
    assert.equal(generated.placeholders, 0);
    assert.deepEqual(generated.unresolved, []);
    assert.deepEqual(
      generated.items.map((item) => String(item.number)),
      mapping.rows.map((row) => String(row.issueNumber)),
      `${id} generated issue numbers differ from the approved mapping`,
    );
    assert.equal(catalogEntry.count, expectedIds.length);
    assert.equal(catalogEntry.source, mapping.sourceUrl);
    assert.equal(catalogEntry.sourceOrigin, "Compiled for this project from Comic Book Herald's guide");
    assert.equal(catalogEntry.sourceLicense, null);
    assert.equal(catalogEntry.coverIssueId, approved.coverIssueId);
  }
});

test('authoring requires one clean overlap row for every expected order identity', () => {
  const expectedOrderIds = ['existing-order', 'packet-peer'];
  const valid = {
    candidateCount: 1,
    comparisonCount: 2,
    comparisons: expectedOrderIds.map((orderId) => ({
      orderId,
      relationship: 'none',
      sharedCount: 0,
      sharedIds: [],
    })),
  };

  assert.doesNotThrow(() => assertCompleteOverlapReport(valid, {
    candidateId: 'candidate',
    candidateCount: 1,
    expectedOrderIds,
  }));
  assert.throws(() => assertCompleteOverlapReport({
    ...valid,
    comparisons: [],
  }, {
    candidateId: 'candidate',
    candidateCount: 1,
    expectedOrderIds,
  }), /overlap report is incomplete/i);
  assert.throws(() => assertCompleteOverlapReport({
    ...valid,
    comparisons: [
      valid.comparisons[0],
      { ...valid.comparisons[1], orderId: 'unexpected-order' },
    ],
  }, {
    candidateId: 'candidate',
    candidateCount: 1,
    expectedOrderIds,
  }), /overlap report is incomplete/i);
});

test('the original authored packet keeps its identities, sequence, and pre-publication overlap evidence', async () => {
  const manifest = await readJson(path.join(dataDir, 'curated-lists.json'));
  const packetSet = new Set(PACKET_IDS);
  const packetRecords = [];
  const existingRecords = [];
  const packetIssueIds = [];

  for (const entry of historicalReadingChoiceManifest(manifest).lists) {
    const generated = await readJson(path.join(dataDir, entry.out));
    const record = {
      id: entry.id,
      url: entry.sourcePage,
      selectedIssueIds: historicalReadingChoiceIssueIds(entry.id, generated.items.map((item) => String(item.issueId))),
      catalogIds: [entry.id],
    };
    if (packetSet.has(entry.id)) {
      packetRecords.push(record);
      packetIssueIds.push(...record.selectedIssueIds);
    } else {
      existingRecords.push(record);
    }
  }

  assert.equal(packetRecords.length, 10);
  assert.equal(packetIssueIds.length, 238);
  assert.equal(new Set(packetIssueIds).size, 238);
  assert.doesNotThrow(() => validateBatchNoDuplicates(packetRecords, existingRecords));
  const allowedOverlaps = new Map([
    ['axis', [
      {
        orderId: 'white-tiger-ava-ayala',
        relationship: 'partial',
        sharedCount: 4,
        sharedIds: ['48592', '51049', '51550', '51158'],
      },
    ]],
  ]);

  for (const id of PACKET_IDS) {
    const report = await readJson(path.join(overlapsDir, `${id}.json`));
    assert.equal(report.comparisonCount, 135, `${id} overlap boundary changed`);
    assert.equal(report.candidateCount, packetRecords.find((record) => record.id === id).selectedIssueIds.length);
    assert.equal(report.comparisons.length, 135);
    const allowed = allowedOverlaps.get(id) ?? [];
    assert.ok(report.comparisons.every((comparison) => {
      const expected = allowed.find((entry) => entry.orderId === comparison.orderId);
      if (expected) {
        return comparison.relationship === expected.relationship
          && comparison.sharedCount === expected.sharedCount
          && JSON.stringify(comparison.sharedIds) === JSON.stringify(expected.sharedIds);
      }
      return comparison.relationship === 'none'
        && comparison.sharedCount === 0
        && comparison.sharedIds.length === 0;
    }), `${id} has an unapproved semantic overlap`);
  }
});

test('Wolverine reauthoring preserves the exact published manifest and rejects drift', async () => {
  const id = 'wolverine-reading-order';
  const published = await readJson(path.join(dataDir, 'curated-lists.json'));
  const mapping = await readJson(path.join(mappingsDir, `${id}.json`));
  const entry = manifestEntryForMapping(mapping);
  const anchor = { beforeId: 'hope-summers-reading-order' };

  assert.deepEqual(mergePublishedWolverineCorrection(published, entry, anchor), published);
  assert.throws(() => mergePublishedWolverineCorrection(published, entry, { beforeId: 'xmen-claremont' }),
    /catalog chronology anchor xmen-claremont is missing/);
  assert.throws(() => mergePublishedWolverineCorrection(published, entry,
    { beforeId: 'winter-soldier-bucky-barnes-reading-order' }), /published manifest has changed/i);
  assert.throws(() => mergePublishedWolverineCorrection(published, { ...entry, name: 'Changed' }, anchor),
    /published manifest preimage/i);
  assert.throws(() => mergePublishedWolverineCorrection(published, {
    ...entry, description: descriptionRevisions.afterEntry(entry).description,
  }, anchor), /published manifest preimage/i);
});

test('Wolverine gap delta rejects incomplete peer scope and cannot reuse the historical route', async () => {
  const id = 'wolverine-reading-order';
  const flag = `--wolverine-gap-delta=${'a'.repeat(64)}`;
  const digest = wolverineGapDeltaDigestFromArgs([flag]);
  assert.equal(includeLaterFromArgs([flag, '--include-later']), true);
  assert.throws(() => wolverineGapDeltaDigestFromArgs([flag, flag]), /once/);
  assert.throws(() => wolverineGapDeltaDigestFromArgs(['--wolverine-gap-delta']), /reviewed-sha256/);
  await assert.rejects(authorPacket([id], {
    wolverineGapDeltaDigest: digest, includeLater: true,
    peerIds: ['civil-war-to-secret-invasion', 'world-war-hulk', 'secret-wars-2015-event-tie-ins'],
  }), /exact approved successor peer set/);
  await assert.rejects(authorPacket([id], {
    wolverineGapDeltaDigest: digest, wolverine18PeerEvidence: true, includeLater: true,
  }), /cannot be combined/);
  await assert.rejects(authorPacket([id]), /explicit reviewed correction route/);
  const winterSoldier = 'winter-soldier-bucky-barnes-reading-order';
  await assert.rejects(authorPacket([winterSoldier], {
    wolverineGapDeltaDigest: digest, includeLater: true, peerIds: ['secret-wars-2015-event-tie-ins'],
  }), /exact approved successor peer set/);
  await assert.rejects(authorPacket(['runaways-reading-order'], {
    wolverineGapDeltaDigest: digest, includeLater: true,
  }), /one reviewed gap-delta guide/);
  await assert.rejects(authorPacket(['emma-frost-reading-order'], {
    wolverineGapDeltaDigest: digest, includeLater: true, peerIds: ['hope-summers-reading-order'],
  }), /exact approved successor peer set/);
  await assert.rejects(authorPacket(['hope-summers-reading-order'], {
    wolverineGapDeltaDigest: digest, includeLater: true,
  }), /exact approved successor peer set/);
});

test('gap delta CLI forwards one metadata cache and refuses it on any other route', async () => {
  const cache = '--metadata-cache=provider-cache';
  const flag = `--wolverine-gap-delta=${'a'.repeat(64)}`;
  assert.equal(includeLaterFromArgs([flag, cache, '--include-later']), true);
  assert.equal(metadataCacheDirFromArgs([flag, cache]), path.resolve('provider-cache'));
  assert.equal(metadataCacheDirFromArgs([flag]), null);
  assert.throws(() => metadataCacheDirFromArgs([cache, cache]), /once/);
  assert.throws(() => metadataCacheDirFromArgs(['--metadata-cache=']), /once/);
  await assert.rejects(authorPacket(['future-event'], {
    metadataCacheDir: path.resolve('provider-cache'),
  }), /only read by a reviewed gap delta/);
});

test('approved generic evidence stays current through named chronology insertion', () => {
  const evidence = genericEvidence();
  assert.doesNotThrow(() => assertApprovedRelationshipReview(evidence));
  assert.deepEqual(authorIdsFromArgs(['--only=future-event']), ['future-event']);
  assert.deepEqual(peerIdsFromArgs(['--peer=peer-event']), ['peer-event']);
  assert.equal(wolverine18PeerEvidenceFromArgs(['--wolverine-18-peer-evidence']), true);
  assert.equal(wolverine18PeerEvidenceFromArgs([]), false);
  assert.throws(
    () => wolverine18PeerEvidenceFromArgs(['--wolverine-18-peer-evidence', '--wolverine-18-peer-evidence']),
    /at most once/i,
  );
  const wolverinePeers = [
    'civil-war-to-secret-invasion',
    'world-war-hulk',
    'secret-wars-2015-event-tie-ins',
  ];
  const peerPaths = wolverine18PeerMappingPaths(wolverinePeers, {
    packetIds: ['wolverine-reading-order'],
    root: path.resolve('.'),
  });
  assert.deepEqual([...peerPaths.keys()], wolverinePeers);
  assert.ok([...peerPaths.values()].every((file) => (
    path.relative(path.resolve('.'), file).startsWith(path.join('scripts', 'data', 'cbh-source-ledgers'))
  )));
  assert.throws(
    () => wolverine18PeerMappingPaths(wolverinePeers.slice(1), {
      packetIds: ['wolverine-reading-order'],
      root: path.resolve('.'),
    }),
    /exact approved peer set/i,
  );
  assert.throws(
    () => wolverine18PeerMappingPaths(wolverinePeers, {
      packetIds: ['other-guide'],
      root: path.resolve('.'),
    }),
    /only valid/i,
  );
  assert.equal(includeLaterFromArgs(['--only=future-event']), false);
  assert.equal(includeLaterFromArgs(['--only=future-event', '--include-later']), true);
  assert.equal(includeLaterFromArgs(['--only=wolverine-reading-order', '--wolverine-18-peer-evidence']), false);
  assert.deepEqual(laterOrderIdsForAuthor(true), []);
  assert.equal(laterOrderIdsForAuthor(false), CBH_LATER_ORDER_IDS);
  assert.throws(
    () => includeLaterFromArgs(['--include-later', '--include-later']),
    /at most once/i,
  );
  assert.throws(() => includeLaterFromArgs(['--unknown']), /unknown author option/i);
  const entry = manifestEntryForMapping(evidence.mapping);
  const merged = mergePacketEntries(
    [{ id: 'before' }, { id: 'chronology-anchor' }, { id: 'after' }],
    [entry],
    { 'future-event': evidence.packet.insertionAnchor },
  );
  assert.deepEqual(merged.map((item) => item.id), [
    'before',
    'future-event',
    'chronology-anchor',
    'after',
  ]);
});

test('one-guide authoring keeps a shipped external peer outside the reviewed library', async () => {
  const tempDir = await mkdtemp(path.join(tmpdir(), 'mrt-author-peer-'));
  const mappingsDir = path.join(tempDir, 'mappings');
  const overlapsDir = path.join(tempDir, 'overlaps');
  const packetsDir = path.join(tempDir, 'packets');
  const ordersDir = path.join(tempDir, 'orders');
  const payloadDir = path.join(tempDir, 'payloads');
  const manifestFile = path.join(tempDir, 'curated-lists.json');
  const inventoryFile = path.join(tempDir, 'inventory.json');

  try {
    await Promise.all([
      mkdir(mappingsDir),
      mkdir(overlapsDir),
      mkdir(packetsDir),
      mkdir(ordersDir),
      mkdir(payloadDir),
    ]);
    const evidence = genericEvidence({ withPeer: true, withRepeat: true });
    const peerMapping = structuredClone(evidence.peerMappings[0]);
    const parentUrl = 'https://www.comicbookherald.com/future-cosmic/';
    evidence.packet.inventoryId = 'future-cosmic';
    evidence.packet.sourceUrl = `${parentUrl}future-event/`;
    evidence.packet.proposedManifest.sourcePage = evidence.packet.sourceUrl;
    evidence.packet.sourceExpansion = {
      kind: 'trade-anthology-index',
      name: 'League of Comic Geeks',
      url: 'https://leagueofcomicgeeks.com/comic/9488865/realm-of-kings-hc',
      retrievedAt: '2026-11-07',
    };
    const inventoryRecord = {
      id: evidence.packet.inventoryId,
      url: parentUrl,
      disposition: 'grouped-variant',
      childSources: [{
        id: evidence.packet.id,
        url: evidence.packet.sourceUrl,
        retrievedAt: '2026-08-22',
      }],
    };
    const manifestEntry = (id, out, sourcePage) => ({
      id,
      name: id,
      description: `The ${id} fixture.`,
      type: 'event',
      depth: 'complete',
      beginner: false,
      group: null,
      groupName: null,
      variant: null,
      sourceFile: `${id}.md`,
      sourcePage,
      sourceOrigin: "Compiled for this project from Comic Book Herald's guide",
      sourceLicense: null,
      out,
      characters: ['Tester'],
      keywords: [id],
      expect: 1,
      timeline: 2025,
      coverIssueId: 1,
    });
    const existingEntry = manifestEntry(
      'existing',
      'existing.json',
      'https://www.comicbookherald.com/existing/',
    );
    const peerEntry = manifestEntry(
      'peer-event',
      'peer_event.json',
      'https://www.comicbookherald.com/peer-event/',
    );
    const manifest = { version: 1, lists: [existingEntry, peerEntry], paths: [] };
    const libraryDigest = libraryDigestFor(
      { ...manifest, lists: [existingEntry] },
      [{ id: 'existing', issueIds: ['7001'] }],
    );

    evidence.packet.insertionAnchor = { beforeId: 'existing' };
    evidence.packet.packetDigest = packetDigestFor(evidence.packet);
    Object.assign(evidence.mapping, {
      inventoryId: evidence.packet.inventoryId,
      sourceUrl: evidence.packet.sourceUrl,
      sourceExpansion: structuredClone(evidence.packet.sourceExpansion),
      packetDigest: evidence.packet.packetDigest,
      proposedManifest: structuredClone(evidence.packet.proposedManifest),
      approvedManifest: structuredClone(evidence.packet.proposedManifest),
    });
    evidence.mapping.mappingDigest = mappingDigestFor(evidence.mapping);
    Object.assign(evidence.report, {
      packetDigest: evidence.packet.packetDigest,
      mappingDigest: evidence.mapping.mappingDigest,
      libraryDigest,
    });
    evidence.report.reportDigest = reportDigestFor(evidence.report);
    Object.assign(evidence.mapping.relationshipReview, {
      reportDigest: evidence.report.reportDigest,
      packetDigest: evidence.packet.packetDigest,
      mappingDigest: evidence.mapping.mappingDigest,
      libraryDigest,
    });
    evidence.mapping.relationshipReview.approvalDigest = approvalDigestFor(
      evidence.mapping.relationshipReview,
    );

    await Promise.all([
      writeFile(
        path.join(packetsDir, 'future-event.json'),
        JSON.stringify(evidence.packet),
        'utf8',
      ),
      writeFile(
        path.join(mappingsDir, 'future-event.json'),
        JSON.stringify(evidence.mapping),
        'utf8',
      ),
      writeFile(
        path.join(mappingsDir, 'peer-event.json'),
        JSON.stringify(peerMapping),
        'utf8',
      ),
      writeFile(
        path.join(overlapsDir, 'future-event.json'),
        JSON.stringify(evidence.report),
        'utf8',
      ),
      writeFile(manifestFile, JSON.stringify(manifest), 'utf8'),
      writeFile(
        inventoryFile,
        JSON.stringify([inventoryRecord]),
        'utf8',
      ),
      writeFile(
        path.join(payloadDir, 'existing.json'),
        JSON.stringify({ items: [{ issueId: 7001 }] }),
        'utf8',
      ),
      writeFile(
        path.join(payloadDir, 'peer_event.json'),
        JSON.stringify({ items: [{ issueId: 9001 }, { issueId: 9002 }] }),
        'utf8',
      ),
    ]);

    const summary = await authorPacket(['future-event'], {
      publicationRoot: tempDir,
      mappingsDir,
      overlapsDir,
      packetsDir,
      ordersDir,
      manifestFile,
      payloadDir,
      peerIds: ['peer-event'],
      inventoryPaths: [inventoryFile],
    });
    assert.deepEqual(summary, { guides: 1, rows: 2, manifestEntries: 3 });
    const checklist = await readFile(path.join(ordersDir, 'future-event.md'), 'utf8');
    assert.match(checklist, /League of Comic Geeks/);
    assert.match(checklist, /not verified as the physical order/);
    const authoredManifest = JSON.parse(await readFile(manifestFile, 'utf8'));
    assert.deepEqual(
      authoredManifest.lists.find((entry) => entry.id === 'peer-event'),
      peerEntry,
    );
    await writeFile(
      path.join(payloadDir, 'future_event.json'),
      JSON.stringify({ items: [{ issueId: 9001 }, { issueId: 9002 }] }),
      'utf8',
    );
    await writeFile(
      inventoryFile,
      JSON.stringify([{
        ...inventoryRecord,
        childSources: [{ ...inventoryRecord.childSources[0], url: `${parentUrl}different-source/` }],
      }]),
      'utf8',
    );
    await assert.rejects(
      () => authorPacket(['future-event'], {
        publicationRoot: tempDir,
        mappingsDir,
        overlapsDir,
        packetsDir,
        ordersDir,
        manifestFile,
        payloadDir,
        peerIds: ['peer-event'],
        inventoryPaths: [inventoryFile],
      }),
      /source URL differs from inventory/i,
    );
    for (const [records, expected] of [
      [[], /unknown inventory record/i],
      [[inventoryRecord, inventoryRecord], /ambiguous inventory source identity/i],
      [[{ ...inventoryRecord, id: 'another-parent' }], /registered child source belongs to a different inventory record/i],
      [[inventoryRecord, { id: evidence.packet.id, url: 'https://www.comicbookherald.com/another-source/' }], /ambiguous inventory source identity/i],
    ]) {
      await writeFile(inventoryFile, JSON.stringify(records), 'utf8');
      await assert.rejects(
        () => authorPacket(['future-event'], {
          publicationRoot: tempDir,
          mappingsDir,
          overlapsDir,
          packetsDir,
          ordersDir,
          manifestFile,
          payloadDir,
          peerIds: ['peer-event'],
          inventoryPaths: [inventoryFile],
        }),
        expected,
      );
    }
    await writeFile(
      inventoryFile,
      JSON.stringify([inventoryRecord]),
      'utf8',
    );

    const wrongPosition = {
      ...evidence,
      mapping: structuredClone(evidence.mapping),
      report: structuredClone(evidence.report),
    };
    wrongPosition.mapping.rows[1].sourcePosition = 2;
    refreshEvidenceDigests(wrongPosition);
    await writeFile(
      path.join(mappingsDir, 'future-event.json'),
      JSON.stringify(wrongPosition.mapping),
      'utf8',
    );
    await writeFile(
      path.join(overlapsDir, 'future-event.json'),
      JSON.stringify(wrongPosition.report),
      'utf8',
    );
    await assert.rejects(
      () => authorPacket(['future-event'], {
        publicationRoot: tempDir,
        mappingsDir,
        overlapsDir,
        packetsDir,
        ordersDir,
        manifestFile,
        payloadDir,
        peerIds: ['peer-event'],
        inventoryPaths: [inventoryFile],
      }),
      /mapping row 2 sourcePosition differs from its frozen packet/i,
    );
    await writeFile(
      path.join(mappingsDir, 'future-event.json'),
      JSON.stringify(evidence.mapping),
      'utf8',
    );
    await writeFile(
      path.join(overlapsDir, 'future-event.json'),
      JSON.stringify(evidence.report),
      'utf8',
    );

    const stalePeer = structuredClone(peerMapping);
    stalePeer.rows[0].selectedIssueId = 9999;
    await writeFile(
      path.join(mappingsDir, 'peer-event.json'),
      JSON.stringify(stalePeer),
      'utf8',
    );
    await assert.rejects(
      () => authorPacket(['future-event'], {
        publicationRoot: tempDir,
        mappingsDir,
        overlapsDir,
        packetsDir,
        ordersDir,
        manifestFile,
        payloadDir,
        peerIds: ['peer-event'],
        inventoryPaths: [inventoryFile],
      }),
      /mapping digest is stale/i,
    );
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test('exact relationships have no approval path', () => {
  const evidence = genericEvidence({ relationship: 'exact', dispositionAuthority: 'human' });
  assert.throws(
    () => assertApprovedRelationshipReview(evidence),
    /exactly duplicates.+no approval path/i,
  );
});

test('either subset direction can pass only with central authority', () => {
  for (const relationship of ['candidate-subset', 'existing-subset']) {
    const approved = genericEvidence({ relationship, dispositionAuthority: 'stronger-model' });
    assert.doesNotThrow(() => assertApprovedRelationshipReview(approved));
    const worker = genericEvidence({ relationship, dispositionAuthority: 'lower-cost-worker' });
    assert.throws(
      () => assertApprovedRelationshipReview(worker),
      /unauthorized authority type/i,
    );
  }
});

test('partial overlap requires stronger-model or human disposition', () => {
  const approved = genericEvidence({ relationship: 'partial', dispositionAuthority: 'human' });
  assert.doesNotThrow(() => assertApprovedRelationshipReview(approved));
  const policyOnly = genericEvidence({ relationship: 'partial', dispositionAuthority: 'policy' });
  assert.throws(
    () => assertApprovedRelationshipReview(policyOnly),
    /unauthorized authority type/i,
  );
});

test('authoring rejects packet, mapping, report, library, or peer freshness drift', () => {
  const sourceDrift = genericEvidence();
  sourceDrift.packet.sourceBoundary = 'A changed source boundary.';
  assert.throws(() => assertApprovedRelationshipReview(sourceDrift), /packet digest is stale/i);

  const mappingDrift = genericEvidence();
  mappingDrift.mapping.rows[0].selectedIssueId = 9999;
  assert.throws(() => assertApprovedRelationshipReview(mappingDrift), /mapping digest is stale/i);

  const reportDrift = genericEvidence();
  reportDrift.report.comparisons[0].sharedCount = 2;
  assert.throws(() => assertApprovedRelationshipReview(reportDrift), /report digest is stale/i);

  const libraryDrift = genericEvidence();
  libraryDrift.currentLibraryDigest = 'd'.repeat(64);
  assert.throws(() => assertApprovedRelationshipReview(libraryDrift), /library changed/i);

  const peerDrift = genericEvidence({ withPeer: true });
  peerDrift.peerMappings[0].rows[0].selectedIssueId = 9999;
  assert.throws(() => assertApprovedRelationshipReview(peerDrift), /mapping digest is stale/i);
});

test('authoring rejects disposition or approved-manifest drift after approval', () => {
  const dispositionDrift = genericEvidence();
  dispositionDrift.mapping.relationshipReview.dispositions[0].rationale = 'Changed later.';
  assert.throws(() => assertApprovedRelationshipReview(dispositionDrift), /approval digest is stale/i);

  const manifestDrift = genericEvidence();
  manifestDrift.mapping.approvedManifest.name = 'Changed later';
  assert.throws(() => assertApprovedRelationshipReview(manifestDrift), /approved manifest differs/i);
});

test('checklist and vendoring preserve the distinct Age of Ultron #10AI epilogue', async () => {
  const { vendorIssueItem } = await import('../scripts/vendor-orders.mjs');
  const mapping = genericEvidence().mapping;
  for (const [index, issueId, issueNumber] of [[0, 45908, '10'], [1, 47072, '10AI']]) {
    Object.assign(mapping.rows[index], {
      issueNumber,
      metadataIssueNumber: '10',
      candidateIssueId: issueId,
      candidateIssueIds: [String(issueId)],
      selectedIssueId: issueId,
      marvelIssueUrl: `https://www.marvel.com/comics/issue/${issueId}/age_of_ultron_2013_10`,
      resolvedIssueTitle: `Age of Ultron (2013) #${issueNumber}`,
    });
  }
  const parsed = parseChecklist(buildMarkdown(mapping));
  assert.deepEqual(parsed.entries.map(({ issueId, title }) => [Number(issueId), title]), [
    [45908, 'Age of Ultron (2013) #10'],
    [47072, 'Age of Ultron (2013) #10AI'],
  ]);
  const provider = {
    title: 'Age of Ultron (2013) #10',
    issueNumber: '10',
    seriesId: 900,
  };
  const items = parsed.entries.map((entry) => vendorIssueItem(entry, provider));
  assert.deepEqual(items.map(({ issueId, title, number }) => [issueId, title, number]), [
    [45908, 'Age of Ultron (2013) #10', '10'],
    [47072, 'Age of Ultron (2013) #10AI', '10AI'],
  ]);
  assert.equal(provider.title, 'Age of Ultron (2013) #10');
  assert.equal(provider.issueNumber, '10');
});

test('checklist title translations retain reviewed source and provider-number forms', async () => {
  const { checklistTitleForRow } = await import('../scripts/lib/cbh-checklist-title.mjs');
  for (const [file, issueId, expected] of [
    ['monsters-unleashed', 62507, 'Avengers (2016) #1.MU'],
    ['star-lord-reading-order', 62818, 'Free Comic Book Day (All-New Guardians of the Galaxy) (2017) #0'],
    ['falcon-sam-wilson-captain-america-reading-order', 45879, 'Avengers Assemble (2012) #15'],
    ['question-of-the-week-do-you-have-a-hulk-reading-order', 48652, 'Indestructible Hulk (2012) #17'],
  ]) {
    const mapping = await readJson(path.join(mappingsDir, `${file}.json`));
    const row = mapping.rows.find((entry) => entry.selectedIssueId === issueId);
    assert.ok(row, `${file} issue ${issueId} is missing`);
    assert.equal(checklistTitleForRow(row), expected);
  }
});

function decimationBackupEvidence() {
  const { packet, mapping } = genericEvidence();
  const ids = [
    15874, 15800, 15921, 15958, 15937, 15920, 16102, 16142, 16120,
    16101, 16442, 16504, 16467, 16440, 16443, 16505, 16441,
  ];
  const range = 'X-Men: Endangered Species (One-shot, back-up issues)';
  const gap = structuredClone(genericGapPacket().sourceGaps[0]);
  gap.sourcePosition = 28;
  gap.evidenceDigest = gapEvidenceDigestFor(gap);
  const base = packet.rows[0];
  const rows = Array.from({ length: 73 }, (_, index) => index + 1)
    .filter((position) => position !== 28 && position !== 29)
    .map((position) => ({
      ...base,
      sourcePosition: position,
      sourceIssueReference: `Fixture #${position}`,
      sourceRangeReference: position >= 57 ? range : null,
      normalizedSeriesTitle: 'Fixture',
      issueNumber: String(position),
      candidateIssueId: position >= 57 ? ids[position - 57] : 9000 + position,
    }));
  const sourceUrl = 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/guide-part-5-decimation/';
  const sourceExpansion = {
    kind: 'backup-story-index',
    note: 'Endangered Species continues in the backup stories of the 16 comics after its one-shot. Their main stories are separate.',
    oneShotSourcePosition: 57,
    backupSourcePositions: Array.from({ length: 16 }, (_, index) => index + 58),
    indexes: [
      {
        name: 'Comic Book Reading Orders',
        url: 'https://comicbookreadingorders.com/marvel/events/x-men-endangered-species-reading-order/',
        retrievedAt: '2026-12-07',
      },
      {
        name: 'UncannyXMen.net',
        url: 'https://uncannyxmen.net/story-arc/endangered-species',
        retrievedAt: '2026-12-07',
      },
    ],
  };
  Object.assign(packet, {
    id: 'decimation',
    inventoryId: 'decimation',
    sourceUrl,
    sourceOccurrenceCount: 73,
    canonicalSourcePositions: true,
    sourceGaps: [gap],
    repeatedSourceReferences: [{
      sourcePosition: 29,
      canonicalRow: 1,
      sourceIssueReference: rows[0].sourceIssueReference,
      sourceRangeReference: 'Fixture #1 repeated',
      normalizedSeriesTitle: rows[0].normalizedSeriesTitle,
      seriesYear: rows[0].seriesYear,
      issueNumber: rows[0].issueNumber,
    }],
    expectedCount: rows.length,
    rows,
    sourceExpansion,
  });
  Object.assign(packet.proposedManifest, {
    id: packet.id,
    sourceFile: 'decimation.md',
    sourcePage: sourceUrl,
    out: 'decimation.json',
    expect: rows.length,
  });
  packet.packetDigest = packetDigestFor(packet);
  const mappedRows = rows.map((row) => ({
    ...row,
    resolutionStatus: 'exact',
    candidateIssueIds: [String(row.candidateIssueId)],
    selectedIssueId: row.candidateIssueId,
    selectedIssueIds: [row.candidateIssueId],
    marvelIssueUrl: `https://www.marvel.com/comics/issue/${row.candidateIssueId}/fixture`,
    resolvedIssueTitle: `Fixture (2026) #${row.issueNumber}`,
    note: 'Exact fixture identity.',
  }));
  Object.assign(mapping, {
    id: packet.id,
    inventoryId: packet.inventoryId,
    sourceUrl,
    packetDigest: packet.packetDigest,
    sourceExpansion: structuredClone(sourceExpansion),
    sourceOccurrenceCount: packet.sourceOccurrenceCount,
    approvedSourceCount: packet.sourceOccurrenceCount,
    sourceGaps: structuredClone(packet.sourceGaps),
    repeatedSourceReferences: structuredClone(packet.repeatedSourceReferences),
    proposedManifest: structuredClone(packet.proposedManifest),
    approvedManifest: structuredClone(packet.proposedManifest),
    candidateMetadata: mappedRows.map((row) => ({
      id: row.selectedIssueId,
      issueTitle: row.resolvedIssueTitle,
      detailUrl: row.marvelIssueUrl,
    })),
    rows: mappedRows,
  });
  mapping.mappingDigest = mappingDigestFor(mapping);
  return { packet, mapping, ids };
}

test('Decimation backup indexes bind their exact canonical rows, evidence and existing occurrences', () => {
  const { packet, mapping, ids } = decimationBackupEvidence();
  assert.doesNotThrow(() => validateFrozenPacket(packet));
  assert.doesNotThrow(() => assertMappingMatchesPacketOccurrences(packet, mapping));
  assert.deepEqual(sourcePositionsForPacket(packet).filter((position) => position >= 57),
    Array.from({ length: 17 }, (_, index) => index + 57));
  assert.deepEqual(mapping.rows.filter((row) => row.sourcePosition >= 57)
    .map((row) => row.selectedIssueId), ids);
  assert.deepEqual(packet.sourceGaps.map((gap) => gap.sourcePosition), [28]);
  assert.deepEqual(packet.repeatedSourceReferences.map((row) => row.sourcePosition), [29]);

  const changed = structuredClone(mapping);
  changed.sourceExpansion.indexes[0].url = 'https://example.com/other-index';
  assert.notEqual(mappingDigestFor(changed), mapping.mappingDigest);
  assert.throws(() => assertMappingMatchesPacketOccurrences(packet, changed),
    /mapping source expansion differs from its frozen packet/i);
  for (const mutate of [
    (value) => { value.rows.find((row) => row.sourcePosition === 58).selectedIssueId = 99999; },
    (value) => { value.rows.find((row) => row.sourcePosition === 58).resolutionStatus = 'ambiguous'; },
    (value) => { value.rows.find((row) => row.sourcePosition === 58).sourceRangeReference = 'Another source'; },
    (value) => { value.rows.find((row) => row.sourcePosition === 58).sourceIssueReference = 'Another issue'; },
  ]) {
    const invalid = structuredClone(mapping);
    mutate(invalid);
    invalid.mappingDigest = mappingDigestFor(invalid);
    assert.throws(() => assertMappingMatchesPacketOccurrences(packet, invalid), /sourceExpansion/i);
  }
});

test('Decimation backup indexes reject unreviewed shapes and unrelated source positions', () => {
  const { packet } = decimationBackupEvidence();
  for (const mutate of [
    (value) => { value.id = 'another-guide'; },
    (value) => { value.sourceExpansion.note = 'Different note.'; },
    (value) => { value.sourceExpansion.oneShotSourcePosition = 56; },
    (value) => { value.sourceExpansion.backupSourcePositions[4] = 63; },
    (value) => { value.sourceExpansion.backupSourcePositions.pop(); },
    (value) => { value.sourceExpansion.indexes.pop(); },
    (value) => { value.sourceExpansion.indexes[1].url = value.sourceExpansion.indexes[0].url; },
    (value) => { value.sourceExpansion.indexes[0].url = 'http://example.com/index'; },
    (value) => { value.sourceExpansion.indexes[0].retrievedAt = '2026-02-31'; },
    (value) => { value.sourceExpansion.indexes[0].extra = 'unsupported'; },
    (value) => { value.sourceExpansion.extra = 'unsupported'; },
    (value) => { value.rows.find((row) => row.sourcePosition === 57).candidateIssueId = 99999; },
    (value) => { value.rows.find((row) => row.sourcePosition === 73).candidateIssueId = 99999; },
    (value) => { value.rows.find((row) => row.sourcePosition === 58).sourceRangeReference = null; },
  ]) {
    const invalid = structuredClone(packet);
    mutate(invalid);
    invalid.packetDigest = packetDigestFor(invalid);
    assert.throws(() => validateFrozenPacket(invalid), /sourceExpansion/i);
  }
});

test('Decimation indexed backup rows cannot lose their source-expansion evidence', () => {
  const { packet, mapping } = decimationBackupEvidence();
  delete packet.sourceExpansion;
  delete mapping.sourceExpansion;
  packet.packetDigest = packetDigestFor(packet);
  mapping.packetDigest = packet.packetDigest;
  mapping.mappingDigest = mappingDigestFor(mapping);
  assert.throws(() => validateFrozenPacket(packet), /sourceExpansion.*required/i);
  assert.throws(() => assertMappingMatchesPacketOccurrences(packet, mapping), /sourceExpansion.*required/i);

  const oneShotOnly = decimationBackupEvidence().packet;
  delete oneShotOnly.sourceExpansion;
  oneShotOnly.rows = oneShotOnly.rows.filter((row) => row.sourcePosition <= 57);
  oneShotOnly.sourceOccurrenceCount = 57;
  oneShotOnly.expectedCount = oneShotOnly.rows.length;
  oneShotOnly.proposedManifest.expect = oneShotOnly.rows.length;
  oneShotOnly.packetDigest = packetDigestFor(oneShotOnly);
  assert.doesNotThrow(() => validateFrozenPacket(oneShotOnly));

  const misplacedBackup = structuredClone(oneShotOnly);
  misplacedBackup.rows.find((row) => row.sourcePosition === 10).candidateIssueId = 15800;
  misplacedBackup.packetDigest = packetDigestFor(misplacedBackup);
  assert.throws(() => validateFrozenPacket(misplacedBackup), /sourceExpansion.*required/i);
});

test('Decimation backup checklist credits both indexes without attributing their sequence to CBH', () => {
  const { mapping, ids } = decimationBackupEvidence();
  const markdown = buildMarkdown(mapping);
  for (const index of mapping.sourceExpansion.indexes) {
    assert.ok(markdown.includes(`[${index.name}](${index.url})`));
    assert.ok(markdown.includes(index.retrievedAt));
  }
  assert.ok(markdown.includes(mapping.sourceExpansion.note));
  assert.match(markdown, /Comic Book Herald.*one-shot.*unspecified.*backup/i);
  assert.match(markdown, /indexes.*identify.*16.*comics/i);
  assert.doesNotMatch(markdown, /transcribes only issue-bearing references|preserves its source order/);
  const parsed = parseChecklist(markdown);
  assert.deepEqual(parsed.unresolved, []);
  assert.equal(parsed.entries.length, 71);
  assert.deepEqual(parsed.entries.slice(-17).map((entry) => Number(entry.issueId)), ids);
  assert.equal(parsed.entries.some((entry) => entry.sourceKey === '28' || entry.sourceKey === '29'), false);
});

test('Decimation reader credits and note come from its reviewed expansion', () => {
  const { mapping } = decimationBackupEvidence();
  const entry = manifestEntryForMapping(mapping);
  assert.deepEqual(entry.sourceCredits, [
    { name: 'Comic Book Herald', url: mapping.sourceUrl },
    {
      name: 'UncannyXMen.net',
      url: 'https://uncannyxmen.net/story-arc/endangered-species',
    },
    {
      name: 'Comic Book Reading Orders',
      url: 'https://comicbookreadingorders.com/marvel/events/x-men-endangered-species-reading-order/',
    },
  ]);
  assert.equal(entry.readingNote, mapping.sourceExpansion.note);
  assert.equal(Object.hasOwn(mapping.approvedManifest, 'sourceCredits'), false);
  assert.equal(Object.hasOwn(mapping.approvedManifest, 'readingNote'), false);

  const invalid = structuredClone(mapping);
  invalid.sourceExpansion.indexes[0].url = 'https://example.test/unreviewed';
  assert.throws(() => manifestEntryForMapping(invalid), /sourceExpansion/i);
  const ordinary = manifestEntryForMapping(genericEvidence().mapping);
  assert.equal(Object.hasOwn(ordinary, 'sourceCredits'), false);
  assert.equal(Object.hasOwn(ordinary, 'readingNote'), false);
});

test('Decimation backup authoring carries the reviewed credits and note through the manifest', async (t) => {
  const tmp = await mkdtemp(path.join(tmpdir(), 'decimation-credit-'));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const options = {
    publicationRoot: tmp,
    mappingsDir: path.join(tmp, 'mappings'),
    packetsDir: path.join(tmp, 'packets'),
    overlapsDir: path.join(tmp, 'overlaps'),
    ordersDir: path.join(tmp, 'orders'),
    payloadDir: path.join(tmp, 'payloads'),
    manifestFile: path.join(tmp, 'manifest.json'),
    inventoryPaths: [path.join(tmp, 'inventory.json')],
    includeLater: true,
  };
  await Promise.all(['mappingsDir', 'packetsDir', 'overlapsDir', 'ordersDir', 'payloadDir']
    .map((key) => mkdir(options[key])));
  const { packet, mapping } = decimationBackupEvidence();
  const anchor = {
    ...packet.proposedManifest,
    id: 'chronology-anchor',
    name: 'Chronology Anchor',
    sourceFile: 'chronology-anchor.md',
    sourcePage: 'https://www.comicbookherald.com/chronology-anchor/',
    out: 'chronology_anchor.json',
    expect: 1,
    coverIssueId: 7001,
  };
  const manifest = { version: 1, lists: [anchor], paths: [] };
  const put = (file, value) => writeFile(file, JSON.stringify(value), 'utf8');
  const mappingFile = path.join(options.mappingsDir, 'decimation.json');
  await Promise.all([
    put(options.manifestFile, manifest),
    put(options.inventoryPaths[0], [{
      id: packet.id, url: packet.sourceUrl, disposition: 'new-order', deliveryStatus: 'ready',
    }]),
    put(path.join(options.payloadDir, anchor.out), { items: [{ issueId: 7001 }] }),
    put(path.join(options.packetsDir, 'decimation.json'), packet),
    put(mappingFile, mapping),
  ]);
  const report = await buildReportForMapping(mappingFile, [], {
    manifestFile: options.manifestFile, payloadDir: options.payloadDir, excludedOrderIds: [],
  });
  const reviewer = {
    authorityType: 'human',
    authorityIdentity: 'fixture-reviewer',
    rationale: 'Fixture review of every comparison.',
    reviewedAt: '2026-12-07T12:00:00Z',
  };
  const relationshipReview = {
    ...reviewer,
    reportDigest: report.reportDigest,
    packetDigest: report.packetDigest,
    mappingDigest: report.mappingDigest,
    libraryDigest: report.libraryDigest,
    peerDigests: report.peerDigests,
    sourceCounts: report.sourceCounts,
    dispositions: report.comparisons.map(({ orderId, relationship }) => ({
      ...reviewer, orderId, relationship, decision: 'approved',
    })),
  };
  relationshipReview.approvalDigest = approvalDigestFor(relationshipReview);
  mapping.relationshipReview = relationshipReview;
  await Promise.all([
    put(mappingFile, mapping),
    put(path.join(options.overlapsDir, 'decimation.json'), report),
  ]);

  await authorPacket(['decimation'], options);
  const authored = await readJson(options.manifestFile);
  const entry = authored.lists.find((list) => list.id === 'decimation');
  const expected = manifestEntryForMapping(mapping);
  assert.deepEqual(entry.sourceCredits, expected.sourceCredits);
  assert.equal(entry.readingNote, mapping.sourceExpansion.note);
  const parsed = parseManifest(authored);
  assert.deepEqual(parsed.errors, []);
  const normalized = parsed.entries.find((list) => list.id === 'decimation');
  assert.deepEqual(normalized.sourceCredits, expected.sourceCredits);
  assert.equal(normalized.readingNote, mapping.sourceExpansion.note);
  const checklist = await readFile(path.join(options.ordersDir, 'decimation.md'), 'utf8');
  for (const index of mapping.sourceExpansion.indexes) assert.ok(checklist.includes(index.url));
});

// Siege was the first packet whose only resolution is exact-issue, and on #1626 its generated
// mapping failed approval twice until the resolutions and the row's selectionNote were copied in by
// hand. Regenerating offline from its approved candidate metadata must now pass unaided.
test('generated mappings keep every packet gap resolution and each row selection note', async () => {
  const [siege] = await selectPreparationGuides(['siege-tie-ins']);
  const packet = await readJson(path.join(root, 'scripts', 'data', 'cbh-packets', 'siege-tie-ins.json'));
  const approved = await readJson(path.join(mappingsDir, 'siege-tie-ins.json'));
  const seriesById = new Map();
  for (const candidate of approved.candidateMetadata) {
    const body = seriesById.get(candidate.seriesId)
      ?? { series_id: candidate.seriesId, series_name: candidate.apiSeriesName, items: [] };
    body.items.push({
      id: candidate.id,
      title: candidate.issueTitle,
      issueNumber: candidate.issueNumber,
      seriesId: candidate.seriesId,
      detailUrl: candidate.detailUrl,
      onSaleDate: candidate.onSaleDate,
    });
    seriesById.set(candidate.seriesId, body);
  }
  const generated = await resolveMapping(buildPreparedGuideMapping(siege, seriesById));
  assert.deepEqual(packet.sourceGapResolutions.map((entry) => entry.resolutionKind), ['exact-issue']);
  assert.deepEqual(generated.sourceGapResolutions, packet.sourceGapResolutions);
  const noted = packet.rows.findIndex((row) => row.selectionNote != null);
  assert.ok(noted >= 0);
  assert.equal(generated.rows[noted].selectionNote, packet.rows[noted].selectionNote);
  assert.doesNotThrow(() => assertMappingMatchesPacketOccurrences(packet, generated));

  const withoutResolutions = structuredClone(generated);
  delete withoutResolutions.sourceGapResolutions;
  assert.throws(
    () => assertMappingMatchesPacketOccurrences(packet, withoutResolutions),
    /source position evidence differs/,
  );
  const changedNote = structuredClone(generated);
  changedNote.rows[noted].selectionNote = 'A different note.';
  assert.throws(
    () => assertMappingMatchesPacketOccurrences(packet, changedNote),
    /mapping selectionNote differs/,
  );

  const [serviceOnly, unresolved] = await selectPreparationGuides([
    'carnage-best-of',
    'abomination-reading-order',
  ]);
  assert.ok(serviceOnly.sourceGapResolutions.length > 0);
  assert.ok(serviceOnly.sourceGapResolutions.every((entry) => entry.resolutionKind === 'exact-service-issue'));
  assert.deepEqual(
    buildPreparedGuideMapping(serviceOnly, new Map()).sourceGapResolutions,
    serviceOnly.sourceGapResolutions,
  );
  assert.equal(Object.hasOwn(unresolved, 'sourceGapResolutions'), false);
  assert.equal(Object.hasOwn(buildPreparedGuideMapping(unresolved, new Map()), 'sourceGapResolutions'), false);
});
