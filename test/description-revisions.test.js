import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  createDescriptionLayer, createDescriptionRevisions, creatorNameLayer, currentDescriptionLayers, describeDescriptionRevision, descriptionRevisions, planDescriptionRevisions,
  resolvedPlaceholderDescriptionLayer, retiredServiceDescriptionLayer, sealChapterDescriptionRevisions, sealDescriptionRevisions, spotlightDescriptionLayer, validateChapterDescriptionRevisions,
  validateDescriptionRevisions,
} from '../scripts/lib/description-revisions.mjs';
import { loadLibrarySnapshot } from '../scripts/report-order-overlap.mjs';
import { digestJson } from '../scripts/lib/chapter-orders.mjs';
import { digestCanonicalJson } from '../scripts/lib/cbh-inventory.mjs';
import { sourceCreditRevisions } from '../scripts/lib/source-credit-revisions.mjs';
import {
  beforeUltimateSelectionEntry, beforeUltimateSelectionCatalogEntry, beforeUltimateSelectionPayloadText,
} from './helpers/ultimate-spider-man-selection-history.mjs';
import { retiredXmenEntry } from './helpers/xmen-era-history.mjs';

const json = async (file) => JSON.parse(await readFile(new URL(`../${file}`, import.meta.url), 'utf8'));
const text = (file) => readFile(new URL(`../${file}`, import.meta.url), 'utf8');

const ID = 'house-of-m';
const FILE = 'house_of_m.json';
const AFTER = 'Wanda Maximoff reshapes reality, and the heroes wake in a world that should not exist. Preview text follows.';

test('the approved Spotlight copy has a bounded allowance without changing other layer limits', async () => {
  const record = await json('scripts/data/spotlight-description-layer.json');
  const layer = createDescriptionLayer(record);
  assert.equal(layer.entries.length, 15);
  const revised = structuredClone(record);
  revised.entries[0].after = `${'a'.repeat(140)}.`;
  const body = { ...revised };
  delete body.sha256;
  revised.sha256 = digestCanonicalJson(body);
  assert.throws(() => createDescriptionLayer(revised),
    /card opening is too long/);
  const entry = { ...record.entries[0], description: record.entries[0].after, saved: true };
  assert.equal(layer.undoEntry(entry).description, record.entries[0].before);
  assert.equal(layer.undoEntry(entry).saved, true);
  assert.equal(layer.redoEntry(layer.undoEntry(entry)).description, entry.description);
  const unknown = { ...entry, description: 'Unrecorded copy.' };
  assert.equal(layer.undoEntry(unknown), unknown);
});

test('the fifteen Spotlight descriptions reach every surface without losing the prior reviewed copy', async () => {
  const [manifest, catalog] = await Promise.all([
    json('src/data/curated-lists.json'), json('src/data/catalog.json'),
  ]);
  for (const edit of spotlightDescriptionLayer.entries) {
    const source = await text(`src/data/${edit.file}`);
    const current = JSON.parse(source);
    assert.equal(current.description, edit.after, `${edit.id}: payload`);
    assert.equal(manifest.lists.find(({ id }) => id === edit.id).description, edit.after, `${edit.id}: manifest`);
    assert.equal(catalog.lists.find(({ id }) => id === edit.id).description, edit.after, `${edit.id}: catalog`);
    const prior = JSON.parse(spotlightDescriptionLayer.undoPayloadText(edit.file, source));
    assert.deepEqual(prior, { ...current, description: edit.before }, `${edit.id}: only copy is reversed`);
    assert.deepEqual(descriptionRevisions.undoEntry(current),
      descriptionRevisions.undoEntry(prior), `${edit.id}: old review sees the same entry`);
  }
});

async function fixture(overrides = {}) {
  const payload = await json(`src/data/${FILE}`);
  const entry = describeDescriptionRevision({
    id: ID, file: FILE, before: payload.description, after: AFTER, support: 'Fixture support line.',
  }, payload);
  return sealDescriptionRevisions({ issue: 1075, entries: [{ ...entry, ...overrides }] });
}

