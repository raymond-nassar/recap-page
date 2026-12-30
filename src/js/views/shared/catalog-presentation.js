import { labelledName, shownName } from '../../lib/accname.js';
import { formatRoute, isPlainNavigation } from '../../lib/route.js';
import { BROWSE_ONLY_UNIVERSE_ID, universeResolver } from '../../lib/universes.js';
import { characterPagesOf } from '../../lib/characterPages.js';
import {
  catalogCoverUrl,
  defaultPath,
  firstSentence,
  isCriticsPick,
  recommendedByEntries,
  sourceLabel,
  sourceLink,
  picksLink,
  storyYear,
  updatedLabel,
} from '../../lib/catalog.js';
const CATALOG_ADD = 'Add to library';
const CRITIC_LABEL = "Critic's pick";
const OWN_SITE = 'Recap Page';

export function createCatalogPresentation({
  el,
  createIcon = null,
  elements,
  hueOf,
  isInLibrary,
  onAdd,
  onOpen,
  onPreview,
  onFollowSectional,
  onUniverse,
  paintCoverUrl,
  resolver = universeResolver,
  shortTitle,
}) {
  function chosenPath(story) {
    return defaultPath(story, (list) => isInLibrary(list.id));
  }

  // The reading a card stands for: the first of the list and its `savedAs` continuations that is
  // saved, else the list itself. Preview and Open both take it, so a reading saved only under
  // another name is previewed as that saved copy rather than offered for adding a second time.
  function savedReading(list, savedAs = []) {
    for (const candidate of [list, ...savedAs]) {
      const saved = isInLibrary(candidate.id);
      if (saved) return { list: candidate, saved };
    }
    return { list, saved: null };
  }

  // `savedAs` names other catalog lists whose saved copy continues this one, so a reading saved
  // under another name opens that copy instead of offering a second one.
  function primaryButton(list, reportTarget, { savedAs = [] } = {}) {
    const { list: opens, saved } = savedReading(list, savedAs);
    if (saved) {
      const text = 'Open →';
      return el('a', {
        class: 'btn',
        href: formatRoute({ view: 'read', listId: saved.id }),
        'aria-label': labelledName(text, list.name),
        dataset: { key: list.id, act: 'open' },
        onclick: (event) => {
          if (!isPlainNavigation(event)) return;
          event?.preventDefault();
          onOpen(opens, saved, reportTarget);
        },
      }, text);
    }
    return el('button', {
      class: 'btn btn-g',
      type: 'button',
      'aria-label': labelledName(CATALOG_ADD, list.name),
      dataset: { key: list.id, act: 'import' },
      onclick: (event) => onAdd(list, event.currentTarget, reportTarget),
    }, addContent(CATALOG_ADD, createIcon));
  }

  // Readers want the description and how many comics a guide covers. The gap and hand-check counts
  // served only the guide's maintainer, so the owner asked for them off every card and search row
  // (#1601); Preview still states them for a reader who opens a guide's details.
  function catalogMeta(list) {
    const saved = isInLibrary(list.id);
    const savedCount = Array.isArray(saved?.itemIds) ? saved.itemIds.length : null;
    return [
      `${list.count} comic${list.count === 1 ? '' : 's'}`,
      ...(savedCount != null && savedCount !== list.count
        ? [`Saved copy: ${savedCount} comic${savedCount === 1 ? '' : 's'}`] : []),
    ].join(' · ');
  }

  function universeLink(universe, focusKey) {
    return el('a', {
      class: 'universe-target',
      href: formatRoute({ view: 'universe', universeId: universe.id }),
      dataset: { universeId: universe.id, act: 'universe', key: focusKey ?? universe.id },
      onclick: (event) => {
        if (!onUniverse || !isPlainNavigation(event)) return;
        event.preventDefault();
        onUniverse(universe.id, event.currentTarget);
      },
    }, universe.name);
  }

  function universeRelationLine(relation, { showUniverse = true, prefix = 'Universe: ', focusKey } = {}) {
    const related = relation.kind === 'related-realities';
    if (!showUniverse && !related) return null;
    const children = showUniverse ? [
      el('span', { text: prefix }),
      universeLink(relation.universe, focusKey),
    ] : [];
    if (related) children.push(el('span', {
      text: `${showUniverse ? '. ' : ''}Spans related realities: ${relation.note}`,
    }));
    return el('p', { class: 'rail-hint universe-list-note' }, children);
  }

  function listUniverseLines(list) {
    return resolver.getListUniverseRelations(list).map((relation) => universeRelationLine(relation));
  }

  function issueUniverseLines(issue) {
    return resolver.resolveIssueUniverses(issue)
      .map((universe) => universeRelationLine({ universe }));
  }

  function seriesUniverseLines(seriesId) {
    const raw = typeof seriesId === 'number' ? String(seriesId) : seriesId;
    if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) return [];
    const id = Number(raw);
    if (!Number.isSafeInteger(id) || String(id) !== raw) return [];
    return resolver.getSeriesUniverseRelations(id)
      .filter(({ universe }) => universe.id !== BROWSE_ONLY_UNIVERSE_ID)
      .map(({ universe, scope }) => universeRelationLine(
        { universe },
        {
          prefix: scope === 'selected-issues' ? 'Selected comics in: ' : 'Universe: ',
          focusKey: `series:${id}:${universe.id}`,
        },
      ));
  }

  // The linked source stays compact on cards; additions selected elsewhere need separate credit.
  function attributionLine(list, { compact = false } = {}) {
    const href = sourceLink(list);
    const label = compact && href ? sourceSiteName(href) : sourceLabel(list);
    const ownerAdditions = compact && href && typeof list.sourceOrigin === 'string'
      && list.sourceOrigin.includes('with owner-selected additions');
    const picksHref = label || Array.isArray(list.sourceCredits) ? picksLink(list) : null;
    const picksLabel = picksHref ? sourceSiteName(picksHref) : null;
    const section = !compact && typeof list.sourceSection === 'string' && list.sourceSection.trim()
      ? list.sourceSection.trim()
      : null;
    const updated = compact ? null : updatedLabel(list);
    const credits = Array.isArray(list.sourceCredits) ? list.sourceCredits : null;
    if (!label && !section && !updated && !credits) return null;
    if (compact && creditsOnlyOwnSite(list)) return null;

    const parts = [];
    if (credits) {
      // Every credited site shows its own name and link, on cards too (owner decision,
      // 2026-12-07): one of the sites asks for exactly that wherever its order is used.
      parts.push(el('span', {}, 'Sources: '));
      credits.forEach(({ name, url }, i) => {
        if (i) parts.push(el('span', { text: ', ' }));
        parts.push(el('a', {
          href: url,
          target: '_blank',
          rel: 'noopener noreferrer',
          'aria-label': `Source of ${list.name}: ${name}`,
        }, name));
      });
    } else if (label) {
      parts.push(el('span', {}, 'Source: '));
      parts.push(href
        ? el('a', {
          href,
          target: '_blank',
          rel: 'noopener noreferrer',
          'aria-label': `Source of ${list.name}: ${label}${section ? `, section ${section}` : ''}`,
        }, label)
        : el('span', { text: label }));
      if (ownerAdditions) parts.push(el('span', { text: ', with owner-selected additions' }));
    }
    if (picksHref && (label || credits)) {
      parts.push(el('span', { text: ', with picks from ' }));
      parts.push(el('a', {
        href: picksHref,
        target: '_blank',
        rel: 'noopener noreferrer',
        'aria-label': `Picks for ${list.name}: ${picksLabel}`,
      }, picksLabel));
    }
    if (section) parts.push(el('span', { text: `${label || credits ? ' · ' : ''}Section: ${section}` }));
    if (updated) parts.push(el('span', { text: `${label || credits || section ? ' · ' : ''}Snapshot taken ${updated}` }));
    return el('p', { class: 'result-meta result-source' }, parts);
  }

  // How to read a list whose story runs somewhere unusual, kept apart from its plot description and
  // off compact cards (owner decision, 2026-12-07). It reads as the description does.
  function readingNote(list) {
    return typeof list?.readingNote === 'string' && list.readingNote
      ? el('p', { class: 'rail-hint list-reading-note', text: list.readingNote })
      : null;
  }

  // One prominent action per card (UX-11, #830). The title opens Preview, named by the title it
  // shows and then by what it does (#905); Add is the one compact secondary action, and a saved list
  // keeps its primary Open. The title's own words carry the id a section is labelled by, so that
  // label stays the title rather than the button's name.
  function catalogCard(story, {
    surface = 'catalog',
    report = null,
    level = 'h3',
    titleId = null,
    linkText = null,
    previewHref = null,
    badge = null,
  } = {}) {
    const reportTarget = report ?? `#${surface}-report`;
    const list = story.lists[0];
    const title = list.name;
    const img = el('img', { alt: '', loading: 'lazy', decoding: 'async' });
    const fallback = el('div', { class: 'of cover-fallback', 'aria-hidden': 'true' }, [
      el('span', { class: 'ofs', text: shortTitle(title) }),
    ]);
    paintCoverUrl(img, fallback, catalogCoverUrl(list), hueOf(title), title);
    const desc = firstSentence(list.description);
    const source = attributionLine(list, { compact: true });

    const year = storyYear(story);
    const previewData = { key: story.key, act: 'preview' };
    const preview = el(previewHref ? 'a' : 'button', {
      class: 'catalog-card-preview',
      'aria-label': shownName([title], 'Preview'),
      ...(previewHref
        ? { href: previewHref, dataset: { ...previewData, previewId: list.id } }
        : { type: 'button', dataset: previewData, onclick: () => onPreview(list) }),
    }, el('span', { id: titleId, text: title }));
    // The title alone did not read as a control to readers scanning for buttons (E4.9), so the card
    // also offers Preview beside its Add or Open. It previews exactly what the title does, through the
    // same route or handler, and keeps the title's data-act so a Back to this stop still finds a Preview.
    const previewAction = el(previewHref ? 'a' : 'button', {
      class: 'btn btn-g catalog-card-preview-action',
      'aria-label': `Preview ${title}`,
      ...(previewHref
        ? { href: previewHref, dataset: { ...previewData, previewId: list.id } }
        : { type: 'button', dataset: previewData, onclick: () => onPreview(list) }),
    }, 'Preview');
    return el('article', {
      class: 'catalog-card',
      dataset: { story: story.key, year: year ?? '' },
    }, [
      el('div', { class: 'catalog-card-main' }, [
        el('div', { class: 'ocard-art' }, [img, fallback]),
        el('div', { class: 'catalog-card-text' }, [
          el(level, { class: 'catalog-card-title' }, preview),
          eventBadge(badge, list),
          desc ? el('p', { class: 'catalog-card-desc', text: desc }) : el('p', { class: 'catalog-card-desc', hidden: true }),
          el('p', {
            class: 'catalog-card-meta',
            text: catalogMeta(list),
          }),
          // Measured against the stop's full order, every reading of it, so a filter never makes a
          // partly linked list look complete (decisions 3 and 7, P3).
          ...(linkText ? [el('p', {
            class: 'catalog-card-links',
            text: linkText(story),
          })] : []),
          ...(source ? [el('div', { class: 'result-source' }, [source])] : []),
        ]),
      ]),
      el('div', { class: 'catalog-card-actions' }, [primaryButton(list, reportTarget), previewAction]),
    ]);
  }

  // The event's own card carries its scale once, in words beside the title, so neither the outline
  // nor its colour is the only signal. Readings, bridges and tie-ins inside it carry none. A list a
  // critic picked says so in the same row, in words, and its list page names who picked it.
  function eventBadge(badge, list = null) {
    const spans = [];
    if (badge?.label) spans.push(el('span', { class: `badge event-badge event-badge-${badge.kind}`, text: badge.label }));
    if (list && isCriticsPick(list)) spans.push(el('span', { class: 'badge critic-badge', text: CRITIC_LABEL }));
    if (!spans.length) return null;
    return el('p', { class: 'catalog-card-badges' }, spans);
  }

  // Owner wording (Q62, 2026-12-03): each page name links to the page that picked the list, and a
  // list several pages picked names them all in one sentence per site.
  function criticCredit(list) {
    const picks = recommendedByEntries(list?.recommendedBy);
    if (!picks.length) return null;
    const sites = [...new Set(picks.map((pick) => pick.site))];
    const parts = [];
    sites.forEach((site, siteIndex) => {
      const pages = picks.filter((pick) => pick.site === site);
      parts.push(el('span', { text: `${siteIndex ? ' ' : ''}Picked by ${site} in ` }));
      pages.forEach((pick, index) => {
        if (index) parts.push(el('span', { text: index === pages.length - 1 ? (pages.length > 2 ? ', and ' : ' and ') : ', ' }));
        parts.push(el('span', { text: '"' }));
        parts.push(el('a', { href: pick.url, target: '_blank', rel: 'noopener noreferrer' }, pick.title));
        parts.push(el('span', { text: '"' }));
      });
      parts.push(el('span', { text: '.' }));
    });
    return el('p', { class: 'result-meta critic-credit' }, parts);
  }

  // One timeline stop with several readings (owner decision, 2026-11-24): each reading keeps its own
  // Preview and its own Open or Add, so choosing one never adds or changes another. The heading is
  // plain text because no single list stands behind it.
  function placementCard(story, {
    surface = 'catalog',
    report = null,
    level = 'h3',
    linkText = null,
    badge = null,
  } = {}) {
    const reportTarget = report ?? `#${surface}-report`;
    const year = storyYear(story);
    const options = el('ul', { class: 'placement-options' }, story.options.map((option) => {
      const { list } = option;
      const destination = story.sectional ? {
        href: formatRoute({ view: 'new-to-comics', previewId: list.id }),
        onclick: (event) => {
          if (!isPlainNavigation(event)) return;
          event.preventDefault();
          onFollowSectional(list.id, event.currentTarget);
        },
      } : {
        type: 'button', onclick: () => onPreview(savedReading(list, option.savedAs).list),
      };
      return el('li', { class: 'placement-option', dataset: { key: list.id } }, [
        el('div', { class: 'placement-option-text' }, [
          el(story.sectional ? 'a' : 'button', {
            class: 'catalog-card-preview placement-option-title',
            'aria-label': shownName([option.label], `Preview ${list.name}`),
            dataset: {
              key: `${story.key}:${list.id}`, act: 'preview', ...(story.sectional ? { sectionalOpener: '' } : {}),
            },
            ...destination,
          }, el('span', { text: option.label })),
          eventBadge(null, list),
          el('p', { class: 'catalog-card-meta', text: catalogMeta(list) }),
          ...(story.sectional && list.description
            ? [el('p', { class: 'catalog-card-desc', text: list.description })] : []),
          ...(linkText ? [el('p', {
            class: 'catalog-card-links', text: linkText({ ...story, lists: [list] }),
          })] : []),
        ]),
        el('div', { class: 'catalog-card-actions' }, primaryButton(list, reportTarget, { savedAs: option.savedAs })),
      ]);
    }));
    const chooser = story.sectional ? [el('details', {}, [
      el('summary', {}, [el(level, { class: 'catalog-card-title', text: story.name })]),
      eventBadge(badge),
      options,
    ])] : [el(level, { class: 'catalog-card-title', text: story.name }), eventBadge(badge), options];
    return el('article', {
      class: 'catalog-card placement-card',
      dataset: { story: story.stopKey ?? story.key, placement: story.key, year: year ?? '' },
    }, [
      el('div', { class: 'catalog-card-text' }, chooser),
    ]);
  }

  // Search answers with rows rather than cards, so six matching lists still leave the comics a
  // reader asked for within one phone screen (#1083). The row keeps the card's title Preview, its
  // credit line and its one action, and drops only the description, which Preview shows. The cover
  // is a small thumbnail so a list lines up with the series, creators and comics around it (#1204).
  function catalogRow(list, { report, level = 'h3', cover = null }) {
    return el('article', { class: 'result catalog-row search-row', dataset: { story: `list:${list.id}` } }, [
      ...(cover ? [cover(catalogCoverUrl(list, 'portrait_medium'))] : []),
      el('div', { class: 'result-main' }, [
        el(level, { class: 'catalog-card-title result-title' }, el('button', {
          class: 'catalog-card-preview',
          type: 'button',
          'aria-label': shownName([list.name], 'Preview'),
          dataset: { key: `list:${list.id}`, act: 'preview' },
          onclick: () => onPreview(list),
        }, el('span', { text: list.name }))),
        eventBadge(null, list),
        el('p', {
          class: 'result-meta',
          text: catalogMeta(list),
        }),
        el('div', { class: 'result-source' }, [attributionLine(list, { compact: true })].filter(Boolean)),
      ]),
      primaryButton(list, report),
    ]);
  }

  function paintTimelinePosition(root, position, {
    message = '',
    narrowed = false,
    progress = null,
    showFull = null,
    showFullLabel = 'Show full timeline',
    visibleStoryKeys = new Set(),
  } = {}) {
    if (!root || !position) return;
    for (const card of root.querySelectorAll('[aria-current="step"]')) {
      card.removeAttribute('aria-current');
    }
    for (const marker of root.querySelectorAll('[data-timeline-position]')) marker.remove();

    const status = (kind, text, extraClass = '') => el('p', {
      class: `timeline-position timeline-position-status${extraClass ? ` ${extraClass}` : ''}`,
      dataset: { timelinePosition: kind },
      text,
    });

    if (position.kind === 'current') {
      const card = visibleStoryKeys.has(position.storyKey)
        ? [...root.querySelectorAll('.catalog-card')]
          .find((candidate) => candidate.dataset.story === position.storyKey)
        : null;
      if (!card) {
        const note = status('hidden', message);
        root.prepend(note);
        // The way back to the whole timeline sits beside the sentence that says the stop is hidden
        // (decision 15), and carries the marker so the next paint removes it with the note.
        if (showFull) {
          note.after(el('button', {
            type: 'button',
            class: 'btn btn-g timeline-position-show-full',
            dataset: { timelinePosition: 'show-full' },
            text: showFullLabel,
            onclick: showFull,
          }));
        }
        return;
      }
      card.setAttribute('aria-current', 'step');
      const marker = el('p', {
        class: 'timeline-position timeline-position-current',
        dataset: { timelinePosition: 'current' },
      }, [
        el('span', { class: 'timeline-position-label', text: 'You are here' }),
        // Only a followed path's count stays on the card; the whole timeline's is under the page
        // heading (owner, 2026-12-29).
        progress ? el('span', { class: 'timeline-position-progress', text: progress }) : null,
      ]);
      (card.querySelector('.catalog-card-text') ?? card).prepend(marker);
      return;
    }

    if (position.kind === 'complete') {
      const marker = status('complete', message, 'timeline-position-complete');
      if (narrowed) root.prepend(marker);
      else (root.querySelector('.timeline-flow') ?? root).append(marker);
      return;
    }

    if (position.kind === 'unavailable') root.prepend(status('unavailable', message));
  }

  // Each stop's number and, once the reader has started it, a word for how far they are: "Read" with
  // a check, or "2 of 5 read". An unstarted stop says nothing, so two hundred cards do not repeat
  // "Not started", and the number stays fixed under a search, so "Stop 12" means one stop everywhere.
  function paintTimelineStops(root, stops) {
    if (!root) return;
    for (const line of root.querySelectorAll('[data-timeline-stop]')) line.remove();
    if (!stops?.length) return;
    const cards = new Map();
    for (const card of root.querySelectorAll('.catalog-card')) {
      if (!cards.has(card.dataset.story)) cards.set(card.dataset.story, card);
    }
    const line = (card) => {
      const text = card.querySelector('.catalog-card-text') ?? card;
      let found = text.querySelector(':scope > [data-timeline-stop]');
      if (!found) {
        found = el('p', { class: 'timeline-stop', dataset: { timelineStop: '' } });
        text.prepend(found);
      }
      return found;
    };
    for (const stop of stops) {
      const numbered = cards.get(stop.numberKey);
      if (numbered) line(numbered).append(el('span', { class: 'timeline-stop-number', text: `Stop ${stop.number}` }));
      const followed = cards.get(stop.key);
      if (!followed || (!stop.done && !(stop.read > 0))) continue;
      line(followed).append(stop.done
        ? el('span', { class: 'timeline-stop-status is-read' }, [
          ...(createIcon ? [createIcon('check', 'gi')] : []), 'Read',
        ])
        : el('span', { class: 'timeline-stop-status', text: `${stop.read} of ${stop.total} read` }));
    }
  }

  function shelfSectionHead(section, {
    level = 'h2',
    className = 'shelf-section',
    blurb = true,
    headingId = null,
  } = {}) {
    const children = [el(level, {
      id: headingId,
      class: 'shelf-section-title',
      text: section.heading,
    })];
    if (blurb) children.push(el('p', { class: 'shelf-section-blurb', text: section.blurb }));
    return el('div', { class: className }, children);
  }

  function emptyTimelineYear(year) {
    return el('div', { class: 'timeline-year-row is-empty' }, [
      el('div', { class: 'timeline-year-marker is-empty' }, [
        el('span', { 'aria-hidden': 'true', text: `${year}` }),
        el('span', { class: 'visually-hidden', text: `${year}, no Reading Lists` }),
      ]),
    ]);
  }

  function renderTimelineSections(box, sections, {
    idPrefix = 'timeline',
    showEmptyYears,
    sectionHead = true,
    sectionBlurb = true,
    sectionLevel = 'h2',
    yearLevel = 'h3',
    cardLevel = 'h4',
    undatedCardLevel = 'h3',
    cardOptions = {},
    checkpoints = null,
    badgeFor = null,
    familyEras = [],
  }) {
    const flow = el('div', { class: 'timeline-flow' });
    const erasAfter = new Map();
    const erasLeading = new Map();
    for (const era of Array.isArray(familyEras) ? familyEras : []) {
      const into = era.after === null ? erasLeading : erasAfter;
      const at = era.after === null ? era.year : era.after;
      if (!into.has(at)) into.set(at, []);
      into.get(at).push(era);
    }
    // A family era has nothing to add or open, and does not classify the readings beside it.
    const eraStop = (era) => el('div', {
      class: 'timeline-family-era',
      id: `${idPrefix}-family-era-${era.key}`,
    }, [
      el(cardLevel, { class: 'timeline-family-era-name', text: era.name }),
    ]);
    let previousYear = null;
    for (const section of sections) {
      const byYear = new Map();
      for (const story of section.stories) {
        const year = storyYear(story);
        if (year === null) continue;
        if (!byYear.has(year)) byYear.set(year, []);
        byYear.get(year).push(story);
      }
      const years = showEmptyYears && Number.isInteger(section.from) && Number.isInteger(section.to)
        ? Array.from({ length: section.to - section.from + 1 }, (_, offset) => section.from + offset)
        : [...byYear.keys()].sort((a, b) => a - b);
      if (showEmptyYears && Number.isInteger(section.from)
        && previousYear !== null && years[0] > previousYear + 1) {
        const gap = el('div', { class: 'timeline-year-list' });
        for (let year = previousYear + 1; year < years[0]; year += 1) gap.append(emptyTimelineYear(year));
        flow.append(gap);
      }
      const sectionId = `${idPrefix}-era-${section.key}`;
      const era = el(sectionHead ? 'section' : 'div', {
        class: 'timeline-era',
        ...(sectionHead ? { 'aria-labelledby': sectionId } : {}),
      });
      if (sectionHead) era.append(
        el('div', { class: 'timeline-era-node', 'aria-hidden': 'true' }),
        shelfSectionHead(section, {
          className: 'shelf-section timeline-era-head',
          level: sectionLevel,
          blurb: sectionBlurb,
          headingId: sectionId,
        }),
      );
      const yearList = el('div', { class: 'timeline-year-list' });
      for (const year of years) {
        const yearStories = byYear.get(year) ?? [];
        if (!yearStories.length) {
          yearList.append(emptyTimelineYear(year));
          continue;
        }
        const yearId = `${idPrefix}-year-${year}`;
        const grids = [el('div', { class: 'catalog-grid timeline-year-cards' })];
        let gridFilled = false;
        // A stop leading the year follows the period marker that opens it, if one does, so a section
        // heading stands directly over its own cards rather than above the period's name (#1594).
        let leading = erasLeading.get(year) ?? [];
        for (const story of yearStories) {
          // A period that starts inside a year closes the grid and opens a new one under its own
          // heading, because the grid's equal row heights would stretch a spanning heading to a card.
          const checkpoint = checkpoints?.get(story.key);
          if (checkpoint) {
            const marker = el(cardLevel, {
              id: `${idPrefix}-section-${checkpoint.key}`,
              class: 'timeline-checkpoint',
              tabindex: '-1',
              text: checkpoint.name,
            });
            if (!gridFilled) grids.pop();
            grids.push(marker, el('div', { class: 'catalog-grid timeline-year-cards' }));
          }
          for (const era of leading) grids[grids.length - 1].append(eraStop(era));
          leading = [];
          gridFilled = true;
          grids[grids.length - 1].append((story.placement ? placementCard : catalogCard)(story, {
            ...cardOptions,
            level: cardLevel,
            badge: badgeFor?.(story) ?? null,
          }));
          for (const era of erasAfter.get(story.key) ?? []) grids[grids.length - 1].append(eraStop(era));
        }
        yearList.append(el('section', {
          class: 'timeline-year-row',
          'aria-labelledby': yearId,
        }, [
          el('div', { class: 'timeline-year-marker' }, [
            el(yearLevel, { id: yearId, class: 'timeline-year-label', text: `${year}` }),
          ]),
          grids.length === 1 ? grids[0] : el('div', { class: 'timeline-year-body' }, grids),
        ]));
      }
      if (!years.length) {
        const grid = el('div', { class: 'catalog-grid timeline-year-cards' });
        for (const story of section.stories) {
          grid.append(catalogCard(story, {
            ...cardOptions,
            level: undatedCardLevel,
          }));
        }
        yearList.append(grid);
      }
      era.append(yearList);
      flow.append(era);
      if (Number.isInteger(section.from) && Number.isInteger(section.to)) {
        previousYear = years[years.length - 1];
      }
    }
    box.append(flow);
  }

  function setSetupGuideVisibility(surface, visible) {
    const id = surface === 'catalog' ? 'modern-timeline-feature' : `${surface}-setup-guide-feature`;
    const existing = elements.query(`#${id}`);
    if (existing) existing.hidden = !visible;
  }

  function ensureSetupGuideFeature(lists, surface, featuredCard, { hidden = false } = {}) {
    const featureId = surface === 'catalog'
      ? 'modern-timeline-feature'
      : `${surface}-setup-guide-feature`;
    const existing = elements.query(`#${featureId}`);
    const list = featuredCard(lists, surface);
    if (!list) {
      existing?.remove();
      return;
    }
    const story = { key: `list:${list.id}`, name: list.name, lists: [list] };
    const titleId = `${featureId}-h`;
    const grid = el('div', { class: 'catalog-grid setup-guide-grid' }, [
      catalogCard(story, {
        surface,
        report: `#${surface}-report`,
        level: 'h2',
        titleId,
      }),
    ]);
    // Owner decision, 2026-12-29: on the Modern Timeline the earlier stories are one closed
    // disclosure whose name already says they are optional, in place of an eyebrow, an intro
    // sentence and a second disclosure. A redraw keeps it open if the reader opened it, so Back
    // from the card's Preview still finds the card it left.
    if (surface === 'catalog') {
      const feature = el('section', {
        id: featureId,
        hidden,
        class: 'setup-guide-feature',
        'aria-labelledby': titleId,
        dataset: { featuredList: list.id },
      }, [
        el('details', {
          class: 'field-disclosure action-disclosure setup-guide-disclosure',
          open: existing?.querySelector('.setup-guide-disclosure')?.open === true,
        }, [
          el('summary', { text: 'Earlier stories (optional)' }),
          grid,
        ]),
      ]);
      if (existing) existing.replaceWith(feature);
      else elements.query(`#${surface}-results`).before(feature);
      return;
    }
    const intro = 'An optional guide to earlier stories. You can start this age directly.';
    const context = 'New to Marvel? Explore earlier stories for historical context on the characters and events ahead. Setup is optional; you can enter this age directly.';
    const feature = el('section', {
      id: featureId,
      hidden,
      class: 'setup-guide-feature',
      'aria-labelledby': titleId,
      dataset: { featuredList: list.id },
    }, [
      el('div', { class: 'setup-guide-context' }, [
        el('p', { class: 'eyebrow', text: 'Earlier stories (optional)' }),
        el('p', { text: intro }),
        el('details', { class: 'field-disclosure action-disclosure setup-guide-about' }, [
          el('summary', { text: 'About this starting point' }),
          el('p', { text: context }),
        ]),
      ]),
      grid,
    ]);
    if (existing) existing.replaceWith(feature);
    else elements.query(`#${surface}-results`).before(feature);
  }

  return {
    attributionLine,
    readingNote,
    criticCredit,
    catalogCard,
    catalogRow,
    chosenPath,
    ensureSetupGuideFeature,
    setSetupGuideVisibility,
    paintTimelinePosition,
    paintTimelineStops,
    placementCard,
    renderTimelineSections,
    resolver,
    issueUniverseLines,
    listUniverseLines,
    seriesUniverseLines,
    shelfSectionHead,
    universeRelationLine,
  };
}

