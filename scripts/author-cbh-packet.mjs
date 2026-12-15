#!/usr/bin/env node

import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { parseManifest } from '../src/js/lib/curated.js';
import { escapeLinkText } from '../src/js/lib/markdown.js';
import {
  assertFindOnlySourcePositions,
  assertMappingMatchesPacketOccurrences,
  assertParentSourceMapping,
  canonicalJson,
  containedChildSourceIds,
  digestCanonicalJson,
  libraryDigestExcludingOrders,
  validateApprovalDigest,
  validateFrozenPacket,
  validateMappingDigest,
  validateParentSourceBinding,
  validateParentSourceInventoryPeers,
  validateReportDigest,
  sourceCountsForPacket,
  validateSourceExpansion,
  validateSourceIdentities,
  withPublishedDiscoveryTags,
} from './lib/cbh-inventory.mjs';
import { CBH_LATER_ORDER_IDS } from './lib/cbro-evidence.mjs';
import { descriptionRevisions } from './lib/description-revisions.mjs';
import { loadLibrarySnapshot } from './report-order-overlap.mjs';
import { preflightPublicationWrites, readPublicationInputs } from './check-publication.mjs';
import { selectedUltimateRows, ultimateSelection } from './lib/ultimate-spider-man-selection.mjs';
import { mappedTrackingId, serviceIdentityFor } from './lib/cbh-service-identity.mjs';
import { checklistTitleForRow, findOnlyChecklistLine } from './lib/cbh-checklist-title.mjs';
import { deriveSectionalPartMappings } from './lib/cbh-sectional-parts.mjs';
import { buildSectionalFamily } from './lib/sectional-orders.mjs';
import { APPROVED_OWNER_ADDITIONS, composeOwnerAdditions, ownerAdditionNoteProblems } from './lib/cbh-owner-additions.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAPPINGS_DIR = path.join(ROOT, 'scripts', 'data', 'cbh-mappings');
const OVERLAPS_DIR = path.join(ROOT, 'scripts', 'data', 'cbh-overlaps');
const PACKETS_DIR = path.join(ROOT, 'scripts', 'data', 'cbh-packets');
const OWNER_ADDITIONS_DIR = path.join(ROOT, 'scripts', 'data', 'cbh-owner-additions');
const ORDERS_DIR = path.join(ROOT, 'src', 'data', 'orders');
const MANIFEST_PATH = path.join(ROOT, 'src', 'data', 'curated-lists.json');
const WOLVERINE_18_PEER_IDS = Object.freeze([
  'civil-war-to-secret-invasion',
  'world-war-hulk',
  'secret-wars-2015-event-tie-ins',
]);
const WOLVERINE_18_PEER_EVIDENCE_DIRECTORY = path.join(
  'scripts',
  'data',
  'cbh-source-ledgers',
  'wolverine-reading-order-identity-correction-v1',
  'peers',
);
const WOLVERINE_ID = 'wolverine-reading-order';
const WOLVERINE_GAP_DELTA_PEER_IDS = Object.freeze([
  ...WOLVERINE_18_PEER_IDS, 'avengers-standoff', 'civil-war-ii',
  'road-to-secret-empire', 'secret-empire-event',
]);
const WOLVERINE_GAP_DELTA_PLAN = path.join(
  'scripts', 'data', 'cbh-source-ledgers', 'wolverine-reading-order-identity-correction-v3', 'gap-delta-plan.json',
);
// Each published guide gets its own reviewed plan, peer set and slot list, so approving one
// correction can never widen the slots another guide's review covered.
const GAP_DELTA_ROUTES = Object.freeze({
  [WOLVERINE_ID]: Object.freeze({
    plan: WOLVERINE_GAP_DELTA_PLAN,
    peerIds: WOLVERINE_GAP_DELTA_PEER_IDS,
    sourcePositions: Object.freeze([46, 47, 48, 49, 50, 51, 52, 762, 1036, 1067]),
  }),
  'winter-soldier-bucky-barnes-reading-order': Object.freeze({
    plan: path.join('scripts', 'data', 'cbh-source-ledgers',
      'winter-soldier-bucky-barnes-reading-order-identity-correction-v1', 'gap-delta-plan.json'),
    peerIds: Object.freeze([]),
    sourcePositions: Object.freeze([405]),
  }),
  'emma-frost-reading-order': Object.freeze({
    plan: path.join('scripts', 'data', 'cbh-source-ledgers',
      'emma-frost-reading-order-identity-correction-v1', 'gap-delta-plan.json'),
    peerIds: Object.freeze([]),
    insertionAnchor: Object.freeze({ beforeId: 'doctor-octopus-otto-octavius-reading-order' }),
    sourcePositions: Object.freeze([788]),
  }),
  // Hope's review compares against Emma's corrected mapping, because both fill the same
  // Hellfire Gala comic and the published Emma vector already holds it when Hope is projected.
  'hope-summers-reading-order': Object.freeze({
    plan: path.join('scripts', 'data', 'cbh-source-ledgers',
      'hope-summers-reading-order-identity-correction-v1', 'gap-delta-plan.json'),
    peerIds: Object.freeze(['emma-frost-reading-order']),
    sourcePositions: Object.freeze([241]),
  }),
  'namor-sub-mariner-reading-order': Object.freeze({
    plan: path.join('scripts', 'data', 'cbh-source-ledgers',
      'namor-sub-mariner-reading-order-identity-correction-v1', 'gap-delta-plan.json'),
    peerIds: Object.freeze([]),
    sourcePositions: Object.freeze([369]),
  }),
});
// A reviewed gap delta rewrites published slots outside the packet routes. A route that rebuilds a
// guide from its captured rows must see that the delta is in place and refuse, rather than revert it.
export function hasAppliedGapDelta(payload, root = ROOT) {
  const route = GAP_DELTA_ROUTES[payload?.id];
  if (!route || !Array.isArray(payload.items)) return false;
  const { planDigest, ...plan } = JSON.parse(readFileSync(path.join(root, route.plan), 'utf8'));
  assert(digestCanonicalJson(plan) === planDigest, `${payload.id} gap-delta plan digest is stale`);
  assert(plan.id === payload.id && plan.replacements.length > 0, `${payload.id} gap-delta plan names no replacement`);
  return plan.replacements.every(({ index, issueId }) => payload.items[index]?.issueId === issueId);
}

// Republishing a guide re-inserts it before its packet's chronology anchor, which dates from first
// publication. Moon Knight's names xmen-claremont, retired on 2026-11-21, and the 1980s list's
// blood-hunt would move the card from slot 83 to 90. Each reviewed republication instead keeps its
// published slot, bound to the exact published entry, both neighbors and the approved count.
const PUBLISHED_REPUBLICATION_SLOTS = Object.freeze({
  'moon-knight-reading-order': Object.freeze({
    publishedEntrySha256: 'c596d21aedc1498b17f0fcaf2ee54ff6e13639273c9926280181468fec73ef65',
    afterId: 'loki-reading-order',
    beforeId: 'guardians-of-the-galaxy-reading-order',
    expect: 383,
  }),
  'the-55-best-marvel-comics-of-the-1980s': Object.freeze({
    publishedEntrySha256: 'c9cf2fe4512af6ccc07a91c77387202fb2dac3ef224447edba572027e744d9bd',
    afterId: 'the-25-essential-trades-to-marvel-comics-from-1961-to-2000',
    beforeId: 'the-best-marvel-cosmic-stories-of-all-time',
    expect: 189,
  }),
});
const SHA256 = /^[a-f0-9]{64}$/u;
const TYPHOGRAPHIC_DASHES = /[\u2013\u2014]/g;
const LEGACY_UNREGISTERED_PACKET = Object.freeze({
  id: 'modern-x-men-fast-track',
  digest: '7ad93b8af0104c6b889e5ceafe49dacde155fe2ec93348e9ae9a2e3c7cc5e46a',
});

export const FIRST_PACKET_IDS = Object.freeze([
  'secret-war',
  'spider-man-the-other',
  'world-war-hulk-aftersmash',
  'shadowland',
  'chaos-war',
  'axis',
  'spider-verse',
  'apocalypse-wars',
  'clone-conspiracy',
  'inhumans-vs-x-men',
]);

