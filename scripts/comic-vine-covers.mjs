// Fills missing covers from Comic Vine at maintenance time (#1862). The app never calls Comic Vine's
// API; it only loads the cover addresses this writes into src/data/comicVineCovers.js.
//
//   node scripts/comic-vine-covers.mjs plan  [--cache <dir>]
//   node scripts/comic-vine-covers.mjs fetch --cache <dir> --max-requests <n>
//   node scripts/comic-vine-covers.mjs build --cache <dir>
//
// `plan` and `build` read only local files. `fetch` is the one step that touches the network, and
// only with the owner's key in COMIC_VINE_API_KEY. The key is taken out of the environment before
// anything else runs, is never printed or written, and every recorded request keeps its parameters
// without it. Requests are serial, at least 31 seconds apart (about 116 an hour, under Comic Vine's
// 200 per resource per hour), never retried, and the run stops at the first refusal, throttle,
// challenge, redirect or timeout. Each response is cached outside the repository with only the
// fields the match needs, as the terms ask, and a cached request is never sent again, so a stopped
// run resumes where it left off rather than repeating anything.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve, isAbsolute } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { normalizeCover } from '../src/js/lib/model.js';
import {
  coverCandidates, comparableName, matchIssues, pickVolume, renderModule,
} from './lib/comic-vine-match.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const MODULE_PATH = join(ROOT, 'src', 'data', 'comicVineCovers.js');
const API = 'https://comicvine.gamespot.com/api';
const GAP_MS = 31_000;
const PAGE = 100;
// Every page of a search is read, because a common name such as Fantastic Four returns over 400
// volumes and a second exact match could sit on any of them. Past this many pages it stays blank.
const VOLUME_PAGES = 20;
const USER_AGENT = 'RecapPage-maintainer/1.0 (+https://github.com/raymond-nassar/recap-page; free non-commercial project)';
const VOLUME_FIELDS = 'id,name,start_year,publisher,count_of_issues';
const ISSUE_FIELDS = 'id,issue_number,store_date,cover_date,image,site_detail_url';

export function bundledRows(root = ROOT) {
  const dir = join(root, 'src', 'data');
  const byId = new Map();
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
    let payload;
    try { payload = JSON.parse(readFileSync(join(dir, name), 'utf8')); } catch { continue; }
    if (!Array.isArray(payload?.items)) continue;
    for (const item of payload.items) {
      const id = Number(item?.issueId ?? item?.id);
      if (!Number.isSafeInteger(id) || id === 0 || typeof item?.title !== 'string') continue;
      if (!byId.has(id)) byId.set(id, []);
      byId.get(id).push(item);
    }
  }
  return byId;
}

export function candidatesFrom(root = ROOT) {
  return coverCandidates(bundledRows(root), { hasCover: (row) => normalizeCover(row.cover) !== null });
}

// One volume search per distinct name, shared by every start year that uses it.
export function volumeTargets(candidates) {
  const targets = new Map();
  for (const c of candidates) {
    const key = `${comparableName(c.volume.name)}|${c.volume.startYear}`;
    if (!targets.has(key)) targets.set(key, { ...c.volume, query: c.volume.name, candidates: [] });
    targets.get(key).candidates.push(c);
  }
  return [...targets.values()].sort((a, b) => a.query.localeCompare(b.query) || a.startYear - b.startYear);
}

function requestKey(path, params) {
  const sorted = Object.keys(params).sort().map((k) => [k, String(params[k])]);
  return createHash('sha256').update(JSON.stringify([path, sorted])).digest('hex').slice(0, 24);
}

function cacheDir(args) {
  const dir = resolve(args.cache ?? join(homedir(), '.mrt-comic-vine-cache'));
  const inside = relative(ROOT, dir);
  if (!inside.startsWith('..') && !isAbsolute(inside)) {
    throw new Error('The cache must live outside the repository, so no Comic Vine response can be committed.');
  }
  return dir;
}

