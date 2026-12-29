import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { normalizeTitle } from '../../src/js/lib/markdown.js';
import { validateOwnerExternalSupplement } from './owner-external-supplement.mjs';
import { mappedTrackingId, serviceIdentityFor } from './cbh-service-identity.mjs';

export const GUIDE_TYPES = Object.freeze([
  'event',
  'era',
  'sub-guide',
  'bridge',
  'fast-track',
  'commerce',
  'character-run', 'creator-run',
]);

export const DISPOSITIONS = Object.freeze([
  'new-order',
  'reuse-existing',
  'grouped-variant',
  'path-source',
  'deferred',
  'excluded',
]);

export const DELIVERY_STATUSES = Object.freeze([
  'pending',
  'ready',
  'shipped',
  'blocked',
  'not-applicable',
]);

export const BASELINE_COUNT = 86;
export const CHARACTER_INVENTORY_COUNT = 147;
export const CBH_SOURCE_PROVIDER = Object.freeze({
  id: 'comic-book-herald',
  hosts: Object.freeze(['www.comicbookherald.com']),
  sourceOrigin: "Compiled for this project from Comic Book Herald's guide",
  requireSourceProvider: false,
  requireSourceContentSha256: false,
});

const CHARACTER_DISPOSITIONS = new Set([
  'deferred',
  'excluded',
  'blocked',
  'pilot-approved',
  'reuse-existing',
]);
const CHARACTER_BOUNDARY_STATUSES = new Set(['exact-page-snapshot']);
const CHARACTER_HORIZON_STATUSES = new Set([
  'blocked-exact-resolution-not-run',
  'blocked-confirmed-post-horizon',
  'approved',
]);

const SHA256_PATTERN = /^[a-f0-9]{64}$/;
const APPROVED_SOURCE_GAP_RESOLUTION_DIGESTS = Object.freeze({
  'black-panther-reading-order': 'd480030993cbe988f32f6790d055794bed9e202b0d4dbb726ab5247890fbacc8',
  'black-widow-reading-order': '78f1e66f89f8d6f6978b0882439b04d8115e351929b93efc0130f3617d8f6e7c',
  'daredevil-reading-order': 'a5819df38fcbd69a9458b91c88d1d6f689c8ba6555e033e6fd93cd3d218c41bd',
  'doctor-strange-reading-order': '1e5d157c9ec42832a76e0528cbe2cf906a3a11eb4ccead4482c8b00ce15dddaf',
  'fantastic-four-reading-order': '9edb15a15d2daae057b551c64570d3318b13e3a4fc47dca6d2504a0d985d7a91',
  'guardians-of-the-galaxy-reading-order': 'ae93f928584d214a8d264a0240ea1d8da4245611bd43277c911bcad83933270b',
  'inhumans-reading-order': '1489ca1efdcba7791fc70e217832169b8d99f1668539fc9d21c110b4a46ddec1',
  'loki-reading-order': '59de316b6547f728eb75fd03ba8717ebb9cbf294f30404e31d02d5906e25962b',
  'magneto-reading-order': 'aeb7c9f6144a8ba1b4147fd27ba409f5ff7d3a7f63009f2910d9c44f6fe5435a',
  'miles-morales-spider-man-reading-order': '5ac28ac2d1c370959a4942e87f084420c9b843265414340b1ac7c60bd4423138',
  'moon-knight-reading-order': 'e1342b2943ee2db2671993941fc23f0d73bd42f77c2101c10003fc78a4e06f1a',
  'question-of-the-week-do-you-have-a-hulk-reading-order': '22760b123ee3ae117804aca77d71fe3aef76a456f9406debc53666e0571d3097',
  'silver-surfer-reading-order': '2fad8b1d3f31882844786b3a7051b48e559e7d94afdb3e936fdf83e88d263a92',
  'the-defenders-reading-order': '6428c9ed9818c1eaa45868a110fe274f1c115343076c0a3658ed964e4121a656',
  'venom-reading-order': '746da4b4bef2a0c8694f98f7415e81c99efc814c8ad370fb3c79c5d371715b11',
  'x-force-reading-order': '5dd58f5d27ed93ef250159b61f2d3b05da1a836ecd539d6569ec6950abfddb43',
  'young-avengers-reading-order': '0c2621d439fefec99e51d775f856908db0497c643b5fef5f2af13fba8bef88f3',
});
const PACKET_FIELDS = new Set([
  'schemaVersion',
  'id',
  'inventoryId',
  'sourceUrl',
  'sourceSection',
  'parentSource',
  'sourceRetrievedAt',
  'sourceProvider',
  'sourceContentSha256',
  'sourceIssueBearingBlocksSha256',
  'sourceBoundary',
  'sourceExpansion',
  'excludedSourceReferences',
  'excludedSourceRows',
  'sourceOccurrenceCount',
  'canonicalSourcePositions',
  'repeatedSourceReferences',
  'nonCountingSourceReferences',
  'sourceGaps',
  'sourceGapResolutions',
  'expectedCount',
  'proposedManifest',
  'sectionalGuide',
  'insertionAnchor',
  'sourceReview',
  'rows',
  'packetDigest',
]);
const MAPPING_DIGEST_FIELDS = Object.freeze([
  'id',
  'inventoryId',
  'placeholderIdentityMode',
  'packetDigest',
  'sourceUrl',
  'sourceSection',
  'parentSource',
  'sourceRetrievedAt',
  'sourceProvider',
  'sourceContentSha256',
  'sourceExpansion',
  'sourceRetrievalStatus',
  'approvedSourceCount',
  'excludedSourceReferences',
  'excludedSourceRows',
  'sourceOccurrenceCount',
  'repeatedSourceReferences',
  'nonCountingSourceReferences',
  'findOnlySourcePositions',
  'sourceGaps',
  'sourceGapResolutions',
  'sectionalPart',
  'proposedManifest',
  'candidateMetadata',
  'rows',
]);
const REPEATED_SOURCE_REFERENCE_FIELDS = new Set([
  'sourcePosition',
  'canonicalRow',
  'canonicalGapPosition',
  'canonicalGapSourcePosition',
  'sourceIssueReference',
  'sourceRangeReference',
  'normalizedSeriesTitle',
  'seriesYear',
  'issueNumber',
]);
const EXCLUDED_SOURCE_ROW_FIELDS = new Set([
  'sourcePosition',
  'sourceIssueReference',
  'reason',
  'decisionScope',
]);
const EXCLUDED_SOURCE_ROW_OPTIONAL_FIELDS = new Set([
  'normalizedSeriesTitle',
  'issueNumber',
  'reviewedSeriesId',
  'lookupResult',
  'exclusionKind',
  'evidenceDigest',
]);
const RICH_EXCLUDED_SOURCE_ROW_FIELDS = Object.freeze([
  'normalizedSeriesTitle',
  'issueNumber',
  'reviewedSeriesId',
  'lookupResult',
  'exclusionKind',
  'evidenceDigest',
]);
const SOURCE_GAP_FIELDS = new Set([
  'sourcePosition',
  'sourceIssueReference',
  'sourceRangeReference',
  'sourceGroup',
  'normalizedSeriesTitle',
  'seriesYear',
  'issueNumber',
  'kind',
  'status',
  'checkedAt',
  'auditBasis',
  'evidenceSources',
  'evidenceDigest',
]);
const SOURCE_GAP_OPTIONAL_FIELDS = new Set(['sourceGroup']);
const GAP_EVIDENCE_SOURCE_FIELDS = new Set(['kind', 'url', 'retrievedAt']);
const SOURCE_GAP_RESOLUTION_FIELDS = new Set([
  'sourcePosition',
  'previousSourceIssueReference',
  'previousSourceRangeReference',
  'previousNormalizedSeriesTitle',
  'previousSeriesYear',
  'previousIssueNumber',
  'resolutionKind',
  'canonicalRow',
  'canonicalGapPosition',
  'selectedIssueId',
  'resolvedNormalizedSeriesTitle',
  'resolvedSeriesYear',
  'resolvedIssueNumber',
  'exclusionReason',
  'decisionScope',
  'checkedAt',
  'auditBasis',
  'evidenceSources',
  'identityEvidence',
  'serviceIdentity',
  'evidenceDigest',
]);
const SOURCE_GAP_RESOLUTION_REQUIRED_FIELDS = new Set([
  'sourcePosition',
  'previousSourceIssueReference',
  'previousSourceRangeReference',
  'previousNormalizedSeriesTitle',
  'previousSeriesYear',
  'previousIssueNumber',
  'resolutionKind',
  'checkedAt',
  'auditBasis',
  'evidenceSources',
  'evidenceDigest',
]);
const REPORT_DIGEST_FIELDS = Object.freeze([
  'candidateId',
  'packetDigest',
  'mappingDigest',
  'libraryDigest',
  'peerDigests',
  'candidateCount',
  'sourceCounts',
  'comparisonCount',
  'comparisons',
]);

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function canonicalValue(value) {
  if (Array.isArray(value)) return value.map((entry) => canonicalValue(entry));
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, canonicalValue(value[key])]),
  );
}

function selectedFields(value, fields) {
  return Object.fromEntries(
    fields
      .filter((field) => Object.hasOwn(value, field))
      .map((field) => [field, value[field]]),
  );
}

function assertSha256(value, label) {
  if (!SHA256_PATTERN.test(String(value ?? ''))) {
    throw new Error(`${label} must be a lowercase SHA-256 digest`);
  }
}

function assertNonEmptyString(value, label) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${label} must be a non-empty string`);
  }
}

export function validateSourceExpansion(expansion, label = 'sourceExpansion', source = null, isMapping = false) {
  if (!isPlainObject(expansion) || expansion.kind === 'backup-story-index') return validateBackupStoryExpansion(expansion, label, source, isMapping);
  const fields = ['kind', 'name', 'url', 'retrievedAt'];
  const unexpected = Object.keys(expansion).filter((field) => !fields.includes(field));
  if (unexpected.length > 0) throw new Error(`${label} has unsupported fields: ${unexpected.join(', ')}`);
  if (expansion.kind !== 'trade-anthology-index') {
    throw new Error(`${label} kind must be trade-anthology-index`);
  }
  assertNonEmptyString(expansion.name, `${label} name`);
  if (expansion.name !== expansion.name.trim() || /[\r\n<>]/.test(expansion.name)) {
    throw new Error(`${label} name must be a single trimmed line without markup`);
  }
  let url;
  try {
    url = new URL(expansion.url);
  } catch {
    throw new Error(`${label} url must be an exact HTTPS index URL`);
  }
  if (url.protocol !== 'https:' || url.username || url.password
    || url.href !== expansion.url || /[()\s]/.test(expansion.url)) {
    throw new Error(`${label} url must be an exact HTTPS index URL`);
  }
  const date = typeof expansion.retrievedAt === 'string' ? expansion.retrievedAt : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)
    || Number.isNaN(Date.parse(date))
    || new Date(date).toISOString().slice(0, 10) !== date) {
    throw new Error(`${label} retrievedAt must be a valid YYYY-MM-DD date`);
  }
}

function assertPacketRow(row, index) {
  const label = `Packet row ${index + 1}`;
  if (!isPlainObject(row)) throw new Error(`${label} must be an object`);
  assertNonEmptyString(row.sourceIssueReference, `${label} sourceIssueReference`);
  assertNonEmptyString(row.normalizedSeriesTitle, `${label} normalizedSeriesTitle`);
  if (row.sourceRangeReference != null) {
    assertNonEmptyString(row.sourceRangeReference, `${label} sourceRangeReference`);
  }
  if (!Number.isInteger(row.seriesYear)) {
    throw new Error(`${label} seriesYear must be an integer`);
  }
  if (row.issueNumber != null) assertNonEmptyString(String(row.issueNumber), `${label} issueNumber`);
  if (row.sourcePosition != null
    && (!Number.isInteger(row.sourcePosition) || row.sourcePosition < 1)) {
    throw new Error(`${label} sourcePosition must be a positive integer`);
  }
  if (row.seriesId != null && !Number.isInteger(row.seriesId)) {
    throw new Error(`${label} seriesId must be an integer or null`);
  }
  if (row.candidateIssueId != null && !Number.isInteger(row.candidateIssueId)) {
    throw new Error(`${label} candidateIssueId must be an integer or null`);
  }
  if (typeof row.manualSeriesSelectionApproved !== 'boolean') {
    throw new Error(`${label} manualSeriesSelectionApproved must be a boolean`);
  }
  if (row.selectionNote != null) assertNonEmptyString(row.selectionNote, `${label} selectionNote`);
  if (row.metadataIssueNumber != null) {
    assertNonEmptyString(String(row.metadataIssueNumber), `${label} metadataIssueNumber`);
  }
  serviceIdentityFor(row);
}

function packetRowIdentity(row) {
  const service = serviceIdentityFor(row);
  if (service) return `viewer:${service.appViewer}`;
  const issueNumber = String(row.metadataIssueNumber ?? row.issueNumber ?? '').trim();
  if (row.candidateIssueId != null) return `issue:${row.candidateIssueId}`;
  if (row.seriesId != null) return `series:${row.seriesId}#${issueNumber}`;
  return [
    'title',
    String(row.normalizedSeriesTitle ?? '').trim().toLowerCase(),
    String(row.seriesYear ?? ''),
    issueNumber,
  ].join(':');
}

function assertCanonicalPacketRows(rows, packetId) {
  const seen = new Set();
  for (const [index, row] of rows.entries()) {
    const identity = packetRowIdentity(row);
    if (seen.has(identity)) {
      throw new Error(`${packetId} contains a duplicate canonical packet identity at row ${index + 1}: ${identity}`);
    }
    seen.add(identity);
  }
}

function assertRepeatedSourceReference(reference, index, rows) {
  const label = `Repeated source reference ${index + 1}`;
  if (!isPlainObject(reference)) throw new Error(`${label} must be an object`);
  const fields = Object.keys(reference);
  const required = [...REPEATED_SOURCE_REFERENCE_FIELDS].filter((field) => (
    field !== 'canonicalRow'
      && field !== 'canonicalGapPosition'
      && field !== 'canonicalGapSourcePosition'
  ));
  const missing = required.filter((field) => !Object.hasOwn(reference, field));
  if (missing.length > 0) throw new Error(`${label} is missing required fields: ${missing.join(', ')}`);
  const unexpected = fields.filter((field) => !REPEATED_SOURCE_REFERENCE_FIELDS.has(field));
  if (unexpected.length > 0) throw new Error(`${label} has unsupported fields: ${unexpected.join(', ')}`);
  if (!Number.isInteger(reference.sourcePosition) || reference.sourcePosition < 1) {
    throw new Error(`${label} sourcePosition must be a positive integer`);
  }

  const hasCanonicalRow = Object.hasOwn(reference, 'canonicalRow');
  const canonicalGapField = Object.hasOwn(reference, 'canonicalGapPosition')
    ? 'canonicalGapPosition'
    : (Object.hasOwn(reference, 'canonicalGapSourcePosition')
      ? 'canonicalGapSourcePosition'
      : null);
  const hasCanonicalGap = canonicalGapField !== null;
  if ((hasCanonicalRow ? 1 : 0) + (hasCanonicalGap ? 1 : 0) !== 1
    || (Object.hasOwn(reference, 'canonicalGapPosition')
      && Object.hasOwn(reference, 'canonicalGapSourcePosition'))) {
    throw new Error(`${label} must name exactly one canonical row or source gap`);
  }
  if (hasCanonicalRow && (!Number.isInteger(reference.canonicalRow)
    || reference.canonicalRow < 1
    || reference.canonicalRow > rows.length)) {
    throw new Error(`${label} canonicalRow must name a canonical packet row`);
  }
  if (hasCanonicalGap && (!Number.isInteger(reference[canonicalGapField])
    || reference[canonicalGapField] < 1)) {
    throw new Error(`${label} ${canonicalGapField} must name a canonical source gap`);
  }
  assertNonEmptyString(reference.sourceIssueReference, `${label} sourceIssueReference`);
  if (reference.sourceRangeReference != null) {
    assertNonEmptyString(reference.sourceRangeReference, `${label} sourceRangeReference`);
  }
  assertNonEmptyString(reference.normalizedSeriesTitle, `${label} normalizedSeriesTitle`);
  if ((!hasCanonicalGap && !Number.isInteger(reference.seriesYear))
    || (hasCanonicalGap
      && reference.seriesYear !== null
      && !Number.isInteger(reference.seriesYear))) {
    throw new Error(`${label} seriesYear must be an integer or null for a source-gap repeat`);
  }
  if (reference.issueNumber == null) {
    if (!hasCanonicalGap) {
      throw new Error(`${label} issueNumber must name its canonical packet row`);
    }
  } else {
    assertNonEmptyString(String(reference.issueNumber), `${label} issueNumber`);
  }
}

// An owner-directed source mention that occupies a source position but is not a reading step,
// such as Secret Wars (2015) pointing back at a Spider-Verse issue under a different title.
// It is neither a repeat (its title differs from the canonical row), a gap nor an exclusion, so
// recasting it as one would misstate the source; it only names the earlier provider identity.
const NON_COUNTING_SOURCE_REFERENCE_FIELDS = Object.freeze([
  'sourcePosition',
  'sourceIssueReference',
  'decisionId',
  'canonicalSourcePosition',
  'canonicalProviderIssueId',
  'counted',
]);

