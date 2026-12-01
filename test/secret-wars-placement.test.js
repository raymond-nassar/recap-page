import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  groupCatalog,
  modernTimelineLists,
  parseCatalog,
  resolveReadingPaths,
  SECRET_WARS_2015_EVENT_ID,
} from '../src/js/lib/catalog.js';
import { createCatalogView } from '../src/js/views/catalog.js';

// The owner first placed Secret Wars (2015) at 2015 as one card offering three readings
// (2026-11-24), then decided on 2026-11-30 (#1627) that the timeline shows only the event and its
// tie-ins. These checks hold that the event is an ordinary stop, the Hickman readings stay in
// Creators and Marvel Ages rather than on the timeline, and the Modern Avengers path is unmoved.

const actual = parseCatalog(JSON.parse(readFileSync(new URL('../src/data/catalog.json', import.meta.url), 'utf8')));
const PLACEMENT = 'placement:secret-wars-2015';
const withEvent = actual;
const beforeEvent = {
  ...actual,
  lists: actual.lists.filter((list) => list.id !== SECRET_WARS_2015_EVENT_ID),
};
const withoutReadings = {
  ...actual,
  lists: actual.lists.filter((list) => ![SECRET_WARS_2015_EVENT_ID, 'hickman-minimal', 'hickman-full'].includes(list.id)),
};

function node(props = {}, children = []) {
  return {
    children: [].concat(children),
    dataset: {},
    hidden: false,
    isConnected: true,
    textContent: props.text ?? '',
    listeners: {},
    addEventListener(name, listener) { this.listeners[name] = listener; },
    setAttribute(name, value) { this[name] = value; },
    focus() {},
    scrollIntoView() {},
    querySelectorAll() { return []; },
    querySelector() { return null; },
    append(...next) { this.children.push(...next); },
    before() {},
    replaceChildren(...next) { this.children = next; },
    value: '',
    ...props,
  };
}

const element = (tag, props = {}, children = []) => node({ tagName: tag.toUpperCase(), ...props }, children);

function harness(catalog = actual, { state = { lists: {}, listOrder: [], read: {} }, isCompleted = () => false } = {}) {
  const shelf = { clear: node(), filters: node(), query: node(), results: node(), search: node() };
  const follow = { wrap: node(), sections: node(), name: node(), whole: node(), about: node(), description: node(), source: node() };
  const sections = [];
  const paints = [];
  const announced = [];
  const cards = [];
  const view = createCatalogView({
    announce: (message) => announced.push(message),
    clearLoadNotice: () => {},
    el: element,
    elements: {
      shelf: () => shelf, spotlightKinds: () => [], spotlightSorts: () => [], follow: () => follow,
    },
    getState: () => state,
    isCurrent: (key) => key === 'catalog',
    isCompleted,
    loadCatalog: () => Promise.resolve(catalog),
    notifyDropped: () => {},
    onLoadFailure: ({ error }) => { throw error; },
    onSortChange: () => {},
    presentation: {
      catalogCard: (story) => {
        cards.push(story);
        return element('article', { dataset: { story: story.key } });
      },
      chosenPath: () => null,
      ensureSetupGuideFeature: () => {},
      paintTimelinePosition: (_root, position) => paints.push(position),
      renderTimelineSections: (_box, drawn) => sections.push(drawn),
    },
  });
  view.wire('catalog');
  const stories = () => sections.at(-1).flatMap((section) => section.stories);
  return { view, shelf, sections, paints, announced, cards, stories, state };
}

test('Secret Wars (2015) is an ordinary timeline stop at 2015 and the Hickman readings stay off it (#1627)', () => {
  const stops = groupCatalog(modernTimelineLists(actual.lists));
  const event = stops.filter((story) => story.lists.some((list) => list.id === SECRET_WARS_2015_EVENT_ID));
  assert.equal(event.length, 1, 'the event is one stop');
  assert.equal(event[0].lists.length, 1);
  assert.equal(event[0].lists[0].timeline, 2015);
  const timelineIds = new Set(modernTimelineLists(actual.lists).map((list) => list.id));
  for (const id of ['hickman-minimal', 'hickman-full', 'avengers-doomsday-secret-wars']) {
    assert.ok(actual.lists.some((list) => list.id === id), `${id} stays in the catalog`);
    assert.equal(timelineIds.has(id), false, `${id} is not a timeline stop`);
  }
  for (const id of ['hickman-minimal', 'hickman-full']) {
    assert.equal(actual.lists.find((list) => list.id === id).type, 'creator-run', `${id} stays in Creators`);
  }
  assert.equal(stops.length, groupCatalog(modernTimelineLists(withoutReadings.lists)).length + 1,
    'only the event reading is a stop');
});

