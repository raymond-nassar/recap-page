// Durable state persistence.
//
// User state (lists, read progress, overrides) lives in localStorage and must never fail to
// write because the response cache grew. The cache is in IndexedDB precisely so the two
// cannot compete for the same quota.

import {
  createEmptyState, migrate, exportBackup, validateBackup, withoutIssueDescriptions,
  normalizeIssue, MAX_BACKUP_BYTES, MAX_READER_BYTES, publishImportOccurrences,
} from './lib/model.js';
import {
  DRAFT_FORMAT, DRAFT_VERSION, sourceOccurrences, listSignature, occurrenceIssue,
  validateImportDraft, importProjection, pendingOutcome, cblChoice,
} from './lib/importDraft.js';
import { decodeCblSource, encodeCblSource, isCblSource, matchCblCatalog } from './lib/cblImport.js';
import { isIosApp } from './lib/platform.js';
import { reconcileIdentities } from './lib/identityReconcile.js';

export const KEY = 'mrt.state.v2';
export const IMPORT_DRAFT_KEY = 'mrt.import.draft.v1';
const TEMP_KEY = 'mrt.state.restore.tmp';
export const PRERESTORE_KEY = 'mrt.state.prerestore';
export const SALVAGE_KEY = 'mrt.state.salvage';
const platformText = (web, ios) => isIosApp() ? ios : web;

// Recovery values preserve the exact bytes that existed when something went wrong. They can be
// unreadable or from a newer schema, so only promotion through restore validates and sanitizes them.
// Pre-restore is replaced by the next restore or removed after a successful erase; salvage remains
// until the reader explicitly removes it.

// Names this write, so a tab can tell whether the value on disk is still the one its state derives
// from. Written first, and read back out of a bounded prefix rather than a parse. Measured on this
// machine against payloads far larger than this origin can hold: at 76 MiB, JSON.parse costs 228 ms
// while matching this prefix costs 0.0002 ms, so checking before every write is free and parsing
// before every write would have roughly doubled what a write costs.
//
// It is stamped here rather than in exportBackup() so it belongs to the stored value alone. A
// downloaded backup carries no token, no file on disk changes shape, and BL-085's validation
// surface is untouched. coerce() rebuilds state from keys it names, so a token that does arrive in
// a hand-edited file is dropped on the way in rather than trusted.
const WRITE_TOKEN = 'writeToken';
const SAVE_UNCERTAIN = "We couldn't check whether your change was saved. Reopen the app before making more changes.";
const SAVE_REFUSED = "That change wasn't saved. Try again.";
// Reopening fixes a database that did not answer, but not one that answered without the version,
// so a permanent loss names the two ways out instead of the reopen advice.
const detailsLostReason = () => platformText(
  "Your library's comic details are missing from this browser, and reopening won't bring them back. Restore a backup in Backup & settings, or start fresh.",
  "Your library's comic details are missing from this app, and reopening won't bring them back. Restore a backup in Backup & settings, or start fresh.",
);
const SNAPSHOT_DETAILS_LOST = "This saved copy's comic details are missing, so it can't be restored.";
const TOKEN_PREFIX_CHARS = 128;
const TOKEN_PATTERN = /^\s*\{\s*"writeToken"\s*:\s*"([^"]*)"/;

// An identity, not an ordinal. Two tabs that loaded the same value and then both edit are not
// orderable: the one that writes second is not the one holding the newer snapshot, it is merely
// slower, so a counter or a clock would let it win. The question a write has to answer is whether
// the stored value is the one it read, which has an exact answer that ordering does not.
function newToken() {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return uuid;
  return `${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 12)}`;
}

// null for a value with no token, which is both a value written before this existed and a slot that
// holds nothing. Those two compare equal to a tab that read them, which is what lets an upgrade and
// a fresh install write at all, and they stop comparing equal the moment any tab writes once.
function tokenOf(raw) {
  if (typeof raw !== 'string' || raw === '') return null;
  const found = TOKEN_PATTERN.exec(raw.slice(0, TOKEN_PREFIX_CHARS));
  return found ? found[1] : null;
}

function serializeReader(state) {
  return narrowJson(JSON.stringify({ [WRITE_TOKEN]: newToken(), ...exportBackup(state) }));
}

// Reading data is stored as JSON, which may spell any character as \uXXXX, and on iOS that spelling
// decides whether a complete restore fits. WebKit charges a one-byte string one byte per character and
// any other string two, and the app's saved reading data was held in the two-byte form even when every
// character was Latin-1 (docs/IOS.md, "Storage capacity"). Measured from the owner's backups on
// 8 November 2026, 98.9 percent of 1,361,156 characters of reading data is cached issue metadata,
// almost all ASCII, and restoring it needed 5,444,624 of the 5,242,880 bytes WebKit allows (#960).
//
// Only the iOS app uses this spelling: WebKit can charge L characters L bytes when none is above
// U+00FF and 2L otherwise; escaping m code units costs L + 5m. Escapes are used only when some
// character is above U+00FF and 5m < L, so text that is mostly CJK keeps exactly today's form.
// Chromium and Firefox charge UTF-16 code units regardless of string width, so escaping would grow
// their quota usage. Other platforms keep the ordinary serialization.
//
// TextDecoder('latin1') is windows-1252, the identity only on 0x00-0x7F and 0xA0-0xFF, so where escapes
// are used U+0080 to U+009F are escaped with the rest, and a rebuild that does not reproduce its input
// is discarded.
const ESCAPED_UNIT = /[\u0080-\u009f\u0100-\uffff]/g;

// The same characters, as a one-byte string where the engine can hold one, else the input itself.
export function compactText(text) {
  if (typeof text !== 'string' || typeof TextDecoder !== 'function') return text;
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index += 1) {
    const unit = text.charCodeAt(index);
    if (unit > 0xff || (unit >= 0x80 && unit < 0xa0)) return text;
    bytes[index] = unit;
  }
  let rebuilt;
  try { rebuilt = new TextDecoder('latin1').decode(bytes); } catch { return text; }
  return rebuilt === text ? rebuilt : text;
}