function assertNonCountingSourceReference(reference, index) {
  const label = `Non-counting source reference ${index + 1}`;
  if (!isPlainObject(reference)) throw new Error(`${label} must be an object`);
  const fields = Object.keys(reference);
  const missing = NON_COUNTING_SOURCE_REFERENCE_FIELDS.filter((field) => !Object.hasOwn(reference, field));
  if (missing.length > 0) throw new Error(`${label} is missing required fields: ${missing.join(', ')}`);
  const unexpected = fields.filter((field) => !NON_COUNTING_SOURCE_REFERENCE_FIELDS.includes(field));
  if (unexpected.length > 0) throw new Error(`${label} has unsupported fields: ${unexpected.join(', ')}`);
  if (!Number.isInteger(reference.sourcePosition) || reference.sourcePosition < 1) {
    throw new Error(`${label} sourcePosition must be a positive integer`);
  }
  assertNonEmptyString(reference.sourceIssueReference, `${label} sourceIssueReference`);
  assertNonEmptyString(reference.decisionId, `${label} decisionId`);
  if (!Number.isInteger(reference.canonicalSourcePosition) || reference.canonicalSourcePosition < 1
    || reference.canonicalSourcePosition >= reference.sourcePosition) {
    throw new Error(`${label} canonicalSourcePosition must name an earlier source position`);
  }
  if (!Number.isInteger(reference.canonicalProviderIssueId) || reference.canonicalProviderIssueId < 1) {
    throw new Error(`${label} canonicalProviderIssueId must be a positive integer`);
  }
  if (reference.counted !== false) throw new Error(`${label} must record counted: false`);
}

function assertExcludedSourceRow(row, index) {
  const label = `Excluded source row ${index + 1}`;
  if (!isPlainObject(row)) throw new Error(`${label} must be an object`);
  const fields = Object.keys(row);
  const missing = [...EXCLUDED_SOURCE_ROW_FIELDS].filter((field) => !Object.hasOwn(row, field));
  if (missing.length > 0) throw new Error(`${label} is missing required fields: ${missing.join(', ')}`);
  const unexpected = fields.filter((field) => (
    !EXCLUDED_SOURCE_ROW_FIELDS.has(field) && !EXCLUDED_SOURCE_ROW_OPTIONAL_FIELDS.has(field)
  ));
  if (unexpected.length > 0) throw new Error(`${label} has unsupported fields: ${unexpected.join(', ')}`);
  if (!Number.isInteger(row.sourcePosition) || row.sourcePosition < 1) {
    throw new Error(`${label} sourcePosition must be a positive integer`);
  }
  assertNonEmptyString(row.sourceIssueReference, `${label} sourceIssueReference`);
  assertNonEmptyString(row.reason, `${label} reason`);
  assertNonEmptyString(row.decisionScope, `${label} decisionScope`);
  const richFields = RICH_EXCLUDED_SOURCE_ROW_FIELDS.filter((field) => Object.hasOwn(row, field));
  if (richFields.length > 0) {
    const missingRich = RICH_EXCLUDED_SOURCE_ROW_FIELDS.filter((field) => !Object.hasOwn(row, field));
    if (missingRich.length > 0) {
      throw new Error(`${label} is missing rich evidence fields: ${missingRich.join(', ')}`);
    }
    assertNonEmptyString(row.normalizedSeriesTitle, `${label} normalizedSeriesTitle`);
    assertNonEmptyString(String(row.issueNumber), `${label} issueNumber`);
    if (row.reviewedSeriesId != null
      && (!Number.isInteger(row.reviewedSeriesId) || row.reviewedSeriesId < 1)) {
      throw new Error(`${label} reviewedSeriesId must be null or a positive integer`);
    }
    assertNonEmptyString(row.lookupResult, `${label} lookupResult`);
    assertNonEmptyString(row.exclusionKind, `${label} exclusionKind`);
    assertSha256(row.evidenceDigest, `${label} evidenceDigest`);
    const evidence = { ...row };
    delete evidence.evidenceDigest;
    if (digestCanonicalJson(evidence) !== row.evidenceDigest) {
      throw new Error(`${label} evidence digest is stale`);
    }
  }
}

export function sourceIdentityKey(value) {
  return [
    String(value.normalizedSeriesTitle ?? '').trim().toLowerCase(),
    String(value.seriesYear ?? ''),
    String(value.issueNumber ?? '').trim(),
  ].join('|');
}

function gapEvidencePayload(gap) {
  return {
    sourcePosition: gap.sourcePosition,
    sourceIssueReference: gap.sourceIssueReference,
    sourceRangeReference: gap.sourceRangeReference ?? null,
    ...(Object.hasOwn(gap, 'sourceGroup') ? { sourceGroup: gap.sourceGroup } : {}),
    normalizedSeriesTitle: gap.normalizedSeriesTitle,
    seriesYear: gap.seriesYear,
    issueNumber: String(gap.issueNumber),
    kind: gap.kind,
    status: gap.status,
    checkedAt: gap.checkedAt,
    auditBasis: gap.auditBasis,
    evidenceSources: gap.evidenceSources,
  };
}

export function gapEvidenceDigestFor(gap) {
  return digestCanonicalJson(gapEvidencePayload(gap));
}

export function sourceGapResolutionDigestFor(resolution) {
  const payload = { ...resolution };
  delete payload.evidenceDigest;
  return digestCanonicalJson(payload);
}

function assertEvidenceSources(sources, label) {
  if (!Array.isArray(sources) || sources.length === 0) {
    throw new Error(`${label} evidenceSources must be a non-empty array`);
  }
  const keys = sources.map((source, sourceIndex) => {
    if (!isPlainObject(source)) throw new Error(`${label} evidence source ${sourceIndex + 1} must be an object`);
    const missing = [...GAP_EVIDENCE_SOURCE_FIELDS].filter((field) => !Object.hasOwn(source, field));
    if (missing.length > 0) {
      throw new Error(`${label} evidence source ${sourceIndex + 1} is missing required fields: ${missing.join(', ')}`);
    }
    const unexpected = Object.keys(source).filter((field) => !GAP_EVIDENCE_SOURCE_FIELDS.has(field));
    if (unexpected.length > 0) {
      throw new Error(`${label} evidence source ${sourceIndex + 1} has unsupported fields: ${unexpected.join(', ')}`);
    }
    assertNonEmptyString(source.kind, `${label} evidence source ${sourceIndex + 1} kind`);
    let url;
    try {
      url = new URL(source.url);
    } catch {
      throw new Error(`${label} evidence source ${sourceIndex + 1} url must be https`);
    }
    if (url.protocol !== 'https:') throw new Error(`${label} evidence source ${sourceIndex + 1} url must be https`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(source.retrievedAt ?? ''))) {
      throw new Error(`${label} evidence source ${sourceIndex + 1} retrievedAt must be a YYYY-MM-DD date`);
    }
    return `${source.kind}\u0000${source.url}\u0000${source.retrievedAt}`;
  });
  const sorted = [...keys].sort((left, right) => left.localeCompare(right));
  if (new Set(keys).size !== keys.length) throw new Error(`${label} evidenceSources contains a duplicate`);
  if (canonicalJson(keys) !== canonicalJson(sorted)) {
    throw new Error(`${label} evidenceSources must be sorted by kind, url, and retrievedAt`);
  }
}

function assertSourceGapResolution(
  resolution,
  index,
  rows,
  repeatsByPosition,
  exclusionsByPosition,
  allowLegacyResolvedIdentity = false,
) {
  const label = `Source gap resolution ${index + 1}`;
  if (!isPlainObject(resolution)) throw new Error(`${label} must be an object`);
  const missing = [...SOURCE_GAP_RESOLUTION_REQUIRED_FIELDS]
    .filter((field) => !Object.hasOwn(resolution, field));
  if (missing.length > 0) throw new Error(`${label} is missing required fields: ${missing.join(', ')}`);
  const unexpected = Object.keys(resolution)
    .filter((field) => !SOURCE_GAP_RESOLUTION_FIELDS.has(field));
  if (unexpected.length > 0) throw new Error(`${label} has unsupported fields: ${unexpected.join(', ')}`);
  if (!Number.isInteger(resolution.sourcePosition) || resolution.sourcePosition < 1) {
    throw new Error(`${label} sourcePosition must be a positive integer`);
  }
  const validKinds = new Set([
    'canonical-repeat',
    'canonical-gap-repeat',
    'exact-issue',
    'exact-service-issue',
    'owner-confirmed-identity',
    'source-exclusion',
  ]);
  if (!validKinds.has(resolution.resolutionKind)) {
    throw new Error(`${label} resolutionKind is unsupported`);
  }
  for (const field of [
    'previousSourceIssueReference',
    'previousNormalizedSeriesTitle',
    'previousIssueNumber',
    'auditBasis',
  ]) {
    assertNonEmptyString(String(resolution[field] ?? ''), `${label} ${field}`);
  }
  if (resolution.previousSourceRangeReference != null) {
    assertNonEmptyString(resolution.previousSourceRangeReference, `${label} previousSourceRangeReference`);
  }
  if (resolution.previousSeriesYear !== null && !Number.isInteger(resolution.previousSeriesYear)) {
    throw new Error(`${label} previousSeriesYear must be an integer or null`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(resolution.checkedAt ?? ''))) {
    throw new Error(`${label} checkedAt must be a YYYY-MM-DD date`);
  }
  assertEvidenceSources(resolution.evidenceSources, label);
  if (resolution.resolutionKind !== 'exact-service-issue' && Object.hasOwn(resolution, 'serviceIdentity')) {
    throw new Error(`${label} service identity requires an exact-service-issue resolution`);
  }
  if (resolution.resolutionKind === 'canonical-repeat') {
    if (!Number.isInteger(resolution.canonicalRow)
      || resolution.canonicalRow < 1
      || resolution.canonicalRow > rows.length) {
      throw new Error(`${label} canonicalRow must name a canonical packet row`);
    }
    if (!Number.isInteger(resolution.selectedIssueId) || resolution.selectedIssueId < 1) {
      throw new Error(`${label} selectedIssueId must be a positive integer`);
    }
    if (Object.hasOwn(resolution, 'exclusionReason')
      || Object.hasOwn(resolution, 'decisionScope')) {
      throw new Error(`${label} canonical-repeat cannot contain exclusion fields`);
    }
    if (!allowLegacyResolvedIdentity) {
      assertNonEmptyString(
        resolution.resolvedNormalizedSeriesTitle,
        `${label} resolvedNormalizedSeriesTitle`,
      );
      if (!Number.isInteger(resolution.resolvedSeriesYear)) {
        throw new Error(`${label} resolvedSeriesYear must be an integer`);
      }
      assertNonEmptyString(
        String(resolution.resolvedIssueNumber ?? ''),
        `${label} resolvedIssueNumber`,
      );
    }
    const repeated = repeatsByPosition.get(resolution.sourcePosition);
    if (!repeated
      || repeated.canonicalRow !== resolution.canonicalRow
      || repeated.sourceIssueReference !== resolution.previousSourceIssueReference
      || (repeated.sourceRangeReference ?? null)
        !== (resolution.previousSourceRangeReference ?? null)) {
      throw new Error(`${label} does not match its resolved repeated source reference`);
    }
  } else if (resolution.resolutionKind === 'canonical-gap-repeat') {
    if (!Number.isInteger(resolution.canonicalGapPosition)
      || resolution.canonicalGapPosition < 1) {
      throw new Error(`${label} canonicalGapPosition must name a canonical source gap`);
    }
    if (Object.hasOwn(resolution, 'canonicalRow')
      || Object.hasOwn(resolution, 'selectedIssueId')
      || Object.hasOwn(resolution, 'exclusionReason')
      || Object.hasOwn(resolution, 'decisionScope')) {
      throw new Error(`${label} canonical-gap-repeat contains unsupported disposition fields`);
    }
    const repeated = repeatsByPosition.get(resolution.sourcePosition);
    if (!repeated
      || repeated.canonicalGapPosition !== resolution.canonicalGapPosition
      || repeated.sourceIssueReference !== resolution.previousSourceIssueReference
      || (repeated.sourceRangeReference ?? null)
        !== (resolution.previousSourceRangeReference ?? null)) {
      throw new Error(`${label} does not match its resolved source-gap repeat`);
    }
  } else if (resolution.resolutionKind === 'exact-issue') {
    if (!Number.isInteger(resolution.selectedIssueId) || resolution.selectedIssueId < 1) {
      throw new Error(`${label} selectedIssueId must be a positive integer`);
    }
    if (Object.hasOwn(resolution, 'canonicalRow')
      || Object.hasOwn(resolution, 'exclusionReason')
      || Object.hasOwn(resolution, 'decisionScope')) {
      throw new Error(`${label} exact-issue contains unsupported disposition fields`);
    }
    if (!allowLegacyResolvedIdentity) {
      assertNonEmptyString(
        resolution.resolvedNormalizedSeriesTitle,
        `${label} resolvedNormalizedSeriesTitle`,
      );
      if (!Number.isInteger(resolution.resolvedSeriesYear)) {
        throw new Error(`${label} resolvedSeriesYear must be an integer`);
      }
      assertNonEmptyString(
        String(resolution.resolvedIssueNumber ?? ''),
        `${label} resolvedIssueNumber`,
      );
    }
  } else if (resolution.resolutionKind === 'exact-service-issue') {
    if (Object.hasOwn(resolution, 'selectedIssueId')
      || Object.hasOwn(resolution, 'canonicalRow')
      || Object.hasOwn(resolution, 'canonicalGapPosition')
      || Object.hasOwn(resolution, 'identityEvidence')
      || Object.hasOwn(resolution, 'exclusionReason')
      || Object.hasOwn(resolution, 'decisionScope')) {
      throw new Error(`${label} service identity contains unsupported disposition fields`);
    }
    const service = serviceIdentityFor({
      serviceIdentity: resolution.serviceIdentity,
      candidateIssueId: null,
      seriesId: null,
      normalizedSeriesTitle: resolution.resolvedNormalizedSeriesTitle,
      seriesYear: resolution.resolvedSeriesYear,
      issueNumber: resolution.resolvedIssueNumber,
    });
    if (!resolution.evidenceSources.some((source) => source.kind === 'service-viewer' && source.url === service.url)) {
      throw new Error(`${label} service viewer is not in evidenceSources`);
    }
  } else if (resolution.resolutionKind === 'owner-confirmed-identity') {
    if (!Number.isInteger(resolution.selectedIssueId) || resolution.selectedIssueId < 1) {
      throw new Error(`${label} selectedIssueId must be a positive integer`);
    }
    if (Object.hasOwn(resolution, 'canonicalRow')
      || Object.hasOwn(resolution, 'canonicalGapPosition')
      || Object.hasOwn(resolution, 'exclusionReason')
      || Object.hasOwn(resolution, 'decisionScope')) {
      throw new Error(`${label} owner-confirmed identity contains unsupported disposition fields`);
    }
    assertNonEmptyString(
      resolution.resolvedNormalizedSeriesTitle,
      `${label} resolvedNormalizedSeriesTitle`,
    );
    if (!Number.isInteger(resolution.resolvedSeriesYear)) {
      throw new Error(`${label} resolvedSeriesYear must be an integer`);
    }
    if (resolution.resolvedIssueNumber != null) {
      assertNonEmptyString(String(resolution.resolvedIssueNumber), `${label} resolvedIssueNumber`);
    }
    const evidence = resolution.identityEvidence;
    if (!isPlainObject(evidence)) {
      throw new Error(`${label} identityEvidence must be an object`);
    }
    const evidenceFields = new Set([
      'kind', 'confirmingActor', 'confirmedAt', 'issueId', 'label', 'url', 'confirmationSource',
    ]);
    const evidenceMissing = [...evidenceFields].filter((field) => !Object.hasOwn(evidence, field));
    const evidenceUnexpected = Object.keys(evidence).filter((field) => !evidenceFields.has(field));
    if (evidenceMissing.length > 0 || evidenceUnexpected.length > 0) {
      throw new Error(`${label} identityEvidence has an invalid field set`);
    }
    if (evidence.kind !== 'owner-confirmed-identity'
      || !Number.isInteger(evidence.issueId)
      || evidence.issueId !== resolution.selectedIssueId) {
      throw new Error(`${label} identityEvidence kind or issueId differs from the resolution`);
    }
    assertNonEmptyString(evidence.confirmingActor, `${label} identityEvidence confirmingActor`);
    assertNonEmptyString(evidence.label, `${label} identityEvidence label`);
    const confirmedAt = String(evidence.confirmedAt ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(confirmedAt)
      || !Number.isFinite(Date.parse(`${confirmedAt}T00:00:00Z`))
      || new Date(`${confirmedAt}T00:00:00Z`).toISOString().slice(0, 10) !== confirmedAt) {
      throw new Error(`${label} identityEvidence confirmedAt must be a calendar date`);
    }
    if (issueIdFromMarvelUrl(evidence.url) !== evidence.issueId) {
      throw new Error(`${label} identityEvidence URL does not identify its issueId`);
    }
    if (!/^https:\/\/github\.com\/raymond-nassar\/recap-page\/issues\/[1-9]\d*#issuecomment-[1-9]\d+$/
      .test(evidence.confirmationSource ?? '')) {
      throw new Error(`${label} identityEvidence confirmationSource must be a repository issue comment`);
    }
    const title = /^(.*?)\s+\((\d{4})\)(?:\s+#(-1|\d+(?:\.\d+)?))?$/.exec(evidence.label);
    if (!title
      || normalizeTitle(title[1]) !== resolution.resolvedNormalizedSeriesTitle
      || Number(title[2]) !== resolution.resolvedSeriesYear
      || (title[3] ?? null) !== (resolution.resolvedIssueNumber == null
        ? null : String(resolution.resolvedIssueNumber))) {
      throw new Error(`${label} identityEvidence label differs from its resolved identity`);
    }
    if (!resolution.evidenceSources.some((source) => (
      source.kind === 'owner-confirmation' && source.url === evidence.confirmationSource
    ))) {
      throw new Error(`${label} identityEvidence confirmationSource is not in evidenceSources`);
    }
  } else {
    if (Object.hasOwn(resolution, 'canonicalRow')
      || Object.hasOwn(resolution, 'selectedIssueId')) {
      throw new Error(`${label} source-exclusion cannot contain issue fields`);
    }
    assertNonEmptyString(resolution.exclusionReason, `${label} exclusionReason`);
    assertNonEmptyString(resolution.decisionScope, `${label} decisionScope`);
    const excluded = exclusionsByPosition.get(resolution.sourcePosition);
    if (!excluded
      || excluded.sourceIssueReference !== resolution.previousSourceIssueReference
      || excluded.reason !== resolution.exclusionReason
      || excluded.decisionScope !== resolution.decisionScope) {
      throw new Error(`${label} does not match its excluded source row`);
    }
  }
  assertSha256(resolution.evidenceDigest, `${label} evidenceDigest`);
  if (sourceGapResolutionDigestFor(resolution) !== resolution.evidenceDigest) {
    throw new Error(`${label} evidence digest is stale`);
  }
}

export function assertSourceGap(gap, index) {
  const label = `Source gap ${index + 1}`;
  if (!isPlainObject(gap)) throw new Error(`${label} must be an object`);
  const missing = [...SOURCE_GAP_FIELDS].filter((field) => (
    !SOURCE_GAP_OPTIONAL_FIELDS.has(field) && !Object.hasOwn(gap, field)
  ));
  if (missing.length > 0) throw new Error(`${label} is missing required fields: ${missing.join(', ')}`);
  const unexpected = Object.keys(gap).filter((field) => !SOURCE_GAP_FIELDS.has(field));
  if (unexpected.length > 0) throw new Error(`${label} has unsupported fields: ${unexpected.join(', ')}`);
  if (!Number.isInteger(gap.sourcePosition) || gap.sourcePosition < 1) {
    throw new Error(`${label} sourcePosition must be a positive integer`);
  }
  assertNonEmptyString(gap.sourceIssueReference, `${label} sourceIssueReference`);
  if (gap.sourceRangeReference != null) {
    assertNonEmptyString(gap.sourceRangeReference, `${label} sourceRangeReference`);
  }
  if (Object.hasOwn(gap, 'sourceGroup')) {
    assertNonEmptyString(gap.sourceGroup, `${label} sourceGroup`);
  }
  assertNonEmptyString(gap.normalizedSeriesTitle, `${label} normalizedSeriesTitle`);
  if (gap.seriesYear !== null && !Number.isInteger(gap.seriesYear)) {
    throw new Error(`${label} seriesYear must be an integer or null`);
  }
  if (gap.issueNumber != null) {
    assertNonEmptyString(String(gap.issueNumber), `${label} issueNumber`);
  }
  const validPair = (gap.kind === 'published-metadata-gap' && gap.status === 'open')
    || (gap.kind === 'availability-exclusion' && gap.status === 'closed')
    || (gap.kind === 'source-correction' && gap.status === 'closed');
  if (!validPair) throw new Error(`${label} kind and status are not a supported pair`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(gap.checkedAt ?? ''))) {
    throw new Error(`${label} checkedAt must be a YYYY-MM-DD date`);
  }
  assertNonEmptyString(gap.auditBasis, `${label} auditBasis`);
  if (!Array.isArray(gap.evidenceSources) || gap.evidenceSources.length === 0) {
    throw new Error(`${label} evidenceSources must be a non-empty array`);
  }
  const keys = gap.evidenceSources.map((source, sourceIndex) => {
    if (!isPlainObject(source)) throw new Error(`${label} evidence source ${sourceIndex + 1} must be an object`);
    const sourceMissing = [...GAP_EVIDENCE_SOURCE_FIELDS].filter((field) => !Object.hasOwn(source, field));
    if (sourceMissing.length > 0) {
      throw new Error(`${label} evidence source ${sourceIndex + 1} is missing required fields: ${sourceMissing.join(', ')}`);
    }
    const sourceUnexpected = Object.keys(source).filter((field) => !GAP_EVIDENCE_SOURCE_FIELDS.has(field));
    if (sourceUnexpected.length > 0) {
      throw new Error(`${label} evidence source ${sourceIndex + 1} has unsupported fields: ${sourceUnexpected.join(', ')}`);
    }
    assertNonEmptyString(source.kind, `${label} evidence source ${sourceIndex + 1} kind`);
    let url;
    try {
      url = new URL(source.url);
    } catch {
      throw new Error(`${label} evidence source ${sourceIndex + 1} url must be https`);
    }
    if (url.protocol !== 'https:') throw new Error(`${label} evidence source ${sourceIndex + 1} url must be https`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(source.retrievedAt ?? ''))) {
      throw new Error(`${label} evidence source ${sourceIndex + 1} retrievedAt must be a YYYY-MM-DD date`);
    }
    return `${source.kind}\u0000${source.url}\u0000${source.retrievedAt}`;
  });
  const sorted = [...keys].sort((left, right) => left.localeCompare(right));
  if (new Set(keys).size !== keys.length) throw new Error(`${label} evidenceSources contains a duplicate`);
  if (canonicalJson(keys) !== canonicalJson(sorted)) {
    throw new Error(`${label} evidenceSources must be sorted by kind, url, and retrievedAt`);
  }
  assertSha256(gap.evidenceDigest, `${label} evidenceDigest`);
  if (gapEvidenceDigestFor(gap) !== gap.evidenceDigest) throw new Error(`${label} evidence digest is stale`);
}