export function sourceButton(el, list, createIcon = null) {
  const href = sourceLink(list);
  if (!href) return null;
  const site = sourceSiteName(href);
  if (site === 'Recap Page') return null;
  const label = `Visit ${site}`;
  return el('a', {
    class: 'btn btn-g list-source-link',
    href,
    target: '_blank',
    rel: 'noopener noreferrer',
    'aria-label': `${label}, source of ${list.name} (opens in your browser)`,
  }, visitContent(label, createIcon));
}

// Owner decision, 2026-12-29 ("visit_button=move"): the project's own website is linked once, from
// About this app, so a list with no outside website (a project selection, a reader's own list, a
// retired one) shows no Visit button. This replaces the 2026-11-16 rule that every Reading List
// screen carried one.
export function visitButton(el, list, createIcon = null) {
  return (list && sourceButton(el, list, createIcon)) || null;
}

// Owner decision on 2026-12-29: a character list links each character's own Marvel.com page, named
// for the character rather than the list, because a list's name read badly inside the button.
export function characterPageButtons(el, list, createIcon = null) {
  return characterPagesOf(list).map(({ name, url }) => {
    const label = `About ${name} on Marvel.com`;
    return el('a', {
      class: 'btn btn-g list-character-link',
      href: url,
      target: '_blank',
      rel: 'noopener noreferrer',
      'aria-label': `${label} (opens in your browser)`,
    }, visitContent(label, createIcon));
  });
}

