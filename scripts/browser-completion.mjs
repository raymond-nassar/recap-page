import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createEmptyState, createList, addIssuesToList, markRead, setDeferred, exportBackup,
} from '../src/js/lib/model.js';
import { LIST_HISTORY_FORMAT, LIST_HISTORY_KEY } from '../src/js/lib/listHistory.js';

const KEY = 'mrt.state.v2';
const SOURCE = 'completion-source-list';
const NEXT = 'completion-next-list';
const FEEDBACK_URL = 'https://forms.cloud.microsoft/Pages/ResponsePage.aspx?id=DQSIkWdsW0yxEjajBLZtrQAAAAAAAAAAAAMAAEys2uVUMkJLVFlNTUhaUFk0NERQQzYxT0xSSDAwVy4u';
const click = (page, selector) => page.$eval(selector, (element) => element.click());
// Report a list problem and Completed lists wait in the wrap-up's More, so a reader opens it first.
const openMore = (page) => page.$eval('#list-wrap-up-more', (details) => { details.open = true; });
const raw = (page, key = KEY) => page.evaluate((name) => localStorage.getItem(name), key);
const reader = async (page) => JSON.parse(await raw(page));
const history = async (page) => JSON.parse(await raw(page, LIST_HISTORY_KEY));
const row = (id, action) => `#rows [data-key="${id}"][data-act="${action}"]`;
const focusHeading = (page) => page.$eval('#order-name', (element) => {
  element.tabIndex = -1;
  element.focus();
});

const enjoymentControls = (page) => page.$$eval('#list-enjoyment button', (buttons) => buttons.map((button) => {
  const label = button.querySelector('.enjoyment-label');
  return {
    text: button.innerText.trim(), name: button.getAttribute('aria-label'), tooltip: button.dataset.tooltip,
    icon: Boolean(button.querySelector('svg')?.checkVisibility()), hasLabel: !!label,
    labelVisible: !!label && label.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
    width: button.getBoundingClientRect().width, height: button.getBoundingClientRect().height,
  };
}));

function enjoymentMatches(controls, words) {
  return controls.length === 2 && controls.every((button) => button.text === (words ? button.name : '')
    && button.icon && button.hasLabel && button.labelVisible === words && button.name === button.tooltip
    && button.width >= 44 && button.height >= 44)
    && controls[0].name === 'Enjoyed' && controls[1].name === 'Did not enjoy';
}

async function checkOppositeHover(page, t, actual) {
  const target = actual.none ? 'hover' : 'none';
  const probe = await page.evaluate((mode) => {
    const entries = [];
    const visited = new WeakSet();
    const visitSheet = (sheet) => {
      if (visited.has(sheet)) return;
      visited.add(sheet);
      const source = sheet.href ? new URL(sheet.href).pathname : '[inline]';
      const visitRules = (rules) => {
        for (const rule of rules) {
          if (rule instanceof CSSMediaRule && /\b(?:any-)?hover\b/i.test(rule.conditionText)) {
            entries.push({ source, original: rule.media.mediaText, rule });
          }
          if (rule.cssRules) visitRules(rule.cssRules);
          if (rule instanceof CSSImportRule && rule.styleSheet) visitSheet(rule.styleSheet);
        }
      };
      visitRules(sheet.cssRules);
    };
    try {
      for (const sheet of document.styleSheets) visitSheet(sheet);
    } catch (error) {
      if (error.name !== 'SecurityError') throw error;
      return { unavailable: 'stylesheet rules cannot be read (SecurityError)' };
    }

    const inventory = entries.map(({ source, original }) => ({ source, original }));
    const expected = [{ source: '/styles.css', original: '(max-width: 880px), (hover: none)' }];
    if (JSON.stringify(inventory) !== JSON.stringify(expected)) return { inventory, inventoryMatches: false };

    const entry = entries[0];
    const originalCount = entry.rule.cssRules.length;
    const marker = '--completion-hover-emulation-proof';
    const replacement = entry.original.split(',').map((part) => {
      const query = part.trim();
      const feature = query.match(/^\(\s*(?:any-)?hover\s*:\s*(none|hover)\s*\)$/i);
      return feature ? (feature[1].toLowerCase() === mode ? 'all' : 'not all') : query;
    }).join(', ');
    let markerIndex = null;
    let result;
    try {
      markerIndex = entry.rule.insertRule(`:root { ${marker}: matched; }`, originalCount);
      const before = getComputedStyle(document.documentElement).getPropertyValue(marker).trim() === 'matched';
      entry.rule.media.mediaText = replacement;
      const after = getComputedStyle(document.documentElement).getPropertyValue(marker).trim() === 'matched';
      const applied = entry.rule.media.mediaText;
      const focused = document.activeElement;
      let controls;
      try {
        controls = [...document.querySelectorAll('#list-enjoyment button')].map((button) => {
          button.focus({ preventScroll: true });
          const label = button.querySelector('.enjoyment-label');
          const tip = document.querySelector('#action-tip');
          return {
            text: button.innerText.trim(), name: button.getAttribute('aria-label'), tooltip: button.dataset.tooltip,
            visibleTip: tip?.checkVisibility({ visibilityProperty: true, opacityProperty: true }) ? tip.textContent.trim() : null,
            icon: Boolean(button.querySelector('svg')?.checkVisibility()), hasLabel: !!label,
            labelVisible: !!label && label.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
            width: button.getBoundingClientRect().width, height: button.getBoundingClientRect().height,
          };
        });
      } finally {
        document.activeElement?.blur();
        if (focused instanceof HTMLElement && focused !== document.body) focused.focus({ preventScroll: true });
      }
      result = {
        inventory, inventoryMatches: true, rewritten: [{ source: entry.source, original: entry.original, applied }],
        effective: applied === replacement && before !== after && after === (mode === 'none'),
        before, after, controls,
      };
    } catch (error) {
      if (!['SecurityError', 'NotSupportedError', 'SyntaxError', 'HierarchyRequestError'].includes(error.name)) throw error;
      result = { inventory, inventoryMatches: true, unavailable: `CSS media rewrite failed (${error.name})` };
    } finally {
      try {
        if (markerIndex !== null) entry.rule.deleteRule(markerIndex);
      } finally {
        if (entry.rule.media.mediaText !== entry.original) entry.rule.media.mediaText = entry.original;
      }
    }
    result.restored = entry.rule.media.mediaText === entry.original && entry.rule.cssRules.length === originalCount;
    return result;
  }, target);

  if (probe.inventoryMatches) {
    const restored = await enjoymentControls(page);
    t.check('hover simulation restores the original CSS media rules and controls',
      probe.restored === true && enjoymentMatches(restored, actual.none), JSON.stringify({ probe, restored }));
  }
  if (probe.unavailable) {
    console.log('COMPLETION-HOVER-SIMULATION', JSON.stringify({ target, unavailable: probe.unavailable }));
    return;
  }
  t.check('hover simulation discovers exactly the reviewed CSS media rules', probe.inventoryMatches === true, JSON.stringify(probe.inventory));
  if (!probe.inventoryMatches) return;
  if (!probe.effective) {
    console.log('COMPLETION-HOVER-SIMULATION', JSON.stringify({ target, unavailable: 'CSS media rewrite had no observable effect', probe }));
    return;
  }
  const expectedRewrite = [{
    source: '/styles.css', original: '(max-width: 880px), (hover: none)',
    applied: `(max-width: 880px), ${target === 'hover' ? 'not all' : 'all'}`,
  }];
  t.check('hover simulation rewrites exactly the reviewed CSS media rules',
    JSON.stringify(probe.rewritten) === JSON.stringify(expectedRewrite), JSON.stringify(probe.rewritten));
  t.check(`1280px simulated ${target} enjoyment actions keep visible names, icons and 44px targets`,
    enjoymentMatches(probe.controls, target === 'none') && probe.controls.every((button) => button.visibleTip === button.name),
    JSON.stringify(probe));
}

async function completionOperation(stage, operation) {
  console.log('COMPLETION-STEP', JSON.stringify({ stage }));
  try {
    return await operation();
  } catch (error) {
    const code = ['TimeoutError', 'TargetCloseError', 'ProtocolError', 'Error', 'TypeError']
      .includes(error?.name) ? error.name : 'unknown';
    console.log('COMPLETION-FAIL', JSON.stringify({ stage, code }));
    throw error;
  }
}

function item(issueId, date = '2005-01-01') {
  return {
    issueId, title: `Completion fixture #${issueId}`, number: String(issueId),
    seriesId: 880, seriesName: 'Fixture series (2005)', onSale: date,
    creators: [{ name: 'Fixture Writer', role: 'writer' }],
    digitalId: issueId + 100000, hydrated: true, source: 'curated',
  };
}

