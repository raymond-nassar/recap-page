# Flow Specification: Hub-based Sidebar

**Historical navigation design record, not an independent current contract.** Preserve this
rationale without treating every detail as a new-work requirement. Use the
[historical-documents index](../HISTORICAL_DOCUMENTS.md), current contribution interface
contract, architecture and navigation tests.

## Goal

Keep the navigation pane short as Reading Lists, browse categories and ways to add grow. The rail
names stable destinations. Each hub owns the choices within it.

## Destinations

| Group | Rail item | Behavior |
|---|---|---|
| Brand | Home | Opens the category gateway and returning-reader surfaces; `#/browse` opens it at the categories |
| Reading | Continue reading | Appears only when an active Reading List exists |
| Reading | Library | Opens saved lists and library-wide views |
| Reading | Search | Opens the five ways to find and add comics |
| Explore | Home's sections | One row per Home section card, in a fixed order: Modern Timeline, Genres, Character spotlights, MCU Prep, Marvel Ages, Young readers, Universes, Creators |
| App | Backup & settings | Stays pinned at the bottom |
| App | About this app | Stays pinned at the bottom |

Saved Reading Lists never become additional rail rows. Continue reading shows only the active list's
name and progress. Home's sections are also listed under Explore in the sidebar and in More (owner,
2026-12-12, replacing the earlier rule that browse categories belong only on their hubs). Explore is
built from Home's category definitions and hides a section Home hides for having no Reading Lists.
Critic's Picks and Find a starting point stay Home shortcuts with no Explore row, and ways to add
comics still belong on Search.

## Parent Selection

- Home selects the brand with `aria-current="page"` and the same visible selected treatment
  as other destination links. Other routes clear it.
- A section page, or a page inside one (a single universe, a Marvel Ages period), selects its own
  Explore link with `aria-current="page"`, and Home carries no `aria-current`, so only one current
  page is ever announced. On a phone the bar's Home keeps its selected look there through an
  unannounced `data-parent-current` marker, because the sheet holding the Explore link is closed or
  modal. Wide screens draw only the Explore link as selected.
- Critic's Picks, Library links and Find a starting point have no Explore row and select Home.
- Search issues, Find a series, Browse a creator, Import a Reading List and Add by hand select Search.
- Everything read, Progress by series and Added by hand select Library.
- The active reading page selects Continue reading.

Direct child addresses remain valid. Selecting a hub changes the address to that hub, and Back
returns through the actual pages visited.

## Breadcrumbs

- Every routed page except Home has one breadcrumb trail above its heading. Home has none.
- Ancestors are real hash links. The current page is plain text and is never linked to itself.
- Library children stay under Library, categories stay under Home, whose crumb returns to the
  category cards, publishing periods stay under Marvel Ages, and the five ways to add stay under Search.
- A saved Reading List uses its validated name. An issue in a saved list stays under that list. An
  issue from a bundled Reading List stays under its canonical category shelf.
- Stale or unscoped issue context falls back to Home and the resolved issue title rather than
  inventing an origin.
- Preview and Ask are dialogs rather than routed pages, so neither has breadcrumbs.

## Collapse Behavior

- Desktop keeps two rails: expanded at 252px and compact at 48px.
- The compact desktop rail keeps labels in the accessibility tree and uses tooltips for visible names.
- `sidebar.collapsed` stores desktop intent only. It changes only on deliberate desktop toggle.
- Crossing below 1000px auto-compacts desktop presentation; crossing back restores the saved choice.
- At or below 880px, Home, Library and Search are stable icon/text bottom links beside More, each
  label one whole line; when one row would cut a label, as at 200% text, the bar takes two rows of two.
  More opens a modal sheet standing on the bar, over More, holding the rail's panel: Continue
  reading, Explore's sections, settings, About and status, in that order. On short phones and in
  landscape the sheet scrolls to reach settings. Destinations the bar already shows are hidden there rather
  than listed twice.
- Narrow mode starts closed regardless of saved desktop choice.
- Narrow open and closed state is ephemeral and is never written to storage.
- Returning to desktop transfers focus from a disappearing Library or Search bottom
  link to the rendered desktop link with the same destination. CSS may blur the old link before
  resize handling, so only that pending focus is retained; moving focus elsewhere cancels it.
  This changes neither the current page nor saved data, history or desktop preference.
- In narrow mode, the sheet holds the panel's nav plus API and queue status explanations.
- `Ctrl+\` toggles desktop expand and compact or narrow More with the same exact shortcut. On a
  narrow screen it waits while another dialog is open, so modal dialogs never stack.
- The sheet is modal and keeps focus inside it. Escape, its Close button, a tap outside it, More
  and the rest of the bar included, and Android Back close it, and focus returns to More, or to
  the field the shortcut was pressed in.
- Routed view changes close the sheet before layout work; passive rerenders do not.
- Downward scrolling hides the bottom bar after 16 accumulated pixels; upward scrolling reveals
  it after 16 pixels. The top 32 pixels, route changes and viewport changes reset visibility.
- Keyboard focus entering the bar reveals it and pins it while focus remains there. Navigation
  can always be reached without scrolling. Editing a field or a reduced visual viewport
  withdraws the bar until navigation itself receives focus, so it does not sit over the keyboard.
- The sheet stands on the bar and scrolls internally. Content and focus clearance use the
  measured bar height plus safe-area padding, including enlarged text. Other dialogs hide
  background mobile chrome; the More sheet leaves the bar in view under it, undimmed, so More's
  open state stays visible. Mobile visibility is ephemeral and changes no saved reading data.
  The spacing checker classifies only the authored bottom safe-area padding on `.rail-header`
  and the measured `main` bottom clearance with its 80px initial fallback. CSS owns the inset;
  the mobile navigation controller owns the measured height. Other consumers remain unclassified.

## Native Destinations

Every in-app destination uses the existing same-origin hash address. Left click and Enter retain
the app's selection and heading-focus behavior; modifier and middle clicks retain browser defaults.
Commands, toggles, downloads and separate synchronous reader launch remain actions. Page titles
identify the current view, validated Reading List or resolved issue and the app, including truthful
loading and unavailable titles. Added by hand rows open Issue details; membership links use actual
saved list IDs in saved order, including distinct lists with identical names. Missing membership
does not invent a destination or provider metadata.

## Accessibility Requirements

- The toggle carries `aria-expanded`, `aria-controls="sidebar-panel"`, on a narrow screen
  `aria-haspopup="dialog"`, and an accessible name. More open is filled where the current page
  is outlined, so the two states are not confused.
- The active rail item carries `aria-current="page"`.
- Every icon-only target keeps a text accessible name and a 44 by 44 pixel minimum target.
- Collapse announcements use the polite live region.
- Tooltips work from keyboard focus as well as pointer hover.
- Group dividers remain decorative CSS borders.
- The selected accent bar is paired with a surface and weight change.
- Closing a Reading-row disclosure with Escape keeps focus on that row's More actions button.
  Its control and outline are revealed below the current sticky reading filters when they overlap,
  using their measured bounds rather than a fixed filter height. Bottom-navigation clearance remains.