function narrowed(text, isJson) {
  if (typeof text !== 'string' || !isIosApp()) return text;
  let above = 0;
  let escaped = 0;
  for (let index = 0; index < text.length; index += 1) {
    const unit = text.charCodeAt(index);
    if (unit > 0xff) { above += 1; escaped += 1; } else if (unit >= 0x80 && unit < 0xa0) escaped += 1;
  }
  if (above === 0) return compactText(text);
  if (5 * escaped >= text.length || !isJson()) return text;
  // Outside its strings, JSON is ASCII, so every unit escaped here is inside a string and parses back
  // to itself, surrogate halves included.
  return compactText(text.replace(ESCAPED_UNIT, (unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, '0')}`));
}

// For text JSON.stringify has just produced.
export function narrowJson(text) {
  return narrowed(text, () => true);
}

// For saved bytes of unknown shape: escapes only what parses, so unreadable bytes keep every character.
export function narrowCopy(text) {
  return narrowed(text, () => {
    try { JSON.parse(text); return true; } catch { return false; }
  });
}

function sameReaderCopy(left, right) {
  if (left === right) return true;
  if (!isIosApp() || typeof left !== 'string' || typeof right !== 'string') return false;
  const leftToken = tokenOf(left), rightToken = tokenOf(right);
  // Repaints check the Undo copy too. Narrowing cannot change differing ASCII tokens, so those
  // bounded prefixes prove inequality without scanning both libraries after every saved edit.
  if (leftToken !== null && rightToken !== null && leftToken !== rightToken
    && /^[\x20-\x7e]*$/.test(leftToken) && /^[\x20-\x7e]*$/.test(rightToken)) return false;
  return narrowCopy(left) === narrowCopy(right);
}

export class ImportDraftStore {
  constructor({ reader, storage = reader.storage, locks = globalThis.navigator?.locks, onChange = () => {} }) {
    this.reader = reader;
    this.storage = storage;
    this.locks = locks;
    this.onChange = onChange;
    this.raw = null;
    this.draft = null;
    this.error = null;
    this.recovery = [];
    this.uncertain = false;
    this.blocked = false;
    this.load();
  }

  load() {
    if (this.uncertain) {
      this.error = platformText(
        'Import draft storage outcome is unknown. Export retained source before reloading; no further changes are allowed.',
        'Import draft storage outcome is unknown. Export retained source before closing the app; no further changes are allowed.',
      );
      return this.draft;
    }
    const prior = this.raw;
    try {
      const raw = this.storage.getItem(IMPORT_DRAFT_KEY);
      this.raw = raw;
      const draft = raw === null ? null : validateImportDraft(raw);
      this.draft = draft;
      this.error = null;
      this.blocked = false;
    } catch (error) {
      if (prior && prior !== this.raw) this.recovery = [...new Set([...this.recovery, prior])];
      this.error = `Could not read the import draft (${error.message}). It was not overwritten.`;
      this.blocked = true;
    }
    return this.draft;
  }

  capture() {
    return this.raw;
  }

  isCurrent(expected) {
    return expected === this.raw && this.storage.getItem(IMPORT_DRAFT_KEY) === expected;
  }

  async locked(expected, operation) {
    if (!this.locks?.request) return {
      ok: false,
      changed: false,
      error: platformText(
        'Import draft saving needs browser storage locks. Source was kept; nothing was published.',
        'This app cannot coordinate import-draft saving with another copy. Source was kept; nothing was published.',
      ),
    };
    try {
      return await this.locks.request(IMPORT_DRAFT_KEY, async () => {
        if (this.uncertain) throw new Error(platformText(
          'Draft storage outcome is unknown. Export the retained source before reloading; further changes are paused.',
          'Draft storage outcome is unknown. Export the retained source before closing the app; further changes are paused.',
        ));
        if (!this.isCurrent(expected)) throw new Error(platformText(
          'The import draft changed in another tab. Reopen Search to review the current draft.',
          'The import draft changed in another copy of the app. Reopen Search to review the current draft.',
        ));
        if (this.blocked) throw new Error(this.error);
        const result = await operation();
        this.error = result.ok ? null : result.error;
        return result;
      });
    } catch (error) {
      this.error = error.message;
      return { ok: false, changed: false, error: error.message };
    } finally {
      this.onChange();
    }
  }

  write(next) {
    const previous = this.raw;
    const raw = JSON.stringify({
      ...next, previousSources: [...new Set([...next.previousSources, ...this.recovery])], revision: newToken(),
    });
    validateImportDraft(raw);
    if (!this.isCurrent(previous)) throw new Error(platformText(
      'Another tab changed the draft before saving. Nothing was overwritten.',
      'Another copy of the app changed the draft before saving. Nothing was overwritten.',
    ));
    let writeError = null;
    try {
      this.storage.setItem(IMPORT_DRAFT_KEY, raw);
    } catch (error) {
      writeError = error;
    }
    let actual;
    try {
      actual = this.storage.getItem(IMPORT_DRAFT_KEY);
    } catch (error) {
      this.recovery = [...new Set([...this.recovery, previous, raw].filter(Boolean))];
      this.uncertain = true;
      return { ok: false, changed: null, error: platformText(
        `Import draft verification failed (${error.message}). Storage outcome is unknown; retained source is available for export before reloading.`,
        `Import draft verification failed (${error.message}). Storage outcome is unknown; retained source is available for export before closing the app.`,
      ) };
    }
    if (actual === raw) {
      this.raw = raw;
      this.draft = JSON.parse(raw);
      this.error = null;
      this.recovery = [];
      return { ok: true, changed: true };
    }
    if (actual !== previous) {
      this.recovery = [...new Set([...this.recovery, previous, raw].filter(Boolean))];
      this.uncertain = true;
      return { ok: false, changed: null, error: platformText(
        'Another value replaced the draft. Storage outcome is uncertain; export retained source before reloading. No rollback was attempted.',
        'Another value replaced the draft. Storage outcome is uncertain; export retained source before closing the app. No rollback was attempted.',
      ) };
    }
    const checkpointOnly = next.pending === null && this.draft?.pending
      && next.incarnation === this.draft.incarnation && next.rawText === this.draft.rawText;
    if (!checkpointOnly) this.recovery = [...new Set([...this.recovery, raw])];
    return { ok: false, changed: false, error: platformText(
      `Import draft was not saved${writeError ? ` (${writeError.message})` : ''}. Previous saved source is unchanged; keep this page open or export the unsaved source.`,
      `Import draft was not saved${writeError ? ` (${writeError.message})` : ''}. Previous saved source is unchanged; keep this app open or export the unsaved source.`,
    ) };
  }

  start(rawText, { listId = null, name = 'Imported Reading List' } = {}) {
    const expected = this.capture();
    return this.locked(expected, () => {
      if (isCblSource(rawText)) throw new Error('Could not find any comics in that text.');
      return this.prepareSource(rawText, { listId, name });
    });
  }

  startCbl({ source, rows, index, marvelOnly }, expected = this.capture()) {
    return this.locked(expected, () => {
      const rawText = encodeCblSource(source, rows);
      const choiceFor = index && marvelOnly === true
        ? (position) => cblChoice(matchCblCatalog(rows[position], index, true).automatic) : null;
      return this.prepareSource(rawText, { listId: null, name: source.name, choiceFor });
    });
  }

  prepareSource(rawText, { listId, name, choiceFor }) {
    if (this.draft) throw new Error('A saved import draft already exists. Resume or export and discard it before starting another.');
    const occurrences = sourceOccurrences(rawText, { preserveLegacyIdentityAnnotations: true });
    if (!occurrences.length) throw new Error('Could not find any comics in that text.');
    if (choiceFor) for (const entry of occurrences) entry.choice = choiceFor(entry.index);
    const list = listId ? this.reader.state.lists[listId] : null;
    if (listId && !list) throw new Error('That destination no longer exists. Nothing was imported.');
    const draft = {
      format: DRAFT_FORMAT, version: DRAFT_VERSION, rawText, occurrences,
      incarnation: newToken(), revision: newToken(), previousSources: [],
      destination: {
        id: list?.id ?? newToken(), created: list?.created ?? Date.now(),
        name: list?.name ?? name, newList: !list, prefix: list ? [...list.itemIds] : [],
      },
      expected: listSignature(list), readerToken: this.reader.seenToken, paused: false, pending: null,
    };
    const prepared = this.write(draft);
    if (!prepared.ok) return prepared;
    return this.publish();
  }

  resolve(index, candidate, expected) {
    return this.locked(expected, () => {
      if (!this.draft || this.draft.pending || this.draft.paused) throw new Error('Resume the saved draft before resolving a comic.');
      const issue = isCblSource(this.draft.rawText) ? cblChoice(candidate) : normalizeIssue(candidate);
      const entry = this.draft.occurrences[index];
      if (!entry || occurrenceIssue(entry) || !issue || issue.issueId <= 0) throw new Error('That selection is no longer an unresolved source position.');
      const occurrences = this.draft.occurrences.map((row, i) => i === index ? { ...row, choice: issue } : row);
      const prepared = this.write({ ...this.draft, occurrences });
      if (!prepared.ok) return prepared;
      return this.publish();
    });
  }

  async publish() {
    const draft = this.draft;
    const readerRaw = this.storage.getItem(KEY);
    if (this.reader.blocked || this.reader.foreignWriteSince()
      || tokenOf(readerRaw) !== draft.readerToken
      || listSignature(this.reader.state.lists[draft.destination.id]) !== draft.expected) {
      throw new Error('The reading data or destination changed. Source is saved; review Resume before publishing.');
    }
    const indices = draft.occurrences.flatMap((entry, index) => !entry.applied && occurrenceIssue(entry) ? [index] : []);
    if (!indices.length) return { ok: true, readerSaved: false, added: 0, listId: draft.destination.id };
    const inputs = draft.occurrences.map(occurrenceIssue);
    const at = Date.now();
    const cblImport = isCblSource(draft.rawText);
    const description = cblImport ? decodeCblSource(draft.rawText).source.description : undefined;
    const operation = publishImportOccurrences(this.reader.state, draft, inputs, indices, at, {
      description, cblImport,
    });
    const pending = {
      before: importProjection(this.reader.state, draft, indices),
      after: importProjection(operation.state, draft, indices),
      beforeToken: tokenOf(readerRaw), beforeAbsent: readerRaw === null, indices, at,
    };
    const prepared = this.write({ ...draft, pending });
    if (!prepared.ok) return prepared;
    const saved = await this.reader.updatePrepared(() => operation.state);
    let actualRaw;
    let actualState;
    try {
      actualRaw = this.storage.getItem(KEY);
      actualState = actualRaw ? migrate(JSON.parse(actualRaw)) : createEmptyState();
    } catch (error) {
      return { ok: false, readerSaved: null, error: `Reading-data verification failed (${error.message}). Source and pending choice are saved; no automatic retry.` };
    }
    if (!saved.ok || tokenOf(actualRaw) !== saved.token
      || importProjection(actualState, draft, indices) !== pending.after) {
      this.reader.load();
      const outcome = pendingOutcome(this.draft, actualState, tokenOf(actualRaw), actualRaw === null);
      return { ok: false, readerSaved: outcome === 'before' ? false : null, error: 'Comic saving could not be confirmed. Source and pending choice are saved; use Resume to review, not a blind retry.' };
    }
    const checkpoint = this.finishPending(actualState, tokenOf(actualRaw));
    return {
      ...checkpoint, readerSaved: true, added: operation.added, listId: draft.destination.id,
      error: checkpoint.ok ? null : `Comics were saved, but the draft checkpoint did not finish. ${checkpoint.error}`,
    };
  }

  finishPending(state, token) {
    const pending = this.draft.pending;
    const indices = new Set(pending.indices);
    return this.write({
      ...this.draft, pending: null, paused: false, readerToken: token,
      expected: listSignature(state.lists[this.draft.destination.id]),
      destination: { ...this.draft.destination, newList: false },
      occurrences: this.draft.occurrences.map((entry, index) => indices.has(index)
        ? { ...entry, applied: true } : entry),
    });
  }

  resume(expected = this.capture()) {
    return this.locked(expected, () => {
      if (!this.draft) throw new Error('There is no saved import draft.');
      const raw = this.storage.getItem(KEY);
      if (this.reader.blocked || this.reader.foreignWriteSince()) throw new Error(platformText(
        'Reading data changed. Reload before reviewing this draft.',
        'Reading data changed. Close and reopen the app before reviewing this draft.',
      ));
      if (this.draft.pending) {
        const outcome = pendingOutcome(this.draft, this.reader.state, tokenOf(raw), raw === null);
        if (outcome === 'after') return { ...this.finishPending(this.reader.state, tokenOf(raw)), readerSaved: true, added: 0, listId: this.draft.destination.id };
        if (outcome !== 'before') throw new Error('The interrupted import outcome is uncertain. Source is retained; historical read markers will not be replayed.');
        const cleared = this.write({ ...this.draft, pending: null });
        if (!cleared.ok) return cleared;
      }
      if (listSignature(this.reader.state.lists[this.draft.destination.id]) !== this.draft.expected) throw new Error('The destination was deleted, replaced or edited. Source is retained, but cannot be applied to that changed list.');
      const checked = this.write({ ...this.draft, readerToken: tokenOf(raw), paused: false });
      if (!checked.ok) return checked;
      return this.publish();
    });
  }

  invalidate() {
    const expected = this.capture();
    return this.locked(expected, () => this.draft
      ? this.write({
        ...this.draft, paused: true, incarnation: newToken(),
        pending: this.draft.pending ? { ...this.draft.pending, beforeToken: `invalidated:${newToken()}`, beforeAbsent: false } : null,
      }) : { ok: true });
  }

  restore(text, expected) {
    let candidate;
    try {
      candidate = validateImportDraft(text);
    } catch (error) {
      return Promise.resolve({ ok: false, changed: false, invalid: true, error: error.message });
    }
    return this.locked(expected, () => this.write({
      ...candidate, incarnation: newToken(), revision: newToken(), paused: true,
      pending: candidate.pending ? { ...candidate.pending, beforeToken: `restored:${newToken()}`, beforeAbsent: false } : null,
      previousSources: [...candidate.previousSources, ...(this.raw ? [this.raw] : [])],
    }));
  }

  discard(expected, { readerRaw = undefined } = {}) {
    return this.locked(expected, () => {
      if (readerRaw !== undefined && this.storage.getItem(KEY) !== readerRaw) throw new Error('Reading data changed before draft cleanup. The draft was kept.');
      let removalError = null;
      try { this.storage.removeItem(IMPORT_DRAFT_KEY); } catch (error) { removalError = error; }
      let actual;
      try { actual = this.storage.getItem(IMPORT_DRAFT_KEY); } catch (error) {
        this.recovery = [...new Set([...this.recovery, this.raw].filter(Boolean))];
        this.uncertain = true;
        return { ok: false, changed: null, error: platformText(
          `Import draft removal is uncertain (${error.message}). Export retained source before reloading.`,
          `Import draft removal is uncertain (${error.message}). Export retained source before closing the app.`,
        ) };
      }
      if (actual !== null) {
        if (actual !== this.raw) {
          this.recovery = [...new Set([...this.recovery, this.raw].filter(Boolean))];
          this.uncertain = true;
        }
        return {
          ok: false, changed: actual === this.raw ? false : null,
          error: platformText(
            `Import draft removal was not confirmed${removalError ? ` (${removalError.message})` : ''}.${this.uncertain ? ' Export retained source before reloading; the storage outcome is unknown.' : ' Stored source was not overwritten.'}`,
            `Import draft removal was not confirmed${removalError ? ` (${removalError.message})` : ''}.${this.uncertain ? ' Export retained source before closing the app; the storage outcome is unknown.' : ' Stored source was not overwritten.'}`,
          ),
        };
      }
      this.raw = null;
      this.draft = null;
      this.recovery = [];
      return { ok: true, changed: true };
    });
  }

  exportText() {
    if (this.recovery.length) {
      const candidate = this.recovery[this.recovery.length - 1];
      const draft = validateImportDraft(candidate);
      const previousSources = [...new Set([
        ...draft.previousSources, ...this.recovery.slice(0, -1),
        ...(this.raw !== null && this.raw !== candidate ? [this.raw] : []),
      ])];
      const exported = JSON.stringify({ ...draft, previousSources });
      validateImportDraft(exported);
      return exported;
    }
    if (this.raw !== null) return this.raw;
    throw new Error('There is no retained import draft to export.');
  }

  fileRefusal(file) {
    return file?.size > MAX_BACKUP_BYTES ? 'The import draft exceeds the 8 MiB limit.' : null;
  }
}

export class Store {
  get saveUncertain() {
    return this.blocked && this.blockedReason === SAVE_UNCERTAIN;
  }

  constructor({ storage = globalThis.localStorage, onChange = () => {}, blockedMessage = () => null } = {}) {
    this.storage = storage;
    this.onChange = onChange;
    this.blockedMessage = blockedMessage;
    this.state = createEmptyState();
    this.lastError = null;
    // Set when saved data exists but could not be read. While it is set the store refuses to
    // write, so the unreadable-but-recoverable data on disk is never overwritten.
    this.blocked = false;
    // Why saving is paused, held apart from lastError because that slot carries whatever failed
    // most recently and every write attempted while blocked is refused. Set when the read fails
    // and cleared only when the block is genuinely resolved, so it outlives the refusals.
    this.blockedReason = null;
    // Where this incident's copy actually landed, or null if no copy exists. Read back from
    // storage rather than assumed, because setItem can fail silently under quota pressure.
    this.salvageKey = null;
    this.lastUpdateOk = true;
    // The token this tab believes is on disk: what load() read, what this tab last wrote, or what it
    // adopted from another tab. persist() refuses when storage disagrees with it.
    this.seenToken = null;
    // Set by persist() when it refused for that reason alone, so update() can tell a rollback that
    // should restore the previous state from one that must not, because the previous state is the
    // stale snapshot the refusal was about. Cleared by persist() on entry rather than by its reader,
    // so it describes one call and cannot be inherited by the next.
    this.conflicted = false;
    this.undoSnapshot = null;
    this.undoMain = null;
    this.snapshotSummary = null;
  }

  // A failed load must never lead to data loss. Previously this fell back to empty state and
  // the very next user action persisted that empty state over the intact original. Most
  // likely to happen on a schema downgrade, which migrate() deliberately throws on. Now the
  // raw value is copied aside and the store is latched read-only until the user decides.
  load() {
    this.detailsUnavailable = false;
    this.detailsLost = false;
    try {
      const raw = this.storage?.getItem(KEY);
      // Recorded before the parse, and deliberately outside the failure it can raise. The token
      // identifies the bytes on disk, which is a question that still has an answer when those bytes
      // will not parse, and startFresh() writes over exactly that value: reading it only on the
      // success path would have left the one escape from a blocked store comparing against null and
      // refusing itself.
      this.seenToken = tokenOf(raw);
      this.loadedRaw = raw;
      this.state = raw ? migrate(JSON.parse(raw)) : createEmptyState();
      this.blocked = false;
      // A read that works is a genuine resolution, so the reason goes with the latch rather than
      // outliving it. Left behind, it would be preferred by the ??= in startFresh over the write
      // error that actually re-latched the store, and the banner would name a schema fault that
      // had already been read past while the real full-quota failure sat only in the save report.
      this.blockedReason = null;
    } catch (err) {
      this.state = createEmptyState();
      this.blocked = true;
      if (err?.name === 'SavedDetailsError') {
        this.latchDetails(err);
        return this.state;
      }
      this.salvage();
      // The reason and nothing else. What to do about it is the banner's own paragraph, which
      // said the same three sentences over again: measured in Edge against a schema-version
      // failure, every one of them was on screen three times, because this string was rendered
      // into the banner and into the assertive save pane at once and the paragraph repeats it.
      //
      // Its own slot rather than lastError, because the banner repaints on every render and
      // lastError holds the newest failure. Sharing the slot meant one refused write replaced
      // the reason saving was paused, in the banner and the save report in the same instant, so
      // nothing on screen said why the reader was on that screen at all.
      this.blockedReason = `Could not read your saved data (${err.message}).`;
    }
    return this.state;
  }

  // Saving pauses whenever the comic details behind the main slot cannot be read. Whether they are
  // gone for good is asked of storage, so a timeout keeps the reopen advice and only a loss that
  // reopening cannot fix offers to replace the library.
  latchDetails(error) {
    this.blocked = true;
    this.detailsUnavailable = true;
    this.detailsLost = typeof this.storage?.lost?.(KEY) === 'string';
    this.blockedReason = this.detailsLost ? detailsLostReason() : error.message;
  }

  // The main slot's value, or its stored bytes when the comic details they name are gone for good,
  // so recovery can keep those bytes aside and replace them. Every other failure still throws, and
  // ordinary saves never come here, so nothing builds on a library that cannot be read.
  readMain() {
    try {
      return { raw: this.storage?.getItem(KEY), lost: false };
    } catch (error) {
      const raw = error?.name === 'SavedDetailsError' ? this.storage?.lost?.(KEY) : null;
      if (typeof raw !== 'string') throw error;
      return { raw, lost: true };
    }
  }

  // Sets this incident's value aside and reports whether a copy verifiably exists.
  //
  // Three rules matter here. A previous incident's copy must never be clobbered, so if the main
  // slot already holds different bytes this one is archived under a name nothing else holds, chosen
  // by freeArchiveKey(), otherwise a second corruption months later would be left with no copy at
  // all while salvagedRaw() served the stale blob as if it were the user's data. A copy that already
  // holds these exact bytes is adopted rather than written again, because the archive key carries
  // the time of the write, so recomputing it per call made every reload of a blocked page write
  // the identical bytes under a new name, and startFresh() salvages before clearing, so the button
  // the banner points at added one more. Measured in Edge: two incidents, two reloads and one
  // Start fresh left five keys where two were needed. That is not merely wasteful. Near the quota,
  // where copying the whole state throws but writing a small empty state still succeeds, the
  // second boot could not write its duplicate and reported that no copy survived, so startFresh()
  // refused and told the reader nothing had been set aside while the previous boot's copy sat on
  // disk. Whether a copy exists is a different question from whether one can be written now, and
  // this asks the first. And the write is read back rather than assumed, because copying the state
  // doubles this origin's footprint, so the near-quota case is exactly when setItem throws and the
  // copy silently never lands.
  salvage() {
    try {
      const raw = this.readMain().raw;
      if (!raw) {
        this.salvageKey = null;
        return true; // nothing on disk to lose
      }
      // The main slot is asked directly rather than through the walk, so that a storage which
      // cannot be enumerated still recognises the copy it is already holding. The walk is an
      // addition to this question, never a replacement for it: routing the whole question through
      // it regressed the fallback from the shipped behaviour, writing a duplicate where the shipped
      // code wrote none, and near quota that failed write is what makes this return false and
      // startFresh() refuse the reader the way out. Measured at 1 write against 0 before the fix.
      const held = this.storage.getItem(SALVAGE_KEY) === raw ? SALVAGE_KEY : this.existingCopyOf(raw);
      if (held) {
        this.salvageKey = held;
        return true;
      }
      const key = this.freeArchiveKey();
      this.storage.setItem(key, raw);
      const ok = this.storage.getItem(key) === raw;
      this.salvageKey = ok ? key : null;
      return ok;
    } catch {
      this.salvageKey = null;
      return false;
    }
  }

  // A name this copy can take without destroying one already held.
  //
  // existingCopyOf() has already ruled out a slot holding these bytes, so every occupied salvage
  // key holds a different incident's and must not be overwritten. The timestamp alone is not enough
  // to guarantee that. startFresh() salvages before it clears, so a tab whose live key is rewritten
  // by another tab between boot and the button reaches a second write inside the same millisecond,
  // and the identical name clobbered the copy taken moments earlier. Measured with a fake storage
  // rather than reasoned about, after the opposite was asserted and proved false. The loop
  // terminates because each pass tries a name no earlier pass tried.
  freeArchiveKey() {
    if (this.storage.getItem(SALVAGE_KEY) === null) return SALVAGE_KEY;
    const stamp = Date.now();
    let key = `${SALVAGE_KEY}.${stamp}`;
    for (let n = 1; this.storage.getItem(key) !== null; n += 1) key = `${SALVAGE_KEY}.${stamp}.${n}`;
    return key;
  }

  // Which archived salvage slot, if any, already holds exactly these bytes.
  //
  // Asking storage rather than tracking the answer in a slot of its own is deliberate: a pointer
  // is bookkeeping that can drift from what is actually there, and this question has a true answer
  // storage can be asked directly. Only retained copies count, not a replaceable Undo slot.
  //
  // The caller checks the main slot before calling this, and must keep doing so. A storage that
  // cannot be enumerated, or that throws part way through, answers "none" here, and "none" is only
  // safe because that direct read has already happened: without it the fallback stopped recognising
  // the copy in the main slot and wrote a duplicate the shipped code never wrote, which near quota
  // is the failed write that refuses the reader startFresh().
  existingCopyOf(raw) {
    try {
      const total = this.storage?.length ?? 0;
      for (let i = 0; i < total; i += 1) {
        const key = this.storage.key(i);
        if (key?.startsWith(SALVAGE_KEY) && this.storage.getItem(key) === raw) return key;
      }
    } catch {
      /* unreadable is indistinguishable from empty here, and both mean "write one" */
    }
    return null;
  }

  // Offers this incident's copy, falling back to the live value, which, while blocked, is
  // still the untouched original. Deliberately does not reach for SALVAGE_KEY blindly: that
  // would hand back an older incident's blob while presenting it as the current data.
  salvagedRaw() {
    try {
      if (this.salvageKey) {
        const copy = this.storage?.getItem(this.salvageKey);
        if (copy) return copy;
      }
      return this.readMain().raw ?? null;
    } catch {
      return null;
    }
  }

  // Deliberate, user-initiated escape hatch from the blocked state. Refuses unless a copy of
  // the unreadable data verifiably survives somewhere, so the button the banner tells the user
  // to press cannot destroy their only copy. verifiedCopyRaw comes from completed native output
  // or exact file read-back, never a browser anchor request.
  startFresh({ verifiedCopyRaw = null } = {}) {
    // Withdrawn rather than refused when its premise is gone. This button names one specific value,
    // the one this tab could not read, and offers to set it aside and clear it. If another tab has
    // replaced that value since, the button no longer names anything that exists, and neither of
    // its two steps is safe: salvage() would file the other tab's readable data under the name of
    // an unreadable incident, and the write after it would erase that data. So the check has to come
    // before the copy rather than inside persist(), where the refusal arrives too late to stop it.
    //
    // Re-reading is the whole response. It either clears the latch, because the value now on disk
    // reads, or re-latches on that value with the token that belongs to it, so a second press works.
    // Without this the button jammed permanently: a blocked store never adopts, so its token stayed
    // stale for as long as it lived, persist() refused every press, and the banner told the reader
    // to press the one control that could no longer do anything.
    if (this.foreignWriteSince()) {
      this.load();
      this.lastError = this.blocked
        ? platformText(
          'Another tab replaced the data this tab could not read. Nothing was cleared, and this tab '
            + 'is now looking at the new data, so try again.',
          'Another copy of the app replaced the data this app could not read. Nothing was cleared, and this app '
            + 'is now looking at the new data, so try again.',
        )
        : platformText(
          'Another tab replaced the data this tab could not read, and the new data reads correctly. '
            + 'Nothing was cleared, and this tab is up to date.',
          'Another copy of the app replaced the data this app could not read, and the new data reads correctly. '
            + 'Nothing was cleared, and this app is up to date.',
        );
      this.onChange(this.state, this.lastError);
      return false;
    }
    let original;
    try {
      original = this.readMain().raw;
    } catch (error) {
      this.lastError = `Nothing was cleared: the original could not be checked (${error.message}). Try again.`;
      this.onChange(this.state, this.lastError);
      return false;
    }
    if (!this.salvage() && (typeof original !== 'string' || verifiedCopyRaw !== original)) {
      this.lastError = platformText(
        'Nothing was cleared: a copy of your unreadable data could not be set aside '
        + '(browser storage is probably full). Download a copy, then use "Verify downloaded copy" '
        + 'to check the saved file before you try again. A download request alone is not a saved copy.',
        'Nothing was cleared: a copy of your unreadable data could not be set aside '
        + '(app storage is probably full). Download a copy, then use "Verify downloaded copy" '
        + 'to check the saved file before you try again. A download request alone is not a saved copy.',
      );
      this.onChange(this.state, this.lastError);
      return false;
    }
    this.blocked = false;
    this.state = createEmptyState();
    const ok = this.persist(this.state, original);
    if (ok) {
      this.lastError = null;
      // Saving works again, so the reason it was paused is no longer true. Cleared here rather
      // than on the way in, because the write below can fail and leave the store latched, and
      // the read failure would still be the reason.
      this.blockedReason = null;
      this.detailsUnavailable = false;
      this.detailsLost = false;
    } else {
      this.blocked = true; // could not write the empty state; stay latched
      // Kept, not replaced: the data still cannot be read, which is why saving is paused, while
      // the write that just failed is news for the save report. Falls back to that write only
      // when there is no read failure to keep, so a latched store is never left with a banner
      // and nothing to put in it.
      this.blockedReason ??= this.lastError;
    }
    this.onChange(this.state, this.lastError);
    return ok;
  }

  // What is being kept aside on the reader's behalf, newest first.
  //
  // Returns null rather than [] when storage cannot be enumerated, because "there is nothing" and
  // "this browser will not say" are different answers and only one of them means the reader is
  // carrying nothing. Collapsing them would put an empty list in front of someone whose copies are
  // all still there. Reads only; a screen that reports on the near-quota budget must not spend it.
  //
  // The copy in the undated slot carries no date because freeArchiveKey() gives the first free
  // slot the bare name, and only the copies that find it occupied are stamped. That is a property
  // of the naming rather than of the copy, so it is reported as absent rather than guessed at.
  //
  // live is asked of storage rather than of this instance's own flags, for the reason
  // existingCopyOf() gives: a pointer is bookkeeping that can drift, and this question has an
  // answer storage can be asked directly. The flags are per tab, and a tab that read the data
  // before it became unreadable has blocked false and salvageKey null, so it alone would offer
  // Remove on the copy another tab is blocked on. Measured with two Store instances over one
  // storage: the second tab saw live true, the first saw live false, forgetSalvage() agreed with
  // the first because its backstop reads the same two fields, and one ordinary edit in that tab
  // then overwrote the original the copy was the last record of. The in-memory term is kept as
  // well, so a store holding a key storage has since lost still protects it.
  salvageCopies() {
    const out = [];
    try {
      const current = this.readMain().raw ?? null;
      const total = this.storage?.length ?? 0;
      for (let i = 0; i < total; i += 1) {
        const key = this.storage.key(i);
        if (!key?.startsWith(SALVAGE_KEY)) continue;
        const raw = this.storage.getItem(key);
        if (raw === null) continue;
        const stamp = /^\.(\d+)(?:\.\d+)?$/.exec(key.slice(SALVAGE_KEY.length));
        out.push({
          key,
          chars: raw.length,
          at: stamp ? Number(stamp[1]) : null,
          live: (this.blocked && key === this.salvageKey) || (current !== null && raw === current),
        });
      }
    } catch {
      return null;
    }
    // Undated last rather than first: it is the only one whose position cannot be argued for, and
    // putting an unknown at the top would claim it is the newest.
    return out.sort((a, b) => (b.at ?? -Infinity) - (a.at ?? -Infinity));
  }

  // Reads back one named copy, for the reader who wants the file rather than the row. Guarded the
  // same way forgetSalvage() is, and for the same reason: the key comes from the screen, and
  // without the family check this hands back mrt.state.v2 to anything that asks for it.
  salvageRawAt(key) {
    if (typeof key !== 'string' || !key.startsWith(SALVAGE_KEY)) return null;
    try {
      return this.storage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  // Removes one copy, at the reader's explicit request. Nothing else in this module removes one:
  // not startFresh(), not restore(), not a later incident. A rule for when a copy stops being
  // worth keeping would have to know whether the reader still wants data this app could not read,
  // and it cannot, so the only rule is that they say so.
  //
  // The key arrives from the UI rather than from this module, so the family check is a guard on
  // untrusted input and not a tidiness test: without it this method removes mrt.state.v2 or the
  // pre-restore snapshot for any caller that asks. A copy of what the main slot still holds is
  // refused, because the banner is at that moment telling the reader to download it or start fresh
  // and both need it to be there. That is a backstop; the screen withdraws the offer instead of
  // presenting one that will be refused.
  forgetSalvage(key) {
    if (typeof key !== 'string' || !key.startsWith(SALVAGE_KEY)) return false;
    if (this.blocked && key === this.salvageKey) return false;
    try {
      // The same question salvageCopies() asks, and asked here rather than only there because a
      // backstop that reads the same two per-tab flags as the screen fails in the same case the
      // screen does. A copy holding exactly what the main slot holds is the second of two records
      // of that data, and the main slot is the one an unblocked tab overwrites on its next edit.
      const current = this.readMain().raw;
      if (current !== null && this.storage.getItem(key) === current) return false;
      this.storage.removeItem(key);
      // Read back for the same reason the write is: removeItem can be a no-op behind a storage
      // that reports success it did not have, and telling the reader a copy is gone when it is
      // not is the one error this screen must not make in that direction.
      if (this.storage.getItem(key) !== null) return false;
    } catch {
      return false;
    }
    if (key === this.salvageKey) this.salvageKey = null;
    return true;
  }

  // Applies a pure transformation. If persistence fails, the in-memory state is rolled back
  // so the UI never displays progress that was not actually saved. lastUpdateOk lets callers
  // gate their success messages and navigation on the write actually having happened.
  update(fn) {
    return this.commit(withoutIssueDescriptions(fn(this.state), 'State update'));
  }

  async moveDetailsAtStart(mayRewrite) {
    if (this.blocked || !this.storage?.needsMigration) return;
    const original = this.loadedRaw;
    try {
      if (!this.storage.needsMigration() || this.storage.getItem(IMPORT_DRAFT_KEY)
        || this.storage.getItem(KEY) !== original) return;
    } catch (error) {
      console.warn(SAVE_REFUSED, error);
      return;
    }
    await this.updatePrepared((state) => ({ ...state }), () => mayRewrite()
      && !this.storage.getItem(IMPORT_DRAFT_KEY) && this.storage.getItem(KEY) === original);
  }

  async updatePrepared(fn, current = () => true) {
    // Another action can change the store's flags before the awaiting caller resumes.
    const outcome = (state) => ({
      state, ok: this.lastUpdateOk, error: this.lastError, token: this.seenToken, uncertain: this.saveUncertain,
      conflicted: this.conflicted, conflictRaw: this.conflictRaw,
    });
    if (!this.storage?.prepare || this.blocked) return outcome(this.update(fn));
    const before = this.state;
    const next = withoutIssueDescriptions(fn(before), 'State update');
    if (next === before) return outcome(this.commit(next));
    const value = serializeReader(next);
    let started = false;
    try {
      return await this.storage.prepare([{ key: KEY, value }], (prior) => {
        // Startup cleanup can adopt an identical copy while the details transaction is pending.
        if (!current() || (this.state !== before && JSON.stringify(this.state) !== JSON.stringify(before))) {
          throw new Error(SAVE_REFUSED);
        }
        const release = prior ? this.guardCopy(prior) : null;
        started = true;
        return outcome(this.commit(next, value, release));
      });
    } catch (error) {
      if (started) throw error;
      console.warn(SAVE_REFUSED, error);
      this.lastUpdateOk = false;
      this.conflicted = false;
      this.conflictRaw = undefined;
      this.lastError = SAVE_REFUSED;
      this.onChange(this.state, this.lastError);
      return outcome(this.state);
    }
  }

  guardCopy(raw) {
    const key = this.freeArchiveKey();
    this.storage.setItem(key, raw);
    if (this.storage.getItem(key) !== raw) throw new Error(SAVE_REFUSED);
    return () => {
      try {
        if (this.storage.getItem(key) === raw) {
          this.storage.removeItem(key);
          if (this.storage.getItem(key) !== null) throw new Error(SAVE_REFUSED);
        }
      } catch (error) { console.warn('Recovery copy retained.', error); }
    };
  }

  commit(next, serialized, release) {
    const previous = this.state;
    if (next === previous) {
      this.lastUpdateOk = true;
      return previous;
    }
    this.state = next;
    if (!this.persist(next, undefined, serialized)) {
      if (!this.saveUncertain && this.conflictRaw !== null) release?.();
      // A conflict is the one rollback that must not restore the previous state. That state is the
      // stale snapshot the refusal was about, so putting it back on screen would show the reader
      // data this tab has just established is not what is saved, and the next edit would be refused
      // for the same reason forever. Re-reading is the rollback, and it is the same recovery a
      // reload would give, taken without making the reader ask for one.
      if (this.conflicted) {
        this.load();
      } else {
        this.state = previous;
      }
      this.lastUpdateOk = false;
      this.onChange(this.state, this.lastError);
      return this.state;
    }
    release?.();
    this.lastError = null;
    this.lastUpdateOk = true;
    this.onChange(next, null);
    return next;
  }

  // #1601: moves saved comics to this release's identities, once, after the data has been read.
  // Never part of load(), which other stores call to re-read after their own verified writes. A
  // failed write leaves the saved data exactly as it was and is reported through the same failure
  // state an ordinary save uses, so storage that cannot be written is never hidden. A comic held
  // back because its records disagree is not a failure: reconcileIdentities leaves it unchanged.
  reconcileIdentities(options) {
    if (this.blocked) return { ok: true, changed: false };
    const before = this.state;
    const next = reconcileIdentities(before, options);
    if (next === before) return { ok: true, changed: false };
    if (!this.persist(next)) {
      if (this.conflicted) this.load();
      this.lastUpdateOk = false;
      this.onChange(this.state, this.lastError);
      return { ok: false, changed: false };
    }
    this.lastError = null;
    this.lastUpdateOk = true;
    this.state = next;
    this.onChange(next, this.lastError);
    return { ok: true, changed: true };
  }

  // Whether the shared key holds a value this tab did not put there. Asked without a parse, for the
  // same reason persist() compares without one, and answering "no" when the read itself throws: a
  // storage that cannot be read is not evidence of another tab, and every writer below refuses in
  // that direction on its own.
  foreignWriteSince() {
    if (!this.storage) return false;
    try {
      return tokenOf(this.storage.getItem(KEY)) !== this.seenToken;
    } catch {
      return false;
    }
  }

  persist(state = this.state, expectedRaw = undefined, serialized = undefined) {
    // Cleared on entry so it can only ever describe the call that just ran. It used to be cleared
    // only in update()'s conflict branch, so a refusal raised for startFresh() outlived that call,
    // and the next ordinary edit, refused by the blocked latch for an entirely unrelated reason,
    // read the stale true and rolled back by re-reading. That cleared the latch and tore the
    // recovery banner down from a call that had nothing to do with it.
    this.conflicted = false;
    this.conflictRaw = undefined;
    if (this.blocked) {
      // The news, and not the two steps out, which the banner states already. It goes to the
      // save report alone now: the banner carries the reason saving is paused, which this is
      // not, and which a refused write must no longer be able to overwrite. Saying the pause
      // ends on a choice is what this one adds and the standing copy cannot: it answers what
      // happened to the change that was just attempted.
      this.lastError = ((this.saveUncertain || this.detailsUnavailable) && this.blockedReason) || this.blockedMessage() ||
        'That change was not saved. Choose what to do about the data that could not be read, '
        + 'and saving will start again.';
      return false;
    }
    if (!this.storage) return true;
    // Compare before writing, because this key is shared with every other tab on this origin and a
    // write here replaces all of it. Without this a tab that loaded an hour ago wrote its whole
    // stale snapshot over everything a second tab had saved since, and nothing reported it.
    let held;
    try {
      // Only a confirmed replacement names what it replaces, and only it may compare against the
      // stored bytes of a library whose details are gone. Ordinary saves keep refusing that library.
      held = expectedRaw === undefined ? this.storage.getItem(KEY) : this.readMain().raw;
    } catch (err) {
      if (err?.name === 'SavedDetailsError') {
        this.latchDetails(err);
        this.lastError = this.blockedReason;
        return false;
      }
      // A read that fails is not a licence to write. What is on disk is unknown, and the one thing
      // known about the write is that it would replace it, so this refuses in the same direction
      // load() latches in.
      this.lastError = `Could not check your saved data before saving (${err.message}). That change was not saved.`;
      return false;
    }
    if (expectedRaw !== undefined && held !== expectedRaw) {
      this.conflicted = true;
      this.lastError =
        'Saved data changed again before cleanup finished, so the older copy was not written over.';
      return false;
    }
    if (expectedRaw === undefined && tokenOf(held) !== this.seenToken) {
      this.conflicted = true;
      this.lastError = platformText(
        'Another tab saved newer data, so that change was not saved. This tab has been brought '
        + 'up to date, so please make the change again.',
        'Another copy of the app saved newer data, so that change was not saved. This app has been brought '
        + 'up to date, so please make the change again.',
      );
      return false;
    }
    let failure;
    try {
      serialized ??= serializeReader(state);
      this.storage.setItem(KEY, serialized, { fromReader: true });
    } catch (err) {
      failure = err;
    }
    let actual;
    try {
      actual = expectedRaw === undefined ? this.storage.getItem(KEY) : this.readMain().raw;
    } catch (err) {
      console.warn(SAVE_UNCERTAIN, err);
    }
    const token = tokenOf(serialized);
    if (typeof serialized === 'string' && actual === serialized) {
      this.seenToken = token;
      this.loadedRaw = serialized;
      return true;
    }
    if (actual === held) {
      this.lastError = failure?.name === 'QuotaExceededError'
        ? "Reading-data storage is full, so that change was not saved. Download and check a backup before removing unneeded recovery copies or reading lists in Backup & settings. Clearing saved comic details doesn't free this space."
        : failure ? `Could not save that change (${failure.message}). It has been undone.` : SAVE_REFUSED;
    } else if (actual === null || (tokenOf(actual) && tokenOf(actual) !== token && tokenOf(actual) !== this.seenToken
      && this.inspectBackup(actual).ok)) {
      this.conflicted = true;
      this.conflictRaw = actual;
      this.lastError = SAVE_REFUSED;
    } else {
      this.blocked = true;
      this.blockedReason = SAVE_UNCERTAIN;
      this.lastError = SAVE_UNCERTAIN;
    }
    return false;
  }

  // Another tab wrote the shared key. Adopting is what makes two tabs ordinary rather than merely
  // survivable: this tab re-renders on the other's save, and its next edit is built on what is
  // actually stored, so the refusal in persist() never has to fire. The refusal is the backstop for
  // the race between a read and a write that no event can close, not the mechanism.
  //
  // A blocked tab is deliberately excluded. It holds the latch protecting a salvage copy of data
  // this app could not read, and adopting would clear that latch on an event the reader never asked
  // for. It refuses every write already, so staying where it is costs it nothing.
  adoptForeignWrite(raw) {
    if (this.blocked) return false;
    if (raw === null || raw === undefined) {
      // The key was removed, or the whole origin cleared. That is an erase in another tab, and
      // adopting it is what stops this tab writing its pre-erase snapshot back over the erase.
      this.state = createEmptyState();
      this.seenToken = null;
      this.loadedRaw = null;
      this.onChange(this.state, this.lastError);
      return true;
    }
    let next;
    try {
      next = migrate(JSON.parse(raw));
    } catch {
      // Unreadable, and not this tab's incident to handle: the tab that wrote it is the one holding
      // it. seenToken is left as it was on purpose, so the next write is refused rather than allowed
      // to replace something this tab cannot read. Latching here instead would put a recovery banner
      // in front of a reader whose own data is fine, over a value another tab is already dealing
      // with, and clear this tab's screen to do it.
      return false;
    }
    this.state = next;
    this.seenToken = tokenOf(raw);
    this.loadedRaw = raw;
    this.onChange(this.state, this.lastError);
    return true;
  }

  // Validate, snapshot, swap, clean up; non-iOS restores also stage. A malformed backup mutates nothing.
  //
  // Only the first three of those five stages can fail without the saved data changing, and the
  // shipped code reported all five alike: one catch, one sentence, "Nothing was changed". A
  // storage probe drove the cleanup removal to throw and got that sentence back while the main key
  // already held the replacement and the screen still showed the data it had replaced, so the next
  // ordinary edit wrote the stale screen over the restore the reader had been told did not happen.
  // Hence `changed`, which every return now carries: false when the saved data is as it was, true
  // when it holds the backup, and null when storage will not say which. The message describes that
  // outcome instead of asserting one.
  inspectBackup(rawJson) {
    let parsed;
    try {
      parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
    } catch (err) {
      return { ok: false, errors: [`Not valid JSON: ${err.message}`] };
    }

    const { ok, errors, state } = validateBackup(parsed);
    return { ok, errors, state };
  }

  captureRestore() {
    try {
      if (!this.storage) throw new Error(platformText('Browser storage is unavailable', 'App storage is unavailable'));
      const main = this.readMain();
      return {
        ok: true, ...(main.lost ? { lost: true } : {}), main: main.raw ?? '', snapshot: this.storage.getItem(PRERESTORE_KEY),
      };
    } catch (error) {
      return { ok: false, errors: [platformText(
        `Could not check saved reading data and its recovery copy (${error.message}). Reload and try again.`,
        `Could not check saved reading data and its recovery copy (${error.message}). Close and reopen the app to try again.`,
      )] };
    }
  }

  restoreOffer() {
    const captured = this.captureRestore();
    if (!captured.ok) return { ...captured, available: false };
    const { main, snapshot } = captured;
    if (!snapshot) return { ...captured, available: false };
    if (this.snapshotSummary?.raw !== snapshot) {
      const checked = this.inspectBackup(snapshot);
      const state = checked.state;
      this.snapshotSummary = {
        raw: snapshot,
        restorable: checked.ok,
        text: checked.ok
          ? `${state.listOrder.length} lists, ${Object.keys(state.issues).length} comics and ${Object.keys(state.read).length} read marks.`
          : this.storage.lost?.(PRERESTORE_KEY) === snapshot ? SNAPSHOT_DETAILS_LOST
            : 'This saved copy cannot be restored by this version. Download it before trying another version or troubleshooting.',
      };
    }
    const undo = !this.blocked && this.undoSnapshot === snapshot;
    return {
      ...captured, available: true, kind: undo ? 'undo' : 'copy',
      ...(this.snapshotSummary.restorable ? {} : { unrestorable: true }),
      edited: undo && main !== this.undoMain, identical: sameReaderCopy(main, snapshot),
      summary: this.snapshotSummary.text,
    };
  }

  async restorePrepared(rawJson, expected, recovering = false) {
    if (!this.storage?.prepare) return recovering ? this.undoRestore(expected) : this.restore(rawJson, { expected });
    const checked = this.inspectBackup(rawJson);
    if (!checked.ok) return { ok: false, changed: false, invalid: true, errors: checked.errors };
    if (recovering && (!expected.snapshot || sameReaderCopy(expected.snapshot, expected.main))) {
      return { ok: false, changed: false, errors: ['There is nothing to undo: the snapshot matches your saved data.'] };
    }
    const conflict = this.restoreConflict(expected);
    if (conflict) return conflict;
    const state = reconcileIdentities(checked.state);
    const serialized = serializeReader(state);
    if (expected?.lost) return this.restoreOverLost(state, expected, serialized);
    const writes = [
      { key: KEY, value: serialized },
      { key: PRERESTORE_KEY, value: narrowCopy(expected.main) },
      { key: PRERESTORE_KEY, value: expected.snapshot },
    ];
    let started = false;
    try {
      return await this.storage.prepare(writes, () => {
        // The undo slot must change before the main swap. If quota also refuses a rewind,
        // keep a checked copy under the existing downloadable recovery list instead.
        const release = expected.snapshot && expected.snapshot !== expected.main
          && this.storage.getItem(PRERESTORE_KEY) === expected.snapshot
          ? this.guardCopy(expected.snapshot) : null;
        started = true;
        const result = this.replace(state, { expected, recovering, serialized });
        if (release && (result.ok || this.captureRestore().snapshot === expected.snapshot)) release();
        return result;
      });
    } catch (error) {
      if (started) throw error;
      console.warn(SAVE_REFUSED, error);
      return { ok: false, changed: false, errors: [SAVE_REFUSED] };
    }
  }

  // A library whose comic details are gone for good cannot become the saved copy: that slot is
  // restored through the same expansion that refuses it, and writing it there would also replace a
  // saved copy that still restores. So its stored bytes are kept aside first, under the rules Start
  // fresh uses and read back, the saved copy is left alone, and the main slot is written last. There
  // is nothing restorable to go back to, so no Undo is offered.
  async restoreOverLost(state, expected, serialized) {
    if (!this.salvage()) return { ok: false, changed: false, errors: [SAVE_REFUSED] };
    let started = false;
    try {
      return await this.storage.prepare([{ key: KEY, value: serialized }], () => {
        const conflict = this.restoreConflict(expected);
        if (conflict) return conflict;
        started = true;
        this.blocked = false;
        if (!this.persist(state, expected.main, serialized)) {
          this.blocked = true;
          const result = {
            ok: false, changed: this.saveUncertain || this.conflicted ? null : false, errors: [this.lastError],
          };
          // The restore report carries the error; this repaints the pause without repeating it.
          this.onChange(this.state, null);
          return result;
        }
        this.undoSnapshot = null;
        this.undoMain = null;
        return this.adoptRestored(state);
      });
    } catch (error) {
      if (started) throw error;
      console.warn(SAVE_REFUSED, error);
      return { ok: false, changed: false, errors: [SAVE_REFUSED] };
    }
  }

  restore(rawJson, { expected, recovering = false } = {}) {
    const checked = this.inspectBackup(rawJson);
    if (!checked.ok) return { ok: false, changed: false, invalid: true, errors: checked.errors };
    // Validated as it was saved, then moved to this release's identities before it is written, so
    // a backup from before #1601 restores to the same single checkmarks the reader's data now has.
    return this.replace(reconcileIdentities(checked.state), { expected, recovering });
  }

  restoreConflict(expected) {
    const current = this.captureRestore();
    if (!current.ok) return { ok: false, changed: false, errors: current.errors };
    if (current.main !== expected.main || current.snapshot !== expected.snapshot
      || Boolean(current.lost) !== Boolean(expected.lost)) {
      return { ok: false, changed: false, errors: ['Reading data or the saved copy changed while you were choosing. Review the current data and try again; nothing was overwritten.'] };
    }
    return null;
  }

  replace(state, { expected, recovering, serialized = serializeReader(state) }) {
    const conflict = expected && this.restoreConflict(expected);
    if (conflict) return conflict;

    // Stamped like an ordinary write, so what lands here is the same shape persist() writes and this
    // tab's next edit compares against its own restore rather than against what it read at boot.
    //
    // Unlike persist(), a confirmed replacement may adopt a newer value already captured by the
    // dialog. Any change after that capture refuses the replacement. Calls without a capture retain
    // the legacy deliberate-overwrite behavior and preserve the current durable bytes, not this
    // tab's stale in-memory view.
    // Read before anything is written, because a restore that turns out not to have happened has
    // to put this slot back as it found it, and a slot cannot be put back to a value nobody read.
    // undefined is that third answer, "this storage would not say", and rewindSnapshot() declines
    // it rather than treating it as the absence null means.
    let heldSnapshot;
    try {
      heldSnapshot = this.storage?.getItem(PRERESTORE_KEY) ?? null;
    } catch {
      heldSnapshot = undefined;
    }

    // Set between the snapshot and the swap, so it answers the one question the catch cannot
    // answer for itself: whether the throw arrived before the main key was ever addressed.
    let swapReached = false;
    let preservationReached = false;
    // What the main key held going in, kept so a read-back that matches neither the backup nor
    // this can be called what it is. Without it the mismatch branch said "Nothing was changed"
    // for every non-match, which is a claim about a value it had thrown away.
    let priorMain;
    let writtenSnapshot;
    try {
      if (isIosApp()) {
        this.storage?.removeItem(TEMP_KEY);
        if (this.storage?.getItem(TEMP_KEY) != null) throw new Error('The temporary reading-data copy could not be removed');
      } else this.storage?.setItem(TEMP_KEY, serialized);
      priorMain = this.storage?.getItem(KEY) ?? '';
      if (expected && (priorMain !== expected.main || (this.storage?.getItem(PRERESTORE_KEY) ?? null) !== expected.snapshot)) {
        throw new Error('Reading data or the saved copy changed before replacement. Review and try again');
      }
      preservationReached = true;
      writtenSnapshot = narrowCopy(priorMain);
      this.storage?.setItem(PRERESTORE_KEY, writtenSnapshot);
      if (this.storage && this.storage.getItem(PRERESTORE_KEY) !== writtenSnapshot) {
        throw new Error('The previous reading data could not be preserved. Export a reading-data backup before trying again');
      }
      swapReached = true;
      this.storage?.setItem(KEY, serialized);
      this.storage?.removeItem(TEMP_KEY);
    } catch (err) {
      this.discardStaging();
      if (!swapReached) {
        let copyStatus = '';
        if (preservationReached) {
          try {
            if (typeof heldSnapshot === 'string' && this.storage?.getItem(PRERESTORE_KEY) === writtenSnapshot) {
              this.storage.setItem(PRERESTORE_KEY, heldSnapshot);
            }
            copyStatus = (this.storage?.getItem(PRERESTORE_KEY) ?? null) === heldSnapshot
              ? ' The earlier recovery copy is unchanged.'
              : ' Check and download the retained recovery copy before trying again.';
          } catch (copyError) {
            copyStatus = platformText(
              ` Recovery-copy preservation could not be confirmed (${copyError.message}). Keep this page open and download any retained copy before trying again.`,
              ` Recovery-copy preservation could not be confirmed (${copyError.message}). Keep this app open and download any retained copy before trying again.`,
            );
          }
        }
        return {
          ok: false,
          changed: false,
          errors: [`Could not write the restored data: ${err.message}. Reading data was not replaced.${copyStatus}`],
        };
      }
      return this.settleAfterSwap({ serialized, state, heldSnapshot, priorMain, writtenSnapshot, err, recovering });
    }

    // A swap that did not throw is not a swap that landed. setItem can report a success it did not
    // have under quota pressure, which is why salvage() reads its own write back and forgetSalvage()
    // reads its own removal back. Taking the absence of a throw as proof is the inference this whole
    // path exists to remove, so the ordinary outcome is reconciled through the same read-back as the
    // failing one rather than being the one place that still assumes.
    return this.settleAfterSwap({ serialized, state, heldSnapshot, priorMain, writtenSnapshot, err: null, recovering });
  }

  // What the saved data actually holds, once a write has been attempted.
  //
  // Asked of storage rather than inferred from which call threw, or from no call throwing, because
  // the outcomes that reach here are indistinguishable from the outside: a swap that threw, a
  // cleanup that threw after the swap landed, and a swap that reported success without storing all
  // arrive looking alike. Storage has the answer, so it is asked.
  settleAfterSwap({ serialized, state, heldSnapshot, priorMain, writtenSnapshot, err, recovering }) {
    // With no storage at all every write above was a no-op through optional chaining, so there is
    // nothing to read back and nothing this could reconcile against. The app always constructs the
    // store with localStorage; this is the shape a test double takes.
    if (!this.storage) return this.adoptRestored(state);

    let durable;
    try {
      durable = this.storage.getItem(KEY) ?? '';
    } catch (readErr) {
      // Neither reconcilable nor safely writable: latch instead of guessing, which is what the
      // store already does whenever it cannot read what it would be overwriting.
      this.blocked = true;
      this.blockedReason = `Could not read your saved data (${readErr.message}).`;
      const reason = err ? `Could not finish restoring (${err.message}), and this` : 'This';
      const result = {
        ok: false,
        changed: null,
        errors: [platformText(
          `${reason} browser will not say what your saved data now holds.`,
          `${reason} app will not say what your saved data now holds.`,
        )],
      };
      // Notified last. renderAll() reads storage again on the way through, and a storage that has
      // just stopped answering reads does not answer that one either, so a throw from an observer
      // used to unwind out of restore() and leave the reader with no message at all.
      this.onChange(this.state, this.lastError);
      return result;
    }

    // The swap landed. Either the cleanup is what failed, or nothing failed at all. The reader
    // asked for their backup and their backup is what is saved, so both are successes; the first
    // leaves a staging key behind, which the next restore overwrites and nothing reads before then.
    if (durable === serialized) {
      // The token that is now on disk, taken from what was read back rather than from what was
      // written, because this branch exists precisely because the two can differ.
      this.seenToken = tokenOf(durable);
      this.loadedRaw = durable;
      this.undoSnapshot = recovering ? null : writtenSnapshot || null;
      this.undoMain = recovering ? null : durable;
      return this.adoptRestored(state);
    }

    this.rewindSnapshot(heldSnapshot, writtenSnapshot);
    // Reconciled from storage rather than assumed to be the state this instance already held: the
    // swap is known not to have produced the backup, which is not the same as knowing it produced
    // nothing. load() re-reads, and latches if what it finds cannot be read.
    this.load();
    const cause = err
      ? `Could not write the restored data: ${err.message}.`
      : platformText('This browser reported a successful write that did not land.',
        'This app reported a successful write that did not land.');
    // Compared against what went in rather than asserted. "Nothing was changed" is only true of a
    // key that still holds what it held, and a key holding a third thing is a case this can see and
    // must not describe as either outcome.
    const result = durable === priorMain
      ? { ok: false, changed: false, errors: [`${cause} Nothing was changed.`] }
      : { ok: false, changed: null, errors: [`${cause} Your saved data is now neither what it was nor the backup.`] };
    this.onChange(this.state, this.lastError);
    return result;
  }

  // A successful restore is a deliberate overwrite, so it also clears the block.
  adoptRestored(state) {
    this.blocked = false;
    this.detailsUnavailable = false;
    this.detailsLost = false;
    this.lastError = null;
    this.blockedReason = null;
    this.state = state;
    this.onChange(state, null);
    return { ok: true, changed: true, errors: [] };
  }

  discardStaging() {
    try {
      this.storage?.removeItem(TEMP_KEY);
    } catch {
      /* the staging key is overwritten by the next restore and read by nothing before then */
    }
  }

  // Puts the undo slot back as the restore found it, or empties it when it cannot.
  //
  // A restore that did not happen must not spend the one undo the reader had. Without this, a
  // failed second restore left the slot holding the current data, so the button offered to undo
  // the first restore and would have swapped in what was already on screen.
  //
  // The repair runs in the storage that has just refused a write, so it is read back rather than
  // assumed, for the same reason salvage() reads its own write back. A repair that did not land
  // leaves live data in the slot, which is that same false offer arriving by another route, so the
  // slot is emptied instead. An offer withdrawn is worse than one honoured and better than one that
  // would do nothing while announcing that it had.
  rewindSnapshot(held, written) {
    if (held === undefined) return;
    try {
      if (this.storage?.getItem(PRERESTORE_KEY) !== written) return;
      if (held === null) this.storage?.removeItem(PRERESTORE_KEY);
      else this.storage?.setItem(PRERESTORE_KEY, held);
      if ((this.storage?.getItem(PRERESTORE_KEY) ?? null) === held) return;
    } catch {
      // Falls through to the withdrawal below. A repair that threw and a repair that reported a
      // success it did not have leave the same thing in the slot: the live data.
    }
    try {
      if (this.storage?.getItem(PRERESTORE_KEY) === written) this.storage.removeItem(PRERESTORE_KEY);
    } catch {
      // Even the withdrawal was refused, so the slot still holds live data. undoRestore() compares
      // it against the main key and declines a snapshot that would change nothing, which is the
      // backstop for exactly this.
    }
  }

  undoRestore(expected) {
    let prev;
    let live;
    try {
      prev = this.storage?.getItem(PRERESTORE_KEY);
      live = this.storage?.getItem(KEY);
    } catch (err) {
      return { ok: false, changed: false, errors: [`Could not read the pre-restore snapshot: ${err.message}.`] };
    }
    if (!prev) return { ok: false, changed: false, errors: ['No pre-restore snapshot available.'] };
    // A snapshot identical to what is already saved undoes nothing, so reporting it as undone would
    // be the same false success this path exists to remove. It is the shape rewindSnapshot() leaves
    // behind when even its withdrawal is refused.
    if (sameReaderCopy(prev, live)) {
      return { ok: false, changed: false, errors: ['There is nothing to undo: the snapshot matches your saved data.'] };
    }
    return this.restore(prev, { expected, recovering: true });
  }

  // Asked on every repaint, including the repaint that follows a read failure, so a throw here
  // unwound out of onChange, out of settleAfterSwap() and out of restore() itself, and the reader
  // was told nothing at all about a restore that had already changed their saved data.
  hasPreRestoreSnapshot({ onError } = {}) {
    if (!this.storage) {
      onError?.(new Error(platformText('Browser storage is unavailable', 'App storage is unavailable')));
      return false;
    }
    try {
      return Boolean(this.storage.getItem(PRERESTORE_KEY));
    } catch (error) {
      onError?.(error);
      return false;
    }
  }

  // Withdraws the undo-restore offer by removing the copy behind it. Read back for the same
  // reason every other write in this module is: removeItem can be a no-op behind a storage that
  // reports a success it did not have, and the screen asks immediately afterwards whether the
  // offer should still be on show.
  forgetPreRestore() {
    try {
      this.storage?.removeItem(PRERESTORE_KEY);
      return (this.storage?.getItem(PRERESTORE_KEY) ?? null) === null;
    } catch {
      return false;
    }
  }

  // Erasing everything, as the reader asks for it from the data screen. Held here rather than at
  // the button so the order is testable: the two leftovers go only once the erase has actually
  // been written, because a refused write leaves the data where it was and the offer truthful
  // against it.
  //
  // This is the one whole-state route that withdraws the snapshot, and the reason is its own
  // wording. Its dialog says it clears everything this browser has stored and that it cannot be
  // undone, and the snapshot is not merely a button: it is a whole second copy of the tracker,
  // which outlived that promise and answered an undo with ok. startFresh() deliberately does not
  // withdraw. That route replaces the unreadable main key and promises nothing wider, the
  // snapshot is a different key that is still readable, and measured against a corrupt main key
  // the undo it offers hands the reader's lists back intact. Withdrawing there would be a
  // recovery path destroying the last recovery left.
  //
  // snapshotKept is asked of storage rather than inferred from the removal, because a storage
  // that refuses the removal is exactly the case the caller has to describe.
  eraseAll() {
    this.update(() => createEmptyState());
    if (this.lastUpdateOk) {
      this.forgetPreRestore();
      // The staging key is left behind by a restore whose own cleanup removal threw, which the
      // suite pins as reachable, and it holds a whole serialized tracker. Nothing offers it, so it
      // is not a false offer like the snapshot was, but the dialog says this browser has nothing
      // left and an undisclosed copy is the thing that sentence is wrong about.
      this.discardStaging();
    }
    return { ok: this.lastUpdateOk, snapshotKept: this.hasPreRestoreSnapshot() };
  }
}

// ------------------------------------------------------------------ complete restore
//
// A complete restore replaces every kind of saved data at once, so each owner is asked for the exact
// bytes it would write, generated tokens included, before anything is written. Those bytes go into the
// restore journal beside the exact prior values, and recovery replays them rather than preparing again:
// a token minted twice would make a finished second run disagree with the interrupted first.
//
// The settings and sidebar keys are named here, beside every other key the recovery paths depend on,
// because a complete restore writes them too. main.js reads and writes them under these names.
export const SETTINGS_KEY = 'mrt.settings';
export const SIDEBAR_KEY = 'sidebar.collapsed';
// Absent, or active/cleaning/done with the restore id, or discarding with an invalid record's hash.
// Read synchronously so a start with nothing pending never waits for the IndexedDB journal.
export const RESTORE_MARKER_KEY = 'mrt.complete-restore.v1';
export const RESTORE_LOCK = 'mrt.complete-restore.lock.v1';
export const RESTORE_DATABASE = 'mrt-complete-restore-v1';
// In sessionStorage, not localStorage: the one message a finished restore leaves for the reload it asks
// for, read and removed by that reload.
export const RESTORE_NOTICE_KEY = 'mrt.complete-restore.notice';
export const READER_RESTORE_KEYS = Object.freeze({ main: KEY, snapshot: PRERESTORE_KEY, temporary: TEMP_KEY });
// Cloud backup's record for this browser: its stream id, generation counter, consent and newest verified
// backups. In IndexedDB, because a counter that a killed browser could roll back would hand out a number
// twice, and never in a complete backup file, so a restored device keeps its own stream. One lock keeps
// a backup in one tab apart from a backup or a deletion in another.
export const CLOUD_BACKUP_DATABASE = 'mrt-cloud-backup-v1';
export const CLOUD_BACKUP_LOCK = 'mrt.cloud-backup.worker.v1';
export const CLOUD_SYNC_OFFER_LOCK = 'mrt.cloud-backup.sync-offer.v1';
export const CLOUD_SYNC_PENDING_KEY = 'mrt.cloud-backup.sync-pending.v1';
// The library-link browsing choices (#1333). Device-local by the owner's decision: the services a
// reader's library offers belong to this device, so no backup, restore or cloud copy names this key.
export const LIBRARY_LINKS_KEY = 'mrt.library-links.v1';

// Prior values are only kept, never parsed or restored by the single-kind paths, so they are held to
// the complete file's ceiling rather than the single-file one. A restore must never be refused because the
// data it is about to replace is large.
const PRIOR_VALUE_LIMIT = 4 * MAX_BACKUP_BYTES;

function preparedText(value, label, limit = MAX_BACKUP_BYTES) {
  if (value !== null && (typeof value !== 'string' || value.length > limit
    || new TextEncoder().encode(value).length > limit)) {
    throw new Error(`${label} exceeds its ${limit / (1024 * 1024)} MiB limit.`);
  }
  return value;
}

// Three writes: clear any stage an interrupted reading-data restore left, keep the replaced value as the
// saved reading-data copy the reading-data card already offers, and swap. Store.restore() stages its
// value under the temporary key first, and 4.5.0 prepared that same stage here, but a complete
// restore's journal already holds the prepared value and checkpoints every write, so the stage was a
// second whole copy whose only effect on iOS was to make the owner's restore too large to fit (#960).
// Journals that 4.5.0 wrote in its four-write shape are still verified and finished as written.
//
// The saved copy keeps the replaced data's content in its narrower spelling where that is cheaper,
// not its exact bytes; the journal keeps the exact bytes, and recovery writes those.
export function prepareReaderRestore(candidate, before) {
  if (!before || Object.keys(before).sort().join(',') !== 'main,snapshot,temporary') {
    throw new TypeError('Reader preparation needs the exact prior main, snapshot and temporary values.');
  }
  const prior = Object.fromEntries(Object.entries(before).map(([key, value]) =>
    [key, preparedText(value, 'Prior reading data', PRIOR_VALUE_LIMIT)]));
  const raw = preparedText(typeof candidate === 'string' ? candidate : JSON.stringify(candidate), 'Restored reading data', MAX_READER_BYTES);
  const checked = validateBackup(JSON.parse(raw));
  if (!checked.ok) throw new Error(checked.errors.join(' '));
  const value = narrowJson(preparedText(JSON.stringify({
    [WRITE_TOKEN]: newToken(), ...exportBackup(checked.state),
  }), 'Prepared reading data', PRIOR_VALUE_LIMIT));
  return {
    owner: 'reader', before: prior, value,
    effects: [
      { key: TEMP_KEY, before: prior.temporary, value: null },
      { key: PRERESTORE_KEY, before: prior.snapshot, value: prior.main === null ? '' : narrowCopy(prior.main) },
      { key: KEY, before: prior.main, value },
    ],
  };
}

// The draft arrives paused, with no pending publication and no reader token, so it can never apply old
// read markers by itself. Only a caller that verified the restored destination passes its signature.
// Every source it displaces, the saved draft and any unsaved source this tab
// is holding, is kept inside it, and a result over the draft's own limit is refused here, before any
// component has been written.
export function prepareImportDraftRestore(candidate, before, recovery = [], expected = null) {
  preparedText(before, 'Prior import draft', PRIOR_VALUE_LIMIT);
  if (!Array.isArray(recovery) || recovery.some((value) => typeof value !== 'string')) {
    throw new TypeError('Retained import draft sources must be exact strings.');
  }
  preparedText(JSON.stringify(recovery), 'Retained import draft sources', PRIOR_VALUE_LIMIT);
  let value = null;
  if (candidate !== null) {
    const held = validateImportDraft(preparedText(
      typeof candidate === 'string' ? candidate : JSON.stringify(candidate), 'Restored import draft',
    ));
    value = JSON.stringify({
      ...held, incarnation: newToken(), revision: newToken(), paused: true,
      expected, readerToken: null, pending: null,
      previousSources: [...new Set([...held.previousSources, ...recovery, ...(before !== null ? [before] : [])])],
    });
    validateImportDraft(preparedText(value, 'The restored import draft with its retained sources'));
  }
  return {
    owner: 'draft', before, value, retainedSources: [...new Set(recovery)],
    effects: [{ key: IMPORT_DRAFT_KEY, before, value }],
  };
}
