// The Explore group (#836 follow-up, owner-approved 2026-12-12): Home's sections listed in the sidebar
// and in More, with only the section itself announced as the current page.
import test from 'node:test';
import assert from 'node:assert/strict';

import { HOME_CATEGORIES, PUBLISHING_CATEGORIES, availableHomeCategories } from '../src/js/lib/catalog.js';
import { exploreItems, exploreSectionFor, exploreSections, showAvailableSections } from '../src/js/views/shared/explore-nav.js';

const el = (tag, props = {}, children = []) => ({ tag, ...props, children: [].concat(children) });
const sections = { sections: HOME_CATEGORIES, periods: PUBLISHING_CATEGORIES };

test('Explore lists Home\'s sections in its own approved order, with their card glyphs and nothing else', () => {
  const icons = [];
  const items = exploreItems({ el, createIcon: (name) => { icons.push(name); return name; }, sections: exploreSections(HOME_CATEGORIES) });
  const links = items.map((item) => item.children[0]);
  assert.deepEqual(links.map((link) => link.children[1].text), [
    "Critic's Picks", 'Modern Timeline', 'Genres', 'Character spotlights', 'MCU Prep',
    'Marvel Ages', 'Young readers', 'Universes', 'Creators',
  ]);
  const routes = ['critics-picks', 'catalog', 'genres', 'spotlights', 'marvel-on-screen', 'marvel-ages', 'young-readers', 'universes', 'creators'];
  assert.deepEqual(links.map((link) => link.href), routes.map((route) => `#/${route}`));
  assert.deepEqual(links.map((link) => link.dataset.view), routes);
  assert.deepEqual(icons, ['medal', 'timeline', 'story-types', 'characters', 'screen', 'ages', 'reader', 'universes', 'creator']);
});

test('Explore hides a section Home hides for having no Reading Lists', () => {
  const list = { children: HOME_CATEGORIES.map(({ key }) => ({ dataset: { section: key }, hidden: false })) };
  const available = availableHomeCategories([], HOME_CATEGORIES);
  showAvailableSections(list, available);
  assert.deepEqual(list.children.filter((item) => !item.hidden).map((item) => item.dataset.section),
    available.map(({ key }) => key));
  assert.ok(list.children.some((item) => item.hidden), 'an empty catalog leaves some section without lists');
});

test('a page inside a section is current under that section, and a Home shortcut under none', () => {
  for (const { route } of HOME_CATEGORIES) assert.equal(exploreSectionFor(route, sections), route);
  assert.equal(exploreSectionFor('critics-picks', sections), 'critics-picks');
  assert.equal(exploreSectionFor('universe', sections), 'universes');
  for (const { route } of PUBLISHING_CATEGORIES) assert.equal(exploreSectionFor(route, sections), 'marvel-ages', route);
  for (const view of ['home', 'library-links', 'new-to-comics', 'library', 'add', 'read', 'data']) {
    assert.equal(exploreSectionFor(view, sections), null, view);
  }
});