export function sourcePositionsForPacket(packet, {
  allowLegacySourceGapResolutions = false,
} = {}) {
  const packetId = String(packet?.id ?? 'Frozen packet');
  const rows = Array.isArray(packet?.rows) ? packet.rows : [];
  assertCanonicalPacketRows(rows, packetId);
  if (packet.canonicalSourcePositions != null
    && typeof packet.canonicalSourcePositions !== 'boolean') {
    throw new Error(`${packetId} canonicalSourcePositions must be a boolean when present`);
  }
  const declaredCanonicalPositions = rows.filter((row) => Object.hasOwn(row, 'sourcePosition')).length;
  const rowsDeclareSourcePositions = packet.canonicalSourcePositions === true
    || declaredCanonicalPositions === rows.length;
  if (packet.canonicalSourcePositions === true
    && !rows.every((row) => Object.hasOwn(row, 'sourcePosition'))) {
    throw new Error(`${packetId} rows must either all define sourcePosition or all omit it`);
  }
  const hasOccurrenceCount = Object.hasOwn(packet ?? {}, 'sourceOccurrenceCount');
  const hasRepeatedReferences = Object.hasOwn(packet ?? {}, 'repeatedSourceReferences');
  const hasExcludedRows = Object.hasOwn(packet ?? {}, 'excludedSourceRows');
  const hasSourceGaps = Object.hasOwn(packet ?? {}, 'sourceGaps');
  const hasSourceGapResolutions = Object.hasOwn(packet ?? {}, 'sourceGapResolutions');
  const hasNonCountingReferences = Object.hasOwn(packet ?? {}, 'nonCountingSourceReferences');
  if (hasOccurrenceCount !== (
    hasRepeatedReferences || hasExcludedRows || hasSourceGaps || hasSourceGapResolutions
    || hasNonCountingReferences
  )) {
    throw new Error(`${packetId} sourceOccurrenceCount and supplemental source rows must appear together`);
  }
  if (!hasOccurrenceCount) return rows.map((_, index) => index + 1);

  const references = hasRepeatedReferences ? packet.repeatedSourceReferences : [];
  const excludedRows = hasExcludedRows ? packet.excludedSourceRows : [];
  const nonCounting = hasNonCountingReferences ? packet.nonCountingSourceReferences : [];
  if (hasRepeatedReferences && (!Array.isArray(references) || references.length === 0)) {
    throw new Error(`${packetId} repeatedSourceReferences must be a non-empty array when present`);
  }
  if (hasExcludedRows && (!Array.isArray(excludedRows) || excludedRows.length === 0)) {
    throw new Error(`${packetId} excludedSourceRows must be a non-empty array when present`);
  }
  if (hasNonCountingReferences && (!Array.isArray(nonCounting) || nonCounting.length === 0)) {
    throw new Error(`${packetId} nonCountingSourceReferences must be a non-empty array when present`);
  }
  if (hasNonCountingReferences && !rowsDeclareSourcePositions) {
    throw new Error(`${packetId} nonCountingSourceReferences require canonical source positions`);
  }
  const gaps = hasSourceGaps ? packet.sourceGaps : [];
  if (hasSourceGaps && (!Array.isArray(gaps) || gaps.length === 0)) {
    throw new Error(`${packetId} sourceGaps must be a non-empty array when present`);
  }
  if (!Number.isInteger(packet.sourceOccurrenceCount)
    || packet.sourceOccurrenceCount !== rows.length + references.length + excludedRows.length
      + gaps.length + nonCounting.length) {
    throw new Error(`${packetId} sourceOccurrenceCount must equal exact rows plus supplemental source rows`);
  }

  const bySourcePosition = new Map();
  let previousSourcePosition = 0;
  for (const [index, reference] of references.entries()) {
    assertRepeatedSourceReference(reference, index, rows);
    if (bySourcePosition.has(reference.sourcePosition)) {
      throw new Error(`${packetId} contains a duplicate repeated source position: ${reference.sourcePosition}`);
    }
    if (reference.sourcePosition <= previousSourcePosition) {
      throw new Error(`${packetId} repeatedSourceReferences must be in sourcePosition order`);
    }
    if (reference.sourcePosition > packet.sourceOccurrenceCount) {
      throw new Error(`${packetId} repeated source position ${reference.sourcePosition} is outside the source occurrence count`);
    }
    bySourcePosition.set(reference.sourcePosition, reference);
    previousSourcePosition = reference.sourcePosition;
  }
  previousSourcePosition = 0;
  for (const [index, excluded] of excludedRows.entries()) {
    assertExcludedSourceRow(excluded, index);
    if (bySourcePosition.has(excluded.sourcePosition)) {
      throw new Error(`${packetId} contains a duplicate supplemental source position: ${excluded.sourcePosition}`);
    }
    if (excluded.sourcePosition <= previousSourcePosition) {
      throw new Error(`${packetId} excludedSourceRows must be in sourcePosition order`);
    }
    if (excluded.sourcePosition > packet.sourceOccurrenceCount) {
      throw new Error(`${packetId} excluded source position ${excluded.sourcePosition} is outside the source occurrence count`);
    }
    bySourcePosition.set(excluded.sourcePosition, excluded);
    previousSourcePosition = excluded.sourcePosition;
  }
  const resolutions = packet.sourceGapResolutions ?? [];
  if (!Array.isArray(resolutions)) {
    throw new Error(`${packetId} sourceGapResolutions must be an array when present`);
  }
  const repeatsByPosition = new Map(references.map((reference) => [
    reference.sourcePosition,
    reference,
  ]));
  const exclusionsByPosition = new Map(excludedRows.map((excluded) => [
    excluded.sourcePosition,
    excluded,
  ]));
  let previousResolutionPosition = 0;
  for (const [index, resolution] of resolutions.entries()) {
    assertSourceGapResolution(
      resolution,
      index,
      rows,
      repeatsByPosition,
      exclusionsByPosition,
      allowLegacySourceGapResolutions,
    );
    if (resolution.sourcePosition <= previousResolutionPosition) {
      throw new Error(`${packetId} sourceGapResolutions must be in sourcePosition order`);
    }
    previousResolutionPosition = resolution.sourcePosition;
  }
  const rowIdentities = new Set(rows.map(sourceIdentityKey));
  const gapIdentities = new Set();
  const gapsBySourcePosition = new Map();
  for (const [index, gap] of gaps.entries()) {
    assertSourceGap(gap, index);
    if (index > 0 && gap.sourcePosition <= gaps[index - 1].sourcePosition) {
      throw new Error(`${packetId} sourceGaps must be in sourcePosition order`);
    }
    if (gap.sourcePosition > packet.sourceOccurrenceCount) {
      throw new Error(`${packetId} source gap position ${gap.sourcePosition} is outside the source occurrence count`);
    }
    if (bySourcePosition.has(gap.sourcePosition)) {
      throw new Error(`${packetId} source position ${gap.sourcePosition} is used more than once`);
    }
    const identity = sourceIdentityKey(gap);
    if (rowIdentities.has(identity) || gapIdentities.has(identity)) {
      throw new Error(`${packetId} source gaps and exact rows must have unique identities`);
    }
    gapIdentities.add(identity);
    bySourcePosition.set(gap.sourcePosition, gap);
    gapsBySourcePosition.set(gap.sourcePosition, gap);
  }
  let previousNonCountingPosition = 0;
  for (const [index, reference] of nonCounting.entries()) {
    assertNonCountingSourceReference(reference, index);
    if (reference.sourcePosition <= previousNonCountingPosition) {
      throw new Error(`${packetId} nonCountingSourceReferences must be in sourcePosition order`);
    }
    if (reference.sourcePosition > packet.sourceOccurrenceCount) {
      throw new Error(`${packetId} non-counting source position ${reference.sourcePosition} is outside the source occurrence count`);
    }
    if (bySourcePosition.has(reference.sourcePosition)) {
      throw new Error(`${packetId} source position ${reference.sourcePosition} is used more than once`);
    }
    bySourcePosition.set(reference.sourcePosition, reference);
    previousNonCountingPosition = reference.sourcePosition;
  }

  if (rowsDeclareSourcePositions) {
    const canonicalSourcePositions = [];
    let previousSourcePosition = 0;
    for (const row of rows) {
      const sourcePosition = row.sourcePosition;
      if (sourcePosition > packet.sourceOccurrenceCount) {
        throw new Error(`${packetId} canonical source position ${sourcePosition} is outside the source occurrence count`);
      }
      if (bySourcePosition.has(sourcePosition)) {
        throw new Error(`${packetId} source position ${sourcePosition} is used more than once`);
      }
      if (sourcePosition <= previousSourcePosition) {
        throw new Error(`${packetId} canonical rows must be in sourcePosition order`);
      }
      bySourcePosition.set(sourcePosition, row);
      canonicalSourcePositions.push(sourcePosition);
      previousSourcePosition = sourcePosition;
    }
    if (bySourcePosition.size !== packet.sourceOccurrenceCount) {
      throw new Error(`${packetId} source occurrence positions do not cover the source occurrence count`);
    }
    const rowsBySourcePosition = new Map(rows.map((row) => [row.sourcePosition, row]));
    for (const reference of nonCounting) {
      const canonical = rowsBySourcePosition.get(reference.canonicalSourcePosition);
      const providerIds = [canonical?.candidateIssueId, canonical?.selectedIssueId]
        .filter((value) => value != null);
      if (!canonical || providerIds.length === 0
        || providerIds.some((value) => Number(value) !== reference.canonicalProviderIssueId)) {
        throw new Error(`${packetId} non-counting source position ${reference.sourcePosition} must name the provider identity of an earlier exact row`);
      }
    }
    for (const reference of references) {
      const canonical = Object.hasOwn(reference, 'canonicalRow')
        ? rows[reference.canonicalRow - 1]
        : gapsBySourcePosition.get(reference.canonicalGapPosition
          ?? reference.canonicalGapSourcePosition);
      if (!canonical) {
        throw new Error(`${packetId} repeated source position ${reference.sourcePosition} must target a canonical source gap`);
      }
      if (Object.hasOwn(reference, 'canonicalRow')
        && canonical.sourcePosition >= reference.sourcePosition) {
        throw new Error(`${packetId} repeated source position ${reference.sourcePosition} must target an earlier canonical identity`);
      }
      const fields = ['normalizedSeriesTitle', 'seriesYear', 'issueNumber'];
      for (const field of fields) {
        if (String(reference[field]) !== String(canonical[field])) {
          throw new Error(`${packetId} repeated source position ${reference.sourcePosition} ${field} differs from canonical row ${reference.canonicalRow}`);
        }
      }
    }
    return canonicalSourcePositions;
  }

  const canonicalSourcePositions = [];
  for (let sourcePosition = 1; sourcePosition <= packet.sourceOccurrenceCount; sourcePosition += 1) {
    const reference = bySourcePosition.get(sourcePosition);
    if (!reference) {
      canonicalSourcePositions.push(sourcePosition);
      continue;
    }
    if (Object.hasOwn(reference, 'canonicalGapPosition')
      || Object.hasOwn(reference, 'canonicalGapSourcePosition')) {
      const canonicalGapPosition = reference.canonicalGapPosition
        ?? reference.canonicalGapSourcePosition;
      const canonical = gapsBySourcePosition.get(canonicalGapPosition);
      if (!canonical) {
        throw new Error(`${packetId} repeated source position ${sourcePosition} must target an earlier canonical source gap`);
      }
      const fields = ['normalizedSeriesTitle', 'seriesYear', 'issueNumber'];
      for (const field of fields) {
        if (String(reference[field]) !== String(canonical[field])) {
          throw new Error(`${packetId} repeated source position ${sourcePosition} ${field} differs from canonical source gap ${canonicalGapPosition}`);
        }
      }
      continue;
    }
    if (!Object.hasOwn(reference, 'canonicalRow')) continue;
    if (reference.canonicalRow > canonicalSourcePositions.length) {
      throw new Error(`${packetId} repeated source position ${sourcePosition} must target an earlier canonical row`);
    }
    const canonical = rows[reference.canonicalRow - 1];
    const fields = ['normalizedSeriesTitle', 'seriesYear', 'issueNumber'];
    for (const field of fields) {
      if (String(reference[field]) !== String(canonical[field])) {
        throw new Error(`${packetId} repeated source position ${sourcePosition} ${field} differs from canonical row ${reference.canonicalRow}`);
      }
    }
  }
  if (canonicalSourcePositions.length !== rows.length) {
    throw new Error(`${packetId} source occurrence positions do not reconstruct every canonical row`);
  }
  return canonicalSourcePositions;
}

