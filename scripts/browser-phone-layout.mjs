import { mkdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { ratio } from './check-palette.mjs';
import { decodePng } from './lib/painted-contrast.mjs';
import { createEmptyState, createList, addIssuesToList, exportBackup, markRead, setDeferred } from '../src/js/lib/model.js';

const listId = 'phone-layout';
const listName = 'Avengers: Doomsday & Avengers: Secret Wars';
const longListName = 'W'.repeat(200);
const items = [1, 2, 3].map((number) => ({
  issueId: 900000 + number, title: `${number === 3 ? 'Later phone layout' : 'Phone layout'} (2026) #${number}`, number: String(number),
  seriesId: number === 3 ? 990001 : 990000, seriesName: `${number === 3 ? 'Later phone layout' : 'Phone layout'} (2026)`,
  digitalId: 700000 + number, source: 'curated',
}));
const actualCatalog = JSON.parse(readFileSync(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
const catalogList = actualCatalog.lists.find((list) => list.id === 'house-of-m');
const catalog = { lists: [{ ...catalogList, name: listName }], paths: [] };
const reflowCatalog = {
  lists: ['house-of-m', 'house-of-m-essential', 'marvel-knights-to-planet-x-73']
    .map((id) => actualCatalog.lists.find((list) => list.id === id)),
  paths: [],
};
if (reflowCatalog.lists.some((list) => !list)) throw new Error('The reflow catalog fixtures are missing.');
let state = createList(createEmptyState(), { id: listId, name: listName, catalogId: catalogList.id });
state = addIssuesToList(state, listId, items).state;
state = markRead(state, items[0].issueId, true, 1767225600000);
state = setDeferred(state, listId, items[2].issueId, true);
const initial = exportBackup(state);
const longInitial = exportBackup({
  ...state,
  lists: { ...state.lists, [listId]: { ...state.lists[listId], name: longListName } },
});
const mobileCss = readFileSync(new URL('../packaging/android/web/mobile.css', import.meta.url), 'utf8');
const iosCss = readFileSync(new URL('../packaging/ios/web/ios.css', import.meta.url), 'utf8');
const mobileUiScript = readFileSync(new URL('../packaging/android/web/mobile-ui.js', import.meta.url), 'utf8');
const baseline = process.env.MRT_PHONE_LAYOUT_BASELINE === '1';
const evidence = process.env.MRT_PHONE_LAYOUT_SCREENSHOTS;
const profiles = [
  { width: 1280, height: 900, platform: 'desktop' },
  { width: 375, height: 667, platform: 'ios' },
  { width: 393, height: 852, platform: 'ios' },
];
export const androidPhoneProfiles = [
  { width: 360, height: 800, platform: 'android' },
  { width: 412, height: 915, platform: 'android' },
];
const directEntryCases = [
  ...['read/phone-layout', 'progress', 'completed', 'library-read', 'library-manual', 'library-missing', 'library-rated']
    .map((route) => [route, 'library']),
  ...['add-search', 'add-series', 'add-creator', 'add-import', 'add-manual']
    .map((route) => [route, 'add']),
  ...['age-golden', 'age-silver', 'age-bronze', 'age-copper', 'age-modern']
    .map((route) => [route, 'marvel-ages']),
  ...['age-early-modern', 'age-marvel-knights-heroes-return', 'age-event-era', 'age-marvel-now',
    'age-all-new-all-different', 'age-fresh-start', 'age-current'].map((route) => [route, 'age-modern']),
  ...['catalog', 'young-readers', 'spotlights', 'universes', 'genres', 'marvel-on-screen',
    'marvel-ages', 'new-to-comics'].map((route) => [route, 'browse']),
  ...['data', 'about'].map((route) => [route, 'home']),
  ['universe/ultimate-marvel', 'universes'],
];
const click = (page, selector) => page.$eval(selector, (node) => node.click());
const settle = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

async function open(page, view) {
  await page.evaluate((next) => { location.hash = next; }, `#/${view}`);
  await page.waitForSelector(`#view-${view.split('/')[0]}:not([hidden])`);
  await settle(page);
}

async function setup(page, profile, theme, fixtureCatalog = catalog, fixtureState = initial) {
  await page.goto('about:blank');
  await page.setBypassCSP(true);
  await page.setViewport({ width: profile.width, height: profile.height, isMobile: profile.platform !== 'desktop', hasTouch: profile.platform !== 'desktop', deviceScaleFactor: 1 });
  const { identifier } = await page.evaluateOnNewDocument((seed, chosen, fixtureCatalog) => {
    localStorage.clear();
    localStorage.setItem('mrt.state.v2', JSON.stringify(seed));
    localStorage.setItem('mrt.settings', JSON.stringify({ covers: false, theme: chosen }));
    const realFetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = new URL(typeof input === 'string' ? input : input.url, location.href);
      if (url.pathname.endsWith('/catalog.json')) return Promise.resolve(new Response(JSON.stringify(fixtureCatalog)));
      return url.origin === location.origin ? realFetch(input, init)
        : Promise.reject(new TypeError('Phone layout fixture blocks external requests'));
    };
    window.open = () => null;
  }, fixtureState, theme, fixtureCatalog);
  await page.goto(`${page.__origin}/#/home`, { waitUntil: 'load' });
  await page.waitForSelector('#home-continue:not([hidden])');
  const needsOverlay = profile.platform === 'ios' || (profile.platform === 'android'
    && !await page.evaluate(() => document.documentElement.classList.contains('android-mobile-ui')));
  if (needsOverlay) {
    await page.addStyleTag({ content: mobileCss });
    if (profile.platform === 'ios') await page.addStyleTag({ content: iosCss });
    await page.evaluate(`${mobileUiScript.replace('export function', 'function')}\nwireMobileUi({ arrivalHeading: () => document.querySelector('.view:not([hidden]) h1') });`);
  }
  await settle(page);
  return async () => page.removeScriptToEvaluateOnNewDocument(identifier);
}

async function capture(page, profile, theme, surface) {
  if (!evidence || page.__mutation) return;
  const dir = join(evidence, baseline ? 'before' : 'after');
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${profile.platform}-${profile.width}x${profile.height}-${theme}-${surface}.png`) });
}

async function capturePhoneContent(page, profile, theme, surface, selector) {
  if (!evidence || page.__mutation) return;
  await page.$eval(selector, (node) => node.scrollIntoView({ block: 'center' }));
  await settle(page);
  await page.evaluate(() => scrollBy(0, -24));
  await page.waitForFunction(() => {
    const nav = document.querySelector('.rail-header');
    return !nav.classList.contains('mobile-nav-hidden')
      && Math.abs(nav.getBoundingClientRect().bottom - innerHeight) <= 1;
  });
  await capture(page, profile, theme, surface);
}

async function largeText(page, profile) {
  await page.evaluate((platform) => {
    if (platform === 'ios') {
      document.documentElement.style.setProperty('--ios-text-scale', '3.117647');
      document.documentElement.dataset.iosLargestText = 'true';
    } else {
      for (const token of ['--t-caption', '--t-body', '--t-body-lg', '--t-subtitle', '--t-title', '--t-title-lg']) {
        document.documentElement.style.setProperty(token, `${parseFloat(getComputedStyle(document.documentElement).getPropertyValue(token)) * 2}px`);
      }
    }
  }, profile.platform);
  await settle(page);
}

async function previewControls(page, t, label) {
  const controls = await page.$$eval('#preview-add :is(a,button), #preview-secondary :is(a,button), #preview-offline button',
    (nodes) => [...new Set(nodes)].filter((node) => node.getClientRects().length).map((node) => ({
      name: node.getAttribute('aria-label') || node.textContent,
      role: node.tagName === 'A' ? 'link' : 'button',
    })));
  const session = await page.createCDPSession();
  try {
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    checked(t, `${label}: Preview actions retain individual accessible names`, controls.length > 0
      && controls.every((control) => nodes.some((node) => !node.ignored
        && node.role?.value === control.role && node.name?.value === control.name)), controls);
  } finally {
    await session.detach();
  }
}

function checked(t, name, ok, detail) {
  if (!baseline) t.check(name, ok, JSON.stringify(detail));
}

async function forProfiles(page, t, run, selected, fixtureCatalog, fixtureState) {
  for (const profile of selected ?? profiles) {
    for (const theme of ['light', 'dark']) {
      let cleanup;
      try { cleanup = await setup(page, profile, theme, fixtureCatalog, fixtureState); } catch (error) {
        console.error(`Setup ${profile.platform} ${profile.width} ${theme}: ${error.stack}`);
        throw error;
      }
      try { await run(profile, theme); } catch (error) {
        console.error(`${profile.platform} ${profile.width} ${theme}: ${error.stack}`);
        throw error;
      } finally { await cleanup(); }
    }
  }
}

export const phoneBack = {
  id: 'phone-back',
  title: 'Back belongs at the leading edge of secondary screens, with history positions intact',
  async run(page, t, selected) {
    await forProfiles(page, t, async (profile, theme) => {
      const label = `${profile.platform} ${profile.width} ${theme}`;
      await capture(page, profile, theme, 'home');
      for (const view of ['library', 'add', 'home']) {
        await open(page, 'home');
        await click(page, '#btn-chero-open');
        await page.waitForSelector('#view-read:not([hidden])');
        await click(page, `.rail-header [data-view="${view}"]`);
        await page.waitForSelector(`#view-${view}:not([hidden])`);
        checked(t, `${label}: ${view} has no Back`, await page.$('.view:not([hidden]) .app-back') === null);
        if (profile.platform !== 'desktop') checked(t, `${label}: ${view} shows no back-style breadcrumb on a phone`,
          await page.$('.view:not([hidden]) .breadcrumb') === null);
      }
      await page.evaluate(() => scrollTo(0, 300));
      const position = await page.evaluate(() => scrollY);
      const homeHash = await page.evaluate(() => location.hash);
      await click(page, '#btn-chero-open');
      await page.waitForSelector('#view-read:not([hidden])');
      const back = await page.$eval('#view-read .app-back', (node) => {
        const box = node.getBoundingClientRect();
        const panel = document.querySelector('#view-read').getBoundingClientRect();
        return { left: box.left, panelLeft: panel.left, width: box.width, height: box.height, name: node.getAttribute('aria-label') };
      });
      checked(t, `${label}: secondary Back is top left and target-sized`, back.left <= back.panelLeft + 1
        && back.width >= (profile.platform === 'android' ? 48 : 44) && back.height >= (profile.platform === 'android' ? 48 : 44)
        && back.name === 'Back', back);
      await capture(page, profile, theme, 'secondary-back');
      await click(page, '#view-read .app-back');
      await page.waitForSelector('#view-home:not([hidden])');
      await settle(page);
      const returned = await page.evaluate(() => ({ hash: location.hash, y: scrollY }));
      checked(t, `${label}: Back restores route and scroll`, returned.hash === homeHash && Math.abs(returned.y - position) <= 1, returned);
      await open(page, 'data');
      checked(t, `${label}: desktop rail roots have no Back`, profile.platform !== 'desktop'
        || await page.$('#view-data .app-back') === null);
      await open(page, 'home');
      await click(page, '#btn-chero-open');
      await page.waitForSelector('#view-read:not([hidden])');
      await page.$eval('#full', (node) => { node.open = true; });
      await page.waitForSelector('#rows .row-focus-title');
      await page.focus('#rows .row-focus-title');
      const opener = await page.$eval('#rows .row-focus-title', (node) => node.dataset.issueId);
      await click(page, '#rows .row-focus-title');
      await page.waitForSelector('#view-issue:not([hidden]) #issue-focus-card:not([hidden])');
      await click(page, '#view-issue button.app-back');
      await page.waitForSelector('#view-read:not([hidden])');
      await page.waitForFunction(() => document.activeElement?.classList.contains('row-focus-title'));
      const inApp = await page.evaluate(() => ({
        issueId: document.activeElement?.dataset.issueId, hash: location.hash,
      }));
      checked(t, `${label}: in-app comic Back returns focus to its opener`,
        inApp.issueId === opener && inApp.hash.startsWith(`#/read/${listId}`), inApp);
      // The real iOS shell marks its document before main.js loads.
      const marker = profile.platform === 'ios' ? await page.evaluateOnNewDocument(() => {
        const mark = () => !!document.documentElement && !!(document.documentElement.dataset.platform = 'ios');
        if (!mark()) new MutationObserver((_, observer) => { if (mark()) observer.disconnect(); }).observe(document, { childList: true });
      }) : null;
      await page.goto('about:blank');
      await page.goto(`${page.__origin}/#/issue/900002?list=${listId}`, { waitUntil: 'load' });
      await page.waitForSelector('#view-issue:not([hidden]) #issue-focus-h');
      if (profile.platform === 'ios' || (profile.platform === 'android'
        && !await page.evaluate(() => document.documentElement.classList.contains('android-mobile-ui')))) {
        await page.addStyleTag({ content: mobileCss });
        if (profile.platform === 'ios') await page.addStyleTag({ content: iosCss });
      }
      await settle(page);
      const direct = await page.evaluate(() => {
        const visible = (node) => !!node && node.checkVisibility() && node.getClientRects().length > 0;
        const crumb = document.querySelector('#view-issue .breadcrumb');
        const back = crumb?.querySelector('.app-back');
        const box = back?.getBoundingClientRect();
        const probe = crumb?.appendChild(Object.assign(document.createElement('span'), { style: 'color: var(--text)' }));
        const text = probe && getComputedStyle(probe).color;
        probe?.remove();
        const links = [...(crumb?.querySelectorAll('ol a') ?? [])].filter(visible);
        return {
          back: visible(back), tag: back?.tagName, name: back?.getAttribute('aria-label'),
          left: box?.left, width: box?.width, height: box?.height,
          icon: back?.querySelector('.gi')?.getBoundingClientRect().width,
          fullContrast: !!back && getComputedStyle(back).color === text,
          panelLeft: document.querySelector('#view-issue').getBoundingClientRect().left,
          links: links.map((node) => ({ text: node.textContent, href: node.getAttribute('href') })),
          context: document.querySelector('#issue-focus-context').textContent,
          platform: document.documentElement.dataset.platform ?? null,
          historyLength: history.length,
        };
      });
      checked(t, `${label}: the list name stays beneath a directly opened comic's title`, direct.context.includes(listName), direct);
      if (profile.platform !== 'desktop') {
        const target = profile.platform === 'android' ? 48 : 44;
        checked(t, `${label}: a directly opened comic shows Back at the leading edge`,
          direct.back && direct.tag === 'BUTTON' && direct.name === 'Back'
          && direct.left <= direct.panelLeft + 1 && direct.width >= target && direct.height >= target
          && direct.links.length === 0 && (profile.platform !== 'ios' || direct.platform === 'ios')
          && (profile.platform !== 'android' || (direct.icon >= 24 && direct.fullContrast)), direct);
        await capture(page, profile, theme, 'direct-comic-up');
        if (direct.back && direct.tag === 'BUTTON') {
          await click(page, '#view-issue .app-back');
          await page.waitForSelector('#view-read:not([hidden])');
        }
        const returned = await page.evaluate(() => ({
          hash: location.hash, historyLength: history.length, focusInList: document.querySelector('#view-read').contains(document.activeElement),
        }));
        checked(t, `${label}: direct-entry Back opens the list without adding a history entry and focuses it`,
          returned.hash === `#/read/${listId}` && returned.historyLength === direct.historyLength && returned.focusInList, returned);
        if (returned.hash === `#/read/${listId}`) {
          await page.goBack({ waitUntil: 'load' });
          const previous = await page.evaluate(() => location.href);
          checked(t, `${label}: browser Back does not reopen the direct-entry comic`, previous === 'about:blank', previous);
          await page.goto(`${page.__origin}/#/issue/900002`, { waitUntil: 'load' });
          await page.waitForSelector('#view-issue:not([hidden]) #issue-focus-h');
          if (profile.platform === 'ios' || (profile.platform === 'android'
            && !await page.evaluate(() => document.documentElement.classList.contains('android-mobile-ui')))) {
            await page.addStyleTag({ content: mobileCss });
            if (profile.platform === 'ios') await page.addStyleTag({ content: iosCss });
          }
          await settle(page);
          const noContextBack = await page.$('#view-issue button.app-back');
          if (noContextBack) {
            await noContextBack.evaluate((node) => node.click());
            await page.waitForSelector('#view-home:not([hidden])');
          }
          checked(t, `${label}: direct-entry Back without list context opens Home`,
            await page.evaluate(() => location.hash === '#/home'));
        }
      } else {
        checked(t, `${label}: a directly opened comic keeps its list-name link and draws no arrow`, !direct.back
          && direct.links.some((link) => link.text === listName && link.href === `#/read/${listId}`), direct);
        await page.setViewport({ width: 390, height: 844 });
        await page.goto(`${page.__origin}/#/issue/900002?list=${listId}`, { waitUntil: 'load' });
        await page.waitForSelector('#view-issue:not([hidden]) #issue-focus-card:not([hidden])');
        const narrowWeb = await page.evaluate(() => {
          const crumb = document.querySelector('#view-issue .breadcrumb');
          const back = crumb?.querySelector('.app-back');
          const links = [...(crumb?.querySelectorAll('ol a') ?? [])]
            .filter((node) => node.checkVisibility() && node.getClientRects().length > 0);
          return {
            back: !!back && back.checkVisibility() && back.getClientRects().length > 0,
            links: links.map((node) => ({ text: node.textContent, href: node.getAttribute('href') })),
          };
        });
        checked(t, `${label}: narrow browser keeps the list-name link`, !narrowWeb.back
          && narrowWeb.links.some((link) => link.text === listName && link.href === `#/read/${listId}`), narrowWeb);
      }
      if (theme === 'light' && ((profile.platform === 'desktop' && profile.width === 1280)
        || (profile.platform === 'ios' && profile.width === 393)
        || (profile.platform === 'android' && profile.width === 360))) {
        for (const [route, parent] of directEntryCases) {
          await page.goto('about:blank');
          await page.goto(`${page.__origin}/#/${route}`, { waitUntil: 'load' });
          await page.waitForSelector(`#view-${route.split('/')[0]}:not([hidden])`);
          if (profile.platform !== 'desktop') {
            if (profile.platform === 'ios' || !await page.evaluate(() => document.documentElement.classList.contains('android-mobile-ui'))) {
              await page.addStyleTag({ content: mobileCss });
              if (profile.platform === 'ios') await page.addStyleTag({ content: iosCss });
            }
          }
          await settle(page);
          const entry = await page.evaluate(() => {
            const crumb = document.querySelector('.view:not([hidden]) .breadcrumb');
            const back = crumb?.querySelector('button.app-back');
            const parent = crumb?.querySelector('li:nth-last-child(2) a');
            const visible = (node) => !!node && node.checkVisibility() && node.getClientRects().length > 0;
            const box = back?.getBoundingClientRect();
            return {
              back: visible(back), name: back?.getAttribute('aria-label'), width: box?.width, height: box?.height,
              parentHref: parent?.getAttribute('href'), parentVisible: visible(parent),
            };
          });
          const expected = `#/${parent}`;
          if (profile.platform === 'desktop') {
            checked(t, `${label}: narrow browser ${route} keeps its parent link`,
              !entry.back && entry.parentVisible && entry.parentHref === expected, entry);
          } else {
            const target = profile.platform === 'android' ? 48 : 44;
            checked(t, `${label}: direct ${route} has named Back and its original parent`,
              entry.back && entry.name === 'Back' && entry.width >= target && entry.height >= target
              && !entry.parentVisible && entry.parentHref === expected, entry);
            if (entry.back) {
              await click(page, '.view:not([hidden]) button.app-back');
              await page.waitForFunction((hash) => location.hash === hash, {}, expected);
              await page.waitForSelector(`#view-${parent === 'browse' ? 'home' : parent}:not([hidden])`);
            }
            checked(t, `${label}: direct ${route} Back opens ${parent}`,
              await page.evaluate((hash) => location.hash === hash, expected));
          }
        }
        for (const root of ['home', 'library', 'add']) {
          await page.goto('about:blank');
          await page.goto(`${page.__origin}/#/${root}`, { waitUntil: 'load' });
          await page.waitForSelector(`#view-${root}:not([hidden])`);
          checked(t, `${label}: directly opened ${root} remains a root without Back`,
            await page.$(`#view-${root} .app-back`) === null);
        }
      }
      if (marker) await page.removeScriptToEvaluateOnNewDocument(marker.identifier);
    }, selected);
  },
};

