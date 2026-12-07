import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseChecklist, parseTitleList, serializeChecklist, issueIdFromUrl, encodeLegacyIdentityKey,
  digitalIdFromUrl, readerIssueId, isSafeMarvelUrl, normalizeTitle, resolveUniqueExact, stripInlineMarkdown,
  serializeReadingOrder,
} from '../src/js/lib/markdown.js';
import { appViewerUrl, viewerKey } from '../src/js/lib/marvelComicsAppUrl.js';

const APP_VIEWER_CASES = [
  { guide: 'bridge', position: 769, viewer: '21709', title: 'Captain America: The Chosen (2007) #1' },
  { guide: 'bridge', position: 770, viewer: '21707', title: 'Captain America: The Chosen (2007) #2' },
  { guide: 'bridge', position: 771, viewer: '21714', title: 'Captain America: The Chosen (2007) #3' },
  { guide: 'bridge', position: 772, viewer: '21716', title: 'Captain America: The Chosen (2007) #4' },
  { guide: 'bridge', position: 773, viewer: '21710', title: 'Captain America: The Chosen (2007) #5' },
  { guide: 'bridge', position: 774, viewer: '21713', title: 'Captain America: The Chosen (2007) #6' },
  { guide: 'secretWars', position: 79, viewer: '12618', title: 'Runaways (2015) #1' },
  { guide: 'secretWars', position: 88, viewer: '12646', title: 'Korvac Saga (2015) #1' },
];

test('a legacy identity key never reaches a title and is exposed only to the vendor that asks for it', () => {
  const legacy = 'Web Of Venom: Ve\u00c3\u00a2\u00e2\u201a\u00ac\u00e2\u201e\u00a2Nam (2018) #1';
  const key = encodeLegacyIdentityKey(legacy);
  assert.match(key, /^(?:[A-Za-z0-9]|%[0-9A-F]{2})+$/);
  const line = `- [x] Web Of Venom: Ve'Nam (2018) #1 <!-- mrt:legacy-identity-key=${key} -->`;
  const plain = parseChecklist(line);
  assert.deepEqual(plain.unresolved.map((row) => [row.title, row.read, 'legacyIdentityKey' in row]),
    [["Web Of Venom: Ve'Nam (2018) #1", true, false]]);
  const vendor = parseChecklist(line, { legacyIdentityKeys: true });
  assert.equal(vendor.unresolved[0].legacyIdentityKey, legacy);
  assert.equal(vendor.unresolved[0].title, plain.unresolved[0].title);
  // A key not in canonical form is not a key: it stays visible rather than choosing an identity.
  for (const odd of [key.replaceAll('%C3', '%c3'), key.replace('Web', '%57eb'), `${key}%`]) {
    assert.notEqual(odd, key);
    const parsed = parseChecklist(`- [ ] Title <!-- mrt:legacy-identity-key=${odd} -->`, { legacyIdentityKeys: true });
    assert.match(parsed.unresolved[0].title, /mrt:legacy-identity-key/);
    assert.equal(parsed.unresolved[0].legacyIdentityKey, undefined);
  }
  assert.deepEqual(parseChecklist('- [ ] Plain (2020) #1', { legacyIdentityKeys: true }), parseChecklist('- [ ] Plain (2020) #1'));
});

test('pasted retired reader URLs remain explicit unresolved rows, preserving checklist position and read state', () => {
  const parsed = parseChecklist([
    '- [ ] [One](https://www.marvel.com/comics/issue/1/one)',
    '- [x] [Old reader export](https://read.marvel.com/#/book/129648)',
    '- [ ] [Two](https://www.marvel.com/comics/issue/2/two)',
  ].join('\n'));
  assert.deepEqual(parsed.entries.map((entry) => entry.issueId), [1, 2]);
  assert.equal(parsed.unresolved.length, 1);
  assert.equal(parsed.unresolved[0].title, 'Old reader export');
  assert.equal(parsed.unresolved[0].read, true);
  assert.equal(parsed.unresolved[0].index, 1);
  assert.equal(parsed.unresolved[0].url, null);
  assert.equal(parsed.unresolved[0].reason, 'This link can\'t be used. Find the comic by title to review a match.');
});