const orders = {
  'completion_source.json': { items: [item(610001), item(610002, '2005-02-01'), item(610003, '2005-03-01')] },
  'completion_next.json': { items: [item(620001, '2006-01-01'), item(620002, '2006-02-01')] },
  'completion_writer.json': { items: [item(630001, '2007-01-01')] },
  'completion_seen.json': { items: [item(640001, '2008-01-01')] },
  'completion_retry.json': { items: [item(650001, '2009-01-01')] },
};
const entry = (id, file, timeline, type = 'event') => ({
  id, file, name: id, description: 'Compiled fixture.', type, depth: 'essential',
  count: orders[file].items.length, timeline, keywords: ['Fixture Writer', 'Fixture series'],
  storyTypes: ['space-opera'], tones: ['epic'],
  ...(id === 'completion-retry' ? {} : {
    cover: { path: `https://i.annihil.us/u/prod/marvel/i/mg/fixture/${id}`, ext: 'jpg' },
  }),
  placeholderCount: 0, emptyRecordCount: 0,
});
const catalog = {
  lists: [
    entry('completion-source', 'completion_source.json', 2005),
    entry('completion-next', 'completion_next.json', 2006),
    entry('completion-writer', 'completion_writer.json', null, 'creator-run'),
    entry('completion-seen', 'completion_seen.json', 2008),
    entry('completion-retry', 'completion_retry.json', null, 'creator-run'),
  ],
  paths: [{
    id: 'completion-path', name: 'Fixture reading path', description: 'Two fixture stops.',
    sourceOrigin: 'Compiled fixture.', steps: ['completion-source', 'completion-next'],
  }],
};

function fixture() {
  let state = createList(createEmptyState(), {
    id: SOURCE, catalogId: 'completion-source', name: 'Private completion fixture', note: 'Keep this private note',
  });
  state = addIssuesToList(state, SOURCE, orders['completion_source.json'].items).state;
  state = markRead(state, 610001, true, 111);
  state = setDeferred(state, SOURCE, 610003, true);
  state = createList(state, { id: NEXT, catalogId: 'completion-next', name: 'Saved next fixture' });
  state = addIssuesToList(state, NEXT, orders['completion_next.json'].items).state;
  return markRead(state, 640001, true, 444);
}

async function setup(page, { longSource = false, sourceYear } = {}) {
  await page.setViewport({ width: 1280, height: 900 });
  const failures = [];
  page.on('pageerror', (error) => failures.push(error.message));
  page.__completionErrors = failures;
  let state = fixture();
  if (longSource) state = addIssuesToList(state, SOURCE,
    Array.from({ length: 40 }, (_, index) => item(660001 + index))).state;
  const supplied = sourceYear === undefined ? catalog : {
    ...catalog, lists: catalog.lists.map((list) => (list.id === 'completion-source' ? { ...list, timeline: sourceYear } : list)),
  };
  const initial = { writeToken: 'completion-fixture', ...exportBackup(state) };
  await page.evaluateOnNewDocument((value, key, suppliedCatalog, suppliedOrders) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(value));
    localStorage.setItem('mrt.settings', JSON.stringify({ covers: false, filter: 'all' }));
    window.__completionLoads = [];
    const real = window.fetch.bind(window);
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    window.fetch = (input, options) => {
      const url = new URL(typeof input === 'string' ? input : input.url, location.href);
      if (url.pathname.endsWith('/catalog.json')) return Promise.resolve(json(suppliedCatalog));
      const file = url.pathname.split('/').at(-1);
      if (Object.hasOwn(suppliedOrders, file)) {
        window.__completionLoads.push(file);
        const response = () => json(suppliedOrders[file], window.__completionMissing && file === 'completion_retry.json' ? 503 : 200);
        if (window.__completionSlow) return new Promise((resolve) => setTimeout(() => resolve(response()), 180));
        return Promise.resolve(response());
      }
      return url.origin === location.origin ? real(input, options)
        : Promise.reject(new TypeError('Completion fixture blocks external requests'));
    };
  }, initial, KEY, supplied, orders);
  await page.goto(`${page.__origin}/#/read/${SOURCE}`, { waitUntil: 'load' });
  await page.waitForFunction(() => !document.querySelector('#btn-complete-list').disabled
    && document.querySelector('#order-name').textContent === 'Private completion fixture');
}

async function complete(page, listId = SOURCE) {
  await click(page, '#btn-complete-list');
  await page.waitForFunction((key, id) => {
    const value = JSON.parse(localStorage.getItem(key));
    return value?.records.some((record) => record.listId === id && record.completedAt)
      && !document.querySelector('#btn-reopen-list').disabled;
  }, {}, LIST_HISTORY_KEY, listId);
}

async function full(page) {
  if (!await page.$eval('#full', (element) => element.open)) await click(page, '#full > summary');
  await page.waitForSelector('#rows .row');
}

async function confirm(page) {
  await page.waitForSelector('#ask[open]');
  await click(page, '#ask-ok');
  await page.waitForFunction(() => !document.querySelector('#ask').open);
}

async function go(page, view, id = SOURCE) {
  await page.evaluate((hash) => { location.hash = hash; }, `#/${view}${view === 'read' ? `/${id}` : ''}`);
  await page.waitForSelector(`#view-${view}:not([hidden])`);
}

