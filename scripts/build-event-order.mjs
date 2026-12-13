// Build-time generation of event reading orders from Marvel's own series metadata.
//
// A Marvel event is published as a main series plus a set of mini-series and one-shots that
// Marvel itself branded with the event's name. Those series, read in the order they were
// published, are a reading order. That is what this script writes: it is a restatement of
// Marvel's catalogue, not an editorial curation of it, which is why the orders it produces can
// ship here without borrowing anyone else's work.
//
// It emits a markdown checklist per event into src/data/orders/. The checklist is committed, so
// the order arrives as a reviewable diff rather than as an opaque blob, and `npm run vendor`
// pins it exactly like any hand-written order. Running this again only ever changes the orders
// whose upstream metadata changed.
//
//   node scripts/build-event-order.mjs                  # every event
//   node scripts/build-event-order.mjs civil-war        # one event
//   node scripts/build-event-order.mjs --dry-run        # print, write nothing
//   node scripts/build-event-order.mjs --audit          # check the audit trail is complete, then build
//
// What it does not do on its own: include crossover chapters published in ongoing titles that
// Marvel did not brand with the event name (Amazing Spider-Man #529-538 during Civil War). Those
// are a judgement call about which chapters of an unrelated run belong to an event, and the name
// filter cannot make it. An event adds them only through its `chapters` record, which names each
// issue, its source and the main-series issue that source reads it with. King in Black's Venom
// chapters arrive that way. Each list says which it does.
//
// It also emits a second, shorter checklist per event where one can be derived honestly. See the
// note above `essentialOrder`: it is the main series alone, and it is written only for the events
// whose main series opens the order.

import { readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createJsonFetcher } from './lib/fetch-json.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://marvel.emreparker.com/v1';
const ORDERS_DIR = join(ROOT, 'src', 'data', 'orders');