test('the committed description revision record is sealed and matches published copy', async () => {
  const latest = (value) => retiredServiceDescriptionLayer.undoManifest(resolvedPlaceholderDescriptionLayer.undoManifest(value));
  const manifest = spotlightDescriptionLayer.undoManifest(latest(await json('src/data/curated-lists.json')));
  const catalog = spotlightDescriptionLayer.undoManifest(latest(await json('src/data/catalog.json')));
  for (const edit of descriptionRevisions.entries) {
    // Histories before #1715 return its replaced copy, which is what they last saw.
    const shown = creatorNameLayer.undoEntry({ id: edit.id, description: edit.after }).description;
    const payload = JSON.parse(beforeUltimateSelectionPayloadText(edit.file,
      spotlightDescriptionLayer.undoPayloadText(edit.file,
        retiredServiceDescriptionLayer.undoPayloadText(edit.file, resolvedPlaceholderDescriptionLayer.undoPayloadText(
          edit.file, await text(`src/data/${edit.file}`))))));
    assert.equal(payload.description, shown, `${edit.id}: payload copy`);
    const retired = retiredXmenEntry(edit.id);
    if (retired) {
      // A retired guide keeps its manifest copy in its retirement record, off discovery.
      assert.equal(retired.out, edit.file, `${edit.id}: retired file`);
      assert.equal(beforeUltimateSelectionEntry(retired).description, shown, `${edit.id}: retired manifest copy`);
      assert.equal(manifest.lists.some(({ id }) => id === edit.id), false, `${edit.id}: retired from the manifest`);
      assert.equal(catalog.lists.some(({ id }) => id === edit.id), false, `${edit.id}: retired from the catalog`);
      continue;
    }
    const entry = beforeUltimateSelectionEntry(manifest.lists.find(({ id }) => id === edit.id));
    const card = beforeUltimateSelectionCatalogEntry(catalog.lists.find(({ id }) => id === edit.id));
    assert.equal(entry.description, shown, `${edit.id}: manifest copy`);
    assert.equal(card.description, shown, `${edit.id}: catalog copy`);
  }
});

// The owner asked on #1711 for story descriptions that name no creators, so the credited writers
// and artists of these eight lists must not return to the copy.
const YOUNG_READERS_CREATORS = /Magruder|Mok\b|Manning|Sommariva|Fiorito|Dawson|Burnham|Ossio|Kyle Baker|Ayala|Samu\b|Florean|Maggs|Sweeney Boo|Mairghread|Van Lente|Gurihiru|Langridge|Samnee|\bwrit|\bdraws\b|artist/i;

test('the short young readers cards show their story copy everywhere and name no creators', async () => {
  const record = await json('scripts/data/young-readers-description-revision.json');
  const [manifest, catalog] = await Promise.all([json('src/data/curated-lists.json'), json('src/data/catalog.json')]);
  assert.equal(record.entries.length, 8);
  for (const edit of record.entries) {
    assert.doesNotMatch(edit.after, YOUNG_READERS_CREATORS, `${edit.id}: names no creator`);
    const source = await text(`src/data/${edit.file}`);
    const { description, ...rest } = JSON.parse(source);
    assert.equal(description, edit.after, `${edit.id}: preview and import payload`);
    assert.equal(digestCanonicalJson(rest), edit.nonDescriptionSha256, `${edit.id}: only the copy changed`);
    assert.equal(manifest.lists.find((item) => item.id === edit.id).description, edit.after, `${edit.id}: manifest`);
    assert.equal(catalog.lists.find((item) => item.id === edit.id).description, edit.after, `${edit.id}: card`);
    assert.equal(JSON.parse(descriptionRevisions.undoPayloadText(edit.file, source)).description, edit.before);
  }
});

// The owner approved story copy for the other seven young readers lists on #1711 too.
const OTHER_YOUNG_READERS = [
  'franklin-richards-one-shots', 'marvel-adventures-the-avengers', 'spidey', 'moon-girl-and-devil-dinosaur',
  'the-unbeatable-squirrel-girl', 'power-pack-pack-attack-and-team-ups', 'marvel-super-hero-adventures',
];
const OTHER_YOUNG_READERS_CREATORS = /Sumerak|Eliopoulos|Thompson|Bradshaw|Fisch|Tobin|Montclare|Reeder|North|Henderson|Gurihiru|Parker, Jeff|Jeff Parker|Sommariva|Fridolfs|Van Lente|Mighty Marvel|placeholder|\bwrit|\bdraws\b|artist/i;

test('the other young readers cards show their story copy everywhere and name no creators', async () => {
  const [record, manifest, catalog] = await Promise.all([
    json('scripts/data/description-revisions.json'), json('src/data/curated-lists.json'), json('src/data/catalog.json'),
  ]);
  for (const id of OTHER_YOUNG_READERS) {
    const edit = record.entries.find((entry) => entry.id === id);
    assert.doesNotMatch(edit.after, OTHER_YOUNG_READERS_CREATORS, `${id}: names no creator`);
    const { description } = JSON.parse(await text(`src/data/${edit.file}`));
    assert.equal(description, edit.after, `${id}: preview and import payload`);
    assert.equal(manifest.lists.find((item) => item.id === id).description, edit.after, `${id}: manifest`);
    assert.equal(catalog.lists.find((item) => item.id === id).description, edit.after, `${id}: card`);
  }
});

