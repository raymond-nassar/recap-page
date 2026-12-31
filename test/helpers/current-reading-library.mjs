import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readOwnerGuideRegistry } from '../../scripts/lib/owner-guide-registry.mjs';
import { spiderManSelectionItemDelta } from './reading-choice-history.mjs';
import { identityRevisions } from './owner-identity-history.mjs';
import { amazingSpiderManSupplementDelta } from './amazing-spider-man-history.mjs';
import { wolverineCorrectionItemDelta, wolverineGapResolutions, wolverineIssue1257Resolutions, xgoldCorrections } from './wolverine-correction-history.mjs';
import { thorCorrectionItemDelta } from './reading-list-correction-history.mjs';
import { winterSoldierServiceRecords } from './winter-soldier-correction-history.mjs';
import { ultimateSelectionDelta, ultimateSelectionEmptyDelta } from '../../scripts/lib/ultimate-spider-man-selection.mjs';
import { xmenFirstClassDelta } from './xmen-first-class-history.mjs';
import { ultimateIntroCorrectionDelta } from './ultimate-marvel-intro-history.mjs';
import { tieInRevisions } from './mcu-tie-in-history.mjs';
import { publishedCorrectionDelta } from './published-correction-history.mjs';
import { emperorDoomCensusDelta } from './emperor-doom-history.mjs';
import { deadpoolAdditionDelta } from './deadpool-additions-history.mjs';
import { venomChapterItemDelta } from './venom-chapters-history.mjs';
import { xmenEraItemDelta, xmenEraPlaceholderDelta, xmenEraReplacements } from './xmen-era-history.mjs';
import {
  assertInstallmentVisibleRoster, installmentCompleteDelta, installmentIds, installmentItemDelta, installmentParentId,
  installmentPartIds, installmentSources, installmentStorylineEmpty, installmentStorylineIds, installmentVisibleIds,
} from './modern-timeline-installment-history.mjs';

const { captureSha256, ...baseline } = JSON.parse(readFileSync(
  new URL('../fixtures/reading-library-baseline.json', import.meta.url), 'utf8',
));
assert.equal(baseline.sourceCommit, 'de687692f4c42483d89ca7ddff5c199b603b3117');
assert.equal(createHash('sha256').update(JSON.stringify(baseline)).digest('hex'), captureSha256);
assert.equal(captureSha256, '3fce32e3d2bbd8617776704ce499fe4515eab5dc9c8e5826925a89ab991ad2a3');
const registrations = readOwnerGuideRegistry().guides;
export const registeredOwnerContracts = registrations.map((entry) => {
  const contract = JSON.parse(readFileSync(new URL(`../../${entry.contract}`, import.meta.url), 'utf8'));
  assert.equal(contract.id, entry.id);
  assert.equal(contract.surface, entry.surface, 'A delivery contract must retain its registered surface.');
  assert.ok(Array.isArray(contract.rows) && contract.rows.length > 0);
  assert.equal(new Set(contract.rows.map((row) => row[1])).size, contract.rows.length);
  assert.equal(contract.vectorSha256,
    createHash('sha256').update(JSON.stringify(contract.rows.map((row) => row[1]))).digest('hex'));
  return contract;
});
const curatedGuideRegistry = JSON.parse(readFileSync(
  new URL('../fixtures/curated-guide-additions.json', import.meta.url), 'utf8',
));
assert.equal(curatedGuideRegistry.schemaVersion, 1);
assert.ok(Array.isArray(curatedGuideRegistry.guides));
export const registeredCuratedGuides = curatedGuideRegistry.guides.map((entry) => {
  // A gap-tolerant guide keeps its open gaps in place as placeholders, which count toward the
  // payload's items but not toward its complete ones, so it states how many of its rows they are.
  // A row whose optional listing fields are absent is counted the same way, as a limited record.
  const keys = Object.keys(entry);
  assert.ok(['id', 'insertionAnchor', 'rowCount'].every((key) => keys.includes(key))
    && keys.every((key) => ['id', 'insertionAnchor', 'rowCount', 'placeholderRowCount', 'emptyRecordCount', 'surface']
      .includes(key)));
  assert.ok(!Object.hasOwn(entry, 'surface') || ['modern-timeline', 'new-to-comics', 'creators'].includes(entry.surface),
    'A curated addition may explicitly join Modern Timeline, the newcomer guide or Creators.');
  assert.ok(typeof entry.id === 'string' && entry.id);
  assert.ok(Number.isInteger(entry.rowCount) && entry.rowCount > 0);
  assert.ok(!Object.hasOwn(entry, 'placeholderRowCount')
    || (Number.isInteger(entry.placeholderRowCount) && entry.placeholderRowCount > 0
      && entry.placeholderRowCount < entry.rowCount));
  // Every comic of a list can be an owner-confirmed identity the provider refuses, as Queen in
  // Black's eighteen are, so empty records may account for the whole list.
  assert.ok(!Object.hasOwn(entry, 'emptyRecordCount')
    || (Number.isInteger(entry.emptyRecordCount) && entry.emptyRecordCount > 0
      && entry.emptyRecordCount + (entry.placeholderRowCount ?? 0) <= entry.rowCount));
  return entry;
});
assert.equal(new Set([...registeredOwnerContracts, ...registeredCuratedGuides]
  .map(({ id }) => id)).size, registeredOwnerContracts.length + registeredCuratedGuides.length);
