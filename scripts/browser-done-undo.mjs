// UX-02 (#829): Done's visible result and its Undo, in a real browser. Undo is recovery code in the
// progress path, so this presses it in the states that make recovery dangerous: twice, after the
// list or the comic changed, when the save fails, at the end of the queue and after navigating.
// UX-05 (#829): what Done tells assistive technology it does, with D on and off.
// UX-41 (#829): Done on Home's Continue reading, sharing that result and Undo.
// #855: no visual hint covers that result, in either place.
// #860: neither Read's hint nor Done's covers the other button or takes a click meant for it.
// All run on the ephemeral port like every scenario not listed for the app origin.
import { createEmptyState, createList, addIssuesToList, exportBackup } from '../src/js/lib/model.js';
import { DONE_RESULT_MS } from '../src/js/views/reading.js';
import { LIST_HISTORY_KEY } from '../src/js/lib/listHistory.js';

const KEY = 'mrt.state.v2';
const ids = [829101, 829102, 829103, 829104];
const title = (n) => `Undo fixture (2026) #${n}`;
const row = (id, act) => `#rows [data-key="${id}"][data-act="${act}"]`;
const click = (page, selector) => page.$eval(selector, (element) => element.click());
const press = (page, selector) => page.$eval(selector, (element) => { element.focus(); element.click(); });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const saved = async (page) => JSON.parse(await page.evaluate((key) => localStorage.getItem(key), KEY));

function fixture() {
  const state = createList(createEmptyState(), { id: 'undo', name: 'Undo fixture' });
  return addIssuesToList(state, 'undo', ids.map((issueId, index) => ({
    issueId, title: title(index + 1), number: String(index + 1),
    seriesName: 'Undo fixture (2026)', seriesId: 829, digitalId: 829201 + index,
    url: `https://www.marvel.com/comics/issue/${issueId}/fixture`, source: 'manual',
  }))).state;
}

async function setup(page, width, route = '#/read/undo', initial = fixture()) {
  await page.setViewport({ width, height: 900 });
  await page.evaluateOnNewDocument((initial, key) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(initial));
    localStorage.setItem('mrt.settings', JSON.stringify({ covers: false, filter: 'all', theme: 'dark' }));
    window.open = (...args) => { (window.__undoOpened ??= []).push(args); return null; };
    // Every message the one announcer receives, so a second channel or a joined repeat shows up as
    // a count rather than as the last value written.
    window.__said = [];
    document.addEventListener('DOMContentLoaded', () => {
      const announcer = document.querySelector('#announcer');
      new MutationObserver(() => {
        if (announcer.textContent) window.__said.push(announcer.textContent);
      }).observe(announcer, { childList: true, characterData: true, subtree: true });
    });
    const real = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = new URL(typeof input === 'string' ? input : input.url, location.href);
      if (url.pathname.endsWith('/catalog.json')) {
        return Promise.resolve(new Response(JSON.stringify({ lists: [], paths: [] })));
      }
      return url.origin === location.origin ? real(input, init)
        : Promise.reject(new TypeError('Undo fixture blocks external requests'));
    };
  }, exportBackup(initial), KEY);
  await page.goto(`${page.__origin}/${route}`, { waitUntil: 'load' });
  await page.waitForSelector(route.startsWith('#/home') ? '#view-home:not([hidden])' : '#view-read:not([hidden])');
}

function observe(page) {
  return page.evaluate(() => {
    const node = document.querySelector('#done-result');
    const box = (element) => {
      const rect = element.getBoundingClientRect();
      return { top: Math.round(rect.top), bottom: Math.round(rect.bottom), left: Math.round(rect.left),
        right: Math.round(rect.right), height: Math.round(rect.height) };
    };
    const button = node?.querySelector('button') ?? null;
    return {
      hero: document.querySelector('#hero').hidden ? null : document.querySelector('#hero-title').textContent,
      focus: document.activeElement === button ? 'result button' : document.activeElement?.id || null,
      said: [...window.__said],
      done: document.querySelector('#btn-hero-done').getClientRects().length
        ? box(document.querySelector('#btn-hero-done')) : null,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      result: node ? {
        text: node.querySelector('.grow')?.textContent ?? null,
        previous: node.previousElementSibling?.id ?? null,
        visible: node.checkVisibility(),
        live: !!node.closest('[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"], [role="log"]'),
        box: box(node),
        button: button ? { text: button.textContent, name: button.getAttribute('aria-label'), box: box(button) } : null,
      } : null,
    };
  });
}

async function heroIs(page, n) {
  await page.waitForFunction((expected) => document.querySelector('#hero-title').textContent === expected
    && !document.querySelector('#hero').hidden, {}, title(n));
}

async function full(page) {
  if (!await page.$eval('#full', (element) => element.open)) await click(page, '#full > summary');
  await page.waitForSelector('#rows .row');
}

async function rowAction(page, id, act) {
  const more = row(id, 'more');
  if (await page.$eval(more, (button) => button.getAttribute('aria-expanded') !== 'true')) await click(page, more);
  await click(page, row(id, act));
}

const said = (page, n) => page.evaluate((name) => window.__said.filter((text) => text.includes(name)), title(n));

