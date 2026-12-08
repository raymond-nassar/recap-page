export function wireMobileUi({ arrivalHeading }) {
  const root = document.documentElement;
  const narrow = window.matchMedia('(max-width: 880px)');
  document.addEventListener('pointerdown', () => root.classList.remove('android-keyboard'), true);
  document.addEventListener('keydown', (event) => {
    if (!['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) root.classList.add('android-keyboard');
  }, true);
  document.addEventListener('focusin', (event) => {
    if (narrow.matches && event.target.matches('.filters .fp input')) {
      event.target.closest('.fp').scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  });

  const tools = document.querySelector('.list-tools');
  const actions = tools.querySelector('#list-actions');
  const actionsSummary = actions.querySelector('summary');
  const exportChoices = tools.querySelector('#list-export');
  let actionsWereOpen = false;
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.id = 'android-list-options';
  trigger.className = 'btn btn-g';
  trigger.textContent = 'Reading List options';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-controls', 'android-list-sheet');
  trigger.setAttribute('aria-expanded', 'false');
  tools.before(trigger);

  const sheet = document.createElement('dialog');
  sheet.id = 'android-list-sheet';
  sheet.setAttribute('aria-labelledby', 'android-list-sheet-title');
  const header = document.createElement('div');
  header.className = 'android-sheet-header';
  const title = document.createElement('h2');
  title.id = 'android-list-sheet-title';
  title.textContent = 'Reading List options';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'btn btn-g';
  close.textContent = 'Close';
  header.append(title, close);
  sheet.append(header);
  document.body.append(sheet);

  function restore(focused = null) {
    if (tools.parentElement !== sheet) return;
    trigger.after(tools);
    // The sheet stood both groups open to list every command. The reader's own choice for Reading List options
    // comes back with them, and Export closes as it always has.
    actions.open = actionsWereOpen;
    exportChoices.open = false;
    trigger.setAttribute('aria-expanded', 'false');
    const target = narrow.matches ? trigger
      : focused && tools.contains(focused) && focused.checkVisibility() && !focused.matches(':disabled')
        ? focused : actionsSummary;
    if (target?.checkVisibility() && target.getClientRects().length) target.focus({ preventScroll: true });
  }

  function dismiss() {
    if (!sheet.open) return;
    const focused = document.activeElement;
    sheet.close();
    restore(focused);
  }

  trigger.addEventListener('click', () => {
    // UX-08 (#836): the sheet is already the disclosure, so it lists every command at once. Behind Reading
    // List options, with Export a second disclosure inside it, Rename, Note, Duplicate, Export and Remove each
    // took three taps.
    actionsWereOpen = actions.open;
    actions.open = true;
    exportChoices.open = true;
    sheet.append(tools);
    sheet.showModal();
    sheet.scrollTop = 0;
    trigger.setAttribute('aria-expanded', 'true');
    close.focus({ preventScroll: true });
  });
  close.addEventListener('click', dismiss);
  sheet.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismiss();
  });
  sheet.addEventListener('close', () => {
    if (!sheet.open) restore();
  });
  // Reading List options closes itself on Escape and sends focus to its summary, which the sheet hides, and that
  // would also keep the sheet open. Escape anywhere in the sheet closes the sheet, as Back does.
  sheet.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    dismiss();
  }, true);
  sheet.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    const controls = [...sheet.querySelectorAll('button:not(:disabled), summary')]
      .filter((node) => node.getClientRects().length);
    const first = controls[0];
    const last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  sheet.addEventListener('click', (event) => {
    if (event.target !== sheet) return;
    const box = sheet.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right
      || event.clientY < box.top || event.clientY > box.bottom) dismiss();
  });
  // Shared dialogs remember the active element. Restore the visible trigger before their handlers run.
  tools.addEventListener('click', (event) => {
    if (event.target.closest('button:not(:disabled)')) dismiss();
  }, true);
  window.addEventListener('hashchange', dismiss, true);
  // Chromium may blur a command as the narrow rules hide it before the media callback sees focus.
  tools.addEventListener('focusout', (event) => {
    if (!narrow.matches || sheet.open || event.relatedTarget || tools.checkVisibility() || !trigger.checkVisibility()) return;
    trigger.focus({ preventScroll: true });
  });
  trigger.addEventListener('focusout', (event) => {
    if (narrow.matches || sheet.open || event.relatedTarget || trigger.checkVisibility() || !actionsSummary.checkVisibility()) return;
    actionsSummary.focus({ preventScroll: true });
  });
  narrow.addEventListener('change', () => {
    if (!narrow.matches) {
      const focused = document.activeElement === trigger;
      dismiss();
      if (focused && actionsSummary.checkVisibility()) actionsSummary.focus({ preventScroll: true });
    } else if (tools.contains(document.activeElement) && trigger.checkVisibility()) trigger.focus({ preventScroll: true });
  });
  const view = document.querySelector('#view-read');
  const body = document.querySelector('#reading-body');
  const observer = new MutationObserver(() => {
    if (view.hidden || body.hidden) dismiss();
  });
  for (const node of [view, body]) observer.observe(node, { attributes: true, attributeFilter: ['hidden'] });
  // #985: above Continue reading, the closure notice pushed Read and Done under the bottom bar at the
  // phone sizes where #857 holds them above it, by 186px at 360 by 800 and 90px at 800 by 360. The same
  // element moves below the card so reading order follows the screen; with no card it is still first.
  // Windows does not load this file and keeps the notice first.
  const closure = document.querySelector('#reader-closure-notice');
  if (closure) document.querySelector('#home-continue')?.after(closure);
  wireSpotlightUi(narrow, arrivalHeading);
  wireDoneBar();
  root.classList.add('android-mobile-ui');
}

