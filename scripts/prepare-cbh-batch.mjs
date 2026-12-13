#!/usr/bin/env node

import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createJsonFetcher } from './lib/fetch-json.mjs';
import { resolveMapping } from './resolve-cbh-order.mjs';
import { mappedTrackingId, serviceIdentityFor } from './lib/cbh-service-identity.mjs';
import { issueIdsFromValue } from './lib/cbh-overlap.mjs';
import { normalizeTitle } from '../src/js/lib/markdown.js';
import {
  assertParentSourceMapping,
  mappingDigestFor,
  sourceOccurrenceCountFor,
  sourcePositionsForPacket,
  validateFrozenPacket,
  validateInventory,
  validateInventoryState,
  validateParentSourceBinding,
  validateParentSourceInventoryPeers,
} from './lib/cbh-inventory.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://marvel.emreparker.com/v1';
const OUTPUT_DIR = path.join(ROOT, 'scripts', 'data', 'cbh-mappings');
const PACKETS_DIR = path.join(ROOT, 'scripts', 'data', 'cbh-packets');
const OVERLAPS_DIR = path.join(ROOT, 'scripts', 'data', 'cbh-overlaps');
const INVENTORY_PATHS = Object.freeze([
  path.join(ROOT, 'scripts', 'data', 'cbh-modern-inventory.json'),
  path.join(ROOT, 'scripts', 'data', 'cbh-supplemental-inventory.json'),
  path.join(ROOT, 'scripts', 'data', 'cbh-character-inventory.json'),
  path.join(ROOT, 'scripts', 'data', 'cbh-ultimate-inventory.json'),
  path.join(ROOT, 'scripts', 'data', 'cbh-young-readers-inventory.json'),
]);
const MANIFEST_PATH = path.join(ROOT, 'src', 'data', 'curated-lists.json');
const RETRIEVED_AT = '2026-08-21';

