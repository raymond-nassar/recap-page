import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  beforeCbh20CatalogEntry, beforeCbh20IssueIds, beforeCbh20ManifestEntry, cbh20PublishedPayloads,
} from './cbh-20-essentials-history.mjs';

// Marvel Graphic Novel (1982) #27 joined four lists on 2026-12-14 as Marvel Comics app viewer
// 36975, after every relationship review those lists' peers recorded. Earlier approvals describe
// the lists as published at main feb7cf5a, so a replay maps only the exact approved change back.
const root = fileURLToPath(new URL('../..', import.meta.url));
const baseline = 'feb7cf5af67b9ff0ec5c790b171988d21350c515';
export const emperorDoomIssueId = -8000000000036975;
// Each card's published empty-record and placeholder counts are pinned so the census can import
// without Git history; the replay checks them against the baseline card when it reads it. A new
// group is a collection the comic added to its card.
const changes = new Map([
  ['doctor-doom-primer', { insertAt: 33, emptyRecords: 0, placeholders: 0, newGroups: 1 }],
  ['the-55-best-marvel-comics-of-the-1980s', { insertAt: 97, emptyRecords: 0, placeholders: 0, newGroups: 1 }],
  ['moon-knight-reading-order', { insertAt: 94, emptyRecords: 8, placeholders: 0, newGroups: 1 }],
  ['namor-sub-mariner-reading-order', {
    replaceAt: 365, from: -1704765415, emptyRecords: 3, placeholders: 8, newGroups: 0,
  }],
]);
// LF SHA-256 of each file's approved bytes after the change, as reviews 167f203f approved them.
// A file absent here, such as a CBH checklist before its rebuild, maps back only from its
// published bytes, so no unreviewed edit can disappear into the replay.
const APPROVED = new Map([
  ['src/data/orders/doctor-doom-primer.md', '698c5468ff6108dfea0d8c09ef07b3c4ad1e56faf399f9a7c06e49059a0f8987'],
  ['scripts/data/cbh-packets/the-55-best-marvel-comics-of-the-1980s.json', 'd61893edf370f6d4a476d0f78e0ecdf683a5c90f08a881000ab1274abc52e64f'],
  ['scripts/data/cbh-mappings/the-55-best-marvel-comics-of-the-1980s.json', '87d7757b854a54489de1470fd1ca68bbfb0f30011b409f312d01392a3ec37546'],
  ['scripts/data/cbh-overlaps/the-55-best-marvel-comics-of-the-1980s.json', '807a7351b7cb14784a862fa02075d9653565d771f23d86ba1fbf2a59b5e6f4d1'],
  ['scripts/data/cbh-packets/moon-knight-reading-order.json', '1b4ce90256724c6a86ad452e2a23ba1ff1510d2a8169dce91de7ffbcd3aa2848'],
  ['scripts/data/cbh-mappings/moon-knight-reading-order.json', '342c170c88488ea67c4426936fdca970ea08ea515964bda14b249228ba0ef144'],
  ['scripts/data/cbh-overlaps/moon-knight-reading-order.json', '39511fdda11a89c8d4c79b36a22a8aaf768335b2e0824cbf3a06d15a9ad8477b'],
  ['scripts/data/cbh-packets/namor-sub-mariner-reading-order.json', '57a8f8a5de5b000944581494450759785a92492f9363cbc1de11feed536c1271'],
  ['scripts/data/cbh-mappings/namor-sub-mariner-reading-order.json', 'b76ca7374526f18b3880603effcc348113b2903938142be94a47fc890519d3f6'],
  ['scripts/data/cbh-overlaps/namor-sub-mariner-reading-order.json', '13d5835c60a4d6963590966cd89106cfa1bf6dd318dcee94ae79c9ed7fd56e41'],
  // The three rebuilt CBH checklists: Namor's gap-delta output, and what authoring the reviewed
  // Moon Knight and 1980s mappings writes, which their published corrections must also reproduce.
  ['src/data/orders/namor-sub-mariner-reading-order.md', '4911a95570f08d01c663c972a04da6aa6ccf15917a8204d19fd1ade8d75de089'],
  ['src/data/orders/moon-knight-reading-order.md', '7f28a92f7fa3bd7384309caed5d9b7e233627ae12de7370db7cf13956987f535'],
  ['src/data/orders/the-55-best-marvel-comics-of-the-1980s.md', 'a3d1d95e4e35ecfe193191eff039a46b7507c5fc751859b3f6ab85f09a95f0bd'],
]);
const lfSha256 = (text) => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');
const originals = new Map();
function original(file) {
  if (!originals.has(file)) {
    originals.set(file, execFileSync('git', ['show', `${baseline}:${file}`], {
      cwd: root, encoding: 'utf8', maxBuffer: 32 << 20,
    }).replace(/\r\n/g, '\n'));
  }
  return originals.get(file);
}
let manifestEntries;
let catalogCards;
const priorEntry = (id) => (manifestEntries ??= new Map(JSON.parse(original('src/data/curated-lists.json'))
  .lists.map((entry) => [entry.id, entry]))).get(id);