function readCached(dir, path, params) {
  const file = join(dir, `${requestKey(path, params)}.json`);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).body : null;
}

// Only what the match reads. The rest of each reply is dropped before anything is written.
function minimal(path, body) {
  const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o?.[k] !== undefined).map((k) => [k, o[k]]));
  const results = (body.results ?? []).map((r) => (path === '/volumes/'
    ? { ...pick(r, ['id', 'name', 'start_year', 'count_of_issues']), publisher: r.publisher ? { name: r.publisher.name } : null }
    : { ...pick(r, ['id', 'issue_number', 'store_date', 'cover_date', 'site_detail_url']),
      image: r.image?.super_url ? { super_url: r.image.super_url } : null }));
  return { number_of_total_results: body.number_of_total_results, results };
}

// Walks the same requests `fetch` would make, answering from the cache where it can, and reports
// what is still needed. With `send`, the missing ones are made one at a time.
async function walk(args, send) {
  const dir = cacheDir(args);
  const { candidates, excluded } = candidatesFrom();
  const targets = volumeTargets(candidates);
  const queries = [...new Set(targets.map((t) => t.query))];
  const stats = { candidates: candidates.length, excluded, volumeTargets: targets.length, queries: queries.length,
    cachedRequests: 0, missingRequests: 0 };
  const get = async (path, params) => {
    const cached = readCached(dir, path, params);
    if (cached) { stats.cachedRequests += 1; return cached; }
    stats.missingRequests += 1;
    return send ? send(dir, path, params) : null;
  };
  const volumesByQuery = new Map();
  for (const query of queries) {
    const results = [];
    let read = false;
    let truncated = false;
    for (let page = 0; page < VOLUME_PAGES; page += 1) {
      const body = await get('/volumes/', { filter: `name:${query}`, field_list: VOLUME_FIELDS, sort: 'id:asc', limit: PAGE, offset: page * PAGE });
      if (!body) break;
      results.push(...body.results);
      if ((page + 1) * PAGE >= body.number_of_total_results) { read = true; break; }
      if (page === VOLUME_PAGES - 1) { read = true; truncated = true; }
    }
    volumesByQuery.set(query, { results, read, truncated });
  }
  const outcomes = [];
  for (const target of targets) {
    const found = volumesByQuery.get(target.query);
    if (!found?.read) { outcomes.push({ target, status: 'volume-not-read' }); continue; }
    // A name with more volumes than were read could hide a second match, so it stays blank.
    if (found.truncated) { outcomes.push({ target, status: 'volume-truncated' }); continue; }
    const picked = pickVolume(found.results, target);
    if (picked.status !== 'exact') { outcomes.push({ target, status: `volume-${picked.status}` }); continue; }
    const pages = Math.max(1, Math.ceil(Number(picked.volume.count_of_issues ?? 0) / PAGE));
    const issues = [];
    let read = true;
    for (let page = 0; page < pages; page += 1) {
      const body = await get('/issues/', { filter: `volume:${picked.volume.id}`, field_list: ISSUE_FIELDS,
        sort: 'id:asc', limit: PAGE, offset: page * PAGE });
      if (!body) { read = false; continue; }
      issues.push(...body.results);
    }
    if (!read) { outcomes.push({ target, status: 'issues-not-read', pages }); continue; }
    outcomes.push({ target, status: 'read', ...matchIssues(target.candidates, issues) });
  }
  stats.volumesNotRead = outcomes.filter((o) => o.status === 'volume-not-read').length;
  return { stats, outcomes };
}

function readKey() {
  const key = process.env.COMIC_VINE_API_KEY ?? '';
  delete process.env.COMIC_VINE_API_KEY;
  if (!/^[0-9a-f]{40}$/.test(key)) throw new Error('COMIC_VINE_API_KEY is missing or not in the expected shape. Nothing was sent.');
  return key;
}