// Each event names the series Marvel branded with it, by id, because a name filter alone cannot
// tell an event apart from its own sequel, its facsimiles, its trade collections or its
// handbooks. `main` is the spine, used only to break ties between issues that shipped the same
// day so the main series is never read after the tie-in that reacts to it.
//
// `excluded` is the record of what the name filter matched and why it was rejected, so a future
// maintainer re-deriving a list can see that the omissions were decided rather than missed. It is
// not documentation: `--audit` re-runs the name filter against the live catalogue and fails if any
// series it matches is in neither list, because a record that claims to be complete and is not is
// the same failure as a reading order that is quietly missing issues.
export const EVENTS = [
  {
    id: 'house-of-m',
    name: 'House of M',
    file: 'house-of-m.md',
    main: 855,
    series: [
      855, // House of M (2005)
      875, // Spider-Man: House of M (2005)
      933, // Fantastic Four: House of M (2005)
      936, // Iron Man: House of M (2005)
      974, // Decimation: House of M - The Day After (2005)
    ],
    excluded: {
      'reference and primer books': [920],
      'published outside the event, as a later retrospective': [3065],
      'a different story of the same name': [19462, 20312, 42703, 5730, 7859],
      'trade collections': [1615, 28227],
      'What If?': [6376, 8949],
    },
  },
  {
    id: 'civil-war',
    name: 'Civil War',
    file: 'civil-war.md',
    main: 1067,
    series: [
      1067, // Civil War (2006 - 2007)
      1109, // Civil War: Front Line (2006 - 2007)
      1110, // Civil War: X-Men (2006)
      1114, // Civil War: Young Avengers & Runaways (2006)
      2316, // Civil War: Choosing Sides (2006)
      1150, // Civil War: War Crimes (2006)
      1158, // Civil War: The Return (2007)
      3904, // Civil War: The Confession (2007)
      1867, // Civil War: The Initiative (2007)
    ],
    excluded: {
      'reference and primer books': [1101, 1871],
      'a parody one-shot outside the main continuity': [1156],
      'Civil War II (2016), a different event': [
        21417, 21691, 21692, 20814, 21693, 21695, 22391, 21696, 20644, 22847, 22128, 21660, 21425,
      ],
      'facsimile reprints': [43627, 43628, 43629],
      'a 2020 retrospective one-shot, outside the 2006-2007 window': [27948],
      // Matches both this event's name filter and House of M's, so it has to be accounted for in
      // both maps: being excluded from one event says nothing about the other.
      'a 2008-2009 series set in the House of M reality, outside the window': [5730],
      'the Secret Wars (2015) Battleworld tie-in and its 2016 reissues': [19350, 20302, 20733, 20737],
      'film and all-ages adaptations': [21018, 21002, 21433, 21447, 23798],
      'trade collections': [2226, 2429, 2706, 2246, 8894],
      'What If?': [3914, 4592],
    },
  },
  {
    id: 'annihilation',
    name: 'Annihilation',
    file: 'annihilation.md',
    main: 3613,
    series: [
      1077, // Annihilation Prologue (2006)
      1078, // Annihilation: Silver Surfer (2006)
      1079, // Annihilation: Ronan (2006)
      1080, // Annihilation: Super-Skrull (2006)
      1081, // Annihilation: Nova (2006)
      3613, // Annihilation (2006 - 2007)
      1864, // Annihilation: Heralds of Galactus (2007)
    ],
    excluded: {
      'reference and primer books': [1115, 2211],
      'Annihilation: Conquest (2007), a sequel event that deserves its own list': [
        3061, 2420, 2524, 2532, 2541, 3454, 3272,
      ],
      'later stories of the same name': [27982, 27983, 27984, 27985, 27986, 28069, 28289, 39603, 32833, 32834],
      'True Believers reprints': [29512, 29513, 29514, 29515, 29516, 29517, 29518, 29519, 29520, 29521],
      'trade collections': [1971, 2436, 7561, 24212, 24256, 28016, 14726],
      'What If?': [3084],
    },
  },
  {
    id: 'secret-invasion',
    name: 'Secret Invasion',
    file: 'secret-invasion.md',
    main: 4423,
    series: [
      4423, // Secret Invasion (2008)
      5213, // Secret Invasion: Front Line (2008 - 2009)
      5352, // Secret Invasion: Inhumans (2008 - 2009)
      5364, // Secret Invasion: X-Men (2008)
      5362, // Secret Invasion: The Amazing Spider-Man (2008)
      4886, // Secret Invasion: Fantastic Four (2008)
      5046, // Secret Invasion: Runaways/Young Avengers (2008)
      5370, // Secret Invasion: Thor (2008 - 2009)
      5050, // Secret Invasion: Who Do You Trust? (2008)
      6391, // Secret Invasion: Dark Reign (2008)
      8249, // Secret Invasion: Requiem (2008)
    ],
    excluded: {
      'reference and primer books': [4017],
      'reprints of an issue already in the order': [5266],
      'a digital serial the metadata holds only one chapter of': [5109],
      'prologue and aftermath one-shots belonging to the events either side': [6595, 7216],
      'a different story of the same name': [25968, 33963],
      'trade collections': [31022, 33897, 33900, 36264, 6640, 7255],
      'What If? and all-ages adaptations': [8606, 4879, 6863],
    },
  },
  {
    id: 'king-in-black',
    name: 'King in Black',
    file: 'king-in-black.md',
    main: 30150,
    series: [
      30150, // King in Black (2020 - 2021)
      31379, // King in Black: Namor (2020 - 2021)
      31035, // Symbiote Spider-Man: King in Black (2020 - 2021)
      31388, // King in Black: Return of the Valkyries (2021)
      31380, // King in Black: Gwenom Vs. Carnage (2021)
      31384, // King in Black: Planet of the Symbiotes (2021)
      31385, // King in Black: Thunderbolts (2021)
      31376, // King in Black: Black Knight (2021)
      31377, // King in Black: Black Panther (2021)
      31378, // King in Black: Captain America (2021)
      31705, // King in Black: Ghost Rider (2021)
      31381, // King in Black: Immortal Hulk (2020)
      31382, // King in Black: Iron Man/Doom (2020)
      31383, // King in Black: Marauders (2021)
      31706, // King in Black: Scream (2021)
      31788, // King in Black: Spider-Man (2021)
      31547, // King in Black: Wiccan and Hulkling (2021)
    ],
    excluded: {
      'reference books': [30565],
      'trade collections and omnibuses': [34341, 30896, 30902],
      'a later story of the same name': [44948],
    },
    // The owner approved adding the Venom chapters on 2026-12-12. Comic Book Herald's checklist
    // reads each one against a main-series issue, so each is placed by that anchor rather than by
    // its on-sale date. That checklist leaves out Venom #35. Comic Book Reading Orders, the source
    // the owner named for it, reads it as the last comic of the event, after the final tie-ins, so
    // it is placed at the end and carries that source as its own; the position has one source.
    chapters: {
      source: 'https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/king-in-black/',
      sourceName: "Comic Book Herald's King in Black checklist",
      section: 'King in Black Comics Checklist',
      retrievedAt: '2026-12-12',
      issues: [
        { id: 85648, title: 'Venom (2018) #31', after: 85649 },
        { id: 89764, title: 'Venom (2018) #32', after: 85650 },
        { id: 89765, title: 'Venom (2018) #33', before: 85652 },
        { id: 89766, title: 'Venom (2018) #34', after: 85652 },
        {
          id: 89767,
          title: 'Venom (2018) #35',
          end: true,
          source: 'https://comicbookreadingorders.com/marvel/events/king-in-black-reading-order/',
          sourceName: "Comic Book Reading Orders' King in Black order",
          retrievedAt: '2026-12-12',
        },
      ],
    },
  },
];

