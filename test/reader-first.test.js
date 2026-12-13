import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { readerAction } from '../src/js/lib/readerDestination.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const html = read('../src/index.html');
const add = read('../src/js/views/add.js');
const catalog = read('../src/js/views/shared/catalog-presentation.js');

test('iOS local-connection instructions compose without a repeated check-again sentence', () => {
  const source = read('../src/js/main.js');
  const constant = source.match(/const LOCAL_CONNECTION_STEPS =[\s\S]*?;/)?.[0];
  assert.ok(constant);
  const context = { iosApp: true };
  runInNewContext(`${constant}\nthis.steps = LOCAL_CONNECTION_STEPS;`, context);
  assert.equal(context.steps, 'Your lists and reading progress are safe. Restart the app.');
  const messages = [...source.matchAll(/`([^`]*\$\{LOCAL_CONNECTION_STEPS\}[^`]*)`/g)]
    .map((match) => match[1].replace('${LOCAL_CONNECTION_STEPS}', context.steps));
  assert.equal(messages.length, 3);
  assert.equal(messages.filter((message) => message.endsWith('Restart the app. Then check again.')).length, 1);
  assert.equal(messages.filter((message) => message.endsWith('Restart the app.')).length, 1);
  assert.equal(messages.filter((message) => message.endsWith('Restart the app. You can still add the Reading List.')).length, 1);
});

// The page reduced to what the hand-off reads: class selectors for closest, sibling order for after
// and nextElementSibling, and lookup by id. Each surface keeps the shape it has in the app.
function handoffPage() {
  function node(tag, { id = null, className = '', dataset = {} } = {}, children = []) {
    const made = {
      tag, id, className, dataset: { ...dataset }, parent: null, children: [], textContent: '',
      get nextElementSibling() {
        const siblings = this.parent?.children ?? [];
        return siblings[siblings.indexOf(this) + 1] ?? null;
      },
      append(...next) {
        for (const child of next) {
          child.remove();
          child.parent = this;
          this.children.push(child);
        }
        return this;
      },
      after(child) {
        child.remove();
        child.parent = this.parent;
        this.parent.children.splice(this.parent.children.indexOf(this) + 1, 0, child);
      },
      remove() {
        if (!this.parent) return;
        this.parent.children.splice(this.parent.children.indexOf(this), 1);
        this.parent = null;
      },
      closest(selector) {
        const wanted = selector.slice(1);
        for (let at = this; at; at = at.parent) if (at.className.split(' ').includes(wanted)) return at;
        return null;
      },
    };
    made.append(...children);
    return made;
  }
  const root = node('main');
  const all = (from = root) => [from, ...from.children.flatMap((child) => all(child))];
  const controls = {
    hero: node('button', { id: 'btn-hero-read', className: 'btn btn-lg has-tooltip' }),
    tile: node('button', { className: 'tile-read', dataset: { act: 'open' } }),
    row: node('button', { className: 'mini', dataset: { act: 'open' } }),
    plainRow: node('button', { className: 'mini', dataset: { act: 'open' } }),
    continue: node('button', { id: 'btn-chero-read', className: 'btn' }),
    issue: node('button', { id: 'btn-issue-read', className: 'btn btn-lg' }),
  };
  const groups = {
    appReport: node('div', { id: 'app-report', className: 'report' }),
    hero: node('div', { id: 'hero-primary-actions', className: 'cta' }, [controls.hero, node('button', { id: 'btn-hero-done' })]),
    shelf: node('ol', { id: 'shelf', className: 'shelf' }, [node('li', { className: 'tile' }, [controls.tile])]),
    continue: node('div', { className: 'cta' }, [controls.continue, node('a', { id: 'btn-chero-open' })]),
    issue: node('div', { className: 'cta' }, [controls.issue]),
  };
  root.append(
    groups.appReport,
    node('div', { className: 'hero-body' }, [groups.hero]),
    node('section', { id: 'shelf-sec', className: 'sec' }, [groups.shelf]),
    node('div', { className: 'ract' }, [controls.row, node('a', { dataset: { act: 'info' } })]),
    node('div', { className: 'ract' }, [controls.plainRow, node('a', { dataset: { act: 'info' } })]),
    groups.continue,
    node('div', { className: 'issue-reading-controls' }, [groups.issue, node('p', { id: 'reader-link-temporary' })]),
  );
  const document = { getElementById: (id) => all().find((entry) => entry.id === id) ?? null };
  const el = (tag, props) => Object.assign(node(tag, { id: props.id, className: props.class }), {
    textContent: props.text, props,
  });
  return {
    controls, groups, document, el,
    $: (selector) => all().find((entry) => `#${entry.id}` === selector) ?? null,
    hints: () => all().filter((entry) => entry.id === 'reader-handoff-help'),
  };
}