// #892: on a phone, mobile.css draws Home's Done result as a bar fixed above the bottom navigation.
// Focus keeps clear of the bar by its height while it shows, and only the page knows that height, which
// grows with the comic's title and the text size, so it is measured here. On the smallest phones Done
// sits where the bar goes: at 320 by 740 it ends at 670, under the navigation's top at 665. There the
// owner chose, on 2026-10-26, to scroll just enough to keep Done in view, so the page moves only when
// the bar would cover the control the reader is on, the focused one in the card or else Done, and only
// by the overlap and the bar's own gap above the navigation.
function wireDoneBar() {
  const root = document.documentElement;
  const card = document.querySelector('#home-continue');
  const rail = document.querySelector('.rail-header');
  if (!card || !rail) return;
  let watched = null;
  const clearFocus = () => {
    if (!watched || getComputedStyle(watched).position !== 'fixed') return;
    const focused = document.activeElement;
    const control = focused && card.contains(focused) && !watched.contains(focused)
      ? focused : card.querySelector('#btn-chero-done');
    if (!control?.getClientRects().length) return;
    const bar = watched.getBoundingClientRect();
    const box = control.getBoundingClientRect();
    const covered = box.left < bar.right && bar.left < box.right && box.top < bar.bottom && bar.top < box.bottom;
    const gap = innerHeight - rail.offsetHeight - bar.bottom;
    if (covered) window.scrollBy(0, Math.ceil(box.bottom + gap - bar.top));
  };
  const sizes = new ResizeObserver(() => {
    if (!watched) return;
    const message = watched.querySelector('.grow');
    if (message && (message.scrollHeight > message.clientHeight || message.scrollWidth > message.clientWidth)) message.setAttribute('tabindex', '0');
    else message?.removeAttribute('tabindex');
    root.style.setProperty('--done-bar-height', `${Math.ceil(watched.getBoundingClientRect().height)}px`);
    clearFocus();
  });
  const watch = () => {
    const result = card.querySelector('#done-result');
    if (result === watched) return;
    if (watched) sizes.unobserve(watched);
    watched = result;
    if (result) sizes.observe(result);
    else root.style.removeProperty('--done-bar-height');
  };
  new MutationObserver(watch).observe(card, { childList: true, subtree: true });
  watch();
}

