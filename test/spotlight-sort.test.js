import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  catalogEntries,
  foldSearchText,
  groupCatalog,
  parseCatalog,
  searchCatalog,
  shelfLists,
  sortSpotlightStories,
  spotlightRankForStory,
  spotlightSortLabel,
  squeezeSearchText,
  titleMatchesFirst,
} from '../src/js/lib/catalog.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const catalog = parseCatalog(JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'catalog.json'), 'utf8')));
const spotlights = groupCatalog(shelfLists(catalog.lists, 'spotlights'));
const title = (story) => story.name ?? story.lists[0].name;

test('the spotlight sort labels the default and popularity states', () => {
  assert.equal(spotlightSortLabel(null), 'Current order');
  assert.equal(spotlightSortLabel('popularity'), 'Popularity');
});

test('the shipped spotlight stories resolve the owner-supplied Top 30 ranks exactly', () => {
  const expected = new Map([
    ['10 Best Spider-Man (Peter Parker) Comics Reading List', 1],
    ['Wolverine', 2],
    ['The Best of Wolverine', 2],
    ['Iron Man', 3],
    ['The Best of Captain America', 4],
    ['The Best of the Hulk', 5],
    ['The Best of Thor', 6],
    // The 6.0.0 Deadpool and Jean Grey spotlights carry the canonical labels the Top 30 already named.
    // The Deadpool starter list shares rank 7 with the spotlight, as the owner chose on 2026-12-29.
    ['The Best Deadpool Comics To Start With!', 7],
    ['Deadpool', 7],
    ['Black Panther', 8],
    ['Doctor Strange', 9],
    ['Daredevil', 10],
    ['The Best of Daredevil', 10],
    ['Venom', 11],
    ['The Best of Venom', 11],
    ['The Best of the Scarlet Witch', 12],
    ['Magneto', 15],
    ['The Best of Magneto', 15],
    ['Loki', 16],
    ['The Best of Loki', 16],
    ['Phoenix', 17],
    ['Jean Grey', 17],
    ['Silver Surfer', 18],
    ['Black Widow', 19],
    ['Moon Knight', 20],
    ['The Best of Moon Knight', 20],
    ['Essential Avengers', 21],
    // The two independently addable X-Men era guides share the X-Men rank the grouped story held.
    ['X-Men: Silver Age Reading Order', 22],
    ['X-Men: Claremont Reading Order', 22],
    ['Fantastic Four', 23],
    ['Guardians of the Galaxy', 24],
    ['X-Force', 26],
    ['Inhumans', 28],
    ['Young Avengers', 29],
    ['Runaways', 30],
  ]);

  for (const story of spotlights) {
    const rank = spotlightRankForStory(story);
    assert.equal(rank, expected.get(title(story)) ?? null, title(story));
  }

  assert.equal(spotlightRankForStory(spotlights.find((story) => title(story) === 'Ant-Man')), null);
  assert.equal(spotlightRankForStory(spotlights.find((story) => title(story) === 'There is Only Doom')), null);
});