export const APPROVED_SELECTION_IDS = Object.freeze([
  'maximum-security',
  'decimation',
  'planet-hulk',
  'annihilation-conquest',
  'war-of-kings',
  'realm-of-kings',
  'thanos-imperative',
  'silent-war',
  'messiah-complex',
  'world-war-hulk',
]);

export const BLOCKED_SELECTION_IDS = Object.freeze([
  'decimation',
  'realm-of-kings',
  'world-war-hulk',
]);

export const SUBSTITUTION_IDS = Object.freeze([
  'messiah-war',
  'necrosha',
  'second-coming',
]);

// Catalog order follows each guide's verified first on-sale date, not the intake queue.
export const PACKET_IDS = Object.freeze([
  'maximum-security',
  'planet-hulk',
  'silent-war',
  'annihilation-conquest',
  'messiah-complex',
  'war-of-kings',
  'messiah-war',
  'necrosha',
  'second-coming',
  'thanos-imperative',
]);

export const THIRD_SELECTION_IDS = Object.freeze([
  'x-men-divided-we-stand',
  'x-men-manifest-destiny',
  'x-men-nation-x',
  'x-men-curse-of-the-mutants',
  'wolverine-goes-to-hell',
  'x-men-age-of-x',
  'x-men-schism',
  'x-men-regenesis',
  'doomwar',
  'spider-island',
]);

// The approved queue follows source position; the shelf follows verified first on-sale dates.
export const THIRD_PACKET_IDS = Object.freeze([
  'x-men-divided-we-stand',
  'x-men-manifest-destiny',
  'x-men-nation-x',
  'doomwar',
  'x-men-curse-of-the-mutants',
  'wolverine-goes-to-hell',
  'x-men-age-of-x',
  'x-men-schism',
  'spider-island',
  'x-men-regenesis',
]);

export const FOURTH_SELECTION_IDS = Object.freeze([
  'minimum-carnage',
  'x-termination',
  'avengers-enemy-within',
  'x-men-battle-of-the-atom',
  'revolutionary-war',
  'x-men-trial-of-jean-grey',
  'monsters-unleashed',
  'venomverse',
  'infinity-countdown-wars',
  'damnation',
]);

// Source order and verified first on-sale chronology are the same for this packet.
export const FOURTH_PACKET_IDS = FOURTH_SELECTION_IDS;

const INSERT_BEFORE = Object.freeze({
  'maximum-security': 'avengers-disassembled',
  'planet-hulk': 'civil-war',
  'silent-war': 'world-war-hulk-aftersmash',
  'annihilation-conquest': 'world-war-hulk-aftersmash',
  'messiah-complex': 'world-war-hulk-aftersmash',
  'war-of-kings': 'heroic-age-avengers',
  'messiah-war': 'heroic-age-avengers',
  necrosha: 'heroic-age-avengers',
  'second-coming': 'heroic-age-avengers',
  'thanos-imperative': 'heroic-age-avengers',
  'x-men-divided-we-stand': 'secret-invasion',
  'x-men-manifest-destiny': 'dark-reign-avengers',
  'x-men-nation-x': 'necrosha',
  doomwar: 'second-coming',
  'x-men-curse-of-the-mutants': 'shadowland',
  'wolverine-goes-to-hell': 'chaos-war',
  'x-men-age-of-x': 'hickman-minimal',
  'x-men-schism': 'hickman-minimal',
  'spider-island': 'hickman-minimal',
  'x-men-regenesis': 'hickman-minimal',
  'minimum-carnage': 'new-ultimate-universe',
  'x-termination': 'new-ultimate-universe',
  'avengers-enemy-within': 'new-ultimate-universe',
  'x-men-battle-of-the-atom': 'new-ultimate-universe',
  'revolutionary-war': 'new-ultimate-universe',
  'x-men-trial-of-jean-grey': 'new-ultimate-universe',
  'monsters-unleashed': 'new-ultimate-universe',
  venomverse: 'new-ultimate-universe',
  'infinity-countdown-wars': 'new-ultimate-universe',
  damnation: 'new-ultimate-universe',
  'ultimate-marvel-intro': 'maximum-security',
});

const MANIFEST_FIELDS = new Set([
  'id',
  'name',
  'description',
  'type',
  'depth',
  'spotlightKind',
  'audience',
  'storyTypes',
  'tones',
  'beginner',
  'coverIssueId',
  'group',
  'groupName',
  'variant',
  'sourceUrl',
  'sourcePage',
  'sourceSection',
  'sourceOrigin',
  'sourceLicense',
  'out',
  'characters',
  'keywords',
  'expect',
  'timeline',
  'sourceFile',
]);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function backupStoryCredits(mapping) {
  validateSourceExpansion(mapping.sourceExpansion, `${mapping.id} sourceExpansion`, mapping, true);
  const indexes = mapping.sourceExpansion.indexes;
  return [
    { name: 'Comic Book Herald', url: mapping.sourceUrl },
    ...['UncannyXMen.net', 'Comic Book Reading Orders'].map((name) => {
      const index = indexes.find((item) => item.name === name);
      return { name: index.name, url: index.url };
    }),
  ];
}

export function manifestEntryForMapping(mapping, { sectional = false, ownerAdditions = null } = {}) {
  assert(mapping?.reviewStatus === 'approved', `${mapping?.id ?? 'mapping'} is not approved`);
  assert(mapping?.packetReview, `${mapping.id} has no packet review`);
  const approved = mapping.approvedManifest;
  assert(approved && typeof approved === 'object', `${mapping.id} has no approved manifest`);

  const entry = { ...approved };
  delete entry.coverSourcePosition;
  delete entry.coverSourceReference;
  const unexpected = Object.keys(entry).filter((key) => !MANIFEST_FIELDS.has(key)
    && !(sectional && (key === 'catalog' || key === 'sectionKind')));
  assert(unexpected.length === 0, `${mapping.id} has unsupported manifest fields: ${unexpected.join(', ')}`);
  assert(entry.sourceOrigin === "Compiled for this project from Comic Book Herald's guide", `${mapping.id} has the wrong source origin`);
  assert(entry.sourceLicense === null, `${mapping.id} must keep sourceLicense null`);
  assert(entry.sourcePage === mapping.sourceUrl, `${mapping.id} source page differs from its mapping`);
  assert((entry.sourceSection ?? null) === (mapping.sourceSection ?? null),
    `${mapping.id} source section differs from its mapping`);
  if (ownerAdditions) {
    assert(!mapping.sourceExpansion && !(mapping.sourceGaps?.length) && !sectional,
      `${mapping.id} owner additions cannot combine with another source composition`);
    // The sealed approved manifest keeps the base count its frozen proposal reviewed; the composed
    // count is derived here, and the registry already pins the exact composed vector.
    assert(entry.expect === mapping.rows.length,
      `${mapping.id} approved manifest must keep the sealed published count under owner additions`);
    entry.expect = mapping.rows.length + ownerAdditions.addedCount;
    entry.readingNote = ownerAdditions.readingNote;
    return entry;
  }
  assert(entry.expect === mapping.rows.length
    || entry.expect === mapping.rows.length + (mapping.sourceGaps?.length ?? 0),
  `${mapping.id} expected count differs from its published mapping or published mapping and gaps`);
  if (mapping.sourceExpansion?.kind === 'backup-story-index') {
    entry.sourceCredits = backupStoryCredits(mapping);
    entry.readingNote = mapping.sourceExpansion.note;
  }
  return entry;
}

function validateSectionalAuthoring(packet, mapping, order, issueIds, peers) {
  const guide = packet.sectionalGuide;
  const items = issueIds.map((issueId) => ({ issueId: Number(issueId) }));
  buildSectionalFamily({
    order, guide,
    parentPayload: { id: order.id, source: order.sourcePage, items, count: items.length },
  });
  const parts = deriveSectionalPartMappings({
    packet, mapping, layout: guide.layout, parts: guide.parts, protectedRanges: guide.protectedRanges,
  });
  const peersById = new Map(peers.map((peer) => [peer.id, peer]));
  for (const { mapping: part } of parts) {
    assert(guide.parts[part.sectionalPart.number - 1].description === part.proposedManifest.description,
      `${part.id} description differs from the reviewed endpoint titles`);
    assert(peersById.get(part.id)?.mappingDigest === part.mappingDigest,
      `${part.id} requires its exact derived relationship peer`);
  }
}

