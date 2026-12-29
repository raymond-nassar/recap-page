import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withoutCharacterPages } from './character-pages-history.mjs';

// On 2026-12-29 the owner extended four Modern Timeline stops with comics from Comic Book Herald's
// 20 Essential Marvel Comics Since Secret Wars article and credited that article on the lists it
// recommends. Every review that pins the library saw these lists as main published them at
// BASE_COMMIT, so a replay maps back exactly the approved additions, their counts, the second-source
// link, the rewritten One World Under Doom description and the article credit, and nothing else.
const BASE_COMMIT = 'd5346c328ed5e676d2458c147bd7752016be51a6';
export const CBH_20_ARTICLE = 'https://www.comicbookherald.com/20-essential-marvel-comics-since-secret-wars-fast-track-2016-2026/';
const range = (first, last) => Array.from({ length: last - first + 1 }, (_, i) => first + i);
// Each extension as [after this published comic, the comics read next], in reading order.
const EXTENSIONS = new Map([
  ['thor-before-war-of-the-realms', [[55792, [...range(55793, 55803), ...range(61012, 61018),
    64931, 65086, 65293, 65917, 66288, 66546, 66851]]]],
  ['blade-and-moon-knight-before-blood-hunt', [[99643, [...range(93848, 93854), ...range(93856, 93859)]],
    [101175, [...range(101504, 101509), ...range(105624, 105629)]]]],
  ['doctor-doom-before-one-world-under-doom', [[98730, range(98731, 98735)],
    [110798, [...range(110799, 110804), 110807, 115133, 115134, 119392, 119393]]]],
  // Vengeance of the Moon Knight #8 and #9 come first, so they follow no published comic.
  ['moon-knight-fist-of-khonshu', [[null, [113023, 113024]], [115543, [...range(115544, 115548), ...range(128920, 128922)]]]],
]);
export const cbh20ExtendedIds = Object.freeze([...EXTENSIONS.keys()]);

const root = fileURLToPath(new URL('../..', import.meta.url));
const show = (file) => execFileSync('git', ['show', `${BASE_COMMIT}:${file}`], {
  cwd: root, encoding: 'utf8', maxBuffer: 64 << 20,
}).replace(/\r\n/g, '\n');
let baseline;
function base() {
  baseline ??= (() => {
    const manifest = new Map(JSON.parse(show('src/data/curated-lists.json')).lists.map((entry) => [entry.id, entry]));
    const catalog = new Map(JSON.parse(show('src/data/catalog.json')).lists.map((entry) => [entry.id, entry]));
    const vectors = new Map([...EXTENSIONS.keys()].map((id) => [id,
      JSON.parse(show(`src/data/${manifest.get(id).out}`)).items.map(({ issueId }) => issueId)]));
    return { manifest, catalog, vectors };
  })();
  return baseline;
}

function extended(id) {
  const after = [];
  const inserts = new Map(EXTENSIONS.get(id));
  after.push(...(inserts.get(null) ?? []));
  for (const issueId of base().vectors.get(id)) {
    after.push(issueId, ...(inserts.get(issueId) ?? []));
  }
  return after;
}

// The four payloads exactly as BASE_COMMIT published them, for replays that rebuild the library.
export function cbh20PublishedPayloads() {
  return [...EXTENSIONS.keys()].map((id) => {
    const file = base().manifest.get(id).out;
    return [file, show(`src/data/${file}`)];
  });
}

// Reports renewed after Emperor Doom but before this change read the live library with only this
// change undone: the four payloads and their manifest entries as BASE_COMMIT published them.
let priorLibrary;
export function beforeCbh20LibraryOptions() {
  if (!priorLibrary) {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'cbh-20-history-'));
    process.once('exit', () => rmSync(dir, { recursive: true, force: true }));
    const data = path.join(root, 'src', 'data');
    for (const name of readdirSync(data)) {
      if (name.endsWith('.json')) copyFileSync(path.join(data, name), path.join(dir, name));
    }
    for (const [file, text] of cbh20PublishedPayloads()) writeFileSync(path.join(dir, path.basename(file)), text);
    const manifest = beforeCbh20Manifest(JSON.parse(readFileSync(path.join(data, 'curated-lists.json'), 'utf8')));
    priorLibrary = { manifest, payloadDir: dir };
  }
  return priorLibrary;
}