export const doneUndo = {
  id: 'done-undo',
  title: 'Done shows what it marked and offers an Undo that refuses whenever it could not restore exactly',
  async run(page, t) {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await setup(page, 1280);
    // Boot can announce the metadata service's status, so announcements are counted per comic.
    await wait(500);
    const start = await observe(page);

    await press(page, '#btn-hero-done');
    await heroIs(page, 2);
    await page.waitForFunction((name) => window.__said.some((text) => text.includes(name)), {}, title(1));
    await wait(100);
    const offered = await observe(page);
    t.check('Done names the comic under Read and Done, with nothing above them moving',
      offered.result?.text === `Marked ${title(1)} read.` && offered.result.previous === 'hero-primary-actions'
      && offered.result.visible && offered.result.box.top >= offered.done.bottom
      && offered.done.top === start.done.top && offered.focus === 'btn-hero-done',
      JSON.stringify({ start: start.done, offered }));
    t.check('Undo is labelled with the comic, large enough to press, and the result is not a second live region',
      offered.result?.button?.text === 'Undo' && offered.result.button.name === `Undo: mark ${title(1)} unread`
      && offered.result.button.box.height >= 44 && !offered.result.live, JSON.stringify(offered.result));
    const doneSaid = await said(page, 1);
    t.check('one announcement says what Done did and that Undo is available, without the visible text again',
      doneSaid.length === 1 && doneSaid[0].startsWith(`${title(1)} marked read. Next up: ${title(2)}. Undo is available.`)
      && !doneSaid[0].includes(`Marked ${title(1)} read.`), JSON.stringify(doneSaid));

    await page.keyboard.press('Tab');
    t.check('the next Tab from Done reaches Undo', (await observe(page)).focus === 'result button');
    const marked = await saved(page);
    await page.keyboard.press('Enter');
    await heroIs(page, 1);
    await wait(100);
    const undone = await observe(page);
    const restored = await saved(page);
    t.check('Undo by keyboard restores the read map and leaves the list, comics and notes as they were',
      JSON.stringify(restored.read) === '{}' && JSON.stringify(restored.lists) === JSON.stringify(marked.lists)
      && JSON.stringify(restored.issues) === JSON.stringify(marked.issues)
      && JSON.stringify(restored.notes) === JSON.stringify(marked.notes), JSON.stringify(restored.read));
    t.check('focus returns to Done and a confirmation replaces the offer in place',
      undone.focus === 'btn-hero-done' && undone.result?.text === `Marked ${title(1)} unread. It is up next again.`
      && undone.result.button === null && undone.result.previous === 'hero-primary-actions',
      JSON.stringify(undone));
    const undoSaid = await said(page, 1);
    t.check('Undo is announced once', undoSaid.length === 2
      && undoSaid[1] === `Marked ${title(1)} unread. It is up next again.`, JSON.stringify(undoSaid));

    await page.keyboard.down('Enter');
    for (let i = 0; i < 3; i += 1) await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await heroIs(page, 2);
    t.check('a held Enter on Done marks one comic, as a held D does',
      Object.keys((await saved(page)).read).join() === String(ids[0]));

    await press(page, '#btn-hero-read');
    const both = await page.evaluate(() => ({
      hint: document.querySelector('#reader-handoff-help')?.previousElementSibling?.id ?? null,
      result: document.querySelector('#done-result')?.previousElementSibling?.id ?? null,
      opened: window.__undoOpened?.length ?? 0,
    }));
    t.check('Read keeps the offer: its hint goes directly under the commands, above the result',
      both.opened === 1 && both.hint === 'hero-primary-actions' && both.result === 'reader-handoff-help',
      JSON.stringify(both));

    // A click runs its handler inside the evaluation and the Store repaints synchronously, so the
    // offer must be gone when the click returns. Waiting for it instead let the timer remove it.
    await full(page);
    await rowAction(page, ids[2], 'down');
    const reordered = await saved(page);
    t.check('reordering the list withdraws the offer on the same repaint',
      reordered.lists.undo.itemIds.join() === [ids[0], ids[1], ids[3], ids[2]].join()
      && !await page.$('#done-result') && Object.keys(reordered.read).join() === String(ids[0]),
      JSON.stringify(reordered.lists.undo.itemIds));

    await press(page, '#btn-hero-done');
    await page.waitForSelector('#done-result button');
    await click(page, row(ids[1], 'read'));
    await heroIs(page, 2);
    t.check('marking the comic unread another way withdraws the offer',
      !await page.$('#done-result') && !Object.hasOwn((await saved(page)).read, ids[1]));

    await press(page, '#btn-hero-done');
    await page.waitForSelector('#done-result button');
    await rowAction(page, ids[3], 'defer');
    t.check('deferring another comic in the list withdraws the offer', !await page.$('#done-result'));

    await press(page, '#btn-hero-done');
    await page.waitForFunction(() => !document.querySelector('#all-deferred').hidden);
    const end = await observe(page);
    t.check('finishing the queue puts the result under the heading that replaced the hero, with focus kept there',
      end.hero === null && end.result?.previous === 'all-deferred-h' && end.result.visible
      && end.focus === 'all-deferred-h' && end.result.text === `Marked ${title(3)} read.`, JSON.stringify(end));
    await press(page, '#done-result button');
    await heroIs(page, 3);
    const back = await observe(page);
    t.check('Undo from the end state brings the hero back with focus on Done and the deferral intact',
      back.focus === 'btn-hero-done' && back.result?.previous === 'hero-primary-actions'
      && JSON.stringify((await saved(page)).lists.undo.deferredIssueIds) === JSON.stringify([ids[3]]),
      JSON.stringify(back));

    await press(page, '#btn-hero-done');
    await page.waitForSelector('#done-result button');
    await click(page, '.ri[data-view="library"]');
    await page.waitForSelector('#view-library:not([hidden])');
    await page.goBack();
    await page.waitForSelector('#view-read:not([hidden])');
    t.check('navigating away and back leaves no result and keeps the mark',
      !await page.$('#done-result') && Object.hasOwn((await saved(page)).read, ids[2]));

    await full(page);
    await rowAction(page, ids[3], 'defer');
    await heroIs(page, 4);
    await press(page, '#btn-hero-done');
    await page.waitForSelector('#done-result button');
    // Done's own announcement lands 30 ms after the press; it must be counted before Undo is.
    await wait(100);
    const failing = await saved(page);
    await page.evaluate((key) => {
      const set = Storage.prototype.setItem;
      window.__undoRestoreSet = () => { Storage.prototype.setItem = set; };
      Storage.prototype.setItem = function (name, value) {
        if (name === key) throw new DOMException('Fixture save refused', 'QuotaExceededError');
        return set.call(this, name, value);
      };
    }, KEY);
    const spokenBefore = (await said(page, 4)).length;
    await press(page, '#done-result button');
    await wait(100);
    const failed = await observe(page);
    const refusal = {
      unchanged: JSON.stringify(await saved(page)) === JSON.stringify(failing),
      silent: (await said(page, 4)).length === spokenBefore,
      report: await page.$eval('#save-report', (node) => node.textContent),
    };
    t.check('a refused Undo save keeps the comic read, offers Try again in place and keeps focus on it',
      refusal.unchanged && refusal.silent && refusal.report.includes('not saved')
      && failed.result?.text === `${title(4)} is still marked read: that change could not be saved.`
      && failed.result.button?.text === 'Try again' && failed.focus === 'result button',
      JSON.stringify({ ...refusal, result: failed.result, focus: failed.focus }));
    await page.evaluate(() => window.__undoRestoreSet());
    await press(page, '#done-result button');
    await heroIs(page, 4);
    t.check('Try again succeeds once saving works again',
      !Object.hasOwn((await saved(page)).read, ids[3])
      && (await observe(page)).result?.text === `Marked ${title(4)} unread. It is up next again.`);

    // The exact lengths, restarts and holds are proved with a fake clock in the unit tests. Here the
    // real pointer and focus events of Edge hold it, and it retires on time once both have left.
    await press(page, '#btn-hero-done');
    await page.waitForSelector('#done-result button');
    await page.hover('#done-result .grow');
    await wait(DONE_RESULT_MS + 1000);
    const pointed = !!await page.$('#done-result');
    await page.mouse.move(1, 1);
    await page.focus('#done-result button');
    await wait(DONE_RESULT_MS + 1000);
    const focused = !!await page.$('#done-result');
    await page.focus('#list-wrap-up-h');
    await wait(DONE_RESULT_MS - 1500);
    const restarted = !!await page.$('#done-result');
    await wait(2500);
    t.check('pointing at or focusing the result holds it, and it retires on time once both have left',
      pointed && focused && restarted && !await page.$('#done-result')
      && Object.hasOwn((await saved(page)).read, ids[3]),
      JSON.stringify({ pointed, focused, restarted }));

    await page.setViewport({ width: 390, height: 844 });
    await press(page, '#btn-reopen-list');
    await page.waitForSelector('#btn-complete-list:not([hidden])');
    await full(page);
    await click(page, row(ids[3], 'read'));
    await click(page, row(ids[2], 'read'));
    await heroIs(page, 4);
    const narrowStart = await observe(page);
    await press(page, '#btn-hero-done');
    await heroIs(page, 3);
    await page.waitForSelector('#done-result button');
    const narrow = await observe(page);
    t.check('at 390px the result sits under Done within the screen, without page overflow',
      narrow.result?.visible && narrow.result.box.left >= 0 && narrow.result.box.right <= 390
      && narrow.result.button.box.height >= 44 && narrow.overflow <= 0
      && narrow.done.top === narrowStart.done.top, JSON.stringify({ narrowStart: narrowStart.done, narrow }));
    const shared = createList(fixture(), { id: 'short', name: 'Shared comic', itemIds: [ids[1]] });
    await page.evaluate((key, value) => localStorage.setItem(key, JSON.stringify(value)), KEY, exportBackup(shared));
    await page.goto(`${page.__origin}/#/read/undo`);
    await page.reload();
    await full(page);
    await click(page, row(ids[1], 'read'));
    const completed = (key, expected) => Boolean(JSON.parse(localStorage.getItem(key))?.records
      .some((entry) => entry.listId === 'short' && entry.completedAt)) === expected;
    await page.waitForFunction(completed, {}, LIST_HISTORY_KEY, true);
    const sharedUndo = (await observe(page)).result?.button?.text === 'Undo';
    t.check('a row read offers Undo when only another list finishes', sharedUndo);
    if (sharedUndo) {
      await click(page, '#done-result button');
      await page.waitForFunction(completed, {}, LIST_HISTORY_KEY, false);
      t.check('Undo reopens the other list and removes the shared mark', !Object.hasOwn((await saved(page)).read, ids[1]));
    }
    t.check('the journey raises no page errors', errors.length === 0, errors.join(' / '));
  },
};

