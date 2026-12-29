import test from 'node:test';
import {
  installmentIds, installmentPartIds, installmentSources, installmentStorylineIds, installmentVisibleIds,
} from './helpers/modern-timeline-installment-history.mjs';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { approvalDigestFor, mappingDigestFor } from '../scripts/lib/cbh-inventory.mjs';
import { readOwnerGuideRegistry } from '../scripts/lib/owner-guide-registry.mjs';
import {
  groupCatalog, HOME_CATEGORIES, modernTimelineLists, parseCatalog, storylinesLists,
} from '../src/js/lib/catalog.js';
import { assertOwnerDeliveryContract } from './helpers/owner-delivery-contract.mjs';
import { beforeIdentityJson, beforeIdentityText } from './helpers/owner-identity-history.mjs';
import { tieInRevisions } from './helpers/mcu-tie-in-history.mjs';
import {
  currentReadingCensus, registeredCuratedGuides, registeredEventContracts, registeredOwnerAdditionContracts,
  registeredOwnerContracts, registeredYoungReaderContracts,
} from './helpers/current-reading-library.mjs';

const json = async (file) => JSON.parse(await readFile(new URL(`../${file}`, import.meta.url), 'utf8'));
const legacyEventIds = ['the-death-of-ms-marvel', 'contest-of-chaos', 'gang-war'];
const captainAmericaIds = [
  'captain-america-2025-our-secret-wars', 'captain-america-2025-dooms-shadow', 'captain-america-2025-hells-angel',
];
const eventIds = [...legacyEventIds, 'one-world-under-doom', ...captainAmericaIds, 'avengers-armageddon'];

