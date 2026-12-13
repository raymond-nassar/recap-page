import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const baseline = 'a75bad94eca054c584980ab40633f7077462444f';
const corrections = new Map([
  ['emma-frost-reading-order', { index: 778, from: -161133952, file: 'emma_frost_reading_order.json' }],
  ['hope-summers-reading-order', { index: 237, from: -447689596, file: 'hope_summers_reading_order.json' }],
]);
const originals = new Map();
function original(file) {
  if (!originals.has(file)) {
    originals.set(file, execFileSync('git', ['show', `${baseline}:${file}`], {
      cwd: root, encoding: 'utf8', maxBuffer: 32 << 20,
    }));
  }
  return originals.get(file);
}

// Earlier approvals describe these placeholders, not the owner's later standard-edition selection.
export function beforeGalaIssueIds(id, ids) {
  const correction = corrections.get(id);
  if (!correction) return ids;
  const before = ids.map(String);
  assert.ok([String(correction.from), '115803'].includes(before[correction.index]));
  before[correction.index] = String(correction.from);
  assert.deepEqual(before, JSON.parse(original(`src/data/${correction.file}`))
    .items.map(({ issueId }) => String(issueId)));
  return before;
}

export const galaPlaceholderResolutions = [...corrections.keys()];

export function beforeGalaOrders(orders) {
  return orders.map((order) => {
    const id = order.id ?? order.orderId;
    if (!corrections.has(id)) return order;
    const ids = beforeGalaIssueIds(id, order.issueIds);
    return { ...order, issueIds: typeof order.issueIds[0] === 'number' ? ids.map(Number) : ids };
  });
}

export function beforeGalaPayloadText(file, text) {
  const base = path.basename(file instanceof URL ? fileURLToPath(file) : file);
  for (const correction of corrections.values()) {
    if (base === correction.file) return beforeGalaText(`src/data/${base}`, text);
  }
  return text;
}

export function beforeGalaCatalogEntry(entry) {
  const correction = corrections.get(entry.id);
  if (!correction) return entry;
  const prior = JSON.parse(original('src/data/catalog.json')).lists.find(({ id }) => id === entry.id);
  assert.ok([prior.placeholderCount, prior.placeholderCount - 1].includes(entry.placeholderCount));
  return { ...entry, placeholderCount: prior.placeholderCount, updatedAt: prior.updatedAt };
}

export function beforeGalaText(file, text) {
  const absolute = file instanceof URL ? fileURLToPath(file) : path.resolve(root, file);
  const relative = path.relative(root, absolute).split(path.sep).join('/');
  for (const [id, correction] of corrections) {
    if (relative === `src/data/${correction.file}`) {
      beforeGalaIssueIds(id, JSON.parse(text).items.map(({ issueId }) => issueId));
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
    return `${JSON.stringify({ ...value, lists: value.lists.map(beforeGalaCatalogEntry) }, null, 2)}\n`;
  }
  return text;
}

export async function readBeforeGala(file) {
  return beforeGalaText(file, await readFile(file, 'utf8'));
}