export function sender(key, maxRequests, { gapMs = GAP_MS, fetchImpl = (...a) => fetch(...a) } = {}) {
  let sent = 0;
  let last = 0;
  const redact = (text) => String(text).split(key).join('[redacted]');
  return {
    get sent() { return sent; },
    async send(dir, path, params) {
      if (sent >= maxRequests) throw Object.assign(new Error(`Stopped at the cap of ${maxRequests} requests.`), { cap: true });
      const wait = last + gapMs - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      last = Date.now();
      sent += 1;
      const url = new URL(API + path);
      for (const [k, v] of Object.entries({ ...params, format: 'json' })) url.searchParams.set(k, String(v));
      url.searchParams.set('api_key', key);
      const label = `#${sent} ${path} ${JSON.stringify(params)}`;
      let res;
      try {
        res = await fetchImpl(url, { headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
          redirect: 'manual', signal: AbortSignal.timeout(20_000) });
      } catch (error) {
        // The caught error is dropped on purpose: a fetch failure can carry the request address,
        // which holds the key, and a cause would be printed with it.
        // eslint-disable-next-line preserve-caught-error
        throw new Error(redact(`${label}: no response (${error.name}). Stopped; nothing is retried.`));
      }
      const type = res.headers.get('content-type') ?? '';
      if (res.status !== 200 || !/json/i.test(type)) {
        await res.body?.cancel().catch(() => {});
        throw new Error(`${label}: HTTP ${res.status} ${type}. Stopped; nothing is retried.`);
      }
      let body;
      try { body = await res.json(); } catch { throw new Error(`${label}: unreadable reply. Stopped.`); }
      if (body.status_code !== 1) throw new Error(`${label}: refused (status_code ${body.status_code}). Stopped.`);
      const kept = minimal(path, body);
      writeFileSync(join(dir, `${requestKey(path, params)}.json`),
        redact(JSON.stringify({ path, params, at: new Date().toISOString(), body: kept })));
      console.log(`${label}: ${kept.results.length} of ${kept.number_of_total_results}`);
      return kept;
    },
  };
}

function summarize(outcomes) {
  const tally = {};
  let matched = 0;
  for (const o of outcomes) {
    tally[o.status] = (tally[o.status] ?? 0) + o.target.candidates.length;
    if (o.status !== 'read') continue;
    matched += o.matches.length;
    for (const s of o.skipped) tally[`skip:${s.reason}`] = (tally[`skip:${s.reason}`] ?? 0) + 1;
  }
  return { matched, byOutcome: tally };
}

function parseArgs(argv) {
  const args = { command: argv[0] };
  for (let i = 1; i < argv.length; i += 1) {
    const m = /^--([a-z-]+)$/.exec(argv[i]);
    if (!m) throw new Error(`Unexpected argument ${argv[i]}`);
    args[m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = argv[i + 1];
    i += 1;
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.command === 'plan') {
    const { stats, outcomes } = await walk(args, null);
    console.log(JSON.stringify({ ...stats, ...summarize(outcomes) }, null, 2));
    return;
  }
  if (args.command === 'fetch') {
    const max = Number(args.maxRequests);
    if (!Number.isSafeInteger(max) || max < 1) throw new Error('--max-requests is required.');
    const key = readKey();
    mkdirSync(cacheDir(args), { recursive: true });
    const s = sender(key, max);
    try {
      await walk(args, s.send);
    } finally {
      console.log(`Requests sent this run: ${s.sent}`);
    }
    return;
  }
  if (args.command === 'build') {
    const { stats, outcomes } = await walk(args, null);
    if (stats.missingRequests) throw new Error(`${stats.missingRequests} requests are not cached yet. Run fetch first.`);
    const matches = outcomes.flatMap((o) => (o.status === 'read' ? o.matches : []));
    writeFileSync(MODULE_PATH, renderModule(matches, { generatedFrom: 'Comic Vine API replies cached outside the repository' }));
    console.log(JSON.stringify({ ...stats, ...summarize(outcomes), written: matches.length }, null, 2));
    return;
  }
  throw new Error('Use plan, fetch or build.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