export const registeredOwnerIds = registrations.map(({ id }) => id);
// The 28 Comic Book Reading Orders spotlights and Queen in Black, reviewed together as one batch
// after every earlier review that pins the library it saw.
const cbroSpotlightBatch = JSON.parse(readFileSync(
  new URL('../../scripts/data/cbro-spotlights-batch-approval.json', import.meta.url), 'utf8',
));
export const cbroSpotlightBatchIds = Object.freeze(cbroSpotlightBatch.candidates.map(({ candidateId }) => candidateId));
// A spotlight carries its whole reviewed report in its ledger. Queen in Black has no ledger, so the
// batch approval holds its reviewed relationships, and any peer it does not name shares nothing.
export function cbroSpotlightBatchComparison(laterId, orderId) {
  const candidate = cbroSpotlightBatch.candidates.find(({ candidateId }) => candidateId === laterId);
  assert.ok(candidate, `${laterId} is not in the reviewed spotlight batch`);
  if (candidate.ledgerDigest === null) {
    const row = candidate.dispositions.find((entry) => entry.orderId === orderId);
    return row ? { orderId, relationship: row.relationship, sharedCount: row.sharedCount, sharedIds: row.sharedIds }
      : { orderId, relationship: 'none', sharedCount: 0, sharedIds: [] };
  }
  const ledger = JSON.parse(readFileSync(
    new URL(`../../scripts/data/curated-source-ledgers/${laterId}.json`, import.meta.url), 'utf8',
  ));
  return ledger.relationshipReview.report.comparisons.find((entry) => entry.orderId === orderId);
}
// Miracleman was reviewed after the spotlight batch, against the whole library including it, so its
// own overlap report holds every relationship it has with an earlier guide.
const laterCbhIds = Object.freeze(['miracleman-reading-order']);
// The fifteen Modern Timeline stops from the 20 essentials since Secret Wars article came later still.
// They have no ledger, so one record holds each stop's report against the whole library, and a
// comparison counts only once that record is approved.
const cbh20Relationships = JSON.parse(readFileSync(
  new URL('../../scripts/data/cbh-20-essentials-relationships.json', import.meta.url), 'utf8',
));
const cbh20StopIds = Object.freeze(cbh20Relationships.candidates.map(({ candidateId }) => candidateId));
// The Marvel NOW! 2.0 stops of 2026-12-31 came after those, recorded the same way.
const marvelNow2Relationships = JSON.parse(readFileSync(
  new URL('../../scripts/data/marvel-now-2-relationships.json', import.meta.url), 'utf8',
));
export const marvelNow2StopIds = Object.freeze(marvelNow2Relationships.candidates.map(({ candidateId }) => candidateId));
export const laterReviewedIds = Object.freeze([
  ...cbroSpotlightBatchIds, ...laterCbhIds, ...cbh20StopIds, ...marvelNow2StopIds,
]);
export function laterReviewedComparison(laterId, orderId) {
  if (cbh20StopIds.includes(laterId)) {
    assert.equal(cbh20Relationships.status, 'approved', 'the 20 essentials stops await their relationship review');
    return cbh20Relationships.candidates.find(({ candidateId }) => candidateId === laterId)
      .report.comparisons.find((entry) => entry.orderId === orderId);
  }
  if (marvelNow2StopIds.includes(laterId)) {
    assert.equal(marvelNow2Relationships.status, 'approved', 'the Marvel NOW! 2.0 stops await their relationship review');
    return marvelNow2Relationships.candidates.find(({ candidateId }) => candidateId === laterId)
      .report.comparisons.find((entry) => entry.orderId === orderId);
  }
  if (!laterCbhIds.includes(laterId)) return cbroSpotlightBatchComparison(laterId, orderId);
  const report = JSON.parse(readFileSync(
    new URL(`../../scripts/data/cbh-overlaps/${laterId}.json`, import.meta.url), 'utf8',
  ));
  return report.comparisons.find((entry) => entry.orderId === orderId);
}
// Doctor Strange/Punisher: Magic Bullets #4 has no provider record (#1922), so it is the one
// Marvel NOW! 2.0 row published as a source-position placeholder; derive it from the registry.
const marvelNow2Guides = registeredCuratedGuides.filter(({ id }) => marvelNow2StopIds.includes(id));
export const marvelNow2Placeholders = Object.freeze({
  rows: marvelNow2Guides.reduce((total, guide) => total + (guide.placeholderRowCount ?? 0), 0),
  entries: marvelNow2Guides.filter((guide) => Object.hasOwn(guide, 'placeholderRowCount')).length,
});
const baselineRegistrations = registrations.filter((entry) => Object.hasOwn(entry, 'baselineRowCount'));
const baselineOwnerIds = new Set(baselineRegistrations.map(({ id }) => id));
for (const registration of baselineRegistrations) {
  assert.ok(baseline.sourceIds.includes(registration.id) && baseline.catalogIds.includes(registration.id),
    `${registration.id}: a baseline registration must already exist in both captured rosters.`);
  const contract = registeredOwnerContracts.find(({ id }) => id === registration.id);
  assert.ok(contract && contract.rows.length >= registration.baselineRowCount,
    `${registration.id}: current contract rows cannot be fewer than its captured baseline rows.`);
}
export const registeredOwnerAdditionIds = registrations
  .filter((entry) => !Object.hasOwn(entry, 'baselineRowCount')).map(({ id }) => id);