export const phoneContinue = {
  id: 'phone-continue',
  title: 'Continue centers its cover and keeps primary and quiet actions reachable',
  async run(page, t, selected) {
    await forProfiles(page, t, async (profile, theme) => {
      const label = `${profile.platform} ${profile.width} ${theme}`;
      const homeBand = await page.evaluate(() => {
        const action = document.querySelector('#btn-chero-read');
        const read = action.getBoundingClientRect();
        const done = document.querySelector('#btn-chero-done').getBoundingClientRect();
        const head = document.querySelector('#view-home > .head').getBoundingClientRect();
        const card = document.querySelector('#home-continue').getBoundingClientRect();
        const rail = document.querySelector('.rail-header').getBoundingClientRect();
        return { action: action.textContent.trim(), readBottom: read.bottom, readHeight: read.height,
          doneHeight: done.height, fold: rail.top > innerHeight / 2 ? rail.top : innerHeight,
          noNotice: !document.querySelector('#reader-closure-notice'), headGap: card.top - head.bottom };
      });
      console.log(`PHONE-HOME-BAND ${JSON.stringify({ ...profile, theme, ...homeBand })}`);
      checked(t, `${label}: Continue has token spacing below the Home head`, homeBand.headGap >= 7, homeBand);
      if (profile.platform !== 'desktop') {
        const target = profile.platform === 'android' ? 48 : 44;
        checked(t, `${label}: Find on Marvel Comics clears the bar with no reading-link notice on Home`,
          homeBand.action === 'Find on Marvel Comics' && homeBand.noNotice && homeBand.readBottom <= homeBand.fold
          && homeBand.readHeight >= target && homeBand.doneHeight >= target, homeBand);
      }
      await page.$eval('#home-continue', (node) => node.scrollIntoView({ block: 'center' }));
      const card = await page.evaluate((target) => {
        const root = document.querySelector('#home-continue').getBoundingClientRect();
        const art = document.querySelector('#home-continue .art').getBoundingClientRect();
        const primary = document.querySelector('.chero-primary-actions');
        return {
          center: Math.abs(art.left + art.width / 2 - root.left - root.width / 2),
          primary: !!primary && getComputedStyle(primary).display === 'flex'
            && primary.contains(document.querySelector('#btn-chero-read'))
            && primary.contains(document.querySelector('#btn-chero-done')),
          quiet: ['open', 'deferred'].every((id) => {
            const node = document.querySelector(`#btn-chero-${id}`);
            const style = getComputedStyle(node);
            return !node.hidden && style.backgroundColor === 'rgba(0, 0, 0, 0)' && style.textDecorationLine === 'underline'
              && node.getBoundingClientRect().height >= target;
          }),
          overflow: document.documentElement.scrollWidth > innerWidth,
        };
      }, profile.platform === 'android' ? 48 : 44);
      if (profile.width <= 620) checked(t, `${label}: centered cover, paired primary actions and two quiet actions`,
        card.center <= 1 && card.primary && card.quiet && !card.overflow, card);
      await capture(page, profile, theme, 'continue');
      await click(page, '#btn-chero-deferred');
      await page.waitForSelector('#view-read:not([hidden]) #full[open]');
      checked(t, `${label}: Review deferred still opens the list`, await page.$eval('input[name="filter"][value="deferred"]', (node) => node.checked));
      await open(page, 'home');
      await click(page, '#btn-chero-done');
      await page.waitForFunction(() => !!JSON.parse(localStorage.getItem('mrt.state.v2')).read[900002]);
      checked(t, `${label}: Done retains saved progress behavior`, true);
    }, selected);
  },
};

