import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  completeRestoreQuestion, createDataView, eraseDialogBody, eraseOutcome, keepCurrentQuestion,
  revealReportedDisclosures,
} from '../src/js/views/data.js';
import {
  cloudBackupStatus, cloudCardStatus, cloudEraseNote, cloudSyncQuestion, createCloudBackupView,
  createCloudSyncPrompt, renderCloudCopy,
} from '../src/js/views/cloud.js';
import { createEmptyState, createList, exportBackup } from '../src/js/lib/model.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// A cache warning written at startup into closed Advanced would be announced and never seen.
test('a closed settings section opens when one of its reports is written, and stays as left otherwise', () => {
  const observers = [];
  class Observer {
    constructor(callback) { this.callback = callback; observers.push(this); }
    observe() {}
  }
  const quiet = { childNodes: [] };
  const report = { childNodes: [] };
  const withReport = { open: false, querySelectorAll: () => [quiet, report] };
  const withoutReports = { open: false, querySelectorAll: () => [] };
  const doc = {
    defaultView: { MutationObserver: Observer },
    querySelectorAll: () => [withReport, withoutReports],
  };

  revealReportedDisclosures(doc);
  assert.equal(withReport.open, false, 'an empty report should leave the section closed');
  report.childNodes.push({});
  for (const observer of observers) observer.callback();
  assert.equal(withReport.open, true);
  assert.equal(withoutReports.open, false);
});

// -- pure exports importable from data.js --

test('eraseDialogBody and eraseOutcome are importable from the data view module', () => {
  assert.equal(typeof eraseDialogBody, 'function');
  assert.equal(typeof eraseOutcome, 'function');
  assert.match(eraseDialogBody([]), /^This clears all lists, notes, comic ratings, reading progress/);
  assert.equal(eraseOutcome(false, []), 'All local data erased.');
});

test('iOS recovery questions name app-local storage and avoid tab-specific instructions', () => {
  assert.match(eraseDialogBody(null, { isIos: true }), /This app cannot list its other saved copies/);
  assert.doesNotMatch(eraseDialogBody(null, { isIos: true }), /browser/i);
  const outcome = eraseOutcome(true, null, { isIos: true, currentFacts: true });
  assert.match(outcome, /saved in this app/);
  assert.match(outcome, /This app will not list/);
  assert.doesNotMatch(outcome, /browser/i);
  const uncheckedErase = eraseOutcome(false, [], { isIos: true, readerChanged: null });
  assert.match(uncheckedErase, /Close and reopen the app/);
  assert.doesNotMatch(uncheckedErase, /browser|reload/i);
  const question = keepCurrentQuestion({ download: 'raw' }, { isIos: true });
  assert.match(question, /data this app holds now/);
  assert.doesNotMatch(question, /browser/i);
  const restore = completeRestoreQuestion({ lists: 1, records: 1, draft: false }, { isIos: true });
  assert.match(restore, /Close other copies of Recap Page/);
  assert.doesNotMatch(restore, /\btabs\b|\bwindows\b/i);
});

// -- construction uniqueness --