// #1715: the owner left only the lists about a creator's own run naming that creator.
const CREATOR_LISTS = new Set([
  'hickman-minimal', 'hickman-full', 'donny-cates-marvel-universe-reading-order-2017', 'hickman-x-men',
  'planet-hulk-reading-order-and-greg-pak-hulk-comics-guide', 'jed-mackay-reading-list', 'al-ewing-reading-list',
  'chip-zdarsky-reading-list', 'dan-slott-reading-list',
  // The 5.3.0 creator runs, each about its own writer's run.
  'daredevil-by-frank-miller', 'fantastic-four-by-john-byrne', 'new-avengers-2004-by-brian-michael-bendis',
  'new-avengers-2010-by-brian-michael-bendis', 'punisher-by-garth-ennis',
  'ultimate-comics-spider-man-by-brian-michael-bendis', 'ultimate-spider-man-by-brian-michael-bendis',
  'captain-america-by-ed-brubaker',
  'thor-by-walt-simonson', 'new-avengers-2013-by-jonathan-hickman', 'silver-surfer-by-dan-slott',
  'hawkeye-by-matt-fraction', 'new-x-men-by-grant-morrison', 'daredevil-by-brian-michael-bendis',
  // The owner approved copy naming the writer whose Avengers run these two lead-ups read, on 2026-12-12.
  'avengers-before-infinity', 'avengers-time-runs-out',
  // The 5.4.0 creator runs, each about its own writer's run.
  'hulk-by-peter-david', 'jim-starlins-cosmic-saga', 'fantastic-four-by-mark-waid', 'thor-by-jason-aaron',
]);
// Named in descriptions before #1715 but credited in no list's writers field.
const UNCREDITED_CREATORS = ['Walt Simonson', 'Kelly Thompson', 'Marv Wolfman', 'Tom Taylor', 'Mariko Tamaki',
  'John Ostrander', 'Steve Gerber', 'Jack Kirby', 'Steve Ditko', 'John Romita Jr.', 'Frank Quitely', 'Stan Lee',
  'Jim Shooter', 'Ann Nocenti', 'Larry Hama', 'Louise Simonson', 'Seanan McGuire', 'Robert Kirkman', 'Jed MacKay'];

test('no description outside the creator lists names a creator, and history still sees the replaced copy', async () => {
  const [catalog, manifest] = await Promise.all([json('src/data/catalog.json'), json('src/data/curated-lists.json')]);
  const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const names = [...new Set([...catalog.lists.flatMap((list) => list.writers ?? []), ...UNCREDITED_CREATORS])]
    .map((name) => [name, new RegExp(`(^|[^\\w])${escape(String(name).trim())}(?![\\w])`)]);
  const shown = [
    ...catalog.lists.map((list) => [list.id, list.description]),
    ...(catalog.paths ?? []).map((item) => [item.id, item.description]),
    ...manifest.lists.map((list) => [list.id, list.description]),
  ].filter(([id]) => !CREATOR_LISTS.has(id));
  for (const [id, description] of shown) {
    const named = names.filter(([, pattern]) => pattern.test(description ?? '')).map(([name]) => name);
    assert.deepEqual(named, [], `${id}: names a creator`);
  }
  assert.equal(creatorNameLayer.record.issue, 1715);
  for (const entry of creatorNameLayer.byId.values()) {
    const card = spotlightDescriptionLayer.undoEntry(catalog.lists.find((item) => item.id === entry.id)
      ?? catalog.paths.find((item) => item.id === entry.id));
    assert.equal(card.description, entry.after, `${entry.id}: card`);
    assert.deepEqual(creatorNameLayer.undoEntry(card).description, entry.before, `${entry.id}: history`);
    if (!entry.file) continue;
    const payloadText = spotlightDescriptionLayer.undoPayloadText(entry.file, await text(`src/data/${entry.file}`));
    assert.equal(JSON.parse(payloadText).description, entry.after, `${entry.id}: payload`);
    assert.equal(JSON.parse(creatorNameLayer.undoPayloadText(entry.file, payloadText)).description, entry.before);
  }
});