const SERIES = Object.freeze({
  secretWar: { id: 418, title: 'Secret War', year: 2004 },
  decimationDayAfter: {
    id: 974,
    title: 'Decimation: House of M: The Day After',
    year: 2005,
    selectionNote: 'Marvel uses a hyphen and a trailing 1 in the one-issue series name.',
  },
  sentinelSquad: {
    id: 990,
    title: 'Sentinel Squad',
    year: 2006,
    selectionNote: 'Marvel expands the source title to Sentinel Squad O*N*E.',
  },
  newXMen: { id: 749, title: 'New X-Men', year: 2004 },
  mutopiaX: { id: 915, title: 'Mutopia X', year: 2005 },
  xMen: { id: 403, title: 'X-Men', year: 2004 },
  sonOfM: { id: 980, title: 'Son of M', year: 2005 },
  xMen198: { id: 985, title: 'X-Men: The 198', year: 2006 },
  generationM: { id: null, title: 'Generation M', year: null },
  xFactor: { id: 1035, title: 'X-Factor', year: 2005 },
  deadlyGenesis: { id: 345, title: 'X-Men: Deadly Genesis', year: 2005 },
  uncannyXMen: { id: 2258, title: 'Uncanny X-Men', year: 1963 },
  endangeredSpecies: { id: 2402, title: 'X-Men: Endangered Species', year: 2007 },
  friendlySpiderMan: { id: 877, title: 'Friendly Neighborhood Spider-Man', year: 2005 },
  marvelKnightsSpiderMan: { id: 721, title: 'Marvel Knights Spider-Man', year: 2004 },
  amazingSpiderMan: { id: 454, title: 'Amazing Spider-Man', year: 1999 },
  incredibleHulkModern: {
    id: 465,
    title: 'Incredible Hulk',
    year: 1999,
    selectionNote: 'Marvel indexes the 1999 to 2008 Incredible Hulk run under the shorter series name Hulk.',
  },
  wwhPrologue: { id: 2220, title: 'World War Hulk Prologue: World Breaker', year: 2007 },
  worldWarHulk: { id: 2400, title: 'World War Hulk', year: 2007 },
  ghostRider2006: { id: 1104, title: 'Ghost Rider', year: 2006 },
  ironManDirector: {
    id: 835,
    title: 'Iron Man: Director of S.H.I.E.L.D.',
    year: 2004,
    selectionNote: 'Marvel keeps these Director of S.H.I.E.L.D. issues in The Invincible Iron Man series.',
  },
  wwhFrontLine: { id: 2407, title: 'World War Hulk: Front Line', year: 2007 },
  wwhXMen: { id: 2418, title: 'World War Hulk: X-Men', year: 2007 },
  irredeemableAntMan: {
    id: 977,
    title: 'Irredeemable Ant-Man',
    year: 2006,
    selectionNote: 'Marvel adds the leading article in The Irredeemable Ant-Man.',
  },
  wwhGammaCorps: { id: 2538, title: 'World War Hulk: Gamma Corps', year: 2007 },
  avengersInitiative: { id: 1945, title: 'Avengers: The Initiative', year: 2007 },
  heroesForHire2006: { id: 1121, title: 'Heroes for Hire', year: 2006 },
  punisherWarJournal: { id: 1112, title: 'Punisher War Journal', year: 2006 },
  wwhAftersmash: {
    id: 3020,
    title: 'World War Hulk: Aftersmash',
    year: 2007,
    selectionNote: 'The source omits #1; Marvel names a one-issue series WORLD WAR HULK: AFTERSMASH 1.',
  },
  wwhDamageControl: {
    id: 3422,
    title: 'World War Hulk: Damage Control',
    year: 2008,
    selectionNote: 'Marvel names this exact three-issue series Wwh Aftersmash: Damage Control.',
  },
  incredibleHercules112: {
    id: 465,
    title: 'Incredible Hercules',
    year: 1999,
    selectionNote: 'Marvel indexes the source reference as Hulk (1999) #112 immediately before Incredible Hercules #113.',
  },
  incredibleHercules: { id: 3762, title: 'Incredible Hercules', year: 2008 },
  hulkVsHercules: { id: 7078, title: 'Hulk vs. Hercules: When Titans Collide', year: 2008 },
  wwhWarbound: { id: 3171, title: 'World War Hulk: Warbound', year: 2007 },
  hulk2008: { id: 3374, title: 'Hulk', year: 2008 },
  planetSkaarPrologue: {
    id: 7461,
    title: 'Planet Skaar Prologue',
    year: 2009,
    selectionNote: 'The source omits #1; Marvel names a one-issue series PLANET SKAAR PROLOGUE 1.',
  },
  skaarSonOfHulk: { id: 5002, title: 'Skaar: Son of Hulk', year: 2008 },
  incredibleHulks: { id: 8842, title: 'Incredible Hulks', year: 2010 },
  whatIfPlanetHulk: {
    id: 3915,
    title: 'What If? Featuring Planet Hulk',
    year: 2007,
    selectionNote: 'The source phrase resolves to Marvel series What If? Planet Hulk, which contains one issue.',
  },
  fallAlpha: { id: 9136, title: 'Fall of the Hulks: Alpha', year: 2009 },
  fallGamma: { id: 9069, title: 'Fall of the Hulks: Gamma', year: 2009 },
  fallModok: { id: null, title: 'Fall of the Hulks: MODOK', year: null },
  fallRedHulk: { id: 9187, title: 'Fall of the Hulks: Red Hulk', year: 2010 },
  fallSavageSheHulks: { id: 9306, title: 'Fall of the Hulks: The Savage She-Hulks', year: 2010 },
  worldWarHulks: { id: 9737, title: 'World War Hulks', year: 2010 },
  hulkedOutHeroes: { id: 9714, title: 'World War Hulks: Hulked Out Heroes', year: 2010 },
  spiderManVsThor: {
    id: 11280,
    title: 'World War Hulks: Spider-Man & Thor',
    year: 2010,
    selectionNote: 'Marvel writes Vs. where the source writes an ampersand.',
  },
  wolverineVsCaptainAmerica: {
    id: 11283,
    title: 'World War Hulks: Wolverine & Captain America',
    year: 2010,
    selectionNote: 'Marvel writes Vs. where the source writes an ampersand.',
  },
  shadowland: { id: 9934, title: 'Shadowland', year: 2010 },
  daredevil: { id: 449, title: 'Daredevil', year: 1998 },
  shadowlandBlood: { id: 10922, title: 'Shadowland: Blood on the Streets', year: 2010 },
  shadowlandMoonKnight: { id: 11712, title: 'Shadowland: Moon Knight', year: 2010 },
  shadowlandPowerMan: { id: 10913, title: 'Shadowland: Power Man', year: 2010 },
  shadowlandDaughters: { id: 12206, title: 'Shadowland: Daughters of the Shadow', year: 2010 },
  shadowlandElektra: { id: 11291, title: 'Shadowland: Elektra', year: 2010 },
  shadowlandSpiderMan: { id: 11287, title: 'Shadowland: Spider-Man', year: 2010 },
  thunderbolts: { id: 18527, title: 'Thunderbolts', year: 2006 },
  shadowlandGhostRider: { id: 11288, title: 'Shadowland: Ghost Rider', year: 2010 },
  shadowlandAfterFall: {
    id: 13252,
    title: 'Shadowland: After the Fall',
    year: 2010,
    selectionNote: 'Marvel names the one-issue series SHADOWLAND: AFTER THE FALL 1.',
  },
  chaosWar: { id: 11854, title: 'Chaos War', year: 2010 },
  chaosWarThor: { id: 13253, title: 'Chaos War: Thor', year: 2010 },
  chaosKing: { id: 13261, title: 'Chaos War: Chaos King', year: 2010 },
  chaosDeadAvengers: { id: 13257, title: 'Chaos War: Dead Avengers', year: 2010 },
  chaosAlphaFlight: { id: 13260, title: 'Chaos War: Alpha Flight', year: 2010 },
  chaosGodSquad: { id: 13258, title: 'Chaos War: God Squad', year: 2010 },
  chaosAres: { id: 13259, title: 'Chaos War: Ares', year: 2010 },
  chaosXMen: { id: 13588, title: 'Chaos War: X-Men', year: 2010 },
  fearBookSkull: {
    id: 13822,
    title: 'Fear Itself: The Book of the Skull',
    year: 2011,
    selectionNote: 'Marvel writes the one-shot series name in capitals with a trailing 1.',
  },
  fearSinsPast: { id: 13858, title: "Fear Itself: Sin's Past", year: 2011 },
  fearItself: { id: 13691, title: 'Fear Itself', year: 2010 },
  fearHomeFront: { id: 13881, title: 'Fear Itself: The Home Front', year: 2010 },
  journeyMystery: { id: 14764, title: 'Journey Into Mystery', year: 2011 },
  invincibleIronMan: { id: 4889, title: 'Invincible Iron Man', year: 2008 },
  fearSpiderMan: { id: 13854, title: 'Fear Itself: Spider-Man', year: 2011 },
  fearWorthy: { id: 13827, title: 'Fear Itself: The Worthy', year: 2011 },
  avengers2010: { id: 9085, title: 'Avengers', year: 2010 },
  herc: { id: 9898, title: 'Herc', year: 2010 },
  fearDeadpool: { id: 14095, title: 'Fear Itself: Deadpool', year: 2011 },
  fearYouth: { id: 13855, title: 'Fear Itself: Youth in Revolt', year: 2011 },
  fearWolverine: { id: 14065, title: 'Fear Itself: Wolverine', year: 2011 },
  secretAvengers: { id: 9799, title: 'Secret Avengers', year: 2010 },
  ironMan20: { id: 9924, title: 'Iron Man 2.0', year: 2011 },
  fearFF: { id: 14102, title: 'Fear Itself: FF', year: 2011 },
  alphaFlight: { id: 13907, title: 'Alpha Flight', year: 2011 },
  avengersAcademy: { id: 9086, title: 'Avengers Academy', year: 2010 },
  ghostRider2011: { id: 14018, title: 'Ghost Rider', year: 2011 },
  fearFearsomeFour: { id: 14022, title: 'Fear Itself: Fearsome Four', year: 2011 },
  heroesForHire2010: { id: 13330, title: 'Heroes for Hire', year: 2010 },
  blackPantherManWithoutFear: { id: 15691, title: 'Black Panther: The Man Without Fear', year: 2010 },
  fearUncannyXForce: { id: 14151, title: 'Fear Itself: Uncanny X-Force', year: 2011 },
  newAvengers: { id: 9922, title: 'New Avengers', year: 2010 },
  newMutants: { id: 7455, title: 'New Mutants', year: 2009 },
  fearBlackWidow: { id: 14104, title: 'Fear Itself: Black Widow', year: 2011 },
  fearDeep: { id: 14059, title: 'Fear Itself: The Deep', year: 2011 },
  throneOfBlood: { id: 14153, title: 'Tomb of Dracula Presents: Throne of Blood', year: 2011 },
  fearHulkDracula: {
    id: 14697,
    title: 'Fear Itself: Hulk vs. Dracula',
    year: 2011,
    selectionNote: 'Marvel omits the Fear Itself prefix from the selected Hulk Vs. Dracula series.',
  },
  fearMonkeyKing: {
    id: 14800,
    title: 'Fear Itself: The Monkey King',
    year: 2011,
    selectionNote: 'Marvel drops the leading article from the selected Monkey King one-shot.',
  },
  mightyThor: { id: 13757, title: 'The Mighty Thor', year: 2011 },
  fearFellowship: {
    id: 13857,
    title: 'Fear Itself: The Fellowship of Fear',
    year: 2011,
    selectionNote: 'Marvel drops the leading article from the selected Fellowship of Fear one-shot.',
  },
  fearFearless: { id: 14804, title: 'Fear Itself: The Fearless', year: 2011 },
  battleScars: { id: 15370, title: 'Battle Scars', year: 2011 },
  incredibleHulk2011: { id: 14876, title: 'Incredible Hulk', year: 2011 },
  defenders: { id: 14701, title: 'Defenders', year: 2011 },
  captainAmerica: { id: 13830, title: 'Captain America', year: 2011 },
  avengersAssemble: { id: 15373, title: 'Avengers Assemble', year: 2012 },
  ageOfUltron: { id: 17318, title: 'Age of Ultron', year: 2013 },
  fantasticFour2012: { id: 16557, title: 'Fantastic Four', year: 2012 },
  superiorSpiderMan: { id: 17554, title: 'Superior Spider-Man', year: 2013 },
  ultron: { id: 17900, title: 'Ultron', year: 2013 },
  uncannyAvengers: { id: 16414, title: 'Uncanny Avengers', year: 2012 },
  fearlessDefenders: { id: 17370, title: 'Fearless Defenders', year: 2013 },
  avengersAI: { id: 17954, title: 'Avengers A.I.', year: 2013 },
  hunger: { id: 18248, title: 'Hunger', year: 2013 },
  thanosRising: { id: 17661, title: 'Thanos Rising', year: 2013 },
  avengers2012: { id: 16452, title: 'Avengers', year: 2012 },
  infinity: { id: 17735, title: 'Infinity', year: 2013 },
  newAvengers2013: { id: 16451, title: 'New Avengers', year: 2013 },
  infinityAgainstTide: { id: null, title: 'Infinity: Against the Tide', year: null },
  nova2013: { id: 16411, title: 'Nova', year: 2013 },
  captainMarvel2012: { id: 16280, title: 'Captain Marvel', year: 2012 },
  thunderbolts2012: { id: 17154, title: 'Thunderbolts', year: 2012 },
  mightyAvengers: { id: 18309, title: 'Mighty Avengers', year: 2013 },
  infinityHunt: { id: 18140, title: 'Infinity: The Hunt', year: 2013 },
  infinityHeist: { id: 18339, title: 'Infinity: Heist', year: 2013 },
  superiorSpiderTeamUp: { id: 18102, title: 'Superior Spider-Man Team-Up', year: 2013 },
  secretAvengers2013: { id: 17547, title: 'Secret Avengers', year: 2013 },
  guardiansGalaxy2013: { id: 16410, title: 'Guardians of the Galaxy', year: 2013 },
  wolverineXMenAnnual: { id: 17901, title: 'Wolverine & the X-Men Annual', year: 2013 },
  thanosGodUpThere: { id: 19049, title: 'Thanos: A God Up There Listening Infinite Comic', year: 2014 },
  inhumanity: { id: 18499, title: 'Inhumanity', year: 2013 },
  inhumanityAwakening: { id: 18556, title: 'Inhumanity: The Awakening', year: 2013 },
  inhumanitySuperiorSpiderMan: { id: 18618, title: 'Inhumanity: Superior Spider-Man', year: 2014 },
  indestructibleHulk: { id: 16583, title: 'Indestructible Hulk', year: 2012 },
  uncannyXMen2013: { id: 17602, title: 'Uncanny X-Men', year: 2013 },
  inhuman: { id: 18065, title: 'Inhuman', year: 2014 },
  ironMan2012: { id: 16593, title: 'Iron Man', year: 2012 },
  originalSin: { id: 18681, title: 'Original Sin', year: 2014 },
  amazingSpiderMan2014: {
    id: 17285,
    title: 'Amazing Spider-Man',
    year: 2014,
    selectionNote: 'Marvel adds the leading article in The Amazing Spider-Man; the reviewed issues are from this 2014 series.',
  },
  originalSinSecretAvengers: { id: 19032, title: 'Original Sin: Secret Avengers Infinite Comic', year: 2014 },
  deadpool2012: { id: 16542, title: 'Deadpool', year: 2012 },
  fantasticFour2014: { id: 18700, title: 'Fantastic Four', year: 2014 },
  daredevil2014: { id: 18457, title: 'Daredevil', year: 2014 },
  originalSins: { id: 19030, title: 'Original Sins', year: 2014 },
  allNewInvaders: { id: 18315, title: 'All-New Invaders', year: 2014 },
  originalSinAnnual: { id: 19080, title: 'Original Sin Annual', year: 2014 },
  wolverine2013: { id: 17615, title: 'Wolverine', year: 2013 },
  wolverine2014: { id: 18517, title: 'Wolverine', year: 2014 },
  wolverineAnnual2014: { id: 19071, title: 'Wolverine Annual', year: 2014 },
  deathOfWolverine: { id: 19073, title: 'Death of Wolverine', year: 2014 },
  weaponXProgram: { id: 19162, title: 'Death of Wolverine: The Weapon X Program', year: 2014 },
  lifeAfterLogan: {
    id: 19161,
    title: 'Death of Wolverine: Life After Logan',
    year: 2014,
    selectionNote: 'Marvel writes the one-shot series name in capitals with a trailing 1.',
  },
  deadpoolCaptainAmerica: {
    id: 19087,
    title: 'Death of Wolverine: Deadpool & Captain America',
    year: 2014,
    selectionNote: 'Marvel writes the one-shot series name in capitals with a trailing 1.',
  },
  storm2014: { id: 19046, title: 'Storm', year: 2014 },
  nightcrawler2014: { id: 18875, title: 'Nightcrawler', year: 2014 },
  wolverineXMen2014: { id: 18406, title: 'Wolverine & the X-Men', year: 2014 },
  loganLegacy: { id: 19083, title: 'Death of Wolverine: The Logan Legacy', year: 2014 },
  wolverines: {
    id: 19794,
    title: 'Death of Wolverine: Wolverines',
    year: 2015,
    selectionNote: 'Marvel shortens the source label to Wolverines.',
  },
  magneto2014: { id: 18407, title: 'Magneto', year: 2014 },
  captainAmerica2012: { id: 16516, title: 'Captain America', year: 2012 },
  lokiAgentAsgard: { id: 18340, title: 'Loki: Agent of Asgard', year: 2014 },
  axis: { id: 18904, title: 'Avengers & X-Men: Axis', year: 2014 },
  axisRevolutions: { id: 19086, title: 'Axis: Revolutions', year: 2014 },
  allNewXFactor: { id: 18136, title: 'All-New X-Factor', year: 2014 },
  superiorIronMan: { id: 19164, title: 'Superior Iron Man', year: 2014 },
  axisHobgoblin: { id: 19084, title: 'Axis: Hobgoblin', year: 2014 },
  axisCarnage: { id: 19085, title: 'Axis: Carnage', year: 2014 },
  captainAmericaMightyAvengers: { id: 19160, title: 'Captain America & The Mighty Avengers', year: 2014 },
  amazingXMen: { id: 18142, title: 'Amazing X-Men', year: 2013 },
  avengersWorld: { id: 18398, title: 'Avengers World', year: 2014 },
  edgeSpiderVerse: { id: 19075, title: 'Edge of Spider-Verse', year: 2014 },
  spiderMan2099: { id: 18891, title: 'Spider-Man 2099', year: 2014 },
  spiderVerse: { id: 18892, title: 'Spider-Verse', year: 2014 },
  spiderVerseTeamUp: { id: 18893, title: 'Spider-Verse Team-Up', year: 2014 },
  scarletSpiders: { id: 18889, title: 'Scarlet Spiders', year: 2014 },
  spiderWoman2014: { id: 18894, title: 'Spider-Woman', year: 2014 },
  standoffPrelude: { id: 21284, title: 'Avengers Standoff: Welcome to Pleasant Hill', year: 2016 },
  standoffAlpha: { id: 21064, title: 'Avengers Standoff: Assault on Pleasant Hill Alpha', year: 2016 },
  agentsShield: { id: 20607, title: 'Agents of S.H.I.E.L.D.', year: 2016 },
  newAvengers2015: { id: 20841, title: 'New Avengers', year: 2015 },
  uncannyAvengers2015: { id: 20621, title: 'Uncanny Avengers', year: 2015 },
  allNewDifferentAvengers: { id: 20443, title: 'All-New, All-Different Avengers', year: 2015 },
  howlingCommandosShield: { id: 20815, title: 'Howling Commandos of S.H.I.E.L.D.', year: 2015 },
  captainAmericaSamWilson: { id: 20711, title: 'Captain America: Sam Wilson', year: 2015 },
  illuminati2015: { id: 20552, title: 'Illuminati', year: 2015 },
  standoffOmega: { id: 21095, title: 'Avengers Standoff: Assault on Pleasant Hill Omega', year: 2016 },
  thunderbolts2016: { id: 20884, title: 'Thunderbolts', year: 2016 },
  captainAmericaSteveRogers: { id: 21098, title: 'Captain America: Steve Rogers', year: 2016 },
  extraordinaryXMen: { id: 20460, title: 'Extraordinary X-Men', year: 2015 },
  uncannyXMen2016: { id: 20612, title: 'Uncanny X-Men', year: 2016 },
  allNewXMen2015: { id: 20622, title: 'All-New X-Men', year: 2015 },
  civilWarII: { id: 21417, title: 'Civil War II', year: 2016 },
  invincibleIronMan2015: { id: 20476, title: 'Invincible Iron Man', year: 2015 },
  allNewWolverine: { id: 20682, title: 'All-New Wolverine', year: 2015 },
  ultimates2015: { id: 20890, title: 'Ultimates', year: 2015 },
  civilWarIIUlysses: { id: null, title: 'Civil War II: Ulysses Infinite Comic', year: null },
  msMarvel2015: { id: 20615, title: 'Ms. Marvel', year: 2015 },
  captainMarvel2016: { id: 20718, title: 'Captain Marvel', year: 2016 },
  civilWarIIFcbd: {
    id: 21425,
    title: 'Free Comic Book Day Civil War II',
    year: 2016,
    selectionNote: 'Marvel writes the one-shot series name as a bundled Free Comic Book Day listing.',
  },
  civilWarIIGodsOne: { id: null, title: 'Civil War II: Gods of War', year: null },
  civilWarIIGods: { id: 21693, title: 'Civil War II: Gods of War', year: 2016 },
  spiderMan2016: { id: 20508, title: 'Spider-Man', year: 2016 },
  civilWarIIChoosingSides: { id: 21692, title: 'Civil War II: Choosing Sides', year: 2016 },
  deadpool2015: { id: 20613, title: 'Deadpool', year: 2015 },
  nova2015: { id: 20844, title: 'Nova', year: 2015 },
  powerManIronFist: { id: 21122, title: 'Power Man and Iron Fist', year: 2016 },
  patsyWalker: { id: 20845, title: 'Patsy Walker, A.K.A. Hellcat!', year: 2015 },
  civilWarIIAmazingSpiderMan: { id: 21691, title: 'Civil War II: Amazing Spider-Man', year: 2016 },
  spiderWoman2015: { id: 20618, title: 'Spider-Woman', year: 2015 },
  aForce2016: { id: 20606, title: 'A-Force', year: 2016 },
  internationalIronMan: { id: 20477, title: 'International Iron Man', year: 2016 },
  totallyAwesomeHulk: { id: 20614, title: 'The Totally Awesome Hulk', year: 2015 },
  uncannyInhumans: { id: 19780, title: 'Uncanny Inhumans', year: 2015 },
  mosaic2016: { id: 20818, title: 'Mosaic', year: 2016 },
  civilWarIIXMenOne: { id: null, title: 'Civil War II: X-Men', year: null },
  civilWarIIXMen: { id: 21696, title: 'Civil War II: X-Men', year: 2016 },
  civilWarIIKingpin: { id: 21695, title: 'Civil War II: Kingpin', year: 2016 },
  scarletWitch2015: { id: 20854, title: 'Scarlet Witch', year: 2015 },
  civilWarIIAccused: { id: null, title: 'Civil War II: The Accused', year: null },
  mockingbird2016: { id: 21245, title: 'Mockingbird', year: 2016 },
  spiderMan20992015: { id: 20511, title: 'Spider-Man 2099', year: 2015 },
  civilWarIIFallen: { id: 22292, title: 'The Fallen', year: 2016 },
  guardiansGalaxy2015: { id: 20465, title: 'Guardians of the Galaxy', year: 2015 },
  venomSpaceKnight: { id: 20896, title: 'Venom: Space Knight', year: 2015 },
  rocketRaccoonGroot: { id: 20493, title: 'Rocket Raccoon & Groot', year: 2016 },
  squadronSupreme2015: { id: 20517, title: 'Squadron Supreme', year: 2015 },
  civilWarIIOath: { id: 22391, title: 'Civil War II: The Oath', year: 2017 },
  amazingSpiderMan2017: {
    id: 20432,
    title: 'Amazing Spider-Man',
    year: 2017,
    selectionNote: 'Marvel adds the leading article in The Amazing Spider-Man; the reviewed issues are from this 2017-indexed series.',
  },
  cloneConspiracy: { id: 22654, title: 'The Clone Conspiracy', year: 2016 },
  silk2015: { id: 20499, title: 'Silk', year: 2015 },
  prowler2016: { id: 22535, title: 'Prowler', year: 2016 },
  cloneConspiracyOmega: { id: 23028, title: 'The Clone Conspiracy: Omega', year: 2017 },
  ivx: {
    id: 22644,
    title: 'Inhumans vs. X-Men',
    year: 2016,
    selectionNote: 'Marvel abbreviates the event series as Ivx; its seven issues are numbered 0 through 6.',
  },
  deadpoolMercs: { id: 21942, title: 'Deadpool & the Mercs for Money', year: 2016 },
  xSanction: { id: 14703, title: 'Avengers: X-Sanction', year: 2011 },
  avengersVsXMen: { id: 15305, title: 'Avengers vs. X-Men', year: 2012 },
  uncannyXMen2011: { id: 14914, title: 'Uncanny X-Men', year: 2011 },
  wolverineXMen: { id: 13910, title: 'Wolverine & The X-Men', year: 2011 },
  avxVersus: { id: 16230, title: 'Avengers vs. X-Men: Versus', year: 2011 },
  xMenLegacy: { id: 3754, title: 'X-Men Legacy', year: 2008 },
  avxConsequences: { id: 16510, title: 'AvX: Consequences', year: 2012 },
  maximumSecurityDangerousPlanet: {
    id: 3706,
    title: 'MAXIMUM SECURITY: DANGEROUS PLANET 1',
    year: 2000,
    selectionNote: 'The source shortens Marvel metadata\'s capitalized one-issue series name.',
  },
  ironMan1998: { id: 2572, title: 'Iron Man', year: 1998 },
  peterParkerSpiderMan: { id: 2060, title: 'Peter Parker: Spider-Man', year: 1999 },
  captainAmerica1998: { id: 1997, title: 'Captain America', year: 1998 },
  maximumSecurity: { id: 2049, title: 'Maximum Security', year: 2000 },
  thor1998: { id: 581, title: 'Thor', year: 1998 },
  blackPanther1998: { id: 2115, title: 'Black Panther', year: 1998 },
  captainMarvel2000: { id: 690, title: 'Captain Marvel', year: 2000 },
  bishopLastXMan: { id: 3753, title: 'Bishop: The Last X-Man', year: 1999 },
  thunderbolts1997: { id: 2296, title: 'Thunderbolts', year: 1997 },
  marvelKnights2000: { id: 2576, title: 'Marvel Knights', year: 2000 },
  gambit1999: { id: 21593, title: 'Gambit', year: 1999 },
  xMen1991: { id: 2265, title: 'X-Men', year: 1991 },
  xMenUnlimited1993: { id: 3637, title: 'X-Men Unlimited', year: 1993 },
  avengers1998: { id: 354, title: 'Avengers', year: 1998 },
  giantSizeHulk2006: {
    id: 1108,
    title: 'GIANT-SIZE HULK 1',
    year: 2006,
    selectionNote: 'The source shortens Marvel metadata\'s capitalized one-issue series name.',
  },
  annihilationConquestPrologue: {
    id: 2420,
    title: 'ANNIHILATION: CONQUEST PROLOGUE 1',
    year: 2007,
    selectionNote: 'The source shortens Marvel metadata\'s capitalized one-issue series name.',
  },
  annihilationConquestStarlord: { id: 2541, title: 'Annihilation: Conquest - Starlord', year: 2007 },
  annihilationConquestQuasar: { id: 2524, title: 'Annihilation: Conquest - Quasar', year: 2007 },
  annihilationConquestWraith: { id: 2532, title: 'Annihilation: Conquest - Wraith', year: 2007 },
  annihilationConquest: { id: 3061, title: 'Annihilation: Conquest', year: 2007 },
  nova2007: { id: 2504, title: 'Nova', year: 2007 },
  novaAnnual2008: { id: 3848, title: 'Nova Annual', year: 2008 },
  warOfKingsWarriors: { id: 8595, title: 'War of Kings: Warriors', year: 2009 },
  warOfKingsDarkhawk: { id: 6797, title: 'War of Kings: Darkhawk', year: 2009 },
  warOfKings: { id: 6972, title: 'War of Kings', year: 2009 },
  guardiansGalaxy2008: { id: 4885, title: 'Guardians of the Galaxy', year: 2008 },
  warOfKingsSavageSkaar: {
    id: 8238,
    title: 'WAR OF KINGS: SAVAGE WORLD OF SKAAR 1',
    year: 2009,
    selectionNote: 'The source writes Savage Sword where Marvel metadata writes Savage World and adds a trailing 1.',
  },
  warOfKingsAscension: { id: 7081, title: 'War of Kings: Ascension', year: 2009 },
  warOfKingsWhoWillRule: { id: 9033, title: 'War of Kings: Who Will Rule? One-Shot', year: 2009 },
  realmOfKings: { id: 9088, title: 'Realm of Kings', year: 2009 },
  realmOfKingsInhumans: { id: 9053, title: 'Realm of Kings Inhumans', year: 2009 },
  realmOfKingsImperialGuard: { id: 9052, title: 'Realm of Kings Imperial Guard', year: 2009 },
  realmOfKingsSonOfHulk: { id: 9252, title: 'Realm of Kings: Son of Hulk', year: 2010 },
  thanosImperativeIgnition: { id: 9803, title: 'The Thanos Imperative: Ignition', year: 2010 },
  thanosImperative: { id: 9950, title: 'The Thanos Imperative', year: 2010 },
  thanosImperativeDevastation: {
    id: 13604,
    title: 'THE THANOS IMPERATIVE: DEVASTATION 1',
    year: 2010,
    selectionNote: 'The source shortens Marvel metadata\'s capitalized one-issue series name.',
  },
  silentWar: { id: 1134, title: 'Silent War', year: 2007 },
  messiahComplex: { id: 2901, title: 'X-Men: Messiah Complex', year: 2007 },
  lucasBishop: { id: 43538, title: 'X-Men: The Times and Life of Lucas Bishop', year: 2009 },
  messiahWar: {
    id: 7002,
    title: 'X-FORCE/CABLE: MESSIAH WAR 1',
    year: 2009,
    selectionNote: 'The source calls the one-shot X-Men Messiah War; Marvel metadata names it X-Force/Cable: Messiah War 1.',
  },
  cable2008: { id: 4002, title: 'Cable', year: 2008 },
  xForce2008: { id: 3839, title: 'X-Force', year: 2008 },
  xNecrosha: {
    id: 9070,
    title: 'X Necrosha',
    year: 2009,
    selectionNote: 'The source hyphenates X-Necrosha; Marvel metadata uses a space.',
  },
  xNecroshaGathering: {
    id: 9177,
    title: 'X Necrosha: The Gathering',
    year: 2009,
    selectionNote: 'The source hyphenates X-Necrosha; Marvel metadata uses a space.',
  },
  xMenHope: { id: 9344, title: 'X-Men: Hope', year: 2010 },
  secondComingPrepare: {
    id: 9851,
    title: 'Second Coming: Prepare',
    year: 2010,
    selectionNote: 'The source adds an X-Men prefix that Marvel metadata omits.',
  },
  secondComing: { id: 9359, title: 'X-Men: Second Coming', year: 2010 },
  secondComingBlindScience: {
    id: 9808,
    title: 'X-Men: Second Coming - Revelations: Blind Science',
    year: 2010,
    selectionNote: 'The source shortens the one-shot title to X-Men: Blind Science.',
  },
  xMenHellbound: { id: 9981, title: 'X-Men: Hellbound', year: 2010 },
  xFactorQuickDead: {
    id: 4833,
    title: 'X-Factor: The Quick and the Dead',
    year: 2008,
    selectionNote: 'Marvel capitalizes the one-issue series name and adds a trailing 1.',
  },
  xForceSpecialNoDog: {
    id: 5024,
    title: "X-Force Special: Ain't No Dog",
    year: 2008,
    selectionNote: 'Marvel capitalizes the one-issue series name and adds a trailing 1.',
  },
  xForceAnnual2009: {
    id: 9119,
    title: 'X-Force Annual',
    year: 2009,
    selectionNote: 'The source labels the material 2010; Marvel indexes the issue in its 2009 annual series.',
  },
  wolverine2003: { id: 632, title: 'Wolverine', year: 2003 },
  cableKingSize: {
    id: 5749,
    title: 'Cable King-Size Spectacular',
    year: 2008,
    selectionNote: 'The source shortens the one-shot to King-Size Cable; Marvel capitalizes the series name and adds a trailing 1.',
  },
  xMenDividedWeStand: { id: 4880, title: 'X-Men: Divided We Stand', year: 2008 },
  youngXMen: { id: 4443, title: 'Young X-Men', year: 2008 },
  xMenFcbd2008: {
    id: 43531,
    title: 'X-Men Free Comic Book Day',
    year: 2008,
    selectionNote: 'Marvel has two identically named 2008 Free Comic Book Day series; issue 20905 is the X-Men story by Mike Carey and Greg Land.',
  },
  xMenManifestDestiny: { id: 5750, title: 'X-Men: Manifest Destiny', year: 2008 },
  wolverineManifestDestiny: { id: 5997, title: 'Wolverine: Manifest Destiny', year: 2008 },
  xMenManifestDestinyNightcrawler: {
    id: 7007,
    title: 'X-Men: Manifest Destiny - Nightcrawler',
    year: 2009,
  },
  eternals2008: { id: 5022, title: 'Eternals', year: 2008 },
  eternalsAnnual2008: {
    id: 6194,
    title: 'Eternals Annual',
    year: 2008,
    selectionNote: 'Marvel capitalizes the one-issue series name and adds a trailing 1.',
  },
  deadpool2008: { id: 5701, title: 'Deadpool', year: 2008 },
  nationX: { id: 9176, title: 'Nation X', year: 2009 },
  nationXXFactor: { id: 9183, title: 'Nation X: X-Factor', year: 2010 },
  deathOfDracula: { id: 10915, title: 'Death of Dracula', year: 2010 },
  xMen2010: { id: 9906, title: 'X-Men', year: 2010 },
  namorFirstMutant: { id: 12761, title: 'Namor: The First Mutant', year: 2010 },
  curseMutantsBlade: { id: 12667, title: 'X-Men: Curse of the Mutants - Blade', year: 2010 },
  curseMutantsStormGambit: {
    id: 12597,
    title: 'X-Men: Curse of the Mutants - Storm & Gambit',
    year: 2010,
  },
  curseMutantsSmokeBlood: {
    id: 12759,
    title: 'X-Men: Curse of the Mutants - Smoke & Blood',
    year: 2010,
  },
  curseMutantsVampires: {
    id: 13008,
    title: 'X-Men: Curse of the Mutants - X-Men Vs. Vampires',
    year: 2010,
  },
  wolverine2010: { id: 9962, title: 'Wolverine', year: 2010 },
  dakenDarkWolverine: { id: 9368, title: 'Daken: Dark Wolverine', year: 2010 },
  x232010: { id: 9367, title: 'X-23', year: 2010 },
  ageOfXAlpha: { id: 13603, title: 'Age of X: Alpha', year: 2010 },
  ageOfXUniverse: { id: 13896, title: 'Age of X: Universe', year: 2011 },
  xMenSchism: { id: 13880, title: 'X-Men: Schism', year: 2011 },
  generationHope: { id: 9895, title: 'Generation Hope', year: 2010 },
  xMenRegenesis: { id: 14685, title: 'X-Men: Regenesis', year: 2011 },
  magnetoNotHero: { id: 14683, title: 'Magneto: Not a Hero', year: 2011 },
  xClub: { id: 15552, title: 'X-Club', year: 2011 },
  uncannyXForce: { id: 9976, title: 'Uncanny X-Force', year: 2010 },
  astonishingXMen: { id: 744, title: 'Astonishing X-Men', year: 2004 },
  doomwar: { id: 9240, title: 'Doomwar', year: 2010 },
  venom2011: { id: 13911, title: 'Venom', year: 2011 },
  spiderIslandDeadlyFoes: { id: 14778, title: 'Spider-Island: Deadly Foes', year: 2011 },
  minimumCarnageAlpha: { id: 16413, title: 'Minimum Carnage: Alpha', year: 2012 },
  scarletSpider2011: { id: 15298, title: 'Scarlet Spider', year: 2011 },
  minimumCarnageOmega: { id: 16412, title: 'Minimum Carnage: Omega', year: 2012 },
  ageOfApocalypse2012: { id: 15331, title: 'Age of Apocalypse', year: 2012 },
  xTremeXMen2012: { id: 16308, title: 'X-Treme X-Men', year: 2012 },
  xTermination: { id: 17743, title: 'X-Termination', year: 2013 },
  avengersEnemyWithin: { id: 17951, title: 'Avengers: The Enemy Within', year: 2013 },
  allNewXMen2012: { id: 16449, title: 'All-New X-Men', year: 2012 },
  xMen2013: { id: 17635, title: 'X-Men', year: 2013 },
  xMenBattleAtom: { id: 17964, title: 'X-Men: Battle of the Atom', year: 2013 },
  revolutionaryWarAlpha: {
    id: 18561,
    title: 'Revolutionary War: Alpha',
    year: 2014,
    selectionNote: 'Marvel indexes the source one-shot in its Revolutionary War: Alpha 1 Kitson Variant series.',
  },
  revolutionaryWarDarkAngel: { id: 18562, title: 'Revolutionary War: Dark Angel', year: 2014 },
  revolutionaryWarDeathsHead: { id: 18563, title: "Revolutionary War: Death's Head II", year: 2014 },
  revolutionaryWarKnights: {
    id: 18564,
    title: 'Revolutionary War: Knights of Pendragon',
    year: 2014,
    selectionNote: 'Marvel indexes the source one-shot in its Revolutionary War: Knights of Pendragon 1 Edwards Variant series.',
  },
  revolutionaryWarMotormouth: { id: 18565, title: 'Revolutionary War: Motormouth', year: 2014 },
  revolutionaryWarOmega: { id: 18566, title: 'Revolutionary War: Omega', year: 2014 },
  revolutionaryWarSupersoldiers: { id: 18567, title: 'Revolutionary War: Supersoldiers', year: 2014 },
  revolutionaryWarWarheads: { id: 18568, title: 'Revolutionary War: Warheads', year: 2014 },
  monstersUnleashedEvent: { id: 22407, title: 'Monsters Unleashed', year: 2017 },
  avengers2016: { id: 22547, title: 'Avengers', year: 2016 },
  spiderManDeadpool: { id: 19679, title: 'Spider-Man/Deadpool', year: 2016 },
  doctorStrange2015: { id: 20457, title: 'Doctor Strange', year: 2015 },
  champions2016: { id: 22552, title: 'Champions', year: 2016 },
  edgeOfVenomverse: { id: 23125, title: 'Edge of Venomverse', year: 2017 },
  venomverseWarStories: { id: 25568, title: 'Venomverse: War Stories', year: 2017 },
  venomverse: { id: 23468, title: 'Venomverse', year: 2017 },
  allNewGuardiansGalaxy: { id: 23058, title: 'All-New Guardians of the Galaxy', year: 2017 },
  infinityCountdownAdamWarlock: { id: 23991, title: 'Infinity Countdown: Adam Warlock', year: 2018 },
  infinityCountdownPrime: { id: 24300, title: 'Infinity Countdown Prime', year: 2018 },
  infinityCountdown: { id: 24050, title: 'Infinity Countdown', year: 2018 },
  infinityCountdownDaredevil: { id: 24339, title: 'Infinity Countdown: Daredevil', year: 2018 },
  infinityCountdownCaptainMarvel: { id: 24338, title: 'Infinity Countdown: Captain Marvel', year: 2018 },
  doctorStrange2018: { id: 24296, title: 'Doctor Strange', year: 2018 },
  infinityCountdownBlackWidow: { id: 24906, title: 'Infinity Countdown: Black Widow', year: 2018 },
  infinityCountdownDarkhawk: { id: 24302, title: 'Infinity Countdown: Darkhawk', year: 2018 },
  infinityCountdownChampions: { id: 24909, title: 'Infinity Countdown: Champions', year: 2018 },
  infinityWarsPrime: { id: 24340, title: 'Infinity Wars Prime', year: 2018 },
  infinityWars: { id: 24279, title: 'Infinity Wars', year: 2018 },
  asgardiansGalaxy: { id: 25996, title: 'Asgardians of the Galaxy', year: 2018 },
  infinityWarsIronHammer: { id: 26158, title: 'Infinity Wars: Iron Hammer', year: 2018 },
  infinityWarsSoldierSupreme: { id: 26160, title: 'Infinity Wars: Soldier Supreme', year: 2018 },
  thanosLegacy: { id: 25951, title: 'Thanos Legacy', year: 2018 },
  infinityWarsArachknight: { id: 26157, title: 'Infinity Wars: Arachknight', year: 2018 },
  infinityWarsSleepwalker: { id: 26410, title: 'Infinity Wars: Sleepwalker', year: 2018 },
  infinityWarsWeaponHex: { id: 26161, title: 'Infinity Wars: Weapon Hex', year: 2018 },
  infinityWarsGhostPanther: { id: 26159, title: 'Infinity Wars: Ghost Panther', year: 2018 },
  infinityWarsInfinityWarps: { id: 26409, title: 'Infinity Wars: Infinity Warps', year: 2018 },
  infinityWarsFallenGuardian: { id: 26478, title: 'Infinity Wars: Fallen Guardian', year: 2018 },
  infinityWarsInfinity: { id: 26898, title: 'Infinity Wars: Infinity', year: 2019 },
  doctorStrangeDamnation: { id: 24016, title: 'Doctor Strange: Damnation', year: 2018 },
  benReillyScarletSpider: { id: 23021, title: 'Ben Reilly: Scarlet Spider', year: 2017 },
  ironFist2017: { id: 22993, title: 'Iron Fist', year: 2017 },
  damnationJohnnyBlaze: { id: 24096, title: 'Damnation: Johnny Blaze - Ghost Rider', year: 2018 },
});

