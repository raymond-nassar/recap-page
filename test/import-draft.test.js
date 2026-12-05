import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DRAFT_FORMAT, DRAFT_VERSION, sourceOccurrences, validateImportDraft,
  importProjection, occurrenceIssue, pendingOutcome, listSignature,
} from '../src/js/lib/importDraft.js';
import {
  createEmptyState, createList, addIssuesToList, markRead, normalizeIssue, MAX_BACKUP_BYTES,
  publishImportOccurrences, pendingIssueIds, exportBackup, validateBackup, hydrationOrder, upsertIssue,
} from '../src/js/lib/model.js';
import { appViewerUrl, viewerKey } from '../src/js/lib/marvelComicsAppUrl.js';
import { IMPORT_DRAFT_KEY, ImportDraftStore, KEY, Store } from '../src/js/storage.js';

function sample(rawText = '# Raw\r\n\r\nprose\r\n- [x] [One](https://www.marvel.com/comics/issue/1/)\r\n- [ ] Two\u00a0#2\r\n') {
  return {
    format: DRAFT_FORMAT, version: DRAFT_VERSION, rawText, occurrences: sourceOccurrences(rawText),
    incarnation: 'local', revision: 'r1', previousSources: [],
    destination: { id: 'dest', created: 1, name: 'Raw', newList: true, prefix: [] },
    expected: null, readerToken: null, paused: false, pending: null,
  };
}

test('draft validator preserves verbatim physical provenance and refuses invalid or over-limit input', () => {
  const draft = sample();
  const restored = validateImportDraft(JSON.stringify(draft));
  assert.equal(restored.rawText, draft.rawText);
  const legacy = sample('- [x] [Saved reader](https://read.marvel.com/#/book/129648)\n- [ ] [Old invalid link](https://read.marvel.com/)');
  legacy.occurrences = sourceOccurrences(legacy.rawText, { legacyReaderLinks: true });
  assert.deepEqual(validateImportDraft(JSON.stringify(legacy)), legacy, 'previously saved drafts restore without rewriting identity or provenance');
  const fresh = sample(legacy.rawText);
  assert.equal(fresh.occurrences[0].issueId, undefined);
  assert.equal(fresh.occurrences[0].read, true);
  assert.deepEqual(validateImportDraft(JSON.stringify(fresh)), fresh);
  assert.deepEqual(restored.occurrences.map((row) => [row.index, row.line]), [[0, 4], [1, 5]]);
  for (const mutate of [
    (value) => { value.version = 2; },
    (value) => { value.occurrences[1].line = 9; },
    (value) => { value.occurrences[1].choice = { issueId: 0 }; },
    (value) => { value.destination.prefix = [1, 1]; },
    (value) => { value.pending = { indices: [999] }; },
    (value) => { value.occurrences = Array(250001).fill(value.occurrences[0]); },
  ]) {
    const value = structuredClone(draft);
    mutate(value);
    assert.throws(() => validateImportDraft(JSON.stringify(value)));
  }
  assert.throws(() => validateImportDraft(' '.repeat(MAX_BACKUP_BYTES + 1)), /limit/);
  assert.throws(() => sourceOccurrences('- [ ] [Overflow](https://www.marvel.com/comics/issue/999999999999999999/)'), /identity/);
});

test('historical annotated checklist drafts retain their source and selections', () => {
  const annotation = '<!-- mrt:legacy-identity-key=Old%20Title -->';
  const draft = sample(`- [ ] Repaired ${annotation}\n- [x] [Reader](https://read.marvel.com/#/book/129648)`);
  assert.equal(draft.occurrences[0].title, 'Repaired', 'new imports display the repaired title');
  draft.occurrences = sourceOccurrences(draft.rawText, { legacyReaderLinks: true });
  draft.occurrences[0].title = `Repaired ${annotation}`;
  draft.occurrences[0].choice = normalizeIssue({ issueId: 7, title: 'Chosen' });
  draft.occurrences[0].applied = true;
  assert.deepEqual(validateImportDraft(JSON.stringify(draft)), draft);
  const altered = structuredClone(draft);
  altered.occurrences[0].title += ' changed';
  assert.throws(() => validateImportDraft(JSON.stringify(altered)), /source was changed/);

  const formatted = sample('- [ ] Repaired <!-- mrt:legacy-identity-**key=Old%20Title** -->');
  formatted.occurrences[0].title = `Repaired ${annotation}`;
  assert.deepEqual(validateImportDraft(JSON.stringify(formatted)), formatted);

  const annotationOnly = sample(`- [ ] ${annotation}`);
  annotationOnly.occurrences = [{
    title: annotation, url: null, read: false, index: 0, section: null, line: 1, choice: null, applied: false,
  }];
  assert.deepEqual(validateImportDraft(JSON.stringify(annotationOnly)), annotationOnly);
});