test('Setup to Modern Timeline shows the approved story copy and replays its exact prior data', async () => {
  const id = 'setup-to-modern-timeline';
  const file = 'setup_to_modern_timeline.json';
  const approved = "See superheroes through a photographer's eyes in Marvels, then meet the Sentry in his first adventures.";
  const [manifest, catalog, source] = await Promise.all([
    json('src/data/curated-lists.json'), json('src/data/catalog.json'), text(`src/data/${file}`),
  ]);
  const entry = manifest.lists.find((item) => item.id === id);
  const card = catalog.lists.find((item) => item.id === id);
  assert.equal(card.description, approved, 'featured card');
  assert.equal(entry.description, approved, 'manifest');
  assert.equal(JSON.parse(source).description, approved, 'preview and import payload');
  assert.equal(digestCanonicalJson(descriptionRevisions.undoEntry(entry)),
    '487ff58cf99b8cfd905735963019cce71daa0164da8f4c688dd33cfe33dd0ea5');
  assert.equal(digestCanonicalJson(descriptionRevisions.undoEntry(card)),
    'b462be369c294effbcf450c8d7f5ce1fbee036daaac512896c056bf706fd6066');
  assert.equal(digestCanonicalJson(JSON.parse(descriptionRevisions.undoPayloadText(file, source))),
    '65591a78ff28a1e99648099ff02e588e1698113e4fb2ce4466b4e6d89a42a286');
});

test('planning a revision changes only the manifest copy and the payload description header', async () => {
  const revisions = createDescriptionRevisions(await fixture());
  const manifest = await json('src/data/curated-lists.json');
  const source = await text(`src/data/${FILE}`);
  const plan = planDescriptionRevisions({ revisions, manifest, payloadTexts: new Map([[FILE, source]]) });
  assert.equal(plan.manifest.lists.find(({ id }) => id === ID).description, AFTER);
  const changed = plan.manifest.lists.filter((entry, index) =>
    JSON.stringify(entry) !== JSON.stringify(manifest.lists[index]));
  assert.deepEqual(changed.map(({ id }) => id), [ID]);
  const [{ file, content }] = plan.payloads;
  assert.equal(file, FILE);
  const before = source.split('\n');
  const after = content.split('\n');
  assert.equal(after.length, before.length);
  assert.deepEqual(after.flatMap((line, index) => line === before[index] ? [] : [index]).length, 1);
  assert.equal(JSON.parse(content).description, AFTER);
  const again = planDescriptionRevisions({ revisions, manifest: plan.manifest, payloadTexts: new Map([[FILE, content]]) });
  assert.equal(again.payloads[0].content, content, 'An applied revision replays unchanged.');
});

test('planning stops on unknown copy or changed comics instead of overwriting them', async () => {
  const revisions = createDescriptionRevisions(await fixture());
  const manifest = await json('src/data/curated-lists.json');
  const source = await text(`src/data/${FILE}`);
  const edited = { ...manifest, lists: manifest.lists.map((entry) =>
    entry.id === ID ? { ...entry, description: 'Unrecorded copy.' } : entry) };
  assert.throws(() => planDescriptionRevisions({ revisions, manifest: edited, payloadTexts: new Map([[FILE, source]]) }),
    /unknown manifest copy/);
  const payload = JSON.parse(source);
  payload.items[0].title = `${payload.items[0].title} changed`;
  assert.throws(() => planDescriptionRevisions({
    revisions, manifest, payloadTexts: new Map([[FILE, `${JSON.stringify(payload, null, 2)}\n`]]),
  }), /non-description payload changed/);
});

test('historical description digests accept only the recorded current credit inverse', async () => {
  const id = 'mcu-prep-doctor-strange-2016';
  const file = 'mcu_prep_doctor_strange_2016.json';
  const manifest = await json('src/data/curated-lists.json');
  const payload = await json(`src/data/${file}`);
  const { description: originalDescription, ...original } = sourceCreditRevisions.undo(payload, file);
  const edit = describeDescriptionRevision({
    id, file, before: payload.description, after: AFTER, support: 'Fixture support line.',
  }, payload);
  assert.equal(originalDescription, payload.description);
  edit.nonDescriptionSha256 = digestCanonicalJson(original);
  const revisions = createDescriptionRevisions(sealDescriptionRevisions({ issue: 1075, entries: [edit] }));
  const plan = (value) => planDescriptionRevisions({
    revisions, manifest, payloadTexts: new Map([[file, `${JSON.stringify(value, null, 2)}\n`]]),
  });
  const output = plan(payload).payloads[0].content;
  assert.equal(JSON.parse(output).source, payload.source);
  assert.equal(JSON.parse(output).description, AFTER);
  assert.throws(() => plan({ ...payload, source: 'https://example.test/other' }), /published credit is not latest/);
  assert.throws(() => plan({ ...payload, items: [] }), /non-description payload changed/);
});

