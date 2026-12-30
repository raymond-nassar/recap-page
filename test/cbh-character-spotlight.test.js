import { beforeXmenEraManifest } from './helpers/xmen-era-history.mjs';
import { laterReviewedIds, currentReadingCensus } from './helpers/current-reading-library.mjs';
import { readPreSuccessorWolverinePublication } from './helpers/wolverine-correction-history.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  approvalDigestFor,
  assertMappingMatchesPacketOccurrences,
  digestCanonicalJson,
  libraryDigestExcludingOrders,
  libraryDigestFor,
  packetDigestFor,
  sourceGapResolutionDigestFor,
  sourcePositionsForPacket,
  validateFrozenPacket,
  validateInventoryState,
  validateMappingDigest,
  validateReportDigest, withPublishedDiscoveryTags, withoutDiscoveryTags,
} from '../scripts/lib/cbh-inventory.mjs';
import { issueIdsFromValue } from '../scripts/lib/cbh-overlap.mjs';
import { placeholderId } from '../scripts/lib/placeholder-id.mjs';
import { repairWolverineChecklist, repairWolverineTitles } from '../scripts/lib/wolverine-title-repairs.mjs';
import { assertApprovedRelationshipReview, buildMarkdown } from '../scripts/author-cbh-packet.mjs';

import { CBH_LATER_ORDER_IDS } from '../scripts/lib/cbro-evidence.mjs';
import { historicalAgathaLibrarySnapshot } from './helpers/agatha-historical-library.mjs';
import {
  buildReportForMapping as buildLiveReportForMapping, loadLibrarySnapshot,
} from '../scripts/report-order-overlap.mjs';
import { beforeEmperorDoomIssueIds, beforeEmperorDoomManifestEntry } from './helpers/emperor-doom-history.mjs';
import {
  beforeCbh20IssueIds, beforeCbh20LibraryOptions, beforeCbh20ManifestEntry,
} from './helpers/cbh-20-essentials-history.mjs';

import { moonKnightSourceLedger } from '../scripts/data/cbh-source-ledgers/moon-knight-reading-order.mjs';
import { parseChecklist } from '../src/js/lib/markdown.js';
import { viewerKey } from '../src/js/lib/marvelComicsAppUrl.js';
import {
  addIssuesToList,
  createEmptyState,
  createList,
  pendingIssueIds,
} from '../src/js/lib/model.js';
import {
  buildHistoricalReadingChoiceReport as buildRawReportForMapping,
  loadHistoricalReadingChoiceLibrary,
  historicalReadingChoiceManifest,
} from './helpers/reading-choice-history.mjs';
import { beforeDeadpoolAdditionsPayloadText } from './helpers/deadpool-additions-history.mjs';
import { descriptionRevisions } from '../scripts/lib/description-revisions.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// A creator run reads one section of a guide's page, so it shares the guide's address. It came
// after the guide's frozen packet, so that packet is checked against the library without it. The
// same four are the only later guides Moon Knight's renewed review excludes.
const laterCreatorRunIds = Object.freeze(['hulk-by-peter-david', 'jim-starlins-cosmic-saga', 'fantastic-four-by-mark-waid',
  'thor-by-jason-aaron']);
const withoutLaterCreatorRuns = (lists) => lists.filter((entry) => !laterCreatorRunIds.includes(entry.id));
// The spotlight batch, Queen in Black and Miracleman came after Moon Knight's renewed review too,
// under their own.
const moonKnightLaterIds = Object.freeze([...laterCreatorRunIds, ...laterReviewedIds]);
const abominationCandidateId = 'abomination-reading-order';
const candidateId = 'white-tiger-ava-ayala';
const blackPantherCandidateId = 'black-panther-reading-order';
const captainMarvelCandidateId = 'captain-marvel-ms-marvel-reading-order';
const batchCandidateIds = ['phalanx-reading-order', 'marvels-best-phoenix-comics'];
const cosmicCandidateId = 'rocket-raccoon-reading-order';
const grootCandidateId = 'groot-reading-order';
const ironManCandidateId = 'iron-man-reading-order';
const wolverineCandidateId = 'wolverine-reading-order';
const hulkCandidateId = 'question-of-the-week-do-you-have-a-hulk-reading-order';
const doctorStrangeCandidateId = 'doctor-strange-reading-order';
const magnetoCandidateId = 'magneto-reading-order';
const starLordCandidateId = 'star-lord-reading-order';
const starLordInventoryId = 'star-lord-reading-order-complete-peter-quill-comics-timeline';
const modernXMenCandidateId = 'modern-x-men-fast-track';
const venomCandidateId = 'venom-reading-order';
const moonKnightCandidateId = 'moon-knight-reading-order';
const hawkeyeLaterId = 'hawkeye-reading-order';
const guardiansCandidateId = 'guardians-of-the-galaxy-reading-order';
const xForceCandidateId = 'x-force-reading-order';
const inhumansCandidateId = 'inhumans-reading-order';
const youngAvengersCandidateId = 'young-avengers-reading-order';
const runawaysCandidateId = 'runaways-reading-order';
const publishedInventoryContracts = [
  {
    id: 'agents-of-atlas-reading-order',
    name: 'Agents of Atlas',
    overlapCount: 3,
    lifecycle: {
      disposition: 'new-order',
      reason: 'The frozen guide publishes 80 exact metadata rows and preserves 87 source occurrences as 80 exact rows, 3 repeats, and 4 source-boundary exclusions, with 3 current-library relationships and no exact duplicate.',
      catalogIds: ['agents-of-atlas-reading-order'],
      deliveryStatus: 'shipped',
      centralDisposition: 'pilot-approved',
      metadataHorizonStatus: 'approved',
    },
    preserved: {
      position: 4,
      id: 'agents-of-atlas-reading-order',
      title: 'Agents of Atlas',
      url: 'https://www.comicbookherald.com/agents-of-atlas-reading-order/',
      guideType: 'character-run',
      window: null,
      sourceRetrievedAt: '2026-08-23',
      labels: ['Agents of Atlas'],
      sourcePositions: [4],
      duplicateFlags: [],
      sourceContentSha256: 'e58153e982b45d6471de9839f19dcf2c337ddb585a3bec1c19b558497d5454a0',
      sourceBoundaryStatus: 'exact-page-snapshot',
    },
  },
  {
    id: 'black-widow-reading-order',
    name: 'Black Widow',
    overlapCount: 36,
    lifecycle: {
      disposition: 'new-order',
      reason: 'The frozen full-page guide now publishes 567 exact metadata rows with no gaps, preserving 773 source occurrences and 36 current-library relationships without an exact duplicate.',
      catalogIds: ['black-widow-reading-order'],
      deliveryStatus: 'shipped',
      centralDisposition: 'pilot-approved',
      metadataHorizonStatus: 'approved',
    },
    preserved: {
      position: 12,
      id: 'black-widow-reading-order',
      title: 'Black Widow',
      url: 'https://www.comicbookherald.com/black-widow-reading-order/',
      guideType: 'character-run',
      window: null,
      sourceRetrievedAt: '2026-08-23',
      labels: ['Black Widow'],
      sourcePositions: [12],
      duplicateFlags: [],
      sourceContentSha256: 'd038b80551132f73436c6fe32608d1d7005c4319f9e94d536c9ffb3bd29f193e',
      sourceBoundaryStatus: 'exact-page-snapshot',
    },
  },
  {
    id: 'fantastic-four-reading-order',
    name: 'Fantastic Four',
    overlapCount: 23,
    lifecycle: {
      disposition: 'new-order',
      reason: 'The frozen full-page guide now publishes 973 exact provider or owner-resolved comics, 38 backward repeats, and 47 explicit exclusions, preserving 1,058 source occurrences without an exact duplicate.',
      catalogIds: ['fantastic-four-reading-order'],
      deliveryStatus: 'shipped',
      centralDisposition: 'pilot-approved',
      metadataHorizonStatus: 'approved',
    },
    preserved: {
      position: 35,
      id: 'fantastic-four-reading-order',
      title: 'Fantastic Four',
      url: 'https://www.comicbookherald.com/fantastic-four-reading-order/',
      guideType: 'character-run',
      window: null,
      sourceRetrievedAt: '2026-08-27',
      labels: ['Fantastic Four'],
      sourcePositions: [35],
      duplicateFlags: [],
      sourceContentSha256: '2300d47b48b391d75c5ac32cd4502aa11c51ef7e6b083f37c7c662a7fed91080',
      sourceBoundaryStatus: 'exact-page-snapshot',
    },
  },
];
const publishedLifecycleFields = [
  'disposition',
  'reason',
  'overlapIds',
  'catalogIds',
  'deliveryStatus',
  'centralDisposition',
  'metadataHorizonStatus',
];
const issue239Queue = [
  { priority: 1, name: 'Spider-Man (Peter Parker)', recordId: 'amazing-spider-man-reading-order-modern-marvel-era', catalogId: 'amazing-spider-man-reading-order-modern-marvel-era', outcome: 'authored' },
  { priority: 2, name: 'Wolverine', recordId: 'wolverine-reading-order', catalogId: 'wolverine-reading-order', outcome: 'authored' },
  { priority: 3, name: 'Iron Man', recordId: ironManCandidateId, catalogId: ironManCandidateId, outcome: 'authored' },
  { priority: 4, name: 'Captain America', recordId: 'captain-america-reading-order-modern-marvel-era', catalogId: 'captain-america-reading-order-modern-marvel-era', outcome: 'authored' },
  { priority: 5, name: 'Hulk', recordId: hulkCandidateId, catalogId: hulkCandidateId, outcome: 'authored' },
  { priority: 6, name: 'Thor', recordId: 'thor-reading-order', catalogId: 'thor-best-of', outcome: 'reuse' },
  { priority: 7, name: 'Deadpool', recordId: 'deadpool-reading-order', catalogId: 'deadpool-best-of', outcome: 'authored' },
  { priority: 8, name: 'Black Panther', recordId: blackPantherCandidateId, catalogId: blackPantherCandidateId, outcome: 'authored' },
  { priority: 9, name: 'Doctor Strange', recordId: doctorStrangeCandidateId, catalogId: doctorStrangeCandidateId, outcome: 'authored' },
  { priority: 10, name: 'Daredevil', recordId: 'daredevil-reading-order', catalogId: 'daredevil-reading-order', outcome: 'authored' },
  { priority: 11, name: 'Venom', recordId: venomCandidateId, catalogId: venomCandidateId, outcome: 'authored' },
  { priority: 12, name: 'Scarlet Witch', recordId: 'scarlet-witch-reading-order', catalogId: 'scarlet-witch-best-of', outcome: 'reuse' },
  { priority: 13, name: 'Captain Marvel (Carol Danvers)', recordId: captainMarvelCandidateId, catalogId: captainMarvelCandidateId, outcome: 'authored' },
  { priority: 14, name: 'The Punisher', recordId: 'punisher-reading-order', catalogId: 'punisher-reading-order', outcome: 'authored' },
  { priority: 15, name: 'Magneto', recordId: magnetoCandidateId, catalogId: magnetoCandidateId, outcome: 'authored' },
  { priority: 16, name: 'Loki', recordId: 'loki-reading-order', catalogId: 'loki-reading-order', outcome: 'authored' },
  { priority: 17, name: 'Jean Grey / Phoenix', recordId: 'marvels-best-phoenix-comics', catalogId: 'marvels-best-phoenix-comics', outcome: 'reuse' },
  { priority: 18, name: 'Silver Surfer', recordId: 'silver-surfer-reading-order', catalogId: 'silver-surfer-reading-order', outcome: 'authored' },
  { priority: 19, name: 'Black Widow', recordId: 'black-widow-reading-order', catalogId: 'black-widow-reading-order', outcome: 'authored' },
  { priority: 20, name: 'Moon Knight', recordId: moonKnightCandidateId, catalogId: moonKnightCandidateId, outcome: 'authored' },
  { priority: 21, name: 'Avengers', recordId: 'where-do-i-start-with-avengers-trade-collections', catalogId: 'essential-avengers', outcome: 'reuse' },
  { priority: 22, name: 'X-Men', recordId: 'the-complete-x-men-reading-order-guide-modern-marvel-comics-era', catalogId: modernXMenCandidateId, outcome: 'reuse' },
  { priority: 23, name: 'Fantastic Four', recordId: 'fantastic-four-reading-order', catalogId: 'fantastic-four-reading-order', outcome: 'authored' },
  { priority: 24, name: 'Guardians of the Galaxy', recordId: guardiansCandidateId, catalogId: guardiansCandidateId, outcome: 'authored' },
  { priority: 25, name: 'Defenders', recordId: 'the-defenders-reading-order', catalogId: 'the-defenders-reading-order', outcome: 'authored' },
  { priority: 26, name: 'X-Force', recordId: xForceCandidateId, catalogId: xForceCandidateId, outcome: 'authored' },
  { priority: 27, name: 'S.H.I.E.L.D.', recordId: 'omnibussin-nick-fury-from-war-world-ii-to-s-h-i-e-l-d', catalogId: 'nick-fury-reading-order', outcome: 'authored' },
  { priority: 28, name: 'Inhumans', recordId: inhumansCandidateId, catalogId: inhumansCandidateId, outcome: 'authored' },
  { priority: 29, name: 'Young Avengers', recordId: youngAvengersCandidateId, catalogId: youngAvengersCandidateId, outcome: 'authored' },
  { priority: 30, name: 'Runaways', recordId: runawaysCandidateId, catalogId: runawaysCandidateId, outcome: 'authored' },
];
const queueReconciliationSourceEvidence = {
  'black-panther-reading-order': { sourcePositions: [11], sourceContentSha256: 'cce2736b94b0c45abfcd37c345b7c4af91ec5fbab07dc40bdf28f2a71d1bf2a1' },
  'captain-marvel-ms-marvel-reading-order': { sourcePositions: [19, 77], sourceContentSha256: '7997c83ef09d9f503afe933dbc146b5e64b6826d0a7048e9907a68c164303ba1' },
  'punisher-reading-order': { sourcePositions: [95], sourceContentSha256: '9fc9fda7924d7837bc1c300135b7dad3893b3714a3f5c7a576a3f18843516367' },
  'silver-surfer-reading-order': { sourcePositions: [102], sourceContentSha256: 'b9fbb29d0a7fbb0ec7ac59cbdfa90f090e16ab940e1571345f8ec1fec1b5cfef' },
  'venom-reading-order': { sourcePositions: [115], sourceContentSha256: '1678b4cbf69f9c97f05a6fcc85648bfc9e5ac98391b408cae462aaa23e5551b8' },
  'thor-reading-order': { sourcePositions: [113], sourceContentSha256: 'fae87087c8271c5f9356764b575fdd07ebc4fabafa7aaf1125d6228faac8b74c' },
  'scarlet-witch-reading-order': { sourcePositions: [98], sourceContentSha256: '8646874167ac4d06dbf74a332542b7ce9015e207eb4852dc590e99459339cf65' },
  'marvels-best-phoenix-comics': { sourcePositions: [91], sourceContentSha256: '0a18e6ef50af78738221621b494c66a472417ad582a6109133a86b3271806b2c' },
  'where-do-i-start-with-avengers-trade-collections': { sourcePositions: [8], sourceContentSha256: '2dac2ec563dc7c93c514b5906f49f6b0edd572e89dca3ee4b0c5a572c9178447' },
  'the-complete-x-men-reading-order-guide-modern-marvel-comics-era': { sourcePositions: [125], sourceContentSha256: '550e66d9cdc61e4b0e83d9654d6ab52acc8bd61b5b8b6c1d7986ca5366a7c593' },
};

async function buildReportForMapping(mappingPath, peerPaths = [], options = {}) {
  return buildCurrentReportForMapping(mappingPath, peerPaths, {
    ...options,
    excludedOrderIds: [
      'mcu-prep-thunderbolts', ...(options.excludedOrderIds ?? CBH_LATER_ORDER_IDS),
      'nova-reading-order',
      'ultimate-spider-man-reading-order',
      'nebula-reading-order',
      'doctor-octopus-otto-octavius-reading-order',
      'mephisto-reading-order',
      'best-ultron-reading-order', 'winter-soldier-bucky-barnes-reading-order',
      'donny-cates-marvel-universe-reading-order-2017',
      'falcon-sam-wilson-captain-america-reading-order', 'the-vision-reading-order', 'emma-frost-reading-order',
      'miles-morales-spider-man-reading-order',
      'spider-gwen-reading-order',
      'spider-man-2099-reading-order',
      'x-23-reading-order', 'ms-marvel-kamala-khan-reading-order', 'marvel-zombies-reading-order', 'marvels-infinity-saga-gauntlet-wars-crusade-reading-order',
      'the-complete-marvel-reading-order-guide-x-men-onslaught-reading-order',
      'iron-fist-reading-order',
      'mcu-prep-shang-chi-and-the-legend-of-the-ten-rings', 'mcu-prep-daredevil-born-again', 'mcu-prep-moon-knight',
      'mcu-prep-deadpool-and-wolverine',
      'spider-man-no-way-home-owner-selected',

      ironManCandidateId,
      modernXMenCandidateId,
      guardiansCandidateId,
      youngAvengersCandidateId, 'mcu-prep-eternals', 'mcu-prep-fantastic-four-first-steps', 'mcu-prep-spider-man-brand-new-day', 'mcu-prep-she-hulk', 'mcu-prep-ms-marvel', 'mcu-prep-captain-america-brave-new-world',
    ],
  });
}

async function buildCurrentReportForMapping(mappingPath, peerPaths = [], options = {}) {
  return buildRawReportForMapping(mappingPath, peerPaths, {
    ...options,
    excludedOrderIds: [...(options.excludedOrderIds ?? CBH_LATER_ORDER_IDS), hawkeyeLaterId, 'ms-marvel-kamala-khan-reading-order', 'ultimate-spider-man-reading-order', 'planet-hulk-reading-order-and-greg-pak-hulk-comics-guide', 'shang-chi-master-of-kung-fu-reading-order', 'the-complete-marvel-reading-order-guide-x-men-onslaught-reading-order', 'namor-sub-mariner-reading-order', 'iron-fist-reading-order', 'mcu-prep-shang-chi-and-the-legend-of-the-ten-rings', 'mcu-prep-thunderbolts', 'mcu-prep-daredevil-born-again', 'mcu-prep-moon-knight', 'mcu-prep-eternals', 'mcu-prep-fantastic-four-first-steps', 'mcu-prep-spider-man-brand-new-day', 'mcu-prep-she-hulk', 'mcu-prep-ms-marvel', 'mcu-prep-captain-america-brave-new-world', 'mcu-prep-deadpool-and-wolverine', 'spider-man-no-way-home-owner-selected'],
  });
}

function fieldsExcept(value, fields) {
  return Object.fromEntries(Object.entries(value).filter(([key]) => !fields.includes(key)));
}
function issueRange(series, year, from, to) {
  return Array.from({ length: to - from + 1 }, (_, index) => `${series}|${year}|${from + index}`);
}

const rocketSourceSequence = [
  'Tales to Astonish|1959|13',
  'Incredible Hulk|1962|271',
  ...issueRange('Rocket Raccoon', 1985, 1, 4),
  'Marvel Preview|1975|7',
  ...issueRange('Annihilators', 2010, 1, 4),
  ...issueRange('Annihilators: Earthfall', 2011, 1, 4),
  ...issueRange('Guardians of the Galaxy', 2008, 1, 25),
  ...issueRange('Rocket Raccoon', 2016, 1, 5),
  ...issueRange('Rocket', 2017, 1, 6),
  'Shuri|2018|3',
  ...issueRange('Avengers No Road Home', 2019, 1, 10),
  ...issueRange('Guardians of the Galaxy', 2019, 1, 12),
  'GUARDIANS OF THE GALAXY ANNUAL 1|2019|1',
];

const grootSourceSequence = [
  'Tales to Astonish|1959|13',
  'Incredible Hulk|1962|271',
  ...issueRange('Rocket Raccoon', 1985, 1, 4),
  'Marvel Preview|1975|7',
  ...issueRange('Annihilators', 2010, 1, 4),
  ...issueRange('Annihilators: Earthfall', 2011, 1, 4),
  ...issueRange('Guardians of the Galaxy', 2008, 1, 25),
  ...issueRange('Groot', 2015, 1, 6),
  ...issueRange('Rocket Raccoon', 2014, 1, 11),
  ...issueRange('Rocket Raccoon & Groot', 2016, 1, 10),
  ...issueRange('Annihilation: Conquest - Starlord', 2007, 1, 4),
  'Shuri|2018|3',
  ...issueRange('Groot', 2023, 1, 4),
];

const starLordSourceSequence = [
  'Marvel Preview|1975|4',
  'Marvel Preview|1975|11',
  'Marvel Preview|1975|14',
  'Marvel Preview|1975|15',
  'Marvel Preview|1975|18',
  'Marvel Comics Super Special|1977|10',
  'Marvel Spotlight|1979|6',
  'Marvel Spotlight|1979|7',
  'Marvel Premiere|1972|61',
  'Starlord|1996|1',
  'Starlord|1996|2',
  'Starlord|1996|3',
  'Guardians of the Galaxy|2008|1',
  'Guardians of the Galaxy|2008|2',
  'Guardians of the Galaxy|2008|3',
  'Guardians of the Galaxy|2008|4',
  'Guardians of the Galaxy|2008|5',
  'Guardians of the Galaxy|2008|6',
  'Guardians of the Galaxy|2008|7',
  'Guardians of the Galaxy|2008|8',
  'Guardians of the Galaxy|2008|9',
  'Guardians of the Galaxy|2008|10',
  'Guardians of the Galaxy|2008|11',
  'Guardians of the Galaxy|2008|12',
  'Guardians of the Galaxy|2008|13',
  'Guardians of the Galaxy|2008|14',
  'Guardians of the Galaxy|2008|15',
  'Guardians of the Galaxy|2008|16',
  'Guardians of the Galaxy|2008|17',
  'Guardians of the Galaxy|2008|18',
  'Guardians of the Galaxy|2008|19',
  'Guardians of the Galaxy|2008|20',
  'Guardians of the Galaxy|2008|21',
  'Guardians of the Galaxy|2008|22',
  'Guardians of the Galaxy|2008|23',
  'Guardians of the Galaxy|2008|24',
  'Guardians of the Galaxy|2008|25',
  'Legendary Star-Lord|2014|1',
  'Legendary Star-Lord|2014|2',
  'Legendary Star-Lord|2014|3',
  'Legendary Star-Lord|2014|4',
  'Legendary Star-Lord|2014|5',
  'Legendary Star-Lord|2014|6',
  'Legendary Star-Lord|2014|7',
  'Legendary Star-Lord|2014|8',
  'Legendary Star-Lord|2014|9',
  'Legendary Star-Lord|2014|10',
  'Star-Lord and Kitty Pryde|2015|1',
  'Star-Lord and Kitty Pryde|2015|2',
  'Star-Lord and Kitty Pryde|2015|3',
  'Star-Lord|2015|1',
  'Star-Lord|2015|2',
  'Star-Lord|2015|3',
  'Star-Lord|2015|4',
  'Star-Lord|2015|5',
  'Star-Lord|2015|6',
  'Star-Lord|2015|7',
  'Star-Lord|2015|8',
  'Star-Lord|2016|1',
  'Star-Lord|2016|2',
  'Star-Lord|2016|3',
  'Star-Lord|2016|4',
  'Star-Lord|2016|5',
  'Star-Lord|2016|6',
  'Free Comic Book Day|2017|1',
  'All-New Guardians of the Galaxy|2017|1',
  'All-New Guardians of the Galaxy|2017|2',
  'All-New Guardians of the Galaxy|2017|4',
  'All-New Guardians of the Galaxy|2017|6',
  'All-New Guardians of the Galaxy|2017|8',
  'All-New Guardians of the Galaxy|2017|10',
  'All-New Guardians of the Galaxy|2017|3',
  'All-New Guardians of the Galaxy|2017|5',
  'All-New Guardians of the Galaxy|2017|7',
  'All-New Guardians of the Galaxy|2017|9',
  'All-New Guardians of the Galaxy|2017|11',
  'All-New Guardians of the Galaxy|2017|12',
  'All-New Guardians of the Galaxy|2017|146',
  'All-New Guardians of the Galaxy|2017|147',
  'All-New Guardians of the Galaxy|2017|148',
  'All-New Guardians of the Galaxy|2017|149',
  'All-New Guardians of the Galaxy|2017|150',
  'The Mighty Captain Marvel|2017|125',
  'The Mighty Captain Marvel|2017|126',
  'The Mighty Captain Marvel|2017|127',
  'The Mighty Captain Marvel|2017|128',
  'The Mighty Captain Marvel|2017|129',
  'Old Man Quill|2019|1',
  'Old Man Quill|2019|2',
  'Old Man Quill|2019|3',
  'Old Man Quill|2019|4',
  'Old Man Quill|2019|5',
  'Old Man Quill|2019|6',
  'Old Man Quill|2019|7',
  'Old Man Quill|2019|8',
  'Old Man Quill|2019|9',
  'Old Man Quill|2019|10',
  'Old Man Quill|2019|11',
  'Old Man Quill|2019|12',
];

function assertRocketSourceBoundary(packet) {
  assert.equal(packet.rows.length, 75);
  assert.deepEqual(
    packet.rows.map((row) => (
      `${row.normalizedSeriesTitle}|${row.seriesYear}|${row.issueNumber}`
    )),
    rocketSourceSequence,
  );
}
function assertGrootSourceBoundary(packet) {
  assert.equal(
    packet.sourceIssueBearingBlocksSha256,
    '2f73854ba172a902a511cb2ae45ee4236bf81367166126667370c482c26478e3',
  );
  assert.equal(packet.sourceRetrievedAt, '2026-08-23');
  assert.equal(packet.sourceOccurrenceCount, 84);
  assert.equal(packet.repeatedSourceReferences.length, 8);
  assert.deepEqual(
    packet.repeatedSourceReferences.map(({ sourcePosition, canonicalRow }) => ({
      sourcePosition,
      canonicalRow,
    })),
    Array.from({ length: 8 }, (_, index) => ({
      sourcePosition: 72 + index,
      canonicalRow: 8 + index,
    })),
  );
  assert.equal(packet.excludedSourceReferences.some((entry) => /already represented/i.test(entry)), false);
  assert.equal(packet.rows.length, 76);
  assert.deepEqual(
    packet.rows.map((row) => (
      `${row.normalizedSeriesTitle}|${row.seriesYear}|${row.issueNumber}`
    )),
    grootSourceSequence,
  );
}

function assertStarLordSourceBoundary(packet) {
  assert.equal(
    packet.sourceIssueBearingBlocksSha256,
    '8e604a0e5f77a1d927be683aa5325da0ede70a658dacf9b7d0661f4213813aa8',
  );
  assert.equal(packet.sourceRetrievedAt, '2026-08-23');
  assert.equal(packet.rows.length, 99);
  assert.deepEqual(
    packet.rows.map((row) => (
      `${row.normalizedSeriesTitle}|${row.seriesYear}|${row.issueNumber}`
    )),
    starLordSourceSequence,
  );
}

const moonKnightExpectedBlockPositions = [
  11, 13, 15, 19, 22, 25, 28, 30, 33, 36, 41,
  45, 47, 49, 51, 53, 55, 58, 61,
  67, 69, 71,
  79, 81,
  87, 89, 91,
  97, 99, 101,
  104, 106, 108, 111, 114, 117,
  120, 124, 127, 128, 129, 131, 133, 135, 137, 139,
];

const moonKnightExpectedGroupHeadings = [
  'I) Moon Knight Origins & West Coast Avenger',
  'Modern Moon Knight Reborn (2000 to 2012)',
  'Moon Knight, Secret Avenger',
  'Brian Michael Bendis & Alex Maleev Moon Knight',
  'Marvel NOW! Moon Knight - The Warren Ellis Run (And More)',
  'All-New All-Different Moon Knight - The Jeff Lemire Run',
  'Marvel Legacy Moon Knight and Beyond!',
  'Latest Additions:',
];

const moonKnightExpectedCategoryCounts = {
  'provisional-canonical-candidate': 382,
  'true-repeat': 11,
  'unresolved-included-identity-gap': 0,
  'semantic-exclusion': 21,
};

const moonKnightExpectedRepeatPositions = [59, 60, 61, 62, 63, 64, 65, 66, 133, 134, 390];
const moonKnightExpectedGapPositions = [];
const moonKnightExpectedGapReferences = [];
const moonKnightExpectedNamedCandidateReferences = [
  'Spider-Man: Fear Itself (1992)',
  'Moon Knight: Silent Night One-Shot',
  "Devil's Reign: Moon Knight",
  'Ms. Marvel & Moon Knight',
  'Strange Academy: Moon Knight',
];
const moonKnightExpectedSemanticExclusionPositions = [
  11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 77, 114, 132,
  184, 185, 186, 187, 188, 190, 191, 192,
];
const moonKnightExpectedMoonKnightIssue1Identities = [
  '1980:provisional-canonical-candidate',
  '1985:provisional-canonical-candidate',
  '2006:provisional-canonical-candidate',
  '2011:provisional-canonical-candidate',
  '2014:provisional-canonical-candidate',
  '2016:provisional-canonical-candidate',
  '2021:provisional-canonical-candidate',
];

