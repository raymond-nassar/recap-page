import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, sep, extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CSP } from '../server.mjs';
import { prepareAndroid, ANDROID_ASSET_DIR } from './prepare-android.mjs';
import { LOCAL_SERVER_HEALTH_PATH, LOCAL_SERVER_HEADER_NAME, LOCAL_SERVER_HEADER_VALUE } from '../src/js/lib/localServer.js';
import { createEmptyState, createList, addIssuesToList, setIssueNote, markRead, setDeferred, setOverride } from '../src/js/lib/model.js';
import { KEY } from '../src/js/storage.js';
import { LIST_HISTORY_FORMAT, LIST_HISTORY_KEY } from '../src/js/lib/listHistory.js';
import { SAVE_EDUCATION_KEY, SAVE_EDUCATION_STATE } from '../src/js/lib/saveEducation.js';
import { issuePresentation } from '../src/js/lib/issueFocus.js';
import { linkedReadingOptions, manualLinkFeedback } from './browser-marvel-interim.mjs';
import { appLinkFor, appSummaryLinkFor } from '../src/js/lib/marvelComicsApp.js';
import { editionRelations } from '../src/js/lib/collectedEditions.js';
import { homeUpdatesContent } from '../src/js/lib/homeUpdatesContent.js';
import { HOME_UPDATES_SEEN_KEY } from '../src/js/lib/homeUpdatesSeen.js';
import { availableHomeCategories, catalogEntries, groupCatalog, HOME_CATEGORIES, publishingAgeGroups } from '../src/js/lib/catalog.js';
import { parseRoute } from '../src/js/lib/route.js';
import { universeDefinitions } from '../src/data/universeCatalog.js';
import { catalogCardProfiles, catalogCardReadability } from './browser-android-catalog-cards.mjs';
import { POSTER_COVER_SVG, issuePosterCheck, issuePosterFixtures, issuePosterProfiles } from './browser-android-issue-poster.mjs';
import { ERA_TILES, ratio } from './check-palette.mjs';
import { HOME_TILE_PARTS, PERIOD_TILE_PARTS, decodePng, tileContrast } from './lib/painted-contrast.mjs';
import { escapeShellDialog, measureShellDialog, shellVerdicts } from './lib/dialog-shell.mjs';
import { touchFeedbackCheck } from './lib/touch-feedback.mjs';
import { singleListCatalog } from './lib/android-catalog-fixture.mjs';
import { androidPhoneProfiles, phoneLayoutScenarios } from './browser-phone-layout.mjs';
import { legacyPackagedOrders, listRevisions } from './browser-list-revisions.mjs';
import {
  catalogFacets, defaultPath, filterByFacet, filterBySpotlightKind,
  parseCatalog, searchCatalog, shelfLists, sortSpotlightStories,
  sourceLabel, sourceLink, spotlightKindLabel, spotlightSortLabel, storyTypeFacets, storyTypeStarters, storyTypeStories,
} from '../src/js/lib/catalog.js';

const onlyArgs = process.argv.filter((arg) => arg === '--only' || arg.startsWith('--only='));
const allowedModes = new Set([
  'mobile-ui', 'phone-header', 'launcher', 'series-readability', 'note-readability', 'category-readability',
  'marvel-ages-target', 'catalog-cards', 'alignment', 'reading-facts-ax', 'reading-composition', 'spotlight-controls', 'home-updates',
  'done-hint', 'completion-focus', 'long-list-name', 'selection-bar', 'milestones', 'save-notice', 'home-continue',
  'progress-glance',
  'confirmations', 'issue-poster',
  'story-types', 'touch-feedback', 'phone-layout', 'universes', 'list-revisions', 'legacy-offline', 'collected-editions',
]);
if (onlyArgs.length > 1 || (onlyArgs.length && !allowedModes.has(onlyArgs[0].slice('--only='.length)))) {
  throw new Error('Choose one exact supported Android --only selector; comma selections are not supported');
}
const homeUpdatesOnly = onlyArgs[0] === '--only=home-updates';
if (homeUpdatesOnly && process.argv.includes('--without-mobile-style')) throw new Error('Home updates requires normal Android styles');
const driver = process.env.MRT_PUPPETEER || join(homedir(), '.mrt-scratch', 'node_modules', 'puppeteer-core', 'lib', 'puppeteer', 'puppeteer-core.js');
const edge = process.env.MRT_EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
if (!existsSync(driver) || !existsSync(edge)) {
  throw new Error('Set MRT_PUPPETEER to an external puppeteer-core entry file and MRT_EDGE to installed Edge. Do not install the driver in this repository.');
}
const puppeteer = (await import(pathToFileURL(driver).href)).default;
await prepareAndroid();
let root = resolve(ANDROID_ASSET_DIR);
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const noStyle = process.argv.includes('--without-mobile-style');
const mobileUi = process.argv.includes('--only=mobile-ui');
const phoneHeader = process.argv.includes('--only=phone-header');
const touchFeedback = process.argv.includes('--only=touch-feedback');
const launcherOnly = process.argv.includes('--only=launcher');
const seriesReadability = process.argv.includes('--only=series-readability');
const noteReadability = process.argv.includes('--only=note-readability');
const categoryReadability = process.argv.includes('--only=category-readability');
const universesOnly = process.argv.includes('--only=universes');
const storyTypesOnly = process.argv.includes('--only=story-types');
const marvelAgesTarget = process.argv.includes('--only=marvel-ages-target');
const doneHint = process.argv.includes('--only=done-hint');
const completionFocus = process.argv.includes('--only=completion-focus');
const milestoneMode = process.argv.includes('--only=milestones');
const saveNotice = process.argv.includes('--only=save-notice');
const homeContinue = process.argv.includes('--only=home-continue');
const progressGlance = process.argv.includes('--only=progress-glance');
const longListName = process.argv.includes('--only=long-list-name');
const confirmations = process.argv.includes('--only=confirmations');
const selectionBar = process.argv.includes('--only=selection-bar');
const catalogReadability = process.argv.includes('--only=catalog-cards');
const issuePoster = process.argv.includes('--only=issue-poster');
const alignment = process.argv.includes('--only=alignment');
const alignmentBaseline = process.argv.includes('--alignment-baseline');
const alignmentMutation = process.argv.includes('--alignment-without-centering');
if (alignment || alignmentBaseline || alignmentMutation) {
  assert.ok(alignment && process.argv.filter((arg) => arg.startsWith('--only=')).length === 1
    && process.env.MRT_ALIGNMENT_OUTPUT && !noStyle, 'Alignment requires one mode, normal styles and MRT_ALIGNMENT_OUTPUT');
  assert.ok(alignmentBaseline || process.env.MRT_ALIGNMENT_BASELINE, 'Alignment comparison requires MRT_ALIGNMENT_BASELINE');
  assert.ok(!alignmentMutation || (!alignmentBaseline && process.argv.includes('--case=A03')
    && !process.env.MRT_ANDROID_SCREENSHOTS), 'Alignment mutation requires only A03 without screenshots');
}
const placeholderAx = process.argv.includes('--catalog-placeholder-ax');
if (placeholderAx) {
  assert.ok(catalogReadability && process.argv.filter((arg) => arg.startsWith('--only=')).length === 1
    && !noStyle, 'Placeholder AX proof requires only the catalog-cards mode with normal styles');
}
const readingFactsAx = process.argv.includes('--only=reading-facts-ax');
const readingComposition = process.argv.includes('--only=reading-composition') || readingFactsAx;
const spotlightControls = process.argv.includes('--only=spotlight-controls');
const spotlightCase = process.argv.find((arg) => arg.startsWith('--spotlight-case='))?.split('=')[1];
if (spotlightCase) {
  assert.ok(spotlightControls && ['baseline', 'density', 'summary', 'lifecycle', 'native-keyboard', 'geometry'].includes(spotlightCase),
    'Unknown spotlight case');
}
if (spotlightCase === 'native-keyboard') {
  assert.ok(process.argv.includes('--viewport=360x800') && !process.env.MRT_ANDROID_SCREENSHOTS,
    'Native keyboard comparison requires the single360 profile and no screenshots');
}
if (spotlightCase === 'geometry') {
  assert.ok(process.argv.includes('--viewport=320x740@2'),
    'Geometry confirmation requires the existing320x740@2 profile');
}
const spotlightEvidence = [];
const spotlightGeometry = [];
const readingCaseArg = process.argv.find((arg) => arg.startsWith('--reading-composition-case='));
const readingCase = readingCaseArg?.slice('--reading-composition-case='.length);
if (readingCaseArg !== undefined) {
  assert.ok(readingComposition && !readingFactsAx
    && ((readingCase === 'M01' && process.argv.includes('--viewport=360x800'))
      || (readingCase === 'near-end' && !process.argv.some((arg) => arg.startsWith('--viewport=')))),
  'Reading case selection requires M01 at 360x800 or near-end at its two phone profiles');
}
if (readingFactsAx) {
  assert.ok(process.env.MRT_READING_AX_EVIDENCE && !process.env.MRT_ANDROID_SCREENSHOTS
    && !process.argv.some((arg) => arg.startsWith('--viewport=') || arg.startsWith('--case=')),
  'Factual AX confirmation requires MRT_READING_AX_EVIDENCE, all five mobile profiles, and no screenshots');
}
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://127.0.0.1').pathname;
  if (path === LOCAL_SERVER_HEALTH_PATH) {
    res.writeHead(204, { [LOCAL_SERVER_HEADER_NAME]: LOCAL_SERVER_HEADER_VALUE }).end();
    return;
  }
  try {
    const target = resolve(root, `.${decodeURIComponent(path === '/' ? '/index.html' : path)}`);
    if (!target.startsWith(root + sep)) throw new Error('Outside assets');
    const bytes = noStyle && path === '/android/mobile.css' ? '' : await readFile(target);
    res.writeHead(200, {
      'content-type': `${mime[extname(target)] || 'application/octet-stream'}; charset=utf-8`,
      'content-security-policy': `${CSP}; frame-src 'none'; worker-src 'none'`,
      'cache-control': 'no-store',
    }).end(bytes);
  } catch {
    res.writeHead(404).end('Not found');
  }
});

async function homeUpdatesCheck(page, label) {
  await route(page, 'home');
  const batch = homeUpdatesContent.batch;
  const before = await page.evaluate((key) => ({
    hash: location.hash,
    entries: Object.fromEntries(Object.keys(localStorage).filter((name) => name !== key)
      .sort().map((name) => [name, localStorage.getItem(name)])),
  }), HOME_UPDATES_SEEN_KEY);
  const initial = await page.evaluate(() => ({
    open: document.querySelector('#home-updates').open,
    new: !document.querySelector('#home-updates-new').hidden,
    center: (() => {
      const heading = document.querySelector('#home-h').getBoundingClientRect();
      const head = document.querySelector('#view-home > .head').getBoundingClientRect();
      return Math.abs(heading.x + heading.width / 2 - head.x - head.width / 2);
    })(),
  }));
  check(!initial.open && initial.new === Boolean(batch) && initial.center <= 1,
    `${label}: quiet news stays closed beside a full-width centered phone heading`);
  await click(page, '#home-updates-toggle');
  await page.waitForFunction(() => document.querySelector('#home-updates').open);
  if (batch) {
    await page.waitForFunction((key, id) => localStorage.getItem(key) === String(id), {}, HOME_UPDATES_SEEN_KEY, batch.id);
    await page.waitForFunction(() => [...document.querySelectorAll('[data-home-updates-list]')].every((node) => !node.disabled));
    for (const summary of await page.$$('#home-updates .home-updates-more > summary')) {
      await summary.evaluate((node) => node.click());
    }
    const all = await page.evaluate(() => ({
      features: [...(document.querySelector('[data-home-updates-section="features"]')?.querySelectorAll('li') ?? [])].map((node) => node.textContent),
      ids: [...document.querySelectorAll('[data-home-updates-list]')].map((node) => node.dataset.homeUpdatesList),
      new: document.querySelector('#home-updates-new').hidden,
      bounds: (() => {
        const panel = document.querySelector('#home-updates-panel');
        const box = panel.getBoundingClientRect();
        return { left: box.left, right: box.right, height: box.height, scroll: panel.scrollHeight > panel.clientHeight };
      })(),
      targets: [...document.querySelectorAll('#home-updates button, #home-updates summary')]
        .filter((node) => node.getClientRects().length).map((node) => {
          const box = node.getBoundingClientRect();
          return { text: node.textContent.trim(), width: box.width, height: box.height };
        }),
    }));
    check(JSON.stringify(all.features) === JSON.stringify(batch.features)
        && JSON.stringify(all.ids) === JSON.stringify(batch.listIds) && all.new,
    `${label}: More exposes every generated feature and exact guide while New clears`);
    check(all.bounds.left >= -1 && all.bounds.right <= 391 && all.bounds.height <= 844 * .7 + 1
        && (batch.features.length + batch.listIds.length < 10 || all.bounds.scroll)
        && all.targets.every((target) => target.width >= 48 && target.height >= 48),
    `${label}: the bounded panel wraps with internal scroll and every target at least 48px (${JSON.stringify(all)})`);
    if (batch.listIds.length) {
      const last = batch.listIds.at(-1);
      await click(page, `[data-home-updates-list="${last}"]`);
      await page.waitForFunction(() => document.querySelector('#preview').open);
      const entry = catalog.lists.find((list) => list.id === last);
      check(await page.$eval('#preview-h', (node) => node.textContent) === entry.name,
        `${label}: the final guide opens existing Preview by its real catalog identity`);
      await backDialog(page);
      check(await page.evaluate(() => document.activeElement.id === 'home-updates-toggle'),
        `${label}: Preview restores a visible summary, not its hidden panel child`);
    }
  } else {
    check(await page.$eval('#home-updates-content', (node) => node.textContent.includes('No new highlights'))
        && await page.evaluate((key) => localStorage.getItem(key) === null, HOME_UPDATES_SEEN_KEY),
    `${label}: null highlights show their explicit empty state without acknowledgment`);
  }
  if (await page.$eval('#home-updates', (node) => node.open)) await click(page, '#home-updates-close');
  await click(page, '#home-updates-toggle');
  await click(page, '#home-updates-close');
  check(await page.evaluate(() => document.activeElement.id === 'home-updates-toggle'),
    `${label}: explicit Close restores the summary`);
  await click(page, '#home-updates-toggle');
  await page.evaluate(() => {
    document.querySelector('#btn-rail-toggle').click();
    document.querySelector('#preview').showModal();
  });
  async function back() {
    const length = await page.evaluate(() => window.__androidTest.replies.length);
    await page.evaluate(() => window.__androidTest.back());
    await page.waitForFunction((count) => window.__androidTest.replies.length > count, {}, length);
    return page.evaluate(() => window.__androidTest.replies.at(-1).handled);
  }
  check(await back() && await page.evaluate(() => !document.querySelector('#preview').open
      && document.querySelector('#btn-rail-toggle').getAttribute('aria-expanded') === 'true'
      && document.querySelector('#home-updates').open), `${label}: actual bridge Back consumes the dialog first`);
  check(await back() && await page.evaluate(() => document.querySelector('#btn-rail-toggle').getAttribute('aria-expanded') === 'false'
      && document.querySelector('#home-updates').open), `${label}: actual bridge Back consumes narrow navigation next`);
  check(await back() && await page.evaluate(() => !document.querySelector('#home-updates').open
      && document.activeElement.id === 'home-updates-toggle'), `${label}: actual bridge Back closes visible news synchronously`);
  check(await back() === false, `${label}: no overlay remains, so native Back is unhandled`);
  const after = await page.evaluate((key) => ({
    hash: location.hash,
    entries: Object.fromEntries(Object.keys(localStorage).filter((name) => name !== key)
      .sort().map((name) => [name, localStorage.getItem(name)])),
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  }), HOME_UPDATES_SEEN_KEY);
  check(JSON.stringify(after.entries) === JSON.stringify(before.entries) && after.hash === before.hash && !after.overflow,
    `${label}: news preserves all other storage, route and page width`);
}
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;
const catalog = JSON.parse(await readFile(new URL('../src/data/catalog.json', import.meta.url)));
const orderEntry = catalog.lists.find((entry) => entry.id === 'house-of-m');
assert.ok(orderEntry, 'House of M fixture must exist');
const order = JSON.parse(await readFile(new URL(`../src/data/${orderEntry.file}`, import.meta.url)));
let browser;
let assertions = 0;
const failures = [];
function check(value, message) {
  if (!value) failures.push(message);
  assertions++;
}
async function click(page, selector) {
  // Advanced and the danger zone start closed; a reader opens one before reaching inside it.
  await page.waitForSelector(selector);
  await page.$eval(selector, (node) => {
    const section = node.closest('details.setgroup-disclosure');
    if (section && !section.open && !section.querySelector(':scope > summary').contains(node)) {
      section.querySelector(':scope > summary').click();
    }
    // Report a list problem and Completed lists wait in the wrap-up's More.
    const more = node.closest('#list-wrap-up-more');
    if (more && !more.open && !more.querySelector(':scope > summary').contains(node)) more.open = true;
  });
  await page.waitForSelector(selector, { visible: true });
  await page.$eval(selector, (node) => node.click());
}
async function route(page, name) {
  await page.evaluate((view) => { location.hash = `#/${view}`; }, name);
  // #831: Browse's address opens Home at its category cards.
  await page.waitForSelector(`#view-${name === 'browse' ? 'home' : name}:not([hidden])`);
}
async function universesCheck(page, label) {
  const saved = () => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort()
    .map((key) => [key, localStorage.getItem(key)])));
  const before = await saved();
  const fit = async (view) => {
    const result = await page.$eval(`#view-${view}`, (node) => ({
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      links: [...node.querySelectorAll('a.universe-target, .universe-card .catalog-card-preview, #universe-browse a')].filter((link) => link.getClientRects().length
        && !link.closest('[hidden]')).map((link) => {
        const rect = link.getBoundingClientRect();
        return { text: link.textContent.trim(), width: rect.width, height: rect.height,
          left: rect.left, right: rect.right };
      }),
    }));
    check(!result.overflow, `${label} ${view}: no horizontal overflow`);
    check(result.links.length > 0 && result.links.every((link) => link.width >= 24 && link.height >= 48),
      `${label} ${view}: every visible destination retains a touch target ${JSON.stringify(result.links)}`);
    check(result.links.every((link) => link.left >= -1 && link.right <= page.viewport().width + 1),
      `${label} ${view}: destination labels stay within the viewport`);
  };
  await route(page, 'universes');
  await page.waitForFunction((count) => document.querySelectorAll('#universes-results .universe-card').length === count,
    {}, universeDefinitions.length);
  check(await page.$eval('#universes-count', (node) => !node.hasAttribute('role') && !node.hasAttribute('aria-live')),
    `${label}: typing does not rewrite a live count region`);
  await fit('universes');
  await page.$eval('#universes-q', (node) => {
    node.value = 'Earth1610';
    node.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitForFunction(() => document.querySelectorAll('#universes-results .universe-card').length === 1);
  check(await page.$eval('#universes-results a', (node) => node.getAttribute('href') === '#/universe/ultimate-marvel'),
    `${label}: squeezed Earth designation finds the original Ultimate reality`);
  await click(page, '#universes-results a');
  await page.waitForSelector('#view-universe:not([hidden])');
  await page.waitForFunction(() => !document.querySelector('#universe-lists-status').textContent.startsWith('Loading'));
  check(await page.$eval('#universe-lists', (node) => node.textContent.includes('Ultimate Spider-Man')),
    `${label}: Ultimate Spider-Man belongs on Earth-1610`);
  await fit('universe');
  await page.goBack({ waitUntil: 'networkidle0' });
  await page.waitForSelector('#view-universes:not([hidden])');
  check(await page.$eval('#universes-q', (node) => node.value === 'Earth1610'),
    `${label}: Back retains the Universe query`);
  await page.$eval('#universes-q', (node) => {
    node.value = 'not-a-real-reality';
    node.dispatchEvent(new Event('input', { bubbles: true }));
  });
  check(await page.$eval('#universes-count', (node) => node.textContent.startsWith('No universes match')),
    `${label}: no matches offer a clear next step`);
  await page.evaluate(() => { location.hash = '#/universe/earth-616'; });
  await page.waitForFunction(() => document.querySelector('#universe-h').textContent === 'Marvel Universe');
  const primary = await page.evaluate(() => ({
    links: [...document.querySelectorAll('#universe-browse a')].map((node) => node.getAttribute('href')),
    sections: ['universe-reading-lists', 'universe-series', 'universe-comics']
      .every((id) => document.getElementById(id).hidden),
  }));
  check(JSON.stringify(primary.links) === JSON.stringify(['#/catalog', '#/marvel-ages']) && primary.sections,
    `${label}: Marvel Universe contains the two approved browsing destinations, not fragments`);
  await fit('universe');
  // Universes and Creators wear their Home card's color as a top bar over a soft wash, as every
  // other Home category page does, in both themes and at the phone's own width.
  const original = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  for (const name of ['dark', 'light']) {
    await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, name);
    for (const view of ['universes', 'creators']) {
      await route(page, 'home');
      const channel = await page.$eval(`#view-home .home-path[data-category="${view}"]`, (card) =>
        getComputedStyle(card).getPropertyValue('--home-path-line').trim().split(/\s+/).join(', '));
      await route(page, view);
      const head = await page.$eval(`#view-${view} > .head`, (node) => ({
        edge: getComputedStyle(node, '::before').backgroundColor,
        wash: getComputedStyle(node).backgroundImage,
        title: getComputedStyle(node.querySelector('h1')).color === getComputedStyle(document.body).color,
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      }));
      check(channel && head.edge === `rgb(${channel})` && head.wash.includes(`rgba(${channel}, 0.13)`) && head.title
        && !head.overflow, `${label} ${name} ${view}: header wears its Home card's color ${JSON.stringify({ channel, ...head })}`);
    }
  }
  await page.evaluate((value) => {
    if (value === null) document.documentElement.removeAttribute('data-theme');
    else document.documentElement.dataset.theme = value;
  }, original);
  const claremont = '#view-creators [data-creator-run="xmen-claremont-era"]';
  await page.waitForSelector(claremont);
  const [writer] = await page.select('#creator-filter', 'Chris Claremont');
  await click(page, claremont);
  await page.waitForSelector('#preview[open]');
  const previewTitle = await page.$eval('#preview-h', (heading) => heading.textContent.trim());
  check(writer === 'Chris Claremont' && previewTitle === 'X-Men: Claremont Reading Order',
    `${label}: Creators opens the existing Claremont list from its writer filter`);
  await click(page, '#preview-close');
  check(JSON.stringify(await saved()) === JSON.stringify(before),
    `${label}: Universe and Creator discovery leave every saved-data byte unchanged`);
}
async function backDialog(page) {
  await page.evaluate(() => new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Android Back did not close the dialog')), 5000);
    document.querySelector('dialog[open]').addEventListener('close', () => {
      clearTimeout(timeout);
      resolve();
    }, { once: true });
    window.__androidTest.back();
  }));
}
async function screenshot(page, label, surface) {
  if (!process.env.MRT_ANDROID_SCREENSHOTS) return;
  await mkdir(process.env.MRT_ANDROID_SCREENSHOTS, { recursive: true });
  await page.screenshot({ path: join(process.env.MRT_ANDROID_SCREENSHOTS, `${label}-${surface}.png`) });
}
async function measure(page, label) {
  const result = await page.evaluate(() => {
    const visible = (node) => {
      const box = node.getBoundingClientRect();
      return box.width && box.height && !node.closest('[hidden]') && getComputedStyle(node).visibility !== 'hidden';
    };
    const targets = [...document.querySelectorAll('button, .btn, select, summary, .checkbox, .fp > span')]
      .filter(visible)
      .filter((node) => !node.closest('dialog:not([open])'));
    return {
      body: parseFloat(getComputedStyle(document.body).fontSize),
      // Phone emulation widens innerWidth to fit an overflowing page, up to four times the screen:
      // measured in Edge 155 at 360px, a 1,360px page reported an innerWidth of 1,360, so comparing
      // with it passed. The root's client width stays the screen width, so overflow is measured there.
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      small: targets.map((node) => {
        const box = node.getBoundingClientRect();
        return { name: node.id || node.textContent.trim().slice(0, 45), w: box.width, h: box.height };
      }).filter((box) => box.w < 47.5 || box.h < 47.5),
    };
  });
  check(result.body >= 16, `${label}: body text must be at least 16px (${result.body})`);
  check(!result.overflow, `${label}: no horizontal page overflow`);
  check(result.small.length === 0, `${label}: undersized targets ${JSON.stringify(result.small)}`);
}

async function spotlightSnapshot(page) {
  return page.evaluate(() => {
    const box = (node) => {
      if (!node) return null;
      const { x, y, width, height, right, bottom } = node.getBoundingClientRect();
      return { x, y, width, height, right, bottom };
    };
    const sheet = document.querySelector('#android-spotlight-sheet');
    const trigger = document.querySelector('#android-spotlight-options');
    const active = document.activeElement;
    const shown = (node) => !!node?.getClientRects().length;
    const roots = [sheet?.open ? sheet : document.querySelector('#view-spotlights')].filter(Boolean);
    const targets = roots.flatMap((root) => [...root.querySelectorAll(
      sheet?.open ? 'button, .fp > span, select' : '#android-spotlight-options, .spotlight-controls .fp > span, .spotlight-controls select, #spotlights-filters .fp > span, #spotlights-filters select',
    )])
      .filter(shown).map((node) => ({
        text: node.tagName === 'SELECT' ? node.selectedOptions[0]?.textContent.trim() : node.textContent.trim(), box: box(node),
        clipped: node.scrollWidth > node.clientWidth + 1,
        align: getComputedStyle(node).textAlign,
      }));
    // A group is a row of radios or one dropdown; either reads as its options and the current choice.
    const values = (name) => {
      const select = document.querySelector(`select[name="${name}"]`);
      if (select) {
        return [...select.options].map((option) => ({ value: option.value, checked: option.selected,
          visible: shown(select), label: option.textContent.trim() }));
      }
      return [...document.querySelectorAll(`input[name="${name}"]`)]
        .map((node) => ({ value: node.value, checked: node.checked, visible: shown(node),
          label: node.nextElementSibling?.textContent.trim() }));
    };
    return {
      hash: location.hash, active: active?.id || active?.outerHTML.slice(0, 180),
      viewport: { width: innerWidth, height: innerHeight },
      compact: document.documentElement.classList.contains('android-spotlight-compact'),
      focus: {
        tag: active?.tagName, id: active?.id, name: active?.getAttribute('name'),
        value: active?.tagName === 'SELECT' ? active.value : active?.getAttribute('value'),
        checked: active?.matches('input[type="radio"]') ? active.checked : null,
        documentFocused: document.hasFocus(),
      },
      body: parseFloat(getComputedStyle(document.body).fontSize),
      rootSize: parseFloat(getComputedStyle(document.documentElement).fontSize),
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      android: !!document.querySelector('link[href="./android/mobile.css"]'),
      heading: box(document.querySelector('#spotlights-h')),
      search: box(document.querySelector('#form-spotlights-search')),
      query: document.querySelector('#spotlights-q')?.value,
      trigger: box(trigger), triggerVisible: shown(trigger),
      summary: document.querySelector('#android-spotlight-summary')?.textContent,
      expanded: trigger?.getAttribute('aria-expanded'), sheet: box(sheet), open: !!sheet?.open,
      modal: sheet?.matches(':modal') === true,
      orientation: box(document.querySelector('#spotlights-results .shelf-orientation')),
      first: box(document.querySelector('#spotlights-results .catalog-card')),
      keys: [...document.querySelectorAll('#spotlights-results .catalog-card')].map((node) => node.dataset.story),
      report: document.querySelector('#spotlights-report')?.textContent,
      sorts: values('spotlights-sort'), kinds: values('spotlights-kind'), facets: values('spotlights-category'),
      selects: [...document.querySelectorAll('select[name^="spotlights-"]')].map((node) => node.name),
      targets, dialogs: [...document.querySelectorAll('dialog[open]')].map((node) => node.id),
    };
  });
}

async function spotlightKeyboardFocus(page, selector = '#android-spotlight-sheet') {
  return page.evaluate((selector) => {
    const node = document.activeElement;
    const sheet = document.querySelector(selector);
    const inside = sheet?.contains(node) === true;
    const ancestors = [];
    for (let parent = node?.parentElement; parent; parent = parent.parentElement) {
      ancestors.push({ tag: parent.tagName, id: parent.id, class: parent.className });
    }
    return {
      tag: node?.tagName, name: node?.getAttribute('name'),
      value: node?.tagName === 'SELECT' ? node.value : node?.getAttribute('value'),
      id: node?.id, text: node?.tagName === 'BUTTON' ? node.textContent : null,
      role: node?.getAttribute('role') || (node?.matches('input[type="radio"]') ? 'radio'
        : node?.tagName === 'SELECT' ? 'combobox'
          : node?.tagName === 'BUTTON' ? 'button' : node?.tagName === 'DIALOG' ? 'dialog'
            : node?.tagName === 'BODY' ? 'generic' : null),
      ancestors, documentFocused: document.hasFocus(),
      open: sheet?.open === true, modal: sheet?.matches(':modal') === true, inside,
      dialogId: sheet?.id,
      layout: sheet ? {
        overflowY: getComputedStyle(sheet).overflowY,
        clientHeight: sheet.clientHeight, scrollHeight: sheet.scrollHeight,
        tabindexAttribute: sheet.getAttribute('tabindex'), tabindexProperty: sheet.tabIndex,
      } : null,
      backgroundAppControl: !inside && !!node?.matches(
        'button, input, select, textarea, summary, a[href], [tabindex], [contenteditable="true"]',
      ),
    };
  }, selector);
}

async function spotlightGeometryCheckpoint(page, checkpoint) {
  const requested = page.viewport();
  assert.ok(requested, 'Geometry diagnostics require an explicit viewport');
  const result = await page.evaluate(({ checkpoint, requested }) => {
    const root = document.documentElement;
    const body = document.body;
    const box = (node) => {
      const { x, y, width, height, right, bottom } = node.getBoundingClientRect();
      return { x, y, width, height, right, bottom };
    };
    const identity = (node) => ({
      tag: node.tagName, id: node.id || null, class: node.getAttribute('class'),
    });
    const dimensions = (node) => ({
      clientWidth: node.clientWidth, clientHeight: node.clientHeight,
      scrollWidth: node.scrollWidth, scrollHeight: node.scrollHeight,
      scrollLeft: node.scrollLeft, scrollTop: node.scrollTop,
    });
    const css = (node) => {
      const style = getComputedStyle(node);
      return Object.fromEntries([
        'display', 'position', 'width', 'minWidth', 'maxWidth', 'height', 'maxHeight',
        'top', 'right', 'bottom', 'left', 'marginLeft', 'marginRight', 'transform',
        'flex', 'flexBasis', 'flexShrink', 'flexWrap', 'alignItems', 'justifyContent',
        'whiteSpace', 'overflowX', 'overflowY', 'overflowWrap', 'wordBreak', 'clip', 'clipPath',
        'fontSize', 'fontFamily', 'fontWeight', 'lineHeight', 'boxSizing', 'direction', 'textAlign',
      ].map((name) => [name, style[name]]));
    };
    const inspect = (node) => node ? { ...identity(node), rect: box(node), ...dimensions(node), css: css(node) } : null;
    const clips = (style) => ['auto', 'scroll', 'hidden', 'clip'].includes(style.overflowX)
      || (style.clip && style.clip !== 'auto') || (style.clipPath && style.clipPath !== 'none');
    const offenders = [];
    for (const node of [root, ...document.querySelectorAll('body, body *')]) {
      const rect = box(node);
      if (!rect.width || !rect.height || getComputedStyle(node).visibility !== 'visible') continue;
      const style = css(node);
      const selfClips = !!clips(style);
      const contentRight = !selfClips && Number.isFinite(node.scrollWidth)
        ? Math.max(rect.right, rect.x + node.scrollWidth) : rect.right;
      const beyondConfigured = rect.x < -1 || contentRight > requested.width + 1;
      const beyondRootClient = rect.x < -1 || contentRight > root.clientWidth + 1;
      if (!beyondConfigured && !beyondRootClient) continue;
      const modal = node.closest('dialog:modal');
      let clippingAncestor = null;
      if (node !== modal) {
        for (let ancestor = node.parentElement; ancestor; ancestor = ancestor.parentElement) {
          const ancestorStyle = css(ancestor);
          if (clips(ancestorStyle)) { clippingAncestor = inspect(ancestor); break; }
          if (ancestor === modal) break;
        }
      }
      const horizontalScroller = ['auto', 'scroll'].includes(style.overflowX)
        && node.scrollWidth > node.clientWidth + 1;
      const inHorizontalScroller = clippingAncestor
        && ['auto', 'scroll'].includes(clippingAncestor.css.overflowX)
        && clippingAncestor.scrollWidth > clippingAncestor.clientWidth + 1;
      offenders.push({
        ...identity(node), rect, ...dimensions(node), css: style, contentRight,
        beyondConfigured, beyondRootClient, selfClips, clippingAncestor,
        horizontalScroller, inHorizontalScroller: !!inHorizontalScroller,
        outsideRequestedHeight: rect.bottom <= 0 || rect.y >= requested.height,
        whollyOffscreenX: rect.right <= 0 || rect.x >= requested.width,
        modalOwner: modal?.id || null, view: node.closest('.view')?.id || null,
        story: node.closest('[data-story]')?.getAttribute('data-story') || null,
        parent: node.parentElement ? identity(node.parentElement) : null,
      });
    }
    offenders.sort((a, b) => Number(!!a.clippingAncestor || a.horizontalScroller || a.selfClips)
      - Number(!!b.clippingAncestor || b.horizontalScroller || b.selfClips));
    const viewport = window.visualViewport;
    const bodyStyle = getComputedStyle(body);
    return {
      checkpoint, requestedPuppeteerViewport: requested,
      route: location.hash, currentView: document.querySelector('.view:not([hidden])')?.id,
      readyState: document.readyState, rootClass: root.className, bodyClass: body.className,
      inner: { width: innerWidth, height: innerHeight, scrollX, scrollY },
      visualViewport: viewport ? {
        width: viewport.width, height: viewport.height, scale: viewport.scale,
        offsetLeft: viewport.offsetLeft, offsetTop: viewport.offsetTop,
        pageLeft: viewport.pageLeft, pageTop: viewport.pageTop,
      } : null,
      documentElement: inspect(root), body: inspect(body),
      screen: {
        width: screen.width, height: screen.height, availWidth: screen.availWidth, availHeight: screen.availHeight,
        orientation: screen.orientation?.type, angle: screen.orientation?.angle, devicePixelRatio,
        outerWidth, outerHeight,
      },
      metaViewport: document.querySelector('meta[name="viewport"]')?.content || null,
      bodyType: {
        fontSize: bodyStyle.fontSize, lineHeight: bodyStyle.lineHeight, fontFamily: bodyStyle.fontFamily,
        fontWeight: bodyStyle.fontWeight, textSizeAdjust: bodyStyle.getPropertyValue('text-size-adjust'),
        webkitTextSizeAdjust: bodyStyle.getPropertyValue('-webkit-text-size-adjust'),
      },
      components: {
        navigationHeader: inspect(document.querySelector('.rail-header')),
        currentHeading: inspect(document.querySelector('.view:not([hidden]) > .head')),
        searchForm: inspect(document.querySelector('#form-spotlights-search')),
        searchLabel: inspect(document.querySelector('#form-spotlights-search > label')),
        searchRow: inspect(document.querySelector('#form-spotlights-search .field-row')),
        searchInput: inspect(document.querySelector('#spotlights-q')),
        sheet: inspect(document.querySelector('#android-spotlight-sheet')),
        sheetHeader: inspect(document.querySelector('#android-spotlight-sheet .android-sheet-header')),
        sheetTitle: inspect(document.querySelector('#android-spotlight-sheet h2')),
        close: inspect(document.querySelector('#android-spotlight-sheet .android-sheet-header button')),
      },
      horizontalExtents: {
        total: offenders.length,
        beyondConfigured: offenders.filter((node) => node.beyondConfigured).length,
        beyondRootClient: offenders.filter((node) => node.beyondRootClient).length,
        sampled: offenders.slice(0, 15),
      },
    };
  }, { checkpoint, requested });
  spotlightGeometry.push(result);
  console.log(`SPOTLIGHT GEOMETRY ${JSON.stringify(result)}`);
}

function requireSpotlightCheck(value, message) {
  check(value, message);
  assert.ok(value, message);
}

async function spotlightKeyboardCycle(target, selector, background, record, label) {
  const identity = (focus) => focus.tag === 'BODY' ? 'viewport'
    : focus.tag === 'DIALOG' && focus.id === focus.dialogId ? 'dialog'
      : focus.role === 'button' && focus.text === 'Close' ? 'close'
        : `${focus.name}:${focus.value}`;
  const read = () => spotlightKeyboardFocus(target, selector);
  const safe = (focus) => focus.open && focus.modal && !focus.backgroundAppControl;
  record.background = { before: await read() };
  record.background.target = await target.$eval(background, (node) => {
    const { width, height } = node.getBoundingClientRect();
    const description = { tag: node.tagName, id: node.id, width, height };
    node.focus();
    return description;
  });
  record.background.after = await read();
  console.log(`SPOTLIGHT NATIVE BACKGROUND ${JSON.stringify({ label, ...record.background })}`);
  const layout = record.background.before.layout;
  requireSpotlightCheck(layout?.overflowY === 'auto' && layout.clientHeight > 0
    && layout.tabindexAttribute === null, `${label}: bounded native dialog without authored tabindex`);
  record.scrollable = layout.scrollHeight > layout.clientHeight;
  record.checked = await target.$$eval(`${selector} input:checked, ${selector} select`, (nodes) => nodes
    .map((node) => ({ name: node.name, value: node.value, type: node.type })));
  const groups = ['spotlights-sort', 'spotlights-kind', 'spotlights-category'];
  requireSpotlightCheck(record.checked.length === groups.length && groups.every((name) => (
    record.checked.filter((node) => node.name === name && ['radio', 'select-one'].includes(node.type)).length === 1
  )), `${label}: exactly one current choice in each of the three original groups`);
  const order = ['close', ...groups.map((name) => `${name}:${record.checked.find((node) => node.name === name).value}`)];
  if (record.scrollable) order.unshift('dialog');
  record.order = order;
  const limit = order.length + 1;
  const startIndex = order.indexOf('close');
  requireSpotlightCheck(record.background.target.width > 0 && record.background.target.height > 0
    && safe(record.background.before) && safe(record.background.after)
    && record.background.before.inside && record.background.before.documentFocused
    && record.background.after.inside && record.background.after.documentFocused
    && identity(record.background.before) === 'close'
    && identity(record.background.before) === identity(record.background.after),
  `${label}: visible background control cannot take modal focus`);
  record.directionStarts = {};
  for (const direction of ['forward', 'reverse']) {
    const start = record.directionStarts[direction] = await read();
    requireSpotlightCheck(safe(start) && start.inside && start.documentFocused && identity(start) === 'close',
      `${label}: ${direction} starts naturally on Close with document focus`);
    const sequence = record[direction] = [];
    let current = startIndex;
    let fallback = false;
    let pending = false;
    let complete = false;
    for (let index = 0; index < limit; index++) {
      const step = { step: index + 1, key: direction === 'forward' ? 'Tab' : 'Shift+Tab', before: await read() };
      sequence.push(step);
      if (direction === 'reverse') await target.keyboard.down('Shift');
      await target.keyboard.press('Tab');
      if (direction === 'reverse') await target.keyboard.up('Shift');
      step.after = await read();
      step.identity = identity(step.after);
      console.log(`SPOTLIGHT NATIVE KEY ${JSON.stringify({ label, direction, ...step })}`);
      const expectedBefore = pending ? identity(step.before) === 'viewport' && !step.before.inside
        : step.before.inside && step.before.documentFocused && identity(step.before) === order[current];
      requireSpotlightCheck(expectedBefore && safe(step.before) && safe(step.after),
        `${label}: ${direction} ${index + 1} remains modal without background focus`);
      const next = (current + (direction === 'forward' ? 1 : order.length - 1)) % order.length;
      if (step.identity === 'viewport') {
        requireSpotlightCheck(!fallback && !pending && !step.after.inside
          && (direction === 'forward' ? current === order.length - 1 : current === 0),
        `${label}: ${direction} viewport fallback is confined to its single native boundary`);
        fallback = true;
        pending = true;
      } else {
        requireSpotlightCheck(step.after.inside && step.after.documentFocused && step.identity === order[next],
          `${label}: ${direction} ${index + 1} reaches the exact next native focus stop`);
        pending = false;
        current = next;
        if (current === startIndex) { complete = true; break; }
      }
    }
    requireSpotlightCheck(complete && !pending, `${label}: ${direction} completes its cycle and re-enters within ${limit} keys`);
  }
}

async function spotlightNativeKeyboardComparison(page, raw) {
  raw.nativeComparison = { reference: {}, app: {}, requests: [] };
  const record = raw.nativeComparison;
  const reference = await page.browserContext().newPage();
  const referenceUrl = `${origin}/__spotlight-native-reference.html`;
  const html = '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<title>Native dialog reference</title></head><body><input id="native-background" aria-label="Background search">'
    + '<button type="button">Background button</button><dialog id="native-sheet" aria-labelledby="native-title" style="max-height:160px;overflow-y:auto">'
    + '<h2 id="native-title">Native filters</h2><button type="button">Close</button></dialog></body></html>';
  record.html = html;
  record.groups = [
    { name: 'spotlights-sort', radios: raw.before.sorts },
    { name: 'spotlights-kind', radios: raw.before.kinds },
    { name: 'spotlights-category', radios: raw.before.facets },
  ].map((group) => ({ ...group, select: raw.before.selects.includes(group.name) }));
  try {
    await reference.setViewport(page.viewport());
    await reference.setRequestInterception(true);
    reference.on('request', (request) => {
      record.requests.push(request.url());
      if (request.url() === referenceUrl) return request.respond({ status: 200, contentType: 'text/html', body: html });
      if (request.url() === `${origin}/favicon.ico`) return request.respond({ status: 204 });
      return request.abort();
    });
    await reference.goto(referenceUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });
    await reference.evaluate((groups) => {
      const sheet = document.querySelector('#native-sheet');
      for (const group of groups) {
        const fieldset = document.createElement('fieldset');
        const legend = document.createElement('legend');
        legend.textContent = group.name;
        fieldset.append(legend);
        if (group.select) {
          const select = document.createElement('select');
          select.name = group.name;
          select.setAttribute('aria-label', group.name);
          for (const radio of group.radios) {
            const option = document.createElement('option');
            option.value = radio.value; option.textContent = radio.label; option.selected = radio.checked;
            select.append(option);
          }
          fieldset.append(select);
          sheet.append(fieldset);
          continue;
        }
        for (const radio of group.radios) {
          const label = document.createElement('label');
          const input = document.createElement('input');
          input.type = 'radio'; input.name = group.name; input.value = radio.value; input.checked = radio.checked;
          label.append(input, document.createTextNode(radio.label));
          fieldset.append(label);
        }
        sheet.append(fieldset);
      }
      sheet.showModal();
      sheet.querySelector('button').focus();
    }, record.groups);
    await reference.bringToFront();
    await reference.focus('#native-sheet button');
    await spotlightKeyboardCycle(reference, '#native-sheet', '#native-background', record.reference, 'Native reference');
    requireSpotlightCheck(record.reference.scrollable, 'Native reference is genuinely scrollable');
    requireSpotlightCheck(record.reference.forward.some((step) => step.identity === 'viewport'),
      'Native reference reproduces the observed forward boundary fallback');
    requireSpotlightCheck(record.requests.every((url) => url === referenceUrl || url === `${origin}/favicon.ico`),
      'Native reference requests only its owned fixture and favicon');
  } finally {
    await reference.close();
  }
  await page.bringToFront();
  // With category as one dropdown the sheet fits a 360 by 800 screen, so it is held to the native
  // reference's own 160px bound; the pairing exists to compare the scroll boundary, not the screen size.
  record.appCap = await page.$eval('#android-spotlight-sheet', (sheet) => {
    if (sheet.scrollHeight > sheet.clientHeight) return null;
    sheet.style.maxHeight = '160px';
    return sheet.style.maxHeight;
  });
  await page.focus('#android-spotlight-sheet .android-sheet-header button');
  await spotlightKeyboardCycle(page, '#android-spotlight-sheet', '#spotlights-q', record.app, 'Spotlight app');
  await page.$eval('#android-spotlight-sheet', (sheet) => sheet.style.removeProperty('max-height'));
  requireSpotlightCheck(record.app.scrollable, 'Spotlight app is genuinely scrollable for the paired confirmation');
  const signature = (steps) => steps.map((step) => ({
    identity: step.identity, documentFocused: step.after.documentFocused,
    open: step.after.open, modal: step.after.modal, background: step.after.backgroundAppControl,
  }));
  for (const direction of ['forward', 'reverse']) {
    requireSpotlightCheck(JSON.stringify(signature(record.reference[direction])) === JSON.stringify(signature(record.app[direction])),
      `Spotlight app matches native reference ${direction} boundary and checked-radio order`);
  }
  record.matched = true;
}

async function spotlightControlCheck(page, profile) {
  const label = `${profile.width}x${profile.height}@${profile.textScale || 1}${profile.desktop ? ' desktop' : ''}`;
  const parsed = parseCatalog(catalog);
  const mine = shelfLists(parsed.lists, 'spotlights');
  const facets = catalogFacets(mine);
  assert.ok(!parsed.dropped && groupCatalog(mine).length > 12 && facets.length > 1,
    'Spotlight fixture must parse completely and expose search/categories');
  const state = { kind: 'all', facet: 'all', query: '', sort: null };
  // Spotlight cards are keyed per reading since 2026-10-03, so a grouped story's key matched no card
  // and every settle waited out its five seconds.
  const stories = () => sortSpotlightStories(catalogEntries(searchCatalog(
    filterByFacet(filterBySpotlightKind(mine, state.kind), state.facet), state.query,
  )), state.sort);
  const summaryText = () => {
    const labels = [];
    if (state.kind !== 'all') labels.push(spotlightKindLabel(state.kind));
    if (state.facet !== 'all') {
      const facet = facets.find((entry) => entry.key === state.facet);
      labels.push(`${facet.label} (${facet.count})`);
    }
    return `${spotlightSortLabel(state.sort)}; ${labels.join('; ') || 'no filters'}`;
  };
  async function settled({ summary = true, announce = false } = {}) {
    const keys = stories().map((story) => story.key);
    await page.waitForFunction((expected) => {
      const root = document.querySelector('#spotlights-results');
      if (!root || root.textContent.includes('Loading the catalog')) return false;
      return JSON.stringify([...root.querySelectorAll('.catalog-card')].map((node) => node.dataset.story))
        === JSON.stringify(expected);
    }, { timeout: 5000 }, keys);
    const actual = await spotlightSnapshot(page);
    check(JSON.stringify(actual.keys) === JSON.stringify(keys), `${label}: exact helper-derived result order`);
    check(actual.sorts.find((radio) => radio.checked)?.value === (state.sort || 'current-order')
      && actual.kinds.find((radio) => radio.checked)?.value === state.kind
      && actual.facets.find((radio) => radio.checked)?.value === state.facet
      && actual.query === state.query, `${label}: original checked values and search agree`);
    if (summary && !profile.desktop) {
      check(actual.summary === summaryText(), `${label}: selected summary ${JSON.stringify(actual.summary)} equals ${JSON.stringify(summaryText())}`);
    }
    if (announce) {
      await page.waitForFunction((count) => {
        const text = document.querySelector('#announcer')?.textContent || '';
        return count ? text.includes(`shows ${count} Reading List`) : text.includes('No Reading Lists');
      }, { timeout: 5000 }, keys.length);
      check(true, `${label}: rendered result announcement reports ${keys.length} stories`);
    }
  }
  const open = async () => {
    await click(page, '#android-spotlight-options');
    await page.waitForSelector('#android-spotlight-sheet[open]', { timeout: 5000 });
  };
  const close = async () => {
    await click(page, '#android-spotlight-sheet .android-sheet-header button');
    await page.waitForFunction(() => document.querySelector('#android-spotlight-sheet')?.open === false, { timeout: 5000 });
  };
  const choose = async (name, value) => {
    const select = `select[name="${name}"]`;
    if (await page.$(select)) await page.select(select, value);
    else await click(page, `input[name="${name}"][value=${JSON.stringify(value)}]`);
    if (name === 'spotlights-sort') state.sort = value === 'popularity' ? value : null;
    if (name === 'spotlights-kind') state.kind = value;
    if (name === 'spotlights-category') state.facet = value;
    await settled();
  };
  await route(page, 'spotlights');
  await page.waitForSelector('#spotlights-results .catalog-card', { timeout: 10000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  const before = await spotlightSnapshot(page);
  if (spotlightCase === 'geometry') await spotlightGeometryCheckpoint(page, 'spotlights settled closed');
  const cdp = await page.createCDPSession();
  const ax = await cdp.send('Accessibility.getFullAXTree');
  await cdp.detach();
  const raw = { label, case: spotlightCase || 'full', before,
    ax: ax.nodes.filter((node) => !node.ignored && (['radio', 'dialog'].includes(node.role?.value)
      || (node.role?.value === 'button' && node.name?.value === 'Filters and sort')))
      .map((node) => ({ role: node.role?.value, name: node.name?.value, description: node.description?.value, properties: node.properties })) };
  spotlightEvidence.push(raw);
  console.log(`SPOTLIGHT RAW ${JSON.stringify(raw)}`);
  if (spotlightCase === 'baseline') return;
  if (profile.width === 360 && !profile.textScale) {
    check(before.first?.y <= 448, `${label}: density first card <=448px (actual ${before.first?.y})`);
  }
  if (spotlightCase === 'density') return;
  const saved = await page.evaluate(() => ({ progress: localStorage.getItem('mrt.state.v2'), settings: localStorage.getItem('mrt.settings') }));
  check(before.body === (profile.desktop ? 14 : 16 * (profile.textScale || 1))
    && before.rootSize === 16, `${label}: original readable type size`);
  check(before.android === !profile.desktop && !before.overflow, `${label}: correct shell and no page overflow`);
  check(before.search?.height > 0, `${label}: search remains discoverable outside the sheet`);
  check(JSON.stringify(before.facets.map(({ value, label: text }) => [value, text]))
    === JSON.stringify(facets.map((facet) => [facet.key, `${facet.label} (${facet.count})`])),
  `${label}: original runtime facet order and counts`);
  await settled();
  const first = stories()[0];
  const selected = defaultPath(first, () => false);
  const metadata = await page.$eval('#spotlights-results .catalog-card', (node) => ({
    title: node.querySelector('.catalog-card-title')?.textContent,
    count: node.querySelector('.catalog-card-meta')?.textContent,
    source: node.querySelector('.result-source')?.textContent,
    href: node.querySelector('.result-source a')?.getAttribute('href') || null,
    actions: [...node.querySelectorAll('.catalog-card-actions button')].map((button) => button.getAttribute('aria-label')),
  }));
  check(metadata.title === (first.name || first.lists[0].name)
    && metadata.count?.startsWith(`${selected.count} comic`)
    && metadata.actions.some((name) => name?.includes(selected.name)),
  `${label}: meaningful guide title, count and original actions retained`);
  check(sourceLink(selected) ? metadata.href === sourceLink(selected)
    : metadata.href === null && (!sourceLabel(selected) || metadata.source?.includes(sourceLabel(selected))),
  `${label}: linked or plain attribution follows sourceLink`);
  if (!spotlightCase && profile.width === 360 && !profile.textScale && !profile.desktop) {
    await screenshot(page, '360x800-default', 'spotlight-closed');
  }
  if (profile.desktop) {
    if (!spotlightCase) await screenshot(page, '1280x900-desktop', 'spotlights');
    check(!before.triggerVisible && before.sorts.every((radio) => radio.visible)
      && before.kinds.every((radio) => radio.visible), `${label}: actual desktop controls remain exposed`);
    await choose('spotlights-sort', 'popularity');
    await choose('spotlights-category', facets[1].key);
    return;
  }
  check(before.triggerVisible && before.sorts.every((radio) => !radio.visible)
    && before.kinds.every((radio) => !radio.visible) && before.facets.every((radio) => !radio.visible),
  `${label}: only compact entry exposed, no hidden focusable radio rows`);
  const triggerAx = raw.ax.find((node) => node.role === 'button' && node.name === 'Filters and sort');
  check(triggerAx?.description === summaryText(), `${label}: trigger name and selection description are nonduplicating`);
  await page.evaluate(() => {
    window.__spotlightNodes = {
      controls: document.querySelector('.spotlight-controls'), categories: document.querySelector('#spotlights-filters'),
      radios: [...document.querySelectorAll('input[name^="spotlights-"], select[name^="spotlights-"]')],
    };
  });
  await page.focus('#android-spotlight-options');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#android-spotlight-sheet[open]', { timeout: 5000 });
  const panel = await spotlightSnapshot(page);
  if (spotlightCase === 'geometry') await spotlightGeometryCheckpoint(page, 'spotlight panel open');
  raw.panel = panel;
  const panelCdp = await page.createCDPSession();
  const panelAx = await panelCdp.send('Accessibility.getFullAXTree');
  await panelCdp.detach();
  raw.panelAx = panelAx.nodes.filter((node) => !node.ignored && ['dialog', 'radio'].includes(node.role?.value))
    .map((node) => ({ role: node.role?.value, name: node.name?.value, properties: node.properties }));
  console.log(`SPOTLIGHT PANEL ${JSON.stringify({ label, panel, ax: raw.panelAx })}`);
  check(raw.panelAx.some((node) => node.role === 'dialog' && node.name === 'Filters and sort'),
    `${label}: named native dialog`);
  check(panel.open && panel.expanded === 'true'
    && Math.abs(panel.sheet.bottom - profile.height) <= 1 && panel.sheet.y >= 0
    && Math.abs(panel.sheet.x - (profile.width - panel.sheet.width) / 2) <= 1,
  `${label}: centered bottom sheet fits viewport`);
  // UX-14 floats each group's legend into its row of pills as a muted caption. The sheet keeps the
  // captions it always drew, so that float, size and colour must stop at the sheet.
  const captions = await page.evaluate(() => [...document.querySelectorAll('#android-spotlight-sheet fieldset')]
    .filter((set) => set.getClientRects().length)
    .map((set) => {
      // A dropdown group hides its legend for screen readers and shows its own label instead.
      const shownLegend = set.querySelector(':scope > legend:not(.visually-hidden)');
      const legend = shownLegend || set.querySelector('.filter-select label');
      const style = getComputedStyle(legend);
      const group = getComputedStyle(set);
      const option = set.querySelector('.fp, select');
      return {
        text: legend.textContent.trim(), float: style.float,
        size: style.fontSize === group.fontSize, color: style.color === group.color,
        above: Boolean(option) && legend.getBoundingClientRect().bottom <= option.getBoundingClientRect().top + 1,
      };
    }));
  check(JSON.stringify(captions.map((entry) => entry.text)) === JSON.stringify(['Sort', 'Show', 'Category'])
    && captions.every((entry) => entry.float === 'none' && entry.size && entry.color && entry.above),
  `${label}: the sheet captions Sort, Show and Category above their options in its own type ${JSON.stringify(captions)}`);
  if (spotlightCase === 'geometry') {
    if (failures.length) return;
    const closed = spotlightGeometry.find((point) => point.checkpoint === 'spotlights settled closed');
    const opened = spotlightGeometry.find((point) => point.checkpoint === 'spotlight panel open');
    for (const point of [closed, opened]) {
      requireSpotlightCheck(point?.inner.width === profile.width && point.inner.height === profile.height
        && point.visualViewport?.width === profile.width && point.visualViewport.height === profile.height
        && point.visualViewport.scale === 1 && point.documentElement.clientWidth === profile.width
        && point.documentElement.scrollWidth <= point.documentElement.clientWidth
        && point.body.scrollWidth <= point.documentElement.clientWidth,
      `${label}: ${point?.checkpoint}: requested, visual and root viewport stay bounded without zoom`);
    }
    const form = closed.components.searchForm.rect;
    for (const key of ['searchLabel', 'searchRow', 'searchInput']) {
      const node = closed.components[key];
      requireSpotlightCheck(node.rect.x >= form.x - 1 && node.rect.right <= form.right + 1
        && node.rect.width > 0, `${label}: ${key} stays within the search form`);
    }
    raw.geometryLabels = await page.evaluate(() => {
      const sheet = document.querySelector('#android-spotlight-sheet');
      const viewport = window.visualViewport;
      const rows = [...sheet.querySelectorAll('h2, button, legend:not(.visually-hidden), .filter-select label, .fp > span')]
        .filter((node) => node.getClientRects().length)
        .map((node) => {
          node.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
          const box = node.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(node);
          const textRects = [...range.getClientRects()].filter((rect) => rect.width && rect.height);
          return {
            tag: node.tagName, text: node.textContent.trim(),
            rect: { x: box.x, y: box.y, width: box.width, height: box.height, right: box.right, bottom: box.bottom },
            visible: box.x >= viewport.offsetLeft - 1 && box.right <= viewport.offsetLeft + viewport.width + 1
              && box.y >= viewport.offsetTop - 1 && box.bottom <= viewport.offsetTop + viewport.height + 1,
            fullText: textRects.length > 0 && textRects.every((rect) => rect.left >= box.left - 1
              && rect.right <= box.right + 1 && rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1),
          };
        });
      sheet.scrollTop = 0;
      return rows;
    });
    console.log(`SPOTLIGHT GEOMETRY LABELS ${JSON.stringify(raw.geometryLabels)}`);
    requireSpotlightCheck(raw.geometryLabels.length > 0 && raw.geometryLabels.every((row) => row.visible && row.fullText),
      `${label}: Close, headings and every option label are fully readable within the viewport when scrolled into view`);
    await screenshot(page, '320x740-text200-fixed', 'spotlight-open');
    return;
  }
  check(panel.targets.every((target) => target.box.width >= 47.5 && target.box.height >= 47.5 && !target.clipped),
    `${label}: all panel controls have unclipped 48px hit rectangles`);
  check(panel.active?.includes('Close') && panel.targets.every((target) => target.box.right <= panel.sheet.right + 1),
    `${label}: focus enters Close and labels fit the sheet`);
  if (!spotlightCase && profile.width === 360 && !profile.textScale) {
    await screenshot(page, '360x800-default', 'spotlight-open');
  }
  if (!spotlightCase && profile.width === 320 && profile.textScale === 2) {
    await screenshot(page, '320x740-text200', 'spotlight-open');
  }
  if (spotlightCase === 'native-keyboard') {
    await spotlightNativeKeyboardComparison(page, raw);
    return;
  }
  raw.keyboard = {};
  await spotlightKeyboardCycle(page, '#android-spotlight-sheet', '#spotlights-q', raw.keyboard, label);
  const sortSelect = await page.$('select[name="spotlights-sort"]');
  if (sortSelect) {
    // A closed native select takes ArrowDown to its next option, as a radio row takes ArrowRight.
    await sortSelect.focus();
    await page.keyboard.press('ArrowDown');
  } else {
    await page.focus('input[name="spotlights-sort"][value="current-order"]');
    await page.keyboard.press('ArrowRight');
  }
  state.sort = 'popularity';
  await settled();
  const lastFacet = facets.at(-1).key;
  const categorySelect = await page.$('select[name="spotlights-category"]');
  if (categorySelect) {
    // A closed native select takes End to move to its last option, as a radio row takes Space.
    await categorySelect.focus();
    await page.keyboard.press('End');
  } else {
    await page.focus(`input[name="spotlights-category"][value=${JSON.stringify(lastFacet)}]`);
    await page.keyboard.press('Space');
  }
  state.facet = lastFacet;
  await settled();
  check(await page.evaluate((last) => {
    const select = document.querySelector('select[name="spotlights-category"]');
    const node = select || document.querySelector('input[name="spotlights-category"]:checked')?.closest('.fp');
    if (select && select.value !== last) return false;
    const box = node.getBoundingClientRect();
    return box.top >= 0 && box.bottom <= innerHeight + 1;
  }, lastFacet), `${label}: final category is reachable by keyboard within the scrolling sheet`);
  const longFacet = [...facets].filter((facet) => facet.key !== 'all').sort((a, b) => b.label.length - a.label.length)[0];
  if (profile.textScale) {
    await choose('spotlights-kind', 'complete-guide');
    await choose('spotlights-category', longFacet.key);
  }
  await close();
  const closed = await spotlightSnapshot(page);
  check(closed.active === 'android-spotlight-options' && !closed.open
    && closed.expanded === 'false' && closed.summary === summaryText(),
  `${label}: close preserves selections and returns focus`);
  check(closed.trigger.width >= 48 && closed.trigger.height >= 48 && !closed.overflow,
    `${label}: long summary grows without clipping or width loss`);
  check(closed.targets.every((target) => !target.clipped), `${label}: entire selection summary remains readable`);
  await page.keyboard.press('Tab');
  check(await page.evaluate(() => !document.activeElement?.matches('input[name^="spotlights-"], select[name^="spotlights-"]')
    && document.activeElement !== document.body), `${label}: collapsed choice rows are skipped by Tab`);
  if (profile.width !== 360 || profile.textScale) return;

  if (!spotlightCase || spotlightCase === 'summary') {
    const compound = ['best-of', 'complete-guide'].flatMap((kind) => facets
      .filter((facet) => facet.key !== 'all')
      .map((facet) => ({ kind, facet: facet.key, lists: filterByFacet(filterBySpotlightKind(mine, kind), facet.key) })))
      .find((candidate) => candidate.lists.length);
    assert.ok(compound, 'A nonempty compound kind/category selection is required');
    await open();
    await choose('spotlights-kind', compound.kind);
    await choose('spotlights-category', compound.facet);
    await close();
    state.query = compound.lists[0].name;
    await page.$eval('#spotlights-q', (input, value) => {
      input.value = value; input.dispatchEvent(new Event('input', { bubbles: true }));
    }, state.query);
    await settled();
    assert.ok(stories().length, 'The compound query must render at least one guide');
    raw.compound = await spotlightSnapshot(page);
    // A stop's path link once reset these as it arrived. It left the cards (UX-11, #830), so the
    // search is cleared here instead, and the choices below reset kind and category themselves.
    state.query = '';
    await click(page, '#spotlights-q ~ .field-clear');
    await settled();
    if (spotlightCase === 'summary') return;
  }
  if (!spotlightCase) {
    await open();
    for (const kind of ['all', 'best-of', 'complete-guide']) await choose('spotlights-kind', kind);
    await choose('spotlights-kind', 'all');
    for (const facet of facets) await choose('spotlights-category', facet.key);
    await choose('spotlights-category', 'all');
    await choose('spotlights-sort', 'current-order');
    await close();
    state.query = mine[0].name;
    await page.$eval('#spotlights-q', (input, value) => {
      input.value = value; input.dispatchEvent(new Event('input', { bubbles: true }));
    }, state.query);
    await settled({ announce: true });
    state.query = '';
    await click(page, '#spotlights-q ~ .field-clear');
    await settled();
    state.query = 'no-such-spotlight-618-fixture';
    await page.$eval('#spotlights-q', (input, value) => {
      input.value = value; input.dispatchEvent(new Event('input', { bubbles: true }));
    }, state.query);
    await settled({ announce: true });
    state.query = '';
    await click(page, '#spotlights-q ~ .field-clear');
    await settled();
    console.log(`SPOTLIGHT AXES ${JSON.stringify({ sorts: 2, kinds: 3, facets: facets.length, queries: 3 })}`);
  }

  async function restored() {
    const result = await page.evaluate(() => {
      const old = window.__spotlightNodes;
      const all = [...document.querySelectorAll('input[name^="spotlights-"], select[name^="spotlights-"]')];
      return {
        nodes: old.controls === document.querySelector('#view-spotlights .spotlight-controls')
          && old.categories === document.querySelector('#view-spotlights > #spotlights-filters'),
        radios: all.length === old.radios.length && old.radios.every((node) => all.includes(node)),
      };
    });
    requireSpotlightCheck(result.nodes && result.radios, `${label}: original controls and category restored exactly once`);
  }
  raw.responsive = [];
  raw.responsiveHistory = { before: await page.evaluate(() => ({ hash: location.hash, length: history.length })) };
  async function rememberResize(checkpoint) {
    const snapshot = await spotlightSnapshot(page);
    raw.responsive.push({ checkpoint, snapshot });
    console.log(`SPOTLIGHT RESPONSIVE ${JSON.stringify({
      label, checkpoint, viewport: snapshot.viewport, compact: snapshot.compact,
      focus: snapshot.focus, open: snapshot.open, summary: snapshot.summary,
    })}`);
    return snapshot;
  }
  await open();
  await rememberResize('open narrow sheet');
  await page.setViewport({ width: 1280, height: 900, isMobile: true, hasTouch: true });
  await page.waitForFunction(() => document.querySelector('#android-spotlight-sheet')?.open === false, { timeout: 5000 });
  await restored();
  const wide = await rememberResize('wide after sheet closes');
  check(!wide.triggerVisible && wide.sorts.every((radio) => radio.visible)
    && wide.facets.every((radio) => radio.visible), `${label}: widening exposes every original control`);
  requireSpotlightCheck(await page.$eval('select[name="spotlights-sort"], input[name="spotlights-sort"]:checked', (node) => document.activeElement === node),
    `${label}: widening the open sheet focuses the checked sort`);
  await page.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  await rememberResize('narrow before trigger focus wait');
  await page.waitForFunction(() => document.activeElement?.id === 'android-spotlight-options', { timeout: 5000 });
  await rememberResize('narrow trigger focused');
  await settled();

  await page.setViewport({ width: 1280, height: 900, isMobile: true, hasTouch: true });
  await rememberResize('closed trigger widened before focus wait');
  await page.waitForFunction(() => {
    const radio = document.querySelector('select[name="spotlights-sort"], input[name="spotlights-sort"]:checked');
    return radio !== null && document.activeElement === radio;
  }, { timeout: 5000 });
  await rememberResize('closed trigger handed focus to wide checked sort');
  requireSpotlightCheck(await page.$eval('select[name="spotlights-sort"], input[name="spotlights-sort"]:checked', (node) => document.activeElement === node),
    `${label}: widening the closed focused trigger focuses the checked sort`);
  await page.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  await page.waitForFunction(() => document.activeElement?.id === 'android-spotlight-options', { timeout: 5000 });
  await rememberResize('closed controls returned to narrow trigger');

  await page.focus('#spotlights-q');
  await rememberResize('unrelated narrow search focused');
  await page.setViewport({ width: 1280, height: 900, isMobile: true, hasTouch: true });
  await page.waitForFunction(() => !document.documentElement.classList.contains('android-spotlight-compact'), { timeout: 5000 });
  await rememberResize('unrelated search after widening');
  requireSpotlightCheck(await page.$eval('#spotlights-q', (node) => document.activeElement === node),
    `${label}: widening does not steal search focus`);
  await page.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  await page.waitForFunction(() => document.documentElement.classList.contains('android-spotlight-compact'), { timeout: 5000 });
  await rememberResize('unrelated search after narrowing');
  requireSpotlightCheck(await page.$eval('#spotlights-q', (node) => document.activeElement === node),
    `${label}: narrowing does not steal search focus`);
  await restored();
  await settled();
  raw.responsiveHistory.after = await page.evaluate(() => ({ hash: location.hash, length: history.length }));
  requireSpotlightCheck(JSON.stringify(raw.responsiveHistory.after) === JSON.stringify(raw.responsiveHistory.before),
    `${label}: responsive focus handoffs preserve route and history`);
  if (spotlightCase === 'lifecycle') return;
  for (const action of ['Escape', 'backdrop', 'bridge']) {
    await open();
    if (action === 'Escape') await page.keyboard.press('Escape');
    if (action === 'backdrop') {
      const top = await page.$eval('#android-spotlight-sheet', (node) => node.getBoundingClientRect().top);
      assert.ok(top > 2, 'Backdrop fixture must expose a point outside the dialog');
      await page.touchscreen.tap(2, top / 2);
    }
    if (action === 'bridge') {
      const count = await page.evaluate(() => window.__androidTest?.replies.length || 0);
      await page.evaluate(() => window.__androidTest.back());
      await page.waitForFunction((length) => {
        const reply = window.__androidTest?.replies[length];
        return reply?.kind === 'back-result' && reply.handled === true;
      }, { timeout: 5000 }, count);
    }
    await page.waitForFunction(() => document.querySelector('#android-spotlight-sheet')?.open === false, { timeout: 5000 });
    await restored();
    check(await page.evaluate(() => document.activeElement?.id === 'android-spotlight-options'),
      `${label}: ${action} returns focus without undoing choices`);
  }
  await open();
  await route(page, 'browse');
  await page.waitForFunction(() => document.activeElement?.id === 'home-cat-h', { timeout: 5000 });
  check(!(await spotlightSnapshot(page)).open, `${label}: hash departure closes before destination focus`);
  await route(page, 'spotlights');
  state.sort = null;
  await settled();
  await open();
  await page.$eval('.brand[data-view="home"]', (node) => node.click());
  await page.waitForFunction(() => {
    const home = document.querySelector('#view-home');
    return home && !home.hidden && home.querySelector('h1') === document.activeElement;
  }, { timeout: 5000 });
  check(!(await spotlightSnapshot(page)).open, `${label}: no-hash navigation recovers destination focus`);
  await route(page, 'spotlights');
  await settled();
  await open();
  const history = await page.evaluate(() => window.history.length);
  await choose('spotlights-sort', 'popularity');
  check(await page.evaluate(() => window.history.length) === history + 1, `${label}: one sort change pushes history once`);
  await choose('spotlights-sort', 'current-order');
  await page.goBack();
  state.sort = 'popularity';
  await settled();
  check(!(await spotlightSnapshot(page)).open
    && await page.evaluate(() => document.activeElement?.id === 'spotlights-h'),
  `${label}: sort-only Back restores summary/results and unobstructed heading focus`);
  await open();
  await page.goForward();
  state.sort = null;
  await settled();
  check(!(await spotlightSnapshot(page)).open
    && await page.evaluate(() => document.activeElement?.id === 'spotlights-h'),
  `${label}: sort-only Forward retains focus semantics`);
  await restored();
  const after = await page.evaluate(() => ({ progress: localStorage.getItem('mrt.state.v2'), settings: localStorage.getItem('mrt.settings') }));
  check(JSON.stringify(after) === JSON.stringify(saved), `${label}: filters leave progress and settings unchanged`);
}

const SERIES = [
  [900001, 'Avengers (2020)', 3],
  [900002, 'Avengers Unlimited Infinity Comic (2022 - 2024)', 2],
  [900003, 'Avengers: The Initiative Featuring the Extraordinary Academy (2020)', 1],
];
const SERIES_ISSUES = [1, 2].map((number) => ({
  id: 900010 + number,
  title: `Readability fixture #${number}`,
  seriesId: 900002,
  seriesName: SERIES[1][1],
  issueNumber: String(number),
  digitalId: 900020 + number,
}));
const seriesComics = (issues) => (issues === 1 ? '1 comic' : `${issues} comics`);

async function seriesFixtures(page) {
  await page.evaluateOnNewDocument((series, issues) => {
    const original = window.fetch.bind(window);
    window.__seriesRequests = [];
    window.fetch = async (input, options) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      const json = (value) => new Response(JSON.stringify(value), {
        headers: { 'content-type': 'application/json' },
      });
      if (url.pathname === '/data/catalog.json') return json({ lists: [] });
      if (url.pathname === '/data/series-index.json') {
        return json({ kind: 'series', generatedAt: '2026-01-01', total: series.length, items: series });
      }
      if (url.origin !== location.origin) {
        window.__seriesRequests.push(url.pathname);
        if (url.pathname === '/v1/health') return json({ status: 'ok' });
        if (url.pathname === '/v1/series/900002/issues') {
          return json({ items: issues, total: issues.length, has_next: false });
        }
        throw new Error(`Unexpected fixture request: ${url.href}`);
      }
      return original(input, options);
    };
  }, SERIES, SERIES_ISSUES);
}

async function seriesResultReadability(page, label, desktop, scale) {
  // #871: both name searches kept their field's own width, so with 200 per cent text tokens a 360px
  // phone page measured 422px across before anything was searched, and 378px in the shared styles.
  for (const [view, form, name] of [['add-creator', '#form-creator', 'Browse a creator'], ['add-series', '#form-series', 'Find a series']]) {
    await route(page, view);
    const fit = await page.evaluate((selector) => {
      const box = (node) => {
        const { left, right } = node.getBoundingClientRect();
        return { left: Math.round(left * 10) / 10, right: Math.round(right * 10) / 10 };
      };
      const owner = document.querySelector(selector);
      return {
        screen: document.documentElement.clientWidth,
        page: document.documentElement.scrollWidth,
        field: box(owner.querySelector('input[type="search"]')),
        button: box(owner.querySelector('button[type="submit"]')),
      };
    }, form);
    check(fit.page <= fit.screen + 1 && [fit.field, fit.button].every((edge) => edge.left >= -1 && edge.right <= fit.screen + 1),
      `${label}: the ${name} field and its button stay inside the screen ${JSON.stringify(fit)}`);
  }
  await route(page, 'add-series');
  await page.type('#series-q', 'Avengers');
  await page.$eval('#form-series', (form) => form.requestSubmit());
  await page.waitForSelector('#series-results .result');
  const rendered = await page.evaluate(() => {
    const box = (node) => {
      const { left, right, top, bottom, width, height } = node.getBoundingClientRect();
      return { left, right, top, bottom, width, height };
    };
    const rows = [...document.querySelectorAll('#series-results .result')];
    return {
      query: document.querySelector('#series-q').value,
      // Since 9416c7de the match count shares a row with its About these results tooltip.
      summary: document.querySelector('#series-results > .field-row > .rail-hint').textContent,
      body: parseFloat(getComputedStyle(document.body).fontSize),
      androidStyle: !!document.querySelector('link[href="./android/mobile.css"]'),
      rows: rows.map((row) => ({
        title: row.querySelector('.result-title').textContent,
        count: row.querySelector('.result-meta').textContent,
        label: row.querySelector('button').textContent,
        name: row.querySelector('button').getAttribute('aria-label'),
        row: box(row), main: box(row.querySelector('.result-main')),
        button: box(row.querySelector('button')),
        padding: parseFloat(getComputedStyle(row).paddingLeft),
      })),
    };
  });
  check(rendered.query === 'Avengers' && rendered.summary === '3 matches.',
    `${label}: query and match count retained`);
  check(JSON.stringify(rendered.rows.map((row) => row.title)) === JSON.stringify(SERIES.map((row) => row[1])),
    `${label}: normal and long series titles retain their result order`);
  check(rendered.androidStyle === !desktop, `${label}: correct Android or shared desktop stylesheet`);
  check(rendered.body === (desktop ? 14 : 16 * scale),
    `${label}: existing body scale retained (${rendered.body}px)`);
  for (const [index, row] of rendered.rows.entries()) {
    // Counts read in comics since 71a4f445, and since c117cb9e a series is browsed, not added whole.
    check(row.count === seriesComics(SERIES[index][2]) && row.label === 'Browse comics'
      && row.name === `Browse comics in ${row.title}`,
    `${label}: ${row.title}: comic count and action names retained`);
    check(row.button.width >= (desktop ? 44 : 48) && row.button.height >= (desktop ? 44 : 48),
      `${label}: ${row.title}: action hit rectangle ${row.button.width}x${row.button.height}`);
    check(desktop
      ? row.button.left >= row.main.right && row.button.top < row.main.bottom
      : row.button.top >= row.main.bottom
        && row.main.width >= row.row.width - 2 * row.padding - 3,
    `${label}: ${row.title}: ${desktop ? 'desktop row retained' : 'title uses full row width with action below'}`);
  }
  const words = await page.evaluate(() => {
    const broken = [], clipped = [];
    let measured = 0;
    for (const node of document.querySelectorAll('#series-results .result :is(.result-title, .result-meta, button)')) {
      const bounds = node.getBoundingClientRect();
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const text = walker.currentNode;
        for (const match of text.textContent.matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(text, match.index);
          range.setEnd(text, match.index + match[0].length);
          const rects = [...range.getClientRects()].filter((rect) => rect.width && rect.height);
          measured++;
          if (rects.length !== 1) broken.push({ word: match[0], lines: rects.length, text: node.textContent });
          if (rects.some((rect) => rect.left < bounds.left - 1 || rect.right > bounds.right + 1
            || rect.top < bounds.top - 1 || rect.bottom > bounds.bottom + 1)) {
            clipped.push({ word: match[0], text: node.textContent });
          }
        }
      }
    }
    return { broken, clipped, measured, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 };
  });
  // Every word of every row, counted from the fixtures; "Browse comics" is a word shorter than the
  // retired "Add all issues", which is why a floor of 30 stopped fitting the current copy.
  const expectedWords = SERIES.reduce((total, [, title, issues]) => (
    total + `${title} ${seriesComics(issues)} Browse comics`.split(/\s+/).length), 0);
  check(words.measured === expectedWords,
    `${label}: measured ordinary words in every result (${words.measured} of ${expectedWords})`);
  check(words.broken.length === 0, `${label}: whole rendered words ${JSON.stringify(words.broken)}`);
  check(words.clipped.length === 0 && !words.overflow, `${label}: no hidden or overflowing result text ${JSON.stringify(words.clipped)}`);
  await page.$eval('#series-results', (node) => node.scrollIntoView());
  await screenshot(page, label, 'series-results');

  // A narrow instance of an existing user-content surface guards against a blanket nowrap fix.
  const emergency = await page.evaluate(() => {
    const host = document.createElement('div');
    host.className = 'reader-link';
    const button = document.createElement('button');
    button.className = 'btn';
    button.textContent = `https://example.invalid/${'unbrokentext'.repeat(12)}`;
    button.style.width = '100%';
    host.append(button);
    document.querySelector('#view-add-series').append(host);
    const range = document.createRange();
    range.selectNodeContents(button);
    const rects = [...range.getClientRects()];
    const box = button.getBoundingClientRect();
    const wraps = rects.length > 1 && rects.every((rect) => rect.left >= box.left - 1 && rect.right <= box.right + 1);
    host.remove();
    return wraps;
  });
  check(emergency, `${label}: unrelated unbroken user content still wraps inside its control`);

  // Selection-first saving: browsing the series writes nothing until the selected comics are saved.
  const unsaved = await page.evaluate(() => localStorage.getItem('mrt.state.v2'));
  await click(page, `#series-results button[aria-label="Browse comics in ${SERIES[1][1]}"]`);
  await page.waitForFunction((count) => document.querySelectorAll('#series-results input[data-comic-id]').length === count,
    {}, SERIES_ISSUES.length);
  check(await page.evaluate(() => localStorage.getItem('mrt.state.v2')) === unsaved,
    `${label}: browsing a series saves nothing before a selection is saved`);
  await click(page, '#series-results [data-act="select-all"]');
  await click(page, '#series-selection-form .comic-save-toggle');
  await click(page, '#series-selection-form button[type="submit"]');
  await page.waitForSelector('#series-selection-report .notice');
  const saved = await page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem('mrt.state.v2') || '{}');
    return {
      notice: document.querySelector('#series-selection-report .notice').className
        + ` ${document.querySelector('#series-selection-report .notice').textContent}`,
      requests: window.__seriesRequests,
      lists: state.listOrder?.length ?? 0,
      ids: state.lists?.[state.active]?.itemIds ?? null,
      read: Object.keys(state.read ?? {}),
    };
  });
  check(saved.notice.startsWith('notice notice-ok ')
    && saved.notice.includes(`Created “${SERIES[1][1]}” with ${seriesComics(SERIES_ISSUES.length)}.`)
    && JSON.stringify(saved.requests) === JSON.stringify(['/v1/health', '/v1/series/900002/issues'])
    && saved.lists === 1 && JSON.stringify(saved.ids) === JSON.stringify(SERIES_ISSUES.map((issue) => issue.id))
    && saved.read.length === 0, `${label}: Add imports exactly the selected fixture series without marking it read ${JSON.stringify(saved)}`);
  console.log(`CHECKED ${label}: ${rendered.rows.length} series results, ${words.measured} rendered words, Add behavior; hit rectangles ${JSON.stringify(rendered.rows.map((row) => row.button))}`);
}

async function categoryFixtures(page) {
  await page.evaluateOnNewDocument(() => {
    const original = window.fetch.bind(window);
    window.fetch = async (input, options) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      if (url.origin !== location.origin) {
        if (url.pathname === '/v1/health') return new Response('{"status":"ok"}', {
          headers: { 'content-type': 'application/json' },
        });
        throw new Error(`Unexpected category fixture request: ${url.href}`);
      }
      return original(input, options);
    };
  });
}

async function storyTypesDropdowns(page, profile, label) {
  const stories = catalogEntries(parseCatalog(catalog).lists);
  const all = storyTypeStories(stories);
  const starters = storyTypeStarters(stories);
  assert.equal(starters.length, 10, 'All ten starting lists are in the bundled catalog');
  const expectedStarterIds = [
    'spider-man-best-of', 'iron-man-reading-order', 'captain-america-best-of', 'planet-hulk',
    'thor-best-of', 'marvel-knights-to-planet-x-10', 'xmen-claremont-era', 'essential-avengers',
    'black-panther-reading-order', 'deadpool-best-of',
  ].map((id) => `list:${id}`);
  const starterTitles = starters.map((story) => story.lists[0].name);
  const sameStarters = (shown) => JSON.stringify(shown.cards) === JSON.stringify(expectedStarterIds)
    && JSON.stringify(shown.titles) === JSON.stringify(starterTitles);
  await route(page, 'genres');
  await page.waitForSelector('#genres-type option[value="espionage"]');
  const before = await page.evaluate((key) => localStorage.getItem(key), KEY);
  const snapshot = () => page.evaluate(() => {
    const type = document.querySelector('#genres-type');
    const tone = document.querySelector('#genres-tone');
    const box = (node) => {
      const { left, right, top, bottom, width, height } = node.getBoundingClientRect();
      return { left, right, top, bottom, width, height };
    };
    return {
      type: type.value, tone: tone.value,
      options: [type, tone].map((node) => [...node.options].map((option) => option.textContent)),
      labels: [type, tone].map((node) => [...node.labels].map((entry) => entry.textContent).join('')),
      boxes: [type, tone].map(box),
      count: document.querySelector('#genres-count').textContent,
      prompt: document.querySelector('#genres-results').textContent,
      cards: [...document.querySelectorAll('#genres-results .catalog-card')].map((node) => node.dataset.story),
      titles: [...document.querySelectorAll('#genres-results .catalog-card-title')].map((node) => node.textContent),
      heading: document.querySelector('#genres-results h2')?.textContent ?? '',
      hash: location.hash, focused: document.activeElement?.id,
      overflow: document.documentElement.scrollWidth > innerWidth,
    };
  });
  const initial = await snapshot();
  const historyBefore = await page.evaluate(() => history.length);
  await page.focus('#genres-type');
  for (let step = 0; step < 5; step++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Tab');
  const historyAfter = await page.evaluate(() => history.length);
  console.log(`SELECT-HISTORY ${JSON.stringify({ label, before: historyBefore, after: historyAfter })}`);
  check(historyAfter === historyBefore + 1,
    `${label}: one keyboard run adds one history entry (${historyBefore} to ${historyAfter})`);
  await page.goBack();
  const restored = await snapshot();
  check(restored.hash === initial.hash && restored.type === '' && restored.tone === '' && sameStarters(restored),
    `${label}: one Back after a keyboard run restores the arrival address`);
  await route(page, 'genres');
  check(initial.type === '' && initial.tone === '' && initial.labels.join('|') === 'Genre|Tone',
    `${label}: two native dropdowns have visible associated labels and Any defaults`);
  const facets = storyTypeFacets(stories);
  check(JSON.stringify(initial.options) === JSON.stringify([
    ['Any genre', ...facets.types.map(({ label: name, count }) => `${name} (${count})`)],
    ['Any tone', ...facets.tones.map(({ label: name, count }) => `${name} (${count})`)],
  ]), `${label}: dropdown options retain every facet and its count`);
  check(initial.count === `${all.length} Reading Lists`
    && initial.heading === 'Popular places to start' && sameStarters(initial),
  `${label}: default view shows the ten starting lists in the owner's order ${JSON.stringify({ titles: initial.titles, expected: starterTitles })}`);
  check(!initial.overflow && initial.boxes.every((box) => box.width >= 24 && box.height >= 24),
    `${label}: dropdowns retain target size without page overflow`);
  check(profile.desktop ? initial.boxes[0].top === initial.boxes[1].top
    : initial.boxes[1].top >= initial.boxes[0].bottom,
  `${label}: dropdowns are ${profile.desktop ? 'side by side' : 'stacked'}`);
  for (const theme of ['dark', 'light']) {
    await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
    check(await page.$$eval('#genres-choices select', (nodes) => nodes.every((node) =>
      node.checkVisibility() && node.getBoundingClientRect().right <= innerWidth)),
    `${label}: ${theme} theme retains both dropdowns without clipping`);
  }
  await screenshot(page, label, 'story-types-dropdowns');
  const choose = async (selector, value) => {
    await page.focus(selector);
    await page.select(selector, value);
    check(await page.$eval(selector, (node) => node === document.activeElement),
      `${label}: change leaves focus on ${selector}`);
  };
  await choose('#genres-type', 'espionage');
  let state = await snapshot();
  check(parseRoute(state.hash).storyType === 'espionage' && !parseRoute(state.hash).tone
    && JSON.stringify(state.cards) === JSON.stringify(storyTypeStories(stories, { type: 'espionage' }).map((story) => story.key)),
  `${label}: genre change updates its URL and exact results without MCU Prep ${JSON.stringify({
    hash: state.hash, cards: state.cards, expected: storyTypeStories(stories, { type: 'espionage' }).map((story) => story.key),
  })}`);
  await choose('#genres-tone', 'dark');
  state = await snapshot();
  check(parseRoute(state.hash).tone === 'dark'
    && JSON.stringify(state.cards) === JSON.stringify(storyTypeStories(stories, { type: 'espionage', tone: 'dark' }).map((story) => story.key)),
  `${label}: tone narrows the existing genre with the same filtering ${JSON.stringify({
    hash: state.hash, cards: state.cards, expected: storyTypeStories(stories, { type: 'espionage', tone: 'dark' }).map((story) => story.key),
  })}`);
  await page.goBack();
  await page.waitForFunction(() => document.querySelector('#genres-tone').value === '');
  check((await snapshot()).type === 'espionage', `${label}: Back restores the type-only dropdown state`);
  await page.goForward();
  await page.waitForFunction(() => document.querySelector('#genres-tone').value === 'dark');
  check((await snapshot()).type === 'espionage', `${label}: Forward restores both dropdown choices`);
  await page.evaluate(() => { location.hash = '#/new-to-comics'; });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const guideReady = await page.evaluate(() => document.querySelector('#view-new-to-comics')?.hidden === false
    && Boolean(document.querySelector('#view-new-to-comics a[href="#/genres"]')));
  check(guideReady, `${label}: filtered Genres reaches the guide and its starter link`);
  if (guideReady) {
    const savedBefore = await page.evaluate(() => localStorage.getItem('mrt.state.v2'));
    const rows = await page.$$eval('input[name="guide-start-familiarity"]', (inputs) =>
      inputs.map((input) => input.closest('label').getBoundingClientRect().toJSON()));
    check(rows.length === 2 && rows[0].height > 0 && rows[1].height > 0 && rows[0].bottom < rows[1].top,
      `${label}: both experience answers have their own row`);
    await click(page, 'label:has(input[name="guide-start-familiarity"][value="new"])');
    await page.waitForSelector('#guide-start-optional .catalog-card-preview');
    for (const [id, ids] of [
      ['history-of-the-marvel-universe-2019', [75119, 75120, 75121, 75122, 75123, 75124]],
      ['marvels-1994', [10280, 10281, 10282, 10283]],
    ]) {
      await click(page, `#view-new-to-comics [data-preview-id="${id}"]`);
      await page.waitForFunction((count) => document.querySelectorAll('#preview[open] .preview-issue-link').length === count,
        {}, ids.length);
      const preview = await page.evaluate(() => ({
        hash: location.hash,
        ids: [...document.querySelectorAll('#preview-body .preview-issue-link')]
          .map((link) => Number(link.dataset.issueId)),
        overflow: document.documentElement.scrollWidth > innerWidth,
        saved: localStorage.getItem('mrt.state.v2'),
      }));
      check(preview.hash === `#/preview/${id}` && JSON.stringify(preview.ids) === JSON.stringify(ids)
        && !preview.overflow && preview.saved === savedBefore,
      `${label}: ${id} opens its exact issues without overflow or saved-data changes`);
      await click(page, '#preview-close');
      await page.waitForFunction((expected) => !document.querySelector('#preview').open
        && document.activeElement?.dataset.previewId === expected, {}, id);
    }
    await click(page, '#view-new-to-comics a[href="#/genres"]');
    await page.waitForSelector('#view-genres:not([hidden])');
    const fromGuide = await snapshot();
    check(fromGuide.type === '' && fromGuide.tone === '' && fromGuide.heading === 'Popular places to start'
      && sameStarters(fromGuide), `${label}: guide clears both filters and opens the ten literal starters ${JSON.stringify(fromGuide)}`);
    await page.goBack();
    await page.waitForSelector('#view-new-to-comics:not([hidden])');
    await page.goBack();
    await page.waitForFunction(() => document.querySelector('#genres-type').value === 'espionage'
      && document.querySelector('#genres-tone').value === 'dark');
    check((await snapshot()).type === 'espionage', `${label}: Back restores the filtered Genres visit`);
    await page.goForward();
    await page.waitForSelector('#view-new-to-comics:not([hidden])');
    await page.goForward();
    await page.waitForFunction(() => document.querySelector('#genres-type').value === ''
      && document.querySelector('#genres-tone').value === '');
    check(sameStarters(await snapshot()), `${label}: Forward restores the guide's unfiltered starters`);
    await page.goBack();
    await page.waitForSelector('#view-new-to-comics:not([hidden])');
  }
  await page.goBack();
  await page.waitForFunction(() => document.querySelector('#view-genres')?.hidden === false
    && document.querySelector('#genres-type').value === 'espionage'
    && document.querySelector('#genres-tone').value === 'dark');
  await choose('#genres-tone', '');
  await choose('#genres-type', '');
  state = await snapshot();
  check(state.heading === 'Popular places to start' && sameStarters(state),
    `${label}: clearing both choices brings the ten starting lists back`);
  const empty = facets.types.flatMap(({ key: type }) => facets.tones.map(({ key: tone }) => ({ type, tone })))
    .find((choice) => storyTypeStories(stories, choice).length === 0);
  assert.ok(empty, 'The bundled vocabulary includes an empty intersection to exercise');
  await page.evaluate(({ type, tone }) => { location.hash = `#/genres?type=${type}&tone=${tone}`; }, empty);
  await page.waitForFunction(({ type, tone }) => document.querySelector('#genres-type').value === type
    && document.querySelector('#genres-tone').value === tone, {}, empty);
  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForSelector('#genres-type');
  state = await snapshot();
  check(state.type === empty.type && state.tone === empty.tone && state.cards.length === 0
    && state.prompt.includes('No Reading Lists are tagged'),
  `${label}: reloading a bookmarked empty intersection restores both choices and its empty message`);
  check(state.options[0].some((option) => option.endsWith('(0)'))
    && state.options[1].some((option) => option.endsWith('(0)')),
  `${label}: zero-count current choices remain available to change`);
  if (!profile.desktop) {
    const saved = await page.evaluate((key) => localStorage.getItem(key), KEY);
    const source = state.hash;
    await page.evaluate(() => { location.hash = '#/preview/secret-invasion-essential'; });
    const compare = '#preview[open] #preview-compare';
    await click(page, `${compare} > summary`);
    await click(page, `${compare} button[aria-label="Compare with Secret Invasion: Main Series and Branded Tie-Ins"]`);
    await page.waitForSelector(`${compare} .guide-compare-result h3`);
    const displayed = await page.$eval(compare, (node) => {
      const dialog = node.closest('dialog');
      const scrollable = dialog.querySelector('.dialog-body') ?? dialog;
      return {
        counts: [...node.querySelectorAll('.guide-compare-result > div > p')].map((p) => p.textContent),
        fits: scrollable.scrollWidth <= scrollable.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth,
      };
    });
    check(displayed.fits && JSON.stringify(displayed.counts)
      === JSON.stringify(['8 comics', '0 comics', '0 not marked read', '28 comics', '28 not marked read']),
    `${label}: the two packaged Secret Invasion editions show 8 shared and 28 extra comics without sideways scrolling`);
    await page.goBack();
    await page.waitForFunction((hash) => location.hash === hash && !document.querySelector('#preview').open, {}, source);
    check(await page.evaluate((key) => localStorage.getItem(key), KEY) === saved,
      `${label}: Back dismisses comparison to Genres without writing saved data`);
  }
  check(await page.evaluate((key) => localStorage.getItem(key), KEY) === before,
    `${label}: choosing, restoring and clearing filters preserve saved progress`);
  await route(page, 'catalog');
  // #1603: the whole timeline's one select is Jump to a section, the same shared navigation select a
  // followed path's stop jump uses.
  await page.waitForSelector('#catalog-section-jump option[value]:not([value=""])');
  const selects = '#view-data select, .setting select, .timeline-follow select, .collection-navigation select, .rated-controls select, .story-type-choices select';
  const readColors = () => page.$$eval(selects, (nodes) => nodes.map((node) => {
    const style = getComputedStyle(node);
    return { id: node.id, color: style.color, background: style.backgroundColor,
      adjustment: style.forcedColorAdjust };
  }));
  const expectedSelects = JSON.stringify([
    'catalog-section-jump', 'genres-tone', 'genres-type', 'guide-start-favorite',
    'opt-theme', 'rated-character', 'rated-min', 'rated-sort', 'universes-sort',
  ]);
  const measuredSelects = (colors) => JSON.stringify(colors.map(({ id }) => id).sort());
  for (const theme of ['dark', 'light']) {
    await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
    const colors = await readColors();
    check(measuredSelects(colors) === expectedSelects, `${label}: every shared styled select is measured in ${theme}`);
    for (const entry of colors) {
      const channels = (color) => color.match(/[\d.]+/g).map(Number);
      const measured = ratio(channels(entry.color), channels(entry.background));
      check(measured >= 4.5, `${label}: ${entry.id} ${theme} text contrast ${measured.toFixed(2)}:1`);
      console.log(`SELECT-CONTRAST ${JSON.stringify({ label, theme, ...entry, ratio: measured })}`);
    }
  }
  const cdp = await page.createCDPSession();
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
  const system = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.cssText = 'color: FieldText; background-color: Field';
    document.body.append(probe);
    const style = getComputedStyle(probe);
    const colors = { color: style.color, background: style.backgroundColor };
    probe.remove();
    return colors;
  });
  const forced = await readColors();
  check(measuredSelects(forced) === expectedSelects && forced.every((entry) => entry.adjustment === 'auto'
    && entry.color === system.color && entry.background === system.background),
  `${label}: all shared selects retain system FieldText/Field in forced colors ${JSON.stringify({ forced, system })}`);
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'none' }] });
  await cdp.detach();
}

async function marvelAgesTouchTarget(page, label, viewport) {
  await route(page, 'marvel-ages');
  const selector = '#marvel-ages-modern-all';
  await page.waitForSelector(selector, { visible: true });
  const result = await page.$eval(selector, (node) => {
    const { width, height, left, right, top, bottom } = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    const words = [], broken = [], clipped = [];
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode;
      for (const match of text.textContent.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(text, match.index);
        range.setEnd(text, match.index + match[0].length);
        const rects = [...range.getClientRects()].filter((rect) => rect.width && rect.height);
        words.push(match[0]);
        if (rects.length !== 1) broken.push(match[0]);
        if (rects.some((rect) => rect.left < left || rect.right > right
          || rect.top < top || rect.bottom > bottom)) clipped.push(match[0]);
      }
    }
    return {
      width, height, words, broken, clipped,
      text: node.textContent, name: node.getAttribute('aria-label'),
      tag: node.tagName, href: node.getAttribute('href'), tabIndex: node.tabIndex,
      font: parseFloat(style.fontSize), padding: style.padding,
      minHeight: style.minHeight, direction: getComputedStyle(node.parentElement).flexDirection,
      androidStyle: !!document.querySelector('link[href="./android/mobile.css"]'),
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    };
  });
  // Marvel Ages counts each reading since 2026-10-03, as the app's own publishing index does.
  const { modern } = publishingAgeGroups(catalogEntries(catalog.lists));
  assert.ok(modern, 'Bundled catalog must expose the Modern Age navigation action');
  check(result.text === 'Browse all Modern Age Reading Lists'
    && result.name === `${result.text}: ${modern.label}, ${modern.count} Reading Lists`,
  `${label}: exact visible and accessible labels`);
  // A destination, so since 2026-10-06 it is a native hash link that keeps browser navigation gestures.
  check(result.tag === 'A' && parseRoute(result.href)?.view === 'age-modern' && result.tabIndex === 0,
    `${label}: native link to the Modern Age destination`);
  check(result.androidStyle === !viewport.desktop, `${label}: actual platform entry stylesheet`);
  check(result.font === (viewport.desktop ? 14 : 16 * (viewport.textScale || 1)) && result.padding === '4px 12px',
    `${label}: unchanged text scale and padding ${JSON.stringify(result)}`);
  check(result.width >= 48 && result.height >= (viewport.desktop ? 44 : 48),
    `${label}: actual browse-all hit rectangle ${result.width}x${result.height}`);
  check(result.words.length === 6 && result.broken.length === 0 && result.clipped.length === 0,
    `${label}: all label words stay whole and inside the control ${JSON.stringify(result)}`);
  check(!result.overflow, `${label}: no horizontal page overflow`);
  if (viewport.desktop) {
    check(result.height === 44 && result.minHeight === '44px' && result.direction === 'row',
      `${label}: shared desktop keeps its 44px control and horizontal heading layout`);
  }
  await page.focus('#marvel-ages-h');
  for (let step = 0; step < 20; step++) {
    await page.keyboard.press('Tab');
    if (await page.$eval(selector, (node) => document.activeElement === node)) break;
  }
  assert.ok(await page.$eval(selector, (node) => document.activeElement === node),
    `${label}: browse-all is reachable in the existing tab order`);
  check(await page.$eval(selector, (node) => {
    const style = getComputedStyle(node);
    return node.matches(':focus-visible') && style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
  }), `${label}: keyboard focus remains visible`);
  await screenshot(page, label, 'marvel-ages-target');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#view-age-modern:not([hidden])');
  check(await page.evaluate(() => location.hash === '#/age-modern' && document.activeElement.id === 'age-modern-h'),
    `${label}: keyboard activation preserves route and destination focus`);
  if (!viewport.desktop) {
    await route(page, 'marvel-ages');
    await page.waitForSelector(selector, { visible: true });
    await page.$eval(selector, (node) => node.scrollIntoView({ block: 'center' }));
    const point = await page.$eval(selector, (node) => {
      const box = node.getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    });
    await page.touchscreen.tap(point.x, point.y);
    await page.waitForSelector('#view-age-modern:not([hidden])');
    check(await page.evaluate(() => location.hash === '#/age-modern' && document.activeElement.id === 'age-modern-h'
      && !document.documentElement.classList.contains('android-keyboard')),
    `${label}: touch activation preserves route and destination focus without keyboard modality`);
  }
  console.log(`CHECKED ${label}: Marvel Ages browse-all ${JSON.stringify(result)}`);
}

// #875: every era tile the bundled catalog shows wears its own era's accent, and its dates keep their
// floor on the wash painted behind them, at rest and pointed at, in both themes. Since the owner's
// decision of 2026-12-29 a period tile shows only its name and dates, with no emblem or count.
async function eraTileAccents(page, label) {
  await route(page, 'marvel-ages');
  const selector = '.marvel-ages-group .home-path';
  await page.waitForSelector(selector, { visible: true });
  const { earlier, modernChildren } = publishingAgeGroups(catalogEntries(catalog.lists));
  const expected = [...earlier, ...modernChildren].map(({ key }) => key);
  const chosen = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  for (const theme of ['dark', 'light']) {
    await page.evaluate((name) => { document.documentElement.dataset.theme = name; }, theme);
    const tiles = await page.$$eval(selector, (nodes, eras) => nodes.map((tile) => {
      const token = eras.find(([key]) => key === tile.dataset.category)?.[2];
      const channel = token ? getComputedStyle(document.documentElement).getPropertyValue(token).trim() : '';
      return {
        key: tile.dataset.category, accent: channel ? `rgb(${channel.split(/\s+/).join(', ')})` : null,
        edge: getComputedStyle(tile, '::before').backgroundColor,
        icon: tile.querySelector('.home-path-icon') ? getComputedStyle(tile.querySelector('.home-path-icon')).color : null,
      };
    }), ERA_TILES);
    check(JSON.stringify(tiles.map(({ key }) => key)) === JSON.stringify(expected)
      && tiles.every(({ accent, edge, icon }) => accent && edge === accent && icon === null)
      && new Set(tiles.map(({ edge }) => edge)).size === tiles.length,
    `${label} ${theme}: each era tile wears its own era's accent as its edge, with no emblem ${JSON.stringify(tiles)}`);
    for (const hover of [false, true]) {
      const rows = await tileContrast(page, selector, { hover, parts: PERIOD_TILE_PARTS });
      const low = rows.filter((row) => row.ratio < row.floor || row.pointed !== hover);
      check(rows.length === expected.length * PERIOD_TILE_PARTS.length && low.length === 0,
        `${label} ${theme}${hover ? ' pointed at' : ''}: era dates clear 4.5:1 on the painted wash ${JSON.stringify(low)}`);
    }
    await page.$eval('#marvel-ages-earlier', (node) => node.scrollIntoView({ block: 'start' }));
    await screenshot(page, `${label} ${theme}`, 'era-tiles');
  }
  await page.evaluate((value) => {
    if (value === null) document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', value);
  }, chosen);
  console.log(`CHECKED ${label}: ${expected.length} era tiles, accents and painted contrast in dark and light`);
}

async function categoryLabelReadability(page, label, viewport) {
  // Home counts each reading since 2026-10-03, as the app's own categoriesForCatalog does.
  const categories = availableHomeCategories(catalogEntries(catalog.lists), HOME_CATEGORIES);
  assert.equal(categories.length, HOME_CATEGORIES.length, 'Bundled fixture must expose every Home category');
  const scale = viewport.textScale || 1;
  // Measured in Edge at 1280px, the 964px Discover More container keeps one row up to 150% text,
  // which needs 947px, and falls back to two columns at 200%, which needs 1241px (#1565). Since
  // MCU Prep moved to Explore (#1617) that row holds four cards.
  const oneRow = viewport.width === 1280 && scale <= 1.5;
  for (const view of ['home']) {
    await route(page, view);
    await page.waitForFunction((id, count) => document.querySelectorAll(`#view-${id} .home-path`).length === count,
      {}, view, categories.length);
    const result = await page.evaluate((id) => {
      const bounds = (node) => {
        const { left, right, top, bottom, width, height } = node.getBoundingClientRect();
        return { left, right, top, bottom, width, height };
      };
      const inside = (rect, box) => rect.left >= box.left - 1 && rect.right <= box.right + 1
        && rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1;
      const fitsWidth = (rect, box) => rect.left >= box.left - 1 && rect.right <= box.right + 1;
      return {
        androidStyle: !!document.querySelector('link[href="./android/mobile.css"]'),
        body: parseFloat(getComputedStyle(document.body).fontSize),
        root: parseFloat(getComputedStyle(document.documentElement).fontSize),
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        phone: matchMedia('(max-width: 620px)').matches,
        cards: [...document.querySelectorAll(`#view-${id} .home-path`)].map((card) => {
          const copy = card.querySelector('.home-path-copy');
          const outer = bounds(card);
          const cardStyle = getComputedStyle(card);
          const content = {
            left: outer.left + parseFloat(cardStyle.borderLeftWidth) + parseFloat(cardStyle.paddingLeft),
            right: outer.right - parseFloat(cardStyle.borderRightWidth) - parseFloat(cardStyle.paddingRight),
            top: outer.top + parseFloat(cardStyle.borderTopWidth) + parseFloat(cardStyle.paddingTop),
            bottom: outer.bottom - parseFloat(cardStyle.borderBottomWidth) - parseFloat(cardStyle.paddingBottom),
          };
          // Since #873 the gateway's copy lends its title and label to the card's own grid and has no
          // box of its own, so their words are held to the card's content box instead.
          const frame = getComputedStyle(copy).display === 'contents' ? content : bounds(copy);
          const words = [], broken = [], clipped = [];
          const parts = ['title', 'label'].map((role) => {
            const node = card.querySelector(`.home-path-${role}`);
            const style = getComputedStyle(node);
            const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
              const text = walker.currentNode;
              for (const match of text.textContent.matchAll(/\S+/g)) {
                const range = document.createRange();
                range.setStart(text, match.index);
                range.setEnd(text, match.index + match[0].length);
                const rects = [...range.getClientRects()].filter((rect) => rect.width && rect.height);
                words.push(match[0]);
                if (rects.length !== 1) broken.push({ word: match[0], lines: rects.length });
                if (rects.some((rect) => !fitsWidth(rect, bounds(node)) || !fitsWidth(rect, frame)
                  || !inside(rect, bounds(card)))) clipped.push(match[0]);
              }
            }
            return {
              text: node.textContent, font: parseFloat(style.fontSize), box: bounds(node),
              family: style.fontFamily, transform: style.textTransform, tracking: parseFloat(style.letterSpacing),
            };
          });
          const icon = bounds(card.querySelector('.home-path-icon'));
          const arrow = bounds(card.querySelector('.home-path-arrow'));
          const meets = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5
            && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
          const marks = [['icon', icon], ['arrow', arrow], ...parts.map((part, index) => [['title', 'label'][index], part.box])];
          const overlaps = [];
          marks.forEach(([one, a], index) => marks.slice(index + 1).forEach(([other, b]) => {
            if (meets(a, b)) overlaps.push(`${one}/${other}`);
          }));
          return {
            key: card.dataset.category, name: card.getAttribute('aria-label'), parts,
            box: outer, content, icon, arrow, overlaps,
            symbol: card.querySelector('.home-path-icon use')?.getAttribute('href'),
            words, broken, clipped,
          };
        }),
      };
    }, view);
    check(result.androidStyle === !viewport.desktop, `${label} ${view}: correct platform stylesheet`);
    check(result.root === 16 && result.body === (viewport.desktop ? 14 : 16) * scale,
      `${label} ${view}: text-only scaling leaves root spacing unchanged`);
    check(!result.overflow, `${label} ${view}: no horizontal page overflow`);
    const widths = result.cards.map((card) => card.box.width);
    for (const [index, card] of result.cards.entries()) {
      const category = categories[index];
      const categoryLabel = category.key === 'timeline' ? 'Recommended journey' : category.label;
      // Owner, 2026-12-28: the title leads, the label follows as its subtitle, and no count is shown.
      check(card.key === category.key && card.name === `${category.heading}. ${categoryLabel}.`
        && JSON.stringify(card.parts.map((part) => part.text.trim())) === JSON.stringify([category.heading, categoryLabel]),
      `${label} ${view}: ${category.key}: exact wording, order and accessible name`);
      // Four across, the lead takes a full-width row with its icon at the left: Critic's Picks when the
      // catalog recommends anything (owner, 2026-12-31), the Modern Timeline otherwise. Critic's Picks
      // spans the row at every column count, so the lead layout is told by the container query it
      // sits under, 4 * 13rem + 3rem, and a full-row card's width is the container's.
      const leadKey = categories.some(({ key }) => key === 'critics-picks') ? 'critics-picks' : 'timeline';
      const lead = category.key === leadKey && card.box.width > 1.5 * Math.min(...widths) && card.box.width >= 4 * 208 + 48;
      // The label is a subtitle at body size rather than a caption-sized eyebrow (owner, 2026-12-28).
      const body = (viewport.desktop ? 14 : 16) * scale;
      // Since #1181 the primary title's floor is the subtitle token, so it grows with the reader's text
      // as the caption does; only the desktop's 1.8rem cap at normal text sits above that floor, and
      // its 2.4vw middle term wins only between the two, as at 1280px with 150% text (30.72px).
      // Since #1535 the Discover More cards across one desktop row take the subtitle size; once
      // text is too large for one row they fall back to two columns (#1565) and keep the full title size.
      // On a one-column phone, up to 620px, they take Explore's size so the second row does not outrank
      // the first (owner-approved visual fixes, 2026-12-28).
      const title = category.tier === 'secondary' ? (oneRow || result.phone ? 20 : 28) * scale
        : Math.min(Math.max(20 * scale, viewport.width * 0.024), Math.max(28 * scale, 28.8));
      check((lead ? card.parts[0].font > title : Math.abs(card.parts[0].font - title) < 0.01)
        && card.parts[1].font === body && card.parts.every((part) => part.family === card.parts[0].family),
      `${label} ${view}: ${category.key}: existing computed type sizes ${JSON.stringify(card.parts)}`);
      check(card.box.width >= (viewport.desktop ? 44 : 48) && card.box.height >= (viewport.desktop ? 44 : 48),
        `${label} ${view}: ${category.key}: category touch target`);
      check(card.words.length >= 3 && card.broken.length === 0,
        `${label} ${view}: ${category.key}: whole rendered words ${JSON.stringify(card.broken)}`);
      check(card.clipped.length === 0,
        `${label} ${view}: ${category.key}: text stays inside copy and clipping card ${JSON.stringify(card.clipped)}`);
      // #873: the icon is the card's emblem, larger than the 1.45rem glyph it replaces and at the
      // card's top right above the text, with the arrow at the bottom right beside the label. The lead
      // card sets its icon at the left of its text instead.
      check(lead
        ? card.icon.width >= 40 && card.icon.height >= 40 && Math.abs(card.icon.left - card.content.left) <= 1
          && card.parts.every((part) => card.icon.right <= part.box.left + 0.5)
          && Math.abs(card.arrow.right - card.content.right) <= 1
        : card.icon.width >= 40 && card.icon.height >= 40
          && Math.abs(card.icon.right - card.content.right) <= 1 && card.icon.top <= card.content.top + 1
          && card.icon.left >= card.box.left + card.box.width / 2
          && card.parts.every((part) => card.icon.bottom <= part.box.top + 0.5)
          && Math.abs(card.arrow.right - card.content.right) <= 1,
      `${label} ${view}: ${category.key}: large icon ${lead ? 'at the lead card\'s left' : 'at the card\'s top right above its text'} ${JSON.stringify({ icon: card.icon, arrow: card.arrow, content: card.content })}`);
      check(card.overlaps.length === 0,
        `${label} ${view}: ${category.key}: icon, arrow and text do not overlap ${JSON.stringify(card.overlaps)}`);
      if (viewport.desktop) {
        check(card.parts[1].transform === 'none' && !(card.parts[1].tracking > 0),
          `${label} ${view}: ${category.key}: desktop label stays in sentence case without tracking`);
      }
    }
    check(new Set(result.cards.map((card) => card.symbol)).size === result.cards.length,
      `${label} ${view}: the ${result.cards.length} categories draw ${result.cards.length} different glyphs ${JSON.stringify(result.cards.map((card) => card.symbol))}`);
    if ([800, 1280].includes(viewport.width)) {
      const rows = new Map();
      for (const card of result.cards.filter((_, index) => categories[index].tier === 'secondary')) {
        const top = Math.round(card.box.top);
        rows.set(top, (rows.get(top) ?? 0) + 1);
      }
      const counts = [...rows.values()];
      // Equal rows alone would accept a fall from one row to two by two, so pin each measured layout.
      const expected = oneRow ? [4] : [2, 2];
      check(JSON.stringify(counts) === JSON.stringify(expected),
        `${label} ${view}: Discover More rows ${JSON.stringify(counts)} match ${JSON.stringify(expected)}`);
      console.log(`HOME_ROWS ${label}: ${JSON.stringify(counts)}`);
    }
    await page.$eval(`#view-${view} [data-category="marvel-ages"]`, (node) => node.scrollIntoView());
    await screenshot(page, label, `${view}-categories`);
    console.log(`CHECKED ${label} ${view}: ${result.cards.length} categories, ${result.cards.reduce((n, card) => n + card.words.length, 0)} words; Publication ${JSON.stringify(result.cards.find((card) => card.key === 'marvel-ages'))}`);
    // #875: each card's eyebrow and count against the wash painted behind them, at rest and pointed at.
    const chosen = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    for (const theme of ['dark', 'light']) {
      await page.evaluate((name) => { document.documentElement.dataset.theme = name; }, theme);
      for (const hover of [false, true]) {
        const rows = await tileContrast(page, `#view-${view} .home-path`, { hover, parts: HOME_TILE_PARTS.filter(([part]) => part !== 'icon') });
        const low = rows.filter((row) => row.ratio < row.floor || row.pointed !== hover);
        check(rows.length === categories.length && low.length === 0,
          `${label} ${view} ${theme}${hover ? ' pointed at' : ''}: every card label clears 4.5:1 on the painted wash ${JSON.stringify(low)}`);
      }
    }
    await page.evaluate((value) => {
      if (value === null) document.documentElement.removeAttribute('data-theme');
      else document.documentElement.setAttribute('data-theme', value);
    }, chosen);
  }
  // #831: Browse showed only Home's cards, with a credit line under them that at 200% text on a 320px
  // phone once widened the page (#841). Its address now opens Home at those cards, the one copy of them.
  await route(page, 'browse');
  const cards = await page.evaluate(() => ({
    gateways: document.querySelectorAll('[data-category-gateway]').length,
    cards: document.querySelectorAll('#view-home [data-category-gateway] .home-path').length,
    elsewhere: document.querySelectorAll('.home-path').length
      - document.querySelectorAll('#view-home .home-path').length,
    focus: document.activeElement?.id ?? null,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  }));
  check(cards.gateways === 1 && cards.cards === categories.length && cards.focus === 'home-cat-h' && !cards.overflow,
    `${label}: the Browse address opens Home's one set of ${categories.length} cards within the screen ${JSON.stringify(cards)}`);
  if (viewport.width === 360 && scale === 2) {
    for (const category of categories) {
      await route(page, 'browse');
      await click(page, `#view-home [data-category="${category.key}"]`);
      await page.waitForSelector(`#view-${category.route}:not([hidden])`);
      check(parseRoute(new URL(page.url()).hash)?.view === category.route,
        `${label}: ${category.key}: original destination`);
    }
  }
}

// Long enough to need an emergency wrap at every phone width. At 36 characters it fit on one line at
// 412px once #980 gave the note the width the card's padding had taken.
const NOTE_REFERENCE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789ABCDEFGHIJ';
const NOTE_CASES = [
  ['prose', 'Synthetic note with ordinary words that should wrap at spaces and stay fully readable.'],
  ['reference', `Synthetic note with ordinary words and an unbroken reference: ${NOTE_REFERENCE}`],
  ['url', `Synthetic note with a long URL: https://example.invalid/${NOTE_REFERENCE}`],
];
let noteState = createList(createEmptyState(), { id: 'note-fixture', name: 'Note readability' });
noteState = addIssuesToList(noteState, 'note-fixture', NOTE_CASES.map(([name], index) => ({
  issueId: -900100 - index, title: `Note fixture #${index + 1}`, issueNumber: String(index + 1),
  seriesName: `${name} note fixture`,
}))).state;
for (const [index, [, note]] of NOTE_CASES.entries()) {
  noteState = setIssueNote(noteState, -900100 - index, note);
}

async function noteFixtures(page) {
  await page.evaluateOnNewDocument((state) => {
    if (!localStorage.getItem('mrt.state.v2')) localStorage.setItem('mrt.state.v2', JSON.stringify(state));
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input, options) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      const json = (value) => new Response(JSON.stringify(value), {
        headers: { 'content-type': 'application/json' },
      });
      if (url.pathname === '/data/catalog.json') return json({ lists: [] });
      if (url.origin !== location.origin) {
        if (url.pathname === '/v1/health') return json({ status: 'ok' });
        throw new Error(`Unexpected note fixture request: ${url.href}`);
      }
      return originalFetch(input, options);
    };
    const originalBlobUrl = URL.createObjectURL.bind(URL);
    window.__noteExports = [];
    URL.createObjectURL = (blob) => {
      window.__noteExports.push(blob.text());
      return originalBlobUrl(blob);
    };
    document.addEventListener('click', (event) => {
      if (event.target.closest('a[download]')) event.preventDefault();
    }, true);
  }, noteState);
}

async function issueNoteReadability(page, label, desktop) {
  const saved = await page.evaluate(() => localStorage.getItem('mrt.state.v2'));
  for (const [index, [name, note]] of NOTE_CASES.entries()) {
    await page.evaluate((id) => { location.hash = `#/issue/${id}?list=note-fixture`; }, -900100 - index);
    await page.waitForFunction((text) => {
      const node = document.querySelector('#issue-focus-note');
      return !document.querySelector('#view-issue').hidden && !node.hidden && node.textContent === text;
    }, {}, note);
    const result = await page.evaluate(() => {
      const node = document.querySelector('#issue-focus-note');
      const bounds = (element) => {
        const { left, right, top, bottom, width } = element.getBoundingClientRect();
        return { left, right, top, bottom, width };
      };
      // #980: an element with `display: contents` has no box, so it clips nothing even where its
      // computed overflow says clip. On a phone the card is one now, so the walk goes past it and
      // finds nothing in the page that clips the note: the screen does, which scrolls the page down
      // but never sideways. The note is then held to the view's column too, where the card's
      // contents now lay out.
      let clip = node.parentElement;
      while (clip && (getComputedStyle(clip).display === 'contents' || !/(hidden|clip|auto|scroll)/.test(
        `${getComputedStyle(clip).overflowX} ${getComputedStyle(clip).overflowY}`,
      ))) clip = clip.parentElement;
      const column = bounds(document.querySelector('#view-issue'));
      const screen = { left: 0, right: document.documentElement.clientWidth, top: -Infinity, bottom: Infinity };
      const noteBox = bounds(node), clipBox = clip ? bounds(clip) : screen;
      const inside = (rect, box) => box && rect.left >= box.left - 1 && rect.right <= box.right + 1
        && rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1;
      const textRects = [], brokenWords = [], tokenLines = [];
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      let words = 0;
      while (walker.nextNode()) {
        const text = walker.currentNode;
        const range = document.createRange();
        range.selectNodeContents(text);
        textRects.push(...[...range.getClientRects()].filter((rect) => rect.width && rect.height));
        for (const match of text.textContent.matchAll(/\S+/g)) {
          range.setStart(text, match.index);
          range.setEnd(text, match.index + match[0].length);
          const lines = [...range.getClientRects()].filter((rect) => rect.width && rect.height).length;
          if (match[0].length < 36) {
            words++;
            if (lines !== 1) brokenWords.push(match[0]);
          } else tokenLines.push(lines);
        }
      }
      return {
        text: node.textContent, noteBox, clipBox, clipId: clip ? clip.id : 'screen',
        inColumn: noteBox.left >= column.left - 1 && noteBox.right <= column.right + 1,
        textRight: Math.max(...textRects.map((rect) => rect.right)),
        lines: textRects.length, words, brokenWords, tokenLines,
        outsideNote: textRects.filter((rect) => !inside(rect, noteBox)).length,
        outsideClip: textRects.filter((rect) => !inside(rect, clipBox)).length,
        body: parseFloat(getComputedStyle(document.body).fontSize),
        wrap: getComputedStyle(node).overflowWrap,
        androidStyle: !!document.querySelector('link[href="./android/mobile.css"]'),
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      };
    });
    const prefix = `${label} ${name}`;
    check(result.text === note, `${prefix}: exact complete note string retained`);
    check(result.androidStyle === !desktop && result.body === (desktop ? 14 : label.includes('150%') ? 24 : 16),
      `${prefix}: incumbent entry and body size retained (${result.body}px)`);
    check(result.lines > 0 && result.words > 5 && result.brokenWords.length === 0,
      `${prefix}: ordinary words retain natural wrapping ${JSON.stringify(result.brokenWords)}`);
    check(result.clipId === (desktop ? 'issue-focus-card' : 'screen') && (desktop || result.inColumn),
      `${prefix}: measured the nearest box that clips the note, the card on desktop and the screen on a phone, where the card has no box (#980)`);
    check((desktop || result.outsideNote === 0) && result.outsideClip === 0,
      `${prefix}: all descendant text rectangles fit ${desktop ? 'clipping card' : 'note and screen'} ${JSON.stringify(result)}`);
    check(!result.overflow, `${prefix}: no horizontal document overflow`);
    check(desktop ? result.wrap === 'normal' : name === 'prose' || result.tokenLines.some((lines) => lines > 1),
      `${prefix}: ${desktop ? 'desktop wrapping unchanged' : 'long reference or URL emergency wraps'}`);
    await page.$eval('#issue-focus-note', (node) => node.scrollIntoView({ block: 'center' }));
    await screenshot(page, label, `note-${name}`);
    console.log(`CHECKED ${prefix}: ${JSON.stringify(result)}`);
  }
  await route(page, 'data');
  await click(page, '#btn-export-json');
  await page.waitForFunction((isDesktop) => isDesktop
    ? window.__noteExports.length === 1 : window.__androidTest.requests.length === 1, {}, desktop);
  const exported = await page.evaluate(async (isDesktop) => JSON.parse(isDesktop
    ? await window.__noteExports[0] : window.__androidTest.requests[0].text), desktop);
  check(JSON.stringify(exported.notes) === JSON.stringify(noteState.notes),
    `${label}: actual backup payload preserves every complete note`);
  check(await page.evaluate(() => localStorage.getItem('mrt.state.v2')) === saved,
    `${label}: viewing and exporting leave saved state byte-for-byte unchanged`);
}

const READING_LIST = 'reading-composition';
const READING_ISSUE_POSITION = 4;
const readingProfiles = [
  { id: 'M01', width: 360, height: 800 },
  { id: 'M03', width: 412, height: 915 },
  { id: 'M04', width: 320, height: 740, long: true },
  { id: 'M05', width: 360, height: 800, textScale: 1.5 },
  { id: 'M06', width: 360, height: 800, textScale: 2, long: true },
  { id: 'D01', width: 1280, height: 900, desktop: true },
];
const nearEndProfiles = [
  { id: 'near-end-375x667', width: 375, height: 667, nearEnd: true },
  { id: 'near-end-412x915', width: 412, height: 915, nearEnd: true },
];
let readingOrder;
let readingIssue;
let nearEndOrder;
if (readingComposition && !readingFactsAx) {
  const entry = catalog.lists.find((list) => list.id === 'house-of-m');
  assert.ok(entry, 'Near-end reading composition requires House of M');
  nearEndOrder = JSON.parse(await readFile(new URL(`../src/data/${entry.file}`, import.meta.url)));
  assert.equal(nearEndOrder.items.length, 20);
}
if (readingComposition || alignment || saveNotice || homeContinue || progressGlance) {
  const entry = catalog.lists.find((list) => list.id === 'hickman-minimal');
  assert.ok(entry, 'Reading composition requires the measured Hickman order');
  readingOrder = JSON.parse(await readFile(new URL(`../src/data/${entry.file}`, import.meta.url)));
  assert.equal(readingOrder.items.length, 69);
  readingIssue = readingOrder.items[READING_ISSUE_POSITION - 1];
  assert.deepEqual(
    [readingIssue.issueId, readingIssue.digitalId, readingIssue.title],
    [10586, 3443, 'Secret Wars (1984) #4'],
  );
}

function readingState(profile = {}) {
  const order = profile.nearEnd ? nearEndOrder : readingOrder;
  let state = createList(createEmptyState(), {
    id: READING_LIST, name: order.name, description: order.description,
    catalogId: order.id,
  });
  state = addIssuesToList(state, READING_LIST, order.items).state;
  for (const item of order.items.slice(0, profile.nearEnd ? 18 : 3)) {
    state = markRead(state, item.issueId, true, 1767225600000);
  }
  if (profile.long) {
    state.lists[READING_LIST].name = 'Hickman to Secret Wars: a deliberately long Reading List title with every word retained';
    state.issues[readingIssue.issueId].title = `${readingIssue.title}: a long issue title with each word kept and room to read at a larger text size`;
  }
  return state;
}

async function readingFixtures(page, profile) {
  await page.evaluateOnNewDocument((state, key, educationKey, educationValue) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state));
    localStorage.setItem(educationKey, educationValue);
    const original = window.fetch.bind(window);
    window.__readingTest = { opens: [], requests: [] };
    window.open = (...args) => { window.__readingTest.opens.push(args); return {}; };
    window.fetch = (input, options) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      const json = (value) => Promise.resolve(new Response(JSON.stringify(value), {
        headers: { 'content-type': 'application/json' },
      }));
      if (url.origin === location.origin) return original(input, options);
      if (url.pathname === '/v1/health') return json({ status: 'ok' });
      const match = /^\/v1\/issues\/(\d+)$/.exec(url.pathname);
      if (match) window.__readingTest.requests.push(Number(match[1]));
      throw new Error(`Unexpected reading fixture request: ${url.href}`);
    };
  }, readingState(profile), KEY, SAVE_EDUCATION_KEY, SAVE_EDUCATION_STATE.COMPLETE);
}

async function readingGeometry(page) {
  return page.evaluate(() => {
    const box = (node) => {
      const { left, right, top, bottom, width, height } = node.getBoundingClientRect();
      return { left, right, top, bottom, width, height };
    };
    const hero = document.querySelector('#hero');
    const art = hero.querySelector('.art');
    // Chromium still lays out the content of a closed disclosure, so its rectangles alone would
    // count Defer and Issue page as shown while More comic actions (9bb3a427) keeps them closed.
    const visible = (node) => node.checkVisibility() && !node.closest('[hidden], .visually-hidden');
    const inside = (rect, bounds) => rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1
      && rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1;
    const intersects = (a, b) => a.left < b.right - 1 && a.right > b.left + 1
      && a.top < b.bottom - 1 && a.bottom > b.top + 1;
    const parts = [...document.querySelectorAll('#order-name, #order-sub, #ring-label, #ring-sub, #hero-title, #hero-by, #hero-desc, #hero-facts dt, #hero-facts dd, #hero-fb > span, #hero :is(.btn, summary), #reading-list-options :is(#android-list-options, #list-actions > summary)')];
    const clipped = [], overlaps = [];
    let ranges = 0;
    for (const node of parts.filter(visible)) {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        if (!walker.currentNode.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(walker.currentNode);
        for (const rect of [...range.getClientRects()].filter((entry) => entry.width && entry.height)) {
          ranges++;
          const bounds = box(node);
          // Text ink can exceed a non-clipping line box; clipping ancestors own vertical containment.
          if (rect.left < bounds.left - 1 || rect.right > bounds.right + 1
            || (node.matches('.btn') && !inside(rect, bounds))) clipped.push(node.id || node.tagName);
          for (let ancestor = node.parentElement; ancestor; ancestor = ancestor.parentElement) {
            const style = getComputedStyle(ancestor);
            if (/(hidden|clip)/.test(`${style.overflowX} ${style.overflowY}`) && !inside(rect, box(ancestor))) {
              clipped.push(node.id || node.tagName);
            }
          }
          if (node.closest('.hero-body') && intersects(rect, box(art))) overlaps.push(node.id || node.tagName);
        }
      }
    }
    const read = document.querySelector('#btn-hero-read');
    const controls = [...hero.querySelectorAll('.btn, summary')].filter(visible).map((node) => ({
      id: node.id, selector: node.id ? `#${node.id}` : `#${node.parentElement.id} > summary`,
      primary: !!node.closest('#hero-primary-actions'), text: node.textContent.trim(), box: box(node),
      font: parseFloat(getComputedStyle(node).fontSize),
    }));
    const optionsGroup = document.querySelector('#reading-list-options');
    const options = [...document.querySelectorAll('#android-list-options, #list-actions > summary')].filter(visible);
    const listOptions = options.map((node) => ({
      selector: node.id ? `#${node.id}` : '#list-actions > summary',
      text: node.textContent.trim(), box: box(node),
      placed: !hero.contains(optionsGroup) && optionsGroup.contains(node)
        && optionsGroup.nextElementSibling?.id === 'shelf-sec' && box(optionsGroup).top >= box(hero).bottom - 1,
    }));
    for (const [index, control] of controls.entries()) {
      if (controls.slice(index + 1).some((other) => intersects(control.box, other.box))) overlaps.push(control.selector);
    }
    return {
      title: document.querySelector('#order-name').textContent,
      issue: document.querySelector('#hero-title').textContent,
      byline: document.querySelector('#hero-by').textContent,
      count: document.querySelector('#ring-sub').textContent,
      facts: [...document.querySelectorAll('#hero-facts > div')].map((node) => ({
        key: [...node.querySelector('dt').childNodes].filter((child) => child.nodeType === Node.TEXT_NODE)
          .map((child) => child.textContent).join(''), value: node.querySelector('dd').textContent,
      })),
      scroll: scrollY, body: parseFloat(getComputedStyle(document.body).fontSize),
      titleFont: parseFloat(getComputedStyle(document.querySelector('#order-name')).fontSize),
      issueFont: parseFloat(getComputedStyle(document.querySelector('#hero-title')).fontSize),
      android: !!document.querySelector('link[href="./android/mobile.css"]'),
      header: box(document.querySelector('#view-read > .head')), hero: box(hero), art: box(art),
      issueBox: box(document.querySelector('#hero-title')), factsBox: box(document.querySelector('#hero-facts')),
      controls, listOptions, read: box(read), readVisible: visible(read), readDisabled: read.disabled,
      readCount: document.querySelectorAll('#btn-hero-read').length,
      ranges, clipped, overlaps, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      image: { shown: visible(document.querySelector('#hero-img')), loaded: document.querySelector('#hero-img').naturalWidth > 0 },
    };
  });
}

async function readingEvidence(page, profile, id = profile.id) {
  // Every existing action is measured. Defer and Issue page have been behind More comic actions
  // since 9bb3a427, so it is opened for the measurement and left as it was found.
  const disclosed = await page.$eval('#hero-more-actions', (node) => node.open);
  if (!disclosed) await click(page, '#hero-more-actions > summary');
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  const result = await readingGeometry(page);
  result.sourceRevision = JSON.parse(await readFile(join(ANDROID_ASSET_DIR, 'build-info.json'), 'utf8')).sourceRevision;
  const state = readingState(profile);
  const issue = state.issues[readingIssue.issueId];
  const presentation = issuePresentation(issue);
  assert.ok(result.readCount === 1 && result.readVisible && !result.readDisabled
    && Number.isFinite(result.read.bottom) && result.read.height > 0, `${id}: positive Read measurement`);
  assert.equal(result.issue, issue.title, `${id}: exact fixture issue`);
  if (process.env.MRT_ANDROID_SCREENSHOTS) {
    const output = process.env.MRT_ANDROID_SCREENSHOTS;
    await mkdir(output, { recursive: true });
    assert.ok(!existsSync(join(output, `reading-${id}.png`)) && !existsSync(join(output, `reading-${id}.json`)),
      `${id}: use a fresh numbered evidence directory, never overwrite an earlier attempt`);
    await writeFile(join(output, `reading-${id}.json`), `${JSON.stringify(result, null, 2)}\n`, { flag: 'wx' });
    await page.screenshot({ path: join(output, `reading-${id}.png`), fullPage: !['M01', 'M02'].includes(id) });
  }
  console.log(`READING ${id}: ${JSON.stringify(result)}`);
  check(result.title === state.lists[READING_LIST].name && result.byline === presentation.byline
    && result.count === `3 of ${readingOrder.items.length} read`, `${id}: full title, byline and progress preserved`);
  check(JSON.stringify(result.facts) === JSON.stringify(presentation.facts.filter(({ key }) => key === 'Pages' || key === 'Released')
    .map(({ key, value }) => ({ key, value }))),
  `${id}: the card keeps the exact page count and release date`);
  const scale = profile.textScale || 1;
  const compactHeading = profile.width <= 700 && profile.height <= 820;
  // f4b36d1a, reading-journey item 1: at 700px and below the comic title uses the title size, so a
  // phone measures 28px (mobile.css) where wider non-desktop screens keep the large 32px.
  check(result.body === (profile.desktop ? 14 : 16 * scale)
    && result.titleFont === (compactHeading ? 20 : 28) * scale
    && result.issueFont === (profile.desktop ? 40 : (profile.width <= 700 ? 28 : 32) * scale)
    && result.android === !profile.desktop,
  `${id}: actual platform and text scale, including the compact short-screen heading`);
  check(result.ranges >= 15 && !result.clipped.length && !result.overlaps.length && !result.overflow,
    `${id}: measured text/control containment ${JSON.stringify({ clipped: result.clipped, overlaps: result.overlaps })}`);
  // Reading List options moved below the card in #1250, separate from the comic's controls.
  // #1601: Reading options need two places, so an app link alone adds no disclosure; only a
  // verified library book beside it, counted here as the product counts it, brings one.
  const libraryLinks = editionRelations(state.lists[READING_LIST].catalogId ?? null, issue)
    .reduce((count, edition) => count + edition.links.length, 0);
  const heroOptions = (appLinkFor(readingIssue.issueId) ? 1 : 0) + libraryLinks >= 2
    ? ['#btn-hero-reading-options'] : [];
  check(JSON.stringify(result.controls.map(({ selector }) => selector)) === JSON.stringify([
    '#btn-hero-read', '#btn-hero-done', ...heroOptions, '#hero-more-actions > summary',
    '#btn-hero-defer', '#btn-hero-info', ...(appSummaryLinkFor(issue) ? ['#btn-hero-summary'] : []),
  ])
    && result.controls.every(({ box }) => box.width >= 48 && box.height >= (profile.desktop ? 44 : 48)),
  `${id}: all existing action hit rectangles`);
  check(result.listOptions.length === 1 && result.listOptions.every(({ text, box, placed }) => placed
    && text === 'Reading List options' && box.width >= 48 && box.height >= (profile.desktop ? 44 : 48)),
  `${id}: Reading List options retain their hit rectangle below the card, before Coming up`);
  if (['M01', 'M02'].includes(id)) {
    check(result.scroll === 0 && result.read.left >= 0 && result.read.right <= 360 && result.read.top >= 0
      && result.read.bottom <= 800, `${id}: complete primary Read bottom <=800 (actual ${result.read.bottom})`);
    check(result.image.shown === (id === 'M02') && (id !== 'M02' || result.image.loaded),
      `${id}: intended fallback or original synthetic-image geometry`);
  }
  if (profile.desktop && !process.argv.includes('--viewport=1280x900')) {
    assert.ok(process.env.MRT_READING_BASELINE, 'Full reading batch requires the retained desktop baseline directory');
    const baseline = JSON.parse(await readFile(join(process.env.MRT_READING_BASELINE, 'reading-D01.json'), 'utf8'));
    const signature = ({ header, hero, body, titleFont, issueFont }) => ({
      header: { left: header.left, right: header.right, top: header.top, gap: hero.top - header.bottom },
      hero: { left: hero.left, right: hero.right, width: hero.width }, body, titleFont, issueFont,
    });
    check(result.header.height <= baseline.header.height && JSON.stringify(signature(result)) === JSON.stringify(signature(baseline)),
      'D01: shorter heading keeps desktop alignment, card gap, width and typography');
  }
  if (!disclosed) await click(page, '#hero-more-actions > summary');
  return result;
}

async function readingAccessibility(page, result, id) {
  // The order is read with More comic actions open so that it covers the two actions it discloses.
  const disclose = !readingFactsAx && !await page.$eval('#hero-more-actions', (node) => node.open);
  if (disclose) await click(page, '#hero-more-actions > summary');
  const client = await page.createCDPSession();
  try {
    const { nodes } = await client.send('Accessibility.getFullAXTree');
    const { root } = await client.send('DOM.getDocument');
    const { nodeId } = await client.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#hero' });
    const { node } = await client.send('DOM.describeNode', { nodeId });
    const byId = new Map(nodes.map((entry) => [entry.nodeId, entry]));
    const hero = nodes.find((entry) => entry.backendDOMNodeId === node.backendNodeId);
    assert.ok(hero, `${id}: hero accessibility node exists`);
    const walk = (entry) => entry ? [
      ...(!entry.ignored ? [{ role: entry.role.value, name: entry.name?.value }] : []),
      ...(entry.childIds || []).flatMap((key) => walk(byId.get(key))),
    ] : [];
    const tree = walk(hero);
    const domFacts = await page.$$eval('#hero-facts > div', (pairs) => pairs.map((pair) => {
      const term = pair.querySelector('dt'), definition = pair.querySelector('dd');
      const label = [...term.childNodes].filter((child) => child.nodeType === Node.TEXT_NODE)
        .map((child) => child.textContent).join('');
      const hint = term.querySelector('.rail-hint');
      return {
        termTag: term?.tagName, definitionTag: definition?.tagName,
        key: label, value: definition?.textContent,
        renderedKey: term.innerText.slice(0, label.length), textTransform: getComputedStyle(term).textTransform,
        note: hint && {
          text: hint.textContent, rendered: hint.innerText, textTransform: getComputedStyle(hint).textTransform,
        },
      };
    }));
    if (readingFactsAx) {
      const output = process.env.MRT_READING_AX_EVIDENCE;
      await mkdir(output, { recursive: true });
      await writeFile(join(output, `${id}-facts-ax.json`), `${JSON.stringify({
        profile: id, expectedFacts: result.facts, domFacts, heroSequence: tree, rawAxNodes: nodes,
      }, null, 2)}\n`, { flag: 'wx' });
    }
    assert.equal(domFacts.length, result.facts.length, `${id}: original factual pair count`);
    // The historical-record note travels with the Marvel Unlimited record to the comic's own page (#1061).
    check(domFacts.filter((fact) => fact.note).length === 0, `${id}: the historical-record note is not on the reading card`);
    let previous = tree.findIndex((entry) => entry.role === 'heading' && entry.name === result.issue);
    assert.ok(previous >= 0, `${id}: named issue heading retained in accessibility tree`);
    previous = tree.findIndex((entry, at) => at > previous && entry.role === 'StaticText' && entry.name === result.byline);
    assert.ok(previous >= 0, `${id}: exact byline precedes facts`);
    // Only the comic's primary actions precede its facts.
    for (const control of readingFactsAx ? [] : result.controls.filter((entry) => entry.primary)) {
      const index = tree.findIndex((entry, at) => at > previous && entry.name?.startsWith(control.text));
      check(index > previous, `${id}: meaningful accessibility sequence includes ${control.text}`);
      previous = index;
    }
    for (const [index, fact] of result.facts.entries()) {
      const dom = domFacts[index];
      assert.ok(dom.termTag === 'DT' && dom.definitionTag === 'DD'
        && dom.key === fact.key && dom.value === fact.value, `${id}: exact original dt/dd pair ${index}`);
      assert.ok(dom.textTransform === 'none' && dom.renderedKey === fact.key,
        `${id}: the label is shown exactly as written, in sentence case`);
      const term = tree.findIndex((entry, at) => at > previous
        && entry.role === 'StaticText' && entry.name === dom.renderedKey);
      if (dom.note) {
        check(fact.key === 'Marvel Unlimited record'
          && dom.note.text === 'This is a historical record, not availability in Marvel Comics.'
          && dom.note.rendered === dom.note.text && dom.note.textTransform === 'none',
        `${id}: historical-record note retains its exact sentence case`);
        const note = tree.findIndex((entry, at) => at > term
          && entry.role === 'StaticText' && entry.name === dom.note.text);
        const definition = tree.findIndex((entry, at) => at > term
          && entry.role === 'StaticText' && entry.name === fact.value);
        check(note > term && definition > note, `${id}: historical-record note follows its label before its value`);
      }
      const definition = tree.findIndex((entry, at) => at > term
        && entry.role === 'StaticText' && entry.name === fact.value);
      const matches = term > previous && definition > term;
      check(matches, `${id}: exact rendered AX label/value order for ${fact.key}`);
      assert.ok(matches, `${id}: unexpected factual AX mismatch; inspect retained raw evidence before proceeding`);
      previous = definition;
    }
    if (readingFactsAx) return;
    for (const { text: name } of result.controls.filter((control) => !control.primary)) {
      const index = tree.findIndex((entry, at) => at > previous && entry.name?.startsWith(name));
      check(index > previous, `${id}: meaningful accessibility sequence includes ${name}`);
      previous = index;
    }
  } finally {
    await client.detach();
  }
  if (disclose) await click(page, '#hero-more-actions > summary');
  await page.focus('#order-name');
  const controls = ['#hero-title-link', ...result.controls.map((control) => control.selector)];
  const phone = await page.evaluate(() => matchMedia('(max-width: 700px)').matches);
  // The visit button follows the list's introduction, ahead of About, on every Reading List, and any
  // character page links follow it in the same row.
  const visit = await page.$eval('#order-visit', (node) => (node.hidden ? []
    : [...node.querySelectorAll(':scope > a')].map((_, at) => `#order-visit > a:nth-child(${at + 1})`)));
  const aboutLinks = await page.evaluate(() => ['#order-source a']
    .filter((selector) => document.querySelector(selector)?.checkVisibility()));
  check(await page.$$eval('#order-desc .app-link-credit', (nodes) => nodes.length === 0),
    `${id}: the list introduction omits individual comic link credits`);
  const context = [...visit, '#order-desc > summary', ...aboutLinks];
  const expected = [...(phone ? [...controls, ...context] : [...context, ...controls]),
    ...result.listOptions.map((control) => control.selector)];
  for (const selector of expected) {
    await page.keyboard.press('Tab');
    check(await page.$eval(selector, (node) => document.activeElement === node), `${id}: native Tab reaches ${selector}`);
    const focus = await page.$eval(selector, (node) => {
      const style = getComputedStyle(node);
      const fragments = [...node.getClientRects()].filter((rect) => rect.width && rect.height).map((rect) => {
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return {
          top: rect.top, bottom: rect.bottom, unobscured: node === hit || node.contains(hit),
          hit: hit ? { tag: hit.tagName, id: hit.id, text: hit.textContent.trim().slice(0, 100) } : null,
        };
      });
      const shown = (rect) => rect.top >= 0 && rect.bottom <= innerHeight && rect.unobscured;
      // At M06's largest text the comic title link wraps to eleven lines, 789px, which cannot fit above
      // the 704px bottom bar. Focus scrolls it to its start, so accept a control that begins at the top
      // with an unbroken visible run and only its trailing lines past the bar; anything else stays strict.
      const firstHidden = fragments.findIndex((rect) => !shown(rect));
      const tooTall = firstHidden > 0 && fragments[0].top >= 0 && fragments[0].top <= 1
        && fragments.slice(firstHidden).every((rect) => rect.top >= fragments[firstHidden - 1].top);
      return {
        ok: fragments.length > 0 && (fragments.every(shown) || tooTall)
          && node.matches(':focus-visible') && style.outlineStyle !== 'none',
        control: node.id || node.textContent.trim(), fragments, viewport: innerHeight,
        focusVisible: node.matches(':focus-visible'), outline: style.outlineStyle,
      };
    });
    check(focus.ok, `${id}: ${selector} focused control visible and unobscured ${JSON.stringify(focus)}`);
    // A keyboard reader reaches Defer and Issue page by opening More comic actions from its summary.
    if (selector === '#hero-more-actions > summary'
      && await page.$eval(selector, (node) => document.activeElement === node && !node.parentElement.open)) {
      await page.keyboard.press('Enter');
      check(await page.$eval('#hero-more-actions', (node) => node.open), `${id}: Enter opens More comic actions`);
    }
  }
  if (await page.$eval('#hero-more-actions', (node) => node.open)) await click(page, '#hero-more-actions > summary');
}

async function readingReplaceState(page, state) {
  await page.evaluate((key, value) => localStorage.setItem(key, JSON.stringify(value)), KEY, state);
  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForSelector('#view-read:not([hidden])');
}

async function readingSemantics(page) {
  const nextIssue = readingOrder.items[READING_ISSUE_POSITION];
  const followingIssue = readingOrder.items[READING_ISSUE_POSITION + 1];
  const saved = await page.evaluate((key) => localStorage.getItem(key), KEY);
  check(await page.$eval('#order-desc', (node) => !node.open
    && node.querySelector('summary').textContent === 'About this list'), 'M01: About this list starts closed');
  await click(page, '#order-desc > summary');
  check(await page.$eval('#order-desc', (node) => node.open), 'M01: About expands normally');
  await click(page, '#order-desc > summary');
  await click(page, '#android-list-options');
  await backDialog(page);
  check(await page.$eval('#android-list-options', (node) => document.activeElement === node),
    'M01: list-sheet Back restores focus');
  await page.focus('#hero-title-link');
  await click(page, '#hero-title-link');
  await page.waitForFunction((title) => document.querySelector('#view-issue')?.hidden === false
    && document.querySelector('#issue-focus-h')?.textContent === title, {}, readingIssue.title);
  await page.goBack();
  await page.waitForFunction(() => document.querySelector('#view-read')?.hidden === false
    && document.activeElement?.id === 'hero-title-link');
  await click(page, '#btn-hero-read');
  check(await page.evaluate((key, before) => localStorage.getItem(key) === before
    && window.__readingTest.opens.length === 1 && window.__readingTest.requests.length === 0, KEY, saved),
  'M01: inspect/disclosure/inert Read preserve state and do not fetch or launch a real reader');
  await click(page, '#btn-hero-done');
  await page.waitForFunction((title) => document.querySelector('#hero-title')?.textContent === title, {}, nextIssue.title);
  check(await page.evaluate((key, issueId) => {
    const state = JSON.parse(localStorage.getItem(key));
    return Object.keys(state.read).length === 4 && Object.hasOwn(state.read, issueId);
  }, KEY, readingIssue.issueId), 'M01: Done marks exactly the current issue');
  await click(page, '#hero-more-actions > summary');
  await click(page, '#btn-hero-defer');
  await page.waitForFunction((title) => document.querySelector('#hero-title')?.textContent === title, {}, followingIssue.title);
  check(await page.evaluate((key, list, issueId) => {
    const state = JSON.parse(localStorage.getItem(key));
    return Object.keys(state.read).length === 4 && state.lists[list].deferredIssueIds.includes(issueId)
      && !Object.hasOwn(state.read, issueId);
  }, KEY, READING_LIST, nextIssue.issueId), 'M01: Defer changes queue without marking read');

  for (const kind of ['completed', 'all-deferred', 'empty', 'manual']) {
    let state = readingState();
    if (kind === 'completed') for (const item of readingOrder.items) state = markRead(state, item.issueId, true, 1767225600000);
    if (kind === 'all-deferred') for (const item of readingOrder.items.slice(3)) state = setDeferred(state, READING_LIST, item.issueId);
    if (kind === 'empty' || kind === 'manual') {
      state = createList(createEmptyState(), { id: READING_LIST, name: `Reading ${kind}` });
      if (kind === 'manual') state = addIssuesToList(state, READING_LIST, [{
        issueId: -620, title: 'Manual issue without a digital reference', number: '1', source: 'manual',
      }]).state;
    }
    await readingReplaceState(page, state);
    const selector = kind === 'completed' ? '#list-wrap-up' : kind === 'all-deferred' ? '#all-deferred'
      : kind === 'empty' ? '#reading-empty' : '#hero';
    await page.waitForSelector(selector, { visible: true });
    // #1817: since #1601 a titled hand-entered comic keeps Read, which opens the general Marvel
    // Comics website rather than claiming a reader identity, so only the other three lose it.
    check(await page.$eval('#btn-hero-read', (node, expected) => (node.getClientRects().length > 0
      && !node.disabled) === expected, kind === 'manual'),
    kind === 'manual' ? 'M01 manual: Read still offers the website fallback' : `M01 ${kind}: no effective Read control`);
    check(await page.$eval('#hero', (node, expected) => node.hidden === expected, kind !== 'manual'),
      `M01 ${kind}: intended hero visibility`);
    if (kind === 'manual') {
      // Defer is reached through More comic actions, so it is opened before reachability is measured.
      // The title link replaced About this comic as the way into the comic's details.
      await click(page, '#hero-more-actions > summary');
      check(await page.$eval('#hero-title-link', (node) => node.checkVisibility() && !!node.getAttribute('href')),
        'M01 manual: the title still opens the comic details');
      for (const control of ['done', 'defer']) check(await page.$eval(`#btn-hero-${control}`,
        (node) => node.checkVisibility()), `M01 manual: ${control} remains reachable`);
    }
    const before = await page.evaluate((key) => localStorage.getItem(key), KEY);
    await route(page, 'read');
    check(await page.evaluate((key) => localStorage.getItem(key), KEY) === before, `M01 ${kind}: render preserves saved state`);
  }
  for (const [mu, override, label] of [
    [null, null, 'No recorded Unlimited date'], ['2999-01-01', null, 'Unlimited date: 2999-01-01 (future)'],
    ['2014-02-27', null, 'Unlimited date: 2014-02-27 (passed)'], [null, 'available', 'You marked it available in Unlimited'],
    [null, 'unavailable', 'You marked it unavailable in Unlimited'],
  ]) {
    let state = readingState();
    state.issues[readingIssue.issueId].mu = mu;
    if (override) state = setOverride(state, readingIssue.issueId, override);
    await readingReplaceState(page, state);
    // The owner retired the Marvel Unlimited record on 2026-12-07, so no saved date or override shows.
    await page.evaluate((id) => { location.hash = `#/issue/${id}`; }, readingIssue.issueId);
    await page.waitForSelector('#view-issue:not([hidden]) #issue-focus-card:not([hidden])');
    check(await page.$eval('#issue-focus-facts', (node) => !node.textContent.includes('Unlimited')),
      `M01 ${label}: Comic details show no Marvel Unlimited record`);
    check(await page.$eval('#issue-focus-card', (node) => node.scrollWidth <= node.clientWidth
      && document.documentElement.scrollWidth <= innerWidth), `M01 ${label}: Comic details fit`);
    await route(page, 'read');
    check(await page.$eval('#hero-facts', (node) => !node.textContent.includes('Unlimited')),
      `M01 ${label}: the reading card shows no Marvel Unlimited record`);
  }
}

async function readingCompositionCheck(page, profile) {
  await route(page, 'read');
  await page.waitForFunction((expected) => document.querySelector('#hero-title')?.textContent === expected,
    {}, readingState(profile).issues[profile.nearEnd ? nearEndOrder.items[18].issueId : readingIssue.issueId].title);
  const before = await page.evaluate((key) => localStorage.getItem(key), KEY);
  if (profile.nearEnd) {
    await page.waitForFunction(() => !document.querySelector('#list-similar-hint').hidden
      && document.querySelector('#list-similar-hint button'));
    const inspect = () => page.evaluate(() => {
      const hint = document.querySelector('#list-similar-hint');
      const hero = document.querySelector('#hero');
      const navigation = document.querySelector('.rail-header');
      const ceiling = navigation?.getBoundingClientRect().top ?? innerHeight;
      return {
        belowCard: hint.getBoundingClientRect().top >= hero.getBoundingClientRect().bottom,
        moved: hint.parentElement.id === 'reading-overview',
        aboveCard: hint.getBoundingClientRect().bottom <= hero.getBoundingClientRect().top,
        count: document.querySelectorAll('#list-similar-hint').length,
        controls: ['#btn-hero-read', '#btn-hero-done'].map((selector) => {
          const node = document.querySelector(selector);
          const rect = node.getBoundingClientRect();
          const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
          return { selector, top: rect.top, bottom: rect.bottom, ceiling,
            visible: node.checkVisibility() && rect.top >= 0 && rect.bottom <= ceiling
              && rect.left >= 0 && rect.right <= innerWidth && (hit === node || node.contains(hit)) };
        }),
      };
    });
    await page.evaluate(() => window.scrollTo(0, 0));
    const opened = await inspect();
    check(opened.moved && opened.belowCard, `${profile.id}: near-end hint follows the comic in the phone overview`);
    for (const control of opened.controls) {
      check(control.visible, `${profile.id}: ${control.selector} fully visible on opening ${JSON.stringify(control)}`);
    }
    await screenshot(page, profile.id, 'near-end-opening');
    if (!opened.moved) return;
    for (const width of [701, 700, profile.width]) {
      await page.setViewport({ width, height: profile.height });
      await page.waitForFunction((phone) => (document.querySelector('#list-similar-hint').parentElement.id
        === 'reading-overview') === phone, {}, width <= 700);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const resized = await inspect();
      check(width <= 700 ? resized.moved && resized.belowCard : resized.aboveCard,
        `${profile.id}: near-end hint follows the 700px placement boundary at ${width}px`);
      check(resized.count === 1, `${profile.id}: resizing retains exactly one near-end hint`);
    }
    check(await page.evaluate((key) => localStorage.getItem(key), KEY) === before,
      `${profile.id}: near-end placement preserves saved progress`);
    console.log(`NEAR END ${profile.id}: ${JSON.stringify(opened)}`);
    return;
  }
  if (profile.id === 'M05') {
    await page.focus('#hero-title-link');
    await click(page, '#hero-title-link');
    await page.waitForFunction((title) => document.querySelector('#view-issue')?.hidden === false
      && document.querySelector('#issue-focus-h')?.textContent === title, {}, readingIssue.title);
    // #1789 removed story summary loading, so neither screen offers a control to fetch one.
    const loaderAbsent = await page.evaluate(() => !document.getElementById('btn-issue-synopsis')
      && !document.getElementById('btn-synopsis') && document.querySelector('#issue-focus-desc').hidden);
    assert.ok(loaderAbsent, 'M05: the comic screen offers no story summary loader and shows no summary text');
    assert.deepEqual(await page.evaluate(() => window.__readingTest.requests), [],
      'M05: opening the comic screen makes no issue request');
    await page.goBack();
    await page.waitForFunction(() => document.querySelector('#view-read')?.hidden === false
      && document.activeElement?.id === 'hero-title-link');
    assert.ok(await page.$eval('#hero-desc', (node) => node.hidden && !node.textContent),
      'M05: the reading card shows no story summary text');
  }
  if (readingFactsAx) {
    const state = readingState(profile);
    const presentation = issuePresentation(state.issues[readingIssue.issueId]);
    const facts = presentation.facts.filter(({ key }) => key === 'Pages' || key === 'Released');
    await readingAccessibility(page, { ...presentation, facts, issue: state.issues[readingIssue.issueId].title }, profile.id);
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), KEY), before,
      `${profile.id}: factual AX confirmation preserves saved state`);
    console.log(`FACTS AX ${profile.id}: ${facts.length} exact source/rendered/AX label-value pairs confirmed`);
    return;
  }
  const result = await readingEvidence(page, profile);
  if (readingCase === 'M01') {
    await linkedReadingOptions(page, { check: (name, ok, detail) => check(ok, `M01: ${name} ${detail ?? ''}`) },
      { listId: READING_LIST, sourceIssueId: readingIssue.issueId });
    const manualState = createList(createEmptyState(), { id: 'manual-links', name: 'Manual links fixture' });
    await page.evaluate((state, key) => localStorage.setItem(key, JSON.stringify(state)), manualState, KEY);
    await page.goto(origin, { waitUntil: 'networkidle0' });
    await route(page, 'add-manual');
    await manualLinkFeedback(page, { check: (name, ok, detail) => check(ok, `M01: ${name} ${detail ?? ''}`) }, {
      addByHand: async (target, title, url) => {
        await target.evaluate((name, address) => {
          document.querySelector('#manual-report').replaceChildren();
          document.querySelector('#manual-title').value = name;
          document.querySelector('#manual-url').value = address;
          document.querySelector('#form-manual').requestSubmit();
        }, title, url);
        await target.waitForFunction(() => (document.querySelector('#manual-report')?.textContent ?? '').trim().length > 0);
      },
      manualReport: (target) => target.$eval('#manual-report', (node) => node.textContent.replace(/\s+/g, ' ').trim()),
      readState: (target) => target.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY),
    });
    return;
  }
  if (!profile.desktop) await readingAccessibility(page, result, profile.id);
  if (profile.id === 'M05') {
    check(await page.evaluate(() => !document.querySelector('#btn-hero-description')), 'M05: #1061 no reveal control');
  }
  check(await page.evaluate((key) => localStorage.getItem(key), KEY) === before,
    `${profile.id}: layout, focus and the loaded summary preserve stored progress`);
  if (profile.id === 'M01') {
    await route(page, 'data');
    await click(page, '#opt-covers');
    await route(page, 'read');
    await page.waitForFunction(() => document.querySelector('#hero-img')?.naturalWidth > 0);
    await readingEvidence(page, profile, 'M02');
    await route(page, 'data');
    await click(page, '#opt-covers');
    await route(page, 'read');
    await readingSemantics(page);
  }
}

const alignmentProfiles = [
  { id: 'A01', width: 320, height: 740, theme: 'light' },
  { id: 'A02', width: 360, height: 800, theme: 'dark', populated: true },
  { id: 'A03', width: 412, height: 915, theme: 'light' },
  { id: 'A04', width: 360, height: 800, theme: 'light', textScale: 1.5, populated: true },
  { id: 'A05', width: 320, height: 740, theme: 'dark', textScale: 2 },
  { id: 'A06', width: 800, height: 360, theme: 'light', populated: true },
  { id: 'A07', width: 1280, height: 900, theme: 'light', populated: true },
  { id: 'A08', width: 1280, height: 900, theme: 'light', populated: true, desktop: true },
];

async function alignmentFixtures(page, profile) {
  await categoryFixtures(page);
  await page.evaluateOnNewDocument((state, key, educationKey, educationValue, theme) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state));
    localStorage.setItem(educationKey, educationValue);
    localStorage.setItem('mrt.settings', JSON.stringify({ covers: false, theme }));
  }, profile.populated ? readingState() : createEmptyState(), KEY,
  SAVE_EDUCATION_KEY, SAVE_EDUCATION_STATE.COMPLETE, profile.theme);
}

async function alignmentGeometry(page, selectors) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo(0, 0);
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    // Two frames sampled different intermediate widths in the rail's 150ms grid transition.
    await Promise.all(document.querySelector('#shell').getAnimations()
      .filter((animation) => animation.playState === 'running' && Number.isFinite(animation.effect.getComputedTiming().endTime))
      .map((animation) => animation.finished));
  });
  return page.evaluate((selectors) => {
    const box = (node) => {
      const { left, right, top, bottom, width, height } = node.getBoundingClientRect();
      return { left, right, top, bottom, width, height };
    };
    const nodes = selectors.map((selector) => {
      const matches = document.querySelectorAll(selector);
      if (matches.length !== 1) throw new Error(`${selector}: expected exactly one element, got ${matches.length}`);
      const node = matches[0], bounds = box(node), style = getComputedStyle(node);
      if (!bounds.width || !bounds.height || node.closest('[hidden]')) throw new Error(`${selector}: no visible geometry`);
      const content = {
        left: bounds.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft),
        right: bounds.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight),
      };
      const words = [], clipped = [], broken = [];
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      const textTarget = node.matches('#hero-title, #hero-by, #hero-facts, .rail-hint, label, .sub');
      while (textTarget && walker.nextNode()) {
        const text = walker.currentNode;
        if (!text.parentElement.getClientRects().length || text.parentElement.closest('[hidden], .visually-hidden')) continue;
        for (const match of text.textContent.matchAll(/[A-Za-z]+/g)) {
          const range = document.createRange();
          range.setStart(text, match.index);
          range.setEnd(text, match.index + match[0].length);
          const rects = [...range.getClientRects()].filter((rect) => rect.width && rect.height);
          if (!rects.length) continue;
          words.push(match[0]);
          // A rotated logo has sloping word boxes, so compare the word's single range, not letter baselines.
          if (rects.length > 1) broken.push(match[0]);
          const viewport = window.visualViewport;
          for (const rect of rects) {
            if (rect.left < viewport.offsetLeft - 1 || rect.right > viewport.offsetLeft + viewport.width + 1) clipped.push(match[0]);
            for (let ancestor = text.parentElement; ancestor; ancestor = ancestor.parentElement) {
              const css = getComputedStyle(ancestor), edge = box(ancestor);
              if (/(hidden|clip)/.test(css.overflowX) && (rect.left < edge.left - 1 || rect.right > edge.right + 1)) clipped.push(match[0]);
              if (/(hidden|clip)/.test(css.overflowY) && (rect.top < edge.top - 1 || rect.bottom > edge.bottom + 1)) clipped.push(match[0]);
            }
          }
        }
      }
      return { selector, box: bounds, content, text: node.textContent.trim(), words: words.length,
        clipped, broken, font: style.fontSize, family: style.fontFamily, weight: style.fontWeight,
        transform: style.transform, align: style.textAlign, display: style.display,
        name: node.getAttribute('aria-label'), current: node.getAttribute('aria-current') };
    });
    const viewport = window.visualViewport;
    return {
      nodes, rootWidth: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth,
      inner: { width: innerWidth, height: innerHeight },
      visual: { width: viewport.width, height: viewport.height, scale: viewport.scale, left: viewport.offsetLeft },
      android: !!document.querySelector('link[href="./android/mobile.css"]'),
      active: document.activeElement.id, body: getComputedStyle(document.body).fontSize,
    };
  }, selectors);
}

async function alignmentCheck(page, profile) {
  const { id } = profile;
  const snapshots = {};
  const baseline = alignmentBaseline ? null
    : JSON.parse(await readFile(join(process.env.MRT_ALIGNMENT_BASELINE, `${id}.json`), 'utf8'));
  const record = async (name, selectors) => {
    const value = await alignmentGeometry(page, selectors);
    snapshots[name] = value;
    const absoluteFit = ['home', 'reading', 'sheet', 'spotlights'].includes(name);
    check(value.rootWidth === profile.width && Math.abs(value.visual.width - profile.width) <= 1
      && Math.abs(value.visual.scale - 1) < 0.001 && (!absoluteFit || value.scrollWidth <= value.rootWidth + 1),
    `${id} ${name}: actual root/visual viewport bounds ${JSON.stringify({ root: value.rootWidth, visual: value.visual, scroll: value.scrollWidth, inner: value.inner })}`);
    check(value.android === !profile.desktop, `${id} ${name}: actual platform entry`);
    if (baseline) {
      for (const key of ['rootWidth', 'scrollWidth', 'inner', 'visual', 'active', 'body']) {
        assert.deepEqual(value[key], baseline.snapshots[name][key], `${id} ${name}: exact baseline ${key}`);
      }
    }
    for (const node of value.nodes) {
      if (absoluteFit) check(node.clipped.length === 0, `${id} ${name} ${node.selector}: no clipped words ${node.clipped}`);
      if (baseline) {
        const previous = baseline.snapshots[name].nodes.find((entry) => entry.selector === node.selector);
        assert.ok(previous, `${id}: baseline node ${name} ${node.selector}`);
        assert.deepEqual(node.clipped, previous.clipped, `${id} ${name}: existing clipping unchanged`);
        for (const key of ['text', 'font', 'family', 'weight', 'transform', 'align', 'display', 'name', 'current']) {
          check(node[key] === previous[key], `${id} ${name} ${node.selector}: unchanged ${key}`);
        }
        const moving = name === 'home' && ['.home-lockup', '#home-h'].includes(node.selector)
          && profile.width <= 880 && !profile.desktop;
        for (const key of moving ? ['top', 'bottom', 'width', 'height'] : Object.keys(node.box)) {
          check(Math.abs(node.box[key] - previous.box[key]) <= (name === 'about' ? 0 : 1), `${id} ${name} ${node.selector}: unchanged ${key}`);
        }
      }
    }
    return value;
  };
  await route(page, 'home');
  await page.waitForSelector('#home-primary-paths:not([hidden])');
  await page.waitForFunction((populated) => document.querySelector('#home-continue').hidden === !populated, {}, !!profile.populated);
  check(await page.$eval('#view-home', (node) => !node.hidden), `${id}: actual Home route`);
  if (profile.populated) {
    check(await page.$eval('#chero-count', (node, total) => node.textContent === `3 of ${total} comics read`,
      readingOrder.items.length),
    `${id}: populated reading fixture on Home`);
  } else {
    check(await page.$eval('#home-primary-paths [data-category="timeline"]', (node) => !!node.getClientRects().length), `${id}: current fresh Home recommendation`);
    check(await page.$('#reader-closure-notice') === null,
      `${id}: Home without Continue reading carries no reading link notice`);
  }
  const home = await record('home', ['#view-home > .head', '.home-lockup', '#home-h',
    profile.theme === 'dark' ? '.home-wordmark--dark' : '.home-wordmark--light',
    '#home-categories', '.brand[data-view="home"]']);
  const [head, lockup, logo] = home.nodes;
  const gutters = { left: lockup.box.left - head.content.left, right: head.content.right - lockup.box.right };
  const centerError = Math.abs((lockup.box.left + lockup.box.right - head.content.left - head.content.right) / 2);
  check(logo.text === 'Recap Page' && await page.$('.home-action') === null,
    `${id}: exact Home heading copy for the platform`);
  await homeWordmarkCheck(page, id, profile);
  check(home.body === `${(profile.desktop ? 14 : 16) * (profile.textScale || 1)}px`, `${id}: retained body scale`);
  check(Math.abs(parseFloat(logo.font) - profile.logoBase * (profile.textScale || 1)) < 0.1,
    `${id}: effective logo font grows with text stress`);
  if (!alignmentBaseline) check(centerError <= 1 && Math.abs(gutters.left - gutters.right) <= 2,
    `${id}: Home group centered in usable content (${JSON.stringify(gutters)})`);
  if (!alignmentMutation && process.env.MRT_ANDROID_SCREENSHOTS) {
    const image = join(process.env.MRT_ANDROID_SCREENSHOTS, `${id}-home.png`);
    if (existsSync(image)) console.log(`Retained existing Home image without overwriting: ${image}`);
    else await screenshot(page, id, 'home');
  }
  if (['A01', 'A06', 'A07', 'A08'].includes(id)) {
    await click(page, '#btn-rail-toggle');
    await record('navigation', ['.rail-header', '#btn-rail-toggle', '.brand[data-view="home"]']);
    await click(page, '#btn-rail-toggle');
    await page.focus('.brand[data-view="home"]');
    check(await page.$eval('.brand[data-view="home"]', (node) => node === document.activeElement),
      `${id}: Home navigation remains focusable`);
  }
  if (['A02', 'A06', 'A08'].includes(id)) {
    await route(page, 'read');
    await page.waitForFunction((title) => document.querySelector('#hero-title').textContent === title,
      {}, readingIssue.title);
    const reading = await record('reading', ['#hero', '#hero-title', '#hero-by', '#hero-facts', '#btn-hero-read']);
    check(reading.nodes.slice(1, 4).every((node) => ['start', 'left'].includes(node.align)), `${id}: reading copy stays start-aligned`);
    if (id === 'A02') {
      const button = reading.nodes.at(-1).box;
      check(button.top >= 0 && button.bottom <= profile.height && button.left >= 0 && button.right <= profile.width,
        `${id}: full Read within default viewport (${button.bottom})`);
      check(await page.$eval('#btn-hero-read', (node) => {
        const rect = node.getBoundingClientRect();
        return node.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
      }), `${id}: primary Read not occluded`);
      if (!alignmentBaseline) await screenshot(page, id, 'reading');
    }
  }
  if (id === 'A03') {
    await page.evaluate((key, state) => {
      localStorage.setItem(key, JSON.stringify(state));
      location.hash = '#/read';
    }, KEY, readingState());
    await page.reload({ waitUntil: 'networkidle0' });
    await page.waitForSelector('#view-read:not([hidden])');
    await page.waitForSelector('#android-list-options', { visible: true });
    await page.focus('#android-list-options');
    await click(page, '#android-list-options');
    const panel = await record('sheet', ['#android-list-sheet', '#android-list-sheet .android-sheet-header', '#android-list-sheet .list-tools']);
    check(Math.abs(panel.nodes[0].box.left + panel.nodes[0].box.right - profile.width) <= 2, `${id}: centered list sheet`);
    if (!alignmentBaseline && !alignmentMutation) await screenshot(page, id, 'sheet');
    await backDialog(page);
    check(await page.$eval('#android-list-options', (node) => node === document.activeElement), `${id}: Back returns sheet focus`);
    await page.evaluate((key, state) => {
      localStorage.setItem(key, JSON.stringify(state));
      location.hash = '#/library';
    }, KEY, createEmptyState());
    await page.reload({ waitUntil: 'networkidle0' });
    await page.waitForSelector('#view-library:not([hidden])');
    await record('empty', ['#view-library']);
  }
  if (['A04', 'A08'].includes(id)) {
    await route(page, 'add-manual');
    const form = await record('form', ['#sec-manual > .rail-hint', 'label[for="manual-title"]', '#manual-title']);
    check(form.nodes.every((node) => ['start', 'left'].includes(node.align)), `${id}: form prose/labels/input start-aligned`);
    if (id === 'A04' && !alignmentBaseline) await screenshot(page, id, 'form');
    await route(page, 'data');
    await record('settings', ['#view-data > .head .sub', '#opt-theme']);
    await route(page, 'about');
    await record('about', ['#view-about .head']);
  }
  if (id === 'A05') {
    await route(page, 'spotlights');
    await page.waitForSelector('#android-spotlight-options', { visible: true });
    await page.focus('#android-spotlight-options');
    await click(page, '#android-spotlight-options');
    const panel = await record('spotlights', ['#android-spotlight-sheet', '#android-spotlight-sheet .android-sheet-header']);
    check(Math.abs(panel.nodes[0].box.left + panel.nodes[0].box.right - profile.width) <= 2, `${id}: centered spotlight sheet`);
    if (!alignmentBaseline) await screenshot(page, id, 'spotlights');
    await backDialog(page);
    check(await page.$eval('#android-spotlight-options', (node) => node === document.activeElement), `${id}: spotlight focus restored`);
  }
  const evidence = { profile, centerError, gutters, snapshots,
    sourceRevision: JSON.parse(await readFile(join(ANDROID_ASSET_DIR, 'build-info.json'), 'utf8')).sourceRevision,
    mobileCssSha256: createHash('sha256').update(await readFile('packaging/android/web/mobile.css')).digest('hex') };
  await mkdir(process.env.MRT_ALIGNMENT_OUTPUT, { recursive: true });
  await writeFile(join(process.env.MRT_ALIGNMENT_OUTPUT, `${id}.json`), `${JSON.stringify(evidence, null, 2)}\n`, { flag: 'wx' });
  console.log(`ALIGNMENT ${id}: center error ${centerError}; gutters ${JSON.stringify(gutters)}; ${Object.keys(snapshots).length} states`);
}

async function homeWordmark(page) {
  return page.evaluate(() => {
    const view = document.querySelector('#view-home');
    const heading = document.querySelector('#home-h');
    const head = view.querySelector(':scope > .head');
    const rect = (node) => {
      const { left, right, top, bottom } = node.getBoundingClientRect();
      return { left, right, top, bottom };
    };
    const box = rect(heading);
    const headBox = head.getBoundingClientRect();
    const headStyle = getComputedStyle(head);
    const center = (headBox.left + parseFloat(headStyle.paddingLeft)
      + headBox.right - parseFloat(headStyle.paddingRight)) / 2;
    const artwork = [...heading.querySelectorAll('.home-wordmark')].find((node) => node.checkVisibility());
    const fallback = heading.querySelector('.home-brand-text');
    const toggle = document.querySelector('#home-updates-toggle');
    const toggleText = document.createRange();
    toggleText.selectNodeContents(toggle);
    const toggleRects = [...toggleText.getClientRects()].filter((line) => line.width && line.height);
    const nearby = [...view.querySelectorAll('#home-updates-toggle, :scope > :not(.head)')]
      .filter((node) => node.checkVisibility());
    return {
      headings: [...view.querySelectorAll('h1')].filter((node) => node.checkVisibility()).map((node) => node.id),
      labelledBy: view.getAttribute('aria-labelledby'),
      text: heading.textContent,
      tagline: !!document.querySelector('.home-action'),
      imageLoaded: artwork.complete && artwork.naturalWidth > 0,
      imageShown: getComputedStyle(artwork).display !== 'none',
      visibleImages: [...heading.querySelectorAll('.home-wordmark')].filter((node) => node.checkVisibility()).length,
      fallbackShown: getComputedStyle(fallback).position === 'static',
      image: rect(artwork), fallbackColor: getComputedStyle(fallback).color,
      toggleLines: Math.max(...toggleRects.map((line) => line.top)) < Math.min(...toggleRects.map((line) => line.bottom)) ? 1 : 2, toggleRects: toggleRects.map((line) => line.toJSON()),
      box, top: box.top - view.getBoundingClientRect().top, offCenter: Math.abs((box.left + box.right) / 2 - center),
      offStart: Math.abs(box.left - headBox.left - parseFloat(headStyle.paddingLeft)),
      leftAligned: matchMedia('(min-width: 721px)').matches,
      shortLandscape: matchMedia('(max-width: 880px) and (max-height: 500px)').matches,
      screen: document.documentElement.clientWidth, grid: headStyle.gridTemplateColumns, headWidth: headBox.width, toggle: rect(toggle),
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      overlapping: nearby.filter((node) => {
        const other = rect(node);
        return box.left < other.right && other.left < box.right && box.top < other.bottom && other.top < box.bottom;
      }).map((node) => node.id || node.className),
    };
  });
}

async function homeWordmarkCheck(page, label, viewport) {
  await page.waitForSelector('#view-home:not([hidden])');
  const shown = await homeWordmark(page);
  // From 721px the wordmark starts at the content's left edge (owner, 2026-12-28), as home-continue
  // expects; narrower, and in the landscape phone's single row, where the overlay sets it between the
  // menu and What's new, it is centered. The desktop entry loads no overlay, so it has no single row.
  const leftAligned = shown.leftAligned && (viewport.desktop || !shown.shortLandscape);
  const misses = [
    JSON.stringify(shown.headings) !== '["home-h"]' && `page headings ${JSON.stringify(shown.headings)}`,
    shown.labelledBy !== 'home-h' && `Home named by ${shown.labelledBy}`,
    shown.text !== 'Recap Page' && `text ${JSON.stringify(shown.text)}`,
    shown.tagline && 'tagline retained',
    (!shown.imageLoaded || !shown.imageShown || shown.visibleImages !== 1 || shown.fallbackShown) && 'artwork missing, duplicated or fallback exposed',
    shown.toggleLines !== 1 && `What's new has ${shown.toggleLines} lines ${JSON.stringify(shown)}`,
    (shown.box.left < 0 || shown.box.right > shown.screen || shown.overflow) && 'outside the screen',
    leftAligned ? shown.offStart > 1 && `${shown.offStart.toFixed(1)}px from the content's left edge`
      : shown.offCenter > 1 && `${shown.offCenter.toFixed(1)}px off center`,
    Math.abs((shown.image.left + shown.image.right - shown.box.left - shown.box.right) / 2) > 1 && 'artwork off center inside heading',
    shown.overlapping.length && `overlaps ${shown.overlapping.join(', ')}`,
  ].filter(Boolean);
  check(!misses.length, `${label}: Home opens with ${leftAligned ? 'left-aligned' : 'centered'} artwork, its heading name and one-line What's new (${misses.join('; ')})`);
  await screenshot(page, label, 'home-wordmark');
  if (viewport.forced) {
    const cdp = await page.createCDPSession();
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
    const forced = await page.$eval('#home-h', (node) => {
      const probe = document.createElement('span');
      probe.style.color = 'CanvasText';
      document.body.append(probe);
      const system = getComputedStyle(probe).color;
      probe.remove();
      const style = getComputedStyle(node);
      return { active: matchMedia('(forced-colors: active)').matches, color: style.color, system,
        imageHidden: [...node.querySelectorAll('.home-wordmark')].every((image) => getComputedStyle(image).display === 'none'),
        textShown: getComputedStyle(node.querySelector('.home-brand-text')).position === 'static' };
    });
    await screenshot(page, label, 'home-wordmark-forced');
    await cdp.send('Emulation.setEmulatedMedia', { features: [] });
    await cdp.detach();
    check(forced.active && forced.color === forced.system && forced.imageHidden && forced.textShown,
      `${label}: forced colors replace the artwork with CanvasText ${JSON.stringify(forced)}`);
  }
  console.log(`WORDMARK ${label}: ${JSON.stringify(shown.image)}`);
}

// #831: at 200% text the five-item bar cut its labels to "Ho", "Libr" and "Bro". Each visible label is one
// whole line inside its destination, in one row of four or, when one row cannot hold them, two rows of two,
// and the bar reads Home, Library, Search and More with the side menu's glyphs. #909: More shows its label
// as the other three do, which on Android it had not since 7a3a9cdd. 320, 360 and 412px are measured at
// 100% and 200% text.
async function barLabelsCheck(page, label, viewport) {
  const tokens = ['--t-caption', '--t-body', '--t-body-lg', '--t-subtitle', '--t-title', '--t-title-lg'];
  const own = viewport.textScale || 1;
  const rescale = (from, to) => page.evaluate((names, a, b) => {
    const root = document.documentElement;
    for (const name of names) {
      const value = parseFloat(getComputedStyle(root).getPropertyValue(name));
      root.style.setProperty(name, `${(value / a) * b}px`);
    }
  }, tokens, from, to);
  const settled = () => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() =>
    requestAnimationFrame(() => requestAnimationFrame(resolve)))));
  let current = own;
  for (const scale of [320, 360, 412].includes(viewport.width) ? [1, 2] : [own]) {
    if (scale !== current) await rescale(current, scale);
    current = scale;
    await settled();
    const fit = await page.evaluate(() => {
      const header = document.querySelector('.rail-header');
      const bar = header.getBoundingClientRect();
      const items = [...header.querySelectorAll(':scope > :is(.brand, .mobile-link, .rail-toggle)')]
        .filter((node) => node.getClientRects().length)
        .map((item) => {
          const span = [...item.querySelectorAll(':scope > span')].find((node) => node.getClientRects().length) ?? null;
          const box = item.getBoundingClientRect();
          const result = {
            name: item.getAttribute('aria-label') || item.innerText.trim(),
            glyph: item.querySelector('use')?.getAttribute('href')?.split('#')[1] ?? (item.querySelector('img.mark') ? 'mark' : null),
            text: span?.textContent.trim() ?? null,
            onBar: box.left >= bar.left - 0.5 && box.right <= bar.right + 0.5,
            top: Math.round(box.top), left: Math.round(box.left), w: Math.round(box.width), h: Math.round(box.height),
          };
          if (span) {
            const range = document.createRange();
            range.selectNodeContents(span);
            const text = span.getBoundingClientRect();
            result.lines = [...range.getClientRects()].filter((rect) => rect.width && rect.height).length;
            result.inside = text.left >= box.left - 0.5 && text.right <= box.right + 0.5
              && text.top >= box.top - 0.5 && text.bottom <= box.bottom + 0.5;
          }
          return result;
        });
      // A row is the items whose tops lie within 20px: More is a different height from its neighbours.
      const rows = [];
      for (const item of [...items].sort((a, b) => a.top - b.top)) {
        const row = rows.find((entry) => Math.abs(entry.top - item.top) < 20);
        if (row) row.items.push(item);
        else rows.push({ top: item.top, items: [item] });
      }
      return {
        rows: rows.length,
        cardsPerRow: rows.map((row) => row.items.length),
        twoRows: header.classList.contains('bar-two-rows'),
        height: Math.round(bar.height),
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
        items: rows.flatMap((row) => row.items.sort((a, b) => a.left - b.left)),
      };
    });
    check(JSON.stringify(fit.items.map(({ name }) => name)) === JSON.stringify(['Home', 'Library', 'Search', 'More'])
      && JSON.stringify(fit.items.map(({ glyph }) => glyph)) === JSON.stringify(['mark', 'books', 'search', 'menu'])
      && fit.items.every((item) => item.onBar && item.w >= 44 && item.h >= 44
        && item.text === item.name && item.lines === 1 && item.inside)
      && fit.rows === (fit.twoRows ? 2 : 1) && new Set(fit.cardsPerRow).size === 1
      && (scale === 2 || !fit.twoRows) && !fit.overflow,
    `${label} at ${scale * 100}% text: the bar reads Home, Library, Search and More, each label one whole line, in ${fit.rows} ${fit.rows === 1 ? 'row' : 'rows'} ${JSON.stringify(fit)}`);
    console.log(`CHECKED ${label} at ${scale * 100}% text: bar in ${fit.rows} ${fit.rows === 1 ? 'row' : 'rows'}, ${fit.height}px tall, items ${fit.items.map((item) => `${item.text ?? `${item.name} glyph`} ${item.w}px`).join(', ')}`);
    if (scale !== own) await screenshot(page, label, `bar-${scale * 100}`);
  }
  if (current !== own) {
    await rescale(current, own);
    await settled();
  }
}

async function phoneHeaderCheck(page, label, viewport) {
  const narrow = viewport.width <= 880;
  const before = await page.evaluate(() => localStorage.getItem('mrt.state.v2'));
  if (narrow) {
    await barLabelsCheck(page, label, viewport);
    await page.focus('#btn-rail-toggle');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.querySelector('#sidebar-panel').hidden);
    check(await page.$eval('#btn-rail-toggle', (node) => node.getAttribute('aria-expanded') === 'true'),
      `${label}: icon-only navigation opens its panel`);
    // UX-09 (#836): More used to open its panel at the top of the page. It is a modal sheet standing on
    // the bar, over More, holding only what the bar does not show: Continue reading, Explore's sections and App.
    const sheet = await page.evaluate(() => {
      const box = (node) => node.getBoundingClientRect();
      const node = document.querySelector('#more-sheet');
      const bar = document.querySelector('.rail-header');
      const more = document.querySelector('#btn-rail-toggle');
      const links = [...node.querySelectorAll('a[href]')].filter((link) => link.getClientRects().length);
      const paint = (target) => getComputedStyle(target).backgroundColor;
      return {
        modal: node.matches(':modal'), focus: document.activeElement?.id,
        onBar: Math.abs(box(node).bottom - box(bar).top) <= 1,
        overMore: box(node).left <= box(more).left && box(node).right >= box(more).right,
        inside: box(node).top >= 0 && box(node).right <= document.documentElement.clientWidth + 1,
        listed: links.map((link) => link.dataset.view ?? 'read'),
        barViews: [...bar.querySelectorAll('a[data-view]')].map((link) => link.dataset.view),
        distinct: paint(more) !== paint(bar.querySelector('[aria-current="page"]') ?? bar),
      };
    });
    check(sheet.modal && sheet.focus === 'more-sheet-close' && sheet.onBar && sheet.overMore && sheet.inside
      && sheet.listed.includes('data') && sheet.listed.includes('about')
      && sheet.listed.every((view) => ['read', 'catalog', 'genres', 'spotlights', 'marvel-on-screen', 'marvel-ages', 'young-readers', 'universes', 'creators', 'data', 'about'].includes(view) && !sheet.barViews.includes(view))
      && sheet.distinct,
    `${label}: More opens a modal sheet on the bar over More, listing only what the bar does not ${JSON.stringify(sheet)}`);
    await screenshot(page, label, 'more-sheet');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.querySelector('#sidebar-panel').hidden);
    check(await page.$eval('#btn-rail-toggle', (node) => node.getAttribute('aria-expanded') === 'false'
      && document.activeElement === node), `${label}: Escape closes navigation and retains focus`);
    if (!viewport.desktop) {
      const hash = await page.evaluate(() => location.hash);
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.querySelector('#more-sheet').open);
      const replies = await page.evaluate(() => window.__androidTest.replies.length);
      await page.evaluate(() => window.__androidTest.back());
      await page.waitForFunction((count) => window.__androidTest.replies.length > count, {}, replies);
      check(await page.evaluate((before) => window.__androidTest.replies.at(-1).handled === true
        && !document.querySelector('#more-sheet').open && location.hash === before
        && document.querySelector('#btn-rail-toggle').getAttribute('aria-expanded') === 'false'
        && document.activeElement?.id === 'btn-rail-toggle', hash),
      `${label}: Android Back closes the sheet without navigating and returns focus to More`);
    }
  }
  await page.focus('.app-footer [data-view="about"]');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#view-about:not([hidden])');
  check(await page.$$eval('#view-about a', (links) => [
    'https://www.comicbookherald.com/',
    'https://comicbookreadingorders.com/',
    'https://github.com/emreparker/marvel-comics',
  ].every((href) => links.some((link) => link.href === href && link.checkVisibility()
    && link.target === '_blank' && link.rel === 'noopener noreferrer'))),
  `${label}: the compact footer opens About with every source credit visible`);
  await page.focus('.brand[data-view="home"]');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#view-home:not([hidden])');
  check(await page.$eval('#home-h', (node) => {
    const bounds = node.getBoundingClientRect();
    return document.activeElement === node && bounds.width > 1 && bounds.height > 1
      && getComputedStyle(node).outlineStyle !== 'none';
  }), `${label}: Home returns to a visible heading with keyboard focus`);
  check(await page.evaluate(() => localStorage.getItem('mrt.state.v2')) === before,
    `${label}: header navigation leaves saved reading data unchanged`);
  if (!viewport.desktop && narrow) {
    await page.setViewport({ width: 1280, height: 900, isMobile: true, hasTouch: true });
    await homeWordmarkCheck(page, `${label} widened`, { ...viewport, width: 1280, height: 900 });
    await page.setViewport({ width: viewport.width, height: viewport.height, isMobile: true, hasTouch: true });
    await homeWordmarkCheck(page, `${label} narrowed`, viewport);
  }
}

// UX-42 (#836): Enjoyed and Did not enjoy were icons named only by a tooltip, which a touch screen
// cannot show. Every profile here is a touch screen, so each must draw its name beside its icon, the
// wide one included. The list is completed to offer the choice and reopened once the save settles.
async function enjoymentLabels(page, label, narrow) {
  if (narrow) await click(page, '#android-list-options');
  await click(page, '#btn-complete-list');
  await page.waitForFunction(() => !document.querySelector('#btn-reopen-list').hidden
    && !document.querySelector('#btn-reopen-list').hasAttribute('aria-disabled')
    && document.querySelector('#list-enjoyment')?.checkVisibility());
  const buttons = await page.$$eval('#list-enjoyment button', (nodes) => nodes.map((button) => {
    const rect = button.getBoundingClientRect();
    return {
      name: button.getAttribute('aria-label'), text: button.innerText.trim(),
      icon: !!button.querySelector('svg')?.checkVisibility(),
      label: !!button.querySelector('.enjoyment-label')?.checkVisibility(),
      inside: rect.left >= 0 && rect.right <= document.documentElement.clientWidth + 1,
      w: Math.round(rect.width), h: Math.round(rect.height),
    };
  }));
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  check(buttons.length === 2 && buttons[0].name === 'Enjoyed' && buttons[1].name === 'Did not enjoy' && !overflow
    && buttons.every((button) => button.icon && button.label && button.text === button.name && button.inside
      && button.w >= 47.5 && button.h >= 47.5),
  `${label}: Enjoyed and Did not enjoy draw their names beside their icons, names unchanged ${JSON.stringify({ buttons, overflow })}`);
  await screenshot(page, label, 'enjoyment');
  await click(page, '#btn-reopen-list');
  await page.waitForFunction(() => document.querySelector('#btn-reopen-list').hidden
    && !document.querySelector('#btn-complete-list').hasAttribute('aria-disabled')
    && document.querySelector('#list-enjoyment').hidden);
}

async function holdMobileMediaCallbacks(page) {
  await page.evaluateOnNewDocument(() => {
    const match = window.matchMedia.bind(window);
    const control = {
      holding: false,
      queued: [],
      blur: false,
      release() {
        this.holding = false;
        const queued = this.queued.splice(0);
        for (const deliver of queued) deliver();
      },
    };
    window.__listMediaTest = control;
    window.matchMedia = (query) => {
      const media = match(query);
      if (query !== '(max-width: 880px)' || !new Error().stack.includes('mobile-ui.js')) return media;
      const add = media.addEventListener.bind(media);
      media.addEventListener = (type, listener, options) => {
        if (type !== 'change') return add(type, listener, options);
        return add(type, (event) => {
          if (control.holding) control.queued.push(() => listener.call(media, event));
          else listener.call(media, event);
        }, options);
      };
      return media;
    };
  });
}

async function focusedActionHiddenBeforeMediaCallback(page, label) {
  const wide = { width: 1280, height: 900, isMobile: true, hasTouch: true };
  const narrow = { width: 800, height: 360, isMobile: true, hasTouch: true };
  for (let pass = 1; pass <= 3; pass += 1) {
    await page.setViewport(wide);
    await page.$eval('#list-actions', (node) => { node.open = true; });
    await page.focus('#btn-list-note');
    await page.evaluate(() => {
      const control = window.__listMediaTest;
      control.blur = false;
      control.holding = true;
      document.querySelector('#btn-list-note').addEventListener('focusout', () => { control.blur = true; }, { once: true });
    });
    await page.setViewport(narrow);
    await page.waitForFunction(() => window.__listMediaTest.blur && window.__listMediaTest.queued.length > 0);
    const before = await page.evaluate(() => ({
      blurred: window.__listMediaTest.blur,
      hidden: !document.querySelector('#btn-list-note').checkVisibility(),
      queued: window.__listMediaTest.queued.length,
      triggerVisible: document.querySelector('#android-list-options').checkVisibility(),
      focus: document.activeElement?.id || document.activeElement?.tagName,
    }));
    check(before.blurred && before.hidden && before.queued > 0 && before.triggerVisible,
      `${label}: forced focus-out precedes the held media callback, pass ${pass} ${JSON.stringify(before)}`);
    await page.evaluate(() => window.__listMediaTest.release());
    const after = await page.evaluate(() => ({
      focus: document.activeElement?.id,
      triggerVisible: document.querySelector('#android-list-options').checkVisibility(),
    }));
    console.log(`CHECKED ${label}: forced focus order ${pass} ${JSON.stringify({ before, after })}`);
    check(after.focus === 'android-list-options' && after.triggerVisible,
      `${label}: the hidden command transfers focus to visible list options, pass ${pass} ${JSON.stringify(after)}`);
    await page.evaluate(() => {
      const control = window.__listMediaTest;
      control.blur = false;
      control.holding = true;
      document.querySelector('#android-list-options').addEventListener('focusout', () => { control.blur = true; }, { once: true });
    });
    await page.setViewport(wide);
    await page.waitForFunction(() => window.__listMediaTest.blur && window.__listMediaTest.queued.length > 0);
    const beforeWide = await page.evaluate(() => ({
      blurred: window.__listMediaTest.blur,
      hidden: !document.querySelector('#android-list-options').checkVisibility(),
      queued: window.__listMediaTest.queued.length,
      summaryVisible: document.querySelector('#list-actions > summary').checkVisibility(),
      focus: document.activeElement?.id || document.activeElement?.tagName,
    }));
    check(beforeWide.blurred && beforeWide.hidden && beforeWide.queued > 0 && beforeWide.summaryVisible,
      `${label}: forced trigger focus-out precedes the held widening callback, pass ${pass} ${JSON.stringify(beforeWide)}`);
    await page.evaluate(() => window.__listMediaTest.release());
    const afterWide = await page.evaluate(() => ({
      summaryFocused: document.activeElement === document.querySelector('#list-actions > summary'),
      summaryVisible: document.querySelector('#list-actions > summary').checkVisibility(),
      focus: document.activeElement?.id || document.activeElement?.tagName,
    }));
    console.log(`CHECKED ${label}: forced widening focus order ${pass} ${JSON.stringify({ before: beforeWide, after: afterWide })}`);
    check(afterWide.summaryFocused && afterWide.summaryVisible,
      `${label}: the hidden trigger transfers focus to the visible list disclosure, pass ${pass} ${JSON.stringify(afterWide)}`);
  }
  await page.setViewport(wide);
  await page.$eval('#list-actions', (node) => { node.open = true; });
  await page.focus('#btn-list-note');
  await page.focus('#view-read details.full > summary');
  await page.evaluate(() => { window.__listMediaTest.holding = true; });
  await page.setViewport(narrow);
  await page.waitForFunction(() => window.__listMediaTest.queued.length > 0);
  await page.evaluate(() => window.__listMediaTest.release());
  check(await page.$eval('#view-read details.full > summary', (node) => document.activeElement === node),
    `${label}: narrowing does not reclaim focus that the reader already moved elsewhere`);
  await page.setViewport(wide);
  check(await page.$eval('#view-read details.full > summary', (node) => document.activeElement === node),
    `${label}: widening does not reclaim focus from another control`);
}

async function undoEnding(page, label) {
  const ended = 'You can no longer undo marking all comics read in “';
  const before = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).read, KEY);
  await click(page, '#android-list-options');
  await click(page, '#btn-mark-all-read');
  await page.waitForSelector('#ask[open]');
  await page.$eval('#ask-ok', (node) => node.click());
  const measure = (name) => page.evaluate((text) => {
    const button = [...document.querySelectorAll('#app-report button')].find((node) => node.textContent === text);
    if (!button) return null;
    const box = button.getBoundingClientRect();
    const notice = button.closest('#app-report > *').getBoundingClientRect();
    return { fits: box.left >= 0 && box.right <= innerWidth && box.width >= 24 && box.height >= 24
      && notice.left >= 0 && notice.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth,
    focus: document.activeElement !== document.body };
  }, name);
  await page.waitForFunction(() => [...document.querySelectorAll('#app-report button')]
    .some((node) => node.textContent === 'Dismiss Undo'));
  const offer = await measure('Dismiss Undo');
  check(offer?.fits, `${label}: the Mark all read offer fits with its Dismiss Undo control ${JSON.stringify(offer)}`);
  await page.evaluate(() => [...document.querySelectorAll('#app-report button')]
    .find((node) => node.textContent === 'Dismiss Undo').click());
  await page.waitForFunction((text) => document.querySelector('#app-report').textContent.includes(text), {}, ended);
  const ending = await measure('Dismiss');
  const undoLeft = await page.$$eval('#app-report button', (nodes) => nodes.some((node) => node.textContent === 'Undo mark all read'));
  check(ending?.fits && ending.focus && !undoLeft,
    `${label}: the Undo ending fits the phone, keeps focus on the page and leaves no Undo ${JSON.stringify(ending)}`);
  await page.evaluate((text) => [...document.querySelectorAll('#app-report button')]
    .find((node) => node.textContent === 'Dismiss' && node.closest('#app-report > *').textContent.includes(text)).click(), ended);
  await click(page, '#btn-reopen-list');
  await page.waitForSelector('#btn-reopen-list', { hidden: true });
  const peer = await page.browserContext().newPage();
  await peer.goto(new URL('/icons/ui.svg', page.url()).href);
  await peer.evaluate((key, read) => {
    const state = JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify({ ...state, read }));
  }, KEY, before);
  await peer.close();
  await page.waitForFunction(() => document.querySelector('#btn-mark-all-read').getAttribute('aria-disabled') === 'false'
    && !document.querySelector('#btn-mark-all-read').disabled);
}

async function mobileLayout(page, label, narrow) {
  await page.waitForSelector('#home-primary-paths [data-category="timeline"]');
  const guideEntry = await page.evaluate(() => {
    const link = document.querySelector('#home-new-reader a[href="#/new-to-comics"]');
    if (!link) return null;
    const box = link.getBoundingClientRect();
    const heading = document.querySelector('#home-new-reader-h');
    const headingBox = heading?.getBoundingClientRect();
    const lines = (node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size;
    };
    return { text: link.textContent.trim(), visible: link.checkVisibility(),
      width: box.width, height: box.height,
      heading: heading?.textContent.trim() ?? null,
      headingVisible: Boolean(heading?.checkVisibility() && !heading.closest('.visually-hidden')
        && headingBox && headingBox.width > 1 && headingBox.height > 1),
      headingWhole: Boolean(heading && lines(heading) === 1 && heading.scrollWidth <= heading.clientWidth + 1),
      below: Boolean(headingBox && box.top >= headingBox.bottom - 1),
      beforeExplore: Boolean(document.querySelector('#home-new-reader + #home-categories')),
      left: box.left, right: box.right,
      viewportWidth: innerWidth,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth };
  });
  const guideUsable = guideEntry?.visible && guideEntry.text === 'Find a starting point'
    && guideEntry.heading === 'New to comics?' && guideEntry.headingVisible && guideEntry.headingWhole
    && guideEntry.below && guideEntry.beforeExplore
    && guideEntry.width > 0 && guideEntry.height >= 44
    && guideEntry.left >= 0 && guideEntry.right <= guideEntry.viewportWidth && !guideEntry.overflow;
  check(guideUsable, `${label}: the New to comics? card sits before Explore with its button usable ${JSON.stringify(guideEntry)}`);
  // Owner, 2026-12-31: Critic's Picks left the New to comics? card to lead Explore as a full-row card.
  const shortcut = '#home-primary-paths [data-category="critics-picks"]';
  const picksLead = await page.evaluate((selector) => {
    const lead = document.querySelector(selector);
    const grid = document.querySelector('#home-primary-paths');
    if (!lead || !grid) return null;
    const box = lead.getBoundingClientRect();
    const row = grid.getBoundingClientRect();
    const others = [...grid.querySelectorAll('.home-path')].slice(1).map((card) => card.getBoundingClientRect());
    return {
      first: grid.querySelector('.home-path') === lead,
      shortcut: document.querySelectorAll('#home-new-reader a[href="#/critics-picks"]').length,
      height: box.height, fullRow: Math.abs(box.left - row.left) <= 1 && Math.abs(box.right - row.right) <= 1,
      above: others.length === 4 && others.every((card) => card.top >= box.bottom - 1),
    };
  }, shortcut);
  check(picksLead?.first && picksLead.shortcut === 0 && picksLead.height >= 48 && picksLead.fullRow && picksLead.above,
    `${label}: Critic's Picks leads Explore across the full row above the other four, with no shortcut left in New to comics? ${JSON.stringify(picksLead)}`);
  await page.tap(shortcut);
  await page.waitForSelector('#critics-picks-results .catalog-card .catalog-card-title', { visible: true });
  // Every card here is a pick, so the page hides the badge each would repeat (owner, 2026-12-29).
  check(await page.$$eval('#critics-picks-results .critic-badge', (nodes) => nodes.every((node) => !node.checkVisibility())),
    `${label}: the picks page shows no Critic's pick badge`);
  check(await page.$eval('#critics-picks-h', (heading) => document.activeElement === heading),
    `${label}: tapping the lead card opens the picks and focuses their heading`);
  check(await page.$eval('#critics-picks-results .catalog-card', (card) => {
    const art = card.querySelector('.ocard-art').getBoundingClientRect();
    const title = card.querySelector('.catalog-card-title').getBoundingClientRect();
    const box = card.getBoundingClientRect();
    // The third review dropped this page's centered cover, so a picks card lays out like every other
    // packaged guide card: its cover at the start, above the title or beside it.
    const stacked = title.top >= art.bottom;
    return art.width > 0 && art.left - box.left <= art.right - art.left
      && (stacked ? Math.abs(art.left - title.left) <= 1 : title.left >= art.right);
  }), `${label}: the picks cover starts its packaged card like the other guide cards`);
  await route(page, 'home');
  if (guideUsable) {
    await click(page, '#home-new-reader a[href="#/new-to-comics"]');
    await page.waitForSelector('#view-new-to-comics:not([hidden])');
    const guide = await page.evaluate(() => ({
      focus: document.activeElement?.id,
      heading: document.querySelector('#new-to-comics-h')?.textContent.trim(),
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    }));
    check(guide.focus === 'new-to-comics-h' && guide.heading === 'New to comics?' && !guide.overflow,
      `${label}: guide heading receives focus and the page does not overflow ${JSON.stringify(guide)}`);
    await route(page, 'home');
    await page.waitForSelector('#home-primary-paths [data-category="timeline"]');
  }
  const home = await page.$eval('#view-home', (region) => ({
    recommended: region.querySelector('[data-category="timeline"]')?.textContent.includes('Recommended journey'),
    intro: !!region.querySelector('#home-first-run'),
    search: !!region.querySelector('[data-view="add"], #btn-home-add'),
  }));
  check(home.recommended && !home.intro && !home.search,
    `${label}: Home recommends Modern Timeline with Search left in navigation ${JSON.stringify(home)}`);
  await measure(page, `${label} focused Home`);
  await screenshot(page, label, 'home');
  // UX-09 (#836): the bar's own destinations are not listed in the More sheet. Search took Browse's place
  // on the bar (#831), so it is the bar destination reached by touch here.
  await page.tap(narrow ? '.mobile-link[data-view="add"]' : '#sidebar-panel [data-view="add"]');
  await page.waitForSelector('#view-add:not([hidden])');
  const focus = await page.$eval('#add-h', (heading) => ({
    focused: document.activeElement === heading,
    outline: getComputedStyle(heading).outlineStyle,
    text: heading.textContent.trim(),
  }));
  check(focus.focused && focus.outline === 'none' && focus.text === 'Search',
    `${label}: touch navigation to Search focuses its heading without a rectangle ${JSON.stringify(focus)}`);
  await page.keyboard.press('Tab');
  await route(page, 'catalog');
  check(await page.$eval('#catalog-h', (heading) => (
    document.activeElement === heading && getComputedStyle(heading).outlineStyle !== 'none'
  )), `${label}: keyboard navigation retains visible heading focus`);
  await page.waitForSelector('#catalog-filters:not([hidden]) #catalog-category');
  const navigation = await page.evaluate(() => ({
    parents: [...document.querySelectorAll('.breadcrumb a')].filter((link) => link.getClientRects().length).map((link) => link.hash),
    current: !!document.querySelector('.breadcrumb [aria-current]')?.getClientRects().length,
    back: (() => {
      const button = document.querySelector('.breadcrumb button.app-back');
      return button && button.getClientRects().length && button.getAttribute('aria-label');
    })(),
  }));
  check(narrow
    ? navigation.back === 'Back' && navigation.parents.length === 0 && !navigation.current
    : navigation.parents.length === 1 && navigation.parents[0] === '#/browse' && navigation.current,
  `${label}: ${narrow ? 'direct entry shows Back without a visible trail' : 'wide breadcrumb hierarchy retained'} ${JSON.stringify(navigation)}`);
  if (narrow) {
    const filters = await page.$eval('#catalog-category', (select) => {
      const box = select.getBoundingClientRect();
      return { options: select.options.length, height: box.height, right: box.right, width: innerWidth };
    });
    check(filters.options > 2 && filters.height >= 44 && filters.right <= filters.width + 1,
      `${label}: catalog categories fit one dropdown with a full touch target ${JSON.stringify(filters)}`);
  }
  await measure(page, `${label} catalog filters`);
  await screenshot(page, label, 'catalog');
  const allCards = await page.$$eval('#catalog-results .catalog-card', (cards) => cards.length);
  await page.select('#catalog-category', 'beginner');
  await page.waitForFunction((total) => {
    const count = document.querySelectorAll('#catalog-results .catalog-card').length;
    return count > 0 && count < total;
  }, {}, allCards);
  check(await page.$eval('#catalog-category', (node) => node.value === 'beginner'),
    `${label}: existing catalog filter still affects results`);
  await page.select('#catalog-category', 'all');
  await page.type('#catalog-q', 'Secret Wars');
  const historyLength = await page.evaluate(() => history.length);
  await page.tap(narrow ? '.breadcrumb button.app-back' : '.breadcrumb li:nth-last-child(2) a');
  await page.waitForSelector('#view-home:not([hidden])');
  if (narrow) check(await page.evaluate((length) => location.hash === '#/browse' && history.length === length, historyLength),
    `${label}: direct Back opens the original parent without adding history`);
  check(await page.$eval('#home-cat-h', (heading) => document.activeElement === heading
    && getComputedStyle(heading).outlineStyle === 'none'),
  `${label}: touch after typing returns to Home's category cards without a heading rectangle`);
  await route(page, 'catalog');
  await click(page, '#catalog-q ~ .field-clear');
  // Genres replaced Storylines (#1060). The Hickman fast track is not among its starting lists, so
  // reach it through a genre it carries.
  await route(page, 'genres');
  await page.waitForSelector('#genres-type option[value="science-fiction"]');
  await page.select('#genres-type', 'science-fiction');
  await page.waitForSelector('button[data-act="import"][data-key="hickman-minimal"]');
  await click(page, 'button[data-act="import"][data-key="hickman-minimal"]');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('mrt.state.v2'))?.listOrder.length === 1, { timeout: 5000 })
    .catch(async (error) => {
      console.error(await page.evaluate(() => ({
        reports: [...document.querySelectorAll('.report')].map((node) => node.textContent).filter(Boolean),
        state: localStorage.getItem('mrt.state.v2'),
        route: location.hash,
      })));
      throw error;
    });
  await route(page, 'read');
  await page.waitForSelector('#reading-body:not([hidden])');
  await measure(page, `${label} Hickman Reading`);
  await screenshot(page, label, 'reading');
  // #825: the reader hint goes beside the Read that was pressed. Chromium anchored this shell's
  // scrolling to the hero's scaled background, so the hint growing the hero scrolled the page up under
  // the reader, 13px at 800x360. Focus first, as a reader arriving at Read would, then press. The
  // stand-in for window.open keeps the press from opening a launcher page outside this harness.
  const hint = await page.evaluate(() => {
    window.open = () => null;
    const read = document.querySelector('#btn-hero-read');
    read.focus();
    const before = [scrollY, read.getBoundingClientRect().top];
    read.click();
    return {
      beside: document.querySelector('#reader-handoff-help')?.previousElementSibling?.id === 'hero-primary-actions',
      moved: [scrollY - before[0], read.getBoundingClientRect().top - before[1]].map(Math.round),
    };
  });
  check(hint.beside && hint.moved.every((delta) => delta === 0),
    `${label}: the reader hint sits beside Read without scrolling the page under it ${JSON.stringify(hint)}`);
  // #829: a tap on Done names the comic under the stacked Read and Done, and a tap on Undo puts it
  // back. This first Done also retires the one-time save note above the hero, which moves the hero
  // (UX-10, #836), so placement and restoration are checked here rather than stillness.
  const readCount = () => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('mrt.state.v2')).read).length);
  const beforeDone = { title: await page.$eval('#hero-title', (node) => node.textContent), read: await readCount() };
  await page.tap('#btn-hero-done');
  const shown = await page.waitForSelector('#done-result button', { timeout: 5000 }).then(() => true, () => false);
  const offered = shown ? await page.evaluate((title) => {
    const result = document.querySelector('#done-result');
    const box = result.getBoundingClientRect();
    const undo = result.querySelector('button').getBoundingClientRect();
    return {
      beside: result.previousElementSibling?.id === 'hero-primary-actions',
      named: result.querySelector('.grow')?.textContent === `Marked ${title} read.`,
      fits: box.left >= 0 && box.right <= document.documentElement.clientWidth,
      target: [Math.round(undo.width), Math.round(undo.height)],
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    };
  }, beforeDone.title) : { shown };
  check(shown && offered.beside && offered.named && offered.fits && offered.target.every((side) => side >= 48) && !offered.overflow,
    `${label}: a tap on Done names the comic under the stacked commands with a 48px Undo ${JSON.stringify(offered)}`);
  if (shown) {
    await page.tap('#done-result button');
    await page.waitForFunction((title) => document.querySelector('#hero-title')?.textContent === title, {}, beforeDone.title);
    const undone = {
      read: await readCount(),
      focus: await page.evaluate(() => document.activeElement?.id ?? null),
      text: await page.$eval('#done-result .grow', (node) => node.textContent),
    };
    check(undone.read === beforeDone.read && undone.focus === 'btn-hero-done'
      && undone.text === `Marked ${beforeDone.title} unread. It is up next again.`,
    `${label}: a tap on Undo puts the comic back as next with focus on Done ${JSON.stringify(undone)}`);
  }
  // #829 item 3: Home's Continue reading has its own Done, sharing that result and Undo. On a phone
  // the card's commands stack, so the result goes under the whole stack and Undo keeps a 48px target.
  await route(page, 'home');
  const homeReady = await page.waitForSelector('#home-continue:not([hidden]) #btn-chero-done', { timeout: 5000 })
    .then(() => true, () => false);
  let homeBefore = null;
  let homeShown = false;
  let homeOffered = { homeReady };
  if (homeReady) {
    // Done is brought to the middle first, as a reader would scroll to it, so the result and Undo are
    // checked wherever the card starts. Before #857 it started under the fixed bottom bar at 800x360,
    // where a tap landed on the bar's Browse link; home-continue now checks where Home opens with it.
    // The tap must then reach Done itself.
    await page.$eval('#btn-chero-done', (node) => node.scrollIntoView({ block: 'center' }));
    homeBefore = await page.evaluate(() => {
      const done = document.querySelector('#btn-chero-done');
      const rect = done.getBoundingClientRect();
      const [x, y] = [rect.left + rect.width / 2, rect.top + rect.height / 2];
      const describe = (node) => (node ? `${node.tagName}#${node.id}.${String(node.className).slice(0, 40)}` : null);
      return {
        next: document.querySelector('#chero-next').textContent,
        read: Object.keys(JSON.parse(localStorage.getItem('mrt.state.v2')).read).length,
        rect: [rect.left, rect.top, rect.width, rect.height].map(Math.round), scrollY: Math.round(scrollY),
        hit: describe(document.elementFromPoint(x, y)),
        covers: [...document.querySelectorAll('body *')].filter((node) => {
          if (!['fixed', 'sticky'].includes(getComputedStyle(node).position) || !node.getClientRects().length) return false;
          const box = node.getBoundingClientRect();
          return box.left <= x && box.right >= x && box.top <= y && box.bottom >= y;
        }).map(describe),
      };
    });
    await page.tap('#btn-chero-done');
    homeShown = await page.waitForSelector('#done-result button', { timeout: 5000 }).then(() => true, () => false);
    homeOffered = homeShown ? await page.evaluate(() => {
      const result = document.querySelector('#done-result');
      const box = result.getBoundingClientRect();
      const size = (node) => [Math.round(node.getBoundingClientRect().width), Math.round(node.getBoundingClientRect().height)];
      return {
        beside: result.previousElementSibling?.id === 'chero-actions',
        fits: box.left >= 0 && box.right <= document.documentElement.clientWidth,
        undo: size(result.querySelector('button')),
        done: size(document.querySelector('#btn-chero-done')),
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      };
    }) : await page.evaluate(() => {
      const done = document.querySelector('#btn-chero-done');
      const rect = done.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return {
        shown: false, hidden: done.hidden, rect: [rect.left, rect.top, rect.width, rect.height].map(Math.round),
        hit: hit ? `${hit.tagName}#${hit.id}.${String(hit.className).slice(0, 40)}` : null,
        viewport: [innerWidth, innerHeight], scrollY: Math.round(scrollY), hash: location.hash,
        next: document.querySelector('#chero-next')?.textContent, focus: document.activeElement?.id ?? null,
      };
    });
  }
  check(homeShown && homeBefore?.hit?.startsWith('BUTTON#btn-chero-done') && homeOffered.beside && homeOffered.fits
    && homeOffered.undo.every((side) => side >= 48) && homeOffered.done[1] >= 48 && !homeOffered.overflow,
  `${label}: a tap on Home's Done puts the result under the card's commands with a 48px Undo ${JSON.stringify({ homeBefore, homeOffered })}`);
  if (homeShown) {
    await page.tap('#done-result button');
    await page.waitForFunction((next) => document.querySelector('#chero-next')?.textContent === next, {}, homeBefore.next);
    const homeUndone = { read: await readCount(), focus: await page.evaluate(() => document.activeElement?.id ?? null) };
    check(homeUndone.read === homeBefore.read && homeUndone.focus === 'btn-chero-done',
      `${label}: a tap on Undo on Home puts the comic back with focus on Home's Done ${JSON.stringify(homeUndone)}`);
  }
  await route(page, 'read');
  await page.waitForSelector('#reading-body:not([hidden])');
  const trigger = await page.$('#android-list-options');
  check(!!trigger, `${label}: list management has a compact entry point`);
  if (!trigger) return;
  // #1243: the options left the card. They sit just before Coming up, or directly under the card and
  // its list context when Coming up is hidden.
  const placement = await page.evaluate((onPhone) => {
    const hero = document.querySelector('#hero');
    const row = document.querySelector('#hero-primary-actions');
    const control = document.querySelector(onPhone ? '#android-list-options' : '#list-actions > summary');
    const group = document.querySelector('#reading-list-options'), shelf = document.querySelector('#shelf-sec');
    const rendered = (node) => !!node && !node.hidden && node.getClientRects().length > 0;
    const step = (node, key) => { let at = node[key]; while (at && !rendered(at)) at = at[key]; return at; };
    const before = step(group, 'previousElementSibling');
    const comingUp = rendered(shelf);
    const card = hero.getBoundingClientRect();
    const box = control.getBoundingClientRect();
    const style = getComputedStyle(control);
    return {
      outsideHero: !hero.contains(control) && group.contains(control),
      comingUp,
      placed: comingUp ? step(group, 'nextElementSibling') === shelf
        : before === hero || (before?.id === 'reading-overview' && step(before, 'previousElementSibling') === hero),
      name: control.textContent.trim(),
      card: [card.left, card.right, card.bottom], control: [box.left, box.right, box.top, box.height],
      gap: parseFloat(getComputedStyle(row).columnGap), background: style.backgroundColor,
      border: style.borderColor, colour: style.color,
      // Since #1535 the control wears the ghost button's outline and tint at rest, so it reads as a
      // button; the expected colors come from the same tokens, resolved by a probe in this theme.
      ...(() => {
        const probe = document.createElement('span');
        probe.style.cssText = 'background: rgb(var(--tint-base) / 5.882%); border: 1px solid var(--line-2); color: var(--text)';
        group.append(probe);
        const token = getComputedStyle(probe);
        const resting = { tint: token.backgroundColor, line: token.borderTopColor, text: token.color };
        probe.remove();
        return resting;
      })(),
    };
  }, narrow);
  check(placement.outsideHero && placement.placed,
    `${label}: Reading List options sit below the card, just before Coming up when it shows ${JSON.stringify(placement)}`);
  check(placement.name === 'Reading List options',
    `${label}: list options have their distinct visible name ${JSON.stringify(placement)}`);
  check(Math.abs(placement.control[0] - placement.card[0]) <= 1
    && Math.abs(placement.control[1] - placement.card[1]) <= 1
    && placement.control[2] - placement.card[2] > placement.gap && placement.control[3] >= 48
    && placement.background === placement.tint && placement.border === placement.line
    && placement.colour === placement.text && placement.border !== 'rgba(0, 0, 0, 0)'
    && !/^rgba\(.*, 0\)$/.test(placement.background),
  `${label}: the Reading List options button aligns with the card's edges, has a larger gap and shows its outline at rest ${JSON.stringify(placement)}`);
  if (!narrow) {
    check(!await trigger.isVisible() && await page.$eval('#btn-rename-list', (node) => !!node.getClientRects().length),
      `${label}: wide list actions remain inline`);
    await enjoymentLabels(page, label, false);
    return;
  }
  check(!await page.$eval('#btn-rename-list', (node) => !!node.getClientRects().length),
    `${label}: management actions are hidden until requested`);
  await click(page, '#android-list-options');
  await page.waitForSelector('#android-list-sheet[open]');
  await measure(page, `${label} list options sheet`);
  await screenshot(page, label, 'options');
  const sheet = await page.$eval('#android-list-sheet', (node) => {
    const box = node.getBoundingClientRect();
    return {
      bottom: Math.abs(box.bottom - innerHeight) <= 1,
      fits: box.top >= 0 && box.height <= innerHeight,
      labelled: document.getElementById(node.getAttribute('aria-labelledby'))?.textContent === 'Reading List options',
      vertical: getComputedStyle(node.querySelector('.list-tools')).flexDirection === 'column',
    };
  });
  check(sheet.bottom && sheet.fits && sheet.labelled && sheet.vertical, `${label}: named bottom sheet fits viewport and stacks actions`);
  // UX-08 (#836): the sheet is the disclosure, so every list command shows at once, one tap each, in
  // groups, with Remove from library apart and last. Behind List actions, with Export a second
  // disclosure inside it, Rename, Note, Duplicate, Export and Remove each took three taps.
  const commands = await page.$eval('#android-list-sheet', (node) => {
    // Content inside a closed details still reports client rects in Edge 155, so rendering is asked of
    // checkVisibility, which sees the closed group's hidden content.
    const shown = (target) => !!target?.checkVisibility?.() && !!target.getClientRects().length;
    const buttons = [...node.querySelectorAll('.list-tools button')].filter(shown);
    const remove = node.querySelector('#btn-delete-list');
    const rule = remove.previousElementSibling;
    // UX-19 (#830): with comics queued, Complete heads the sheet, set apart by a hairline of its own.
    const completeRule = node.querySelector('#btn-complete-list')?.nextElementSibling;
    return {
      names: buttons.map((button) => button.textContent.trim()),
      expected: ['#btn-complete-list', '#btn-rename-list', '#btn-list-note', '#btn-duplicate-list', '#list-revision-check',
        '#list-offline-action', '#btn-mark-all-read', '#btn-export-md',
        '#btn-export-order', '#btn-hydrate', '#btn-delete-list']
        // #1400's Compare always shows, so its absence must fail rather than drop out of the list.
        .map((selector) => {
          const button = node.querySelector(selector);
          return selector === '#list-revision-check' && (!button || button.hidden) ? `missing ${selector}` : button;
        })
        .filter((button) => typeof button === 'string' || (button && !button.hidden))
        .map((button) => typeof button === 'string' ? button : button.textContent.trim()),
      summaries: [...node.querySelectorAll('summary')].filter(shown).map((summary) => summary.textContent.trim()),
      closed: [...node.querySelectorAll('details')].filter((details) => !details.open).map((details) => details.id),
      small: buttons.filter((button) => button.getBoundingClientRect().height < 47.5).map((button) => button.id),
      last: buttons.at(-1)?.id,
      apart: !!rule?.matches('.tool-sep') && shown(rule) && rule.getBoundingClientRect().height >= 1
        && rule.getBoundingClientRect().bottom <= remove.getBoundingClientRect().top,
      completeApart: !!completeRule?.matches('.tool-sep') && shown(completeRule)
        && completeRule.getBoundingClientRect().height >= 1,
    };
  });
  check(commands.names.length >= 8 && JSON.stringify(commands.names) === JSON.stringify(commands.expected)
    && !commands.summaries.length && !commands.closed.length && !commands.small.length
    && commands.last === 'btn-delete-list' && commands.apart && commands.completeApart,
  `${label}: Reading List options shows every command at once, one tap each, Complete and Remove from library each set apart ${JSON.stringify(commands)}`);
  await page.keyboard.down('Shift');
  await page.keyboard.press('Tab');
  await page.keyboard.up('Shift');
  check(await page.$eval('#android-list-sheet', (node) => node.contains(document.activeElement)),
    `${label}: sheet retains keyboard focus`);
  await backDialog(page);
  await page.waitForFunction(() => !document.querySelector('#android-list-sheet').open);
  check(await page.$eval('#android-list-options', (node) => document.activeElement === node),
    `${label}: Android Back closes sheet and restores trigger focus`);
  // Reading List options closes itself on Escape, which inside the sheet would hide every command and keep
  // the sheet open. Escape from a command closes the sheet and leaves both groups as the reader had them.
  await click(page, '#android-list-options');
  await page.focus('#btn-list-note');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#android-list-sheet').open, { timeout: 5000 }).catch(() => {});
  const escaped = await page.evaluate(() => ({
    open: document.querySelector('#android-list-sheet').open, focus: document.activeElement?.id,
    actions: document.querySelector('#list-actions').open, exports: document.querySelector('#list-export').open,
    home: document.querySelector('#android-list-options').nextElementSibling?.matches('.list-tools') ?? false,
  }));
  check(!escaped.open && escaped.focus === 'android-list-options' && !escaped.actions && !escaped.exports && escaped.home,
    `${label}: Escape from a command closes the sheet, returns to Reading List options and restores both groups ${JSON.stringify(escaped)}`);
  for (const action of ['#btn-rename-list', '#btn-list-note', '#btn-mark-all-read', '#btn-delete-list']) {
    await click(page, '#android-list-options');
    await click(page, action);
    await page.waitForSelector('#ask[open]', { timeout: 5000 }).catch(async (error) => {
      console.error(action, await page.evaluate(() => ({
        dialogs: [...document.querySelectorAll('dialog[open]')].map((node) => node.id),
        focus: document.activeElement.id,
        tools: document.querySelector('.list-tools').parentElement.id,
      })));
      throw error;
    });
    const oneDialog = await page.$$eval('dialog[open]', (dialogs) => dialogs.length === 1);
    check(oneDialog, `${label}: ${action} closes sheet before its existing dialog`);
    if (!oneDialog) return;
    await backDialog(page);
    await page.waitForFunction(() => !document.querySelector('#ask').open);
    check(await page.$eval('#android-list-options', (node) => document.activeElement === node),
      `${label}: ${action} cancellation returns to visible list options`);
  }
  await undoEnding(page, label);
  // Add saves the order file's own name, and this reading was renamed on 2026-10-03.
  const minimal = catalog.lists.find((entry) => entry.id === 'hickman-minimal');
  const minimalName = JSON.parse(await readFile(new URL(`../src/data/${minimal.file}`, import.meta.url))).name;
  check(await page.evaluate((name) => {
    const state = JSON.parse(localStorage.getItem('mrt.state.v2'));
    return state.listOrder.length === 1 && state.lists[state.listOrder[0]].name === name;
  }, minimalName), `${label}: cancelling management leaves the list intact`);
  await click(page, '#android-list-options');
  await click(page, '#btn-export-order');
  await page.waitForSelector('#ask[open]');
  check(await page.$$eval('dialog[open]', (dialogs) => dialogs.length === 1),
    `${label}: Export order only opens only its existing confirmation, in one tap`);
  await backDialog(page);
  await page.waitForFunction(() => !document.querySelector('#ask').open);
  await click(page, '#android-list-options');
  await click(page, '#btn-export-md');
  await page.waitForSelector('#markdown-export[open]');
  check(await page.$$eval('dialog[open]', (dialogs) => dialogs.length === 1),
    `${label}: personal checklist dialog does not stack over list options`);
  await backDialog(page);
  await click(page, '#android-list-options');
  const backdrop = await page.$eval('#android-list-sheet', (node) => node.getBoundingClientRect().top);
  await page.touchscreen.tap(2, Math.max(1, backdrop / 2));
  await page.waitForFunction(() => !document.querySelector('#android-list-sheet').open);
  check(await page.$eval('#android-list-options', (node) => document.activeElement === node),
    `${label}: tapping the backdrop closes the sheet without changing the list`);
  await click(page, '#android-list-options');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#android-list-sheet').open);
  await click(page, '#view-read details.full > summary');
  await page.waitForSelector('#rows .row');
  // Fourth review C1: from 380px the title sits beside the checkbox and cover, narrower phones keep
  // it below them, and the actions keep the row's full width either way.
  const rowLayout = await page.$eval('#rows .row', (row) => {
    const cover = row.querySelector('.thumb').getBoundingClientRect();
    const info = row.querySelector('.row-info').getBoundingClientRect();
    const actions = row.querySelector('.row-actions').getBoundingClientRect();
    const style = getComputedStyle(row);
    const inner = row.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    return { width: innerWidth, coverRight: cover.right, coverBottom: cover.bottom, info: [info.left, info.top], actions: actions.width, inner };
  });
  // Above 700px the Android layout keeps its own stacked rows, which C1 does not change.
  if (rowLayout.width <= 700) {
    check(rowLayout.width < 380
      ? rowLayout.info[1] >= rowLayout.coverBottom - 1
      : rowLayout.info[0] >= rowLayout.coverRight && rowLayout.info[1] < rowLayout.coverBottom,
    `${label}: reading-list title ${rowLayout.width < 380 ? 'below' : 'beside'} the cover ${JSON.stringify(rowLayout)}`);
  }
  check(Math.abs(rowLayout.actions - rowLayout.inner) <= 1, `${label}: reading-list row actions keep the full width`);
  await click(page, '#btn-hero-done');
  await click(page, '#reading-filters input[value="read"]');
  check(await page.$$eval('#rows .row', (rows) => rows.length === 1), `${label}: original reading filter selects the one read issue`);
  check(await page.evaluate(() => location.hash.includes('filter=read')), `${label}: reading filter remains addressable`);
  await page.goBack();
  await page.waitForFunction(() => document.querySelector('#reading-filters input[value="all"]').checked);
  check(await page.$$eval('#rows .row', (rows) => rows.length > 1), `${label}: Back restores the reading filter and rows`);
  await enjoymentLabels(page, label, true);
  await click(page, '#android-list-options');
  await route(page, 'browse');
  check(await page.$eval('#android-list-sheet', (node) => !node.open),
    `${label}: navigating away dismisses list options`);
  await route(page, 'read');
  await click(page, '#android-list-options');
  const peer = await page.browserContext().newPage();
  await peer.goto(new URL('/icons/ui.svg', page.url()).href);
  await peer.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key));
    for (const issueId of state.lists[state.active].itemIds) state.read[issueId] = Date.now();
    localStorage.setItem(key, JSON.stringify(state));
  }, KEY);
  await peer.close();
  await page.waitForFunction(() => document.querySelector('#hero').hidden);
  check(await page.$eval('#android-list-sheet', (node) => node.open && !!node.querySelector('#btn-rename-list')),
    `${label}: another tab finishing the list keeps the open options sheet intact`);
  await backDialog(page);
  check(await page.$eval('#android-list-options', (node) => node.checkVisibility() && document.activeElement === node
    && !document.querySelector('#hero').contains(node)),
  `${label}: closing the sheet restores focus to visible options without a hero`);
  await click(page, '#android-list-options');
  const phoneViewport = page.viewport();
  await page.setViewport({ width: 1280, height: 900, isMobile: true, hasTouch: true });
  await page.waitForFunction(() => !document.querySelector('#android-list-sheet').open);
  check(await page.$eval('#reading-list-options > .list-tools', (node) => !!node.getClientRects().length),
    `${label}: widening restores original actions outside the sheet`);
  const restored = await page.evaluate(() => ({
    open: document.querySelector('#list-actions').open,
    focus: document.activeElement?.id || `${document.activeElement?.parentElement?.id}>${document.activeElement?.tagName}`,
    visible: document.activeElement?.checkVisibility(),
    inTools: document.querySelector('#reading-list-options > .list-tools').contains(document.activeElement),
  }));
  check(restored.inTools && restored.visible,
    `${label}: widening an open sheet restores focus to a visible list action or its summary ${JSON.stringify(restored)}`);
  if (label === '800x360') await focusedActionHiddenBeforeMediaCallback(page, label);
  await page.$eval('#list-actions', (node) => { node.open = true; });
  await page.focus('#btn-list-note');
  await page.setViewport(phoneViewport);
  await page.waitForFunction(() => document.querySelector('#android-list-options').checkVisibility());
  check(await page.$eval('#android-list-options', (node) => document.activeElement === node),
    `${label}: narrowing an open and focused list disclosure transfers focus to its visible trigger`);
  await click(page, '#android-list-options');
  await page.waitForSelector('#android-list-sheet[open]');
  await page.focus('#btn-list-note');
  await page.setViewport({ width: 1280, height: 900, isMobile: true, hasTouch: true });
  await page.waitForFunction(() => !document.querySelector('#android-list-sheet').open);
  const held = await page.evaluate(() => ({
    open: document.querySelector('#list-actions').open,
    focused: document.activeElement?.id,
    visible: document.activeElement?.checkVisibility(),
  }));
  check(held.open && held.focused === 'btn-list-note' && held.visible,
    `${label}: widening restores an expanded list disclosure and its focused command ${JSON.stringify(held)}`);
}

// #855: no visual hint may cover Done's result, the confirmation or the failure of the change just
// made. With Done near the top the only room left for its hint is below, where it could cover either
// the result or Reading List options. The result overlap was reported at 412x915 with text at 200
// per cent, where the first Done retires the save note above the hero and lifts Done to the top.
// Home is not visited: its commands carry no hints, and the rail's show only on wide screens.
const hintTitle = (n) => `Hint fixture (2026) #${n}`;
async function doneHintFixtures(page) {
  let state = createList(createEmptyState(), { id: 'hint', name: 'Hint fixture' });
  state = addIssuesToList(state, 'hint', [1, 2, 3, 4].map((n) => ({
    issueId: 855100 + n, title: hintTitle(n), number: String(n), seriesName: 'Hint fixture (2026)', seriesId: 855,
    digitalId: 855200 + n, url: `https://www.marvel.com/comics/issue/${855100 + n}/fixture`, source: 'manual',
  }))).state;
  await page.evaluateOnNewDocument((saved, key) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(saved));
    // Read's launch is counted rather than opened (#860).
    window.open = (...args) => { (window.__hintOpened ??= []).push(args); return null; };
    // The fallback below answers any outside request with another order's comic, which could
    // retitle a fixture comic mid-check, so outside requests fail here as they do offline.
    const original = window.fetch.bind(window);
    window.fetch = (input, options) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      return url.origin === location.origin ? original(input, options)
        : Promise.reject(new TypeError('Hint fixture blocks outside requests'));
    };
  }, state, KEY);
}

async function doneHintGeometry(page, label) {
  const settle = () => page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
  const look = () => page.evaluate(() => {
    const box = (node) => {
      const rect = node.getBoundingClientRect();
      return { left: Math.round(rect.left), top: Math.round(rect.top), right: Math.round(rect.right), bottom: Math.round(rect.bottom) };
    };
    const node = document.querySelector('#done-result');
    const result = node?.getClientRects().length ? box(node) : null;
    const tips = [...document.querySelectorAll('.visual-tooltip')]
      .filter((tip) => !tip.hidden && tip.getClientRects().length)
      .map((tip) => ({ id: tip.id, side: tip.dataset.side ?? null, box: box(tip) }));
    const done = document.querySelector('#btn-hero-done');
    const optionsNode = document.querySelector('#android-list-options');
    const options = optionsNode.getClientRects().length ? box(optionsNode) : null;
    const edge = options ? { x: (options.left + options.right) / 2, y: options.top + 3 } : null;
    return {
      text: node?.querySelector('.grow')?.textContent ?? null, result, tips,
      covered: !!result && tips.some(({ box: tip }) => tip.left < result.right && result.left < tip.right
        && tip.top < result.bottom && result.top < tip.bottom),
      options, edge, optionsHit: !!edge && optionsNode.contains(document.elementFromPoint(edge.x, edge.y)),
      optionsCovered: !!options && tips.some(({ box: tip }) => tip.left < options.right && options.left < tip.right
        && tip.top < options.bottom && options.top < tip.bottom),
      done: done.getClientRects().length ? box(done) : null,
    };
  });
  // The fixed bottom bar can sit over a control, so a target is brought to the middle only when a
  // finger could not reach it where the app left it, and the tap must then reach it.
  const tap = async (selector) => {
    const reachable = () => page.$eval(selector, (node) => {
      const rect = node.getBoundingClientRect();
      return node.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
    });
    const navigationSettled = () => page.waitForFunction(() => {
      const header = document.querySelector('.rail-header');
      return !header.getAnimations().some((animation) => animation.playState === 'running');
    });
    if (!await reachable()) {
      await page.$eval(selector, (node) => node.scrollIntoView({ block: 'center' }));
      await settle();
      await navigationSettled();
    }
    check(await reachable(), `${label}: a tap on ${selector} reaches it`);
    await page.tap(selector);
  };
  // Done 12px from the top, where its hint has no room above, raised again by keyboard focus.
  const focusAtTop = async () => {
    await page.$eval('#btn-hero-done', (done) => scrollBy(0, done.getBoundingClientRect().top - 12));
    await page.evaluate(() => document.activeElement?.blur());
    await page.focus('#btn-hero-done');
    await settle();
    return look();
  };
  await page.evaluate(() => { location.hash = '#/read/hint'; });
  await page.waitForSelector('#view-read:not([hidden]) #btn-hero-done');
  await settle();
  // #1243: Reading List options sit below the comic card. E3: a phone has no fine pointer, so Done's
  // keyboard shortcut hint is not shown at all, and aria-keyshortcuts still carries the shortcut.
  const clear = await focusAtTop();
  const keys = await page.$eval('#btn-hero-done', (done) => done.getAttribute('aria-keyshortcuts'));
  check(clear.result === null && clear.done?.top <= 20 && !clear.optionsCovered
    && !clear.tips.some((tip) => tip.id === 'action-tip') && keys === 'd',
  `${label}: at the top Done shows no keyboard hint on a phone and keeps its shortcut, clear of Reading List options ${JSON.stringify({ ...clear, keys })}`);
  await page.$eval('#android-list-options', (node) => node.scrollIntoView({ block: 'center' }));
  await settle();
  const below = await look();
  check(below.options && below.optionsHit && below.done && below.options.top >= below.done.bottom,
    `${label}: Reading List options sit below Done and its edge is reachable ${JSON.stringify(below)}`);
  await page.touchscreen.tap(below.edge.x, below.edge.y);
  await settle();
  const openedOptions = await page.$eval('#android-list-sheet', (sheet) => sheet.open);
  check(openedOptions, `${label}: a tap on the edge of Reading List options opens its sheet`);
  if (openedOptions) await backDialog(page);
  console.log(`CHECKED ${label}: Done and Reading List options ${JSON.stringify({ done: clear.done, options: below.options })}`);

  const rows = [];
  await page.$eval('#btn-hero-done', (node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await settle();
  await page.waitForFunction(() => !document.querySelector('.rail-header').getAnimations()
    .some((animation) => animation.playState === 'running'));
  await tap('#btn-hero-done');
  await page.waitForSelector('#done-result button');
  await settle();
  rows.push({ step: 'offer after a tap on Done', ...(await look()) });
  rows.push({ step: 'offer at the top', ...(await focusAtTop()) });
  await tap('#done-result button');
  await page.waitForFunction(() => document.querySelector('#done-result') && !document.querySelector('#done-result button'));
  await settle();
  rows.push({ step: 'confirmation after a tap on Undo', ...(await look()) });
  rows.push({ step: 'confirmation at the top', ...(await focusAtTop()) });
  await tap('#btn-hero-done');
  await page.waitForSelector('#done-result button');
  await page.evaluate((key) => {
    const set = Storage.prototype.setItem;
    window.__hintRestoreSet = () => { Storage.prototype.setItem = set; };
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException('Fixture save refused', 'QuotaExceededError');
      return set.call(this, name, value);
    };
  }, KEY);
  await tap('#done-result button');
  await page.waitForFunction(() => document.querySelector('#done-result button')?.textContent === 'Try again');
  await page.evaluate(() => window.__hintRestoreSet());
  rows.push({ step: 'Try again at the top', ...(await focusAtTop()) });
  const wrong = rows.filter((row) => !row.result || row.covered || row.optionsCovered
    || (row.step.endsWith('at the top') && !(row.done?.top <= 20)));
  check(rows.length === 5 && !wrong.length,
    `${label}: no hint covers Done's result or Reading List options after Done, Undo, or a refused save ${JSON.stringify(wrong)}`);
  console.log(`CHECKED ${label}: Done's hint and result ${JSON.stringify(rows.map((row) => [row.step, row.tips.map((tip) => tip.side).join() || 'none']))}`);

  // #860: each hint used to cover part of the other button and take taps meant for it. Leaving the
  // reading view retires the refused save's result; Reading List options still needs to stay clear.
  if (page.viewport().width > page.viewport().height) return;
  await page.evaluate(() => { location.hash = '#/home'; });
  await page.waitForSelector('#view-home:not([hidden])');
  await page.evaluate(() => { location.hash = '#/read/hint'; });
  await page.waitForSelector('#view-read:not([hidden]) #btn-hero-done');
  await settle();
  const retired = await page.$('#done-result') === null;
  // Where the hints are, and every point of the other button a finger could reach, 3px apart.
  const pair = (trigger, other) => page.evaluate((triggerSelector, otherSelector) => {
    const box = (node) => {
      const rect = node.getBoundingClientRect();
      return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
    };
    const tips = [...document.querySelectorAll('.visual-tooltip')]
      .filter((tip) => !tip.hidden && tip.getClientRects().length)
      .map((tip) => ({ id: tip.id, side: tip.dataset.side ?? null, box: box(tip) }));
    const near = box(document.querySelector(otherSelector));
    let points = 0;
    let taken = 0;
    for (let y = Math.ceil(near.top) + 1; y < near.bottom - 1; y += 3) {
      for (let x = Math.ceil(near.left) + 1; x < near.right - 1; x += 3) {
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        points += 1;
        if (document.elementFromPoint(x, y)?.closest('.visual-tooltip')) taken += 1;
      }
    }
    return {
      box: box(document.querySelector(triggerSelector)), points, taken,
      side: tips.find((tip) => tip.id === 'action-tip')?.side ?? 'none',
      covers: tips.some(({ box: tip }) => tip.left < near.right && near.left < tip.right
        && tip.top < near.bottom && near.top < tip.bottom),
    };
  }, trigger, other);
  const place = async (selector, position) => {
    await page.evaluate(() => { document.activeElement?.blur(); scrollTo(0, 0); });
    await settle();
    if (position === 'top') {
      await page.$eval(selector, (node) => scrollBy(0, node.getBoundingClientRect().top - 12));
      await settle();
    }
    await page.focus(selector);
    await settle();
  };
  const pairRows = [];
  for (const [trigger, other] of [['#btn-hero-read', '#btn-hero-done'], ['#btn-hero-done', '#btn-hero-read']]) {
    for (const position of ['natural', 'top']) {
      await place(trigger, position);
      pairRows.push({ step: `${trigger === '#btn-hero-read' ? 'Read' : 'Done'} ${position}`, ...(await pair(trigger, other)),
        options: await pair(trigger, '#android-list-options') });
    }
  }
  const misplaced = pairRows.filter((row) => row.covers || row.taken > 0 || row.options.covers || row.options.taken > 0
    || (row.step.endsWith('top') && !(row.box.top <= 20)) || (row.step.endsWith('natural') && row.points === 0));
  check(retired && pairRows.length === 4 && !misplaced.length,
    `${label}: neither hint covers or takes taps from the other button or Reading List options ${JSON.stringify(misplaced.length ? misplaced : pairRows)}`);

  // A finger on the edge of one button nearest the other, where the other's hint used to sit.
  const tapBeside = async (target, from) => {
    const point = await page.evaluate((targetSelector, fromSelector) => {
      const near = document.querySelector(targetSelector).getBoundingClientRect();
      const far = document.querySelector(fromSelector).getBoundingClientRect();
      const middle = { x: (near.left + near.right) / 2, y: (near.top + near.bottom) / 2 };
      if (near.bottom <= far.top) return { x: middle.x, y: near.bottom - 3 };
      if (near.top >= far.bottom) return { x: middle.x, y: near.top + 3 };
      return near.right <= far.left ? { x: near.right - 3, y: middle.y } : { x: near.left + 3, y: middle.y };
    }, target, from);
    const under = await page.evaluate(({ x, y }) => {
      const hit = document.elementFromPoint(x, y);
      return hit?.closest('.visual-tooltip')?.id ?? hit?.closest('button')?.id ?? hit?.tagName ?? null;
    }, point);
    await page.touchscreen.tap(point.x, point.y);
    await settle();
    return { point, under };
  };
  await place('#btn-hero-done', 'natural');
  const shown = (await pair('#btn-hero-done', '#btn-hero-read')).side;
  const opened = await page.evaluate(() => window.__hintOpened?.length ?? 0);
  const onRead = await tapBeside('#btn-hero-read', '#btn-hero-done');
  const launched = await page.evaluate(() => window.__hintOpened?.length ?? 0) === opened + 1;
  const afterRead = await pair('#btn-hero-read', '#btn-hero-done');
  await place('#btn-hero-read', 'top');
  const before = await page.$eval('#hero-title', (node) => node.textContent);
  const onDone = await tapBeside('#btn-hero-done', '#btn-hero-read');
  const marked = await page.$eval('#hero-title', (node) => node.textContent) !== before;
  const afterDone = await pair('#btn-hero-done', '#btn-hero-read');
  check(shown === 'none' && launched && onRead.under !== 'action-tip' && !afterRead.covers
    && marked && onDone.under !== 'action-tip' && !afterDone.covers,
  `${label}: with no keyboard hint shown on a phone, a tap on Read's edge opens the reader, a tap on Done's edge marks the comic, and neither tap leaves a hint over the other button ${JSON.stringify({ shown, onRead, launched, afterRead, onDone, marked, afterDone })}`);
  console.log(`CHECKED ${label}: Read and Done hints ${JSON.stringify(pairRows.map((row) => [row.step, row.side]))}`);
}

// #864: Complete and Reopen keep keyboard focus while their completion-history save is held, and after
// another tab's write refuses it. On a narrow Android screen Complete lives in the Reading List options sheet,
// which closes as Complete is pressed and gives focus to its own trigger, so Complete is pressed
// through the sheet and Reading List options is where focus belongs while it saves. Reopen stays on the page,
// and when it succeeds the view heading takes focus, Complete being in the closed sheet. Measured on
// main in Edge phone emulation on 2026-10-26: Reopen's held and refused saves left focus on the page,
// and so did its success.
const focusTitle = (n) => `Focus fixture (2026) #${n}`;
async function completionFocusFixtures(page) {
  let state = createList(createEmptyState(), { id: 'focus', name: 'Focus fixture' });
  state = addIssuesToList(state, 'focus', [1, 2, 3, 4].map((n) => ({
    issueId: 864100 + n, title: focusTitle(n), number: String(n), seriesName: 'Focus fixture (2026)', seriesId: 864,
    digitalId: 864200 + n, url: `https://www.marvel.com/comics/issue/${864100 + n}/fixture`, source: 'manual',
  }))).state;
  await page.evaluateOnNewDocument((saved, key) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(saved));
    window.open = () => null;
    const original = window.fetch.bind(window);
    window.fetch = (input, options) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      return url.origin === location.origin ? original(input, options)
        : Promise.reject(new TypeError('Focus fixture blocks outside requests'));
    };
  }, state, KEY);
}

async function completionFocusJourney(page, label) {
  const settle = () => page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
  await page.evaluate(() => { location.hash = '#/read/focus'; });
  await page.waitForFunction(() => !document.querySelector('#view-read').hidden
    && !document.querySelector('#btn-complete-list').disabled
    && document.querySelector('#android-list-options')?.checkVisibility());
  // Every rendered frame records where focus is, so a frame with focus on the page shows up.
  await page.evaluate((key) => {
    const request = navigator.locks.request.bind(navigator.locks);
    window.__focusHold = () => new Promise((held) => {
      request(key, () => new Promise((release) => { window.__focusRelease = release; held(); }));
    });
    window.__focusFrames = null;
    const sample = () => {
      window.__focusFrames?.push(document.activeElement?.id || document.activeElement?.tagName);
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  }, LIST_HISTORY_KEY);
  const focusNow = () => page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
  // The fixed bottom bar can sit over a control, so a target is brought to the middle only when a
  // finger could not reach it where the app left it, and the tap must then reach it.
  const reachable = (selector) => page.$eval(selector, (node) => {
    const rect = node.getBoundingClientRect();
    return node.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
  });
  const press = async (selector, how) => {
    if (how === 'keyboard') {
      await page.focus(selector);
      await page.keyboard.press('Enter');
      return;
    }
    if (!await reachable(selector)) {
      await page.$eval(selector, (node) => node.scrollIntoView({ block: 'center' }));
      await settle();
    }
    check(await reachable(selector), `${label}: a tap on ${selector} reaches it`);
    await page.tap(selector);
  };
  const pressComplete = async (how) => {
    await press('#android-list-options', how);
    await page.waitForFunction(() => document.querySelector('#android-list-sheet')?.open
      && document.querySelector('#btn-complete-list').checkVisibility());
    await press('#btn-complete-list', how);
  };
  // Another tab's save while this one waits: the same records under a new write token.
  const refuse = async (selector, token) => {
    await page.evaluate((key, format, writeToken) => {
      const value = JSON.parse(localStorage.getItem(key) ?? 'null') ?? { format, version: 1, records: [] };
      localStorage.setItem(key, JSON.stringify({ ...value, writeToken }));
    }, LIST_HISTORY_KEY, LIST_HISTORY_FORMAT, token);
    await page.evaluate(() => window.__focusRelease());
    await page.waitForFunction((target) => document.querySelector('#save-report').textContent.includes('Another tab changed')
      && !document.querySelector(target).hasAttribute('aria-disabled'), {}, selector);
    await settle();
  };
  const expected = {
    'Complete held': 'android-list-options', 'Complete refused': 'android-list-options',
    'Complete succeeded': 'btn-reopen-list', 'Reopen held': 'btn-reopen-list',
    'Reopen refused': 'btn-reopen-list', 'Reopen succeeded': 'order-name',
  };
  for (const how of ['keyboard', 'tap']) {
    const rows = [];
    await page.evaluate(() => window.__focusHold());
    await pressComplete(how);
    await page.evaluate(() => { window.__focusFrames = []; });
    await settle();
    rows.push({ step: 'Complete held', focus: await focusNow() });
    await refuse('#btn-complete-list', `foreign-864-${how}-complete`);
    rows.push({ step: 'Complete refused', focus: await focusNow() });
    await page.evaluate(() => window.__focusHold());
    await pressComplete(how);
    await settle();
    await page.evaluate(() => window.__focusRelease());
    await page.waitForFunction(() => !document.querySelector('#btn-reopen-list').hidden
      && !document.querySelector('#btn-reopen-list').hasAttribute('aria-disabled'));
    await settle();
    rows.push({ step: 'Complete succeeded', focus: await focusNow() });
    await page.evaluate(() => window.__focusHold());
    await press('#btn-reopen-list', how);
    await settle();
    rows.push({ step: 'Reopen held', focus: await focusNow() });
    await refuse('#btn-reopen-list', `foreign-864-${how}-reopen`);
    rows.push({ step: 'Reopen refused', focus: await focusNow() });
    await page.evaluate(() => window.__focusHold());
    await press('#btn-reopen-list', how);
    await settle();
    await page.evaluate(() => window.__focusRelease());
    await page.waitForFunction(() => document.querySelector('#btn-reopen-list').hidden
      && !document.querySelector('#btn-complete-list').hasAttribute('aria-disabled'));
    await settle();
    rows.push({ step: 'Reopen succeeded', focus: await focusNow() });
    const frames = await page.evaluate(() => {
      const sampled = window.__focusFrames;
      window.__focusFrames = null;
      return sampled;
    });
    const wrong = rows.filter((row) => row.focus !== expected[row.step]);
    check(rows.length === 6 && !wrong.length,
      `${label} ${how}: focus stays on the command or Reading List options through a held and a refused save, and a success hands it to Reopen or the heading ${JSON.stringify(wrong.length ? wrong : rows)}`);
    check(frames.length > 0 && !frames.includes('BODY'),
      `${label} ${how}: no rendered frame from the first press to the last had focus on the page ${JSON.stringify({ frames: frames.length, onPage: frames.filter((entry) => entry === 'BODY').length })}`);
    console.log(`CHECKED ${label} ${how}: completion focus ${JSON.stringify(rows.map((row) => [row.step, row.focus]))}`);
  }
}

// #836 item 1 (UX-10): a first visit to a Reading List, with the one-time note that saving is automatic
// still showing. The note used to lead the reading card, and on a phone it was 238px tall at 360 by 800
// and put Read under the bottom bar. It now follows the card, so Read is where it would be without the
// note. Tab keeps the note's link clear of the bar, and the first Done retires the note without moving
// anything above the card.
async function saveNoticeFixtures(page, viewport) {
  await page.evaluateOnNewDocument((saved, key, educationKey, education, settings) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(saved));
    if (!localStorage.getItem(educationKey)) localStorage.setItem(educationKey, education);
    localStorage.setItem('mrt.settings', JSON.stringify(settings));
    window.open = () => null;
    const original = window.fetch.bind(window);
    window.fetch = (input, options) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      if (url.origin === location.origin) return original(input, options);
      if (url.pathname === '/v1/health') {
        return Promise.resolve(new Response('{"status":"ok"}', { headers: { 'content-type': 'application/json' } }));
      }
      return Promise.reject(new TypeError('Save notice fixture blocks outside requests'));
    };
  }, readingState(), KEY, SAVE_EDUCATION_KEY, SAVE_EDUCATION_STATE.EXPLAINING,
  { covers: viewport.covers === true, theme: viewport.theme || 'light' });
}

async function saveNoticeCheck(page, label, viewport) {
  const settle = () => page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
  await page.waitForFunction(() => !document.querySelector('#view-read').hidden
    && document.querySelector('#hero-title').textContent !== 'Nothing up next');
  await page.evaluate(() => window.scrollTo(0, 0));
  await settle();
  const measure = () => page.evaluate((educationKey) => {
    const hero = document.querySelector('#hero');
    const notice = document.querySelector('#save-education');
    const box = (node) => {
      const { top, bottom } = node.getBoundingClientRect();
      return { top: Math.round(top), bottom: Math.round(bottom), page: Math.round(top + scrollY) };
    };
    // The bar slides while focus moves, so content is measured against where it rests when shown. A modal
    // sheet hides it.
    const rail = document.querySelector('.rail-header');
    const bar = rail.getBoundingClientRect();
    const railStyle = getComputedStyle(rail);
    const barred = railStyle.position === 'fixed' && railStyle.visibility !== 'hidden' && bar.top > innerHeight / 2;
    return {
      unhidden: !notice.hidden,
      // A closed disclosure hides its body with content-visibility, which leaves client rects in place.
      shown: !notice.hidden && notice.checkVisibility(),
      inOptions: Boolean(notice.closest('#list-actions .list-actions-body')),
      hero: box(hero), notice: notice.hidden ? null : box(notice), read: box(document.querySelector('#btn-hero-read')),
      fold: barred ? Math.round(innerHeight - bar.height) : innerHeight, scrollY: Math.round(scrollY),
      education: localStorage.getItem(educationKey),
      cover: document.querySelector('#hero-img').checkVisibility(),
    };
  }, SAVE_EDUCATION_KEY);
  const first = await measure();
  check(first.unhidden && first.inOptions && !first.shown && first.cover === (viewport.covers === true),
    `${label}: a first visit keeps the save note in the closed Reading List options ${JSON.stringify(first)}`);
  if (viewport.readAbove) {
    check(first.scrollY === 0 && first.read.top >= 0 && first.read.bottom <= first.fold,
      `${label}: Read is fully visible above the bottom bar on a first visit ${JSON.stringify({ read: first.read, fold: first.fold })}`);
  }
  // A phone opens Reading List options as a sheet from its own button; a desktop window opens the
  // disclosure in the page. Either way, Tab goes on through the list's commands onto the note's link,
  // which must be in view and clear of the bottom bar (WCAG 2.4.11, focus not obscured).
  const sheet = await page.evaluate(() => document.querySelector('#android-list-options')?.checkVisibility() === true);
  if (sheet) {
    await page.$eval('#android-list-options', (node) => node.focus());
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('#android-list-sheet').open, { timeout: 5000 });
  } else {
    await page.$eval('#list-actions > summary', (node) => node.focus());
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('#list-actions').open, { timeout: 5000 });
  }
  await settle();
  const opened = await measure();
  check(opened.shown, `${label}: opening Reading List options shows the save note ${JSON.stringify({ sheet, notice: opened.notice })}`);
  const path = [];
  for (let step = 0; step < 16 && await page.evaluate(() => document.activeElement?.id) !== 'save-education-settings'; step += 1) {
    await page.keyboard.press('Tab');
    path.push(await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName));
  }
  await settle();
  const link = await page.evaluate(() => {
    const node = document.querySelector('#save-education-settings');
    const { top, bottom } = node.getBoundingClientRect();
    const rail = document.querySelector('.rail-header');
    const bar = rail.getBoundingClientRect();
    const railStyle = getComputedStyle(rail);
    const fold = railStyle.position === 'fixed' && railStyle.visibility !== 'hidden' && bar.top > innerHeight / 2
      ? innerHeight - bar.height : innerHeight;
    return { focused: document.activeElement === node, top: Math.round(top), bottom: Math.round(bottom), fold: Math.round(fold) };
  });
  check(link.focused && link.top >= 0 && link.bottom <= link.fold,
    `${label}: Tab reaches the note's Backup & settings link in view, clear of the bottom bar ${JSON.stringify({ link, path })}`);
  // Escape closes the sheet, as Back does, so the card is reachable again.
  if (sheet) {
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('#android-list-sheet').open, { timeout: 5000 });
  }
  // Done is brought to the middle first, as a reader would scroll to it, so the bar cannot take the tap.
  await page.$eval('#btn-hero-done', (node) => node.scrollIntoView({ block: 'center' }));
  await settle();
  const point = await page.$eval('#btn-hero-done', (node) => {
    const { left, top, width, height } = node.getBoundingClientRect();
    const [x, y] = [left + width / 2, top + height / 2];
    const hit = document.elementFromPoint(x, y);
    return { x, y, reached: hit === node || node.contains(hit) };
  });
  check(point.reached, `${label}: Done can be reached where it is ${JSON.stringify(point)}`);
  if (viewport.desktop) await page.mouse.click(point.x, point.y);
  else await page.touchscreen.tap(point.x, point.y);
  await page.waitForFunction(() => document.querySelector('#save-education').hidden, { timeout: 5000 });
  await settle();
  const after = await measure();
  check(after.education === SAVE_EDUCATION_STATE.COMPLETE && !after.shown && Math.abs(after.hero.page - first.hero.page) <= 1,
    `${label}: the first Done retires the note without moving the reading card ${JSON.stringify({ before: first.hero, after: after.hero, education: after.education })}`);
  console.log(`CHECKED ${label}: first-visit save note ${JSON.stringify({ notice: opened.notice, read: first.read, fold: first.fold, link })}`);
}

// #857: Home's Continue reading on a phone, opened from the bar as a reader leaving a list does. The
// Issue's Read at y 843 in a 360 by 800 portrait came from a probe server that did not answer the
// app's health path, so the notice that the local connection is missing stood 354px tall above Home.
// The native shell answers that path, as this harness's server does, and in portrait Read already
// cleared the bar. Landscape did not: at 800 by 360 the two-row head left the last 36px of Read and Done
// under it.
async function homeContinueFixtures(page, viewport) {
  const base = readingState();
  const state = viewport.listName ? {
    ...base, lists: { ...base.lists, [READING_LIST]: { ...base.lists[READING_LIST], name: viewport.listName } },
  } : base;
  await page.evaluateOnNewDocument((saved, key, educationKey, education, settings) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(saved));
    localStorage.setItem(educationKey, education);
    localStorage.setItem('mrt.settings', JSON.stringify(settings));
    window.open = () => null;
    const original = window.fetch.bind(window);
    window.fetch = (input, options) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      if (url.origin === location.origin) return original(input, options);
      if (url.pathname === '/v1/health') {
        return Promise.resolve(new Response('{"status":"ok"}', { headers: { 'content-type': 'application/json' } }));
      }
      return Promise.reject(new TypeError('Home continue fixture blocks outside requests'));
    };
  }, state, KEY, SAVE_EDUCATION_KEY, SAVE_EDUCATION_STATE.COMPLETE,
  { covers: viewport.covers === true, theme: viewport.theme || 'light' });
}

async function homeContinueCheck(page, label, viewport) {
  const name = `${label} ${viewport.theme}${viewport.listName ? ` ${viewport.nameLabel || 'two-line name'}` : ''}`;
  const settle = () => page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
  const tap = async (point) => {
    if (viewport.desktop) await page.mouse.click(point.x, point.y);
    else await page.touchscreen.tap(point.x, point.y);
  };
  // Where a finger would land on a control, and whether the control is what is there.
  const target = (selector) => page.$eval(selector, (node) => {
    const { left, top, width, height } = node.getBoundingClientRect();
    const [x, y] = [left + width / 2, top + height / 2];
    const hit = document.elementFromPoint(x, y);
    return { x, y, reached: hit === node || node.contains(hit) };
  });
  const readCount = () => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('mrt.state.v2')).read).length);
  await page.waitForSelector('#view-read:not([hidden])');
  // WebView multiplies every font size by the system font scale, viewport units included, and the
  // token stress reaches only token sizes, so large text scales the wordmark here as phone-header does.
  if (viewport.textScale) {
    await page.$eval('#home-h', (node, factor) => {
      node.style.fontSize = `${parseFloat(getComputedStyle(node).fontSize) * factor}px`;
    }, viewport.textScale);
  }
  await click(page, '.brand[data-view="home"]');
  await page.waitForSelector('#home-continue:not([hidden]) #btn-chero-done');
  await page.evaluate(() => document.fonts.ready);
  await settle();
  const measure = () => page.evaluate(() => {
    const box = (node) => {
      if (!node || !node.getClientRects().length) return null;
      const { left, top, right, bottom } = node.getBoundingClientRect();
      return { left: Math.round(left), top: Math.round(top), right: Math.round(right), bottom: Math.round(bottom) };
    };
    const reaches = (node) => {
      const { left, top, width, height } = node.getBoundingClientRect();
      const hit = document.elementFromPoint(left + width / 2, top + height / 2);
      return hit === node || node.contains(hit);
    };
    // The bar slides while the page moves, so content is measured against where it rests when shown.
    const rail = document.querySelector('.rail-header');
    const bar = rail.getBoundingClientRect();
    const barred = getComputedStyle(rail).position === 'fixed' && bar.top > innerHeight / 2;
    const head = document.querySelector('#view-home > .head');
    const headBox = head.getBoundingClientRect();
    const headStyle = getComputedStyle(head);
    const heading = document.querySelector('#home-h').getBoundingClientRect();
    const center = (headBox.left + parseFloat(headStyle.paddingLeft) + headBox.right - parseFloat(headStyle.paddingRight)) / 2;
    const read = document.querySelector('#btn-chero-read');
    const done = document.querySelector('#btn-chero-done');
    const title = document.querySelector('#chero-h');
    const card = document.querySelector('#home-continue').getBoundingClientRect();
    return {
      scrollY: Math.round(scrollY), fold: barred ? Math.round(innerHeight - bar.height) : innerHeight,
      read: box(read), done: box(done), reachRead: reaches(read), reachDone: reaches(done),
      title: { ...box(title), client: title.clientWidth, scroll: title.scrollWidth, cardRight: Math.round(card.right) },
      scrollWidth: document.documentElement.scrollWidth,
      heading: box(document.querySelector('#home-h')), toggle: box(document.querySelector('#home-updates-toggle')),
      panel: document.querySelector('#home-updates').open ? box(document.querySelector('#home-updates-panel')) : null,
      offCenter: Math.round(Math.abs((heading.left + heading.right) / 2 - center) * 10) / 10,
      offStart: Math.round(Math.abs(heading.left - (headBox.left + parseFloat(headStyle.paddingLeft))) * 10) / 10,
      leftAligned: matchMedia('(min-width: 721px)').matches,
      width: document.documentElement.clientWidth,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      focus: document.activeElement?.id || null,
    };
  });
  const opened = await measure();
  await screenshot(page, name, 'home-continue');
  // #985 moved Home's reading link notice below this card on phones. Home no longer has that notice
  // (owner, 2026-12-28), so the accessibility tree reads the card with no notice at all.
  const tree = [];
  const walk = (node) => { if (!node) return; tree.push(node); (node.children || []).forEach(walk); };
  walk(await page.accessibility.snapshot());
  const cardName = await page.$eval('#chero-h', (node) => node.textContent.trim());
  const cardAt = tree.findIndex((node) => node.role === 'heading' && node.name === cardName);
  const noticeAt = tree.findIndex((node) => node.name?.startsWith('Open in Marvel app opens a comic directly'));
  check(cardAt >= 0 && noticeAt < 0 && await page.$('#reader-closure-notice') === null,
    `${name}: the accessibility tree reads Continue reading with no reading link notice on Home ${JSON.stringify({ cardAt, noticeAt })}`);
  // #998: a word in the list's name longer than the line overflowed the heading and widened the page,
  // "presentation" to a 479px scroll width in a 317px heading at iOS's largest text in Edge. The
  // heading's box is logged at every size so normal text can be compared before and after.
  console.log(`TITLE ${name}: ${JSON.stringify({ ...opened.title, page: opened.scrollWidth, width: opened.width })}`);
  if (viewport.longWord) {
    check(opened.title.scroll <= opened.title.client && opened.title.right <= opened.title.cardRight && !opened.overflow,
      `${name}: the list name's long word wraps inside the card and the page does not scroll sideways ${JSON.stringify({ ...opened.title, page: opened.scrollWidth, width: opened.width })}`);
  }
  if (viewport.readAbove) {
    // The Issue requires Read fully visible above the bar. Done, stacked under Read on a portrait phone,
    // must start above it and take a tap there; its last 5px stay under the bar at 320 by 740.
    check(opened.scrollY === 0 && opened.read.top >= 0 && opened.read.bottom <= opened.fold && opened.reachRead
      && opened.done.top < opened.fold && opened.reachDone,
    `${name}: Home opens with Continue reading's Read fully above the bottom bar and Done starting above it, each reached by a tap ${JSON.stringify(opened)}`);
  } else {
    console.log(`LIMIT ${name}: Read ends at ${opened.read.bottom} against the bar at ${opened.fold}`);
  }
  if (!viewport.desktop) {
    const sameRow = opened.toggle.top < opened.heading.bottom && opened.toggle.bottom > opened.heading.top;
    // From 721px the wordmark starts at the content's left edge (owner, 2026-12-28); narrower, and in
    // the landscape phone's single row, where it sits between the menu and What's new, it is centered.
    const leftAligned = opened.leftAligned && !viewport.oneRow;
    const placed = leftAligned ? opened.offStart <= 1 : opened.offCenter <= 1;
    check((viewport.oneRow ? sameRow : !sameRow && opened.toggle.top >= opened.heading.bottom) && placed,
      `${name}: What's new stays ${viewport.oneRow ? 'beside' : 'under'} the ${leftAligned ? 'left-aligned' : 'centered'} wordmark ${JSON.stringify(opened)}`);
  }
  if (viewport.oneRow) {
    // What's new opens where it is, as the Windows panel below it, instead of jumping to a row of its
    // own; with large text the taller row puts the panel's end under the bar, and the page scrolls.
    // Opening clears New, which can shorten the summary and, with large text, unwrap it, so the corner
    // it is anchored by is compared, and it may narrow but not spread along its row as it used to.
    const anchored = (a, b) => !!a && !!b && a.top === b.top && a.right === b.right && a.left >= b.left - 1;
    const settled = (open) => page.waitForFunction((expected) => document.querySelector('#home-updates').open === expected,
      { timeout: 5000 }, open).then(() => true, () => false);
    const toggle = await target('#home-updates-toggle');
    await tap(toggle);
    const opening = await settled(true);
    await settle();
    const shown = await measure();
    await screenshot(page, name, 'home-updates-open');
    check(opening && toggle.reached && anchored(shown.toggle, opened.toggle) && shown.panel
      && shown.panel.top >= shown.toggle.bottom - 1 && shown.panel.left >= 0 && shown.panel.right <= shown.width
      && (viewport.textScale || shown.panel.bottom <= shown.fold) && !shown.overflow,
    `${name}: What's new opens in place, its panel inside the screen and above the bottom bar ${JSON.stringify({ opening, toggle: shown.toggle, before: opened.toggle, panel: shown.panel, fold: shown.fold })}`);
    if (opening) await tap(await target('#home-updates-close'));
    const closing = opening && await settled(false);
    const closed = await measure();
    check(closing && closed.focus === 'home-updates-toggle' && anchored(closed.toggle, opened.toggle),
      `${name}: Close restores focus to What's new where it was ${JSON.stringify({ closing, focus: closed.focus, toggle: closed.toggle })}`);
    await tap(await target('#home-updates-toggle'));
    const reopened = await settled(true);
    const replies = await page.evaluate(() => window.__androidTest.replies.length);
    await page.evaluate(() => window.__androidTest.back());
    const replied = await page.waitForFunction((count) => window.__androidTest.replies.length > count, { timeout: 5000 }, replies)
      .then(() => true, () => false);
    const backed = await page.evaluate(() => ({
      handled: window.__androidTest.replies.at(-1)?.handled,
      open: document.querySelector('#home-updates').open, focus: document.activeElement?.id || null,
    }));
    check(reopened && replied && backed.handled && !backed.open && backed.focus === 'home-updates-toggle',
      `${name}: Android Back closes What's new and restores its focus ${JSON.stringify({ reopened, replied, ...backed })}`);
  }
  // From the heading Home focuses on arrival, Tab passes What's new and reaches Read, then Done. Focus
  // keeps each clear of the bar, including where the card does not fit (WCAG 2.4.11).
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    if (document.activeElement?.id !== 'home-updates-toggle') document.querySelector('#home-h').focus({ preventScroll: true });
  });
  await settle();
  const path = [];
  for (const id of ['btn-chero-read', 'btn-chero-done']) {
    for (let step = 0; step < 5 && await page.evaluate(() => document.activeElement?.id) !== id; step += 1) {
      await page.keyboard.press('Tab');
      path.push(await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName));
    }
    await settle();
    const focused = await measure();
    const control = id === 'btn-chero-read' ? focused.read : focused.done;
    check(focused.focus === id && control.top >= 0 && control.bottom <= focused.fold,
      `${name}: Tab brings ${id === 'btn-chero-read' ? 'Read' : 'Done'} into view clear of the bottom bar ${JSON.stringify({ control, fold: focused.fold, path })}`);
  }
  if (!viewport.readAbove) {
    console.log(`CHECKED ${name}: Continue reading reached by focus ${JSON.stringify({ read: opened.read, fold: opened.fold })}`);
    return;
  }
  // Done is tapped where Home opens with it, which at 800 by 360 used to be the bar's Browse link. On a
  // phone its result is a bar above the bottom navigation (#892): it shows in full there and moves
  // nothing, except at 320 by 740, where the owner chose to scroll just enough to keep Done in view.
  // Windows keeps it inline after the card's commands, as #856 placed it. Either way Undo is tapped
  // where it shows.
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    document.activeElement?.blur();
  });
  // The Tab checks scrolled the page, which slides the bar away, and it slides back as the page
  // returns to the top. A finger meets the bar where it rests, so the tap waits for it to settle there.
  await page.waitForFunction(() => {
    const rail = document.querySelector('.rail-header');
    if (getComputedStyle(rail).position !== 'fixed') return true;
    return !rail.classList.contains('mobile-nav-hidden') && Math.abs(rail.getBoundingClientRect().bottom - innerHeight) < 1
      && !rail.getAnimations().some((animation) => animation.playState === 'running');
  }, { timeout: 5000 }).catch(() => {});
  await settle();
  const before = {
    read: await readCount(), next: await page.$eval('#chero-next', (node) => node.textContent),
    done: (await measure()).done,
  };
  const done = await target('#btn-chero-done');
  check(done.reached, `${name}: Done is reached by a tap where Home opens with it ${JSON.stringify(done)}`);
  await tap(done);
  const shown = await page.waitForSelector('#done-result button', { timeout: 5000 }).then(() => true, () => false);
  await settle();
  const placed = shown ? await page.evaluate(() => {
    const box = (node) => {
      const { left, top, right, bottom } = node.getBoundingClientRect();
      return { left: Math.round(left), top: Math.round(top), right: Math.round(right), bottom: Math.round(bottom) };
    };
    const result = document.querySelector('#done-result');
    const rail = document.querySelector('.rail-header');
    const bar = rail.getBoundingClientRect();
    const barred = getComputedStyle(rail).position === 'fixed' && bar.top > innerHeight / 2;
    return {
      follows: result.previousElementSibling?.id === 'chero-actions', position: getComputedStyle(result).position,
      read: Object.keys(JSON.parse(localStorage.getItem('mrt.state.v2')).read).length,
      result: box(result), readBox: box(document.querySelector('#btn-chero-read')), doneBox: box(document.querySelector('#btn-chero-done')),
      fold: barred ? Math.round(innerHeight - bar.height) : innerHeight, width: document.documentElement.clientWidth,
      scrollY: Math.round(scrollY), focus: document.activeElement?.id || null,
    };
  }) : { shown };
  check(shown && placed.follows && placed.read === before.read + 1,
    `${name}: a tap on Done marks the comic and offers Undo, the result following the card's commands in the page ${JSON.stringify(placed)}`);
  await screenshot(page, name, 'home-done');
  if (!shown) return;
  if (viewport.desktop) {
    check(placed.position !== 'fixed' && placed.result.top >= placed.doneBox.bottom && placed.scrollY === 0,
      `${name}: Windows keeps the result inline under the card's commands ${JSON.stringify(placed)}`);
  } else {
    const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const gap = placed.fold - placed.result.bottom;
    const same = (a, b) => ['left', 'top', 'right', 'bottom'].every((side) => Math.abs(a[side] - b[side]) <= 1);
    // At 320 by 740 the page moves by the overlap and the bar's own gap, so Done ends that gap above it.
    const moved = viewport.scrollToClear
      ? placed.scrollY > 0 && Math.abs(placed.result.top - placed.doneBox.bottom - gap) <= 1
      : placed.scrollY === 0 && same(placed.doneBox, before.done);
    check(placed.position === 'fixed' && placed.result.left >= 0 && placed.result.right <= placed.width
      && placed.result.top >= 0 && placed.result.bottom <= placed.fold && gap > 0
      && !overlaps(placed.result, placed.readBox) && !overlaps(placed.result, placed.doneBox) && moved,
    `${name}: Done's result shows in full in a bar above the bottom navigation, clear of Read and Done, ${viewport.scrollToClear ? 'the page scrolled just enough to keep Done in view' : 'with nothing moved'} ${JSON.stringify({ ...placed, before: before.done, gap })}`);
    if (viewport.scrollToClear) console.log(`SCROLL ${name}: ${placed.scrollY}px keeps Done ${gap}px clear of the result bar`);
    // Focus clears the bar by its height while it shows, so Tab on from Done never lands under it: the
    // focused control's scroll margin must cover the navigation and the bar, which the overlay measures.
    await page.$eval('#btn-chero-done', (node) => node.focus({ preventScroll: true }));
    await page.keyboard.press('Tab');
    await settle();
    const onward = await page.evaluate(() => {
      const focused = document.activeElement;
      const { left, top, right, bottom } = focused.getBoundingClientRect();
      const bar = document.querySelector('#done-result').getBoundingClientRect();
      return { focus: focused.id, top: Math.round(top), bottom: Math.round(bottom), barTop: Math.round(bar.top),
        beside: left >= bar.right || right <= bar.left, margin: parseFloat(getComputedStyle(focused).scrollMarginBottom),
        clearance: Math.round(document.querySelector('.rail-header').offsetHeight + bar.height) };
    });
    check(onward.focus === 'btn-chero-open' && onward.top >= 0 && (onward.beside || onward.bottom <= onward.barTop)
      && onward.margin >= onward.clearance,
    `${name}: Tab on from Done brings Open the list into view clear of the result bar ${JSON.stringify(onward)}`);
    // The bar gives way to the More panel while it is open.
    await click(page, '#btn-rail-toggle');
    const covered = await page.$eval('#done-result', (node) => getComputedStyle(node).visibility);
    await click(page, '#btn-rail-toggle');
    const restored = await page.$eval('#done-result', (node) => getComputedStyle(node).visibility);
    check(covered === 'hidden' && restored === 'visible',
      `${name}: the result bar gives way while More is open ${JSON.stringify({ covered, restored })}`);
  }
  const undo = await target('#done-result button');
  await tap(undo);
  await page.waitForFunction((next) => document.querySelector('#chero-next')?.textContent === next, { timeout: 5000 }, before.next)
    .catch(() => {});
  const undone = { reached: undo.reached, read: await readCount(), focus: await page.evaluate(() => document.activeElement?.id ?? null) };
  check(undone.reached && undone.read === before.read && undone.focus === 'btn-chero-done',
    `${name}: a tap on Undo where it shows puts the comic back with focus on Done ${JSON.stringify(undone)}`);
  console.log(`CHECKED ${name}: Continue reading on Home ${JSON.stringify({ read: opened.read, done: opened.done, fold: opened.fold })}`);
}

// #874: the Reading Journey milestones in the Android build, at the phone sizes and text scales the
// Issue names. A finished section's Complete badge and Done's longer result stay inside the screen, and
// the count under the completion heading stays inside its card with each word whole, its body size scaled
// with the text like every other step of the ramp.
const milestoneTitle = (n) => `Milestone fixture (2026) #${n}`;
async function milestoneFixtures(page, theme) {
  let state = createList(createEmptyState(), { id: 'journey', name: 'Milestone fixture' });
  state = addIssuesToList(state, 'journey', [1, 2, 3].map((n) => ({
    issueId: 874100 + n, title: milestoneTitle(n), number: String(n), seriesName: 'Milestone fixture (2026)', seriesId: 874,
    digitalId: 874200 + n, url: `https://www.marvel.com/comics/issue/${874100 + n}/fixture`, source: 'manual',
    collectedIn: n < 3 ? 'Book One' : 'Book Two',
  }))).state;
  state = markRead(state, 874101, true, 1000);
  await page.evaluateOnNewDocument((saved, key, chosen) => {
    // Home first, so the harness's own Home checks run on Home before the journey opens the list.
    if (!location.hash) history.replaceState(null, '', '#/home');
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(saved));
    localStorage.setItem('mrt.settings', JSON.stringify({ covers: false, filter: 'all', theme: chosen }));
    window.open = () => null;
    const original = window.fetch.bind(window);
    window.fetch = (input, options) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      return url.origin === location.origin ? original(input, options)
        : Promise.reject(new TypeError('Milestone fixture blocks outside requests'));
    };
  }, state, KEY, theme || 'light');
}

async function milestoneJourney(page, label) {
  const settle = () => page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
  await page.evaluate(() => { location.hash = '#/read/journey'; });
  await page.waitForFunction((name) => !document.querySelector('#view-read').hidden
    && document.querySelector('#hero-title').textContent === name, {}, milestoneTitle(2));
  if (!await page.$eval('#full', (node) => node.open)) await click(page, '#full > summary');
  await page.waitForSelector('#rows .row');
  await click(page, '#btn-hero-done');
  await page.waitForFunction((name) => document.querySelector('#hero-title').textContent === name, {}, milestoneTitle(3));
  // Measured and captured once the moment has settled, so the scale it starts from is not taken for the
  // layout. A transition replaced before it ends rejects its promise, and has settled all the same.
  const still = () => page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {}))));
  await still();
  await page.$eval('#done-result', (node) => node.scrollIntoView({ block: 'center' }));
  await settle();
  await screenshot(page, label, 'milestone-result');
  await page.$eval('#rows .row-group.is-done', (node) => node.scrollIntoView({ block: 'center' }));
  await settle();
  const section = await page.evaluate(() => {
    const badge = document.querySelector('#rows .row-group.is-done .rg-done');
    const result = document.querySelector('#done-result');
    return {
      badge: badge?.textContent ?? null, right: badge?.getBoundingClientRect().right ?? null,
      result: result?.querySelector('.grow')?.textContent ?? null, resultRight: result?.getBoundingClientRect().right ?? null,
      width: document.documentElement.clientWidth,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  check(section.badge === '✓Complete' && section.right <= section.width && section.resultRight <= section.width
    && section.result === `Marked ${milestoneTitle(2)} read. Section complete: Book One.` && section.overflow <= 0,
  `${label}: a finished section's badge and Done's result stay inside the screen ${JSON.stringify(section)}`);
  await screenshot(page, label, 'milestone-section');
  await page.$eval('#rows [data-key="874103"][data-act="read"]', (node) => node.click());
  await page.waitForFunction((key) => JSON.parse(localStorage.getItem(key))?.records.some((record) =>
    record.listId === 'journey' && record.completedAt) && document.querySelector('#btn-reopen-list').checkVisibility(), {}, LIST_HISTORY_KEY);
  await still();
  await page.$eval('#list-wrap-up', (node) => node.scrollIntoView({ block: 'start' }));
  await settle();
  const list = await page.evaluate(() => {
    const cheer = document.querySelector('#list-wrap-up-cheer');
    if (!cheer?.checkVisibility()) return null;
    const card = cheer.closest('#list-wrap-up').getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(cheer);
    // The text's own extent rather than the block it sits in, which is as
    // wide as the card whatever the words do.
    const box = range.getBoundingClientRect();
    let at = 0;
    const words = cheer.textContent.split(' ').map((word) => {
      range.setStart(cheer.firstChild, at);
      range.setEnd(cheer.firstChild, at + word.length);
      at += word.length + 1;
      return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
    });
    return {
      text: cheer.textContent, left: box.left, right: box.right, cardLeft: card.left, cardRight: card.right, words,
      font: parseFloat(getComputedStyle(cheer).fontSize),
      token: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--t-body')),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  // The Android overlay sets the body size and the text scale above multiplies it.
  check(list?.text === '3 of 3 read' && list.cardLeft >= 0 && list.cardRight <= page.viewport().width
    && list.left >= list.cardLeft && list.right <= list.cardRight
    && list.words.every((lines) => lines === 1) && list.font === list.token && list.overflow <= 0,
  `${label}: the completed list shows its read count inside the card, each word whole, at the scaled body size ${JSON.stringify(list)}`);
  await screenshot(page, label, 'milestone-list');
  console.log(`CHECKED ${label}: milestones ${JSON.stringify({ badge: section.right, cheer: list && [list.left, list.right, list.font] })}`);
}

// #876: progress at a glance in the Android build, at the phone sizes and text scales the Issue names.
// On the reading screen and on Home's Continue reading card the read figure is set larger than
// its words over the outlined bar; the figure clears 4.5:1 and the
// bar's fill and outline 3:1 against what is painted behind them; each screen reads its progress out
// once; and Read stays fully above the bottom bar wherever #836 and #857 hold it there.
const GLANCE = {
  hero: { count: '#hero-progress-count', bar: '#hero-progress .glance-bar', fill: '#hero-progress-fill', card: '#hero', read: '#btn-hero-read', root: '#view-read' },
  home: { count: '#chero-count', bar: '#chero-bar', fill: '#chero-fill', card: '#home-continue', read: '#btn-chero-read', root: '#home-continue' },
};
async function iosTextTokens(scale = 1) {
  const tokens = [...(await readFile(new URL('../packaging/ios/web/ios.css', import.meta.url), 'utf8'))
    .matchAll(/(--t-[\w-]+): calc\(var\(--ios-text-scale\) \* (\d+)px\)/g)];
  assert.ok(tokens.length >= 6, 'the iOS overlay still declares its text tokens');
  return tokens.map(([, name, px]) => [name, `${Number(px) * scale}px`]);
}

async function progressGlanceCheck(page, label, viewport) {
  const name = `${label} ${viewport.theme}${viewport.covers ? ' covers' : ''}`;
  const total = readingOrder.items.length;
  const still = () => page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {}))));
  const look = (scope) => page.evaluate((selectors) => {
    const count = document.querySelector(selectors.count);
    const figure = count.querySelector('.glance-n');
    const surface = selectors.card === '#hero' && matchMedia('(max-width: 700px)').matches
      ? '#reading-overview' : selectors.card;
    const card = document.querySelector(surface).getBoundingClientRect();
    const bar = document.querySelector(selectors.bar).getBoundingClientRect();
    const fill = document.querySelector(selectors.fill).getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(count);
    // Where the words end, from the text alone: a line holding nothing but the room kept for the
    // figure's next digit has no text, so the bar sitting a whole line below the last words shows it.
    const walker = document.createTreeWalker(count, NodeFilter.SHOW_TEXT);
    let wordsEnd = -Infinity;
    while (walker.nextNode()) {
      const piece = document.createRange();
      piece.selectNodeContents(walker.currentNode);
      for (const rect of piece.getClientRects()) wordsEnd = Math.max(wordsEnd, rect.bottom);
    }
    const rail = document.querySelector('.rail-header');
    const railBox = rail.getBoundingClientRect();
    const barred = getComputedStyle(rail).position === 'fixed' && railBox.top > innerHeight / 2;
    const read = document.querySelector(selectors.read).getBoundingClientRect();
    return {
      text: count.textContent, figure: figure?.textContent ?? null,
      sizes: [parseFloat(getComputedStyle(figure ?? count).fontSize), parseFloat(getComputedStyle(count).fontSize)],
      share: Math.max(0, Math.min(fill.right, bar.right) - bar.left) / bar.width, barWidth: bar.width,
      inside: [...range.getClientRects(), bar].every((rect) => rect.left >= card.left - 1 && rect.right <= card.right + 1),
      blank: Math.round(bar.top - wordsEnd), line: parseFloat(getComputedStyle(count).lineHeight),
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      read: { top: Math.round(read.top), bottom: Math.round(read.bottom) },
      fold: barred ? Math.round(innerHeight - railBox.height) : innerHeight, scrollY: Math.round(scrollY),
    };
  }, GLANCE[scope]);
  // The figure against the painted surface just left of it, and the fill and outline against the
  // surface painted in the gap above the bar, from a capture that stays on screen.
  const painted = async (scope) => {
    const spots = await page.evaluate((selectors) => {
      const count = document.querySelector(selectors.count);
      count.scrollIntoView({ block: 'center' });
      const figure = count.querySelector('.glance-n');
      const glyph = figure.getBoundingClientRect();
      const bar = document.querySelector(selectors.bar);
      const box = bar.getBoundingClientRect();
      return {
        figure: { x: Math.round(glyph.left) - 3, y: Math.round(glyph.top + glyph.height / 2) },
        gap: { x: Math.round(box.left) + 24, y: Math.round(box.top) - 2 },
        colours: [getComputedStyle(figure).color, getComputedStyle(document.querySelector(selectors.fill)).backgroundColor, getComputedStyle(bar).boxShadow],
        scrollX, scrollY,
      };
    }, GLANCE[scope]);
    await still();
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const left = Math.min(spots.figure.x, spots.gap.x);
    const top = Math.min(spots.figure.y, spots.gap.y);
    const shot = decodePng(await page.screenshot({
      clip: { x: left + spots.scrollX, y: top + spots.scrollY, width: Math.max(spots.figure.x, spots.gap.x) - left + 1, height: Math.max(spots.figure.y, spots.gap.y) - top + 1 },
      captureBeyondViewport: false,
    }));
    const rgb = (value) => (value.match(/rgba?\((\d+), (\d+), (\d+)/) ?? []).slice(1, 4).map(Number);
    const [figure, fill, outline] = spots.colours.map(rgb);
    const behindFigure = shot.pixel(spots.figure.x - left, spots.figure.y - top);
    const behindBar = shot.pixel(spots.gap.x - left, spots.gap.y - top);
    return {
      figure: ratio(figure, behindFigure), fill: ratio(fill, behindBar), outline: outline.length ? ratio(outline, behindBar) : 0,
      behindFigure, behindBar,
    };
  };
  // The tree's text in document order, joined as a screen reader reads a line made of inline pieces.
  const readings = async (scope, phrase) => {
    const snapshot = await page.accessibility.snapshot({ root: await page.$(GLANCE[scope].root), interestingOnly: false });
    const text = [];
    let bars = 0;
    const visit = (node) => {
      if (!node) return;
      if (node.role === 'StaticText') text.push(node.name);
      if (node.role === 'progressbar') bars += 1;
      for (const child of node.children ?? []) visit(child);
    };
    visit(snapshot);
    const said = text.join(' ').replace(/\s+/g, ' ');
    return { times: said.split(phrase).length - 1, bars, said };
  };

  await page.waitForSelector('#hero:not([hidden])');
  await page.waitForSelector('#hero-progress-count .glance-n');
  await page.evaluate(() => document.fonts.ready);
  await still();
  const hero = await look('hero');
  if (viewport.heroAbove) {
    check(hero.scrollY === 0 && hero.read.top >= 0 && hero.read.bottom <= hero.fold,
      `${name}: the reading screen opens with Read fully above the bottom bar, as #836 placed it ${JSON.stringify(hero)}`);
  }
  const heroOrder = await page.evaluate(() => {
    const at = (selector) => document.querySelector(selector).getBoundingClientRect();
    return { done: at('#btn-hero-done').bottom, row: at('#hero-progress').top, facts: at('#hero-facts').top,
      heroBottom: at('#hero').bottom, phone: matchMedia('(max-width: 700px)').matches,
      tops: [Math.round(at('#btn-hero-read').top), Math.round(at('#btn-hero-done').top)] };
  });
  if (viewport.doneAbove) {
    check(hero.scrollY === 0 && heroOrder.done <= hero.fold,
      `${name}: the reading screen opens with Done above the bottom bar too, as #1061 keeps it ${JSON.stringify({ hero, heroOrder })}`);
    check(heroOrder.tops[0] < heroOrder.tops[1],
      `${name}: Read and Done stack on lines of their own, as the owner chose for narrow phones on 2026-12-13 ${JSON.stringify(heroOrder)}`);
  }
  check(hero.text === `3 of ${total} read` && hero.figure === '3' && hero.sizes[0] >= hero.sizes[1] * 1.25
    && Math.abs(hero.share - 3 / total) * hero.barWidth <= 0.5 && hero.inside && !hero.overflow
    && heroOrder.row >= heroOrder.done
    && (heroOrder.phone ? heroOrder.row >= heroOrder.heroBottom : heroOrder.facts >= heroOrder.row),
  `${name}: the progress row reads 3 of ${total} read in its intended place, its figure larger than its words and its bar filled to match ${JSON.stringify({ hero, heroOrder })}`);
  check(hero.blank < hero.line, `${name}: the hero's bar follows the last line of words, with no blank line between ${JSON.stringify(hero)}`);
  const heroTree = await readings('hero', `3 of ${total} read`);
  check(heroTree.times === 1 && heroTree.bars === 0,
    `${name}: the reading screen reads its progress once, from the header ${JSON.stringify(heroTree)}`);
  const heroPaint = await painted('hero');
  check(heroPaint.figure >= 4.5 && heroPaint.fill >= 3 && heroPaint.outline >= 3,
    `${name}: on the hero the figure clears 4.5:1 and the bar's fill and outline 3:1 ${JSON.stringify(heroPaint)}`);
  // Captured where the contrast was read, with the row in the middle of the screen.
  await screenshot(page, name, 'progress-glance-hero');
  await page.evaluate(() => window.scrollTo(0, 0));

  await click(page, '.brand[data-view="home"]');
  await page.waitForSelector('#home-continue:not([hidden]) #chero-count .glance-n');
  await page.evaluate(() => document.fonts.ready);
  await still();
  const home = await look('home');
  if (viewport.homeAbove) {
    check(home.scrollY === 0 && home.read.top >= 0 && home.read.bottom <= home.fold,
      `${name}: Home opens with Continue reading's Read fully above the bottom bar, as #857 placed it ${JSON.stringify(home)}`);
  }
  check(home.text === `3 of ${total} comics read` && home.figure === '3' && home.sizes[0] >= home.sizes[1] * 1.25
    && Math.abs(home.share - 3 / total) * home.barWidth <= 0.5 && home.inside && !home.overflow,
  `${name}: Home's count reads 3 of ${total} comics read, its figure larger than its words and its bar filled to match, inside the card ${JSON.stringify(home)}`);
  check(home.blank < home.line, `${name}: Home's bar follows the last line of words, with no blank line between ${JSON.stringify(home)}`);
  const homeTree = await readings('home', `3 of ${total} comics read`);
  check(homeTree.times === 1 && homeTree.bars === 0,
    `${name}: Home reads its count once, and its bar is no progress bar of its own ${JSON.stringify(homeTree)}`);
  const homePaint = await painted('home');
  check(homePaint.figure >= 4.5 && homePaint.fill >= 3 && homePaint.outline >= 3,
    `${name}: on Home the figure clears 4.5:1 and the bar's fill and outline 3:1 ${JSON.stringify(homePaint)}`);
  await screenshot(page, name, 'progress-glance-home');
  await page.evaluate(() => window.scrollTo(0, 0));
  console.log(`CHECKED ${name}: progress at a glance ${JSON.stringify({ heroRead: hero.read, homeRead: home.read, fold: home.fold, hero: heroPaint, home: homePaint })}`);
}

async function readingActionWrapCheck(page) {
  // The fourth comic now has an app link. Advance to a real website-only comic for the longer label.
  let state = readingState();
  const next = readingOrder.items.slice(3).find((item) => !appLinkFor(item));
  assert.ok(next, 'The action wrap check needs a website-only comic');
  for (const item of readingOrder.items.slice(3, readingOrder.items.indexOf(next))) {
    state = markRead(state, item.issueId, true, 1767225600000);
  }
  await page.evaluate((key, value) => localStorage.setItem(key, JSON.stringify(value)), KEY, state);
  await page.reload({ waitUntil: 'networkidle0' });
  await route(page, 'read');
  await page.waitForSelector('#hero:not([hidden]) #btn-hero-read');
  const androidTokens = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    return ['--t-caption', '--t-body', '--t-body-lg', '--t-subtitle', '--t-title', '--t-title-lg']
      .map((name) => [name, root.getPropertyValue(name).trim()]);
  });
  await page.evaluate(() => {
    const Clock = Date;
    window.__actionWrapClock = new Clock(2026, 11, 6, 12).getTime();
    window.Date = class extends Clock {
      constructor(...args) { super(...(args.length ? args : [window.__actionWrapClock])); }
      static now() { return window.__actionWrapClock; }
    };
  });
  const profiles = [
    { name: 'Android 360x800 200%', width: 360, height: 800, tokens: androidTokens, stackLong: true },
    { name: 'iOS 390x844 AX3 tokens', width: 390, height: 844, tokens: await iosTextTokens(40 / 17) },
    { name: 'iOS 375x667 AX5 tokens', width: 375, height: 667, tokens: await iosTextTokens(53 / 17), largest: true, stackLong: true },
  ];
  for (const profile of profiles) {
    await page.setViewport({ width: profile.width, height: profile.height, isMobile: true, hasTouch: true });
    await page.evaluate(({ tokens, largest }) => {
      const root = document.documentElement;
      for (const [name, value] of tokens) root.style.setProperty(name, value);
      root.dataset.iosLargestText = largest ? 'true' : 'false';
    }, profile);
    // #1601: this comic has no app link, so the longer website action shows on both sides of the
    // old December 7, 2026 date; the date no longer changes the label.
    for (const [day, expected] of [[6, 'Find on Marvel Comics'], [7, 'Find on Marvel Comics']]) {
      await page.evaluate((date) => {
        window.__actionWrapClock = new Date(2026, 11, date, 12).getTime();
        window.dispatchEvent(new Event('focus'));
      }, day);
      await page.waitForFunction((text) => document.querySelector('#btn-hero-read')?.textContent.trim() === text, {}, expected);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const measured = await page.evaluate(() => {
        const box = (node) => {
          const rect = node.getBoundingClientRect();
          return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
        };
        const buttons = ['#btn-hero-read', '#btn-hero-done'].map((selector) => {
          const node = document.querySelector(selector);
          const bounds = node.getBoundingClientRect();
          const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
          const words = [];
          while (walker.nextNode()) {
            const text = walker.currentNode;
            for (const match of text.textContent.matchAll(/\S+/g)) {
              const range = document.createRange();
              range.setStart(text, match.index);
              range.setEnd(text, match.index + match[0].length);
              const rects = [...range.getClientRects()].filter((rect) => rect.width && rect.height);
              words.push({ word: match[0], lines: rects.length, inside: rects.every((rect) => (
                rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1
                && rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1
              )) });
            }
          }
          return { text: node.textContent.trim(), name: node.getAttribute('aria-label'), box: box(node), words };
        });
        const [read, done] = buttons;
        return { buttons, group: box(document.querySelector('#hero-primary-actions')),
          stacked: done.box.top >= read.box.bottom - 0.5,
          overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 };
      });
      const [read, done] = measured.buttons;
      const words = [...read.words, ...done.words];
      check(read.text === expected && read.name?.includes(expected) && done.text === 'Mark read'
        && words.length === expected.split(' ').length + 'Mark read'.split(' ').length
        && words.every((word) => word.lines === 1 && word.inside)
        && measured.buttons.every(({ box }) => box.width >= 48 && box.height >= 48
          && box.left >= -1 && box.right <= profile.width + 1)
        && (measured.stacked || (done.box.left >= read.box.right - 0.5 && Math.abs(done.box.top - read.box.top) < 0.5))
        && !measured.overflow,
      `${profile.name} ${expected}: every action word stays whole and inside a reachable button ${JSON.stringify(measured)}`);
      if (profile.stackLong || profile.largest) {
        check(measured.stacked, `${profile.name} ${expected}: the action row stacks rather than splitting a word ${JSON.stringify(measured)}`);
      }
      console.log(`CHECKED ${profile.name} ${expected}: ${JSON.stringify(measured)}`);
    }
  }
}

// #866: the More menu's link to the Reading List keeps the list's name on one line, and below 880px
// the shell's single column grew to fit it, so opening the menu widened the whole page. Measured on
// main in Edge phone emulation on 2026-10-26 with this 79-character name, the page reached 181px past
// the screen at 360x800, 129px at 412x915 and 690px at 360x800 with 200 per cent text tokens.
const longListTitle = 'My long-running reread of every Avengers crossover from 1963 to the present day';
async function longListNameFixtures(page) {
  let state = createList(createEmptyState(), { id: 'long', name: longListTitle });
  state = addIssuesToList(state, 'long', [1, 2].map((n) => ({
    issueId: 866100 + n, title: `Name fixture (2026) #${n}`, number: String(n), seriesName: 'Name fixture (2026)', seriesId: 866,
    digitalId: 866200 + n, url: `https://www.marvel.com/comics/issue/${866100 + n}/fixture`, source: 'manual',
  }))).state;
  await page.evaluateOnNewDocument((saved, key) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(saved));
    window.open = () => null;
    const original = window.fetch.bind(window);
    window.fetch = (input, options) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      return url.origin === location.origin ? original(input, options)
        : Promise.reject(new TypeError('Name fixture blocks outside requests'));
    };
  }, state, KEY);
}

async function longListNameMenu(page, label, viewport) {
  await page.evaluate(() => { location.hash = '#/read/long'; });
  await page.waitForFunction(() => !document.querySelector('#view-read').hidden
    && document.querySelector('#list-nav .rail-list-name'));
  await click(page, '#btn-rail-toggle');
  await page.waitForFunction(() => !document.querySelector('#sidebar-panel').hidden);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await measure(page, `${label} navigation with a 79-character list name`);
  const opened = await page.evaluate((full) => {
    const root = document.documentElement;
    const panel = document.querySelector('#sidebar-panel');
    const link = document.querySelector('#list-nav .ri');
    const text = link.querySelector('.rail-list-name');
    const style = getComputedStyle(text);
    const edges = (node) => {
      const rect = node.getBoundingClientRect();
      return { left: Math.round(rect.left * 10) / 10, right: Math.round(rect.right * 10) / 10 };
    };
    return {
      screen: root.clientWidth,
      page: root.scrollWidth,
      menu: { client: panel.clientWidth, scroll: panel.scrollWidth },
      offscreen: [...panel.querySelectorAll('a[href], button')]
        .filter((node) => node.getClientRects().length)
        .filter((node) => {
          const rect = node.getBoundingClientRect();
          return rect.left < -1 || rect.right > root.clientWidth + 1;
        })
        .map((node) => node.textContent.replace(/\s+/g, ' ').trim().slice(0, 40)),
      row: edges(link),
      name: {
        ...edges(text), client: text.clientWidth, scroll: text.scrollWidth,
        cut: text.scrollWidth > text.clientWidth, textOverflow: style.textOverflow,
        full: text.textContent === full && link.textContent.includes(full),
      },
    };
  }, longListTitle);
  check(opened.menu.scroll <= opened.menu.client + 1 && !opened.offscreen.length,
    `${label}: the open menu and every link and button in it fit the screen with a 79-character list name ${JSON.stringify(opened)}`);
  // Every phone width here is too narrow for the whole name, and landscape is wide enough for it.
  const cut = viewport.width <= 412;
  check(opened.name.cut === cut && (!cut || opened.name.textOverflow === 'ellipsis')
    && opened.name.left >= opened.row.left - 1 && opened.name.right <= opened.row.right + 1
    && opened.name.right <= opened.screen + 1 && opened.name.full,
  `${label}: the list name ${cut ? 'ends in an ellipsis' : 'shows whole'} inside its row and keeps its full text ${JSON.stringify(opened.name)}`);
  console.log(`CHECKED ${label}: menu open with a 79-character list name ${JSON.stringify({ page: opened.page, screen: opened.screen, name: [opened.name.client, opened.name.scroll] })}`);
}

// #849: the shared question dialog caps its height and scrolls inside, and initial focus goes to Cancel,
// the safe answer a destructive question needs. At 200% text on phone sizes, focusing Cancel scrolled the
// question past its own title, 454 to 802px down on main at 29349834, in the reading-data restore, its
// Undo and the saved copy, the three asked here, with the erase question #851 lengthened as a fourth.
// Each must open at its title and the start of what it says, with Cancel focused and both answers in
// view and reachable by a tap, and read to its end.
async function confirmationFixtures(page) {
  let state = createList(createEmptyState(), { id: 'questions', name: 'Question fixture' });
  state = addIssuesToList(state, 'questions', [1, 2].map((n) => ({
    issueId: 849100 + n, title: `Question fixture (2026) #${n}`, number: String(n), seriesName: 'Question fixture (2026)', seriesId: 849,
    digitalId: 849200 + n, url: `https://www.marvel.com/comics/issue/${849100 + n}/fixture`, source: 'manual',
  }))).state;
  state = createList(state, { id: 'older-guide', name: orderEntry.name, catalogId: orderEntry.id });
  state = addIssuesToList(state, 'older-guide', [order.items[0]]).state;
  await page.evaluateOnNewDocument((saved, key) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(saved));
    window.open = () => null;
    const original = window.fetch.bind(window);
    window.fetch = (input, options) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      return url.origin === location.origin ? original(input, options)
        : Promise.reject(new TypeError('Question fixture blocks outside requests'));
    };
  }, state, KEY);
}

async function confirmationQuestions(page, label, viewport) {
  await route(page, 'data');
  const names = () => page.evaluate((key) => Object.values(JSON.parse(localStorage.getItem(key)).lists).map((list) => list.name), KEY);
  const before = await names();
  // A backup that differs from what is saved, so the restore changes something and leaves an Undo.
  const backup = await page.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key));
    for (const list of Object.values(state.lists)) list.name = `${list.name} (restored copy)`;
    return JSON.stringify(state);
  }, KEY);
  const question = async (name, { focus = 'ask-cancel', order = ['ask-cancel', 'ask-ok'] } = {}) => {
    await page.waitForSelector('#ask[open]');
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const shown = await page.$eval('#ask', (dialog, minimumTarget) => {
      const view = dialog.getBoundingClientRect();
      const top = Math.max(0, view.top);
      const bottom = Math.min(innerHeight, view.bottom);
      const within = (rect) => rect.height > 0 && rect.top >= top - 0.5 && rect.bottom <= bottom + 0.5;
      const reachable = (node) => {
        const rect = node.getBoundingClientRect();
        return within(rect) && node.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
      };
      const text = document.createRange();
      text.selectNodeContents(dialog.querySelector('#ask-body'));
      const footTop = dialog.querySelector('.ask-foot').getBoundingClientRect().top;
      const clear = (rect) => within(rect) && rect.bottom <= footTop + 0.5;
      const buttons = [...dialog.querySelectorAll('.ask-foot button')].filter((button) => !button.hidden);
      const labelsFit = buttons.every((button) => {
        const bounds = button.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(button);
        const lines = [...range.getClientRects()];
        return bounds.width >= minimumTarget && bounds.height >= minimumTarget && lines.length > 0
          && lines.every((line) => line.left >= bounds.left - 0.5 && line.right <= bounds.right + 0.5
            && line.top >= bounds.top - 0.5 && line.bottom <= bounds.bottom + 0.5);
      });
      const opened = {
        scrollTop: dialog.scrollTop, overflows: dialog.scrollHeight > dialog.clientHeight + 1,
        dialogHeight: view.height, footHeight: dialog.querySelector('.ask-foot').getBoundingClientRect().height,
        titleBottom: dialog.querySelector('#ask-title').getBoundingClientRect().bottom, footTop,
        title: clear(dialog.querySelector('#ask-title').getBoundingClientRect()),
        start: clear(text.getClientRects()[0] ?? { height: 0 }),
        focus: document.activeElement?.id,
        cancel: reachable(dialog.querySelector('#ask-cancel')), confirm: reachable(dialog.querySelector('#ask-ok')),
        alternate: !dialog.querySelector('#ask-alternate').hidden && reachable(dialog.querySelector('#ask-alternate')),
        labelsFit, order: buttons.map((button) => button.id),
        danger: dialog.querySelector('#ask-ok').classList.contains('btn-danger'),
      };
      // Held in view, the answers must not hide the end of the question once it is scrolled to.
      dialog.scrollTop = dialog.scrollHeight;
      const last = [...text.getClientRects()].at(-1);
      opened.end = !!last && within(last) && last.bottom <= dialog.querySelector('.ask-foot').getBoundingClientRect().top + 0.5;
      dialog.scrollTop = 0;
      return opened;
    }, viewport.desktop ? 44 : 48);
    check(shown.scrollTop === 0 && shown.title && shown.start && shown.end && shown.focus === focus
      && shown.cancel && shown.confirm && shown.labelsFit && (!order.includes('ask-alternate') || shown.alternate)
      && JSON.stringify(shown.order) === JSON.stringify(order),
    `${label}: the ${name} question opens at its title, safe focus and its visible answers in view, and reads to its end ${JSON.stringify(shown)}`);
    // UX-31 (#830): erasing keeps nothing to go back to, so its answer alone wears the danger look; the
    // restore, its Undo and the saved copy each keep a copy.
    check(shown.danger === (name === 'erase'),
      `${label}: the ${name} answer ${name === 'erase' ? 'wears' : 'does not wear'} the danger look ${JSON.stringify(shown)}`);
    await screenshot(page, label, `question-${name}`);
    return shown;
  };
  await page.evaluate((raw) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([raw], 'question-fixture-backup.json', { type: 'application/json' }));
    const input = document.querySelector('#restore-file');
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, backup);
  const restore = await question('restore');
  // Doubled text is the case #849 was found in, so there the question must actually overflow, or the
  // checks above would pass without the dialog ever having had to scroll.
  if (viewport.textScale) check(restore.overflows, `${label}: at 200% text the restore question overflows its dialog`);
  await click(page, '#ask-ok');
  await page.waitForFunction(() => !document.querySelector('#ask').open
    && !document.querySelector('#btn-undo-restore').hidden && !document.querySelector('#btn-undo-restore').disabled);
  await click(page, '#btn-undo-restore');
  const undo = await question('undo');
  await click(page, '#ask-ok');
  await page.waitForFunction(() => !document.querySelector('#ask').open
    && !document.querySelector('#btn-undo-restore').hidden && !document.querySelector('#btn-undo-restore').disabled
    && !/Undo/.test(document.querySelector('#btn-undo-restore').textContent));
  await click(page, '#btn-undo-restore');
  const saved = await question('saved-copy');
  await click(page, '#ask-cancel');
  // The dialog drops its open attribute before its close event settles the question, and a question
  // asked in between is declined, so wait for the canceled handler to hand focus back to its button.
  await page.waitForFunction(() => !document.querySelector('#ask').open && document.activeElement?.id === 'btn-undo-restore');
  // #851 lengthened the erase question, and with the saved copy above still present it names that
  // copy too, which is the longest form the question takes when nothing is kept aside.
  await click(page, '#btn-wipe');
  const erase = await question('erase');
  const said = await page.$eval('#ask-body', (node) => node.textContent);
  check(said.includes('The saved reading-data copy will be erased too.'),
    `${label}: the erase question names the saved reading-data copy it would remove ${JSON.stringify(said)}`);
  if (viewport.textScale) check(erase.overflows, `${label}: at 200% text the erase question overflows its dialog`);
  await click(page, '#ask-cancel');
  await page.waitForFunction(() => !document.querySelector('#ask').open && !document.querySelector('#btn-wipe').disabled);
  const openSync = (kind) => page.evaluate(async (nextKind) => {
    const [{ askSyncChoice }, { cloudSyncQuestion }] = await Promise.all([
      import('/js/ask.js'), import('/js/views/cloud.js'),
    ]);
    window.__androidCloudQuestion = askSyncChoice(cloudSyncQuestion({
      kind: nextKind, quiet: false, local: { readCount: 209, lastReadAt: 1700000000000 },
      remote: { device: 'Phone', createdAt: 1700000000000, readCount: 214, lastReadAt: 1700000000000 },
      othersDiffering: 1,
    }));
  }, kind);
  await openSync('both-changed');
  const sync = await question('cloud progress', {
    focus: 'ask-alternate', order: ['ask-cancel', 'ask-alternate', 'ask-ok'],
  });
  await click(page, '#ask-cancel');
  await page.evaluate(() => window.__androidCloudQuestion);
  await openSync('remote-ahead');
  const newer = await question('newer cloud progress', {
    focus: 'ask-ok', order: ['ask-cancel', 'ask-alternate', 'ask-ok'],
  });
  await click(page, '#ask-cancel');
  await page.evaluate(() => window.__androidCloudQuestion);
  await page.evaluate(async () => {
    const [{ askConfirm }, { cloudSyncDiscardQuestion }] = await Promise.all([
      import('/js/ask.js'), import('/js/views/cloud.js'),
    ]);
    window.__androidCloudDiscard = askConfirm(cloudSyncDiscardQuestion());
  });
  const recoveryExit = await question('cloud recovery');
  if (viewport.desktop) await escapeShellDialog(page, '#ask');
  else await backDialog(page);
  check(await page.evaluate(() => window.__androidCloudDiscard) === false,
    `${label}: ${viewport.desktop ? 'Escape' : 'Android Back'} cancels the cloud recovery exit`);
  const after = await names();
  check(JSON.stringify(after) === JSON.stringify(before),
    `${label}: restoring, undoing, and declining the saved copy and the erase leaves the reading data as it was ${JSON.stringify({ before, after })}`);
  console.log(`CHECKED ${label}: questions ${JSON.stringify({ restore, undo, saved, erase, sync, newer, recoveryExit })}`);
}

// #830: the dialogs that now share the questions' shell, opened the way a reader on a phone reaches
// them, at the sizes and text scale #849 measured the questions at: the rating from an issue's details,
// the list feedback note from a completed list, the personal checklist from Reading List options, and a guide's
// Preview from the catalog. Each closes with Android Back. The list is completed only after the
// questions above, so they are asked exactly as #849 measured them.
async function shellDialogs(page, label, viewport) {
  await page.evaluate((key, format, stateKey) => {
    const list = JSON.parse(localStorage.getItem(stateKey)).lists.questions;
    localStorage.setItem(key, JSON.stringify({
      format, version: 1,
      records: [{ listId: list.id, created: list.created, catalogId: list.catalogId, completedAt: 123456, rating: null }],
    }));
  }, LIST_HISTORY_KEY, LIST_HISTORY_FORMAT, KEY);
  await page.reload({ waitUntil: 'networkidle0' });
  const readList = async () => {
    await page.evaluate(() => { location.hash = '#/read/questions'; });
    await page.waitForSelector('#view-read:not([hidden])');
  };
  const dialogs = [
    {
      name: 'rating', selector: '#issue-rating-dialog',
      async open() {
        await page.evaluate(() => { location.hash = '#/issue/849101?list=questions'; });
        await click(page, '#issue-rating-trigger');
      },
    },
    {
      name: 'list feedback', selector: '#list-feedback',
      async open() {
        await readList();
        await click(page, '#btn-list-feedback-guide');
      },
    },
    {
      name: 'personal checklist', selector: '#markdown-export',
      async open() {
        await readList();
        const sheet = await page.$('#android-list-options');
        if (sheet && await sheet.evaluate((node) => !!node.getClientRects().length)) {
          await click(page, '#android-list-options');
        } else {
          await page.evaluate(() => {
            for (const group of document.querySelectorAll('#list-actions, #list-export')) group.open = true;
          });
        }
        await click(page, '#btn-export-md');
      },
    },
    {
      // This mode's catalog holds the 20 issues of House of M, whose Preview runs past a phone's screen.
      name: 'Preview', selector: '#preview', head: true,
      async open() {
        await route(page, 'catalog');
        const opener = `#catalog-results [data-story="list:${orderEntry.id}"] [data-act="preview"]`;
        await page.waitForSelector(opener);
        // A guide's card sits in its era, which may be a closed group.
        await page.$eval(opener, (button) => {
          for (let node = button.parentElement; node; node = node.parentElement) {
            if (node.tagName === 'DETAILS') node.open = true;
          }
        });
        await click(page, opener);
        await page.waitForFunction((count) => document.querySelectorAll('#preview-body .preview-issue-link').length === count,
          {}, orderEntry.count);
      },
      // #928: the Android app runs no service worker, because its package already holds the app and every
      // Reading List, so its Preview offers no offline copy and says nothing about one. The desktop entry
      // keeps the action and its status line. This server refuses workers for that entry too, so there the
      // action reads unavailable; the desktop suite's local-server-recovery prepares a copy with the real one.
      async check() {
        const offline = await page.$eval('#preview', (node) => ({
          action: !!document.querySelector('#preview-offline [data-act="offline"]'),
          status: !!document.querySelector('#preview-offline-status [role="status"]'),
          elements: [...document.querySelectorAll('#preview-offline, #preview-offline-status')].map((found) => found.id),
          actions: node.querySelectorAll('[data-act="offline"]').length,
          words: /offline|service worker/i.test(node.innerText),
        }));
        check(viewport.desktop ? offline.action && offline.status
          : !offline.elements.length && !offline.actions && !offline.words,
        `${label}: ${viewport.desktop ? 'the desktop entry keeps Preview\'s offline action and its status line'
          : 'the Android app\'s Preview offers no offline copy and says nothing about one'} ${JSON.stringify(offline)}`);
        const difference = await page.evaluate(() => ({
          text: document.querySelector('.preview-saved-difference')?.textContent,
          action: document.querySelector('#preview-add [data-act="add-copy"]')?.textContent,
        }));
        check(difference.text?.includes('missing 19 comics') && difference.action === 'Add updated copy',
          `${label}: Preview explains the older guide and offers an updated copy ${JSON.stringify(difference)}`);
      },
      async afterMeasure() {
        const target = await page.$eval('#preview-add [data-act="add-copy"]', (node) => {
          const box = node.getBoundingClientRect();
          const x = box.left + box.width / 2;
          const y = box.top + box.height / 2;
          const hit = document.elementFromPoint(x, y);
          return { x, y, width: box.width, height: box.height, reachable: hit === node || node.contains(hit) };
        });
        check(target.reachable && target.width >= 24 && target.height >= 24,
          `${label}: updated-copy action remains reachable and has a 24px minimum target ${JSON.stringify(target)}`);
        if (!target.reachable) return;
        if (viewport.desktop) await click(page, '#preview-add [data-act="add-copy"]');
        else await page.touchscreen.tap(target.x, target.y);
        await page.waitForSelector('#preview-add [data-act="open-copy"]');
        const result = await page.evaluate((key, name) => {
          const state = JSON.parse(localStorage.getItem(key));
          const copy = Object.values(state.lists).find((list) => list.name === `${name} (copy)`);
          return { old: state.lists['older-guide'].itemIds, copy: copy?.itemIds, catalogId: copy?.catalogId };
        }, KEY, orderEntry.name);
        check(JSON.stringify(result.old) === JSON.stringify([order.items[0].issueId])
          && JSON.stringify(result.copy) === JSON.stringify(order.items.map((item) => item.issueId))
          && result.catalogId === null,
        `${label}: the action saves a separate complete copy without changing the original ${JSON.stringify(result)}`);
      },
    },
  ];
  const summary = {};
  for (const dialog of dialogs) {
    await dialog.open();
    await page.waitForSelector(`${dialog.selector}[open]`);
    await dialog.check?.();
    const measured = await measureShellDialog(page, dialog.selector);
    for (const [claim, holds, detail] of shellVerdicts(measured, dialog)) {
      check(holds, `${label}: the ${dialog.name} dialog ${claim} ${JSON.stringify(detail)}`);
    }
    // Doubled text on a phone is where a dialog runs past its screen, so there the checklist must
    // actually scroll, or the held answers above would pass without ever having been held.
    if (dialog.name === 'personal checklist' && viewport.textScale) {
      check(measured.state.overflows, `${label}: at 200% text the personal checklist overflows its dialog`);
    }
    await screenshot(page, label, `shell-${dialog.name.replace(/\s+/g, '-').toLowerCase()}`);
    await dialog.afterMeasure?.();
    // The desktop entry is the desktop build, which has no Android Back, so it closes as Windows does.
    // Either way the next dialog waits for this one's close event, not just its open attribute.
    if (viewport.desktop) await escapeShellDialog(page, dialog.selector);
    else await backDialog(page);
    summary[dialog.name] = { overflows: measured.state.overflows, footHeight: measured.state.footHeight, stops: measured.walk.length };
  }
  console.log(`CHECKED ${label}: shell dialogs ${JSON.stringify(summary)}`);
}

// #833: an issue search long enough that its 50 rendered comics run well past a phone screen.
const BAR_ISSUES = Array.from({ length: 50 }, (_, index) => ({
  id: 900400 + index + 1,
  title: `Selection bar fixture (2026) #${index + 1}`,
  seriesId: 900300,
  seriesName: 'Selection bar fixture (2026)',
  issueNumber: String(index + 1),
  digitalId: 900500 + index + 1,
}));
async function selectionBarFixtures(page, theme) {
  await page.evaluateOnNewDocument((issues, value) => {
    localStorage.setItem('mrt.settings', JSON.stringify({ covers: false, theme: value }));
    const original = window.fetch.bind(window);
    window.fetch = async (input, options) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      const json = (body) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
      if (url.pathname === '/data/catalog.json') return json({ lists: [] });
      if (url.origin !== location.origin) {
        if (url.pathname === '/v1/health') return json({ status: 'ok' });
        if (url.pathname === '/v1/search/issues') return json({ items: issues });
        throw new Error(`Unexpected fixture request: ${url.href}`);
      }
      return original(input, options);
    };
  }, BAR_ISSUES, theme);
}

// #833: Save selected comics stays in view above the bottom bar at every scroll position, keeps its
// 48px target, and the list name field stays in view with the on-screen keyboard open. The shell
// resizes the WebView for the keyboard (adjustResize, with the keyboard inset applied as padding in
// MainActivity), so the keyboard is modeled here by shortening the viewport while the field has
// focus, then scrolling it into view as the platform does. That is a model, not the keyboard.
async function selectionBarCheck(page, label, viewport) {
  const BAR = '#view-add-search .comic-builder';
  const frames = () => page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
  // A tap where the control actually is, checked first, because the bottom bar or the selection
  // bar can lie over a point that scrolling has not cleared.
  const tap = async (selector, scroll = true) => {
    if (scroll) await page.$eval(selector, (node) => node.scrollIntoView({ block: 'center' }));
    await frames();
    const point = await page.$eval(selector, (node) => {
      const r = node.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      return { x, y, reached: hit === node || node.contains(hit) || hit === node.closest('label') };
    });
    check(point.reached, `${label}: ${selector} can be tapped where it is drawn`);
    await page.touchscreen.tap(point.x, point.y);
    await frames();
  };
  const geometry = () => page.evaluate((selector) => {
    const box = (node) => {
      const { top, bottom, left, right, width, height } = node.getBoundingClientRect();
      return { top, bottom, left, right, width, height };
    };
    const reached = (node) => {
      const r = node.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return hit === node || node.contains(hit);
    };
    const bar = document.querySelector(selector);
    const nav = document.querySelector('.rail-header').getBoundingClientRect();
    const toggle = bar.querySelector('.comic-save-toggle');
    const clear = bar.querySelector('.comic-clear');
    // Each word of the two commands on one line and inside its button: the shared narrow rule
    // lets button labels break anywhere, which is what to rule out here.
    const words = [toggle, clear].flatMap((node) => {
      const bounds = node.getBoundingClientRect();
      const text = node.firstChild;
      return [...text.textContent.matchAll(/\S+/g)].map((match) => {
        const range = document.createRange();
        range.setStart(text, match.index);
        range.setEnd(text, match.index + match[0].length);
        const rects = [...range.getClientRects()].filter((rect) => rect.width && rect.height);
        return {
          word: match[0],
          whole: rects.length === 1 && rects[0].left >= bounds.left - 1 && rects[0].right <= bounds.right + 1,
        };
      });
    });
    return {
      bar: box(bar), toggle: { ...box(toggle), reached: reached(toggle) }, clear: { ...box(clear), reached: reached(clear) },
      nav: { top: nav.top, onScreen: nav.top < innerHeight - 1 },
      words, height: innerHeight, max: document.documentElement.scrollHeight - innerHeight,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    };
  }, BAR);

  await route(page, 'add-search');
  await page.type('#search-q', 'Selection');
  await page.$eval('#form-search', (form) => form.requestSubmit());
  // #1204: Top shows the comic count; the list itself is under the Comics scope.
  await page.select('#search-scope', 'comics');
  await page.waitForFunction(() => document.querySelectorAll('#search-results input[data-comic-id]').length === 50);
  check(await page.$eval(BAR, (bar) => bar.hidden), `${label}: no bar before anything is selected`);
  await tap('#search-results input[data-comic-id="900445"]');
  check(await page.evaluate((selector) => !document.querySelector(selector).hidden
    && document.querySelector(`${selector} .comic-selection-count`).textContent === '1 comic selected', BAR),
  `${label}: tapping a comic far down the list opens the bar with its count`);

  // Long enough for the bottom bar's slide and the selection bar's move with it, both 150ms.
  const settle = () => new Promise((resolve) => { setTimeout(resolve, 250); });
  // Off the checkbox, because the bottom bar steps aside while any input has focus.
  await page.evaluate(() => document.activeElement.blur());
  const { max } = await geometry();
  const positions = [];
  for (const fraction of [0, 0.5, 1, 0.5, 0]) {
    await page.evaluate((y) => window.scrollTo(0, y), Math.round(max * fraction));
    await frames();
    await settle();
    positions.push({ fraction, ...await geometry() });
  }
  const inView = (rect, height) => rect.top >= -0.5 && rect.bottom <= height + 0.5;
  check(positions.every((at) => inView(at.toggle, at.height) && at.toggle.reached && inView(at.clear, at.height) && at.clear.reached),
    `${label}: Save selected comics and Clear selection stay in view and tappable at every scroll position ${JSON.stringify(positions.map(({ fraction, toggle, clear }) => ({ fraction, toggle, clear })))}`);
  check(positions.some((at) => at.nav.onScreen) && positions.every((at) => !at.nav.onScreen || at.bar.bottom <= at.nav.top + 0.5),
    `${label}: whenever the bottom bar shows, the selection bar sits above it ${JSON.stringify(positions.map(({ fraction, bar, nav }) => ({ fraction, bar: bar.bottom, nav })))}`);
  const at = positions[0];
  check(at.toggle.width >= 47.5 && at.toggle.height >= 47.5 && at.clear.width >= 47.5 && at.clear.height >= 47.5,
    `${label}: both commands keep 48px targets ${JSON.stringify({ toggle: at.toggle, clear: at.clear })}`);
  check(at.words.every((word) => word.whole) && !at.overflow,
    `${label}: every word of both commands stays whole inside its button, with no page overflow ${JSON.stringify(at.words.filter((word) => !word.whole))}`);
  await screenshot(page, label, 'selection-bar');

  await tap(`${BAR} .comic-save-toggle`, false);
  check(await page.evaluate((selector) => document.querySelector(`${selector} .comic-save-toggle`).getAttribute('aria-expanded') === 'true'
    && document.querySelector('#search-save-panel').checkVisibility()
    && document.querySelector(selector).getBoundingClientRect().height <= innerHeight * 0.6 + 1, BAR),
  `${label}: tapping Save selected comics opens the destination form inside the bar, within its height cap`);
  await screenshot(page, label, 'selection-bar-form');
  await page.$eval('#search-list-name', (input) => input.scrollIntoView({ block: 'nearest' }));
  await tap('#search-list-name', false);
  check(await page.evaluate(() => document.activeElement?.id === 'search-list-name'),
    `${label}: tapping the list name gives it focus`);
  const keyboard = Math.round(viewport.height * (viewport.width > viewport.height ? 0.55 : 0.42));
  await page.setViewport({ width: viewport.width, height: viewport.height - keyboard, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await page.evaluate(() => document.activeElement.scrollIntoView({ block: 'nearest' }));
  await frames();
  await settle();
  const typing = await page.evaluate((selector) => {
    const field = document.activeElement;
    const bar = document.querySelector(selector);
    const r = field.getBoundingClientRect();
    const b = bar.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const nav = document.querySelector('.rail-header').getBoundingClientRect();
    return {
      field: field.id, height: innerHeight, top: r.top, bottom: r.bottom, barTop: b.top, barBottom: b.bottom,
      reached: hit === field,
      navAway: nav.top >= innerHeight - 1,
      capped: b.height <= innerHeight * 0.6 + 1,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    };
  }, BAR);
  check(typing.field === 'search-list-name' && typing.top >= Math.max(0, typing.barTop) - 0.5
    && typing.bottom <= Math.min(typing.height, typing.barBottom) + 0.5 && typing.reached
    && typing.navAway && typing.capped && !typing.overflow,
  `${label}: with the keyboard open (${keyboard}px) the list name field stays in view inside the bar ${JSON.stringify(typing)}`);
  await screenshot(page, label, 'selection-bar-keyboard');
  await page.setViewport({ ...viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  console.log(`CHECKED ${label}: selection bar at ${positions.length} scroll positions, form open and keyboard ${keyboard}px`);
}

// #810: the complete backup through the Android web layer. This harness serves the Android assets to
// desktop Edge, so its kill is a page reload: the restore's own writes survive it, which leaves the
// marked row of the recovery table. A browser-process kill, which loses them, is the desktop owner's
// complete-restore scenario, and a phone's own process kill is not simulated here.
async function completeBackupAndroidCheck(page, label) {
  const keys = ['mrt.state.v2', 'mrt.list-history.v1', 'mrt.settings', 'sidebar.collapsed', 'mrt.import.draft.v1'];
  const saved = () => page.evaluate((names) => Object.fromEntries(names.map((key) => [key, localStorage.getItem(key)])), keys);
  // The write token and the save time are minted by every save, so they differ by design.
  const readerOf = (raw) => {
    const parsed = JSON.parse(raw);
    delete parsed.writeToken;
    delete parsed.exportedAt;
    return JSON.stringify(parsed);
  };
  const nativeSave = async (selector) => {
    const sent = await page.evaluate(() => window.__androidTest.requests.length);
    await click(page, selector);
    await page.waitForFunction((count) => window.__androidTest.requests.length > count, {}, sent);
    return page.evaluate(() => {
      const request = window.__androidTest.requests.at(-1);
      window.__androidTest.reply(request, 'saved');
      return request;
    });
  };
  const pick = (text) => page.evaluate((raw) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([raw], 'recap-page-complete-backup.json', { type: 'application/json' }));
    const input = document.querySelector('#restore-complete');
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, text);
  const confirmWithReload = () => Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), click(page, '#ask-ok')]);

  await route(page, 'data');
  await page.waitForFunction(() => !document.querySelector('#btn-export-complete').disabled);
  const original = await saved();
  const exported = await nativeSave('#btn-export-complete');
  let file = null;
  try { file = JSON.parse(exported.text); } catch { /* reported below */ }
  check(exported.filename === 'recap-page-complete-backup.json' && exported.type === 'application/json'
    && file?.format === 'recap-page-complete-backup' && file.components.reader.listOrder.length === 1
    && file.components.settings.theme === 'dark' && !exported.text.includes('apiBase'),
  `${label}: the complete backup reaches the native transport as one JSON file holding every component`);

  await page.select('#opt-theme', 'light');
  await pick(exported.text);
  await page.waitForSelector('#ask[open]');
  await measure(page, `${label} complete restore question`);
  await confirmWithReload();
  await page.waitForFunction(() => document.querySelector('#complete-backup-report').textContent.includes('Complete backup restored'));
  // This harness writes its own settings at every page load, so restored settings cannot be read back
  // after the reload a restore ends in; the desktop round trip reads them.
  const restored = await saved();
  const roundTrip = {
    reader: readerOf(restored['mrt.state.v2']) === readerOf(original['mrt.state.v2']),
    history: JSON.parse(restored['mrt.list-history.v1'] ?? 'null')?.records?.length === file?.components.history.records.length,
    sidebar: restored['sidebar.collapsed'] === original['sidebar.collapsed'],
  };
  check(Object.values(roundTrip).every(Boolean),
    `${label}: a complete backup chosen in the picker restores the reading data, history and sidebar choice it holds ${JSON.stringify(roundTrip)}`);

  // A restore stopped part way, then a reload in place of the kill.
  const other = await page.evaluate(async () => {
    const { createEmptyState, createList, addIssuesToList, exportBackup } = await import('./js/lib/model.js');
    const { captureCompleteBackup } = await import('./js/lib/completeBackup.js');
    let state = createList(createEmptyState(), { id: 'android-restored', name: 'Restored on Android' });
    state = addIssuesToList(state, 'android-restored', [{ issueId: 7, title: 'Seven' }]).state;
    const map = new Map([
      ['mrt.state.v2', JSON.stringify(exportBackup(state))],
      ['mrt.settings', JSON.stringify({ covers: false, theme: 'light', filter: 'unread', readingShortcut: false, hideDescriptions: false })],
      ['sidebar.collapsed', 'true'],
    ]);
    return (await captureCompleteBackup({ storage: { getItem: (key) => map.get(key) ?? null } })).text;
  });
  // The begin makes two journal puts and each checkpoint one, so the fifth fails after three writes.
  await page.evaluate(() => {
    const real = IDBObjectStore.prototype.put;
    let count = 0;
    IDBObjectStore.prototype.put = function put(...args) {
      if (this.name === 'journal' && ++count === 5) throw new DOMException('Injected journal failure', 'UnknownError');
      return real.apply(this, args);
    };
  });
  const prior = await saved();
  await pick(other);
  await page.waitForSelector('#ask[open]');
  await click(page, '#ask-ok');
  await page.waitForFunction(() => document.querySelector('#complete-backup-report').textContent.includes('stopped part way'));
  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForFunction(() => !document.querySelector('#complete-restore-recovery').hidden, { timeout: 15000 });
  await page.$eval('#complete-restore-recovery', (node) => node.scrollIntoView({ block: 'center' }));
  await measure(page, `${label} complete restore recovery`);
  await screenshot(page, label, 'complete-restore-recovery');
  const offered = await page.evaluate(() => ({
    copy: !document.querySelector('#btn-complete-prior-copy').hidden,
    finish: !document.querySelector('#btn-complete-finish').hidden,
    prior: !document.querySelector('#btn-complete-restore-prior').hidden,
    keep: !document.querySelector('#btn-complete-keep').hidden,
    paused: document.querySelector('#save-report').textContent.includes('did not finish'),
    marker: localStorage.getItem('mrt.complete-restore.v1')?.split(':')[0] ?? null,
  }));
  check(offered.copy && offered.finish && offered.prior && !offered.keep && offered.paused && offered.marker === 'active',
    `${label}: after a reload in place of a kill, saving stays paused and recovery offers the prior copy, Finish and Restore prior data ${JSON.stringify(offered)}`);
  await route(page, 'home');
  await page.evaluate(async () => {
    const { notify } = await import('./js/main.js');
    notify('#app-report', 'Routine placement fixture.', 'warn', 'restore-placement-fixture');
  });
  const noticePlacement = await page.evaluate(() => {
    const save = document.querySelector('#save-report');
    const head = document.querySelector('#view-home > .head');
    const routine = document.querySelector('#app-report');
    return {
      paused: save.textContent.includes('did not finish'), role: save.getAttribute('role'),
      saveTop: save.getBoundingClientRect().top, headTop: head.getBoundingClientRect().top,
      routine: routine.textContent.includes('Routine placement fixture.'),
      routineTop: routine.getBoundingClientRect().top, headBottom: head.getBoundingClientRect().bottom,
    };
  });
  check(noticePlacement.paused && noticePlacement.role === 'alert' && noticePlacement.saveTop < noticePlacement.headTop
    && noticePlacement.routine && noticePlacement.routineTop >= noticePlacement.headBottom,
  `${label}: restore pause stays above Home while a routine notice stays below the head ${JSON.stringify(noticePlacement)}`);
  await route(page, 'data');
  await page.waitForFunction(() => !document.querySelector('#complete-restore-recovery').hidden);
  const copy = await nativeSave('#btn-complete-prior-copy');
  let values = null;
  try { values = JSON.parse(copy.text).values; } catch { /* reported below */ }
  check(copy.filename === 'recap-page-complete-restore-prior.json' && keys.every((key) => values?.[key] === prior[key]),
    `${label}: the exact prior copy reaches the native transport with the bytes from before the restore`);
  await click(page, '#btn-complete-finish');
  await page.waitForSelector('#ask[open]');
  await confirmWithReload();
  await page.waitForFunction(() => document.querySelector('#complete-backup-report').textContent.includes('restore is finished'));
  const finished = await saved();
  const outcome = {
    list: JSON.parse(finished['mrt.state.v2']).lists['android-restored']?.name === 'Restored on Android',
    sidebar: finished['sidebar.collapsed'] === 'true',
    marker: await page.evaluate(() => localStorage.getItem('mrt.complete-restore.v1')?.split(':')[0] ?? null),
    closed: await page.$eval('#complete-restore-recovery', (node) => node.hidden),
    saving: !(await page.$eval('#save-report', (node) => node.textContent.includes('did not finish'))),
  };
  check(outcome.list && outcome.sidebar && outcome.marker === 'done' && outcome.closed && outcome.saving,
    `${label}: Finish completes the interrupted restore exactly and saving starts again ${JSON.stringify(outcome)}`);
  console.log(`CHECKED ${label}: complete backup export, picker restore, reload recovery, prior copy and Finish`);
}

try {
  // #1286: the same isolation the desktop collected-editions owner launches with, so a provider or any
  // other outside host that slips past request interception cannot resolve or leave through a proxy.
  browser = await puppeteer.launch({ executablePath: edge, headless: !process.env.MRT_HEADED,
    args: ['--no-first-run', '--no-default-browser-check', '--no-proxy-server',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  if (onlyArgs[0] === '--only=collected-editions') {
    const { collectedEditions } = await import('./browser-collected-editions.mjs');
    const page = await browser.newPage();
    page.__origin = origin;
    const errors = [];
    const blocked = [];
    page.on('pageerror', (error) => errors.push(error.message));
    // The owner sets its own phone and wide widths; each becomes a touch device viewport on the Android
    // build, so the 1280 pass is an Android tablet rather than desktop evidence.
    const setViewport = page.setViewport.bind(page);
    page.setViewport = (viewport) => setViewport({ ...viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    await page.setViewport({ width: 360, height: 800 });
    // The Android build checks the public metadata service directly, which the first run of this owner
    // measured as two requests. That check is
    // not part of edition display, so it is answered in the page and never becomes a request the owner's
    // no-external-requests assertion would count.
    await page.evaluateOnNewDocument(() => {
      const fetch = window.fetch.bind(window);
      window.__mrtHealthStubbed = 0;
      window.fetch = (input, init) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url ?? '';
        if (url === 'https://marvel.emreparker.com/v1/health') {
          window.__mrtHealthStubbed++;
          return Promise.resolve(new Response('{"status":"ok"}', { status: 200, headers: { 'content-type': 'application/json' } }));
        }
        return fetch(input, init);
      };
    });
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== origin) {
        blocked.push(request.url());
        return request.abort('blockedbyclient');
      }
      return request.continue();
    });
    await page.goto(origin, { waitUntil: 'networkidle0' });
    const presentation = await page.evaluate(() => ({
      mobileCss: [...document.styleSheets].some((sheet) => sheet.href?.endsWith('/android/mobile.css')),
      coarse: matchMedia('(pointer: coarse)').matches,
      width: innerWidth,
    }));
    check(presentation.mobileCss && presentation.coarse && presentation.width === 360,
      `collected editions run on the Android build with touch input ${JSON.stringify(presentation)}`);
    await collectedEditions.run(page, { check: (name, ok, detail) => check(ok, `${name} ${detail ?? ''}`) });
    const providers = blocked.filter((url) => /hoopladigital\.com|libbyapp\.com/.test(new URL(url).hostname));
    const stubbed = await page.evaluate(() => window.__mrtHealthStubbed);
    console.log(`Android collected editions: ${blocked.length} outside request(s) blocked at the source page, ${providers.length} to a provider; ${stubbed} metadata health check(s) answered in the last loaded page`);
    check(blocked.every((url) => /hoopladigital\.com|libbyapp\.com/.test(new URL(url).hostname)),
      `only provider requests were attempted from the source page ${JSON.stringify(blocked)}`);
    check(errors.length === 0, `Android collected editions has no page errors: ${errors.join('; ')}`);
  }
  if (onlyArgs[0] === '--only=phone-layout') {
    const page = await browser.newPage();
    page.__origin = origin;
    for (const scenario of phoneLayoutScenarios) {
      await scenario.run(page, { check: (name, ok, detail) => check(ok, `${name} ${detail ?? ''}`) }, androidPhoneProfiles);
    }
  }
  if (onlyArgs[0] === '--only=list-revisions') {
    const page = await browser.newPage();
    page.__origin = origin;
    page.__revisionViewport = { width: 360, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 1 };
    await listRevisions.run(page, { check: (name, ok, detail) => check(ok, `${name} ${detail ?? ''}`) });
  }
  if (onlyArgs[0] === '--only=legacy-offline') {
    const page = await browser.newPage();
    page.__origin = origin;
    await legacyPackagedOrders.run(page, { check: (name, ok, detail) => check(ok, `${name} ${detail ?? ''}`) });
  }
  let viewports = ['--only=phone-layout', '--only=list-revisions', '--only=legacy-offline', '--only=collected-editions'].includes(onlyArgs[0]) ? []
    : [{ width: 360, height: 800 }, { width: 412, height: 915 }, { width: 800, height: 360 }];
  if (mobileUi) viewports.push({ width: 360, height: 800, textScale: 1.3 }, { width: 1280, height: 900 });
  if (phoneHeader) viewports = [
    { width: 320, height: 740, textScale: 2, theme: 'light' },
    { width: 360, height: 800, theme: 'light', forced: true },
    { width: 390, height: 844, theme: 'light' },
    { width: 412, height: 915, theme: 'dark' },
    { width: 800, height: 360, theme: 'light' },
    { width: 800, height: 360, textScale: 2, theme: 'dark' },
    { width: 880, height: 900, theme: 'light' },
    { width: 881, height: 900, theme: 'light' },
    { width: 1280, height: 900, desktop: true, theme: 'light' },
    { width: 390, height: 844, desktop: true, theme: 'light' },
  ];
  if (seriesReadability) viewports = [
    { width: 320, height: 740 },
    { width: 360, height: 800 },
    { width: 412, height: 915 },
    { width: 360, height: 800, textScale: 1.5 },
    { width: 360, height: 800, textScale: 2 },
    { width: 1280, height: 900, desktop: true },
  ];
  if (noteReadability) viewports = [
    { width: 320, height: 740 }, { width: 360, height: 800 }, { width: 412, height: 915 },
    { width: 320, height: 740, textScale: 1.5 },
    { width: 360, height: 800, textScale: 1.5 },
    { width: 412, height: 915, textScale: 1.5 },
    { width: 1280, height: 900, desktop: true },
  ];
  if (categoryReadability) viewports = [
    { width: 360, height: 800 },
    { width: 320, height: 740, textScale: 1.5 },
    { width: 320, height: 740, textScale: 2 },
    { width: 360, height: 800, textScale: 2 },
    { width: 412, height: 915 },
    { width: 412, height: 915, textScale: 1.5 },
    { width: 412, height: 915, textScale: 2 },
    { width: 800, height: 360 },
    { width: 800, height: 360, textScale: 2 },
    { width: 1280, height: 900, desktop: true },
    { width: 1280, height: 900, desktop: true, textScale: 1.5 },
    { width: 1280, height: 900, desktop: true, textScale: 2 },
  ];
  if (universesOnly) viewports = [
    { width: 320, height: 740, textScale: 2, theme: 'dark' },
    { width: 360, height: 800, theme: 'light' },
    { width: 390, height: 844, theme: 'dark' },
    { width: 800, height: 360, theme: 'light' },
  ];
  if (marvelAgesTarget) viewports = [
    { width: 320, height: 740 }, { width: 360, height: 800 }, { width: 412, height: 915 },
    { width: 320, height: 740, textScale: 1.5 },
    { width: 360, height: 800, textScale: 1.5 },
    { width: 412, height: 915, textScale: 1.5 },
    { width: 360, height: 800, textScale: 2 },
    { width: 1280, height: 900, desktop: true },
  ];
  if (catalogReadability) viewports = placeholderAx
    ? catalogCardProfiles.filter((profile) => ['M11', 'M16'].includes(profile.id))
    : catalogCardProfiles;
  if (storyTypesOnly) viewports = [
    { width: 1280, height: 900, desktop: true }, { width: 412, height: 915 },
  ];
  if (readingComposition) viewports = readingFactsAx
    ? readingProfiles.filter((profile) => !profile.desktop) : [...readingProfiles, ...nearEndProfiles];
  if (readingCase === 'near-end') viewports = nearEndProfiles;
  if (issuePoster) viewports = issuePosterProfiles;
  if (spotlightControls) viewports = [
    { width: 320, height: 740 },
    { width: 360, height: 800 },
    { width: 412, height: 915, theme: 'dark' },
    { width: 360, height: 800, textScale: 1.5 },
    { width: 320, height: 740, textScale: 2 },
    { width: 800, height: 360 },
    { width: 1280, height: 900, desktop: true },
  ];
  if (alignment) viewports = alignmentProfiles;
  if (doneHint) viewports = [
    { width: 412, height: 915, textScale: 2 },
    { width: 360, height: 800, textScale: 2 },
    { width: 412, height: 915 },
    { width: 360, height: 800 },
    { width: 800, height: 360 },
  ];
  if (completionFocus) viewports = [{ width: 412, height: 915 }, { width: 800, height: 360 }];
  if (milestoneMode) viewports = [
    { width: 360, height: 800, theme: 'dark' },
    { width: 360, height: 800, textScale: 2, theme: 'light' },
    { width: 320, height: 740, textScale: 2, theme: 'dark' },
    { width: 800, height: 360, theme: 'light' },
  ];
  // Read is required above the bottom bar where it fits without the note: the portrait phones at
  // normal text. In landscape and with 200% text the card alone is taller than the screen.
  if (saveNotice) viewports = [
    { width: 360, height: 800, theme: 'light', readAbove: true },
    { width: 412, height: 915, theme: 'dark', covers: true, readAbove: true },
    { width: 800, height: 360, theme: 'light' },
    { width: 360, height: 800, textScale: 2, theme: 'dark' },
    { width: 1280, height: 900, desktop: true, theme: 'light', readAbove: true },
  ];
  // Read is required fully above the bar, and Done to start above it, where the card fits: the portrait
  // phones, a taller landscape screen, and the short landscape screens #857 is about, with a list name
  // on one line, as 302 of the 316 curated names are at 800 by 360. A name on two lines, 640px of width
  // and 200% text are measured limits, where Tab must still bring each command clear of the bar. Only
  // at 320 by 740 may Done's result bar scroll the page, to keep Done in view (#892).
  if (homeContinue) viewports = [
    { width: 360, height: 800, theme: 'light', readAbove: true },
    { width: 412, height: 915, theme: 'dark', covers: true, readAbove: true },
    { width: 320, height: 740, theme: 'light', readAbove: true, scrollToClear: true },
    { width: 800, height: 600, theme: 'dark', readAbove: true },
    { width: 800, height: 360, theme: 'light', readAbove: true, oneRow: true, scrollToClear: true },
    { width: 732, height: 412, theme: 'dark', covers: true, readAbove: true, oneRow: true, scrollToClear: true },
    { width: 640, height: 360, theme: 'light', oneRow: true },
    { width: 800, height: 360, theme: 'dark', oneRow: true, listName: 'New Ultimate Universe: Single-Issue Reading Order' },
    { width: 800, height: 360, textScale: 2, theme: 'light', oneRow: true },
    { width: 360, height: 800, textScale: 2, theme: 'dark' },
    { width: 1280, height: 900, desktop: true, theme: 'light', readAbove: true },
    // #998: iOS's largest accessibility text in Edge's Android layout, as the iOS lane reproduced it,
    // Android's largest font setting, and the Windows narrow layout with a word wider than its line.
    { width: 375, height: 667, textScale: 3.117647, theme: 'light', listName: 'Phase two presentation', nameLabel: 'long-word name', longWord: true },
    { width: 360, height: 800, textScale: 2, theme: 'dark', listName: 'Phase two presentation', nameLabel: 'long-word name', longWord: true },
    { width: 320, height: 740, desktop: true, theme: 'dark', listName: 'Counterrevolutionaries reading order', nameLabel: 'Windows long-word name', longWord: true },
  ];
  // #876: the phone sizes the Issue names, with and without 200% text, and the short landscape screen
  // #857 is about. Read is held above the bar where #836 and #857 hold it at normal text. #1061: the
  // iOS overlay's own text sizes at 390 by 844, where its 14px body text once shrank the cover's reserve
  // and put Read 13px under the bar. Done opens above it too wherever the cover has grown past its 96px,
  // which a reserve held for Read alone had left 59px under the bar on iOS there. The owner's 2026-11-02
  // choices, Read and Done in one row and a compact heading on short phones, held both above the bar at
  // 360x800 and at 375x667 in both shells, where Done had opened 148px and 153px under it. On 2026-12-13
  // the owner chose full-width lines for the two on narrow phones, which the bar must still clear.
  if (progressGlance) viewports = [
    { width: 360, height: 800, theme: 'light', heroAbove: true, doneAbove: true, homeAbove: true },
    { width: 412, height: 915, theme: 'dark', covers: true, heroAbove: true, doneAbove: true, homeAbove: true },
    { width: 390, height: 844, theme: 'light', heroAbove: true, doneAbove: true, iosText: true },
    { width: 375, height: 667, theme: 'dark', heroAbove: true, doneAbove: true },
    { width: 375, height: 667, theme: 'light', heroAbove: true, doneAbove: true, iosText: true },
    { width: 800, height: 360, theme: 'dark', homeAbove: true },
    { width: 360, height: 800, textScale: 2, theme: 'dark' },
    { width: 412, height: 915, textScale: 2, theme: 'light', covers: true },
  ];
  if (longListName) viewports = [
    { width: 360, height: 800 },
    { width: 412, height: 915 },
    { width: 320, height: 740 },
    { width: 800, height: 360 },
    { width: 360, height: 800, textScale: 2 },
    { width: 412, height: 915, textScale: 2 },
  ];
  // The three sizes #849 measured at 200% text, then normal text, where a question that fits must look as
  // it always has, the short landscape one widened, and the shared desktop entry.
  if (confirmations) viewports = [
    { width: 360, height: 800, textScale: 2 },
    { width: 800, height: 360, textScale: 2 },
    { width: 320, height: 740, textScale: 2 },
    { width: 360, height: 800 },
    { width: 800, height: 360 },
    { width: 1280, height: 900, desktop: true },
  ];
  if (selectionBar) viewports = [
    { width: 360, height: 800, theme: 'light' },
    { width: 412, height: 915, theme: 'dark' },
    { width: 800, height: 360, theme: 'light' },
    { width: 360, height: 800, textScale: 2, theme: 'dark' },
    { width: 412, height: 915, textScale: 2, theme: 'light' },
    { width: 800, height: 360, textScale: 2, theme: 'dark' },
  ];
  const newsProfiles = [
    { width: 390, height: 844, theme: 'light', homeUpdates: true },
    { width: 390, height: 844, theme: 'dark', homeUpdates: true },
    { width: 390, height: 844, theme: 'light', textScale: 2, homeUpdates: true },
  ];
  if (homeUpdatesOnly) viewports = newsProfiles;
  else if (!onlyArgs.length && !noStyle) viewports.push(...newsProfiles);
  const onlyCase = process.argv.find((arg) => arg.startsWith('--case='))?.slice('--case='.length);
  if ((catalogReadability || alignment || issuePoster) && onlyCase) viewports = viewports.filter((viewport) => onlyCase.split(',').includes(viewport.id));
  const onlyViewport = process.argv.find((arg) => arg.startsWith('--viewport='))?.slice('--viewport='.length);
  if (onlyViewport) viewports = viewports.filter((viewport) => (
    `${viewport.width}x${viewport.height}${viewport.textScale ? `@${viewport.textScale}` : ''}` === onlyViewport
  ));
  assert.ok(viewports.length || ['--only=phone-layout', '--only=list-revisions', '--only=legacy-offline', '--only=collected-editions'].includes(onlyArgs[0]), `Unknown viewport: ${onlyViewport}`);
  if (placeholderAx) assert.deepEqual(viewports.map((profile) => profile.id), ['M11', 'M16'],
    'Placeholder AX proof requires exactly M11 and M16');
  for (const viewport of viewports) {
    const homeUpdates = viewport.homeUpdates === true;
    const failuresBefore = failures.length;
    root = resolve(viewport.desktop ? 'src' : ANDROID_ASSET_DIR);
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    const errors = [];
    let appLookups = 0;
    let metadataLookups = 0;
    const browserIntents = [];
    const imageRequests = [];
    page.on('pageerror', (error) => { errors.push(error.message); console.error(error.message); });
    await page.setViewport({ ...viewport, isMobile: !viewport.desktop, hasTouch: !viewport.desktop, deviceScaleFactor: 1 });
    if (mobileUi && viewport.width === 800 && viewport.height === 360) await holdMobileMediaCallbacks(page);
    if (seriesReadability) await seriesFixtures(page);
    if (noteReadability) await noteFixtures(page);
    if (readingComposition) await readingFixtures(page, viewport);
    if (issuePoster) await issuePosterFixtures(page, viewport);
    if (alignment) await alignmentFixtures(page, viewport);
    if (categoryReadability || marvelAgesTarget || catalogReadability || spotlightControls || storyTypesOnly) await categoryFixtures(page);
    if (doneHint) await doneHintFixtures(page);
    if (completionFocus) await completionFocusFixtures(page);
    if (milestoneMode) await milestoneFixtures(page, viewport.theme);
    if (saveNotice) await saveNoticeFixtures(page, viewport);
    if (homeContinue || progressGlance) await homeContinueFixtures(page, viewport);
    if (longListName) await longListNameFixtures(page);
    if (confirmations) await confirmationFixtures(page);
    if (selectionBar) await selectionBarFixtures(page, viewport.theme);
    if (spotlightControls || phoneHeader || homeUpdates || storyTypesOnly) {
      await page.evaluateOnNewDocument((theme) => {
        localStorage.setItem('mrt.settings', JSON.stringify({ covers: false, theme }));
      }, viewport.theme || 'light');
    }
    await page.setRequestInterception(true);
    let harnessReload = false;
    page.on('request', (request) => {
      if (launcherOnly && request.isNavigationRequest() && new URL(request.url()).origin !== origin) {
        browserIntents.push(request.url());
        return request.respond({ status: 204 });
      }
      if (launcherOnly && request.url() === 'https://marvel.emreparker.com/v1/issues/52986') {
        metadataLookups++;
        return request.respond({
          status: 200, contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ digitalId: 38811 }),
        });
      }
      if (homeUpdates && new URL(request.url()).origin !== origin) return request.abort();
      if (universesOnly && request.url() === 'https://marvel.emreparker.com/v1/health') {
        return request.respond({
          status: 200, contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ status: 'ok' }),
        });
      }
      // Every request is counted, not deduplicated, so a second fetch of one cover shows.
      if (issuePoster && new URL(request.url()).host === 'i.annihil.us') {
        imageRequests.push(request.url());
        return request.respond({ status: 200, contentType: 'image/svg+xml', body: POSTER_COVER_SVG });
      }
      // harnessReload: reloading a page that shows a cover makes Edge re-request it as type other
      // with max-age=0 rather than image, measured on the reload below. That request is the
      // harness's own doing, so it is answered like any cover; the app's requests keep the rule.
      if (((readingComposition || placeholderAx || saveNotice || homeContinue || progressGlance)
        && (request.resourceType() === 'image' || viewport.nearEnd || harnessReload)
        || storyTypesOnly) && new URL(request.url()).host === 'i.annihil.us') {
        return request.respond({
          status: 200, contentType: 'image/svg+xml',
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="#73579b"/><path d="M0 300L200 0" stroke="#fff" stroke-width="8"/></svg>',
        });
      }
      if ((seriesReadability || noteReadability || categoryReadability || universesOnly || marvelAgesTarget || catalogReadability || readingComposition || spotlightControls || alignment || selectionBar || saveNotice || homeContinue || progressGlance || issuePoster || storyTypesOnly) && new URL(request.url()).origin !== origin
        // A stylesheet's data: mask is drawn in place and never leaves the device.
        && new URL(request.url()).protocol !== 'data:') {
        failures.push(`Unexpected external request: ${request.url()}`);
        return request.abort();
      }
      if (request.url().startsWith('https://bifrost.marvel.com/')) {
        appLookups++;
        return request.respond({
          status: 200, contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: JSON.stringify({ data: { dynamicQueryOrError: { entity: {
            contents: [],
          } } } }),
        });
      }
      if (request.url().startsWith(origin)) {
        if (catalogReadability && new URL(request.url()).pathname === '/__catalog-cover.svg') {
          return request.respond({
            status: 200, contentType: 'image/svg+xml',
            body: '<svg xmlns="http://www.w3.org/2000/svg" width="92" height="138"><rect width="92" height="138" fill="#73579b"/><path d="M0 138L92 0" stroke="#fff" stroke-width="4"/></svg>',
          });
        }
        if (request.url().endsWith('/data/catalog.json')) {
          return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify(mobileUi || phoneHeader || homeUpdates || categoryReadability || universesOnly || marvelAgesTarget || catalogReadability || spotlightControls || alignment || issuePoster || storyTypesOnly || viewport.nearEnd ? catalog : singleListCatalog(catalog, orderEntry)) });
        }
        return request.continue();
      }
      return request.respond({
        status: 200, contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ status: 'ok', ...order.items[0], items: [], data: [] }),
      });
    });
    await page.evaluateOnNewDocument((key, id) => {
      // #1317: Home offers What's new only after an update, so every profile starts as an updated
      // install that has not opened this batch. A fresh install keeps it off Home.
      if (id !== null && localStorage.getItem(key) === null) localStorage.setItem(key, String(id - 1));
    }, HOME_UPDATES_SEEN_KEY, homeUpdatesContent.batch?.id ?? null);
    await page.evaluateOnNewDocument((reading, spotlight, nearEnd) => {
      if (!spotlight) localStorage.setItem('mrt.settings', JSON.stringify(reading ? { covers: nearEnd, theme: 'light' } : { covers: false }));
      window.addEventListener('load', () => {
        const channel = new MessageChannel();
        const harness = { requests: [], replies: [], autoSave: true };
        window.__androidTest = harness;
        harness.reply = (request, status) => channel.port1.postMessage(JSON.stringify({
          v: 1, kind: 'save-result', id: request.id, status, message: 'Test document-provider failure.',
        }));
        harness.back = () => channel.port1.postMessage(JSON.stringify({ v: 1, kind: 'back', id: 'back-check' }));
        channel.port1.onmessage = (event) => {
          const message = JSON.parse(event.data);
          if (message.kind === 'save') {
            harness.requests.push(message);
            if (harness.autoSave) harness.reply(message, 'saved');
          } else if (message.kind === 'cloud') {
            // A dormant build: native answers every cloud request 404 with no body, and the page then
            // hides the card. Kept apart from replies, which the back checks read from the end.
            harness.cloud = [...(harness.cloud || []), message];
            channel.port1.postMessage(JSON.stringify({ v: 1, kind: 'cloud-result', id: message.id, status: 404, body: null }));
          } else harness.replies.push(message);
        };
        window.dispatchEvent(new MessageEvent('message', {
          data: 'recap:connect:v1', origin: '', source: null, ports: [channel.port2],
        }));
      });
    }, readingComposition, spotlightControls || alignment || phoneHeader || homeUpdates || selectionBar || milestoneMode || saveNotice || homeContinue || progressGlance || issuePoster || storyTypesOnly, viewport.nearEnd === true);
    await page.goto(origin, { waitUntil: 'networkidle0' });
    const fresh = await page.evaluate((key) => {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
      return {
        homeShown: !document.querySelector('#view-home').hidden,
        hash: location.hash,
        active: saved && Object.hasOwn(saved.lists ?? {}, saved.active ?? '') ? saved.active : null,
      };
    }, KEY);
    check(fresh.homeShown, `${viewport.width}x${viewport.height}: a fresh launch opens Home even with a saved active Reading List (${JSON.stringify(fresh)})`);
    // The modes below were written when a launch resumed the active list, so the fixture's list is
    // reopened by its own address. A reload of that address is how a reader returns to it, and it
    // leaves one history entry, as the old resume did, so the Back checks count the same entries.
    if (fresh.active) {
      await page.evaluate((id) => history.replaceState(null, '', `#/read/${encodeURIComponent(id)}`), fresh.active);
      harnessReload = true;
      await page.reload({ waitUntil: 'networkidle0' });
      harnessReload = false;
    }
    if (touchFeedback) {
      await touchFeedbackCheck(page, check, `${viewport.width}x${viewport.height} Android assets`);
      check(errors.length === 0, `touch feedback has no page errors: ${errors.join('; ')}`);
      await context.close();
      continue;
    }
    if (alignment) viewport.logoBase = await page.$eval('#home-h', (node) => parseFloat(getComputedStyle(node).fontSize));
    if (spotlightCase === 'geometry') await spotlightGeometryCheckpoint(page, 'unscaled postboot');
    if (viewport.textScale) {
      await page.evaluate((scale) => {
        for (const name of ['--t-caption', '--t-body', '--t-body-lg', '--t-subtitle', '--t-title', '--t-title-lg']) {
          const value = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
          document.documentElement.style.setProperty(name, `${value * scale}px`);
        }
      }, viewport.textScale);
    }
    if (viewport.iosText) {
      const tokens = await iosTextTokens();
      await page.evaluate((pairs) => {
        for (const [name, value] of pairs) document.documentElement.style.setProperty(name, value);
      }, tokens);
    }
    if (alignment && viewport.textScale) {
      await page.$eval('#home-h', (node, font) => { node.style.fontSize = `${font}px`; }, viewport.logoBase * viewport.textScale);
    }
    if (spotlightCase === 'geometry') await spotlightGeometryCheckpoint(page, 'after existing text scaling');
    const label = `${viewport.width}x${viewport.height}${viewport.textScale ? ` ${viewport.textScale * 100}% text` : ''}${viewport.iosText ? ' iOS text' : ''}`;
    const navigationToggle = await page.$eval('#btn-rail-toggle', (node) => {
      const { width, height } = node.getBoundingClientRect();
      return {
        labelVisible: !!node.querySelector('.rail-toggle-label').getClientRects().length,
        iconVisible: !!node.querySelector('svg').getClientRects().length,
        name: node.getAttribute('aria-label'), controls: node.getAttribute('aria-controls'),
        width, height,
      };
    });
    // #909: the narrow navigation's More shows its label on Android as on the desktop entry; wide, the
    // sidebar toggle is its icon and name on both.
    check(navigationToggle.labelVisible === (viewport.width <= 880),
      `${label}: narrow navigation shows its More label on Android and desktop alike; wide keeps its icon`);
    if (phoneHeader && viewport.width <= 880) {
      const weights = await page.evaluate(() => [
        document.querySelector('.rail-toggle-label'),
        document.querySelector('.rail-header [data-view="library"] span'),
        document.querySelector('.rail-header [data-view="add"] span'),
      ].map((node) => node ? getComputedStyle(node).fontWeight : null));
      check(weights.every((weight) => weight === '400'),
        `${label}: More, Library and Search labels have the same regular weight ${JSON.stringify(weights)}`);
    }
    // The narrow toggle opens the bottom bar's More panel, so main.js names it More, as the
    // shared browser suite asserts. Each property is named on failure so a miss says which one.
    const navigationMisses = [
      !navigationToggle.iconVisible && 'icon hidden',
      navigationToggle.controls !== 'sidebar-panel' && `controls ${navigationToggle.controls}`,
      !(viewport.width <= 880 ? navigationToggle.name === 'More'
        : /^(Expand|Collapse) sidebar$/.test(navigationToggle.name)) && `name ${navigationToggle.name}`,
      !(viewport.desktop || (navigationToggle.width >= 48 && navigationToggle.height >= 48))
        && `target ${navigationToggle.width}x${navigationToggle.height}`,
    ].filter(Boolean);
    check(!navigationMisses.length,
      `${label}: navigation retains its icon, accessible name, controlled panel and touch target (${navigationMisses.join('; ')})`);
    const compactHome = !viewport.desktop && viewport.width <= 880;
    const homeBranding = await page.evaluate((key) => {
      const heading = document.querySelector('#home-h');
      const tagline = document.querySelector('.home-action');
      const brand = document.querySelector('.brand[data-view="home"]');
      const mark = brand.querySelector('.mark');
      const bounds = mark.getBoundingClientRect();
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
      return {
        homeShown: !document.querySelector('#view-home').hidden,
        resumed: {
          hash: location.hash, active: saved?.active ?? null,
          saved: Object.hasOwn(saved?.lists ?? {}, saved?.active ?? ''),
          readShown: !document.querySelector('#view-read').hidden,
        },
        heading: heading.textContent, transform: getComputedStyle(heading).transform,
        taglinePresent: !!tagline,
        homeName: brand.getAttribute('aria-label'),
        marker: getComputedStyle(brand, '::before').content,
        iconLoaded: mark.complete && mark.naturalWidth > 0 && mark.naturalHeight > 0,
        iconWidth: bounds.width, iconHeight: bounds.height,
        iconInside: (() => {
          const box = brand.getBoundingClientRect();
          return bounds.left >= box.left && bounds.right <= box.right
            && bounds.top >= box.top && bounds.bottom <= box.bottom;
        })(),
      };
    }, KEY);
    // The harness reopens the fixture's active Reading List after launch, so a mode whose fixture
    // saves one stands on that list's reading view, where Home has no box. Edge then reports the
    // masthead's transform as none whatever its rule says (#882). The masthead is checked wherever
    // the page is on Home. Elsewhere the check is that the reopened list is the only reason Home is
    // hidden, so a mode that lands anywhere else still fails here.
    if (homeBranding.homeShown) {
      check(homeBranding.heading === 'Recap Page' && homeBranding.transform === 'none'
        && !homeBranding.taglinePresent && homeBranding.homeName === 'Home',
      `${label}: Home keeps its heading name and Home link without the retired tagline (${JSON.stringify(homeBranding)})`);
    } else {
      const route = parseRoute(homeBranding.resumed.hash);
      check(homeBranding.resumed.saved && homeBranding.resumed.readShown
        && route?.view === 'read' && route.listId === homeBranding.resumed.active,
      `${label}: Home is hidden only because the harness reopened the fixture's active Reading List (${JSON.stringify(homeBranding.resumed)})`);
    }
    // At 880px and below the brand is a bottom-bar destination, and styles.css sizes its mark
    // with the other bar icons at 20px; wider windows keep the 28px rail mark.
    const markSize = viewport.width <= 880 ? 20 : 28;
    const markMisses = [
      !homeBranding.iconLoaded && 'not loaded',
      (homeBranding.iconWidth !== markSize || homeBranding.iconHeight !== markSize)
        && `size ${homeBranding.iconWidth}x${homeBranding.iconHeight}, expected ${markSize}`,
      !homeBranding.iconInside && 'clipped by its control',
    ].filter(Boolean);
    check(!markMisses.length, `${label}: the full app icon remains visible (${markMisses.join('; ')})`);
    check(!compactHome || homeBranding.marker === 'none',
      `${label}: the compact brand has no stray selected-page stripe`);
    if (homeUpdates) {
      await homeUpdatesCheck(page, `${label} ${viewport.theme}`);
      check(errors.length === 0, `${label}: Home updates page errors ${errors.join('; ')}`);
      console.log(`CHECKED ${label} ${viewport.theme}: Home updates layout and actual bridge Back`);
      await context.close();
      continue;
    }
    if (phoneHeader) {
      const sharedCopy = await page.evaluate(() => {
        const footer = document.querySelector('.app-footer');
        return {
          recommendation: !!document.querySelector('#view-home [data-category="timeline"]')?.textContent.includes('Recommended journey'),
          // Home's start actions and the footer About became native hash links so browser
          // navigation gestures work, so both are found as links; buttons are still collected
          // so an extra start action of either kind is reported.
          startActions: [...document.querySelectorAll('#home-first-run :is(a[href], button)')]
            .map((action) => action.textContent.trim()),
          footer: footer.textContent.replace(/\s+/g, ' ').trim(),
          expectedFooter: `Unofficial fan project. Comic details and links only. \u00a9 ${new Date().getFullYear()} MARVEL`,
          footerHeight: footer.getBoundingClientRect().height,
          aboutAction: !!footer.querySelector('a[href="#/about"][data-view="about"]'),
        };
      });
      // Each property is named on failure, as the navigation and mark checks above do, so a miss
      // says which measurement disagreed rather than only that the combined check did.
      const homeMisses = [
        !sharedCopy.recommendation && 'Modern Timeline recommendation missing',
        sharedCopy.startActions.length !== 0
          && `start actions ${JSON.stringify(sharedCopy.startActions)}`,
      ].filter(Boolean);
      check(!homeMisses.length,
        `${label}: every platform keeps Home focused on Modern Timeline and Add without a Setup recommendation (${homeMisses.join('; ')})`);
      const footerMisses = [
        sharedCopy.footer !== sharedCopy.expectedFooter
          && `footer ${JSON.stringify(sharedCopy.footer)}, expected ${JSON.stringify(sharedCopy.expectedFooter)}`,
        !sharedCopy.aboutAction && 'About link to #/about missing',
      ].filter(Boolean);
      check(!footerMisses.length,
        `${label}: every platform keeps only the requested footer text and its About action (${footerMisses.join('; ')})`);
      if (!viewport.desktop && !viewport.textScale && viewport.width >= 360 && viewport.width <= 412) {
        check(sharedCopy.footerHeight <= 90,
          `${label}: the compact footer is at most 90px tall (${sharedCopy.footerHeight})`);
      }
      if (failures.length > failuresBefore) {
        await context.close();
        break;
      }
      if (!viewport.desktop) await measure(page, `${label} phone header`);
      await homeWordmarkCheck(page, label, viewport);
      await phoneHeaderCheck(page, label, viewport);
      check(errors.length === 0, `${label}: page errors ${errors.join('; ')}`);
      console.log(`CHECKED ${label}${viewport.desktop ? ' desktop' : ''}: phone header and Home branding`);
      await context.close();
      continue;
    }
    if (universesOnly) {
      await universesCheck(page, label);
      check(errors.length === 0, `${label}: Universe page errors ${errors.join('; ')}`);
      await context.close();
      if (failures.length > failuresBefore) break;
      continue;
    }
    if (alignment) {
      if (alignmentMutation) {
        await page.evaluate(() => {
          const sheet = [...document.styleSheets].find((entry) => entry.href?.endsWith('/android/mobile.css'));
          const media = [...sheet.cssRules].find((rule) => rule instanceof CSSMediaRule && rule.conditionText === '(max-width: 880px)');
          const rule = [...media.cssRules].find((entry) => entry.selectorText === '#view-home > .head');
          if (rule.style.justifyContent !== 'center') throw new Error('Mutation requires the actual Home centering declaration');
          rule.style.removeProperty('justify-content');
        });
      }
      await alignmentCheck(page, viewport);
      check(errors.length === 0, `${viewport.id}: page errors ${errors.join('; ')}`);
      await context.close();
      if (failures.length > failuresBefore) break;
      continue;
    }
    if (spotlightControls) {
      try {
        await spotlightControlCheck(page, viewport);
      } catch (error) {
        const diagnostics = await spotlightSnapshot(page);
        spotlightEvidence.push({ label, error: error.message, stack: error.stack, diagnostics, pageErrors: errors });
        console.error(`SPOTLIGHT INTERRUPTED ${JSON.stringify(spotlightEvidence.at(-1))}`);
        check(false, `${label}: spotlight scenario completed (${error.message})`);
      }
      check(errors.length === 0, `${label}: page errors ${errors.join('; ')}`);
      await context.close();
      if (failures.length > failuresBefore) break;
      continue;
    }
    if (issuePoster) {
      await issuePosterCheck({ page, profile: viewport, check, imageRequests });
      check(errors.length === 0, `${viewport.id}: page errors ${errors.join('; ')}`);
      await context.close();
      continue;
    }
    if (readingComposition) {
      await readingCompositionCheck(page, viewport);
      if (readingFactsAx) assert.deepEqual(errors, [], `${viewport.id}: no page errors`);
      else check(errors.length === 0, `${viewport.id}: page errors ${errors.join('; ')}`);
      await context.close();
      continue;
    }
    if (catalogReadability) {
      await catalogCardReadability({ page, viewport, catalog, check, route, click, placeholderAx });
      check(errors.length === 0, `${viewport.id}: page errors ${errors.join('; ')}`);
      await context.close();
      continue;
    }
    if (marvelAgesTarget) {
      await marvelAgesTouchTarget(page, label, viewport);
      await eraTileAccents(page, label);
      check(errors.length === 0, `${label}: page errors ${errors.join('; ')}`);
      await context.close();
      continue;
    }
    if (doneHint) {
      await doneHintGeometry(page, label);
      check(errors.length === 0, `${label}: page errors ${errors.join('; ')}`);
      await context.close();
      continue;
    }
    if (completionFocus) {
      await completionFocusJourney(page, label);
      check(errors.length === 0, `${label}: page errors ${errors.join('; ')}`);
      await context.close();
      continue;
    }
    if (saveNotice) {
      await saveNoticeCheck(page, label, viewport);
      check(errors.length === 0, `${label}: page errors ${errors.join('; ')}`);
      await context.close();
      continue;
    }
    if (homeContinue) {
      await homeContinueCheck(page, label, viewport);
      check(errors.length === 0, `${label}: page errors ${errors.join('; ')}`);
      await context.close();
      continue;
    }
    if (progressGlance) {
      await progressGlanceCheck(page, label, viewport);
      if (viewport.width === 360 && viewport.height === 800 && viewport.textScale === 2) await readingActionWrapCheck(page);
      check(errors.length === 0, `${label}: page errors ${errors.join('; ')}`);
      await context.close();
      continue;
    }
    if (milestoneMode) {
      await milestoneJourney(page, `${label} ${viewport.theme}`);
      check(errors.length === 0, `${label}: page errors ${errors.join('; ')}`);
      await context.close();
      continue;
    }
    if (longListName) {
      await longListNameMenu(page, label, viewport);
      check(errors.length === 0, `${label}: page errors ${errors.join('; ')}`);
      await context.close();
      continue;
    }
    if (confirmations) {
      await confirmationQuestions(page, label, viewport);
      await shellDialogs(page, label, viewport);
      check(errors.length === 0, `${label}: page errors ${errors.join('; ')}`);
      await context.close();
      continue;
    }
    if (selectionBar) {
      await selectionBarCheck(page, `${label} ${viewport.theme}`, viewport);
      check(errors.length === 0, `${label}: page errors ${errors.join('; ')}`);
      await context.close();
      continue;
    }
    if (categoryReadability) {
      await categoryLabelReadability(page, label, viewport);
      check(errors.length === 0, `${label}: page errors ${errors.join('; ')}`);
      await context.close();
      continue;
    }
    if (storyTypesOnly) {
      await storyTypesDropdowns(page, viewport, label);
      check(errors.length === 0, `${label}: page errors ${errors.join('; ')}`);
      await context.close();
      continue;
    }
    if (noteReadability) {
      await issueNoteReadability(page, label, !!viewport.desktop);
      check(errors.length === 0, `${label}: page errors ${errors.join('; ')}`);
      await context.close();
      continue;
    }
    if (seriesReadability) {
      await seriesResultReadability(page, label, !!viewport.desktop, viewport.textScale || 1);
      check(errors.length === 0, `${label}: page errors ${errors.join('; ')}`);
      await context.close();
      continue;
    }
    if (launcherOnly) {
      const before = await page.evaluate(() => localStorage.getItem('mrt.state.v2'));
      // #1601: only a verified app viewer leaves for one comic; every other reference, an old
      // Marvel Unlimited bookmark included, opens the website without a metadata lookup.
      for (const [mode, query, expected, lookups] of [
        ['app', 'a=18255&r=comics', 'https://www.marvelcomicsapp.com/viewer/18255', 0],
        ['legacy-known', 'd=38811&r=unlimited', 'https://www.marvelcomicsapp.com/', 0],
        ['legacy-lookup', 'i=52986&r=unlimited', 'https://www.marvelcomicsapp.com/', 0],
        ['known', 'd=38811&r=comics', 'https://www.marvelcomicsapp.com/', 0],
        ['unknown', 'i=52986&r=comics', 'https://www.marvelcomicsapp.com/', 0],
      ]) {
        browserIntents.length = 0;
        metadataLookups = 0;
        const handoff = page.waitForRequest((request) => request.isNavigationRequest()
          && new URL(request.url()).origin !== origin);
        await page.goto(`${origin}/open.html?${query}&t=${encodeURIComponent('<img> fixture')}`,
          { waitUntil: 'domcontentloaded' });
        await handoff;
        check(new URL(page.url()).pathname === '/open.html', `${label} ${mode}: intercepted handoff retains launcher for observation`);
        // #1632: the Android reader script replaces the shared page's "Continue manually" with
        // "Open in browser", the name the Android guides and the browser chooser use.
        check(await page.$eval('#fallback', (node, url) => node.href === url
          && node.textContent === 'Open in browser' && node.getBoundingClientRect().height >= 48, expected),
        `${label} ${mode}: intended full browser URL and accessible fallback are exact`);
        check(browserIntents.length === 1 && browserIntents[0] === expected,
          `${label} ${mode}: one intercepted browser navigation preserves the destination ${JSON.stringify(browserIntents)}`);
        check(metadataLookups === lookups, `${label} ${mode}: metadata lookups ${metadataLookups}, expected ${lookups}`);
        // The shared launch page has offered "Back to Recap Page" since d6a995d1. It is a same-origin
        // route to Home, not a comic destination, so it is allowed only in exactly that form.
        const links = await page.$$eval('a', (nodes) => nodes.filter((node) => node.getClientRects().length)
          .map((node) => ({ id: node.id, href: node.href, target: node.target })));
        check(links.every((link) => link.id === 'fallback'
          || (link.id === 'return' && link.href === `${origin}/#/home` && !link.target)),
        `${label} ${mode}: no extra comic destination ${JSON.stringify(links)}`);
        check(await page.$eval('#h', (node, pre) => (pre ? node.textContent.includes('<img>')
          : node.textContent === 'Opening Marvel Comics website') && !node.querySelector('img'), mode === 'app'),
        `${label} ${mode}: title remains text, not markup`);
        check(await page.evaluate(() => window.opener === null && !document.querySelector('#android-report')),
          `${label} ${mode}: isolated launcher disowns opener and has no main app bridge`);
        check(await page.evaluate(() => localStorage.getItem('mrt.state.v2')) === before,
          `${label} ${mode}: no progress or schema write`);
      }
      check(appLookups === 0, `${label}: no Bifrost requests for any launch`);
      check(errors.length === 0, `${label}: no uncaught launcher errors`);
      console.log(`CHECKED ${label}: browser-only launcher app/website/fallback/identity/privacy DOM`);
      await context.close();
      continue;
    }
    if (mobileUi) {
      await mobileLayout(page, label, viewport.width <= 880);
      check(errors.length === 0, `${label}: page errors ${errors.join('; ')}`);
      console.log(`CHECKED ${label}: reported mobile layouts and interaction contracts`);
      await context.close();
      continue;
    }
    await measure(page, `${label} Home`);
    if (noStyle) {
      assert.equal(failures.length, 0, failures.join('\n'));
      throw new Error('The missing-style mutation did not fail the Home layout assertions.');
    }
    await click(page, '#btn-rail-toggle');
    check(await page.$eval('#sidebar-panel', (node) => !node.hidden), `${label}: navigation opens`);
    await measure(page, `${label} navigation`);
    await page.evaluate(() => window.__androidTest.back());
    await page.waitForFunction(() => document.querySelector('#sidebar-panel').hidden);
    await route(page, 'browse');
    await measure(page, `${label} Home at its category cards`);
    await route(page, 'catalog');
    await page.waitForSelector('button[aria-label^="Add to library:"]');
    await measure(page, `${label} catalog`);
    await click(page, 'button[aria-label^="Add to library:"]');
    await page.waitForFunction(() => {
      const state = JSON.parse(localStorage.getItem('mrt.state.v2') || '{}');
      return state.listOrder?.length === 1;
    });
    await route(page, 'read');
    await page.waitForSelector('#hero-title');
    await measure(page, `${label} Reading`);
    await click(page, '#view-read details.full > summary');
    await measure(page, `${label} full Reading List`);
    const actions = await page.$('.row-actions-toggle');
    if (actions && await actions.isVisible()) {
      await click(page, '.row-actions-toggle');
      await measure(page, `${label} issue actions`);
    }
    await click(page, '#btn-hero-done');
    check(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('mrt.state.v2')).read).length === 1), `${label}: Done preserves progress`);
    await page.reload({ waitUntil: 'networkidle0' });
    check(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('mrt.state.v2')).read).length === 1), `${label}: progress survives reload`);
    await route(page, 'data');
    await measure(page, `${label} Backup & settings`);
    await page.select('#opt-theme', 'light');
    await measure(page, `${label} light theme`);
    await page.select('#opt-theme', 'dark');
    await click(page, '#btn-export-json');
    await page.waitForFunction(() => window.__androidTest.requests.length === 1);
    const exported = await page.evaluate(() => JSON.parse(window.__androidTest.requests[0].text));
    check(exported.state?.listOrder?.length === 1 || exported.listOrder?.length === 1, `${label}: actual backup reaches native transport`);
    await page.evaluate(() => { window.__androidTest.autoSave = false; });
    await click(page, '#btn-export-json');
    await page.waitForFunction(() => window.__androidTest.requests.length === 2);
    await page.evaluate(() => window.__androidTest.reply(window.__androidTest.requests[1], 'cancelled'));
    await page.waitForFunction(() => document.querySelector('#android-report').textContent.includes('cancelled'));
    check(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('mrt.state.v2')).read).length === 1), `${label}: cancelled export does not mutate progress`);
    await click(page, '#btn-wipe');
    await page.waitForSelector('dialog[open]');
    await measure(page, `${label} dialog`);
    await page.evaluate(() => window.__androidTest.back());
    await page.waitForFunction(() => !document.querySelector('dialog[open]'));
    check(await page.evaluate(() => JSON.parse(localStorage.getItem('mrt.state.v2')).listOrder.length === 1), `${label}: Android Back cancels destructive dialog`);
    for (const name of ['library', 'progress', 'young-readers', 'add', 'add-search', 'add-series', 'add-creator', 'add-import', 'add-manual', 'about']) {
      await route(page, name);
      await measure(page, `${label} ${name}`);
    }
    if (process.env.MRT_ANDROID_SCREENSHOTS) {
      await mkdir(process.env.MRT_ANDROID_SCREENSHOTS, { recursive: true });
      await route(page, 'read');
      await page.screenshot({ path: join(process.env.MRT_ANDROID_SCREENSHOTS, `android-${label}.png`), fullPage: true });
    }
    // Once, at the first phone profile: each pass restores twice and reloads three times.
    if (!onlyArgs.length && !noStyle && viewport.width === 360 && viewport.height === 800 && !viewport.textScale) {
      await completeBackupAndroidCheck(page, label);
    }
    await page.goto(`${origin}/open.html`, { waitUntil: 'networkidle0' });
    const launch = await page.evaluate(() => ({
      font: parseFloat(getComputedStyle(document.querySelector('#p')).fontSize),
      target: document.querySelector('#fallback').getBoundingClientRect().height,
      fits: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
    }));
    check(launch.font >= 16 && launch.target >= 48 && launch.fits, `${label}: launcher copy and manual fallback remain readable and tappable`);
    check(errors.length === 0, `${label}: page errors ${errors.join('; ')}`);
    console.log(`PASS ${label}: layout, navigation, reading, reload, backup/cancel, theme and Back`);
    await context.close();
  }
  assert.equal(failures.length, 0, failures.join('\n'));
  console.log(`${assertions} Android web assertions passed. Native WebView/device behavior is not simulated proof.`);
} catch (error) {
  console.error(`Assertions recorded before exit: ${JSON.stringify({ assertions, failures })}`);
  throw error;
} finally {
  if (spotlightControls && process.env.MRT_SPOTLIGHT_EVIDENCE) {
    await writeFile(process.env.MRT_SPOTLIGHT_EVIDENCE,
      `${JSON.stringify({
        assertions, failures, profiles: spotlightEvidence,
        ...(spotlightCase === 'geometry' ? { geometry: spotlightGeometry } : {}),
      }, null, 2)}\n`);
  }
  await browser?.close();
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
}