async function writeSectionalManifest({ file, content }) {
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, content, { encoding: 'utf8', flag: 'wx' });
    await rename(temporary, file);
  } finally {
    await rm(temporary, { force: true });
  }
}

export function selectedIssueIds(mapping) {
  const rows = Array.isArray(mapping?.rows) ? mapping.rows : [];
  const findOnly = new Set(assertFindOnlySourcePositions(mapping));
  return rows.map((row, index) => {
    assert(row?.resolutionStatus === 'exact', `${mapping.id} row ${index + 1} is not exact`);
    const service = serviceIdentityFor(row);
    if (service) {
      assert(typeof row.resolvedIssueTitle === 'string' && row.resolvedIssueTitle.trim(),
        `${mapping.id} row ${index + 1} has no resolved title`);
      return String(mappedTrackingId(row));
    }
    assert(Number.isInteger(Number(row.selectedIssueId)), `${mapping.id} row ${index + 1} has no selected issue id`);
    if (findOnly.has(row.sourcePosition)) {
      assert(row.marvelIssueUrl === null, `${mapping.id} row ${index + 1} is Find-only but records an issue URL`);
    } else {
      const issueUrlMatch = String(row.marvelIssueUrl).match(
        /^https:\/\/www\.marvel\.com\/comics\/issue\/(\d+)(?:\/|$)/,
      );
      assert(issueUrlMatch, `${mapping.id} row ${index + 1} has no exact Marvel issue URL`);
      assert(Number(issueUrlMatch[1]) === Number(row.selectedIssueId),
        `${mapping.id} row ${index + 1} Marvel issue URL differs from selected issue id`);
    }
    assert(typeof row.resolvedIssueTitle === 'string' && row.resolvedIssueTitle.trim(), `${mapping.id} row ${index + 1} has no resolved title`);
    const issueNumber = Object.hasOwn(row, 'metadataIssueNumber')
      ? row.metadataIssueNumber
      : row.issueNumber;
    assert(issueNumber === null || String(issueNumber ?? '').trim(),
      `${mapping.id} row ${index + 1} has no reviewed issue number`);
    return String(row.selectedIssueId);
  });
}

export function mappedIssueCheckbox(row, { findOnly = false } = {}) {
  if (findOnly) return findOnlyChecklistLine(row);
  // Vendoring reads owner confirmation only from this marker, so a row written without it is
  // looked up at the provider as if its identity came from there.
  const evidence = row.identityEvidenceKind === 'owner-confirmed-identity'
    ? ' <!-- mrt:identity-evidence=owner-confirmed-identity -->' : '';
  const annotation = `<!-- mrt:source-occurrence=${row.sourcePosition} -->${evidence}`;
  const url = serviceIdentityFor(row)?.url ?? row.marvelIssueUrl;
  return `- [ ] [${escapeLinkText(checklistTitleForRow(row))} ${annotation}](${url})`;
}

const EARLY_OFFLINE_ORDER_SECTIONS = {
  'civil-war-ii': 'Civil War II issue-by-issue checklist',
  'secret-empire-event': 'Secret Empire issue-by-issue checklist',
  'road-to-secret-empire': 'Road to Secret Empire section',
};

function earlyOfflineOrderSource({ id, sourceUrl, sourceRetrievedAt }) {
  if (id === 'avengers-standoff') {
    return `The order follows the supplied checklist transcription attributed to [Comic Book Herald's Avengers: Standoff! guide](${sourceUrl}), received ${sourceRetrievedAt}, not a fresh page retrieval.`;
  }
  if (id === 'civil-war-ii') {
    return `The order follows the retained [Comic Book Herald ${EARLY_OFFLINE_ORDER_SECTIONS[id]}](${sourceUrl}), retrieved ${sourceRetrievedAt}. 153 positions have retained page witnesses; position 20 uses the maintainer-supplied transcription "Free Comic Book Day Civil War II", with no printed issue number, between Captain Marvel #6 and Ultimates #8. Viewer 28308 was supplied separately, not as an article link. Provider edition 58711 remains the same; its edition number #1 is metadata, not a number printed in the supplied label.`;
  }
  if (Object.hasOwn(EARLY_OFFLINE_ORDER_SECTIONS, id)) {
    return `The order follows the retained [Comic Book Herald ${EARLY_OFFLINE_ORDER_SECTIONS[id]}](${sourceUrl}), retrieved ${sourceRetrievedAt}.`;
  }
  return null;
}

export function buildMarkdown(mapping, options = {}) {
  const manifest = manifestEntryForMapping(mapping, options);
  selectedIssueIds(mapping);
  const ownerRowsAfter = new Map();
  for (const [index, entry] of (options.ownerAdditions?.rows ?? []).entries()) {
    if (entry.kind !== 'owner') continue;
    const anchor = options.ownerAdditions.rows.slice(0, index).findLast(({ kind }) => kind === 'source');
    const list = ownerRowsAfter.get(anchor.row.sourcePosition) ?? [];
    list.push(entry.row);
    ownerRowsAfter.set(anchor.row.sourcePosition, list);
  }
  const findOnly = new Set(assertFindOnlySourcePositions(mapping));
  const placeholderIdentityMode = mapping.placeholderIdentityMode ?? 'source-occurrence';
  assert(
    ['source-occurrence', 'legacy-source-position', 'title'].includes(placeholderIdentityMode),
    `${mapping.id} placeholder identity mode is invalid`,
  );
  const repeatedCount = mapping.repeatedSourceReferences?.length ?? 0;
  const rowsBySourcePosition = new Map(selectedUltimateRows(mapping).map((row) => [row.sourcePosition, {
    kind: 'exact',
    value: row,
  }]));
  const sourceGaps = mapping.sourceGaps ?? [];
  if (Object.hasOwn(mapping, 'sourceExpansion')) {
    validateSourceExpansion(mapping.sourceExpansion, `${mapping.id} sourceExpansion`, mapping, true);
  }
  // Older reviewed guides count placeholders; a count of exact rows omits them.
  const omitGaps = sourceGaps.length > 0 && manifest.expect === mapping.rows.length;
  if (!omitGaps) {
    for (const gap of sourceGaps) {
      rowsBySourcePosition.set(gap.sourcePosition, { kind: 'gap', value: gap });
    }
  }
  const offlineOrderSource = earlyOfflineOrderSource(mapping) ?? (mapping.id === 'blood-hunt'
    ? `The order follows the supplied checklist transcription attributed to [Comic Book Herald's Blood Hunt guide](${mapping.sourceUrl}), received ${mapping.sourceRetrievedAt}, not a fresh page retrieval.`
    : mapping.id === 'empyre'
      ? `The order follows the retained [Comic Book Herald Empyre checklist](${mapping.sourceUrl}), retrieved ${mapping.sourceRetrievedAt}.`
      : null);
  const trail = [
    `Generated for this project by scripts/author-cbh-packet.mjs from the reviewed and frozen ${mapping.id} issue mapping.`,
    ...(Object.hasOwn(mapping, 'sourceExpansion')
      ? [
        expansionProvenance(mapping.sourceExpansion),
      ]
      : [
        offlineOrderSource ?? `The mapping transcribes only issue-bearing references from Comic Book Herald's exact guide, expands its ranges, and preserves its source order.`,
      ]),
    ...(repeatedCount === 0 ? [] : [
      `The frozen source records ${mapping.sourceOccurrenceCount} issue occurrences, including ${repeatedCount} intentional ${repeatedCount === 1 ? 'repeat' : 'repeats'}; this checklist lists each ${omitGaps ? 'resolved' : 'distinct'} comic once at its ${mapping.id === 'road-to-secret-empire' ? 'first eligible whole occurrence, not its earlier contextual mentions' : 'first source occurrence'}.`,
    ]),
    offlineOrderSource
      ? 'No source commentary or images are copied. Provider identities and available issue details use retained provider and published data. Service-only identities and viewer addresses use the offline export credited to werhsdnas of the Continuity Guide Discord.'
      : 'No source commentary or images are copied. Issue identities, titles, and exact links come from Marvel metadata or reviewed official Marvel issue pages after the packet resolution and overlap gates passed.',
    'See [the data provenance record](../../../docs/DATA_PROVENANCE.md) for the permission boundary and review method.',
    ...(ownerRowsAfter.size === 0 ? [] : [
      `Owner additions: the repository owner, not Comic Book Herald, chose ${options.ownerAdditions.addedCount} more comics to finish stories the guide begins. Each follows the source occurrence it completes, and the frozen source mapping is unchanged.`,
    ]),
    ...(mapping.id === ultimateSelection.id ? [
      `Owner selection (#${ultimateSelection.issue}): ${ultimateSelection.provenance}`,
      `Enabled exclusions: ${ultimateSelection.exclusions.filter((block) => block.enabled).map((block) => block.name).join('; ')}.`,
    ] : []),
  ].join('\n');
  let currentGroup = null;
  const checklist = [...rowsBySourcePosition.entries()]
    .sort(([left], [right]) => left - right)
    .flatMap(([, entry]) => {
      const sourceGroup = mapping.id === 'road-to-secret-empire' ? null : (entry.value.sourceRangeReference ?? entry.value.sourceGroup ?? null);
      const heading = sourceGroup && sourceGroup !== currentGroup
        ? [`## ${escapeLinkText(sourceGroup
          .replace(/[\u2013\u2014]/g, '-')
          .replace(/\breading order\b/gi, 'Reading List'))}`]
        : [];
      currentGroup = sourceGroup;
      if (entry.kind === 'exact') {
        const owned = (ownerRowsAfter.get(entry.value.sourcePosition) ?? [])
          .map((row) => `- [ ] [${escapeLinkText(row.resolvedIssueTitle)}](${row.marvelIssueUrl})`);
        return [...heading, mappedIssueCheckbox(entry.value, {
          findOnly: findOnly.has(entry.value.sourcePosition),
        }), ...owned];
      }
      const sourceKey = placeholderIdentityMode === 'source-occurrence'
        ? String(entry.value.sourcePosition)
        : placeholderIdentityMode === 'legacy-source-position'
          ? `source-position:${entry.value.sourcePosition}`
          : null;
      const annotation = sourceKey ? ` <!-- mrt:source-occurrence=${sourceKey} -->` : '';
      return [...heading, `- [ ] ${escapeLinkText(entry.value.sourceIssueReference)
        .replace(TYPHOGRAPHIC_DASHES, '-').replace(/\s+/g, ' ')}${annotation}`];
    });
  return `# ${manifest.name}: Issue-by-Issue Reading Checklist\n\n${trail}\n\n${checklist.join('\n')}\n`;
}

