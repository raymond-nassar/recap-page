import { isCriticsPick } from './catalog.js';

// A pick's `characters` labels were written for search, so they mix people and teams with places,
// species and the tie-in series titles of World War Hulk. The dropdown offers only character and
// team names, so each label a pick carries is either a name, an alias of one, or set aside here.
// A label in none of the three is still offered as written, and a test fails on it, so a later pick
// is reviewed rather than silently dropped.

// Only aliases verified to be one person across every pick that carries them. Carol Danvers is not
// folded into Captain Marvel: in the Kree-Skrull War and the Thanos War that title is Mar-Vell.
export const CRITIC_PICK_ALIASES = Object.freeze({
  'Bruce Banner': 'Hulk',
  'Peter Parker': 'Spider-Man',
  'Reed Richards': 'Mister Fantastic',
});

export const CRITIC_PICK_NOT_NAMES = Object.freeze(new Set([
  // Places.
  'Arakko', 'Krakoa',
  // Peoples and species rather than characters or teams.
  'Kree', 'Skrulls', 'Xenomorphs',
  // Series titles in World War Hulk's reading order, not the characters in them.
  'Avengers: The Initiative', 'Heroes for Hire', 'Punisher War Journal', 'The Invincible Iron Man',
  'The Irredeemable Ant-Man', 'World War Hulk', 'World War Hulk Prologue: World Breaker',
  'World War Hulk: Front Line', 'World War Hulk: Gamma Corps', 'World War Hulk: X-Men',
  'WORLD WAR HULK: AFTERSMASH 1',
]));

export function criticPickName(label) {
  const name = String(label ?? '').trim();
  if (!name || CRITIC_PICK_NOT_NAMES.has(name)) return null;
  return CRITIC_PICK_ALIASES[name] ?? name;
}

export function criticPickNames(list) {
  return [...new Set((Array.isArray(list?.characters) ? list.characters : [])
    .map(criticPickName).filter(Boolean))];
}

const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

export function criticPickNameOptions(lists) {
  const counts = new Map();
  for (const list of lists ?? []) {
    if (!isCriticsPick(list)) continue;
    for (const name of criticPickNames(list)) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([name, count]) => ({ name, count }))
    .sort((a, b) => collator.compare(a.name, b.name));
}

export function filterByCriticPickName(lists, name) {
  if (!name) return lists;
  return lists.filter((list) => criticPickNames(list).includes(name));
}