test('historical checks replay only the exact recorded inverse', async () => {
  const revisions = createDescriptionRevisions(await fixture());
  const manifest = await json('src/data/curated-lists.json');
  const current = manifest.lists.find(({ id }) => id === ID);
  const revised = { ...current, description: AFTER };
  assert.deepEqual(revisions.beforeEntry(revised), current);
  assert.deepEqual(revisions.beforeEntry(current), current);
  assert.deepEqual(revisions.afterEntry(current), revised);
  assert.throws(() => revisions.beforeEntry({ ...current, description: 'Unrecorded copy.' }), /unrecorded/);
  assert.throws(() => revisions.beforeEntry({ ...current, out: 'other.json' }), /file changed/);
  assert.throws(() => revisions.beforeEntry({ ...current, id: 'other', out: FILE }), /identity changed/);
  const untouched = manifest.lists.find(({ id }) => id !== ID);
  assert.equal(revisions.beforeEntry(untouched), untouched);
  const source = await text(`src/data/${FILE}`);
  const plan = planDescriptionRevisions({ revisions, manifest, payloadTexts: new Map([[FILE, source]]) });
  assert.equal(revisions.beforePayloadText(FILE, plan.payloads[0].content), source);
  assert.equal(revisions.beforePayloadText(FILE, source), source);
});

test('composed history inverses undo only their own revised copy and pass everything else on', async () => {
  const revisions = createDescriptionRevisions(await fixture());
  const manifest = await json('src/data/curated-lists.json');
  const current = manifest.lists.find(({ id }) => id === ID);
  const revised = { ...current, description: AFTER };
  assert.deepEqual(revisions.undoEntry(revised), current);
  assert.equal(revisions.undoEntry(current), current);
  const older = { ...current, description: 'Copy an older inverse still has to judge.' };
  assert.equal(revisions.undoEntry(older), older, 'Unrecorded copy passes through for an older inverse.');
  assert.deepEqual(revisions.redoEntry(current), revised);
  assert.equal(revisions.redoEntry(revised), revised);
  assert.equal(revisions.redoEntry(older), older);
  const applied = { ...manifest, lists: manifest.lists.map((entry) => entry.id === ID ? revised : entry) };
  assert.deepEqual(revisions.undoManifest(applied), manifest);
  assert.deepEqual(revisions.undoManifest(manifest), manifest);
  const source = await text(`src/data/${FILE}`);
  const plan = planDescriptionRevisions({ revisions, manifest, payloadTexts: new Map([[FILE, source]]) });
  assert.equal(revisions.undoPayloadText(FILE, plan.payloads[0].content), source);
  assert.equal(revisions.undoPayloadText(FILE, source), source);
  const library = await loadLibrarySnapshot({ manifest: revisions.undoManifest(applied) });
  assert.equal(library.manifest.lists.find(({ id }) => id === ID).description, current.description);
});

test('separately owned revision records compose without duplicate identities or files', async () => {
  const first = await fixture();
  const secondEntry = { ...first.entries[0], id: 'another-guide', file: 'another_guide.json' };
  const second = sealDescriptionRevisions({ issue: 1156, entries: [secondEntry] });
  const revisions = createDescriptionRevisions(first, undefined, [second]);
  assert.deepEqual(revisions.records.map(({ issue }) => issue), [1075, 1156]);
  assert.deepEqual(revisions.entries.map(({ id }) => id), [ID, 'another-guide']);
  const original = { id: secondEntry.id, out: secondEntry.file, description: secondEntry.before };
  const updated = { ...original, description: secondEntry.after };
  assert.deepEqual(revisions.redoEntry(original), updated);
  assert.deepEqual(revisions.undoEntry(updated), original);
  assert.throws(() => createDescriptionRevisions(first, undefined, [first]), /duplicate revision/);
  const sharedFile = sealDescriptionRevisions({
    issue: 1156, entries: [{ ...secondEntry, file: first.entries[0].file }],
  });
  assert.throws(() => createDescriptionRevisions(first, undefined, [sharedFile]), /duplicate revision file/);
});

