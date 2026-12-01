import { parseChecklist, readerIssueId, sourceDisplayTitle } from './markdown.js';
import { MAX_BACKUP_BYTES, MAX_ISSUES, MAX_NAME, normalizeCollectedIn, normalizeIssue } from './model.js';
import { taggedViewer } from './marvelComicsAppUrl.js';
import { cblRowTitle, decodeCblSource, isCblSource } from './cblImport.js';

export const DRAFT_FORMAT = 'recap-import-draft';
export const DRAFT_VERSION = 1;

export function listSignature(list) {
  return list ? JSON.stringify([
    list.id, list.created, list.itemIds, list.collectedIn ?? {}, list.deferredIssueIds ?? [],
  ]) : null;
}

// A complete backup carries the draft without the signature it last published under. The restored
// list is bound again only when it holds exactly what the applied positions published, with nothing of
// its own beside them, so a list edited or replaced after publishing is still refused on Resume.
// Choices not yet applied are left out of that comparison and kept for Resume to publish: a reader
// write that failed after a choice, followed by a Resume whose checkpoint also failed, leaves exactly
// such a draft beside an unedited list, and refusing it would strand a recoverable import.
export function publishedDestinationSignature(draft, state) {
  const { destination } = draft;
  const list = state?.lists?.[destination.id];
  if (!list || destination.newList || list.id !== destination.id || list.created !== destination.created) return null;
  const first = new Map();
  for (const entry of draft.occurrences) {
    const issue = entry.applied ? occurrenceIssue(entry) : null;
    if (issue && !first.has(issue.issueId)) first.set(issue.issueId, issue);
  }
  const original = new Set(destination.prefix);
  const owned = [...first.keys()].filter((id) => !original.has(id));
  const itemIds = destination.prefix.concat(owned);
  const collectedIn = {};
  for (const id of owned) if (first.get(id).collectedIn) collectedIn[id] = first.get(id).collectedIn;
  const signature = listSignature(list);
  return signature === listSignature({
    ...list, itemIds, collectedIn: normalizeCollectedIn(collectedIn, itemIds), deferredIssueIds: [],
  }) ? signature : null;
}

export function sourceOccurrences(rawText, options) {
  if (typeof rawText !== 'string' || rawText.length > MAX_BACKUP_BYTES
    || new TextEncoder().encode(rawText).length > MAX_BACKUP_BYTES) throw new Error('The import draft source exceeds the 8 MiB limit.');
  if (isCblSource(rawText)) return decodeCblSource(rawText).rows.map((row, index) => ({
    title: cblRowTitle(row), url: null, read: false, index, section: null, line: index + 3, choice: null, applied: false,
  }));
  const parsed = parseChecklist(rawText, options);
  const entries = [...parsed.entries, ...parsed.unresolved].sort((a, b) => a.index - b.index);
  if (entries.length > MAX_ISSUES || entries.some((entry) => entry.issueId != null
    && (!Number.isSafeInteger(entry.issueId) || entry.issueId === 0))) throw new Error('The import draft has too many source positions or an invalid comic identity.');
  const lines = rawText.split(/\r?\n/);
  const positions = [];
  lines.forEach((line, index) => {
    const row = parseChecklist(line, options);
    if (row.entries.length || row.unresolved.length) positions.push(index + 1);
  });
  return entries.map((entry, index) => ({
    ...entry, line: positions[index], choice: null, applied: false,
  }));
}

// Drafts saved by an older app may contain an annotation in the literal title.
export function sourceOccurrencesForValidation(rawText, { preserveLegacyIdentityAnnotations = false } = {}) {
  if (isCblSource(rawText)) return [sourceOccurrences(rawText)];
  return [
    sourceOccurrences(rawText, { preserveLegacyIdentityAnnotations }),
    sourceOccurrences(rawText, { legacyReaderLinks: true, preserveLegacyIdentityAnnotations }),
  ];
}

export function occurrenceIssue(entry) {
  if (entry.choice) return { ...entry.choice, collectedIn: entry.section ?? null };
  if (entry.issueId == null) return null;
  const readerOnly = readerIssueId(entry.digitalId) === entry.issueId;
  const appViewer = taggedViewer(entry);
  return {
    issueId: entry.issueId, title: sourceDisplayTitle(entry.title), url: readerOnly ? null : entry.url,
    digitalId: entry.digitalId ?? null, source: readerOnly ? 'manual' : 'import',
    ...(appViewer ? { appViewer } : {}),
    hydrated: readerOnly, collectedIn: entry.section ?? null,
  };
}

export function cblChoice(input) {
  const issue = normalizeIssue(input);
  if (!issue || !Number.isSafeInteger(issue.issueId) || issue.issueId < 1
    || (issue.source !== 'curated' && issue.source !== 'cbl')) return null;
  return issue;
}

