import {
  createEmptyState, createList, addIssuesToList, setDeferred, markRead, exportBackup,
} from '../src/js/lib/model.js';

const KEY = 'mrt.state.v2';
const ids = [510001, 510002, 510003];
const row = (id, act) => `#rows [data-key="${id}"][data-act="${act}"]`;
const click = async (page, selector) => {
  if (selector.endsWith('[data-act="defer"]') || selector.endsWith('[data-act="remove"]')) {
    await page.$eval(selector.replace(/\[data-act="[^"]+"\]$/, '[data-act="more"]'), (button) => {
      if (button.getAttribute('aria-expanded') !== 'true') button.click();
    });
  }
  await page.$eval(selector, (element) => element.click());
};
const raw = (page) => page.evaluate((key) => localStorage.getItem(key), KEY);
const saved = async (page) => JSON.parse(await raw(page));

function fixture() {
  let state = createList(createEmptyState(), { id: 'defer', name: 'Deferral fixture' });
  state = addIssuesToList(state, 'defer', ids.map((issueId, index) => ({
    issueId, title: `Deferral fixture #${index + 1}`, number: String(index + 1),
    seriesName: 'Deferral fixture', seriesId: 510, digitalId: 710001 + index,
    url: `https://www.marvel.com/comics/issue/${issueId}/fixture`,
    collectedIn: 'Fixture volume', source: 'manual',
  }))).state;
  return createList(state, { id: 'other', name: 'Other list', itemIds: ids });
}

async function setup(page, state = fixture()) {
  await page.setViewport({ width: 1280, height: 900 });
  await page.evaluateOnNewDocument((initial, key) => {
    // The about:blank document a fresh load passes through has no storage.
    if (location.protocol === 'about:') return;
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(initial));
    localStorage.setItem('mrt.settings', JSON.stringify({ covers: false, filter: 'all' }));
    const real = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = new URL(typeof input === 'string' ? input : input.url, location.href);
      if (url.pathname.endsWith('/catalog.json')) {
        return Promise.resolve(new Response(JSON.stringify({ lists: [], paths: [] })));
      }
      return url.origin === location.origin ? real(input, init)
        : Promise.reject(new TypeError('Deferral fixture blocks external requests'));
    };
  }, exportBackup(state), KEY);
  await page.goto(`${page.__origin}/#/read/defer`, { waitUntil: 'load' });
  await page.waitForSelector('#view-read:not([hidden])');
}

async function full(page) {
  if (!await page.$eval('#full', (element) => element.open)) await click(page, '#full > summary');
  await page.waitForSelector('#rows .row');
}

async function filter(page, value) {
  await click(page, `input[name="filter"][value="${value}"]`);
}

async function deferredReview(page, t, trigger, label) {
  const history = await page.evaluate(() => window.history.length);
  await click(page, trigger);
  await page.waitForFunction(() => document.querySelector('#full').open
    && document.querySelector('input[name="filter"][value="deferred"]').checked);
  const result = await page.evaluate(() => ({
    history: window.history.length, hash: location.hash,
    keys: [...document.querySelectorAll('#rows [data-act="read"]')].map((e) => Number(e.dataset.key)),
    focus: document.activeElement.matches('input[name="filter"][value="deferred"]')
      && document.activeElement.checkVisibility(),
  }));
  t.check(`${label}: actual Deferred rows, one history entry and visible filter focus`,
    result.history === history + 1 && result.focus
    && result.hash.includes('filter=deferred') && result.keys.join() === `${ids[0]},${ids[2]}`,
    JSON.stringify(result));
}