const priorCard = (id) => (catalogCards ??= new Map(JSON.parse(original('src/data/catalog.json'))
  .lists.map((entry) => [entry.id, entry]))).get(id);
const payloadFile = (id) => `src/data/${priorEntry(id).out}`;
const priorIds = (id) => JSON.parse(original(payloadFile(id))).items.map(({ issueId }) => issueId);

function publishedOrApproved(relative, text) {
  const current = lfSha256(text);
  assert.ok(current === lfSha256(original(relative)) || current === APPROVED.get(relative),
    `${relative}: neither the published bytes nor the approved Emperor Doom change`);
  return original(relative);
}

function afterIds(id) {
  const change = changes.get(id);
  const after = [...priorIds(id)];
  if (Object.hasOwn(change, 'insertAt')) {
    after.splice(change.insertAt, 0, emperorDoomIssueId);
  } else {
    assert.equal(after[change.replaceAt], change.from, `${id}: not the recorded placeholder`);
    after[change.replaceAt] = emperorDoomIssueId;
  }
  return after;
}

// The app holds no provider details for the comic, so each of the four slots is one empty record.
// Three are new rows and Namor's retires a placeholder. A list empty of such records before gains
// its first one, and still has both kinds of gap if its placeholders remain.
export const emperorDoomCensusDelta = (() => {
  let items = 0;
  let placeholders = 0;
  let emptyEntries = 0;
  let bothEntries = 0;
  for (const change of changes.values()) {
    const replaced = Object.hasOwn(change, 'replaceAt') ? 1 : 0;
    items += 1 - replaced;
    placeholders += replaced;
    if (change.emptyRecords === 0) {
      emptyEntries += 1;
      if (change.placeholders - replaced > 0) bothEntries += 1;
    }
  }
  return Object.freeze({ items, placeholders, emptyRecords: changes.size, emptyEntries, bothEntries });
})();

// Only the published vector or the exact approved change maps back; anything else is left for
// the assertion that judges it.
export function beforeEmperorDoomIssueIds(id, later) {
  // The 20 essentials extensions came after Emperor Doom, so they are undone first.
  const ids = beforeCbh20IssueIds(id, later);
  if (!changes.has(id)) return ids;
  const before = priorIds(id);
  const current = JSON.stringify(ids.map(String));
  assert.ok([before, afterIds(id)].some((vector) => JSON.stringify(vector.map(String)) === current),
    `${id}: issue vector is neither the published one nor the approved Emperor Doom change`);
  return typeof ids[0] === 'string' ? before.map(String) : [...before];
}

export function beforeEmperorDoomOrders(orders) {
  return orders.map((order) => {
    const id = order.id ?? order.orderId;
    if (!changes.has(id)) return order;
    return { ...order, issueIds: beforeEmperorDoomIssueIds(id, order.issueIds) };
  });
}

export function beforeEmperorDoomManifestEntry(later) {
  const entry = beforeCbh20ManifestEntry(later);
  const change = changes.get(entry.id);
  if (!change || !Object.hasOwn(change, 'insertAt') || entry.expect == null) return entry;
  const before = priorEntry(entry.id).expect;
  assert.ok([before, before + 1].includes(entry.expect), `${entry.id}: expect is not the approved count`);
  return entry.expect === before ? entry : { ...entry, expect: before };
}

