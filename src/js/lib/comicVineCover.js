// Covers from Comic Vine for comics that have none of their own (#1862).
//
// Pure and browser-free, like the rest of src/js/lib. The addresses come from one bundled table,
// written at maintenance time by scripts/comic-vine-covers.mjs, and from nowhere else: a saved
// comic, an imported backup or a reply from comic search can never name a Comic Vine address,
// because normalizeCover still refuses that host. That keeps every saved record, export and backup
// byte for byte what it was, and lets a later release drop the table without touching anyone's data.
//
// The owner approved this on 2026-12-29 ("default_setting=on_by_default", "credit_placement=start_three"),
// so a Comic Vine cover shows under the existing Cover art setting, and only where a "Cover from
// Comic Vine" link can sit beside it: a comic's details, the Reading page's next comic, and a
// list's preview. Every other screen, Coming up included, keeps the typographic tile until checked.
import { comicVineCoverRows } from '../../data/comicVineCovers.js';

export const COMIC_VINE_ORIGIN = 'https://comicvine.gamespot.com';
// The image directive in server.mjs and the Android and iOS headers name this path rather than the
// whole host, so the browser will fetch no other page or script from it, whatever names it.
export const COMIC_VINE_IMAGE_SOURCE = `${COMIC_VINE_ORIGIN}/a/uploads/`;
export const COMIC_VINE_CREDIT = 'Cover from Comic Vine';

// Measured on the 484 images of the pilot of 2026-12-28: every address was the size directory
// followed by two numeric directories and a file name, some with no extension and some with
// percent-encoded characters. Neither pattern admits a quote, a backslash or a bare percent sign,
// so an address built from them cannot close the CSS url("...") the hero background is drawn with.
export const IMAGE_TAIL = /^\d{1,4}\/\d{1,9}\/(?:[A-Za-z0-9._-]|%[0-9A-Fa-f]{2}){1,160}$/;
export const PAGE_TAIL = /^[a-z0-9]+(?:-[a-z0-9]+)*\/4000-[1-9]\d{0,9}$/;

// Comic Vine serves one file at several sizes. A comic's details and the Reading page's next comic
// draw their cover up to 320px wide and ask for Marvel's 300px or 500px image, so they get the large
// size; rows and tiles draw it at most 168px wide, which the medium size covers with less to download.
const SIZE = { detail: 'scale_large', portrait_uncanny: 'scale_large' };
const DEFAULT_SIZE = 'scale_medium';

function validRow(row) {
  return Array.isArray(row) && row.length === 3
    && Number.isSafeInteger(row[0]) && row[0] > 0
    && typeof row[1] === 'string' && IMAGE_TAIL.test(row[1])
    && typeof row[2] === 'string' && PAGE_TAIL.test(row[2]);
}

// A row that fails the shape is dropped rather than trusted, and a comic listed twice gets nothing,
// because two addresses for one comic means the table cannot say which is right.
export function createComicVineCovers(rows = comicVineCoverRows) {
  const byId = new Map();
  const doubled = new Set();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!validRow(row)) continue;
    if (byId.has(row[0])) doubled.add(row[0]);
    byId.set(row[0], row);
  }
  for (const id of doubled) byId.delete(id);
  return {
    size: byId.size,
    // Only for a Marvel comic with no cover of its own. The comic's own cover always wins, so a
    // cover filled in later by comic search replaces this one without anything being changed.
    lookup(issue, ownCoverUrl) {
      if (!issue || typeof issue !== 'object' || ownCoverUrl) return null;
      const row = byId.get(issue.issueId);
      if (!row) return null;
      const [, image, page] = row;
      return {
        imageUrl: (variant) => `${COMIC_VINE_IMAGE_SOURCE}${SIZE[variant] ?? DEFAULT_SIZE}/${image}`,
        pageUrl: `${COMIC_VINE_ORIGIN}/${page}/`,
      };
    },
  };
}

let bundled = null;
export function comicVineCover(issue, ownCoverUrl) {
  bundled ??= createComicVineCovers();
  return bundled.lookup(issue, ownCoverUrl);
}