export const deferNext = {
  id: 'defer-next',
  title: 'Per-list deferral keeps hero, shelf, Done and review truthful',
  async run(page, t) {
    await setup(page);
    const before = await saved(page);
    await click(page, '#hero-more-actions > summary');
    await click(page, '#btn-hero-defer');
    t.check('Defer advances the hero without reading or reordering either list',
      await page.$eval('#hero-title', (e) => e.textContent.endsWith('#2'))
      && JSON.stringify((await saved(page)).read) === JSON.stringify(before.read)
      && (await saved(page)).lists.defer.itemIds.join() === ids.join()
      && (await saved(page)).lists.other.deferredIssueIds.length === 0);
    t.check('Coming up omits deferred first issue and current hero',
      await page.$eval('#shelf', (e) => e.textContent.includes('#3') && !e.textContent.includes('#1')
        && !e.textContent.includes('#2')));
    await full(page);
    await click(page, row(ids[2], 'defer'));
    await filter(page, 'unread');
    t.check('Unread retains all deferred issues with explicit text',
      await page.$$eval('#rows .row', (rows) => rows.length === 3
        && rows.filter((e) => e.textContent.includes('Skipped')).length === 2));
    await click(page, '#btn-hero-done');
    t.check('Done reads only queued issue and focuses Only skipped comics left, never all-read',
      Object.keys((await saved(page)).read).join() === String(ids[1])
      && await page.evaluate(() => !document.querySelector('#all-deferred').hidden
        && document.querySelector('#all-read').hidden && document.activeElement.id === 'all-deferred-h'));
    await click(page, '#full > summary');
    await deferredReview(page, t, '#btn-review-deferred', 'Reading');
    await page.evaluate(() => history.back());
    await page.waitForFunction(() => !location.hash.includes('filter=deferred'));
    await click(page, '.brand[data-view="home"]');
    t.check('Home names actual read progress and separate deferred remainder',
      await page.$eval('#chero-count', (e) => e.checkVisibility() && e.textContent === '1 of 3 comics read')
      && await page.$eval('#chero-next', (e) => e.checkVisibility() && e.textContent === '2 skipped comics left.')
      && await page.$eval('#btn-chero-deferred', (e) => e.checkVisibility()));
    await deferredReview(page, t, '#btn-chero-deferred', 'Home');
    await click(page, row(ids[0], 'defer'));
    t.check('Resume returns the original first position, removes filtered row and preserves visible focus',
      await page.$eval('#hero-title', (e) => e.textContent.endsWith('#1'))
      && await page.evaluate(() => document.activeElement !== document.body
        && document.activeElement.isConnected && document.activeElement.checkVisibility())
      && (await saved(page)).lists.defer.itemIds.join() === ids.join());
    await page.evaluate(() => {
      window.__deferLaunch = [];
      window.open = (...args) => {
        window.__deferLaunch.push({ args, active: navigator.userActivation.isActive });
        return { opener: null };
      };
    });
    await page.focus('#btn-hero-read');
    await page.keyboard.press('Enter');
    t.check('Resumed issue still launches synchronously in its own reader tab',
      await page.evaluate(() => window.__deferLaunch.length === 1 && window.__deferLaunch[0].active
        && window.__deferLaunch[0].args[0].includes('open.html')
        && window.__deferLaunch[0].args[1] === '_blank'));
  },
};

// E2.5 to E2.8: the hero's Skip for now leaves Done's kind of result, whose Undo is recovery code, so
// it is pressed twice and pressed after another tab's save has landed under it, not only once.
function skipResult(page) {
  return page.evaluate(() => {
    const node = document.querySelector('#done-result');
    const box = (element) => {
      const rect = element.getBoundingClientRect();
      return { left: Math.round(rect.left), right: Math.round(rect.right), height: Math.round(rect.height) };
    };
    const buttons = node ? [...node.querySelectorAll('button')] : [];
    return {
      text: node?.querySelector('.grow')?.textContent ?? null,
      under: node?.previousElementSibling?.id ?? null,
      buttons: buttons.map((button) => ({
        label: button.textContent, name: button.getAttribute('aria-label'), visible: button.checkVisibility(),
        box: box(button),
      })),
      focus: document.activeElement.id,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      width: document.documentElement.clientWidth,
      said: [...window.__skipSaid],
    };
  });
}

async function skipFromHero(page) {
  await page.evaluate(() => {
    window.__skipSaid = [];
    const announcer = document.querySelector('#announcer');
    window.__skipObserver?.disconnect();
    window.__skipObserver = new MutationObserver(() => {
      if (announcer.textContent) window.__skipSaid.push(announcer.textContent);
    });
    window.__skipObserver.observe(announcer, { childList: true, characterData: true, subtree: true });
    if (!document.querySelector('#hero-more-actions').open) document.querySelector('#hero-more-actions > summary').click();
    const skip = document.querySelector('#btn-hero-defer');
    skip.focus();
    skip.click();
  });
  // The announcer writes after a beat and joins messages that arrive within it, so each step waits
  // for its own message before the next press.
  await page.waitForFunction(() => window.__skipSaid.length > 0);
  return skipResult(page);
}