export function sourceOccurrenceCountFor(packet) {
  sourcePositionsForPacket(packet);
  return packet.sourceOccurrenceCount ?? packet.rows.length;
}

export function sourceCountsForPacket(packet) {
  return {
    sourceOccurrenceCount: sourceOccurrenceCountFor(packet),
    sourceIdentityCount: packet.rows.length + (packet.sourceGaps?.length ?? 0),
    includedIssueCount: packet.rows.length,
    sourceGapCount: packet.sourceGaps?.length ?? 0,
    repeatedSourceReferenceCount: packet.repeatedSourceReferences?.length ?? 0,
    ...(Object.hasOwn(packet, 'nonCountingSourceReferences')
      ? { nonCountingSourceReferenceCount: packet.nonCountingSourceReferences.length }
      : {}),
    ...((packet.sourceGapResolutions?.length ?? 0) > 0
      ? { excludedSourceRowCount: packet.excludedSourceRows?.length ?? 0 }
      : {}),
  };
}

function issueIdFromMarvelUrl(value) {
  const match = String(value ?? '').match(
    /^https:\/\/www\.marvel\.com\/comics\/issue\/(\d+)(?:\/|$)/,
  );
  return match ? Number(match[1]) : null;
}

// A provider-exact comic whose source recorded no issue address keeps its positive provider id
// and is read through Find rather than a constructed link. The list is explicit so that a row
// which merely lost its address cannot silently become Find-only, and so that a Find-only row
// cannot quietly acquire an address nobody recorded.
export function assertFindOnlySourcePositions(mapping) {
  const mappingId = String(mapping?.id ?? 'Candidate');
  const rows = Array.isArray(mapping?.rows) ? mapping.rows : [];
  const addressless = rows
    .filter((row) => !serviceIdentityFor(row) && (row.marvelIssueUrl ?? null) === null)
    .map((row) => row.sourcePosition);
  if (!Object.hasOwn(mapping ?? {}, 'findOnlySourcePositions')) return [];
  const listed = mapping.findOnlySourcePositions;
  if (!Array.isArray(listed) || listed.length === 0
    || listed.some((position, index) => !Number.isInteger(position) || position < 1
      || (index > 0 && position <= listed[index - 1]))) {
    throw new Error(`${mappingId} findOnlySourcePositions must be ascending unique positive source positions`);
  }
  if (canonicalJson(listed) !== canonicalJson(addressless)) {
    throw new Error(`${mappingId} findOnlySourcePositions must name exactly the provider rows without a recorded issue address`);
  }
  for (const position of listed) {
    const row = rows.find((candidate) => candidate.sourcePosition === position);
    if (row.resolutionStatus !== 'exact'
      || !Object.hasOwn(row, 'marvelIssueUrl')
      || !Number.isInteger(row.selectedIssueId) || row.selectedIssueId < 1
      || (Object.hasOwn(row, 'selectedIssueIds')
        && canonicalJson(row.selectedIssueIds) !== canonicalJson([row.selectedIssueId]))) {
      throw new Error(`${mappingId} Find-only source position ${position} must be exact with one positive provider issue id`);
    }
  }
  return listed;
}

export function assertMappingMatchesPacketOccurrences(packet, mapping) {
  const packetId = String(packet?.id ?? mapping?.id ?? 'Candidate');
  if (canonicalJson(packet.parentSource ?? null) !== canonicalJson(mapping?.parentSource ?? null)) {
    throw new Error(`${packetId} mapping parent source differs from its frozen packet`);
  }
  if (canonicalJson(packet.sourceExpansion ?? null)
    !== canonicalJson(mapping?.sourceExpansion ?? null)) {
    throw new Error(`${packetId} mapping source expansion differs from its frozen packet`);
  }
  const expectedPositions = expansionAwarePositions(packet, mapping);
  const expectedCount = sourceOccurrenceCountFor(packet);
  const packetReferences = packet.repeatedSourceReferences ?? null;
  const mappingReferences = mapping?.repeatedSourceReferences ?? null;
  const packetExclusions = packet.excludedSourceRows ?? null;
  const mappingExclusions = mapping?.excludedSourceRows ?? null;
  const packetGaps = packet.sourceGaps ?? null;
  const mappingGaps = mapping?.sourceGaps ?? null;
  const packetResolutions = packet.sourceGapResolutions ?? null;
  const mappingResolutions = mapping?.sourceGapResolutions ?? null;
  if ((packet.sourceOccurrenceCount ?? null) !== (mapping?.sourceOccurrenceCount ?? null)
    || canonicalJson(packetReferences) !== canonicalJson(mappingReferences)
    || canonicalJson(packetGaps) !== canonicalJson(mappingGaps)
    || canonicalJson(packetResolutions) !== canonicalJson(mappingResolutions)) {
    throw new Error(`${packetId} mapping source position evidence differs from its frozen packet`);
  }
  if (canonicalJson(packetExclusions) !== canonicalJson(mappingExclusions)) {
    throw new Error(`${packetId} mapping excluded source evidence differs from its frozen packet`);
  }
  if (canonicalJson(packet.nonCountingSourceReferences ?? null)
    !== canonicalJson(mapping?.nonCountingSourceReferences ?? null)) {
    throw new Error(`${packetId} mapping non-counting source references differ from its frozen packet`);
  }
  if (mapping?.approvedSourceCount !== expectedCount) {
    throw new Error(`${packetId} approvedSourceCount differs from its frozen source occurrence count`);
  }
  const mappingRows = Array.isArray(mapping?.rows) ? mapping.rows : [];
  if (mappingRows.length !== expectedPositions.length) {
    throw new Error(`${packetId} mapping row count differs from its canonical packet rows`);
  }
  for (const [index, expectedPosition] of expectedPositions.entries()) {
    const row = mappingRows[index];
    if (row?.sourcePosition !== expectedPosition) {
      throw new Error(`${packetId} mapping row ${index + 1} sourcePosition differs from its frozen packet`);
    }
    const service = serviceIdentityFor(row);
    if (service) {
      const frozenRow = packet.rows[index];
      serviceIdentityFor(frozenRow);
      if (row.resolutionStatus !== 'exact'
        || canonicalJson(row.serviceIdentity) !== canonicalJson(frozenRow.serviceIdentity)
        || ['sourceIssueReference', 'sourceRangeReference', 'normalizedSeriesTitle', 'seriesYear', 'issueNumber']
          .some((field) => canonicalJson(row[field] ?? null) !== canonicalJson(frozenRow[field] ?? null))) {
        throw new Error(`${packetId} service identity differs from its frozen packet row`);
      }
      continue;
    }
    if (Object.hasOwn(packet.rows[index], 'serviceIdentity')) {
      throw new Error(`${packetId} service identity disappeared from its mapping`);
    }
    if (row.resolutionStatus !== 'exact'
      || row.selectedIssueId == null
      || !Number.isInteger(Number(row.selectedIssueId))) {
      throw new Error(`${packetId} mapping row ${index + 1} must be exact with a concrete selected issue id`);
    }
  }
  for (const reference of packet.nonCountingSourceReferences ?? []) {
    const canonical = mappingRows.find((row) => row.sourcePosition === reference.canonicalSourcePosition);
    if (Number(canonical?.selectedIssueId) !== reference.canonicalProviderIssueId) {
      throw new Error(`${packetId} non-counting source position ${reference.sourcePosition} differs from its mapped canonical issue`);
    }
  }
  assertFindOnlySourcePositions(mapping);
  for (const resolution of packet.sourceGapResolutions ?? []) {
    if (resolution.resolutionKind === 'canonical-repeat') {
      const canonicalPacket = packet.rows[resolution.canonicalRow - 1];
      const canonicalMapping = mappingRows[resolution.canonicalRow - 1];
      if (Number(canonicalMapping?.selectedIssueId) !== resolution.selectedIssueId
        || sourceIdentityKey(canonicalMapping) !== sourceIdentityKey(canonicalPacket)
        || canonicalPacket.normalizedSeriesTitle !== resolution.resolvedNormalizedSeriesTitle
        || canonicalMapping.normalizedSeriesTitle !== resolution.resolvedNormalizedSeriesTitle
        || canonicalPacket.seriesYear !== resolution.resolvedSeriesYear
        || canonicalMapping.seriesYear !== resolution.resolvedSeriesYear
        || String(canonicalPacket.issueNumber) !== String(resolution.resolvedIssueNumber)
        || String(canonicalMapping.issueNumber) !== String(resolution.resolvedIssueNumber)) {
        throw new Error(`${packetId} source gap resolution at position ${resolution.sourcePosition} selectedIssueId differs from its canonical mapping row`);
      }
      if (issueIdFromMarvelUrl(canonicalMapping.marvelIssueUrl) !== resolution.selectedIssueId) {
        throw new Error(`${packetId} canonical repeat resolution at position ${resolution.sourcePosition} Marvel issue URL differs from selectedIssueId`);
      }
      const candidate = (mapping.candidateMetadata ?? []).find((item) => (
        Number(item.id) === resolution.selectedIssueId
      ));
      if (!candidate
        || issueIdFromMarvelUrl(candidate.detailUrl) !== resolution.selectedIssueId
        || candidate.seriesTitle !== resolution.resolvedNormalizedSeriesTitle
        || candidate.seriesYear !== resolution.resolvedSeriesYear
        || String(candidate.issueNumber) !== String(resolution.resolvedIssueNumber)) {
        throw new Error(`${packetId} canonical repeat resolution at position ${resolution.sourcePosition} has no matching candidate metadata`);
      }
    } else if (resolution.resolutionKind === 'exact-issue') {
      const exactMapping = mappingRows.find((row) => (
        row.sourcePosition === resolution.sourcePosition
      ));
      const exactIndex = mappingRows.indexOf(exactMapping);
      const exactPacket = packet.rows[exactIndex];
      if (Number(exactMapping?.selectedIssueId) !== resolution.selectedIssueId) {
        throw new Error(`${packetId} exact source gap resolution at position ${resolution.sourcePosition} selectedIssueId differs from its mapping row`);
      }
      if (issueIdFromMarvelUrl(exactMapping.marvelIssueUrl) !== resolution.selectedIssueId) {
        throw new Error(`${packetId} exact source gap resolution at position ${resolution.sourcePosition} Marvel issue URL differs from selectedIssueId`);
      }
      if (Number(exactPacket?.candidateIssueId) !== resolution.selectedIssueId
        || exactPacket.normalizedSeriesTitle !== resolution.resolvedNormalizedSeriesTitle
        || exactMapping.normalizedSeriesTitle !== resolution.resolvedNormalizedSeriesTitle
        || exactPacket.seriesYear !== resolution.resolvedSeriesYear
        || exactMapping.seriesYear !== resolution.resolvedSeriesYear
        || String(exactPacket.issueNumber) !== String(resolution.resolvedIssueNumber)
        || String(exactMapping.issueNumber) !== String(resolution.resolvedIssueNumber)) {
        throw new Error(`${packetId} exact source gap resolution at position ${resolution.sourcePosition} differs from its resolved packet and mapping identity`);
      }
      for (const field of [
        'sourceIssueReference',
        'sourceRangeReference',
        'sourceGroup',
        'normalizedSeriesTitle',
        'seriesYear',
        'issueNumber',
        'seriesId',
        'candidateIssueId',
        'manualSeriesSelectionApproved',
        'selectionNote',
      ]) {
        if (canonicalJson(exactMapping[field] ?? null)
          !== canonicalJson(exactPacket[field] ?? null)) {
          throw new Error(`${packetId} exact source gap resolution at position ${resolution.sourcePosition} mapping ${field} differs from its frozen packet row`);
        }
      }
      if (exactPacket.sourceIssueReference !== resolution.previousSourceIssueReference
        || (exactPacket.sourceRangeReference ?? null)
          !== (resolution.previousSourceRangeReference ?? null)) {
        throw new Error(`${packetId} exact source gap resolution at position ${resolution.sourcePosition} changed its source evidence`);
      }
      const candidate = (mapping.candidateMetadata ?? []).find((item) => (
        Number(item.id) === resolution.selectedIssueId
      ));
      if (!candidate
        || issueIdFromMarvelUrl(candidate.detailUrl) !== resolution.selectedIssueId
        || candidate.seriesTitle !== resolution.resolvedNormalizedSeriesTitle
        || candidate.seriesYear !== resolution.resolvedSeriesYear
        || String(candidate.issueNumber) !== String(resolution.resolvedIssueNumber)) {
        throw new Error(`${packetId} exact source gap resolution at position ${resolution.sourcePosition} has no matching candidate metadata`);
      }
    } else if (resolution.resolutionKind === 'exact-service-issue') {
      const row = mappingRows.find((entry) => entry.sourcePosition === resolution.sourcePosition);
      if (!row || canonicalJson(row.serviceIdentity) !== canonicalJson(resolution.serviceIdentity)
        || row.normalizedSeriesTitle !== resolution.resolvedNormalizedSeriesTitle
        || row.seriesYear !== resolution.resolvedSeriesYear
        || row.issueNumber !== resolution.resolvedIssueNumber
        || row.sourceIssueReference !== resolution.previousSourceIssueReference
        || (row.sourceRangeReference ?? null) !== (resolution.previousSourceRangeReference ?? null)) {
        throw new Error(`${packetId} service resolution differs from its packet and mapping identity`);
      }
      serviceIdentityFor(row);
    } else if (resolution.resolutionKind === 'owner-confirmed-identity') {
      const index = mappingRows.findIndex((row) => row.sourcePosition === resolution.sourcePosition);
      const confirmedMapping = mappingRows[index];
      const confirmedPacket = packet.rows[index];
      const evidence = resolution.identityEvidence;
      if (!confirmedMapping || !confirmedPacket
        || Number(confirmedMapping.selectedIssueId) !== resolution.selectedIssueId
        || confirmedMapping.identityEvidenceKind !== 'owner-confirmed-identity'
        || confirmedMapping.resolvedIssueTitle !== evidence.label
        || issueIdFromMarvelUrl(confirmedMapping.marvelIssueUrl) !== resolution.selectedIssueId
        || confirmedMapping.marvelIssueUrl !== evidence.url
        || sourceIdentityKey(confirmedMapping) !== sourceIdentityKey(confirmedPacket)
        || confirmedPacket.normalizedSeriesTitle !== resolution.resolvedNormalizedSeriesTitle
        || confirmedMapping.normalizedSeriesTitle !== resolution.resolvedNormalizedSeriesTitle
        || confirmedPacket.seriesYear !== resolution.resolvedSeriesYear
        || confirmedMapping.seriesYear !== resolution.resolvedSeriesYear
        || (confirmedPacket.issueNumber == null ? null : String(confirmedPacket.issueNumber))
          !== (resolution.resolvedIssueNumber == null ? null : String(resolution.resolvedIssueNumber))
        || (confirmedMapping.issueNumber == null ? null : String(confirmedMapping.issueNumber))
          !== (resolution.resolvedIssueNumber == null ? null : String(resolution.resolvedIssueNumber))
        || Number(confirmedPacket.candidateIssueId ?? 0) !== 0
        || Number(confirmedPacket.seriesId ?? 0) !== 0
        || (confirmedMapping.candidateIssueIds?.length ?? 0) !== 0
        || Object.hasOwn(confirmedMapping, 'providerProjection')
        || Object.hasOwn(confirmedMapping, 'recordedHttpReceipt')) {
        throw new Error(`${packetId} owner-confirmed identity at position ${resolution.sourcePosition} differs from its packet and mapping row`);
      }
      for (const field of [
        'sourceIssueReference',
        'sourceRangeReference',
        'sourceGroup',
      ]) {
        if (canonicalJson(confirmedMapping[field] ?? null)
          !== canonicalJson(confirmedPacket[field] ?? null)) {
          throw new Error(`${packetId} owner-confirmed identity at position ${resolution.sourcePosition} changed its source position evidence`);
        }
      }
      if ((mapping.candidateMetadata ?? []).some((candidate) => Number(candidate.id) === resolution.selectedIssueId)) {
        throw new Error(`${packetId} owner-confirmed identity at position ${resolution.sourcePosition} has fabricated provider metadata`);
      }
    }
  }
  const confirmedPositions = new Set((packet.sourceGapResolutions ?? [])
    .filter((resolution) => resolution.resolutionKind === 'owner-confirmed-identity')
    .map((resolution) => resolution.sourcePosition));
  for (const row of mappingRows) {
    if ((row.identityEvidenceKind === 'owner-confirmed-identity')
      !== confirmedPositions.has(row.sourcePosition)) {
      throw new Error(`${packetId} mapping row ${row.sourcePosition} has unbound owner-confirmed identity evidence`);
    }
    // Outside sources may fill an owner-confirmed row, never a provider-backed one, and only with
    // per-field provenance. It is kept off candidateMetadata so the fabricated-metadata check
    // still means what it says: nothing on such a row came from the provider.
    if (Object.hasOwn(row, 'externalMetadataSupplement')) {
      try {
        validateOwnerExternalSupplement(row);
      } catch (error) {
        throw new Error(`${packetId} mapping row ${row.sourcePosition} has an invalid external metadata supplement: ${error.message}`, { cause: error });
      }
    }
  }
  return true;
}