// A trade collection is a different kind of record from an issue, and Marvel says so in the URL:
// collections are /comics/collection/<id>/, issues are /comics/issue/<id>/. Filtering on this is
// what keeps `Black Panther: Civil War (Trade Paperback)` out of the Civil War order without
// anyone having to notice it by hand. It is also load-bearing for the vendor step, which can
// only resolve /comics/issue/ links and would otherwise pin a collection as a placeholder.
const ISSUE_URL = /^https:\/\/(?:www\.)?marvel\.com\/comics\/issue\/\d+(?:\/|$)/i;

// Marvel's metadata occasionally carries a doubled space inside a title, as in
// "King In Black: Black Panther  (2021) #1". The extra space is not data: it is noise that would
// otherwise be copied into the checklist and pinned verbatim, reading as our typo rather than
// theirs. Collapsing internal whitespace only ever removes redundant spacing and changes no other
// character, so the title still says exactly what Marvel says it says.
//
// Scope it to titles and series names. Marvel's `description` was their prose, and it double-spaced
// after sentences on purpose; collapsing that would have rewritten their copy to no reader's
// benefit, and unlike a title it was not a field anything matched, sorted or searched on. Since
// BL-130 the field is no longer vendored, so that reasoning is now history rather than a live
// exclusion. The live reason to keep this narrow is the placeholder-title hazard.
function cleanText(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

const { getJson } = createJsonFetcher();

// An issue with no on-sale date cannot be placed in a publication order, and a series that
// returns nothing usable means the metadata moved under us. Both are reported as failures rather
// than quietly shortening the list: a reading order that is missing issues nobody was told about
// is worse than no reading order.
async function seriesIssues(seriesId) {
  const body = await getJson(`${API}/series/${seriesId}/issues?limit=200`);
  const items = Array.isArray(body?.items) ? body.items : [];
  if (body?.has_next) {
    throw new Error(`series ${seriesId} has more than one page of issues; the fetch would be truncated`);
  }
  const kept = [];
  const undated = [];
  for (const item of items) {
    if (!ISSUE_URL.test(String(item?.detailUrl ?? ''))) continue; // a collection, not an issue
    if (!item.onSaleDate) {
      undated.push(item.title ?? `issue ${item.id}`);
      continue;
    }
    kept.push({
      id: item.id,
      title: cleanText(item.title),
      url: item.detailUrl,
      onSale: String(item.onSaleDate).slice(0, 10),
      number: issueNumber(item),
      seriesId,
      seriesName: cleanText(body.series_name),
    });
  }
  if (undated.length) {
    throw new Error(`series ${seriesId} has ${undated.length} issue(s) with no on-sale date: ${undated.join(', ')}`);
  }
  if (!kept.length) throw new Error(`series ${seriesId} returned no readable issues`);
  return kept;
}

function issueNumber(item) {
  const n = Number(item?.issueNumber);
  if (Number.isFinite(n)) return n;
  const m = /#\s*([0-9]+(?:\.[0-9]+)?)/.exec(String(item?.title ?? ''));
  return m ? Number(m[1]) : 0;
}

// --- completeness audit -----------------------------------------------------------------------
//
// Selection is by explicit id, so a series nobody listed is silently absent rather than visibly
// wrong. That makes `excluded` load-bearing: it is the claim that the omissions were decided. A
// claim that is not checked drifts, so this checks it -- it re-runs the name filter against the
// live catalogue and fails if any series the filter matches is in neither `series` nor `excluded`.
//
// It deliberately does not assert the reverse. The name filter cannot find series Marvel did not
// brand with the event name, and those crossover chapters are the known gap each list documents.
// This audits the record of the name filter, which is all the record ever claimed to be.

// Word-boundary containment on a punctuation-insensitive fold, so "Civil War" matches
// "Civil War: Front Line" and "Civil War II" (both must be accounted for) but not "Civil Warriors".
function fold(s) {
  return ` ${String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
}

function nameMatches(seriesName, eventName) {
  return fold(seriesName).includes(fold(eventName));
}
export { nameMatches };

// The index may be column-oriented -- a `fields` header naming the columns, with rows as tuples
// rather than records -- which is the shape the committed index actually uses. Reading `.name` off
// a tuple yields undefined, which folds to a blank and matches no series, so an audit run against
// an unmapped tuple file would match nothing, find nothing unaccounted, and report success having
// checked nothing. Hence the header is honoured, and any shape that does not yield an id and a
// name on every row is refused rather than scanned.
export function normalizeSeriesRows(parsed) {
  const fields = Array.isArray(parsed?.fields) ? parsed.fields : null;
  const rows = Array.isArray(parsed) ? parsed : parsed?.items;
  if (!Array.isArray(rows)) return { items: null, why: 'it has no array of series' };
  const items = rows.map((rec) =>
    Array.isArray(rec) && fields ? Object.fromEntries(fields.map((f, i) => [f, rec[i]])) : rec,
  );
  const usable = items.filter((s) => Number.isFinite(Number(s?.id)) && String(s?.name ?? '').trim());
  if (usable.length !== items.length) {
    return { items: null, why: `only ${usable.length} of ${items.length} rows carry an id and a name` };
  }
  return { items, why: null };
}

// PR #4 adds a byte-faithful src/data/series-index.json covering all 6,990 series; once that
// merges this check costs zero requests beyond the one below. Until then it pages the API, which
// is 35 requests at the maximum page size of 200 (limit=201 returns 422). Do not read the
// session-cache copy of this index: it lost characters to an encoding round-trip and is fit for
// choosing ids, nothing else.
//
// The local file is a shortcut, and a shortcut that cannot be checked is a way to be quietly
// wrong: an index that is stale, truncated, or in an unexpected shape reads as a catalogue with
// nothing in it, and an audit that sees nothing reports nothing to fix. So the file is used only
// when it can be shown to cover the whole catalogue, and is otherwise refused out loud.
//
// It must also be the committed file, not merely a path git has heard of. Presence on disk is not
// provenance: preferring whatever sits at that path would let anything that writes to the worktree
// decide what this audit reads. `git ls-files` would answer whether the path is tracked while
// saying nothing about whether the bytes still are the reviewed ones, so the content is read out
// of HEAD instead. That makes "reviewed" literally true, and means an edit to the working copy
// cannot change what the audit checks against. It also switches the shortcut on at exactly the
// right moment: when the index is merged, which is the event the paragraph above is waiting for.
const INDEX_PATH = 'src/data/series-index.json';

async function seriesTotal() {
  const body = await getJson(`${API}/series?limit=1`);
  const total = Number(body?.total);
  if (!Number.isFinite(total) || total <= 0) throw new Error('could not read the series total from the API');
  return total;
}

// Returns the committed bytes, or null when HEAD has no such file. git writes "does not exist in
// HEAD" to stderr in that case, which is the ordinary situation on a branch that has not merged
// the index yet, so stderr is discarded rather than forwarded to the caller as an error.
function committedIndex() {
  try {
    return execFileSync('git', ['show', `HEAD:${INDEX_PATH}`], {
      cwd: ROOT,
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).toString('utf8');
  } catch {
    return null;
  }
}

async function localSeriesIndex(total) {
  const raw = committedIndex();
  if (raw === null) return { items: null, why: null };
  let parsed;
  try {
    parsed = JSON.parse(raw.replace(/^\uFEFF/, ''));
  } catch (err) {
    return { items: null, why: `the committed copy could not be parsed (${err.message})` };
  }
  const { items, why } = normalizeSeriesRows(parsed);
  if (!items) return { items: null, why };
  if (items.length !== total) {
    return { items: null, why: `it holds ${items.length} series but the catalogue has ${total}` };
  }
  return { items, why: null };
}

async function allSeries() {
  const total = await seriesTotal();
  const { items: local, why } = await localSeriesIndex(total);
  if (local) return { from: `${INDEX_PATH} at HEAD`, items: local };
  if (why) console.warn(`ignoring ${INDEX_PATH}: ${why}; paging the API instead`);

  const items = [];
  for (let offset = 0; ; offset += 200) {
    const body = await getJson(`${API}/series?limit=200&offset=${offset}`);
    const page = Array.isArray(body?.items) ? body.items : [];
    items.push(...page);
    if (!body?.has_next || !page.length) break;
    if (items.length > 50000) throw new Error('series paging did not terminate');
  }
  // The same standard the local file is held to: a short read here would mean auditing against a
  // partial catalogue, which reports fewer problems rather than reporting that it looked at less.
  if (items.length !== total) {
    throw new Error(`paged ${items.length} series but the catalogue reports ${total}; the audit would be partial`);
  }
  return { from: `${API}/series`, items };
}

async function audit(targets) {
  const { from, items } = await allSeries();
  console.log(`audit: ${items.length} series from ${from}`);
  const problems = [];

  for (const event of targets) {
    const included = new Set(event.series);
    const excluded = new Set(Object.values(event.excluded).flat());
    for (const id of included) {
      if (excluded.has(id)) problems.push(`${event.id}: ${id} is listed as both included and excluded`);
    }
    const matched = items.filter((s) => nameMatches(s?.name, event.name));
    // Every event here matches at least sixteen series, so a zero is always a reader that cannot
    // see the names rather than a catalogue that has none. Without this the audit has no way to
    // tell "nothing is wrong" from "I read nothing", and the quiet answer to both is success.
    if (!matched.length) {
      throw new Error(
        `${event.id}: the name filter matched no series at all -- the index is unreadable, not the catalogue empty`,
      );
    }
    const missing = matched.filter((s) => !included.has(s.id) && !excluded.has(s.id));
    console.log(
      `  ${event.id.padEnd(16)} ${String(matched.length).padStart(3)} match "${event.name}"  ` +
        `${String(included.size).padStart(2)} included  ${String(excluded.size).padStart(3)} excluded  ` +
        `${missing.length} unaccounted`,
    );
    for (const s of missing) {
      problems.push(`${event.id}: ${s.id} ${s.name} (issueCount ${s.issueCount ?? '?'})`);
    }
  }

  if (problems.length) {
    throw new Error(
      `the audit trail is incomplete -- ${problems.length} series match an event name but are in ` +
        `neither its include list nor its excluded map:\n  ${problems.join('\n  ')}`,
    );
  }
  console.log('audit: every name-matching series is accounted for');
}

// Publication order, with the main series first when issues shipped on the same day. Marvel ships
// a week's worth of an event at once, and within that week the main series is the chapter the
// tie-ins react to, so reading it last would spoil itself. Series name and issue number then make
// the order total, so regenerating an unchanged event produces a byte-identical file.
function readingOrder(event, issues) {
  return [...issues].sort(
    (a, b) =>
      a.onSale.localeCompare(b.onSale) ||
      Number(b.seriesId === event.main) - Number(a.seriesId === event.main) ||
      a.seriesName.localeCompare(b.seriesName) ||
      a.number - b.number ||
      a.id - b.id,
  );
}

// --- the essential variant ---------------------------------------------------------------------
//
// A complete event order runs from 20 to 38 issues. A reader who wants the story and not the
// tie-ins is asking for a shorter path, and the catalog can already carry two variants of one
// order: the Hickman pair has shipped that way since the first release. The question is what
// "essential" can mean for an event without this script starting to make the editorial judgements
// the note at the top of the file says it does not make.
//
// It means the main series alone. `main` is already declared for every event and is already
// load-bearing, since `readingOrder` uses it to break same-day ties, so naming it as the spine
// asserts nothing new about the comics.
//
// The catch, and the reason this is a function with a refusal in it rather than a flag on each
// event: for two of the five the main series is not where the story starts. Annihilation is
// preceded by seventeen issues, a prologue and four mini-series that set it up, and King in Black
// by one. Main-only would drop a reader into the middle of a story it claimed was the essential
// path. That is a fact about the publication dates rather than an opinion about the comics, so the
// check is derived from the order itself: the variant is offered only when the main series opens
// the complete order. Where it does not, nothing is written and the script says which event and
// why, because an event quietly missing its short path looks identical to one that never had it.
export function essentialOrder(event, order) {
  if (!order.length) return null;
  if (order[0].seriesId !== event.main) return null;
  const kept = order.filter((item) => item.seriesId === event.main);
  // A one-issue "order" is a one-shot, not a path through a story, and offering it as a variant
  // alongside a complete list would be a choice between a reading order and a single comic.
  return kept.length > 1 ? kept : null;
}

export function essentialFileName(file) {
  return file.replace(/\.md$/, '-essential.md');
}

// Places declared chapters from unbranded titles into a built order. Each chapter names the
// main-series issue it is read against, so the source's placement survives a rebuild even where
// publication dates would put the chapter elsewhere. A missing anchor or a fetched title that
// differs from the declared one stops the build, because either means the record no longer says
// what was approved. A chapter marked `end` has no main-series anchor in its source, which reads
// it after everything else in the event, so it goes last, after the branded tie-ins as well.
export function placeChapters(event, order, fetched) {
  const declared = event.chapters?.issues ?? [];
  if (!declared.length) return order;
  const out = [...order];
  const last = [];
  for (const chapter of declared) {
    const item = fetched.find((candidate) => candidate.id === chapter.id);
    if (!item) throw new Error(`${event.id}: chapter ${chapter.id} was not fetched`);
    if (item.title !== chapter.title) {
      throw new Error(`${event.id}: chapter ${chapter.id} is "${item.title}", declared as "${chapter.title}"`);
    }
    if (out.some((candidate) => candidate.id === chapter.id) || last.some((candidate) => candidate.id === chapter.id)) {
      throw new Error(`${event.id}: chapter ${chapter.id} is already in the order`);
    }
    if ([chapter.after, chapter.before, chapter.end || null].filter((value) => value != null).length !== 1) {
      throw new Error(`${event.id}: chapter ${chapter.id} must name exactly one of after, before or end`);
    }
    if (chapter.end) {
      if (chapter.end !== true || !chapter.source || !chapter.sourceName) {
        throw new Error(`${event.id}: chapter ${chapter.id} placed at the end must name its own source`);
      }
      last.push(item);
      continue;
    }
    const anchorId = chapter.after ?? chapter.before;
    const at = out.findIndex((candidate) => candidate.id === anchorId);
    if (at < 0 || out[at].seriesId !== event.main) {
      throw new Error(`${event.id}: chapter ${chapter.id} anchor ${anchorId} is not a main-series issue in the order`);
    }
    // Grouped under its anchor's month, so the checklist does not break a month to fit one chapter.
    out.splice(chapter.after != null ? at + 1 : at, 0, { ...item, month: out[at].month ?? out[at].onSale?.slice(0, 7) });
  }
  return [...out, ...last];
}

async function chapterIssues(event) {
  const items = [];
  for (const chapter of event.chapters?.issues ?? []) {
    const item = await getJson(`${API}/issues/${chapter.id}`);
    if (!ISSUE_URL.test(String(item?.detailUrl ?? '')) || !item.onSaleDate) {
      throw new Error(`${event.id}: chapter ${chapter.id} is not a dated issue`);
    }
    items.push({
      id: item.id,
      title: cleanText(item.title),
      url: item.detailUrl,
      onSale: String(item.onSaleDate).slice(0, 10),
      number: issueNumber(item),
      seriesId: item.seriesId,
      seriesName: cleanText(item.seriesName),
    });
  }
  return items;
}

function escapeLinkText(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/\]/g, '\\]');
}

function blurb(event, essential) {
  if (essential) {
    return [
      `It covers ${event.name} itself and nothing else: the main series, without the branded`,
      'tie-in mini-series and one-shots published around it. Edit the script, not this file.',
    ];
  }
  if (event.chapters?.issues?.length) {
    const lines = [
      'It covers the series Marvel branded with the event name, plus the chapters from other titles',
      `that the script lists from ${event.chapters.sourceName}, each placed against`,
      'the main-series issue that source reads it with.',
    ];
    for (const chapter of event.chapters.issues.filter(({ end }) => end)) {
      lines.push(`${chapter.title} comes last, where ${chapter.sourceName} reads it.`);
    }
    lines.push('Edit the script, not this file.');
    return lines;
  }
  return [
    'It covers the series Marvel branded with the event name; it does not include crossover chapters',
    'published in ongoing titles that carry no event branding. Edit the script, not this file.',
  ];
}

function render(event, order, { essential = false } = {}) {
  const lines = [
    `# ${event.name}: ${essential ? 'Main Series Reading Checklist' : 'Issue-by-Issue Reading Checklist'}`,
    '',
    'Generated by `scripts/build-event-order.mjs` from Marvel series metadata, in publication order.',
    ...blurb(event, essential),
    '',
  ];
  let month = null;
  for (const item of order) {
    const m = item.month ?? item.onSale.slice(0, 7);
    if (m !== month) {
      if (month !== null) lines.push('');
      month = m;
    }
    lines.push(`- [ ] [${escapeLinkText(item.title)}](${item.url})`);
  }
  lines.push('');
  return lines.join('\n');
}

