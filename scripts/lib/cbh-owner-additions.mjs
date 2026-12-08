import { canonicalJson, digestCanonicalJson } from './cbh-inventory.mjs';

// An owner supplement is the owner's choice, not Comic Book Herald's, so it never enters the
// sealed packet or its mapping. Both stay byte-identical and replayable, and the additions are
// composed onto the mapping's published rows only here.
//
// Authority lives in this reviewed registry, never in the additions file: a file can fill in its
// own approval fields, but it cannot change the digests pinned below without a reviewed code
// change. Each entry binds the owner's recorded decision, the exact approved note, the additions
// file digest and the digest of the composed issue vector, so any edit to a row, an anchor, the
// note or the overlaps it discloses fails closed until it is reviewed again.
export const APPROVED_OWNER_ADDITIONS = Object.freeze({
  // The owner approved the seven comics and this exact note on 2026-12-07; the decision is
  // recorded as artifact 2 on Issue 1778. Witness rows come from the reviewed X-Force and MCU
  // prep mappings, and the composed vector equals the 45-comic projection lane 7 checked.
  'deadpool-best-of': Object.freeze({
    decisionReference: 'https://github.com/raymond-nassar/recap-page/issues/1778 artifact 2',
    readingNote: "We added seven comics to Comic Book Herald's picks to finish three stories.",
    additionsDigest: '68d68b9039fd2913ff0d85f8726514487d1858c342414b1b910cbe38367d775a',
    composedVectorDigest: '820d8090aaa60c037c1001997acdf030e5bc873275e01cdd50e5c39b54d27058',
  }),
});

const FILE_KEYS = [
  'additionsDigest', 'composedVectorDigest', 'groups', 'id', 'mappingDigest', 'ownerDecision',
  'packetDigest', 'readingNote', 'schemaVersion', 'sharedWith',
];
const DECISION_KEYS = ['authorityIdentity', 'authorityType', 'decidedAt', 'reference'];
const GROUP_KEYS = ['afterSourcePosition', 'rows', 'story'];
const ROW_KEYS = [
  'issueNumber', 'marvelIssueUrl', 'normalizedSeriesTitle', 'resolutionStatus', 'resolvedIssueTitle',
  'selectedIssueId', 'seriesYear', 'sourceIssueReference',
];
const SHA256 = /^[0-9a-f]{64}$/;

