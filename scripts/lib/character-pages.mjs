// Strict reading of scripts/data/character-pages.json, the owner-approved record of which Marvel.com
// character or team pages a list's Reading List screen links (owner decision, 2026-12-29). Like the
// critic picks, the vendor run refuses a malformed file rather than dropping an entry, because a
// quietly missing link looks exactly like a list that never had one.
import { characterPagesProblem } from '../../src/js/lib/characterPages.js';

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function parseCharacterPages(raw) {
  if (!isObject(raw) || !isObject(raw.lists)) throw new Error('character pages must have a lists object');
  const errors = [];
  const lists = new Map();
  for (const [id, pages] of Object.entries(raw.lists)) {
    const problem = characterPagesProblem(pages);
    if (problem) errors.push(`list ${id}: ${problem}`);
    else lists.set(id, pages.map(({ name, url }) => ({ name, url })));
  }
  if (errors.length) throw new Error(`character pages are not valid:\n${errors.join('\n')}`);
  return lists;
}

// Every named list must exist in the catalog being written, so a renamed or retired list fails the
// run instead of losing its links in silence.
export function applyCharacterPages(entries, pages) {
  const ids = new Set(entries.map((entry) => entry.id));
  const missing = [...pages.keys()].filter((id) => !ids.has(id));
  if (missing.length) throw new Error(`character pages name lists the catalog does not have: ${missing.join(', ')}`);
  return entries.map((entry) => {
    const characterPages = pages.get(entry.id);
    if (!characterPages) return entry;
    // Just before the source, which it sits below on the page, and only on a linked list, so every
    // other entry keeps its exact bytes.
    return Object.fromEntries(Object.entries(entry).flatMap(([key, value]) => (key === 'source'
      ? [['characterPages', characterPages], [key, value]]
      : [[key, value]])));
  });
}
