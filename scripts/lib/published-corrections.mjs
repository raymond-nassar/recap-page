import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  applyVendorPayloadRevisions, cleanText, loadCachedMetadata, loadDateCorrections, restoreFindOnlyEntries,
  vendorIssueItem,
} from '../vendor-orders.mjs';
import { parseChecklist } from '../../src/js/lib/markdown.js';
import { appViewerUrl, viewerKey } from '../../src/js/lib/marvelComicsAppUrl.js';
import { digestCanonicalJson } from './cbh-inventory.mjs';
import { placeholderId } from './placeholder-id.mjs';
import { legacyIdentityChecked, legacyIdentityKeyFor } from './wolverine-title-repairs.mjs';

// Four published guides whose corrections were approved by vector digest in the 5.3.0
// consolidated review (bundle 5947ec2f, head a8ac8af0). Each change there is a payload and
// checklist projection only: authoring records, signed fields and relationship reports were not
// re-reviewed, so this route rewrites nothing but the two published files and refuses every
// position the review did not name. The approved digest is pinned here as well as in the plan,
// so a plan edited to describe a different result cannot also move its own acceptance target.
const planPath = (id) => path.join(
  'scripts', 'data', 'cbh-source-ledgers', `${id}-published-correction-v1`, 'correction-plan.json',
);

export const PUBLISHED_CORRECTION_ROUTES = Object.freeze({
  'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order': Object.freeze({
    plan: planPath('the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order'),
    planDigest: '8d5da1ca38e426d7c18190a49a29e54e6c602c46348dc3ce98f79ced49ab6dab',
    count: 258,
    vectorDigest: '46310d4901cb14d64e05803c7c2123ea365810760de76bed61387e253e5aba03',
  }),
  'wolverine-reading-order': Object.freeze({
    plan: planPath('wolverine-reading-order'),
    planDigest: '8daf151778bfdc71f2d7d21b8b0efa20e42813fbe07da702c28a31855ef9a21b',
    count: 1272,
    vectorDigest: '374388a57a60586b711ae6829a194c20137ef24e3a73b55001aa8ac23900f74d',
  }),
  'wolverine-best-of': Object.freeze({
    plan: planPath('wolverine-best-of'),
    planDigest: '0fdfb1e1002826e610420c3d4e20487385d6e37b06e0f410c10313f764aab345',
    count: 71,
    vectorDigest: 'c55b8c4e03d317028d802f95779610e560c09cd77763b6f42171e6c39c641792',
  }),
  'xmen-claremont-era': Object.freeze({
    plan: planPath('xmen-claremont-era'),
    planDigest: 'db467d2fbaf057668daccf6d37644dec56df9ad5e2d3b37a656d657f57714dfd',
    count: 258,
    vectorDigest: '79e99b0c69b79954c3a5aef7f7098413ab995002e073d45adcdc9e0d61a7b4c3',
  }),
  // 5.4.0 adds Emperor Doom to two published guides. The comic exists only in the Marvel Comics
  // app, so there is no provider lookup to record: each insert is bound instead to its reviewed
  // mapping row, the route names the one viewer it may write, and the corrected checklist must be
  // byte for byte what authoring the reviewed mapping writes.
  'moon-knight-reading-order': Object.freeze({
    plan: planPath('moon-knight-reading-order'),
    planDigest: '4c2e0a25a89bd8d8af8728bbd5edec80262f3a4f128a4476ba292f1a2973c4c5',
    count: 383,
    vectorDigest: '440852e43c95a4f87e72572a43ea5c694d857bd7dc1151deb5808caeab1d87c7',
    checklistSha256: '7f28a92f7fa3bd7384309caed5d9b7e233627ae12de7370db7cf13956987f535',
    serviceViewers: Object.freeze(['36975']),
  }),
  'the-55-best-marvel-comics-of-the-1980s': Object.freeze({
    plan: planPath('the-55-best-marvel-comics-of-the-1980s'),
    planDigest: '8f2334d56f977c98266b4430cf39025ee425fce3632db96acfd9a502beff9351',
    count: 189,
    vectorDigest: '64297dc1b05ca3144fe7723a23eae98c153ed3ef1a555ac062ba7f52372f4df7',
    checklistSha256: 'a3d1d95e4e35ecfe193191eff039a46b7507c5fc751859b3f6ab85f09a95f0bd',
    serviceViewers: Object.freeze(['36975']),
  }),
  // The 25 Secret Wars (2015) comics this guide held as Find-only have exact provider ids but no
  // recorded issue address. The owner supplied each Marvel.com issue page in their table of
  // 2026-12-29 14:23:45 -08:00 and chose a correction over re-authoring the reviewed mapping, so the
  // mapping and packet keep the holds and this route lifts exactly these rows to exactly these pages.
  'secret-wars-2015-event-tie-ins': Object.freeze({
    plan: planPath('secret-wars-2015-event-tie-ins'),
    planDigest: '734a3c3f4103b5fd22c99965167a7f0072c169a416aa9d3f2683838db2735dde',
    count: 226,
    vectorDigest: '63f2284ebe7ec962fd8d337958e56a50628b6e48295978544149bc5bd00ab244',
    checklistSha256: '304b377f14f2f3328b428a20924af36b0e97476a0fef3fb52a0c9817c5e90b24',
    heldLifts: Object.freeze(Object.fromEntries([
      56003, 56306, 56326, 52466, 52467, 51403, 51405, 51406, 51407, 51408, 52964, 52965, 52966,
      52967, 52977, 52978, 52979, 52980, 51855, 51856, 51857, 51858, 53633, 53634, 53635,
    ].map((id) => [id, `https://www.marvel.com/comics/issue/${id}/`]))),
  }),
});