export const completionLifecycle = {
  id: 'completion-lifecycle',
  title: 'Completion, enjoyment and reopening keep reader data and active discovery truthful',
  async run(page, t) {
    page.__denyExternal = true;
    const feedbackRequests = [];
    page.on('request', (request) => {
      if (new URL(request.url()).hostname === 'forms.cloud.microsoft') feedbackRequests.push(request.url());
    });
    await setup(page);
    const before = await raw(page);
    await complete(page);
    t.check('partial completion keeps exact reader bytes, notes and deferred choices',
      await raw(page) === before && (await reader(page)).read[610001] === 111
      && (await reader(page)).lists[SOURCE].deferredIssueIds.join() === '610003'
      && (await reader(page)).lists[SOURCE].note === 'Keep this private note');
    t.check('completed wrap-up keeps actions without repeated progress or retention prose and hides queued surfaces',
      await page.evaluate(() => !document.querySelector('#list-completion-progress')
        && document.querySelector('#list-completion-status').hidden
        && document.querySelector('#list-completion-status').textContent === ''
        && !document.querySelector('#list-wrap-up').hidden
        && document.querySelector('#hero').hidden && document.querySelector('#shelf-sec').hidden));
    await page.waitForFunction(() => document.querySelector('#list-recommendation-status').hidden
      && document.querySelector('#list-suggestions [data-recommendation]'));
    for (const width of [1280, 390]) {
      await page.setViewport({ width, height: 900 });
      const hover = await page.evaluate(() => ({
        available: matchMedia('(hover: hover)').matches,
        none: matchMedia('(hover: none)').matches,
      }));
      const controls = await enjoymentControls(page);
      // UX-42 (#836): only wide, hover-capable screens use icons alone; narrow or no-hover screens draw their names.
      const words = width <= 880 || hover.none;
      const mode = hover.none ? 'hover: none' : hover.available ? 'hover: hover' : 'hover: unknown';
      t.check(`${width}px (${mode}) enjoyment actions are named icons${words ? ' that draw their names' : ''} with at least 44px targets`,
        hover.available !== hover.none && enjoymentMatches(controls, words), JSON.stringify({ hover, controls }));
      if (width === 1280) await checkOppositeHover(page, t, hover);
      t.check(`${width}px compact wrap-up keeps healthy status hidden and stays inside the viewport`,
        await page.evaluate(() => document.querySelector('#list-recommendation-status').hidden
          && document.querySelector('#list-enjoyment legend').classList.contains('visually-hidden')
          && document.documentElement.scrollWidth <= innerWidth));
      for (const [id, name] of [['btn-enjoyed-list', 'Enjoyed'], ['btn-disliked-list', 'Did not enjoy']]) {
        await page.$eval(`#${id}`, (button) => button.focus());
        await page.waitForFunction((label) => !document.querySelector('#action-tip').hidden
          && document.querySelector('#action-tip').textContent === label, {}, name);
        await page.keyboard.press('Escape');
        t.check(`${width}px ${name} tooltip is keyboard-readable and dismissible`,
          await page.$eval('#action-tip', (tip) => tip.hidden));
      }
    }
    await page.setViewport({ width: 1280, height: 900 });
    await focusHeading(page);
    await page.hover('#btn-enjoyed-list');
    await page.waitForFunction(() => !document.querySelector('#action-tip').hidden
      && document.querySelector('#action-tip').textContent === 'Enjoyed');
    t.check('enjoyment icon exposes its name on pointer hover', await page.$eval('#action-tip', (tip) => !tip.hidden));
    await click(page, '#btn-enjoyed-list');
    await page.waitForFunction(() => document.querySelector('#btn-enjoyed-list').getAttribute('aria-pressed') === 'true');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#btn-reopen-list:not([hidden])');
    t.check('completion and optional enjoyment survive reload without a reader write',
      await raw(page) === before && (await history(page)).records[0].rating === 'up');
    await click(page, '#btn-disliked-list');
    await page.waitForFunction(() => document.querySelector('#btn-disliked-list').getAttribute('aria-pressed') === 'true'
      && !document.querySelector('#btn-disliked-list').disabled);
    t.check('negative enjoyment saves without interrupting reading or opening reporting',
      !await page.$eval('#list-feedback', (dialog) => dialog.open)
      && (await history(page)).records[0].rating === 'down' && feedbackRequests.length === 0);
    await openMore(page);
    await click(page, '#btn-list-feedback-guide');
    await page.waitForSelector('#list-feedback[open]');
    const feedback = await page.evaluate(() => ({
      href: document.querySelector('#list-feedback-link').href,
      target: document.querySelector('#list-feedback-link').target,
      rel: document.querySelector('#list-feedback-link').rel,
      referrer: document.querySelector('#list-feedback-link').referrerPolicy,
      privateHref: document.querySelector('#list-private-feedback-link').href,
      text: document.querySelector('#list-feedback').textContent,
    }));
    t.check('feedback is the approved static account-free form with protected links and a private security route',
      feedback.href === FEEDBACK_URL && feedback.target === '_blank'
      && feedback.rel === 'noopener noreferrer' && feedback.referrer === 'no-referrer'
      && feedback.privateHref.endsWith('/security/policy')
      && feedback.text.includes('No account, name or email required')
      && feedback.text.includes('Microsoft processes your form visit and submitted report')
      && feedback.text.includes('saved reading data and thumb choice are not attached')
      && !feedback.href.includes('Private') && !feedback.href.includes('610001'));
    t.check('opening instructions sends no form request or reader data',
      feedbackRequests.length === 0 && await raw(page) === before);
    const feedbackHistory = await raw(page, LIST_HISTORY_KEY);
    const feedbackRoute = page.url();
    await page.$eval('#list-feedback-link', (link) => link.addEventListener('click', (event) => {
      event.preventDefault();
      window.__listFeedbackActivation = { trusted: event.isTrusted, href: link.href };
    }, { once: true }));
    await page.focus('#list-feedback-link');
    await page.keyboard.press('Enter');
    const activation = await page.evaluate(() => window.__listFeedbackActivation);
    t.check('explicit keyboard form activation is cancellable without receipt claims or reading/history writes',
      activation?.trusted === true && activation.href === FEEDBACK_URL && page.url() === feedbackRoute
      && feedbackRequests.length === 0 && await raw(page) === before
      && await raw(page, LIST_HISTORY_KEY) === feedbackHistory
      && await page.$eval('#announcer', (node) => !/report.*(?:received|submitted|sent)/i.test(node.textContent)));
    await completionOperation('guide-escape', () => page.keyboard.press('Escape'));
    await completionOperation('guide-focus', () => page.waitForFunction(() =>
      !document.querySelector('#list-feedback').open
      && document.activeElement.id === 'btn-list-feedback-guide'));
    t.check('feedback Escape restores visible explicit-report opener focus',
      await page.evaluate(() => !document.querySelector('#list-feedback').open
        && document.activeElement.id === 'btn-list-feedback-guide' && document.activeElement.checkVisibility()));
    for (const [width, height] of [[1280, 900], [390, 844]]) {
      await page.setViewport({ width, height });
      await click(page, '#btn-list-feedback-guide');
      await page.waitForSelector('#list-feedback[open]');
      t.check(`${width}px standalone reporting preserves rating/history and has no horizontal overflow`,
        await raw(page) === before && await raw(page, LIST_HISTORY_KEY) === feedbackHistory
        && feedbackRequests.length === 0
        && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth
          && document.querySelector('#list-feedback-link').checkVisibility()));
      await completionOperation(`report-escape-${width}`, () => page.keyboard.press('Escape'));
      await completionOperation(`report-focus-${width}`, () => page.waitForFunction(() =>
        !document.querySelector('#list-feedback').open
        && document.activeElement.id === 'btn-list-feedback-guide'));
      t.check(`${width}px standalone report Escape restores its visible opener`,
        await page.$eval('#btn-list-feedback-guide', (node) => node === document.activeElement && node.checkVisibility()));
    }
    await completionOperation('rating-viewport', () => page.setViewport({ width: 1280, height: 900 }));
    await completionOperation('final-rating', () => click(page, '#btn-enjoyed-list'));
    await completionOperation('saved-rating', () => page.waitForFunction(() =>
      document.querySelector('#btn-enjoyed-list').getAttribute('aria-pressed') === 'true'
      && !document.querySelector('#btn-enjoyed-list').disabled));
    await completionOperation('completed-navigation', () => page.evaluate(() => { location.hash = '#/completed'; }));
    await completionOperation('completed-visible', () => page.waitForSelector('#view-completed:not([hidden])'));
    await completionOperation('completed-filter', () => click(page, 'input[name="completed-filter"][value="enjoyed"]'));
    t.check('Enjoyed filters completed cards while showing actual partial comic progress',
      await page.$eval('#completed-list', (node) => node.querySelectorAll('a[href^="#/read/"]').length === 1
        && node.textContent.includes('1 / 3') && node.textContent.includes('1 skipped')
        && node.textContent.includes('Enjoyed')));
    await page.setViewport({ width: 320, height: 900 });
    t.check('narrow completed collection has no document-level horizontal overflow',
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.setViewport({ width: 1280, height: 900 });
    await click(page, '#completed-list a[href^="#/read/"]');
    await page.waitForSelector('#view-read:not([hidden])');
    await go(page, 'home');
    t.check('Home and sidebar continue the same active next list, not the completed source',
      await page.$eval('#chero-h', (node) => node.textContent === 'Saved next fixture')
      && await page.$eval('#list-nav', (node) => node.textContent.includes('Saved next fixture')
        && !node.textContent.includes('Private completion fixture'))
      && await page.$eval('#home-yours-list', (node) => node.querySelectorAll('a[href^="#/read/"]').length === 1)
      && await page.evaluate(() => !document.querySelector('#home-first-run')));
    await go(page, 'read');
    await click(page, '#btn-reopen-list');
    await page.waitForSelector('#btn-complete-list:not([hidden])');
    t.check('reopening restores queued reading and retains enjoyment without changing reader bytes',
      await raw(page) === before && (await history(page)).records[0].completedAt === null
      && (await history(page)).records[0].rating === 'up'
      && await page.$eval('#hero', (node) => !node.hidden));
    await complete(page);
    await go(page, 'read', NEXT);
    await complete(page, NEXT);
    const allCompletedReader = await raw(page);
    await go(page, 'home');
    // Completed lists left Home for the Library (owner, 2026-12-12); Library says all are completed.
    const returningHome = await page.evaluate(() => !document.querySelector('#home-first-run')
      && document.querySelector('#home-yours').hidden
      && !document.querySelector('#home-completed'));
    await go(page, 'library');
    t.check('an all-completed library stays a returning-user library with a clear history gateway, and Home has none',
      returningHome && await page.evaluate(() => document.querySelector('#library-empty').hidden
        && document.querySelector('#library-yours').hidden
        && !document.querySelector('#library-completed').hidden
        && document.querySelector('#library-completed').textContent.includes('All your saved lists are completed'))
      && await raw(page) === allCompletedReader);
    await go(page, 'completed');
    await click(page, 'input[name="completed-filter"][value="all"]');
    t.check('All completed shows both saved lists in recent-completion order without writing reader data',
      await page.$eval('#completed-list', (node) => node.querySelectorAll('a[href^="#/read/"]').length === 2
        && node.querySelector('a[href^="#/read/"]').textContent.includes('Saved next fixture'))
      && await raw(page) === allCompletedReader);
    const legacy = fixture();
    legacy.lists[SOURCE].created = 0;
    await page.evaluateOnNewDocument(() => {
      window.__completionClock = 1000;
      Date.now = () => window.__completionClock;
    });
    await page.evaluate((value, key, historyKey, listId) => {
      localStorage.setItem(key, JSON.stringify(value));
      localStorage.removeItem(historyKey);
      window.history.replaceState(null, '', `#/read/${listId}`);
    }, { writeToken: 'legacy-completion-fixture', ...exportBackup(legacy) }, KEY, LIST_HISTORY_KEY, SOURCE);
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => !document.querySelector('#btn-complete-list').disabled
      && document.querySelector('#order-name').textContent === 'Private completion fixture');
    await page.evaluate(() => {
      window.__completionClock = 2000;
      document.querySelector('#btn-complete-list').focus();
    });
    await complete(page);
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 60)));
    t.check('same-ID legacy completion stabilizes safely and retains its live success announcement and Reopen focus',
      (await reader(page)).lists[SOURCE].created === 2000
      && (await reader(page)).lists[SOURCE].note === 'Keep this private note'
      && await page.evaluate(() => document.activeElement === document.querySelector('#btn-reopen-list')
        && document.querySelector('#announcer').textContent.includes('marked as completed')));
    t.check('lifecycle has no uncaught browser errors', page.__completionErrors.length === 0, page.__completionErrors.join('; '));
  },
};

export const completionKeyboard = {
  id: 'completion-keyboard',
  title: 'Completed lists ignore hidden queued actions while full-order controls and reopening work',
  async run(page, t) {
    await setup(page);
    await complete(page);
    const before = await raw(page);
    await page.evaluate(() => {
      window.__completionOpens = 0;
      window.open = () => { window.__completionOpens += 1; return { opener: null }; };
    });
    await focusHeading(page);
    await page.keyboard.press('d');
    await page.keyboard.press('Enter');
    await page.evaluate(() => {
      for (const id of ['btn-hero-read', 'btn-hero-done', 'btn-hero-defer', 'hero-title-link']) document.getElementById(id).click();
    });
    t.check('hidden D, Enter and direct hero controls cannot read, defer or open a completed list',
      await raw(page) === before && await page.evaluate(() => window.__completionOpens === 0)
      && (await history(page)).records.some((record) => record.listId === SOURCE && record.completedAt));
    await full(page);
    await click(page, row(610002, 'read'));
    await page.waitForFunction(() => !!JSON.parse(localStorage.getItem('mrt.state.v2')).read[610002]);
    t.check('manual full-order progress remains available without reopening or clearing completion',
      !!(await reader(page)).read[610002]
      && (await history(page)).records.some((record) => record.listId === SOURCE && record.completedAt));
    await click(page, '#btn-reopen-list');
    await page.waitForSelector('#btn-complete-list:not([hidden])');
    await full(page);
    await click(page, row(610002, 'read'));
    await focusHeading(page);
    await page.keyboard.press('d');
    t.check('D resumes actual queued progress after reopening',
      !!(await reader(page)).read[610002] && !(await reader(page)).read[610003]
      && (await reader(page)).lists[SOURCE].deferredIssueIds.join() === '610003');
    t.check('keyboard path has no uncaught browser errors', page.__completionErrors.length === 0, page.__completionErrors.join('; '));
  },
};