function assertMoonKnightSourceLedgerShape(ledger) {
  assert.equal(ledger.sourceUrl, 'https://www.comicbookherald.com/moon-knight-reading-order/');
  assert.equal(ledger.sourceRetrievedAt, '2026-08-23');
  assert.equal(ledger.sourceBoundary.status, 'exact-page-snapshot');
  assert.equal(ledger.sourceBoundary.pageTitle, 'Moon Knight Reading Order: Best Place to Start With Moon Knight Comics');
  assert.equal(ledger.sourceBoundary.issueBearingBlockCount, 43);
  assert.equal(
    ledger.sourceBoundary.issueBearingBlocksSha256,
    'c85140bb04c82f909b9f57f8f1be084604802f5b088012bf5cfa5632acd87fb1',
  );
  assert.equal(
    ledger.sourceBoundary.contentSha256,
    'db641106edefa8524664c9e980fffdd870a60c3fc49f7f7fc841aedff9f7fa20',
  );
  assert.equal(
    ledger.sourceBoundaryDigest,
    'ab1c62db1b4e809646c2bbb119b6c127322a329b8d4b6a287b7075a34938183b',
  );
  assert.equal(ledger.sourceBlockCount, ledger.sourceNodes.length);
  assert.equal(ledger.provenanceGroupCount, ledger.provenanceGroups.length);
  assert.equal(ledger.sourceOccurrenceCount, ledger.issueOccurrences.length);
  assert.equal(ledger.sourceBlockCount, 46);
  assert.equal(ledger.provenanceGroupCount, 8);
  assert.equal(ledger.sourceOccurrenceCount, 414);
  const derivedCategoryPositions = Object.fromEntries(
    ['provisional-canonical-candidate', 'true-repeat', 'unresolved-included-identity-gap', 'semantic-exclusion']
      .map((classification) => [
        classification,
        ledger.issueOccurrences
          .filter((occurrence) => occurrence.classification === classification)
          .map((occurrence) => occurrence.sourceOccurrencePosition),
      ]),
  );
  const derivedCategoryCounts = Object.fromEntries(
    Object.entries(derivedCategoryPositions).map(([classification, positions]) => [classification, positions.length]),
  );
  const derivedBlockPositions = [...new Set(ledger.issueOccurrences.map((occurrence) => occurrence.sourceBlockPosition))];
  const derivedGroupPositions = [...new Set(ledger.issueOccurrences.map((occurrence) => occurrence.sourceGroupPosition))];

  assert.deepEqual(ledger.categoryPositions, derivedCategoryPositions);
  assert.deepEqual(ledger.categoryCounts, derivedCategoryCounts);
  assert.deepEqual(ledger.sourceNodes.map((node) => node.sourceBlockPosition), derivedBlockPositions);
  assert.deepEqual(ledger.provenanceGroups.map((group) => group.sourceGroupPosition), derivedGroupPositions);
  assert.deepEqual(ledger.provenanceGroups.map((group) => group.heading), moonKnightExpectedGroupHeadings);
  assert.deepEqual(ledger.sourceNodes.map((node) => node.sourceBlockPosition), moonKnightExpectedBlockPositions);
  assert.deepEqual(ledger.categoryCounts, moonKnightExpectedCategoryCounts);
  assert.deepEqual(ledger.categoryPositions['true-repeat'], moonKnightExpectedRepeatPositions);
  assert.deepEqual(ledger.categoryPositions['unresolved-included-identity-gap'], moonKnightExpectedGapPositions);
  assert.deepEqual(ledger.categoryPositions['semantic-exclusion'], moonKnightExpectedSemanticExclusionPositions);
  assert.deepEqual(
    ledger.issueOccurrences.filter((occurrence) => occurrence.classification === 'unresolved-included-identity-gap')
      .map((occurrence) => occurrence.sourceIssueReference),
    moonKnightExpectedGapReferences,
  );
  assert.ok(ledger.issueOccurrences.every((occurrence) => typeof occurrence.sourceIssueReference === 'string' && occurrence.sourceIssueReference.trim().length > 0));
  assert.deepEqual(
    ledger.issueOccurrences.filter((occurrence) => occurrence.classification === 'provisional-canonical-candidate' && occurrence.issueNumber == null)
      .map((occurrence) => occurrence.sourceIssueReference),
    moonKnightExpectedNamedCandidateReferences,
  );
  assert.equal(ledger.issueOccurrences.length, 414);
  assert.deepEqual(
    ledger.issueOccurrences.map((occurrence) => occurrence.sourceOccurrencePosition),
    Array.from({ length: 414 }, (_, index) => index + 1),
  );
  assert.ok(ledger.issueOccurrences.every((occurrence, index) => occurrence.sourceOccurrencePosition === index + 1));
  assert.deepEqual(
    ledger.issueOccurrences.filter((occurrence) => occurrence.classification === 'true-repeat')
      .map((occurrence) => occurrence.sourceOccurrencePosition),
    moonKnightExpectedRepeatPositions,
  );
  assert.deepEqual(
    ledger.issueOccurrences.filter((occurrence) => occurrence.classification === 'unresolved-included-identity-gap')
      .map((occurrence) => occurrence.sourceOccurrencePosition),
    moonKnightExpectedGapPositions,
  );
  assert.deepEqual(
    ledger.issueOccurrences.filter((occurrence) => occurrence.classification === 'semantic-exclusion')
      .map((occurrence) => occurrence.sourceOccurrencePosition),
    moonKnightExpectedSemanticExclusionPositions,
  );

  const block11 = ledger.sourceNodes.find((node) => node.sourceBlockPosition === 11);
  const block19 = ledger.sourceNodes.find((node) => node.sourceBlockPosition === 19);
  const block25 = ledger.sourceNodes.find((node) => node.sourceBlockPosition === 25);
  const block28 = ledger.sourceNodes.find((node) => node.sourceBlockPosition === 28);
  const block30 = ledger.sourceNodes.find((node) => node.sourceBlockPosition === 30);
  const block33 = ledger.sourceNodes.find((node) => node.sourceBlockPosition === 33);
  const block51 = ledger.sourceNodes.find((node) => node.sourceBlockPosition === 51);
  const block124 = ledger.sourceNodes.find((node) => node.sourceBlockPosition === 124);
  const block128 = ledger.sourceNodes.find((node) => node.sourceBlockPosition === 128);
  const block129 = ledger.sourceNodes.find((node) => node.sourceBlockPosition === 129);
  const block137 = ledger.sourceNodes.find((node) => node.sourceBlockPosition === 137);
  const legacyMoonKnight = ledger.issueOccurrences.filter((occurrence) => (
    occurrence.normalizedSeriesTitle === 'Moon Knight'
    && Number(occurrence.issueNumber) >= 188
    && Number(occurrence.issueNumber) <= 198
  ));
  assert.equal(block11.occurrences.filter((occurrence) => occurrence.classification === 'semantic-exclusion').length, 10);
  assert.ok(block19.occurrences.slice(0, 8).every((occurrence) => occurrence.classification === 'true-repeat'));
  assert.equal(block19.occurrences.find((occurrence) => occurrence.sourceIssueReference === 'Marvel Super-Heroes #1').seriesYear, 1990);
  assert.equal(block19.occurrences.find((occurrence) => occurrence.sourceIssueReference === 'Marvel Super-Heroes #1').classification, 'semantic-exclusion');
  assert.equal(block25.occurrences.at(-1).sourceIssueReference, 'Marvel Graphic Novel #27');
  assert.equal(block25.occurrences.at(-1).classification, 'semantic-exclusion');
  assert.ok(block28.occurrences.at(-1).classification === 'semantic-exclusion');
  assert.equal(
    block28.text,
    'Collects: West Coast Avengers (1985) #38-46, Avengers West Coast (1989) #47-52, West Coast Avengers Annual (1986) #3, Avengers West Coast Annual (1989) #4, Material From Avengers Spotlight (1989) #23.',
  );
  assert.ok(block30.occurrences.slice(0, 2).every((occurrence) => occurrence.classification === 'true-repeat'));
  assert.equal(block30.occurrences.find((occurrence) => occurrence.issueNumber === '57').classification, 'provisional-canonical-candidate');
  assert.deepEqual(
    block30.occurrences
      .filter((occurrence) => occurrence.classification === 'semantic-exclusion')
      .map((occurrence) => occurrence.issueNumber),
    ['52', '53', '54', '55', '56', '58', '59', '60'],
  );
  assert.ok(block33.occurrences.at(-1).classification === 'provisional-canonical-candidate');
  assert.equal(block51.occurrences.length, 6);
  assert.ok(block51.occurrences.slice(0, -1).every((occurrence) => occurrence.classification === 'provisional-canonical-candidate'));
  assert.equal(block51.occurrences.at(-1).classification, 'provisional-canonical-candidate');
  assert.equal(block51.occurrences.at(-1).normalizedSeriesTitle, 'Moon Knight: Silent Knight');
  assert.equal(block51.occurrences.at(-1).seriesYear, 2008);
  assert.match(block51.occurrences.at(-1).note, /source calls it Silent Night/i);
  assert.equal(block124.occurrences.length, 7);
  assert.ok(block124.occurrences.slice(0, -1).every((occurrence) => occurrence.classification === 'provisional-canonical-candidate'));
  assert.equal(block124.occurrences.at(-1).classification, 'provisional-canonical-candidate');
  assert.equal(block128.occurrences[0].classification, 'provisional-canonical-candidate');
  assert.equal(block129.occurrences[0].classification, 'true-repeat');
  assert.equal(block129.occurrences[0].repeatOf, 384);
  assert.equal(block137.occurrences[0].classification, 'provisional-canonical-candidate');
  assert.equal(legacyMoonKnight.length, 11);
  assert.ok(legacyMoonKnight.every((occurrence) => occurrence.seriesYear === 2016));

  assert.deepEqual(
    ledger.issueOccurrences
      .filter((occurrence) => occurrence.normalizedSeriesTitle === 'Moon Knight' && occurrence.issueNumber === '1')
      .map((occurrence) => `${occurrence.seriesYear}:${occurrence.classification}`),
    moonKnightExpectedMoonKnightIssue1Identities,
  );
  assert.equal(
    ledger.issueOccurrences.filter((occurrence) => occurrence.sourceIssueReference === "Devil's Reign: Moon Knight").length,
    2,
  );
  assert.ok(
    ledger.issueOccurrences
      .filter((occurrence) => occurrence.sourceIssueReference === "Devil's Reign: Moon Knight")
      .map((occurrence) => occurrence.classification),
    ['provisional-canonical-candidate', 'true-repeat'],
  );
}

async function readJson(relativePath) {
  return JSON.parse(await readFile(path.join(root, relativePath), 'utf8'));
}

function exclusionsForReviewedReport(manifest, report, candidateId, peerIds = []) {
  const included = new Set([
    candidateId,
    ...peerIds,
    ...report.comparisons.map(({ orderId }) => orderId),
  ]);
  return manifest.lists.map(({ id }) => id).filter((id) => !included.has(id));
}

async function libraryDigestForScope(manifest, excludedIds, librarySnapshot = null) {
  const snapshot = librarySnapshot ?? await loadHistoricalReadingChoiceLibrary();
  const sourceManifest = snapshot.manifest;
  const excluded = new Set([...excludedIds, guardiansCandidateId, 'adam-warlock-reading-order', 'mephisto-reading-order', 'miles-morales-spider-man-reading-order', 'spider-gwen-reading-order', 'best-ultron-reading-order', 'winter-soldier-bucky-barnes-reading-order', 'spider-man-2099-reading-order', 'donny-cates-marvel-universe-reading-order-2017', 'falcon-sam-wilson-captain-america-reading-order', 'the-vision-reading-order', 'emma-frost-reading-order', 'doctor-octopus-otto-octavius-reading-order', 'shadow-king-reading-order', 'thunderbolts-reading-order', 'nebula-reading-order', 'hope-summers-reading-order', 'x-23-reading-order', 'marvel-zombies-reading-order', 'hawkeye-reading-order', 'silk-cindy-moon-reading-order', 'marvels-infinity-saga-gauntlet-wars-crusade-reading-order']);
  excluded.add('the-complete-marvel-reading-order-guide-x-men-onslaught-reading-order');
  excluded.add('ms-marvel-kamala-khan-reading-order');
  excluded.add('nova-reading-order');
  excluded.add('ultimate-spider-man-reading-order');
  excluded.add('planet-hulk-reading-order-and-greg-pak-hulk-comics-guide');
  excluded.add('shang-chi-master-of-kung-fu-reading-order');
  excluded.add('the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order');
  excluded.add('namor-sub-mariner-reading-order');
  excluded.add('iron-fist-reading-order');
  excluded.add('mcu-prep-shang-chi-and-the-legend-of-the-ten-rings');
  excluded.add('mcu-prep-daredevil-born-again'); excluded.add('mcu-prep-moon-knight');
  excluded.add('mcu-prep-deadpool-and-wolverine');
  excluded.add('spider-man-no-way-home-owner-selected');
  excluded.add('mcu-prep-thunderbolts');
  excluded.add('mcu-prep-eternals'); excluded.add('mcu-prep-fantastic-four-first-steps'); excluded.add('mcu-prep-spider-man-brand-new-day'); excluded.add('mcu-prep-she-hulk'); excluded.add('mcu-prep-ms-marvel'); excluded.add('mcu-prep-captain-america-brave-new-world');
  const lists = sourceManifest.lists.filter((entry) => !excluded.has(entry.id));
  const paths = (sourceManifest.paths ?? []).filter((entry) => (
    !excluded.has(entry.id)
    && !entry.steps?.some((step) => excluded.has(step))
  ));
  const orderIssueIds = await Promise.all(lists.map(async (entry) => {
    const payload = JSON.parse(await readFile(path.join(snapshot.payloadDir, entry.out || `${entry.id}.json`), 'utf8'));
    return {
      id: entry.id,
      issueIds: issueIdsFromValue(payload),
    };
  }));
  return libraryDigestFor({ ...sourceManifest, lists, paths }, orderIssueIds);
}

async function historicalReportLibraryDigest(manifest, excludedIds, librarySnapshot) {
  return libraryDigestForScope(manifest, [
    ...excludedIds,
    'marvel-2099',
    'loki-reading-order',
    'silver-surfer-reading-order',
    ironManCandidateId,
    modernXMenCandidateId,
    moonKnightCandidateId,
    'the-defenders-reading-order',
    xForceCandidateId,
    'nick-fury-reading-order',
    inhumansCandidateId,
    runawaysCandidateId,
    youngAvengersCandidateId,
    runawaysCandidateId,
    'adam-warlock-reading-order',
    'shadow-king-reading-order',
    'thunderbolts-reading-order', 'hope-summers-reading-order',
    'x-23-reading-order', 'marvel-zombies-reading-order', 'silk-cindy-moon-reading-order', 'marvels-infinity-saga-gauntlet-wars-crusade-reading-order',
    'shang-chi-master-of-kung-fu-reading-order',
    'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order',
  ], librarySnapshot);
}

test('Agatha historical replay helper reproduces the saved Punisher report digest against the live current library', async () => {
  const report = await readJson('scripts/data/cbh-overlaps/punisher-reading-order.json');
  const manifest = await readJson('src/data/curated-lists.json');
  const historicalLibrary = await historicalAgathaLibrarySnapshot();
  const live = await buildReportForMapping(
    path.join(root, 'scripts', 'data', 'cbh-mappings', 'punisher-reading-order.json'),
    [],
    {
      excludedOrderIds: [
        'mcu-prep-thunderbolts', magnetoCandidateId,
        'loki-reading-order',
        'silver-surfer-reading-order',
        moonKnightCandidateId,
        'the-defenders-reading-order',
        xForceCandidateId,
        'nick-fury-reading-order',
        inhumansCandidateId,
        'marvel-2099',
        runawaysCandidateId,
        'adam-warlock-reading-order',
        'shadow-king-reading-order',
        'thunderbolts-reading-order', 'hope-summers-reading-order',
        'x-23-reading-order', 'marvel-zombies-reading-order', 'silk-cindy-moon-reading-order', 'marvels-infinity-saga-gauntlet-wars-crusade-reading-order',
        'shang-chi-master-of-kung-fu-reading-order',
        'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order', 'mcu-prep-shang-chi-and-the-legend-of-the-ten-rings', 'mcu-prep-eternals', 'mcu-prep-fantastic-four-first-steps', 'mcu-prep-spider-man-brand-new-day', 'mcu-prep-she-hulk', 'mcu-prep-ms-marvel', 'mcu-prep-captain-america-brave-new-world',
      ],
    },
  );
  const replay = await buildReportForMapping(
    path.join(root, 'scripts', 'data', 'cbh-mappings', 'punisher-reading-order.json'),
    [],
    {
      ...historicalLibrary,
      excludedOrderIds: [
        'mcu-prep-thunderbolts', magnetoCandidateId,
        'loki-reading-order',
        'silver-surfer-reading-order',
        moonKnightCandidateId,
        'the-defenders-reading-order',
        xForceCandidateId,
        'nick-fury-reading-order',
        inhumansCandidateId,
        'marvel-2099',
        runawaysCandidateId,
        'adam-warlock-reading-order',
        'shadow-king-reading-order',
        'thunderbolts-reading-order', 'hope-summers-reading-order',
        'x-23-reading-order', 'marvel-zombies-reading-order', 'silk-cindy-moon-reading-order', 'marvels-infinity-saga-gauntlet-wars-crusade-reading-order',
        'shang-chi-master-of-kung-fu-reading-order',
        'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order', 'mcu-prep-shang-chi-and-the-legend-of-the-ten-rings', 'mcu-prep-eternals', 'mcu-prep-fantastic-four-first-steps', 'mcu-prep-spider-man-brand-new-day', 'mcu-prep-she-hulk', 'mcu-prep-ms-marvel', 'mcu-prep-captain-america-brave-new-world',
      ],
    },
  );

  assert.notEqual(live.libraryDigest, report.libraryDigest);
  assert.equal(replay.libraryDigest, report.libraryDigest);
  assert.equal(replay.reportDigest, report.reportDigest);
  assert.deepEqual(replay.comparisons, report.comparisons);
  assert.equal(historicalLibrary.fixture.sourceCommit, 'b174688c53b9f129aafc40d5763b939430a279e3');
  assert.equal(manifest.lists.find((entry) => entry.id === 'agatha-harkness-reading-order').expect, 114);
});

test('spotlight taxonomy does not rewrite frozen issue-library evidence', () => {
  const manifest = {
    version: 1,
    lists: [{
      id: 'example-character',
      type: 'character-run',
      title: 'Example Character',
    }],
  };
  const classified = {
    ...manifest,
    lists: manifest.lists.map((entry) => ({ ...entry, spotlightKind: 'best-of' })),
  };
  const issueIds = [{ id: 'example-character', issueIds: ['1', '2'] }];

  assert.equal(libraryDigestFor(classified, issueIds), libraryDigestFor(manifest, issueIds));
  const discoveryManifest = {
    lists: [
      { id: 'ordinary', name: 'Ordinary', type: 'event', depth: 'complete',
        sourceFile: 'ordinary.md', sourceOrigin: 'Repository', out: 'ordinary.json' },
      { id: 'parent', name: 'Parent', type: 'event', depth: 'complete',
        sourceFile: 'parent.md', sourceOrigin: 'Repository', out: 'parent.json',
        partitionFile: 'parent-parts.json', catalog: false },
    ],
    paths: [{ id: 'journey', steps: ['ordinary', 'parent'] }],
  };
  const vectors = [
    { id: 'ordinary', issueIds: ['1', '2'] },
    { id: 'parent', issueIds: ['3', '4'] },
  ];
  const baseline = libraryDigestFor(discoveryManifest, vectors);
  const selected = structuredClone(discoveryManifest);
  selected.lists[0].storylines = true;
  selected.lists[0].universeIds = ['marvel-zombies'];
  selected.lists[0].universeScopes = {
    'marvel-zombies': { kind: 'related-realities', note: 'Includes related realities.' },
  };
  selected.lists[1].storylinesChildren = ['parent-02'];
  selected.lists[1].chapterTags = { 'parent-02': { storyTypes: ['war'], tones: ['dark'] } };
  assert.equal(libraryDigestFor(selected, vectors), baseline,
    'valid ordinary and partition-child discovery selectors must not redefine the issue library');
  for (const [field, value] of [
    ['id', 'changed'], ['name', 'Changed'], ['sourceFile', 'changed.md'],
    ['sourceOrigin', 'Changed source'], ['out', 'changed.json'],
    ['unknownDiscoveryField', true], ['nested', { storylines: true }],
    ['nestedUniverse', { universeIds: ['marvel-zombies'] }],
  ]) {
    const changed = structuredClone(discoveryManifest);
    changed.lists[0][field] = value;
    assert.notEqual(libraryDigestFor(changed, vectors), baseline, `${field} remains digest-bound`);
  }
  for (const changed of [
    { ...discoveryManifest, lists: discoveryManifest.lists.slice(1) },
    { ...discoveryManifest, lists: [...discoveryManifest.lists].reverse() },
    { ...discoveryManifest, paths: [{ id: 'journey', steps: ['parent', 'ordinary'] }] },
    { ...discoveryManifest, storylines: true },
    { ...discoveryManifest, metadata: { storylinesChildren: ['parent-02'] } },
  ]) assert.notEqual(libraryDigestFor(changed, vectors), baseline);
  assert.notEqual(libraryDigestFor(discoveryManifest, [...vectors].reverse()), baseline);
  assert.notEqual(libraryDigestFor(discoveryManifest, [
    vectors[0], { ...vectors[1], issueIds: ['4', '3'] },
  ]), baseline);
  assert.notEqual(libraryDigestFor(discoveryManifest, [
    vectors[0], { ...vectors[1], issueIds: ['3', '5'] },
  ]), baseline);
  assert.notEqual(
    libraryDigestFor({
      ...manifest,
      lists: manifest.lists.map((entry) => ({ ...entry, title: 'Changed Character' })),
    }, issueIds),
    libraryDigestFor(manifest, issueIds),
  );
});

test('universe discovery is excluded from frozen manifest comparisons', () => {
  const entry = {
    id: 'example',
    name: 'Example',
    universeIds: ['marvel-zombies'],
    universeScopes: {
      'marvel-zombies': { kind: 'related-realities', note: 'Includes related realities.' },
    },
  };

  assert.deepEqual(withoutDiscoveryTags(entry), { id: 'example', name: 'Example' });
});

test('universe discovery survives approved guide regeneration', () => {
  const published = {
    id: 'example',
    universeIds: ['marvel-zombies'],
    universeScopes: {
      'marvel-zombies': { kind: 'related-realities', note: 'Includes related realities.' },
    },
    name: 'Before',
  };

  assert.deepEqual(withPublishedDiscoveryTags({ id: 'example', name: 'After' }, published), {
    ...published,
    name: 'After',
  });
  assert.deepEqual(withPublishedDiscoveryTags({ id: 'example' }, { id: 'example' }), { id: 'example' });
});

test('Abomination preserves the unresolved Hulk annual and selects the exact 1981 Ghost Rider issue', async () => {
  const [packet, mapping] = await Promise.all([
    readJson('scripts/data/cbh-packets/abomination-reading-order.json'),
    readJson('scripts/data/cbh-mappings/abomination-reading-order.json'),
  ]);

  for (const evidence of [packet, mapping]) {
    const hulkAnnual = evidence.rows.find((row) => row.sourcePosition === 88);
    const ghostRider = evidence.rows.find((row) => row.sourcePosition === 90);
    assert.deepEqual(
      {
        selectedIssueId: hulkAnnual?.selectedIssueId,
        seriesId: hulkAnnual?.seriesId,
        seriesYear: hulkAnnual?.seriesYear,
      },
      { selectedIssueId: 16874, seriesId: 2983, seriesYear: 1976 },
    );
    assert.deepEqual(
      {
        selectedIssueId: ghostRider?.selectedIssueId,
        seriesId: ghostRider?.seriesId,
        seriesYear: ghostRider?.seriesYear,
      },
      { selectedIssueId: 8768, seriesId: 2013, seriesYear: 1973 },
    );
  }
});

test('the character inventory preserves every central disposition, ships 76 character runs, two creators and two era guides, and records five approved reuses', async () => {

  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  assert.doesNotThrow(() => validateInventoryState(inventory));
  assert.equal(inventory.length, 147);
  assert.equal(new Set(inventory.map((record) => record.id)).size, 147);
  assert.equal(new Set(inventory.map((record) => record.url)).size, 147);

  const dispositionCounts = inventory.reduce((counts, record) => {
    counts[record.centralDisposition] = (counts[record.centralDisposition] ?? 0) + 1;
    return counts;
  }, {});
  assert.equal(dispositionCounts.deferred, 55);
  assert.equal(dispositionCounts.excluded, 6);
  assert.equal(dispositionCounts.blocked ?? 0, 0);
  assert.equal(dispositionCounts['pilot-approved'], 81);

  assert.equal(dispositionCounts['reuse-existing'], 5);

  const shipped = inventory.filter((record) => record.deliveryStatus === 'shipped');
  assert.deepEqual(shipped.reduce((counts, record) => ({
    ...counts, [record.guideType]: (counts[record.guideType] ?? 0) + 1,
  }), {}), { 'character-run': 76, 'creator-run': 2, era: 2, event: 1 });
  assert.deepEqual(shipped.map((record) => record.id), [
    abominationCandidateId,
    'adam-warlock-reading-order',
    'agatha-harkness-reading-order',
    'agents-of-atlas-reading-order',
    'amazing-spider-man-reading-order-modern-marvel-era',
    'ant-man-reading-order',
    'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order',
    blackPantherCandidateId,
    'black-widow-reading-order',
    'captain-america-reading-order-modern-marvel-era',
    captainMarvelCandidateId,
    'daredevil-reading-order',
    'deadpool-reading-order',
    'the-defenders-reading-order',
    'doctor-strange-reading-order',
    'donny-cates-marvel-universe-reading-order-2017',
    'emma-frost-reading-order',
    'falcon-sam-wilson-captain-america-reading-order',
    'fantastic-four-reading-order',
    grootCandidateId,
    guardiansCandidateId,
    hawkeyeLaterId,
    'hope-summers-reading-order',
    hulkCandidateId,
    'marvels-infinity-saga-gauntlet-wars-crusade-reading-order',
    inhumansCandidateId,
    'iron-fist-reading-order',
    ironManCandidateId,
    'loki-reading-order',
    magnetoCandidateId,
    'the-maker-reading-order',
    'marvel-zombies-reading-order',
    'mephisto-reading-order',
    moonKnightCandidateId,
    'ms-marvel-kamala-khan-reading-order',
    'namor-sub-mariner-reading-order',
    'nebula-reading-order',
    'omnibussin-nick-fury-from-war-world-ii-to-s-h-i-e-l-d',
    'nova-reading-order',
    'phalanx-reading-order',
    'planet-hulk-reading-order-and-greg-pak-hulk-comics-guide',
    'professor-x-reading-order',
    'punisher-reading-order',
    'rocket-raccoon-reading-order',
    'runaways-reading-order',
    'shadow-king-reading-order',
    'shang-chi-master-of-kung-fu-reading-order',
    'silver-surfer-reading-order',
    'spider-gwen-reading-order',
    'spider-man-2099-reading-order',
    starLordInventoryId,
    'the-complete-thanos-reading-order-guide',
    'ultimate-spider-man-reading-order',
    venomCandidateId,
    'the-vision-reading-order',
    'best-ultron-reading-order',
    'white-tiger-ava-ayala',
    'winter-soldier-bucky-barnes-reading-order', 'wolverine-reading-order',
    xForceCandidateId,
    'x-23-reading-order',
    'the-complete-marvel-reading-order-guide-x-men-onslaught-reading-order',
    youngAvengersCandidateId,
    'miles-morales-spider-man-reading-order',
    'doctor-octopus-otto-octavius-reading-order',
    'thunderbolts-reading-order',
    'silk-cindy-moon-reading-order',
    'the-best-5-modern-blade-comics', 'the-best-carnage-comics-of-all-time',
    'the-greatest-daredevil-stories-of-all-time', 'the-best-ghost-rider-comics',
    'best-5-hawkeye-marvel-comics-graphic-novels', 'all-smash-no-pass-the-best-hulk-comics-of-all-time',
    'the-best-kang-the-conqueror-comics-of-all-time', 'the-best-loki-comics',
    'the-best-magneto-stories-of-all-time', 'the-best-moon-knight-comics-of-all-time',
    'spider-man-history-6-significant-sinister-six-squads', 'the-best-venom-comics', 'best-wolverine-comics',
    'miracleman-marvelman-comics-reading-order',
  ]);
  assert.equal(shipped.find((record) => record.id === 'marvel-zombies-reading-order').guideType, 'era');
  const ready = inventory.find((record) => record.id === 'black-panther-reading-order');
  assert.equal(ready?.centralDisposition, 'pilot-approved');
  assert.equal(ready?.deliveryStatus, 'shipped');
  const punisher = inventory.find((record) => record.id === 'punisher-reading-order');
  assert.equal(punisher?.centralDisposition, 'pilot-approved');
  assert.equal(punisher?.deliveryStatus, 'shipped');
  const venom = inventory.find((record) => record.id === venomCandidateId);
  assert.equal(venom?.centralDisposition, 'pilot-approved');
  assert.equal(venom?.deliveryStatus, 'shipped');
  const magneto = inventory.find((record) => record.id === magnetoCandidateId);
  assert.equal(magneto?.centralDisposition, 'pilot-approved');
  assert.equal(magneto?.deliveryStatus, 'shipped');
  const silverSurfer = inventory.find((record) => record.id === 'silver-surfer-reading-order');
  assert.equal(silverSurfer?.centralDisposition, 'pilot-approved');
  assert.equal(silverSurfer?.deliveryStatus, 'shipped');
  const inhumans = inventory.find((record) => record.id === inhumansCandidateId);
  assert.equal(inhumans?.centralDisposition, 'pilot-approved');
  assert.equal(inhumans?.deliveryStatus, 'shipped');
  assert.deepEqual(inhumans?.catalogIds, [inhumansCandidateId]);
  assert.equal(inhumans?.overlapIds.length, 13);
  const youngAvengers = inventory.find((record) => record.id === youngAvengersCandidateId);
  assert.equal(youngAvengers?.centralDisposition, 'pilot-approved');
  assert.equal(youngAvengers?.deliveryStatus, 'shipped');
  assert.deepEqual(youngAvengers?.catalogIds, [youngAvengersCandidateId]);
  const runaways = inventory.find((record) => record.id === 'runaways-reading-order');
  assert.equal(runaways?.centralDisposition, 'pilot-approved');
  assert.equal(runaways?.deliveryStatus, 'shipped');
  assert.deepEqual(runaways?.catalogIds, ['runaways-reading-order']);
  const shippedById = new Map(shipped.map((record) => [record.id, record]));
  assert.deepEqual(shippedById.get('the-defenders-reading-order').catalogIds, [
    'the-defenders-reading-order',
  ]);
  assert.equal(shippedById.get('the-defenders-reading-order').overlapIds.length, 20);
  assert.deepEqual(shippedById.get(moonKnightCandidateId).catalogIds, [moonKnightCandidateId]);
  // The Emperor Doom review renewed Moon Knight against the whole current library: 42 partial and
  // two existing-subset relationships.
  assert.equal(shippedById.get(moonKnightCandidateId).overlapIds.length, 44);
  assert.deepEqual(shippedById.get('daredevil-reading-order').catalogIds, ['daredevil-reading-order']);
  assert.deepEqual(shippedById.get(abominationCandidateId).catalogIds, [abominationCandidateId]);
  assert.deepEqual(shippedById.get(abominationCandidateId).overlapIds, [
    'atlantis-attacks',
    'essential-avengers',
    'maximum-security',
    'silver-surfer-reading-order',
  ]);
  assert.deepEqual(
    shippedById.get('amazing-spider-man-reading-order-modern-marvel-era').catalogIds,
    ['amazing-spider-man-reading-order-modern-marvel-era'],
  );
  assert.deepEqual(
    shippedById.get('amazing-spider-man-reading-order-modern-marvel-era').overlapIds,
    [
      'spider-man-best-of', 'hickman-full', 'spider-man-no-way-home', 'spider-verse',
      'original-clone-saga', 'spider-geddon', 'dark-web', 'spider-man-identity-crisis',
      'civil-war', 'civil-war-essential', 'kravens-last-hunt', 'civil-war-avengers',
      'doctor-doom-primer', 'inferno', 'war-of-the-realms', 'house-of-m', 'secret-war',
      'damnation', 'secret-wars-ii', 'maximum-security', 'absolute-carnage',
      'white-tiger-ava-ayala', 'the-night-gwen-stacy-died', 'monsters-unleashed',
      'new-ultimate-universe', 'new-ultimate-universe-trades', 'judgment-day',
      'xmen-claremont-complete', 'eighth-day', 'evolutionary-war', 'atlantis-attacks',
      'heroic-age-avengers',
    ],
  );
  assert.deepEqual(shippedById.get('phalanx-reading-order').catalogIds, ['phalanx-reading-order']);
  assert.deepEqual(
    shippedById.get('phalanx-reading-order').overlapIds,
    ['xmen-claremont', 'xmen-claremont-complete'],
  );
  assert.deepEqual(shippedById.get(grootCandidateId).catalogIds, [grootCandidateId]);
  assert.deepEqual(shippedById.get(grootCandidateId).overlapIds, [
    'annihilation-conquest',
    cosmicCandidateId,
    starLordCandidateId,
    'war-of-kings',
  ]);
  assert.deepEqual(shippedById.get(starLordInventoryId).catalogIds, [starLordCandidateId]);
  assert.deepEqual(shippedById.get(starLordInventoryId).overlapIds, [
    cosmicCandidateId,
    grootCandidateId,
    'infinity-countdown-wars',
    'war-of-kings',
  ]);
  const reusedById = new Map(
    inventory
      .filter((record) => record.centralDisposition === 'reuse-existing')
      .map((record) => [record.id, record]),
  );
  assert.deepEqual(
    reusedById.get('marvels-best-phoenix-comics').catalogIds,
    ['marvels-best-phoenix-comics'],
  );
  assert.deepEqual(reusedById.get('marvels-best-phoenix-comics').overlapIds, ['thanos-reading-order']);
  assert.deepEqual(shippedById.get(cosmicCandidateId).catalogIds, [cosmicCandidateId]);
  assert.deepEqual(shippedById.get(cosmicCandidateId).overlapIds, [
    'groot-reading-order',
    'marvel-fresh-start-avengers',
    'scarlet-witch-best-of',
    'star-lord-reading-order',
    'thanos-reading-order',
    'war-of-kings',
  ]);
  assert.deepEqual(shippedById.get(candidateId).catalogIds, [candidateId]);
  assert.deepEqual(shippedById.get(candidateId).overlapIds, [
    'all-new-all-different-avengers',
    'axis',
    'hickman-full',
    'x-men-regenesis',
  ]);
});

