import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { digestCanonicalJson } from '../../scripts/lib/cbh-inventory.mjs';
import { resolvedPlaceholderDescriptionLayer } from '../../scripts/lib/description-revisions.mjs';
import { xmenEraReplacements } from './xmen-era-history.mjs';
import { beforeGalaOrders } from './gala-correction-history.mjs';
import {
  beforeEmperorDoomCatalogEntry, beforeEmperorDoomIssueIds, beforeEmperorDoomManifestEntry, beforeEmperorDoomOrders,
  beforeEmperorDoomText,
} from './emperor-doom-history.mjs';

// Item F's four pinned plans change published payloads in place, so the library census moves by
// exactly what their operations say. The X-Men era guides already measure their own placeholders
// live, so a plan for one of them adds nothing here beyond the entry that stops carrying gaps.
// Later plans, such as the Emperor Doom insertions, have their own history and are not item F.
// The Secret Wars hold lift moves only addresses and holds, never an identity, count or gap, so
// no history replay has anything of it to undo.
// Every plan directory must still belong to a known history, keyed by its directory name as well
// as its id, so a stray copy or an unclassified plan fails here rather than dropping out unseen.
const base = new URL('../../scripts/data/cbh-source-ledgers/', import.meta.url);
const all = readdirSync(base).filter((name) => name.endsWith('-published-correction-v1'))
  .map((name) => ({ name, plan: JSON.parse(readFileSync(new URL(`${name}/correction-plan.json`, base), 'utf8')) }));
for (const { name, plan } of all) {
  assert.equal(name, `${plan.id}-published-correction-v1`, `${name}: directory names its own plan`);
}
const plans = all.map(({ plan }) => plan).filter((plan) => plan.approved.reapproval === 'F-published-corrections');
assert.equal(plans.length, 4, 'Item F carries exactly four pinned published corrections.');
assert.deepEqual(all.filter(({ plan }) => !plans.includes(plan))
  .map(({ name, plan }) => `${name}:${plan.id}:${plan.approved.reapproval}`).sort(), [
  'moon-knight-reading-order-published-correction-v1:moon-knight-reading-order:emperor-doom-published-corrections',
  'secret-wars-2015-event-tie-ins-published-correction-v1:secret-wars-2015-event-tie-ins:secret-wars-hold-lift',
  'the-55-best-marvel-comics-of-the-1980s-published-correction-v1:the-55-best-marvel-comics-of-the-1980s:emperor-doom-published-corrections',
], 'Every published correction plan belongs to a known history.');

const eraIds = new Set(xmenEraReplacements.values());
const kinds = (plan, kind) => plan.operations.filter((op) => op.kind === kind);
const rowsOf = (plan) => plan.before.count;
const delta = plans.reduce((total, plan) => {
  const replaced = kinds(plan, 'replace').length;
  const omitted = kinds(plan, 'omit').length;
  const inserted = kinds(plan, 'insert').reduce((sum, op) => sum + op.rows.length, 0);
  assert.equal(rowsOf(plan) - omitted + inserted, plan.approved.count, `${plan.id}: operations reach the approved count`);
  const omittedPlaceholders = kinds(plan, 'omit').filter((op) => op.previousIssueId < 0).length;
  const placeholdersAfter = plan.before.placeholders - replaced - omittedPlaceholders;
  const live = eraIds.has(plan.id);
  return {
    complete: total.complete + (live ? 0 : replaced + inserted - (omitted - omittedPlaceholders)),
    placeholders: total.placeholders + (live ? 0 : replaced + omittedPlaceholders),
    items: total.items + inserted - omitted - (live ? inserted - omitted : 0),
    clearedEntries: total.clearedEntries + (plan.before.placeholders > 0 && placeholdersAfter === 0 ? 1 : 0),
  };
}, { complete: 0, placeholders: 0, items: 0, clearedEntries: 0 });

export const publishedCorrectionDelta = Object.freeze(delta);