// The owner kept the one-word label on 2026-10-24 and approved a hidden description, "Mark as read
// and continue.", because "Done" alone said nothing. The label now says it, so the owner approved
// removing the description on 2026-12-13: a screen reader would otherwise hear the same action twice.
// Turning D off strips the tooltip and the shortcut and must not bring a description back.
const DONE_LABEL = 'Mark read';

export const doneDescription = {
  id: 'done-description',
  title: 'Mark read is named by its visible label alone, with no repeated description, with D on or off',
  async run(page, t) {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await setup(page, 1280);
    const exposed = async () => {
      const done = await page.accessibility.snapshot({ root: await page.$('#btn-hero-done'), interestingOnly: false });
      return {
        role: done?.role, name: done?.name, description: done?.description || null,
        keys: done?.keyshortcuts ?? null,
        label: await page.$eval('#btn-hero-done', (button) => button.textContent.trim()),
        describedBy: await page.$eval('#btn-hero-done', (button) => button.getAttribute('aria-describedby')),
        helpers: await page.$$eval('#hero-done-help, #chero-done-help', (nodes) => nodes.length),
      };
    };
    const wide = await exposed();
    t.check('Done keeps the visible label Mark read as its name and carries no description',
      wide.role === 'button' && wide.name === DONE_LABEL && wide.label === DONE_LABEL && wide.keys === 'd'
      && wide.description === null && wide.describedBy === null && wide.helpers === 0, JSON.stringify(wide));

    await click(page, '.ri[data-view="data"]');
    await page.waitForSelector('#view-data:not([hidden])');
    await click(page, '#opt-reading-shortcut');
    await page.goBack();
    await page.waitForSelector('#view-read:not([hidden])');
    const off = await exposed();
    t.check('turning D off removes the shortcut and adds no description',
      off.keys === null && off.name === DONE_LABEL && off.description === null && off.describedBy === null,
      JSON.stringify(off));

    await page.setViewport({ width: 390, height: 844 });
    const narrow = await exposed();
    t.check('the narrow layout names Done the same way, with no description',
      narrow.name === DONE_LABEL && narrow.description === null && narrow.describedBy === null, JSON.stringify(narrow));
    t.check('the checks raise no page errors', errors.length === 0, errors.join(' / '));
  },
};

export const doneDescriptionMutations = [
  {
    id: 'done-description-added-with-d-off', breaks: 'done-description',
    why: 'turning D off connects a description that repeats what the label already says',
    rewriteMain: (source) => source.replace(
      "    done.removeAttribute('aria-keyshortcuts');",
      "    done.removeAttribute('aria-keyshortcuts');\n    done.setAttribute('aria-describedby', 'hero-progress-count');",
    ),
  },
];

// UX-41 (#829): Home's Continue reading has a Done of its own for the comic its card names, sharing
// the result and Undo above with their withdrawal and focus rules. Its offer stands only while Home
// shows, so leaving Home ends it, and another tab's save withdraws it as it does in the reading view.
function observeHome(page) {
  return page.evaluate(() => {
    const box = (element) => {
      const rect = element.getBoundingClientRect();
      return { top: Math.round(rect.top), bottom: Math.round(rect.bottom), left: Math.round(rect.left),
        right: Math.round(rect.right), height: Math.round(rect.height) };
    };
    const shown = (selector) => {
      const element = document.querySelector(selector);
      return element?.getClientRects().length ? box(element) : null;
    };
    const node = document.querySelector('#done-result');
    const button = node?.querySelector('button') ?? null;
    return {
      next: document.querySelector('#chero-next').textContent,
      count: document.querySelector('#chero-count').textContent,
      read: shown('#btn-chero-read'),
      done: shown('#btn-chero-done'),
      actions: shown('#chero-actions'),
      scrollY: Math.round(scrollY),
      focus: document.activeElement === button ? 'result button' : document.activeElement?.id || null,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      result: node ? {
        text: node.querySelector('.grow')?.textContent ?? null,
        previous: node.previousElementSibling?.id ?? null,
        inCard: !!node.closest('#home-continue'),
        visible: node.checkVisibility(),
        box: box(node),
        button: button ? { text: button.textContent, name: button.getAttribute('aria-label'), box: box(button) } : null,
      } : null,
    };
  });
}

const nextIs = (page, text, timeout = 30000) => page.waitForFunction(
  (expected) => document.querySelector('#chero-next').textContent === expected, { timeout }, text);