test('parses the upstream checklist format', () => {
  const { entries } = parseChecklist(
    '- [ ] [Secret Warriors (2009) #1](https://www.marvel.com/comics/issue/23648/secret_warriors_2009_1)',
  );
  assert.equal(entries.length, 1);
  assert.equal(entries[0].issueId, 23648);
  assert.equal(entries[0].title, 'Secret Warriors (2009) #1');
  assert.equal(entries[0].read, false);
});

test('- [x] imports as already read, in either case', () => {
  const { entries } = parseChecklist([
    '- [x] [A](https://www.marvel.com/comics/issue/1/a)',
    '- [X] [B](https://www.marvel.com/comics/issue/2/b)',
    '- [ ] [C](https://www.marvel.com/comics/issue/3/c)',
  ].join('\n'));
  assert.deepEqual(entries.map((e) => e.read), [true, true, false]);
});

test('collects headings and uses them as list-name candidates', () => {
  const { headings } = parseChecklist('# Hickman to Secret Wars\n\n## Phase one\n- [ ] x');
  assert.deepEqual(headings, ['Hickman to Secret Wars', 'Phase one']);
});

test('lines without a Marvel issue link are surfaced, never dropped', () => {
  const { entries, unresolved } = parseChecklist([
    '- [ ] [Good](https://www.marvel.com/comics/issue/5/good)',
    '- [ ] Some Comic Nobody Linked',
    '- [x] [Offsite](https://example.com/whatever)',
  ].join('\n'));

  assert.equal(entries.length, 1);
  assert.equal(unresolved.length, 2);
  assert.equal(unresolved[0].title, 'Some Comic Nobody Linked');
  assert.equal(unresolved[1].read, true, 'read state must survive so it is not silently lost');
  assert.equal(unresolved[1].url, null, 'a non-Marvel URL must not be carried through');
});

test('every item records its position so reading order survives the resolved/unresolved split', () => {
  const { entries, unresolved } = parseChecklist([
    '# Heading is not an item',
    '- [ ] [First](https://www.marvel.com/comics/issue/1/first)',
    '- [ ] Not Linked Yet',
    '',
    'Some prose that is not an item.',
    '- [x] [Third](https://www.marvel.com/comics/issue/2/third)',
    '- [ ] Also Not Linked',
  ].join('\n'));

  assert.deepEqual(entries.map((e) => e.index), [0, 2]);
  assert.deepEqual(unresolved.map((u) => u.index), [1, 3]);

  // Merging on index has to reproduce the file, or a vendored order would read out of sequence.
  const merged = [...entries, ...unresolved].sort((a, b) => a.index - b.index).map((i) => i.title);
  assert.deepEqual(merged, ['First', 'Not Linked Yet', 'Third', 'Also Not Linked']);
});

test('accepts bullets, asterisks, indentation and non-breaking spaces', () => {
  const { entries } = parseChecklist([
    '  - [ ] [A](https://www.marvel.com/comics/issue/1/a)',
    '* [ ] [B](https://www.marvel.com/comics/issue/2/b)',
    '-\u00a0[ ] [C](https://www.marvel.com/comics/issue/3/c)',
    '- [D](https://www.marvel.com/comics/issue/4/d)',
  ].join('\n'));
  assert.deepEqual(entries.map((e) => e.issueId), [1, 2, 3, 4]);
});

test('ignores prose and blank lines', () => {
  const { entries, unresolved } = parseChecklist('Just a sentence.\n\n\nAnother one.');
  assert.equal(entries.length, 0);
  assert.equal(unresolved.length, 0);
});