test('shared reader handoff visibly distinguishes conditional intent and exact refusals without writes or focus', () => {
  const source = read('../src/js/main.js');
  const start = source.indexOf('function retireReaderHelp(');
  const end = source.indexOf('\n// ------------------------------------------------------------------ curated orders', start);
  assert.ok(start >= 0 && end > start && source.indexOf('function openInReader(', start) < end,
    'Actual shared functions must be extractable');
  const dom = handoffPage();
  const issue = { title: 'Browser Check (2026) #2' };
  const events = [];
  let outcome = { ok: true, issue };
  let opened = { ok: true, target: 'comics', window: null };
  let noticeDismissals = 0;
  const state = { read: { 900002: false }, listOrder: ['fixture'] };
  const before = JSON.stringify(state);
  const context = {
    $: dom.$, el: dom.el, document: dom.document, iosApp: false,
    store: { state }, temporaryReaderLinks: { resolve: () => outcome },
    openIssueTab: () => { events.push('open'); return opened; },
    readerAction,
    announce: (message) => events.push(message),
    // S3: the first handoff that opens retires the Read notice, through the same device-local dismissal.
    createNoticeDismissal: () => {
      let seen = false;
      return { dismissed: () => seen, dismiss: () => { seen = true; noticeDismissals += 1; } };
    },
  };
  runInNewContext(`${source.slice(start, end)}\nthis.open = openInReader;\nthis.retire = retireReaderHelp;`, context);
  const rows = [];
  const measure = (name, expected, actual) => {
    const ok = JSON.stringify(expected) === JSON.stringify(actual);
    console.log(`UX11-UNIT ${JSON.stringify({ owner: 'reader-first', name, expected, actual, ok })}`);
    rows.push(ok);
  };
  const helper = () => dom.document.getElementById('reader-handoff-help');
  const shown = () => [dom.hints().length, helper()?.textContent ?? null];
  const click = (control) => ({ currentTarget: control, preventDefault() {} });
  measure('initial helper hidden', true, helper() === null);
  const copy = 'If nothing opens, allow pop-ups for this site and choose Find on Marvel Comics again.';
  for (const handle of [null, {}]) {
    opened = { ok: true, target: 'comics', window: handle };
    context.open(issue, click(dom.controls.hero), 'synthetic');
    measure('valid visible conditional copy', [1, copy], shown());
  }
  measure('plain paragraph, not a second live announcement', ['class', 'id', 'text'],
    Object.keys(helper().props).sort());
  measure('the first handoff that opens retires the Read notice, once', 1, noticeDismissals);
  outcome = { ok: false, error: 'Synthetic comic source no longer exists.' };
  context.open(issue, click(dom.controls.issue), 'synthetic');
  measure('resolver refusal visible', [1, outcome.error], shown());
  outcome = { ok: true, issue };
  opened = { ok: false };
  context.open(issue, click(dom.controls.issue), 'synthetic');
  measure('reference refusal visible', [1, `${issue.title} has no Marvel reference recorded, so it cannot be opened.`], shown());
  context.open(issue, click(dom.controls.issue), null);
  measure('source refusal visible', [1, 'The comic source is missing. Open its current details and try again.'], shown());
  measure('refusal beside the control that was refused', true, dom.groups.issue.nextElementSibling === helper());
  opened = { ok: true, target: 'comics', window: null };
  context.open(issue, click(dom.controls.issue), 'synthetic');
  measure('valid resets refusal', [1, copy], shown());

  // Each Read retires the last hint and places one by its own control, so no earlier hint survives.
  for (const [name, control, anchor] of [
    ['hero Read', dom.controls.hero, dom.groups.hero],
    ['row Read', dom.controls.row, dom.controls.row],
    ['row Read', dom.controls.plainRow, dom.controls.plainRow],
    ['Coming up tile below the shelf', dom.controls.tile, dom.groups.shelf],
    ['Continue reading', dom.controls.continue, dom.groups.continue],
    ['comic details Read', dom.controls.issue, dom.groups.issue],
  ]) {
    context.open(issue, click(control), 'saved');
    measure(`${name} hint placement`, [1, true, copy],
      [dom.hints().length, anchor.nextElementSibling === helper(), helper()?.textContent]);
  }
  context.open(issue, { currentTarget: dom.document, preventDefault() {} }, 'saved', dom.controls.hero);
  measure('a named control wins over the event target', [1, true],
    [dom.hints().length, dom.groups.hero.nextElementSibling === helper()]);
  context.open(issue, null, 'synthetic');
  measure('no control falls back to the page report area', [1, true],
    [dom.hints().length, dom.groups.appReport.nextElementSibling === helper()]);
  context.retire();
  measure('retiring removes the hint', [0, null], shown());
  context.retire();
  measure('retiring twice is harmless', 0, dom.hints().length);

  events.length = 0;
  // #1601: no target announces Marvel Unlimited, an issue page, a lookup or the December 7 date. Only an
  // app launch says so; every other target, including the retired ones, is announced as the website.
  const website = `Opening the Marvel Comics website to find ${issue.title}. This is not a single-comic link.`;
  for (const [target, said] of [
    ['app', 'Taking you to this comic in the Marvel Comics app.'],
    ['comics', website],
    ['reader', website],
    ['page', website],
    ['lookup', website],
  ]) {
    opened = { ok: true, target, window: null };
    context.open(issue, click(dom.controls.hero), 'saved');
    measure(`${target} announcement`, ['open', said], events.splice(0));
  }
  context.iosApp = true;
  opened = { ok: true, target: 'comics', window: null };
  context.open(issue, click(dom.controls.hero), 'saved');
  measure('iOS reader sheet help avoids browser popup wording', [1,
    'If nothing opens, choose Find on Marvel Comics again.'], shown());
  measure('iOS website announcement avoids browser tab wording', ['open', website], events.splice(0));
  opened = { ok: true, target: 'app', window: null };
  context.open(issue, click(dom.controls.hero), 'saved');
  measure('iOS app retry names Open in Marvel app', [1, 'If nothing opens, choose Open in Marvel app again.'], shown());
  opened = { ok: true, target: 'comics', window: null };
  context.open(issue, click(dom.controls.hero), 'saved');
  measure('iOS website retry names Find', [1, 'If nothing opens, choose Find on Marvel Comics again.'], shown());
  context.iosApp = false;
  opened = { ok: true, target: 'app', window: null };
  context.open(issue, click(dom.controls.hero), 'saved');
  measure('browser app retry names Open in Marvel app', [1, 'If nothing opens, allow pop-ups for this site and choose Open in Marvel app again.'], shown());
  measure('saved bytes unchanged', before, JSON.stringify(state));
  assert.ok(rows.every(Boolean), 'Every conditional/refusal branch must visibly retain its exact outcome');
});