test('the default timeline draws the event as its own card with no chooser around it', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const placed = harness();
  await placed.view.render('catalog');
  assert.equal(placed.stories().some((story) => story.key === PLACEMENT || (story.placement && !story.sectional)), false,
    'no Secret Wars chooser is drawn');
  const cards = placed.stories().filter((story) => story.lists.some((list) => list.id === SECRET_WARS_2015_EVENT_ID));
  assert.equal(cards.length, 1, 'the event reading is drawn once');
  assert.equal(cards[0].key, `list:${SECRET_WARS_2015_EVENT_ID}`);
  const era = placed.sections.at(-1).find((section) => section.stories.includes(cards[0]));
  assert.ok(era.from <= 2015 && era.to >= 2015, 'it sits in the era holding 2015');
  const bare = harness(withoutReadings);
  await bare.view.render('catalog');
  assert.equal(placed.paints.at(-1).total, bare.paints.at(-1).total + 1);
  t.mock.timers.tick(600);
  // The bridge's fourteen parts left the timeline for its named storylines, which it lists itself (#1594).
  assert.match(placed.announced.at(-1), new RegExp(`shows ${modernTimelineLists(actual.lists).length} Reading Lists`),
    'the Hickman readings are no longer counted on the timeline');
  const shownIds = placed.stories().flatMap(({ lists }) => lists.map(({ id }) => id));
  assert.equal(new Set(shownIds).size, shownIds.length, 'each addable reading is shown once');
  assert.equal(shownIds.includes('hickman-minimal') || shownIds.includes('hickman-full'), false);
});

test('a genuinely new event stays a timeline stop until it is read', async () => {
  const stops = groupCatalog(modernTimelineLists(withEvent.lists));
  const at = stops.findIndex((story) => story.lists.some((list) => list.id === SECRET_WARS_2015_EVENT_ID));
  assert.ok(at > 0, 'the event is one of the timeline stops');
  assert.equal(stops.length, groupCatalog(modernTimelineLists(beforeEvent.lists)).length + 1);
  const state = { lists: {}, listOrder: [], read: {} };
  for (const list of modernTimelineLists(withEvent.lists)) {
    state.lists[`saved-${list.id}`] = { id: `saved-${list.id}`, catalogId: list.id, name: list.name, itemIds: [] };
    state.listOrder.push(`saved-${list.id}`);
  }
  const unread = harness(withEvent, { state, isCompleted: (_state, id) => id !== `saved-${SECRET_WARS_2015_EVENT_ID}` });
  await unread.view.render('catalog');
  assert.deepEqual(
    [unread.paints.at(-1).kind, unread.paints.at(-1).storyKey, unread.paints.at(-1).completed, unread.paints.at(-1).total],
    ['current', `list:${SECRET_WARS_2015_EVENT_ID}`, at, stops.length],
    'every other stop read leaves the reader at the event, not at the end',
  );
  const read = harness(withEvent, { state, isCompleted: () => true });
  await read.view.render('catalog');
  assert.equal(read.paints.at(-1).kind, 'complete');
});

test('following Modern Avengers keeps the fast track as stop 8 of 10', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const path = resolveReadingPaths(actual.paths, actual.lists).find((entry) => entry.id === 'modern-avengers');
  assert.equal(path.stops.length, 10);
  assert.equal(path.stops[7].stepId, 'hickman-minimal');
  const h = harness();
  h.view.setFollowedPath('modern-avengers');
  await h.view.render('catalog');
  assert.equal(h.cards.some((story) => story.placement), false);
  assert.equal(h.cards.length, 10);
  t.mock.timers.tick(600);
  assert.match(h.announced.join(' '), /follows The Modern Avengers: 10 stops/);
});