function issue(
  seriesKey,
  issueNumber,
  sourceIssueReference = null,
  sourceRangeReference = null,
  candidateIssueId = null,
  selectionNote = null,
  metadataIssueNumber = null,
) {
  const series = SERIES[seriesKey];
  if (!series) throw new Error(`Unknown series key: ${seriesKey}`);
  return {
    sourceIssueReference: sourceIssueReference ?? `${series.title} #${issueNumber}`,
    sourceRangeReference,
    normalizedSeriesTitle: series.title,
    seriesYear: series.year,
    issueNumber: issueNumber == null ? null : String(issueNumber),
    seriesId: series.id,
    candidateIssueId,
    manualSeriesSelectionApproved: Boolean(series.selectionNote),
    selectionNote,
    ...(metadataIssueNumber == null ? {} : { metadataIssueNumber: String(metadataIssueNumber) }),
  };
}

function issueWithMetadataNumber(
  seriesKey,
  sourceIssueNumber,
  metadataIssueNumber,
  sourceIssueReference,
  candidateIssueId = null,
  selectionNote = null,
) {
  return issue(
    seriesKey,
    sourceIssueNumber,
    sourceIssueReference,
    null,
    candidateIssueId,
    selectionNote ?? `Marvel metadata numbers the source's #${sourceIssueNumber} issue as #${metadataIssueNumber}; the source form remains the checklist display.`,
    metadataIssueNumber,
  );
}

function range(seriesKey, start, end, sourceRangeReference) {
  return Array.from(
    { length: end - start + 1 },
    (_, index) => issue(seriesKey, start + index, null, sourceRangeReference),
  );
}

function sequence(entries) {
  return entries.map(([seriesKey, issueNumber, sourceIssueReference, candidateIssueId, selectionNote]) =>
    issue(
      seriesKey,
      issueNumber,
      sourceIssueReference ?? null,
      null,
      candidateIssueId ?? null,
      selectionNote ?? null,
    ));
}

const X_MEN_EVENTS_SOURCE = 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/x-men-events-from-messiah-complex-to-avengers-vs-x-men-2007-to-2012/';
const MARVEL_NOW_SOURCE = 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/marvel-now-checklist/';
const MODERN_X_MEN_SOURCE = 'https://www.comicbookherald.com/question-of-the-week-ok-what-the-heck-is-the-right-order-for-x-men-events/';