export const doneHome = {
  id: 'done-home',
  title: 'Done on Home\'s Continue reading marks the comic its card names and shares the result, Undo and their rules',
  async run(page, t) {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    // The other tab starts first, so anything it writes while starting lands before the offer exists.
    const other = await page.browserContext().newPage();
    other.__origin = page.__origin;
    await setup(other, 1280);
    // Opening that tab put this one behind it, where Edge runs no animation frame. Puppeteer polls on
    // frames for a selector with a pseudo-class, as setup's wait has, so such a wait sees only a
    // condition that already holds. Measured on 2026-10-26 for #862: this page reported visibilityState
    // hidden after loading in 3 of 3 runs, and on a page behind another tab a wait for an element shown
    // 300ms after it started sat out its whole 4s timeout. It comes to the front, and the other tab
    // waits behind it as another tab would.
    await page.bringToFront();
    await setup(page, 1280, '#/home');
    const visibility = await page.evaluate(() => document.visibilityState);
    t.check('the Home page under test is the visible tab, so its frames run while the other tab waits behind it',
      visibility === 'visible', visibility);
    const ready = await page.waitForSelector('#home-continue:not([hidden]) #btn-chero-done', { timeout: 5000 })
      .then(() => true, () => false);
    await wait(500);
    const start = await observeHome(page);
    const ax = ready ? await page.accessibility.snapshot({ root: await page.$('#btn-chero-done'), interestingOnly: false }) : null;
    const commands = await page.$$eval('#chero-actions > .chero-primary-actions > .btn', (nodes) => nodes
      .filter((node) => node.getClientRects().length).map((node) => [node.id, node.className]));
    t.check('Done sits beside Read as a secondary command, named as on the hero with no description',
      ready && commands[0]?.join() === 'btn-chero-read,btn' && commands[1]?.join() === 'btn-chero-done,btn btn-g'
      && commands.length === 2
      && ax?.name === DONE_LABEL && !ax.description && !ax.keyshortcuts
      && start.done?.height === start.read?.height, JSON.stringify({ commands, ax, start }));
    if (!ready) {
      await other.close();
      return;
    }

    await press(page, '#btn-chero-done');
    await nextIs(page, `Next: ${title(2)}`);
    await wait(100);
    const offered = await observeHome(page);
    const doneSaid = await said(page, 1);
    t.check('Done on Home marks the comic the card named, updates Next and the count, and keeps focus on Done',
      Object.keys((await saved(page)).read).join() === String(ids[0]) && offered.count === '1 of 4 comics read'
      && offered.focus === 'btn-chero-done' && offered.done?.top === start.done.top,
      JSON.stringify({ start: start.done, offered }));
    t.check('the same result sits in the card under its commands, and one announcement says Undo is available',
      offered.result?.text === `Marked ${title(1)} read.` && offered.result.previous === 'chero-actions'
      && offered.result.inCard && offered.result.visible && offered.result.button?.name === `Undo: mark ${title(1)} unread`
      && doneSaid.length === 1 && doneSaid[0].startsWith(`${title(1)} marked read. Next up: ${title(2)}. Undo is available.`),
      JSON.stringify({ result: offered.result, doneSaid }));

    let tabs = 0;
    while ((await observeHome(page)).focus !== 'result button' && tabs < 6) {
      await page.keyboard.press('Tab');
      tabs += 1;
    }
    await page.keyboard.press('Enter');
    // A refused Undo leaves Next where it was, so the check below says so instead of a timeout.
    await nextIs(page, `Next: ${title(1)}`, 5000).catch(() => {});
    await wait(100);
    const undone = await observeHome(page);
    t.check('Undo by keyboard on Home puts the comic back as next and returns focus to Home\'s Done',
      tabs < 6 && JSON.stringify((await saved(page)).read) === '{}' && undone.focus === 'btn-chero-done'
      && undone.result?.text === `Marked ${title(1)} unread. It is up next again.` && undone.result.button === null
      && undone.result.previous === 'chero-actions', JSON.stringify({ tabs, undone }));

    await press(page, '#btn-chero-done');
    await page.waitForSelector('#done-result button');
    await wait(300);
    const standing = !!await page.$('#done-result button');
    // The other tab is behind this one, with no frames to poll on, so its wait watches the page instead.
    await other.waitForFunction((name) => document.querySelector('#hero-title').textContent === name,
      { polling: 'mutation' }, title(2));
    await press(other, '#btn-hero-done');
    await page.waitForFunction(() => !document.querySelector('#done-result'), { timeout: 5000 }).catch(() => {});
    const foreign = await saved(page);
    t.check('another tab\'s save withdraws the Home offer on the repaint it causes',
      standing && !await page.$('#done-result') && Object.hasOwn(foreign.read, ids[0]) && Object.hasOwn(foreign.read, ids[1]),
      JSON.stringify({ standing, read: Object.keys(foreign.read) }));
    await other.close();

    await nextIs(page, `Next: ${title(3)}`);
    await press(page, '#btn-chero-done');
    await page.waitForSelector('#done-result button');
    await click(page, '.ri[data-view="library"]');
    await page.waitForSelector('#view-library:not([hidden])');
    await page.goBack();
    await page.waitForSelector('#view-home:not([hidden])');
    t.check('leaving Home retires the offer: back on Home there is no result and the mark stays',
      !await page.$('#done-result') && Object.hasOwn((await saved(page)).read, ids[2]));

    await nextIs(page, `Next: ${title(4)}`);
    await press(page, '#btn-chero-done');
    await page.waitForSelector('#home-continue[hidden] + #done-result button', { visible: true });
    const end = await observeHome(page);
    t.check('finishing the only list hides Continue reading, leaves Undo in its place and focuses the Home heading',
      end.done === null && end.read === null && end.focus === 'home-h' && end.result?.previous === 'home-continue'
      && end.result.text === `Marked ${title(4)} read.` && end.result.visible, JSON.stringify(end));
    await press(page, '#done-result button');
    await nextIs(page, `Next: ${title(4)}`);
    const back = await observeHome(page);
    t.check('Undo from there brings Done back with focus on it',
      back.focus === 'btn-chero-done' && !!back.done && !Object.hasOwn((await saved(page)).read, ids[3]), JSON.stringify(back));

    await page.setViewport({ width: 390, height: 844 });
    await settle(page);
    const narrowStart = await observeHome(page);
    await press(page, '#btn-chero-done');
    await page.waitForSelector('#home-continue[hidden] + #done-result button', { visible: true });
    const narrow = await observeHome(page);
    t.check('at 390px Undo replaces the finished card within the screen, without page overflow',
      narrow.result?.visible && narrow.result.box.left >= 0 && narrow.result.box.right <= 390
      && narrow.result.button?.box.height >= 44 && narrow.overflow <= 0
      && narrowStart.actions && narrow.actions === null && narrow.result.box.top >= 0 && narrow.result.box.bottom <= 844,
      JSON.stringify({ narrowStart: { actions: narrowStart.actions, scrollY: narrowStart.scrollY }, narrow }));
    t.check('the journey raises no page errors', errors.length === 0, errors.join(' / '));
  },
};

export const doneHomeMutations = [
  {
    id: 'done-home-held-to-reading-view', breaks: 'done-home',
    why: 'the Home offer is held to the reading view\'s check, so on Home its own Undo can only refuse',
    rewriteReading: (source) => source.replace(
      "current: () => !$('#view-home').hidden,",
      'current: () => isCurrent(),',
    ),
  },
];

