# Data provenance and the licence boundary

The MIT licence covers this project's own work, not every data file in the repository.
This inventory records each file's source, copied fields, and stated permissions.
`sourceOrigin` records attribution; `sourceLicense` records a licence grant, not a description of
where the data came from.

**This is not legal advice or a legal conclusion.** Redistribution of the complete data tree remains
an open question. The repository was published on 2026-08-16 with that risk accepted, not resolved;
see [the publication runbook](PUBLICATION_RUNBOOK.md).

## Modern Marvel continuity intake

The modern Marvel continuity program keeps its intake flow at build time. It stores 86 Comic Book
Herald source links in [`scripts/data/cbh-modern-inventory.json`](../scripts/data/cbh-modern-inventory.json),
persists reviewed mappings and overlap reports under `scripts/data/`, and resolves issue references
without a browser runtime dependency. Its first four production batches publish forty normal catalog
orders containing 744 distinct issues. The inventory, mappings, reports, and preparation scripts do
not reach the browser; only the authored checklists and vendored order data do.

The second batch revisited early continuity gaps rather than jumping to the next pending inventory
position. Decimation, Realm of Kings, and World War Hulk stayed blocked on missing metadata or exact
issue overlap. Messiah War, Necrosha, and Second Coming replaced them without weakening the gates.
The third batch adds eight sections from one X-Men events page plus Doomwar and Spider-Island.
The fourth adds six event sections from two shared pages plus four dedicated event pages. It keeps
Minimum Carnage at the source's explicit six-issue line, Venomverse at its 11-issue core, Infinity
Countdown and Infinity Wars at the 46 explicit issue-by-issue rows, and Damnation at 15 issues.
`sourceSection` names the visible heading when several guides share an exact page URL, so source
identity is the page and section together without inventing a fragment or DOM id.
`sourceLicense` stays `null` for every published order, and the full attribution remains recorded
in `sourceOrigin` as `Compiled for this project from Comic Book Herald's guide`. Cards show the
linked website name, with owner-selected additions noted separately when applicable; Preview shows
the full attribution, the snapshot date and `sourceSection`, with the exact source URL unchanged. About credits
Comic Book Herald, Comic Book Reading Orders, and the upstream emreparker/marvel-comics repository.

## MCU Prep companion intake

The Comic Book Herald MCU Prep lane is build-time only, kept separate from the
modern continuity and Character Spotlight inventories because its fourteen sources are movie and
streaming companion picks rather than events or single-character guides. Its maintained inventory
records one canonical WordPress identity, current content and issue-bearing digests, explicit source
boundary, delivery state, overlap ids, and follow-up or blocker for every user-selected title.

The original six-guide publication contained 107 exact rows: 17 for Doctor Strange: Multiverse of Madness, 17 for Spider-Man:
No Way Home, 2 for Marvel Multiverse, 7 for Marvel What If?, 8 for Spider-Man: Far From Home, and
56 for WandaVision. The card type is `screen-companion` and the reading depth is `selected`; both
describe the project-authored product surface rather than a field copied from the source. Those six
used `timeline: null` because their selected issues span decades, and `beginner: false` so a small
subset does not become the featured starting point.
Marvel Multiverse has since been withdrawn from discovery, leaving five active choices and
105 rows from this original intake. Its archived two-issue payload and historical approvals remain
unchanged; see [the withdrawal record](#marvel-multiverse-withdrawal).

Collection-only recommendations, unnumbered picks, contextual issue mentions, and explicitly
declined recommendations remain named exclusions. The two Marvel Multiverse issues are centrally
approved candidate-subsets of both Claremont paths, and five Far From Home rows are centrally
approved as a partial overlap with the existing Spider-Man best-of path. Neither relationship is an
exact duplicate. No source commentary, branding, layout, movie imagery, or comic image bytes are
copied. [Owner-authored companions](#owner-authored-mcu-prep-companions) have a separate evidence lane.

Since #1066, MCU Prep lists appear and can be searched on the MCU Prep screen, not Genres.
Genres has replaced the Storylines screen. This supersedes the earlier delivery records below that
place a companion on the Storylines shelf.
The Doomsday & Secret Wars list keeps its manifest group with the Hickman readings, preserving
their shared Reading Path progress and preventing duplicate recommendations. The MCU Prep screen
still shows the companion as its own card.

The separate owner-authored Daredevil companion does not change that fourteen-source CBH
inventory or its original six published selections. Its owner credit, five supplied positions and
approved six-collection expansion are recorded under
[Owner-authored MCU Prep: Daredevil: Born Again](#owner-authored-mcu-prep-daredevil-born-again).

### Owner-selected Shang-Chi compilation

**Shang-Chi and the Legend of the Ten Rings** adds 37 distinct original comics in seven
owner-selected blocks. It uses the [owner's replacement excerpt](https://github.com/raymond-nassar/recap-page/issues/683#issuecomment-5971742989)
as the compilation input, not another source in the fourteen-record CBH inventory.
Its factual upstream is [Comic Book Herald's Shang-Chi guide](https://www.comicbookherald.com/shang-chi-master-of-kung-fu-reading-order/),
under **Latest Additions:**, verified on 2026-10-03. The owner omitted the intervening
Atlantis Attacks (2020) #1-5 recommendation, so this is neither the complete page nor the
whole section. The source roles and credit are recorded at
`scripts/data/mcu-prep-source-ledgers/mcu-prep-shang-chi-and-the-legend-of-the-ten-rings.json:6-24`.

The local checklist expands only the selected originals, corrects the Gene Luen Yang
credit and verifies the 2021 Legend one-shot, 2022 Ten Rings series and 2023 final one-shot.
The seven selections contain six collected editions. Legend is selected as a standalone
issue, with null collection metadata; a display boundary does not become a seventh edition.
Marvel's Voices: Identity (2021) #1 selects the Shang-Chi story only, while completion
remains per original issue, as recorded at
`scripts/data/mcu-prep-source-ledgers/mcu-prep-shang-chi-and-the-legend-of-the-ten-rings.json:578-583`.
The Sword Master collection's material-only qualification is also retained in its heading.
All 37 originals resolved without a metadata gap. Publication metadata is recorded at
`scripts/data/mcu-prep-source-ledgers/mcu-prep-shang-chi-and-the-legend-of-the-ten-rings.json:761-769`.

The [corrected central relationship decision](https://github.com/raymond-nassar/recap-page/issues/683#issuecomment-5972405708)
approves the 37-issue subset of the larger Shang-Chi guide and partial relationships with
Agents of Atlas, Iron Man and Silk. The frozen comparison covers all 203 earlier source
orders and 78 visible generated children, including the hidden partition parent. Shared
originals stay in the owner-selected companion. It keeps the existing MCU Prep gateway and
Storylines shelf, with no new classification, runtime dependency or saved-data format.
The gateway now contains fourteen separately named choices with 396 exact rows, including
the Secret Wars fast track. The historical inventory's six guides and 107 rows remain unchanged.

### Owner-authored Thunderbolts* companion

[MCU Prep: Thunderbolts*](https://github.com/raymond-nassar/recap-page/issues/682) is a separate
owner-authored outline, not a Comic Book Herald guide or a fifteenth entry in that inventory.
Its [source record](../scripts/data/mcu-prep-thunderbolts-source.json) preserves all five input
selections and their reconciliations across 35 ordered original-comic positions. The published
checklist contains 34 exactly resolved originals: nine from Thunderbolts Classic Vol. 1, five
from Black Widow: The Ties That Bind, thirteen from Winter Soldier Ultimate Collection, six
from Jim Zub's There Is No High Road and one Taskmaster (2020) #1 spotlight. Within collections,
the stated contents-list order is preserved; no physical table-of-contents order is asserted.

The owner approved the Winter Soldier edition boundary, Captain America (2004) #1-9 and #11-14,
without the House of M #10 tie-in or the rest of Brubaker's run. The owner also corrected the
Zub title from the unrelated Life Sentences one-shot. The selected Black Widow arc centers
on Natasha, and the Zub team is Bucky-led; neither is described as a literal film-roster match.
The delegated Taskmaster pick is one 32-page miniseries opener, not an invented Hawkeye
one-shot or a complete series. It is uncollected and is not counted as a fifth collected edition.
External pages verify bibliography and identities only,
not authorship of this companion. No external narrative or comic image bytes are retained.

Thunderbolts (1997) #-1 remains at expanded source position 6 with every failed lookup and
rejected relabeling under the assigned [gap bundle](https://github.com/raymond-nassar/recap-page/issues/687).
It has no guessed replacement, collection ID or imported placeholder. The card names the
omission, and the source ledger keeps it distinct from the 34 published comics. This is a
provider-identity gap, not a judgment about Marvel Unlimited availability. The
[publication-time complete-library relationship report](../scripts/data/mcu-prep-thunderbolts-overlaps.json)
compares 280 existing visible lists, including all 78 generated children, and the hidden
partition parent: six partial relationships and 275 without shared originals. Central
dispositions are required; exact duplicates and unapproved subsets have no publication path.
The existing MCU Prep gateways and Storylines shelf contain this companion without
adding a canonical shelf or classifying it as a Character Spotlight.

### Owner-authored Moon Knight selection

Moon Knight: MCU Prep is a separate owner-authored selection, not a selection from the full
Comic Book Herald guide. Its three first volumes expand into 17 original comics in the owner's
order: Warren Ellis's From the Dead, Moon Knight (2014) #1-6; Jeff Lemire's Lunatic,
Moon Knight (2016) #1-5; and Jed MacKay's The Midnight Mission, Moon Knight (2021) #1-6.
The owner approved the latter two subtitles because the supplied Resurrection War and Lockdown
titles did not establish the named creators' first volumes.

The [owner selection ledger](../scripts/data/owner-selections/mcu-prep-moon-knight.json)
retains all three supplied positions and rationales, the approved corrections, fetched
bibliography and retrieval dates, ordered expansion, and every provider lookup outcome.
Owner descriptions of origins, adaptation, tone and ongoing status are not asserted as facts.
The [frozen packet](../scripts/data/owner-packets/mcu-prep-moon-knight.json) and
[exact mapping](../scripts/data/owner-mappings/mcu-prep-moon-knight.json) bind this evidence
without changing the fourteen-source CBH intake or crediting CBH with the owner's selection.
All 17 detail lookups resolved on 2026-10-03; there are no provider gaps or failed lookups.
Cover URLs and factual metadata are retained, but comic image bytes and external narrative
prose are not.

The [publication-time source-order report](../scripts/data/cbh-overlaps/mcu-prep-moon-knight.json)
covers all 203 other source orders, including the noncatalog partition parent. The separate
[publication-time visible-library report](../scripts/data/owner-overlaps/mcu-prep-moon-knight-visible.json)
covers all 280 other visible Reading Lists, including generated children. Each finds only the
17-original candidate-subset of the complete Moon Knight guide.
[Explicit owner approval](https://github.com/raymond-nassar/recap-page/issues/685#issuecomment-5971795527)
keeps all shared originals and the broader guide unchanged, with the human authority bound
to both report digests. Later sibling additions are checked separately for shared originals
without rewriting either companion's approved publication-time reports. The card uses the
existing MCU Prep discovery surface with `screen-companion`, `selected`, `timeline: null`
and `beginner: false`, not Character Spotlight or a new canonical shelf.

## Character Spotlight partial-release intake

The Thanos Character Spotlight guide publishes 272 exact issue identities from a frozen source
boundary of 321 occurrences across 279 identities. Forty-two later source mentions remain explicit
in maintainer evidence without duplicating reader output. Seven source-required comics that the owner
verified are not on Marvel Unlimited remain at their original source positions as closed availability
exclusions, not placeholders or synthetic issues. Their separate future-availability work is assigned
in [Issue #235](https://github.com/raymond-nassar/recap-page/issues/235).

Twelve published identities are absent from the configured metadata provider. Their reviewed Marvel
issue IDs, titles, numbers, series identities, and exact issue links are pinned as facts; metadata the
provider does not return stays null or empty. Missing optional metadata therefore does not shorten a
reading guide or prevent an otherwise reviewed release.

The complete-library report compares the guide with all 137 other reading lists. Nine partial or
subset relationships are approved and the other 128 contain no shared issue. The guide is labeled
`partial` because the seven unavailable comics remain part of the source record but not the published
Marvel Unlimited checklist.

The Black Panther Character Spotlight follows the complete maintained source page from the
introductory Fantastic Four references through the latest additions. It preserves 424 explicit
issue occurrences across 367 identities: 363 exact provider-resolved comics and four open metadata
gaps. Fifty-seven repeated occurrences remain in the frozen source evidence while the checklist
publishes each canonical comic once. The four unresolved source positions remain visible in the
guide and have separate follow-up work in [Issue #281](https://github.com/raymond-nassar/recap-page/issues/281);
none is substituted or silently removed. Its complete-library review records eight partial
relationships and 139 no-overlap relationships.

Doctor Strange's complete guide retains the full visible page boundary: 932 source occurrences
across 76 issue-bearing blocks and nine top-level headings. It publishes 734 exact issue identities,
records 182 repeated source references once at their first occurrence, preserves 16
owner-authorized unavailable source exclusions, and has no open metadata gaps. The complete-library
report compares the guide with 138 eligible reading lists: three are existing-subset relationships,
23 are partial, and 112 have no shared issues. All 26 shared identities are source-required; the
unavailable positions remain maintained evidence rather than replacements or invented issue
identities.

The complete Inhumans guide preserves all 354 positions from its frozen source snapshot. It
publishes 255 exact official issue identities, records four later references against their first
canonical rows, and keeps 95 source exclusions with no unresolved placeholders. Thirty-eight former
gaps now have verified official identities. World War Hulk #6 is excluded because the main series
ends at #5, while three unavailable `.Inh` identities remain explicit exclusions instead of being
replaced by base-numbered issues. The complete-library report compares the guide with 138 eligible
reading lists: one is an existing-subset relationship, 12 are partial, and 125 have no shared issue.

The complete Punisher guide retains the visible source page through Latest Additions: 857 source
occurrences across eleven source groups. It publishes 480 exact provider-resolved comics, preserves 145
repeated source occurrences, 158 open metadata gaps, and 74 explicit non-issue exclusions. The 158
unresolved identities remain visible as placeholders, while 23 later source occurrences repeat an
earlier unresolved identity without producing a duplicate Reading List entry. Live review verified
all 480 exact IDs, series, and issue numbers, and corrected 76 current Marvel detail links. The
current-library report records ten partial relationships and 146 with no shared issues. Remaining
metadata gaps are assigned in [Issue #298](https://github.com/raymond-nassar/recap-page/issues/298);
none is substituted or silently removed.

The Daredevil Character Spotlight guide follows the full page because it has no separate qualifying
Best Comics or Essential Comics section. Its frozen source preserves 909 occurrences: 869 exact
issue identities, 34 repeated occurrences, and 6 owner-authorized source exclusions. A provider
recheck on 2026-08-30 identified the source's singular Daredevil/Spider-Man OGN reference as the
[Spider-Man/Daredevil (2002) #1](https://marvel.emreparker.com/v1/issues/18826) one-shot already
published at its first source occurrence. The owner then supplied the exact official page for
[Daredevil/Deadpool Annual (1997) #1](https://www.marvel.com/comics/issue/43192/daredevildeadpool_annual_1997_1)
and authorized final-list omission for source issues unavailable or nonexistent in Marvel
Unlimited. Marvel Holiday Special #2; Typhoid Fever: Daredevil #1; Marvel Team-Up #56; Daredevil and
the Punisher: Child's Play (OGN); Daredevil/Bullseye: The Target (OGN); and Defenders #11 remain at
their exact source positions in exclusion provenance. The published checklist has no unresolved
placeholders, and no unavailable issue is invented or substituted. The
[gap follow-up issue](https://github.com/raymond-nassar/recap-page/issues/287) records the decisions.

The complete-library report compares Daredevil with 153 reading lists. It records 19 approved
partial relationships, 1 approved existing-subset relationship, and 133 relationships with no
shared issue identities. The guide remains complete because its source boundary is the full page,
not because an unresolved identity is silently removed.

The Venom Character Spotlight follows the complete maintained page because it has no qualifying
Best Comics or Essential Comics subsection. Its frozen source evidence preserves 932 issue
occurrences across 646 identities: 610 exact provider-resolved comics, 33 exact official-link-only
comics with refused optional details, 286 intentional repeats, and three owner-authorized
A-Z-absent omissions. All 33 former gaps retain exact transition evidence and working official
Marvel issue links without invented optional metadata. Its complete-library review covers 173
other current orders, with 24 approved non-none relationships and 149 no-overlap relationships.

Magneto's published order preserves all 811 positions from its frozen source snapshot. Its 695
resolved rows and 47 deliberate repeat links were assembled only from retained provider-resolution
cache records. The 58 unresolved positions remain visible as placeholders with cached candidate and
rejection evidence, rather than guessed identities. One repeat points to an earlier unresolved gap,
so its provenance records that source position instead of inventing a canonical resolved row.
The separate [gap follow-up issue](https://github.com/raymond-nassar/recap-page/issues/306) records
future one-to-one identity research without changing a source position or selecting a guessed issue.
The complete-library report compares all 157 other guides and records 10 existing-subset, 38
partial, and 109 no-overlap relationships.

The complete Adam Warlock Character Spotlight follows the full issue-bearing source page from his
Fantastic Four origins through Thanos Annual #1. It preserves 253 source occurrences across 228
identities: 224 exact provider-resolved comics, four open metadata gaps, and 25 intentional repeats.
The unresolved positions remain visible in the guide and are tracked in
[Issue #400](https://github.com/raymond-nassar/recap-page/issues/400); none is invented, substituted,
or removed. Four Original Graphic Novel labels remain explicit exclusions because the source does
not enumerate an issue identity. The complete-library report covers all 173 prior reading lists and
records 20 approved partial relationships plus 153 with no shared issue. No exact or subset
relationship exists.

## Historical Comic Book Reading Orders intake

The historical event program is a separate build-time source family. Its maintained inventory records
the 58 entries that precede Maximum Security on the Comic Book Reading Orders Marvel event timeline.
Maximum Security and every later entry are excluded. Forty-six entries have dedicated event pages and
twelve use a visible label on the timeline page; page plus label is the source identity for those
twelve. The inventory also preserves universe scope: Marvel 2099 and MC2 are the only two entries the
source marks as alternate universes.

The first release publishes five dedicated pages containing 23 exact issue rows: Muir Island Saga,
Bloodties, Midnight Massacre, Child's Play, and Eighth Day. Each frozen packet binds the provider,
exact page, raw page SHA-256, issue order, exclusions, manifest proposal, chronology insertion, and
central source review. Mappings, complete-library and selected-peer reports, central approvals, and
authoring stay under `scripts/data/cbro-*`; none is labeled as Comic Book Herald evidence.

The first continuation release adds 32 exact issue rows across Reed Richards and Sue Storm's
Wedding, Kree-Skrull War, The Night Gwen Stacy Died, Avengers/Defenders War, and Thanos War. Three
entries bind a visible label on the maintained timeline page; the other two bind dedicated event
pages. The Kree-Skrull War report records the only non-none relationship, a centrally approved
nine-issue subset of Essential Avengers. The source inventory remains complete at 58 entries.

The second continuation release adds 35 exact issue rows across Original Clone Saga, Phoenix Saga,
Dark Phoenix Saga, Days of Future Past, and Contest of Champions. All five bind visible timeline
labels to the shared current timeline digest. Phoenix and Dark Phoenix are reviewed subsets of the
two Claremont guides. Days of Future Past is reviewed both as a subset of those guides and for its
one shared Marvel Multiverse issue. Each decision is limited to the named candidate, peer, exact
relationship, and shared issue IDs.

The third continuation release adds 48 exact issue rows across Marvel Super Heroes Secret Wars,
Kraven's Last Hunt, and Fall of the Mutants. Secret Wars binds a visible timeline label; the other
two bind dedicated event pages. Five named subset or partial relationships are centrally approved.
At that release, Wraith War, Secret Wars II, and Mutant Massacre remained blocked because exact ROM,
Micronauts, or Power Pack metadata was missing; none of those source rows was omitted or replaced.

The fourth continuation release adds 58 retained issue rows across Wraith War, Secret Wars II, and
Mutant Massacre. The frozen evidence conserves all 89 source rows and records 31 exact,
user-approved, guide-scoped exclusions for nonessential tie-ins that are not discoverable through
Marvel Unlimited. The omitted rows have no fabricated metadata and no availability state. All three
cards use non-complete depth, name the omission in the checklist, and link to the full source order.

The fifth continuation release adds 71 exact issue rows across The Evolutionary War, Inferno,
Atlantis Attacks, and Days of Future Present. All four complete-library and selected-peer reports
contain only `none` relationships. Days of Future Present includes exact issue 12360, clearing its
earlier metadata blocker. At that release, Acts of Vengeance was blocked on Web of Spider-Man #62
and #63. The later [supplemental checklist](#acts-of-vengeance) preserves all 70 source positions
and publishes the exact matches without rewriting the historical batch.

The sixth continuation release adds 46 exact issue rows across X-Tinction Agenda, Operation:
Galactic Storm, Dead Man's Hand, and Rise of the Midnight Sons. All 496 current-library and
selected-peer comparisons contain only `none` relationships. The Infinity Gauntlet remains wholly
blocked on Sleepwalker #6, and Infinity War remains wholly blocked on 14 exact missing issues.
Complete blocker records preserve all 51 and 52 source rows respectively; no missing row is replaced
or silently omitted.

The seventh continuation release adds 23 exact issue rows across X-Cutioner's Song, Mys-Tech Wars,
and Fatal Attractions. All 381 current-library and selected-peer comparisons contain only `none`
relationships. For Love Nor Money, Maximum Carnage, Infinity Crusade, and Blood and Thunder remain
wholly blocked on 6, 1, 11, and 1 exact missing rows. Complete blocker records preserve all 80 source
rows, including the rows that do resolve; none is replaced or silently omitted.

The eighth continuation release adds 45 exact issue rows across Time and Time Again, Phalanx Covenant,
Operation: Zero Tolerance, and Spider-Man: Identity Crisis. Its four reports contain 524
current-library and selected-peer comparisons. Phalanx Covenant is a centrally approved nine-issue
subset of the broader Phalanx guide; all 523 other relationships are `none`. Road to Vengeance:
Missing Link, Siege of Darkness, Age of Apocalypse, Over the Edge, Onslaught Saga, and Heroes Reborn
remain wholly blocked on 6, 1, 1, 3, 1, and 4 exact missing rows. Their blocker records preserve all
210 source rows. Marvel 2099 and Second Clone Saga remain deferred for separate review. That release
paused at MC2.

The ninth continuation release adds 14 exact issue rows across The Hunt for Xavier and Magneto War.
Their reports contain 266 current-library and selected-peer comparisons, all with no shared issue.
MC2 remains wholly blocked with 17 exact metadata gaps across its complete 224-row source order and
keeps its alternate-universe classification. Apocalypse: The Twelve remains wholly blocked with 4 exact
gaps across 49 source rows. Eighth Day's 4 rows were already shipped and were not published
again. Position 58 exhausts the maintained pre-Maximum Security sequence; at that point, Marvel 2099
and Second Clone Saga remained deferred for separate review.

The preserved historical record says Second Clone Saga is blocked with 20 exact metadata gaps across its complete 161-row source order.
Its blocker record still preserves every source occurrence and exact configured result. The later
owner-requested gap-tolerant delivery is recorded separately below.

Marvel 2099 publishes a selected alternate-universe guide from its complete 271-position source
order. The packet preserves 172 distinct exact issues, one later source occurrence of the same
2099 A.D. Apocalypse issue, and 98 owner-approved positions whose exact configured Marvel Unlimited
metadata could not be confirmed. The exclusions remain machine-checked in source order and are
settled through the owner's authorization in Issue #343 rather than guessed, substituted, or
silently removed. The complete-library
report records one partial relationship: Fantastic Four 2099 #1 also appears in the broader
Fantastic Four reading order.

Each catalog card uses `Compiled for this project from Comic Book Reading Orders`, links to the exact
event page, and keeps `sourceLicense` null. The source owner permitted credited and linked derived
orders except the Marvel Master Reading Order and Patreon-only orders. That permission covers the
source's own selection and arrangement, not Marvel material. The checklists retain factual issue
identities and order only; no source commentary, branding, images, or layout is copied.

The separate [Marvel Ages batch](../scripts/data/cbro-marvel-ages-batch.json) retains all 328 source
positions: 283 exact matches across eight lists and 45 gaps across the eleven requests. The
[Age of Apocalypse source ledger](../scripts/data/curated-source-ledgers/age-of-apocalypse.json)
keeps 57 of its 59 positions. At position 14, the source spells the title *Sinister Bloodlines*;
the comic database spells it *Sinster Bloodlines*. The owner accepted issue 18797 on December 14,
2026, using the retained December 3 issue detail and the same identity already published in the
Comic Book Herald order. Position 15's candidate is unconfirmed. Both remaining gaps are tracked
in [#1736](https://github.com/raymond-nassar/recap-page/issues/1736).

## What the MIT licence covers

[`LICENSE`](../LICENSE) covers work authored here: application code under `src/js/`, build and check
scripts under `scripts/`, tests, styles, and documents.

It does not grant rights to third-party issue metadata. A licence at the repository root does not
mean every file is covered.

For reading orders under [`src/data/orders/`](../src/data/orders), the selection, sequence, and
sections were assembled here, but the comics are Marvel's. Whether that arrangement is this
project's to license remains an open question below.

## The chain the metadata came down

Most bundled issue metadata follows this three-stage chain. Guide-specific independent factual
supplements are documented below rather than represented as responses from this provider.

1. **Marvel's own API**, which is where the records originate and which has since been shut
   down.
2. **[marvel.geoffrich.net](https://marvel.geoffrich.net)**, a site holding cached Marvel API
   data, which is where the upstream project says it collected from.
3. **[`emreparker/marvel-comics`](https://github.com/emreparker/marvel-comics)**, which built the
   cache into a searchable API at `https://marvel.emreparker.com/v1` and is what this repository
   fetched from.

The upstream project describes itself in its own README as an unofficial fan project providing
metadata and links only, and states that Marvel and all related trademarks are the property of
their respective owners. Retrieved 2026-08-11.

### What the upstream conveys, precisely

This matters because two reading orders here used to claim `MIT (emreparker/marvel-comics)` as
their licence, and that claim was wider than what is on offer.

- The repository has **no `LICENSE` file**. GitHub's licence detection returns `null` for it and
  the licence endpoint answers 404. Retrieved 2026-08-11.
- Its README carries an MIT badge and a `## License` heading whose body is the single word `MIT`.
  That states an intention; it does not convey the licence text, which MIT itself requires to
  travel with copies.
- Its `pyproject.toml` declares `license = "MIT"` for the Python distribution named
  `marvel-metadata`, and that distribution's own build configuration packages
  `src/marvel_metadata` and nothing else. The `data/` directory holding the reading orders this
  repository vendored is not part of it.

So the honest reading is that the upstream states MIT over its code. The two Markdown checklists
vendored from its `data/` directory sit outside the distribution that declaration scopes itself
to, and no licence text accompanies them. That is why `sourceLicense` is now `null` for those two
orders: **null means nobody granted anything for this file, not that the file is unencumbered.**

## Inventory

### Reading orders, pinned

There are 609 pinned reading-order payloads under
[`src/data/`](../src/data): 603 active visible catalog files, two active internal parents,
the retired No Way Home (18 originals) and withdrawn Marvel Multiverse (2 comics) payloads, and the
two earlier X-Men Silver Age to Claremont orders (274 and 404 comics), which no longer appear in
discovery but stay readable for saved lists and offline copies. The 605 active files hold
50,442 issue records covering 23,590 distinct tracked identities. The visible files hold 49,052 of those records;
the extra 1,390 come from the retained Marvel Knights to Planet X and Civil War to Secret Invasion
parents, whose children partition the same vectors. Records use these fields:
`issueId`, `title`,
`number`, `url`, `seriesId`, `seriesName`, `onSale`, `mu`, `digitalId`, `pageCount`, a `cover`
object of `path` and `ext`, and `creators` of `name` and `role`. Across the 605 active payloads, 43,108
records carry a cover URL and 40,628 carry creator credits. The retired No Way Home payload and both
earlier X-Men payloads remain byte-exact; no retired payload contributes to active discovery or this
active census.

`description` was the field to look at hardest and is now empty. The others are facts about a
publication: which issue, in which series, on what date. A description was Marvel's own prose
reproduced verbatim, 798 of them and 151,840 characters, all removed on 2026-08-15 under BL-130.
The key is `null` on every record, the vendoring script no longer writes it, and a test refuses it.
A further 41, 7,193 characters, were removed from the design mockups described below, which a
first pass missed because it looked only at the files the catalog names.

Of the visible records, 1,079 are unopenable placeholders for unresolved source positions and 317
non-placeholder records lack optional provider metadata. Sparse records include upstream refusals,
service-only viewer links and exact issue identities with absent optional fields but no recorded
refusal. Those 1,396 gap positions affect 52 catalog entries: twenty-seven carry placeholders,
thirty-four carry empty records, and nine carry both kinds.
One legacy item retains a placeholder flag alongside real identity and launch
metadata, so it belongs to neither gap category. Placeholder
IDs are computed here by [`scripts/vendor-orders.mjs`](../scripts/vendor-orders.mjs) from the order
and source identity and then negated, so none can be read as one of Marvel's. These records preserve
their exact source positions rather than guessing or silently shortening a guide.
The Infinity trilogy adds 17 unresolved source positions tracked in
[#586](https://github.com/raymond-nassar/recap-page/issues/586) and 11 known original issue IDs
whose detail requests returned 404, tracked separately in
[#591](https://github.com/raymond-nassar/recap-page/issues/591). The latter retain their issue
links and are not counted as new unresolved source identities. The eleven IDs also occur in
other bundled orders with metadata. An imported library's refusal flags follow the existing
issue-merge behavior, not a guide-specific exception.
The Kamala Khan guide retains five unresolved original-edition positions under
[#598](https://github.com/raymond-nassar/recap-page/issues/598); its other 187 originals
have exact issue identities.
The Ultimate Spider-Man guide retains one unresolved 2002 special at source position 44 under
[#601](https://github.com/raymond-nassar/recap-page/issues/601). Owner correction
[#1296](https://github.com/raymond-nassar/recap-page/issues/1296) removes its 36-comic new-universe
tail, including the eight later originals whose optional details were refused. Those identities
remain in both New Ultimate Universe guides. The current guide has 316 positions: 315 exact
identities and the original special's gap; all 47 post-Secret-Wars Miles Morales comics and
the earlier Earth-1610 crossovers stay. This is an owner-directed difference from
[Comic Book Herald's guide](https://www.comicbookherald.com/ultimate-spider-man-reading-order/),
not a claim that the source omitted those comics.
The [owner selection](../scripts/data/ultimate-spider-man-selection.json) records every excluded
issue ID and original position. Its three enabled blocks omit Ultimate Spider-Man (2024) #1-18
and Free Comic Book Day 2025, Incursion #1-5, then Ultimate Spider-Man #19-24, Ultimate Endgame
#1-5 and Ultimate Universe: Finale #1. Incursion is separately switchable: set only that block's
`enabled` field to `false` and rerun `node scripts/correct-ultimate-spider-man.mjs` to restore
the five at their original relative positions. Counts and historical replay derive from that choice.
The [pinned Marvel Database revision for Incursion #1](https://marvel.fandom.com/wiki/Ultimate_Spider-Man:_Incursion_Vol_1_1?oldid=10741548),
retrieved 2026-11-14, identifies Miles as the featured character and Billie Morales and
Earth-6160 Peter Parker as supporting characters. It follows Miles but involves that Peter;
the owner's all-36 removal includes this crossover.
The correction producer selects retained metadata exactly from the pinned prior payload, authors
the checklist through the source producer and rebuilds the catalog through the vendor without
refetching metadata. The frozen source packet and relationship approvals remain unchanged.
Normal future vendoring reads the corrected checklist. Existing saved copies are not rewritten:
they retain their 352 comics and progress. Preview shows 316 comics and opens the saved copy;
because no current comic is missing from that original saved copy, this deletion-only change
offers neither a missing-comic notice nor an updated-copy action.
The [Namor guide](https://www.comicbookherald.com/namor-sub-mariner-reading-order/)
was checked on 2026-09-29 from its Golden Age selections through the late Black Panther
#14 addition. Its 88 factual blocks select 705 occurrences across 700 original identities:
692 exact issue IDs, eight unresolved original positions tracked in
[#622](https://github.com/raymond-nassar/recap-page/issues/622), and five later mentions
that point back to earlier originals. The checklist keeps all 700 canonical positions,
including eight visible, unlinked placeholders. The resolved West Coast Avengers Annual
(1986) #1 has official issue ID 56327, despite refused optional provider details. Captain
America #25 in the optional Secret Empire collection remains an open volume question,
not an inferred Steve Rogers issue. The original 1989 Atlantis Attacks selections and
the 2020 miniseries remain separate. No source narrative or image bytes are committed.
The reviewed 197-peer library snapshot yielded 54 partial overlaps and 143 without
shared originals. Independent review of the current 201-peer report approved one new
partial overlap with Shang-Chi's five Atlantis Attacks (2020) issues and three new orders
without shared originals, for 55 partial and 146 without shared originals in all.
Source-required shared comics are not removed.
The Age of Apocalypse and Apocalypse guide follows both separately numbered routes on the
current Comic Book Herald page and retains its older-edition order as factual provenance.
Its 275 selected occurrences first became 262 distinct checklist entries after 13 backward
references: 246 exact issue identities and 16 visible, unresolved original-identity questions.
The Ashcan edition was kept as an exact-edition question rather than an assumed alias of another
comic, and six later numbered X-Men of Apocalypse positions were kept as visible questions rather
than being replaced with other issues. The
[published corrections of December 2026](#published-corrections-of-december-2026) record how
those questions were later settled. The five assigned question bundles are
[#630](https://github.com/raymond-nassar/recap-page/issues/630) through
[#634](https://github.com/raymond-nassar/recap-page/issues/634). An unresolved original
identity is not a claim about publication, provider-wide absence or reading availability.
The [Iron Fist guide](https://www.comicbookherald.com/iron-fist-reading-order/) retains
435 printed reading references and selects 430 ordered occurrences. Sixteen are
backward references, initially leaving 414 canonical positions: 376 exact issue IDs and 38
visible original-identity gaps tracked in
[#649](https://github.com/raymond-nassar/recap-page/issues/649) through
[#656](https://github.com/raymond-nassar/recap-page/issues/656). Heroes for Hire (1997)
#9 retains its positive issue ID 59301 despite a refused optional detail request.
Marvel Premiere (1972) #15 supplies the cover URL; no cover bytes are stored.
Independent review of all 202 earlier orders approved 28 partial relationships, one
existing-subset relationship and 173 without shared originals. The source-noted Namor
#19-34 continuation and Marvel Fanfare (1996) #6 story-material qualification are
visible without promoting an unnumbered external guide to a whole reading run.

Cover art is referenced and never copied. `cover.path` is a URL on Marvel's image host, and the app
renders it from there without hosting, proxying, or writing image bytes to localStorage, IndexedDB,
or the Cache API. The browser may manage its ordinary web cache for that direct request. Keeping
image bytes out of application-controlled storage is a standing constraint rather than an
incidental property of the schema.

| Origin | Source orders | What was compiled here |
|---|---|---|
| Assembled from Marvel series metadata (publication order) | 8 | The selection of series, and the rule that branded series are in and unbranded crossover chapters are out. Generated by [`scripts/build-event-order.mjs`](../scripts/build-event-order.mjs), so the derivation is a script anyone can read and re-run |
| Compiled for this project | 10 | The whole sequence, by hand. This includes the noncatalog Marvel Knights to Planet X partition parent and the separately attributed Thunderbolts*, Eternals, Deadpool & Wolverine and Fantastic Four: First Steps owner selections. The retired No Way Home checklist remains archived but is not an active source order. See the trail at the top of each file in [`src/data/orders/`](../src/data/orders) |
| Compiled for this project from Comic Book Herald's guide | 150 | The guide's issue selection and sequence, re-expressed as local checklists. Every visible card links to the exact guide followed |
| Compiled for this project from the owner's selected Comic Book Herald excerpt | 1 | The owner's seven-block Shang-Chi selection, expanded to original issues. The card links to the verified CBH page and section; the authored source and factual ledger retain the exact owner input |
| Compiled for this project from Comic Book Reading Orders | 41 | Factual issue identities and order from exact event pages or visible timeline sections. Every card links to the source followed |
| Issue set vendored from `emreparker/marvel-comics`; Avengers and New Avengers order from Comic Book Herald's guide | 1 | The guide's interleaving of the 85 Avengers, New Avengers and Infinity rows, re-expressed with the rest of the upstream curator's sequence as a local checklist. See [the Hickman saga record](#complete-hickman-saga-reading-order) |
| Selected by the owner for MCU Prep; expanded into original issues for this project | 1 | Three owner-selected Moon Knight first volumes, expanded into verified original comics. The card links to the owner intake, and the selection ledger retains the approved title corrections |
| Selected by raymond-nassar for MCU Prep | 7 | The Daredevil selections expand into six collection groups; Brand New Day retains three first trades and an explicit missing-original ledger; She-Hulk keeps one Savage origin and two six-issue first trades; Ms. Marvel keeps three six-original collection groups; Brave New World keeps three first volumes in seven/six/six originals; Guardians keeps four selections in eleven/six/six/five originals; Agatha retains one introduction, six Orlando originals and five explicit House of Harkness gaps |

The 217 active source orders generate 294 visible Reading Lists. Marvel Knights to Planet X is the only
partition: its 99 quoted source positions and 487 metadata-complete issues remain in one hidden
parent, while a checked ledger generates 78 ungrouped child payloads. Their separate 78-stop path
preserves owner order when timeline years move backward, and their overlap matrix is regenerated
against the current visible catalog rather than copied into historical reports. Its current
report records 88 overlapping child-and-peer pairs across 27 visible peers, including the
four-issue Professor X, three-issue Iron Fist, nine-issue Daredevil, seven-issue Fantastic Four and six-issue Brand New Day and Hulk companion relationships,
while preserving all earlier pairs.

### Secret Wars fast track and MCU Prep

The [Secret Wars Fast Track Trade Reading Order](https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/secret-wars-reading-order/#secretwars0)
was checked on 2026-10-03 and rebuilt from the owner's exact ten-section selection. Its factual
[local checklist](../src/data/orders/secret-wars-fast-track-trades.md) retains 69 original issue
identities without adding the rest of Hickman's Avengers run or optional Avengers World issues.
The MCU Prep list, **Avengers: Doomsday & Avengers: Secret Wars**, uses that same checklist and
identical issue and trade-section vectors. It has its own catalog and saved-list identity, while
read flags remain shared by original issue ID.

| Trade-based section | Original issues selected |
|---|---|
| Original Secret Wars | Secret Wars (1984) #1-12 |
| New Avengers Volume 1: Everything Dies | New Avengers (2013) #1-3 only, not the complete #1-6 collection |
| Time Runs Out Volume 1 | Avengers (2012) #35-37 and New Avengers (2013) #24-25 |
| Time Runs Out Volume 2 | Avengers #38-39 and New Avengers #26-28 |
| Ultimate Enemy, Mystery and Doom | Four issues of each original 2010 miniseries |
| Ultimate Comics Ultimates Volume 1 | Ultimate Comics Ultimates (2011) #1-6 |
| Ultimate Comics Ultimates Volume 2 | Ultimate Comics Ultimates #7-12 |
| Time Runs Out Volume 3 | Avengers #40-42 and New Avengers #29-30 |
| Time Runs Out Volume 4 | Avengers #43-44 and New Avengers #31-33 |
| Secret Wars (2015) | Free Comic Book Day 2015 Secret Wars #0 and Secret Wars #1-9 |

Within each Time Runs Out volume, Avengers and New Avengers follow the
[primary guide's issue-by-issue interleaving](https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/secret-wars-reading-order/#secretwars6).
The four volume boundaries were independently checked against
[Reading Orders' collection records](https://www.readingorders.com/reading-orders/time-runs-out/collected-editions);
the [metadata mirror's Volume 3 record](https://marvel.emreparker.com/v1/issues/52271) also confirms
Avengers #40-42 and New Avengers #29-30. The Ultimates boundaries are corroborated by the
[collected-edition bibliography](https://www.goodreads.com/series/100872-ultimate-comics-the-ultimates-collected-editions)
and its [Volume 2 entry](https://www.goodreads.com/en/book/show/13528706-ultimate-comics).

Two source discrepancies are explicit rather than silently inherited. The fast-track prose puts
Avengers #41 in volume 2, but it belongs to volume 3. The supplied trade sequence places the Ultimate
detour after volume 2 and before volume 3, so it remains before #41. The fast-track endpoint still
says #8, while the updated Secret Wars collection entry and the owner specify #9. Both published
copies include the finale.

The zero issue is the exact original
[Free Comic Book Day 2015 record 52986](https://marvel.emreparker.com/v1/issues/52986), under provider
series 19821. Its unusual provider title is not replaced with a guessed issue from the 2015 main
series. The Ultimate primer originals are IDs 30206-30209, 30210-30213 and 30214-30217, verified
against series 9196, 9957 and 9958 respectively. No source position is unresolved, and no source
narrative or comic image bytes are committed.

The stable fast-track catalog ID is retained, but its former 89-issue template is not written over
any saved library copy. The complete saga is renamed without changing its 219 originals. Previously
saved names, issue vectors, section maps and notes remain the reader's own snapshots.

### Complete Hickman saga reading order

The Complete Hickman Saga to Secret Wars keeps the 219-issue set it was vendored with from
[`emreparker/marvel-comics`](https://github.com/emreparker/marvel-comics/blob/main/data/hickman_full.md),
now held as a [local checklist](../src/data/orders/hickman-full.md). A reader asked for Avengers and
New Avengers in their intended reading order, because the upstream list read every Avengers issue
before any New Avengers issue. The 85 rows holding Avengers (2012) #1-44, #34.1 and #34.2, New
Avengers (2013) #1-33 and Infinity (2013) #1-6 now follow the "Jonathan Hickman's Avengers
Reading Order" list in section VI of
[Comic Book Herald's Secret Wars reading order](https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/secret-wars-reading-order/#secretwars6),
retrieved 2026-11-16 when the page read "Last Updated: 7/27/26". Of those 85 positions, 84 hold a
different issue than before. The other 134 rows keep their upstream positions, and no issue is
added or removed.

Three differences from the guide are deliberate:

- New Avengers #13 is not in that section.
  [Guide Part 18](https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/guide-part-18-infinity/),
  retrieved 2026-11-16, lists it in the Inhumanity reading order after Infinity, so it follows
  Infinity #6 and New Avengers #12 here and comes before Avengers #24.
- The section's New Avengers Annual #1 and Original Sin #1-8, and its optional Captain America
  #21-22, AXIS and Avengers World #17-21 detours, are not added, because the request was for an
  order rather than more issues. The guide reads Avengers #29-34 inside its Original Sin order,
  after Avengers #28 and before New Avengers #16; they keep that place here, read consecutively.
- The guide reads Ultimate Comics Ultimates before Avengers #41. The upstream Ultimate block, at
  positions 99-124 before the Avengers block, stays where it was, which is outside the request.

Readers who saved the earlier order are offered the new one through the reading-order revision
registry in [`src/js/lib/readingOrderRevisions.js`](../src/js/lib/readingOrderRevisions.js). It
records the earlier 219-issue sequence, so only a saved copy still matching it is offered the
update, and a copy the reader has edited is left alone. Read marks and notes are kept by comic
identity, so accepting the update keeps all reading progress.

### Series and creator indexes

[`src/data/series-index.json`](../src/data/series-index.json) holds 6,990 series and
[`src/data/creators-index.json`](../src/data/creators-index.json) holds 4,341 creators, each as a
positional array of `id`, `name` and `issueCount`. These are the upstream API's full listings,
committed so the catalog audit can work from bytes in the repository rather than several thousand
live requests. Names of series and of creators are facts about publications and about people; the
selection here is not editorial, because it is simply all of them.

### Rated-comics guide index

[`src/data/rated-guide-index.json`](../src/data/rated-guide-index.json) is derived, not collected.
`npm run vendor` builds it from the catalog already in this repository: each guide's `id`, `name`
and editorial `characters` labels, and the `issueId` of every item in that guide's payload. It holds
496 guides and 21,951 issue IDs. No new source, metadata field or artwork enters with it, and its
character labels say which guide an issue belongs to, not who appears in the issue.

### Order checklists

The 390 Markdown files retained in [`src/data/orders/`](../src/data/orders) contain 386 active
local source files and four retired checklists: No Way Home, Marvel Multiverse and the two
earlier X-Men orders. Every active source order now has a local checklist. The fast-track
checklist serves two independent Reading Lists, so local-file and source-order counts differ.
The active local sources include publication-order metadata, reviewed Comic Book Herald and
Comic Book Reading Orders selections, and owner-authored compilations.
Every file carries its own derivation trail. Cards credit the source followed and link to its
exact page or section; an owner compilation does not acquire a third-party source's identity.

### Design mockups

[`docs/archive/mockups/`](archive/mockups) holds five design directions, an HTML contact sheet and
one data file, [`docs/archive/mockups/mock-data.js`](archive/mockups/mock-data.js), whose first line describes it
as generated from one of the reading orders. It is the only vendored Marvel data in the repository
outside `src/data/`, and until 2026-08-15 it was the only one this document did not name. It holds
41 issue records with the same copied fields as an order, and it carried 41 descriptions, 7,193
characters, every one of them byte-identical to a description that was shipped under `src/data/`.
Those are now `null`. Four of the five mockups already rendered a fallback when the field was
absent and the fifth never showed a synopsis at all, so nulling changes nothing any of them draws
and they paint the way the app itself now does.

This subsection exists because a boundary defined by a list is a boundary somebody has to keep
complete. The first pass at BL-130 read the catalog, so it saw fourteen files and stopped, and the
test written to guard the removal inherited exactly the same blind spot. Both now walk the tree.

### Everything else

Source, scripts, tests, styles, and documents are authored here and covered by MIT. The mockup data
above is listed separately because it is third-party material outside the usual data directory.

## What each field means now

| Field | Holds |
|---|---|
| `sourceOrigin` | Prose. Where the order came from and who compiled it. Always present. This is what the catalog shows a reader, because it is the credit that is owed |
| `sourceLicense` | An SPDX expression, or `null`. Only a licence actually conveyed with the vendored order. No active payload currently declares a source-order licence |
| `sourcePage` | A link a reader can follow to the upstream, when there is one |
| `sourceSection` | A visible heading that distinguishes several guides on one exact page. Absent for an ordinary whole-page source |
| `picksSource` | Optional. The https page of a second site that supplied some of the comics, credited and linked on the card after the main source. Must differ from the main source page. Absent on every list built from one source |
| `recommendedBy` | Optional. The best-of pages that picked this list's story, each as `site`, `title` and https `url` only; none of a page's write-up is stored. Written by the vendor run from `scripts/data/critic-picks.json`, which also records the day each page was read and fails the run on an unknown list, a page no list names, or a page without an https address. Shown as a Critic's pick label on the card, a Critic's picks filter in the catalog, and a linked credit line on the list page. Absent on every list no page picked |
| `characterPages` | Optional. One to three Marvel.com pages that introduce the list's characters, each as a `name` and a `url` under `https://www.marvel.com/characters/` or `https://www.marvel.com/teams-and-groups/` only. Written by the vendor run from `scripts/data/character-pages.json`, which fails the run on an unknown list or any other address. The addresses come from web search results and are never fetched (constraint 2). Shown after the Visit button as one "About (name) on Marvel.com" link per page. Left out of every library digest, because it moves no comic. Absent on every list without a page |
| `spotlightKind` | An editorial classification required only for character runs. `best-of` and `complete-guide` make distinct, reviewable claims about a guide's scope; `other` records that neither claim is accurate. It is authored here and is never copied or inferred from an upstream field |
| `audience` | Optional and closed. `young-readers` marks a list its sources recommend for younger readers, so a Home category can gather those lists across shelves. Authored here, never inferred, and absent on every other list |
| `storyTypes` | Optional and closed, at most three. The kinds of story a list tells, such as espionage or space opera, so a reader can find lists by the kind of story they want. A judgment this project makes, informed by the guide the list already credits and by general references; no text is copied from any of them, and no tag is inferred from a field |
| `tones` | Optional and closed, at most two. How a list reads, such as epic or street level. Authored on the same terms as `storyTypes`, and absent where no tone stands out |
| `writers` | Catalog only, at most three. The writers credited on at least a quarter of a list's issues, most credited first, so a finished list can suggest others by the same writer. Derived when the catalog is built from the writer credits already in the list's own bundled issues; never authored, and absent where no writer reaches that share |
| `contains` | Catalog only. The other bundled lists whose every issue is also in this list, so finishing this list never suggests one the reader has just read inside it. Derived when the catalog is built from the issue ids already in the bundled orders; never authored, and absent where a list wholly contains no other |
The validator in [`src/js/lib/curated.js`](../src/js/lib/curated.js) requires an SPDX expression
instead of descriptive prose. It validates the format, not a hand-maintained list of licence names.

The catalog reader makes two owner-approved spelling corrections to provider credits:
`Mike O'sullivan` is displayed as `Mike O'Sullivan`, and `Jed Mackay` as `Jed MacKay`. This changes the writer name used by the
Creators filters and cards, not the bundled catalog, individual comic credits, issue identities
or reading order.

The current Character Spotlight shelf has 71 readings across 70 stories. Eight readings are
explicit Best of selections, 38 are complete guides, and twenty-five are `other`. The two X-Men
readings share one story and one classification, so the `other` group has twenty-four stories. The
Doom primer and Essential Avengers remain under All rather than acquiring a claim their source
boundaries do not support. The fifteen [young readers' lists](#young-readers-reading-lists) have
their own screen, Young readers.

The Kamala Khan guide preserves 196 source occurrences as 192 original identities, with four
later references attached to their earlier comics. Its 187 exact issue lookups and five
unresolved print-original editions stay in source order. The latter are visible gaps tracked
in Issue 598, not inferred replacements or claims about Marvel Unlimited availability.

Groot's Complete guide preserves all 76 issues in its reviewed source order. Its 41 shared issues
with Rocket Raccoon and 25 with Star-Lord are partial relationships between separately sourced
guides, not permission to merge a card or shorten a sequence.

The Deadpool Best of guide preserves thirteen source recommendation groups through 56 source
occurrences: 38 distinct issues publish exactly, sixteen later source references remain attached to
their first canonical issue, and two Deadpool MAX identities remain explicit metadata gaps. The guide
stops before the source page's exhaustive chronology. The two gaps are tracked in Issue 275 rather
than being guessed or dropped.

The original Amazing Spider-Man complete guide was compiled by hand, like the Best of Spider-Man
reading it shares a story with, rather than carried through the frozen-packet pipeline used by the
other mapped complete guides. Its settled source contained 2,041 checklist entries: 2,034 exact
Marvel issues and seven explicit
plain-text placeholders. Its former 103-row gap ledger resolves 88 source rows to 90 atomic
identities, records three repeats and five source-semantic exclusions outside the reading sequence,
and retains six provider-unavailability rows plus the original 1989 Parallel Lives identity without
invented ids, nonexistence claims, adjacent or base-number substitutions, or a later-edition
replacement. At settlement it overlapped 32 other catalog entries, the largest being 209 shared issues with the
Best of Spider-Man reading and 16 each with the Hickman Fantastic Four, No Way Home, and
Spider-Verse orders.

The owner later selected Spectacular Spider-Man (1976) #1-89 and Marvel Team-Up (1972) #1-14,
which were not part of Comic Book Herald's source. The
[supplement ledger](../scripts/data/owner-selections/amazing-spider-man-early-supplement.json)
retains all 103 supplied issue URLs and identities, the metadata evidence and the independent
publication-index references. The additions follow publication months beside the existing Amazing
Spider-Man issues, with Amazing first in a shared month. Spectacular #80-89 precede Amazing #252
because the original guide skips Amazing #242-251. The existing guide's relative order is unchanged,
and it now contains all eight Far From Home companion issues. This is not exact story chronology.

The 103 identities and publication months were checked against the configured metadata provider
and SpiderFan's yearly publication indexes on 2026-11-06 UTC. Sixty-seven issue details came from
provider responses and 36 reused pinned metadata; Spectacular #42 was refreshed because its older
snapshot lacked a reader ID. All 103 retained records have reader IDs, which do not by themselves
prove subscription access. The expanded guide contains 2,144 entries and keeps the seven original
placeholders. An already saved Reading List retains its existing membership and history. Preview
identifies missing comics and offers a separate updated copy, keeping the original in place. The
new copy retains existing shared comic details, read progress, comic notes, ratings and availability
choices but does not inherit the original's custom order, list note, deferred comics, customized
editions, completion date or enjoyment choice. Its list and comics are saved together, so a refused
save cannot leave an empty copy behind.

Some source guides name one comic in more than one collected range. The frozen packet preserves that
fact without turning it into a second reading step. Its canonical rows contain each distinct comic
once at the first source occurrence. A separate repeated-reference ledger records every later source
position, the earlier canonical row, and both the raw and normalized issue identity. Packet and
mapping digests bind the ledger, and approval independently reconstructs the mapping positions and
source count.

Groot now records 84 source occurrences and 76 distinct issues. The later Annihilators #1-4 and
Annihilators: Earthfall #1-4 blocks remain explicit evidence rather than exclusions, while the
published checklist still contains 76 unique comics. Sources with no repeated whole issue omit the
optional ledger and keep their existing evidence shape.

Iron Man preserves 815 source occurrences across 813 source identities. Two later Tony Stark:
Iron Man #15-16 references repeat earlier canonical identities, and the never-published Viva Las
Vegas #3-4 identities remain explicit source corrections, so the published guide contains 811
canonical issues. Its settled metadata ledger records the nine historical failed lookups separately
from all thirteen owner-supplied identities. Crimson Dynamo #5-6 ids 309 and 293 are verified
provenance outside the accepted source boundary and are not added to the guide.

Wolverine preserves all 1,328 frozen source occurrences as 516 exact rows, 19 later occurrences of
an earlier exact identity, 37 explicit exclusions, and 756 provider-unavailable source identities
that remain visible provenance. The 60-row owner settlement records 15 exact identities, 3
source-level repeats, 27 availability-only rows, 10 source-semantic rows, and 5 later-source rows
outside the frozen boundary. The availability result does not authorize a substitute: only the two
named Avengers vs. X-Men: Infinite issues are omitted by owner policy, and all other unavailable
in-boundary identities remain visible. Retained placeholders continue to use their original
title-derived identifiers, so deleting and importing the guide again does not disconnect progress,
notes, or availability overrides.

The [series-volume correction ledger](../scripts/data/cbh-source-ledgers/wolverine-reading-order-series-correction.json)
records the prior publication and all 95 corrected source positions, including 65 distinct issues
previously collapsed into repeats or exclusions. The earlier settlement counts remain historical.
Existing saved lists are not updated automatically. A reader can choose to update one while
retaining its saved comics and their progress. Newly added lists use the correction.
App title repairs use the separate [title repair ledger](../scripts/data/wolverine-title-repairs.json)
for #1256, and gaps remain in #1257. The downloadable checklist shows the same 25 repaired titles
(#1264). Because a placeholder's identity is a hash of the title it was first published with, each
of those 25 lines carries a `mrt:legacy-identity-key` annotation naming that original title, and
vendoring accepts the annotation only for a pair the ledger registers. Regenerating the guide from
the checklist therefore keeps those 25 published identities, so readers' marks, notes and
availability overrides stay attached, and a reader who imports the downloaded file sees the
repaired titles without the annotation.

Star-Lord's Complete guide preserves all 99 issues in displayed source order. Its 25 shared issues
with each of Rocket Raccoon and Groot, 7 with War of Kings, and 1 with Infinity Countdown and
Infinity Wars remain in every distinct guide. The linked Annihilation: Conquest Starlord miniseries
is excluded because the source gives it no issue-bearing range; product links are not inferred into
the checklist.

## Where the chain stops, and why no other chain replaces it

The first hand in that chain closed. Marvel's developer portal was retired on 2025-10-29, per the
deprecation notice carried by [`fakeheal/marvel-sdk`](https://github.com/fakeheal/marvel-sdk),
retrieved 2026-08-12, and the cache the other two are built on stops on exactly that date. Walking
every 2025 record in the vendored mirror gives a maximum on-sale date of 2025-10-29, a query for
2026 returns nothing at all, and the monthly totals for July to October 2025 run 85, 78, 76 and 83,
so a full month of output is followed immediately by silence. That is not a mirror lagging behind a
live source. It is a source that stopped, and waiting does not change it.

Measured on 2026-08-12, 63 of the 4,299 curated items then present across 102 orders held a record
carrying nothing beyond the issue's id, title, number and marvel.com link, with every other field of
the thirteen listed above null or empty. All 63 were in the two Ultimate universe orders, and
because those two overlap they represented 34 distinct issues rather than 63. The twelve orders
added in BL-141, the ten each added in BL-181, BL-182, BL-185 and BL-186, and the five historical
orders in each of BL-206 and BL-211 added none, because every issue in them was on sale before the
portal closed.

The six placeholders are not among those 63, and the two are worth keeping apart because they fail
for opposite reasons. A placeholder marks a line the upstream never had an issue for, so no lookup
was attempted and there is no Marvel link to hold. These 63 were looked up and came back empty, so
the link is there and everything behind it is missing. Counted together they are the 69 items the
app treats as carrying no metadata.

Nothing already saved is affected. The tree holds 3,393 distinct cover URLs across 4,023 records; 60
of the 473 distinct URLs the tree held on 2026-08-12, sampled evenly across that whole set, all
returned an image. That is a sample and not the population, so the claim it supports is that nothing
suggests the stored URLs have stopped working. The loss is prospective only.

Three databases were assessed on 2026-08-12 as a possible second hand, and the licence question
this document exists to keep straight is what separates them.

| Source | What it conveys | What was verified |
|---|---|---|
| Grand Comics Database | CC BY-SA 4.0 over its records. Redistribution is permitted with attribution, and share-alike would put a second licence in this tree | Holds all three example issues, unauthenticated, with on-sale date, UPC and credits |
| Comic Vine | Term 5 of its API terms reads "Don't redistribute in another form. Do not edit, manipulate or reproduce on any other medium." A vendored file here is that | One example issue confirmed present, by page load |
| Metron | Terms could not be read directly. A secondary source reports personal, non-commercial, transitory viewing only, with mirroring and public display prohibited. Recorded as unverified | Nothing. The API answers 401 without an account |

Cover art and issue details have different answers, and the split is the useful finding. Details
can be had, cleanly, from the first of those three. Covers cannot be had from any of them.
Marvel's own image paths are opaque hashes, so one cannot be computed for an issue it never
published metadata for. The Grand Comics Database does return a cover URL, but that URL is
refused: on 2026-08-12 its image host answered 403 with a challenge page rather than an image, to
a HEAD request, to a plain GET, to a request carrying a current browser user agent, and to
requests carrying both its own issue page and this app's origin as referer. Because a challenge
page is exactly what a real browser might pass, the same URL was then opened in installed Edge,
where it also returned 403, rendered nothing, and never fired a load event as a cross-origin
image. The Marvel control in that same browser session rendered at 553 by 850.

Repository Constraint 1 permits storing a cover URL and forbids hosting, proxying or caching the
bytes. It is not the binding limit here. There is no cover URL to store.

Taking the missing records from each issue's own page on marvel.com is closed before it is
evaluated, by Repository Constraint 2.

On December 29, 2026 the owner chose to take cover addresses, and nothing else, from Comic Vine
for comics that still have no cover, despite the reading of term 5 in the table above. The
assessment above is left as it was written; the section "Comic Vine cover addresses" at the end of
this document records the decision, its limits and the request to Comic Vine.

## The open question

Every acceptance item of BL-099 is met except one, and it is the one that cannot be met by
writing anything:

> Obtain legal review before describing the complete data tree as MIT-licensed.

That review has not happened. Until it does, this repository does not claim the data tree is
MIT-licensed, and this document exists so that nobody infers the claim from the licence file's
position at the root.

On 2026-08-15 the owner recorded being satisfied with BL-099 and chose to move toward publication
without commissioning that review. That is a decision to accept the risk, not a finding that the
risk is absent, and it changes nothing above this line: the review still has not happened, the
questions below are still open, and this repository still makes no claim about the data tree. It is
written down because a decision taken in conversation and left there is one nobody can audit later.

The specific questions a review would need to answer, recorded so the work is not re-derived:

- Whether reproducing Marvel issue descriptions verbatim was within any exception. This was the
  largest of the four and is now the narrowest: the field was emptied on 2026-08-15, so it asks
  about git history rather than about anything this repository serves.
- Whether the series and creator listings, being facts, carry protection as a compilation at
  6,990 and 4,341 entries respectively.
- Whether a licence stated in a README, with no licence text and a package declaration scoped to
  a source directory, conveys anything for two files outside that directory.
- Whether a reading order, being a selection and arrangement, is this project's to license when
  the selection was made here, and whose it is when it was not.

### What could be asked, and of whom

All four are questions for a reviewer, and two of them have a half that only the upstream project
can answer. The third asks what that project's README licence was meant to cover, which is a
question about what it intended rather than about what the law makes of it. The fourth asks whose a
reading order is when the selection was not made here, and this document has already answered part
of it the same way: the order is the upstream curator's for the two vendored checklists. The first
and second reach nobody outside a review and get no shorter by asking.

What no correspondence reaches is the first hand. Neither the cache site nor the project this
repository fetched from holds rights in Marvel's material, so neither can pass any on, whatever
either says about its own work. That is this document's opening rule applied in the other
direction: a grant reaches only what the grantor holds. A permission covering the metadata would
have to come from the rights holder, and Marvel's developer portal closed on 2025-10-29.

That is not advice about whether to write to anyone, which is a decision this document does not
make. It is recorded so the next reader does not have to work out for themselves which of the four
questions an email could reach.

**The third question was asked on 2026-08-16**, as a public issue on the upstream repository:
[emreparker/marvel-comics#2](https://github.com/emreparker/marvel-comics/issues/2). It asks three
things: whether the MIT statement in that project's README and `pyproject.toml` is meant to cover
its `data/` directory as well as its Python source, whether the maintainer would add the MIT text as
a `LICENSE` file so the licence and copyright notice can travel with copies as MIT itself requires,
and what attribution wording they would prefer. It was asked in the open rather than by private mail
so that the answer is citable here and useful to anyone else who vendored from the same source.

It is unanswered at the time of writing, and this document does not assume an answer. The licence
for the two vendored checklists stays recorded as unknown in the table above, and unknown here means
nobody has granted anything rather than that the files are unencumbered. A friendly reply would
settle the third question and no other: the maintainer holds nothing over Marvel's material, so
nothing they say reaches the first or second question, and the first is the one this repository's
own removal work was aimed at.

### What was asked of the guide writers, and the one answer received

The fourth question has a half that nothing in this repository can settle: whose a reading order is
when the selection was not made here. Eighty-six of the 138 shipped lists name Comic Book Herald on
the card and link back to the guide they follow. The other externally selected lists are thirty-eight
Comic Book Reading Orders guides and the two vendored checklists in the table above. Two guide
writers have now been written to, and both have answered.

**Comic Book Herald was written to on 2026-08-19**, at the address published on its contact page. It
asked two things: whether more orders could be built from its guides, credited and linked back as
the twelve already are, and whether the site would treat this app as a companion for readers who use
Marvel Unlimited. It was answered on 2026-08-20 by Dave Buesing, the founder and editor-in-chief:

> Hi Raymond,
>
> Thanks for connecting. This looks like a very cool project! I appreciate that you have credited
> CBH for reading order work, and have no problem with you continuing to do so. Thank you for
> asking! That's more than AI would do :)
>
> I'll give it all a look as I have time to consider sharing out!
> Thanks!
> Dave
> --
> Dave Buesing
> Founder, Editor-In-Chief
> Site: comicbookherald.com

That is a yes to the exact pattern already in use on the twelve lists and a no to the idea that the
project would need to go back and rewrite them. It confirms the credit-and-link method, and it does
not grant a broader licence over Marvel's material or over the site's own editorial work. The reply
is recorded here because the sent email is not committed to this repository, and the message itself
is narrower than the broad grant that later arrived from Comic Book Reading Orders.

**Comic Book Reading Orders answered on 2026-08-20**, through the contact form at
[comicbookreadingorders.com](https://comicbookreadingorders.com/), and granted what the same request
had asked for. The reply is quoted rather than summarised, because its exceptions are the whole of
the point:

> Yes I am fine with you building reading orders from my site, credited and linked as described. I
> would ask two exceptions to this; the Marvel Master Reading Order and any reading orders that are
> Patreon exclusives.

"As described" refers to the request, which offered to credit Comic Book Reading Orders on the
catalog card of any list built from one of its guides and to link that card back to the guide page
the list follows, in the way the twelve Comic Book Herald lists already do. So the grant carries two
conditions and two exclusions:

- Credit the site on the card of every list built from it.
- Link that card back to the exact order page the list follows.
- Build nothing from the Marvel Master Reading Order.
- Build nothing from any reading order that site keeps behind its Patreon.

Fifty-seven lists in this repository now come from that site. Each credits Comic Book Reading Orders
and links to the exact source page and section followed, which is the pattern the reply permitted.
The site publishes no terms of use, which makes the reply the only statement of its position that
exists.

What the grant does not reach is the same thing no correspondence reaches. Comic Book Reading Orders
holds nothing over Marvel's material, so its yes covers its own selection and arrangement and stops
there. It answers the second half of the fourth question for lists built from that site, the same
way this document already answers it for the two vendored checklists, and it touches none of the
other three.

**[continuityguide.net](https://www.continuityguide.net/) was examined on 2026-08-20 and not written
to.** It publishes no terms of use and no privacy policy: the pages that would hold them are absent,
and the site's own configuration reports both as unset. The only statement it makes about itself is
a footer disclaiming any Marvel or DC affiliation, which says nothing about reuse of its own work.
Its robots file disallows a list of named AI crawlers, which is neither a licence nor a rule binding
a person who reads the site, but it is the only signal the site gives and it points away from bulk
reuse. It was not written to because its only published contact route is a Discord server whose
owner does not take direct messages. That is recorded so the route is not worked out a second time.

### What the first hand's own terms said

Those terms can no longer be read from Marvel. The terms page and the attribution page both answer
403, which is consistent with the portal's retirement recorded above. They were read instead from
the Internet Archive, at a snapshot taken 2025-10-08, three weeks before that retirement and so the
last state this document can evidence: the [API terms of
use](https://web.archive.org/web/20251008073256/https://developer.marvel.com/terms) and the
[attribution and rate limit
rules](https://web.archive.org/web/20251008073256/https://developer.marvel.com/documentation/attribution),
both retrieved 2026-08-15.

Five passages bear on this document, quoted rather than summarised because the wording is the whole
of the point.

- Section 4 grants "a limited, revocable, non-exclusive, non-assignable and non-transferable
  license to use the Marvel API (and related Content) and Tools in connection with your Apps", and
  continues "You may not (i) sublicense or transfer the foregoing right to any person or entity".
- Section 5 says a developer "may not (except with Marvel's prior written approval): (i) use any
  Content, or the Marvel API or Tools for any commercial purpose; or (ii) redistribute the Content
  or Tools except within your Apps".
- Section 5 also says "You may not change or edit the Content (e.g., modify, augment)."
- Its storage paragraph says "You may not indefinitely cache Content". The attribution page puts a
  figure beside that: "caching API call results for limited amounts of time is OK. Caching calls
  for 24 hours is usually a good amount."
- Section 7 says "Marvel owns all right title and interest in the Marvel API (and related
  Content)", and that the terms "grant you no right, title, or interest".

Two things follow from reading them, and neither is a legal conclusion.

The first is that displaying a description and shipping a copy of one are different acts under
those terms rather than two degrees of one act. Using Content inside an App is what the licence is
for, on a condition the attribution page states plainly: "You must attribute Marvel as the source
of data whenever you display any results from the Marvel Comics API". The app now names both the
Marvel origin and its actual route in About at `src/index.html:1512-1516`. Redistributing Content outside an App, and sublicensing it onward, are the
two things sections 4 and 5 name. An MIT grant is a sublicence to everyone who receives a copy, and
offers them "sublicense, and/or sell".

The second is that this repository never agreed to any of it, because it never called Marvel's API.
It fetched from the third hand in the chain above. That is not a wider permission, it is the
absence of one: a non-transferable licence is one the second and third hands had nothing to pass
down, which is this document's opening rule arriving at the same place from the other direction.

### How the sites that do show this prose are placed

The question this section exists to answer is why other sites display these descriptions. Two were
read again on 2026-08-15, and both point the same way.

Comic Vine's term 5 is already in the table above and reads in full "Don't redistribute in another
form. Do not edit, manipulate or reproduce on any other medium." Its own API page describes where
its records come from: "The data itself comes from a KISS-like-army of comic fans that contribute
millions of edits to the resource every year." League of Comic Geeks states "You may not duplicate
or copy any portion of the Service, unless otherwise set forth herein", retrieved from [its
terms](https://leagueofcomicgeeks.com/terms-of-use).

So the two sites nearest this app's purpose display publisher prose and refuse everyone else a
copy of it. The Grand Comics Database is the one of the three assessed above that does publish a
redistributable dump, under the CC BY-SA 4.0 recorded in that table. Whether the synopses in it are
written by its volunteers rather than reproduced from publishers was not established: `comics.org`
answered 403 on 2026-08-15 to both its download page and its documentation wiki, so it is recorded
here unverified in the same terms as Metron above.

None of that makes this tree's position better or worse than theirs, and it is not recorded to
argue that it does. It is recorded because the comparison is the first thing anyone asks, and
because the answer runs the opposite way to the intuition behind the question.

### The size of the question, measured, and what was done about it

A review is cheaper when there is less to review, and one field carried most of what was at issue.
Measured on 2026-08-15: 798 of the 1,473 curated records carried a Marvel description, 151,840
characters of it in all. Every other copied field is an id, a title, a number, a date, a series, a
link or a creator credit.

Dropping that one field was smaller than it sounds, and the numbers are here so the decision can be
read back rather than guessed at. 675 of those 1,473 records already carried no description, so the
app encounters that state rather than hypothetically. At removal, 606 carried a series or digital
id and 69 held neither. Since #1789 the app loads no summary at all, so the description slot shows
only why a comic has no details, and is hidden otherwise. The shared presentation reaches the
interface in the reading hero at `src/js/views/reading.js:829` and the issue-details view at
`src/js/views/issue.js:95`. The function behind both is at `src/js/views/reading.js:123-133`,
with a test asserting what it returns. It is also reversible:
the project this repository fetched from still serves the field,
the contract check having run on 2026-08-15 with 33 of 33 assumptions holding, so the vendoring
script can fetch it again if a review comes back permissive.

So it was dropped, under BL-130 on 2026-08-15. All 798 are `null`, the key stays present on every
record so nothing downstream changes shape, the vendoring script writes `null` instead of the
fetched value, and a test fails if any comes back.

### What the removal does not reach

It does not reach git history. The prose was committed, and a clone of a public repository carries
the whole history rather than only its latest state. Measured on 2026-08-15 across the 246 commits
then on `main`: 243 carry item description prose in the vendored orders, from which 455 distinct
descriptions and 89,460 characters are recoverable. The distinct figures are lower than the 798 and
151,840 above because the same issue appears in more than one reading order.

What the app serves is clean and what a checkout gets is clean. The object store behind it is not.
That is a publication decision rather than a code one, and it was taken on 2026-08-16: the owner
chose to accept, leaving the recoverable prose in place and publishing the repository as it stands.
The reasoning and what it was weighed against are in `docs/PUBLICATION_RUNBOOK.md`. What follows is
the measurement that decision was taken on, kept because a decision without its evidence is only an
assertion.

One correction to an earlier version of that paragraph, which said rewriting history was available
now at its lowest ever cost and that flipping the repository public was the moment that stopped being
true. The first half is misleading and the second is beside the point, because a force-push on this
repository does not reach the prose at all. A forge does not collect what a force-push orphans, and
it serves each of this repository's 116 pull requests a permanent `refs/pull/<n>/head` that the owner
cannot rewrite or delete. Fetching all 116 on 2026-08-15 found the same 455 distinct descriptions and
the same 89,460 characters sitting behind them, with 85 of the heads already unreachable from `main`.
Pull request refs are the easiest of several doors, not the only one: cached views addressed by SHA-1
are another. Rewriting is therefore necessary for the routes that work and sufficient for none of
them. What the flip actually closes is the choice between those routes, which is why it is settled in
the publication runbook rather than here, and why rewriting was not done on anyone's behalf.

Absent the legal review, the safe reading stays the narrow one: the MIT grant covers what this
repository wrote, and the committed metadata is Marvel's, held here under no stated permission.

### What is fetched at read time instead

The removal left every curated issue rendering an absence, which was the honest cost and not a happy
one. From BL-134 until #1789 the app could fetch a synopsis on request and display it without keeping
it, which is a different act from the one this section is about and is separated here so the two are
not confused. #1789 removed that loading: a Story Summary link now opens the comic's page in the
Marvel Comics app instead, and the guards below stay in place.

The distinction that matters is between distribution and display. A description committed to this
repository is redistributed by every clone, is served by the app to anyone the app is served to, and
sits in the object store afterwards. A description fetched because a reader pressed a button is
requested by that reader's browser from the service that holds it, shown once, and gone when the tab
closes. The second is what a browser does on any comics site, and the archived terms read under "What
the first hand's own terms said" separate those same two acts: a licence to use the content inside an
app, against an express refusal of the right to redistribute it or to cache it indefinitely.

Five mechanisms carry that promise, and they are listed because a promise nobody can check is worth
nothing. The saved-state normalizer does not carry a description field at all, including for a
restored backup or an imported checklist that had one smuggled into it. The state update and backup
export boundaries refuse the field again, so a future writer cannot bypass that normalizer silently.
The app's own response cache is stripped of the field before anything is written to it. Every request
carries a directive telling the browser not to store the response either, because the browser's cache
is on disk and outside this app's reach. And the response cache is emptied once on upgrade, since it
may already hold responses fetched before any of this was true.

Copies kept specifically for recovery are the narrow exception. A pre-restore snapshot and every
salvage copy retain the exact bytes they were given, even when those bytes came from an older build or
cannot be read by this one. Rewriting unknown recovery material could destroy the only usable copy.
The pre-restore snapshot is replaced by the next restore or removed after a successful full erase.
Salvage copies remain until the reader explicitly removes them. When either kind is promoted into live
state, restore validation and the ordinary export boundary remove legacy synopsis prose before writing
the main saved-state key.

Newly fetched prose is shown, never stored, and never re-served: this repository ships none of it, and
an offline copy of the app shows the same absence sentence it showed before BL-134. The provenance
notice appears every time a fetch run is started rather than once, so the reader is told where the
text comes from at the moment they ask for it.

This changes nothing about the open question above. Marvel's rights in that prose are unaffected by
where it is displayed, and the service the app fetches from does not hold them either. What it changes
is what this repository distributes, which is the only variable on this side of the boundary.

## A second read-time source, under a share-alike licence

BL-150 added the only host this app contacts that is neither Marvel nor the metadata service. The
hand-entry form can ask the Marvel Fandom wiki about a title, and it asks only when the reader
presses the lookup button.

It exists because of the boundary recorded above. The snapshot stops at 2025-10-29, and the mirror
answers a query for the following year with a total of zero, so for a comic published since then
there is no release date, no page count and no credit list anywhere in this app. The wiki has all
three for issues well past that date, and it answers an anonymous cross-origin read with no key and
no account.

The licence position is not the same as the metadata service's, and the difference is the whole
reason this subsection exists. Fandom text is CC BY-SA 3.0, which is share-alike: prose taken from
it carries an obligation onto whatever it lands in, and committing any into this repository would
attach that obligation to the tree. A release date, a page count and a person's name in a credit
role are not prose. They are facts, and facts are not copyrightable, so reading them at run time
and showing them carries nothing with it.

The mechanism that keeps those two apart is an allowlist. The parser in `src/js/lib/wikitext.js`
admits a field only if the field is asked for by name, so a page can carry any amount of prose and
the parser will not notice it exists. The quotation, the appearance list and the story titles on a
real page are dropped because they are not on the list, not because anything names them for
exclusion, and a test asserts that none of them reaches a caller. Nothing from the wiki is written
to this repository, and the fixtures the parser is tested against are synthetic wikitext written
here with real field names and invented values, so no wiki text enters the tree even as test data.

Two things are deliberately not taken. No image is fetched from the wiki: its pictures are served
from a host this app does not pin, and the standing rule is that no comic image bytes are hosted,
proxied, cached or stored. And no prose is taken at all, which is the same position BL-134 reached
about synopses by a different route: that prose is fetched from the service that holds it and shown
without being kept, while this prose is not fetched in the first place.

One field needs its name saying plainly, because its name misleads. `MarvelUnlimitedID` on a wiki
page is Marvel's issue id, not the digital book id that the reader uses. Measured on 2026-08-19: the
issue id builds an official marvel.com page that answers 200 for an issue published in April 2026,
while an invented id answers 404, so the page is real rather than a soft failure; the service that
converts an issue id into a book id answers 404 for that same issue. So the id is worth taking, and
it reaches the comic's official page and never the reader. Opening the comic itself still requires
the book id out of an address the reader pastes.

## Reading-path provenance

The generated catalog currently publishes four independent Reading Paths with 104 stops: three
authored paths with 10, 12 and 4 stops from the curated manifest at
`src/data/curated-lists.json:19173-19224`, plus the 78-stop Marvel Knights to Planet X path generated
from its owner chapter ledger at
`scripts/data/marvel-knights-to-planet-x-lists.json:28-40`. The generated result keeps all four at
`src/data/catalog.json:31893-32030`.

A path carries its own id, name, description, source statement and ordered Reading List ids. It
does not copy issue rows, rewrite list identities, or enter saved reader state. The runtime resolves
all paths from the parsed catalog rather than reconstructing them from only the authored manifest,
so the generated partition path and any future overlapping paths retain their own order.

## Agatha Harkness source boundary

The [Agatha Harkness Reading Order](https://www.comicbookherald.com/agatha-harkness-reading-order/)
was retrieved on 2026-09-28. Its selected issue references define 114 distinct comics with no
repeated positions or unresolved identities. The existing Reading List keeps its stable identity
and its original catalog position between Phoenix and Punisher.

The corrected boundary restores Fantastic Four (1961) #94 and #103 at the beginning, Scarlet
Witch (1994) #1, #3 and #4 in the early collection, and the explicitly numbered optional Nova
(1994) #6-7 recommendation. It also includes Midnight Suns #4-5 and Scarlet Witch Annual (2023)
#1 from Latest Additions. Scarlet Witch (2015) #1 remains a separate modern issue at its later
source position. Broader collection spans and unnumbered related-reading prose are not expanded.

The factual ledger, frozen packet, exact mapping and full-library relationship report are named
`agatha-harkness-reading-order.json` under the corresponding `scripts/data/cbh-*` directories.
The source ledger records all 114 positions and the source-page hash without copying article
commentary or artwork. [Issue #557](https://github.com/raymond-nassar/recap-page/issues/557)
owns this correction under the broader guide work in
[Issue #553](https://github.com/raymond-nassar/recap-page/issues/553).

The three original Scarlet Witch records reuse exact title, number and official issue URL facts
from the unchanged WandaVision payload, whose LF-normalized hash is pinned in the ledger. Their
optional series and launch metadata remain null. Four other existing records and those three
original Scarlet Witch records retain explicit provider refusals; missing optional metadata is not
a publication gap or an availability claim. Midnight Suns #4-5 and Scarlet Witch Annual #1 retain
their complete series identities in the generated payload. The ledger records the final generated
payload hash separately from the unchanged input provenance.

## Hawkeye source boundary

The [Clint Barton and Kate Bishop Hawkeye guide](https://www.comicbookherald.com/hawkeye-reading-order/)
was retrieved on 2026-09-29. Its nine sections select 671 whole-issue occurrences:
663 distinct originals, eight later references to already selected comics, 662 exact issue
identities and one visible metadata gap. The rendered source text fingerprint is
`cebf20154d2f134774bf465e4944cb971ff35c7be430db60475782e5d1a9ddc8`;
the separate issue-bearing block projection is
`28dc8a9ce300762ff35cb493b0d9ac019ad3b6440e1b238e985c4edbaf91226e`.
The maintained factual ledger at `scripts/data/cbh-source-ledgers/hawkeye-reading-order.json`
retains the ordered issue-bearing blocks, their hash definition, the complete selected-position
projection, original-volume decisions and the observed optional-detail refusals. Its block and
selection hashes can be recalculated without the article's narrative; the fingerprint of the
complete rendered article requires a fresh read of that article. The frozen packet, exact mapping
and current-library report have separate digests and preserve the source positions without
copying source commentary or comic images.
[Issue #569](https://github.com/raymond-nassar/recap-page/issues/569) owns this guide under
[Issue #553](https://github.com/raymond-nassar/recap-page/issues/553).

The first selection is the full Tales of Suspense #39-72 collection. The Avengers #101-110,
Daredevil #99, Avengers #111 interleave and West Coast Avengers #60-62 before #58-59 retain
the source order. Fraction and Aja's Hawkeye #1-13, Annual #1, #14-22 follows the source's
preferred publication route rather than duplicating alternate editions or rearranging #17.
The two 2015 All-New Hawkeye relaunches remain distinct. The final selection is the original
Thunderbolts (2023) #1-4. Saga is a story within an already selected issue and an early mention
of Avengers West Coast #100 selects only a fragment; neither becomes an extra whole issue.
The later complete #100 remains selected. The empty Widowmaker collection does not license
inventing numbered issues.

Marvel Super Action #1 remains visible at source position 159 because the 1976-cover original
cannot be bound to an exact provider issue ID. Its failed lookups are recorded in
[Issue #582](https://github.com/raymond-nassar/recap-page/issues/582); no substitute or
invented identifier is used. Six other exact originals have genuinely observed 404 responses
for optional details, including West Coast Avengers Annual (1986) #1; they retain their exact
issue IDs and explicit refusal status, not placeholders or invented API success. The current
report compares all 192 other published source orders: 58 partial relationships, five
existing subsets and 129 without shared comics. Silk adds no shared issues; Infinity shares
West Coast Avengers #96-97, while all 190 earlier comparisons remain unchanged. The renewed
receipt approves this published-main report and its 63 non-none relationships.

## X-23 source boundary

The [X-23 reading order](https://www.comicbookherald.com/x-23-reading-order/) was
retrieved on 2026-09-28. Its 38 selected blocks yield 291 distinct whole comics
in the source-directed order, with no whole-issue repeats or metadata gaps. The
maintained factual ledger records the rendered-article text normalization and
hash, the separate ordered-block projection definition and hash, every selected
original and its provider identity, and nine excluded reference occurrences.
The frozen packet, exact mapping and full-current-library report use the same
`x-23-reading-order.json` name in their respective `scripts/data/cbh-*`
directories. [Issue #565](https://github.com/raymond-nassar/recap-page/issues/565)
owns the guide under [Issue #553](https://github.com/raymond-nassar/recap-page/issues/553).

The first collection contains separate 2005 X-23, Target X, Captain
Universe/X-23, and standalone 2010 X-23 originals. The 2010 ongoing #1-3
appear once at the start of the later solo-title section. New X-Men #20-43
belongs to the young-team series, and the Venom #13.1-13.4 issues keep their
decimal numbers. Both X-Force Annual mentions and the deferred All-New
Wolverine Saga preview remain fragments in exclusion provenance rather than
invented whole-issue selections. The final selections include X-Force (2019)
#43-45; missing earlier X-Men and X-Force ranges are not inferred. The original
2020 Free Comic Book Day X-Men issue is distinct from later similarly named
issues. The current-library review covers 189 other orders: 23 partial
relationships, one intentional existing-subset Messiah War relationship, and
165 without shared issues. Only factual references are retained, not source
commentary or comic artwork.

## Mephisto source boundary

The [Mephisto Reading Order - Comic Book Herald](https://www.comicbookherald.com/mephisto-reading-order/)
page was retrieved on 2026-09-15. Its 57 collection blocks define 558 issue occurrences, including
the Latest Additions entry for Avengers (2018) #31-38. The published Reading List contains 551
resolved comics and five explicit gap placeholders; two later mentions remain backward references
to the first occurrence rather than duplicate checklist entries.

The factual source ledger, frozen packet, exact mapping and relationship approval live under
`scripts/data/cbh-source-ledgers`, `scripts/data/cbh-packets`, `scripts/data/cbh-mappings` and
`scripts/data/cbh-overlaps`, each named `mephisto-reading-order.json`. The ledger records source
positions and identity corrections without copying the article's commentary or artwork. The
owner's supplied series links and clarifications are recorded in
[Issue #492](https://github.com/raymond-nassar/recap-page/issues/492).

The Wolverine Goes to Hell opening uses the 2010 series, not the 1988 series from the supplied
table. All four Mephisto Vs. installments use the same 1987 series. New Mutants #42-43 use the
2009 ongoing, and Incredible Hulk #33 uses the Hulk series begun in 1999. The 1997 Silver Surfer
annual remains the source's 1997 annual from the continuous run: the provider indexes that comic
separately as issue 76626, while #1 under the supplied shared series URL identifies the 1988
annual. The two standalone Thanos graphic novels retain their exact identities despite the
provider's issue number of zero.

Marvel Treasury Edition #2, the original Doctor Strange Annual #1, Epic Illustrated #1, the
original Triumph and Torment graphic novel, and Thor Annual #15 remain open metadata gaps.
[Issue #493](https://github.com/raymond-nassar/recap-page/issues/493) records the exact source
references and failed lookups. Later collections and neighboring issue IDs were not substituted,
and the missing records are not a claim about Marvel Unlimited availability.

Metadata for 413 resolved comics is reused from pinned payloads with file hashes and explicit
field-name adaptation recorded in the ledger. The remaining 138 issue records were fetched from
the configured metadata provider. Reuse does not claim that older availability hints were refreshed.

## Miles Morales source boundary

The [Miles Morales guide](https://www.comicbookherald.com/miles-morales-spider-man-reading-order/)
was retrieved on 2026-09-15. Its 60 collection blocks name 400 comic references. The explicit
Divided We Fall instructions defer six issues from the preceding collection to the crossover
and add Ultimates #18.1. This yields 395 effective source occurrences: 385 resolved originals,
one owner-approved exclusion and nine backward repeats. The published list contains 385 entries.

The source ledger, packet, mapping and relationship report are named
`miles-morales-spider-man-reading-order.json` under the corresponding `scripts/data/cbh-*`
directories. The ledger retains every collection reference, the six deferred references and their
effective positions, and the additional explicit issue. Its source-block digest hashes the
normalized factual blocks, not raw HTML. This standalone owner request adds a new character
inventory entry rather than claiming a position in the older hub census.

Sitting in a Tree and Worlds Collide alternate their parent series exactly as directed. Elsewhere
the guide's collection order is retained, including the 2019 Champions blocks before Worlds
Collide. The three Champions runs and the 2014 and 2019 Spider-Verse series remain distinct.
The introductory Ultimate Fallout #4 reference is context rather than a collection entry.
Spider-Man (2016) #11 and Miles Morales: Spider-Man (2018) #28 are not silently added where the
source omits them, and the jump to legacy numbering does not create an invented issue range.

The supplied Amazing Spider-Man series ID 26025 returns no provider record; the requested 2015
run is series 20432, which the provider labels 2017. Ultimate Comics X-Men series 13108 is labeled
2010 by the provider, and Ultimate Spider-Man #200 is issue 50446 in series 17580, labeled 2011
despite that issue's 2014 release. The source's Amazing Spider-Man Annual #19 is the 1985 comic in
the series begun in 1964, not a substituted modern annual. Five Last Remains LR issues retain
their independently verified IDs while the provider numbers them 50.1 through 54.1.

Ultimate Prologue #1 is an owner-approved source exclusion at position 67, not a substitute comic.
The owner could not find the title in Marvel Unlimited and
[approved its omission](https://github.com/raymond-nassar/recap-page/issues/500#issuecomment-5693130623).
[Contemporary reporting](https://bleedingcool.com/comics/so-what-is-marvels-ultimate-prologue/),
retrieved on 2026-09-16, records the label's removal from an Amazon collection listing. This does
not prove nonexistence or establish an alias to Survive! The ledger retains the original gap,
failed lookups and exact source reference, while the packet records a `source-exclusion`
transition. The other 385 exact issue identities stay in the same sequence.

Secret Empire #9 and #10 retain originals 64259 and 64285 in series 23020. The
[owner's supplied metadata](https://github.com/raymond-nassar/recap-page/issues/500#issuecomment-5693240536),
Marvel Database revisions and independent catalog entries supply separately reviewed factual
fields, not successful provider responses. The owner supplied 39 and 41 pages respectively.
There are 14 published story-credit entries for #9 and 24 for #10. All 25 source entries for #10
remain in the ledger, including the deliberately omitted Ron Lim penciler entry; his inker and
colorist entries remain. This follows the owner's count decision without changing the app's cap.

The owner also supplied official issue and cover URLs. Header-only checks found matching asset
responses on the already-permitted `i.annihil.us` host, including the renderer's portrait size.
No artwork bytes were read or saved. Both records retain `detailsRefused` from the actual HTTP
404 responses; digital-reader IDs and availability dates remain null, and no synopsis is pinned.
The original 383 successful response records and two refusals remain in the historical vendor
evidence. The other 383 issue records in this payload are unchanged by the follow-up.

These two factual supplements are deliberately hand-pinned. Ordinary provider vendoring does
not apply them. Until a new provider resolution is reviewed, preserve the pinned records or
reapply the ledger's `ownerMetadataSupplements[].pinnedFields` after vendoring, then run the
Miles settlement tests and `npm run vendor -- --catalog-only`. The source-review digest binds
the complete supplement evidence, and the regression tests reject erased fields or silent
credit truncation. Never manufacture successful API cache entries from owner or wiki data.

[Issue #500](https://github.com/raymond-nassar/recap-page/issues/500) owns this follow-up and the
remaining provider limitations; [Issue #496](https://github.com/raymond-nassar/recap-page/issues/496)
owns the original guide publication. The renewed relationship approval covers all 181 other
source orders: 26 partial overlaps and no exact or subset duplicate. Five later guides retain
their original comparison sets and scopes with explicitly recorded metadata-only library
binding refreshes. New imports receive the corrected data; saved libraries are not rewritten.

### Spider-Gwen / Ghost-Spider source guide

The [Spider-Gwen guide from Comic Book Herald](https://www.comicbookherald.com/spider-gwen-reading-order/)
was retrieved on 2026-09-15. Its 19 Collects paragraphs and 14 explicit crossover bullets define
139 issue occurrences. The Reading List preserves all 127 distinct comics at their first textual
positions, with twelve later references recorded as backward repeats and no unresolved issues.
All three Latest Additions collections are included, ending with Shadow Clones.

The factual ledger, frozen packet, exact mapping and relationship approval live under
`scripts/data/cbh-source-ledgers`, `scripts/data/cbh-packets`, `scripts/data/cbh-mappings` and
`scripts/data/cbh-overlaps`, each named `spider-gwen-reading-order.json`. The ledger retains the
issue-bearing source text and positions, not the article's commentary or artwork.
[Issue #495](https://github.com/raymond-nassar/recap-page/issues/495) records the owner's supplied
series links, source direction and acceptance criteria.

The first five-issue Spider-Gwen run and the later ongoing both began in 2015, but their exact
series IDs are 19670 and 20505. The supplied Most Wanted? collection URL does not replace the
single-issue identity. Likewise, the crossover uses Silk's later 2015 run, series 20499, rather
than the earlier run supplied as a hint. The actual guide names Spider-Woman #6-7, and its explicit
list also names the standalone Spider-Women Alpha and Omega. Gwenverse is the 2022 five-issue
series, not a later year inferred from its position under Latest Additions.

The collection paragraphs precede the explicit Spider-Women and Sitting In A Tree sequences
on the page. The checklist keeps first textual occurrence order rather than reconstructing
crossover chronology. The six repeated comics in each later sequence remain in the ledger;
Alpha and Omega retain their first positions as distinct one-shots. The linked Gwenom vs Carnage
collection has no issue numbers in the guide, so it is explicitly outside the source-defined
issue boundary. Its contents and the linked King in Black guide are not expanded into invented
source positions. This is a complete guide to the declared issue boundary, not a claim to every
Spider-Gwen appearance or every issue in the recommended collections.

All 175 other source orders were compared: four partial relationships were approved, with no
exact or subset duplicate. Metadata for 60 comics is reconstructed from pinned payloads with
LF-normalized source-file hashes and explicit field adaptation; 67 missing issue records were fetched from
the configured metadata provider. Pinned availability hints are not refreshed, and neither
those hints nor the absence of metadata is a claim about Marvel Unlimited availability.

## Ultron best-of source boundary

The [Best Ultron Comics: Reading Order History of Ultron](https://www.comicbookherald.com/best-ultron-reading-order/)
page was retrieved on 2026-09-15. Its fourteen explicit Issues, Collects and OGN blocks, plus the
named Annihilation: Conquest one-shot prologue and Nova #4-7, define 91 distinct comics. The
Reading List retains that source sequence through Latest Additions, with no gaps or repeated
sequence positions. It is a `best-of` selection with `selected` depth, not an appearance chronology.

The factual ledger, frozen packet, exact mapping and approved full-library relationship report
live under `scripts/data/cbh-source-ledgers`, `scripts/data/cbh-packets`, `scripts/data/cbh-mappings`
and `scripts/data/cbh-overlaps`, each named `best-ultron-reading-order.json`. The owner's original
series hints and acceptance criteria are preserved in
[Issue #498](https://github.com/raymond-nassar/recap-page/issues/498).

Origin, Return, Bride and Trial use Avengers (1963). Ultron Unlimited uses Avengers (1998);
Secret Wars uses the original 1984 twelve-issue series. The source's Age of Ultron prologue label
says Avengers Assemble, but its exact issue link identifies Avengers (2010) #12.1, issue 39852.
The Trial range prints an equals sign between #212 and #230 while linking to #211: the checklist
normalizes the printed range and does not add the out-of-range linked comic. Rage of Ultron is
the original 2015 graphic novel, issue 50076, with provider number 0 and an unnumbered title.
Ultron Revolution #1-12 is retained as the source's animated-continuity selection, not mislabeled
as ordinary main-continuity Avengers.

Unnumbered Starlord, Wraith, Someone and Runaways recommendations, the linked Age of Ultron
event guide, and contextual Avengers Forever and Origin references remain named boundary
exclusions. No complete runs, tie-in ranges or repeated sequence positions are inferred from
those mentions. No narrative or artwork is copied.

The ledger records 83 exact metadata records reconstructed from pinned payloads with file hashes
and explicit field-name adaptation, plus eight freshly fetched Ultron Revolution records from
the configured metadata provider. The five Tony Stark: Iron Man rows also reuse exact titles and
series names from the pinned Iron Man mapping, whose hash is recorded separately; missing optional
details stay null or empty. Reconstruction is not a new HTTP response or a refresh of older
availability hints. Synopses remain null and covers remain URLs only.

## Spider-Man 2099 source boundary

The [Spider-Man 2099 Reading Order - Comic Book Herald](https://www.comicbookherald.com/spider-man-2099-reading-order/)
page was retrieved on 2026-09-15. Its 23 collection blocks and explicit Fall of the Hammer sequence
define 177 issue occurrences across 170 distinct original identities. Seven later references
point backward to the first occurrence rather than duplicating Reading List entries. All four
issue-bearing Latest Additions blocks are included, ending with Miguel O'Hara - Spider-Man:
2099 (2024) #5. Linked guides are not expanded.

The factual ledger, frozen packet, exact mapping and full-library relationship report live under
`scripts/data/cbh-source-ledgers`, `scripts/data/cbh-packets`, `scripts/data/cbh-mappings` and
`scripts/data/cbh-overlaps`, each named `spider-man-2099-reading-order.json`.
[Issue #497](https://github.com/raymond-nassar/recap-page/issues/497) records owner direction and
the supplied series hints. The new character guide is distinct from the broader Marvel 2099
event order, whose source scope and historical omissions remain unchanged.

The annual in the second original collection is Spider-Man 2099 Annual (1994) #1, not a
1993 annual. Fall of the Hammer and Spider-Man 2099 vs. Venom 2099 remain source arc labels,
not invented series: their actual original issues, the Special, and the Meets Spider-Man
one-shot retain separate identities. The latter uses verified issue 65143 in current provider
series 44665 rather than the supplied series 23705. The original 1992, 2014 and 2015
Spider-Man 2099 runs remain distinct. Timestorm's two named one-shots and Exodus Alpha/Omega
are separate original comics, not replacements with neighboring numbered issues.

Source positions 59-66 preserve 2099: World of Tomorrow (1996) #1-8. The owner's inability
to find a dedicated Marvel series page is recorded as research, never as proof of Marvel
Unlimited unavailability. Original gaps cannot be filled with collections or unrelated titles.
Only factual issue references are retained; no source narrative or comic artwork is copied.

The published list contains 155 exact comics and 15 visible metadata-gap placeholders.
The seven source-defined 2099 Unlimited issues and eight World of Tomorrow issues are tracked
in [Issue #501](https://github.com/raymond-nassar/recap-page/issues/501), with exact source positions
and failed lookups. The supplied 2099 Unlimited series endpoint returned 404; successful
broad-title searches returned no items for either title. Neither outcome establishes availability.
The full source-library review covers 178 other orders: five partial relationships and 173
with no shared issue identities.

Metadata for 57 comics is reused from pinned payloads with file hashes and explicit field
adaptation. The remaining 98 issue records were fetched through the configured rate-limited
provider. The ledger distinguishes reuse from fresh HTTP responses; optional missing fields
remain null or empty, synopsis text is not shipped, and covers remain URLs only.

## Bucky Barnes / Winter Soldier source boundary

The [Winter Soldier (Bucky Barnes) reading order](https://www.comicbookherald.com/winter-soldier-bucky-barnes-reading-order/)
was retrieved on 2026-09-15. Its 63 issue-bearing collection blocks and two linked one-shots
define 485 source occurrences through Thunderbolts (2023) #4 under Latest Additions. The published
Reading List contains 480 exact comics and four gap placeholders. The second What If? (1977) #4
reference points backward to its first occurrence instead of creating a duplicate checklist row.

The source ledger, packet, mapping and complete-library approval share the
`winter-soldier-bucky-barnes-reading-order.json` name under their maintained `scripts/data/cbh-*`
directories. [Issue #499](https://github.com/raymond-nassar/recap-page/issues/499) preserves the
owner's series hints and scope decisions. Secret Empire and War of the Realms are pointer-only
links, not issue ranges to expand. Black Widow (2020) is an unnumbered ongoing recommendation.
All three remain explicit exclusions; source-defined Standoff tie-ins retain their actual series.

The tentative Marvel Universe series hint was verified against seven original 1998 issue records,
each with a contemporary publication date and Roger Stern writer credit. No handbook or collection
replaces those originals. Captain America and Bucky retains its legacy numbers in the 2011 series;
the Bendis and Al Ewing New Avengers runs stay distinct. The source's 2018 FCBD Captain America
story uses its exact Avengers issue container rather than an invented separate issue.

Invaders (1975) #24, Secret Wars (2015) #0, Runaways (2015) #1 and The Punisher (2016) #229 remain
open metadata gaps at source positions 113, 395, 405 and 446.
[Issue #504](https://github.com/raymond-nassar/recap-page/issues/504) records the exact originals,
successful series lookups and failed search matches. Missing metadata is not an availability claim.

Metadata hydration reuses 247 pinned payload records and 14 mapping-only identities, with file
hashes and reconstruction provenance. It fetches the remaining 219 issue-detail records through
the shared build-time limiter. Mapping-only reconstruction leaves unavailable optional fields empty;
reuse is not a fresh HTTP response. The complete-library review covers 179 other source orders:
31 partial relationships, four existing-subset relationships and 144 with no shared issue.
No source commentary, artwork bytes or runtime dependency is added.

## Donny Cates creator guide

The [Donny Cates Marvel Universe reading order](https://www.comicbookherald.com/donny-cates-marvel-universe-reading-order-2017/)
was retrieved on 2026-09-15. Its six sequence sections define 88 original issues, normalized into
35 ordered range blocks, from Doctor Strange #381 through Thor (2020) #5. The list uses
`creator-run` and `selected`, appears on the line-wide shelf, and does not claim to collect every
comic written by Cates. The existing intake identity and position are retained; the build-time
guide-type enum now accepts the same creator classification already supported by the app.

The source ledger, packet, mapping and relationship report use
`donny-cates-marvel-universe-reading-order-2017.json` in their maintained `scripts/data/cbh-*`
directories. [Issue #514](https://github.com/raymond-nassar/recap-page/issues/514) preserves the
owner's original series hints, including malformed URL slugs, and approved scope decisions.
Exact provider issue links identify originals; publisher pages were not scraped to repair hints.

The Doctor Strange collection summary is reconciled to the source's explicit Damnation
interleaving, not read as a second pass. The source recommends the entire five-issue Death of the
Inhumans limited series without a numbered collection line; its count and collection link are
retained beside the five verified originals. Thanos Wins uses Thanos (2016) #13-18 and its annual.
Venom: War of the Realms uses Venom (2018) #13-16 in the same series, not a separate title.
The Absolute Carnage pointer remains separate from the existing 31-row event checklist.
Neither that pointer nor the contextual War of the Realms core-event mention is expanded.

All 88 identities resolve without gaps or repeated checklist rows. Metadata hydration reuses
76 exact pinned payloads with file hashes and explicit field adaptations, then fetches 12 missing
issue-detail records through the shared limiter. Reconstructed payloads are not represented as
fresh HTTP responses. The complete-library review covers 181 other source orders: 16 partial
relationships and 165 with no shared issues. No source narrative, artwork bytes or runtime
dependency is added, and missing optional metadata remains empty rather than an availability claim.

## Falcon / Sam Wilson / Captain America source boundary

The [Falcon / Sam Wilson / Captain America guide](https://www.comicbookherald.com/falcon-sam-wilson-captain-america-reading-order/)
was retrieved on 2026-09-15. Its 67 issue-bearing blocks define 540 source occurrences from
Tales of Suspense (1959) #97 through Captain America: Symbol of Truth (2022) #11. The Reading List
publishes 494 canonical originals and preserves 46 later references as backward links to their
first occurrence. This includes both overlapping Sam Wilson Complete Collections and the repeated
Symbol of Truth #6 in Latest Additions. Seven pointer-only event recommendations remain explicit
exclusions rather than expanding into unrelated event checklists.

The source ledger, frozen packet, exact mapping and current-library approval use the
`falcon-sam-wilson-captain-america-reading-order.json` name under their maintained
`scripts/data/cbh-*` directories. [Issue #513](https://github.com/raymond-nassar/recap-page/issues/513)
preserves the owner's source notes and complete series-hint table. The guide is classified
`complete-guide` because every explicit source identity is retained, not because missing provider
details are treated as available.

Falcon (1983) #1-4 and Falcon (2017) #1-5 remain separate original series. All-New Avengers and
All-New, All-Different Avengers resolve to the same 2015 series. Fear Him keeps the four requested
2014 Infinite issues, not the 2015 collected edition or the two extra Infinite issues the source
does not request. Villains for Hire #0.1 and the named Standoff Alpha and Omega one-shots remain
individual comics.

Independent issue records identify Avengers Assemble #15AU as exact issue 45879, which the provider
numbers #15; Captain America (2017) #25 as exact issue 64178 under its Steve Rogers series; and the
2022 Captain America #0 as exact issue 98662 under its 2018 series. Each identity bridge retains
the source wording, secondary evidence URL, provider response and matching publication date.
No suffix, year or issue number was stripped merely to force a match.

Twelve original Captain America: Sentinel of Liberty (1998) issues are absent from the provider's
series listing. Each secondary issue page independently supplies its exact Marvel issue ID,
62354 through 62365; these were read individually rather than extrapolated. The owner-supplied
series identity is retained, and canonical official issue routes use those IDs without invented
slugs. The evidence is explicitly secondary, not a successful provider response or a live publisher
page check. Optional dates, covers, reader IDs, creators and page counts remain unknown. These are
known original identities, not unresolved placeholders or claims of Marvel Unlimited availability.

All 180 other source orders were compared: 34 partial and three existing-subset relationships
retain their shared issues, while 143 have no overlap. No exact duplicate exists. Pinned metadata
reuse covers 235 issues with file hashes and reconstruction provenance; 247 newly fetched detail
responses use the shared build-time limiter. The other twelve identities use the secondary evidence
described above. Synopsis fields stay null, only cover URLs are retained, and no runtime
dependency or saved-state format changes.

## Vision source boundary

The [Vision guide](https://www.comicbookherald.com/the-vision-reading-order/) was retrieved on
2026-09-16. Its 47 issue-bearing blocks define 531 whole-issue occurrences through Avengers Inc.
(2023) #5: 493 exact originals, four open metadata gaps and 34 backward repeats. The Reading List
contains 497 canonical entries. Twelve explicit Material From references remain fragment
exclusions rather than additional whole-comic recommendations. The source ledger, frozen packet,
mapping and relationship report use `the-vision-reading-order.json` under their maintained
`scripts/data/cbh-*` directories.

[Issue #521](https://github.com/raymond-nassar/recap-page/issues/521) preserves the owner's source
notes and series-hint table. Both Avengers Origins: Vision references resolve to the same 2011
one-shot, despite the later source heading and provider title saying 2013. Vision (2002) and
Avengers Icons: The Vision are the same four-issue series; their later appearances and the
repeated 1994 mini remain backward references. The titled What If? stories are the 1989
originals, not the supplied 1977-volume hint. No Surrender remains Avengers (2016) #675-690.
Annual placements and the alternating Worlds Collide chapters follow the source's instructions;
event pointers do not expand the named core ranges.

[Issue #522](https://github.com/raymond-nassar/recap-page/issues/522) tracks West Coast Avengers
Annual (1986) #1, Avengers Spotlight (1989) #23, and Avengers (1998) #1 Rough Cut and #1 1/2.
They remain visible negative-ID placeholders at their canonical positions. Failed fractional
searches are recorded as service errors, not proof of comic absence or Marvel Unlimited
unavailability. The guide is classified `partial` and `other`.

The full source-library review covers 182 other orders: 41 partial relationships, two existing
subsets and 139 with no shared issue. All source-required shared comics remain included.
Metadata hydration reuses 394 pinned payload records, reconstructs six exact mapping-only
identities with unknown optional fields, and adds 93 fresh provider responses. Every reused file
is hashed and field adaptations are explicit; reconstruction is not a fresh HTTP response.
Cover reconstruction uses the provider's `cover` object, retaining pinned URLs rather than
discarding them under an unsupported field name. All synopsis fields remain absent or null,
including nested candidates. No artwork bytes, runtime dependencies or saved-state changes are added.

## Emma Frost source boundary

The [Emma Frost guide](https://www.comicbookherald.com/emma-frost-reading-order/) was retrieved on
2026-09-16 through the final X-Men (2021) #26 in Latest Additions. Its factual ledger preserves
300 source blocks. The selected reading follows 116 Emma Frost cuts instead of their associated
118 collection-content blocks, with 47 collection fallbacks and three standalone issue blocks.
The first cut explicitly identifies Emma's appearances; the broader collection contents remain
evidence rather than a second reading sequence.

The selected sequence preserves 802 whole-issue occurrences: 792 exact originals, one open
metadata gap and nine backward repeats. Its 793 canonical entries honor eleven explicit
before, after, between or deferred-reading placements. The named original one-shots resolve
from exact original-issue evidence, not a series-wide expansion. Generation X Ashcan Edition
remains an unnumbered exclusion, and material from Generation X Collector's Preview is not
promoted to a whole comic. X-Men #25 is not named by the final source and is not inserted.

[Issue #528](https://github.com/raymond-nassar/recap-page/issues/528) retains the owner's complete
219-line series-hint attachment as unverified research context. The metadata provider separates
New X-Men (2001), X-Men (1991), X-Men (2004) and Academy X; the attachment's shared-series
assumption is not used. Annual years resolve to separate original volumes. E Is for Extinction
uses original issues rather than the supplied collection link. The Secret Empire Captain America
#25 resolves to the independently pinned Steve Rogers original. The reviewed Inhumans evidence
pins Uncanny X-Men 15.Inh to issue 48673, whose metadata number is 15; no generic suffix removal
is performed. Source labels and every correction remain in the ledger.

[Issue #529](https://github.com/raymond-nassar/recap-page/issues/529) retains Generation X Annual
(1998) #1 as the remaining visible placeholder after successful exact-year and broad-title
searches found no exact record. The owner selected the standard X-Men: Hellfire Gala (2023) #1
for source position 788 in the
[recorded decision](https://github.com/raymond-nassar/recap-page/issues/529#issuecomment-7679683415).
Provider record 115803 replaces that slot alone, not the vertical Infinity edition 106802.
The packet records the old gap and its exact transition; the original source ledger stays
unchanged. The guide remains `partial` and `other`.

The original source-library report covered 183 other orders: 69 partial relationships, two existing
subsets and 112 without shared issues. The renewed correction report covers 386 current source
orders: 113 partial relationships, two existing subsets and 271 without shared issues.
Independent review `review-gala-bd701c9a` approved every comparison. All source-required shared comics
remain. Original metadata hydration reconstructed 417 pinned payloads and used 374 fresh provider
issue responses; the correction reuses the genuine 115803 receipt recorded for Krakoa. Fifteen
sparse pinned records regain titles and series names from separately pinned exact mapping
facts, and one regains its issue-zero number. Reused files and supplemental fields have explicit
hash provenance; reconstructed records are not fresh HTTP responses. No synopsis prose,
artwork bytes, runtime dependency, origin or saved-state format change is introduced.

Emma's source-file fingerprints normalize CRLF to LF before hashing UTF-8 text so Windows
and Linux verify the same committed content. The originally observed checkout-byte hashes
remain alongside them. Provider-body and source-page hashes are not normalized.

## Doctor Octopus / Otto Octavius source boundary

The [Doctor Octopus guide](https://www.comicbookherald.com/doctor-octopus-otto-octavius-reading-order/)
was retrieved on 2026-09-17. Its full issue-bearing boundary runs from Amazing Fantasy #15
through Amazing Spider-Man (2018) #64. The page has no labeled character cuts or Latest Additions
section: all explicit collection contents and standalone numbered references are retained.
Unnumbered event and guide pointers remain named exclusions rather than inferred miniseries.

The factual ledger preserves 62 blocks and 499 source occurrences: 482 exact original issues,
ten open metadata gaps and seven backward repeats. The checklist publishes 492 canonical entries,
including a visible placeholder for each gap. [Issue #531](https://github.com/raymond-nassar/recap-page/issues/531)
records scope and supplied identity hints; [Issue #532](https://github.com/raymond-nassar/recap-page/issues/532)
tracks the unresolved originals and failed lookups. Series-page existence is not proof of an
individual issue record or Marvel Unlimited availability. The card is `partial` and `other`.

Original publication identities override collection grouping. Rescue is the 2010 one-shot;
the three Arms of the Octopus specials and Wolverine: In The Flesh are all 2013 originals.
The provider gives the All-New X-Men and Superior Spider-Man Team-Up specials Campbell
Interlocking Variant labels within the supplied original-year series. Successful broad searches
return those same single records. Their exact labels and links remain intact rather than inventing
unlabeled IDs or later replacements.

Amazing Spider-Man's 2014 Spider-Verse issues share one ongoing volume. The subsequent
Worldwide collections instead belong to the 2015-launched volume, which the provider labels
2017 despite its first issue's 2015 on-sale date. The source and metadata years remain separately
documented, as do its later legacy numbers. The 1999 relaunch owns the earlier legacy issues,
and the final #64 belongs to the 2018 series. Superior Spider-Man's 2013 and 2018 volumes remain
distinct. Silk #14-17 uses its 2015 ongoing; Prowler retains only the source's #1-5, not an
inferred six-issue run. Spider-Geddon likewise retains the source's #0-4 without adding #5.

The full source-library report compares all 184 prior orders: 27 partial relationships,
two existing subsets and 155 with no shared issues. Every source-required shared comic remains.
Hydration reconstructs 430 exact pinned payloads with explicit field adaptation and portable
LF-normalized source-file hashes, retaining observed raw hashes alongside them. The remaining
52 issue-detail bodies use the shared metadata limiter. Reconstructed records are not fresh
HTTP responses. All new evidence recursively excludes synopsis prose, including nested lookup
candidates. No artwork bytes, runtime dependency, origin or saved-state behavior changes.

## Thunderbolts source boundary

The [Thunderbolts guide](https://www.comicbookherald.com/the-thunderbolts-reading-order/)
was retrieved on 2026-09-28. Its full issue-bearing boundary covers all 37 explicit collection
blocks, from Thunderbolts Classic Vol. 1 through King in Black: Thunderbolts. The frozen selection
preserves every source position, annual, special, material-from qualification and title change.
It does not fill the absent Thunderbolts #51-100 or #132 ranges, and it does not extend beyond
King in Black: Thunderbolts #1-3.

The source contains 258 selected positions. The checklist publishes 257 exact original issues
and one visible placeholder, with no repeated occurrences or excluded issue rows. The unresolved
original is Thunderbolts (1997) #-1 at position 6. Provider series 2296 returned 83 records and
an exact issue search returned 84 records, but neither included #-1. No reprint or collection
was substituted. [Issue #555](https://github.com/raymond-nassar/recap-page/issues/555) records
the guide scope and source approval. [Issue #558](https://github.com/raymond-nassar/recap-page/issues/558)
is assigned to `raymond-nassar` and records the failed lookups for the unresolved original.
Series-page existence is not proof of an individual issue record or Marvel Unlimited availability.
The card is `partial` and `other`.

Source labels remain separate from the provider's original-volume metadata. Incredible Hulk
(1968) #449 resolves to the provider's 1962-started Incredible Hulk series. Amazing Spider-Man
(1963) #565-577 belongs to the 1999 relaunch. Dark Avengers #175-183 belongs to the provider's
2012 Dark Avengers series, and the source's Thunderbolts (2013) #1-32 belongs to the
2012-started Thunderbolts volume. The final three issues retain their King in Black:
Thunderbolts title. The original Thunderbolts #0 and every named annual and one-shot remain
their own issue identities.

At its approval, the full source-library report compared 186 peer orders: 18 independently approved
partial relationships and 168 with no shared issues. Only factual references and project-authored
summaries are retained from the credited guide. No source narrative or artwork bytes are copied,
and no runtime dependency, origin or saved-state behavior changes.

## Nebula source boundary

The [Nebula guide](https://www.comicbookherald.com/nebula-reading-order/) was retrieved on
2026-09-29. Its selected sequence runs from Avengers (1963) #257 through the late Asgardians
of the Galaxy (2018) #6-10 addition. It contains 70 numbered source positions: 69 exact
originals and one closed availability exclusion, with no repeats or open metadata gaps. The
checklist publishes the 69 originals at their source positions without an unreadable placeholder.
[Issue #554](https://github.com/raymond-nassar/recap-page/issues/554) records the scope.

The source's narrower Nebula cuts take precedence over larger collection contents. Numbered
prose selects Silver Surfer (1987) #70-74; the standalone Guardians of the Galaxy Infinite
(2014) #1 is the original issue 50944, not the similarly named 2013 issue. The two published
Nebula (2020) issues are #1 and #2; the final unnumbered series link adds no inferred comics.
Silver Surfer Annual (1988) #5 stays at position 23 in the source evidence but is omitted
from publication under the owner's [closed availability decision](https://github.com/raymond-nassar/recap-page/issues/400#issuecomment-5528556323).

The complete-library report covers all 187 other orders: 24 independently approved partial
relationships retain their shared original comics and 163 have no shared issue. Thunderbolts adds
one verified none relationship; every earlier shared-ID set is unchanged. Approval was renewed
against the measured source fingerprint and integrated library.
A factual ledger separates the page's collected contents from its narrower
selected issues without copying its narrative. The card links and credits Comic Book Herald;
no editorial synopsis, comic image bytes, runtime dependency or saved-state format is introduced.

## Hope Summers source boundary

The [Hope Summers guide](https://www.comicbookherald.com/hope-summers-reading-order/) was
retrieved on 2026-09-28. Its five selected sections contain 264 source positions and 261 canonical
comic identities: 256 exact originals, five open metadata gaps and three backward repeats. The
published Reading List contains the 261 canonical entries once each. The repeat ledger retains
Cable (2008) #21, X-Men: Regenesis (2011) #1 and X-Men: The Onslaught Revelation (2021) #1 at
their later source positions without duplicating any runtime row.

The source's explicit reading directions govern placement. Messiah Complex and Second Coming keep
their cross-title interleaves. Cable King-Size Spectacular stays between Cable #6 and #7.
AVX: Consequences follows Avengers Vs. X-Men, and the Vendetta issues retain the Cable and X-Force
and Uncanny X-Force interleave. Jean Grey #1-6 remains the complete selected collection. The guide
does not infer an issue from the unnumbered 2022 Hellfire Gala collection pointer, and it does not
fill Marauders #6 or Immortal X-Men #6.

The five visible placeholders preserve X-Men Unlimited Infinity Comic (2021) #101-105 at their
exact source positions. A complete 47-record response for its series contains only #100 among
#100-105. No adjacent issue was substituted.
[Issue #563](https://github.com/raymond-nassar/recap-page/issues/563) retains those failed lookups.
Its [owner decision](https://github.com/raymond-nassar/recap-page/issues/563#issuecomment-7679683854)
selects the standard X-Men: Hellfire Gala (2023) #1, provider 115803, for source position 241.
Only that placeholder changes; the original source ledger and every other comic stay unchanged.
[Issue #562](https://github.com/raymond-nassar/recap-page/issues/562) records the guide scope and approvals.

The original complete-library report compared all 188 other source orders. Seventeen partial relationships
and two intentional existing subsets preserve every shared source-required comic; 169 comparisons
have no shared issue. Nebula adds one verified none relationship and every earlier non-none
shared-ID set was unchanged. The renewed correction report covers 386 current source orders:
35 partial relationships, two existing subsets and 349 with no shared issue. It binds Emma's
corrected mapping as a peer; both directions share 104 comics. Independent review
`review-gala-bd701c9a` approved every comparison. The card stays `partial` and `other` and credits Comic Book Herald.

The independent source approvals for
[Emma Frost](../scripts/data/cbh-source-ledgers/emma-frost-reading-order-identity-correction-v1/source-approval.txt)
and [Hope Summers](../scripts/data/cbh-source-ledgers/hope-summers-reading-order-identity-correction-v1/source-approval.txt)
are retained verbatim beside their approved gap-delta plans. Each plan binds its source approval's
UTF-8 bytes with LF line endings, its relationship approval and its exact predecessor files.
The reviewer used stronger-model authority, not owner approval.

Both Gala corrections explicitly authorize a compatible merge to 115803 in the saved-identity
table. Equal read timestamps, notes, ratings and availability overrides collapse; a value present
on only one identity moves unchanged. Any differing value, including two timestamps on the same
day, holds the entire group. An existing 115803 value has no priority. Exact reviewed source
records permit renamed or copied lists and progress left after deletion. Positions, collection
labels and deferred membership stay per list; two group identities in one list hold the group.
Source metadata stays intact and moved source progress is removed in one save, without blending
metadata. Repeated correction does not write again or resurrect cleared values. Both removal
Undo paths settle their buffered identities before saving and retain the buffer on refusal.
They preserve conflicts held before removal while still refusing newly introduced pairs.
Reader restore and startup after complete or cloud restore use the same correction without
rewriting signed backup data during validation. Other groups retain their previous refusal rule.
No new prompt or saved-state format is added.

## Marvel Zombies source boundary

The [Marvel Zombies guide](https://www.comicbookherald.com/marvel-zombies-reading-order/) has
[maintained factual source evidence](../scripts/data/cbh-source-ledgers/marvel-zombies-reading-order.json).
It records the measured source hash and normalization, 17 raw selection blocks across five
separately labeled sections, collection-only references and nine explicit nonselections.
Its 95 numbered source positions resolve to 91 original issues, three visible metadata gaps and
one later repeat of the first Marvel Zombies issue. The
[frozen packet](../scripts/data/cbh-packets/marvel-zombies-reading-order.json) and
[exact mapping](../scripts/data/cbh-mappings/marvel-zombies-reading-order.json) retain their
approved source references and original identities; the
[complete-library relationship report](../scripts/data/cbh-overlaps/marvel-zombies-reading-order.json)
covers all 193 other guides, including eight partial overlaps. A renewed digest-bound independent
review confirms that Silk, Infinity Saga and Hawkeye share no original issue IDs with this guide.

Issue [#590](https://github.com/raymond-nassar/recap-page/issues/590) owns scope and
[#592](https://github.com/raymond-nassar/recap-page/issues/592) tracks the three unresolved
2025 issues. The era card is deliberately partial: unnumbered collection pointers were not
expanded, and the gaps were neither guessed nor omitted. Each published row is a distinct
original, while the later citation of the first original remains provenance only.

## Silk / Cindy Moon source boundary

The [Silk guide](https://www.comicbookherald.com/silk-cindy-moon-reading-order/) was captured on
2026-09-29 UTC from its complete first-party rendered post. The issue-bearing projection covers
13 blocks and 21 ordered series segments across origins (6 positions), solo stories (28) and
team-ups (40). Its 74 selected occurrences are 74 distinct original references with no selected
repeats. The normalized rendered-text SHA-256 is
`2ecec5d22636d8df48cd602c74ba9ffff83a69b267d9a40c564ce64ccee97e5a`; it hashes
the post body text after NFC normalization, Unicode whitespace collapse to one space, and
trimming. The factual heading/selection projection SHA-256 is
`84b2cc98f43b7245134dcd5516b89b6c47c0c995103cc6dfaea244894010761f`.
The maintained source ledger records the normalization and all selected positions without
copying source commentary or artwork.

The checklist retains 67 exact originals and seven visible gaps at source positions 44-50:
original digital *Amazing Spider-Man & Silk: The Spider(Fly) Effect Infinite Comic* #2-8.
Configured provider series 21127 yields only digital #1, issue 57973. An unrelated print edition
cannot stand in for any missing digital chapter. [Issue #568](https://github.com/raymond-nassar/recap-page/issues/568)
is assigned to `raymond-nassar` with the failed lookups; a failed search request is not evidence
that a comic was never published or is unavailable in Marvel Unlimited.

Both 2015 Silk runs remain distinct (series 19661 and 20499), as does the second 2015
Spider-Gwen run (20505). The source's 2015 *Amazing Spider-Man* relaunch #1 belongs to series
20432 despite the provider's 2017 series label. The Spider-Women originals stay in the source's
Alpha, Silk, Spider-Gwen, Spider-Woman, Omega sequence. Later team-ups retain only the
specified *Totally Awesome Hulk* #13-18, *New Agents of Atlas* #1-4 and original
*Agents of Atlas: Pandemonium* #1-4. The last interleave is *Amazing Spider-Man* (2018) #48,
*Sins of Norman Osborn* #1, #49, the Spider-Man story in FCBD 2020 *Spider-Man/Venom* #1,
then #50-55. Unnumbered event pointers, alternate-edition recaps, contextual mentions and
later runs are not extra reading rows. The first original, *Amazing Spider-Man* (2014) #1,
is the cover target (issue 45798).

[Issue #567](https://github.com/raymond-nassar/recap-page/issues/567) records the guide scope.
The full current-library report covers all 190 other guides: eleven partial relationships and
179 without shared issues. The three guides added since the prior relationship approval have
no shared issue IDs; the eleven earlier non-none relationships retain the same shared counts.
The renewed digest-bound coordinator review approves every comparison against this current
library, with its public issue #567 reviewer identity recorded in the mapping. Silk remains a
`partial`/`other` card while the digital metadata gaps are open. No original identity or
publication position was inferred to fill a gap. There is no new runtime dependency, changed
origin, or saved-state change.

## Nova source boundary

The [Nova guide](https://www.comicbookherald.com/nova-reading-order/) was retrieved on
2026-09-29. The complete Richard Rider and Sam Alexander route begins with Nova (1976) #1
and ends with the standalone X-Men Red (2022) #14 under Latest Additions. Its factual ledger
retains the literal collection ranges and all 404 source positions: 369 exact originals,
two open published-original metadata gaps, 30 later whole-issue repeats and three closed
source corrections. The reading list presents the 371 canonical entries once each, with
the two unresolved originals visible and the repeats and corrections absent from the
checklist. [Issue #596](https://github.com/raymond-nassar/recap-page/issues/596) records
the guide scope.

The open originals are Nova (1994) #17 and #18 at positions 141 and 142. The metadata
provider's exact 1994 series contains only #1-16; neither a later relaunch nor a reprint
stands in for the missing records. [Issue #600](https://github.com/raymond-nassar/recap-page/issues/600)
is assigned to `raymond-nassar` with the exact failed lookup. The source's #19 and #20
in that volume, and the cancelled Guardians of the Galaxy (2017) #151, remain recorded
at positions 143, 144 and 354 as closed source corrections, not placeholders for comics
that were never published. The raw #1 To #20 and #146-151 ranges remain in the ledger.

Source directions and independently checked original-volume boundaries select New
Warriors (1990) #43-75, Fantastic Four (1961) #204-206 and #208-214 without #207,
and Champions (2016) #22-27 without an inferred annual. Nova: Origin of Richard Rider
(2009) #1 remains its separately published issue. Guardians of the Galaxy (2013)
#18-23 remains selected with the source's personal avoidance qualification in the
ledger. The source's grouped Worlds Collide and odd/even Guardians collections retain
their own order; unnumbered event links and empty 1999 collection lines do not add
issues. A Free Comic Book Day 2017 source #1 resolves to original issue 62818, numbered
`0` by the metadata provider. Thanos Imperative: Devastation has no year in the source;
its separate provider original is labeled 2010, not the provisional 2011 source working
year. Only cover URLs are retained, not image bytes.

The renewed full-current-library report covers 195 prior lists: 36 partial relationships,
one intentional existing subset and 158 without shared issues. Every
source-required shared original remains selected. The list is credited and linked to
Comic Book Herald, with no copied article narrative, inferred Marvel Unlimited
availability, runtime dependency, origin change or saved-progress format change.

## Greg Pak Hulk source boundary

The [Planet Hulk and Greg Pak Hulk guide](https://www.comicbookherald.com/planet-hulk-reading-order-and-greg-pak-hulk-comics-guide/)
was retrieved on 2026-09-29. Its complete printed factual ledger retains 196 mentions,
including alternative omnibus contents and contextual references. The separately approved
reading route has 112 directed positions: 107 distinct original comics and five later backward
references to World War Hulk #1-5. The checklist publishes each original once in the source's
directed sequence. The existing 15-issue Planet Hulk event draws on a different Comic Book Herald
page and remains its own unchanged Reading List, not a renamed version of this creator route.
[Issue #613](https://github.com/raymond-nassar/recap-page/issues/613) records this guide's scope.

Amazing Fantasy (2004) #15 opens the selected route for the Amadeus Cho story inside the whole
issue; the checklist names the original whole issue and visibly qualifies the story selection.
The Illuminati one-shot follows Incredible Hulk #92, Giant-Size Hulk follows #95, and Savage
World of Sakaar follows Skaar: Son of Hulk #3. The World War Hulk route follows the source's
alternating Hulk and event chapters. The wider omnibus has 29 additional numbered tie-ins
recorded as collection alternatives, not missing metadata or inferred creator-route entries.
The guide does not infer Hercules #116-141, Incredible Hulks #622, Totally Awesome Hulk #5-12
or the contents of linked full events. The source's printed collection typo remains factual
provenance, not a substituted original. Only issue identities, order and cover URLs are retained;
the guide is credited and linked, with no copied article narrative or inferred reader availability.

## Shang-Chi / Master of Kung Fu source boundary

The [Shang-Chi reading guide](https://www.comicbookherald.com/shang-chi-master-of-kung-fu-reading-order/)
was retrieved on 2026-09-29. Its factual ledger retains 375 printed numbered references,
including 74 collection alternatives, without copying the article narrative. The directed
reading route has 302 issue occurrences and four later references back to earlier entries.
The ledger distinguishes the original research positions digest from its materialized
printed occurrences digest: the research position for the printed Iron Fist #72 carried an
identity question that was not a printed issue fact and is absent from the materialized
array. Both hashes use compact UTF-8 JSON with sorted object keys and preserved array order;
the ledger names each array, and the source test rehashes its materialized printed and
selected occurrences, printed crosswalk, and factual blocks without their added block ordinals.
The checklist contains 298 distinct positions: 290 exact original issues and eight marked
metadata gaps. The early eleven-part interleave governs first appearances in the checklist;
Iron Man Annual #4 follows Master of Kung Fu #37. The source's separately named 2021
Legend of Shang-Chi one-shot is included once, without inventing an additional issue range.
[Issue #612](https://github.com/raymond-nassar/recap-page/issues/612) records the guide scope.

The selected page prints Iron Fist (2017) #6-7 and #72-76 for one collected volume. The
[same curator's Iron Fist guide](https://www.comicbookherald.com/iron-fist-reading-order/)
and an [independent listing of that volume](https://leagueofcomicgeeks.com/comic/4105093/iron-fist-vol-2-sabretooth-round-two-tp)
both instead identify #6-7 and #73-77. The corrected checklist names the latter whole
original issues in order and labels the heading with the printed discrepancy; the original
#72-76 text and all five correspondence positions remain in the ledger. This is a correction
to this volume's stated contents, not a claim that #72 is an alias, nonexistent or unavailable.
[Issue #624](https://github.com/raymond-nassar/recap-page/issues/624) retains the evidence.

Original black-and-white magazines, the distinct 1974 special and the six numbered 2002
MAX issues are not replaced by later collected editions. The eight unresolved metadata
positions remain visible: the 1974 magazine #12, the 1974 special, and MAX #1-6. Their
failed identity lookups belong to [#627](https://github.com/raymond-nassar/recap-page/issues/627)
for magazine #12, [#628](https://github.com/raymond-nassar/recap-page/issues/628) for the
special, and [#626](https://github.com/raymond-nassar/recap-page/issues/626) for MAX #1-6. The approved report
compares all 198 published peer guides: 16 partial original-issue overlaps and 182 with
none. Shared originals are retained rather than dropped. The credited list adds no
editorial synopsis, comic image bytes, inferred reader availability or saved-state change.

[Issue #647](https://github.com/raymond-nassar/recap-page/issues/647) corrects rotated
tracking links only. Live issue titles and bodies were checked on 2026-10-21.
The [correction receipt](../scripts/data/cbh-source-ledgers/shang-chi-master-of-kung-fu-reading-order-gap-link-correction.json)
retains the original publication commit, original tracking evidence and chain digests.
Its separate correction review binds the renewed packet, mapping, report and approval
digests without relabeling the historical reviewer or any of the 198 dispositions.
The source selections, reading IDs, eight gap identities, four backward references,
checklist, payload and saved progress are unchanged.

## X-Men: Onslaught source boundary

The [exact Onslaught guide](https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/x-men-onslaught-reading-order/)
was retrieved on 2026-09-29. Its factual ledger preserves 100 printed references across the
three Road to Onslaught volumes, an optional Prelude and four Complete Epic books. The selected
sequence initially had 74 positions: 72 exact original issue identities and two unresolved references.
[Issue #637](https://github.com/raymond-nassar/recap-page/issues/637) records the guide scope;
[Hotshots](https://github.com/raymond-nassar/recap-page/issues/640) and
[Archangel](https://github.com/raymond-nassar/recap-page/issues/641) each retain a placeholder
where their exact original metadata identity could not be established by the bounded lookups.
The initial checklist inferred neither identity nor availability; later owner confirmations are recorded below.

The 22 optional Prelude excerpts remain source provenance, including six references back to
the selected Road; they are not an extra whole-issue pass. Fantastic Four #414 and Avengers
#400 are expressly one-page excerpts, while Sensational Spider-Man #8 remains a selected
whole issue despite its slight story connection. The unverified X-Men Timelines mention is
recorded outside the whole-publication vector; the source's unrelated Swimsuit pointer is not
added. Hotshots and Xavier Institute Yearbook remain qualified reference companions rather
than being silently dropped for not advancing the narrative. The event is placed ahead of
Operation: Zero Tolerance, retaining the distinct 1996 Heroes Reborn Iron Man #6 epilogue.
Only factual provider details, including issue identities, creator credits and cover URLs,
are retained; the source's editorial prose, comic image bytes and inferred reader
availability are not copied.

## Professor X source boundary

The [Professor X guide](https://www.comicbookherald.com/professor-x-reading-order/) was
retrieved on 2026-10-29 from its WordPress record, post 41783, last modified 2024-02-08. Its 35
issue-bearing blocks hash to the digest recorded at the 2026-08-23 intake, so the selection it
offers has not changed since then; only its rendered markup differs. The owner supplied a table of
the guide's Professor X picks with [Issue #981](https://github.com/raymond-nassar/recap-page/issues/981)
and asked for the X-Men stories that continue his story to be offered as their own Reading Lists
rather than copied inside this one. The table's marvel.com links were never opened: its issue IDs
served only as candidate lookup keys.

The published `best-of` spotlight keeps the owner's selection as verified against the page, in the
page's order: the crucial issues the guide names for its Silver Age, Claremont and New X-Men
sections, X-Men: Deadly Genesis #1-6, Uncanny X-Men #475-486, New Avengers: Illuminati #1-5 and
X-Men: Legacy #208-225. That is 58 exact original issues with no source gaps. The page lists
Classic X-Men #31 before Uncanny X-Men #117, so the checklist does too, although the table had them
the other way round. Issue 12433 is Uncanny X-Men (1963) #117, on sale in 1979, although the table's
link for it names a 1981 series. Illuminati is the 2006 to 2007 limited series, not the April 2006
one-shot, and keeps the guide's whole five-issue collection, which the owner confirmed on 2026-10-29
on the Issue. Thirty-nine identities came from pinned payloads and 19 from the configured provider's
series listings, and the provider returned details for all 58 when the order was vendored.

The guide's event collections, its other bonus reads, the alternate-reality section, House of X
and Latest Additions are 20 named exclusions in the
[frozen packet](../scripts/data/cbh-packets/professor-x-reading-order.json), each naming the
Reading List that carries it where one exists. At the owner's direction, six of the follow-ons are
filed as Reading List requests, Issues [#989](https://github.com/raymond-nassar/recap-page/issues/989)
to [#994](https://github.com/raymond-nassar/recap-page/issues/994). The checklist is an ordinary
issue order without collected-edition headings, because two of the guide's crucial picks belong to
no edition the page names. The [source ledger](../scripts/data/cbh-source-ledgers/professor-x-reading-order.json)
records the page digests, the selection blocks, every table row's verification and each provider
listing used.

The complete-library review compared all 254 earlier source orders, later additions and the hidden
Marvel Knights to Planet X parent included. It approved 15 partial relationships and 239 with no
shared issue; none is an exact duplicate or a subset. Six of the partial relationships come only
from New Avengers: Illuminati. One of those is with the Namor guide, whose owner identity updates
now accept this guide's own approved reciprocal review in place of an owner registration. The
Marvel Knights to Planet X overlap matrix gains two pairs, for New X-Men #114-116 and #121.

The Professor X and the X-Men Reading Path starts at this spotlight and continues to X-Men:
Onslaught, Jonathan Hickman's X-Men and Fall of the House of X & Rise of the Powers of X.
Messiah Complex, which the guide also names, stays the first stop of the existing X-Men: Messiah
Complex to Avengers vs. X-Men path, because a stop on two paths would offer two next stops when it
is finished. Age of Apocalypse is not on the path: its last issue, X-Men Prime #1, opens the
Onslaught list, and no two stops on a path may share an issue. The description's closing sentence
honors Sir Patrick Stewart in the wording the owner approved on the Issue.

## Owner-authored MCU Prep: Daredevil: Born Again

[Issue #681](https://github.com/raymond-nassar/recap-page/issues/681) supplies the owner-authored
selection, not a Comic Book Herald Daredevil guide. The original five positions remain in the
[ordered owner ledger](../scripts/data/owner-selections/mcu-prep-daredevil-born-again.json).
The title and creator conflict at position 3 was reported before an identity was chosen. The owner
explicitly said
[Include both](https://github.com/raymond-nassar/recap-page/issues/681#issuecomment-5971677967),
so Bendis's earlier Out collection precedes Brubaker's first volume within that same source
position. It is not a substitute for another selection or permission to publish either complete run.

| Source position | Verified selection | Original comics | Count |
|---|---|---|---|
| 1 | Frank Miller's The Man Without Fear | Daredevil: The Man Without Fear (1993) #1-5 | 5 |
| 2 | Frank Miller's Born Again story arc | Daredevil (1964) #227-233 | 7 |
| 3a | Brian Michael Bendis's Out trade | Daredevil (1998) #32-40 | 9 |
| 3b | Ed Brubaker's The Devil Inside and Out Vol. 1 | Daredevil (1998) #82-87 | 6 |
| 4 | Chip Zdarsky's Know Fear | Daredevil (2019) #1-5 | 5 |
| 5 | Chip Zdarsky's No Devils, Only God | Daredevil (2019) #6-10 | 5 |

The bibliographic records were retrieved on 2026-10-03: the distributor record for
[The Man Without Fear](https://prhcomics.com/book/?isbn=9780785134794),
the [Born Again arc record](https://en.wikipedia.org/wiki/Born_Again_(comics)) and
[seven-issue Artist's Edition review](https://aeindex.org/reviews/david-mazzucchellis-daredevil-born-again-artists-edition/),
the specialist [trade collection index](https://www.manwithoutfear.com/daredevil-tradepaperbacks-and-graphic-novels.shtml),
and distributor records for
[Know Fear](https://www.penguinrandomhouse.com/books/694088/daredevil-by-chip-zdarsky-vol-1-know-fear-by-chip-zdarsky/)
and [No Devils, Only God](https://www.penguinrandomhouse.com/books/694089/daredevil-by-chip-zdarsky-vol-2-no-devils-only-god-by-chip-zdarsky/).
The last distributor record incorrectly prints 2018. Exact issue identities belong to series 26080,
Daredevil (2019), so the typo does not select a different series. Born Again is the seven-issue
namesake arc, not an edition with added #226 or #219. Out includes the trade's Trial of the Century
issues #38-40. Fisk was already mayor before the selected Zdarsky issues, as the earlier
[Mayor Fisk collection review](https://aiptcomics.com/2025/02/05/daredevil-mayor-fisk-tpb-review/)
records; the selected books are not described as his first election or as verified screen adaptations.

The [frozen owner packet](../scripts/data/owner-packets/mcu-prep-daredevil-born-again.json),
[exact mapping](../scripts/data/owner-mappings/mcu-prep-daredevil-born-again.json) and
[overlap report](../scripts/data/owner-overlaps/mcu-prep-daredevil-born-again.json) reuse the
existing provider-configurable evidence and duplicate gates. All 280 earlier visible orders,
including generated chapters, and the retained noncatalog parent were compared: 281 peers,
four relationships and 277 without shared originals. Explicit
[human owner approval](https://github.com/raymond-nassar/recap-page/issues/681#issuecomment-5971795512)
retains all 37 shared comics with the complete Daredevil guide; nine with Iron Fist, #38-40 and
#82-87 of the 1998 series; and nine #32-40 originals with both Marvel Knights to Planet X
chapter 26 and its hidden parent. The companion contains that whole Out chapter but does not
replace it. No exact duplicate is approved. Packet, mapping, report, library and approval digests
bind those dispositions to the measured vector.

The [checklist](../src/data/orders/mcu-prep-daredevil-born-again.md) and
[generated payload](../src/data/mcu_prep_daredevil_born_again.json) publish 37 distinct original
issues in six collection groups. The targeted vendor queried only those 37 exact originals.
There were no unresolved identities or refused issue-detail lookups, and all 37 have provider
reader IDs and cover URLs. Twenty-five records have creator credits; the twelve blank credit
arrays stay blank and are identified in ordered metadata provenance, not filled by inference.
No gap-bundle Issue is required for a failed identity or detail lookup in this publication.
These metadata facts do not claim Marvel Unlimited availability.

Selection credit is `Selected by raymond-nassar for MCU Prep`, and `sourceLicense` remains
`null`. Only factual issue identities were reused from the retained Daredevil mapping; neither its
external guide selection nor its narrative was reused. The fixed CBH companion inventory remains
unchanged. The existing screen-companion surface keeps selected depth, no timeline year, and
no beginner or Character Spotlight classification. Saved-state format, progress, notes and
reader-launch behavior are unchanged. No comic image bytes or third-party synopsis prose are stored.

## Owner-authored MCU Prep companions

**MCU Prep: Deadpool & Wolverine** follows the owner's five selections in
[Issue #680](https://github.com/raymond-nassar/recap-page/issues/680), not the full Comic Book Herald
Deadpool or Wolverine guides. The separate
[source ledger](../scripts/data/owner-mcu-prep-deadpool-and-wolverine-source.json) preserves the
original wording, checked collection facts, exact expansion order, and the owner's approved
correction of the Dead Presidents creator credit to Gerry Duggan and Brian Posehn.

The sequence contains 43 original comics: thirteen Marvel Comics Presents (1988) issues #72-84
for the Barry Windsor-Smith Weapon X serial, six Deadpool (2012) issues #1-6 for Dead Presidents,
six Astonishing X-Men (2004) issues #1-6 for Gifted, Wolverine (2003) #66-72 and the 2009
Giant-Size finale for Old Man Logan, and ten early Deadpool originals from Classic Vol. 1.
The last volume is the delegated single-volume choice, not an expanded Epic Collection or a
mixture with Suicide Kings.

Weapon X supplies story segments from anthology comics; the app opens their original whole issues.
Later deluxe extras are excluded. The owner's proposed film-inspiration and Wade/Logan antagonism
claims remain unverified and are not published as facts. External pages supply bibliography only,
not the selection, source narrative, artwork, or a licence to redistribute Marvel's metadata.
The card credits the owner-authored selection and keeps `sourceLicense: null`.

All 43 issue-detail lookups returned observed HTTP 200 responses, leaving no provider gaps.
The original sealed complete-library report compares 281 peers, including generated chapters and the noncatalog
parent: seven partial relationships and 274 with no overlap, with no exact or subset duplicate.
The [central model disposition](https://github.com/raymond-nassar/recap-page/issues/680#issuecomment-5971938455)
and [portable evidence binding](https://github.com/raymond-nassar/recap-page/issues/680#issuecomment-5972044298),
recorded on 2026-10-03, preserve every shared original and the distinct owner-selected companion.

The [append-only current-library extension](../scripts/data/owner-mcu-prep-deadpool-and-wolverine-current-library-extension.json)
records Thunderbolts*'s 34 originals and the separately identified No Way Home owner's
18 originals, plus Eternals' 24 originals, against this guide's 43. None shares an original with this guide.
Its frozen 285-order snapshot and 284-peer comparisons remain exact historical evidence,
including the later-withdrawn No Way Home selection through its retained packet and payload.
A separate unfiltered check covers the complete active library: 285 descriptors and 284 peers
for each active candidate, including generated children and the hidden parent. Both guides'
original reports, approvals and the extension remain unchanged. The recorded extension is not
an active registry or a new human approval. Current coverage rejects missing peers and newly
meaningful relationships instead of filtering them into the historical cohort.
The equal-sized historical and active cohorts have different membership: the active library
contains the disjoint Daredevil companion instead of the retired No Way Home selection.

All five positions and every expanded comic remain represented in the source ledger, frozen packet,
exact mapping, checklist, and generated payload. Provider gaps, if introduced by a later refresh,
must retain their exact source positions and failed lookups and receive a separately assigned
gap-bundle Issue linked from the guide and delivery PR. They are not permission to substitute an
identity or recast a bibliographic conflict as missing provider metadata.

## Owner-selected No Way Home companion

**Withdrawn from new discovery.** The owner's direction in
[Issue #706](https://github.com/raymond-nassar/recap-page/issues/706) removes only the newer
**Spider-Man: No Way Home (Owner selections)** guide from the active source manifest and
generated catalog. Home, Browse, Storylines and new catalog imports offer only the original
No Way Home guide. Existing imported copies remain usable with their progress, notes,
availability overrides, active selection, collection labels and backups unchanged.
No saved-data migration, deletion or storage-schema change is involved.

[Issue #686](https://github.com/raymond-nassar/recap-page/issues/686) owns the three-position
outline and the archived publication delivered by
[PR #693](https://github.com/raymond-nassar/recap-page/pull/693).
Its retained source ID is `spider-man-no-way-home-owner-selected`. It was published as an
ungrouped MCU Prep screen companion at selected depth, with no timeline or beginner claim.
Its exact payload, checklist, source ledger, mapping and human receipt remain archived in place;
they do not register a hidden or newly importable guide. The existing 17-original Comic Book Herald companion, its payload,
source attribution and `spider-man-no-way-home` saved identity are unchanged. The two
companions share no original comics.

The [owner packet](../scripts/data/owner-mcu-prep/spider-man-no-way-home-owner-selected.packet.json)
preserves every supplied title and rationale in source order, verified collection editions
and excluded larger editions. Research retrieved 2026-10-03 expands Ultimate Spider-Man
Vol. 1: Power and Responsibility to Ultimate Spider-Man (2000) #1-7; the standard Amazing
Spider-Man Vol. 3: Spider-Verse paperback, ISBN 9780785192343, to Amazing Spider-Man (2014)
#9-15; and the standard Big Time paperback, ISBN 9780785146247, to Amazing Spider-Man
(1999) #648-651. The cited Ultimate first-volume bibliography identifies a digital edition,
ISBN 9780785171171, not a paperback. Big Time's legacy numbering label is resolved to
the exact original series, not used to substitute a different volume.

The [mapping](../scripts/data/owner-mcu-prep/spider-man-no-way-home-owner-selected.mapping.json)
records all 18 ordered original identities, their series years and IDs, writers and exact
metadata requests. All 18 detail responses succeeded with launch identities, creator credits
and cover URLs: there are no metadata gaps or unidentified editions in this publication.
Amazing Spider-Man #648 resolves to issue 34135 in series 454, independently of the nearby
numeric IDs for #649-651. No collection ID, invented original, source narrative or image
bytes are stored. The three collection labels remain in the retained payload and already
imported Reading Lists.

The [visible-library approval report](../scripts/data/owner-mcu-prep/spider-man-no-way-home-owner-selected.overlap.json)
compares all 280 previously visible Reading Lists, including generated partition children:
seven partial relationships, 273 without shared originals, and no exact or subset duplicates.
[Explicit owner approval](https://github.com/raymond-nassar/recap-page/issues/686#issuecomment-5971795523)
retains the measured shared originals. The report binds that human authority to the packet,
mapping, library and comparison digests. Standard-edition framing and separate ungrouped
display are coordinator implementation dispositions, not a quoted user edition choice.
The exact original cohort still replays its approved relationships and duplicate checks.
The [withdrawal authority boundary](https://github.com/raymond-nassar/recap-page/issues/706#issuecomment-5976145338),
recorded on 2026-10-04, removes only the inactive selection's live-current relationship veto.
It does not weaken any still-active guide's own relationship-approval gate or let its historical
receipt approve a new relationship.

The active-library contract still unions every current source-manifest payload with every
visible catalog payload, including all generated children and the retained 487-original
hidden Marvel Knights to Planet X parent. Withdrawal removes only this guide from that
active union, not the archived 18-original vector from frozen approval evidence or later-peer
historical replay. The original 280-visible-peer receipt is neither regenerated nor relabeled
as current approval.

The outline's direct-inspiration and returning-villain comparisons remain unverified owner
motivation, not reader-facing adaptation facts. Selection authority is the owner, not Comic
Book Herald, and the existing guide is not replaced. Withdrawal browser proofs use a private installed-Edge
profile and the existing harness's isolated ephemeral server from this worktree. They do not
change the production `127.0.0.1:8787` origin or write to its saved reading progress.

## Owner-authored Eternals selection

The owner supplied three collections for MCU Prep in
[Issue #684](https://github.com/raymond-nassar/recap-page/issues/684). This selection is compiled
for this project, not selected by Comic Book Herald. The
[edition and identity ledger](../scripts/data/owner-mcu-prep/eternals-selections.json) preserves
all three supplied positions, their original wording, factual receipts retrieved on 2026-10-03,
and the expansion into 24 original comics in collection order.

| Owner position | Verified collection | Original comics |
|---|---|---|
| 1 | Eternals by Jack Kirby Vol. 1, digital ISBN 9781302494339 | Eternals (1976) #1-11 |
| 2 | Eternals by Gaiman and Romita Jr., digital ISBN 9781302935191 | Eternals (2006) #1-7 |
| 3 | Eternals Vol. 1: Only Death Is Eternal, ISBN 9781302925475, by Kieron Gillen and Esad Ribic | Eternals (2021) #1-6 |

The supplied third subtitle was To Die Is Glorious. The
[owner-approved correction](https://github.com/raymond-nassar/recap-page/issues/684#issuecomment-5971757650)
names Only Death Is Eternal and does not authorize the complete Gillen run. Kirby's first
volume likewise stops at #11, excluding #12-19 and the Annual. The Gaiman collection is the
seven-issue 2006 miniseries, not the 2008 series or a collection identifier.

The [frozen packet](../scripts/data/owner-mcu-prep/eternals-packet.json) and
[exact mapping](../scripts/data/owner-mcu-prep/eternals-mapping.json) bind the three selections
to original series years and issue identities. All 24 detail lookups succeeded; there are no
metadata gaps, placeholders or dropped source positions. The
[frozen publication-time overlap report](../scripts/data/owner-mcu-prep/eternals-overlap.json) includes
the source orders, hidden partition parent and visible generated children reviewed at publication.
Its sole partial relationship is the six Eternals (2021) issues shared with Thanos, retained in both
lists under [explicit owner approval](https://github.com/raymond-nassar/recap-page/issues/684#issuecomment-5971795544).
The still-active Eternals, Thunderbolts, Deadpool & Wolverine and Daredevil contracts replay their frozen publication receipts
and recheck every current peer without historical exclusions. New peers must share no originals,
and all earlier nonempty relationships must remain unchanged. Changed candidate vectors or
new nonempty relationships need renewed review rather than carrying the old approval forward;
integration does not regenerate any frozen receipt.

The list uses the existing MCU Prep Home/Browse gateway and Storylines shelf. It keeps
`screen-companion`, `selected`, a null timeline and false beginner flag. Adaptation and
film-tone comparisons remain unverified intake wording, not shipped factual claims.
Only factual metadata and cover URLs are pinned, with `sourceLicense: null`; no third-party
editorial narrative or comic image bytes are copied, and saved reading data is unchanged.

## Owner-authored MCU Prep: The Fantastic Four: First Steps

[Issue #701](https://github.com/raymond-nassar/recap-page/issues/701) is the matching owner
selection source. The earlier association with She-Hulk's Issue #699 is retained as a
source mismatch, not a second authority. The
[frozen packet](../scripts/data/owner-mcu-prep/mcu-prep-fantastic-four-first-steps.packet.json)
and [exact mapping](../scripts/data/owner-mcu-prep/mcu-prep-fantastic-four-first-steps.mapping.json)
retain the five owner positions, independent bibliography retrieved on 2026-10-03, canonical
issue facts, original lookup timestamps and response hashes.

| Owner position | Selected boundary | Original count |
|---|---|---|
| 1 | Fantastic Four (1961) #1-6, the owner's explicit excerpt rather than a broader Vol. 1 edition | 6 |
| 2 | Fantastic Four (1961) #48-50, the named Galactus Trilogy | 3 |
| 3 | Imaginauts, ISBN 9780785110637: Fantastic Four (1998) #56 and #60-66 | 8 |
| 4 | Hickman's first volume, ISBN 9780785136880: Fantastic Four (1998) #570-574 | 5 |
| 5 | New Dawn, ISBN 9780785188780: Silver Surfer (2014) #1-5, then whole All-New Marvel NOW! Point One (2014) #1 | 6 |

The 28 originals appear exactly once in that order, with five collection headings and no
provider identity gaps. Offline vendoring reused all 28 successful cached factual captures;
no metadata or bibliography was refetched. Cover URLs and reader IDs exist for every row.
The seven #60-66 rows retain empty provider creator arrays. The #56 cover-only credit is not
promoted to a story credit, and unverified creator leads are not substituted. Director reporting
supports selected influences, not a strict adaptation of all five books; the Hickman evidence
concerns his broader work. The film's Shalla-Bal is not the comics' Norrin Radd, and New Dawn
is described as 2014-era rather than recent. No Slott-specific film-source claim is verified.

The [owner's enumeration ruling](https://github.com/raymond-nassar/recap-page/issues/701#issuecomment-5976175823)
puts original 49846 last at expanded position 28. It is not physical table-of-contents
verification or a separate private receipt. New Dawn selects the Surfer story, but the reader
opens the whole anthology, including its Kamala segment. A guide-owned collection label
states that qualification. There are no per-story IDs, global note edits or separate progress
records for the same original, and no approval of an unpublished Ms. Marvel sibling is implied.

The later [Ms. Marvel reciprocal reference](../scripts/data/owner-mcu-prep/mcu-prep-fantastic-four-first-steps.ms-marvel-reciprocal.json)
now binds that guide's actual independent approval and both live original vectors to the
unchanged First Steps packet, mapping, report and approval. Only their shared original 49846 is
admitted as a new partial relationship. The complete current-peer guard still enumerates every
active guide and rejects any other new nonempty relationship. The reference's recorded
publication cohort remains historical; later disjoint additions do not require rewriting it.

The [publication-time relationship report](../scripts/data/owner-mcu-prep/mcu-prep-fantastic-four-first-steps.overlap.json)
covers all 288 existing active peers: every visible list, all 78 generated chapters and the
retained hidden parent. Actual model review approves seven partial intersections and the
seven-original Imaginauts existing-subset, with 280 no-overlap dispositions and no exact
duplicates. Every shared original remains in both reading contexts. The retired owner-selected
No Way Home payload remains archived and excluded from active discovery; no frozen peer
receipt is regenerated. The child overlap index adds only this guide's seven-original pair.

The existing MCU Prep and Storylines surfaces gain one independent selected-depth companion,
not a Character Spotlight or a new category. The fixed fourteen-source CBH inventory is
unchanged. Attribution is the owner selection, with `sourceLicense: null`; no external narrative,
comic image bytes or runtime dependency is introduced. Reader state, overrides, notes, original-ID
progress, availability states and launch behavior are unchanged. Reader backups retain the
new list through the existing format. Completion and enjoyment belong to the separate existing
history store, remain untouched by importing this guide, and require their separate history backup
for portability; they are not invented fields in a reader backup.

## Owner-authored MCU Prep: Spider-Man: Brand New Day

[Issue #705](https://github.com/raymond-nassar/recap-page/issues/705) supplies three first-trade
selections. The [source ledger](../scripts/data/owner-selections/mcu-prep-spider-man-brand-new-day.json),
[approved packet](../scripts/data/owner-packets/mcu-prep-spider-man-brand-new-day.json) and
[exact mapping](../scripts/data/owner-mappings/mcu-prep-spider-man-brand-new-day.json) retain
twenty intended original positions and nineteen publishable originals. The original research
files remain unchanged from source commit 3178fc805b2e408246cc5332846f3d6405a32fa3.

| Owner selection | Original boundary | Intended / published |
|---|---|---|
| Coming Home | Amazing Spider-Man (1999) #30-35 | 6 / 6 |
| Brand New Day Vol. 1 | Amazing Spider-Man (1999) #546-551, Swing Shift original 20809, and material from Venom Super Special (1995) #1 | 8 / 7 |
| Back to Basics | Amazing Spider-Man (2018) #1-5, then whole FCBD 2018 Amazing Spider-Man #1, original 66474 | 6 / 6 |

Source position 14, selection 2 within-book position 8, remains the source-identified Venom
Super Special original 59715 under open assigned [Issue #707](https://github.com/raymond-nassar/recap-page/issues/707).
The nonempty gap ledger retains its original HTTP 404 and unsuccessful exact-title and broader
search receipts. The published checklist has no checkbox or invented placeholder for that
unresolved original. A neighboring special, collection or guessed identity is not substituted.
This is a metadata gap, not an assertion that the comic is unavailable on Marvel Unlimited.

The [delegated enumeration ruling](https://github.com/raymond-nassar/recap-page/issues/705#issuecomment-5976584920)
keeps 66474 last at source position 20 and published position 19. Publisher enumeration is not
physical page-order verification. The selected bonus stories open their whole original comics,
including other material; the collection labels keep that qualification local to this guide.
The exact Venom sub-story title remains unverified, and Back to Basics' conflicting 136/152-page
records do not expand its five-issue core. The 2018 run is the newest of the three selected starts,
not the current run, and no direct film-adaptation claim or omitted reset story is promised.

On 2026-10-06, nineteen authorized exact-detail requests supplied genuine cache records for the
published originals. Each identity and raw-response hash matched its preserved earlier receipt.
Earlier dates and hashes remain unchanged, and fresh captures are labelled fresh. Offline
single-target vendoring used those records without searches, bibliography or series requests,
source14 retries, or cover-byte downloads. All nineteen rows have cover URLs and digital IDs;
originals 43128 and 43132 retain empty provider creator arrays rather than invented credits.

The [publication-time full-library report](../scripts/data/owner-overlaps/mcu-prep-spider-man-brand-new-day.json)
covers 289 existing descriptors, including all 78 generated children and the retained hidden
parent. Actual central model review approved five partial intersections and 284 no-overlap
pairs, with no exact duplicates or subset relationships. The shared Coming Home originals stay
in both contexts, including six of the seven originals in Marvel Knights chapter 07. Only that
new pair is added to the mutable child index; frozen peer reports and receipts remain unchanged.

The guide is one independently discoverable selected-depth MCU Prep choice, credited to
raymond-nassar with `sourceLicense: null`. The fixed fourteen-source CBH inventory, other guide
vectors, retired owner No Way Home archive, runtime dependencies, storage schema, origin,
availability model and reader launch semantics are unchanged. Existing saved lists, shared
original-ID progress, notes and overrides remain intact. Reader backups retain an imported guide
through the existing format. Completion and enjoyment history remains separate and still needs
its own history backup for portability; it is not added to reader backups.

## Owner-authored MCU Prep: She-Hulk: Attorney at Law

[Issue #699](https://github.com/raymond-nassar/recap-page/issues/699) supplies three literal
owner selections. The [source ledger](../scripts/data/owner-selections/mcu-prep-she-hulk.json),
[approved packet](../scripts/data/owner-packets/mcu-prep-she-hulk.json), [exact mapping](../scripts/data/owner-mappings/mcu-prep-she-hulk.json)
and [local checklist](../src/data/orders/mcu-prep-she-hulk.md) preserve thirteen original comics
in the owner's order. The three earlier unsealed draft files remain byte-exact historical inputs,
now included alongside the delivery evidence rather than required from a private directory.

| Owner selection | Original boundary | Originals |
|---|---|---|
| Savage She-Hulk, Stan Lee and John Buscema | The Savage She-Hulk (1980) #1 only, original 15256 | 1 |
| Single Green Female, Dan Slott | She-Hulk (2004) #1-6 | 6 |
| Law and Disorder, Charles Soule | She-Hulk (2014) #1-6 | 6 |

The [delegated scope ruling](https://github.com/raymond-nassar/recap-page/issues/699#issuecomment-5976082382)
settles the unqualified Savage wording as the named creators' single origin, not the full run
or an invented collected edition. It is coordinator authority under autonomous delegation,
not a separate human-reviewed receipt. The earlier pointer to Fantastic Four Issue #701
remains mismatch provenance only.

Bibliography retrieved on 2026-10-03 and 2026-10-04 identifies the subtitle-specific paperback
boundaries rather than their wider Complete Collections. Single Green Female's ISBN
9780785114437 has a 2004 physical library record and a 2007 same-ISBN bookseller record;
its precise printing day is not asserted. Law and Disorder's ISBN 9780785190196 is the 2014
first trade. Independent library credits identify Javier Pulido on #1-4 and Ron Wimberly on
#5-6. Those facts remain separate from seven empty origin/Slott provider creator arrays and
the differing provider art-role labels. Soule stays selected without an absolute latest-run,
direct-adaptation or verified TV fourth-wall attribution claim.

On 2026-10-06, thirteen authorized exact-detail requests supplied genuine request-bound cache
records. All identities and canonical response hashes matched the retained original receipts,
whose dates and hashes remain unchanged. One offline single-target vendor run emitted all
thirteen originals with cover URLs and digital IDs, no gaps and no placeholders. No searches,
series or bibliography refetches, image bytes or external narrative were used. Six Slott provider
Unlimited dates predate the service's launch and remain unreliable metadata, not availability promises.

The [publication-time full-library report](../scripts/data/owner-overlaps/mcu-prep-she-hulk.json)
binds actual post-refresh descriptions and all 290 existing descriptors, including 78 generated
children and the hidden parent. Actual independent central GPT-6 Astra review approved one
partial intersection and 289 pairs without shared originals, with no exact or subset relationships.
The 1,149-original Hulk-family guide shares the Savage origin and six Slott originals; this compact
route adds six distinct 2014 originals. Both full vectors and original-ID progress remain intact.
Frozen peer receipts are not rewritten, and a later meaningful relationship requires new authority.

The guide is one selected-depth MCU Prep choice credited to raymond-nassar with
`sourceLicense: null`, inserted after Brand New Day and before Agents of Atlas without reordering
the existing sources. The fourteen-entry CBH companion inventory, prior payloads and retired
owner No Way Home archive remain unchanged. No runtime dependency, saved-data schema, app origin,
availability state or reader launch behavior changes. Existing lists, notes, overrides and shared
read flags survive import and reload. Reader backups retain the imported guide through the existing
format; completion and enjoyment history remains separate and still needs its own history backup.

## Owner-authored MCU Prep: Ms. Marvel

[Issue #702](https://github.com/raymond-nassar/recap-page/issues/702) supplies three owner
selections. The earlier association with Guardians Issue #700 remains mismatch evidence,
not a second source authority. The [source ledger](../scripts/data/owner-selections/mcu-prep-ms-marvel.json),
[approved packet](../scripts/data/owner-packets/mcu-prep-ms-marvel.json),
[exact mapping](../scripts/data/owner-mappings/mcu-prep-ms-marvel.json) and
[local checklist](../src/data/orders/mcu-prep-ms-marvel.md) preserve all eighteen originals
in three six-original groups. The three earlier hyphen-named drafts remain unchanged
historical inputs rather than private prerequisites for public checks.

| Owner selection | Verified edition | Ordered originals |
|---|---|---|
| No Normal | 2014, ISBN 9780785190219 | Ms. Marvel (2014) #1-5, then whole All-New Marvel NOW! Point One (2014) #1, original 49846 |
| Generation Why | 2015, ISBN 9780785190226 | Ms. Marvel (2014) #6-11 |
| Ms. Marvel by Saladin Ahmed Vol. 1: Destined | 2019, ISBN 9781302918293 | Magnificent Ms. Marvel (2019) #1-6 |

The [delegated enumeration ruling](https://github.com/raymond-nassar/recap-page/issues/702#issuecomment-5976082380)
places Point One at source position 6 after the five solo originals. It is coordinator authority
under autonomous delegation, not physical paperback chapter-order verification or a separate
human-reviewed receipt. The collection selects Kamala's story, but opening original 49846
opens the entire anthology, including unrelated stories. The collection label keeps the
qualification local to this guide. First Steps retains its separate Surfer qualification on
the same original at position 28. There is one original ID and shared read state, with no
story-specific progress or global user-note changes. Sketchbook, process and variant artwork
remain explicit non-issue supplements rather than invented comic rows.

The retained bibliography distinguishes Wilson's two first trades from Ahmed's Destined
selection. Jacob Wyatt, also credited as Jake Wyatt, draws #6-7; Adrian Alphona draws #8-11.
Ahmed and Minkyu Jung are the selected 2019 creators, without asserting a precise printing
day. Provider role labels remain factual captures rather than invented corrections. The
guide does not claim a first-ever appearance, an identical television origin, direct adaptation
of the whole collections, a current ongoing run or a latest-run ranking.

On 2026-10-06, eighteen authorized exact-detail requests supplied genuine request-bound cache
records. All identities and raw-response hashes matched the preserved historical receipts;
the earlier dates and hashes remain unchanged and the new observations are labelled fresh.
Offline single-target vendoring emitted eighteen resolved originals, with cover URLs and
digital IDs on every row, no placeholders and no gaps. No searches, series or bibliography
refetches, image-byte downloads or third-party descriptions were used. Provider Unlimited
dates remain unreliable metadata rather than promises of reading availability.

The [publication-time full-library report](../scripts/data/owner-overlaps/mcu-prep-ms-marvel.json)
binds actual post-refresh descriptions and all 291 existing descriptors, including 78 generated
children and the hidden parent. Actual independent central approval covers three partial
relationships and 288 pairs without shared originals, with no exact duplicates or subset
relationships. The Captain Marvel/Ms. Marvel guide shares eleven solo originals, the broader
Kamala guide shares seventeen, and First Steps shares only anthology 49846. Both broader
guides and the frozen First Steps evidence remain intact; a reference-only reciprocal
supplement binds the new approval without manufacturing another receipt.

The guide is one independent selected-depth MCU Prep choice credited to raymond-nassar,
with `sourceLicense: null`, a null timeline and false beginner flag. It is inserted after
She-Hulk and before Agents of Atlas, preserving prior relative order. The fixed fourteen-source
CBH inventory, other guide vectors and retired owner No Way Home archive are unchanged.
No runtime dependency, saved-data schema, app origin, availability state or reader-launch
behavior changes. Existing lists, shared read flags, notes and overrides survive import and
reload. Reader backups preserve the imported guide in the existing format; completion and
enjoyment history remains separate and needs its own history backup for portability.

## MCU Prep description refresh

[Issue #731](https://github.com/raymond-nassar/recap-page/issues/731) replaces the
descriptions of ten existing MCU Prep guides with the owner's warmer wording,
minimally corrected to describe their actual selections. The curated manifest
owns the current copy; the generated catalog and pinned import headers carry
the same text. Catalog regeneration uses pinned data without new metadata
requests or snapshot dates. The Thunderbolts minus-one gap and First Steps
whole-anthology qualification remain explicit. Brand New Day already had its
requested copy and is unchanged, as are the other unselected MCU choices.

The [editorial revision record](../test/fixtures/mcu-prep-description-refresh.json)
binds the exact before/after descriptions to their original committed entries
and payload fingerprints. It is not a new source or relationship approval.
Test-only historical reconstruction requires the exact current wording before
restoring only the recorded old description for frozen comparisons. Original
source, packet, mapping, report and approval files remain unchanged. Current
library comparisons still include every active source and generated child and
still reject newly meaningful relationships without review.

Cards show the new first sentence, Preview shows the full description, and new
imports save the new text. Existing saved-list descriptions are not migrated
or rewritten. Selected comics, collection groups, source attribution, shared
read progress, notes, overrides and separate completion/enjoyment history are
unchanged. The original active No Way Home guide remains the selected target;
the retired owner-selected guide remains archived and absent from discovery.

### Reading-benefit editorial revision

[Issue #811](https://github.com/raymond-nassar/recap-page/issues/811) refreshes all thirty
MCU Prep descriptions in its original scope. None of those thirty was left unchanged.
VisionQuest, added independently afterwards, is outside that copy scope. Each opening explains
the selected character or storyline and its viewing context; Preview expands on the actual comics.
This is context, not a claim that every listed comic inspired the adaptation. For example,
Age of Ultron distinguishes the shared title from the film's plot, and Shang-Chi distinguishes
later comics from the earlier film.

The canonical [editorial revision](../scripts/data/mcu-prep-description-revision.json)
binds exact before/after copy, unchanged payload metadata and the originating source commit.
Run `node scripts/refresh-mcu-descriptions.mjs`, then
`npm run vendor -- --catalog-only` to reproduce current outputs without metadata requests.
The emitter checks the reviewed scope, identities, known copy and non-description payload
fingerprints before atomic publication. It accepts an exact already-applied revision.
Unknown copy or changed comics stop the update instead of silently overwriting them.

This is an editorial layer over the original source approvals, not a replacement approval.
Signed source ledgers, packets, mappings, reports, delivery fixtures and the immutable #731
record retain their original bytes. Historical checks reverse only the recorded copy changes
and restore withdrawn peers only for their publication cohorts. Separate checks continue
to require exact current copy and the complete active library.
No saved-data migration occurs: existing descriptions remain personal saved values; fresh
imports receive the new recommendations. Comic identities, order, gaps, collection groups,
dates, covers and source attribution are unchanged.

### Marvel Multiverse withdrawal

The same owner's [Issue #811](https://github.com/raymond-nassar/recap-page/issues/811)
removes Marvel Multiverse from the active manifest, MCU associations, generated catalog and
rated-guide index. It is no longer offered for new discovery or import.
The archived payload, checklist, source inventory and signed overlap evidence are retained
as historical records, not active registrations.

Saved lists contain their own comic snapshots and do not require catalog membership to load.
Withdrawal does not delete a saved list, rewrite its description, or remove its two originals.
The isolated `mcu-prep-descriptions` browser scenario exercises a previously saved copy,
Library reopening, read editing, reload and reader-backup round trip, with a deferred issue,
notes, an override, unrelated progress and separate completion/enjoyment history preserved.
Completion/enjoyment history remains a separate backup, as before.

## Owner-authored MCU Prep: Captain America: Brave New World

[Issue #704](https://github.com/raymond-nassar/recap-page/issues/704) supplies three
named first-volume selections in owner order. The
[source ledger](../scripts/data/owner-selections/mcu-prep-captain-america-brave-new-world.json),
[approved packet](../scripts/data/owner-packets/mcu-prep-captain-america-brave-new-world.json),
[exact mapping](../scripts/data/owner-mappings/mcu-prep-captain-america-brave-new-world.json)
and [local checklist](../src/data/orders/mcu-prep-captain-america-brave-new-world.md)
preserve nineteen distinct originals in seven/six/six. The three earlier dot-named
research drafts remain byte-exact private evidence, not published or required by
public checks. The public source and mapping contain the accepted facts.

| Owner selection | Reference paperback | Accepted originals |
|---|---|---|
| Hulk Vol. 1: Red Hulk, Jeph Loeb | 2009, ISBN 9780785128823 | Hulk (2008) #1-6, then whole Wolverine (2003) #50, original 5815 |
| All-New Captain America Vol. 1: Hydra Ascendant, Rick Remender | 2016, ISBN 9780785192329 | All-New Captain America (2014) #1-6 |
| Captain America: Sam Wilson Vol. 1: Not My Captain America, Nick Spencer | 2016, ISBN 9780785196402 | Captain America: Sam Wilson (2015) #1-6 |

Red Hulk's corresponding Premiere hardcover is the distinct 2008 edition,
ISBN 9780785128816. Hydra Ascendant's corresponding hardcover is the distinct
2015 edition, ISBN 9780785193760. Dated library, publisher-enumeration and other
bibliographic receipts stay in the ledger, with their original hashes and raw
creator-credit caveats, including the catalog spelling "McGuiness, Ed".
The accepted enumeration is not independently verified physical contents-page order.

Red Hulk selects the Puny Little Man backup from Wolverine #50, not its unrelated
lead material. Source position 7 nevertheless links the full original Wolverine
(2003) #50. Opening it opens and records progress for that whole issue. The
selected-backup qualification stays in this guide's checklist and provenance;
there is no per-story ID, injected user note, special progress record or global
metadata/creator override.

The first Hulk collection introduces the Red Hulk mystery without revealing Ross
or supplying his later origin. The Remender trade starts with Sam already carrying
the shield rather than including the actual handoff. Spencer's selected first
volume is preserved without replacing it with a newer series. Supplied origin,
handoff, recency and direct-film-source claims remain corrected or unverified
provenance, not verified published claims. Neither Hulk #22/#23, Captain America
(2012) #25 nor unselected prelude or later-volume material is added.

On 2026-10-07, nineteen authorized exact-detail requests supplied genuine complete
request-bound cache records, including the new canonical 5815 metadata. Every raw
response digest matched its preserved 2026-10-04 receipt and no canonical facts
changed. The original dates and hashes remain unchanged; private payload projections
were not represented as raw provider responses. Single-target cache-only vendoring
emitted nineteen resolved rows with cover URLs and digital IDs on every row, no gaps
and no placeholders. Only factual projections are published: descriptions remain
null, comic image bytes are not copied, and provider Unlimited dates do not establish
reading availability.

The [publication-time complete-library report](../scripts/data/owner-overlaps/mcu-prep-captain-america-brave-new-world.json)
binds the actual post-Ms. Marvel descriptions and all 292 existing descriptors,
including 78 generated children and the hidden partition parent. Actual independent
central model authority approves 289 pairs without shared originals and three partials:
the broader Sam Wilson route shares all twelve Remender/Spencer originals, the Hulk
route shares six Hulk originals, and World War Hulk: Aftersmash shares those same six.
There is no exact duplicate or subset. None of the broader routes or event guide is
replaced, and the frozen First Steps/Ms. Marvel approval and reciprocal reference
remain unchanged. This source/data authority is not a human receipt or formal code review.

One selected-depth MCU Prep card is inserted after Ms. Marvel and before Agents of
Atlas, credited to raymond-nassar, with `sourceLicense: null`, null timeline and false
beginner flag. The fixed fourteen-record CBH inventory, prior payloads and retired
owner-selected No Way Home archive remain intact. Runtime dependencies stay at zero.
The origin, five availability meanings, synchronous separate reader launch and
reader schema 3 are unchanged.

Preview leaves both saved reader and separate history values untouched. Additive
import preserves prior lists, original-level read timestamps, notes, overrides and
list deferral while adding the new list. Existing reader backups retain the imported
guide in their current format. Completion/enjoyment remains separate in
`mrt.list-history.v1`: a reader backup alone does not portably carry it, so the separate
history backup is required. Older builds that support the existing reader format can
retain imported originals; they do not gain this bundled catalog choice until updated,
and unsupported older completion-history behavior is not a downgrade guarantee.

## Owner-authored MCU Prep: Guardians of the Galaxy

[Issue #700](https://github.com/raymond-nassar/recap-page/issues/700) supplies four
named selections in owner order. The
[self-contained factual source](../scripts/data/owner-selections/mcu-prep-guardians-of-the-galaxy.json),
[approved packet](../scripts/data/owner-packets/mcu-prep-guardians-of-the-galaxy.json),
[exact mapping](../scripts/data/owner-mappings/mcu-prep-guardians-of-the-galaxy.json)
and [local checklist](../src/data/orders/mcu-prep-guardians-of-the-galaxy.md)
preserve 28 distinct originals in eleven/six/six/five. The private research originals
remain unchanged; public provenance retains their names, hashes and byte counts,
not executable private paths or a requirement to open them.

| Owner selection | Accepted boundary | Edition |
|---|---|---|
| Annihilation: Conquest | Prologue (2007) #1, Star-Lord (2007) #1-4, then main Conquest (2007) #1-6 | Explicit formation-focused owner compilation, not a trade, complete event or omnibus; no invented ISBN |
| Guardians of the Galaxy Vol. 1: Legacy | Guardians of the Galaxy (2008) #1-6 | 2009 paperback, ISBN 9780785133384; not the twelve-original Complete Collection |
| Rocket Raccoon Vol. 1: A Chasing Tale | Rocket Raccoon (2014) #1-6 by Skottie Young | 2015 paperback, ISBN 9780785190455 |
| Guardians of the Galaxy by Al Ewing Vol. 1: Then It's Us | Guardians of the Galaxy (2020) #1-5 | 2020 collection, ISBN 9781302920753 |

The dated bibliography was retained from 2026-10-03 rather than represented as
fresh research. Google Books and AbeBooks report six originals for the Ewing
collection; the accepted final five-original boundary follows the independently
recorded League of Comic Geeks and Comic Book Herald enumerations. The discrepancy
remains explicit, without adding #6 or inventing an explanation for it. Collection
edition years are separate from original issue on-sale dates; unverified exact
collection publication dates are not inferred.

The provider titles `ANNIHILATION: CONQUEST PROLOGUE 1` and
`Annihilation: Conquest - Starlord` are recorded aliases of the bibliographic
titles, with their exact series IDs, years, issue numbers and original IDs
unchanged. Provider credits omit writer roles for the prologue and the six Rocket
originals. Independently supported authorship remains bibliography, not a rewrite
of the sparse provider arrays.

The supplied motivations are owner framing, not verified film, chronology,
recency or availability claims. Conquest develops a precursor squad, not a
guaranteed match for the film roster. The Ewing selection is not called the latest
run or a verified High Evolutionary source for the third film. No substitute run,
extra tie-in or researched-but-unselected original is added.

Cache qualification found 28 retained factual projections but no genuine complete
response records for the selected originals. On 2026-10-07, one authorized exact
issue-detail request per original supplied 28 complete HTTP 200 response records,
with no retries or other metadata, bibliography or image requests. Every recovered
body's factual projection agrees with its historical counterpart. Historical dates
and digests remain separate from the new response receipts. Cache-only vendoring
publishes 28 resolved rows, no gaps or placeholders, and cover URLs rather than
image bytes. Provider descriptions remain null; cached digital IDs and Unlimited
dates do not establish reading availability.

The [complete-library comparison](../scripts/data/owner-overlaps/mcu-prep-guardians-of-the-galaxy.json)
covers all 293 earlier descriptors: 215 source orders, 292 visible cards,
78 generated children and one hidden partition parent. Actual independent parent
model review approves eight partial relationships and the zero-shared-original
policy covers the other 285. There is no subset or exact duplicate.

| Existing guide | Shared selected originals |
|---|---|
| Adam Warlock | Six Legacy originals |
| Annihilation: Conquest | All eleven selected Conquest originals |
| Ultron best-of | The prologue and six main Conquest originals |
| Groot | Four Star-Lord, six Legacy and six Rocket originals |
| Guardians of the Galaxy | Six Legacy and five Ewing originals |
| Nova | Five Ewing originals |
| Rocket Raccoon | Six Legacy originals |
| Star-Lord | Six Legacy originals |

This is source, insertion and relationship authority, not human sign-off or a
formal code review. The selected-depth MCU Prep card follows Brave New World and
precedes Agents of Atlas, credits raymond-nassar and uses original 21268 for its
representative cover URL. Existing event and broader character routes remain
available. The frozen First Steps/Ms. Marvel approval and reciprocal reference,
the fourteen-record CBH inventory and the retired No Way Home archive are unchanged.

Preview leaves reader and separate history values unchanged. Additive import
preserves existing lists, original-level read timestamps, notes, overrides and list
deferral; shared originals keep shared progress. Reader backups retain the imported
guide in the existing reader schema. Completion and enjoyment remain separate in
`mrt.list-history.v1` and require the separate history backup for portable recovery.
Compatible older builds retain imported originals but do not gain this bundled
catalog choice until updated; this is not a promise of older completion-history
support. No migration, origin change or runtime dependency is introduced.

## Owner-authored MCU Prep: Agatha All Along

[Issue #703](https://github.com/raymond-nassar/recap-page/issues/703) and its
[owner correction](https://github.com/raymond-nassar/recap-page/issues/703#issuecomment-6011367864)
select three groups with twelve intended original positions. The
[self-contained factual source](../scripts/data/owner-selections/mcu-prep-agatha-all-along.json),
[approved packet](../scripts/data/owner-packets/mcu-prep-agatha-all-along.json),
[exact mapping](../scripts/data/owner-mappings/mcu-prep-agatha-all-along.json)
and [local checklist](../src/data/orders/mcu-prep-agatha-all-along.md) preserve
seven readable originals and five explicit missing positions. The corrected
handoff is a derived rendering of the original selections and actual correction,
not byte-identical original owner Markdown. Its receipt and the names, byte counts
and hashes of thirteen unchanged private research originals remain public facts;
no private path or external artifact access is needed to interpret the source.

| Owner selection | Intended originals | Published originals |
|---|---|---|
| Fantastic Four by Lee/Kirby: Agatha Harkness introduction | Fantastic Four (1961) #94 | One whole original, ID 13304 |
| Scarlet Witch by Steve Orlando Vol. 1: The Last Door | Scarlet Witch (2023) #1-5, then Scarlet Witch Annual (2023) #1 | Six whole originals, IDs 97133, 97135, 97136, 97137, 97138 and 109670 |
| House of Harkness Infinity Comic (2024) #1-5 | Five selected episodes at source positions 8-12 | None; all five remain explicit metadata gaps |

The retained bibliography was retrieved on 2026-10-03. The Last Door is ISBN
9780785194743, on sale August 29, 2023, with 168 pages and the six originals above.
That edition date is separate from original comic publication dates. The sequence
is the accepted collection expansion, not an independently verified physical table
of contents. Orlando remains selected; the earlier witches-road wording does not
authorize substituting James Robinson. Fantastic Four #103 and a full Lee/Kirby
trade are not selected.

The owner's replacement resolves the former Darkhold Diaries bibliography hold
without rewriting it or turning it into a provider gap.
[Independent reporting](https://comicbook.com/comics/news/marvel-agatha-house-of-harkness-comic-scarlet-witch-magic-boarding-school/),
retrieved on 2026-10-05, supports the real House of Harkness digital comic,
Preeti Chhibber/Jodi Nishijima credits and alternate-universe school-rival premise.
It does not verify the five supplied provider-ID associations or a direct
television tie-in.

[Gap #728](https://github.com/raymond-nassar/recap-page/issues/728) remains open
and assigned to the owner. The supplied associations 121656, 121657, 121658,
121659 and 121660 each returned HTTP 404 at 2026-10-06T06:50:25Z. Their distinct
millisecond timestamps, raw response hashes, request URLs and supplied publisher
links remain in source, packet and mapping provenance. None was retried, promoted
to an exact mapping or replaced. No provider series, canonical detail or cover
data is invented. The third group is missing from the readable rows, not silently
deleted or represented by placeholders; the reader description discloses it.

Cache qualification found factual projections but no complete responses for the
seven readable originals. One authorized exact detail request per original on
2026-10-07 recovered seven HTTP 200 responses. Every raw response hash and factual
field matched its historical observation. Historical dates and hashes remain
distinct from the new acquisition receipts. No other provider, bibliography,
publisher-page or image request was made. Cache-only vendoring retains provider
dates, sparse creator roles and Fantastic Four #94's zero page count; the existing
cover normalization supplies the emitted URL representation without rewriting
raw metadata. Comic narratives and image bytes are not published. Digital IDs and
Unlimited dates do not establish current availability.

The [complete-library report](../scripts/data/owner-overlaps/mcu-prep-agatha-all-along.json)
covers all 294 earlier descriptors, including 78 generated children and the hidden
partition parent. Actual independent parent model authority approves two partials:
the broader Agatha guide shares 13304 and 109670, and the broader Fantastic Four
guide shares 13304. The other 292 comparisons have no shared original. Missing
Harkness associations contribute no invented overlap. This is source, insertion
and relationship authority, not human sign-off or formal code review.

One selected-depth MCU Prep choice follows Guardians and precedes Agents of Atlas,
credits `Selected by raymond-nassar for MCU Prep`, retains `sourceLicense: null`
and uses original 13304 for its representative cover URL. Existing broader guides,
the frozen First Steps/Ms. Marvel reciprocal authority, the fourteen-record CBH
inventory, the active seventeen-original No Way Home list and its retired
eighteen-original archive remain unchanged.

Import is additive and shares progress through the seven original IDs. Existing
lists, read timestamps, notes, overrides and list deferral are preserved. Reader
backups retain imported originals in the existing schema; completion and enjoyment
remain in separate history storage and need the separate history backup for
portable recovery. Compatible older builds retain imported originals but do not
gain this bundled catalog choice until updated. No older completion-history
support, migration, origin change or runtime dependency is implied.

## MCU Prep screen-release organization

[`src/data/mcu-prep.json`](../src/data/mcu-prep.json) is separately authored discovery metadata,
not a reading-order payload or an output of the catalog generator. It records exact existing
guide IDs, explicit screen-release associations, titles, phases, movie/series format, release
dates, released/scheduled status, and sources with retrieval dates. It contains factual release
metadata, not movie artwork, comic images, synopses or copied guide prose.

The owner supplied combined movie and Disney+ series/season input and approved one discovery
card per guide at its earliest explicitly associated release. The original supplied input is
retained separately from verified facts in the feature evidence; it is not treated as a verified
or exhaustive release database. Only releases associated with published guides are included.
The feature scope and acceptance criteria are in
[#743](https://github.com/raymond-nassar/recap-page/issues/743).

Dates use U.S. theatrical releases and the first U.S. Disney+ episode of a listed series or season,
not world premieres, finales or the viewer's local timezone. Source tables were checked on
2026-10-08: [MCU films](https://en.wikipedia.org/wiki/List_of_Marvel_Cinematic_Universe_films)
and [MCU television series](https://en.wikipedia.org/wiki/Marvel_Cinematic_Universe_television_series).
The [Disney+ Agatha announcement](https://press.disneyplus.com/news/disney-plus-agatha-all-along-trailer-and-key-art)
confirms its U.S. evening premiere. The
[Avengers schedule report](https://variety.com/2025/film/news/avengers-delayed-doomsday-secret-wars-december-1236407485/)
corroborates the two scheduled films. Those source records also carry the retrieval date in the
registry. No Marvel publisher pages were scraped.

Secret Wars deliberately retains the owner's year-only 2027 precision, even though the checked
schedule source names a full date. Scheduled status is explicit and never becomes a release claim
merely because a date passes. A year-only entry follows fully dated entries in the same year
before newest-first reversal, without assigning it a fabricated calendar day.

The Guardians guide is associated with the original title-matching movie, not inferred sequels.
What If and Daredevil are associated with the first supplied seasons, not all later seasons.
The former general Marvel Multiverse recommendation had no single release assignment and has
since been withdrawn. Any future unassigned guide would remain visible after the phase sections
in either direction; search includes ordinary catalog
titles and characters. Multi-release guides retain one identity and expose every associated title.
The catalog, comic vectors, source credit, imported list fields, progress and backups remain unchanged.

## Official MCU tie-ins in MCU Prep guides

The owner set the selection rule: official MCU-continuity comics and official screen adaptations,
digital-only works included, are appended to existing guides under "Official MCU tie-ins". Every
original comic keeps its position, so each original list is an unchanged prefix of the new one.
[Revision 1382264625 of the MCU tie-in comics index](https://en.wikipedia.org/w/index.php?oldid=1382264625),
read once on 2026-11-21, was used only to discover candidate titles; no article prose was copied.
Each added issue was confirmed by an exact lookup in the metadata API described above. The
approved offline export supplied exact app viewer links for 43 of the 47 added issues.

Fifteen guides gained 48 placements of 47 distinct issues. Infinity War Prelude #1 is in both the
Civil War and the Infinity War and Endgame guides, because it opens inside Civil War before turning
to that film's aftermath. Captain America: The First Avenger already held First Vengeance #1 to #4,
which stay where they were. The other four added issues have no exact app link and keep the
ordinary website fallback. The owner-assigned follow-ups keep three kinds of gap apart: edition decisions,
lookups that returned an empty result, and a title found only as a collected edition. They are
[#1576](https://github.com/raymond-nassar/recap-page/issues/1576) for Fury's Big Week,
[#1577](https://github.com/raymond-nassar/recap-page/issues/1577) for six other held issue records,
and [#1578](https://github.com/raymond-nassar/recap-page/issues/1578) for nine unmatched titles.

Projects without a current guide gain no new guide. The Avengers Initiative is licensed but only
inspired by the films, and The Wizard is not yet released, so neither is added. Each expanded
guide keeps its source link and compact label unchanged. Only its expanded-guide credit changes,
to "Reading list selected by Recap Page team", so the credit does not imply that the original
selector chose these additions. Scope and
dispositions are in [#1575](https://github.com/raymond-nassar/recap-page/issues/1575).

## Owner-selected Modern Timeline events

The [three-list delivery](https://github.com/raymond-nassar/recap-page/issues/759) preserves
separate owner selections for **The Death of Ms. Marvel**, **Contest of Chaos** and **Gang War**.
They are finite 2023 events/storylines, not MCU companions or new entries in a frozen CBH/CBRO
inventory. Their authored depth is `selected`: the supplied boundary is preserved rather than
claimed to be every possible tie-in or character appearance.

| Selection | Published originals | Source boundary |
|---|---:|---|
| [The Death of Ms. Marvel](../scripts/data/owner-selections/the-death-of-ms-marvel.json) | 7 | Amazing Spider-Man (2022) #21-26, then the explicitly supplied Fallen Friend 110195 |
| [Contest of Chaos](../scripts/data/owner-selections/contest-of-chaos.json) | 9 | Scarlet Witch prelude and eight annuals through the Avengers finale |
| [Gang War](../scripts/data/owner-selections/gang-war.json) | 31 | Prelude: First Strike (6), Main Event (24), Aftermath (1), in supplied order |

All 47 supplied positions resolve to exact supplied Marvel issue IDs, without gaps or repeats.
The factual ledgers retain headings and short annotations, including the Contest matchups and
the Death/tribute notes. The Contest TPB sentence is context, not a tenth comic. Supplied
narrative overviews and conversational text are not reproduced. The public receipts identify
saved pasted-message snapshots, not original uploaded-file bytes, and contain no private path.
The unknown later handoff times and original-file hashes remain null.

Factual event references, checked on 2026-10-08, are
[Gang War at Comic Book Treasury](https://www.comicbooktreasury.com/marvel-gang-war-reading-order/),
[Contest of Chaos at AIPT](https://aiptcomics.com/2023/05/18/marvels-contest-of-chaos-2023/), and
[the death and Fallen Friend aftermath at AIPT](https://aiptcomics.com/2023/06/06/marvel-fallen-friend-the-death-of-ms-marvel-1-covers/).
They verify event facts, not authorship of these selections. The supplied Gang War prelude order
is retained even where the external reference differs. The selected Fallen Friend ID does not
settle the separate broad Kamala guide's historical edition ambiguity.

Request-bound responses from the configured metadata provider supply factual issue details and
cover URLs. Comic image bytes, provider descriptions and external narrative prose are excluded.
`sourceOrigin` credits the owner's Modern Timeline selection; `sourceLicense` remains null.
The existing licence uncertainty above is not resolved by the project's MIT licence.

The frozen reports compare each selection with 295 existing source/visible orders, including
78 generated chapters and one hidden parent, plus the other two selected lists. Actual central
model review approves five meaningful relationships: Gang War shares ten originals with the
modern Spider-Man guide; Contest shares its prelude with both Agatha guides; Death is a
seven-original subset of the Spider-Man guide and shares one original with Kamala's guide.
No selected-peer or exact-set duplication exists. This is model authority, not a human review.
All shared originals and earlier approvals remain unchanged.

Modern Timeline places the selections in the 2023 group as Death, Contest, then Gang War,
before the 2024 Fall/Rise event. That is reviewed editorial placement, not a precise global
continuity claim. Their new registrations do not increase MCU Prep or Storylines membership.
Existing saved lists, progress, reader behavior and backup formats are unchanged.

## Owner-authored early-film MCU Prep batch

[The seven-guide intake](https://github.com/raymond-nassar/recap-page/issues/761) records the
owner-approved selections and descriptions. The factual ledgers under
[`scripts/data/owner-selections/`](../scripts/data/owner-selections) preserve the supplied
candidate links, original positions, discontinuous group labels, explicit corrections and
snapshot receipts. Those receipts describe saved UTF-8 pasted messages, not original uploaded
files; original-file hashes and sizes are unavailable. Each factual projection has a separate
digest. No private original is a public dependency.

| MCU Prep guide | Included works | Metadata gaps | Owner-excluded references |
|---|---:|---:|---:|
| Iron Man (2008) | 16 | 0 | 6 |
| The Incredible Hulk (2008) | 12 | 1 | 0 |
| Iron Man 2 (2010) | 29 | 0 | 0 |
| Thor (2011) | 14 | 0 | 0 |
| Captain America: The First Avenger (2011) | 4 | 1 | 4 |
| The Avengers (2012) | 15 | 0 | 0 |
| Iron Man 3 (2013) | 24 | 0 | 0 |

All 126 named source occurrences are accounted for: 114 included works, two metadata gaps
and ten explicit owner exclusions, with no within-guide repeats. Extremis is excluded only
from Iron Man (2008). Its Iron Man 3 selection retains the owner-approved corrections to
issue IDs 1493, 1580 and 3347 for #2, #3 and #5. Captain America uses the four print issues,
with #4 corrected to 38824; the supplied digital #5-8 references remain excluded provenance,
not a claimed print-to-digital crosswalk. Spotlight remains selected.

[Hulk: Season One](https://github.com/raymond-nassar/recap-page/issues/762) and
[Captain America Spotlight #1](https://github.com/raymond-nassar/recap-page/issues/763)
remain explicit source gaps with completed lookup evidence. No substitute edition or issue
is inserted. Thor: Season One and Avengers: Season One each remain one standalone original
with no displayed issue number. Their actual metadata number 0 is retained only as identity
evidence. The supplied issue links identify their checklist rows; Avengers' provider
collection URL is preserved unchanged as metadata. Finale retains candidate 90, with its
supplied 2005 label and provider 2004 title separately recorded.

The existing local-checklist route handles these reviewed whole works without changing the
runtime parser or storage schema. Request-bound provider responses supply factual details and
cover URLs, never cover bytes or synopsis prose. Source credit is the owner's MCU Prep
selection, not Comic Book Herald; the source licence remains unspecified.

Each frozen report covers 298 existing source/visible orders, including all generated children
and the hidden parent, plus the other six selected guides. Actual central model review retains
19 meaningful library relationships and all disjoint selected-peer relationships. This is
model authority, not a human review; exact duplicates have no approval path.

Explicit associations in [`src/data/mcu-prep.json`](../src/data/mcu-prep.json) use the
[US film-release table](https://en.wikipedia.org/wiki/List_of_Marvel_Cinematic_Universe_films),
retrieved 2026-10-09: the first six films are Phase One and Iron Man 3 is Phase Two. Comic
publication years do not determine film placement. Existing saved reading data and backups
are unchanged.

## Owner-authored Phase Two film companions

The [four-guide intake](https://github.com/raymond-nassar/recap-page/issues/765) selects
Thor: The Dark World (14 originals), Captain America: The Winter Soldier (18),
Avengers: Age of Ultron (25), and Ant-Man (22). All 79 supplied linked positions are
included in order, with no metadata gaps, owner exclusions or within-guide repeats.
Guardians of the Galaxy is explicitly deferred; its existing guide and description are unchanged.
The four new descriptions are the owner's exact approved copy.

The source ledgers retain original links, group labels, escaped bold markers and annotations.
Their receipts identify private UTF-8 pasted-message snapshots, not original uploaded files.
Separate factual-projection digests do not replace the snapshot digests. Original source
punctuation remains escaped provenance; reader-facing group labels omit separator dashes and
warning emoji. No private path or original document is a public dependency.

Thor retains all nine Simonson issues shared with the earlier Thor companion. Winter Soldier
omits the unsupplied Captain America #10 and keeps candidate 1764 as Captain America #5.
Ultron Unbound retains the owner's corrected eight-original group, not an invented miniseries:
West Coast Avengers #89-91, Annual #8, and Vision (1994) #1-4. Library records confirm the
book identity; independently verified physical contents order is not asserted.

Rage of Ultron, issue ID 50076, is one standalone original graphic novel. Its supplied link
label #1 remains source text, while the checklist and payload display the unnumbered work
and preserve provider number 0 as metadata only. Age of Ultron IDs 47001 and 47003 match
the exact supplied #1 and #2 originals; no physical-printing or cover-variant claim is made.
The independently supported #10AI epilogue, ID 47072, remains separate from main #10,
ID 45908. The existing checklist-number reconciliation preserves the display suffix while
the mapping retains the provider's number 10.

Ant-Man preserves the correction to The Trial of Ant-Man and the final Guardians Team-Up #7.
The [library edition record](https://openlibrary.org/isbn/9780785199526.json), retrieved
2026-10-09, corroborates those five selected originals. Ant-Man (2015) #5 and Astonishing
Ant-Man (2015) #5 remain distinct series and IDs; no Astonishing #1-4 are inserted.
Irredeemable Ant-Man concerns Eric O'Grady. The description frames the broader legacy rather
than attributing every selected issue to Scott Lang.

Each frozen report compares 305 existing source/visible orders, including 78 generated
children and the hidden parent, plus three selected peers: 308 comparisons per guide.
Actual central model review retains 16 meaningful library relationships; the four selected
peer sets are disjoint. No exact duplicate is approved and no human review is claimed.
Earlier source approvals and payloads remain unchanged.

Explicit Phase Two movie associations use the
[Phase Two release reference](https://en.wikipedia.org/wiki/Marvel_Cinematic_Universe:_Phase_Two)
and the independent US domestic dates for
[Dark World](https://www.the-numbers.com/movie/Thor-The-Dark-World),
[Winter Soldier](https://www.the-numbers.com/movie/Captain-America-The-Winter-Soldier),
[Age of Ultron](https://www.the-numbers.com/movie/Avengers-Age-of-Ultron), and
[Ant-Man](https://www.the-numbers.com/movie/Ant-Man), retrieved 2026-10-09.
These are film-release associations, not comic chronology. Source credit remains the owner's
MCU Prep selection, with no licence grant asserted. Only provider facts and cover URLs are
vendored, never synopsis prose or image bytes. No Marvel or CDN pages were fetched.
Saved reading data, runtime dependencies and application versions are unchanged.

## Owner-authored Phase Three MCU Prep batch

[The six-guide intake](https://github.com/raymond-nassar/recap-page/issues/766) retains the
owner's exact selections and limited copy corrections. Each guide has a self-contained
source ledger, frozen packet, exact mapping and complete-library relationship report under
[`scripts/data/`](../scripts/data). Snapshot receipts identify the private UTF-8 pasted
messages, not unavailable original uploaded files. Factual projections have separate
digests; private originals are not public dependencies.

| MCU Prep guide | Supplied positions | Published identities | Provider-detail gaps | Exclusions / repeats |
|---|---:|---:|---:|---:|
| Captain America: Civil War (2016) | 23 | 23 | 0 | 0 / 0 |
| Thor: Ragnarok (2017) | 30 | 30 | 0 | 0 / 0 |
| Black Panther (2018) | 54 | 54 | 0 | 0 / 0 |
| Avengers: Infinity War (2018) & Avengers: Endgame | 19 | 19 | 0 | 0 / 0 |
| Captain Marvel (2019) | 24 | 24 | 0 | 0 / 0 |
| Doctor Strange (2016) | 18 | 18 | 2 | 0 / 0 |

All 168 supplied positions are published: 166 provider-resolved originals and two owner-confirmed
identities without provider details.
Civil War revision 2 inserts Captain America #22-24 between Civil War #3 and #4, retaining
three sections and five blocks. Ragnarok retains source group numbers 1, 2, 3 and 5.
Thor: Season One remains one unnumbered original with provider number 0 retained only as
metadata. Its shared earlier Thor selections remain intentional. Candidate 27399 was
verified as Hulk (1999) #103, not accepted merely because its request succeeded.

The owner approved factual Priest #1-17 and Coates #1-12 display labels without shortening
the linked Black Panther selections. The distinct
[Priest #1-17 edition](https://openlibrary.org/books/OL27188329M/Black_Panther) is not silently
equated with [The Client](https://openlibrary.org/books/OL8098387M/Black_Panther).
Captain Marvel retains the 2014 series under Higher, Further, Faster, More, Stay Fly and
Alis Volat Propriis, rather than the different Earth's Mightiest Hero reprints.
The owner also approved two description phrase changes: Black Panther's rivals replace the
film-specific cousin claim, and Carol's adventures replace the unsupported name-adoption
claim. All other supplied description text remains unchanged. Bibliography was retrieved
2026-10-09; each ledger preserves the original selection labels separately.

Doctor Strange: The Oath #3-5 use exact originals 5662, 5801 and 5957, verified against the
[complete five-issue series](https://marvel.emreparker.com/v1/series/1096/issues?limit=200&offset=0)
and individual details on 2026-10-09. Supplied 5399 and 5401 returned 404; supplied 5400
instead identifies Friendly Neighborhood Spider-Man #14 and is explicitly rejected.
These are model-reviewed identity corrections, not human approvals inferred from the copy
answer. The separate Last Days of Magic one-shot remains after the selected 2015 #6-10.

[The two former standalone gaps](https://github.com/raymond-nassar/recap-page/issues/767) remain
at source positions 1 and 18 as owner-confirmed identities: Season One, issue ID 41511, and the
1997 What Is It That Disturbs You, Stephen?, issue ID 62446. Their provider details returned
404 and exact/shorter searches were empty. The owner supplied both issue-page URLs and confirmed
the identities on 2026-10-21 in the linked
[identity confirmation](https://github.com/raymond-nassar/recap-page/issues/767#issuecomment-6331482303).
Both are standalone works; no issue number is inferred. Independent bibliography verifies
[Season One](https://openlibrary.org/books/OL27629862M) and corroborates
[Marc Andreyko/P. Craig Russell for the 1997 original](https://leagueofcomicgeeks.com/comic/3052976/doctor-strange-what-is-it-that-disturbs-you-stephen-1).
No provider credit is invented or overwritten for a missing response. Owner confirmation
establishes identity only, not Marvel Unlimited availability, and neither row substitutes a
different edition.

### Owner-confirmed comic identities without provider details

The same explicit evidence kind publishes the ten owner-confirmed identities in One World Under
Doom (2025) at source positions 27-32 and 83-86. The six Avengers Academy and Astonishing Avengers
Infinity Comic source labels remain yearless in the original selection; their fuller confirmed
labels are recorded separately in the identity evidence. The owner's
[One World Under Doom confirmation](https://github.com/raymond-nassar/recap-page/issues/772#issuecomment-6331455208)
supplies the confirming actor, decision date, exact issue IDs, labels and URLs. Each record retains
its original source position and provider 404 rather than turning owner evidence into a provider
response.

The three Captain America (2025) selections use the same evidence kind for twelve owner-confirmed
identities: issue #5 in Our Secret Wars, #6-11 in Doom's Shadow and #12-16 in Hell's Angel. Issues #1-4 resolve through the provider.
The [Captain America confirmation](https://github.com/raymond-nassar/recap-page/issues/1146#issuecomment-6696007832) records the exact identities; the
[gap Issue](https://github.com/raymond-nassar/recap-page/issues/1145) records each provider 404. Issue #6 is also in One World Under Doom.
Hell's Angel remains in Marvel Ages, not Modern Timeline; its visible source credit is
"Selected by Recap Page team", as the owner directed in the
[timeline decision](https://github.com/raymond-nassar/recap-page/issues/1543#issuecomment-7042912985). Original selection and approval records remain unchanged.

The owner-guide contract requires a positive ID, exact matching owner-supplied Marvel URL, named
confirming actor, confirmation date and linked repository comment (`scripts/lib/owner-guide.mjs:901-923`).
The vendor excludes these entries from metadata lookup and passes an empty detail object to the
item mapper (`scripts/vendor-orders.mjs:495-504`, `scripts/vendor-orders.mjs:1034-1044`).
Unless a row carries the external supplement described below, the published rows carry only their
confirmed identity, issue ID, URL and refusal state; optional provider details and covers remain
empty (`scripts/vendor-orders.mjs:523-570`). The ten One World Under Doom rows are of that kind.
No comic image bytes are stored and no Unlimited availability is inferred.

### Owner-approved external supplement for owner-confirmed comics

The provider will never hold a record for an issue it answered with HTTP 404, so on 2026-11-06 the
owner approved filling the display details of owner-confirmed comics from two named outside sources,
recorded per comic. The twelve Captain America (2025) rows above, #5-16, are the first to use it.
One World Under Doom shares issue #6 but its own row is unchanged and carries no supplement.

- **Cover address:** read from the comic's own marvel.com issue page, the row's recorded Marvel URL,
  and only because the provider has no record of it. The value is an image address on the pinned
  cover host. No image bytes are downloaded or stored (constraint 1), and `read.marvel.com` is never
  read.
- **Release date, page count and credits:** read from one pinned revision of the comic's Marvel
  Fandom wiki page, `Captain America Vol 14 <number>`, cited as a permanent `?oldid=` address. The
  twelve revisions are 11190343 (#5), 10991298 (#6), 11075075 (#7), 11232703 (#8), 11082084 (#9),
  11094983 (#10), 11261417 (#11), 11204868 (#12), 11228907 (#13), 11204874 (#14), 11237488 (#15)
  and 11258317 (#16), all retrieved on 2026-11-06. Credits keep the writer, penciler and cover
  artist roles in the provider's spelling.

Each supplemented mapping row records an `externalMetadataSupplement` with the approving owner,
approval and retrieval dates, the supplied `fields` and one `sources` entry per field. The validator
accepts it only on an owner-confirmed row, only for cover, on-sale date, page count and credits, only
when it carries both a cover and credits, only when every field names exactly one allowed source, only when the cover source is the row's own Marvel
URL and the wiki source is a pinned revision, and only when the cover is on the pinned host. A
Grand Comics Database source, approved on 2026-11-16 and described below, may supply only the
on-sale date and credits, never alongside a wiki source, and only values equal to its pinned record
(`scripts/lib/owner-external-supplement.mjs:47-123`). The inventory refuses a supplement on any
other mapping row (`scripts/lib/cbh-inventory.mjs:1379-1385`). A curated list has no mapping, so
since 2026-12-13 its reviewed source ledger row may carry the supplement instead, under the same
validator. Vendoring reads it only from that list's own ledger with an intact digest, and only for
the one owner-confirmed checklist line at the row's position and address, so it can neither reach a
provider-backed comic nor sit unused (`scripts/vendor-orders.mjs:1295-1333`).

The first curated use is position 21 of Before the Fall, X-Men: Hellfire Gala
Last Rites Infinity Comic (2023) #1. The provider has no record of it: three searches for its title
found nothing, and the provider answers HTTP 404 for marvel.com issue 114387 and its series 39211.
On 2026-12-13 the owner named the comic and supplied its Marvel Comics app reader link in
[#1821](https://github.com/raymond-nassar/recap-page/issues/1821#issuecomment-7675893341). The
coordinator matched that exact title to marvel.com issue 114387 and recorded the match as its own,
not the owner's, in
[a later comment](https://github.com/raymond-nassar/recap-page/issues/1821#issuecomment-7677296812);
the owner confirms it before delivery. The cover address comes from that issue's marvel.com page,
after header-only requests, which read neither image, found the same two files on the page's host
and the pinned host. The release date, August 14, 2023, and the writer, penciler and cover artist
credits come from revision 11339234 of the Fandom page X-Men: Hellfire Gala Last Rites Infinity
Comic Vol 1 1, retrieved on 2026-12-13. That revision leaves the page count blank, so the ledger
records it as missing rather than guessed. The marvel.com page also names a digital comic number,
which is not used, because a supplement never supplies an app link or availability (constraints 6
and 7). The app link is the owner's reader link, viewer 23332, recorded as a maintainer-supplied
pairing.

The vendored item copies exactly those fields and adds `metadataSourceKind:
"owner-external-supplement"`, a closed value recorded per comic. It still keeps `seriesId`,
`seriesName`, `mu`, `digitalId` and `description` null, keeps `detailsRefused` true and keeps the
owner-confirmed evidence kind, so the app still treats the comic as having no provider metadata and
its availability stays unknown (constraints 6 and 7). The delivery contract holds every supplemented
item to exactly what its mapping row records and every other owner-confirmed item to the old empty
shape (`test/helpers/owner-delivery-contract.mjs:146-174`). The Modern Timeline lead-up contract
holds a supplemented curated ledger row's item to the same rule (`test/modern-timeline.test.js:267-275`).

The app carries only the optional `identityEvidenceKind` marker in the existing normalized issue
record so the reading view can distinguish an owner-confirmed identity from an ordinary missing
provider record after import and reload (`src/js/lib/model.js:278-280`,
`src/js/views/reading.js:75-78`, `src/js/views/reading.js:89-100`). It keeps `metadataSourceKind` the
same way, only as one of the closed values and only beside an owner-confirmed identity, so a
supplemented comic's badge hint, gap sentence and catalog label credit marvel.com and whichever
outside source supplied its details instead of claiming it has no cover. The actor, date, URL and confirmation
comment stay in the repository evidence (`src/js/lib/model.js:282-286`). These additive markers do
not change saved-data version 4;
existing saves need no migration, and older builds may discard the markers without changing reading
progress or issue identity.

After Phase Two merged, each report and approval was renewed against 309 existing
source/visible orders, including generated children and the retained hidden parent, plus
five selected peers. Actual central GPT-6 Astra review approves 40 meaningful library
relationships, including the nine Simonson originals shared by Ragnarok and Dark World,
and the disjoint selected peers. Exact-set duplicates have no approval path. The compact
movie selections remain distinct from broader event and character guides, with shared
originals and older approvals unchanged.

One Infinity War/Endgame guide associates both films and appears once at its earliest
release. The seven Phase Three US theatrical dates are backed by the dated Wikidata sources
in [`src/data/mcu-prep.json`](../src/data/mcu-prep.json), not comic publication years.
Owner credit and unspecified source licence remain explicit. Provider responses supply
factual metadata and cover URLs, never image bytes or synopsis prose. Saved reading,
backups, availability distinctions and separate-tab reader launch remain unchanged.

## Peter Parker best-of selection

The [owner's ten selections](https://github.com/raymond-nassar/recap-page/issues/776),
supplied on 2026-10-09, update the existing Spider-Man best-of spotlight rather than adding
a duplicate. The title is **10 Best Spider-Man (Peter Parker) Comics Reading List**.
Its [factual checklist](../src/data/orders/spider-man-best-of.md) contains 233 unique originals
in ten sections. The original Comic Book Herald reference and unspecified source licence
remain explicit; this is the owner's selected outline, not a newly scraped or exhaustive guide.

The added Spectacular originals are #43, #45-52 and #54-61. Their exact series identities were
checked against the [series 2271 listing](https://marvel.emreparker.com/v1/series/2271/issues?limit=100&offset=100)
on 2026-10-09. Two reuse pinned metadata and 15 use individual provider responses. The five
optional Big Time originals reuse pinned Amazing Spider-Man metadata. Reused availability
hints are not claimed to have been refreshed or to prove subscription access.

The Harry Osborn section selects only #178, #188-190 and #199-200, not the full #178-200
span. Amazing Spider-Man #699.1 and Superior Spider-Man #6.5 are not selected. Coming Home
uses the six 1999 #30-35 originals, not the unrelated 1963 issues; later legacy-numbered
Amazing comics also resolve under provider series 454. Kraven's six crossover chapters
remain interleaved. Highlight ranges and the Great Power collection note do not create
duplicate comics. Gauntlet #600, #606 and #611 and Big Time #648-652 are labelled optional
and placed before their respective main sequences.

No source position is unresolved. Metadata contains factual publication details and cover
URLs only, with synopsis prose omitted. Previously saved copies retain their own issue
vectors, section labels, notes and progress. Future imports use the revised guide with the
same catalog identity; no saved-data migration or backup step is required.

## Best Miles Morales Comics Reading List

The locally authored [Best Miles Morales Comics Reading List](../src/data/orders/miles-morales-best-of.md)
preserves the owner's supplied ten sections and 84 ordered issue occurrences as a separate
character best-of path. It does not replace or extend the broader Comic Book Herald Miles Morales
guide, and it does not claim an official Marvel reading order. Ultimate Spider-Man (2011) #200
resolves to issue 50446 in series 17580; the supplied series URL did not identify that issue.
The checklist source records the selection boundary and links back to this provenance record.

## Owner-authored MCU Prep: VisionQuest

[The owner's selection](https://github.com/raymond-nassar/recap-page/issues/812)
uses only the final Suggested Reading Order from the supplied brief: 44 original
positions, with West Coast Avengers #51 deliberately before #42-50. The
[factual source](../scripts/data/owner-selections/mcu-prep-visionquest.json),
[packet](../scripts/data/owner-packets/mcu-prep-visionquest.json),
[mapping](../scripts/data/owner-mappings/mcu-prep-visionquest.json) and
[checklist](../src/data/orders/mcu-prep-visionquest.md) preserve that selection.
The private flat input is a projection, not the full brief; their separate
basename, byte-count and hash receipts do not require private artifact access.

The guide publishes all 44 selected originals: 39 provider-resolved records and five
owner-confirmed West Coast Avengers identities, #42-45 and #47, at source positions
3-6 and 8. These are not placeholders or substituted issues. Exact provider requests for candidates
55231-55234 and 55236 returned HTTP 404; the complete 97-row series 3630 response
also omits them. [Gap #813](https://github.com/raymond-nassar/recap-page/issues/813)
records those lookups and the owner's later confirmation of all five full
publisher URLs on October 21, 2026. That confirmation settles the selected
identities, not missing provider metadata. The maintained identity-update route publishes
the five with explicit identity evidence, null provider fields and no covers. The owner
approved the exact proposal digest on October 22, 2026, after reviewing the five URLs,
source positions, description replacement and overlap changes. The reader description
discloses the missing provider details rather than claiming the issues are excluded.
The factual source remains the original intake record; packet gap resolutions record this update.

Provider responses retrieved on October 22, 2026 UTC supply the factual publication,
creator, digital-ID and cover-URL fields. Vision (2015) #4 uses standard original
57312, digital ID 41079; the owner's unverified variant hint 58262 returned HTTP
404 and is not selected. The provider retains West Coast Avengers for the same
1985 volume after its print title becomes Avengers West Coast. No publisher
pages, synopsis prose or image bytes were copied. Availability dates and digital
IDs do not establish current Marvel Unlimited access. Attribution remains
`Selected by raymond-nassar for MCU Prep` and `sourceLicense` remains `null`.

The [complete-library overlap report](../scripts/data/owner-overlaps/mcu-prep-visionquest.json)
records 316 comparisons: 12 approved partial relationships and 304 with no shared
original. The withdrawn Marvel Multiverse guide is not part of the current library.
The broad Vision guide shares 35 published originals and WandaVision
shares eight; neither duplicates this family-focused sequence. Older guides and
their approvals remain unchanged. Import is additive in the existing saved-data
schema and preserves original-level reading progress and notes. An already saved 39-row
copy keeps its membership, custom order and progress when opened or reloaded; publishing
the completed catalog guide does not silently insert issues into saved lists.

Screen metadata uses the US series premiere, October 13, 2026, in Phase Six.
The [US Disney+ article](https://www.disneyplus.com/explore/articles/marvel-visionquest)
and [series reference](https://en.wikipedia.org/wiki/Visionquest), retrieved
October 22, 2026 UTC, support the title, format, date and phase. The
[UK Disney+ article](https://www.disneyplus.com/en-gb/explore/articles/marvel-visionquest)
instead gives October 14; the maintained discovery metadata explicitly uses US
premieres. The owner's editorial brief connects the reconstruction arc, the
twins' origins and reunion, and Tom King's synthezoid family story as preparation,
not a promise of issue-by-issue screen adaptation.

## Owner-confirmed Hulk and Agatha identities

The owner confirmed the exact publisher URLs on October 22, 2026, as recorded in the
coordinator's attributed relays for
[Hulk: Season One](https://github.com/raymond-nassar/recap-page/issues/763#issuecomment-6336250990)
and [House of Harkness](https://github.com/raymond-nassar/recap-page/issues/728#issuecomment-6336249749).
Hulk: Season One (2012), ID 41502, remains a standalone graphic novel with no displayed
issue number. It fills source position 1 in The Incredible Hulk companion, taking
the guide from 12 to 13 originals. House of Harkness Infinity Comic (2024) #1-5,
IDs 121656-121660, fill positions 8-12 in Agatha All Along, taking that guide from
seven to twelve originals.

The maintained identity updater prepared each guide separately. The owner approved
exact proposal digests
`13f5b58fa23a9c71dc14b8cbef57cbe64d2558745bb3b648144ab073e39e82d7`
and `abaa57ea4ee7cb894f048dc5fc6c7b3bbca2fce2f96e4d04b6bd470b99ca19e3`,
respectively, through the coordinating session's chat prompts. Packet and mapping
gap resolutions retain the original provider refusals and the identity confirmations;
the factual intake stays historical. These six added rows have no provider details,
cover, digital ID or availability assertion. No publisher page was fetched.

Neither addition changes shared-issue overlap with any current guide. Agatha's
existing Scarlet Witch Annual prelude still shares original 109670 with Contest of
Chaos, whose earlier approved reciprocal disposition is retained and validated.
The [identity revision record](../scripts/data/owner-identity-revisions.json)
preserves the applied proposal digests and publication deltas. Historical tests
replay the exact earlier artifacts from its pinned pre-publication commit instead
of rewriting old approvals. The existing editorial recommendation is preserved for
Hulk; Agatha's final sentence now describes the included identity-only chapters.

Existing saved copies keep their previous membership, custom order, notes, progress,
deferred comics and availability overrides. Publication does not silently add comics
to saved lists; a fresh import uses the completed guide. There is no schema change
or migration.

[Captain America Spotlight](https://github.com/raymond-nassar/recap-page/issues/762)
remains a gap because the owner found no publisher URL.
[Thunderbolts #-1](https://github.com/raymond-nassar/recap-page/issues/687) has an
owner-confirmed identity, but its older guide and negative numbering are outside
the maintained updater's eligibility.
[Venom Super Special](https://github.com/raymond-nassar/recap-page/issues/707) is
confirmed too, but registration alone cannot preserve its older guide's qualified
anthology groups. Both require bounded follow-ups rather than widening this update.

## Owner-confirmed older-guide identities

On October 22, 2026, the owner supplied exact Marvel issue identities for twenty
Iron Fist positions, Archangel in Onslaught, and four Askani'son positions in Age
of Apocalypse. The attributed confirmation records cover
[Power Man and Iron Fist #93-99](https://github.com/raymond-nassar/recap-page/issues/653#issuecomment-6352902849),
[Heroes for Hire #1, #10, #11, #15 and #16](https://github.com/raymond-nassar/recap-page/issues/650#issuecomment-6352903212),
[Cage #9](https://github.com/raymond-nassar/recap-page/issues/655#issuecomment-6353133168),
[Heroes for Hire/Quicksilver Annual](https://github.com/raymond-nassar/recap-page/issues/652#issuecomment-6353132841),
[Immortal Iron Fists #1-6](https://github.com/raymond-nassar/recap-page/issues/656#issuecomment-6353133548),
[Archangel #1](https://github.com/raymond-nassar/recap-page/issues/641#issuecomment-6352903514)
and [Askani'son #1-4](https://github.com/raymond-nassar/recap-page/issues/631#issuecomment-6352931832).
Those comments were retrieved on October 22, 2026. They confirm identity, not
publication permission or availability.

The maintained identity updater prepared and applied four separately approved
proposals in serial order. The exact applied digests and original placeholder
inverses are retained in the
[identity revision record](../scripts/data/owner-identity-revisions.json).
Iron Fist retains 414 positions, now with 396 exact identities and 18 placeholders.
Onslaught retains 74 positions, now with 73 exact identities and the Hot Shots
placeholder. Age of Apocalypse then retained 262 positions, with 250 exact identities
and twelve placeholders, until the
[published corrections of December 2026](#published-corrections-of-december-2026) resolved or
removed all twelve. Every unconfirmed source position and original group
remains; neither the twenty-five replacements nor their new URLs change shared
issue relationships with the rest of the library. Guide descriptions are unchanged.

Exact requests to the configured metadata provider returned HTTP 404 for all
twenty-five identities. Their supplied Marvel URLs are stored without fetching
publisher pages. The new rows have no inferred provider metadata, cover, digital ID,
on-sale date or availability. This is not evidence of global absence or a reading
availability override. In particular, the owner-confirmed Power Man and Iron Fist
identities retain the selected source labels even though the publisher's pages use
the Power Man series title. No synopsis or image bytes are copied.

Third-party Namor, Shang-Chi, Kung Fu special and Marvel Fanfare references remain
research evidence in their open gap Issues, not substitute Marvel identities.
Kung Fu Special and Deadly Hands of Kung Fu Special Edition retain separate source
positions despite the owner's possible-alias evidence. Nearby issues, collections
and guessed per-issue URLs are not substituted.

Original source approvals and baseline captures remain unchanged. Historical checks
reverse only the approved replacements to their exact original negative placeholder
identities and checklist lines instead of rewriting snapshots. Publishing the new
catalog leaves saved copies untouched, including their original placeholders,
membership, custom order, notes, progress, deferral and availability overrides.
A fresh import uses the updated guide. No saved-data schema or migration changes.

## Young readers' Reading Lists

[Issue 898](https://github.com/raymond-nassar/recap-page/issues/898) adds fifteen Reading Lists
for younger readers from two sources. Each carries the closed `audience` value `young-readers`, and
since [Issue 897](https://github.com/raymond-nassar/recap-page/issues/897) that audience gives them
one screen of their own, Young readers. Every one is a `character-run` with `spotlightKind: other`,
`beginner: true` and a null timeline. Depth is `complete`, or `partial` where a gap is recorded.

Seven lists follow the sections of Comic Book Herald's
[The Best Marvel Comics For Kids (Of All Ages)](https://www.comicbookherald.com/best-marvel-comics-for-kids/),
retrieved 2026-10-26, through the frozen-packet pipeline. Their inventory is
[`scripts/data/cbh-young-readers-inventory.json`](../scripts/data/cbh-young-readers-inventory.json),
one record per section. Each is credited `Compiled for this project from Comic Book Herald's guide`
with its section heading as `sourceSection`. The guide names series rather than issues, so each
packet records how its section was expanded:

| List | Section | Published | Gaps | Expansion |
|---|---|---:|---:|---|
| Franklin Richards One-Shots | Franklin Richards | 15 | 0 | The 2005 to 2009 one-shots the metadata service lists, in on-sale order |
| Marvel Adventures: The Avengers | Marvel Adventures: Avengers | 39 | 0 | Marvel Adventures the Avengers (2006) #1-39 |
| Spidey | Spidey | 12 | 6 | Spidey (2015) #1-12, then Spidey: School's Out (2018) #1-6 |
| Moon Girl and Devil Dinosaur | Moon Girl and Devil Dinosaur | 47 | 0 | The whole 2015 series |
| Thor: The Mighty Avenger | Thor: The Mighty Avenger | 8 | 0 | Thor the Mighty Avenger (2010) #1-8 |
| The Unbeatable Squirrel Girl | Unbeatable Squirrel Girl | 58 | 0 | Both 2015 volumes, #1-8 then #1-50 |
| Power Pack: Pack Attack! and Team-Ups | Power Pack | 44 | 0 | Eleven 2005 to 2010 all-ages miniseries, in publication order |

The coordinating session's
[decisions](https://github.com/raymond-nassar/recap-page/issues/898#issuecomment-6423074598) set
three boundaries. Power Pack takes the full run of all-ages miniseries, because the section
describes five years of team-ups and names three as examples. Franklin Richards: A Fantastic Year
(2018), which the section calls a greatest hits compilation, is a recorded exclusion as a collected
edition. The owner's five Marvel Super Hero Adventures specials form one list. The service files a
Franklin Richards: Lab Brat record as a trade paperback that reprints four of the one-shots, so it
is not a separate one-shot. Titles named only for comparison, such as Ultimates and Planet Hulk, are
recorded exclusions rather than rows.

The metadata service holds Spidey: School's Out only as trade paperback 69512, which collects
#1-6. A trade cannot stand in for its issues, because checklists accept only issue addresses. The
six positions are open `published-metadata-gap` rows, kept in place as placeholders and tracked by
[Issue 900](https://github.com/raymond-nassar/recap-page/issues/900).

Eight lists are the owner's picks from Marvel's "Start Here: Young Readers" guide, which this
project did not fetch. The owner
[supplied its titles](https://github.com/raymond-nassar/recap-page/issues/898#issuecomment-6422672109),
and that comment is each list's source. They went through the owner-guide workflow with the
`young-readers` surface and are credited `Selected by the project owner`. Each row was expanded from
the metadata service's listing of the Marvel series identifier the owner supplied:

| Row | List | Published | Gaps |
|---|---|---:|---:|
| 1 | Shares Moon Girl and Devil Dinosaur above | 0 | 0 |
| 2 | Marvel Rising | 5 | 0 |
| 3 | Marvel Action Avengers | 11 | 1 |
| 4 | Marvel Action Spider-Man | 12 | 0 |
| 5 | Marvel Action Black Panther | 6 | 0 |
| 6 | Marvel Action Captain Marvel | 6 | 0 |
| 7 to 11 | Marvel Super Hero Adventures, five specials in row order | 5 | 0 |
| 12 | Shares Spidey's School's Out gaps; the owner's series 25439 answers 404 | 0 | 0 |
| 13 | Marvel Universe Guardians of the Galaxy Infinite Comic | 7 | 0 |
| 14 | Fantastic Four and Power Pack | 4 | 0 |

Marvel Action Avengers (2018) #5 is absent from the service's listing of series 29501. Its position
is an open gap tracked by [Issue 901](https://github.com/raymond-nassar/recap-page/issues/901) and
kept in the owner source ledger, since owner checklists list only exact originals. The Guardians
series ends in two chapters the service titles without a number. Each is selected by its own issue
ID in on-sale order: owner preparation narrows an otherwise ambiguous match only by such a pinned
identity, and never selects outside the exact matches.

Relationship review covered every current list. Central model review, not human review, approved
fifteen meaningful relationships. Thirteen are partial overlaps in which a broader guide selects a
crossover from a series these lists keep whole: Franklin Richards shares two one-shots with the
Fantastic Four guide; Moon Girl shares arcs and tie-ins with the Doctor Strange, Fantastic Four,
Inhumans, Hulk, Silver Surfer and War of the Realms lists; Squirrel Girl shares issues with the
Loki, Silver Surfer, War of the Realms and White Tiger lists; and Power Pack shares its Fantastic
Four and Hulk team-ups with those guides. The other two make Fantastic Four and Power Pack a
four-issue subset of both the Power Pack list and the Fantastic Four guide. No list duplicates
another, and every shared issue stays in both lists.

Request-bound responses from the configured metadata provider supply issue identities, dates and
cover addresses. No comic image, provider description or source prose is stored, and no marvel.com
or read.marvel.com page was requested. `sourceLicense` stays null. No name or description says a
comic is on Marvel Unlimited. Saved reading data, backups and existing lists are unchanged.

[Issue 1711](https://github.com/raymond-nassar/recap-page/issues/1711) replaces the one-sentence
descriptions of eight of these lists at the owner's request: Marvel Rising, the four Marvel Action
lists, the Guardians Infinite Comic, Fantastic Four and Power Pack, and Thor: The Mighty Avenger.
Each now describes the story that opens the list, without naming its creators or giving away big
twists, in owner-approved wording checked against the published issue listings. The
[copy revision](../scripts/data/young-readers-description-revision.json) binds the exact before and
after copy and each payload's unchanged comic data. The same Issue gives seven longer lists story
descriptions without creator names: Franklin Richards One-Shots, Marvel Adventures: The Avengers,
Marvel Super Hero Adventures, Moon Girl and Devil Dinosaur, Power Pack: Pack Attack! and Team-Ups,
Spidey, and The Unbeatable Squirrel Girl. Their revisions are in the
[description revisions](../scripts/data/description-revisions.json), and the
[superseded-description record](../scripts/data/superseded-description-revisions.json) keeps the
earlier revised wording each one replaced. Signed packets, mappings and review records keep their
original bytes, and historical checks reverse only the copy changes those three records hold.
Comic identities, order and saved reading progress are unchanged; existing descriptions remain
personal saved values.

## Owner-requested MC2 and Second Clone Saga

The owner requested [MC2 in Issue 1085](https://github.com/raymond-nassar/recap-page/issues/1085)
and [Second Clone Saga in Issue 1086](https://github.com/raymond-nassar/recap-page/issues/1086)
on 2026-11-02, then combined them as one batch. The public CBRO pages were retrieved on
2026-11-03. Both are event pages with visible single-issue orders, not Master or Patreon-exclusive
orders. The site's credited-and-linked permission recorded above was rechecked; it applies to
the factual selection and arrangement, not to source commentary or Marvel's material.

| Guide | Exact source | Source positions | Published exact issues | Metadata gaps | Repeats |
| --- | --- | --- | --- | --- | --- |
| MC2 | [CBRO MC2](https://comicbookreadingorders.com/marvel/events/mc2-reading-order/) | 224 | 207 | 17 | 0 |
| Second Clone Saga | [CBRO Second Clone Saga](https://comicbookreadingorders.com/marvel/events/second-clone-saga-reading-order/) | 161 | 141 | 20 | 0 |

These are local curated-checklist additions under the owner's gap-tolerant publication policy,
not new releases of the frozen historical CBRO program. Its inventory and blocker records remain
unchanged. The factual source ledgers in `scripts/data/curated-source-ledgers/` preserve every
source position, current display label, historical identity, exact resolved vector, and successful
lookup without a matching original. Their request URLs, retrieval times and response hashes
remain reproducible without requiring a private page copy or metadata cache.

All source positions and issue numbers match the preserved historical ledgers. The current pages
omit some leading articles and revise punctuation. MC2's displayed What If...? #105 is What If?
(1989) #105, as in the existing ledger, not the first volume. No issue identity is changed.
The [MC2 gap bundle](https://github.com/raymond-nassar/recap-page/issues/1089) and
[Second Clone Saga gap bundle](https://github.com/raymond-nassar/recap-page/issues/1090)
name every unresolved comic and failed exact lookup. Each is assigned to the owner and linked
from its guide Issue. Gaps are not fabricated payload items or silently omitted source positions;
the published checklists explicitly show the unresolved references outside the resolved selection.
Both cards say partial reading.

MC2 is an alternate-future imprint spanning several leads, so its tags make it reachable through
Genres without claiming a place on the main-continuity Modern Timeline. Its Coming of age
and Science fiction tags describe teenage successors in an alternative future; no single tone
is assigned across the imprint. Second Clone Saga is a separate `event`, with 1994 as the
principal story's start rather than the publication year of recalled origin issues. Genres and
Early Modern in Marvel Ages keep it browsable without changing the Modern Timeline cutoff. Its tags
are Science fiction and Thriller, with Street level as its tone.

The Second Clone Saga is a sequel, not a different depth of the Original Clone Saga. Their
shared Amazing Spider-Man #149 and #151 are recalled background. The later Clone Conspiracy
has no shared originals with this selection. All three remain separate stories, and the existing
two lists are unchanged. Agent content review, not human approval, compared both additions with
every visible guide and retained hidden source parent. MC2 has two partial relationships;
Second Clone Saga has seven. The exact shared IDs and bounded decisions are in each source ledger.
Neither new list duplicates another list, and they share no originals with each other.

The Second Clone Saga's three shared Onslaught originals also enter the earlier guide's
owner-confirmation compatibility check. A local curated ledger now meets the same reciprocal
bar as a later CBH mapping: valid factual-ledger and report digests, an approved review, a named
human or stronger-model disposition, and the exact inverse relationship, count and shared IDs.
Agent content review alone does not satisfy that bar. The factual ledger digest excludes its
digest field and relationship review to avoid self-signing; the report, approval and disposition
separately bind it. A changed ledger or report requires a new disposition. The source ledger
retains the actual reciprocal authority separately from its original agent content review.

The descriptions are this project's own premise-first wording, not copied source prose. MC2's
premise is supported independently by [Wikipedia's MC2 overview](https://en.wikipedia.org/wiki/Marvel_Comics_2)
and [Comic Book Treasury's Mayday Parker guide](https://www.comicbooktreasury.com/mayday-parker-reading-order/).
Second Clone Saga's premise and sequel distinction are supported independently by
[Wikipedia's Clone Saga overview](https://en.wikipedia.org/wiki/Clone_Saga) and
[Comic Book Treasury's Clone Saga guide](https://www.comicbooktreasury.com/spider-man-clone-saga-reading-order/).
All four were retrieved on 2026-11-03. The payload supports the preview's named series and interleaving.

The configured metadata API supplies the exact identities and digital IDs through request-bound
responses and the ordinary vendor. Only cover addresses are stored. No source commentary,
provider description, comic image bytes or Marvel page is copied or fetched. The pages'
share.marvel.com Read links are never requested. No statement promises Marvel Unlimited access,
and the metadata gaps are not claims that a comic does not exist. Existing saved reading data,
backups and issue vectors remain unchanged.

## Owner-requested Marvel 1602 and Blood and Thunder

The owner requested [Marvel 1602 in Issue 1087](https://github.com/raymond-nassar/recap-page/issues/1087)
and [Blood and Thunder in Issue 1088](https://github.com/raymond-nassar/recap-page/issues/1088),
then reopened the earlier delivery with the direction "please deliver all of the new reading
lists in the same PR". The combined delivery includes these two guides, MC2 and Second Clone Saga.
Both additional CBRO pages were retrieved on 2026-11-03 and checked against the credited-and-linked
grant: public event pages, not Master or Patreon-exclusive orders. No source prose is copied.

| Guide | Exact source | Source positions | Published exact issues | Metadata gaps | Repeats |
| --- | --- | --- | --- | --- | --- |
| Marvel 1602 | [CBRO Marvel 1602](https://comicbookreadingorders.com/marvel/events/marvel-1602-reading-order/) | 23 | 23 | 0 | 0 |
| Blood and Thunder | [CBRO Blood and Thunder](https://comicbookreadingorders.com/marvel/events/blood-and-thunder-reading-order/) | 13 | 12 | 1 | 0 |

The source ledgers preserve every displayed source position and exact original; local checklists
and ordinary vendoring publish only resolved issues. Marvel 1602 includes all selected originals.
Blood and Thunder retains Warlock Chronicles (1993) #8 at source position 11 as an explicit gap,
not a placeholder or substituted issue. Its [assigned gap Issue](https://github.com/raymond-nassar/recap-page/issues/1092)
records the complete successful series lookup with no exact match. Its historical CBRO blocker
capture stays unchanged.

These remain separate events. Blood and Thunder (1993) precedes Modern Timeline's 1998 opening.
Marvel 1602 (2003) falls within the 1998 to 2003 span where that view includes only Marvel
Knights to Planet X chapters, so it is excluded by the same rule as that span's other events.
Marvel 1602 begins with the 2003 alternate-world story and continues through New World, Fantastick Four and Spider-Man
1602. Its Magic and supernatural and Espionage tags describe the supernatural investigation and
Elizabethan intelligence work, with Epic as its tone. Blood and Thunder begins in 1993 and
interleaves Thor, Silver Surfer, Warlock Chronicles and Warlock and the Infinity Watch. Space opera
and Myth and fantasy describe the cosmic and Asgardian conflict, with Epic as its tone. Both are
dated selections in Marvel Ages: Marvel 1602 belongs to Marvel Knights / Heroes Return
(1998 to 2003), and Blood and Thunder to Early Modern (1991 to 1997). Their genre tags also
make both reachable through Genres; Storylines is no longer a browse screen.
Neither is relabeled merely to enter Modern Timeline.

The project-written Marvel 1602 premise is independently supported by
[Wikipedia](https://en.wikipedia.org/wiki/Marvel_1602) and
[TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/Comicbook/Marvel1602).
The Blood and Thunder premise is independently supported by
[Omniverse Comics Guide](https://omniversecomics.guide/2025/03/24/blood-and-thunder-1993-1994-reading-order/)
and [Comic Vine](https://comicvine.gamespot.com/thor-blood-and-thunder/4045-55698/).
All four sources were retrieved on 2026-11-03; the exact payload series support the previews.

The four-guide supplemental content review in
`scripts/data/cbro-owner-november-2026-batch-review.json` compares each candidate against all
336 visible or retained-hidden peers. It is explicitly agent content review, not human authority.
Marvel 1602 shares no originals with another bundled guide. Blood and Thunder is a source-selected
event subset of the broader Adam Warlock and Thanos guides, not a duplicate of either complete
selection. Neither additional guide shares originals with a registered owner guide.

The earlier Second Clone Saga ledger and its digest-bound stronger-model Onslaught approval
remain unchanged. The supplemental review accounts for the expanded library without rewriting
that approved snapshot. Only the catalog and payload descriptions' gap notices change: About this
order renders description text, not the checklist's unresolved-position table, so the notices say
that unresolved comics do not appear among the order's issues. They do not invent an in-app notes
panel. The original card premises remain unchanged.

All four guides preserve credited source addresses and store cover addresses only. No provider
description, source commentary, comic image or Marvel page is stored or fetched, including the
pages' share.marvel.com Read links. No availability is promised and no existing saved data,
backups or original issue vector is changed.

## Siege with a Dark Reign prelude

[Issue 1150](https://github.com/raymond-nassar/recap-page/issues/1150) records the owner's
selection of main events and essential tie-ins, with the Avengers and Thunderbolts runs made
explicit. This is a project-curated compilation, not an unchanged single-page checklist.
The credited sources are [Comic Book Herald's Dark Reign guide](https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/dark-reign-reading-order-list/)
and [Siege guide](https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/guide-part-13-siege-checklist/),
retrieved on 2026-11-06. The [between-events page](https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/marvel-comics-from-dark-reign-to-siege/)
informed the coverage audit, not a wholesale import.
[CBRO's Siege bibliography](https://comicbookreadingorders.com/marvel/events/siege-reading-order/)
independently supports the selected Loki chapter before Siege #4.

The [local checklist](../src/data/orders/siege-dark-reign-prelude.md) contains 107 distinct
originals in seven reading blocks. Its earlier setup begins in December 2008 and reaches 2010;
the owner approved placing the complete reading in 2010, immediately before Doomwar.
Dark Avengers #1-16, New Avengers #48-64, Mighty Avengers #21-36,
Avengers: The Initiative #20-35 and Thunderbolts #126-143 contribute 83 numbered originals.
The remaining 24 cover the opening one-shot, Deadpool crossover, Utopia, selected annuals,
The List: Avengers, The Cabal, all four Siege issues and the selected event/aftermath chapters.
The Initiative #31 appears in both source guides and is retained once, with its repeat recorded.
The provider's official main-series title remains Siege (2009), although its four issues were
published in 2010.

The [factual source ledger](../scripts/data/curated-source-ledgers/siege-dark-reign-prelude.json)
accounts for selected, partly selected, excluded and repeated source ranges. All 107 identities
were verified with genuine successful issue-detail responses; no metadata gap or placeholder was
invented. Its human source approval and digest-bound reciprocal dispositions cover 340 distinct
existing visible or retained-hidden orders: 21 partial overlaps and 319 with no shared originals.
Shared comics stay in both distinct scopes. In particular, the supplied Dark Reign sequence uses
Dark Avengers #7-8 within Utopia, while the older Utopia guide contains #9-10; that older selection
and its authority are not rewritten.

Reading blocks retain their labels without claiming to be collected editions. No source
commentary, provider description or comic image bytes are copied. Cover addresses alone are
stored, no availability is promised, and no existing guide, saved progress, note or backup format
changes.

## Realm of Kings and Fall of the Hulks

The [Realm of Kings guide](https://www.comicbookherald.com/marvel-cosmic-reading-order/realm-of-kings/)
is a trade-level selection rather than a printed issue-by-issue checklist. The owner selected the
opening one-shot, Guardians of the Galaxy #20-25, the three named Imperial Guard, Inhumans and
Son of Hulk miniseries, and Nova #29-35. The [numbered anthology index](https://leagueofcomicgeeks.com/comic/9488865/realm-of-kings-hc)
supplies the miniseries order; its numbering was not verified as the physical order in the book.
The opening one-shot appears once. Nova #36 is in the linked collection index but outside the
source's selected #29-35 range. The [frozen packet](../scripts/data/cbh-packets/realm-of-kings.json)
and [local checklist](../src/data/orders/realm-of-kings.md) retain the 28 selected originals.

The [Fall of the Hulks and World War Hulks guide](https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/fall-of-the-hulks-world-war-hulks/)
prints 29 issue positions. Its separate trade summary is not part of that selection. The
[packet](../scripts/data/cbh-packets/fall-of-the-hulks.json) preserves position 3, Fall of the Hulks:
MODOK #1, as an open metadata gap linked to [Issue 1155](https://github.com/raymond-nassar/recap-page/issues/1155).
The card and Preview disclose the gap. The [local checklist](../src/data/orders/fall-of-the-hulks.md) publishes the other 28 exactly
resolved issues without substituting an identity or presenting a placeholder as an issue.
The source's Spider-Man & Thor and Wolverine & Captain America titles correspond to the provider's
Spider-Man Vs. Thor and Wolverine Vs. Captain America titles; the source's trade summary and
provider series identities corroborate those four reviewed positions. The bounded MODOK searches
do not establish provider-wide absence or subscription availability.

The owner approved both source selections, their 2009 shelf placement before Siege, and all eleven
partial relationships in [Issue 1156](https://github.com/raymond-nassar/recap-page/issues/1156).
The [complete-library review contract](../test/fixtures/cbh-modern-event-review.json) binds the
341 existing source or visible orders, including generated children and the retained hidden parent,
and each mapped peer. The [Realm](../scripts/data/cbh-mappings/realm-of-kings.json) and
[Fall](../scripts/data/cbh-mappings/fall-of-the-hulks.json) mappings bind the separately regenerated
manifest reports and individual relationship approvals. Shared originals remain in both scopes.
The placement is an editorial shelf order, not a claim that every issue in either event precedes
every Siege issue.

The guides credit their exact Comic Book Herald sources and the selected secondary index. Source
commentary and image bytes are not copied; only issue facts, links and cover addresses are stored.
Neither guide promises availability, and existing lists and saved progress remain unchanged.

## Newcomer guide book selections

The newcomer guide links to two optional project-curated Reading Lists. The owner approved the
original issue vectors and their placement. [OverDrive's collection listing](https://www.overdrive.com/media/6092392/history-of-the-marvel-universe)
identifies *History of the Marvel Universe* (2019) #1-6. The owner selected the original
*Marvels* (1994) #1-4 and excluded the later #0; its [publication history](https://en.wikipedia.org/wiki/Marvels)
distinguishes those editions. Both sources and the metadata provider were checked on 2026-11-07.
The [History ledger](../scripts/data/curated-source-ledgers/history-of-the-marvel-universe-2019.json)
and [Marvels ledger](../scripts/data/curated-source-ledgers/marvels-1994.json) retain the
source positions, exact identities, lookup addresses and independent relationship reviews.
All ten issues resolved without gaps. The search characters are corroborated by the
[History issue review](https://comic-watch.com/comic-book-reviews/history-of-the-marvel-universe-1-of-6-genesis)
and the Marvels publication history, both retrieved on 2026-11-07.

Each list was compared with 343 existing visible or retained-hidden orders and the other selection.
None shares a provider issue ID. The existing *Marvels Annotated* edition covers the same original
story under different IDs, so its saved progress remains separate; its first issue also includes
the later #0. The comparison is an agent content review, not human review. The reviewer rechecked
the final ledger and checklist bytes on 2026-11-07 against preflight digest
`937982ed519add902938a15a1a55366e4398a32554aff21a33893ee44b543324`.

The lists retain `creator-run`, `complete` and no single timeline year, and are reached from the
newcomer guide rather than assigned a genre or era. Source issue facts and provider metadata,
including cover addresses, are stored; source commentary, comic image bytes and a license grant
are not. No availability is promised, and existing saved data and backup formats are unchanged.

## Revising credit for an approved selection

The [source credit revisions](../scripts/data/source-credit-revisions.json) record a later,
owner-approved attribution separately from the original manifest, selection, packet and approval.
Each revision identifies the list and output, previous and new page and section, unchanged
owner-curation text and licence, evidence and its retrieval date, and the approval. The reviewed
ordered digests in the [lock](../scripts/data/source-credit-revisions.lock.json) and independent
generator and test pins protect the complete history. A later reviewed revision appends to all
three authorities and preserves the existing prefix; it never reseals an earlier approval.

The generator checks the original manifest and the complete revision chain before writing.
It publishes the latest approved source in both the order and catalog, without changing selected
issues or snapshot dates. Historical approval checks first verify the published credit, then
reconstruct the exact original attribution for comparison with the frozen approval. An absent
published section is omitted, not represented by null or an invented heading.

The owner approved credit for One World Under Doom, the Siege and Dark Reign prelude and the
Shang-Chi MCU selection in
[Issue #1217](https://github.com/raymond-nassar/recap-page/issues/1217#issuecomment-6781730248),
and for the 2016 Doctor Strange MCU selection, by name, in a
[later decision on the same Issue](https://github.com/raymond-nassar/recap-page/issues/1217#issuecomment-6784814234).
The Siege card links to the Siege guide and retains Dark Reign in its origin. The Shang-Chi and
Doctor Strange selections remain owner-selected cuts, not claims to reproduce complete guides.
The Doctor Strange page supports a partial ordered match but does not establish the identity
boundary of a later same-titled recommendation, so no section heading is claimed.

## Collected-edition pilot

Issue #1203 asked whether the Comic Book Herald guides' references to collected editions were kept,
so that reading lists could later be linked to the books that collect them. They were kept only as
a list-local grouping: of the 159 catalog choices linked to that site, 68 carry collection labels,
covering 19,357 of 28,369 rows. No list records an edition as a book, with an identifier or exact
contents. A pilot now records five of those lists against real books, in the folder
`scripts/data/collected-editions/`. The app packages only two small generated projections in
`src/data/collectedEditionCatalog.js` and `src/data/collectedEditionEvidence.js`, not the fixtures.

The owner decided three things on 2026-11-10, recorded on the Issue. Comic Book Herald's index of
collected editions may be used as a source of facts about which book holds which comics. Its
affiliate and store links are not used anywhere, in data, tools, documents or destinations. And the
Grand Comics Database is approved as a second, separately credited source under its CC BY-SA 4.0
licence. In practice the index is the collection headings inside each guide, which the lists
already retain; the pilot read no new guide prose and copied none.

The two sources are kept apart because their terms differ. Facts recovered from the guides, and the
provider-neutral edition records, sit in MIT-licensed files. Every fact taken from the database's
public API, including story titles, its series names, the contents its indexer notes state, which
book is a later printing of which, and the sequences set aside when counting, sits only in
`gcd-check-inputs.json`, `gcd-editions.json`, the per-edition fixtures and the generated runtime
`collectedEditionEvidence.js`, which carry the licence
and the credit. The neutral records refer to them by id, and the check rejects a database field
found in an MIT-licensed file. Each edition's contents are checked against the database: indexer
notes or matching story titles verify a comic, a matching count is only consistent, every sequence
left out of a count is recorded with its reason, and a disagreement is recorded with its evidence
rather than settled. A book with any conflict is never called verified. Of the 68 grouped rows in
the pilot, 63 are claimed by an edition, 23 are verified, 14 more are confirmed only by a book that
also carries a conflict, one is partial, and seven findings are recorded.

Nothing taken is an image or a claim about reading. No cover image is fetched or stored, and the
database's cover fields are dropped before anything is written. No record says that a reader can
read, buy or borrow an edition anywhere. Digital editions are a recorded gap, because the database
indexes print books. The database's own bulk download needs an account and none was created; the pilot
needed only 23 anonymous API reads. Existing saved data and backup formats are unchanged.

The Library of Congress also republishes a licensed snapshot. Its
[item record](https://www.loc.gov/item/2018487926/?fo=json), checked by the coordinator on
2026-11-10, reports unrestricted access and CC BY-SA 4.0; the 2026-04-15 resource reports that
downloading is unrestricted. This is permitted redistribution under the same licence, not a way
around the database site's sign-in. The Library's rights statement leaves the legal judgment
with the user. Later indexing is absent from that snapshot. The API did not state a file size;
the research estimate is about 2.7 GB. If chosen, download once outside the repository, never
commit it, and record its snapshot date and SHA-256. The owner has not chosen this mirror or a
database account.

The owner's later decision on 2026-11-10, recorded in
[the scope decision](https://github.com/raymond-nassar/recap-page/issues/1203#issuecomment-6781298403),
makes verified relations visible in Preview and saved reading-list issue rows. The display uses
curated MIT book names, not database titles. The exact issue-to-edition relations are derived from
the database and remain CC BY-SA 4.0, with source addresses, checked dates and an adaptation notice.
Each labeled sequence credits the Grand Comics Database and links its licence. Only full,
verified, conflict-free relations display; this is not a statement of reading availability.
Existing collection headings remain editorial or user-customized grouping, not verification.

On 2026-11-12 the owner approved linking to a book's Hoopla page as fair use, since only a link is
offered and no Hoopla metadata is taken, in
[the link approval](https://github.com/raymond-nassar/recap-page/issues/1203#issuecomment-6839342560).
Hoopla's product team had not replied, so no permission from Hoopla is recorded or claimed. The owner
added Libby on the same basis, as a link only that opens the book in the reader's own library, in
[the follow-up answers](https://github.com/raymond-nassar/recap-page/issues/1203#issuecomment-6839422429).
Each address is confirmed by the owner with the date it was checked, and must match one accepted
form per service; anything else is refused at build time and dropped by the app. A link reads "Look
for this book on Hoopla" or "in Libby", never that borrowing is possible, and opens outside the app
with referrer isolation. No live provider lookup, availability, account, credential, cover image,
description or affiliate/store destination is added.

The other selected books extend the display without inventing collection headings. The
[licensed check inputs](../scripts/data/collected-editions/gcd-check-inputs.json) identify the
selected lists, source-series mappings and supporting records; the
[checked evidence](../scripts/data/collected-editions/gcd-editions.json) retains their dates and
results. The original pilot's 23 relations remain unchanged, and 41 selected books add 224
relations across 38 lists, intersected with each list's exact comics. Book names stay in the
separate curated lane. For books without an exact indexer-note range, numbered interior-cover text
and creator credits or matching original issue stories provide the check; no image bytes are used.

For Doctor Strange by Mark Waid Vol. 1, the 2018 original series and issue #3 are independently
matched to the list and the trade story. The year guard compares the capitalized source label
"Doctor Strange (Marvel, 2018 Series)" with the list's "Doctor Strange (2018 - 2019)" and matches
2018; [#1307](https://github.com/raymond-nassar/recap-page/pull/1307) fixed [#1305](https://github.com/raymond-nassar/recap-page/issues/1305). Loki: Agent of Asgard Vol. 2 is checked against all six original stories,
including #10-11 outside the selected Axis list.

For War of the Realms: Journey Into Mystery, the dated paperback note names #1-5. The 2019
original series and all five original issues independently match the list identities and dates.
The New Agents of Atlas paperback note names #1-4. Its original series and four issues match the
list's identities, dates, writers and an artist credit. Some creator roles differ between the list
and database, so matching names do not establish matching roles. The Iron Man 2020: Robot
Revolution paperback note names #1-6; all six originals independently match the selected list's
series name, issue numbers and 2020 on-sale year.

For World War Hulk: Warbound, the [paperback](https://www.comics.org/issue/1052285/) has no
indexed ISBN; its note names WWH Aftersmash: Warbound #1-5. Its
[collection series](https://www.comics.org/series/71229/) identifies one trade paperback. The
[original series](https://www.comics.org/series/33241/) identifies the five separately retained
originals. The [guide](https://www.comicbookherald.com/planet-hulk-reading-order-and-greg-pak-hulk-comics-guide/)
names World War Hulk: Warbound #1-5 as the Aftersmash series. The list calls the series 2007
and the database calls it 2008. The first original's on-sale date, 2007-12-19, and Greg Pak
writing credit match the list. For #2-5, the database gives on-sale dates 2008-01-16, 2008-02-20,
2008-03-19 and 2008-04-16; the list gives 2008-03-01, 2008-04-01, 2008-05-01 and 2008-06-16.
Those list months match the database's cover months, not its on-sale dates. The database credits
Leonard Kirk with the main story's pencils on #1-5 and Rafa Sandoval with the backup on #1-4.
The list credits Sandoval as penciler on #1-3, Kirk as cover artist on #1 and penciler on #5,
and gives no creators for #4. Matching names do not establish matching roles. The book and series
were read on 2026-11-13 Pacific; the five originals were read on 2026-11-15 Pacific.

For Wolverine: The Origin, the [paperback](https://www.comics.org/issue/1087082/) has ISBN
0-7851-0965-X and six indexed comic stories. Its
[collection series](https://www.comics.org/series/72280/) identifies one trade paperback. The
[original series](https://www.comics.org/series/9926/) and six retained originals identify
#1-6; each story matches the book's title, pages and credits. The list and database agree on the
on-sale dates for #3-6. For #1 the list gives 2001-10-01 and the database gives 2001-09-05; for
#2 the list gives 2001-11-01 and the database gives 2010-10-03. Both returned provider pages use
the shorter title Wolverine: Origin and describe #1-6; the Libby return identifies a 2012 ebook
with ISBN 9780785178255, not the print ISBN. The book and collection series were read on
2026-11-12 Pacific; the original series and six issues were read on 2026-11-15 Pacific.

For Spider-Geddon: Covert Ops, the [paperback](https://www.comics.org/issue/1928388/) has ISBN
978-1-302-91497-4. Its [collection series](https://www.comics.org/series/141117/) identifies one
trade paperback. The book has no indexed comic stories; its note names Spider-Force #1-3 and
Spider-Girls #1-3. The separately identified original series and six retained issues match the
list's series, numbers, on-sale dates and writers. The returned Libby page names both ranges;
the Hoopla return names only #1-3 without identifying both series and remains held in
[#1346](https://github.com/raymond-nassar/recap-page/issues/1346). The collection series was read
on 2026-11-13 Pacific; the book, original series and issues were read on 2026-11-14 Pacific.

For Thunderbolts: Burning Down the House, the [paperback](https://www.comics.org/issue/1091596/)
has ISBN 978-0-7851-3166-3, and its
[collection series](https://www.comics.org/series/72598/) identifies one trade paperback. The
book's note names Thunderbolts #126-129; the existing crosswalk and four retained originals
identify the list's series and match its issue numbers, on-sale dates and Andy Diggle writing
credit. This book was held because the note's italic markers did not match the crosswalk's
unformatted name; the checker now accepts that formatting without changing the crosswalk.
The book and series were read on 2026-11-13 Pacific; the originals were read on 2026-11-15
Pacific. The owner previously confirmed the Hoopla address; neither provider was retried.

For the three selected Secret Invasion books, retained original issues independently identify the
series and issue numbers and match the selected trade stories' titles, features and pages. Extra
indexed stories outside those selected series are recorded as exclusions from the title count,
not as claims about the contents of the corresponding list issues.

For Imperial, the [original New X-Men #123](https://www.comics.org/issue/98072/) and
[trade](https://www.comics.org/issue/774091/) index "Testament" at 22 pages, while the
[numbered hardcover](https://www.comics.org/issue/774084/) indexes 23, read 2026-11-12 Pacific.
The trade stories for #118-125 match their original issues by series, number, title, pages and
credits. Their retained issue fixtures are independently checked against each named trade sequence;
the title tier alone does not establish series identity. The [original #126](https://www.comics.org/issue/98075/),
read 2026-11-13, also indexes a five-page Spider-Man story that the trade does not index. That is
not proof the physical book omits it, but full coverage of #126 is unconfirmed and its relation is
held. The hardcover remains held independently. The unresolved X-Corps annual and collection
parsing conflicts are not projected.
## Universes metadata

[Issue #1291](https://github.com/raymond-nassar/recap-page/issues/1291) supplies the initial
Universe names, reality designations, years and descriptions. The
[source ledger](../scripts/data/universe-sources.json) records the selected fields, pinned
reference revisions, retrieval dates, alternative debuts and publication dates, and the evidence
for each Reading List, series and comic association. The owner's descriptions are retained as
provided; the primary-continuity description is project-authored.

The owner [settled three conventions](https://github.com/raymond-nassar/recap-page/issues/1291#issuecomment-6881532609)
on 14 November 2026. A Universe's first year and debut are the earliest appearance of its reality,
as the pinned reference reality page records it, dated by cover date. The primary continuity
begins with Marvel Comics #1 in 1939, a deliberate exception to earliest appearance. The ledger
keeps named-line years, on-sale dates and the other primary-continuity candidates, including
Fantastic Four #1 and the Ka-Zar pulp, as alternatives. Previews and promotions stay excluded as
standing practice that the owner has not ruled on, so Heroes Reborn (1996) keeps its Fantastic
Four debut. A named reality without a confirmed Earth number remains named rather than receiving
a guessed number.
The Marvel Zombies guide's qualification is retained because it includes other realities;
list membership never assigns a reality to every comic in that list. The owner placed the Ultimate
Spider-Man guide under Ultimate Marvel only, without changing comic or series facts. The owner also
made the primary continuity browse-only, linking to Modern Timeline and Marvel Ages instead of
individual guides or selected comics. New lists follow the
[Universe placement step](MAINTAINING.md#place-a-new-reading-list-in-a-universe).

The reference pages are the second opinion the owner asked for on the supplied years, and a live
reread on 14 November 2026 found every reality and debut page still at its pinned revision. They
are not independent corroboration: the pinned issue and reality pages come from the same
reference source. Three things remain open: the preview and promotion policy, independent
bibliography, and the Heroes Reborn Wizard special's classification and on-sale date. No source
narrative or comic image bytes are added, and saved data is unchanged.

## X-Men core First Class opening

On 14 November 2026 the owner chose to replace the core X-Men list's 72 entries before
Giant-Size X-Men #1 with the 28 issues in the three named X-Men: First Class series. The
[source ledger](../scripts/data/curated-source-ledgers/xmen-claremont-first-class.json) records
the owner's supplied series addresses, the removed source positions, the exact new identities
and the earlier published snapshot. The First Class identities and metadata were reused from the
expanded list; the supplied Marvel pages were not fetched. The two First Class specials are not
among the named series. The remaining 246 positions stay in their prior order.

Power Pack (1984) #27 and #28 were kept as existing placeholders, with their provider lookup and
follow-up in [Issue #1312](https://github.com/raymond-nassar/recap-page/issues/1312), until the
[published corrections of December 2026](#published-corrections-of-december-2026) gave both their
owner-confirmed identities. The expanded
list keeps all 404 comics; its copy no longer claims the two lists share the same spine. The
core list has no Universe association because its source does not establish one. Existing saved
lists are snapshots and retain their previous contents and progress.

## Thor Celestial Saga and Captain Marvel description corrections

On 2026-11-14, [the Best of Thor source guide](https://www.comicbookherald.com/best-10-thor-comics-of-all-time/)
was reread. Its first honorable mention recommends the linked *Thor and the Eternals:
The Celestial Saga* collection; the introduction's Thor #240-245 and Annual #10 mentions
are separate recommendations, not that collection's contents.
[The ISBN 9781302922498 bibliography](https://www.abebooks.com/9781302922498/Thor-Eternals-Celestials-Saga-Thomas-1302922491/plp),
retrieved the same day, independently identifies Thor (1966) #283-301 and Thor Annual (1966) #7.
The annual prologue comes first, followed by the main-series range in ascending order.
The named collection's [Marvel Database reprint order](https://marvel.fandom.com/wiki/Thor_and_the_Eternals:_The_Celestials_Saga_TPB_Vol_1_1?oldid=9472363)
and the [2006 first volume's reprint order](https://marvel.fandom.com/wiki/Thor:_The_Eternals_Saga_TPB_Vol_1_1?oldid=9687668),
retrieved through the wiki API on the same day, both put Annual #7 before #283.

[The correction ledger](../scripts/data/thor-celestial-correction.json) preserves all seven
removed source positions, twenty exact replacements, each metadata request and retrieval time,
and both publication digests. All twenty identities were checked against the provider's series
and issue-detail responses. No identity or metadata gap remains. The other 124 originals keep
their order and metadata unchanged, yielding 144 comics in the same eleven sections.
Only factual metadata and cover addresses are retained, never image bytes or narrative prose.
The existing Comic Book Herald credit, source link and null source license remain unchanged;
this correction conveys no new license over the metadata.

[The Captain Marvel description correction](../scripts/data/captain-marvel-description-correction.json)
records the exact payload-only copy alignment to the already published catalog and manifest.
No comic identities, metadata, source selection or discovery placement change for that guide.
Newly added lists save the description shown while browsing. Existing saved snapshots,
including Thor's seven unrelated originals and their progress, are not rewritten or relabeled.
Historical review helpers replay only the captured prior publications or these exact corrections,
without rewriting frozen approvals.

## Best Nightcrawler Comics Reading List

The locally authored [Best Nightcrawler Comics Reading List](../src/data/orders/nightcrawler-best-of.md)
is a character best-of path from a selection Proxy616 posted on
[r/marvelcomics](https://www.reddit.com/r/marvelcomics/s/hHJ4rVgM9v). The owner supplied its text
on 2026-11-16 and asked for it to be credited with the link kept. An ordinary request to that link
returned HTTP 403 the same day and was not worked around, so the owner's message is the source of
record. It is not an official Marvel reading order. The source lists, in this order:

> Recommended series:
> Uncanny X-Men by Chris Claremont (1975) (Kurt’s debut);
> Nightcrawler (1985) (4 issues);
> Excalibur by Chris Claremont (1988), Alan Davis (1991), and Warren Ellis (1994) (Kurt’s the leader);
> Uncanny X-Men by Joe Casey (2001); Nightcrawler (2004); Amazing X-Men (2014) (Kurt centric);
> Nightcrawler (2014); Uncanny spider-man was fun (2023) Kurt does a brief stint as a spider-man.
> My favourite one-shots: ”The Gift” a short back up story in classic X-men (1986-1990) #9;
> Guardians team-up #6 (2015) - cross over with Gamora from Guardians if the galaxy;
> X-men unlimited #49 (1993-2003) - if you can get past the art, this is a fun one; X-Men Legends #12.

The commenter's remarks stay here only; the app shows none of them. The checklist keeps the
source order as eleven sections, the eight series with Excalibur split by writer, then the
one-shots. Every identity and writer credit below comes from the configured metadata provider,
retrieved 2026-11-16.

The first section is the owner's curation, recorded in three layers. The source line names
Claremont's Uncanny X-Men from 1975 without issues. Kurt Wagner debuts in Giant-Size X-Men (1975)
#1, so the owner chose to start there. The owner's own selection was #94, #96-108 including "the
Phoenix and Dark Phoenix material", #141-142, "#153 and the Kitty Pryde issues around it" and
#162-167. On 2026-11-16 the owner then accepted four refinements: add #95, which ends #94's story;
add the Dark Phoenix Saga, #129-138, which lies outside #96-108; read the Kitty issues as #151-153;
and keep #162-167 for the Brood saga. The published section is Giant-Size X-Men #1, then Uncanny
X-Men #94-108, #129-138, #141-142, #151-153 and #162-167: 37 issues.

Excalibur opens with the team's debut special, Excalibur: The Sword Is Drawn (1988) #1, followed by
the writer eras the source names: Claremont #1-34, Alan Davis #42-67 and Warren Ellis #83-103. The
issues between those eras are not selected. Joe Casey's Uncanny X-Men run is #394-409. Nightcrawler
(2004) #1-12, Amazing X-Men #1-19 (dated 2013 by the provider, from its first on-sale date),
Nightcrawler (2014) #1-12 and Uncanny Spider-Man (2023) #1-5 are complete series. The one-shots are
Classic X-Men (1986) #9, which carries the back-up story "The Gift", Guardians Team-Up (2015) #6,
X-Men Unlimited (1993) #49 and X-Men Legends (2021) #12, the only X-Men Legends volume with a #12.

The source has 191 positions and 187 exact issues are published. Nightcrawler (1985) #1-4, the
source's second series and positions 38 to 41, has no series at the provider. Those positions
stay in the checklist's unresolved table and in
[the metadata gap Issue](https://github.com/raymond-nassar/recap-page/issues/1422), and no other
comic or collection replaces them. The card description says that 4 comics from the source order
are not shown. [The source ledger](../scripts/data/curated-source-ledgers/nightcrawler-best-of.json)
records every source position, the failed lookup for the gap and the reviewed overlap with each
other list; the one issue shared with the Onslaught order, Excalibur (1988) #100, carries the
coordinator's reciprocal approval. The list has no Universe association: the source states no reality, and the list
follows primary continuity. Only factual metadata and cover addresses are kept. Existing saved
data is unchanged.

## Owner-selected Modern Timeline event: Avengers: Armageddon

The [guide Issue](https://github.com/raymond-nassar/recap-page/issues/1427) delivers **Avengers:
Armageddon** from the owner's 24-row table, sent on 16 Nov 2026 at 21:28 Pacific, which follows
[Comic Book Herald's Armageddon reading order](https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/armageddon-reading-order/),
read on 2026-11-17. The [owner selection](../scripts/data/owner-selections/avengers-armageddon.json)
keeps every row's table line verbatim, its section, Prologue (13) or Main Event (11), and both of
the owner's links. Comic Book Herald's issue-by-issue order is positions 1 to 24 exactly, then
lists Immortal Soldiers #1 at position 25. The owner left it out because it is not yet available
digitally; it stays an open gap in the selection, with its own
[follow-up Issue](https://github.com/raymond-nassar/recap-page/issues/1424), and the card
description says that 1 comic from the source order is not shown. No other comic replaces it.

At 22:02 Pacific the owner corrected row 1's Marvel Comics app link from
`https://www.marvelcomicsapp.com/series/5448` to `https://www.marvelcomicsapp.com/issues/25490`.
The selection records the correction beside the original table line rather than overwriting it.
Every other app link is kept exactly as given. The Wolverine: Weapons of Armageddon #2 and #4 links,
`https://www.marvelcomicsapp.com/issues/36190` and `https://www.marvelcomicsapp.com/issues/36192`,
are not yet confirmed to open those comics and stay flagged for the
[Marvel Unlimited shutdown work](https://github.com/raymond-nassar/recap-page/issues/950).

The metadata provider answered all 24 marvel.com issue IDs with HTTP 404, so every row is an
owner-confirmed identity under the evidence kind described above, confirmed in
[the identity comment](https://github.com/raymond-nassar/recap-page/issues/1427#issuecomment-6940191777)
and recorded failure by failure in
[the gap Issue](https://github.com/raymond-nassar/recap-page/issues/1426). Captain America (2025)
#6-16 reuse the eleven existing identities and their Marvel Fandom supplements unchanged. The other
twelve comics, The Will of Doom #1, Ultimate Impact: Reborn #1, Wolverine: Weapons of Armageddon
#1-4, the Comics Giveaway Day Armageddon / X-Men #1 and Avengers: Armageddon #1-5, take their cover
address from their own marvel.com page and their release date and credits from the Grand Comics
Database. Avengers (2026) #1 has no record there yet, so it keeps the empty owner-confirmed shape
and the gap Issue records it. The Will of Doom #1 is supplemented here only; One World Under Doom
keeps its own row unchanged, as it did for Captain America (2025) #6. No page count is taken.

The Grand Comics Database source was approved by the owner on 2026-11-16 for these comics. Its
twelve records, in [the records file](../scripts/data/owner-gcd/issues.json), each keep the issue's
address, its API address and the retrieval date, 2026-11-17, with the database's attribution and
licence at the top. They are comics.org issues 2788160, 2835650, 2815656, 2823756, 2830326,
2835432, 2827769, 2839942, 2850495, 2860616, 2867185 and 2874401. A row may take a database value
only if it equals the pinned record. The description's "Chip Zdarsky's 2026 Avengers event" rests
on those records: all five Avengers: Armageddon issues, 2839942, 2850495, 2860616, 2867185 and
2874401, credit Chip Zdarsky with the script.

The database's records are licensed under CC BY-SA 4.0, so everything derived from them is kept
out of the MIT grant. LICENSE names three files as adaptations under that licence, with the
database's address, the licence's address and what was adapted: the records file,
[the owner mapping](../scripts/data/owner-mappings/avengers-armageddon.json), which copies the
values and names the source beside each field, and the list's
[data file](../src/data/avengers_armageddon.json). The data file must be among them because it is
what the app loads, and it carries the adapted release dates and credits, marked
`owner-gcd-supplement`, for each of the twelve comics. A check in the test suite reads every tracked
JSON file and fails if one carrying a database source, a database supplement or a dated database
issue record is not named in LICENSE, or if a named file stops carrying one, so the share-alike
data cannot settle in a file the MIT grant appears to cover. In the app, each of the twelve comics'
notes credits the Grand Comics Database, and the
list's reading screen and Preview carry one credit line that links the database and the Creative
Commons licence and says the data was rearranged; the order's Markdown notice repeats it. The
catalog card and Preview count the comics whose details come from each source. The reader-facing
wording is the owner's approved plain wording, recorded on the guide Issue.

The card credits the owner's selection, "Selected by raymond-nassar for Modern Timeline", and its
source button reads "Visit Comic Book Herald", following One World Under Doom; the source-credit
revision cites [the owner's decision](https://github.com/raymond-nassar/recap-page/issues/1427#issuecomment-6940211082).
The list sits in the 2026 group after Captain America (2025) Hell's Angel and before Marvel Zombies
in the manifest. It has no Universe association. Its reports compare it with the existing library;
the only shared originals are all six of Doom's Shadow, all five of Hell's Angel, The Will of Doom
#1 and Captain America (2025) #6 with One World Under Doom, and Ultimate Impact: Reborn #1 with New
Ultimate Universe. The coordinator's source, insertion and overlap review on 2026-11-17 approved
each as related and kept separate. This is model authority, not a human review. Comic image bytes
and narrative prose are excluded, availability stays unknown, and existing saved data is unchanged.

## Marvel Comics app links from Comic Book Reading Orders

**Open in Marvel app** opens a comic in the Marvel Comics app when the app has a link for it ([#950](https://github.com/raymond-nassar/recap-page/issues/950)).
Those links come from [Comic Book Reading Orders](https://comicbookreadingorders.com/marvel/event-timeline/),
whose 2026-08-20 grant is quoted above. The owner reported on 2026-11-17 that the site had been
updated to link its reading orders to the new app, and that it uses plain links with no identifiers
or affiliate codes. That evening the owner directed that the links be collected under the existing
grant. The grant's two exclusions still apply, and on 2026-11-17 the owner ruled that the four era
orders (Marvel NOW!, All-New All-Different Marvel, Marvel Legacy and A Fresh Start) are part of the
Marvel Master Reading Order.

**How they were collected.** A separate session read the site once, between 05:11:35 and 06:23:54
UTC on 2026-11-18. It requested only comicbookreadingorders.com, read robots.txt first, and read 284
pages, every one HTTP 200. Seventeen pages were skipped unread because they belong to the Master
Reading Order or are Patreon only. Six era pages were read and then left out of every count, and the
owner's ruling later placed them in the Master Reading Order. Two slips are
recorded rather than hidden. Four event pages were requested a second time after a transport
failure, so the site received four extra requests. One TCP connection test was made to github.com,
which sent no request and no data. No Marvel, Marvel Comics app or WEBTOON address was requested,
then or since. Matching against this project's comics was done offline from that saved copy, and no
page markup from the site is committed.

**What was kept.** The matcher produced 36,108 rows. The generator,
`scripts/marvel-comics-app-links.mjs`, keeps a comic when either of these is true:

- It has an exact match with exactly one published link. That gives 11,783 comics.
- The site dates it one year apart from our record, it has no exact link, and it carries exactly one
  number. The owner approved these on 2026-11-17. There are 2,691 one-year-apart rows, and 2,667 of
  them carry a link, covering 1,373 comics. Twelve of those comics already have an exact link with a
  different number, and the exact link is kept. Of the 1,361 left, Spider-Verse (2014) #1 carries two
  numbers (viewer 12507 and viewer 18005), so it is left out under one number per comic. That adds
  1,360.

That is 13,143 links in total, drawn from 268 of the pages read. The 11 comics the matcher marked as
conflicts are left out, and so is every other ambiguous row. The generator also refuses any link
that is not the site's published `https://www.marvelcomicsapp.com/viewer/<number>` address.
It never builds a viewer address from an issues address or the reverse. It also refuses any page on
the excluded list, and any number two comics would share. None of those refusals fired on this
input, and its tests prove each one on rows written for this project.

**What ships.** `scripts/data/marvel-comics-app-links/links.json` keeps every link with its
basis and source evidence: page references for these links, or the named offline source for the
later export below. `src/data/marvelComicsAppLinks.js` is generated from
it as comic and number pairs. The app reads the pairs synchronously, so Read never waits on a lookup
before opening a tab (constraint 7). Nothing is fetched at run time and nothing is uploaded
(constraint 3). A link only says where a comic can be opened. It never sets or changes the
availability record, and every availability state stays as it was (constraint 6). Run
`node scripts/marvel-comics-app-links.mjs --check` to confirm the module matches its input. To rebuild
it from a new offline match file, run `--import <file>` and then the script with no arguments.

**Checks by the owner.** On 2026-11-17 the owner hand-checked a 40-link sample of exact matches and
all 40 opened the right comic. For Amazing Spider-Man Annual (1964) #1, the owner's own link (an
issues address) and the site's (a viewer address) open the same comic. The site's link goes straight
to the reading screen, so the owner chose the site's links "for now". On 2026-11-18 the owner hand-checked
a 20-link sample of one-year-apart links, and all 20 opened the same comic.

**Credit.** From 2026-11-17 every list holding at least one of these comics carried, on its page and
in its preview, "Marvel Comics app links from Comic Book Reading Orders, used with permission." On
2026-11-19 the owner moved that credit to About: "We don't need to display the source for links in
the reading lists. Keep that in the About screens. I only want to credit curated reading lists (i.e.
ones that come from a website), not the individual issue links themselves." About now carries a
"Comic link credits" section in the owner's approved words, thanking werhsdnas of the Continuity
Guide Discord server and Comic Book Reading Orders. Credits for curated lists that follow a website
are unchanged. The later export's contributor is recorded separately below.

**Current launch policy.** The release-wide transition in [Issue 1601](https://github.com/raymond-nassar/recap-page/issues/1601)
supersedes the earlier date-based behavior recorded below. Only a verified Marvel Comics app
viewer link opens a comic directly; without one, the reading action opens the general Marvel Comics
website, not a prefilled search or a guaranteed issue. Old issue IDs and Marvel Unlimited reader
references remain available for saved-data compatibility, but they no longer select a specific
comic, trigger a lookup, or identify a viewer (`src/js/reader.js:70-77`, `src/open.js:105-111`,
`packaging/android/web/reader.js:47-58`, `packaging/ios/RecapPage/NavigationPolicy.swift:84-103`).

**Historical note.** The following launch paragraph is preserved verbatim from the earlier route
decision. It describes the behavior at that time and is superseded by the current policy above.

**Where Read goes.** A comic with a link opens in the Marvel Comics app, from today. A comic without
one keeps what it did before: Marvel Unlimited until December 7, 2026, then the Marvel Comics website.
On the comic's page, the list's current comic, and each row's More actions, Reading options offers
the Marvel Comics app and Marvel Unlimited until December 7. Where the owner has confirmed a
library book that collects the comic, it also offers Hoopla and Libby. Nothing a reader has saved
is changed, and the links are not written into saved data or backups.

### Marvel Comics app addresses using Marvel Unlimited issue numbers

On 18 November 2026 the owner relayed a message from Comic Book Reading Orders:
"The easiest way is to use the Marvel Unlimited issue IDs which still work."
The example was New Mutants (1983) #98: Marvel issue number 10441 opens through
`https://www.marvelcomicsapp.com/mu/issues/10441`. This route uses the Marvel issue
number, not the number in either an issues address or a viewer address.

The owner approved a separate follow-up after the viewer-link change, subject to
a stratified hand-check. On 18 November 2026 the owner checked 30 addresses.
All 12 comics without useful Marvel Unlimited data opened correctly. Among 12
comics recorded on Marvel Unlimited, 10 opened correctly, one was left blank,
and Sub-Mariner Comics (1941) #10, issue 11185, opened the app's home page. All
six already-linked comparison rows opened the same comic as their viewer links;
the viewer links opened directly in the reading screen.

The owner then decided to add both groups, accepting that some comics recorded
on Marvel Unlimited may open the app's home page. The coordinator excluded issue
11185 alone because that result is known. The approval adds 6,043 positive,
unlinked issue numbers: 2,189 from the Marvel Unlimited group and 3,854 from the
other group. With 13,143 viewer links, 19,186 comics have a Marvel Comics app
link. Negative stand-ins cannot supply a Marvel issue number and are always excluded.

The generator reads the local catalog and freezes approved positive, unlinked
issue numbers in `scripts/data/marvel-comics-app-links/mu-issues.json`. It checks
their group against the recorded date and refuses numbers that already have a
viewer link. Later catalog additions do not gain approval automatically.
`node scripts/marvel-comics-app-links.mjs --check` checks both bundled modules.
No network request is made to collect, generate or validate these addresses.

Viewer links remain the first choice. A listed issue number uses the new address
for Read and the Marvel Comics app choice in Reading options. The launcher
requires the number to name the same comic as its issue reference. Comics outside
the approved set retain their existing behavior, and availability records and
saved data are unchanged. At that delivery, the existing credit named only links collected
from the site; a credit change and revised release-note total awaited the owner.

No public lifetime guarantee for this route was found. The team's statement and
the owner's checks are evidence of current behavior, not a promise that a comic
is available or that the route will survive the Marvel Unlimited closure.

### Marvel Comics app links from the Continuity Guide Discord export

On 19 November 2026 the owner supplied a private export and described its credit, method,
hand-check and retention instructions:

> credit for these new set of links goes to user werhsdnas from the Continuity Guide discord server. They used the issue ID replacement method to go through all of the old urls in the emreparker API and replaced them with the new ones from WEBTOON. I've already done a handcheck of \~40 issues for a good sample size and they all seem to work. Keep the file privately out of the repo.
>
> You can build the implementation work, just not submit PRs until 4:30 pm.

This is the owner's report of the contributor's collection method, not a claim that the project
collected the links itself. This project made no request to Marvel, the Marvel Comics app or
WEBTOON. Matching and generation used the private file offline; the file and its unmatched rows
are not committed. The file's SHA-256 is
`0477bb37c1e18906738c626340efd5f75e517db43b679852fc9c4fa86881a48a`.
Its 36,985 data rows have 36,985 distinct app numbers, no duplicate numbers and no malformed rows.
Every address is exactly the viewer address for its row's app number.

**Selection.** The earlier title, issue-number and on-sale-year matcher was reused without new
aliases or inferred identities. Before consistency checks, 17,065 rows matched exactly, 13 needed
the one-year-apart rule, 30 were otherwise ambiguous and 19,877 were unmatched. Of the unmatched
rows, 17,440 had no matching series and issue number, and 2,437 differed in year. These are row
counts, not proof that every unmatched row represents a comic absent from the catalog.
Thirty comics received several exact app numbers, covering 63 conflicting rows. They were left
unchanged. The remaining 17,002 exact selections are recorded with source
`continuity-guide-discord-2026-11-19` and basis `exact` in the committed link input.

The earlier one-year-apart approval does not extend to this source. Twelve of its 13 shifted rows
also have an exact match; the other, Hulk Annual (1999) #1, would point to viewer 31261, dated
November 2000 in the file. It keeps its existing Marvel issue-number fallback instead.
Other ambiguous and unmatched rows also change nothing.

**Result.** Of the 17,002 selections, 12,732 agree with an existing viewer link, eight correct an
existing number and 4,262 replace a Marvel issue-number fallback. The latter comprise 1,614 comics
from the earlier recorded-Marvel-Unlimited group and 2,648 from its other group. No previously
unlinked comic gains a link. Another 403 earlier Comic Book Reading Orders selections remain,
with their page evidence retained. The combined table has 17,405 viewer links: 17,375 exact and
30 from the earlier one-year-apart approval. The frozen fallback set shrinks to 1,781, leaving
19,186 comics linked in total. Sub-Mariner Comics (1941) #10 remains excluded.

The eight corrections are recorded explicitly for comparison:

| Comic | Earlier viewer number | Export viewer number |
|---|---:|---:|
| New Avengers: Illuminati (2006) #1 | 27241 | 2426 |
| Fantastic Four (2012) #5 | 16759 | 16761 |
| Secret Avengers (2014) #11 | 17183 | 17757 |
| Avengers (2016) #1.1 | 28623 | 28610 |
| Nova (2016) #1 | 27554 | 28774 |
| Star-Lord (2016) #1 | 27719 | 28831 |
| X-Force (2019) #1 | 30314 | 32044 |
| X-Men Annual (2023) #1 | 34824 | 23424 |

Uncanny Avengers (2015) #2 and #3, X-Force (2019) #2 through #4, and Punisher Kills the Marvel
Universe (1995) #1 raised additional identity or date questions in the offline comparison.
They remain unchanged, not silently corrected. The first five are among the 30 conflicting
comics; the last has no selected exact replacement.

**Reproduction and limits.** The input records the contributor, owner-reported method, receipt
date, file digest and row count under the source identity, not a fabricated source page.
The generator's `--import <matches.json>` merges an offline match file bearing that source
identity into the existing selections. It accepts exact matches only for this source and retains
the original page and permission checks for Comic Book Reading Orders. Invalid viewer addresses,
unknown sources, conflicts and shared viewer numbers remain refused or excluded; a collision
between a new selection and a retained comic refuses the combined input. Regenerating the
fallback set uses its existing approved groups, recorded date and exclusions, less comics now
holding viewer links. `--check` reproduces both bundled modules from the committed inputs without
the private export.

The source is credited to werhsdnas of the Continuity Guide Discord server. The owner's reported
hand-check establishes that about 40 links worked for them; it is not an individual check of the
eight corrections or a promise of availability. Saved data, backups, availability states and the
reader-launch mechanism are unchanged by this link-table update.

Later reading-list deliveries repeat the same offline matching with
`--import <private-export.csv> --new-catalog`, after rebuilding the catalog, as described in
[the maintainer workflow](MAINTAINING.md#refresh-comic-reading-links). The command verifies this
file's pinned SHA-256, applies the original exact title, issue-number and on-sale-year rules
against the entire catalog, and imports only identities without a verified viewer. It preserves all earlier
viewer selections, approved fallback numbers and exclusions. New comics without a unique exact
match stay without a new app link and are recorded separately from approved fallbacks, so a catalog
addition cannot silently acquire an unapproved Marvel issue-number address. Repeating the command
does not copy the CSV or its unmatched source rows into the repository.

#### Exact matches from Marvel details addresses

The owner approved an additional offline match from existing Marvel issue-page slugs. The
check compares the full slug with the export's explicitly dated series title and issue number,
without aliases, publication-year guesses, or reuse of the number in the Marvel URL. Multiple
identities or viewers, conflicting metadata, and Find-only holds do not gain a link. Repeated
appearances of the same identity count once, but contradictory appearances can block a match.

The pass selected 738 direct viewers, including Ultimate X-Men (2024) #21. The selected input
marks these `details-slug`; the export credit and digest above are unchanged. Marvel Graphic
Novel (1982) #1, catalog ID 43439, stayed unlinked because its recorded sale date conflicts with
the candidate. No requests were made to expand the match source. The link table changed; comic
identities, reading-list positions, saved data and availability did not. A verified address
does not establish subscription availability or a native app handoff.

## Ultimate Marvel introduction: Team-Up #9

For [Issue #1454](https://github.com/raymond-nassar/recap-page/issues/1454), the owner decided in
conversation on 19 November 2026 to include Ultimate Marvel Team-Up (2001) #9 at its existing
source position, despite Comic Book Herald marking it out of continuity. The frozen Intro to the
Ultimate U section now includes all 122 source positions. The comic is position 106, between
Ultimate Fantastic Four #6 and Ultimate Spider-Man #33. The
[correction record](../scripts/data/ultimate-marvel-intro-correction.json) retains the prior exclusion,
the approved description change and the earlier publication digests.

Identity 15783, series 2311, and its factual metadata were reused from the published Ultimate
Spider-Man mapping and payload. No source page, metadata service or comic image was requested.
Offline vendoring keeps all 121 earlier comic records unchanged, without
adding book labels or changing their order. The description removes only the obsolete omission
clause; placement and discovery tags stay unchanged.

The coordinator reviewed the source boundary and all 268 current-library relationships under
stronger-model authority, not human review. The one partial relationship with Ultimate Spider-Man
contains 55 shared comics, including #9; neither list contains the other, and both stay whole.
The other 267 relationships have no shared comic. Existing saved lists remain snapshots and are
not silently replaced, and their reading progress, notes and ratings are unchanged.

## Chip Zdarsky creator list: reused details

The owner approved reusing Grand Comics Database details for nine comics already published in
Avengers: Armageddon. The Chip Zdarsky data file and the creator-count evidence in its source
ledger are adaptations under the same share-alike license as those published records. The
original mapping retains each source address, and the reading list repeats the existing database
and license notice. Twelve other comics reuse previously published non-database supplements;
Avengers (2026) #1 has no published supplement and remains bare.

## Reviewed 2025 Marvel Comics app links

For [Issue #1601](https://github.com/raymond-nassar/recap-page/issues/1601), the reviewed
increment selects 21 direct viewer links from the same owner-approved Continuity Guide Discord
export credited above. These replace existing Marvel issue-number web routes, not comic identities:
Captain America (2025) #5 through #16, Avengers Academy: Marvel's Voices Infinity Comic (2024)
#43 through #45, Astonishing Avengers Infinity Comic (2025) #21 through #23, Red Hulk (2025)
#10, One World Under Doom (2025) #9 and The Will of Doom (2025) #1.

Offline adjudication used the complete series title including its start year and exact issue
number, distinguishing Infinity Comics from print issues. Each selection has one export candidate
and no viewer collision with the existing table. Recorded dates and earlier linked issues were
compared where available. The six Infinity Comics have no recorded guide date or earlier shipped
viewer control; their evidence is the unique complete identity and collision checks. Export dates
were not copied into undated catalog records. The existing generator reproduces both modules
from the committed link inputs without the private export or adjudication files.

The 21-pair selection digest is
`c37466b019ec7ee51a0612db07e74db0f3873a0c4eeabb10f47c06f3f2a883f5`.
Independent adjudication has SHA-256
`c5bdf59667f1a952090248383d5c57ef862fd23664d82ec2669f16e14ce06716`.
Owner source positions remain distinct from displayed positions: One World Under Doom #9 is
source position 84 and displayed position 83. All guide payloads, unrelated viewer links and
unrelated fallback links stay unchanged. Saved data, availability states and native launch logic
are unchanged. This is a bounded increment, not completion of the broader link sweep or proof
of an installed Marvel Comics app handoff.

## First Modern Timeline installment: comic reading links

World War Hulk, Secret Wars (2015) and the Civil War to Secret Invasion parts add 189 ordinary
direct viewer pairs from the same credited offline export. Independent review checked the series,
issue number, dates and unique viewer for each pair. The SHA-256 of the sorted JSON array of
`[issueId, viewer]` pairs is `9806b905fe4c769b52845adc9b872c8a040d314538931ca7a99948498590bd72`.
Earlier direct links and the frozen Marvel Unlimited number list are unchanged.

The 25 Secret Wars comics held to Find in that installment were lifted on December 29, 2026 by a
published correction bound to the owner's table of their Marvel.com issue addresses. Each lifted
comic keeps its identity, title, position and saved progress and gains only that address, and then
its exact viewer from the same credited offline export. The SHA-256 of their sorted
`[issueId, viewer]` pairs is `52b311eb74647d77f8f501f2af82e652e395fa7c66f689beaa435103d4a9aa5b`.
No Marvel page or provider was contacted. A reader who saved the guide before the lift gets the
same addresses on the next start, restore or cloud Load, with read marks, notes and order
unchanged. Eight explicitly identified reader records are separate
from the 189 ordinary matches.

The Secret Wars book view includes a non-counting reference under Future Imperfect to Secret Wars:
Battleworld (2015) #4. The comic is counted once, at source position 147 and issue-order position 138.
The link opens that existing position without changing saved progress.

Civil War to Secret Invasion parts 8, 11, 12 and 13 reuse the verified cover addresses for provider
issues 23067, 17338, 15886 and 21268, respectively, from already published ordinary reading orders.
The offline vendor checked matching issue identities and exact addresses. No images were downloaded,
and no other issue fields changed.

## Post-Secret Wars: Standoff through Secret Empire

- **Avengers: Standoff!** follows the 26 individual issues in a supplied checklist transcription
  received on 2026-11-26. The [Comic Book Herald page](https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/avengers-standoff-reading-order/)
  is the supplied attribution, not a new page retrieval. The checklist keeps the prelude, main
  event and epilogue in the supplied order.
- **Civil War II** follows the 154 positions in the [Comic Book Herald issue checklist](https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/civil-war-2/)
  retained on 2026-11-26, not the preceding trade timeline. There are 153 retained page witnesses
  and one maintainer-supplied transcription: position 20, between Captain Marvel #6 and
  Ultimates #8, is "Free Comic Book Day Civil War II", with no printed issue number.
  Viewer 28308 was supplied separately, not as a link on the article. The retained provider
  edition 58711 is unchanged; its #1 is edition metadata, not part of the supplied label.
  The Daily Bugle preview is recorded
  separately, not presented as a numbered reading.
- **Secret Empire** follows the [Comic Book Herald event section](https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/secret-empire/)
  retained on 2026-11-25. Of 89 positions, 85 are whole-issue readings. The split stories at
  positions 31, 69 and 86 and the unnumbered collection reference at 89 are recorded but not
  counted as whole issues. The 20 named book stops do not imply an order inside the books.
- **Road to Secret Empire** follows a separate section of that same retained page. The packet
  preserves the 16 stops, including a nested 17-step sequence at stop 12, and retains all
  118 source addresses, repeats and holdbacks independently of its 79 distinct readings.
  Only the 12 corroborated positions in stops 6 and 7 appear under their book titles. The other
  67 individual readings keep their own links. Stops 5 and 10 keep just the book titles, with
  no invented contents, giveaway, or extra checkmarks.

The four packets and approved mappings preserve the source boundaries and edition decisions.
Retained provider records and previously published records supply metadata and reusable cover
addresses. Where no provider record supplies the identity, the exact viewer comes from the
offline Marvel Comics export credited to werhsdnas of the Continuity Guide Discord. Civil War II
has eight such identities, the event has 19, the Road has four, and Standoff has none. These are
not placeholders or proof of a provider refusal. Conversely, an absent optional field stays
absent rather than becoming a claim about availability. All four guides have zero unopenable
placeholders. The same export supplies 46 separately verified viewer links for provider IDs.
Five new provider identities have neither a verified viewer assignment nor an approved fallback
and get no invented link. Prior unapproved keys and approved fallbacks are preserved.

The two X-Men Gold (2017) issues already referenced in the published Wolverine checklist now
share their exact viewer identities with the event. Only those two Wolverine slots change. The
eighteen corrections from its previous successor remain intact, and no new predecessor is needed
because identity reconciliation brings a supported saved list onto the same issue keys.

## Empyre and Blood Hunt: checklist and comic sources

Empyre preserves the 36 issue positions of the retained
[Comic Book Herald Empyre checklist](https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/empyre-reading-order/),
retrieved 2026-08-22. Blood Hunt preserves the 55 positions of a supplied transcription attributed to
[Comic Book Herald's Blood Hunt guide](https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/marvel-blood-hunt/).
The transcription was received on 2026-11-26, not fetched from the page that day.

The checklists determine reading order, not service identity. The separate offline export credited
to werhsdnas of the Continuity Guide Discord, received 2026-11-19 and checked offline for these
guides on 2026-11-26, supplies reviewed service-only identities and viewer addresses. The export
itself is not distributed. Provider identities and the available series, publication dates and
cover addresses use retained provider or published records. No new API requests were made and no
image bytes were downloaded. Service-only rows have a reader link but no provider metadata.
Optional details without reviewed evidence remain unset; neither case records a provider refusal.

Blood Hunt's Amazing Spider-Man (2022) #49 reuses the existing provider identity and viewer address,
so its reading progress is shared with the published Spider-Man guide, not a second checkmark.
The final Blood Hunt payload has 28 service-only comics; Empyre has one service-only comic and
12 other comics with absent optional fields. Neither payload adds an explicit provider refusal.

## Maintainer-supplied Ultimate Comics Thor links

For [Issue #1618](https://github.com/raymond-nassar/recap-page/issues/1618), the maintainer supplied
these four exact issue/address pairings on November 30, 2026:

| Comic | Existing catalog ID | Supplied Marvel Comics address |
|---|---:|---|
| Ultimate Comics Thor (2010) #1 | 33579 | https://www.marvelcomicsapp.com/viewer/15210 |
| Ultimate Comics Thor (2010) #2 | 33576 | https://www.marvelcomicsapp.com/viewer/15215 |
| Ultimate Comics Thor (2010) #3 | 33577 | https://www.marvelcomicsapp.com/viewer/15216 |
| Ultimate Comics Thor (2010) #4 | 33578 | https://www.marvelcomicsapp.com/viewer/15218 |

These are maintainer-supplied links, not matches from the private export or Comic Book Reading
Orders. The committed selections use basis `maintainer-supplied` and source `maintainer-issue-1618`;
the source record names the public Issue and receipt date. No comic page or image was fetched.
Each supplied viewer was unused in the earlier shared table. The legacy catalog IDs themselves
are viewer numbers for unrelated comics and must not be substituted for the supplied numbers.

The four additions retain every earlier viewer selection. Both static tables are regenerated
from their committed inputs. The historical Marvel Unlimited approval input and its exclusions
stay intact; its derived active number list omits these four now-linked comics. The guide's
membership, positions 99 through 102, comic records, saved-data and backup formats, availability
states and reader-launch behavior are unchanged. A direct link is not a claim of availability
or evidence of an installed-app handoff.

## Setup to Modern Timeline description

[Issue #1596](https://github.com/raymond-nassar/recap-page/issues/1596) approves a story-focused
description for this optional guide. The [copy revision](../scripts/data/setup-guide-description-revision.json)
keeps the previous and approved sentences and verifies that the rest of the reading list is unchanged.
Earlier reviews can recover the exact copy they saw without changing their approval records.
The title, all 21 comics and their order, and existing saved notes and reading progress stay the same.

## Krakoa era

[Issue #1619](https://github.com/raymond-nassar/recap-page/issues/1619) requests the full Krakoa era.
The five phase lists follow the Single Issues panel of the
[Comic Book Reading Orders Krakoa era guide](https://comicbookreadingorders.com/marvel/events/x-men-krakoa-era-reading-order/),
retrieved on 2026-11-30, in its displayed order. That panel has 544 positions. The owner decided on
2026-11-30 to split them into five consecutive ranges of 12, 92, 136, 168 and 136 positions, one list
per phase from House of X and Powers of X through Fall of X. The ranges are an editorial partition,
not headings on the source page, and the 544 positions are not described as every Krakoa era comic.
Each phase has a [factual ledger](../scripts/data/curated-source-ledgers/krakoa-dawn-of-x.json)
and a local checklist that record every source position, label and failed lookup.

Of the 544 positions, 537 resolve to exact provider issues and ship in source order. The other
seven each match two provider records for the same issue, so neither record is chosen: Wolverine
(2020) #1 at position 75, Fallen Friend: The Death of Ms. Marvel #1 at 402, X-Men: Hellfire Gala
2023 #1 at 409 and Ms. Marvel: The New Mutant #1 to #4 at 433 to 436. They stay in the ledgers and
checklists without a guessed comic or placeholder, and
[Issue #1637](https://github.com/raymond-nassar/recap-page/issues/1637) tracks them. Dawn of X and
Destiny of X each hold one of these positions and Fall of X holds five.

Three neighboring events keep their own guides. The source includes the X of Swords lead-ins,
Excalibur (2019) #12 and X-Men (2019) #12, nine lead-ins to A.X.E.: Judgment Day and Immortal
X-Men #9 and #10 from Sins of Sinister, while the main issues of those events are read in their
existing guides. The checklists name each of these as a crossover. The Jonathan Hickman's X-Men
description now ends by pointing to House of X and Powers of X, through a sealed description
revision, and its comics are unchanged.

The complete-library content review compared 374 source orders for each phase. House of X and
Powers of X is wholly contained in Jonathan Hickman's X-Men, Reign of X wholly contains X-Men:
Inferno and Fall of X wholly contains Fall of the House of X and Rise of the Powers of X. Every
other overlap is partial. Shared comics keep their original keys, so reading progress is shared
rather than duplicated. Source viewer numbers are not provider identities. The same offline link
refresh added 254 exact viewer links from the private export, so 535 of the 537 comics now have a
shared verified app link. X-Men Unlimited: X-Men Green (2022) #1 and #2 had no exact match and use
the app's normal website fallback. No source prose,
provider description or image bytes were copied.

## Acts of Vengeance

[Issue #1616](https://github.com/raymond-nassar/recap-page/issues/1616) requests the
[Comic Book Reading Orders event guide](https://comicbookreadingorders.com/marvel/events/acts-of-vengeance-reading-order/).
The public Single Issues panel was retrieved on 2026-11-30. Its 70 positions match the historical
batch-four resolution in order and issue identity. The current Cloak and Dagger labels use the
expanded series title, and the first issue of the second Damage Control series shows its year
separately. The [factual ledger](../scripts/data/curated-source-ledgers/acts-of-vengeance.json)
records those aliases. Comic Book Herald's separate event guide includes additional selections
and does not determine the sequence here.

This supplemental checklist leaves the frozen historical program unchanged. All 68 historical
provider matches were confirmed again by exact issue and series. Web of Spider-Man (1985) #62
and #63 remain at source positions 63 and 64 in the ledger and checklist. The complete configured
series lookup returned neither exact issue, so they are not shipped as guessed comics or
placeholders. [Issue #1620](https://github.com/raymond-nassar/recap-page/issues/1620) records
the failed lookup. The event stays after Atlantis Attacks and before Days of Future Present.
The existing event classification makes it browsable through Genres and Copper Age, without
changing the Modern Timeline cutoff. The historical source marks it main continuity; no new
Universe association was added.

The complete-library content review compared 374 visible or retained source orders and found
16 partial overlaps, with no duplicate or subset. The shared comics keep their original keys and
positions in both guides. The source shows a viewer number for all 70 rows, but those numbers
are not provider identities. Of the 68 included comics, 59 have a shared verified app link: 37
already existed and 22 were added by the offline link refresh run for this delivery, each an exact
match from the private export and the same viewer the link sweep selected. The other nine use the
app's normal website fallback, and
[Issue #1624](https://github.com/raymond-nassar/recap-page/issues/1624) tracks their missing
links. No link was written by hand, and no Marvel Unlimited access is claimed. No source prose,
provider description or image bytes were copied.

## Full Avengers Disassembled and Siege, and Dark Reign before Siege

[Issue 1626](https://github.com/raymond-nassar/recap-page/issues/1626) adds complete readings of
two events that the timeline previously offered only in shorter form. The owner supplied
[Comic Book Herald's Avengers Disassembled guide](https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/guide-part-2-disassembled/)
and [Siege checklist](https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/guide-part-13-siege-checklist/),
both retrieved on 2026-11-30. Each follows the Comic Book Herald packet route: the frozen packet,
mapping and overlap report for each list sit under the packet, mapping and overlap folders in
`scripts/data`, and the local checklists are generated from the reviewed mappings.

The [Avengers Disassembled checklist](../src/data/orders/avengers-disassembled-tie-ins.md) accounts
for all 34 source positions as 34 exact comics, with no repeat or gap. The
[Siege checklist](../src/data/orders/siege-tie-ins.md) accounts for 39 source positions as 38 exact
comics and one open metadata gap. Position 3, Origins of the Siege #1, has no record with the
metadata provider, so it is not published; its failed lookups are recorded in the packet and in
[Issue 1629](https://github.com/raymond-nassar/recap-page/issues/1629). Position 32 reads
"Fallen (not official title at present)" in the source. The owner chose Sentry: Fallen Sun (2010)
#1 for it, as recorded in [Issue 1630](https://github.com/raymond-nassar/recap-page/issues/1630);
the packet records this as an owner identity decision, not a match inferred from the source.

Source review and relationship review for both packets were model reviews by Claude Opus 5.5 on
2026-11-30 and 2026-12-01, recorded with stronger-model authority, not as human review. Two of the
relationship decisions rest on the owner's choices for the shorter lists; the rest are the model's
judgments.

The [Dark Reign checklist](../src/data/orders/dark-reign-before-siege.md) is a project-curated
selection derived from the 107-comic Siege with a Dark Reign prelude checklist. It keeps that
checklist's order and removes the 29 originals that the full Siege checklist contains, leaving 78
distinct originals, so a reader of both new lists meets each comic once. Its source-occurrence
numbers are positions in the 107-comic checklist. The owner approved its title, description and
identifier, and its place immediately before Siege on the timeline.

The five-comic Avengers Disassembled list and the 107-comic prelude stay in the catalog with their
identifiers and contents unchanged; only their timeline places move to the new lists. Saved copies
of either keep working, and no saved-data or backup format changes.

## Owner-selected Modern Timeline additions

On 2026-12-02 the repository owner chose a set of story arcs, character runs and events to add to the
Modern Timeline, each with its name, year and description in the owner's own words. Each list follows
the curated reading-order route: its checklist is authored in this repository under
`src/data/orders`, its card credits "Selected by raymond-nassar for Modern Timeline", and its source
link opens the list's own guide Issue, as the owner chose. The owner dropped the requested tag field,
because the card has no place for one. Each list is typed as an event so that it appears on the
timeline, at the end of its year in the owner's order; the owner chose on 2026-12-02 to include the
character runs as well as the events.

Every comic was resolved to a single marvel.com issue identity by exact title within its series in
[the metadata provider](https://marvel.emreparker.com/v1), retrieved on 2026-12-02. The owner's
marvel.com links are kept as links only, and no marvel.com or read.marvel.com page was read. No Grand
Comics Database record was used, so nothing here is under its licence. The 24 lists below
publish 256 exact comics from 292 source positions.

| List | Year | Guide Issue | Source positions | Published | Gaps |
|---|---|---|---|---|---|
| [Fantastic Four by Jonathan Hickman](../src/data/orders/fantastic-four-hickman.md) | 2009 | [#1685](https://github.com/raymond-nassar/recap-page/issues/1685) | 54 | 54 | 0 |
| [Captain Marvel: In Pursuit of Flight](../src/data/orders/captain-marvel-in-pursuit-of-flight.md) | 2012 | [#1686](https://github.com/raymond-nassar/recap-page/issues/1686) | 6 | 6 | 0 |
| [Immortal Hulk](../src/data/orders/immortal-hulk.md) | 2018 | [#1687](https://github.com/raymond-nassar/recap-page/issues/1687) | 51 | 50 | 1, [#1678](https://github.com/raymond-nassar/recap-page/issues/1678) |
| [Miles Morales: Straight Out of Brooklyn](../src/data/orders/miles-morales-straight-out-of-brooklyn.md) | 2018 | [#1688](https://github.com/raymond-nassar/recap-page/issues/1688) | 6 | 6 | 0 |
| [Captain Marvel: Re-Entry](../src/data/orders/captain-marvel-re-entry.md) | 2019 | [#1689](https://github.com/raymond-nassar/recap-page/issues/1689) | 5 | 5 | 0 |
| [Fantastic Four: Whatever Happened to the Fantastic Four?](../src/data/orders/fantastic-four-whatever-happened.md) | 2022 | [#1690](https://github.com/raymond-nassar/recap-page/issues/1690) | 6 | 6 | 0 |
| [Black Panther: Reign at Dusk](../src/data/orders/black-panther-reign-at-dusk.md) | 2023 | [#1691](https://github.com/raymond-nassar/recap-page/issues/1691) | 10 | 10 | 0 |
| [Captain America: Stand](../src/data/orders/captain-america-stand.md) | 2023 | [#1692](https://github.com/raymond-nassar/recap-page/issues/1692) | 6 | 6 | 0 |
| [Immortal Thor: All Weather Turns to Storm](../src/data/orders/immortal-thor-all-weather.md) | 2023 | [#1693](https://github.com/raymond-nassar/recap-page/issues/1693) | 5 | 5 | 0 |
| [Incredible Hulk: Age of Monsters](../src/data/orders/incredible-hulk-age-of-monsters.md) | 2023 | [#1694](https://github.com/raymond-nassar/recap-page/issues/1694) | 6 | 6 | 0 |
| [Scarlet Witch: The Last Door](../src/data/orders/scarlet-witch-last-door.md) | 2023 | [#1695](https://github.com/raymond-nassar/recap-page/issues/1695) | 5 | 5 | 0 |
| [Doctor Strange: The Life of Doctor Strange](../src/data/orders/doctor-strange-life.md) | 2023 | [#1696](https://github.com/raymond-nassar/recap-page/issues/1696) | 5 | 5 | 0 |
| [Daredevil: Hell Breaks Loose](../src/data/orders/daredevil-hell-breaks-loose.md) | 2023 | [#1697](https://github.com/raymond-nassar/recap-page/issues/1697) | 5 | 5 | 0 |
| [Ms. Marvel: The New Mutant](../src/data/orders/ms-marvel-new-mutant.md) | 2023 | [#1698](https://github.com/raymond-nassar/recap-page/issues/1698) | 4 | 4 | 0 |
| [Sabretooth War](../src/data/orders/sabretooth-war.md) | 2024 | [#1699](https://github.com/raymond-nassar/recap-page/issues/1699) | 10 | 10 | 0 |
| [The 8 Deaths of Spider-Man](../src/data/orders/the-8-deaths-of-spider-man.md) | 2024 | [#1700](https://github.com/raymond-nassar/recap-page/issues/1700) | 12 | 12 | 0 |
| [Deadpool: Blood Bond](../src/data/orders/deadpool-blood-bond.md) | 2024 | [#1701](https://github.com/raymond-nassar/recap-page/issues/1701) | 5 | 5 | 0 |
| [Iron Man: The Stark-Roxxon War](../src/data/orders/iron-man-stark-roxxon-war.md) | 2024 | [#1702](https://github.com/raymond-nassar/recap-page/issues/1702) | 5 | 5 | 0 |
| [Moon Knight: Fist of Khonshu](../src/data/orders/moon-knight-fist-of-khonshu.md) | 2024 | [#1703](https://github.com/raymond-nassar/recap-page/issues/1703) | 5 | 5 | 0 |
| [Storm: Earth's Mightiest Mutant](../src/data/orders/storm-earths-mightiest.md) | 2024 | [#1704](https://github.com/raymond-nassar/recap-page/issues/1704) | 5 | 5 | 0 |
| [Spider-Gwen: The Ghost-Spider](../src/data/orders/spider-gwen-ghost-spider.md) | 2024 | [#1705](https://github.com/raymond-nassar/recap-page/issues/1705) | 5 | 5 | 0 |
| [X-Manhunt](../src/data/orders/x-manhunt.md) | 2025 | [#1706](https://github.com/raymond-nassar/recap-page/issues/1706) | 8 | 7 | 1, [#1679](https://github.com/raymond-nassar/recap-page/issues/1679) |
| [Imperial](../src/data/orders/imperial.md) | 2025 | [#1707](https://github.com/raymond-nassar/recap-page/issues/1707) | 9 | 9 | 0 |
| [X-Men: Age of Revelation](../src/data/orders/x-men-age-of-revelation.md) | 2025 | [#1708](https://github.com/raymond-nassar/recap-page/issues/1708) | 54 | 20 | 34, [#1680](https://github.com/raymond-nassar/recap-page/issues/1680) |

Immortal Hulk leaves one source position unpublished (position 1, Immortal Hulk (2018) #0), because the metadata provider has no record of that comic; the checklist lists each one under its unresolved source positions, and [#1678](https://github.com/raymond-nassar/recap-page/issues/1678) records the failed lookups. X-Manhunt leaves one source position unpublished (position 8, X-Manhunt Omega (2025) #1), because the metadata provider has no record of that comic; the checklist lists each one under its unresolved source positions, and [#1679](https://github.com/raymond-nassar/recap-page/issues/1679) records the failed lookups. X-Men: Age of Revelation leaves 34 source positions unpublished (position 6, Amazing X-Men (2025) #2; position 7, Amazing X-Men (2025) #3 and 32 more), because the metadata provider has no record of those comics; the checklist lists each one under its unresolved source positions, and [#1680](https://github.com/raymond-nassar/recap-page/issues/1680) records the failed lookups. No other comic takes a missing position, and each card says how many comics from the source order it leaves out.

Punisher MAX: In the Beginning [#1681](https://github.com/raymond-nassar/recap-page/issues/1681), Infernal Hulk [#1682](https://github.com/raymond-nassar/recap-page/issues/1682), Death Spiral [#1683](https://github.com/raymond-nassar/recap-page/issues/1683) and
Queen in Black [#1684](https://github.com/raymond-nassar/recap-page/issues/1684) are held: the metadata provider matched none of their comics, so none of
them is published until the owner has researched them. Queen in Black was later published, as
[described below](#queen-in-black). The owner's own description of Spider-Gwen:
The Ghost-Spider was too short for a card, so its description was written under the owner's
delegation. Welcome Back, Frank, Sins of Sinister and
Avengers: Armageddon were already in the catalog and are unchanged, Hulk War: Infernal Rage waits for
its first issue in 2027, and the Ultimate Universe stays out by the owner's choice.

Each list is compared with the whole existing library, and the owner decides how overlapping lists
relate. Comic image bytes and narrative prose are excluded, availability stays unknown, and existing
saved data is unchanged.

### Queen in Black

The owner's Queen in Black list ([#1684](https://github.com/raymond-nassar/recap-page/issues/1684))
is published under [#1543](https://github.com/raymond-nassar/recap-page/issues/1543) as a 2026
Modern Timeline event after Avengers: Armageddon. The owner added Knull (2026) #1 to #5 as a
lead-in, so the checklist keeps 23 source positions and publishes 18 exact comics. The owner
approved its name and description on 2026-12-28. Every published comic uses the owner-confirmed
identity already shipped in the Venom guide, so a reader marks each one read once for both lists.

Five source positions stay unpublished because the metadata provider has no record of them:
position 6, Amazing Spider-Man 1000/Queen In Black #1 (prelude); position 13, Venom (2025) #260;
position 17, Venom (2025) #261; position 18, Black Cat (2025) #14; and position 23, Venom (2025)
#262. [#1684](https://github.com/raymond-nassar/recap-page/issues/1684) and
[#1548](https://github.com/raymond-nassar/recap-page/issues/1548) record them and their lookups.

Position 12, listed by the owner as Thor (2026) #1, is published as QUEEN IN BLACK: THOR (2026) #1,
issue 135830, the comic the Marvel Comics app lists under this event in the same month. The owner
confirmed that identity on 2026-12-29 and supplied its Marvel Comics app link, viewer 36355, which
is recorded on [#1543](https://github.com/raymond-nassar/recap-page/issues/1543#issuecomment-8189620640).
The independent stronger-model review of 2026-12-28 approved every comparison with the existing
library, recorded in the [batch approval](../scripts/data/cbro-spotlights-batch-approval.json), and
left position 12 to the owner.

### Additions from the 20 essentials since Secret Wars article

On 2026-12-29 the repository owner checked the Modern Timeline against Comic Book Herald's
[20 Essential Marvel Comics Since Secret Wars Fast Track (2016 - 2026)](https://www.comicbookherald.com/20-essential-marvel-comics-since-secret-wars-fast-track-2016-2026/),
retrieved on 2026-12-29, leaving out only The Unbeatable Squirrel Girl and The Unbelievable
Gwenpool. The owner approved a new placement rule for owner-selected character and creator runs,
recorded in [the batch delivery guide](BATCH_READING_LIST_DELIVERY.md), and approved every name and
description below. Each list follows the curated reading-order route, credits "Selected by
raymond-nassar for Modern Timeline", and links the article as its source, so no guide Issue was
opened. Each is typed as an event at the end of its year, and none repeats a comic already on the
timeline. The 15 new lists publish 197 exact comics, with no gaps.

| List | Year | Published |
|---|---|---|
| [Vision (2015)](../src/data/orders/vision-2015.md) | 2015 | 12 |
| [All-New Wolverine](../src/data/orders/all-new-wolverine.md) | 2015 | 7 |
| [Ms. Marvel by G. Willow Wilson](../src/data/orders/ms-marvel-by-g-willow-wilson.md) | 2015 | 6 |
| [The Road to Civil War II](../src/data/orders/ultimates-before-civil-war-ii.md) | 2016 | 6 |
| [All-New Wolverine after Civil War II](../src/data/orders/all-new-wolverine-after-civil-war-ii.md) | 2016 | 23 |
| [Ms. Marvel after Civil War II](../src/data/orders/ms-marvel-after-civil-war-ii.md) | 2016 | 27 |
| [Black Panther by Ta-Nehisi Coates](../src/data/orders/black-panther-by-ta-nehisi-coates.md) | 2016 | 50 |
| [Hawkeye by Kelly Thompson](../src/data/orders/hawkeye-by-kelly-thompson.md) | 2016 | 16 |
| [Ultimates 2](../src/data/orders/ultimates-2.md) | 2016 | 6 |
| [Ultimates 2 after Secret Empire](../src/data/orders/ultimates-2-after-secret-empire.md) | 2017 | 3 |
| [Black Bolt](../src/data/orders/black-bolt-2017.md) | 2017 | 12 |
| [Thanos Wins](../src/data/orders/thanos-wins.md) | 2017 | 6 |
| [Cosmic Ghost Rider](../src/data/orders/cosmic-ghost-rider-2018.md) | 2018 | 5 |
| [Thor after War of the Realms](../src/data/orders/thor-after-war-of-the-realms.md) | 2019 | 4 |
| [Daredevil after Devil's Reign](../src/data/orders/daredevil-after-devils-reign.md) | 2022 | 14 |

Four existing stops were extended with the article's picks, each in reading order and with the
article named as its second source. Thor before War of the Realms adds Mighty Thor (2015) #6 to #23
and #700 to #706 after its position 28, from 51 to 76 comics. The Road to Blood Hunt adds Moon
Knight (2021) #1 to #7 and #9 to #12 after its position 8 and #19 to #30 after its position 15, from
32 to 55; Moon Knight (2021) #8 is not repeated because Devil's Reign already reads it. The Road to
One World Under Doom adds Fantastic Four (2022) #8 to #12, #15 to #20 and #23 to #27 before its
position 5, from 4 to 20, and its description now names the run. The added rows carry no source
position, and each ledger in [the curated source ledger folder](../scripts/data/curated-source-ledgers/)
records them with the article's section. Moon Knight: Fist of Khonshu
([#1703](https://github.com/raymond-nassar/recap-page/issues/1703)) adds Vengeance of the Moon
Knight (2024) #8 and #9 before its #1 and Fist of Khonshu #6 to #15 after its #5, so its checklist
keeps 17 source positions and publishes 15. Fist of Khonshu #14 and #15 stay unpublished because the
metadata provider has no record of them; the checklist lists both under its unresolved source
positions, and [#1889](https://github.com/raymond-nassar/recap-page/issues/1889) records the failed
lookups.

Comic identities and details come from [the metadata provider](https://marvel.emreparker.com/v1),
retrieved in owner-approved windows on 2026-12-29, including Black Panther (2016) #172. No marvel.com
or read.marvel.com page was read, and no Grand Comics Database record was used. An independent
stronger-model review approved the comparisons of the three extended lead-ups with the whole library,
recorded in their ledgers, and the comparisons of the 15 new lists, recorded in
[their relationship record](../scripts/data/cbh-20-essentials-relationships.json). Every list that
shares comics with another is kept in both. Existing saved data is unchanged.

### Marvel NOW! 2.0 runs on the Modern Timeline

On 2026-12-31 the repository owner asked for the Modern Timeline to cover
[Comic Book Herald's Marvel Now 2.0 guide](https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/marvel-now-2-0/), retrieved on 2026-12-31, after noticing that
Infamous Iron Man and other direct follow-ups to Civil War II were missing. The guide names 518 issue
positions, numbered here in page order, and 99 of them were already on the timeline. The owner chose
to add the guide's runs that are already in the app, each as its own owner-selected run stop under
[the placement rule](BATCH_READING_LIST_DELIVERY.md#gate-modern-timeline-placement-before-authoring),
and approved the lists' names, descriptions and placement. Gamora (2016) #1 to #5, source positions
125 to 129, were set aside by the owner's choice. The Unbeatable Squirrel Girl (2016) #12 to #26 and
The Unbelievable Gwenpool #16 to #20 stay on hold under an earlier exclusion. The 76 positions whose
comics are not in the app are outside this delivery.

The same day the owner asked for Tony Stark's story to read on without a break, from his absence to
his return. Invincible Iron Man (2016) #7 to #11, #593 to #600 and Tony Stark: Iron Man (2018) #1 to
#11 and #14 to #19 come from
[Comic Book Herald's Iron Man guide](https://www.comicbookherald.com/iron-man-reading-order/),
retrieved on 2026-08-26, with exact identities from this project's Iron Man spotlight. They are
credited to the owner's selection and carry no Marvel NOW! 2.0 position. Tony Stark: Iron Man #12
and #13 stay only in The War of the Realms, so the run is split on either side of it.

Each list follows the curated reading-order route, credits "Selected by raymond-nassar for Modern
Timeline" and links its source guide. Each is typed as an event at the end of the year of its first
comic, except four that lead into Secret Empire. Three sit directly before Road to Secret Empire, the
event's owner-approved lead-up. Captain America: Sam Wilson #19 to #21 continue that lead-up's closing
#18, so they sit between it and the event (owner, 2026-12-31). None repeats a comic
already on the timeline. The 49 lists publish 314 comics, 284 of them from Marvel NOW! 2.0 source positions.

| List | Placed | Source positions | Published |
|---|---|---|---|
| [Avengers by Mark Waid](../src/data/orders/avengers-by-mark-waid.md) | 2016 | 1 to 6 | 6 |
| [Occupy Avengers](../src/data/orders/occupy-avengers.md) | 2016 | 8 to 13 | 6 |
| [Great Lakes Avengers](../src/data/orders/great-lakes-avengers-2016.md) | 2016 | 20 to 25 | 6 |
| [The Unworthy Thor](../src/data/orders/unworthy-thor.md) | 2016 | 26 to 30 | 5 |
| [The Mighty Captain Marvel](../src/data/orders/mighty-captain-marvel-before-secret-empire.md) | 2016 | 31 to 35 | 5 |
| [Champions by Mark Waid](../src/data/orders/champions-by-mark-waid.md) | 2016 | 43 to 48 | 6 |
| [Infamous Iron Man](../src/data/orders/infamous-iron-man.md) | 2016 | 49 to 54, 255 to 260 | 12 |
| [Invincible Iron Man: Ironheart](../src/data/orders/invincible-iron-man-ironheart.md) | 2016 | 55 to 60, plus #7 to #11 from the Iron Man guide | 11 |
| [Ghost Rider (2016)](../src/data/orders/ghost-rider-2016.md) | 2016 | 79 to 83 | 5 |
| [Venom (2016)](../src/data/orders/venom-2016.md) | 2016 | 90 to 95 | 6 |
| [Nova (2016)](../src/data/orders/nova-2016.md) | 2016 | 102 to 106 | 5 |
| [Thanos by Jeff Lemire](../src/data/orders/thanos-by-jeff-lemire.md) | 2016 | 113 to 118, 330 to 334 | 11 |
| [Star-Lord (2016)](../src/data/orders/star-lord-2016.md) | 2016 | 119 to 124 | 6 |
| [Thunderbolts before Secret Empire](../src/data/orders/thunderbolts-before-secret-empire.md) | 2016 | 170 to 172 | 3 |
| [Carnage (2015)](../src/data/orders/carnage-2015.md) | 2016 | 196 to 201 | 6 |
| [Black Panther: World of Wakanda](../src/data/orders/black-panther-world-of-wakanda.md) | 2016 | 221 to 226 | 6 |
| [Totally Awesome Hulk after Civil War II](../src/data/orders/totally-awesome-hulk-after-civil-war-ii.md) | 2016 | 227 to 232 | 6 |
| [Black Widow by Mark Waid](../src/data/orders/black-widow-by-mark-waid.md) | 2016 | 239 to 244 | 6 |
| [Scarlet Witch (2015)](../src/data/orders/scarlet-witch-2015.md) | 2016 | 267 to 270 | 4 |
| [Deadpool before Secret Empire](../src/data/orders/deadpool-before-secret-empire.md) | 2016 | 282 to 288, 391 to 394, 412 | 12 |
| [Guardians of the Galaxy after Civil War II](../src/data/orders/guardians-of-the-galaxy-after-civil-war-ii.md) | 2016 | 314 to 318 | 5 |
| [Silver Surfer (2016)](../src/data/orders/silver-surfer-2016.md) | 2016 | 324 to 329 | 6 |
| [Moon Girl and Devil Dinosaur (2016)](../src/data/orders/moon-girl-and-devil-dinosaur-2016.md) | 2016 | 363 to 374 | 12 |
| [Spider-Man/Deadpool (2016)](../src/data/orders/spider-man-deadpool-2016.md) | 2016 | 385 to 390, 407 to 411 | 11 |
| [Doctor Strange/Punisher: Magic Bullets](../src/data/orders/doctor-strange-punisher-magic-bullets.md) | 2016 | 495 to 498 | 4 |
| [Rocket Raccoon (2016)](../src/data/orders/rocket-raccoon-2016.md) | 2016 | 319 to 323 | 5 |
| [Doctor Strange before Secret Empire](../src/data/orders/doctor-strange-before-secret-empire.md) | 2017, before Road to Secret Empire | 262 to 266 | 5 |
| [U.S.Avengers before Secret Empire](../src/data/orders/us-avengers-before-secret-empire.md) | 2017, before Road to Secret Empire | 14 to 17 | 4 |
| [Amazing Spider-Man before Secret Empire](../src/data/orders/amazing-spider-man-before-secret-empire.md) | 2017, before Road to Secret Empire | 177 to 179 | 3 |
| [Captain America: Sam Wilson before Secret Empire](../src/data/orders/sam-wilson-before-secret-empire.md) | 2017, between Road to Secret Empire and Secret Empire | 514 to 516 | 3 |
| [Deadpool the Duck](../src/data/orders/deadpool-the-duck.md) | 2017 | 150 to 154 | 5 |
| [Deadpool vs. The Punisher](../src/data/orders/deadpool-vs-the-punisher.md) | 2017 | 155 to 159 | 5 |
| [Spider-Man by Brian Michael Bendis](../src/data/orders/spider-man-miles-morales-2017.md) | 2017 | 185 to 187, 202 to 206 | 8 |
| [Old Man Logan (2016)](../src/data/orders/old-man-logan-2017.md) | 2017 | 345 to 346 | 2 |
| [Moon Knight by Jeff Lemire](../src/data/orders/moon-knight-by-jeff-lemire.md) | 2017 | 352 to 356 | 5 |
| [Daredevil by Charles Soule](../src/data/orders/daredevil-by-charles-soule.md) | 2017 | 357 to 362, 402 to 406 | 11 |
| [Doctor Strange and the Sorcerers Supreme](../src/data/orders/doctor-strange-sorcerers-supreme.md) | 2017 | 413 to 417 | 5 |
| [Defenders (2017)](../src/data/orders/defenders-2017.md) | 2017 | 431 to 436 | 6 |
| [Iron Fist (2017)](../src/data/orders/iron-fist-2017.md) | 2017 | 442 to 446 | 5 |
| [All-New Guardians of the Galaxy](../src/data/orders/all-new-guardians-of-the-galaxy.md) | 2017 | 447 to 452, 454 to 459 | 12 |
| [America (2017)](../src/data/orders/america-2017.md) | 2017 | 460 to 465 | 6 |
| [Royals](../src/data/orders/royals-2017.md) | 2017 | 466 to 470 | 5 |
| [Spider-Men II](../src/data/orders/spider-men-ii.md) | 2017 | 478 to 482 | 5 |
| [Peter Parker: The Spectacular Spider-Man](../src/data/orders/spectacular-spider-man-2017.md) | 2017 | 483 to 488 | 6 |
| [Ben Reilly: Scarlet Spider](../src/data/orders/ben-reilly-scarlet-spider.md) | 2017 | 489 to 494 | 6 |
| [Invincible Iron Man: The Search for Tony Stark](../src/data/orders/invincible-iron-man-search-for-tony-stark.md) | 2017 | none (Iron Man guide) | 8 |
| [Black Panther and the Crew](../src/data/orders/black-panther-and-the-crew.md) | 2017 | 499 to 504 | 6 |
| [Tony Stark: Iron Man before War of the Realms](../src/data/orders/tony-stark-iron-man-before-war-of-the-realms.md) | 2018 | none (Iron Man guide) | 11 |
| [Tony Stark: Iron Man after War of the Realms](../src/data/orders/tony-stark-iron-man-after-war-of-the-realms.md) | 2019 | none (Iron Man guide) | 6 |

Deadpool (2015) #27, at source position 289, already opens Secret Empire, so Deadpool before Secret
Empire does not repeat it, and position 290 prints Deadpool (2015) #21 a second time. Deadpool (2015)
#28 to #30 and Deadpool & the Mercs for Money (2016) #9 and #10 come before Secret Empire's later
Deadpool chapters, so they stay in the same stop. Doctor Strange/Punisher: Magic Bullets (2016) #4,
source position 498, has no record at the metadata provider and is published as a placeholder in its
source position; [#1922](https://github.com/raymond-nassar/recap-page/issues/1922) tracks it.

Comic identities and details come from [the metadata provider](https://marvel.emreparker.com/v1). The
first 9 lists were read offline from responses retrieved in owner-approved windows on 2026-12-15 and
2026-12-29. For the other 40 the owner approved 246 new requests on 2026-12-31, all of which
succeeded; 6 further comics reuse earlier responses. No marvel.com or read.marvel.com page was read,
and no Grand Comics Database record was used. An independent review approved the comparisons of the
49 new lists with the whole library, recorded in
[their relationship record](../scripts/data/marvel-now-2-relationships.json). Every list that shares
comics with another is kept in both. Existing saved data is unchanged.

## Modern Timeline lead-ups to Infinity and Secret Wars

The owner asked on 2026-12-12 for reading that builds up to the Modern Timeline's major events,
naming Hickman's Avengers before Infinity and Time Runs Out before Secret Wars. On the same day the
owner approved three lists, adding the stretch between the two events, with their titles, contents,
placement and descriptions. All three follow the
curated reading-order route and take their issue order from
[Comic Book Herald's Secret Wars guide, section VI](https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/secret-wars-reading-order/#secretwars6),
retrieved on 2026-12-12. Comic Book Herald's own Infinity guide also tells readers to read the earlier
Avengers and New Avengers issues before that event.

Section VI holds 86 issue-bearing entries, numbered here in its order. Each list's checklist keeps the
section's number for every comic it publishes, so nothing is renumbered.

| Positions | Entries | Where they are read |
|---|---|---|
| 1 to 20 | New Avengers (2013) #1 to #7 and Avengers (2012) #1 to #13 | [Avengers by Jonathan Hickman: Before Infinity](../src/data/orders/avengers-before-infinity.md), 20 comics |
| 21 to 41 | Avengers (2012) #14 to #23, Infinity (2013) #1 to #6, New Avengers (2013) #8 to #12 | the existing Infinity list, which already reads all 21 |
| 42 to 59 | Avengers (2012) #24 to #28, New Avengers (2013) #14 to #23, New Avengers Annual #1, Captain America #21 and #22 | [Avengers: The Road to Time Runs Out](../src/data/orders/avengers-road-to-time-runs-out.md), 16 comics; positions 58 and 59 are left out |
| 60 to 86 | Avengers World (2014) #17 to #21, Avengers (2012) #34.1 to #44, New Avengers (2013) #24 to #33 | [Avengers: Time Runs Out](../src/data/orders/avengers-time-runs-out.md), 27 comics |

Section VI also points to other guides without listing their comics, for Original Sin, which already
reads Avengers (2012) #29 to #34 on the timeline, for AXIS, and for the Ultimate Universe background it
suggests before Avengers #41. Those pointers are not rows of either list. New Avengers (2013) #13 is
not in section VI's order; the Infinity list reads it.

Each list is placed directly before an event, in that event's year, the way Dark Reign sits before
Siege: before Infinity in 2013, before Original Sin in 2014, and before Secret Wars in 2015. None
repeats a comic another Modern Timeline list reads. The 63 published comics resolved exactly by
issue id against [the metadata provider](https://marvel.emreparker.com/v1), retrieved on 2026-12-12.

Section VI names position 45 only as "New Avengers Annual #1". The provider holds more than one comic
by that name, so the position was first held open as a gap in
[#1813](https://github.com/raymond-nassar/recap-page/issues/1813). The owner then chose New Avengers
Annual (2014) #1, issue 50583, on sale on 2014-06-25 while this run was being published, and the
checklist reads it at position 45. The
Captain America #21 and #22 detour at positions 58 and 59 is optional in the source and was left out
of the contents the owner approved. The five Avengers World issues, which the source calls optional,
were kept by the owner's choice.

Every comic in these lists was already in the Complete Hickman Saga to Secret Wars list except five
of Time Runs Out; that list stays off the timeline unchanged. The lists also share comics with two
of the owner's earlier guides, Namor and Shang-Chi. The owner chose to keep those comics in both, and
each list's factual ledger, for example
[the Before Infinity ledger](../scripts/data/curated-source-ledgers/avengers-before-infinity.json),
records that decision as the reciprocal review those guides require. Comic image bytes and source commentary are
excluded, availability stays unknown, and existing saved data is unchanged.

## Modern Timeline lead-ups to other events

On 2026-12-12 the owner approved seven more lead-ups to Modern Timeline events, with their contents,
placement and overlaps, and delegated their titles and descriptions to the coordinator's copy review,
which approved them the same day. Each follows the curated reading-order route: its checklist is
authored in this repository under `src/data/orders`, names the Comic Book Herald section it takes
its order from, retrieved on 2026-12-12, and keeps that section's position number for every comic it
publishes. Every comic resolved exactly by issue id against
[the metadata provider](https://marvel.emreparker.com/v1), retrieved on 2026-12-12.

| List | Placed directly before | Source positions kept | Published |
|---|---|---|---|
| [Thor before War of the Realms](../src/data/orders/thor-before-war-of-the-realms.md) | Road To Absolute Carnage, then War of the Realms | 1 to 51 | 51 |
| [Road To Absolute Carnage](../src/data/orders/venom-before-absolute-carnage.md) | War of the Realms | 1 to 18 | 18 |
| [Eternals before Judgment Day](../src/data/orders/eternals-before-judgment-day.md) | Judgment Day | 7 to 17 and 21 | 12 |
| [Venom before King in Black](../src/data/orders/venom-before-king-in-black.md) | King in Black | 1, 2 and 4 to 26 | 25 |
| [Uncanny Avengers before AXIS](../src/data/orders/uncanny-avengers-before-axis.md) | AXIS | 1 to 23 | 23 |
| [Hercules before Chaos War](../src/data/orders/hercules-before-chaos-war.md) | Chaos War | 13 to 44 | 32 |
| [Skrulls before Empyre](../src/data/orders/skrulls-before-empyre.md) | Empyre | 44 to 49 | 6 |

The seven lists publish 167 exact comics and leave no source position open. Each list sits
in its event's year and repeats no comic another Modern Timeline list reads, so positions an event
or an earlier list already covers are left out and named in that checklist's introduction. Thor's
lead-up comes before the Venom one because Venom (2018) #13 to #15 are read inside War of the Realms.

Where a section prints a series without its year, the checklist names what fixes it. For Thor, the
collection each range is listed under fixes Thor (2014), Avengers (2018) and Thor (2018). The King in
Black road links Thor by Donny Cates Vol. 1: The Devourer King, ISBN 1302920863, which collects Thor
(2020) #1 to #6; earlier research for this list read #1 to #5, and the collection's contents correct
it to six issues. For Uncanny Avengers, the 2012 series is the only one published before AXIS, and
Uncanny Avengers (2012) #8.5 is left out because it is not inside the printed #1 to #23 range.

The Venom lead-up to King in Black combines two sources: the King in Black road, and the Comic Book
Herald Venom guide's section VIII that the road points to. The Venom positions after Absolute Carnage
are numbered 1 to 15 in the Venom guide's order. Venom: The End, an alternate-future story at
position 3, is left out by the owner's choice of contents.

Venom (2018) #16 and Web of Venom: Funeral Pyre #1, positions 19 and 20 of the Absolute Carnage road,
are not in the Venom lead-up. The owner approved adding them to the start of the Absolute Carnage
list, tracked in [#1815](https://github.com/raymond-nassar/recap-page/issues/1815). They now open that
checklist, which reads 33 comics. An independent stronger-model review on 2026-12-13 approved the
packet that adds them and the comparison of the list with the whole library, and
[its mapping](../scripts/data/cbh-mappings/absolute-carnage.json) records both. Venom (2018) #31 to #34 are in King in Black, each beside the main-series
issue the King in Black checklist reads it with. Neither that checklist nor section VIII of the Venom
guide places Venom #35, so it comes last, where
[Comic Book Reading Orders' King in Black order](https://comicbookreadingorders.com/marvel/events/king-in-black-reading-order/),
retrieved 2026-12-12, reads it. That placement has a single source.

Position 38 of the Hercules section is printed as "Siege Of Olympus Prologue". The metadata provider
has no comic by that name. An authorized Grand Comics Database lookup on 2026-12-12 found no series by
that name, and its only near match is the Assault on New Olympus Prologue (2010) #1 one-shot,
[record 690447](https://www.comics.org/issue/690447/). These facts come from the Grand Comics Database
under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The position was kept as an
explicit gap in [#1814](https://github.com/raymond-nassar/recap-page/issues/1814), assigned to the
owner, which records the failed lookups. On 2026-12-13
[the owner chose](https://github.com/raymond-nassar/recap-page/issues/1814#issuecomment-7679197870)
Assault on New Olympus Prologue (2009) #1, which the metadata provider lists as
[issue 29277](https://marvel.emreparker.com/v1/issues/29277), retrieved on 2026-12-13, and the
checklist reads it at position 38, between Incredible Hercules #141 and Hercules: Fall of an Avenger
#1. Its earlier on-sale date, 2009-11-04, does not move it, because the list keeps the source's order.
[The Hercules ledger](../scripts/data/curated-source-ledgers/hercules-before-chaos-war.json) records
the decision and the gap it replaced. Incredible Hercules (2008) #116, position 12, is read
in the After World War Hulk storyline and is not repeated.

Uncanny Avengers #1 to #23 are also all in the owner's Age of Apocalypse guide. The owner chose to
keep them in both, and
[the Uncanny Avengers ledger](../scripts/data/curated-source-ledgers/uncanny-avengers-before-axis.json)
records that decision as the reciprocal review the guide requires. Eternals (2021) #1 to #6 are also
in the owner's MCU Prep: Eternals guide. Both lists keep them, and
[the Eternals ledger](../scripts/data/curated-source-ledgers/eternals-before-judgment-day.json)
records the reciprocal review that guide requires. Each of the seven lists has a factual ledger in the
same folder that records its source positions, the positions it leaves out, any gap and its
comparison with the whole library, with a decision for every list it shares comics with.
Comic image bytes and source commentary are excluded, availability stays unknown, and existing saved
data is unchanged.

## Modern Timeline lead-ups to 2020s events

On 2026-12-12 the owner asked for lead-ups to the 2020s Modern Timeline events that had none, and
delegated each list's contents, titles and descriptions to the coordinator, who approved eleven lists
that day under the rules the owner set for the seven above. Each follows the curated reading-order
route: its checklist under `src/data/orders` names the Comic Book Herald page and section it takes its
order from, and keeps that section's position number for every comic it publishes. Section names were
checked on the live pages on 2026-12-13 and are written as the pages print them, with the repository's
straight apostrophe. Every comic resolved exactly by issue id against
[the metadata provider](https://marvel.emreparker.com/v1), retrieved on 2026-12-12, except the Fall of
X lead-up's positions 21 and 22, described below.

| List | Placed directly before | Source positions kept | Published |
|---|---|---|---|
| [The Road to X of Swords](../src/data/orders/krakoa-before-x-of-swords.md) | X-Men: X of Swords | 1 to 7 and 9 to 16 | 15 |
| [The Road to X-Men Inferno](../src/data/orders/krakoa-before-inferno.md) | X-Men: Inferno | 1 to 6 and 8 | 7 |
| [Before the Fall](../src/data/orders/krakoa-before-fall-of-the-house-of-x.md) | Fall of the House of X & Rise of the Powers of X | 29 positions from 1 to 146 | 29 |
| [The Road to Devil's Reign](../src/data/orders/daredevil-before-devils-reign.md) | Devil's Reign | 14 to 50 | 37 |
| [Road to Heroes Reborn](../src/data/orders/avengers-before-heroes-reborn.md) | Heroes Reborn | 7 to 12 and 21 to 45 | 31 |
| [Prelude to The Death of Doctor Strange](../src/data/orders/doctor-strange-before-the-death-of-doctor-strange.md) | The Death of Doctor Strange | 18 to 27 | 10 |
| [Guardians of the Galaxy before The Last Annihilation](../src/data/orders/guardians-of-the-galaxy-before-the-last-annihilation.md) | The Last Annihilation | 1 to 5 and 7 to 14 | 13 |
| [The Road to Dark Web](../src/data/orders/spider-man-and-madelyne-pryor-before-dark-web.md) | Dark Web | 1 to 24, 27 to 34, 36 to 46 and 48 to 52 | 48 |
| [The Road to Gang War](../src/data/orders/spider-man-before-gang-war.md) | Gang War | 11 to 20 | 10 |
| [The Road to Blood Hunt](../src/data/orders/blade-and-moon-knight-before-blood-hunt.md) | Blood Hunt | 8 to 34, 36 to 39 and 45 | 32 |
| [The Road to One World Under Doom](../src/data/orders/doctor-doom-before-one-world-under-doom.md) | One World Under Doom | 1 to 3 and 5 | 4 |

The eleven lists publish 236 comics and leave no source position open. Each sits in its
event's year and repeats no comic another Modern Timeline list reads; the positions an event or an
earlier list already covers are left out and named in that checklist's introduction. Where two events
share one run, each takes the part that leads into it: Hellions (2020) #15 is read before Inferno, and
Avengers (2018) #32 and #45 before Heroes Reborn rather than Blood Hunt.

The Death of Doctor Strange page gives no road to the event. Its lead-up is a contextual catch-up from
section VIII of the Comic Book Herald Doctor Strange guide: Doctor Strange (2018) #18 to #20, the
2019 Annual and Dr. Strange (2019) #1 to #6. It is not a recommended build-up. The Fall of X lead-up is a trim of the page's
much larger checklist. Its positions 21 and 22, the two Hellfire Gala 2023 entries, were open gaps
until the owner resolved them in [#1821](https://github.com/raymond-nassar/recap-page/issues/1821) on
2026-12-13. Position 22 is the standard X-Men: Hellfire Gala (2023) #1, provider record 115803, which
the owner chose over its vertical Infinity Comics edition, 106802. Position 21 is the Last Rites
Infinity Comic, an owner-confirmed comic whose details come from the owner-approved external
supplement described earlier. Separate owner decisions also select the standard comic for Emma
Frost and Hope Summers, as recorded in their source-boundary sections above. Their remaining
gaps stay with [#529](https://github.com/raymond-nassar/recap-page/issues/529) and
[#563](https://github.com/raymond-nassar/recap-page/issues/563). Dark Web follows the page's road in
the order it reads, so its positions are not ascending, and leaves out the four Amazing Spider-Man
(2018) .BEY specials. Blood Hunt names its page's road section, and five of its 32 comics, Doctor Strange (2023) #11 to #14 and Avengers (2023)
#13, come from the same
page's graphic novel reading order; its ledger records each row's own section.

Three lists share comics with the owner's own guides: The Road to X of Swords and Road to
Heroes Reborn with the Namor guide, and the Guardians of the Galaxy lead-up with MCU Prep: Guardians
of the Galaxy. All three are
kept in both, and an independent stronger-model review on 2026-12-13 approved each decision, which
the lead-up's ledger records as the reciprocal review the guide requires.
Each of the eleven lists has a factual ledger in
[the curated source ledger folder](../scripts/data/curated-source-ledgers/) that records its source
positions, the positions it leaves out with the reason, any gap, and its comparison with the whole
library, with a decision for every list it shares comics with.

## Owner-selected Critic's Picks additions

On 2026-12-04 the repository owner chose six more lists for Critic's Picks from three Comic Book
Herald best-of pages, and approved their titles and descriptions. All six are recorded in
[the source Issue](https://github.com/raymond-nassar/recap-page/issues/1760), which is each list's
source link. Each follows the curated reading-order route: its checklist is authored in this
repository under `src/data/orders` and credits the owner's selection. The pages credit narrower
picks than some lists hold, so each credit names only the page, never a range. The full Ultimate
Spider-Man (2024) and The Ultimates runs are the owner's own scope, not a claim that the page
recommended every issue.

| Page | Retrieved | Lists credited |
|---|---|---|
| [The Best Comics of 2023!](https://www.comicbookherald.com/best-comics-of-2023/) | 2026-12-04 | X-Men Red (2022) |
| [50 Best Comic Books of 2024!](https://www.comicbookherald.com/the-best-comics-of-2024/) | 2026-12-04 | Fantastic Four by Ryan North, Ultimate Spider-Man (2024), DOOM (2024) |
| [The Best Comics of 2025!](https://www.comicbookherald.com/the-best-comics-of-2025/) | 2026-12-04 | Fantastic Four by Ryan North, Ultimate Spider-Man (2024), The Ultimates by Deniz Camp, Aliens vs Avengers, One World Under Doom |

One World Under Doom was already in the catalog and gains only the 2025 credit. The six new lists
publish 104 exact comics from 104 source positions, with no gaps.

| List | Source positions | Published |
|---|---|---|
| [X-Men Red (2022)](../src/data/orders/x-men-red-2022.md) | 18 | 18 |
| [Fantastic Four by Ryan North](../src/data/orders/fantastic-four-by-ryan-north.md) | 33 | 33 |
| [Ultimate Spider-Man (2024)](../src/data/orders/ultimate-spider-man-2024.md) | 24 | 24 |
| [The Ultimates by Deniz Camp](../src/data/orders/the-ultimates-by-deniz-camp.md) | 24 | 24 |
| [DOOM (2024)](../src/data/orders/doom-2024.md) | 1 | 1 |
| [Aliens vs Avengers](../src/data/orders/aliens-vs-avengers.md) | 4 | 4 |

The owner placed X-Men Red on the Modern Timeline among the Krakoa era stories, as one complete
run in 2022 immediately before A.X.E.: Judgment Day. It is typed as an event so the timeline shows
it. Ultimate Spider-Man (2024) stops at #24, the end of the numbered run, and sits beside the older
Ultimate Spider-Man list rather than replacing it.

Comic identities and details come from
[the metadata provider](https://marvel.emreparker.com/v1), retrieved in owner-approved windows on
2026-12-04. It answered 404 for nine comics: Ultimate Spider-Man (2024) #23-24 and The Ultimates
(2024) #18-24. For those nine only, the owner transcribed the release date, page count, writer and
artist credits from [Marvel's comic catalog](https://www.marvel.com/comics/series), and the source
Issue records them. They are pinned in `scripts/data/owner-transcribed-marvel-details.json`, which
names the two lists it applies to. The vendor uses a record only in those lists and only for a
comic the provider refused, and fails if a record goes unused or the provider later answers for it
(`scripts/lib/owner-transcribed-details.mjs:83-103`, `scripts/vendor-orders.mjs:1010-1015`). These rows
keep `detailsRefused` true, and their digital id, Unlimited date and description stay empty, so
availability stays unknown. The owner also supplied a cover address for each. Six are
[Penguin Random House](https://www.penguinrandomhouse.com/) product-code addresses, admitted only
in that exact shape. The other three are Marvel CDN files. Header-only checks, which read no image
body, showed each is served identically from `i.annihil.us`, so that address is stored instead.
Only the addresses are stored. No marvel.com or read.marvel.com page was read for them, and
no Grand Comics Database record was used. This is a narrow approval for nine comics, not a change to
the owner-external supplement rules above.

After the catalog rebuild, the [comic reading-link refresh](MAINTAINING.md#refresh-comic-reading-links)
matched five more comics exactly (Aliens vs Avengers #1-4 and DOOM #1), and the owner supplied reader
links for Ultimate Spider-Man (2024) #23-24 in the source Issue on 4 December 2026. On 5 December 2026
the owner supplied links for #18 and #21 directly, after a check found their old catalog numbers led
to no reader link; they are filed under the same source Issue. With the 95
already linked, all 104 comics in the six lists have an app link. Comic image bytes and page prose are
excluded, and existing saved data is unchanged.

### The 20 essentials since Secret Wars article

On 2026-12-29 the owner credited Comic Book Herald's
[20 Essential Marvel Comics Since Secret Wars Fast Track (2016 - 2026)](https://www.comicbookherald.com/20-essential-marvel-comics-since-secret-wars-fast-track-2016-2026/),
retrieved on 2026-12-29, as a Critic's Picks page. It credits 46 lists: the 15 Modern Timeline stops
it added, the four stops it extended, and the 27 lists already in the app that it recommends,
including Secret Empire, Immortal Hulk, House of X and Powers of X, the Krakoa phases, Judgment Day,
King in Black, the Ultimate Universe lists and Zdarsky's Captain America. As on 2026-12-04, each
credit names the page only, never a range. With it, 26 pages credit 86 lists. In the Critic's Picks
character choice, Marc Spector is offered as Moon Knight, Matt Murdock as Daredevil, and Symbiotes
is set aside as a kind of creature rather than a name.
## The Maker source boundary

The Maker (Ultimate Reed Richards) follows
[Comic Book Herald's Maker guide](https://www.comicbookherald.com/the-maker-reading-order/),
retrieved on 2026-12-01. The guide is a fast track rather than a full issue list: three of its
sections name a stretch of comics without listing them. On 2026-12-01 the owner approved
[Comic Book Reading Orders' Maker order](https://comicbookreadingorders.com/marvel/characters/the-maker-reading-order/),
retrieved the same day, as the helper for those parts, and chose each addition. The site's grant of
2026-08-20, quoted above, asks for credit and a link on the card, so the card reads "Source: Comic
Book Herald, with picks from Comic Book Reading Orders" with both names linked to the pages the list
follows. The new optional manifest field that carries the second page is accepted only as an https
page other than the main source. The Markdown export credits the main source only.

The [frozen packet](../scripts/data/cbh-packets/the-maker-reading-order.json) accounts for 115
source positions as 112 exact comics, with no repeat and no metadata gap, so no gap Issue is filed.
Herald supplies 68 of them: The Ultimates #1 to #12, Al Ewing's New Avengers, Ultimates and
Ultimates 2 collections in Herald's order, Venom #7 to #12, Absolute Carnage #1 to #5, Venom #20 and
#26 after Absolute Carnage where Herald places them, and Ultimate Invasion #1 to #4. Comic Book
Reading Orders supplies 44, each section labeled with that credit: late Ultimate Comics Ultimates
through Cataclysm and Survive! (26), Ultimate FF #1 to #6, Avengers #41 and #44 then Secret Wars #1
to #9 for Herald's unnamed New Avengers and Secret Wars section, and Ultimates 2 #100. Secret Wars
#0 stays out. Herald's Eternity War collection names Ultimates 2 #10 to #12, which do not exist
because the series continues at #100, so those three positions are recorded as source corrections
rather than replaced.

The list ends at Ultimate Invasion #1 to #4, where Herald hands off to its New Ultimate Universe
guide. The description closes by pointing readers to the New Ultimate Universe reading list the
catalog already carries, in wording the owner approved, instead of copying its comics. The owner
placed the list under Ultimate Marvel (Earth-1610), with a note that it also follows Reed Richards
into the main Marvel Universe and the new Ultimate Universe, and in Character Spotlights.

The complete-library review, including later lists, compared 291 source orders: 30 share comics and
261 share none. None is an exact duplicate or a subset, and the owner approved every relationship as
partial. Source and
relationship decisions are the owner's, recorded in the packet's source review. Thirteen comics
gained Marvel Comics app links from the existing offline matches; the rest stay unlinked.

## Creator names removed from descriptions

At the owner's direction in
[Issue 1715](https://github.com/raymond-nassar/recap-page/issues/1715), list descriptions describe
the story and no longer name the people who made the comics. The owner approved the exact new
wording for 199 lists, the Professor X and the X-Men reading path and the nine Modern Timeline
additions above. Nine lists about one creator's own run keep that creator's name, as the owner
decided. Each change removes the sentence that named a creator or rewords the part that did; no
new story claim is added.

Most of these lists already had a recorded copy revision. Their new wording replaces the revised
copy in that record, and the
[creator-name superseded record](../scripts/data/creator-name-superseded-description-revisions.json)
keeps the 188 texts it replaced. The
[creator-name layer](../scripts/data/creator-name-description-layer.json) records the before and
after copy for the 11 lists and the path that no record owned. Signed packets, mappings and review
records keep their original bytes, and historical checks undo only this exact copy before applying
the older inverses. Comic identities, order and saved reading progress are unchanged; existing
descriptions remain personal saved values.

## Reading list file credits

Thanks to [DieselTech / CBL-ReadingLists](https://github.com/DieselTech/CBL-ReadingLists) for
transcribing reading orders from
https://www.comicbookherald.com/the-complete-marvel-reading-order-guide/ and
https://comicbookreadingorders.com/marvel/event-timeline/ into .cbl files, with those sites'
permission. Each guide still credits the website that curated it.

## Essential Character Spotlights

The 13 reviewed Comic Book Herald best-of pages captured on 2026-12-04 add Blade, Carnage,
Daredevil, Ghost Rider, Hawkeye, Hulk, Kang, Loki, Magneto, Moon Knight, Sinister Six, Venom
and Wolverine. Their [frozen packets](../scripts/data/cbh-packets/) retain source URLs, the
normalized full-post text hashes, exact selections and the independent source-review authority.
Only factual selections and original app descriptions are retained, not article prose or artwork.
The lists keep each page's ranked order, not publication order, and every list carries its own
Critic's pick credit. No Universe association is inferred from a character's name.

The 700 source positions account for 694 included comics, four Wolverine gaps, one Moon Knight
repeat and one Kang exclusion. Wolverine's Havok and Wolverine: Meltdown #1-4 stay explicitly
recorded at source positions 26-29 in the packet and mapping, without invented issue records;
[#1755](https://github.com/raymond-nassar/recap-page/issues/1755) tracks that gap. The owner approved
keeping this gap-tolerant guide under Best of. Daredevil's "Fog" position resolves to Daredevil
(1964) #220, provider ID 8208 and viewer 3550. Its dedicated selection note and source-gap
resolution are retained; [#1756](https://github.com/raymond-nassar/recap-page/issues/1756) is
resolved in this candidate but remains open. Carnage includes Spider-Man Unlimited (1993) #2
only as the confirmed viewer 13474, not a guessed provider identity; its absent optional listing
fields remain tracked by [#1757](https://github.com/raymond-nassar/recap-page/issues/1757).

Metadata comes from 693 valid individual-comic receipts: seven reused responses and 686 authorized,
serial, unretried HTTP 200 reads. Series listings were used for resolution, not substituted for
individual receipts. The offline reading-link refresh matches 684 of the included comics, including
the service-only row. The other ten keep no app link rather than borrowing a different comic's.
The independent stronger-model relationship review covers all 5,746 comparisons: the 319 earlier
source orders, 111 visible children and twelve other new guides for each candidate. The approved
source and relationship bindings remain unchanged.

Fifteen existing Spotlight descriptions also receive the exact owner-approved copy recorded in
the [sealed revision layer](../scripts/data/spotlight-description-layer.json). Only that exact
record permits an opening sentence up to 177 characters; every other layer retains the 140-character
limit. The inverse removes only those exact description changes when checking earlier evidence.
Comic identities, reading order and previously saved descriptions are unchanged.

## Maintainer-supplied 2026 Modern Timeline links

The owner supplied twelve direct reader addresses on December 4, 2026, recorded with their exact
comic identities in the [source comment on Issue #1427](https://github.com/raymond-nassar/recap-page/issues/1427#issuecomment-7432594524).
They cover Avengers (2026) #1, Ultimate Impact: Reborn #1, Avengers: Armageddon #1 to #5,
Wolverine: Weapons of Armageddon #1 to #4, and Comics Giveaway Day 2026: Armageddon / X-Men #1.
These are maintainer-supplied links, not matches from the private export or new provider records.
The selections use basis `maintainer-supplied` and source `maintainer-issue-1427`, whose record
names the public Issue and receipt date.

Every earlier viewer selection is retained. The historical Marvel Unlimited approval input stays
unchanged; its regenerated active table omits only these twelve newly linked comics. The guide's
24 comic identities, order, covers, saved progress and availability states are unchanged.
Captain America (2025) #16 already had its supplied address and needs no correction.
A direct link does not guarantee availability or prove an installed-app handoff.

## Published corrections of December 2026

In December 2026 four published guides were corrected through the published-correction route.
Each guide has one correction plan, and the independent content-authority review of December 8,
2026 approved the exact issue order each plan produces. A plan rewrites only its guide's
published file and checklist. Authoring records, signed fields and relationship reports are not
changed. A reader's saved progress, notes and ratings follow the eleven replaced placeholders to
their resolved comics through the app's identity correction records.

The Age of Apocalypse guide goes from 262 positions with twelve placeholders to 258 positions
with none. Eight placeholders receive owner-confirmed identities: Power Pack (1984) #27 (40978)
at source position 100, Adventures of Cyclops & Phoenix (1994) #2 to #4 (50993 to 50995) at
source positions 131 to 133, and X-Men of Apocalypse (2025) #1 to #4 (126993 to 126996) at source
positions 269 to 272. Four positions are omitted from the published list and kept in the plan's
provenance with the reason it records:

- Source position 15, X-Men: Age of Apocalypse Ashcan Edition #1, removed by the owner because
  the comic could not be found.
- Source position 21, X-Man (1995) #-1, removed by the owner for the same reason.
- Source positions 273 and 274, X-Men of Apocalypse (2025) #5 and #6, recorded as source
  mistakes rather than replaced with another issue.

The Wolverine reading order keeps 1,272 positions, and its placeholders go from 726 to 725.
Source position 509, printed as Astonishing X-Men Annual #1, becomes Giant-Size Astonishing
X-Men (2008) #1 (20674). The best Wolverine stories list grows from 67 to 71 comics: the
owner-confirmed Havok & Wolverine: Meltdown #1 to #4 (20016 to 20019) are inserted at source
positions 26 to 29. The Claremont era X-Men list keeps 258 positions, and its two placeholders,
Power Pack (1984) #27 and #28, become the owner-confirmed 40978 and 81743.

Each plan records its provider lookups. The request for 20674 returned HTTP 200 and supplies that
comic's details. The requests for 40978, 81743, 126993 to 126996 and the four Meltdown comics,
20016 to 20019, returned HTTP 404, so those rows keep the owner-confirmed shape, with no inferred
details. The Adventures of Cyclops & Phoenix rows carry earlier provider lookups, which also
returned HTTP 404, and keep the same shape. A 404 is not evidence that a comic does not exist or
cannot be read.

This work is Part of [#630](https://github.com/raymond-nassar/recap-page/issues/630),
[#632](https://github.com/raymond-nassar/recap-page/issues/632) and
[#1312](https://github.com/raymond-nassar/recap-page/issues/1312). Re-vendoring any of the four
guides reverts its correction; the [maintainer instructions](MAINTAINING.md#reapply-a-published-correction)
say how to reapply it. No source narrative or image bytes are copied.

## Emperor Doom in four guides

Marvel Graphic Novel (1982) #27, Emperor Doom, has no metadata provider record. On December 14,
2026 the owner chose to identify it by Marvel Comics app viewer 36975, which the app lists as
Emperor Doom (2026) #1. All four guides use the same tagged key, -8000000000036975, so a reader
marks it read once for every guide that holds it. Its cover, release date, page count and
credits remain recorded gaps; no detail is inferred.

- The Doctor Doom primer grows from 104 to 105 comics, with Emperor Doom 34th, between Iron Man
  (1968) #250 and Fantastic Four (1961) #57.
- The Namor guide keeps 700 positions. Its placeholder at source position 369 becomes Emperor
  Doom, leaving seven placeholders. An identity correction record carries a reader's saved
  progress, notes and ratings from the placeholder to the comic.
- The Moon Knight guide grows from 382 to 383 comics, with source position 114 inserted 95th.
- The best Marvel comics of the 1980s grows from 188 to 189 comics, with source position 110
  inserted 98th, between Thor (1966) #362 and #364.

The Moon Knight and 1980s rows were added through the published-correction route under the
owner's decision of December 14, 2026 and an independent review of both plans, without new
provider requests. Every other row in those guides is unchanged. This work is Part of
[#1752](https://github.com/raymond-nassar/recap-page/issues/1752) and
[#622](https://github.com/raymond-nassar/recap-page/issues/622).

## Warlock Chronicles #8 release date and credits

The metadata provider lists Warlock Chronicles (1993) #8 (issue 23490) with no cover, release
date or credits. On December 14, 2026 the owner chose to give it a release date and credits from
the Grand Comics Database, crediting only its main story. The Adam Warlock guide (source position
168), the Thanos guide (176) and Jim Starlin’s Cosmic Saga (152) show a release date of December 7, 1993 and
credit Jim Starlin (writer), Andy Smith (penciler) and Tom Raney (cover artist). The comic's
description reads "Its release date and credits come from the Grand Comics Database, shared under
a Creative Commons license." It carries no label, and each list shows the linked Grand Comics
Database credit.

- The source is [Grand Comics Database issue 54629](https://www.comics.org/issue/54629/), the
  Direct Edition, read on December 15, 2026 (UTC) and pinned in the separately licensed record
  file with its other records. That record keeps its cover and both comic stories as read, and
  names the cover and the main story, Reunion, as the sequences its credits come from. The
  Razorline preview story and its writers are not credited on the comic.
- No cover is shown. The comic's own marvel.com issue page was read twice under the constraint 2
  extension of December 14, 2026, and neither read held a cover address on the pinned cover host.
  The binding file records the second read's address, time, status and body hash, and a cover
  address of none.
- Its series and Marvel Unlimited fields stay exactly as the provider recorded them. The comic is
  not counted as checked by hand, and the list's gap counts are unchanged.
- Only the two published rows and Jim Starlin's creator list, at its source position 152, are
  approved. The creator list's row keeps its provider's refusal and has no series. Incredible Hulk
  Annual (1976) #17 remains a recorded gap in every list.
- The payloads of all three lists are now named outside the MIT grant in LICENSE. The binding,
  `scripts/data/owner-gcd/provider-rows.json`, holds no database data of its own.

## Comic Vine cover addresses

Issue #1862. Some comics the app knows exactly, by their Marvel issue number, have no cover in any
bundled list. For those, the app may show Comic Vine's cover, with a "Cover from Comic Vine" link
to that comic's Comic Vine page beside it.

- **Owner decisions.** Approval to use Comic Vine's API with a credit link:
  "comic_vine=proceed_with_credit". The decisions of December 29, 2026:
  "permission=ask_first, deadline=December 30, default_setting=on_by_default, match_rule=standard,
  credit_placement=start_three, credit_text=approve" and "permission_date=option_c_dec30,
  wording=approve". The owner asked Comic Vine for written permission first, and the plan was to
  ship under its published terms only if no reply had come by December 30, 2026. On the evening of
  December 29, 2026, before any reply, the owner chose to ship under the published terms that
  night: "If we're following all of the Comic Vine terms of service, I feel confident in merging
  the PR for the missing covers and proceeding with version 6.0 tonight", then "merge_tonight".
  Before choosing, the owner was shown that term 5 is a judgment call, which this record reads
  against vendoring (the Comic Vine row in the table above, kept as written). The six terms
  (https://comicvine.gamespot.com/api/, read December 29, 2026): non-commercial use only; 200
  requests per resource per hour, with velocity detection, and cached replies; no competing
  product; a link back to Comic Vine on any page that uses its data; no redistribution in another
  form, editing, manipulation or reproduction on any other medium, and no use of its name to
  promote a work; and access that Comic Vine may refuse at any time.
- **What is kept.** Two addresses per comic and nothing else: the tail of the cover image address
  and the tail of the comic's Comic Vine page. They live in `src/data/comicVineCovers.js`, one row
  per Marvel issue number. No title, date, credit, description, image or Comic Vine number beyond
  the one inside the page address is stored, and no image bytes are kept anywhere (constraint 1).
- **Where they show.** Only beside a link back: a comic's details, the Reading page's next comic
  and a list's preview. Every other screen, Coming up included, keeps the lettered tile.
  Covers follow the existing Cover art setting, so turning covers off requests none.
- **What never changes.** Saved data, imports, backups and comic search replies still refuse any
  Comic Vine address, so the table is the only way one reaches the screen, and a comic's own cover
  always wins. Removing the table removes every Comic Vine cover without touching anyone's data.
- **The match rule** ("match_rule=standard"). The comic must carry a Marvel release date. Comic
  Vine must have exactly one volume with the same name and starting year, and exactly one issue in
  it with the same number. Its store date must fall within 7 days of Marvel's date, or its cover
  month 0 to 3 months after it. Anything ambiguous stays blank. Comics with no provider details,
  curated details, an app-only identity or no Marvel issue number are not candidates. On the pilot
  of December 28, 2026 the rule accepted 206 of 209 missing covers in three volumes, and agreed
  with 183 of 184 comics that already had a Marvel cover.
- **How it is fetched.** `scripts/comic-vine-covers.mjs` runs by hand at maintenance time, never
  in the app. It reads the maintainer's key from the environment, sends one request at a time at
  least 31 seconds apart under a fixed cap, never retries, and stops at the first refusal,
  throttling, challenge or unexpected reply. Replies are cached outside the repository with the
  key removed. A test fails if any tracked file holds an API key.
- **The first run.** On December 29, 2026 the script sent 290 requests, none refused, and matched
  744 of the 1,201 candidate comics. After the reading lists of that day, 35 of those candidates
  gained a cover of their own, so the table was rebuilt from the cached replies without a request:
  1,166 candidates, 722 rows.
- **The Secret Wars lift.** Lifting the 25 held Secret Wars (2015) comics made them candidates.
  Later that day the script sent 10 more requests, none refused: 6 volume searches and 4 issue
  lookups. 16 of the 25 matched. The table now has 1,191 candidates and 738 rows. The other 453
  stay blank: for 161 Comic Vine had no volume of that name and year, for 43 more than one, for
  204 no issue of that number, for 42 no usable cover, and for 3 a date outside the rule.
- **Not yet covered.** Comics added by lists published after the last run, and Android and iOS
  behavior inside the apps, are not yet checked.

## Comic Book Reading Orders character spotlights

The owner asked for character spotlights from Comic Book Reading Orders in Kingpin
[#1456](https://github.com/raymond-nassar/recap-page/issues/1456), Elektra [#1457](https://github.com/raymond-nassar/recap-page/issues/1457), Bullseye [#1459](https://github.com/raymond-nassar/recap-page/issues/1459), Ghost Rider [#1471](https://github.com/raymond-nassar/recap-page/issues/1471), the X-Men spotlights
[#1490](https://github.com/raymond-nassar/recap-page/issues/1490) and a reader's request [#1860](https://github.com/raymond-nassar/recap-page/issues/1860). Each of the 28 lists below follows the curated
reading-order route: its checklist is authored in this repository under `src/data/orders`, its card
credits "Compiled for this project from Comic Book Reading Orders" under the existing permission,
and its source link opens the guide page. Each guide page was read once in December 2026, and its
bytes, hash and the exact source positions are kept in the list's
[ledger](../scripts/data/curated-source-ledgers/). Only factual selections and reading order are
kept; no guide prose or artwork is copied. The descriptions are the project's own, approved by the
owner on 2026-12-28.

The owner chose one Ghost Rider list, because its page has no separate sections for each rider.
Venom and the Fantastic Four stay excluded because they already have spotlights. Thing, Human Torch,
Sue Storm, Reed Richards, Eddie Brock, Flash Thompson, Colossus, Sentinels and Hobgoblin have no
Comic Book Reading Orders page and wait for the owner to name another source.

The 28 lists publish 7650 exact comics from 7793 source positions. 139 positions are
gaps, and 4 positions repeat an earlier comic in the Cyclops list, which is kept once at its
first position. Every gap keeps its source reference and the provider lookups that failed in its
ledger, without an invented identity. 122 of them are tracked by the linked Issues. The other
17 are recent comics that the source page links to the Marvel Comics app but the metadata
provider does not list yet.

| List | Source | Guide Issue | Source positions | Published | Gaps |
|---|---|---|---|---|---|
| [Kingpin](../src/data/orders/kingpin-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/kingpin-reading-order/) | [#1456](https://github.com/raymond-nassar/recap-page/issues/1456) | 195 | 186 | 9, [#1462](https://github.com/raymond-nassar/recap-page/issues/1462) [#1467](https://github.com/raymond-nassar/recap-page/issues/1467) |
| [Elektra](../src/data/orders/elektra-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/elektra-reading-order/) | [#1457](https://github.com/raymond-nassar/recap-page/issues/1457) | 177 | 168 | 9, [#1463](https://github.com/raymond-nassar/recap-page/issues/1463) |
| [Bullseye](../src/data/orders/bullseye-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/bullseye-reading-order/) | [#1459](https://github.com/raymond-nassar/recap-page/issues/1459) | 138 | 138 | 0 |
| [Ghost Rider](../src/data/orders/ghost-rider-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/ghost-rider-reading-order/) | [#1471](https://github.com/raymond-nassar/recap-page/issues/1471) | 308 | 298 | 10, [#1479](https://github.com/raymond-nassar/recap-page/issues/1479) [#1481](https://github.com/raymond-nassar/recap-page/issues/1481) [#1873](https://github.com/raymond-nassar/recap-page/issues/1873) |
| [Deadpool](../src/data/orders/deadpool-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/deadpool-reading-order/) | [#1860](https://github.com/raymond-nassar/recap-page/issues/1860) | 542 | 540 | 2, [#1871](https://github.com/raymond-nassar/recap-page/issues/1871) [#1872](https://github.com/raymond-nassar/recap-page/issues/1872) |
| [Jean Grey](../src/data/orders/jean-grey-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/jean-grey-reading-order/) | [#1860](https://github.com/raymond-nassar/recap-page/issues/1860) | 415 | 415 | 0 |
| [Kang the Conqueror](../src/data/orders/kang-the-conqueror-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/kang-the-conqueror-reading-order/) | [#1860](https://github.com/raymond-nassar/recap-page/issues/1860) | 215 | 215 | 0 |
| [Galactus](../src/data/orders/galactus-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/galactus-reading-order/) | [#1860](https://github.com/raymond-nassar/recap-page/issues/1860) | 249 | 245 | 4, [#1868](https://github.com/raymond-nassar/recap-page/issues/1868) [#1869](https://github.com/raymond-nassar/recap-page/issues/1869) [#1870](https://github.com/raymond-nassar/recap-page/issues/1870) |
| [Carnage](../src/data/orders/carnage-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/carnage-reading-order/) | [#1860](https://github.com/raymond-nassar/recap-page/issues/1860) | 260 | 258 | 2, [#1757](https://github.com/raymond-nassar/recap-page/issues/1757) |
| [Green Goblin](../src/data/orders/green-goblin-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/green-goblin-reading-order/) | [#1860](https://github.com/raymond-nassar/recap-page/issues/1860) | 83 | 81 | 2 |
| [Mysterio](../src/data/orders/mysterio-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/mysterio-reading-order/) | [#1860](https://github.com/raymond-nassar/recap-page/issues/1860) | 126 | 122 | 4 |
| [Apocalypse](../src/data/orders/apocalypse-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/apocalypse-reading-order/) | [#1860](https://github.com/raymond-nassar/recap-page/issues/1860) | 283 | 275 | 8, [#1526](https://github.com/raymond-nassar/recap-page/issues/1526) [#1865](https://github.com/raymond-nassar/recap-page/issues/1865) [#1866](https://github.com/raymond-nassar/recap-page/issues/1866) [#1867](https://github.com/raymond-nassar/recap-page/issues/1867) |
| [Gambit](../src/data/orders/gambit-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/gambit-reading-order/) | [#1491](https://github.com/raymond-nassar/recap-page/issues/1491) | 232 | 225 | 7, [#1512](https://github.com/raymond-nassar/recap-page/issues/1512) |
| [Blink](../src/data/orders/blink-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/blink-reading-order/) | [#1492](https://github.com/raymond-nassar/recap-page/issues/1492) | 210 | 207 | 3, [#1508](https://github.com/raymond-nassar/recap-page/issues/1508) [#1526](https://github.com/raymond-nassar/recap-page/issues/1526) |
| [Rogue](../src/data/orders/rogue-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/rogue-reading-order/) | [#1493](https://github.com/raymond-nassar/recap-page/issues/1493) | 282 | 273 | 9, [#1526](https://github.com/raymond-nassar/recap-page/issues/1526) [#1532](https://github.com/raymond-nassar/recap-page/issues/1532) [#1533](https://github.com/raymond-nassar/recap-page/issues/1533) |
| [Magik](../src/data/orders/magik-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/magik-reading-order/) | [#1494](https://github.com/raymond-nassar/recap-page/issues/1494) | 495 | 494 | 1 |
| [Psylocke](../src/data/orders/psylocke-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/psylocke-reading-order/) | [#1495](https://github.com/raymond-nassar/recap-page/issues/1495) | 301 | 297 | 4, [#1513](https://github.com/raymond-nassar/recap-page/issues/1513) |
| [Cable](../src/data/orders/cable-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/cable-reading-order/) | [#1496](https://github.com/raymond-nassar/recap-page/issues/1496) | 482 | 467 | 15, [#1524](https://github.com/raymond-nassar/recap-page/issues/1524) [#1525](https://github.com/raymond-nassar/recap-page/issues/1525) [#1530](https://github.com/raymond-nassar/recap-page/issues/1530) [#1643](https://github.com/raymond-nassar/recap-page/issues/1643) |
| [Cyclops](../src/data/orders/cyclops-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/cyclops-reading-order/) | [#1497](https://github.com/raymond-nassar/recap-page/issues/1497) | 530 | 525 | 1 |
| [Kitty Pryde](../src/data/orders/kitty-pryde-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/kitty-pryde-reading-order/) | [#1498](https://github.com/raymond-nassar/recap-page/issues/1498) | 484 | 481 | 3, [#1526](https://github.com/raymond-nassar/recap-page/issues/1526) [#1529](https://github.com/raymond-nassar/recap-page/issues/1529) |
| [Mister Sinister](../src/data/orders/mister-sinister-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/mister-sinister-reading-order/) | [#1499](https://github.com/raymond-nassar/recap-page/issues/1499) | 411 | 410 | 1, [#1526](https://github.com/raymond-nassar/recap-page/issues/1526) |
| [Domino](../src/data/orders/domino-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/domino-reading-order/) | [#1500](https://github.com/raymond-nassar/recap-page/issues/1500) | 344 | 337 | 7, [#1509](https://github.com/raymond-nassar/recap-page/issues/1509) [#1531](https://github.com/raymond-nassar/recap-page/issues/1531) |
| [Juggernaut](../src/data/orders/juggernaut-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/juggernaut-reading-order/) | [#1501](https://github.com/raymond-nassar/recap-page/issues/1501) | 228 | 228 | 0 |
| [Daken](../src/data/orders/daken-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/daken-reading-order/) | [#1502](https://github.com/raymond-nassar/recap-page/issues/1502) | 221 | 221 | 0 |
| [Doop](../src/data/orders/doop-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/doop-reading-order/) | [#1503](https://github.com/raymond-nassar/recap-page/issues/1503) | 67 | 67 | 0 |
| [Legion](../src/data/orders/legion-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/legion-reading-order/) | [#1504](https://github.com/raymond-nassar/recap-page/issues/1504) | 149 | 148 | 1, [#1526](https://github.com/raymond-nassar/recap-page/issues/1526) |
| [Sabretooth](../src/data/orders/sabretooth-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/sabretooth-reading-order/) | [#1505](https://github.com/raymond-nassar/recap-page/issues/1505) | 303 | 272 | 31, [#1510](https://github.com/raymond-nassar/recap-page/issues/1510) [#1511](https://github.com/raymond-nassar/recap-page/issues/1511) [#1528](https://github.com/raymond-nassar/recap-page/issues/1528) |
| [Pete Wisdom](../src/data/orders/pete-wisdom-spotlight.md) | [page](https://comicbookreadingorders.com/marvel/characters/pete-wisdom-reading-order/) | [#1506](https://github.com/raymond-nassar/recap-page/issues/1506) | 63 | 57 | 6, [#1534](https://github.com/raymond-nassar/recap-page/issues/1534) |

Every comic was resolved to a single marvel.com issue identity in
[the metadata provider](https://marvel.emreparker.com/v1), or through a comic already shipped in
another list, and no marvel.com or read.marvel.com page was read. Details come from 5,318 individual comic records: 5,297 read on 2026-12-29
within the app's request budget, one reused, and 20 recorded refusals (HTTP 404). The refusals are Queen in
Black's 18 comics and two in Carnage, which keep their identity with no inferred details. The
offline reading-link refresh added 1,462 exact Marvel Comics app links; 265 new comics keep no app
link rather than borrowing another comic's. Eight of those 265 are comics that Blood Hunt, Civil
War II, Secret Empire and Wolverine already show by their app viewer alone, so the viewer stays with
those lists and the two copies keep separate progress until
[#1880](https://github.com/raymond-nassar/recap-page/issues/1880) settles one identity. Ten published rows
follow the volume the guide names: Cable at source positions 388 to 390 and Domino at 289 to 291
are X-Force (2018) #2 to #4, and Rogue at 129 and 130 and Sabretooth at 194 and 195 are Uncanny
Avengers (2015) #2 and #3 from the earlier of the two 2015 series. The link table had sent the same-numbered
comics of the other volume to these rows' app issues;
[#1864](https://github.com/raymond-nassar/recap-page/issues/1864) corrects those five links in this
delivery. The ten rows themselves have no app link yet.

The independent stronger-model review of 2026-12-28 approved the source records, every
resolution and gap record, and all 1,452 overlaps between the new lists and the existing library:
75 where a new list contains an existing list in full, one where the Venom list contains all of
Queen in Black, and 1,376 partial overlaps. The review is kept byte for byte in the
[batch approval](../scripts/data/cbro-spotlights-batch-approval.json), and each ledger carries its
own report and decisions. Comic image bytes are excluded, availability stays unknown, and existing
saved data is unchanged.

## Miracleman

The owner asked for a Miracleman list from Comic Book Herald's
[Miracleman (Marvelman) reading order](https://www.comicbookherald.com/miracleman-marvelman-comics-reading-order/)
in [#1875](https://github.com/raymond-nassar/recap-page/issues/1875). The page was read once on
2026-12-29, and its [frozen packet](../scripts/data/cbh-packets/miracleman-reading-order.json)
keeps the hash of the full response, the exact source positions and the independent source review.
Only factual selections and reading order are kept; no article prose or artwork is copied. The
name, description and the closing sentence pointing to the Avengers: Armageddon list were approved
by the owner on 2026-12-29. No Universe association is recorded, by the owner's choice.

The page lists collected books, and their Collects lines name 36 comics. The owner left out four
things on 2026-12-29: the Omnibus, which repeats volumes one to three; the Kimota! companion, which
holds interviews and scripts rather than a comic; the original Eclipse edition of The Golden Age,
because the page also names Marvel's reprint and the owner chose it; and Avengers: Armageddon, whose
paragraph names no issues. All four stay recorded in the packet as exclusions.

The list publishes 15 exact comics. The other 21 positions are gaps the metadata provider does not
list, each kept with its source reference and the listing that was checked, without an invented
identity: 18 Marvel editions are tracked by
[#1885](https://github.com/raymond-nassar/recap-page/issues/1885) and Miracleman: Apocrypha #1 to #3
by [#1886](https://github.com/raymond-nassar/recap-page/issues/1886). Metadata comes from 15
authorized, serial, unretried HTTP 200 reads of individual comics. The offline reading-link refresh
gives three of the 15 a Marvel Comics app link; the other twelve keep none.

The independent stronger-model review of 2026-12-29 approved the source boundary in one round and
all 429 overlaps with the library in a second: 424 share nothing, and five partial overlaps share
one comic each, Marvel Comics #1000 with the Al Ewing, Emma Frost, Hickman X-Men and White Tiger
lists and Timeless #1 with the Jed MacKay list. The relationship review is kept byte for byte in the
[mapping](../scripts/data/cbh-mappings/miracleman-reading-order.json). Comic image bytes are
excluded, availability stays unknown, and existing saved data is unchanged.
