import { currentReadingCensus } from './helpers/current-reading-library.mjs';
import { installmentStorylineIds } from './helpers/modern-timeline-installment-history.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  APPROVED_SELECTION_IDS,
  BLOCKED_SELECTION_IDS,
  PACKET_IDS,
  SUBSTITUTION_IDS,
  existingEntriesForPacket,
  manifestEntryForMapping,
  mergePacketEntries,
} from '../scripts/author-cbh-packet.mjs';
import { validateBatchNoDuplicates, withoutDiscoveryTags } from '../scripts/lib/cbh-inventory.mjs';
import { parseCatalog, sortCatalog } from '../src/js/lib/catalog.js';
import { parseChecklist } from '../src/js/lib/markdown.js';
import {
  historicalReadingChoiceManifest,
  historicalReadingChoiceIssueIds,
} from './helpers/reading-choice-history.mjs';
import { descriptionRevisions } from '../scripts/lib/description-revisions.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(root, 'src', 'data');
const mappingsDir = path.join(root, 'scripts', 'data', 'cbh-mappings');
const overlapsDir = path.join(root, 'scripts', 'data', 'cbh-overlaps');

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'));
}

function mappedIds(mapping) {
  return mapping.rows.map((row) => String(row.selectedIssueId));
}

function firstOnSale(mapping) {
  const selected = new Set(mappedIds(mapping));
  return mapping.candidateMetadata
    .filter((candidate) => selected.has(String(candidate.id)))
    .map((candidate) => candidate.onSaleDate)
    .filter(Boolean)
    .sort()[0];
}