export const doneUndoMutations = [
  {
    id: 'done-undo-kept-after-reorder', breaks: 'done-undo',
    why: 'a reorder leaves Undo offered for a context it can no longer restore exactly',
    rewriteReading: (source) => source.replace(
      'if (doneResult && !doneResult.settling && !doneResultHolds(doneResult)) withdrawDoneResult(doneResult);',
      '// withdrawal on repaint removed',
    ),
  },
];

// #855: Done's result is the confirmation, or the failure, of the change just made, so no visual
// hint may sit over it. With Done near the top of the window a hint has no room above it, and the
// next side it tries, below, is over the result: measured on main, Done's hint and Read's both
// landed there, and on a short window Home's result scrolls level with the collapsed rail's first
// destination, whose hint then covers its start. There the hint gives way. Where it fits clear of
// the result it shows as before, which is checked too, so giving way cannot pass by hiding every hint.
function hints(page, trigger = '#btn-hero-done') {
  return page.evaluate((selector) => {
    const box = (element) => {
      const rect = element.getBoundingClientRect();
      return { top: Math.round(rect.top), bottom: Math.round(rect.bottom), left: Math.round(rect.left),
        right: Math.round(rect.right) };
    };
    const node = document.querySelector('#done-result');
    const result = node?.getClientRects().length ? box(node) : null;
    const tips = [...document.querySelectorAll('.visual-tooltip')]
      .filter((tip) => !tip.hidden && tip.getClientRects().length)
      .map((tip) => ({ id: tip.id, side: tip.dataset.side, text: tip.textContent, box: box(tip) }));
    const anchor = document.querySelector(selector);
    return {
      text: node?.querySelector('.grow')?.textContent ?? null, result, tips,
      covered: !!result && tips.some(({ box: tip }) => tip.left < result.right && result.left < tip.right
        && tip.top < result.bottom && result.top < tip.bottom),
      anchor: anchor.getClientRects().length ? box(anchor) : null,
    };
  }, trigger);
}

const settle = (page) => page.evaluate(() => new Promise((resolve) => {
  requestAnimationFrame(() => requestAnimationFrame(resolve));
}));

// The control 12px from the top of the window, where its hint has no room above it. Read sits
// beside Done when wide and above it when narrow, so each is put there in turn.
async function toTop(page, selector) {
  await page.$eval(selector, (control) => scrollBy(0, control.getBoundingClientRect().top - 12));
  await settle(page);
}

// A hint raised as a reader raises it, by keyboard focus or by pointer, from a start with neither.
async function raise(page, selector, how) {
  await page.mouse.move(1, 1);
  await page.evaluate(() => document.activeElement?.blur());
  if (how === 'focus') await page.focus(selector);
  else await page.hover(selector);
  await settle(page);
}

async function refuseSaves(page) {
  await page.evaluate((key) => {
    const set = Storage.prototype.setItem;
    window.__hintRestoreSet = () => { Storage.prototype.setItem = set; };
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException('Fixture save refused', 'QuotaExceededError');
      return set.call(this, name, value);
    };
  }, KEY);
}

async function heroHints(page, t, width) {
  await full(page);
  await wait(500);
  await toTop(page, '#btn-hero-done');
  await raise(page, '#btn-hero-done', 'focus');
  const clear = await hints(page);
  const options = await pairHints(page, '#btn-hero-done', '#list-actions > summary');
  // #1243: Reading List options sit below the card now, so near the top Done's hint has room beneath it.
  t.check(`${width}px: at the top, before a result exists, Done's hint shows below it, clear of Reading List options`,
    clear.result === null && clear.anchor?.top <= 20
    && clear.tips.some((tip) => tip.id === 'action-tip' && tip.side === 'bottom')
    && !options.covers && options.taken === 0, JSON.stringify({ clear, options }));

  // Each pass starts wherever the last left the list, so Done is followed by the hero changing
  // rather than by a particular comic.
  const heroChanges = async (action) => {
    const before = await page.$eval('#hero-title', (node) => node.textContent);
    await action();
    await page.waitForFunction((was) => document.querySelector('#hero-title').textContent !== was, {}, before);
  };
  const rows = [];
  for (const phase of ['offer', 'confirmation', 'Try again']) {
    if (phase === 'offer') {
      await heroChanges(() => press(page, '#btn-hero-done'));
    } else if (phase === 'confirmation') {
      await heroChanges(() => press(page, '#done-result button'));
    } else {
      await heroChanges(() => press(page, '#btn-hero-done'));
      await page.waitForSelector('#done-result button');
      await refuseSaves(page);
      await press(page, '#done-result button');
      await page.waitForFunction(() => document.querySelector('#done-result button')?.textContent === 'Try again');
      await page.evaluate(() => window.__hintRestoreSet());
    }
    await page.waitForSelector('#done-result');
    for (const selector of ['#btn-hero-done', '#btn-hero-read']) {
      for (const how of ['focus', 'pointer']) {
        await toTop(page, selector);
        await raise(page, selector, how);
        rows.push({ phase, trigger: selector, how, ...(await hints(page, selector)) });
      }
    }
  }
  const wrong = rows.filter((row) => !row.result || !(row.anchor?.top <= 20) || row.covered);
  t.check(`${width}px: no hint raised by focus or pointer on Done or Read covers the offer, the confirmation after Undo, or Try again after a refused save`,
    rows.length === 12 && wrong.length === 0, JSON.stringify(wrong.length ? wrong : rows));

  await page.evaluate(() => scrollTo(0, 0));
  await raise(page, '#btn-hero-done', 'focus');
  const natural = await hints(page);
  const stacked = await page.evaluate(() => document.querySelector('#btn-hero-read').getBoundingClientRect().bottom
    <= document.querySelector('#btn-hero-done').getBoundingClientRect().top);
  if (stacked) {
    // #860: Read sits above Done and the result below it, and a hint may cover neither, so it gives way.
    t.check(`${width}px stacked: with Read above Done and the result below it, Done's hint gives way, no side being clear of both`,
      !!natural.result && !natural.covered && !natural.tips.some((tip) => tip.id === 'action-tip'), JSON.stringify(natural));
  } else {
    t.check(`${width}px: where Done's hint fits clear of the result it still shows, above Done`,
      !!natural.result && !natural.covered && natural.tips.some((tip) => tip.id === 'action-tip' && tip.side === 'top'),
      JSON.stringify(natural));
  }
}

