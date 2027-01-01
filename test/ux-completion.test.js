import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { VIEWS } from '../src/js/lib/route.js';
import { HOME_CATEGORIES, LIBRARY_LINKS_ROUTE, ROUTED_CATEGORIES } from '../src/js/lib/catalog.js';
import { legacyReadingOrder } from '../src/js/lib/legacyReadingOrders.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const html = read('src/index.html');
const main = read('src/js/main.js');
const reading = read('src/js/views/reading.js');
const add = read('src/js/views/add.js');
const catalogPresentation = read('src/js/views/shared/catalog-presentation.js');
const catalogView = read('src/js/views/catalog.js');
const library = read('src/js/lib/library.js');
const libraryView = read('src/js/views/library.js');
const styles = read('src/styles.css');

test('exact build and ordinary title reflow have scoped wrapping contracts', () => {
  const runner = read('scripts/browser-check.mjs');
  assert.ok(runner.includes('windows-msix 3.2.0.0; candidate; source 8ae81a17805e2e67772bea932ee721e817b68157.'));
  assert.ok(runner.includes('avengers_defenders_war.json'));
  assert.match(styles, /#about-build \{ overflow-wrap: anywhere; \}/);
  assert.match(styles, /\.catalog-card-title \{[^}]*overflow-wrap: anywhere/);
});

test('the Markdown example is explicitly focusable and named by its existing heading', () => {
  assert.match(html, /<pre tabindex="0" aria-labelledby="import-guide-h">/);
  assert.match(styles, /\.import-guide pre:focus-visible \{[^}]*outline:/);
});

function filesUnder(relativeDir, extension) {
  const out = [];
  const visit = (relativeDirPath) => {
    for (const entry of readdirSync(join(ROOT, relativeDirPath), { withFileTypes: true })) {
      const relativePath = join(relativeDirPath, entry.name);
      if (entry.isDirectory()) visit(relativePath);
      else if (entry.isFile() && entry.name.endsWith(extension)) out.push(relativePath);
    }
  };
  visit(relativeDir);
  return out;
}

const productCopy = [
  withoutComments(html),
  main.replace(/^\s*\/\/.*$/gm, ''),
  add.replace(/^\s*\/\/.*$/gm, ''),
  read('src/js/lib/catalog.js').replace(/^\s*\/\/.*$/gm, ''),
  library.replace(/^\s*\/\/.*$/gm, ''),
  ...filesUnder('src/data', '.json').map((path) => (
    JSON.stringify(JSON.parse(read(path)), productJson)
  )),
  ...filesUnder(join('src', 'data', 'orders'), '.md').map(read),
].join('\n');

function between(source, startText, endText) {
  const start = source.indexOf(startText);
  assert.notEqual(start, -1, `missing ${startText}`);
  const end = source.indexOf(endText, start + startText.length);
  assert.notEqual(end, -1, `missing ${endText} after ${startText}`);
  return source.slice(start, end);
}

test('the rail groups Reading, Explore and App while Library and Search own their child pages', () => {
  const rail = between(html, '<nav id="sidebar-nav"', '</nav>');
  assert.match(rail, /<h2 id="rail-reading" class="rail-h">Reading<\/h2>/);
  assert.match(rail, /id="list-nav"/, 'the conditional Continue reading slot left the rail');
  assert.deepEqual([...rail.matchAll(/class="rail-h">([^<]+)<\/h2>/g)].map(([, name]) => name), ['Reading', 'Explore', 'App']);
  // Explore's rows are built from Home's own category list, so none is written into the markup.
  assert.match(rail, /<ul id="explore-nav" class="rail-list" aria-labelledby="rail-explore"><\/ul>/);
  assert.match(between(rail, 'id="rail-reading"', 'class="nav-group nav-foot"'), /data-view="library"[\s\S]*data-view="add"/,
    'Search no longer sits in Reading beside Library');
  assert.doesNotMatch(rail, /data-view="browse"/, 'Browse returned to the rail');
  for (const view of ['library', 'add', 'data', 'about']) {
    assert.match(rail, new RegExp(`data-view="${view}"`), `${view} is missing from the fixed rail`);
  }
  for (const child of ['library-read', 'progress', 'library-manual', 'catalog', 'lines', 'young-readers', 'spotlights', ...['add-search', 'add-series', 'add-creator', 'add-import', 'add-manual']]) {
    assert.doesNotMatch(rail, new RegExp(`data-view="${child}"`), `${child} still grows the rail`);
  }
  assert.match(main, /function railParentView\(next\)/, 'child pages no longer select their rail hub');
  assert.match(main, /ROUTED_CATEGORIES\.some\(\(\{ route \}\) => route === next\)/);
  assert.deepEqual(ROUTED_CATEGORIES.map(({ route }) => route), [
    ...HOME_CATEGORIES.map(({ route }) => route),
    LIBRARY_LINKS_ROUTE,
  ], 'every Home category and standalone browse page must select the Home hub');
  assert.equal(HOME_CATEGORIES[0].route, 'critics-picks', "Critic's Picks is a Home category, so it is not routed twice");
  assert.match(main, /ADD_VIEWS\.includes\(next\)/);
  assert.match(main, /LIBRARY_VIEWS\.some\(\(\{ value \}\) => value === next\)/);
});

test('one shared renderer integrates Back with breadcrumbs without adding it to dialogs', () => {
  assert.match(main, /function renderBreadcrumbs\(\)/);
  assert.match(main, /const trail = breadcrumbHierarchy\(\{/);
  assert.match(main, /el\('nav', \{ class: 'breadcrumb', 'aria-label': 'Breadcrumb' \}\)/);
  assert.match(main, /if \(existing\?\.dataset\.trail === trailKey\) return;/);
  assert.match(main, /if \(!existing\) head\.before\(breadcrumb\);/);
  assert.match(main, /const backAvailable = navigationPosition\.canGoBack && !isRoot;/);
  assert.match(main, /syncHash\(\{ push \}\);\s*if \(next === 'read'\) rememberAbout\(\);\s*renderBreadcrumbs\(\);/);
  assert.match(main, /if \(\(!trail\.length && !backAvailable\) \|\| \(isRoot && isNarrow\)\)/);
  assert.match(main, /const issueView = createIssueView\(\{[\s\S]*?\n\s*renderBreadcrumbs,[\s\S]*?\n\}\);/);
  assert.doesNotMatch(html, /<dialog[^>]*>[\s\S]*?class="breadcrumb"/);
  assert.doesNotMatch(main, /#preview[\s\S]{0,120}renderBreadcrumbs|#ask[\s\S]{0,120}renderBreadcrumbs/);
  assert.match(styles, /\.breadcrumb ol\s*\{[^}]*flex-wrap:\s*wrap;/s);
  assert.match(styles, /\.breadcrumb li\s*\{[^}]*overflow-wrap:\s*anywhere;/s);
});

test('the narrow rail override follows the base rule it must replace', () => {
  const baseRail = styles.match(/\.rail\s*\{[^}]*position:\s*sticky;[^}]*height:\s*100vh;[^}]*\}/s);
  const narrowRail = styles.match(/@media \(max-width:\s*880px\)\s*\{[\s\S]*?\.shell, \.shell\.railed\s*\{[^}]*grid-template-columns:[^;]+;[\s\S]*?\.rail\s*\{[^}]*position:\s*static;[^}]*height:\s*auto;[^}]*\}/s);
  assert.ok(baseRail, 'the base rail no longer owns the wide sticky viewport');
  assert.ok(narrowRail, 'the 880px layout no longer restores document flow');
  assert.ok(
    narrowRail.index > baseRail.index,
    'the base rail overrides the earlier narrow rule at equal specificity',
  );
});

