import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { READING_DEPTHS } from '../../src/js/lib/catalog.js';
import { digestCanonicalJson } from './cbh-inventory.mjs';

const REVISION_SHA256 = '69a8e396a34160febfb8223e12b15ce44188091d57d297be3a9845439410d8f6';

export function createDepthRevisions(value) {
  assert.ok(value && typeof value === 'object' && !Array.isArray(value), 'Depth revision must be an object.');
  const { sha256, ...record } = value;
  assert.equal(digestCanonicalJson(record), sha256, 'Depth revision digest changed.');
  assert.deepEqual(Object.keys(record).sort(), ['entries', 'issue', 'schemaVersion']);
  assert.equal(record.schemaVersion, 1);
  assert.ok(Number.isInteger(record.issue) && record.issue > 0, 'Depth revision needs an owning Issue.');
  assert.ok(Array.isArray(record.entries) && record.entries.length > 0, 'Depth revision needs entries.');
  const ids = new Set();
  const files = new Set();
  for (const entry of record.entries) {
    assert.deepEqual(Object.keys(entry).sort(), ['after', 'before', 'file', 'id', 'support']);
    assert.match(entry.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.match(entry.file, /^[a-z0-9_]+\.json$/, `${entry.id}: invalid file.`);
    assert.ok(!ids.has(entry.id), `${entry.id}: duplicate revision identity.`);
    assert.ok(!files.has(entry.file), `${entry.file}: duplicate revision file.`);
    ids.add(entry.id);
    files.add(entry.file);
    assert.ok(READING_DEPTHS.includes(entry.before) && READING_DEPTHS.includes(entry.after),
      `${entry.id}: invalid depth.`);
    assert.notEqual(entry.before, entry.after, `${entry.id}: depth revision changes nothing.`);
    assert.equal(typeof entry.support, 'string', `${entry.id}: revision support must be text.`);
    assert.ok(entry.support.length > 0 && entry.support === entry.support.trim() && !/[\r\n]/.test(entry.support),
      `${entry.id}: revision support is invalid.`);
  }
  assert.equal(sha256, REVISION_SHA256, 'Depth history must use the pinned revision.');

  const entries = Object.freeze(record.entries.map((entry) => Object.freeze({ ...entry })));
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const byFile = new Map(entries.map((entry) => [entry.file, entry]));

  function undoEntry(entry) {
    const filesOnEntry = ['out', 'file'].filter((key) => Object.hasOwn(entry, key)).map((key) => entry[key]);
    const revision = byId.get(entry.id) ?? filesOnEntry.map((file) => byFile.get(file)).find(Boolean);
    if (!revision) return entry;
    assert.equal(entry.id, revision.id, `${revision.id}: depth revision identity changed.`);
    assert.ok(filesOnEntry.length > 0, `${revision.id}: depth revision file is missing.`);
    for (const file of filesOnEntry) assert.equal(file, revision.file, `${revision.id}: depth revision file changed.`);
    assert.equal(entry.depth, revision.after, `${revision.id}: expected exact current depth.`);
    return { ...entry, depth: revision.before };
  }

  function undoManifest(manifest) {
    assert.ok(Array.isArray(manifest?.lists), 'Depth reconstruction needs manifest lists.');
    return { ...manifest, lists: manifest.lists.map(undoEntry) };
  }

  function assertLatestManifest(manifest) {
    assert.ok(Array.isArray(manifest?.lists), 'Depth revision needs manifest lists.');
    for (const entry of manifest.lists) undoEntry(entry);
    for (const revision of entries) {
      assert.equal(manifest.lists.filter(({ id }) => id === revision.id).length, 1,
        `${revision.id}: revised list is missing or duplicated.`);
    }
  }

  return {
    entries, assertLatestManifest, undoEntry, undoManifest,
  };
}

export const depthRevisions = createDepthRevisions(JSON.parse(readFileSync(
  new URL('../data/classification-depth-revision.json', import.meta.url), 'utf8',
)));