test("the events remain in Genres, with Hell's Angel outside Timeline, MCU Prep and Storylines", async () => {
  assert.deepEqual(registeredEventContracts.map((entry) => entry.id), eventIds);
  const laterMcu = registeredOwnerAdditionContracts.filter((entry) => entry.surface === undefined).length - 2;
  // Young readers' owner picks and local curated guides join the rosters without becoming MCU Prep.
  const otherAdditions = registeredYoungReaderContracts.length + registeredCuratedGuides.length;
  const newcomerGuides = registeredCuratedGuides.filter((entry) => entry.surface === 'new-to-comics').length;
  const creatorGuides = registeredCuratedGuides.filter((entry) => entry.surface === 'creators').length;
  // Storylines keeps every curated era, whatever surface it also appears on.
  const eraTypes = new Map((await json('src/data/catalog.json')).lists.map((list) => [list.id, list.type]));
  const curatedEraGuides = registeredCuratedGuides.filter((entry) => eraTypes.get(entry.id) === 'era').length;
  assert.deepEqual([currentReadingCensus.sources, currentReadingCensus.visible, currentReadingCensus.allOrders],
    [224 + laterMcu + otherAdditions + installmentSources.length,
      301 + laterMcu + otherAdditions + installmentVisibleIds.length,
      302 + laterMcu + otherAdditions + installmentIds.size]);
  assert.deepEqual([currentReadingCensus.mcu, currentReadingCensus.storylines],
    [19 + laterMcu, 49 + newcomerGuides + creatorGuides + curatedEraGuides + installmentPartIds.length
      + installmentStorylineIds.length]);
  const catalog = parseCatalog(await json('src/data/catalog.json'));
  assert.equal(catalog.dropped, 0);
  const doomIndex = catalog.lists.findIndex((entry) => entry.id === 'one-world-under-doom');
  const anchorIndex = catalog.lists.findIndex((entry) => entry.id === 'marvel-zombies-reading-order');
  assert.ok(doomIndex >= 0 && anchorIndex >= 0);
  assert.ok(doomIndex < anchorIndex);
  const capIndexes = captainAmericaIds.map((id) => catalog.lists.findIndex((entry) => entry.id === id));
  assert.ok(capIndexes[0] >= 0 && capIndexes[0] < doomIndex);
  assert.ok(doomIndex < capIndexes[1] && capIndexes[1] < capIndexes[2] && capIndexes[2] < anchorIndex);
  const armageddonIndex = catalog.lists.findIndex((entry) => entry.id === 'avengers-armageddon');
  assert.ok(armageddonIndex === capIndexes[2] + 1 && armageddonIndex < anchorIndex);
  const stories = groupCatalog(catalog.lists);
  const mcu = HOME_CATEGORIES.find((entry) => entry.key === 'marvel-on-screen').select(stories);
  assert.ok(mcu.every((story) => story.lists.every((list) => !eventIds.includes(list.id))));
  assert.ok(storylinesLists(catalog.lists).every((list) => !eventIds.includes(list.id)));
  const genreIds = new Set(HOME_CATEGORIES.find((entry) => entry.key === 'genres').select(stories)
    .flatMap((story) => story.lists.map((list) => list.id)));
  assert.ok(eventIds.every((id) => genreIds.has(id)));
  const timeline = modernTimelineLists(catalog.lists);
  assert.equal(timeline.length, currentReadingCensus.modernTimeline);
  // The owner's 2023 Modern Timeline additions (#1691 to #1698) follow Gang War in the owner's order.
  assert.deepEqual(timeline.filter((entry) => entry.timeline === 2023).map((entry) => entry.id), [
    'the-death-of-ms-marvel', 'contest-of-chaos', 'spider-man-before-gang-war', 'gang-war',
    'black-panther-reign-at-dusk', 'captain-america-stand', 'immortal-thor-all-weather',
    'incredible-hulk-age-of-monsters', 'scarlet-witch-last-door', 'doctor-strange-life',
    'daredevil-hell-breaks-loose', 'ms-marvel-new-mutant',
  ]);
  // The owner's 2025 additions (#1706 to #1708) follow One World Under Doom, and Queen in Black (#1543)
  // follows Armageddon.
  assert.deepEqual(timeline.slice(-7).map((entry) => [entry.id, entry.timeline]), [
    ['doctor-doom-before-one-world-under-doom', 2025], ['one-world-under-doom', 2025],
    ['x-manhunt', 2025], ['imperial', 2025], ['x-men-age-of-revelation', 2025],
    ['avengers-armageddon', 2026], ['queen-in-black', 2026],
  ]);
  assert.ok(legacyEventIds.every((id) => timeline.findIndex((entry) => entry.id === id)
    < timeline.findIndex((entry) => entry.id === 'fall-house-x-rise-powers-x')));
});

test('the supplied 47 legacy positions keep their exact identities, source sections and short annotations', async () => {
  const legacyContracts = registeredEventContracts.filter((entry) => legacyEventIds.includes(entry.id));
  assert.deepEqual(legacyContracts.map((entry) => entry.rows.length), [7, 9, 31]);
  assert.deepEqual(legacyContracts.map((entry) => entry.vectorSha256), [
    '35e4df4e24b0df864cfc9e93ca78ad9906e6ad89128dbe34b494b7b1df44ea3c',
    'a5bc36445edade26663f44e178c654349e33912c8cb19a6d69552bf33bec6b3d',
    '2bfad41f7eb1e2a318261286c1bd15a4edcc09866c8cee0bc5ebc448dba66d04',
  ]);
  for (const contract of legacyContracts) {
    const source = await json(`scripts/data/owner-selections/${contract.id}.json`);
    assert.deepEqual(source.rows.map((row) => row.suppliedIssueId), contract.rows.map((row) => row[1]));
    assert.deepEqual(source.rows.map((row) => row.sourcePosition),
      Array.from({ length: contract.rows.length }, (_, index) => index + 1));
    assert.equal(source.inputReceipt.sourceKind, 'pasted-message-snapshot');
    assert.equal(source.inputReceipt.originalFileSha256, null);
    assert.deepEqual(source.sourceGaps, []);
    assert.deepEqual(source.repeatedSourceReferences, []);
  }
  const gang = await json('scripts/data/owner-selections/gang-war.json');
  assert.deepEqual(gang.rows.map((row) => row.sourceRangeReference), [
    ...Array(6).fill('Prelude: First Strike'), ...Array(24).fill('Main Event'), 'Aftermath',
  ]);
  const contest = await json('scripts/data/owner-selections/contest-of-chaos.json');
  assert.deepEqual(contest.rows.map((row) => row.annotation), [
    'prelude: Agatha vs. Wanda', 'Spider-Man vs. Wolverine', 'Iron Man vs. Storm',
    'Ghost Rider vs. Human Torch', 'Moon Knight vs. Taegukgi', 'Ghost-Spider vs. White Fox',
    'Venom vs. Deadpool', 'Captain Marvel vs. Cyclops', 'finale',
  ]);
  const death = await json('scripts/data/owner-selections/the-death-of-ms-marvel.json');
  assert.equal(death.rows.at(-1).suppliedIssueId, 110195);
  assert.deepEqual(death.rows.slice(-2).map((row) => row.annotation), [
    'Ms. Marvel dies in this issue', '"Fallen Friend: The Death of Ms. Marvel" - tribute one-shot',
  ]);
});

