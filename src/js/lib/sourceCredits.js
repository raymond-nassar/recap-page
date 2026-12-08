// Several sites credited for one list, and a short note on how to read it (owner decision,
// 2026-12-07, for Decimation's Endangered Species backup stories). Both fields are optional, and a
// list without them keeps its single "Source:" credit. A list that carries either one carries it
// because a site's terms ask for its name and link on the card, so a malformed value is refused
// outright rather than quietly shown as the single-source credit, which would drop that credit.

function exactString(value) {
  return typeof value === 'string' && value.length > 0 && value === value.trim();
}

function httpsUrl(value) {
  if (!exactString(value)) return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

// `mainSource` is the list's own source page, which the first credit has to name, so the credits
// can never disagree with the Visit button about where the list came from.
export function sourceCreditsProblem(value, mainSource) {
  if (!Array.isArray(value) || value.length < 2) {
    return 'sourceCredits must list two or more sites when present';
  }
  const urls = new Set();
  for (const credit of value) {
    if (!credit || typeof credit !== 'object' || Array.isArray(credit)
      || Object.keys(credit).length !== 2 || !exactString(credit.name) || !httpsUrl(credit.url)) {
      return 'each sourceCredits entry must be exactly { name, url } with a trimmed name and an https url';
    }
    if (urls.has(credit.url)) return 'sourceCredits must not name the same url twice';
    urls.add(credit.url);
  }
  if (value[0].url !== mainSource) return 'the first sourceCredits url must be the list\'s own source';
  return null;
}

export function readingNoteProblem(value) {
  return exactString(value) ? null : 'readingNote must be a non-empty trimmed string when present';
}

export function copySourceCredits(value) {
  return value.map(({ name, url }) => ({ name, url }));
}