// #866: a plain `1fr` column has an automatic minimum, so the open menu's one-line list name grew
// it past the screen and the whole page scrolled sideways.
test('the narrow single column stays the width of the screen whatever the menu holds', () => {
  assert.match(styles, /@media \(max-width:\s*880px\)\s*\{\s*\.shell, \.shell\.railed\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\);/);
});

test('product labels use Reading List while authored guide titles retain their own wording', () => {
  const guides = JSON.parse(read('src/data/catalog.json')).lists;
  // Retired guides keep their authored titles for saved lists, outside the live catalog.
  const retired = ['xmen-claremont', 'xmen-claremont-complete'].map((id) => legacyReadingOrder(id));
  const labels = [...guides, ...retired].reduce((copy, { name }) => copy.split(name).join(''), productCopy);
  const terms = labels
    .replace(/Comic Book Reading Orders/g, '')
    // Two 5.4.0 lead-up checklists cite Comic Book Herald section headings by their exact wording,
    // as sourceSection does; "Blood Hunt" itself is a guide name and is already stripped above.
    .replace(/ Graphic Novel Reading Order|House of X and Powers of X Reading Order/g, '')
    // The owner-approved mission in docs/BRAND_GUIDELINES.md is quoted verbatim on About.
    .replace(/Our mission is to make Marvel reading orders easier to follow/g, '')
    // The owner approved the file import copy on #1433 word for word, lowercase included.
    // The owner approved The Maker's closing pointer word for word on 2026-12-01, lowercase included.
    .replace(/continue with the New Ultimate Universe reading list\./g, '')
    // The owner approved the Marvel-only question's explanation word for word on 2026-12-13.
    .replace(/from the app\\?'s reading lists for you/g, '')
    .replace(/This reading list couldn\\'t be opened|You can paste your reading list instead|from a pasted reading list on|Does this reading list contain only Marvel comics\?|Or paste your reading list below\./g, '')
    .match(/\breading (?:orders?|lists?)\b/gi) ?? [];
  assert.ok(terms.length > 0, 'the product no longer contains any Reading List labels to check');
  // "Reading order" names the switch between a list's two orders, a label the owner approved verbatim.
  assert.deepEqual([...new Set(terms)].sort(),   ['Reading List', 'Reading Lists', 'Reading order', 'reading order']);
  assert.doesNotMatch(productCopy, /\breading\s+\$\{/i, 'a dynamic label can bypass the capitalization contract');
  assert.equal(
    [...library.matchAll(/['"]My Reading List['"]/g)].length,
    1,
    'the default list name must have one source rather than repeated literals',
  );
  assert.doesNotMatch(`${main}\n${add}`, /['"]My Reading List['"]/);
  assert.match(add, /ensureList\(DEFAULT_LIST_NAME\)/);
});

test('Search groups the destinations the app can actually open', () => {
  const page = between(html, 'id="view-add"', 'id="view-add-search"');
  assert.match(page, /<h2 id="search-browse-h">Browse by<\/h2>/);
  for (const view of ['spotlights', 'catalog', 'genres', 'marvel-ages', 'add-import', 'add-manual']) {
    assert.ok(VIEWS.includes(view), `${view} is grouped on Search but is not a route`);
    assert.match(page, new RegExp(`data-view="${view}"`), `${view} is missing from the Search groups`);
  }
});

test('browse cards keep covers, credits and aligned actions', () => {
  const start = catalogPresentation.indexOf('function catalogCard');
  const body = catalogPresentation.slice(
    start,
    catalogPresentation.indexOf('function markOwnedPaths', start),
  );
  assert.match(body, /paintCoverUrl\(img, fallback, catalogCoverUrl\(list\)/);
  assert.match(body, /class: 'catalog-card'/);
  assert.match(body, /attributionLine\(list, \{ compact: true \}\)/, 'Visible source credit left the card');
  assert.doesNotMatch(body, /pathChooser\(/, 'variant radios are still standing on every card');
  assert.match(
    styles,
    /\.catalog-card-actions\s*\{[^}]*margin-top:\s*auto;/s,
    'card actions no longer stay aligned at the bottom of equal-height cards',
  );
});

test('the timeline is a vertical chronology rather than a separate year navigator', () => {
  assert.doesNotMatch(html, /id="catalog-timeline"/);
  assert.match(catalogPresentation, /class: 'timeline-flow'/);
  assert.match(catalogPresentation, /class: 'timeline-year-marker is-empty'/);
  assert.match(catalogView, /cardLevel: 'h4'/);
  assert.match(styles, /\.timeline-flow::before\s*\{[^}]*left:\s*var\(--timeline-axis\)/s);
  assert.match(styles, /\.timeline-year-marker\s*\{[^}]*position:\s*sticky;[^}]*padding:\s*var\(--space-2\) var\(--space-9\) var\(--space-2\) 0;/s);
  assert.match(styles, /\.railed \.nav-scroll\s*\{[^}]*scrollbar-width:\s*none;/s);
});

test('Home offers three equal primary path tracks and a responsive compact tier', () => {
  assert.match(
    styles,
    /\.home-paths\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/s,
    'the primary gateway does not give its three paths equal tracks',
  );
  assert.match(
    styles,
    /\.home-paths-secondary\s*\{[^}]*repeat\(auto-fit,[^}]*grid-auto-rows:\s*1fr;/s,
    'secondary gateway cards do not share equal row heights',
  );
  assert.match(
    styles,
    /\.home-path\s*\{[^}]*height:\s*100%;/s,
    'gateway cards do not fill their equal-height tracks',
  );
  assert.match(styles, /@media \(max-width:\s*620px\)\s*\{[^}]*\.home-paths-primary\s*\{[^}]*grid-template-columns:\s*1fr;/s);
});

test('Marvel Ages uses one generated accessible gateway instead of static markup', () => {
  assert.doesNotMatch(html, /id="view-marvel-ages"/);
  assert.match(main, /function renderPublishingIndex\(category, allStories\)/);
  assert.match(
    main,
    /if \(periods\) periods\.hidden = true;\s*if \(periodList\) periodList\.replaceChildren\(\);/,
  );
  assert.match(
    main,
    /if \(category\.kind === 'publishing-index'\) \{\s*renderPublishingIndex\(category, allStories\);\s*return;\s*\}/,
  );
  assert.match(
    main,
    /category\.kind === 'publishing-index' \? \[\] : \[\s*el\('section'/,
    'the gateway still receives the ordinary period picker',
  );
  for (const id of [
    'marvel-ages-earlier',
    'marvel-ages-earlier-h',
    'marvel-ages-earlier-list',
    'marvel-ages-modern',
    'marvel-ages-modern-h',
    'marvel-ages-modern-all',
    'marvel-ages-modern-list',
  ]) {
    assert.match(main, new RegExp(`['"]${id}['"]`), `${id} is missing`);
  }
  assert.match(main, /'aria-labelledby': 'marvel-ages-earlier-h'/);
  assert.match(main, /'aria-labelledby': 'marvel-ages-modern-h'/);
  assert.match(main, /text: 'No Reading Lists are published by age yet\.'/);
  assert.match(
    main,
    /labelledName\(\s*'Browse all Modern Age Reading Lists',\s*`\$\{modern\.label\}, \$\{modern\.count\} Reading Lists`,?\s*\)/,
  );
  assert.match(main, /showView\('age-modern', \{ push: true \}\)/);
});

test('saved Reading Lists use bounded responsive tiles instead of full-width rows', () => {
  assert.match(
    styles,
    // Fourth review C2: auto-fill keeps empty tracks, so one list holds a third of the row rather than
    // all of it, and the third-of-the-row floor allows three to a row at most.
    /\.yours\s*\{[^}]*grid-template-columns:\s*repeat\(auto-fill,\s*minmax\(max\(min\(100%,\s*max\(18rem,\s*16em\)\),\s*calc\(\(100% - 2 \* var\(--space-5\)\) \/ 3\)\),\s*1fr\)\)/s,
    'saved Reading Lists still expand into full-width rows',
  );
});

test('the continue-reading panel uses the same bounded measure', () => {
  assert.match(
    styles,
    /\.chero\s*\{[^}]*max-width:\s*72rem;/s,
    'the continue-reading panel still expands across every available pixel',
  );
});

test('Home headings are not explained twice', () => {
  assert.doesNotMatch(html, /id="home-sub"/);
  assert.match(html, /id="home-h" class="home-brand"><img class="home-wordmark home-wordmark--light"[^>]*\/><img class="home-wordmark home-wordmark--dark"[^>]*\/><span class="home-brand-text">Recap Page<\/span><\/h1>/);
  assert.doesNotMatch(html, /class="home-action"|Browse\. Choose\. Read\./);
  assert.match(styles, /#view-home > \.head\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\) minmax\(0,\s*auto\);/);
  assert.match(styles, /\.home-lockup\s*\{[^}]*grid-column:\s*1 \/ -1;[^}]*justify-items:\s*center;/);
  assert.doesNotMatch(main, /\$\('#home-h'\)\.textContent/);
  assert.doesNotMatch(html, /Featured journey|A place to start|Filter Reading Lists/);
  assert.match(catalogPresentation, /if \(blurb\) children\.push\(/);
});

test('standing explanations move behind disclosures or become compact labels', () => {
  for (const view of ['catalog', 'young-readers', 'spotlights']) {
    const page = between(html, `id="view-${view}"`, '\n          <section id="view-');
    assert.doesNotMatch(page, /<div class="sub">/, `${view} still has an explanatory page subtitle`);
  }
  assert.doesNotMatch(
    between(html, 'id="view-about"', '</main>'),
    /<div class="sub">/,
    'about still has an explanatory page subtitle',
  );
  assert.match(html, /<summary>How counts work<\/summary>/);
  assert.doesNotMatch(html, /id="progress-sub"|id="progress-note"/);
  assert.match(html, /<summary>What lookup sends<\/summary>/);
  assert.doesNotMatch(html, /Follow your system setting, or pick one and keep it/);
  assert.doesNotMatch(html, /Once a day, the app can ask GitHub/);
  assert.equal(existsSync(join(ROOT, 'src', 'js', 'lib', 'updateCheck.js')), false);
  assert.doesNotMatch(html, /opt-update-checks|btn-check-updates|update-check-report/);
  assert.doesNotMatch(
    main,
    /updateChecks|updateCheckedAt|updateSeenVersion|runAutomaticUpdateCheck|runExplicitUpdateCheck/,
  );
  assert.doesNotMatch(
    `${html}\n${main}`,
    /api\.github\.com\/repos\/raymond-nassar\/recap-page\/releases|marvel-reading-tracker-windows\.zip|delete the old folder|Unzip it anywhere/,
  );
  assert.match(libraryView, /class: 'library-sort', text: view\.sort/);
  assert.match(reading, /`\$\{upcoming\.length\} \$\{upcoming\.length === 1 \? 'comic' : 'comics'\}`/);
});

// UX-42 (#836): the names were only ever a hover tooltip, which a touch screen cannot show, so the
// words are drawn beside the icons on narrow and touch screens. The accessible names and the
// tooltip are unchanged, and a pointer at desktop width still sees the icons alone.
test('completion enjoyment controls keep their names and tooltips, and show their words where hover is unsure', () => {
  const wrapup = between(html, 'id="list-wrap-up"', 'id="completion-history-controls"');
  assert.doesNotMatch(wrapup, /id="list-completion-progress"|Your choice stays private/);
  assert.match(wrapup, /<legend>Did you enjoy this list\?<\/legend>/);
  for (const [id, label, icon] of [
    ['btn-enjoyed-list', 'Enjoyed', 'enjoyed-list-content'],
    ['btn-disliked-list', 'Did not enjoy', 'disliked-list-content'],
  ]) {
    const button = wrapup.match(new RegExp(`<button[^>]*id="${id}"[^>]*>[\\s\\S]*?<\\/button>`))?.[0];
    assert.ok(button);
    assert.match(button, /class="[^"]*btn-icon[^"]*has-tooltip/);
    assert.ok(button.includes(`aria-label="${label}"`));
    assert.ok(button.includes(`data-tooltip="${label}"`));
    assert.match(button, /aria-pressed="false"/);
    // The whole inside of the button: the span the view fills with the icon, then the words.
    assert.equal(button.slice(button.indexOf('>') + 1, button.lastIndexOf('</button>')),
      `<span id="${icon}"></span><span class="enjoyment-label">${label}</span>`,
      `${id} holds its icon and exactly its own name`);
  }
  assert.match(styles, /\.completion-enjoyment \.enjoyment-label \{ display: none; \}/);
  assert.match(styles, /@media \(max-width: 880px\), \(hover: none\) \{\s*\.completion-enjoyment \.btn-icon \{ padding: var\(--space-5\) var\(--space-7\); \}\s*\.completion-enjoyment \.enjoyment-label \{ display: inline; \}\s*\}/);
});

test('list reporting is an opt-in account-free Microsoft form with no saved-data prefill', () => {
  const dialog = between(html, '<dialog id="list-feedback"', '</dialog>');
  const link = dialog.match(/<a\b[^>]*id="list-feedback-link"[^>]*>[\s\S]*?<\/a>/)?.[0];
  const feedbackUrl = 'https://forms.cloud.microsoft/Pages/ResponsePage.aspx?id=DQSIkWdsW0yxEjajBLZtrQAAAAAAAAAAAAMAAEys2uVUMkJLVFlNTUhaUFk0NERQQzYxT0xSSDAwVy4u';
  assert.ok(link, 'the reporting dialog must contain its explicit external action');
  assert.ok(link.includes(`href="${feedbackUrl}"`), 'use the approved responder URL without reader data');
  assert.match(link, /target="_blank"/);
  assert.match(link, /rel="noopener noreferrer"/);
  assert.match(link, /referrerpolicy="no-referrer"/);
  assert.match(link, />Open feedback form<\/a>/);
  assert.match(dialog, />Report a list problem<\/h2>/);
  assert.match(dialog, /No account, name or email required/);
  assert.match(dialog, /Microsoft Forms opens outside Recap Page/);
  assert.match(dialog, /saved reading data and thumb choice are not attached/);
  assert.match(dialog, /Microsoft processes your form visit and submitted report/);
  assert.match(dialog, /Do not include notes, backups, reading progress or personal details/);
  assert.match(dialog, /private reporting policy/);
  assert.doesNotMatch(dialog, /GitHub requires|issues are public|<iframe|<script|<form\b|<input\b/);
  assert.doesNotMatch(html, /<(?:script|iframe|link)\b[^>]*(?:forms\.cloud\.microsoft|forms\.office\.com)/);
});

test('every search field may shrink to a narrow screen', () => {
  // The Android catalog-cards owner measures MCU Prep and Young readers at 200 per cent
  // text, where each made a 320px page 409px wide, and series-readability measures Find a series and
  // Browse a creator there, where they made a 360px page 422px wide (#871). Only the first runs in CI,
  // so the rule and its targets are held here.
  assert.match(styles, /#form-search, #form-series, #form-creator, #form-catalog-search, #form-young-readers-search, \.mcu-prep-search \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  assert.match(styles, /#form-search \.field-row, #form-series \.field-row, #form-creator \.field-row, #form-catalog-search \.field-row, #form-young-readers-search \.field-row, \.mcu-prep-search \.field-row \{ min-width: 0; \}/);
  for (const id of ['form-search', 'form-series', 'form-creator']) assert.match(html, new RegExp(`<form id="${id}" class="stack">`));
  assert.doesNotMatch(html, /id="form-lines-search"/);
  assert.match(html, /<form id="form-young-readers-search" class="stack" role="search"/);
  assert.match(read('src/js/views/mcu-prep.js'), /el\('form', \{ class: 'stack mcu-prep-search'/);
});

test('disclosure chevrons stay out of the names screen readers announce', () => {
  // UX-17: generated content joins an accessible name, so "List actions" was announced with its arrow.
  const chevrons = [...styles.matchAll(/content: "›";( content: "›" \/ "";)?/g)];
  assert.ok(chevrons.length >= 3, 'the disclosure chevrons moved out of the stylesheet');
  assert.deepEqual(chevrons.filter(([, alternative]) => !alternative).map(([match]) => match), [],
    'a chevron joins the name of its summary');
});

test('completion destinations are links that leave modifier clicks to the browser', () => {
  // UX-18: they were buttons, so a middle click or Open in new tab did nothing.
  const markup = html;
  assert.match(markup, /<a href="#\/completed" id="btn-completed-lists" class="btn btn-g">Completed lists<\/a>/);
  assert.match(markup, /<a href="#\/browse" id="btn-recommendation-browse" class="quiet">Browse Reading Lists<\/a>/);
  const source = read('src/js/views/completion.js');
  for (const owner of ['collectionOpen', 'recommendationBrowse']) {
    assert.match(source, new RegExp(`nodes\\.${owner}\\.addEventListener\\('click', \\(event\\) => \\{\\s*if \\(!isPlainNavigation\\(event\\)\\) return;`),
      `${owner} intercepts modifier clicks`);
  }
  assert.match(source, /el\('a', \{\s*class: 'btn btn-g',\s*href: formatRoute\(\{ view: 'completed' \}\),\s*text: 'View completed lists',/);
});

// The tie-in credit is an attribution the owner approved verbatim, not the app's Reading List
// label, so only that exact value in that field of the approved guides leaves the label scan.
// Declared last and hoisted, so the evidence cited above keeps its lines.
function productJson(key, value) {
  if (key === 'sourceSection') return undefined;
  // Under Q62 (2026-12-03) criticCredit shows this title as the quoted, linked name of the page
  // that picked the list. It is the cited page's own wording, like a guide title, not our label.
  if (key === 'recommendedBy' && Array.isArray(value)) {
    return value.map(({ title: _title, ...credit }) => credit);
  }
  if (key !== 'sourceOrigin') return value;
  const revisions = JSON.parse(read('scripts/data/mcu-prep-tie-in-revisions.json'));
  const approved = revisions.guides.some(({ id }) => id === this.id);
  return approved && value === revisions.credit.after ? undefined : value;
}

// Repeated until nothing changes, because removing one comment can join the text either side of it
// into another. A single pass is what code scanning flagged here.
function withoutComments(text) {
  let previous;
  let stripped = text;
  do {
    previous = stripped;
    stripped = stripped.replace(/<!--[\s\S]*?-->/g, '');
  } while (stripped !== previous);
  return stripped;
}