// A mistyped flag must not be read as "no flag". `--dryrun` or `--dry_run` would otherwise fall
// through to a real build and rewrite every order file and its generatedAt stamp -- the exact
// opposite of what the person typing a safety flag was asking for. `--only=` is the likeliest
// slip, because this script's closing line tells you to pass it to `npm run vendor`.
const FLAGS = new Set(['--dry-run', '--audit']);

export function parseArgs(argv) {
  const unknown = argv.filter((a) => a.startsWith('-') && !FLAGS.has(a));
  if (unknown.length) {
    const hint = unknown.some((a) => a.startsWith('--only'))
      ? ' (--only belongs to `npm run vendor`; this script takes event ids as bare arguments)'
      : '';
    throw new Error(
      `unrecognised option${unknown.length > 1 ? 's' : ''}: ${unknown.join(', ')}${hint}; ` +
        `this script takes ${[...FLAGS].join(', ')} and event ids: ${EVENTS.map((e) => e.id).join(', ')}`,
    );
  }
  const wanted = argv.filter((a) => !a.startsWith('-'));
  for (const id of wanted) {
    // A typo would otherwise build nothing and look like a success.
    if (!EVENTS.some((e) => e.id === id)) {
      throw new Error(`"${id}" is not an event in this script; known ids: ${EVENTS.map((e) => e.id).join(', ')}`);
    }
  }
  return {
    dryRun: argv.includes('--dry-run'),
    wantsAudit: argv.includes('--audit'),
    targets: wanted.length ? EVENTS.filter((e) => wanted.includes(e.id)) : EVENTS,
  };
}