test('Adam Warlock publishes the settled source with one exact resolution and three exclusions', async () => {
  const id = 'adam-warlock-reading-order';
  const [
    inventory,
    manifest,
    catalog,
    packet,
    mapping,
    report,
    payload,
    markdown,
  ] = await Promise.all([
    readJson('scripts/data/cbh-character-inventory.json'),
    readJson('src/data/curated-lists.json'),
    readJson('src/data/catalog.json'),
    readJson(`scripts/data/cbh-packets/${id}.json`),
    readJson(`scripts/data/cbh-mappings/${id}.json`),
    readJson(`scripts/data/cbh-overlaps/${id}.json`),
    readJson(`src/data/adam_warlock_reading_order.json`),
    readFile(`src/data/orders/${id}.md`, 'utf8'),
  ]);
  const inventoryRecord = inventory.find((entry) => entry.id === id);
  const manifestRecord = manifest.lists.find((entry) => entry.id === id);
  const catalogRecord = catalog.lists.find((entry) => entry.id === id);
  const currentReport = await buildCurrentReportForMapping(
    path.join(root, 'scripts', 'data', 'cbh-mappings', `${id}.json`),
    [],
    { excludedOrderIds: ['mcu-prep-shang-chi-and-the-legend-of-the-ten-rings', 'mcu-prep-thunderbolts', 'mephisto-reading-order', 'miles-morales-spider-man-reading-order', 'spider-gwen-reading-order', 'best-ultron-reading-order', 'winter-soldier-bucky-barnes-reading-order', 'spider-man-2099-reading-order', 'donny-cates-marvel-universe-reading-order-2017', 'falcon-sam-wilson-captain-america-reading-order', 'the-vision-reading-order', 'emma-frost-reading-order', 'doctor-octopus-otto-octavius-reading-order', 'shadow-king-reading-order', 'thunderbolts-reading-order', 'nebula-reading-order', 'hope-summers-reading-order', 'x-23-reading-order', 'marvel-zombies-reading-order', 'silk-cindy-moon-reading-order', 'marvels-infinity-saga-gauntlet-wars-crusade-reading-order', 'nova-reading-order', 'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order', 'the-complete-marvel-reading-order-guide-x-men-onslaught-reading-order', 'mcu-prep-eternals', 'mcu-prep-fantastic-four-first-steps', 'mcu-prep-spider-man-brand-new-day', 'mcu-prep-she-hulk', 'mcu-prep-ms-marvel', 'mcu-prep-captain-america-brave-new-world'] },
  );
  const expectedOrderIds = historicalReadingChoiceManifest(manifest).lists
    .filter((entry) => entry.id !== id && entry.id !== hawkeyeLaterId
      && entry.id !== 'the-complete-marvel-reading-order-guide-x-men-onslaught-reading-order'
      && entry.id !== 'mephisto-reading-order'
      && entry.id !== 'miles-morales-spider-man-reading-order'
      && entry.id !== 'spider-gwen-reading-order'
      && !['best-ultron-reading-order', 'winter-soldier-bucky-barnes-reading-order', 'donny-cates-marvel-universe-reading-order-2017', 'falcon-sam-wilson-captain-america-reading-order', 'the-vision-reading-order', 'emma-frost-reading-order', 'doctor-octopus-otto-octavius-reading-order', 'shadow-king-reading-order', 'thunderbolts-reading-order', 'nebula-reading-order', 'hope-summers-reading-order', 'x-23-reading-order', 'marvel-zombies-reading-order', 'silk-cindy-moon-reading-order', 'marvels-infinity-saga-gauntlet-wars-crusade-reading-order'].includes(entry.id)
      && entry.id !== 'spider-man-2099-reading-order')
    .map((entry) => entry.id)
    .filter((id) => id !== 'ms-marvel-kamala-khan-reading-order' && id !== 'nova-reading-order'
      && id !== 'ultimate-spider-man-reading-order'
      && id !== 'planet-hulk-reading-order-and-greg-pak-hulk-comics-guide'
      && id !== 'shang-chi-master-of-kung-fu-reading-order' && id !== 'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order' && id !== 'namor-sub-mariner-reading-order' && id !== 'iron-fist-reading-order' && id !== 'mcu-prep-shang-chi-and-the-legend-of-the-ten-rings' && id !== 'mcu-prep-daredevil-born-again' && id !== 'mcu-prep-moon-knight' && id !== 'mcu-prep-thunderbolts' && id !== 'mcu-prep-eternals' && id !== 'mcu-prep-fantastic-four-first-steps' && id !== 'mcu-prep-spider-man-brand-new-day' && id !== 'mcu-prep-she-hulk' && id !== 'mcu-prep-ms-marvel' && id !== 'mcu-prep-captain-america-brave-new-world' && id !== 'mcu-prep-deadpool-and-wolverine' && id !== 'spider-man-no-way-home-owner-selected');

  assert.doesNotThrow(() => validateFrozenPacket(packet));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  assert.equal(packet.packetDigest, packetDigestFor(packet));
  assert.equal(packet.sourceOccurrenceCount, 253);
  assert.equal(packet.rows.length, 225);
  assert.equal(packet.sourceGaps, undefined);
  assert.equal(packet.repeatedSourceReferences.length, 25);
  assert.equal(packet.excludedSourceReferences.length, 4);
  assert.deepEqual(packet.excludedSourceRows.map((row) => row.sourcePosition), [89, 119, 120]);
  assert.ok(packet.excludedSourceRows.every(
    (row) => row.decisionScope === 'Owner-authorized Marvel Unlimited exclusion',
  ));
  assert.deepEqual(
    packet.sourceGapResolutions.map((resolution) => [
      resolution.sourcePosition,
      resolution.resolutionKind,
    ]),
    [
      [89, 'source-exclusion'],
      [119, 'source-exclusion'],
      [120, 'source-exclusion'],
      [168, 'exact-issue'],
    ],
  );
  assert.ok(packet.sourceGapResolutions.every((resolution) => (
    resolution.evidenceSources.some((source) => source.url.endsWith('/issues/400'))
  )));
  assert.equal(packet.sourceGapResolutions.at(-1).selectedIssueId, 23490);
  assert.deepEqual(
    packet.repeatedSourceReferences.map((entry) => entry.sourcePosition),
    [75, 82, ...Array.from({ length: 22 }, (_, index) => index + 137), 172],
  );
  assert.deepEqual(sourcePositionsForPacket(packet), mapping.rows.map((row) => row.sourcePosition));
  assert.deepEqual(mapping.sourceGaps, packet.sourceGaps);
  assert.deepEqual(mapping.excludedSourceRows, packet.excludedSourceRows);
  assert.deepEqual(mapping.sourceGapResolutions, packet.sourceGapResolutions);
  assert.deepEqual(mapping.repeatedSourceReferences, packet.repeatedSourceReferences);
  assert.equal(new Set(mapping.rows.map((row) => row.selectedIssueId)).size, 225);
  assert.ok(mapping.rows.every((row) => row.resolutionStatus === 'exact'));
  const resolved = mapping.rows.find((row) => row.sourcePosition === 168);
  assert.deepEqual(
    {
      issueId: resolved.selectedIssueId,
      seriesId: resolved.seriesId,
      number: resolved.issueNumber,
      title: resolved.resolvedIssueTitle,
      url: resolved.marvelIssueUrl,
    },
    {
      issueId: 23490,
      seriesId: 6686,
      number: '8',
      title: 'Warlock Chronicles (1993) #8',
      url: 'https://www.marvel.com/comics/issue/23490/warlock_chronicles_1993_8',
    },
  );
  assert.deepEqual(currentReport.comparisons, report.comparisons);
  assert.equal(report.comparisonCount, 173);
  assert.equal(report.comparisons.filter((entry) => entry.relationship === 'partial').length, 20);
  assert.equal(report.comparisons.filter((entry) => entry.relationship === 'none').length, 153);
  assert.equal(report.comparisons.some((entry) => (
    ['exact', 'candidate-subset', 'existing-subset'].includes(entry.relationship)
  )), false);
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: report.libraryDigest,
    expectedOrderIds,
  }));

  assert.deepEqual(withoutDiscoveryTags(descriptionRevisions.undoEntry(manifestRecord)), mapping.approvedManifest);
  assert.equal(catalogRecord.count, 225);
  assert.equal(catalogRecord.placeholderCount, 0);
  assert.equal(payload.count, 225);
  assert.equal(payload.placeholders, 0);
  assert.equal(payload.items.filter((item) => item.placeholder).length, 0);
  assert.equal(payload.items[0].title, 'Fantastic Four (1961) #66');
  assert.equal(payload.items.at(-1).title, 'Thanos Annual (2014) #1');
  assert.deepEqual(payload.unresolved, []);
  const parsed = parseChecklist(markdown);
  assert.equal(parsed.entries.length, 225);
  assert.equal(parsed.unresolved.length, 0);
  assert.equal(inventoryRecord.deliveryStatus, 'shipped');
  assert.equal(inventoryRecord.centralDisposition, 'pilot-approved');
  assert.deepEqual(inventoryRecord.catalogIds, [id]);
  assert.equal(inventoryRecord.overlapIds.length, 20);
});

for (const contract of publishedInventoryContracts) {
  test(`${contract.name} inventory lifecycle matches its accepted complete-library report`, async () => {
    const inventory = await readJson('scripts/data/cbh-character-inventory.json');
    const report = await readJson(`scripts/data/cbh-overlaps/${contract.id}.json`);
    const record = inventory.find((candidate) => candidate.id === contract.id);
    const expectedOverlapIds = report.comparisons
      .filter((comparison) => comparison.relationship !== 'none')
      .map((comparison) => comparison.orderId);

    assert.ok(record);
    assert.deepEqual(
      Object.fromEntries(publishedLifecycleFields.map((field) => [field, record[field]])),
      { ...contract.lifecycle, overlapIds: expectedOverlapIds },
    );
    assert.equal(expectedOverlapIds.length, contract.overlapCount);
    assert.deepEqual(fieldsExcept(record, publishedLifecycleFields), contract.preserved);
  });
}

test('every inventory catalog id resolves to a unique current catalog and manifest entry', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const manifest = await readJson('src/data/curated-lists.json');
  const catalog = await readJson('src/data/catalog.json');
  const manifestIds = manifest.lists.map((entry) => entry.id);
  const catalogIds = catalog.lists.map((entry) => entry.id);
  const ironMan = inventory.find((record) => record.id === ironManCandidateId);

  assert.equal(new Set(manifestIds).size, manifestIds.length);
  assert.equal(new Set(catalogIds).size, catalogIds.length);
  for (const record of inventory) {
    for (const catalogId of record.catalogIds) {
      assert.ok(manifestIds.includes(catalogId), `${record.id} has a dangling manifest id ${catalogId}`);
      assert.ok(catalogIds.includes(catalogId), `${record.id} has a dangling catalog id ${catalogId}`);
    }
  }
  assert.ok(ironMan);
  assert.deepEqual(ironMan.catalogIds, [ironManCandidateId]);
  assert.notEqual(ironMan.catalogIds[0], 'iron-man-2020');
  assert.equal(manifestIds.filter((id) => id === ironManCandidateId).length, 1);
  assert.equal(catalogIds.filter((id) => id === ironManCandidateId).length, 1);
});

test('the Issue 239 queue has twenty-five authored guides and five owner-approved reuses', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const manifest = await readJson('src/data/curated-lists.json');
  const catalog = await readJson('src/data/catalog.json');
  const inventoryById = new Map(inventory.map((record) => [record.id, record]));
  const authored = issue239Queue.filter((entry) => entry.outcome === 'authored');
  const reused = issue239Queue.filter((entry) => entry.outcome === 'reuse');

  assert.deepEqual(issue239Queue.map((entry) => entry.priority), Array.from({ length: 30 }, (_, index) => index + 1));
  assert.equal(new Set(issue239Queue.map((entry) => entry.recordId)).size, 30);
  assert.equal(authored.length, 25);
  assert.equal(reused.length, 5);

  for (const entry of issue239Queue) {
    const record = inventoryById.get(entry.recordId);
    const manifestEntries = manifest.lists.filter((candidate) => candidate.id === entry.catalogId);
    const catalogEntries = catalog.lists.filter((candidate) => candidate.id === entry.catalogId);
    const expectedLifecycle = entry.outcome === 'authored'
      ? ['new-order', 'shipped', 'pilot-approved', 'approved']
      : ['reuse-existing', 'not-applicable', 'reuse-existing', 'approved'];

    assert.ok(record, `${entry.name} must retain its queue inventory record`);
    assert.deepEqual(record.catalogIds, [entry.catalogId]);
    assert.deepEqual(
      [record.disposition, record.deliveryStatus, record.centralDisposition, record.metadataHorizonStatus],
      expectedLifecycle,
    );
    assert.equal(manifestEntries.length, 1, `${entry.name} must have one canonical manifest entry`);
    assert.equal(catalogEntries.length, 1, `${entry.name} must have one canonical catalog entry`);
    assert.equal(manifestEntries[0].out, catalogEntries[0].file);
    const payload = await readJson(`src/data/${manifestEntries[0].out}`);
    assert.equal(payload.id, entry.catalogId);
    assert.equal(payload.count, manifestEntries[0].expect);
    assert.equal(payload.count, catalogEntries[0].count);
  }

  for (const [id, evidence] of Object.entries(queueReconciliationSourceEvidence)) {
    const record = inventoryById.get(id);
    assert.ok(record);
    assert.deepEqual(record.sourcePositions, evidence.sourcePositions);
    assert.equal(record.sourceContentSha256, evidence.sourceContentSha256);
    assert.equal(record.sourceBoundaryStatus, 'exact-page-snapshot');
  }

  const claremont = inventoryById.get('chris-claremont-era-x-men-reading-order-guide');
  assert.ok(claremont);
  assert.deepEqual(
    [claremont.disposition, claremont.catalogIds, claremont.deliveryStatus, claremont.centralDisposition],
    ['deferred', [], 'not-applicable', 'deferred'],
  );
});