const OWNER_CONFIRMED = 'owner-confirmed-identity';
const PROVIDER_DETAIL = 'provider-detail';
const SERVICE_IDENTITY = 'service-identity';
const DISPOSITIONS = new Set(['owner-removed', 'source-mistake']);
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
// Checkouts differ only in line endings, so the pins hold the LF form a Linux checkout reads.
const lf = (bytes) => Buffer.from(bytes).toString('utf8').replace(/\r\n/g, '\n');
const parse = (id, checklist) => legacyIdentityChecked(id, parseChecklist(checklist, { legacyIdentityKeys: true }));
const ordered = ({ entries, unresolved }) => [...entries, ...unresolved].sort((a, b) => a.index - b.index);
const vectorDigest = (items) => digestCanonicalJson(items.map((item) => item.issueId));

function assertMaintainedBaseline(published, parsed, rows) {
  const { id, items } = published;
  assert.equal(published.count, items.length, 'Stale published count');
  assert.equal(published.placeholders, parsed.unresolved.length, 'Stale published placeholder count');
  assert.deepEqual(published.unresolved, parsed.unresolved, 'Published unresolved rows differ from the checklist');
  assert.equal(rows.length, items.length, 'Published vector length differs from the checklist');
  for (const [index, row] of rows.entries()) {
    const item = items[index];
    const isGap = row.issueId === undefined;
    const expectedId = isGap
      ? placeholderId(id, legacyIdentityKeyFor(row) ?? row.title, row.sourceKey)
      : row.issueId;
    assert.equal(row.index, index, 'Checklist indices are not contiguous');
    assert.equal(item.issueId, expectedId, `Stale published issue id at index ${index}`);
    assert.equal(item.placeholder === true, isGap, `Stale published placeholder at index ${index}`);
    assert.equal(item.collectedIn ?? null, row.section ? cleanText(row.section) : null,
      `Stale published section at index ${index}`);
  }
}

function checkboxLine({ title, url, identityEvidence, appViewer }, sourceKey) {
  assert.ok(typeof title === 'string' && title === cleanText(title) && !/[[\]\\<>]/u.test(title),
    `Correction title cannot be written as a checklist link: ${title}`);
  if (identityEvidence === SERVICE_IDENTITY) {
    assert.equal(url, appViewerUrl(appViewer), `Correction address is not the exact app viewer: ${url}`);
  } else {
    assert.match(url, /^https:\/\/www\.marvel\.com\/comics\/issue\/[1-9]\d*\/[a-z0-9_-]+$/u,
      `Correction address is not an exact Marvel issue page: ${url}`);
  }
  const occurrence = sourceKey == null ? '' : ` <!-- mrt:source-occurrence=${sourceKey} -->`;
  const evidence = identityEvidence === OWNER_CONFIRMED ? ` <!-- mrt:identity-evidence=${OWNER_CONFIRMED} -->` : '';
  return `- [ ] [${title}${occurrence}${evidence}](${url})`;
}