test('the record rejects copy that breaks the card rules or the evidence trail', async () => {
  const valid = await fixture();
  const reseal = (entry) => sealDescriptionRevisions({ issue: 1075, entries: [{ ...valid.entries[0], ...entry }] });
  assert.throws(() => reseal({ after: 'Wanda Maximoff \u2014 reshapes reality.' }), /dash/);
  assert.throws(() => reseal({ after: `${'A'.repeat(141)}. Then more.` }), /too long/);
  assert.throws(() => reseal({ support: '' }), /support is empty/);
  assert.throws(() => reseal({ id: 'marvel-knights-to-planet-x-20' }), /owner attachment/);
  assert.throws(() => reseal({ sources: [{ url: 'https://example.com', retrieved: '2026-11-02' }] }), /bad source/);
  assert.throws(() => reseal({ after: valid.entries[0].before }), /changes nothing/);
  assert.throws(() => sealDescriptionRevisions({ issue: 1075, entries: [valid.entries[0], valid.entries[0]] }),
    /duplicate/);
  assert.throws(() => validateDescriptionRevisions({ ...valid, issue: 1076 }), /digest changed/);
});

const CHAPTER = 'marvel-knights-to-planet-x-07';
const CHAPTER_FILE = 'marvel_knights_to_planet_x_07.json';
const CHAPTER_AFTER = 'Spider-Man turns inward while a stranger asks what his powers really are. Fixture copy follows.';

async function chapterFixture() {
  const { descriptionCopy } = await json('scripts/data/marvel-knights-to-planet-x-lists.json');
  const entries = descriptionCopy.entries.map(({ id, sourceHeading, description }) => ({
    id, sourceHeading, before: description, after: id === CHAPTER ? CHAPTER_AFTER : description,
  }));
  const copy = (side) => entries.map(({ id, sourceHeading, ...rest }) => ({ id, sourceHeading, description: rest[side] }));
  return sealChapterDescriptionRevisions({
    issue: 1075,
    previous: { ownerAttachmentSha256: descriptionCopy.ownerAttachmentSha256, entriesSha256: descriptionCopy.entriesSha256 },
    current: { ownerAttachmentSha256: 'a'.repeat(64), entriesSha256: digestJson(copy('after')) },
    entries,
  });
}

test('the committed chapter record supersedes the ledger copy it replaced and names the current one', async () => {
  const { descriptionCopy } = await json('scripts/data/marvel-knights-to-planet-x-lists.json');
  const { chapters } = descriptionRevisions;
  if (chapters.entries.length === 0) return;
  assert.deepEqual(chapters.current, {
    ownerAttachmentSha256: descriptionCopy.ownerAttachmentSha256, entriesSha256: descriptionCopy.entriesSha256,
  });
  assert.notEqual(chapters.previous.entriesSha256, chapters.current.entriesSha256);
  assert.deepEqual(chapters.entries.map(({ id, sourceHeading, after }) => ({ id, sourceHeading, description: after })),
    descriptionCopy.entries);
});

test('chapter history undoes only the exact superseded attachment copy', async () => {
  const revisions = createDescriptionRevisions(await fixture(), await chapterFixture());
  const catalog = await json('src/data/catalog.json');
  const card = catalog.lists.find(({ id }) => id === CHAPTER);
  const revised = { ...card, description: CHAPTER_AFTER };
  assert.deepEqual(revisions.undoEntry(revised), card);
  assert.equal(revisions.undoEntry(card), card);
  assert.deepEqual(revisions.redoEntry(card), revised);
  const older = { ...card, description: 'Copy an older inverse still has to judge.' };
  assert.equal(revisions.undoEntry(older), older);
  assert.throws(() => revisions.undoEntry({ ...revised, file: 'other.json' }), /chapter file changed/);
  const other = catalog.lists.find(({ id }) => id === 'marvel-knights-to-planet-x-08');
  assert.equal(revisions.undoEntry(other), other, 'An unchanged chapter is left alone.');
  const source = await text(`src/data/${CHAPTER_FILE}`);
  const payload = JSON.parse(source);
  const header = `  "description": ${JSON.stringify(payload.description)},`;
  const applied = source.replace(header, () => `  "description": ${JSON.stringify(CHAPTER_AFTER)},`);
  assert.notEqual(applied, source);
  assert.equal(revisions.undoPayloadText(CHAPTER_FILE, applied), source);
  assert.equal(revisions.undoPayloadText(CHAPTER_FILE, source), source);
});