const pressUndo = (page) => page.evaluate(() => {
  window.__skipSaid = [];
  window.__skipUndo ??= document.querySelector('#done-result button');
  window.__skipUndo.focus();
  window.__skipUndo.click();
});

export const deferUndo = {
  id: 'defer-undo',
  title: 'Hero Skip for now shows Undo and See skipped comics, and Undo only ever puts back what it skipped',
  async run(page, t) {
    await setup(page);
    const before = await saved(page);
    const offered = await skipFromHero(page);
    t.check('1280px: the result names the skipped comic under the hero commands, with both buttons, said once',
      offered.text === 'Skipped Deferral fixture #1.' && offered.under === 'hero-primary-actions'
      && offered.buttons.length === 2
      && offered.buttons[0].label === 'Undo' && offered.buttons[0].name === 'Undo, put Deferral fixture #1 back in line'
      && offered.buttons[1].label === 'See skipped comics' && offered.buttons[1].name === null
      && offered.buttons.every((button) => button.visible && button.box.height >= 44)
      && offered.focus === 'btn-hero-defer' && !offered.overflow
      && offered.said.join('|') === 'Skipped Deferral fixture #1.', JSON.stringify(offered));

    await pressUndo(page);
    await page.waitForFunction(() => window.__skipSaid.length > 0);
    const undone = await skipResult(page);
    const after = await saved(page);
    t.check('Undo puts the comic back up next through the saved list and says so',
      await page.$eval('#hero-title', (e) => e.textContent.endsWith('#1'))
      && after.lists.defer.deferredIssueIds.length === 0
      && after.lists.defer.itemIds.join() === before.lists.defer.itemIds.join()
      && JSON.stringify(after.read) === JSON.stringify(before.read)
      && undone.text === 'Put Deferral fixture #1 back in line.' && undone.buttons.length === 0
      && undone.said.join('|') === 'Put Deferral fixture #1 back in line.', JSON.stringify(undone));

    const settled = await raw(page);
    await pressUndo(page);
    // Longer than the announcer's beat, so anything a stale press said would have been written.
    await new Promise((resolve) => { setTimeout(resolve, 1500); });
    const twice = await skipResult(page);
    t.check('A second press of the same Undo writes and says nothing',
      await raw(page) === settled && twice.text === undone.text && twice.said.length === 0,
      JSON.stringify(twice));

    await page.evaluate(() => { window.__skipUndo = null; });
    await skipFromHero(page);
    // Another tab's save that this tab has not yet heard about: the same document cannot receive its
    // own storage event, which is exactly the window in which a press can race the other tab.
    const foreign = await page.evaluate((key, issueId) => {
      const state = JSON.parse(localStorage.getItem(key));
      state.read[issueId] = 829;
      state.writeToken = 'defer-undo-foreign';
      localStorage.setItem(key, JSON.stringify(state));
      return localStorage.getItem(key);
    }, KEY, ids[2]);
    await pressUndo(page);
    const refused = await skipResult(page);
    t.check('Undo after another tab changed the list refuses and keeps the other tab\'s save',
      await raw(page) === foreign
      && refused.text === 'Undo is no longer available because the Reading List changed.'
      && refused.buttons.length === 0 && (await saved(page)).lists.defer.deferredIssueIds.join() === String(ids[0]),
      JSON.stringify(refused));

    await page.evaluate(() => { window.__skipUndo = null; });
    await page.setViewport({ width: 390, height: 900 });
    await page.goto('about:blank');
    await page.goto(`${page.__origin}/#/read/defer`, { waitUntil: 'load' });
    await page.waitForSelector('#view-read:not([hidden])');
    const phone = await skipFromHero(page);
    const review = await page.$eval('#btn-review-deferred', (button) => ({
      label: button.textContent, visible: button.checkVisibility(), box: button.getBoundingClientRect().toJSON(),
    }));
    t.check('390px: the last skip offers Undo and a single review action in the empty state, both full height and inside the page',
      phone.text === 'Skipped Deferral fixture #2.' && phone.focus === 'all-deferred-h'
      && phone.buttons.length === 1 && phone.buttons[0].label === 'Undo' && review.label === 'See skipped comics'
      && [...phone.buttons, review].every((button) => button.visible && button.box.height >= 44
        && button.box.left >= 0 && button.box.right <= phone.width)
      && !phone.overflow, JSON.stringify({ phone, review }));

    await deferredReviewFromResult(page, t);
  },
};