// A lifted hold keeps its title and source occurrence and gains only the owner's address, written
// the way authoring writes any linked row so the shared parser reads back the same exact identity.
function liftedLine({ title, url, issueId }, sourceKey) {
  assert.ok(typeof title === 'string' && title === cleanText(title) && !/[[\]\\<>]/u.test(title),
    `Correction title cannot be written as a checklist link: ${title}`);
  assert.equal(url, `https://www.marvel.com/comics/issue/${issueId}/`,
    `Lifted address is not the comic's own Marvel.com issue page: ${url}`);
  return `- [ ] [${title} <!-- mrt:source-occurrence=${sourceKey} -->](${url})`;
}

// An app-only comic has no provider record, so nothing stands in for a lookup. The row is believed
// only when the route names its viewer, its key is the one derived from that viewer, and the
// reviewed mapping, pinned by its bytes, selects exactly that viewer at the same source position.
function assertServiceTarget(row, label, { route, mapping, mappingFile }) {
  assert.ok(route.serviceViewers?.includes(row.appViewer), `${label} names a viewer its route does not allow`);
  assert.ok(row.issueId === viewerKey(row.appViewer) && row.url === appViewerUrl(row.appViewer),
    `${label} key or address is not the one its viewer derives`);
  for (const field of ['providerLookup', 'metadataBodySha256']) {
    assert.ok(!Object.hasOwn(row, field), `${label} is an app-only comic and cannot claim a provider ${field}`);
  }
  const binding = row.serviceMapping;
  assert.ok(binding?.file === mappingFile && mapping, `${label} is not bound to its guide's reviewed mapping`);
  assert.equal(sha256(lf(mapping)), binding.lfSha256, `${label} reviewed mapping bytes differ`);
  const rows = JSON.parse(lf(mapping)).rows.filter((candidate) => candidate.sourcePosition === row.sourcePosition);
  assert.equal(rows.length, 1, `${label} has no single reviewed mapping row`);
  const [reviewed] = rows;
  assert.ok(reviewed.resolutionStatus === 'exact' && reviewed.selectedIssueId === null
    && reviewed.serviceIdentity?.appViewer === row.appViewer && reviewed.serviceIdentity.url === row.url
    && reviewed.serviceIdentity.providerIssueId === null
    && reviewed.serviceIdentity.evidenceSha256 === binding.evidenceSha256,
  `${label} differs from its reviewed mapping row`);
}

function assertTarget(row, label, service) {
  if (row.identityEvidence === SERVICE_IDENTITY) {
    assert.ok(service, `${label} cannot be an app-only comic here`);
    assertServiceTarget(row, label, service);
    return;
  }
  assert.ok(Number.isSafeInteger(row.issueId) && row.issueId > 0, `${label} needs a positive issue id`);
  assert.equal(new URL(row.url).pathname.split('/')[3], String(row.issueId), `${label} address names another issue`);
  assert.ok([OWNER_CONFIRMED, PROVIDER_DETAIL].includes(row.identityEvidence), `${label} has no identity evidence kind`);
  // Every target records the provider lookup made for it, so an owner confirmation stands
  // beside a recorded refusal rather than in place of a lookup nobody made.
  const lookup = row.providerLookup;
  assert.ok(lookup && lookup.url === `https://marvel.emreparker.com/v1/issues/${row.issueId}`
    && Number.isInteger(lookup.status) && new Date(lookup.retrievedAt).getTime() > 0,
  `${label} lacks its provider lookup`);
  if (row.identityEvidence === PROVIDER_DETAIL) {
    assert.match(row.metadataBodySha256 ?? '', /^[a-f0-9]{64}$/u, `${label} lacks its provider receipt digest`);
    assert.ok(lookup.status === 200 && lookup.bodySha256 === row.metadataBodySha256,
      `${label} provider lookup is not its detail receipt`);
  } else {
    assert.ok(!Object.hasOwn(row, 'metadataBodySha256'), `${label} is owner-confirmed and cannot claim a provider receipt`);
    assert.ok(lookup.status !== 200 && /^[a-f0-9]{64}$/u.test(lookup.rawBodySha256 ?? ''),
      `${label} is owner-confirmed but its provider lookup succeeded or has no receipt`);
    assert.ok(/^Q\d+$/u.test(row.ownerDecision ?? '')
      || /^https:\/\/github\.com\/raymond-nassar\/recap-page\/issues\/\d+#issuecomment-\d+$/u.test(row.confirmationSource ?? ''),
    `${label} lacks the owner decision that confirmed it`);
  }
}