test('Doom independently accounts for exact rows, gaps, repeat and optional positions', async () => {
  const contract = registeredEventContracts.find((entry) => entry.id === 'one-world-under-doom');
  assert.ok(contract);
  await assertOwnerDeliveryContract(contract);
  assert.equal(contract.sourceOccurrenceCount, 86);
  assert.equal(contract.sourceIdentityCount, 85);
  assert.equal(contract.rows.length, 85);
  assert.deepEqual(contract.gapSourcePositions, [27, 28, 29, 30, 31, 32, 83, 84, 85, 86]);
  assert.deepEqual(contract.optionalSourcePositions, [10, 11, 12, 13, 14]);
  assert.deepEqual(contract.repeatedSourceReferences, [{
    sourcePosition: 70,
    canonicalRow: 36,
    sourceIssueReference: 'Fantastic Four (2025) #1',
    sourceRangeReference: 'Chunk 5',
    normalizedSeriesTitle: 'Fantastic Four',
    seriesYear: 2025,
    issueNumber: '1',
  }]);

  const source = await json('scripts/data/owner-selections/one-world-under-doom.json');
  assert.equal(source.rows.length, 86);
  assert.deepEqual(source.rows.map((row) => row.sourcePosition),
    Array.from({ length: 86 }, (_, index) => index + 1));
  assert.deepEqual(source.rows.reduce((counts, row) => {
    counts[row.status] = (counts[row.status] ?? 0) + 1;
    return counts;
  }, {}), { exact: 75, gap: 10, repeat: 1 });
  assert.equal(new Set(source.rows.map((row) => row.sourceIdentity)).size, 85);
  assert.deepEqual(source.rows.filter((row) => row.status === 'gap')
    .map((row) => [row.sourcePosition, row.sourceIdentity]), [
    [27, 'Avengers Academy Infinity Comic #43'],
    [28, 'Avengers Academy Infinity Comic #44'],
    [29, 'Avengers Academy Infinity Comic #45'],
    [30, 'Astonishing Avengers Infinity Comic #21'],
    [31, 'Astonishing Avengers Infinity Comic #22'],
    [32, 'Astonishing Avengers Infinity Comic #23'],
    [83, 'Red Hulk (2025) #10'],
    [84, 'One World Under Doom (2025) #9'],
    [85, 'The Will of Doom (2025) #1'],
    [86, 'Captain America (2025) #6'],
  ]);
  const repeat = source.rows.find((row) => row.status === 'repeat');
  assert.deepEqual([
    repeat.sourcePosition,
    repeat.canonicalSourcePosition,
    repeat.sourceIdentity,
    repeat.section,
  ], [70, 42, 'Fantastic Four (2025) #1', 'Chunk 5']);
  assert.deepEqual(source.rows.filter((row) => row.optional).map((row) => row.sourcePosition),
    contract.optionalSourcePositions);
  assert.ok(source.rows.filter((row) => row.optional)
    .every((row) => row.annotation === 'optional tie-in'));
});

