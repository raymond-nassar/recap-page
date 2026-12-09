import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { digestCanonicalJson } from '../scripts/lib/cbh-inventory.mjs';
import { resolvedPlaceholderDescriptionLayer } from '../scripts/lib/description-revisions.mjs';
import { PUBLISHED_CORRECTION_ROUTES, preparePublishedCorrection } from '../scripts/lib/published-corrections.mjs';

// The published files every plan pins were last written before the corrections, at this commit.
const PRE_IMAGE_COMMIT = '8add843a352b48b0d69810fc211715f3fb31c5bc';
const AOA = 'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order';
const GENERATED_AT = '2026-12-09T00:00:00.000Z';
const preImage = (file) => execFileSync('git', ['show', `${PRE_IMAGE_COMMIT}:${file}`], { maxBuffer: 64 * 1024 * 1024 });
const loadPlan = async (id) => JSON.parse(await readFile(PUBLISHED_CORRECTION_ROUTES[id].plan, 'utf8'));
const cacheFor = (id) => path.join(path.dirname(PUBLISHED_CORRECTION_ROUTES[id].plan), 'metadata-cache');

function inputFor(id, plan) {
  return {
    payloadBytes: preImage(plan.payloadFile),
    checklistBytes: preImage(plan.checklistFile),
    plan,
    route: PUBLISHED_CORRECTION_ROUTES[id],
    metadataCacheDir: cacheFor(id),
    generatedAt: GENERATED_AT,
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