async function deferredReviewFromResult(page, t) {
  const history = await page.evaluate(() => window.history.length);
  await click(page, '#btn-review-deferred');
  await page.waitForFunction(() => document.querySelector('#full').open
    && document.querySelector('input[name="filter"][value="deferred"]').checked);
  const review = await page.evaluate(() => ({
    history: window.history.length, hash: location.hash, result: !!document.querySelector('#done-result'),
    keys: [...document.querySelectorAll('#rows [data-act="read"]')].map((e) => Number(e.dataset.key)),
    focus: document.activeElement.matches('input[name="filter"][value="deferred"]')
      && document.activeElement.checkVisibility(),
  }));
  t.check('See skipped comics opens the skipped review with focus on its filter and retires the result',
    review.history === history + 1 && review.focus && !review.result
    && review.hash.includes('filter=deferred') && review.keys.join() === `${ids[0]},${ids[1]}`,
    JSON.stringify(review));
}

export const deferUndoMutations = [
  {
    id: 'defer-undo-kept-after-foreign-save', breaks: 'defer-undo',
    why: 'a save refused because another tab changed the list is treated as a retryable failure, so Undo stays offered',
    rewriteReading: (source) => source.replace(
      '} else if (!ok && doneContextHolds(result.context)) {',
      '} else if (!ok) {',
    ),
  },
  {
    id: 'defer-undo-offered-twice', breaks: 'defer-undo',
    why: 'Undo stays offered after it succeeds, so a second press of the same button acts again',
    rewriteReading: (source) => source.replace(
      'Object.assign(result, { offered: false, context: doneContext(listId, result.issueId, getState(), result.surface) });',
      'Object.assign(result, { context: doneContext(listId, result.issueId, getState(), result.surface) });',
    ),
  },
];

const FIRST_RUN = 'Comics open in the Marvel Comics app. When you finish one, press Mark read.';