test('batch two preserves the approved queue, exact substitutions, and catalog chronology', async () => {
  assert.deepEqual(APPROVED_SELECTION_IDS, [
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
  assert.deepEqual(BLOCKED_SELECTION_IDS, [
    'decimation',
    'realm-of-kings',
    'world-war-hulk',
  ]);
  assert.deepEqual(SUBSTITUTION_IDS, [
    'messiah-war',
    'necrosha',
    'second-coming',
  ]);
  assert.deepEqual(PACKET_IDS, [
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

  const manifest = await readJson(path.join(dataDir, 'curated-lists.json'));
  const catalog = await readJson(path.join(dataDir, 'catalog.json'));
  assert.equal(
    existingEntriesForPacket(manifest.lists).length,
    manifest.lists.length - PACKET_IDS.length,
  );
  assert.ok(manifest.lists.length >= 66);
  assert.equal(catalog.lists.length, currentReadingCensus.visible);


  const manifestPacket = manifest.lists.filter((entry) => PACKET_IDS.includes(entry.id));
  const catalogPacket = catalog.lists.filter((entry) => PACKET_IDS.includes(entry.id));
  assert.deepEqual(new Set(manifestPacket.map((entry) => entry.id)), new Set(PACKET_IDS));
  assert.deepEqual(new Set(catalogPacket.map((entry) => entry.id)), new Set(PACKET_IDS));

  const sorted = sortCatalog(parseCatalog(catalog).lists);
  const sortedPacket = sorted.filter((entry) => PACKET_IDS.includes(entry.id));
  assert.deepEqual(sortedPacket.map((entry) => entry.id), PACKET_IDS);
  assert.deepEqual(sortedPacket.map((entry) => entry.timeline), [
    2000, 2006, 2007, 2007, 2007, 2009, 2009, 2009, 2010, 2010,
  ]);
  assert.deepEqual(
    sorted
      .filter((entry) => entry.timeline >= 2000 && entry.timeline <= 2010)
      .filter((entry) => !/^marvel-knights-to-planet-x-\d{2}$/.test(entry.id))
      // The bridge's storylines arrived later (#1594); this batch's chronology predates them.
      .filter((entry) => !installmentStorylineIds.includes(entry.id))
      .map((entry) => entry.id),
    [
      'ultimate-marvel-intro',
      'maximum-security',
      'marvel-1602',
      'avengers-disassembled',
      'avengers-disassembled-tie-ins',
      'secret-war',
      'house-of-m',
      'house-of-m-essential',
      'decimation',
      'spider-man-the-other',
      'planet-hulk',
      'civil-war',
      'civil-war-essential',
      'annihilation',
      'civil-war-avengers',
      'silent-war',
      'world-war-hulk',
      'annihilation-conquest',
      'messiah-complex',
      'world-war-hulk-aftersmash',
      'x-men-divided-we-stand',
      'secret-invasion',
      'secret-invasion-essential',
      'x-men-manifest-destiny',
      'dark-reign-avengers',
      'war-of-kings',
      'messiah-war',
      'x-men-utopia',
      'x-men-nation-x',
      'necrosha',
      'realm-of-kings',
      'fall-of-the-hulks',
      'fantastic-four-hickman',
      'siege-dark-reign-prelude',
      'dark-reign-before-siege',
      'siege-tie-ins',
      'doomwar',
      'second-coming',
      'thanos-imperative',
      'heroic-age-avengers',
      'x-men-curse-of-the-mutants',
      'shadowland',
      'wolverine-goes-to-hell',
      'hercules-before-chaos-war',
      'chaos-war',
    ],
  );

  const expectedFirstDates = [
    '2000-10-01T00:00:00+0000',
    '2006-02-08T00:00:00+0000',
    '2007-01-24T00:00:00+0000',
    '2007-06-20T00:00:00+0000',
    '2007-10-31T00:00:00+0000',
    '2009-02-04T00:00:00+0000',
    '2009-02-04T00:00:00+0000',
    '2009-10-28T00:00:00+0000',
    '2010-02-24T00:00:00+0000',
    '2010-05-26T00:00:00+0000',
  ];
  const mappings = await Promise.all(PACKET_IDS.map((id) => (
    readJson(path.join(mappingsDir, `${id}.json`))
  )));
  assert.deepEqual(mappings.map(firstOnSale), expectedFirstDates);
});

test('packet chronology rejects a missing insertion anchor', () => {
  assert.throws(
    () => mergePacketEntries([], [{ id: 'maximum-security' }]),
    /catalog chronology anchor avengers-disassembled is missing/i,
  );
});

test('batch two stays exact through mapping, Markdown, generated data, catalog, and inventory', async () => {
  const manifest = await readJson(path.join(dataDir, 'curated-lists.json'));
  const catalog = await readJson(path.join(dataDir, 'catalog.json'));
  const inventory = await readJson(path.join(root, 'scripts', 'data', 'cbh-modern-inventory.json'));
  const allIds = [];

  for (const id of PACKET_IDS) {
    const mapping = await readJson(path.join(mappingsDir, `${id}.json`));
    const approved = manifestEntryForMapping(mapping);
    const manifestEntry = manifest.lists.find((entry) => entry.id === id);
    const catalogEntry = catalog.lists.find((entry) => entry.id === id);
    const markdown = await readFile(path.join(dataDir, 'orders', approved.sourceFile), 'utf8');
    const parsed = parseChecklist(markdown);
    const generated = await readJson(path.join(dataDir, approved.out));
    const expectedIds = mappedIds(mapping);
    const inventoryEntry = inventory.find((entry) => entry.id === mapping.inventoryId);

    assert.equal(mapping.reviewStatus, 'approved');
    assert.equal(
      mapping.packetReview,
      '.copilot-tracking/changes/2026-08-20/modern-marvel-continuity-guides-changes.md',
    );
    assert.ok(inventoryEntry, `${id} has no inventory parent`);
    assert.equal(inventoryEntry.deliveryStatus, 'shipped');
    assert.equal(inventoryEntry.disposition, 'grouped-variant');
    assert.ok(inventoryEntry.catalogIds.includes(id), `${id} is absent from its inventory parent`);
    const { storylines, ...originalFields } = withoutDiscoveryTags(descriptionRevisions.undoEntry(manifestEntry));
    const eligible = ['planet-hulk', 'annihilation-conquest', 'war-of-kings'].includes(id);
    assert.equal(storylines === true, eligible, `${id} has unexpected discovery eligibility`);
    if (!eligible) assert.ok(storylines === undefined || storylines === false);
    assert.deepEqual(originalFields, approved);
    assert.equal(Object.hasOwn(manifestEntry, 'coverSourcePosition'), false);
    assert.equal(Object.hasOwn(manifestEntry, 'coverSourceReference'), false);
    assert.equal(parsed.unresolved.length, 0);
    assert.equal(/^## /m.test(markdown), false);
    assert.deepEqual(parsed.entries.map((entry) => String(entry.issueId)), expectedIds);
    assert.deepEqual(generated.items.map((item) => String(item.issueId)), expectedIds);
    assert.deepEqual(
      generated.items.map((item) => String(item.number)),
      mapping.rows.map((row) => String(row.issueNumber)),
    );
    assert.equal(generated.count, expectedIds.length);
    assert.equal(generated.placeholders, 0);
    assert.deepEqual(generated.unresolved, []);
    assert.equal(catalogEntry.count, expectedIds.length);
    assert.equal(catalogEntry.source, mapping.sourceUrl);
    assert.equal(catalogEntry.sourceOrigin, "Compiled for this project from Comic Book Herald's guide");
    assert.equal(catalogEntry.sourceLicense, null);
    assert.equal(catalogEntry.coverIssueId, approved.coverIssueId);
    allIds.push(...expectedIds);
  }

  assert.equal(allIds.length, 178);
  assert.equal(new Set(allIds).size, 178);
});

test('batch two has no aggregate identity, source, sequence, or pre-publication issue overlap', async () => {
  const manifest = await readJson(path.join(dataDir, 'curated-lists.json'));
  const packetSet = new Set(PACKET_IDS);
  const laterReviewedIds = new Set([
    'mcu-prep-thunderbolts', 'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order',
    'the-complete-marvel-reading-order-guide-x-men-onslaught-reading-order',
    'nova-reading-order',
    'ultimate-spider-man-reading-order',
    'planet-hulk-reading-order-and-greg-pak-hulk-comics-guide',
    'doctor-octopus-otto-octavius-reading-order',
    'thunderbolts-reading-order',
    'x-23-reading-order', 'hawkeye-reading-order',
    'marvels-infinity-saga-gauntlet-wars-crusade-reading-order',
    'mephisto-reading-order',
    'best-ultron-reading-order', 'winter-soldier-bucky-barnes-reading-order',
    'donny-cates-marvel-universe-reading-order-2017',
    'falcon-sam-wilson-captain-america-reading-order',
    'the-vision-reading-order', 'emma-frost-reading-order',
    'miles-morales-spider-man-reading-order',
    'spider-gwen-reading-order',
    'spider-man-2099-reading-order',
    'captain-marvel-ms-marvel-reading-order',
    'wolverine-reading-order',
    'abomination-reading-order',
    'venom-reading-order',
    'black-panther-reading-order',
    'doctor-strange-reading-order',
    'daredevil-reading-order',
    'setup-to-modern-timeline',
    'rocket-raccoon-reading-order',
    'groot-reading-order',
    'star-lord-reading-order',
    'modern-x-men-fast-track',
    'question-of-the-week-do-you-have-a-hulk-reading-order',
    'x-men-utopia',
    'iron-man-reading-order',
    'amazing-spider-man-reading-order-modern-marvel-era',
    'nebula-reading-order',
    'silk-cindy-moon-reading-order',
    'doctor-strange-multiverse-of-madness',
    'spider-man-no-way-home',
    'marvel-multiverse',
    'marvel-what-if',
    'silver-surfer-reading-order',
    'secret-invasion',
    'secret-invasion-essential',
    'x-of-swords',
    'king-in-black',
    'agents-of-atlas-reading-order',
    'white-tiger-ava-ayala',
    'phalanx-reading-order',
    'marvels-best-phoenix-comics',
    'wandavision',
    'spider-man-far-from-home',
    'deadpool-best-of',
    'marvel-knights-to-planet-x',
    'punisher-reading-order',
    'magneto-reading-order',
    'moon-knight-reading-order',
    'x-force-reading-order',
    'nick-fury-reading-order',
    'guardians-of-the-galaxy-reading-order',
    'the-defenders-reading-order',
    'inhumans-reading-order',
    'young-avengers-reading-order',
    'marvel-2099',
    'runaways-reading-order',
    'adam-warlock-reading-order',
    'shadow-king-reading-order',
    'hope-summers-reading-order',
    'marvel-zombies-reading-order',
    'ms-marvel-kamala-khan-reading-order',
    'shang-chi-master-of-kung-fu-reading-order',
    'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order',
    'iron-fist-reading-order', 'mcu-prep-shang-chi-and-the-legend-of-the-ten-rings', 'spider-man-no-way-home-owner-selected', 'mcu-prep-daredevil-born-again', 'mcu-prep-moon-knight', 'mcu-prep-deadpool-and-wolverine', 'mcu-prep-eternals', 'mcu-prep-fantastic-four-first-steps', 'mcu-prep-spider-man-brand-new-day', 'mcu-prep-she-hulk', 'mcu-prep-ms-marvel', 'mcu-prep-captain-america-brave-new-world',
  ]);
  const packetRecords = [];
  const existingRecords = [];

  for (const entry of historicalReadingChoiceManifest(manifest).lists) {
    const generated = await readJson(path.join(dataDir, entry.out));
    const record = {
      id: entry.id,
      url: entry.sourcePage,
      selectedIssueIds: historicalReadingChoiceIssueIds(entry.id, generated.items.map((item) => String(item.issueId))),
      catalogIds: [entry.id],
    };
    if (packetSet.has(entry.id)) packetRecords.push(record);
    else if (!laterReviewedIds.has(entry.id) && entry.id !== 'namor-sub-mariner-reading-order') {
      existingRecords.push(record);
    }
  }

  assert.equal(packetRecords.length, 10);
  assert.equal(
    existingRecords.length,
    119,
  );
  assert.doesNotThrow(() => validateBatchNoDuplicates(packetRecords, existingRecords));

  const packetIssueIds = packetRecords.flatMap((record) => record.selectedIssueIds);
  const existingIssueIds = new Set(existingRecords.flatMap((record) => record.selectedIssueIds));
  assert.deepEqual(
    packetIssueIds.filter((id) => existingIssueIds.has(id)),
    ['15350', '15351', '15352', '16066'],
  );
  const allowedOverlaps = new Map([
    ['maximum-security', [{
      orderId: 'black-widow-reading-order',
      sharedCount: 4,
      sharedIds: ['15350', '15351', '15352', '16066'],
      relationship: 'partial',
    }]],
    ['annihilation-conquest', [
      {
        orderId: 'groot-reading-order',
        sharedCount: 4,
        sharedIds: ['16009', '16191', '16598', '16599'],
        relationship: 'partial',
      },
    ]],
    ['war-of-kings', [
      {
        orderId: 'groot-reading-order',
        sharedCount: 7,
        sharedIds: ['23986', '24188', '25303', '25304', '25305', '25306', '25307'],
        relationship: 'partial',
      },
      {
        orderId: 'rocket-raccoon-reading-order',
        sharedCount: 7,
        sharedIds: ['23986', '24188', '25303', '25304', '25305', '25306', '25307'],
        relationship: 'partial',
      },
      {
        orderId: 'star-lord-reading-order',
        sharedCount: 7,
        sharedIds: ['23986', '24188', '25303', '25304', '25305', '25306', '25307'],
        relationship: 'partial',
      },
    ]],
  ]);

  for (const id of PACKET_IDS) {
    const report = await readJson(path.join(overlapsDir, `${id}.json`));
    assert.equal(report.comparisonCount, 135);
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
    }), `${id} has an unapproved overlap`);
  }
});

test('batch two retains its historical blocker evidence', async () => {
  // The v3 Decimation mapping superseded this 57-row blocker record, so read it from the batch-two
  // delivery commit, whose blob is the one main carried until then.
  const priorDecimationMapping = execFileSync('git', [
    'show', '4575c1b8d98853ddf24b2c81ff92c540e890a094:scripts/data/cbh-mappings/decimation.json',
  ], { cwd: root });
  assert.equal(createHash('sha256').update(priorDecimationMapping).digest('hex'),
    '9f96d6923feb5ff1de8b3df57a674fba0cc050725fa4caf64f5f4b2e994e1da2');
  const decimation = JSON.parse(priorDecimationMapping);
  const realm = await readJson(path.join(root, 'test', 'fixtures', 'cbh-batch-two-realm-overlap.json'));
  const priorHulkReport = execFileSync('git', [
    'show', '173b4efa9df259b35fb44bde766b2c67a79b7dc9:scripts/data/cbh-overlaps/world-war-hulk.json',
  ], { cwd: root });
  assert.equal(createHash('sha256').update(priorHulkReport).digest('hex'),
    '2f46ffba64355cef5b3d74b9a5b44dcdd16f44b0e2008334603da5ef72a9d241');
  const worldWarHulk = JSON.parse(priorHulkReport);

  assert.equal(decimation.rows.length, 57);
  assert.deepEqual(
    decimation.rows.filter((row) => row.resolutionStatus === 'unmatched')
      .map((row) => row.sourceIssueReference),
    ['Generation M #1', 'Generation M #2', 'Generation M #3', 'Generation M #4', 'Generation M #5'],
  );
  assert.deepEqual(
    realm.comparisons.filter((comparison) => comparison.relationship !== 'none'),
    [
      {
        orderId: 'groot-reading-order',
        sharedCount: 6,
        sharedIds: ['25308', '25309', '29022', '29009', '29010', '32551'],
        relationship: 'partial',
      },
      {
        orderId: 'rocket-raccoon-reading-order',
        sharedCount: 6,
        sharedIds: ['25308', '25309', '29022', '29009', '29010', '32551'],
        relationship: 'partial',
      },
      {
        orderId: 'star-lord-reading-order',
        sharedCount: 6,
        sharedIds: ['25308', '25309', '29022', '29009', '29010', '32551'],
        relationship: 'partial',
      },
      {
        orderId: 'war-of-kings',
        sharedCount: 3,
        sharedIds: ['26094', '26095', '26096'],
        relationship: 'partial',
      },
    ],
  );
  assert.deepEqual(
    worldWarHulk.comparisons.filter((comparison) => comparison.relationship !== 'none'),
    [
      {
        orderId: 'civil-war-avengers',
        sharedCount: 2,
        sharedIds: ['15976', '16162'],
        relationship: 'partial',
      },
      {
        orderId: 'world-war-hulk-aftersmash',
        sharedCount: 1,
        sharedIds: ['17231'],
        relationship: 'partial',
      },
    ],
  );
});