const GUIDES = Object.freeze([
  {
    id: 'secret-war',
    sourceUrl: 'https://www.comicbookherald.com/secret-war-marvel-reading-order/',
    proposedTimeline: 2004,
    proposedCoverReference: 'Secret War #1',
    rows: range('secretWar', 1, 5, 'Secret War #1-5'),
  },
  {
    id: 'decimation',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/guide-part-5-decimation/',
    proposedTimeline: 2005,
    proposedCoverReference: 'Decimation: House of M: The Day After #1',
    rows: [
      issue('decimationDayAfter', 1),
      ...range('sentinelSquad', 1, 5, 'Sentinel Squad #1-5'),
      issue('newXMen', 20),
      issue('mutopiaX', 5),
      ...range('xMen', 177, 179, 'X-Men #177-179'),
      ...range('newXMen', 21, 23, 'New X-Men #21-23'),
      ...range('xMen', 180, 181, 'X-Men #180-181'),
      ...range('sonOfM', 1, 6, 'Son of M #1-6'),
      ...range('xMen198', 1, 5, 'X-Men: The 198 #1-5'),
      ...range('generationM', 1, 5, 'Generation M #1-5'),
      ...range('xFactor', 1, 6, 'X-Factor #1-6'),
      ...range('deadlyGenesis', 1, 6, 'X-Men: Deadly Genesis #1-6'),
      ...range('uncannyXMen', 475, 486, "Uncanny X-Men: Rise and Fall of the Shi'ar Empire (#475-#486)"),
      issue('endangeredSpecies', 1, 'X-Men: Endangered Species (One-shot, back-up issues)'),
    ],
  },
  {
    id: 'spider-man-the-other',
    sourceUrl: 'https://www.comicbookherald.com/amazing-spider-man-reading-order-modern-marvel-era/#theother',
    proposedTimeline: 2005,
    proposedCoverReference: 'Friendly Neighborhood Spider-Man #1',
    rows: sequence([
      ['friendlySpiderMan', 1],
      ['marvelKnightsSpiderMan', 19],
      ['amazingSpiderMan', 525],
      ['friendlySpiderMan', 2],
      ['marvelKnightsSpiderMan', 20],
      ['amazingSpiderMan', 526],
      ['friendlySpiderMan', 3],
      ['marvelKnightsSpiderMan', 21],
      ['amazingSpiderMan', 527],
      ['friendlySpiderMan', 4],
      ['marvelKnightsSpiderMan', 22],
      ['amazingSpiderMan', 528],
    ]),
  },
  {
    id: 'world-war-hulk',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/world-war-hulk/',
    proposedTimeline: 2007,
    proposedCoverReference: 'World War Hulk #1',
    rows: sequence([
      ['incredibleHulkModern', 106],
      ['wwhPrologue', 1],
      ['worldWarHulk', 1],
      ['ghostRider2006', 12],
      ['ironManDirector', 19],
      ['incredibleHulkModern', 107],
      ['wwhFrontLine', 1],
      ['wwhXMen', 1],
      ['irredeemableAntMan', 10],
      ['wwhGammaCorps', 1],
      ['worldWarHulk', 2],
      ['wwhFrontLine', 2],
      ['avengersInitiative', 4],
      ['ghostRider2006', 13],
      ['wwhXMen', 2],
      ['heroesForHire2006', 11],
      ['heroesForHire2006', 12],
      ['ironManDirector', 20],
      ['incredibleHulkModern', 108],
      ['worldWarHulk', 3],
      ['wwhFrontLine', 3],
      ['incredibleHulkModern', 109],
      ['wwhGammaCorps', 2],
      ['wwhXMen', 3],
      ['avengersInitiative', 5],
      ['incredibleHulkModern', 110],
      ['heroesForHire2006', 13],
      ['wwhGammaCorps', 3],
      ['worldWarHulk', 4],
      ['wwhFrontLine', 4],
      ['wwhFrontLine', 5],
      ['punisherWarJournal', 12],
      ['heroesForHire2006', 14],
      ['heroesForHire2006', 15],
      ['wwhGammaCorps', 4],
      ['incredibleHulkModern', 111],
      ['worldWarHulk', 5],
      ['wwhFrontLine', 6],
      ['wwhAftersmash', 1],
    ]),
  },
  {
    id: 'world-war-hulk-aftersmash',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/guide-part-10-wwh-aftersmash/',
    proposedTimeline: 2007,
    proposedCoverReference: 'World War Hulk: Aftersmash #1',
    rows: [
      issue('wwhAftersmash', 1, 'World War Hulk Aftersmash'),
      ...range('wwhDamageControl', 1, 3, 'World War Hulk - Damage Control 1-3'),
      issue('incredibleHercules112', 112, 'Incredible Hercules #112', 'Incredible Hercules 112-115'),
      ...range('incredibleHercules', 113, 115, 'Incredible Hercules 112-115'),
      issue('hulkVsHercules', 1),
      ...range('wwhWarbound', 1, 5, 'World War Hulk - Warbound 1-5'),
      ...range('hulk2008', 1, 6, 'Hulk 1-6'),
      issue('planetSkaarPrologue', 1, 'Planet Skaar Prologue'),
      ...range('skaarSonOfHulk', 11, 12, 'Skaar - Son of Hulk 11-12'),
      ...range('incredibleHulks', 600, 601, 'Incredible Hulks 600-601'),
      issue('whatIfPlanetHulk', 1, 'What If .. Featuring Planet Hulk'),
    ],
  },
  {
    id: 'fall-of-the-hulks',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/fall-of-the-hulks-world-war-hulks/',
    proposedTimeline: 2009,
    proposedCoverReference: 'Fall of the Hulks: Alpha #1',
    rows: sequence([
      ['fallAlpha', 1],
      ['fallGamma', 1],
      ['fallModok', 1],
      ['hulk2008', 19],
      ['fallRedHulk', 1],
      ['incredibleHulks', 606],
      ['hulk2008', 20],
      ['incredibleHulks', 607],
      ['fallRedHulk', 2],
      ['fallSavageSheHulks', 1],
      ['fallRedHulk', 3],
      ['hulk2008', 21],
      ['incredibleHulks', 608],
      ['fallSavageSheHulks', 2],
      ['fallSavageSheHulks', 3],
      ['fallRedHulk', 4],
      ['worldWarHulks', 1],
      ['hulkedOutHeroes', 1],
      ['hulkedOutHeroes', 2],
      ['hulk2008', 22],
      ['incredibleHulks', 609],
      ['spiderManVsThor', 1],
      ['spiderManVsThor', 2],
      ['wolverineVsCaptainAmerica', 1],
      ['wolverineVsCaptainAmerica', 2],
      ['hulk2008', 23],
      ['incredibleHulks', 610],
      ['incredibleHulks', 611],
      ['hulk2008', 24],
    ]),
  },
  {
    id: 'shadowland',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/daredevil-shadowland-reading-order/',
    proposedTimeline: 2010,
    proposedCoverReference: 'Shadowland #1',
    rows: sequence([
      ['shadowland', 1],
      ['daredevil', 508],
      ['daredevil', 509],
      ['shadowlandBlood', 1],
      ['shadowlandMoonKnight', 1],
      ['shadowlandPowerMan', 1],
      ['shadowlandPowerMan', 2],
      ['shadowland', 2],
      ['shadowlandDaughters', 1],
      ['shadowlandDaughters', 2],
      ['shadowlandDaughters', 3],
      ['daredevil', 510],
      ['shadowlandElektra', 1],
      ['shadowland', 3],
      ['shadowlandMoonKnight', 2],
      ['shadowlandMoonKnight', 3],
      ['shadowlandBlood', 2],
      ['shadowlandSpiderMan', 1],
      ['shadowlandBlood', 3],
      ['thunderbolts', 148],
      ['thunderbolts', 149],
      ['shadowlandGhostRider', 1],
      ['shadowlandPowerMan', 3],
      ['shadowland', 4],
      ['shadowlandBlood', 4],
      ['daredevil', 511],
      ['shadowland', 5],
      ['shadowlandPowerMan', 4],
      ['shadowlandAfterFall', 1],
    ]),
  },
  {
    id: 'chaos-war',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/chaos-war-checklist/',
    proposedTimeline: 2010,
    proposedCoverReference: 'Chaos War #1',
    rows: sequence([
      ['chaosWar', 1],
      ['chaosWar', 2],
      ['chaosWar', 3],
      ['chaosWarThor', 1],
      ['chaosKing', 1],
      ['chaosDeadAvengers', 1],
      ['chaosAlphaFlight', 1],
      ['chaosGodSquad', 1],
      ['chaosWar', 4],
      ['incredibleHulks', 618],
      ['chaosAres', 1],
      ['chaosWarThor', 2],
      ['chaosDeadAvengers', 2],
      ['incredibleHulks', 619],
      ['chaosXMen', 1],
      ['incredibleHulks', 620],
      ['chaosDeadAvengers', 3],
      ['chaosXMen', 2],
      ['chaosWar', 5],
    ]),
  },
  {
    id: 'fear-itself',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/guide-part-15-fear-itself/',
    proposedTimeline: 2011,
    proposedCoverReference: 'Fear Itself #1',
    rows: sequence([
      ['fearBookSkull', 1],
      ['fearSinsPast', 1],
      ['fearItself', 1],
      ['fearHomeFront', 1],
      ['journeyMystery', 622],
      ['invincibleIronMan', 503],
      ['fearSpiderMan', 1],
      ['fearWorthy', 1],
      ['fearItself', 2],
      ['journeyMystery', 623],
      ['avengers2010', 13, 'The Avengers #13'],
      ['herc', 3],
      ['thunderbolts', 158],
      ['fearHomeFront', 2],
      ['invincibleIronMan', 504],
      ['invincibleIronMan', 505],
      ['fearDeadpool', 1],
      ['fearYouth', 1],
      ['fearWolverine', 1],
      ['fearWolverine', 2],
      ['secretAvengers', 13],
      ['ironMan20', 5],
      ['ironMan20', 6],
      ['fearItself', 3],
      ['herc', 4],
      ['fearFF', 1],
      ['alphaFlight', 1],
      ['fearYouth', 2],
      ['thunderbolts', 159],
      ['avengersAcademy', 15],
      ['avengersAcademy', 16],
      ['ghostRider2011', 1],
      ['secretAvengers', 14],
      ['hulk2008', 37],
      ['avengers2010', 14, 'The Avengers #14'],
      ['fearWolverine', 3],
      ['hulk2008', 38],
      ['avengers2010', 15, 'The Avengers #15'],
      ['ghostRider2011', 2],
      ['ghostRider2011', 3],
      ['ghostRider2011', 4],
      ['thunderbolts', 160],
      ['ironMan20', 7],
      ['journeyMystery', 624],
      ['fearFearsomeFour', 1],
      ['fearFearsomeFour', 2],
      ['fearFearsomeFour', 3],
      ['fearFearsomeFour', 4],
      ['thunderbolts', 161],
      ['thunderbolts', 162],
      ['fearHomeFront', 3],
      ['heroesForHire2010', 9],
      ['heroesForHire2010', 10],
      ['heroesForHire2010', 11],
      ['fearHomeFront', 4],
      ['fearSpiderMan', 2],
      ['fearSpiderMan', 3],
      ['blackPantherManWithoutFear', 521],
      ['blackPantherManWithoutFear', 522],
      ['blackPantherManWithoutFear', 523],
      ['fearDeadpool', 2],
      ['fearDeadpool', 3],
      ['fearUncannyXForce', 1],
      ['fearYouth', 3],
      ['fearYouth', 4],
      ['fearYouth', 5],
      ['fearYouth', 6],
      ['journeyMystery', 625],
      ['fearItself', 4],
      ['uncannyXMen', 540],
      ['fearUncannyXForce', 2],
      ['fearUncannyXForce', 3],
      ['newAvengers', 14, 'The New Avengers #14'],
      ['newAvengers', 15, 'The New Avengers #15'],
      ['newAvengers', 16, 'The New Avengers #16'],
      ['uncannyXMen', 541],
      ['alphaFlight', 2],
      ['alphaFlight', 3],
      ['avengers2010', 16, 'The Avengers #16'],
      ['journeyMystery', 626],
      ['avengersAcademy', 17],
      ['avengersAcademy', 18],
      ['newMutants', 29],
      ['newMutants', 30],
      ['newMutants', 31],
      ['uncannyXMen', 542],
      ['uncannyXMen', 543],
      ['newMutants', 32],
      ['avengers2010', 17, 'The Avengers #17'],
      ['alphaFlight', 4],
      ['herc', 5],
      ['fearItself', 5],
      ['fearHomeFront', 5],
      ['fearHomeFront', 6],
      ['herc', 6],
      ['fearBlackWidow', 1],
      ['invincibleIronMan', 506],
      ['invincibleIronMan', 507],
      ['fearDeep', 1],
      ['fearDeep', 2],
      ['fearDeep', 3],
      ['fearDeep', 4],
      ['throneOfBlood', 1],
      ['fearHulkDracula', 1],
      ['fearHulkDracula', 2],
      ['fearHulkDracula', 3],
      ['journeyMystery', 627],
      ['fearMonkeyKing', 1],
      ['avengersAcademy', 19],
      ['invincibleIronMan', 508],
      ['fearItself', 6],
      ['journeyMystery', 628],
      ['secretAvengers', 15],
      ['fearHomeFront', 7],
      ['invincibleIronMan', 509],
      ['fearItself', 7],
      ['journeyMystery', 629],
      ['avengersAcademy', 20],
      ['journeyMystery', 630],
      ['mightyThor', 7],
      ['fearFellowship', 1],
      ['avengers2010', 18],
      ['fearFearless', 1],
      ['avengersAcademy', 21],
      ['fearFearless', 2],
      ['journeyMystery', 631],
      ['battleScars', 1],
      ['incredibleHulk2011', 2],
      ['avengers2010', 19],
      ['avengersAcademy', 22],
      ['fearFearless', 3],
      ['invincibleIronMan', 510],
      ['mightyThor', 8],
      ['defenders', 1],
      ['fearFearless', 4],
      ['avengersAcademy', 23],
      ['journeyMystery', 632, 'Journey into Mystery #632'],
      ['battleScars', 2],
      ['invincibleIronMan', 511],
      ['avengers2010', 20],
      ['fearFearless', 5],
      ['mightyThor', 9],
      ['captainAmerica', 6],
      ['avengersAcademy', 24],
      ['defenders', 2],
      ['journeyMystery', 633, 'Journey into Mystery #633'],
      ['captainAmerica', 7],
      ['battleScars', 3],
      ['avengers2010', 21],
      ['invincibleIronMan', 512],
      ['mightyThor', 10],
      ['journeyMystery', 634, 'Journey into Mystery #634'],
      ['invincibleIronMan', 513],
      ['mightyThor', 11],
    ]),
  },
  {
    id: 'avengers-vs-x-men',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/guide-part-16-avengers-vs-x-men/',
    proposedTimeline: 2012,
    proposedCoverReference: 'Avengers vs. X-Men #1',
    rows: [
      ...range('xSanction', 1, 3, 'Avengers: X-Sanction #1-3'),
      issue('avengersAcademy', 26),
      issue('avengers2010', 24),
      issue('xSanction', 4),
      issue('avengersVsXMen', 0),
      issue('avengersVsXMen', 1),
      issue('uncannyXMen2011', 10),
      issue('wolverineXMen', 9),
      issue('avengers2010', 25),
      issue('newAvengers', 24),
      issue('avengersVsXMen', 2),
      issue('avxVersus', 1),
      issue('uncannyXMen2011', 11),
      issue('secretAvengers', 26),
      issue('newAvengers', 25),
      issue('avengersAcademy', 29),
      issue('avengersVsXMen', 3),
      issue('wolverineXMen', 10),
      issue('newAvengers', 26),
      issue('uncannyXMen2011', 12),
      issue('avengersAcademy', 30),
      issue('avengers2010', 26),
      issue('avengers2010', 27),
      issue('avengersVsXMen', 4),
      issue('avxVersus', 2),
      issue('wolverineXMen', 11),
      issue('secretAvengers', 27),
      issue('xMenLegacy', 266),
      issue('xMenLegacy', 267),
      issue('uncannyXMen2011', 13),
      issue('avengersAcademy', 31),
      issue('avengersVsXMen', 5),
      issue('avxVersus', 3),
      issue('xMenLegacy', 268),
      issue('uncannyXMen2011', 14),
      issue('avengersAcademy', 32),
      issue('secretAvengers', 28),
      issue('newAvengers', 27),
      issue('avengersVsXMen', 6),
      issue('avxVersus', 4),
      issue('avengers2010', 28),
      issue('uncannyXMen2011', 15),
      issue('wolverineXMen', 12),
      issue('avengers2010', 29),
      issue('avengersVsXMen', 7),
      issue('avxVersus', 5),
      issue('uncannyXMen2011', 16),
      issue('uncannyXMen2011', 17),
      issue('wolverineXMen', 13),
      issue('newAvengers', 28),
      issue('newAvengers', 29),
      issue('wolverineXMen', 14),
      issue('avengersVsXMen', 8),
      issue('avengersAcademy', 33),
      issue('avengersAcademy', 34),
      issue('avengersVsXMen', 9),
      issue('avengersVsXMen', 10),
      issue('wolverineXMen', 15),
      issue('wolverineXMen', 16),
      issue('avengersVsXMen', 11),
      issue('newAvengers', 30),
      issue('avengersVsXMen', 12),
      issue('wolverineXMen', 18),
      issue('avxVersus', 6),
      issue('uncannyXMen2011', 18),
      issue('uncannyXMen2011', 19),
      issue('avengers2010', 30),
      ...range('avxConsequences', 1, 5, 'AvX: Consequences #1-#5'),
    ],
  },
  {
    id: 'age-of-ultron',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/age-of-ultron-reading-list/',
    proposedTimeline: 2013,
    proposedCoverReference: 'Age of Ultron #1',
    rows: sequence([
      ['avengers2010', '12.1'],
      ['avengersAssemble', 14, 'Avengers Assemble #14AU'],
      ['ageOfUltron', 1],
      ['ageOfUltron', 2],
      [
        'fantasticFour2012',
        5,
        'Fantastic Four #5AU',
        47073,
        'Issue 47073 is the candidate whose metadata description identifies it as the Age of Ultron tie-in.',
      ],
      ['superiorSpiderMan', 6, 'Superior Spider-Man #6AU'],
      ['ageOfUltron', 3],
      ['ageOfUltron', 4],
      ['ultron', 1, 'Ultron #1AU'],
      ['ageOfUltron', 5],
      ['wolverineXMen', 27, 'Wolverine & the X-Men #27AU'],
      ['ageOfUltron', 6],
      ['ageOfUltron', 7],
      ['avengersAssemble', 15, 'Avengers Assemble #15AU'],
      ['ageOfUltron', 8],
      ['uncannyAvengers', 8, 'Uncanny Avengers #8AU'],
      ['fearlessDefenders', 4, 'Fearless Defenders #4AU'],
      ['ageOfUltron', 9],
      [
        'ageOfUltron',
        10,
        'Age of Ultron #10',
        45908,
        'Issue 45908 is the main chapter released one week before the separately listed epilogue.',
      ],
      [
        'ageOfUltron',
        10,
        'Age of Ultron: Epilogue #10AI',
        47072,
        'Issue 47072 is the later epilogue that Marvel metadata also numbers as issue 10.',
      ],
      ['avengersAI', 1],
      ['hunger', 1],
      ['hunger', 2],
      ['hunger', 3],
      ['hunger', 4],
    ]),
  },
  {
    id: 'infinity',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/guide-part-18-infinity/',
    proposedTimeline: 2013,
    proposedCoverReference: 'Infinity #1',
    rows: [
      ...range('thanosRising', 1, 5, 'Thanos Rising #1-#5'),
      ...range('avengers2012', 14, 17, 'Avengers #14-#17'),
      issue('infinity', 1),
      issue('newAvengers2013', 8),
      ...range('infinityAgainstTide', 1, 2, 'Infinity: Against the Tide #1 & #2'),
      ...range('nova2013', 8, 9, 'Nova #8-#9'),
      issue('avengers2012', 18),
      issue('avengersAssemble', 18),
      issue('captainMarvel2012', 15),
      ...range('thunderbolts2012', 14, 15, 'Thunderbolts #14-#15'),
      ...range('mightyAvengers', 1, 3, 'Mighty Avengers #1-#3'),
      ...range('infinityHunt', 1, 4, 'Infinity: The Hunt #1-#4'),
      issue('newAvengers2013', 9),
      issue('infinity', 2),
      issue('newAvengers2013', 10),
      issue('thunderbolts2012', 16),
      issue('avengers2012', 19),
      issue('infinity', 3),
      issue('captainMarvel2012', 16),
      issue('avengersAssemble', 19),
      issue('infinityHeist', 1),
      ...range('thunderbolts2012', 17, 18, 'Thunderbolts #17-#18'),
      ...range('superiorSpiderTeamUp', 3, 4, 'Superior Spider-Man Team-Up #3-#4'),
      issue('avengers2012', 20),
      issue('infinity', 4),
      issue('avengers2012', 21),
      issue('avengersAssemble', 20),
      issue('newAvengers2013', 11),
      ...range('infinityHeist', 2, 4, 'Infinity: Heist #2-#4'),
      issue('fearlessDefenders', 10),
      ...range('secretAvengers2013', 10, 11, 'Secret Avengers #10-#11'),
      issue('infinity', 5),
      ...range('avengers2012', 22, 23, 'Avengers #22 & #23'),
      ...range('guardiansGalaxy2013', 8, 9, 'Guardians of the Galaxy #8-#9'),
      issue('infinity', 6),
      issue('newAvengers2013', 12, 'New avengers #12'),
      issue('wolverineXMenAnnual', 1),
      issue('thanosGodUpThere', null, 'Thanos: A God Up There Infinite Comic'),
      issue('inhumanity', 1),
      issue('inhumanityAwakening', 1),
      issue('inhumanity', 2),
      issue('inhumanityAwakening', 2),
      issue('avengersAI', 7),
      issue('avengersAssemble', 21),
      issue('avengersAssemble', 22),
      issue('avengersAssemble', 23, 'Avengers Assemble #23.INH'),
      issue('inhumanitySuperiorSpiderMan', 1),
      issue('mightyAvengers', 4),
      issue('mightyAvengers', 5, 'Mighty Avengers #5.INH'),
      issue('avengersAssemble', 24),
      issue('avengersAssemble', 25),
      issue('indestructibleHulk', 17, 'Indestructible Hulk #17.INH'),
      issue('indestructibleHulk', 18, 'Indestructible Hulk #18.INH'),
      issue('indestructibleHulk', 19, 'Indestructible Hulk #19.INH'),
      issue('indestructibleHulk', 20),
      issue('uncannyXMen2013', 15, 'Uncanny X-Men #15.INH'),
      issue('newAvengers2013', 13),
      issue('inhuman', 1),
      issue('ironMan2012', 20, 'Iron Man #20.INH'),
    ],
  },
  {
    id: 'original-sin',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/guide-part-19-original-sin/',
    proposedTimeline: 2014,
    proposedCoverReference: 'Original Sin #1',
    rows: sequence([
      ['originalSin', 0, 'Original Sin #0: Who is The Watcher?'],
      ['originalSin', 1],
      ['mightyAvengers', 10],
      ['originalSin', 2],
      ['nova2013', 18],
      ['originalSin', '3.1', 'Original Sin: Hulk vs. Iron Man #1 (3.1)'],
      ['originalSin', '3.2', 'Original Sin: Hulk vs. Iron Man #2 (3.2)'],
      ['originalSin', '3.3', 'Original Sin: Hulk vs. Iron Man #3 (3.3)'],
      ['originalSin', '3.4', 'Original Sin: Hulk vs. Iron Man #4 (3.4)'],
      ['originalSin', '5.1', 'Thor & Loki: The Tenth Realm #1 (Original Sin #5.1)'],
      ['originalSin', '5.2', 'Thor & Loki: The Tenth Realm #2 (Original Sin #5.2)'],
      ['originalSin', '5.3', 'Thor & Loki: The Tenth Realm #3 (Original Sin #5.3)'],
      ['originalSin', '5.4', 'Thor & Loki: The Tenth Realm #4 (Original Sin #5.4)'],
      ['amazingSpiderMan2014', 4],
      ['amazingSpiderMan2014', 5],
      ['originalSinSecretAvengers', 1],
      ['deadpool2012', 29],
      ['fantasticFour2014', 6],
      ['fantasticFour2014', 7],
      ['fantasticFour2014', 8],
      ['daredevil2014', 6],
      ['daredevil2014', 7],
      ['avengers2012', 29],
      ['avengers2012', 30],
      ['avengers2012', 31],
      ['avengers2012', 32],
      ['avengers2012', 33],
      ['originalSinSecretAvengers', 2],
      ['mightyAvengers', 11],
      ['mightyAvengers', 12],
      ['allNewInvaders', 6],
      ['allNewInvaders', 7],
      ['deadpool2012', 30],
      ['deadpool2012', 31],
      ['deadpool2012', 32],
      ['deadpool2012', 33],
      ['originalSin', 3],
      ['originalSins', 1],
      ['originalSins', 2],
      ['originalSins', 3],
      ['originalSins', 4],
      ['nova2013', 19],
      ['nova2013', 20],
      ['originalSin', 4],
      ['originalSin', 5],
      ['originalSin', 6],
      ['originalSins', 5],
      ['originalSin', 7],
      ['originalSin', 8],
      ['avengers2012', 34],
      ['originalSinAnnual', 1],
      ['guardiansGalaxy2013', 18],
      ['guardiansGalaxy2013', 19],
      ['uncannyXMen2013', 23],
      ['uncannyXMen2013', 24],
      ['uncannyXMen2013', 25],
    ]),
  },
  {
    id: 'death-of-wolverine',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/death-of-wolverine-reading-order/',
    proposedTimeline: 2013,
    proposedCoverReference: 'Death of Wolverine #1',
    rows: [
      ...range('wolverine2013', 1, 13, 'Wolverine #1 to #13 (2013 volume)'),
      ...range('wolverine2014', 1, 12, 'Wolverine #1 to #12 (2014 volume)'),
      issue('wolverineAnnual2014', 1, 'Wolverine Annual #1 (2014 volume)'),
      ...range('deathOfWolverine', 1, 4, 'Death of Wolverine #1 to #4'),
      ...range('weaponXProgram', 1, 2, 'Death of Wolverine: The Weapon X Program #1 to #2'),
      issue('lifeAfterLogan', 1),
      issue('deadpoolCaptainAmerica', 1),
      ...range('storm2014', 4, 5, 'Storm #4 to #5'),
      issue('nightcrawler2014', 7),
      ...range('wolverineXMen2014', 10, 11, 'Wolverine & the X-Men #10 to #11'),
      ...range('weaponXProgram', 3, 5, 'Death of Wolverine: The Weapon X Program #3 to #5'),
      ...range('loganLegacy', 1, 7, 'Death of Wolverine: The Logan Legacy #1 to #7'),
      issue('wolverines', null, 'Death of Wolverine: Wolverines #1 to present...'),
    ],
  },
  {
    id: 'axis',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/axis-reading-order/',
    proposedTimeline: 2014,
    proposedCoverReference: 'Avengers & X-Men: Axis #1',
    rows: sequence([
      ['magneto2014', 9],
      ['uncannyAvengers', 24],
      ['magneto2014', 10],
      ['captainAmerica2012', 22],
      ['captainAmerica2012', 23],
      ['captainAmerica2012', 24],
      ['lokiAgentAsgard', 6],
      ['uncannyAvengers', 25],
      ['captainAmerica2012', 25],
      ['axis', 1],
      ['axisRevolutions', 1],
      ['axis', 2],
      ['lokiAgentAsgard', 7],
      ['magneto2014', 11],
      ['axis', 3],
      ['magneto2014', 12],
      ['deadpool2012', 36],
      ['allNewXFactor', 15],
      ['allNewXFactor', 16],
      ['inhuman', 9],
      ['inhuman', 10],
      ['axis', 4],
      ['superiorIronMan', 1],
      ['axisHobgoblin', 1],
      ['axisHobgoblin', 2],
      ['axisHobgoblin', 3],
      ['axisCarnage', 1],
      ['axisCarnage', 2],
      ['axisCarnage', 3],
      ['captainAmericaMightyAvengers', 1],
      ['captainAmericaMightyAvengers', 2],
      ['captainAmericaMightyAvengers', 3],
      ['deadpool2012', 37],
      ['allNewXFactor', 17],
      ['amazingXMen', 14],
      ['axis', 5],
      ['nova2013', 23],
      ['nova2013', 24],
      ['avengersWorld', 15],
      ['avengersWorld', 16],
      ['axisRevolutions', 2],
      ['axisRevolutions', 3],
      ['axisRevolutions', 4],
      [
        'lokiAgentAsgard',
        8,
        'Loki: Agent of Axis #8',
        null,
        'The source prints Agent of Axis; Marvel metadata identifies the series as Loki: Agent of Asgard.',
      ],
      ['axis', 6],
      ['superiorIronMan', 2],
      ['superiorIronMan', 3],
      ['wolverineXMen2014', 12],
      ['deadpool2012', 38],
      ['axis', 7],
      ['axis', 8],
      ['axis', 9],
      ['deadpool2012', 39],
      ['lokiAgentAsgard', 9],
      ['nova2013', 25],
    ]),
  },
  {
    id: 'spider-verse',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/spider-man-spider-verse-reading-order/',
    proposedTimeline: 2014,
    proposedCoverReference: 'Amazing Spider-Man #9',
    rows: [
      ...range('amazingSpiderMan2014', 4, 6, 'Amazing Spider-Man #4-#6'),
      issue('superiorSpiderMan', 32),
      issue('edgeSpiderVerse', 1),
      issue('superiorSpiderMan', 33),
      issue('edgeSpiderVerse', 2),
      issue('edgeSpiderVerse', 3),
      issue('edgeSpiderVerse', 4),
      issue('amazingSpiderMan2014', 7),
      issue('edgeSpiderVerse', 5),
      issue('spiderMan2099', 5),
      issue('amazingSpiderMan2014', 8),
      issue('amazingSpiderMan2014', 9),
      issue('spiderVerse', 1),
      issue('spiderVerseTeamUp', 1),
      issue('amazingSpiderMan2014', 10),
      issue('scarletSpiders', 1),
      issue('spiderWoman2014', 1),
      issue('spiderMan2099', 6),
      issue('amazingSpiderMan2014', 11),
      issue('spiderVerseTeamUp', 2),
      issue('scarletSpiders', 2),
      issue('spiderWoman2014', 2),
      issue('spiderVerse', 2),
      issue('amazingSpiderMan2014', 12),
      issue('spiderMan2099', 7),
      issue('scarletSpiders', 3),
      issue('amazingSpiderMan2014', 13),
      issue('spiderWoman2014', 3),
      issue('spiderVerseTeamUp', 3),
      issue('spiderMan2099', 8),
      issue('amazingSpiderMan2014', 14),
      issue('spiderWoman2014', 4),
      issue('amazingSpiderMan2014', 15),
    ],
  },
  {
    id: 'black-vortex',
    sourceUrl: 'https://www.comicbookherald.com/forums/topic/guardians-of-the-galaxy-x-men-the-black-vortex-reading-order/',
    sourceUnavailable: true,
    sourceError: 'HTTP 404 on 2026-08-21',
    proposedTimeline: 2015,
    proposedCoverReference: null,
    rows: [],
  },
  {
    id: 'avengers-standoff',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/avengers-standoff-reading-order/',
    proposedTimeline: 2016,
    proposedCoverReference: 'Avengers Standoff: Assault on Pleasant Hill Alpha #1',
    rows: [
      issue('standoffPrelude', 1, 'Avengers Standoff: Welcome To Pleasant Hill *Prelude*'),
      issue('standoffAlpha', 1, 'Avengers Stand Off: Assault On Pleasant Hill Alpha #1'),
      issue('agentsShield', 3, 'Agents Of Shield #3'),
      issue('newAvengers2015', 8),
      issue('uncannyAvengers2015', 7),
      issue('allNewDifferentAvengers', 7, 'All New All Different Avengers #7'),
      issue('howlingCommandosShield', 6, 'Howling Commandos Of Shield #6'),
      issue('captainAmericaSamWilson', 7, 'Captain America Sam Wilson #7'),
      issue('uncannyAvengers2015', 8),
      issue('newAvengers2015', 9),
      issue('illuminati2015', 6),
      issue('agentsShield', 4, 'Agents Of Shield #4'),
      issue('allNewDifferentAvengers', 8, 'All New All Different Avengers #8'),
      issue('newAvengers2015', 10),
      issue('captainAmericaSamWilson', 8, 'Captain America Sam Wilson #8'),
      issue('standoffOmega', 1),
      issue('newAvengers2015', 11),
      ...range('thunderbolts2016', 1, 6, 'Thunderbolts #1 to #6'),
      ...range('captainAmericaSteveRogers', 1, 3, 'Captain America: Steve Rogers #1 to #3'),
    ],
  },
  {
    id: 'apocalypse-wars',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/x-men-apocalypse-wars/',
    proposedTimeline: 2016,
    proposedCoverReference: 'Extraordinary X-Men #8',
    rows: sequence([
      ['extraordinaryXMen', 8],
      ['uncannyXMen2016', 6],
      ['extraordinaryXMen', 9],
      ['uncannyXMen2016', 7],
      ['allNewXMen2015', 9],
      ['extraordinaryXMen', 10],
      ['uncannyXMen2016', 8],
      ['allNewXMen2015', 10],
      ['extraordinaryXMen', 11],
      ['uncannyXMen2016', 9],
      ['allNewXMen2015', 11],
      ['extraordinaryXMen', 12],
      ['uncannyXMen2016', 10],
    ]),
  },
  {
    id: 'civil-war-ii',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/civil-war-2/',
    excludedSourceReferences: [{
      sourceIssueReference: 'Civil War II Daily Bugle Newspaper',
      reason: 'The source identifies this as a free preview magazine and not essential story reading.',
    }],
    proposedTimeline: 2016,
    proposedCoverReference: 'Civil War II #1',
    rows: [
      ...range('invincibleIronMan2015', 6, 11, 'Invincible Iron Man #6-#11'),
      ...range('allNewWolverine', 8, 9, 'All-New Wolverine #8-#9'),
      issue('ultimates2015', 7),
      issue('civilWarII', 0, 'Civil War #0'),
      ...range('civilWarIIUlysses', 1, 6, 'Civil War II: Ulysses Infinite Comic #1-#6'),
      issue('msMarvel2015', 7),
      issue('civilWarII', 1),
      issue('captainMarvel2016', 6),
      issue('civilWarIIFcbd', 1, 'Free Comic Book Day Civil War II'),
      issue('ultimates2015', 8),
      issue('civilWarIIGodsOne', 1),
      issue('newAvengers2015', 12),
      issue('captainAmericaSamWilson', 10, 'Sam Wilson Captain America #10'),
      issue('spiderMan2016', 6),
      issue('captainAmericaSteveRogers', 4),
      issue('civilWarIIChoosingSides', 1),
      issue('civilWarIIChoosingSides', 2),
      ...range('deadpool2015', 14, 17, 'Deadpool #14-#17'),
      issue('nova2015', 8),
      issue('powerManIronFist', 6, 'Power-Man and Iron Fist #6'),
      issue('powerManIronFist', 7),
      issue('patsyWalker', 8),
      ...range('civilWarIIAmazingSpiderMan', 1, 4, 'Civil War II: Amazing Spider-Man #1-#4'),
      issue('spiderWoman2015', 9),
      ...range('aForce2016', 8, 10, 'A-Force #8-#10'),
      issue('msMarvel2015', 8),
      ...range('allNewWolverine', 10, 12, 'All-New Wolverine #10-#12'),
      issue('internationalIronMan', 4),
      ...range('totallyAwesomeHulk', 7, 8, 'The Totally Awesome Hulk #7-#8'),
      issue('civilWarII', 2),
      issue('uncannyInhumans', 11),
      issue('mosaic2016', 6),
      ...range('uncannyInhumans', 12, 14, 'Uncanny Inhumans #12-#14'),
      ...range('invincibleIronMan2015', 12, 13, 'Invincible Iron Man #12-#13'),
      issue('agentsShield', 7, 'Agents of S.H.I.E.L.D. #7'),
      issue('civilWarIIXMenOne', 1),
      ...range('civilWarIIXMen', 2, 3, 'Civil War II: X-Men #2-#3'),
      ...range('captainAmericaSamWilson', 11, 13, 'Captain America: Sam Wilson #11-#13'),
      ...range('civilWarIIKingpin', 1, 4, 'Civil War II: Kingpin #1-#4'),
      issue('scarletWitch2015', 9),
      ...range('civilWarIIGods', 2, 4, 'Civil War II: Gods of War #2-#4'),
      issue('spiderMan2016', 7, 'Spider-Man (2016-) #7'),
      issue('civilWarII', 3),
      issue('spiderMan2016', 8),
      issue('uncannyAvengers2015', 13, 'Uncanny Avengers (2015-) #13'),
      ...range('spiderWoman2015', 10, 11, 'Spider-Woman #10-#11'),
      ...range('newAvengers2015', 13, 17, 'New Avengers #13-#17'),
      ...range('civilWarIIChoosingSides', 3, 5, 'Civil War II: Choosing Sides #3-#5'),
      ...range('powerManIronFist', 8, 9, 'Power Man and Iron Fist #8-#9'),
      ...range('captainMarvel2016', 7, 8, 'Captain Marvel #7-#8'),
      ...range('msMarvel2015', 9, 10, 'Ms. Marvel #9-#10'),
      issue('ultimates2015', 9),
      issue('guardiansGalaxy2015', 11, 'Guardians of the Galaxy (2015-) #11'),
      ...range('venomSpaceKnight', 11, 12, 'Venom: Space Knight #11-#12'),
      issue('nova2015', 9),
      issue('msMarvel2015', 11),
      issue('captainMarvel2016', 9),
      ...range('agentsShield', 8, 10, 'Agents of S.H.I.E.L.D. #8-#10'),
      ...range('rocketRaccoonGroot', 8, 10, 'Rocket Raccoon and Groot #8-#10'),
      ...range('squadronSupreme2015', 9, 12, 'Squadron Supreme #9-#12'),
      issue('civilWarII', 4),
      issue('civilWarIIAccused', 1, 'Civil War II: The Accused #1'),
      ...range('ultimates2015', 10, 11, 'Ultimates #10-#11'),
      ...range('totallyAwesomeHulk', 9, 12, 'The Totally Awesome Hulk #9-#12'),
      ...range('mockingbird2016', 6, 8, 'Mockingbird #6-#8'),
      ...range('allNewDifferentAvengers', 13, 15, 'All-New, All-Different Avengers #13-#15'),
      ...range('spiderMan20992015', 13, 16, 'Spider-Man 2099 #13-#16'),
      issue('civilWarIIXMen', 4, 'Civil War II: X-Men #4'),
      issue('civilWarIIChoosingSides', 6),
      issue('civilWarIIFallen', 1, 'The Fallen (2016) #1'),
      issue('uncannyAvengers2015', 14),
      issue('deadpool2015', 18, 'Deadpool (2015-) #18'),
      issue('civilWarII', 5),
      issue('captainAmericaSteveRogers', 5),
      issue('civilWarII', 6),
      issue('thunderbolts2016', 5),
      issue('captainAmericaSteveRogers', 6),
      ...range('guardiansGalaxy2015', 12, 13, 'Guardians of the Galaxy #12-#13'),
      issue('spiderMan2016', 9),
      issue('civilWarII', 7),
      issue('civilWarII', 8),
      issue('invincibleIronMan2015', 14),
      issue('spiderMan2016', 10),
      ...range('uncannyAvengers2015', 15, 17, 'Uncanny Avengers #15-#17'),
      issue('ultimates2015', 12),
      issue('captainMarvel2016', 10),
      issue('newAvengers2015', 18),
      issue('captainAmericaSteveRogers', 10),
      issue('civilWarIIOath', 1),
    ],
  },
  {
    id: 'clone-conspiracy',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/spider-man-clone-conspiracy/',
    proposedTimeline: 2016,
    proposedCoverReference: 'The Clone Conspiracy #1',
    rows: [
      ...range('amazingSpiderMan2017', 16, 19, 'Amazing Spider-Man #16-#19'),
      issue('cloneConspiracy', 1),
      issue('amazingSpiderMan2017', 20),
      issue('cloneConspiracy', 2),
      issue('amazingSpiderMan2017', 21),
      issue('silk2015', 14),
      issue('cloneConspiracy', 3),
      issue('amazingSpiderMan2017', 22),
      issue('silk2015', 15),
      issue('cloneConspiracy', 4),
      issue('amazingSpiderMan2017', 23),
      issue('silk2015', 16),
      issue('prowler2016', 1),
      issue('prowler2016', 2),
      issue('prowler2016', 3),
      issue('prowler2016', 4),
      issue('cloneConspiracy', 5),
      issue('amazingSpiderMan2017', 24),
      issue('silk2015', 17),
      issue('prowler2016', 5),
      issue('cloneConspiracyOmega', 1),
    ],
  },
  {
    id: 'inhumans-vs-x-men',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/inhumans-vs-x-men/',
    proposedTimeline: 2016,
    proposedCoverReference: 'Inhumans vs. X-Men #1',
    rows: sequence([
      ['ivx', 0],
      ['ivx', 1],
      ['uncannyXMen2016', 16],
      ['extraordinaryXMen', 17],
      ['ivx', 2, 'Inhumans Vs X-Men #2'],
      ['uncannyXMen2016', 17],
      ['uncannyInhumans', 18],
      ['allNewXMen2015', 17],
      ['deadpoolMercs', 7],
      ['extraordinaryXMen', 18],
      ['ivx', 3, 'Inhumans Vs X-Men #3'],
      ['deadpoolMercs', 8, 'Deadpool and the Mercs For Money #8'],
      ['allNewXMen2015', 18],
      ['ivx', 4, 'Inhumans Vs X-Men #4'],
      ['uncannyInhumans', 19],
      ['uncannyXMen2016', 18],
      ['ivx', 5, 'Inhumans Vs X-Men #5'],
      ['extraordinaryXMen', 19],
      ['ivx', 6, 'Inhumans Vs X-Men #6'],
      ['uncannyInhumans', 20],
    ]),
  },
  {
    id: 'maximum-security',
    inventoryId: 'early-2000s-until-disassembled',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/maximum-security/',
    proposedTimeline: 2000,
    proposedCoverReference: 'Maximum Security #1',
    excludedSourceReferences: [
      'Trade collection summary above the issue-by-issue order',
    ],
    rows: sequence([
      ['maximumSecurityDangerousPlanet', 1, 'Maximum Security: Dangerous Planet #1'],
      ['amazingSpiderMan', 22],
      ['amazingSpiderMan', 23],
      ['amazingSpiderMan', 24],
      ['ironMan1998', 33],
      ['ironMan1998', 34],
      ['peterParkerSpiderMan', 23, 'Peter Parker, Spider-Man #23'],
      ['peterParkerSpiderMan', 24, 'Peter Parker, Spider-Man #24'],
      ['captainAmerica1998', 36],
      ['maximumSecurity', 1],
      ['thor1998', 30],
      ['uncannyXMen', 387],
      ['blackPanther1998', 25],
      ['captainMarvel2000', 12],
      ['captainMarvel2000', 13],
      ['incredibleHulkModern', 21],
      ['ironMan1998', 35],
      ['bishopLastXMan', 15, 'Bishop the Last X-Man #15'],
      ['maximumSecurity', 2],
      ['thunderbolts1997', 45],
      ['thunderbolts1997', 46],
      ['thunderbolts1997', 47],
      ['marvelKnights2000', 6],
      ['gambit1999', 23],
      ['xMen1991', 107],
      ['xMenUnlimited1993', 29],
      ['avengers1998', 35],
      ['maximumSecurity', 3],
    ]),
  },
  {
    id: 'planet-hulk',
    inventoryId: 'house-of-m-to-civil-war',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/marvel-comics-between-house-of-m-civil-war/',
    proposedTimeline: 2006,
    proposedCoverReference: 'Incredible Hulk #92',
    excludedSourceReferences: [
      'Incredible Hulk #87-91 prelude',
      'Every non-Planet Hulk run on the bridge page',
    ],
    rows: [
      ...range('incredibleHulkModern', 92, 95, 'Incredible Hulk #92-105'),
      issue('giantSizeHulk2006', 1, 'Giant-Size Hulk #1'),
      ...range('incredibleHulkModern', 96, 105, 'Incredible Hulk #92-105'),
    ],
  },
  {
    id: 'annihilation-conquest',
    inventoryId: 'marvel-cosmic',
    sourceUrl: 'https://www.comicbookherald.com/marvel-cosmic-reading-order/annihilation-conquest/',
    proposedTimeline: 2007,
    proposedCoverReference: 'Annihilation: Conquest Prologue #1',
    excludedSourceReferences: [
      'Nova #1-3, identified by the source as Annihilation epilogue',
      'Guardians of the Galaxy #1-6, identified by the source as post-event epilogue',
      'Duplicate Nova #4-7 listing in the second trade block',
    ],
    rows: [
      issue('annihilationConquestPrologue', 1, 'Annihilation: Conquest Prologue #1'),
      ...range('annihilationConquestStarlord', 1, 4, 'Annihilation: Conquest - Starlord #1-4'),
      ...range('annihilationConquestQuasar', 1, 4, 'Annihilation: Conquest - Quasar #1-4'),
      ...range('nova2007', 4, 7, 'Nova #4-7'),
      ...range('annihilationConquestWraith', 1, 4, 'Annihilation: Conquest - Wraith #1-4'),
      issue('annihilationConquest', 1),
      issue('annihilationConquest', 2),
      issue('nova2007', 8),
      issue('nova2007', 9),
      issue('nova2007', 10),
      issue('novaAnnual2008', 1, 'Nova Annual #1'),
      issue('annihilationConquest', 3),
      issue('annihilationConquest', 4),
      issue('annihilationConquest', 5),
      issue('nova2007', 11),
      issue('nova2007', 12),
      issue('annihilationConquest', 6),
    ],
  },
  {
    id: 'war-of-kings',
    inventoryId: 'marvel-cosmic',
    sourceUrl: 'https://www.comicbookherald.com/marvel-cosmic-reading-order/war-of-kings/',
    proposedTimeline: 2009,
    proposedCoverReference: 'War of Kings #1',
    excludedSourceReferences: [
      'Trade and background-reading blocks above the explicit War of Kings Reading List',
    ],
    rows: sequence([
      ['warOfKingsWarriors', 1],
      ['warOfKingsWarriors', 2],
      ['warOfKingsDarkhawk', 1],
      ['nova2007', 23],
      ['warOfKingsDarkhawk', 2],
      ['warOfKings', 1],
      ['nova2007', 24],
      ['warOfKings', 2],
      ['guardiansGalaxy2008', 13],
      ['guardiansGalaxy2008', 14],
      ['nova2007', 25],
      ['warOfKings', 3],
      ['guardiansGalaxy2008', 15],
      ['warOfKingsSavageSkaar', 1, 'War of Kings: Savage Sword of Skaar #1'],
      ['warOfKingsAscension', 1],
      ['warOfKingsAscension', 2],
      ['nova2007', 26],
      ['warOfKings', 4],
      ['warOfKingsAscension', 3],
      ['nova2007', 27],
      ['warOfKings', 5],
      ['warOfKingsAscension', 4],
      ['guardiansGalaxy2008', 16],
      ['warOfKings', 6],
      ['guardiansGalaxy2008', 17],
      ['nova2007', 28],
      ['warOfKingsWhoWillRule', 1, 'War of Kings: Who will rule?'],
      ['guardiansGalaxy2008', 18],
      ['guardiansGalaxy2008', 19],
      ['nova2007', 29],
      ['nova2007', 30],
      ['nova2007', 31],
    ]),
  },
  {
    id: 'realm-of-kings',
    inventoryId: 'marvel-cosmic',
    sourceUrl: 'https://www.comicbookherald.com/marvel-cosmic-reading-order/realm-of-kings/',
    proposedTimeline: 2009,
    proposedCoverReference: 'Realm of Kings #1',
    excludedSourceReferences: [
      'Nova #36, which appears only in the broader omnibus description on the bridge page',
      'The Thanos Imperative, maintained as a separate proposed order',
    ],
    rows: [
      issue('realmOfKings', 1),
      ...range('guardiansGalaxy2008', 20, 25, 'Guardians of the Galaxy #20-25'),
      ...range('realmOfKingsInhumans', 1, 5, 'Realm of Kings: Inhumans #1-5'),
      ...range('realmOfKingsImperialGuard', 1, 5, 'Realm of Kings: Imperial Guard #1-5'),
      ...range('realmOfKingsSonOfHulk', 1, 4, 'Realm of Kings: Son of Hulk #1-4'),
      ...range('nova2007', 29, 35, 'Nova #29-35'),
    ],
  },
  {
    id: 'thanos-imperative',
    inventoryId: 'marvel-cosmic',
    sourceUrl: 'https://www.comicbookherald.com/marvel-cosmic-reading-order/',
    proposedTimeline: 2010,
    proposedCoverReference: 'The Thanos Imperative: Ignition #1',
    excludedSourceReferences: [
      'Every cosmic reading outside the exact Ignition, The Thanos Imperative #1-6, Devastation spine',
    ],
    rows: [
      issue('thanosImperativeIgnition', 1),
      ...range('thanosImperative', 1, 6, 'The Thanos Imperative #1-6'),
      issue('thanosImperativeDevastation', 1, 'The Thanos Imperative: Devastation #1'),
    ],
  },
  {
    id: 'silent-war',
    inventoryId: 'civil-war-to-secret-invasion',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/marvel-comics-from-civil-war-to-secret-invasion/',
    proposedTimeline: 2007,
    proposedCoverReference: 'Silent War #1',
    excludedSourceReferences: [
      'Every bridge-page reading outside the Silent War #1-6 block',
    ],
    rows: range('silentWar', 1, 6, 'Silent War #1-6'),
  },
  {
    id: 'messiah-complex',
    inventoryId: 'civil-war-to-secret-invasion',
    sourceUrl: 'https://www.comicbookherald.com/herald-guided-tour-x-men-messiah-complex/',
    proposedTimeline: 2007,
    proposedCoverReference: 'X-Men: Messiah Complex #1',
    rows: sequence([
      ['messiahComplex', 1, 'X-Men: Messiah Complex (one-shot)'],
      ['uncannyXMen', 492],
      ['xFactor', 25],
      ['newXMen', 44],
      ['xMen', 205],
      ['uncannyXMen', 493],
      ['xFactor', 26],
      ['newXMen', 45],
      ['xMen', 206],
      ['uncannyXMen', 494, 'Uncanny #494'],
      ['xFactor', 27],
      ['newXMen', 46, 'New X-men #46'],
      ['xMen', 207],
    ]),
  },
  {
    id: 'messiah-war',
    inventoryId: 'x-men-events-fast-track',
    sourceUrl: 'https://www.comicbookherald.com/cable-reading-order/',
    proposedTimeline: 2009,
    proposedCoverReference: 'X-Men Messiah War One-Shot',
    excludedSourceReferences: [
      'Cable #11-12 and every surrounding Cable reading outside the explicit Messiah War Reading Order',
    ],
    rows: sequence([
      ['lucasBishop', 1],
      ['lucasBishop', 2],
      ['lucasBishop', 3],
      ['messiahWar', 1, 'X-Men Messiah War One-Shot'],
      ['cable2008', 13],
      ['xForce2008', 14],
      ['cable2008', 14],
      ['xForce2008', 15],
      ['cable2008', 15],
      ['xForce2008', 16],
    ]),
  },
  {
    id: 'necrosha',
    inventoryId: 'x-men-events-fast-track',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-x-men-reading-order-guide-modern-marvel-comics-era/#xmen5',
    proposedTimeline: 2009,
    proposedCoverReference: 'X-Necrosha #1',
    excludedSourceReferences: [
      'New X-Men #32 and X-Force #11 build-up references outside the explicit Reading Order',
    ],
    rows: sequence([
      ['xNecroshaGathering', 1, 'X-Necrosha: The Gathering #1'],
      ['xNecrosha', 1, 'X-Necrosha #1'],
      ['newMutants', 6],
      ['xForce2008', 21, 'X-Force Vol 3 #21'],
      ['newMutants', 7],
      ['xForce2008', 22, 'X-Force Vol 3 #22'],
      ['newMutants', 8],
      ['xMenLegacy', 231],
      ['xForce2008', 23, 'X-Force Vol 3 #23'],
      ['xMenLegacy', 232],
      ['xForce2008', 24, 'X-Force Vol 3 #24'],
      ['xMenLegacy', 233],
      ['xForce2008', 25, 'X-Force Vol 3 #25'],
      ['xMenLegacy', 234],
    ]),
  },
  {
    id: 'second-coming',
    inventoryId: 'x-men-events-fast-track',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-x-men-reading-order-guide-modern-marvel-comics-era/#xmen6',
    proposedTimeline: 2010,
    proposedCoverReference: 'X-Men: Second Coming #1',
    excludedSourceReferences: [
      'The grouped Issues summary and every surrounding X-Men reading outside the explicit Reading Order',
    ],
    rows: sequence([
      ['xMenHope', 1],
      ['secondComingPrepare', 1, 'X-Men Second Coming: Prepare'],
      ['secondComing', 1, 'Second Coming #1'],
      ['uncannyXMen', 523],
      ['newMutants', 12],
      ['xMenLegacy', 235],
      ['xForce2008', 26],
      ['xFactor', 204],
      ['uncannyXMen', 524],
      ['xMenHellbound', 1],
      ['newMutants', 13],
      ['secondComingBlindScience', 1, 'X-Men: Blind Science #1'],
      ['xMenLegacy', 236],
      ['xForce2008', 27],
      ['xFactor', 205],
      ['uncannyXMen', 525],
      ['newMutants', 14],
      ['xMenLegacy', 237],
      ['xForce2008', 28],
      ['xFactor', 206],
      ['xMenHellbound', 2],
      ['secondComing', 2, 'Second Coming #2'],
      ['xMenHellbound', 3],
    ]),
  },
  {
    id: 'x-men-divided-we-stand',
    inventoryId: 'x-men-events-fast-track',
    sourceUrl: X_MEN_EVENTS_SOURCE,
    sourceSection: 'X-Men: Divided We Stand',
    proposedTimeline: 2008,
    proposedCoverReference: 'Uncanny X-Men #495',
    rows: [
      ...range('uncannyXMen', 495, 499, 'Uncanny X-Men #495-499'),
      ...range('xMenLegacy', 208, 212, 'X-Men: Legacy #208-212'),
      ...range('xFactor', 28, 32, 'X-Factor #28-32'),
      issue('xFactorQuickDead', 1, 'X-Factor: Quick And The Dead'),
      ...range('xForce2008', 1, 13, 'X-Force (2008) #1-13'),
      issue('xForceSpecialNoDog', 1, "X-Force Special: Ain't No Dog"),
      issue('xForceAnnual2009', 1, 'Material From X-Force Annual (2010) #1'),
      ...range('wolverine2003', 62, 65, 'Wolverine (2003) #62-65'),
      ...range('cable2008', 1, 5, 'Cable (2008) #1-5'),
      issue('cableKingSize', 1, 'King-Size Cable #1'),
      ...range('xMenDividedWeStand', 1, 2, 'X-Men: Divided We Stand (2008) #1-2'),
      ...range('youngXMen', 1, 5, 'Young X-Men #1-5'),
    ],
  },
  {
    id: 'x-men-manifest-destiny',
    inventoryId: 'x-men-events-fast-track',
    sourceUrl: X_MEN_EVENTS_SOURCE,
    sourceSection: 'X-Men: Manifest Destiny',
    proposedTimeline: 2008,
    proposedCoverReference: 'Uncanny X-Men #500',
    excludedSourceReferences: [
      'The second unnumbered anthology-material group resolves to the same X-Men: Manifest Destiny #1-5 issues already represented by the first group',
    ],
    rows: [
      ...range('uncannyXMen', 500, 503, 'Uncanny X-Men #500-503'),
      issue('xMenFcbd2008', 1, 'X-Men Free Comic Book Day #1', null, 20905),
      ...range(
        'xMenManifestDestiny',
        1,
        5,
        'Manifest Destiny anthology material from X-Men: Manifest Destiny #1-5',
      ),
      ...range('wolverineManifestDestiny', 1, 4, 'Wolverine: Manifest Destiny #1-4'),
      issue('xMenManifestDestinyNightcrawler', 1, 'X-Men Manifest Destiny: Nightcrawler #1'),
      ...range('eternals2008', 7, 9, 'Eternals (2008) #7-9'),
      issue('eternalsAnnual2008', 1, 'Eternals Annual (2008) #1'),
    ],
  },
  {
    id: 'x-men-nation-x',
    inventoryId: 'x-men-events-fast-track',
    sourceUrl: X_MEN_EVENTS_SOURCE,
    sourceSection: 'X-Men: Nation X',
    proposedTimeline: 2009,
    proposedCoverReference: 'Nation X #1',
    rows: sequence([
      ['deadpool2008', 15],
      ['uncannyXMen', 515],
      ['deadpool2008', 16],
      ['uncannyXMen', 516],
      ['xMenLegacy', 228],
      ['deadpool2008', 17],
      ['xMenLegacy', 229],
      ['uncannyXMen', 517],
      ['uncannyXMen', 518],
      ['nationX', 1],
      ['deadpool2008', 18],
      ['xMenLegacy', 230],
      ['uncannyXMen', 519],
      ['nationXXFactor', 1],
      ['nationX', 2],
      ['uncannyXMen', 520],
      ['uncannyXMen', 521],
      ['nationX', 3],
      ['nationX', 4],
      ['uncannyXMen', 522],
    ]),
  },
  {
    id: 'x-men-curse-of-the-mutants',
    inventoryId: 'x-men-events-fast-track',
    sourceUrl: X_MEN_EVENTS_SOURCE,
    sourceSection: 'Curse of the Mutants',
    proposedTimeline: 2010,
    proposedCoverReference: 'X-Men (2010) #1',
    rows: sequence([
      ['deathOfDracula', 1, 'The Death of Dracula #1'],
      ['xMen2010', 1, 'X-Men (2010) #1'],
      ['xMen2010', 2],
      ['namorFirstMutant', 1],
      ['curseMutantsBlade', 1],
      ['curseMutantsStormGambit', 1],
      ['curseMutantsSmokeBlood', 1],
      ['xMen2010', 3],
      ['namorFirstMutant', 2],
      ['curseMutantsVampires', 1, 'X-Men: Curse of the Mutants: X-Men vs. Vampires #1'],
      ['xMen2010', 4],
      ['curseMutantsVampires', 2, 'X-Men: Curse of the Mutants: X-Men vs. Vampires #2'],
      ['namorFirstMutant', 3],
      ['xMen2010', 5],
      ['namorFirstMutant', 4],
      ['deadpool2008', 30],
      ['xMen2010', 6],
      ['deadpool2008', 31],
    ]),
  },
  {
    id: 'wolverine-goes-to-hell',
    inventoryId: 'x-men-events-fast-track',
    sourceUrl: X_MEN_EVENTS_SOURCE,
    sourceSection: 'Wolverine Goes to Hell',
    proposedTimeline: 2010,
    proposedCoverReference: 'Wolverine (2010) #1',
    rows: sequence([
      ['wolverine2010', 1, 'Wolverine (2010) #1'],
      ['dakenDarkWolverine', 1],
      ['x232010', 1, 'X-23 (2010) #1'],
      ['wolverine2010', 2],
      ['dakenDarkWolverine', 2],
      ['x232010', 2],
      ['wolverine2010', 3],
      ['dakenDarkWolverine', 3],
      ['x232010', 3],
      ['wolverine2010', 4],
      ['wolverine2010', 5],
      ['wolverine2010', '5.1'],
      ['wolverine2010', 6],
      ['wolverine2010', 7],
      ['wolverine2010', 8],
    ]),
  },
  {
    id: 'x-men-age-of-x',
    inventoryId: 'x-men-events-fast-track',
    sourceUrl: X_MEN_EVENTS_SOURCE,
    sourceSection: 'Age of X',
    proposedTimeline: 2011,
    proposedCoverReference: 'Age of X: Alpha #1',
    rows: sequence([
      ['ageOfXAlpha', 1],
      ['xMenLegacy', 245],
      ['newMutants', 22],
      ['xMenLegacy', 246],
      ['newMutants', 23],
      ['xMenLegacy', 247],
      ['newMutants', 24],
      ['ageOfXUniverse', 1],
      ['ageOfXUniverse', 2],
      ['xMenLegacy', 248],
      ['xMenLegacy', 249],
    ]),
  },
  {
    id: 'x-men-schism',
    inventoryId: 'x-men-events-fast-track',
    sourceUrl: X_MEN_EVENTS_SOURCE,
    sourceSection: 'Schism',
    proposedTimeline: 2011,
    proposedCoverReference: 'X-Men: Schism #1',
    rows: sequence([
      ['xMenSchism', 1, 'Schism #1'],
      ['xMenSchism', 2, 'Schism #2'],
      ['xMenSchism', 3, 'Schism #3'],
      ['generationHope', 10],
      ['generationHope', 11],
      ['xMenSchism', 4, 'Schism #4'],
      ['xMenSchism', 5, 'Schism #5'],
    ]),
  },
  {
    id: 'x-men-regenesis',
    inventoryId: 'x-men-events-fast-track',
    sourceUrl: X_MEN_EVENTS_SOURCE,
    sourceSection: 'Regenesis',
    proposedTimeline: 2011,
    proposedCoverReference: 'X-Men: Regenesis #1',
    excludedSourceReferences: [
      'The second consecutive Uncanny X-Men #3 row; the same page collection summary identifies Uncanny X-Men #1-4 once each',
    ],
    rows: sequence([
      ['xMenRegenesis', 1],
      ['generationHope', 12],
      ['wolverine2010', 17],
      ['wolverine2010', 18],
      ['wolverine2010', 19],
      ['xMenLegacy', 259],
      ['uncannyXMen', 544],
      ['avengersAcademy', 22],
      ['magnetoNotHero', 1],
      ['x232010', 17],
      ['x232010', 18],
      ['x232010', 19],
      ['wolverineXMen', 1, 'Wolverine and The X-Men #1'],
      ['wolverineXMen', 2, 'Wolverine and The X-Men #2'],
      ['wolverineXMen', 3, 'Wolverine and The X-Men #3'],
      ['xMenLegacy', 260],
      ['newMutants', 33],
      ['newMutants', 34],
      ['newMutants', 35],
      ['newMutants', 36],
      ['xMen2010', 20],
      ['xMen2010', 21],
      ['xMen2010', 22],
      ['xMen2010', 23],
      ['generationHope', 13],
      ['generationHope', 14],
      ['generationHope', 15],
      ['xClub', 1],
      ['xClub', 2],
      ['xClub', 3],
      ['xClub', 4],
      ['xClub', 5],
      ['uncannyXMen2011', 1],
      ['uncannyXMen2011', 2],
      ['uncannyXMen2011', 3],
      ['uncannyXMen2011', 4],
      ['xMenLegacy', '260.1'],
      ['uncannyXForce', 19],
      ['wolverineXMen', 4, 'Wolverine and The X-Men #4'],
      ['astonishingXMen', 44],
      ['astonishingXMen', 45],
      ['astonishingXMen', 46],
      ['astonishingXMen', 47],
    ]),
  },
  {
    id: 'doomwar',
    inventoryId: 'siege-to-heroic-age',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/marvel-comics-from-siege-to-the-heroic-age/',
    proposedTimeline: 2010,
    proposedCoverReference: 'Doomwar #1',
    rows: range('doomwar', 1, 6, 'Doomwar #1-6'),
  },
  {
    id: 'spider-island',
    inventoryId: 'fear-itself-to-avx',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/marvel-comics-from-fear-itself-to-avengers-vs-x-men/',
    proposedTimeline: 2011,
    proposedCoverReference: 'Amazing Spider-Man #666',
    approvedSourceCount: 14,
    excludedSourceReferences: [
      'Spider-Island Spotlight, a non-story companion magazine whose archived Marvel issue 38457 is absent from the live metadata contract',
    ],
    rows: [
      ...range('amazingSpiderMan', 666, 673, 'Amazing Spider-Man #666-673'),
      ...range('venom2011', 6, 9, 'Venom #6-9'),
      issue('spiderIslandDeadlyFoes', 1, 'Spider-Island: Deadly Foes'),
    ],
  },
  {
    id: 'minimum-carnage',
    inventoryId: 'avx-to-marvel-now',
    sourceUrl: MARVEL_NOW_SOURCE,
    sourceSection: 'Minimum Carnage',
    proposedTimeline: 2012,
    proposedCoverReference: 'Minimum Carnage: Alpha #1',
    approvedSourceCount: 6,
    excludedSourceReferences: [
      'Scarlet Spider #12 begins the following standalone Scarlet Spider block and is outside the explicit six-issue Minimum Carnage reading-order line',
    ],
    rows: sequence([
      ['minimumCarnageAlpha', 1],
      ['scarletSpider2011', 10],
      ['venom2011', 26],
      ['scarletSpider2011', 11],
      ['venom2011', 27],
      ['minimumCarnageOmega', 1],
    ]),
  },
  {
    id: 'x-termination',
    inventoryId: 'marvel-now',
    sourceUrl: MARVEL_NOW_SOURCE,
    sourceSection: 'X-Termination',
    proposedTimeline: 2013,
    proposedCoverReference: 'X-Termination #1',
    rows: sequence([
      ['ageOfApocalypse2012', 13],
      ['xTremeXMen2012', 12],
      ['xTermination', 1],
      ['astonishingXMen', 60],
      ['ageOfApocalypse2012', 14],
      ['xTremeXMen2012', 13],
      ['astonishingXMen', 61],
      ['xTermination', 2],
    ]),
  },
  {
    id: 'avengers-enemy-within',
    inventoryId: 'marvel-now',
    sourceUrl: MARVEL_NOW_SOURCE,
    sourceSection: 'Avengers: The Enemy Within',
    proposedTimeline: 2013,
    proposedCoverReference: 'Avengers: The Enemy Within #1',
    rows: sequence([
      ['avengersEnemyWithin', 1, 'Avengers Enemy Within #1'],
      ['avengersAssemble', 16],
      ['captainMarvel2012', 13],
      ['avengersAssemble', 17],
      ['captainMarvel2012', 14],
    ]),
  },
  {
    id: 'x-men-battle-of-the-atom',
    inventoryId: 'marvel-now',
    sourceUrl: MODERN_X_MEN_SOURCE,
    sourceSection: 'Battle of the Atom',
    proposedTimeline: 2013,
    proposedCoverReference: 'X-Men: Battle of the Atom #1',
    rows: sequence([
      ['xMenBattleAtom', 1],
      ['allNewXMen2012', 16],
      ['xMen2013', 5],
      ['uncannyXMen2013', 12],
      ['wolverineXMen', 36],
      ['allNewXMen2012', 17],
      ['xMen2013', 6],
      ['uncannyXMen2013', 13],
      ['wolverineXMen', 37],
      ['xMenBattleAtom', 2],
    ]),
  },
  {
    id: 'revolutionary-war',
    inventoryId: 'marvel-now',
    sourceUrl: MARVEL_NOW_SOURCE,
    sourceSection: 'Event: Revolutionary War',
    proposedTimeline: 2014,
    proposedCoverReference: 'Revolutionary War: Alpha #1',
    rows: sequence([
      ['revolutionaryWarAlpha', 1],
      ['revolutionaryWarDarkAngel', 1],
      ['revolutionaryWarDeathsHead', 1],
      ['revolutionaryWarKnights', 1],
      ['revolutionaryWarMotormouth', 1],
      ['revolutionaryWarOmega', 1],
      ['revolutionaryWarSupersoldiers', 1],
      ['revolutionaryWarWarheads', 1],
    ]),
  },
  {
    id: 'x-men-trial-of-jean-grey',
    inventoryId: 'marvel-now',
    sourceUrl: MODERN_X_MEN_SOURCE,
    sourceSection: 'Trial of Jean Grey',
    proposedTimeline: 2014,
    proposedCoverReference: 'All-New X-Men #22',
    rows: sequence([
      ['allNewXMen2012', 22],
      ['guardiansGalaxy2013', 11],
      ['allNewXMen2012', 23],
      ['guardiansGalaxy2013', 12],
      ['allNewXMen2012', 24],
      ['guardiansGalaxy2013', 13],
    ]),
  },
  {
    id: 'monsters-unleashed',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/monsters-unleashed/',
    proposedTimeline: 2017,
    proposedCoverReference: 'Monsters Unleashed #1',
    rows: [
      issue('monstersUnleashedEvent', 1),
      issueWithMetadataNumber(
        'avengers2016',
        '1.MU',
        '1.1',
        'Avengers #1.MU',
        62507,
        "Marvel metadata numbers the source's #1.MU issue as #1.1. Issue 62507 is the 2017 Jim Zub Monsters Unleashed tie-in; issue 59596 is the distinct 2016 Mark Waid story with the same metadata number.",
      ),
      issueWithMetadataNumber('spiderManDeadpool', '1.MU', '1.1', 'Spider-Man/Deadpool #1.MU'),
      issue('monstersUnleashedEvent', 2),
      issueWithMetadataNumber('allNewXMen2015', '1.MU', '1.1', 'All-New X-Men #1.MU'),
      issue('monstersUnleashedEvent', 3),
      issueWithMetadataNumber('doctorStrange2015', '1.MU', '1.1', 'Doctor Strange #1.MU'),
      issueWithMetadataNumber('champions2016', '1.MU', '1.1', 'Champions #1.MU'),
      issueWithMetadataNumber('uncannyInhumans', '1.MU', '1.1', 'Uncanny Inhumans #1.MU'),
      issue('monstersUnleashedEvent', 4),
      issueWithMetadataNumber('guardiansGalaxy2015', '1.MU', '1.1', 'Guardians of the Galaxy #1.MU'),
      issueWithMetadataNumber('totallyAwesomeHulk', '1.MU', '1.1', 'The Totally Awesome Hulk #1.MU'),
      issue('monstersUnleashedEvent', 5),
    ],
  },
  {
    id: 'venomverse',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/spider-man-venomverse/',
    proposedTimeline: 2017,
    proposedCoverReference: 'Venomverse #1',
    excludedSourceReferences: [
      'Poison-X and Venomized appear under the later Venomverse continued heading and are outside the approved core event boundary',
    ],
    rows: [
      ...range('edgeOfVenomverse', 1, 4, 'Edge of Venomverse #1-5'),
      issue(
        'edgeOfVenomverse',
        5,
        null,
        'Edge of Venomverse #1-5',
        64250,
        'Marvel metadata duplicates issue #5. Issue 64250 is the indexed Marvel issue page with complete cover metadata; issue 64249 is the duplicate record whose cover is image_not_available.',
      ),
      issue('venomverseWarStories', 1, 'Edge of Venomverse: War Stories #1'),
      ...range('venomverse', 1, 5, 'Venomverse #1-5'),
    ],
  },
  {
    id: 'infinity-countdown-wars',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/infinity-countdown/',
    proposedTimeline: 2018,
    proposedCoverReference: 'Infinity Countdown #1',
    approvedSourceCount: 46,
    excludedSourceReferences: [
      'Guardians of the Galaxy #146-149 appear only in the collected lead-in; the explicit issue-by-issue order starts with #150',
    ],
    rows: sequence([
      ['allNewGuardiansGalaxy', 150, 'Guardians of the Galaxy #150'],
      ['infinityCountdownAdamWarlock', 1],
      ['infinityCountdownPrime', 1],
      ['infinityCountdown', 1],
      ['infinityCountdown', 2],
      ['infinityCountdown', 3],
      ['infinityCountdownDaredevil', 1],
      ['infinityCountdownCaptainMarvel', 1],
      ['doctorStrange2018', 3],
      ['infinityCountdown', 4],
      ['infinityCountdownBlackWidow', 1],
      ['infinityCountdownDarkhawk', 1],
      ['infinityCountdownDarkhawk', 2],
      ['infinityCountdownDarkhawk', 3],
      ['infinityCountdownDarkhawk', 4],
      ['infinityCountdownChampions', 1],
      ['infinityCountdownChampions', 2],
      ['infinityCountdown', 5],
      ['infinityWarsPrime', 1],
      ['infinityWars', 1],
      ['infinityWars', 2],
      ['asgardiansGalaxy', 1],
      ['infinityWars', 3],
      ['infinityWarsIronHammer', 1],
      ['infinityWarsSoldierSupreme', 1],
      ['thanosLegacy', 1],
      ['asgardiansGalaxy', 2],
      ['infinityWars', 4],
      ['infinityWarsArachknight', 1],
      ['infinityWarsIronHammer', 2],
      ['infinityWarsSleepwalker', 1],
      ['infinityWarsSleepwalker', 2],
      ['infinityWarsSoldierSupreme', 2],
      ['infinityWarsWeaponHex', 1],
      ['infinityWars', 5],
      ['infinityWarsArachknight', 2],
      ['infinityWarsGhostPanther', 1],
      ['infinityWarsInfinityWarps', 1],
      ['infinityWarsSleepwalker', 3],
      ['infinityWarsWeaponHex', 2],
      ['infinityWars', 6],
      ['infinityWarsFallenGuardian', 1],
      ['infinityWarsGhostPanther', 2],
      ['infinityWarsInfinityWarps', 2],
      ['infinityWarsSleepwalker', 4],
      ['infinityWarsInfinity', 1],
    ]),
  },
  {
    id: 'damnation',
    sourceUrl: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/doctor-strange-damnation/',
    proposedTimeline: 2018,
    proposedCoverReference: 'Damnation #1',
    excludedSourceReferences: [
      'Doctor Strange #390 appears only in the solo-series collection and is outside the 15-row event checklist',
    ],
    rows: sequence([
      ['doctorStrangeDamnation', 1, 'Damnation #1'],
      ['doctorStrange2015', 386],
      ['doctorStrangeDamnation', 2, 'Damnation #2'],
      ['doctorStrange2015', 387],
      ['benReillyScarletSpider', 15, 'Scarlet Spider #15'],
      ['doctorStrangeDamnation', 3, 'Damnation #3'],
      ['ironFist2017', 78],
      ['benReillyScarletSpider', 16, 'Scarlet Spider #16'],
      ['damnationJohnnyBlaze', 1, 'Johnny Blaze: Ghost Rider #1'],
      ['doctorStrange2015', 388],
      ['ironFist2017', 79],
      ['ironFist2017', 80],
      ['benReillyScarletSpider', 17, 'Scarlet Spider #17'],
      ['doctorStrangeDamnation', 4, 'Damnation #4'],
      ['doctorStrange2015', 389],
    ]),
  },
]);

