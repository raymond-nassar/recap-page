import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { digestJson } from '../scripts/lib/chapter-orders.mjs';
import { buildMarkdown } from '../scripts/author-cbh-packet.mjs';
import { digestCanonicalJson, packetDigestFor, validateFrozenPacket } from '../scripts/lib/cbh-inventory.mjs';
import { catalogEntryWriters, writeOutputsAtomically } from '../scripts/vendor-orders.mjs';
import { encodeLegacyIdentityKey, parseChecklist } from '../src/js/lib/markdown.js';
import { placeholderId } from '../scripts/lib/placeholder-id.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('vendoring repairs placeholder display text only after hashing its legacy title', (t) => {
  const fixture = mkdtempSync(path.join(os.tmpdir(), 'wolverine-title-vendor-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  writeFixture(fixture);
  const manifestPath = path.join(fixture, 'src', 'data', 'curated-lists.json');
  const manifest = JSON.parse(readFileSync(manifestPath));
  delete manifest.lists[0].coverIssueId;
  writeFileSync(manifestPath, JSON.stringify(manifest));
  const ledger = JSON.parse(readFileSync(path.join(root, 'scripts', 'data', 'wolverine-title-repairs.json')));
  const entry = { ...ledger.entries[0], position: 1 };
  entry.issueId = placeholderId('atomic-order', entry.legacyTitle);
  writeFileSync(path.join(fixture, 'scripts', 'data', 'wolverine-title-repairs.json'),
    JSON.stringify({ ...ledger, orderId: 'atomic-order', entries: [entry] }));
  writeFileSync(path.join(fixture, 'src', 'data', 'orders', 'atomic-order.md'),
    `- [ ] ${entry.legacyTitle}\n`);
  const result = spawnSync(process.execPath, ['scripts/vendor-orders.mjs', '--only=atomic-order'], {
    cwd: fixture, encoding: 'utf8',
  });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  const payload = JSON.parse(readFileSync(path.join(fixture, 'src', 'data', 'atomic_order.json')));
  assert.equal(payload.items[0].issueId, entry.issueId);
  assert.equal(payload.items[0].title, entry.title);
  assert.equal(payload.items[0].placeholder, true);
  assert.equal(payload.unresolved[0].title, entry.title);
});

test('a repaired checklist line keeps its legacy identity only where the repair ledger registered it', (t) => {
  const ledger = JSON.parse(readFileSync(path.join(root, 'scripts', 'data', 'wolverine-title-repairs.json')));
  const entry = { ...ledger.entries[0], position: 1 };
  entry.issueId = placeholderId('atomic-order', entry.legacyTitle);
  const annotated = (key) => `- [ ] ${entry.title} <!-- mrt:legacy-identity-key=${encodeLegacyIdentityKey(key)} -->\n`;
  const vendor = (line) => {
    const fixture = mkdtempSync(path.join(os.tmpdir(), 'wolverine-legacy-key-'));
    t.after(() => rmSync(fixture, { recursive: true, force: true }));
    writeFixture(fixture);
    const manifestPath = path.join(fixture, 'src', 'data', 'curated-lists.json');
    const manifest = JSON.parse(readFileSync(manifestPath));
    delete manifest.lists[0].coverIssueId;
    writeFileSync(manifestPath, JSON.stringify(manifest));
    writeFileSync(path.join(fixture, 'scripts', 'data', 'wolverine-title-repairs.json'),
      JSON.stringify({ ...ledger, orderId: 'atomic-order', entries: [entry] }));
    writeFileSync(path.join(fixture, 'src', 'data', 'orders', 'atomic-order.md'), line);
    const result = spawnSync(process.execPath, ['scripts/vendor-orders.mjs', '--only=atomic-order'], {
      cwd: fixture, encoding: 'utf8',
    });
    return { result, payloadPath: path.join(fixture, 'src', 'data', 'atomic_order.json') };
  };

  const kept = vendor(annotated(entry.legacyTitle));
  assert.equal(kept.result.status, 0, `${kept.result.stdout}\n${kept.result.stderr}`);
  const payload = JSON.parse(readFileSync(kept.payloadPath));
  assert.equal(payload.items[0].issueId, entry.issueId);
  assert.equal(payload.items[0].title, entry.title);
  assert.deepEqual(Object.keys(payload.unresolved[0]).sort(), ['index', 'read', 'section', 'title', 'url']);

  const forged = vendor(annotated(`${entry.legacyTitle} forged`));
  assert.notEqual(forged.result.status, 0);
  assert.match(forged.result.stderr, /not registered in the title repair ledger/);
});

function writeFixture(rootPath) {
  cpSync(path.join(root, 'scripts'), path.join(rootPath, 'scripts'), { recursive: true });
  cpSync(path.join(root, 'src', 'js'), path.join(rootPath, 'src', 'js'), { recursive: true });
  const creditModule = path.join(rootPath, 'scripts', 'lib', 'source-credit-revisions.mjs');
  const moduleText = readFileSync(creditModule, 'utf8');
  const fixtureText = moduleText.replace(
    /export const REVIEWED_CREDIT_DIGESTS = Object\.freeze\(\[[\s\S]*?\]\);/,
    'export const REVIEWED_CREDIT_DIGESTS = Object.freeze([]);',
  );
  assert.notEqual(fixtureText, moduleText, 'Fixture must replace the reviewed credit history.');
  writeFileSync(creditModule, fixtureText);
  writeFileSync(path.join(rootPath, 'scripts', 'data', 'source-credit-revisions.json'),
    JSON.stringify({ schemaVersion: 1, entries: [] }));
  writeFileSync(path.join(rootPath, 'scripts', 'data', 'source-credit-revisions.lock.json'),
    JSON.stringify({ schemaVersion: 1, digests: [] }));
  // The copied record names the repository's own lists, which no fixture manifest has, and a
  // picked list the catalog lacks refuses the run by design.
  writeFileSync(path.join(rootPath, 'scripts', 'data', 'critic-picks.json'),
    JSON.stringify({ pages: {}, lists: {} }));
  // The character pages record refuses a list the catalog lacks for the same reason.
  writeFileSync(path.join(rootPath, 'scripts', 'data', 'character-pages.json'),
    JSON.stringify({ lists: {} }));
  writeFileSync(path.join(rootPath, 'package.json'), '{"type":"module"}\n');
  const data = path.join(rootPath, 'src', 'data');
  const orders = path.join(data, 'orders');
  mkdirSync(orders, { recursive: true });
  cpSync(path.join(root, 'src', 'data', 'universeCatalog.js'), path.join(data, 'universeCatalog.js'));
  // The catalog's Library links category reads the build-time link coverage (#1333), and the
  // model reads the approved hold lifts.
  for (const name of [
    'collectedEditionCatalog.js', 'collectedEditionEvidence.js', 'eventReadingOrders.js',
    'identityCorrections.js', 'marvelComicsAppLinks.js', 'marvelComicsAppMuIssues.js',
  ]) {
    cpSync(path.join(root, 'src', 'data', name), path.join(data, name));
  }
  writeFileSync(path.join(data, 'curated-lists.json'), JSON.stringify({
    lists: [{
      id: 'atomic-order',
      name: 'Atomic Order',
      description: 'A fixture reading order.',
      type: 'event',
      depth: 'complete',
      beginner: false,
      group: null,
      groupName: null,
      variant: null,
      sourceFile: 'atomic-order.md',
      sourcePage: 'https://example.test/atomic-order',
      sourceOrigin: 'Fixture source',
      sourceLicense: null,
      out: 'atomic_order.json',
      characters: [],
      keywords: [],
      expect: 1,
      timeline: 2026,
      coverIssueId: 2,
    }],
  }, null, 2));
  writeFileSync(path.join(orders, 'atomic-order.md'), '- [ ] [Atomic Order #1](https://www.marvel.com/comics/issue/1/atomic_order_1)\n');
  writeFileSync(path.join(data, 'atomic_order.json'), '{"sentinel":"existing payload"}\n');
  writeFileSync(path.join(data, 'catalog.json'), '{"sentinel":"existing catalog"}\n');
  const hook = path.join(rootPath, 'fetch-hook.mjs');
  writeFileSync(hook, `globalThis.fetch = async () => new Response(JSON.stringify({
    id: 1, title: 'Atomic Order #1', detailUrl: 'https://www.marvel.com/comics/issue/1/atomic_order_1',
    seriesId: 1, seriesName: 'Atomic Order', cover: { path: 'https://example.test/cover', extension: 'jpg' },
  }), { status: 200, headers: { 'content-type': 'application/json' } });\n`);
  return hook;
}

function writeMetadataCache(rootPath, records) {
  const cache = path.join(rootPath, 'metadata-cache');
  mkdirSync(cache, { recursive: true });
  for (const [id, body] of Object.entries(records)) {
    const url = `https://marvel.emreparker.com/v1/issues/${id}`;
    const urlSha256 = createHash('sha256').update(url, 'utf8').digest('hex');
    writeFileSync(path.join(cache, `${urlSha256}.json`), JSON.stringify({
      url,
      urlSha256,
      status: 200,
      fetchedAt: '2026-08-27T00:00:00.000Z',
      bodySha256: createHash('sha256').update(JSON.stringify(body), 'utf8').digest('hex'),
      body,
    }));
  }
  return cache;
}