// Earlier reviews and pins saw these four guides as published before item F. Projection accepts
// only these plans, pinned by digest, and the vectors they produce, which content-authority review
// a8ac8af0 signed. A plan's own claim is never trusted, so a changed row or a re-written plan cannot
// be projected back onto a signed history.
const SIGNED = new Map([
  ['the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order', [
    '8d5da1ca38e426d7c18190a49a29e54e6c602c46348dc3ce98f79ced49ab6dab',
    '46310d4901cb14d64e05803c7c2123ea365810760de76bed61387e253e5aba03']],
  ['wolverine-reading-order', [
    '8daf151778bfdc71f2d7d21b8b0efa20e42813fbe07da702c28a31855ef9a21b',
    '374388a57a60586b711ae6829a194c20137ef24e3a73b55001aa8ac23900f74d']],
  ['wolverine-best-of', [
    '0fdfb1e1002826e610420c3d4e20487385d6e37b06e0f410c10313f764aab345',
    'c55b8c4e03d317028d802f95779610e560c09cd77763b6f42171e6c39c641792']],
  ['xmen-claremont-era', [
    'db467d2fbaf057668daccf6d37644dec56df9ad5e2d3b37a656d657f57714dfd',
    '79e99b0c69b79954c3a5aef7f7098413ab995002e073d45adcdc9e0d61a7b4c3']],
]);
// The commit before item F was applied, and the commit that applied it.
const BEFORE_F_COMMIT = '551b65859a901d479584f73c8f57c7b7f992866c';
const ITEM_F_COMMIT = '8ba9e9a110b3dc7b78df420b1fdc4c2a1fba3695';
const root = fileURLToPath(new URL('../..', import.meta.url));
const show = (file, commit) => execFileSync('git', ['show', `${commit}:${file}`], {
  cwd: root, encoding: 'utf8', maxBuffer: 64 << 20,
}).replace(/\r\n/g, '\n');
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const ids = (items) => items.map((item) => item.issueId);

function signedPlan(id) {
  const signed = SIGNED.get(id);
  assert.ok(signed, `${id} has no pinned item F correction`);
  const plan = plans.find((row) => row.id === id);
  assert.equal(digestCanonicalJson(plan), signed[0], `${id}: correction plan differs from the pinned plan`);
  assert.equal(plan.approved.vectorDigest, signed[1], `${id}: plan claims a vector that was not signed`);
  return plan;
}
assert.deepEqual(plans.map(({ id }) => id).sort(), [...SIGNED.keys()].sort());

// The guide's issue vector after its pinned plan, from the vector published before it.
export function afterPublishedCorrectionIssueIds(id, before) {
  const plan = signedPlan(id);
  assert.equal(digestCanonicalJson(before), plan.before.vectorDigest, `${id}: not the vector item F corrected`);
  const replace = new Map(kinds(plan, 'replace').map((op) => [op.index, op]));
  const omit = new Set(kinds(plan, 'omit').map((op) => op.index));
  const insert = new Map(kinds(plan, 'insert').map((op) => [op.afterIndex, op]));
  const after = [];
  before.forEach((issueId, index) => {
    if (!omit.has(index)) {
      const op = replace.get(index);
      if (op) assert.equal(issueId, op.previousIssueId, `${id}: slot ${index} is not the signed placeholder`);
      after.push(op ? op.issueId : issueId);
    }
    for (const row of insert.get(index)?.rows ?? []) after.push(row.issueId);
  });
  assert.equal(digestCanonicalJson(after), SIGNED.get(id)[1], `${id}: projection misses the signed vector`);
  return after;
}

// The published payload or checklist text from before item F. Only the exact signed result maps
// back; text that already predates item F passes through unchanged.
export function beforePublishedCorrectionText(file, current) {
  // Emperor Doom arrived after item F and after every review these replays bind.
  const text = beforeEmperorDoomText(file, current);
  const name = path.posix.normalize(file.replace(/\\/g, '/'));
  const plan = plans.find((row) => row.payloadFile === name || row.checklistFile === name);
  if (!plan) return text;
  signedPlan(plan.id);
  const payload = name === plan.payloadFile;
  const lf = text.replace(/\r\n/g, '\n');
  const beforeText = show(name, BEFORE_F_COMMIT);
  assert.equal(sha256(beforeText), payload ? plan.before.payloadSha256 : plan.before.checklistSha256);
  if (lf === beforeText) return text;
  if (payload) {
    const after = ids(JSON.parse(lf).items);
    assert.equal(digestCanonicalJson(after), SIGNED.get(plan.id)[1], `${plan.id}: payload is not the signed item F result`);
    assert.deepEqual(after, afterPublishedCorrectionIssueIds(plan.id, ids(JSON.parse(beforeText).items)));
  } else {
    assert.equal(lf, show(name, ITEM_F_COMMIT), `${plan.id}: checklist is not the signed item F result`);
  }
  return beforeText;
}