const MANIFEST_PROPOSALS = Object.freeze({
  'secret-war': {
    name: 'Secret War',
    description: 'The five-issue 2004 Secret War miniseries in the exact sequence given by Comic Book Herald.',
    characters: ['Nick Fury', 'Spider-Man', 'Captain America', 'Wolverine', 'Daredevil'],
    keywords: ['Secret War', 'Nick Fury', 'Latveria'],
    coverPosition: 1,
  },
  'spider-man-the-other': {
    name: 'Spider-Man: The Other',
    description: 'The twelve-part crossover alternating Friendly Neighborhood Spider-Man, Marvel Knights Spider-Man, and Amazing Spider-Man.',
    characters: ['Spider-Man', 'Peter Parker', 'Morlun'],
    keywords: ['The Other', 'Friendly Neighborhood Spider-Man', 'Marvel Knights Spider-Man'],
    coverPosition: 1,
  },
  'world-war-hulk-aftersmash': {
    name: 'World War Hulk: Aftersmash',
    description: 'Twenty-six aftermath issues spanning Damage Control, Incredible Hercules, Warbound, Red Hulk, Skaar, and the next Hulk stories.',
    characters: ['Hulk', 'Hercules', 'Skaar', 'Red Hulk'],
    keywords: ['World War Hulk', 'Aftersmash', 'Warbound', 'Damage Control'],
    coverPosition: 1,
  },
  shadowland: {
    name: 'Shadowland',
    description: 'Twenty-nine issues following the core Shadowland series through Daredevil and its street-level tie-ins.',
    characters: ['Daredevil', 'Elektra', 'Moon Knight', 'Spider-Man', 'Ghost Rider'],
    keywords: ['Shadowland', 'The Hand', 'Daredevil'],
    coverPosition: 1,
  },
  'chaos-war': {
    name: 'Chaos War',
    description: 'Nineteen issues combining the five-part event with Hercules, Thor, Alpha Flight, X-Men, and Incredible Hulks tie-ins.',
    characters: ['Hercules', 'Thor', 'Hulk', 'Alpha Flight', 'X-Men'],
    keywords: ['Chaos War', 'Chaos King', 'God Squad', 'Dead Avengers'],
    coverPosition: 1,
  },
  axis: {
    name: 'Avengers & X-Men: Axis',
    description: 'Fifty-five issues from the March to Axis prelude through the nine-part event and its immediate tie-ins.',
    characters: ['Avengers', 'X-Men', 'Red Skull', 'Magneto', 'Loki', 'Deadpool'],
    keywords: ['Axis', 'March to Axis', 'Inversion', 'Uncanny Avengers'],
    coverPosition: 10,
  },
  'spider-verse': {
    name: 'Spider-Verse',
    description: 'Thirty-five issues from Edge of Spider-Verse through the main Amazing Spider-Man event and its team books.',
    characters: ['Spider-Man', 'Spider-Woman', 'Spider-Gwen', 'Spider-Man 2099'],
    keywords: ['Spider-Verse', 'Edge of Spider-Verse', 'Inheritors', 'Spider-Totems'],
    coverPosition: 14,
  },
  'apocalypse-wars': {
    name: 'X-Men: Apocalypse Wars',
    description: 'Thirteen alternating chapters from Extraordinary X-Men, Uncanny X-Men, and All-New X-Men.',
    characters: ['X-Men', 'Apocalypse'],
    keywords: ['Apocalypse Wars', 'Extraordinary X-Men', 'All-New X-Men'],
    coverPosition: 1,
  },
  'clone-conspiracy': {
    name: 'Spider-Man: The Clone Conspiracy',
    description: 'Twenty-four issues combining the five-part event with Amazing Spider-Man, Silk, Prowler, and the Omega conclusion.',
    characters: ['Spider-Man', 'Prowler', 'Silk', 'The Jackal'],
    keywords: ['Clone Conspiracy', 'Dead No More', 'Prowler', 'Silk'],
    coverPosition: 5,
  },
  'inhumans-vs-x-men': {
    name: 'Inhumans vs. X-Men',
    description: 'Twenty chapters alternating the seven-part event with X-Men, Inhumans, and Mercs for Money tie-ins.',
    characters: ['X-Men', 'Inhumans', 'Medusa', 'Black Bolt'],
    keywords: ['Inhumans vs. X-Men', 'IvX', 'Terrigen'],
    coverPosition: 2,
  },
  'maximum-security': {
    name: 'Maximum Security',
    description: 'Twenty-eight issues following the 2000 cosmic invasion from Dangerous Planet through the three-part event and its tie-ins.',
    characters: ['Avengers', 'X-Men', 'Iron Man', 'Thor', 'Black Panther'],
    keywords: ['Maximum Security', 'cosmic', 'Avengers', 'X-Men'],
    coverPosition: 10,
  },
  'planet-hulk': {
    name: 'Planet Hulk',
    description: 'Fifteen chapters taking Hulk from his arrival on Sakaar through the complete Planet Hulk storyline.',
    characters: ['Hulk', 'Caiera', 'Korg', 'Miek'],
    keywords: ['Planet Hulk', 'Sakaar', 'Warbound'],
    coverPosition: 1,
  },
  'annihilation-conquest': {
    name: 'Annihilation: Conquest',
    description: 'Twenty-nine chapters combining the prologue, lead-in mini-series, Nova, and the six-part cosmic event.',
    characters: ['Star-Lord', 'Nova', 'Quasar', 'Wraith', 'Ultron'],
    keywords: ['Annihilation Conquest', 'Phalanx', 'Nova', 'Star-Lord'],
    coverPosition: 1,
  },
  'war-of-kings': {
    name: 'War of Kings',
    description: 'Thirty-two chapters interleaving the six-part Kree and Shi\'ar war with Nova, Guardians of the Galaxy, Darkhawk, and Ascension.',
    characters: ['Black Bolt', 'Vulcan', 'Nova', 'Guardians of the Galaxy', 'Darkhawk'],
    keywords: ['War of Kings', 'Kree', "Shi'ar", 'Inhumans'],
    coverPosition: 6,
  },
  'thanos-imperative': {
    name: 'The Thanos Imperative',
    description: 'The eight-part cosmic finale from Ignition through the six-issue event and Devastation.',
    characters: ['Thanos', 'Nova', 'Star-Lord', 'Guardians of the Galaxy'],
    keywords: ['Thanos Imperative', 'Cancerverse', 'Nova', 'Star-Lord'],
    coverPosition: 1,
  },
  'silent-war': {
    name: 'Silent War',
    description: 'The six-issue conflict between the Inhumans and the United States after Son of M.',
    characters: ['Black Bolt', 'Medusa', 'Quicksilver', 'Inhumans'],
    keywords: ['Silent War', 'Inhumans', 'Terrigen'],
    coverPosition: 1,
  },
  'messiah-complex': {
    name: 'X-Men: Messiah Complex',
    description: 'Thirteen alternating chapters following the race to find the first mutant born after M-Day.',
    characters: ['X-Men', 'Cable', 'Hope Summers', 'Cyclops'],
    keywords: ['Messiah Complex', 'Hope Summers', 'Cable', 'X-Men'],
    coverPosition: 1,
  },
  'messiah-war': {
    name: 'X-Men: Messiah War',
    description: 'Ten chapters following Cable, Hope, and X-Force through the future-set Messiah War crossover.',
    characters: ['Cable', 'Hope Summers', 'X-Force', 'Bishop'],
    keywords: ['Messiah War', 'Cable', 'Hope Summers', 'X-Force'],
    coverPosition: 4,
  },
  necrosha: {
    name: 'X-Men: Necrosha',
    description: 'Fourteen alternating chapters from The Gathering through X-Force, New Mutants, and X-Men Legacy.',
    characters: ['X-Men', 'X-Force', 'Selene', 'Warpath'],
    keywords: ['Necrosha', 'Selene', 'X-Force', 'New Mutants'],
    coverPosition: 2,
  },
  'second-coming': {
    name: 'X-Men: Second Coming',
    description: 'Twenty-three chapters combining the main event with X-Force, X-Factor, New Mutants, Legacy, and Revelations.',
    characters: ['X-Men', 'Hope Summers', 'Cable', 'Cyclops', 'X-Force'],
    keywords: ['Second Coming', 'Hope Summers', 'X-Men', 'Messiah'],
    coverPosition: 3,
  },
  'x-men-divided-we-stand': {
    name: 'X-Men: Divided We Stand',
    description: 'Forty-eight aftermath issues following the X-Men, X-Factor, X-Force, Wolverine, Cable, and the Young X-Men after Messiah Complex.',
    characters: ['X-Men', 'Cyclops', 'Wolverine', 'Cable', 'X-Force'],
    keywords: ['Divided We Stand', 'Messiah Complex aftermath', 'X-Men', 'Cable'],
    coverPosition: 1,
  },
  'x-men-manifest-destiny': {
    name: 'X-Men: Manifest Destiny',
    description: 'Nineteen issues following the X-Men move to San Francisco through Uncanny X-Men, Wolverine, the anthology, and Eternals.',
    characters: ['X-Men', 'Wolverine', 'Nightcrawler', 'Iceman', 'Cyclops'],
    keywords: ['Manifest Destiny', 'San Francisco', 'X-Men', 'Eternals'],
    coverPosition: 1,
  },
  'x-men-nation-x': {
    name: 'X-Men: Nation X',
    description: 'Twenty chapters interleaving Uncanny X-Men, X-Men Legacy, Deadpool, Nation X, and the X-Factor one-shot.',
    characters: ['X-Men', 'Magneto', 'Cyclops', 'Deadpool'],
    keywords: ['Nation X', 'Utopia', 'Magneto', 'X-Men'],
    coverPosition: 10,
  },
  'x-men-curse-of-the-mutants': {
    name: 'X-Men: Curse of the Mutants',
    description: 'Eighteen chapters following the vampire conflict through X-Men, Namor, Deadpool, and four one-shots.',
    characters: ['X-Men', 'Blade', 'Namor', 'Dracula', 'Deadpool'],
    keywords: ['Curse of the Mutants', 'vampires', 'Blade', 'Namor'],
    coverPosition: 2,
  },
  'wolverine-goes-to-hell': {
    name: 'Wolverine Goes to Hell',
    description: 'Fifteen chapters alternating Wolverine, Daken, and X-23 through the opening Goes to Hell storyline.',
    characters: ['Wolverine', 'Daken', 'X-23'],
    keywords: ['Wolverine Goes to Hell', 'Daken', 'X-23'],
    coverPosition: 1,
  },
  'x-men-age-of-x': {
    name: 'X-Men: Age of X',
    description: 'Eleven chapters combining Alpha, X-Men Legacy, New Mutants, Universe, and the two aftermath issues.',
    characters: ['X-Men', 'Legion', 'Rogue', 'New Mutants'],
    keywords: ['Age of X', 'X-Men Legacy', 'New Mutants', 'Legion'],
    coverPosition: 1,
  },
  'x-men-schism': {
    name: 'X-Men: Schism',
    description: 'Seven chapters interleaving the five-part Schism event with the two Generation Hope tie-ins.',
    characters: ['X-Men', 'Cyclops', 'Wolverine', 'Generation Hope'],
    keywords: ['Schism', 'X-Men', 'Generation Hope'],
    coverPosition: 1,
  },
  'x-men-regenesis': {
    name: 'X-Men: Regenesis',
    description: 'Forty-three distinct chapters following the post-Schism teams across the X-Men family of titles.',
    characters: ['X-Men', 'Cyclops', 'Wolverine', 'Magneto', 'Generation Hope'],
    keywords: ['Regenesis', 'X-Men', 'Wolverine and the X-Men', 'Uncanny X-Men'],
    coverPosition: 1,
  },
  doomwar: {
    name: 'Doomwar',
    description: 'The complete six-issue conflict between Wakanda and Doctor Doom.',
    characters: ['Black Panther', 'Doctor Doom', 'Storm', 'Wakanda'],
    keywords: ['Doomwar', 'Black Panther', 'Doctor Doom', 'Wakanda'],
    coverPosition: 1,
  },
  'spider-island': {
    name: 'Spider-Island',
    description: 'Thirteen story issues combining Amazing Spider-Man, Venom, and the Deadly Foes one-shot.',
    characters: ['Spider-Man', 'Venom', 'Mary Jane Watson'],
    keywords: ['Spider-Island', 'Amazing Spider-Man', 'Venom', 'Deadly Foes'],
    coverPosition: 1,
  },
  'minimum-carnage': {
    name: 'Minimum Carnage',
    description: 'Six chapters alternating Scarlet Spider and Venom between the Alpha and Omega one-shots.',
    characters: ['Scarlet Spider', 'Venom', 'Carnage'],
    keywords: ['Minimum Carnage', 'Scarlet Spider', 'Venom', 'Carnage'],
    coverPosition: 1,
  },
  'x-termination': {
    name: 'X-Men: X-Termination',
    description: 'Eight chapters crossing Age of Apocalypse, X-Treme X-Men, Astonishing X-Men, and X-Termination.',
    characters: ['X-Men', 'Nightcrawler', 'Weapon X'],
    keywords: ['X-Termination', 'Age of Apocalypse', 'X-Treme X-Men'],
    coverPosition: 3,
  },
  'avengers-enemy-within': {
    name: 'Avengers: The Enemy Within',
    description: 'The five-part crossover through The Enemy Within, Avengers Assemble, and Captain Marvel.',
    characters: ['Captain Marvel', 'Avengers'],
    keywords: ['The Enemy Within', 'Captain Marvel', 'Avengers Assemble'],
    coverPosition: 1,
  },
  'x-men-battle-of-the-atom': {
    name: 'X-Men: Battle of the Atom',
    description: 'Ten interleaved chapters across the two event issues and four ongoing X-Men series.',
    characters: ['X-Men', 'Cyclops', 'Wolverine', 'Jean Grey'],
    keywords: ['Battle of the Atom', 'All-New X-Men', 'Uncanny X-Men'],
    coverPosition: 1,
  },
  'revolutionary-war': {
    name: 'Revolutionary War',
    description: 'Eight one-shots following Alpha through the linked Marvel UK heroes and the event conclusion.',
    characters: ['Dark Angel', "Death's Head II", 'Knights of Pendragon', 'Motormouth'],
    keywords: ['Revolutionary War', 'Marvel UK', "Death's Head II"],
    coverPosition: 1,
  },
  'x-men-trial-of-jean-grey': {
    name: 'X-Men: The Trial of Jean Grey',
    description: 'Six alternating chapters joining All-New X-Men with the Guardians of the Galaxy.',
    characters: ['Jean Grey', 'X-Men', 'Guardians of the Galaxy'],
    keywords: ['Trial of Jean Grey', 'All-New X-Men', 'Guardians of the Galaxy'],
    coverPosition: 1,
  },
  'monsters-unleashed': {
    name: 'Monsters Unleashed',
    description: 'Thirteen chapters combining the five-part event with all eight 1.MU battleground issues.',
    characters: ['Avengers', 'X-Men', 'Doctor Strange', 'Guardians of the Galaxy'],
    keywords: ['Monsters Unleashed', '1.MU', 'Battleground'],
    coverPosition: 1,
  },
  venomverse: {
    name: 'Venomverse',
    description: 'Eleven core chapters from Edge of Venomverse through War Stories and the five-part event.',
    characters: ['Venom', 'Deadpool', 'X-23'],
    keywords: ['Venomverse', 'Edge of Venomverse', 'symbiotes'],
    coverPosition: 7,
  },
  'infinity-countdown-wars': {
    name: 'Infinity Countdown and Infinity Wars',
    description: 'Forty-six chapters covering the explicit Countdown and Wars issue-by-issue flow and its tie-ins.',
    characters: ['Gamora', 'Loki', 'Adam Warlock', 'Guardians of the Galaxy'],
    keywords: ['Infinity Countdown', 'Infinity Wars', 'Infinity Stones', 'Infinity Warps'],
    coverPosition: 4,
  },
  damnation: {
    name: 'Marvel Damnation',
    description: 'Fifteen chapters combining the four-part event with Doctor Strange, Iron Fist, Scarlet Spider, and Ghost Rider.',
    characters: ['Doctor Strange', 'Mephisto', 'Iron Fist', 'Scarlet Spider', 'Ghost Rider'],
    keywords: ['Damnation', 'Doctor Strange', 'Mephisto', 'Las Vegas'],
    coverPosition: 1,
  },
});