test('the chapter record rejects copy that is not bound to both attachments', async () => {
  const valid = await chapterFixture();
  const record = { ...valid };
  delete record.sha256;
  const reseal = (change) => sealChapterDescriptionRevisions({ ...record, ...change });
  assert.throws(() => reseal({ previous: { ...record.previous, entriesSha256: 'b'.repeat(64) } }), /Superseded/);
  assert.throws(() => reseal({ current: { ...record.current, entriesSha256: 'b'.repeat(64) } }), /Current chapter copy/);
  assert.throws(() => reseal({ entries: record.entries.map((entry, index) =>
    index === 0 ? { ...entry, id: 'house-of-m' } : entry) }), /not a chapter/);
  assert.throws(() => reseal({ previous: null }), /previous digests/);
  assert.throws(() => sealChapterDescriptionRevisions({ issue: 1075, previous: record.previous, current: null, entries: [] }),
    /supersedes no attachment/);
  assert.throws(() => validateChapterDescriptionRevisions({ ...valid, sha256: 'c'.repeat(64) }), /digest changed/);
});

const VENOM_ID = 'venom-reading-order';
const VENOM_FILE = 'venom_reading_order.json';
const VENOM_BEFORE = "Out of the 1984 Secret Wars comes a black costume that goes on to bond with host after host for decades. Secret Wars and Spider-Man's black costume saga lead to Eddie Brock in Lethal Protector and the years that follow. Most of the closing 2025 and 2026 entries, Queen in Black among them, have no details, covers or Unlimited links.";
const VENOM_AFTER = VENOM_BEFORE.replace('have no details, covers or Unlimited links.', 'have no details or covers.');

test('Venom removes the retired-service wording without changing its comics', async () => {
  const [manifest, catalog, source] = await Promise.all([
    json('src/data/curated-lists.json'), json('src/data/catalog.json'), text(`src/data/${VENOM_FILE}`),
  ]);
  const payload = JSON.parse(source);
  assert.equal(manifest.lists.find(({ id }) => id === VENOM_ID).description, VENOM_AFTER);
  assert.equal(catalog.lists.find(({ id }) => id === VENOM_ID).description, VENOM_AFTER);
  const { description, ...rest } = payload;
  assert.equal(description, VENOM_AFTER);
  const historical = descriptionRevisions.entries.find(({ id }) => id === VENOM_ID);
  assert.equal(digestCanonicalJson(rest), historical.nonDescriptionSha256);
});

test('Venom replays the new wording and both older description revisions', async () => {
  const layer = retiredServiceDescriptionLayer;
  assert.ok(layer, 'The retired-service wording has a separate layer.');
  assert.equal(layer.record.issue, 1785);
  assert.deepEqual(layer.entries, [{ id: VENOM_ID, file: VENOM_FILE, before: VENOM_BEFORE, after: VENOM_AFTER }]);
  const tampered = structuredClone({ ...layer.record, sha256: (await json('scripts/data/retired-service-description-layer.json')).sha256 });
  tampered.entries[0].after = VENOM_BEFORE;
  assert.throws(() => createDescriptionLayer(tampered), /digest changed/);

  const [manifest, source, superseded] = await Promise.all([
    json('src/data/curated-lists.json'), text(`src/data/${VENOM_FILE}`),
    json('scripts/data/creator-name-superseded-description-revisions.json'),
  ]);
  const latest = manifest.lists.find(({ id }) => id === VENOM_ID);
  const historical = descriptionRevisions.entries.find(({ id }) => id === VENOM_ID);
  const creatorCopy = superseded.entries.find(({ id }) => id === VENOM_ID).superseded;
  const before = { ...latest, description: VENOM_BEFORE };
  const original = { ...latest, description: historical.before };
  assert.deepEqual(currentDescriptionLayers.undoEntry(latest), { ...latest, description: creatorCopy });
  assert.deepEqual(currentDescriptionLayers.redoEntry(before), latest);
  assert.deepEqual(descriptionRevisions.undoEntry(latest), original);
  assert.deepEqual(descriptionRevisions.beforeEntry(latest), original);
  assert.deepEqual(descriptionRevisions.afterEntry(original), latest);
  assert.deepEqual(descriptionRevisions.afterEntry(latest), latest);
  assert.deepEqual(descriptionRevisions.redoEntry(original), latest);
  assert.equal(descriptionRevisions.beforeManifest({ lists: [latest] }).lists[0].description, historical.before);
  assert.equal(JSON.parse(descriptionRevisions.beforePayloadText(VENOM_FILE, source)).description, historical.before);
  const priorSource = layer.undoPayloadText(VENOM_FILE, source);
  assert.deepEqual(JSON.parse(priorSource), { ...JSON.parse(source), description: VENOM_BEFORE });
  assert.equal(descriptionRevisions.undoPayloadText(VENOM_FILE, source),
    descriptionRevisions.undoPayloadText(VENOM_FILE, priorSource));
  assert.throws(() => descriptionRevisions.afterEntry({ ...latest, description: 'Unrecorded copy.' }), /unrecorded/);
  assert.throws(() => descriptionRevisions.beforeEntry({ ...latest, out: 'other.json' }), /file changed/);
  assert.throws(() => descriptionRevisions.redoEntry({ ...before, out: 'other.json' }), /file changed/);
  const unrelated = { id: 'another-list', description: VENOM_AFTER };
  assert.equal(currentDescriptionLayers.undoEntry(unrelated), unrelated);
});