export const completionRecommendations = {
  id: 'completion-recommendations',
  title: 'Wrap-up offers bounded evidenced next reading and drops stale asynchronous suggestions',
  async run(page, t) {
    await setup(page, { longSource: true });
    await page.evaluate(() => { window.__completionMissing = true; });
    await complete(page);
    await page.waitForFunction(() => document.querySelector('#list-suggestions [data-recommendation]')
      && !document.querySelector('#btn-retry-recommendations').hidden);
    const suggested = await page.$$eval('#list-suggestions [data-recommendation]', (nodes) => nodes.map((node) => node.dataset.recommendation));
    const reasons = await page.$eval('#list-suggestions', (node) => node.textContent);
    const loads = await page.evaluate(() => window.__completionLoads);
    t.check('one Start reading card names the next Timeline stop by number, with genre and tone suggestions below it',
      suggested.length === 1 && suggested[0] === 'completion-next'
      && !suggested.includes('completion-source') && !suggested.includes('completion-seen')
      && /^Stop \d+ of \d+: .+\. Next on the Modern Timeline\.$/.test(reasons.split('Open this list')[0].trim())
      && await page.$eval('#list-recommendations-h', (node) => node.textContent === 'Start reading')
      && await page.$eval('#list-similar-suggestions', (node) => node.textContent.includes('Same genre:')
        && node.textContent.includes('Same tone:')));
    t.check('cards and candidate file loads stay bounded, with an explicit optional failure and retry',
      suggested.length <= 6 && new Set(loads.filter((file) => file !== 'completion_source.json')).size <= 6
      && loads.filter((file) => file === 'completion_source.json').length <= 1
      && await page.$eval('#list-recommendation-status', (node) => !node.hidden && node.textContent.includes('could not')));
    await full(page);
    await page.waitForFunction(() => location.hash.includes('full=1'));
    const departure = await page.evaluate(() => {
      scrollTo({ top: 700, behavior: 'instant' });
      return scrollY;
    });
    t.check('the saved-list departure is genuinely longer than a short destination',
      departure >= 600, String(departure));
    await click(page, '#list-suggestions [data-recommendation="completion-next"]');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('mrt.state.v2')).active === 'completion-next-list');
    t.check('a saved suggestion opens the existing list without importing another copy',
      (await reader(page)).listOrder.length === 2);
    await click(page, '#view-read .app-back');
    await page.waitForFunction((y, id) => location.hash.includes(id)
      && Math.abs(scrollY - y) <= 1, {}, departure, SOURCE);
    t.check('a shorter saved-list destination preserves the departure route, disclosure and scroll for Back',
      await page.$eval('#full', (node) => node.open));
    await page.waitForSelector('#list-similar-suggestions [data-recommendation="completion-writer"]');
    await click(page, '#list-similar-suggestions [data-recommendation="completion-writer"]');
    await page.waitForSelector('#preview[open]');
    t.check('unsaved suggestions preview without automatic library writes', (await reader(page)).listOrder.length === 2);
    await click(page, '#preview-close');
    await page.evaluate(() => { window.__completionMissing = false; window.__completionSlow = true; });
    await click(page, '#btn-retry-recommendations');
    await click(page, '#btn-reopen-list');
    await page.waitForSelector('#btn-complete-list:not([hidden])');
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 250)));
    t.check('a late retry cannot reshow suggestions after reopening',
      await page.$eval('#list-recommendations', (node) => node.hidden)
      && (await history(page)).records.length === 0);
    await page.evaluate((key, id) => {
      const state = JSON.parse(localStorage.getItem(key));
      for (const issueId of state.lists[id].itemIds) state.read[issueId] = 123;
      state.lists[id].deferredIssueIds = [];
      delete state.writeToken;
      localStorage.setItem(key, JSON.stringify(state));
      dispatchEvent(new StorageEvent('storage', { key }));
    }, KEY, SOURCE);
    await page.waitForSelector('#list-suggestions [data-recommendation="completion-next"]');
    const allRead = await raw(page);
    t.check('all-read shows the same next-reading panel without implicitly saving completion',
      !(await history(page)).records.length
      && await page.$eval('#all-read', (node) => node.hidden));
    for (const [width, height] of [[1280, 900], [820, 1180], [390, 900]]) {
      await page.setViewport({ width, height });
      t.check(`${width}px all-read puts one primary continuation before secondary genre/tone picks and administration`,
        await page.evaluate(() => {
          const next = document.querySelector('#list-recommendations');
          const similar = document.querySelector('#list-similar');
          const actions = document.querySelector('#list-wrap-up .completion-actions');
          const cards = [...document.querySelectorAll('#list-recommendations .recommendation-card, #list-similar .recommendation-card')];
          return next.getBoundingClientRect().top < similar.getBoundingClientRect().top
            && similar.getBoundingClientRect().top < actions.getBoundingClientRect().top
            && cards.length >= 2 && cards.every((card) => card.querySelector('.recommendation-cover .cover-fallback.show'))
            && next.querySelectorAll('.btn:not(.btn-g)').length === 1
            && !similar.querySelector('.btn:not(.btn-g)')
            && document.documentElement.scrollWidth <= innerWidth;
        }));
    }
    await go(page, 'data');
    await click(page, '#opt-covers');
    await go(page, 'read', SOURCE);
    await page.waitForSelector('#list-suggestions img[src]');
    await page.waitForFunction(() => [...document.querySelectorAll('#list-suggestions img[src], #list-similar-suggestions img[src]')]
      .every((image) => image.complete && image.naturalWidth > 0));
    t.check('suggestions use their corresponding cover URL or the honest missing-cover fallback',
      await page.evaluate(() => [...document.querySelectorAll('#list-suggestions .recommendation-card, #list-similar-suggestions .recommendation-card')]
        .every((card) => {
          const id = card.querySelector('[data-recommendation]').dataset.recommendation;
          return id === 'completion-retry'
            ? !card.querySelector('img').hasAttribute('src') && card.querySelector('.cover-fallback.show')
            : card.querySelector('img').src.includes(`/fixture/${id}/portrait_incredible.jpg`);
        })));
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' },
      { name: 'forced-colors', value: 'active' }]);
    await page.focus('#list-suggestions [data-recommendation="completion-next"]');
    let secondaryReached = false;
    for (let step = 0; step < 4 && !secondaryReached; step += 1) {
      await page.keyboard.press('Tab');
      secondaryReached = await page.evaluate(() => !!document.activeElement?.closest('#list-similar-suggestions'));
    }
    t.check('forced colors and reduced motion retain keyboard-reachable suggestions and full action targets',
      secondaryReached && await page.evaluate(() =>
        [...document.querySelectorAll('.recommendation-card .btn')].every((button) => {
          const box = button.getBoundingClientRect();
          return box.width >= 24 && box.height >= 44;
        })));
    await page.emulateMediaFeatures([]);
    await page.$eval('#list-suggestions img', (image) => image.dispatchEvent(new Event('error')));
    t.check('a failed cover uses the existing typographic fallback without changing reading data',
      await page.$eval('#list-suggestions .recommendation-cover', (node) => getComputedStyle(node.querySelector('img')).display === 'none'
        && node.querySelector('.cover-fallback').classList.contains('show'))
      && await raw(page) === allRead && !(await history(page)).records.length);
    t.check('recommendations have no uncaught browser errors', page.__completionErrors.length === 0, page.__completionErrors.join('; '));
  },
};

