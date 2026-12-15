#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseChecklist } from '../src/js/lib/markdown.js';
import { writeOutputsAtomically } from './vendor-orders.mjs';
import { GCD_LICENSED_FILES } from './lib/gcd-issue-records.mjs';
import { isBoundLine, loadProviderGcdRows, withProviderGcdDetails } from './lib/provider-gcd-details.mjs';

// Applies one list's recorded Grand Comics Database details to its published payload, offline.
// Re-vendoring the list would ask the provider again for every comic in it, so this changes only the
// bound comic in the pinned payload and leaves every other byte as it was. The vendor run applies
// the same records, so a later rebuild keeps them. A second run refuses, because the comic then
// already has details.
export function applyProviderGcdDetails({ order, payload, checklist, rows }) {
  const { entries, unresolved } = parseChecklist(checklist);
  const shareAlike = GCD_LICENSED_FILES.includes(`src/data/${order.out}`);
  const items = [...payload.items];
  if (items.length !== entries.length + unresolved.length) throw new Error(`${order.id}: the payload and its checklist disagree`);
  for (const [issueId, bound] of rows) {
    const lines = entries.filter((entry) => String(entry.issueId) === issueId);
    if (lines.length !== 1 || !isBoundLine(lines[0], entries, bound)) {
      throw new Error(`${order.id}: issue ${issueId} is not at the line its Grand Comics Database record names`);
    }
    const at = lines[0].index;
    if (String(items[at]?.issueId) !== issueId) throw new Error(`${order.id}: the payload holds another comic at line ${at}`);
    items[at] = withProviderGcdDetails(items[at], bound.fields, { orderId: order.id, shareAlike });
  }
  return { ...payload, items };
}

export async function main(argv = process.argv.slice(2)) {
  const only = argv.length === 1 && argv[0].startsWith('--only=') ? argv[0].slice('--only='.length) : null;
  const rows = loadProviderGcdRows().get(only ?? '');
  if (!rows) throw new Error('--only must name one list with recorded Grand Comics Database details');
  const manifest = JSON.parse(await readFile(path.join('src', 'data', 'curated-lists.json'), 'utf8'));
  const order = manifest.lists.find((entry) => entry.id === only);
  const payloadPath = path.join('src', 'data', order.out);
  const [payload, checklist] = await Promise.all([
    readFile(payloadPath, 'utf8').then(JSON.parse),
    readFile(path.join('src', 'data', 'orders', order.sourceFile), 'utf8'),
  ]);
  const result = applyProviderGcdDetails({ order, payload, checklist, rows });
  await writeOutputsAtomically([{ path: payloadPath, content: `${JSON.stringify(result, null, 2)}\n` }]);
  console.log(`${order.id}: Grand Comics Database details applied to ${rows.size} comic${rows.size === 1 ? '' : 's'}`);
  return result;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
