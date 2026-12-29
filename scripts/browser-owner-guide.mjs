import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterMcuEditorialEntry } from './lib/mcu-editorial.mjs';
import { currentDescriptionLayers, descriptionRevisions } from './lib/description-revisions.mjs';
import { sourceCreditRevisions } from './lib/source-credit-revisions.mjs';
import { isComicLauncherCall } from './lib/reader-launch-verdict.mjs';
import { isDeepStrictEqual } from 'node:util';
import {
  addIssuesToList, createEmptyState, createList, markRead, setDeferred, setIssueNote,
} from '../src/js/lib/model.js';
import { LIST_HISTORY_FORMAT, LIST_HISTORY_KEY } from '../src/js/lib/listHistory.js';
import { KEY } from '../src/js/storage.js';
import {
  isPreTieInOwnerApproval, tieInRevisionFor, tieInRevisions,
} from '../test/helpers/mcu-tie-in-history.mjs';

const json = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const click = async (page, selector) => {
  await page.waitForSelector(selector);
  await page.$eval(selector, (element) => element.click());
};

export async function openIssueActions(page, ids) {
  await page.$$eval('#rows .row-actions-toggle', (toggles, keys) => {
    for (const button of toggles) {
      const id = Number(button.dataset.key);
      if (keys.includes(id) && button.getAttribute('aria-expanded') !== 'true') button.click();
    }
  }, ids);
}

// The app adapts to a new width in its resize handler, which runs at the next rendering update, so a
// layout is measured two frames after the viewport changes. Measured on 2026-10-26 for #862: straight
// after the switch from 1280 to 360px, before that handler ran, the sidebar's link panel was still
// shown and the Infinity War and Endgame guide's long name made the page 364px wide, a state the
// screen never shows. A page with no frames to wait for says so rather than hanging.
const settled = (page) => page.evaluate(() => new Promise((resolve) => {
  const fallback = setTimeout(() => resolve(false), 2000);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    clearTimeout(fallback);
    resolve(true);
  }));
}));

// How wide the page is against its window, and what makes it wider: the outermost elements reaching
// past the window's right edge, leaving out fixed ones, which do not scroll, and any inside a box that
// clips or scrolls them, which cannot widen the page.
const widthReport = (page) => page.evaluate(() => {
  const edge = document.documentElement.clientWidth;
  const contained = (node) => {
    for (let parent = node.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
      if (getComputedStyle(parent).overflowX !== 'visible') return true;
    }
    return false;
  };
  const past = [...document.body.querySelectorAll('*')].filter((node) => node.getClientRects().length
    && node.getBoundingClientRect().right > edge + 0.5 && getComputedStyle(node).position !== 'fixed'
    && !contained(node));
  const wide = past.filter((node) => !past.some((other) => other !== node && other.contains(node)))
    .slice(0, 5).map((node) => {
      const box = node.getBoundingClientRect();
      return {
        element: `${node.tagName.toLowerCase()}${node.id ? `#${node.id}` : ''}${[...node.classList].map((name) => `.${name}`).join('')}`,
        left: Math.round(box.left), right: Math.round(box.right), width: Math.round(box.width),
      };
    });
  return { scrollWidth: document.documentElement.scrollWidth, innerWidth, clientWidth: edge, wide };
});

export async function waitForSavedPreviewLink(page, catalogId) {
  await page.waitForFunction((key, id) => {
    const raw = localStorage.getItem(key);
    if (raw === null) return false;
    const matches = Object.values(JSON.parse(raw).lists).filter((list) => list.catalogId === id);
    const link = document.querySelector('#preview-add a[data-act="main"]');
    return matches.length === 1 && link?.getAttribute('href') === `#/read/${encodeURIComponent(matches[0].id)}`;
  }, {}, KEY, catalogId);
}

export function ownerPresentation(expected) {
  const headings = [];
  let storedGroup = null;
  let displayedGroup = null;
  const rows = expected.map((row) => {
    if (row.group !== storedGroup) {
      storedGroup = row.group;
      displayedGroup = storedGroup ?? 'Individual comics';
      headings.push(displayedGroup);
    }
    return { ...row, group: displayedGroup };
  });
  return { rows, headings };
}