test('quoted source positions retain their group and expanded item spans', () => {
  const parsed = parseChecklist([
    '## First group',
    '> First source row',
    '- [ ] [One](https://www.marvel.com/comics/issue/1/one)',
    '- [ ] Missing but counted',
    '> Second source row',
    '- [ ] [Two](https://www.marvel.com/comics/issue/2/two)',
  ].join('\n'));

  assert.deepEqual(parsed.sourcePositions, [
    {
      ordinal: 1, label: 'First source row', section: 'First group', start: 0, count: 2,
    },
    {
      ordinal: 2, label: 'Second source row', section: 'First group', start: 2, count: 1,
    },
  ]);
  assert.equal(parsed.entries.length, 2);
  assert.equal(parsed.unresolved.length, 1);
});

test('owner-confirmed identity markers survive parsing without changing issue position', () => {
  const parsed = parseChecklist(
    '- [ ] [Sample Comic (2020) #1 <!-- mrt:source-occurrence=7 --> <!-- mrt:identity-evidence=owner-confirmed-identity -->](https://www.marvel.com/comics/issue/101/sample)',
  );
  assert.deepEqual(parsed.entries.map((entry) => ({
    issueId: entry.issueId,
    title: entry.title,
    sourceKey: entry.sourceKey,
    identityEvidenceKind: entry.identityEvidenceKind,
  })), [{
    issueId: 101,
    title: 'Sample Comic (2020) #1',
    sourceKey: '7',
    identityEvidenceKind: 'owner-confirmed-identity',
  }]);
});

test('ordinary checklists keep an empty additive source-position result', () => {
  assert.deepEqual(
    parseChecklist('- [ ] [One](https://www.marvel.com/comics/issue/1/one)').sourcePositions,
    [],
  );
});

test('issueIdFromUrl accepts real shapes and rejects lookalikes', () => {
  assert.equal(issueIdFromUrl('https://www.marvel.com/comics/issue/52447/slug'), 52447);
  assert.equal(issueIdFromUrl('http://marvel.com/comics/issue/1/'), 1);
  assert.equal(issueIdFromUrl('https://www.marvel.com/comics/issue/99'), 99);
  assert.equal(issueIdFromUrl('https://evil.com/comics/issue/1/x'), null);
  assert.equal(issueIdFromUrl('https://www.marvel.com.evil.com/comics/issue/1/x'), null);
  assert.equal(issueIdFromUrl('not a url'), null);
  assert.equal(issueIdFromUrl(null), null);
});

test('canonical app viewer links keep a tagged identity through checklist export and import', () => {
  const source = APP_VIEWER_CASES.map((item, index) => [
    `> ${item.guide} source position ${item.position}`,
    `- [${index % 2 === 0 ? 'x' : ' '}] [${item.title}](${appViewerUrl(item.viewer)})`,
  ].join('\n')).join('\n');
  const expected = APP_VIEWER_CASES.map((item, index) => [
    viewerKey(item.viewer), item.viewer, item.title, index % 2 === 0, index, appViewerUrl(item.viewer),
  ]);
  const parsed = parseChecklist(source);
  const row = (entry) => [
    entry.issueId, entry.appViewer, entry.title, entry.read, entry.index, entry.url,
  ];

  assert.deepEqual(parsed.entries.map(row), expected);
  assert.equal(parsed.unresolved.length, 0);
  assert.deepEqual(parsed.sourcePositions.map(({ label, start, count }) => [label, start, count]),
    APP_VIEWER_CASES.map((item, index) => [`${item.guide} source position ${item.position}`, index, 1]));

  const checklist = serializeChecklist({
    name: 'Viewer links',
    items: parsed.entries.map((entry) => ({ ...entry, collectedIn: entry.section })),
  }, { literal: true });
  assert.deepEqual(parseChecklist(checklist).entries.map(row), expected);

  const order = serializeReadingOrder({
    name: 'Viewer links',
    items: parsed.entries.map(({ issueId, appViewer, title }) => ({ issueId, appViewer, title })),
  });
  assert.deepEqual(parseChecklist(order).entries.map((entry) => [entry.issueId, entry.appViewer, entry.title]),
    APP_VIEWER_CASES.map((item) => [viewerKey(item.viewer), item.viewer, item.title]));

  const collision = parseChecklist([
    '- [x] [Runaways (2015) #1](https://www.marvelcomicsapp.com/viewer/12618)',
    '- [ ] [Black Panther (1998) #49](https://www.marvel.com/comics/issue/12618/black-panther)',
  ].join('\n'));
  assert.deepEqual(collision.entries.map(({ issueId, appViewer }) => [issueId, appViewer]),
    [[viewerKey('12618'), '12618'], [12618, undefined]]);
});