// The plan must be the reviewed one, and the route table must pin it, before anything is read.
export function assertRoutePlan(plan, route = PUBLISHED_CORRECTION_ROUTES[plan?.id]) {
  assert.ok(route, `No published correction route for ${plan?.id}`);
  assert.equal(digestCanonicalJson(plan), route.planDigest, 'Published correction plan differs from review');
  assert.equal(plan.approved.vectorDigest, route.vectorDigest, 'Plan names a different approved vector');
  assert.equal(plan.approved.count, route.count, 'Plan names a different approved count');
  assert.equal(plan.approved.checklistSha256 ?? null, route.checklistSha256 ?? null,
    'Plan names a different approved checklist');
  return route;
}

// A plan can be checked and projected while its review is pending, but only an approved one is applied.
export function assertApprovedForApply(plan) {
  assert.equal(plan.approved?.decision, 'approved', `${plan?.id} published correction is not approved`);
}

// A correction whose checklist was already written by authoring the same reviewed mapping is
// accepted in that exact form: the inserted rows are lifted back out, and what remains must be the
// reviewed pre-image byte for byte, so the payload is still projected from the published state.
export function publishedChecklistInput(plan, checklistBytes) {
  const text = lf(checklistBytes);
  if (sha256(text) === plan.before.checklistSha256) return { checklistBytes: Buffer.from(text), authored: false };
  assert.ok(plan.approved.checklistSha256 && sha256(text) === plan.approved.checklistSha256,
    'Stale published checklist bytes');
  const lines = text.split('\n');
  for (const op of plan.operations) {
    assert.equal(op.kind, 'insert', 'Only an insertion can be lifted from an authored checklist');
    const block = [`## ${op.section}`, ...op.rows.map((row) => checkboxLine(row, String(row.sourcePosition)))];
    const at = lines.flatMap((_, index) => (
      block.every((line, offset) => lines[index + offset] === line) ? [index] : []));
    assert.equal(at.length, 1, `Authored checklist does not hold the reviewed insertion after ${op.afterIndex} once`);
    lines.splice(at[0], block.length);
  }
  const preimage = lines.join('\n');
  assert.equal(sha256(preimage), plan.before.checklistSha256, 'Authored checklist differs outside its insertion');
  return { checklistBytes: Buffer.from(preimage), authored: true };
}

// The holds an approved correction lifts, as issue id to address, for vendoring to accept. A guide
// whose route lifts nothing, or whose plan is still awaiting review, gets null, so its held rows
// must stay plain lines exactly as before.
export function approvedHeldLifts(orderId, root = '.') {
  const route = PUBLISHED_CORRECTION_ROUTES[orderId];
  if (!route?.heldLifts) return null;
  const plan = JSON.parse(readFileSync(path.join(root, route.plan), 'utf8'));
  assertRoutePlan(plan, route);
  if (plan.approved.decision !== 'approved') return null;
  return new Map(Object.entries(route.heldLifts).map(([id, url]) => [Number(id), url]));
}

// True only when this guide's pinned plan validates and the published payload already holds that
// plan's approved vector. A signed correction rewrites the payload but never the packet it was
// authored from, so callers use this to explain a refusal rather than to decide one.
export function hasAppliedPublishedCorrection(payload, root) {
  const route = PUBLISHED_CORRECTION_ROUTES[payload?.id];
  if (!route || !Array.isArray(payload.items)) return false;
  const plan = JSON.parse(readFileSync(path.join(root, route.plan), 'utf8'));
  assertRoutePlan(plan, route);
  if (route.heldLifts) {
    const lifted = payload.items.filter((item) => Object.hasOwn(route.heldLifts, item.issueId));
    if (lifted.length !== Object.keys(route.heldLifts).length
      || lifted.some((item) => item.findOnly === true || item.url !== route.heldLifts[item.issueId])) return false;
  }
  return payload.count === plan.approved.count && vectorDigest(payload.items) === plan.approved.vectorDigest;
}

