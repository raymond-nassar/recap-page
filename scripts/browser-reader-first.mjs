import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createStaticServer } from '../server.mjs';
import { prepareAndroid } from './prepare-android.mjs';
import { createEmptyState, createList, addIssuesToList, markRead } from '../src/js/lib/model.js';
import { KEY } from '../src/js/storage.js';
import { SAVE_EDUCATION_KEY, SAVE_EDUCATION_STATE } from '../src/js/lib/saveEducation.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const driver = process.env.MRT_PUPPETEER || join(homedir(), '.mrt-scratch', 'node_modules', 'puppeteer-core', 'lib', 'puppeteer', 'puppeteer-core.js');
const edge = process.env.MRT_EDGE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
assert.ok(existsSync(driver) && existsSync(edge), 'Use installed Edge and the external puppeteer-core driver, not a repository dependency.');
const puppeteer = (await import(pathToFileURL(driver).href)).default;
const catalog = JSON.parse(await readFile(join(root, 'src', 'data', 'catalog.json'), 'utf8'));
const entry = catalog.lists.find((list) => list.id === 'house-of-m');
assert.ok(entry, 'The canonical House of M fixture is required.');
const order = JSON.parse(await readFile(join(root, 'src', 'data', entry.file), 'utf8'));
const listId = 'screen-assessment-house-of-m';
let fixture = createList(createEmptyState(), {
  id: listId, name: order.name, description: order.description, catalogId: entry.id,
});
fixture = addIssuesToList(fixture, listId, order.items).state;
for (const item of order.items.slice(0, 2)) fixture = markRead(fixture, item.issueId, true, 1790985600000);
const issueId = order.items[2].issueId;
const profiles = [
  { id: 'desktop', width: 1280, height: 900, android: false },
  { id: 'phone', width: 390, height: 844, android: false },
  { id: 'android', width: 390, height: 844, android: true },
  { id: 'large-text', width: 320, height: 740, android: true, textScale: 2 },
];
const profileArg = process.argv.find((arg) => arg.startsWith('--profile='))?.slice('--profile='.length);
const caseArg = process.argv.find((arg) => arg.startsWith('--case='))?.slice('--case='.length);
const cases = ['reading', 'details', 'adding', 'timeline', 'settings'];
const profileIds = profileArg?.split(',');
const selectedCases = caseArg === undefined ? cases : caseArg.split(',');
assert.ok(!profileIds || profileIds.every((id) => profiles.some((profile) => profile.id === id)), 'Unknown reader-first profile.');
assert.ok(selectedCases.every((id) => cases.includes(id)), 'Unknown reader-first case.');
const selectedProfiles = profileIds ? profiles.filter((profile) => profileIds.includes(profile.id)) : profiles;
const output = process.env.MRT_READER_FIRST_OUTPUT;
const screenshots = process.env.MRT_READER_FIRST_SCREENSHOTS;
if (screenshots) await mkdir(screenshots, { recursive: true });
const evidence = { profiles: [], checks: 0, failures: [], pageErrors: [], unexpectedRequests: [] };

function check(condition, message, detail) {
  evidence.checks += 1;
  if (!condition) evidence.failures.push({ message, detail });
}