export function assertGapTransition(previousPacket, proposedPacket, proposedMapping, { provider } = {}) {
  validateFrozenPacket(previousPacket, {
    enforceApprovedResolutionDigest: false,
    allowLegacySourceGapResolutions: true,
    provider,
  });
  validateFrozenPacket(proposedPacket, { provider });
  assertMappingMatchesPacketOccurrences(proposedPacket, proposedMapping);
  const previousGaps = previousPacket.sourceGaps ?? [];
  if (previousGaps.length === 0) return true;
  const proposedGaps = new Map((proposedPacket.sourceGaps ?? [])
    .map((gap) => [gap.sourcePosition, gap]));
  const proposedRepeats = new Map((proposedPacket.repeatedSourceReferences ?? [])
    .map((reference) => [reference.sourcePosition, reference]));
  const proposedExclusions = new Map((proposedPacket.excludedSourceRows ?? [])
    .map((excluded) => [excluded.sourcePosition, excluded]));
  const proposedResolutions = new Map((proposedPacket.sourceGapResolutions ?? [])
    .map((resolution) => [resolution.sourcePosition, resolution]));
  const proposedPositions = sourcePositionsForPacket(proposedPacket);
  const rowsByPosition = new Map(proposedPositions
    .map((sourcePosition, index) => [sourcePosition, proposedPacket.rows[index]]));
  const mappingByPosition = new Map((proposedMapping.rows ?? [])
    .map((row) => [row.sourcePosition, row]));
  for (const previous of previousGaps) {
    const retained = proposedGaps.get(previous.sourcePosition);
    if (retained) {
      const closesAvailabilityGap = (
        previous.kind === 'published-metadata-gap'
        && previous.status === 'open'
        && retained.kind === 'availability-exclusion'
        && retained.status === 'closed'
      );
      if (sourceIdentityKey(retained) !== sourceIdentityKey(previous)
        || (!closesAvailabilityGap
          && (retained.kind !== previous.kind || retained.status !== previous.status))) {
        throw new Error(`Source gap at position ${previous.sourcePosition} changed identity or disposition`);
      }
      continue;
    }
    const excluded = proposedExclusions.get(previous.sourcePosition);
    if (excluded) {
      const resolution = proposedResolutions.get(previous.sourcePosition);
      const previousIdentity = {
        previousSourceIssueReference: previous.sourceIssueReference,
        previousSourceRangeReference: previous.sourceRangeReference ?? null,
        previousNormalizedSeriesTitle: previous.normalizedSeriesTitle,
        previousSeriesYear: previous.seriesYear,
        previousIssueNumber: String(previous.issueNumber),
      };
      if (previous.kind !== 'published-metadata-gap'
        || previous.status !== 'open'
        || resolution?.resolutionKind !== 'source-exclusion'
        || Object.entries(previousIdentity).some(([field, value]) => resolution[field] !== value)
        || excluded.sourceIssueReference !== previous.sourceIssueReference
        || resolution.exclusionReason !== excluded.reason
        || resolution.decisionScope !== excluded.decisionScope) {
        throw new Error(`Source gap at position ${previous.sourcePosition} has mismatched exclusion resolution evidence`);
      }
      continue;
    }
    const repeated = proposedRepeats.get(previous.sourcePosition);
    if (repeated && Object.hasOwn(repeated, 'canonicalRow')) {
      const resolution = proposedResolutions.get(previous.sourcePosition);
      const canonical = proposedPacket.rows[repeated.canonicalRow - 1];
      const canonicalMapping = proposedMapping.rows[repeated.canonicalRow - 1];
      if (previous.kind !== 'published-metadata-gap'
        || previous.status !== 'open'
        || !resolution
        || !canonical
        || !canonicalMapping) {
        throw new Error(`Source gap at position ${previous.sourcePosition} cannot become a canonical repeat`);
      }
      const previousIdentity = {
        previousSourceIssueReference: previous.sourceIssueReference,
        previousSourceRangeReference: previous.sourceRangeReference ?? null,
        previousNormalizedSeriesTitle: previous.normalizedSeriesTitle,
        previousSeriesYear: previous.seriesYear,
        previousIssueNumber: String(previous.issueNumber),
      };
      if (Object.entries(previousIdentity).some(([field, value]) => resolution[field] !== value)
        || resolution.canonicalRow !== repeated.canonicalRow
        || resolution.selectedIssueId !== Number(canonicalMapping.selectedIssueId)
        || sourceIdentityKey(repeated) !== sourceIdentityKey(canonical)
        || sourceIdentityKey(canonicalMapping) !== sourceIdentityKey(canonical)) {
        throw new Error(`Source gap at position ${previous.sourcePosition} has mismatched repeat resolution evidence`);
      }
      continue;
    }
    if (repeated && Object.hasOwn(repeated, 'canonicalGapPosition')) {
      const resolution = proposedResolutions.get(previous.sourcePosition);
      const canonicalGap = proposedGaps.get(repeated.canonicalGapPosition);
      const previousIdentity = {
        previousSourceIssueReference: previous.sourceIssueReference,
        previousSourceRangeReference: previous.sourceRangeReference ?? null,
        previousNormalizedSeriesTitle: previous.normalizedSeriesTitle,
        previousSeriesYear: previous.seriesYear,
        previousIssueNumber: String(previous.issueNumber),
      };
      if (previous.kind !== 'published-metadata-gap'
        || previous.status !== 'open'
        || !canonicalGap
        || resolution?.resolutionKind !== 'canonical-gap-repeat'
        || Object.entries(previousIdentity).some(([field, value]) => resolution[field] !== value)
        || resolution.canonicalGapPosition !== repeated.canonicalGapPosition
        || sourceIdentityKey(repeated) !== sourceIdentityKey(canonicalGap)) {
        throw new Error(`Source gap at position ${previous.sourcePosition} has mismatched source-gap repeat resolution evidence`);
      }
      continue;
    }
    if (previous.kind !== 'published-metadata-gap' || previous.status !== 'open') {
      throw new Error(`Closed source gap at position ${previous.sourcePosition} cannot become exact`);
    }
    const row = rowsByPosition.get(previous.sourcePosition);
    const mappingRow = mappingByPosition.get(previous.sourcePosition);
    if (!row || !mappingRow || mappingRow.resolutionStatus !== 'exact') {
      throw new Error(`Open source gap at position ${previous.sourcePosition} disappeared without an exact replacement`);
    }
    const resolution = proposedResolutions.get(previous.sourcePosition);
    const sameIdentity = sourceIdentityKey(row) === sourceIdentityKey(previous)
      && sourceIdentityKey(mappingRow) === sourceIdentityKey(previous);
    const previousIdentity = {
      previousSourceIssueReference: previous.sourceIssueReference,
      previousSourceRangeReference: previous.sourceRangeReference ?? null,
      previousNormalizedSeriesTitle: previous.normalizedSeriesTitle,
      previousSeriesYear: previous.seriesYear,
      previousIssueNumber: String(previous.issueNumber),
    };
    const service = serviceIdentityFor(mappingRow);
    const serviceResolution = service && resolution?.resolutionKind === 'exact-service-issue'
      && canonicalJson(resolution.serviceIdentity) === canonicalJson(mappingRow.serviceIdentity)
      && Object.entries(previousIdentity).every(([field, value]) => resolution[field] === value);
    if (service && !serviceResolution) {
      throw new Error(`Open source gap at position ${previous.sourcePosition} requires exact service resolution evidence`);
    }
    const evidenceBoundIdentityChange = serviceResolution || ['exact-issue', 'owner-confirmed-identity']
      .includes(resolution?.resolutionKind)
      && resolution.selectedIssueId === Number(mappingRow.selectedIssueId)
      && Object.entries(previousIdentity).every(([field, value]) => resolution[field] === value);
    if (!sameIdentity && !evidenceBoundIdentityChange) {
      throw new Error(`Open source gap at position ${previous.sourcePosition} changed identity without exact resolution evidence`);
    }
  }
  return true;
}

function assertManifestProposal(packet, provider) {
  const manifest = packet.proposedManifest;
  if (!isPlainObject(manifest)) throw new Error(`${packet.id} proposedManifest must be an object`);
  if (manifest.id !== packet.id) throw new Error(`${packet.id} proposedManifest id does not match the packet`);
  if (manifest.sourcePage !== packet.sourceUrl) {
    throw new Error(`${packet.id} proposedManifest sourcePage does not match the packet`);
  }
  if ((manifest.sourceSection ?? null) !== (packet.sourceSection ?? null)) {
    throw new Error(`${packet.id} proposedManifest sourceSection does not match the packet`);
  }
  const publishedAndGapCount = packet.expectedCount + (packet.sourceGaps?.length ?? 0);
  if (manifest.expect !== packet.expectedCount && manifest.expect !== publishedAndGapCount) {
    throw new Error(`${packet.id} proposedManifest expect does not match its published rows or published and gap rows`);
  }
  if (manifest.sourceOrigin !== provider.sourceOrigin) {
    throw new Error(`${packet.id} proposedManifest has the wrong source origin`);
  }
  if (manifest.sourceLicense !== null) {
    throw new Error(`${packet.id} proposedManifest must keep sourceLicense null`);
  }
  if (manifest.sourceFile !== `${packet.id}.md`) {
    throw new Error(`${packet.id} proposedManifest sourceFile must be ${packet.id}.md`);
  }
  if (manifest.out !== `${packet.id.replaceAll('-', '_')}.json`) {
    throw new Error(`${packet.id} proposedManifest out does not match its id`);
  }
  if (!(provider.allowMissingCover === true && manifest.coverIssueId === null)
    && (!Number.isInteger(Number(manifest.coverIssueId)) || Number(manifest.coverIssueId) <= 0)) {
    throw new Error(`${packet.id} proposedManifest must name an exact coverIssueId`);
  }
}

export function canonicalJson(value) {
  return JSON.stringify(canonicalValue(value));
}

export function digestCanonicalJson(value) {
  return createHash('sha256').update(canonicalJson(value), 'utf8').digest('hex');
}

export function packetDigestFor(packet) {
  const payload = { ...packet };
  delete payload.packetDigest;
  return digestCanonicalJson(payload);
}

export function mappingDigestFor(mapping) {
  return digestCanonicalJson(selectedFields(mapping, MAPPING_DIGEST_FIELDS));
}

export function reportDigestFor(report) {
  return digestCanonicalJson(selectedFields(report, REPORT_DIGEST_FIELDS));
}

export function approvalDigestFor(relationshipReview) {
  const payload = { ...relationshipReview };
  delete payload.approvalDigest;
  return digestCanonicalJson(payload);
}

// Discovery judgments can change after a list's packet was approved without changing its
// issue relationships, so frozen packets and digests compare without them.
// Writers are derived for discovery at the same time, from credits the packet already reviewed,
// and so is the list of other bundled lists each one wholly contains.
export function withoutDiscoveryTags(entry) {
  if (!entry) return entry;
  const rest = { ...entry };
  delete rest.storyTypes;
  delete rest.tones;
  delete rest.chapterTags;
  delete rest.writers;
  delete rest.contains;
  delete rest.universeIds;
  delete rest.universeScopes;
  delete rest.recommendedBy;
  delete rest.hostDividers;
  delete rest.characterPages;
  return rest;
}

// Carries a published entry's discovery tags onto an entry rebuilt from its packet, in the
// published key order, so a rewrite that changes nothing else leaves the manifest byte-identical.
export function withPublishedDiscoveryTags(next, published) {
  const tagged = { ...next };
  for (const field of ['storyTypes', 'tones', 'universeIds', 'universeScopes']) {
    if (Object.hasOwn(published ?? {}, field)) tagged[field] = published[field];
  }
  const order = Object.keys(published ?? {}).filter((key) => Object.hasOwn(tagged, key));
  const keys = [...order, ...Object.keys(tagged).filter((key) => !order.includes(key))];
  return Object.fromEntries(keys.map((key) => [key, tagged[key]]));
}

export function libraryDigestFor(manifest, orderIssueIds) {
  const reviewedManifest = {
    ...manifest,
    lists: manifest.lists.map(({
      spotlightKind: _spotlightKind,
      partitionFile: _partitionFile,
      catalog: _catalog,
      storylines: _storylines,
      storylinesChildren: _storylinesChildren,
      storyTypes: _storyTypes,
      tones: _tones,
      writers: _writers,
      contains: _contains,
      chapterTags: _chapterTags,
      universeIds: _universeIds,
      universeScopes: _universeScopes,
      // A critic's credit is editorial discovery, like the tags above, and leaves reading content alone.
      recommendedBy: _recommendedBy,
      // Host dividers label stretches of a list a review already saw and move no comic.
      hostDividers: _hostDividers,
      // A link to a character's own page introduces the list and moves no comic.
      characterPages: _characterPages,
      ...entry
    }) => entry),
  };
  return digestCanonicalJson({ manifest: reviewedManifest, orderIssueIds });
}

export function libraryDigestExcludingOrders(library, excludedOrderIds = []) {
  const excluded = new Set(excludedOrderIds);
  const lists = (library?.manifest?.lists ?? [])
    .filter((entry) => !excluded.has(entry.id));
  const paths = Array.isArray(library?.manifest?.paths)
    ? library.manifest.paths.filter((entry) => (
      !excluded.has(entry.id)
      && !entry.steps?.some((step) => excluded.has(step))
    ))
    : library?.manifest?.paths;
  const orderIssueIds = Array.isArray(library?.orderIssueIds)
    ? library.orderIssueIds.filter((entry) => !excluded.has(entry.id))
    : Object.fromEntries(
      Object.entries(library?.orderIssueIds ?? {})
        .filter(([id]) => !excluded.has(id)),
    );
  return libraryDigestFor({ ...library.manifest, lists, paths }, orderIssueIds);
}

export function validateMappingDigest(mapping) {
  assertSha256(mapping?.mappingDigest, `${mapping?.id ?? 'Mapping'} mappingDigest`);
  const actual = mappingDigestFor(mapping);
  if (actual !== mapping.mappingDigest) {
    throw new Error(`${mapping?.id ?? 'Mapping'} mapping digest is stale`);
  }
  return true;
}

export function validateReportDigest(report) {
  assertSha256(report?.reportDigest, `${report?.candidateId ?? 'Report'} reportDigest`);
  const actual = reportDigestFor(report);
  if (actual !== report.reportDigest) {
    throw new Error(`${report?.candidateId ?? 'Report'} report digest is stale`);
  }
  return true;
}

export function validateApprovalDigest(relationshipReview, candidateId = 'Candidate') {
  assertSha256(relationshipReview?.approvalDigest, `${candidateId} approvalDigest`);
  const actual = approvalDigestFor(relationshipReview);
  if (actual !== relationshipReview.approvalDigest) {
    throw new Error(`${candidateId} approval digest is stale`);
  }
  return true;
}

export function validateParentSourceBinding(parentSource, childId = 'Candidate') {
  const label = `${childId} parentSource`;
  if (!isPlainObject(parentSource)
    || canonicalJson(Object.keys(parentSource).sort())
      !== canonicalJson([
        'approvalDigest', 'id', 'mappingDigest', 'packetDigest', 'positions', 'reportDigest', 'sourceGroup',
      ])) {
    throw new Error(`${label} must bind the parent packet, mapping, report, approval and source positions`);
  }
  if (typeof parentSource.id !== 'string'
    || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(parentSource.id)
    || parentSource.id === childId) {
    throw new Error(`${label} id must name a different lower-kebab-case guide`);
  }
  for (const field of ['packetDigest', 'mappingDigest', 'reportDigest', 'approvalDigest']) {
    assertSha256(parentSource[field], `${label} ${field}`);
  }
  assertNonEmptyString(parentSource.sourceGroup, `${label} sourceGroup`);
  if (parentSource.sourceGroup !== parentSource.sourceGroup.trim()
    || !Array.isArray(parentSource.positions) || parentSource.positions.length === 0
    || parentSource.positions.some((position, index) => !Number.isInteger(position) || position < 1
      || (index > 0 && position <= parentSource.positions[index - 1]))) {
    throw new Error(`${label} requires a trimmed sourceGroup and ascending unique positions`);
  }
  return true;
}