export const completionPersistence = {
  id: 'completion-persistence',
  title: 'History restore, reader Undo, faulted erase, current-value events and offline reload preserve boundaries',
  async run(page, t) {
    await setup(page);
    await complete(page);
    const readerRaw = await raw(page);
    const good = await raw(page, LIST_HISTORY_KEY);
    const savedHistory = JSON.parse(good);
    delete savedHistory.writeToken;
    await page.evaluate((key) => {
      const original = Storage.prototype.setItem;
      window.__completionRestoreSet = () => { Storage.prototype.setItem = original; };
      Storage.prototype.setItem = function (name, value) { if (name !== key) original.call(this, name, value); };
    }, LIST_HISTORY_KEY);
    await click(page, '#btn-enjoyed-list');
    await page.waitForFunction(() => document.querySelector('#save-report').textContent.includes('did not match'));
    t.check('silent history writes neither change stored bytes nor announce an enjoyment save',
      await raw(page, LIST_HISTORY_KEY) === good && await raw(page) === readerRaw
      && await page.$eval('#btn-enjoyed-list', (node) => node.getAttribute('aria-pressed') === 'false'));
    await page.evaluate((key) => {
      window.__completionRestoreSet();
      localStorage.setItem(key, 'opaque unreadable history');
      window.dispatchEvent(new StorageEvent('storage', { key, newValue: 'stale event' }));
    }, LIST_HISTORY_KEY);
    await go(page, 'data');
    t.check('corrupt current history disables normal export but preserves its copy and recovery controls',
      await raw(page, LIST_HISTORY_KEY) === 'opaque unreadable history'
      && await page.$eval('#btn-export-history', (node) => node.disabled)
      && await page.$eval('#btn-copy-history', (node) => !node.disabled)
      && await page.$eval('#history-status', (node) => node.textContent.includes('not valid JSON')));
    const dir = mkdtempSync(join(tmpdir(), 'recap-completion-'));
    try {
      const historyFile = join(dir, 'history.json');
      writeFileSync(historyFile, JSON.stringify(savedHistory));
      await (await page.$('#restore-history-file')).uploadFile(historyFile);
      await confirm(page);
      await page.waitForFunction(() => document.querySelector('#history-report').textContent.includes('history restored'));
      t.check('confirmed history-file restoration changes only its independent key',
        await raw(page) === readerRaw && (await history(page)).records[0].listId === SOURCE);
      const emptyFile = join(dir, 'reader.json');
      writeFileSync(emptyFile, JSON.stringify(exportBackup(createEmptyState())));
      const restoredHistory = await raw(page, LIST_HISTORY_KEY);
      await (await page.$('#restore-file')).uploadFile(emptyFile);
      await confirm(page);
      await page.waitForFunction(() => JSON.parse(localStorage.getItem('mrt.state.v2')).listOrder.length === 0);
      t.check('reader restore leaves history intact rather than replacing it with empty history',
        await raw(page, LIST_HISTORY_KEY) === restoredHistory);
      await click(page, '#btn-undo-restore');
      await confirm(page);
      await page.waitForFunction(() => JSON.parse(localStorage.getItem('mrt.state.v2')).listOrder.length === 2);
      t.check('reader Undo restores matching completed identity without rewriting history',
        await raw(page, LIST_HISTORY_KEY) === restoredHistory
        && (await reader(page)).lists[SOURCE].created === savedHistory.records[0].created);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    await go(page, 'read');
    const peer = await page.browserContext().newPage();
    try {
      await peer.goto(`${page.__origin}/open.html`, { waitUntil: 'load' });
      const current = await raw(page, LIST_HISTORY_KEY);
      const updated = JSON.parse(current);
      updated.records[0].rating = 'up';
      await peer.evaluate((key, value) => localStorage.setItem(key, value), LIST_HISTORY_KEY, JSON.stringify(updated));
      await page.waitForFunction(() => document.querySelector('#btn-enjoyed-list').getAttribute('aria-pressed') === 'true');
      await page.evaluate((key) => window.dispatchEvent(new StorageEvent('storage', { key, newValue: null })), LIST_HISTORY_KEY);
      t.check('real same-origin adoption and a stale event retain the latest stored preference',
        (await history(page)).records[0].rating === 'up'
        && await page.$eval('#btn-enjoyed-list', (node) => node.getAttribute('aria-pressed') === 'true'));
    } finally { await peer.close(); }
    await page.setBypassServiceWorker(false);
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(async () => {
      const names = await caches.keys();
      const cache = await caches.open(names.find((name) => name.startsWith('mrt-offline-')) || 'mrt-offline-v2');
      return navigator.serviceWorker.controller && (await Promise.all([
        './js/lib/listHistory.js', './js/lib/listRecommendations.js', './js/views/completion.js',
      ].map((path) => cache.match(new URL(path, location.href).href)))).every(Boolean);
    });
    await page.setOfflineMode(true);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#btn-reopen-list:not([hidden])');
    t.check('ordinary offline warming includes all new modules and reload retains completion',
      (await history(page)).records[0].rating === 'up'
      && await page.$eval('#hero', (node) => node.hidden));
    await page.setOfflineMode(false);
    await page.setBypassServiceWorker(true);
    await go(page, 'data');
    const beforeErase = await raw(page);
    const historyBeforeErase = await raw(page, LIST_HISTORY_KEY);
    await page.evaluate((key) => {
      const original = Storage.prototype.setItem;
      window.__completionRestoreSet = () => { Storage.prototype.setItem = original; };
      Storage.prototype.setItem = function (name, value) { if (name !== key) original.call(this, name, value); };
    }, KEY);
    await click(page, '#btn-wipe');
    await confirm(page);
    await page.waitForFunction(() => document.querySelector('#save-report').textContent.includes("That change wasn't saved. Try again."));
    t.check('a refused silent reader erase preserves exact reader and history bytes',
      await raw(page) === beforeErase && await raw(page, LIST_HISTORY_KEY) === historyBeforeErase);
    await page.evaluate((key) => {
      window.__completionRestoreSet();
      const original = Storage.prototype.removeItem;
      Storage.prototype.removeItem = function (name) { if (name !== key) original.call(this, name); };
    }, LIST_HISTORY_KEY);
    await click(page, '#btn-wipe');
    await confirm(page);
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('mrt.state.v2')).listOrder.length === 0
      && !document.querySelector('#btn-wipe').disabled);
    t.check('verified reader erase and silent history removal report partial cleanup, never all-data success',
      await raw(page, LIST_HISTORY_KEY) === historyBeforeErase
      && await page.$eval('#save-report', (node) => node.textContent.includes('Completion and enjoyment history is still saved')
        && !node.textContent.includes('All local data erased')));
    t.check('persistence has no uncaught browser errors', page.__completionErrors.length === 0, page.__completionErrors.join('; '));
  },
};

// #858: rating a completed list keeps keyboard focus on the pressed button while its save is in
// flight. The save waits for the completion-history Web Lock, so holding that lock from the page
// holds the save open across as many rendered frames as the check needs. An ordinary save spans a
// frame only by chance, which is why the full-run failure that found this came and went.
const renderedFrames = (page, count = 3) => page.evaluate((left) => new Promise((resolve) => {
  const step = () => { if (--left > 0) requestAnimationFrame(step); else resolve(); };
  requestAnimationFrame(step);
}), count);

const holdHistory = (page) => page.evaluate((key) => new Promise((held) => {
  window.__ratingLocks(key, () => new Promise((release) => {
    window.__ratingRelease = release;
    held();
  }));
}), LIST_HISTORY_KEY);

const ratingState = (page, id) => page.evaluate((selector) => {
  const button = document.querySelector(selector);
  return {
    focus: document.activeElement?.id || document.activeElement?.tagName || null,
    disabled: button.disabled, unavailable: button.getAttribute('aria-disabled'),
    pressed: button.getAttribute('aria-pressed'), report: document.querySelector('#save-report').textContent,
    saves: window.__ratingSaves, said: window.__ratingSaid.filter((text) => text.startsWith('Enjoyment')),
  };
}, `#${id}`);

export const completionRatingFocus = {
  id: 'completion-rating-focus',
  title: 'Rating a completed list keeps focus on the pressed button while its save is held open',
  async run(page, t) {
    await setup(page);
    await complete(page);
    // Counted from here, so completing the list is neither a rating save nor an enjoyment message.
    await page.evaluate((key) => {
      const request = navigator.locks.request.bind(navigator.locks);
      window.__ratingLocks = request;
      window.__ratingSaves = 0;
      navigator.locks.request = (name, ...rest) => {
        if (name === key) window.__ratingSaves += 1;
        return request(name, ...rest);
      };
      window.__ratingSaid = [];
      const announcer = document.querySelector('#announcer');
      new MutationObserver(() => {
        if (announcer.textContent) window.__ratingSaid.push(announcer.textContent);
      }).observe(announcer, { childList: true, characterData: true, subtree: true });
    }, LIST_HISTORY_KEY);

    await holdHistory(page);
    await page.focus('#btn-disliked-list');
    await page.keyboard.press('Enter');
    await renderedFrames(page);
    const held = await ratingState(page, 'btn-disliked-list');
    const ax = await page.accessibility.snapshot({ root: await page.$('#btn-disliked-list'), interestingOnly: false });
    t.check('with its save held open across rendered frames, Did not enjoy keeps keyboard focus',
      held.focus === 'btn-disliked-list', JSON.stringify(held));
    t.check('the held button is unavailable to assistive technology without being disabled, and its choice is unchanged',
      held.unavailable === 'true' && held.disabled === false && held.pressed === 'false'
      && ax?.disabled === true && ax?.pressed === false, JSON.stringify({ held, ax }));
    await page.keyboard.press('Enter');
    await click(page, '#btn-disliked-list');
    await click(page, '#btn-enjoyed-list');
    await renderedFrames(page);
    await page.evaluate(() => window.__ratingRelease());
    await page.waitForFunction(() => document.querySelector('#btn-disliked-list').getAttribute('aria-pressed') === 'true'
      && !document.querySelector('#btn-disliked-list').hasAttribute('aria-disabled'));
    await renderedFrames(page);
    const settled = await ratingState(page, 'btn-disliked-list');
    const rated = (await history(page)).records.find((record) => record.listId === SOURCE)?.rating;
    t.check('presses during the save start nothing: one save, recorded once and said once',
      settled.saves === 1 && rated === 'down' && settled.said.join() === 'Enjoyment saved: did not enjoy.'
      && settled.report === '', JSON.stringify({ settled, rated }));
    t.check('once the save settles, focus is still on the button, now pressed and available',
      settled.focus === 'btn-disliked-list' && settled.pressed === 'true' && settled.unavailable === null
      && settled.disabled === false, JSON.stringify(settled));

    await holdHistory(page);
    const box = await page.$eval('#btn-enjoyed-list', (button) => {
      const rect = button.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    });
    await page.mouse.click(box.x, box.y);
    await renderedFrames(page);
    const pointed = await ratingState(page, 'btn-enjoyed-list');
    // Another tab's save while this one waits: the same records under a new write token.
    await page.evaluate((key) => {
      const value = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify({ ...value, writeToken: 'foreign-858' }));
    }, LIST_HISTORY_KEY);
    await page.evaluate(() => window.__ratingRelease());
    await page.waitForFunction(() => document.querySelector('#save-report').textContent.includes('Another tab changed')
      && !document.querySelector('#btn-enjoyed-list').hasAttribute('aria-disabled'));
    await renderedFrames(page);
    const refused = await ratingState(page, 'btn-enjoyed-list');
    const kept = (await history(page)).records.find((record) => record.listId === SOURCE)?.rating;
    t.check('a pointer press holds focus too, and a save refused because another tab changed the history keeps it, says nothing and saves nothing',
      pointed.focus === 'btn-enjoyed-list' && pointed.unavailable === 'true'
      && refused.focus === 'btn-enjoyed-list' && refused.pressed === 'false' && refused.unavailable === null
      && refused.disabled === false && refused.saves === 2 && refused.said.length === 1 && kept === 'down',
      JSON.stringify({ pointed, refused, kept }));
    t.check('the held saves raise no page errors', page.__completionErrors.length === 0, page.__completionErrors.join('; '));
  },
};

