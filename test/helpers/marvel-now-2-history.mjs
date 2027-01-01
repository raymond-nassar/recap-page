import { libraryDigestFor } from '../../scripts/lib/cbh-inventory.mjs';
import { loadCurrentOwnerLibrary } from '../../scripts/lib/owner-current-library.mjs';
import { marvelNow2StopIds } from './current-reading-library.mjs';

// The Marvel NOW! 2.0 stops of 2026-12-31 are new lists that change no earlier list, so a review
// signed before them sees the current library with exactly those lists left out.
const later = new Set(marvelNow2StopIds);

export async function beforeMarvelNow2OwnerLibrary(candidateId) {
  const library = await loadCurrentOwnerLibrary(candidateId);
  const manifest = { ...library.manifest, lists: library.manifest.lists.filter(({ id }) => !later.has(id)) };
  const orders = library.orders.filter(({ orderId }) => !later.has(orderId));
  return {
    ...library,
    manifest,
    descriptors: library.descriptors.filter(({ id }) => !later.has(id)),
    orders,
    libraryDigest: libraryDigestFor(manifest, orders.map((entry) => ({
      id: entry.orderId, issueIds: entry.issueIds.map(String),
    }))),
  };
}