function assertNoDuplicates(values, label) {
  const seen = new Set();
  for (const value of values) {
    if (seen.has(value)) throw new Error(`Duplicate ${label}: ${value}`);
    seen.add(value);
  }
}

export function assertComparisonCoverage(report, {
  candidateId,
  candidateCount,
  expectedOrderIds,
}) {
  assert(report && typeof report === 'object', `${candidateId} overlap report is missing`);
  assert(report.candidateCount === candidateCount, `${candidateId} overlap count differs from its mapping`);
  const expectedIds = expectedOrderIds.map((value) => String(value));
  assertNoDuplicates(expectedIds, `${candidateId} expected overlap order id`);
  const comparisons = Array.isArray(report.comparisons) ? report.comparisons : [];
  const actualIds = comparisons.map((comparison) => String(comparison?.orderId ?? '').trim());
  const expectedSet = new Set(expectedIds);
  const actualSet = new Set(actualIds);
  const missing = expectedIds.filter((id) => !actualSet.has(id));
  const unexpected = actualIds.filter((id) => !expectedSet.has(id));
  const complete = Array.isArray(report.comparisons)
    && report.comparisonCount === expectedIds.length
    && comparisons.length === expectedIds.length
    && actualIds.every(Boolean)
    && actualSet.size === actualIds.length
    && missing.length === 0
    && unexpected.length === 0;
  assert(complete,
    `${candidateId} overlap report is incomplete; missing ${missing.join(', ') || 'none'}, unexpected ${unexpected.join(', ') || 'none'}`);
  return comparisons;
}

export function assertCompleteOverlapReport(report, options) {
  const comparisons = assertComparisonCoverage(report, options);
  const candidateId = options.candidateId;
  for (const comparison of comparisons) {
    assert(comparison.relationship === 'none', `${candidateId} has an unapproved overlap with ${comparison.orderId}`);
    assert(comparison.sharedCount === 0, `${candidateId} overlap count is nonzero for ${comparison.orderId}`);
    assert(Array.isArray(comparison.sharedIds) && comparison.sharedIds.length === 0,
      `${candidateId} overlap ids are nonempty for ${comparison.orderId}`);
  }
}

function assertReviewIdentity(review, label, allowedAuthorityTypes) {
  assert(review && typeof review === 'object', `${label} is missing`);
  assert(allowedAuthorityTypes.includes(review.authorityType), `${label} has an unauthorized authority type`);
  assert(typeof review.authorityIdentity === 'string' && review.authorityIdentity.trim(),
    `${label} has no authority identity`);
  assert(typeof review.rationale === 'string' && review.rationale.trim(), `${label} has no rationale`);
  assert(typeof review.reviewedAt === 'string' && review.reviewedAt.trim(), `${label} has no review timestamp`);
}

function assertMatchingDigestMap(actual, expected, label) {
  assert(canonicalJson(actual) === canonicalJson(expected), `${label} changed since relationship review`);
}

export function assertApprovedRelationshipReview({
  packet,
  mapping,
  report,
  currentLibraryDigest,
  peerMappings = [],
  expectedOrderIds,
  packetValidation = {},
}) {
  const candidateId = mapping?.id ?? packet?.id ?? 'candidate';
  validateFrozenPacket(packet, { expectedId: candidateId, ...packetValidation });
  assert(mapping.packetDigest === packet.packetDigest, `${candidateId} mapping names a stale packet digest`);
  assert(canonicalJson(mapping.proposedManifest) === canonicalJson(packet.proposedManifest),
    `${candidateId} mapping manifest proposal differs from its frozen packet`);
  validateMappingDigest(mapping);
  assertMappingMatchesPacketOccurrences(packet, mapping);
  if (packet.parentSource != null) {
    assertParentSourceMapping(packet, mapping, packetValidation.parentSourceProof);
  }
  validateReportDigest(report);
  assert(report.candidateId === candidateId, `${candidateId} report names a different candidate`);
  assert(report.packetDigest === packet.packetDigest, `${candidateId} report packet digest is stale`);
  assert(report.mappingDigest === mapping.mappingDigest, `${candidateId} report mapping digest is stale`);
  assert(report.libraryDigest === currentLibraryDigest, `${candidateId} library changed since relationship review`);
  if ((packet.sourceGapResolutions?.length ?? 0) > 0) {
    const expectedSourceCounts = sourceCountsForPacket(packet);
    assert(canonicalJson(report.sourceCounts) === canonicalJson(expectedSourceCounts),
      `${candidateId} report source counts differ from its frozen packet`);
    assert(canonicalJson(mapping.relationshipReview?.sourceCounts)
      === canonicalJson(expectedSourceCounts),
    `${candidateId} approved source counts differ from its frozen packet`);
  }

  const expectedPeerDigests = Object.fromEntries(peerMappings
    .map((peer) => {
      validateMappingDigest(peer);
      return [String(peer.id), peer.mappingDigest];
    })
    .sort(([left], [right]) => left.localeCompare(right)));
  assertMatchingDigestMap(report.peerDigests, expectedPeerDigests, `${candidateId} peer mapping set`);
  const comparisons = assertComparisonCoverage(report, {
    candidateId,
    candidateCount: selectedIssueIds(mapping).length,
    expectedOrderIds,
  });

  assert(mapping.reviewStatus === 'approved', `${candidateId} is not approved`);
  assert(typeof mapping.packetReview === 'string' && mapping.packetReview.trim(),
    `${candidateId} has no packet review evidence`);
  assert(canonicalJson(mapping.approvedManifest) === canonicalJson(packet.proposedManifest),
    `${candidateId} approved manifest differs from its frozen proposal`);

  const review = mapping.relationshipReview;
  assertReviewIdentity(review, `${candidateId} relationship review`, ['human', 'stronger-model']);
  assert(review.reportDigest === report.reportDigest, `${candidateId} approval names a stale report`);
  assert(review.packetDigest === packet.packetDigest, `${candidateId} approval names a stale packet`);
  assert(review.mappingDigest === mapping.mappingDigest, `${candidateId} approval names a stale mapping`);
  assert(review.libraryDigest === currentLibraryDigest, `${candidateId} approval names a stale library`);
  assertMatchingDigestMap(review.peerDigests, expectedPeerDigests, `${candidateId} approved peer mapping set`);
  validateApprovalDigest(review, candidateId);

  const dispositions = Array.isArray(review.dispositions) ? review.dispositions : [];
  const byOrderId = new Map();
  for (const disposition of dispositions) {
    const orderId = String(disposition?.orderId ?? '').trim();
    assert(orderId, `${candidateId} relationship disposition has no order id`);
    assert(!byOrderId.has(orderId), `${candidateId} has duplicate dispositions for ${orderId}`);
    byOrderId.set(orderId, disposition);
  }
  assert(byOrderId.size === comparisons.length, `${candidateId} relationship dispositions are incomplete`);

  for (const comparison of comparisons) {
    const disposition = byOrderId.get(comparison.orderId);
    assert(disposition, `${candidateId} has no disposition for ${comparison.orderId}`);
    assert(disposition.relationship === comparison.relationship,
      `${candidateId} disposition changed the observed relationship for ${comparison.orderId}`);
    if (comparison.relationship === 'exact') {
      throw new Error(`${candidateId} exactly duplicates ${comparison.orderId} and has no approval path`);
    }
    assert(disposition.decision === 'approved',
      `${candidateId} relationship with ${comparison.orderId} is not approved`);
    const allowedAuthorities = comparison.relationship === 'none'
      ? ['policy', 'human', 'stronger-model']
      : ['human', 'stronger-model'];
    assertReviewIdentity(disposition, `${candidateId} disposition for ${comparison.orderId}`, allowedAuthorities);
    assert(disposition.reviewedAt === review.reviewedAt,
      `${candidateId} disposition timestamp differs from the relationship review`);
  }

  return true;
}