function issueUrl(value) {
  return /^https:\/\/(?:www\.)?marvel\.com\/comics\/issue\/\d+(?:\/|$)/i.test(String(value ?? ''));
}

function apiSeriesTitle(value) {
  return String(value ?? '').replace(/\s+\(\d{4}(?:\s*-\s*(?:\d{4}|Present))?\)\s*$/i, '').trim();
}

function apiSeriesYear(value) {
  const match = /\((\d{4})(?:\s*-\s*(?:\d{4}|Present))?\)\s*$/i.exec(String(value ?? ''));
  return match ? Number(match[1]) : null;
}

function reviewedSeriesNote(series, apiSeriesName) {
  if (series.id == null) {
    return `No repository metadata series was found for ${series.title}; the row remains unmatched.`;
  }
  const base = `Marvel series ${series.id} (${apiSeriesName}) is the reviewed metadata series for this source reference.`;
  const apiTitle = apiSeriesTitle(apiSeriesName);
  const titleNote = (
    apiTitle
    && normalizeTitle(apiTitle) !== normalizeTitle(series.title)
  ) ? ` The source title is ${series.title}; Marvel names the selected series ${apiTitle}.` : '';
  return `${base}${titleNote}${series.selectionNote ? ` ${series.selectionNote}` : ''}`;
}