export const registeredOwnerBaselineRows = new Map(baselineRegistrations
  .map(({ id, baselineRowCount }) => [id, baselineRowCount]));
export const registeredOwnerAdditionContracts = registeredOwnerContracts
  .filter(({ id }) => registeredOwnerAdditionIds.includes(id));
export const registeredCatalogAdditionIds = [
  ...registeredOwnerAdditionIds,
  ...registeredCuratedGuides.map(({ id }) => id),
  ...installmentVisibleIds,
];
const addedRows = registeredOwnerContracts.reduce((total, contract) => {
  const registration = registrations.find((entry) => entry.id === contract.id);
  return total + contract.rows.length - (registration.baselineRowCount ?? 0);
}, 0)
  + registeredCuratedGuides.reduce((total, guide) => total + guide.rowCount, 0);
const addedPlaceholderRows = registeredCuratedGuides
  .reduce((total, guide) => total + (guide.placeholderRowCount ?? 0), 0);
const limitedGuides = registeredCuratedGuides.filter((guide) => Object.hasOwn(guide, 'emptyRecordCount'));
export const registeredCuratedEmptyRecords = Object.freeze({
  rows: limitedGuides.reduce((total, guide) => total + guide.emptyRecordCount, 0),
  entries: limitedGuides.length,
  bothEntries: limitedGuides.filter((guide) => Object.hasOwn(guide, 'placeholderRowCount')).length,
});
const mcuContracts = registeredOwnerAdditionContracts.filter((contract) => contract.surface === undefined);
export const registeredEventContracts = registeredOwnerAdditionContracts
  .filter((contract) => contract.surface === 'modern-timeline');
const curatedEventCount = registeredCuratedGuides
  .filter((guide) => guide.surface === 'modern-timeline').length;