export const completionMutations = [
  {
    id: 'completion-enjoyment-labels-inverted', breaks: 'completion-lifecycle',
    why: 'wide hover labels show while narrow and no-hover labels disappear',
    rewriteStyles: (source) => source
      .replace('.completion-enjoyment .enjoyment-label { display: none; }',
        '.completion-enjoyment .enjoyment-label { display: inline; }')
      .replace('  .completion-enjoyment .enjoyment-label { display: inline; }',
        '  .completion-enjoyment .enjoyment-label { display: none; }'),
  },
  {
    id: 'completion-rating-disabled-while-saving', breaks: 'completion-rating-focus',
    why: 'the rating buttons are natively disabled while their save is in flight, so the focused one loses focus',
    rewriteCompletion: (source) => source.replace(
      'button.disabled = !saving && !history.canSave;',
      'button.disabled = saving || !history.canSave;',
    ),
  },
  {
    id: 'completion-commands-disabled-while-saving', breaks: 'completion-command-focus',
    why: 'Complete and Reopen are natively disabled while their save is in flight, so the pressed one loses focus',
    rewriteCompletion: (source) => source.replace(
      'for (const button of [nodes.complete, nodes.reopen, nodes.up, nodes.down]) {',
      'nodes.complete.disabled = nodes.reopen.disabled = pendingAction || !history.canSave;\n    for (const button of [nodes.up, nodes.down]) {',
    ),
  },
];

// #881: Enjoyed and Did not enjoy are offered once a list is marked as completed, because before that
// the completion history refuses an enjoyment choice ("Complete this reading list before recording
// enjoyment."). The view hid the group until then, but the group's own rule set display: flex, which
// outranks the hidden attribute, so an all-read list not yet completed drew two buttons that could only
// be refused, and exposed them to assistive technology. Measured on main at ed4699f7 in Edge at 1280px:
// the hidden group drew 930 by 44px with both buttons in it, and both names reached the accessibility tree.
const enjoymentOffer = async (page) => page.evaluate(() => {
  const group = document.querySelector('#list-enjoyment');
  const box = group.getBoundingClientRect();
  return {
    wrapup: document.querySelector('#list-wrap-up').checkVisibility(), hidden: group.hidden, drawn: group.checkVisibility(),
    size: `${Math.round(box.width)}x${Math.round(box.height)}`,
    buttons: [...group.querySelectorAll('button')].filter((button) => button.checkVisibility())
      .map((button) => button.getAttribute('aria-label')),
  };
});

const exposedNames = async (page) => {
  const names = [];
  const visit = (node) => {
    if (node?.name) names.push(node.name);
    for (const child of node?.children ?? []) visit(child);
  };
  visit(await page.accessibility.snapshot({ root: await page.$('#list-wrap-up'), interestingOnly: false }));
  return names;
};

export const completionEnjoymentOffer = {
  id: 'completion-enjoyment-offer',
  title: 'Enjoyed and Did not enjoy show only while the list is marked as completed',
  async run(page, t) {
    await setup(page);
    await full(page);
    for (const id of [610002, 610003]) await click(page, row(id, 'read'));
    await page.waitForSelector('#list-wrap-up:not([hidden])');
    const before = await enjoymentOffer(page);
    const beforeNames = await exposedNames(page);
    t.check('an all-read list not yet completed offers no enjoyment choice: the group is hidden and draws nothing',
      before.wrapup && before.hidden && !before.drawn && before.buttons.length === 0, JSON.stringify(before));
    t.check('and assistive technology is offered neither choice',
      !beforeNames.includes('Enjoyed') && !beforeNames.includes('Did not enjoy'), JSON.stringify(beforeNames));

    await complete(page);
    const completed = await enjoymentOffer(page);
    const completedNames = await exposedNames(page);
    t.check('marking the list completed offers both choices',
      completed.wrapup && !completed.hidden && completed.drawn && completed.buttons.join() === 'Enjoyed,Did not enjoy',
      JSON.stringify(completed));
    t.check('and exposes both to assistive technology',
      completedNames.includes('Enjoyed') && completedNames.includes('Did not enjoy'), JSON.stringify(completedNames));

    await click(page, '#btn-reopen-list');
    await page.waitForSelector('#btn-complete-list:not([hidden])');
    const reopened = await enjoymentOffer(page);
    t.check('reopening withdraws the choice again, while the wrap-up stays for the all-read list',
      reopened.wrapup && reopened.hidden && !reopened.drawn && reopened.buttons.length === 0, JSON.stringify(reopened));
    t.check('the offer raises no page errors', page.__completionErrors.length === 0, page.__completionErrors.join('; '));
  },
};

// #864: Complete and Reopen keep focus the same way while their save is held, and after another tab's
// write refuses it. Measured on main d7682dd0: focus fell to the page during the hold and stayed there
// after the refusal, and a second Enter during Complete's save reached the reading view's Read
// shortcut and opened the comic. Every rendered frame from the first press on records where focus is,
// so a frame with focus on the page shows up even between the checks below.
const commandState = (page, id) => page.evaluate((selector) => {
  const button = document.querySelector(selector);
  return {
    focus: document.activeElement?.id || document.activeElement?.tagName || null,
    shown: button.checkVisibility(), disabled: button.disabled, unavailable: button.getAttribute('aria-disabled'),
    report: document.querySelector('#save-report').textContent, saves: window.__ratingSaves,
    said: [...window.__commandSaid], opened: window.__commandOpened,
  };
}, `#${id}`);

const completedNow = async (page) => (await raw(page, LIST_HISTORY_KEY)) !== null
  && (await history(page)).records.some((record) => record.listId === SOURCE && record.completedAt);

// Another tab's save while this one waits: the same records under a new write token.
const foreignHistoryWrite = (page, token) => page.evaluate((key, format, writeToken) => {
  const value = JSON.parse(localStorage.getItem(key) ?? 'null') ?? { format, version: 1, records: [] };
  localStorage.setItem(key, JSON.stringify({ ...value, writeToken }));
}, LIST_HISTORY_KEY, LIST_HISTORY_FORMAT, token);