// E3: a key hint helps only a reader at the keys. With no fine pointer, or after a touch or pen
// tap, Read's and Done's shortcut hints stay hidden, while a mouse brings them back. A touch that
// lands on Done raises its hint on pointerover, before the press is known to be a touch, so the
// check holds the finger down and reads the hint there; the touch is then cancelled, so Done is
// never pressed and the list is unchanged.
async function keyHintPointers(page, t) {
  const cdp = await page.createCDPSession();
  const shown = () => page.$eval('#action-tip', (tip) => !tip.hidden && tip.textContent.startsWith('Keyboard shortcut:'));
  const hovered = async (selector) => {
    await raise(page, selector, 'pointer');
    return shown();
  };
  const tapAt = async (x, y, end = 'touchEnd') => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await settle(page);
    const during = await shown();
    await cdp.send('Input.dispatchTouchEvent', { type: end, touchPoints: [] });
    await settle(page);
    return during;
  };
  await heroIs(page, 1);
  await wait(500);
  await page.evaluate(() => scrollTo(0, 0));
  await settle(page);
  const mouse = { read: await hovered(READ), done: await hovered(DONE) };
  const done = await page.$eval(DONE, (node) => {
    const box = node.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  await page.mouse.move(1, 1);
  const underFinger = await tapAt(done.x, done.y, 'touchCancel');
  const afterTouch = { read: await hovered(READ), done: await hovered(DONE) };
  await page.evaluate(() => document.activeElement?.blur());
  await page.focus(DONE);
  await settle(page);
  const focusAfterTouch = await shown();
  const title = await page.$eval('#hero', (node) => {
    const box = node.getBoundingClientRect();
    const x = box.right - 6;
    const y = box.top + 6;
    return { x, y, inert: !document.elementFromPoint(x, y)?.closest('a, button, summary, input, label') };
  });
  await page.mouse.click(title.x, title.y);
  title.stayed = await page.evaluate(() => location.hash === '#/read/undo');
  const mouseAgain = await hovered(DONE);
  // The protocol's media emulation left (any-pointer: fine) true here, measured with the launch's
  // blink settings in place, so the page is told directly what each device would report.
  const pointers = async (fine, coarse) => {
    await page.evaluate((fineMatch, coarseMatch) => {
      const real = window.__realMatchMedia ?? window.matchMedia.bind(window);
      window.__realMatchMedia = real;
      window.matchMedia = (query) => {
        if (query === '(any-pointer: fine)') return { ...real(query), matches: fineMatch };
        if (query === '(any-pointer: coarse)') return { ...real(query), matches: coarseMatch };
        return real(query);
      };
    }, fine, coarse);
    const result = { read: await hovered(READ), done: await hovered(DONE) };
    await page.evaluate(() => { window.matchMedia = window.__realMatchMedia; });
    return result;
  };
  const coarse = await pointers(false, true);
  const keyboardOnly = await pointers(false, false);
  await tapAt(done.x, done.y, 'touchCancel');
  await page.keyboard.press('Shift');
  await page.evaluate(() => document.activeElement?.blur());
  await page.focus(DONE);
  await settle(page);
  const keyAfterTouch = await shown();
  const keys = await page.$$eval([READ, DONE].join(','), (nodes) => nodes.map((node) => node.getAttribute('aria-keyshortcuts')));
  const state = { mouse, underFinger, afterTouch, focusAfterTouch, mouseAgain, coarse, keyboardOnly, keyAfterTouch, keys, title };
  t.check('1280px: Read\'s and Done\'s key hints show to a mouse, give way under a touch and after one, stay hidden on a touch-only device, and keep aria-keyshortcuts',
    title.inert && title.stayed && mouse.read && mouse.done && !underFinger && !afterTouch.read && !afterTouch.done && !focusAfterTouch
    && mouseAgain && !coarse.read && !coarse.done && keys.join() === 'Enter,d', JSON.stringify(state));
  t.check('1280px: a desktop with no pointer, and a key press after a tap, keep the key hints for a keyboard user',
    keyboardOnly.read && keyboardOnly.done && keyAfterTouch, JSON.stringify(state));
  await cdp.detach();
}

export const doneHint = {
  id: 'done-hint',
  title: 'No visual hint covers Done\'s result, in the reading view or on Home, wide or narrow',
  async run(page, t) {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await setup(page, 1280);
    await keyHintPointers(page, t);
    await heroHints(page, t, 1280);
    await page.setViewport({ width: 390, height: 900 });
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#view-read:not([hidden])');
    await heroHints(page, t, 390);

    await page.setViewport({ width: 1280, height: 700 });
    await page.evaluate(() => { location.hash = '#/home'; });
    await page.waitForSelector('#home-continue:not([hidden]) #btn-chero-done');
    if (await page.$eval('#btn-rail-toggle', (toggle) => toggle.getAttribute('aria-expanded') === 'true')) {
      await click(page, '#btn-rail-toggle');
    }
    await page.waitForFunction(() => document.querySelector('#sidebar').getBoundingClientRect().width < 60);
    await wait(500);
    await press(page, '#btn-chero-done');
    await page.waitForSelector('#done-result button');
    await page.$eval('#done-result', (result) => {
      const item = document.querySelector('#list-nav .ri').getBoundingClientRect();
      const box = result.getBoundingClientRect();
      scrollBy(0, (box.top + box.height / 2) - (item.top + item.height / 2));
    });
    await settle(page);
    await raise(page, '#list-nav .ri', 'pointer');
    const level = await hints(page, '#list-nav .ri');
    await page.evaluate(() => scrollTo(0, 0));
    await settle(page);
    await raise(page, '#list-nav .ri', 'pointer');
    const apart = await hints(page, '#list-nav .ri');
    t.check('on Home, the collapsed rail\'s hint gives way to the result scrolled level with it, and shows once it is not',
      !!level.result && !!level.anchor && level.result.top < level.anchor.bottom && level.anchor.top < level.result.bottom
      && !level.covered && !!apart.result && !apart.covered
      && apart.tips.some((tip) => tip.id === 'rail-tip' && tip.text.startsWith('Continue reading')),
      JSON.stringify({ level, apart }));
    t.check('the checks raise no page errors', errors.length === 0, errors.join(' / '));
  },
};

export const doneHintMutations = [
  {
    id: 'done-hint-unmarked', breaks: 'done-hint',
    why: 'without the marker the result is not kept clear, so hints take their usual spot over it',
    rewriteReading: (source) => source.replace("dataset: { keepUncovered: '' },", ''),
  },
  {
    id: 'key-hint-touch-ignored', breaks: 'done-hint',
    why: 'without the pointer check a tap leaves the key hints showing to a reader who is not at the keys',
    rewriteMain: (source) => source.replace("&& lastPointerType !== 'touch' && lastPointerType !== 'pen'", ''),
  },
];

// #860: stacked on a narrow screen, Read's hint and Done's each landed over the other button. A hint
// takes pointer events so that it stays hoverable, so the covered strip answered clicks with the hint.
// Measured on main on 2026-10-25: at its natural place Done's hint covered a third of Read at 390 and
// 640px, and with Read near the top of the window Read's hint covered the top of Done. The pair is one
// hint group now, so a hint moves to a side clear of the other button or gives way.
const READ = '#btn-hero-read';
const DONE = '#btn-hero-done';

// A fresh copy of the fixture with the full list open, so the page is tall enough to bring either
// button near the top of the window. A reload restores the scroll position, so it starts at the top.
async function fresh(page) {
  await page.evaluate((key) => localStorage.removeItem(key), KEY);
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#view-read:not([hidden]) #btn-hero-done');
  await full(page);
  await page.evaluate(() => scrollTo(0, 0));
  await settle(page);
}

// Where the hints are, and every point of the other button a pointer could reach, 3px apart. A point
// answered by a hint is a click the hint would take.
function pairHints(page, trigger, other) {
  return page.evaluate((triggerSelector, otherSelector) => {
    const box = (element) => {
      const rect = element.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right };
    };
    const tips = [...document.querySelectorAll('.visual-tooltip')]
      .filter((tip) => !tip.hidden && tip.getClientRects().length)
      .map((tip) => ({ id: tip.id, side: tip.dataset.side, ariaHidden: tip.getAttribute('aria-hidden'), box: box(tip) }));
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
      box: box(document.querySelector(triggerSelector)), other: near, tips, points, taken,
      covers: tips.some(({ box: tip }) => tip.left < near.right && near.left < tip.right
        && tip.top < near.bottom && near.top < tip.bottom),
    };
  }, trigger, other);
}