async function main() {
  const { dryRun, wantsAudit, targets } = parseArgs(process.argv.slice(2));

  if (wantsAudit) await audit(targets);

  for (const event of targets) {
    const issues = [];
    for (const seriesId of event.series) issues.push(...(await seriesIssues(seriesId)));
    const branded = readingOrder(event, issues);
    const essential = essentialOrder(event, branded);
    const order = placeChapters(event, branded, await chapterIssues(event));

    const path = join(ORDERS_DIR, event.file);
    const text = render(event, order);
    let before = null;
    try {
      before = await readFile(path, 'utf8');
    } catch {
      /* first run for this event */
    }
    if (dryRun) {
      console.log(`${event.id}: ${order.length} issues from ${event.series.length} series (dry run, not written)`);
      reportEssential(event, branded, essential, true);
      continue;
    }
    await writeFile(path, text, 'utf8');
    const state = before === null ? 'created' : before === text ? 'unchanged' : 'updated';
    console.log(
      `${event.id}: ${order.length} issues from ${event.series.length} series -> src/data/orders/${event.file} (${state})`,
    );

    if (essential) {
      const essentialPath = join(ORDERS_DIR, essentialFileName(event.file));
      const essentialText = render(event, essential, { essential: true });
      let essentialBefore = null;
      try {
        essentialBefore = await readFile(essentialPath, 'utf8');
      } catch {
        /* first run for this variant */
      }
      await writeFile(essentialPath, essentialText, 'utf8');
      const essentialState =
        essentialBefore === null ? 'created' : essentialBefore === essentialText ? 'unchanged' : 'updated';
      console.log(
        `${event.id}: ${essential.length} of those are the main series -> ` +
          `src/data/orders/${essentialFileName(event.file)} (${essentialState})`,
      );
    } else {
      reportEssential(event, branded, essential, false);
    }
  }

  if (!dryRun) console.log('\nNow run: npm run vendor -- --only=' + targets.map((e) => e.id).join(','));
}