test('only the exact canonical app viewer address supplies a viewer identity', () => {
  const urls = [
    'https://www.marvelcomicsapp.com/viewer/0',
    'https://www.marvelcomicsapp.com/viewer/021709',
    'https://www.marvelcomicsapp.com/viewer/21709/',
    'https://www.marvelcomicsapp.com/viewer/21709?source=copy',
    'https://www.marvelcomicsapp.com/viewer/21709#page=2',
    'http://www.marvelcomicsapp.com/viewer/21709',
    'https://marvelcomicsapp.com/viewer/21709',
    'https://www.marvelcomicsapp.com.evil.example/viewer/21709',
    'https://read.marvel.com/#/book/129648',
    'https://marvel.webtoon.com/',
    'https://www.marvelcomicsapp.com/',
  ];
  const parsed = parseChecklist(urls.map((url, index) => `- [x] [Fixture ${index + 1}](${url})`).join('\n'));
  assert.equal(parsed.entries.length, 0);
  assert.deepEqual(parsed.unresolved.map(({ title, url, read }) => [title, url, read]),
    urls.map((_, index) => [`Fixture ${index + 1}`, null, true]));
  assert.equal(parseChecklist('- [x] Title only').unresolved[0].read, true);
});

test('digitalIdFromUrl reads the book id off a Marvel Unlimited reader address', () => {
  assert.equal(digitalIdFromUrl('https://read.marvel.com/#/book/129648'), 129648);
  assert.equal(digitalIdFromUrl('  https://read.marvel.com/#/book/1067  '), 1067);
  // The reader appends its own page state to the hash while you read, so the address a
  // subscriber copies is rarely the bare one.
  assert.equal(digitalIdFromUrl('https://read.marvel.com/#/book/71158/page/4'), 71158);
});

test('digitalIdFromUrl refuses anything that would build a dead reader link', () => {
  // A lookalike host is the one that matters: it would otherwise hand an attacker-chosen
  // number straight to the launcher.
  assert.equal(digitalIdFromUrl('https://read.marvel.com.evil.com/#/book/5'), null);
  assert.equal(digitalIdFromUrl('https://evil.com/#/book/5'), null);
  // A marvel.com issue address is a valid thing to paste and carries an issue id, not a book id.
  // Reading one as the other would open somebody else's comic.
  assert.equal(digitalIdFromUrl('https://www.marvel.com/comics/issue/6482/x'), null);
  assert.equal(digitalIdFromUrl('https://read.marvel.com/#/book/0'), null);
  assert.equal(digitalIdFromUrl('https://read.marvel.com/#/series/1234'), null);
  assert.equal(digitalIdFromUrl('https://read.marvel.com/'), null);
  assert.equal(digitalIdFromUrl('not a url'), null);
  assert.equal(digitalIdFromUrl(null), null);
});

test('digitalIdFromUrl refuses every scheme its sibling refuses', () => {
  // The sibling check in this module and the private copy in the reader module both refuse
  // anything outside http and https. This function did not, so the same address answered two
  // ways depending on which of the three you happened to ask.
  assert.equal(digitalIdFromUrl('ftp://read.marvel.com/#/book/5'), null);
  assert.equal(digitalIdFromUrl('file://read.marvel.com/#/book/5'), null);
  assert.equal(digitalIdFromUrl('javascript://read.marvel.com/#/book/5'), null);
  assert.equal(digitalIdFromUrl('foo://read.marvel.com/#/book/5'), null);
  assert.equal(digitalIdFromUrl('https://read.marvel.com/#/book/5'), 5, 'and still answers the two it allows');
  assert.equal(digitalIdFromUrl('http://read.marvel.com/#/book/5'), 5);
});

