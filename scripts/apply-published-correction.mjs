#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeOutputsAtomically } from './vendor-orders.mjs';
import {
  PUBLISHED_CORRECTION_ROUTES, assertApprovedForApply, preparePublishedCorrection, publishedChecklistInput,
} from './lib/published-corrections.mjs';

// Applies one reviewed published correction from PUBLISHED_CORRECTION_ROUTES. One guide per run,
// so a refusal on one route cannot leave another half written. Provider receipts default to the
// retained records beside the plan, so a rerun never needs the network.
export function parseArgs(argv) {
  const options = { only: null, metadataCacheDir: null, generatedAt: null };
  for (const arg of argv) {
    const [flag, value] = arg.split(/=(.*)/su);
    if (flag === '--only' && value) options.only = value;
    else if (flag === '--metadata-cache' && value) options.metadataCacheDir = value;
    else if (flag === '--generated-at' && value) options.generatedAt = value;
    else throw new Error(`Unknown or empty option: ${arg}`);
  }
  if (!options.only || !Object.hasOwn(PUBLISHED_CORRECTION_ROUTES, options.only)) {
    throw new Error(`--only must name one of: ${Object.keys(PUBLISHED_CORRECTION_ROUTES).join(', ')}`);
  }
  return options;
}

export async function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  const route = PUBLISHED_CORRECTION_ROUTES[options.only];
  const plan = JSON.parse(await readFile(route.plan, 'utf8'));
  assertApprovedForApply(plan);
  const [payloadBytes, writtenChecklist, serviceMappingBytes] = await Promise.all([
    readFile(plan.payloadFile), readFile(plan.checklistFile),
    (route.serviceViewers || route.heldLifts) ? readFile(path.join('scripts', 'data', 'cbh-mappings', `${plan.id}.json`)) : null,
  ]);
  const { checklistBytes, authored } = publishedChecklistInput(plan, writtenChecklist);
  const result = await preparePublishedCorrection({
    payloadBytes,
    checklistBytes,
    plan,
    route,
    serviceMappingBytes,
    metadataCacheDir: options.metadataCacheDir ?? path.join(path.dirname(route.plan), 'metadata-cache'),
    generatedAt: options.generatedAt ?? new Date().toISOString(),
  });
  // An already authored checklist is the approved one, so only the payload is projected.
  await writeOutputsAtomically([
    { path: plan.payloadFile, content: `${JSON.stringify(result.payload, null, 2)}\n` },
    ...(authored ? [] : [{ path: plan.checklistFile, content: result.checklist }]),
  ]);
  console.log(`${plan.id}: ${result.payload.count} rows, vector ${result.vectorDigest}`);
  return result;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