// Silence here would read as "this event has no short path" and as "the short path is up to date"
// at the same time, so the refusal names itself.
//
// It names the reason rather than one reason, because essentialOrder refuses for three and only
// one of them is about starting in the middle. Reported as a single reason, the other two print a
// lead of 0 or -1 and a sentence that contradicts itself: "0 issues come before the main series,
// so reading it alone would start in the middle". Neither is reachable with the five events that
// ship today, both being properties of data that does not exist yet, which is why this is exported
// and tested directly rather than left to a build that cannot currently produce it.
export function essentialRefusal(event, order) {
  if (!order.length) return 'no short path, because the complete order is empty';
  const lead = order.findIndex((item) => item.seriesId === event.main);
  if (lead > 0) {
    return (
      `no short path, because ${lead} issue${lead === 1 ? ' comes' : 's come'} ` +
      'before the main series, so reading it alone would start in the middle'
    );
  }
  if (lead < 0) return 'no short path, because the main series is absent from the complete order';
  return 'no short path, because the main series is a single issue, which is a one-shot rather than a path';
}

function reportEssential(event, order, essential, dryRun) {
  if (essential) {
    if (dryRun) console.log(`  ${event.id}: ${essential.length} main-series issues would be written as the short path`);
    return;
  }
  console.log(`  ${event.id}: ${essentialRefusal(event, order)}`);
}

// Importing this module must not build anything: the tests import EVENTS and the row reader to
// check them without touching the network.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