test('a resolved annotated source saves a clean issue title without changing its source occurrence', () => {
  const raw = '- [ ] [Repaired <!-- mrt:legacy-identity-key=Old%20Title -->](https://www.marvel.com/comics/issue/7/)';
  const entry = sourceOccurrences(raw, { preserveLegacyIdentityAnnotations: true })[0];
  assert.match(entry.title, /mrt:legacy-identity-key/);
  const issue = occurrenceIssue(entry);
  assert.equal(issue.issueId, 7);
  assert.equal(issue.title, 'Repaired');
});

test('a pasted app viewer identity survives import projection and publication', () => {
  const rawText = `- [x] [Runaways (2015) #1](${appViewerUrl('12618')})`;
  const draft = sample(rawText);
  const validated = validateImportDraft(JSON.stringify(draft));
  const issue = occurrenceIssue(validated.occurrences[0]);
  const state = publishImportOccurrences(
    createEmptyState(),
    { destination: { id: 'imported', name: 'Imported', created: 1, newList: true, prefix: [] }, occurrences: validated.occurrences },
    [issue],
    [0],
    123,
  ).state;

  assert.equal(issue.issueId, viewerKey('12618'));
  assert.equal(issue.appViewer, '12618');
  assert.deepEqual(state.lists.imported.itemIds, [viewerKey('12618')]);
  assert.equal(state.issues[viewerKey('12618')].appViewer, '12618');
  assert.equal(state.read[viewerKey('12618')], 123);
});

test('pending outcome requires unchanged before token and never replays a completed marker after deliberate unread', () => {
  const draft = sample('- [x] [One](https://www.marvel.com/comics/issue/1/)\n- [ ] Gap');
  let before = createList(createEmptyState(), { id: 'dest', name: 'Dest' });
  before = addIssuesToList(before, 'dest', [{ issueId: 1, title: 'One' }]).state;
  draft.destination = { ...draft.destination, created: before.lists.dest.created, newList: false, prefix: [1] };
  draft.expected = listSignature(before.lists.dest);
  const after = markRead(before, 1, true, 10);
  draft.pending = {
    indices: [0], at: 10, before: importProjection(before, draft, [0]),
    after: importProjection(after, draft, [0]), beforeToken: 'before', beforeAbsent: false,
  };
  assert.equal(pendingOutcome(draft, before, 'before', false), 'before');
  assert.equal(pendingOutcome(draft, after, 'after', false), 'after');
  assert.equal(pendingOutcome(draft, markRead(after, 1, false), 'unread', false), 'unknown');
  assert.equal(pendingOutcome(draft, before, null, false), 'unknown');
  assert.equal(pendingOutcome(draft, createEmptyState(), 'other', false), 'unknown');
  assert.equal(after.read[1], 10);
});
// A complete backup, for the refusal pins below and nothing else.
async function completeBackupText() {
  const { createCompleteBackup } = await import('../src/js/lib/completeBackup.js');
  const { createEmptyState: empty, exportBackup: exported } = await import('../src/js/lib/model.js');
  const reader = exported(empty());
  delete reader.exportedAt;
  const settings = { covers: true, theme: 'system', filter: 'all', readingShortcut: true, hideDescriptions: true, sidebarCollapsed: null };
  return (await createCompleteBackup({ reader, history: { format: 'recap-page-list-history', version: 1, records: [] }, settings, draft: null })).text;
}