const curatedNewcomerCount = registeredCuratedGuides
  .filter((guide) => guide.surface === 'new-to-comics').length;
const tieInRows = tieInRevisions.guides.reduce((total, guide) => total + guide.additionIssueIds.length, 0);
// Creator-run lists stay in the retained Storylines projection, which keeps every creator run.
export const registeredCreatorGuides = registeredCuratedGuides
  .filter((guide) => guide.surface === 'creators');
export const registeredYoungReaderContracts = registeredOwnerAdditionContracts
  .filter((contract) => contract.surface === 'young-readers');
// The retained Storylines projection keeps every era, so any curated guide shipped as an era joins it.
const catalogTypes = new Map(JSON.parse(readFileSync(new URL('../../src/data/catalog.json', import.meta.url), 'utf8'))
  .lists.map((list) => [list.id, list.type]));
export const registeredCuratedEraGuides = registeredCuratedGuides
  .filter((guide) => catalogTypes.get(guide.id) === 'era');
const rosterAdditionCount = registeredOwnerAdditionIds.length + registeredCuratedGuides.length;
// #1627 trims Civil War: The Avengers Side from 83 comics to the 16 the storylines do not already hold.
const avengersSideTrim = 83 - 16;
// #1594 leaves 43 of Road to Secret Empire's 79 comics to the lists that tell them, 4 of them empty records.
const roadReadElsewhere = Object.freeze({ rows: 79 - 36, emptyRecords: 8 - 4 });
export const currentReadingCensus = Object.freeze({
  sources: baseline.sourceIds.length + rosterAdditionCount - 1 + installmentSources.length,
  visible: baseline.catalogIds.length + rosterAdditionCount - 1 + installmentVisibleIds.length,
  allOrders: new Set([...baseline.sourceIds, ...baseline.catalogIds]).size + rosterAdditionCount - 1 + installmentIds.size,
  peers: new Set([...baseline.sourceIds, ...baseline.catalogIds]).size + rosterAdditionCount - 2 + installmentIds.size,
  mcu: baseline.mcuEntries.length + mcuContracts.length - 1,
  // Retained internal classification, not a browse screen; includes the four CBRO additions.
  storylines: 49 + curatedNewcomerCount + registeredCreatorGuides.length + registeredCuratedEraGuides.length
    + installmentPartIds.length + installmentStorylineIds.length,
  // #1627 takes four shorter readings off the timeline; only Doom's Shadow was a story of its own.
  // #1626 takes two more, the short Avengers Disassembled and the Siege prelude, each its own story.
  // #1594 draws the bridge's nineteen new storylines as timeline cards of their own.
  modernTimeline: 148 + registeredEventContracts.length + curatedEventCount - 1 + 2 - 4 - 2
    + installmentStorylineIds.length,
  modernTimelineStories: 144 + registeredEventContracts.length + curatedEventCount - 1 + 2 - 1 - 2
    + installmentStorylineIds.length,
  // The two Gala slots replace placeholders without adding any list item.
  complete: baseline.payloadCounts.complete + addedRows - addedPlaceholderRows - registeredCuratedEmptyRecords.rows
    + spiderManSelectionItemDelta
    + amazingSpiderManSupplementDelta + wolverineCorrectionItemDelta + thorCorrectionItemDelta
    + ultimateSelectionDelta - ultimateSelectionEmptyDelta + xmenFirstClassDelta + ultimateIntroCorrectionDelta
    + tieInRows + deadpoolAdditionDelta - 2
    + xmenEraItemDelta - xmenEraPlaceholderDelta + wolverineGapResolutions.length + wolverineIssue1257Resolutions.length
    + identityRevisions.guides.filter((entry) => entry.placeholderReplacement)
      .reduce((total, entry) => total + entry.issueIds.length, 0) + installmentCompleteDelta - avengersSideTrim
      - (roadReadElsewhere.rows - roadReadElsewhere.emptyRecords) + publishedCorrectionDelta.complete
    + venomChapterItemDelta + 2,
  emptyRecords: 229 + registeredCuratedEmptyRecords.rows + xgoldCorrections.length + installmentStorylineEmpty.rows
    + winterSoldierServiceRecords.length - roadReadElsewhere.emptyRecords + emperorDoomCensusDelta.emptyRecords,
  totalItems: baseline.payloadCounts.total + addedRows + spiderManSelectionItemDelta
    + amazingSpiderManSupplementDelta + wolverineCorrectionItemDelta + thorCorrectionItemDelta
    + ultimateSelectionDelta + xmenFirstClassDelta + ultimateIntroCorrectionDelta + tieInRows + deadpoolAdditionDelta
    - 2 + xmenEraItemDelta
    + installmentItemDelta - avengersSideTrim - roadReadElsewhere.rows + publishedCorrectionDelta.items
    + venomChapterItemDelta + emperorDoomCensusDelta.items,
  // The X-Men era guides replace the retired pair in discovery, but both retired payloads stay on
  // disk for saved lists, so each replacement adds an item file.
  itemFiles: 297 + rosterAdditionCount + xmenEraReplacements.size + installmentIds.size,
});