export const phoneNotices = {
  id: 'phone-notices',
  title: 'action notices and short action labels stay readable at phone widths and large text',
  async run(page, t, selected) {
    await forProfiles(page, t, async (profile, theme) => {
      const label = `${profile.platform} ${profile.width} ${theme}`;
      if (profile.platform === 'android') {
        await open(page, 'issue/900002');
        await page.waitForSelector('#issue-rating-trigger:not([disabled])');
        await click(page, '#issue-rating-trigger');
        await page.waitForSelector('#issue-rating-dialog[open]');
        const number = await page.$eval('#issue-rating-input', (node) => {
          const box = node.getBoundingClientRect();
          return { width: box.width, height: box.height };
        });
        checked(t, `${label}: number input keeps a 48dp touch target`, number.width >= 48 && number.height >= 48, number);
        await capture(page, profile, theme, 'rating-target');
        await page.$eval('#issue-rating-dialog', (dialog) => dialog.close());
      }
      await open(page, 'add-search');
      await page.$eval('#search-q', (node) => { node.value = 'Avengers'; node.dispatchEvent(new Event('input', { bubbles: true })); });
      await page.waitForSelector('#search-lists-results .catalog-card-preview');
      await click(page, '#search-lists-results .catalog-card-preview');
      await page.waitForSelector('#preview[open]');
      await settle(page);
      checked(t, `${label}: ordinary Preview retains held actions and a semantic-free wrapper`,
        await page.$eval('#preview-secondary', (node) => node.parentElement.id === 'preview-add'
          && !['role', 'aria-label', 'tabindex'].some((attribute) => node.hasAttribute(attribute))));
      const head = await page.evaluate(() => {
        const title = document.querySelector('#preview-h').getBoundingClientRect();
        const close = document.querySelector('#preview-close').getBoundingClientRect();
        return { titleTop: title.top, closeTop: close.top, closeBottom: close.bottom, titleBottom: title.bottom,
          inHead: document.querySelector('#preview-h').parentElement.classList.contains('preview-head') };
      });
      checked(t, `${label}: ordinary Preview keeps Close on the title's row`,
        head.inHead && head.closeTop < head.titleBottom && head.closeBottom > head.titleTop, head);
      await previewControls(page, t, `${label} ordinary`);
      await capture(page, profile, theme, 'preview');
      await click(page, '#preview-close');
      await open(page, 'add-search');
      await page.$eval('#search-q', (node) => {
        node.value = 'Avengers';
        node.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.waitForSelector('#search-lists-results .catalog-row > .btn');
      const search = await page.$eval('#search-lists-results .catalog-row > .btn', (node) => {
        const range = document.createRange(); range.selectNodeContents(node);
        const lines = [...range.getClientRects()];
        return { lines: new Set(lines.map((box) => Math.round(box.top))).size, width: node.getBoundingClientRect().width };
      });
      checked(t, `${label}: Search Open stays one line`, search.lines === 1, search);
      await capture(page, profile, theme, 'search-results');
      await open(page, 'home');
      await click(page, '#btn-chero-open');
      await page.waitForSelector('#view-read:not([hidden])');
      const sheet = await page.$('#android-list-options');
      if (sheet && await sheet.evaluate((node) => node.getClientRects().length > 0)) await click(page, '#android-list-options');
      else await page.$eval('#list-actions', (node) => { node.open = true; });
      const ordinaryStyle = await page.evaluate(() => document.documentElement.style.cssText);
      await largeText(page, profile);
      if (sheet && await sheet.evaluate((node) => node.getClientRects().length > 0)) {
        const close = await page.$eval('#android-list-sheet .android-sheet-header button', (node) => {
          const range = document.createRange(); range.selectNodeContents(node);
          return new Set([...range.getClientRects()].map((box) => Math.round(box.top))).size;
        });
        checked(t, `${label}: list options Close stays one line at large text`, close === 1, close);
      }
      await capture(page, profile, theme, 'list-options-large-text');
      await click(page, '#btn-delete-list');
      await page.waitForSelector('#ask[open]');
      await click(page, '#ask-ok');
      await page.waitForFunction(() => !document.querySelector('#view-home').hidden
        && document.querySelector('#app-report').textContent.includes('Removed Avengers:'));
      const placement = async () => page.evaluate(() => {
        const report = document.querySelector('#app-report');
        const home = document.querySelector('#view-home');
        const head = home.querySelector(':scope > .head').getBoundingClientRect();
        const box = report.getBoundingClientRect();
        const children = [...home.children];
        const following = report.parentElement === home
          ? children.slice(children.indexOf(report) + 1)
            .find((node) => node.checkVisibility() && node.getBoundingClientRect().height > 0)
          : null;
        return {
          parent: report.parentElement.id || report.parentElement.className,
          visible: report.checkVisibility(),
          afterHead: box.top >= head.bottom + 7,
          beforeContent: following && following.getBoundingClientRect().top >= box.bottom + 7,
          messages: [...document.querySelectorAll('.notice-act .grow')]
            .filter((node) => node.textContent.includes('Removed Avengers:')).length,
          undo: !![...report.querySelectorAll('button')].find((button) => button.textContent === 'Undo removal'),
        };
      });
      let where = await placement();
      checked(t, `${label}: removal notice follows the Home head exactly once`, where.parent === 'view-home'
        && where.visible && where.afterHead && where.beforeContent && where.messages === 1 && where.undo, where);
      await open(page, 'add-search');
      const away = await page.evaluate(() => {
        const report = document.querySelector('#app-report');
        return {
          parent: report.parentElement.className,
          visible: report.checkVisibility(),
          beforeView: report.getBoundingClientRect().bottom
            <= document.querySelector('#view-add-search').getBoundingClientRect().top,
          undo: !![...report.querySelectorAll('button')].find((button) => button.textContent === 'Undo removal'),
        };
      });
      checked(t, `${label}: removal notice follows the reader above another view`,
        away.parent === 'wrap' && away.visible && away.beforeView && away.undo, away);
      await open(page, 'home');
      where = await placement();
      checked(t, `${label}: removal notice returns below the Home head`, where.parent === 'view-home'
        && where.visible && where.afterHead && where.beforeContent && where.messages === 1 && where.undo, where);
      await page.$eval('#cloud-sync-notice', (node) => { node.hidden = false; });
      await settle(page);
      const together = await page.evaluate(() => {
        const cloud = document.querySelector('#cloud-sync-notice').getBoundingClientRect();
        const report = document.querySelector('#app-report').getBoundingClientRect();
        return {
          cloudBeforeReport: report.top >= cloud.bottom + 7,
          overflow: document.documentElement.scrollWidth > innerWidth,
        };
      });
      checked(t, `${label}: cloud and removal notices keep their order and spacing`,
        together.cloudBeforeReport && !together.overflow, together);
      await page.$eval('#cloud-sync-notice', (node) => { node.hidden = true; });
      const notice = await page.$eval('.notice-act:has(.grow)', (node) => {
        const message = node.querySelector('.grow').getBoundingClientRect();
        const root = node.getBoundingClientRect();
        const actions = [...node.querySelectorAll('button')].map((button) => button.getBoundingClientRect());
        return { width: message.width, root: root.width, messageBottom: message.bottom,
          actionsTop: Math.min(...actions.map((box) => box.top)), wrap: getComputedStyle(node.querySelector('.grow')).overflowWrap };
      });
      checked(t, `${label}: notice has a full-width whole-word message above actions`, notice.width >= notice.root - 65
        && notice.actionsTop >= notice.messageBottom && notice.wrap === 'normal', notice);
      await page.$eval('.notice-act:has(.grow)', (node) => node.scrollIntoView({ block: 'center' }));
      await capture(page, profile, theme, 'removal-notice-large-text');
      const scaledStyle = await page.evaluate((ordinary) => {
        const scaled = document.documentElement.style.cssText;
        document.documentElement.style.cssText = ordinary;
        delete document.documentElement.dataset.iosLargestText;
        return scaled;
      }, ordinaryStyle);
      await settle(page);
      const ordinaryNotice = await page.$eval('.notice-act:has(.grow)', (node) => {
        const message = node.querySelector('.grow');
        const text = message.getBoundingClientRect();
        return { width: text.width, available: node.clientWidth,
          actionsBelow: [...node.querySelectorAll('button')].every((button) => button.getBoundingClientRect().top >= text.bottom),
          noExtraStop: message.scrollWidth <= message.clientWidth && message.scrollHeight <= message.clientHeight
            && !message.hasAttribute('tabindex') };
      });
      checked(t, `${label}: ordinary removal message fills its row above actions`,
        ordinaryNotice.width >= ordinaryNotice.available - 65 && ordinaryNotice.actionsBelow && ordinaryNotice.noExtraStop, ordinaryNotice);
      await capture(page, profile, theme, 'removal-notice');
      await page.evaluate((scaled, platform) => {
        document.documentElement.style.cssText = scaled;
        if (platform === 'ios') document.documentElement.dataset.iosLargestText = 'true';
      }, scaledStyle, profile.platform);
      await settle(page);
      const focusedUndo = await page.evaluate(() => {
        const undo = [...document.querySelectorAll('#app-report button')].find((node) => node.textContent === 'Undo removal');
        undo.focus();
        return document.activeElement === undo;
      });
      checked(t, `${label}: Undo remains keyboard focusable after moving between views`, focusedUndo);
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => !!JSON.parse(localStorage.getItem('mrt.state.v2')).lists['phone-layout']);
      checked(t, `${label}: Undo restores the removed list`, true);
      await open(page, 'home');
      await click(page, '#home-updates-toggle');
      const close = await page.$eval('#home-updates-close', (node) => {
        const range = document.createRange(); range.selectNodeContents(node);
        return new Set([...range.getClientRects()].map((box) => Math.round(box.top))).size;
      });
      checked(t, `${label}: What's new Close stays one line at large text`, close === 1, close);
      await capture(page, profile, theme, 'whats-new-large-text');
      await click(page, '#home-updates-close');
      checked(t, `${label}: What's new still closes`, await page.$eval('#home-updates', (node) => !node.open));
      if (profile.platform !== 'desktop') {
        await click(page, '#btn-chero-done');
        await page.waitForSelector('#home-continue #done-result');
        await settle(page);
        const done = await page.$eval('#home-continue #done-result', (node) => {
          const box = node.getBoundingClientRect();
          const message = node.querySelector('.grow');
          const undo = node.querySelector('button');
          const action = undo.getBoundingClientRect();
          const rail = document.querySelector('.rail-header').getBoundingClientRect();
          return {
            height: box.height, available: visualViewport.height - rail.height,
            wholeWords: getComputedStyle(message).overflowWrap === 'normal',
            focusable: (message.scrollHeight <= message.clientHeight && message.scrollWidth <= message.clientWidth)
              || message.getAttribute('tabindex') === '0',
            undoVisible: action.top >= box.top && action.bottom <= box.bottom,
          };
        });
        checked(t, `${label}: Done leaves a readable content band and usable Undo`, done.height < done.available / 2
          && done.wholeWords && done.focusable && done.undoVisible, done);
        await capture(page, profile, theme, 'done-large-text');
        const doneMessage = await page.$eval('#done-result .grow', (node, word) => {
          const previous = node.textContent;
          node.textContent = `${previous} ${word}`;
          return previous;
        }, longListName);
        await page.waitForFunction(() => {
          const message = document.querySelector('#done-result .grow');
          return message.scrollWidth > message.clientWidth && message.getAttribute('tabindex') === '0';
        });
        const longDone = await page.$eval('#done-result', (node) => {
          const message = node.querySelector('.grow');
          const undo = node.querySelector('button').getBoundingClientRect();
          const bar = node.getBoundingClientRect();
          return {
            page: document.documentElement.scrollWidth, visual: visualViewport.width,
            height: bar.height, available: visualViewport.height - document.querySelector('.rail-header').offsetHeight,
            undoVisible: undo.top >= bar.top && undo.bottom <= bar.bottom,
            focusable: message.getAttribute('tabindex') === '0',
          };
        });
        checked(t, `${label}: a long Done message stays scrollable without covering Undo or widening the page`,
          longDone.page <= longDone.visual + 1 && longDone.height < longDone.available / 2
          && longDone.undoVisible && longDone.focusable, longDone);
        await page.$eval('#done-result .grow', (node, original) => { node.textContent = original; }, doneMessage);
        await settle(page);
        await click(page, '#done-result button');
        await page.waitForFunction(() => !JSON.parse(localStorage.getItem('mrt.state.v2')).read[900002]);
        checked(t, `${label}: bounded Done Undo preserves its outcome`, true);
      }
      await open(page, 'home');
      await page.$eval('#cloud-sync-notice', (node) => { node.hidden = false; });
      await page.$eval('#cloud-sync-message', (node, word) => { node.textContent = word; }, longListName);
      await page.waitForFunction(() => {
        const message = document.querySelector('#cloud-sync-message');
        return message.scrollWidth > message.clientWidth && message.getAttribute('tabindex') === '0';
      });
      checked(t, `${label}: the shared cloud message receives keyboard scrolling when its text overflows`,
        await page.$eval('#cloud-sync-message', (node) => getComputedStyle(node).overflowX === 'auto'));
      await page.$eval('#cloud-sync-message', (node) => { node.textContent = 'Your progress differs between devices.'; });
      await page.waitForFunction(() => {
        const message = document.querySelector('#cloud-sync-message');
        return message.scrollWidth <= message.clientWidth && message.scrollHeight <= message.clientHeight
          && !message.hasAttribute('tabindex');
      });
      checked(t, `${label}: the cloud message loses the extra tab stop when its text fits`, true);
      await page.$eval('#cloud-sync-notice', (node) => { node.hidden = true; });
      for (const view of ['progress', 'new-to-comics', 'about', 'add-search']) {
        await open(page, view);
        const viewport = await page.evaluate(() => {
          const nav = document.querySelector('.rail-header').getBoundingClientRect();
          return { visual: visualViewport.width, layout: innerWidth, page: document.documentElement.scrollWidth,
            navLeft: nav.left, navRight: nav.right };
        });
        checked(t, `${label}: ${view} fits the visual viewport and all bottom tabs`, Math.abs(viewport.layout - viewport.visual) <= 1
          && viewport.page <= viewport.visual + 1 && (profile.platform === 'desktop'
            || (viewport.navLeft >= 0 && viewport.navRight <= viewport.visual + 1)), viewport);
        if (view === 'progress') checked(t, `${label}: Progress exercises a populated intrinsic grid`,
          await page.$$eval('#series-progress .lgroup', (nodes) => nodes.length > 0));
        await capture(page, profile, theme, `${view}-large-text`);
      }
      await open(page, 'add-search');
      await page.$eval('#search-q', (node) => { node.value = 'Avengers'; node.dispatchEvent(new Event('input', { bubbles: true })); });
      await page.waitForSelector('#search-lists-results .catalog-card-preview');
      await click(page, '#search-lists-results .catalog-card-preview');
      await page.waitForSelector('#preview[open]');
      await settle(page);
      const chrome = await page.$eval('#preview', (dialog) => {
        const head = dialog.querySelector('.dialog-head').getBoundingClientRect();
        const foot = dialog.querySelector('.dialog-foot').getBoundingClientRect();
        return { head: head.height, foot: foot.height, available: dialog.clientHeight, bodyBand: foot.top - head.bottom };
      });
      checked(t, `${label}: Preview keeps readable body between Close and actions`, chrome.head + chrome.foot < chrome.available * .7
        && chrome.bodyBand > 0, chrome);
      await capture(page, profile, theme, 'preview-large-text');
      await previewControls(page, t, `${label} large text`);
      await page.$eval('#preview', (dialog) => { dialog.scrollTop = dialog.scrollHeight; });
      await settle(page);
      const closeVisible = await page.$eval('#preview-close', (node) => {
        const r = node.getBoundingClientRect();
        const dialog = node.closest('dialog').getBoundingClientRect();
        return r.top >= dialog.top && r.bottom <= dialog.bottom;
      });
      checked(t, `${label}: Preview Close remains visible after scroll`, closeVisible);
      await capture(page, profile, theme, 'preview-large-text-scrolled');
      await click(page, '#preview-close');
      await page.waitForSelector('#preview:not([open])');
      await open(page, 'home');
      await page.evaluate(async () => {
        const { notify } = await import('/js/main.js');
        notify('#search-lists-report', 'Synthetic local warning.', 'warn', 'placement-local-test');
      });
      const overflow = async () => page.evaluate(() => ({
        global: document.querySelector('#app-report').textContent.includes('Synthetic local warning.'),
        local: document.querySelector('#search-lists-report').textContent.includes('Synthetic local warning.'),
      }));
      let relocated = await overflow();
      checked(t, `${label}: an off-screen view's warning appears in Home's global pane`,
        relocated.global && !relocated.local, relocated);
      await open(page, 'add-search');
      relocated = await overflow();
      checked(t, `${label}: the warning returns to its own pane without duplication`,
        !relocated.global && relocated.local, relocated);
      await open(page, 'home');
      relocated = await overflow();
      checked(t, `${label}: the warning follows the reader back to Home`,
        relocated.global && !relocated.local, relocated);
      await page.evaluate(async () => {
        const { notify } = await import('/js/main.js');
        notify('#app-report', 'Synthetic ordinary notice.', 'warn', 'placement-test');
        notify('#save-report', 'Synthetic save failure.', 'error', 'placement-save-test');
        document.querySelector('#blocked-banner').hidden = false;
      });
      const safety = await page.evaluate(() => {
        const save = document.querySelector('#save-report');
        const blocked = document.querySelector('#blocked-banner');
        const head = document.querySelector('#view-home > .head');
        return {
          saveRole: save.getAttribute('role'),
          saveTop: save.getBoundingClientRect().top,
          blockedTop: blocked.getBoundingClientRect().top,
          headTop: head.getBoundingClientRect().top,
          saveVisible: save.checkVisibility(),
          blockedVisible: blocked.checkVisibility(),
        };
      });
      checked(t, `${label}: save and unreadable-data warnings remain above Home`,
        safety.saveRole === 'alert' && safety.saveVisible && safety.blockedVisible
        && safety.saveTop <= safety.blockedTop && safety.blockedTop < safety.headTop, safety);
    }, selected ?? (process.argv.includes('--prove') ? [...profiles, androidPhoneProfiles[0]] : profiles));
  },
};

export const phoneLongNotice = {
  id: 'phone-long-notice',
  title: 'an unbroken list name stays readable without widening the phone viewport',
  async run(page, t, selected) {
    await forProfiles(page, t, async (profile, theme) => {
      const label = `${profile.platform} ${profile.width} ${theme}`;
      for (const size of ['ordinary', 'largest']) {
        if (size === 'largest') await largeText(page, profile);
        await open(page, 'read');
        if (profile.platform === 'desktop') await page.$eval('#list-actions', (node) => { node.open = true; });
        else await click(page, '#android-list-options');
        await click(page, '#btn-delete-list');
        await page.waitForSelector('#ask[open]');
        await click(page, '#ask-ok');
        await page.waitForFunction((name) => [...document.querySelectorAll('.notice-act .grow')]
          .some((node) => node.textContent.includes(name)), {}, longListName);
        await settle(page);
        const notice = await page.evaluate((name) => {
          const message = [...document.querySelectorAll('.notice-act .grow')]
            .find((node) => node.textContent.includes(name));
          const box = message.getBoundingClientRect();
          const parent = message.parentElement.getBoundingClientRect();
          const word = document.createRange();
          const text = message.firstChild;
          const start = text.textContent.indexOf(name);
          word.setStart(text, start);
          word.setEnd(text, start + name.length);
          const rail = document.querySelector('.rail-header').getBoundingClientRect();
          return {
            visual: visualViewport.width, layout: innerWidth, page: document.documentElement.scrollWidth,
            rail: { left: rail.left, right: rail.right, width: rail.width },
            message: {
              width: box.width, height: box.height, parentWidth: parent.width, scrollWidth: message.scrollWidth,
              overflowX: getComputedStyle(message).overflowX, overflowWrap: getComputedStyle(message).overflowWrap,
              wordBreak: getComputedStyle(message).wordBreak, tabIndex: message.getAttribute('tabindex'),
              wordLines: new Set([...word.getClientRects()].map((rect) => Math.round(rect.top))).size,
            },
            actions: [...message.parentElement.querySelectorAll('button')].map((button) => {
              const action = button.getBoundingClientRect();
              return { name: button.textContent.trim(), below: action.top >= box.bottom - 0.5 };
            }),
          };
        }, longListName);
        checked(t, `${label} ${size}: the whole word stays inside a scrollable message without widening the page`,
          Math.abs(notice.visual - notice.layout) <= 1 && notice.page <= notice.visual + 1
          && (profile.platform === 'desktop' || (notice.rail.width > 0 && notice.rail.left >= 0
            && notice.rail.right <= notice.visual + 1))
          && notice.message.width > notice.message.parentWidth * .8
          && notice.message.scrollWidth > notice.message.width
          && notice.message.overflowX === 'auto' && notice.message.overflowWrap === 'normal'
          && notice.message.wordBreak === 'normal' && notice.message.wordLines === 1
          && notice.message.height >= (profile.platform === 'android' ? 48 : 44),
          notice);
        checked(t, `${label} ${size}: Undo and Dismiss remain below the message`,
          ['Undo removal', 'Dismiss'].every((name) => notice.actions.some((action) => action.name === name && action.below)),
          notice.actions);
        await page.evaluate((name) => {
          const message = [...document.querySelectorAll('.notice-act .grow')]
            .find((node) => node.textContent.includes(name));
          message.scrollLeft = 0;
          message.focus();
        }, longListName);
        await page.keyboard.press('ArrowRight');
        await settle(page);
        const keyboard = await page.evaluate((name) => {
          const message = [...document.querySelectorAll('.notice-act .grow')]
            .find((node) => node.textContent.includes(name));
          return { focus: document.activeElement === message, tabIndex: message.getAttribute('tabindex'), scrollLeft: message.scrollLeft };
        }, longListName);
        checked(t, `${label} ${size}: keyboard focus scrolls the complete message`,
          keyboard.focus && keyboard.tabIndex === '0' && keyboard.scrollLeft > 0, keyboard);
        if (profile.platform !== 'desktop') {
          const touch = await page.evaluate((name) => {
            const message = [...document.querySelectorAll('.notice-act .grow')]
              .find((node) => node.textContent.includes(name));
            message.scrollIntoView({ block: 'center' });
            message.scrollLeft = 0;
            const box = message.getBoundingClientRect();
            return { start: box.left + box.width * .8, end: box.left + box.width * .2, y: box.top + box.height / 2 };
          }, longListName);
          await page.touchscreen.touchStart(touch.start, touch.y);
          await page.touchscreen.touchMove(touch.end, touch.y);
          await page.touchscreen.touchEnd();
          await settle(page);
          const scrolled = await page.evaluate((name) => [...document.querySelectorAll('.notice-act .grow')]
            .find((node) => node.textContent.includes(name)).scrollLeft, longListName);
          checked(t, `${label} ${size}: a touch swipe scrolls the complete message`, scrolled > 0, { ...touch, scrolled });
        }
        const tailVisible = await page.evaluate((name) => {
          const message = [...document.querySelectorAll('.notice-act .grow')]
            .find((node) => node.textContent.includes(name));
          message.scrollLeft = message.scrollWidth;
          const text = message.firstChild;
          const end = text.textContent.indexOf(name) + name.length;
          const tail = document.createRange();
          tail.setStart(text, end - 1);
          tail.setEnd(text, end);
          const char = tail.getBoundingClientRect();
          const box = message.getBoundingClientRect();
          return char.left >= box.left && char.right <= box.right + 0.5;
        }, longListName);
        checked(t, `${label} ${size}: the end of the unbroken name is reachable`, tailVisible);
        const accessibility = await page.createCDPSession();
        const { nodes } = await accessibility.send('Accessibility.getFullAXTree');
        await accessibility.detach();
        checked(t, `${label} ${size}: the complete message remains in the accessibility tree`,
          nodes.some((node) => !node.ignored && node.name?.value?.includes(longListName)));
        await page.waitForFunction((name) => document.querySelector('#announcer').textContent.includes(name), {}, longListName);
        const announcement = await page.$eval('#announcer', (node) => node.textContent);
        checked(t, `${label} ${size}: the removal and both choices are announced`,
          announcement.includes(longListName) && announcement.includes('Undo removal') && announcement.includes('Dismiss'),
          announcement);
        const choice = size === 'ordinary' ? 'Undo removal' : 'Dismiss';
        await page.evaluate((name, action) => {
          const message = [...document.querySelectorAll('.notice-act .grow')]
            .find((node) => node.textContent.includes(name));
          const button = [...message.parentElement.querySelectorAll('button')]
            .find((candidate) => candidate.textContent.trim() === action);
          button.click();
        }, longListName, choice);
        await page.waitForFunction((id, restored) =>
          Boolean(JSON.parse(localStorage.getItem('mrt.state.v2')).lists[id]) === restored, {}, listId, size === 'ordinary');
        checked(t, `${label} ${size}: ${choice} ${size === 'ordinary' ? 'restores the list' : 'leaves it removed'}`, true);
      }
    }, selected ?? [profiles[0], profiles[1]], catalog, longInitial);
  },
};

async function phoneViewport(page) {
  return page.evaluate(() => {
    const nav = document.querySelector('.rail-header').getBoundingClientRect();
    return {
      visual: visualViewport.width, visualHeight: visualViewport.height, layout: innerWidth,
      page: document.documentElement.scrollWidth,
      nav: { left: nav.left, top: nav.top, right: nav.right, bottom: nav.bottom, width: nav.width, height: nav.height },
    };
  });
}

function phoneViewportFits(viewport) {
  return Math.abs(viewport.layout - viewport.visual) < 0.5
    && viewport.page <= viewport.visual
    && viewport.nav.width > 0 && viewport.nav.height > 0 && viewport.nav.left >= 0 && viewport.nav.top >= 0
    && viewport.nav.right <= viewport.visual + 0.5
    && viewport.nav.bottom <= viewport.visualHeight + 0.5;
}

export const phoneSearchReflow = {
  id: 'phone-search-reflow',
  title: 'saved and unsaved Search results fit the phone viewport at ordinary and largest text',
  async run(page, t, selected) {
    await forProfiles(page, t, async (profile, theme) => {
      const label = `${profile.platform} ${profile.width} ${theme}`;
      await open(page, 'add-search');
      await page.$eval('#search-q', (node) => {
        node.value = 'House of M';
        node.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await page.waitForSelector('#search-lists-results [data-story="list:house-of-m-essential"] > .btn');
      for (const size of ['ordinary', 'largest']) {
        if (size === 'largest') await largeText(page, profile);
        const viewport = await phoneViewport(page);
        const rows = await page.$$eval('#search-lists-results .catalog-row', (nodes) => nodes.map((row) => {
          const action = row.querySelector(':scope > .btn');
          const rowBox = row.getBoundingClientRect();
          const buttonBox = action?.getBoundingClientRect();
          const text = document.createRange();
          if (action) text.selectNodeContents(action);
          return {
            story: row.dataset.story, width: row.clientWidth, scroll: row.scrollWidth,
            action: action?.textContent.trim(), name: action?.getAttribute('aria-label'),
            inside: Boolean(buttonBox) && buttonBox.left >= rowBox.left
              && buttonBox.right <= rowBox.right + 0.5 && action.scrollWidth <= action.clientWidth + 1,
            lines: new Set([...text.getClientRects()].filter((rect) => rect.width > 0)
              .map((rect) => Math.round(rect.top))).size,
          };
        }));
        const saved = rows.find((row) => row.story === 'list:house-of-m');
        const unsaved = rows.find((row) => row.story === 'list:house-of-m-essential');
        checked(t, `${label} ${size}: Search rows and bottom tabs fit the visual viewport`,
          phoneViewportFits(viewport) && rows.length >= 2
          && rows.every((row) => row.scroll <= row.width + 1 && row.inside), { viewport, rows });
        checked(t, `${label} ${size}: saved Open and unsaved Add retain their names and Open stays whole`,
          saved?.action === 'Open →' && saved.name?.startsWith('Open')
          && saved.lines === 1 && unsaved?.action === 'Add to library'
          && unsaved.name?.startsWith('Add to library:'), { saved, unsaved });
        if (size === 'largest') {
          await capturePhoneContent(page, profile, theme, `search-reflow-${size}`,
            '#search-lists-results [data-story="list:house-of-m-essential"] > .btn');
        }
      }
      for (const id of ['house-of-m', 'house-of-m-essential']) {
        const selector = `#search-lists-results [data-story="list:${id}"] > .btn`;
        await page.$eval(selector, (node) => node.scrollIntoView({ block: 'center' }));
        await settle(page);
        const target = await page.$eval(selector, (node) => {
          node.focus({ preventScroll: true });
          const box = node.getBoundingClientRect();
          const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
          return { focused: document.activeElement === node, hit: node.contains(hit), width: box.width, height: box.height };
        });
        checked(t, `${label} largest: ${id} action is focusable and under its pointer target`,
          target.focused && target.hit && target.width >= 44 && target.height >= 44, target);
      }
    }, selected ?? [profiles[1]], reflowCatalog);
  },
};

// At the largest iOS text a long series or creator name could not wrap past Open, so Search widened
// a 390 wide page to as much as 535 CSS pixels (#1240), and every query here went past the edge on
// the prepared iOS bundle. Aaron is the one that reaches the creator rows. At ordinary text many of
// these rows squeezed Open onto two lines or more on every phone, and onto four on Android 360.
// Removing both rules failed 92 of these 136 checks on iOS 390 and 375, with the phone stylesheets
// injected into the web page, and 82 of 136 on the prepared Android build at 360 and 412. Removing
// only the phone list row rule still failed 2, Annihilation: Conquest running 12.8 pixels too wide
// for its row at the largest text on the 375 wide iPhone.
const searchRowCases = [
  { query: 'Secret', scope: 'series' },
  { query: 'Extraordinary', scope: 'series' },
  { query: 'Annihilation', scope: 'series' },
  { query: 'Aaron', scope: 'creators' },
];

async function searchRows(page) {
  return page.evaluate(() => {
    const shown = (node) => node.getClientRects().length > 0;
    const reach = (rects) => Math.max(-Infinity, ...[...rects].filter((rect) => rect.width > 0).map((rect) => rect.right));
    const lines = (range) => new Set([...range.getClientRects()].filter((rect) => rect.width > 0)
      .map((rect) => Math.round(rect.top))).size;
    const texts = (node) => {
      const found = [];
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      for (let text = walker.nextNode(); text; text = walker.nextNode()) found.push(text);
      return found;
    };
    const textReach = (node) => Math.max(-Infinity, ...texts(node).map((text) => {
      const range = document.createRange();
      range.selectNodeContents(text);
      return reach(range.getClientRects());
    }));
    // A word is a run of letters or digits, so a line break after a hyphen or a colon is not a split.
    const split = (node) => texts(node).flatMap((text) => [...text.data.matchAll(/[\p{L}\p{N}]+/gu)]
      .filter((match) => {
        const range = document.createRange();
        range.setStart(text, match.index);
        range.setEnd(text, match.index + match[0].length);
        return lines(range) > 1;
      }).map((match) => match[0]));
    const round = (value) => Math.round(value * 10) / 10;
    const rows = [];
    for (const group of document.querySelectorAll('#search-panes .search-group')) {
      if (group.hidden || !shown(group)) continue;
      const pane = group.getBoundingClientRect();
      for (const row of group.querySelectorAll('.search-row')) {
        if (!shown(row)) continue;
        const box = row.getBoundingClientRect();
        const style = getComputedStyle(row);
        const inner = box.right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth);
        const main = row.querySelector('.result-main');
        const title = row.querySelector('.result-title');
        const action = row.querySelector(':scope > .btn');
        const words = document.createRange();
        if (action) words.selectNodeContents(action);
        rows.push({
          group: group.id.replace('search-', ''), list: row.classList.contains('catalog-row'),
          title: title?.textContent.trim(), pane: round(box.right - pane.right),
          elements: round(Math.max(-Infinity, ...[...row.querySelectorAll('*')].map((node) => reach(node.getClientRects()))) - inner),
          text: main ? round(textReach(main) - main.getBoundingClientRect().right) : null,
          scroll: row.scrollWidth - row.clientWidth,
          action: action?.textContent.trim(), actionLines: action ? lines(words) : 0,
          actionClipped: !action || action.scrollWidth > action.clientWidth + 1,
          actionSplit: action ? split(action) : [], titleSplit: title ? split(title) : [],
        });
      }
    }
    return rows;
  });
}

export const phoneSearchRowsFit = {
  id: 'phone-search-rows-fit',
  title: 'Search list, series and creator rows fit the phone at ordinary and largest text',
  async run(page, t, selected) {
    await forProfiles(page, t, async (profile, theme) => {
      const label = `${profile.platform} ${profile.width} ${theme}`;
      await open(page, 'add-search');
      for (const size of ['ordinary', 'largest']) {
        if (size === 'largest') await largeText(page, profile);
        let lists = 0;
        for (const { query, scope } of searchRowCases) {
          await page.$eval('#search-q', (node, value) => {
            node.value = value;
            node.dispatchEvent(new Event('input', { bubbles: true }));
          }, query);
          await page.waitForFunction((value) =>
            document.querySelector('#search-count').textContent === `Top results for \u201c${value}\u201d`, {}, query);
          // The count line names the query in the same task as the keystroke, but every result row
          // waits for the series and creator name indexes, which the first query downloads. On a
          // loaded runner the first query was measured with 0 rows (#1451). Its own scope's group holds
          // rows only once this query's results have rendered, so measuring waits for that. With
          // both index downloads held back 3 s, 3 runs without this wait each failed 72 of 136,
          // starting with that same row, and 3 runs with it passed 136 of 136.
          await page.waitForFunction((kind) =>
            document.querySelector(`#search-${kind}:not([hidden]) .search-row`) !== null, {}, scope);
          await settle(page);
          for (const shownScope of ['top', scope]) {
            if (shownScope !== 'top') {
              await page.select('#search-scope', shownScope);
              await settle(page);
            }
            const viewport = await phoneViewport(page);
            const rows = await searchRows(page);
            if (shownScope === 'top') lists += rows.filter((row) => row.list).length;
            const named = rows.filter((row) => !row.list).length;
            const outside = rows.filter((row) => row.pane > 0.5 || row.elements > 0.5 || row.text > 0.5
              || row.scroll > 1 || row.actionClipped);
            const name = `${label} ${size}, ${shownScope} for ${query}`;
            checked(t, `${name}: every row and its text stay inside the pane and the page does not scroll sideways`,
              phoneViewportFits(viewport) && rows.length > 0 && (shownScope === 'top' || named > 0) && outside.length === 0,
              { viewport, rows: rows.length, named, outside });
            const broken = rows.filter((row) => row.actionSplit.length > 0
              || (!row.list && (row.action !== 'Open' || row.actionLines !== 1))
              || (size === 'ordinary' && row.titleSplit.length > 0));
            checked(t, `${name}: Open stays whole on one line and no action${size === 'ordinary' ? ' or title' : ''} splits a word`,
              broken.length === 0, broken);
          }
          await page.select('#search-scope', 'top');
          await settle(page);
        }
        checked(t, `${label} ${size}: Top showed Reading List rows for at least one query`, lists > 0, { lists });
      }
    }, selected ?? [{ width: 390, height: 844, platform: 'ios' }, profiles[1]], actualCatalog);
  },
};

export const phoneCatalogReflow = {
  id: 'phone-catalog-reflow',
  title: 'the catalog description fits the phone viewport at ordinary and largest text',
  async run(page, t, selected) {
    await forProfiles(page, t, async (profile, theme) => {
      const label = `${profile.platform} ${profile.width} ${theme}`;
      await open(page, 'catalog');
      await page.$eval('#catalog-q', (node) => {
        node.value = 'New X-Men: Assault on Weapon Plus';
        node.dispatchEvent(new Event('input', { bubbles: true }));
      });
      const selector = '#catalog-results [data-story="list:marvel-knights-to-planet-x-73"] .catalog-card-title span';
      await page.waitForSelector(selector);
      for (const size of ['ordinary', 'largest']) {
        if (size === 'largest') await largeText(page, profile);
        const viewport = await phoneViewport(page);
        const description = await page.$eval(selector, (node) => {
          const box = node.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(node);
          const lines = [...range.getClientRects()].filter((rect) => rect.width > 0);
          return {
            text: node.textContent, width: node.clientWidth, scroll: node.scrollWidth,
            lines: lines.length, inside: lines.every((rect) => rect.left >= box.left - 0.5 && rect.right <= box.right + 0.5),
          };
        });
        checked(t, `${label} ${size}: the real catalog title and bottom tabs fit the visual viewport`,
          phoneViewportFits(viewport) && description.text.includes('Assault on Weapon Plus')
          && description.scroll <= description.width + 1 && description.lines > 0 && description.inside,
          { viewport, description });
        if (size === 'largest') {
          await capturePhoneContent(page, profile, theme, `catalog-reflow-${size}`, selector);
        }
      }
    }, selected ?? [profiles[1]], reflowCatalog);
  },
};

export function dataReflowScenario({ cloudFixtureHost, installCloudFixture, seedFixtureState, open }) {
  return {
    id: 'narrow-data-reflow',
    title: 'backup file controls fit a narrow Windows window with and without cloud backup',
    async run(page, t) {
      await page.setViewport({ width: 480, height: 800 });
      await seedFixtureState(page);
      const noCloud = page.waitForResponse((response) =>
        new URL(response.url()).pathname === '/__recap_cloud__/v1/status' && response.status() === 404);
      await open(page, '/#/data');
      await noCloud;
      await page.waitForSelector('#view-data:not([hidden])');
      const tokens = await page.evaluate(() => Object.fromEntries(
        ['--t-caption', '--t-body', '--t-body-lg', '--t-subtitle', '--t-title', '--t-title-lg']
          .map((token) => [token, parseFloat(getComputedStyle(document.documentElement).getPropertyValue(token))]),
      ));
      const measure = async (state) => {
        for (const theme of ['light', 'dark']) {
          for (const size of ['ordinary', 'largest']) {
            await page.evaluate(({ values, chosen, scaled }) => {
              document.documentElement.dataset.theme = chosen;
              for (const [token, value] of Object.entries(values)) {
                document.documentElement.style.setProperty(token, `${value * (scaled ? 2 : 1)}px`);
              }
            }, { values: tokens, chosen: theme, scaled: size === 'largest' });
            await settle(page);
            const layout = await page.evaluate(() => {
              const inputs = ['restore-complete', 'restore-file', 'restore-draft']
                .map((id) => document.getElementById(id))
                .filter((node) => node && node.checkVisibility() && !node.closest('[hidden]'));
              return {
                visual: visualViewport.width, layout: innerWidth, page: document.documentElement.scrollWidth,
                files: inputs.map((node) => {
                  const box = node.getBoundingClientRect();
                  const row = node.closest('.field-row')?.getBoundingClientRect();
                  return {
                    id: node.id, label: node.labels?.[0]?.textContent.trim(), disabled: node.disabled,
                    left: box.left, right: box.right, rowLeft: row?.left, rowRight: row?.right,
                    width: box.width, height: box.height,
                  };
                }),
              };
            });
            checked(t, `${state} ${theme} ${size}: file controls and the page fit the 480px visual viewport`,
              layout.layout === layout.visual && layout.page <= layout.visual
              && ['restore-complete', 'restore-file', 'restore-draft'].every((id) => layout.files.some((input) => input.id === id))
              && layout.files.every((input) => input.label && !input.disabled && input.width > 0 && input.height >= 44
                && input.rowLeft !== undefined && input.rowRight !== undefined
                && input.left >= input.rowLeft - 0.5 && input.right <= input.rowRight + 0.5),
              layout);
            if (state === 'connected' && theme === 'dark' && size === 'largest') {
              await page.$eval('#restore-file', (node) => node.scrollIntoView({ block: 'center' }));
              await settle(page);
              await capture(page, { platform: 'desktop', width: 480, height: 800 }, theme, 'data-reflow-connected-largest');
            }
          }
        }
      };
      checked(t, 'the unconfigured build has no cloud card', await page.$eval('#cloud-backup', (node) => node.hidden));
      await measure('without cloud');

      const fixture = cloudFixtureHost();
      await installCloudFixture(page, fixture);
      await page.reload({ waitUntil: 'load' });
      await page.waitForSelector('#cloud-backup:not([hidden]) #btn-cloud-sign-in:not([hidden])');
      await measure('signed out');
      await page.$eval('#btn-cloud-sign-in', (node) => node.click());
      await page.waitForFunction(() => document.querySelector('#cloud-backup-status').textContent.includes('Finish signing in'));
      fixture.signedIn();
      await page.waitForFunction(() => document.querySelector('#cloud-backup-status').textContent.startsWith('Connected to OneDrive'),
        { timeout: 15000 });
      await page.waitForSelector('#cloud-auto:not([hidden])');
      await measure('connected');
      for (const id of ['restore-complete', 'restore-file', 'restore-draft']) {
        await page.$eval(`#${id}`, (node) => node.scrollIntoView({ block: 'center' }));
        await settle(page);
        const target = await page.$eval(`#${id}`, (node) => {
          node.focus({ preventScroll: true });
          const box = node.getBoundingClientRect();
          return {
            focus: document.activeElement === node,
            hit: node.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)),
          };
        });
        checked(t, `connected largest: ${id} is focusable and under its pointer target`, target.focus && target.hit, target);
      }
    },
  };
}