export function existingEntriesForPacket(lists, packetIds = PACKET_IDS) {
  const packetIdsSet = new Set(packetIds);
  return (Array.isArray(lists) ? lists : []).filter((entry) => !packetIdsSet.has(entry.id));
}

export function mergePacketEntries(existing, entries, insertionAnchors = {}) {
  const merged = [...existing];
  for (const entry of entries) {
    const anchorId = insertionAnchors[entry.id]?.beforeId ?? INSERT_BEFORE[entry.id];
    const anchor = merged.findIndex((candidate) => candidate.id === anchorId);
    assert(anchor >= 0, `${entry.id} catalog chronology anchor ${anchorId} is missing`);
    merged.splice(anchor, 0, entry);
  }
  return merged;
}

export function mergePublishedWolverineCorrection(current, entry, insertionAnchor) {
  const published = current.lists.find((candidate) => candidate.id === entry.id);
  assert(published, `${entry.id} has no published manifest entry to correct`);
  assert(typeof insertionAnchor?.beforeId === 'string' && insertionAnchor.beforeId,
    `${entry.id} correction requires the reviewed chronology anchor`);
  const tagged = withPublishedDiscoveryTags(entry, published);
  const preimage = descriptionRevisions.beforeEntry(published);
  assert(isDeepStrictEqual(published, descriptionRevisions.afterEntry(published))
    && isDeepStrictEqual(tagged, preimage), `${entry.id} differs from its published manifest preimage`);

  const existing = existingEntriesForPacket(current.lists, [entry.id]);
  const revised = descriptionRevisions.redoEntry(tagged);
  const next = {
    ...current,
    lists: mergePacketEntries(existing, [revised], { [entry.id]: insertionAnchor }),
  };
  assert(isDeepStrictEqual(next, current), `${entry.id} published manifest has changed`);
  return next;
}

export function mergePublishedRepublication(current, entry, slots = PUBLISHED_REPUBLICATION_SLOTS) {
  const slot = Object.hasOwn(slots, entry.id) ? slots[entry.id] : null;
  assert(slot, `${entry.id} has no reviewed republication slot`);
  const index = current.lists.findIndex((candidate) => candidate.id === entry.id);
  assert(index >= 0, `${entry.id} has no published manifest entry to republish`);
  const published = current.lists[index];
  assert(createHash('sha256').update(canonicalJson(published)).digest('hex') === slot.publishedEntrySha256,
    `${entry.id} published manifest entry differs from its reviewed preimage`);
  assert(current.lists[index - 1]?.id === slot.afterId && current.lists[index + 1]?.id === slot.beforeId,
    `${entry.id} published neighbors differ from its reviewed slot`);
  assert(entry.expect === slot.expect, `${entry.id} authored count differs from its approved count`);
  const tagged = withPublishedDiscoveryTags(entry, published);
  // Later editorial layers rewrote some published descriptions, so compare against the fully
  // undone entry and keep every published field byte for byte apart from the approved count.
  const preimage = descriptionRevisions.undoEntry(published);
  assert(isDeepStrictEqual({ ...tagged, expect: preimage.expect }, preimage),
    `${entry.id} differs from its published manifest entry beyond its count`);
  const revised = { ...published, expect: slot.expect };
  const lists = mergePacketEntries(existingEntriesForPacket(current.lists, [entry.id]), [revised],
    { [entry.id]: { beforeId: slot.beforeId } });
  assert(isDeepStrictEqual(lists, current.lists.map((candidate, at) => (at === index ? revised : candidate))),
    `${entry.id} republication moved a catalog entry`);
  return { ...current, lists };
}

export function laterOrderIdsForAuthor(includeLater = false) {
  return includeLater ? [] : CBH_LATER_ORDER_IDS;
}