test('every navigation retires the reader hint and no page-top slot remains for it', () => {
  const source = read('../src/js/main.js');
  const navigation = source.slice(source.indexOf('function showView('), source.indexOf('function renderBreadcrumbs('));
  assert.ok(navigation.indexOf('retireReaderHelp();') >= 0);
  assert.ok(navigation.indexOf('retireReaderHelp();') < navigation.indexOf('previewView.invalidate();'));
  assert.doesNotMatch(html, /id="reader-handoff-help"/);
});

test('the hero background is never a scroll anchor, so the hint cannot scroll the page under the reader', () => {
  // The Android mobile-ui owner measures the scroll at 800x360. Browser owners do not run in CI, so the
  // rule is held here too: without it the scaled layer's top moves with every growth of the hero.
  assert.match(read('../src/styles.css'), /\.hero-bg \{[^}]*transform: scale\(1\.3\);[^}]*overflow-anchor: none;/);
});

function view(name) {
  const start = html.indexOf(`<section id="view-${name}"`);
  assert.ok(start >= 0, `Missing ${name} view`);
  const end = html.indexOf('<section id="view-', start + 1);
  return html.slice(start, end < 0 ? html.length : end);
}

function disclosure(markup, id) {
  const match = markup.match(new RegExp(`<details\\b[^>]*id="${id}"[^>]*>[\\s\\S]*?<\\/details>`));
  assert.ok(match, `Missing ${id} disclosure`);
  assert.doesNotMatch(match[0].slice(0, match[0].indexOf('>')), /\bopen\b/, `${id} must start closed`);
  return match[0];
}