test('Daredevil publishes the audited full-page guide without hiding provider gaps', async () => {
  const id = 'daredevil-reading-order';
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const manifest = await readJson('src/data/curated-lists.json');
  const catalog = await readJson('src/data/catalog.json');
  const packet = await readJson(`scripts/data/cbh-packets/${id}.json`);
  const mapping = await readJson(`scripts/data/cbh-mappings/${id}.json`);
  const report = await readJson(`scripts/data/cbh-overlaps/${id}.json`);
  const generated = await readJson('src/data/daredevil_reading_order.json');
  const markdown = await readFile(path.join(root, `src/data/orders/${id}.md`), 'utf8');
  const record = inventory.find((candidate) => candidate.id === id);
  const parsed = parseChecklist(markdown);

  assert.equal(record.deliveryStatus, 'shipped');
  assert.equal(record.centralDisposition, 'pilot-approved');
  assert.deepEqual(record.catalogIds, [id]);
  assert.equal(manifest.lists.some((entry) => entry.id === id), true);
  assert.equal(catalog.lists.find((entry) => entry.id === id).count, 869);
  assert.equal(catalog.lists.find((entry) => entry.id === id).coverIssueId, 8073);
  assert.equal(Object.hasOwn(packet, 'sourceGroups'), false);
  assert.equal(Object.hasOwn(mapping, 'sourceGroups'), false);
  assert.equal(packet.sourceReview.authorityIdentity, 'GPT-5.6 Terra');
  assert.equal(packet.proposedManifest.coverIssueId, 8073);
  assert.equal(mapping.approvedManifest.coverIssueId, 8073);
  assert.equal(packet.sourceOccurrenceCount, 909);
  assert.equal(packet.rows.length, 869);
  assert.equal(packet.repeatedSourceReferences.length, 34);
  assert.equal(packet.sourceGaps, undefined);
  assert.equal(packet.excludedSourceRows.length, 6);
  assert.equal(packet.sourceGapResolutions.length, 8);
  assert.deepEqual(
    packet.sourceGapResolutions.map((resolution) => [
      resolution.sourcePosition,
      resolution.resolutionKind,
    ]),
    [
      [335, 'source-exclusion'],
      [406, 'exact-issue'],
      [748, 'source-exclusion'],
      [867, 'source-exclusion'],
      [873, 'source-exclusion'],
      [878, 'source-exclusion'],
      [879, 'canonical-repeat'],
      [909, 'source-exclusion'],
    ],
  );
  assert.ok(packet.sourceGapResolutions.every((resolution) => (
    resolution.evidenceDigest === sourceGapResolutionDigestFor(resolution)
  )));
  const missingResolutionLedger = structuredClone(packet);
  delete missingResolutionLedger.sourceGapResolutions;
  missingResolutionLedger.packetDigest = packetDigestFor(missingResolutionLedger);
  assert.throws(
    () => validateFrozenPacket(missingResolutionLedger),
    /resolution ledger differs from its approved transition evidence/i,
  );
  assert.deepEqual(report.sourceCounts, {
    sourceOccurrenceCount: 909,
    sourceIdentityCount: 869,
    includedIssueCount: 869,
    sourceGapCount: 0,
    repeatedSourceReferenceCount: 34,
    excludedSourceRowCount: 6,
  });
  assert.deepEqual(mapping.relationshipReview.sourceCounts, report.sourceCounts);
  assert.deepEqual(
    packet.excludedSourceRows.map((row) => [
      row.sourcePosition,
      row.sourceIssueReference,
      row.decisionScope,
    ]),
    [
      [335, 'Marvel Holiday Special #2', 'Owner-authorized Marvel Unlimited exclusion'],
      [748, 'Typhoid Fever: Daredevil 1', 'Owner-authorized nonexistent-identity exclusion'],
      [867, 'Marvel Team-Up #56', 'Owner-authorized Marvel Unlimited exclusion'],
      [873, "Daredevil and the Punisher: Child's Play (OGN)", 'Owner-authorized Marvel Unlimited exclusion'],
      [878, 'Daredevil/Bullseye: The Target (OGN)', 'Owner-authorized Marvel Unlimited exclusion'],
      [909, 'Defenders #11', 'Owner-authorized nonexistent-identity exclusion'],
    ],
  );
  assert.deepEqual(
    packet.repeatedSourceReferences.find((reference) => reference.sourcePosition === 879),
    {
      sourcePosition: 879,
      canonicalRow: 424,
      sourceIssueReference: 'Daredevil/Spider-Man (OGN)',
      sourceRangeReference: 'Daredevil/Spider-Man\nCollects: Ogn',
      normalizedSeriesTitle: 'Spider-Man/Daredevil',
      seriesYear: 2002,
      issueNumber: '1',
    },
  );
  const gapResolution = packet.sourceGapResolutions.find(
    (resolution) => resolution.sourcePosition === 879,
  );
  assert.deepEqual(
    {
      ...gapResolution,
      evidenceDigest: undefined,
    },
    {
      sourcePosition: 879,
      previousSourceIssueReference: 'Daredevil/Spider-Man (OGN)',
      previousSourceRangeReference: 'Daredevil/Spider-Man\nCollects: Ogn',
      previousNormalizedSeriesTitle: 'Daredevil/Spider-Man',
      previousSeriesYear: null,
      previousIssueNumber: 'OGN',
      resolutionKind: 'canonical-repeat',
      canonicalRow: 424,
      selectedIssueId: 18826,
      resolvedNormalizedSeriesTitle: 'Spider-Man/Daredevil',
      resolvedSeriesYear: 2002,
      resolvedIssueNumber: '1',
      checkedAt: '2026-08-30',
      auditBasis: 'The source names one OGN occurrence, while the provider exposes one 2002 Spider-Man/Daredevil issue and separately exposes the four 2001 Daredevil/Spider-Man issues that the source lists later. The singular source occurrence therefore repeats the 2002 one-shot already published at its first source occurrence.',
      evidenceSources: [
        {
          kind: 'bibliographic-record',
          url: 'https://www.comics.org/issue/113207/',
          retrievedAt: '2026-08-30',
        },
        {
          kind: 'metadata-api-issue',
          url: 'https://marvel.emreparker.com/v1/issues/18826',
          retrievedAt: '2026-08-30',
        },
        {
          kind: 'metadata-api-search',
          url: 'https://marvel.emreparker.com/v1/search/issues?q=Spider-Man%20Daredevil&limit=50',
          retrievedAt: '2026-08-30',
        },
      ],
      evidenceDigest: undefined,
    },
  );
  assert.equal(gapResolution.evidenceDigest, sourceGapResolutionDigestFor(gapResolution));
  assert.deepEqual(mapping.sourceGapResolutions, packet.sourceGapResolutions);
  assert.equal(mapping.rows[423].selectedIssueId, 18826);
  const annual = mapping.rows.find((row) => row.sourcePosition === 406);
  assert.deepEqual(
    [annual.selectedIssueId, annual.resolvedIssueTitle, annual.marvelIssueUrl],
    [
      43192,
      'Daredevil/Deadpool Annual (1997) #1',
      'https://www.marvel.com/comics/issue/43192/daredevildeadpool_annual_1997_1',
    ],
  );
  assert.equal(report.comparisonCount, 138);
  assert.equal(mapping.relationshipReview.dispositions.length, 138);
  assert.deepEqual(record.overlapIds, report.comparisons
    .filter((comparison) => comparison.relationship !== 'none')
    .map((comparison) => comparison.orderId));
  assert.ok(packet.rows.every((row) => typeof row.sourceGroup === 'string' && row.sourceGroup));
  assert.equal(mapping.candidateMetadata.length, 869);
  assert.doesNotThrow(() => validateFrozenPacket(packet, {
    expectedId: id,
    inventoryRecord: record,
    catalogEntries: manifest.lists,
  }));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  const currentReport = await buildCurrentReportForMapping(
    path.join(root, 'scripts', 'data', 'cbh-mappings', `${id}.json`),
    [],
    { excludedOrderIds: ['mcu-prep-shang-chi-and-the-legend-of-the-ten-rings', 'mcu-prep-thunderbolts', ...CBH_LATER_ORDER_IDS, 'nova-reading-order', 'mcu-prep-eternals', 'mcu-prep-fantastic-four-first-steps', 'mcu-prep-spider-man-brand-new-day', 'mcu-prep-she-hulk', 'mcu-prep-ms-marvel', 'mcu-prep-captain-america-brave-new-world'] },
  );
  assert.deepEqual(currentReport, report);
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: report.libraryDigest,
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }));
  assert.deepEqual(
    parsed.entries.map((entry) => String(entry.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
  assert.equal(parsed.entries.filter((entry) => entry.issueId === 18826).length, 1);
  assert.doesNotMatch(markdown, /Daredevil\/Spider-Man \(OGN\)/);
  assert.deepEqual(
    generated.items.filter((item) => !item.placeholder).map((item) => String(item.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
  assert.equal(generated.items.find((item) => item.issueId === 8073).cover.path.length > 0, true);
  assert.equal(parsed.entries.length, 869);
  assert.deepEqual(parsed.unresolved, []);
  assert.equal(generated.count, 869);
  assert.equal(generated.collections, 11);
  assert.equal(generated.placeholders, 0);
  assert.deepEqual(generated.unresolved, []);
  assert.equal(generated.items.filter((item) => item.issueId === 18826).length, 1);
  const annualItem = generated.items.find((item) => item.issueId === 43192);
  assert.equal(annualItem.detailsRefused, true);
  assert.equal(annualItem.url, 'https://www.marvel.com/comics/issue/43192/daredevildeadpool_annual_1997_1');
});

test('Black Widow settles issue 311 with exact identities and availability exclusions', async () => {
  const id = 'black-widow-reading-order';
  const [
    inventory,
    manifest,
    catalog,
    packet,
    mapping,
    report,
    generated,
    markdown,
  ] = await Promise.all([
    readJson('scripts/data/cbh-character-inventory.json'),
    readJson('src/data/curated-lists.json'),
    readJson('src/data/catalog.json'),
    readJson(`scripts/data/cbh-packets/${id}.json`),
    readJson(`scripts/data/cbh-mappings/${id}.json`),
    readJson(`scripts/data/cbh-overlaps/${id}.json`),
    readJson('src/data/black_widow_reading_order.json'),
    readFile(path.join(root, `src/data/orders/${id}.md`), 'utf8'),
  ]);
  const inventoryRecord = inventory.find((record) => record.id === id);
  const manifestRecord = manifest.lists.find((record) => record.id === id);
  const catalogRecord = catalog.lists.find((record) => record.id === id);
  const parsed = parseChecklist(markdown);
  const currentReport = await buildCurrentReportForMapping(
    path.join(root, 'scripts', 'data', 'cbh-mappings', `${id}.json`),
    [],
    { excludedOrderIds: ['mcu-prep-shang-chi-and-the-legend-of-the-ten-rings', 'mcu-prep-thunderbolts', 'mephisto-reading-order', 'miles-morales-spider-man-reading-order', 'spider-gwen-reading-order', 'best-ultron-reading-order', 'winter-soldier-bucky-barnes-reading-order', 'spider-man-2099-reading-order', 'donny-cates-marvel-universe-reading-order-2017', 'falcon-sam-wilson-captain-america-reading-order', 'the-vision-reading-order', 'emma-frost-reading-order', 'doctor-octopus-otto-octavius-reading-order', 'shadow-king-reading-order', 'thunderbolts-reading-order', 'nebula-reading-order', 'hope-summers-reading-order', 'x-23-reading-order', 'marvel-zombies-reading-order', 'silk-cindy-moon-reading-order', 'marvels-infinity-saga-gauntlet-wars-crusade-reading-order', 'nova-reading-order', 'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order', 'mcu-prep-eternals', 'mcu-prep-fantastic-four-first-steps', 'mcu-prep-spider-man-brand-new-day', 'mcu-prep-she-hulk', 'mcu-prep-ms-marvel', 'mcu-prep-captain-america-brave-new-world'] },
  );
  const expectedExact = new Map([
    [7, 6908],
    [226, 20779],
    [269, 56327],
    [318, 67091],
    [440, 492],
    [453, 20767],
    [665, 64259],
    [666, 64285],
    [699, 66283],
    [710, 67349],
    [773, 95780],
  ]);

  assert.doesNotThrow(() => validateFrozenPacket(packet, {
    expectedId: id,
    inventoryRecord,
    catalogEntries: manifest.lists,
  }));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  assert.equal(packet.packetDigest, packetDigestFor(packet));
  assert.equal(mapping.packetDigest, packet.packetDigest);
  assert.equal(digestCanonicalJson(packet.sourceGapResolutions), '78f1e66f89f8d6f6978b0882439b04d8115e351929b93efc0130f3617d8f6e7c');
  assert.equal(mapping.relationshipReview.approvalDigest, approvalDigestFor(mapping.relationshipReview));
  assert.deepEqual(currentReport.comparisons, report.comparisons);
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: report.libraryDigest,
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }));

  assert.equal(packet.sourceOccurrenceCount, 773);
  assert.equal(packet.rows.length, 567);
  assert.equal(packet.repeatedSourceReferences.length, 20);
  assert.equal(packet.excludedSourceRows.length, 186);
  assert.equal(packet.sourceGaps, undefined);
  assert.equal(mapping.sourceGaps, undefined);
  assert.deepEqual(mapping.sourceGapResolutions, packet.sourceGapResolutions);
  assert.ok(packet.rows.every((row) => Number.isInteger(row.sourcePosition)));
  assert.deepEqual(sourcePositionsForPacket(packet), mapping.rows.map((row) => row.sourcePosition));
  assert.deepEqual(
    packet.sourceGapResolutions.map(({ sourcePosition, resolutionKind }) => [
      sourcePosition,
      resolutionKind,
    ]),
    [
      [7, 'exact-issue'],
      [226, 'exact-issue'],
      [269, 'exact-issue'],
      [315, 'source-exclusion'],
      [318, 'exact-issue'],
      [440, 'exact-issue'],
      [441, 'source-exclusion'],
      [453, 'exact-issue'],
      [462, 'source-exclusion'],
      [665, 'exact-issue'],
      [666, 'exact-issue'],
      [699, 'exact-issue'],
      [710, 'exact-issue'],
      [773, 'exact-issue'],
    ],
  );
  assert.deepEqual(
    packet.excludedSourceRows
      .filter(({ sourcePosition }) => [315, 441, 462].includes(sourcePosition))
      .map(({ sourcePosition, sourceIssueReference, decisionScope }) => ({
        sourcePosition,
        sourceIssueReference,
        decisionScope,
      })),
    [
      {
        sourcePosition: 315,
        sourceIssueReference: 'Namor The Sub-Mariner Annual #1',
        decisionScope: 'Owner-authorized Marvel Unlimited exclusion',
      },
      {
        sourcePosition: 441,
        sourceIssueReference: 'Captain America: The Legend (1996)',
        decisionScope: 'Owner-authorized Marvel Unlimited exclusion',
      },
      {
        sourcePosition: 462,
        sourceIssueReference: 'Thunderbolts #-1',
        decisionScope: 'Owner-authorized Marvel Unlimited exclusion',
      },
    ],
  );

  for (const [sourcePosition, issueId] of expectedExact) {
    const rowIndex = mapping.rows.findIndex((row) => row.sourcePosition === sourcePosition);
    assert.notEqual(rowIndex, -1);
    assert.equal(mapping.rows[rowIndex].selectedIssueId, issueId);
    assert.equal(generated.items[rowIndex].issueId, issueId);
  }
  const avengers = mapping.rows.find((row) => row.sourcePosition === 440);
  assert.deepEqual(
    {
      source: avengers.sourceIssueReference,
      title: avengers.normalizedSeriesTitle,
      year: avengers.seriesYear,
      number: avengers.issueNumber,
      issueId: avengers.selectedIssueId,
    },
    {
      source: 'Avengers #496',
      title: 'Avengers',
      year: 1998,
      number: '81',
      issueId: 492,
    },
  );
  const thunderbolts = packet.sourceGapResolutions.find(
    (resolution) => resolution.sourcePosition === 462,
  );
  assert.equal(thunderbolts.previousSourceIssueReference, 'Thunderbolts #-1');
  assert.equal(thunderbolts.previousIssueNumber, '-1');
  assert.match(thunderbolts.exclusionReason, /#0 must not substitute/i);
  assert.equal(mapping.rows.some((row) => row.sourcePosition === 462), false);

  for (const [issueId, title, url] of [
    [
      56327,
      'West Coast Avengers Annual (1986) #1',
      'https://www.marvel.com/comics/issue/56327/west_coast_avengers_annual_1986_1',
    ],
    [
      95780,
      'Black Widow (2020) #15',
      'https://www.marvel.com/comics/issue/95780/read',
    ],
  ]) {
    const { collectedIn, ...item } = generated.items.find((candidate) => candidate.issueId === issueId);
    assert.equal(typeof collectedIn, 'string');
    assert.deepEqual(item, {
      issueId,
      title,
      number: issueId === 56327 ? '1' : '15',
      url,
      seriesId: null,
      seriesName: null,
      onSale: null,
      mu: null,
      digitalId: null,
      cover: null,
      description: null,
      pageCount: null,
      creators: [],
      detailsRefused: true,
    });

  }

  assert.equal(manifestRecord.expect, 567);
  assert.equal(catalogRecord.count, 567);
  assert.equal(catalogRecord.placeholderCount, 0);
  assert.equal(catalogRecord.emptyRecordCount, 4);
  assert.equal(generated.count, 567);
  assert.equal(generated.placeholders, 0);
  assert.deepEqual(generated.unresolved, []);
  assert.equal(parsed.entries.length, 567);
  assert.deepEqual(parsed.unresolved, []);
  assert.match(inventoryRecord.reason, /567 exact metadata rows with no gaps/i);
  assert.deepEqual(
    inventoryRecord.overlapIds,
    report.comparisons
      .filter((comparison) => comparison.relationship !== 'none')
      .map((comparison) => comparison.orderId),
  );
  assert.deepEqual(
    report.comparisons.find((comparison) => comparison.orderId === 'spider-man-best-of'),
    {
      orderId: 'spider-man-best-of',
      sharedCount: 1,
      sharedIds: ['6908'],
      relationship: 'partial',
    },
  );
});

test('Fantastic Four settles issue 324 with exact identities and availability exclusions', async () => {
  const id = 'fantastic-four-reading-order';
  const [
    inventory,
    ledger,
    packet,
    mapping,
    report,
    manifest,
    catalog,
    generated,
    markdown,
  ] = await Promise.all([
    readJson('scripts/data/cbh-character-inventory.json'),
    readJson(`scripts/data/cbh-source-ledgers/${id}.json`),
    readJson(`scripts/data/cbh-packets/${id}.json`),
    readJson(`scripts/data/cbh-mappings/${id}.json`),
    readJson(`scripts/data/cbh-overlaps/${id}.json`),
    readJson('src/data/curated-lists.json'),
    readJson('src/data/catalog.json'),
    readJson('src/data/fantastic_four_reading_order.json'),
    readFile(path.join(root, `src/data/orders/${id}.md`), 'utf8'),
  ]);
  const inventoryRecord = inventory.find((record) => record.id === id);
  const manifestEntry = manifest.lists.find((entry) => entry.id === id);
  const catalogEntry = catalog.lists.find((entry) => entry.id === id);
  const parsed = parseChecklist(markdown);
  const transitionPositions = packet.sourceGapResolutions.map(
    (resolution) => resolution.sourcePosition,
  );
  const expectedExclusionPositions = [
    341, 342, 343, 344, 345, 346, 347, 348, 349, 351, 352, 354,
    355, 375, 446, 476, 542, 543, 545, 546, 547, 548, 769, 915,
  ];
  const criticalExactIssues = new Map([
    [112, 20673],
    [765, 46096],
    [803, 51815],
    [804, 51818],
    [805, 51821],
    [806, 51824],
    [822, 56213],
    [823, 56214],
    [824, 56215],
    [825, 56216],
    [826, 56217],
    [902, 62959],
    [984, 82352],
  ]);
  for (const [sourcePosition, issueId] of criticalExactIssues) {
    const row = mapping.rows.find((entry) => entry.sourcePosition === sourcePosition);
    assert.equal(row?.selectedIssueId, issueId, `source position ${sourcePosition} has the wrong issue`);
  }
  const currentReport = await buildCurrentReportForMapping(
    path.join(root, 'scripts', 'data', 'cbh-mappings', `${id}.json`),
    [],
    { excludedOrderIds: ['mcu-prep-shang-chi-and-the-legend-of-the-ten-rings', 'mcu-prep-thunderbolts', ...CBH_LATER_ORDER_IDS, 'nova-reading-order', 'mcu-prep-eternals', 'mcu-prep-fantastic-four-first-steps', 'mcu-prep-spider-man-brand-new-day', 'mcu-prep-she-hulk', 'mcu-prep-ms-marvel', 'mcu-prep-captain-america-brave-new-world'] },
  );

  assert.doesNotThrow(() => validateFrozenPacket(packet, {
    expectedId: id,
    inventoryRecord,
    catalogEntries: withoutLaterCreatorRuns(manifest.lists),
  }));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  assert.equal(packet.packetDigest, packetDigestFor(packet));
  assert.equal(mapping.packetDigest, packet.packetDigest);
  assert.equal(mapping.relationshipReview.approvalDigest, approvalDigestFor(mapping.relationshipReview));
  assert.deepEqual(currentReport, report);
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: currentReport.libraryDigest,
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }));

  assert.equal(ledger.sourceOccurrenceCount, 1058);
  assert.deepEqual(ledger.categoryCounts, {
    'provisional-canonical-candidate': 973,
    'true-repeat': 38,
    'unresolved-included-identity-gap': 0,
    'semantic-exclusion': 47,
  });
  assert.equal(packet.rows.length, 973);
  assert.equal(packet.repeatedSourceReferences.length, 38);
  assert.equal(packet.excludedSourceRows.length, 47);
  assert.equal(packet.sourceGaps?.length ?? 0, 0);
  assert.equal(mapping.sourceGaps?.length ?? 0, 0);
  assert.equal(packet.sourceGapResolutions.length, 185);
  assert.deepEqual(mapping.sourceGapResolutions, packet.sourceGapResolutions);
  assert.ok(packet.sourceGapResolutions.every((resolution) => (
    resolution.evidenceDigest === sourceGapResolutionDigestFor(resolution)
  )));
  assert.equal(
    digestCanonicalJson(transitionPositions),
    'dab621c0b8c8271009e518cfd614ac17d3f961b7b8842a5985c094562da0a568',
  );
  assert.equal(
    digestCanonicalJson(packet.sourceGapResolutions),
    '9edb15a15d2daae057b551c64570d3318b13e3a4fc47dca6d2504a0d985d7a91',
  );
  assert.deepEqual(
    Object.fromEntries(['exact-issue', 'canonical-repeat', 'source-exclusion'].map((kind) => [
      kind,
      packet.sourceGapResolutions.filter((resolution) => resolution.resolutionKind === kind).length,
    ])),
    { 'exact-issue': 159, 'canonical-repeat': 2, 'source-exclusion': 24 },
  );
  const classificationForResolution = {
    'exact-issue': 'provisional-canonical-candidate',
    'canonical-repeat': 'true-repeat',
    'source-exclusion': 'semantic-exclusion',
  };
  for (const resolution of packet.sourceGapResolutions) {
    const occurrence = ledger.issueOccurrences.find(
      (entry) => entry.sourceOccurrencePosition === resolution.sourcePosition,
    );
    assert.equal(
      occurrence?.classification,
      classificationForResolution[resolution.resolutionKind],
      `source position ${resolution.sourcePosition} disagrees with its approved resolution`,
    );
  }
  assert.deepEqual(
    packet.sourceGapResolutions
      .filter((resolution) => resolution.resolutionKind === 'source-exclusion')
      .map((resolution) => resolution.sourcePosition),
    expectedExclusionPositions,
  );
  assert.deepEqual(
    packet.sourceGapResolutions
      .filter((resolution) => resolution.resolutionKind === 'canonical-repeat')
      .map((resolution) => resolution.sourcePosition),
    [675, 676],
  );
  assert.ok(packet.repeatedSourceReferences.some((entry) => entry.sourcePosition === 725));
  assert.ok(packet.rows.some((entry) => entry.sourcePosition === 724));

  assert.deepEqual(sourcePositionsForPacket(packet), mapping.rows.map((row) => row.sourcePosition));
  assert.deepEqual(
    [
      ...sourcePositionsForPacket(packet),
      ...packet.repeatedSourceReferences.map((entry) => entry.sourcePosition),
      ...packet.excludedSourceRows.map((entry) => entry.sourcePosition),
    ].sort((left, right) => left - right),
    Array.from({ length: 1058 }, (_, index) => index + 1),
  );

  assert.equal(generated.count, 973);
  assert.equal(generated.items.length, 973);
  assert.equal(generated.placeholders, 0);
  assert.deepEqual(generated.unresolved, []);
  assert.deepEqual(
    generated.items.map((item) => String(item.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
  assert.equal(parsed.entries.length, 973);
  assert.deepEqual(parsed.unresolved, []);
  assert.deepEqual(
    parsed.entries.map((entry) => String(entry.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
  assert.equal(manifestEntry.expect, 973);
  assert.equal(catalogEntry.count, 973);
  assert.equal(catalogEntry.placeholderCount, 0);
  assert.equal(catalogEntry.emptyRecordCount, 0);
  assert.deepEqual(
    inventoryRecord.overlapIds,
    report.comparisons
      .filter((comparison) => comparison.relationship !== 'none')
      .map((comparison) => comparison.orderId),
  );
});

test('the Black Panther packet settles issue 281 without substituting nonexistent issues', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const packet = await readJson(`scripts/data/cbh-packets/${blackPantherCandidateId}.json`);
  const mapping = await readJson(`scripts/data/cbh-mappings/${blackPantherCandidateId}.json`);
  const report = await readJson(`scripts/data/cbh-overlaps/${blackPantherCandidateId}.json`);
  const manifest = await readJson('src/data/curated-lists.json');
  const catalog = await readJson('src/data/catalog.json');
  const generated = await readJson('src/data/black_panther_reading_order.json');
  const markdown = await readFile(path.join(root, 'src/data/orders/black-panther-reading-order.md'), 'utf8');
  const inventoryRecord = inventory.find((record) => record.id === blackPantherCandidateId);
  const catalogEntry = manifest.lists.find((entry) => entry.id === blackPantherCandidateId);
  const parsed = parseChecklist(markdown);

  assert.doesNotThrow(() => validateFrozenPacket(packet, {
    expectedId: blackPantherCandidateId,
    inventoryRecord,
    catalogEntries: manifest.lists,
  }));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  assert.equal(packet.sourceOccurrenceCount, 424);
  assert.equal(packet.rows.length, 364);
  assert.equal(packet.repeatedSourceReferences.length, 57);
  assert.equal(packet.sourceGaps?.length ?? 0, 0);
  assert.equal(packet.excludedSourceRows.length, 3);
  assert.deepEqual(
    packet.sourceGapResolutions.map(({ sourcePosition, resolutionKind }) => ({
      sourcePosition,
      resolutionKind,
    })),
    [
      { sourcePosition: 292, resolutionKind: 'exact-issue' },
      { sourcePosition: 338, resolutionKind: 'source-exclusion' },
      { sourcePosition: 339, resolutionKind: 'source-exclusion' },
      { sourcePosition: 340, resolutionKind: 'source-exclusion' },
    ],
  );
  assert.deepEqual(mapping.sourceGapResolutions, packet.sourceGapResolutions);
  assert.deepEqual(
    packet.excludedSourceRows.map(({ sourcePosition }) => sourcePosition),
    [338, 339, 340],
  );
  const avengersZero = mapping.rows.find(({ sourcePosition }) => sourcePosition === 292);
  assert.equal(avengersZero?.selectedIssueId, 56448);
  assert.equal(avengersZero?.normalizedSeriesTitle, 'All-New, All-Different Avengers');
  assert.equal(mapping.rows.length, 364);
  assert.ok(mapping.rows.every((row) => row.resolutionStatus === 'exact'));
  assert.equal(mapping.candidateMetadata.length, 364);
  assert.equal(report.candidateCount, 364);
  assert.equal(report.comparisonCount, 138);
  assert.equal(report.comparisons.filter((comparison) => comparison.relationship === 'partial').length, 10);
  assert.equal(catalogEntry.expect, 364);
  assert.equal(catalogEntry.coverIssueId, 13258);
  const catalogList = catalog.lists.find((entry) => entry.id === blackPantherCandidateId);
  assert.equal(catalogEntry.out, 'black_panther_reading_order.json');
  assert.equal(catalogList.file, 'black_panther_reading_order.json');
  assert.equal(catalogList.count, 364);
  assert.equal(generated.count, 364);
  assert.equal(generated.items.filter((item) => item.issueId > 0).length, 364);
  assert.equal(generated.items.filter((item) => item.issueId < 0).length, 0);
  assert.equal(generated.placeholders, 0);
  assert.equal(generated.items.filter((item) => item.issueId === 56448).length, 1);
  for (const issueId of [57264, 57265, 57266]) {
    assert.equal(generated.items.filter((item) => item.issueId === issueId).length, 1);
  }
  await assert.rejects(
    readFile(path.join(root, 'src', 'data', 'black-panther-reading-order.json'), 'utf8'),
    { code: 'ENOENT' },
  );
  assert.equal(parsed.entries.length, 364);
  assert.equal(parsed.unresolved.length, 0);
  assert.match(markdown, /^## Introductory prose$/m);
  assert.match(markdown, /^## Latest Additions$/m);
});

test('the Punisher guide preserves its full source ledger through publication', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const packet = await readJson('scripts/data/cbh-packets/punisher-reading-order.json');
  const mapping = await readJson('scripts/data/cbh-mappings/punisher-reading-order.json');
  const report = await readJson('scripts/data/cbh-overlaps/punisher-reading-order.json');
  const manifest = await readJson('src/data/curated-lists.json');
  const catalog = await readJson('src/data/catalog.json');
  const generated = await readJson('src/data/punisher_reading_order.json');
  const markdown = await readFile(path.join(root, 'src/data/orders/punisher-reading-order.md'), 'utf8');
  const inventoryRecord = inventory.find((record) => record.id === 'punisher-reading-order');
  const parsed = parseChecklist(markdown);
  const historicalLibrary = await historicalAgathaLibrarySnapshot();
  const regeneratedReport = await buildReportForMapping(
    path.join(root, 'scripts', 'data', 'cbh-mappings', 'punisher-reading-order.json'),
    [],
    {
      ...historicalLibrary,
      excludedOrderIds: [
        'mcu-prep-thunderbolts', magnetoCandidateId,
        'loki-reading-order',
        'silver-surfer-reading-order',
        moonKnightCandidateId,
        'the-defenders-reading-order',
        xForceCandidateId,
        'nick-fury-reading-order',
        inhumansCandidateId,
        'marvel-2099',
        runawaysCandidateId,
        'adam-warlock-reading-order',
        'shadow-king-reading-order',
        'thunderbolts-reading-order', 'hope-summers-reading-order',
        'x-23-reading-order', 'silk-cindy-moon-reading-order', 'marvels-infinity-saga-gauntlet-wars-crusade-reading-order',
        'shang-chi-master-of-kung-fu-reading-order', 'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order', 'mcu-prep-shang-chi-and-the-legend-of-the-ten-rings', 'mcu-prep-eternals', 'mcu-prep-fantastic-four-first-steps', 'mcu-prep-spider-man-brand-new-day', 'mcu-prep-she-hulk', 'mcu-prep-ms-marvel', 'mcu-prep-captain-america-brave-new-world',
      ],
    },
  );
  const reviewedLibraryDigest = await historicalReportLibraryDigest(
    manifest,
    ['punisher-reading-order', magnetoCandidateId],
    historicalLibrary,
  );

  assert.doesNotThrow(() => validateFrozenPacket(packet, {
    expectedId: 'punisher-reading-order',
    inventoryRecord,
    catalogEntries: manifest.lists,
  }));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  const exactPositions = sourcePositionsForPacket(packet);
  const repeatedPositions = packet.repeatedSourceReferences.map((reference) => reference.sourcePosition);
  const gapPositions = packet.sourceGaps.map((gap) => gap.sourcePosition);
  const excludedPositions = packet.excludedSourceRows.map((row) => row.sourcePosition);
  const allPositions = [
    ...exactPositions,
    ...repeatedPositions,
    ...gapPositions,
    ...excludedPositions,
  ];

  assert.equal(packet.sourceOccurrenceCount, 857);
  assert.equal(packet.rows.length, 544);
  assert.equal(packet.repeatedSourceReferences.length, 145);
  assert.equal(packet.sourceGaps.length, 94);
  assert.equal(packet.excludedSourceRows.length, 74);
  assert.equal(new Set([
    ...packet.rows,
    ...packet.sourceGaps,
  ].map((entry) => entry.sourceGroup).filter(Boolean)).size, 11);
  assert.deepEqual(
    mapping.rows.map((row) => row.sourcePosition),
    packet.rows.map((row) => row.sourcePosition),
  );
  assert.deepEqual(
    mapping.rows.map((row) => row.sourceGroup),
    packet.rows.map((row) => row.sourceGroup),
  );
  assert.ok(packet.sourceGaps.every((gap) => gap.normalizedSeriesTitle && gap.issueNumber));
  const sourceLedger = [
    ...packet.rows,
    ...packet.repeatedSourceReferences,
    ...packet.sourceGaps,
    ...packet.excludedSourceRows,
  ].sort((left, right) => left.sourcePosition - right.sourcePosition);
  assert.deepEqual(
    sourceLedger.slice(0, 13).map((entry) => entry.sourceIssueReference),
    [
      'Punisher: Back to the War Omnibus (trade header)',
      'Amazing Spider-Man (1963) #129',
      'Amazing Spider-Man (1963) #134',
      'Amazing Spider-Man (1963) #135',
      'Amazing Spider-Man (1963) #161',
      'Amazing Spider-Man (1963) #162',
      'Amazing Spider-Man (1963) #174',
      'Amazing Spider-Man (1963) #175',
      'Amazing Spider-Man (1963) #201',
      'Amazing Spider-Man (1963) #202',
      'Amazing Spider-Man Annual (1964) #15',
      'Marvel Preview (1975) #2',
      'Marvel Super Action (1975) #1',
    ],
  );
  const jasonAaronGaps = packet.sourceGaps.filter(
    (gap) => gap.sourceGroup === "III) Jason Aaron's Punisher MAX",
  );
  assert.deepEqual(
    jasonAaronGaps.map((gap) => gap.sourceIssueReference),
    Array.from({ length: 22 }, (_, index) => `Punisher MAX (2009) #${index + 1}`),
  );
  assert.deepEqual(
    packet.sourceGaps
      .filter((gap) => gap.normalizedSeriesTitle === 'Punisher Presents: Barracuda MAX')
      .map((gap) => [gap.sourcePosition, gap.sourceIssueReference, gap.seriesYear, gap.kind, gap.status]),
    Array.from({ length: 5 }, (_, index) => [
      392 + index,
      `Punisher Presents: Barracuda MAX (2007) #${index + 1}`,
      2007,
      'availability-exclusion',
      'closed',
    ]),
  );
  assert.deepEqual(
    packet.repeatedSourceReferences
      .filter((reference) => Object.hasOwn(reference, 'canonicalGapPosition'))
      .map((reference) => [reference.sourcePosition, reference.canonicalGapPosition]),
    [
      [571, 436],
      ...Array.from({ length: 22 }, (_, index) => [572 + index, 549 + index]),
    ],
  );
  assert.equal(packet.sourceReview.authorityIdentity, 'GPT-5.6 Terra');
  assert.equal(
    packet.excludedSourceRows.filter((row) => row.sourceIssueReference.includes('trade header')).length,
    58,
  );
  assert.equal(packet.excludedSourceRows.filter((row) => (
    /(section header|section marker|series intro|cross-link)/.test(row.sourceIssueReference)
  )).length, 9);
  assert.equal(packet.excludedSourceRows.filter((row) => row.sourceIssueReference.includes('DC co-publication')).length, 2);
  assert.equal(packet.excludedSourceRows.filter((row) => (
    /(trade header|section header|section marker|series intro|cross-link|DC co-publication)/.test(
      row.sourceIssueReference,
    )
  )).length, 69);
  assert.equal(packet.excludedSourceRows.filter((row) => (
    !/(trade header|section header|section marker|series intro|cross-link|DC co-publication)/.test(
      row.sourceIssueReference,
    )
  )).length, 5);
  assert.deepEqual(
    packet.excludedSourceRows
      .filter((row) => !/(trade header|section header|section marker|series intro|cross-link|DC co-publication)/.test(
        row.sourceIssueReference,
      ))
      .map(({ sourcePosition, sourceIssueReference, reason }) => ({
        sourcePosition,
        sourceIssueReference,
        reason,
      })),
    [
      {
        sourcePosition: 782,
        sourceIssueReference: 'Punisher: World War Frank',
        reason: 'The source names the collection but supplies neither an issue number nor a Collects statement, so it does not identify a publishable issue.',
      },
      {
        sourcePosition: 783,
        sourceIssueReference: 'Cosmic Ghost Rider',
        reason: 'The source names the collection but supplies neither an issue number nor a Collects statement, so it does not identify a publishable issue.',
      },
      {
        sourcePosition: 784,
        sourceIssueReference: 'War of the Realms',
        reason: 'The source names the event but supplies neither an issue number nor a Collects statement, so it does not identify a publishable issue.',
      },
      {
        sourcePosition: 785,
        sourceIssueReference: 'Punisher: Kill Krew',
        reason: 'The source names the collection but supplies neither an issue number nor a Collects statement, so it does not identify a publishable issue.',
      },
      {
        sourcePosition: 792,
        sourceIssueReference: 'Punisher/Captain America: Blood & Glory (1992)',
        reason: 'The source names the crossover but supplies neither an issue number nor a Collects statement, so it does not identify a publishable issue.',
      },
    ],
  );
  assert.equal(mapping.rows.length, 544);
  assert.equal(mapping.approvedSourceCount, 857);
  assert.equal(report.candidateCount, 544);
  assert.equal(report.comparisonCount, 158);

  assert.deepEqual(regeneratedReport, report);
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: reviewedLibraryDigest,
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }));
  assert.equal(parsed.entries.length, 544);
  assert.equal(parsed.unresolved.length, 94);
  assert.equal(generated.count, 638);
  assert.equal(generated.items.filter((item) => item.issueId > 0).length, 544);
  assert.equal(generated.placeholders, 94);
  assert.equal(new Set(generated.items.map((item) => item.issueId)).size, 638);
  assert.deepEqual(
    generated.items
      .filter((item) => item.title.startsWith('Punisher Presents: Barracuda MAX'))
      .map((item) => [item.title, item.placeholder]),
    Array.from({ length: 5 }, (_, index) => [
      `Punisher Presents: Barracuda MAX (2007) #${index + 1}`,
      true,
    ]),
  );
  assert.equal(catalog.lists.find((entry) => entry.id === 'punisher-reading-order').count, 638);
  assert.equal(new Set(allPositions).size, allPositions.length);
  assert.deepEqual(
    [...allPositions].sort((left, right) => left - right),
    Array.from({ length: packet.sourceOccurrenceCount }, (_, index) => index + 1),
  );
  const missingCanonicalPosition = structuredClone(packet);
  delete missingCanonicalPosition.rows[0].sourcePosition;
  missingCanonicalPosition.packetDigest = packetDigestFor(missingCanonicalPosition);
  assert.throws(
    () => validateFrozenPacket(missingCanonicalPosition),
    /must either all define sourcePosition or all omit it/i,
  );
  const duplicateCanonicalPosition = structuredClone(packet);
  duplicateCanonicalPosition.rows[0].sourcePosition = packet.sourceGaps[0].sourcePosition;
  duplicateCanonicalPosition.packetDigest = packetDigestFor(duplicateCanonicalPosition);
  assert.throws(
    () => validateFrozenPacket(duplicateCanonicalPosition),
    /source position .* is used more than once/i,
  );
  assert.equal(inventoryRecord?.deliveryStatus, 'shipped');
  assert.equal(inventoryRecord?.centralDisposition, 'pilot-approved');
  assert.match(markdown, /^## Punisher: Back to the War Omnibus$/m);
  assert.match(markdown, /^## Punisher War Journal by Carl Potts & Jim Lee$/m);
  assert.match(markdown, /Marvel Super Action \(1975\) #1/);
});

test('the Doctor Strange guide preserves its complete source ledger through publication', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const packet = await readJson(`scripts/data/cbh-packets/${doctorStrangeCandidateId}.json`);
  const mapping = await readJson(`scripts/data/cbh-mappings/${doctorStrangeCandidateId}.json`);
  const report = await readJson(`scripts/data/cbh-overlaps/${doctorStrangeCandidateId}.json`);
  const manifest = await readJson('src/data/curated-lists.json');
  const catalog = await readJson('src/data/catalog.json');
  const generated = await readJson('src/data/doctor_strange_reading_order.json');
  const markdown = await readFile(
    path.join(root, 'src/data/orders/doctor-strange-reading-order.md'),
    'utf8',
  );
  const inventoryRecord = inventory.find((record) => record.id === doctorStrangeCandidateId);
  const manifestEntry = manifest.lists.find((entry) => entry.id === doctorStrangeCandidateId);
  const catalogEntry = catalog.lists.find((entry) => entry.id === doctorStrangeCandidateId);
  const parsed = parseChecklist(markdown);
  const reviewedLibraryDigest = report.libraryDigest;

  assert.doesNotThrow(() => validateFrozenPacket(packet, {
    expectedId: doctorStrangeCandidateId,
    inventoryRecord,
    catalogEntries: manifest.lists,
  }));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: reviewedLibraryDigest,
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }));

  assert.equal(packet.sourceOccurrenceCount, 932);
  assert.equal(packet.rows.length, 734);
  assert.equal(Object.hasOwn(packet, 'sourceGaps'), false);
  assert.equal(packet.repeatedSourceReferences.length, 182);
  assert.equal(packet.excludedSourceRows.length, 16);
  assert.equal(packet.sourceGapResolutions.length, 39);
  assert.equal(new Set(
    packet.rows.map((entry) => entry.sourceGroup),
  ).size, 71);
  assert.match(packet.sourceBoundary, /all 76 issue-bearing blocks/);
  assert.equal(
    packet.sourceBoundary.match(/\b(?:I|II|III|IV|V|VI|VII|VIII)\)/g)?.length,
    8,
  );
  assert.match(packet.sourceBoundary, /Latest Additions:/);
  assert.equal(mapping.rows.length, 734);
  assert.equal(Object.hasOwn(mapping, 'sourceGaps'), false);
  assert.equal(mapping.candidateMetadata.length, 734);
  assert.ok(mapping.rows.every((row) => row.resolutionStatus === 'exact'));
  assert.equal(report.candidateCount, 734);
  assert.equal(report.comparisonCount, 138);
  assert.equal(mapping.relationshipReview.dispositions.length, 138);
  assert.equal(report.comparisons.filter((comparison) => comparison.relationship === 'none').length, 112);
  assert.equal(report.comparisons.filter((comparison) => comparison.relationship === 'existing-subset').length, 3);
  assert.equal(report.comparisons.filter((comparison) => comparison.relationship === 'partial').length, 23);
  assert.deepEqual(
    inventoryRecord.overlapIds,
    report.comparisons
      .filter((comparison) => comparison.relationship !== 'none')
      .map((comparison) => comparison.orderId),
  );
  assert.equal(manifestEntry.expect, 734);
  assert.equal(manifestEntry.spotlightKind, 'complete-guide');
  assert.equal(catalogEntry.count, 734);
  assert.equal(generated.count, 734);
  assert.equal(generated.items.filter((item) => item.issueId > 0).length, 734);
  assert.equal(generated.items.filter((item) => item.issueId < 0).length, 0);
  assert.equal(generated.placeholders, 0);
  assert.equal(parsed.entries.length, 734);
  assert.equal(parsed.unresolved.length, 0);
  assert.deepEqual(
    generated.items.filter((item) => item.issueId > 0).map((item) => String(item.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
  assert.match(markdown, /^## I\) Dr\. Strange Origins and The 1960's \| Collects:/m);
  assert.match(markdown, /^## Latest Additions:/m);
  const doctorIndex = manifest.lists.findIndex((entry) => entry.id === doctorStrangeCandidateId);
  assert.equal(manifest.lists[doctorIndex - 1].id, guardiansCandidateId);
  assert.equal(manifest.lists[doctorIndex + 1].id, inhumansCandidateId);
  assert.equal(manifest.lists[doctorIndex + 2].id, youngAvengersCandidateId);
  assert.equal(manifest.lists[doctorIndex + 3].id, magnetoCandidateId);
  assert.equal(manifest.lists[doctorIndex + 4].id,
    'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order');
  // The retired X-Men pair's slot passed to its two separately addable replacements.
  assert.equal(manifest.lists[doctorIndex + 5].id, 'xmen-silver-age');
  assert.equal(manifest.lists[doctorIndex + 6].id, 'xmen-claremont-era');
  assert.equal(manifest.lists[doctorIndex + 7].id, 'shadow-king-reading-order');
  assert.equal(manifest.lists[doctorIndex + 8].id, 'professor-x-reading-order');
  assert.equal(manifest.lists[doctorIndex + 9].id, captainMarvelCandidateId);
  assert.equal(manifest.lists[doctorIndex + 10].id, 'ms-marvel-kamala-khan-reading-order');
  assert.equal(manifest.lists[doctorIndex + 11].id, 'captain-america-best-of');
  assert.equal(manifest.lists[doctorIndex + 12].id, 'captain-america-reading-order-modern-marvel-era');
  assert.equal(manifest.lists[doctorIndex + 13].id, 'doctor-doom-primer');
  assert.equal(manifest.lists[doctorIndex + 14].id, 'spider-man-best-of');
  assert.equal(manifest.lists[doctorIndex + 15].id, 'thor-best-of');
  assert.equal(manifest.lists[doctorIndex + 16].id, 'deadpool-best-of');
  assert.equal(manifest.lists[doctorIndex + 17].id, 'blade-best-of');
  assert.equal(manifest.lists[doctorIndex + 30].id, 'scarlet-witch-best-of');
});

test('the Loki source ledger preserves every occurrence and boundary decision', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const ledger = await readJson('scripts/data/cbh-source-ledgers/loki-reading-order.json');
  const expandedLedger = await readJson('scripts/data/cbh-source-ledgers/loki-reading-order-expanded.json');
  const inventoryRecord = inventory.find((record) => record.id === 'loki-reading-order');
  const repeatPositions = [
    4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 20, 23, 30, 31, 32, 33, 34, 35,
    36, 39, 95, 128, 129, 130, 131, 132, 134, 135, 136, 137, 138, 139, 140, 141, 142,
  ];
  const exclusionClasses = [
    {
      rationale: 'Trade header or collected-edition label without an issue identity.',
      positions: [
        1, 18, 21, 24, 27, 37, 42, 44, 46, 48, 51, 54, 57, 60, 65, 67, 69, 72, 74, 76,
        79, 82, 84, 86, 91, 94, 97, 99, 102, 105, 107, 111, 114, 116, 118, 121, 123, 125,
        143, 146, 148, 151, 154, 157, 158, 160, 162, 165, 168, 171, 174, 177, 179, 183,
        186, 189, 192, 195, 198, 201, 207, 210, 213, 216, 219, 221, 223, 225, 227, 229, 231,
      ],
    },
    {
      rationale: 'Narrative or descriptive prose without an issue identity.',
      positions: [
        3, 26, 50, 53, 56, 59, 71, 78, 81, 88, 93, 96, 104, 110, 113, 145, 164, 167, 170,
        173, 176, 181, 182, 185, 188, 191, 194, 197, 200, 203, 206, 209, 212, 215, 218,
      ],
    },
    {
      rationale: 'Section heading, event label, or reading-order cross-link without an issue identity.',
      positions: [29, 62, 89, 101, 120, 127, 133, 150, 153, 156, 204],
    },
    {
      rationale: 'Empty Collects marker without an issue identity.',
      positions: [87],
    },
  ];
  const gapBlockPositions = [];

  function validateLedgerShape(candidateLedger) {
    assert.equal(candidateLedger.sourceUrl, 'https://www.comicbookherald.com/loki-reading-order/');
    assert.equal(candidateLedger.sourceRetrievedAt, '2026-08-27');
    assert.equal(candidateLedger.sourceGroupCount, 11);
    assert.equal(candidateLedger.sourceOccurrenceCount, candidateLedger.occurrences.length);
    assert.equal(
      candidateLedger.counts.exact
        + candidateLedger.counts.repeat
        + candidateLedger.counts.gap
        + candidateLedger.counts.exclusion,
      candidateLedger.sourceOccurrenceCount,
    );
    assert.match(candidateLedger.sourceBoundary, /No complete Best Comics or Essential Comics section exists/i);
    assert.match(candidateLedger.sourceBoundary, /full page is the correct owner-policy boundary/i);
    assert.equal(candidateLedger.boundaryEvidence.length, 3);
    assert.match(candidateLedger.boundaryEvidence[1].text, /incidental prose words/i);

    const positions = candidateLedger.occurrences.map((entry) => entry.position);
    assert.equal(new Set(positions).size, positions.length);
    assert.equal(
      new Set(candidateLedger.occurrences.map((entry) => entry.sourceGroup)).size,
      candidateLedger.sourceGroupCount,
    );
    assert.deepEqual(
      [...positions].sort((left, right) => left - right),
      Array.from({ length: candidateLedger.sourceOccurrenceCount }, (_, index) => index + 1),
    );
    const derivedCounts = {
      exact: 0,
      repeat: 0,
      gap: 0,
      exclusion: 0,
    };
    for (const entry of candidateLedger.occurrences) {
      derivedCounts[entry.disposition] += 1;
    }
    assert.deepEqual(derivedCounts, candidateLedger.counts);

    const exclusionPositions = exclusionClasses.flatMap((entry) => entry.positions);
    const expectedExactBlockPositions = Array.from(
      { length: candidateLedger.sourceOccurrenceCount },
      (_, index) => index + 1,
    ).filter((position) => !repeatPositions.includes(position)
      && !exclusionPositions.includes(position)
      && !gapBlockPositions.includes(position));
    const expectedCounts = {
      exact: expectedExactBlockPositions.length,
      repeat: repeatPositions.length,
      gap: gapBlockPositions.length,
      exclusion: exclusionPositions.length,
    };
    assert.deepEqual(candidateLedger.counts, expectedCounts);
    assert.deepEqual(candidateLedger.classificationSummary, {
      repeats: {
        rationale: 'Each occurrence contains only issue identities already named by an earlier source occurrence.',
        positions: repeatPositions,
      },
      gaps: {
        rationale: 'Provider lookup did not establish every issue identity in the source block.',
        positions: gapBlockPositions,
      },
      exclusions: exclusionClasses,
    });
    assert.deepEqual(
      candidateLedger.occurrences
        .filter((entry) => entry.disposition === 'exact')
        .map((entry) => entry.position),
      expectedExactBlockPositions,
    );
    assert.deepEqual(
      candidateLedger.occurrences
        .filter((entry) => entry.disposition === 'repeat')
        .map((entry) => entry.position),
      repeatPositions,
    );
    assert.deepEqual(
      candidateLedger.occurrences
        .filter((entry) => entry.disposition === 'gap')
        .map((entry) => entry.position),
      gapBlockPositions,
    );
    assert.deepEqual(
      candidateLedger.occurrences
        .filter((entry) => entry.disposition === 'exclusion')
        .map((entry) => entry.position),
      exclusionPositions.sort((left, right) => left - right),
    );

    const byText = new Map(candidateLedger.occurrences.map((entry) => [entry.sourceText, entry]));
    assert.equal(byText.get('Thor Epic Collection: The God of Thunder').disposition, 'exclusion');
    assert.equal(byText.get('Thor & Loki: Blood Brothers').disposition, 'exclusion');
    assert.equal(byText.get('Jack Kirby and Stan Lee launch Thor, Loki, and the Gods of Asgard into the Marvel Universe!').disposition, 'exclusion');
    assert.equal(byText.get('Loki centric issues can be found in:').disposition, 'exclusion');
    assert.equal(byText.get('Loki by Kibblesmith & Bazaldua').disposition, 'exclusion');
    assert.deepEqual(byText.get('Collects: Loki #1-4, Journey Into Mystery #85, Journey Into Mystery #112').repeatOfPositions, [2, 4, 25, 55]);
    assert.deepEqual(byText.get('Collects: Thor #173 to #183').repeatOfPositions, [38]);
    assert.deepEqual(byText.get('Collects: Loki (2019) #1 to #5, material from War of the Realms: Omega (2019) #1').repeatOfPositions, [214]);
    assert.deepEqual(byText.get('Thor #426 to #432, #440 to #442').issueReferences, [
      'Thor #426 to #432',
      'Thor #440 to #442',
    ]);

    for (const entry of candidateLedger.occurrences) {
      assert.equal(typeof entry.sourceText, 'string');
      assert.ok(entry.sourceText.length > 0);
      assert.equal(typeof entry.sourceReference, 'string');
      assert.ok(entry.sourceReference.length > 0);
      assert.equal(typeof entry.sourceGroup, 'string');
      assert.ok(entry.sourceGroup.length > 0);
      assert.ok([
        'exact',
        'repeat',
        'gap',
        'exclusion',
      ].includes(entry.disposition));
      if (entry.disposition === 'gap') {
        assert.equal(entry.providerSettlement.status, 'gap');
        assert.ok(entry.providerSettlement.unresolved.length > 0);
      }
      if (entry.disposition === 'exclusion') {
        assert.equal(typeof entry.exclusionReason, 'string');
        assert.ok(entry.exclusionReason.length > 0);
      }
      if (Array.isArray(entry.repeatOfPositions)) {
        assert.ok(entry.repeatOfPositions.every((position) => position < entry.position));
      }
      if (entry.disposition === 'repeat') {
        assert.ok(Array.isArray(entry.repeatOfPositions));
        assert.ok(entry.repeatOfPositions.length > 0);
      }
    }
  }

  assert.equal(inventoryRecord.centralDisposition, 'pilot-approved');
  assert.equal(inventoryRecord.deliveryStatus, 'shipped');
  assert.equal(inventoryRecord.metadataHorizonStatus, 'approved');
  assert.equal(inventoryRecord.sourceRetrievedAt, '2026-08-27');
  assert.equal(inventoryRecord.sourceContentSha256, ledger.sourceContentSha256);
  assert.match(inventoryRecord.reason, /830 issue and marker occurrences/i);
  assert.match(inventoryRecord.reason, /656 exact issue rows/i);
  assert.match(inventoryRecord.reason, /zero metadata gaps/i);
  assert.match(inventoryRecord.reason, /53 repeated issue occurrences/i);
  assert.match(inventoryRecord.reason, /121 exclusions/i);

  assert.doesNotThrow(() => validateLedgerShape(ledger));
  assert.equal(expandedLedger.sourceBlockCount, ledger.sourceOccurrenceCount);
  assert.equal(expandedLedger.sourceOccurrenceCount, expandedLedger.occurrences.length);
  assert.deepEqual(expandedLedger.counts, {
    exact: 656,
    repeat: 53,
    gap: 0,
    exclusion: 121,
  });
  assert.equal(
    Object.values(expandedLedger.counts).reduce((sum, value) => sum + value, 0),
    expandedLedger.sourceOccurrenceCount,
  );
  assert.deepEqual(
    expandedLedger.occurrences.map((entry) => entry.position),
    Array.from({ length: expandedLedger.sourceOccurrenceCount }, (_, index) => index + 1),
  );
  assert.deepEqual(
    [...new Set(expandedLedger.occurrences.map((entry) => entry.sourceBlockPosition))].sort(
      (left, right) => left - right,
    ),
    Array.from({ length: ledger.sourceOccurrenceCount }, (_, index) => index + 1),
  );
  assert.equal(
    expandedLedger.occurrences.filter((entry) => (
      entry.sourceBlockPosition === 149 && entry.disposition === 'exact'
    )).length,
    5,
  );
  for (const disposition of ['exact', 'repeat', 'gap', 'exclusion']) {
    const removed = JSON.parse(JSON.stringify(expandedLedger));
    removed.occurrences.splice(removed.occurrences.findIndex((entry) => entry.disposition === disposition), 1);
    assert.notEqual(removed.occurrences.length, expandedLedger.sourceOccurrenceCount);
  }

  for (const position of [1, 2, 4]) {
    const removed = JSON.parse(JSON.stringify(ledger));
    removed.occurrences.splice(removed.occurrences.findIndex((entry) => entry.position === position), 1);
    assert.throws(() => validateLedgerShape(removed));
  }

  const duplicated = JSON.parse(JSON.stringify(ledger));
  duplicated.occurrences.splice(3, 0, duplicated.occurrences[3]);
  assert.throws(() => validateLedgerShape(duplicated));
});

test('Loki publishes every settled exact issue without source gaps', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const packet = await readJson('scripts/data/cbh-packets/loki-reading-order.json');
  const mapping = await readJson('scripts/data/cbh-mappings/loki-reading-order.json');
  const report = await readJson('scripts/data/cbh-overlaps/loki-reading-order.json');
  const manifest = await readJson('src/data/curated-lists.json');
  const payload = await readJson('src/data/loki_reading_order.json');
  const markdown = await readFile(path.join(root, 'src/data/orders/loki-reading-order.md'), 'utf8');
  const inventoryRecord = inventory.find((record) => record.id === 'loki-reading-order');
  const manifestEntry = manifest.lists.find((entry) => entry.id === 'loki-reading-order');

  assert.doesNotThrow(() => validateFrozenPacket(packet, {
    expectedId: 'loki-reading-order',
    inventoryRecord,
    catalogEntries: manifest.lists,
  }));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  assert.equal(packet.sourceOccurrenceCount, 830);
  assert.equal(packet.rows.length, 656);
  assert.equal(packet.repeatedSourceReferences.length, 53);
  assert.equal(packet.sourceGaps?.length ?? 0, 0);
  assert.equal(packet.sourceGapResolutions.length, 18);
  assert.equal(packet.excludedSourceRows.length, 121);
  assert.ok(mapping.rows.every((row) => row.resolutionStatus === 'exact'));
  assert.equal(new Set(mapping.rows.map((row) => row.selectedIssueId)).size, 656);
  assert.ok(mapping.repeatedSourceReferences.every((entry) => entry.canonicalRow > 0));
  assert.equal(mapping.reviewStatus, 'approved');
  assert.equal(report.comparisonCount, 137);
  assert.equal(report.comparisons.filter((entry) => entry.relationship === 'exact').length, 0);
  assert.equal(manifestEntry.expect, 656);
  assert.equal(payload.count, 656);
  assert.equal(payload.placeholders, 0);
  assert.equal(payload.items.filter((item) => item.issueId > 0).length, 656);
  assert.equal(payload.items.filter((item) => item.issueId < 0).length, 0);
  assert.equal(payload.collections, 75);
  assert.deepEqual(
    [...new Set(payload.items.map((item) => item.collectedIn))],
    parseChecklist(markdown).headings.slice(1),
  );
  assert.match(markdown, /^## Journey Into Mystery \(1952\) 83-109$/m);
  assert.ok(packet.sourceGapResolutions.every((resolution) => (
    resolution.evidenceSources.some((source) => source.url.endsWith('/issues/302'))
  )));
});

test('Loki settled identities survive re-vendoring and import without collapsing', async () => {
  const markdown = await readFile(path.join(root, 'src/data/orders/loki-reading-order.md'), 'utf8');
  const mapping = await readJson('scripts/data/cbh-mappings/loki-reading-order.json');
  const payload = await readJson('src/data/loki_reading_order.json');
  const { entries, unresolved } = parseChecklist(markdown);
  const items = [...entries, ...unresolved].sort((left, right) => left.index - right.index).map((entry) => ({
    issueId: entry.issueId ?? placeholderId('loki-reading-order', entry.title, entry.sourceKey),
    title: entry.title,
    url: entry.url,
    collectedIn: entry.section,
    ...(entry.issueId == null ? { placeholder: true } : {}),
  }));
  let state = createList(createEmptyState(), { name: 'Loki re-vendor regression' });
  const listId = state.listOrder[0];
  state = addIssuesToList(state, listId, items).state;

  assert.equal(items.length, 656);
  assert.ok(items.every((item) => !item.title.includes('mrt:source-occurrence=')));
  assert.deepEqual(unresolved, []);
  assert.equal(mapping.sourceGaps?.length ?? 0, 0);
  assert.equal(new Set(items.map((item) => item.issueId)).size, 656);
  assert.deepEqual(
    items.map((item) => item.issueId),
    payload.items.map((item) => item.issueId),
  );
  assert.equal(state.lists[listId].itemIds.length, 656);
  assert.equal(items.filter((item) => item.placeholder).length, 0);
  assert.equal(
    placeholderId('unchanged-order', 'Existing unique placeholder'),
    placeholderId('unchanged-order', 'Existing unique placeholder', null),
  );
});

test('Loki settles all 18 issue #302 gaps with exact identities', async () => {
  const [ledger, expandedLedger, packet, mapping, report, catalog, payload, markdown] = await Promise.all([
    readJson('scripts/data/cbh-source-ledgers/loki-reading-order.json'),
    readJson('scripts/data/cbh-source-ledgers/loki-reading-order-expanded.json'),
    readJson('scripts/data/cbh-packets/loki-reading-order.json'),
    readJson('scripts/data/cbh-mappings/loki-reading-order.json'),
    readJson('scripts/data/cbh-overlaps/loki-reading-order.json'),
    readJson('src/data/catalog.json'),
    readJson('src/data/loki_reading_order.json'),
    readFile(path.join(root, 'src/data/orders/loki-reading-order.md'), 'utf8'),
  ]);
  const exactIssues = new Map([
    [368, 12369],
    [431, 37753],
    [434, 37755],
    [476, 37957],
    [533, 41108],
    [559, 41036],
    [601, 50888],
    [602, 50892],
    [603, 50926],
    [604, 50927],
    [605, 50928],
    [661, 62818],
    [689, 65894],
    [690, 66083],
    [691, 66263],
    [692, 66184],
    [693, 59526],
    [757, 74762],
  ]);
  const catalogEntry = catalog.lists.find((entry) => entry.id === 'loki-reading-order');
  const checklist = parseChecklist(markdown);
  assert.deepEqual(ledger.counts, { exact: 75, repeat: 39, gap: 0, exclusion: 118 });
  assert.deepEqual(expandedLedger.counts, { exact: 656, repeat: 53, gap: 0, exclusion: 121 });
  assert.equal(expandedLedger.sourceOccurrenceCount, 830);
  assert.deepEqual(
    packet.sourceGapResolutions.map((resolution) => resolution.sourcePosition),
    [...exactIssues.keys()],
  );
  assert.ok(packet.sourceGapResolutions.every((resolution) => (
    resolution.resolutionKind === 'exact-issue'
      && resolution.evidenceDigest === sourceGapResolutionDigestFor(resolution)
  )));
  assert.equal(
    digestCanonicalJson(packet.sourceGapResolutions),
    '59de316b6547f728eb75fd03ba8717ebb9cbf294f30404e31d02d5906e25962b',
  );
  assert.equal(
    digestCanonicalJson([...exactIssues.keys()]),
    '38d5002a8438cd41b66902444e0d20b504bcf36b9fb0efc1f453232410cc83bd',
  );
  for (const [sourcePosition, issueId] of exactIssues) {
    const row = mapping.rows.find((entry) => entry.sourcePosition === sourcePosition);
    const occurrence = expandedLedger.occurrences.find((entry) => entry.position === sourcePosition);
    const resolution = packet.sourceGapResolutions.find((entry) => entry.sourcePosition === sourcePosition);
    assert.equal(row?.selectedIssueId, issueId, `source position ${sourcePosition} has the wrong issue`);
    assert.equal(Number(occurrence?.issueId), issueId);
    assert.equal(resolution?.selectedIssueId, issueId);
  }
  assert.equal(packet.rows.length, 656);
  assert.equal(mapping.rows.length, 656);
  assert.equal(packet.sourceGaps?.length ?? 0, 0);
  assert.equal(mapping.sourceGaps?.length ?? 0, 0);
  assert.equal(packet.packetDigest, packetDigestFor(packet));
  assert.equal(mapping.relationshipReview.approvalDigest, approvalDigestFor(mapping.relationshipReview));
  const currentReport = await buildReportForMapping(
    path.join(root, 'scripts', 'data', 'cbh-mappings', 'loki-reading-order.json'),
  );
  assert.deepEqual(currentReport, report);
  assert.equal(payload.count, 656);
  assert.equal(payload.placeholders, 0);
  assert.deepEqual(payload.unresolved, []);
  assert.equal(checklist.entries.length, 656);
  assert.deepEqual(checklist.unresolved, []);
  assert.equal(catalogEntry.count, 656);
  assert.equal(catalogEntry.placeholderCount, 0);
  assert.equal(catalogEntry.emptyRecordCount, 2);
  assert.deepEqual(
    payload.items.filter((item) => item.detailsRefused).map((item) => item.issueId),
    [37753, 37755],
  );
  const baseState = createList(createEmptyState(), { name: 'Loki settlement' });
  const state = addIssuesToList(
    baseState,
    baseState.listOrder[0],
    payload.items.map((item) => ({ ...item, source: 'curated' })),
  ).state;
  assert.ok(!pendingIssueIds(state).includes(37753));
  assert.ok(!pendingIssueIds(state).includes(37755));
});

test('Silver Surfer settles all four issue #304 gaps without losing source positions', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const packet = await readJson('scripts/data/cbh-packets/silver-surfer-reading-order.json');
  const mapping = await readJson('scripts/data/cbh-mappings/silver-surfer-reading-order.json');
  const report = await readJson('scripts/data/cbh-overlaps/silver-surfer-reading-order.json');
  const manifest = await readJson('src/data/curated-lists.json');
  const catalog = await readJson('src/data/catalog.json');
  const generated = await readJson('src/data/silver_surfer_reading_order.json');
  const markdown = await readFile(path.join(root, 'src/data/orders/silver-surfer-reading-order.md'), 'utf8');
  const record = inventory.find((entry) => entry.id === 'silver-surfer-reading-order');
  const manifestEntry = manifest.lists.find((entry) => entry.id === 'silver-surfer-reading-order');
  const catalogEntry = catalog.lists.find((entry) => entry.id === 'silver-surfer-reading-order');
  const expectedOrderIds = historicalReadingChoiceManifest(manifest).lists
    .map((entry) => entry.id)
    .filter((id) => id !== 'silver-surfer-reading-order'
     && id !== 'the-complete-marvel-reading-order-guide-x-men-onslaught-reading-order'
     && id !== hawkeyeLaterId
     && id !== ironManCandidateId
     && id !== modernXMenCandidateId
     && id !== moonKnightCandidateId
     && id !== guardiansCandidateId
     && id !== 'the-defenders-reading-order'
     && id !== 'nick-fury-reading-order'
     && id !== xForceCandidateId
     && id !== inhumansCandidateId
     && id !== youngAvengersCandidateId
     && id !== 'marvel-2099'
     && id !== runawaysCandidateId
     && id !== 'mephisto-reading-order'
     && id !== 'miles-morales-spider-man-reading-order'
     && id !== 'spider-gwen-reading-order'
     && !['best-ultron-reading-order', 'winter-soldier-bucky-barnes-reading-order', 'donny-cates-marvel-universe-reading-order-2017', 'falcon-sam-wilson-captain-america-reading-order', 'the-vision-reading-order', 'emma-frost-reading-order', 'doctor-octopus-otto-octavius-reading-order', 'shadow-king-reading-order', 'thunderbolts-reading-order', 'nebula-reading-order', 'hope-summers-reading-order', 'x-23-reading-order', 'marvel-zombies-reading-order', 'silk-cindy-moon-reading-order', 'marvels-infinity-saga-gauntlet-wars-crusade-reading-order'].includes(id)
     && id !== 'spider-man-2099-reading-order'
     && id !== 'adam-warlock-reading-order'
     && id !== 'nebula-reading-order'
     && id !== 'ms-marvel-kamala-khan-reading-order'
     && id !== 'nova-reading-order'
     && id !== 'ultimate-spider-man-reading-order'
     && id !== 'planet-hulk-reading-order-and-greg-pak-hulk-comics-guide'
     && id !== 'shang-chi-master-of-kung-fu-reading-order' && id !== 'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order' && id !== 'namor-sub-mariner-reading-order' && id !== 'iron-fist-reading-order' && id !== 'mcu-prep-shang-chi-and-the-legend-of-the-ten-rings' && id !== 'mcu-prep-daredevil-born-again' && id !== 'mcu-prep-moon-knight' && id !== 'mcu-prep-thunderbolts' && id !== 'mcu-prep-eternals' && id !== 'mcu-prep-fantastic-four-first-steps' && id !== 'mcu-prep-spider-man-brand-new-day' && id !== 'mcu-prep-she-hulk' && id !== 'mcu-prep-ms-marvel' && id !== 'mcu-prep-captain-america-brave-new-world' && id !== 'mcu-prep-deadpool-and-wolverine' && id !== 'spider-man-no-way-home-owner-selected')
    .sort();
  const historicalLibrary = await historicalAgathaLibrarySnapshot();
  const reviewedLibraryDigest = await libraryDigestForScope(
    manifest,
    [
      'silver-surfer-reading-order',
      ironManCandidateId,
      modernXMenCandidateId,
      moonKnightCandidateId,
      'the-defenders-reading-order',
      xForceCandidateId,
      'nick-fury-reading-order',
      inhumansCandidateId,
      youngAvengersCandidateId,
      'marvel-2099',
      runawaysCandidateId,
      'adam-warlock-reading-order',
    ],
    historicalLibrary,
  );
  const regeneratedReport = await buildReportForMapping(
    path.join(root, 'scripts/data/cbh-mappings/silver-surfer-reading-order.json'),
    [],
    {
      ...historicalLibrary,
      excludedOrderIds: [
        'mcu-prep-thunderbolts', moonKnightCandidateId,
        'the-defenders-reading-order',
        xForceCandidateId,
        'nick-fury-reading-order',
        inhumansCandidateId,
        youngAvengersCandidateId,
        'marvel-2099',
        runawaysCandidateId,
        'adam-warlock-reading-order',
        'shadow-king-reading-order',
        'thunderbolts-reading-order', 'hope-summers-reading-order',
        'x-23-reading-order', 'silk-cindy-moon-reading-order', 'marvels-infinity-saga-gauntlet-wars-crusade-reading-order',
        'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order', 'mcu-prep-shang-chi-and-the-legend-of-the-ten-rings', 'mcu-prep-eternals', 'mcu-prep-fantastic-four-first-steps', 'mcu-prep-spider-man-brand-new-day', 'mcu-prep-she-hulk', 'mcu-prep-ms-marvel', 'mcu-prep-captain-america-brave-new-world',
      ],
    },
  );

  assert.equal(packet.sourceOccurrenceCount, 426);
  assert.equal(packet.rows.length, 295);
  assert.equal(packet.repeatedSourceReferences.length, 17);
  assert.equal(packet.sourceGaps?.length ?? 0, 0);
  assert.equal(packet.excludedSourceRows.length, 114);
  assert.equal(
    packet.rows.length
      + packet.repeatedSourceReferences.length
      + (packet.sourceGaps?.length ?? 0)
      + packet.excludedSourceRows.length,
    packet.sourceOccurrenceCount,
  );
  assert.equal(mapping.sourceGaps?.length ?? 0, 0);
  assert.deepEqual(
    packet.sourceGapResolutions.map(({ sourcePosition, resolutionKind }) => ({
      sourcePosition,
      resolutionKind,
    })),
    [
      { sourcePosition: 137, resolutionKind: 'source-exclusion' },
      { sourcePosition: 140, resolutionKind: 'source-exclusion' },
      { sourcePosition: 141, resolutionKind: 'exact-issue' },
      { sourcePosition: 318, resolutionKind: 'source-exclusion' },
    ],
  );
  assert.deepEqual(mapping.sourceGapResolutions, packet.sourceGapResolutions);
  assert.deepEqual(
    packet.excludedSourceRows
      .filter(({ sourcePosition }) => [137, 140, 318].includes(sourcePosition))
      .map(({ sourcePosition }) => sourcePosition),
    [137, 140, 318],
  );
  const parableTwo = mapping.rows.find(({ sourcePosition }) => sourcePosition === 141);
  assert.equal(parableTwo?.selectedIssueId, 43437);
  assert.equal(
    parableTwo?.marvelIssueUrl,
    'https://www.marvel.com/comics/issue/43437/silver_surfer_parable_1989_2',
  );
  assert.equal(record?.centralDisposition, 'pilot-approved');
  assert.equal(record?.deliveryStatus, 'shipped');
  assert.equal(manifestEntry?.expect, 295);
  assert.equal(catalogEntry?.count, 295);
  assert.equal(generated.count, 295);
  assert.equal(generated.placeholders, 0);
  assert.equal(generated.items.filter((item) => item.issueId > 0).length, 295);
  assert.equal(generated.items.filter((item) => item.issueId < 0).length, 0);
  assert.equal(generated.items.find((item) => item.issueId === 43437)?.number, '2');
  assert.equal(parseChecklist(markdown).entries.length, 295);
  assert.equal(parseChecklist(markdown).unresolved.length, 0);
  assert.equal(report.candidateCount, 295);
  assert.equal(report.comparisonCount, expectedOrderIds.length);
  assert.deepEqual(
    report.comparisons.map((comparison) => comparison.orderId).sort(),
    expectedOrderIds,
  );
  assert.deepEqual(
    report.comparisons.find((comparison) => comparison.orderId === 'loki-reading-order'),
    {
      orderId: 'loki-reading-order',
      relationship: 'partial',
      sharedCount: 17,
      sharedIds: [
        '16099', '6970', '6971', '6972', '6973', '20392', '20403', '20263',
        '20274', '61093', '66283', '66416', '66684', '67022', '68653', '68656', '66158',
      ],
    },
  );
  assert.equal(report.libraryDigest, reviewedLibraryDigest);
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  assert.deepEqual(report, regeneratedReport);
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: reviewedLibraryDigest,
    expectedOrderIds,
  }));
  assert.doesNotMatch(markdown, /\b(?:TODO|TBD|placeholder|implementation)\b/i);
});

