import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { characterPagesProblem } from '../src/js/lib/characterPages.js';
import { parseCatalog } from '../src/js/lib/catalog.js';
import { characterPageButtons } from '../src/js/views/shared/catalog-presentation.js';
import { applyCharacterPages, parseCharacterPages } from '../scripts/lib/character-pages.mjs';
import { libraryDigestFor, withoutDiscoveryTags } from '../scripts/lib/cbh-inventory.mjs';

function el(tag, props = {}, children = []) {
  return { tag, children: [].concat(children), ...props };
}

const GHOST_RIDERS = [
  { name: 'Johnny Blaze', url: 'https://www.marvel.com/characters/ghost-rider-johnny-blaze/in-comics' },
  { name: 'Danny Ketch', url: 'https://www.marvel.com/characters/ghost-rider-danny-ketch/in-comics' },
  { name: 'Robbie Reyes', url: 'https://www.marvel.com/characters/ghost-rider-robbie-reyes' },
];

test('a character page is exactly a name and one Marvel.com character or team page', () => {
  assert.equal(characterPagesProblem(GHOST_RIDERS), null);
  assert.equal(characterPagesProblem([{ name: 'Thunderbolts', url: 'https://www.marvel.com/teams-and-groups/thunderbolts' }]), null);
  for (const pages of [
    [],
    [...GHOST_RIDERS, { name: 'Vengeance', url: 'https://www.marvel.com/characters/vengeance' }],
    [{ name: 'Vision', url: 'http://www.marvel.com/characters/vision' }],
    [{ name: 'Vision', url: 'https://marvel.com/characters/vision' }],
    [{ name: 'Vision', url: 'https://www.marvel.com/comics/series/vision' }],
    [{ name: 'Vision', url: 'https://www.marvel.com/characters/vision/in-comics?ref=x' }],
    [{ name: 'Vision', url: 'https://read.marvel.com/characters/vision' }],
    [{ name: 'Vision', url: 'https://www.marvel.com.example.org/characters/vision' }],
    [{ name: ' Vision', url: 'https://www.marvel.com/characters/vision' }],
    [{ name: 'Vision \u2014 synthezoid', url: 'https://www.marvel.com/characters/vision' }],
    [{ name: 'Vision', url: 'https://www.marvel.com/characters/vision', note: 'x' }],
    [GHOST_RIDERS[0], GHOST_RIDERS[0]],
  ]) {
    assert.ok(characterPagesProblem(pages), JSON.stringify(pages));
  }
});

test('the vendor run refuses a malformed record and a list the catalog does not have', () => {
  assert.throws(() => parseCharacterPages({ lists: { a: [{ name: 'A', url: 'https://example.org/' }] } }), /list a:/);
  const pages = parseCharacterPages({ lists: { 'ghost-rider': GHOST_RIDERS } });
  assert.throws(() => applyCharacterPages([{ id: 'other', source: 'x' }], pages), /ghost-rider/);
});

test('only a linked entry gains the field, just before its source', () => {
  const pages = parseCharacterPages({ lists: { 'ghost-rider': GHOST_RIDERS } });
  const plain = { id: 'other', name: 'Other', source: 'https://example.org/', sourceOrigin: 'x' };
  const [linked, untouched] = applyCharacterPages([{ ...plain, id: 'ghost-rider' }, plain], pages);
  assert.deepEqual(Object.keys(linked), ['id', 'name', 'characterPages', 'source', 'sourceOrigin']);
  assert.deepEqual(linked.characterPages, GHOST_RIDERS);
  assert.equal(JSON.stringify(untouched), JSON.stringify(plain));
});

test('the approved record is valid and names only lists the catalog has', () => {
  const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
  const pages = parseCharacterPages(read('../scripts/data/character-pages.json'));
  const catalog = read('../src/data/catalog.json');
  const byId = new Map(catalog.lists.map((list) => [list.id, list]));
  for (const [id, expected] of pages) assert.deepEqual(byId.get(id)?.characterPages, expected, id);
  assert.equal(catalog.lists.filter((list) => list.characterPages).length, pages.size);
});

test('the catalog keeps a list whose character pages are malformed and drops only its links', () => {
  const catalog = JSON.parse(readFileSync(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
  const entry = catalog.lists.find((list) => list.id === 'venom-reading-order');
  const read = (characterPages) => parseCatalog({
    ...catalog,
    lists: catalog.lists.map((list) => (list === entry ? { ...entry, characterPages } : list)),
  }).lists.find((list) => list.id === entry.id);
  assert.deepEqual(read(GHOST_RIDERS).characterPages, GHOST_RIDERS);
  const bad = read([{ name: 'X', url: 'javascript:alert(1)' }]);
  assert.equal(bad.id, 'venom-reading-order');
  assert.equal(Object.hasOwn(bad, 'characterPages'), false);
});

test('each page is a new-tab link named for its character', () => {
  const icon = (name) => ({ tag: 'svg', icon: name, children: [] });
  const buttons = characterPageButtons(el, { characterPages: GHOST_RIDERS }, icon);
  assert.deepEqual(buttons.map((button) => [button.tag, button.href, button.target, button.rel, button.class]),
    GHOST_RIDERS.map(({ url }) => ['a', url, '_blank', 'noopener noreferrer', 'btn btn-g list-character-link']));
  assert.deepEqual(buttons.map((button) => button.children[0]),
    ['About Johnny Blaze on Marvel.com', 'About Danny Ketch on Marvel.com', 'About Robbie Reyes on Marvel.com']);
  assert.deepEqual(buttons.map((button) => button.children[1].icon), ['external', 'external', 'external']);
  assert.equal(buttons[0]['aria-label'], 'About Johnny Blaze on Marvel.com (opens in your browser)');
  assert.deepEqual(characterPageButtons(el, { name: 'No pages' }), []);
  assert.deepEqual(characterPageButtons(el, null), []);
});

test('the links leave every reviewed library digest and discovery comparison unchanged', () => {
  const list = { id: 'ghost-rider', name: 'Ghost Rider', file: 'ghost_rider.json' };
  const manifest = { version: 1, lists: [list] };
  const linked = { version: 1, lists: [{ ...list, characterPages: GHOST_RIDERS }] };
  const ids = { 'ghost-rider': [1, 2, 3] };
  assert.equal(libraryDigestFor(linked, ids), libraryDigestFor(manifest, ids));
  assert.deepEqual(withoutDiscoveryTags({ ...list, characterPages: GHOST_RIDERS }), list);
});