test('reading groups Read and Done together, with comic details and infrequent actions secondary', () => {
  const reading = view('read');
  const primary = reading.match(/<div class="cta" id="hero-primary-actions"[^>]*>[\s\S]*?<\/div>/)?.[0];
  assert.ok(primary, 'The primary reading group is missing');
  for (const id of ['btn-chero-read', 'btn-hero-read', 'btn-issue-read']) {
    assert.match(html, new RegExp(`<button\\b[^>]*id="${id}"[^>]*>\\s*Open in Marvel app\\s*<\\/button>`), id);
  }
  assert.match(primary, /id="btn-hero-done"[^>]*>\s*Mark read and go next\s*<\/button>/);
  assert.match(primary, /data-tooltip="Mark as read and continue\. Keyboard shortcut: D"/);
  assert.match(primary, /aria-keyshortcuts="d"/);
  assert.doesNotMatch(reading, /hero-reader-temporary|Temporary reader link/i);
  assert.doesNotMatch(primary, /id="btn-hero-(inspect|defer|info)"/);
  assert.equal((primary.match(/\bbtn-lg\b/g) ?? []).length, 1);
  assert.match(reading, /<h2 id="hero-title"><a class="hero-title-link" id="hero-title-link">/, 'the title opens the comic details');
  assert.doesNotMatch(reading, /id="btn-hero-inspect"/);
  assert.match(read('../src/js/views/reading.js'), /ariaLabel: `About this comic: \$\{item\.title\}`/);
  const more = disclosure(reading, 'hero-more-actions');
  assert.match(more, /<summary>More comic actions<\/summary>/);
  assert.match(more, /id="btn-hero-defer"/);
  assert.match(more, /<a[^>]*id="btn-hero-info"[^>]*target="_blank"[^>]*rel="noopener noreferrer"/);
  assert.match(more, /<a[^>]*id="btn-hero-summary"[^>]*target="_blank"[^>]*rel="noopener noreferrer"/);
  assert.doesNotMatch(reading, /Read this next|btn-hero-description/, '#1061 retired the label and the reveal');
});

test('comic details put Read before artwork and destination help without retired link controls', () => {
  const issue = view('issue');
  const readAt = issue.indexOf('id="btn-issue-read"');
  const artworkAt = issue.indexOf('id="issue-focus-img"');
  const temporaryAt = issue.indexOf('id="reader-link-temporary"');
  const helpAt = issue.indexOf('id="reader-link-help"');
  assert.ok(readAt >= 0 && readAt < artworkAt, 'Read must precede artwork and metadata');
  assert.equal(temporaryAt, -1, 'Retired temporary-link context is absent');
  assert.ok(artworkAt < helpAt);
  const help = disclosure(issue, 'reader-link-help');
  assert.match(help, /<summary id="reader-link-heading">Where Read opens<\/summary>/);
  assert.ok(help.includes('id="reader-link-summary"'));
  const helpShell = html.match(/<details\b[^>]*id="reader-link-help"[^>]*>([\s\S]*?)<\/details>/)?.[1] ?? '';
  assert.doesNotMatch(helpShell, /Marvel Unlimited reader links are no longer accepted/);
  for (const id of ['edit', 'revert', 'form', 'reportToggle', 'reportPanel', 'reportDisclosure']) {
    assert.ok(!help.includes(`id="reader-link-${id}"`), `${id} must not accept a retired reader link`);
  }
  assert.doesNotMatch(help, /id="reader-link-temporary"/);
  assert.doesNotMatch(help, /id="issue-focus-facts"/);
  assert.ok(issue.indexOf('id="issue-focus-facts"') < helpAt, 'Normal availability belongs with the other metadata');
  assert.match(issue, /id="btn-issue-summary"[^>]*>\s*Story Summary\s*</);
});

test('a completed list has a Browse action without replacing deferred continuation', () => {
  const reading = view('read');
  const completed = reading.slice(reading.indexOf('<div id="all-read"'), reading.indexOf('<section id="all-deferred"'));
  assert.match(completed, /<a href="#\/browse" class="btn" data-view="home" data-at="categories">Browse Reading Lists<\/a>/);
  assert.doesNotMatch(completed, /id="btn-review-deferred"/);
  assert.match(reading, /id="all-deferred"[\s\S]*?id="btn-review-deferred">Review deferred/);
});