function parentOccurrences(packet) {
  const positions = sourcePositionsForPacket(packet);
  const occurrences = new Map(positions.map((position, index) => [
    position, { kind: 'row', value: packet.rows[index] },
  ]));
  for (const [field, kind] of [
    ['sourceGaps', 'gap'],
    ['repeatedSourceReferences', 'repeat'],
    ['excludedSourceRows', 'excluded'],
    ['nonCountingSourceReferences', 'non-counting'],
  ]) {
    for (const value of packet[field] ?? []) occurrences.set(value.sourcePosition, { kind, value });
  }
  return occurrences;
}

function repeatTargetPosition(packet, reference) {
  if (Object.hasOwn(reference, 'canonicalRow')) {
    return sourcePositionsForPacket(packet)[reference.canonicalRow - 1];
  }
  return reference.canonicalGapPosition ?? reference.canonicalGapSourcePosition;
}

function withoutFields(value, fields) {
  const copy = { ...value };
  for (const field of fields) delete copy[field];
  return copy;
}

function sameMappedSourceRow(row, mapped) {
  return [
    'sourceIssueReference', 'sourceRangeReference', 'sourceGroup', 'normalizedSeriesTitle',
    'seriesYear', 'issueNumber', 'metadataIssueNumber', 'seriesId', 'candidateIssueId',
    'manualSeriesSelectionApproved', 'serviceIdentity',
  ].every((field) => canonicalJson(row?.[field] ?? null) === canonicalJson(mapped?.[field] ?? null));
}

function assertReviewedParent(parentPacket, mapping, report) {
  const id = parentPacket.id;
  validateMappingDigest(mapping);
  if (mapping.id !== id || mapping.inventoryId !== parentPacket.inventoryId
    || mapping.packetDigest !== parentPacket.packetDigest
    || mapping.sourceUrl !== parentPacket.sourceUrl
    || (mapping.sourceSection ?? null) !== (parentPacket.sourceSection ?? null)
    || canonicalJson(mapping.proposedManifest) !== canonicalJson(parentPacket.proposedManifest)
    || canonicalJson(mapping.approvedManifest) !== canonicalJson(parentPacket.proposedManifest)
    || mapping.reviewStatus !== 'approved') {
    throw new Error(`${id} parent mapping does not match its approved packet`);
  }
  assertNonEmptyString(mapping.packetReview, `${id} parent packetReview`);
  assertMappingMatchesPacketOccurrences(parentPacket, mapping);
  validateReportDigest(report);
  if (report.candidateId !== id || report.packetDigest !== parentPacket.packetDigest
    || report.mappingDigest !== mapping.mappingDigest
    || report.candidateCount !== mapping.rows.length
    || !Array.isArray(report.comparisons)
    || report.comparisonCount !== report.comparisons.length
    || (report.sourceCounts != null
      && canonicalJson(report.sourceCounts) !== canonicalJson(sourceCountsForPacket(parentPacket)))) {
    throw new Error(`${id} parent report does not match its approved packet and mapping`);
  }
  const review = mapping.relationshipReview;
  if (!isPlainObject(review) || !['human', 'stronger-model'].includes(review.authorityType)) {
    throw new Error(`${id} parent relationship review requires independent authority`);
  }
  for (const field of ['authorityIdentity', 'rationale', 'reviewedAt']) {
    assertNonEmptyString(review[field], `${id} parent relationship review ${field}`);
  }
  validateApprovalDigest(review, id);
  if (review.reportDigest !== report.reportDigest
    || review.packetDigest !== parentPacket.packetDigest
    || review.mappingDigest !== mapping.mappingDigest
    || review.libraryDigest !== report.libraryDigest
    || canonicalJson(review.peerDigests) !== canonicalJson(report.peerDigests)
    || !Array.isArray(review.dispositions)
    || review.dispositions.length !== report.comparisons.length) {
    throw new Error(`${id} parent approval does not match its reviewed report`);
  }
  const dispositions = new Map();
  for (const disposition of review.dispositions) {
    if (!disposition?.orderId || dispositions.has(disposition.orderId)) {
      throw new Error(`${id} parent relationship dispositions are incomplete`);
    }
    dispositions.set(disposition.orderId, disposition);
  }
  const seen = new Set();
  for (const comparison of report.comparisons) {
    const disposition = dispositions.get(comparison.orderId);
    const authorities = comparison.relationship === 'none'
      ? ['policy', 'human', 'stronger-model'] : ['human', 'stronger-model'];
    if (!comparison.orderId || seen.has(comparison.orderId)
      || comparison.relationship === 'exact'
      || !disposition || disposition.relationship !== comparison.relationship
      || disposition.decision !== 'approved'
      || !authorities.includes(disposition.authorityType)
      || disposition.reviewedAt !== review.reviewedAt) {
      throw new Error(`${id} parent relationship dispositions do not match its report`);
    }
    for (const field of ['authorityIdentity', 'rationale', 'reviewedAt']) {
      assertNonEmptyString(disposition[field], `${id} parent disposition ${field}`);
    }
    seen.add(comparison.orderId);
  }
}

export function validateParentSourceProof(packet, inventoryRecord, proof) {
  const binding = packet.parentSource;
  validateParentSourceBinding(binding, packet.id);
  if (!isPlainObject(proof)) throw new Error(`${packet.id} parent source proof is missing`);
  if (!inventoryRecord || inventoryRecord.id !== packet.id || packet.inventoryId !== packet.id
    || canonicalJson(inventoryRecord.parentSource) !== canonicalJson(binding)
    || inventoryRecord.sourceSection !== binding.sourceGroup
    || packet.sourceSection !== binding.sourceGroup) {
    throw new Error(`${packet.id} parent source binding differs from its inventory or source section`);
  }
  const {
    parentPacket, parentMapping, parentReport, parentInventoryRecord,
    parentCatalogEntry, parentIssueIds,
  } = proof;
  if (parentPacket?.id !== binding.id || parentPacket.inventoryId !== binding.id
    || parentPacket.packetDigest !== binding.packetDigest
    || parentPacket.sourceUrl !== packet.sourceUrl || parentPacket.sourceSection != null
    || parentPacket.parentSource != null || parentInventoryRecord?.id !== binding.id
    || parentInventoryRecord.sourceSection != null || parentInventoryRecord.parentSource != null
    || parentMapping?.mappingDigest !== binding.mappingDigest
    || parentReport?.reportDigest !== binding.reportDigest
    || parentMapping?.relationshipReview?.approvalDigest !== binding.approvalDigest) {
    throw new Error(`${packet.id} parent source proof names a different whole-page parent`);
  }
  validateFrozenPacket(parentPacket, {
    expectedId: binding.id,
    inventoryRecord: parentInventoryRecord,
  });
  assertReviewedParent(parentPacket, parentMapping, parentReport);
  const parentIds = parentMapping.rows.map((row) => String(mappedTrackingId(row)));
  if (parentCatalogEntry?.id !== binding.id
    || parentCatalogEntry.sourcePage !== packet.sourceUrl
    || parentCatalogEntry.sourceSection != null
    || parentCatalogEntry.out !== parentPacket.proposedManifest.out
    || parentCatalogEntry.sourceFile !== parentPacket.proposedManifest.sourceFile
    || parentCatalogEntry.sourceOrigin !== parentPacket.proposedManifest.sourceOrigin
    || !Array.isArray(parentIssueIds)
    || canonicalJson(parentIssueIds.map(String)) !== canonicalJson(parentIds)) {
    throw new Error(`${packet.id} current parent identity or issue sequence differs from its review`);
  }

  const parent = parentOccurrences(parentPacket);
  const child = parentOccurrences(packet);
  const childPositions = sourcePositionsForPacket(packet);
  if (packet.rows.some((row, index) => (
    row.sourcePosition != null && row.sourcePosition !== childPositions[index]
  ))) {
    throw new Error(`${packet.id} child source positions do not match its occurrence mapping`);
  }
  const labelledPositions = [...parent.entries()]
    .filter(([, occurrence]) => occurrence.value.sourceGroup === binding.sourceGroup)
    .map(([position]) => position)
    .sort((left, right) => left - right);
  if (labelledPositions.length === 0) {
    throw new Error(`${packet.id} parent source group is absent from the reviewed packet`);
  }
  const first = labelledPositions[0];
  const last = labelledPositions[labelledPositions.length - 1];
  const expected = Array.from({ length: last - first + 1 }, (_, index) => first + index);
  if (canonicalJson(binding.positions) !== canonicalJson(expected)
    || child.size !== expected.length) {
    throw new Error(`${packet.id} parent source positions must cover the complete group in order`);
  }
  for (const adjacent of [parent.get(first - 1), parent.get(last + 1)]) {
    if (adjacent && !adjacent.value.sourceGroup) {
      throw new Error(`${packet.id} parent source group has an ambiguous supplemental boundary`);
    }
  }
  const parentRows = sourcePositionsForPacket(parentPacket);
  for (const [index, position] of binding.positions.entries()) {
    const source = parent.get(position);
    const selected = child.get(index + 1);
    if (!source || !selected || source.kind !== selected.kind) {
      throw new Error(`${packet.id} parent source occurrence ${position} changed kind or position`);
    }
    if (['row', 'gap'].includes(source.kind)
      && source.value.sourceGroup !== binding.sourceGroup) {
      throw new Error(`${packet.id} parent source positions cross another group`);
    }
    if ((parentPacket.sourceGapResolutions ?? []).some((entry) => entry.sourcePosition === position)
      || ['excluded', 'non-counting'].includes(source.kind)) {
      throw new Error(`${packet.id} parent source occurrence ${position} needs a separate reviewed route`);
    }
    if (source.kind === 'row') {
      const sourceIndex = parentRows.indexOf(position);
      const resolved = mappedTrackingId(parentMapping.rows[sourceIndex]);
      const expectedId = mappedTrackingId(source.value) ?? source.value.candidateIssueId;
      if (expectedId == null || String(expectedId) !== String(resolved)
        || !sameMappedSourceRow(source.value, parentMapping.rows[sourceIndex])
        || canonicalJson(withoutFields(source.value, ['sourcePosition']))
          !== canonicalJson(withoutFields(selected.value, ['sourcePosition']))) {
        throw new Error(`${packet.id} parent source row ${position} differs from its reviewed identity`);
      }
    } else if (source.kind === 'gap') {
      if (canonicalJson(withoutFields(source.value, ['sourcePosition', 'evidenceDigest']))
        !== canonicalJson(withoutFields(selected.value, ['sourcePosition', 'evidenceDigest']))) {
        throw new Error(`${packet.id} parent source gap ${position} differs from its evidence`);
      }
    } else if (source.kind === 'repeat') {
      const ignored = ['sourcePosition', 'canonicalRow', 'canonicalGapPosition', 'canonicalGapSourcePosition'];
      const target = repeatTargetPosition(packet, selected.value);
      if (canonicalJson(withoutFields(source.value, ignored))
        !== canonicalJson(withoutFields(selected.value, ignored))
        || binding.positions[target - 1] !== repeatTargetPosition(parentPacket, source.value)) {
        throw new Error(`${packet.id} parent source repeat ${position} differs from its evidence or target`);
      }
    }
  }
  return true;
}

export function validateParentSourceInventoryPeers(packet, records, childRecord, parentRecord) {
  if (!Array.isArray(records)) throw new Error(`${packet.id} inventory peers are missing`);
  const others = records.flatMap((record) => [
    ...(record === childRecord || record === parentRecord ? [] : [record]),
    ...(record.childSources ?? []),
  ]);
  return validateSourceIdentities([{
    id: packet.id,
    url: packet.sourceUrl,
    sourceSection: packet.sourceSection,
  }], others);
}

export function assertParentSourceMapping(packet, mapping, proof) {
  assertMappingMatchesPacketOccurrences(packet, mapping);
  const childPositions = sourcePositionsForPacket(packet);
  const parentPositions = sourcePositionsForPacket(proof.parentPacket);
  for (const [index, position] of childPositions.entries()) {
    const parentPosition = packet.parentSource.positions[position - 1];
    const parentIndex = parentPositions.indexOf(parentPosition);
    if (parentIndex < 0
      || !sameMappedSourceRow(packet.rows[index], mapping.rows[index])
      || String(mappedTrackingId(mapping.rows[index]))
        !== String(mappedTrackingId(proof.parentMapping.rows[parentIndex]))) {
      throw new Error(`${packet.id} mapping differs from its reviewed parent issue at position ${parentPosition}`);
    }
  }
  return true;
}

export function validatePacketProposal(packet, {
  expectedId = null,
  inventoryRecord = null,
  catalogEntries = [],
  provider = CBH_SOURCE_PROVIDER,
  enforceApprovedResolutionDigest = true,
  allowLegacySourceGapResolutions = false,
  containedChildMappings = [],
  parentSourceProof = null,
} = {}) {
  if (!isPlainObject(packet)) throw new Error('Frozen packet must be an object');
  const unexpected = Object.keys(packet).filter((field) => !PACKET_FIELDS.has(field));
  if (unexpected.length > 0) {
    throw new Error(`Frozen packet has unsupported fields: ${unexpected.join(', ')}`);
  }
  if (packet.schemaVersion !== 1) throw new Error('Frozen packet schemaVersion must be 1');
  assertNonEmptyString(packet.id, 'Frozen packet id');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(packet.id)) {
    throw new Error('Frozen packet id must be lower-kebab-case');
  }
  if (expectedId != null && packet.id !== expectedId) {
    throw new Error(`Frozen packet id ${packet.id} does not match requested id ${expectedId}`);
  }
  assertNonEmptyString(packet.inventoryId, `${packet.id} inventoryId`);
  assertNonEmptyString(packet.sourceUrl, `${packet.id} sourceUrl`);
  if (!isPlainObject(provider)
    || typeof provider.id !== 'string'
    || !Array.isArray(provider.hosts)
    || provider.hosts.length === 0
    || typeof provider.sourceOrigin !== 'string') {
    throw new Error(`${packet.id} source provider configuration is invalid`);
  }
  if (provider.requireSourceProvider && packet.sourceProvider !== provider.id) {
    throw new Error(`${packet.id} sourceProvider must be ${provider.id}`);
  }
  if (packet.sourceProvider != null && packet.sourceProvider !== provider.id) {
    throw new Error(`${packet.id} sourceProvider does not match ${provider.id}`);
  }
  let sourceUrl;
  try {
    sourceUrl = new URL(packet.sourceUrl);
  } catch {
    throw new Error(`${packet.id} sourceUrl must be an exact ${provider.id} page`);
  }
  if (sourceUrl.protocol !== 'https:' || !provider.hosts.includes(sourceUrl.hostname)) {
    throw new Error(`${packet.id} sourceUrl must be an exact ${provider.id} page`);
  }
  if (provider.requireSourceContentSha256) {
    assertSha256(packet.sourceContentSha256, `${packet.id} sourceContentSha256`);
  } else if (packet.sourceContentSha256 != null) {
    assertSha256(packet.sourceContentSha256, `${packet.id} sourceContentSha256`);
  }
  if (packet.sourceSection != null) {
    assertNonEmptyString(packet.sourceSection, `${packet.id} sourceSection`);
  }
  if (Object.hasOwn(packet, 'parentSource')) {
    validateParentSourceBinding(packet.parentSource, packet.id);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(packet.sourceRetrievedAt ?? ''))) {
    throw new Error(`${packet.id} sourceRetrievedAt must be a YYYY-MM-DD date`);
  }
  if (packet.sourceIssueBearingBlocksSha256 != null) {
    assertSha256(
      packet.sourceIssueBearingBlocksSha256,
      `${packet.id} sourceIssueBearingBlocksSha256`,
    );
  }
  assertNonEmptyString(packet.sourceBoundary, `${packet.id} sourceBoundary`);
  if (Object.hasOwn(packet, 'sourceExpansion')) {
    validateSourceExpansion(packet.sourceExpansion, `${packet.id} sourceExpansion`, packet);
  }
  if (!Array.isArray(packet.excludedSourceReferences)
    || packet.excludedSourceReferences.some((entry) => typeof entry !== 'string' || !entry.trim())) {
    throw new Error(`${packet.id} excludedSourceReferences must be an array of non-empty strings`);
  }
  if (new Set(packet.excludedSourceReferences).size !== packet.excludedSourceReferences.length) {
    throw new Error(`${packet.id} excludedSourceReferences contains a duplicate`);
  }
  if (!Array.isArray(packet.rows) || packet.rows.length === 0) {
    throw new Error(`${packet.id} rows must be a non-empty array`);
  }
  packet.rows.forEach((row, index) => assertPacketRow(row, index));
  sourcePositionsWithExpansion(packet, { allowLegacySourceGapResolutions });
  const approvedResolutionDigest = APPROVED_SOURCE_GAP_RESOLUTION_DIGESTS[packet.id];
  if (enforceApprovedResolutionDigest
    && approvedResolutionDigest
    && digestCanonicalJson(packet.sourceGapResolutions ?? []) !== approvedResolutionDigest) {
    throw new Error(`${packet.id} source gap resolution ledger differs from its approved transition evidence`);
  }
  if (!Number.isInteger(packet.expectedCount) || packet.expectedCount !== packet.rows.length) {
    throw new Error(`${packet.id} expectedCount must equal its row count`);
  }
  assertManifestProposal(packet, provider);
  if (Object.hasOwn(packet, 'sectionalGuide')) {
    const guide = packet.sectionalGuide;
    const entry = packet.proposedManifest;
    if (provider.id !== CBH_SOURCE_PROVIDER.id || !isPlainObject(guide)
      || guide.id !== packet.id || guide.name !== entry.name
      || !Number.isInteger(guide.year) || guide.year !== entry.timeline
      || entry.catalog !== false || entry.sectionKind !== 'reading-blocks'
      || packet.sourceSection != null || guide.layout?.guideId !== packet.id
      || guide.layout.positionCount !== packet.expectedCount) {
      throw new Error(`${packet.id} has an inconsistent sectional guide and manifest proposal`);
    }
  }
  if (!isPlainObject(packet.insertionAnchor)
    || Object.keys(packet.insertionAnchor).length !== 1
    || typeof packet.insertionAnchor.beforeId !== 'string'
    || !packet.insertionAnchor.beforeId.trim()
    || packet.insertionAnchor.beforeId === packet.id) {
    throw new Error(`${packet.id} insertionAnchor must name one different beforeId`);
  }
  if (inventoryRecord) {
    if (inventoryRecord.id !== packet.inventoryId) {
      throw new Error(`${packet.id} inventory identity does not match ${packet.inventoryId}`);
    }
    const registeredChild = childSourcesForRecord(inventoryRecord)
      .find((child) => child.id === packet.id);
    const inventorySourceUrl = registeredChild?.url ?? inventoryRecord.url ?? inventoryRecord.sourceUrl;
    if (inventorySourceUrl !== packet.sourceUrl) {
      throw new Error(`${packet.id} source URL differs from inventory record ${packet.inventoryId}`);
    }
    const retainedPublishedReuse = inventoryRecord.disposition === 'reuse-existing'
      && inventoryRecord.catalogIds?.includes(packet.id);
    if (['blocked', 'not-applicable'].includes(inventoryRecord.deliveryStatus)
      && !retainedPublishedReuse) {
      throw new Error(`${packet.id} inventory record is not eligible for preparation`);
    }
  }
  if (packet.parentSource != null) {
    validateParentSourceProof(packet, inventoryRecord, parentSourceProof);
    const parents = catalogEntries.filter((entry) => entry.id === packet.parentSource.id);
    if (parents.length > 1 || (parents.length === 1
      && canonicalJson(parents[0]) !== canonicalJson(parentSourceProof.parentCatalogEntry))) {
      throw new Error(`${packet.id} catalog parent differs from its verified parent source`);
    }
  } else if (inventoryRecord?.parentSource != null) {
    throw new Error(`${packet.id} packet is missing its inventory parent source binding`);
  }

  const catalogEntriesForPacket = catalogEntries.filter((entry) => entry.id === packet.id);
  if (catalogEntriesForPacket.length > 1) {
    throw new Error(`${packet.id} has duplicate catalog entries`);
  }
  const containedChildren = containedChildSourceIds(packet, {
    inventoryRecord,
    catalogEntries,
    childMappings: containedChildMappings,
    allowLegacySourceGapResolutions,
  });
  const existingRecords = catalogEntries
    .filter((entry) => entry.id !== packet.id)
    .map((entry) => ({
      id: entry.id,
      url: containedChildren.has(entry.id) || entry.id === packet.parentSource?.id
        ? null : entry.sourcePage,
      sourceSection: entry.sourceSection,
      catalogIds: [entry.id],
    }));
  validateBatchNoDuplicates([{
    id: packet.id,
    url: packet.sourceUrl,
    sourceSection: packet.sourceSection,
    catalogIds: [packet.proposedManifest.id],
  }], existingRecords, [], { sectionedListsAdmitWholePage: true });
  return true;
}

