import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// On 2026-12-29 the owner approved one to three Marvel.com links on 134 character lists. Every review
// that pins the library saw those cards before the links, so a replay removes exactly the approved
// links and refuses a card whose links differ from the record.
const approved = new Map(Object.entries(JSON.parse(readFileSync(
  new URL('../../scripts/data/character-pages.json', import.meta.url), 'utf8')).lists));

export function withoutCharacterPages(entry) {
  if (!Object.hasOwn(entry, 'characterPages')) return entry;
  assert.deepEqual(entry.characterPages, approved.get(entry.id), `${entry.id}: character pages are not the approved record`);
  const restored = { ...entry };
  delete restored.characterPages;
  return restored;
}
