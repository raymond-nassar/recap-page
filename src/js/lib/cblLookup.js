import { cblCandidateIdentity, cblSearchQuery, decodeCblSource } from './cblImport.js';

export { cblSearchQuery } from './cblImport.js';

const LOCK = 'recap-cbl-lookup';
const MAX_QUERIES = 100;
const MAX_CANDIDATES = 2_000;
const MAX_PER_POSITION = 8;

function lookupGroups(draft) {
  const { rows } = decodeCblSource(draft.rawText);
  const groups = new Map();
  for (const [index, row] of rows.entries()) {
    const occurrence = draft.occurrences[index];
    const year = row.start ?? row.year;
    if (!occurrence || occurrence.applied || occurrence.choice || row.nonMarvel || row.lossy || !year) continue;
    const key = JSON.stringify([row.series, year]);
    if (!groups.has(key)) groups.set(key, { series: row.series, year, positions: new Map() });
    const { positions } = groups.get(key);
    if (!positions.has(row.number)) positions.set(row.number, []);
    positions.get(row.number).push({ index, row });
  }
  return [...groups.values()];
}

export async function runCblLookup(draft, {
  service, confirm, isCurrent, locks = globalThis.navigator?.locks, signal, onProgress = () => {},
}) {
  const empty = (phase) => ({ phase, candidates: new Map(), outcomes: new Map(), completed: 0 });
  if (draft.pending || draft.paused || !isCurrent()) return empty('stale');
  if (!locks?.request) return empty('unavailable');
  const groups = lookupGroups(draft);
  if (!groups.length) return empty('empty');
  const skipped = Math.max(groups.length - MAX_QUERIES, 0);
  const run = groups.slice(0, MAX_QUERIES);
  const baseUrl = service.baseUrl;
  const queries = Object.freeze(run.map(({ series, year }) => Object.freeze({ series, year })));
  if (signal?.aborted || await confirm({ baseUrl, queries, skipped }) !== true) return empty('cancelled');
  if (!isCurrent() || service.baseUrl !== baseUrl) return empty('stale');
  if (signal?.aborted) return empty('cancelled');
  const deadline = AbortSignal.timeout(300_000);
  const dispatch = signal ? AbortSignal.any([signal, deadline]) : deadline;
  return locks.request(LOCK, { ifAvailable: true }, async (lock) => {
    if (!lock) return empty('busy');
    let completed = 0;
    let partial = skipped > 0;
    const candidates = new Map();
    const outcomes = new Map();
    const ids = new Set();
    const current = () => isCurrent() && service.baseUrl === baseUrl;
    const result = (phase, error) => current() ? { phase, candidates, outcomes, completed, error } : empty('stale');
    for (const group of run) {
      if (!current()) return empty('stale');
      try {
        dispatch.throwIfAborted();
        for (const positions of group.positions.values()) {
          for (const { index } of positions) outcomes.set(index, 'incomplete');
        }
        const reply = await service.searchCblIssues(cblSearchQuery(group.series, group.year), { signal: dispatch });
        if (!current()) return empty('stale');
        dispatch.throwIfAborted();
        partial ||= reply.partial;
        if (!reply.partial) {
          for (const positions of group.positions.values()) {
            for (const { index } of positions) outcomes.set(index, 'empty');
          }
        }
        for (const issue of reply.items) {
          const identity = cblCandidateIdentity(issue);
          if (!identity || identity.series !== group.series) continue;
          for (const { index, row } of group.positions.get(identity.number) ?? []) {
            if ((row.start && row.start !== identity.start) || (row.year && row.year !== identity.year)) continue;
            const choices = candidates.get(index) ?? [];
            if (choices.some((choice) => choice.issueId === issue.issueId)) continue;
            if (choices.length >= MAX_PER_POSITION || (ids.size >= MAX_CANDIDATES && !ids.has(issue.issueId))) {
              partial = true;
              if (!choices.length) outcomes.set(index, 'incomplete');
              continue;
            }
            ids.add(issue.issueId);
            choices.push(issue);
            candidates.set(index, choices);
            outcomes.set(index, 'choice');
          }
        }
        completed += 1;
        onProgress({ completed, total: run.length });
      } catch (error) {
        return result(signal?.aborted ? 'cancelled' : 'failed', error);
      }
    }
    return result(partial ? 'partial' : 'complete');
  });
}