test('the Captain Marvel packet preserves its legacy run boundary, exclusion, and source order evidence', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const packet = await readJson(`scripts/data/cbh-packets/${captainMarvelCandidateId}.json`);
  const mapping = await readJson(`scripts/data/cbh-mappings/${captainMarvelCandidateId}.json`);
  const report = await readJson(`scripts/data/cbh-overlaps/${captainMarvelCandidateId}.json`);
  const manifest = await readJson('src/data/curated-lists.json');
  const catalog = await readJson('src/data/catalog.json');
  const generated = await readJson('src/data/captain_marvel_ms_marvel_reading_order.json');
  const markdown = await readFile(path.join(root, 'src/data/orders/captain-marvel-ms-marvel-reading-order.md'), 'utf8');
  const parsed = parseChecklist(markdown);
  const record = inventory.find((candidate) => candidate.id === captainMarvelCandidateId);
  const reviewedLibraryDigest = await historicalReportLibraryDigest(
    manifest,
    [captainMarvelCandidateId, 'punisher-reading-order', magnetoCandidateId, runawaysCandidateId],
    await historicalAgathaLibrarySnapshot(),
  );

  assert.equal(record.centralDisposition, 'pilot-approved');
  assert.equal(record.deliveryStatus, 'shipped');
  assert.equal(record.metadataHorizonStatus, 'approved');
  assert.deepEqual(record.catalogIds, [captainMarvelCandidateId]);
  assert.match(
    record.reason,
    /599 issue occurrences as 527 exact rows, 71 repeats, and 1 owner-authorized non-existent-identity exclusion/i,
  );
  assert.doesNotThrow(() => validateFrozenPacket(packet, {
    expectedId: captainMarvelCandidateId,
    inventoryRecord: record,
    catalogEntries: manifest.lists,
  }));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  assert.equal(report.libraryDigest, reviewedLibraryDigest);
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: reviewedLibraryDigest,
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }));

  assert.equal(packet.sourceOccurrenceCount, 599);
  assert.equal(packet.rows.length, 527);
  assert.equal(packet.repeatedSourceReferences.length, 71);
  assert.equal(packet.sourceGaps, undefined);
  assert.deepEqual(packet.excludedSourceRows, [{
    sourcePosition: 548,
    sourceIssueReference: 'Captain Marvel #130',
    reason: 'Owner-authorized exclusion after closed issue #290 confirmed that this explicit source occurrence names no existing comic identity.',
    decisionScope: 'owner-authorized non-existent identity',
  }]);
  assert.equal(mapping.rows.length, 527);
  assert.equal(report.candidateCount, 527);
  assert.equal(report.comparisonCount, 157);
  assert.equal(report.comparisons.filter((comparison) => comparison.relationship !== 'none').length, 30);
  assert.equal(generated.count, 527);
  assert.equal(generated.placeholders, 0);
  assert.deepEqual(generated.unresolved, []);
  assert.equal(generated.items.filter((item) => item.issueId > 0).length, 527);
  assert.equal(generated.items.filter((item) => item.issueId < 0).length, 0);
  assert.equal(parsed.entries.length, 527);
  assert.deepEqual(parsed.unresolved, []);
  assert.doesNotMatch(markdown, /^- \[ \] Captain Marvel #130$/m);
  const catalogEntry = catalog.lists.find((entry) => entry.id === captainMarvelCandidateId);
  assert.equal(catalogEntry.count, 527);
  assert.equal(catalogEntry.coverIssueId, 15423);
  assert.deepEqual(
    generated.items.filter((item) => item.issueId > 0).map((item) => String(item.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
});

test('the Deadpool Best of guide preserves its source groups, repeats, MAX exclusions, and complete-library approval', async () => {
  const packet = await readJson('scripts/data/cbh-packets/deadpool-best-of.json');
  const mapping = await readJson('scripts/data/cbh-mappings/deadpool-best-of.json');
  const report = await readJson('scripts/data/cbh-overlaps/deadpool-best-of.json');
  const generated = await readJson('src/data/deadpool_best_of.json');
  const markdown = await readFile(path.join(root, 'src/data/orders/deadpool-best-of.md'), 'utf8');
  const reviewedLibraryDigest = report.libraryDigest;

  assert.equal(packet.sourceOccurrenceCount, 56);
  assert.equal(packet.rows.length, 38);
  assert.equal(packet.sourceGaps, undefined);
  assert.equal(packet.repeatedSourceReferences.length, 16);
  assert.deepEqual(
    packet.repeatedSourceReferences.map((entry) => [entry.sourcePosition, entry.canonicalRow]),
    Array.from({ length: 16 }, (_, index) => [index + 41, index + 23]),
  );
  assert.deepEqual(
    packet.excludedSourceRows.map((row) => [row.sourcePosition, row.sourceIssueReference]),
    [
      [21, 'Deadpool MAX (2010) #1'],
      [22, 'Deadpool MAX (2010) #2'],
    ],
  );
  assert.ok(packet.excludedSourceRows.every(
    (row) => row.decisionScope === 'Owner-authorized Marvel MAX exclusion',
  ));
  assert.deepEqual(
    packet.sourceGapResolutions.map((resolution) => [
      resolution.sourcePosition,
      resolution.resolutionKind,
    ]),
    [[21, 'source-exclusion'], [22, 'source-exclusion']],
  );
  assert.ok(packet.sourceGapResolutions.every((resolution) => (
    resolution.evidenceDigest === sourceGapResolutionDigestFor(resolution)
    && resolution.evidenceSources.some((source) => source.url.endsWith('/issues/275'))
    && resolution.evidenceSources.some((source) => /\/issue\/322(?:19|28)\//.test(source.url))
  )));
  assert.equal(new Set([
    ...packet.rows,
    ...packet.repeatedSourceReferences,
    ...packet.sourceGapResolutions.map((resolution) => ({
      sourceRangeReference: resolution.previousSourceRangeReference,
    })),
  ].map((entry) => entry.sourceRangeReference)).size, 13);
  assert.deepEqual(mapping.excludedSourceRows, packet.excludedSourceRows);
  assert.deepEqual(mapping.sourceGapResolutions, packet.sourceGapResolutions);
  assert.equal(mapping.sourceGaps, undefined);
  assert.deepEqual(sourcePositionsForPacket(packet), mapping.rows.map((row) => row.sourcePosition));
  // The live guide composes the owner's seven additions after the reviewed 38 source rows; the
  // historical replay removes exactly those and must reproduce the sealed pre-addition payload.
  assert.equal(generated.count, 45);
  assert.equal(parseChecklist(markdown).entries.length, 45);
  const sealed = JSON.parse(beforeDeadpoolAdditionsPayloadText(JSON.stringify(generated)));
  assert.equal(sealed.count, 38);
  assert.equal(sealed.items.length, 38);
  assert.deepEqual(sealed.items.map((item) => String(item.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)));
  assert.equal(generated.placeholders, 0);
  assert.deepEqual(generated.unresolved, []);
  assert.ok(generated.items.every((item) => !item.title.startsWith('Deadpool MAX')));
  assert.equal(report.candidateCount, 38);
  assert.equal(report.comparisonCount, 224);
  assert.equal(report.libraryDigest, '4efdd7caa17e18dbb9505b82c0213f7097bf2f4b1cfaec277fce68f9466b19e0');
  assert.equal(report.reportDigest, 'c9e6ed4fc31ae7765e2ffcfd93c541e35f8ca7f9f3074fa44c73eb2bea3d0e4a');
  assert.equal(mapping.relationshipReview.reportDigest, report.reportDigest);
  assert.equal(mapping.relationshipReview.approvalDigest,
    '8288ac03a6914cfbad5bdae43dcaddd2c4f60a6cf3f22cd36f5f9da18e64d291');
  assert.deepEqual(
    report.comparisons.find((comparison) => comparison.orderId === 'guardians-of-the-galaxy-reading-order'),
    {
      orderId: 'guardians-of-the-galaxy-reading-order',
      sharedCount: 0,
      sharedIds: [],
      relationship: 'none',
    },
  );
  assert.deepEqual(
    report.comparisons.filter((comparison) => comparison.relationship !== 'none'),
    [],
  );
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: reviewedLibraryDigest,
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }));
  assert.deepEqual(parseChecklist(markdown).headings.slice(1), [
    '1. Deadpool - The Joe Kelly Run',
    '2. Deadpool Classic Omnibus Vol. 1',
    '3. Cable & Deadpool',
    '4. Deadpool: The Adamantium Collection',
    '5. Deadpool - The Daniel Way Run',
    '6. Uncanny X-Force - The Rick Remender Run',
    '8. Deadpool (Marvel NOW!) - The Gerry Duggan and Brian Posehn run',
    '9. Deadpool Minibus',
  ]);
  assert.equal(new Set(generated.items.map((item) => item.collectedIn).filter(Boolean)).size, 8);
});

test('the character inventory rejects incomplete evidence and source sets', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const missingField = inventory.map((record) => ({ ...record }));
  delete missingField[0].sourceContentSha256;
  assert.throws(() => validateInventoryState(missingField), /sourceContentSha256/i);
  assert.throws(() => validateInventoryState(inventory.slice(0, -1)), /exactly 147 records/i);
  assert.throws(
    () => validateInventoryState([
      ...inventory.slice(0, -1),
      { ...inventory[0], position: 147 },
    ]),
    /duplicate inventory id/i,
  );
});