// Projects the approved corrected payload and checklist from the exact published pre-image.
// Every position outside the plan's operations is carried over unchanged and asserted to be so.
export async function preparePublishedCorrection({
  payloadBytes, checklistBytes, plan, route, metadataCacheDir, generatedAt, serviceMappingBytes = null,
}) {
  const routeEntry = assertRoutePlan(plan, route ?? PUBLISHED_CORRECTION_ROUTES[plan.id]);
  const service = routeEntry.serviceViewers ? {
    route: routeEntry,
    mapping: serviceMappingBytes,
    mappingFile: `scripts/data/cbh-mappings/${plan.id}.json`,
  } : null;
  assert.equal(new Date(generatedAt).toISOString(), generatedAt, 'Correction requires an exact generation timestamp');
  const payloadText = lf(payloadBytes);
  const checklist = lf(checklistBytes);
  assert.equal(sha256(payloadText), plan.before.payloadSha256, 'Stale published payload bytes');
  assert.equal(sha256(checklist), plan.before.checklistSha256, 'Stale published checklist bytes');

  const published = JSON.parse(payloadText);
  assert.equal(published.id, plan.id, 'Published payload names a different guide');
  assert.equal(published.count, plan.before.count, 'Stale published count');
  assert.equal(vectorDigest(published.items), plan.before.vectorDigest, 'Stale published issue vector');
  // A held comic is authored as a plain line, so only its reviewed mapping names its identity, and
  // the published state is read back through the same restoration vendoring uses.
  const lifts = routeEntry.heldLifts ?? null;
  if (lifts) assert.ok(serviceMappingBytes, `${plan.id} lifts need the reviewed mapping that holds them`);
  const before = lifts
    ? restoreFindOnlyEntries(plan.id, parse(plan.id, checklist), JSON.parse(lf(serviceMappingBytes)))
    : parse(plan.id, checklist);
  const beforeRows = ordered(before);
  assertMaintainedBaseline(published, before, beforeRows);

  const replace = new Map();
  const omit = new Map();
  const insert = new Map();
  const lift = new Map();
  const touched = new Set();
  for (const op of plan.operations) {
    if (op.kind === 'lift-hold') {
      assert.ok(lifts, `${plan.id} has no owner table of held comics to lift`);
      const { index } = op;
      const previous = beforeRows[index];
      const item = published.items[index];
      assert.ok(Number.isInteger(index) && previous && !touched.has(index), `Slot ${index} is not a reviewed published row`);
      touched.add(index);
      assert.ok(Object.hasOwn(lifts, op.issueId), `Issue ${op.issueId} is not in the owner's table of held comics`);
      assert.equal(op.url, lifts[op.issueId], `Issue ${op.issueId} address differs from the owner's table`);
      assert.ok(previous.findOnly === true && previous.url === null && previous.issueId === op.issueId
        && item.findOnly === true && item.url === null && item.issueId === op.issueId,
      `Slot ${index} is not the held comic ${op.issueId}`);
      assert.equal(previous.title, op.title, `Slot ${index} prints a different title`);
      assert.equal(previous.sourceKey, String(op.sourcePosition), `Slot ${index} is a different source position`);
      lift.set(index, op);
      continue;
    }
    if (op.kind === 'insert') {
      assert.ok(Number.isInteger(op.afterIndex) && op.afterIndex >= 0 && op.afterIndex < beforeRows.length
        && !insert.has(op.afterIndex), `Insertion point ${op.afterIndex} is not a reviewed published row`);
      assert.ok(Array.isArray(op.rows) && op.rows.length > 0, 'Insertion adds no rows');
      assert.ok(typeof op.section === 'string' && op.section === cleanText(op.section) && op.section.length > 0,
        'Inserted rows need their source section');
      op.rows.forEach((row, at) => assertTarget(row, `Inserted row ${at} after index ${op.afterIndex}`, service));
      insert.set(op.afterIndex, op);
      continue;
    }
    const { index } = op;
    const previous = beforeRows[index];
    assert.ok(Number.isInteger(index) && previous && !touched.has(index), `Slot ${index} is not a reviewed published row`);
    touched.add(index);
    // Only a placeholder may change: a resolved comic is a saved identity the review did not reopen.
    assert.ok(previous.issueId === undefined && published.items[index].placeholder === true
      && published.items[index].issueId === op.previousIssueId && op.previousIssueId < 0,
    `Slot ${index} is not the reviewed placeholder`);
    assert.equal(cleanText(previous.title), cleanText(op.previousTitle), `Slot ${index} prints a different title`);
    if (previous.sourceKey != null) {
      assert.equal(previous.sourceKey, String(op.sourcePosition), `Slot ${index} is a different source position`);
    }
    if (op.kind === 'replace') {
      assertTarget(op, `Slot ${index}`);
      replace.set(index, op);
    } else {
      assert.equal(op.kind, 'omit', `Unknown correction operation ${op.kind}`);
      assert.ok(DISPOSITIONS.has(op.disposition), `Slot ${index} has no reviewed omission disposition`);
      omit.set(index, op);
    }
  }
  assert.ok(replace.size + omit.size + insert.size + lift.size > 0, 'Correction plan changes nothing');
  if (lifts) {
    assert.equal(lift.size, Object.keys(lifts).length, 'Correction must lift every comic in the owner\'s table');
    // The reviewed mapping still lists every hold, so a hold left in place could no longer be restored.
    assert.equal(beforeRows.filter((row) => row.findOnly === true).length, lift.size,
      'Correction must lift every held comic in the guide');
  }

  // An omitted position leaves the reading list but never the record: each one keeps its source
  // position, printed title and reason in the plan, and one record may not stand for two slots.
  const omissions = plan.ownerOmissions ?? [];
  assert.equal(omissions.length, omit.size, 'Every omitted position needs exactly one provenance record');
  for (const op of omit.values()) {
    const record = omissions.filter((row) => row.sourcePosition === op.sourcePosition);
    assert.equal(record.length, 1, `Omitted source position ${op.sourcePosition} has no single provenance record`);
    const [row] = record;
    assert.ok(row.resolutionStatus === op.disposition && row.selectedIssueId === null
      && row.visibleRow === false && cleanText(row.sourceIssueReference) === cleanText(op.previousTitle)
      && typeof row.removalReason === 'string' && row.removalReason.length > 0,
    `Omitted source position ${op.sourcePosition} provenance differs from its slot`);
    if (op.disposition === 'owner-removed') {
      assert.match(row.gapIssue ?? '', /^https:\/\/github\.com\/raymond-nassar\/recap-page\/issues\/\d+$/u,
        `Owner-removed position ${op.sourcePosition} needs its tracking Issue`);
    }
  }

  // Rewrite the checklist one item line at a time, keeping headings and every other line verbatim.
  const lines = checklist.split('\n');
  const out = [];
  let index = 0;
  for (const line of lines) {
    const { entries, unresolved } = parseChecklist(line);
    if (entries.length + unresolved.length === 0) {
      out.push(line);
      continue;
    }
    const previous = beforeRows[index];
    if (replace.has(index)) out.push(checkboxLine(replace.get(index), previous.sourceKey));
    else if (lift.has(index)) out.push(liftedLine(lift.get(index), previous.sourceKey));
    else if (!omit.has(index)) out.push(line);
    if (insert.has(index)) {
      const op = insert.get(index);
      out.push(`## ${op.section}`);
      for (const row of op.rows) {
        out.push(checkboxLine(row, previous.sourceKey == null ? null : String(row.sourcePosition)));
      }
    }
    index += 1;
  }
  assert.equal(index, beforeRows.length, 'Could not address the published checklist line by line');
  const nextChecklist = out.join('\n');
  if (plan.approved.checklistSha256) {
    assert.equal(sha256(nextChecklist), plan.approved.checklistSha256,
      'Correction does not write the approved authored checklist');
  }

  // Build the expected successor rows, then hold the reparsed checklist to them exactly.
  const plannedRows = [];
  for (const [at, row] of beforeRows.entries()) {
    if (replace.has(at)) plannedRows.push({ at, op: replace.get(at), section: row.section });
    else if (lift.has(at)) plannedRows.push({ at, lifted: lift.get(at), row });
    else if (!omit.has(at)) plannedRows.push({ at, row });
    if (insert.has(at)) {
      const op = insert.get(at);
      for (const inserted of op.rows) plannedRows.push({ op: inserted, section: op.section });
    }
  }
  const after = parse(plan.id, nextChecklist);
  const afterRows = ordered(after);
  assert.equal(afterRows.length, plannedRows.length, 'Correction changed the checklist length unexpectedly');
  assert.equal(afterRows.length, plan.approved.count, 'Correction does not produce the approved count');
  const oldToNew = new Map();
  const liftedItems = new Map();
  const items = [];
  const receipts = [];
  for (const [at, planned] of plannedRows.entries()) {
    const row = afterRows[at];
    if (planned.lifted) {
      // Only the address changes: the comic keeps its identity, title, section, occurrence and checkmark.
      const { findOnly, ...held } = planned.row;
      assert.equal(findOnly, true, `Lifted row at ${planned.at} was not held`);
      assert.deepEqual(row, Object.fromEntries(Object.entries({ ...held, url: planned.lifted.url, index: at })
        .filter(([, value]) => value !== undefined)), `Correction did not write the lifted row at ${planned.at}`);
      const { findOnly: wasHeld, ...item } = published.items[planned.at];
      assert.equal(wasHeld, true, `Lifted item at ${planned.at} was not held`);
      liftedItems.set(at, { ...item, url: planned.lifted.url });
      items.push(liftedItems.get(at));
      continue;
    }
    if (planned.row) {
      assert.deepEqual(row, { ...planned.row, index: at }, `Correction changed an unreviewed checklist row at ${planned.at}`);
      oldToNew.set(planned.at, at);
      items.push(published.items[planned.at]);
      continue;
    }
    const { op } = planned;
    assert.ok(row.issueId === op.issueId && row.url === op.url && row.title === op.title
      && (row.appViewer ?? null) === (op.identityEvidence === SERVICE_IDENTITY ? op.appViewer : null)
      && (row.section ?? null) === (planned.section ?? null)
      && (row.identityEvidenceKind ?? null) === (op.identityEvidence === OWNER_CONFIRMED ? OWNER_CONFIRMED : null),
    `Correction did not write the reviewed row at ${at}`);
    items.push(row);
    if (op.identityEvidence === PROVIDER_DETAIL) receipts.push({ at, op });
  }

  const ids = receipts.map(({ op }) => op.issueId);
  if (ids.length) assert.ok(metadataCacheDir, 'Correction requires the reviewed provider detail receipts');
  const { meta, records } = ids.length
    ? await loadCachedMetadata(ids, metadataCacheDir)
    : { meta: new Map(), records: new Map() };
  const dateCorrections = await loadDateCorrections({ id: plan.id }, after.entries);
  for (const [at, planned] of plannedRows.entries()) {
    if (planned.row) continue;
    const { op } = planned;
    const entry = afterRows[at];
    if (op.identityEvidence === OWNER_CONFIRMED || op.identityEvidence === SERVICE_IDENTITY) {
      items[at] = vendorIssueItem(entry, {}, { orderId: plan.id });
      continue;
    }
    assert.ok(meta.has(op.issueId) && records.get(op.issueId).bodySha256 === op.metadataBodySha256,
      `Correction needs the reviewed successful detail receipt for issue ${op.issueId}`);
    const detail = meta.get(op.issueId);
    assert.equal(cleanText(detail.title), op.title, `Provider detail for issue ${op.issueId} names another comic`);
    items[at] = vendorIssueItem(entry, detail, { orderId: plan.id, correction: dateCorrections.get(op.issueId) });
  }

  const collections = published.sectionKind === 'reading-blocks'
    ? 0 : new Set(items.map((item) => item.collectedIn).filter(Boolean)).size;
  const payload = applyVendorPayloadRevisions({
    ...published,
    generatedAt,
    count: items.length,
    collections,
    placeholders: after.unresolved.length,
    unresolved: after.unresolved,
    items,
  }, path.basename(plan.payloadFile));

  assert.deepEqual(payload.unresolved, published.unresolved
    .filter((row) => oldToNew.has(row.index))
    .map((row) => ({ ...row, index: oldToNew.get(row.index) })),
  'Correction changed unresolved rows outside its reviewed slots');
  for (const [oldIndex, newIndex] of oldToNew) {
    assert.deepEqual(payload.items[newIndex], published.items[oldIndex], `Correction changed a published item at index ${oldIndex}`);
  }
  for (const [at, item] of liftedItems) {
    assert.deepEqual(payload.items[at], item, `Correction changed more than the address of the lifted item at ${at}`);
  }
  assert.equal(new Set(payload.items.map((item) => item.issueId)).size, payload.items.length,
    'Correction would duplicate an issue id');
  assert.equal(payload.count, plan.approved.count, 'Correction does not produce the approved count');
  assert.equal(vectorDigest(payload.items), plan.approved.vectorDigest, 'Correction does not produce the approved vector');
  return { checklist: nextChecklist, payload, vectorDigest: vectorDigest(payload.items) };
}