test('digitalIdFromUrl stops at the twelve digits the launcher will accept', () => {
  // The launcher refuses more than twelve digits before it will build a reader address, so an id
  // longer than that would store here and be rejected at the point of use, which is the dead Read
  // button this function's own comment says it prevents.
  assert.equal(digitalIdFromUrl('https://read.marvel.com/#/book/123456789012'), 123456789012,
    'twelve is the last one the launcher will take');
  assert.equal(digitalIdFromUrl('https://read.marvel.com/#/book/1234567890123'), null);
  assert.equal(digitalIdFromUrl('https://read.marvel.com/#/book/1234567890123456'), null);
});

test('reader book ids map into a stable reserved issue range', () => {
  const first = readerIssueId(1);
  const second = readerIssueId(2);
  const last = readerIssueId(999999999999);

  assert.equal(first, 1 - Number.MAX_SAFE_INTEGER);
  assert.equal(second, 2 - Number.MAX_SAFE_INTEGER);
  assert.equal(last, 999999999999 - Number.MAX_SAFE_INTEGER);
  assert.ok(Number.isSafeInteger(first));
  assert.ok(Number.isSafeInteger(last));
  assert.ok(first < -Date.now(), 'reader identities must stay below clock-based manual identities');
  assert.notEqual(first, second, 'distinct book ids must remain distinct');
  for (const bad of [null, 0, -1, 1.5, 1000000000000, Number.MAX_SAFE_INTEGER, 'nope']) {
    assert.equal(readerIssueId(bad), null, `${String(bad)} must not enter the reserved range`);
  }
});

test('the historical draft decoder retains stable reader identity and no stored detail URL', () => {
  const input = [
    '- [x] [Future One](https://read.marvel.com/#/book/129648/page/4)',
    '- [ ] [Future Two](http://read.marvel.com/#/book/1067)',
    '- [ ] [Future One Again](https://read.marvel.com/#/book/129648)',
  ].join('\n');
  const first = parseChecklist(input, { legacyReaderLinks: true });
  const second = parseChecklist(input, { legacyReaderLinks: true });

  assert.equal(first.unresolved.length, 0);
  assert.deepEqual(
    first.entries.map((entry) => ({
      issueId: entry.issueId,
      digitalId: entry.digitalId,
      url: entry.url,
      read: entry.read,
    })),
    [
      { issueId: readerIssueId(129648), digitalId: 129648, url: null, read: true },
      { issueId: readerIssueId(1067), digitalId: 1067, url: null, read: false },
      { issueId: readerIssueId(129648), digitalId: 129648, url: null, read: false },
    ],
  );
  assert.deepEqual(
    second.entries.map((entry) => entry.issueId),
    first.entries.map((entry) => entry.issueId),
    'repeated imports must present the same ids to model deduplication',
  );
});

test('isSafeMarvelUrl rejects other hosts and dangerous schemes', () => {
  assert.ok(isSafeMarvelUrl('https://www.marvel.com/comics/issue/1/x'));
  assert.ok(isSafeMarvelUrl('https://read.marvel.com/#/book/123'));
  assert.equal(isSafeMarvelUrl('javascript:alert(1)'), false);
  assert.equal(isSafeMarvelUrl('data:text/html,<script>'), false);
  assert.equal(isSafeMarvelUrl('https://marvel.com.attacker.net/'), false);
  assert.equal(isSafeMarvelUrl('https://notmarvel.com/'), false);
});

test('serialize then parse is lossless for id, title and read state', () => {
  const items = [
    { issueId: 1, title: 'One', url: 'https://www.marvel.com/comics/issue/1/one', read: true },
    { issueId: 2, title: 'Two', url: 'https://www.marvel.com/comics/issue/2/two', read: false },
  ];
  const { entries } = parseChecklist(serializeChecklist({ name: 'L', description: 'D', items }));
  assert.deepEqual(
    entries.map((e) => ({ issueId: e.issueId, title: e.title, read: e.read })),
    items.map((i) => ({ issueId: i.issueId, title: i.title, read: i.read })),
  );
});