test('Search leads with one box while Browse by and two quiet links keep every other route reachable', () => {
  const adding = view('add');
  // Design B (#1204) folds nothing behind a disclosure, except the owner-approved Advanced search,
  // which holds only the series credits table and opens after the ordinary box.
  const folds = adding.match(/<details\b[^>]*>/g) ?? [];
  assert.deepEqual(folds, ['<details id="search-advanced" class="field-disclosure search-advanced">'],
    'Advanced search is the only disclosure, and it starts closed');
  const advanced = disclosure(adding, 'search-advanced');
  assert.equal(advanced.replace(/\s+/g, ''),
    '<detailsid="search-advanced"class="field-disclosuresearch-advanced"><summary>Advancedsearch</summary>'
      + '<divid="series-credits"class="series-credits"></div></details>',
    'Advanced search hides nothing but the series credits panel');
  const box = adding.indexOf('id="search-q"');
  assert.ok(box >= 0 && box < adding.indexOf(advanced), 'the ordinary box comes before Advanced search');
  const browse = adding.indexOf('id="search-browse"');
  assert.ok(box >= 0 && box < adding.indexOf('id="search-results"') && adding.indexOf('id="search-results"') < browse);
  const tiles = adding.slice(browse);
  for (const route of ['catalog', 'spotlights', 'genres', 'marvel-ages', 'add-import', 'add-manual']) {
    assert.ok(tiles.includes(`data-view="${route}"`), `${route} must remain reachable`);
  }
  for (const scope of ['series', 'creators']) {
    assert.ok(tiles.includes(`data-scope-tile="${scope}"`), `the ${scope} tile must press its scope`);
  }
});

test('an empty search offers deliberate manual entry through navigation without adding or fetching', () => {
  const start = add.indexOf('  const reportable =');
  const end = add.indexOf('\n  for (const config of searches)', start);
  assert.ok(start >= 0 && end > start);
  const notices = [];
  const navigation = [];
  const context = {
    $: () => ({ replaceChildren() {}, append() {} }),
    el: () => ({}),
    announce() {},
    canReportComicStatus: () => true,
    refreshBuilders() {},
    selected: new Map(),
    nameEdited: false,
    destinationId: '',
    MAX_NAME: 100,
    notify: (...args) => notices.push(args),
    showView: (...args) => navigation.push(args),
  };
  runInNewContext(`${add.slice(start, end)}\nthis.render = renderResults;`, context);
  context.render({ kind: 'issue', results: '#search-results' }, {
    items: [], phase: 'complete', item: { name: 'No match' },
  });
  assert.equal(navigation.length, 0, 'An empty result must not navigate automatically');
  assert.equal(notices.length, 1, 'An empty completed search must offer the manual-entry notice');
  const [target, message, kind, , action] = notices.at(-1);
  assert.equal(target, '#search-results');
  assert.equal(kind, 'warn');
  assert.match(message, /Nothing matched.*by hand/);
  assert.equal(action?.label, 'Add a comic by hand');
  action.onClick();
  assert.equal(navigation.length, 1);
  assert.equal(navigation[0][0], 'add-manual');
  assert.equal(navigation[0][1].push, true);
});

test('Setup keeps a concise optional lead and discloses its full historical context', () => {
  const implementation = catalog.match(/ {2}function ensureSetupGuideFeature[\s\S]*?\n {2}}\n/)?.[0];
  assert.ok(implementation);
  const rendered = [];
  const context = {
    el: (tag, attrs, children = []) => ({ tag, attrs, children }),
    catalogCard: () => ({ tag: 'card' }),
    elements: { query: (selector) => selector.endsWith('-results') ? { before: (feature) => rendered.push(feature) } : null },
  };
  runInNewContext(`${implementation}\nthis.render = ensureSetupGuideFeature;`, context);
  for (const surface of ['catalog', 'modern']) {
    context.render([], surface, () => ({ id: 'setup', name: 'Setup to Modern Timeline' }));
    const [copy] = rendered.at(-1).children;
    const intro = copy.children.find((node) => node.tag === 'p' && node.attrs.class !== 'eyebrow');
    assert.ok(intro);
    assert.match(intro.attrs.text, /optional/i);
    assert.match(intro.attrs.text, /directly/i);
    assert.ok(intro.attrs.text.split(/\s+/).length <= 25, 'Default Setup guidance must remain concise');
    const detail = copy.children.find((node) => node.tag === 'details');
    assert.ok(detail, 'Full Setup context must remain available');
    assert.equal(Object.hasOwn(detail.attrs, 'open'), false);
    assert.match(detail.children[0].attrs.text, /About this starting point/);
    const full = detail.children.find((node) => node.tag === 'p').attrs.text;
    assert.match(full, /historical context.*characters and events/);
    if (surface === 'catalog') assert.match(full, /1998.*not an official Marvel editorial-era boundary/);
  }
});