// A whole-page guide may share its exact source address with a split already shipped from it
// only when that split is provably one contiguous block of the guide itself. Silent War was
// shipped as positions 479-484 of the Civil War to Secret Invasion page before the full page was
// authored, and the source has no section to tell them apart. Any other shared address, or a
// child whose comics are not exactly that block in source order, still fails as a duplicate.
export function containedChildSourceIds(packet, {
  inventoryRecord = null,
  catalogEntries = [],
  childMappings = [],
  allowLegacySourceGapResolutions = false,
} = {}) {
  const contained = new Set();
  if (!Array.isArray(childMappings) || childMappings.length === 0) return contained;
  const label = `${packet.id} contained child source`;
  if (!inventoryRecord || inventoryRecord.id !== packet.id || packet.inventoryId !== packet.id
    || packet.sourceSection != null || Object.hasOwn(inventoryRecord, 'childSources')
    || (inventoryRecord.url ?? inventoryRecord.sourceUrl) !== packet.sourceUrl) {
    throw new Error(`${label} requires the packet to be its own whole-page inventory record`);
  }
  const positions = sourcePositionsForPacket(packet, { allowLegacySourceGapResolutions });
  const ordered = packet.rows
    .map((row, index) => ({ position: positions[index], issueId: row.candidateIssueId }))
    .sort((left, right) => left.position - right.position);
  for (const mapping of childMappings) {
    const childId = mapping?.id;
    if (typeof childId !== 'string' || childId === packet.id
      || !inventoryRecord.catalogIds?.includes(childId)) {
      throw new Error(`${label} ${childId} is not listed by inventory record ${packet.id}`);
    }
    if (contained.has(childId)) throw new Error(`${label} ${childId} is listed twice`);
    if (mapping.inventoryId !== packet.id || mapping.sourceUrl !== packet.sourceUrl
      || mapping.sourceSection != null || mapping.reviewStatus !== 'approved') {
      throw new Error(`${label} ${childId} mapping is not an approved split of the same whole page`);
    }
    const entries = catalogEntries.filter((entry) => entry.id === childId);
    if (entries.length !== 1 || entries[0].sourcePage !== packet.sourceUrl
      || entries[0].sourceSection != null) {
      throw new Error(`${label} ${childId} catalog entry does not name the same whole page`);
    }
    const rows = Array.isArray(mapping.rows) ? mapping.rows : [];
    const childIds = rows.map((row) => row.selectedIssueId);
    if (childIds.length === 0 || childIds.length !== mapping.approvedSourceCount
      || childIds.length !== entries[0].expect
      || rows.some((row) => !Number.isInteger(row.selectedIssueId)
        || !Array.isArray(row.selectedIssueIds) || row.selectedIssueIds.length !== 1
        || row.selectedIssueIds[0] !== row.selectedIssueId)) {
      throw new Error(`${label} ${childId} mapping must select one exact comic per approved row`);
    }
    const start = ordered.findIndex((row) => row.issueId === childIds[0]);
    const block = start < 0 ? [] : ordered.slice(start, start + childIds.length);
    const matches = block.length === childIds.length
      && block.every((row, index) => row.issueId === childIds[index]
        && Number.isInteger(row.position)
        && row.position === block[0].position + index)
      && ordered.filter((row) => childIds.includes(row.issueId)).length === childIds.length;
    if (!matches) {
      throw new Error(`${label} ${childId} is not one contiguous block of ${packet.id} in source order`);
    }
    contained.add(childId);
  }
  return contained;
}

export function validateFrozenPacket(packet, options = {}) {
  validatePacketProposal(packet, options);
  const sourceReview = packet.sourceReview;
  if (!isPlainObject(sourceReview)
    || !['human', 'stronger-model'].includes(sourceReview.authorityType)) {
    throw new Error(`${packet.id} sourceReview requires human or stronger-model authority`);
  }
  assertNonEmptyString(sourceReview.authorityIdentity, `${packet.id} sourceReview authorityIdentity`);
  assertNonEmptyString(sourceReview.rationale, `${packet.id} sourceReview rationale`);
  assertNonEmptyString(sourceReview.reviewedAt, `${packet.id} sourceReview reviewedAt`);
  assertSha256(packet.packetDigest, `${packet.id} packetDigest`);
  if (packetDigestFor(packet) !== packet.packetDigest) {
    throw new Error(`${packet.id} packet digest is stale`);
  }
  return true;
}

export function sourceIdentityForRecord(record) {
  if (!record || typeof record !== 'object') return null;
  const rawUrl = record.url ?? record.sourceUrl ?? record.sourcePage;
  const sourceUrl = rawUrl == null ? null : String(rawUrl).trim() || null;
  if (!sourceUrl) return null;
  const rawSection = record.sourceSection;
  const sourceSection = rawSection == null ? null : String(rawSection).trim() || null;
  return {
    key: JSON.stringify(sourceSection ? [sourceUrl, sourceSection] : [sourceUrl]),
    sourceUrl,
    sourceSection,
  };
}

// A published list that names its own section of a page reads only that part, so a whole-page
// packet may still be prepared beside it: Modern Timeline lead-ups name their event page's road
// section. Only callers comparing against published lists opt in; inventory registrations and
// records in the same batch stay strict.
function rememberSource(identity, seen, { sectionedListsAdmitWholePage = false } = {}) {
  if (!identity) return;
  if (!(sectionedListsAdmitWholePage && identity.sourceSection)) seen.urls.add(identity.sourceUrl);
  if (identity.sourceSection) seen.sections.add(identity.key);
  else seen.wholePages.add(identity.sourceUrl);
}

export function validateSourceIdentities(batchRecords = [], existingRecords = [], options = {}) {
  const seen = {
    urls: new Set(),
    wholePages: new Set(),
    sections: new Set(),
  };
  for (const record of existingRecords) rememberSource(sourceIdentityForRecord(record), seen, options);

  for (const record of batchRecords) {
    const identity = sourceIdentityForRecord(record);
    if (!identity) continue;
    if (identity.sourceSection) {
      if (seen.wholePages.has(identity.sourceUrl)) {
        throw new Error(`Duplicate source URL: ${identity.sourceUrl}`);
      }
      if (seen.sections.has(identity.key)) {
        throw new Error(`Duplicate source page and section: ${identity.sourceUrl} :: ${identity.sourceSection}`);
      }
    } else if (seen.urls.has(identity.sourceUrl)) {
      throw new Error(`Duplicate source URL: ${identity.sourceUrl}`);
    }
    rememberSource(identity, seen);
  }
  return true;
}

function assertField(name, value, predicate, message) {
  if (!predicate(value)) {
    throw new Error(`${name}: ${message}`);
  }
}

function childSourcesForRecord(record) {
  if (!Object.hasOwn(record, 'childSources')) return [];
  const label = `Record ${record.id} child sources`;
  if (record.disposition !== 'grouped-variant') {
    throw new Error(`${label} require a grouped-variant disposition`);
  }
  if (!Array.isArray(record.childSources) || record.childSources.length === 0) {
    throw new Error(`${label} must be a non-empty array`);
  }
  const parentAddress = record.url ?? record.sourceUrl;
  let parent;
  try {
    parent = new URL(parentAddress);
  } catch {
    throw new Error(`${label} require an absolute parent URL`);
  }
  if (parent.protocol !== 'https:' || parent.search || parent.hash
    || parent.username || parent.password || parent.href !== parentAddress) {
    throw new Error(`${label} require an exact HTTPS parent page`);
  }
  const parentPath = `${parent.pathname.replace(/\/+$/, '')}/`;
  const ids = new Set();
  const urls = new Set();
  for (const child of record.childSources) {
    if (!isPlainObject(child) || Object.keys(child).length !== 3
      || typeof child.id !== 'string'
      || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(child.id)
      || child.id === record.id
      || typeof child.url !== 'string'
      || !/^\d{4}-\d{2}-\d{2}$/.test(String(child.retrievedAt ?? ''))) {
      throw new Error(`${label} must contain exact child id, url and retrieval date`);
    }
    let url;
    try {
      url = new URL(child.url);
    } catch {
      throw new Error(`${label} must contain absolute child source URLs`);
    }
    if (url.protocol !== 'https:' || url.origin !== parent.origin
      || !url.pathname.startsWith(parentPath) || url.pathname === parentPath
      || url.search || url.hash || url.username || url.password || url.href !== child.url) {
      throw new Error(`${label} must name exact child source pages beneath the parent`);
    }
    if (ids.has(child.id) || urls.has(child.url)) {
      throw new Error(`${label} contain a duplicate child identity`);
    }
    ids.add(child.id);
    urls.add(child.url);
  }
  return record.childSources;
}

export function validateBatchNoDuplicates(batchRecords = [], existingRecords = [], peerRecords = [], options = {}) {
  const seenIds = new Set();
  const seenIssueSequences = new Set();
  const seenCatalogIds = new Set();

  const keysFor = (record) => {
    if (!record || typeof record !== 'object') {
      return null;
    }
    const recordId = record.id != null ? String(record.id) : null;
    const sourceIdentity = sourceIdentityForRecord(record);
    const selectedIssueIds = Array.isArray(record.selectedIssueIds)
      ? record.selectedIssueIds.map((entry) => String(entry))
      : (Array.isArray(record.issueIds)
        ? record.issueIds.map((entry) => String(entry))
        : (record.selectedIssueId != null ? [String(record.selectedIssueId)] : []));
    const catalogIds = Array.isArray(record.catalogIds)
      ? record.catalogIds.map((entry) => String(entry))
      : (record.catalogId != null ? [String(record.catalogId)] : []);
    return {
      recordId,
      sourceIdentity,
      sequenceKey: selectedIssueIds.length > 0 ? selectedIssueIds.join('|') : null,
      catalogIds,
    };
  };

  for (const record of existingRecords) {
    const keys = keysFor(record);
    if (!keys) continue;
    if (keys.recordId) seenIds.add(keys.recordId);
    if (keys.sequenceKey) seenIssueSequences.add(keys.sequenceKey);
    for (const catalogId of keys.catalogIds) seenCatalogIds.add(catalogId);
  }

  const candidateRecords = [...batchRecords, ...peerRecords];
  validateSourceIdentities(candidateRecords, existingRecords, options);
  for (const record of candidateRecords) {
    const keys = keysFor(record);
    if (!keys) continue;
    if (keys.recordId && seenIds.has(keys.recordId)) {
      throw new Error(`Duplicate batch id: ${keys.recordId}`);
    }
    if (keys.recordId) seenIds.add(keys.recordId);
    if (keys.sequenceKey && seenIssueSequences.has(keys.sequenceKey)) {
      throw new Error(`Duplicate selected issue sequence: ${keys.sequenceKey}`);
    }
    if (keys.sequenceKey) seenIssueSequences.add(keys.sequenceKey);
    for (const catalogId of keys.catalogIds) {
      if (seenCatalogIds.has(catalogId)) {
        throw new Error(`Duplicate catalog id: ${catalogId}`);
      }
      seenCatalogIds.add(catalogId);
    }
  }

  return true;
}

