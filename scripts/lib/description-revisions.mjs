import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { digestCanonicalJson } from './cbh-inventory.mjs';
import { firstSentence } from '../../src/js/lib/catalog.js';
import { digestJson } from './chapter-orders.mjs';
import { sourceCreditRevisions } from './source-credit-revisions.mjs';

const ENTRY_KEYS = ['after', 'before', 'file', 'id', 'nonDescriptionSha256', 'sources', 'support'];
const HEADER = /^ {2}"description": .+,\r?$/gm;
const APPROVED_SPOTLIGHT_COPY = 'a7ede167b360f582b069a5ea62932f9940998a5613b93e5e4038a6f37e57858b';

// Chapter copy is bound to the owner's attachment digest in the chapter ledger, so a record here
// could never be the approval for it. Those lists are not in the manifest either.
const CHAPTER_ID = /^marvel-knights-to-planet-x-\d{2}$/;

export function validateDescriptionRevisions(value) {
  const { sha256, ...record } = value;
  assert.equal(digestCanonicalJson(record), sha256, 'Description revision digest changed.');
  assert.deepEqual(Object.keys(record).sort(), ['entries', 'issue', 'schemaVersion']);
  assert.equal(record.schemaVersion, 1);
  assert.ok(Number.isInteger(record.issue) && record.issue > 0, 'Description revisions need an owning Issue.');
  assert.ok(Array.isArray(record.entries));
  const ids = new Set();
  const files = new Set();
  for (const entry of record.entries) {
    assert.deepEqual(Object.keys(entry).sort(), ENTRY_KEYS, `${entry.id}: unexpected revision fields.`);
    assert.match(entry.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.doesNotMatch(entry.id, CHAPTER_ID, `${entry.id}: chapter copy belongs to the owner attachment.`);
    assert.match(entry.file, /^[a-z0-9_]+\.json$/, `${entry.id}: unsafe payload file.`);
    assert.ok(!ids.has(entry.id), `${entry.id}: duplicate revision.`);
    assert.ok(!files.has(entry.file), `${entry.file}: duplicate revision file.`);
    ids.add(entry.id);
    files.add(entry.file);
    for (const field of ['before', 'after', 'support']) {
      assert.equal(typeof entry[field], 'string', `${entry.id}: ${field} must be text.`);
      assert.equal(entry[field], entry[field].trim(), `${entry.id}: ${field} has edge whitespace.`);
      assert.ok(entry[field].length > 0, `${entry.id}: ${field} is empty.`);
      assert.doesNotMatch(entry[field], /[\r\n]/, `${entry.id}: ${field} spans lines.`);
    }
    assert.notEqual(entry.before, entry.after, `${entry.id}: revision changes nothing.`);
    assert.doesNotMatch(entry.after, /[\u2011\u2013\u2014]/, `${entry.id}: revised copy contains a dash.`);
    assert.ok(firstSentence(entry.after).length <= 140, `${entry.id}: card opening is too long.`);
    assert.match(entry.nonDescriptionSha256, /^[a-f0-9]{64}$/);
    assert.ok(Array.isArray(entry.sources), `${entry.id}: sources must be a list.`);
    for (const source of entry.sources) {
      assert.deepEqual(Object.keys(source).sort(), ['claim', 'retrieved', 'url'], `${entry.id}: bad source.`);
      assert.match(source.url, /^https:\/\/\S+$/, `${entry.id}: source needs an https URL.`);
      assert.match(source.retrieved, /^\d{4}-\d{2}-\d{2}$/, `${entry.id}: source needs a retrieval date.`);
      assert.ok(source.claim.trim().length > 0, `${entry.id}: source must name the claim it supports.`);
    }
  }
  return value;
}

const COPY_DIGESTS = ['entriesSha256', 'ownerAttachmentSha256'];
const chapterFileFor = (id) => `${id.replaceAll('-', '_')}.json`;
const digestCopy = (entries, side) => digestJson(entries.map(({ id, sourceHeading, ...copy }) =>
  ({ id, sourceHeading, description: copy[side] })));

// The chapter ledger keeps only the owner's current attachment. When a new attachment replaces
// it, this record keeps the superseded copy, bound to both attachments' digests, so the same
// exact inverse can reconstruct chapter cards that earlier approvals were checked against.
export function validateChapterDescriptionRevisions(value) {
  const { sha256, ...record } = value;
  assert.equal(digestCanonicalJson(record), sha256, 'Chapter description revision digest changed.');
  assert.deepEqual(Object.keys(record).sort(), ['current', 'entries', 'issue', 'previous', 'schemaVersion']);
  assert.equal(record.schemaVersion, 1);
  assert.ok(Number.isInteger(record.issue) && record.issue > 0, 'Chapter revisions need an owning Issue.');
  assert.ok(Array.isArray(record.entries));
  if (record.entries.length === 0) {
    assert.equal(record.previous, null, 'An empty chapter record supersedes no attachment.');
    assert.equal(record.current, null, 'An empty chapter record names no attachment.');
    return value;
  }
  for (const side of ['previous', 'current']) {
    assert.deepEqual(Object.keys(record[side] ?? {}).sort(), COPY_DIGESTS, `Chapter ${side} digests are missing.`);
    for (const key of COPY_DIGESTS) assert.match(record[side][key], /^[a-f0-9]{64}$/);
  }
  const ids = new Set();
  for (const entry of record.entries) {
    assert.deepEqual(Object.keys(entry).sort(), ['after', 'before', 'id', 'sourceHeading']);
    assert.match(entry.id, CHAPTER_ID, `${entry.id}: not a chapter list.`);
    assert.ok(!ids.has(entry.id), `${entry.id}: duplicate chapter revision.`);
    ids.add(entry.id);
    for (const field of ['before', 'after', 'sourceHeading']) {
      assert.equal(typeof entry[field], 'string', `${entry.id}: ${field} must be text.`);
      assert.ok(entry[field].trim().length > 0, `${entry.id}: ${field} is empty.`);
    }
  }
  assert.equal(digestCopy(record.entries, 'before'), record.previous.entriesSha256,
    'Superseded chapter copy differs from its attachment entries.');
  assert.equal(digestCopy(record.entries, 'after'), record.current.entriesSha256,
    'Current chapter copy differs from its attachment entries.');
  return value;
}

export function sealChapterDescriptionRevisions({ issue, previous, current, entries }) {
  const record = { schemaVersion: 1, issue, previous, current, entries };
  return validateChapterDescriptionRevisions({ ...record, sha256: digestCanonicalJson(record) });
}

// A copy revision is not a new source approval, so historical checks replay only its exact
// inverse. Either recorded side is accepted, which lets the same check run before and after the
// emitter, and anything else is unrecorded copy that must stop the check.
export function validateSupersededDescriptionRevisions(value) {
  const { sha256, ...record } = value;
  assert.equal(digestCanonicalJson(record), sha256, 'Superseded description digest changed.');
  assert.deepEqual(Object.keys(record).sort(), ['entries', 'issue', 'schemaVersion']);
  assert.equal(record.schemaVersion, 1);
  assert.ok(Number.isInteger(record.issue) && record.issue > 0, 'Superseded copy needs an owning Issue.');
  assert.ok(Array.isArray(record.entries));
  const ids = new Set();
  for (const entry of record.entries) {
    assert.deepEqual(Object.keys(entry).sort(), ['id', 'superseded'], `${entry.id}: unexpected superseded fields.`);
    assert.ok(!ids.has(entry.id), `${entry.id}: duplicate superseded copy.`);
    ids.add(entry.id);
    assert.equal(typeof entry.superseded, 'string', `${entry.id}: superseded copy must be text.`);
    assert.equal(entry.superseded, entry.superseded.trim(), `${entry.id}: superseded copy has edge whitespace.`);
    assert.ok(entry.superseded.length > 0, `${entry.id}: superseded copy is empty.`);
  }
  return value;
}

const EMPTY_SUPERSEDED = { schemaVersion: 1, issue: 1, entries: [] };

export function createDescriptionRevisions(value, chapterValue = sealChapterDescriptionRevisions({
  issue: value.issue, previous: null, current: null, entries: [],
}), additionalValues = [], supersededValue = { ...EMPTY_SUPERSEDED, sha256: digestCanonicalJson(EMPTY_SUPERSEDED) }) {
  const record = validateDescriptionRevisions(value);
  assert.ok(Array.isArray(additionalValues), 'Additional description revisions must be a list.');
  const records = [record, ...additionalValues.map(validateDescriptionRevisions)];
  const entries = records.flatMap((item) => item.entries);
  const ids = new Set();
  const files = new Set();
  for (const entry of entries) {
    assert.ok(!ids.has(entry.id), `${entry.id}: duplicate revision across records.`);
    assert.ok(!files.has(entry.file), `${entry.file}: duplicate revision file across records.`);
    ids.add(entry.id);
    files.add(entry.file);
  }
  const chapters = validateChapterDescriptionRevisions(chapterValue);
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const byFile = new Map(entries.map((entry) => [entry.file, entry]));
  const chapterById = new Map(chapters.entries.map((entry) => [entry.id, entry]));
  const chapterByFile = new Map(chapters.entries.map((entry) => [chapterFileFor(entry.id), entry]));
  // A later revision can replace an entry's revised copy in place. The copy it replaced was what
  // reviews in between saw, so the inverse still accepts it and leads back to the same original.
  // Each later revision keeps its own record, so one list can appear in only one of them.
  const supersededRecords = (Array.isArray(supersededValue) ? supersededValue : [supersededValue])
    .map(validateSupersededDescriptionRevisions);
  const supersededEntries = supersededRecords.flatMap((item) => item.entries);
  const supersededById = new Map();
  for (const { id, superseded: copy } of supersededEntries) {
    assert.ok(!supersededById.has(id), `${id}: duplicate superseded copy across records.`);
    supersededById.set(id, copy);
    const revision = byId.get(id) ?? chapterById.get(id);
    assert.ok(revision, `${id}: superseded copy has no revision.`);
    assert.ok(![revision.before, revision.after].includes(copy), `${id}: superseded copy is still recorded.`);
  }
  const isRevised = (revision, description) =>
    description === revision.after
    || (supersededById.has(revision.id) && supersededById.get(revision.id) === description);

  // Chapter copy is swapped only when it is exactly the recorded side, and only for the chapter
  // itself, never for a list whose id or file merely resembles one.
  function swapChapterEntry(entry, from, to) {
    const revision = chapterById.get(entry.id);
    if (!revision || revision.before === revision.after) return entry;
    const matches = entry.description === revision[from]
      || (from === 'after' && supersededById.get(revision.id) === entry.description);
    if (!matches) return entry;
    for (const field of ['out', 'file']) {
      if (Object.hasOwn(entry, field)) {
        assert.equal(entry[field], chapterFileFor(revision.id), `${revision.id}: chapter file changed.`);
      }
    }
    return { ...entry, description: revision[to] };
  }

  function undoChapterPayloadText(file, text) {
    const revision = chapterByFile.get(file);
    if (!revision) return text;
    const payload = JSON.parse(text);
    const revised = payload.description === revision.after
      || supersededById.get(revision.id) === payload.description;
    if (!revised) return text;
    assert.equal(payload.id, revision.id, `${file}: chapter identity changed.`);
    const header = `  "description": ${JSON.stringify(payload.description)},`;
    const headers = text.match(HEADER) ?? [];
    assert.equal(headers.length, 1, `${file}: expected one top-level description.`);
    assert.equal(headers[0].replace(/\r$/, ''), header);
    return text.replace(header, () => `  "description": ${JSON.stringify(revision.before)},`);
  }

  function revisionFor(entry) {
    const revision = byId.get(entry.id) ?? byFile.get(entry.out ?? entry.file);
    if (!revision) return null;
    assert.equal(entry.id, revision.id, `${revision.id}: description revision identity changed.`);
    for (const field of ['out', 'file']) {
      if (Object.hasOwn(entry, field)) {
        assert.equal(entry[field], revision.file, `${revision.id}: description revision file changed.`);
      }
    }
    assert.ok(entry.description === revision.before || isRevised(revision, entry.description),
      `${revision.id}: unrecorded description revision copy.`);
    return revision;
  }

  function beforeEntry(entry) {
    const revision = revisionFor(entry);
    return revision ? { ...entry, description: revision.before } : entry;
  }

  function afterEntry(entry) {
    const revision = revisionFor(entry);
    return revision ? { ...entry, description: revision.after } : entry;
  }

  function beforeManifest(manifest) {
    return { ...manifest, lists: manifest.lists.map(beforeEntry) };
  }

  function beforePayloadText(file, text) {
    const revision = byFile.get(file);
    if (!revision) return text;
    const payload = JSON.parse(text);
    revisionFor(payload);
    const headers = text.match(HEADER) ?? [];
    assert.equal(headers.length, 1, `${file}: expected one top-level description.`);
    const header = `  "description": ${JSON.stringify(payload.description)},`;
    assert.equal(headers[0].replace(/\r$/, ''), header);
    return text.replace(header, () => `  "description": ${JSON.stringify(revision.before)},`);
  }

  // Older inverses run after this one and accept copy that is already reconstructed, so this step
  // undoes only its own exact revised text and leaves any other copy for them to judge.
  function undoEntry(entry) {
    if (chapterById.has(entry.id)) return swapChapterEntry(entry, 'after', 'before');
    const revision = byId.get(entry.id) ?? byFile.get(entry.out ?? entry.file);
    return revision && isRevised(revision, entry.description) ? beforeEntry(entry) : entry;
  }

  function redoEntry(entry) {
    if (chapterById.has(entry.id)) return swapChapterEntry(entry, 'before', 'after');
    const revision = byId.get(entry.id) ?? byFile.get(entry.out ?? entry.file);
    return revision && entry.description === revision.before ? afterEntry(entry) : entry;
  }

  function undoManifest(manifest) {
    return { ...manifest, lists: manifest.lists.map(undoEntry) };
  }

  function undoPayloadText(file, text) {
    if (chapterByFile.has(file)) return undoChapterPayloadText(file, text);
    const revision = byFile.get(file);
    return revision && isRevised(revision, JSON.parse(text).description) ? beforePayloadText(file, text) : text;
  }

  return {
    record, records, entries, chapters, supersededById, beforeEntry, afterEntry, beforeManifest, beforePayloadText,
    undoEntry, redoEntry, undoManifest, undoPayloadText,
  };
}

// #1715 removed creator names from copy that a later layer had already reshaped, or that no
// copy record owns. Those layers pin their own exact publications, so this inverse runs first
// and returns each list to the copy those layers recorded. A path has no payload file.
export function createDescriptionLayer(value, extraEntries = []) {
  const { sha256, ...record } = value;
  assert.equal(digestCanonicalJson(record), sha256, 'Description layer digest changed.');
  assert.deepEqual(Object.keys(record).sort(), ['entries', 'issue', 'schemaVersion']);
  assert.equal(record.schemaVersion, 1);
  assert.ok(Number.isInteger(record.issue) && record.issue > 0, 'A description layer needs an owning Issue.');
  const byId = new Map();
  const byFile = new Map();
  // Only this exact owner-approved copy passed the 320px and 200% zoom fit checks at 177 characters.
  const openingLimit = sha256 === APPROVED_SPOTLIGHT_COPY ? 177 : 140;
  for (const entry of record.entries) {
    assert.deepEqual(Object.keys(entry).sort(), ['after', 'before', 'file', 'id'], `${entry.id}: unexpected layer fields.`);
    assert.ok(!byId.has(entry.id), `${entry.id}: duplicate layer entry.`);
    assert.ok(entry.file === null || /^[a-z0-9_]+\.json$/.test(entry.file), `${entry.id}: unsafe payload file.`);
    assert.notEqual(entry.before, entry.after, `${entry.id}: layer changes nothing.`);
    assert.doesNotMatch(entry.after, /[\u2011\u2013\u2014]/, `${entry.id}: layer copy contains a dash.`);
    assert.ok(firstSentence(entry.after).length <= openingLimit, `${entry.id}: card opening is too long.`);
    byId.set(entry.id, entry);
    if (entry.file) byFile.set(entry.file, entry);
  }
  // Copy #1715 replaced inside an older record keeps that record, which accepts both texts. Histories
  // pinned to exact bytes still need the replaced copy back, so this inverse restores it as well.
  const allById = new Map(byId);
  for (const entry of extraEntries) {
    assert.ok(!allById.has(entry.id), `${entry.id}: duplicate layer entry.`);
    allById.set(entry.id, entry);
  }
  const allByFile = new Map([...allById.values()].filter(({ file }) => file).map((entry) => [entry.file, entry]));
  const undoEntry = (entry) => {
    const layer = allById.get(entry?.id);
    return layer && entry.description === layer.after ? { ...entry, description: layer.before } : entry;
  };
  // Forward only over this layer's own entries; copy it replaced inside an older record is
  // already that record's latest side.
  const redoEntry = (entry) => {
    const layer = byId.get(entry?.id);
    return layer && entry.description === layer.before ? { ...entry, description: layer.after } : entry;
  };
  const undoPayloadText = (file, text) => {
    const layer = allByFile.get(String(file).replace(/\\/g, '/').split('/').pop());
    if (!layer) return text;
    const header = `  "description": ${JSON.stringify(layer.after)},`;
    const headers = text.match(HEADER) ?? [];
    if (headers.length === 1 && headers[0].replace(/\r$/, '') === header) {
      return text.replace(header, () => `  "description": ${JSON.stringify(layer.before)},`);
    }
    // Compact text, as tests serialize it, round-trips exactly or is left alone.
    const payload = JSON.parse(text);
    if (payload?.description !== layer.after || JSON.stringify(payload) !== text) return text;
    return JSON.stringify({ ...payload, description: layer.before });
  };
  const undoManifest = (manifest) => Object.fromEntries(Object.entries(manifest).map(([key, value]) =>
    [key, ['lists', 'paths', 'sectionalGuides'].includes(key) && Array.isArray(value) ? value.map(undoEntry) : value]));
  return { record, entries: record.entries, byId, undoEntry, redoEntry, undoPayloadText, undoManifest };
}

const readRecord = (file) => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8'));
const creatorNameSupersededRecord = readRecord('creator-name-superseded-description-revisions.json');
const baseDescriptionRevisions = createDescriptionRevisions(
  readRecord('description-revisions.json'), readRecord('chapter-description-revisions.json'),
  [readRecord('modern-event-description-revision.json'), readRecord('setup-guide-description-revision.json'),
    readRecord('krakoa-description-revision.json'), readRecord('young-readers-description-revision.json')],
  [readRecord('superseded-description-revisions.json'), creatorNameSupersededRecord],
);

export const creatorNameLayer = createDescriptionLayer(readRecord('creator-name-description-layer.json'),
  creatorNameSupersededRecord.entries.map(({ id, superseded }) => {
    const revision = baseDescriptionRevisions.entries.find((entry) => entry.id === id)
      ?? baseDescriptionRevisions.chapters.entries.find((entry) => entry.id === id);
    return { id, file: revision.file ?? chapterFileFor(id), before: superseded, after: revision.after };
  }));

export const spotlightDescriptionLayer = createDescriptionLayer(readRecord('spotlight-description-layer.json'));
export const retiredServiceDescriptionLayer = createDescriptionLayer(readRecord('retired-service-description-layer.json'));
export const resolvedPlaceholderDescriptionLayer =
  createDescriptionLayer(readRecord('resolved-placeholder-description-layer.json'));
// #1815 replaced the King in Black note that Venom chapters were left out once they were added.
export const eventChapterDescriptionLayer = createDescriptionLayer(readRecord('event-chapter-description-layer.json'));
// Newest first. These layers own disjoint lists written over the base record's latest copy.
const latestLayers = [eventChapterDescriptionLayer, resolvedPlaceholderDescriptionLayer, retiredServiceDescriptionLayer];
const undoLatestEntry = (entry) => latestLayers.reduce((value, layer) => layer.undoEntry(value), entry);
const redoLatestEntry = (entry) => latestLayers.reduceRight((value, layer) => layer.redoEntry(value), entry);
const undoLatestManifest = (manifest) => latestLayers.reduce((value, layer) => layer.undoManifest(value), manifest);
const undoLatestPayloadText = (file, text) =>
  latestLayers.reduce((value, layer) => layer.undoPayloadText(file, value), text);
export const currentDescriptionLayers = {
  undoEntry: (entry) => creatorNameLayer.undoEntry(spotlightDescriptionLayer.undoEntry(undoLatestEntry(entry))),
  redoEntry: (entry) => redoLatestEntry(spotlightDescriptionLayer.redoEntry(creatorNameLayer.redoEntry(entry))),
  undoManifest: (manifest) => creatorNameLayer.undoManifest(
    spotlightDescriptionLayer.undoManifest(undoLatestManifest(manifest))),
  undoPayloadText: (file, text) =>
    creatorNameLayer.undoPayloadText(file,
      spotlightDescriptionLayer.undoPayloadText(file, undoLatestPayloadText(file, text))),
};

// Undo the latest editorial layers before reconstructing the older reviewed copy.
export const descriptionRevisions = {
  ...baseDescriptionRevisions,
  beforeEntry: (entry) => baseDescriptionRevisions.beforeEntry(undoLatestEntry(entry)),
  beforeManifest: (manifest) => baseDescriptionRevisions.beforeManifest(undoLatestManifest(manifest)),
  beforePayloadText: (file, text) => baseDescriptionRevisions.beforePayloadText(file, undoLatestPayloadText(file, text)),
  afterEntry: (entry) => redoLatestEntry(spotlightDescriptionLayer.redoEntry(
    baseDescriptionRevisions.afterEntry(spotlightDescriptionLayer.undoEntry(undoLatestEntry(entry))))),
  redoEntry: (entry) => {
    const prior = baseDescriptionRevisions.redoEntry(entry);
    const latest = redoLatestEntry(prior);
    // The later layers key on id; the original record also checks the payload file.
    if (latest !== prior) baseDescriptionRevisions.afterEntry(prior);
    return latest;
  },
  undoEntry: (entry) => baseDescriptionRevisions.undoEntry(currentDescriptionLayers.undoEntry(entry)),
  undoManifest: (manifest) => baseDescriptionRevisions.undoManifest(currentDescriptionLayers.undoManifest(manifest)),
  undoPayloadText: (file, text) =>
    baseDescriptionRevisions.undoPayloadText(file, currentDescriptionLayers.undoPayloadText(file, text)),
};

export function describeDescriptionRevision({ id, file, before, after, support, sources = [] }, payload) {
  sourceCreditRevisions.assertLatest(payload, file);
  const { description, ...rest } = payload;
  assert.equal(payload.id, id);
  assert.equal(description, before, `${id}: the revision must start from the current copy.`);
  return { id, file, before, after, support, sources, nonDescriptionSha256: digestCanonicalJson(rest) };
}

export function sealDescriptionRevisions({ issue, entries }) {
  const record = { schemaVersion: 1, issue, entries };
  return validateDescriptionRevisions({ ...record, sha256: digestCanonicalJson(record) });
}

// Pure planning step: the emitter supplies the inputs and owns every write.
export function planDescriptionRevisions({ revisions, manifest, payloadTexts }) {
  const lists = structuredClone(manifest.lists);
  const outputs = [];
  for (const edit of revisions.entries) {
    const entries = lists.filter(({ id }) => id === edit.id);
    assert.equal(entries.length, 1, `${edit.id}: expected one canonical manifest entry.`);
    const [entry] = entries;
    assert.equal(entry.out, edit.file, `${edit.id}: manifest payload file changed.`);
    assert.ok([edit.before, edit.after].includes(entry.description), `${edit.id}: unknown manifest copy.`);
    const text = payloadTexts.get(edit.file);
    assert.equal(typeof text, 'string', `${edit.file}: payload text is missing.`);
    const payload = JSON.parse(text);
    sourceCreditRevisions.assertLatest(payload, edit.file);
    const { description, ...current } = payload;
    const { description: originalDescription, ...original } = sourceCreditRevisions.undo(payload, edit.file);
    assert.equal(payload.id, edit.id);
    assert.ok([edit.before, edit.after].includes(description), `${edit.id}: unknown payload copy.`);
    assert.equal(originalDescription, description);
    assert.ok([digestCanonicalJson(current), digestCanonicalJson(original)].includes(edit.nonDescriptionSha256),
      `${edit.id}: non-description payload changed.`);
    const header = `  "description": ${JSON.stringify(description)},`;
    assert.equal((text.match(HEADER) ?? []).length, 1, `${edit.file}: expected one top-level description.`);
    assert.ok(text.includes(header), `${edit.file}: description header is not in canonical form.`);
    entry.description = edit.after;
    outputs.push({ file: edit.file, content: text.replace(header, () => `  "description": ${JSON.stringify(edit.after)},`) });
  }
  return { manifest: { ...manifest, lists }, payloads: outputs };
}