function resolvedIssueTitle(item, sourceRow) {
  const title = String(item?.title ?? '').trim().replace(/\s+/g, ' ');
  const metadataNumber = sourceRow.metadataIssueNumber;
  if (metadataNumber == null || String(metadataNumber) === String(sourceRow.issueNumber)) return title;
  const escaped = String(metadataNumber).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`#\\s*${escaped}(?=\\s|$)`, 'i');
  if (!pattern.test(title)) {
    if (
      sourceRow.candidateIssueId != null
      && Number(item?.id) === sourceRow.candidateIssueId
      && String(item?.issueNumber) === String(metadataNumber)
      && !/#\s*\S/.test(title)
    ) {
      return title;
    }
    throw new Error(`${sourceRow.sourceIssueReference} metadata title does not end in #${metadataNumber}`);
  }
  return title.replace(pattern, `#${sourceRow.issueNumber}`);
}

export function shouldPreserveApprovedMapping(existingMapping, {
  forceApproved = false,
  refreshApproved = false,
} = {}) {
  return (
    existingMapping?.reviewStatus === 'approved'
    && !forceApproved
    && !refreshApproved
  );
}

export function prepareServiceMappingRow(sourceRow, sourcePosition) {
  const service = serviceIdentityFor(sourceRow);
  if (!service) return null;
  const { normalizedSeriesTitle, seriesYear } = sourceRow;
  const suffix = ` (${seriesYear})`;
  return {
    ...sourceRow,
    sourcePosition,
    resolutionStatus: 'exact',
    candidateIssueIds: [],
    selectedIssueId: null,
    resolvedIssueTitle: normalizedSeriesTitle.endsWith(suffix) ? normalizedSeriesTitle : normalizedSeriesTitle + suffix,
  };
}

async function readExistingMapping(outputPath) {
  try {
    return JSON.parse(await readFile(outputPath, 'utf8'));
  } catch (error) {
    if (error?.code === 'ENOENT') return null;
    throw error;
  }
}