export function hasDedicatedCbhOwnerScenario(guide, scenarioIds) {
  if (guide.sourceProvider !== 'comic-book-herald') return false;
  const scenarios = {
    'shang-chi-master-of-kung-fu-reading-order': 'shang-chi-actual-data',
    'the-complete-marvel-reading-order-guide-age-of-apocalypse-reading-order': 'age-of-apocalypse-actual-data',
    'the-complete-marvel-reading-order-guide-x-men-onslaught-reading-order': 'onslaught-actual-data',
    'iron-fist-reading-order': 'iron-fist-actual-data',
    'namor-sub-mariner-reading-order': 'namor-actual-data',
  };
  assert.ok(scenarioIds.includes(scenarios[guide.id]),
    'A registered CBH baseline needs its existing dedicated actual-data browser scenario.');
  return true;
}

// A list can be revised more than once, so the approval names the chain's first credit and the card
// shows its last one.
export function ownerGuideSource(contract, card, payload, revisions = sourceCreditRevisions) {
  const chain = revisions.entries.filter((entry) => entry.id === contract.id);
  if (!chain.length) return contract.sourceUrl;
  assert.equal(contract.sourceUrl, chain[0].before.source);
  revisions.assertLatest(card, card.file);
  revisions.assertLatest(payload, card.file);
  return chain.at(-1).after.source;
}

export function ownerGuideExpectedRows(contract, payload) {
  assert.equal(payload.id, contract.id, 'Owner scenario payload identity changed.');
  const expected = contract.rows.map((row, index) => ({
    position: index + 1, issueId: row[1], title: row[2],
    group: row[3] == null ? null : contract.groups[row[3]],
  }));
  assert.ok(expected.length);
  const revision = tieInRevisionFor(contract.id);
  if (revision && isPreTieInOwnerApproval(contract)) {
    assert.equal(expected.length, revision.originalCount, `${contract.id}: original count changed`);
    const added = payload.items.slice(revision.originalCount);
    assert.deepEqual(added.map(({ issueId }) => issueId), revision.additionIssueIds,
      `${contract.id}: tie-in additions changed`);
    assert.ok(added.every(({ collectedIn }) => collectedIn === tieInRevisions.heading),
      `${contract.id}: tie-in additions need their recorded heading`);
    expected.push(...added.map((item, index) => ({
      position: revision.originalCount + index + 1,
      issueId: item.issueId,
      title: item.title,
      group: tieInRevisions.heading,
    })));
  }
  assert.deepEqual(payload.items.map(({ issueId }) => issueId), expected.map(({ issueId }) => issueId),
    `${contract.id}: current guide differs from its recorded rows`);
  return expected;
}

export function ownerGuideSavedCopyItems(payload, contract) {
  const revision = tieInRevisionFor(contract.id);
  const count = revision && isPreTieInOwnerApproval(contract) ? revision.originalCount : payload.items.length;
  return payload.items.slice(0, count).filter((item) => item.identityEvidenceKind !== 'owner-confirmed-identity');
}