// A real click on the edge of one button nearest the other, where the other's hint used to sit.
async function clickBeside(page, target, from) {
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
  await page.mouse.click(point.x, point.y);
  await settle(page);
  return { point, under };
}

export const readDoneHints = {
  id: 'read-done-hints',
  title: 'Neither Read\'s hint nor Done\'s covers the other button or takes a click meant for it',
  async run(page, t) {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const name = (selector) => (selector === READ ? 'Read' : 'Done');
    await setup(page, 390);
    for (const width of [390, 640, 1280]) {
      await page.setViewport({ width, height: 900 });
      await fresh(page);
      const rows = [];
      for (const [trigger, other] of [[READ, DONE], [DONE, READ]]) {
        for (const position of ['natural', 'top']) {
          for (const how of ['focus', 'pointer']) {
            await page.evaluate(() => scrollTo(0, 0));
            await settle(page);
            if (position === 'top') await toTop(page, trigger);
            await raise(page, trigger, how);
            const options = await pairHints(page, trigger, '#list-actions > summary');
            rows.push({ step: `${name(trigger)} ${position} ${how}`, ...(await pairHints(page, trigger, other)),
              options: { box: options.other, points: options.points, taken: options.taken, covers: options.covers } });
          }
        }
      }
      const wrong = rows.filter((row) => row.covers || row.taken > 0 || row.options.covers || row.options.taken > 0
        || (row.step.includes(' top ') && !(row.box.top <= 20)) || (row.step.includes(' natural ') && row.points === 0));
      t.check(`${width}px: no hint raised by focus or pointer on Read or Done covers the other button or Reading List options`,
        rows.length === 8 && wrong.length === 0, JSON.stringify(wrong.length ? wrong : rows));

      const stacked = rows[0].box.bottom <= rows[0].other.top;
      const expected = stacked
        ? { 'Read natural': 'top', 'Read top': 'none', 'Done natural': 'bottom', 'Done top': 'bottom' }
        : { 'Read natural': 'top', 'Read top': 'bottom', 'Done natural': 'top', 'Done top': 'bottom' };
      const sides = rows.map((row) => [row.step, row.tips.find((tip) => tip.id === 'action-tip')?.side ?? 'none']);
      t.check(stacked
        ? `${width}px stacked: hints give way when their only room is over another action`
        : `${width}px side by side: hints show above at rest and below near the top`,
      sides.every(([step, side]) => expected[step.replace(/ (focus|pointer)$/, '')] === side), JSON.stringify(sides));

      if (width === 390) {
        await fresh(page);
        await page.mouse.move(1, 1);
        await page.hover(DONE);
        await settle(page);
        const moved = await pairHints(page, DONE, READ);
        const options = await pairHints(page, DONE, '#list-actions > summary');
        const tip = moved.tips.find((item) => item.id === 'action-tip');
        const room = tip && {
          betweenDoneAndOptions: options.other.top - moved.box.bottom,
          hintHeight: tip.box.bottom - tip.box.top,
          hintGap: moved.box.top - tip.box.bottom,
        };
        console.log(`UX1063-DONE-TIP ${JSON.stringify({ done: moved.box, read: moved.other, options: options.other, tip, room })}`);
        const visible = () => page.$eval('#action-tip', (node) => !node.hidden);
        let gap = false;
        let over = false;
        if (tip) {
          const gapY = tip.side === 'top' ? (moved.box.top + tip.box.bottom) / 2
            : (moved.box.bottom + tip.box.top) / 2;
          await page.mouse.move((moved.box.left + moved.box.right) / 2, gapY, { steps: 12 });
          await settle(page);
          gap = await visible();
          await page.mouse.move((tip.box.left + tip.box.right) / 2, (tip.box.top + tip.box.bottom) / 2, { steps: 12 });
          await settle(page);
          over = await visible();
        }
        await raise(page, DONE, 'focus');
        await page.keyboard.press('Escape');
        await settle(page);
        const after = await page.evaluate(() => ({
          hidden: document.querySelector('#action-tip').hidden, focus: document.activeElement?.id,
          described: document.querySelector('#btn-hero-done').getAttribute('aria-describedby'),
        }));
        // Since the owner's 2026-12-13 decision Read sits on its own line above Done at 390px, so Done's
        // hint takes the room below it, which Reading List options left when they moved out of the card.
        t.check('390px: Done\'s hint clears Read and Reading List options, stays hoverable and visual only, and Escape keeps focus on Done',
          (stacked ? moved.other.bottom <= moved.box.top && tip?.side === 'bottom'
            : moved.box.top < moved.other.bottom && moved.other.top < moved.box.bottom && tip?.side === 'top')
          && tip.ariaHidden === 'true'
          && moved.points > 0 && !moved.covers && moved.taken === 0
          && !options.covers && options.taken === 0 && gap && over
          && after.hidden && after.focus === 'btn-hero-done' && after.described === null,
          JSON.stringify({ moved, options, room, gap, over, after }));
      }

      const clicks = [];
      for (const how of ['focus', 'pointer']) {
        await fresh(page);
        await raise(page, DONE, how);
        const shown = (await pairHints(page, DONE, READ)).tips.map((item) => item.side);
        const opened = await page.evaluate(() => window.__undoOpened?.length ?? 0);
        const onRead = await clickBeside(page, READ, DONE);
        clicks.push({ step: `Read, with Done's hint raised by ${how}`, shown, ...onRead,
          landed: await page.evaluate(() => window.__undoOpened?.length ?? 0) === opened + 1 });
        await fresh(page);
        await toTop(page, READ);
        await raise(page, READ, how);
        const before = await page.$eval('#hero-title', (node) => node.textContent);
        const onDone = await clickBeside(page, DONE, READ);
        clicks.push({ step: `Done, with Read near the top and its hint raised by ${how}`, ...onDone,
          landed: await page.$eval('#hero-title', (node) => node.textContent) !== before });
      }
      t.check(`${width}px: a click on the edge of either button nearest the other lands on it once the other has raised its hint, by focus or pointer`,
        clicks.every((row) => row.landed && row.under !== 'action-tip')
        && clicks.filter((row) => row.step.startsWith('Read')).every((row) => row.shown.length === 1),
        JSON.stringify(clicks));
    }
    await page.setViewport({ width: 390, height: 900 });
    await fresh(page);
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await settle(page);
    await toTop(page, READ);
    await raise(page, DONE, 'pointer');
    const enlargedRead = await pairHints(page, DONE, READ);
    const enlargedOptions = await pairHints(page, DONE, '#list-actions > summary');
    t.check('390px at 200% text: a stacked Done hint leaves Read and Reading List options clear and clickable',
      enlargedRead.other.bottom <= enlargedRead.box.top
      && enlargedRead.points > 0 && !enlargedRead.covers && enlargedRead.taken === 0
      && enlargedOptions.points > 0 && !enlargedOptions.covers && enlargedOptions.taken === 0,
      JSON.stringify({ read: enlargedRead, options: enlargedOptions }));
    t.check('the checks raise no page errors', errors.length === 0, errors.join(' / '));
  },
};

