import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import {
  cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { digestCanonicalJson } from '../scripts/lib/cbh-inventory.mjs';
import { resolvedPlaceholderDescriptionLayer } from '../scripts/lib/description-revisions.mjs';
import {
  PUBLISHED_CORRECTION_ROUTES, assertApprovedForApply, hasAppliedPublishedCorrection, preparePublishedCorrection,
  publishedChecklistInput,
} from '../scripts/lib/published-corrections.mjs';
import { parseSourceOrder, restoreFindOnlyEntries, vendorIssueItem } from '../scripts/vendor-orders.mjs';
import { parseChecklist } from '../src/js/lib/markdown.js';

// The published files every plan pins were last written before the corrections, at this commit.
const PRE_IMAGE_COMMIT = '8add843a352b48b0d69810fc211715f3fb31c5bc';
const MOON_KNIGHT = 'moon-knight-reading-order';
const EIGHTIES = 'the-55-best-marvel-comics-of-the-1980s';
// The two Emperor Doom insertions were planned from the state just before their rebuild.
const SECRET_WARS = 'secret-wars-2015-event-tie-ins';
const PRE_IMAGE_COMMITS = {
  [MOON_KNIGHT]: 'a1faecb723be1ac1417d80d766c918b767f8b83f', [EIGHTIES]: 'a1faecb723be1ac1417d80d766c918b767f8b83f',
  // The Secret Wars holds were planned against the guide as it stood at the covers branch head.
  [SECRET_WARS]: '0e598752a86c6343cea0886d3d172dbfba5c795c',
};
const AOA = 'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order';
const GENERATED_AT = '2026-12-09T00:00:00.000Z';
const preImage = (file, commit = PRE_IMAGE_COMMIT) => execFileSync('git', ['show', `${commit}:${file}`], { maxBuffer: 64 * 1024 * 1024 });
const loadPlan = async (id) => JSON.parse(await readFile(PUBLISHED_CORRECTION_ROUTES[id].plan, 'utf8'));
const cacheFor = (id) => path.join(path.dirname(PUBLISHED_CORRECTION_ROUTES[id].plan), 'metadata-cache');
const mappingBytes = (id) => readFileSync(path.join('scripts', 'data', 'cbh-mappings', `${id}.json`));

function inputFor(id, plan) {
  const commit = PRE_IMAGE_COMMITS[id];
  return {
    payloadBytes: preImage(plan.payloadFile, commit),
    checklistBytes: preImage(plan.checklistFile, commit),
    plan,
    route: PUBLISHED_CORRECTION_ROUTES[id],
    metadataCacheDir: cacheFor(id),
    generatedAt: GENERATED_AT,
    serviceMappingBytes: PUBLISHED_CORRECTION_ROUTES[id].serviceViewers || PUBLISHED_CORRECTION_ROUTES[id].heldLifts
      ? mappingBytes(id) : null,
  };
}

// A tampered plan is refused by its pinned digest first. Re-pinning it here reaches the checks
// behind that one, which a hand-edited route table would otherwise be the only thing to bypass.
async function tampered(id, edit) {
  const plan = structuredClone(await loadPlan(id));
  edit(plan);
  const route = { ...PUBLISHED_CORRECTION_ROUTES[id], planDigest: digestCanonicalJson(plan) };
  return { ...inputFor(id, plan), route };
}

test('each published correction reproduces its approved count and vector from the reviewed pre-image', async () => {
  const expected = {
    [AOA]: [258, '46310d4901cb14d64e05803c7c2123ea365810760de76bed61387e253e5aba03'],
    'wolverine-reading-order': [1272, '374388a57a60586b711ae6829a194c20137ef24e3a73b55001aa8ac23900f74d'],
    'wolverine-best-of': [71, 'c55b8c4e03d317028d802f95779610e560c09cd77763b6f42171e6c39c641792'],
    'xmen-claremont-era': [258, '79e99b0c69b79954c3a5aef7f7098413ab995002e073d45adcdc9e0d61a7b4c3'],
    [MOON_KNIGHT]: [383, '440852e43c95a4f87e72572a43ea5c694d857bd7dc1151deb5808caeab1d87c7'],
    [EIGHTIES]: [189, '64297dc1b05ca3144fe7723a23eae98c153ed3ef1a555ac062ba7f52372f4df7'],
    [SECRET_WARS]: [226, '63f2284ebe7ec962fd8d337958e56a50628b6e48295978544149bc5bd00ab244'],
  };
  assert.deepEqual(Object.keys(PUBLISHED_CORRECTION_ROUTES).sort(), Object.keys(expected).sort());
  for (const [id, [count, vector]] of Object.entries(expected)) {
    const plan = await loadPlan(id);
    const { payload, vectorDigest } = await preparePublishedCorrection(inputFor(id, plan));
    assert.equal(payload.count, count, id);
    assert.equal(vectorDigest, vector, id);
  }
});

test('the age of apocalypse correction keeps every dropped source position in provenance', async () => {
  const plan = await loadPlan(AOA);
  const { payload, checklist } = await preparePublishedCorrection(inputFor(AOA, plan));
  assert.equal(payload.placeholders, 0);
  assert.deepEqual(plan.ownerOmissions.map((row) => [row.sourcePosition, row.resolutionStatus, row.visibleRow])
    .sort((a, b) => a[0] - b[0]), [
    [15, 'owner-removed', false], [21, 'owner-removed', false],
    [273, 'source-mistake', false], [274, 'source-mistake', false],
  ]);
  for (const row of plan.ownerOmissions) {
    assert.ok(!payload.items.some((item) => item.title === row.sourceIssueReference), row.sourceIssueReference);
    assert.ok(!checklist.includes(`source-occurrence=${row.sourcePosition} -->`), String(row.sourcePosition));
  }
});

test('published corrections refuse an unreviewed slot, target, operation or omission record', async () => {
  const route = PUBLISHED_CORRECTION_ROUTES['xmen-claremont-era'];
  const plan = await loadPlan('xmen-claremont-era');
  plan.operations[0].issueId = 40979;
  await assert.rejects(preparePublishedCorrection({ ...inputFor('xmen-claremont-era', plan), route }),
    /differs from review/);

  await assert.rejects(preparePublishedCorrection(await tampered('xmen-claremont-era', (p) => {
    p.operations[1].issueId = 81744;
    p.operations[1].url = 'https://www.marvel.com/comics/issue/81744/power_pack_1984_28';
    p.operations[1].providerLookup.url = 'https://marvel.emreparker.com/v1/issues/81744';
  })), /approved vector/);
  await assert.rejects(preparePublishedCorrection(await tampered('xmen-claremont-era', (p) => {
    p.operations[0].index = 0;
  })), /not the reviewed placeholder/);
  await assert.rejects(preparePublishedCorrection(await tampered('wolverine-best-of', (p) => {
    p.operations[0].afterIndex = 23;
  })), /unreviewed checklist row/);
  await assert.rejects(preparePublishedCorrection(await tampered(AOA, (p) => {
    p.ownerOmissions = p.ownerOmissions.filter((row) => row.sourcePosition !== 21);
  })), /provenance record/);
  await assert.rejects(preparePublishedCorrection(await tampered(AOA, (p) => {
    p.ownerOmissions.find((row) => row.sourcePosition === 15).gapIssue = null;
  })), /tracking Issue/);
  await assert.rejects(preparePublishedCorrection(await tampered('wolverine-reading-order', (p) => {
    p.operations[0].metadataBodySha256 = '0'.repeat(64);
    p.operations[0].providerLookup.bodySha256 = '0'.repeat(64);
  })), /successful detail receipt/);
  await assert.rejects(preparePublishedCorrection(await tampered('wolverine-best-of', (p) => {
    delete p.operations[0].rows[2].providerLookup;
  })), /lacks its provider lookup/);
  await assert.rejects(preparePublishedCorrection(await tampered('xmen-claremont-era', (p) => {
    p.operations[0].providerLookup.status = 200;
  })), /provider lookup succeeded/);
});

test('each shipped corrected guide is exactly the route output from the reviewed pre-image', async () => {
  for (const id of Object.keys(PUBLISHED_CORRECTION_ROUTES)) {
    const plan = await loadPlan(id);
    // A plan still waiting for its review must not have been applied: the guide is its pre-image.
    if (plan.approved.decision !== 'approved') {
      assert.equal((await readFile(plan.payloadFile, 'utf8')).replace(/\r\n/g, '\n'),
        preImage(plan.payloadFile, PRE_IMAGE_COMMITS[id]).toString('utf8').replace(/\r\n/g, '\n'), `${id} payload`);
      assert.equal((await readFile(plan.checklistFile, 'utf8')).replace(/\r\n/g, '\n'),
        preImage(plan.checklistFile, PRE_IMAGE_COMMITS[id]).toString('utf8').replace(/\r\n/g, '\n'), `${id} checklist`);
      continue;
    }
    const shipped = JSON.parse(await readFile(plan.payloadFile, 'utf8'));
    const { payload, checklist } = await preparePublishedCorrection({
      ...inputFor(id, plan), generatedAt: shipped.generatedAt,
    });
    // #634's layer later deletes the Age of Apocalypse sentence the route's placeholders made false.
    assert.deepEqual(shipped, resolvedPlaceholderDescriptionLayer.redoEntry(payload), `${id} payload`);
    assert.equal((await readFile(plan.checklistFile, 'utf8')).replace(/\r\n/g, '\n'), checklist, `${id} checklist`);
  }
});

test('published corrections refuse a stale pre-image', async () => {
  const plan = await loadPlan('wolverine-best-of');
  const input = inputFor('wolverine-best-of', plan);
  const payload = JSON.parse(input.payloadBytes.toString('utf8'));
  payload.generatedAt = GENERATED_AT;
  await assert.rejects(preparePublishedCorrection({
    ...input, payloadBytes: Buffer.from(`${JSON.stringify(payload, null, 2)}\n`),
  }), /Stale published payload bytes/);
  await assert.rejects(preparePublishedCorrection({
    ...input, checklistBytes: Buffer.concat([input.checklistBytes, Buffer.from('\n')]),
  }), /Stale published checklist bytes/);
});

test('the Emperor Doom insertions add only the app viewer row, with each list\'s own section', async () => {
  for (const [id, at, section] of [
    [MOON_KNIGHT, 94, 'Marvel Graphic Novel (1982) #27: Emperor Doom'],
    [EIGHTIES, 97, 'Year: 1987; Issues: OGN'],
  ]) {
    const plan = await loadPlan(id);
    const input = inputFor(id, plan);
    const published = JSON.parse(input.payloadBytes.toString('utf8'));
    const { payload } = await preparePublishedCorrection(input);
    assert.deepEqual(payload.items.filter((_, index) => index !== at), published.items, id);
    assert.deepEqual(payload.items[at], {
      issueId: -8000000000036975, appViewer: '36975', title: 'Marvel Graphic Novel (1982) #27', number: '27',
      url: 'https://www.marvelcomicsapp.com/viewer/36975', seriesId: null, seriesName: null, onSale: null, mu: null,
      digitalId: null, cover: null, description: null, pageCount: null, creators: [], collectedIn: section,
    }, id);
  }
});

test('an app-only insertion is bound to its route, derived key and reviewed mapping, never a provider receipt', async () => {
  const row = (p) => p.operations[0].rows[0];
  const other = (p) => Object.assign(row(p), {
    appViewer: '36976', issueId: -8000000000036976, url: 'https://www.marvelcomicsapp.com/viewer/36976',
  });
  await assert.rejects(preparePublishedCorrection(await tampered(MOON_KNIGHT, other)), /route does not allow/);
  await assert.rejects(preparePublishedCorrection(await tampered(MOON_KNIGHT, (p) => {
    row(p).issueId = -8000000000036976;
  })), /key or address/);
  await assert.rejects(preparePublishedCorrection(await tampered(MOON_KNIGHT, (p) => {
    row(p).providerLookup = { url: 'https://marvel.emreparker.com/v1/issues/1', status: 404 };
  })), /cannot claim a provider providerLookup/);
  await assert.rejects(preparePublishedCorrection(await tampered(EIGHTIES, (p) => {
    row(p).sourcePosition = 111;
  })), /reviewed mapping row/);
  const plan = await loadPlan(MOON_KNIGHT);
  await assert.rejects(preparePublishedCorrection({
    ...inputFor(MOON_KNIGHT, plan), serviceMappingBytes: Buffer.concat([mappingBytes(MOON_KNIGHT), Buffer.from(' ')]),
  }), /reviewed mapping bytes differ/);
  const unscoped = await tampered(MOON_KNIGHT, () => {});
  await assert.rejects(preparePublishedCorrection({
    ...unscoped, route: { ...unscoped.route, serviceViewers: undefined },
  }), /cannot be an app-only comic here/);
});

test('an app-only correction must write exactly the authored checklist and wait for its review', async () => {
  await assert.rejects(preparePublishedCorrection(await tampered(EIGHTIES, (p) => {
    p.approved.checklistSha256 = '0'.repeat(64);
  })), /different approved checklist/);
  const both = await tampered(EIGHTIES, (p) => {
    p.approved.checklistSha256 = '0'.repeat(64);
  });
  await assert.rejects(preparePublishedCorrection({
    ...both, route: { ...both.route, checklistSha256: '0'.repeat(64) },
  }), /approved authored checklist/);

  for (const id of [MOON_KNIGHT, EIGHTIES]) {
    const approved = await loadPlan(id);
    assert.equal(approved.approved.decision, 'approved', id);
    assert.doesNotThrow(() => assertApprovedForApply(approved), id);
    const pending = { ...approved, approved: { ...approved.approved, decision: 'pending-independent-review' } };
    assert.throws(() => assertApprovedForApply(pending), /not approved/);
    const missing = { ...approved, approved: { ...approved.approved } };
    delete missing.approved.decision;
    assert.throws(() => assertApprovedForApply(missing), /not approved/);
  }
  assert.doesNotThrow(() => assertApprovedForApply({ id: 'wolverine-best-of', approved: { decision: 'approved' } }));
});

test('an already authored checklist is accepted only as the exact approved insertion over the pre-image', async () => {
  const plan = await loadPlan(MOON_KNIGHT);
  const pre = preImage(plan.checklistFile, PRE_IMAGE_COMMITS[MOON_KNIGHT]);
  assert.equal(publishedChecklistInput(plan, pre).authored, false);
  const { checklist } = await preparePublishedCorrection(inputFor(MOON_KNIGHT, plan));
  const lifted = publishedChecklistInput(plan, Buffer.from(checklist.replace(/\n/g, '\r\n')));
  assert.equal(lifted.authored, true);
  assert.equal(lifted.checklistBytes.toString('utf8'), pre.toString('utf8').replace(/\r\n/g, '\n'));
  assert.throws(() => publishedChecklistInput(plan, Buffer.from(`${checklist}\n`)), /Stale published checklist bytes/);
  const wolverine = await loadPlan('wolverine-best-of');
  assert.throws(() => publishedChecklistInput(wolverine, Buffer.from(checklist)), /Stale published checklist bytes/);
});

// The owner's table of 2026-12-29 14:23:45 -08:00, one Marvel.com issue page per held comic.
const OWNER_TABLE_IDS = [56003, 56306, 56326, 52466, 52467, 51403, 51405, 51406, 51407, 51408, 52964, 52965,
  52966, 52967, 52977, 52978, 52979, 52980, 51855, 51856, 51857, 51858, 53633, 53634, 53635];

test('the Secret Wars lift changes only the address and hold of the 25 comics in the owner\'s table', async () => {
  const route = PUBLISHED_CORRECTION_ROUTES[SECRET_WARS];
  assert.deepEqual(Object.entries(route.heldLifts).map(([id, url]) => [Number(id), url]).sort((a, b) => a[0] - b[0]),
    OWNER_TABLE_IDS.map((id) => [id, `https://www.marvel.com/comics/issue/${id}/`]).sort((a, b) => a[0] - b[0]));
  const plan = await loadPlan(SECRET_WARS);
  const input = inputFor(SECRET_WARS, plan);
  const published = JSON.parse(input.payloadBytes.toString('utf8'));
  const { payload, checklist } = await preparePublishedCorrection(input);
  assert.deepEqual(payload.items.map((item) => item.issueId), published.items.map((item) => item.issueId));
  const changed = [];
  payload.items.forEach((item, index) => {
    const was = published.items[index];
    if (!was.findOnly) {
      assert.deepEqual(item, was, `index ${index}`);
      return;
    }
    const { findOnly, ...rest } = was;
    assert.equal(findOnly, true);
    assert.deepEqual(item, { ...rest, url: route.heldLifts[was.issueId] }, `index ${index}`);
    changed.push(item.issueId);
  });
  assert.deepEqual(changed.sort((a, b) => a - b), [...OWNER_TABLE_IDS].sort((a, b) => a - b));
  const before = input.checklistBytes.toString('utf8').replace(/\r\n/g, '\n').split('\n');
  const after = checklist.split('\n');
  assert.equal(after.length, before.length);
  const lines = after.flatMap((line, at) => (line === before[at] ? [] : [[before[at], line]]));
  assert.equal(lines.length, 25);
  for (const [was, now] of lines) {
    const [, title, key] = /^- \[ \] (.+) <!-- mrt:source-occurrence=(\d+) -->$/u.exec(was);
    const op = plan.operations.find((row) => String(row.sourcePosition) === key);
    assert.equal(now, `- [ ] [${title} <!-- mrt:source-occurrence=${key} -->](${op.url})`);
  }
  assert.equal(payload.placeholders, published.placeholders);
  assert.equal(hasAppliedPublishedCorrection(payload, '.'), true);
  assert.equal(hasAppliedPublishedCorrection(published, '.'), false);
  const reverted = structuredClone(payload);
  Object.assign(reverted.items.find((item) => item.issueId === 52466), { url: null, findOnly: true });
  assert.equal(hasAppliedPublishedCorrection(reverted, '.'), false);
});

test('a hold is lifted only for a held comic in the owner\'s table, to exactly its address, under review', async () => {
  const first = (p) => p.operations[0];
  const unlisted = await tampered(SECRET_WARS, () => {});
  const heldLifts = { ...unlisted.route.heldLifts };
  delete heldLifts[56003];
  await assert.rejects(preparePublishedCorrection({ ...unlisted, route: { ...unlisted.route, heldLifts } }),
    /not in the owner's table/);
  await assert.rejects(preparePublishedCorrection(await tampered(SECRET_WARS, (p) => {
    first(p).url = 'https://www.marvel.com/comics/issue/56003/secret_wars_journal_2015_1';
  })), /differs from the owner's table/);
  const plan = await loadPlan(SECRET_WARS);
  const published = JSON.parse(inputFor(SECRET_WARS, plan).payloadBytes.toString('utf8'));
  const index = published.items.findIndex((item) => !item.findOnly && item.issueId > 0);
  const notHeld = await tampered(SECRET_WARS, (p) => {
    Object.assign(first(p), { index, issueId: published.items[index].issueId, title: published.items[index].title });
  });
  await assert.rejects(preparePublishedCorrection({ ...notHeld, route: { ...notHeld.route, heldLifts: {
    ...notHeld.route.heldLifts, [published.items[index].issueId]: first(notHeld.plan).url,
  } } }), /is not the held comic/);
  await assert.rejects(preparePublishedCorrection(await tampered(SECRET_WARS, (p) => {
    p.operations.pop();
  })), /every comic in the owner's table/);
  await assert.rejects(preparePublishedCorrection(await tampered('xmen-claremont-era', (p) => {
    p.operations.push({ ...first(plan), index: 0 });
  })), /no owner table of held comics/);
  assert.doesNotThrow(() => assertApprovedForApply(plan));
  const pending = { ...plan, approved: { ...plan.approved, decision: 'pending-independent-review' } };
  assert.throws(() => assertApprovedForApply(pending), /not approved/);
});

test('vendoring reads the applied Secret Wars guide back as its 25 lifted comics, at the owner\'s addresses', async () => {
  const route = PUBLISHED_CORRECTION_ROUTES[SECRET_WARS];
  const order = { id: SECRET_WARS, sourceFile: `${SECRET_WARS}.md` };
  const { parsedOrder } = await parseSourceOrder(order);
  const shipped = JSON.parse(await readFile('src/data/secret_wars_2015_event_tie_ins.json', 'utf8'));
  assert.equal(parsedOrder.unresolved.length, 0);
  assert.deepEqual(parsedOrder.entries.map((entry) => entry.issueId), shipped.items.map((item) => item.issueId));
  const lifted = parsedOrder.entries.filter((entry) => entry.heldLift === true);
  assert.deepEqual(lifted.map((entry) => entry.issueId).sort((a, b) => a - b), [...OWNER_TABLE_IDS].sort((a, b) => a - b));
  for (const entry of lifted) {
    // A provider record names its own page address; the lifted comic keeps the owner's.
    const item = vendorIssueItem(entry, { detailUrl: `https://www.marvel.com/comics/issue/${entry.issueId}/slug_1` });
    assert.equal(item.url, route.heldLifts[entry.issueId]);
    assert.equal(Object.hasOwn(item, 'findOnly'), false);
    assert.equal(item.url, shipped.items[entry.index].url);
  }
  assert.ok(parsedOrder.entries.every((entry) => entry.findOnly !== true));
});

test('a full vendor run of the Secret Wars guide succeeds offline and keeps the 25 lifted', async () => {
  const route = PUBLISHED_CORRECTION_ROUTES[SECRET_WARS];
  const payloadFile = 'src/data/secret_wars_2015_event_tie_ins.json';
  const checklistFile = `src/data/orders/${SECRET_WARS}.md`;
  const shipped = JSON.parse(await readFile(payloadFile, 'utf8'));
  // The vendor script writes beside itself, so it runs in a copy of the tree, and every provider
  // answer comes from a cache built here, so no request leaves the machine.
  const root = mkdtempSync(path.join(tmpdir(), 'mrt-vendor-lift-'));
  try {
    for (const dir of ['src', 'scripts']) cpSync(dir, path.join(root, dir), { recursive: true });
    cpSync('package.json', path.join(root, 'package.json'));
    const cache = path.join(root, 'metadata-cache');
    mkdirSync(cache);
    const sha = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
    for (const item of shipped.items) {
      const url = `https://marvel.emreparker.com/v1/issues/${item.issueId}`;
      const body = {
        id: item.issueId, title: item.title, issueNumber: item.number,
        // A lifted comic's provider record names a different page, so only the approved lift can
        // put the owner's address back.
        detailUrl: route.heldLifts[item.issueId] ? `https://www.marvel.com/comics/issue/${item.issueId}/provider_page` : item.url,
        seriesId: item.seriesId, seriesName: item.seriesName, onSaleDate: item.onSale, unlimitedDate: item.mu,
        digitalId: item.digitalId, cover: item.cover ? { path: item.cover.path, extension: item.cover.ext } : null,
        pageCount: item.pageCount, creators: item.creators,
      };
      writeFileSync(path.join(cache, `${sha(url)}.json`), JSON.stringify({
        url, urlSha256: sha(url), status: 200, body, bodySha256: sha(JSON.stringify(body)), fetchedAt: GENERATED_AT,
      }));
    }
    execFileSync(process.execPath, ['scripts/vendor-orders.mjs', `--only=${SECRET_WARS}`, `--metadata-cache=${cache}`], {
      cwd: root, stdio: 'pipe',
    });
    const vendored = JSON.parse(readFileSync(path.join(root, payloadFile), 'utf8'));
    assert.deepEqual({ ...vendored, generatedAt: null }, { ...shipped, generatedAt: null });
    const lifted = vendored.items.filter((item) => route.heldLifts[item.issueId]);
    assert.equal(lifted.length, 25);
    for (const item of lifted) {
      assert.equal(item.url, route.heldLifts[item.issueId]);
      assert.equal(Object.hasOwn(item, 'findOnly'), false);
    }
    assert.equal(readFileSync(path.join(root, checklistFile), 'utf8'), readFileSync(checklistFile, 'utf8'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the restorer refuses a lifted line the approved table does not name, or a partial revert', async () => {
  const mapping = JSON.parse(await readFile(`scripts/data/cbh-mappings/${SECRET_WARS}.json`, 'utf8'));
  const checklist = await readFile(`src/data/orders/${SECRET_WARS}.md`, 'utf8');
  const parsed = () => parseChecklist(checklist, { legacyIdentityKeys: true });
  const lifts = new Map(Object.entries(PUBLISHED_CORRECTION_ROUTES[SECRET_WARS].heldLifts)
    .map(([id, url]) => [Number(id), url]));
  assert.equal(restoreFindOnlyEntries(SECRET_WARS, parsed(), mapping, lifts).unresolved.length, 0);
  // Without an approved table the reviewed holds must still be plain lines, exactly as before.
  assert.throws(() => restoreFindOnlyEntries(SECRET_WARS, parsed(), mapping), /not plain checklist lines/);
  const wrong = new Map(lifts);
  wrong.set(56003, 'https://www.marvel.com/comics/issue/56003/secret_wars_journal_2015_1');
  assert.throws(() => restoreFindOnlyEntries(SECRET_WARS, parsed(), mapping, wrong), /differs from its approved correction/);
  const short = new Map(lifts);
  short.delete(56003);
  assert.throws(() => restoreFindOnlyEntries(SECRET_WARS, parsed(), mapping, short), /differs from its approved correction/);
  const half = parseChecklist(checklist.replace(
    '- [ ] [Secret Wars Journal (2015) #1 <!-- mrt:source-occurrence=45 -->](https://www.marvel.com/comics/issue/56003/)',
    '- [ ] Secret Wars Journal (2015) #1 <!-- mrt:source-occurrence=45 -->',
  ), { legacyIdentityKeys: true });
  assert.throws(() => restoreFindOnlyEntries(SECRET_WARS, half, mapping, lifts), /not lifted as its approved correction requires/);
});