// Characterization pin, exempt from fail-first by name: the import-draft restore is unchanged since
// 4.2.0 and already refuses a complete backup by its format, without a write.
test('the import-draft restore refuses a complete backup file and writes nothing', async () => {
  const map = new Map();
  const storage = { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: (key) => map.delete(key) };
  const reader = new Store({ storage });
  reader.load();
  const draft = new ImportDraftStore({ reader, locks: { request: async (_name, operation) => operation() } });
  const result = await draft.restore(await completeBackupText(), draft.capture());
  assert.deepEqual([result.ok, result.changed, result.invalid], [false, false, true]);
  assert.match(result.error, /not a supported import draft file/);
  assert.equal(map.size, 0);
});

test('CBL publishes only selected comics, preserves positions and read marks, and retains source after reload', async () => {
  const map = new Map();
  const storage = { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
  const reader = new Store({ storage });
  const locks = { request: async (_name, operation) => operation() };
  reader.load();
  reader.update((state) => {
    const listed = createList(state, { id: 'existing', name: 'Existing', description: 'Kept' });
    const added = addIssuesToList(listed, 'existing', [{
      issueId: 7, title: 'Held comic', number: '1', seriesName: 'Held series (2021)', hydrated: true,
    }]);
    return upsertIssue(markRead(added.state, 7, true, 12), { issueId: 8, title: 'Unlisted comic', source: 'import' });
  });
  const draft = new ImportDraftStore({ reader, locks });
  const row = { series: 'Fixture', number: '1', start: '2021', year: '2022', lossy: false, nonMarvel: false };
  const source = { filename: 'Fixture.cbl', name: 'Fixture', date: '2026-11-30', description: 'Synthetic source sentence.' };
  const rows = [row, { ...row, number: '2' }, row];
  const original = storage.getItem(KEY);

  const saved = await draft.startCbl({ source, rows });
  assert.equal(saved.ok, true);
  assert.equal(saved.readerSaved, false);
  assert.equal(storage.getItem(KEY), original, 'an entirely unmatched source stays a draft');
  const reloaded = new ImportDraftStore({ reader, locks });
  assert.equal(reloaded.error, null);
  assert.equal(reloaded.draft.occurrences.length, 3);
  const savedDraft = reloaded.exportText();
  const refused = await reloaded.startCbl({ source, rows: [] });
  assert.equal(refused.ok, false);
  assert.equal(storage.getItem(KEY), original);
  assert.equal(storage.getItem(IMPORT_DRAFT_KEY), savedDraft);
  const issue = { issueId: 7, title: 'Fixture (2021) #1', number: '1', source: 'curated' };
  const result = await reloaded.resolve(2, issue, reloaded.capture());
  assert.equal(result.ok, true);
  const { listId } = result;
  assert.notEqual(listId, 'existing');
  assert.equal(reader.state.lists[listId].name, 'Fixture');
  assert.equal(reader.state.lists[listId].description, source.description);
  assert.equal(reader.state.read[7], 12);
  assert.equal(reader.state.issues[7].title, 'Held comic');
  assert.equal(reader.state.lists.existing.description, 'Kept');
  reader.update((state) => ({
    ...state, lists: { ...state.lists, [listId]: { ...state.lists[listId], description: 'Edited' } },
  }));
  await reloaded.resume();
  const chosen = await reloaded.resolve(1, {
    issueId: 8, title: 'Fixture (2021) #2', number: '2', source: 'cbl',
  }, reloaded.capture());
  assert.equal(chosen.ok, true);
  assert.equal(reader.state.issues[8].title, 'Unlisted comic');
  assert.deepEqual(hydrationOrder(reader.state, 'existing'), [], 'another list cannot queue newly admitted CBL results');
  const readerBackup = validateBackup(exportBackup(reader.state));
  assert.equal(readerBackup.ok, true);
  assert.equal(readerBackup.state.lists[listId].description, 'Edited');
  assert.equal(readerBackup.state.read[7], 12);
  assert.deepEqual(hydrationOrder(readerBackup.state, 'existing'), []);

  const restoredBytes = new Map();
  const separateTarget = new Store({ storage: {
    getItem: (key) => restoredBytes.get(key) ?? null, setItem: (key, value) => restoredBytes.set(key, value),
  } });
  separateTarget.load();
  const separate = new ImportDraftStore({ reader: separateTarget, locks });
  const separateResult = await separate.restore(reloaded.exportText(), separate.capture());
  assert.equal(separateResult.ok, true);
  assert.equal(separate.draft.paused, true);
  assert.equal(separate.draft.rawText, reloaded.draft.rawText);
  assert.deepEqual(separate.draft.occurrences, reloaded.draft.occurrences);

  const { captureCompleteBackup, parseCompleteBackup, prepareCompleteRestore } = await import('../src/js/lib/completeBackup.js');
  const complete = await captureCompleteBackup({ storage, importDraft: reloaded });
  const backup = await parseCompleteBackup(complete.text);
  const prepared = prepareCompleteRestore({ backup, storage: separateTarget.storage, isExclusive: () => true });
  const completeDraft = JSON.parse(prepared.owners.at(-1).value);
  assert.equal(completeDraft.paused, true);
  assert.equal(completeDraft.rawText, reloaded.draft.rawText);
  assert.deepEqual(completeDraft.occurrences, reloaded.draft.occurrences);
  await reloaded.resolve(0, issue, reloaded.capture());
  assert.deepEqual(reader.state.lists[listId].itemIds, [7, 8]);
  assert.equal(reader.state.lists[listId].description, 'Edited');
  assert.deepEqual(pendingIssueIds(reader.state), []);
  reader.load();
  assert.deepEqual(pendingIssueIds(reader.state), []);
  const stored = JSON.parse(storage.getItem(IMPORT_DRAFT_KEY));
  assert.deepEqual(stored.occurrences.map(({ applied, read, url }) => [applied, read, url]), [
    [true, false, null], [true, false, null], [true, false, null],
  ]);
  stored.rawText = stored.rawText.replace('- [ ]', '- [x]');
  assert.throws(() => validateImportDraft(JSON.stringify(stored)));
});

test('complete restore binds only the destination its draft published, so Resume finishes it', async () => {
  const { captureCompleteBackup, parseCompleteBackup, prepareCompleteRestore, restorePlan } = await import('../src/js/lib/completeBackup.js');
  const locks = { request: async (_key, fn) => fn() };
  const fixture = () => {
    const values = new Map();
    const storage = { getItem: (k) => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: (k) => values.delete(k) };
    const reader = new Store({ storage });
    reader.load();
    return { storage, reader, draft: new ImportDraftStore({ reader, locks }) };
  };
  const row = { series: 'Fixture', number: '1', start: '2021', year: null, lossy: false, nonMarvel: false };
  const source = { filename: 'Fixture.cbl', name: 'Fixture', date: '2026-12-01', description: 'Synthetic source.' };
  const a = fixture();
  await a.draft.startCbl({ source, rows: [row, { ...row, number: '2' }] });
  await a.draft.resolve(0, { issueId: 7, title: 'Fixture #1', number: '1', source: 'cbl' }, a.draft.capture());
  const listId = a.draft.draft.destination.id;
  const restoreInto = async (edit) => {
    if (edit) a.reader.update(edit);
    const backup = await parseCompleteBackup((await captureCompleteBackup({ storage: a.storage, importDraft: a.draft })).text);
    const b = fixture();
    const prepared = prepareCompleteRestore({ backup, storage: b.storage, isExclusive: () => true });
    assert.equal(restorePlan(prepared, backup).components.length, 4, 'the journal verifies against its backup');
    for (const owner of prepared.owners) for (const effect of owner.effects) {
      if (effect.value === null) b.storage.removeItem(effect.key); else b.storage.setItem(effect.key, effect.value);
    }
    b.reader.load();
    b.draft.load();
    return b;
  };

  const b = await restoreInto();
  assert.deepEqual(b.reader.state.lists[listId].itemIds, [7]);
  assert.equal(b.draft.draft.paused, true);
  const resumed = await b.draft.resume();
  assert.equal(resumed.ok, true, resumed.error);
  assert.equal(b.draft.draft.paused, false);
  const finished = await b.draft.resolve(1, { issueId: 8, title: 'Fixture #2', number: '2', source: 'cbl' }, b.draft.capture());
  assert.equal(finished.ok, true, finished.error);
  assert.deepEqual(b.reader.state.lists[listId].itemIds, [7, 8]);

  const edited = await restoreInto((state) => ({
    ...state, lists: { ...state.lists, [listId]: { ...state.lists[listId], itemIds: [7, 9] } },
  }));
  assert.deepEqual(edited.reader.state.lists[listId].itemIds, [7, 9]);
  const refused = await edited.draft.resume();
  assert.equal(refused.ok, false);
  assert.match(refused.error, /deleted, replaced or edited/);
  assert.deepEqual(edited.reader.state.lists[listId].itemIds, [7, 9], 'an edited destination is never overwritten');
});

test('complete restore after an interrupted recovery keeps the unapplied choice for Resume', async () => {
  const { captureCompleteBackup, parseCompleteBackup, prepareCompleteRestore, restorePlan } = await import('../src/js/lib/completeBackup.js');
  const locks = { request: async (_key, fn) => fn() };
  const fail = { reader: false, draft: false };
  const values = new Map();
  const storage = {
    getItem: (k) => values.get(k) ?? null,
    setItem: (k, v) => {
      if ((k === KEY && fail.reader) || (k === IMPORT_DRAFT_KEY && fail.draft)) throw new Error('quota');
      values.set(k, v);
    },
    removeItem: (k) => values.delete(k),
  };
  const open = (store) => {
    const reader = new Store({ storage: store });
    reader.load();
    return { reader, draft: new ImportDraftStore({ reader, locks }) };
  };
  const row = { series: 'Fixture', number: '1', start: '2021', year: null, lossy: false, nonMarvel: false };
  const source = { filename: 'Fixture.cbl', name: 'Fixture', date: '2026-12-01', description: 'Synthetic source.' };
  const a = open(storage);
  await a.draft.startCbl({ source, rows: [row, { ...row, number: '2' }] });
  await a.draft.resolve(0, { issueId: 7, title: 'Fixture #1', number: '1', source: 'cbl' }, a.draft.capture());
  const listId = a.draft.draft.destination.id;

  fail.reader = true;
  const failed = await a.draft.resolve(1, { issueId: 8, title: 'Fixture #2', number: '2', source: 'cbl' }, a.draft.capture());
  fail.reader = false;
  assert.equal(failed.ok, false);
  assert.ok(a.draft.draft.pending, 'the failed reader write leaves the choice pending');
  await assert.rejects(captureCompleteBackup({ storage, importDraft: a.draft }), 'a pending draft is not backed up');

  const draftWrite = storage.setItem;
  let writes = 0;
  storage.setItem = (k, v) => {
    if (k === IMPORT_DRAFT_KEY && ++writes === 2) throw new Error('quota');
    draftWrite(k, v);
  };
  const interrupted = await a.draft.resume();
  storage.setItem = draftWrite;
  assert.equal(interrupted.ok, false, 'Resume cleared pending, then its next checkpoint failed');

  const reopened = open(storage);
  assert.equal(reopened.draft.draft.pending, null);
  assert.deepEqual(reopened.draft.draft.occurrences.map((e) => [e.choice?.issueId ?? null, e.applied]), [[7, true], [8, false]]);
  assert.deepEqual(reopened.reader.state.lists[listId].itemIds, [7]);
  const backup = await parseCompleteBackup((await captureCompleteBackup({ storage, importDraft: reopened.draft })).text);

  const control = await reopened.draft.resume();
  assert.equal(control.ok, true, control.error);
  assert.deepEqual(reopened.reader.state.lists[listId].itemIds, [7, 8], 'the source itself recovers on Resume');

  const target = new Map();
  const targetStorage = { getItem: (k) => target.get(k) ?? null, setItem: (k, v) => target.set(k, v), removeItem: (k) => target.delete(k) };
  const prepared = prepareCompleteRestore({ backup, storage: targetStorage, isExclusive: () => true });
  assert.equal(restorePlan(prepared, backup).components.length, 4);
  for (const owner of prepared.owners) for (const effect of owner.effects) {
    if (effect.value === null) targetStorage.removeItem(effect.key); else targetStorage.setItem(effect.key, effect.value);
  }
  const b = open(targetStorage);
  assert.notEqual(b.draft.draft.expected, null, 'the restored destination is bound');
  assert.deepEqual(b.reader.state.lists[listId].itemIds, [7]);
  const resumed = await b.draft.resume();
  assert.equal(resumed.ok, true, resumed.error);
  assert.deepEqual(b.reader.state.lists[listId].itemIds, [7, 8], 'Resume publishes the retained choice');
});

test('CBL strict offline matches require unique exact IDs and present exact years', async () => {
  const {
    decodeCbl, indexCblCatalog, matchCblCatalog, MAX_CBL_BYTES,
  } = await import('../src/js/lib/cblImport.js');
  const text = '<ReadingList/>';
  assert.equal(decodeCbl(new TextEncoder().encode(text)).text, text);
  assert.equal(decodeCbl(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')])).text, text);
  assert.throws(() => decodeCbl(new Uint8Array(MAX_CBL_BYTES + 1)));
  assert.throws(() => decodeCbl(Uint8Array.of(0xc3, 0x28)));
  assert.throws(() => decodeCbl(Buffer.from(text, 'utf16le')));
  const item = { issueId: 7, title: 'Fixture (2021) #1', seriesName: 'Fixture (2021)', number: '1', onSale: '2022-01-01' };
  const source = { series: 'Fixture', number: '1', start: '2021', year: '2022', lossy: false, nonMarvel: false };
  const index = indexCblCatalog([item, item, { ...item, issueId: 8, seriesName: 'Fixture (2020)' }]);
  assert.equal(matchCblCatalog(source, index, true).automatic.issueId, 7);
  assert.equal(matchCblCatalog(source, index, false).automatic, null);
  for (const changes of [{ start: null }, { start: '2020' }, { year: '2023' }, { lossy: true }, { nonMarvel: true }]) {
    const effective = changes.start === '2020' ? { ...changes, year: '2023' } : changes;
    assert.equal(matchCblCatalog({ ...source, ...effective }, index, true).automatic, null);
  }
  assert.equal(matchCblCatalog(source, indexCblCatalog([item, { ...item, issueId: 8 }]), true).automatic, null);
});

test('CBL Find match uses service-safe series and number without changing the source identity', async () => {
  const { cblIssueQuery } = await import('../src/js/lib/cblImport.js');
  const row = { series: 'Daredevil', number: '162', start: '1964', year: null, lossy: false, nonMarvel: false };
  for (const [series, number, expected] of [
    ['Daredevil', '162', 'Daredevil 162'],
    ['Marvel Graphic Novel', '24', 'Marvel Graphic Novel 24'],
    ['New Avengers Annual', '1', 'New Avengers Annual 1'],
    ["Deadpool's Secret Secret Wars", '1', 'Deadpool s Secret Secret Wars 1'],
    ['Fantastic ["Four"] (Special)', '1', 'Fantastic Four Special 1'],
    ['Uncanny X-Men/Fantastic Four Annual', '1', 'Uncanny X-Men Fantastic Four Annual 1'],
    ['Cable & Deadpool', '1', 'Cable & Deadpool 1'],
    ['A+X', '1', 'A+X 1'],
    ['Avengers', '1/2', 'Avengers 1 2'],
  ]) {
    const source = { ...row, series, number };
    const before = { ...source };
    assert.equal(cblIssueQuery(source), expected);
    assert.deepEqual(source, before);
  }
  for (const changes of [{ series: '' }, { number: '' }, { lossy: true }, { nonMarvel: true }]) {
    assert.equal(cblIssueQuery({ ...row, ...changes }), null);
  }
});

test('CBL series lookup waits for consent, batches exact pairs, and discards stale results', async () => {
  const { encodeCblSource } = await import('../src/js/lib/cblImport.js');
  const { runCblLookup } = await import('../src/js/lib/cblLookup.js');
  const row = { series: 'Fixture', number: '1', start: '2021', year: null, lossy: false, nonMarvel: false };
  const rawText = encodeCblSource({
    filename: 'Private.cbl', name: 'Private', date: '2026-11-30', description: 'Synthetic source sentence.',
  }, [row, { ...row, number: '2' }, ...Array.from({ length: 100 }, (_, i) => ({ ...row, series: `Title ${i}` }))]);
  const draft = sample(rawText);
  draft.destination.name = 'Private';
  const calls = [];
  let current = true;
  const options = {
    locks: { request: async (_name, _options, operation) => operation({}) },
    isCurrent: () => current,
    service: {
      baseUrl: 'https://example.test/v1',
      searchCblIssues: async (query) => {
        calls.push(query);
        const items = Array.from({ length: 9 }, (_, i) => ({
          issueId: i + 1, title: 'Fixture (2021) #1', seriesName: 'Fixture (2021)', number: '1',
        }));
        return { items, partial: false };
      },
    },
  };
  const canceled = await runCblLookup(draft, { ...options, confirm: async () => false });
  assert.equal(canceled.phase, 'cancelled');
  assert.deepEqual(calls, []);
  const completed = await runCblLookup(draft, {
    ...options,
    confirm: async ({ baseUrl, queries, skipped }) => {
      assert.equal(baseUrl, options.service.baseUrl);
      assert.equal(queries.length, 100);
      assert.deepEqual(queries[0], { series: 'Fixture', year: '2021' });
      assert.equal(skipped, 1);
      assert.deepEqual(calls, []);
      return true;
    },
  });

  assert.equal(completed.phase, 'partial');
  assert.equal(completed.candidates.get(0).length, 8);
  assert.equal(completed.candidates.has(1), false);
  assert.equal(calls.length, 100);
  assert.equal(calls[0], 'Fixture 2021');
  assert.ok(calls.every((query) => !query.includes('#') && !query.includes('Private')));
  const stale = await runCblLookup(draft, {
    ...options,
    confirm: async () => true,
    service: {
      ...options.service,
      searchCblIssues: async () => { current = false; return { items: [], partial: false }; },
    },
  });
  assert.equal(stale.phase, 'stale');
  assert.equal(stale.candidates.size, 0);
});

test('CBL review distinguishes completed, incomplete and unattempted positions without touching the draft', async () => {
  const { encodeCblSource } = await import('../src/js/lib/cblImport.js');
  const { runCblLookup } = await import('../src/js/lib/cblLookup.js');
  const rows = ['Choice', 'Empty', 'Limited', 'Failure', 'Later'].map((series) => ({
    series, number: '1', start: '2021', year: null, lossy: false, nonMarvel: false,
  }));
  const draft = sample(encodeCblSource({ filename: null, name: 'Test', date: '2026-12-04', description: 'Fixture.' }, rows));
  const before = structuredClone(draft);
  const calls = [];
  const opts = {
    locks: { request: async (_key, _opts, run) => run({}) },
    isCurrent: () => true,
    service: { baseUrl: 'https://example.test', searchCblIssues: async (q) => {
      calls.push(q);
      if (q === 'Failure 2021') throw new TypeError('Fixture service offline');
      const items = q === 'Choice 2021' ? [{ issueId: 7, number: '1', title: 'Choice #1', seriesName: 'Choice (2021)' }] : [];
      return { items, partial: q === 'Limited 2021' };
    } },
  };
  const cancelled = await runCblLookup(draft, { ...opts, confirm: async () => false });
  assert.deepEqual(calls, []);
  assert.deepEqual(cancelled.outcomes, new Map());
  const result = await runCblLookup(draft, { ...opts, confirm: async () => true });
  assert.equal(result.phase, 'failed');
  assert.deepEqual([...result.outcomes], [[0, 'choice'], [1, 'empty'], [2, 'incomplete'], [3, 'incomplete']]);
  assert.equal(result.candidates.get(0)[0].issueId, 7);
  assert.deepEqual(calls, ['Choice 2021', 'Empty 2021', 'Limited 2021', 'Failure 2021']);
  assert.deepEqual(draft, before);
});

test('CBL lookup uses service-safe queries but filters candidates by unchanged exact identities', async () => {
  const { encodeCblSource } = await import('../src/js/lib/cblImport.js');
  const { runCblLookup } = await import('../src/js/lib/cblLookup.js');
  for (const [series, query] of [
    ["Deadpool's Secret Secret Wars", 'Deadpool s Secret Secret Wars 2021'],
    ['Marvel: 1602', 'Marvel 1602 2021'],
    ['Ms. Marvel', 'Ms Marvel 2021'],
    ['Uncanny X-Men/Fantastic Four Annual', 'Uncanny X-Men Fantastic Four Annual 2021'],
    ['Fantastic ["Four"] (Special)', 'Fantastic Four Special 2021'],
    ['Cable & Deadpool', 'Cable & Deadpool 2021'],
    ['A+X', 'A+X 2021'],
  ]) {
    const row = { series, number: '1', start: '2021', year: '2022', lossy: false, nonMarvel: false };
    const draft = sample(encodeCblSource({
      filename: 'Fixture.cbl', name: 'Fixture', date: '2026-12-01', description: 'Synthetic source.',
    }, [row, { ...row, start: null, number: '2' }]));
    const issue = { issueId: 7, title: `${series} (2021) #1`, seriesName: `${series} (2021)`, number: '1', onSale: '2022-01-01' };
    const calls = [];
    const result = await runCblLookup(draft, {
      locks: { request: async (_name, _options, operation) => operation({}) },
      confirm: async () => true,
      isCurrent: () => true,
      service: {
        baseUrl: 'https://example.test/v1',
        searchCblIssues: async (q) => {
          calls.push(q);
          return { partial: false, items: [
            issue,
            { ...issue, issueId: 8, seriesName: 'Another series (2021)' },
            { ...issue, issueId: 9, number: '3' },
            { ...issue, issueId: 10, seriesName: `${series} (2020)` },
            { ...issue, issueId: 11, onSale: '2023-01-01' },
            { ...issue, issueId: 12, number: '2' },
          ] };
        },
      },
    });
    assert.equal(result.phase, 'complete');
    assert.deepEqual(calls, [query, query.replace(/2021$/, '2022')]);
    assert.deepEqual(result.candidates.get(0)?.map((item) => item.issueId), [7], series);
    assert.deepEqual(result.candidates.get(1)?.map((item) => item.issueId), [12], series);
  }
});

test('CBL file preflight refuses a different extension or oversized file before reading bytes', async () => {
  const { readCblFile } = await import('../src/js/lib/cblImport.js');
  for (const [name, size, error] of [['not-cbl.xml', 16, /cbl-filename/], ['large.cbl', 2_000_001, /cbl-size/]]) {
    let read = false;
    await assert.rejects(() => readCblFile({ name, size, arrayBuffer() { read = true; } }), error);
    assert.equal(read, false);
  }
});

test('CBL catalog aliases suggest only the documented numbered continuation and never add it', async () => {
  const { loadCblCatalog, matchCblCatalog } = await import('../src/js/lib/cblImport.js');
  const row = { series: 'Journey into Mystery', start: '1952', number: '126', year: null, lossy: false, nonMarvel: false };
  const thor = { issueId: 7, title: 'Thor (1966) #126', seriesName: 'Thor (1966)', number: '126' };
  const zero = { ...thor, issueId: 1, title: 'Another Thor #125', number: '125' };
  const files = [];
  const fetchImpl = async (url) => {
    files.push(url);
    return Response.json({ items: [thor, zero] });
  };
  const index = await loadCblCatalog([row], [{ file: 'fixture.json' }, { file: 'fixture.json' }], { fetchImpl });
  await assert.rejects(loadCblCatalog([row], [{ file: '../fixture.json' }], { fetchImpl }), /cbl-catalog-file/);
  assert.deepEqual(files, ['./data/fixture.json']);
  assert.equal(index.size, 1, 'keep only the identity requested by the draft');
  const match = matchCblCatalog(row, index, true);
  assert.equal(match.automatic, null);
  assert.deepEqual(match.suggestions.map((issue) => issue.issueId), [7]);
  assert.deepEqual(matchCblCatalog({ ...row, number: '125' }, index, false).suggestions, []);
});
