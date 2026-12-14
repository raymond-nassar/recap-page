import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Marvel Graphic Novel (1982) #27 joined four lists on 2026-12-14 as Marvel Comics app viewer
// 36975, after every relationship review those lists' peers recorded. Earlier approvals describe
// the lists as published at main feb7cf5a, so a replay maps only the exact approved change back.
const root = fileURLToPath(new URL('../..', import.meta.url));
const baseline = 'feb7cf5af67b9ff0ec5c790b171988d21350c515';
export const emperorDoomIssueId = -8000000000036975;
const changes = new Map([
  ['doctor-doom-primer', { insertAt: 33 }],
  ['the-55-best-marvel-comics-of-the-1980s', { insertAt: 97 }],
  ['moon-knight-reading-order', { insertAt: 94 }],
  ['namor-sub-mariner-reading-order', { replaceAt: 365, from: -1704765415 }],
]);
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

// Only the published vector or the exact approved change maps back; anything else is left for
// the assertion that judges it.
export function beforeEmperorDoomIssueIds(id, ids) {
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

export function beforeEmperorDoomManifestEntry(entry) {
  const change = changes.get(entry.id);
  if (!change || !Object.hasOwn(change, 'insertAt') || entry.expect == null) return entry;
  const before = priorEntry(entry.id).expect;
  assert.ok([before, before + 1].includes(entry.expect), `${entry.id}: expect is not the approved count`);
  return entry.expect === before ? entry : { ...entry, expect: before };
}

export function beforeEmperorDoomManifest(manifest) {
  return { ...manifest, lists: manifest.lists.map(beforeEmperorDoomManifestEntry) };
}

const MOVED = ['count', 'placeholderCount', 'ownerConfirmedIdentityCount', 'updatedAt'];
export function beforeEmperorDoomCatalogEntry(entry) {
  if (!changes.has(entry.id)) return entry;
  const prior = priorCard(entry.id);
  const restored = { ...entry };
  for (const key of MOVED) {
    if (Object.hasOwn(prior, key)) restored[key] = prior[key];
    else delete restored[key];
  }
  assert.ok([prior.count, afterIds(entry.id).length].includes(entry.count),
    `${entry.id}: card count is not the approved Emperor Doom change`);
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
      return original(relative);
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