// The catalog is the last place the note can be changed after authoring, by a hand edit to the
// manifest, and the runtime only checks that it is plain text. So the build refuses any list in
// the registry whose note is not the exact approved one, including a list that dropped it.
export function ownerAdditionNoteProblems(lists, approvals = APPROVED_OWNER_ADDITIONS) {
  return lists
    .filter((entry) => Object.hasOwn(approvals, entry.id) && entry.readingNote !== approvals[entry.id].readingNote)
    .map((entry) => `${entry.id} reading note differs from the approved owner additions note`);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function exactKeys(value, keys, label) {
  assert(isPlainObject(value)
    && canonicalJson(Object.keys(value).sort()) === canonicalJson([...keys].sort()),
  `${label} must have exactly ${keys.join(', ')}`);
}

function text(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function normalizedReference(value) {
  return String(value ?? '').replace(/[\u2013\u2014]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();
}

function issueKey(series, year, number) {
  return `${normalizedReference(series)}|${Number(year)}|${normalizedReference(number)}`;
}

export function ownerAdditionsDigestFor(additions) {
  const payload = { ...additions };
  delete payload.additionsDigest;
  return digestCanonicalJson(payload);
}

// Every identity the sealed source already accounts for, whether published, repeated or
// excluded. An owner addition may not reuse any of them: a repeat would hide a duplicate and an
// excluded identity, such as Deadpool MAX, would quietly undo an owner exclusion.
function baseIdentities(mapping) {
  const ids = new Set();
  const keys = new Set();
  const references = new Set();
  for (const row of mapping.rows ?? []) {
    ids.add(String(row.selectedIssueId));
    for (const id of row.selectedIssueIds ?? []) ids.add(String(id));
    keys.add(issueKey(row.normalizedSeriesTitle, row.seriesYear, row.issueNumber));
    references.add(normalizedReference(row.sourceIssueReference));
  }
  for (const row of mapping.repeatedSourceReferences ?? []) {
    keys.add(issueKey(row.normalizedSeriesTitle, row.seriesYear, row.issueNumber));
    references.add(normalizedReference(row.sourceIssueReference));
  }
  for (const row of mapping.excludedSourceRows ?? []) {
    references.add(normalizedReference(row.sourceIssueReference));
  }
  for (const row of mapping.sourceGapResolutions ?? []) {
    keys.add(issueKey(row.previousNormalizedSeriesTitle, row.previousSeriesYear, row.previousIssueNumber));
    references.add(normalizedReference(row.previousSourceIssueReference));
  }
  for (const gap of mapping.sourceGaps ?? []) {
    references.add(normalizedReference(gap.sourceIssueReference));
  }
  return { ids, keys, references };
}

function validateRow(row, label) {
  exactKeys(row, ROW_KEYS, label);
  assert(row.resolutionStatus === 'exact', `${label} is not exact`);
  assert(Number.isSafeInteger(row.selectedIssueId) && row.selectedIssueId > 0,
    `${label} has no selected issue id`);
  const url = String(row.marvelIssueUrl).match(/^https:\/\/www\.marvel\.com\/comics\/issue\/(\d+)(?:\/|$)/);
  assert(url && Number(url[1]) === row.selectedIssueId, `${label} Marvel issue URL differs from its issue id`);
  for (const field of ['resolvedIssueTitle', 'sourceIssueReference', 'normalizedSeriesTitle', 'issueNumber']) {
    assert(text(row[field]), `${label} has no ${field}`);
  }
  assert(Number.isSafeInteger(row.seriesYear), `${label} has no series year`);
}

// Returns the published rows in reading order: each group of additions sits immediately after the
// source occurrence it completes, which is the story the owner chose to finish, rather than in a
// detached appendix.
export function composeOwnerAdditions(mapping, additions, {
  approvals = APPROVED_OWNER_ADDITIONS,
  otherOrders = null,
} = {}) {
  const id = mapping?.id;
  const approval = approvals[id];
  assert(approval, `${id} has no reviewed owner additions approval`);
  exactKeys(additions, FILE_KEYS, `${id} owner additions`);
  assert(additions.schemaVersion === 1 && additions.id === id, `${id} owner additions name a different list`);
  assert(additions.packetDigest === mapping.packetDigest, `${id} owner additions name a stale packet`);
  assert(additions.mappingDigest === mapping.mappingDigest, `${id} owner additions name a stale mapping`);
  for (const field of ['additionsDigest', 'composedVectorDigest']) {
    assert(SHA256.test(additions[field]), `${id} owner additions ${field} is malformed`);
  }
  assert(ownerAdditionsDigestFor(additions) === additions.additionsDigest, `${id} owner additions digest is stale`);
  exactKeys(additions.ownerDecision, DECISION_KEYS, `${id} owner decision`);
  assert(additions.ownerDecision.authorityType === 'human'
    && additions.ownerDecision.authorityIdentity === 'repository owner',
  `${id} owner additions need the repository owner's decision`);
  assert(text(additions.ownerDecision.reference) && text(additions.ownerDecision.decidedAt),
    `${id} owner decision has no reference`);
  assert(additions.ownerDecision.reference === approval.decisionReference,
    `${id} owner decision differs from the reviewed decision`);
  assert(additions.readingNote === approval.readingNote, `${id} reading note differs from the approved note`);
  assert(additions.additionsDigest === approval.additionsDigest, `${id} owner additions differ from review`);

  const published = new Map((mapping.rows ?? []).map((row, index) => [row.sourcePosition, index]));
  const base = baseIdentities(mapping);
  const seenIds = new Set();
  const seenKeys = new Set();
  const after = new Map();
  let previous = 0;
  assert(Array.isArray(additions.groups) && additions.groups.length > 0, `${id} owner additions have no groups`);
  additions.groups.forEach((group, groupIndex) => {
    const label = `${id} owner addition group ${groupIndex + 1}`;
    exactKeys(group, GROUP_KEYS, label);
    assert(text(group.story), `${label} has no story`);
    assert(published.has(group.afterSourcePosition), `${label} must follow a published source occurrence`);
    assert(group.afterSourcePosition > previous, `${label} anchors must ascend`);
    previous = group.afterSourcePosition;
    assert(Array.isArray(group.rows) && group.rows.length > 0, `${label} has no rows`);
    group.rows.forEach((row, rowIndex) => {
      const rowLabel = `${label} row ${rowIndex + 1}`;
      validateRow(row, rowLabel);
      const key = issueKey(row.normalizedSeriesTitle, row.seriesYear, row.issueNumber);
      assert(!base.ids.has(String(row.selectedIssueId)) && !base.keys.has(key)
        && !base.references.has(normalizedReference(row.sourceIssueReference)),
      `${rowLabel} overlaps an identity the source already published, repeated or excluded`);
      assert(!seenIds.has(row.selectedIssueId) && !seenKeys.has(key), `${rowLabel} duplicates another addition`);
      seenIds.add(row.selectedIssueId);
      seenKeys.add(key);
    });
    after.set(published.get(group.afterSourcePosition), group.rows);
  });

  const rows = (mapping.rows ?? []).flatMap((row, index) => [
    { kind: 'source', row },
    ...(after.get(index) ?? []).map((added) => ({ kind: 'owner', row: added })),
  ]);
  const vector = rows.map(({ row }) => String(row.selectedIssueId));
  const digest = digestCanonicalJson(vector);
  assert(digest === additions.composedVectorDigest, `${id} composed issue vector differs from its additions file`);
  assert(digest === approval.composedVectorDigest, `${id} composed issue vector differs from review`);
  const stripped = rows.filter(({ kind }) => kind === 'source').map(({ row }) => row);
  assert(canonicalJson(stripped) === canonicalJson(mapping.rows ?? []),
    `${id} removing the owner additions does not restore the sealed rows`);

  if (otherOrders) {
    const added = new Set([...seenIds].map(String));
    const shared = Object.fromEntries(otherOrders
      .filter((order) => order.id !== id)
      .map((order) => [order.id, order.issueIds.map(String).filter((issueId) => added.has(issueId))])
      .filter(([, ids]) => ids.length > 0)
      .sort(([left], [right]) => left.localeCompare(right)));
    assert(canonicalJson(shared) === canonicalJson(additions.sharedWith),
      `${id} owner additions now share comics with other lists that review did not see`);
  }
  return { rows, vector, readingNote: additions.readingNote, addedCount: seenIds.size };
}
