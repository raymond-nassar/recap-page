import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { isCriticsPick } from '../src/js/lib/catalog.js';
import {
  CRITIC_PICK_ALIASES, CRITIC_PICK_GROUPS, CRITIC_PICK_NOT_NAMES, CRITIC_PICK_TITLE_LABELS, criticPickName,
  criticPickNameOptions, filterByCriticPickName,
} from '../src/js/lib/criticPickNames.js';
import { attachClearButton } from '../src/js/views/shared/clear-field.js';
import { createFilterSelect } from '../src/js/views/shared/filter-select.js';
import { createReturnToTop } from '../src/js/views/shared/return-to-top.js';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const catalog = JSON.parse(readFileSync(join(ROOT, 'src/data/catalog.json'), 'utf8'));
const pick = (id, characters) => ({
  id, characters, recommendedBy: [{ site: 'Site', title: 'Best comics', url: `https://example.com/${id}` }],
});

// The reviewed list of names the Critic's Picks dropdown offers today. A pick added or relabelled
// later changes this list, which fails here so the new label is classified before it ships.
const REVIEWED_NAMES = [
  'Adam Warlock', 'Annihilus', 'Apocalypse', 'Avengers', 'Black Bolt', 'Black Panther', 'Blade', 'Bloodline',
  'Cable', 'Caiera', 'Captain America', 'Captain Marvel', 'Carnage', 'Carol Danvers', 'Cosmic Ghost Rider',
  'Cyclops', 'Daredevil', 'Deadpool', 'Destiny', 'Doctor Doom', 'Doctor Strange', 'Dracula',
  'Drax the Destroyer', 'Druig', 'Dylan Brock', 'Eddie Brock', 'Elektra', 'Emma Frost', 'Eternals',
  'Fantastic Four', 'Future Foundation', 'Galactus', 'Gamma Flight', 'Gamora', 'Ghost Rider', 'Gorr',
  'Guardians of the Galaxy', 'Hawkeye', 'Heroes for Hire', 'Hulk', 'Human Torch', 'Ikaris', 'Inhumans',
  'Invisible Woman', 'Iron Man', 'Jane Foster', 'Jean Grey', 'Kamala Khan', 'Kang the Conqueror',
  'Kate Bishop', 'Khonshu', 'Kingpin', 'Kitty Pryde', 'Knull', 'Korg', 'Kraven the Hunter', 'Lady Deadpool',
  'Laura Kinney', 'Layla Miller', 'Legion', 'Loki', 'Magneto', 'Malekith', 'Mary Jane Watson', 'Mephisto',
  'Miek', 'Miles Morales', 'Mister Fantastic', 'Moira X', 'Moon Knight', 'Ms. Marvel', 'Mystique', 'Namor',
  'New Mutants', 'Nick Fury', 'Nova', 'Phil Sheldon', 'Phoenix', 'Punisher', 'Quicksilver', 'Red Hulk',
  'Ronan the Accuser', 'Runaways', 'Scarlet Witch', 'Sersi', 'She-Hulk', 'Silver Surfer', 'Sinister Six',
  'Spider-Man', 'Spider-Woman', 'Star-Lord', 'Steve Rogers', 'Storm', 'Sunfire', 'Super-Skrull', 'Thanos',
  'The Maker', 'The Thing', 'The Ultimates', 'Thor', 'Thunderbolts', 'Valkyrie', 'Venom', 'Vision',
  'Winter Soldier', 'Wolverine', 'X-Factor', 'X-Force', 'X-Man', 'X-Men', 'Young Avengers',
];

test('Critic\'s Picks names merge only verified aliases and set aside places, peoples and titles', () => {
  assert.equal(criticPickName('Bruce Banner'), 'Hulk');
  assert.equal(criticPickName('Peter Parker'), 'Spider-Man');
  assert.equal(criticPickName('Krakoa'), null);
  assert.equal(criticPickName('World War Hulk: X-Men', 'world-war-hulk'), null);
  assert.equal(criticPickName('Heroes for Hire', 'world-war-hulk'), 'Heroes for Hire', 'a team, not only a title');
  assert.equal(criticPickName('Punisher War Journal', 'another-pick'), 'Punisher War Journal',
    'a title is set aside only on the pick that carries it as one');
  assert.equal(criticPickName('Carol Danvers'), 'Carol Danvers', 'Captain Marvel is Mar-Vell in two picks');
  const lists = [
    pick('a', ['Bruce Banner', 'Hulk', 'Krakoa']),
    pick('b', ['x-men', 'Avengers']),
    { id: 'not-a-pick', characters: ['Zzax'] },
  ];
  assert.deepEqual(criticPickNameOptions(lists),
    [{ name: 'Avengers', count: 1 }, { name: 'Hulk', count: 1 }, { name: 'x-men', count: 1 }]);
  assert.deepEqual(filterByCriticPickName(lists, 'Hulk').map((list) => list.id), ['a']);
  assert.equal(filterByCriticPickName(lists, ''), lists);
});