export function validateInventory(records) {
  if (!Array.isArray(records)) {
    throw new Error('The inventory must be an array');
  }
  if (records.length !== BASELINE_COUNT) {
    throw new Error(`The baseline inventory must contain ${BASELINE_COUNT} records, found ${records.length}`);
  }

  const counts = {
    event: 0,
    era: 0,
    'sub-guide': 0,
    bridge: 0,
    'fast-track': 0,
    commerce: 0,
  };

  const seenIds = new Set();
  const seenUrls = new Set();
  const positions = [];

  for (const [index, record] of records.entries()) {
    const position = index + 1;
    assertField(`Record ${position}`, record && typeof record === 'object', Boolean, 'must be an object');
    assertField(`Record ${position} position`, record.position, (value) => Number.isInteger(value) && value === position, 'must be the next integer position');
    positions.push(record.position);

    assertField(`Record ${position} id`, record.id, (value) => typeof value === 'string' && value.trim().length > 0, 'must be a non-empty string');
    if (seenIds.has(record.id)) {
      throw new Error(`Duplicate inventory id: ${record.id}`);
    }
    seenIds.add(record.id);

    assertField(`Record ${position} title`, record.title, (value) => typeof value === 'string' && value.trim().length > 0, 'must be a non-empty string');
    assertField(`Record ${position} url`, record.url, (value) => typeof value === 'string' && /^https?:\/\//.test(value.trim()), 'must be an absolute URL');
    if (seenUrls.has(record.url)) {
      throw new Error(`Duplicate inventory url: ${record.url}`);
    }
    seenUrls.add(record.url);

    assertField(`Record ${position} guideType`, record.guideType, (value) => GUIDE_TYPES.includes(value), 'must be a known guide type');
    assertField(`Record ${position} window`, record.window, (value) => /^Q[1-7]$/.test(value), 'must use Q1 through Q7');
    assertField(`Record ${position} disposition`, record.disposition, (value) => DISPOSITIONS.includes(value), 'must be a known disposition');
    assertField(`Record ${position} reason`, record.reason, (value) => typeof value === 'string' && value.trim().length > 0, 'must be a non-empty string');
    assertField(`Record ${position} sourceRetrievedAt`, record.sourceRetrievedAt, (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value)), 'must be a YYYY-MM-DD date string');
    assertField(`Record ${position} overlapIds`, record.overlapIds, Array.isArray, 'must be an array');
    assertField(`Record ${position} catalogIds`, record.catalogIds, Array.isArray, 'must be an array');
    assertField(`Record ${position} deliveryStatus`, record.deliveryStatus, (value) => DELIVERY_STATUSES.includes(value), 'must be a known delivery status');

    counts[record.guideType] += 1;

    validateInventoryRecord(record);
    if (record.parentSource != null) {
      throw new Error(`Baseline inventory does not accept a parent source for ${record.id}`);
    }
    for (const child of childSourcesForRecord(record)) {
      if (seenIds.has(child.id)) throw new Error(`Duplicate inventory id: ${child.id}`);
      if (seenUrls.has(child.url)) throw new Error(`Duplicate inventory url: ${child.url}`);
      seenIds.add(child.id);
      seenUrls.add(child.url);
    }
    if (record.guideType === 'commerce' && record.disposition !== 'excluded') {
      throw new Error(`commerce record ${record.id} must be excluded`);
    }
    if (record.id === 'armageddon-2026' && record.disposition !== 'deferred') {
      throw new Error('armageddon-2026 must remain deferred');
    }
    if (new Set(record.overlapIds).size !== record.overlapIds.length) {
      throw new Error(`Record ${record.id} contains duplicate overlap ids`);
    }
    if (new Set(record.catalogIds).size !== record.catalogIds.length) {
      throw new Error(`Record ${record.id} contains duplicate catalog ids`);
    }
  }

  const expectedCounts = {
    event: 42,
    era: 14,
    'sub-guide': 14,
    bridge: 10,
    'fast-track': 3,
    commerce: 3,
  };

  const mismatchedCounts = Object.entries(expectedCounts).filter(([key, count]) => counts[key] !== count);
  if (mismatchedCounts.length > 0) {
    throw new Error(`Inventory totals do not match the contract: ${JSON.stringify(mismatchedCounts)}`);
  }

  if (positions.length !== BASELINE_COUNT || positions.some((value, idx) => value !== idx + 1)) {
    throw new Error(`Positions must be exactly 1 through ${BASELINE_COUNT}`);
  }

  return counts;
}

export async function readInventory(sourcePath) {
  const text = await readFile(sourcePath, 'utf8');
  const records = JSON.parse(text);
  validateInventory(records);
  return records;
}

function validateInventoryRecord(record, { baseline = false } = {}) {
  const position = record?.position ?? 'unknown';
  assertField(`Record ${position}`, record && typeof record === 'object', Boolean, 'must be an object');
  assertField(`Record ${position} id`, record.id, (value) => typeof value === 'string' && value.trim().length > 0, 'must be a non-empty string');
  assertField(`Record ${position} title`, record.title, (value) => typeof value === 'string' && value.trim().length > 0, 'must be a non-empty string');
  assertField(`Record ${position} url`, record.url, (value) => typeof value === 'string' && /^https?:\/\//.test(value.trim()), 'must be an absolute URL');
  assertField(`Record ${position} guideType`, record.guideType, (value) => GUIDE_TYPES.includes(value), 'must be a known guide type');
  assertField(
    `Record ${position} window`,
    record.window,
    (value) => (!baseline && value == null) || /^Q[1-7]$/.test(value),
    baseline ? 'must use Q1 through Q7' : 'must use Q1 through Q7 or null',
  );
  assertField(`Record ${position} disposition`, record.disposition, (value) => DISPOSITIONS.includes(value), 'must be a known disposition');
  assertField(`Record ${position} reason`, record.reason, (value) => typeof value === 'string' && value.trim().length > 0, 'must be a non-empty string');
  assertField(`Record ${position} sourceRetrievedAt`, record.sourceRetrievedAt, (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value)), 'must be a YYYY-MM-DD date string');
  assertField(`Record ${position} overlapIds`, record.overlapIds, (value) => Array.isArray(value) && value.every((entry) => typeof entry === 'string'), 'must be an array of strings');
  assertField(`Record ${position} catalogIds`, record.catalogIds, (value) => Array.isArray(value) && value.every((entry) => typeof entry === 'string'), 'must be an array of strings');
  assertField(`Record ${position} deliveryStatus`, record.deliveryStatus, (value) => DELIVERY_STATUSES.includes(value), 'must be a known delivery status');
  childSourcesForRecord(record);
  if (record.parentSource != null) {
    validateParentSourceBinding(record.parentSource, record.id);
    if (record.sourceSection !== record.parentSource.sourceGroup) {
      throw new Error(`Record ${record.id} sourceSection differs from its parent source group`);
    }
  }

  if (baseline) {
    if (record.disposition === 'new-order' && record.deliveryStatus !== 'pending') {
      throw new Error(`new-order record ${record.id} must use deliveryStatus 'pending'`);
    }
    if (record.disposition !== 'new-order' && record.deliveryStatus !== 'not-applicable') {
      throw new Error(`non-new-order record ${record.id} must use deliveryStatus 'not-applicable'`);
    }
    if (record.overlapIds.length !== 0 || record.catalogIds.length !== 0) {
      throw new Error(`Baseline record ${record.id} must keep overlapIds and catalogIds empty`);
    }
    return;
  }

  if (record.disposition === 'new-order' && !['pending', 'ready', 'shipped', 'blocked'].includes(record.deliveryStatus)) {
    throw new Error(`new-order record ${record.id} has an invalid deliveryStatus: ${record.deliveryStatus}`);
  }
  if (record.disposition !== 'new-order' && !['not-applicable', 'blocked', 'ready', 'shipped'].includes(record.deliveryStatus)) {
    throw new Error(`Record ${record.id} has a deliveryStatus that does not fit its disposition: ${record.deliveryStatus}`);
  }
  if (record.deliveryStatus === 'blocked' && !record.reason?.trim()) {
    throw new Error(`Blocked record ${record.id} must include a blocker reason`);
  }
}

function validateCharacterInventoryRecord(record) {
  const label = `Character inventory ${record.id}`;
  if (!CHARACTER_DISPOSITIONS.has(record.centralDisposition)) {
    throw new Error(`${label} has invalid centralDisposition`);
  }
  if (!Array.isArray(record.labels) || record.labels.length === 0
      || record.labels.some((value) => typeof value !== 'string' || !value.trim())
      || new Set(record.labels).size !== record.labels.length) {
    throw new Error(`${label} labels must be unique non-empty strings`);
  }
  if (!Array.isArray(record.sourcePositions)
      || record.sourcePositions.length !== record.labels.length
      || record.sourcePositions.some((value) => !Number.isInteger(value) || value < 1)
      || new Set(record.sourcePositions).size !== record.sourcePositions.length) {
    throw new Error(`${label} sourcePositions must uniquely match labels`);
  }
  if (!Array.isArray(record.duplicateFlags)
      || (record.duplicateFlags.length !== 0
        && record.duplicateFlags.length !== record.sourcePositions.length)
      || record.duplicateFlags.some((value) => typeof value !== 'string' || !value.trim())) {
    throw new Error(`${label} duplicateFlags must be empty or match source positions`);
  }
  assertSha256(record.sourceContentSha256, `${label} sourceContentSha256`);
  if (!CHARACTER_BOUNDARY_STATUSES.has(record.sourceBoundaryStatus)) {
    throw new Error(`${label} has invalid sourceBoundaryStatus`);
  }
  if (!CHARACTER_HORIZON_STATUSES.has(record.metadataHorizonStatus)) {
    throw new Error(`${label} has invalid metadataHorizonStatus`);
  }

  const expectedState = {
    deferred: ['deferred', 'not-applicable', 'blocked-exact-resolution-not-run'],
    excluded: ['excluded', 'not-applicable', 'blocked-exact-resolution-not-run'],
    blocked: ['deferred', 'blocked', 'blocked-confirmed-post-horizon'],
    'pilot-approved': ['new-order', ['ready', 'shipped'], 'approved'],
    'reuse-existing': ['reuse-existing', 'not-applicable', 'approved'],
  }[record.centralDisposition];
  const actualState = [record.disposition, record.deliveryStatus, record.metadataHorizonStatus];
  if (actualState.some((value, index) => (
    Array.isArray(expectedState[index])
      ? !expectedState[index].includes(value)
      : value !== expectedState[index]
  ))) {
    throw new Error(`${label} state conflicts with centralDisposition`);
  }
}

export function validateInventoryState(records, {
  parentSourceProofs = new Map(),
  allInventoryRecords = records,
} = {}) {
  if (!Array.isArray(records)) {
    throw new Error('The inventory must be an array');
  }
  if (records.length === 0) throw new Error('The inventory must not be empty');
  if (!(parentSourceProofs instanceof Map) || !Array.isArray(allInventoryRecords)) {
    throw new Error('Inventory parent source proof inputs are invalid');
  }
  const verifiedParents = new Map();
  for (const record of records) {
    if (record?.parentSource == null) continue;
    validateParentSourceBinding(record.parentSource, record.id);
    const proof = parentSourceProofs.get(record.id);
    const parents = allInventoryRecords.filter((entry) => entry.id === record.parentSource.id);
    if (!proof || parents.length !== 1 || proof.childPacket?.id !== record.id
      || canonicalJson(withoutFields(parents[0], ['position']))
        !== canonicalJson(withoutFields(proof.parentInventoryRecord ?? {}, ['position']))) {
      throw new Error(`Record ${record.id} parent source proof is missing or does not name one inventory parent`);
    }
    validateFrozenPacket(proof.childPacket, {
      inventoryRecord: record,
      parentSourceProof: proof,
    });
    verifiedParents.set(record.id, record.parentSource.id);
  }
  const counts = {};
  const ids = new Set();
  const seenSources = [];
  const rememberInventorySource = (record) => {
    const unrelated = seenSources.filter((other) => (
      verifiedParents.get(record.id) !== other.id
      && verifiedParents.get(other.id) !== record.id
    ));
    try {
      validateSourceIdentities([record], unrelated);
    } catch (error) {
      const identity = sourceIdentityForRecord(record);
      if (error.message.startsWith('Duplicate source page and section:')) {
        throw new Error(`Duplicate inventory source section: ${identity.sourceUrl} :: ${identity.sourceSection}`, { cause: error });
      }
      throw new Error(`Duplicate inventory url: ${identity.sourceUrl}`, { cause: error });
    }
    seenSources.push(record);
  };
  for (const [index, record] of records.entries()) {
    validateInventoryRecord(record, { baseline: false });
    if (record.position !== index + 1) {
      throw new Error(`Record ${record.id} position must be ${index + 1}`);
    }
    if (ids.has(record.id)) throw new Error(`Duplicate inventory id: ${record.id}`);
    try {
      validateSourceIdentities([record], []);
    } catch (error) {
      throw new Error(`Record ${record.id} has an invalid source identity: ${error.message}`, { cause: error });
    }
    rememberInventorySource(record);
    ids.add(record.id);
    for (const child of childSourcesForRecord(record)) {
      if (ids.has(child.id)) throw new Error(`Duplicate inventory id: ${child.id}`);
      rememberInventorySource(child);
      ids.add(child.id);
    }
    if (new Set(record.overlapIds).size !== record.overlapIds.length) {
      throw new Error(`Record ${record.id} contains duplicate overlap ids`);
    }
    if (new Set(record.catalogIds).size !== record.catalogIds.length) {
      throw new Error(`Record ${record.id} contains duplicate catalog ids`);
    }
    const key = record.guideType;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  const isCharacterInventory = records.some((record) => (
    record.guideType === 'character-run'
    || Object.hasOwn(record, 'centralDisposition')
    || Object.hasOwn(record, 'sourceBoundaryStatus')
    || Object.hasOwn(record, 'metadataHorizonStatus')
  ));
  if (isCharacterInventory) {
    if (records.length !== CHARACTER_INVENTORY_COUNT) {
      throw new Error(`Character inventory must contain exactly ${CHARACTER_INVENTORY_COUNT} records`);
    }
    for (const record of records) validateCharacterInventoryRecord(record);
  }
  return counts;
}

export const validateLiveInventory = validateInventoryState;
export const validateInventorySchema = validateInventoryState;

const DECIMATION_BACKUP_IDS = Object.freeze([
  15874, 15800, 15921, 15958, 15937, 15920, 16102, 16142, 16120,
  16101, 16442, 16504, 16467, 16440, 16443, 16505, 16441,
]);
const DECIMATION_BACKUP_RANGE = 'X-Men: Endangered Species (One-shot, back-up issues)';

function validateBackupStoryExpansion(expansion, label, source, isMapping) {
  if (!isPlainObject(expansion)) throw new Error(`${label} must be an object`);
  const fields = ['kind', 'note', 'oneShotSourcePosition', 'backupSourcePositions', 'indexes'];
  const unexpected = Object.keys(expansion).filter((field) => !fields.includes(field));
  if (unexpected.length > 0) throw new Error(`${label} has unsupported fields: ${unexpected.join(', ')}`);
  const sourceUrl = 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/guide-part-5-decimation/';
  if (source?.id !== 'decimation' || source.sourceUrl !== sourceUrl) {
    throw new Error(`${label} is restricted to the specified Decimation source`);
  }
  const note = 'Endangered Species continues in the backup stories of the 16 comics after its one-shot. Their main stories are separate.';
  if (expansion.note !== note || expansion.oneShotSourcePosition !== 57
    || canonicalJson(expansion.backupSourcePositions)
      !== canonicalJson(Array.from({ length: 16 }, (_, index) => index + 58))) {
    throw new Error(`${label} must retain the approved note and exact source positions`);
  }
  const indexes = new Map([
    ['Comic Book Reading Orders', 'https://comicbookreadingorders.com/marvel/events/x-men-endangered-species-reading-order/'],
    ['UncannyXMen.net', 'https://uncannyxmen.net/story-arc/endangered-species'],
  ]);
  if (!Array.isArray(expansion.indexes) || expansion.indexes.length !== 2) {
    throw new Error(`${label} requires both reviewed indexes`);
  }
  for (const [index, entry] of expansion.indexes.entries()) {
    if (!isPlainObject(entry) || Object.keys(entry).some((field) => !['name', 'url', 'retrievedAt'].includes(field))) {
      throw new Error(`${label} index ${index + 1} has unsupported fields`);
    }
    validateSourceExpansion({
      kind: 'trade-anthology-index', name: entry.name, url: entry.url, retrievedAt: entry.retrievedAt,
    }, `${label} index ${index + 1}`);
    if (indexes.get(entry.name) !== entry.url) throw new Error(`${label} index ${index + 1} is not selected`);
    indexes.delete(entry.name);
  }
  if (indexes.size !== 0) throw new Error(`${label} indexes must be distinct`);
  for (const [index, id] of DECIMATION_BACKUP_IDS.entries()) {
    const position = index + 57;
    const rows = Array.isArray(source.rows)
      ? source.rows.filter((row) => row?.sourcePosition === position) : [];
    if (rows.length !== 1 || rows[0].candidateIssueId !== id
      || rows[0].sourceRangeReference !== DECIMATION_BACKUP_RANGE
      || (isMapping && (rows[0].resolutionStatus !== 'exact' || rows[0].selectedIssueId !== id
        || (Object.hasOwn(rows[0], 'selectedIssueIds')
          && canonicalJson(rows[0].selectedIssueIds) !== canonicalJson([id]))))) {
      throw new Error(`${label} source position ${position} must be the selected canonical comic`);
    }
  }
}

function sourcePositionsWithExpansion(packet, options = {}) {
  const positions = sourcePositionsForPacket(packet, options);
  if (packet.id === 'decimation' && packet.rows.some((row, index) => (
    (positions[index] !== 57 && row.sourceRangeReference === DECIMATION_BACKUP_RANGE)
    || DECIMATION_BACKUP_IDS.indexOf(row.candidateIssueId) > 0
  )) && packet.sourceExpansion?.kind !== 'backup-story-index') {
    throw new Error(`${packet.id} sourceExpansion is required for indexed backup comics`);
  }
  return positions;
}

function expansionAwarePositions(packet, mapping) {
  const positions = sourcePositionsWithExpansion(packet);
  if (packet.sourceExpansion?.kind === 'backup-story-index') {
    validateSourceExpansion(packet.sourceExpansion, `${packet.id} sourceExpansion`, packet);
    validateSourceExpansion(mapping?.sourceExpansion, `${packet.id} sourceExpansion`, mapping, true);
    const fields = [
      'sourceIssueReference', 'sourceRangeReference', 'sourceGroup', 'normalizedSeriesTitle',
      'seriesYear', 'issueNumber', 'metadataIssueNumber', 'seriesId', 'candidateIssueId',
      'manualSeriesSelectionApproved',
    ];
    for (let position = 57; position <= 73; position += 1) {
      const source = packet.rows.find((row) => row.sourcePosition === position);
      const mapped = mapping.rows.find((row) => row.sourcePosition === position);
      if (fields.some((field) => canonicalJson(source[field] ?? null) !== canonicalJson(mapped[field] ?? null))) {
        throw new Error(`${packet.id} sourceExpansion mapping differs at source position ${position}`);
      }
    }
  }
  return positions;
}