test('backup and restore precede optional exports while reports and recovery stay outside disclosures', () => {
  const settings = view('data');
  const exporting = disclosure(settings, 'backup-export-options');
  const advanced = disclosure(settings, 'metadata-settings');
  assert.ok(settings.indexOf('id="btn-export-json"') < settings.indexOf('id="restore-file"'));
  assert.ok(settings.indexOf('id="restore-file"') < settings.indexOf('id="backup-export-options"'));
  assert.match(exporting, /id="btn-export-md-2"/);
  assert.match(exporting, /id="btn-export-order-2"[^>]*aria-describedby="export-order-hint"/);
  assert.match(exporting, /The order-only export leaves out notes, summaries, progress and availability overrides\./);
  for (const id of ['restore-report', 'btn-undo-restore', 'salvage-list', 'salvage-report', 'api-report', 'cache-report', 'btn-wipe']) {
    assert.ok(settings.includes(`id="${id}"`));
    assert.ok(!exporting.includes(`id="${id}"`) && !advanced.includes(`id="${id}"`), `${id} must not be hidden by optional configuration`);
  }
  assert.match(advanced, /id="form-settings"[\s\S]*?id="api-base"/);
  assert.ok(settings.indexOf('<h2>Advanced</h2>') < settings.indexOf('id="metadata-settings"'));
});

test('#1061 story summaries have no reveal controls, setting or spoiler label', () => {
  const html = read('../src/index.html');
  assert.doesNotMatch(html, /btn-(hero|issue)-description|opt-description-hiding|description-hiding/);
  assert.doesNotMatch(html, /may contain spoilers/i);
  assert.equal(existsSync(new URL('../src/js/lib/synopsisDisclosure.js', import.meta.url)), false);
});

test('#1789 story summaries are linked, never loaded: no loading controls, and both Story Summary links ship hidden', () => {
  const html = read('../src/index.html');
  for (const id of ['synopsis-status', 'btn-cancel-synopsis', 'btn-synopsis', 'issue-synopsis-status',
    'btn-issue-synopsis', 'btn-cancel-issue-synopsis']) {
    assert.doesNotMatch(html, new RegExp(`id="${id}"`), `${id} would load summaries`);
  }
  assert.doesNotMatch(html, /Load story summary|Fetch synopses/);
  for (const id of ['btn-hero-summary', 'btn-issue-summary']) {
    const link = html.match(new RegExp(`<a\\b([^>]*\\bid="${id}"[^>]*)>([\\s\\S]*?)<\\/a>`));
    assert.ok(link, `${id} exists as a link`);
    assert.match(link[1], /\btarget="_blank"/);
    assert.match(link[1], /\brel="noopener noreferrer"/);
    // Hidden until the view paints a verified address, so a comic with none never shows a dead link.
    assert.match(link[1], /\shidden(?=[\s>]|$)/);
    assert.equal(link[2].trim(), 'Story Summary');
  }
});

test('Coming up Read buttons carry their name once, with no title repeating it', () => {
  // UX-29: the title repeated the accessible name as a description, so it was announced twice.
  const source = read('../src/js/views/reading.js');
  const start = source.indexOf("class: 'tile-read',");
  const end = source.indexOf('}, readerAction(new Date(), { app })),', start);
  assert.ok(end > start, 'the Coming up Read button must have an explicit boundary');
  const button = source.slice(start, end);
  assert.notEqual(start, -1, 'the Coming up Read button moved');
  assert.match(button, /'aria-label': readName/);
  assert.doesNotMatch(button, /\btitle:/);
});