function addFixtureCredit(rootPath) {
  const credit = {
    id: 'atomic-order',
    file: 'atomic_order.json',
    before: { source: 'https://example.test/atomic-order', section: null },
    after: { source: 'https://example.test/reviewed', section: 'Reviewed section' },
    sourceOrigin: 'Fixture source',
    sourceLicense: null,
    evidence: [{
      url: 'https://example.test/reviewed',
      section: 'Reviewed section',
      method: 'A reviewed fixture sequence.',
      retrieved: '2026-11-10',
      record: 'scripts/data/owner-selections/atomic-order.json',
    }],
    approval: 'https://github.com/raymond-nassar/recap-page/issues/1217#issuecomment-6781730248',
  };
  const digests = [digestCanonicalJson(credit)];
  const modulePath = path.join(rootPath, 'scripts', 'lib', 'source-credit-revisions.mjs');
  const source = readFileSync(modulePath, 'utf8');
  assert.ok(source.includes('export const REVIEWED_CREDIT_DIGESTS = Object.freeze([]);'));
  writeFileSync(modulePath, source.replace(
    'export const REVIEWED_CREDIT_DIGESTS = Object.freeze([]);',
    `export const REVIEWED_CREDIT_DIGESTS = Object.freeze(${JSON.stringify(digests)});`,
  ));
  writeFileSync(path.join(rootPath, 'scripts', 'data', 'source-credit-revisions.json'),
    JSON.stringify({ schemaVersion: 1, entries: [credit] }));
  writeFileSync(path.join(rootPath, 'scripts', 'data', 'source-credit-revisions.lock.json'),
    JSON.stringify({ schemaVersion: 1, digests }));
  return credit;
}

function writeRefusedCacheRecord(cache, id, overrides = {}) {
  const url = `https://marvel.emreparker.com/v1/issues/${id}`;
  const urlSha256 = createHash('sha256').update(url, 'utf8').digest('hex');
  writeFileSync(path.join(cache, `${urlSha256}.json`), JSON.stringify({
    url,
    urlSha256,
    status: 404,
    fetchedAt: '2026-09-29T04:45:23.306Z',
    error: `404 ${url}`,
    ...overrides,
  }));
}

function writeCatalogGapFixture(rootPath) {
  writeFixture(rootPath);
  setFixtureCoverIssue(rootPath, 1);
  const data = path.join(rootPath, 'src', 'data');
  writeFileSync(path.join(data, 'atomic_order.json'), `${JSON.stringify({
    id: 'atomic-order',
    name: 'Atomic Order',
    description: 'A fixture reading order.',
    source: 'https://example.test/atomic-order',
    sourceOrigin: 'Fixture source',
    sourceLicense: null,
    generatedAt: '2026-08-27T00:00:00.000Z',
    apiBase: 'https://example.test/v1',
    count: 3,
    collections: 0,
    placeholders: 1,
    unresolved: [],
    items: [
      {
        issueId: 1,
        title: 'Atomic Order #1',
        number: '1',
        url: 'https://www.marvel.com/comics/issue/1/atomic_order_1',
        seriesId: 1,
        seriesName: 'Atomic Order',
        onSale: '2026-01-01T00:00:00+0000',
        mu: null,
        digitalId: 101,
        cover: { path: 'https://example.test/cover', ext: 'jpg' },
        description: null,
        pageCount: 20,
        creators: [],
      },
      {
        issueId: 2,
        title: 'Atomic Order #2',
        number: '2',
        url: 'https://www.marvel.com/comics/issue/2/atomic_order_2',
        seriesId: null,
        seriesName: null,
        onSale: null,
        mu: null,
        digitalId: null,
        cover: null,
        description: null,
        pageCount: null,
        creators: [],
      },
      {
        issueId: -3,
        title: 'Atomic Order #3',
        number: '3',
        url: null,
        seriesId: null,
        seriesName: null,
        onSale: null,
        mu: null,
        digitalId: null,
        cover: null,
        description: null,
        pageCount: null,
        creators: [],
        placeholder: true,
      },
    ],
  }, null, 2)}\n`);
}

function cachedAtomicIssue(id = 1) {
  return {
    id,
    title: 'Atomic Order #1',
    issueNumber: '1',
    detailUrl: 'https://www.marvel.com/comics/issue/1/atomic_order_1',
    seriesId: 1,
    seriesName: 'Atomic Order',
    onSaleDate: '2026-01-01T00:00:00+0000',
    unlimitedDate: null,
    digitalId: 101,
    pageCount: 20,
    creators: [],
    cover: { path: 'http://example.test/cover', extension: 'jpg' },
  };
}

function setFixtureCoverIssue(rootPath, coverIssueId) {
  const manifest = path.join(rootPath, 'src', 'data', 'curated-lists.json');
  const data = JSON.parse(readFileSync(manifest, 'utf8'));
  data.lists[0].coverIssueId = coverIssueId;
  writeFileSync(manifest, `${JSON.stringify(data, null, 2)}\n`);
}

function writePartitionFixture(rootPath) {
  const hook = writeFixture(rootPath);
  const data = path.join(rootPath, 'src', 'data');
  const orders = path.join(data, 'orders');
  const scriptData = path.join(rootPath, 'scripts', 'data');
  const items = [1, 2, 3].map((issueId) => ({
    issueId,
    title: `Atomic Parent #${issueId}`,
    number: String(issueId),
    url: `https://www.marvel.com/comics/issue/${issueId}/atomic_parent_${issueId}`,
    seriesId: 10,
    seriesName: 'Atomic Parent (2000 - 2001)',
    onSale: issueId === 3 ? '2001-01-01T00:00:00+0000' : '2000-01-01T00:00:00+0000',
    mu: null,
    digitalId: 100 + issueId,
    cover: { path: `https://example.test/cover-${issueId}`, ext: 'jpg' },
    description: null,
    pageCount: 0,
    creators: [],
    collectedIn: 'Group',
  }));
  const chapters = [
    {
      id: 'atomic-parent-01',
      name: 'First part',
      sourceStart: 1,
      sourceCount: 1,
      ownerBulletCount: 1,
      issueCount: 2,
      timelineYear: 2000,
      issueIdsSha256: digestJson([1, 2]),
    },
    {
      id: 'atomic-parent-02',
      name: 'Second part',
      sourceStart: 2,
      sourceCount: 1,
      ownerBulletCount: 1,
      issueCount: 1,
      timelineYear: 2001,
      issueIdsSha256: digestJson([3]),
    },
  ];
  const descriptionEntries = chapters.map((chapter, index) => ({
    id: chapter.id,
    sourceHeading: index === 0 ? 'First part' : 'Second part',
    description: index === 0 ? 'The first fixture chapter.' : 'The second fixture chapter.',
  }));
  const ledger = {
    schemaVersion: 1,
    parentId: 'atomic-parent',
    ownerIssue: 'https://example.test/issues/1',
    ownerAttachmentSha256: '1'.repeat(64),
    sourcePositions: 2,
    sourceVectorSha256: digestJson(['First row', 'Second row']),
    sourceGroups: [{
      name: 'Group', sourceStart: 1, sourceCount: 2, issueCount: 3,
    }],
    chapterCount: 2,
    issueCount: 3,
    issueIdsSha256: digestJson([1, 2, 3]),
    ownerBulletCount: 2,
    chapterContractSha256: digestJson(chapters.map((chapter) => ({
      id: chapter.id,
      name: chapter.name,
      sourceStart: chapter.sourceStart,
      sourceCount: chapter.sourceCount,
      ownerBulletCount: chapter.ownerBulletCount,
      issueCount: chapter.issueCount,
      timelineYear: chapter.timelineYear,
      issueIdDigest: chapter.issueIdsSha256,
    }))),
    chapterNamesSha256: digestJson(chapters.map((chapter) => chapter.name)),
    overlapFile: 'atomic-parent-overlaps.json',
    path: {
      id: 'atomic-parent',
      name: 'Atomic Parent',
      description: 'The two parts in source order.',
      sourceOrigin: 'Fixture',
      stepsSha256: digestJson(chapters.map((chapter) => chapter.id)),
    },
    corrections: [],
    chapters,
    descriptionCopy: {
      ownerAttachmentSha256: '2'.repeat(64),
      entriesSha256: digestJson(descriptionEntries),
      entries: descriptionEntries,
    },
  };
  const parent = {
    id: 'atomic-parent',
    name: 'Atomic Parent',
    description: 'A partition parent fixture.',
    source: null,
    sourceOrigin: 'Fixture source',
    sourceLicense: null,
    generatedAt: '2026-01-01T00:00:00.000Z',
    apiBase: 'https://example.test/v1',
    count: 3,
    collections: 1,
    placeholders: 0,
    unresolved: [],
    items,
  };
  const peer = {
    ...parent,
    id: 'peer',
    name: 'Peer',
    description: 'A peer fixture.',
    count: 1,
    collections: 0,
    items: [{ ...items[0], collectedIn: undefined }],
  };
  const manifest = {
    lists: [
      {
        id: 'atomic-parent',
        name: 'Atomic Parent',
        description: 'A partition parent fixture.',
        type: 'event',
        depth: 'complete',
        beginner: false,
        group: null,
        groupName: null,
        variant: null,
        sourceFile: 'atomic-parent.md',
        partitionFile: 'atomic-parent-parts.json',
        catalog: false,
        sourceOrigin: 'Fixture source',
        sourceLicense: null,
        out: 'atomic_parent.json',
        characters: ['Atomic Parent'],
        keywords: [],
        expect: 3,
        timeline: 2000,
        coverIssueId: 1,
      },
      {
        id: 'peer',
        name: 'Peer',
        description: 'A peer fixture.',
        type: 'event',
        depth: 'complete',
        beginner: false,
        group: null,
        groupName: null,
        variant: null,
        sourceFile: 'peer.md',
        sourceOrigin: 'Fixture source',
        sourceLicense: null,
        out: 'peer.json',
        characters: ['Peer'],
        keywords: [],
        expect: 1,
        timeline: 2000,
        coverIssueId: 1,
      },
    ],
  };
  writeFileSync(path.join(data, 'curated-lists.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(path.join(orders, 'atomic-parent.md'), [
    '## Group',
    '> First row',
    '- [ ] [Atomic Parent #1](https://www.marvel.com/comics/issue/1/atomic_parent_1)',
    '- [ ] [Atomic Parent #2](https://www.marvel.com/comics/issue/2/atomic_parent_2)',
    '> Second row',
    '- [ ] [Atomic Parent #3](https://www.marvel.com/comics/issue/3/atomic_parent_3)',
  ].join('\n'));
  writeFileSync(path.join(orders, 'peer.md'), '- [ ] [Atomic Parent #1](https://www.marvel.com/comics/issue/1/atomic_parent_1)\n');
  writeFileSync(path.join(data, 'atomic_parent.json'), `${JSON.stringify(parent, null, 2)}\n`);
  writeFileSync(path.join(data, 'peer.json'), `${JSON.stringify(peer, null, 2)}\n`);
  writeFileSync(path.join(data, 'atomic_parent_01.json'), '{"sentinel":"existing child"}\n');
  writeFileSync(path.join(data, 'atomic_parent_02.json'), '{"sentinel":"existing child"}\n');
  writeFileSync(path.join(scriptData, 'atomic-parent-parts.json'), `${JSON.stringify(ledger, null, 2)}\n`);
  writeFileSync(path.join(scriptData, 'atomic-parent-overlaps.json'), '{"sentinel":"existing overlap"}\n');

  writeFileSync(hook, `globalThis.fetch = async (url) => {
    const id = Number(String(url).match(/issues\\/(\\d+)/)?.[1]);
    return new Response(JSON.stringify({
      id,
      title: 'Atomic Parent #' + id,
      detailUrl: 'https://www.marvel.com/comics/issue/' + id + '/atomic_parent_' + id,
      seriesId: 10,
      seriesName: 'Atomic Parent (2000 - 2001)',
      onSaleDate: id === 3 ? '2001-01-01T00:00:00+0000' : '2000-01-01T00:00:00+0000',
      digitalId: 100 + id,
      cover: { path: 'https://example.test/cover-' + id, extension: 'jpg' },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };\n`);
  return { hook, ledger };
}

