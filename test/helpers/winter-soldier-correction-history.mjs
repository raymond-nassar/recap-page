import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { digestCanonicalJson } from '../../scripts/lib/cbh-inventory.mjs';

const planUrl = new URL(
  '../../scripts/data/cbh-source-ledgers/winter-soldier-bucky-barnes-reading-order-identity-correction-v1/gap-delta-plan.json',
  import.meta.url,
);
const { planDigest, ...plan } = JSON.parse(readFileSync(planUrl, 'utf8'));
assert.equal(digestCanonicalJson(plan), planDigest);

// Issue 504: the reviewed source gap becomes the viewer-only record Secret Wars already carries, so
// each replacement retires one placeholder and adds one empty record without adding a distinct id.
export const winterSoldierServiceRecords = plan.replacements;
assert.ok(winterSoldierServiceRecords.every(({ previousIssueId, serviceIdentity }) =>
  previousIssueId < 0 && serviceIdentity?.providerIssueId === null));

export const winterSoldierListId = plan.id;

// Library digests frozen before issue 504 hold the placeholder, so only the reviewed slot reverses.
export function beforeWinterSoldierCorrectionIssueIds(ids) {
  const before = ids.map(String);
  for (const { index, previousIssueId, issueId } of winterSoldierServiceRecords) {
    assert.ok([String(issueId), String(previousIssueId)].includes(before[index]),
      'Winter Soldier history accepts only the captured placeholder or the exact reviewed correction.');
    before[index] = String(previousIssueId);
  }
  return before;
}

export function beforeWinterSoldierCorrectionOrders(orders) {
  return orders.map((order) => {
    if ((order.id ?? order.orderId) !== winterSoldierListId) return order;
    const numeric = typeof order.issueIds[0] === 'number';
    const ids = beforeWinterSoldierCorrectionIssueIds(order.issueIds);
    return { ...order, issueIds: numeric ? ids.map(Number) : ids };
  });
}

// The last commit that wrote the payload before issue 504; the plan pins its bytes.
const priorPayloadCommit = 'ef870641eaa3d9f4956415c981b170285a93f49e';
const payloadFile = 'src/data/winter_soldier_bucky_barnes_reading_order.json';
let priorText;
function priorPayloadText() {
  if (priorText) return priorText;
  const text = execFileSync('git', ['show', `${priorPayloadCommit}:${payloadFile}`], {
    cwd: fileURLToPath(new URL('../..', import.meta.url)), encoding: 'utf8', maxBuffer: 64 << 20,
  }).replace(/\r\n/g, '\n');
  assert.equal(createHash('sha256').update(text).digest('hex'), plan.payloadSha256);
  priorText = text;
  return text;
}

export function beforeWinterSoldierCorrectionPayloadText(file, text) {
  if (path.basename(file) !== path.basename(payloadFile)) return text;
  beforeWinterSoldierCorrectionIssueIds(JSON.parse(text).items.map(({ issueId }) => issueId));
  return priorPayloadText();
}

export function beforeWinterSoldierCorrectionCatalogEntry(entry) {
  if (entry.id !== winterSoldierListId) return entry;
  const n = winterSoldierServiceRecords.length;
  const prior = JSON.parse(priorPayloadText());
  if (entry.placeholderCount === prior.placeholders) return entry;
  assert.equal(entry.placeholderCount, prior.placeholders - n);
  assert.equal(entry.emptyRecordCount, n);
  return { ...entry, placeholderCount: prior.placeholders, emptyRecordCount: 0, updatedAt: prior.generatedAt };
}
