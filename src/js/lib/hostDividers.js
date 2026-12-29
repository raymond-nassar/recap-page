// Host dividers name who is under the symbiote across a long character list, as headings above the
// collected-edition headings the list already shows. They belong to the published list, not to a
// reader's saved copy, so nothing new is saved or backed up. The first list to carry them is Venom,
// whose 21 labels the owner approved on 2026-12-29.

// The longest approved label is 53 characters. The cap keeps a heading a heading, the way a
// section name is cut for a sentence, without cutting anything approved.
export const HOST_DIVIDER_LABEL_MAX = 80;

// Every comic sits under exactly one divider: the first starts at position 1, and each later one
// names the comic it starts at as well as its position, so a record whose comics have moved fails
// here rather than putting a host's name above a different comic.
export function hostDividerPart(record) {
  const { issueIds, dividers } = record ?? {};
  if (!Array.isArray(issueIds) || !issueIds.length || !Array.isArray(dividers) || !dividers.length
    || new Set(issueIds).size !== issueIds.length
    || issueIds.some((key) => !Number.isSafeInteger(key) || key === 0)) {
    throw new Error('Host dividers need the comics of their list');
  }
  let previous = 0;
  const copied = dividers.map((divider) => {
    const { beforePosition, beforeIssueId, label } = divider ?? {};
    if (!divider || typeof divider !== 'object'
      || Object.keys(divider).some((key) => !['beforePosition', 'beforeIssueId', 'label'].includes(key))
      || !Number.isInteger(beforePosition) || beforePosition <= previous || beforePosition > issueIds.length
      || (previous === 0 && beforePosition !== 1)
      || issueIds[beforePosition - 1] !== beforeIssueId
      || typeof label !== 'string' || !label.trim() || label !== label.trim()
      || label.length > HOST_DIVIDER_LABEL_MAX) {
      throw new Error('A host divider must name the comic it starts at and a label');
    }
    previous = beforePosition;
    return { beforePosition, beforeIssueId, label };
  });
  return { issueIds: [...issueIds], dividers: copied };
}

// Only the exact published vector carries the dividers. A saved copy that was rearranged or
// shortened shows none, so a host's name never sits above comics it was not approved for.
// Returns each comic's divider, by comic, or null.
export function hostDividerRows(part, items) {
  if (!part || items.length !== part.issueIds.length
    || items.some((item, index) => item.issueId !== part.issueIds[index])) return null;
  const byIssue = new Map();
  let index = -1;
  items.forEach((item, at) => {
    if (part.dividers[index + 1]?.beforePosition === at + 1) index += 1;
    byIssue.set(item.issueId, { index, label: part.dividers[index].label });
  });
  return byIssue;
}