test('an invalid configured cover leaves both final vendor outputs unchanged', (t) => {
  const fixture = mkdtempSync(path.join(os.tmpdir(), 'mrt-vendor-atomic-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  const hook = writeFixture(fixture);
  const output = spawnSync(process.execPath, ['--import', pathToFileURL(hook).href, 'scripts/vendor-orders.mjs', '--only=atomic-order'], {
    cwd: fixture,
    encoding: 'utf8',
  });

  assert.notEqual(output.status, 0);
  assert.match(output.stderr, /coverIssueId 2 is not an issue in this order/);
  assert.equal(readFileSync(path.join(fixture, 'src', 'data', 'atomic_order.json'), 'utf8'), '{"sentinel":"existing payload"}\n');
  assert.equal(readFileSync(path.join(fixture, 'src', 'data', 'catalog.json'), 'utf8'), '{"sentinel":"existing catalog"}\n');
});

test('cache-only metadata vendoring makes zero fetches and writes hydrated output', (t) => {
  const fixture = mkdtempSync(path.join(os.tmpdir(), 'mrt-vendor-cache-only-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  writeFixture(fixture);
  setFixtureCoverIssue(fixture, 1);
  const cache = writeMetadataCache(fixture, { 1: cachedAtomicIssue() });
  const fetchCount = path.join(fixture, 'fetch-count.txt');
  writeFileSync(fetchCount, '0');
  const hook = path.join(fixture, 'zero-fetch-hook.mjs');
  writeFileSync(hook, `import { writeFileSync } from 'node:fs';
globalThis.fetch = async () => {
  writeFileSync(process.env.MRT_FETCH_COUNT, '1');
  throw new Error('cache-only mode must not fetch');
};
`);

  const output = spawnSync(
    process.execPath,
    ['--import', pathToFileURL(hook).href, 'scripts/vendor-orders.mjs', '--only=atomic-order', `--metadata-cache=${cache}`],
    {
      cwd: fixture,
      encoding: 'utf8',
      env: { ...process.env, MRT_FETCH_COUNT: fetchCount },
    },
  );

  assert.equal(output.status, 0, output.stderr);
  assert.equal(readFileSync(fetchCount, 'utf8'), '0');
  const payload = JSON.parse(readFileSync(path.join(fixture, 'src', 'data', 'atomic_order.json'), 'utf8'));
  assert.equal(payload.items[0].issueId, 1);
  assert.equal(payload.items[0].digitalId, 101);
});

test('a reviewed list-specific print date replaces only its matching provider date', (t) => {
  const fixture = mkdtempSync(path.join(os.tmpdir(), 'mrt-vendor-print-date-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  writeFixture(fixture);
  setFixtureCoverIssue(fixture, 1);
  const cache = writeMetadataCache(fixture, { 1: cachedAtomicIssue() });
  const ledgerPath = path.join(fixture, 'scripts', 'data', 'curated-source-ledgers', 'atomic-order.json');
  const correction = {
    issueId: 1,
    providerDate: '2026-01-01',
    correctedDate: '2026-01-07',
    wikiUrl: 'https://example.test/wiki?oldid=123',
    independentSource: 'https://example.test/first-print',
  };
  const unsigned = { id: 'atomic-order', source: { dateCorrections: [correction] } };
  writeFileSync(ledgerPath, JSON.stringify({ ...unsigned, ledgerDigest: digestCanonicalJson(unsigned) }));
  const run = (id = 'atomic-order') => spawnSync(process.execPath,
    ['scripts/vendor-orders.mjs', `--only=${id}`, `--metadata-cache=${cache}`],
    { cwd: fixture, encoding: 'utf8' });

  const result = run();
  assert.equal(result.status, 0, result.stderr);
  const payloadPath = path.join(fixture, 'src', 'data', 'atomic_order.json');
  const payload = JSON.parse(readFileSync(payloadPath, 'utf8'));
  assert.equal(payload.items[0].onSale, '2026-01-07T00:00:00+0000');

  const changedProvider = cachedAtomicIssue();
  changedProvider.onSaleDate = '2026-01-02T00:00:00+0000';
  writeMetadataCache(fixture, { 1: changedProvider });
  const changed = run();
  assert.notEqual(changed.status, 0, 'An unexpected new provider date requires review');
  assert.match(changed.stderr, /provider date/i);
  assert.equal(JSON.parse(readFileSync(payloadPath, 'utf8')).items[0].onSale, '2026-01-07T00:00:00+0000');

  writeMetadataCache(fixture, { 1: cachedAtomicIssue() });
  const manifestPath = path.join(fixture, 'src', 'data', 'curated-lists.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  manifest.lists[0].id = 'other-order';
  writeFileSync(manifestPath, JSON.stringify(manifest));
  const other = run('other-order');
  assert.equal(other.status, 0, other.stderr);
  assert.equal(JSON.parse(readFileSync(payloadPath, 'utf8')).items[0].onSale, '2026-01-01T00:00:00+0000');

  manifest.lists[0].id = 'atomic-order';
  writeFileSync(manifestPath, JSON.stringify(manifest));
  correction.correctedDate = '2026-01-08';
  writeFileSync(ledgerPath, JSON.stringify({ ...unsigned, ledgerDigest: 'stale' }));
  const stale = run();
  assert.notEqual(stale.status, 0);
  assert.match(stale.stderr, /invalid date correction ledger/i);
});

test('gap-tolerant CBH authoring vendors only exact issues without placeholders', (t) => {
  const fixture = mkdtempSync(path.join(os.tmpdir(), 'mrt-vendor-cbh-gap-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  writeFixture(fixture);
  const data = path.join(fixture, 'src', 'data');
  const manifestPath = path.join(data, 'curated-lists.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const entry = manifest.lists[0];
  entry.depth = 'partial';
  entry.coverIssueId = 1;
  entry.sourceOrigin = "Compiled for this project from Comic Book Herald's guide";
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  const mapping = {
    id: entry.id,
    reviewStatus: 'approved',
    packetReview: 'fixture review',
    sourceUrl: entry.sourcePage,
    approvedManifest: entry,
    sourceOccurrenceCount: 2,
    rows: [{
      sourcePosition: 1,
      resolutionStatus: 'exact',
      selectedIssueId: 1,
      resolvedIssueTitle: 'Atomic Order #1',
      issueNumber: '1',
      marvelIssueUrl: 'https://www.marvel.com/comics/issue/1/atomic_order_1',
    }],
    sourceGaps: [{
      sourcePosition: 2,
      sourceIssueReference: 'Missing Atomic Order #2',
      sourceRangeReference: null,
    }],
  };
  writeFileSync(path.join(data, 'orders', entry.sourceFile), buildMarkdown(mapping));
  const cache = writeMetadataCache(fixture, { 1: cachedAtomicIssue() });
  const output = spawnSync(process.execPath,
    ['scripts/vendor-orders.mjs', '--only=atomic-order', `--metadata-cache=${cache}`],
    { cwd: fixture, encoding: 'utf8' });

  assert.equal(output.status, 0, `${output.stdout}\n${output.stderr}`);
  const payload = JSON.parse(readFileSync(path.join(data, 'atomic_order.json'), 'utf8'));
  assert.equal(payload.count, 1);
  assert.deepEqual(payload.items.map((item) => item.issueId), [1]);
  assert.equal(payload.placeholders, 0);
  assert.deepEqual(payload.unresolved, []);
  assert.equal(mapping.sourceGaps[0].sourcePosition, 2);
});

test('reading-block vendoring preserves headings without claiming collected editions and leaves defaults unchanged', (t) => {
  const fixture = mkdtempSync(path.join(os.tmpdir(), 'mrt-vendor-reading-blocks-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  writeFixture(fixture);
  setFixtureCoverIssue(fixture, 1);
  const data = path.join(fixture, 'src', 'data');
  const manifestPath = path.join(data, 'curated-lists.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  writeFileSync(path.join(data, 'orders', 'atomic-order.md'),
    '## Earlier setup\n\n- [ ] [Atomic Order #1](https://www.marvel.com/comics/issue/1/atomic_order_1)\n');
  const cache = writeMetadataCache(fixture, { 1: cachedAtomicIssue() });
  for (const readingBlocks of [true, false]) {
    if (readingBlocks) manifest.lists[0].sectionKind = 'reading-blocks';
    else delete manifest.lists[0].sectionKind;
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    const result = spawnSync(process.execPath,
      ['scripts/vendor-orders.mjs', '--only=atomic-order', `--metadata-cache=${cache}`],
      { cwd: fixture, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const payload = JSON.parse(readFileSync(path.join(data, 'atomic_order.json'), 'utf8'));
    const catalog = JSON.parse(readFileSync(path.join(data, 'catalog.json'), 'utf8'));
    assert.equal(payload.items[0].collectedIn, 'Earlier setup');
    assert.equal(payload.collections, readingBlocks ? 0 : 1);
    assert.equal(catalog.lists[0].collections, payload.collections);
    assert.equal(payload.sectionKind, readingBlocks ? 'reading-blocks' : undefined);
  }
});

test('invalid cache-only metadata leaves final vendor outputs unchanged', (t) => {
  const fixture = mkdtempSync(path.join(os.tmpdir(), 'mrt-vendor-cache-atomic-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  writeFixture(fixture);
  const cache = writeMetadataCache(fixture, { 1: cachedAtomicIssue(2) });

  const output = spawnSync(
    process.execPath,
    ['scripts/vendor-orders.mjs', '--only=atomic-order', `--metadata-cache=${cache}`],
    { cwd: fixture, encoding: 'utf8' },
  );

  assert.notEqual(output.status, 0);
  assert.match(output.stderr, /does not identify that exact issue/);
  assert.equal(readFileSync(path.join(fixture, 'src', 'data', 'atomic_order.json'), 'utf8'), '{"sentinel":"existing payload"}\n');
  assert.equal(readFileSync(path.join(fixture, 'src', 'data', 'catalog.json'), 'utf8'), '{"sentinel":"existing catalog"}\n');
});

test('cache-only vendoring preserves the observed 56327 refusal without fake metadata', (t) => {
  const fixture = mkdtempSync(path.join(os.tmpdir(), 'mrt-vendor-cache-refused-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  writeFixture(fixture);
  setFixtureCoverIssue(fixture, 1);
  const data = path.join(fixture, 'src', 'data');
  const manifestPath = path.join(data, 'curated-lists.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  manifest.lists[0].expect = 2;
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(path.join(data, 'orders', 'atomic-order.md'),
    '- [ ] [Atomic Order #1](https://www.marvel.com/comics/issue/1/atomic_order_1)\n'
    + '- [ ] [West Coast Avengers Annual (1986) #1](https://www.marvel.com/comics/issue/56327/west_coast_avengers_annual_1986_1)\n');
  const cache = writeMetadataCache(fixture, { 1: cachedAtomicIssue() });
  writeRefusedCacheRecord(cache, 56327);
  const hook = path.join(fixture, 'zero-fetch-hook.mjs');
  writeFileSync(hook, "globalThis.fetch = () => { throw new Error('cache-only mode must not fetch'); };\n");

  const output = spawnSync(process.execPath,
    ['--import', pathToFileURL(hook).href, 'scripts/vendor-orders.mjs', '--only=atomic-order', `--metadata-cache=${cache}`],
    { cwd: fixture, encoding: 'utf8' });
  assert.equal(output.status, 0, output.stderr);
  assert.match(output.stderr, /issue 56327: upstream holds no record of it \(404\)/);
  const payload = JSON.parse(readFileSync(path.join(data, 'atomic_order.json'), 'utf8'));
  assert.equal(payload.items.length, 2);
  assert.deepEqual(payload.items.map((item) => item.issueId), [1, 56327]);
  assert.equal(payload.items[1].detailsRefused, true);
  assert.equal(payload.items[1].placeholder, undefined);
  assert.equal(payload.items[1].title, 'West Coast Avengers Annual (1986) #1');
  assert.equal(payload.items[1].seriesId, null);
  assert.equal(payload.items[1].digitalId, null);
  assert.equal(payload.items[1].url,
    'https://www.marvel.com/comics/issue/56327/west_coast_avengers_annual_1986_1');
  assert.equal(payload.items[0].detailsRefused, undefined);
});

test('cache-only rejects transient, corrupt, unbound and missing refusals before writing output', (t) => {
  for (const [label, overrides, expected] of [
    ['transient', { status: 503, error: '503 service unavailable' }, /not a successful JSON response or settled 404/],
    ['corrupt', { body: { id: 1 } }, /404 must have no metadata body/],
    ['transport', { error: 'socket timeout' }, /not a recorded 404 for its request URL/],
    ['unbound', { urlSha256: '0'.repeat(64) }, /does not match its request URL/],
    ['missing', {}, /could not be read/],
  ]) {
    const fixture = mkdtempSync(path.join(os.tmpdir(), `mrt-vendor-cache-${label}-`));
    t.after(() => rmSync(fixture, { recursive: true, force: true }));
    writeFixture(fixture);
    setFixtureCoverIssue(fixture, 1);
    const cache = path.join(fixture, 'metadata-cache');
    mkdirSync(cache);
    if (label !== 'missing') writeRefusedCacheRecord(cache, 1, overrides);
    const output = spawnSync(process.execPath,
      ['scripts/vendor-orders.mjs', '--only=atomic-order', `--metadata-cache=${cache}`],
      { cwd: fixture, encoding: 'utf8' });
    assert.notEqual(output.status, 0, `${label} cache unexpectedly succeeded`);
    assert.match(output.stderr, expected);
    assert.equal(readFileSync(path.join(fixture, 'src', 'data', 'atomic_order.json'), 'utf8'),
      '{"sentinel":"existing payload"}\n');
    assert.equal(readFileSync(path.join(fixture, 'src', 'data', 'catalog.json'), 'utf8'),
      '{"sentinel":"existing catalog"}\n');
  }
});

test('a later vendor commit rename restores every final output', async (t) => {
  const fixture = mkdtempSync(path.join(os.tmpdir(), 'mrt-vendor-commit-recovery-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  const sentinels = new Map([
    ['first.json', Buffer.from([0, 1, 2, 3])],
    ['second.json', Buffer.from([4, 5, 6, 7])],
    ['third.json', Buffer.from([8, 9, 10, 11])],
  ]);
  for (const [name, content] of sentinels) writeFileSync(path.join(fixture, name), content);

  let commitRenames = 0;
  await assert.rejects(
    writeOutputsAtomically(
      [...sentinels.keys()].map((name) => ({
        path: path.join(fixture, name),
        content: `replacement for ${name}`,
      })),
      {
        replaceFile: async (source, destination) => {
          commitRenames += 1;
          if (commitRenames === 3) throw new Error('forced later commit-phase rename failure');
          renameSync(source, destination);
        },
      },
    ),
    /forced later commit-phase rename failure/,
  );

  assert.equal(commitRenames, 3);
  for (const [name, content] of sentinels) {
    assert.deepEqual(readFileSync(path.join(fixture, name)), content);
  }
  assert.deepEqual(
    readdirSync(fixture).filter((name) => /\.(?:tmp|backup)-/.test(name)),
    [],
  );
});

test('a revised batch reports incomplete recovery and preserves its backups', async (t) => {
  const fixture = mkdtempSync(path.join(os.tmpdir(), 'mrt-vendor-recovery-failure-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  const files = ['first.json', 'second.json', 'catalog.json'].map((name) => path.join(fixture, name));
  for (const file of files) writeFileSync(file, 'original');
  let count = 0;
  await assert.rejects(writeOutputsAtomically(files.map((file) => ({ path: file, content: 'revised' })), {
    replaceFile: async (source, destination) => {
      if (++count === 3) throw new Error('forced commit failure');
      renameSync(source, destination);
    },
    restoreFile: async () => { throw new Error('forced recovery failure'); },
  }), /recovery was incomplete/);
  assert.equal(readdirSync(fixture).filter((name) => name.includes('.backup-')).length, 3);
});

test('a revised batch reports cleanup failure as a committed result', async (t) => {
  const fixture = mkdtempSync(path.join(os.tmpdir(), 'mrt-vendor-cleanup-failure-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  const files = ['first.json', 'second.json', 'catalog.json'].map((name) => path.join(fixture, name));
  for (const file of files) writeFileSync(file, 'original');
  await assert.rejects(writeOutputsAtomically(files.map((file) => ({ path: file, content: 'revised' })), {
    cleanup: async () => [new Error('forced cleanup failure')],
  }), /commit succeeded but temporary cleanup failed/);
  for (const file of files) assert.equal(readFileSync(file, 'utf8'), 'revised');
});

test('catalog-only applies revised credit atomically and is byte-stable', (t) => {
  const fixture = mkdtempSync(path.join(os.tmpdir(), 'mrt-vendor-credit-catalog-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  writeCatalogGapFixture(fixture);
  const credit = addFixtureCredit(fixture);
  const data = path.join(fixture, 'src', 'data');
  const before = JSON.parse(readFileSync(path.join(data, credit.file), 'utf8'));
  const run = () => spawnSync(process.execPath, ['scripts/vendor-orders.mjs', '--catalog-only'], {
    cwd: fixture, encoding: 'utf8',
  });
  const first = run();
  assert.equal(first.status, 0, first.stderr);
  const files = [credit.file, 'catalog.json', 'rated-guide-index.json'];
  const bytes = files.map((file) => readFileSync(path.join(data, file)));
  const revised = JSON.parse(bytes[0]);
  const card = JSON.parse(bytes[1]).lists.find(({ id }) => id === credit.id);
  assert.deepEqual(revised.items, before.items);
  assert.equal(revised.generatedAt, before.generatedAt);
  for (const value of [revised, card]) {
    assert.equal(value.source, credit.after.source);
    assert.equal(value.sourceSection, credit.after.section);
    assert.equal(value.sourceOrigin, credit.sourceOrigin);
  }
  const second = run();
  assert.equal(second.status, 0, second.stderr);
  files.forEach((file, index) => assert.deepEqual(readFileSync(path.join(data, file)), bytes[index]));
  writeFileSync(path.join(data, 'rated-guide-index.json'), '{invalid');
  const repair = run();
  assert.equal(repair.status, 0, repair.stderr);
  assert.match(repair.stderr, /Replacing invalid derived output/);
  assert.deepEqual(readFileSync(path.join(data, 'rated-guide-index.json')), bytes[2]);
  const bad = JSON.parse(bytes[0]);
  bad.sourceSection = null;
  writeFileSync(path.join(data, credit.file), JSON.stringify(bad));
  const invalidBytes = files.map((file) => readFileSync(path.join(data, file)));
  const invalid = run();
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /published section/);
  files.forEach((file, index) => assert.deepEqual(readFileSync(path.join(data, file)), invalidBytes[index]));
});

test('selected metadata-cache vendoring applies a reviewed credit without fetching', (t) => {
  const fixture = mkdtempSync(path.join(os.tmpdir(), 'mrt-vendor-credit-cache-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  writeFixture(fixture);
  setFixtureCoverIssue(fixture, 1);
  const credit = addFixtureCredit(fixture);
  const cache = writeMetadataCache(fixture, { 1: cachedAtomicIssue() });
  const hook = path.join(fixture, 'no-fetch.mjs');
  writeFileSync(hook, "globalThis.fetch = () => { throw new Error('unexpected network request'); };\n");
  const result = spawnSync(process.execPath,
    ['--import', pathToFileURL(hook).href, 'scripts/vendor-orders.mjs', '--only=atomic-order', `--metadata-cache=${cache}`],
    { cwd: fixture, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const data = path.join(fixture, 'src', 'data');
  for (const value of [
    JSON.parse(readFileSync(path.join(data, credit.file), 'utf8')),
    JSON.parse(readFileSync(path.join(data, 'catalog.json'), 'utf8')).lists[0],
  ]) {
    assert.equal(value.source, credit.after.source);
    assert.equal(value.sourceSection, credit.after.section);
  }
});

test('vendoring preserves separately linked sources and the reading note in the catalog', (t) => {
  const fixture = mkdtempSync(path.join(os.tmpdir(), 'mrt-vendor-source-credits-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  writeFixture(fixture);
  setFixtureCoverIssue(fixture, 1);
  const data = path.join(fixture, 'src', 'data');
  const manifestPath = path.join(data, 'curated-lists.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const { sourcePage } = manifest.lists[0];
  const sourceCredits = [
    { name: 'Primary source', url: sourcePage },
    { name: 'Supporting index', url: 'https://example.test/supporting-index' },
  ];
  const readingNote = 'These comics include separate backup stories.';
  Object.assign(manifest.lists[0], { sourceCredits, readingNote });
  writeFileSync(manifestPath, JSON.stringify(manifest));
  const cache = writeMetadataCache(fixture, { 1: cachedAtomicIssue() });
  const result = spawnSync(process.execPath,
    ['scripts/vendor-orders.mjs', '--only=atomic-order', `--metadata-cache=${cache}`],
    { cwd: fixture, encoding: 'utf8' });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  const entry = JSON.parse(readFileSync(path.join(data, 'catalog.json'), 'utf8')).lists[0];
  assert.equal(entry.source, sourcePage);
  assert.deepEqual(entry.sourceCredits, sourceCredits);
  assert.equal(entry.readingNote, readingNote);
});

test('a skipped order receives its reviewed credit during a different selected build', (t) => {
  const fixture = mkdtempSync(path.join(os.tmpdir(), 'mrt-vendor-credit-skipped-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  writeCatalogGapFixture(fixture);
  const credit = addFixtureCredit(fixture);
  const data = path.join(fixture, 'src', 'data');
  const manifestPath = path.join(data, 'curated-lists.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  manifest.lists.push({
    ...manifest.lists[0],
    id: 'selected-peer', name: 'Selected Peer', sourceFile: 'selected-peer.md',
    sourcePage: 'https://example.test/selected-peer', out: 'selected_peer.json', coverIssueId: 1,
  });
  writeFileSync(manifestPath, JSON.stringify(manifest));
  writeFileSync(path.join(data, 'orders', 'selected-peer.md'),
    '- [ ] [Atomic Order #1](https://www.marvel.com/comics/issue/1/atomic_order_1)\n');
  const cache = writeMetadataCache(fixture, { 1: cachedAtomicIssue() });
  const result = spawnSync(process.execPath,
    ['scripts/vendor-orders.mjs', '--only=selected-peer', `--metadata-cache=${cache}`],
    { cwd: fixture, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const payload = JSON.parse(readFileSync(path.join(data, credit.file), 'utf8'));
  const card = JSON.parse(readFileSync(path.join(data, 'catalog.json'), 'utf8')).lists
    .find(({ id }) => id === credit.id);
  assert.equal(payload.source, credit.after.source);
  assert.equal(payload.sourceSection, credit.after.section);
  assert.equal(card.source, credit.after.source);
  assert.equal(card.sourceSection, credit.after.section);
});

test('catalog-only expands a noncatalog parent into ordinary children, a path, and overlaps', (t) => {
  const fixture = mkdtempSync(path.join(os.tmpdir(), 'mrt-vendor-partition-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  writePartitionFixture(fixture);
  const output = spawnSync(process.execPath, ['scripts/vendor-orders.mjs', '--catalog-only'], {
    cwd: fixture,
    encoding: 'utf8',
  });

  assert.equal(output.status, 0, output.stderr);

  const data = path.join(fixture, 'src', 'data');
  const catalog = JSON.parse(readFileSync(path.join(data, 'catalog.json'), 'utf8'));
  assert.deepEqual(catalog.lists.map((entry) => entry.id), ['atomic-parent-01', 'atomic-parent-02', 'peer']);
  assert.equal(catalog.lists.some((entry) => entry.id === 'atomic-parent'), false);
  assert.deepEqual(catalog.paths.map((entry) => entry.steps), [['atomic-parent-01', 'atomic-parent-02']]);
  const first = JSON.parse(readFileSync(path.join(data, 'atomic_parent_01.json'), 'utf8'));
  assert.equal(first.collections, 0);
  assert.equal(first.description, 'The first fixture chapter.');
  assert.deepEqual(first.items.map((item) => item.issueId), [1, 2]);
  assert.ok(first.items.every((item) => !Object.hasOwn(item, 'collectedIn')));
  const overlap = JSON.parse(readFileSync(
    path.join(fixture, 'scripts', 'data', 'atomic-parent-overlaps.json'),
    'utf8',
  ));
  assert.deepEqual(
    [overlap.pairCount, overlap.chapterCountWithOverlap, overlap.existingListCount],
    [1, 1, 1],
  );
  // Partition children are indexed from the payloads written in this same batch, so every
  // child membership is present and the replaced parent is not.
  const index = JSON.parse(readFileSync(path.join(data, 'rated-guide-index.json'), 'utf8'));
  assert.deepEqual(index.guides.map(([id]) => id), ['atomic-parent-01', 'atomic-parent-02', 'peer']);
  const issueOne = index.issueGuides.find(([id]) => id === 1);
  assert.ok(issueOne?.[1].includes(0), 'issue 1 is associated with the first child');
});

test('catalog-only credits a picked list and refuses a pick the catalog does not have', (t) => {
  const page = {
    site: 'Fixture site', title: 'Fixture best of', url: 'https://example.test/best', retrieved: '2026-12-03',
  };
  const run = (lists) => {
    const fixture = mkdtempSync(path.join(os.tmpdir(), 'mrt-vendor-critic-picks-'));
    t.after(() => rmSync(fixture, { recursive: true, force: true }));
    writePartitionFixture(fixture);
    writeFileSync(path.join(fixture, 'scripts', 'data', 'critic-picks.json'),
      JSON.stringify({ pages: { best: page }, lists }));
    const output = spawnSync(process.execPath, ['scripts/vendor-orders.mjs', '--catalog-only'], {
      cwd: fixture, encoding: 'utf8',
    });
    return { output, catalogPath: path.join(fixture, 'src', 'data', 'catalog.json') };
  };

  const credited = run({ peer: ['best'] });
  assert.equal(credited.output.status, 0, credited.output.stderr);
  const lists = JSON.parse(readFileSync(credited.catalogPath, 'utf8')).lists;
  assert.deepEqual(lists.find((entry) => entry.id === 'peer').recommendedBy,
    [{ site: page.site, title: page.title, url: page.url }]);
  assert.ok(lists.filter((entry) => entry.id !== 'peer').every((entry) => !Object.hasOwn(entry, 'recommendedBy')));

  const refused = run({ 'retired-list': ['best'] });
  assert.notEqual(refused.output.status, 0);
  assert.match(refused.output.stderr, /critic picks name lists the catalog does not have: retired-list/);
});

test('the committed Character guide index matches the committed catalog and guides', async () => {
  const { buildRatedGuideIndex, serializeRatedGuideIndex } = await import('../src/js/lib/ratedComics.js');
  const data = path.join(root, 'src', 'data');
  const catalog = JSON.parse(readFileSync(path.join(data, 'catalog.json'), 'utf8')).lists;
  const payloads = new Map(catalog.map((entry) => [
    entry.id,
    JSON.parse(readFileSync(path.join(data, entry.file), 'utf8')),
  ]));
  const committed = readFileSync(path.join(data, 'rated-guide-index.json'), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(serializeRatedGuideIndex(buildRatedGuideIndex(catalog, payloads)), committed);
});

test('catalog-only carries both gap counts and is byte-stable on a second run', (t) => {
  const fixture = mkdtempSync(path.join(os.tmpdir(), 'mrt-vendor-catalog-gaps-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  writeCatalogGapFixture(fixture);

  const first = spawnSync(process.execPath, ['scripts/vendor-orders.mjs', '--catalog-only'], {
    cwd: fixture,
    encoding: 'utf8',
  });
  assert.equal(first.status, 0, first.stderr);
  const firstBytes = readFileSync(path.join(fixture, 'src', 'data', 'catalog.json'), 'utf8');
  const firstIndex = readFileSync(path.join(fixture, 'src', 'data', 'rated-guide-index.json'), 'utf8');
  const catalog = JSON.parse(firstBytes);
  assert.equal(catalog.generatedAt, '2026-08-27T00:00:00.000Z');
  assert.deepEqual(
    {
      placeholderCount: catalog.lists[0].placeholderCount,
      emptyRecordCount: catalog.lists[0].emptyRecordCount,
    },
    { placeholderCount: 1, emptyRecordCount: 1 },
  );

  const second = spawnSync(process.execPath, ['scripts/vendor-orders.mjs', '--catalog-only'], {
    cwd: fixture,
    encoding: 'utf8',
  });
  assert.equal(second.status, 0, second.stderr);
  assert.equal(
    readFileSync(path.join(fixture, 'src', 'data', 'catalog.json'), 'utf8'),
    firstBytes,
  );
  assert.equal(
    readFileSync(path.join(fixture, 'src', 'data', 'rated-guide-index.json'), 'utf8'),
    firstIndex,
  );
});

test('catalog-only propagates Universe relationships without rewriting issue payloads', (t) => {
  const fixture = mkdtempSync(path.join(os.tmpdir(), 'mrt-vendor-universes-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  writeCatalogGapFixture(fixture);
  const data = path.join(fixture, 'src', 'data');
  const manifestPath = path.join(data, 'curated-lists.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const universeIds = ['marvel-zombies'];
  const universeScopes = {
    'marvel-zombies': { kind: 'related-realities', note: 'Includes stories from other realities.' },
  };
  Object.assign(manifest.lists[0], { universeIds, universeScopes });
  writeFileSync(manifestPath, JSON.stringify(manifest));
  const payloadPath = path.join(data, 'atomic_order.json');
  const before = readFileSync(payloadPath);
  const hook = path.join(fixture, 'no-fetch.mjs');
  writeFileSync(hook, "globalThis.fetch = () => { throw new Error('unexpected network request'); };\n");
  const result = spawnSync(process.execPath, [
    '--import', pathToFileURL(hook).href, 'scripts/vendor-orders.mjs', '--catalog-only',
  ], { cwd: fixture, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const card = JSON.parse(readFileSync(path.join(data, 'catalog.json'), 'utf8')).lists[0];
  assert.deepEqual(card.universeIds, universeIds);
  assert.deepEqual(card.universeScopes, universeScopes);
  assert.deepEqual(readFileSync(payloadPath), before);
});

test('a generated child id is a valid --only target for its complete family', (t) => {
  const fixture = mkdtempSync(path.join(os.tmpdir(), 'mrt-vendor-partition-only-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  const { hook } = writePartitionFixture(fixture);
  const output = spawnSync(
    process.execPath,
    ['--import', pathToFileURL(hook).href, 'scripts/vendor-orders.mjs', '--only=atomic-parent-02'],
    { cwd: fixture, encoding: 'utf8' },
  );
  assert.equal(output.status, 0, output.stderr);
  assert.match(output.stdout, /Vendoring 1 of 2 source orders/);
  for (const ordinal of ['01', '02']) {
    const child = JSON.parse(readFileSync(
      path.join(fixture, 'src', 'data', `atomic_parent_${ordinal}.json`),
      'utf8',
    ));
    assert.equal(child.id, `atomic-parent-${ordinal}`);
  }
});

for (const [label, issueIds] of [
  ['nonoverlapping', [4]],
  ['overlapping', [1, 2]],
]) {
  test(`named vendoring with ${label} peer preserves skipped partition bytes and refreshes overlaps`, (t) => {
    const fixture = mkdtempSync(path.join(os.tmpdir(), `mrt-vendor-skipped-${label}-`));
    t.after(() => rmSync(fixture, { recursive: true, force: true }));
    writePartitionFixture(fixture);
    const data = path.join(fixture, 'src', 'data');
    const parentPath = path.join(data, 'atomic_parent.json');
    const parent = JSON.parse(readFileSync(parentPath, 'utf8'));
    const peerPath = path.join(data, 'peer.json');
    const peer = JSON.parse(readFileSync(peerPath, 'utf8'));
    peer.items = [parent.items[0], parent.items[2]];
    peer.count = peer.items.length;
    writeFileSync(peerPath, `${JSON.stringify(peer, null, 2)}\n`);
    const fetchCount = path.join(fixture, 'fetch-count.txt');
    writeFileSync(fetchCount, '0');
    const hook = path.join(fixture, 'zero-fetch-hook.mjs');
    writeFileSync(hook, `import { writeFileSync } from 'node:fs';
globalThis.fetch = () => {
  writeFileSync(process.env.MRT_FETCH_COUNT, '1');
  throw new Error('skipped partition fixtures must not fetch');
};
`);
    const run = (args) => spawnSync(process.execPath, [
      '--import', pathToFileURL(hook).href, 'scripts/vendor-orders.mjs', ...args,
    ], {
      cwd: fixture,
      encoding: 'utf8',
      env: { ...process.env, MRT_FETCH_COUNT: fetchCount },
    });
    const baseline = run(['--catalog-only']);
    assert.equal(baseline.status, 0, baseline.stderr);
    const reportPath = path.join(fixture, 'scripts', 'data', 'atomic-parent-overlaps.json');
    const oldReport = JSON.parse(readFileSync(reportPath, 'utf8'));
    assert.deepEqual(oldReport.pairs, [
      { chapterId: 'atomic-parent-01', existingListId: 'peer', sharedCount: 1, sharedIssueIds: [1] },
      { chapterId: 'atomic-parent-02', existingListId: 'peer', sharedCount: 1, sharedIssueIds: [3] },
    ]);
    const oldCatalog = JSON.parse(readFileSync(path.join(data, 'catalog.json'), 'utf8'));

    const manifestPath = path.join(data, 'curated-lists.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    manifest.lists.push({
      ...manifest.lists[1],
      id: 'new-peer',
      name: 'New peer',
      sourceFile: 'new-peer.md',
      out: 'new_peer.json',
      coverIssueId: issueIds[0],
      expect: issueIds.length,
    });
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    writeFileSync(path.join(data, 'orders', 'new-peer.md'), issueIds.map((id) => (
      `- [ ] [Atomic Parent #${id}](https://www.marvel.com/comics/issue/${id}/atomic_parent_${id})\n`
    )).join(''));
    const cache = writeMetadataCache(fixture, Object.fromEntries(issueIds.map((id) => (
      [id, cachedAtomicIssue(id)]
    ))));

    const skippedFiles = ['atomic_parent.json', 'atomic_parent_01.json', 'atomic_parent_02.json'];
    for (const [index, file] of skippedFiles.entries()) {
      const filePath = path.join(data, file);
      const text = readFileSync(filePath, 'utf8');
      writeFileSync(filePath, index < 2 ? text.replace(/\n/g, '\r\n') : text.trimEnd());
    }
    const before = new Map([...skippedFiles, 'peer.json'].map((file) => (
      [file, readFileSync(path.join(data, file))]
    )));
    const output = run(['--only=new-peer', `--metadata-cache=${cache}`]);
    assert.equal(output.status, 0, output.stderr);
    assert.equal(readFileSync(fetchCount, 'utf8'), '0');
    for (const [file, bytes] of before) {
      assert.deepEqual(readFileSync(path.join(data, file)), bytes, `${file} must remain byte-identical`);
    }
    const payload = JSON.parse(readFileSync(path.join(data, 'new_peer.json'), 'utf8'));
    assert.deepEqual(payload.items.map((item) => item.issueId), issueIds);
    assert.ok(payload.items.every((item) => item.digitalId === 101));
    const catalog = JSON.parse(readFileSync(path.join(data, 'catalog.json'), 'utf8'));
    // Adding a list may only add itself to the lists that wholly contain it; nothing else moves.
    const withoutContains = ({ contains: _contains, ...entry }) => entry;
    assert.deepEqual(catalog.lists.slice(0, -1).map(withoutContains), oldCatalog.lists.map(withoutContains));
    const overlaps = label === 'overlapping';
    assert.deepEqual(catalog.lists.map((entry) => [entry.id, entry.contains ?? []]), [
      ['atomic-parent-01', overlaps ? ['new-peer'] : []],
      ['atomic-parent-02', []],
      ['peer', ['atomic-parent-02']],
      ['new-peer', overlaps ? ['atomic-parent-01'] : []],
    ]);
    assert.deepEqual(catalog.lists.map((entry) => [entry.id, entry.count]), [
      ['atomic-parent-01', 2], ['atomic-parent-02', 1], ['peer', 2], ['new-peer', issueIds.length],
    ]);
    assert.deepEqual(catalog.paths, oldCatalog.paths);
    const index = JSON.parse(readFileSync(path.join(data, 'rated-guide-index.json'), 'utf8'));
    assert.deepEqual(index.guides.map(([id]) => id).sort(),
      ['atomic-parent-01', 'atomic-parent-02', 'new-peer', 'peer']);
    for (const id of [1, 2, 3, ...issueIds]) {
      const memberships = index.issueGuides.find(([issueId]) => issueId === id)?.[1];
      assert.ok(memberships, `issue ${id} must be indexed`);
      assert.deepEqual(memberships.map((ordinal) => index.guides[ordinal][0]).sort(), [
        ...(id <= 2 ? ['atomic-parent-01'] : id === 3 ? ['atomic-parent-02'] : []),
        ...(issueIds.includes(id) ? ['new-peer'] : []),
        ...([1, 3].includes(id) ? ['peer'] : []),
      ]);
    }

    const report = JSON.parse(readFileSync(reportPath, 'utf8'));
    const content = { ...report, generatedAt: oldReport.generatedAt };
    const pairs = [...oldReport.pairs, ...(label === 'overlapping' ? [{
      chapterId: 'atomic-parent-01',
      existingListId: 'new-peer',
      sharedCount: 2,
      sharedIssueIds: [1, 2],
    }] : [])].sort((left, right) => (
      left.chapterId.localeCompare(right.chapterId)
        || left.existingListId.localeCompare(right.existingListId)
    ));
    assert.deepEqual(content, label === 'nonoverlapping' ? oldReport : {
      ...oldReport,
      pairCount: 3,
      existingListCount: 2,
      sharedOccurrenceCount: 4,
      matrixSha256: digestJson(pairs.map((pair) => [
        pair.chapterId, pair.existingListId, pair.sharedCount, pair.sharedIssueIds,
      ])),
      existingLists: [{ id: 'new-peer', sharedCount: 2 }, { id: 'peer', sharedCount: 2 }],
      pairs,
    });
  });
}

test('an invalid partition leaves every generated output unchanged', (t) => {
  const fixture = mkdtempSync(path.join(os.tmpdir(), 'mrt-vendor-partition-atomic-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  const { ledger } = writePartitionFixture(fixture);
  ledger.chapters[1].sourceStart += 1;
  writeFileSync(
    path.join(fixture, 'scripts', 'data', 'atomic-parent-parts.json'),
    `${JSON.stringify(ledger, null, 2)}\n`,
  );
  const output = spawnSync(process.execPath, ['scripts/vendor-orders.mjs', '--catalog-only'], {
    cwd: fixture,
    encoding: 'utf8',
  });
  assert.notEqual(output.status, 0);
  assert.match(output.stderr, /does not continue the source-position vector/);
  for (const file of ['atomic_parent_01.json', 'atomic_parent_02.json']) {
    assert.equal(
      readFileSync(path.join(fixture, 'src', 'data', file), 'utf8'),
      '{"sentinel":"existing child"}\n',
    );
  }
  assert.equal(
    readFileSync(path.join(fixture, 'scripts', 'data', 'atomic-parent-overlaps.json'), 'utf8'),
    '{"sentinel":"existing overlap"}\n',
  );
  assert.equal(
    readFileSync(path.join(fixture, 'src', 'data', 'catalog.json'), 'utf8'),
    '{"sentinel":"existing catalog"}\n',
  );
  assert.deepEqual(
    readdirSync(path.join(fixture, 'src', 'data')).filter((name) => name.startsWith('rated-guide-index')),
    [],
  );
});

test('Amazing Spider-Man resolves the researched provenance rows in source order', () => {
  const dataDir = path.join(root, 'src', 'data');
  const orderId = 'amazing-spider-man-reading-order-modern-marvel-era';
  const exactIds = [61254, 59710, 59712, 59715, 59711, 59714, 47150];
  const source = readFileSync(
    path.join(dataDir, 'orders', `${orderId}.md`),
    'utf8',
  );
  const parsed = parseChecklist(source);
  const payload = JSON.parse(readFileSync(
    path.join(dataDir, 'amazing_spider_man_reading_order_modern_marvel_era.json'),
    'utf8',
  ));
  const manifest = JSON.parse(readFileSync(path.join(dataDir, 'curated-lists.json'), 'utf8'));
  const catalog = JSON.parse(readFileSync(path.join(dataDir, 'catalog.json'), 'utf8'));
  const inventory = JSON.parse(readFileSync(
    path.join(root, 'scripts', 'data', 'cbh-character-inventory.json'),
    'utf8',
  ));
  const sourceIds = new Set(parsed.entries.map((entry) => entry.issueId));
  assert.ok(exactIds.every((issueId) => sourceIds.has(issueId)));
  assert.ok(exactIds.every((issueId) => payload.items.some((item) => item.issueId === issueId)));
  assert.ok(parsed.unresolved.every((row) => ![
    'Spider-Man: The Parker Years',
    'various Super Specials',
    'Original graphic novel',
  ].includes(row.title)));
  assert.deepEqual(
    {
      count: payload.count,
      items: payload.items.length,
      placeholders: payload.placeholders,
      unresolved: payload.unresolved.length,
    },
    { count: 2144, items: 2144, placeholders: 7, unresolved: 7 },
  );

  for (const [issueId, title, url] of [
    [
      59715,
      'Venom Super Special (1995) #1',
      'https://www.marvel.com/comics/issue/59715/venom_super_special_1995_1',
    ],
    [
      59714,
      'Web of Spider-Man Super Special (1995) #1',
      'https://www.marvel.com/comics/issue/59714/web_of_spider-man_super_special_1995_1',
    ],
  ]) {
    const item = payload.items.find((candidate) => candidate.issueId === issueId);
    assert.deepEqual(item, {
      issueId,
      title,
      number: '1',
      url,
      seriesId: null,
      seriesName: null,
      onSale: null,
      mu: null,
      digitalId: null,
      cover: null,
      description: null,
      pageCount: null,
      creators: [],
      detailsRefused: true,
    });
  }

  const manifestEntry = manifest.lists.find((entry) => entry.id === orderId);
  const catalogEntry = catalog.lists.find((entry) => entry.id === orderId);
  assert.equal(manifestEntry.expect, 2144);
  assert.deepEqual(
    {
      count: catalogEntry.count,
      placeholders: catalogEntry.placeholderCount,
      empty: catalogEntry.emptyRecordCount,
    },
    {
      count: 2144,
      placeholders: 7,
      empty: payload.items.filter((item) => item.detailsRefused === true).length,
    },
  );
  assert.match(
    inventory.find((entry) => entry.id === orderId).reason,
    /2,041.+2,034.+90 atomic identities.+three repeats.+five source-semantic.+six provider-unavailability.+one availability-only/i,
  );
});

test('Ant-Man includes researched issues and preserves MAX policy exclusions', () => {
  const dataDir = path.join(root, 'src', 'data');
  const scriptsDataDir = path.join(root, 'scripts', 'data');
  const orderId = 'ant-man-reading-order';
  const source = readFileSync(path.join(dataDir, 'orders', `${orderId}.md`), 'utf8');
  const parsed = parseChecklist(source);
  const payload = JSON.parse(readFileSync(
    path.join(dataDir, 'ant_man_reading_order.json'),
    'utf8',
  ));
  const manifest = JSON.parse(readFileSync(path.join(dataDir, 'curated-lists.json'), 'utf8'));
  const catalog = JSON.parse(readFileSync(path.join(dataDir, 'catalog.json'), 'utf8'));
  const mapping = JSON.parse(readFileSync(
    path.join(scriptsDataDir, 'cbh-mappings', `${orderId}.json`),
    'utf8',
  ));
  const packet = JSON.parse(readFileSync(
    path.join(scriptsDataDir, 'cbh-packets', `${orderId}.json`),
    'utf8',
  ));
  const report = JSON.parse(readFileSync(
    path.join(scriptsDataDir, 'cbh-overlaps', `${orderId}.json`),
    'utf8',
  ));

  const sourceIds = parsed.entries.map((entry) => entry.issueId);
  const payloadIds = payload.items.map((item) => item.issueId);
  const orderedSlice = (ids, first, last) => {
    const start = ids.indexOf(first);
    assert.notEqual(start, -1);
    return ids.slice(start, start + last.length);
  };

  assert.deepEqual(
    orderedSlice(sourceIds, 32680, [32680, 41514, 6951]),
    [32680, 41514, 6951],
  );
  assert.deepEqual(
    orderedSlice(payloadIds, 32680, [32680, 41514, 6951]),
    [32680, 41514, 6951],
  );
  assert.deepEqual(
    orderedSlice(sourceIds, 64166, [64166, 64259, 64285, 64438]),
    [64166, 64259, 64285, 64438],
  );
  assert.deepEqual(
    orderedSlice(payloadIds, 64166, [64166, 64259, 64285, 64438]),
    [64166, 64259, 64285, 64438],
  );

  for (const expected of [
    {
      issueId: 41514,
      title: 'Ant-Man: Season One (Trade Paperback)',
      number: null,
      url: 'https://www.marvel.com/comics/issue/41514',
    },
    {
      issueId: 64259,
      title: 'Secret Empire (2017) #9',
      number: '9',
      url: 'https://www.marvel.com/comics/issue/64259/read',
    },
    {
      issueId: 64285,
      title: 'Secret Empire (2017) #10',
      number: '10',
      url: 'https://www.marvel.com/comics/issue/64285/secret_empire_2017_10',
    },
  ]) {
    const item = payload.items.find((candidate) => candidate.issueId === expected.issueId);
    assert.deepEqual(item, {
      ...expected,
      seriesId: null,
      seriesName: null,
      onSale: null,
      mu: null,
      digitalId: null,
      cover: null,
      description: null,
      pageCount: null,
      creators: [],
      detailsRefused: true,
    });
  }

  const generated = buildMarkdown(mapping);
  assert.match(
    generated,
    /Ant-Man: Season One \(Trade Paperback\) <!-- mrt:source-occurrence=38 -->/,
  );
  assert.doesNotMatch(generated, /Season One \(Trade Paperback\) #1/);
  const fallbackMapping = structuredClone(mapping);
  const fallbackRow = fallbackMapping.rows.find((row) => row.sourcePosition === 38);
  delete fallbackRow.metadataIssueNumber;
  assert.match(buildMarkdown(fallbackMapping), /Season One \(Trade Paperback\) #1/);

  assert.deepEqual(
    mapping.excludedSourceRows.map((row) => row.sourcePosition),
    [
      ...Array.from({ length: 28 }, (_, index) => 117 + index),
      ...Array.from({ length: 4 }, (_, index) => 151 + index),
    ],
  );
  assert.ok(mapping.excludedSourceRows.every(
    (row) => row.decisionScope === 'owner-policy-max-exclusion',
  ));
  assert.deepEqual(
    packet.rows.map((row) => row.sourceIssueReference),
    mapping.rows.map((row) => row.sourceIssueReference),
  );
  assert.deepEqual(
    packet.excludedSourceRows.map((row) => row.sourcePosition),
    mapping.excludedSourceRows.map((row) => row.sourcePosition),
  );
  assert.equal(packet.packetDigest, packetDigestFor(packet));
  assert.doesNotThrow(() => validateFrozenPacket(packet));
  assert.deepEqual(
    mapping.repeatedSourceReferences.map((row) => row.canonicalRow),
    packet.repeatedSourceReferences.map((row) => row.canonicalRow),
  );
  assert.equal(packet.expectedCount, 389);
  assert.equal(packet.proposedManifest.expect, 389);
  const comparisonIds = new Set(report.comparisons.map((row) => row.orderId));
  assert.equal(report.candidateCount, 389);
  assert.equal(report.comparisonCount, 138);
  assert.equal(
    digestJson(report.comparisons.map((row) => row.orderId)),
    '7a1743d5a22213a8d577be18a0334990a01e365f5ee16fa4a9d31603fdfd82e1',
  );
  assert.ok([
    'hickman-x-men',
    'ultimate-marvel-intro',
    'x-men-utopia',
  ].every((id) => comparisonIds.has(id)));
  assert.ok([
    'guardians-of-the-galaxy-reading-order',
    'silver-surfer-reading-order',
    'thanos-reading-order',
  ].every((id) => !comparisonIds.has(id)));
  assert.deepEqual(
    {
      count: payload.count,
      items: payload.items.length,
      placeholders: payload.placeholders,
      unresolved: payload.unresolved.length,
      sourceEntries: parsed.entries.length,
      sourceUnresolved: parsed.unresolved.length,
    },
    {
      count: 389,
      items: 389,
      placeholders: 0,
      unresolved: 0,
      sourceEntries: 389,
      sourceUnresolved: 0,
    },
  );

  const manifestEntry = manifest.lists.find((entry) => entry.id === orderId);
  const catalogEntry = catalog.lists.find((entry) => entry.id === orderId);
  assert.equal(manifestEntry.expect, 389);
  assert.deepEqual(
    {
      count: catalogEntry.count,
      placeholders: catalogEntry.placeholderCount,
      empty: catalogEntry.emptyRecordCount,
    },
    { count: 389, placeholders: 0, empty: 3 },
  );
});

test('a manifest writers field names a creator run the provider credits too rarely, and only that run', () => {
  const credit = (name, role = 'writer') => ({ creators: [{ name, role }] });
  const payload = { items: [credit('John Byrne'), ...Array.from({ length: 7 }, () => credit('John Byrne', 'penciler'))] };
  assert.deepEqual(catalogEntryWriters({ id: 'derived' }, payload), []);
  assert.deepEqual(catalogEntryWriters({ id: 'recorded', writers: ['John Byrne'] }, payload), ['John Byrne']);
  for (const writers of [[], ['  John Byrne'], [7], 'John Byrne']) {
    assert.throws(() => catalogEntryWriters({ id: 'bad', writers }, payload), /bad records writers/);
  }

  const manifest = JSON.parse(readFileSync(path.join(root, 'src/data/curated-lists.json'), 'utf8'));
  const catalog = JSON.parse(readFileSync(path.join(root, 'src/data/catalog.json'), 'utf8'));
  const recorded = (manifest.lists ?? manifest).filter((order) => Object.hasOwn(order, 'writers'));
  assert.ok(recorded.length > 0);
  for (const order of recorded) {
    assert.equal(order.type, 'creator-run', `${order.id} records writers but is not a creator run`);
    assert.deepEqual(catalog.lists.find(({ id }) => id === order.id).writers, order.writers);
  }
  for (const list of catalog.lists.filter(({ type }) => type === 'creator-run')) {
    assert.ok(list.writers?.length, `${list.id} has no writer for the Creators page`);
  }
});