const referenceFiles = new Map();
function referenceFile(ref, path) {
  const key = `${ref}:${path}`;
  if (!referenceFiles.has(key)) {
    try {
      referenceFiles.set(key, execFileSync('git', ['show', key], { encoding: 'utf8', maxBuffer: 1 << 26 }));
    } catch (error) {
      throw new Error(`The Continue card comparison needs ${key}; fetch full history first. ${error.message}`, { cause: error });
    }
  }
  return referenceFiles.get(key);
}

// The reference is a commit's stylesheets and action classes swapped into the same page. Until
// reading-journey item 1 (owner, 2026-12-28) the wide card was pinned to main before #1178 and the phone
// cards to a595e409 and, for iOS, 9886626b. That item restyles the populated card at every width (the
// next comic at the subtitle size) and on phones (padding and actions sharing a row), so every profile
// moved: the card went from 294 to 287px tall at 820 x 1180 and from 648 to 538px at 360 x 800. Every
// layer now has to keep the card that commit shipped.
const HOME_CARD = 'f4b36d1af1b760c8946804dd0723803cbff1a0ee';

async function measureContinueCard(page) {
  await settle(page);
  return page.evaluate(() => {
    const root = document.querySelector('#home-continue').getBoundingClientRect();
    const rect = (node) => {
      const box = node.getBoundingClientRect();
      return [box.left - root.left, box.top - root.top, box.width, box.height].map((value) => Math.round(value * 100) / 100);
    };
    const boxes = { card: [0, 0, root.width, root.height].map((value) => Math.round(value * 100) / 100) };
    for (const selector of ['.art', '.chero-body', '#chero-h', '#chero-count', '#chero-bar', '#chero-next', '#chero-actions']) {
      boxes[selector] = rect(document.querySelector(`#home-continue ${selector}`));
    }
    const styles = {};
    for (const node of document.querySelectorAll('#chero-actions .btn')) {
      boxes[node.id] = rect(node);
      const style = getComputedStyle(node);
      styles[node.id] = ['display', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'fontSize', 'fontWeight',
        'backgroundColor', 'color', 'borderTopColor', 'borderTopLeftRadius', 'textDecorationLine', 'minHeight', 'lineHeight',
        'textAlign'].map((key) => `${key}=${style[key]}`).join(' ');
    }
    // Done's confirmation follows the actions and is fixed over the bottom bar on Android phones, so its
    // viewport box is compared too. A stand-in is used because the real one retires on a timer.
    const probe = document.createElement('p');
    probe.id = 'done-result';
    probe.className = 'notice notice-ok notice-act';
    probe.innerHTML = '<span class="grow">Marked as read.</span><button type="button" class="quiet">Undo</button>';
    document.querySelector('#chero-actions').after(probe);
    const bar = probe.getBoundingClientRect();
    boxes['done-result'] = [bar.left, bar.top, bar.width, bar.height].map((value) => Math.round(value * 100) / 100);
    probe.remove();
    return { boxes, styles, textAlign: getComputedStyle(document.querySelector('.chero-in')).textAlign };
  });
}