export async function authorPacket(packetIds = FOURTH_PACKET_IDS, {
  mappingsDir = MAPPINGS_DIR,
  overlapsDir = OVERLAPS_DIR,
  packetsDir = PACKETS_DIR,
  ownerAdditionsDir = OWNER_ADDITIONS_DIR,
  ownerAdditionApprovals = APPROVED_OWNER_ADDITIONS,
  ordersDir = ORDERS_DIR,
  manifestFile = MANIFEST_PATH,
  payloadDir = path.dirname(MANIFEST_PATH),
  peerIds = [],
  wolverine18PeerEvidence = false,
  wolverineGapDeltaDigest = null,
  metadataCacheDir = null,
  generatedAt,
  includeLater = false,
  publicationRoot = ROOT,
  inventoryPaths = [
    'cbh-modern-inventory.json', 'cbh-supplemental-inventory.json',
    'cbh-character-inventory.json',
    'cbh-ultimate-inventory.json',
    'cbh-young-readers-inventory.json',
    'cbh-mcu-companion-inventory.json',
  ].map((file) => path.join(publicationRoot, 'scripts', 'data', file)),
} = {}) {
  assertNoDuplicates(packetIds, 'authored packet id');
  assertNoDuplicates(peerIds, 'external peer id');
  const packetIdSet = new Set(packetIds);
  for (const peerId of peerIds) {
    assert(!packetIdSet.has(peerId), `${peerId} cannot be both authored and an external peer`);
  }
  if (wolverine18PeerEvidence) {
    assert(includeLater, 'Wolverine 18 peer evidence requires the approved --include-later scope');
  }
  const gapDeltaRoute = wolverineGapDeltaDigest === null ? null : GAP_DELTA_ROUTES[packetIds[0]];
  if (wolverineGapDeltaDigest !== null) {
    assert(!wolverine18PeerEvidence, 'Wolverine correction routes cannot be combined');
    assert(SHA256.test(wolverineGapDeltaDigest), 'Wolverine gap delta requires the reviewed plan SHA-256');
    assert(includeLater && packetIds.length === 1 && Object.hasOwn(GAP_DELTA_ROUTES, packetIds[0]),
      'Gap delta requires --only=<one reviewed gap-delta guide> and --include-later');
    assert(isDeepStrictEqual([...peerIds].sort(), [...gapDeltaRoute.peerIds].sort()),
      'Wolverine gap delta requires its exact approved successor peer set');
  }
  assert(metadataCacheDir === null || wolverineGapDeltaDigest !== null,
    'A metadata cache is only read by a reviewed gap delta');
  const peerEvidencePaths = wolverine18PeerEvidence
    ? wolverine18PeerMappingPaths(peerIds, { packetIds, root: publicationRoot })
    : new Map();
  const mappingPath = (id) => path.join(mappingsDir, `${id}.json`);
  const peerMappingPath = (id) => peerEvidencePaths.get(id) ?? mappingPath(id);
  const initialPaths = [
    manifestFile,
    ...packetIds.map(mappingPath),
    ...peerIds.map(peerMappingPath),
  ];
  const initialInputs = await readPublicationInputs({ root: publicationRoot, paths: initialPaths });
  const initialManifest = initialInputs.json(manifestFile);
  assert(parseManifest(initialManifest).errors.length === 0, 'The existing manifest is invalid before authoring');
  const publishedWolverine = initialManifest.lists.find(({ id }) => id === WOLVERINE_ID);
  if (publishedWolverine && packetIdSet.has(WOLVERINE_ID)) {
    assert(wolverine18PeerEvidence || wolverineGapDeltaDigest !== null,
      'Published Wolverine corrections require an explicit reviewed correction route');
  }
  let gapDeltaPaths;
  if (gapDeltaRoute) {
    const publishedTarget = initialManifest.lists.find(({ id }) => id === packetIds[0]);
    assert(publishedTarget?.sourceFile && publishedTarget.out,
      'Gap delta requires the published checklist and payload');
    gapDeltaPaths = {
      plan: path.join(publicationRoot, gapDeltaRoute.plan),
      checklist: path.join(ordersDir, publishedTarget.sourceFile),
      payload: path.join(payloadDir, publishedTarget.out),
    };
  }
  const hasFrozenPacket = packetIds.some((id) => (
    initialInputs.json(mappingPath(id)).packetDigest
  ));
  const initialParentSources = new Map();
  for (const id of packetIds) {
    const mapping = initialInputs.json(mappingPath(id));
    if (mapping.parentSource == null) continue;
    validateParentSourceBinding(mapping.parentSource, id);
    validateMappingDigest(mapping);
    assert(mapping.packetDigest, `${id} parent source requires a frozen packet`);
    assert(!packetIdSet.has(mapping.parentSource.id),
      `${id} parent source must already be published and cannot be authored in this batch`);
    initialParentSources.set(id, mapping.parentSource);
  }
  const parentIds = [...new Set([...initialParentSources.values()].map((binding) => binding.id))];
  const sectionalSourcePages = new Set(packetIds.flatMap((id) => {
    const entry = initialInputs.json(mappingPath(id)).proposedManifest;
    return entry?.catalog === false && typeof entry.sourcePage === 'string' ? [entry.sourcePage] : [];
  }));
  const possibleContainedMappings = initialManifest.lists
    .filter((entry) => !packetIdSet.has(entry.id) && sectionalSourcePages.has(entry.sourcePage))
    .map((entry) => mappingPath(entry.id));
  if (hasFrozenPacket) {
    assert(Array.isArray(inventoryPaths) && inventoryPaths.length > 0,
      'Frozen packet authoring requires maintained inventories');
  }
  const inputs = await readPublicationInputs({
    root: publicationRoot,
    paths: [...new Set([
      ...initialPaths,
      ...Object.values(gapDeltaPaths ?? {}),
      ...possibleContainedMappings,
      ...parentIds.flatMap((id) => [
        mappingPath(id),
        path.join(packetsDir, `${id}.json`),
        path.join(overlapsDir, `${id}.json`),
      ]),
      ...(hasFrozenPacket ? inventoryPaths : []),
      ...initialManifest.lists.map((entry) => path.join(payloadDir, entry.out || `${entry.id}.json`)),
      ...packetIds.flatMap((id) => [
        path.join(overlapsDir, `${id}.json`),
        ...(initialInputs.json(path.join(mappingsDir, `${id}.json`)).packetDigest
          ? [path.join(packetsDir, `${id}.json`)] : []),
        ...(Object.hasOwn(ownerAdditionApprovals, id) ? [path.join(ownerAdditionsDir, `${id}.json`)] : []),
      ]),
    ])],
  });
  assert(canonicalJson(inputs.json(manifestFile)) === canonicalJson(initialManifest),
    'The public manifest changed while preparing authoring inputs');
  const library = await loadLibrarySnapshot({ manifestFile, payloadDir });
  const laterOrderIds = laterOrderIdsForAuthor(includeLater);
  const excludedOrderIds = [...packetIds, ...peerIds, ...laterOrderIds];
  const reviewedLibraryDigest = libraryDigestExcludingOrders(library, excludedOrderIds);
  const current = library.manifest;
  const currentLists = Array.isArray(current.lists) ? current.lists : [];
  const inventoryRecords = hasFrozenPacket
    ? inventoryPaths.flatMap((file) => {
      const inventory = inputs.json(file);
      const records = Array.isArray(inventory) ? inventory : inventory?.records;
      assert(Array.isArray(records), `Inventory ${file} must contain records`);
      return records;
    })
    : [];
  const existing = existingEntriesForPacket(currentLists, packetIds);
  const externalPeerIdSet = new Set(peerIds);
  const laterOrderIdSet = new Set(laterOrderIds);
  const reviewedExisting = existing.filter((entry) => (
    !externalPeerIdSet.has(entry.id) && !laterOrderIdSet.has(entry.id)
  ));
  const externalPeerMappings = await Promise.all(peerIds.map(async (id) => {
    const mapping = inputs.json(peerMappingPath(id));
    assert(mapping.id === id, `${id} external peer mapping id changed`);
    if (gapDeltaPaths) {
      const published = library.orderIssueIds.find((entry) => entry.id === id);
      if (published) {
        const entry = currentLists.find((entry) => entry.id === id);
        const payload = inputs.json(path.join(payloadDir, entry.out || `${id}.json`));
        // Service-only comics also have negative keys, so only explicit gaps are omitted.
        const gaps = new Set((payload.items ?? []).filter((item) => item.placeholder === true)
          .map((item) => String(item.issueId)));
        assert(isDeepStrictEqual(published.issueIds.filter((issueId) => !gaps.has(issueId)), selectedIssueIds(mapping)),
          `${id} published issue vector differs from the reviewed gap-delta successor peer`);
      }
    }
    return mapping;
  }));
  const mappings = await Promise.all(packetIds.map(async (id) => {
    const mapping = inputs.json(mappingPath(id));
    const report = inputs.json(path.join(overlapsDir, `${id}.json`));
    const packet = mapping.packetDigest
      ? inputs.json(path.join(packetsDir, `${id}.json`))
      : null;
    return { id, mapping, report, packet };
  }));
  const ownerAdditionsById = new Map(mappings
    .filter(({ id }) => Object.hasOwn(ownerAdditionApprovals, id))
    .map(({ id, mapping }) => [id, composeOwnerAdditions(
      mapping, inputs.json(path.join(ownerAdditionsDir, `${id}.json`)), {
        approvals: ownerAdditionApprovals,
        otherOrders: library.orderIssueIds,
      },
    )]));
  const mappingById = new Map(mappings.map(({ id, mapping }) => [id, mapping]));
  const entries = [];
  const issueIds = [];
  const insertionAnchors = {};
  const sectionalGuides = new Map();
  const containedByParent = new Map();
  const parentByChild = new Map();

  for (const { id, mapping, report, packet } of mappings) {
    assert(mapping.id === id, `${id} mapping id changed`);
    assert(canonicalJson(mapping.parentSource ?? null)
      === canonicalJson(initialParentSources.get(id) ?? null),
    `${id} parent source changed while preparing authoring inputs`);
    const ids = selectedIssueIds(mapping);
    assert(new Set(ids).size === ids.length, `${id} contains a duplicate selected issue id`);
    const expectedOrderIds = [
      ...reviewedExisting.map((entry) => entry.id),
      ...packetIds.filter((peerId) => peerId !== id),
      ...peerIds,
    ];
    if (packet) {
      const inventoryMatches = inventoryRecords.filter((record) => record.id === packet.inventoryId);
      const childMatches = inventoryRecords.filter((record) => (
        Array.isArray(record.childSources)
        && record.childSources.some((child) => child.id === packet.id)
      ));
      assert(inventoryMatches.length <= 1 && childMatches.length <= 1,
        `${id} has an ambiguous inventory source identity`);
      const inventoryRecord = inventoryMatches[0] ?? null;
      if (childMatches.length > 0) {
        assert(childMatches[0] === inventoryRecord,
          `${id} registered child source belongs to a different inventory record`);
        assert(!inventoryRecords.some((record) => record.id === id),
          `${id} has an ambiguous inventory source identity`);
      }
      if (!inventoryRecord) {
        assert(packet.id === LEGACY_UNREGISTERED_PACKET.id
          && packet.packetDigest === LEGACY_UNREGISTERED_PACKET.digest
          && currentLists.some((entry) => entry.id === packet.id),
        `${id} names an unknown inventory record`);
      }
      const peerMappings = packetIds
        .filter((peerId) => peerId !== id)
        .map((peerId) => mappingById.get(peerId))
        .concat(externalPeerMappings);
      let packetValidation = inventoryRecord ? { inventoryRecord } : {};
      if (mapping.parentSource != null) {
        const parentId = mapping.parentSource.id;
        const parentRecords = inventoryRecords.filter((record) => record.id === parentId);
        const parentEntries = currentLists.filter((entry) => entry.id === parentId);
        const parentOrders = library.orderIssueIds.filter((entry) => entry.id === parentId);
        assert(parentRecords.length === 1 && parentEntries.length === 1 && parentOrders.length === 1,
          `${id} parent source requires one published parent and inventory record`);
        packetValidation = {
          inventoryRecord,
          catalogEntries: existing,
          parentSourceProof: {
            parentPacket: inputs.json(path.join(packetsDir, `${parentId}.json`)),
            parentMapping: inputs.json(mappingPath(parentId)),
            parentReport: inputs.json(path.join(overlapsDir, `${parentId}.json`)),
            parentInventoryRecord: parentRecords[0],
            parentCatalogEntry: parentEntries[0],
            parentIssueIds: parentOrders[0].issueIds,
          },
        };
        parentByChild.set(id, parentId);
      }
      if (packet.sectionalGuide) {
        assert(mapping.parentSource == null,
          `${id} sectional authoring cannot use a parent source exception`);
        const containedChildMappings = existing
          .filter((entry) => entry.sourcePage === packet.sourceUrl)
          .map((entry) => inputs.json(mappingPath(entry.id)));
        packetValidation = { inventoryRecord, catalogEntries: existing, containedChildMappings };
        const contained = containedChildSourceIds(packet, {
          ...packetValidation, childMappings: containedChildMappings,
        });
        for (const child of containedChildMappings) {
          const shipped = library.orderIssueIds.find((entry) => entry.id === child.id);
          assert(shipped && isDeepStrictEqual(shipped.issueIds, selectedIssueIds(child)),
            `${id} contained child ${child.id} differs from its shipped issue vector`);
        }
        containedByParent.set(id, contained);
        const entry = manifestEntryForMapping(mapping, { sectional: true });
        validateSectionalAuthoring(packet, mapping, entry, ids, peerMappings);
        sectionalGuides.set(id, packet.sectionalGuide);
      }
      assertApprovedRelationshipReview({
        packet,
        mapping,
        report,
        currentLibraryDigest: reviewedLibraryDigest,
        peerMappings,
        expectedOrderIds,
        packetValidation,
      });
      if (packet.parentSource != null) {
        validateParentSourceInventoryPeers(
          packet, inventoryRecords, inventoryRecord, packetValidation.parentSourceProof.parentInventoryRecord,
        );
      }
      insertionAnchors[id] = packet.insertionAnchor;
    } else {
      assertCompleteOverlapReport(report, {
        candidateId: id,
        candidateCount: ids.length,
        expectedOrderIds,
      });
    }
    entries.push(manifestEntryForMapping(mapping, {
      sectional: sectionalGuides.has(id), ownerAdditions: ownerAdditionsById.get(id) ?? null,
    }));
    issueIds.push(...(ownerAdditionsById.get(id)?.vector ?? ids));
  }

  assertNoDuplicates(issueIds, 'packet issue id');
  assertNoDuplicates(entries.map((entry) => entry.id), 'packet catalog id');
  validateSourceIdentities(entries);
  for (const entry of entries) {
    const contained = containedByParent.get(entry.id);
    const parentId = parentByChild.get(entry.id);
    validateSourceIdentities([entry], existing.filter(({ id }) => (
      id !== parentId && !contained?.has(id)
    )), { sectionedListsAdmitWholePage: true });
  }
  assertNoDuplicates(entries.map((entry) => entry.out), 'packet output');
  assertNoDuplicates(entries.map((entry) => entry.sourceFile), 'packet source file');

  const existingIds = new Set(existing.map((entry) => entry.id));
  const existingOutputs = new Set(existing.map((entry) => entry.out));
  const existingSourceFiles = new Set(existing.map((entry) => entry.sourceFile).filter(Boolean));
  for (const entry of entries) {
    assert(!existingIds.has(entry.id), `${entry.id} duplicates a shipped catalog id`);
    assert(!existingOutputs.has(entry.out), `${entry.id} duplicates a shipped output`);
    assert(!existingSourceFiles.has(entry.sourceFile), `${entry.id} duplicates a shipped source file`);
  }

  const republished = !wolverine18PeerEvidence && !gapDeltaPaths
    && packetIds.some((id) => Object.hasOwn(PUBLISHED_REPUBLICATION_SLOTS, id)
      && currentLists.some((entry) => entry.id === id));
  assert(!republished || packetIds.length === 1, 'A reviewed republication must be authored on its own');
  let nextManifest;
  if (wolverine18PeerEvidence || gapDeltaPaths) {
    nextManifest = mergePublishedWolverineCorrection(current, entries[0],
      gapDeltaRoute?.insertionAnchor ?? insertionAnchors[entries[0].id]);
  } else if (republished) {
    nextManifest = mergePublishedRepublication(current, entries[0]);
  } else {
    nextManifest = { ...current, lists: mergePacketEntries(existing, entries, insertionAnchors) };
  }
  if (sectionalGuides.size) {
    nextManifest.sectionalGuides = [
      ...(current.sectionalGuides ?? []).filter(({ id }) => !sectionalGuides.has(id)),
      ...sectionalGuides.values(),
    ];
  }
  const parsed = parseManifest(nextManifest);
  assert(parsed.errors.length === 0, `Authored manifest is invalid:\n${parsed.errors.join('\n')}`);
  assert(parsed.entries.length === existing.length + packetIds.length, 'Authored manifest lost an order');
  for (const entry of entries) {
    const mapping = mappingById.get(entry.id);
    if (mapping.sourceExpansion?.kind !== 'backup-story-index') continue;
    const normalized = parsed.entries.find((candidate) => candidate.id === entry.id);
    assert(isDeepStrictEqual(normalized?.sourceCredits, backupStoryCredits(mapping))
      && normalized?.readingNote === mapping.sourceExpansion.note,
    `${entry.id} requires approved reader-visible source credits and the backup note before publication`);
  }
  const [authoredNoteProblem] = ownerAdditionNoteProblems(parsed.entries.filter(({ id }) => ownerAdditionsById.has(id)),
    ownerAdditionApprovals);
  assert(!authoredNoteProblem, authoredNoteProblem);

  let outputs;
  if (gapDeltaPaths) {
    const { planDigest, ...plan } = inputs.json(gapDeltaPaths.plan);
    const lfBytes = (file) => Buffer.from(inputs.contents.get(
      path.relative(publicationRoot, file).split(path.sep).join('/'),
    ).toString('utf8').replace(/\r\n/g, '\n'));
    const sha256 = (file) => createHash('sha256').update(lfBytes(file)).digest('hex');
    const targetId = packetIds[0];
    assert(plan.schemaVersion === 2 && plan.id === targetId && planDigest === wolverineGapDeltaDigest,
      'Gap delta requires its separately reviewed version 2 plan');
    assert(isDeepStrictEqual(plan.replacements.map(({ sourcePosition }) => sourcePosition),
      [...gapDeltaRoute.sourcePositions]),
    'Gap delta must retain exactly its reviewed source slots');
    assert(sha256(mappingPath(targetId)) === plan.approvedMappingFileSha256,
      'Gap delta approved mapping bytes differ from review');
    assert(sha256(path.join(overlapsDir, `${targetId}.json`)) === plan.authoringReportFileSha256,
      'Gap delta author report bytes differ from review');
    const { preparePublishedCbhGapDelta } = await import('./lib/cbh-gap-delta.mjs');
    const { checklist, payload } = await preparePublishedCbhGapDelta({
      payloadBytes: lfBytes(gapDeltaPaths.payload),
      checklistBytes: lfBytes(gapDeltaPaths.checklist),
      mapping: mappings[0].mapping,
      plan,
      reviewedPlanDigest: wolverineGapDeltaDigest,
      ...(metadataCacheDir === null ? {} : { metadataCacheDir }),
      generatedAt: generatedAt ?? new Date().toISOString(),
    });
    outputs = [
      { file: gapDeltaPaths.checklist, content: checklist },
      { file: gapDeltaPaths.payload, content: `${JSON.stringify(payload, null, 2)}\n` },
    ];
  } else {
    outputs = mappings.map(({ mapping }) => {
      const entry = entries.find((candidate) => candidate.id === mapping.id);
      return {
        file: path.join(ordersDir, entry.sourceFile),
        content: buildMarkdown(mapping, {
          sectional: sectionalGuides.has(mapping.id),
          ownerAdditions: ownerAdditionsById.get(mapping.id) ?? null,
        }),
      };
    });
    outputs.push({ file: manifestFile, content: `${JSON.stringify(nextManifest, null, 2)}\n` });
  }
  await preflightPublicationWrites({ root: publicationRoot, inputs, outputs });
  await mkdir(ordersDir, { recursive: true });
  for (const output of outputs) {
    if (output.file === manifestFile && sectionalGuides.size) await writeSectionalManifest(output);
    else await writeFile(output.file, output.content, 'utf8');
  }
  return {
    guides: mappings.length,
    rows: issueIds.length,
    manifestEntries: nextManifest.lists.length,
  };
}

