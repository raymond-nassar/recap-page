export const issueRatings = {
  id: 'issue-ratings',
  title: 'Private half-star ratings preserve reading, drafts, recovery and responsive controls',
  async run(page, t) {
    const click = (selector) => page.$eval(selector, (node) => node.click());
    const visible = async (selector) => page.$eval(selector, (node) => node.getClientRects().length > 0);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${page.__origin}/`, { waitUntil: 'load' });
    await page.evaluate(async () => {
      const model = await import('/js/lib/model.js');
      let state = model.createList(model.createEmptyState(), { id: 'ratings', name: 'Rating fixture' });
      state = model.addIssuesToList(state, 'ratings', [
        { issueId: 1001, title: 'Rating fixture #1', seriesName: 'Rating fixture', number: '1', source: 'manual', hydrated: true },
        { issueId: -42, title: 'Print fixture', source: 'manual', hydrated: true },
      ]).state;
      state = model.setIssueNote(state, 1001, 'Private fixture note');
      localStorage.setItem('mrt.state.v2', JSON.stringify(model.exportBackup(state)));
      localStorage.setItem('mrt.settings', JSON.stringify({ covers: false, theme: 'dark' }));
    });
    await page.goto(`${page.__origin}/?ratings=1#/issue/1001?list=ratings`, { waitUntil: 'load' });
    await page.waitForSelector('#issue-rating-root:not([hidden])');
    const before = await page.evaluate(() => JSON.parse(localStorage.getItem('mrt.state.v2')));
    t.check('unrated is one quiet trigger, not an open editor', await visible('#issue-rating-trigger')
      && await page.$eval('#issue-rating-dialog', (node) => !node.open));
    await click('#issue-rating-trigger');
    await click('#issue-rating-stars [data-rating="4"]');
    await click('#issue-rating-decrease');
    t.check('whole-star shortcut plus one decrement selects 3.5', await page.$eval('#issue-rating-input', (node) => node.value === '3.5'));
    await click('#issue-rating-save');
    await page.waitForFunction(() => !document.querySelector('#issue-rating-dialog').open);
    await page.waitForFunction(() => document.activeElement.id === 'issue-rating-trigger');
    const rated = await page.evaluate(() => JSON.parse(localStorage.getItem('mrt.state.v2')));
    t.check('half-star save is durable and changes only personal rating data',
      rated.ratings?.[1001] === 3.5 && ['read', 'overrides', 'notes', 'lists', 'listOrder', 'active', 'issues']
        .every((key) => JSON.stringify(rated[key]) === JSON.stringify(before[key])));
    t.check('success returns focus and shows the compact saved score', await page.$eval('#issue-rating-trigger',
      (node) => document.activeElement === node && node.textContent.includes('3.5/5')));
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#issue-rating-root:not([hidden])');
    t.check('reload retains the score', await page.$eval('#issue-rating-label', (node) => node.textContent.includes('3.5/5')));
    await click('#issue-rating-trigger');
    await click('#issue-rating-stars [data-rating="1"]');
    await click('#issue-rating-cancel');
    t.check('Cancel preserves the previous rating', await page.$eval('#issue-rating-label', (node) => node.textContent.includes('3.5/5')));
    await click('#issue-rating-trigger');
    await page.focus('#issue-rating-input');
    await page.keyboard.press('ArrowUp');
    t.check('native keyboard half-step is available', await page.$eval('#issue-rating-input', (node) => node.value === '4'));
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('#issue-rating-dialog').open
      && document.activeElement.id === 'issue-rating-trigger');
    t.check('Escape closes without saving and restores focus', await page.$eval('#issue-rating-trigger',
      (node) => document.activeElement === node && !document.querySelector('#issue-rating-dialog').open));

    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      window.__ratingRestoreStorage = () => { Storage.prototype.setItem = original; };
      Storage.prototype.setItem = function setItem(key, value) {
        if (key === 'mrt.state.v2') throw new DOMException('Rating quota fixture', 'QuotaExceededError');
        return original.call(this, key, value);
      };
    });
    await click('#issue-rating-trigger');
    await click('#issue-rating-stars [data-rating="5"]');
    await click('#issue-rating-save');
    t.check('failed persistence leaves the draft open and saved score unchanged', await page.evaluate(() =>
      document.querySelector('#issue-rating-dialog').open
      && document.querySelector('#issue-rating-input').value === '5'
      && document.querySelector('#issue-rating-error').textContent.length > 0
      && JSON.parse(localStorage.getItem('mrt.state.v2')).ratings?.[1001] === 3.5));
    await new Promise((resolve) => setTimeout(resolve, 100));
    const failureSpeech = await page.evaluate(() => {
      const dialog = document.querySelector('#issue-rating-dialog');
      const message = document.querySelector('#issue-rating-error').textContent;
      const regions = [...dialog.querySelectorAll('[role="status"], [role="alert"], [aria-live]')]
        .filter((node) => node.textContent.trim() === message.trim());
      return { message, regions: regions.length };
    });
    t.check('a real failed rating save speaks the storage error through exactly one modal status',
      failureSpeech.message.length > 0 && failureSpeech.regions === 1, JSON.stringify(failureSpeech));
    await page.evaluate(() => window.__ratingRestoreStorage());
    await click('#issue-rating-cancel');

    const peer = await page.browserContext().newPage();
    try {
      peer.on('pageerror', (error) => errors.push(error.message));
      await peer.setRequestInterception(true);
      peer.on('request', (request) => {
        if (request.url().startsWith(page.__origin)) void request.continue();
        else void request.abort();
      });
      await peer.goto(`${page.__origin}/#/issue/1001?list=ratings`, { waitUntil: 'load' });
      await peer.waitForSelector('#issue-rating-root:not([hidden])');
      await click('#issue-rating-trigger');
      await peer.$eval('#issue-rating-trigger', (node) => node.click());
      await peer.$eval('#issue-rating-stars [data-rating="2"]', (node) => node.click());
      await peer.$eval('#issue-rating-save', (node) => node.click());
      await page.waitForFunction(() => document.querySelector('#issue-rating-save').disabled, { polling: 50 });
      t.check('a changed rating withdraws stale Save and Remove, preserving the draft', await page.evaluate(() =>
        document.querySelector('#issue-rating-input').value === '3.5'
        && document.querySelector('#issue-rating-remove').disabled
        && document.querySelector('#issue-rating-error').textContent.includes('changed')));
    } finally {
      await peer.close();
    }
    await click('#issue-rating-cancel');
    await click('#issue-rating-trigger');
    await click('#issue-rating-remove');
    t.check('Remove returns to unrated without recording zero', await page.evaluate(() =>
      !Object.hasOwn(JSON.parse(localStorage.getItem('mrt.state.v2')).ratings, 1001)
      && document.querySelector('#issue-rating-label').textContent === 'Rate this comic'));

    await page.goto(`${page.__origin}/#/issue/-42?list=ratings`, { waitUntil: 'load' });
    await page.waitForSelector('#issue-rating-root:not([hidden])');
    await click('#issue-rating-trigger');
    await click('#issue-rating-increase');
    await click('#issue-rating-save');
    t.check('manual negative identities can save the minimum half-star', await page.evaluate(() =>
      JSON.parse(localStorage.getItem('mrt.state.v2')).ratings?.[-42] === 0.5));

    // Owner, 19 Nov 2026: a comic can be rated from the reading list itself, through the same editor.
    await page.goto(`${page.__origin}/#/read/ratings`, { waitUntil: 'load' });
    await page.evaluate(() => { document.querySelector('#full').open = true; });
    const rowRate = (id) => `#rows [data-act="rate"][data-key="${id}"]`;
    await page.waitForSelector(rowRate(1001));
    const rowStart = await page.evaluate((u, r) => ({
      unrated: document.querySelector(u).textContent, unratedName: document.querySelector(u).getAttribute('aria-label'),
      rated: document.querySelector(r).textContent, ratedName: document.querySelector(r).getAttribute('aria-label'),
      starsHidden: [document.querySelector(u), document.querySelector(r)].every((node) => node.firstElementChild?.getAttribute('aria-hidden') === 'true'),
      underNote: document.querySelector(u).previousElementSibling?.dataset.act === 'note',
    }), rowRate(1001), rowRate(-42));
    t.check('each list row offers rating under its note, in the details page words',
      rowStart.unrated.endsWith('Rate this comic') && rowStart.unratedName === 'Rate this comic: Rating fixture #1'
        && rowStart.rated.endsWith('Your rating: 0.5/5') && rowStart.ratedName === 'Your rating: 0.5/5. Edit rating for Print fixture.'
        && rowStart.starsHidden && rowStart.underNote, JSON.stringify(rowStart));
    // S1 (owner, 2026-12-12): at 620px and below an empty Add note or Rate this comic prompt moves into
    // More actions, while a saved note or rating stays in the row. Wider screens keep both in the row.
    const phoneRows = () => page.evaluate(() => {
      const shown = (node) => Boolean(node && node.getClientRects().length);
      const row = (key) => [...document.querySelectorAll('#rows .row')].find((node) => node.querySelector(`[data-key="${key}"]`));
      const inRow = (key, act) => shown(row(key).querySelector(`.row-info > [data-act="${act}"]`));
      const inPanel = (key, act) => row(key).querySelector(`.ract-prompts [data-act="${act}"]`)?.textContent ?? null;
      return {
        notedRow: inRow(1001, 'note'), unratedRow: inRow(1001, 'rate'), ratedRow: inRow(-42, 'rate'), emptyNoteRow: inRow(-42, 'note'),
        panelRate: inPanel(1001, 'rate'), panelNote: inPanel(1001, 'note'), panelRated: inPanel(-42, 'rate'), panelEmptyNote: inPanel(-42, 'note'),
        panelShown: shown(row(1001).querySelector('.ract-prompts')),
      };
    });
    await page.setViewport({ width: 390, height: 844 });
    await page.$$eval('#rows .row-actions-toggle', (buttons) => {
      for (const button of buttons) {
        button.click();
        button.click();
      }
    });
    const phone = await phoneRows();
    t.check('on a phone, saved notes and ratings stay in the row and only the empty prompts move to More actions',
      phone.notedRow && !phone.unratedRow && phone.ratedRow && !phone.emptyNoteRow
        && phone.panelRate?.endsWith('Rate this comic') && phone.panelNote === null && phone.panelRated === null
        && phone.panelEmptyNote === 'Add note', JSON.stringify(phone));
    // Pressed with the keyboard, so focus really moves: opening a dialog takes focus out of More, which
    // closes it and hides the prompt that opened the dialog (review of 0e69c12d, finding 1).
    const press = async (selector) => { await page.focus(selector); await page.keyboard.press('Enter'); };
    const focusAfterEscape = async (dialog) => {
      await page.keyboard.press('Escape');
      await page.waitForFunction((d) => !document.querySelector(d)?.open, { timeout: 5000 }, dialog).catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 100));
      return page.evaluate(() => {
        const active = document.activeElement;
        return { act: active?.dataset?.act ?? active?.tagName, key: active?.dataset?.key ?? null, shown: Boolean(active?.getClientRects().length) };
      });
    };
    const more1001 = '#rows .row-actions-toggle[data-key="1001"]';
    await press(more1001);
    const panelRate = '#rows .ract-prompts [data-act="rate"][data-key="1001"]';
    t.check('More actions shows the moved prompt', await visible(panelRate));
    await press(panelRate);
    t.check('the moved prompt opens the same rating editor', await page.evaluate(() =>
      document.querySelector('#issue-rating-dialog').open
      && document.querySelector('#issue-rating-comic').textContent === 'Rating fixture #1'));
    const afterRate = await focusAfterEscape('#issue-rating-dialog');
    t.check('cancelling the moved Rate prompt returns focus to that comic\'s More actions button, which is shown',
      afterRate.act === 'more' && afterRate.key === '1001' && afterRate.shown, JSON.stringify(afterRate));
    await press('#rows .row-actions-toggle[data-key="-42"]');
    await press('#rows .ract-prompts [data-act="note"][data-key="-42"]');
    t.check('the moved Add note prompt opens the note editor', await page.evaluate(() => Boolean(document.querySelector('dialog[open]'))));
    const afterNote = await focusAfterEscape('dialog[open]');
    t.check('cancelling the moved Add note prompt returns focus to that comic\'s More actions button, which is shown',
      afterNote.act === 'more' && afterNote.key === '-42' && afterNote.shown, JSON.stringify(afterNote));
    await page.setViewport({ width: 1280, height: 900 });
    const wide = await phoneRows();
    t.check('wider screens also keep only saved notes and ratings in the row',
      wide.notedRow && !wide.unratedRow && wide.ratedRow && !wide.emptyNoteRow && !wide.panelShown, JSON.stringify(wide));
    const beforeRow = await page.evaluate(() => JSON.parse(localStorage.getItem('mrt.state.v2')));
    await press('#rows [data-act="more"][data-key="1001"]');
    await press(panelRate);
    t.check('the row opens the same rating editor for that comic', await page.evaluate(() =>
      document.querySelector('#issue-rating-dialog').open
      && document.querySelector('#issue-rating-comic').textContent === 'Rating fixture #1'));
    await click('#issue-rating-stars [data-rating="4"]');
    await click('#issue-rating-save');
    await page.waitForFunction((u) => !document.querySelector('#issue-rating-dialog').open
      && document.activeElement === document.querySelector(u), {}, rowRate(1001));
    const afterRow = await page.evaluate(() => JSON.parse(localStorage.getItem('mrt.state.v2')));
    t.check('a row rating saves only the rating and returns focus to the redrawn row',
      afterRow.ratings?.[1001] === 4 && afterRow.ratings?.[-42] === 0.5
        && ['read', 'overrides', 'notes', 'lists', 'listOrder', 'active', 'issues']
          .every((key) => JSON.stringify(afterRow[key]) === JSON.stringify(beforeRow[key]))
        && await page.$eval(rowRate(1001), (node) => document.activeElement === node && node.textContent.endsWith('Your rating: 4/5')));
    await click(rowRate(1001));
    await page.keyboard.press('Escape');
    await page.waitForFunction((u) => !document.querySelector('#issue-rating-dialog').open
      && document.activeElement === document.querySelector(u), {}, rowRate(1001));
    t.check('Escape from a row rating keeps the score and returns to the row', await page.evaluate(() =>
      JSON.parse(localStorage.getItem('mrt.state.v2')).ratings?.[1001] === 4));

    await page.goto(`${page.__origin}/#/issue/-42?list=ratings`, { waitUntil: 'load' });
    await page.waitForSelector('#issue-rating-root:not([hidden])');
    await click('#issue-rating-trigger');
    for (const [width, theme] of [[1280, 'dark'], [390, 'light'], [320, 'dark']]) {
      await page.setViewport({ width, height: 900 });
      await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
      const layout = await page.evaluate(() => {
        const dialog = document.querySelector('#issue-rating-dialog');
        const rect = dialog.getBoundingClientRect();
        // The radios are visually hidden; the stars that label them are the targets a pointer meets.
        const controls = [...dialog.querySelectorAll('button, input:not([type="radio"]), .rating-stars label')]
          .filter((node) => node.getClientRects().length);
        return { visible: dialog.open && rect.width > 0, fits: rect.left >= 0 && rect.right <= innerWidth,
          targets: controls.every((node) => node.getBoundingClientRect().height >= 44),
          overflow: dialog.scrollWidth > dialog.clientWidth + 1 };
      });
      t.check(`${width}px ${theme} editor fits with 44px targets`, layout.visible && layout.fits && layout.targets && !layout.overflow, JSON.stringify(layout));
    }
    const cdp = await page.createCDPSession();
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
    await page.focus('#issue-rating-input');
    t.check('forced colors retains keyboard focus and visible star boundaries', await page.evaluate(() =>
      parseFloat(getComputedStyle(document.activeElement).outlineWidth) > 0
      && getComputedStyle(document.querySelector('#issue-rating-stars svg')).stroke !== 'none'));
    await cdp.detach();
    await click('#issue-rating-cancel');
    t.check('the feature introduces no page exceptions', errors.length === 0, errors.join('; '));
  },
};

export const issueRatingMutations = [
  {
    id: 'issue-ratings-round-halves',
    breaks: 'issue-ratings',
    why: 'saving rounds away the explicitly chosen half-star',
    rewriteMain: (source) => source.replace('setIssueRating(state, issueId, value)', 'setIssueRating(state, issueId, value === null ? null : Math.round(value))'),
  },
  {
    id: 'issue-ratings-omit-durable-map',
    breaks: 'issue-ratings',
    why: 'the explicit backup serializer drops ratings before persistence',
    rewriteModel: (source) => source.replace('ratings: clean.ratings ?? {},', 'ratings: {},'),
  },
];