export function beforeEmperorDoomManifest(manifest) {
  return { ...manifest, lists: manifest.lists.map(beforeEmperorDoomManifestEntry) };
}

const MOVED = ['count', 'placeholderCount', 'emptyRecordCount', 'collections', 'ownerConfirmedIdentityCount', 'updatedAt'];
export function beforeEmperorDoomCatalogEntry(later) {
  const entry = beforeCbh20CatalogEntry(later);
  if (!changes.has(entry.id)) return entry;
  const prior = priorCard(entry.id);
  const change = changes.get(entry.id);
  assert.deepEqual([prior.emptyRecordCount ?? 0, prior.placeholderCount ?? 0],
    [change.emptyRecords, change.placeholders], `${entry.id}: pinned published counts differ from the baseline card`);
  const restored = { ...entry };
  for (const key of MOVED) {
    if (Object.hasOwn(prior, key)) restored[key] = prior[key];
    else delete restored[key];
  }
  assert.ok([prior.count, afterIds(entry.id).length].includes(entry.count),
    `${entry.id}: card count is not the approved Emperor Doom change`);
  // Only Namor's slot was a placeholder; the other three insert a comic beside their gaps.
  const placeholders = changes.get(entry.id).replaceAt == null ? [prior.placeholderCount]
    : [prior.placeholderCount, prior.placeholderCount - 1];
  assert.ok(placeholders.includes(entry.placeholderCount),
    `${entry.id}: placeholder count is not the approved Emperor Doom change`);
  assert.ok([change.emptyRecords, change.emptyRecords + 1].includes(entry.emptyRecordCount ?? 0),
    `${entry.id}: empty record count is not the approved Emperor Doom change`);
  assert.ok([prior.collections, prior.collections + change.newGroups].includes(entry.collections),
    `${entry.id}: collection count is not the approved Emperor Doom change`);
  return restored;
}

export function beforeEmperorDoomText(file, text) {
  const absolute = file instanceof URL ? fileURLToPath(file) : path.resolve(root, file);
  const relative = path.relative(root, absolute).split(path.sep).join('/');
  for (const id of changes.keys()) {
    if (relative === payloadFile(id)) {
      beforeEmperorDoomIssueIds(id, JSON.parse(text).items.map(({ issueId }) => issueId));
      return original(relative);
    }
    if (relative === `src/data/orders/${id}.md`
      || ['cbh-packets', 'cbh-mappings', 'cbh-overlaps']
        .some((directory) => relative === `scripts/data/${directory}/${id}.json`)) {
      return publishedOrApproved(relative, text);
    }
  }
  if (relative === 'src/data/catalog.json') {
    const value = JSON.parse(text);
    return `${JSON.stringify({ ...value, lists: value.lists.map(beforeEmperorDoomCatalogEntry) }, null, 2)}\n`;
  }
  return text;
}

export async function readBeforeEmperorDoom(file) {
  return beforeEmperorDoomText(file, await readFile(file, 'utf8'));
}

// Reports built from the live library after this change, but approved before it, read the library
// with only this change undone: the manifest counts and the four payloads as published.
let priorLibrary;
export function beforeEmperorDoomLibraryOptions() {
  if (!priorLibrary) {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'emperor-doom-history-'));
    process.once('exit', () => rmSync(dir, { recursive: true, force: true }));
    const data = path.join(root, 'src', 'data');
    for (const name of readdirSync(data)) {
      if (name.endsWith('.json')) copyFileSync(path.join(data, name), path.join(dir, name));
    }
    for (const [file, text] of cbh20PublishedPayloads()) writeFileSync(path.join(dir, path.basename(file)), text);
    for (const id of changes.keys()) {
      const file = payloadFile(id);
      beforeEmperorDoomText(file, readFileSync(path.join(root, file), 'utf8'));
      writeFileSync(path.join(dir, path.basename(file)), original(file));
    }
    const manifest = beforeEmperorDoomManifest(JSON.parse(readFileSync(path.join(data, 'curated-lists.json'), 'utf8')));
    priorLibrary = { manifest, payloadDir: dir };
  }
  return priorLibrary;
}