async function applyReferenceCard(page, ref) {
  const sheets = {
    // Compare every box after giving the reference the same wider action gaps.
    styles: referenceFile(ref, 'src/styles.css').replace('.cta { display: flex; gap: var(--space-4);',
      '.cta { display: flex; gap: var(--space-5);'),
    mobile: referenceFile(ref, 'packaging/android/web/mobile.css'),
    ios: referenceFile(ref, 'packaging/ios/web/ios.css'),
  };
  const html = referenceFile(ref, 'src/index.html');
  const classes = Object.fromEntries(['read', 'done', 'open', 'deferred'].map((id) => {
    const match = html.match(new RegExp(`class="([^"]+)" id="btn-chero-${id}"`));
    if (!match) throw new Error(`${ref} has no class for btn-chero-${id}`);
    return [id, match[1]];
  }));
  const swapped = await page.evaluate((sheets, current, classes, wrapped) => {
    const swaps = [];
    const replace = (node, text, name) => {
      const style = document.createElement('style');
      style.textContent = text;
      node.replaceWith(style);
      swaps.push(name);
    };
    for (const link of document.querySelectorAll('link[rel="stylesheet"]')) {
      const path = new URL(link.href).pathname;
      if (path.endsWith('/styles.css')) replace(link, sheets.styles, 'styles');
      else if (path.endsWith('/mobile.css')) replace(link, sheets.mobile, 'mobile');
      else if (path.endsWith('/ios.css')) replace(link, sheets.ios, 'ios');
    }
    for (const style of document.querySelectorAll('style')) {
      if (style.textContent === current.mobile) replace(style, sheets.mobile, 'mobile overlay');
      else if (style.textContent === current.ios) replace(style, sheets.ios, 'ios overlay');
    }
    for (const [id, name] of Object.entries(classes)) document.querySelector(`#btn-chero-${id}`).className = name;
    // P3, approved by the owner on 2026-12-12, caps text weights at 600. A content-sized button is
    // narrower at the lower weight, so the cap is applied to the reference before it is measured and
    // every box and style is still compared exactly.
    for (const button of document.querySelectorAll('#chero-actions .btn')) {
      if (Number(getComputedStyle(button).fontWeight) > 600) button.style.fontWeight = '600';
    }
    const wrapper = document.querySelector('.chero-primary-actions');
    if (wrapper && !wrapped) wrapper.replaceWith(...wrapper.childNodes);
    return swaps;
  }, sheets, { mobile: mobileCss, ios: iosCss }, classes, html.includes('class="chero-primary-actions"'));
  return swapped;
}

