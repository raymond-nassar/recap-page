export const MARVEL_COMICS_URL = 'https://www.marvelcomicsapp.com/';

// #1601: Marvel Unlimited is no longer a destination on any platform. A comic with a verified Marvel
// Comics app link opens that comic; any other comic opens the Marvel Comics website, never a
// prefilled search or a guessed issue. The date arguments are kept so older callers still work.
export function readerAction(_now = new Date(), { app = false } = {}) {
  return app ? 'Open in Marvel app' : 'Find on Marvel Comics';
}

// Wording approved by the owner on 2026-12-13, byte for byte, apostrophe included.
export function readerClosureNotice() {
  return 'Open in Marvel app opens a comic directly in the Marvel Comics app. If there’s no direct link, use Find on Marvel Comics to open the website.';
}

export function readerDestination() {
  return 'comics';
}

export function readerContext(title) {
  return `Marvel Comics website to find ${title} (not a single-comic link)`;
}

// The whole accessible name of a reader control. Both forms begin with the visible label, so a
// speech-input user can say what they see; the website form adds context after it.
export function readerName(title, _now = new Date(), { app = false } = {}) {
  return app ? `Open in Marvel app: ${title}`
    : `Find on Marvel Comics: ${readerContext(title)}`;
}

// An old bookmark may still ask for Marvel Unlimited; it now opens the website like any other.
export function launchDestination() {
  return 'comics';
}