export function validateImportDraft(text) {
  if (typeof text !== 'string' || text.length > MAX_BACKUP_BYTES
    || new TextEncoder().encode(text).length > MAX_BACKUP_BYTES) throw new Error('The import draft exceeds the 8 MiB limit.');
  const draft = JSON.parse(text);
  if (draft?.format !== DRAFT_FORMAT || draft.version !== DRAFT_VERSION) throw new Error('This is not a supported import draft file.');
  if (typeof draft.rawText !== 'string' || !Array.isArray(draft.occurrences)
    || draft.occurrences.length > MAX_ISSUES) throw new Error('The import draft source is invalid.');
  const cbl = isCblSource(draft.rawText) ? decodeCblSource(draft.rawText) : null;
  const source = sourceOccurrencesForValidation(draft.rawText)
    .filter((entries) => entries.length === draft.occurrences.length);
  let olderSource = null;
  const older = () => {
    if (!olderSource) {
      olderSource = sourceOccurrencesForValidation(draft.rawText, { preserveLegacyIdentityAnnotations: true })
        .filter((entries) => entries.length === draft.occurrences.length);
    }
    return olderSource;
  };
  if (!draft.occurrences.length || (!source.length && !older().length)) {
    throw new Error('The import draft source positions do not match.');
  }
  draft.occurrences.forEach((held, index) => {
    const { choice, applied, ...original } = held;
    const matchesSource = (candidate) => {
      const expected = { ...candidate };
      delete expected.choice;
      delete expected.applied;
      return JSON.stringify(original) === JSON.stringify(expected);
    };
    const originalEntry = source.map((candidate) => candidate[index]).find(matchesSource)
      ?? older().map((candidate) => candidate[index]).find(matchesSource);
    if (!originalEntry
      || typeof applied !== 'boolean') throw new Error('The import draft source was changed.');
    if (choice !== null) {
      const normalized = cbl ? cblChoice(choice) : normalizeIssue(choice);
      if (originalEntry.issueId != null || !normalized || normalized.issueId <= 0
        || cbl?.rows[index].nonMarvel
        || JSON.stringify(choice) !== JSON.stringify(normalized)) throw new Error('The import draft has an invalid selected comic.');
    }
  });
  const destination = draft.destination;
  if (!destination || typeof destination.id !== 'string' || !destination.id
    || destination.id.length > MAX_NAME || !Number.isSafeInteger(destination.created)
    || typeof destination.newList !== 'boolean' || typeof destination.name !== 'string'
    || destination.name.length > MAX_NAME || !Array.isArray(destination.prefix)
    || destination.prefix.length > MAX_ISSUES
    || destination.prefix.some((id) => !Number.isSafeInteger(id) || id === 0)
    || new Set(destination.prefix).size !== destination.prefix.length
    || !(draft.expected === null || typeof draft.expected === 'string')
    || !(draft.readerToken === null || typeof draft.readerToken === 'string')
    || typeof draft.paused !== 'boolean'
    || typeof draft.incarnation !== 'string' || typeof draft.revision !== 'string'
    || !Array.isArray(draft.previousSources)
    || draft.previousSources.some((raw) => typeof raw !== 'string')
    || (cbl && (destination.prefix.length || destination.name !== cbl.source.name))) {
    throw new Error('The import draft destination or lifecycle is invalid.');
  }
  if (draft.pending !== null) {
    const pending = draft.pending;
    if (!pending || typeof pending !== 'object' || typeof pending.beforeAbsent !== 'boolean'
      || !(pending.beforeToken === null || typeof pending.beforeToken === 'string')
      || typeof pending.before !== 'string' || typeof pending.after !== 'string'
      || !Array.isArray(pending.indices) || pending.indices.some((i) => !Number.isInteger(i)
        || i < 0 || i >= draft.occurrences.length || !occurrenceIssue(draft.occurrences[i]))
      || !Number.isSafeInteger(pending.at)) throw new Error('The import draft pending outcome is invalid.');
  }
  return draft;
}

export function importProjection(state, draft, indices) {
  const markers = indices.map((index) => occurrenceIssue(draft.occurrences[index])?.issueId)
    .filter((id) => id != null);
  return JSON.stringify({
    list: listSignature(state.lists[draft.destination.id]),
    ...(isCblSource(draft.rawText) ? { description: state.lists[draft.destination.id]?.description ?? null } : {}),
    read: [...new Set(markers)].map((id) => [id, state.read[id] ?? null]),
  });
}

export function pendingOutcome(draft, state, token, absent) {
  const pending = draft.pending;
  if (!pending) return 'none';
  const actual = importProjection(state, draft, pending.indices);
  if (actual === pending.after) return 'after';
  if (actual === pending.before && token === pending.beforeToken
    && (token !== null || (absent && pending.beforeAbsent))) return 'before';
  return 'unknown';
}