function sameCard(now, then) {
  const drift = [];
  for (const [key, box] of Object.entries(then.boxes)) {
    const mine = now.boxes[key];
    if (!mine || mine.some((value, index) => Math.abs(value - box[index]) > 0.5)) drift.push({ key, now: mine, then: box });
  }
  for (const [key, style] of Object.entries(then.styles)) {
    if (now.styles[key] !== style) drift.push({ key, now: now.styles[key], then: style });
  }
  if (now.textAlign !== then.textAlign) drift.push({ key: 'text-align', now: now.textAlign, then: then.textAlign });
  return drift;
}

const wideCardProfiles = [
  { width: 1280, height: 900, platform: 'desktop', ref: HOME_CARD },
  { width: 820, height: 1180, platform: 'desktop', ref: HOME_CARD },
  { width: 844, height: 390, platform: 'desktop', ref: HOME_CARD },
  { width: 820, height: 1180, platform: 'ios', ref: HOME_CARD },
  { width: 844, height: 390, platform: 'ios', ref: HOME_CARD },
  { width: 820, height: 1180, platform: 'android', ref: HOME_CARD },
  { width: 844, height: 390, platform: 'android', ref: HOME_CARD },
  { width: 393, height: 852, platform: 'ios', ref: HOME_CARD },
  { width: 360, height: 800, platform: 'android', ref: HOME_CARD },
  // A short phone landscape keeps the side-by-side card and its Done bar, and so does split screen.
  { width: 592, height: 360, platform: 'android', ref: HOME_CARD },
  { width: 400, height: 480, platform: 'android', ref: HOME_CARD },
];

export const continueWideMatchesMain = {
  id: 'continue-wide-matches-main',
  title: 'Continue keeps the approved card on every layer, wide and phone',
  async run(page, t, selected) {
    const androidOnly = selected?.every((profile) => profile.platform === 'android');
    const chosen = androidOnly ? wideCardProfiles.filter((profile) => profile.platform === 'android') : wideCardProfiles;
    await forProfiles(page, t, async (profile, theme) => {
      const label = `${profile.platform} ${profile.width}x${profile.height} ${theme}`;
      await page.$eval('#home-continue', (node) => node.scrollIntoView({ block: 'center' }));
      await capture(page, profile, theme, 'continue-card');
      const now = await measureContinueCard(page);
      const swaps = await applyReferenceCard(page, profile.ref);
      const then = await measureContinueCard(page);
      const drift = sameCard(now, then);
      checked(t, `${label}: apart from wider action gaps, Continue matches ${profile.ref.slice(0, 8)}`,
        swaps.length > 0 && drift.length === 0, { swaps, drift });
    }, chosen);
  },
};

const guidePillProfiles = [
  { width: 1280, height: 900, platform: 'desktop' },
  { width: 393, height: 852, platform: 'ios' },
  { width: 360, height: 800, platform: 'android' },
  { width: 320, height: 640, platform: 'android' },
];