export function authorIdsFromArgs(args) {
  const onlyArgs = args.filter((arg) => arg.startsWith('--only='));
  if (onlyArgs.length === 0) return FOURTH_PACKET_IDS;
  if (onlyArgs.length > 1) throw new Error('Use --only once with a comma-separated guide id list');
  const ids = onlyArgs[0].slice('--only='.length).split(',').map((id) => id.trim()).filter(Boolean);
  if (ids.length === 0) throw new Error('--only must name at least one guide id');
  if (new Set(ids).size !== ids.length) throw new Error('--only contains a duplicate guide id');
  if (ids.some((id) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))) {
    throw new Error('--only must use lower-kebab-case guide ids');
  }
  return ids;
}

export function peerIdsFromArgs(args) {
  const peerArgs = args.filter((arg) => arg.startsWith('--peer='));
  if (peerArgs.length === 0) return [];
  if (peerArgs.length > 1) throw new Error('Use --peer once with a comma-separated guide id list');
  const ids = peerArgs[0].slice('--peer='.length).split(',').map((id) => id.trim()).filter(Boolean);
  if (ids.length === 0) throw new Error('--peer must name at least one guide id');
  if (new Set(ids).size !== ids.length) throw new Error('--peer contains a duplicate guide id');
  if (ids.some((id) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))) {
    throw new Error('--peer must use lower-kebab-case guide ids');
  }
  return ids;
}