test('every label on the bundled Critic\'s Picks is reviewed as a name, an alias or not a name', () => {
  const labels = new Set(catalog.lists.filter(isCriticsPick).flatMap((list) => list.characters ?? []));
  const titles = Object.values(CRITIC_PICK_TITLE_LABELS).flatMap((set) => [...set]);
  const grouped = Object.values(CRITIC_PICK_GROUPS).flatMap((group) => Object.keys(group));
  const reviewed = new Set([
    ...REVIEWED_NAMES, ...Object.keys(CRITIC_PICK_ALIASES), ...CRITIC_PICK_NOT_NAMES, ...titles, ...grouped,
  ]);
  assert.deepEqual([...labels].filter((label) => !reviewed.has(label)), []);
  assert.deepEqual(criticPickNameOptions(catalog.lists).map((option) => option.name), REVIEWED_NAMES);
  const picks = catalog.lists.filter(isCriticsPick);
  const under = (name) => filterByCriticPickName(picks, name).map((list) => list.id);
  assert.ok(under('X-Men').includes('x-men-red-2022'), 'the owner files Brotherhood under X-Men');
  assert.ok(under('Avengers').includes('kree-skrull-war'), 'the owner files the Kree-Skrull War under Avengers');
  assert.equal(criticPickName('Brotherhood', 'another-pick'), 'Brotherhood', 'a grouping holds for its pick only');
});

function fakeEl(tag, props = {}, children = []) {
  const node = {
    tag, ...props, children: [...children], listeners: {}, attributes: {},
    addEventListener(name, fn) { this.listeners[name] = fn; },
    append(...next) { this.children.push(...next); },
    replaceChildren(...next) { this.children = next; },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    removeAttribute(name) { delete this.attributes[name]; },
  };
  for (const [name, value] of Object.entries(props)) if (name.startsWith('aria-')) node.attributes[name] = value;
  return node;
}

test('filter dropdown keeps one select node and falls back to its first option', () => {
  const changes = [];
  const filter = createFilterSelect({ el: fakeEl, id: 'f', label: 'Creator', onChange: (v) => changes.push(v) });
  const { select } = filter;
  const options = [{ value: '', text: 'All creators' }, { value: 'A', text: 'A' }];
  assert.equal(filter.setOptions(options, 'A'), 'A');
  const painted = select.children;
  assert.equal(filter.setOptions(options, 'gone'), '');
  assert.equal(select.children, painted, 'unchanged options are not rebuilt');
  assert.equal(filter.root.children[1], select);
  select.value = 'A';
  select.onchange();
  assert.deepEqual(changes, ['A']);
});

test('clear button shows only with text, clears through an input event and returns focus', () => {
  const events = [];
  let focused = 0;
  let parent = null;
  const input = {
    value: '',
    listeners: [],
    before(node) { parent = node; },
    addEventListener(name, fn) { this.listeners.push([name, fn]); },
    dispatchEvent(event) {
      events.push([event.type, event.bubbles]);
      this.listeners.filter(([name]) => name === event.type).forEach(([, fn]) => fn(event));
    },
    focus() { focused += 1; },
  };
  const { button, wrap, sync } = attachClearButton({ el: fakeEl, input });
  assert.equal(parent, wrap);
  assert.deepEqual(wrap.children, [input, button]);
  assert.equal(button.type, 'button');
  assert.equal(button.attributes['aria-label'], 'Clear search');
  // iOS 18 WebKit still exposed the display:none button to VoiceOver as a 10-point target, so an
  // empty field must also keep it out of the accessibility tree.
  const shown = (expected) => {
    assert.equal(button.hidden, !expected);
    assert.equal(button.attributes['aria-hidden'], expected ? undefined : 'true');
  };
  shown(false);
  input.value = 'hulk';
  input.dispatchEvent(new Event('input'));
  shown(true);
  button.listeners.click();
  assert.equal(input.value, '');
  assert.deepEqual(events.at(-1), ['input', true]);
  shown(false);
  assert.equal(focused, 1);
  input.value = 'set in code';
  sync();
  shown(true);
});

test('return to top appears a screen down, scrolls up, lands focus on the heading and hides', () => {
  const listeners = {};
  const calls = [];
  const frames = [];
  const win = {
    scrollY: 0, innerHeight: 800,
    addEventListener(name, fn, options) { listeners[name] = [fn, options]; },
    requestAnimationFrame(fn) { frames.push(fn); },
    matchMedia: () => ({ matches: false }),
    scrollTo(options) { calls.push(['scroll', options]); },
  };
  const { button, sync } = createReturnToTop({ el: fakeEl, win, focusHeading: () => calls.push(['focus']) });
  assert.equal(button.type, 'button');
  assert.equal(button.attributes['aria-label'], 'Return to top');
  assert.equal(button.hidden, true);
  assert.equal(listeners.scroll[1].passive, true);
  win.scrollY = 801;
  listeners.scroll[0]();
  listeners.scroll[0]();
  assert.equal(frames.length, 1, 'one check per frame');
  frames.shift()();
  assert.equal(button.hidden, false);
  win.scrollY = 800;
  sync();
  assert.equal(button.hidden, true, 'not shown within the first screen');
  win.scrollY = 2000;
  sync();
  button.listeners.click();
  assert.deepEqual(calls, [['scroll', { top: 0, behavior: 'smooth' }], ['focus']]);
  assert.equal(button.hidden, true);
  win.matchMedia = () => ({ matches: true });
  button.listeners.click();
  assert.deepEqual(calls[2], ['scroll', { top: 0, behavior: 'auto' }], 'no smooth scroll when motion is reduced');
});