test('Venom uses the description planner without accepting altered comics', async () => {
  const layer = retiredServiceDescriptionLayer;
  assert.ok(layer, 'The retired-service wording has a separate layer.');
  const [manifest, source] = await Promise.all([
    json('src/data/curated-lists.json'), text(`src/data/${VENOM_FILE}`),
  ]);
  const previousManifest = layer.undoManifest(manifest);
  const previousSource = layer.undoPayloadText(VENOM_FILE, source);
  const payload = JSON.parse(previousSource);
  const revision = describeDescriptionRevision({
    id: VENOM_ID, file: VENOM_FILE, before: VENOM_BEFORE, after: VENOM_AFTER, support: 'Retired-service wording.',
  }, payload);
  const revisions = createDescriptionRevisions(sealDescriptionRevisions({ issue: 1785, entries: [revision] }));
  const plan = (value) => planDescriptionRevisions({
    revisions, manifest: previousManifest, payloadTexts: new Map([[VENOM_FILE, value]]),
  });
  const output = plan(previousSource);
  assert.deepEqual(output.manifest, manifest);
  assert.equal(output.payloads[0].content, source);
  payload.items[0].title += ' changed';
  assert.throws(() => plan(`${JSON.stringify(payload, null, 2)}\n`), /non-description payload changed/);
});

const AOA_ID = 'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order';
const AOA_FILE = 'the_complete_marvel_reading_order_guide_age_of_apocalypse_reading_order.json';
const AOA_SENTENCE = ' Later entries are placeholders.';

test('Age of Apocalypse drops only its placeholder sentence once item F resolved those rows', async () => {
  const [manifest, catalog, source] = await Promise.all([
    json('src/data/curated-lists.json'), json('src/data/catalog.json'), text(`src/data/${AOA_FILE}`),
  ]);
  const historical = descriptionRevisions.entries.find(({ id }) => id === AOA_ID);
  assert.ok(historical.after.endsWith(AOA_SENTENCE));
  const after = historical.after.slice(0, -AOA_SENTENCE.length);
  assert.equal(manifest.lists.find(({ id }) => id === AOA_ID).description, after);
  assert.equal(catalog.lists.find(({ id }) => id === AOA_ID).description, after);
  assert.equal(JSON.parse(source).description, after);

  const layer = resolvedPlaceholderDescriptionLayer;
  assert.equal(layer.record.issue, 634);
  assert.deepEqual(layer.entries, [{ id: AOA_ID, file: AOA_FILE, before: historical.after, after }]);
  const tampered = structuredClone({ ...layer.record, sha256: (await json('scripts/data/resolved-placeholder-description-layer.json')).sha256 });
  tampered.entries[0].after = `${after} Added.`;
  assert.throws(() => createDescriptionLayer(tampered), /digest changed/);

  const latest = manifest.lists.find(({ id }) => id === AOA_ID);
  const prior = { ...latest, description: historical.after };
  const original = { ...latest, description: historical.before };
  assert.deepEqual(currentDescriptionLayers.redoEntry(prior), latest);
  assert.deepEqual(descriptionRevisions.beforeEntry(latest), original);
  assert.deepEqual(descriptionRevisions.afterEntry(original), latest);
  assert.deepEqual(descriptionRevisions.redoEntry(original), latest);
  assert.deepEqual(descriptionRevisions.undoEntry(latest), original);
  assert.deepEqual(JSON.parse(layer.undoPayloadText(AOA_FILE, source)), { ...JSON.parse(source), description: historical.after });
  assert.equal(descriptionRevisions.undoPayloadText(AOA_FILE, source),
    descriptionRevisions.undoPayloadText(AOA_FILE, layer.undoPayloadText(AOA_FILE, source)));
  const venom = manifest.lists.find(({ id }) => id === VENOM_ID);
  assert.deepEqual(layer.undoEntry(venom), venom);
});