export function ownerGuideScenario(contract, { savedCopyOnly = false } = {}) {
  // The accepted copy predates the recorded description revisions, so the preview is held to the
  // revised side of that record rather than to a second hand-typed copy of it.
  const expectedDescription = currentDescriptionLayers.redoEntry(descriptionRevisions.afterEntry({
    id: contract.id, description: afterMcuEditorialEntry(contract).description,
  })).description;
  // Approved off-timeline owner guides, written out rather than read from the app's exclusion set
  // so a regression in that set cannot also rewrite what this check expects. Dooms Shadow left the
  // Modern Timeline under #1627 and is found in the current era of Marvel Ages, as Hell's Angel is.
  const offTimeline = ['captain-america-2025-hells-angel', 'captain-america-2025-dooms-shadow'];
  // The 5.4.0 lead-ups joined these years after the owner approved each year order, each directly
  // before its own event, which the Modern Timeline unit tests pin. They are left out here so the
  // approved order of everything else is still compared exactly. Queen in Black (#1887) joined 2026
  // after Avengers: Armageddon was approved, and the Modern Timeline browser check pins it there.
  const laterLeadUps = ['spider-man-before-gang-war', 'doctor-doom-before-one-world-under-doom', 'queen-in-black'];
  const inMarvelAges = offTimeline.includes(contract.id);
  const event = contract.surface === 'modern-timeline' && !inMarvelAges;
  // Young readers' lists are found on Young readers, the one screen #897 gave them, by name among
  // that shelf's other lists.
  const youngReaders = contract.surface === 'young-readers';
  const category = event ? 'timeline' : inMarvelAges ? 'marvel-ages' : youngReaders ? 'young-readers' : 'marvel-on-screen';
  const results = event ? '#catalog-results' : inMarvelAges ? '#age-current-results'
    : youngReaders ? '#young-readers-results' : '#marvel-on-screen-results';
  const catalog = json('../src/data/catalog.json');
  const card = catalog.lists.find((entry) => entry.id === contract.id);
  assert.ok(card, 'The registered owner guide must be visible before browser validation.');
  const payload = json(`../src/data/${card.file}`);
  const expectedSource = ownerGuideSource(contract, card, payload);
  const expected = ownerGuideExpectedRows(contract, payload);
  const houseCard = catalog.lists.find((entry) => entry.id === 'house-of-m');
  const house = json(`../src/data/${houseCard.file}`);
  let seed = createList(createEmptyState(), {
    id: 'owner-existing', name: house.name, catalogId: house.id,
    note: 'Preserve my existing list note', description: 'Preserve my saved description',
  });
  seed = addIssuesToList(seed, 'owner-existing', house.items).state;
  const priorControl = house.items.find((item) => !expected.some((row) => row.issueId === item.issueId)) ?? house.items[0];
  seed = markRead(seed, priorControl.issueId, true, 123456);
  seed = setDeferred(seed, 'owner-existing', house.items[2].issueId);
  seed = createList(seed, { id: 'owner-shared', name: 'An existing selection' });
  const sharedOriginal = payload.items.find((item) =>
    item.identityEvidenceKind !== 'owner-confirmed-identity') ?? payload.items[0];
  seed = addIssuesToList(seed, 'owner-shared', [sharedOriginal]).state;
  if (expected.length > 1) seed = markRead(seed, sharedOriginal.issueId, true, 123456);
  seed = setIssueNote(seed, sharedOriginal.issueId, 'Preserve the original-level note');
  seed.overrides[priorControl.issueId] = 'unavailable';
  const ownerIdentityIds = payload.items
    .filter((item) => item.identityEvidenceKind === 'owner-confirmed-identity')
    .map((item) => item.issueId);
  const nextOriginal = payload.items.find((item) =>
    item.identityEvidenceKind === 'owner-confirmed-identity' && !seed.read[item.issueId])
    ?? payload.items.find((item) => !seed.read[item.issueId]);
  assert.ok(nextOriginal, 'The shared owner journey needs one unread original.');
  const nextIndex = payload.items.indexOf(nextOriginal);
  for (const item of payload.items.slice(0, nextIndex)) {
    if (!seed.read[item.issueId]) seed = markRead(seed, item.issueId, true, 123456);
  }
  const history = JSON.stringify({
    format: LIST_HISTORY_FORMAT, version: 1,
    records: [{ listId: 'owner-shared', created: seed.lists['owner-shared'].created,
      completedAt: 123457, rating: 'up' }],
  });
  const presentation = ownerPresentation(expected);
  const readSaved = (page) => page.evaluate(async (stateKey, historyKey, id) => {
    const { createReadingStorage } = await import('./js/lib/savedDetails.js');
    const storage = createReadingStorage(localStorage);
    await storage.open();
    const raw = localStorage.getItem(stateKey);
    const state = JSON.parse(storage.getItem(stateKey));
    const matches = Object.values(state.lists).filter((entry) => entry.catalogId === id);
    const list = matches[0];
    return {
      raw, history: localStorage.getItem(historyKey), matches: matches.length,
      prior: state.lists['owner-existing'], shared: state.lists['owner-shared'],
      read: state.read, notes: state.notes, overrides: state.overrides, schemaVersion: state.schemaVersion,
      ownerIdentityIds: (list?.itemIds ?? []).filter((issueId) =>
        state.issues[issueId].identityEvidenceKind === 'owner-confirmed-identity'),
      rows: (list?.itemIds ?? []).map((issueId, index) => ({
        position: index + 1, issueId, title: state.issues[issueId].title,
        group: list.collectedIn?.[issueId] ?? null,
      })),
    };
  }, KEY, LIST_HISTORY_KEY, contract.id);
  const rendered = (page, preview) => page.$$eval(preview ? '#preview-body .preview-list > li' : '#rows > li', (nodes, preview) => {
    let group = null;
    const rows = [];
    const headings = [];
    for (const node of nodes) {
      const heading = node.querySelector(preview ? '.preview-group h4' : '.row-group .rg-name');
      if (heading) {
        group = heading.textContent.trim();
        headings.push(group);
      }
      const issue = node.querySelector(preview ? '.preview-issue-link' : '.rt');
      if (issue) rows.push({ position: rows.length + 1, issueId: Number(issue.dataset.issueId),
        title: issue.textContent.trim(), group });
    }
    return { rows, headings };
  }, preview);
  const checkSaved = (t, actual) => {
    t.check('import/reload keeps every accepted original and existing reader/history fact',
      actual.matches === 1 && actual.schemaVersion === seed.schemaVersion
      && isDeepStrictEqual(actual.rows, expected)
      && isDeepStrictEqual(actual.ownerIdentityIds, ownerIdentityIds) && actual.history === history
      && isDeepStrictEqual(actual.prior, seed.lists['owner-existing'])
      && isDeepStrictEqual(actual.shared, seed.lists['owner-shared'])
      && isDeepStrictEqual(actual.read, seed.read) && isDeepStrictEqual(actual.notes, seed.notes)
      && isDeepStrictEqual(actual.overrides, seed.overrides), JSON.stringify(actual));
  };
  return {
    id: `owner-guide-${contract.id}${savedCopyOnly ? '-saved-copy' : ''}`,
    title: `Registered owner guide: ${contract.name}`,
    async run(page, t) {
      const errors = [];
      const external = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      page.on('request', (request) => {
        const url = new URL(request.url());
        if (url.protocol.startsWith('http') && url.origin !== page.__origin) external.push(url.origin);
      });
      if (savedCopyOnly) {
        const savedId = 'saved-owner-guide';
        const savedName = `My saved ${contract.name}`;
        const previousItems = ownerGuideSavedCopyItems(payload, contract);
        assert.ok(ownerIdentityIds.length > 0 && previousItems.length >= 4);
        let previous = createList(createEmptyState(), {
          id: savedId, catalogId: contract.id, name: savedName,
          note: 'Keep my list note', description: 'Keep my saved description',
        });
        previous = addIssuesToList(previous, savedId, previousItems).state;
        const ids = previous.lists[savedId].itemIds;
        assert.equal(ids.length, contract.rows.length - ownerIdentityIds.length);
        previous = markRead(previous, ids[0], true, 123456);
        previous = setIssueNote(previous, ids[1], 'Keep my issue note');
        previous = setDeferred(previous, savedId, ids[2]);
        previous.overrides[ids[3]] = 'unavailable';
        previous.lists[savedId].itemIds = [ids[1], ids[0], ...ids.slice(2)];
        const expectedPrevious = JSON.parse(JSON.stringify(previous));
        await page.evaluateOnNewDocument((key, state) => {
          if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(state));
          localStorage.setItem('mrt.settings', JSON.stringify({ covers: false }));
          window.__mrtBlockExternal = true;
        }, KEY, previous);
        await page.goto(`${page.__origin}/?catalog=actual#/read/${savedId}`, { waitUntil: 'load' });
        await page.waitForFunction((name) =>
          document.querySelector('#order-name')?.textContent.trim() === name, {}, savedName);
        for (let reload = 0; reload < 2; reload++) {
          if (reload) await page.reload({ waitUntil: 'load' });
          const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY);
          t.check(`pre-publication saved ${contract.name} preserves its ${ids.length} originals and reader facts after ${reload ? 'reload' : 'open'}`,
            isDeepStrictEqual(saved.lists, expectedPrevious.lists)
            && isDeepStrictEqual(saved.read, expectedPrevious.read)
            && isDeepStrictEqual(saved.notes, expectedPrevious.notes)
            && isDeepStrictEqual(saved.overrides, expectedPrevious.overrides));
        }
        t.check('saved-copy compatibility stays isolated with no browser errors',
          errors.length === 0 && external.length === 0, JSON.stringify({ errors, external }));
        return;
      }
      await page.evaluateOnNewDocument((stateKey, state, historyKey, savedHistory) => {
        localStorage.setItem('mrt.settings', JSON.stringify({ covers: false }));
        if (!localStorage.getItem(stateKey)) localStorage.setItem(stateKey, JSON.stringify(state));
        if (!localStorage.getItem(historyKey)) localStorage.setItem(historyKey, savedHistory);
        window.__mrtBlockExternal = true;
      }, KEY, seed, LIST_HISTORY_KEY, history);
      const selector = `${results} [data-story="list:${contract.id}"]`;
      const findOnShelf = async () => {
        if (inMarvelAges) {
          await click(page, '#marvel-ages-modern-list [data-category="current"]');
          return;
        }
        if (!youngReaders) return;
        await page.waitForSelector('#young-readers-q');
        await page.$eval('#young-readers-q', (input, name) => {
          input.value = name;
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }, contract.name);
      };
      for (const width of [1280, 360]) {
        await page.setViewport({ width, height: 900 });
        if (inMarvelAges && width === 1280) {
          await page.goto(`${page.__origin}/?catalog=actual#/home`, { waitUntil: 'load' });
          await page.waitForSelector('#home-primary-paths .home-path');
          await click(page, '#view-home [data-category="timeline"]');
          await page.waitForSelector('#catalog-results .catalog-card');
          t.check('The approved off-timeline guide is absent from the Modern Timeline',
            await page.$$eval(`#catalog-results [data-story="list:${contract.id}"]`, (nodes) => nodes.length) === 0);
        }
        await page.goto(`${page.__origin}/?catalog=actual#/home`, { waitUntil: 'load' });
        await page.waitForSelector('#home-primary-paths .home-path');
        if (!event) await page.$eval('#home-more-paths', (node) => { node.open = true; });
        await click(page, `#view-home [data-category="${category}"]`);
        await findOnShelf();
        await page.waitForSelector(selector);
        t.check(`Home exposes the accepted card once at ${width}px`, await page.$$eval(selector, (nodes) => nodes.length) === 1);
        await click(page, '.brand[data-view="home"]');
        await click(page, `#view-home [data-category="${category}"]`);
        await findOnShelf();
        await page.waitForSelector(selector);
        const cardFacts = await page.$eval(selector, (node, url) => ({
          name: node.querySelector('.catalog-card-title')?.textContent.trim(),
          source: [...node.querySelectorAll('a')].find((link) => link.href === url)?.href,
          credit: Boolean(node.querySelector('.result-source')),
        }), expectedSource);
        // Owner, 2026-12-12 23:08: "hide all "Source: Recap Page" credits." A card whose source is this
        // project's own intake carries no credit; the Preview below still links that intake.
        const ownIntake = /^https:\/\/github\.com\/raymond-nassar\/recap-page\//.test(expectedSource);
        t.check(`Browse retains the independent name, and ${ownIntake ? 'no Recap Page credit' : 'the outside source'}, at ${width}px`,
          cardFacts.name === contract.name
            && (ownIntake ? cardFacts.source === undefined && !cardFacts.credit : cardFacts.source === expectedSource),
          JSON.stringify({ ...cardFacts, expectedSource }));
        if (contract.screenReleases) {
          const releaseFacts = await page.$eval(selector, (node) => ({
            phase: node.closest('.mcu-prep-phase')?.dataset.phase,
            labels: [...node.querySelectorAll('.mcu-prep-releases li')].map((entry) => entry.textContent.trim()),
          }));
          t.check(`The single guide displays every accepted film and date at ${width}px`,
            releaseFacts.phase === `phase-${contract.screenReleases[0].phase}`
            && releaseFacts.labels.length === contract.screenReleases.length
            && contract.screenReleases.every((release, index) => releaseFacts.labels[index].includes(release.title)
              && releaseFacts.labels[index].includes(release.label)), JSON.stringify(releaseFacts));
          const matches = [];
          for (const release of contract.screenReleases) {
            await page.$eval('#marvel-on-screen-q', (node, title) => {
              node.value = title;
              node.dispatchEvent(new Event('input', { bubbles: true }));
            }, release.title);
            await page.waitForSelector(selector);
            matches.push(await page.$$eval(selector, (nodes) => nodes.length));
          }
          t.check(`Every associated film finds the same accepted card once at ${width}px`,
            matches.every((count) => count === 1), JSON.stringify(matches));
          await click(page, '#marvel-on-screen-clear');
          await page.waitForSelector(selector);
        }
        if (event) {
          const placement = await page.$$eval('#catalog-results .catalog-card', (nodes, year, leadUps) => ({
            sameYear: nodes.filter((node) => Number(node.dataset.year) === year)
              .map((node) => node.dataset.story.replace(/^list:/, ''))
              .filter((id) => !leadUps.includes(id)),
          }), contract.timeline, laterLeadUps);
          t.check(`Modern Timeline keeps the approved year and complete same-year sequence at ${width}px`,
            isDeepStrictEqual(placement.sameYear, contract.sameYearOrder.filter((id) =>
              !offTimeline.includes(id))), JSON.stringify(placement));
        }
        const before = await readSaved(page);
        await click(page, `${selector} [data-act="preview"]`);
        await page.waitForFunction((count) =>
          document.querySelectorAll('#preview[open] .preview-issue-link').length === count, {}, expected.length);
        t.check(`Preview preserves the independent whole-original vector and groups at ${width}px`,
          isDeepStrictEqual(await rendered(page, true), presentation));
        const preview = await page.evaluate(() => ({
          description: document.querySelector('#preview-desc')?.textContent.trim(),
          source: document.querySelector('#preview-source a')?.href,
          width: innerWidth, scrollWidth: document.documentElement.scrollWidth,
        }));
        t.check(`Preview preserves approved copy, source and narrow layout at ${width}px`,
          preview.description === expectedDescription && preview.source === expectedSource
          && preview.scrollWidth <= preview.width, JSON.stringify(preview));
        const after = await readSaved(page);
        t.check(`Preview does not write reader or completion history at ${width}px`,
          before.raw === after.raw && before.history === after.history);
        if (width === 1280) await click(page, '#preview-close');
      }
      await click(page, '#preview-add [data-act="main"]');
      await waitForSavedPreviewLink(page, contract.id);
      checkSaved(t, await readSaved(page));
      await click(page, '#preview-add [data-act="main"]');
      await page.waitForFunction((name) => !document.querySelector('#view-read')?.hidden
        && document.querySelector('#order-name')?.textContent.trim() === name, {}, contract.name);
      for (const width of [1280, 360]) {
        await page.setViewport({ width, height: 900 });
        const frames = await settled(page);
        await page.$eval('#full', (node) => { node.open = true; });
        await page.waitForFunction((count) => document.querySelectorAll('#rows .row').length === count, {}, expected.length);
        t.check(`Reading List retains all originals and groups at ${width}px`,
          isDeepStrictEqual(await rendered(page, false), presentation));
        const fit = await widthReport(page);
        t.check(`Reading List fits at ${width}px`, frames && fit.scrollWidth <= fit.innerWidth,
          JSON.stringify({ frames, ...fit }));
      }
      await page.reload({ waitUntil: 'load' });
      await page.waitForFunction((name) => document.querySelector('#order-name')?.textContent.trim() === name, {}, contract.name);
      checkSaved(t, await readSaved(page));
      if (nextOriginal.identityEvidenceKind === 'owner-confirmed-identity') {
        const kind = nextOriginal.metadataSourceKind;
        const badgeClass = kind === 'owner-gcd-supplement' ? 'badge-owner-gcd-supplemented'
          : kind === 'owner-external-supplement' ? 'badge-owner-supplemented' : 'badge-owner-confirmed';
        const source = kind === 'owner-gcd-supplement' ? /release date and credits from the Grand Comics Database/
          : kind === 'owner-external-supplement' ? /release date and credits from the Marvel Fandom wiki/ : null;
        const identityStatus = await page.$$eval('#rows .row', (nodes, id, badgeClass) => {
          const row = nodes.find((node) => Number(node.querySelector('.rt')?.dataset.issueId) === id);
          const badge = row?.querySelector(`.${badgeClass}`);
          return {
            title: row?.querySelector('.rt')?.textContent.trim() ?? null,
            badge: badge?.childNodes[0]?.textContent.trim() ?? null,
            hint: badge?.querySelector('.visually-hidden')?.textContent.trim() ?? null,
          };
        }, nextOriginal.issueId, badgeClass);
        t.check('owner-confirmed identity remains explicit after import and reload',
          identityStatus.title === nextOriginal.title
          && identityStatus.badge === 'checked by hand'
          && /^\. This comic was checked by hand\./.test(identityStatus.hint ?? '')
          && (source
            ? source.test(identityStatus.hint ?? '') && !/has no cover or details/.test(identityStatus.hint ?? '')
            : /has no cover or details/.test(identityStatus.hint ?? '')), JSON.stringify(identityStatus));
      }
      await page.evaluate(() => {
        window.__dispatching = true;
        document.querySelector('#btn-hero-read').click();
        document.querySelector('#btn-hero-read').click();
        window.__dispatching = false;
      });
      const opened = await page.evaluate(() => window.__opened);
      t.check('owner-confirmed reader launch remains synchronous with separate tabs',
        opened.length === 2 && opened.every((entry) => isComicLauncherCall(entry, page.__origin, nextOriginal)),
        JSON.stringify(opened));
      t.check('the owner journey stays isolated with no browser errors', errors.length === 0 && external.length === 0,
        JSON.stringify({ errors, external }));
    },
  };
}