// The plus is the sprite's, drawn before the label; the label alone names the button.
export function addContent(label, createIcon) {
  const glyph = createIcon?.('plus', 'gi catalog-add-glyph');
  return glyph ? [glyph, label] : label;
}

// The glyph marks the one button that leaves the app. It is decorative: the accessible name already
// says the link opens in your browser.
function visitContent(label, createIcon) {
  const glyph = createIcon?.('external', 'gi list-visit-glyph');
  return glyph ? [label, glyph] : label;
}

// Owner direction on 2026-11-16: readers see a site's everyday name, never a web address or a
// repository path. The fallback to the bare host exists only for a future source nobody has named
// yet, and the catalog test fails until that source is added here.
const SITE_NAMES = new Map([
  ['comicbookherald.com', 'Comic Book Herald'],
  ['comicbookreadingorders.com', 'Comic Book Reading Orders'],
  ['reddit.com', 'Reddit'],
  ['overdrive.com', 'OverDrive'],
  ['wikipedia.org', 'Wikipedia'],
  ['github.com', 'GitHub'],
]);

// A card whose only credit is this app's own repository said "Source: Recap Page" on dozens of
// cards at once and told the reader nothing, so compact cards leave it out, including the 155 that
// link an owner intake Issue (owner, 2026-12-12 23:08: "hide all "Source: Recap Page" credits.");
// the guide page still names it. Exported so the Android card proof expects exactly the cards that
// drop the line.
export function creditsOnlyOwnSite(list) {
  const href = sourceLink(list);
  const label = href ? sourceSiteName(href) : sourceLabel(list);
  if (label !== OWN_SITE || Array.isArray(list.sourceCredits) || picksLink(list)) return false;
  return !(href && typeof list.sourceOrigin === 'string'
    && list.sourceOrigin.includes('with owner-selected additions'));
}

function sourceSiteName(href) {
  const url = new URL(href);
  const host = url.hostname.replace(/^www\./, '');
  if (host === 'github.com'
    && url.pathname.split('/').slice(1, 3).join('/') === 'raymond-nassar/recap-page') return OWN_SITE;
  const site = SITE_NAMES.get(host) || SITE_NAMES.get(host.replace(/^[a-z]{2,3}\.(?=wikipedia\.org$)/, ''));
  return site || host;
}