test('legacy reader exports retain read and section state while fresh pastes require review', () => {
  const digitalId = 129648;
  const issueId = readerIssueId(digitalId);
  const md = serializeChecklist({
    name: 'Future issues',
    items: [{
      issueId,
      digitalId,
      title: 'All-New Spider-Gwen: The Ghost-Spider (2026) #9',
      url: 'https://www.marvel.com/comics/issue/999/wrong',
      read: true,
      collectedIn: 'Ghost-Spider',
    }],
  });

  assert.match(md, /\(https:\/\/read\.marvel\.com\/#\/book\/129648\)/);
  assert.doesNotMatch(md, /comics\/issue\/999/, 'canonical reader export must outrank a stray detail URL');
  const { entries, unresolved } = parseChecklist(md);
  assert.equal(entries.length, 0);
  assert.equal(unresolved.length, 1);
  assert.deepEqual([unresolved[0].read, unresolved[0].section, unresolved[0].index], [true, 'Ghost-Spider', 0]);
  assert.deepEqual(parseChecklist(md, { legacyReaderLinks: true }).entries, [{
    issueId,
    title: 'All-New Spider-Gwen: The Ghost-Spider (2026) #9',
    url: null,
    read: true,
    index: 0,
    section: 'Ghost-Spider',
    digitalId,
  }]);
});

test('a provider issue carrying a digital id keeps its positive issue identity', () => {
  const md = serializeChecklist({
    name: 'Provider issue',
    items: [{ issueId: 52447, digitalId: 38164, title: 'Secret Wars #1', url: null, read: false }],
  });

  assert.match(md, /https:\/\/www\.marvel\.com\/comics\/issue\/52447\//);
  assert.doesNotMatch(md, /read\.marvel\.com/);
  assert.equal(parseChecklist(md).entries[0].issueId, 52447);
});

test('serializer escapes brackets so titles cannot break the link syntax', () => {
  const md = serializeChecklist({
    name: 'x',
    items: [{ issueId: 1, title: 'Weird ] Title', url: 'https://www.marvel.com/comics/issue/1/x', read: false }],
  });
  const { entries } = parseChecklist(md);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].issueId, 1);
});

// Regression: escaping "]" without first escaping "\" silently ate backslashes, so a title
// round-tripped through export/restore came back altered. Export is the only backup mechanism,
// so a lossy round trip is data loss.
test('titles survive a round trip whatever brackets and backslashes they contain', () => {
  const B = String.fromCharCode(92);
  const titles = [
    'Weird ] Title',
    `Back${B}slash`,
    `Both ${B}] here`,
    `Trailing${B}`,
    `${B}${B} double`,
    '[Bracketed]',
    'Plain',
  ];
  const md = serializeChecklist({
    name: 'x',
    items: titles.map((t, i) => ({ issueId: i + 1, title: t, read: i % 2 === 0 })),
  });
  const { entries, unresolved } = parseChecklist(md);

  assert.equal(unresolved.length, 0, 'nothing may degrade to unresolved');
  assert.deepEqual(entries.map((e) => e.title), titles);
  assert.deepEqual(entries.map((e) => e.issueId), titles.map((_, i) => i + 1));
  assert.deepEqual(entries.map((e) => e.read), titles.map((_, i) => i % 2 === 0));
});

// The link-text pattern uses a nested quantifier, so it is worth proving it stays linear.
test('a pathological line does not hang the parser', () => {
  const B = String.fromCharCode(92);
  for (const input of [
    `- [ ] [${B.repeat(20000)}`,
    `- [ ] [${`a${B}`.repeat(10000)}`,
    `- [ ] [${'a'.repeat(100000)}`,
  ]) {
    const started = Date.now();
    parseChecklist(input);
    assert.ok(Date.now() - started < 1000, 'parsing must not blow up on unterminated link text');
  }
});

test('serializer emits a usable URL when only an id is known', () => {
  const md = serializeChecklist({ name: 'x', items: [{ issueId: 42, title: 'Forty Two', read: false }] });
  assert.match(md, /https:\/\/www\.marvel\.com\/comics\/issue\/42\//);
});

test('parseTitleList strips bullets and checkboxes', () => {
  const out = parseTitleList('- [x] Read One\n* Two\nThree\n\n');
  assert.deepEqual(out, [
    { title: 'Read One', read: true },
    { title: 'Two', read: false },
    { title: 'Three', read: false },
  ]);
});

test('stripInlineMarkdown keeps link text and drops emphasis', () => {
  assert.equal(stripInlineMarkdown('**Bold** and [linked](http://x)'), 'Bold and linked');
});

test('normalizeTitle folds punctuation, case and ampersands', () => {
  assert.equal(normalizeTitle('The Avengers (2012) #1'), normalizeTitle('the  avengers 2012 1'));
  assert.equal(normalizeTitle('Cloak & Dagger'), normalizeTitle('Cloak and Dagger'));
  assert.equal(normalizeTitle('Spider\u2019s Web'), normalizeTitle("Spider's Web"));
});

test('resolveUniqueExact auto-accepts only a single exact match', () => {
  const one = resolveUniqueExact('Avengers (2012) #1', [
    { title: 'Avengers (2012) #1', issueId: 1 },
    { title: 'Avengers (2012) #10', issueId: 2 },
  ]);
  assert.equal(one.status, 'resolved');
  assert.equal(one.match.issueId, 1);

  const many = resolveUniqueExact('Avengers (2012) #1', [
    { title: 'Avengers (2012) #1', issueId: 1 },
    { title: 'Avengers (2012) #1', issueId: 9 },
  ]);
  assert.equal(many.status, 'ambiguous', 'duplicates must never auto-resolve');

  assert.equal(resolveUniqueExact('Nope', [{ title: 'Other' }]).status, 'unmatched');
  assert.equal(resolveUniqueExact('', [{ title: 'x' }]).status, 'ambiguous');
  assert.equal(resolveUniqueExact('x', []).status, 'unmatched');
});

// A hand-added issue gets a negative synthetic id so it can never collide with a real Marvel
// id. The serializer used to build a marvel.com URL from any non-null id, which published a
// dead link and broke the round trip: the id pattern will not match a leading "-", so on
// re-import the entry fell out of `entries` into `unresolved` and its read state detached.
test('a hand-added issue never becomes a fabricated marvel.com link', () => {
  const md = serializeChecklist({
    name: 'Mixed',
    items: [
      { issueId: 52447, title: 'Real Issue #1', url: null, read: false },
      { issueId: -1754289012345, title: 'My Indie Comic #1', url: null, read: true },
    ],
  });

  assert.ok(!md.includes('/-'), `no negative id may reach a URL:\n${md}`);
  assert.match(md, /- \[x\] My Indie Comic #1/, 'it serializes as a plain checkbox instead');

  const { entries, unresolved } = parseChecklist(md);
  assert.deepEqual(entries.map((e) => e.issueId), [52447]);
  assert.equal(unresolved.length, 1);
  assert.equal(unresolved[0].title, 'My Indie Comic #1');
  assert.equal(unresolved[0].read, true, 'and its read state still round-trips');
  assert.equal(unresolved[0].url, null, 'with no invented link attached');
});

// A trade order is a checklist with sub-headings, and the sub-heading is the only place the
// file says which book an issue is collected in. Losing it on the way in or out would turn a
// trade order back into an ordinary issue list with no visible sign anything had gone.
test('a sub-heading labels the issues beneath it with their collected edition', () => {
  const { entries } = parseChecklist([
    '# The New Ultimate Universe: Collected Editions',
    '',
    '## Ultimate Invasion',
    '',
    '- [ ] [Ultimate Invasion (2023) #1](https://www.marvel.com/comics/issue/97145/a)',
    '- [x] [Ultimate Invasion (2023) #2](https://www.marvel.com/comics/issue/97147/a)',
    '',
    '## Ultimates Vol. 1: Fix the World',
    '',
    '- [ ] [Ultimates (2024) #1](https://www.marvel.com/comics/issue/113211/a)',
  ].join('\n'));

  assert.deepEqual(entries.map((e) => e.section), [
    'Ultimate Invasion',
    'Ultimate Invasion',
    'Ultimates Vol. 1: Fix the World',
  ]);
});

// The list's own name is written as `# name`, so a level-1 heading is a title and not a book.
// Treating it as one would file every issue in the order under a single section named after
// the list, which looks like a working trade order and is not one.
test('a level-1 heading is a title, not a collected edition', () => {
  const { entries } = parseChecklist([
    '# My reading order',
    '- [ ] [One #1](https://www.marvel.com/comics/issue/1/a)',
  ].join('\n'));

  assert.equal(entries[0].section, null);
});

// A second `#` further down is the case that looks right while being wrong: without the reset
// the issues under it keep the last trade's name.
test('a later level-1 heading ends the section rather than continuing it', () => {
  const { entries } = parseChecklist([
    '## Ultimate Invasion',
    '- [ ] [One #1](https://www.marvel.com/comics/issue/1/a)',
    '# Appendix',
    '- [ ] [Two #1](https://www.marvel.com/comics/issue/2/a)',
  ].join('\n'));

  assert.deepEqual(entries.map((e) => e.section), ['Ultimate Invasion', null]);
});

// An issue whose title could not be resolved to an id still belongs to a book, and the
// unresolved path is the one that gets forgotten.
test('an unresolved line keeps the collected edition it sat under', () => {
  const { unresolved } = parseChecklist([
    '## Ultimate Endgame',
    '- [ ] Some Issue Nobody Can Resolve',
  ].join('\n'));

  assert.equal(unresolved[0].section, 'Ultimate Endgame');
});

// Export then re-import is the reader's own backup route. If the books do not survive it,
// the file they saved is not the list they had.
test('a trade order survives a round trip through export and import', () => {
  const items = [
    { issueId: 97145, title: 'Ultimate Invasion (2023) #1', url: null, read: true, collectedIn: 'Ultimate Invasion' },
    { issueId: 97147, title: 'Ultimate Invasion (2023) #2', url: null, read: false, collectedIn: 'Ultimate Invasion' },
    { issueId: 113211, title: 'Ultimates (2024) #1', url: null, read: false, collectedIn: 'Ultimates Vol. 1: Fix the World' },
  ];
  const md = serializeChecklist({ name: 'Collected Editions', items });

  assert.match(md, /^## Ultimate Invasion$/m);
  assert.match(md, /^## Ultimates Vol\. 1: Fix the World$/m);

  const { entries } = parseChecklist(md);
  assert.deepEqual(
    entries.map((e) => [e.issueId, e.section, e.read]),
    items.map((i) => [i.issueId, i.collectedIn, i.read]),
  );
});

// An ordinary issue order must serialize exactly as it always did, or every existing order
// gains a heading it never had.
test('a list with no collected editions gains no headings', () => {
  const md = serializeChecklist({
    name: 'Plain',
    items: [{ issueId: 1, title: 'One #1', url: null, read: false }],
  });

  assert.ok(!md.includes('## '), `no sub-heading may appear:\n${md}`);
});
test('import compatibility keeps checklist indices across raw physical lines', () => {
  const parsed = parseChecklist('# Raw\r\n\r\nprose\r\n- [ ] One\u00a0#1\r\n## Trade\r\n> bundle\r\n- [x] [Two](https://www.marvel.com/comics/issue/2/) <!-- mrt:source-occurrence=2 -->\r\n- [ ] Three\r\n');
  assert.deepEqual([...parsed.entries, ...parsed.unresolved].sort((a, b) => a.index - b.index).map((row) => row.index), [0, 1, 2]);
  assert.equal(parsed.entries[0].section, 'Trade');
  assert.equal(parsed.entries[0].read, true);
  assert.equal(parsed.sourcePositions[0].count, 2);
});