// The New to comics? card's button sits below its heading, whole on one line whenever the card is
// wide enough. The heading has the card's full width, so at the largest text it may wrap between
// words at 320 to 393 pixels, but it is never clipped or split mid-word, and the page never widens.
function guideLayout() {
  const link = document.querySelector('#home-new-reader a[href="#/new-to-comics"]');
  const heading = document.querySelector('#home-new-reader-h');
  const card = link.closest('.card');
  const lines = (node, start = 0, end = node.length) => {
    const range = document.createRange();
    range.setStart(node, start); range.setEnd(node, end);
    return new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size;
  };
  const saved = link.getAttribute('style');
  link.style.whiteSpace = 'nowrap'; link.style.maxWidth = 'none';
  const natural = link.getBoundingClientRect().width;
  if (saved === null) link.removeAttribute('style'); else link.setAttribute('style', saved);
  const box = link.getBoundingClientRect();
  const head = heading.getBoundingClientRect();
  const cardBox = card.getBoundingClientRect();
  const below = box.top >= head.bottom - 1;
  const wholeFits = natural <= link.parentElement.clientWidth + 0.5;
  const text = heading.firstChild;
  const headingWordSplit = [...text.data.matchAll(/\S+/g)].some((word) => lines(text, word.index, word.index + word[0].length) > 1);
  return { natural: Math.round(natural), card: Math.round(cardBox.width), heading: Math.round(head.width), below,
    buttonLines: lines(link.firstChild), headingLines: lines(text), headingWordSplit,
    headingClipped: heading.scrollWidth > heading.clientWidth + 1,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    ok: below && (!wholeFits || lines(link.firstChild) === 1)
      && !headingWordSplit && heading.scrollWidth <= heading.clientWidth + 1
      && document.documentElement.scrollWidth <= document.documentElement.clientWidth };
}

const guideButton = '#home-new-reader a[href="#/new-to-comics"]';

async function paintedPixel(page, x, y) {
  const scroll = await page.evaluate(() => ({ x: scrollX, y: scrollY }));
  const shot = decodePng(await page.screenshot({ clip: { x: Math.round(x) + scroll.x, y: Math.round(y) + scroll.y, width: 1, height: 1 } }));
  return shot.pixel(0, 0);
}

// Each mode is a state a reader can put the button in: at rest, under the pointer, and reached by Tab.
// Focus is reached by a real Tab from a throwaway stop just before the button, so the ring measured is
// the one :focus-visible paints for keyboard users. The ring is sampled in the gap-plus-half-width band
// below the button and compared with the same pixel unfocused, which is what it has to stand out from.
async function guidePillContrast(page, mode) {
  // The page can re-place its scroll while it settles: measured at 320x640, scrollY moved from 699 to
  // 1393 after the button was centered, leaving its text at -422px, and the pixel sampled at the
  // earlier coordinates landed on another card (1.17:1). So every reading is taken from one settled,
  // on-screen geometry, re-centered if the page moved, and the background sample must land on the
  // guide card itself.
  const measure = () => page.$eval(guideButton, (node) => {
    const rect = node.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(node);
    const text = [...range.getClientRects()].find((part) => part.width && part.height);
    const css = getComputedStyle(document.documentElement);
    const ring = parseFloat(css.getPropertyValue('--focus-offset')) + parseFloat(css.getPropertyValue('--focus-width')) / 2;
    return { left: rect.left, top: rect.top, width: rect.width, height: rect.height, textLeft: text.left, textTop: text.top,
      ring, visible: rect.top >= 0 && rect.bottom + ring + 1 <= innerHeight };
  });
  const point = (box) => (mode === 'hover' ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : { x: 0, y: 0 });
  const place = async () => {
    let box;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await page.$eval(guideButton, (node) => node.scrollIntoView({ block: 'center' }));
      await settle(page);
      box = await measure();
      if (box.visible) break;
    }
    const at = point(box);
    await page.mouse.move(at.x, at.y);
    await settle(page);
    return measure();
  };
  let focus = null;
  if (mode === 'focus') {
    await page.$eval(guideButton, (node) => {
      const stop = document.createElement('button');
      stop.id = 'guide-focus-stop';
      stop.style.cssText = 'position: fixed; left: 0; top: 0; width: 1px; height: 1px; opacity: 0;';
      node.before(stop);
      stop.focus();
    });
    await page.keyboard.press('Tab');
  }
  let box = await place();
  if (!box.visible) box = await place();
  if (mode === 'focus') {
    focus = await page.$eval(guideButton, (node) => ({ active: document.activeElement === node,
      visible: node.matches(':focus-visible'), outline: getComputedStyle(node).outlineStyle }));
  }
  const state = await page.$eval(guideButton, (node) => ({ hovered: node.matches(':hover'), colour: getComputedStyle(node).color }));
  const sample = { x: box.textLeft - 3, y: box.textTop + 1 };
  const onGuide = await page.evaluate(({ x, y }) => Boolean(document.elementFromPoint(x, y)?.closest('#home-new-reader')), sample);
  const background = await paintedPixel(page, sample.x, sample.y);
  const text = state.colour.match(/\d+/g).slice(0, 3).map(Number);
  const row = { mode, text, background, onGuide, visible: box.visible, hovered: state.hovered,
    ratio: onGuide && box.visible && (mode !== 'hover' || state.hovered) ? Math.round(ratio(text, background) * 100) / 100 : 0 };
  if (mode === 'focus') {
    // The ring and the same pixel unfocused are read at one geometry: focused first, then blurred in
    // place, and the comparison only counts if the button has not moved in between.
    const ringPoint = { x: box.left + box.width / 2, y: box.top + box.height + box.ring };
    const ring = await paintedPixel(page, ringPoint.x, ringPoint.y);
    await page.evaluate(() => { document.activeElement?.blur(); });
    await settle(page);
    const after = await measure();
    const unfocusedRing = await paintedPixel(page, ringPoint.x, ringPoint.y);
    const still = Math.abs(after.top - box.top) < 0.5 && Math.abs(after.left - box.left) < 0.5;
    Object.assign(row, { focus, ring, unfocusedRing, still,
      ringRatio: still ? Math.round(ratio(ring, unfocusedRing) * 100) / 100 : 0 });
    await page.evaluate(() => document.getElementById('guide-focus-stop')?.remove());
  }
  await page.mouse.move(0, 0);
  return row;
}

export const guideLinkPill = {
  id: 'guide-link-pill',
  title: 'The New to comics? button stays readable, sized and unwrapped mid-word, and the Library guide link is a target-sized text link',
  async run(page, t, selected) {
    const androidOnly = selected?.every((profile) => profile.platform === 'android');
    const chosen = androidOnly ? guidePillProfiles.filter((profile) => profile.platform === 'android') : guidePillProfiles;
    await forProfiles(page, t, async (profile, theme) => {
      const label = `${profile.platform} ${profile.width} ${theme}`;
      await page.$eval('#home-new-reader', (node) => node.scrollIntoView({ block: 'center' }));
      await settle(page);
      await capture(page, profile, theme, 'guide-link');
      const style = await page.evaluate(() => {
        const probe = document.createElement('span');
        probe.style.cssText = 'background: rgb(var(--accent-line) / 10%); color: var(--accent-text); border: 1px solid rgb(var(--accent-line) / 30%);';
        document.body.append(probe);
        const expected = getComputedStyle(probe);
        const want = { background: expected.backgroundColor, color: expected.color, border: expected.borderTopColor };
        probe.remove();
        return [...document.querySelectorAll('a[href="#/new-to-comics"].home-guide-link')].map((node) => {
          const css = getComputedStyle(node);
          const box = node.getBoundingClientRect();
          return { id: node.closest('section')?.id, want, background: css.backgroundColor, color: css.color,
            border: css.borderTopColor, borderWidth: css.borderTopWidth, radius: parseFloat(css.borderTopLeftRadius),
            underline: css.textDecorationLine, height: box.height, rendered: box.height > 0, name: node.textContent.trim(),
            forced: matchMedia('(forced-colors: active)').matches };
        });
      });
      const target = profile.platform === 'android' ? 48 : 44;
      const button = await page.$eval('#home-new-reader a[href="#/new-to-comics"]', (node) => node.getBoundingClientRect().height);
      checked(t, `${label}: the New to comics? button is target-sized`, button >= target, { button, target });
      const cue = await page.$eval(guideButton, (node) => {
        const icon = node.querySelector('svg[aria-hidden="true"]');
        const bounds = icon?.getBoundingClientRect();
        return { href: icon?.querySelector('use')?.getAttribute('href'),
          width: bounds?.width, right: bounds?.right, inside: node.getBoundingClientRect().right };
      });
      checked(t, `${label}: the guide button includes a visible forward arrow inside the same link`,
        cue.href?.endsWith('#arrow-right') && cue.width > 0 && cue.right <= cue.inside, cue);
      // Forced colors replaces the author colors with the system's LinkText, so only the shape is compared there.
      checked(t, `${label}: the empty Library guide link is a plain underlined accent link, target-sized without a fill or border`,
        style.length === 1 && style[0].id === 'library-empty'
        && style.every((link) => (link.forced || (link.background === 'rgba(0, 0, 0, 0)' && link.color === link.want.color))
          && link.borderWidth === '0px' && link.underline.includes('underline'))
        && style.filter((link) => link.rendered).every((link) => link.height >= target), style);
      // The fixture keeps saved lists, so the empty Library is shown for the measurement and hidden again.
      await open(page, 'library');
      const shown = await page.evaluate(() => {
        const empty = document.querySelector('#library-empty');
        const wasHidden = empty.hidden;
        empty.hidden = false;
        const link = empty.querySelector('a.home-guide-link').getBoundingClientRect();
        empty.hidden = wasHidden;
        return { height: link.height, width: link.width };
      });
      checked(t, `${label}: the empty Library guide link keeps the ${target}px tap height as a text link`,
        shown.height >= target && shown.width > 0, { ...shown, target });
      await open(page, 'home');
      await page.$eval('#home-new-reader', (node) => node.scrollIntoView({ block: 'center' }));
      await settle(page);
      const contrast = [await guidePillContrast(page, 'rest')];
      if (profile.platform === 'desktop') contrast.push(await guidePillContrast(page, 'hover'), await guidePillContrast(page, 'focus'));
      console.log(`GUIDE-PILL-CONTRAST ${JSON.stringify({ ...profile, theme, contrast })}`);
      checked(t, `${label}: painted guide button text contrast is at least 4.5:1 at rest${profile.platform === 'desktop' ? ', under the pointer and on keyboard focus' : ''}`,
        contrast.every((row) => row.ratio >= 4.5), contrast);
      if (profile.platform === 'desktop') {
        const focused = contrast.find((row) => row.mode === 'focus');
        checked(t, `${label}: Tab reaches the guide button with a painted focus ring at least 3:1 against the card`,
          focused.focus.active && focused.focus.visible && focused.focus.outline !== 'none' && focused.ringRatio >= 3, focused);
      }
      const layout = await page.evaluate(guideLayout);
      checked(t, `${label}: the guide button sits whole below its heading and the heading is never squeezed`,
        layout.ok, layout);
      await largeText(page, profile);
      const large = await page.evaluate(() => {
        const node = document.querySelector('#home-new-reader a[href="#/new-to-comics"]');
        const words = [];
        const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
        for (let text = walker.nextNode(); text; text = walker.nextNode()) {
          for (const match of text.data.matchAll(/\S+/g)) {
            const range = document.createRange();
            range.setStart(text, match.index);
            range.setEnd(text, match.index + match[0].length);
            words.push({ word: match[0], lines: new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size });
          }
        }
        return { words, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          clipped: node.scrollWidth > node.clientWidth + 1 };
      });
      checked(t, `${label}: at the largest text the guide button splits no word and does not widen the page`,
        large.words.length > 0 && large.words.every((word) => word.lines === 1) && !large.overflow && !large.clipped, large);
      const largeLayout = await page.evaluate(guideLayout);
      checked(t, `${label}: at the largest text the guide button follows the same placement rule`, largeLayout.ok, largeLayout);
      await page.$eval('#home-new-reader', (node) => node.scrollIntoView({ block: 'center' }));
      await settle(page);
      await capture(page, profile, theme, 'guide-link-largest');
    }, chosen);
  },
};

// iPhone WebKit zooms the page when a field under 16px takes focus and leaves it zoomed after the
// keyboard closes (#1240, #1244). Computed size is read from every field in the document, hidden
// ones included, after visiting the screens that build fields of their own.
const fieldRoutes = ['add-search', 'add-series', 'add-creator', 'add-import', 'add-manual', 'catalog', 'marvel-on-screen'];
const notTyped = ['checkbox', 'radio', 'file', 'range', 'color', 'button', 'submit', 'reset', 'image', 'hidden'];