const shared = createStaticServer();
await new Promise((done) => shared.listen(0, '127.0.0.1', done));
const sharedOrigin = `http://127.0.0.1:${shared.address().port}`;
let android;
let androidOrigin;
let browser;
try {
  if (selectedProfiles.some((profile) => profile.android)) {
    const prepared = await prepareAndroid();
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
    android = createServer(async (request, response) => {
      try {
        const pathname = new URL(request.url, 'http://127.0.0.1').pathname;
        if (pathname === prepared.config.health.path) {
          response.writeHead(204, prepared.config.health.headers).end();
          return;
        }
        const target = resolve(prepared.directory, `.${decodeURIComponent(pathname === '/' ? '/index.html' : pathname)}`);
        if (!target.startsWith(prepared.directory + sep)) {
          response.writeHead(403).end('Outside assets');
          return;
        }
        const content = await readFile(target);
        response.writeHead(200, {
          ...prepared.config.securityHeaders,
          'content-type': types[extname(target)] || 'application/octet-stream',
          'cache-control': 'no-store',
        }).end(content);
      } catch (error) {
        if (error.code === 'ENOENT') response.writeHead(404).end('Not found');
        else {
          evidence.pageErrors.push(String(error));
          response.writeHead(500).end('Fixture server failed');
        }
      }
    });
    await new Promise((done) => android.listen(0, '127.0.0.1', done));
    androidOrigin = `http://127.0.0.1:${android.address().port}`;
  }
  browser = await puppeteer.launch({
    executablePath: edge, headless: true,
    args: ['--no-first-run', '--no-default-browser-check'],
  });

  async function click(page, selector) {
    await page.waitForSelector(selector, { visible: true });
    await page.$eval(selector, (node) => node.click());
  }

  for (const profile of selectedProfiles) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: profile.width, height: profile.height });
    page.on('pageerror', (error) => evidence.pageErrors.push(`${profile.id}: ${String(error)}`));
    await page.evaluateOnNewDocument((state, key, educationKey, education, title) => {
      localStorage.setItem(key, JSON.stringify(state));
      localStorage.setItem(educationKey, education);
      localStorage.setItem('mrt.settings', JSON.stringify({ covers: false, theme: 'light' }));
      window.__readerFirst = { unexpected: [], searches: 0 };
      const original = window.fetch.bind(window);
      window.fetch = (input, options) => {
        const url = new URL(input instanceof Request ? input.url : String(input), location.href);
        if (url.origin === location.origin) return original(input, options);
        const json = (value) => Promise.resolve(new Response(JSON.stringify(value), {
          headers: { 'content-type': 'application/json' },
        }));
        if (url.pathname.endsWith('/health')) return json({ status: 'ok' });
        if (url.pathname.endsWith('/search/issues')) {
          window.__readerFirst.searches += 1;
          return json({ items: [], total: 0 });
        }
        const id = /^\/v1\/issues\/(\d+)$/.exec(url.pathname)?.[1];
        if (id && state.issues[id]) return json(state.issues[id]);
        window.__readerFirst.unexpected.push(url.href);
        return Promise.reject(new Error(`${title}: unexpected request ${url.href}`));
      };
    }, fixture, KEY, SAVE_EDUCATION_KEY, SAVE_EDUCATION_STATE.COMPLETE, profile.id);
    const origin = profile.android ? androidOrigin : sharedOrigin;
    const result = { id: profile.id, width: profile.width, height: profile.height, textScale: profile.textScale || 1, screens: [] };
    evidence.profiles.push(result);
    const prefix = (message) => `${profile.id}: ${message}`;

    async function load(view, hash = `#/${view}`) {
      await page.goto(`${origin}/index.html${hash}`, { waitUntil: 'load' });
      await page.reload({ waitUntil: 'load' });
      await page.waitForSelector(`#view-${view}:not([hidden])`);
      if (view === 'read') await page.waitForSelector('#hero:not([hidden])');
      if (view === 'issue') await page.waitForSelector('#issue-focus-card:not([hidden])');
      if (view === 'catalog') await page.waitForSelector('#modern-timeline-feature');
      if (profile.textScale) {
        await page.evaluate((scale) => {
          for (const name of ['--t-caption', '--t-body', '--t-body-lg', '--t-subtitle', '--t-title', '--t-title-lg']) {
            const size = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
            document.documentElement.style.setProperty(name, `${size * scale}px`);
          }
        }, profile.textScale);
      }
      await page.evaluate(() => scrollTo(0, 0));
    }

    async function capture(view, controls) {
      const snapshot = await page.evaluate((ids) => ({
        overflow: document.documentElement.scrollWidth > innerWidth + 1,
        overflowElements: [...document.querySelectorAll('.view:not([hidden]) *')]
          .filter((node) => node.checkVisibility() && node.getBoundingClientRect().right > innerWidth + 1)
          .slice(0, 8).map((node) => ({
            tag: node.tagName, id: node.id, class: node.className, text: node.textContent.slice(0, 80),
            right: node.getBoundingClientRect().right,
          })),
        controls: ids.map((id) => {
          const node = document.querySelector(id);
          const { x, y, width, height, bottom, right } = node.getBoundingClientRect();
          return { id, text: node.textContent.trim(), x, y, width, height, bottom, right };
        }),
      }), controls);
      check(!snapshot.overflow, prefix(`${view} has no document overflow`), snapshot);
      for (const control of snapshot.controls) {
        check(control.width > 0 && control.x >= -1 && control.right <= profile.width + 1,
          prefix(`${control.id} fits horizontally`), control);
        if (profile.width <= 700) check(control.height >= 48, prefix(`${control.id} has a 48px target`), control);
      }
      result.screens.push({ view, ...snapshot });
      if (screenshots && profile.id === 'android') {
        await page.screenshot({ path: join(screenshots, `reader-first-after-${view}.png`) });
      }
      return snapshot;
    }

    if (selectedCases.includes('reading')) {
      await load('read', `#/read/${listId}`);
      const geometry = await capture('read', ['#btn-hero-read', '#btn-hero-done', '#hero-cover-link', '#hero-more-actions > summary']);
      if (profile.height === 844) {
        check(geometry.controls.slice(0, 2).every((node) => node.y >= 0 && node.bottom <= profile.height),
          prefix('Read and Done are fully in the first viewport'), geometry);
      }
      check(await page.$eval('#hero-more-actions', (node) => !node.open), prefix('comic options start closed'));
      check(await page.$eval('#btn-hero-defer', (node) => !node.checkVisibility()), prefix('closed options hide Defer'));
      await click(page, '#btn-hero-done');
      await page.waitForFunction((id) => JSON.parse(localStorage.getItem('mrt.state.v2')).read[id] != null, {}, issueId);
      await click(page, '#hero-more-actions > summary');
      await click(page, '#btn-hero-defer');
      const changed = await page.evaluate(() => JSON.parse(localStorage.getItem('mrt.state.v2')));
      check(changed.read[issueId] != null && changed.lists[listId].deferredIssueIds.length === 1,
        prefix('Done marks read and Defer changes only the queue'));
      await page.evaluate((state, key) => {
        for (const id of state.lists[state.active].itemIds) state.read[id] = 1790985600000;
        const oldValue = localStorage.getItem(key);
        const newValue = JSON.stringify(state);
        localStorage.setItem(key, newValue);
        dispatchEvent(new StorageEvent('storage', { key, oldValue, newValue }));
      }, fixture, KEY);
      await page.waitForSelector('#list-wrap-up:not([hidden])');
      // With a card to start, Browse Reading Lists waits in the wrap-up's More.
      await page.waitForFunction(() => !document.querySelector('#list-recommendation-status').textContent.startsWith('Finding'));
      await page.$eval('#list-wrap-up-more', (node) => { node.open = true; });
      await click(page, '#btn-recommendation-browse');
      await page.waitForSelector('#view-home:not([hidden])');
      check(await page.evaluate(() => location.hash.startsWith('#/browse') && document.activeElement?.id === 'home-cat-h'),
        prefix('finished-list Browse opens Home at its category cards'));
    }

    if (selectedCases.includes('details')) {
      await load('issue', `#/issue/${issueId}?list=${listId}`);
      const geometry = await capture('issue', ['#btn-issue-read', '#reader-link-heading']);
      if (profile.height === 844) {
        check(geometry.controls[0].y >= 0 && geometry.controls[0].bottom <= profile.height,
          prefix('comic-details Read is fully in the first viewport'), geometry);
      }
      const before = await page.evaluate(() => localStorage.getItem('mrt.state.v2'));
      check(await page.$eval('#reader-link-help', (node) => !node.open), prefix('troubleshooting starts closed'));
      check(await page.evaluate(() => !document.querySelector('#reader-link-edit')), prefix('retired reader-link controls are absent'));
      check(await page.evaluate(() => {
        const facts = document.querySelector('#issue-focus-facts');
        return !facts.textContent.includes('Unlimited');
      }), prefix('the retired Marvel Unlimited record stays out of the main facts'));
      await click(page, '#reader-link-heading');
      check(await page.$eval('#reader-link-help', (node) => node.open && !node.querySelector('input, form, button')),
        prefix('reader help describes the destination without accepting links'));
      await click(page, '#reader-link-heading');
      check(await page.evaluate(() => !document.querySelector('#reader-link-temporary')),
        prefix('retired temporary-link warning is absent'));
      check(await page.evaluate((raw) => localStorage.getItem('mrt.state.v2') === raw, before),
        prefix('comic details and destination help preserve saved data'));
      check(await page.$eval('#reader-link-help', (node) => !node.open),
        prefix('help closes without leaving hidden editing focus'));
      check(await page.evaluate(() => window.__readerFirst.searches === 0), prefix('inspecting does not fetch a story summary'));
    }

    if (selectedCases.includes('adding')) {
      await load('add');
      await capture('add', ['#form-search button[type="submit"]', '#search-browse [data-scope-tile="series"]', '#search-browse [data-view="catalog"]']);
      check(await page.$$eval('#search-browse .search-hub-card, #search-browse .search-quiet-links a', (nodes) => nodes.length === 8
        && nodes.every((node) => node.getClientRects().length)), prefix('every Browse destination and both quieter adding routes show without opening anything'));
      await load('add-search');
      await capture('add-search', ['#form-search button[type="submit"]']);
      const before = await page.evaluate(() => localStorage.getItem('mrt.state.v2'));
      await page.$eval('#search-q', (node) => {
        node.value = 'Reader-first no-match fixture';
        node.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await click(page, '#form-search button[type="submit"]');
      await page.waitForFunction(() => [...document.querySelectorAll('#search-results .notice-act button')]
        .some((node) => node.textContent === 'Add a comic by hand'));
      await click(page, '#search-results .notice-act button');
      await page.waitForSelector('#view-add-manual:not([hidden])');
      check(await page.$eval('#view-add-manual .add-target', (node) => node.textContent.includes('House of M')),
        prefix('empty-search manual entry retains the destination'));
      check(await page.evaluate((raw) => localStorage.getItem('mrt.state.v2') === raw, before),
        prefix('manual guidance does not save or look up a comic'));
    }

    if (selectedCases.includes('timeline')) {
      await load('catalog');
      await capture('catalog', ['#modern-timeline-feature .setup-guide-disclosure > summary']);
      // Owner decision, 2026-12-29: the optional setup guides wait behind one closed summary
      // rather than an introduction and an About disclosure.
      const copy = await page.$eval('#modern-timeline-feature', (node) => ({
        summary: node.querySelector('.setup-guide-disclosure > summary')?.textContent.trim(),
        closed: !node.querySelector('.setup-guide-disclosure').open,
        intro: node.querySelectorAll('.setup-guide-context, .setup-guide-about').length,
      }));
      check(copy.closed && copy.summary === 'Earlier stories (optional)' && copy.intro === 0,
        prefix('Setup waits behind one closed, optional summary'), copy);
      await click(page, '#modern-timeline-feature .setup-guide-disclosure > summary');
      check(await page.$eval('#modern-timeline-feature .setup-guide-grid', (node) => !!node.getClientRects().length),
        prefix('opening the summary shows the setup guides'));
    }

    if (selectedCases.includes('settings')) {
      await load('data');
      await capture('data', ['#btn-export-json', '#backup-export-options > summary', '#advanced-settings > summary', '#danger-zone > summary']);
      if (profile.width <= 700) {
        // The install and Cloud backup cards start hidden, so their three summaries measured 0 pixels on
        // a 390px phone while every visible one was 48. No other check measures them once shown, so
        // reveal each hidden or closed ancestor, measure, and restore, holding every summary to 48.
        const summaries = await page.$$eval('#view-data .setting-more > summary', (nodes) => {
          const view = document.querySelector('#view-data');
          const rendered = nodes.map((node) => node.getClientRects().length > 0);
          const hidden = new Set();
          const closed = new Set();
          for (const node of nodes) {
            for (let up = node.parentElement; up && up !== view; up = up.parentElement) {
              if (up.hidden) hidden.add(up);
              if (up.localName === 'details' && !up.open && up !== node.parentElement) closed.add(up);
            }
          }
          try {
            for (const up of hidden) up.hidden = false;
            for (const up of closed) up.open = true;
            return nodes.map((node, index) => ({
              text: node.textContent.trim(), rendered: rendered[index], height: node.getBoundingClientRect().height,
            }));
          } finally {
            for (const up of hidden) up.hidden = true;
            for (const up of closed) up.open = false;
          }
        });
        const unrendered = summaries.filter(({ rendered }) => !rendered).map(({ text }) => text).sort();
        check(JSON.stringify(unrendered) === JSON.stringify(['About cloud backup', 'Backups in this OneDrive', 'What installation changes']),
          prefix('only the install and Cloud backup disclosures start unrendered'), unrendered);
        check(summaries.filter(({ rendered }) => rendered).length >= 10
          && summaries.every(({ height }) => height >= 48),
        prefix('preference-help disclosure targets are at least 48 pixels high'),
        summaries.filter(({ height }) => height < 48));
      }
      check(await page.evaluate(() => {
        const backup = document.querySelector('#btn-export-json');
        const restore = document.querySelector('#restore-file');
        const optional = document.querySelector('#backup-export-options');
        return !!restore.getClientRects().length && !!backup.getClientRects().length && !optional.open
          && restore.getBoundingClientRect().top < optional.getBoundingClientRect().top
          && !document.querySelector('#metadata-settings').open
          && !document.querySelector('#advanced-settings').open && !document.querySelector('#danger-zone').open;
      }), prefix('backup and restore lead; exports, Advanced and the danger zone start closed'));
      check(await page.evaluate(() => ['restore-report', 'btn-undo-restore', 'salvage-list', 'salvage-report', 'api-report', 'cache-report', 'btn-wipe']
        .every((id) => !document.getElementById(id).closest('#backup-export-options, #metadata-settings'))),
      prefix('recovery, undo and error regions stay outside optional disclosures'));
      await click(page, '#backup-export-options > summary');
      check(await page.$eval('#btn-export-order-2', (node) => !!node.getClientRects().length), prefix('order-only export remains reachable'));
      await click(page, '#advanced-settings > summary');
      await click(page, '#metadata-settings > summary');
      await page.focus('#api-base');
      check(await page.$eval('#api-base', (node) => document.activeElement === node && !!node.getClientRects().length),
        prefix('advanced configuration supports visible keyboard focus'));
    }
    evidence.unexpectedRequests.push(...await page.evaluate(() => window.__readerFirst.unexpected));
    await context.close();
  }
} finally {
  if (browser) await browser.close();
  await new Promise((done) => shared.close(done));
  if (android) await new Promise((done) => android.close(done));
  if (output) await writeFile(output, JSON.stringify(evidence, null, 2) + '\n');
}
assert.deepEqual(evidence.pageErrors, [], 'Reader-first pages must not raise errors.');
assert.deepEqual(evidence.unexpectedRequests, [], 'Reader-first checks must not contact unapproved providers.');
assert.deepEqual(evidence.failures, [], 'Reader-first layout or behavior failed.');
console.log(`Reader-first browser: ${evidence.checks} checks passed across ${selectedProfiles.length} profiles and ${selectedCases.length} cases.`);