test('main constructs Data once with no controller or forbidden dependency', () => {
  const main = readFileSync(join(ROOT, 'src/js/main.js'), 'utf8');
  const source = readFileSync(join(ROOT, 'src/js/views/data.js'), 'utf8');

  assert.match(main, /const dataView = createDataView\(\{/);
  assert.match(main, /dataView\.wire\(\)/);
  // data.js must not import the controller, Store, MarvelApi, ResponseCache, Hydrator,
  // SynopsisRunner, or concrete sibling views. The backticked citation of storage.js in
  // a comment is not an import.
  assert.doesNotMatch(source, /\bfrom\s+['"].*(?:main|storage|api|cache|hydrate|synopsis)\.js['"]/);
  assert.doesNotMatch(source, /\bimport\b.*(?:main|storage|api|cache|hydrate|synopsis)\.js/);
  assert.doesNotMatch(source, /views\/(?:home|library|progress|issue|catalog|preview|add)\.js/);
  assert.doesNotMatch(source, /new Store|new MarvelApi|new ResponseCache|new RateLimiter|new Hydrator|new SynopsisRunner/);
});

// -- callback delegation --

test('wire delegates settings form submission to onApiBaseSubmit', () => {
  const calls = [];
  const nodes = stubElements();
  const view = createDataView({
    elements: () => nodes,
    getApiBase: () => 'https://example.com',
    getSalvageCopies: () => [],
    hasPreRestoreSnapshot: () => false,
    isAllowedApiBase: () => true,
    backupFileRefusal: () => null,
    askConfirm: async () => false,
    notify: () => {},
    onExportJson: () => {},
    onExportMarkdown: () => {},
    onRestore: () => ({ ok: true, errors: [] }),
    onUndoRestore: () => ({ ok: true, errors: [] }),
    onSetCovers: () => {},
    onSetTheme: () => {},
    onCheckLocalConnection: () => {},
    onApiBaseSubmit: (v) => calls.push({ action: 'apiBase', value: v }),
    onClearCache: async () => {},
    onErase: () => {},
  });
  view.wire();

  assert.equal(nodes.apiBase.value, 'https://example.com', 'wire sets the initial API base');
  nodes.formSettings._fire({ preventDefault: () => {} });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].action, 'apiBase');
});

test('wire delegates cover toggle to onSetCovers', () => {
  const calls = [];
  const nodes = stubElements();
  const view = createDataView(stubDeps({
    elements: () => nodes,
    onSetCovers: (on) => calls.push(on),
  }));
  view.wire();
  nodes.optCovers._fire({ target: { checked: true } });
  assert.deepEqual(calls, [true]);
});

test('wire keeps order-only, personal Markdown and JSON callbacks separate', () => {
  const calls = [];
  const nodes = stubElements();
  const view = createDataView(stubDeps({
    elements: () => nodes,
    onExportOrder: () => calls.push('order'),
    onExportMarkdown: () => calls.push('personal'),
    onExportJson: () => calls.push('json'),
  }));
  view.wire();
  nodes.btnExportOrder._fire();
  nodes.btnExportMd._fire();
  nodes.btnExportJson._fire();
  assert.deepEqual(calls, ['order', 'personal', 'json']);
});

test('wire delegates both reading shortcut choices to onSetReadingShortcut', () => {
  const calls = [];
  const nodes = stubElements();
  const view = createDataView(stubDeps({
    elements: () => nodes,
    onSetReadingShortcut: (on) => calls.push(on),
  }));
  view.wire();
  nodes.optReadingShortcut._fire({ target: { checked: false } });
  nodes.optReadingShortcut._fire({ target: { checked: true } });
  assert.deepEqual(calls, [false, true]);
});

test('wire delegates erase confirmation to onErase via askConfirm', async () => {
  const calls = [];
  let confirmCalled = false;
  const nodes = stubElements();
  const view = createDataView(stubDeps({
    elements: () => nodes,
    askConfirm: async (opts) => { confirmCalled = true; assert.match(opts.body, /^This clears all lists, notes/); return true; },
    getSalvageCopies: () => [],
    onErase: () => calls.push('erase'),
  }));
  view.wire();
  await nodes.btnWipe._fire();
  assert.ok(confirmCalled);
  assert.deepEqual(calls, ['erase']);
});

test('wire does not call onErase when askConfirm returns false', async () => {
  const calls = [];
  const nodes = stubElements();
  const view = createDataView(stubDeps({
    elements: () => nodes,
    askConfirm: async () => false,
    onErase: () => calls.push('erase'),
  }));
  view.wire();
  await nodes.btnWipe._fire();
  assert.deepEqual(calls, []);
});

test('wire disables cache clear button during async operation', async () => {
  const nodes = stubElements();
  let resolveCache;
  const cachePromise = new Promise((r) => { resolveCache = r; });
  const view = createDataView(stubDeps({
    elements: () => nodes,
    onClearCache: () => cachePromise,
  }));
  view.wire();
  const clickPromise = nodes.btnClearCache._fire();
  assert.equal(nodes.btnClearCache.disabled, true, 'disabled while in flight');
  resolveCache();
  await clickPromise;
  assert.equal(nodes.btnClearCache.disabled, false, 're-enabled after completion');
});

test('Data paints local connection and cache status through its interface', () => {
  const nodes = stubElements();
  const view = createDataView(stubDeps({ elements: () => nodes }));

  view.renderLocalConnectionStatus('checking', 'ready');
  assert.equal(nodes.localConnectionStatus.textContent, 'Checking the local app connection…');
  view.renderLocalConnectionStatus('ready', 'ready');
  assert.equal(nodes.localConnectionStatus.textContent, 'Connected to the local app.');
  view.renderLocalConnectionStatus('down', 'ready');
  assert.equal(nodes.localConnectionStatus.textContent, 'The local app connection needs attention.');

  view.renderCacheUsage({ count: 2, bytes: 1024 * 1024, budget: 10 * 1024 * 1024 });
  assert.equal(nodes.cacheUsage.textContent, '2 cached responses, about 1.00 MB of a 10 MB budget.');
  view.renderCacheUsage(null);
  assert.match(nodes.cacheUsage.textContent, /Cache unavailable/);
  const iosNodes = stubElements();
  const iosView = createDataView(stubDeps({ elements: () => iosNodes, isIos: true }));
  iosView.renderCacheUsage(null);
  assert.equal(iosNodes.cacheUsage.textContent, 'Cache unavailable in this app. The app still works, just with more network requests.');
});

test('restore reports only the size refusal and clears the picker without reading the file', async () => {
  const notifications = [];
  const nodes = stubElements();
  const refusal = 'That file is 25.0 MB. The limit is 24.0 MB. Nothing was changed.';
  const view = createDataView(stubDeps({
    elements: () => nodes,
    backupFileRefusal: () => refusal,
    notify: (sel, msg, kind) => notifications.push({ sel, msg, kind }),
  }));
  view.wire();
  let reads = 0;
  nodes.restoreFile.files = [{ text: async () => { reads += 1; } }];
  nodes.restoreFile.value = 'reading.json';
  await nodes.restoreFile._fire({ target: nodes.restoreFile });
  assert.equal(reads, 0);
  assert.equal(nodes.restoreFile.value, '');
  assert.equal(nodes.restoreFile.focused, true);
  assert.deepEqual(notifications, [{ sel: '#restore-report', msg: refusal, kind: 'error' }]);
});

test('restore confirms captured replacement, cancels safely and restores focus after reenable', async () => {
  const nodes = stubElements();
  const expected = { ok: true, main: 'current', snapshot: 'copy', available: true, kind: 'undo', edited: true, summary: '5 lists.' };
  const calls = [];
  let yes = false;
  const view = createDataView(stubDeps({
    elements: () => nodes, getRestoreOffer: () => expected,
    inspectBackup: () => ({ ok: true }),
    askConfirm: async (options) => { calls.push(options); return yes; },
    onRestore: (text, captured) => { calls.push({ text, captured }); return { ok: true }; },
    onUndoRestore: (captured) => { calls.push({ captured }); return { ok: true }; },
  }));
  view.wire();
  nodes.restoreFile.files = [{ text: async () => 'backup' }];
  await nodes.restoreFile._fire({ target: nodes.restoreFile });
  assert.equal(nodes.restoreFile.disabled, false);
  assert.equal(nodes.restoreFile.focused, true);
  assert.equal(calls.length, 1);
  yes = true;
  await nodes.restoreFile._fire({ target: nodes.restoreFile });
  assert.equal(calls[2].captured, expected);
  assert.equal(calls[2].text, 'backup');
  yes = false;
  await nodes.undoRestore._fire();
  assert.match(calls.at(-1).body, /replaces edits made since the restore/);
  assert.equal(nodes.undoRestore.focused, true);
  assert.equal(nodes.undoRestore.disabled, false);
});

test('only a verified empty restore offer hides the saved-copy summary', () => {
  const nodes = { ...stubElements(), restoreCopySummary: stubNode() };
  let offer = { ok: true, available: false };
  const view = createDataView(stubDeps({ elements: () => nodes, getRestoreOffer: () => offer }));
  view.renderRestoreOffer();
  assert.equal(nodes.restoreCopySummary.hidden, true);
  offer = { ok: false, available: false, errors: ['Cannot check copies.'] };
  view.renderRestoreOffer();
  assert.equal(nodes.restoreCopySummary.hidden, false);
  assert.equal(nodes.restoreCopySummary.textContent, offer.errors[0]);
});

test('a saved copy that cannot be restored says only why, with Restore disabled and Download still offered', () => {
  const lost = "This saved copy's comic details are missing, so it can't be restored.";
  const newer = 'This saved copy cannot be restored by this version. Download it before trying another version or troubleshooting.';
  const nodes = stubElements();
  let offer = { ok: true, available: true, kind: 'copy', main: 'current', snapshot: 'copy', summary: '5 lists.' };
  const view = createDataView(stubDeps({ elements: () => nodes, getRestoreOffer: () => offer }));
  view.renderRestoreOffer();
  assert.match(nodes.restoreCopySummary.textContent, /^5 lists\. Direction is not recorded/);
  assert.equal(nodes.undoRestore.disabled, false, 'a copy that restores keeps its button');
  for (const [summary, kind, edited] of [[lost, 'copy', false], [newer, 'undo', true]]) {
    offer = { ...offer, kind, edited, summary, unrestorable: true };
    view.renderRestoreOffer();
    assert.equal(nodes.restoreCopySummary.textContent, summary, 'nothing about restoring follows the reason');
    assert.equal(nodes.undoRestore.hidden, false);
    assert.equal(nodes.undoRestore.disabled, true);
    assert.equal(nodes.btnExportRestoreCopy.hidden, false);
    assert.equal(nodes.btnExportRestoreCopy.disabled, false, 'the copy can still be downloaded');
  }
});

test('invalid reading backups and failed file reads lead with non-mutation and next action', async () => {
  for (const mode of ['invalid', 'read']) {
    const nodes = stubElements();
    const notices = [];
    let applied = 0;
    const view = createDataView(stubDeps({
      elements: () => nodes,
      inspectBackup: () => ({ ok: false, errors: ['Technical parser detail'] }),
      onRestore: () => { applied += 1; },
      notify: (_target, message) => notices.push(message),
    }));
    view.wire();
    // D1 (fourth review): the report pane receives the parser's words under Show details.
    const made = (tag) => ({ tag, children: [], append(...next) { this.children.push(...next); } });
    const report = made('div');
    nodes.restoreFile.ownerDocument = { createElement: made, getElementById: (id) => (id === 'restore-report' ? report : null) };
    report.ownerDocument = nodes.restoreFile.ownerDocument;
    nodes.restoreFile.files = [{ text: async () => { if (mode === 'read') throw new Error('Cannot read'); return 'bad'; } }];
    await nodes.restoreFile._fire({ target: nodes.restoreFile });
    assert.equal(applied, 0);
    if (mode === 'invalid') {
      assert.deepEqual(notices, ["Your reading data hasn't changed. Choose a reading data backup from Recap Page and try again."]);
      const [details] = report.children;
      assert.equal(details.tag, 'details');
      assert.deepEqual(details.children.map((child) => child.textContent), ['Show details', 'Technical parser detail']);
    } else {
      assert.match(notices[0], /^Reading data is unchanged\..*Choose/);
      assert.equal(report.children.length, 0);
    }
    assert.equal(nodes.restoreFile.getAttribute('aria-invalid'), 'true');
    assert.ok(nodes.restoreFile.getAttribute('aria-describedby').includes('restore-report'));
  }
});

test('a backup refused as invalid after confirmation gives the same plain message with details', async () => {
  const nodes = stubElements();
  const notices = [];
  const made = (tag) => ({ tag, children: [], append(...next) { this.children.push(...next); } });
  const report = made('div');
  nodes.restoreFile.ownerDocument = { createElement: made, getElementById: () => report };
  report.ownerDocument = nodes.restoreFile.ownerDocument;
  const view = createDataView(stubDeps({
    elements: () => nodes,
    askConfirm: async () => true,
    onRestore: () => ({ ok: false, changed: false, invalid: true, errors: ['Missing lists'] }),
    notify: (_target, message) => notices.push(message),
  }));
  view.wire();
  nodes.restoreFile.files = [{ text: async () => 'backup' }];
  await nodes.restoreFile._fire({ target: nodes.restoreFile });
  assert.deepEqual(notices, ["Your reading data hasn't changed. Choose a reading data backup from Recap Page and try again."]);
  assert.deepEqual(report.children[0].children.map((child) => child.textContent), ['Show details', 'Missing lists']);
});

test('unknown or changed restore outcomes never claim unchanged reading data', async () => {
  for (const changed of [null, true]) {
    const nodes = stubElements();
    const notices = [];
    const view = createDataView(stubDeps({
      elements: () => nodes,
      askConfirm: async () => true,
      onRestore: () => ({ ok: false, changed, errors: ['Verification failed'] }),
      notify: (_target, message) => notices.push(message),
    }));
    view.wire();
    nodes.restoreFile.files = [{ text: async () => 'backup' }];
    await nodes.restoreFile._fire({ target: nodes.restoreFile });
    assert.doesNotMatch(notices[0], /unchanged|nothing was changed/i);
    assert.match(notices[0], changed === null ? /we can't tell what was saved/ : /Reading data changed/);
  }
});

test('unknown restore results use platform-specific guidance and retain error details', async () => {
  for (const isIos of [false, true]) {
    const nodes = stubElements();
    const notices = [];
    const view = createDataView(stubDeps({
      elements: () => nodes, isIos,
      askConfirm: async () => true,
      onRestore: () => ({ ok: false, changed: null, errors: ['Verification failed'] }),
      notify: (_target, message) => notices.push(message),
    }));
    view.wire();
    nodes.restoreFile.files = [{ text: async () => 'backup' }];
    await nodes.restoreFile._fire({ target: nodes.restoreFile });
    const instruction = isIos
      ? 'Keep this app open, download any saved copy, then close and reopen it to check your library.'
      : 'Keep this page open, download any saved copy, then reload and check your library.';
    assert.equal(notices[0], `Restore didn't finish, and we can't tell what was saved. ${instruction} Verification failed`);
  }
});

// -- what a reading-data restore replaces --

// Taken from the model rather than from any copy on screen: every map a reading-data backup
// carries, and the words the screens use for it. A restore swaps the whole saved value for the
// backup's, so each of these is replaced. Deferrals are stored on each list but named apart, as
// the backup card already named them. Of the issue map, only the entries added by hand were
// written by the reader; the rest are details that arrive with the lists holding those comics.
const BACKUP_ENVELOPE = ['schemaVersion', 'exportedAt', 'app'];
const REPLACED = {
  lists: ['lists', 'deferrals'],
  listOrder: ['lists'],
  active: ['lists'],
  issues: ['comics added by hand'],
  read: ['reading progress'],
  overrides: ['choices saved in older versions'],
  notes: ['notes'],
  ratings: ['comic ratings'],
};
const REPLACED_WORDS = [...new Set(Object.values(REPLACED).flat())];

test('every map a reading-data backup carries is named for the reader', () => {
  const carried = Object.keys(exportBackup(createEmptyState())).filter((key) => !BACKUP_ENVELOPE.includes(key));
  assert.deepEqual(carried.sort(), Object.keys(REPLACED).sort());
  const [list] = Object.values(exportBackup(createList(createEmptyState(), { name: 'Fixture' })).lists);
  assert.ok(Object.hasOwn(list, 'deferredIssueIds'), 'deferrals travel inside each saved list');
});

// The three questions asked before reading data is replaced: a chosen backup file, the one-shot
// Undo, and the retained copy offered after Undo or a reload. Each is cancelled, so nothing applies.
async function restoreQuestions() {
  const nodes = stubElements();
  const asked = [];
  let offer = { ok: true, available: true, kind: 'copy', main: 'current', snapshot: 'copy', summary: '5 lists.' };
  const view = createDataView(stubDeps({
    elements: () => nodes,
    getRestoreOffer: () => offer,
    inspectBackup: () => ({ ok: true }),
    askConfirm: async (options) => { asked.push(options); return false; },
  }));
  view.wire();
  nodes.restoreFile.files = [{ text: async () => 'backup' }];
  await nodes.restoreFile._fire({ target: nodes.restoreFile });
  offer = { ...offer, kind: 'undo' };
  await nodes.undoRestore._fire();
  offer = { ...offer, kind: 'copy' };
  await nodes.undoRestore._fire();
  return { nodes, asked };
}

test('restore, Undo and saved-copy confirmations name every kind of data they replace', async () => {
  const { asked } = await restoreQuestions();
  assert.deepEqual(asked.map(({ title, confirmLabel }) => [title, confirmLabel]), [
    ['Replace reading data with this backup?', 'Restore reading data'],
    ['Undo the last reading-data restore?', 'Undo restore'],
    ['Replace reading data with the saved copy?', 'Restore saved copy'],
  ]);
  for (const { title, body } of asked) {
    for (const words of REPLACED_WORDS) assert.ok(body.includes(words), `"${title}" does not name ${words}: ${body}`);
  }
});

test('one phrase feeds the backup card and all three restore confirmations', async () => {
  const { nodes, asked } = await restoreQuestions();
  const card = nodes.backupContents.textContent;
  const contents = /^Reading-data backups contain (.+)\.$/.exec(card)?.[1];
  assert.ok(contents, `the backup card names no contents: "${card}"`);
  for (const words of REPLACED_WORDS) assert.ok(contents.includes(words), `the backup card does not name ${words}`);
  const [file, undo, copy] = asked.map(({ body }) => body);
  assert.ok(file.includes(`This replaces all ${contents}.`), file);
  assert.ok(undo.includes(`This replaces all current ${contents}.`), undo);
  assert.ok(copy.includes(`This replaces all current ${contents}.`), copy);
});

// -- what erasing clears --

// Erasing writes an empty saved value over the whole of the reading data, so every map a backup
// carries is cleared, and the question names each with the words a restore uses. The rest of the
// map is what the route removes beside it: completion history, the import draft once the erase is
// verified, and the saved reading-data copy behind Undo. #851: the question named lists, progress,
// notes and ratings, and none of the rest, while it already named the copies an erase leaves.
const ERASED_WORDS = [...REPLACED_WORDS, 'Completion and enjoyment history', 'import draft'];
const SAVED_COPY = {
  present: {
    offer: { ok: true, available: true, kind: 'copy', main: 'current', snapshot: 'copy', summary: '5 lists.' },
    said: 'The saved reading-data copy will be erased too.',
  },
  unknown: {
    offer: { ok: false, available: false, errors: ['Could not check saved reading data and its recovery copy (read refused). Reload and try again.'] },
    said: 'The app could not check for a saved reading-data copy. If there is one, it will be erased too.',
  },
  absent: { offer: { ok: true, available: false, main: 'current', snapshot: null }, said: null },
};

async function eraseQuestion(offer) {
  const nodes = stubElements();
  const asked = [];
  const view = createDataView(stubDeps({
    elements: () => nodes,
    eraseHistory: true,
    getRestoreOffer: () => offer,
    askConfirm: async (options) => { asked.push(options); return false; },
  }));
  view.wire();
  await nodes.btnWipe._fire();
  assert.equal(asked.length, 1, 'one question, cancelled, so nothing is erased');
  return { nodes, body: asked[0].body };
}

test('erasing empties every map a reading-data backup carries', () => {
  const erased = exportBackup(createEmptyState());
  for (const key of Object.keys(REPLACED)) {
    const value = erased[key];
    assert.ok(value === null || Object.keys(value).length === 0, `${key} survives an erase: ${JSON.stringify(value)}`);
  }
});

test('the erase question names everything erasing clears, and the saved copy whenever one may exist', async () => {
  for (const [state, { offer, said }] of Object.entries(SAVED_COPY)) {
    const { body } = await eraseQuestion(offer);
    for (const words of ERASED_WORDS) assert.ok(body.includes(words), `with the saved copy ${state}, the question does not name ${words}: ${body}`);
    if (said) assert.ok(body.includes(said), `with the saved copy ${state}, the question does not say: ${said}\n${body}`);
    else assert.ok(!body.includes('saved reading-data copy'), `with no saved copy, the question names one: ${body}`);
  }
});

test('the line beside Erase all local data names what the question names, from the same phrase', async () => {
  const { nodes, body } = await eraseQuestion(SAVED_COPY.present.offer);
  const line = nodes.eraseContents.textContent;
  for (const words of [...ERASED_WORDS, 'saved reading-data copy']) {
    assert.ok(line.toLowerCase().includes(words.toLowerCase()), `the Danger zone line does not name ${words}: ${line}`);
  }
  const contents = /^Reading-data backups contain (.+)\.$/.exec(nodes.backupContents.textContent)?.[1];
  assert.ok(line.startsWith(`Erasing removes all ${contents}, `), line);
  assert.ok(body.startsWith(`This clears all ${contents}.`), body);
});

// -- service replacement ownership in main --

test('main retains API replacement and service rebinding in the onApiBaseSubmit callback', () => {
  const src = readFileSync(join(ROOT, 'src/js/main.js'), 'utf8');
  const callback = src.indexOf('onApiBaseSubmit:');
  assert.ok(callback !== -1, 'onApiBaseSubmit callback must exist in main');
  const block = src.slice(callback, callback + 1600);
  assert.match(block, /new ResponseCache/);
  assert.match(block, /new MarvelApi/);
  assert.match(block, /hydrator\.api\s*=\s*api/);
  assert.doesNotMatch(src, /synopsisRunner|sessionSynopsis/, 'story summaries are no longer loaded (#1789)');
});

test('the resume link follows the verified restored draft and disappears when it changes', async () => {
  const notices = [];
  const resume = { hidden: true };
  const nodes = { ...stubElements(), restoreDraft: stubNode({ ownerDocument: {
    getElementById: (id) => id === 'resume-restored-draft' ? resume : null,
  } }) };
  let draft = 'draft-1';
  const view = createDataView(stubDeps({
    elements: () => nodes,
    askConfirm: async () => true,
    captureDraft: () => draft,
    draftFileRefusal: () => null,
    onRestoreDraft: async () => ({ ok: true }),
    notify: (selector, message, tone) => notices.push([selector, message, tone]),
  }));
  view.wire();
  const field = { files: [{ text: async () => '{}' }], value: 'draft.json', focus() {} };
  await nodes.restoreDraft._fire({ target: field });
  assert.deepEqual(notices.at(-1), ['#draft-transfer-report', 'Import draft restored. No comics added.', 'ok']);
  assert.equal(resume.hidden, false);
  draft = null;
  view.renderRestoreOffer();
  assert.equal(resume.hidden, true);
});

// -- the cloud backup card (#810, P02-T05) --

const STREAM = 'a'.repeat(32);
const NEWEST = Object.freeze({ id: 'item-9', stream: STREAM, generation: 9, device: 'Phone', createdAt: 900, size: 40, summary: { lists: 2, records: 3, draft: false } });
const EARLIER = Object.freeze({ ...NEWEST, id: 'item-8', generation: 8, createdAt: 800, summary: { lists: 1, records: 3, draft: false } });
const FOUND = Object.freeze({
  state: 'ready', connection: 'c'.repeat(32), message: null, code: null,
  result: { own: null, devices: [{ stream: STREAM, own: false, current: NEWEST, previous: EARLIER, invalid: 1, files: 3 }], omitted: 0, unrecognized: 2 },
});
const CLOUD = Object.freeze({
  shown: true, provider: 'onedrive', host: 'connected', account: 'reader@example.test', message: null, signInExpiresAt: null,
  agreed: false, on: false, askedAgain: false, hasStream: false, recordProblem: null, recordUnreadable: false,
  backup: { phase: 'off', code: null, retryAt: null, lastUploadAt: null },
  discovery: { state: 'idle', connection: null, result: null, message: null, code: null },
});
const CONTROLS = ['intro', 'status', 'progress', 'primary', 'signIn', 'retry', 'auto', 'discovery', 'actions', 'remove', 'disconnect'];
const when = (at) => `T${at}`;
const settled = async () => { for (let turn = 0; turn < 8; turn += 1) await new Promise((resolve) => { setImmediate(resolve); }); };

// Enough of document.createElement for the card: tags, text, attributes and data, and the buttons below.
function fakeEl(tag, props = {}, children = []) {
  const node = stubNode({ tag, dataset: {}, children: [].concat(children).filter((child) => child != null) });
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'text') node.textContent = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else node.attributes[key] = value;
  }
  node.closest = (selector) => (selector === 'button' && tag === 'button' ? node : null);
  return node;
}

function buttonsIn(node) {
  return (node.children ?? []).flatMap((child) => [...(child.tag === 'button' ? [child] : []), ...buttonsIn(child)]);
}

function cloudNodes() {
  const nodes = Object.fromEntries(['card', ...CONTROLS, 'signInGoogle', 'autoInput', 'discoverySummary',
    'syncActions', 'syncCheck', 'syncOverride', 'syncBack', 'syncDiscard', 'syncAbout'].map((key) => [key, stubNode()]));
  nodes.syncDiscard.hidden = true;
  // The line under the card, which the page's notify writes into and the card withdraws from.
  nodes.report = stubNode({ children: [], replaceChildren(...parts) { this.children = parts; } });
  nodes.syncReview = stubNode({ children: [], replaceChildren(...parts) { this.children = parts; } });
  nodes.found = stubNode({
    children: [],
    replaceChildren(...parts) { this.children = parts; },
    querySelectorAll() { return buttonsIn(this); },
  });
  // As in a browser, where closest() starts at the element itself, so a hidden control is seen as hidden.
  for (const node of Object.values(nodes)) node.closest = function closest(selector) { return selector === '[hidden]' && this.hidden ? this : null; };
  for (const node of Object.values(nodes)) {
    const names = new Set();
    node.classList = { toggle(name, force) { if (force) names.add(name); else names.delete(name); }, contains: (name) => names.has(name) };
  }
  return nodes;
}

function cloudCard(model, overrides = {}) {
  const nodes = cloudNodes();
  const state = { model, asked: [], notices: [], calls: [] };
  const record = (name, value) => async (...args) => { state.calls.push([name, ...args]); return typeof value === 'function' ? value(...args) : value; };
  const view = createCloudBackupView({
    el: fakeEl, elements: () => nodes, getModel: () => state.model, when, at: when,
    askConfirm: async (options) => { state.asked.push(options); return state.answers.shift() ?? false; },
    askConfirmChoice: async (options) => { state.asked.push(options); return state.answers.shift() ?? null; },
    notify: (selector, message, kind) => { state.notices.push([selector, message, kind]); nodes.report.children = [message]; },
    onConnect: record('connect'), onTurnOn: record('on'), onTurnOff: record('off'), onDiscover: record('discover'),
    onFetch: record('fetch', (copy) => ({ ...copy, text: '{"backup":true}' })), onRestore: record('restore', { ok: true }),
    onDeleteOwn: record('delete', { deleted: 2, failed: [] }), onDisconnect: record('disconnect'), onRetry: () => state.calls.push(['retry']),
    onSyncCheck: record('sync-check'), onSyncOverride: record('sync-override', { ok: true }),
    onSyncBack: record('sync-back', { ok: true }), onSyncDiscard: record('sync-discard', { ok: true }),
    onFinished: (message) => state.calls.push(['finished', message]),
    ...overrides,
  });
  state.answers = [];
  view.wire();
  const shown = () => CONTROLS.filter((key) => !nodes[key].hidden);
  return { nodes, view, state, shown, show(next) { state.model = next; view.render(next); } };
}

test('cloud choices name both progress snapshots and do not invent a missing time', () => {
  const offer = {
    kind: 'remote-ahead', quiet: false, remote: { device: 'Phone', createdAt: 123, readCount: 2, lastReadAt: 100 },
    local: { readCount: 0, lastReadAt: null }, othersDiffering: 1,
  };
  const newer = cloudSyncQuestion(offer, { when });
  assert.equal(newer.title, 'Newer progress on Phone');
  assert.match(newer.body, /Phone: 2 comics read, last marked read T100\. Backup: T123\./);
  assert.match(newer.body, /This device: 0 comics read, not marked read yet\./);
  assert.match(newer.body, /1 other device/);
  assert.equal(newer.focusKeep, false);
  const late = cloudSyncQuestion({ ...offer, quiet: true }, { when });
  assert.equal(late.title, 'Which progress do you want to use?');
  assert.ok(late.body.startsWith('Phone: 2 comics read, last marked read T100. Backup: T123.'));
  assert.doesNotMatch(late.body, /Both this device and Phone changed since they last matched\./);
  assert.equal(late.focusKeep, true);
  assert.equal(late.loadLabel, 'Load progress from Phone');
  assert.ok(cloudSyncQuestion({ ...offer, kind: 'first-match' }, { when }).body.startsWith('Phone: 2 comics read, last marked read T100. Backup: T123.'));
  assert.doesNotMatch(cloudSyncQuestion({ ...offer, kind: 'both-changed' }, { when }).body,
    /Both this device and Phone changed since they last matched\./,
    'the stored match does not identify which device it came from');
});

test('a late empty-device cloud question does not promise a kept copy', () => {
  const offer = {
    kind: 'remote-ahead', quiet: true, keepLocal: false,
    remote: { device: 'Phone', createdAt: 123, readCount: 1, lastReadAt: 100 },
    local: { readCount: 0, lastReadAt: null }, othersDiffering: 0,
  };
  const question = cloudSyncQuestion(offer, { when: () => 'earlier' });
  assert.match(question.body, /Choose which progress to keep using\./);
  assert.doesNotMatch(question.body, /The other is kept as a copy/);
});

test('an unresolved cloud recovery copy explains why Load is unavailable', () => {
  const offer = {
    kind: 'remote-ahead', quiet: false, keepLocal: true, priorPending: { kept: { id: 'pending' } },
    remote: { device: 'Phone', createdAt: 123, readCount: 1, lastReadAt: 100 },
    local: { readCount: 0, lastReadAt: null }, othersDiffering: 0,
  };
  const question = cloudSyncQuestion(offer, { when: () => 'earlier' });
  assert.equal(question.loadDisabled, true);
  assert.equal(question.focusKeep, true);
  assert.match(question.body, /earlier cloud recovery copy.*Load is unavailable/);
  assert.match(question.body, /Backup & settings.*Continue without Go back/);
  assert.doesNotMatch(question.body, /A copy of this device's progress is kept/);
});

test('staged recovery revision: the card offers a warned and cancelable exit', async () => {
  const connected = { ...CLOUD, on: true, agreed: true, backup: { phase: 'waiting' } };
  const card = cloudCard({ ...connected, sync: { phase: 'clear', kept: { id: 'older' }, keptUnavailable: true } });
  assert.equal(card.nodes.syncBack.hidden, true);
  assert.equal(card.nodes.syncDiscard.hidden, false);
  assert.match(card.nodes.status.textContent, /Continue without Go back/);
  card.state.answers.push(false);
  card.nodes.syncDiscard._fire();
  await settled();
  assert.equal(card.state.calls.length, 0, 'cancel leaves both references alone');
  card.state.answers.push(true);
  card.nodes.syncDiscard._fire();
  await settled();
  assert.equal(card.state.asked[1].confirmLabel, 'Continue without Go back');
  assert.match(card.state.asked[1].body, /does not.*delete.*cloud copies/i);
  assert.match(card.state.asked[1].body, /does not.*change.*progress/i);
  assert.match(card.state.asked[1].body, /If you later load other progress or go back, the app may remove older kept copies\./);
  assert.deepEqual(card.state.calls.map(([name]) => name), ['sync-discard']);
  card.show({ ...connected, sync: { phase: 'clear', kept: null, keptUnavailable: false } });
  assert.equal(card.nodes.syncDiscard.hidden, true);
});

test('cancelling the recovery exit restores focus when the closed dialog still holds it', async () => {
  const previous = globalThis.document;
  const document = { body: {}, documentElement: {}, activeElement: null };
  globalThis.document = document;
  try {
    const connected = { ...CLOUD, on: true, agreed: true, backup: { phase: 'waiting' } };
    const card = cloudCard({ ...connected, sync: { phase: 'clear', keptUnavailable: true } }, {
      askConfirm: async () => {
        document.activeElement = {
          isConnected: true,
          closest: (selector) => selector.includes('dialog:not([open])') ? {} : null,
        };
        return false;
      },
    });
    const exit = card.nodes.syncDiscard;
    exit.focus = () => { document.activeElement = exit; };
    document.activeElement = exit;
    exit._fire();
    await settled();
    assert.equal(document.activeElement, exit, 'focus returns before the closed dialog releases it to the page');
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
});

test('the recovery exit stays disabled until the cloud question and its action settle', async () => {
  const offer = {
    kind: 'remote-ahead', quiet: false, epoch: 'one', localContentDigest: 'local',
    remote: { id: 'phone', digest: 'remote', device: 'Phone', createdAt: 123, readCount: 1, lastReadAt: null },
    local: { readCount: 0, lastReadAt: null }, othersDiffering: 0, priorPending: { kept: { id: 'pending' } },
  };
  const connected = { ...CLOUD, on: true, agreed: true, backup: { phase: 'waiting' } };
  const card = cloudCard({ ...connected, sync: { phase: 'offer', offer, keptUnavailable: true } });
  const nodes = { notice: stubNode(), message: stubNode(), review: stubNode() };
  const answers = [];
  const reports = [];
  let finishKeep;
  const prompt = createCloudSyncPrompt({
    elements: () => nodes, getModel: () => card.state.model, when,
    ask: () => new Promise((resolve) => answers.push(resolve)),
    withdraw: () => {}, report: (message) => reports.push(message),
    onKeep: () => new Promise((resolve) => { finishKeep = resolve; }),
    onLoad: async () => { throw new Error('Load stopped'); },
    onFinished: () => {}, onQuestionChange: (pending) => card.view.setSyncQuestionPending(pending),
  });
  prompt.wire();
  assert.equal(card.nodes.syncDiscard.disabled, true, 'the question disables the exit before it opens');
  card.nodes.syncDiscard._fire();
  await settled();
  assert.equal(card.state.asked.length, 0, 'a stale exit activation cannot open another question');
  answers.shift()(null);
  await settled();
  assert.equal(card.nodes.syncDiscard.disabled, false, 'Cancel makes the exit usable again');

  nodes.review._fire();
  answers.shift()('keep');
  await settled();
  assert.equal(card.nodes.syncDiscard.disabled, true, 'a slow Keep keeps the exit disabled');
  finishKeep({ ok: false, error: 'Keep stopped' });
  await settled();
  assert.equal(card.nodes.syncDiscard.disabled, false, 'a failed Keep does not leave the exit disabled');
  assert.deepEqual(reports, ['Keep stopped']);

  nodes.review._fire();
  answers.shift()('load');
  await settled();
  assert.equal(card.nodes.syncDiscard.disabled, false, 'a thrown Load does not leave the exit disabled');
  assert.deepEqual(reports, ['Keep stopped', 'Load stopped']);
});

test('overlapping cloud offers keep the recovery exit disabled until both settle', async () => {
  const offer = {
    kind: 'remote-ahead', quiet: false, epoch: 'one', localContentDigest: 'local',
    remote: { id: 'phone', digest: 'remote', device: 'Phone', createdAt: 123, readCount: 1, lastReadAt: null },
    local: { readCount: 0, lastReadAt: null }, othersDiffering: 1, priorPending: { kept: { id: 'pending' } },
  };
  const connected = { ...CLOUD, on: true, agreed: true, backup: { phase: 'waiting' } };
  const card = cloudCard({ ...connected, sync: { phase: 'offer', offer, keptUnavailable: true } });
  const nodes = { notice: stubNode(), message: stubNode(), review: stubNode() };
  const answers = [];
  let finishKeep;
  const prompt = createCloudSyncPrompt({
    elements: () => nodes, getModel: () => card.state.model, when,
    ask: () => new Promise((resolve) => answers.push(resolve)),
    withdraw: () => {}, report: () => {},
    onKeep: () => {
      const next = { ...offer, epoch: 'two', remote: { ...offer.remote, id: 'tablet', device: 'Tablet' } };
      card.state.model = { ...connected, sync: { phase: 'offer', offer: next, keptUnavailable: true } };
      prompt.render();
      return new Promise((resolve) => { finishKeep = resolve; });
    },
    onLoad: async () => ({ ok: true }), onFinished: () => {},
    onQuestionChange: (pending) => card.view.setSyncQuestionPending(pending),
  });
  prompt.wire();
  answers.shift()('keep');
  await settled();
  assert.equal(answers.length, 1, 'a different device can open a replacement question');
  finishKeep({ ok: true });
  await settled();
  assert.equal(card.nodes.syncDiscard.disabled, true, 'the first answer cannot reenable the exit under the second');
  answers.shift()(null);
  await settled();
  assert.equal(card.nodes.syncDiscard.disabled, false, 'the exit is usable after both questions settle');
});

test('cloud prompt stays available after dismissal and withdraws when its offer changes', async () => {
  const offer = {
    kind: 'remote-ahead', quiet: false, epoch: 'one', localContentDigest: 'local',
    remote: { id: 'phone', digest: 'remote', device: 'Phone', createdAt: 123, readCount: 1, lastReadAt: null },
    local: { readCount: 0, lastReadAt: null }, othersDiffering: 0,
  };
  const nodes = { notice: stubNode(), message: stubNode(), review: stubNode() };
  const state = { model: { sync: { phase: 'offer', offer } }, questions: [], withdrawn: 0, answers: [], pending: false };
  const prompt = createCloudSyncPrompt({
    elements: () => nodes, getModel: () => state.model, when,
    ask: (question) => { state.questions.push(question); return new Promise((resolve) => state.answers.push(resolve)); },
    withdraw: () => { state.withdrawn += 1; }, announce: () => {}, report: () => {},
    onKeep: async () => ({ ok: true }), onLoad: async () => ({ ok: true }), onFinished: () => {},
    onQuestionChange: (pending) => { state.pending = pending; },
  });
  prompt.wire();
  assert.equal(state.questions.length, 1, 'an early offer opens the question');
  assert.equal(state.pending, true);
  state.model = { sync: { phase: 'offer', offer: { ...offer, quiet: true } } };
  prompt.render();
  assert.equal(state.withdrawn, 0, 'activity does not interrupt a question already being answered');
  state.answers.shift()(null);
  await settled();
  assert.equal(state.pending, false);
  assert.equal(nodes.notice.hidden, false, 'Cancel keeps a quiet way back to the unresolved choice');
  nodes.review._fire();
  assert.equal(state.questions.length, 2);
  assert.equal(state.questions[1].focusKeep, true, 'the late choice has safe focus');
  state.model = { sync: { phase: 'checking', notice: 'The cloud backup changed, so the earlier choice was withdrawn.' } };
  prompt.render();
  assert.equal(state.withdrawn, 1, 'a stale question is closed immediately');
  assert.equal(state.pending, true, 'the exit remains disabled while withdrawal settles');
  assert.equal(nodes.notice.hidden, false);
  assert.equal(nodes.review.hidden, true);
  assert.match(nodes.message.textContent, /withdrawn/);
  state.answers.shift()(null);
  await settled();
  assert.equal(state.pending, false, 'withdrawal releases the exit');
  state.model = { sync: { phase: 'clear' } };
  prompt.render();
  assert.equal(nodes.notice.hidden, true);
});

test('a quiet cloud offer is announced again only for another device, another kind, or a later new offer', () => {
  const offer = {
    kind: 'both-changed', quiet: true, epoch: 'one', localContentDigest: 'local',
    remote: { stream: 'd'.repeat(32), id: 'phone', device: 'Phone', createdAt: 123, readCount: 1, lastReadAt: null },
    local: { readCount: 0, lastReadAt: null }, othersDiffering: 0,
  };
  const nodes = { notice: stubNode(), message: stubNode(), review: stubNode() };
  const state = { model: { sync: { phase: 'offer', offer } }, spoken: [] };
  const prompt = createCloudSyncPrompt({
    elements: () => nodes, getModel: () => state.model, when,
    ask: async () => null, withdraw: () => {}, announce: (message) => state.spoken.push(message), report: () => {},
    onKeep: async () => ({ ok: true }), onLoad: async () => ({ ok: true }), onFinished: () => {},
  });
  prompt.wire();
  for (let save = 1; save <= 3; save += 1) {
    state.model = { sync: { phase: 'checking', notice: 'Saved data changed, so the earlier cloud choice was withdrawn.' } };
    prompt.render();
    state.model = { sync: { phase: 'offer', offer: { ...offer, localContentDigest: `local-${save}` } } };
    prompt.render();
  }
  assert.deepEqual(state.spoken, ['Your progress differs between devices. Review progress.']);
  const other = { ...offer, remote: { ...offer.remote, stream: 'e'.repeat(32), device: 'Tablet' } };
  state.model = { sync: { phase: 'offer', offer: other } };
  prompt.render();
  state.model = { sync: { phase: 'offer', offer: { ...other, kind: 'remote-ahead' } } };
  prompt.render();
  assert.equal(state.spoken.length, 3, 'a different device or kind is worth announcing');
  state.model = { sync: { phase: 'clear' } };
  prompt.render();
  state.model = { sync: { phase: 'offer', offer: other } };
  prompt.render();
  assert.equal(state.spoken.length, 4, 'a new offer after a clear check is announced');
});

test('a failed cloud check exposes a warned override and a current kept copy exposes Go back', async () => {
  const connected = { ...CLOUD, on: true, agreed: true, backup: { phase: 'waiting', code: 'check-failed' } };
  const card = cloudCard({ ...connected, sync: { phase: 'failed', error: 'OneDrive did not answer.', canOverride: true } });
  assert.match(card.nodes.status.textContent, /backups from this device are paused/i);
  assert.equal(card.nodes.syncCheck.hidden, false);
  assert.equal(card.nodes.syncOverride.hidden, false);
  card.nodes.syncCheck._fire();
  await settled();
  card.state.answers.push(true);
  card.nodes.syncOverride._fire();
  await settled();
  assert.match(card.state.asked[0].body, /may not have the newest/i);
  assert.deepEqual(card.state.calls.map(([name]) => name), ['sync-check', 'sync-override']);
  card.show({ ...connected, sync: { phase: 'clear', kept: { id: 'kept' }, historyUnknown: true } });
  assert.equal(card.nodes.syncBack.hidden, false);
  assert.match(card.nodes.status.textContent, /earlier kept copies may exist/i);
  card.state.answers.push(true);
  card.nodes.syncBack._fire();
  await settled();
  assert.ok(card.state.calls.some(([name]) => name === 'sync-back'));
  card.show({ ...connected, sync: { phase: 'clear', kept: { id: 'kept' }, keptUnavailable: true } });
  assert.equal(card.nodes.syncBack.hidden, true, 'an unconfirmed replacement withdraws the older action');
  assert.match(card.nodes.status.textContent, /Go back is unavailable/);
  assert.equal(card.nodes.status.classList.contains('notice-warn'), true);
});

test('unchecked-backup review keeps later batches mandatory and confirmation cancelable', async () => {
  const connected = { ...CLOUD, on: true, agreed: true, backup: { phase: 'waiting' } };
  const first = {
    checked: 16, remaining: 1, remotes: [{ device: 'Phone', createdAt: 123, readCount: 2 }],
    unchecked: [{ name: 'recap-page-backup-v2-unreadable.json.gz', reason: 'Unsupported backup format or identity' }],
  };
  const card = cloudCard({ ...connected, sync: { phase: 'review', review: first } });
  assert.equal(card.nodes.syncCheck.hidden, false);
  assert.equal(card.nodes.syncOverride.hidden, true, 'later batches cannot be silently skipped');
  assert.equal(card.nodes.syncReview.hidden, false);
  assert.equal(card.nodes.status.classList.contains('notice-warn'), true);
  const complete = { ...first, checked: 17, remaining: 0 };
  card.show({ ...connected, sync: { phase: 'review', review: complete } });
  assert.equal(card.nodes.syncCheck.hidden, true);
  assert.equal(card.nodes.syncOverride.textContent, 'Continue with unchecked backups');
  card.state.answers.push(false);
  card.nodes.syncOverride._fire();
  await settled();
  assert.deepEqual(card.state.calls, [], 'cancel cannot resume uploads');
  assert.match(card.state.asked[0].body, /applies only to this check/);
  card.state.answers.push(true);
  card.nodes.syncOverride._fire();
  await settled();
  assert.deepEqual(card.state.calls, [['sync-override', complete]], 'confirmation names the exact reviewed list');
});

test('identical failed cloud checks are spoken once until a check succeeds', () => {
  const spoken = [];
  const connected = { ...CLOUD, on: true, agreed: true, backup: { phase: 'waiting', code: 'check-failed' } };
  const checking = { ...connected, sync: { phase: 'checking' } };
  const failed = { ...connected, sync: { phase: 'failed', error: 'OneDrive did not answer.', canOverride: true } };
  const card = cloudCard(checking, { announce: (text) => spoken.push(text) });
  card.show(failed);
  for (let retry = 0; retry < 3; retry += 1) {
    card.show(checking);
    card.show(failed);
  }
  assert.equal(spoken.length, 1, 'retries do not repeat the same failure');
  assert.match(card.nodes.status.textContent,
    /Backups from this device are paused until Recap Page can check for progress from your other devices\./);
  card.show({ ...connected, sync: { phase: 'clear' } });
  card.show(checking);
  card.show(failed);
  assert.equal(spoken.length, 2, 'the same failure is new after a successful check');
});

test('a failed cloud check uses the owner-approved paused-backup wording', () => {
  const connected = { ...CLOUD, on: true, agreed: true, backup: { phase: 'waiting', code: 'check-failed' } };
  const card = cloudCard({ ...connected, sync: { phase: 'failed', error: 'OneDrive did not answer.', canOverride: true } });
  assert.match(card.nodes.status.textContent,
    /Backups from this device are paused until Recap Page can check for progress from your other devices\./);
});

test('a failed cloud action is accurately described and leaves its announcement to the action report', () => {
  const spoken = [];
  const connected = { ...CLOUD, on: true, agreed: true, backup: { phase: 'waiting', code: 'check-failed' } };
  const card = cloudCard({ ...connected, sync: { phase: 'working' } }, { announce: (text) => spoken.push(text) });
  const failure = { ...connected, sync: {
    phase: 'failed', action: 'load', error: 'The cloud safety copy could not be verified, so nothing was replaced.',
    canOverride: true,
  } };
  card.show(failure);
  assert.deepEqual(spoken, [], 'the action report is the only spoken failure');
  assert.match(card.nodes.status.textContent, /cloud progress could not be loaded/i);
  assert.doesNotMatch(card.nodes.status.textContent, /cloud check did not finish/i);
  card.show({ ...connected, sync: { phase: 'checking' } });
  card.show({ ...failure, sync: { ...failure.sync, action: null } });
  assert.deepEqual(spoken, [], 'an identical retry remains quiet until a check succeeds');
});

test('a failed Load does not say the cloud check failed', () => {
  const connected = { ...CLOUD, on: true, agreed: true, backup: { phase: 'waiting', code: 'check-failed' } };
  const card = cloudCard({ ...connected, sync: {
    phase: 'failed', action: 'load', error: 'The cloud safety copy could not be verified.', canOverride: true,
  } });
  assert.match(card.nodes.status.textContent, /cloud progress could not be loaded/i);
  assert.doesNotMatch(card.nodes.status.textContent, /cloud check did not finish/i);
});

test('the kept-copy confirmation uses the owner-approved action label', async () => {
  const connected = { ...CLOUD, on: true, agreed: true, backup: { phase: 'waiting', code: 'check-failed' } };
  const card = cloudCard({ ...connected, sync: { phase: 'clear', kept: { id: 'kept' } } });
  card.state.answers.push(true);
  card.nodes.syncBack._fire();
  await settled();
  assert.equal(card.state.asked[0].confirmLabel, 'Restore earlier progress');
});

test('an unconfirmed cloud hold does not claim that every upload is paused', () => {
  const connected = { ...CLOUD, on: true, agreed: true, backup: { phase: 'waiting', code: 'check-failed' } };
  const error = 'The cloud upload hold could not be confirmed. Turn automatic backup off on this device until the check can finish.';
  const card = cloudCard({ ...connected, sync: { phase: 'failed', code: 'hold-unconfirmed', error, canOverride: true } });
  assert.match(card.nodes.status.textContent, /upload hold could not be confirmed/i);
  assert.match(card.nodes.status.textContent, /turn automatic backup off/i);
  assert.doesNotMatch(card.nodes.status.textContent, /automatic backups are paused/i);
});

test('the Google sign-in button follows the offered providers and sends the chosen provider', async () => {
  const signedOut = { ...CLOUD, host: 'not-connected', account: null };
  const card = cloudCard({ ...signedOut, providers: ['onedrive'] });
  assert.equal(card.nodes.signIn.hidden, false);
  assert.equal(card.nodes.signInGoogle.hidden, true);
  card.show({ ...signedOut, providers: ['onedrive', 'googledrive'] });
  assert.equal(card.nodes.signIn.hidden, false);
  assert.equal(card.nodes.signInGoogle.hidden, false);
  card.nodes.signInGoogle._fire();
  await settled();
  assert.deepEqual(card.state.calls, [['connect', 'googledrive']]);
  card.show({ ...CLOUD, provider: 'googledrive', host: 'needs-sign-in', providers: ['onedrive', 'googledrive'] });
  assert.equal(card.nodes.signIn.hidden, true);
  assert.equal(card.nodes.signInGoogle.hidden, false);
  card.nodes.signInGoogle._fire();
  await settled();
  assert.deepEqual(card.state.calls, [['connect', 'googledrive'], ['connect', 'googledrive']]);
  card.show({ ...CLOUD, provider: 'googledrive', providers: ['onedrive', 'googledrive'] });
  assert.equal(card.nodes.signIn.hidden, true);
  assert.equal(card.nodes.signInGoogle.hidden, true);
});

test('the progress-check explanation appears only for OneDrive', () => {
  const card = cloudCard(CLOUD);
  assert.equal(card.nodes.syncAbout.hidden, false);
  card.show({ ...CLOUD, provider: 'googledrive' });
  assert.equal(card.nodes.syncAbout.hidden, true);
  card.show({ ...CLOUD, provider: 'icloud' });
  assert.equal(card.nodes.syncAbout.hidden, true);
  card.show({ ...CLOUD, provider: 'onedrive' });
  assert.equal(card.nodes.syncAbout.hidden, false);
});

test('the cloud card shows only what each state allows, and nothing at all in a build without cloud backup', () => {
  const card = cloudCard({ ...CLOUD, shown: false });
  assert.equal(card.nodes.card.hidden, true);

  card.show({ ...CLOUD, host: 'not-connected', account: null });
  assert.equal(card.nodes.card.hidden, false);
  assert.deepEqual(card.shown(), ['intro', 'primary', 'signIn'], 'signed out: what it does, and Sign in with Microsoft');

  card.show({ ...CLOUD, host: 'signing-in', account: null, signInExpiresAt: 300 });
  assert.deepEqual(card.shown(), ['intro', 'status']);
  assert.equal(card.nodes.status.textContent, 'Finish signing in to Microsoft in the browser window that opened. The sign-in stops by itself at T300.');

  card.show({ ...CLOUD, discovery: FOUND });
  assert.deepEqual(card.shown(), ['status', 'auto', 'discovery', 'actions', 'disconnect'], 'connected, not agreed: the account first');
  assert.deepEqual([card.nodes.autoInput.checked, card.nodes.discovery.open], [false, true]);
  assert.equal(card.nodes.status.textContent, 'Connected to OneDrive as reader@example.test.');

  const on = { ...CLOUD, agreed: true, on: true, hasStream: true, discovery: FOUND };
  card.show({ ...on, backup: { phase: 'saving', code: null, retryAt: null, lastUploadAt: 500 } });
  assert.deepEqual(card.shown(), ['status', 'progress', 'auto', 'discovery', 'actions', 'remove', 'disconnect']);
  assert.equal(card.nodes.autoInput.checked, true);
  card.show({ ...on, backup: { phase: 'failed', code: 'quota', retryAt: null, lastUploadAt: 500 } });
  assert.ok(card.shown().includes('retry'));
  assert.match(card.nodes.status.textContent, /Backups stopped\. Free space in OneDrive, then try again\. Last backed up T500\.$/);
  card.show({ ...on, backup: { phase: 'retrying', retryAt: 900, lastUploadAt: 500 } });
  assert.equal(card.nodes.retry.hidden, true);

  card.show({ ...on, host: 'needs-sign-in' });
  assert.deepEqual(card.shown(), ['status', 'primary', 'signIn', 'auto', 'actions', 'disconnect'], 'sign in again, or turn off, or disconnect');
  card.show({ ...on, host: 'not-answering', account: null });
  assert.deepEqual(card.shown(), ['status', 'auto'], 'the app is not answering: only turning it off here');
  card.show({ ...CLOUD, host: 'unavailable', account: null, message: 'Windows is restricting PowerShell.' });
  assert.deepEqual(card.shown(), ['status', 'actions', 'disconnect']);
  assert.equal(card.nodes.status.textContent, 'Windows is restricting PowerShell.');
  card.show({ ...CLOUD, agreed: true, askedAgain: true, discovery: FOUND });
  assert.equal(card.nodes.autoInput.checked, false, 'agreed to another connection: asked again');
  assert.match(card.nodes.status.textContent, /connected again since this browser agreed/);
  // When the host knows why, the card says that instead: the person deleted the folder, and nobody signed in
  // again (P02-T07 decision 2).
  const reason = 'The Recap Page folder was deleted from OneDrive, so cloud backup asks again before it makes a new one.';
  card.show({ ...CLOUD, agreed: true, askedAgain: true, reason, discovery: FOUND });
  assert.equal(card.nodes.status.textContent, `Connected to OneDrive as reader@example.test. ${reason}`);
  assert.equal(card.nodes.autoInput.checked, false);
  card.show({ ...CLOUD, agreed: true, reason, discovery: FOUND });
  assert.equal(card.nodes.status.textContent, 'Connected to OneDrive as reader@example.test.', 'only a browser being asked again is told why');
});

// Coordinator decision, 2026-10-28: the line under the card says what the switch shows, or nothing.
test('the line under the card never says automatic backup is on beside an unticked switch, nor off beside a ticked one', async () => {
  const on = { ...CLOUD, agreed: true, on: true, hasStream: true, discovery: FOUND };
  const reason = 'The Recap Page folder was deleted from OneDrive, so cloud backup asks again before it makes a new one.';
  const ON = 'Automatic backup is on for this browser.';
  // Asked again once on: the person deleted the folder, so the host says why, or another profile reconnected.
  for (const asked of [{ reason }, { reason: null }]) {
    const card = cloudCard({ ...CLOUD, discovery: FOUND }, { onTurnOn: async () => { card.state.model = on; } });
    await card.nodes.autoInput._fire({ target: { checked: true } });
    await settled();
    assert.deepEqual([card.state.notices.at(-1)?.[1], card.nodes.report.children, card.nodes.autoInput.checked], [ON, [ON], true]);
    card.show({ ...on, on: false, askedAgain: true, ...asked });
    assert.equal(card.nodes.autoInput.checked, false);
    assert.deepEqual(card.nodes.report.children, [], `withdrawn once the switch shows off (${asked.reason ? 'folder deleted' : 'reconnected'})`);
    card.show(on);
    assert.deepEqual(card.nodes.report.children, [], 'and not put back');
  }
  // The host held another connection by the time this browser agreed: never said to be on at all.
  const raced = cloudCard({ ...CLOUD, discovery: FOUND }, { onTurnOn: async () => { raced.state.model = { ...on, on: false, askedAgain: true }; } });
  await raced.nodes.autoInput._fire({ target: { checked: true } });
  await settled();
  assert.deepEqual([raced.state.notices, raced.nodes.autoInput.checked], [[], false]);
  // Disconnected in another profile: consent is still recorded, but the switch is hidden and nothing backs up.
  const gone = cloudCard({ ...CLOUD, discovery: FOUND }, { onTurnOn: async () => { gone.state.model = on; } });
  await gone.nodes.autoInput._fire({ target: { checked: true } });
  await settled();
  gone.show({ ...on, host: 'not-connected', account: null, on: false });
  assert.deepEqual([gone.nodes.auto.hidden, gone.nodes.report.children], [true, []]);
  // Off stays true while the switch is hidden, and is withdrawn once another tab turns backups on.
  const off = cloudCard(on, { onTurnOff: async () => { off.state.model = { ...CLOUD, agreed: false, hasStream: true, discovery: FOUND }; } });
  await off.nodes.autoInput._fire({ target: { checked: false } });
  await settled();
  const OFF = 'Automatic backup is off for this browser. Backups already in OneDrive stay there.';
  assert.deepEqual(off.nodes.report.children, [OFF]);
  off.show({ ...CLOUD, host: 'not-connected', account: null, agreed: false });
  assert.deepEqual(off.nodes.report.children, [OFF], 'disconnected elsewhere: still off');
  off.show(on);
  assert.deepEqual(off.nodes.report.children, [], 'turned on in another tab: withdrawn');
});

// Focus never falls to the page. An action whose control is gone afterwards hands focus to the status line,
// or, when that says nothing, to the report of what was done, which is there while the card is (stage 3
// review, S3b-1).
test('after Try again now and after Disconnect, focus lands on what the card says', async () => {
  const on = { ...CLOUD, agreed: true, on: true, hasStream: true, discovery: FOUND };
  const card = cloudCard({ ...on, backup: { phase: 'failed', code: 'quota', retryAt: null, lastUploadAt: 5 } }, {
    onRetry: () => {
      card.state.calls.push(['retry']);
      card.show({ ...on, backup: { phase: 'saving', code: null, retryAt: null, lastUploadAt: 5 } });
    },
    onDisconnect: async () => { card.state.model = { ...CLOUD, host: 'not-connected', account: null }; },
  });
  assert.equal(card.nodes.retry.hidden, false);
  await card.nodes.retry._fire();
  await settled();
  assert.deepEqual([card.state.calls.at(-1), card.nodes.retry.hidden, card.nodes.status.focused], [['retry'], true, true],
    'the button went with the failure, so the status line has focus');
  card.state.answers.push({ choice: false });
  await card.nodes.disconnect._fire();
  await settled();
  assert.deepEqual([card.nodes.status.hidden, card.nodes.disconnect.hidden, card.nodes.report.focused], [true, true, true],
    'the control and the status line are gone, so the report of the disconnect has focus');
});

test('disconnect focuses its outcome even when the earlier-copy warning remains visible', async () => {
  const on = { ...CLOUD, agreed: true, on: true, hasStream: true, earlierKept: 0, discovery: FOUND };
  const card = cloudCard(on, {
    onDisconnect: async () => {
      card.state.model = { ...CLOUD, host: 'not-connected', account: null, hasStream: true, earlierKept: 1 };
    },
  });
  card.state.answers.push({ choice: false });
  await card.nodes.disconnect._fire();
  await settled();
  assert.equal(card.nodes.status.hidden, false);
  assert.equal(card.nodes.report.focused, true, 'the completed action, not the unrelated warning, receives focus');
});

// Said once each, as it happens, through the page's announcer: signing in, a sign-in that failed, a sign-in
// to make again, and backups that stopped. The line itself is not live, or it would also speak every
// "Backing up now". Stopped and failed states wear the warning notice, whose mark is not color alone
// (stage 3 review, S3b-2).
test('the card announces each change a person must hear once, as it happens, and marks stops and failures as warnings', () => {
  const spoken = [];
  const quiet = cloudCard({ ...CLOUD, host: 'needs-sign-in' }, { announce: (text) => spoken.push(text) });
  assert.deepEqual([spoken, quiet.nodes.status.classList.contains('notice-warn')], [[], true], 'what a page finds when it opens is not news');
  const card = cloudCard({ ...CLOUD, host: 'not-connected', account: null }, { announce: (text) => spoken.push(text) });
  const warned = () => card.nodes.status.classList.contains('notice') && card.nodes.status.classList.contains('notice-warn');
  card.show({ ...CLOUD, host: 'signing-in', account: null, signInExpiresAt: 300 });
  card.show({ ...CLOUD });
  card.show({ ...CLOUD });
  assert.deepEqual([spoken, warned()], [['Connected to OneDrive as reader@example.test.'], false], 'signed in, said once');
  card.show({ ...CLOUD, host: 'signing-in', account: null, signInExpiresAt: 300 });
  card.show({ ...CLOUD, host: 'not-connected', account: null, message: 'Sign-in was cancelled.' });
  assert.deepEqual([spoken.at(-1), warned()], ['Sign-in was cancelled.', true]);
  const on = { ...CLOUD, agreed: true, on: true, hasStream: true };
  card.show({ ...on, backup: { phase: 'up-to-date', code: null, retryAt: null, lastUploadAt: 5 } });
  card.show({ ...on, host: 'needs-sign-in' });
  card.show({ ...on, host: 'needs-sign-in' });
  assert.deepEqual([spoken.at(-1), warned()], ['Microsoft asked for the sign-in to be made again, so backups have stopped. Sign in to carry on.', true]);
  card.show({ ...on, backup: { phase: 'failed', code: 'quota', retryAt: null, lastUploadAt: 5 } });
  card.show({ ...on, backup: { phase: 'failed', code: 'quota', retryAt: null, lastUploadAt: 5 } });
  assert.deepEqual([/Backups stopped\. Free space in OneDrive/.test(spoken.at(-1)), warned()], [true, true]);
  card.show({ ...on, backup: { phase: 'saving', code: null, retryAt: null, lastUploadAt: 5 } });
  assert.equal(warned(), false, 'backing up again is no warning');
  card.show({ ...CLOUD, agreed: true, askedAgain: true });
  assert.deepEqual([/connected again since this browser agreed/.test(spoken.at(-1)), warned()], [true, true], 'asked again: backups stopped');
  assert.equal(spoken.length, 5, 'one announcement for each of the five changes, and none for the rest');
});

// A record that fails its checks stops backups until automatic backup is turned on again, which starts a
// new stream; the owner's words, approved 2026-10-28 (stage 3 review, S3b-7). A record the browser could
// not read at all may be intact, so the card says nothing about it that it cannot know.
test('a record that fails its checks is said in the status line, as a warning heard once', () => {
  const unreadable = { ...CLOUD, recordProblem: 'This browser\'s cloud backup record cannot be read.', recordUnreadable: true };
  assert.equal(cloudCardStatus(unreadable),
    'Connected to OneDrive as reader@example.test. This browser could not read its cloud backup settings, so backups have stopped. Turning automatic backup on starts them again. This browser\'s earlier backups will then be listed as another device\'s.');
  assert.equal(cloudCardStatus({ ...CLOUD, recordProblem: 'This browser could not keep its cloud backup record.' }),
    'Connected to OneDrive as reader@example.test.', 'a record that could not be read at all may be intact');
  const spoken = [];
  const card = cloudCard({ ...CLOUD }, { announce: (text) => spoken.push(text) });
  card.show(unreadable);
  card.show(unreadable);
  assert.deepEqual([spoken, card.nodes.status.classList.contains('notice-warn')], [[cloudCardStatus(unreadable)], true]);
});

test('a saved-copy record failure is announced even while another backup warning remains', () => {
  const spoken = [];
  const failed = { ...CLOUD, on: true, backup: { phase: 'failed', code: 'quota', retryAt: null, lastUploadAt: null } };
  const card = cloudCard(failed, { announce: (text) => spoken.push(text) });
  const unchecked = { ...failed, keptProblem: true };
  card.show(unchecked);
  card.show(unchecked);
  assert.deepEqual(spoken, [cloudCardStatus(unchecked)]);
  card.show(failed);
  card.show(unchecked);
  assert.deepEqual(spoken, [cloudCardStatus(unchecked), cloudCardStatus(unchecked)]);
});

test('a continuing saved-copy warning is not announced again when another warning clears', () => {
  const spoken = [];
  const failed = { ...CLOUD, on: true, backup: { phase: 'failed', code: 'quota', retryAt: null, lastUploadAt: null } };
  const card = cloudCard(failed, { announce: (text) => spoken.push(text) });
  const unchecked = { ...failed, keptProblem: true };
  card.show(unchecked);
  card.show({ ...unchecked, backup: { phase: 'saving', code: null, retryAt: null, lastUploadAt: null } });
  assert.deepEqual(spoken, [cloudCardStatus(unchecked)]);
});

test('recorded copies needing attention are visible, counted, and announced once', () => {
  const spoken = [];
  const normal = { ...CLOUD, hasStream: true, earlierKept: 0, keptAttention: 0 };
  const card = cloudCard(normal, { announce: (text) => spoken.push(text) });
  const one = { ...normal, keptAttention: 1 };
  assert.match(cloudCardStatus(one), /One saved or attempted cloud copy could not be confirmed or removed/);
  assert.match(cloudCardStatus(one), /delete any unwanted copies by hand/i);
  card.show(one);
  card.show(one);
  assert.equal(card.nodes.status.classList.contains('notice-warn'), true);
  assert.deepEqual(spoken, [cloudCardStatus(one)]);

  const two = { ...normal, keptAttention: 2 };
  card.show(two);
  assert.match(cloudCardStatus(two), /2 saved or attempted cloud copies could not be confirmed or removed/);
  assert.deepEqual(spoken, [cloudCardStatus(one), cloudCardStatus(two)]);
  card.show(normal);
  assert.equal(card.nodes.status.classList.contains('notice-warn'), false);
});

test('what backups are doing is said in words for every state the coordinator reports', () => {
  const said = (phase, code = null, retryAt = null, lastUploadAt = 7) => cloudBackupStatus({ phase, code, retryAt, lastUploadAt }, { when, at: when });
  assert.equal(said('saving'), 'Backing up now. Last backed up T7.');
  assert.equal(said('up-to-date'), 'Backed up T7.');
  assert.equal(said('pending'), 'Backup pending. Last backed up T7.');
  assert.equal(said('waiting', 'offline'), 'Backups wait for a network connection. Last backed up T7.');
  assert.equal(said('waiting', 'paused', null, null), 'Backups wait for the restore to finish.');
  assert.equal(said('retrying', 'timeout', 99), 'Backup didn’t finish. Retrying at T99. Last backed up T7.');
  for (const code of ['oversize', 'too-large']) assert.match(said('failed', code), /^Your saved data is larger than a cloud backup can be/);
  assert.match(said('failed', 'storage'), /could not read its saved data or its cloud backup record/);
  assert.match(said('failed', 'hash'), /^A backup could not be made, so backups have stopped until your data changes or you try again\./);
  assert.equal(cloudCardStatus({ ...CLOUD, host: 'needs-sign-in' }), 'Microsoft asked for the sign-in to be made again, so backups have stopped. Sign in to carry on.');
  assert.equal(cloudCardStatus({ ...CLOUD, host: 'not-connected', message: 'Sign-in was cancelled.' }), 'Sign-in was cancelled.');
});

test('the backups found are listed by device with Restore buttons named for what they restore, kept while backups go on', () => {
  const card = cloudCard({ ...CLOUD, discovery: FOUND });
  const [device, unrecognized] = card.nodes.found.children.filter((child) => child.tag !== 'button').slice(-2);
  assert.equal(device.children[0].textContent, 'Phone');
  const buttons = card.nodes.found.querySelectorAll('button');
  assert.deepEqual(buttons.map((button) => [button.attributes.id, button.textContent, button.dataset.cloudCopy, button.dataset.cloudGeneration]), [
    [`cloud-copy-${STREAM}-current`, 'Restore', 'current', '9'], [`cloud-copy-${STREAM}-previous`, 'Restore', 'previous', '8'], [undefined, 'Check again', undefined, undefined],
  ]);
  assert.deepEqual(buttons.slice(0, 2).map((button) => button.attributes['aria-label']), [
    'Restore the newest backup from Phone, made T900', 'Restore the earlier backup from Phone, made T800',
  ], 'each name starts with what the button says');
  assert.match(device.children.at(-1).textContent, /^1 more backup could not be read, so it is not offered\.$/);
  assert.equal(unrecognized.textContent, '2 other files in the folder were left alone.');
  const drawn = card.nodes.found.children;
  card.show({ ...CLOUD, discovery: FOUND, on: true, agreed: true, backup: { phase: 'saving', code: null, retryAt: null, lastUploadAt: null } });
  assert.equal(card.nodes.found.children, drawn, 'not redrawn, so a focused Restore keeps focus');
});

test('restoring a backup from the account reads it again and asks with the danger answer; Cancel applies nothing', async () => {
  const card = cloudCard({ ...CLOUD, discovery: FOUND });
  const [newest] = card.nodes.found.querySelectorAll('button');
  card.nodes.found._fire({ target: newest });
  await settled();
  assert.deepEqual(card.state.calls.map(([name]) => name), ['fetch'], 'read and checked again first');
  const [question] = card.state.asked;
  assert.deepEqual([question.title, question.confirmLabel, question.danger], ['Restore the backup from Phone, T900?', 'Restore this backup', true]);
  assert.ok(question.body.startsWith('This backup replaces reading data (2 lists), completion history (3 records)'), question.body);
  assert.match(question.body, /Deletes any current import draft: this backup has none/);
  assert.ok(!question.body.includes('file'), 'a backup from the account is never called a file');

  card.state.answers.push(true);
  card.nodes.found._fire({ target: newest });
  await settled();
  assert.deepEqual(card.state.calls.slice(-2), [['restore', '{"backup":true}'], ['finished', 'Backup restored from OneDrive. Any import draft from it waits in Search for your review.']]);

  const gone = cloudCard({ ...CLOUD, discovery: FOUND }, {
    onFetch: async () => { throw new Error('That backup is no longer in the cloud account. Nothing was changed.'); },
  });
  gone.nodes.found._fire({ target: gone.nodes.found.querySelectorAll('button')[0] });
  await settled();
  assert.deepEqual(gone.state.notices, [['#cloud-backup-report', 'That backup is no longer in the cloud account. Nothing was changed.', 'error']]);
  assert.deepEqual(gone.state.asked, [], 'nothing is asked about a backup that is gone');
});

test('deleting this device\'s backups asks first, names the account, says the recycle bin keeps them, and says what is left when it stops part way', async () => {
  const card = cloudCard({ ...CLOUD, agreed: true, on: true, hasStream: true });
  card.nodes.remove._fire();
  await settled();
  const [question] = card.state.asked;
  assert.deepEqual([question.title, question.confirmLabel, question.danger], ['Delete this device\'s cloud backups?', 'Delete cloud backups', true]);
  // The owner's words, shortened with the owner's approval on 2026-10-30 (#810, P03-T04).
  assert.equal(question.body, 'This turns automatic backup off and deletes every backup this browser made in the OneDrive account '
    + 'reader@example.test. Backups from other devices or other accounts are kept; delete those in OneDrive. Deleted backups stay in '
    + 'OneDrive\'s recycle bin for up to 30 days, but Recap Page cannot bring them back.');
  assert.deepEqual(card.state.calls, [], 'Cancel deletes nothing');

  const deleting = async (result, model = { ...CLOUD, agreed: true, on: true, hasStream: true }, after = null) => {
    const each = cloudCard(model, {
      onDeleteOwn: async () => {
        if (after) each.state.model = after;
        if (result instanceof Error) throw result;
        return result;
      },
    });
    each.state.answers.push(true);
    each.nodes.remove._fire();
    await settled();
    return each.state.notices.at(-1);
  };
  assert.deepEqual(await deleting({ deleted: 2, failed: [] }), ['#cloud-backup-report', 'Deleted 2 backups of this browser from the OneDrive account '
    + 'reader@example.test, where they stay in the recycle bin for up to 30 days unless it is emptied. Automatic backup is off for this browser.', 'ok']);
  assert.deepEqual(await deleting({ deleted: 1, failed: [] }), ['#cloud-backup-report', 'Deleted 1 backup of this browser from the OneDrive account '
    + 'reader@example.test, where it stays in the recycle bin for up to 30 days unless it is emptied. Automatic backup is off for this browser.', 'ok']);
  assert.deepEqual(await deleting({ deleted: 0, failed: [] }),   ['#cloud-backup-report', 'No backups of this browser were in the OneDrive account '
      + 'reader@example.test. Any it made in another account are still there. Automatic backup is off for this browser.', 'ok']);
  assert.deepEqual(await deleting({ deleted: 1, failed: [{ id: 'item-2', name: 'b', code: 'timeout' }] }), ['#cloud-backup-report',
    'Deleted 1 of 2 backups of this browser from the OneDrive account reader@example.test. 1 backup could not be deleted (OneDrive did not answer in time). '
    + 'Automatic backup is off for this browser; delete again to finish.', 'warn']);
  assert.match((await deleting({ deleted: 0, failed: [] }, { ...CLOUD, account: null, agreed: true, on: true, hasStream: true }))[1],
    /^No backups of this browser were in this OneDrive account\. /, 'no account name: this OneDrive account');
  // A deletion that fails before deleting anything says automatic backup is off only when it is (S3a-4).
  const late = new Error('The Recap Page app did not answer in time.');
  assert.deepEqual(await deleting(late, undefined, { ...CLOUD, agreed: false, hasStream: true }), ['#cloud-backup-report',
    'Nothing was deleted. The Recap Page app did not answer in time. Automatic backup is off for this browser.', 'error']);
  assert.deepEqual(await deleting(late, undefined, { ...CLOUD, agreed: true, on: true, hasStream: true }), ['#cloud-backup-report',
    'Nothing was deleted. The Recap Page app did not answer in time.', 'error'], 'consent never withdrawn: nothing more to say');
});

test('disconnecting offers deleting this device\'s backups as an unchecked choice, and asks again before leaving some behind', async () => {
  const model = { ...CLOUD, agreed: true, on: true, hasStream: true };
  const plain = cloudCard(model);
  plain.state.answers.push({ choice: false });
  plain.nodes.disconnect._fire();
  await settled();
  const [question] = plain.state.asked;
  assert.deepEqual([question.title, question.confirmLabel, question.choiceLabel, question.choiceConfirmLabel],
    ['Disconnect OneDrive?', 'Disconnect', 'Also delete this device\'s backups from OneDrive', 'Delete and disconnect']);
  assert.match(question.body, /for every browser profile on this Windows account/);
  assert.deepEqual(plain.state.calls.map(([name]) => name), ['disconnect'], 'the box left unchecked deletes nothing');

  const stuck = cloudCard(model, { onDeleteOwn: async () => ({ deleted: 0, failed: [{ id: 'x', name: 'x', code: 'needs-sign-in' }] }) });
  stuck.state.answers.push({ choice: true }, false);
  stuck.nodes.disconnect._fire();
  await settled();
  assert.deepEqual(stuck.state.asked.map((asked) => asked.title), ['Disconnect OneDrive?', 'Disconnect with backups still in OneDrive?'], 'one question at a time');
  assert.equal(stuck.state.asked[1].danger, undefined, 'disconnecting can be undone by signing in again');
  assert.deepEqual(stuck.state.calls, [], 'declined: still connected');
  stuck.state.answers.push({ choice: true }, true);
  stuck.nodes.disconnect._fire();
  await settled();
  assert.deepEqual(stuck.state.calls.map(([name]) => name), ['disconnect']);

  const backedOut = cloudCard(model);
  backedOut.nodes.disconnect._fire();
  await settled();
  assert.deepEqual(backedOut.state.calls, [], 'Cancel changes nothing');
});

// The deletion is offered only where it can be made, so only that question says "unless"; with a sign-in
// to make again, the plain question says how to delete first. The owner's words, approved 2026-10-28
// (stage 3 review, S3a-5 and S3b-6).
test('the disconnect question offers deleting only where it can, and otherwise says how', async () => {
  const LEAD = 'Recap Page forgets the OneDrive sign-in for every browser profile on this Windows account, and automatic backup stops in each of them.';
  const asked = async (model) => {
    const card = cloudCard(model);
    card.nodes.disconnect._fire();
    await settled();
    return card.state.asked[0].body;
  };
  assert.equal(await asked({ ...CLOUD, agreed: true, on: true, hasStream: true }),
    `${LEAD} Backups already in OneDrive stay there unless you also delete this device's.`, 'with the choice');
  assert.equal(await asked({ ...CLOUD, hasStream: false }), `${LEAD} Backups already in OneDrive stay there.`, 'nothing of this browser to delete');
  assert.equal(await asked({ ...CLOUD, host: 'unavailable', account: null, hasStream: true }), `${LEAD} Backups already in OneDrive stay there.`);
  assert.equal(await asked({ ...CLOUD, host: 'needs-sign-in', agreed: true, hasStream: true }),
    `${LEAD} Backups already in OneDrive stay there. To delete this device's backups first, sign in again, then choose Delete this device's cloud backups.`);
});

test('the erase question names cloud backup only while erasing changes it', async () => {
  assert.equal(cloudEraseNote({ ...CLOUD, shown: false }), null);
  assert.equal(cloudEraseNote({ ...CLOUD, host: 'not-connected', account: null }), null);
  for (const host of ['connected', 'needs-sign-in', 'signing-in', 'unavailable']) {
    assert.equal(cloudEraseNote({ ...CLOUD, host }), 'Cloud backup is disconnected too, for every browser profile on this Windows account. Backups already in OneDrive stay there.', host);
  }
  assert.equal(cloudEraseNote({ ...CLOUD, host: 'not-answering', agreed: true }), 'This browser\'s cloud backup settings are erased too. Backups already in OneDrive stay there.');

  const nodes = stubElements();
  const asked = [];
  const view = createDataView(stubDeps({
    elements: () => nodes,
    getCloudEraseNote: () => cloudEraseNote(CLOUD),
    askConfirm: async (options) => { asked.push(options); return false; },
  }));
  view.wire();
  await nodes.btnWipe._fire();
  assert.ok(asked[0].body.includes('\n\nCloud backup is disconnected too, for every browser profile on this Windows account. Backups already in OneDrive stay there.\n\nBack up first.'), asked[0].body);
});

test('the cloud card imports nothing that stores, sends or restores', () => {
  const source = readFileSync(join(ROOT, 'src/js/views/cloud.js'), 'utf8');
  const imported = [...source.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map((match) => match[1]);
  assert.deepEqual(imported, ['./data.js', '../lib/cloudCopy.js'], 'only shared restore and platform wording');
  const wording = readFileSync(join(ROOT, 'src/js/lib/cloudCopy.js'), 'utf8');
  assert.doesNotMatch(wording, /\b(?:import|fetch|indexedDB|localStorage|sessionStorage|globalThis|window|document)\b/, 'platform wording stays free of imports and I/O');
});

// The privacy sentences' two variants (P02-T06): the cloud words only on the host's answer or this browser's
// own consent, which is what shown means, and the words a build without cloud backup says otherwise. A
// Restore button names the copy it restores in the same attribute, "current" or "previous", and exists only
// where cloud backup is, so a switch reaching past the two variants hid every one of them (P02-T07, step 9).
test('the privacy sentences take their cloud variant only where cloud backup is, and Restore buttons stay shown', () => {
  const nodes = ['off', 'on', 'off', 'on', 'current', 'previous'].map((cloudCopy) => ({ dataset: { cloudCopy }, hidden: cloudCopy === 'on' }));
  const importNote = { hidden: true };
  // Matched as the page matches them, so a selector wider than the two variants reaches the buttons here too.
  const root = {
    getElementById: (id) => id === 'import-cloud-note' ? importNote : null,
    querySelectorAll: (selector) => {
      const wanted = selector.split(',').map((part) => {
        const found = /^\s*\[data-cloud-copy(?:="(\w+)")?\]\s*$/.exec(part);
        assert.ok(found, `an attribute selector this fake can match: ${part}`);
        return found[1] ?? null;
      });
      return nodes.filter((node) => wanted.some((value) => value === null || value === node.dataset.cloudCopy));
    },
  };
  const hidden = () => nodes.map((node) => node.hidden);
  renderCloudCopy({ ...CLOUD, shown: false }, root);
  assert.deepEqual(hidden(), [false, true, false, true, false, false], 'a build without cloud backup keeps its own words');
  renderCloudCopy({ ...CLOUD, host: 'not-connected', account: null }, root);
  assert.equal(importNote.hidden, false);
  assert.deepEqual(hidden(), [true, false, true, false, false, false], 'a build with cloud backup says so before anyone connects');
  renderCloudCopy({ ...CLOUD }, root);
  assert.deepEqual(hidden(), [true, false, true, false, false, false], 'and with backups listed, every Restore button is still shown');
  renderCloudCopy({ ...CLOUD, shown: false }, root);
  assert.equal(importNote.hidden, true);
  assert.deepEqual(hidden(), [false, true, false, true, false, false], 'and switches back when the host stops answering for it');
  renderCloudCopy(null, root);
  assert.deepEqual(hidden(), [false, true, false, true, false, false], 'no model reads as no cloud backup');
  assert.doesNotThrow(() => renderCloudCopy({ ...CLOUD }, null), 'a page without the markup is left alone');
});

// -- helpers --

function stubNode(overrides = {}) {
  const listeners = {};
  return {
    hidden: false,
    disabled: false,
    textContent: '',
    value: '',
    checked: false,
    isConnected: true,
    attributes: {},
    getAttribute(name) { return this.attributes[name] ?? null; },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
    closest() { return null; },
    focus() { this.focused = true; },
    addEventListener(name, fn) { listeners[name] = fn; },
    _fire(arg) { return (listeners.change || listeners[Object.keys(listeners)[0]])?.(arg); },
    ...overrides,
  };
}

function stubElements() {
  return {
    apiBase: stubNode(),
    optCovers: stubNode(),
    optTheme: stubNode(),
    optReadingShortcut: stubNode(),
    optDescriptionHiding: stubNode(),
    btnCheckLocalConnection: stubNode(),
    btnExportJson: stubNode(),
    backupContents: stubNode(),
    eraseContents: stubNode(),
    btnExportMd: stubNode(),
    btnExportOrder: stubNode(),
    restoreFile: stubNode(),
    undoRestore: stubNode(),
    restoreCopySummary: stubNode(),
    btnExportRestoreCopy: stubNode(),
    formSettings: stubNode(),
    btnClearCache: stubNode(),
    btnWipe: stubNode(),
    cacheUsage: stubNode(),
    localConnectionReport: stubNode({ replaceChildren() {} }),
    localConnectionStatus: stubNode(),
  };
}

function stubDeps(overrides = {}) {
  return {
    elements: () => stubElements(),
    getApiBase: () => '',
    getSalvageCopies: () => [],
    hasPreRestoreSnapshot: () => false,
    isAllowedApiBase: () => true,
    backupFileRefusal: () => null,
    askConfirm: async () => false,
    notify: () => {},
    onExportJson: () => {},
    onExportMarkdown: () => {},
    onRestore: () => ({ ok: true, errors: [] }),
    onUndoRestore: () => ({ ok: true, errors: [] }),
    onSetCovers: () => {},
    onSetTheme: () => {},
    onSetReadingShortcut: () => {},
    onSetDescriptionHiding: () => {},
    onCheckLocalConnection: () => {},
    onApiBaseSubmit: () => {},
    onClearCache: async () => {},
    onErase: () => {},
    ...overrides,
  };
}

test('the progress notice dismiss records the same Keep decision as the question, and is named for it', async () => {
  const offer = {
    kind: 'remote-ahead', quiet: true, epoch: 'one', localContentDigest: 'local',
    remote: { id: 'phone', digest: 'remote', device: 'Phone', createdAt: 123, readCount: 1, lastReadAt: null },
    local: { readCount: 0, lastReadAt: null }, othersDiffering: 0,
  };
  const nodes = { notice: stubNode(), message: stubNode(), review: stubNode(), dismiss: stubNode() };
  const calls = [];
  const state = { model: { sync: { phase: 'offer', offer } }, spoken: [], pending: [], answers: [] };
  let finish;
  const prompt = createCloudSyncPrompt({
    elements: () => nodes, getModel: () => state.model, when,
    ask: () => new Promise((resolve) => state.answers.push(resolve)),
    withdraw: () => {}, announce: (message) => state.spoken.push(message), report: () => {},
    onKeep: (...args) => { calls.push(['keep', args]); return new Promise((resolve) => { finish = resolve; }); },
    onLoad: async () => { calls.push(['load']); return { ok: true }; }, onFinished: () => {},
    onQuestionChange: (pending) => state.pending.push(pending),
  });
  prompt.wire();
  assert.match(nodes.dismiss.getAttribute('aria-label'), /^Dismiss the progress notice and keep this device's progress$/);
  nodes.dismiss._fire();
  await settled();
  nodes.dismiss._fire();
  nodes.review._fire();
  await settled();
  assert.equal(state.answers.length, 0, 'a question cannot open while the dismissal is recording Keep');
  assert.deepEqual(state.pending, [true], 'the recovery exit is held while the dismissal records its choice');
  finish({ ok: true });
  await settled();
  assert.deepEqual(state.pending, [true, false]);
  assert.equal(state.spoken.at(-1), "This device's progress was kept.");

  nodes.review._fire();
  await settled();
  state.answers.shift()('keep');
  await settled();
  finish({ ok: true });
  await settled();
  assert.deepEqual(calls, [['keep', []], ['keep', []]], 'the dismiss and Keep make one identical call');
});

test('a withdrawn offer shows its notice only to a reader who had the question open', async () => {
  const offer = {
    kind: 'remote-ahead', quiet: true, epoch: 'one', localContentDigest: 'local',
    remote: { id: 'phone', digest: 'remote', device: 'Phone', createdAt: 123, readCount: 1, lastReadAt: null },
    local: { readCount: 0, lastReadAt: null }, othersDiffering: 0,
  };
  const withdrawnNotice = 'Saved data changed, so the earlier cloud choice was withdrawn.';
  const nodes = { notice: stubNode(), message: stubNode(), review: stubNode(), dismiss: stubNode() };
  const state = { model: { sync: { phase: 'offer', offer } }, answers: [] };
  const prompt = createCloudSyncPrompt({
    elements: () => nodes, getModel: () => state.model, when,
    ask: () => new Promise((resolve) => state.answers.push(resolve)),
    withdraw: () => {}, announce: () => {}, report: () => {},
    onKeep: async () => ({ ok: true }), onLoad: async () => ({ ok: true }), onFinished: () => {},
  });
  prompt.wire();
  assert.equal(nodes.notice.hidden, false, 'the quiet offer shows its banner');
  state.model = { sync: { phase: 'checking', notice: withdrawnNotice } };
  prompt.render();
  assert.equal(nodes.notice.hidden, true, 'a withdrawal nobody was answering rechecks quietly');

  state.model = { sync: { phase: 'offer', offer: { ...offer, localContentDigest: 'local-2' } } };
  prompt.render();
  nodes.review._fire();
  await settled();
  state.model = { sync: { phase: 'checking', notice: withdrawnNotice } };
  prompt.render();
  assert.equal(nodes.notice.hidden, false, 'an open question that is withdrawn says so');
  assert.equal(nodes.message.textContent, withdrawnNotice);
  assert.equal(nodes.dismiss.getAttribute('aria-label'), 'Dismiss the cloud notice');
  state.answers.shift()(null);
  await settled();
  nodes.dismiss._fire();
  await settled();
  assert.equal(nodes.notice.hidden, true, 'the withdrawal notice can be dismissed');
  state.model = { sync: { phase: 'checking', notice: withdrawnNotice } };
  prompt.render();
  assert.equal(nodes.notice.hidden, true, 'a dismissed notice does not return for the same withdrawal');
});

function differingOffer(device, othersDiffering, epoch = 'one') {
  return {
    kind: 'remote-ahead', quiet: true, epoch, localContentDigest: 'local',
    remote: { id: device, stream: device, digest: `remote-${device}`, device, createdAt: 123, readCount: 1, lastReadAt: null },
    local: { readCount: 0, lastReadAt: null }, othersDiffering,
  };
}

test('one dismissal keeps this device against every differing device in its check, and stops at a failure', async () => {
  const nodes = { notice: stubNode(), message: stubNode(), review: stubNode(), dismiss: stubNode() };
  const queue = [differingOffer('tablet', 1), differingOffer('laptop', 0)];
  const state = { model: { sync: { phase: 'offer', offer: differingOffer('phone', 2) } }, spoken: [], reports: [] };
  const kept = [];
  const prompt = createCloudSyncPrompt({
    elements: () => nodes, getModel: () => state.model, when,
    ask: () => new Promise(() => {}), withdraw: () => {},
    announce: (message) => state.spoken.push(message), report: (message) => state.reports.push(message),
    onKeep: async () => {
      kept.push(state.model.sync.offer.remote.device);
      // Keep's own recheck publishes the next differing device before Keep returns.
      const next = queue.shift();
      state.model = next ? { sync: { phase: 'offer', offer: next } } : { sync: { phase: 'clear' } };
      prompt.render();
      return { ok: true };
    },
    onLoad: async () => ({ ok: true }), onFinished: () => {},
  });
  prompt.wire();
  nodes.dismiss._fire();
  await settled();
  assert.deepEqual(kept, ['phone', 'tablet', 'laptop'], 'each pass records the same Keep for the next device');
  assert.equal(nodes.notice.hidden, true, 'the banner is gone after one dismissal');
  assert.deepEqual(state.spoken.filter((s) => s === "This device's progress was kept."), ["This device's progress was kept."]);

  kept.length = 0;
  state.model = { sync: { phase: 'offer', offer: differingOffer('phone', 3, 'two') } };
  queue.push(differingOffer('tablet', 2, 'two'), differingOffer('laptop', 1, 'two'), differingOffer('watch', 0, 'other'));
  prompt.render();
  nodes.dismiss._fire();
  await settled();
  assert.deepEqual(kept, ['phone', 'tablet', 'laptop'], 'an offer from a different check is not kept by this dismissal');
  assert.equal(nodes.notice.hidden, false, 'the newer check stays offered');

  kept.length = 0;
  queue.length = 0;
  let calls = 0;
  const failNodes = { notice: stubNode(), message: stubNode(), review: stubNode(), dismiss: stubNode() };
  const failing = createCloudSyncPrompt({
    elements: () => failNodes, getModel: () => state.model, when,
    ask: () => new Promise(() => {}), withdraw: () => {}, announce: () => {},
    report: (message) => state.reports.push(message),
    onKeep: async () => {
      calls += 1;
      state.model = { sync: { phase: 'offer', offer: differingOffer(`next-${calls}`, 1, 'three') } };
      return calls === 1 ? { ok: true } : { ok: false, error: 'Keep failed.' };
    },
    onLoad: async () => ({ ok: true }), onFinished: () => {},
  });
  state.model = { sync: { phase: 'offer', offer: differingOffer('phone', 5, 'three') } };
  failing.wire();
  failNodes.dismiss._fire();
  await settled();
  assert.equal(calls, 2, 'the first failure ends the dismissal');
  assert.equal(state.reports.at(-1), 'Keep failed.');
});

test('a dismissal records Keep only for the offer the reader was shown', async () => {
  const nodes = { notice: stubNode(), message: stubNode(), review: stubNode(), dismiss: stubNode() };
  const withdrawnNotice = 'Saved data changed, so the earlier cloud choice was withdrawn.';
  const state = { model: { sync: { phase: 'offer', offer: differingOffer('phone', 0) } }, answers: [] };
  let keeps = 0;
  const prompt = createCloudSyncPrompt({
    elements: () => nodes, getModel: () => state.model, when,
    ask: () => new Promise((resolve) => state.answers.push(resolve)),
    withdraw: () => {}, announce: () => {}, report: () => {},
    onKeep: async () => { keeps += 1; return { ok: true }; },
    onLoad: async () => ({ ok: true }), onFinished: () => {},
  });
  prompt.wire();
  nodes.review._fire();
  await settled();
  state.model = { sync: { phase: 'checking', notice: withdrawnNotice } };
  prompt.render();
  state.answers.shift()(null);
  await settled();
  assert.equal(nodes.message.textContent, withdrawnNotice, 'the reader is looking at the withdrawal');

  state.model = { sync: { phase: 'offer', offer: differingOffer('tablet', 0, 'two') } };
  nodes.dismiss._fire();
  await settled();
  assert.equal(keeps, 0, 'closing the withdrawal does not keep an offer that arrived unseen');
  assert.equal(nodes.message.textContent, 'Your progress differs between devices.', 'the new offer is drawn instead');

  state.model = { sync: { phase: 'offer', offer: differingOffer('laptop', 0, 'three') } };
  nodes.dismiss._fire();
  await settled();
  assert.equal(keeps, 0, 'a different offer than the one drawn is not kept');
  nodes.dismiss._fire();
  await settled();
  assert.equal(keeps, 1, 'once drawn, the dismissal keeps it');
});