export const phoneFieldZoom = {
  id: 'phone-field-zoom',
  title: 'every iPhone text field is at least 16px so focus never zooms the page',
  async run(page, t, selected) {
    const chosen = (selected ?? profiles).filter((profile) => profile.platform === 'ios');
    await forProfiles(page, t, async (profile, theme) => {
      for (const size of ['ordinary', 'largest']) {
        if (size === 'largest') await largeText(page, profile);
        const fields = new Map();
        for (const route of fieldRoutes) {
          await open(page, route);
          const found = await page.evaluate((skip) => {
            const probe = document.body.appendChild(document.createElement('span'));
            probe.style.fontSize = 'var(--t-body)';
            const body = parseFloat(getComputedStyle(probe).fontSize);
            probe.remove();
            return [...document.querySelectorAll('input, textarea')]
              .filter((node) => node.tagName === 'TEXTAREA' || !skip.includes(node.type))
              .map((node) => ({ id: node.id || node.name || node.outerHTML.slice(0, 60),
                px: parseFloat(getComputedStyle(node).fontSize), body }));
          }, notTyped);
          for (const field of found) fields.set(field.id, field);
        }
        const small = [...fields.values()].filter((field) => !(field.px >= 16 - 0.01 && field.px >= field.body - 0.01));
        checked(t, `${profile.platform} ${profile.width} ${theme} ${size}: every text field is at least 16px and never below body text`,
          fields.size >= 16 && small.length === 0, { fields: fields.size, small });
      }
    }, chosen);
  },
};

export const phoneExploreHierarchy = {
  id: 'phone-explore-hierarchy',
  title: 'Explore titles retain their hierarchy at ordinary and largest phone text',
  async run(page, t, selected) {
    const spotlight = actualCatalog.lists.find((list) => list.id === 'the-vision-reading-order');
    if (!spotlight) throw new Error('The Explore spotlight fixture is missing.');
    const exploreCatalog = { ...catalog, lists: [...catalog.lists, spotlight] };
    await forProfiles(page, t, async (profile, theme) => {
      for (const size of ['ordinary', 'largest']) {
        if (size === 'largest') await largeText(page, profile);
        const cards = await page.$$eval('#home-primary-paths .home-path', (nodes) => nodes.map((node) => {
          const title = node.querySelector('.home-path-title');
          const label = node.querySelector('.home-path-label');
          return {
            lead: node.dataset.category === 'timeline',
            title: title.textContent.trim(),
            titleSize: parseFloat(getComputedStyle(title).fontSize),
            labelSize: parseFloat(getComputedStyle(label).fontSize),
            titleWidth: title.clientWidth,
            titleScrollWidth: title.scrollWidth,
            labelWidth: label.clientWidth,
            labelScrollWidth: label.scrollWidth,
            noCount: node.querySelector('.home-path-count') === null,
            fits: [title, label].every((text) => text.scrollWidth <= text.clientWidth + 1),
          };
        }));
        checked(t, `${profile.platform} ${profile.width} ${theme} ${size}: every Explore title is larger than its label and all card text fits`,
          cards.some((card) => card.title === 'Character spotlights')
            && cards.every((card) => card.titleSize > card.labelSize && card.fits && card.noCount), cards);
        if (profile.platform === 'desktop' && profile.width === 1280 && size === 'ordinary') {
          // The Modern Timeline leads its own row at a larger title (owner, 2026-12-28).
          checked(t, `desktop ${theme}: Explore titles retain their original maximum size beside a larger lead`,
            cards.length > 0 && cards.filter((card) => !card.lead).every((card) => Math.abs(card.titleSize - 28.8) < 0.02)
              && cards.filter((card) => card.lead).every((card) => card.titleSize > 28.8), cards);
        }
        await capture(page, profile, theme, `explore-${size}`);
      }
    }, selected ?? [
      ...profiles,
      { width: 320, height: 568, platform: 'ios' },
      { width: 350, height: 740, platform: 'ios' },
    ], exploreCatalog);
  },
};

// The Modern Timeline drew Secret Wars (2015) as a card of three readings and Reign of X and Fall of
// X as compact markers in the same year grids. On a 393px phone the packaged stylesheet drew none of
// the three readings inside their card, and each marker left over 340px empty beside its year. Since
// #1627 the event is one ordinary card, so what is left to hold is that it lays out like its neighbors.
// The Civil War to Secret Invasion heading replaced the bridge's disclosure (#1594) and takes the same
// full-width heading treatment, so it is held to the same contract.
const familyEraNames = ['Civil War to Secret Invasion', 'Reign of X', 'X-Men: Fall of X'];

export const phoneTimelinePlacements = {
  id: 'phone-timeline-placements',
  title: 'Secret Wars is one ordinary card and family eras leave no empty rows on the Modern Timeline',
  async run(page, t, selected) {
    await forProfiles(page, t, async (profile, theme) => {
      const label = `${profile.platform} ${profile.width} ${theme}`;
      await open(page, 'catalog');
      const card = '#catalog-results .catalog-card[data-story="list:secret-wars-2015-event-tie-ins"]';
      await page.waitForSelector(card);
      for (const size of ['ordinary', 'largest']) {
        if (size === 'largest') await largeText(page, profile);
        const row = await page.$eval(card, async (node) => {
          const preview = node.querySelector('.catalog-card-title [data-act="preview"]');
          const action = node.querySelector('[data-act="import"], [data-act="open"]');
          // Measured at 320px, and at 393px with the largest text, centering only the action left the
          // title where the pointer probe could not reach it, so each target is centered first.
          const hit = async (target) => {
            target.scrollIntoView({ block: 'center' });
            await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
            const box = node.getBoundingClientRect();
            const rect = target.getBoundingClientRect();
            const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
            return {
              inside: rect.height > 0 && rect.top >= box.top - 0.5 && rect.bottom <= box.bottom + 0.5
                && rect.left >= box.left - 0.5 && rect.right <= box.right + 0.5,
              reached: Boolean(top && (top === target || target.contains(top))),
            };
          };
          return {
            choosers: [...document.querySelectorAll('#catalog-results .placement-option')].filter((item) => !item.closest('details')).length,
            title: preview?.textContent.trim(), preview: await hit(preview), action: await hit(action),
            previewButton: preview.tagName === 'BUTTON', actionFocusable: action.tabIndex >= 0 && !action.disabled,
          };
        });
        checked(t, `${label} ${size}: Secret Wars is one ordinary card whose title and action sit inside it, reachable by pointer and keyboard`,
          row.choosers === 0 && /^Secret Wars \(2015\)/.test(row.title ?? '') && row.preview.inside && row.preview.reached
            && row.action.inside && row.action.reached && row.previewButton && row.actionFocusable, row);
        const overlaps = await page.$eval(card, (node) => {
          const own = node.getBoundingClientRect();
          const bottom = Math.max(own.bottom, ...[...node.querySelectorAll('*')].map((child) => child.getBoundingClientRect().bottom));
          const later = [...document.querySelectorAll('#catalog-results *')].filter((other) => !other.contains(node)
            && (node.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) && !node.contains(other));
          return later.map((other) => ({ other, rect: other.getBoundingClientRect() }))
            .filter(({ rect }) => rect.width > 0 && rect.height > 0 && rect.top < bottom - 0.5 && rect.bottom > own.top + 0.5
              && rect.left < own.right - 0.5 && rect.right > own.left + 0.5)
            .slice(0, 3).map(({ other, rect }) => ({ name: other.className || other.tagName, top: Math.round(rect.top - own.top) }));
        });
        checked(t, `${label} ${size}: nothing after Secret Wars draws over its card or readings`, overlaps.length === 0, overlaps);
        // The owner chose full-width section headings on desktop too: in a two-column year Reign of X
        // shared a 270px row with cards and left 234px empty under its 36px marker.
        const eras = await page.$$eval('#catalog-results .timeline-family-era', (nodes) => nodes.map((node) => {
          const rect = node.getBoundingClientRect();
          const grid = node.parentElement;
          const gap = parseFloat(getComputedStyle(grid).rowGap) || 0;
          const next = node.nextElementSibling;
          const previous = node.previousElementSibling?.getBoundingClientRect();
          return {
            name: node.querySelector('.timeline-family-era-name')?.textContent.trim(),
            height: Math.round(rect.height), gap,
            spare: Math.round(grid.getBoundingClientRect().width - rect.width),
            aboveOverlap: previous ? Math.round(previous.bottom + gap - rect.top) : 0,
            empty: Math.round(next ? next.getBoundingClientRect().top - rect.bottom - gap : grid.getBoundingClientRect().bottom - rect.bottom),
          };
        }));
        checked(t, `${label} ${size}: section headings and family eras stay compact full-width headings with no empty row beside them`,
          familyEraNames.every((name) => eras.some((era) => era.name === name))
            && eras.every((era) => era.height > 0 && Math.abs(era.spare) <= 1
              && era.aboveOverlap <= 1 && Math.abs(era.empty) <= 1), eras);
        const rowsBeside = await page.$$eval('#catalog-results .timeline-year-cards:has(.timeline-family-era)', (grids) => grids
          .flatMap((grid) => Object.values(Object.groupBy([...grid.querySelectorAll(':scope > .catalog-card')],
            (card) => Math.round(card.getBoundingClientRect().top)))
            .map((cards) => cards.map((card) => Math.round(card.getBoundingClientRect().height)))));
        checked(t, `${label} ${size}: cards sharing a row beside a family era keep one height`,
          rowsBeside.length > 0 && rowsBeside.every((heights) => Math.max(...heights) - Math.min(...heights) <= 1), rowsBeside);
      }
      if (profile.platform !== 'desktop') await capturePhoneContent(page, profile, theme, 'timeline-secret-wars', card);
    }, selected ?? [profiles[0], { width: 320, height: 568, platform: 'ios' }, profiles[2]], actualCatalog);
  },
};

export const phoneLayoutScenarios = [phoneFieldZoom, phoneExploreHierarchy, phoneBack, phoneContinue, continueWideMatchesMain, guideLinkPill, phoneNotices, phoneLongNotice, phoneSearchReflow, phoneSearchRowsFit, phoneCatalogReflow, phoneTimelinePlacements];
export const phoneLayoutMutations = [
  {
    id: 'phone-back-on-roots', breaks: 'phone-back', why: 'restoring Back on every history entry puts it on tab roots',
    rewriteMain: (source) => source.replace('const backAvailable = navigationPosition.canGoBack && !isRoot;', 'const backAvailable = navigationPosition.canGoBack;'),
  },
  {
    id: 'phone-notice-zero-basis', breaks: 'phone-notices', why: 'restoring zero-basis notices and unbounded phone chrome removes readable content space',
    rewriteDialogShell: (source) => source.replace('if (compact) {', 'if (false && compact) {'),
    script: () => document.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = 'body .notice-act .grow { flex: 1; } '
        + 'html body #home-continue #done-result .grow { max-height: none; } '
        + 'html body #series-progress, html body #series-progress .lgroup { grid-template-columns: 1fr; } '
        + 'html body .guide-copy, html body .keys td { overflow-wrap: normal; } '
        + 'html body .catalog-row { flex-wrap: nowrap; } html body .catalog-row .result-main { flex: 1 1 auto; } '
        + 'html body .catalog-row > .btn { flex: 1 1 0; overflow-wrap: anywhere; } '
        + 'html body .home-updates-head, html body .android-sheet-header { flex-wrap: nowrap; } '
        + 'html body .home-updates-head > button, html body .android-sheet-header > button { flex-shrink: 1; overflow-wrap: anywhere; } '
        + 'html body input[type="number"] { min-height: 44px; height: 44px; }';
      document.head.append(style);
    }),
  },
  {
    id: 'phone-cover-leading', breaks: 'phone-continue', why: 'the cover returns to the leading edge instead of the card center',
    script: () => document.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = 'body #home-continue .art { margin-inline: 0; justify-self: start; }';
      document.head.append(style);
    }),
  },
  {
    id: 'phone-card-everywhere', breaks: 'continue-wide-matches-main', why: 'the phone card restyle leaks above 620px',
    // Written into the served stylesheet rather than a separate style, so the reference swap replaces it
    // and only the measurement under test carries the leak.
    rewriteStyles: (source) => `${source}\nhtml body .chero-in { grid-template-columns: 1fr; text-align: center; }\n`
      + 'html body .chero-in .art { justify-self: center; margin-inline: auto; }\n'
      + 'html body #chero-actions > .btn-g { background: none; text-decoration: underline; }\n',
  },
];
