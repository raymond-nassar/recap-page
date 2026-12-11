const demo = document.querySelector('[data-guided-demo]');
const platformPicker = document.querySelector('#platform-picker');
const menuToggle = document.querySelector('#site-menu-toggle');
const menu = document.querySelector('#site-menu');

if (menuToggle && menu) {
  const phone = matchMedia('(max-width: 40rem)');
  function closeMenu() {
    const restoreFocus = menu.contains(document.activeElement);
    menuToggle.setAttribute('aria-expanded', 'false');
    menu.hidden = phone.matches;
    if (restoreFocus && phone.matches) menuToggle.focus({ preventScroll: true });
  }
  function syncMenu() {
    const toggleFocused = document.activeElement === menuToggle;
    menuToggle.hidden = !phone.matches;
    closeMenu();
    if (toggleFocused && !phone.matches) menu.querySelector('a').focus({ preventScroll: true });
  }
  menuToggle.addEventListener('click', () => {
    if (menuToggle.getAttribute('aria-expanded') === 'true') closeMenu();
    else {
      menu.hidden = false;
      menuToggle.setAttribute('aria-expanded', 'true');
      menu.querySelector('a').focus({ preventScroll: true });
    }
  });
  menu.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!phone.matches || !link || event.button !== 0
      || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const heading = document.querySelector(link.getAttribute('href'))?.querySelector('h2');
    closeMenu();
    if (heading) {
      heading.tabIndex = -1;
      requestAnimationFrame(() => heading.focus({ preventScroll: true }));
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
      event.preventDefault();
      closeMenu();
      menuToggle.focus({ preventScroll: true });
    }
  });
  document.addEventListener('click', (event) => {
    if (!menu.contains(event.target) && !menuToggle.contains(event.target)) closeMenu();
  });
  phone.addEventListener('change', syncMenu);
  syncMenu();
}

if (demo) {
  const guidedTour = demo.closest('.guided-tour');
  const frame = demo.querySelector('[data-tour-frame]');
  const expand = document.querySelector('[data-tour-expand]');
  const start = document.querySelector('[data-tour-start]');
  const reset = document.querySelector('[data-tour-reset]');
  const status = document.querySelector('[data-tour-status]');
  const preview = document.querySelector('[data-reading-preview]');
  let loadingTimer;
  start.hidden = false;
  demo.hidden = true;

  function failDemo(message) {
    clearTimeout(loadingTimer);
    const restoreFocus = demo.contains(document.activeElement) || document.activeElement === expand;
    status.textContent = message;
    demo.hidden = true;
    preview.hidden = false;
    start.hidden = false;
    start.disabled = false;
    expand.hidden = true;
    guidedTour.classList.remove('is-expanded');
    expand.setAttribute('aria-expanded', 'false');
    expand.textContent = 'Expand demo';
    if (restoreFocus) start.focus({ preventScroll: true });
  }
  function loadDemo() {
    clearTimeout(loadingTimer);
    demo.hidden = false;
    preview.hidden = true;
    start.disabled = true;
    status.textContent = 'Loading the real app with temporary sample data...';
    frame.src = './demo.html';
    reset.hidden = false;
    expand.hidden = false;
    loadingTimer = setTimeout(() => {
      failDemo('The demo could not load. Use Reset demo to try again; the feature examples below are still available.');
    }, 20000);
  }
  start.addEventListener('click', loadDemo);
  reset.addEventListener('click', loadDemo);
  window.addEventListener('message', (event) => {
    if (event.source !== frame.contentWindow || event.origin !== 'null') return;
    if (event.data?.type === 'recap-demo-ready') {
      clearTimeout(loadingTimer);
      if (document.activeElement === start) frame.focus();
      start.hidden = true;
      start.disabled = false;
      status.textContent = 'Sample ready. Choose a list inside the app. No saved reading data is accessed.';
    } else if (event.data?.type === 'recap-demo-error') {
      clearTimeout(loadingTimer);
      failDemo('The demo could not start. Use Reset demo to try again.');
    } else if (event.data?.type === 'recap-demo-install') {
      document.querySelector('#get-started').scrollIntoView();
      platformPicker.focus({ preventScroll: true });
    }
  });
  expand.addEventListener('click', () => {
    const expanded = expand.getAttribute('aria-expanded') !== 'true';
    guidedTour.classList.toggle('is-expanded', expanded);
    expand.setAttribute('aria-expanded', String(expanded));
    expand.textContent = expanded ? 'Collapse demo' : 'Expand demo';
  });
}

if (platformPicker) {
  const platformCards = document.querySelectorAll('[data-platform]');
  platformPicker.addEventListener('change', () => {
    for (const card of platformCards) {
      card.hidden = platformPicker.value !== 'all' && card.dataset.platform !== platformPicker.value;
    }
  });
}