// A real pointer press, measured where the command is now: the refusal notice can move it.
const pointerPress = async (page, selector) => {
  const point = await page.$eval(selector, (button) => {
    button.scrollIntoView({ block: 'center' });
    const rect = button.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
  await page.mouse.click(point.x, point.y);
};

export const completionCommandFocus = {
  id: 'completion-command-focus',
  title: 'Completing and reopening a list keep focus on the pressed command while its save is held',
  async run(page, t) {
    await setup(page);
    await page.evaluate((key) => {
      const request = navigator.locks.request.bind(navigator.locks);
      window.__ratingLocks = request;
      window.__ratingSaves = 0;
      navigator.locks.request = (name, ...rest) => {
        if (name === key) window.__ratingSaves += 1;
        return request(name, ...rest);
      };
      window.__commandOpened = 0;
      window.open = () => { window.__commandOpened += 1; return null; };
      window.__commandSaid = [];
      const announcer = document.querySelector('#announcer');
      new MutationObserver(() => {
        if (announcer.textContent) window.__commandSaid.push(announcer.textContent);
      }).observe(announcer, { childList: true, characterData: true, subtree: true });
      window.__commandFrames = null;
      const sample = () => {
        window.__commandFrames?.push(document.activeElement?.id || document.activeElement?.tagName);
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    }, LIST_HISTORY_KEY);

    await holdHistory(page);
    // UX-19 (#830): with comics queued, Complete is inside Reading List options, so the reader opens it first.
    await page.evaluate(() => { document.querySelector('#list-actions').open = true; });
    await page.focus('#btn-complete-list');
    await page.evaluate(() => { window.__commandFrames = []; });
    await page.keyboard.press('Enter');
    await renderedFrames(page);
    const held = await commandState(page, 'btn-complete-list');
    const ax = await page.accessibility.snapshot({ root: await page.$('#btn-complete-list'), interestingOnly: false });
    t.check('with its save held open across rendered frames, Complete keeps keyboard focus, unavailable to assistive technology without being disabled',
      held.focus === 'btn-complete-list' && held.unavailable === 'true' && held.disabled === false && ax?.disabled === true,
      JSON.stringify({ held, ax }));
    await page.keyboard.press('Enter');
    await click(page, '#btn-complete-list');
    await renderedFrames(page);
    const again = await commandState(page, 'btn-complete-list');
    t.check('an Enter and a pointer press during the save start nothing and open nothing',
      again.focus === 'btn-complete-list' && again.saves === 1 && again.opened === 0 && again.said.length === 0,
      JSON.stringify(again));
    await foreignHistoryWrite(page, 'foreign-864-complete');
    await page.evaluate(() => window.__ratingRelease());
    await page.waitForFunction(() => document.querySelector('#save-report').textContent.includes('Another tab changed')
      && !document.querySelector('#btn-complete-list').hasAttribute('aria-disabled'));
    await renderedFrames(page);
    const refused = await commandState(page, 'btn-complete-list');
    const stillOpen = !await completedNow(page);
    t.check('a save refused because another tab changed the history keeps focus on Complete, shown and available, and completes nothing',
      refused.focus === 'btn-complete-list' && refused.shown && refused.disabled === false && refused.unavailable === null
      && stillOpen && refused.said.length === again.said.length && refused.opened === again.opened,
      JSON.stringify({ refused, stillOpen }));

    // Each check below counts only what its own step said and saved, so a step fails for its own defect.
    const beforeSuccess = refused.said.length;
    await holdHistory(page);
    // Focused again, so this step does not depend on the ones above, which check focus for themselves.
    await page.focus('#btn-complete-list');
    await page.keyboard.press('Enter');
    await renderedFrames(page);
    await page.evaluate(() => window.__ratingRelease());
    await page.waitForFunction(() => !document.querySelector('#btn-reopen-list').hidden
      && !document.querySelector('#btn-reopen-list').hasAttribute('aria-disabled'));
    await renderedFrames(page);
    const completed = await commandState(page, 'btn-reopen-list');
    t.check('once the save succeeds, focus moves to Reopen with the one completion message, as before',
      completed.focus === 'btn-reopen-list' && await completedNow(page)
      && completed.said.slice(beforeSuccess).join(' | ') === 'Reading List marked as completed. Comic progress and notes are unchanged.',
      JSON.stringify(completed));

    await holdHistory(page);
    await pointerPress(page, '#btn-reopen-list');
    await renderedFrames(page);
    const pointed = await commandState(page, 'btn-reopen-list');
    await page.keyboard.press('Enter');
    await pointerPress(page, '#btn-reopen-list');
    await renderedFrames(page);
    const pressedAgain = await commandState(page, 'btn-reopen-list');
    await foreignHistoryWrite(page, 'foreign-864-reopen');
    await page.evaluate(() => window.__ratingRelease());
    await page.waitForFunction(() => document.querySelector('#save-report').textContent.includes('Another tab changed')
      && !document.querySelector('#btn-reopen-list').hasAttribute('aria-disabled'));
    await renderedFrames(page);
    const reopenRefused = await commandState(page, 'btn-reopen-list');
    t.check('a pointer press on Reopen holds focus the same way, a second press starts nothing, and a refused save keeps it shown, available and focused',
      pointed.focus === 'btn-reopen-list' && pointed.unavailable === 'true' && pointed.disabled === false
      && pressedAgain.focus === 'btn-reopen-list' && pressedAgain.saves === pointed.saves
      && reopenRefused.focus === 'btn-reopen-list' && reopenRefused.shown && reopenRefused.disabled === false
      && reopenRefused.unavailable === null && await completedNow(page) && reopenRefused.said.length === completed.said.length,
      JSON.stringify({ pointed, pressedAgain, reopenRefused }));

    const beforeReopened = reopenRefused.said.length;
    await holdHistory(page);
    await pointerPress(page, '#btn-reopen-list');
    await renderedFrames(page);
    await page.evaluate(() => window.__ratingRelease());
    await page.waitForFunction(() => !document.querySelector('#btn-complete-list').hidden
      && !document.querySelector('#btn-complete-list').hasAttribute('aria-disabled'));
    await renderedFrames(page);
    const reopened = await commandState(page, 'btn-complete-list');
    const frames = await page.evaluate(() => window.__commandFrames);
    t.check('once Reopen succeeds, focus moves to Complete with the one reopening message, as before',
      reopened.focus === 'btn-complete-list' && !await completedNow(page)
      && reopened.said.slice(beforeReopened).join(' | ') === 'Reading List reopened. Comic progress and your enjoyment choice are unchanged.',
      JSON.stringify(reopened));
    t.check('no rendered frame from the first press to the last had focus on the page',
      frames.length > 0 && !frames.includes('BODY'),
      JSON.stringify({ frames: frames.length, onPage: frames.filter((entry) => entry === 'BODY').length }));
    t.check('the held saves raise no page errors', page.__completionErrors.length === 0, page.__completionErrors.join('; '));
  },
};

// UX-19 (#830): Mark as Completed sits in Reading List options while comics are queued, so Read comes first, and
// moves beside the hero once nothing is queued: into Nothing queued while the rest are deferred, into the
// wrap-up once every comic is read. It is one element, so it takes focus with it when it moves while
// focused, and its focus-while-saving contract holds in its new home.
export const completionHomes = {
  id: 'completion-homes',
  title: 'Mark as Completed waits in Reading List options while comics are queued and moves beside the hero once none are',
  async run(page, t) {
    await setup(page);
    const where = () => page.evaluate(() => {
      const complete = document.querySelector('#btn-complete-list');
      const home = complete.closest('.list-actions-body') ? 'list-actions'
        : complete.closest('#all-deferred') ? 'nothing-queued' : complete.closest('#list-wrap-up') ? 'wrap-up' : 'elsewhere';
      const tabbable = [...document.querySelectorAll('#view-read :is(a[href], button, summary, input)')]
        .filter((node) => node.checkVisibility() && !node.disabled && node.tabIndex >= 0).map((node) => node.id);
      const box = complete.getBoundingClientRect();
      return { home, shown: complete.checkVisibility(), focused: document.activeElement === complete,
        readAt: tabbable.indexOf('btn-hero-read'), completeAt: tabbable.indexOf('btn-complete-list'),
        hairline: !!complete.nextElementSibling?.matches('.tool-sep') && complete.nextElementSibling.checkVisibility(),
        size: [Math.round(box.width), Math.round(box.height)] };
    });
    const queued = await where();
    t.check('with a comic queued, Mark as Completed waits inside closed Reading List options, so Read comes first',
      queued.home === 'list-actions' && !queued.shown && queued.readAt >= 0 && queued.completeAt === -1, JSON.stringify(queued));
    await page.evaluate(() => { document.querySelector('#list-actions').open = true; });
    const opened = await where();
    t.check('opening Reading List options shows it first, set apart by a hairline, on a 44px target',
      opened.shown && opened.hairline && opened.size[1] >= 44
      && await page.$eval('#btn-complete-list', (node) => node.parentElement.firstElementChild === node), JSON.stringify(opened));

    // Another tab marks the queued comic read while Complete holds focus: nothing is queued, and one
    // unread comic is deferred. A static file on this origin shares the storage without the app.
    await page.focus('#btn-complete-list');
    const other = await page.browserContext().newPage();
    await other.goto(`${page.__origin}/icons/ui.svg`);
    await other.evaluate((key) => {
      const saved = JSON.parse(localStorage.getItem(key));
      saved.read = { ...saved.read, 610002: 222 };
      localStorage.setItem(key, JSON.stringify(saved));
    }, KEY);
    await other.close();
    await page.waitForFunction(() => document.querySelector('#btn-complete-list').closest('#all-deferred')
      && !document.querySelector('#all-deferred').hidden, { timeout: 5000 }).catch(() => {});
    const deferred = await where();
    const placement = await page.evaluate(() => {
      const [review, complete] = ['#btn-review-deferred', '#btn-complete-list'].map((selector) => document.querySelector(selector).getBoundingClientRect());
      return { together: review.top < complete.bottom && complete.top < review.bottom, after: complete.left >= review.right };
    });
    t.check('once nothing is queued and the rest is deferred, it moves into Nothing queued after See skipped comics, and keeps focus',
      deferred.home === 'nothing-queued' && deferred.shown && deferred.focused && placement.together && placement.after,
      JSON.stringify({ deferred, placement }));

    await full(page);
    await click(page, row(610003, 'read'));
    await page.waitForFunction(() => document.querySelector('#btn-complete-list').closest('#list-wrap-up')
      && !document.querySelector('#list-wrap-up').hidden, { timeout: 5000 }).catch(() => {});
    const allRead = await where();
    t.check('once every comic is read it moves into the wrap-up, first among its actions',
      allRead.home === 'wrap-up' && allRead.shown
      && await page.$eval('#btn-complete-list', (node) => node.parentElement.firstElementChild === node), JSON.stringify(allRead));

    await page.focus('#btn-complete-list');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.querySelector('#btn-reopen-list').hidden
      && document.activeElement === document.querySelector('#btn-reopen-list'), { timeout: 5000 }).catch(() => {});
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.querySelector('#btn-complete-list').hidden
      && document.activeElement === document.querySelector('#btn-complete-list'), { timeout: 5000 }).catch(() => {});
    const roundTrip = await where();
    t.check('in the wrap-up, Complete hands focus to Reopen and Reopen hands it back, as in Reading List options',
      roundTrip.home === 'wrap-up' && roundTrip.focused, JSON.stringify(roundTrip));
    t.check('the homes raise no page errors', page.__completionErrors.length === 0, page.__completionErrors.join('; '));
  },
};

// UX-18 (#831): Completed lists, View completed lists and the wrap-up's Browse Reading Lists were buttons,
// so a middle click or Open in new tab did nothing. Each is a link to its address, a plain click still
// navigates in place, and a modified click is left to the browser.
export const completionDestinationLinks = {
  id: 'completion-destination-links',
  title: 'Completion destinations are links that navigate in place and leave modified clicks to the browser',
  async run(page, t) {
    await setup(page);
    await complete(page);
    await page.waitForFunction(() => !document.querySelector('#list-recommendation-status').textContent.startsWith('Finding'));
    await openMore(page);
    for (const width of [390, 1280]) {
      await page.setViewport({ width, height: 900 });
      const rect = await page.$eval('#btn-recommendation-browse', (node) => node.getBoundingClientRect().toJSON());
      t.check(`${width}: Browse Reading Lists has a full touch target at the end of a list`,
        rect.width >= 44 && rect.height >= 44, JSON.stringify(rect));
    }
    const read = (selector) => page.$eval(selector, (node) => ({
      tag: node.tagName, href: node.getAttribute('href'), text: node.textContent.trim(),
    }));
    const role = async (selector) => {
      const node = await page.$(selector);
      const snapshot = await page.accessibility.snapshot({ root: node, interestingOnly: false });
      await node.dispose();
      return snapshot?.role ?? null;
    };
    // The app's listener runs first, so a default it prevented is seen here before this one stops the
    // navigation the browser would otherwise begin.
    const modified = (selector) => page.$eval(selector, (node) => ['ctrlKey', 'metaKey', 'shiftKey', 'altKey', 'middle']
      .map((key) => {
        const type = key === 'middle' ? 'auxclick' : 'click';
        let kept = null;
        node.addEventListener(type, (event) => { kept = !event.defaultPrevented; event.preventDefault(); }, { once: true });
        node.dispatchEvent(new MouseEvent(type, {
          bubbles: true, cancelable: true, button: key === 'middle' ? 1 : 0, ...(key === 'middle' ? {} : { [key]: true }),
        }));
        return kept;
      }));
    const wrap = {
      completed: { ...await read('#btn-completed-lists'), role: await role('#btn-completed-lists') },
      browse: { ...await read('#btn-recommendation-browse'), role: await role('#btn-recommendation-browse') },
    };
    const kept = [...await modified('#btn-completed-lists'), ...await modified('#btn-recommendation-browse')];
    const stayed = await page.evaluate(() => location.hash);
    t.check('the wrap-up Completed lists and Browse Reading Lists are links to their addresses',
      wrap.completed.tag === 'A' && wrap.completed.href === '#/completed' && wrap.completed.text === 'Completed lists'
      && wrap.browse.tag === 'A' && wrap.browse.href === '#/browse' && wrap.browse.text === 'Browse Reading Lists'
      && wrap.completed.role === 'link' && wrap.browse.role === 'link', JSON.stringify(wrap));
    t.check('a modified or middle click on either is left to the browser and changes nothing in place',
      kept.length === 10 && kept.every(Boolean) && stayed === `#/read/${SOURCE}`, JSON.stringify({ kept, stayed }));

    await click(page, '#btn-recommendation-browse');
    await page.waitForFunction(() => document.querySelector('#view-home')?.hidden === false
      && document.activeElement?.id === 'home-cat-h');
    const cards = await page.evaluate(() => location.hash);
    await go(page, 'library');
    await page.waitForSelector('#library-completed:not([hidden])');
    const view = '#library-completed a.btn-g[href="#/completed"]';
    const gateway = { ...await read(view), role: await role(view) };
    const gatewayKept = await modified(view);
    await click(page, view);
    await page.waitForFunction(() => document.querySelector('#view-completed')?.hidden === false);
    await go(page, 'read');
    await click(page, '#btn-completed-lists');
    await page.waitForFunction(() => document.querySelector('#view-completed')?.hidden === false);
    t.check('View completed lists is a link too, and plain clicks still navigate in place',
      cards.startsWith('#/browse') && gateway.tag === 'A' && gateway.text === 'View completed lists'
      && gateway.role === 'link' && gatewayKept.every(Boolean)
      && await page.evaluate(() => location.hash.startsWith('#/completed')),
      JSON.stringify({ cards, gateway, gatewayKept }));
    t.check('completion links raise no browser errors', page.__completionErrors.length === 0, page.__completionErrors.join('; '));
  },
};

// The wrap-up once took any dated list for a Modern Timeline stop. Kree-Skrull War starts in 1971
// and is not on the Timeline, yet it was headed "Next on the Modern Timeline", lost every
// suggestion and said no continuation was found. The same fixture dated 1971 is off the Timeline
// in the same way, so its next reading must be the ordinary panel.
const recommendationPanel = (page) => page.evaluate(() => {
  const heading = document.querySelector('#list-recommendations-h');
  const status = document.querySelector('#list-recommendation-status');
  return {
    section: document.querySelector('#list-recommendations').checkVisibility(),
    heading: heading.textContent, headingShown: heading.checkVisibility(),
    cards: [...document.querySelectorAll('#list-suggestions [data-recommendation]')].map((node) => node.dataset.recommendation),
    primary: document.querySelectorAll('#list-recommendations .btn:not(.btn-g)').length,
    status: status.hidden ? null : status.textContent,
    browse: document.querySelector('#btn-recommendation-browse').checkVisibility(),
    back: document.querySelector('#list-timeline-back').checkVisibility(),
  };
});

export const completionOffTimeline = {
  id: 'completion-off-timeline',
  title: 'A dated Reading List that is not on the Modern Timeline starts with the first suggestion the app finds',
  async run(page, t) {
    await setup(page, { sourceYear: 1971 });
    await complete(page);
    await page.waitForFunction(() => !document.querySelector('#list-recommendations').hidden
      && !document.querySelector('#list-recommendation-status').textContent.startsWith('Finding'));
    const found = await recommendationPanel(page);
    t.check('a dated list off the Modern Timeline shows one Start reading card and no Back to the Timeline',
      found.heading === 'Start reading' && found.headingShown && found.cards.length === 1
      && ['completion-next', 'completion-writer'].includes(found.cards[0])
      && found.primary === 1 && found.status === null && !found.back, JSON.stringify(found));

    await page.evaluate((key) => {
      const state = JSON.parse(localStorage.getItem(key));
      for (const issueId of [620001, 620002, 630001, 650001]) state.read[issueId] = 123;
      delete state.writeToken;
      localStorage.setItem(key, JSON.stringify(state));
      dispatchEvent(new StorageEvent('storage', { key }));
    }, KEY);
    await page.waitForFunction(() => !document.querySelector('#list-suggestions [data-recommendation]')
      && !document.querySelector('#list-recommendation-status').textContent.startsWith('Finding'));
    const empty = await recommendationPanel(page);
    t.check('with every candidate read, one plain line and Browse Reading Lists stand in for the card',
      empty.section && !empty.headingShown && empty.cards.length === 0
      && empty.status === 'We have no suggestion after this one yet. Browse Reading Lists to pick your next read.' && empty.browse,
      JSON.stringify(empty));
    t.check('the off-Timeline wrap-up has no uncaught browser errors', page.__completionErrors.length === 0, page.__completionErrors.join('; '));
  },
};

// Back to the Timeline is a plain link to the Timeline, so a new tab still works, and a plain click
// lands on the stop "You are here" marks. The landing is one-shot: the next ordinary visit opens the
// Timeline as any visit does, with focus on its heading.
export const completionBackToTimeline = {
  id: 'completion-back-to-timeline',
  title: 'Back to the Timeline lands on the current stop once',
  async run(page, t) {
    await setup(page);
    await complete(page);
    await page.waitForFunction(() => !document.querySelector('#list-recommendation-status').textContent.startsWith('Finding')
      && document.querySelector('#list-timeline-back').checkVisibility());
    const link = await page.$eval('#btn-back-to-timeline', (node) => ({
      tag: node.tagName, href: node.getAttribute('href'), text: node.textContent.trim(),
      height: node.getBoundingClientRect().height,
    }));
    t.check('Back to the Timeline is a link to the Timeline with a full-size target',
      link.tag === 'A' && link.href === '#/catalog' && link.text === 'Back to the Timeline' && link.height >= 44,
      JSON.stringify(link));
    await click(page, '#btn-back-to-timeline');
    await page.waitForFunction(() => document.querySelector('#view-catalog')?.hidden === false
      && document.activeElement?.closest('[aria-current="step"]'), { timeout: 10000 }).catch(() => {});
    const landed = await page.evaluate(() => ({
      hash: location.hash,
      onStop: Boolean(document.activeElement?.closest('[aria-current="step"]')),
    }));
    t.check('a plain click opens the Timeline with focus on the You are here stop',
      landed.hash.startsWith('#/catalog') && landed.onStop, JSON.stringify(landed));
    await go(page, 'home');
    await go(page, 'catalog');
    await page.waitForSelector('#view-catalog [aria-current="step"]');
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 300)));
    t.check('a later visit does not jump to the stop again',
      await page.evaluate(() => !document.activeElement?.closest('[aria-current="step"]')));
    t.check('Back to the Timeline raises no browser errors', page.__completionErrors.length === 0, page.__completionErrors.join('; '));
  },
};
