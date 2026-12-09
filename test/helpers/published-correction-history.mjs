import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { xmenEraReplacements } from './xmen-era-history.mjs';

// Item F's four signed plans change published payloads in place, so the library census moves by
// exactly what their operations say. The X-Men era guides already measure their own placeholders
// live, so a plan for one of them adds nothing here beyond the entry that stops carrying gaps.
const base = new URL('../../scripts/data/cbh-source-ledgers/', import.meta.url);
const plans = readdirSync(base).filter((name) => name.endsWith('-published-correction-v1'))
  .map((name) => JSON.parse(readFileSync(new URL(`${name}/correction-plan.json`, base), 'utf8')));
assert.equal(plans.length, 4, 'Item F carries exactly four signed published corrections.');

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