// The issue vector published before item F, for the signed item F vector only. Any other vector,
// including one from before item F, passes through for the older history helpers to judge.
const beforeVectors = new Map();
export function beforePublishedCorrectionIssueIds(id, later) {
  const current = beforeEmperorDoomIssueIds(id, later);
  if (!SIGNED.has(id)) return current;
  const numbers = current.map(Number);
  if (digestCanonicalJson(numbers) !== SIGNED.get(id)[1]) return current;
  const plan = signedPlan(id);
  if (!beforeVectors.has(id)) {
    const before = ids(JSON.parse(show(plan.payloadFile, BEFORE_F_COMMIT)).items);
    assert.deepEqual(afterPublishedCorrectionIssueIds(id, before), numbers);
    beforeVectors.set(id, before);
  }
  const before = beforeVectors.get(id);
  return typeof current[0] === 'string' ? before.map(String) : [...before];
}

// Library orders keyed by either `id` or `orderId`, with each signed item F vector restored.
export function beforePublishedCorrectionOrders(orders) {
  return beforeGalaOrders(beforeEmperorDoomOrders(orders)).map((order) => {
    const id = order.orderId ?? order.id;
    const issueIds = beforePublishedCorrectionIssueIds(id, order.issueIds);
    return issueIds === order.issueIds ? order : { ...order, issueIds };
  });
}

// The catalog card from before item F: only the fields a pinned plan moves may differ.
const MOVED = ['count', 'placeholderCount', 'ownerConfirmedIdentityCount', 'collections', 'updatedAt'];
// A curated guide registered after item F can sit wholly inside a signed guide, which lists it in
// contains. That link belongs to the later guide, so the replay drops it and nothing else.
const laterGuideIds = new Set(JSON.parse(readFileSync(
  new URL('../fixtures/curated-guide-additions.json', import.meta.url), 'utf8')).guides.map(({ id }) => id));
let beforeCatalog;
export function beforePublishedCorrectionCatalogEntry(later) {
  const current = beforeEmperorDoomCatalogEntry(later);
  if (!SIGNED.has(current.id)) return current;
  // #634 deleted the placeholder sentence after item F resolved those rows, so undo it first.
  const entry = resolvedPlaceholderDescriptionLayer.undoEntry(current);
  const plan = signedPlan(entry.id);
  beforeCatalog ??= JSON.parse(show('src/data/catalog.json', BEFORE_F_COMMIT));
  const card = beforeCatalog.lists.find(({ id }) => id === entry.id);
  // Readers that replay a manifest add the payload file as out, so it may stand beside the card only
  // when it names that card's own file, as the other catalog histories accept.
  if (Object.hasOwn(entry, 'out')) assert.equal(entry.out, card.file, `${entry.id}: out is not the card's file`);
  const previous = Object.hasOwn(entry, 'out') ? { ...card, out: entry.out } : card;
  if (JSON.stringify(entry) === JSON.stringify(previous)) return entry;
  assert.equal(entry.count, plan.approved.count, `${entry.id}: card count is not the signed item F result`);
  const inverse = { ...entry };
  if (Array.isArray(entry.contains)) {
    inverse.contains = entry.contains.filter((id) => !laterGuideIds.has(id) || previous.contains?.includes(id));
  }
  for (const key of MOVED) {
    if (Object.hasOwn(previous, key)) inverse[key] = previous[key];
    else delete inverse[key];
  }
  assert.deepEqual(inverse, previous, `${entry.id}: item F moved a card field it does not own`);
  return inverse;
}

export function beforePublishedCorrectionCatalog(catalog) {
  return { ...catalog, lists: catalog.lists.map(beforePublishedCorrectionCatalogEntry) };
}

// A manifest list with its expected count from before item F. Only the signed approved count is
// moved back, so a count edited for any other reason still reaches the history that judges it.
export function beforePublishedCorrectionManifestEntry(later) {
  const current = beforeEmperorDoomManifestEntry(later);
  if (!SIGNED.has(current.id)) return current;
  const entry = resolvedPlaceholderDescriptionLayer.undoEntry(current);
  if (entry.expect == null) return entry;
  const plan = signedPlan(entry.id);
  if (entry.expect !== plan.approved.count || plan.before.count === plan.approved.count) return entry;
  return { ...entry, expect: plan.before.count };
}

export function beforePublishedCorrectionManifest(manifest) {
  return { ...manifest, lists: manifest.lists.map(beforePublishedCorrectionManifestEntry) };
}