function expectedRosters(contracts, curatedGuides = registeredCuratedGuides) {
  const expectedSources = baseline.sourceIds.filter((id) => id !== 'marvel-multiverse')
    .map((id) => xmenEraReplacements.get(id) ?? id);
  for (const entry of installmentSources) {
    const at = expectedSources.indexOf(entry.insertionAnchor.beforeId);
    assert.ok(at >= 0, 'The installment source requires its original insertion neighborhood.');
    expectedSources.splice(at, 0, entry.id);
  }
  const insertBefore = ({ id, insertionAnchor }) => {
    const at = expectedSources.indexOf(insertionAnchor?.beforeId);
    assert.ok(at >= 0 && !Object.hasOwn(insertionAnchor, 'append'),
      'Registered source insertion needs its approved anchor.');
    expectedSources.splice(at, 0, id);
  };
  for (const contract of contracts) {
    if (!baselineOwnerIds.has(contract.id)) insertBefore(contract);
  }
  for (const guide of curatedGuides) {
    const anchor = guide.insertionAnchor;
    if (anchor?.append === true && Object.keys(anchor).length === 1) {
      expectedSources.push(guide.id);
    } else {
      insertBefore(guide);
    }
  }
  const expectedVisible = expectedSources.flatMap((id) =>
    id === installmentParentId ? [...installmentPartIds, ...installmentStorylineIds] : baseline.families[id] ?? [id]);
  return { expectedSources, expectedVisible };
}

export function assertCurrentReadingRoster(
  manifest, catalog, contracts = registeredOwnerContracts, curatedGuides = registeredCuratedGuides,
) {
  const { expectedSources, expectedVisible } = expectedRosters(contracts, curatedGuides);
  assert.equal(new Set(expectedSources).size, expectedSources.length, 'Registration cannot replace a baseline source.');
  assert.equal(new Set(expectedVisible).size, expectedVisible.length, 'Registration cannot replace a baseline card.');
  assert.deepEqual(manifest.lists.map(({ id }) => id), expectedSources,
    'Current source roster must contain every baseline source and every registered owner addition exactly once.');
  assert.deepEqual(catalog.lists.map(({ id }) => id), expectedVisible,
    'Current visible roster must retain generated children and omit hidden parents.');
  assertInstallmentVisibleRoster(catalog);
}

// The X-Men era replacements are later additions in the retired pair's slot, not legacy peers.
const laterAdditionIds = new Set([...registeredCatalogAdditionIds, ...installmentIds, ...xmenEraReplacements.values()]);

export function legacyOwnerPeers(entries) {
  return entries.filter((entry) => !laterAdditionIds.has(
    typeof entry === 'string' ? entry : entry.id ?? entry.orderId,
  ));
}

export function expectedMcuTitles() {
  const names = new Map([...baseline.mcuEntries, ...mcuContracts].map(({ id, name }) => [id, name]));
  return expectedRosters(registeredOwnerContracts).expectedVisible.filter((id) => names.has(id)).map((id) => names.get(id));
}

export function assertLegacyMcuTitles(titles) {
  assert.deepEqual(titles, expectedMcuTitles());
  assert.equal(titles.length, currentReadingCensus.mcu);
}