test('Iron Man ships with its exact boundary and generated surfaces', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const manifest = await readJson('src/data/curated-lists.json');
  const catalog = await readJson('src/data/catalog.json');
  const packet = await readJson(`scripts/data/cbh-packets/${ironManCandidateId}.json`);
  const mapping = await readJson(`scripts/data/cbh-mappings/${ironManCandidateId}.json`);
  const report = await readJson(`scripts/data/cbh-overlaps/${ironManCandidateId}.json`);
  const generated = await readJson('src/data/iron_man_reading_order.json');
  const record = inventory.find((candidate) => candidate.id === ironManCandidateId);
  const parsed = parseChecklist(await readFile(
    path.join(root, `src/data/orders/${ironManCandidateId}.md`),
    'utf8',
  ));

  assert.equal(record.centralDisposition, 'pilot-approved');
  assert.equal(record.deliveryStatus, 'shipped');
  assert.equal(record.metadataHorizonStatus, 'approved');
  assert.deepEqual(record.catalogIds, [ironManCandidateId]);
  assert.match(record.reason, /815 occurrences representing 813 source identities/i);
  assert.match(record.reason, /leaving 811 canonical rows/i);
  for (const required of [
    'Tony Stark: Iron Man (2018) #15/#16',
    'Crimson Dynamo #1-4',
    'Iron Man: Viva Las Vegas #3-4',
    'Iron Man Legacy #2, #5, and #10',
    'Crimson Dynamo #5-6 ids 309 and 293 remain provenance only',
  ]) {
    assert.match(record.reason, new RegExp(required.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  const manifestEntry = manifest.lists.find((entry) => entry.id === ironManCandidateId);
  const catalogEntry = catalog.lists.find((entry) => entry.id === ironManCandidateId);
  const ironMan2020ManifestEntry = manifest.lists.find((entry) => entry.id === 'iron-man-2020');
  const ironMan2020CatalogEntry = catalog.lists.find((entry) => entry.id === 'iron-man-2020');
  assert.ok(manifestEntry);
  assert.ok(catalogEntry);
  assert.ok(ironMan2020ManifestEntry);
  assert.ok(ironMan2020CatalogEntry);
  assert.equal(manifestEntry.out, 'iron_man_reading_order.json');
  assert.equal(manifestEntry.expect, 811);
  assert.equal(manifestEntry.type, 'character-run');
  assert.equal(manifestEntry.spotlightKind, 'complete-guide');
  assert.equal(catalogEntry.file, 'iron_man_reading_order.json');
  assert.equal(catalogEntry.count, 811);
  assert.equal(catalogEntry.type, 'character-run');
  assert.equal(catalogEntry.spotlightKind, 'complete-guide');
  assert.equal(ironMan2020ManifestEntry.out, 'iron_man_2020.json');
  assert.equal(ironMan2020ManifestEntry.expect, 18);
  assert.equal(ironMan2020CatalogEntry.file, 'iron_man_2020.json');
  assert.equal(ironMan2020CatalogEntry.count, 18);
  for (const relativePath of [
    `scripts/data/cbh-packets/${ironManCandidateId}.json`,
    `scripts/data/cbh-mappings/${ironManCandidateId}.json`,
    `scripts/data/cbh-overlaps/${ironManCandidateId}.json`,
    `src/data/orders/${ironManCandidateId}.md`,
    'src/data/iron_man_reading_order.json',
  ]) {
    await assert.doesNotReject(() => readFile(path.join(root, relativePath), 'utf8'));
  }

  // The 815-occurrence source boundary reduces to 811 canonical rows: two later
  // occurrences repeat an earlier Tony Stark: Iron Man #15/#16 read, and two
  // solicited-but-never-published Viva Las Vegas #3/#4 rows are excluded, so
  // 815 - 2 repeats - 2 excluded = 811 distinct issues placed once each.
  assert.equal(packet.sourceOccurrenceCount, 815);
  assert.equal(packet.rows.length, 811);
  assert.equal(packet.expectedCount, 811);
  assert.deepEqual(
    packet.repeatedSourceReferences.map((entry) => (
      [entry.sourcePosition, entry.canonicalRow, entry.sourceIssueReference]
    )),
    [
      [716, 706, 'Tony Stark: Iron Man #15'],
      [717, 707, 'Tony Stark: Iron Man #16'],
    ],
  );
  assert.deepEqual(
    packet.excludedSourceRows.map((entry) => [entry.sourcePosition, entry.sourceIssueReference]),
    [
      [507, 'Iron Man: Viva Las Vegas #3'],
      [508, 'Iron Man: Viva Las Vegas #4'],
    ],
  );

  const ledger = packet.sourceReview.metadataGapLedger;
  assert.equal(ledger.settlementIssue, 'https://github.com/raymond-nassar/recap-page/issues/245');
  assert.equal(ledger.settledAt, '2026-09-06');
  assert.deepEqual(
    {
      sourceOccurrenceCount: ledger.sourceOccurrenceCount,
      distinctSourceIdentityCount: ledger.distinctSourceIdentityCount,
      canonicalRowCount: ledger.canonicalRowCount,
    },
    {
      sourceOccurrenceCount: packet.sourceOccurrenceCount,
      distinctSourceIdentityCount: packet.rows.length + packet.excludedSourceRows.length,
      canonicalRowCount: mapping.rows.length,
    },
  );
  assert.deepEqual(
    ledger.historicalFailedLookups.map((entry) => [
      entry.sourcePosition,
      entry.sourceIssueReference,
      entry.disposition,
      entry.selectedIssueId ?? null,
    ]),
    [
      [425, 'Crimson Dynamo #1', 'resolved-exact-identity', 72824],
      [426, 'Crimson Dynamo #2', 'resolved-exact-identity', 72825],
      [427, 'Crimson Dynamo #3', 'resolved-exact-identity', 391],
      [428, 'Crimson Dynamo #4', 'resolved-exact-identity', 390],
      [507, 'Iron Man: Viva Las Vegas #3', 'excluded-never-published', null],
      [508, 'Iron Man: Viva Las Vegas #4', 'excluded-never-published', null],
      [569, 'Iron Man Legacy #2', 'resolved-exact-identity', 30104],
      [572, 'Iron Man Legacy #5', 'resolved-exact-identity', 30107],
      [577, 'Iron Man Legacy #10', 'resolved-exact-identity', 30101],
    ],
  );

  const expectedOwnerIdentities = [
    ['Crimson Dynamo #1', 72824, 'historical-gap-resolution'],
    ['Crimson Dynamo #2', 72825, 'historical-gap-resolution'],
    ['Crimson Dynamo #3', 391, 'historical-gap-resolution'],
    ['Crimson Dynamo #4', 390, 'historical-gap-resolution'],
    ['Crimson Dynamo #5', 309, 'verified-outside-accepted-source-boundary'],
    ['Crimson Dynamo #6', 293, 'verified-outside-accepted-source-boundary'],
    ['Iron Man: Viva Las Vegas #1', 21234, 'published-series-boundary-evidence'],
    ['Iron Man: Viva Las Vegas #2', 21377, 'published-series-boundary-evidence'],
    ['Tony Stark: Iron Man #15', 70799, 'canonical-and-repeated-source-identity'],
    ['Tony Stark: Iron Man #16', 70800, 'canonical-and-repeated-source-identity'],
    ['Iron Man Legacy #2', 30104, 'historical-gap-resolution'],
    ['Iron Man Legacy #5', 30107, 'historical-gap-resolution'],
    ['Iron Man Legacy #10', 30101, 'historical-gap-resolution'],
  ];
  assert.deepEqual(
    ledger.ownerSuppliedIdentities.map((entry) => [
      entry.sourceIssueReference,
      entry.selectedIssueId,
      entry.evidenceRole,
    ]),
    expectedOwnerIdentities,
  );

  const canonicalPositions = sourcePositionsForPacket(packet);
  assert.deepEqual(canonicalPositions, mapping.rows.map((row) => row.sourcePosition));
  const mappingByPosition = new Map(mapping.rows.map((row) => [row.sourcePosition, row]));
  const repeatByPosition = new Map(
    packet.repeatedSourceReferences.map((entry) => [entry.sourcePosition, entry]),
  );
  const exclusionByPosition = new Map(
    packet.excludedSourceRows.map((entry) => [entry.sourcePosition, entry]),
  );
  const productIssueIds = new Set([
    ...mapping.rows.map((row) => String(row.selectedIssueId)),
    ...parsed.entries.map((entry) => String(entry.issueId)),
    ...generated.items.map((item) => String(item.issueId)),
  ]);

  for (const entry of ledger.historicalFailedLookups) {
    if (entry.disposition === 'resolved-exact-identity') {
      const row = mappingByPosition.get(entry.sourcePosition);
      assert.equal(row?.sourceIssueReference, entry.sourceIssueReference);
      assert.equal(String(row?.selectedIssueId), String(entry.selectedIssueId));
    } else {
      const exclusion = exclusionByPosition.get(entry.sourcePosition);
      assert.equal(exclusion?.sourceIssueReference, entry.sourceIssueReference);
      assert.equal(entry.selectedIssueId, undefined);
    }
  }

  for (const entry of ledger.ownerSuppliedIdentities) {
    if (entry.evidenceRole === 'verified-outside-accepted-source-boundary') {
      assert.equal(entry.canonicalSourcePosition, undefined);
      assert.equal(entry.repeatedSourcePosition, undefined);
      assert.equal(packet.rows.some((row) => row.sourceIssueReference === entry.sourceIssueReference), false);
      assert.equal(
        packet.rows.some((row) => String(row.candidateIssueId) === String(entry.selectedIssueId)),
        false,
      );
      assert.equal(mapping.rows.some((row) => row.sourceIssueReference === entry.sourceIssueReference), false);
      assert.equal(productIssueIds.has(String(entry.selectedIssueId)), false);
      continue;
    }

    const row = mappingByPosition.get(entry.canonicalSourcePosition);
    assert.equal(row?.sourceIssueReference, entry.sourceIssueReference);
    assert.equal(String(row?.selectedIssueId), String(entry.selectedIssueId));

    if (entry.evidenceRole === 'published-series-boundary-evidence') {
      assert.deepEqual(
        entry.supportsExcludedSourcePositions,
        packet.excludedSourceRows.map((excluded) => excluded.sourcePosition),
      );
      continue;
    }

    if (entry.evidenceRole === 'canonical-and-repeated-source-identity') {
      const repeat = repeatByPosition.get(entry.repeatedSourcePosition);
      assert.equal(repeat?.sourceIssueReference, entry.sourceIssueReference);
      assert.equal(canonicalPositions[repeat.canonicalRow - 1], entry.canonicalSourcePosition);
    }
  }

  assert.doesNotThrow(() => validateFrozenPacket(packet, {
    expectedId: ironManCandidateId,
    inventoryRecord: record,
    catalogEntries: manifest.lists,
  }));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: report.libraryDigest,
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }));
  assert.equal(mapping.rows.length, 811);
  assert.equal(new Set(mapping.rows.map((row) => String(row.selectedIssueId))).size, 811);
  assert.ok(mapping.rows.every((row) => row.resolutionStatus === 'exact'));
  assert.deepEqual(
    mapping.rows.map((row) => row.sourceIssueReference),
    packet.rows.map((row) => row.sourceIssueReference),
  );

  assert.deepEqual(
    parsed.entries.map((entry) => String(entry.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
  assert.deepEqual(
    generated.items.map((item) => String(item.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
  assert.equal(generated.count, 811);
  assert.equal(generated.items.length, 811);
});

test('Wolverine original gap settlement preserves its reviewed boundary and exact results', () => {
  const readPublished = (file) => JSON.parse(readPreSuccessorWolverinePublication(file));
  const inventory = readPublished('scripts/data/cbh-character-inventory.json');
  const manifest = readPublished('src/data/curated-lists.json');
  const catalog = readPublished('src/data/catalog.json');
  const packet = readPublished(`scripts/data/cbh-packets/${wolverineCandidateId}.json`);
  const mapping = readPublished(`scripts/data/cbh-mappings/${wolverineCandidateId}.json`);
  const report = readPublished(`scripts/data/cbh-overlaps/${wolverineCandidateId}.json`);
  const generated = readPublished('src/data/wolverine_reading_order.json');
  const markdown = readPreSuccessorWolverinePublication(`src/data/orders/${wolverineCandidateId}.md`);
  const parsed = parseChecklist(markdown, { legacyIdentityKeys: true });
  const record = inventory.find((candidate) => candidate.id === wolverineCandidateId);
  const manifestEntry = manifest.lists.find((entry) => entry.id === wolverineCandidateId);
  const catalogEntry = catalog.lists.find((entry) => entry.id === wolverineCandidateId);
  const ledger = packet.sourceReview.metadataGapLedger;

  assert.equal(mapping.placeholderIdentityMode, 'title');
  assert.equal(repairWolverineChecklist(buildMarkdown(mapping)), markdown.replace(/\r\n/g, '\n'));
  assert.equal(repairWolverineChecklist(markdown.replace(/\r\n/g, '\n'), { undo: true }), buildMarkdown(mapping));
  assert.deepEqual(ledger.classificationCounts, {
    exact: 15,
    repeat: 3,
    availabilityOnly: 27,
    sourceSemantic: 10,
    postBoundary: 5,
  });
  assert.deepEqual(ledger.structuralCounts, {
    sourceOccurrenceCount: 1328,
    canonicalRowCount: 451,
    repeatedSourceReferenceCount: 71,
    excludedSourceRowCount: 50,
    retainedGapCount: 756,
    publishedItemCount: 1207,
  });
  assert.equal(ledger.settlementIssue, 'https://github.com/raymond-nassar/recap-page/issues/262');
  assert.equal(ledger.settledAt, '2026-09-06');
  assert.equal(ledger.settledReferences.length, 60);
  assert.equal(ledger.settledReferenceDigest, digestCanonicalJson(ledger.settledReferences));
  assert.equal(
    ledger.settledReferences.filter((entry) => entry.classification === 'availability-only').length,
    27,
  );
  assert.equal(
    ledger.settledReferences.filter((entry) => entry.representation === 'retained-provenance').length,
    25,
  );
  assert.equal(
    ledger.settledReferences.filter((entry) => entry.classification === 'post-boundary').length,
    5,
  );

  const expectedExactClassifications = [
    [132, 108820], [136, 62695], [161, 41003], [212, 88616], [240, 66659],
    [241, 62690], [612, 16600], [687, 27620], [711, 28103], [712, 29945],
    [733, 33554], [954, 40087], [1100, 50983], [1101, 51050], [1276, 66283],
  ];
  assert.deepEqual(
    ledger.settledReferences
      .filter((entry) => entry.classification === 'exact')
      .map((entry) => [entry.sourcePosition, entry.selectedIssueId]),
    expectedExactClassifications,
  );
  for (const [sourcePosition, selectedIssueId] of expectedExactClassifications) {
    if (sourcePosition === 954) continue;
    assert.equal(
      mapping.rows.find((row) => row.sourcePosition === sourcePosition)?.selectedIssueId,
      selectedIssueId,
    );
  }
  assert.equal(
    mapping.rows.filter((row) => Number(row.selectedIssueId) === 40087).length,
    1,
  );
  const repeat278 = packet.repeatedSourceReferences.find((entry) => entry.sourcePosition === 278);
  const repeat954 = packet.repeatedSourceReferences.find((entry) => entry.sourcePosition === 954);
  const canonicalPositions = sourcePositionsForPacket(packet);
  assert.equal(canonicalPositions[repeat278.canonicalRow - 1], 136);
  assert.equal(canonicalPositions[repeat954.canonicalRow - 1], 819);
  assert.equal(mapping.rows[repeat954.canonicalRow - 1].selectedIssueId, 40087);

  assert.deepEqual(
    packet.excludedSourceRows
      .filter((entry) => [277, 313].includes(entry.sourcePosition))
      .map((entry) => [entry.sourcePosition, entry.decisionScope]),
    [
      [277, 'wolverine-metadata-gap-repeat'],
      [313, 'wolverine-metadata-gap-repeat'],
    ],
  );
  assert.deepEqual(
    packet.excludedSourceRows
      .filter((entry) => entry.decisionScope === 'owner-authorized-unavailable-exclusion')
      .map((entry) => entry.sourcePosition),
    [917, 918],
  );
  assert.deepEqual(
    packet.excludedSourceRows
      .filter((entry) => entry.decisionScope === 'wolverine-source-semantic-exclusion')
      .map((entry) => entry.sourcePosition),
    [260, 261, 279, 534, 554, 919, 1222, 1223, 1240, 1282],
  );

  const settledAvailabilityGaps = packet.sourceGaps.filter((gap) => (
    ledger.settledReferences.some((entry) => (
      entry.sourcePosition === gap.sourcePosition
      && entry.representation === 'retained-provenance'
    ))
  ));
  assert.equal(settledAvailabilityGaps.length, 25);
  assert.ok(settledAvailabilityGaps.every((gap) => (
    gap.kind === 'published-metadata-gap'
      && gap.status === 'open'
      && /provider availability only/i.test(gap.auditBasis)
      && !/never existed|nonexistent/i.test(gap.auditBasis)
      && gap.evidenceSources.some((source) => source.url === ledger.settlementComment)
  )));

  assert.equal(packet.sourceGapResolutions.length, 29);
  assert.ok(packet.sourceGapResolutions.every((resolution) => (
    sourceGapResolutionDigestFor(resolution) === resolution.evidenceDigest
  )));
  assert.equal(
    packet.sourceGapResolutions.filter((entry) => entry.resolutionKind === 'exact-issue').length,
    14,
  );
  assert.equal(
    packet.sourceGapResolutions.filter((entry) => entry.resolutionKind === 'canonical-repeat').length,
    2,
  );
  assert.equal(
    packet.sourceGapResolutions.filter((entry) => entry.resolutionKind === 'source-exclusion').length,
    13,
  );

  const allSourcePositions = [
    ...canonicalPositions,
    ...packet.repeatedSourceReferences.map((entry) => entry.sourcePosition),
    ...packet.excludedSourceRows.map((entry) => entry.sourcePosition),
    ...packet.sourceGaps.map((entry) => entry.sourcePosition),
  ].sort((left, right) => left - right);
  assert.deepEqual(allSourcePositions, Array.from({ length: 1328 }, (_, index) => index + 1));
  assert.doesNotThrow(() => validateFrozenPacket(packet, {
    expectedId: wolverineCandidateId,
    inventoryRecord: record,
    catalogEntries: manifest.lists,
  }));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => assertMappingMatchesPacketOccurrences(packet, mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: report.libraryDigest,
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }));

  assert.equal(record.deliveryStatus, 'shipped');
  assert.match(record.reason, /516 exact rows/i);
  assert.equal(manifestEntry.expect, 1272);
  assert.equal(catalogEntry.count, 1272);
  assert.equal(catalogEntry.placeholderCount, 756);
  assert.equal(generated.count, 1272);
  assert.equal(generated.items.length, 1272);
  assert.equal(generated.placeholders, 756);
  assert.equal(generated.unresolved.length, 756);
  assert.equal(parsed.entries.length, 516);
  assert.equal(parsed.unresolved.length, 756);
  const retainedPlaceholderIds = packet.sourceGaps
    .slice()
    .sort((left, right) => left.sourcePosition - right.sourcePosition)
    .map((gap) => [
      gap.sourceIssueReference,
      placeholderId(wolverineCandidateId, gap.sourceIssueReference),
    ]);
  const serializedRetainedIds = JSON.stringify(retainedPlaceholderIds);
  assert.equal(retainedPlaceholderIds.length, 756);
  assert.equal(Buffer.byteLength(serializedRetainedIds, 'utf8'), 29635);
  assert.equal(
    createHash('sha256').update(serializedRetainedIds, 'utf8').digest('hex'),
    '46c7c305a8a4df1f9c89b258b3ce07c3f7be521d9d3f9220c055222d4e3007f5',
  );
  assert.deepEqual(retainedPlaceholderIds[0], ['Iron Fist #15', -559201242]);
  assert.deepEqual(retainedPlaceholderIds.at(-1), ['Dead Man Logan #1', -780461888]);
  assert.deepEqual(
    parsed.unresolved.map((entry) => entry.sourceKey ?? null),
    Array.from({ length: 756 }, () => null),
  );
  assert.deepEqual(
    repairWolverineTitles(generated, { undo: true }).items
      .filter((item) => item.placeholder)
      .map((item) => [item.title, item.issueId]),
    retainedPlaceholderIds,
  );
  assert.deepEqual(
    parsed.unresolved.map((entry) => [
      entry.legacyIdentityKey ?? entry.title,
      placeholderId(wolverineCandidateId, entry.legacyIdentityKey ?? entry.title, entry.sourceKey),
    ]),
    retainedPlaceholderIds,
  );
  assert.equal(parsed.unresolved.filter((entry) => entry.legacyIdentityKey != null).length, 25);
  assert.deepEqual(
    parsed.unresolved.map((entry) => entry.title),
    generated.unresolved.map((entry) => entry.title),
  );
  assert.deepEqual(
    generated.items
      .filter((item) => !item.placeholder)
      .map((item) => String(item.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
  assert.ok([62695, 41003].every((issueId) => (
    generated.items.some((item) => item.issueId === issueId && item.placeholder !== true)
  )));
  assert.deepEqual(
    parsed.entries.map((entry) => String(entry.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );

  const postBoundaryReferences = new Set(
    ledger.settledReferences
      .filter((entry) => entry.classification === 'post-boundary')
      .map((entry) => entry.sourceIssueReference),
  );
  assert.equal(postBoundaryReferences.size, 5);
  assert.equal([
    ...packet.rows,
    ...packet.repeatedSourceReferences,
    ...packet.excludedSourceRows,
    ...packet.sourceGaps,
  ].some((entry) => postBoundaryReferences.has(entry.sourceIssueReference)), false);
});

test('Hulk settles every reviewed source position without substituting excluded identities', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const manifest = await readJson('src/data/curated-lists.json');
  const catalog = await readJson('src/data/catalog.json');
  const packet = await readJson(`scripts/data/cbh-packets/${hulkCandidateId}.json`);
  const mapping = await readJson(`scripts/data/cbh-mappings/${hulkCandidateId}.json`);
  const report = await readJson(`scripts/data/cbh-overlaps/${hulkCandidateId}.json`);
  const generated = await readJson('src/data/question_of_the_week_do_you_have_a_hulk_reading_order.json');
  const record = inventory.find((candidate) => candidate.id === hulkCandidateId);
  const reviewedLibraryDigest = report.libraryDigest;

  assert.equal(record.centralDisposition, 'pilot-approved');
  assert.equal(record.deliveryStatus, 'shipped');
  assert.equal(record.metadataHorizonStatus, 'approved');
  assert.match(record.reason, /1,149 distinct verified issues/i);
  assert.match(record.reason, /zero open provider gaps/i);
  assert.match(record.reason, /18 explicit exclusions/i);
  assert.doesNotThrow(() => validateFrozenPacket(packet, {
    expectedId: hulkCandidateId,
    inventoryRecord: record,
    catalogEntries: withoutLaterCreatorRuns(manifest.lists),
  }));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: reviewedLibraryDigest,
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }));

  assert.equal(packet.sourceOccurrenceCount, 1242);
  assert.equal(packet.rows.length, 1149);
  assert.equal(packet.repeatedSourceReferences.length, 75);
  assert.deepEqual(packet.sourceGaps ?? [], []);
  assert.deepEqual(packet.excludedSourceRows.map((entry) => entry.sourcePosition), [
    118, 119, 121, 155, 156, 229, 318, 445, 487, 488, 523, 591, 597, 734, 735, 854, 867, 883,
  ]);
  assert.equal(packet.sourceGapResolutions.length, 19);
  assert.equal(packet.sourceGapResolutions.filter((entry) => entry.resolutionKind === 'exact-issue').length, 9);
  assert.equal(packet.sourceGapResolutions.filter((entry) => entry.resolutionKind === 'source-exclusion').length, 10);
  assert.deepEqual(
    packet.sourceGapResolutions
      .filter((entry) => entry.resolutionKind === 'source-exclusion')
      .map((entry) => [entry.sourcePosition, entry.decisionScope]),
    [
      [118, 'Owner-authorized Marvel Unlimited exclusion'],
      [119, 'Owner-authorized Marvel Unlimited exclusion'],
      [155, 'Owner-authorized Marvel Unlimited exclusion'],
      [156, 'Owner-authorized Marvel Unlimited exclusion'],
      [229, 'Owner-authorized Marvel Unlimited exclusion'],
      [445, 'Owner-authorized Marvel Unlimited exclusion'],
      [487, 'Owner-authorized Marvel Unlimited exclusion'],
      [488, 'Owner-authorized Marvel Unlimited exclusion'],
      [523, 'Owner-authorized Marvel Unlimited exclusion'],
      [867, 'Owner-authorized nonexistent-identity exclusion'],
    ],
  );
  assert.equal(new Set(mapping.rows.map((row) => row.sourceGroup)).size, 13);
  const settledRows = [
    [179, 16878, 'https://www.marvel.com/comics/issue/16878/incredible_hulk_annual_1976_5'],
    [230, 78221, 'https://www.marvel.com/comics/issue/78221/marvel_treasury_edition_1974_24'],
    [442, 16874, 'https://www.marvel.com/comics/issue/16874/'],
    [1030, 64499, 'https://www.marvel.com/comics/issue/64499/'],
    [1031, 64562, 'https://www.marvel.com/comics/issue/64562/'],
    [1032, 64745, 'https://www.marvel.com/comics/issue/64745/'],
    [1033, 64951, 'https://www.marvel.com/comics/issue/64951/'],
    [1034, 65026, 'https://www.marvel.com/comics/issue/65026/'],
    [1035, 65027, 'https://www.marvel.com/comics/issue/65027/'],
  ];
  assert.deepEqual(
    mapping.rows.filter((row) => settledRows.some(([position]) => position === row.sourcePosition))
      .map((row) => [row.sourcePosition, row.selectedIssueId, row.marvelIssueUrl]),
    settledRows,
  );
  for (const [, issueId] of settledRows) {
    const metadata = mapping.candidateMetadata.find((entry) => entry.id === issueId);
    assert.ok(metadata, `missing candidate metadata for ${issueId}`);
    assert.equal(metadata.detailsRefused, true);
    assert.equal(metadata.onSaleDate, null);
  }
  assert.deepEqual(
    mapping.rows.filter((row) => [76, 801, 937, 938, 939, 1046, 1173, 1242].includes(row.sourcePosition))
      .map((row) => [row.sourcePosition, row.selectedIssueId, row.marvelIssueUrl]),
    [
      [76, 17173, 'https://www.marvel.com/comics/issue/17173/incredible_hulk_king-size_special_1968_1'],
      [801, 26316, 'https://www.marvel.com/comics/issue/26316/son_of_hulk_2009_13'],
      [937, 48652, 'https://www.marvel.com/comics/issue/48652/indestructible_hulk_2012_17'],
      [938, 48653, 'https://www.marvel.com/comics/issue/48653/indestructible_hulk_2012_18'],
      [939, 48654, 'https://www.marvel.com/comics/issue/48654/indestructible_hulk_2012_19'],
      [1046, 15873, 'https://www.marvel.com/comics/issue/15873/world_war_hulk_2007_1'],
      [1173, 88707, 'https://www.marvel.com/comics/issue/88707/immortal_hulk_2020'],
      [1242, 128406, 'https://www.marvel.com/comics/issue/128406/imperial_war_black_panther_2025_1'],
    ],
  );
  assert.equal(generated.items.length, 1149);
  assert.equal(generated.items.filter((item) => item.issueId > 0).length, 1149);
  assert.equal(generated.items.filter((item) => item.placeholder).length, 0);
  for (const [, issueId] of settledRows) {
    const item = generated.items.find((entry) => entry.issueId === issueId);
    assert.ok(item, `missing generated Hulk item ${issueId}`);
    assert.equal(item.detailsRefused, true);
    assert.equal(item.mu, null);
  }
  assert.deepEqual(
    generated.items.filter((item) => item.issueId > 0).map((item) => String(item.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
  assert.equal(manifest.lists.find((entry) => entry.id === hulkCandidateId).expect, 1149);
  const catalogEntry = catalog.lists.find((entry) => entry.id === hulkCandidateId);
  assert.equal(catalogEntry.count, 1149);
  assert.equal(catalogEntry.placeholderCount, 0);
});


test('the frozen White Tiger evidence stays exact through every generated surface', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const packet = await readJson(`scripts/data/cbh-packets/${candidateId}.json`);
  const mapping = await readJson(`scripts/data/cbh-mappings/${candidateId}.json`);
  const report = await readJson(`scripts/data/cbh-overlaps/${candidateId}.json`);
  const manifest = await readJson('src/data/curated-lists.json');
  const catalog = await readJson('src/data/catalog.json');
  const generated = await readJson('src/data/white_tiger_ava_ayala.json');
  const markdown = await readFile(path.join(root, 'src/data/orders/white-tiger-ava-ayala.md'), 'utf8');
  const parsed = parseChecklist(markdown);
  const inventoryRecord = inventory.find((record) => record.id === candidateId);
  const reviewedLibraryDigest = report.libraryDigest;
  const historicalLibrary = await historicalAgathaLibrarySnapshot();
  const regeneratedReport = await buildReportForMapping(
    path.join(root, 'scripts', 'data', 'cbh-mappings', `${candidateId}.json`),
    [],
    {
      ...historicalLibrary,
    },
  );

  assert.equal(reviewedLibraryDigest, '3d8145c388e40dad1baf02330116f9578ea53d5c223ccf0ce4c46b38749d1aa1');
  assert.equal(report.libraryDigest, reviewedLibraryDigest);
  assert.equal(regeneratedReport.candidateId, report.candidateId);
  assert.doesNotThrow(() => validateFrozenPacket(packet, {
    expectedId: candidateId,
    inventoryRecord,
    catalogEntries: manifest.lists,
  }));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: reviewedLibraryDigest,
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }));

  assert.equal(packet.rows.length, 82);
  assert.equal(mapping.rows.length, 82);
  assert.equal(report.candidateCount, 82);
  assert.equal(report.comparisonCount, 136);
  assert.equal(new Set(mapping.rows.map((row) => String(row.selectedIssueId))).size, 82);
  assert.ok(mapping.rows.every((row) => row.resolutionStatus === 'exact'));

  const partials = report.comparisons
    .filter((comparison) => comparison.relationship !== 'none')
    .map(({ orderId, relationship, sharedCount }) => ({ orderId, relationship, sharedCount }));
  assert.deepEqual(partials, [
    { orderId: 'all-new-all-different-avengers', relationship: 'partial', sharedCount: 6 },
    { orderId: 'axis', relationship: 'partial', sharedCount: 4 },
    { orderId: 'hickman-full', relationship: 'partial', sharedCount: 1 },
    { orderId: 'silver-surfer-reading-order', relationship: 'partial', sharedCount: 1 },
    { orderId: 'x-men-regenesis', relationship: 'partial', sharedCount: 1 },
  ]);

  const community = mapping.rows.at(-1);
  assert.equal(community.selectedIssueId, 103954);
  assert.equal(community.sourceIssueReference, "Marvel's Voices: Community (2021) #1");
  assert.equal(community.resolvedIssueTitle, "Marvel's Voices: Community (2022) #1");
  assert.match(community.note, /source labels the one-shot 2021/i);

  const manifestIndex = manifest.lists.findIndex((entry) => entry.id === candidateId);
  assert.ok(manifestIndex >= 0);
  assert.deepEqual(
    manifest.lists.slice(manifestIndex + 1, manifestIndex + 6).map((entry) => entry.id),
    [
      'nova-reading-order',
      'phalanx-reading-order',
      'marvels-best-phoenix-comics',
      'agatha-harkness-reading-order',
      'punisher-reading-order',
    ],
  );
  assert.equal(manifest.lists[manifestIndex].type, 'character-run');
  assert.equal(manifest.lists[manifestIndex].group, null);
  assert.equal(catalog.lists.find((entry) => entry.id === candidateId).count, 82);
  assert.deepEqual(
    parsed.entries.map((entry) => String(entry.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
  assert.deepEqual(
    generated.items.map((item) => String(item.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
});

test('the Moon Knight source ledger stays exact through its frozen source boundary', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const record = inventory.find((entry) => entry.id === 'moon-knight-reading-order');

  assert.ok(record);
  assert.equal(record.centralDisposition, 'pilot-approved');
  assert.equal(record.deliveryStatus, 'shipped');
  assert.equal(record.sourceBoundaryStatus, 'exact-page-snapshot');
  assert.equal(record.metadataHorizonStatus, 'approved');
  assert.equal(record.sourceRetrievedAt, '2026-08-23');
  assert.match(record.reason, /382 exact provider or owner-resolved comics, 11 backward repeats, and 21 explicit exclusions/i);

  assertMoonKnightSourceLedgerShape(moonKnightSourceLedger);

  const truncated = structuredClone(moonKnightSourceLedger);
  truncated.sourceNodes.pop();
  assert.throws(() => assertMoonKnightSourceLedgerShape(truncated), /46 !== 45/);

  const omittedNode = structuredClone(moonKnightSourceLedger);
  omittedNode.sourceNodes.splice(10, 1);
  assert.throws(() => assertMoonKnightSourceLedgerShape(omittedNode), /46 !== 45/);

  const omittedNamedNode = structuredClone(moonKnightSourceLedger);
  omittedNamedNode.sourceNodes = omittedNamedNode.sourceNodes.filter((node) => node.sourceBlockPosition !== 137);
  assert.throws(() => assertMoonKnightSourceLedgerShape(omittedNamedNode), /46 !== 45/);

  const reordered = structuredClone(moonKnightSourceLedger);
  reordered.sourceNodes.reverse();
  assert.throws(() => assertMoonKnightSourceLedgerShape(reordered), /deep-equal/);

  const categorySorted = structuredClone(moonKnightSourceLedger);
  categorySorted.categoryPositions['true-repeat'].sort((left, right) => right - left);
  assert.throws(() => assertMoonKnightSourceLedgerShape(categorySorted), /deep-equal/);

  const droppedRangeMember = structuredClone(moonKnightSourceLedger);
  droppedRangeMember.issueOccurrences.splice(1, 1);
  assert.throws(() => assertMoonKnightSourceLedgerShape(droppedRangeMember), /414 !== 413/);

  const deletedCandidate = structuredClone(moonKnightSourceLedger);
  deletedCandidate.issueOccurrences.splice(0, 1);
  assert.throws(() => assertMoonKnightSourceLedgerShape(deletedCandidate), /414 !== 413/);

  const deletedRepeat = structuredClone(moonKnightSourceLedger);
  deletedRepeat.issueOccurrences.splice(58, 1);
  assert.throws(() => assertMoonKnightSourceLedgerShape(deletedRepeat), /414 !== 413/);

  const deletedNamedCandidate = structuredClone(moonKnightSourceLedger);
  deletedNamedCandidate.issueOccurrences.splice(205, 1);
  assert.throws(() => assertMoonKnightSourceLedgerShape(deletedNamedCandidate), /414 !== 413/);

  const deletedExclusion = structuredClone(moonKnightSourceLedger);
  deletedExclusion.issueOccurrences.splice(10, 1);
  assert.throws(() => assertMoonKnightSourceLedgerShape(deletedExclusion), /414 !== 413/);

  const duplicatePosition = structuredClone(moonKnightSourceLedger);
  duplicatePosition.issueOccurrences[1].sourceOccurrencePosition = 1;
  assert.throws(() => assertMoonKnightSourceLedgerShape(duplicatePosition), /deep-equal/);

  const namedCandidateAsGap = structuredClone(moonKnightSourceLedger);
  namedCandidateAsGap.issueOccurrences.find((occurrence) => occurrence.sourceOccurrencePosition === 206).classification = 'unresolved-included-identity-gap';
  assert.throws(() => assertMoonKnightSourceLedgerShape(namedCandidateAsGap), /deep-equal/);

  const laterDevilsReignAsCandidate = structuredClone(moonKnightSourceLedger);
  laterDevilsReignAsCandidate.issueOccurrences.find((occurrence) => occurrence.sourceOccurrencePosition === 390).classification = 'provisional-canonical-candidate';
  assert.throws(() => assertMoonKnightSourceLedgerShape(laterDevilsReignAsCandidate), /deep-equal/);

  const titleOnlyCollision = structuredClone(moonKnightSourceLedger);
  titleOnlyCollision.issueOccurrences.find((occurrence) => (
    occurrence.normalizedSeriesTitle === 'Moon Knight'
    && occurrence.seriesYear === 2014
    && occurrence.issueNumber === '1'
  )).seriesYear = 1980;
  assert.throws(() => assertMoonKnightSourceLedgerShape(titleOnlyCollision), /deep-equal/);

  const aliasTransitionMutated = structuredClone(moonKnightSourceLedger);
  aliasTransitionMutated.sourceNodes.find((node) => node.sourceBlockPosition === 28)
    .text = 'Collects: West Coast Avengers (1985) #38-52.';
  assert.throws(() => assertMoonKnightSourceLedgerShape(aliasTransitionMutated), /strictly equal/);

  const blankNamedCandidate = structuredClone(moonKnightSourceLedger);
  blankNamedCandidate.issueOccurrences.find((occurrence) => occurrence.sourceOccurrencePosition === 206)
    .sourceIssueReference = '   ';
  assert.throws(() => assertMoonKnightSourceLedgerShape(blankNamedCandidate), /falsy/);

  const mixedClauseMutation = structuredClone(moonKnightSourceLedger);
  mixedClauseMutation.sourceNodes.find((node) => node.sourceBlockPosition === 11)
    .occurrences.find((occurrence) => occurrence.classification === 'semantic-exclusion').classification = 'provisional-canonical-candidate';
  assert.throws(() => assertMoonKnightSourceLedgerShape(mixedClauseMutation), /deep-equal/);
});

test('Moon Knight settles issue 310 with exact identities and availability exclusions', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const manifest = await readJson('src/data/curated-lists.json');
  const catalog = await readJson('src/data/catalog.json');
  const packet = await readJson(`scripts/data/cbh-packets/${moonKnightCandidateId}.json`);
  const mapping = await readJson(`scripts/data/cbh-mappings/${moonKnightCandidateId}.json`);
  const report = await readJson(`scripts/data/cbh-overlaps/${moonKnightCandidateId}.json`);
  const generated = await readJson('src/data/moon_knight_reading_order.json');
  const markdown = await readFile(path.join(root, 'src/data/orders/moon-knight-reading-order.md'), 'utf8');
  const record = inventory.find((entry) => entry.id === moonKnightCandidateId);
  const catalogEntry = catalog.lists.find((entry) => entry.id === moonKnightCandidateId);
  const parsed = parseChecklist(markdown);
  // The Emperor Doom review (session 167f203f) renewed this approval against the whole current
  // library, later guides included, so the report is rebuilt from that library rather than replayed.
  // The 20 essentials extensions came later, under their own reviewed ledgers, so they are undone.
  const currentReport = await buildLiveReportForMapping(
    path.join(root, `scripts/data/cbh-mappings/${moonKnightCandidateId}.json`), [],
    { ...beforeCbh20LibraryOptions(), excludedOrderIds: moonKnightLaterIds },
  );

  assert.equal(record.deliveryStatus, 'shipped');
  assert.equal(record.centralDisposition, 'pilot-approved');
  assert.equal(record.metadataHorizonStatus, 'approved');
  assert.match(record.reason, /382 exact provider or owner-resolved comics, 11 backward repeats, and 21 explicit exclusions/i);
  assert.deepEqual(
    record.overlapIds,
    report.comparisons
      .filter((comparison) => comparison.relationship !== 'none')
      .map((comparison) => comparison.orderId),
  );
  assert.equal(packet.sourceOccurrenceCount, 414);
  assert.equal(packet.rows.length, 383);
  assert.equal(packet.repeatedSourceReferences.length, 11);
  assert.equal(Object.hasOwn(packet, 'sourceGaps'), false);
  assert.equal(Object.hasOwn(mapping, 'sourceGaps'), false);
  assert.equal(packet.sourceGapResolutions.length, 18);
  assert.equal(mapping.sourceGapResolutions.length, 18);
  assert.equal(packet.excludedSourceRows.length, 20);
  const exactPositionMap = new Map([
    [74, 19813],
    [75, 19814],
    [97, 56327],
    [119, 55231],
    [120, 55232],
    [121, 55233],
    [122, 55234],
    [124, 55236],
  ]);
  assert.deepEqual(
    [...exactPositionMap].map(([sourcePosition, _selectedIssueId]) => ({
      sourcePosition,
      selectedIssueId: mapping.rows.find((row) => row.sourcePosition === sourcePosition)?.selectedIssueId,
    })),
    [...exactPositionMap].map(([sourcePosition, selectedIssueId]) => ({ sourcePosition, selectedIssueId })),
  );
  assert.equal(new Set(mapping.rows.map((row) => row.selectedIssueId)).size, 383);
  assert.deepEqual(mapping.rows.find((row) => row.sourcePosition === 114).serviceIdentity.appViewer, '36975');
  assert.equal(generated.count, 383);
  assert.equal(generated.placeholders, 0);
  assert.deepEqual(generated.unresolved, []);
  assert.equal(manifest.lists.find((entry) => entry.id === moonKnightCandidateId).expect, 383);
  assert.equal(catalogEntry.count, 383);
  assert.equal(catalogEntry.placeholderCount, 0);
  // Emperor Doom at source position 114 is app-only, with no provider details, so it is the ninth.
  assert.equal(catalogEntry.emptyRecordCount, 9);
  assert.deepEqual(
    packet.sourceGapResolutions.map((resolution) => resolution.sourcePosition),
    [74, 75, 77, 97, 114, 119, 120, 121, 122, 124, 184, 185, 186, 187, 188, 190, 191, 192],
  );
  assert.deepEqual(
    packet.sourceGapResolutions.filter((resolution) => resolution.resolutionKind === 'source-exclusion')
      .map((resolution) => resolution.sourcePosition),
    [77, 184, 185, 186, 187, 188, 190, 191, 192],
  );
  assert.deepEqual(
    packet.rows.map((row) => row.sourcePosition),
    mapping.rows.map((row) => row.sourcePosition),
  );
  assert.ok(packet.rows.every((row) => Number.isInteger(row.sourcePosition)));
  assert.equal(mapping.rows.some((row) => row.selectedIssueId === 15155), false);
  assert.equal(mapping.rows.find((row) => row.sourcePosition === 124).sourceIssueReference, 'Avengers West Coast #47');
  assert.equal(mapping.rows.find((row) => row.sourcePosition === 124).normalizedSeriesTitle, 'West Coast Avengers');
  assert.equal(mapping.rows.find((row) => row.sourcePosition === 124).seriesYear, 1985);
  const sparseIds = new Set(exactPositionMap.values());
  assert.deepEqual(
    mapping.candidateMetadata.map((item) => item.id),
    [...sparseIds],
  );
  assert.ok(mapping.candidateMetadata.every((item) => (
    item.apiSeriesName === null
    && item.seriesId === null
    && item.onSaleDate === null
    && item.detailsRefused === true
  )));
  assert.ok(
    generated.items
      .filter((item) => sparseIds.has(item.issueId))
      .every((item) => (
        item.seriesId === null
        && item.seriesName === null
        && item.onSale === null
        && item.mu === null
        && item.digitalId === null
        && item.cover === null
        && item.description === null
        && item.pageCount === null
        && item.creators.length === 0
        && item.detailsRefused === true
      )),
  );
  assert.deepEqual(
    report.comparisons
      .filter((comparison) => ['black-widow-reading-order', 'wandavision'].includes(comparison.orderId))
      .map((comparison) => [comparison.orderId, comparison.sharedCount]),
    [['black-widow-reading-order', 27], ['wandavision', 9]],
  );
  assert.deepEqual(
    parsed.entries.map((entry) => String(entry.issueId)),
    // Emperor Doom's row has no provider id; its checklist entry names the app viewer's tagged key.
    mapping.rows.map((row) => String(row.serviceIdentity
      ? viewerKey(row.serviceIdentity.appViewer) : row.selectedIssueId)),
  );
  assert.doesNotThrow(() => validateFrozenPacket(packet, {
    expectedId: moonKnightCandidateId,
    inventoryRecord: record,
    catalogEntries: manifest.lists,
  }));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  assert.equal(report.libraryDigest, '6fb29d5606999bf91dd6ff2fd68efaf35f909ca566d93601f0fb776826523620');
  // The 1980s correction was authored after this report, so it is the one later change the live
  // library may hold: that comparison gains Emperor Doom and keeps its relationship. Anything else
  // means the frozen review no longer describes the library and must be renewed.
  const liveByOrder = new Map(currentReport.comparisons.map((comparison) => [comparison.orderId, comparison]));
  assert.deepEqual([...liveByOrder.keys()], report.comparisons.map((comparison) => comparison.orderId));
  for (const comparison of report.comparisons) {
    const live = liveByOrder.get(comparison.orderId);
    if (comparison.orderId !== 'the-55-best-marvel-comics-of-the-1980s') {
      assert.deepEqual(live, comparison);
      continue;
    }
    assert.deepEqual({ ...live, sharedCount: live.sharedCount - 1,
      sharedIds: live.sharedIds.filter((issueId) => issueId !== '-8000000000036975') }, comparison);
    assert.equal(live.sharedIds.includes('-8000000000036975'), true);
  }
  assert.deepEqual(
    { ...currentReport, comparisons: null, libraryDigest: null, reportDigest: null },
    { ...report, comparisons: null, libraryDigest: null, reportDigest: null },
  );
  // Comparisons cannot see a change to rows Moon Knight does not share, so the approval is checked
  // against the actual library with only the 1980s Emperor Doom change and the later 20 essentials
  // extensions undone by the history helpers.
  const eightiesId = 'the-55-best-marvel-comics-of-the-1980s';
  const snapshot = await loadLibrarySnapshot();
  const reviewedLibrary = {
    ...snapshot,
    manifest: { ...snapshot.manifest, lists: snapshot.manifest.lists.map((entry) => (
      entry.id === eightiesId ? beforeEmperorDoomManifestEntry(entry) : beforeCbh20ManifestEntry(entry))) },
    orderIssueIds: snapshot.orderIssueIds.map((order) => (order.id === eightiesId
      ? { ...order, issueIds: beforeEmperorDoomIssueIds(eightiesId, order.issueIds) }
      : { ...order, issueIds: beforeCbh20IssueIds(order.id, order.issueIds) })),
  };
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: libraryDigestExcludingOrders(reviewedLibrary,
      [moonKnightCandidateId, ...moonKnightLaterIds]),
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }));
});

test('the frozen Rocket evidence stays complete, fresh, and exact through every generated surface', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const packet = await readJson(`scripts/data/cbh-packets/${cosmicCandidateId}.json`);
  const mapping = await readJson(`scripts/data/cbh-mappings/${cosmicCandidateId}.json`);
  const report = await readJson(`scripts/data/cbh-overlaps/${cosmicCandidateId}.json`);
  const manifest = await readJson('src/data/curated-lists.json');
  const catalog = await readJson('src/data/catalog.json');
  const generated = await readJson('src/data/rocket_raccoon_reading_order.json');
  const markdown = await readFile(
    path.join(root, 'src/data/orders/rocket-raccoon-reading-order.md'),
    'utf8',
  );
  const parsed = parseChecklist(markdown);
  const inventoryRecord = inventory.find((record) => record.id === cosmicCandidateId);
  const reviewedLibraryDigest = report.libraryDigest;
  const regeneratedReport = await buildReportForMapping(
    path.join(root, 'scripts', 'data', 'cbh-mappings', `${cosmicCandidateId}.json`),
    [],
    {
      excludedOrderIds: exclusionsForReviewedReport(
        manifest,
        report,
        cosmicCandidateId,
      ),
    },
  );

  assert.equal(packet.packetDigest, '99d180656af7f429d8bfb6b40e736f8ba30d0f9334da27799cec8f31ff20b384');
  assert.equal(mapping.mappingDigest, '6f87747f42b979377176e8be7ef6f2c761beeed2aaad297f2af3f53e44deef40');
  assert.equal(reviewedLibraryDigest, '6b53c0cd7d701b9b0a213ddf57189665e613d97176cef70b2e36020646ff89d6');
  assert.equal(report.reportDigest, 'cd83895cd42fca887a2ce26d670e15edac1c66746fac9ae561122a61f6326fa1');
  assert.equal(
    mapping.relationshipReview.approvalDigest,
    '3a9e01073d6f5b9141d1b8840497f9c4475a5c66a4157ffb9703dbe57e1fbda9',
  );
  assert.equal(report.libraryDigest, reviewedLibraryDigest);
  assert.deepEqual(regeneratedReport.comparisons, report.comparisons);
  assert.doesNotThrow(() => validateFrozenPacket(packet, {
    expectedId: cosmicCandidateId,
    inventoryRecord,
    catalogEntries: manifest.lists,
  }));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: reviewedLibraryDigest,
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }));

  assertRocketSourceBoundary(packet);
  assert.equal(mapping.rows.length, 75);
  assert.equal(report.candidateCount, 75);
  assert.equal(report.comparisonCount, 136);
  assert.equal(mapping.relationshipReview.dispositions.length, 136);
  assert.equal(new Set(mapping.rows.map((row) => String(row.selectedIssueId))).size, 75);
  assert.ok(mapping.rows.every((row) => row.resolutionStatus === 'exact'));
  assert.deepEqual(
    mapping.rows.map((row) => row.sourceIssueReference),
    packet.rows.map((row) => row.sourceIssueReference),
  );
  assert.deepEqual(
    [0, 14, 15, 39, 40, 51, 61, 74].map((index) => mapping.rows[index].selectedIssueId),
    [11353, 39979, 21268, 32551, 62061, 71797, 71987, 76749],
  );

  assert.deepEqual(
    report.comparisons
      .filter((comparison) => comparison.relationship !== 'none')
      .map(({ orderId, relationship, sharedCount }) => ({ orderId, relationship, sharedCount })),
    [
      { orderId: grootCandidateId, relationship: 'partial', sharedCount: 41 },
      { orderId: 'marvel-fresh-start-avengers', relationship: 'partial', sharedCount: 10 },
      { orderId: 'scarlet-witch-best-of', relationship: 'partial', sharedCount: 10 },
      { orderId: 'silver-surfer-reading-order', relationship: 'partial', sharedCount: 4 },
      { orderId: starLordCandidateId, relationship: 'partial', sharedCount: 25 },
      { orderId: 'thanos-reading-order', relationship: 'partial', sharedCount: 6 },
      { orderId: 'war-of-kings', relationship: 'partial', sharedCount: 7 },
    ],
  );
  assert.deepEqual(
    mapping.relationshipReview.dispositions.map((disposition) => (
      [disposition.orderId, disposition.relationship]
    )),
    report.comparisons.map((comparison) => [comparison.orderId, comparison.relationship]),
  );

  const manifestEntry = manifest.lists.find((entry) => entry.id === cosmicCandidateId);
  const catalogEntry = catalog.lists.find((entry) => entry.id === cosmicCandidateId);
  assert.equal(manifestEntry.type, 'character-run');
  assert.equal(manifestEntry.spotlightKind, 'complete-guide');
  assert.equal(manifestEntry.group, null);
  assert.equal(catalogEntry.type, 'character-run');
  assert.equal(catalogEntry.spotlightKind, 'complete-guide');
  assert.equal(catalogEntry.count, 75);
  assert.deepEqual(
    parsed.entries.map((entry) => String(entry.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
  assert.deepEqual(
    generated.items.map((item) => String(item.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );

  const omittedSourceRow = structuredClone(packet);
  omittedSourceRow.rows.splice(1, 1);
  omittedSourceRow.expectedCount = 74;
  omittedSourceRow.proposedManifest.expect = 74;
  assert.throws(() => assertRocketSourceBoundary(omittedSourceRow));

  const stalePacket = structuredClone(packet);
  stalePacket.rows[0].issueNumber = '14';
  assert.throws(() => validateFrozenPacket(stalePacket), /packet digest is stale/i);

  const staleMapping = structuredClone(mapping);
  staleMapping.rows.pop();
  assert.throws(() => validateMappingDigest(staleMapping), /mapping digest is stale/i);

  const staleReport = structuredClone(report);
  staleReport.comparisons.pop();
  assert.throws(() => validateReportDigest(staleReport), /report digest is stale/i);

  const omittedDisposition = structuredClone(mapping);
  omittedDisposition.relationshipReview.dispositions.pop();
  omittedDisposition.relationshipReview.approvalDigest = approvalDigestFor(
    omittedDisposition.relationshipReview,
  );
  assert.throws(() => assertApprovedRelationshipReview({
    packet,
    mapping: omittedDisposition,
    report,
    currentLibraryDigest: reviewedLibraryDigest,
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }), /relationship dispositions are incomplete/i);

  assert.throws(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: '0'.repeat(64),
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }), /library changed since relationship review/i);
});

test('the frozen Groot evidence stays complete, fresh, distinct, and exact', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const packet = await readJson(`scripts/data/cbh-packets/${grootCandidateId}.json`);
  const mapping = await readJson(`scripts/data/cbh-mappings/${grootCandidateId}.json`);
  const report = await readJson(`scripts/data/cbh-overlaps/${grootCandidateId}.json`);
  const rocketMapping = await readJson(`scripts/data/cbh-mappings/${cosmicCandidateId}.json`);
  const manifest = await readJson('src/data/curated-lists.json');
  const catalog = await readJson('src/data/catalog.json');
  const generated = await readJson('src/data/groot_reading_order.json');
  const markdown = await readFile(
    path.join(root, 'src/data/orders/groot-reading-order.md'),
    'utf8',
  );
  const parsed = parseChecklist(markdown);
  const inventoryRecord = inventory.find((record) => record.id === grootCandidateId);
  const reviewedLibraryDigest = report.libraryDigest;
  const regeneratedReport = await buildReportForMapping(
    path.join(root, 'scripts', 'data', 'cbh-mappings', `${grootCandidateId}.json`),
    [path.join(root, 'scripts', 'data', 'cbh-mappings', `${cosmicCandidateId}.json`)],
    {
      excludedOrderIds: exclusionsForReviewedReport(
        manifest,
        report,
        grootCandidateId,
        [cosmicCandidateId],
      ),
    },
  );

  assert.equal(packet.packetDigest, 'b9cd22d29d38539fa16d44d15db0cea8108ad414319828c0108845d0f3d267c7');
  assert.equal(mapping.mappingDigest, '8f693cbf39f09350230965373d28a9bf3cb4fc34175ed848b751778a41d16523');
  assert.equal(reviewedLibraryDigest, 'e915976ad1f825af1bbbef651479202b60ccbc8e033d097123dc0bcb0dd9ae9c');
  assert.equal(report.reportDigest, '6621056250ed9f957feb733b4d166f7a7d906f67705c92b7337d74edb7b8be9f');
  assert.equal(
    mapping.relationshipReview.approvalDigest,
    '9add4c52dfc997158e307afc69442102ca7752a43edc7776f98499e4db3cec8c',
  );
  assert.deepEqual(report.peerDigests, {
    [cosmicCandidateId]: '6f87747f42b979377176e8be7ef6f2c761beeed2aaad297f2af3f53e44deef40',
  });
  assert.deepEqual(regeneratedReport.comparisons, report.comparisons);
  assert.doesNotThrow(() => validateFrozenPacket(packet, {
    expectedId: grootCandidateId,
    inventoryRecord,
    catalogEntries: manifest.lists,
  }));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: reviewedLibraryDigest,
    peerMappings: [rocketMapping],
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }));

  assertGrootSourceBoundary(packet);
  assert.equal(mapping.rows.length, 76);
  assert.equal(report.candidateCount, 76);
  assert.equal(report.comparisonCount, 136);
  assert.equal(mapping.relationshipReview.dispositions.length, 136);
  assert.equal(new Set(mapping.rows.map((row) => String(row.selectedIssueId))).size, 76);
  assert.ok(mapping.rows.every((row) => row.resolutionStatus === 'exact'));
  assert.equal(mapping.approvedSourceCount, 84);
  assert.equal(mapping.sourceOccurrenceCount, 84);
  assert.equal(mapping.rows[70].sourcePosition, 71);
  assert.equal(mapping.rows[71].sourcePosition, 80);
  assert.deepEqual(
    mapping.rows.map((row) => row.sourceIssueReference),
    packet.rows.map((row) => row.sourceIssueReference),
  );
  assert.deepEqual(
    mapping.rows.map((row) => row.selectedIssueId),
    [
      11353, 9082, 22811, 22812, 22813, 22814, 19779, 36644, 36647, 36646, 36645,
      39982, 39981, 39980, 39979, 21268, 21412, 21586, 21783, 22025, 22352, 22544,
      22957, 23148, 23636, 23792, 23793, 23986, 24188, 25303, 25304, 25305, 25306,
      25307, 25308, 25309, 29022, 29009, 29010, 32551, 53697, 53699, 53700, 53701,
      54929, 54930, 50221, 50223, 50224, 50225, 50788, 51150, 52393, 52396, 52399,
      52400, 52401, 55597, 55599, 55601, 55602, 55603, 55604, 55605, 55606, 55607,
      55608, 16009, 16191, 16598, 16599, 71797, 107816, 107817, 107818, 107819,
    ],
  );

  const partials = report.comparisons
    .filter((comparison) => comparison.relationship !== 'none')
    .map(({ orderId, relationship, sharedCount }) => ({ orderId, relationship, sharedCount }));
  assert.deepEqual(partials, [
    { orderId: 'annihilation-conquest', relationship: 'partial', sharedCount: 4 },
    { orderId: cosmicCandidateId, relationship: 'partial', sharedCount: 41 },
    { orderId: 'silver-surfer-reading-order', relationship: 'partial', sharedCount: 4 },
    { orderId: starLordCandidateId, relationship: 'partial', sharedCount: 25 },
    { orderId: 'war-of-kings', relationship: 'partial', sharedCount: 7 },
  ]);
  const grootIds = new Set(mapping.rows.map((row) => String(row.selectedIssueId)));
  const sharedRocketIds = rocketMapping.rows
    .map((row) => String(row.selectedIssueId))
    .filter((id) => grootIds.has(id));
  assert.equal(sharedRocketIds.length, 41);
  assert.deepEqual(
    new Set(report.comparisons.find((comparison) => (
      comparison.orderId === cosmicCandidateId
    )).sharedIds),
    new Set(sharedRocketIds),
  );

  const manifestEntry = manifest.lists.find((entry) => entry.id === grootCandidateId);
  const catalogEntry = catalog.lists.find((entry) => entry.id === grootCandidateId);
  assert.equal(manifestEntry.type, 'character-run');
  assert.equal(manifestEntry.spotlightKind, 'complete-guide');
  assert.equal(manifestEntry.group, null);
  assert.equal(manifestEntry.expect, 76);
  assert.equal(catalogEntry.type, 'character-run');
  assert.equal(catalogEntry.spotlightKind, 'complete-guide');
  assert.equal(catalogEntry.count, 76);
  assert.deepEqual(
    parsed.entries.map((entry) => String(entry.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
  assert.match(markdown, /84 issue occurrences, including 8 intentional repeats/);
  assert.match(markdown, /each distinct comic once at its first source occurrence/);
  assert.deepEqual(
    generated.items.map((item) => String(item.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );

  const malformedBoundary = structuredClone(packet);
  malformedBoundary.sourceIssueBearingBlocksSha256 = 'not-a-digest';
  malformedBoundary.packetDigest = packetDigestFor(malformedBoundary);
  assert.throws(
    () => validateFrozenPacket(malformedBoundary),
    /sourceIssueBearingBlocksSha256 must be a lowercase SHA-256 digest/i,
  );

  const staleBoundary = structuredClone(packet);
  staleBoundary.sourceIssueBearingBlocksSha256 = '0'.repeat(64);
  staleBoundary.packetDigest = packetDigestFor(staleBoundary);
  assert.doesNotThrow(() => validateFrozenPacket(staleBoundary));
  assert.throws(() => assertGrootSourceBoundary(staleBoundary));

  const stalePeer = structuredClone(rocketMapping);
  stalePeer.rows[0].selectedIssueId = 9999;
  assert.throws(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: reviewedLibraryDigest,
    peerMappings: [stalePeer],
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }), /mapping digest is stale/i);
});

test('the frozen Star-Lord evidence stays complete, fresh, distinct, and exact', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const packet = await readJson(`scripts/data/cbh-packets/${starLordCandidateId}.json`);
  const mapping = await readJson(`scripts/data/cbh-mappings/${starLordCandidateId}.json`);
  const report = await readJson(`scripts/data/cbh-overlaps/${starLordCandidateId}.json`);
  const rocketMapping = await readJson(`scripts/data/cbh-mappings/${cosmicCandidateId}.json`);
  const grootMapping = await readJson(`scripts/data/cbh-mappings/${grootCandidateId}.json`);
  const manifest = await readJson('src/data/curated-lists.json');
  const catalog = await readJson('src/data/catalog.json');
  const generated = await readJson('src/data/star_lord_reading_order.json');
  const markdown = await readFile(
    path.join(root, 'src/data/orders/star-lord-reading-order.md'),
    'utf8',
  );
  const parsed = parseChecklist(markdown);
  const inventoryRecord = inventory.find((record) => (
    record.id === starLordInventoryId
  ));
  const reviewedLibraryDigest = report.libraryDigest;
  const regeneratedReport = await buildReportForMapping(
    path.join(root, 'scripts', 'data', 'cbh-mappings', `${starLordCandidateId}.json`),
    [
      path.join(root, 'scripts', 'data', 'cbh-mappings', `${cosmicCandidateId}.json`),
      path.join(root, 'scripts', 'data', 'cbh-mappings', `${grootCandidateId}.json`),
    ],
    {
      excludedOrderIds: exclusionsForReviewedReport(
        manifest,
        report,
        starLordCandidateId,
        [cosmicCandidateId, grootCandidateId],
      ),
    },
  );

  assert.equal(packet.packetDigest, 'a19869d4e6e5250df9c8fba6f4c65cb485fd63124cd104020c6af310e1abc4ac');
  assert.equal(mapping.mappingDigest, '731a3399ed455840723712deeffa4dc4a9a0ef2cc11d6fd093da6e3af97552da');
  assert.equal(reviewedLibraryDigest, 'cafa8043d7d267ee001ba53e7c07fbb7204e98a420f4aeecd95e8d3bedacba2a');
  assert.equal(report.reportDigest, 'd4374cca902faea9c1f9931c946998b151a7f3518a11c768728a938d247df31e');
  assert.equal(
    mapping.relationshipReview.approvalDigest,
    '369737bd4b1241f7a00c5252d9931d834493147bad15640a07d1bf42450ba515',
  );
  assert.deepEqual(report.peerDigests, {
    [grootCandidateId]: '8f693cbf39f09350230965373d28a9bf3cb4fc34175ed848b751778a41d16523',
    [cosmicCandidateId]: '6f87747f42b979377176e8be7ef6f2c761beeed2aaad297f2af3f53e44deef40',
  });
  assert.deepEqual(regeneratedReport.comparisons, report.comparisons);
  assert.doesNotThrow(() => validateFrozenPacket(packet, {
    expectedId: starLordCandidateId,
    inventoryRecord,
    catalogEntries: manifest.lists,
  }));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: reviewedLibraryDigest,
    peerMappings: [rocketMapping, grootMapping],
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }));

  assertStarLordSourceBoundary(packet);
  assert.equal(mapping.rows.length, 99);
  assert.equal(report.candidateCount, 99);
  assert.equal(report.comparisonCount, 136);
  assert.equal(mapping.relationshipReview.dispositions.length, 136);
  assert.equal(new Set(mapping.rows.map((row) => String(row.selectedIssueId))).size, 99);
  assert.ok(mapping.rows.every((row) => row.resolutionStatus === 'exact'));
  assert.deepEqual(
    mapping.rows.map((row) => row.sourceIssueReference),
    packet.rows.map((row) => row.sourceIssueReference),
  );
  assert.deepEqual(
    mapping.rows.map((row) => row.selectedIssueId),
    [
      19776, 19760, 19763, 19764, 19767, 50896, 10263, 82621, 10252, 50897, 50898,
      50899, 21268, 21412, 21586, 21783, 22025, 22352, 22544, 22957, 23148, 23636,
      23792, 23793, 23986, 24188, 25303, 25304, 25305, 25306, 25307, 25308, 25309,
      29022, 29009, 29010, 32551, 50887, 50929, 50952, 50966, 51052, 51141, 53276,
      52028, 52029, 52032, 53710, 53712, 53713, 56180, 56181, 56182, 56183, 56184,
      56185, 56186, 56187, 61681, 61682, 61683, 61684, 61685, 61686, 62818, 61513,
      61514, 61516, 61518, 61520, 61522, 61515, 61517, 61519, 61521, 61523, 61524,
      65074, 65075, 65282, 65283, 65547, 64961, 65062, 65271, 65902, 66271, 73829,
      73830, 73831, 73832, 73833, 73834, 73835, 73836, 73837, 73838, 73839, 73840,
    ],
  );

  const partials = report.comparisons
    .filter((comparison) => comparison.relationship !== 'none')
    .map(({ orderId, relationship, sharedCount }) => ({ orderId, relationship, sharedCount }));
  assert.deepEqual(partials, [
    { orderId: grootCandidateId, relationship: 'partial', sharedCount: 25 },
    { orderId: 'infinity-countdown-wars', relationship: 'partial', sharedCount: 1 },
    { orderId: cosmicCandidateId, relationship: 'partial', sharedCount: 25 },
    { orderId: 'war-of-kings', relationship: 'partial', sharedCount: 7 },
  ]);
  assert.equal(report.comparisons.filter((comparison) => comparison.relationship === 'none').length, 132);

  const starLordIds = new Set(mapping.rows.map((row) => String(row.selectedIssueId)));
  for (const peerMapping of [rocketMapping, grootMapping]) {
    const sharedIds = peerMapping.rows
      .map((row) => String(row.selectedIssueId))
      .filter((id) => starLordIds.has(id));
    assert.equal(sharedIds.length, 25);
    assert.deepEqual(
      new Set(report.comparisons.find((comparison) => (
        comparison.orderId === peerMapping.id
      )).sharedIds),
      new Set(sharedIds),
    );
  }

  const superSpecial = mapping.rows.find((row) => (
    row.sourceIssueReference === 'Marvel Super Special #10'
  ));
  assert.equal(superSpecial.selectedIssueId, 50896);
  const fcbd = mapping.rows.find((row) => row.sourceIssueReference.startsWith('FCBD 2017'));
  assert.equal(fcbd.selectedIssueId, 62818);
  assert.equal(fcbd.issueNumber, '1');
  assert.equal(fcbd.metadataIssueNumber, '0');
  assert.match(fcbd.note, /source calls this issue #1/i);

  const manifestEntry = manifest.lists.find((entry) => entry.id === starLordCandidateId);
  const catalogEntry = catalog.lists.find((entry) => entry.id === starLordCandidateId);
  assert.equal(manifestEntry.type, 'character-run');
  assert.equal(manifestEntry.spotlightKind, 'complete-guide');
  assert.equal(manifestEntry.group, null);
  assert.equal(manifestEntry.expect, 99);
  assert.equal(catalogEntry.type, 'character-run');
  assert.equal(catalogEntry.spotlightKind, 'complete-guide');
  assert.equal(catalogEntry.count, 99);
  assert.deepEqual(
    parsed.entries.map((entry) => String(entry.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
  assert.deepEqual(
    generated.items.map((item) => String(item.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
  const starLordChronology = beforeXmenEraManifest(manifest).lists.filter((entry) => !['best-ultron-reading-order', 'miles-morales-spider-man-reading-order', 'spider-gwen-reading-order', 'spider-man-2099-reading-order', 'winter-soldier-bucky-barnes-reading-order', 'donny-cates-marvel-universe-reading-order-2017', 'falcon-sam-wilson-captain-america-reading-order', 'the-vision-reading-order', 'emma-frost-reading-order', 'doctor-octopus-otto-octavius-reading-order', 'shadow-king-reading-order', 'thunderbolts-reading-order', 'hope-summers-reading-order', 'x-23-reading-order', 'silk-cindy-moon-reading-order', 'marvels-infinity-saga-gauntlet-wars-crusade-reading-order', 'iron-fist-reading-order', 'the-maker-reading-order', 'mcu-prep-shang-chi-and-the-legend-of-the-ten-rings', 'mcu-prep-thunderbolts', 'mcu-prep-daredevil-born-again', 'mcu-prep-moon-knight', 'mcu-prep-eternals', 'mcu-prep-fantastic-four-first-steps', 'mcu-prep-spider-man-brand-new-day', 'mcu-prep-she-hulk', 'mcu-prep-ms-marvel', 'mcu-prep-captain-america-brave-new-world', 'mcu-prep-deadpool-and-wolverine', 'spider-man-no-way-home-owner-selected', 'miracleman-reading-order'].includes(entry.id));

  const starLordIndex = starLordChronology.findIndex((entry) => entry.id === starLordCandidateId);
  assert.equal(starLordChronology[starLordIndex - 1].id, grootCandidateId);
  assert.equal(starLordChronology[starLordIndex + 1].id, ironManCandidateId);
  assert.equal(starLordChronology[starLordIndex + 2].id, modernXMenCandidateId);
  assert.equal(starLordChronology[starLordIndex + 3].id, 'thanos-reading-order');
  assert.equal(starLordChronology[starLordIndex + 4].id, 'ant-man-reading-order');
  assert.equal(starLordChronology[starLordIndex + 5].id, 'wolverine-reading-order');
  assert.equal(starLordChronology[starLordIndex + 6].id, hulkCandidateId);
  assert.equal(starLordChronology[starLordIndex + 7].id, 'black-widow-reading-order');
  assert.equal(starLordChronology[starLordIndex + 8].id, 'daredevil-reading-order');
  assert.equal(starLordChronology[starLordIndex + 9].id, 'ultimate-spider-man-reading-order');
  assert.equal(starLordChronology[starLordIndex + 10].id, venomCandidateId);
  assert.equal(starLordChronology[starLordIndex + 11].id, 'loki-reading-order');
  assert.equal(starLordChronology[starLordIndex + 12].id, moonKnightCandidateId);
  assert.equal(starLordChronology[starLordIndex + 13].id, guardiansCandidateId);
  assert.equal(starLordChronology[starLordIndex + 14].id, doctorStrangeCandidateId);
  assert.equal(starLordChronology[starLordIndex + 15].id, inhumansCandidateId);
  assert.equal(starLordChronology[starLordIndex + 16].id, youngAvengersCandidateId);
  assert.equal(starLordChronology[starLordIndex + 17].id, magnetoCandidateId);
  assert.equal(starLordChronology[starLordIndex + 18].id,
    'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order');
  assert.equal(starLordChronology[starLordIndex + 19].id, 'xmen-claremont');

  const reordered = structuredClone(packet);
  const numeric = reordered.rows.slice(65, 77)
    .sort((left, right) => Number(left.issueNumber) - Number(right.issueNumber));
  reordered.rows.splice(65, 12, ...numeric);
  reordered.packetDigest = packetDigestFor(reordered);
  assert.doesNotThrow(() => validateFrozenPacket(reordered));
  assert.throws(() => assertStarLordSourceBoundary(reordered));

  const omittedSourceRow = structuredClone(packet);
  omittedSourceRow.rows.splice(1, 1);
  omittedSourceRow.expectedCount = 98;
  omittedSourceRow.proposedManifest.expect = 98;
  omittedSourceRow.packetDigest = packetDigestFor(omittedSourceRow);
  assert.throws(() => assertStarLordSourceBoundary(omittedSourceRow));

  const stalePacket = structuredClone(packet);
  stalePacket.rows[0].issueNumber = '5';
  assert.throws(() => validateFrozenPacket(stalePacket), /packet digest is stale/i);

  const staleMapping = structuredClone(mapping);
  staleMapping.rows.pop();
  assert.throws(() => validateMappingDigest(staleMapping), /mapping digest is stale/i);

  const staleReport = structuredClone(report);
  staleReport.comparisons.pop();
  assert.throws(() => validateReportDigest(staleReport), /report digest is stale/i);

  const staleRocket = structuredClone(rocketMapping);
  staleRocket.rows[0].selectedIssueId = 9999;
  assert.throws(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: reviewedLibraryDigest,
    peerMappings: [staleRocket, grootMapping],
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }), /mapping digest is stale/i);

  const staleGroot = structuredClone(grootMapping);
  staleGroot.rows[0].selectedIssueId = 9999;
  assert.throws(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: reviewedLibraryDigest,
    peerMappings: [rocketMapping, staleGroot],
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }), /mapping digest is stale/i);

  const omittedDisposition = structuredClone(mapping);
  omittedDisposition.relationshipReview.dispositions.pop();
  omittedDisposition.relationshipReview.approvalDigest = approvalDigestFor(
    omittedDisposition.relationshipReview,
  );
  assert.throws(() => assertApprovedRelationshipReview({
    packet,
    mapping: omittedDisposition,
    report,
    currentLibraryDigest: reviewedLibraryDigest,
    peerMappings: [rocketMapping, grootMapping],
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }), /relationship dispositions are incomplete/i);

  const staleApproval = structuredClone(mapping);
  staleApproval.relationshipReview.rationale = 'Changed after approval.';
  assert.throws(() => assertApprovedRelationshipReview({
    packet,
    mapping: staleApproval,
    report,
    currentLibraryDigest: reviewedLibraryDigest,
    peerMappings: [rocketMapping, grootMapping],
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }), /approval digest is stale/i);

  assert.throws(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: '0'.repeat(64),
    peerMappings: [rocketMapping, grootMapping],
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }), /library changed since relationship review/i);
});