export function wolverine18PeerEvidenceFromArgs(args) {
  const evidenceArgs = args.filter((arg) => arg === '--wolverine-18-peer-evidence');
  if (evidenceArgs.length > 1) throw new Error('Use --wolverine-18-peer-evidence at most once');
  return evidenceArgs.length === 1;
}

export function wolverineGapDeltaDigestFromArgs(args) {
  const flag = '--wolverine-gap-delta';
  const deltaArgs = args.filter((arg) => arg === flag || arg.startsWith(`${flag}=`));
  if (!deltaArgs.length) return null;
  const digest = deltaArgs[0].slice(flag.length + 1);
  if (deltaArgs.length !== 1 || !SHA256.test(digest)) throw new Error(`Use ${flag}=<reviewed-sha256> once`);
  return digest;
}

export function metadataCacheDirFromArgs(args) {
  const flag = '--metadata-cache=';
  const cacheArgs = args.filter((arg) => arg.startsWith(flag));
  if (!cacheArgs.length) return null;
  const value = cacheArgs[0].slice(flag.length);
  if (cacheArgs.length !== 1 || !value) throw new Error('Use --metadata-cache=<directory> once');
  return path.resolve(value);
}

export function wolverine18PeerMappingPaths(peerIds, {
  packetIds,
  root = ROOT,
} = {}) {
  assertNoDuplicates(peerIds, 'external peer id');
  assert(packetIds?.length === 1 && packetIds[0] === 'wolverine-reading-order',
    'Wolverine 18 peer evidence is only valid for wolverine-reading-order');
  assert(canonicalJson([...peerIds].sort()) === canonicalJson([...WOLVERINE_18_PEER_IDS].sort()),
    'Wolverine 18 peer evidence requires its exact approved peer set');
  const rootPath = path.resolve(root);
  const directory = path.resolve(rootPath, WOLVERINE_18_PEER_EVIDENCE_DIRECTORY);
  const relativeDirectory = path.relative(rootPath, directory);
  assert(relativeDirectory && relativeDirectory !== '..'
    && !relativeDirectory.startsWith(`..${path.sep}`) && !path.isAbsolute(relativeDirectory),
  'Wolverine 18 peer evidence must remain inside the publication root');
  return new Map(peerIds.map((id) => [id, path.join(directory, `${id}.json`)]));
}

export function includeLaterFromArgs(args) {
  const includeLaterArgs = args.filter((arg) => arg === '--include-later');
  if (includeLaterArgs.length > 1) throw new Error('Use --include-later at most once');
  const unknown = args.filter((arg) => (
    arg !== '--include-later'
    && arg !== '--wolverine-18-peer-evidence'
    && arg !== '--wolverine-gap-delta'
    && !arg.startsWith('--wolverine-gap-delta=')
    && !arg.startsWith('--metadata-cache=')
    && !arg.startsWith('--only=')
    && !arg.startsWith('--peer=')
  ));
  if (unknown.length) throw new Error(`Unknown author option: ${unknown[0]}`);
  return includeLaterArgs.length === 1;
}

const thisFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(thisFile)) {
  const args = process.argv.slice(2);
  authorPacket(authorIdsFromArgs(args), {
    peerIds: peerIdsFromArgs(args),
    wolverine18PeerEvidence: wolverine18PeerEvidenceFromArgs(args),
    wolverineGapDeltaDigest: wolverineGapDeltaDigestFromArgs(args),
    metadataCacheDir: metadataCacheDirFromArgs(args),
    includeLater: includeLaterFromArgs(args),
  }).then((summary) => {
    console.log(`Authored ${summary.guides} guides with ${summary.rows} rows; manifest now has ${summary.manifestEntries} entries.`);
  }).catch((error) => {
    console.error(error.message);
    process.exitCode = error.exitCode ?? 1;
  });
}

function expansionProvenance(expansion) {
  if (expansion.kind === 'trade-anthology-index') {
    return `Comic Book Herald presents collected editions rather than a complete issue sequence. The anthology expansion follows the numbered [${escapeLinkText(expansion.name, true)}](${expansion.url}) index, retrieved ${expansion.retrievedAt}; its order is not verified as the physical order in the book.`;
  }
  const indexes = expansion.indexes.map((entry) => (
    `[${escapeLinkText(entry.name, true)}](${entry.url}), retrieved ${entry.retrievedAt}`
  )).join(' and ');
  return `Comic Book Herald identifies a one-shot and an unspecified span of backup stories, not an issue-by-issue list. The ${indexes} indexes identify the 16 whole comics and their order. ${expansion.note}`;
}
