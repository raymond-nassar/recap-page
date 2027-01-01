import { readFileSync } from 'node:fs';

const catalog = JSON.parse(readFileSync(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
const lists = catalog.lists.filter((list) => list.group === 'civil-war');
const orders = Object.fromEntries(lists.map((list) => [
  list.file, JSON.parse(readFileSync(new URL(`../src/data/${list.file}`, import.meta.url), 'utf8')),
]));
const selectedId = 'civil-war-avengers';
const selected = lists.find((list) => list.id === selectedId);
const opener = `#catalog-results [data-story="list:${selectedId}"] [data-act="preview"]`;

async function stationaryControl(page) {
  return page.evaluate(async () => {
    const target = document.activeElement;
    if (!target.matches('#preview a, #preview button')) throw new Error('Expected a focused Preview control');
    const box = (element) => {
      const r = element.getBoundingClientRect();
      return [r.left, r.top, r.right, r.bottom];
    };
    const sample = () => {
      const dialog = document.querySelector('#preview');
      const style = getComputedStyle(target);
      const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
      const r = box(dialog);
      const clip = [
        Math.max(0, r[0] + dialog.clientLeft), Math.max(0, r[1] + dialog.clientTop),
        Math.min(innerWidth, r[0] + dialog.clientLeft + dialog.clientWidth),
        Math.min(innerHeight, r[1] + dialog.clientTop + dialog.clientHeight),
      ];
      const v = box(target);
      return {
        same: document.activeElement === target,
        focusVisible: target.matches(':focus-visible'), native: box(target),
        visual: v, clip, ring,
        outlineWidth: style.outlineWidth, outlineOffset: style.outlineOffset,
        scroll: [dialog.scrollTop, document.querySelector('#preview-body').scrollTop],
        visible: v[0] - ring >= clip[0] && v[1] - ring >= clip[1]
          && v[2] + ring <= clip[2] && v[3] + ring <= clip[3],
      };
    };
    const samples = [];
    const deadline = performance.now() + 2000;
    let consecutive = 0;
    let previous = '';
    while (performance.now() < deadline && consecutive < 8) {
      await new Promise(requestAnimationFrame);
      const value = sample();
      samples.push(value);
      const signature = JSON.stringify(value);
      consecutive = signature === previous ? consecutive + 1 : 0;
      previous = signature;
    }
    return { settled: consecutive >= 8, samples, last: samples.at(-1) };
  });
}

async function checkFocusedControl(page, t, name, selector = null) {
  const state = await page.evaluate((expected) => {
    const e = document.activeElement;
    const r = e.getBoundingClientRect();
    const d = document.querySelector('#preview').getBoundingClientRect();
    const b = e.closest('#preview-body')?.getBoundingClientRect();
    return {
      key: e.dataset.key, act: e.dataset.act, id: e.id, tag: e.tagName,
      expected: !expected || e.matches(expected),
      focus: e.matches(':focus-visible'), outline: getComputedStyle(e).outlineStyle,
      visible: r.width > 0 && r.height > 0
        && r.left >= Math.max(0, d.left, b?.left ?? 0) - 1
        && r.top >= Math.max(0, d.top, b?.top ?? 0) - 1
        && r.right <= Math.min(innerWidth, d.right, b?.right ?? innerWidth) + 1
        && r.bottom <= Math.min(innerHeight, d.bottom, b?.bottom ?? innerHeight) + 1,
    };
  }, selector);
  t.check(name, state.expected && state.focus && state.outline !== 'none' && state.visible, JSON.stringify(state));
}

async function openPreview(page) {
  await page.waitForSelector(opener, { visible: true });
  await page.focus(opener);
  await page.keyboard.press('Enter');
  await page.waitForSelector('#preview[open]');
}

async function closePreview(page, t, name, escape) {
  if (!escape) await page.focus('#preview-close');
  await page.keyboard.press(escape ? 'Escape' : 'Enter');
  await page.waitForFunction((selector) => {
    const current = document.querySelector(selector);
    return !document.querySelector('#preview').open && current?.isConnected
      && current.checkVisibility() && document.activeElement === current;
  }, {}, opener);
  const returned = await page.evaluate(async (selector) => {
    for (let n = 0; n < 8; n += 1) await new Promise(requestAnimationFrame);
    const current = document.querySelector(selector);
    return !document.querySelector('#preview').open && current?.isConnected
      && current.checkVisibility() && document.activeElement === current;
  }, opener);
  t.check(`${name}: ${escape ? 'Escape' : 'Close'} returns to the connected semantic opener`, returned);
}

export const previewScroll452 = {
  id: 'preview-scroll-452',
  title: 'explicit-list Preview keeps controls visible and restores its semantic opener',
  async run(page, t) {
    await page.evaluateOnNewDocument((fixtureLists, fixtureOrders) => {
      const params = new URL(location.href).searchParams;
      const mode = params.get('preview452');
      if (!mode) return;
      localStorage.removeItem('mrt.state.v2');
      localStorage.setItem('mrt.settings', JSON.stringify({ covers: false, theme: params.get('theme') }));
      const real = window.fetch.bind(window);
      const control = window.__preview452 = { mode, pending: [] };
      window.fetch = (input, init) => {
        const url = new URL(typeof input === 'string' ? input : input.url, location.href);
        if (url.pathname.endsWith('/catalog.json')) {
          return Promise.resolve(new Response(JSON.stringify({ lists: fixtureLists, paths: [] })));
        }
        const file = url.pathname.split('/').at(-1);
        if (Object.hasOwn(fixtureOrders, file)) {
          if (control.mode === 'failure') return Promise.reject(new TypeError('Failed to fetch'));
          if (control.mode === 'pending') return new Promise((resolve) => {
            control.pending.push(() => resolve(new Response(JSON.stringify(fixtureOrders[file]))));
          });
          return Promise.resolve(new Response(JSON.stringify(fixtureOrders[file])));
        }
        if (url.origin !== location.origin) return Promise.reject(new TypeError('Preview fixture blocks external metadata'));
        return real(input, init);
      };
    }, lists, orders);
    const cdp = await page.createCDPSession();
    for (const cfg of [
      { name: 'enlarged-loaded', width: 640, height: 450, scale: 2, mode: 'loaded', forced: true },
      { name: 'enlarged-pending', width: 640, height: 450, scale: 2, mode: 'pending', forced: true },
      { name: 'enlarged-failure', width: 640, height: 450, scale: 2, mode: 'failure', forced: true },
      { name: 'narrow-title', width: 360, height: 600, scale: 1, mode: 'loaded' },
      { name: 'standard', width: 1280, height: 900, scale: 1, mode: 'loaded' },
      { name: 'narrow-dark', width: 800, height: 600, scale: 1, mode: 'loaded' },
    ]) {
      await page.setViewport({ width: cfg.width, height: cfg.height, deviceScaleFactor: cfg.scale });
      await cdp.send('Emulation.setEmulatedMedia', { features: [
        { name: 'forced-colors', value: cfg.forced ? 'active' : 'none' },
        { name: 'prefers-reduced-motion', value: cfg.forced ? 'reduce' : 'no-preference' },
      ] });
      const theme = cfg.name === 'narrow-dark' ? 'dark' : 'light';
      const response = await page.goto(
        `${page.__origin}/?preview452=${cfg.mode}&theme=${theme}&case=${encodeURIComponent(cfg.name)}#/catalog`,
        { waitUntil: 'load' },
      );
      t.check(`${cfg.name}: independent case receives a successful new main document`,
        response !== null && response.ok());
      t.check(`${cfg.name}: independent case starts with no saved lists`,
        await page.evaluate(() => {
          const raw = localStorage.getItem('mrt.state.v2');
          return raw === null || Object.keys(JSON.parse(raw).lists).length === 0;
        }));
      await openPreview(page);
      t.check(`${cfg.name}: independent case exposes the exact unsaved main Add button`,
        await page.evaluate((key) => {
          const add = document.querySelector('#preview-add button[data-act="main"]');
          return add?.dataset.key === key && add.textContent.trim() === 'Add to library'
            && !document.querySelector('#preview-add a[data-act="main"]');
        }, selectedId));
      t.check(`${cfg.name}: the named card opens only its own Preview without variant radios`,
        await page.$eval('#preview-h', (heading) => heading.textContent) === selected.name
        && await page.$eval('#preview-paths', (paths) => paths.hidden && paths.children.length === 0));
      if (cfg.mode === 'loaded') {
        await page.waitForFunction((count) => document.querySelectorAll('#preview-body .preview-issue-link').length === count,
          {}, selected.count);
      } else {
        await page.waitForFunction((text) => document.querySelector('#preview-body').textContent.includes(text),
          {}, cfg.mode === 'pending' ? 'Loading' : 'could not be loaded');
      }
      await page.focus('#preview-close');
      await page.keyboard.press('Tab');
      t.check(`${cfg.name}: the curator pill sits under the introduction, before About`,
        await page.evaluate(() => document.activeElement.matches('#preview-visit .list-source-link')));
      await page.keyboard.press('Tab');
      t.check(`${cfg.name}: About starts closed and its summary comes before the sources`,
        await page.evaluate(() => !document.querySelector('#preview-about').open
          && document.activeElement.matches('#preview-about > summary')));
      await page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
      t.check(`${cfg.name}: Source precedes the issue list or Add action`,
        await page.evaluate(() => document.activeElement.matches('#preview-source a')));
      const stationary = await stationaryControl(page);
      t.check(`${cfg.name}: the next Preview control settles with its full focus outline visible`,
        stationary.settled && stationary.last.same && stationary.last.focusVisible
        && stationary.last.visible,
        JSON.stringify(stationary));
      if (cfg.mode === 'failure') {
        await closePreview(page, t, cfg.name, false);
        continue;
      }
      await page.evaluate(() => {
        const c = window.__preview452;
        c.mode = 'loaded';
        c.pending.splice(0).forEach((finish) => finish());
      });
      await page.waitForFunction((count) => document.querySelectorAll('#preview-body .preview-issue-link').length === count,
        {}, selected.count);
      await page.focus('#preview-close');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      const creditSelector = '#preview-source a, #preview-body .edition-credit a';
      const creditLinks = await page.$$(creditSelector);
      const visualOrder = await page.$$eval(creditSelector, (links) => links.every((link, index) => {
        if (index === 0) return true;
        const previous = [...links[index - 1].getClientRects()].at(-1);
        const current = link.getClientRects()[0];
        return previous && current && (current.top > previous.top + 1
          || (Math.abs(current.top - previous.top) <= 1 && current.left >= previous.right - 1));
      }));
      const focusOrder = [];
      for (const [index, link] of creditLinks.entries()) {
        if (index === 1) {
          await page.keyboard.press('Tab');
          await checkFocusedControl(page, t, `${cfg.name}: Compare follows Source and precedes edition credits`,
            '#preview-compare:not([open]) > summary');
        }
        await page.keyboard.press('Tab');
        focusOrder.push(await page.evaluate((expected) => document.activeElement === expected, link));
      }
      t.check(`${cfg.name}: source and credit links follow their visual tab order`,
        creditLinks.length > 0 && visualOrder && focusOrder.every(Boolean), JSON.stringify(focusOrder));
      await page.keyboard.press('Tab');
      await checkFocusedControl(page, t, `${cfg.name}: first issue boundary focus`,
        '#preview-body .preview-issue-link');
      const links = await page.$$('#preview-body .preview-issue-link');
      await links.at(-1).focus();
      await checkFocusedControl(page, t, `${cfg.name}: last issue boundary focus`);
      await page.keyboard.press('Tab');
      await checkFocusedControl(page, t, `${cfg.name}: Add boundary focus`);
      await page.focus('#preview-add button');
      await page.keyboard.press('Enter');
      await page.waitForFunction((key) => {
        const raw = localStorage.getItem('mrt.state.v2');
        if (raw === null) return false;
        const state = JSON.parse(raw);
        const list = Object.values(state.lists).find((entry) => entry.catalogId === key);
        const open = document.querySelector('#preview-add a[data-act="main"]');
        return list && open?.dataset.key === key
          && open.getAttribute('href') === `#/read/${encodeURIComponent(list.id)}`
          && open.textContent.includes('Open');
      }, {}, selectedId);
      const saved = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('mrt.state.v2')).lists)
        .map((l) => ({ id: l.catalogId, count: l.itemIds.length })));
      t.check(`${cfg.name}: Add saves only the selected actual variant`,
        saved.length === 1 && saved[0].id === selectedId && saved[0].count === selected.count, JSON.stringify(saved));
      await page.focus('#preview-add a[data-act="main"]');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => !document.querySelector('#preview').open && !document.querySelector('#view-read').hidden);
      t.check(`${cfg.name}: Open dismisses Preview into Reading`, true);
      await page.evaluate(() => { location.hash = '#/catalog'; });
      await openPreview(page);
      await closePreview(page, t, cfg.name, true);
    }
    await cdp.detach();
  },
};