test('the Modern X-Men fast-track preserves its selected source boundary and overlaps', async () => {
  const packet = await readJson(`scripts/data/cbh-packets/${modernXMenCandidateId}.json`);
  const mapping = await readJson(`scripts/data/cbh-mappings/${modernXMenCandidateId}.json`);
  const report = await readJson(`scripts/data/cbh-overlaps/${modernXMenCandidateId}.json`);
  const manifest = await readJson('src/data/curated-lists.json');
  const catalog = await readJson('src/data/catalog.json');
  const generated = await readJson('src/data/modern_x_men_fast_track.json');
  const markdown = await readFile(
    path.join(root, 'src/data/orders/modern-x-men-fast-track.md'),
    'utf8',
  );
  const parsed = parseChecklist(markdown);
  const reviewedLibraryDigest = report.libraryDigest;
  const regeneratedReport = await buildReportForMapping(
    path.join(root, 'scripts', 'data', 'cbh-mappings', `${modernXMenCandidateId}.json`),
    [],
    {
      excludedOrderIds: historicalReadingChoiceManifest(manifest).lists
        .map((entry) => entry.id)
        .filter((id) => id !== modernXMenCandidateId
          && !report.comparisons.some((comparison) => comparison.orderId === id)),
    },
  );

  assert.equal(packet.packetDigest, '7ad93b8af0104c6b889e5ceafe49dacde155fe2ec93348e9ae9a2e3c7cc5e46a');
  assert.equal(packet.sourceIssueBearingBlocksSha256, 'f0c54ad986cc4b07f06cc0345d3d909d4e95e2926b2e69aebf8b077c9672c9b5');
  assert.equal(packet.sourceRetrievedAt, '2026-08-25');
  assert.equal(mapping.mappingDigest, '06aaeaf6f659dfd659bcde59ed9ff5dd8df7c6dbb99b456697f47c008fcf3271');
  assert.equal(report.reportDigest, '5db3b21e473b3a2ce8270f6c9e46d607d1ecda4fd0df0a151d2f48dc2f4ffac6');
  assert.equal(reviewedLibraryDigest, '9a75dc767f4da775ee31863607d4490a353216b07d343689b11d1556e498e3e1');
  assert.equal(report.libraryDigest, reviewedLibraryDigest);
  assert.equal(
    mapping.relationshipReview.approvalDigest,
    '2f9e8e3c83ca429eb047837e6856a0a942e63f0af646c42f38e6a3d5bea0f8af',
  );
  assert.deepEqual(regeneratedReport, report);
  assert.doesNotThrow(() => validateFrozenPacket(packet, {
    expectedId: modernXMenCandidateId,
    catalogEntries: manifest.lists.filter((entry) => entry.id !== modernXMenCandidateId),
  }));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: reviewedLibraryDigest,
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }));

  assert.equal(packet.sourceUrl, 'https://www.comicbookherald.com/question-of-the-week-ok-what-the-heck-is-the-right-order-for-x-men-events/');
  assert.equal(packet.sourceSection, 'X-Men Events & Major Stories (2001 to 2015)');
  assert.equal(packet.rows.length, 278);
  assert.equal(mapping.rows.length, 278);
  assert.equal(report.candidateCount, 278);
  assert.equal(report.comparisonCount, 137);
  assert.equal(mapping.relationshipReview.dispositions.length, 137);
  assert.equal(new Set(mapping.rows.map((row) => String(row.selectedIssueId))).size, 278);
  assert.ok(mapping.rows.every((row) => row.resolutionStatus === 'exact'));
  assert.deepEqual(
    mapping.rows.map((row) => row.sourceIssueReference),
    packet.rows.map((row) => row.sourceIssueReference),
  );
  assert.deepEqual(
    [0, 74, 75, 151, 152, 223, 277].map((index) => mapping.rows[index].selectedIssueId),
    [14933, 213, 438, 24631, 27253, 32577, 48632],
  );

  assert.deepEqual(packet.excludedSourceReferences, [
    'House of M, Decimation, Avengers vs. X-Men, Death of Wolverine, Axis, and Marvel Now launch rows are linked event or era references without issue rows on this page',
    'Messiah CompleX links to a separate review instead of printing issue rows on this page',
    'X-Infernus and X-Necrosha are collection-only references with contextual prose but no exact issue range on this page',
    'Guardians of the Galaxy and X-Men: Black Vortex points to a forum reading order instead of printing the issue rows on this page',
    'Classic X-Men and modern X-Men hub links are contextual navigation, not issue-bearing recommendations in the selected section',
  ]);
  assert.deepEqual(
    packet.rows.filter((row) => row.manualSeriesSelectionApproved).map((row) => ({
      reference: row.sourceIssueReference,
      series: row.normalizedSeriesTitle,
      issueId: row.candidateIssueId,
      note: row.selectionNote,
    })),
    [{
      reference: 'Astonishing X-Men Annual #1',
      series: 'Giant-Size Astonishing X-Men',
      issueId: 20674,
      note: 'The source labels the post-#25 capstone as Astonishing X-Men Annual #1; Marvel metadata identifies the 2008 capstone as Giant-Size Astonishing X-Men #1, while Astonishing X-Men Annual #1 is a later 2012 issue.',
    }],
  );

  assert.deepEqual(
    report.comparisons
      .filter((comparison) => comparison.relationship !== 'none')
      .map(({ orderId, relationship, sharedCount }) => ({ orderId, relationship, sharedCount })),
    [
      { orderId: 'dark-reign-avengers', relationship: 'partial', sharedCount: 3 },
      { orderId: 'marvels-best-phoenix-comics', relationship: 'partial', sharedCount: 9 },
      { orderId: 'messiah-war', relationship: 'existing-subset', sharedCount: 10 },
      { orderId: 'second-coming', relationship: 'existing-subset', sharedCount: 23 },
      { orderId: 'x-men-age-of-x', relationship: 'partial', sharedCount: 9 },
      { orderId: 'x-men-battle-of-the-atom', relationship: 'existing-subset', sharedCount: 10 },
      { orderId: 'x-men-curse-of-the-mutants', relationship: 'partial', sharedCount: 6 },
      { orderId: 'x-men-divided-we-stand', relationship: 'partial', sharedCount: 10 },
      { orderId: 'x-men-nation-x', relationship: 'partial', sharedCount: 12 },
      { orderId: 'x-men-regenesis', relationship: 'partial', sharedCount: 6 },
      { orderId: 'x-men-schism', relationship: 'partial', sharedCount: 5 },
      { orderId: 'x-men-trial-of-jean-grey', relationship: 'existing-subset', sharedCount: 6 },
    ],
  );

  const manifestEntry = manifest.lists.find((entry) => entry.id === modernXMenCandidateId);
  const catalogEntry = catalog.lists.find((entry) => entry.id === modernXMenCandidateId);
  assert.ok(manifestEntry);
  assert.ok(catalogEntry);
  assert.equal(manifest.lists.filter((entry) => entry.id === modernXMenCandidateId).length, 1);
  assert.equal(catalog.lists.filter((entry) => entry.id === modernXMenCandidateId).length, 1);
  assert.equal(manifestEntry.out, 'modern_x_men_fast_track.json');
  assert.equal(manifestEntry.expect, 278);
  assert.equal(manifestEntry.type, 'character-run');
  assert.equal(manifestEntry.depth, 'selected');
  assert.equal(manifestEntry.spotlightKind, 'other');
  assert.equal(catalogEntry.file, 'modern_x_men_fast_track.json');
  assert.equal(catalogEntry.count, 278);
  assert.equal(catalogEntry.type, 'character-run');
  assert.equal(catalogEntry.depth, 'selected');
  assert.equal(catalogEntry.spotlightKind, 'other');
  assert.deepEqual(
    parsed.entries.map((entry) => String(entry.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
  assert.deepEqual(
    generated.items.map((item) => String(item.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
  assert.equal(generated.count, 278);
  assert.equal(generated.items.length, 278);
  const modernXMenIndex = manifest.lists.findIndex((entry) => entry.id === modernXMenCandidateId);
  assert.equal(manifest.lists[modernXMenIndex - 1].id, ironManCandidateId);
  assert.equal(manifest.lists[modernXMenIndex + 1].id, 'thanos-reading-order');
});

test('the first character batch stays exact through evidence, catalog, and generated data', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const manifest = await readJson('src/data/curated-lists.json');
  const catalog = await readJson('src/data/catalog.json');
  const evidence = await Promise.all(batchCandidateIds.map(async (id) => ({
    id,
    packet: await readJson(`scripts/data/cbh-packets/${id}.json`),
    mapping: await readJson(`scripts/data/cbh-mappings/${id}.json`),
    report: await readJson(`scripts/data/cbh-overlaps/${id}.json`),
    generated: await readJson(`src/data/${id.replaceAll('-', '_')}.json`),
    markdown: await readFile(path.join(root, 'src', 'data', 'orders', `${id}.md`), 'utf8'),
  })));
  const reviewedLibraryDigest = evidence[0].report.libraryDigest;
  const expected = {
    'phalanx-reading-order': {
      count: 28,
      checkpoints: [10353, 8664, 102527],
      partials: [
        { orderId: 'phalanx-covenant', relationship: 'existing-subset', sharedCount: 9 },
        { orderId: 'xmen-claremont', relationship: 'partial', sharedCount: 8 },
        { orderId: 'xmen-claremont-complete', relationship: 'partial', sharedCount: 8 },
      ],
    },
    'marvels-best-phoenix-comics': {
      count: 53,
      checkpoints: [8605, 70250, 109787],
      partials: [
        { orderId: 'thanos-reading-order', relationship: 'partial', sharedCount: 1 },
      ],
    },
  };

  assert.equal(reviewedLibraryDigest, 'd1c89001dc797d2184a53c9933aadcd72159840863a5544d01ff52613a037e5d');
  for (const item of evidence) {
    const peer = evidence.find((candidate) => candidate.id !== item.id);
    const inventoryRecord = inventory.find((record) => record.id === item.id);
    const parsed = parseChecklist(item.markdown);
    const config = expected[item.id];
    assert.doesNotThrow(() => validateFrozenPacket(item.packet, {
      expectedId: item.id,
      inventoryRecord,
      catalogEntries: manifest.lists,
    }));
    assert.doesNotThrow(() => validateMappingDigest(item.mapping));
    assert.doesNotThrow(() => validateReportDigest(item.report));
    assert.doesNotThrow(() => assertApprovedRelationshipReview({
      packet: item.packet,
      mapping: item.mapping,
      report: item.report,
      currentLibraryDigest: reviewedLibraryDigest,
      peerMappings: [peer.mapping],
      expectedOrderIds: item.report.comparisons.map((comparison) => comparison.orderId),
    }));

    assert.equal(item.mapping.rows.length, config.count);
    assert.equal(item.report.candidateCount, config.count);
    assert.equal(item.report.comparisonCount, 136);
    assert.ok(item.mapping.rows.every((row) => row.resolutionStatus === 'exact'));
    assert.equal(new Set(item.mapping.rows.map((row) => String(row.selectedIssueId))).size, config.count);
    assert.deepEqual(
      [item.mapping.rows[0], item.mapping.rows[Math.floor(config.count / 2)], item.mapping.rows.at(-1)]
        .map((row) => row.selectedIssueId),
      config.checkpoints,
    );
    assert.deepEqual(
      item.report.comparisons
        .filter((comparison) => comparison.relationship !== 'none')
        .map(({ orderId, relationship, sharedCount }) => ({ orderId, relationship, sharedCount })),
      config.partials,
    );
    assert.equal(manifest.lists.find((entry) => entry.id === item.id).group, null);
    assert.equal(catalog.lists.find((entry) => entry.id === item.id).count, config.count);
    assert.deepEqual(
      parsed.entries.map((entry) => String(entry.issueId)),
      item.mapping.rows.map((row) => String(row.selectedIssueId)),
    );
    assert.deepEqual(
      item.generated.items.map((row) => String(row.issueId)),
      item.mapping.rows.map((row) => String(row.selectedIssueId)),
    );
  }

  const allBatchIds = evidence.flatMap((item) => item.mapping.rows.map((row) => String(row.selectedIssueId)));
  assert.equal(new Set(allBatchIds).size, 81);
  assert.equal(catalog.lists.length, currentReadingCensus.visible);
  const characterRuns = catalog.lists.filter((entry) => entry.type === 'character-run');
  // The 6.0.0 batch adds 28 Comic Book Reading Orders spotlights and Miracleman, none of them grouped.
  assert.equal(characterRuns.length, 108 + 28 + 1);
  // The retired X-Men pair shared one group; its replacements are two separately addable guides.
  assert.equal(new Set(characterRuns.map((entry) => entry.group ?? entry.id)).size, 108 + 28 + 1);

});

test('Venom preserves every source occurrence through its published guide', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const manifest = await readJson('src/data/curated-lists.json');
  const catalog = await readJson('src/data/catalog.json');
  const packet = await readJson(`scripts/data/cbh-packets/${venomCandidateId}.json`);
  const mapping = await readJson(`scripts/data/cbh-mappings/${venomCandidateId}.json`);
  const report = await readJson(`scripts/data/cbh-overlaps/${venomCandidateId}.json`);
  const generated = await readJson('src/data/venom_reading_order.json');
  const markdown = await readFile(path.join(root, 'src/data/orders/venom-reading-order.md'), 'utf8');
  const parsed = parseChecklist(markdown);
  const record = inventory.find((entry) => entry.id === venomCandidateId);
  const reviewedLibraryDigest = report.libraryDigest;

  assert.equal(record?.centralDisposition, 'pilot-approved');
  assert.equal(record?.deliveryStatus, 'shipped');
  assert.equal(record?.metadataHorizonStatus, 'approved');
  assert.match(record?.reason ?? '', /610 exact provider-resolved comics/i);
  assert.match(record?.reason ?? '', /33 exact official-link-only comics with refused optional details/i);
  assert.match(record?.reason ?? '', /24 approved non-none relationships/i);
  assert.doesNotThrow(() => validateFrozenPacket(packet, {
    expectedId: venomCandidateId,
    inventoryRecord: record,
    catalogEntries: manifest.lists,
  }));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: reviewedLibraryDigest,
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }));

  assert.equal(packet.sourceOccurrenceCount, 932);
  assert.equal(packet.rows.length, 643);
  assert.equal(packet.repeatedSourceReferences.length, 286);
  assert.equal(Object.hasOwn(packet, 'sourceGaps'), false);
  assert.equal(new Set([
    ...packet.rows,
    ...packet.repeatedSourceReferences,
  ].map((entry) => entry.sourceRangeReference)).size, 125);
  assert.deepEqual(packet.excludedSourceRows.map((entry) => [
    entry.sourcePosition,
    entry.sourceIssueReference,
  ]), [
    [29, 'Marvel Graphic Novel #68'],
    [99, 'Silver Sable & the Wild Pack #18'],
    [100, 'Silver Sable & the Wild Pack #19'],
  ]);
  assert.deepEqual(packet.sourceGapResolutions.map((entry) => entry.sourcePosition), [
    898, 899, 900, 901, 902, 903, 905, 906, 907, 908, 909, 910, 911, 912, 913, 914,
    915, 916, 917, 918, 920, 921, 922, 923, 924, 925, 926, 927, 928, 929, 930, 931, 932,
  ]);
  assert.equal(mapping.rows.length, 643);
  assert.equal(new Set(mapping.rows.map((row) => String(row.selectedIssueId))).size, 643);
  assert.equal(Object.hasOwn(mapping, 'sourceGaps'), false);
  assert.deepEqual(mapping.sourceGapResolutions, packet.sourceGapResolutions);
  assert.equal(report.candidateCount, 643);
  assert.equal(report.comparisonCount, 138);
  assert.equal(report.libraryDigest, reviewedLibraryDigest);
  assert.equal(record?.overlapIds.length, 24);
  const reportOverlapIds = report.comparisons
    .filter((comparison) => comparison.relationship !== 'none')
    .map((comparison) => comparison.orderId);
  assert.equal(reportOverlapIds.length, 15);
  assert.ok(reportOverlapIds.every((id) => record?.overlapIds.includes(id)));
  assert.equal(mapping.relationshipReview.authorityIdentity, 'GPT-5.6 Sol');
  assert.equal(mapping.relationshipReview.dispositions.length, 138);
  assert.match(mapping.relationshipReview.rationale, /174 current catalog orders/);
  assert.match(mapping.relationshipReview.rationale, /Twenty-four non-none relationships/);

  const manifestEntry = manifest.lists.find((entry) => entry.id === venomCandidateId);
  const catalogEntry = catalog.lists.find((entry) => entry.id === venomCandidateId);
  assert.equal(manifestEntry?.expect, 643);
  assert.equal(catalogEntry?.count, 643);
  assert.equal(generated.items.length, 643);
  assert.equal(generated.placeholders, 0);
  assert.deepEqual(
    generated.items.filter((item) => !item.placeholder).map((item) => String(item.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
  assert.deepEqual(
    parsed.entries.map((entry) => String(entry.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
  assert.equal(parsed.unresolved.length, 0);
});

test('Magneto publishes the complete reviewed settlement while preserving position 182', async () => {
  const expectedVector = [
    [102, 8797], [181, 84574], [214, 20817], [257, 12368], [258, 62577],
    [259, 62578], [297, 12369], [325, 12240], [326, 12241], [329, 12242],
    [394, 47716], [429, 648], [430, 727], [431, 524], [432, 769], [434, 840],
    [435, 924], [436, 49], [437, 1448], [438, 1539], [439, 1634], [440, 1729],
    [441, 1836], [442, 2017], [443, 2018], [445, 2092], [446, 2093],
    [447, 2198], [448, 2199], [465, 3464], [466, 3882], [467, 4069],
    [468, 4182], [469, 4282], [476, 3220], [477, 3430], [478, 3549],
    [479, 3956], [502, 41832], [583, 32573], [584, 32581], [585, 32585],
    [586, 32586], [587, 32589], [588, 32591], [589, 32593], [590, 32595],
    [591, 32597], [592, 32574], [593, 32577], [594, 32578], [595, 35294],
    [596, 35300], [597, 35298], [598, 36153], [599, 35296], [706, 59625],
  ];
  const settledPositions = new Set(expectedVector.map(([sourcePosition]) => sourcePosition));
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const packet = await readJson(`scripts/data/cbh-packets/${magnetoCandidateId}.json`);
  const mapping = await readJson(`scripts/data/cbh-mappings/${magnetoCandidateId}.json`);
  const report = await readJson(`scripts/data/cbh-overlaps/${magnetoCandidateId}.json`);
  const manifest = await readJson('src/data/curated-lists.json');
  const catalog = await readJson('src/data/catalog.json');
  const generated = await readJson('src/data/magneto_reading_order.json');
  const markdown = await readFile(path.join(root, 'src/data/orders/magneto-reading-order.md'), 'utf8');
  const ledger = await readJson('scripts/data/cbh-source-ledgers/magneto-occurrences.json');
  const record = inventory.find((entry) => entry.id === magnetoCandidateId);
  const parsed = parseChecklist(markdown);
  const currentReport = await buildCurrentReportForMapping(
    path.join(root, `scripts/data/cbh-mappings/${magnetoCandidateId}.json`),
    [],
    { excludedOrderIds: ['mcu-prep-shang-chi-and-the-legend-of-the-ten-rings', 'mcu-prep-thunderbolts', ...CBH_LATER_ORDER_IDS, 'nova-reading-order', 'mcu-prep-eternals', 'mcu-prep-fantastic-four-first-steps', 'mcu-prep-spider-man-brand-new-day', 'mcu-prep-she-hulk', 'mcu-prep-ms-marvel', 'mcu-prep-captain-america-brave-new-world'] },
  );
  const reviewedLibraryDigest = currentReport.libraryDigest;
  const positions = [
    ...sourcePositionsForPacket(packet),
    ...packet.repeatedSourceReferences.map((entry) => entry.sourcePosition),
    ...packet.sourceGaps.map((entry) => entry.sourcePosition),
    ...packet.excludedSourceRows.map((entry) => entry.sourcePosition),
  ];

  assert.doesNotThrow(() => validateFrozenPacket(packet, {
    expectedId: magnetoCandidateId,
    inventoryRecord: record,
    catalogEntries: manifest.lists,
  }));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  assert.doesNotThrow(() => assertMappingMatchesPacketOccurrences(packet, mapping));
  assert.equal(currentReport.reportDigest, report.reportDigest);
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: reviewedLibraryDigest,
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }));

  assert.equal(packet.sourceOccurrenceCount, 811);
  assert.equal(packet.rows.length, 751);
  assert.equal(packet.repeatedSourceReferences.length, 48);
  assert.equal(packet.sourceGaps.length, 1);
  assert.equal(packet.excludedSourceRows.length, 11);
  assert.equal(packet.sourceGapResolutions.length, 57);
  assert.equal(new Set(positions).size, 811);
  assert.deepEqual(
    [...positions].sort((left, right) => left - right),
    Array.from({ length: 811 }, (_, index) => index + 1),
  );
  assert.equal(new Set(mapping.rows.map((row) => String(row.selectedIssueId))).size, 751);
  assert.deepEqual(
    packet.sourceGapResolutions.map((resolution) => [
      resolution.sourcePosition,
      resolution.selectedIssueId,
    ]),
    expectedVector,
  );
  assert.deepEqual(
    mapping.rows
      .filter((row) => settledPositions.has(row.sourcePosition))
      .map((row) => [row.sourcePosition, Number(row.selectedIssueId)]),
    expectedVector,
  );
  assert.deepEqual(mapping.sourceGapResolutions, packet.sourceGapResolutions);
  const originalRepeatPositions = new Set(
    ledger.occurrences
      .filter((entry) => entry.disposition === 'repeat')
      .map((entry) => entry.sourcePosition),
  );
  const resolvedDuplicateRepeats = packet.repeatedSourceReferences.filter((entry) => (
    !originalRepeatPositions.has(entry.sourcePosition)
  ));
  assert.equal(resolvedDuplicateRepeats.length, 17);
  assert.equal(
    new Set(resolvedDuplicateRepeats.map((entry) => entry.canonicalRow)).size,
    17,
  );
  assert.ok(resolvedDuplicateRepeats.every((entry) => (
    Number.isInteger(entry.canonicalRow)
      && packet.rows[entry.canonicalRow - 1]?.candidateIssueId != null
  )));
  assert.equal(
    packet.repeatedSourceReferences.some((entry) => (
      Object.hasOwn(entry, 'canonicalGapSourcePosition')
        || Object.hasOwn(entry, 'canonicalGapPosition')
    )),
    false,
  );
  const repeat224 = packet.repeatedSourceReferences.find((entry) => entry.sourcePosition === 224);
  const repeat605 = packet.repeatedSourceReferences.find((entry) => entry.sourcePosition === 605);
  assert.equal(packet.rows[repeat224.canonicalRow - 1].sourcePosition, 214);
  assert.equal(packet.rows[repeat605.canonicalRow - 1].sourcePosition, 591);

  assert.deepEqual(
    packet.sourceGaps.map((gap) => [gap.sourcePosition, gap.sourceIssueReference]),
    [[182, 'Marvel Treasury Edition (1974) #27']],
  );
  assert.equal(packet.sourceGaps[0].kind, 'published-metadata-gap');
  assert.equal(packet.sourceGaps[0].status, 'open');
  assert.match(packet.sourceGaps[0].auditBasis, /owner authorized retaining this source position/i);
  assert.doesNotMatch(packet.sourceGaps[0].auditBasis, /never existed|nonexistent/i);

  assert.equal(report.comparisonCount, 138);
  assert.equal(report.comparisons.filter((entry) => entry.relationship !== 'none').length, 39);
  assert.equal(mapping.relationshipReview.authorityIdentity, 'GPT-5.6 Sol');
  assert.equal(mapping.relationshipReview.dispositions.length, 138);
  assert.equal(record?.deliveryStatus, 'shipped');
  assert.deepEqual(
    record?.overlapIds,
    report.comparisons
      .filter((entry) => entry.relationship !== 'none')
      .map((entry) => entry.orderId),
  );
  assert.equal(manifest.lists.find((entry) => entry.id === magnetoCandidateId)?.expect, 752);
  assert.equal(catalog.lists.find((entry) => entry.id === magnetoCandidateId)?.count, 752);
  assert.equal(generated.items.length, 752);
  assert.equal(generated.placeholders, 1);
  assert.deepEqual(
    generated.unresolved.map((entry) => entry.title),
    ['Marvel Treasury Edition (1974) #27'],
  );
  assert.equal(parsed.entries.length, 751);
  assert.deepEqual(parsed.unresolved.map((entry) => Number(entry.sourceKey)), [182]);

  const officialOnlyIds = new Set([84574, 59625]);
  const officialOnlyCandidates = mapping.candidateMetadata.filter((candidate) => (
    officialOnlyIds.has(Number(candidate.id))
  ));
  assert.equal(officialOnlyCandidates.length, 2);
  assert.ok(officialOnlyCandidates.every((candidate) => (
    candidate.detailsRefused === true
      && candidate.onSaleDate === null
      && candidate.apiSeriesName === null
  )));
  const officialOnlyItems = generated.items.filter((item) => (
    officialOnlyIds.has(Number(item.issueId))
  ));
  assert.equal(officialOnlyItems.length, 2);
  assert.ok(officialOnlyItems.every((item) => (
    item.detailsRefused === true
      && item.digitalId === null
      && item.cover === null
  )));
});

test('X-Force publishes the exact settled source and bounded complete-library review', async () => {
  const inventory = await readJson('scripts/data/cbh-character-inventory.json');
  const manifest = await readJson('src/data/curated-lists.json');
  const catalog = await readJson('src/data/catalog.json');
  const packet = await readJson(`scripts/data/cbh-packets/${xForceCandidateId}.json`);
  const mapping = await readJson(`scripts/data/cbh-mappings/${xForceCandidateId}.json`);
  const report = await readJson(`scripts/data/cbh-overlaps/${xForceCandidateId}.json`);
  const generated = await readJson('src/data/x_force_reading_order.json');
  const markdown = await readFile(path.join(root, 'src/data/orders/x-force-reading-order.md'), 'utf8');
  const parsed = parseChecklist(markdown);
  const record = inventory.find((entry) => entry.id === xForceCandidateId);
  const manifestEntry = manifest.lists.find((entry) => entry.id === xForceCandidateId);
  const catalogEntry = catalog.lists.find((entry) => entry.id === xForceCandidateId);
  const exactResolutions = [
    [32, 23285], [33, 23286], [51, 47464], [208, 23618], [209, 23773],
    [210, 23971], [211, 24171], [212, 24631], [216, 27620], [236, 33736],
    [237, 33740], [238, 33743], [250, 27348], [251, 28415], [252, 30700],
    [253, 30701], [279, 32598], [280, 30703], [281, 30704], [406, 49296],
    [407, 49298], [408, 49299], [409, 49300],
  ];
  const expectedNonNone = [
    ['amazing-spider-man-reading-order-modern-marvel-era', 'partial', 2],
    ['childs-play', 'existing-subset', 4],
    ['deadpool-best-of', 'partial', 5],
    ['fatal-attractions', 'partial', 1],
    ['magneto-reading-order', 'partial', 40],
    ['messiah-war', 'existing-subset', 10],
    ['necrosha', 'existing-subset', 14],
    ['phalanx-covenant', 'partial', 3],
    ['phalanx-reading-order', 'partial', 3],
    ['second-coming', 'partial', 14],
    ['wolverine-reading-order', 'partial', 64],
    ['x-cutioners-song', 'existing-subset', 13],
    ['x-men-divided-we-stand', 'partial', 13],
    ['x-men-regenesis', 'partial', 1],
  ];

  for (const [sourcePosition, issueId] of exactResolutions) {
    assert.equal(
      mapping.rows.find((row) => row.sourcePosition === sourcePosition)?.selectedIssueId,
      issueId,
      `X-Force source position ${sourcePosition} must resolve to issue ${issueId}`,
    );
  }
  assert.doesNotThrow(() => validateFrozenPacket(packet, {
    expectedId: xForceCandidateId,
    inventoryRecord: record,
    catalogEntries: manifest.lists,
  }));
  assert.doesNotThrow(() => validateMappingDigest(mapping));
  assert.doesNotThrow(() => assertMappingMatchesPacketOccurrences(packet, mapping));
  assert.doesNotThrow(() => validateReportDigest(report));
  assert.doesNotThrow(() => assertApprovedRelationshipReview({
    packet,
    mapping,
    report,
    currentLibraryDigest: report.libraryDigest,
    expectedOrderIds: report.comparisons.map((comparison) => comparison.orderId),
  }));

  assert.equal(packet.sourceOccurrenceCount, 409);
  assert.equal(packet.rows.length, 285);
  assert.equal(packet.repeatedSourceReferences.length, 81);
  assert.equal(packet.sourceGaps, undefined);
  assert.equal(packet.sourceGapResolutions.length, 23);
  assert.equal(packet.excludedSourceRows.length, 43);
  assert.equal(new Set([
    ...sourcePositionsForPacket(packet),
    ...packet.repeatedSourceReferences.map((entry) => entry.sourcePosition),
    ...packet.excludedSourceRows.map((entry) => entry.sourcePosition),
  ]).size, 409);
  assert.deepEqual(
    packet.sourceGapResolutions.map((entry) => [entry.sourcePosition, entry.selectedIssueId]),
    exactResolutions,
  );
  assert.ok(packet.sourceGapResolutions.every((resolution) => (
    resolution.resolutionKind === 'exact-issue'
      && resolution.evidenceDigest === sourceGapResolutionDigestFor(resolution)
      && resolution.evidenceSources.some((source) => (
        source.kind === 'owner-availability-review'
          && source.url === 'https://github.com/raymond-nassar/recap-page/issues/321'
      ))
  )));
  assert.equal(
    digestCanonicalJson(packet.sourceGapResolutions),
    '5dd58f5d27ed93ef250159b61f2d3b05da1a836ecd539d6569ec6950abfddb43',
  );
  assert.equal(new Set(mapping.rows.map((row) => row.selectedIssueId)).size, 285);
  assert.equal(mapping.candidateMetadata.length, 285);
  assert.deepEqual(mapping.sourceGapResolutions, packet.sourceGapResolutions);
  assert.equal(report.candidateCount, 285);
  assert.equal(report.comparisonCount, 165);

  assert.deepEqual(
    report.comparisons
      .filter((comparison) => comparison.relationship !== 'none')
      .map((comparison) => [comparison.orderId, comparison.relationship, comparison.sharedCount]),
    expectedNonNone,
  );
  assert.equal(mapping.relationshipReview.dispositions.length, report.comparisonCount);
  assert.equal(mapping.relationshipReview.authorityIdentity, 'GPT-5.6 Sol');
  assert.equal(manifestEntry.expect, 285);
  assert.equal(catalogEntry.count, 285);
  assert.equal(catalogEntry.coverIssueId, 10441);
  assert.equal(
    `${catalogEntry.cover.path}.${catalogEntry.cover.ext}`,
    'https://i.annihil.us/u/prod/marvel/i/mg/9/00/4c7d506d22f2b.jpg',
  );
  assert.equal(generated.count, 285);
  assert.equal(generated.placeholders, 0);
  assert.equal(generated.items.filter((item) => !item.placeholder).length, 285);
  assert.equal(new Set(generated.items.map((item) => item.issueId)).size, 285);
  assert.equal(parsed.unresolved.length, 0);
  assert.deepEqual(
    generated.items.filter((item) => !item.placeholder).map((item) => String(item.issueId)),
    mapping.rows.map((row) => String(row.selectedIssueId)),
  );
  assert.equal(record.position, 123);
  assert.deepEqual(record.sourcePositions, [10]);
  assert.deepEqual(record.catalogIds, [xForceCandidateId]);
  assert.deepEqual(record.overlapIds, expectedNonNone.map(([id]) => id));
});
