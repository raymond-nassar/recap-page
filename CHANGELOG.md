# Changelog

Every notable change to Recap Page, newest first.

The version number is explained in [`src/js/lib/version.js`](src/js/lib/version.js). **MAJOR** marks
a distinct product generation with substantial changes to what readers can do or understand. A
saved-data change that an older build cannot read also requires a MAJOR. **MINOR** adds compatible
features or interface changes within the current generation, and **PATCH** fixes compatible
behaviour. Release notes state saved-data compatibility explicitly; export a backup before any
upgrade that notes a data change because no server can migrate browser-held progress.

Releases are tagged `v<version>`. Quote the version shown under **About this app** in a bug report.

## Unreleased

## 6.1.0

### What's new for readers

- Explore 49 new Modern Timeline lists, including Ironheart and Tony Stark’s return.
- Find Critic’s Picks first on Home and in Explore.
- Read story descriptions on every shelf and in previews.
- Follow just the main story in 29 events without losing your place in tie-ins.
- Finish a list automatically when you mark its last unread comic read. Undo reopens it.
- Backup steps are clearer. Android cloud backup can connect again at startup.
- Your saved progress carries over.

### Release scope

This is a minor release. The local reading schema, storage keys, list history and the reading,
complete and cloud backup formats are unchanged. A saved list can carry an optional
`mainEventOnly` setting, kept only for the 29 supported event orders and dropped otherwise;
6.0.0 ignores it and shows the full order. Finishing a list from its last unread comic writes the
existing list history record. The catalog grows from 554 to 603 lists, with none removed.
Doctor Strange/Punisher: Magic Bullets #4 stays listed in place without details, tracked in
[#1922](https://github.com/raymond-nassar/recap-page/issues/1922).

The merged records are [#1918](https://github.com/raymond-nassar/recap-page/pull/1918) (Android
cloud backup connects before saved details load),
[#1921](https://github.com/raymond-nassar/recap-page/pull/1921) (simpler reading and backup
screens, finishing fully read lists, a main-story focus for 29 events and story descriptions) and
[#1924](https://github.com/raymond-nassar/recap-page/pull/1924) (49 Marvel NOW! 2.0 Modern
Timeline lists and Critic's Picks first on Home and in Explore).

[#1912](https://github.com/raymond-nassar/recap-page/pull/1912) and
[#1914](https://github.com/raymond-nassar/recap-page/pull/1914) reserve and seal iOS build 26 for
6.0.0, [#1913](https://github.com/raymond-nassar/recap-page/pull/1913) and
[#1915](https://github.com/raymond-nassar/recap-page/pull/1915) free a build number or Android
code only when GitHub proves its protected run never started, and
[#1917](https://github.com/raymond-nassar/recap-page/pull/1917) resolves eight code scanning
alerts; none changes the app.

This record prepares shared app version 6.1.0 and Windows package version 6.1.0.0. Android and
iOS build numbers, exact packages, channel availability, and publication approvals are separate.


## 6.0.0

### What's new for readers

- There are 45 new reading lists: 28 character spotlights, Queen in Black, Miracleman, and 15 new
  Modern Timeline stops that bring in Comic Book Herald's 20 essential Marvel comics since Secret
  Wars. Four Timeline stops are longer, and five Uncanny Avengers and X-Force comics now open the
  right issue in the Marvel Comics app.
- Large libraries have room to grow, so a library of more than 14,000 comics fits and opens offline.
  Every change you save is checked, and the app tells you if one wasn't saved. If a large library's
  comic details are ever lost from your device, you can restore a backup or start fresh.
- Home leads with the Modern Timeline. The main button is now called Mark read, comic details and
  long reading lists open faster, and small controls are easier to tap.
- The Venom list shows who is under the symbiote at each point, and every character list links to
  that character's page on Marvel.com.
- Find other reading guides from a comic's details, or compare two guides to see what they share
  and which extra comics you haven't marked read.
- Several screens are quieter. The Modern Timeline shows your progress under its title, reading
  lists no longer open with a first-time explanation, and the Recap Page website link is in About
  this app.
- Pages look more consistent. Saved reading lists show their covers, and
  on a phone each comic in a reading list sits beside its cover, so long lists are shorter.
- Some comics that had no cover now show one from Comic Vine, with a link
  back to it. In Secret Wars (2015), 25 comics that could only be searched for now open on
  marvel.com and in the Marvel app.

### Saved data and upgrading

Your saved lists, progress, notes, ratings, and backups carry forward from 5.4.0. You don't need
to export, reinstall, or redo anything for this update.

This is a major version because of one change. If your saved comic details pass half a megabyte,
the first time 6.0.0 starts it checks them and then moves them to a larger store on your device.
Version 5.4.0 can't read a library saved that way. If you go back to 5.4.0, it warns that your
saved data couldn't be read and stops saving, so it doesn't open an empty library or write over
yours. Opening 6.0.0 again shows your library unchanged. Smaller libraries are saved as before,
and older versions still read them.

- In a web browser, and in the Windows app from GitHub, you can run an older copy. Export a
  backup before you do.
- The Microsoft Store, Google Play, and the App Store don't offer older versions. On Android,
  iPhone, and iPad, going back means removing the app, which erases its saved data, so export a
  backup first.

Backups still include every comic's details. Backups from 5.4.0 and earlier restore in 6.0.0. A
reading backup made in 6.0.0 restores in 5.4.0 if it isn't too large for 5.4.0. If you go back to
5.4.0, it shows its old Home notice once more.

### Release scope

This is a major release. Libraries with more than 512 KiB of comic details move to local reading
schema 5, with the details under `mrt-saved-details-v1`; smaller libraries stay schema 4 at the
same key. Reading-data backups remain portable schema 4, the complete and cloud backup formats are
unchanged, and the retired `mrt.readerClosure.dismissed.v1` setting is deleted at every start. Saved copies of the 25 lifted Secret Wars (2015) comics gain their address at the next start, restore or cloud load; no saved field, key, version or format changes. The
catalog grows from 509 to 554 lists, with none removed.

The merged records are [#1884](https://github.com/raymond-nassar/recap-page/pull/1884) (large
libraries, checked saves, faster comic details, easier taps and the new Home),
[#1887](https://github.com/raymond-nassar/recap-page/pull/1887) (28 character spotlights, Queen in
Black and Miracleman), [#1894](https://github.com/raymond-nassar/recap-page/pull/1894) (Venom's
hosts, 20 essentials stops and character pages),
[#1896](https://github.com/raymond-nassar/recap-page/pull/1896) (quieter screens),
[#1898](https://github.com/raymond-nassar/recap-page/pull/1898) (finding and comparing guides),
[#1901](https://github.com/raymond-nassar/recap-page/pull/1901) (visual consistency) and
[#1893](https://github.com/raymond-nassar/recap-page/pull/1893) (missing covers and Secret
Wars links).

Dependabot updated the lint tooling, the browser test driver, the Pages upload action and the
Google sign-in action used by the Play workflows
([#1854](https://github.com/raymond-nassar/recap-page/pull/1854),
[#1855](https://github.com/raymond-nassar/recap-page/pull/1855),
[#1856](https://github.com/raymond-nassar/recap-page/pull/1856),
[#1858](https://github.com/raymond-nassar/recap-page/pull/1858) and
[#1859](https://github.com/raymond-nassar/recap-page/pull/1859)); none changes the app.

This record prepares shared app version 6.0.0 and Windows package version 6.0.0.0. Android and
iOS build numbers, exact packages, channel availability, and publication approvals are separate.

## 5.4.0

### What's new for readers

- The Modern Timeline shows your next stop at the top, with its number, how much you've read,
  and a button that takes you there. Stops are numbered and show your progress. If you're new,
  Home points you to the Modern Timeline.
- When you finish a reading list, you get one place to start reading, three picks if you liked
  the list, and a way back to the Timeline. Lists outside the Timeline show reading suggestions
  instead of saying there's no next Timeline stop.
- Comic buttons now say what they do: Open in Marvel app, Find on Marvel Comics,
  Mark read and go next, and Skip for now. You can undo a skip or see the comics you've
  skipped. Source links are easier to tap, and keyboard hints no longer appear on touch screens.
- There are 34 new reading lists. Twenty-one lead up to Modern Timeline events, including
  Before the Fall and Hercules before Chaos War. Four follow creators: Thor by Jason Aaron,
  Hulk by Peter David, Jim Starlin’s Cosmic Saga, and Fantastic Four by Mark Waid. The other
  nine are The Infinity Gauntlet, Infinity War, Infinity Crusade, Maximum Carnage, Siege of
  Darkness, Over the Edge, Age of Apocalypse, Heroes Reborn (1996), and Avengers by Kurt
  Busiek. King in Black now
  includes its Venom chapters, and Absolute Carnage starts with the last two comics of its
  build-up. Before the Fall includes X-Men: Hellfire Gala (2023) #1 and its Last Rites
  Infinity Comic. Hercules before Chaos War includes Assault on New Olympus Prologue
  One-Shot (2009) #1. The Age of Apocalypse list includes one more comic.
- The Emma Frost and Hope Summers lists now include X-Men: Hellfire Gala (2023) #1, which used
  to show as a missing comic. If you saved either list, it updates the next time you open
  the app, and any read mark, note, or rating you recorded for the missing comic moves to
  the named comic.
- Explore takes you straight to the sections on Home. Look for it in the sidebar on a
  computer or at the top of More on a phone. Marvel Ages comes before Genres, completed
  lists are in your Library, and the Timeline's jump and filter controls are under Filters.
- Messages about importing and adding reading lists say what went wrong in plain words,
  including naming the comic when a new list clashes with one you've saved. Comic search
  messages are clearer too, with technical details under Show details.
- Buttons, cards, and icons look more alike, dates are easier to read, and a list's preview
  still names its source. On phones, the logo takes up less room and comic rows are shorter,
  with unused rating and note actions tucked away. The reading notice goes away after you
  first open a comic. The Theme setting's text has more room, and a comic's cover no longer
  slips under the bottom bar on a phone turned on its side.

### Saved data and upgrading

Your saved lists, progress, notes, ratings, and backups carry forward from 5.3.0. You don't
need to export, reinstall, or redo anything for this update.

The Emma Frost and Hope Summers correction is automatic. If both lists have information for
the missing comic that matches or appears in only one list, it combines. If you've saved
different information, such as two different read dates, both stay exactly as they are until
you clear the differences. A backup from before the update still restores, and the
app makes the same correction after restoring it.

This update uses the same saved-data and backup formats as 5.3.0. In a reading-data test, 5.3.0
could still read both corrected lists and what was saved for that comic. We haven't tested
reinstalling an older copy of the app.

### Release scope

This is a compatible minor release. Reading data remains schema 4, the complete backup
remains format 1, and storage keys and the import-draft format are unchanged. The catalog
grows from 475 to 509 lists, with none removed.

The merged records are [#1820](https://github.com/raymond-nassar/recap-page/pull/1820) and
[#1824](https://github.com/raymond-nassar/recap-page/pull/1824) (Modern Timeline lead-ups and
Venom chapters), [#1836](https://github.com/raymond-nassar/recap-page/pull/1836) (completed
source positions, final names, and saved Hellfire Gala correction),
[#1843](https://github.com/raymond-nassar/recap-page/pull/1843) (eight Marvel Ages guides and
Avengers by Kurt Busiek), [#1819](https://github.com/raymond-nassar/recap-page/pull/1819)
(Home, Explore, and reading interface), [#1828](https://github.com/raymond-nassar/recap-page/pull/1828)
(completion suggestions for lists outside the Timeline),
[#1845](https://github.com/raymond-nassar/recap-page/pull/1845) (Timeline, completion, and comic
actions), [#1840](https://github.com/raymond-nassar/recap-page/pull/1840) (sideways phone cover
and test reliability), [#1841](https://github.com/raymond-nassar/recap-page/pull/1841)
(retired Marvel Unlimited messages), [#1842](https://github.com/raymond-nassar/recap-page/pull/1842)
(plainer import and saved-list messages), and [#1848](https://github.com/raymond-nassar/recap-page/pull/1848)
(Sinister Bloodlines in Age of Apocalypse).

After you add a comic by hand, the confirmation no longer mentions availability. Marvel
Unlimited reading has ended, so the app no longer shows whether you could read a comic
there.

The project website shows a sample reading list before you start the demo, puts the store
buttons near the top, has a smaller phone menu, and keeps text readable in light, dark and
high-contrast settings. The guided demo starts correctly again
([#1812](https://github.com/raymond-nassar/recap-page/pull/1812)).

The iPhone and iPad build uses the iOS 27 SDK; that build change does not change how the
app looks or works ([#1816](https://github.com/raymond-nassar/recap-page/pull/1816)).
Store screenshots for 5.3.0, linter tooling, and the Android build tool were also updated
([#1811](https://github.com/raymond-nassar/recap-page/pull/1811),
[#1825](https://github.com/raymond-nassar/recap-page/pull/1825), and
[#1826](https://github.com/raymond-nassar/recap-page/pull/1826)). The documentation changes
for [#1844](https://github.com/raymond-nassar/recap-page/issues/1844) update button names,
not the app.

The Node 20 tests have more time to finish, and Dependabot can propose updates for the browser test
tools. See [#1846](https://github.com/raymond-nassar/recap-page/pull/1846).

This record prepares shared app version 5.4.0 and Windows package version 5.4.0.0.
Android and iOS build numbers, exact packages, channel availability, and publication
approvals are separate.

## 5.3.0

### What's new for readers

- 28 new reading lists: six Modern Timeline events (Fear Itself, Avengers vs. X-Men, Age of Ultron, Infinity, Decimation and Original Sin), seven classic stories including Wolverine (1982), The Thanos Quest and Hulk: Future Imperfect, and fifteen more lists, mostly creator runs, such as Frank Miller's Daredevil, Walt Simonson's Thor and Brian Michael Bendis's Ultimate Spider-Man.
- The Age of Apocalypse, Wolverine, best Wolverine stories and Claremont X-Men lists now name comics that were placeholders before. Two comics that could not be found were removed from the Age of Apocalypse list.
- Pages that offered a row of picker buttons now use a single dropdown, and Critic's Picks has a new dropdown to show one character or team. Dropdowns on Character spotlights, the Modern Timeline, Critic's Picks and Creators now match the other dropdowns in the app.
- Search boxes have an X to clear them.
- A fresh launch opens Home, and the beginner page, Library, Search and backup screens are simpler.
- Story summaries now open on the publisher's site through a Story Summary link.
- Starting the app is safer after a restore was interrupted.

### Saved data and upgrading

Your saved lists, progress, notes, ratings and backups carry forward from 5.2.0 unchanged. You
don't need to export, reinstall or rebuild anything. Where a list now names a comic that was a
placeholder, your progress, notes and rating on that placeholder move to the named comic in that
list only. If you saved the Power Pack #27 placeholder in both the Claremont X-Men and Age of
Apocalypse lists, both stay as they are. If you go back to 5.2.0, it can still open everything
you saved in 5.3.0.

### Release scope

This minor version adds compatible features and interface changes within the 5.0 generation.
Reading data remains schema 4, the complete backup remains format 1, and storage keys and the
import-draft format are unchanged. The catalog grows from 447 to 475 lists, with none removed.

The merged records since the v5.2.0 tag are #1782 (development tool updates), #1783 (workflow
Node setup update), #1784 (Android build tool update), #1790 (dropdowns, clear buttons, simpler
screens, Story Summary links and safer start after an interrupted restore), #1791 (matching
dropdown style) and #1795 (28 reading lists and resolved placeholders).
The Unreleased section contained no additional notes.

Unresolved source positions remain recorded in #630, #632 and #1312. The interrupted restore,
simpler screens, story summary and dropdown issues #1787, #1788, #1789 and #1792 stay open for
their remaining work, and the Android reading check failure stays open in #1794.

The development tool, workflow and Android build tool updates change maintainer tooling, not
reader features. This record prepares shared app version 5.3.0 and Windows package version
5.3.0.0. Android and iOS build numbers, exact packages, channel availability and publication
approvals remain separate decisions.

## 5.2.0

### What's new for readers

- Open Critic's Picks from Home to see the lists in this app that Comic Book Herald recommends, all in one place. Lists it picked show a Critic's pick label, the catalog has a new Critic's picks filter, and each list says which Comic Book Herald page picked it.
- Three new lists follow Comic Book Herald's best-of pages: the 25 essential collections from 1961 to 2000, the 55 best comics of the 1980s, and the best cosmic stories. Where a page doesn't name an exact comic, that spot stays empty until it can be filled.
- Character spotlights has 13 new Best of lists, following Comic Book Herald's ranked picks for Blade, Carnage, Daredevil, Ghost Rider, Hawkeye, Hulk, Kang, Loki, Magneto, Moon Knight, the Sinister Six, Venom and Wolverine. Fifteen existing list descriptions are clearer, and the character picker shows each character once.
- Critic's Picks adds six more Comic Book Herald recommendations: Aliens vs Avengers, DOOM, Fantastic Four by Ryan North, The Ultimates by Deniz Camp, Ultimate Spider-Man (2024) and X-Men Red. X-Men Red also joins the Modern Timeline in 2022, just before Judgment Day, and One World Under Doom now shows its Critic's pick. A few of the newest comics show covers from Penguin Random House.
- The Modern Timeline has 24 more stories from 2009 to 2025, including Immortal Hulk, Black Panther: Reign at Dusk, The 8 Deaths of Spider-Man, Imperial and X-Men: Age of Revelation. A few comics are missing until they can be matched exactly. Every comic in the timeline's 2026 section now opens directly from Read.
- List descriptions now talk about the story instead of the people who made the comics, and reading lists for younger readers have new descriptions. A list already in your library keeps the description it had when you added it.
- Reviewing an imported reading list file now shows which comics still need attention and why. Switch to All positions to see every comic in its original order. Find match also now searches without the punctuation that was making searches fail.
- Screen readers can now reach every comic in your search results without scrolling first. On a phone, searching from the Top tab no longer jumps the page down to the comic results.
- After Mark All Read, the app tells you when Undo is no longer available, and you can end Undo yourself.
- On a computer, a collapsed side menu now opens collapsed instead of sliding shut when the app loads. When you zoom in, the hint for the button you're on comes back when the button scrolls back into view.
- The Android app is a little smaller to download.

### Saved data and upgrading

Your saved lists, progress, notes, ratings and backups carry forward from 5.1.0 unchanged. You
don't need to export, reinstall or rebuild anything. A list already in your library keeps the
description it had when you added it. If you go back to 5.1.0, it can still open everything you
saved in 5.2.0.

### Release scope

This minor version adds compatible features and interface changes within the 5.0 generation.
Reading data remains schema 4, the complete backup remains format 1, and storage keys and the
import-draft format are unchanged.

The merged records since the v5.1.0 tag are #1668 (Android test fixture), #1669 and #1671
(Android 5.1.0 code reservation and seal), #1670 and #1673 (temporary Google Play notes), #1709
(Android launcher check), #1721 (development tool security update), #1724 (Modern Timeline
guides and story descriptions), #1723 (smaller Android release builds), #1718 (search, Undo and
Find match fixes), #1727 (reading list file conversion tool for maintainers), #1749 and #1754
(Critic's pick credits and three best-of lists), #1750 (side menu and zoom hints), #1759 (import
review), #1758 (Critic's Picks on Home), #1762 (thirteen Character spotlights and fifteen
descriptions), #1763 (twelve 2026 Modern Timeline reading links) and #1765 (six Critic's Picks
lists and Penguin Random House covers).
The Unreleased section contained no additional notes.

Unresolved source positions remain recorded in #1678 to #1684 and #1751 to #1753, rather than
being guessed or treated as unavailable. The real-phone check of app start and OneDrive backup
on the smaller Android release build remains open in #1672.

The Android test, release-number, development-tool and reading-list conversion updates change
maintainer tooling, not reader features. This record prepares shared app version 5.2.0 and
Windows package version 5.2.0.0.
Android and iOS build numbers, exact packages, channel availability and publication approvals
remain separate decisions.

## 5.1.0

### What's new for readers

- Home's Explore cards make more room for larger text. MCU Prep has moved to Explore near the top of Home.
- Modern Timeline has simpler headings and fewer repeated events. Civil War to Secret Invasion now has named storylines, and Road to Secret Empire points to other lists instead of repeating their comics.
- Read Acts of Vengeance, or follow the X-Men's Krakoa story through five new lists, starting with House of X and Powers of X. A few comics are missing while their details are checked.
- Find fuller Avengers Disassembled and Siege lists on the timeline, alongside a new Dark Reign list. Saved copies of the earlier lists keep their comics and progress.
- New reading list: The Maker. Follow the Ultimate Universe's Reed Richards as he turns villain, from The Ultimates to Ultimate Invasion.
- The Wolverine and Winter Soldier reading guides now recognize 11 more comics, with their covers, credits and reading links. Your progress on them carries over.
- Hundreds more comics have direct Marvel Comics links, including Ultimate Comics Thor issues 1 to 4 in Complete Hickman Saga to Secret Wars. Find on Marvel Comics now opens the current website instead of an old address that no longer works.
- The Setup to Modern Timeline card now describes its stories.
- You can now bring in a reading list file (the kind that ends in .cbl, used by apps like ComicRack and Kavita). Recap Page reads the file on your device and helps you add comics to a new list in their original order. Any comics it could not find stay in the import so you can match them yourself.
- If you choose to search for more comics, the service receives the series names and years needed for that search, not your file or saved progress. If you've turned on cloud backup, your imported list and unfinished import can be included in those backups. Your saved progress is not affected.
- Keep Recap Page open in one tab while importing. Finish an unfinished import in this version before returning to 5.0.0; it cannot restore a backup that contains one.

### Saved data and upgrading

Your existing saved lists, progress, notes, ratings and backups can come forward from 5.0.0.
You do not need to reinstall the app or rebuild your lists. The earlier
[5.0.0 upgrade guidance](#500) still applies if you are coming from an older version.

**Keep Recap Page open in one tab while importing.** The app refuses changes it can detect, but
two open browser tabs can still save over each other's changes. The installed apps use one window.

**Finish an unfinished .cbl import in this version before returning to 5.0.0.** Version 5.0.0 cannot
reopen it and refuses a backup containing one as a whole. Refusing that backup does not damage
the data already saved in 5.0.0. Keep a separate backup made before importing if you might return
to 5.0.0 without finishing the import.

Saved copies of lists removed from Modern Timeline still open and keep their comics, links and
progress. A saved copy of the earlier Civil War: The Avengers Side keeps its longer order and
book links, and a saved Road to Secret Empire keeps its book view. The new Dark Reign list does
not replace a saved copy of the earlier Siege lead-in.

When a corrected Wolverine or Winter Soldier entry has one safe match, its read status, note,
rating and availability choice follow it to the matched comic. A correction shared with a private
list can stay separate to protect that list's progress. The immediately preceding Wolverine
order updates when loaded; recognized older orders can still offer an update.

### Release scope

This minor version adds compatible features and interface changes within the 5.0 generation,
with the unfinished-import limit above. Reading data remains schema 4,
the complete backup remains format 1, and storage keys and the import-draft format are unchanged.
This is not a claim that 5.0.0 can reopen the new unfinished import.

The merged records since the v5.0.0 tag are #1621 (Home and four Thor links), #1635 (timeline
layout), #1592 (Android build tooling), #1638 (Setup description and additional reading links),
#1591 (lint tooling), #1640 (default Marvel Comics website), #1645 (Wolverine and Winter Soldier
corrections), #1647 (.cbl import), #1648 (new reading lists and timeline storylines), #1652
(development lockfile update), #1653 (.cbl comic search fix), #1654 (The Maker reading list),
and #1656 and #1657 (release check cleanup fixes).
The Unreleased section contained no additional notes.

The five Krakoa lists do not claim to include the whole era. X of Swords, A.X.E. and Sins of
Sinister point to existing guides; the source does not include every crossover bookend.
Unresolved source positions and reading links remain recorded separately in #1620, #1624,
#1637, #1629, #1630 and #1646, rather than being guessed or treated as unavailable.

The Android and lint-tool updates change maintainer tooling, not reader features. This record
prepares shared app version 5.1.0 and Windows package version 5.1.0.0. Android and iOS build
numbers, exact packages, channel availability and publication approvals remain separate decisions.

## 5.0.0

### What's new for readers

- Choose Find a starting point on Home for a reading recommendation. If you're new and don't have a favorite character or team, you can preview two starter lists without adding either one.
- Jump to a section of the Modern Timeline. Event badges distinguish wider Marvel crossovers from events within one family, and your bookmarked reading paths still work.
- Read Secret Wars (2015) and World War Hulk by issue or by book. Follow Civil War to Secret Invasion in fourteen separately addable parts, with links to pause for World War Hulk and return to the larger story.
- Follow Avengers: Standoff!, Civil War II, Secret Empire, Empyre and Blood Hunt. Add Road to Secret Empire on its own or open it from the event.
- Use Read for a verified Marvel Comics link or Find on Marvel Comics to search when no direct link is offered. X-Men Gold issues 7 and 8 now share progress between Wolverine and Secret Empire.
- On Home, Discover More cards move into two columns when larger text needs the room. The Universes and Creators sections have new heading banners.
- Back up before upgrading if you might go back to 4.8.0. It cannot restore every complete backup made in 5.0.0.

### Saved data and upgrading

**Keep a complete backup made in 4.8.0 before upgrading.** Existing lists and backups can come
forward. You do not need to reinstall the app or rebuild a list. If you might return to 4.8.0,
keep that pre-upgrade file separately; do not replace it with a backup made afterward.

Version 4.8.0 cannot restore a new complete backup that includes a comic identified only by its
Marvel Comics reading link, or a comic saved as search-only. An older build can also lose those
details when it saves reading data. Use 5.0.0 or later for those backups, and do not open your
upgraded reading data in 4.8.0. Backups with neither kind of comic are not affected by this
particular limit. The [earlier cloud-backup limits](#450) still apply.

When a saved entry has one verified match, its read date, note, rating and availability choice can
follow it to the matched comic. Conflicting records are left separate. In particular, the two
older Free Comic Book Day entries are not combined. Updating an older guide preserves its extras
and list-local order. Answers in Find a starting point reset on reload and do not enter a backup.

### Release scope

This is a major version because the previous app cannot read all saved data from this one, not
because the reading-data schema or complete-backup file format changed. Reading data remains at
schema 4, the complete backup remains format 1, and the app uses the same storage keys. Use a JSON
backup to move your data; a plain-text checklist cannot preserve all reading details or invent a
missing link.

The Home and browsing changes come from #1593, #1598 and #1600. The first timeline guides and
reader links are in #1602, section navigation in #1606, and the later and earlier event guides in
#1608 and #1609. The two Secret Empire guides keep separate reading orders. In book view the Road
places only comics verified for those volumes; other comics link to their individual positions.
Reading-list cards retain their description, comic count and source credit.

The Android browser-handoff test change in #1585 and the prior version's build records do not add
reader features. This record prepares the shared app and Windows package version 5.0.0.0. Android
and iOS build numbers, exact packages, and publication on each channel are separate decisions.

## 4.8.0

### What's new for readers

- Choose an X-Men guide for the original team or the Claremont years. If you saved an earlier X-Men list, your list and reading progress stay as they are. Three comics stay in their intended places while their details are still being checked.
- On supported browsers, save an earlier X-Men guide's original published order for offline comparison.
- Find official tie-in comics at the end of 15 MCU Prep guides. Your saved lists and reading progress stay as they are.
- Find reading lists for Jed MacKay, Al Ewing, Chip Zdarsky and Dan Slott from the Creators card on Home.
- Follow War of the Realms issue by issue or book by book. Your progress, notes and ratings stay with you when you switch.
- Read can take you straight to the reading screen for thousands more comics. In the Recap Page app on phones and iPads, Read tries the Marvel Comics app first for many comics. If your device cannot open the app link, it opens the web link instead.
- Rate a comic from the full reading list and spot Reading List options more easily.
- The "Past Unlimited date..." and "Details pending" filters have been removed. If you had either selected, your list now shows All.
- Explore From Doom to Armageddon in the Modern Timeline. Hell's Angel is still in Marvel Ages.
- Find Ultimate Marvel Team-Up #9 in the Ultimate Marvel introduction. Existing saved copies keep their comics and progress.
- The beginner guide has clearer page descriptions and links to Marvel Comics, hoopla and Libby. Very long reading lists should open faster, especially when covers cannot load.

### Saved data and upgrading

You don’t need to change your saved lists or backups for this update. No migration or extra backup
step is required for the changes described here. Saved lists remain snapshots; a catalog change
does not silently replace their comics or progress.

Earlier saved X-Men lists keep their order, progress and notes. Their original published orders
can be saved separately for offline comparison on supported browsers. An offline copy may need a
refresh after the app or catalog changes.

Switching the War of the Realms order rearranges the comics already in the list and keeps read
status, notes, ratings and deferred comics. Older builds read the switched list as an ordinary
list in the saved order.

The two removed reading filters fall back to All when selected in saved settings or a restored
complete backup. Comics, progress, notes and ratings are unchanged by that fallback.

Earlier builds do not contain the new creator or X-Men guides and do not have the new offline
handling. Restoring newly saved creator or X-Men guides, or using a newly prepared offline copy,
in an earlier build has not been verified.

Versions before 4.0.0 cannot edit saved data or restore backups from this version. If you are
upgrading from one of those versions, keep an independent backup and read the
[4.0.0 compatibility guidance](#400). Cloud backup retains the
[4.5.0 limitations](#450) for older builds.

### Maintainer compatibility and platform preparation

Reading-data schema 4, saved-data keys and backup formats are unchanged by the merged changes
described here. Earlier builds do not contain the new creator or X-Men guides and do not have the
new offline handling. Restoring newly saved creator or X-Men guides, or using a newly prepared
offline copy in an earlier build, has not been verified.

This record prepares the shared app and Windows Store version 4.8.0.0. It does not announce
store availability or approve publication. Android and iOS build allocation, exact-artifact
checks, device acceptance and action-specific approvals remain separate.

### Reading and reading lists

- Read has direct links to the reading screen for thousands more comics, and several links that previously opened the wrong issue have been corrected. On Android, iPhone and iPad, the Recap Page app first tries the Marvel Comics app for supported direct links. If the device cannot open the app link, it uses the web link instead. If the Marvel Comics app opens but does not show the comic, Recap Page cannot detect that or switch to the web link automatically. Website and Windows Read routing remain unchanged. (#1527, #1538)
- The original team's Silver Age and the Claremont years now have separate X-Men guides. The Claremont guide is the recommended starting point for new readers. Three comics remain in their intended places while their details are checked. Saved copies of the earlier guides are not replaced. (#1579)
- Fifteen MCU Prep guides now end with official MCU tie-in comics. Their existing comics remain in order, and saved copies are not silently replaced. Titles that could not be matched to individual issues remain tracked separately. (#1580)
- Open Creators under Discover More on Home to find creator reading orders. New lists follow selected Marvel comics by Jed MacKay, Al Ewing, Chip Zdarsky and Dan Slott in release order. Some comics are not included yet; their gaps remain recorded. (#1535, #1568)
- Choose Issue by issue or Book by book at the top of War of the Realms. Switching rearranges the comics already in the list. The app asks before a switch that would change the next comic or undo a hand-arranged order. The list's About section names comics that appear only in the books and are not added by the switch. (#1545)
- The Modern Timeline's From Doom to Armageddon section brings Avengers: Armageddon together with other existing lists from that period. Hell's Angel remains available under Marvel Ages. (#1560)
- The Ultimate Marvel introduction includes Ultimate Marvel Team-Up #9 in its source order. Existing saved copies are not silently replaced. (#1545)

### Reading screen and guidance

- Rate a comic from the full reading list with Rate this comic. Reading List options has an outline to make it easier to find. Comic link credits are now in About; curated reading-list credits remain with their lists. The Past Unlimited date and Details pending filters have been removed, and an earlier selection of either falls back to All. (#1535)
- The beginner guide gives each major page its own description and includes links to Marvel Comics, hoopla and Libby. (#1535)
- Very long reading lists should open faster, particularly when covers cannot load. The improvement was measured in a simulated slower-phone test, not on a physical phone; a noticeable pause may remain. (#1570)

## 4.7.0

### What's new for readers

- The 'Read' button can open links for the Marvel Comics app by WEBTOON when they are available. Over 19,000 comics have a link for the Marvel Comics app by WEBTOON. Where more than one choice is available, Reading options can also offer Marvel Unlimited until reading there ends on December 7, or help you look for a book on Hoopla or in Libby.
- Update saved reading lists when a published order changes. Review what will change first; all comics already on your list and your progress stay with you.
- Explore Best Nightcrawler Comics and Avengers: Armageddon, two new reading lists. Each list notes comics it could not include yet.
- The X-Men Core order now starts with First Class, while the complete Hickman saga alternates Avengers and New Avengers. The X-Men list still includes the original Silver Age stories.
- Find reading lists with links to Hoopla or Libby, or hide comics without a link. More books are linked across several lists; a link does not guarantee your library has the book.
- Every reading list now has a button to visit the website it came from, or the Recap Page website for lists with no outside source.
- When a restore runs out of storage, the app now tries to bring your earlier data back. On iPhone and iPad, restoring a large reading backup needs less room.
- If cloud backup pauses because it finds too many devices or a backup it cannot read, you can review what it found and confirm before backups resume.
- On Windows, Recap Page can open in its own window when installed as an app in Edge or Chrome. The Microsoft Store version can also be ready when you sign in if you turn that on. Your saved progress stays where it is.
- Universes is still under construction.

### Saved data and upgrading

Reading-data schema 4, its existing storage key and portable backup formats are unchanged. Existing saved lists, progress, notes and backups remain readable by older schema-4 builds. No migration or additional backup step is required.

Saved lists remain snapshots unless you choose an update. The update keeps every comic already in the list and keeps progress on the same comics. Older builds can read and back up the updated list. Import drafts from the repaired Wolverine checklist retain the earlier title text needed by older builds.

If a damaged recovery copy cannot be deleted after you discard it, a new discard marker may remain. An older build treats that marker as unreadable and offers recovery once. Cloud backup's new permission to resume adds no portable backup field or storage key; older builds do not participate in that permission.

The library-link filter is a device-local preference and is not included in backups. Windows keeps three device-local choices or hints for the app window, startup invitation and Reconnect; they are also excluded from backups. A complete restore or erase leaves those Windows choices in place, and older builds ignore them.

Marvel Comics links are bundled with the app, not written into saved data or backups. The updated notice has a new identity, so a reader who dismissed the earlier notice sees the new one once. After a rollback, an older build can show its own notice once more.

Versions before 4.0.0 cannot edit schema-4 data or restore schema-4 backups. If you upgrade from one of those versions, keep an independent backup and read the [4.0.0 compatibility guidance](#400). The cloud progress decisions and upload hold retain the [4.5.0 limitations](#450) for older builds.

This record prepares the shared app and Windows Store version 4.7.0.0. It does not announce store availability or approve publication. Android and iOS build allocation, exact-artifact checks, device acceptance and action-specific approvals remain separate.

### Reading and reading lists

- Read opens a Marvel Comics link when one is available for a comic. Some links come from Comic Book Reading Orders, used with permission. When more than one choice is available, Reading options can offer Marvel Unlimited until reading there ends on December 7, 2026, and can link to Hoopla or Libby where a checked book covers the comic. Starting December 7 on the device's local clock, Read opens the general Marvel Comics website for a comic without a Marvel Comics link. (#1435, #1439)
- Saved reading lists can now be updated when their published order changes. If a saved list matches an earlier version of Wolverine, Best of Thor or X-Men Core, the reading screen offers to review an update. You can also compare any saved list with a published order from Reading List options. Updating adds the new comics and keeps everything already in your list, with your progress on the same comics. The Wolverine checklist download also shows 25 titles correctly that previously had garbled characters. (#1400)
- The X-Men Core reading order now starts with the modern First Class stories before continuing into the Claremont era. The expanded order still includes the original Silver Age stories. (#1325)
- New reading list: Best Nightcrawler Comics Reading List, with 187 comics following Kurt Wagner through his early X-Men stories, Excalibur, solo stories, Amazing X-Men and Uncanny Spider-Man, with four favorite one-shots. The four Nightcrawler comics from 1985 are not included yet and are recorded as a gap. The Complete Hickman Saga to Secret Wars now alternates Avengers and New Avengers in their recommended order without adding or removing comics; an unchanged saved copy is offered the update with progress preserved. (#1425; gap #1422)
- New reading list: Avengers: Armageddon, with 24 comics in Comic Book Herald's order for the 2026 Avengers event. Immortal Soldiers #1 is not included yet and is recorded as a gap. Every reading list now shows a button under its introduction to visit its source website, or the Recap Page website when it has no outside source. (#1430; gap #1424)
- Browsing pages can show only reading orders whose comics have a checked Hoopla or Libby book page, and each filter links to a page listing those orders. Inside a reading order, a switch hides comics without one. A link does not establish whether a library can lend the book. (#1367)
- Look for War of the Realms: New Agents of Atlas on Hoopla or in Libby from its four comics in the War of the Realms reading list. Four more checked collected editions have links in five reading lists, and Thor Vol. 3: War's End has checked links on selected Thor comics in The War of the Realms, The Best of Thor and Loki. (#1368, #1402, #1410)

### Backups and recovery

- When a restore runs out of storage part way, the app now tries to put your earlier data back before asking you to recover. On iPhone and iPad, restoring a large reading-data backup now needs less storage. (#1311)
- Cloud backup no longer stays paused when your account holds backups from more than 16 devices or a backup it cannot read. The app shows what it checked and what it could not, and resumes automatic backups once you confirm the list. (#1339)

### Windows

- On Windows, Recap Page can now open in its own app window when it is installed in your default Microsoft Edge or Chrome browser. Eligible readers can install it from Home. Your saved progress stays where it is. The Microsoft Store version can also be ready when you sign in, if you choose Turn on, and Reconnect can start it again from the window without opening the Store. If the installed window cannot be identified safely, Recap Page opens a normal browser tab. (#1420)

### Release tooling

- Release publishing now uses approved release text, with owner approval before each public store or GitHub release. Store screenshot tools now load the current catalog and use a consistent fictional summary. (#1419)
- Release publishing can also update each store's description, the Microsoft Store tester notes and Apple's App Review notes from approved text. (#1436, #1437, #1438)
- The Android Gradle wrapper was updated to 9.9.1 for builds. This changes nothing readers would notice and does not touch saved data. (#1411)

## 4.6.0

### What's new for readers

- Browse Marvel's realities in the new Universes section, with their Reading Lists, series and
  comics, or find a Universe from Search. Universes is still under construction.
- Search Reading Lists, series, creators and comics from one box, with scopes to narrow the
  results and offline suggestions for similar names when a local search finds no matches.
- Reading lists now open with About this list expanded and a link to the site that curated them.
  Reading List options sit below the comic up next, and empty details no longer leave a gap.
- The app's theme-aware wordmark and brand accents are clearer, and browse pages use short
  descriptions instead of labels that looked tappable.
- On iPhone and iPad, tapping a text field no longer leaves the page zoomed, and a text size
  change carries into later page loads. Long Data page headings wrap on small phones.
- Corrected the Wolverine and Ultimate Spider-Man reading guides and Iron Man's cover.
  Existing saved lists and read progress are unchanged.
- Where offered, follow a collected book's links to look for it on Hoopla or in Libby.
  The links do not indicate whether your library can lend the book.
- Phone cards follow your text size, More no longer looks selected, and very long list names
  can be saved as Markdown. Home notices sit below the app name, with consistent Back controls.
- Screen readers hear confirmations and gap notes while dialogs are open. Home's What's new
  appears after an update until opened; the highlights remain available from About.
- Fixed OneDrive checks and restores that failed when Microsoft forwarded downloads through
  more than one address, and improved how large complete backups fit on iPhone and iPad.

### Saved data and upgrading

Reading-data schema 4, storage keys and backup formats are unchanged. Existing saved lists are
snapshots: catalog corrections do not silently replace their membership, titles or progress.
Existing backups and older schema-4 builds remain readable, with the limitations below.
No migration or additional backup step is required.

On iPhone and iPad, saved JSON may use character escapes to take less storage space; earlier builds
parse the same content unchanged. Complete restore keeps the prior data and Undo without an extra
staged reader copy. Existing 4.5.0 journals and markers remain recoverable. A legacy journal whose
original write plan cannot fit still offers keeping the current data or restoring the prior data,
then trying a fresh restore. The iOS pre-restore copy may use narrower spelling rather than exact
prior bytes; its parsed content and Undo remain, and the journal retains the exact prior bytes.
Other platforms retain ordinary spelling. Older builds do not acquire the newer restore capacity
or recovery behavior merely because they can read the same saved content.

Iron Man's corrected cover is displayed without rewriting the stored address or its digest, so
complete and cloud backups containing the old address still restore unchanged. OneDrive download
forwarding and iOS sign-in parsing change no token records, consent rules or backup formats, and
do not grant consent or re-enable backups.

Universes, collected-edition labels and borrowing search links are bundled metadata, not saved-data
fields. Browsing Universes writes nothing. Search queries, scopes and unsaved selections are not
newly persisted; About this list's open state lives only in session history. Existing collection
headings, export formats and progress behavior remain unchanged. Phone layout, announcements and
Back controls change no saved-data format or persisted reading data.

Home's What's new reuses its existing integer seen marker, now also acknowledged on a genuine
first install. Older builds read it normally; reading backups and restores still exclude it.
No new key or format is introduced. Failed acknowledgment keeps the offer for a later visit.

Best of Thor's corrected catalog copy grows from 131 to 144 comics, and the Captain Marvel /
Ms. Marvel description is consistent when browsing and saving a new copy. Existing saved copies
and their progress remain unchanged.

For the corrected Ultimate Spider-Man guide, a new copy has 316 comics. An existing 352-comic
copy keeps all its comics and progress; this deletion-only change does not offer an updated copy.
Already saved Wolverine lists retain their snapshot titles, and its downloadable checklist keeps
its original text pending separate compatibility work.

For upgrades from versions before 4.0.0, schema-4 data and backups remain incompatible. Keep an
independent backup and consult the [4.0.0 compatibility guidance](#400). The device-local cloud
progress decisions and upload hold retain the [4.5.0 limitations](#450) for older builds.

This record prepares Windows, Android and iOS source, including Windows Store version 4.6.0.0.
It does not announce platform availability or approve publication. Android code and iOS build
reservations, exact-artifact qualification, device acceptance and action-specific approvals remain
separate.

### Universes and Search

- New Universes section, still under construction. Browse Marvel's realities, from the main
  Marvel Universe to Ultimate Marvel, the Ultimate Universe, Marvel 2099 and more, each with its
  reality designation where
  one is confirmed, its first year and debut comic. A reality's page shows the Reading Lists,
  series and individual comics reviewed as belonging to it. The main Marvel Universe links to
  Modern Timeline and Marvel Ages. Universes are searchable from Search, and Reading Lists,
  series and comics link back to their Universe. (#1304)
- Search Reading Lists, series, creators and comics from one box. Browse by category before
  typing, or use Top, Reading Lists, Series, Creators and Comics to narrow your results.
  Reading Lists, series and creators match on your device and work offline. Comic lookups
  happen only when requested, and selected comics stay selected when you switch results.
  On iPhone, typing in Search keeps the page at its intended scale. (#1240)
- Search can suggest up to three similar Reading List, series or creator names when a local
  search finds no matches. Suggestions tolerate one typo per name in a long enough word, but
  do not cover a wholly different spelling. They work offline and do not start a comic lookup
  when selected. (#1248)

### Reading Lists

- Reading lists now open with About this list expanded and a clear link to the site that
  curated them, both in Preview and in your library. (#1221)
- Verified collected-edition labels now appear beside supported comics in Preview and saved
  reading lists. (#1225)
- Where offered, follow a link from a collected book to look for it on Hoopla or in Libby.
  The links do not indicate whether your library can lend the book. (#1281)
- Best of Thor's Celestial Saga section now starts with Thor Annual #7, followed by Thor #283
  to 301. The Captain Marvel / Ms. Marvel list now saves the same description it shows while
  browsing. (#1308)
- Corrected Comic Book Herald source credits for One World Under Doom, Siege: Dark Reign
  Prelude, MCU Prep: Shang-Chi and the Legend of the Ten Rings, and MCU Prep: Doctor Strange
  (2016), while keeping the owner's selections and reading order unchanged. (#1228)
- Corrected series links in the Wolverine reading order and restored comics incorrectly
  treated as repeats or exclusions. Newly added copies use the corrected order; existing
  saved lists and progress remain unchanged. (#1260)
- Correct 25 garbled titles in the Wolverine Reading Order without changing comic identities
  or read progress. Existing saved copies and the downloadable checklist are unchanged. (#1276)
- Corrected the Ultimate Spider-Man reading guide to keep the separate Earth-6160 Peter Parker
  stories out. New copies contain 316 comics; the later Miles Morales stories and original
  Ultimate crossovers remain. Existing saved copies and reading progress are unchanged. (#1300)
- Iron Man's Character Spotlight card, list header and first comic now show the Tales of
  Suspense #39 cover instead of a lettered tile. (#1295)

### Look and feel

- The Recap Page wordmark on Home is now crisp vector artwork that follows your light or dark
  theme on every browser, including Safari. In dark mode, the wordmark is Light Purple with
  its pink outline. (#1223, #1229)
- The app now uses purple for actions and progress, blue for navigation accents, and a blue,
  purple and red band when you finish a reading list. Category page headers echo their Home
  cards, About and the reader launcher use the original app icon, and dialogs and Android
  sheets have a purple top edge. The light-mode All read celebration now uses the wordmark's
  colors; dark mode keeps its previous look. (#1237)
- Dropdown lists are now readable in dark mode on Windows and Android. The browse pages for
  MCU Prep, Marvel Ages, Genres and each publishing age replace their rows of labels, which
  looked tappable but were not, with one short line describing the page. (#1301)
- Reading List options now sit below the comic up next, just above Coming up, so the card holds
  only the comic and its actions. The Review earlier comics button has been removed. An empty
  Coming up heading no longer reappears after the last comic in a list is read. (#1250)
- On iPhone and iPad, tapping into a text field no longer zooms the page and leaves it zoomed.
  On the reading screen, a comic with no credits, page count or release date no longer leaves
  an empty gap on its card. (#1253)
- On iPhone and iPad, a text size change made while Recap Page is open now carries into later
  page loads, such as the reload after restoring a backup, without relaunching the app. (#1266)
- On a small phone with the largest text size, the Data page no longer scrolls sideways.
  Long section headings now wrap onto a second line. (#1271)
- On Android, Read now opens your default browser directly when it is a recognized web browser,
  instead of asking you to choose one. You are asked only when no default browser is set. (#1220)
- On phones, Explore card titles now grow with your text size, the More button no longer looks
  selected, and reading lists with very long names can be saved as Markdown. (#1309)
- Ordinary Home notices now appear below the app name, and directly opened phone screens use
  a consistent Back control that returns to the same parent as before. (#1315)
- "What's new" on Home now appears after an update until you open it, instead of staying there
  all the time. A new install doesn't show it. You can open the highlights at any time from
  About. (#1318)
- Screen readers now hear confirmations and gap notes raised while a dialog such as Preview
  is open. Pending messages follow a newly opened dialog, failed rating saves announce their
  error once, and cancelled dialogs no longer replay queued messages. (#1310)

### Backup and restore

- Fixed OneDrive backup checks and restores failing when Microsoft forwards a download through
  more than one address. (#1293)
- Restoring a complete backup on iPhone and iPad, including from OneDrive and when choosing
  another device's progress, no longer stops partway and pauses saving once your reading data
  grows large. Reading data now takes up to half as much room on iPhone and iPad, and never
  more than before. (#1197)
- The iOS OneDrive sign-in correction accepts Microsoft's slashed callback address, making
  the previously announced iOS OneDrive connection work in the corrected build. (#1191)

### Release and maintenance

- Improved checks that prevent collected editions from being linked to comics from an
  unverified series year. Current displayed relations and saved data are unchanged. (#1307)
- The project website now follows the app's brand colors: links and keyboard focus are blue,
  section headings carry a small blue, purple or red accent bar, and the footer has a blue
  rule. High contrast mode uses the system's own colors throughout. (#1236)
- Updated Android build and native test tooling, including a fix for native test startup
  port collisions. No app behavior changes. (#1202)
- Windows packaging isolates its PowerShell modules so archives build on the updated runner
  image. This changes build reliability, not installed app behavior. (#1273)
- Development tooling, test synchronization and browser-check maintenance do not change
  released app behavior. (#1201, #1224, #1255, #1263, #1265, #1275, #1277, #1280, #1299)
- Contributor guides, historical archive organization, source documentation, website captures
  and iOS test-build reservations and seals need no separate reader announcement.
  (#1192, #1193, #1198, #1199, #1200, #1226, #1246, #1247, #1251, #1254)

## 4.5.0

### What's new for readers

- On iPhone and iPad, you can now back up to your own OneDrive as well as iCloud, one at a time,
  so your reading progress can follow you across your devices.
- When OneDrive backup is on, Recap Page can offer progress from another device when your reading
  progress differs: comics marked read, your lists, ratings and finished lists. Choose which
  progress to use, or dismiss the notice to keep yours; the app never merges backups.
- New to Marvel comics? Open the new guide from Home or an empty Library for a quick introduction,
  starter picks, and two optional Reading Lists you can preview before saving.
- Finishing a Reading List now gives you a clearer next step: one next Modern Timeline list,
  followed by related stories with cover previews. Back returns to the previous screen and
  position, and Home recommends the Modern Timeline.
- Added Siege, Realm of Kings and Fall of the Hulks and World War Hulks to the Modern Timeline,
  three Captain America (2025) reading lists by Chip Zdarsky, and early Spectacular Spider-Man and
  Marvel Team-Up issues in the Amazing Spider-Man guide.
- Buttons, links and cards now show a pressed edge while you hold them, and screen changes fade in
  gently while honoring reduced-motion settings.
- Back now sits at the top left on secondary screens. On phones held upright, Continue reading
  centers the comic above Read and Done. Notices, Search and large-text dialogs stay readable
  and reachable without widening the page.
- Improved the iPhone Search navigation's accessibility by presenting its label as one named
  control. On smaller iPhones at the largest text size, the Backup & settings title now leaves
  more room for the privacy explanation.
- Home shows a refreshed Recap Page wordmark, and the Marvel Unlimited notice is now shorter, with
  a link to Marvel's FAQ.

### Saved data and upgrading

Reading-data schema 4 and the existing backup formats are unchanged. OneDrive on iPhone and iPad
uses the shared engine and format already used by Windows and Android, so an iPhone can restore a
backup made on Windows or Android and vice versa. An existing iCloud connection is unaffected and
stays the connected provider until the reader disconnects it. Installing the update uploads
nothing by itself.

The portable backup format and existing reading data stay unchanged. Sync state, per-stream
decisions, the upload hold, kept-copy references, the pending recovery reference and the local
pending-check marker are device-local and are not carried in a backup or restore. A successful
Erase removes them. Older builds can read the existing saved data and backups, but ignore the new
records and marker, do not enforce the new hold or the unconfirmed recovery withdrawal, and do not
show the offer; they must not be relied on for safe participation.

Narrowing the progress offer to reading progress changes no schema, storage key, uploaded data,
backup listing or record version. Backups written by 4.3.0, 4.4.0 and the 4.5.0 test builds are
read unchanged, and choices recorded by earlier 4.5.0 test builds are still honored. A tester
upgrading from an earlier 4.5.0 test build may see the question once more for a device after
that device next backs up a change that leaves its reading progress the same, such as a setting
or a note; one Keep or dismissal settles it until that device's reading progress changes. The
navigation and layout improvements make no storage, backup, key or migration change.

The guide, Search accessibility and presentation changes do not change storage keys or backup
contents. Opening the guide or an unsaved preview does not create a Reading List; adding one
remains an explicit action. The original Marvels list has separate progress from the existing
annotated edition because their issue identities differ. Older builds and backups remain readable;
no migration or additional backup step is required.

Scroll positions after finishing a Reading List live only in browser history, and reaching
all-read progress creates no separate completion record. The new and expanded Reading Lists are
catalog additions; comics shared with existing lists keep their identities, so progress already
recorded on them carries over.

The refreshed wordmark and shorter Marvel Unlimited notice make no saved-data format, key,
migration, restore, backup or reading-destination change. Both existing
notice dismissal identities remain exactly the same, so dismissed notices are not reintroduced.
Older builds and existing backups remain compatible; no backup or conversion step is required.

If you already saved the Amazing Spider-Man guide, Preview can add an updated copy beside it. Your
original list and its completion history stay as they are, and the copy uses the existing list
format, so older versions read it too.

For upgrades from versions before 4.0.0, schema-4 reading data and backups remain incompatible.
Keep an independent backup before upgrading and consult the
[4.0.0 compatibility guidance](#400).

This record prepares Windows, Android and iOS release source, including derived Windows Store
version 4.5.0.0. It does not announce availability or approve any store publication. Android code
and iOS build reservation, exact-artifact qualification, physical-device acceptance and platform
approvals remain separate.

### Finishing a Reading List

- Finishing a Reading List now gives you a clearer next step: one next Modern Timeline list,
  followed by related stories with cover previews. Other lists keep recommendations supported by
  their available metadata. Back returns to the previous screen and position. Home recommends the
  Modern Timeline, with global Search available from bottom navigation. Reader-facing labels now
  use comics consistently. (#1127)

### Reading Lists

- New to Marvel comics? Open the new guide from Home or an empty Library for a quick introduction,
  starter picks, and two optional Reading Lists you can preview before saving. (#1159, for #1151)
- Added Siege to the Modern Timeline with a labeled Dark Reign prelude, the Avengers and
  Thunderbolts runs leading into the event, and essential tie-ins in a 107-comic reading order.
  (#1153)
- Added Realm of Kings and Fall of the Hulks and World War Hulks to the Modern Timeline. The Hulk
  guide identifies the MODOK one-shot that is not included. (#1157; gap recorded in #1155)
- Added three Captain America (2025) reading lists by Chip Zdarsky that tie into One World Under
  Doom, with covers and credits for every issue. (#1149)
- Expanded the Amazing Spider-Man reading guide with early Spectacular Spider-Man and Marvel
  Team-Up issues, arranged alongside the existing order by publication month. (#1139)

### Backup and sync

- On iPhone and iPad, you can now back up to your own OneDrive as well as iCloud, one at a time,
  so your reading progress can follow you between iPhone, Windows and Android. (#1160, for #1113)
- When OneDrive backup is on, Recap Page can offer progress from another device when it differs
  from yours. Choose which progress to use; the app never merges backups. Before loading the
  other copy, the app keeps a local recovery copy and normally keeps this device's prior state in
  OneDrive too. An empty device with no older kept copy skips the cloud copy. (#1162, part of #1068)
- The progress offer now appears only when reading progress differs: which comics are marked read,
  the lists in your library with their order and deferred comics, ratings and finished lists.
  Display settings, the sidebar, notes and saved comic details no longer raise it on their own,
  and choosing another device's progress still brings over its whole backup. The notice can be
  dismissed, which keeps this device's progress until another device saves different progress,
  and on Home it now sits below the app's name. (#1177, for #1176)

The offer checks opted-in OneDrive at launch, after returning from at least one minute away, and
after sign-in, including on iPhone and iPad. Google Drive and iCloud keep their existing backup and
manual restore behaviour. Signed-in native acceptance remains phase 3 of #1068 and is not claimed
by this release record. The owner's decision, "Defer it: fail safely now, add 'load anyway' later
as a follow-up", routes the local-only fallback to #1163 rather than this release.

### Look and feel

- A refreshed Recap Page wordmark appears on Home and the project website, with a smaller phone
  layout and simpler Home navigation. The Marvel Unlimited notice is shorter and links to
  Marvel's FAQ. (#1168, for #1166)
- Buttons, links and cards now show a pressed edge while you hold them, including on touch
  screens, without changing their size, keyboard focus or what they do. (#1136)
- Screen changes now fade in gently while keeping navigation immediate and honoring
  reduced-motion settings. (#1142)
- Improved the iPhone Search navigation's accessibility by presenting its label as one named
  control. On smaller iPhones at the largest text size, the Backup & settings title now leaves
  more room for the privacy explanation. (#1152)
- Back now sits at the top left of secondary screens, hidden on the main navigation roots.
  On phones held upright, Continue reading centers the comic above Read and Done, with opening
  the list and reviewing earlier or deferred comics as quieter actions. Confirmation messages use
  the full width with their actions beneath them, and long unbroken names scroll inside the
  message instead of widening the page. At large text sizes, confirmations and Preview keep their
  main actions reachable, and Search results and catalog cards stay within the screen. On Home,
  the "New to Marvel Comics?" link is now a purple button. (#1178, for #1175)

### Release and maintenance

- The maintainer and release guides now record the lessons from shipping 4.3.0 and 4.4.0 to the
  App Store, Google Play and the Microsoft Store. (#1119)
- The 4.4.0 ledgers record iOS build 6 as consumed after its runner was never acquired, iOS build
  7 and Android code 3000015 as sealed. (#1109, #1110, #1114, #1115, #1116)
- CI skips platform jobs for documentation-only changes; tooling, planning and test-support
  changes need no reader note. (#1112, #1122, #1124, #1125, #1128, #1131, #1132, #1134, #1135,
  #1137, #1141, #1143, #1148, and the iOS CI fixes in #1152)

## 4.4.0

### Genres, Reading List search and four new Reading Lists

- Genres replaces Storylines on Home. Choose a genre or tone to explore matching reading lists, or
  start with ten popular picks. Older Storylines links open Genres.
- Every reading list now has a genre, and many a tone, so searching for a genre such as Espionage or
  Horror finds the lists that tell that kind of story.
- Search now finds Reading Lists as you type, including MCU Prep lists, genres, characters and
  descriptive matches. Preview or add a list directly from the results. Reading List matching works
  offline and stays on your device; submit the same field to keep searching for individual comics.
- When you finish a reading list, the app now suggests up to three similar lists by genre, tone or
  writer, and points to one as you near the end of a longer list.
- Adds MC2, the Second Clone Saga, Marvel 1602, and Blood and Thunder to Reading Lists, with
  credited sources and clear notices for comics not yet present in the app's data.
- Loaded story summaries now appear in full without a separate reveal step. The reading screen puts
  a larger, centered cover and the reading actions first, shows story creators by role when known,
  and moves less-used details out of the way. On phones, list progress and notes follow the comic;
  Reading List options appears after Read and Done on every platform.
- Reading list descriptions have been rewritten to describe the story each list follows, in plainer
  and more varied wording, and two film guides no longer give away their twists.
- iPhone and iPad: you can now back up your reading progress to your own iCloud Drive. Open the
  backup card, choose Connect iCloud and turn on automatic backup; backups appear in a Recap Page
  folder in the Files app. Recap Page uploads nothing until you turn it on, and the project never
  receives your backups. If iCloud has not finished uploading a backup, checking for or restoring
  that backup says so and asks you to try again once iCloud has uploaded it.

### Saved data and upgrading

Reading-data schema 4 and the existing backup formats are unchanged. No storage key, schema, list
identity, saved library, reading progress, notes or backup change comes with Genres, tags, More
like this, Reading List search, the rewritten descriptions or the four new Reading Lists. Tags and
the new catalog fields are never written into saved data, and navigation routes are not stored in
saved reading data. Searching and Preview do not change saved lists; explicit Add uses the existing
import flow.

The setting that hid loaded story summaries is retired without a schema migration. Older settings
and file or cloud backups remain readable, and restore and journal replay are unchanged. Restoring
an older backup can keep its stored hiding choice; this version ignores it, and the next settings
save writes false. New portable backups also record false so older versions show the same loaded
summaries. If an installation's last uploaded backup recorded true, its next eligible capture
differs and enabled, connected cloud backup uploads one additional copy; a previous backup already
recording false need not upload solely for this change.

The restore fix and the cloud recovery safeguards need no reading-progress schema migration.
Existing backups and recovery journals remain readable. New versioned cloud records and recovery
references are local foundation metadata. Existing complete-backup files and ordinary provider
backup generations retain their format.

Saved data and the backup file format are unchanged. Older builds and existing backups on every
provider read and restore as before. The new read purpose is an optional field that older transports
ignore. No migration or backup step is needed.

Saved data and backup format are unchanged. iCloud uses the shared backup format and restore
engine. Installing the update uploads nothing by itself. A later build switching iCloud off again
requires the iOS-specific guidance in
[#949 comment 6574578226](https://github.com/raymond-nassar/recap-page/issues/949#issuecomment-6574578226).

iCloud Drive backup is switched on for iPhone and iPad in this version. Google Drive backup for
Windows and Android is built but switched off, and is not offered. Existing OneDrive connections
and backups are not migrated or replaced, and stored OneDrive state is unchanged.

Builds older than 4.0.0 still cannot edit schema-4 reading data or restore its backups. Before
upgrading from one of them, keep an independent backup and follow the
[4.0.0 compatibility guidance](#400).

This record prepares Windows, Android and iOS release source, including derived Windows Store
version 4.4.0.0. It does not announce availability or approve any store publication. Android code
and iOS build reservation, exact-artifact qualification, physical-device acceptance and platform
approvals remain separate.

### Find your way

Reading-list screens' search boxes now match their own tagged lists by story type and tone, such as
espionage, space opera or lighthearted. The Marvel Knights to Planet X chapters can now be found on
their reading-list screens by their story type or tone.

Find MCU Prep guides on the MCU Prep screen, which has its own search. Issues opened from those
guides now show MCU Prep in their breadcrumbs.

On iPad and Android tablets, a Reading List's breadcrumb now shows Home, Library and the list name on
one line.

### Backups, restore and privacy

A rare storage failure during restore now keeps the recovery copy and reloads before allowing more
edits, so a later recovery cannot undo an edit made after the failure.

Prepared the recovery safeguards for a future choice between device and cloud saves. Launch-time
synchronization is not enabled by this update. The backup card can report retained copies that need
attention without blocking ordinary backup deletion.

Privacy policy links in the app now open the published privacy page on the project site. Your saved
reading progress, notes, and settings are unaffected.

The privacy policy now explains that, to show your backup list, the app downloads the recent backups
in your cloud account, including other devices' backups, checks them, and keeps only a short summary
of each while it is open.

### iPhone and iPad

On iPhone and iPad, save backups through Files and open reader and other links outside Recap Page.
Text follows the system text size, and a notice explains the restore options if saved reading data
is missing. For large restores, export your current data, erase it in the app, then restore your
backup.

Backup, reading history, and recovery messages now describe where your data is saved in the iPhone
and iPad app. What's new describes the app's features without referring to other platforms.

### Project home and store listing

The project home now has dedicated Support, Privacy and Data sources pages instead of sending
readers to repository file views.

The project home now shows the status of the major feature being built and makes it easier to
suggest an improvement, request a reading list, correct a list, or report a bug.

Added dedicated App Store header and search artwork showing the app icon and real reading-list
screens.

### Release and maintenance

Reserved the next private iOS test build against the merged iOS changes, then sealed it to its
exact signed bytes before upload. This bookkeeping does not change the app or saved data.

## 4.3.0

### Backups, reading progress and Professor X

- Back up automatically to your own OneDrive on Windows and Android, or move your reading data
  with one complete backup file.
- Mark a whole saved Reading List as read, including filtered and deferred comics, with Undo for
  the new read marks during the session.
- Explore the Professor X spotlight and a reading path through his X-Men stories.
- See what is changing for Marvel Unlimited and dismiss the Home notice once you have read it.
- Use clearer phone layouts and screen reader labels, and install the app from Edge when offered.

### Saved data and upgrading

Reading-data schema 4 and the existing reading-data, completion-history and import-draft backup
formats are unchanged. Existing lists, shared progress, notes, ratings, completion history and
unfinished imports remain compatible with 4.2.0; no migration is required.

A complete backup is a new file type. It contains reading data, completion history, display and
reading preferences, and any unfinished import. Restoring it replaces those saved values after
confirmation. Version 4.2.0 cannot restore a complete backup, so keep the separate reading-data,
completion-history and import-draft backups if you may return to that version. The metadata source
and cloud sign-in are not included in the complete backup.

OneDrive backup is optional and stays off until you turn it on. An enabled device keeps its own
cloud-backup records and files in the app's folder in your OneDrive. Microsoft can read those
files; your account protects them and the developer does not receive a copy. Version 4.2.0 does
not use the cloud-backup records or files. Backups are not merged; choosing a restore replaces the
saved values it holds.

The Marvel Unlimited notice's dismissed state stays on the device and is not included in backups.
Older versions ignore it. Builds older than 4.0.0 still cannot edit schema-4 reading data or
restore its backups. Before upgrading from one of them, keep an independent backup and follow the
[4.0.0 compatibility guidance](#400).

This record prepares Android and Windows release source, including derived Windows Store version
4.3.0.0. It does not announce availability or approve either Store publication. Android code
reservation, exact-artifact qualification, physical-device acceptance and platform approvals
remain separate.

### Complete and OneDrive backups

**Backup & settings** offers one complete backup for moving devices. It brings reading data,
completion history, preferences and an unfinished import together without changing the existing
single-kind backups. Close other Recap Page tabs and windows before restoring. A finished complete
restore cannot be undone as a whole, so download a complete backup first if you may want the
current data back.

If a complete restore is interrupted, the app pauses saving and offers to
recover according to what remains. Depending on the case, you can finish the restore, put the
earlier data back, download a retained copy or keep the data that is there.

If a readable recovery copy cannot be removed, it can wait for cleanup on a later start. Saving
can continue, but another complete restore is unavailable until cleanup succeeds. An unreadable
copy may be offered again instead.

On Windows and Android, you can turn on automatic backups to your own OneDrive. Sign in through
Microsoft, choose a device label and review backups made by your other devices. A backup from
another device is downloaded only when you choose to restore it. The app attempts a backup after
changes settle or when you leave, and aims to keep the two most recent backups for each device.

**Delete this device's cloud backups** removes the recognized backups for this device. Disconnect
also offers deletion. You can delete files in OneDrive and remove the app's access through your
Microsoft account. OneDrive can keep deleted files in its recycle bin for up to 30 days. Erasing
local data, uninstalling or disconnecting without choosing deletion does not remove cloud copies.

### Reading progress and guides

**Mark All Read** records unread comics in a saved Reading List, including comics hidden by filters
or deferred for later. It keeps existing read dates, notes, order, deferrals and Completed status.
Undo reverses only the new read marks until the next saved reading-data change in that session.

The Professor X spotlight follows Comic Book Herald's guide and closes with a tribute to Sir
Patrick Stewart. A Professor X and the X-Men reading path continues through Onslaught, Jonathan
Hickman's X-Men and the 2024 finale.

### Reading and navigation

Marvel Unlimited reading ends December 7, 2026. Until then, Read opens its web reader when a
recorded link is available, with a comic details page as the fallback. From December 7 on the
device's clock, Read opens the general Marvel Comics website rather than a single-comic link.
Android opens an installed browser, not the Marvel Unlimited app. The Home notice can be dismissed;
each device remembers the choice, and the same information remains in About.

On phones and tablets, a comic's own page opens on its cover. Long words on Home and the Search
disclosure arrow no longer push narrow screens sideways. Decorative symbols stay visible without
adding extra screen reader announcements. Back and
address navigation no longer lose a requested page when a background redraw occurs.

When Edge offers installation, **Backup & settings** provides an **Install Recap Page** action.
The installed window uses the same browser progress; canceling installation changes nothing.

## 4.2.0

### A clearer design, Undo for Done and offline Reading Lists on Windows

- Find your way with a clearer menu: Add comics is now Search, Home's category cards replace the
  separate Browse page, and the phone bar reads Home, Library, Search and More.
- On Windows, make any curated Reading List available offline from its preview. The Android app
  already contains every Reading List, so it needs no offline copy.
- See what Done marked, with an exact Undo, on the reading screen and in Home's Continue reading,
  and celebrate finishing a section or a whole Reading List.
- Follow a reading path stop by stop on Modern Timeline, which replaces the separate Reading
  paths page.
- Explore the VisionQuest MCU Prep guide, fifteen Reading Lists for younger readers on Home's new
  Young readers card, rewritten MCU Prep descriptions and newly confirmed comics in existing guides.
- Use simpler Reading List cards, dialogs that keep their buttons in view, grouped comic and backup
  actions, and progress shown at a glance.

### Saved data and upgrading

Reading-data schema 4 and every storage key are unchanged. Existing lists, shared reading progress,
notes, private ratings, availability overrides, deferrals and completion history remain compatible
with 4.0.0, 4.0.1 and 4.1.0, and no migration is required. Reading-data, completion-history and
unfinished-import backups keep their formats: a backup made by 4.1.0 restores in 4.2.0, and one
made by 4.2.0 restores in 4.1.0.

Comics with an owner-confirmed identity are saved with an optional marker that explains how the
identity was confirmed. 4.1.0 and older builds may discard that marker when they normalize saved
comics, so a copy opened there can lose the explanation until the guide is imported again. Issue
IDs and reading progress stay intact.

A Windows offline copy of a Reading List is stored apart from reading data and is not part of any
backup, so refreshing or losing it never changes progress. A followed reading path lives only in
the page address; an older build given that address shows the whole Modern Timeline. Links and
bookmarks to the retired Browse and Reading paths pages still open: Browse opens Home at its
category cards, and a reading path opens Modern Timeline following it. Saved copies of revised
guides keep their comics, order, notes and progress; fresh imports use the revised guides.

**Builds older than 4.0.0 still cannot edit schema-4 reading data or restore its backups.** Before
upgrading from one of them, keep an independent reading-data backup and follow the
[4.0.0 compatibility guidance](#400). Keep the same installation or profile and the fixed local
address. Windows browser profiles and Android app storage stay separate, and nothing transfers or
synchronizes between them automatically.

This record prepares Android and Windows release source, including derived Windows Store version
4.2.0.0. It does not announce availability or approve either Store publication. Android code
reservation, exact-artifact qualification, physical-device acceptance and platform approvals
remain separate.

### Find your way

Add comics is now Search, with the magnifying glass, in the side menu, on the phone's bottom bar
and as its page title. Every button that opens Search is now named Search, including the second
choice on a new reader's Home and the buttons on an empty Reading List and an empty Library, and
messages about saved import drafts name Search too. Browse has left the menu: it showed the same
category cards as Home, so its old links and bookmarks now open Home at those cards. The side menu
groups Reading (your current list, Library and Search) and App, and the phone bar reads Home,
Library, Search and More, with every label whole even at the largest text size. Each icon now
stands for one thing. Screen readers no longer hear an arrow after a menu's name or each Coming up
Read twice, and Completed lists can be opened in a new tab.

On phones, More opens a panel just above the bottom bar with Continue reading, Backup & settings,
About this app and the connection status; Close, Escape, Android Back or a tap outside closes it.
On Android, the More button shows its label. List options shows every list command at once,
grouped, with Remove from library last. A long Reading List name no longer makes the page wider
than a narrow screen when More is open; it ends in an ellipsis there, as it does in the wide
sidebar.

A new reader's first button is "Start with Modern Timeline". Browse Reading Lists on empty pages
and in the Completed lists panel opens Home's reading-list categories. Home's category cards,
saved Reading List tiles and the comic rating button now say their visible words first and in
order, for screen readers and speech input.

### Done, Undo and finishing a Reading List

After you choose Done, or press D, a message under Done names the comic you marked read and offers
Undo. Undo marks it unread again and brings it back as the next comic. The message stays for ten
seconds, or for as long as you point at it or keep keyboard focus in it, and goes when you choose
Done again or change screens. If the Reading List changes in the meantime, Undo is withdrawn
rather than guessing, and you can still mark the comic unread in the full Reading List. Holding
Enter on Done marks one comic, as holding D already did. Screen readers describe Done as "Marks
this comic read and shows the next one."

Continue reading on Home has Done beside Read, with the same message and Undo, and Read stays the
main button. On a phone, that message and its Undo show in a bar just above the navigation, and on
the smallest phones the page moves up just enough to keep Done in view. On a phone turned
sideways, Continue reading's Read and Done are fully on screen because the app's name and What's
new share one row there; What's new opens as a panel below its button.

Finishing a section says so: Done's confirmation names the section, and its heading in the full
list shows Complete. Finishing the whole list opens its wrap-up with an "All read!" moment. Undo
or marking the comic unread takes either back, and with reduced motion they appear without
movement. Mark as Completed waits in List actions (List options on Android) while comics remain to
read, and appears on the page once nothing is queued. Enjoyed and Did not enjoy appear only once a
list is marked as completed, and on phones and other touch or narrow screens they show their
words beside the thumbs. Choosing one keeps your keyboard place on the button you pressed while
it saves. Marking a list completed or reopening it does the same, and pressing Enter again in the
meantime no longer opens the next comic. On a phone, reopening a list puts your place on the
list's heading.

The reading card and Home's Continue reading card show how many comics you have read in large
numerals, over a slim purple bar that fills as you read; a screen reader hears the count once on
each screen. After you choose Read, the help about pop-up blockers appears under the Read button
you used and goes away when you change screens, choose Done or choose Read again. A first launch
no longer draws a focus box around the Recap Page logo. Hints no longer cover Done's message, and
on a narrow window or a phone the hints for Read and Done no longer cover each other's button.

### Offline Reading Lists on Windows

In the Windows app, a curated Reading List's preview has Make available offline. It saves that
list, the catalog and the app itself to this browser, then reads every piece back and checks the
whole set before saying it is ready. Refresh offline copy keeps the old copy until the new one is
confirmed, so a failed or interrupted refresh never leaves you with less than you had. The Android
app needs no offline copy because it already contains every Reading List, so its previews do not
offer one.

### Follow a reading path on Modern Timeline

Choose a path above the Timeline's search to see only its stops, in the path's own order, with
"You are here", "Stop N of M" and how many stops are complete. "Jump to stop" goes to any stop by
name or to the next unfinished one. The separate Reading paths page is retired, and its links and
bookmarks open the Timeline following the same path.

### New and completed reading guides

- **VisionQuest MCU Prep:** Vision's reconstruction, Billy and Tommy's return and Vision's new
  family, with all 44 selected comics in the owner's order.
- **Owner-confirmed comics:** Reading orders can include comics whose identities the owner has
  confirmed even when the metadata provider has no record. They say the identity is confirmed and
  open their confirmed issue pages, without claiming provider details, covers or Marvel Unlimited
  availability. They fill five West Coast Avengers comics in VisionQuest, the ten missing One World
  Under Doom comics, the two standalone Doctor Strange works, Hulk: Season One in The Incredible
  Hulk, all five House of Harkness chapters in Agatha All Along, Venom Super Special (1995) #1 in
  Brand New Day, Thunderbolts (1997) #-1 in MCU Prep: Thunderbolts*, and twenty-five placeholders
  in the Iron Fist, Onslaught and Age of Apocalypse guides.
- **MCU Prep descriptions:** All thirty original MCU Prep recommendations explain which characters
  or stories the reading introduces and how it adds context to the related film or series. Preview
  adds issue-grounded detail and clarifies differences from screen adaptations.
- **Marvel Multiverse:** no longer appears among available reading recommendations. Saved copies
  remain readable and editable in Library, with their two comics, notes and progress.
- **Young readers:** fifteen Reading Lists for younger readers, on Home's new Young readers card
  and in search. Seven follow Comic Book Herald's guide to the best Marvel comics for kids,
  including Moon Girl and Devil Dinosaur, The Unbeatable Squirrel Girl and Power Pack. Eight are
  series the owner picked from Marvel's starting guide for young readers, including Marvel Rising
  and the Marvel Action titles.

Six chapters of Spidey: School's Out show as gaps, and one issue of Marvel Action Avengers is left
out, because the comic database has no record of them yet; they are tracked in
[#900](https://github.com/raymond-nassar/recap-page/issues/900) and
[#901](https://github.com/raymond-nassar/recap-page/issues/901). Captain America Spotlight remains
a documented gap in [#762](https://github.com/raymond-nassar/recap-page/issues/762), and the older
guides' other unresolved positions stay open in their own Issues. Missing works are not invented,
substituted or silently removed from the source record.

### A clearer look

Reading-list cards are simpler: select a card's title to preview the list, and use its one button
to add it or, once saved, open it. Each card still credits and links the website the list came
from; the snapshot date and section are in the preview. Character spotlights labels its Sort, Show
and Category choices, a search's Clear button is quieter, and in wide windows narrow and wide pages
share one left edge. Saved lists are counted as Reading Lists, and Done is described as "mark as
read and continue".

Every dialog that asks a question or shows a list scrolls as one, with its buttons always in view
at the bottom, and Preview keeps its title and Close at the top. After you add a Reading List from
Preview, a prominent Open list button and a lasting "Added to your Library" line show the next
step. Answers that cannot be undone, such as erasing everything, are shown in red after Cancel.
With large text on a phone, a confirmation opens at its title, with Cancel selected and both
answers in view.

A comic's More actions are grouped, with Remove from list apart and last in a danger color. The
availability mark you set shows a check mark and is announced as pressed; pressing it again clears
it. Comic details put Read, Mark as read, Add note and your rating in one row beside the cover.
Mark as read and Add note keep working after you reload a comic's details or open a link to them,
and no longer appear for comics you have not saved. The rating stars are one control: arrow keys
move by half a star, and screen readers announce the chosen score. Every progress bar is outlined
so its full length shows against any background, in high contrast mode too, and Coming up's
covers are all one width.

Home's six category cards each have their own color, with a larger emblem at the top right and an
hourglass for Marvel Ages. Each era on the Marvel Ages page has a color of its own: gold, silver,
bronze and copper for the four ages named after metals, and a run from pink to green for the
Modern Age periods. The soft glow on category cards is a little shorter, which keeps each card's
Reading List count easy to read when you point at it in the dark theme. On an Android phone, Home
opens with a small "RECAP PAGE!" wordmark in place of the "Browse. Choose. Read." tagline. When
Recap Page is installed as an app from Edge or Chrome, its title bar matches the theme you choose
in Backup & settings, or your system's own setting.

### Backups and confirmations

Backup & settings gives reading data, completion history and the import draft one group each, with
the download beside its restore and a visible label on every file picker. A short "Moving to
another device" summary comes first, each restore warning stays beside its picker, and the longer
explanations open on request. The settings switches no longer sit inside outlines.

Before restoring a reading-data backup, undoing a restore or restoring the saved copy, the
confirmation lists everything that will be replaced: lists, notes, issue ratings, reading
progress, deferrals, availability overrides and issues added by hand. The backup card names the
same list. Before erasing, the question and the line beside **Erase all local data** name
everything erasing clears, including availability overrides, comics added by hand, deferrals, and
the saved reading-data copy kept from a restore when one exists.

### Layout and keyboard fixes

- On Android, guide cards on Modern Timeline, Storylines, Character spotlights, MCU Prep and the
  Marvel Ages pages fit the phone screen again, with the cover and title side by side and the
  description, issue count and source below them. Timeline year markers sit on the timeline again.
- With large text on a narrow phone, the Storylines, MCU Prep, Find a series and Browse a creator
  search fields fit the screen instead of making the page scroll sideways.
- On Search, once you select a comic, a bar at the bottom of the window keeps Save selected comics
  and Clear selection in view however far you scroll, above the navigation bar on phones. Save
  selected comics opens the same destination and naming choices inside the bar, and Clear
  selection takes you back to the search box.
- The first time you open a Reading List, the note that your lists and progress save automatically
  appears below the "Read this next" card, so on a phone Read is on the first screen and the card
  no longer jumps when the note goes away after your first Done.
- Moving through the "Read this next" card's buttons with a keyboard no longer slides the card's
  contents up and cuts off its top line.

### Release and maintenance

Updating a named reading guide no longer rewrites unrelated partitioned guide payloads, and
cross-library overlap reports still refresh when the updated guide genuinely shares original
issues. Windows release verification's ratings error-handling check uses the Library navigation
link reliably. Browser qualification reports native exit ordering and stops failed cleanup within
fixed deadlines without retrying scenarios. Browser regression checks identify the pending
cross-tab Home updates operation when an instrumented operation fails. The Android build's Gradle
wrapper bootstrap verifies the same way when Windows PowerShell is started from PowerShell 7, and
its test no longer depends on how the runner's temporary folder is spelled.

The Microsoft Store submission packet's listing copy, screenshots and certification notes match
the app, and the packet says which of its parts are kept current for each submission. The Google
Play preview capture brings the phone's bottom navigation back after scrolling to the reading card
and waits for it to settle, failing when the bar is hidden or still moving. No browser runtime
dependency is added.

## 4.1.0

### Find your rated comics and more reading guides

- Find every comic you have rated on Library's Your ratings page, with filters for minimum
  stars, title or series, and a character's reading guides. A Top-rated shelf shows up to six
  favorites rated four stars or higher.
- Explore seventeen new MCU Prep guides, from Iron Man through Phase Three, with Infinity War
  and Endgame sharing one guide and missing provider details explicitly recorded.
- Find Gang War, Contest of Chaos, The Death of Ms. Marvel and One World Under Doom in
  Modern Timeline, preserving the selected reading paths and their source qualifications.
- Follow a shorter, curated Miles Morales best-of path alongside the comprehensive guide,
  and a revised Peter Parker spotlight with ten selected sections and optional preludes.
- Use centered bottom navigation icons on narrow screens, with the larger Android More target
  retained from 4.0.1.

### Saved data and upgrading

Reading-data schema 4 is unchanged. Existing lists, shared reading progress, notes, private
ratings, availability overrides and deferrals remain compatible with 4.0.0 and 4.0.1.
No new storage key, migration or backup format is introduced. Completion history and unfinished
imports retain their separate backups; export each relevant kind when preserving or moving data.

Existing imported Peter Parker copies keep their original issues and labels. New imports use the
revised bundle. New guides do not alter saved lists, and older builds do not gain bundled catalog
entries automatically.

**Builds older than 4.0.0 cannot edit schema-4 reading data or restore its backups.** When upgrading
from those builds, keep an independent pre-upgrade reading-data backup and follow the
[4.0.0 compatibility guidance](#400). Keep the same installation/profile and fixed local address.
Windows browser profiles and Android app storage remain separate, with no automatic transfer
or cloud synchronization.

This record prepares Android and Windows release source, including derived Windows Store version
4.1.0.0. It does not announce availability or approve either Store publication. Android code
reservation, exact-artifact qualification, physical-device acceptance and platform approvals
remain separate.

### New MCU Prep guides

- **Early films:** Iron Man, The Incredible Hulk, Iron Man 2, Thor, Captain America:
  The First Avenger, The Avengers and Iron Man 3. These seven guides include 114 selected
  originals. Approved identity corrections are retained; Extremis stays in the Iron Man 3 guide.
- **Phase Two:** Thor: The Dark World, Captain America: The Winter Soldier, Avengers:
  Age of Ultron and Ant-Man, with all 79 selected comics. The Ultron epilogue stays separate,
  and Rage of Ultron remains a standalone graphic novel. The existing Guardians guide is unchanged.
- **Phase Three:** Captain America: Civil War, Doctor Strange, Thor: Ragnarok, Black Panther,
  Avengers: Infinity War and Endgame together, and Captain Marvel. These six guides include
  166 verified originals with approved wording corrections and Civil War additions.
  The combined Infinity War/Endgame guide appears once at its earliest film association.

The selected Hulk: Season One, Captain America Spotlight and two standalone Doctor Strange
works remain documented metadata gaps in
[#763](https://github.com/raymond-nassar/recap-page/issues/763),
[#762](https://github.com/raymond-nassar/recap-page/issues/762) and
[#767](https://github.com/raymond-nassar/recap-page/issues/767).
Missing works are not invented, substituted or silently removed from the source record.

### Modern Timeline and Character Spotlight

Gang War, Contest of Chaos and The Death of Ms. Marvel preserve all 47 supplied comics in
their separate 2023 reading lists. One World Under Doom adds a selected 2025 path with 75 matched
comics. Its source record retains ten missing comics, both supplied positions of the repeated
Fantastic Four issue, the optional Doctor Strange tie-in note and the Fantastic Four
read-together instruction. The missing Doom metadata remains in
[#772](https://github.com/raymond-nassar/recap-page/issues/772); this path does not claim every tie-in.

The new Miles Morales best-of guide keeps 84 comics in ten sections, corrects the ambiguous
Ultimate Spider-Man #200 identity and preserves the broader guide. The revised
10 Best Spider-Man (Peter Parker) Comics Reading List contains 233 originals in ten selected
sections, with optional preludes clearly labeled and highlights retained without duplicates.

### Ratings browsing and release maintenance

Library's Your ratings page reads existing scores without saving another copy. Combine minimum
stars, title or series, and reading-guide character filters; sort by highest rating or title.
Character choices describe guide membership, not verified character appearances in each comic.
Filters survive Back, reload and bookmarks through the page address. Comics without full details
remain visible by issue number, long results are paged, and guide-index failures offer Retry.

Maintainers gain a reusable workflow for preparing several supplied Markdown reading lists in
one reviewed delivery, preserving order, provenance and publication safeguards.
Android candidate qualification retains the bounded SDK-download retry and current native
navigation/restore checks from 4.0.1. No browser runtime dependency is added.

## 4.0.1

### Easier Android navigation

- Use an Android More button with the required larger touch target.

### Saved data and upgrading

This Android-only patch keeps reading-data schema 4 unchanged. Existing lists, progress, notes,
ratings, availability overrides and deferrals remain compatible with 4.0.0. Older backups remain
readable under the same compatibility rules; no migration is required. Completion history and
unfinished imports retain their separate backups.

Windows skips this patch and remains on 4.0.0. These notes prepare the Android release source,
not a Google Play availability announcement or publication approval.

### Android release validation

Candidate qualification retries failed SDK downloads within its existing bounded limit before
rejecting a build. Native checks follow the current navigation and restore confirmation flows,
preserving the required touch size, provider-byte equality and restored-state assertions.

## 4.0.0

### Rate your comics, find your next read and keep unfinished work

- Rate individual comics privately from half a star to five stars without marking them read.
- Browse MCU Prep by movie or series release, switch between oldest and newest, and search by title
  or character.
- Find new MCU Prep guides for Spider-Man: Brand New Day, She-Hulk, Ms. Marvel, Captain America:
  Brave New World, Guardians of the Galaxy and Agatha All Along.
- Read with clearer Read and Done actions, compact list controls and easier navigation on phones
  and long Reading Lists.
- Keep unfinished pasted orders on your device and resume matching without losing their source
  or unresolved positions.
- Choose clearly named backups for reading data, completion history and unfinished imports, with
  recovery messages that explain what was actually saved or retained.

### Saved data and upgrading

This is a major version because private issue ratings introduce reading-data schema 4. Upgrading
from 3.2.0 preserves existing lists, progress, notes, availability overrides and deferrals while
adding an initially empty ratings map. Backups from schemas 1, 2 and 3 remain readable.
The storage key and fixed local address are unchanged.

**Export a reading-data backup before upgrading and keep that pre-upgrade copy independently.**
Ratings are included in the ordinary reading-data JSON backup, not Markdown sharing exports.
Restoring an older reading-data backup replaces ratings with none; Undo last restore recovers the
previous saved ratings with the rest of the previous reading data.

**Older app versions cannot edit schema-4 data or restore its backups.** Their unsupported-schema
recovery preserves the newer data rather than silently dropping ratings. Use a rating-capable
build to restore a schema-4 backup. Installing an older build is not a safe rollback of newer data.

Completion and enjoyment still have their own history backup. Unfinished pasted imports use a
separate optional draft backup that preserves their exact source and unresolved positions.
Neither history nor unfinished drafts are silently included in a reading-data backup. Settings
remain distinct, and temporary reader links remain memory-only.

Windows browser profiles, Android app storage and other browser profiles do not share saved data.
There is no automatic transfer or cloud synchronization. Keep the same installation/profile and
local address when updating, and export each relevant backup separately when moving data.

This record prepares a release candidate. It does not announce Windows Store or Google Play
availability. Platform qualification, physical-device acceptance and each publication approval
remain separate.

### Private half-star issue ratings

Open About this comic and choose Rate this issue to save a score from half a star to five stars.
The saved score stays compact above your note; the editor opens only when requested. Ratings are
optional and independent of reading progress, list membership and separate list enjoyment.
Edit or remove a score, or cancel without changing it. Failed saves keep the draft available
instead of claiming success, and stale editors cannot overwrite a changed saved rating.

### Reading, discovery and retained work

List management starts closed, and each row exposes secondary commands through an explicit
More actions control. Expanded controls and focus survive row updates and layout changes.
Read opens a comic; Done records progress and continues. Opening a comic never marks it read.
Pointer and touch navigation no longer force a focus box around the page title, while keyboard
focus remains visible.

Native navigation links, clearer discovery, results-first comic search and long-collection
controls make it easier to find a guide and return to it. Narrow layouts keep their controls
usable without avoidable clipping. The existing availability distinctions, temporary-link
warnings and separate immediate reader launch remain intact.

Unfinished pasted orders retain their exact source and unresolved positions locally. Resolved
comics keep their source order, and interrupted or uncertain saves retain recovery evidence.
Reading-data, history and draft backup actions identify the kind of copy they use. Restore,
Undo and recovery messages distinguish requested downloads from verified or retained copies.

### MCU Prep by screen release

Movie and Disney+ series companions are organized by phase and screen release date. Browse oldest
first, reverse to newest first, or search by character and title. Guides associated with several
releases appear once at their earliest release, while every associated title stays searchable.
Scheduled and year-only dates are labeled, and general guides remain visible. If release metadata
cannot load, guides remain searchable and release sorting offers a focused Retry.

### New MCU Prep reading guides

- **Spider-Man: Brand New Day:** Coming Home, the first Brand New Day volume and Back to Basics,
  with nineteen resolved originals. Venom Super Special (1995) #1 remains a documented metadata
  gap. Bonus-story selections open their whole original comics.
- **She-Hulk: Attorney at Law:** The Savage She-Hulk origin, Single Green Female and Law and
  Disorder, with thirteen originals in three groups. Edition and creator-credit qualifications
  remain explicit; the guide does not promise direct adaptation or availability.
- **Ms. Marvel:** No Normal, Generation Why and Destined, with eighteen original comics.
  The selected Kamala material in Point One opens the whole anthology, sharing original-level
  progress with First Steps. Both broader Ms. Marvel guides remain available.
- **Captain America: Brave New World:** Red Hulk, Hydra Ascendant and Not My Captain America,
  with nineteen originals in the selected order. Wolverine (2003) #50 opens the full original
  for its selected Puny Little Man backup. Collection contents are established without claiming
  independently verified physical table-of-contents order or direct screen adaptation.
- **Guardians of the Galaxy:** A formation-focused Annihilation: Conquest selection, Legacy,
  Rocket Raccoon: A Chasing Tale and Al Ewing's Then It's Us, with twenty-eight originals.
  Preview the four groups before importing; shared originals retain their existing progress.
- **Agatha All Along:** Agatha Harkness's first appearance and Steve Orlando's The Last Door,
  with seven whole originals ready to import. The five selected House of Harkness Infinity Comic
  chapters remain explicitly missing provider details, without substitutes or placeholders.

Guide imports preserve existing lists, shared issue-level progress, notes, availability overrides,
deferrals and separate completion history. Previously imported descriptions are retained.
The unresolved Brand New Day and Agatha metadata bundles remain tracked separately in
[#707](https://github.com/raymond-nassar/recap-page/issues/707) and
[#728](https://github.com/raymond-nassar/recap-page/issues/728).

### Release and authoring maintenance

Android release workflows derive normal inputs from reviewed reservations and verified packets.
Signing and publishing still require separate human approvals and exact-artifact checks.
Testing publication checks supported destination state within the approved operation; optional
native CI uses a single mode selector. Concurrent or pending Play Console work remains a stop.
The publishing guide clarifies the restricted workload-identity claims used by Google.

Android qualification installs a checksum-verified pinned emulator and separates workflow-owned
tooling from the requested application source. Windows publishing retrieves full history for its
separate tooling checkout. The release upgrade check now requires the current schema 4 while
retaining its historical baseline, stale-tab refusal and exact saved-data preservation checks.

Reading-list authoring gains reusable Markdown preparation, early publication checks and shared
validation, without changing existing saved progress. No browser runtime dependency is added.

## 3.2.0

### More reading choices and quieter next steps

- Build personal Reading Lists from selected issue, series and creator search results.
- Choose reading alternatives from separately named cards, including the 69-issue Secret Wars
  fast track and a separately saved Doomsday companion.
- Explore owner-selected MCU Prep guides for Fantastic Four: First Steps, Eternals,
  Deadpool & Wolverine, Daredevil, Moon Knight, Thunderbolts* and Shang-Chi.
- Finish and reopen Reading Lists without deleting them, keep optional thumbs private,
  and find verified related next reads.
- Open quiet What's new highlights on Home to see included improvements and new Reading Lists.
- Keep Read and Done, next together, with secondary choices disclosed and simpler phone navigation.

Saved reading data and reader JSON backups from version 3.1.0 remain compatible; the reader format
stays at schema 3 with no new reader migration. Export a backup before upgrading, and keep the
same browser profile and fixed local address.

Completion and enjoyment are stored separately and are not included in a reader JSON backup.
Export both the reading-data backup and the completion-history backup when preserving or moving
them. Reader restore and Undo do not replace history; exact matching list identities can expose
retained records. New or duplicated identities do not inherit completion. Replacing history requires
confirmation and has no automatic Undo. Older builds cannot display or export this separate history,
while existing reader-data compatibility is unchanged.

Home highlight viewing is a separate local preference, not reading progress or a backup field.
Older builds ignore it. Platform installation storage remains separate; no data moves automatically
between Windows, Android or browser profiles.

This record prepares a candidate for review, not a published release or new Windows or Google Play
package. Phone-browser, physical Android, private-report receipt and explicit owner product/privacy
acceptance remain unverified in [#709](https://github.com/raymond-nassar/recap-page/issues/709).
Exact-artifact qualification and each platform publication approval remain separate.

### Build personal Reading Lists from comic searches

Issue, series, and creator searches now show selectable comics instead of immediately adding them
to the active list. A single matching creator or series opens its comics directly. Filter the results,
select individual comics or every loaded match, and combine selections across all three searches.

Create a named Reading List by default, or deliberately choose an existing list. Saving happens only
when you choose the final action. Cancelled or interrupted searches keep clearly marked partial
results to choose from. A failed save keeps your selection available to retry.

Existing saved lists, progress, notes, availability checks, and deferrals are unchanged. The saved-data
and backup formats stay compatible; paste import and manual entry keep their existing behavior.

Search screens keep the save action prominent and move optional guidance and repeated issue details
to hover and keyboard-focus tooltips. Success, errors and incomplete-result warnings remain visible.

### Put reading actions first and disclose secondary choices

All versions replace **Inspect issue** with **About this comic**. Comic details put Read
near the title and keep story summaries spoiler-protected. Reader-link troubleshooting starts
closed and contains the comic's Unlimited status, while an active temporary-link warning stays
visible. Reading keeps Read and **Done, next** together, moves infrequent comic actions into
**More comic actions**, and offers
**Browse Reading Lists** when a list is complete.

Add leads with search and series, keeps other methods available on request, and offers manual
entry when a search finds nothing. Modern Timeline keeps its optional Setup guide with a shorter
introduction and expandable historical context. Settings put backup and restore before optional
exports and advanced metadata configuration. Phone layouts keep large targets and wrapping
controls. Availability distinctions, reader-link validation, spoiler consent, recovery safeguards
and saved-data formats are unchanged.

### Simplify Home and the Android phone header

On phone-sized Android screens, the app name and full icon appear only in the top bar.
Home keeps its tagline without repeating the large logo. The menu button is icon-only,
and the stray selected-page stripe is gone. The menu keeps its screen-reader name and
48px minimum touch target. Desktop branding and saved reading data are unchanged.

All versions keep Home focused on Browse and Add. Setup guidance stays on the existing
Modern Timeline and other browse pages. The short fan-project and copyright footer opens
About for the full disclaimers and existing source credits. Its copyright year still updates
automatically. Reading List previews and saved data are unchanged.

### Show the Android app and current features on the project home

The project home now introduces Android development with the supplied Recap Page artwork and
cover-free phone-layout previews. It highlights shared discovery, deferral, notes and export
features, keeps desktop setup and help available, and distinguishes current development from the
earlier beta. The previews use fictional progress and are not native-device screenshots or a
Google Play release announcement. The apps and saved reading data are unchanged.

### Prepare verified Android App Bundle candidates

Adds a manual build-and-validation path with protected upload-key signing and same-bundle native
checks. The required human reviewer may approve their own dispatch; approval is never automatic.
Secret-free rehearsal stays separate. Signing custody, exact version reservations and later Play
approval remain required; no saved reading data or backup format changes.

### Add the Fantastic Four: First Steps MCU Prep companion

Added MCU Prep: The Fantastic Four: First Steps, an owner-selected guide with 28 original comics
across the first six Fantastic Four issues, the Galactus Trilogy, Imaginauts, Jonathan Hickman's
first volume and Silver Surfer: New Dawn. The New Dawn selection opens the whole Point One
anthology for its Silver Surfer material, with that qualification shown in the guide's collection
label. Film-source connections and sparse creator information are qualified rather than invented.
Existing saved reading progress, personal notes, collection labels and completed-list enjoyment
records are preserved.

This is a data-only guide. It changes no reader-state schema, persistence/recovery behavior,
storage key, five-state availability model, separate synchronous reader launch or production
origin. It uses the existing schema 3 rather than introducing a migration. The Point One original
remains one globally shared issue: no per-story IDs, separate progress or global user-note rewrite.
Collection qualifications belong to this guide, and importing it preserves existing lists' labels.

Reader backups retain the guide's ordered originals, list-owned labels, shared reading timestamps,
notes and overrides. Completion and enjoyment remain in their existing separate store; the reader
backup does not include them, so their separate history backup is required for portability.
Import and reload preserve the existing history record.

An older build without this catalog card still needs a compatible reader-state schema to open a
saved or imported guide. This feature does not claim that a build predating schema 3 support can
restore newer saved data, introduce a downgrade path or qualify the completion feature's separate
phone, private-report or privacy acceptance.

### Add the owner-selected Eternals MCU Prep list

MCU Prep now includes Eternals through Home and Browse. Its 24 original comics preserve the
three requested collection groups: Jack Kirby's first volume, Neil Gaiman and John Romita Jr.'s
miniseries, and Kieron Gillen and Esad Ribic's Only Death Is Eternal. Preview, import and Reading
List keep that order. The Kirby and Gillen picks stop at their first-volume boundaries; existing
guides and saved reading data are unchanged.

The saved-data and backup formats are unchanged, so no new migration or feature-specific backup
step is required. Builds already compatible with the current saved-data format retain that
compatibility; the new curated selection appears in builds that include its catalog data.

### Add the owner-selected Deadpool & Wolverine companion

MCU Prep now includes a five-part Deadpool & Wolverine Reading List with 43 original comics,
from Weapon X through early Deadpool stories. The Dead Presidents creator credit is corrected
with the owner's approval, and the selected Classic volume stays separate from Suicide Kings.
Preview and import retain the verified collection order. Existing progress, notes, availability
choices, reader launch, and saved-data formats are unchanged.

### Add the owner-selected Daredevil companion

MCU Prep now includes MCU Prep: Daredevil: Born Again, with 37 original comics in six collection
groups. The owner's five selections are preserved, including both Bendis's Out and Brubaker's
first volume at the third position. Born Again contains the seven-issue story arc, and the two
Zdarsky collections use the correct 2019 series. Existing guides, saved progress, notes and reader
behavior are unchanged.

This introduces no schema change, migration or special backup step. Existing supported backups,
older-build compatibility rules, saved lists, global progress, notes and availability overrides
are unchanged. Older builds may lack the new bundled card; importing it uses the existing list
format. The separately published retirement removes only new discovery of the duplicated
Spider-Man guide; retained data, previously imported lists and supported backups remain intact.

### Add the owner's Moon Knight MCU Prep selection

MCU Prep includes the owner's three first-volume Moon Knight selections: Warren Ellis's
From the Dead, Jeff Lemire's Lunatic, and Jed MacKay's The Midnight Mission. The Reading List
keeps their 17 original comics in selection order, with a heading for each collection.

The complete Moon Knight guide remains available separately. Importing the shortlist keeps
existing read progress, notes and Unlimited overrides for shared comics. Saved-data formats and
reader launching are unchanged. Existing backups remain compatible, with no migration or
additional backup step required by this catalog addition.

### Add MCU Prep: Thunderbolts*

Adds the owner's five-selection companion to MCU Prep on Home and Browse, with 34 original
comics from four collections and one Taskmaster spotlight issue. The Winter Soldier selection
uses the approved Ultimate Collection, and Jim Zub's selection uses There Is No High Road.
Thunderbolts (1997) #-1 remains an explicit source gap with separate follow-up work rather than
being replaced or given a made-up identity. Saved reading progress, availability distinctions and
reader launch behaviour are unchanged.

The standalone spotlight is visibly separate from the four collected editions in Preview and the
Reading List, without being counted as another book. Taskmaster is one miniseries opener, not a
standalone one-shot. The missing original remains tracked in
[#687](https://github.com/raymond-nassar/recap-page/issues/687), not treated as an availability judgment.

### Add the Shang-Chi MCU Prep companion

MCU Prep now includes Shang-Chi and the Legend of the Ten Rings, with 37 original comics in the
owner's seven selected blocks: six collected editions and a standalone one-shot.
The Shang-Chi-story-only anthology selection retains its whole-issue progress limit.
Existing saved reading data and availability distinctions are unchanged.

Saved-data format and existing backups are unchanged. No migration or backup step is required
for this content addition. Older builds retain the same saved-data format, but an older catalog
does not acquire the new companion automatically.

### Choose separately named reading alternatives and the Secret Wars fast track

Reading alternatives now appear as separately named cards, each with its own Preview, Add and
Open action. This covers the Hickman saga, New Ultimate Universe, House of M, Civil War,
Secret Invasion, and Silver Age to Claremont families. You no longer need to find an alternative
inside another list's preview.

Secret Wars Fast Track Trade Reading Order now follows the selected 69-issue sequence across
ten trade-based sections. Its Ultimate detour sits between Time Runs Out volumes 2 and 3,
New Avengers includes only #1-3, and the final Secret Wars section includes #0-9. Complete
Hickman Saga to Secret Wars retains the complete 219-issue order.

MCU Prep also offers Avengers: Doomsday & Avengers: Secret Wars. It contains the same short
reading order but saves as its own named list. Reading an issue marks that original issue read
in either saved list. Reading Paths still recognize a saved alternate version, and the timeline
keeps the story's existing position while identifying the chosen list.

Closing an unchanged Preview preserves its source links and keyboard focus. Stale background
work is cancelled after navigation or a newer Preview, without suppressing distinct real library
updates.

Existing saved names, issue vectors, section maps, metadata, notes, availability overrides and
read progress remain exact, including the legacy 89-issue fast track. Existing export/import
backups remain valid; retired No Way Home saved/imported copies stay supported without
restoring discovery. There is no saved-data migration or storage-origin change, and all five
availability states remain distinct.

### Show quiet release highlights on Home

A quiet What's new entry on Home shows included improvements and newly added Reading Lists
when requested. Release preparation fills it automatically from existing release information.
Opening clears New on this device without changing reading progress.

Reading schema stays 3 and JSON backups keep their existing shape. The separate viewing
preference is not exported or erased/restored with reading data; genuine app-storage deletion
resets it. Older builds ignore this preference and retain the same reading-data format.
No migration, conversion or additional backup step is required. Missing locks or storage faults
show a local warning that New may return.

### Keep completed Reading Lists and private enjoyment

Finish a Reading List without deleting it: use Mark as Completed, then reopen it whenever you
want. Browse All completed or Enjoyed in your Library and keep optional thumbs private on your
device. The wrap-up suggests verified related next reads and offers account-free Microsoft Forms
reporting for missing comics, wrong order or incorrect links. Finishing never marks unread comics
as read or removes notes, deferrals or your custom order. Completion and enjoyment have their own
backup alongside your existing reading-data backup.

The reader remains on schema 3 with unchanged reader-backup fields and no new reader migration.
Stable supported identities retain reader bytes during completion, rating and reopening; older
unstable identities may undergo the existing verified canonical normalization before history
is attached.

Completion history is separate and is not included in a reader JSON backup. Export both backup
types when preserving or moving completion/enjoyment. Reader restore and Undo do not replace
history; exact matching restored identities can expose retained records. Duplicated/new identities
do not inherit another list's completion. History replacement requires confirmation and has no
automatic Undo. Older builds cannot display or export this separate history; reader compatibility
is unchanged for builds that already support the existing schema.

### Keep the original No Way Home guide and preserve older imports

Withdraw the newer Spider-Man: No Way Home (Owner selections) guide from new discovery and catalog
import. The original Spider-Man: No Way Home guide remains available unchanged. Previously imported
copies of the withdrawn guide remain readable, with reading progress, notes, availability choices,
active-list selection and backups preserved.

There is no saved-data schema change, migration or runtime change. Current and older builds can
still read these imported lists and backups; a pre-withdrawal build may continue to offer the newer
discovery choice until updated. No reset, re-import, special backup step or manual migration is
required. Order-only Markdown export of a catalogless saved copy uses the existing unavailable
attribution fallback; this does not affect reading or full backups.

### Keep shared bookkeeping in final version releases

Final version release PRs now own changelog updates, coordinated application version bumps,
release summaries and optional project-wide prose or count rollups. Feature PRs keep their complete
proposed release notes and saved-data compatibility records in their descriptions and linked
Issues, without a new shared pending-notes file. Release PRs verify merged feature records,
combine them with existing Unreleased notes without omissions or duplicates, preserve released
history, and write the final version record once.

No saved data, backup format, schema, storage origin, migration or application behavior changed.
Older builds and backups are unaffected by this policy-only change.

### Update development-only lint tooling

Update ESLint to 10.11.0 and the locked development-only brace-expansion package from 5.0.9 to
5.0.12. Neither package reaches the browser. Runtime dependencies remain zero; app behavior,
saved reading data and backups are unchanged.

## 3.1.0

### More reading choices, clearer next steps

- Start from clearer Home actions and find more credited character, creator and event guides.
- Keep unresolved source positions visible instead of replacing them with different comics.
- Use more readable Android cards, notes and controls, with Character spotlight filters in a
  compact sheet and the next reading action closer to hand.
- Open an exact recorded issue page when no reader ID is available, without repeating a lookup
  known to fail. Android also retains browser escape after a Marvel Unlimited app handoff.
- Identify packaged copies by their platform build and source, with separate platform release
  controls and clearer Android privacy and backup information.

Saved reading data and JSON backups from version 3.0.1 remain compatible with 3.1.0; the saved-data
format stays at schema 3. Export a backup before upgrading and keep using version 3 or later.
Windows keeps the same browser profile and fixed local address. An official Android installation
has separate storage from the prototype and needs deliberate backup/restore, not automatic transfer.

This version record prepares the release; it does not claim that a new Windows or Google Play
package is published. Android signing, final-artifact and physical-device acceptance, and public
distribution approvals remain separate. Known enlarged-text overflow on About is tracked in
[#663](https://github.com/raymond-nassar/recap-page/issues/663), not claimed fixed by this release.

### Require native download completion in browser proofs

Browser scenarios that export files now require observed native completion before successful
context teardown. Canceled, missing, incomplete or invalid download evidence fails explicitly,
without hiding an earlier scenario or cleanup failure. A fixed nonqualifying comparison can
test this lifecycle change; it does not claim the Windows browser failure is fixed.
Real exports, app behaviour and saved reading progress are unchanged.

### Retain browser-check evidence when automation disconnects

The browser check now reports progress before creating each isolated context and retains
completed results and the primary failure if cleanup also fails. Diagnostics include only
allowlisted browser, driver and process facts; an unavailable exit cause stays unknown.
A manual Windows browser-only diagnostic runs without packaging, uploads no artifacts and
cannot qualify a release. App behaviour and saved reading progress are unchanged.

### Let the Android comic launcher initialize

Fixed the Android comic launcher failing to initialize because its required issue-page
helper was blocked. Other app modules remain blocked in the popup. Saved reading progress
is unchanged.

### Balance the Android Home heading

The Home logo and short tagline now sit in the middle of the available content area on
compact Android screens. Text sizes, reading content, navigation, desktop layout and saved
progress are unchanged.

### Keep decorative catalog tiles out of screen-reader content

Catalog cover placeholders no longer repeat their initials and title in the accessibility
tree. Guide headings, position markers, descriptions, credits and actions remain available.
Visual tiles, keyboard navigation, cover settings and saved reading progress are unchanged.

### Keep mobile Character spotlights focused on guides

On compact Android screens, one Filters and sort button replaces the three exposed choice
rows while search stays visible. Its summary shows the current selections, and the original
controls open in a bottom sheet with immediate updates. Closing the sheet keeps selections.
Desktop controls, reading-guide content and saved progress are unchanged.

### Follow Iron Fist from Marvel Premiere to his later solo stories

Adds a credited 414-position Iron Fist Reading List with 376 exact issue links and 38
visible questions about original issue identities. Sixteen later references to earlier
comics remain in the source record without duplicating checklist entries. The Namor
continuation and a Heroes for Hire story in Marvel Fanfare carry visible scope notes.
One exact issue remains on the list even though optional provider details were refused.
Existing Reading Lists and saved progress are unchanged.

### Follow Namor through Golden Age and modern stories

Adds a credited Namor Reading List spanning the Golden Age, Atlantis, the Invaders,
the Defenders and later stories. It preserves 700 distinct source positions: 692
verified original comics and eight visible metadata gaps. Five repeated source
appearances point back to earlier positions instead of duplicating checklist rows.
Existing Reading Lists and saved progress are unchanged.
### Follow the X-Men: Onslaught event

Adds a credited, 74-position Reading List following the Road to Onslaught and Complete Epic
route. Seventy-two original comics have exact issue links; two unresolved references retain
visible placeholders and their source positions. Optional Prelude excerpts do not duplicate
whole issues, and the existing Operation: Zero Tolerance list and saved progress are unchanged.

### Follow the Age of Apocalypse and Apocalypse's wider history

Adds a credited 262-entry Reading List following Comic Book Herald's modern Age of Apocalypse
route, Apocalypse history, later stories and a separate older-edition companion. The checklist
links 246 exact issues and keeps 16 unresolved original-identity questions visible rather than
guessing replacements or claiming those comics are unavailable. Thirteen backward references
remain in the source record without duplicating checklist entries. Existing event lists and saved
reading progress are unchanged.

### Clarify the first steps through Home

New readers can open Browse or Add comics directly from Home, and the optional recommendation
stays readable at narrow widths. An empty saved list no longer offers a review with no issues,
and Home now shows its current location in Navigation. Saved progress is unchanged.

### Bring the next reading action into view on phones

On compact Android screens, the next issue's artwork sits beside its title and credits
instead of above them. Tighter spacing brings the Read action into view sooner without
shrinking text or hiding issue details. Enlarged text can still scroll. Desktop layout,
reading actions and saved progress are unchanged.

### Give mobile catalog descriptions room to read

On compact Android screens, catalog descriptions, issue counts and source credits now use
the card's full inner width below its artwork and title. Timeline cards lose a redundant
indent while keeping the year markers and chronological structure. Text size, complete
descriptions in Preview, actions, desktop layout and saved reading progress are unchanged.

### Follow Shang-Chi from Master of Kung Fu to the Ten Rings

Adds a credited 298-entry Shang-Chi Reading List spanning his original martial-arts
comics, team appearances and later solo stories. It keeps four repeated source references
from duplicating issues and leaves eight unresolved originals visible instead of
substituting other editions. A corrected Iron Fist collection follows #6-7 and #73-77,
while preserving the source's different printed range in the guide evidence. Existing
Reading Lists and saved progress are unchanged.

### Follow Greg Pak's Hulk from Planet Hulk to Amadeus Cho

Adds a separate, credited 107-issue creator Reading List following Comic Book Herald's directed
route through Planet Hulk, World War Hulk, Skaar, Incredible Hulks and Totally Awesome Hulk.
The five later references back to World War Hulk do not duplicate chapters in the checklist.
The opening Amazing Fantasy issue is included for its Amadeus Cho story. The existing 15-issue
Planet Hulk event and saved reading progress remain unchanged.

### Match the mobile Marvel Ages action to other touch targets

The Android action to browse all Modern Age Reading Lists now has the same 48px minimum
height as other main touch controls. Its label, destination, text size and padding are
unchanged, as are the desktop layout and saved reading progress.

### Keep enlarged mobile category labels whole

On narrow Android screens, Home and Browse category cards give their text the full card width
below the icons. Labels use mixed case and restrained spacing so enlarged ordinary words stay
whole, while phrases can wrap at spaces. Wording, destinations, text sizes, desktop styling
and saved reading progress are unchanged.

### Keep long mobile issue notes fully readable

Android issue notes now wrap long references and URLs within their card instead of clipping
the text. Ordinary words still wrap at spaces, without shrinking the type or shortening notes.
Desktop styling, saved notes, reading progress and backup contents are unchanged.

### Keep mobile series actions readable

On narrow Android screens, series search actions now sit below the title rather than squeezing
ordinary label words onto separate lines. Long series names keep the available row width, and
enlarged text can wrap between words. Desktop layout, saved progress and the Settings-only cover
choice are unchanged.

### Follow Ultimate Spider-Man across four distinct eras

Adds a credited, source-ordered Ultimate Spider-Man Reading List covering Peter Parker and Miles
Morales in the original Ultimate universe, Miles after Secret Wars and the separate new Ultimate
universe. It keeps 352 selected positions, including optional numbered tie-ins and the qualified
2025 free-comic and 2026 finale stories. The finale follows Endgame as the guide directs. One
original 2002 special remains visible as a metadata gap rather than being replaced with a
different comic. Existing Reading Lists and saved progress are unchanged.

### Move cover art controls into Settings

The cover art choice now lives only under Personalization in Backup & settings, rather than
also appearing in the Home and reading headers. The existing preference and saved progress
are unchanged.

### Follow both Novas through their reading guide

Adds a credited Nova Reading List for Richard Rider and Sam Alexander. It preserves 369
verified comics in the source's order and keeps two published 1994 originals visible
as metadata gaps. Repeated appearances are listed once; two nonexistent 1994 issues
and a cancelled Guardians issue are not presented as unreadable comics. Existing
Reading Lists and saved progress are unchanged.

### Prepare separate official and prototype Android identities

Android source configuration now gives the future official app a separate identity and label
while preserving the prototype's debug identity and label. Signing enrollment and deliberate
backup/restore migration remain pending. No new Android version, release-code reservation,
APK/AAB, signing key or distribution is created by this preparation. Existing installations,
runtime behavior and saved data are unchanged.

### Preserve exact issue-page links when a reader ID is missing

The New Ultimate Universe: Collected Editions now opens the matching, already recorded Marvel
issue page for its 29 owner-confirmed comics without repeating a metadata lookup known to fail.
The Android launcher uses the same safe page route. Known reader links still open directly, and
unknown comics still get a lookup. No issue identity, list, saved progress, availability choice
or direct reader ID was changed.

### Generate original Play asset previews without reader data

Maintainer tooling now draws the original icon and feature artwork and captures two cover-free
Android layouts with wholly fictional lists and progress. Output includes source and image hashes
and explicitly identifies desktop Edge rendering, not native Android or approved Store screenshots.
No account, signing, upload or publication decision is made, and app behavior and saved data are
unchanged. See [the preview guide](docs/GOOGLE_PLAY_ASSETS.md).

### Follow Marvel Zombies across five separate story sections

A credited Marvel Zombies Reading List now follows 94 distinct original comics in
Comic Book Herald's selected order, including Deadpool's separate universe, Battleworld,
Resurrection and out-of-continuity additions. Three late issues remain visible as
metadata gaps rather than being silently omitted or assigned guessed links. Unnumbered
collection pointers are not expanded into unsupported issue runs. Existing reading
progress is unchanged.

### Clarify Android privacy and backup boundaries

Android's About screen now explains private app storage, data loss on uninstall and the contents
given to a selected export provider, with a link to the public privacy policy. The policy
distinguishes desktop storage, local name searches and retained recovery copies from Android
behavior without promising deletion by external services or document providers. Saved data,
import/export behavior and desktop launching are unchanged.

### Add the original Infinity trilogy reading guide

A credited Infinity Gauntlet, Infinity War, and Infinity Crusade guide now follows 191 distinct
comics from the Silver Surfer and Thanos Quest preludes through selected aftermath and alternate
continuations. It keeps the guide's issue-by-issue event interleaving, does not ask readers to
repeat 30 overlapping references, and shows 17 unavailable metadata matches as explicit gaps
instead of substituting other editions. Eleven identified comics keep their exact issue links
while their provider details and covers are unavailable. The multi-era storyline remains discoverable
across eras without being assigned a false start year. Existing saved reading progress is unchanged.

### Follow Kamala Khan through Ms. Marvel and the Champions

A credited Ms. Marvel (Kamala Khan) Reading List follows 192 original comics across her solo
series, Avengers and Champions stories, crossovers, and later additions. Its 187 resolved
comics appear in the source's reading sequence; five print-original identities remain
visible as metadata gaps instead of being assigned to uncertain editions. Existing saved
reading progress is unchanged.

### Identify builds without coupling platform releases

Packaged About screens now identify the platform build and source revision separately from the
shared product version. Android development APKs no longer masquerade as the last public beta.
A source-bound, append-only Android code ledger and exact-artifact records distinguish a rebuild
from promotion. Windows Store submission now requires an explicit protected Windows dispatch;
publishing an Android or GitHub release does not start it. No release, signing identity, reader
behavior or saved data changes as part of this groundwork.

### Add the Clint Barton and Kate Bishop Hawkeye reading guide

A credited Hawkeye guide follows both characters through 663 entries in the source's selected
order. One original comic remains an explicit metadata gap, while six exact issues with unavailable
optional details remain in the list rather than disappearing. Existing saved progress is unchanged.
### Follow Silk from her origin through solo adventures and team-ups

Adds a Silk / Cindy Moon Reading List credited and linked to Comic Book Herald. It keeps
the guide's 74 selected positions in source order, including the two distinct 2015 Silk runs,
the Spider-Women team-up and the Spider-Man story in the 2020 free comic. Seven original
digital Spider(fly) Effect chapters remain visible as gaps rather than being replaced with
print editions. Existing Reading Lists and saved progress are unchanged.

### Follow the Thunderbolts through their changing teams

Adds a Thunderbolts Reading List credited and linked to Comic Book Herald. It preserves the
guide's 258 selected positions from the original team through King in Black, including annuals,
specials, title changes and the original #0. The unresolved original #-1 remains visible as a gap
rather than being replaced by a reprint. Existing Reading Lists and saved progress are unchanged.

### Add the Nebula reading guide

A credited Nebula guide now follows 69 original comics from her early Avengers appearances
through later cosmic and Guardians-era stories. An owner-excluded annual remains documented in
the source record but does not appear as an unreadable comic. Existing reading progress is unchanged.

### Add the Hope Summers reading guide

A Hope Summers reading guide now appears in the catalog with 261 entries in the source's order,
including six clearly marked metadata gaps that remain tracked for later resolution. Saved reading
progress is unchanged.

### Add the X-23 reading guide

A complete X-23 and Laura Kinney reading guide now follows the selected
original comics from her early stories through the latest X-Force additions.
The guide keeps one-shot stories, the ongoing series, and decimal-numbered
issues distinct. Existing saved reading progress is unchanged.

### Open Android reader links in Marvel Unlimited

The Android prototype resolves an issue's app identifier when **Read** is pressed and attempts
to open it in Marvel Unlimited. The launcher remains available with a browser-specific escape,
including when the app opens but cannot load the comic. Missing identifiers, lookup failures
and missing apps are reported explicitly. No manual issue mapping or new saved-data field is
needed; desktop launching and reading progress are unchanged.

This adds an anonymous direct request to Marvel's undocumented Bifrost service. The independently
authored integration credits its discovery source in [the Android guide](docs/ANDROID.md).
Service availability and correct rendering inside Marvel's app are not guaranteed.

### Add the Shadow King reading guide

A complete Shadow King reading guide now appears in the catalog with the approved source order,
the Muir Island interleave, and the restored Nightcrawler selection. Saved reading progress is
unchanged.

### Correct the Agatha Harkness Reading List

The existing Agatha Harkness guide now includes the source's two earliest Fantastic Four issues,
the original Scarlet Witch miniseries, its optional numbered Nova recommendation, and the latest
Midnight Suns and Scarlet Witch Annual additions. The later Scarlet Witch series remains in its
proper place, and the guide keeps its existing identity and catalog position. Previously saved
issue progress stays attached to the same issue IDs; saved copies of the older list are not
silently rewritten.

### Make the Android phone interface easier to use

The recommended-start card now gives its text the full width and puts its button underneath.
Reading List management moves into a **List options** bottom sheet, breadcrumbs become a single
parent link on narrow screens, and filters use one horizontally scrollable row. Touch navigation
no longer leaves focus rectangles around page titles; keyboard focus remains visible.
These changes are confined to the Android prototype. Desktop behavior and saved reading data
are unchanged.

### Added an optional Android prototype

An isolated Android project bundles the shared app with larger text and touch targets, native
file pickers, and browser handoff for reader links. The desktop installation, reading features,
saved-data format and Windows release process stay the same. Download completion now waits for
the platform's result so a cancelled Android export cannot count as a saved recovery copy.
This is a sideloading prototype, not a store release; real-device acceptance remains pending.
An opt-in Linux CI emulator job checks native integration with synthetic data before phone testing.
See [the Android guide](docs/ANDROID.md).

### Separate incomplete Store verification from Store failure

After an acknowledged commit, maintainer reports now keep the last valid Store status and distinguish
local verification blockers from confirmed Store processing failures. Package and approved-notes
proofs are reported independently of preserved settings. Missing or mismatched required proof still
stops the workflow without retry; no omitted setting is treated as equivalent to false.
Nothing changes in the app, its version, public downloads or saved reading progress.

### Resume a verified Store update with one commit

A separate protected maintainer workflow can finish an already uploaded update without creating,
uploading or editing another draft. Fresh checks bind the current remote archive and qualified
bundle to approved notes and current settings before a single commit request. Readback comparison
now tolerates only the observed omission of platform metadata on the old bundle marked for deletion.
This change has not committed a Store submission and does not change the app version, downloads
or saved reading progress.

### Diagnose stopped Store updates without changing them

A protected, reusable read-only report identifies individual validation failures and changed
metadata fields without exposing private values. It binds current observations to an immutable
public release and approved notes, and can check the uploaded bundle without rebuilding or
resubmitting it. Missing historical evidence remains explicitly unverified. Nothing in the app
or saved reading progress changes.

## 3.0.1

### Keep overlapping Windows launches reliable

The packaged Windows launcher uses a native helper instead of starting PowerShell to verify its
local server. Hosted ARM64 evidence showed PowerShell reaching the verification deadline before
its first observable operation. The helper preserves the exact listener, process and server-command
checks, the same address and existing deadlines. Your saved progress and the schema introduced
in 3.0.0 are unchanged.

### Confirm automated Store submission progress

Store updates now check preserved settings without rejecting documented server-only normalization,
commit once, and observe ingestion with explicit pending, certification and failure outcomes.
A protected catch-up option uses the corrected publisher with an already published application's
immutable source, without replacing its tag or download. Default manual rehearsal remains read-only.
The release process does not change saved reading progress.

### Recover Store publication without replacing a draft

Store submission creation accepts the observed HTTP 201 success as well as HTTP 200.
A protected, read-only inspection reports the existing draft and published baseline without
exposing credentials, upload links or listing content. A separate protected recovery resumes only
the identified 3.0.0 draft, preserving its other content and checking the rebuilt package before submission.

## 3.0.0

### Read at your own pace

- Defer unread comics in one Reading List, then review or resume them without changing shared read history.
- Share a clean reading order without notes, history or personal availability choices.
- Preview personal checklist exports and choose checkboxes, bullets and optional details.
- Explore new Comic Book Herald character and creator guides, with source credits kept visible.
- Get shorter synopsis confirmations that retain the important source and privacy details.

Export a JSON backup before upgrading. Your saved progress carries forward and older backups remain
readable, but older application versions cannot safely edit the new schema 3 choices. Keep using
version 3 or later after upgrading, in the same browser profile at the unchanged address.

### Keep Store update notes current

The Store release workflow now validates version-bound English release notes before creating a
submission and checks their exact read-back before committing it. Other listing content is preserved.

### Follow Doctor Octopus through his Superior identities

Adds a Doctor Octopus / Otto Octavius Reading List credited and linked to Comic Book Herald.
It preserves the guide's collection contents and standalone issues, keeps different Spider-Man
volumes distinct, and shows unresolved originals as gaps rather than removing them.
Repeated source mentions share one checklist entry. Existing Reading Lists and saved progress
are unchanged.

### Shorter synopsis prompts

Synopsis fetch confirmations now use two concise sentences, keeping the source, temporary
storage and request-allowance details. Single-issue prompts retain the spoiler warning without
the whole-list timing notice. Fetching behavior and saved reading progress are unchanged.

### Follow Emma Frost from the White Queen to Krakoa

Adds an Emma Frost Reading List credited and linked to Comic Book Herald. It follows the
guide's Emma Frost cuts, with collection contents where no cut is given, through the latest
additions. Explicit reading placements and distinct series volumes are preserved. Unresolved
originals remain visible as gaps, and nothing already saved changes.

### Follow Vision from his Avengers origins

Adds a Vision Reading List credited and linked to Comic Book Herald, through the guide's
latest Avengers Inc. additions. Repeated collections share one checklist entry, different
Vision series remain distinct, and unresolved originals stay visibly marked as gaps.
Existing Reading Lists and saved progress are unchanged.

### Export a plain reading list for other apps

Personal Markdown export now previews a readable checklist in saved reading order, including
read checkboxes by default. Descriptions, collected editions, official links and notes are optional;
notes stay out unless selected for that export. Checkboxes can be replaced with ordinary bullets.
Both personal export buttons offer these choices. The separate order-only export still produces
an unread order with available source credits. JSON backups, saved progress and importing are unchanged.

### Defer unread comics in one Reading List

Keep a comic unread while continuing past it in just one saved list. **Defer for later** and
**Resume in this list** preserve its position, availability and shared read history. Home,
Reading and Reading Paths count deferred unread comics separately, and **Nothing queued**
does not pretend the order is finished. **Review deferred** opens those comics directly.

Choices survive reload, independent copies, membership Undo and JSON backup restore. Marking
a comic read retains its list's choice for a later unread change; **Clear deferral** removes it
explicitly. Version 3.0.0 uses schema 3 so older builds refuse ordinary writes
instead of discarding these choices. Older backups remain readable, the storage key and address
are unchanged.

### Share an order without personal reading data

Adds **Export order only** to Reading and Backup & settings. It downloads a local Markdown order
with unread checkboxes, official links, section labels and available source credits, but no notes,
descriptions, reading history or availability overrides. The confirmation explains the exclusions.
Personal Markdown and lossless JSON backups remain separate, and saved reader data is unchanged.

### Follow Donny Cates across the Marvel Universe

Adds a creator-focused Reading List credited and linked to Comic Book Herald, with 88 comics
from Doctor Strange and Thanos Wins through Venom Island and Thor #1-5. The source's interleaved
issues and guest-written connections stay in order; linked event guides remain separate.
Existing Reading Lists and saved progress are unchanged.

### Follow Sam Wilson as Falcon and Captain America

Adds a Falcon / Sam Wilson / Captain America Reading List credited and linked to Comic Book
Herald, with 494 original comics through the guide's latest Symbol of Truth additions.
Repeated collection references appear once, and linked events are not expanded beyond the
issues the guide names. Twelve verified Sentinel of Liberty originals retain unknown optional
details rather than being replaced or omitted. Existing Reading Lists and saved progress are unchanged.

### Follow Bucky Barnes and the Winter Soldier

Adds a Bucky Barnes / Winter Soldier Reading List credited and linked to Comic Book Herald,
with 480 resolved comics from his Golden Age beginnings through the latest listed Thunderbolts
run. Four unresolved originals remain marked as gaps, and repeated source references do not
duplicate the checklist. Existing Reading Lists and saved progress are unchanged.

### Follow Spider-Man 2099 from his origins to Miguel O'Hara

Adds a Spider-Man 2099 Reading List credited and linked to Comic Book Herald, including the
original run, Exiles, the later Spider-Man 2099 runs and the guide's latest additions.
Unresolved original comics remain marked as gaps rather than being replaced or silently omitted.
Existing Reading Lists and saved progress are unchanged.

### Read selected Ultron stories

Adds a Best of Ultron Reading List credited and linked to Comic Book Herald, with all 91
selected comics in source order. It includes the original Rage of Ultron graphic novel and
clearly identifies Ultron Revolution as animated continuity. Unnumbered recommendations and
linked event guides are not expanded into invented issue runs. Saved progress is unchanged.

### Follow Miles Morales from the Ultimate Universe to Earth-616

Adds a Spider-Man: Miles Morales Reading List credited and linked to Comic Book Herald, with
385 resolved comics. The owner-approved Ultimate Prologue omission remains documented in the
source history without a replacement comic. Secret Empire #9-10 now include reviewed release
dates, 39/41 page counts, credits and Marvel cover URLs despite the provider's missing records.
Unverified reader IDs and availability dates stay empty. New imports use the corrected list;
existing saved Reading Lists, notes and progress are not automatically rewritten.

### Follow Spider-Gwen into her Ghost-Spider years

Adds a Spider-Gwen / Ghost-Spider Reading List credited and linked to Comic Book Herald,
with 127 comics in guide order, including its crossover issues and Latest Additions.
Repeated references appear once, and the unnumbered Gwenom vs Carnage collection is
documented without inventing an issue range. Existing Reading Lists and saved progress are unchanged.

### Give reading-list sources visible credit

Reading List cards now show a linked source website and snapshot date without requiring an
extra click. Preview keeps the full attribution and source section visible. The app footer
also links to Comic Book Herald, Comic Book Reading Orders, and the upstream reading-list
repository. Saved lists and reading progress are unchanged.

### Follow Mephisto across the Marvel Universe

Adds a Mephisto Reading List credited and linked to Comic Book Herald, with 551 resolved comics
in guide order. Five unresolved originals remain marked as gaps rather than being replaced or
silently omitted. Existing Reading Lists and saved progress are unchanged.

### Prepare a temporary package for an existing Store draft

Maintainers have a protected, manual handoff for the qualified 2.1.0 Store bundle
and its source-bound receipt, retained for one day. It preserves the normal
publisher's pending-draft safeguard and does not submit or publish an update.
The application and saved data are unchanged.

## 2.1.0

Saved data from version 2.0.0 remains fully compatible with 2.1.0, including progress,
Reading Lists, notes and availability choices. This release adds reading and navigation
options without changing the saved-data schema. Branded startup feedback applies to the
Store package only; the portable Windows ZIP keeps its existing command-window launcher.

### Prepare a portable release candidate without publishing

Maintainers can run the complete Windows proof with optional release checks and retain
only the portable ZIP and its source/version/checksum record. Store packages remain
temporary, and neither a GitHub release nor a Store submission is created by preparation.

### Show branded feedback while the Store app opens

The Windows Store launch uses a dark startup window with the large app icon and RECAP PAGE!
instead of opening a terminal. Closing that window hides it while startup continues; later
failures still show readable, dismissible details. The window closes when the local app is ready
and the browser command succeeds, without an artificial delay. Browser choice, saved reading
data, the local address and the detached background server are unchanged.

### Use a temporary reader link for the same comic

Issue Details can use a pasted Marvel Unlimited reader address for a saved comic in this tab,
with an explicit return to the original link. It works across lists without changing comic facts,
availability checks, progress, notes or backups. Reloading, closing the document or replacing saved
data clears it. A separate optional GitHub correction form offers manually reviewed report details;
nothing is submitted automatically, and a supplied link proves neither comic identity nor access.

### Review earlier comics and choose description hiding

An optional Review earlier issues picker starts just before the next unread comic in your
selected list's current order and opens existing Issue Details for deliberate synopsis review.
Ordinary Continue reading stays direct. A new description-hiding setting defaults on; turning
it off shows already-fetched text without extra disclosure controls. Changing it resets individual
reveal choices but keeps fetched text. Progress, notes and reading-data backups are unchanged.

### Choose when to reveal issue descriptions

With description hiding on (the default), fetched descriptions stay collapsed until you reveal that issue, with a Hide control to
close them again. Individual fetching explicitly offers to fetch and reveal; bulk fetching
does not reveal upcoming issues while hiding is on. Choices stay with the exact issue in this tab and reset on
reload or a metadata-source save. Saved lists, progress, notes and backups are unchanged.

### Keep Preview reading options visible on keyboard focus

Tabbing to a reading option in a short or enlarged Preview now scrolls its whole label and focus
outline into view. Reading choices, Add/Open, Close and saved reading data are unchanged.

### Keep hints readable and dismissible

Action and collapsed-sidebar hints stay visible while the pointer crosses onto them or a control
keeps focus. Escape hides the hint without moving focus, and hints wrap within the viewport.
Control names, shortcut settings and saved reading data are unchanged.

### Made navigation and search icons portable

Navigation and search controls now use local SVG drawings instead of Windows-only icon fonts.
Labels, actions, theme colours and saved reading data are unchanged.

### Retry issue details in place

Temporary issue-detail failures now offer Retry without leaving the comic. Retry stays busy
until the request finishes, and leaving the issue prevents late results from replacing the new
view. Missing service records and missing local-only issues do not offer repeated retries.
Saved lists, reading progress, notes, synopsis choices and reader launching are unchanged.

### Clarified the optional Setup recommendation

Home, Modern Timeline and its opening age now explain Setup as optional historical context for
new readers, not a prerequisite. Direct entry, preview details, list contents and saved progress
are unchanged.

### Waited for cross-tab timeline readiness in browser checks

The cross-tab timeline check now waits for the updated marker instead of assuming a fixed delay is
enough. It still rejects a missing update and preserves its focus, scroll, retained-card and request
checks. The Reading shortcut check also boots a fresh document at its seeded Reading route before
sending keys, rather than relying on a Home reload followed by hash-only navigation. App behavior
and saved reading data are unchanged.

### Undo the most recent issue removal

Removing an issue now offers **Undo remove** and **Dismiss**, with no countdown. Undo restores
the original position and collected-edition label without rolling back later progress or notes.
Only the most recent successful removal is kept, in memory for this tab. Invalid offers disappear
when the source order changes or saved data is replaced or cannot be identified safely; a refused
Undo keeps a retry only while its original context remains valid.

### Restored the local regression baseline

Reading List action icons are now explicitly decorative without changing their labels or behavior.
Maintainer checks accept Windows checklist line endings and reliably exercise Reading shortcuts,
saved Reading Path stops, availability round trips and reverse-Tab focus. Saved reading data is unchanged.

### Hid redundant series progress bars from assistive technology

Progress by series no longer exposes unnamed bars to assistive technology. The bars remain
visible, while the adjacent series names and tracked/read counts provide the same progress
information in This list and All lists. Reading calculations and saved progress are unchanged.

### Kept narrow Reading List rows and actions usable

Narrow Reading Lists give titles and metadata their own space, and expanded row actions now
push later content down instead of covering it or being cut off at the end of the list.
Keyboard dismissal, availability choices, reader launch and saved progress are unchanged.

### Matched issue action names to their visible labels

Reading List actions now keep their visible wording together in their accessible names, followed
by the issue title, so speech-input users can say the labels they see. The Unlimited status action
also names the next override choice, and desktop icon tooltips keep the action wording. Availability
states, list operations, layout and saved reading progress are unchanged.

### Made the D reading shortcut optional

Backup & settings now includes a switch to turn off D for marking an issue read. It stays enabled
unless you turn it off, and your choice is kept in this browser. Holding D no longer marks several
issues read; release it before pressing again. Done, next still works with the shortcut off, and
the shortcut hints reflect your choice. Reading progress and backup files are unchanged.

### Help empty Reading Lists get started

Empty Reading Lists now say that no issues have been added and offer Add comics for the saved
list, instead of claiming the order is finished. Home also distinguishes an empty list from one
that is fully read. Removing the last issue returns to the same empty state; completed nonempty
lists keep their completion message. Saved progress is unchanged.

### Open stories directly from Reading Paths

Each Reading Paths stop now opens its existing preview and reading options, or the saved list
whose progress it shows. Alternate saved versions are named explicitly. Preview keeps source
and metadata-gap disclosures beside the choice, and inspecting a story does not add it or mark
anything read. Returning restores the selected path and brings the original stop into view.

### Kept the selected issue visible after returning from details

Returning from issue details now brings the original Reading List control and its focus indicator
into view, including issues far down a long list. If that control is no longer present, the
existing fallback control is brought into view instead. The selected filter, expanded list,
and saved reading progress are unchanged.

### Show reading content sooner on narrow screens

In plain English: On narrow screens, the sidebar is now a compact header with a visible
Navigation button. Opening it reveals the same destinations and status messages in the page flow,
and view changes close it safely so reading content appears much earlier. Desktop still keeps the
expanded and compact rails, and your saved Reading Lists and progress are unchanged.

For maintainers: `sidebar.collapsed` remains desktop-only persistence, while narrow open and closed
state is ephemeral. Ctrl+\ still drives the same toggle entry point across both desktop and narrow
layouts.

### Settled the Punisher guide metadata gaps

In plain English: The bundled Punisher guide now opens 64 exact comics that previously appeared
as source notes. The other 94 source notes remain visible because the provider does not currently
identify those exact comics, and all existing reading progress, notes, and availability choices
keep their original identities.

The settlement accounts for all 181 requested occurrences: 64 exact comics, 94
provider-unavailable identities, and 23 repeated references. It publishes 544 exact entries and 94
placeholders while retaining the complete 857-position source ledger and its 74 non-issue
exclusions.

### Simplified the project home

The project website has shorter copy, fewer repeated links, and simpler navigation. Fresh,
narrower app screenshots put the reading content first and display at a readable size rather
than in small side-by-side cards. Help, documentation, feedback, and the important privacy and
setup guidance remain available. Nothing saved in the app is affected.

### Settled the Nick Fury and S.H.I.E.L.D. guide gaps

In plain English: The bundled Nick Fury guide now opens 62 exact comics that previously appeared
as source notes. The other 129 source notes remain visible because no current provider identity was
verified for them, without replacing them with a different comic or claiming they do not exist.
Existing reading progress, notes, and availability choices for those source notes are unchanged.

### Settled the Wolverine guide gaps

In plain English: The bundled Wolverine guide now opens 14 exact comics that previously appeared as
plain source notes. Twenty-five comics without an individual provider page remain visible as source
notes, and only the two named Marvel Infinite comics are omitted under the owner's reader policy.
Five later recommendations, including Weapon X-Traction, remain outside the frozen guide boundary.
Existing progress, notes, and availability choices stay connected to all 756 retained source notes,
including after deleting and importing the guide again.

For maintainers, all 1,328 frozen source occurrences remain accounted for as 451 exact rows, 71
repeated references, 50 explicit exclusions, and 756 provider-unavailable provenance rows. The
owner-reviewed 60-row settlement remains classified as 15 exact identities, 3 source-level repeats,
27 availability-only rows, 10 source-semantic rows, and 5 post-boundary rows. The retained
placeholder identity vector is unchanged from the previous bundled guide.

### Settled the Amazing Spider-Man complete guide gaps

In plain English: The complete Amazing Spider-Man guide now includes 90 exact comics that
previously appeared as broken placeholders. Seven source identities remain visible without made-up
links: six could not be found through the current provider, and the original 1989 Parallel Lives
edition could not be safely replaced by a later edition. Existing saved Reading Lists, progress,
notes, and availability choices are not rewritten.

For maintainers, all 103 former gap rows remain accounted for as 88 exact rows representing 90
atomic identities, three repeated references, five source-semantic exclusions, six
provider-unavailability rows, and one availability-only row. The seven retained placeholder keys
remain unchanged.

### Settled the Captain America modern guide

In plain English: The modern Captain America guide now opens the one comic that its source names
individually. The other 68 recommendations name collections, ranges, events, or reading contexts,
so they are preserved as source notes instead of being shown as broken comic links or replaced with
made-up representative issues. Existing saved Reading Lists and progress are not rewritten.

For maintainers: the recoverable 69-position boundary now records one exact issue and 68
source-semantic exclusions, with zero canonical repeats, unavailable exclusions, or open metadata
gaps.

### Settled the Magneto guide gaps

In plain English: The bundled Magneto guide now includes 56 exact comics that previously appeared
as broken placeholders. One repeated publication is now represented once instead of twice. Marvel
Treasury Edition #27 remains as a source-provenance placeholder because it is real but has no
verified current provider identity; it was not deleted, substituted, or mapped to another comic.
Existing saved Reading Lists and reading progress are not rewritten; newly imported copies receive
the settled 752-item order.

For maintainers, all 811 source positions remain accounted for as 751 exact rows, 48 repeated
references, one provider-ID-free provenance gap, and 11 prose exclusions. All 57 settled former
gaps retain auditable transition evidence.

### Settled the Young Avengers guide gaps

In plain English: The bundled Young Avengers guide now includes 54 exact comics from its former
placeholder set. Marvel Rising #0, The Last Annihilation: Wiccan & Hulkling #1, and the 2022
Hulkling & Wiccan #1 now open their exact comics. Death's Head: Clone Drive remains a source note
because it names a four-issue collection rather than one comic. Existing saved Reading Lists and
reading progress are not rewritten; newly imported copies still receive the 169-item order.

For maintainers, all 220 source positions remain accounted for as 168 exact rows, one context
placeholder, and 51 explicit exclusions. All 54 former provider gaps retain auditable transition
evidence.

### Settled the Inhumans guide gaps

In plain English: The bundled Inhumans guide now includes 38 exact comics that previously appeared
as broken placeholders. Four entries that are unavailable or do not exist under the source identity
are omitted without substitution. Existing saved Reading Lists and reading progress are not
rewritten; newly imported copies receive the settled 255-comic order.

For maintainers, all 354 source positions remain accounted for as 255 exact rows, four repeated
references, and 95 explicit exclusions. All 42 former gaps retain auditable transition evidence.

### Resolved the Doctor Strange guide's remaining metadata gaps

In plain English: Every source position in the Doctor Strange guide is now accounted for. The guide
publishes 734 exact official Marvel issue identities, preserves 182 repeated references, and records
16 positions without a verified official issue page as unavailable instead of substituting a
different comic or inventing optional metadata.

### Settled the Venom guide gaps

In plain English: The bundled Venom guide now includes 33 exact comics that previously appeared as
broken placeholders. Existing saved Reading Lists and reading progress are not rewritten; newly
imported copies receive the settled 643-comic order.

For maintainers, all 932 source positions remain accounted for as 643 exact rows, 286 repeats, and
three explicit exclusions. All 33 former gaps retain auditable transition evidence, while optional
provider details remain explicitly refused rather than guessed.

### Settled the Guardians of the Galaxy guide gaps

In plain English: The bundled Guardians of the Galaxy guide now includes 18 exact comics that
previously appeared as broken placeholders. Eleven entries that lack a safe single-comic identity
are omitted without substitution. Existing saved Reading Lists and reading progress are not
rewritten; newly imported copies receive the settled 312-comic order.

For maintainers, all 420 source positions remain accounted for as 312 exact rows, 38 repeats, and
70 explicit exclusions. All 29 former gaps retain auditable transition evidence.

### Settled the Defenders guide gaps

In plain English: The bundled Defenders guide no longer shows 23 broken placeholders. Fourteen
comics are newly readable, repeated comics reuse their first entries, and a nonexistent issue is
omitted rather than replaced. Existing saved Reading Lists and reading progress are not rewritten;
newly imported copies receive the settled 259-comic order.

For maintainers, all 331 source positions remain accounted for as 259 exact rows, 20 repeats, and 52
explicit exclusions. All 23 former gaps retain auditable transition evidence.

### Settled the Hulk guide gaps

In plain English: The bundled Hulk guide now includes nine exact comics that previously appeared
as broken placeholders. Ten entries confirmed unavailable or nonexistent are omitted without
substitution. Existing saved Reading Lists and reading progress are not rewritten; newly imported
copies receive the settled 1,149-comic order.

For maintainers, all 1,242 source positions remain accounted for as 1,149 exact rows, 75 repeats,
and 18 explicit exclusions. All 19 former gaps retain auditable transition evidence.
### Settled the X-Force guide gaps

In plain English: The bundled X-Force guide now includes 23 exact comics that previously appeared
as broken placeholders. Existing saved Reading Lists and reading progress are not rewritten; newly
imported copies receive the settled 285-comic order.

For maintainers, all 409 source positions remain accounted for as 285 exact rows, 81 repeats, and
43 explicit exclusions. All 23 former gaps retain auditable transition evidence.

### Settled the Loki guide gaps

In plain English: The bundled Loki guide now includes 18 exact comics that previously appeared as
broken placeholders. Existing saved Reading Lists and reading progress are not rewritten; newly
imported copies receive the settled 656-comic order.

For maintainers, all 830 source positions remain accounted for as 656 exact rows, 53 repeats, and
121 explicit exclusions. All 18 former gaps retain auditable transition evidence.

### Settled the Fantastic Four guide gaps

In plain English: The bundled Fantastic Four guide now includes 159 exact comics that previously
appeared as broken placeholders. Twenty-four entries confirmed unavailable as standalone Marvel
Unlimited issues are omitted, and two repeated comics reuse their earlier entries instead of
appearing twice. Existing saved Reading Lists and reading progress are not rewritten; newly
imported copies receive the settled 973-comic order.

For maintainers, all 1,058 source positions remain accounted for as 973 exact rows, 38 repeats, and
47 explicit exclusions. All 185 former gaps retain auditable transition evidence.

### Settled the Moon Knight guide gaps

In plain English: The bundled Moon Knight guide now includes eight exact comics that previously
appeared as broken placeholders. Ten entries that are unavailable as standalone Marvel Unlimited
issues are omitted instead, including Emperor Doom without substituting its collected edition.
Existing saved Reading Lists and reading progress are not rewritten; newly imported copies receive
the settled 382-comic order.

For maintainers, all 414 source positions remain accounted for as 382 exact rows, 11 repeats, and
21 explicit availability exclusions. All 18 former gaps retain auditable transition evidence.

### Settled the Black Widow guide gaps

In plain English: The bundled Black Widow guide now includes eleven exact comics that previously
appeared as broken placeholders. Three source entries confirmed unavailable on Marvel Unlimited are
omitted instead, including Thunderbolts #-1 without replacing it with #0. Existing saved Reading
Lists and reading progress are not rewritten; newly imported copies receive the settled 567-comic
order.

For maintainers, all 773 source positions remain accounted for as 567 exact rows, 20 repeats, and
186 explicit availability exclusions. The exact Avengers legacy-number resolution and all fourteen
former gaps retain auditable transition evidence.

### Settled the Black Panther guide gaps

In plain English: The bundled Black Panther guide now includes the exact Avengers launch special
that introduces its Ultimates story. Three issue numbers that were mistakenly listed after
*Ultimates 2* #9 are permanently omitted because that series jumps to #100 instead. Existing saved
Reading Lists and reading progress are not rewritten; newly imported copies receive the settled
364-comic order.

For maintainers, all 424 source occurrences remain accounted for as 364 exact rows, 57 repeats, and
3 explicit nonexistent-identity exclusions. The original *Ultimates* #10-12 remain present exactly
once and were not reused as substitutes.

### Settled the Silver Surfer guide gaps

In plain English: The bundled Silver Surfer guide now includes Silver Surfer: Parable #2. Three
comics confirmed unavailable as standalone Marvel Unlimited issues are omitted permanently instead
of appearing as broken placeholders. Existing saved Reading Lists and reading progress are not
rewritten; newly imported copies receive the settled 295-comic order.

For maintainers, all 426 source occurrences remain accounted for as 295 exact rows, 17 repeats, and
114 explicit availability exclusions. The four former gaps retain auditable resolution evidence so
they are not raised again.

### Removed two unavailable Deadpool MAX placeholders

In plain English: The bundled Deadpool starter guide no longer shows two comics from the
age-restricted MAX line as broken placeholders. Those comics are not available on Marvel Unlimited,
so new imports now contain the 38 readable issues while existing saved Reading Lists and reading
progress remain unchanged.

For maintainers, all 56 source occurrences remain accounted for as 38 exact rows, 16 repeats, and
two permanent MAX exclusions. Both former gaps retain their exact official identities and auditable
resolution evidence so they are not raised again.

### Settled the Adam Warlock guide gaps

In plain English: The bundled Adam Warlock guide now includes Warlock Chronicles #8. Three comics
confirmed unavailable on Marvel Unlimited are omitted permanently instead of appearing as broken
placeholders. Existing saved Reading Lists and reading progress are not rewritten; newly imported
copies receive the settled 225-comic order.

For maintainers, all 253 source occurrences remain accounted for as 225 exact rows, 25 repeats, and
three explicit availability exclusions. The four former gaps retain auditable resolution evidence
so they are not raised again.

### Completed three Ant-Man guide entries

In plain English: The bundled Ant-Man guide now includes the Season One graphic novel and the final
two numbered Secret Empire issues. Comics from the age-restricted MAX line remain intentionally
omitted. Existing saved Reading Lists and reading progress are not rewritten; imports made from the
updated bundled guide receive the three added comics.

For maintainers, the guide now preserves 389 exact issue identities and 32 explicit MAX exclusions.
The three added records retain exact official links and explicit metadata-provider refusals without
guessing optional fields.

### Resolved three Amazing Spider-Man guide references

In plain English: Seven comics now replace three vague entries in the bundled Amazing Spider-Man
guide: the Parker Years one-shot, all five chapters of Planet of the Symbiotes, and Family Business.
Two specials have official issue pages but no record in the app's metadata source, so their links
work while optional details remain unavailable. Existing saved Reading Lists and reading progress
are not rewritten; imports made from the updated bundled guide receive the corrected rows.

For maintainers, the guide now preserves 2,047 source rows as 1,944 exact issue identities and 103
plain-text placeholders. Five new rows carry maintained-provider metadata. Venom Super Special #1
and Web of Spider-Man Super Special #1 retain exact official links with explicit provider refusals
and no guessed optional fields.

### Added a current position to Modern Timeline

In plain English: Modern Timeline now marks the first story that is not complete after everything
you have finished from the beginning. The marker moves forward when you finish a Reading List and
back when an earlier issue becomes unread. If a search or category hides that story, the page says
so instead of pointing at a different one. Finishing the whole timeline produces a clear end state,
and incomplete catalog data never produces a guessed position. Nothing already saved changes.

For maintainers, the position is rebuilt from existing local issue progress and grouped Reading
List completion. It adds no cursor or schema field, and Store updates repaint only the position
state rather than rebuilding the catalog.

### Added a project home for discovery and support

In plain English: People who find Recap Page through GitHub now have one clear place to understand
the app, see what it looks like, run it safely, solve a problem, read the maintained guides and
choose the right feedback route. The tracker still runs only on their computer, and nothing already
saved is affected.

The information page reuses the two current cover-off product views and links to the documents that
own setup, support, privacy, security, architecture, provenance, releases and contribution guidance.
A dedicated public question form frames questions with maintained project sources, explains that the
Issue and replies are public, and receives nothing automatically from the app.

### Added Adam Warlock Character Spotlight

In plain English: The Character Spotlight shelf now includes a complete Adam Warlock guide, from
his origins as Him through the Infinity stories and later cosmic appearances. Four comics whose
exact records are still unavailable remain visible in their source positions rather than being
guessed or removed. Nothing already saved is changed.

The guide preserves 253 source occurrences as 224 exact comics, four visible metadata gaps, and 25
intentional repeats. Its complete-library review found 20 partial relationships and no duplicate or
subset guide.

### Added notice when published branches outlive their work

In plain English: Nothing in the app or its saved data changes. The repository now checks weekly
whether it is still offering old branches to people who copy it, and maintainers can repeat the
same check on demand.

For maintainers, the check allows the main branch and temporary branches attached to open pull
requests. It names branches that never became a pull request or remained after one closed, while
ordinary CI stays independent of GitHub network availability.

### Made Microsoft Store the only in-app update channel

In plain English: Recap Page no longer checks GitHub for new releases or sends readers to a
standalone download from inside the app. Microsoft Store installations now have one update path:
Microsoft Store. The same app can still be run from the standalone archive or source, but those
copies must be updated manually. Nothing saved in the browser is moved or changed.

For maintainers, the removed controls and request are held by negative source, privacy, cache and
installed-browser checks. Final MSIX inspection also rejects the retired updater path, endpoints,
archive link, interface markers and replacement instructions before a package reaches certification.

### Kept recovery downloads specific to one incident

In plain English: If saved data becomes unreadable more than once without reloading the app, a copy
downloaded during the first incident no longer counts as protection for the later one. The app asks
for a new download before it can replace the later unreadable data.

For maintainers, the backup, settings, and recovery screens now have directly testable presentation
boundaries while saved-data policy and service replacement stay with the central coordinator.

### Sent security headers on every application response

In plain English: Nothing in the app or its saved data changes. The local server now keeps the same
browser protections when it refuses a request, cannot find a file, or reports an internal error,
and its short refusal messages identify themselves as plain text.

### Made fault-harness results accessible

In plain English: Nothing in the app or its saved data changes. The developer screen for safely
testing broken storage now announces complete action results, keeps keyboard focus visible, stops
result motion when requested, and explains the exact address that shares the app's saved data.

For maintainers, six unit assertions and nine installed-Edge assertions cover result semantics,
keyboard order, focus, contrast, narrow reflow, 200 percent enlargement, reduced motion, and
destructive refusal. Three focused mutations prove the changed behavior can fail.

### Standardized interface spacing

In plain English: The spaces around controls, cards, lists, and page sections now follow one small,
consistent scale. Some gaps become slightly tighter or wider as a result, while narrow layouts and
200 percent zoom continue to wrap without clipping important controls. Nothing saved is changed.

For maintainers, one dependency-free check keeps 362 spacing declarations on the 11-step scale, and
five installed-Edge assertions cover the reference, narrow, target-spacing, and zoomed layouts.

### Expanded colour coverage checks

In plain English: Nothing in the app or its saved data changes. The release check now finds every
tracked source file that paints a colour, measures the standalone launch screen, and catches drift
between the first visible colours and the main theme instead of inspecting only the stylesheet.

### Made synopsis browser evidence repeatable

In plain English: nothing readers see or have saved changes, and the app does not fetch any extra
synopses. Maintainers can now repeat the browser checks that prove synopsis fetching waits for
consent and keeps the resulting prose only in the open tab.

For maintainers, 24 named assertions across four new browser scenarios and one existing scenario
cover consent, temporary retention, service changes, legacy cleanup, and the ordinary reading
journey. Five focused mutations prove those groups can fail without adding the browser suite to CI.

## 2.0.1
### Resolved Daredevil Reading List metadata gaps

In plain English: Saved data from version 2.0.0 remains fully compatible with 2.0.1. The Daredevil
Reading List now links its 1997 Deadpool annual and no longer shows unavailable or nonexistent
comics as unresolved rows. Its standalone Spider-Man team-up is another mention of the same one-shot
already listed earlier. Six omitted source entries remain recorded for provenance, so nothing is
guessed, substituted, or silently deleted. Lists, notes, settings, and read markers stay unchanged.

### Kept the Microsoft Store server alive after launch

In plain English: the first Store certification run could open Recap Page and then leave a cached
screen behind after its local server stopped. Browse, Find a creator, Find a series, and Add to
library then failed even though their bundled data was present. Store startup now keeps the server
independent of the short-lived launch window, waits until the exact packaged version is ready before
opening the browser, and reuses only that version on another launch. If the local connection is lost
later, creator and series search now give the same direct restart guidance as bundled Reading Lists.
Saved lists, notes, settings, and read markers remain in the same browser storage.

For maintainers, package proof now exercises the certification journey on x64 and ARM64: launch
settling, package-generation identity, creator and series indexes, catalog and a representative
Reading List, Browse and both name searches, external-service failure, deliberate server loss,
relaunch, live package removal, and exact cleanup. WACK remains on its supported x64 host and keeps
all generated packages, certificates, browser profiles, and raw reports out of artifacts.

### Added protected Microsoft Store update automation

In plain English: once the first Store version is certified and available, publishing a reviewed
app release can prepare and submit its Store update after the owner approves the protected release
job. Microsoft still certifies every update before it appears, and nothing in saved reading
progress changes.

For maintainers, the release workflow builds and WACK-tests one exact x64 and ARM64 bundle, rejects
unsafe Partner Center state, and submits the same bytes through Microsoft's submission API. Every
mutation stays bound to the one newly created submission and is sent once. A manual run rehearses
authenticated read access without changing Store state. The production environment must be
protected before the workflow reaches the default branch.

### Added immutable historical evidence anchors

In plain English: nothing in the app or in saved reading progress changes. Maintainers can now move
current code without rewriting frozen evidence that accurately describes an older repository state.

For maintainers, a strict historical registry binds each approved occurrence to an immutable commit,
path, range, exact content hash, and claim hash. Candidate generation prints every claim-to-line
pairing for review, and apply accepts only the exact reviewed bytes against the unchanged source
corpus. Missing, malformed, unavailable, stale, duplicate, or incomplete history fails before the
ordinary anchor lock can be checked or blessed.

### Corrected Abomination guide metadata

In plain English: Ghost Rider #59 in the Abomination Reading List now opens the exact 1981 comic
and shows its available cover and details. Incredible Hulk Annual #17 stays in the same position
with its official issue link, but its optional details remain empty because the metadata provider
still has no record for it. Saved Reading Lists and progress are unchanged.

### Aligned Reading List card actions

In plain English: Browse cards now keep their action buttons aligned along the bottom edge, even
when their descriptions have different lengths. Saved Reading Lists and progress are unchanged.

### Added local app connection recovery

In plain English: if a browser-installed Recap Page opens while its separate local copy is not
running, the app now explains that saved lists and progress are safe and shows how to reconnect.
Readers can check the connection under Backup & settings or retry a Reading List where it failed,
without needing to understand server processes. Microsoft Store packaging and saved data are
unchanged. Actions on the settings screen now use consistent full-size buttons while keeping
primary, secondary, and destructive choices visually distinct.

### Prepared the Microsoft Store submission packet

In plain English: the owner can now review the exact Store description, privacy and support links,
age-rating draft, permission explanation, certification notes, and publication stop points before
opening Partner Center. Five clean Store screenshots show the real app with cover art off and only
fixed demonstration progress. The existing Windows ZIP, saved reader data, and Store publication
state are unchanged.

For maintainers, `npm run store:check` validates the field contract, image inventory, dimensions,
field limits, public links, and owner-only stops. `npm run store:assets` recreates the five
1920-by-1080 screenshots and 300-by-300 tile through installed Edge and an external scratch browser
driver. No package-copied byte, MSIX artifact, credential, private contact, or Partner Center state
is part of this change.

### Added a local Microsoft Store package and architecture bundle proof

In plain English: Recap Page can now be built as one Windows Store bundle for both common 64-bit
computers and Windows computers powered by Arm. Inspection confirms that each version contains and
runs the intended processor-specific runtime. The Arm package also installed from the bundle and
started the same browser address, and safely refused an occupied port. Windows certification then
completed on a supported common 64-bit host for both the common 64-bit package and the final bundle.
All required categories passed; two optional checks reported the expected Node runtime and console
window warnings. The existing public Windows ZIP is unchanged, and this package is not a Store
download yet.

The local proof preserved a read marker, the exact loopback address, visible port-conflict guidance,
and a signed installed update from one package generation to the next. Temporary certificate trust
was removed after the proof, the certificate store returned to its baseline, and private browser
state was restored exactly apart from its regenerated export timestamp. The new package entry point
uses the official Node runtime already present in each architecture package, and inspection measured
native x64 and ARM64 launcher and server processes. All five installed scenarios passed on the first
bundle. A later review found two proof-boundary defects, so corrected package bytes now remove
origin-changing environment names case-insensitively and refuse to count unreadable process metadata
as a child exit. Those corrected bytes passed x64 and ARM64 start and safe occupied-port scenarios.
Partner Center validation, upload, and publication remain pending.

For maintainers, `npm run msix:pack` uses winapp CLI 0.6.0 to create signed x64 and ARM64 version
`2.0.1.0` packages and their bundle. The x64 `2.0.1.1` update package remains isolated as local proof
material and cannot enter the Store bundle. Both Node archives are checked against their published
SHA-256 values. The package supervisor removes every casing of origin-changing environment names,
and busy-port proof requires a readable parent-process and executable-path witness rather than
treating missing process metadata as an exit. All generated packages, runtimes, assets, certificates,
and proof output remain ignored. A separate narrowly triggered workflow now rebuilds ephemeral
certification inputs on Microsoft's supported x64 command-line host, keeps repository permissions
read-only, disables winapp telemetry, retains only redacted result categories, and removes every
generated package, report, registration, and temporary certificate.

### Credited community Reading List guides

In plain English: About now thanks the two community sites whose guides were used to compile many
bundled Reading Lists and links to both. It also explains that every externally guided list links
to its exact source, while lists assembled in this project come from Marvel series metadata or by hand.

## 2.0.0
### Show complete reading paths in one place
In plain English: Saved data from version 1.4.0 remains fully compatible with 2.0.0. Home and Browse now lead to one Reading paths screen where each connected sequence can be seen from beginning to end. Choose a path to see every stop in order. A stop shows progress from the matching Reading List already in your library, falls back to another imported version of the same story when needed, and otherwise says Not added. Existing shelf badges and saved progress are unchanged. For maintainers: the generated catalog currently resolves three independent paths with 10, 12 and 78 stops, totaling 100. Selection lives only in the hash route, and the aggregate model remains separate from the shelf's first-path placement.
### Disclosed catalog metadata gaps before import
In plain English: Reading List cards and Preview now say when a guide contains issues with no Marvel
Unlimited link or issues that arrived without details, cover art or an Unlimited link. The counts
follow the guide selected for a story and report only gaps already preserved in that guide. No
identity is filled or changed, and saved lists and reading progress are unchanged.

### Preserved imported Marvel Unlimited reader links

In plain English: A Marvel Unlimited reader address pasted into a Reading List now stays attached
to the same comic after exporting, importing again, or reopening the app. Repeating the import does
not add a duplicate, Read opens the book directly, and the tracker does not waste metadata requests
on a comic whose reader address already supplied everything it can use.

### Isolated cached metadata written by older tabs

In plain English: A tab left open on an older version can keep running, but its cached metadata now
lands in a separate place that the current app never reads. The current app removes that older cache
when it can. If the old tab is still holding it open, Settings says the current cache is clear and
asks you to close the old tab before claiming the older metadata is gone. Lists and reading progress
are unchanged.

### Clarified where a reading path starts

In plain English: A short line above each relevant shelf now names where its reading paths begin. It
disappears when searching or filtering hides those guides, and follows changes to a selected guide
or the shelf where a first stop appears. Nothing you have saved is changed.

### Added cancellation for long series and creator loads

In plain English: A long series or creator add can now be stopped from its progress message. Every
complete page is saved as it arrives, so stopping keeps exactly that work and a later add can start
immediately without an old request changing it. The message distinguishes a stop, a service or save
failure, and a completed add, and keyboard focus returns to the matching search box when Cancel
disappears.

### Protected synopsis privacy at save and backup boundaries

In plain English: Issue summaries fetched for temporary display are now refused again when reading
progress is saved or a backup is exported. Copies preserved after a failed read or before a restore
remain exact so recovery never destroys the only usable data, and restoring one removes any old
summary before it becomes live saved data. Existing lists, progress, and recovery copies are
otherwise unchanged.

### Fixed navigation at narrow window widths

In plain English: At narrow window widths, the reading content now appears immediately below the
navigation pane instead of being pushed below a full screen of empty space. The wider layout and
everything you have saved are unchanged.

### Added a complete Runaways reading guide

In plain English: A complete Runaways reading guide now follows the original 2003 series through
the latest source-page additions, with 114 comics that link directly to Marvel Unlimited. Two source
references have no usable reader link, so their original places are kept in the project's research
record instead of appearing as unusable entries. Nothing you have saved is changed.

For maintainers: the full source boundary has 116 positions: 113 exact provider resolutions, one
owner-validated official issue identity, and two owner-directed availability exclusions recorded in
Issue #344.

### Made cover-off mode easier to scan

In plain English: When cover art is off, each placeholder now fills its tile with layered color and
carries its comic series' initials as bold split lettering. Reading buttons no longer repeat
keyboard badges on the page; hover or focus a button to see its shortcut, or use the complete
shortcut reference in Settings. Compact issue actions and icon-only searches now explain themselves
on hover or focus, and narrow screens show issue actions in a labeled menu. Saved lists and progress
are unchanged.

### Added a selected Marvel 2099 reading guide

In plain English: A Marvel 2099 guide now follows 172 comics with exact Marvel links. The source
also names 98 positions whose Marvel Unlimited details could not be confirmed and repeats one issue;
those positions remain recorded rather than guessed or hidden. Nothing you have saved is affected.

For maintainers: the packet conserves all 271 source positions as 172 exact checklist rows, one
repeat, and 98 owner-approved metadata exclusions tracked in Issue #343. The guide retains
alternate-universe scope and one approved partial overlap with the Fantastic Four reading order.

### Added a complete X-Force reading guide

In plain English: A complete X-Force reading guide is now available from its early Cable-led team
through later team eras and Uncanny X-Force. It includes 262 comics with exact Marvel links, while 23
unresolved source references remain visible as placeholders rather than being guessed at or hidden.
Nothing you have saved is changed.

For maintainers: the frozen source has 409 occurrences: 262 exact identities, 81 backward repeats,
23 metadata gaps tracked in Issue #321, and 43 semantic exclusions.

### Added a Nick Fury and S.H.I.E.L.D. reading guide

In plain English: A new guide follows Nick Fury and S.H.I.E.L.D. stories in source order. It includes
78 comics with verified Marvel links, while 194 source references remain visible as placeholders until
their identities can be confirmed safely. Nothing you have saved is changed.

For maintainers: the frozen source has 370 occurrences: 78 selected issues, 74 backward repeats, 194
open metadata gaps tracked in Issue #330, and 24 semantic exclusions.
### Added a complete Guardians of the Galaxy reading guide

In plain English: A complete Guardians team reading guide now follows the original 1960s team through
the modern cosmic era. It includes 294 comics with verified Marvel links, while 29 source
recommendations remain visible as placeholders until their identity can be resolved safely. Nothing
you have saved is changed.

For maintainers: the frozen source record retains 420 occurrences: 294 exact rows, 38 repeats, 29
open metadata gaps tracked in Issue #316, and 59 exclusions.

### Added the setup guide card to both starting points

In plain English: The Setup to Modern Timeline recommendation now looks and works like the other
Reading Lists, with a comic cover, issue count, description, and the usual actions. The same guide
also appears before the Marvel Knights / Heroes Return lists, so either route offers the same place
to preview or begin it. Nothing you have saved is changed.

### Rewrote the Marvel Knights to Planet X chapter descriptions

In plain English: Each of the 78 Marvel Knights to Planet X chapter previews now explains the
story focus and tone instead of repeating its chapter number and issue range. Chapter titles,
comics, reading order and saved progress are unchanged.

### Added a complete Moon Knight reading guide

In plain English: A complete Moon Knight reading guide is now available from his earliest
appearances through newer collected stories. Eighteen comics remain visible as placeholders because
their metadata could not be confirmed, so the guide never guesses or loses their place. Nothing you
have saved is changed.

For maintainers: the frozen source has 414 occurrences: 374 exact identities, 11 backward repeats,
18 metadata gaps tracked in Issue #310, and 11 partial-material exclusions.

### Added a complete Black Widow reading guide

In plain English: A new Black Widow guide follows Natasha Romanoff's comics from her earliest appearances through the latest source-page additions. It has exact Marvel links for 556 comics, while 14 source references stay visible as unresolved placeholders rather than being guessed at or hidden. Nothing you have saved is changed.

### Added a complete Defenders reading guide

In plain English: You can now follow Defenders stories from their earliest team-ups through the
latest additions. Twenty-three recommendations whose metadata could not be confirmed stay visible
as placeholders, so the guide preserves their place without guessing or removing them. Nothing you
have saved is changed.
For maintainers: the frozen cache-only source record preserves 331 occurrences: 245 exact issue
rows, 12 repeated references, 23 metadata gaps tracked in Issue #317, and 51 exclusions.

### Split Marvel Knights to Planet X into shorter Reading Lists

In plain English: Modern Timeline now offers the owner-curated Marvel Knights to Planet X journey
as 78 shorter Reading Lists from 1998 through 2004 instead of one 487-issue list. Each chapter can
be previewed, added and tracked on its own, while the separate setup guide and other Marvel Ages
lists stay where they were. Any copy of the former full list already saved in this browser remains
unchanged, including its progress.

For maintainers: one noncatalog partition parent and one checked ledger generate all 78 payloads,
their owner-order path and current overlap evidence. The children conserve all 99 source positions
and 487 unique issue IDs exactly.

### Added a complete Loki reading guide

In plain English: A complete Loki reading guide is now available from the character's earliest
stories through the latest additions. Eighteen comics whose metadata could not be verified remain
visible as placeholders, so the reading order never guesses or loses their place. Nothing you have
saved is changed.

For maintainers: the source expands to 830 occurrences: 638 exact issue rows, 53 repeats, 18
metadata gaps tracked in Issue #302, and 121 exclusions.

### Added a complete Magneto reading guide

In plain English: You can now follow Magneto stories from his earliest X-Men appearances through
modern stories. The guide has 695 linked comics, while 58 source recommendations that could not be
identified safely from the local records remain visible as unresolved entries rather than being
guessed at or hidden. Repeated recommendations appear only once, and nothing you have saved changes.

For maintainers: the frozen cache-only source record retains all 811 positions: 695 exact identities,
47 repeated references, 58 provider-complete gaps, and 11 prose exclusions. The complete-library
comparison covers 157 other guides: 10 existing-subset relationships, 38 partial relationships, and
109 with no shared issues.

### Corrected Punisher source details

In plain English: Five unresolved Punisher Presents: Barracuda MAX entries now identify their 2007
series correctly. The reading guide keeps them as placeholders until exact metadata is available,
and nothing you have saved is changed.

### Added a complete Punisher reading guide

In plain English: You can now follow 480 Punisher comics from his earliest appearances through the
latest additions. The guide keeps 158 comics that the metadata source cannot identify as clear
placeholders instead of guessing or dropping them, and it keeps repeated source mentions from
duplicating comics in your Reading List. Nothing you have saved is changed.

### Added a complete Captain Marvel reading guide

In plain English: A new Captain Marvel and Ms. Marvel guide follows the source page from the
earliest stories through newer additions. It includes 527 comics with exact Marvel links and leaves
out one source reference that its owner confirmed does not name a real comic. Nothing you have saved
is changed.

### Added a complete Venom reading guide

In plain English: You can now follow Venom stories from the symbiote's first appearance through
the newest source-page material. Repeated recommendations appear only once in the checklist, and
33 comics that the maintained metadata cannot yet identify remain visible as unresolved entries
instead of being replaced or hidden. Nothing you have saved is changed.

### Added the complete Daredevil reading guide

In plain English: A complete Daredevil reading guide is now available, from his earliest stories
through the Team-Ups and Guest Spots section. Eight source comics that the metadata provider cannot
identify stay visible as honest placeholders, so the reading order keeps its place without guessing
at a comic. Nothing you have saved is changed.

For maintainers: the frozen source has 909 occurrences: 868 exact published identities, 33
intentional repeated references, and 8 explicit metadata gaps. The complete-library review has 153
dispositions: 19 partial relationships, 1 existing-subset relationship, and 133 with no shared
issues.

### Made page location and adding comics clearer

In plain English: The sidebar and its destination now say Add comics, making it clear that this is
where individual issues and personal Reading Lists are added. Every page except Home now shows where
it sits in the app and links back through its parent pages. Preview and confirmation dialogs remain
focused on the current task, and nothing you have saved is changed.

For maintainers: one pure route hierarchy and one shared renderer cover static, generated,
saved-list, bundled-order and issue-detail routes. Ancestors remain native hash links, current items
remain plain text, and stale issue context falls back without guessing at browser history.

### Chose a clear starting boundary for Modern Timeline

In plain English: Modern Timeline now starts in 1998, a boundary chosen for this app rather than an
official Marvel era. Empty Home recommends Setup to Modern Timeline, and that same guide is featured
above the timeline through Preview without being duplicated or counted as a normal card. The 71
included Reading Lists appear as 67 grouped story cards, beginning with Marvel Knights to Planet X
and continuing with Avengers Disassembled. Other events remain available through Marvel Ages and
their existing addresses, and nothing you have saved is changed.

For maintainers: Home, Browse, and Modern Timeline share pure catalog selectors for the guided
subset. Canonical shelves and Marvel Ages remain unchanged. Modern Timeline era descriptions alone
use their full box width, including narrow, zoomed, keyboard, and forced-colors conditions.

### Added a Marvel Knights to Planet X reading guide

In plain English: You can now follow 487 comics from Marvel Knights through the Planet X
crossover. The new guide preserves all ninety-nine source positions across three sections and
includes complete issue links and series details. Nothing you have saved is changed.

### Added a complete Black Panther reading guide

In plain English: You can now follow Black Panther stories from his earliest Fantastic Four appearance through the newest source-page additions. Repeated source recommendations appear only once in the checklist, and four comics missing from the maintained metadata remain visible as unresolved entries instead of being replaced or hidden.

### Added a Deadpool starter guide

In plain English: A new Deadpool starter guide is available in Character Spotlight. It follows the
thirteen recommendations from its source, includes thirty-eight comics that can be opened to read,
and keeps two unavailable Deadpool MAX entries visible instead of silently leaving them out. Nothing
you have saved is changed.

### Added the complete Doctor Strange Character Spotlight guide

In plain English: The Character Spotlights now include a 711-comic Doctor Strange guide, from his
first appearances through modern stories. Thirty-nine comics named by the source need a verified
metadata record, so they are documented for correction instead of being guessed at or silently
replaced. Nothing you have saved is changed.

For maintainers: the full visible source page has 932 occurrences across 76 issue-bearing blocks
and nine top-level headings. The frozen packet retains 711 exact rows, 181 repeated references, 39
open metadata gaps linked to Issue #283, and one exclusion. The complete-library review covers 152
existing reading lists: three are existing-subset relationships, 26 are partial, and 123 have no
shared issue.

### Made the reading screen easier to scan

In plain English: Coming up now keeps every Read button aligned even when comic titles have
different lengths. The immediate next issues appear before the complete Reading List, which remains
one clear, full-width action that stays closed until you ask for it. A direct link can open the full
list for you, and comic titles still open issue details without replacing the separate Read action.

For maintainers: reading addresses accept canonical full-list intent alongside non-default filters.
Ordinary arrivals create no issue rows, explicit intent renders before the first frame, and the
219-row reconciliation contract remains at least 217 reused rows with no more than two rebuilt after
one progress change.

### Added in-app issue details

In plain English: Comic titles and covers can now open a dedicated details page inside the app.
Reading remains a separate action, and returning with Back restores the place you came from. The
details page does not change your selected Reading List, progress, or saved data, and any synopsis
you request still lasts only for the current tab.

For maintainers: issue details have a signed issue address with optional validated saved-list or
bundled-order context. Saved metadata wins, unsaved Preview items resolve through their declared
catalog file, and only an unresolved positive issue may make one detail request. Coming up,
Everything read, Preview, full-order rows, the reading hero, and Search/Add results share the
destination while retaining their existing Read, Done, Info, and Add contracts.

### Explained where reading progress is saved

In plain English: After your first Reading List is saved, the reading screen now explains that
lists and progress save automatically in this browser, not in cookies, an account, or a cloud copy.
The explanation points to JSON backup and restore for protecting or moving progress, then leaves
after your first saved progress change. It is not repeated after later saves.

For maintainers: the explanation has its own non-portable browser preference and advances only
after confirmed reader-data writes. Existing quota, unreadable-data, conflict, restore, salvage,
and erase reporting remains authoritative.

### Made the first useful reading path obvious

In plain English: Empty Home now asks where you want to start, explains the difference between
browsing curated Reading Lists and adding individual issues or your own list, and offers Avengers
Disassembled as this app's short recommended modern event path. The recommendation opens Preview
without changing anything you have saved. Returning readers still see Continue reading and their
saved Reading Lists first.

For maintainers: the first-run region is derived from local library state, and the recommendation
uses the bundled catalog plus the existing Preview and Add behavior. Modern Timeline remains a
primary mode, Marvel Ages remains secondary, and no route, storage key, or runtime dependency was
added.

### Grouped Marvel publishing ages behind one path

In plain English: Home and Browse now offer one Marvel Ages path instead of several publishing-age
choices. It opens a chronological gateway where you can choose an earlier age, a specific Modern
period, or all Modern Age reading lists. Modern Timeline remains a primary way to browse, existing
links still work, and nothing you have saved is changed.

For maintainers: the gateway, its count, and its visibility are derived from the bundled catalog.
Empty periods remain hidden, all existing age and period addresses remain compatible, and browser
history includes the gateway when readers enter through Home or Browse.

### Added the Thanos reading guide

In plain English: A 272-issue Thanos reading guide is now available, from his first Cosmic Cube
campaigns through the Legacy of Thanos. Seven comics in the source guide are not on Marvel Unlimited,
so the checklist leaves them out while preserving their places for maintainers. Nothing you have saved
is changed.

For maintainers: the frozen source records 321 occurrences across 279 identities, including 42
intentional later mentions. Twelve exact identities use reviewed Marvel facts because the configured
metadata provider omits them. Seven closed availability exclusions link to the separately assigned
missing-comics issue. The complete-library report covers 137 comparisons with nine approved non-none
relationships.

### Added the complete Ant-Man character guide

In plain English: The Character Spotlights now include a complete Ant-Man guide, following Hank
Pym, Scott Lang, and the rest of the Ant-Man legacy from his first appearance through 2022, 386
issues in all. The catalog now has 138 reading lists. Three old, hard-to-find comics referenced by
the source guide (a 2003 miniseries, a 2001 series, and a 2012 original graphic novel) are absent
from every comic database this app can check, so they are recorded as excluded rather than guessed
at or silently dropped. Nothing you have saved is changed.

For maintainers: the full source inventory records 437 whole-issue occurrences across the guide's
eight numbered sections and its Latest Additions, preserving the owner's clarification for Ant-Man
& The Wasp: Living Legends, the War of the Realms: War Scrolls B and C backup features resolved to
their three parent issues, and Tales to Astonish #37 and #43 already read inside an earlier span.
Thirty-five occurrences (Ant-Man: Season One, Alias #1-28, Secret Empire #9-10, and the 2003 Ant-Man
MAX mini) are excluded as absent from the vendored series index, a live series listing pass, and a
live full text issue search, leaving 386 distinct issues. The relationship report covers 137
current-library comparisons; twelve partial and one existing-subset relationship are centrally
approved as crossover reading both guides independently require.
### Added the complete Iron Man Character Spotlight guide

In plain English: the Character spotlights shelf now includes a complete Iron Man guide. It follows
all 811 issues from the source reading order, including two issues the source names twice for two
different story turns, listed once each in your checklist. The catalog now has 142 reading lists.
Nothing you have saved is changed.

For maintainers: the source inventory records 815 occurrences across 813 distinct issue identities.
The two later occurrences of the same first two Tony Stark: Iron Man issues are recorded as repeated
source references rather than duplicate canonical rows, and two source-marked out-of-continuity
issues are excluded with recorded reasons, leaving 811 canonical rows. The frozen packet, exact
mapping, and complete relationship report bind all 811 rows. Seven of them (Crimson Dynamo #1
through #4 and Iron Man Legacy #2, #5, and #10) resolve to owner-confirmed exact ids that this
project's live metadata index does not list, which is why they were the ones still deferred.

### Added the Amazing Spider-Man complete reading order

In plain English: There is now a single reading list that carries Amazing Spider-Man from the
character's first appearance through the present day, following one guide's own path across every
renumbering, relaunch, and companion title along the way. Nothing you have saved is changed.

Most of the guide's 2,043 named issues, 1,937 of them, resolve to an exact Marvel issue. The
remaining 106 are references the guide names that could not be matched to a single Marvel-metadata
issue: a wall calendar, a text recap page, a handful of one-shots and ongoing issues the metadata
service itself does not carry. None are invented; each ships as a plain checklist row with no link,
and all 106 are tracked for follow-up research in a linked GitHub issue.

For maintainers: this order is compiled by hand from Comic Book Herald's Amazing Spider-Man reading
order, in the same manner as the existing Best of Spider-Man reading, rather than through the
frozen-packet pipeline. Amazing Spider-Man's own numbering restarts seven times across its
publication history (1963, 1999, 2014, 2017, 2018, 2022, 2025), and Superior Spider-Man's twice
(2013, 2018), so a source block position rather than the source's own year label was used to
resolve which volume a bare issue number belongs to wherever the two disagree. It overlaps 32 other
catalog entries, most heavily the Best of Spider-Man reading at 209 shared issues.

### Added the opening Ultimate Marvel Universe guide

In plain English: The first original Ultimate Marvel Universe reading guide is now available. It
adds 121 issues from the early Earth-1610 era, ending at Ultimate War, bringing the catalog to 137
reading lists, and nothing you have saved is changed.

The guide stops before the next section of the source order. The fast-track recommendations, trade
path, one source-marked out-of-continuity issue, post-Secret-Wars continuation, and 2023-present New
Ultimate Universe are recorded as outside this release rather than folded into the checklist.

For maintainers: the full source inventory records 693 main Earth-1610 issue occurrences across 15
sections and four excluded non-main or out-of-scope sections. The first frozen packet, exact mapping,
and complete relationship report bind all 121 selected rows. The report covers 134 current-library
comparisons, all with no shared issue.

### Added the Utopia gap and X-Men event path

In plain English: The X-Men guide now has a continuous event path from Messiah Complex through
Regenesis, and Utopia is available as its own 14-issue reading guide. The path does not send you
through Utopia because those issues already overlap nearby guides, so following the path will not ask
you to read the same issue twice. Nothing you have saved is changed.

For maintainers: the Utopia packet, mapping, and relationship report bind 14 source rows. Two
partial overlaps are centrally approved: five shared Uncanny X-Men issues with Nation X and three
shared crossover issues with the Avengers Dark Reign order. Avengers vs. X-Men remains a handoff,
not a claimed stop in this page's source coverage.

### Added a Modern X-Men fast-track spotlight

In plain English: Modern X-Men now has a focused team reading guide in Character Spotlights. It follows the selected 2001 to 2015 recommendations from the source page in order, adds 278 issues, brings the catalog to 138 reading lists, and nothing you have saved is changed.

For maintainers: the frozen packet preserves the source section boundary, explicit exclusions, and the approved Giant-Size Astonishing X-Men metadata selection. The relationship report covers 134 current-library comparisons, with 12 approved overlaps and no duplicate event row replacement.

### Added Jonathan Hickman's X-Men creator-run

In plain English: Jonathan Hickman's X-Men era is now available as a creator-run reading guide. It adds 54 Hickman-written or Hickman-co-written issues in source order, bringing the catalog to 135 reading lists, and nothing you have saved is changed.

For maintainers: the source boundary stops at Inferno. X of Swords and X-Men: Inferno overlaps are intentional because those events remain complete event guides, while Destiny of X and Fall of X are broader Krakoa continuations rather than Hickman creator-run rows.

### Added WandaVision to MCU Prep

In plain English: WandaVision now has its own MCU Prep reading guide. It adds the exact Scarlet
Witch and Vision issues named by the source, and nothing you have saved is changed.

For maintainers: WandaVision ships 56 issue rows, preserves three collection or run headings as
explicit exclusions, and records four centrally approved partial overlaps. The maintained MCU Prep
inventory now records six shipped guides, four ranked follow-ups, and four blocked entries. The
later Avengers character-picks guide is no longer blocked on Hawkeye (2012) #23; that source-list
error is recorded to omit in its later mapping instead.

### Added Spider-Man: Far From Home to MCU Prep

In plain English: MCU Prep now includes a Spider-Man: Far From Home guide with eight issue-specific
comic picks. Nothing you have saved is changed.

For maintainers: the guide is bound to Comic Book Herald WordPress post 40184, not the separate
podcast post 40334. Five issues overlap with The Best of Spider-Man and are centrally approved as a
partial relationship; Peter Parker, the Spectacular Spider-Man #50-51 and Friendly Neighborhood
Spider-Man (2019) #6 keep the guide distinct.

### Preserved blocked MCU Prep continuations

In plain English: no new comic guide is added here, and nothing you have saved is changed. The next
WandaVision guide stays unpublished because several exact issues named by the source are missing
from the configured metadata. A later Avengers character guide is also held for the same reason.

For maintainers: the fourteen-title MCU Prep inventory now records four ranked follow-ups and six
blocked entries. WandaVision keeps its eleven headed picks and current source digest, but West Coast
Avengers #42-45 and #47 are unavailable. The Avengers character pick stays blocked on Hawkeye (2012)
#23, because the configured series currently ends at #22.

### Added the final sequential historical Marvel event guides

In plain English: The Hunt for Xavier and Magneto War are now available as complete historical
reading guides. They add 14 issues in source order, bringing the catalog to 134 reading lists, and
nothing you have saved is changed.

MC2 and Apocalypse: The Twelve were not shortened. Their complete 224-row and 49-row source
sequences remain preserved while 17 and 4 exact issues are missing from the configured metadata.
Eighth Day was already available and was not published twice. Marvel 2099 and Second Clone Saga
remain deferred for separate review.

For maintainers: two frozen packets, exact mappings, and complete relationship reports bind all 14
selected rows. The reports cover 266 current-library and selected-peer comparisons, all with no
shared issue. The maintained pre-Maximum Security sequence is now exhausted.

### Added four complete historical Marvel event guides

In plain English: Time and Time Again, Phalanx Covenant, Operation: Zero Tolerance, and Spider-Man:
Identity Crisis are now available as complete historical reading guides. They add 45 issues in their
source order, bringing the catalog to 132 reading lists, and nothing you have saved is changed.

Road to Vengeance: Missing Link, Siege of Darkness, Age of Apocalypse, Over the Edge, Onslaught Saga,
and Heroes Reborn were not shortened to fit this release. Six complete blocker records preserve all
210 source rows and name the 16 exact issues missing from the configured metadata. Marvel 2099 and
Second Clone Saga remain deferred for separate review, and the historical program is paused at MC2.

For maintainers: four frozen packets, exact mappings, and complete relationship reports bind all 45
selected rows. The reports cover 524 current-library and selected-peer comparisons. Phalanx Covenant
is the one centrally approved subset; all 523 other relationships share no issue.

### Added three more complete historical Marvel event guides

In plain English: X-Cutioner's Song, Mys-Tech Wars, and Fatal Attractions are now available as
complete historical reading guides. They add 23 issues in their source order, bringing the catalog
to 128 reading lists, and nothing you have saved is changed.

For Love Nor Money, Maximum Carnage, Infinity Crusade, and Blood and Thunder were not shortened to
fit this release. Four complete blocker records preserve all 80 source rows and name the 19 exact
issues missing from the configured metadata. Marvel 2099 is the next historical guide in the queue.

For maintainers: three frozen packets, exact mappings, and complete relationship reports bind all
23 selected rows. The reports cover 381 current-library and selected-peer comparisons, all with no
shared issue.

### Added four more complete historical Marvel event guides

In plain English: X-Tinction Agenda, Operation: Galactic Storm, Dead Man's Hand, and Rise of the
Midnight Sons are now available as complete historical reading guides. They add 46 issues in their
source order, bringing the catalog to 125 reading lists, and nothing you have saved is changed.

The Infinity Gauntlet and Infinity War were not shortened to fit this release. Their complete 51-row
and 52-row source sequences remain preserved while one and 14 exact issues are missing from the
configured metadata. Acts of Vengeance remains separately blocked on Web of Spider-Man #62 and #63.
X-Cutioner's Song is the next historical guide in the queue.

For maintainers: four frozen packets, exact mappings, and complete relationship reports bind all 46
selected rows. The reports cover 496 current-library and selected-peer comparisons, all with no
shared issue. Two durable blocker records preserve every one of the 103 held source rows and name
each unresolved issue.

### Browse publication ages on year timelines

In plain English: Silver Age, Bronze Age, Copper Age, and each populated Modern subperiod
now place their Reading Lists beside the years they begin. Internal years with no published
list stay visible, while Modern Age remains the gateway to its subperiods and Golden Age keeps
its honest empty page. Nothing you have saved is changed.
For maintainers: canonical and publication timelines share one configurable chronology renderer
with route-scoped identities, explicit heading and card contracts, and content-derived year bounds.
Browser proof covers both hosts together, including age-route reports and narrow layouts.

### Moved active planning out of the repository documents

In plain English: nothing in the app or anything you have saved is affected. Work still waiting to
be done now has one Issue each and a shared planning view, while the old backlog remains available
as a read-only history of what shipped, what was declined and why.

For maintainers: routine changes can use Direct or Lean workflow depth, new phase evidence stays
local, the publication gate rejects force-added session artifacts, and GitHub collapses only the
four explicitly derived output paths. The active Project carries 22 migrated work items and the
repository documents now link to it.

### Added four complete historical Marvel event guides

In plain English: The Evolutionary War, Inferno, Atlantis Attacks, and Days of Future Present are
now available as complete historical reading guides. They add 71 issues, preserve each source
sequence, and credit Comic Book Reading Orders. The catalog has since reached 128 reading lists in
this Unreleased build, and nothing you have saved is changed.

Acts of Vengeance was not shortened to fit the release. Its full 70-issue source order is preserved,
but Web of Spider-Man #62 and #63 remain missing from the configured metadata. The following
historical batch starts with X-Tinction Agenda.

For maintainers: four frozen packets, exact mappings, and complete relationship reports bind all 71
selected rows. The reports cover 480 current-library and selected-peer comparisons, all with no
shared issue. Days of Future Present now resolves its former blocker exactly as issue 12360.
### Added three exclusion-aware historical Marvel event guides

In plain English: Wraith War, Secret Wars II, and Mutant Massacre are now available as selected
historical reading guides. They add 58 issues, keep the source sequence, and clearly name the
31 nonessential tie-ins omitted because they are not discoverable through Marvel Unlimited. The
catalog now has 117 reading lists, and nothing you have saved is changed.

For maintainers: the release conserves all 89 source rows as 58 retained rows plus 31 exact,
guide-scoped exclusions. Three frozen packets, mappings, and complete relationship reports bind the
decision without inventing metadata or treating an omitted issue as unavailable.

### Added three more historical Marvel event guides

In plain English: Marvel Super Heroes Secret Wars, Fall of the Mutants, and Kraven's Last Hunt are
now available as historical reading guides. They add 48 issues from 1984 through 1992, retain the
source order, and credit Comic Book Reading Orders. The catalog now has 114 reading lists, and
nothing you have saved is changed.

Wraith War, Secret Wars II, and Mutant Massacre were not shortened to fit the release. Their missing
ROM, Micronauts, and Power Pack metadata is recorded so those guides can be researched without
guessing or silently dropping an issue.

For maintainers: the fixed batch-three release binds three current source packets, 48 exact metadata
rows, and 339 complete-library and selected-peer comparisons. Five reviewed subset or partial
relationships are explicitly approved; every other relationship remains none.

## 1.4.0

### Polished the ways to discover Reading Lists

In plain English: Home and Browse now use the shorter action headings Explore and Discover More.
The movie and streaming companion area is now named MCU Prep, and its cards stay the same height
as the other discovery choices. Nothing you have saved is changed.

### Added five more historical Marvel event guides

In plain English: Original Clone Saga, Phoenix Saga, Dark Phoenix Saga, Days of Future Past, and
Contest of Champions are now available as five more historical reading guides. They add 35 issues
from 1974 through 1982, retain the source order, and credit Comic Book Reading Orders. The catalog
now has 111 reading lists, and nothing you have saved is changed.

For maintainers: a third fixed historical release binds the shared timeline digest, five source
labels, 35 exact metadata rows, and current full-library reports. Seven reviewed overlaps are
explicitly approved for the X-Men and Marvel Multiverse guides; every other relationship remains
none. The prior historical releases were regenerated against the current catalog and retain their
separate compatibility contracts.

### Added five early historical Marvel event guides

In plain English: Timeline now begins with Reed Richards and Sue Storm's Wedding, then adds
Kree-Skrull War, Thanos War, The Night Gwen Stacy Died, and Avengers/Defenders War. Together the
five guides contain 32 issues from 1965 through 1974. Each card credits Comic Book Reading Orders
and links to the exact source page and section followed. The catalog now has 106 reading lists, and
nothing you have saved is changed.

For maintainers: the 58-entry historical inventory now records ten shipped guides, 44 ranked
candidates, two metadata blockers, one absorbed event, and one provenance blocker. Five reports
cover 101 comparisons each. Of their 505 relationships, the only non-none result is Kree-Skrull
War's centrally approved nine-issue subset of Essential Avengers. The original five-guide release
retains its defaults, IDs, evidence, and compatibility checks.


### Added MCU Prep companion guides

In plain English: Home and Browse now offer MCU Prep as a category. Opening it shows four
comic guides chosen to accompany Doctor Strange: Multiverse of Madness, Spider-Man: No Way Home,
Marvel multiverse stories, and What If?. Together they add 43 issue picks. Each guide says when the
source named only part of a broader recommendation, and nothing you have saved is changed. The
catalog now has 101 reading lists.

For maintainers: a fourteen-title inventory preserves the full user priority order while this
release advances only the first four. Four frozen packets resolve 43 exact, release-wide unique
rows. Each 100-comparison report covers the 97-list pre-publication library and the other three
release peers. Central review approves two Doctor Strange partials and the two-issue Marvel
Multiverse subsets of both Claremont paths. Exact duplicates remain unapprovable. Installed Edge
passed 184 assertions across 19 scenarios, including the populated category, child-route focus,
four-card source order, and one-column narrow layout. The README overview now avoids live catalog
counts and shows current Home and Avengers Disassembled views captured from clean current main with
cover art off.

### Gave Home a comic-book welcome

In plain English: Home now opens with a centered Electric Blue comic-style RECAP PAGE! title and the shorter invitation
"Browse. Choose. Read." The metadata credit now shares the footer line with the fan-project notice
and disclaimer link. Nothing you have saved is changed.

For maintainers: the app name is now the stable Home heading, while returning-reader content keeps
its own Continue reading heading. The combined footer wraps only when the screen is too narrow for
one line. The title has separate dark and light fills, a white ink outline in both themes, and a
system-colour fallback in forced-colour mode.

### Preserved repeated source references without repeating comics

In plain English: Reading Lists still show each comic once, even when the guide they follow names
that comic in more than one collected range. Nothing in your saved progress or any existing reading
sequence changes.

For maintainers: frozen source evidence records every later occurrence with its exact source position
and first-occurrence row. Both providers share validation and approval re-derives positions and counts.
Groot now records 84 occurrences while retaining 76 issues; its refreshed 96-comparison report adds
the factual 25-issue partial relationship with Star-Lord.

Iron Man remains deferred. Its repeated references are representable, but nine source-required
issues are absent from the configured metadata contract, so no shortened guide or replacement issue
was published.

### Added the complete Star-Lord character guide

In plain English: the Character spotlights shelf now includes a complete Star-Lord guide. It follows
all 99 source-defined issues from Marvel Preview #4 through Old Man Quill #12, including every issue
it shares with the separate Rocket Raccoon and Groot guides. The catalog now has 97 reading lists.
Nothing you have saved is changed.

For maintainers: this is the separately prioritized rank 15 release. A fresh 96-comparison report
records no exact or subset duplicate and four approved partial relationships: 25 issues each with
Rocket Raccoon and Groot, 7 with War of Kings, and 1 with Infinity Countdown and Infinity Wars. All
99 rows resolve exactly in source order and are bound to fresh source, packet, mapping, library, both
peers, report, approval, and authoring evidence.

### Added browsing by Marvel publishing age

In plain English: Home now offers Modern Age as a compact way into seven populated periods, from
Early Modern through the current era. Each period opens its own page with the
matching Reading Lists, including lists from different kinds of shelf when their dates belong
together.

Golden, Silver, Bronze and Copper have their own destinations but stay out of Home until the catalog
has matching dated content. Timeline is now named Modern Timeline, and its existing address
still works. Nothing you have saved is changed.

For maintainers: one registry defines five publishing ages and seven Modern subperiods. Half-open
year ranges give every transition year to the later period, dated stories select independently of
canonical shelves, undated stories are excluded, and empty categories remain directly routable but
hidden from gateways.

### Turned Home and navigation into reading hubs

In plain English: Home now asks how you want to read instead of placing every Reading List on one
long page. Browse offers the same category choices on its own page. Modern Timeline, Storylines and
Character spotlights are equal choices, and future categories stay hidden until content is ready.

Continue reading and Your Reading Lists still come first when you have saved progress. The featured
recommendation, catalogue filters and full card wall have left Home; those details remain on the
dedicated browse screens.

The sidebar now stays short as the library grows. It shows one active Continue reading choice plus
Library, Browse and Add. Saved lists and individual ways to browse or add are grouped on those hub
pages instead of becoming more sidebar rows. Nothing already saved is changed.

Opening an existing Reading List from Preview now closes Preview instead of leaving it over the
reading screen. Screen readers also hear when category and publishing results finish loading.

For maintainers: one renderer supplies the Home and Browse gateways, hub children keep direct
addresses, and each child selects its parent in the rail. The category registry remains independent
from the canonical three-shelf partition.
### Added the complete Groot character guide

In plain English: the Character spotlights shelf now includes a complete Groot guide. It follows all
76 source-defined issues from Tales to Astonish #13 through Groot #4, including every issue it shares
with the separate Rocket Raccoon guide. The catalog now has 96 reading lists. Nothing you have saved
is changed.

For maintainers: this is the separately prioritized rank 9 release, not an extension or reduction of
Rocket. A fresh 95-comparison report records no exact or subset duplicate and three approved partial
relationships: 4 issues with Annihilation: Conquest, 41 with Rocket Raccoon, and 7 with War of Kings.
All 76 rows resolve exactly in source order and are bound to current source, packet, mapping, library,
peer, report, approval, and authoring evidence.

### Added five historical Marvel event reading guides

In plain English: Timeline now reaches back before Maximum Security with five compact event guides:
Muir Island Saga, Midnight Massacre, Bloodties, Child's Play, and Eighth Day. Together they add 23
issues from 1991 through 1999. Each card credits Comic Book Reading Orders and opens the exact page
followed. The catalog now has 95 reading lists, and nothing you have saved is changed.

Two smaller source pages are not shortened to make the release. Days of Future Present and Countdown
remain blocked because the metadata snapshot cannot represent every issue they name.

For maintainers: a separate CBRO inventory preserves all 58 timeline entries before Maximum Security,
including blocked, absorbed, subset, alternate-universe, and deferred states. Five frozen packets bind
the exact provider, page bytes, 23 source rows, mappings, complete 90-list and four-peer reports, and
central approvals. All 470 relationships are none. Existing CBH packets retain their original defaults
and data paths.

### Added Rocket Raccoon complete character guide

In plain English: the Character spotlights shelf now includes a complete Rocket Raccoon guide. It
follows 75 issues from Tales to Astonish #13 through Guardians of the Galaxy Annual #1 in the source's
order. The catalog now has 90 reading lists. Nothing you have saved is changed.

For maintainers: the frozen 75-row source boundary resolves exactly with no unmatched or ambiguous
issues. Its report covers all 89 pre-publication readings and centrally approves three partial
relationships, sharing 10 issues with Marvel Fresh Start Avengers, 10 with Scarlet Witch Best Of, and
7 with War of Kings. Groot, Star-Lord, and Thanos remain deferred with their accepted boundaries intact.

### Added Character Spotlight guide filters

In plain English: Character spotlights can now be narrowed to Best of selections or complete guides.
All remains the default, and the grouped X-Men readings, Doom primer, and Essential Avengers remain
there without being given a label that does not fit them. Search, saved progress, and every existing
card are unchanged.

For maintainers: all twelve character readings now carry one validated editorial classification.
Five are Best of, three are complete guides, and four remain under All only across three stories.
Grouped readings must agree, generated data preserves the value, and unknown runtime values match no
subset.

### Added Phalanx and Phoenix character spotlight reading guides

In plain English: the Character spotlights shelf now includes complete guides for the Phalanx and
Phoenix. The Phalanx guide follows 28 issues from the New Mutants through Legion of X, while the
Phoenix guide collects 53 issue-specific picks through Immortal X-Men. The catalog now has 89
reading lists. Nothing you have saved is changed.

For maintainers: two frozen packets resolve 81 exact, peer-disjoint rows with no unmatched or
ambiguous issues. Each guide was compared with all 87 pre-publication lists and the other selected
guide. Phoenix has no overlap. Phalanx has two approved partial relationships, each sharing the
same eight Phalanx Covenant issues with a broader X-Men reading.

### Added the White Tiger character spotlight reading guide

In plain English: the Character spotlights shelf now includes Ava Ayala's complete White Tiger
reading guide. It follows 82 issues from Avengers Academy #21 through Marvel's Voices: Community #1,
credits the exact Comic Book Herald guide used, and keeps the source's 2021 label beside Marvel's 2022
publication record. The catalog now has 87 reading lists. Nothing you have saved is changed.

For maintainers: one frozen 82-row packet resolves with no unmatched or ambiguous issues. A complete
comparison with the 86-list pre-publication catalog records four approved partial relationships and
no exact or subset duplicate. The maintained 128-identity character inventory leaves every other
candidate deferred, excluded, or blocked.

### Added twenty more Marvel event and crossover reading orders

In plain English: the catalog now has 86 reading lists. Twenty new guides carry the event sequence
from Marvel Generations through Sins of Sinister, including Spider-Geddon, War of the Realms,
Absolute Carnage, Devil's Reign, and Judgment Day. Every card credits Comic Book Herald and opens
the exact guide followed. The Timeline gives the 2021 to 2024 stories their own named period instead
of leaving them unplaced. Nothing you have saved is changed.

One World Under Doom is not shown as a shortened or incomplete list. Its current checklist repeats
one issue and names at least ten issues the app's metadata source does not yet carry, so it remains
blocked until the full order can be represented truthfully.

For maintainers: 20 exact mappings preserve 436 ordered issue rows and add 422 issue identities not
already represented by the catalog. Three partial relationships received stronger-model approval:
Hunt for Wolverine shares one issue with Infinity Countdown and Infinity Wars, War of the Realms
shares 11 with the broader Thor best-of guide, and Judgment Day shares two with X of Swords. Secret
Empire, Empyre, and One World Under Doom retain evidence-backed terminal blockers.

### Made future Comic Book Herald additions use one frozen candidate packet

In plain English: adding another source-backed reading order no longer starts with editing the large
program that prepared every earlier batch. A maintainer can now freeze one candidate, give its issue
mapping to a bounded worker, and require a central overlap decision before anything is published.
This changes no reading list in the app, and nothing you have saved is affected.

For maintainers: canonical SHA-256 digests bind the frozen packet, resolved mapping, complete live
library, mapped peers, factual relationship report, and central approval. Exact duplicates stop;
either subset direction needs explicit central approval; partial overlap needs human or
stronger-model authority. Named preparation and authoring preserve every legacy batch, add no runtime
dependency, and are covered by nine focused semantic cases in the existing test files.

### Finished the UX simplification across browsing, search and the library

In plain English: the five ways to add issues now open as five separate screens instead of five
parts of one long page. Search issues remains the first stop and now groups the same choices the
navigation offers: browse by series, creator, character or reading guide, then paste a list or add
an issue by hand. The paste screen shows a real two-line checklist, and the optional Marvel
Unlimited address on hand entry stays out of the way until it is needed.

The first-run Home screen now opens with the shorter "Start Here" heading and no sentence explaining
the choices underneath it. The featured journey uses its right side for commitment facts and
actions instead of leaving that part of the card empty.

The navigation now treats named Reading Lists and the three views of saved progress as one My
Library group. Reading List is the product-facing name throughout headings, controls, empty states
and previews. On the front page, saved lists form compact tiles rather than page-wide bands, and
the single suggested starting point stops growing once its content has enough room. At the width
shown in the owner review, three saved orders sit in three columns instead of three full-width rows.
Continue reading now stands on its own without a sentence restating what it means, and its panel
uses the same bounded width. The three discovery groups also stand on their names without borrowing
the boxed era-break treatment or its explanatory paragraph from the dedicated browse screens.

Standing explanations have also been reduced across the rest of the app. Browse screens now stand
on their headings, Timeline keeps only its useful era context, and Add screens show one compact
destination inside the card where work happens. Progress methodology, manual-lookup privacy detail,
and name-index mechanics remain available through disclosures. Library uses compact sort labels,
Settings controls no longer repeat themselves, and the reading shelf reports only its issue count.
Safety, recovery, attribution, legal, empty-state, and destructive-action copy remains visible.

Timeline, Storylines and Character spotlights now use cover-led cards with one sentence, an issue
count and the actions needed to choose. Timeline now runs vertically through era milestones, year
groups and the cards published in each year. Empty years remain as small ticks, and the active year
stays beside its cards while scrolling. Storylines groups its cards by decade. Full descriptions,
reading choices, path details and source details remain available through compact disclosures or
Preview. Year labels no longer touch the circles beside them, and collapsing the sidebar keeps its
navigation icons visible while the destination list remains scrollable.

Home now keeps every Reading List card the same height. Path position and beginner suitability sit
as compact labels on the cover, while a story with multiple versions puts the option count in its
existing preview action. Nothing already saved is changed, and the previous combined Add address
still opens Search issues.

For maintainers: the five Add routes keep independent history and selected-navigation state, with
the legacy route canonicalised to issue search. The Timeline chronology derives 21 years from the
46 event stories and keeps 5 empty internal years visible. The three browse screens render 46, 6
and 7 safe cover-led cards; full
descriptions and variant selection remain in the existing preview dialog. Storylines derives the
2000s, 2010s and 2020s bands from its current data. The Timeline renders 4 era milestones,
16 populated year groups and 5 empty-year ticks; its year label moves above a one-column grid at
700px and below. All 59 Home cards now measure 273px at both
1280x900 and 2048x900, replacing the previous 273px to 397px range without restoring the 1,152px
of empty card space. Saved-order tiles are bounded at 384px, producing two columns at 1280px and
three at 2048px, while the first-run feature caps at 1,152px on the wide view and still fills the
available 964px at 1280px. The repaired Edge harness passes 145 assertions across 16 scenarios,
and all 36 targeted regressions are detected by the mutation proof.

Review follow-up restored a visible focus ring when navigation moves keyboard focus to a screen,
brought empty-year labels back above the text contrast threshold, and made their
screen-reader wording real text rather than a label on a generic element. Legacy Add links now
resolve before rendering, series and creator indexes warm on every route into those screens, and
the browser harness holds the Timeline reset, scroll and focus behavior.

### Said each thing once, in the words a reader already knows

In plain English: the same button had two names. Pressing it on a picture card on the front page said
"Add to library" and pressing it on a row on a browse screen said "Import", and both did exactly the
same thing, which is copy one of the bundled reading orders into your own library. Nothing is
imported from anywhere and nothing leaves your machine, so it is called "Add to library" in both
places now. The two browse screens were renamed for what is on them rather than how they were put
together: "Browse by era" is now "Timeline" and "Line-wide reading lists" is now "Storylines". Two
of the ways to add issues were renamed for the same reason, so the one that searches now says "Find
a series" and the one that takes text you paste says "Paste a reading list".

The screens themselves say a great deal less. Every row on every browse screen used to print who
put the order together, where it came from and when it was copied, in small grey text, forty-six
times over on one screen. That is now a "Source" line you can open on the one order you are
curious about, and it is still findable by searching the page. The sentence under each screen's
title repeated the description the front page already gives, so it is one short line now. The
three search buttons became a magnifying glass, since the box beside each one already says what it
searches. The strip at the very bottom of the front page offering a second way to start an empty
list is gone, because that way is permanently in the navigation strip anyway. The one thing that
got louder is the period headings on the Timeline screen: they now sit in a band of their own, so
scrolling past forty-six rows tells you when the period changed.

Two things were deliberately left as they were. The note saying that nothing is sent anywhere until
you press the button stays word for word, because it is a promise rather than a hint. And the box
for a Marvel Unlimited address stays, even though it was asked to go, because the form it sits in
exists for issues published after the built-in data ends, and for those there is no other way to
give the app a working link.

Nothing you have saved is affected, and no reading order, filter or setting was removed.

For maintainers: measured in Edge at 1280x900 against `main`, on the shipped catalogue. Visible
words fell on every screen touched: Timeline 2,833 to 2,205 with paragraphs 100 to 54, Storylines
692 to 611, character spotlights 1,128 to 1,031, the add screen 79 to 67, the landing page 3,566 to
3,548. Small-font nodes fell from 267 to 207 on Timeline. Controls reading "Import" went from 46, 6
and 7 on the three browse screens to 0; the one remaining "Import" is the paste form's own submit,
which parses text rather than adding a bundled order. The two names were one string typed twice and
are now one binding, so the row handler and the card handler cannot drift again. The three rail
subtitles were removed from the shelf table as well as from the markup, because no renderer had
drawn that field since the rail was rebuilt, so it declared copy that reached no screen. Provenance
is a `<details>` rather than the hover tooltip that was asked for: a tooltip reaches neither the
keyboard nor a touch screen, and Chromium opens a closed disclosure for find-in-page, so the words
stay findable. Each summary is named for the order it belongs to, since 46 controls named "Source"
is a list nobody can navigate. The icon buttons keep a 44px target, a `title` of "Search" and a
fuller accessible name each. Era bands went from weight 600 and no fill to weight 700 with a fill,
an outline and a 3px accent edge. Card heights are unchanged and the 125px spread across the 59
landing cards is filed as BL-194 with both attempted fixes costed and rejected there: clamping the
path sentence to one line recovered 19px and truncated nine of ten sentences mid-word, and
reserving two lines each for the title and description made the spread worse, 125px to 145px.
Details in BL-192 and BL-193, with the remaining requests filed as BL-194 through BL-197. The
browser harness was run against `origin/main` and against this branch: 109 assertions pass and 10
fail in both, the same 10 by name, so this change regressed nothing there and the standing failures
are filed as BL-198.

### Put every reading order on the front page, and gave each kind of reading its own screen

In plain English: the front page used to show twelve reading orders as picture cards and then offer
a button reading "See all 59 reading orders", which took you to a different-looking screen where the
same orders were plain rows. Asking for more of what you were looking at gave you something else,
which was the complaint. The front page now shows all fifty-nine straight away, as cards, and the
button is gone because there is nothing left behind it. The browse screens keep their list layout on
purpose: a list is how you read an index, and it is the only place that shows how deep an order goes,
who put it together, and the choice between reading it in full or in brief. Those screens are also
now three rather than one, so events, whole-line reading lists and single-character selections are no
longer shuffled together. One reading order changed shelf: the Essential Avengers selection is a
best-of the team's whole history rather than a moment in it, so it now sits with the other
character selections and no longer claims to belong to 1963. One consequence of splitting the
catalogue is that the ten stops of the bundled reading path no longer sit on one screen, so the note
telling you which order to read next is now a link on the two steps that change screen, and it
clears anything you had typed or filtered on the screen it takes you to, so the order it named is
really there when you arrive. The path's own name, printed on every step, now links back to the
first one for the same reason, on the steps that sit on a different screen from where the path
begins. Neither adds a word to the screen. Nothing you have saved is affected.

For maintainers: measured in Edge at 1280x900 with the cache disabled, the landing grid renders 59
cards where the cap allowed 12, in three groups, on a page 8,178 pixels tall. The shelf card's cover
image was the one image in the app with no `loading` attribute, so it fetched eagerly; with it added
the landing page issues 12 cover requests on first paint, against 59 measured with the attribute
taken back off. The page therefore went from 12 orders to 59 while asking the network for the same
number of covers. The catalogue is three routed screens holding 46, 6 and 7 stories, a complete
partition of the 59 held by a test that fails if any story reaches two screens or none. Era grouping,
screen membership and the modern-era boundary all come from one table, so adding an era is one row.
Eras declare closed bounds at both ends; a story matching none renders in a fallback section that
draws only when it has rows and claims no year range, and fails the build naming itself. Each era
heading prints the span its own rows cover, which is the early warning that a label has gone stale.
Row headings take their level from the screen, so the two screens without era heads no longer skip
from h1 to h3. The one bundled reading path crosses a screen at 2 of its 9 hops, so "Next" renders
as a hash link on those two and as plain text on the other seven, where the next stop is already
further down the same screen. Following one resets the destination's query and facet before the view
draws, because a screen holding a search from an earlier visit can be showing rows without showing
the one the link named: `x-men` on the era screen leaves 23 of its 46 rows and drops the first
crossing's target. A stop now carries the screen it is drawn on, resolved from the whole catalog, and
three tests hold that every stop is listed on the screen its own link names. The path name links to
the head of the path through the same function, which returns nothing when the stop is drawn on the
screen already being read, so the boundary and the arrival exist once rather than twice: 9 linked
names against 2 linked "Next"s, none on the landing page or the spotlights because both draw stop 1,
4 on the era screen and 5 on the line-wide lists. That is more link surface than the backward badge
that was costed and declined, on 9 rows against 2, and no more text, which is what was being
optimised. One row carries both, and its accessible name says where it goes without printing it.
Details in BL-189, with the deferred pre-modern screens in BL-190 and the path links in BL-191.

### Made the screens quieter and easier to scan

In plain English: the screens said too much. The settings page has been rebuilt so each choice is
one row with its control beside it and a single line of explanation; every longer explanation is
still there, one click away, and not a sentence was removed. The reading page used to tell you how
far through an order you were in five different places at once, twice of them the same number
subtracted from itself, and now says it once. The navigation strip down the left no longer pushes
settings, about and the connection status off the bottom of the screen. The three pages that can be
empty now offer the button they used to describe in words. Text sizes across the whole app come
from one small set rather than being picked one at a time, so headings and body text stop
disagreeing by a fraction of a pixel. Two smaller repairs came out of reviewing the work: the
keyboard highlight on the left-hand strip was being cut off at the edges, and the reading page's
progress circle had stopped saying that the numbers were about issues you had read, which mattered
to anyone using a screen reader. Nothing you have saved is affected.

For maintainers: 107 of 108 declared font sizes now resolve through a six step scale, taking the
landing page from 15 distinct computed sizes to 5. The settings view went from 383 words to 227
with every sentence preserved behind a disclosure. The reading view's header subtitle went from 543
characters to 19 and the order description moved to its own disclosure. The rail is now a fixed
column with a scrolling middle and a pinned foot, measured at 900px of content in a 900px viewport
where it was 991. The catalog's import buttons are outlines, taking the page from 59 filled accent
buttons to none and matching the rule the card grid already applied. The progress and library empty
states gained an action; the progress view withholds its counting methodology when it has no
figures. Structural tests for heading levels, group labels, binding ids and the privacy copy
extraction all pass unchanged, and two tests were added to hold the new empty-state action: one for
its shape, one that its destination is a view the rail can reach. Review then found three defects
and all three are fixed here: the reachability test's hand-written allow-list held three names that
are not views and omitted two that are, so it now reads the sections out of the markup; the ring's
accessible text regained the verb, since the circle is `aria-hidden` and those two spans are the
whole spoken statement; and the rail's focus ring is drawn inside the button, because the pane is a
scroll container and padding it cannot help a full-width button. That last one is not a regression,
measured as 13 of 13 controls clipped under the arrangement this replaced. Details in BL-187.

### Added ten more modern Marvel crossover reading orders

In plain English: the catalog now follows Minimum Carnage, X-Termination, The Enemy Within, Battle
of the Atom, Revolutionary War, and The Trial of Jean Grey before moving forward to Monsters
Unleashed, Venomverse, Infinity Countdown and Infinity Wars, and Marvel Damnation. Every new card
credits Comic Book Herald and opens the exact page or named section followed. Nothing you have saved
is changed.

For maintainers: the batch adds 128 distinct issues across ten exact mappings. The source evidence
keeps Minimum Carnage at six issues, Venomverse at its 11-issue core, Infinity at the 46 explicit
issue-by-issue rows, and Damnation at 15 issues. All 650 comparisons against 56 existing orders and
nine batch peers report no shared issue. The eight Monsters Unleashed tie-ins retain `1.MU` in
both their displayed titles and source numbers even though Marvel metadata represents them as `1.1`.

### Added ten more Marvel event and aftermath reading orders

In plain English: the catalog now carries the X-Men from the aftermath of Messiah Complex through
Manifest Destiny, Nation X, Curse of the Mutants, Age of X, Schism, and Regenesis. Wolverine Goes to
Hell, Doomwar, and Spider-Island fill three more gaps. Every new card credits Comic Book Herald,
opens the exact source page, and names the section when several guides share that page. Nothing you
have saved is changed.

For maintainers: the batch adds 200 distinct story issues across ten exact mappings. Manifest
Destiny's anthology material resolves to five numbered issues, Regenesis records and removes one
repeated Uncanny X-Men #3, and Spider-Island records its non-story Spotlight magazine as an excluded
source reference. All 550 comparisons against 46 existing orders and nine batch peers report no
shared issue. A source page plus its visible section is now the uniqueness key when a section is
present; ordinary pages remain unique by URL.

## 1.3.0

A flagship feature release that turns the tracker into Recap Page, expands the catalog from 26 to
46 reading orders, and redesigns every major reading workflow. This is a MINOR release because saved
data remains readable by the previous build. No migration is required: keep using the exact same
browser address, and export a backup as a routine precaution before replacing the old copy.

### A faster front door, with focused guides when you need the details

In plain English: the project page now gets a new reader from "what is this?" to a working tracker
in 118 lines instead of asking them to navigate an 849-line handbook. It keeps the product story,
privacy boundary, download, source startup, and safe upgrade path in one place.

Detailed setup, troubleshooting, maintenance, data authoring, and release procedures now live in
two focused guides. Nothing in the app or in saved reading progress is affected.

For maintainers: the release check now runs the actual v1.2.0 app, marks an issue read, and proves the
same order and nonzero progress survive the folder swap into 1.3.0.

### Added ten more early modern Marvel event reading orders

In plain English: the catalog now fills ten earlier gaps in Marvel continuity, starting with Maximum
Security and Planet Hulk, continuing through the modern cosmic events and the mutant Messiah story,
and ending with Second Coming and The Thanos Imperative. Every new card credits Comic Book Herald
and opens the exact guide section followed. Nothing you have saved is changed.

For maintainers: the batch contains 178 distinct issues across ten exact source mappings. Decimation,
Realm of Kings, and World War Hulk were blocked instead of guessed or duplicated, and Messiah War,
Necrosha, and Second Coming filled the three open slots in chronological order. All 450 comparisons
against the 36 existing orders and nine batch peers have zero shared issues.

### Dated evidence keeps the repository state it recorded

For maintainers: dated research, plans, and review records now resolve each evidence citation
against the commit that authored that line. Later code and documentation rewrites can move or
delete the original target without forcing a historical record to be rewritten or excluded from
the evidence check.

Current documents and new evidence still resolve against the tree being checked. Missing source
history, missing historical targets, and malformed ranges fail explicitly, and shallow clones are
directed to fetch full history. Nothing in the app or in saved reading progress is affected.

### One type and corner scale across the app, bigger click targets, and dialogs give focus back

In plain English: over many separate pieces of work the app had quietly collected 13 slightly
different text weights, 33 slightly different text sizes and 17 different corner roundings. Almost
nobody would name any one of them, but together they were why two buttons sitting side by side in
the same panel could have visibly different corners. Those now come from one small shared set, and
the two buttons match.

Six small controls were shorter than the 24 pixel minimum a target is meant to have, including both
of the buttons that delete things on the settings screen. All six are now tall enough to hit
reliably, which matters most if you use a touchscreen or have a less steady hand.

When you closed a confirmation box, with either the Escape key or the Cancel button, the app used to
drop you back at the top of the page. If you were working through a long list with the keyboard, or
listening to a screen reader, you lost your place every time. It now puts you back on the control
you opened the box from.

Nothing you have saved is affected, and nothing has moved on screen. Text sizes changed by at most a
sixth of a pixel, which was checked by comparing the measured position and size of every element on
every screen, before and after, rather than by eye.

### Added ten modern Marvel event reading orders

In plain English: the catalog now includes ten more event and crossover guides, from Secret War and
World War Hulk: Aftersmash through Axis, Spider-Verse, Apocalypse Wars, Clone Conspiracy, and
Inhumans vs. X-Men. Each card credits Comic Book Herald and links to the exact guide followed.
Nothing you have saved is changed.

For maintainers: the batch contains 238 distinct issues across ten exact source mappings. Twelve
earlier candidates were blocked rather than duplicated or guessed, and the final ten have zero
issue overlap with the existing catalog or one another. Vendoring produced zero unresolved rows,
placeholders, missing digital ids, missing covers, duplicate warnings, or count warnings.

### The settings screen is grouped, and each control confirms in its own place

In plain English: the screen for backing up and changing settings used to be one long stack of cards
with no grouping, so making a backup sat at the same level as a technical readout of how much space
the app was using. The screen is now sorted into four labelled groups, and backing up and restoring
comes first, because it is the thing worth finding quickly.

When you change a setting, the message confirming it now appears next to the control you used, in the
same card, instead of at the top of the screen where you might not see it. One knock-on of the old
shared message area is gone too: clearing the cache no longer wipes out a restore message you had not
finished reading.

The small status messages are now told apart by a shape as well as a colour, a tick, a triangle, a
cross or a dot, so they still read for you if your system is set to high contrast, where colour alone
is dropped.

Nothing you have saved is affected. Your reading progress is untouched, and every setting still does
what it did before; only the layout and the wording around it have changed.

### Adding issues now leads with search, and groups the other ways together

In plain English: the screen for adding issues used to show five ways to add, all folded shut and all
looking equally important, with searching for a title tucked in among them. Search is now open and
ready at the top of the screen, and the other four ways sit together lower down under a heading
"Other ways to add", each with a short line telling you what it is for before you open it.

When you search, the results now begin with a line telling you how many were found, how many are
already in your library, and which reading order they will be added to. Any issue you already have is
marked "Already in your library", so you are not left adding the same one twice. The series and
creator searches name the destination reading order now too, which they never did before.

Nothing you have saved is affected. Every way to add issues is still there and still works as before;
only their arrangement and the wording around them has changed.

### The library and progress views now show a summary before the rows

In plain English: the three screens that list what you have read now put a short summary above the
list, so you can see how much you have read without counting the rows yourself. Everything read is
now grouped by when you read it, under headings like Today and In the past week. The rows carry
small cover pictures, which makes an issue much quicker to recognise than a line of text. And all
three screens now use the full width of a wide monitor instead of staying in a narrow column.

Nothing you have saved is affected. Your reading progress is untouched. Only the way these screens
are laid out has changed.

### The reading screen tells you where you are, and fills the screen it is given

In plain English: the screen you use while working through a reading order now says how far along you
are in words. It used to draw a small ring and hide the actual figure in a tooltip, so you had to rest
the mouse on it and wait, and on a touchscreen you could not get at it at all. It now reads "0 of 8
read" with "8 to go" beneath it, in text, all the time.

The next issue to read is bigger and clearer. Its cover is about half again as large, the title is
larger, and the one button that matters, the one that opens the issue in Marvel Unlimited, is now the
biggest thing beside it. Marking it read stays where it was, and the link out to the issue's own page
is now drawn as a link rather than as a third button competing with the other two.

The strip of list housekeeping, renaming, notes, duplicating, exporting and deleting, is quieter. All
five are still there, still in the same order, and still reachable by keyboard, but they no longer look
as important as the reading buttons above them. The row of upcoming issues no longer cuts the last one
in half: it wraps onto a second line on a normal screen and stretches across a single line on a wide
one. The full order below is easier to run your eye down, with larger covers and a clear mark against
the issue you are on.

Nothing you have saved is affected, the filters, notes, availability marks and collected-edition
grouping all work exactly as before, and turning cover art off still works.

### Added the build-time Marvel continuity intake foundation

In plain English: the project now keeps a maintained inventory of 86 Comic Book Herald source records, resolves issue references deterministically, and emits overlap reports against shipped orders without adding a browser runtime dependency or shipping a new reader guide. Nothing you have saved is affected.

For maintainers: the intake foundation adds `scripts/data/cbh-modern-inventory.json`, the `cbh:resolve` and `orders:overlap` CLI commands, and focused tests that fail under the smallest protected revert before the resolver and overlap logic are accepted.

### The landing page now suggests where to start, and uses the whole desktop

In plain English: open the app for the first time and it names one reading order and offers to start
it, instead of showing nineteen and leaving the choice to you. It picks the shortest beginner-friendly
order in the catalog, tells you how many issues that is and roughly how long it takes, and offers a
look at the issue list before you commit to anything. The suggestion disappears the moment you have
answered the question yourself, whether that is by adding a reading order, by filtering, or by
searching.

The page itself now grows with the window instead of stopping at a fixed width, so a wide screen
shows four reading orders per row rather than three, and the cover art is larger. Pages that are
mostly words, such as the settings and the disclaimers, are unchanged: text that stretches across a
wide monitor is harder to read, not easier.

If you already have a reading order on the go, nothing about your home screen changes. Continue
Reading is still the first thing on it, and the suggestion is not shown to you at all. Nothing you
have saved is affected.

### The app has its own colour instead of a borrowed one

In plain English: the accent colour throughout the app is now the purple from its own icon rather
than a Marvel-like red. Red is kept for one job only, which is warning you that something is about to
be deleted or has gone wrong, so a warning now stands out instead of blending into the decoration.
Links are blue, finished and available things are teal, and cautions are amber.

All 88 colour combinations the project checks were measured against the readability standard in both
the light and the dark theme before this shipped. Nothing that used to be readable enough stopped
being so: 52 improved, 30 came down slightly, and none of them crossed the line. Five combinations
were already below the line before this change and still are, all of them shapes rather than words,
and one of those five, the tick drawn inside a ticked-off issue, is now fainter against its own
background than it was. That was already a known and recorded compromise and this change makes it a
little worse rather than introducing it. Two places outside the main stylesheet were still wearing the
old red: the small page that appears while a comic is opening, and the colour Windows paints around
the app window when it is installed. Both now match the rest. The high-contrast Windows mode and the
reduced-motion setting behave exactly as they did.

### Rebranded the app as Recap Page

In plain English: the app now has its own name and purple page icon instead of a Marvel-like red
tile. The home screen also says where its Marvel metadata actually came from.

Installed copies still look for the same Windows download, saved reading progress stays under the
same browser keys, and backups made under the old name still import. The repository moved with the
app, while old repository links continue through the host's redirects.

Microsoft Store reservation and listing work remains separate. Nothing is being submitted to the
Store as part of this change.

### Where the reading lists come from now records who has been asked, and what they said

In plain English: the project keeps a document explaining where every reading list came from. It now
also records who has been asked whether their work may be used, and what they answered. One site,
Comic Book Reading Orders, has said yes. Its condition is that each list built from it credits the
site and links back to the guide it follows, and it asked for two exceptions: its Marvel Master
Reading Order, and any reading order it keeps behind its Patreon.

Nothing has been built from that site yet, so this is permission for later work rather than a change
to anything you can open today. The same record notes that Comic Book Herald was asked the same
question a day earlier and has not replied, that the twelve lists already built from its guides were
built before the question was asked, and that the message offered to withdraw them if the answer
turns out to be no.

It also records why a third site was looked at and deliberately not written to: it publishes no terms
of use at all, its only way to reach the owner is a chat server where he does not take private
messages, and its crawler file turns away automated readers.

Nothing you have saved is affected, and no reading list changed.

For maintainers: a yes reaches only what the person saying it holds. This one covers that site's own
selection and arrangement of issues and stops there, so it closes none of the four open questions the
provenance document lists, and it says nothing about Marvel's own material.

### Recorded three naming and branding risks ahead of any app store listing

In plain English: nothing about the app itself changed, and nothing you have saved is affected. The
project's list of planned improvements gained three entries about how the app presents itself, all
written down after reading the actual rules rather than guessing at them.

The first is the app's icon, which is a red square with a white letter on it and is close enough to
Marvel's own logo to be worth redrawing. The second is the app's name, which is fine for a project
shared on a code-hosting site but sits awkwardly against both Marvel's published position on
third-party apps and the store's own rules about what a product may be called. The third is a line
on the home screen that credits Marvel using wording meant for apps that connect to Marvel's own
data service, which this app has never done.

None of the three is urgent while the app is downloaded as a zip file. All three matter before it
could ever be listed in a store, and they are recorded now so the reasoning does not have to be
worked out a second time.

### Settled on the name Recap Page, and wrote down what a rename would break

In plain English: the app will be renamed to Recap Page. Nothing about how it works changed here and
nothing you have saved is affected. The new name is not carried into the app yet, so this only
settles which name to carry.

The choice was deliberately left open before. What closed it was checking the two shortlisted names
against the United States trademark register instead of assuming. Pull List turned out to be
registered twice by Marvel, and one of those two sits in the same category a downloadable app is
listed under. Both were renewed about six weeks ago, so somebody is actively looking after them.
Recap Page returned nothing there at all, and nothing in the Windows store, the Android store or the
main code-hosting site uses it either. Registering a name is not a condition of publishing to the
Windows store, but using somebody else's registered name is grounds for being pulled from it, which
is why the check came first.

The second entry is about what a rename costs afterwards. The app asks a fixed web address once a
day whether a newer version exists. Renaming the project keeps that question answerable, because the
site forwards the old address to the new one. The download file the answer points at is named after
the project, though, and that forwarding does not reach inside it, so installed copies would be told
an update exists and then fail to fetch it. The fix is to leave that one filename alone, which is
much easier to know before the rename than after.

## 1.2.0

A feature release, and the one that makes every release after it reachable. Until now nothing in the
app ever said that a newer version existed, so a reader who downloaded it once stayed on that build
until they next happened to visit the repository. This is a MINOR because it adds features and
changes the interface while leaving saved data readable by the previous build. Upgrading needs no
backup and there is nothing to migrate. Reading progress is kept by the browser rather than inside
the app folder, so the old folder can be deleted once the new one has been opened.

### The app now tells readers when a newer release is available

In plain English: the app now checks GitHub once a day for the latest version number. If there is a
newer release, it shows a notice with a direct download link, a link to what changed, and a reminder
that reading progress is saved by the browser rather than in the app folder. Nothing you have saved
is moved or changed.

The check is on by default because otherwise the people who need the notice would never see it. It
can be turned off under Backup & settings, and the About screen still has a button for checking by
hand. The app never downloads, installs or replaces files by itself.

For maintainers: the release check is a small browser-side module with unit coverage for version
comparison, daily scheduling, failure handling and request shape. The real-browser harness now stubs
the GitHub release request, checks the notice and the explicit button, and includes aimed mutations
for the update journey.

Cutting this release also found a fault in that coverage. The comparison test named `v1.2.0` as the
newer release, so it passed only while the app had not reached 1.2.0, and the bump for this release
turned it red for a reason that had nothing to do with the comparison it guards. Both neighbours are
now derived from the shipped version, and the rewritten test was checked against a comparison made
lexical again to confirm it still fails when the behaviour breaks.

### A committed check now drives the upgrade that notice recommends

In plain English: the notice tells you that your reading progress is kept by the browser rather than
in the app folder, so replacing the folder keeps everything and the old one is safe to delete.
Nothing had ever tested that sentence, and it is the one standing between you and deleting a folder
you believe is disposable. It is now driven from end to end: one copy of the app saves a reading
order, that copy stops, a second copy takes over the same address, and the order has to still be
there and still be drawn on the screen. It is. Nothing about the app itself changed.

For maintainers: `npm run upgrade` installs two real copies of the app under the system temporary
directory, serves each with the real server on ephemeral ports, and makes ten assertions across the
swap. The last is a control that serves the same new copy at a second address and requires the
progress to be absent there. Without it the check would pass just as happily if progress were being
read out of the folder, which is the opposite of what the notice claims. `npm run upgrade:prove`
breaks four things on purpose and reports which assertion each one reddens, at four of four. Neither
is part of CI, for the same reason the browser check is not: both need Edge and a driver that is
deliberately not a dependency of this repository.

Writing it turned up a trap worth recording. Navigating to a URL that differs from the current one
only in its fragment is a same-document navigation, so the browser moves the address and re-runs
nothing. The first version of the check swapped the served directory and then navigated by fragment,
so the code still in memory was the old copy's. It reported the old version number after the upgrade
while every storage assertion passed, which reads as a serious finding about the app and was in fact
a check that had never once loaded the new copy.

### A shortcut into Marvel Unlimited was investigated and ruled out

In plain English: another fan project links its reading lists into Marvel Unlimited using a kind of
issue address this app has never used, and it was worth checking whether that address was better
than the one we already use. It is not usable here. The service this app gets its issue information
from does not supply that address, and there is no way to work one out from what it does supply, so
the app could never build such a link for an issue you are actually reading.

Nothing about the app changed. Your reading progress is untouched, and the button that opens an
issue in the reader works exactly as it did.

The reason this is written down at all is so nobody spends the afternoon on it twice. The project's
list of planned improvements now carries the question, the measurements that answered it, and two
early readings of the evidence that turned out to be wrong when the numbers were taken.

For maintainers: filed as a parked, dropped item with its measurements recorded inline rather than
by reference, because the working notes behind it are session evidence and stay on the machine that
wrote them. It carries no score; it was closed by measurement before it reached scoring.

### Record a way of counting a file's lines that quietly comes up short

In plain English: nothing about the app changes, and nothing you have saved is affected. This adds a
warning to the notes that contributors work from.

The project checks that every reference to a line of code still points at what it claims, so when
code moves, those references have to move with it. Working out how far each one shifted is sometimes
the only check available, because the report printed at the end cannot show a reference that has
slipped by a single line.

The most natural way to ask this computer how long a file is turns out to ignore every empty line in
it, so on a large file it answers a few hundred short and never suggests anything is wrong. The
notes now say so, name two ways of asking that answer correctly, and record two details found while
measuring it: a line of spaces is counted while a truly empty one is not, and the same tool is right
when handed the whole file at once rather than a line at a time.

It was caught by comparing two independent ways of measuring the same shift, which these notes
already ask for, rather than by anyone noticing that a number looked wrong.

### The message left after deleting a reading list can now be closed

In plain English: deleting a reading list puts a message at the top of every screen offering to put
it back, and until now nothing made that message go away except taking the offer. Delete something in
the morning and the banner was still there in the afternoon. There is now a "Dismiss" button next to
"Undo delete", and pressing it clears the message for good.

The offer itself still lasts as long as it did, which is the rest of the session rather than a few
seconds. That was a deliberate choice and it stands: deleting the list you were reading moves you to
another screen, and a message that vanished after ten seconds would take the only way back while you
were still working out whether you wanted it. What changed is who ends it. Pressing "Dismiss" gives
up the undo along with the message, so the app will not raise it again later.

Every message this feature produces can now be closed, not only the one with the offer in it. Two of
the four just report something that already happened, and those had no button at all.

The fourth is the one shown when putting a list back fails. Its button says "Give up" rather than
"Dismiss", because at that point the copy held in the message is the only copy of the list left, and
closing it really does throw it away. A button that reads like tidying up should not quietly discard
something.

Nothing you have saved is affected, and your reading progress was never involved either way.

For maintainers: the committed browser check gains a scenario for this journey, and two mutations
that prove it can fail. One reproduces the notice as it shipped, with no way to close it; the other
closes the message without giving up the undo, which looks correct until the next screen paints the
message again.

### The readme now shows the catalog instead of only describing it

In plain English: the project page opens with a picture of the screen you pick a reading order
from, so you can see what the app looks like before deciding whether to download it. Nothing about
the app itself changed.

The shot is the catalog with no reading lists imported yet, which is what a new arrival actually
sees. Cover art is switched off before the page is opened, so the file cannot contain any comic
artwork; the catalog draws no covers either way, so the picture matches the app as it ships.

### The catalog shelf now says which half of it you are looking at

In plain English: the list of reading orders is now split under two headings, "The shared story" and
"Character spotlights", each with a sentence saying what it is for. Nothing moved. The list was
already in that order, because the orders that follow one character carry no start year and so
always sorted to the bottom, but nothing on the page ever said so and it read as an accident. Now it
reads as a choice: read the shared story in order, or pick a character you already like and start
there. Nothing you have saved is affected.

A heading with nothing under it is dropped, so filtering or searching the shelf down to one kind of
reading still names the kind you are seeing rather than leaving a bare heading behind.

For the same reason, the shared story's heading only mentions the "Start here" badge when the order
carrying that badge is one of the ones on screen. Filter the shelf down to events, or search it, and
the heading still says what the half is for but stops pointing at a badge you would not be able to
find.

The division deliberately keeps every stop of the numbered reading path on one side. The item that
asked for this change said the path ran through character runs; measuring the shipped catalog showed
it does not, and that the one creator run on the shelf is stop 8 of the path. Splitting it off as the
original wording implied would have cut the route in half. A test now holds the path inside one
section against the real catalog, so the mistake cannot be reintroduced quietly.

### Fill in a new issue's details from the Marvel Fandom wiki

In plain English: adding an issue by hand no longer means typing a title and getting nothing else.
There is a Look up details button beside the title box, and pressing it offers you the release date,
the page count and the creator credits for that comic, ready to be saved with it. It is there
because the comics database this app reads stopped in October 2025, so for anything published since
then the app has never had any of that.

Nothing happens until you press the button, and nothing is saved until you press Add issue. The
button sends the words in the title box to the Marvel Fandom wiki, a community site Marvel does not
run, and it sends nothing else: not your lists, not your progress, not your notes. It fetches no
pictures. The wiki's search is loose, so you are shown the matches and you pick the one you meant
rather than the app guessing.

Picking a match also fills in Marvel's own number for that comic, and that is worth more than it
sounds. Until now an issue you added by hand had no link at all to its official page on marvel.com,
because the tracker had no number to build one from. Now it does, and Read opens that page. To be
clear about what this is not: it does not open the comic in Marvel Unlimited. That still needs the
reader address you paste, which is a separate thing and unchanged.

If the details you looked up would land on a comic you already track, the tracker declines to add a
second copy of it and tells you which of your lists has it. Nothing you have already saved is
overwritten.

### Read the Marvel Unlimited book id off an address you paste

In plain English: you can now open a brand new issue in Marvel Unlimited from this tracker. Before,
you could add a 2026 issue by hand and tick it off, but the Read button could not take you to it,
because the source this app gets its issue data from stopped in October 2025 and there is nothing
newer in it to look up.

The way around it turns out to be sitting on your own screen. When you are reading something in
Marvel Unlimited, the web address in your browser ends in a number, and that number is how the
reader identifies the book. Paste that address into the Add an issue by hand form and the tracker
keeps the number, so Read takes you straight there afterwards. It works for anything Marvel
Unlimited has, including issues far newer than this app's own data.

A marvel.com address still works and still does what it always did, but for a recent issue it
cannot produce a working Read link, so the form now says which address to prefer and the
confirmation tells you which of the two you gave it. One thing has not changed: the availability
badge on a hand-added issue still reads as unknown, because that is a different piece of
information and the address you paste does not carry it.

Nothing you have already saved is affected, and nothing was uploaded anywhere to make this work.
The number comes from a page you were already looking at.

One detail changed after a review. An entry added from a Marvel Unlimited address no longer also
offers an Info link, because that link announced itself as going to marvel.com and went to the
reader instead, which is the same place the Read button already goes. An entry added from a
marvel.com address still offers it, since that one really is an information page. The address box
now also points a screen reader at the paragraph explaining which of the two addresses gets you a
working Read button.

### Say which order to read after this one

In plain English: the catalog shows nineteen curated stories, and until now nothing on it
said that any one of them was read after any other. Someone who was shown the app and wanted to
start reading Marvel comics could see every option and still not know which to open first. Ten of
those stories are one continuous Avengers run stretching from 1963 to 2018, and the shelf was already
putting them in the right order without ever saying it was.

Each of those ten rows now carries a line saying which reading path it belongs to, where it sits on
it, and which order comes next. The first one says **Start here**. Every row that has a start year
now shows it, which the shelf was already sorting by but never printed.

Nothing you have saved is affected, and nothing you have already imported changes. This adds a line
to the catalog and nothing else.

The ten stops share no issues at all, which is checked by a test rather than asserted here: 99 pairs
of stories across 821 issues, nothing counted twice. The path says where it came from, on every row
that shows it, for the same reason every order in the catalog does.

### Stop collapsing the sidebar from blanking every pill in the catalog

In plain English: collapsing the sidebar to its narrow strip is supposed to shrink the two little
status labels at the bottom of it into dots. It was shrinking every small label on the page instead,
including the ones in the catalog, so folding the sidebar away made a piece of text on each reading
order vanish while still taking up its space. Only the sidebar's own labels shrink now.

This has been wrong since the collapsed sidebar shipped. It was found while checking that the new
**Start here** badge survived being collapsed, which it did not.

## 1.1.1

A correction to the download, and the reason it needed one is worth stating: the fault below was
found by starting the packaged archive rather than by reading the code, so it could not have been
caught before 1.1.0 existed to be started. This is a PATCH because it changes what the tracker says
when it cannot start, and nothing about what it stores or how it looks. Upgrading needs no backup,
and there is nothing to migrate.

The 1.1.0 download carries the old wording. Replacing the download is the whole point of this
release.

### Stop the startup failure messages naming a tool the download does not carry

In plain English: if you start the tracker while it is already running, it tells you so. It used to
finish by suggesting you start it on a different address instead, which was bad advice for two
reasons. That suggestion involved a developer tool that is not inside the download at all, so most
people could not have followed it. And anyone who did would have opened an app with nothing in it,
because your reading is saved against the address you read it at, and a different address is a
different shelf. It now says to open the tracker you already have running, tells you what to do if
something else is using the address, and says plainly why moving is not the way out.

Nothing you have saved is affected, and this text only ever appears when the tracker cannot start.

Found by starting the packaged download against an occupied address rather than by reading the
code. The launcher handled it correctly; the message underneath it did not.

The advice was written when cloning the repository was the only way to run this, and it was sound
then. The packaged archive changed who reads it: it carries a runtime, the app and the launcher and
no `package.json`, verified by extracting the built archive, 100 files with no `package.json` among
them. Advice naming a tool absent from the download cannot be followed by the reader it is shown to.

The second half matters more. Reading progress is stored by the browser against the exact origin it
was saved at, so a reader following the old advice to 8788 would have found an empty app while
their reading sat at 8787. `test/launcher.test.js:77` already forbids the launcher from setting
`MRT_PORT` for precisely this reason. The rule was enforced on the launcher and not on the message
printed beside it.

Both messages moved out of the error branch into `server.mjs:381-402` and are returned as lines
rather than printed, for the same reason `browserCommand` is a table: a branch that runs only when
a socket is taken is a branch nobody reads. `test/startup-messages.test.js` checks the words without
binding a port. Five of its seven assertions were run against the shipped strings and fail on them.
The other two are regression guards, and one of those caught the replacement copy at 88 characters,
which is wider than the console window the launcher opens.

### Correct the release procedure, which described a tag this project does not create that way

In plain English: nothing here affects the app. This is a note for whoever cuts the next release.

The written procedure said to let npm create the version tag and then push it. That is not how the
only release so far was actually made, and following it would leave the tag naming a commit that no
longer exists on the default branch, because branches here are squashed when they merge. Anyone
clicking through from the release would land on a commit they cannot check out.

The procedure now says to bump the version without a tag, merge, and then create the release from
the merged commit, which is what makes the tag. Checked against the tag that exists: `v1.1.0`
resolves to the squash commit on the default branch, not to the branch commit it was written on.

A step was also added for building and attaching the archive, and a sentence recording why it is not
optional. The download link points at the latest release rather than at a version, so the merge is
not what reaches a reader. The release is.

## 1.1.0

The first release with a download. Everything below had accumulated in the tree since 1.0.0 without
a number against it, which made the version the app reports useless in a bug report: it said 1.0.0
while running something considerably later. This entry gives that work a number, and it is a MINOR
because it adds features and leaves stored data readable by the previous build. Nothing here changes
how reading progress is saved, so upgrading needs no backup and loses nothing.

### Offer the tracker as one download that needs nothing installed

In plain English: on Windows there is now a single download that contains everything, so there is
nothing to install first. Unzip it, double-click the start file inside, and the tracker opens. The
old way still works if you prefer it, and both open the tracker at the same address, so your saved
reading progress is the same either way and nothing you have already saved is affected.

Getting the tracker running used to take three separate steps before you saw anything: install a
runtime from one website, find the project on another, then work out which item in a menu written
for programmers gives you the code. Each one of those is a place someone stops. The download removes
all three.

- **Added** `npm run pack`, which builds the Windows archive. It fetches the official Windows x64
  runtime from nodejs.org and checks it against the published checksum rather than copying the one
  on the machine doing the build. That distinction matters here: this project is developed on an
  ARM64 machine, so an archive built from the local binary would run for the author and fail for
  nearly everyone else, which is the one fault the author cannot reproduce.
- **Added** a release asset, so a single link replaces the download instructions.
- **Changed** the Windows start file to prefer a runtime sitting beside it and to fall back to the
  one on your machine, so the same file works whether you took the download or the source.
- **Changed** the message shown when no runtime is found, which now points at the download first,
  because someone who has just proved they have no runtime is the last person to send to install
  one.
- **Added** the runtime's own licence to the archive, whole. Its grant is MIT, but the file that
  travels with the distribution names 47 bundled components, so a one-word summary would
  under-attribute what is inside it.
- **Added** `test/packaging.test.js`, which holds the packaging contract: the runtime is fetched
  rather than copied, the bundled version is one the test suite actually runs on, the archive
  carries the app and the licences and none of the project's working papers, the start file prefers
  what shipped with it, the build output cannot be committed by accident, and nothing about any of
  it moves the address the tracker opens on.
- **Changed** the README to lead with the download, and to explain the first-run warning Windows
  shows for anything that arrived from the internet.

### Put a way out of the reading order grid where you actually run out of it

In plain English: the front page shows twelve reading orders and there are nineteen. It said so, and
it had a "See all" link, but that link was up beside the heading, so by the time you had scrolled
past twelve cards it was a long way above you and off the screen. All you could see at the bottom
was a sentence telling you there were more, with nothing to click. There is now a button right under
the last card. Nothing you have saved is affected.

Measured in Edge at 1280x900: the grid ends 1,392 pixels below the only control, which is more than
one and a half screens. Scrolled to the end of the grid, the button was off screen and the sentence
was not something you could press. The limit of twelve is deliberate and stays, because it keeps the
page one you can take in at a glance however many orders get added, and the catalog page already
shows all of them with filters and a search box. What was missing was the door, not the room.

- **Added** a control below the grid carrying the same action as the one in the header.
- **Changed** the wording in both places to come from one function rather than being written twice,
  because they previously decided "is there more" from two different expressions that agreed only by
  coincidence.
- **Added** `test/home-overflow.test.js`, including a check that there is something operable below
  the grid and not only above it.

### Record two ways a routine command can quietly destroy uncommitted work

In plain English: nothing about the app changes, and nothing you have saved is affected. This adds
two warnings to the notes that contributors work from.

Work on this project happens in a private copy of the project folder, one per task. Asking to switch
that copy back to the main line of work always fails, because the main line is already open
elsewhere and it cannot be in two places at once. If the refusal is hidden, which is easy to do
without meaning to, the next command carries on as though the switch had worked and rewinds the task
copy instead of the one that was intended. Anything edited and not yet saved into the project's
history is gone, and because the main line itself is untouched, nothing afterwards looks wrong.

The second warning is the reason the first is so easy to miss. The way this project's notes tell
contributors to capture the output of a command can make a successful command report itself as
failed, but only when that command put something into a second channel that runs alongside its
ordinary output. What was put there does not matter, and it does not have to be a complaint: a
routine remark is enough. Ordinary output does not do it, however much of it there is. That is why
the fault survives casual testing: the check behaves on every run that left that second channel
empty, and gives way on the runs that put anything at all into it. Both were measured rather than
recalled, and the second contradicted advice already in the notes, which has been corrected.

### Record a way the evidence gate can lose a claim without reporting anything

In plain English: nothing about the app changes, and nothing you have saved is affected. This adds a
warning to the notes that contributors work from.

The project checks that every reference to a line of code still points at what it claims. Those
references can also be marked as describing something that is deliberately missing, and that mark
was turning out to cover more of the surrounding text than intended. A reference sitting next to
such a mark was therefore being skipped entirely: not reported as wrong, not reported as missing,
just never looked at, while every check reported success.

That happened to the packaging plan filed above and survived a full round of checking before a
review caught it. The notes now describe the trap, the question that tells a correctly marked
reference from a silently skipped one, and the single number in the report that moves when it
happens. The heading above the list said two items while listing three, so it now says four and
lists four.

### A one-download version of the app for Windows, researched and filed (BL-145)

In plain English: nothing about the app changes yet, and nothing you have saved is affected. This
writes down a plan, with measurements behind it, for turning the tracker into something a person can
download once and open, rather than something they need a programmer's toolkit to start.

Getting the app running today means installing a separate piece of software from one website, then
fetching the project from another, then working out where it landed and opening a file inside it.
That is more than the person this app was built for will do. The plan is to put the app and
everything it needs into a single compressed folder, offered as one link.

The obvious alternative, one program you double-click, was built and measured before being set
aside. Both routes make Windows ask the reader to confirm, so neither escapes that, and the first
draft of this plan was wrong to say otherwise. What separates them is that packaging everything into
one program destroys the signature on the part that came from somebody else, which turns a mild
question into the harder warning that suggests not running the thing at all. The plan covers Windows
only, because the same file arriving on a Mac is refused rather than questioned, and that deserves
its own measurements rather than a guess.

### One card per story, with the choice of reading path inside it (BL-144)

In plain English: the browse page used to show the same story several times over, once for each way
of reading it. Civil War appeared three times, House of M and Secret Invasion twice each, so seven
of the twelve slots on the page were spent on three stories. Now each story gets one card, and a
story you can read more than one way says so in a small line underneath, like "3 ways to read this".
Pressing it opens the same window the "See the full list" button does, and the choice is made there,
next to the list of comics it changes.

Twelve slots now hold twelve different stories instead of eight, and the counts around the page say
nineteen stories rather than twenty-six lists, which is the number you can actually count on screen.

Nothing you have saved is affected, and nothing is taken away. Every reading path that existed still
exists and can still be added, including both a short version and a long version of the same story
at once. Lists already in your library are untouched.

The first attempt put the choice on the cards themselves and it made them cluttered, so it was
measured and moved. The cards are now within a few percent of the height and the number of things to
read that they had before any of this.

A review before this landed found four faults, and all four are fixed. The one worth naming: after
changing which version you wanted and closing the window, the keyboard could land on the button that
adds a list to your library, so a stray Enter would have added it. It now goes back to the small line
you pressed to open the window. The rest were a strip of empty space above a card that quietly
swallowed clicks meant for the card, a screen reader hearing the same name for six different choices
in the browse pane, and a card with no description showing an empty gap where the words would go.

### Work goes to features rather than to the record of it

In plain English: nothing you have saved is affected and the app itself does not change. This is a
change to how the project is worked on, not to what it does.

Several changes in a row had gone by without touching the app at all. Each existed only to correct
something the one before it had written down about its own workings: how far apart two sentences
sat, which change had left a line untidily wrapped. The instructions this project gives the people
and tools that work on it now say plainly that this class of thing is not worth a change of its own.
Fix it quietly inside work already under way for another reason, or leave it, and put the effort
into what the app can do and the information it holds.

The rule is deliberately narrow. It does not permit writing anything untrue. It asks for fewer
claims of that kind to be made in the first place.

### Twelve new reading orders (BL-142)

In plain English: there are twelve more reading lists to choose from. Five follow a single character,
covering Captain America, Doctor Doom, Spider-Man, Thor and the Scarlet Witch. The other seven run
along the Avengers story from the very first issues in 1963, through the point the team falls apart,
Civil War, the villains taking over, the recovery, and up to the most recent relaunch. That takes the
tracker from fourteen lists to twenty-six, and adds a little under twelve hundred comics.

Nothing you have saved is affected. The lists you were already reading are untouched, and everything
you have marked as read stays exactly where it was.

These follow guides published by Comic Book Herald, and each of the twelve says so on its card and
links to the guide it followed. What was taken from those guides is the choice of which stories are
worth reading and how they group together. Which exact comics that comes to, and every cover and
credit shown beside them, was worked out here against Marvel's own records, because the guides mostly
name a storyline rather than a list of issues.

A few rows in those guides could not be turned into a comic you can click. Two of them are not comics
at all but collected books, one is a series Marvel's records simply do not list, and one is a single
issue missing from an otherwise complete run. Rather than quietly leave them out, each is written
into the list's own notes saying what was wanted and why it is not there.

### Reading lists are now shelved in story order (BL-143)

In plain English: the lists on the front page used to appear in the order they happened to be added,
which meant a list starting in 1963 could sit below one starting in 2023. They are now shelved in the
order the stories happen, so reading down the page reads forward through Marvel history.

Lists that roam across the decades rather than sitting at one point in the story, such as a
best-of-all-time collection or a single character's greatest hits, are gathered at the end instead of
being forced into a slot they do not really fit. Where a list comes in two lengths, a full version
and a shorter one, the two still sit together as they always did.

Nothing you have saved is affected, and no list has been added, removed or renamed by this. Only the
order they are shown in has changed.

### You can start the tracker by double-clicking a file (BL-140)

In plain English: there is now a file in the project folder you can double-click to start the
tracker, called **Start on Windows.cmd** on Windows and **Start on macOS.command** on a Mac. Before
this you had to open a terminal, move to the right folder and type a command, which is three
instructions that can each go wrong. Now it is one double-click, and the window it opens tells you
what to do if Node.js is not installed instead of closing before you can read it.

Nothing you have saved is affected. The file starts the same app at the same address, deliberately
so: the address is what your browser files your reading progress under, and a start file that
quietly used a different one would have looked exactly like losing everything. Typing the command
still works and is unchanged, so nothing you already do stops working.

### The installed tracker opens even when the app is not running (BL-141)

In plain English: if you have installed the tracker as an app, its icon now opens whether or not
the app itself is running. Before, an icon opened with nothing running gave you your browser's
"this site cannot be reached" page, which reads as a broken app rather than as a program that has
not been started.

What you get with nothing running is the tracker exactly as you left it: everything marked read,
every list you have made. What you do not get is anything that has to be fetched while you are
there, so a cover you have never seen stays blank and looking up a comic's details will not work
until the app is running again. Nothing you have saved is affected either way, and nothing is sent
anywhere: the copy your browser keeps is on your own computer, and it deliberately holds only the
app's own files, never a comic cover or anything else from elsewhere.

While the app is running, nothing changes at all. The tracker still asks for every file fresh
before it will use the copy, so you cannot be shown a stale page by this.

One correction to the above, made after a code review of it. As first written, the copy was only
made on your *second* visit, so somebody who installed the tracker the moment their browser offered
to, and then closed it down, still got the "cannot be reached" page. That is the person this was
written for, so it now takes the copy on the first visit. It costs one extra load of the app's own
files, once, and never again after that.

### The tracker can now be installed as an app (BL-139)

In plain English: you can now give the tracker its own window and its own icon in the Start menu,
the Dock or your applications list, instead of a browser tab you have to find again. Open it as you
always have, then use your browser's install option. Nothing you have saved is affected: it is the
same app at the same address, so your reading progress is exactly where it was, and installing or
uninstalling never touches it.

On its own this did not start anything, and an installed window opened with nothing running simply
said the site could not be reached. Both halves of that are answered by the two changes above: a
file you double-click to start the app, and a copy your browser keeps so the icon opens either way.

The app icon is a red tile with the same M as the tab icon. Because browsers require a picture file
here rather than the drawn icon used for the tab, the picture is generated from a written
description of that shape and a test redraws it and compares, so nobody has to take an unreadable
image file on trust.

### Issue synopses are back, fetched when you ask for them and never saved (BL-134)

In plain English: there is a new button on a reading order that fills in the short summary for each
issue. The summaries come from the same public service this app already uses for covers and issue
links, they appear on screen, and none of them are written to your device. Close the tab and they are
gone, which is on purpose. A notice explaining where the text comes from appears every time you press
the button, and the fetch does not start until you accept it.

Until now every issue said no summary was recorded. That was the result of an earlier change that
removed a large amount of publisher-written text from this project, for good reasons that have not
changed: this project does not have the right to redistribute that text, and a copy shipped inside
the app is a copy redistributed. Showing text that was fetched at the moment you asked for it is a
different act, and it is the same one your browser performs when you visit a comics website.

The summaries fill in one issue at a time, starting with the one you are reading and the next eight
after it, so the part of the list you are actually looking at is answered first and the rest follows
behind. You can stop a run at any point. Nothing you have saved is affected, and progress, lists and
backups are untouched.

One thing to expect: the first time you open the app after this update, it will be slower than usual
for a few minutes. The store of previously fetched information is emptied once, because some of it was
saved before this change and may contain the old text. It refills as you use the app and the delay
does not come back.

If you have used an earlier version, your device may still be holding summaries it saved back then.
The next time you open the app they are removed from it, once, without you doing anything and without
touching anything else you have saved.

Four smaller things behave better than they did in the first draft of this feature. A run in which
nothing could be reached now says so, instead of reporting that everything was fetched. An issue the
service answers with no summary now says that plainly, rather than looking as though it has not been
tried. If you change the service address while a run is going, the run stops, what it collected
is cleared, and the next run asks the address you just typed in. And the number on screen while a
run is going, and the one it leaves behind if you stop it, now both count only the summaries that
actually arrived, rather than counting the ones it failed to reach as though they had arrived.

For maintainers: the committed browser check gains a sixth journey, covering that last point, and a
tenth mutation aimed at it. It runs a real browser against a service that refuses everything and
reads the number off the screen before and after a stop. Its assertions go from 28 to 35. One of
those seven was added by a later review of the journey itself: the stopped line's failure clause
turned out to be unguarded, so deleting the clause this work began by adding left every other
assertion green. That review also found the journey's mutation was caught by a starved wait rather
than by a failed claim, which records that the scenario can break without recording that anything it
claims can fail; the mutation now rewrites the running line to report attempts rather than answers,
and reddens two named assertions. The rest of this feature's browser evidence still lives outside the
tree, where a clean clone cannot rerun it, and bringing it in is now a recorded item rather than an
omission.

One correction to the paragraph above, made after a further review of it. The account of why that
mutation was replaced said the disputed figure was one no revert of the tree produced. It is not:
taking the running status line all the way back to its pre-series shape, which drops the clause naming
what could not be reached as well as the subtraction, reddens exactly three assertions and prints the
two bad lines beside each other in the same run. So the sentence under review had been reproducible
and its fault was one word, naming the subtraction for a revert of the whole line. The uncomfortable
part is that the run was not missing. Its red count was already written down a few lines above the
conclusion that denied it, and what nobody had checked was whether that same build also prints the
pair. The replacement mutation is kept, because it was justified by the evidence it adds rather than
by the disputed figure: reproducing that pair by hand means editing the app and editing it correctly,
and it is printed by a committed check now. The four measured reverts are written out in full in the
project's list of planned improvements, with what each one reddens and whether it prints the pair.

A second correction, briefly. The further correction that followed the one above, which revised the
same account in the project's list of planned improvements and changed nothing in this file,
described itself wrongly twice over: it blamed the change before it for an untidy line it had made
itself, and it put the sentence disproving a mistaken claim nearer to that claim, and in the same
paragraph, than it really sits. Neither is about the app and neither changes which conclusion is
right. A description of a change cannot be edited once the change has been accepted, so the
correction sits here instead. It is the last of its kind, for the reason given at the top of this
list.

### The project is public, and the protections it was waiting on are now switched on (BL-133)

In plain English: nothing you have saved is affected, and the app itself does not change. This
project was opened to everyone on 16 August 2026, and three protections that only become available
once a project is open were switched on. A scanner now watches for passwords or keys committed by
accident, a block refuses to let one be pushed in the first place, and there is a private way to
report a security problem instead of posting it where anyone can read it. The rules on the main line
of work now also require the automated checks to pass before anything is merged, and refuse to let
the project's history be overwritten or that line deleted.

Several documents said, in the present tense, that those things could not be turned on, and that
nobody outside could see the code or send a change. All of that was true while the project was
closed and became false the moment it opened, so ten passages across nine files were rewritten to
say what is now the case. Where a document explained a trap rather than a state, the trap was kept:
asking for the push block without the scanner is still accepted and still does nothing, which is
worth knowing to anyone who copies this project.

The older records describing those settings as refused were deliberately left alone. They say what
was true on the day that work was delivered, which is what a delivery record is for, and rewriting
them would erase the reason the boxes were left unticked at the time. Four of those boxes are now
ticked, and one of them had been open since long before publication: making the automated run
required before a merge was always a setting on the project rather than a change to the files, and
it arrived with the rest.

### The publication checklist now says what its own instructions cost (BL-132)

In plain English: nothing you have saved is affected, and nothing about the app changes. This adds a
note to the checklist that gets followed on the day this project is opened to everyone.

That checklist lists twenty-one sentences which stop being true the moment the project is opened,
and it says what each one claims so they can be rewritten. What it did not say is how much work
rewriting them sets off elsewhere. This project keeps a list of references pointing at particular
lines of particular files, and a build check that fails when a reference stops naming what it
claims. Editing those sentences moves lines, and 54 references point into the files being edited.

Most of that turns out to be avoidable, which is the part worth writing down. A reference sitting
below an edit only breaks when the replacement is a different number of lines from what it replaced,
so writing each replacement to the same length as the original cuts the work from 53 references to
14. That was tested rather than assumed. Replacing a six line paragraph with six lines broke two
references, and replacing the same paragraph with eight lines broke three, the extra one being a
reference ninety lines further down that no edit had gone near.

The note also names the one test that does defend the old wording, so whoever does the work can keep
that sentence or change the test on purpose rather than discover it. Beyond that one, a long list of
broken references on the day is the expected result of doing the work, rather than a sign that
something went wrong.

### The publisher's own blurbs are no longer stored here (BL-130, BL-131)

In plain English: nothing you have saved is affected. The one visible change is on the panel that
shows an issue's details, where the publisher's summary used to appear and now does not.

The one thing standing between this project and being opened to everyone is a question nobody here
can answer alone: whether the comic information stored in it can be published at all. That is a
legal judgement and it is still recorded as unanswered. What could be worked on in the meantime is
how big a question it is.

Nearly all of what was copied is plain fact: which issue, which series, what number, what date, a
link, who worked on it. One field was different. It held the publisher's own written blurbs,
reproduced word for word, 798 of them and about 150,000 characters. So they were removed. Nothing
had to be built to cope, because nearly half the stored issues already had no blurb and the app
already had lines for that: about six hundred of those say no synopsis is recorded, and the seventy
or so that the project holds nothing else about say the stored snapshot has no record of the issue.
The 798 now show the first of those two. A test refuses the blurbs if they ever come back, and the
source they came from is still reachable, so they can be fetched again if the answer turns out to
be yes. The record of where the data came from now also says which of its open questions could be
settled by asking the people upstream, and which could not be settled by asking anyone.

One of those questions has now been asked. The two reading lists this project copied came from a
smaller project run by one person, whose own notes say the work is freely reusable but never spell
out whether that covers the lists as well as the program that builds them. That was asked of them
directly on 2026-08-16, in the open where anyone else who copied the same lists can read the answer.
It is unanswered so far, and the record says so rather than assuming a friendly reply. It is also
worth being clear about how much an answer can settle: that person has no say over the publisher's
material, so even the most generous reply tells us nothing about the blurbs, which were the biggest
question and the reason they were removed.

The first attempt at this missed 41 more blurbs, in a file behind the design sketches of the app
that was built from one of the reading lists. The reason it was missed is worth more than the miss:
both the removal and the test guarding it worked from the project's own list of reading lists, so
neither could see a file that list does not mention. Both now look at every file in the project
instead. The record of where the data came from had never mentioned that file either, and now does.

One limit is worth stating plainly rather than leaving to be found later. Taking something out of a
project's current files does not take it out of the project's history, and anyone who copies a
public project gets its history as well. The blurbs sit in almost every past version, so they would
stay recoverable by someone who went looking. Clearing that too means rewriting the history, which
is still cheap because nobody outside holds a copy, and which stops being cheap the moment the
project is made public. What happened to that plan, and what was decided instead, is further down.

The automatic check that reads the whole history before publication used to finish by saying the
history was clean. That was true of what it looks for, which is passwords and keys and paths that
belong to one person's computer, and misleading about everything else, because the blurbs in the
history are exactly what someone running that check the night before opening the project would
think it had cleared. It now says what it looked at instead.

One obvious question was asked late and is now answered in the record rather than in passing: if
other comic sites show these same blurbs, why can this project not keep them? The publisher's own
rules for programs like this one were read back from an archived copy, the developer site itself
having closed since. They let a program show the blurbs to the person using it, and separately
forbid passing copies on to anybody else, forbid keeping them indefinitely, and say the publisher
keeps ownership throughout. The two comic sites closest to this one do show the blurbs, and both of
their own rule pages forbid anyone copying that text back out. So showing and handing on are two
different things rather than two degrees of one thing, those sites are doing the first, and this
project was until recently doing the second more freely than any of them. The record of where the
data came from now carries the wording those rules use, links to the archived pages, and the date
they were read.

The plan for getting the blurbs out of the project's saved past turned out not to work, and finding
that out was the point of trying. The intention was to rewrite the past and push it over the top,
which is the usual remedy. The problem is that the hosting service does not throw away what such a
rewrite abandons, and its own guidance lists three places the old copies survive one. The one that
bites here is that this project has 116 proposed changes recorded against it, and the service keeps
its own permanent copy of the code behind every one of them. Those copies cannot be edited or
deleted by the owner, they are not part of what you get when you download the project, and they
become readable by anyone the moment it is opened up. Counted rather than assumed: they hold exactly
the same 455 blurbs and the same 89,460 characters that the past was supposed to be hiding, so
rewriting the past would have removed none of it while looking like it had.

The clearest proof needed no rewrite at all. Four proposed changes here were abandoned rather than
accepted, their working copies deleted long ago, and the code behind them still downloads today with
between 396 and 508 blurbs in it. That is what the rewritten project would have looked like, visible
already.

The rewrite was built and checked anyway, because the routes that do work both need it. It
reproduces the project exactly as it stands today, character for character, keeps every saved
version's description, author and date, and leaves no blurb anywhere in the result. It was also put
through all seven of the project's own automatic checks, exactly as a fresh copy of it would be, and
passes every one. What is left is a choice between publishing that clean copy as a brand new
project, asking the hosting service to delete the leftovers, and accepting them. Only the first is
known to work. The service's published policy is that it will not remove material that is merely
somebody else's property rather than a security risk, and doing it anyway would also destroy the
record of what changed in every past proposed change, which is most of what that route was supposed
to save.

The owner chose to accept, on 2026-08-16. The blurbs stay in the project's saved past, and it is
opened up as it stands rather than rebuilt somewhere clean. Nothing you have saved is affected and
nothing on screen changes either way: the app itself stopped showing the blurbs when they were
removed, and this decision is only about the copies left behind in the project's own history. What
tipped it was that the material is a company's marketing copy rather than anything private, and that
the one route known to remove it would have thrown away the recorded discussion of every change ever
made to this project. The rewrite is kept rather than thrown away, so that if the publisher ever
objects the project can be closed again and rebuilt clean from a tool already proven to reproduce it
exactly.

### A checklist for the day this project is opened to the public (BL-129)

In plain English: nothing you have saved is affected, and nothing on screen has changed. This is a
note left for whoever eventually makes the project's code visible to everyone.

Several places in the project say, in so many words, that outsiders cannot see it yet. The security
policy tells anyone who finds a flaw to do something awkward, because the private way of reporting
one is not offered on a hidden project. The contributing guide explains how changes would be sent
if anyone could send them. All of that is honest, all of it stops being true the moment the project
is opened up, and none of the automatic checks would notice a sentence that had quietly gone out of
date, because they check facts about the code rather than sentences about the situation.

So every statement of that kind was hunted down and written on one page, each one named on the page
rather than merely counted. With them are the three protections that cost nothing once a project is
public and cannot be switched on at all before then, which are spotting a password committed by
accident, a private channel for reporting a security flaw, and rules that stop the main copy of the
code being changed carelessly. The first of those has to be switched on before one of the others
will do anything, and asking for them in the wrong order looks like it worked. That is the sort of
thing that is easy to get wrong from memory and easy to get right from a list.

The hunt was wrong twice, and both times a review caught it. The first search looked one line at a
time for a particular word, so a sentence running over two lines slipped past. The second looked at
whole passages but only ever searched for the phrase "while this is private", never for the other
way the same fact gets written, which is a quote of the service refusing something and telling you
to make the project public. Five more turned up that way, including one in the file that says who
should review changes.

Which is why the page no longer asks to be believed. It names every sentence it holds, says plainly
what makes a sentence belong on it, and carries the search that found them so the next person can
run it again rather than trust a total. A number is something a reader has to take on faith. A list
with the search beside it is something they can check.

The page does not argue that the project should be opened up. That still waits on the unanswered
legal question about the Marvel comic information stored here, which the page names at the top as
the thing to settle before any of the rest of it matters.

### The record of where the data came from now counts its own contents correctly (BL-128)

In plain English: nothing you have saved is affected, and nothing on screen has changed. This
corrects a number in the page explaining which parts of this project are Marvel's and which are the
project's own.

That page counts the marketing blurbs copied from Marvel, because reproducing them word for word is
the part of the stored data most likely to need permission. It gave the figure three times. Two said
798 and one still said 508, which was the count before two new reading orders were added. Every other
figure on the page was recounted at the time and that one was missed. It happened to be the copy
sitting inside the list of questions a lawyer would be asked, which is the worst place for it to
hide, because someone answering that question would have been answering about the wrong amount of
material.

The same page also promised that every stored comic copies a set list of details from Marvel, and
six of them copy nothing whatsoever. Those six stand in for comics Marvel's own records have no
entry for, so instead of Marvel's reference number they carry one invented here, deliberately
negative so it can never be mistaken for the real thing. That is now written down. It is also kept
firmly apart from a separate group of sixty-three thin entries that fail for the opposite reason,
which are easy to confuse and would give the wrong total if added together by mistake.

Adding two entries to the project's list of planned work meant recounting what that list says about
itself, and three of its own figures turned out to have been wrong already: how many rows it holds,
how many jobs are still waiting to be picked up, and how far a re-sort of it would move things.
Nothing checks those three, and the passage stating them tells its reader to recount them whenever
the list changes. A fourth figure of the same kind is checked by an automatic test, and that test
failed the moment the new entries were added, which is a fair illustration of the difference.

### The check for accidentally duplicated text now reads every document, not just one (BL-118)

In plain English: nothing you have saved is affected, and nothing on screen has changed. This is a
check that runs when the project's own documents are edited.

One of those checks looks for a passage that has been pasted twice into the same document, which is
an easy mistake to make when moving a paragraph around and a hard one to spot afterwards. It only
ever read one of the project's documents. The rule it enforced had been decided by reading seven of
them, so the other seventeen were being held to a promise nobody was keeping. A duplicated paragraph
in the contributor guide, the readme or the architecture notes would simply not have been noticed.

It now reads all nineteen, and it works out which nineteen by looking at the project rather than
from a list somebody has to remember to update, so a document added next week is covered the day it
arrives. Generated files and the dated working notes are left out on purpose, for reasons written
down beside the rule. A complaint now names the document it was found in, which it could not do
before, since it only knew about one.

Read on the day it shipped: nothing is duplicated in any of the eighteen.

### An X-Men reading order, from the 1963 debut to the Mutant Massacre (BL-127)

In plain English: the catalog had twelve reading orders and none of them was about the X-Men. There
are now two more that are, and they are the same story at two lengths. The shorter one is the spine:
the X-Men from their first issue in 1963, through the 1975 relaunch that brought in Storm,
Nightcrawler and Colossus, the Phoenix and Dark Phoenix sagas, Days of Future Past, the Brood, and on
into the New Mutants, X-Factor and the Mutant Massacre. That is 318 issues. The longer one adds
another 86: the guest appearances that kept the X-Men going through the years their own title was
running nothing but reprints, and the modern series that retell those same years from the outside.

They come from a reader's outline of Comic Book Herald's guides, and the card for each says so,
because the running order is a person's judgement and there is no Marvel data that can confirm it.
Every issue in both orders has a cover and opens in the reader.

Two things are missing on purpose and both are named on the card. X-Men #67 to #93 are not there:
all 27 are reprints of issues the order already has, and Marvel keeps no record of them at all, so
they could only have appeared as rows with nothing behind them. Four issues appear as plain text
with no link, because Marvel has no record of those either, but they are real chapters of the story
rather than reprints and leaving them out would have moved the issues around them out of order.

The outline ran out partway through X-Factor's second year, so the order stops there. Fall of the
Mutants, Inferno and everything after are not in it yet. Nothing you have already saved is affected.

### The catalog now records what it was told about a missing issue, rather than guessing from silence (BL-126)

Nothing you have saved is affected, and nothing on screen looks different today. This is about how
the ready-made reading orders are built, and about the app being right for the right reason.

Some issues in those orders have no cover and no description, because Marvel's own catalogue holds
no record of them. A recent change let the app say so plainly instead of leaving them queued up
forever waiting for details that were never coming. But the way it knew was to look at an issue with
nothing on it and conclude nobody had it. That reasoning is fine right up until the moment the tool
that builds these orders loses its internet connection halfway through, at which point it produces
exactly the same empty entry and the app confidently tells you an issue does not exist when it does.

The tool now tells the four things apart: a flat "no such issue", a service too busy to answer, a
dropped connection, and a reply it could not read. Only the first is recorded on the issue as a
settled answer. If any of the other three happens, the run stops and names every issue it could not
get an answer about, rather than writing a file that looks complete. A reply that arrives carrying
nothing usable is treated the same way, using the app's own test for whether an issue has details,
so the two halves of the app cannot drift apart on what "no such issue" means. The two affected
orders were rebuilt against the live catalogue, where all thirty-four issues in question came back
as genuinely absent, so what ships is now a recorded fact rather than an inference.

For maintainers: the agent instructions gained a note about the evidence-anchor gate. A citation whose
line range is written out malformed is not reported as broken, because the gate's pattern does not
recognise it as a citation at all; it simply vanishes from the corpus. One did, during the rebase this
change went through, and only an unrelated test caught it. The instructions now say to check that a
scripted re-aim produced well-formed citations before blessing them.

### A test that guards restore speed no longer fails just because the machine is busy (BL-117)

Nothing in the app changes and nothing you have saved is affected. This is entirely about the
project's own automated checks.

Four of those checks exist to catch a specific kind of mistake: a change that makes restoring a very
large backup get slower and slower the bigger it gets, rather than slower in proportion. They caught
it by timing the work with a stopwatch and complaining if it took longer than a fixed number of
seconds. The trouble with a stopwatch is that it measures the computer as much as the code. One of
these checks takes about a second on a quiet machine, and on a busy one it once took thirteen
minutes and reported a failure, when there was nothing wrong at all.

The checks now compare how long the work takes on a large amount of data against how long it takes
on a sixteenth of it. A well-behaved routine takes about sixteen times as long; a badly behaved one
takes about two hundred and fifty times as long. That comparison barely moves when the machine is
busy, because both halves slow down together. Measured with sixteen other programs deliberately
hogging the machine, the readings shifted by less than half, where the stopwatch they replace can
shift by hundreds.

Each of the four was checked by putting the old, slow behaviour back and confirming the check went
red, so none of them is a check that has never been seen to fail. Comparing two amounts of data means
doing the work twice over, so the checks now take about a second and a half longer to finish than
they did. That is the price of a reading that does not depend on how busy the machine is.

### Restoring a backup that is too big to keep no longer risks drawing it first (BL-114)

Nothing in the app changes, nothing you have saved is affected, and nothing on screen looks
different. This is about a worry that turned out to be unfounded, and about making sure it stays
that way.

The concern was this. When you restore a backup, the app has to draw every reading list in it on the
home screen and in the side rail. A backup large enough to be refused by your browser's storage
would still, in principle, have to be drawn before the app discovered it could not keep it, so you
would sit through a long redraw and then be told the restore failed anyway.

Reading the code carefully showed that cannot happen: the app writes the backup to storage before it
draws anything, so a backup your browser refuses is never drawn at all. Measuring it in a real
browser confirmed that, and put a useful number on where the limit falls. On this machine a backup
of twelve thousand reading lists restored in about six tenths of a second; thirteen thousand was
refused outright in under a tenth, with nothing drawn and nothing saved. A backup small enough to be
kept is small enough to draw quickly, so there is no case left to guard against and no new limit
worth adding.

What did change is that three new automatic checks now hold that behaviour in place, so a future
change cannot quietly start drawing a backup the browser is about to refuse. One of them also
records something worth knowing: a restore briefly needs room for two copies of the backup, not one,
which is why the practical limit is about half of what your browser would otherwise allow.

### The build now checks any sentence that says how long a file is (BL-125)

Nothing in the app changes, and nothing you have saved is affected. This is about the project's own
written record.

Some of the documents in this repository describe the code by size, in sentences that name a file
and say it is so many thousand lines long. Those numbers are written by hand, and files grow, so
they quietly go wrong. It had already happened twice: one figure was stated in three places and was
out by a thousand lines before anyone noticed, and its replacement had gone stale again by the time
it was corrected. Nothing in the project's automatic checks could see it, because a number in an
ordinary sentence looks exactly like any other number.

There is now a check that reads those sentences, counts the file each one names, and fails the build
when the two disagree, saying which line to fix and what the number should be. A figure that is
deliberately about the past, such as a note about how large something was when it was audited, can
be marked as historical and is then left alone.

It found four wrong figures on its first run. Three were simply corrected. The fourth was a sentence
explaining a decision, written in the present tense and true on the day it was written, so it was
reworded to say what was measured at the time rather than marked historical and left standing as a
plain false statement. The check then caught a fifth that this very change had created: adding a
line to the contributor guide made a sentence elsewhere describing that guide's length wrong, and
the check said so before the change was committed.

### "Details pending" no longer means two different things (BL-109)

Some comics have no entry at all in the metadata snapshot this app reads. Ultimate Black Panther #22
to #24 are the well known ones, but there are 34 of them across the reading lists you can import.
Until now the app labelled those "details pending" and offered a button reading **Fetch details for
34 issues**, which was a promise it could not keep: every one of those lookups comes back saying no
such issue exists, so the button spent your request allowance and changed nothing.

The app now tells the two apart. An issue nothing has looked up yet still says "details pending" and
is still worth fetching. An issue the snapshot has no record of says "no details held", says why on
its own page, and is left out of both the fetch button and the **Details pending** filter, so
neither offers you work that cannot be done. The app does not quietly retry one of these on its own;
the label lifts if you later add the same issue from a search or a series that does carry details.

Nothing you have saved is affected and no re-import is needed. A tracker imported before this change
corrects itself the next time you open the app.

### The browser evidence can now be rerun by anyone (BL-093)

Quite a lot of what this project claims about how the app behaves came from driving a real browser
through it and watching. That work was real, but it was done with scripts kept outside the project,
so nobody who downloaded a copy could repeat any of it. The evidence existed and the means to check
it did not.

`npm run browser` now does it. It opens Edge, imports a reading list, moves between screens with the
address bar and the Back button, marks an issue read and reloads to see it survive, damages the
saved data on purpose to check the app offers help rather than wiping it, and clicks through to a
comic to check the reading tab opens straight away. Twenty-eight checks, about two and a half
seconds.

**It cannot touch anything you have saved.** It runs the app on a spare address rather than the
usual one, and the app keeps its data separately for each address, so everything this check saves
and then deliberately breaks belongs to a copy that is thrown away when it finishes. There is
nothing to clean up afterwards.

It is not part of the automatic checks, because those run on a machine with no browser installed,
and it needs one component that is deliberately not shipped with this project. If that component is
missing it says so and tells you how to install it, rather than pretending the app is broken.

A second command, `npm run browser:prove`, breaks the app nine different ways on purpose and checks
that each break is noticed. A check that has never been seen to fail proves nothing, and this found
four checks that were not noticing anything: one caught while writing them, and three more caught
when the finished work was reviewed. The worst of those was in the part that handles damaged saved
data. It was reporting that the app offered you a way to rescue your data, when the offer could have
been entirely unusable and it would have said the same thing. Checking that repair found it still
missed a button faded out of sight, which is how this project's own styling hides things, so that
case is now broken on purpose too.

### The little server that runs the app is now tested (BL-094)

Opening the app starts a small program on your own machine that hands the pages to your browser. It
is the one piece of this project every single use goes through, and nothing checked that it worked.
It could not be checked, either: the program started listening and opened a browser window the
instant anything looked at it, so a test could not examine it without taking over the address the app
lives at and popping open a tab.

That is now separated, so the checks can start a copy on a spare address, ask it things, and shut it
down again. Twenty-six checks cover what it serves, what it refuses, what it tells your browser about
keeping the app safe, and that it lets go of the address cleanly when you stop it.

Two things that were actually wrong turned up while writing them, both about the setting that lets
you move the app to a different address if something else is using the usual one. Typing something
that is not a number produced a page of programmer's error text rather than a sentence telling you
what to correct, and a value written in a form used by programmers would quietly start the app
somewhere other than where you asked. Since the app's saved reading progress is tied to the exact
address it runs at, being sent somewhere unexpected means finding your progress apparently gone. Both
now give a plain correction and stop.

Nothing about the app itself changes, and nothing you have saved is affected.

### Cover pictures are only ever fetched from Marvel (BL-086)

The app has always told you that cover pictures come straight from Marvel and that nothing else
about your reading leaves your browser. The first half of that was a hope rather than a rule. The
address of each cover comes from the public comics database the app asks for issue details, and
the app would have fetched a picture from wherever that address pointed. A database that had been
tampered with, or a different one you had pointed the app at, could have named a server of its own
and had your browser contact it every time a cover appeared on screen, which would have told that
server who you are and what you are reading.

Covers are now fetched from Marvel's image server and nowhere else. An address naming anything
else is refused before your browser is asked for it, and the issue shows the same plain lettered
tile it already shows for an issue that never had a cover. Nothing you have saved is affected and
no cover you can currently see will disappear: every one of the 700 covers in the reading orders
that ship with the app is already on that server, as were all 36 checked against the live
database, going back to issues published in 1963.

The reason this was left open turned out to be a mistake in the reasoning rather than an oversight.
When the browser security rules were first written, pinning them to one server was rejected because
the app lets you point it at your own copy of the comics database, and pinning would have broken
that. True of the database, but the app never asks the database for a picture, only for an address
inside its answer, so your own copy keeps working exactly as before.

One gap in this turned up in review. The app read each address properly to check it, then kept the
original text rather than the version it had just read. That let a piece of punctuation hidden
inside an otherwise genuine Marvel address smuggle a second address, on any server at all, in
behind it. The check now keeps what it read, so the punctuation is written out harmlessly. Nothing
you can see changes: every cover that ships with the app is already written exactly the way the
check writes it.

### A slow metadata service no longer repeats itself at you (BL-124)

When the service this app fetches issue details from asks it to slow down, it waits and tries
again, and it says so, because a wait you cannot see looks like an app that has frozen. It said so
far too often. Fetching details for a long reading order asks the service once per issue, and if
the service is down every one of those asks produces up to four of these messages, so a 219-issue
order could announce the same handful of sentences 876 times. Two of them in a row were usually
word for word identical.

Each different wait is now said once, and stays quiet until the service actually answers, at which
point the next stall is treated as news again. That last part is the whole of the decision: going
quiet forever would be worse than repeating, because a second problem an hour later is something
you want to hear about. So the app now waits to be told the service has replied before it will say
any of it again.

The message also had a grammar fault, reading "Waiting 1 seconds", which is fixed. Nothing you
have saved is affected, and the app waits and retries exactly as it did before. The only change is
how much it says while it does.

For maintainers: review of this change found three statements in the project documents of how
large the main view file is, all left at the size it was before. They now agree with the file,
and the list of planned improvements carries a new entry for the check that would have caught
them, since none of the existing ones can.

### Erasing everything now says what it does not reach (BL-113)

In plain English: when this app cannot read your saved data, it puts a copy of it aside rather than
losing it, and that copy is listed on the backup screen, where only you can remove it. Erasing
everything has never touched those copies, on purpose, because nothing here can know whether you
still want data it could not open itself. The dialog said it clears everything this browser has
stored, which was not true whenever one of those copies existed, and misleading exactly when it
mattered.

That sentence turned out to be wrong for everyone else too. Your settings, the theme and whether
cover art is shown and the rest, are stored apart from your lists and are not touched by erasing
either. So the dialog now says it clears every list and all reading progress, says your settings
are kept, and, when you do have copies kept aside, says how many there are and where to find them.
The erase itself still works exactly as it did.

The dialog also used to promise a Remove button beside each copy. That button is held back while
the copy is still standing in for data the app is using, which on the erase screen is the usual
case, so the dialog now only mentions it when it is really there.

One more thing was fixed alongside all of that. If another tab or program changes your saved data
while the backup screen is open, the list of copies could go stale in either direction: an erase
that is refused can set a copy aside the list does not show, and an erase that goes through can
make a copy removable while the list still says it is not. The list is now rebuilt either way.

### A screen reader is now told when detail fetching starts and finishes (BL-090)

Four parts of the app change on screen without anything moving: the note saying whether the metadata
service is reachable, the count of requests waiting, how much is cached, and the progress of a
background detail fetch. None of them were announced, so if you use a screen reader they changed
silently.

Two of the four are now announced, once each. A detail fetch says how many issues it is about to
fetch and says when it has finished, or that it stopped and your progress was kept. That first
message is new: a run that could take five minutes previously began with no sign that anything was
happening. The reachability note speaks only when it changes, so an ordinary start-up stays quiet
and only a service that has gone away, or come back, is worth interrupting you for.

The other two are deliberately left silent, and the reasons are now written down beside the code.
The queue count empties and refills between every single request, so announcing it would talk over
everything else. Cache usage only changes when you clear the cache, and that button already tells
you what it did, so announcing it again would say it twice.

A review of this change caught a fault in the new start message itself. Adding issues to a list
says how many were added and then immediately begins fetching their details, so both messages were
raised at the same instant, and the announcement area only ever kept the later one. Someone using a
screen reader would have been told the fetch had begun but never that the issues had been added, and
that confirmation has nowhere else to appear. Two messages raised together are now read out as one
sentence, so neither is lost.

Nothing you have saved is affected, and nothing looks different on screen.

### The checker that guards the project's own numbers can now count past ninety-nine (BL-090)

The list of planned improvements has a checker that reads the list and compares what it finds against
the sentences written about it, so a figure cannot quietly go stale. It writes numbers as words,
because the document does, and it deliberately refused to spell anything above ninety-nine rather
than falling back to digits: a list that outgrows the range is meant to fail loudly and have the
range extended.

Filing a new item during this change took the list to a hundred entries and did exactly that. The
range now reaches into the hundreds, spelled the way the document already spells numbers that size,
with a test pinning it there so an equally correct alternative spelling cannot be substituted and
silently break every comparison. The ceiling has moved rather than been removed, so the same loud
failure is still waiting a hundred entries from now.

A review caught that only half of this had been done. The checker writes these numbers in one place
and reads them back in three others, and all three readers had been left stopping at ninety-nine.
Two of them would have quietly given up on a sentence rather than complaining about it, which is the
worst way for a checker to fail, because it goes quiet exactly where it should be loudest. All four
now share one definition of what a number written as a word looks like, and a test holds every
number the checker can write to being one the checker can read back.

Nothing about the app itself changed.

### A note about the backlog's own ordering was counting wrong (BL-123)

The project's list of planned improvements is kept roughly in the order the scoring says to work in,
and an appendix at the end explains the places where the order and the score disagree. It said there
were four such places and that all the work involved was already finished, so the order was a record
of what had been done rather than a plan for what to do next.

Both parts had gone out of date as more items were added. Counted again from the table itself rather
than by reading the sentence, there are six, and three of the items involved have not been done yet.
More usefully, counting neighbouring rows turned out to be the wrong way to ask the question: someone
deciding what to work on next reads only the unfinished rows, so a finished row sitting between two
unfinished ones hides a disagreement. Asked that way there are two, and one of them was invisible to
the first method.

The appendix now names both, and says plainly what it does about them: the score decides, the order is
left alone. Re-sorting would move more than a third of the rows in the list, would need doing again
the next time an item was added, and would not change a single decision, because the score already
settles those.

Nothing you can see changes, and nothing you have saved is affected. This is a correction to the
project's own planning notes.

### The project's own checks now catch a citation used twice in one sentence (BL-122)

The last entry describes a sentence that named three things and gave the same address for two of them.
Nothing caught it, because every address in it pointed at real code that said what the sentence
claimed. Being two rather than three is a fact about the sentence, and nothing was reading sentences.

Something is now. The check that verifies every address in the project's documents also reads its
prose, and refuses a sentence that lists several things and answers two of them with one address. Run
against the project as it stood before that mistake was fixed, it finds exactly that mistake and
nothing else.

A rule that reads prose can also misread it, so it was pointed at twenty shapes the documents
actually contain and asked which ones it got wrong. It got three wrong, all of them by running two
correct sentences together and reporting the join as a mistake, and all three were fixed before this
shipped. Wrongly failing a build over correct writing is the one thing a check like this cannot
afford, because it teaches people to wave it through.

Nothing you can see changes, and nothing you have saved is affected. This is a check on the project's
own writing, not on the app.

### One project record pointed at the wrong line of code (BL-121)

The project keeps a written record of how each part of the app works, and every claim in it names the
exact lines of code it is about. One sentence described three different things the app does when it
throws away the offer to undo a deleted list, and gave three addresses for them, but two of the three
addresses were the same one. The line that erases everything was not named at all.

Nothing you can see was wrong, and nothing you have saved is affected. This is a mistake in the
project's own documentation, not in the app.

It went unnoticed because the automated check that keeps those addresses honest reads the code at
each address and confirms it says what the sentence claims, which both copies did. What it cannot
read is that a list of three was answered with two. All thirteen addresses in that part of the record
have now been read against the code they name; the other twelve were right. Two further problems
found along the way have been added to the project's list of planned improvements.

### Switching cover art off now stops the covers being requested (BL-108)

The cover art switch had a gap between what it said and what it did. Turning it off replaced every
cover with a plain typographic tile, which is what you can see, but the pictures behind those tiles
were still being asked for from Marvel's image servers every time. Hiding a picture is not the same
as not fetching it, and those servers could still see which issues were on your screen.

That is fixed. With cover art off, no cover is requested at all. Measured on a reading list of
twenty issues: ten requests went out with the switch on, nine with it off before this change, and
none with it off afterwards. Turning the switch back on fetches the covers that were skipped, in the
same tab, without needing a reload.

Four places in the app and the readme said, correctly at the time, that switching cover art off did
not stop the requests. They now say it does. Nothing you have saved is affected, and the switch is
in the same place it always was.

### The repository no longer publishes thirty-one branches it had finished with (BL-103)

Nothing about the app changes and nothing you have saved is affected. This is housekeeping on the
code repository itself, and it matters for the day this project becomes public.

Every branch pushed to the repository is visible to anyone who clones it, not just the main one. The
way changes are merged here leaves the branch behind afterwards, and nothing removed them, so what
had built up was a list of thirty-two branches, of which thirty were finished work that had already
been merged, one was an abandoned draft whose conclusion shipped by another route, and only the
thirty-second was the live one. A newcomer would have had to work out which.

They are gone, and the repository now offers exactly one branch. Nothing was lost with them: every
change that ever became a pull request is kept by GitHub under that pull request permanently, which
was checked rather than assumed. The repository is also now set to remove a branch automatically
when its change is merged, so the list does not fill up again.

### An import that arrives short of details now tells you how many (BL-110)

Two of the twelve bundled reading orders contain issues that Marvel's own data no longer holds
anything about: 63 of them, in the two Ultimate Universe orders. They import as normal and appear in
your list with a title, a number and a link, but no cover and nothing to open in Marvel Unlimited.
Nothing was said about that, so the list simply looked wrong.

Importing now says so. If any issues arrived that way you are told how many, and if any issues have
no Marvel Unlimited link at all you are told that as a separate number, because those two things are
not the same and only one of them means the issue cannot be opened. Nothing you have already saved
changes, and no import behaves differently: the only difference is that the gap is admitted instead
of left to be discovered.

The number used to be read from a field the reading orders carry, and that field only ever counted
the second kind. It read zero for every order this app ships, including the two that have the gap,
so the sentence never appeared. It is now counted from the issues themselves.

### Opening an issue or a change now gives you the right form to fill in (BL-098)

Nothing about the app changes and nothing you have saved is affected. What is new is what you see
when you go to report something.

Reporting a fault, asking for a feature and pointing out a wrong reading order need different things
from you, and asking for all of them in one empty box gets none of them. There are now three forms
that ask for what each actually needs, and a set of links beside them for the questions that have an
answer somewhere else: the security policy, the reasons this is a companion rather than a reader,
where to ask for help, and the list of what is already planned, which may well include your idea.

You can still open a completely blank issue, and that is deliberate rather than left alone. The
security policy tells anyone who cannot report a vulnerability privately to open an issue saying
only that they have one and asking how to send it. Every form here asks for detail and tells you not
to paste anything private, so removing the blank option would leave that instruction nowhere to go.
A check now holds those two documents together.

Opening a change now brings up a form as well, asking for the plain summary first and then the
evidence and the numbers. That is the standard this project already held itself to privately; it is
now visible to anyone who has never read the internal notes.

### There are now written answers to how to help, where to ask, and who decides (BL-097)

Nothing about the app changes and nothing you have saved is affected. What is new is four documents
for anyone who wants to do more than read comics with it.

Until now the only guidance was buried in a long section of the front page written for people who
already knew the project, plus a security policy. There was nothing saying what kinds of change this
project will turn down whatever their merits, nothing setting a standard for how people treat each
other, nothing telling you where a question belongs when the answer is that it belongs with Marvel
or with the outside comic database rather than here, and nothing explaining how anything gets
decided or in what order.

So: a guide for people making changes, which is blunt about what will be declined and warns twice
about a page in the app whose buttons destroy your saved reading on purpose, since it exists to test
that the app can put it back. A short code of conduct, which names a way to raise a concern about
the maintainer that does not go through the maintainer. A guide to getting help, which separates a
problem with this app from a problem with Marvel's own service or with the outside database it reads
from. And a record of who decides what, including the honest note that there is one person, no
succession plan, and a written reason behind every decision instead.

Writing them turned up a real error. The front page told anyone changing the app to run four checks
before opening a request, and said those four were what runs automatically. Six run automatically.
Someone following the instructions exactly would have seen everything pass on their own machine and
then failed on two checks they had never been told about. Both are now listed, and a test recounts
them from the automation itself in both places that state the number, so it cannot drift again.

### The release check now asks what the comic database holds, not just whether it answers (BL-111)

Nothing about the app changes and nothing you have saved is affected. Before a release, a check runs
against the outside comic database this project takes its issue details from. It confirmed that the
database was answering and that its replies had the shape the app expects, and it never asked how
much the database actually contains.

That matters because the database has stopped growing. The publisher's own data service shut down at
the end of October 2025, and the copy this project reads from ends on exactly that day. That belief
is written down in several places here, and until now nothing in the project would have told anyone
if it turned out to be wrong.

The check now measures three things on every run: how many issues the database holds altogether, how
many it holds for Ultimate Black Panther, whose reading order here runs three issues past the end of
it, and whether those unfillable issues still add up against what the database says it has. All
three are recorded as counts taken on a named day rather than as targets to grow towards, so a
number that moves in either direction is reported as news about the source rather than as progress.

### Notes that chose the repeat checker now say when they were measured (BL-107)

Nothing about the app changes and nothing you have saved is affected. One of the checks on this
project's own writing looks for paragraphs that have been pasted twice. It ignores anything shorter
than three lines, and the note explaining why three counted every repeated passage across the
project's written documents to arrive at that number.

The note was written in the present tense, so it read as a description of the documents as they are
rather than as a count taken on a particular day, and the documents have grown a good deal since.
Re-taking the count went wrong twice over. The note said six documents without saying which six, so
a first attempt counted the wrong six, came out at 113 against the 124 claimed, and concluded the
original number had been invented. A review re-derived it a second way and found the opposite: with
the right set of documents every one of the five numbers reproduces exactly.

So the note's real fault was never a wrong number. It was that it described what it had counted
instead of saying it, which left a correct measurement looking made up. Every number now carries
the day it was taken and a rule for working out which documents were read, in both places the note
appears, and the same was done for a second pair of figures beside it that had genuinely drifted.
The wrong turn is written down too, since it is the evidence for why saying which documents matters.

The decision itself survives untouched, and re-taking the count is what shows why: the reason for
choosing three has held in every version of the documents since, while the corpus it was read from
grew by about a third.

A gap this turned up is written down for later rather than fixed here: the note promises that a
genuine three-line repeat would be raised and explained, but only one of the documents is actually
scanned, so everywhere else that promise waits on somebody noticing.

### The count checker now reads the roadmap's second summary too (BL-105)

Nothing about the app changes and nothing you have saved is affected. The project's list of planned
improvements opens with two summary paragraphs: one about everything in the list, and one about the
eighteen items that came out of a single review. Both say how many are still waiting and which have
been finished.

Only the first was checked against the list underneath it. The second was ordinary prose, so when
items in it were finished nothing noticed. Twice it went wrong, both times on the same day, saying
nine were waiting when eight were and leaving a finished item out of its roll call. It stayed wrong
across two rounds of work and every automatic check passed the whole time, until somebody happened
to spot it by eye.

The checker now looks for the shape of those sentences instead of one particular sentence, so both
paragraphs are checked by the same handful of lines and a third would be checked for free. It also
works out which sentences are describing the check rather than making a claim, which matters because
the written record of this change quotes both shapes. A review of the change found one way the new
checker could fall silent instead of complaining, and it now says so out loud rather than passing.

### The citation checker now sees claims about files with no extension (BL-104)

Nothing about the app changes and nothing you have saved is affected. This is one of the checks that
runs before any change is accepted, watching the notes scattered through the project that point at a
particular line of a particular file, so that those notes cannot quietly go stale when the lines
move underneath them.

The check recognised a file only when its name ended in one of seven familiar suffixes. Two notes
pointing at the file that decides what this project keeps out of version control were therefore
never watched at all, and both happened still to be right, which is luck rather than a check. A file
is now recognised by being a file in the project rather than by how its name ends, so those two are
watched like every other note, and a note pointing at a dot-named file that does not exist is called
out instead of passing in silence.

### Two tabs no longer overwrite each other's progress (BL-084)

If you had the app open in more than one tab, whichever tab you clicked in second would quietly wipe
out everything the other one had marked since you opened it. Nothing warned you, and the lost
progress was not recoverable. This was reproduced with two real tabs: one issue was marked read in
each, and only one of them survived.

Two tabs now stay in step. Marking something read in one tab updates the other straight away,
without a reload, so the two agree and both tabs' work is kept. If a tab somehow falls behind
anyway, its next change is refused rather than applied, and it tells you plainly that another tab
saved something newer and asks you to make the change again, which now works.

Nothing you have already saved is affected, and backup files you download are unchanged, so a backup
taken before this update still restores exactly as it did.

One more fix came out of reviewing the above. If the app cannot read your saved data it shows a
recovery notice offering to set that data aside and start you off empty. In a second tab, that
offer could get stuck: the button did nothing, however many times it was pressed, and the notice
went on pointing at it. It could also hand back the wrong copy of your data if you asked to download
one. The offer is now withdrawn as soon as it stops making sense, and it says why, instead of
failing silently.

### Extended the number-spelling range a build check had run out of (BL-116)

Nothing about the app changes and nothing you have saved is affected. One of the checks that runs
before any change is accepted compares numbers written out as words in the project's planning
documents against the real totals, and it only knew how to spell numbers up to sixty-nine. Finishing
the seventieth job took it past that.

It was built to stop rather than guess, which is what happened, so the failure was loud instead of
silent. It can now spell up to ninety-nine, and a new check makes sure it can always spell the
largest number those documents actually use, so the next time the range runs out it will say so
directly instead of surfacing as several unrelated failures.

### Updated the linter to ESLint 10 (BL-115)

Nothing about the app changes and nothing you have saved is affected. This is the tool that checks
the project's own code for mistakes, and it had been stuck on an old version because the update
arrived broken.

The new version stopped including a piece it used to come with, so the update could not even start
until that piece was asked for by name. Once it ran it pointed out four things in the code: three
variables given a starting value that nothing could ever read, and one place where an error was
reported onward with its explanation but without the original error attached, which is the sort of
thing that makes a failure harder to diagnose later. All four were fixed rather than silenced.

Fixing it also caught the security notes describing the project's tooling by a count that the update
had made wrong, and that sentence was corrected at the same time.

### Bounded what a restored backup may contain (BL-085)

A backup file is now refused before it is read if it is larger than 8 MiB. The largest backup this
app can write is 1,560,536 characters, measured with all twelve shipped orders imported, every issue
read and every issue annotated to the note cap, so the limit sits far above anything honest while a
file picked by mistake costs nothing to reject.

Restoring a hand-edited backup now applies the same limits as creating a list by hand. A list name is
capped at 200 characters and its description at 2,000, matching ordinary creation, and issue title,
series name, description, creator names and every date, id and short code an issue carries are
capped alongside them. Previously all of these came through at whatever length the file declared,
and a single issue could build a seven-million-character tracker on its own.

A backup may also declare at most 250,000 issues and 250,000 lists, refused before the state is
built rather than after. That ceiling is set above anything you could reach rather than as a size
limit: it is around six times the issues and three times the lists that browser storage holds, so it
cannot refuse a tracker you built yourself, and it cannot refuse the copy the app keeps so that you
can undo a restore. A tracker too large for your browser is still refused by the save itself, with
the message it always gave. Backups written by the very first version of this app are counted too.
They keep their issues inside their lists rather than in a list of their own, and until now that
meant they were not counted at all: a 1.5 MiB file of that shape passed every check and built 50,000
issues.

That ceiling reached further than it was measured for. It also counted your read markers, your
availability overrides and your notes, and those are far smaller than an issue, so browser storage
holds several times more of them than the ceiling allowed. A reader who had annotated more than
250,000 issues would have been told their own saved data was too large to give back: the app would
save it happily, and then refuse it when they pressed **Undo last restore**. Those three now have a
ceiling of their own, set above what a browser can hold, so the app can never refuse you a copy of
your own tracker. Nothing you have saved is affected, and no ordinary tracker comes near either
number.

A backup naming the same list over and over in its running order used to be carried through entry by
entry. 300,000 repetitions of a single list fitted comfortably inside every other limit, survived a
reload, and made the app add 300,000 tabs to the rail on every update. Repeats are collapsed now,
including the ones written in a form that is not quite a name: a first attempt at this collapsed only
the plainest of them, and a file naming the same list 300,000 times in a slightly different way went
through it untouched.

Restoring a backup with a great many lists in it is no longer slow out of all proportion to its size.
The step that puts each list into the running order compared it against every list already there, so
the work grew with the square of the count: a 5.4 MiB file of 250,000 lists took 26.6 seconds, during
which the tab did nothing at all. It now takes a tenth of a second.

Restoring a backup written by the very first version of this app is no longer slow in the same way.
Those backups keep their issues inside their lists, and every issue was being added in a way that
recopied the whole collection, so the work again grew with the square of the count: a 6.1 MiB file of
250,000 issues took 96 seconds and then gave up with an error no reader could act on. It now takes a
tenth of a second and finishes.

The same was true twice more in the same step, for the two things one of those old backups is mostly
made of, and the first attempt at the paragraph above did not cover them. Every reading order added
recopied all the orders already added, and every issue marked as read recopied every issue marked as
read so far. Both grew with the square of the count again, and the orders were much the worse of the
two: a file of 5,000 empty orders is a sixth of a mebibyte, small enough that nothing about it looks
demanding, and it froze the tab for nearly 17 seconds. A file with 80,000 issues marked as read took
over 9. Restoring either now takes a few hundredths of a second, and the largest files these limits
allow finish in well under a second.

An over-long issue link or cover URL is dropped rather than shortened, because a shortened link is a
link to the wrong page.

### Fixed

- **Erasing all your data now takes the leftover restore copy with it.** The confirmation says it
  clears everything this browser has stored and that it cannot be undone. It did not: if you had
  restored a backup at any point, a whole second copy of your tracker stayed behind, the **Undo
  last restore** button stayed on screen, and pressing it genuinely brought the erased lists back.
  That copy is now removed, and only once the erase itself has been written, so a browser that
  refuses the write leaves both your data and the working undo exactly where they were. If a
  browser refuses to remove the copy, the page says so and names the button that still holds it.
  Starting fresh from the unreadable-data screen deliberately keeps its copy: that route promises
  only to replace saved data it could not read, and the undo it offers still gets your lists back.
  A second leftover goes with it: if a past restore failed to tidy up after itself, the app could be
  holding a spare copy of your tracker that nothing ever showed you, and erasing now clears that too.
  One thing erasing still does not reach is a rescue copy the app took of saved data it could not
  read. Those stay listed on the same screen with their own remove buttons, so you can see what is
  left and clear each one yourself.
- **A note for maintainers: the map of what the app stores was wrong about one of its own names.**
  The table listing every name the app writes to browser storage said the copy behind the undo button
  was removed by nothing and was deliberately never removed. That was not true: when a restore fails
  and there is no earlier undo to put back, the app clears that slot rather than leave a button
  offering to swap in data that is already on screen. Nothing you have saved is affected. This change
  does not alter that behaviour, and only the written description of it was wrong.
- **Buttons now answer to the words printed on them, so voice control can reach them.** Someone
  who drives a computer by speaking says what they can see: "click add to library". A button here
  showed "+ Add to library" but was described to the software as "Add House of M to library", with
  the order's name pushed into the middle of the phrase, so the spoken words did not match and the
  click never happened. That was true of every button of its kind in the app. Counted in a real
  browser with an order open, 124 of the 303 buttons and links on screen could not be activated
  this way. All 124 now can, and they still say which order or issue they act on, which is what a
  screen reader needs. Nothing on screen moves and nothing you have saved is affected. The one thing
  you may notice is the tooltip that appears when you rest the pointer on a cover in the "Coming up"
  strip: it now reads the same words as the caption underneath it rather than a differently worded
  sentence.

  A related worry turned out to be groundless and was dropped rather than fixed. The project's list
  of planned improvements said the two-line description on each catalog card would lose text when a
  reader turns up the spacing between lines and letters, which some people need in order to read at
  all. Measured with those settings on, the box gets taller rather than shorter and still shows two
  lines, and the full text was already one click away in the card's preview. The measurement is
  written down so the next person does not repeat it.

### Changed

- **Twelve reading orders quietly contain 63 entries the app knows almost nothing about, and the project's
  record of where its data comes from now explains why.** Marvel shut its metadata service down on
  2025-10-29. Everything published after that date is missing, and the two Ultimate universe orders
  are where it shows: 34 entries in one and 29 in the other arrive carrying nothing but the issue's
  name, its number and a link to it. No date, no cover, no credits. Those two sets overlap, so what
  is missing is 34 issues rather than 63. Nothing you have saved is affected, and 60 covers sampled
  from across the ones already stored all still load, so this is about issues added from here on
  rather than anything already on your screen.

  Three other comic databases were checked to see whether they could fill the hole. One of them,
  run by a long-established non-profit, has the three that were checked and does permit its records
  to be reused. None of the three can supply cover pictures. The most promising one hands out a
  picture address that its own servers then refuse to serve, which was confirmed by opening that
  address in a real browser rather than by reading anyone's documentation. So the honest answer is
  that the written details are recoverable and the artwork is not, and that split is now written
  down where the rest of the data's history is kept.

  Three separate faults were found while establishing this, and all three are about the app being
  misleading rather than broken. It marks those 63 entries as fully described when they are all but
  empty, it never mentions that an order arrived incomplete, and the check that watches the comics
  database only asks whether it answers, not whether it still covers anything. All three are now on
  the project's list of planned improvements. Reading the list back also turned up two counts in it
  that had been left behind by earlier work, and those are corrected.

### Added

- **The app now says exactly what leaves your computer, instead of saying nothing does.** Two
  screens told you nothing is uploaded. That was the wrong kind of reassurance: it is easy to write,
  hard to keep true, and it disagreed with the read-me, which described the two downloads correctly
  on the same subject. What is on screen now is the accurate version. Your reading progress and
  your notes are saved by your own browser and are never sent anywhere; there is no account, no
  analytics and no tracking. Starting the app asks the comics database whether it is reachable,
  which is what the status light reports. Searching for issues sends what you typed, and so does
  asking an imported line to find its own match; searching the catalogue, series or creators is
  answered from files already on your machine, but adding a whole series or a creator's issues then
  asks the database for every issue it lists, which is the longest run of requests the app makes.
  Filling in
  missing details sends every issue number still missing them, across every list you keep. Cover
  pictures are fetched from Marvel's own image servers as they appear, and turning cover art off
  hides them without stopping them being fetched. Opening an issue asks the comics database for the
  reader link when this copy does not already have it, then hands that one issue to Marvel's reader,
  or to marvel.com whenever no reader link can be found, including when the database cannot be
  reached.

  The read-me was the precise one and was still wrong in one clause, in the opposite direction. It
  promised your lists are never sent, and the issue numbers in a list are exactly what a request for
  that issue's cover or details carries. So one document undersold what leaves by naming nothing and
  the other oversold what stays by naming something the requests give away, which is the same
  mistake twice.

  A check now holds all six places to one claim, and it is deliberately hard to satisfy by
  deleting a promise rather than by qualifying it. Writing it turned up that its first version
  defended only half of what it appeared to: reverting the read-me on its own left it green. A
  review then found the same hole a second time. The check covered the two long statements and not
  the one-line summary that started all this, so that line could be put back word for word and
  everything stayed green. Later reviews found three more places making the same claim, the security
  policy, the cover art card and a card four above it on the same screen, and all three are covered
  now too.

  The same review found this entry had itself gone one better than the truth in two places, which
  is the habit the whole change is about. It said turning cover art off stops the cover requests.
  It does not: the setting hides the pictures, and it never stops them being asked for, before or
  after. Measured in a real browser with the setting off from the very first paint, the same eight
  requests go out either way. And it promised your lists are never sent, in the paragraph above the
  one explaining that the read-me was wrong to promise exactly that.

  A third review found two more. Saying "looking something up sends what you typed" was true of one
  of the four search boxes: only the issue search leaves your machine, and the catalogue, series and
  creator searches are answered from files already on it. And the first correction to the cover art
  sentence was true about the past and silent about the future, which is the half a reader standing
  at that switch actually needs.

  A fourth review found the same claim in one more place, and it is the one that says most about how
  hard this is. Four cards above the corrected one, on the same screen, a line said cover pictures
  "load directly from Marvel's own servers and can be switched off". Nothing there is false, and the
  two halves share a subject whose first verb is about loading, so it reads as though the loading is
  what stops. That is the same misreading the change had already been rewritten three times to
  prevent, sitting untouched in the one place nothing had looked. It now says the pictures can be
  hidden but are still requested, which is the word that names the thing that actually happens: the
  page loads either way, and it is the request to Marvel that a reader is being told about.

  The same review found the security policy still carrying the sentence this whole change removed,
  in a wider form: nothing you create is uploaded anywhere. Your lists are something you create, and
  the issue numbers in one are exactly what the app asks about. It now says what is true instead,
  that there are no accounts, no cloud services, no analytics and no telemetry, and lets the
  sentences after it describe what is asked for.

  A fifth review found no new wrong sentence, and found instead that the check guarding them was
  wrong in both directions. It had been written to spot the false claim, and every way of spotting a
  false claim also catches the true one, because "no cover is requested" and "there is no reduction
  in requests" are built from the same words and mean opposite things. Seven true sentences were
  being reported as lies, including "switching cover art off cannot stop the requests", while four
  false ones went through simply by saying "hide" or "unchecked" instead of "off". A check whose
  easiest repair is to make the writing less honest is worse than no check.

  So it no longer looks for the false claim at all. Any sentence that mentions the cover art switch,
  in the words the check knows for it, has to say that the pictures are still asked for, in words the
  check knows for that, and the cheapest repair is to add the truth rather than remove it. Both of
  those lists are enumerations and neither is complete. A sixth review got past the first four times
  by writing "without cover art" and "disable the images", and a seventh got past it twice more. Both
  rounds of gaps are closed and it remains a list.

  The harder problem took four rounds and three wrong answers. A true clause about something else
  will pardon a false one sitting beside it: "no cover is requested, your notes are unchanged" says
  one true thing and one false thing, and the check was reading the true half. The first two attempts
  reached for the punctuation, refusing an acknowledgement separated from its request by a comma and
  then one separated by a conjunction. Both were rejected as written, because at that width they are
  the wrong instrument: run against the 55 true sentences the check is now proved against, and against
  the coordinator list as the fourteenth round leaves it, the first refuses 6 of them and the second 9.
  Both together refuse 10. That cost is real, and so is what it buys, which earlier drafts left out:
  the first closes 7 of the 18 recorded escapes, the second 4, and both together 8. The case for
  applying them per branch is that doing so closes the same escapes for none of the cost. What separates the two
  cases is not the punctuation but the subject: "your notes" is a different subject, and "regardless"
  is not a subject at all. So the acknowledgement now has to be about the covers, by name or by
  pronoun, in whichever clause is making the assertion. A thirteenth round then found both marks are
  right after all for the branches that carry their own subject, and they are applied there.

  The third wrong answer was deciding which clause that is. A trailing clause was treated as making
  its own assertion when it carried a verb from a list of thirty, and as leaning on the clause before
  it otherwise. That is the wrong way round, and an eighth review demonstrated why with four
  sentences whose verbs were "loads", "look", "survive" and "behaves". A verb missing from the list
  made a false clause look like it was leaning on its neighbour, so it borrowed a subject about the
  covers and passed, and nothing was refused to signal it. All four had been caught two rounds
  earlier. The test is now inverted: a trailing clause asserts unless it is one of a listed set of
  subjectless fragments, so a gap in the list refuses a true sentence instead, which is loud and
  repairable. The same review found "one" and "each" being read as covers pronouns, which pardoned
  "no cover is requested, and each of your lists is unchanged". They are gone.

  Together those close five of the six passages the seventh review got past, four of them by the tie
  to the subject, and one of the three recorded a round earlier as unclosable. That third one was
  recorded as unclosable on the reasoning that binding the acknowledgement to the covers would
  convict three of the four acknowledgements the app actually ships, because they say "them" and
  "they". The first half of that was true and the second was not. Three of them do contain a pronoun,
  but only one rests on it: two name the covers by noun in the same breath and a third names the
  image, so a noun-only tie would convict one sentence, not three. Counting the sentences that
  contain a pronoun and publishing that number as the sentences that need one is how the figure was
  reached.

  A ninth review then found the covers tie making the same mistake as the finite-verb list, from the
  other side. It asked whether the asserting clause contained a covers word, and "them", "they",
  "these" and "those" were on that list wherever they appeared. Containing is not being about: "the
  details for them are still fetched" is a clause about the metadata, and dropping it onto the end of
  a lie turned the lie into a pass. Seven shapes of that insertion are now held as false sentences,
  two of them the very entries this file had listed as evasions kept shut. The tie now asks what the
  clause is about. Of the pronouns only "they" counts, and only
  at the head, because "them" is never a subject and "these" and "those" are determiners as often as
  pronouns. The noun was left readable anywhere. Against the corpus as it then stood it cost nothing
  at all, and every shipped sentence
  still passes. It does have one cost, and finding it needed the other half of the proof: rewriting
  the shipped card into another true phrasing produced "they can be hidden, and hiding them changes
  nothing about what is requested", which the tie refuses, because what is hidden sits in the object
  of "hiding" rather than in the subject. It is repaired by naming the covers, and it is now recorded
  as the twelfth refusal rather than argued away, since it is close to wording the card could
  plausibly have shipped.

  A tenth review found the same mistake once more, in the half left alone. Writing the antecedent out
  where the pronoun had been refused restored every pardon: "the details for the covers are still
  fetched" is a clause about the details, and a rule that only asks whether the word is present cannot
  tell it from "the requests for the covers are unchanged". It reached both of the cards on the
  settings page, which the pronoun version had not. The noun is now read the way the pronoun is. It
  counted unless every occurrence of it hung off some other noun through "for", "of" or "about", and a
  word about requesting is the one thing it can hang off and still be about the covers, because the
  shipped copy writes it that way: "the app still asks for the image". The same review found a
  clause-initial "they" being taken as a reference to the covers whatever it actually referred to, so
  the antecedent is now resolved by walking back to the nearest preceding clause and on through any
  further "they", which is the chain the metadata card itself uses. Eight of the nine sentences the
  review wrote to break it are caught and are held as false sentences. The ninth is recorded as a
  third escape: a covers noun buried in a reduced relative clause, "the details the covers carry are
  still fetched", which nothing short of parsing separates from "hides the covers but does not stop
  them".

  An eleventh review found the enumeration back again, for the sixth review running, this time in the
  gap the noun rule allowed between the preposition and the covers word. That gap was a list of
  eighteen determiners, so "the details for the hidden covers are still fetched" stepped straight over
  it, and seven sentences of that shape all pardoned. The fix is not another list but one that cannot
  be incomplete: prepositions are a closed class in English, so all fifty-three are written out and the
  gap becomes any run of words at all. Each of the fifty new ones was measured on its own and then all
  together, and none of them refuses a true sentence, pardons a false one, closes an escape, accepts a
  refusal, breaks a repair or fails a shipped surface. What pays for that is reading the nearest
  attachment rather than the first, and doing so also earned the word "number" out of the request
  words, where it had only ever been papering over the first-match reading, closing "the number of
  covers is unchanged" as it went. The two halves of the check had grown a determiner list each, doing
  the same job twice; the antecedent half now calls the asserting half, so one rule decides both.

  Two candidate rules scored better against the twenty-three sentences written to break the check, and
  neither shipped, which is worth recording precisely because the numbers favoured them. Both decide by
  a word list, so a determiner they have not heard of makes them pardon in silence, while the rule that
  shipped fails by refusing, which is loud and repairable. It bought exactly one such refusal, "Even
  with cover art off there is no reduction in requests", now the thirteenth entry on that list with its
  repair beside it. Four of the twenty-three still pardon, all four the same shape, and they join the
  recorded escapes rather than being quietly left out.

  A twelfth review took the noun rule's two halves separately and got through both. The word the
  covers hang off was read from the same list the acknowledgement itself is built from, and that list
  holds the participles, because "still requested" is how the copy says it. A participle is also the
  one form of a verb that can attach to the noun in front of it, so "the details requested for the
  covers are still fetched" gives the covers a request word to hang off and hands back every pardon
  the round before had closed. Reading only the forms that cannot be a participle fixes it, and still
  accepts both ways the shipped copy writes the word, "the requests for the covers" and "the app still
  asks for the image". Seven sentences of that shape are held as false now, and all seven are caught.

  The other half failed more quietly. That gap was written as word characters, so a character outside
  that class made the whole attachment pattern find nothing, and finding nothing was read as attaching
  to nothing, which is the answer that lets a sentence through. The one gap the rule could not read
  was the one gap it excused. A bracket did it, a quotation mark did it, a hyphen inside the noun did
  it, and so did bold text, a code span and a link, which matters because two of the six surfaces
  checked are read as raw markdown. The gap is now anything at all short of a clause end, which is
  what this entry had already claimed it was. Both fixes were measured apart and together, and neither
  refuses a true sentence, pardons a false one, closes an escape, accepts a refusal, breaks a repair
  or fails a surface.

  Three numbers this entry stated were wrong and are corrected rather than repeated. The determiner
  list replaced last round held eighteen, not nineteen. Walking left accepts most of the recorded
  refusals rather than all of them. And the cost of reading every preposition was described as a
  clause-opening preposition capturing the covers word beside it, when it captures every covers word
  in the clause: "Even without cover art the app still requests every cover" has two and loses both,
  and is recorded as the fourteenth refusal, repaired by deleting a word.

  Two limits are recorded rather than closed, because closing either costs more true English than it
  buys. A trailing fragment with no content of its own is handed back to the clause in front of it,
  which is right when that clause is the true half and wrong when it is the lie, and "no cover is
  requested, regardless" is built out of a covers word and a request word so it reads as its own
  acknowledgement. Removing the six words that do this refuses six true sentences and does not close
  the shape, since dropping the comma evades it again. And the rule that stops "a backup covers every
  list you keep" being read as a claim about pictures also decides whether a passage is examined at
  all, where it works the other way round: "hide the covers you have not read and Marvel is never
  asked for them" is never looked at. Reading the word a second way there catches it and refuses four
  ordinary sentences. Nine escapes are recorded across the two, so closing either later turns the
  suite red.

  The price is now in the repository rather than in this paragraph. Both documents used to say that a
  proof would disagree with anyone who quietly closed one of these limits, and no such proof was in
  the repository: it was a scratch file on one machine. The whole corpus is now a test. It holds 55
  sentences written to be true, 121 written to be false, the 18 passages that still pardon themselves,
  and 25 true sentences the check refuses, each stored beside a repair that is itself asserted to
  pass. Closing an escape or accepting a refusal turns the suite red rather than passing silently,
  which is what those sentences claimed all along.

  Those 25 are a regression list, not a bill. Calling them the cost of the check, which this entry
  did, reads as though they were every true sentence it refuses, and they are nowhere near it:
  twenty-eight more were written in the words a maintainer would actually use and fourteen of them
  were refused. What the list buys is that a refusal already known cannot start being accepted
  without the suite saying so.

  Six of the 25 do not name the covers in the clause that asserts: four say "the requests" without
  saying which, and two lean on "one" or "each" as a word for the covers, which the check stopped
  accepting in the ninth round because "each of your lists is unchanged" pardoned a lie with it. Five
  of those six are repaired by naming the covers; the sixth needs the parenthetical moved as well. The
  next five do name them in the sentence but not in the
  asserting clause, because a parenthetical sits between the subject and its verb, and all five
  repair by moving that parenthetical rather than by adding anything, four of them to the end of the
  sentence and one to the front. So the claim that every repair adds truth rather than removing it,
  which this entry made for three rounds, was not quite right either. The twelfth is the
  object-pronoun sentence described above, the next two are the clause-opening preposition, the
  next six are the thirteenth round's, described below, and the last five are the fourteenth's.
  Walking left to find the subject would accept the middle
  five, and it was measured: it also pardons fifty-seven of the hundred and twenty-one
  false sentences. A passage that says two things and means one of them still needs a reader.

  A thirteenth review got through the rule that decides which clause is doing the asserting, twice. A
  sentence with no full stop, semicolon or comma in it is a single clause, so the clause being checked
  was the whole sentence, and the words that switch the covers off supplied the mention of covers the
  check was looking for. Anything resembling an acknowledgement anywhere in the sentence then excused
  the lie beside it. The mirror of that was the distance allowed between an acknowledgement's two
  halves, which could cross a comma while the clause reader treated a comma as a clause end, so the
  two halves were checked against clauses neither of them was in. Twelve sentences of those two shapes
  are held as false now and all twelve are caught. The fix is the punctuation rule this entry rejected
  three rounds ago, applied to the branches that carry their own subject and to none of the others,
  which is the distinction the earlier measurement had missed: applied to all of them it refuses ten
  true sentences, though it also closes eight of the recorded escapes, which earlier drafts of this
  paragraph left out and which is why the per-branch form is the better answer rather than the only
  one. It costs two true
  sentences, both of which have a comma form this check refused before the change and refuses after
  it, so the rule is more consistent rather than stricter. The round before was also found too strict
  in the opposite direction, refusing "a request is still sent for each cover" along with the evasion
  it was aimed at; a participle counts again when a form of "be" or a request noun stands in front of
  it, which recovers three true sentences and reopens none of the seven evasions. Four true sentences
  of the same shape are still refused and are recorded with repairs.

  A fourteenth review found that whole rule resting on a list of seven words, and re-joined the lies
  it had just closed with a conjunction outside the list: "because", "when", "if", "since", "then",
  "after", "but" and "yet". All forty variants passed again. That is the same failure this item has
  paid for five times: a rule written as a list somebody wrote out by hand, where the missing word is
  the way through. The list holds twenty words now, and widening it was measured as costing nothing at
  all, refusing no true sentence, pardoning no false one and breaking no repair, while catching
  twenty-six of the forty. Six of the rest are the price of leaving "but" and "yet" out, which the
  About view's own sentence needs, and eight the price of letting a trailing fragment keep its wider
  reach. One of each is recorded as an escape rather than all fourteen, because both families run to
  as many sentences as there are conjunctions, and a list of them would be the same mistake again.

  Widening the list costs five true sentences, every one of them two things said about one subject:
  "the covers are hidden and still requested" cuts at the "and" and leaves the second half with no
  subject in it. Not cutting when the following words have no subject of their own would accept all
  five, and it is written down as rejected rather than passed over, because every way of testing for
  that is another hand-written list. One of the five is the About view's shipped sentence with "and"
  in place of its "but", which says what the class costs better than any argument: the rule does not
  care which word joins two predicates, and the copy does. All five are recorded with repairs.

  Thirty-seven deliberately broken versions of the shipped sentences are tried against the real files
  and all thirty-seven are refused. Fifteen true rewrites in different true words are tried as well,
  and thirteen are accepted. Exactly two are not: the sentence the subject tie costs, and the one the
  thirteenth round costs, "the image is requested and unchanged", which that round already
  records as a refusal with its repair, so the file-level harness and the corpus in the tree name the
  same sentence independently. A third rewrite stopped passing in the eighth round and was then
  repaired in the list itself, so what the fifteen hold is its repaired form and it passes; naming it
  alongside the other two, as this entry did, made three failures out of a list that has two. It found a
  third in the tenth round, "the app still asks for the image", and that one was repaired in the
  instrument rather than in the corpus, because the copy's own verb is a fair way to write it. Eight
  ways of undoing the eighth round's repairs were each applied on
  their own, three more undo the ninth round's, five more undo the tenth round's, six more undo the
  eleventh round's, five more undo the twelfth round's, six more undo the thirteenth round's and six
  more undo the fourteenth round's; every
  one turns the suite red, naming which
  test or which sentence defends it. Two
  of the eleventh round's six first reported caught while proving nothing, because the replacement text
  used to
  build the broken version carried a dollar sign before a backtick, which JavaScript reads as a
  reference back into the match, so the broken version would not parse. A version that will not parse
  fails every check in the file and defends none of them, and both were rebuilt until they failed on
  the sentence they are there to defend. The count of distinct repairs needed no broken version to
  prove it can fail: adding the fourteenth refusal turned it red by itself. Two of the fourteenth
  round's six needed correcting before they proved anything: one replaced a word everywhere in the
  file and hit an earlier occurrence than the rule, and one was aimed at a sentence that turned out to
  be caught for an unrelated reason, so removing the word it was meant to defend changed nothing. Both
  showed up as a broken version reporting no failure, which is the only signal that catches this.

  A fifteenth review found the last count in the guard that nothing checked, and it had gone stale
  exactly as the case for checking counts predicts. The note above the true sentences says how many
  of them are repaired forms of refused ones; it said nineteen and there are twenty-four, because the
  round before added five and updated every count except the one no test read. It is checked now, and
  it counts the entries rather than the distinct forms, which is what lets it fail on its own: every
  repair is already required to be held as a true sentence, one requirement per refusal, so the only
  way the two numbers can disagree is the same repaired sentence written into the list twice. Writing
  one in twice turns that check red and nothing else.

  The same review found something the guard cannot reach at all, and it is this item's original fault
  surviving where the rule does not look. All three places that set out what leaves your machine
  listed the reachability check, the issue search, the detail fetch, the cover fetch and the reader
  link, and left out the largest request the app makes: adding a whole series, or everything a
  creator worked on, asks the comics database for every issue it lists and keeps asking until it has
  them all. Two of the three then said in the same breath that searching for a series or a creator is
  answered from files already on the machine, which is true of the search and not of the add that
  follows it, so the sentence pointed away from what was missing. The guard works by taking any
  sentence about the covers switch and requiring it to admit the covers are still fetched; a sentence
  nobody wrote is outside it by construction. All three now name the series and creator fetch,
  asking an imported line to find its own match is named beside the search it resembles, and the
  clause is held by a rule rather than left as prose that could be dropped without anything noticing.
  Deleting it from any one of the three turns the suite red naming that one.

  The harness that proves these checks can fail needed a fix before it proved anything, and it is a
  version of the same lesson: launching the test runner one particular way on this machine exits with
  no status and no output, which the harness read as a failing baseline, so it stopped and reported
  nothing. Running the tests the way the project itself does restored a real baseline, and all four
  new broken versions then failed on the check they are there to defend.

- **The read-me now credits Comic Book Herald, which is one of the reasons this project exists.**
  Nothing in the app changes and nothing you have saved is affected. It sits alongside the two
  companion sites already listed there, and it earns the place twice over: it publishes the
  editorial guides that explain what is worth reading and why, rather than only what order to read
  it in, and one of the reading lists that ships with this app was put together here but takes its
  division into volumes from that site's guide to the collected editions. That second fact was
  already recorded in the provenance notes and in the list itself, in those same terms, so the only
  thing missing was the credit where a new reader would look for it.

  The project's ranked list of planned improvements records this change too, which it nearly did
  not. The argument for skipping the record was that neither companion site already listed in the
  read-me was added under one, and that turned out not to be a precedent: both were added before the
  list and its rules existed. Writing the record moved two entries into the ranking, and eleven lines
  elsewhere in that document state a figure derived from that table. All eleven had to change. The
  check that guards those figures sees seven of them and is blind to four, and a review caught three
  of those four, which is the same fault the document files jobs about. It also turned up a figure
  that was true when it was written and has drifted a long way since, which is now filed as its own
  job rather than fixed here.

- **The project now says plainly where its comic data came from, and no longer claims a licence
  over parts of it that were never the project's to license.** Nothing you have saved is affected,
  and on screen only four sentences change. Three were saying the wrong thing, two of those on the
  About page and one on the Backup and settings screen, and one of the three told you the bundled
  reading lists were not put together here when most of them are. The fourth was reworded to match
  and says the same thing it did. The comic details shown in the app were never written here:
  they came from Marvel, passed through two other people's projects, and arrived with terms nobody
  had written down. A new page in the documentation traces that path hand by hand, lists exactly
  what was copied and how much of it, and states what the project's own licence does and does not
  cover. It deliberately stops short of saying whether any of it can be republished, because that is
  a question for a lawyer and not for a document, and it is now recorded as an open question rather
  than quietly assumed to be settled.

  One check turned an assumption into a correction. The project the data was taken from was believed
  to be MIT-licensed, and it does say so on its front page. Looking properly found it has no licence
  file at all, and that the one place it does declare MIT names its program code and says nothing at
  all about the folder this data came from. So the honest answer is that permission was given for the
  code and never mentioned for the data, and that is now what the project says rather than the more
  comfortable version.

  Alongside that, each reading list used to describe where it came from in the same field meant for
  its licence, so a reader could not tell which of the two they were being told. Those are now
  separate, the licence field will only accept something written in the standard shape a licence name
  takes or an explicit "not established", and every list the project compiles itself has to record
  how it was put together. That last rule is written so that a new list added later is covered
  automatically, rather than only the ones anybody thought to name.

- **The automated checks now run a fixed, reviewed version of the third-party tools they borrow,
  rather than whatever the latest version happens to be that day.** Nothing about the app changes
  and nothing you have saved is affected. Those tools are maintained by other people, and asking
  for the newest one meant agreeing in advance to run whatever they published next. The project now
  names an exact version it has looked at, and an automatic weekly proposal offers newer ones for
  review instead. The checks also stop handing those tools a key they never needed, and stop letting
  a change to the project's own dependency list run code of its own during setup. Tests hold all
  four of those properties so a later edit cannot quietly drop one, and they read every automated
  check the project has rather than the one they were written against.

- **Automated checks now have a time limit, so a stuck one gives up in minutes rather than in
  hours.** Nothing about the app changes and nothing you have saved is affected. Before this, a
  check that hung had six hours to do it, which was never a deliberate figure: it was simply what
  happens when nobody sets one. Measured over 241 runs, no check has ever taken longer than half a
  minute, so the limits now sit at several minutes each, generous enough that a slow day stays green
  and only a genuine hang goes red.

  Which check the limit sits on turned out to matter more than the number, and it needed testing
  rather than looking up. Putting the limit on the whole batch reports the result using the same
  word this project uses for the harmless, everyday case of a newer change replacing an older one
  mid-run, which everyone here has been taught to read as "nothing is wrong". A real problem
  reported in those words would have been ignored by design. Putting the limit on each individual
  check instead reports it as a plain failure and names the check that overran. So each check now
  carries its own limit, the batch keeps a wider one behind them purely as a backstop, and a further
  check makes sure that ordering cannot quietly drift apart later. The notes that teach contributors
  how to read a failed run now carry that exception, since they are where the misleading word was
  being taught.

- **The project now checks, before anyone could ever make it public, that nothing private has been
  written into its history.** Nothing about the app changes and nothing you have saved is affected.
  Two separate things are checked on every change. The first is that the working notes each writing
  session leaves behind stay on the machine that wrote them, which is now enforced by a rule rather
  than by anyone remembering; the six notes that were deliberately published as the project's design
  rationale are untouched. The second is that nothing looking like a password, a key or one
  machine's private folder path has ever been committed, anywhere in the record, not merely in the
  current version of the files. The answer today is that there is nothing to clean up, and that
  answer is now re-checked automatically instead of being a thing somebody once looked into.

  Getting the second check right meant discarding the first attempt at it, twice. Asking this
  machine for everything it holds turns up hundreds of internal working markers that no copy of the
  project ever receives, so a check built that way would have complained forever about things nobody
  could remove. What it looks at now is what a copy of the project would actually contain. Then a
  review found that the check was quietly reporting success over things it had never looked at: two
  files it had been told to skip entirely, anything too large, anything it mistook for a picture, and
  on an abbreviated copy of the project, essentially everything. It now says out loud what it left
  out, skips one known example at a time rather than a whole file, reads the text format this
  project's own tools write by default instead of discarding it, asks the service what copies exist
  rather than trusting what it last heard, and refuses to answer at all when it has been handed too
  little to answer from. It also now recognises a folder path from this machine in the four further
  shapes a program writes one in, having previously only recognised the one a person would spot.

- **The project now watches its own development tooling for known security problems, and says how
  fast each one has to be dealt with.** Nothing about the app changes and nothing you have saved is
  affected, because none of the packages involved reaches your browser: they are the tools used to
  check the code before it ships. Automatic alerts and automatic repair proposals are now switched
  on. Routine updates are collected into one weekly review rather than arriving as a stream of
  separate ones, and a repair for a genuine security problem arrives as soon as the problem is
  known rather than waiting for that weekly slot, with everything it touches gathered into a single
  review. The rule for how urgently to act is now written down beside the settings that act on it,
  rather than being decided afresh each time. One protection could not be turned on: the service
  does not offer secret scanning while a project is private, which this one still is, and a request
  to enable the related push protection is accepted and then quietly does nothing, so that is
  written down too rather than left to look like cover the project does not have.

- **The project now has a published security policy, which names a private route for reporting a
  vulnerability rather than an issue anyone can read.** Nothing about the app changes and nothing
  you have saved is affected. The policy says plainly what a vulnerability can even be in an app
  with no server, no accounts and nothing you create uploaded anywhere: the most serious thing that
  can go wrong here is something that silently loses or corrupts the reading progress you have built
  up, and that is now treated as a security issue rather than an ordinary bug. It also says what is
  not in scope, including Marvel's own services, the outside metadata service the app reads from,
  and the deliberately destructive testing page that warns you before every button. The private
  channel itself is not switched on yet, because the service only offers it once a project is
  visible to the public and this one is not. The policy says so rather than promising a mailbox
  nobody is reading, and tells you how to ask for a channel without putting any detail in the open.

- **The roadmap now records what must be fixed before the repository is opened to outside
  contributors.** Nothing about the app changes and nothing you have saved is affected. A new
  current-state study checked security, privacy, data recovery, accessibility, Responsible AI,
  testing, operations, licensing and contribution safety against the code that ships now, rather
  than repeating the historical audit. It found eighteen pieces of work and gave each one an
  evidence-backed backlog entry. The most urgent are a restore path that can report failure after
  changing saved data, a missing private route for vulnerability reports, and a publication gate
  for secrets, history and content that was meant to stay local. Fork pull requests already run
  without repository secrets and with read-only access, the current dependency audit is clean, and
  the product has no AI feature, so none of those was presented as a failure it does not have.

- **You can now see the copies the app keeps when it cannot read your saved data, and remove the
  ones you no longer want.** When a save turns out to be unreadable, the app puts a copy of it
  safely aside before it does anything else, so nothing is ever thrown away on your behalf. Until
  now those copies were invisible and permanent: nothing ever removed one, not starting fresh, not
  restoring a backup, and there was no screen that admitted they existed. Someone who had hit the
  problem two or three times over a few years was carrying two or three whole copies of everything
  they had, and the first they would hear about it was a save failing for lack of room.
  **Backup & settings** now lists them, with the date each was taken and roughly how much room it
  takes, and a button to download or remove each one. Nothing expires on its own and nothing is
  removed without you asking, because no rule the app could apply would know whether you still want
  data it could not read itself. The one copy it will not let you remove is the one belonging to a
  problem that is currently stopping saves, because the message on screen is at that moment offering
  to download it or start fresh and both need it; that copy becomes removable as soon as you have
  dealt with the problem. That protection now holds even if you have the app open in a second tab
  that was already running before the problem appeared, which a review found it did not: that tab had
  no way of knowing anything had gone wrong and would have let you remove the copy. Each copy is
  listed with the time it was taken as well as the date, so two taken on the same day can be told
  apart. If your browser will not list what it is storing, the screen says so rather than claiming
  you have nothing.

- **The check that catches a paragraph written twice now looks at the whole document, not just the
  next few lines.** Nothing about the app changes and nothing you have saved is affected. Until now
  the check only noticed a repeated block when the copy sat immediately after the original, so a
  paragraph pasted further down went unreported. That happened in a real draft, where a copy sitting
  45 lines below its original put stale framing after the numbers that closed a section, and the
  check said nothing was repeated. It now compares every block against every earlier one in the same
  document. The smallest repeat it reports is three lines, which was measured rather than picked:
  across the project's six written documents there are 128 shorter repeats and every one of them is
  deliberate, while there are none at three lines or longer.

- **The check that keeps the project's written claims honest can now tell a renamed claim from a lost
  one.** Nothing about the app changes and nothing you have saved is affected. Every claim in the
  project's documents is recorded against the exact wording of the lines it points at, and also
  against the name of the section it sits in. Renaming a section therefore made the check announce
  that a claim had vanished and an unrelated new one had appeared, when in truth nothing had moved at
  all. Two people worked that out by hand within an hour of each other, which is what prompted this.
  The check now says plainly when a claim's section was merely renamed, while still stopping, so that
  a claim which really did go missing cannot hide behind one that did not. Run over every recorded
  version of the project's history before this change, it recognises twenty-four such renames across
  twelve rounds of changes, which is exactly the set that prompted it.

- **The contributor guide gained a caution about counting how far a line has moved.** Nothing about
  the app changes and nothing you have saved is affected. When a change adds lines without removing
  any, the record of that change describes where they went in a way that is easy to read as covering
  one line more than it does. Read that way, it put a pointer nine lines past what it was meant to
  name. The guide now says how to read it, and notes that this was caught only because the same
  distance was worked out twice by two different methods and the two answers disagreed.

- **Two things this pass learned the hard way are now written down instead of remembered.** Nothing
  about the app changes and nothing you have saved is affected. Both concern the check that keeps the
  project's written claims honest, and both cost time twice before being recorded. The first is that
  when two people are working on branches that have to be merged into each other, choosing one side
  of a clash silently invalidates work already done to re-point a claim at its new location: the
  pointer still looks right and still points at real text, so nothing complains. The contributor
  guide now says so. The second is a job filed for later, to have the check
  recognise that a claim has simply been renamed rather than lost, which two people worked out by
  hand within two days of each other.

- **The advice that pass wrote down turned out to be half wrong, and is now corrected.** Nothing
  about the app changes and nothing you have saved is affected. It said to re-point a claim by
  searching for the text the claim was recorded against, rather than by counting how far the lines
  had moved. Searching is the safer method when somebody else edits the file underneath you, but it
  fails badly when the recorded text is a line that appears more than once, which is common: one
  line of the app's main file that a claim had been recorded against appears seven times in it. The
  search silently picked the wrong copy and left a claim pointing eight lines away from the passage
  it described, where nothing could detect it, because a brand new claim has no earlier record to be
  compared with. Counting the lines found that one error among a hundred and ten moved claims and
  found nothing else. The guide now says to do both and compare the answers. It also records that
  re-pointing claims is not safe to run twice, because the second run moves claims that had already
  been fixed, and that undoing a deliberately broken copy of the code with a checkout rather than a
  stash throws away work you had staged but not yet committed, which happened here and cost two
  finished fixes.

- **The check that keeps the project's written claims honest now understands comments in every kind
  of file it reads, not just in program code.** Nothing about the app changes and nothing you have
  saved is affected. The check reads every file in the project, but it only ever recognised a comment
  the way one programming language writes them. A note in the build configuration, in a web page or in
  the ignore list was read as machinery rather than as a sentence, so a pointer written into one was
  never examined and the rule that catches badly written pointers could not fire there at all. The
  irony was in the project's own advice, which tells a writer to describe a wrong line in words and
  uses a line of the build configuration as its example, in exactly the file where the rule was blind.

  This changes nothing visible today, and that is worth saying plainly rather than dressing up. Every
  pointer outside the written documents was compared before and after: twenty before, twenty after,
  and not one description of a claim came out different. The lines newly recognised as comments hold
  no pointers at all. The hole is closed before anyone falls into it, so the tests are the only
  evidence there is, and eleven deliberately broken versions of the check were watched failing to earn
  them. Three of those eleven exist because review found rules that looked tested and were not, and
  each of the three now has a case that fails without it.

- **The check that keeps the project's written claims honest now says which of its pointers have
  never been checked before.** Nothing about the app changes and nothing you have saved is affected.
  When a pointer to a line of code is recorded for the very first time, there is nothing to compare
  it against, so the check accepts whatever it happens to name and reports that all is well. That is
  true and useless: a pointer aimed at the wrong place on the day it was written stays wrong forever,
  and the last batch of these produced five wrong ones, three of them naming a completely different
  part of the file. Those pointers are now marked as new when they are recorded, so the person
  approving them knows which ones only they can check.

  The check also now refuses a pointer to a span of lines that starts or finishes on an empty one.
  A span written one line too wide still displays correctly, because the display skips empty lines,
  so it reads perfectly while covering a line the sentence was never about. A span can also acquire
  the fault without anyone touching it: moving a paragraph break in the code slides the empty line
  to the edge of a span already recorded, and nothing the check compares changes, so it used to stay
  silent. It is therefore looked for on every run and not only when new pointers are approved. Every
  one of the 492 existing pointers was measured first and none had this fault, so the rule was
  adopted with no backlog of exceptions to grant. It then caught one straight away, and the one it
  caught belonged to this change.

- **The check that keeps the project's written claims honest can now see a shorthand it used to
  miss.** Nothing about the app changes and nothing you have saved is affected. The project's
  documents point at exact lines of code, and an automated check makes sure those pointers still
  say what they claimed when the code moves. Two of them had been written in a shorthand that named
  a line without naming which file it was in, leaning on a pointer earlier in the same sentence.
  The check begins looking at a filename, so it never noticed those two existed, and one of them
  had already come to point at the wrong thing while every check reported everything fine.

  The shorthand is now refused outright rather than made to work, because a line number with no
  file in front of it is unreadable to a person too: found in a search result, or in a list of
  changes, it names nothing at all. Teaching the check to guess the file would have helped the
  check and not the reader. Writing the file name out costs one repetition and it is now required.

  The rule caught its own author three times while being written, twice inside the very comment
  explaining it, which is the shortest gap between a rule and someone breaking it in this project
  so far.

  Checking the pointers this change touched turned up a separate weakness worth writing down. When a
  pointer is written for the very first time there is nothing to compare it against, so the check
  records wherever it happens to land and reports that all is well. Five pointers written for this
  change were wrong, three of them aimed at an entirely different passage than the sentence claimed,
  and all five were found only by opening the file and reading. Making the check print those for a
  person to read is now on the project's list of planned improvements rather than done here, so that
  this change stays about the one thing it set out to fix.

  A review of the change then found that refusing the shorthand had broken a second, quieter use of
  the check. As well as checking the project as it stands, it can be pointed at an older version to
  ask whether it would have caught a problem at the time. Because older versions contain the very
  shorthand now banned, the check refused to run against any of them, which took away the only thing
  that mode is for. A version that has already been published cannot be rewritten to satisfy a rule
  invented afterwards, so the shorthand is now refused only in the version being written, and merely
  pointed out in an older one. A third weakness the review found, that the check only recognises
  comments written the way JavaScript writes them and so overlooks several other kinds of file it
  already reads, is filed as a separate planned improvement rather than fixed here.

- **The project now has diagrams of how the app fits together, which it never had before.** Nothing
  about the app changes and nothing you have saved is affected. The repository explains itself at
  length in words, but until now there was no picture anywhere in it, so anyone wanting to describe
  how the parts connect had to read the code first. There are now three, in a new document for
  people looking at the code: which parts of the app own which, what happens step by step between
  pressing a tick and the screen changing, and where your reading progress is actually kept. They
  are written as plain text that the code host draws for you, so nothing new was added to the
  project to make them work.

  The third one turned out to be the useful one. Setting out to name every place the app writes to
  found seven rather than the four the plan expected, because two of them are written elsewhere in
  the app and one is a family of spare copies named after the moment they were taken. Drawing that
  also turned up a real fault, which is fixed further down these same notes: if the app cannot read
  your saved data for a second time, months after a first time, reloading the page while it is stuck
  kept taking another spare copy of the same thing, every reload, at exactly the moment your browser
  storage is most likely to be full. It was harmless the first time this ever happens to you, and the
  repeat was the part nothing was checking for.

- **The filter you have chosen is now part of the link, so you can share or bookmark a filtered
  view.** Pick Unread on a reading order and the address in the bar becomes something like
  `#/read/list-abc?filter=unread`. Send that to someone, or bookmark it, and it opens showing the
  same thing. Your browser's Back button now steps back through filter changes too, so switching to
  Read and changing your mind is one press away, and the rows move back with it. Two things are
  deliberately left alone: an ordinary unfiltered view has exactly the address it has always had, so
  every bookmark you already made still works, and choosing a filter no longer moves your keyboard
  off the button you just pressed. Nothing is sent anywhere; the filter lives in the part of the
  address that never leaves your browser.

  Two things a review caught before this shipped. If you move through the filters with the arrow
  keys, the whole sweep now counts as one decision, so one press of Back returns you to the filter
  you started from rather than walking you through every filter you passed over on the way. And a
  link naming a reading order that does not exist is now refused in every case; a handful of
  made-up names used to get past the check, leave the app on a blank screen, and still be there the
  next time you opened it.

  A second review round caught one more, in the arrow-key fix itself. If you arrowed away from a
  filter and then arrowed straight back to it, Back afterwards did nothing at all: the press
  registered, but the page did not move. The sweep is now recorded only once you have finished it,
  which means arrowing back to where you started leaves no trace to press Back through, and the
  address you arrived on is still the one waiting underneath.

- **You can now keep notes on a reading order and on any issue in it.** Every row in a reading
  order has an "Add a note" control, and each order has a Note button in its toolbar, next to
  Rename. Notes are yours alone: they are saved on your own device, they show up in your backup
  file so they survive a move to another computer, and they appear in a Markdown export under
  whatever they belong to. A note is limited to 2,000 characters. Clearing the box and saving
  deletes the note, while cancelling leaves it exactly as it was, so you can open one to reread it
  without risk. A screen reader hears the note itself, not merely that one exists. Nothing about
  your existing data changes: orders and progress saved before this release load exactly as
  before, simply with no notes on them yet.

- **A reading order grouped by the trade paperbacks it is collected in.** A lot of people buy Marvel
  in collected editions rather than single issues, and the reading guides written for them are built
  around the volumes. Until now the catalog could only offer a flat run of issues, so a guide like
  that lost its volume boundaries on the way in. The New Ultimate Universe is now offered a second
  way, beside the existing issue-by-issue version: 132 issues under the 23 collected editions that
  collect them, from Ultimate Invasion through Ultimate Endgame. Each volume is a heading with its
  own progress, so you can see that you have finished one book and started the next, and the catalog
  says how many books an order contains before you import it. There is a new filter for finding
  orders of this kind.
  Reading is shared between the two versions, which is the point of doing it this way rather than
  listing the volumes as if they were issues. Tick an issue in one and it is ticked in the other,
  every issue keeps its real cover and its Marvel Unlimited link, and exporting a grouped order
  writes the volumes into the file so re-importing it gets them back.
  Two things are stated plainly rather than glossed over. The volume line-up follows Comic Book
  Herald's guide and could not be checked against Marvel's own data, because Marvel publishes no
  collection records at all for this period. And six issues that Marvel has not collected are left
  out of the grouped version, so it is 132 issues where the issue-by-issue version is 138. Both are
  written on the card before you import.
  Nothing about the lists you have already imported changes.

- **The address bar now knows where you are.** Until now the app lived at one address no matter
  what you were looking at, so the browser's Back button dropped you out of the app entirely, a
  reload always dumped you back on the reading view, and there was no way to bookmark a particular
  order. All three now work the way you would expect from any other site. Move between views and
  the address updates; press Back and you return to the view you came from; reload and you land
  exactly where you were, on the same reading order. You can bookmark a specific order, keep two
  open in two tabs, and send yourself a link that opens straight to the one you meant.
  If you follow an old link to a list you have since deleted, the app quietly puts you somewhere
  real and tidies the address rather than showing you an empty page.

- **A light theme, and a Theme setting under Data.** The app has only ever had one look, a dark
  one. There are now three choices: follow whatever your computer is set to, always dark, or
  always light. The default follows your computer, so if your machine switches to light in the
  morning the tracker does too, without you touching anything, and switches back at night. Pick
  dark or light explicitly and that choice sticks and overrides your computer's. It is remembered
  in this browser alongside your other settings and, like everything else here, is never sent
  anywhere.
  Two things worth knowing. The dark theme has not changed at all. Every colour in it was compared
  before and after this work, all 194 of them, and none moved, so if you never touch the setting
  you will not notice a thing. And the app now checks its own colours: every text-and-background
  combination in both themes is measured against the accepted readability standard each time the
  project builds, rather than being claimed in a comment nobody re-checks.
  That check found three things that were already too faint before this change, in the dark theme
  you have been using since the first release: the outlines of bordered buttons and text fields,
  the outline of an unticked checkbox, and the empty part of a progress bar. They are not made
  worse by this change and the light theme has the same three. They are recorded and scheduled to
  be fixed together rather than quietly patched here, because darkening them changes how every
  button and checkbox in the app looks, which is a bigger decision than adding a theme.

- **A short version of three event reading orders.** The catalog could already show two versions of
  one story side by side, and the Hickman run used it, but every event was offered only in full:
  House of M at 20 issues, Civil War at 31, Secret Invasion at 36. Each of those three now has a
  second, shorter option beside it, containing only the main series: 8, 7 and 8 issues. They appear
  together under one heading, so you pick how much you want to read rather than choosing between
  what look like two unrelated lists.
  Annihilation and King in Black deliberately do not get one, and this is the part worth knowing.
  For both of them the main series is not where the story starts. Annihilation opens with a prologue
  and four mini-series, seventeen issues before the main series begins, and King in Black opens with
  a Symbiote Spider-Man issue. A main-series-only list for either would start you in the middle
  while calling itself the essential path, so the build refuses to make one and says why.
  Nothing about the lists you have already imported changes.

- **Two new Library pages: Everything read, and Added by hand.** The rail's Library section had one
  entry, Progress by series, where the adopted design showed three. The two missing ones are now
  there. Everything read lists every issue you have ticked off, newest first, and Added by hand
  lists every issue you typed in yourself. Each row says which of your lists it belongs to, and
  each page tells you how many issues it is showing.
  The interesting part is what Everything read can show that nothing else could. Deleting a reading
  list has always been careful not to throw away your progress, because the same issue may be in
  another list too. The side effect was that an issue you read inside a list you later deleted
  vanished from the app entirely: it was still recorded, but there was no page it appeared on.
  It appears here, and says "In no list" rather than leaving the space blank, so it reads as a fact
  about your library rather than as something that failed to load. Neither page changes anything;
  they only show you what is already saved.

### Fixed

- **Restoring a backup no longer tells you nothing was changed when your saved data has already been
  replaced.** Restoring is done in stages: the app puts the new data aside, takes a snapshot of what
  is there now so the restore can be undone, swaps the new data in, and then tidies up. Five things
  can go wrong across those stages, and until now all five produced the same message, "nothing was
  changed". For the last two that was untrue. If the tidying-up step failed, your saved data already
  held the restored backup while the screen still showed the data it had replaced, and the app told
  you the restore had not happened. Carrying on from there was the real damage: the next ordinary
  edit you made, marking one issue read, saved the screen you were looking at over the backup you
  had just successfully restored.

  The app now asks your browser what it is actually holding before it says anything. If your backup
  is there, the restore is reported as the success it is and the screen is brought into line with
  it. If it is not there, nothing was changed and that is what you are told. In the rare case where
  the browser stops answering part way through, the app says plainly that it cannot tell what your
  saved data now holds and asks you to reload, and it pauses saving until you have decided what to
  do, which is the same protection it already applies to data it cannot read.

  Two smaller problems came out of the same work. A restore that failed used to spend the undo an
  earlier restore had earned: the snapshot it takes before the swap had already overwritten the
  older one, so the **Undo restore** button would have handed you back the data you were already
  looking at. That snapshot is now put back as it was found when the restore turns out not to have
  happened. And a restore that never took place no longer leaves an **Undo restore** button offering
  to undo it.

  A review of that repair found four more problems, three of them in the repair itself, and they are
  fixed here too. A browser that stopped answering part way through a restore could leave the app
  unable to finish drawing the page, so the message explaining what had happened never appeared and
  the file you had chosen stayed stuck in the box, unable to be chosen again. Putting the undo
  snapshot back could itself fail silently, which left your live data sitting in the undo slot and
  **Undo restore** claiming to have worked when it had done nothing; the app now checks that repair
  landed and withdraws the offer when it did not, and refuses an undo that would change nothing. The
  successful restore was still being reported from the fact that the browser did not complain, rather
  than from asking it what it now holds, which is the exact assumption this whole change exists to
  remove. And restoring a backup into a tracker that was empty offered an **Undo restore** button
  that then had nothing to go back to.

- **Reloading a page that cannot read your saved data no longer keeps taking a fresh spare copy of
  it, and no longer makes the app wrongly refuse to start you over.** This only reaches you the
  second time the app has ever failed to read your data, so most people will never see it, and
  nothing you have saved is affected either way. When a load fails, the app sets your unreadable
  data aside so you can download it, and if it is already holding an older set from a previous
  occasion it files the new one under its own name rather than writing over what it has. That part
  was right. What was wrong is that it worked out what to do again from scratch every time the page
  loaded, so each reload of a page that was still stuck put aside another copy of exactly the same
  thing. Three reloads left three copies of one identical set.

  The cost is not the wasted room on its own, it is what the wasted room then does. All of this
  happens when your browser storage is close to full, which is the usual reason a load fails in the
  first place, so the copies eat the very space they need. On a later reload there was no room left,
  the app took that to mean nothing had been set aside at all, and the button offering to start you
  over with a clean slate then refused, telling you your unreadable data could not be kept safe while
  a copy of it was sitting there untouched. Nobody was permanently stuck, since downloading a copy
  freed the button again, but you were pushed through a step you did not need by a message that was
  not true.

  The app now recognises when it is already holding exactly the data it is about to set aside and
  keeps the copy it has instead of making another. It compares the data itself rather than going by
  the time, which is what lets it tell "this is the same trouble I was already in" from "this is
  something new" across a reload. It never removes anything, and it only ever sets aside fewer copies
  than before, never more, so nothing that was being kept for you stops being kept. Where a browser
  will not let the app look at what it is already holding, it sets a copy aside exactly as it always
  did, so this can never become the reason a recovery is turned down. Eleven automated checks were
  added, four of which were watched failing against the old behaviour first, and the remaining seven
  each watched failing under a change that removes the single protection it exists to describe. Four
  of those seven were written only because that exercise found the "will not let the app look" case
  above to be untested, and review then found it to be untrue as well: the app had stopped asking the
  one place it can always look, so where it could not look around it set aside a second copy of what
  it was already holding. That is the very thing being fixed, and near a full storage it is the
  refusal itself. It now asks that one place directly before looking anywhere else.

  One more fault came out of testing that claim rather than trusting it, and it was the serious one.
  Copies kept from an earlier occasion are named after the moment they were taken, and two taken in
  the same thousandth of a second got the same name, so the second quietly replaced the first. That
  was thought to be impossible, on the grounds that a page cannot load twice that fast. It does not
  need to: choosing to start over also sets a copy aside, so a single page load already does it
  twice, and if you have the app open in another window that changes your data in between, the two
  copies differ and both are kept. The app now picks a name nothing is using rather than assuming the
  clock will not repeat. Losing one of those copies would have meant losing the only remaining record
  of that data, which is the one thing this whole feature exists to prevent.

- **When the app cannot read your saved data, it now keeps telling you why.** The message that
  explains what went wrong sits at the top of the recovery screen, and it used to be replaced by
  whatever happened next. Since saving is paused while you are on that screen, the very next thing
  you tried to do would refuse to save, and that refusal took the explanation's place. Both the
  banner and the notice above it lost it in the same moment, so the one thing on that screen that
  nothing else could tell you, the actual reason your data could not be read, was gone within
  seconds of arriving, and reloading the page was the only way to see it again.

  The explanation is now kept apart from passing notices, so it stays put for as long as saving is
  paused, and anything that fails in the meantime is reported above it rather than over it. It is
  also shown once on the first screen instead of in two places at once. When you resolve the
  situation, by starting fresh or by restoring a backup, the explanation and the notices about it
  are cleared along with the banner, so nothing is left pointing at a screen that has gone. Nothing
  you have saved is affected, and the advice about downloading a copy before starting fresh is
  unchanged.

  One more instance of the same fault was found while reviewing this, and fixed with it. If your
  browser is too full for the app to start fresh, that refusal was announced twice in a row rather
  than once. Screen readers interrupt for this particular notice, because a failure to save must not
  be missed, so hearing it twice was worse than merely untidy.

- **A restored backup could silently lose a reading list.** This only affected a state file or
  backup that had been hand-edited, so it is very unlikely to have happened to you, but it was
  possible and the way it failed was the worst kind: quietly. If a list was stored under one of a
  handful of reserved names that JavaScript gives every object for free, the app would file it in a
  place that is real when you ask for it directly but invisible to anything counting through the
  lists. The list would open and track progress perfectly well, so nothing looked wrong, and then the
  next backup you exported would be written with no lists in it at all while still naming that list
  as the one you were reading. Restoring that backup lost it for good. A related version of the same
  fault let the app start up pointing at a list that was never there, which threw an error during
  boot and left the address bar dead until the stored file was cleared by hand.

  The app now keeps its lists in a container that has none of those reserved names to begin with, so
  there is nothing left to collide with. Nothing about your existing lists, progress or backups
  changes, and no file needs converting. Alongside it, six new automated checks were added, and to
  make sure they were worth having, each one was first run against the old code to watch it fail.

- **A note for maintainers.** The check that keeps this file's evidence links honest was found to
  have a blind spot while this change was being made, and it has been closed. Two separate claims
  were accidentally pointed at the same line of code, one of them wrongly, and the step that exists
  to catch exactly that showed the line only once, so it read correctly and the wrong one was
  approved. The written procedure now says to read one line per claim rather than one per location.

- **The cover-art switch was almost invisible when it was off.** Turn cover art off and the little
  switch beside the label went pale, to the point where it read as a smudge rather than a control:
  in the light theme both the track and the white dot on it were about as distinct from their
  surroundings as pale grey on white, and in the dark theme the track nearly disappeared into the
  page. The words beside it always said "Cover art on" or "Cover art off", so nothing was ever
  genuinely unreadable, but you had to read the words rather than glance at the switch. The
  off-state colour is now noticeably darker in both themes, so the switch, the dot inside it, and
  which way it is pointing are all plain at a glance. Nothing moved or changed size, and the on
  state is exactly the red it always was.

  The check that keeps the app's colours honest now also watches this switch and the red buttons,
  which it had never looked at before, so neither can quietly fade again in a future change. While
  adding those checks it found one more: the white tick inside a checked read checkbox is faint
  against the green in the dark theme. Nothing changed there yet, because the green fill behind it
  already makes a checked box unmistakable and the tick is only a reinforcement, but the number is
  now recorded and printed on every build rather than going unnoticed. That printing had to be built:
  the check used to report only how many faint spots it was carrying, never how faint each one was, so
  a colour could drift further without anything saying so. It now prints the measurement itself.

- **The outline around every button, checkbox and text box was too faint to see reliably.** Buttons
  like Rename, Note, Duplicate and Delete list, the row actions on each issue, the reading filters,
  the cover-art switch, the line marking an issue you have written a note on, and every saved list in
  the Library were all drawn with a border so close in colour to the page behind it that it barely
  registered, especially on a phone in daylight or on a screen where the brightness has been turned
  down. The accessibility standard asks for a boundary three times as distinct from its surroundings
  as those were, and they measured at about a third of what was needed. All of them are now clearly
  outlined, in both the dark and the light theme.
  Nothing changed shape, moved, or changed size, and nothing that is not a button or a box changed
  at all: the fine lines around cards, covers and panels are exactly as they were, because those are
  decoration rather than something you click.

- **The progress bar's empty part is now distinct enough from its filled part to read at a glance.**
  It was possible to raise the contrast between the bar and the page behind it instead, which is what
  the original plan said to do, but every colour that does so in the dark theme is far brighter than
  the red fill, which would have made a bar that is a quarter full look three-quarters full. That is
  a worse outcome than the one being fixed, so the empty part was darkened instead, which is the
  measurement that actually tells you how far through an order you are. Both bars still state the
  same numbers as text beside them, so the bar is never the only way to read your progress.

- **Restoring a backup made by a much older build could show "Invalid Date" as a reading date.**
  Only backups written by the earliest data format were affected, and only if one of them held
  something other than a number where the reading date belonged. Restoring such a backup put the
  words "Invalid Date" on screen wherever that issue's date was shown, and sorted it to an
  arbitrary place. Nothing was lost and nothing else misbehaved, but it looked like a fault
  because it was one. Reading dates are now cleaned up wherever they are recorded rather than on
  one of the two restore paths, so a date the app cannot make sense of becomes the time of the
  restore instead of appearing as broken text.

- **The no-em-dash rule now covers the page and its styling, not only the JavaScript.** When that
  rule was first automated it was written as a lint rule, and lint reads JavaScript. Every word the
  app puts on screen from the page files or the stylesheets was outside it, so the check reported
  green over ground it never looked at. A test now sweeps everything served, found by walking the
  folder rather than by a list of the six files that exist today, so a seventh added later is covered
  without anyone remembering to add it. Comments are skipped, which is not a shortcut: the JavaScript
  rule already ignores comments, measured by running a dash through one, so catching them here would
  hold the page to a stricter standard than the code. Styling can also put a character on screen with
  no words behind it, and the app already does this for the little arrow on a collapsible card, so
  that counts as on-screen wording too and is covered. Nothing in the app breaks the rule today; this
  is about the next thing written, not this one.

- **The backlog checker now refuses a passage that is written twice.** A detail block in the backlog
  stated the same four lines over again, word for word, and it was the paragraph warning a reader
  against a specific misreading, so the stutter landed where it could do most harm. Nothing could
  have caught it: the citation checker only fingerprints lines something quotes, and these were not
  quoted, while the count checker looks at numbers. The checker already refused a whole entry that
  appeared twice, which is the same copy-and-paste slip one size larger, so this is the finer version
  of a rule that was already there. It deliberately looks at the whole document rather than at the
  entries alone, because copying and pasting does not respect a section boundary, and it needs no
  list of exceptions to stay quiet: run over every file in the project before it was written, it
  found exactly one repeat, which was the defect. Four tests cover it and every one of them was
  watched failing first.

- **The rule against em dashes in on-screen wording is now enforced by the toolchain.** The
  repository has a standing rule that the words the app shows you contain no em dash, but nothing
  ever checked it, so two had been sitting in shipped wording for months and were found only when
  somebody read the source line by line. Worse, the hand-written scan that was meant to catch them
  was proved unable to fail at all. Two checks now do the job properly. The linter refuses a dash
  inside any piece of text the app's own code can display, and it works on the parsed structure of
  the code rather than on its raw text, so it can tell an on-screen word from a note left for a
  future developer and never complains about the latter. Its reach stops at JavaScript, so wording
  written directly into the page's HTML or its styling is not covered; that wording was checked by
  hand and contains none today, and closing the gap properly is filed as its own item. A test refuses
  one in the title line of the reading checklists, five of which this repository generates and one of
  which is written by hand. Both were deliberately run against the unfixed code first, and both
  failed there, which is the only way to know a check can fail at all.

- **A count stated in the backlog's prose is now checked against the table it is derived from.**
  The evidence anchors gate fingerprints the lines a citation names, so it reports a sentence as
  sound however wrong the numbers inside it have become. That is how one figure here stayed wrong
  across twelve consecutive shipped items with every check green, and how a pass that went looking
  for stale figures still missed one it was explicitly hunting. `npm run counts` recomputes the
  ranked table's row count, each item's rank, the status tally and the list of delivered items, then
  fails with the derived value when the prose disagrees. It also enumerates rows against detail
  blocks in both directions, which is the check that would have found the one row that had no block.
  It runs in continuous integration beside the anchors gate, so there are now four checks rather
  than three. Scope is deliberately the part a machine can settle: figures derived from the table in
  the same file. A figure that needs the working tree, such as how many lines a source file has, is
  out of reach by design, because deciding which number in an arbitrary sentence is derived and from
  what is not a tractable problem. A claim about a past state is exempted by a marker written into
  the source, which is invisible when the document is rendered, so satisfying the checker never
  changes what a reader sees. Pointed at the tree as it stood a few commits ago, it reports fifteen
  findings, every one of them a real defect that was found by hand at the cost of a research cycle.

- **Progress by series** now counts the list you are reading, not everything you have ever
  imported. Import a second order and the totals used to grow even though nothing about the
  crossover in front of you had changed, which made the one number a reader most wants to act on
  the one number they could not trust. A new choice above the results switches between **This
  list** and **All lists**, and the subtitle says which of the two it is showing rather than always
  claiming it counts every list. The cross-list total is still one click away, because sharing read
  state between lists is deliberate: an issue in two orders is read in both. The choice is not
  saved between visits, unlike the reading filter, because the useful answer is almost always about
  the list you are reading now.

- **About this app** now lists the keyboard shortcuts. Enter and D were only ever advertised on the
  hero button in the reading view, so once you had scrolled past it there was nothing in the
  interface to remind you what was available, and the sidebar binding was only ever in the toggle
  button's tooltip, which a touch screen never shows at all. The reference is in one place and the
  hero keeps its own hint, so the shortcut is still shown at the point of use.

- The filter above the full reading order is remembered. Choosing Unread, Read, In Unlimited or
  Details pending used to last only until the page was reloaded, at which point you were silently
  shown everything again. It is now saved with your other settings and restored on start, so a long
  order you are working through the Unread way stays that way. There is one filter, shared by every
  reading order, which is how it already behaved while the app was open. Anything unrecognised in
  storage falls back to All.

### Changed

- **A set of internal checks stopped needing to be hand-edited every time a job is added to the
  project's list of planned work.** Nothing about the app changes and nothing you have saved is
  affected. Those checks work by deliberately spoiling a copy of the planning document and
  confirming the automatic proofreader notices, and three of them named a job's position in the
  ranked list as a fixed number. Filing anything above that job moved it, and the checks then failed
  for a reason that had nothing to do with what they were meant to test. They now work the position
  out from the list itself, which is what the surrounding note already said should be done and what
  the rest of the same file already did.

- **The largest file in the project can now be tested directly, which it never could before.**
  Nothing about the app changes and nothing you have saved is affected. Most of the code here is
  checked by tests that run it, but the file that draws every screen could not be loaded by a test
  at all: loading it was the same act as starting the whole app, and outside a browser it stopped
  with an error before any test could begin. So the parts of it that decide when a row on screen
  needs redrawing were checked by reading the code as text and looking for the right words, which
  passes just as happily if the words are right and the behaviour is wrong. The starting-up part is
  now separate from the rest, so a test can load the file without launching anything, and those two
  decisions are now checked by running them. Ten new checks, and each was first shown to fail
  against a deliberately broken copy so that none of them is a check that cannot fail. One of them
  catches a fault that had already happened once and cost a real slowdown, where redrawing one row
  quietly moved every row below it; that check counts the work done rather than the result, because
  the broken version still produced the right screen. The app itself was then opened in a browser
  and put through eight checks to confirm it still starts, still moves between screens, and still
  speaks to screen readers.

- **The "we could not read your saved data" warning no longer tells you the same thing twice.** It
  used to give you the reason and the advice, then repeat the advice underneath in slightly
  different words, and both of those also appeared in the red strip along the top, so every
  sentence was on screen three times over. The one thing worth reading, which is why your data
  could not be read, was buried in the middle of wording you had already been told to skip. The
  reason now stands on its own and the advice is said once, directly under it. None of the
  reassurance is gone: your data has still not been changed or deleted, saving is still paused so
  nothing can overwrite it, and downloading a copy before starting fresh is still what the warning
  asks you to do.

  The same thing happened if you tried to add a reading order while that warning was up. The
  message saying the change had not been saved repeated the advice a second time, right above the
  paragraph that already said it. It now tells you only what you could not otherwise know: that the
  change was not saved, and that saving starts again once you have decided what to do. One message
  still repeats itself on purpose, the one that appears if starting fresh cannot go ahead because
  your browser has no room to set a copy aside, because that one is sending you back to download
  the copy by hand rather than restating advice.

- **The safety check that guards written claims about the code now guards the ones written in the
  code as well.** Nothing about the app changes and nothing you have saved is affected. The project
  keeps hundreds of claims of the form "this behaviour lives in this exact place in the code", and a
  check shouts when the code moves out from under one. It only ever read the project's documents,
  so the same kind of claim written as a note beside the code itself was unguarded, and an earlier
  round of work had already found four of those quietly pointing at the wrong lines. The check now
  reads every tracked file. Turning it on found two more wrong on the first run: one said a button's
  outline was set at a line that is only a written note eight lines above the rule that really sets
  it, and one said a placeholder's colour came from a comic's series number when it comes from the
  series name. Both are corrected. The check skips its own record of accepted positions, and works
  that out from where it writes that record rather than from a list of names to keep up to date, so
  there is nothing to forget. It also skips pictures. The note it prints beside each claim, so a
  person can read the claim against the line, had to be taught to read notes written in code: it was
  splicing comment marks into the middle of a sentence and, where a claim opened a note rather than
  closed one, printing nothing at all.

- **A safety check the project uses on itself now does a job that used to be left to whoever was
  paying attention.** Nothing about the app changes and nothing you have saved is affected. The
  project keeps a large number of written claims of the form "this behaviour lives in this exact
  place in the code", and a check exists to shout when the code moves out from under one. Accepting
  the new positions was the risky moment: the tool took whatever it was given, so anyone approving a
  batch of them had to look up each claim by hand and read it against the line it now points at.
  Once, two separate claims were accidentally pointed at the very same line, the hand-rolled listing
  showed that line once, it read perfectly well for the claim that genuinely belonged there, and a
  false claim was locked in and reported as correct from then on. The tool now prints the pairing
  itself, one entry for every claim rather than one for every line, so two claims sharing a line can
  no longer hide behind each other, and it prints the last line of a range as well as the first. It
  also raises a notice when two claims in the same section come to point at the same lines while
  saying different things, and stays quiet about the ones that have always done so. Fourteen new
  checks hold that behaviour, built from the real mix-up rather than an invented one; reinstating the
  old listing turns them red.

- **The project's list of planned improvements now includes drawing diagrams of how the app fits
  together.** Nothing about the app itself changes, and nothing you have saved is affected. The
  repository explains a great deal in words but contains no picture of any kind, so anyone trying to
  describe how the pieces connect has to read the code first. Three diagrams are now planned: which
  parts of the app depend on which, what happens step by step when you mark an issue read, and where
  your reading progress is actually stored, including the spare copies the app keeps so it can put
  your data back: one for when it cannot read what it saved, and two more for undoing a backup you
  restored by mistake. They will be written as plain text that the code
  host draws for you, so no new software is added to the project to make them work.

- **The two buttons in the "we could not read your saved data" warning no longer look equally
  important.** That warning tells you to download a copy first and only then start fresh, but both
  buttons were the same loud red, so nothing on screen backed up what the words were saying. Now
  Download a copy is the red one and Start fresh is the quieter outlined one, which is the same
  pattern the app already uses everywhere else: the thing being suggested is filled in, and the way
  out sits beside it in outline. Starting fresh deletes the saved data it cannot read, so it is the
  one worth pausing over. Nothing about what either button does has changed, and both are still
  perfectly readable in light and dark. The quieter button's outline was measured in both themes
  before it was chosen, and a first attempt was thrown out because the outline was too faint to
  stand out reliably.

- **The automatic contrast check now covers three more places, including two it previously could not
  work out at all.** Nothing on screen changes. The app has a check that runs on every build and
  measures how well each colour stands out against whatever is behind it, and three red things were
  not being measured: the red square beside "Reading Tracker" at the top of the sidebar, the red bar
  that marks which sidebar item you are on, and the two buttons in the warning that appears if your
  saved data cannot be read. All three are comfortably readable today. The reason for adding them is
  that a colour nobody measures is a colour that can quietly get worse, which is the whole point of
  having the check.

  Two of the three sit on backgrounds the check could not previously calculate, because they are not
  a plain colour written down anywhere; they are one colour blended into another, and only the
  browser worked out the result. The check now does that arithmetic itself, and its answers were
  compared against a real browser before they were trusted. They agree exactly. That also caught a
  mistake in the obvious shortcut: the bar marking the selected sidebar item is not sitting on the
  sidebar, it is sitting on the slightly lighter panel behind the selected item, and measuring it
  against the sidebar would have overstated how well it stands out.

  One thing was deliberately left as it is. The white tick inside a checked "read" box stands out
  less against its green than the guideline asks for. Every green that would fix it makes the green
  itself worse against the page, by a wide margin, and the green fill is what actually tells you the
  box is checked, along with the button's own label which reads "Mark X as unread" whenever it is
  ticked. Trading something you read for something you do not is the wrong way round, so the number
  is recorded as a deliberate decision rather than left looking like an oversight.

- **Marking an issue read is now about seven times faster on a long reading order, in the state you
  meet it in.** Ticking one issue in a 219 issue order used to rebuild all 219 rows to record the
  one that changed, which took most of a frame and could feel like a stutter on a slower machine. It
  now rebuilds two rows: the one you ticked, and the one that becomes "read this next". Measured in
  Microsoft Edge on the Hickman to Secret Wars order, the work behind a tick went from 14.8 to 2.8
  milliseconds with the full order open, which is a bit over five times.

  There is a larger saving underneath that one. The full order is the collapsed section headed "Show
  the full order", and it starts closed, so until now the app was building all 219 of those rows for
  a panel you had not opened. It waits until you open it. With the order closed, which is how you
  find it, a tick went from 12.7 to 1.7 milliseconds, which is the seven times in the heading. The
  unread count beside the heading still updates immediately, because it is on screen whether the
  order below it is or not.

  Nothing looks or behaves differently, and that was checked rather than assumed: after ten changes
  of the kind you would actually make, marking issues read and unread, reordering them, flagging
  availability and switching filters, the list on screen was compared character for character
  against the same reading order loaded fresh from scratch, and the two were identical.

  One thing did behave differently, and it was caught in review before this shipped. An issue whose
  Unlimited date is tomorrow shows "soon" rather than "MU", and reusing a row meant a tab left open
  overnight kept showing "soon" the morning after, permanently. Rows now take the date into account
  when deciding whether they can be reused.

- **Three parts of the app that talk to the browser now have tests, where before they had none.**
  These are the piece that remembers downloaded issue details so the app does not fetch them twice,
  the piece that fills in issue details in the background while you read, and the piece that puts
  the app's own question boxes on screen in place of the browser's. All three were untested because
  testing them normally means a real browser; they are covered now by standing in fakes for the two
  browser features they use, so they run in the ordinary test run with nothing new installed. Forty
  tests were added, taking the suite from 334 to 374.

  Every one of the forty was then checked by deliberately breaking the app in twenty-two different
  ways, one at a time, and confirming the tests noticed. That found four problems, and all four
  were in the new tests rather than in the app. Two tests had been quietly covering the same thing
  twice while leaving a real safeguard unchecked, so a genuine bug slipped past them. Three of the
  deliberate breakages made the test run hang forever instead of failing, which on the build server
  would have meant hours of waiting and no explanation; the tests now give up after two seconds and
  report the failure. One test only looked like it was working: it checked the app's saved data
  was unchanged, but the fault it was aimed at leaves the data alone and instead saves it again for
  no reason, so it now counts the saves. And the stand-in for the browser's storage was handing back
  the stored item itself where the real one hands back a copy, which made a test of "reading an item
  marks it as recently used" pass even with that step deleted; since the app uses recency to decide
  what to discard when the store is full, nothing was actually holding that up. The stand-in now
  copies, like the real thing. Each was fixed and re-checked before this was called done.

  The fourth part of the app named in this work, the large file that draws the screen, is not covered
  and could not be. It cannot even be loaded outside a browser, so there is nothing for a test to
  take hold of. That is recorded as its own piece of work rather than quietly dropped.

- **Two small pieces of on-screen wording were rewritten.** Hovering a list in the sidebar used to
  show its name and progress joined by a long dash; a colon now does that job, which reads as the
  label and value it always was. The button under each catalog list used to repeat the issue count
  before inviting you to open it, and now simply reads "See the full list", because the count is
  already printed on the same card directly above the button. Dropping it also quietly retired a
  wording bug that would have said "1 issues" for a single-issue list, which no list in the catalog
  is small enough to have triggered. The titles of the six reading checklists changed the same way,
  from a long dash to a colon, which matters because importing one of them takes the list's displayed
  name straight from that title.

- **A changelog entry no longer needs editing every time an unrelated change lands.** The entry
  below that explains how two audited figures went stale had been quoting what those figures were
  today, so it went stale itself twice in two shipped items, both times only because a source file
  grew and a test was added. The rule now applied is that a figure belongs in a release record when
  it is a property of the change and does not when it is a property of the tree, because only the
  second kind moves without anyone editing the record. The audited values stay, since they are the
  measurement being described. The current values are gone, and the entry points at
  [`docs/archive/PRODUCT_BACKLOG.md`](docs/archive/PRODUCT_BACKLOG.md) instead, which already carries both live and is marked
  as needing re-derivation. A third figure of the same kind was found in the same entry and dropped:
  it put a modularity gap at a thousand lines, which the planned split of that file would have
  inverted outright. Three more elsewhere in this file are now tied to the moment of the change they
  describe rather than left in the present tense, one of which was about to be falsified by a fourth
  continuous integration check.

- Committing the prompt behind the eleven Repository Constraints is no longer planned, and
  [`.github/copilot-instructions.md`](.github/copilot-instructions.md) now says so where it used to
  promise the opposite. The prompt drove a single session's backlog and study pass, and a spent
  instruction to an agent is not an artifact the repository owes anybody. What mattered was the
  eleven constraints themselves, and those were already recovered into that file word for word. The
  practical consequence is worth stating plainly, because the file previously described its table as
  a copy held until the source landed: that table is now the only copy of the eleven that will exist
  here, so it is the source rather than a convenience duplicate of one. Parking it also retires the
  unbuilt "historical document" exemption the anchors gate would have needed, which now has no caller.

- Pull request bodies now open with a plain English summary, and
  [`.github/copilot-instructions.md`](.github/copilot-instructions.md) says what that means. The
  request came from the person reviewing them: the technical sections were written for a reader who
  already knows the codebase, and they were making a review harder rather than easier. Most work
  here changes documents rather than screens, so the sentence most worth writing is often the one
  saying that nothing a reader has saved is affected, and that sentence was never being written. The
  rule names no file, no identifier and no backlog id inside the summary, gives the reason before
  the mechanism, and caps it at four short paragraphs. The technical sections are unchanged and sit
  underneath, because the two halves serve different readers and the record needs both.

- The reading filters are defined once. The five choices above the full order used to exist twice
  over, as radio buttons in the page and as a chain of comparisons in the code, and the two had to
  agree without anything checking that they did. Adding a filter to the page and forgetting the
  comparison gave you a filter you could select, that was saved, and that filtered nothing: the list
  in front of you stayed exactly as it was, with nothing to say the choice had been ignored. Each
  filter is now one entry carrying its label and the rule it applies, the buttons are built from
  those entries, and a filter that is named without a rule stops the app on start with a message
  naming the file to fix. Nothing about the five filters themselves changed, and the same eight
  issues sort into the same five counts as before.

### Fixed

- **A stale test count and an over-broad claim, both found by review rather than by any gate.** The
  quality appendix still said 294 tests passed when 311 do, a figure of the kind no automated check
  reads. And the note recording that this project generates its six reading checklists was wrong
  about one of them: five are generated and the sixth is written by hand, which matters only because
  a claim that all six stay identical to a regeneration would have been quietly false for one file
  forever. The hand-written one was edited to match the other five anyway, and that edit is durable,
  because nothing regenerates or overwrites it.

- **The evidence-anchor gate now has the backlog entry it shipped without.** `BL-050` built the
  check that fails the build when a `path:line` citation stops naming the code it claims, and it was
  the only row in `PRODUCT_BACKLOG.md` with no detail block of its own. Two sentences at the top of
  that document promised a block for every delivered item, so both had been given an exception clause
  naming the gap. The research found the account was not missing but misfiled: it had been written as
  a continuation of the block above it, because the gate grew out of that item's digression about
  stale anchors and each of the five commits that extended it appended to the same run of prose. It
  now has a heading, a task list reconstructed from those commits, and a note saying the list is
  reconstructed. Both exception clauses are gone. Nothing in the app changed.

- **The eleven standing product constraints are now the original text rather than a
  reconstruction.** `.github/copilot-instructions.md` shipped with nine of them rebuilt from how
  they were cited and two marked unrecoverable, because the list had never been committed to this
  repository. The original was found in the prompt that drove the backlog and UX study pass, which
  is still untracked in the working tree. Constraints 8 and 9 are therefore recorded for the first
  time, and six of the nine reconstructions turned out to have drifted from the wording the backlog
  gate lines were actually checked against. Committing the source file was filed as BL-060 and parked
  on 2026-08-07, so the table in that file is not a copy of a source held elsewhere but the source
  itself. Nothing in the app changed.

- **Marking an issue read no longer throws away where you were.** The shelf and the full reading
  order are rebuilt from scratch on every change, and the control you had just used was destroyed
  along with everything else, so the keyboard was handed back to the page body with nothing said and
  nothing highlighted. Working down a long order by keyboard meant tabbing in from the top again
  after every single tick, and the same happened on reorder, on the availability flag and on remove.
  Focus now follows the issue rather than the button: the tracker remembers which issue you were
  acting on and what you were doing to it, and finds that control again after the rebuild. If the
  issue disappears from view, because the Unread filter no longer matches the issue you just ticked,
  focus moves to the issue that took its place, landing on its checkbox rather than on the button
  under your finger, so a held Enter can never repeat into a removal. If nothing is left at all, you
  land on the filter you chose, which is what put you there and what will undo it. The page does not
  scroll when it puts you back somewhere you were already looking.

- **Adding a reading order, and marking one read, no longer drop the keyboard on the floor.** The
  landing page is the one screen built to keep you where you are while you add a second or a third
  order, and it was the screen that moved you most: pressing **+ Add to library** by keyboard handed
  focus straight back to the page body, and it was still there a second and a half later once the
  card had settled into **Open**. Getting to the next order meant tabbing in from the top of the
  page again. The same thing happened in the sidebar list of your orders, which is rebuilt every
  time anything changes: with one of its buttons focused, pressing D to mark an issue read left you
  nowhere, on a screen that otherwise had not moved at all. Focus now follows the card, and the
  sidebar button follows the order it belongs to, so adding an order leaves you on that card as its
  button turns into **Open**, and marking an issue read leaves you on the same order in the sidebar.
  If you move somewhere else while the order is being added, you are left alone: you are only put
  back when nothing else has taken the keyboard in the meantime.

- The check that keeps em dashes out of what you read on screen was reporting every change as clean.
  One of the eleven standing constraints is that shipped wording contains no em dashes, and
  [`.github/copilot-instructions.md`](.github/copilot-instructions.md) carried a command for finding
  any that a change had introduced. The command sent the change through a pipe on the way to the
  scanner, and Windows PowerShell rewrites text crossing a pipe into a character set that has no
  dash in it, so the scanner was reading question marks and finding nothing. Run against the change
  above, the old command found none and the corrected one found eight. A check that cannot fail is
  worse than no check, because it is trusted. The command now writes the change to a file and reads
  it back, and the file records why so it is not shortened again.

- The backlog no longer says twice over which of BL-054's browser checks passed before the fix. Four
  lines of that record were pasted in a second time, and the sentence they duplicate is the one
  warning a reader against a specific misreading of the numbers, so the stutter landed where it was
  least affordable. Filed as BL-062 rather than fixed here, because the duplication predates this
  change and correcting it would have widened a focus fix into a documentation pass. No gate could
  have caught it: the anchors gate only fingerprints lines a document cites, and the counts gate only
  checks figures derived from the ranked table.

- The D and Enter shortcuts no longer stop working after you click a button in the reading view.
  The handler stood down whenever anything interactive held focus, and the hero's own "Done, next"
  button is interactive, so clicking it left focus there and the very next press of D did nothing at
  all, with nothing on screen to say why. Recovering meant pressing Tab or clicking elsewhere, which
  is not something you would guess. The handler now asks two narrower questions instead of one broad
  one: whether the control consumes the characters you type, which stands every shortcut down, and
  whether the browser would itself act on the key, which stands Enter down on its own. Typing in a
  search or rename box is unaffected, Enter still submits a form and still follows a link, and D now
  survives a click. Marking the last issue read hides the hero and used to drop focus on the page
  body without a word; focus now moves to the "That is the whole order, read" heading, so the
  keyboard stays where you were working and a screen reader announces where it landed. The shortcuts
  also stand down entirely while a dialog is open, so pressing D behind the "Delete list?" prompt no
  longer quietly marks an issue read underneath it.

- **Restoring a backup with a great many reading lists no longer loses one of them.** Every list
  gets an identifier made from the current time and six random characters. That was safe while
  restoring was slow, because no two lists were ever made in the same instant. Making the restore
  fast, which is the other half of this release, put about two thousand of them into every
  thousandth of a second, and two lists occasionally drew the same six characters. When that
  happened one list quietly replaced the other and the reader was simply short a list, with nothing
  on screen to say so. Measured over sixty restores of a file holding the largest number of lists
  the app accepts, four lost a list. Identifiers now count upwards from a random starting point
  instead of being drawn fresh each time, so two can no longer coincide, and the same sixty restores
  lose nothing. Restoring is also slightly faster than before, since counting is cheaper than
  drawing. Nothing you have already saved is affected, and no identifier already stored changes.

- **The audited figures in `PRODUCT_BACKLOG.md` no longer go stale in silence.** The
  reconciliation record measured `src/js/main.js` at 1,566 lines and the test suite at 224 tests.
  Both were true when audited and neither is true now. The line count had no drift clause at all,
  and the test count's clause had itself gone stale, written as 235 when nine items had shipped and
  still reading 235 after twelve more had. The audited figures are preserved, because a record of an
  audit that is edited to match today's tree stops being a record of that audit; what changes is the
  clause beside each of them, which now names the current value. That is the convention the
  reconciliation list's own third bullet already established. Neither current value is repeated
  here, deliberately: a release record that has to be revised every time unrelated work adds a line
  or a test is not recording a release. The clause in the backlog is the one place either figure is
  stated live, and it is where to read it. The same treatment is applied to the modularity gap in
  Appendix A, where the size of the file is the argument for the gap and the audited figure
  understates it. Appendix B's ranks, its two row counts and the counts of items above BL-026 and
  BL-007 are recomputed, because that section states in its own words that its ranks are positions
  in the table "as it stands"; the two headings that describe a past ranking pass are left alone,
  since they say so themselves.

- The vendoring scripts no longer hang when the metadata API rate-limits them. Their retry called
  itself from inside the rate limiter's own queue, so a request that was waiting to try again held
  one of the two concurrency slots while queueing the work that would have released it. Two retries
  of a single request, or one retry each of two requests, filled both slots with jobs waiting on
  jobs that could not start. Nothing timed out, so the script simply stopped with no error and no
  output. This is reachable in an ordinary run, because 429 responses are what rate limiting
  produces and they arrive together. Retries are now queued one attempt at a time, which also means
  the wait between attempts is paced by the limiter rather than spent holding a slot. The number of
  attempts, the backoff, the pause applied to other requests and the error messages are all
  unchanged.

- A saved API address that is not usable no longer reaches the network layer. The check for it ran
  only when you typed one into the settings form, but the address is read back out of your browser's
  storage on every start, where a value written by an older build or edited by hand had never been
  checked by anything. It is now enforced by the client that does the fetching, so an unusable
  address cannot get that far from any route. When one is found at startup the app keeps working on
  the default address and says so, naming both addresses, and it leaves the saved value alone rather
  than overwriting it, including when you change an unrelated setting such as cover art. The message
  also warns that issues without a stored Marvel Unlimited link will open on marvel.com rather than
  in the reader while the saved address is unusable, because the launch page reads the same setting
  and has no way to explain itself. The message goes away as soon as you save a usable address.
  Nothing changes for an address that was already usable, including a self-hosted mirror on
  localhost.

### Changed

- The contributor half of the README has been rewritten for length and vocabulary. It was measured
  before it was edited, which corrected the finding that prompted the work: no sentence there ran to
  over a hundred words, as had been recorded. The longest was 48 and only four passed 40. What did
  pass a hundred was a single 138-word paragraph explaining why the series audit reads its index out
  of committed history. That paragraph is now three, one per argument, and the longest sentence in
  the section came down to 36 words. Five terms a new contributor would not know are handled, the four the
  task named and one it had not spotted: to vendor a list, `depth`, placeholder and snapshot are
  all defined where they are used, the earlier undefined use of "snapshot" is gone, and the
  phrase "pinned JSON" is now "the JSON already committed". Three em dashes are gone. No command,
  path, field name or claim about behaviour changed, so nothing here alters what the scripts do or
  how to run them.

- The three build scripts that page the metadata API now share one rate-limited fetch instead of
  keeping a byte-identical copy each. `scripts/vendor-index.mjs`, `scripts/vendor-orders.mjs` and
  `scripts/build-event-order.mjs` call a new `scripts/lib/fetch-json.mjs`, so a change to how the
  scripts handle a rate limit is made once rather than three times and cannot be applied to two of
  them by accident. It shipped with nine tests, which is nine more than the copies had. Nothing
  the scripts write changes.

- The `.row` class no longer means two different things. A reading row and a form row shared it, and
  the page only rendered correctly because the form rule was scoped to `.stack` and `.card` and so
  out-ran the reading-row grid on specificity. That held by luck of placement rather than by design:
  the full order sits inside neither container today, and putting a reading list inside a card would
  have silently restyled every row in it. Form rows are now `.field-row`, the reading row keeps
  `.row`, and the leftover empty rule between them is gone. Nothing changes on screen.

- The README now assumes no prior experience. It was reviewed against a twenty-point readability
  rubric by following it literally in a fresh clone, and thirteen of the twenty criteria failed.
  Four of those failures stopped a non-engineer reaching a running app at all: the document named
  no address to open, named no prerequisite, had no troubleshooting section, and put the run
  instructions seventh of ten headings behind vendoring and search-index material. It now opens
  with what the app is and who it is for, then a numbered path from installing Node.js to looking
  at a working screen, each command saying what you should see when it worked. The address is
  written out in full, and there is a section on why it must not change: reading progress is filed
  by your browser under the exact address, so a different port, or `localhost` in place of
  `127.0.0.1`, shows an empty app while the real progress sits untouched at the old one. Both
  halves of that were confirmed in a browser rather than reasoned about. Contributor material is
  unchanged in substance but now grouped under one heading, out of a first-time reader's way.

- The BlueStacks section has moved out of the README to
  [`docs/WHY_A_BROWSER_APP.md`](docs/WHY_A_BROWSER_APP.md), with its wording unchanged. It records
  why this is a browser companion rather than a way to run Marvel's Android app on a PC, which is
  worth keeping so nobody retries the emulator route, but it answered a question nobody trying to
  run the app is asking and it sat second of the README's headings. A reader met a page of ARM64
  driver architecture before anything about starting the app. The README links to it from the
  contributor section.

- Two README statements were corrected. It said the tests and linter run "on every push"; the
  workflow scopes its push trigger to `main`, so a feature branch with no open pull request
  correctly produces no run, and it named two checks when the workflow ran three, since the evidence
  anchors gate runs alongside them. And the privacy line said your progress "is not uploaded anywhere",
  which is true but sat alone: the app does download comic details from the metadata API and cover
  images from Marvel's servers on an ordinary page load. Both are now stated together, because the
  promise worth making is the one a reader can check.

- Phone and tablet layout is out of scope. Marvel Unlimited ships iOS and Android apps that already
  carry reading lists, so the small-screen job is served first-party and building a second, worse
  one here would not help anyone. The tracker's posture is now stated rather than implied: it is a
  desktop companion to the Marvel Unlimited **web** reader, which is the platform where no list
  feature exists. BL-028 moves to the parked table in `PRODUCT_BACKLOG.md` with its score left in
  place as the record of what was given up, and the four UX findings behind it are marked accepted
  rather than open. No interface or behaviour changed, so nothing you have saved is affected. This
  is the largest Cost of Delay in the backlog being retired by a scope decision rather than by
  work, which is why it is written down at this length.

### Added

- Contributor instructions at `.github/copilot-instructions.md`, loaded automatically by GitHub
  Copilot in this repository. It records the gates and how to run them, the traps in the evidence
  anchors check, the workflow the project was originally built with and where its committed
  artifacts live, and the eleven standing product constraints. Two of those constraints could not
  be recovered from the tree and are marked as such rather than guessed at.

- Deleting a list can now be undone. The confirmation says so, and afterwards a notice above every
  view offers "Undo delete" for the rest of the session rather than for a few seconds, because
  deleting the list you were reading moves you elsewhere and a timer would take the only way back
  while you were still deciding. The list returns to the position it held in the sidebar, and
  reading progress was never affected either way, since it is global and kept per issue. Erasing
  everything or restoring a backup drops the offer, because it would otherwise point at data that
  is no longer there.

### Changed

- CI can now be started by hand on any branch or tag, from the Actions tab or with
  `gh workflow run CI --ref <branch>`. It previously ran only in response to a push or a pull
  request, so a commit could only ever be tested at the moment it arrived. During a GitHub
  Actions incident on 2026-08-06 run creation stalled for hours and three merges reached the
  default branch with no run recorded against them, which left nothing to retry: a commit that
  never got a run has no run to re-run. The manual trigger is the way back from that.

- Naming a list and confirming a destructive action now happen in the page instead of in a
  browser dialog. The old `prompt()` and `confirm()` could not be styled or announced through
  the app's own live region, blocked the page, and on a browser told to suppress them a rename
  silently did nothing while a deletion was answered for you. Curated import failures are
  reported next to the catalog rather than in an `alert()`, so the reason and the thing it is
  about can be read together, and the notice appears wherever the reader is rather than in a
  view they may have already left.

### Fixed

- Screen readers no longer say every change twice. Six result panes were live regions that also
  copied their summary to the announcer, so both were read; now each message goes down exactly
  one channel. Three headings that were empty until something rendered into them carry text from
  the start, one of which also names its section. The availability wording moved out of a `title`
  attribute, which touch users cannot reach and several screen readers skip, into text inside the
  badge.

## 1.0.0

The first tracked release. Everything before this point is in the git history but was never
given a number, so this entry records the state the project is being pinned at rather than
pretending to reconstruct forty-four commits of changes.

The app at 1.0.0 tracks reading progress through curated Marvel reading orders, entirely in
the browser. It reads issue, series, and creator metadata from the community
`marvel.emreparker.com` API, stores no comic content, and links out to Marvel's own reader.
Data format version 2.

### Added

- Continuous integration on every push and pull request, running the test suite on Node 20
  and Node 24 and running the linter. Previously nothing ran automatically, so a broken test
  could reach the default branch unnoticed.
- ESLint with a flat config derived from a measured survey of the code already in the repo,
  rather than an off-the-shelf style that would have reflowed working code.
- A content security policy and `X-Frame-Options: DENY` from the dev server, with every
  inline script and style moved into its own file so the policy could be strict rather than
  nominal.
- The version and data format number under **About this app**, so a bug report can name the
  build it is about.
- This changelog.

### Fixed

- `npm test` found no tests at all on Node 20, the version the project declares as its
  floor. The script passed a glob to `node --test`, which only started expanding globs after
  Node 20. Anyone honouring the declared engines range saw a green run over zero tests.
- Read rows were dimmed with `opacity: .48`, which pushed their text below the contrast
  minimum. They now use colours chosen to stay legible, with the strikethrough left to carry
  the "already read" meaning.
- The accent red failed contrast in both of the jobs it was doing at once. It is now two
  values: one for filled surfaces behind white text, one for red text on the dark
  background.
- Text over the hero image could fail contrast depending on which cover art the user had
  imported, because the image bled through a translucent gradient. The gradient is now
  opaque enough that the text passes against any possible cover, not just the sampled ones.
- The comment describing issue availability said there were four states when the code has
  five.

[1.0.0]: https://github.com/raymond-nassar/recap-page/releases/tag/v1.0.0
