// The capacity probe: how much of the app's saved data WebKit's localStorage holds at the owner's
// data size, measured through the app's own storage and restore code rather than estimated.
//
// WebKit allows each origin 5 MiB of localStorage and charges a string one or two bytes per
// character by the form the engine holds it in. A string with any character above U+00FF is held in
// the two-byte form, and on the iOS 26.5 and 18.5 Simulators the app's saved reading data was held in
// it even when every character was Latin-1, which is why this probe measures the width as well. A
// complete restore holds two copies of reading data at once, the restored data and the copy kept for
// Undo, and before 4.5.1 it held a third, staged copy. This sweep measures where each kind of data
// stops fitting; restore-target.js beside it checks that a restore 1.2 times the owner's November
// 2026 size fits (#960).
//
// It runs inside the app's own page and leaves localStorage empty when it finishes. Nothing here
// ships in the app: the iOS unit tests load it from the repository, and so can any WebKit browser.
window.recapCapacityProbe = async function recapCapacityProbe({
  targetBytes = 1183 * 1024,
  wideText = true,
  sweep = false,
} = {}) {
  const started = Date.now();
  const base = new URL('./', location.href);
  const load = (path) => import(new URL(path, base).href);
  const [storage, model, complete, restoreEngine, details] = await Promise.all([
    load('js/storage.js'),
    load('js/lib/model.js'),
    load('js/lib/completeBackup.js'),
    load('js/lib/completeRestore.js'),
    load('js/lib/savedDetails.js'),
  ]);
  const reading = details.createReadingStorage(localStorage);
  // An estimate from the characters alone: one byte per character when every character fits in
  // Latin-1, otherwise two. The engine can charge more, which the width measurement below finds.
  const wide = (text) => /[\u0100-\uffff]/.test(text);
  const storedBytes = (text) => text.length * (wide(text) ? 2 : 1);
  const usage = () => {
    let total = 0;
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      total += storedBytes(key) + storedBytes(localStorage.getItem(key) ?? '');
    }
    return total;
  };
  const outcome = (result) => ({
    ok: result.ok === true,
    changed: result.changed ?? null,
    errors: result.errors ?? [],
    usageAfter: usage(),
  });

  localStorage.clear();

  // The largest single value of each width that the engine accepts, found by halving.
  const quotaKey = 'recap-capacity-probe';
  const largest = (unit) => {
    let low = 0;
    let high = 8 * 1024 * 1024;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      try {
        localStorage.setItem(quotaKey, unit.repeat(middle));
        low = middle;
      } catch (error) {
        if (error?.name !== 'QuotaExceededError') throw error;
        high = middle - 1;
      } finally {
        localStorage.removeItem(quotaKey);
      }
    }
    return low;
  };
  const latin1Chars = largest('a');
  const wideChars = largest('\u2019');
  const quota = {
    latin1Chars,
    wideChars,
    latin1Bytes: latin1Chars + quotaKey.length,
    wideBytes: wideChars * 2 + quotaKey.length,
  };

  // Whether a Latin-1 value still costs one byte per character once it is stored. The iOS 26.5
  // Simulator refused a Latin-1 restore whose copies came to well under the quota at one byte
  // each, so the room left beside a held 1 MiB value is measured three ways: at once, after a pause
  // long enough for the engine to commit it, and when the held value is a string read back from
  // storage, as the copy a restore keeps for Undo is. Beside a value counted at one byte per
  // character the room is about the quota less 1 MiB; at two, less 2 MiB.
  const heldKey = 'recap-capacity-held';
  const held = 1024 * 1024;
  const roomBeside = async ({ pause = 0, readBack = false } = {}) => {
    let value = 'a'.repeat(held);
    if (readBack) {
      localStorage.setItem(heldKey, value);
      value = localStorage.getItem(heldKey);
      localStorage.removeItem(heldKey);
    }
    localStorage.setItem(heldKey, value);
    try {
      if (pause) await new Promise((resolve) => setTimeout(resolve, pause));
      return largest('a');
    } finally {
      localStorage.removeItem(heldKey);
    }
  };
  let accounting;
  try {
    accounting = {
      heldLatin1Chars: held,
      roomAtOnce: await roomBeside(),
      roomAfterPause: await roomBeside({ pause: 1500 }),
      roomBesideReadBack: await roomBeside({ readBack: true }),
    };
  } catch (error) {
    accounting = { error: String(error?.message ?? error) };
  }

  // Reading data at the owner's size, made the way Add to library makes it: curated lists from the
  // bundled files, in catalog order, until the export reaches the target.
  const catalog = await (await fetch(new URL('data/catalog.json', base))).json();
  let state = model.createEmptyState();
  const lists = [];
  const exported = () => JSON.stringify(model.exportBackup(state));
  // Within half a percent to three percent over the target: the complete backup that the target
  // describes is measured afterwards from what was saved, and its reading-data part is not byte for
  // byte this export. A list that would overshoot is skipped for a smaller one, so the data is the
  // owner's size rather than whatever the last large list happened to make it.
  //
  // wideText false keeps every character in Latin-1, by leaving out the lists whose files hold any
  // character above it, which is the best case: the same data stored at one byte per character.
  const enough = targetBytes * 1.005;
  const ceiling = targetBytes * 1.03;
  for (const entry of catalog.lists) {
    if (exported().length >= enough) break;
    const order = await (await fetch(new URL(`data/${entry.file}`, base))).json();
    if (!wideText && wide(JSON.stringify(order))) continue;
    let candidate = model.createList(state, { name: order.name, description: order.description, catalogId: entry.id });
    const listId = candidate.listOrder[candidate.listOrder.length - 1];
    candidate = model.addIssuesToList(candidate, listId, order.items.map((item) => ({ ...item, source: 'curated' })), {}).state;
    if (JSON.stringify(model.exportBackup(candidate)).length > ceiling) continue;
    state = candidate;
    lists.push(entry.id);
  }
  const issueIds = Object.keys(state.issues).sort();
  issueIds.forEach((id, index) => {
    if (index % 2 === 0) state = model.markRead(state, id, true, Date.UTC(2026, 0, 1) + index * 60000);
  });
  // A note typed on an iPhone carries curly punctuation, so real saved data is wide even when every
  // chosen title is not.
  if (wideText && !wide(exported())) state = model.setIssueNote(state, issueIds[0], 'Reread before the crossover\u2019s finale.');
  const stateA = state;
  let stateB = stateA;
  issueIds.forEach((id, index) => {
    stateB = model.markRead(stateB, id, index % 2 === 1, Date.UTC(2026, 1, 1) + index * 60000);
  });
  const fileA = JSON.stringify(model.exportBackup(stateA), null, 2);
  const fileB = JSON.stringify(model.exportBackup(stateB), null, 2);

  // A restore into an installation that holds no reading data yet.
  localStorage.clear();
  let store = new storage.Store({ storage: reading });
  store.load();
  const restoreIntoEmpty = outcome(await store.restorePrepared(fileB, store.captureRestore()));

  // An ordinary save at the owner's size, then the owner's route between devices: a restore of a
  // same-size file into the populated installation, and a second one once a copy for Undo exists.
  localStorage.clear();
  store = new storage.Store({ storage: reading });
  store.load();
  const initialSave = await store.updatePrepared(() => stateA);
  const savedRaw = localStorage.getItem(storage.KEY) ?? '';
  const savedReader = reading.getItem(storage.KEY);
  const save = { ok: initialSave.ok, error: initialSave.error ?? null, usageAfter: usage() };
  let completeBackupBytes = null;
  let completeBackupError = null;
  try {
    const captured = await complete.captureCompleteBackup({ storage: reading });
    completeBackupBytes = new TextEncoder().encode(captured.text).length;
  } catch (error) {
    completeBackupError = String(error?.message ?? error);
  }
  const usageBeforePopulated = usage();
  const restoreIntoPopulated = {
    usageBefore: usageBeforePopulated,
    ...outcome(await store.restorePrepared(fileB, store.captureRestore())),
  };
  const usageBeforeRepeat = usage();
  const repeatRestore = {
    usageBefore: usageBeforeRepeat,
    ...outcome(await store.restorePrepared(fileA, store.captureRestore())),
  };
  localStorage.clear();

  let sizeSweep = null;
  if (sweep && wideText) {
    const encoder = new TextEncoder();
    const readingText = (candidate) => JSON.stringify(model.exportBackup(candidate));
    const readingBytes = (candidate) => encoder.encode(readingText(candidate)).length;
    const growTo = (initial, target) => {
      let candidate = initial;
      let bytes = readingBytes(candidate);
      const filler = '\u2019';
      for (const id of issueIds) {
        while (bytes < target && (candidate.notes[id]?.length ?? 0) < model.MAX_NOTE) {
          const current = candidate.notes[id] ?? '';
          const missing = target - bytes;
          const added = Math.min(model.MAX_NOTE - current.length, Math.max(1, Math.ceil(missing / 3)));
          candidate = model.setIssueNote(candidate, id, `${current}${filler.repeat(added)}`);
          const nextBytes = readingBytes(candidate);
          if (nextBytes <= bytes) throw new Error('The capacity sweep could not grow its valid reading data.');
          bytes = nextBytes;
        }
        if (bytes >= target) break;
      }
      if (bytes < target) throw new Error(`The capacity sweep reached only ${bytes} bytes, below ${target}.`);
      return { candidate, bytes };
    };
    const withReadChanges = (candidate) => issueIds.reduce((next, id, index) =>
      model.markRead(next, id, index % 2 === 1, Date.UTC(2026, 1, 1) + index * 60000), candidate);
    const completeTextFor = async (candidate) => {
      const raw = JSON.stringify(model.exportBackup(candidate));
      const captured = await complete.captureCompleteBackup({
        storage: { getItem: (key) => key === storage.KEY ? raw : null },
      });
      return captured.text;
    };
    const measureSave = async (candidate) => {
      localStorage.clear();
      const target = new storage.Store({ storage: reading });
      target.load();
      const committed = await target.updatePrepared(() => candidate);
      const saved = localStorage.getItem(storage.KEY);
      const result = {
        ok: committed.ok,
        error: committed.error ?? null,
        usageAfter: usage(),
        bytes: readingBytes(candidate),
        storedBytes: saved === null ? null : encoder.encode(saved).length,
        chargedStorageBytes: saved === null ? null : storedBytes(saved),
      };
      localStorage.clear();
      return result;
    };
    const measureSingleRestore = async (text, populated) => {
      localStorage.clear();
      const target = new storage.Store({ storage: reading });
      target.load();
      if (populated) {
        const prior = await target.updatePrepared(() => stateA);
        if (!prior.ok) throw new Error(prior.error);
      }
      const result = outcome(await target.restorePrepared(text, target.captureRestore()));
      localStorage.clear();
      return { ...result, bytes: encoder.encode(text).length };
    };
    const measureCompleteRestore = async (text, populated) => {
      localStorage.clear();
      const target = new storage.Store({ storage: reading });
      target.load();
      if (populated) {
        const prior = await target.updatePrepared(() => stateA);
        if (!prior.ok) throw new Error(prior.error);
      }
      const databaseName = `mrt-complete-restore-capacity-${crypto.randomUUID()}`;
      const journal = restoreEngine.createRestoreJournal({
        open: (_name, version) => indexedDB.open(databaseName, version),
      });
      const locks = { request: async (_name, _options, callback) => callback({}) };
      const engine = new restoreEngine.CompleteRestore({
        storage: reading,
        locks,
        journal,
        events: null,
        reload: () => {},
      });
      let result;
      try {
        await engine.start();
        result = await engine.restore(text);
      } finally {
        await engine.releaseShared();
        await journal.close();
        await new Promise((resolve, reject) => {
          const request = indexedDB.deleteDatabase(databaseName);
          request.onsuccess = resolve;
          request.onerror = () => reject(request.error ?? new Error('The capacity journal could not be removed.'));
          request.onblocked = () => reject(new Error('The capacity journal stayed open after the probe.'));
        });
      }
      const measured = {
        ok: result?.ok === true,
        changed: result?.changed ?? null,
        error: result?.error ?? null,
        usageAfter: usage(),
        bytes: encoder.encode(text).length,
      };
      localStorage.clear();
      return measured;
    };
    const ownerReadingBackupBytes = readingBytes(stateA);
    // With details stored separately, even six times the original file still fit all five
    // operations (4,322,920 bytes for a save in WebKit). Grow the notes past the actual quota.
    const inputs = [
      1, 1.1, 1.2, 1.3, 1.5, 1.75, 2, 2.25, 2.5, 3, 3.5, 4, 4.5, 5, 6, 8,
    ].map((factor) => Math.round(ownerReadingBackupBytes * factor));
    const attempts = [];
    const largestPassingBytes = {
      save: null,
      singleEmpty: null,
      singlePopulated: null,
      completeEmpty: null,
      completePopulated: null,
    };
    const firstFailingBytes = {
      save: null,
      singleEmpty: null,
      singlePopulated: null,
      completeEmpty: null,
      completePopulated: null,
    };
    let candidate = stateA;
    for (const target of inputs) {
      const grown = growTo(candidate, target);
      candidate = grown.candidate;
      const nextState = withReadChanges(candidate);
      const singleText = readingText(nextState);
      const completeText = await completeTextFor(nextState);
      const result = {
        targetBytes: target,
        readingBackupBytes: encoder.encode(singleText).length,
        readingCharacters: singleText.length,
        completeBackupBytes: encoder.encode(completeText).length,
        wide: /[\u0100-\uffff]/.test(singleText),
        chargedStorageBytes: storedBytes(singleText),
        save: await measureSave(candidate),
        singleEmpty: await measureSingleRestore(singleText, false),
        singlePopulated: await measureSingleRestore(singleText, true),
        completeEmpty: await measureCompleteRestore(completeText, false),
        completePopulated: await measureCompleteRestore(completeText, true),
      };
      for (const kind of Object.keys(largestPassingBytes)) {
        const measurement = result[kind];
        const bytes = measurement.bytes;
        if (measurement.ok) largestPassingBytes[kind] = bytes;
        else if (firstFailingBytes[kind] === null) firstFailingBytes[kind] = bytes;
      }
      attempts.push(result);
      if (Object.values(firstFailingBytes).every((value) => value !== null)) break;
    }
    sizeSweep = { ownerReadingBackupBytes, attempts, largestPassingBytes, firstFailingBytes };
    localStorage.clear();
  }

  // The width the engine charges for the saved reading data itself, read from the room left beside
  // it: about 1 byte per character for a string held at one byte, 2 for one held at two. A string
  // can be held at two bytes when every character is Latin-1, if it was built from text the engine
  // decoded that way, and then the Latin-1 case above costs what the wide one does. The second
  // figure is a copy with every character above U+007F escaped as JSON allows, rebuilt from its
  // ASCII bytes, which is one way the app could store the same data at one byte per character.
  const width = (value) => {
    localStorage.clear();
    try {
      localStorage.setItem(heldKey, value);
      const room = largest('a');
      return Number(((quota.latin1Chars - heldKey.length - room) / value.length).toFixed(3));
    } catch (error) {
      return `error: ${error?.message ?? error}`;
    } finally {
      localStorage.clear();
    }
  };
  let widths;
  try {
    const ascii = savedRaw.replace(/[\u0080-\uffff]/g, (character) =>
      `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`);
    const rebuilt = new TextDecoder('latin1').decode(new TextEncoder().encode(ascii));
    widths = {
      saved: width(savedRaw),
      escaped: width(ascii),
      escapedRebuilt: width(rebuilt),
      escapedChars: rebuilt.length,
      escapedSameData: JSON.stringify(JSON.parse(rebuilt)) === JSON.stringify(JSON.parse(savedRaw)),
    };
  } catch (error) {
    widths = { error: String(error?.message ?? error) };
  }

  // Asked only after the measurement, so the answer cannot affect what was measured.
  let persist = 'unavailable';
  try {
    if (navigator.storage?.persist) persist = await navigator.storage.persist();
  } catch (error) {
    persist = `error: ${error?.message ?? error}`;
  }

  const readerStoredBytes = storedBytes(savedRaw);
  // The bytes the engine actually charges, from the measured width where it was measured.
  const readerChargedBytes = typeof widths?.saved === 'number'
    ? Math.round(savedRaw.length * widths.saved) : readerStoredBytes;
  return JSON.stringify({
    probe: 'recap-capacity-v1',
    variant: wideText ? 'wide' : 'latin1',
    engine: navigator.userAgent,
    origin: location.origin,
    persist,
    quota,
    accounting,
    widths,
    owner: {
      targetBytes,
      completeBackupBytes,
      completeBackupError,
      reached: completeBackupBytes !== null && completeBackupBytes >= targetBytes,
      readerChars: savedRaw.length,
      // The only wide character may be in a separately stored title, or escaped on iOS.
      readerWide: savedReader ? wide(JSON.stringify(JSON.parse(savedReader))) : false,
      readerStoredWide: wide(savedRaw),
      readerStoredBytes,
      readerChargedBytes,
      lists: lists.length,
      issues: issueIds.length,
      // Arithmetic, not a measurement: how many copies of this reading data the measured quota
      // holds at the charged width, against the two a populated complete restore needs at its peak.
      copiesThatFit: readerChargedBytes ? Math.floor(quota.latin1Bytes / readerChargedBytes) : null,
    },
    save,
    restoreIntoEmpty,
    restoreIntoPopulated,
    repeatRestore,
    sizeSweep,
    durationMs: Date.now() - started,
  });
};