test('the common event contract rejects a changed current peer mapping even when its issue set is unchanged', async () => {
  const contract = registeredEventContracts[0];
  await assertOwnerDeliveryContract(contract);
  const peerFile = 'scripts/data/owner-mappings/contest-of-chaos.json';
  const changed = await json(peerFile);
  const originalIds = changed.rows.map((row) => row.selectedIssueId);
  changed.sourceRetrievalStatus = 'changed-factual-retrieval-evidence';
  changed.mappingDigest = mappingDigestFor(changed);
  assert.deepEqual(changed.rows.map((row) => row.selectedIssueId), originalIds);
  await assert.rejects(assertOwnerDeliveryContract(contract, {
    readJson: (file) => file === peerFile ? structuredClone(changed) : json(file),
  }), /peer mapping set changed/);
});

test('the historical earlier-owner contract rejects missing meaningful reciprocal authority for a new event', async () => {
  const agatha = beforeIdentityJson('test/fixtures/owner-delivery/mcu-prep-agatha-all-along.json');
  // This earlier approval predates the tie-in extension, so it is named beside the captured registry.
  assert.equal(tieInRevisions.supersededPreExtensionApprovalDigests[agatha.id], agatha.approvalDigest);
  const historicalJson = (file) => ['src/data/curated-lists.json', 'src/data/catalog.json'].includes(file)
    || file.includes(agatha.id) || file.includes(agatha.id.replaceAll('-', '_'))
    ? Promise.resolve(beforeIdentityJson(file)) : json(file);
  const historicalText = (file) => file.includes(agatha.id)
    ? Promise.resolve(beforeIdentityText(file)) : readFile(new URL(`../${file}`, import.meta.url), 'utf8');
  const previousContracts = registeredOwnerContracts.map((entry) => entry.id === agatha.id ? agatha : entry);
  await assertOwnerDeliveryContract(agatha, {
    contracts: previousContracts, readJson: historicalJson, readText: historicalText,
  });
  const peerFile = 'scripts/data/owner-mappings/contest-of-chaos.json';
  const changed = await json(peerFile);
  changed.relationshipReview.dispositions = changed.relationshipReview.dispositions
    .filter((entry) => entry.orderId !== agatha.id);
  changed.relationshipReview.approvalDigest = approvalDigestFor(changed.relationshipReview);
  const contracts = previousContracts.map((entry) => entry.id === changed.id
    ? { ...entry, approvalDigest: changed.relationshipReview.approvalDigest } : entry);
  await assert.rejects(assertOwnerDeliveryContract(agatha, {
    contracts, readJson: (file) => file === peerFile ? structuredClone(changed) : historicalJson(file),
    readText: historicalText,
  }), /explicit reciprocal disposition/);
});

test('owner registration preserves the MCU default and rejects unknown event surfaces', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'modern-event-registry-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'scripts', 'data'), { recursive: true });
  const guide = { id: 'sample', contract: 'test/fixtures/owner-delivery/sample.json' };
  const file = path.join(root, 'scripts', 'data', 'owner-deliveries.json');
  await writeFile(file, JSON.stringify({ schemaVersion: 1, guides: [guide] }));
  assert.deepEqual(readOwnerGuideRegistry(root).guides, [guide]);
  await writeFile(file, JSON.stringify({ schemaVersion: 1, guides: [{ ...guide, surface: 'unreviewed' }] }));
  assert.throws(() => readOwnerGuideRegistry(root), /invalid or duplicate guide/);
});
