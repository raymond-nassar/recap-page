import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { currentDescriptionLayers, descriptionRevisions } from '../../scripts/lib/description-revisions.mjs';

// Civil War: The Avengers Side (#1627) kept the first 16 of the 83 issues published at main
// 6760ffc9 and handed the rest to the timeline storylines, so reviews approved before the trim
// replay against the 83 as they were published.
const trim = {
  id: 'civil-war-avengers',
  priorCommit: '6760ffc90026b05d3667e25615910e84e6bdcdec',
  priorIdsSha256: '11e3c920816160dec57397adbdf61e8ebbfa9539abc63a65fc0ef5e499001897',
  trimmedIdsSha256: '3993daddeed0cf652d675ced1163737339bd921eb345ae10520d75660ff91241',
};
const root = fileURLToPath(new URL('../..', import.meta.url));
const digest = (ids) => createHash('sha256').update(JSON.stringify(ids)).digest('hex');
let prior;

export function beforeAvengersSideTrimIssueIds(ids) {
  const current = ids.map(String);
  const currentSha256 = digest(current);
  if (currentSha256 === trim.priorIdsSha256) return current;
  assert.equal(currentSha256, trim.trimmedIdsSha256,
    'Avengers Side history accepts only the captured prior vector or the exact trim');
  if (!prior) {
    prior = JSON.parse(execFileSync('git', ['show', `${trim.priorCommit}:src/data/civil_war_avengers.json`], {
      cwd: root, encoding: 'utf8', maxBuffer: 32 << 20,
    })).items.map(({ issueId }) => String(issueId));
    assert.equal(digest(prior), trim.priorIdsSha256);
    assert.deepEqual(prior.slice(0, current.length), current);
  }
  return [...prior];
}

export const avengersSideTrimId = trim.id;

const entryFields = ['name', 'description', 'variant', 'characters', 'keywords', 'expect'];
const catalogFields = [...entryFields.filter((key) => key !== 'expect'),
  'writers', 'count', 'collections', 'updatedAt'];
const trimmed = {
  entrySha256: '923f51793387b106f47fd0cfe21d9ccee96050892cad3a393c66f517c247384a',
  catalogSha256: '52b9eb93e501222e97b7a8a34c8e67bfff15cad0af5f923e69d7d442dcc05e5e',
  payloadSha256: '7cff76d9203191c1c2b85203498465d3221008f8512c22be529b920f9a709fa3',
};
const fieldsDigest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const pick = (value, keys) => Object.fromEntries(keys.filter((key) => Object.hasOwn(value, key))
  .map((key) => [key, value[key]]));
const show = (file) => execFileSync('git', ['show', `${trim.priorCommit}:${file}`], {
  cwd: root, encoding: 'utf8', maxBuffer: 64 << 20,
}).replace(/\r\n/g, '\n');
let priorRecords;
function records() {
  if (!priorRecords) {
    const find = (file) => JSON.parse(show(file)).lists.find(({ id }) => id === trim.id);
    priorRecords = {
      entry: find('src/data/curated-lists.json'),
      catalog: find('src/data/catalog.json'),
      text: show('src/data/civil_war_avengers.json'),
    };
  }
  return priorRecords;
}

// Restores only the fields the trim changed, so anything an older approval has already set aside
// stays as the caller left it, including copy the description revisions have already undone.
function restore(entry, keys, recordedSha256, prior) {
  const current = JSON.stringify(pick(entry, keys));
  if ([prior, descriptionRevisions.undoEntry(prior)]
    .some((candidate) => JSON.stringify(pick(candidate, keys)) === current)) return entry;
  assert.equal(fieldsDigest(pick(entry, keys)), recordedSha256,
    'Avengers Side history accepts only the captured prior fields or the exact trim');
  return { ...entry, ...pick(prior, keys) };
}

export function beforeAvengersSideTrimEntry(entry) {
  entry = currentDescriptionLayers.undoEntry(entry);
  return entry.id === trim.id ? restore(entry, entryFields, trimmed.entrySha256, records().entry) : entry;
}

export function beforeAvengersSideTrimCatalogEntry(entry) {
  entry = currentDescriptionLayers.undoEntry(entry);
  return entry.id === trim.id ? restore(entry, catalogFields, trimmed.catalogSha256, records().catalog) : entry;
}

export function beforeAvengersSideTrimOrders(orders) {
  return orders.map((order) => (order.id ?? order.orderId) === trim.id
    ? { ...order, issueIds: beforeAvengersSideTrimIssueIds(order.issueIds).map((id) =>
      typeof order.issueIds[0] === 'number' ? Number(id) : id) } : order);
}

export function beforeAvengersSideTrimPayloadText(file, text) {
  if (file.replace(/\\/g, '/').split('/').pop() !== 'civil_war_avengers.json') return text;
  text = currentDescriptionLayers.undoPayloadText(file, text);
  const { text: priorText } = records();
  if (text.replace(/\r\n/g, '\n') === priorText) return text;
  assert.equal(fieldsDigest(JSON.parse(text)), trimmed.payloadSha256,
    'Avengers Side payload differs from both exact captured publications');
  return priorText;
}