// Owner decision, 2026-12-29: the list's own commands say what to do, so the first-run help under
// them is gone and the progress line follows the commands directly.
function firstRunHelp(page) {
  return page.evaluate((text) => {
    const progress = document.querySelector('#hero-progress');
    return {
      help: document.querySelector('#hero-first-run') !== null,
      text: document.querySelector('#view-read').textContent.includes(text),
      after: progress?.previousElementSibling?.id ?? null,
      overview: progress?.parentElement?.id === 'reading-overview',
      visible: progress?.checkVisibility() ?? false,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  }, FIRST_RUN);
}

export const firstRunHelpScenario = {
  id: 'first-run-help',
  title: 'A list with nothing read shows no first-run help, and its progress follows the hero commands',
  async run(page, t) {
    await setup(page);
    // At 700px and below the list moves its progress into the overview panel on a media query
    // listener, so each case waits for the layout its width selects rather than reading the page
    // before the move lands. The full suite once caught the phone case mid-move.
    for (const [width, height, phone] of [[1280, 900, false], [390, 900, true]]) {
      await page.setViewport({ width, height });
      await page.waitForFunction((wanted) => (document.querySelector('#hero-progress')?.parentElement?.id
        === 'reading-overview') === wanted, {}, phone);
      const shown = await firstRunHelp(page);
      const placed = phone ? shown.overview : shown.after === 'hero-primary-actions';
      t.check(`${width}px: no first-run help, progress ${phone ? 'in the list overview' : 'directly under the commands'}, no overflow`,
        !shown.help && !shown.text && placed && shown.visible && !shown.overflow, JSON.stringify(shown));
    }
  },
};

export const firstRunHelpMutations = [];

export const deferLifecycle = {
  id: 'defer-lifecycle',
  title: 'Deferral removal Undo merges only the removed member and copies stay independent',
  async run(page, t) {
    await setup(page, setDeferred(fixture(), 'defer', ids[0]));
    await full(page);
    await click(page, row(ids[0], 'remove'));
    await click(page, row(ids[1], 'defer'));
    await page.evaluate(() => { location.hash = '#/read/other?full=1'; });
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('mrt.state.v2')).active === 'other'
      && document.querySelector('#rows [data-key="510001"][data-act="read"]'));
    await click(page, row(ids[0], 'read'));
    const readAt = (await saved(page)).read[ids[0]];
    await page.evaluate(() => {
      const button = [...document.querySelectorAll('#app-report button')].find((e) => e.textContent === 'Undo remove');
      if (!button) throw new Error('Missing removal Undo');
      button.click();
    });
    const restored = await saved(page);
    t.check('Undo restores A dormant intent and source position without changing B or current global read',
      restored.lists.defer.deferredIssueIds.join() === `${ids[0]},${ids[1]}`
      && restored.lists.defer.itemIds.join() === ids.join() && restored.read[ids[0]] === readAt && !!readAt);
    await click(page, row(ids[0], 'read'));
    await page.evaluate(() => { location.hash = '#/read/defer?full=1'; });
    await page.waitForFunction(() => document.querySelector('#hero-title').textContent.endsWith('#3'));
    t.check('Marking A unread reactivates its retained intent without changing the other list',
      !(await saved(page)).read[ids[0]] && (await saved(page)).lists.other.deferredIssueIds.length === 0);
    await click(page, '#btn-duplicate-list');
    const copied = await saved(page);
    const copyId = copied.active;
    t.check('Duplicate carries both choices under a new list identity',
      copyId !== 'defer' && copied.lists[copyId].deferredIssueIds.join() === `${ids[0]},${ids[1]}`);
    await full(page);
    await click(page, row(ids[0], 'defer'));
    t.check('Resuming a copied issue leaves the original choice intact',
      (await saved(page)).lists.defer.deferredIssueIds.includes(ids[0])
      && !(await saved(page)).lists[copyId].deferredIssueIds.includes(ids[0]));
    await page.reload({ waitUntil: 'load' });
    t.check('Reload preserves independent copied choices and both original positions',
      (await saved(page)).lists.defer.itemIds.join() === ids.join()
      && (await saved(page)).lists[copyId].deferredIssueIds.join() === String(ids[1]));
    await page.setViewport({ width: 320, height: 900 });
    await full(page);
    for (const [label, expected] of [['Resume', false], ['Defer', true]]) {
      const more = row(ids[1], 'more');
      if (!await page.$eval(more, (element) => element.getAttribute('aria-expanded') === 'true')) {
        await click(page, more);
      }
      await page.focus(row(ids[1], 'defer'));
      t.check(`320px ${label} starts on a visible keyboard action`,
        await page.evaluate(() => document.activeElement.matches('#rows [data-key="510002"][data-act="defer"]')
          && document.activeElement.checkVisibility()));
      await page.keyboard.press('Enter');
      const focus = await page.evaluate(() => {
        const active = document.activeElement;
        const rect = active.getBoundingClientRect();
        const more = document.querySelector('#rows [data-key="510002"][data-act="more"]');
        const panel = more && document.getElementById(more.getAttribute('aria-controls'));
        return { act: active.dataset.act, key: active.dataset.key, tag: active.tagName,
          moreExpanded: more?.getAttribute('aria-expanded') === 'true',
          panelVisible: Boolean(panel?.checkVisibility()),
          visible: active !== document.body && active.checkVisibility()
            && rect.top >= 0 && rect.bottom <= innerHeight };
      });
      console.log('DEFER-FOCUS', JSON.stringify({
        action: label === 'Resume' ? 'resume' : 'defer',
        tag: ['BODY', 'BUTTON', 'INPUT'].includes(focus.tag) ? focus.tag : 'other',
        act: ['more', 'defer', 'read'].includes(focus.act) ? focus.act : 'other',
        actedRow: focus.key === String(ids[1]), visible: focus.visible === true,
        moreExpanded: focus.moreExpanded === true, panelVisible: focus.panelVisible === true,
      }));
      t.check(`320px ${label} retains visible keyboard focus in the acted row`,
        focus.visible && focus.key === String(ids[1])
        && (await saved(page)).lists[copyId].deferredIssueIds.includes(ids[1]) === expected,
        JSON.stringify(focus));
    }
  },
};