export const readDoneHintsMutations = [
  {
    id: 'read-done-hints-ungrouped', breaks: 'read-done-hints',
    why: 'without the group each hint takes its usual spot, over the other button where they are stacked',
    rewriteReading: (source) => source.replace(
      "    $('#btn-hero-read').addEventListener('click', (e) => {",
      "    $('#hero-tooltip-group').removeAttribute('data-tooltip-group');\n    $('#btn-hero-read').addEventListener('click', (e) => {",
    ),
  },
];

export const sidebarOptionsHints = {
  id: 'sidebar-options-hints',
  title: 'Reading List options sit below the comic card, and collapsed sidebar labels show beside them',
  async run(page, t) {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const initial = createList(fixture(), { id: 'empty', name: 'Empty fixture' });
    await setup(page, 1280, '#/read/undo', initial);
    if (await page.$eval('#btn-rail-toggle', (toggle) => toggle.getAttribute('aria-expanded') === 'true')) {
      await click(page, '#btn-rail-toggle');
    }
    await page.waitForFunction(() => document.querySelector('#sidebar').getBoundingClientRect().width < 60);
    await wait(500);
    const placement = () => page.evaluate(() => {
      const options = document.querySelector('#reading-list-options');
      return { inside: document.querySelector('#hero').contains(options),
        protected: options.hasAttribute('data-keep-uncovered'),
        aboveShelf: options.nextElementSibling === document.querySelector('#shelf-sec') };
    });
    // #1243: the options left the card, so they never ask a hint to yield.
    const queued = await placement();
    t.check('a queued comic has Reading List options below its card, directly above Coming up and unprotected',
      !queued.inside && !queued.protected && queued.aboveShelf, JSON.stringify(queued));
    await full(page);
    for (const id of ids) await rowAction(page, id, 'defer');
    await page.waitForFunction(() => !document.querySelector('#all-deferred').hidden);
    const deferred = await placement();
    t.check('all-deferred list moves options out of the card without protecting the whole row',
      !deferred.inside && !deferred.protected, JSON.stringify(deferred));

    await page.setViewport({ width: 390, height: 900 });
    await settle(page);
    const phone = await placement();
    await page.setViewport({ width: 1280, height: 900 });
    await settle(page);
    const desktop = await placement();
    t.check('phone overview and the return to desktop keep relocated options unprotected',
      !phone.inside && !phone.protected && !desktop.inside && !desktop.protected, JSON.stringify({ phone, desktop }));

    // The empty list has no rows to make the page scroll. Extra space below its content lets the
    // real options row be aligned with either fixed sidebar item without changing the row itself.
    await page.$eval('#reading-body', (body) => { body.style.paddingBlock = '1200px'; });
    for (const [width, height] of [[1280, 900], [1024, 768]]) {
      await page.setViewport({ width, height });
      for (const [list, heading] of [['undo', '#all-deferred'], ['empty', '#reading-empty']]) {
        await page.evaluate((id) => { location.hash = `#/read/${id}`; }, list);
        await page.waitForFunction((selector) => !document.querySelector(selector).hidden, {}, heading);
        for (const [selector, name] of [['#list-nav .ri', 'Continue reading'], ['#sidebar-panel .ri[data-view="library"]', 'Library']]) {
          await page.$eval('#reading-list-options', (options, target) => {
            const row = options.getBoundingClientRect();
            const item = document.querySelector(target).getBoundingClientRect();
            scrollBy(0, (row.top + row.bottom - item.top - item.bottom) / 2);
          }, selector);
          await settle(page);
          for (const how of ['focus', 'pointer']) {
            await raise(page, selector, how);
            const actual = await page.evaluate((target) => {
              const options = document.querySelector('#reading-list-options');
              const tip = document.querySelector('#rail-tip');
              const box = (node) => {
                const rect = node.getBoundingClientRect();
                return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right };
              };
              return { inside: document.querySelector('#hero').contains(options),
                protected: options.hasAttribute('data-keep-uncovered'),
                row: box(options), item: box(document.querySelector(target)),
                tip: tip.hidden ? null : { text: tip.textContent.trim(), box: box(tip) } };
            }, selector);
            const aligned = actual.row.top < actual.item.bottom && actual.item.top < actual.row.bottom;
            const tip = actual.tip?.box;
            const overlaps = tip && tip.left < actual.row.right && actual.row.left < tip.right
              && tip.top < actual.row.bottom && actual.row.top < tip.bottom;
            t.check(`${width}x${height} ${list}: ${name} shows on ${how} beside the relocated options row`,
              !actual.inside && !actual.protected && aligned && overlaps && actual.tip.text.startsWith(name),
              JSON.stringify(actual));
          }
        }
      }
    }
    await page.evaluate(() => { location.hash = '#/read/undo'; });
    await page.waitForFunction(() => !document.querySelector('#all-deferred').hidden);
    await full(page);
    await rowAction(page, ids[0], 'defer');
    await heroIs(page, 1);
    const resumed = await placement();
    t.check('resuming a comic returns options above Coming up, still outside the card and unprotected',
      !resumed.inside && !resumed.protected && resumed.aboveShelf, JSON.stringify(resumed));
    t.check('the checks raise no page errors', errors.length === 0, errors.join(' / '));
  },
};

export const sidebarOptionsHintsMutations = [{
  id: 'sidebar-options-always-protected',
  breaks: 'sidebar-options-hints',
  why: 'protecting the full-width options row hides collapsed sidebar labels',
  script: () => {
    document.addEventListener('DOMContentLoaded', () => {
      document.querySelector('#reading-list-options').setAttribute('data-keep-uncovered', '');
    });
  },
}, {
  id: 'sidebar-options-in-card-1243',
  breaks: 'sidebar-options-hints',
  why: 'Reading List options return inside the comic card instead of sitting above Coming up',
  rewriteReading: (source) => source.replace('    else shelf.before(options);', "    else $('#hero').append(options);"),
}];