test('popularity sorting keeps the ranked stories first and the rest in their current order', () => {
  const sorted = sortSpotlightStories(spotlights, 'popularity').map(title);
  assert.deepEqual(sorted, [
    '10 Best Spider-Man (Peter Parker) Comics Reading List',
    'Wolverine',
    'The Best of Wolverine',
    'Iron Man',
    'The Best of Captain America',
    'The Best of the Hulk',
    'The Best of Thor',
    'The Best Deadpool Comics To Start With!',
    'Deadpool',
    'Black Panther',
    'Doctor Strange',
    'Daredevil',
    'The Best of Daredevil',
    'Venom',
    'The Best of Venom',
    'The Best of the Scarlet Witch',
    'Magneto',
    'The Best of Magneto',
    'Loki',
    'The Best of Loki',
    'Phoenix',
    'Jean Grey',
    'Silver Surfer',
    'Black Widow',
    'Moon Knight',
    'The Best of Moon Knight',
    'Essential Avengers',
    'X-Men: Silver Age Reading Order',
    'X-Men: Claremont Reading Order',
    'Fantastic Four',
    'Guardians of the Galaxy',
    'X-Force',
    'Inhumans',
    'Young Avengers',
    'Runaways',
    'Amazing Spider-Man',
    'Best Nightcrawler Comics Reading List',
    // Unranked 5.3.0 guides keep their catalog position.
    'Wolverine (1982)',
    'Silver Surfer and The Thanos Quest',
    'Hulk: Future Imperfect (1992)',
    'Wolverine (1988) #100',
    'Inhumans (1998)',
    'Best Miles Morales Comics Reading List',
    'Vision',
    'Emma Frost',
    'Doctor Octopus / Otto Octavius',
    'Shang-Chi / Master of Kung Fu',
    'Thunderbolts',
    'Namor (Sub-Mariner)',
    'Nebula',
    'Hawkeye (Clint Barton and Kate Bishop)',
    'Agents of Atlas',
    'White Tiger: Ava Ayala',
    'Nova',
    'Phalanx',
    'Agatha Harkness',
    'Punisher',
    'Rocket Raccoon',
    'Ultron',
    'Mephisto',
    'Spider-Man 2099',
    'Abomination',
    'The Defenders',
    'Adam Warlock',
    'Groot',
    'Silk / Cindy Moon',
    'Spider-Gwen / Ghost-Spider',
    'Star-Lord',
    'Modern X-Men Fast Track',
    'Thanos',
    'Ant-Man',
    'Bucky Barnes / Winter Soldier',
    'Hope Summers',
    'Hulk (and She-Hulk, Red Hulk)',
    'Iron Fist',
    'The Maker (Ultimate Reed Richards)',
    'Ultimate Spider-Man',
    'Miracleman',
    'Apocalypse / X-Men: Age of Apocalypse',
    'Shadow King',
    'Professor X (Charles Xavier)',
    'Captain Marvel / Ms. Marvel',
    'Ms. Marvel (Kamala Khan)',
    'Captain America: Modern Marvel Era',
    'There is Only Doom',
    'The Best of Blade',
    'The Best of Carnage',
    'The Best of Ghost Rider',
    'The Best of Hawkeye',
    'The Best of Kang the Conqueror',
    'The Best of the Sinister Six',
    'X-23 (Laura Kinney)',
    'Falcon / Sam Wilson / Captain America',
    'Nick Fury and S.H.I.E.L.D.',
    'Spider-Man: Miles Morales',
    'Age of Apocalypse: Selected stories',
    // The unranked 6.0.0 spotlights keep their catalog position.
    'Kingpin',
    'Elektra',
    'Bullseye',
    'Ghost Rider',
    'Kang the Conqueror',
    'Galactus',
    'Carnage',
    'Green Goblin',
    'Mysterio',
    'Apocalypse',
    'Gambit',
    'Blink',
    'Rogue',
    'Magik',
    'Psylocke',
    'Cable',
    'Cyclops',
    'Kitty Pryde',
    'Mister Sinister',
    'Domino',
    'Juggernaut',
    'Daken',
    'Doop',
    'Legion',
    'Sabretooth',
    'Pete Wisdom',
  ]);
});

test('a Character spotlights search puts stories titled with the character or team first', () => {
  const lists = shelfLists(catalog.lists, 'spotlights');
  const shown = (query, sort) => titleMatchesFirst(
    sortSpotlightStories(catalogEntries(searchCatalog(lists, query)), sort), query,
  ).map(title);
  for (const query of ['x-men', 'xmen', 'hulk']) {
    for (const sort of [null, 'popularity']) {
      const names = shown(query, sort);
      const plain = (name) => foldSearchText(name);
      const titled = names.filter((name) => squeezeSearchText(plain(name)).includes(squeezeSearchText(foldSearchText(query))));
      assert.ok(titled.length && names.length > titled.length, `${query} has title and tag matches`);
      assert.deepEqual(names.slice(0, titled.length), titled, `${query} (${sort}) lists title matches first`);
    }
  }
  // A tag-only match stays in the results, below every title match.
  const xmen = shown('x-men', null);
  assert.ok(xmen.indexOf('Emma Frost') > xmen.indexOf('X-Men: Claremont Reading Order'));
  assert.ok(shown('hulk', null).indexOf('Thunderbolts') > shown('hulk', null).indexOf('The Best of the Hulk'));
  // Order inside each group is the order the sort gave, and an empty query changes nothing.
  const sorted = sortSpotlightStories(catalogEntries(searchCatalog(lists, 'x-men')), null).map(title);
  assert.deepEqual(xmen.filter((name) => !name.includes('X-Men')), sorted.filter((name) => !name.includes('X-Men')));
  const all = sortSpotlightStories(catalogEntries(lists), 'popularity');
  assert.deepEqual(titleMatchesFirst(all, '  '), all);
});