const same = (left, right) => JSON.stringify(left.map(String)) === JSON.stringify(right.map(String));

// Only the published vector or the exact approved extension maps back.
export function beforeCbh20IssueIds(id, ids) {
  if (!EXTENSIONS.has(id)) return ids;
  const before = base().vectors.get(id);
  assert.ok(same(ids, before) || same(ids, extended(id)),
    `${id}: issue vector is neither the published one nor the approved 20 essentials extension`);
  return typeof ids[0] === 'string' ? before.map(String) : [...before];
}

export function beforeCbh20Orders(orders) {
  return orders.map((order) => {
    const id = order.id ?? order.orderId;
    if (!EXTENSIONS.has(id)) return order;
    const issueIds = beforeCbh20IssueIds(id, order.issueIds);
    return { ...order, issueIds };
  });
}

// The extension moves the expected count, adds the article as the second source and, for One World
// Under Doom alone, rewrites the description that named four issues.
const MANIFEST_MOVED = ['expect', 'picksSource', 'description'];
export function beforeCbh20ManifestEntry(entry) {
  if (!EXTENSIONS.has(entry.id)) return entry;
  const prior = base().manifest.get(entry.id);
  if (entry.expect === prior.expect && !Object.hasOwn(entry, 'picksSource')) return entry;
  assert.equal(entry.expect, extended(entry.id).length, `${entry.id}: expect is not the approved count`);
  assert.equal(entry.picksSource, CBH_20_ARTICLE, `${entry.id}: second source is not the article`);
  const restored = { ...entry };
  for (const key of MANIFEST_MOVED) {
    if (Object.hasOwn(prior, key)) restored[key] = prior[key];
    else delete restored[key];
  }
  if (entry.id !== 'doctor-doom-before-one-world-under-doom') {
    assert.equal(entry.description, prior.description, `${entry.id}: only the Doom description was rewritten`);
  }
  return Object.fromEntries(Object.keys(entry).filter((key) => Object.hasOwn(restored, key))
    .map((key) => [key, restored[key]]));
}

export function beforeCbh20Manifest(manifest) {
  return { ...manifest, lists: manifest.lists.map(beforeCbh20ManifestEntry) };
}

// The credit is editorial discovery, so any card the article credits loses exactly that credit.
export function withoutCbh20Credit(entry) {
  if (!Array.isArray(entry.recommendedBy) || !entry.recommendedBy.some(({ url }) => url === CBH_20_ARTICLE)) {
    return entry;
  }
  const recommendedBy = entry.recommendedBy.filter(({ url }) => url !== CBH_20_ARTICLE);
  const restored = { ...entry, recommendedBy };
  if (!recommendedBy.length) delete restored.recommendedBy;
  return restored;
}

const CARD_MOVED = ['count', 'updatedAt', 'picksSource', 'description', 'writers'];
export function beforeCbh20CatalogEntry(later) {
  const entry = withoutCbh20Credit(withoutCharacterPages(later));
  if (!EXTENSIONS.has(entry.id)) return entry;
  const prior = base().catalog.get(entry.id);
  if (entry.count === prior.count && !Object.hasOwn(entry, 'picksSource')) return entry;
  assert.equal(entry.count, extended(entry.id).length, `${entry.id}: card count is not the approved extension`);
  const restored = { ...entry };
  for (const key of CARD_MOVED) {
    if (Object.hasOwn(prior, key)) restored[key] = prior[key];
    else delete restored[key];
  }
  return restored;
}