async function indexFrozenPackets(packetsDir) {
  let entries;
  try {
    entries = await readdir(packetsDir, { withFileTypes: true });
  } catch (error) {
    if (error?.code === 'ENOENT') return { byId: new Map(), byInventoryId: new Map() };
    throw error;
  }

  const byId = new Map();
  const byInventoryId = new Map();
  for (const entry of entries
    .filter((candidate) => candidate.isFile() && candidate.name.endsWith('.json'))
    .sort((left, right) => left.name.localeCompare(right.name))) {
    const packet = JSON.parse(await readFile(path.join(packetsDir, entry.name), 'utf8'));
    const fileId = entry.name.slice(0, -'.json'.length);
    if (packet.id !== fileId) {
      throw new Error(`${entry.name} packet id must match its filename`);
    }
    byId.set(packet.id, packet);
    const matches = byInventoryId.get(packet.inventoryId) ?? [];
    matches.push(packet);
    byInventoryId.set(packet.inventoryId, matches);
  }
  return { byId, byInventoryId };
}

export async function selectPreparationGuides(onlyIds, {
  packetsDir = PACKETS_DIR,
  inventoryPath = null,
  inventoryPaths = INVENTORY_PATHS,
  manifestPath = MANIFEST_PATH,
  mappingsDir = OUTPUT_DIR,
  overlapsDir = OVERLAPS_DIR,
  payloadDir = path.dirname(manifestPath),
} = {}) {
  const requestedIds = onlyIds == null ? null : (Array.isArray(onlyIds) ? onlyIds : [...onlyIds]);
  const legacyById = new Map(GUIDES.map((guide) => [guide.id, guide]));
  let inventory = null;
  let catalogEntries = null;
  let packetIndex = null;
  const parentSourceProofs = new Map();
  const selected = [];
  const selectedIds = new Set();
  const select = (guide) => {
    if (selectedIds.has(guide.id)) throw new Error(`Duplicate selected packet or guide id: ${guide.id}`);
    selectedIds.add(guide.id);
    selected.push(guide);
  };

  const loadPackets = async () => {
    packetIndex ??= await indexFrozenPackets(packetsDir);
    return packetIndex;
  };
  const loadInventories = async () => {
    if (inventory == null) {
      const selectedPaths = inventoryPath == null ? inventoryPaths : [inventoryPath];
      const inventories = await Promise.all(selectedPaths.map(async (candidatePath) => (
        JSON.parse(await readFile(candidatePath, 'utf8'))
      )));
      inventory = inventories.flat();
      const inventoryIds = new Set();
      for (const record of inventory) {
        for (const sourceId of [record.id, ...(record.childSources ?? []).map((child) => child.id)]) {
          if (inventoryIds.has(sourceId)) {
            throw new Error(`Inventory id ${sourceId} exists in multiple maintained inventories`);
          }
          inventoryIds.add(sourceId);
        }
      }
      const childRecords = inventory.filter((record) => record.parentSource != null);
      if (childRecords.length > 0) {
        const packets = await loadPackets();
        const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
        catalogEntries = Array.isArray(manifest?.lists) ? manifest.lists : [];
        for (const record of childRecords) {
          validateParentSourceBinding(record.parentSource, record.id);
          const parentId = record.parentSource.id;
          const parents = inventory.filter((candidate) => candidate.id === parentId);
          const entries = catalogEntries.filter((candidate) => candidate.id === parentId);
          const parentPacket = packets.byId.get(parentId);
          const childPacket = packets.byId.get(record.id);
          if (parents.length !== 1 || entries.length !== 1 || !parentPacket || !childPacket
            || entries[0].out !== parentPacket.proposedManifest?.out
            || entries[0].out !== `${parentId.replaceAll('-', '_')}.json`) {
            throw new Error(`${record.id} parent source proof requires one published parent and both frozen packets`);
          }
          const [parentMapping, parentReport, parentPayload] = await Promise.all([
            readFile(path.join(mappingsDir, `${parentId}.json`), 'utf8'),
            readFile(path.join(overlapsDir, `${parentId}.json`), 'utf8'),
            readFile(path.join(payloadDir, entries[0].out), 'utf8'),
          ].map(async (promise) => JSON.parse(await promise)));
          parentSourceProofs.set(record.id, {
            childPacket,
            parentPacket,
            parentMapping,
            parentReport,
            parentInventoryRecord: parents[0],
            parentCatalogEntry: entries[0],
            parentIssueIds: issueIdsFromValue(parentPayload).map(String),
          });
        }
      }
      for (const [index, records] of inventories.entries()) {
        if (path.resolve(selectedPaths[index]) === path.resolve(INVENTORY_PATHS[0])) {
          validateInventory(records);
        } else {
          validateInventoryState(records, { parentSourceProofs, allInventoryRecords: inventory });
        }
      }
    }
    return inventory;
  };

  if (requestedIds == null) {
    const records = await loadInventories();
    const registeredLegacyChildren = records.flatMap((record) => (
      (record.childSources ?? []).map((child) => child.id).filter((id) => legacyById.has(id))
    ));
    if (registeredLegacyChildren.length > 0) {
      throw new Error(`The legacy batch includes registered child sources: ${registeredLegacyChildren.join(', ')}; select guides with --only`);
    }
    return GUIDES;
  }
  const packets = await loadPackets();

  for (const id of requestedIds) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
      throw new Error(`Invalid guide or inventory id: ${id}`);
    }
    const matchingPackets = packets.byInventoryId.get(id) ?? [];
    const directPacket = packets.byId.get(id);
    if (matchingPackets.length > 1
      || (directPacket && matchingPackets.some((packet) => packet.id !== directPacket.id))) {
      throw new Error(`Inventory id ${id} has multiple frozen packets`);
    }
    const packet = directPacket ?? matchingPackets[0] ?? null;
    if (!packet) {
      const legacy = legacyById.get(id);
      const records = await loadInventories();
      if (records.some((record) => record.childSources?.some((child) => child.id === id))) {
        throw new Error(`${id} is a registered child source without a frozen packet`);
      }
      if (!legacy) throw new Error(`Unknown guide or inventory id: ${id}`);
      select(legacy);
      continue;
    }

    await loadInventories();
    const manifest = catalogEntries == null
      ? JSON.parse(await readFile(manifestPath, 'utf8'))
      : null;
    catalogEntries ??= Array.isArray(manifest?.lists) ? manifest.lists : [];
    const inventoryRecord = inventory.find((record) => record.id === packet.inventoryId);
    if (!inventoryRecord) {
      throw new Error(`${packet.id} names unknown inventory id ${packet.inventoryId}`);
    }
    const containedChildMappings = [];
    if (inventoryRecord.id === packet.id && packet.sourceSection == null) {
      for (const childId of inventoryRecord.catalogIds ?? []) {
        const child = catalogEntries.find((entry) => entry.id === childId);
        if (childId === packet.id || child?.sourcePage !== packet.sourceUrl) continue;
        const mapping = await readExistingMapping(path.join(mappingsDir, `${childId}.json`));
        if (!mapping) throw new Error(`${packet.id} shares its source page with ${childId}, which has no mapping`);
        containedChildMappings.push(mapping);
      }
    }
    validateFrozenPacket(packet, {
      expectedId: packet.id,
      inventoryRecord,
      catalogEntries,
      containedChildMappings,
      parentSourceProof: parentSourceProofs.get(packet.id),
    });
    if (packet.parentSource != null) {
      validateParentSourceInventoryPeers(
        packet, inventory, inventoryRecord, parentSourceProofs.get(packet.id).parentInventoryRecord,
      );
    }
    select({
      ...packet,
      ...(packet.parentSource == null ? {} : { parentSourceProof: parentSourceProofs.get(packet.id) }),
      isFrozenPacket: true,
      approvedSourceCount: sourceOccurrenceCountFor(packet),
      sourceUnavailable: false,
    });
  }

  return selected;
}

export function buildPreparedGuideMapping(guide, seriesById) {
  const candidateMetadata = [];
  const sourcePositions = guide.isFrozenPacket
    ? sourcePositionsForPacket(guide)
    : guide.rows.map((_, index) => index + 1);
  const rows = guide.rows.map((sourceRow, index) => {
    const serviceRow = prepareServiceMappingRow(sourceRow, sourcePositions[index]);
    if (serviceRow) return serviceRow;
    const series = Object.values(SERIES).find((entry) =>
      entry.id === sourceRow.seriesId && entry.title === sourceRow.normalizedSeriesTitle);
    const body = sourceRow.seriesId == null ? null : seriesById.get(sourceRow.seriesId);
    const seriesItems = (Array.isArray(body?.items) ? body.items : []).filter((item) =>
      issueUrl(item.detailUrl));
    const matches = seriesItems.filter((item) => {
      if (sourceRow.candidateIssueId != null) return Number(item.id) === sourceRow.candidateIssueId;
      const metadataIssueNumber = sourceRow.metadataIssueNumber ?? sourceRow.issueNumber;
      if (metadataIssueNumber == null) return true;
      return String(item.issueNumber) === metadataIssueNumber;
    });
    const candidateSeriesTitle = apiSeriesTitle(body?.series_name);
    const candidateSeriesYear = apiSeriesYear(body?.series_name);
    const manualSeriesSelection = (
      normalizeTitle(candidateSeriesTitle) !== normalizeTitle(sourceRow.normalizedSeriesTitle)
    );
    const candidates = matches.map((item) => {
      const candidateSeriesId = item.seriesId ?? body?.series_id ?? null;
      return {
        id: item.id,
        title: candidateSeriesTitle,
        issueTitle: item.title,
        seriesTitle: candidateSeriesTitle,
        apiSeriesName: body.series_name,
        seriesId: candidateSeriesId,
        issueNumber: String(item.issueNumber),
        seriesYear: candidateSeriesYear,
        manualSeriesSelection,
        manualSeriesSelectionApproved: (
          manualSeriesSelection && sourceRow.manualSeriesSelectionApproved === true
        ),
        detailUrl: item.detailUrl,
        onSaleDate: item.onSaleDate,
      };
    });
    candidateMetadata.push(...candidates);

    return {
      sourcePosition: sourcePositions[index],
      sourceIssueReference: sourceRow.sourceIssueReference,
      sourceRangeReference: sourceRow.sourceRangeReference,
      ...(sourceRow.sourceGroup == null ? {} : { sourceGroup: sourceRow.sourceGroup }),
      normalizedSeriesTitle: sourceRow.normalizedSeriesTitle,
      seriesYear: sourceRow.seriesYear,
      issueNumber: sourceRow.issueNumber,
      ...(sourceRow.metadataIssueNumber == null
        ? {}
        : { metadataIssueNumber: sourceRow.metadataIssueNumber }),
      seriesId: sourceRow.seriesId,
      candidateIssueId: sourceRow.candidateIssueId,
      manualSeriesSelectionApproved: sourceRow.manualSeriesSelectionApproved,
      ...(sourceRow.selectionNote == null ? {} : { selectionNote: sourceRow.selectionNote }),
      resolutionStatus: matches.length === 0 ? 'unmatched' : (matches.length > 1 ? 'ambiguous' : null),
      candidateIssueIds: candidates.map((candidate) => candidate.id),
      selectedIssueId: null,
      marvelIssueUrl: matches.length === 1 ? matches[0].detailUrl : null,
      resolvedIssueTitle: matches.length === 1 ? resolvedIssueTitle(matches[0], sourceRow) : null,
      note: `${reviewedSeriesNote(series ?? {
        id: sourceRow.seriesId,
        title: sourceRow.normalizedSeriesTitle,
      }, body?.series_name ?? 'metadata unavailable')}${sourceRow.selectionNote ? ` ${sourceRow.selectionNote}` : ''}`,
    };
  });

  const manifestProposal = guide.isFrozenPacket
    ? guide.proposedManifest
    : (MANIFEST_PROPOSALS[guide.id] ?? null);
  const coverRow = manifestProposal?.coverPosition
    ? rows[manifestProposal.coverPosition - 1]
    : null;
  const proposedManifest = guide.isFrozenPacket ? { ...manifestProposal } : (manifestProposal ? {
    id: guide.id,
    name: manifestProposal.name,
    description: manifestProposal.description,
    type: 'event',
    depth: 'complete',
    beginner: false,
    group: null,
    groupName: null,
    variant: null,
    sourceFile: `${guide.id}.md`,
    sourcePage: guide.sourceUrl,
    ...(guide.sourceSection ? { sourceSection: guide.sourceSection } : {}),
    sourceOrigin: "Compiled for this project from Comic Book Herald's guide",
    sourceLicense: null,
    out: `${guide.id.replaceAll('-', '_')}.json`,
    characters: manifestProposal.characters,
    keywords: manifestProposal.keywords,
    expect: rows.length,
    timeline: guide.proposedTimeline,
    coverIssueId: coverRow?.candidateIssueIds?.length === 1 ? coverRow.candidateIssueIds[0] : null,
    coverSourcePosition: manifestProposal.coverPosition,
    coverSourceReference: coverRow?.sourceIssueReference ?? null,
  } : {
    type: 'event',
    depth: 'complete',
    beginner: false,
    group: null,
    variant: null,
    timeline: guide.proposedTimeline,
    coverSourceReference: guide.proposedCoverReference,
  });

  return {
    id: guide.id,
    inventoryId: guide.inventoryId ?? guide.id,
    ...(guide.packetDigest ? { packetDigest: guide.packetDigest } : {}),
    sourceUrl: guide.sourceUrl,
    ...(guide.sourceSection ? { sourceSection: guide.sourceSection } : {}),
    ...(guide.parentSource ? { parentSource: guide.parentSource } : {}),
    sourceRetrievedAt: guide.sourceRetrievedAt ?? RETRIEVED_AT,
    ...(Object.hasOwn(guide, 'sourceContentSha256')
      ? { sourceContentSha256: guide.sourceContentSha256 }
      : {}),
    ...(Object.hasOwn(guide, 'sourceExpansion')
      ? { sourceExpansion: guide.sourceExpansion }
      : {}),
    // Approval compares these with the packet's for every resolution kind, not only service ones.
    ...(Object.hasOwn(guide, 'sourceGapResolutions')
      ? { sourceGapResolutions: guide.sourceGapResolutions }
      : {}),
    sourceRetrievalStatus: guide.sourceUnavailable ? guide.sourceError : 'retrieved',
    approvedSourceCount: guide.sourceUnavailable
      ? null
      : (guide.approvedSourceCount ?? rows.length),
    excludedSourceReferences: guide.excludedSourceReferences ?? [],
    ...(guide.sourceOccurrenceCount == null
      ? {}
      : {
        sourceOccurrenceCount: guide.sourceOccurrenceCount,
        repeatedSourceReferences: guide.repeatedSourceReferences,
        excludedSourceRows: guide.excludedSourceRows,
        ...(guide.sourceGaps == null ? {} : { sourceGaps: guide.sourceGaps }),
      }),
    reviewStatus: guide.sourceUnavailable ? 'blocked-source-unavailable' : 'pending-independent-review',
    proposedManifest,
    candidateMetadata,
    rows,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const forceApproved = args.includes('--force-approved');
  const refreshApproved = args.includes('--refresh-approved');
  if (forceApproved && refreshApproved) {
    throw new Error('Use either --force-approved or --refresh-approved, not both');
  }
  const onlyArgs = args.filter((arg) => arg.startsWith('--only='));
  if (onlyArgs.length > 1) throw new Error('Use --only once with a comma-separated guide or inventory id list');
  const onlyIds = onlyArgs.length === 0
    ? null
    : onlyArgs[0].slice('--only='.length).split(',').map((id) => id.trim()).filter(Boolean);
  if (onlyIds?.length === 0) throw new Error('--only must name at least one guide or inventory id');
  if (onlyIds && new Set(onlyIds).size !== onlyIds.length) {
    throw new Error('--only contains a duplicate guide or inventory id');
  }
  const guides = await selectPreparationGuides(onlyIds);
  const { getJson } = createJsonFetcher();
  const getSeriesPage = async (url) => {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await getJson(url);
      } catch (error) {
        if (error?.status != null || attempt >= 2) throw error;
        await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
      }
    }
  };
  const seriesIds = [...new Set(guides
    .flatMap((guide) => guide.rows)
    .map((row) => row.seriesId)
    .filter(Number.isInteger))];
  const seriesById = new Map();

  for (const seriesId of seriesIds) {
    const items = [];
    let firstPage = null;
    for (let offset = 0; ; offset += 200) {
      let body;
      try {
        body = await getSeriesPage(`${API}/series/${seriesId}/issues?limit=200&offset=${offset}`);
      } catch (error) {
        throw new Error(`Series ${seriesId} offset ${offset}: ${error.message}`, { cause: error });
      }
      firstPage ??= body;
      const page = Array.isArray(body?.items) ? body.items : [];
      items.push(...page);
      if (!body?.has_next || page.length === 0) break;
      if (items.length > 2000) throw new Error(`Series ${seriesId} paging did not terminate`);
    }
    seriesById.set(seriesId, { ...firstPage, items, has_next: false });
  }

  await mkdir(OUTPUT_DIR, { recursive: true });
  const summaries = [];

  for (const guide of guides) {
    const outputPath = path.join(OUTPUT_DIR, `${guide.id}.json`);
    const existingMapping = await readExistingMapping(outputPath);
    if (shouldPreserveApprovedMapping(existingMapping, { forceApproved, refreshApproved })) {
      summaries.push({
        id: guide.id,
        rows: existingMapping.rows.length,
        unmatched: 0,
        ambiguous: 0,
        skipped: true,
      });
      continue;
    }
    const mapping = buildPreparedGuideMapping(guide, seriesById);
    const { rows } = mapping;
    const hasResolutionBlocker = (
      guide.sourceUnavailable
      || rows.some((row) => row.resolutionStatus === 'unmatched' || row.resolutionStatus === 'ambiguous')
    );
    const preparedMapping = hasResolutionBlocker
      ? mapping
      : await resolveMapping(mapping);
    const digestedMapping = guide.packetDigest
      ? { ...preparedMapping, mappingDigest: mappingDigestFor(preparedMapping) }
      : preparedMapping;
    if (guide.parentSource && !hasResolutionBlocker) {
      assertParentSourceMapping(guide, digestedMapping, guide.parentSourceProof);
    }
    let outputMapping = digestedMapping;
    if (existingMapping?.reviewStatus === 'approved' && refreshApproved) {
      if (hasResolutionBlocker) {
        throw new Error(`${guide.id} cannot preserve approval because its refreshed mapping is blocked`);
      }
      const existingIds = existingMapping.rows.map((row) => String(mappedTrackingId(row)));
      const refreshedIds = digestedMapping.rows.map((row) => String(mappedTrackingId(row)));
      if (existingIds.join('|') !== refreshedIds.join('|')) {
        throw new Error(`${guide.id} cannot preserve approval because its issue sequence changed`);
      }
      if (JSON.stringify(existingMapping.approvedManifest) !== JSON.stringify(digestedMapping.proposedManifest)) {
        throw new Error(`${guide.id} cannot preserve approval because its manifest fields changed`);
      }
      if ([...existingMapping.rows, ...digestedMapping.rows].some((row) => Object.hasOwn(row, 'serviceIdentity'))
        && digestedMapping.mappingDigest !== existingMapping.mappingDigest) {
        throw new Error(`${guide.id} cannot preserve approval because its service mapping evidence changed`);
      }
      outputMapping = {
        ...digestedMapping,
        reviewStatus: 'approved',
        packetReview: existingMapping.packetReview,
        approvedManifest: existingMapping.approvedManifest,
        ...(existingMapping.relationshipReview
          ? { relationshipReview: existingMapping.relationshipReview }
          : {}),
      };
      if (!guide.packetDigest) delete outputMapping.proposedManifest;
    }
    const json = JSON.stringify(outputMapping, null, 2)
      .replace(/\u2013/g, '\\u2013').replace(/\u2014/g, '\\u2014');
    await writeFile(outputPath, `${json}\n`, 'utf8');
    summaries.push({
      id: guide.id,
      rows: rows.length,
      unmatched: rows.filter((row) => row.resolutionStatus === 'unmatched').length,
      ambiguous: rows.filter((row) => row.resolutionStatus === 'ambiguous').length,
    });
  }

  for (const summary of summaries) {
    if (summary.skipped) {
      console.log(`${summary.id}: approved mapping preserved`);
    } else {
      console.log(`${summary.id}: ${summary.rows} rows, ${summary.unmatched} unmatched, ${summary.ambiguous} ambiguous`);
    }
  }
}

const thisFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(thisFile)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