function wireSpotlightUi(narrow, arrivalHeading) {
  const root = document.documentElement;
  const view = document.querySelector('#view-spotlights');
  const controls = view.querySelector('.spotlight-controls');
  const categories = view.querySelector('#spotlights-filters');
  const results = view.querySelector('#spotlights-results');
  const controlsHome = document.createComment('Spotlight sort and guide kind');
  const categoriesHome = document.createComment('Spotlight categories');
  controls.before(controlsHome);
  categories.before(categoriesHome);

  const trigger = document.createElement('button');
  trigger.id = 'android-spotlight-options';
  trigger.type = 'button';
  trigger.className = 'btn btn-g';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-controls', 'android-spotlight-sheet');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-labelledby', 'android-spotlight-label');
  trigger.setAttribute('aria-describedby', 'android-spotlight-summary');
  const label = document.createElement('span');
  label.id = 'android-spotlight-label';
  label.textContent = 'Filters and sort';
  const summary = document.createElement('span');
  summary.id = 'android-spotlight-summary';
  trigger.append(label, summary);
  view.querySelector('#form-spotlights-search').after(trigger);

  const sheet = document.createElement('dialog');
  sheet.id = 'android-spotlight-sheet';
  sheet.setAttribute('aria-labelledby', 'android-spotlight-title');
  sheet.setAttribute('aria-describedby', 'android-spotlight-help');
  const header = document.createElement('div');
  header.className = 'android-sheet-header';
  const title = document.createElement('h2');
  title.id = 'android-spotlight-title';
  title.textContent = 'Filters and sort';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'btn btn-g';
  close.textContent = 'Close';
  const help = document.createElement('p');
  help.id = 'android-spotlight-help';
  help.className = 'rail-hint';
  help.textContent = 'Changes take effect immediately.';
  header.append(title, close);
  sheet.append(header, help);
  document.body.append(sheet);

  // Each choice is a radio group or a dropdown; read whichever the page holds.
  const chosen = (scope, name) => {
    const select = scope.querySelector(name ? `select[name="${name}"]` : 'select');
    if (select) {
      const option = select.selectedOptions[0];
      return option ? { value: option.value, text: option.textContent.trim() } : null;
    }
    const input = scope.querySelector(name ? `input[name="${name}"]:checked` : 'input:checked');
    return input ? { value: input.value, text: input.nextElementSibling?.textContent.trim() } : null;
  };

  function refreshSummary() {
    const sort = chosen(controls, 'spotlights-sort');
    const kind = chosen(controls, 'spotlights-kind');
    const facet = categories.hidden ? null : chosen(categories, null);
    const filters = [];
    if (kind?.value !== 'all') filters.push(kind?.text || 'Guide kind unavailable');
    if (!facet) filters.push('Categories unavailable');
    else if (facet.value !== 'all') filters.push(facet.text);
    summary.textContent = `${sort?.text || 'Sort unavailable'}; ${filters.join('; ') || 'no filters'}`;
  }

  controls.addEventListener('change', refreshSummary);
  categories.addEventListener('change', refreshSummary);
  // Route restoration changes checked properties, not attributes or input events.
  const summaryObserver = new MutationObserver(() => refreshSummary());
  summaryObserver.observe(results, { childList: true });
  summaryObserver.observe(categories, { childList: true, attributes: true, attributeFilter: ['hidden'] });
  refreshSummary();

  function restore() {
    if (controls.parentElement === sheet) controlsHome.after(controls);
    if (categories.parentElement === sheet) categoriesHome.after(categories);
    trigger.setAttribute('aria-expanded', 'false');
  }

  function dismiss({ returnFocus = true } = {}) {
    if (!sheet.open) return;
    sheet.close();
    restore();
    if (returnFocus && narrow.matches && !view.hidden) trigger.focus({ preventScroll: true });
  }

  trigger.addEventListener('click', () => {
    sheet.append(controls, categories);
    sheet.showModal();
    sheet.scrollTop = 0;
    trigger.setAttribute('aria-expanded', 'true');
    close.focus({ preventScroll: true });
  });
  close.addEventListener('click', () => dismiss());
  sheet.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismiss();
  });
  sheet.addEventListener('close', () => {
    if (!sheet.open) restore();
  });
  sheet.addEventListener('click', (event) => {
    if (event.target !== sheet) return;
    const box = sheet.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right
      || event.clientY < box.top || event.clientY > box.bottom) dismiss();
  });
  window.addEventListener('hashchange', () => dismiss({ returnFocus: false }), true);
  const routeObserver = new MutationObserver(() => {
    if (!view.hidden || !sheet.open) return;
    dismiss({ returnFocus: false });
    const destination = document.querySelector('.view:not([hidden])');
    // showView may have tried to focus the destination while the modal made it inert. It chose the
    // page's title, or for Home at its category cards their heading, so this takes the same (#831).
    if (destination && !destination.contains(document.activeElement)) {
      const heading = arrivalHeading();
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
    }
  });
  routeObserver.observe(view, { attributes: true, attributeFilter: ['hidden'] });
  narrow.addEventListener('change', () => {
    // Keep the old visibility until focus ownership is captured; CSS hiding can blur to BODY.
    const focused = document.activeElement;
    const rescue = sheet.contains(focused) || focused === trigger
      || controls.contains(focused) || categories.contains(focused);
    if (!narrow.matches) dismiss({ returnFocus: false });
    root.classList.toggle('android-spotlight-compact', narrow.matches);
    if (rescue && !view.hidden) {
      const target = narrow.matches ? trigger : controls.querySelector(
        'select[name="spotlights-sort"], input[name="spotlights-sort"]:checked');
      target?.focus({ preventScroll: true });
    }
  });
  root.classList.add('android-spotlight-ui');
  root.classList.toggle('android-spotlight-compact', narrow.matches);
}
