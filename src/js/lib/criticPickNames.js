import { isCriticsPick } from './catalog.js';

// A pick's `characters` labels were written for search, so they mix people and teams with places,
// species and the tie-in series titles of World War Hulk. The dropdown offers only character and
// team names, so each label a pick carries is either a name, an alias of one, or set aside here.
// Nothing is inferred: a pick matches only names it carries, never a team's members.
// A label in none of the three is still offered as written, and a test fails on it, so a later pick
// is reviewed rather than silently dropped.

// Only aliases verified to be one person across every pick that carries them. Carol Danvers is not
// folded into Captain Marvel: in the Kree-Skrull War and the Thanos War that title is Mar-Vell.
export const CRITIC_PICK_ALIASES = Object.freeze({
  'Bruce Banner': 'Hulk',
  'Marc Spector': 'Moon Knight',
  'Matt Murdock': 'Daredevil',
  'Peter Parker': 'Spider-Man',
  'Reed Richards': 'Mister Fantastic',
});

export const CRITIC_PICK_NOT_NAMES = Object.freeze(new Set([
  // Places.
  'Arakko', 'Krakoa',
  // Peoples and species rather than characters or teams.
  'Kree', 'Skrulls', 'Symbiotes', 'Xenomorphs',
]));

// Series titles one pick carries as labels, set aside for that pick only. A title can also be a
// team's name: Heroes for Hire is both a World War Hulk tie-in and the team starring in it, so it
// stays a name here, and none of these titles is excluded from any other pick.
export const CRITIC_PICK_TITLE_LABELS = Object.freeze({
  'world-war-hulk': Object.freeze(new Set([
    'Avengers: The Initiative', 'Punisher War Journal', 'The Invincible Iron Man',
    'The Irredeemable Ant-Man', 'World War Hulk', 'World War Hulk Prologue: World Breaker',
    'World War Hulk: Front Line', 'World War Hulk: Gamma Corps', 'World War Hulk: X-Men',
    'WORLD WAR HULK: AFTERSMASH 1',
  ])),
});

// The owner's grouping of one pick's label under a broader team, decided on 2026-12-07. It files
// X-Men Red's Brotherhood under X-Men for that pick only; it does not claim the two are one team.
// The Kree-Skrull War sits under Avengers through the Avengers label it already carries, so the
// Kree and Skrulls stay peoples rather than becoming Avengers names.
export const CRITIC_PICK_GROUPS = Object.freeze({
  'x-men-red-2022': Object.freeze({ Brotherhood: 'X-Men' }),
});

export function criticPickName(label, listId) {
  const name = String(label ?? '').trim();
  if (!name || CRITIC_PICK_NOT_NAMES.has(name)) return null;
  if (CRITIC_PICK_TITLE_LABELS[listId]?.has(name)) return null;
  return CRITIC_PICK_GROUPS[listId]?.[name] ?? CRITIC_PICK_ALIASES[name] ?? name;
}

export function criticPickNames(list) {
  return [...new Set((Array.isArray(list?.characters) ? list.characters : [])
    .map((label) => criticPickName(label, list?.id)).filter(Boolean))];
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