export const deferPersistence = {
  id: 'defer-persistence',
  title: 'Deferral survives restore, refused saves and same-origin foreign writes',
  async run(page, t) {
    const state = markRead(setDeferred(setDeferred(fixture(), 'defer', ids[0]), 'defer', ids[1]), ids[0], true, 510);
    await setup(page, state);
    const before = await raw(page);
    await page.evaluate(() => {
      const set = Storage.prototype.setItem;
      window.__restoreDeferSet = () => { Storage.prototype.setItem = set; };
      Storage.prototype.setItem = function (key, value) {
        if (key === 'mrt.state.v2') throw new DOMException('Fixture save refused', 'QuotaExceededError');
        return set.call(this, key, value);
      };
    });
    await click(page, '#hero-more-actions > summary');
    await click(page, '#btn-hero-defer');
    t.check('Refused Defer leaves canonical bytes and the current hero unchanged',
      await raw(page) === before && await page.$eval('#hero-title', (e) => e.textContent.endsWith('#3')));
    await page.evaluate(() => window.__restoreDeferSet());
    await click(page, '.ri[data-view="data"]');
    await page.evaluate((backup) => {
      const files = new DataTransfer();
      files.items.add(new File([JSON.stringify(backup)], 'deferral.json', { type: 'application/json' }));
      const input = document.querySelector('#restore-file');
      input.files = files.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, exportBackup(setDeferred(state, 'defer', ids[2])));
    await page.waitForSelector('#ask[open]');
    await click(page, '#ask-ok');
    await page.waitForFunction(() => document.querySelector('#restore-report').textContent.trim().length > 0);
    t.check('JSON restore preserves unread and dormant intent and read timestamp',
      (await saved(page)).lists.defer.deferredIssueIds.join() === ids.join()
      && (await saved(page)).read[ids[0]] === 510);
    await click(page, '#btn-undo-restore');
    await page.waitForSelector('#ask[open]');
    await click(page, '#ask-ok');
    await page.waitForFunction(() => !document.querySelector('#ask').open && !document.querySelector('#btn-undo-restore').disabled);
    t.check('Undo restore returns the previous exact list choices',
      (await saved(page)).lists.defer.deferredIssueIds.join() === `${ids[0]},${ids[1]}`);
    await page.evaluate(async () => {
      const { Store } = await import('./js/storage.js');
      window.__staleDeferStore = new Store();
      window.__staleDeferStore.load();
    });
    const other = await page.browserContext().newPage();
    try {
      await other.setViewport({ width: 1280, height: 900 });
      await other.evaluateOnNewDocument(() => {
        const real = window.fetch.bind(window);
        window.fetch = (input, init) => {
          const url = new URL(typeof input === 'string' ? input : input.url, location.href);
          return url.origin === location.origin ? real(input, init)
            : Promise.reject(new TypeError('Deferral fixture blocks external requests'));
        };
      });
      await other.goto(`${page.__origin}/`, { waitUntil: 'load' });
      await other.evaluate(async (issueId) => {
        const { Store } = await import('./js/storage.js');
        const { setDeferred } = await import('./js/lib/model.js');
        const store = new Store();
        store.load();
        store.update((s) => setDeferred(s, 'defer', issueId));
      }, ids[2]);
      const foreign = await raw(other);
      const conflict = await page.evaluate(async (issueId) => {
        const { setDeferred } = await import('./js/lib/model.js');
        const store = window.__staleDeferStore;
        store.update((s) => setDeferred(s, 'defer', issueId, false));
        return { ok: store.lastUpdateOk, intent: store.state.lists.defer.deferredIssueIds };
      }, ids[1]);
      t.check('Stale ordinary save refuses and adopts, never overwriting foreign deferral',
        !conflict.ok && conflict.intent.join() === ids.join() && await raw(page) === foreign);
      // The foreign tab opened above took the foreground, and a reload of the hidden tab left behind
      // never reaches its load event: on Edge 157 it stayed at readyState interactive until the
      // navigation timed out (#1210), and with that tab shown it completed in about 200 ms. A reader
      // reloads the tab they are looking at, so the reader's tab comes back to the front first.
      await page.bringToFront();
      // A new document, not a fragment change plus reload: Edge 157 can reload the entry the app
      // replaced while that change was in flight instead of the one just opened (#1329).
      await page.goto('about:blank');
      await page.goto(`${page.__origin}/#/read/defer?full=1`, { waitUntil: 'load' });
      await click(page, row(ids[0], 'more'));
      t.check('Reload paints retained intent on read rows with an explicit Clear action',
        await page.$eval(row(ids[0], 'defer'), (e) => e.textContent === 'Clear skip')
        && (await saved(page)).read[ids[0]] === 510);
      await click(page, row(ids[0], 'defer'));
      t.check('Clearing dormant intent preserves the global read timestamp',
        (await saved(page)).read[ids[0]] === 510
        && !(await saved(page)).lists.defer.deferredIssueIds.includes(ids[0]));
    } finally {
      await other.close();
    }
  },
};
