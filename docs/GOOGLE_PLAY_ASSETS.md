# Google Play asset previews

Generate original artwork and cover-free phone-layout **previews** for
[the Play listing work](https://github.com/raymond-nassar/recap-page/issues/577). This tool prepares
assets, not a submission packet or permission to publish. It needs no Play Console account,
Android SDK, emulator, signing key or live service. The app, its identity and saved reading data
stay unchanged.

By owner decision, Google Play and the App Store refresh their screenshots with **4.4.0**, as part
of #1015. The Microsoft Store keeps its current screenshots during the automated 4.4.0 app submission;
once 4.4.0 is live, a separate listing-only Partner Center submission through Playwright uploads
the refreshed Windows set with the approved captions. The last recorded Play listing showed the set uploaded on 2026-10-31,
which predates Genres and still shows Storylines. No upload step is part of this work. Captions, measurements,
the desktop set planned for Play and the cloud fixture are recorded in
[the Store submission document](MICROSOFT_STORE_SUBMISSION.md#listing-assets).

The 5.3.0 phone packet was captured from
`921fbd895d35131da4f473c88ff4fa60f053fc30`, with `sourceDirty: false`.
Its manifest records dimensions, bytes and SHA-256 for every image. The new images await owner
approval; the saved descriptions are unchanged. Capture-time publication flags remain unset.
The packet does not authorize an upload or establish native-device acceptance. The listing icon,
feature artwork and project home graphic remain unchanged.

## Generate an unapproved preview packet

Use Node.js 20 or newer, installed Microsoft Edge and externally installed `puppeteer-core`.
Defaults use Edge under Program Files (x86) and the driver's `lib\puppeteer\puppeteer-core.js`
entry under the current user's `.mrt-scratch\node_modules`. Never add the driver to repository
dependencies.

From the repository root:

```powershell
npm run play:assets
```

For tools already installed elsewhere, supply their absolute paths:

```powershell
$env:MRT_PUPPETEER = 'C:\external-tools\node_modules\puppeteer-core\lib\puppeteer\puppeteer-core.js'
$env:MRT_EDGE = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
npm run play:assets
```

The command prints a new `dist\play-assets-preview-*` directory and never overwrites an earlier
packet. Keep working packets ignored and never automatically upload them. The prepared packet
for #1015 is intentionally committed under `docs\play-assets` for later use, not as live assets:

| File | Measured output contract |
|---|---|
| `icon-preview.png` | 512 x 512, 32-bit RGBA PNG, opaque square, sRGB, at most 1024 KB |
| `feature-preview.png` | 1024 x 500, 24-bit RGB PNG without alpha |
| `01-library-preview.png` | 1080 x 1920, 24-bit RGB PNG of the Android library layout |
| `02-reading-preview.png` | 1080 x 1920, 24-bit RGB PNG of the Android reading layout |
| `dark-01-home.png` | 1080 x 1920, dark Android Home |
| `dark-02-genres.png` | 1080 x 1920, dark Android Genres |
| `dark-03-modern-timeline.png` | 1080 x 1920, dark Android Modern Timeline |
| `dark-04-reading-progress.png` | 1080 x 1920, dark Android reading progress |
| `03-about-onedrive.png` | 1080 x 1920, Android cloud-on privacy text |
| `04-backup-settings.png` | 1080 x 1920, Android OneDrive settings before sign-in |
| `manifest.json` | Source identity and hashes, image dimensions/bytes/checksums, alt text, actual renderer and unapproved status |

The icon uses the [authored page mark](../scripts/build-icons.mjs) on a flat purple background.
Google supplies the outer rounded mask and shadow, not the source artwork. The feature artwork is
an original abstract checklist in purple, lilac and white, with no third-party logo, comic art,
device frame or promotional claim.

## What the screenshots actually show

The [capture command](../scripts/capture-play-assets.mjs) prepares the
[Android generated shell](../scripts/prepare-android.mjs) in a temporary directory. It renders the
real entry module and mobile stylesheet in **desktop Edge** at a 360 x 640 CSS-pixel touch/mobile
viewport, scale 3. No native Android device or bridge is used. These are not physical-device
captures or release acceptance. Filenames and the manifest state
that distinction; keep the manifest with the images. The library is captured from the top. The light
reading view is scrolled to its next-issue card, and the dark one to the progress and Coming up
rows that a phone shows below that card, without changing layout or hiding controls.
Modern Timeline is scrolled to keep its stop selector above the bottom navigation, and About
starts at Your data so the OneDrive disclosure fits. Scrolling down hides the phone's bottom
navigation, so the capture then scrolls just past the target and returns, as a reader does to bring
the bar back, and waits for every animation to finish. Original cover-off placeholders stay visible.

Each screen uses an isolated, disposable browser context. Home uses empty saved state and dismisses
the December 7 notice through the app's Dismiss button before framing. The
[tooling-only fixture](../scripts/play-assets.mjs) supplies two explicitly fictional lists with
12 made-up negative-ID issues and three read markers. It has no notes, availability overrides,
cover URLs, digital reader IDs, publisher URLs or real reader data. Discovery uses the bundled
public catalog, which supplies titles and descriptions but no downloaded comic art.
No fixture ships in the app.

Request interception is set before navigation. Only inspected generated shell assets, the bundled
catalog and named local health fixtures can load. A tooling-only status response enables cloud
copy without an account. Android's real message-port transport receives a simulated MainActivity
status: OneDrive enabled, not connected, no account details, automatic backup off. Every operation
except status is forbidden. The fixture cannot sign in or read or write OneDrive. About and Backup &
settings are captured only after every cloud-on copy variant is active.
No request reaches the
network; Edge's page network is also offline. The command keeps `http://127.0.0.1:8787/` fixed without
opening a listening socket or reusing another session's server or browser profile. Reader pages,
popups, reading-list data files, covers and external requests are refused. An unexpected attempt fails the
packet; it never gets a generic successful mock response. No Bifrost, Marvel or metadata endpoint
is probed. These capture rules do not change production network policy.

The manifest records Git revision/tree and dirty status, inspected source hashes, generated Android
inventory hash, fixture hash, Edge version and viewport. It contains no machine/profile path or
saved-state dump. Dirty captures are labeled dirty, not as the exact committed revision.
Browser/font versions can change screenshot bytes. Reproduce from the recorded source and renderer,
then compare actual output; never assume compression hashes match across machines.

Missing external tools, unapproved/failed requests, browser errors, unsafe visible content,
unexpected state changes, a hidden or still-moving bottom navigation, image metadata, corrupted
PNGs and incorrect dimensions fail explicitly.
A failed capture removes its incomplete output and produces no success manifest. Temporary shell
and browser state are removed on exit. Never disable checks to get images. Inspect the failure
and change the narrow contract only after review.

## Current technical requirements

Google's [preview asset guidance](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en)
was rechecked on **2026-10-31 UTC**; the
[icon specifications](https://developer.android.com/distribute/google-play/resources/icon-design-specifications)
were retrieved on **2026-09-29 UTC**:

| Asset | Requirement used by this tooling |
|---|---|
| App icon | 512 x 512, 32-bit PNG, sRGB, maximum 1024 KB, full square without an outer shadow |
| Feature graphic | 1024 x 500, JPEG or 24-bit PNG, no alpha |
| Phone screenshots | JPEG or 24-bit PNG, no alpha; each dimension 320 to 3840; longest dimension at most twice the shortest |
| Screenshot count | At least two screenshots across supported device types for a listing; this packet provides eight phone layouts, the per-device maximum |
| Chromebook screenshots | At least four, 1080 to 7680 pixels, landscape 16:9 or portrait 9:16; the planned desktop set has four at 1920 x 1080 |

Output is portrait 9:16, without stretching or added device chrome. Manifest alt text stays within
Google's recommended 140 characters. Meeting technical requirements does not approve content,
rights or the listing. Google's promotional use of submitted assets needs a separate owner rights
decision. Recheck Console requirements before final submission.

## Still required before publication

The [rights inventory](https://github.com/raymond-nassar/recap-page/issues/573#issuecomment-5884324176),
[service-use assessment](https://github.com/raymond-nassar/recap-page/issues/574#issuecomment-5884093248)
and [privacy work](https://github.com/raymond-nassar/recap-page/issues/575) remain separate gates.
Original artwork and fictional progress do not approve bundled data, service use, descriptive
marks or public distribution. This tool does not complete the listing issue.

Before replacing previews with final listing images, capture the exact authorized Android release
candidate on a supported native device with isolated synthetic data. Record device, Android/WebView
and artifact/source identity, and inspect the actual screen bytes. Verify layout, system bars,
native navigation and relevant file-picker/reader flows through the
[Android acceptance checklist](ANDROID.md#required-real-device-acceptance) and
[release policy](RELEASING.md). Do not represent an app handoff as proof that a comic rendered,
and do not include private notifications, accounts, credentials, comic pages or uncleared covers.

The owner must decide the developer account and identity, final app name, category, countries,
pricing, public support contact, rights/privacy disposition, app-content declarations, reviewer-access
process and exact approved artifact/assets. This command provides no Data safety or legal answers,
reviewer credentials, account registration, signing enrollment, Store upload or publication.
Final screenshots and all approvals remain false in its manifest.
