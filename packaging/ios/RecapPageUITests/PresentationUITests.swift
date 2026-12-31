import UIKit
import XCTest

private func layoutMetrics(from label: String, prefix: String = "recap-layout-probe ") -> [String: Any]? {
    guard label.hasPrefix(prefix) else { return nil }
    let suffix = ", application status"
    let reported = String(label.dropFirst(prefix.count))
    let json = reported.hasSuffix(suffix)
        ? String(reported.dropLast(suffix.count))
        : reported
    guard let data = json.data(using: .utf8) else { return nil }
    return try? JSONSerialization.jsonObject(with: data) as? [String: Any]
}

// iOS 27.2 changed how WebKit's text reaches the accessibility tree, with the same app and test code
// (#1446, runs 47059889029 and 47370971744), so the checks that read that tree branch on it.
let runsOnIOS27OrLater = ProcessInfo.processInfo.isOperatingSystemAtLeast(
    OperatingSystemVersion(majorVersion: 27, minorVersion: 0, patchVersion: 0))

// On the iOS 27.2 iPad Simulator a field's keyboard element was 0 points high at the window's bottom
// edge, with its hide key at y 1638 in a 1376-point window, and no keyboard was drawn (run
// 47370971744). A keyboard that is not drawn has nothing on screen to dismiss.
func softwareKeyboardIsDrawn(_ keyboard: CGRect, in window: CGRect) -> Bool {
    keyboard.height >= 1 && window.intersects(keyboard)
}

// A drag can leave the web view scrolling, and the phone bar slides for a moment after the page
// hides or shows it. A frame read mid-motion and a hit test read a moment later judge two scenes,
// so geometry is judged only once consecutive snapshots agree (#1316, #1167).
@MainActor
@discardableResult
func settledFrame(of element: XCUIElement, timeout: TimeInterval = 5) -> CGRect {
    var previous = element.frame
    var agreeing = 0
    let deadline = Date().addingTimeInterval(timeout)
    while agreeing < 2 && Date() < deadline {
        Thread.sleep(forTimeInterval: 0.15)
        let next = element.frame
        agreeing = next == previous ? agreeing + 1 : 0
        previous = next
    }
    return previous
}

// The page hides the phone bar while the reader scrolls down and shows it again when they scroll
// up, so a bar below the web view is intended, not lost. Newest-runtime run 43776017672 found More
// at y 1022 under a web view ending at 956 after the audit's own drags, and judged it unreachable.
// The bar is brought back the way a reader would: a short slow scroll up.
func bottomBarIsTranslatedOffScreen(toggle: CGRect, webView: CGRect) -> Bool {
    !toggle.isEmpty && toggle.maxY > webView.maxY + 0.5
}

@MainActor
func revealBottomBar(in app: XCUIApplication) {
    let webView = app.webViews.firstMatch
    // These unzoomed fixtures use the page's 880px navigation boundary. Run 43808855835
    // timed out querying the toggle on a 1032-point iPad, which has no phone bar to reveal.
    guard webView.frame.width <= 880 else { return }
    let toggle = app.descendants(matching: .any).matching(
        NSPredicate(format: "label == %@ OR identifier == %@", "More", "btn-rail-toggle")).firstMatch
    guard toggle.exists else { return }
    for _ in 0..<3 {
        guard bottomBarIsTranslatedOffScreen(toggle: settledFrame(of: toggle), webView: webView.frame) else { return }
        let from = webView.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.4))
        let to = webView.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.48))
        from.press(forDuration: 0.1, thenDragTo: to, withVelocity: .slow, thenHoldForDuration: 0.5)
    }
    settledFrame(of: toggle)
}

@MainActor
func revealNativeTarget(_ element: XCUIElement, in app: XCUIApplication, precise: Bool = false) {
    let webView = app.webViews.firstMatch
    let toggle = app.descendants(matching: .any).matching(
        NSPredicate(format: "label == %@ OR identifier == %@", "More", "btn-rail-toggle")).firstMatch
    // A hidden bar would leave its whole height counted as usable, and a reader's next scroll up
    // brings it back over whatever was placed there.
    revealBottomBar(in: app)
    // The phone bar holds the Home brand, Library, Search and More, and at large text it wraps
    // into two rows with More below the links. Bounding by More alone counted the links' row as
    // usable, and on iPhone SE run 42318380637 a passive-text tap at 279,606.5 opened Search.
    var usableBottom = webView.frame.maxY
    if toggle.exists && toggle.frame.minY < webView.frame.maxY {
        usableBottom = toggle.frame.minY
        let barLinks = webView.links.matching(NSPredicate(
            format: "label IN %@ OR label CONTAINS[c] %@ OR label == %@",
            ["Library", "Search"], "Home", "Home"))
        // Only the row directly above More is the bar; a same-named content link further up is not.
        let barBand = toggle.frame.minY - toggle.frame.height - 16
        for link in barLinks.allElementsBoundByIndex where link.exists {
            let frame = link.frame
            if frame.height > 0 && frame.minY >= barBand && frame.minY < usableBottom {
                usableBottom = frame.minY
            }
        }
    }
    let usableFrame = CGRect(
        x: webView.frame.minX, y: webView.frame.minY,
        width: webView.frame.width, height: usableBottom - webView.frame.minY)
    for _ in 0..<8 {
        let frame = settledFrame(of: element)
        if element.isHittable && frame.minY >= usableFrame.minY
            && frame.maxY <= usableBottom { break }
        let displacement = frame.midY - usableFrame.midY
        let travel = min(abs(displacement), usableFrame.height / 2)
        let startY = usableFrame.midY + (displacement > 0 ? travel / 2 : -travel / 2)
        let endY = usableFrame.midY + (displacement > 0 ? -travel / 2 : travel / 2)
        let origin = app.coordinate(withNormalizedOffset: .zero)
        let start = origin.withOffset(CGVector(dx: usableFrame.midX, dy: startY))
        let end = origin.withOffset(CGVector(dx: usableFrame.midX, dy: endY))
        // SE run 42346141032 alternated past the largest-text tile at the default drag velocity.
        if precise && abs(displacement) <= usableFrame.height / 2 {
            start.press(forDuration: 0.1, thenDragTo: end,
                        withVelocity: .slow, thenHoldForDuration: 0.2)
        } else {
            start.press(forDuration: 0.1, thenDragTo: end)
        }
    }
    // Momentum from the last drag can still be moving the page, so the final judgment waits for
    // the same still scene the loop accepted.
    let settled = settledFrame(of: element)
    XCTAssertTrue(element.isHittable, "\(element.label) is hittable after native scrolling")
    XCTAssertGreaterThanOrEqual(settled.minY, usableFrame.minY)
    XCTAssertLessThanOrEqual(settled.maxY, usableBottom, "the target is above bottom navigation before tapping")
}

@MainActor
final class PresentationUITests: XCTestCase {
    private static let defaultTypeSizes: [String: Double] = [
        "--t-caption": 12,
        "--t-body": 14,
        "--t-body-lg": 18,
        "--t-subtitle": 20,
        "--t-title": 28,
        "--t-title-lg": 40,
    ]

    private static let savedComicSeed = #"""
    localStorage.setItem('mrt.state.v2', JSON.stringify({
      schemaVersion: 4, read: {}, overrides: {}, notes: {}, ratings: {},
      issues: {
        2092: {
          issueId: 2092, title: 'House of M (2005) #1', number: '1',
          seriesId: 855, seriesName: 'House of M (2005)', digitalId: 1947, source: 'curated'
        }
      },
      lists: {
        'ios-progress': {
          id: 'ios-progress', name: 'iOS progress fixture', description: '', note: '',
          created: 1, catalogId: null, itemIds: [2092], collectedIn: {}, deferredIssueIds: []
        }
      },
      listOrder: ['ios-progress'], active: 'ios-progress'
    }));
    """#

    override func setUpWithError() throws {
        continueAfterFailure = false
    }

    private func launch(
        category: UIContentSizeCategory = .large,
        appearance: String = "Light",
        route: String = "home",
        readHandoffTest: Bool = false,
        blankReadSheetBackground: Bool = false,
        emptyHomeTest: Bool = false,
        positionsDataAudit: Bool = false
    ) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = [
            "-UIPreferredContentSizeCategoryName", category.rawValue,
            "-uiUserInterfaceStyle", appearance,
        ]
        app.launchEnvironment["RECAP_ISOLATE_REQUESTS"] = "1"
        app.launchEnvironment["RECAP_PROBE_SCRIPT"] = Self.layoutProbe(
            route: route, positionsDataAudit: positionsDataAudit)
        if route == "all" || route == "search" || route == "history" || route.hasPrefix("guard-") {
            app.launchEnvironment["RECAP_IOS_PRESENTATION_TEST_SEED"] = "1"
        }
        if emptyHomeTest {
            app.launchEnvironment["RECAP_IOS_RESTORE_TEST_SEED"] = "1"
            app.launchEnvironment["RECAP_IOS_DATA_LOSS_RESET"] = "1"
        }
        if readHandoffTest {
            app.launchEnvironment["RECAP_IOS_READ_HANDOFF_TEST"] = "1"
            app.launchEnvironment["RECAP_IOS_RECORD_HANDOFFS"] = "1"
        }
        if blankReadSheetBackground {
            app.launchEnvironment["RECAP_IOS_READ_SHEET_BLANK_BACKGROUND"] = "1"
        }
        app.launch()
        return app
    }

    private static func layoutProbe(route: String, positionsDataAudit: Bool) -> String {
        let routeScript: String
        if route == "history" {
            // The presentation seed sets an active list, so the app may start on the list rather than
            // Home. The test measures where it started instead of assuming depth 0 is Home.
            routeScript = """
            const launchView = await waitFor(() => document.querySelector('.view:not([hidden])')?.id, 'launch view');
            await nextFrame();
            initialEntry = {
              href: location.href,
              view: launchView,
              depth: history.state?.readingPosition?.depth ?? 0,
            };
            await openRoute(routes[0]);
            screens.push(snapshot('view-home'));
            window.setInterval(refreshMonitor, 100);
            """
        } else if route == "comic" {
            routeScript = """
            const covers = document.getElementById('opt-covers');
            if (covers.checked) covers.click();
            location.hash = '#/issue/2092?order=house-of-m';
            await waitFor(() => !document.getElementById('view-issue').hidden
              && !document.getElementById('issue-focus-card').hidden
              && document.getElementById('issue-focus-h').textContent === 'House of M (2005) #1', 'bundled comic');
            await nextFrame();
            screens.push(snapshot('view-issue'));
            """
        } else if route.hasPrefix("guard-") {
            routeScript = """
            await openRoute(routes[0]);
            const fixtureMode = '\(route)';
            \(Self.passiveGuardFixtures)
            """
        } else if route == "theme-select" {
            routeScript = """
            await openRoute(routes.find(({ name }) => name === 'data'));
            const select = document.getElementById('opt-theme');
            monitor.dataset.focusCount = '0';
            select.addEventListener('focus', () => {
              monitor.dataset.focusCount = String(Number(monitor.dataset.focusCount) + 1);
            });
            select.scrollIntoView({ block: 'center' });
            await nextFrame();
            screens.push(snapshot('theme-select'));
            window.setInterval(refreshMonitor, 100);
            """
        } else if route.hasPrefix("field-") {
            // One editable field per launch for the #1244 focus zoom proof. The question dialog is
            // modal, which makes the rest of the page inert and hides the monitor from the native
            // tree, so the monitor moves into the dialog while it is open.
            routeScript = """
            const fieldRoute = '\(route)';
            const fieldId = {
              'field-import': 'import-text', 'field-manual': 'manual-url',
              'field-name': 'ask-input', 'field-note': 'ask-area',
            }[fieldRoute];
            monitor.dataset.focusCount = '0';
            document.addEventListener('focus', (event) => {
              if (event.target.id === fieldId) {
                monitor.dataset.focusCount = String(Number(monitor.dataset.focusCount) + 1);
              }
            }, true);
            await openRoute(fieldRoute === 'field-manual'
              ? { name: 'manual', id: 'view-add-manual', hash: '#/add-manual' }
              : fieldRoute === 'field-import'
                ? { name: 'import', id: 'view-add-import', hash: '#/add-import' }
                : routes[0]);
            if (fieldRoute === 'field-manual') document.getElementById('manual-url').closest('details').open = true;
            if (fieldRoute === 'field-name' || fieldRoute === 'field-note') {
              const ask = await import(new URL('js/ask.js', document.baseURI).href);
              if (fieldRoute === 'field-name') ask.askText({ title: 'Name this list', label: 'List name' });
              else ask.askNote({ title: 'Add a note', label: 'Note' });
              const dialog = await waitFor(() => document.querySelector('#ask[open]'), 'text question');
              dialog.append(monitor);
            }
            await nextFrame();
            screens.push(snapshot(fieldRoute));
            window.setInterval(refreshMonitor, 100);
            """
        } else if route == "search" {
            routeScript = """
            // The passive guard requires Home's lazily rendered reviewed nodes even on Search.
            await openRoute(routes[0]);
            await openRoute(routes.find(({ name }) => name === 'search'));
            screens.push(snapshot('view-add'));
            \(Self.searchAuditPreparation)
            """
        } else if route == "explore" {
            // Explore's cards come from the asynchronously loaded catalog, so Home being visible is not
            // enough: with the catalog response held, a desktop run of the plain Home route measured
            // zero cards while Home read "Loading ways to read…" (#1331). The wait is for the cards
            // themselves rather than for the status to change, because a failed load renders Explore
            // empty before the app has finished handling it, and in a desktop run a refused catalog
            // request was followed by a second one that filled it. If none arrive, the failure carries
            // what Home said instead of surfacing later as an empty list of cards.
            routeScript = """
            await openRoute(routes[0]);
            const exploreCard = () => document.querySelector('#home-primary-paths .home-path');
            try {
              await waitFor(exploreCard, 'Explore cards');
            } catch {
              throw new Error('Explore showed no cards within 30 seconds. '
                + `Status: "${document.getElementById('home-paths-status').textContent.trim()}". `
                + `Report: "${document.getElementById('home-cat-report').textContent.trim()}"`);
            }
            await nextFrame();
            screens.push(snapshot('view-home'));
            """
        } else if route == "all" {
            routeScript = """
            for (const route of routes) {
              await openRoute(route);
              screens.push(snapshot(route.id));
            }
            await openRoute(routes[0]);
            """
        } else {
            routeScript = """
            const route = \(route == "issue-search" ? "issueSearchRoute" : "routes.find(({ name }) => name === '\(route)')");
            if (!route) throw new Error('Unknown presentation test route');
            await openRoute(route);
            screens.push(snapshot(route.id));
            """
        }
        return """
        const issueSearchRoute = {
          name: 'issue-search', id: 'view-add-search', hash: '#/add-search'
        };
        const routes = [
          { name: 'home', id: 'view-home', selector: '[data-view="home"]' },
          { name: 'library', id: 'view-library', selector: '[data-view="library"]' },
          { name: 'search', id: 'view-add', selector: '[data-view="add"]' },
          { name: 'data', id: 'view-data', selector: '[data-view="data"]' },
        ];
        const waitFor = async (condition, name) => {
          const deadline = Date.now() + 30000;
          while (Date.now() < deadline) {
            const value = condition();
            if (value) return value;
            await new Promise((resolve) => setTimeout(resolve, 50));
          }
          throw new Error(`Timed out opening ${name}`);
        };
        const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() =>
          requestAnimationFrame(resolve)));
        const openRoute = async (route) => {
          if (route.hash) location.hash = route.hash;
          else {
            const link = document.querySelector(route.selector);
            if (!link) throw new Error(`Missing navigation link for ${route.name}`);
            link.click();
          }
          await waitFor(() => !document.getElementById(route.id)?.hidden, route.name);
          await nextFrame();
        };
        const tokenNames = ['--t-caption', '--t-body', '--t-body-lg', '--t-subtitle', '--t-title', '--t-title-lg'];
        const measurement = document.createElement('span');
        measurement.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden';
        measurement.setAttribute('aria-hidden', 'true');
        document.body.append(measurement);
        const tokens = {};
        for (const name of tokenNames) {
          measurement.style.fontSize = `var(${name})`;
          tokens[name] = Number.parseFloat(getComputedStyle(measurement).fontSize);
        }
        measurement.remove();
        const safeArea = document.createElement('div');
        safeArea.style.cssText = [
          'position:fixed',
          'padding-top:env(safe-area-inset-top)',
          'padding-right:env(safe-area-inset-right)',
          'padding-bottom:env(safe-area-inset-bottom)',
          'padding-left:env(safe-area-inset-left)',
        ].join(';');
        document.body.append(safeArea);
        const safeStyles = getComputedStyle(safeArea);
        const safeInsets = ['top', 'right', 'bottom', 'left'].map((side) =>
          Number.parseFloat(safeStyles[`padding${side[0].toUpperCase()}${side.slice(1)}`]) || 0);
        safeArea.remove();
        const monitor = document.createElement('div');
        monitor.id = 'recap-layout-probe';
        monitor.setAttribute('role', 'status');
        monitor.setAttribute('aria-live', 'polite');
        monitor.style.cssText = 'position:fixed;left:1px;top:1px;width:1px;height:1px;opacity:0.01;overflow:hidden;white-space:nowrap';
        document.body.append(monitor);
        let historyPops = 0;
        let initialEntry = null;
        window.__recapProbeDocument ??= crypto.randomUUID();
        window.addEventListener('popstate', () => { historyPops += 1; });
        const snapshot = (view) => ({
          view,
          activeView: document.querySelector('.view:not([hidden])')?.id,
          href: location.href,
          historyPops,
          initialEntry,
          modalOpen: Boolean(document.querySelector('dialog[open]')),
          visualScale: window.visualViewport?.scale ?? null,
          focusCount: Number(monitor.dataset.focusCount ?? 0),
          scrollX, scrollY,
          readingPosition: history.state?.readingPosition,
          documentToken: window.__recapProbeDocument,
          back: (() => {
            const control = document.querySelector('.view:not([hidden]) .app-back');
            if (!control) return null;
            const label = control.querySelector('.app-back-label');
            const controlRect = control.getBoundingClientRect();
            const labelRect = label.getBoundingClientRect();
            return {
              label: control.getAttribute('aria-label'),
              labelDisplay: getComputedStyle(label).display,
              labelWidth: labelRect.width,
              labelHeight: labelRect.height,
              labelInsideControl: labelRect.left >= controlRect.left - 1
                && labelRect.top >= controlRect.top - 1
                && labelRect.right <= controlRect.right + 1
                && labelRect.bottom <= controlRect.bottom + 1,
              iconDisplay: getComputedStyle(control.querySelector('.gi')).display,
              chevronContent: getComputedStyle(control, '::before').content,
            };
          })(),
          searchScopes: (() => {
            const group = document.getElementById('search-scopes');
            return {
              hidden: group.hidden,
              chosen: document.getElementById('search-scope')?.value ?? null,
            };
          })(),
          viewportWidth: document.documentElement.clientWidth,
          documentWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
          rootFontSize: Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
          hiddenContinueActions: [...document.querySelectorAll('#chero-actions button')].map((control) => ({
            id: control.id,
            hidden: control.hidden,
            ariaHidden: control.getAttribute('aria-hidden'),
            display: getComputedStyle(control).display,
          })),
          comic: (() => {
            const card = document.getElementById('issue-focus-card');
            const action = document.getElementById('btn-issue-read');
            const details = document.getElementById('btn-issue-info');
            return {
              cardDisplay: getComputedStyle(card).display,
              title: document.getElementById('issue-focus-h').textContent,
              actionName: action.getAttribute('aria-label'),
              detailsName: details.getAttribute('aria-label'),
            };
          })(),
          homeHeader: (() => {
            const header = document.querySelector('#view-home > .head');
            if (!header) return null;
            const style = getComputedStyle(header);
            const tracks = style.gridTemplateColumns.trim();
            return {
              largestText: document.documentElement.dataset.iosLargestText === 'true',
              display: style.display,
              gridTemplateColumnCount: style.display === 'grid' && tracks !== 'none'
                ? tracks.split(/\\s+/).length
                : 0,
            };
          })(),
          dataSectionHeadings: [...document.querySelectorAll('#view-data .setgroup > h2')].map((heading) => {
            const style = getComputedStyle(heading);
            return {
              text: heading.textContent.trim(),
              overflowWrap: style.overflowWrap,
              clientWidth: heading.clientWidth,
              scrollWidth: heading.scrollWidth,
            };
          }),
          themeSelect: (() => {
            const select = document.getElementById('opt-theme');
            const style = getComputedStyle(select);
            const rect = select.getBoundingClientRect();
            return {
              whiteSpace: style.whiteSpace,
              fontSize: Number.parseFloat(style.fontSize),
              value: select.value,
              option: select.selectedOptions[0]?.textContent,
              rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
              scrollWidth: select.scrollWidth,
              clientWidth: select.clientWidth,
            };
          })(),
          exploreCards: [...document.querySelectorAll('#home-primary-paths .home-path')].map((card) => ({
            title: card.querySelector('.home-path-title').textContent.trim(),
            titleSize: Number.parseFloat(getComputedStyle(card.querySelector('.home-path-title')).fontSize),
            labelSize: Number.parseFloat(getComputedStyle(card.querySelector('.home-path-label')).fontSize),
          })),
          dataCardDiagnostics: [...document.querySelectorAll('#view-data .setgroup > .card')].map((card) => {
            const cardRect = card.getBoundingClientRect();
            const cardStyle = getComputedStyle(card);
            const descendants = [...card.querySelectorAll('*')].flatMap((element) => {
              const rect = element.getBoundingClientRect();
              const style = getComputedStyle(element);
              if (style.display === 'none'
                  || (!rect.width && !rect.height)) return [];
              const matchingRules = [];
              const collectRules = (rules, href, conditions = []) => {
                for (const rule of rules) {
                  if (rule.selectorText && rule.style && !rule.selectorText.includes('::')
                      && (rule.style.width || rule.style.minWidth || rule.style.maxWidth
                        || rule.style.whiteSpace || rule.style.overflow || rule.style.overflowX
                        || rule.style.flex || rule.style.position || rule.style.display)
                      && element.matches(rule.selectorText)) {
                    matchingRules.push({
                      href,
                      conditions,
                      selector: rule.selectorText,
                      declarations: {
                        width: rule.style.width,
                        minWidth: rule.style.minWidth,
                        maxWidth: rule.style.maxWidth,
                        whiteSpace: rule.style.whiteSpace,
                        overflow: rule.style.overflow,
                        overflowX: rule.style.overflowX,
                        flex: rule.style.flex,
                        position: rule.style.position,
                        display: rule.style.display,
                      },
                    });
                  }
                  if (rule.cssRules) {
                    const condition = rule.conditionText || '';
                    if (rule.type === CSSRule.MEDIA_RULE && !matchMedia(condition).matches) continue;
                    if (rule.type === CSSRule.SUPPORTS_RULE && !CSS.supports(condition)) continue;
                    collectRules(rule.cssRules, href, condition ? [...conditions, condition] : conditions);
                  }
                }
              };
              for (const sheet of document.styleSheets) collectRules(sheet.cssRules, sheet.href);
              const boxOutsideCard = rect.left < cardRect.left - 1 || rect.right > cardRect.right + 1;
              const visibleContentOutsideCard = style.overflowX === 'visible'
                && rect.left + element.scrollWidth > cardRect.right + 1;
              return [{
                tag: element.tagName.toLowerCase(),
                id: element.id,
                className: typeof element.className === 'string' ? element.className : '',
                text: element.tagName.toLowerCase() === 'label'
                  ? element.textContent.trim().slice(0, 100)
                  : '',
                left: Math.round(rect.left * 10) / 10,
                right: Math.round(rect.right * 10) / 10,
                width: Math.round(rect.width * 10) / 10,
                computedWidth: style.width,
                scrollWidth: element.scrollWidth,
                clientWidth: element.clientWidth,
                minWidth: style.minWidth,
                whiteSpace: style.whiteSpace,
                overflowX: style.overflowX,
                flex: style.flex,
                boxOutsideCard,
                visibleContentOutsideCard,
                matchingRules,
              }];
            }).sort((a, b) => b.right - a.right || b.width - a.width);
            const overflowingDescendants = descendants.filter((element) =>
              element.boxOutsideCard || element.visibleContentOutsideCard);
            return {
              title: card.querySelector('h2, h3')?.textContent.trim().slice(0, 100) || '',
              className: typeof card.className === 'string' ? card.className : '',
              left: Math.round(cardRect.left * 10) / 10,
              right: Math.round(cardRect.right * 10) / 10,
              width: Math.round(cardRect.width * 10) / 10,
              overflowAmount: card.scrollWidth - card.clientWidth,
              scrollWidth: card.scrollWidth,
              clientWidth: card.clientWidth,
              overflowX: cardStyle.overflowX,
              widestDescendants: descendants.slice(0, 20),
              overflowingDescendants,
            };
          }).filter((card) => card.scrollWidth > card.clientWidth + 1),
          skipLink: (() => {
            const link = document.querySelector('.skip-link');
            if (!link) return null;
            const rect = link.getBoundingClientRect();
            const style = getComputedStyle(link);
            return {
              width: rect.width,
              height: rect.height,
              display: style.display,
              lineHeight: style.lineHeight,
              minWidth: style.minWidth,
              minHeight: style.minHeight,
            };
          })(),
          widestOverflowingElements: [...document.querySelectorAll('body *')]
            .filter((element) => element !== monitor)
            .flatMap((element) => {
              const rect = element.getBoundingClientRect();
              const style = getComputedStyle(element);
              if (style.display === 'none' || (!rect.width && !rect.height)) return [];
              const extent = Math.max(rect.right, rect.left + element.scrollWidth);
              if (rect.left >= -1 && extent <= document.documentElement.clientWidth + 1) return [];
              return [{
                tag: element.tagName.toLowerCase(),
                id: element.id,
                className: typeof element.className === 'string' ? element.className : '',
                text: /^H[1-6]$/.test(element.tagName)
                  ? element.textContent.trim().replace(/\\s+/g, ' ').slice(0, 100)
                  : undefined,
                left: Math.round(rect.left * 10) / 10,
                right: Math.round(rect.right * 10) / 10,
                extent: Math.round(extent * 10) / 10,
                width: Math.round(rect.width * 10) / 10,
                scrollWidth: element.scrollWidth,
                clientWidth: element.clientWidth,
              }];
            })
            .sort((a, b) => b.extent - a.extent || b.width - a.width)
            .slice(0, 8),
        });
        const refreshMonitor = () => {
          monitor.textContent = JSON.stringify(snapshot('current'));
          monitor.setAttribute('aria-label', `recap-layout-probe ${monitor.textContent}`);
        };
        window.addEventListener('resize', refreshMonitor);
        document.getElementById('search-q').addEventListener('input', () => requestAnimationFrame(refreshMonitor));
        document.getElementById('search-scopes').addEventListener('change', () => requestAnimationFrame(refreshMonitor));
        window.visualViewport?.addEventListener('resize', refreshMonitor);
        new ResizeObserver(refreshMonitor).observe(document.documentElement);
        refreshMonitor();
        const screens = [];
        const guardFixtures = [];
        \(routeScript)
        refreshMonitor();
        let dataAuditPosition = null;
        let dataAuditPositioner = null;
        let dataAuditGeometry = null;
        let dataAuditSynchronize = null;
        \(positionsDataAudit ? Self.dataAuditPositioner : "")
        \(route == "all" || route == "search" || route.hasPrefix("guard-") ? Self.passiveAuditProbe : "")
        const restartRegion = await waitFor(() => document.getElementById('ios-report'), 'iOS report status region');
        return JSON.stringify({
          scale: Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ios-text-scale')),
          rootFontSize: Number.parseFloat(getComputedStyle(document.documentElement).fontSize),
          tokens,
          safeInsets,
          restartLiveRegion: {
            role: restartRegion?.getAttribute('role'),
            live: restartRegion?.getAttribute('aria-live'),
          },
          screens,
          guardFixtures,
        });
        """
    }

    private static let searchAuditPreparation = #"""
    window.__recapSearchAuditPrepared = false;
    const searchAuditPreparation = document.createElement('button');
    searchAuditPreparation.type = 'button';
    searchAuditPreparation.textContent = 'Prepare Search audit';
    searchAuditPreparation.setAttribute('aria-label', 'Prepare Search audit');
    searchAuditPreparation.style.cssText = 'position:fixed;top:1px;right:1px;z-index:2147483647;width:44px;height:44px;overflow:hidden';
    searchAuditPreparation.addEventListener('click', () => {
      document.activeElement?.blur();
      window.scrollTo(0, 0);
      searchAuditPreparation.remove();
      window.__recapSearchAuditPrepared = true;
    });
    document.body.append(searchAuditPreparation);
    """#

    private static let dataAuditPositioner = #"""
    const dataAuditScrollDistance = (navigation, heading, button, fixed, viewportHeight) => {
      if (!fixed || navigation.bottom !== viewportHeight
        || heading.top >= navigation.top || heading.bottom <= navigation.top) return 0;
      const clearance = Math.min(4, Math.floor((button.top - heading.bottom) / 2));
      if (clearance < 1) throw new Error('No clearance between the Data heading and the next action');
      return Math.ceil(heading.bottom - navigation.top + clearance);
    };
    dataAuditGeometry = () => {
      const navigation = document.querySelector('#sidebar .rail-header');
      const button = document.getElementById('btn-export-json');
      const heading = button?.closest('.card')?.querySelector('h3');
      const title = document.getElementById('data-h');
      if (!navigation || !button || !heading || !title) return null;
      return {
        navigation: navigation.getBoundingClientRect().toJSON(),
        heading: heading.getBoundingClientRect().toJSON(),
        button: button.getBoundingClientRect().toJSON(),
        title: title.getBoundingClientRect().toJSON(),
        fixed: getComputedStyle(navigation).position === 'fixed',
        viewportHeight: innerHeight,
        scrollY,
      };
    };
    dataAuditPositioner = document.createElement('button');
    dataAuditPositioner.id = 'recap-data-audit-positioner';
    dataAuditPositioner.type = 'button';
    dataAuditPositioner.textContent = 'Prepare Data audit';
    dataAuditPositioner.setAttribute('aria-label', 'Prepare Data audit');
    dataAuditPositioner.hidden = true;
    dataAuditPositioner.style.cssText = 'position:fixed;top:1px;right:1px;z-index:2147483647;width:44px;height:44px;overflow:hidden;white-space:nowrap';
    let dataAuditPreviousFocus = null;
    dataAuditSynchronize = (view, active) => {
      if (!dataAuditPositioner.isConnected) return;
      if (view !== 'view-data') {
        if (!dataAuditPositioner.hidden) dataAuditPositioner.hidden = true;
        return;
      }
      if (active !== dataAuditPositioner) dataAuditPreviousFocus = active;
      try {
        const before = dataAuditGeometry();
        if (!before) throw new Error('Data audit positioning geometry is unavailable');
        const distance = dataAuditScrollDistance(before.navigation, before.heading, before.button,
          before.fixed, before.viewportHeight);
        if (distance > 0) {
          if (dataAuditPositioner.hidden) dataAuditPositioner.hidden = false;
        } else {
          dataAuditPosition = { before, distance, moved: false };
          dataAuditPositioner.remove();
        }
      } catch (error) {
        dataAuditPosition = { error: String(error) };
        dataAuditPositioner.remove();
      }
    };
    dataAuditPositioner.addEventListener('pointerdown', () => {
      if (document.activeElement !== dataAuditPositioner) dataAuditPreviousFocus = document.activeElement;
    });
    dataAuditPositioner.addEventListener('click', () => {
      try {
        if (!dataAuditPreviousFocus?.isConnected || typeof dataAuditPreviousFocus.focus !== 'function') {
          throw new Error('Data audit positioning cannot restore the previous focus');
        }
        const before = dataAuditGeometry();
        if (!before || document.getElementById('view-data')?.hidden !== false) {
          throw new Error('Data audit positioning geometry is unavailable');
        }
        const distance = dataAuditScrollDistance(before.navigation, before.heading, before.button,
          before.fixed, before.viewportHeight);
        if (distance) window.scrollBy(0, distance);
        dataAuditPositioner.remove();
        if (document.activeElement !== dataAuditPreviousFocus) {
          if (dataAuditPreviousFocus === document.body) document.activeElement?.blur();
          else dataAuditPreviousFocus.focus({ preventScroll: true });
        }
        if (document.activeElement !== dataAuditPreviousFocus) {
          throw new Error('Data audit positioning changed focus');
        }
        dataAuditPosition = { before, distance, moved: distance > 0 };
      } catch (error) {
        dataAuditPosition = { error: String(error) };
        dataAuditPositioner.remove();
      }
    });
    document.body.append(dataAuditPositioner);
    """#

    private static let passiveGuardFixtures = #"""
    const guard = window.__recapPassiveGuard;
    if (!guard?.globalInventoryValid()) throw new Error('Reviewed global inventory missing before fixtures');
    const fixture = document.createElement('section');
    fixture.id = 'ios-passive-fixtures';
    fixture.style.cssText = 'position:fixed;z-index:10000;top:100px;left:20px;right:20px;background:white';
    document.getElementById('view-home').prepend(fixture);
    const add = async (name, html, configure = () => {}) => {
      const wrapper = document.createElement('div');
      wrapper.innerHTML = html;
      fixture.append(wrapper);
      const text = wrapper.querySelector('span');
      configure(wrapper, text);
      await nextFrame();
      guardFixtures.push({ name, passive: guard.passive(text), display: getComputedStyle(text).display,
        rect: text.getBoundingClientRect().toJSON(), diagnostics: guard.explain(text),
        globalValid: guard.globalInventoryValid() });
      return text;
    };
    if (fixtureMode === 'guard-structural') {
      await add('plain positive', '<span>Guard plain text</span>');
      await add('link text child', '<a href="#/library"><span>Guard link</span></a>');
      await add('button text', '<button type="button"><span>Guard button</span></button>');
      await add('own click handler', '<span>Guard click</span>', (_, text) =>
        text.addEventListener('click', () => {}));
      await add('hidden node', '<span hidden>Guard hidden</span>');
      await add('display none node', '<span>Guard display none</span>', (_, text) => {
        text.style.display = 'none';
        if (getComputedStyle(text).display !== 'none') throw new Error('Display-none fixture is visible');
      });
      await add('ancestor click handler', '<div><span>Guard ancestor click</span></div>', wrapper =>
        wrapper.firstElementChild.addEventListener('click', () => {}));
      await add('ancestor keydown handler', '<div><span>Guard ancestor key</span></div>', wrapper =>
        wrapper.firstElementChild.addEventListener('keydown', () => {}));
      const overlap = (_, text) => { text.style.cssText = 'position:fixed;top:200px;left:20px'; };
      const duplicateFirst = await add('duplicate first', '<span>Guard duplicate</span>', overlap);
      const duplicateSecond = await add('duplicate second', '<span>Guard duplicate</span>', overlap);
      if (JSON.stringify(duplicateFirst.getBoundingClientRect().toJSON())
        !== JSON.stringify(duplicateSecond.getBoundingClientRect().toJSON())) {
        throw new Error('Ambiguous duplicate fixtures do not overlap');
      }
      const duplicates = guard.candidates().filter(candidate => candidate.label === 'Guard duplicate');
      guardFixtures.push({ name: 'ambiguous duplicate label', rejected: duplicates.length === 0 });
      const cropped = document.createElement('span');
      cropped.id = 'ios-partial-fragment';
      cropped.textContent = 'Guard cropped heading';
      cropped.style.cssText = 'position:fixed;top:250px;left:20px;width:332px;font:20px/30px sans-serif;z-index:100001';
      document.getElementById('view-home').append(cropped);
      await nextFrame();
      const croppedRange = document.createRange();
      croppedRange.selectNodeContents(cropped);
      const croppedRect = croppedRange.getBoundingClientRect();
      const cover = document.createElement('div');
      cover.setAttribute('role', 'button');
      const cutoff = croppedRect.top + 5;
      cover.style.cssText = `position:fixed;left:0;right:0;top:${cutoff}px;bottom:0;z-index:100002;background:white`;
      document.getElementById('view-home').append(cover);
      await nextFrame();
      const partial = guard.candidates().filter(candidate => candidate.selector === '#ios-partial-fragment');
      guardFixtures.push({ name: 'partially occluded text', accepted: partial.length === 1
        && partial[0].hitPoints.length > 0 && partial[0].hitPoints.every(point => point.y < cutoff),
        candidates: partial });
      cover.style.top = `${croppedRect.top - 1}px`;
      await nextFrame();
      guardFixtures.push({ name: 'fully occluded text', rejected: !guard.candidates()
        .some(candidate => candidate.selector === '#ios-partial-fragment') });
      cropped.remove();
      cover.remove();
      document.addEventListener('click', () => {});
      guardFixtures.push({ name: 'unreviewed global click', rejected: !guard.globalInventoryValid()
        && guard.candidates().length === 0 && !guard.passive(fixture.querySelector('span')) });
    } else if (fixtureMode === 'guard-global-property') {
      const beforeValid = guard.globalInventoryValid();
      const previous = document.onclick;
      let calls = 0;
      const handler = () => { calls += 1; };
      document.onclick = handler;
      const handlerPreserved = document.onclick === handler;
      const installedValid = guard.globalInventoryValid();
      document.dispatchEvent(new MouseEvent('click'));
      document.onclick = previous;
      document.dispatchEvent(new MouseEvent('click'));
      guardFixtures.push({ name: 'removed global property handler', beforeValid, installedValid,
        handlerPreserved, calls, afterRemovalValid: guard.globalInventoryValid(),
        rejected: !guard.globalInventoryValid() && guard.candidates().length === 0
          && !guard.passive(fixture) });
    } else if (fixtureMode === 'guard-aria') {
      fixture.innerHTML = [
        '<p id="ios-aria-hidden-text">Guard hidden-button description</p>',
        '<button id="ios-aria-hidden-control" aria-describedby="ios-aria-hidden-text">Guard hidden control</button>',
        '<p id="ios-aria-visible-text">Guard visible-button description</p>',
        '<button id="ios-aria-visible-control" aria-describedby="ios-aria-visible-text">Guard visible control</button>',
        '<p id="ios-aria-exposed-text">Guard exposed-input description</p>',
        '<input id="ios-aria-exposed-control" class="visually-hidden" aria-label="Guard exposed control" aria-describedby="ios-aria-exposed-text">',
        '<label id="ios-aria-checkbox-label" for="ios-aria-checkbox">Guard hidden-checkbox label</label>',
        '<input id="ios-aria-checkbox" type="checkbox" hidden>',
      ].join('');
      fixture.querySelector('#ios-aria-hidden-control').style.display = 'none';
      await nextFrame();
      for (const [name, id, expected] of [
        ['hidden-button positive', 'ios-aria-hidden-text', true],
        ['visible-button negative', 'ios-aria-visible-text', false],
        ['exposed-input negative', 'ios-aria-exposed-text', false],
        ['hidden-checkbox-label negative', 'ios-aria-checkbox-label', false],
      ]) {
        const text = document.getElementById(id);
        guardFixtures.push({ name, label: text.textContent, expected, passive: guard.passive(text) });
      }
    } else if (fixtureMode === 'guard-occlusion') {
      const sidebar = document.getElementById('sidebar');
      const navigation = sidebar?.querySelector('.rail-header');
      if (!navigation || getComputedStyle(navigation).position !== 'fixed') {
        throw new Error('Bottom navigation is not fixed');
      }
      const navigationRect = navigation.getBoundingClientRect();
      const home = document.getElementById('view-home');
      const font = 'font:11px/14px sans-serif;white-space:nowrap';
      const place = async (element, top, left) => {
        await nextFrame();
        const rect = element.getBoundingClientRect();
        element.style.top = `${parseFloat(element.style.top) + top - rect.top}px`;
        element.style.left = `${parseFloat(element.style.left) + left - rect.left}px`;
        await nextFrame();
      };
      const row = document.createElement('div');
      row.id = 'ios-occlusion-row';
      row.style.cssText = `position:absolute;top:0px;left:0px;display:flex;gap:6px;${font}`;
      row.innerHTML = '<div>Occ plain</div><div>Occ click</div>'
        + '<label for="ios-occlusion-check">Occ label</label><div>Occ nav</div>'
        + '<input id="ios-occlusion-check" type="checkbox" hidden>';
      row.children[1].addEventListener('keydown', () => {});
      // Native text frames round outward to whole points, so a box the width of its text cannot
      // contain its own crop. Padding gives each owner room without moving the text off the bar.
      for (const owner of row.children) owner.style.padding = '4px';
      home.append(row);
      const spacer = document.createElement('div');
      spacer.style.height = `${innerHeight * 2}px`;
      home.append(spacer);
      await place(row, navigationRect.top + 6, 20);
      const fixed = document.createElement('div');
      fixed.textContent = 'Occ fixed';
      fixed.style.cssText = `position:fixed;top:0px;left:0px;z-index:1;padding:4px;${font}`;
      home.append(fixed);
      await place(fixed, navigationRect.top + 6, innerWidth - 80);
      const textRect = element => {
        const range = document.createRange();
        range.selectNodeContents(element.firstChild);
        return range.getBoundingClientRect();
      };
      const viewNavigationText = textRect(row.children[3]);
      const navigationText = document.createElement('span');
      navigationText.id = 'ios-occlusion-navigation-text';
      navigationText.textContent = 'Occ nav';
      navigationText.style.cssText = `position:fixed;top:0px;left:0px;z-index:21;${font}`;
      sidebar.append(navigationText);
      await place(navigationText, viewNavigationText.top, viewNavigationText.left);
      const owners = [...row.children].filter(element => element.tagName !== 'INPUT').concat(fixed);
      const placed = owners.map(owner => {
        const box = textRect(owner);
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        if (!hit || !sidebar.contains(hit) || box.top <= navigationRect.top || box.bottom >= navigationRect.bottom) {
          throw new Error(`${owner.textContent} is not entirely under the bottom navigation`);
        }
        return { label: owner.textContent, text: box.toJSON(), hit: hit.tagName };
      });
      guardFixtures.push({ name: 'bottom navigation occlusion', navigation: navigationRect.toJSON(),
        scrollY, placed, evidence: guard.navigationOcclusions() });
    } else {
      const text = await add('tap fixture', '<span id="ios-guard-tap-text">Guard tap text</span>', (_, text) => {
        text.style.cssText = 'display:block;min-height:48px;line-height:48px';
      });
      if (fixtureMode === 'guard-tooltip') {
        text.className = 'has-tooltip';
        text.dataset.tooltip = 'Guard tooltip changed the DOM';
      } else if (fixtureMode === 'guard-global-pointer') {
        document.addEventListener('pointerdown', () => { text.dataset.changedByPointer = 'true'; }, true);
      } else if (fixtureMode === 'guard-reviewed-pointer') {
        const updates = document.getElementById('home-updates');
        if (!updates || updates.open) throw new Error('Home updates is missing or already open');
        const toggled = new Promise(resolve => updates.addEventListener('toggle', resolve, { once: true }));
        updates.open = true;
        await toggled;
        await nextFrame();
        if (!updates.open) throw new Error('Home updates closed itself, so the reviewed handler has nothing to close');
        guardFixtures.push({ name: 'reviewed pointerdown', open: updates.open,
          globalValid: guard.globalInventoryValid(), passive: guard.passive(text) });
      } else throw new Error('Unknown guard fixture mode');
    }
    """#

    private static let passiveAuditProbe = #"""
    const passiveMonitor = document.createElement('p');
    passiveMonitor.setAttribute('data-recap-passive-monitor', '');
    passiveMonitor.setAttribute('role', 'status');
    passiveMonitor.style.cssText = 'position:fixed;left:1px;top:1px;width:1px;height:1px;opacity:0.01;overflow:hidden';
    document.body.append(passiveMonitor);
    const controlSelector = [
      'a[href]', 'button', 'summary', 'input', 'select', 'textarea',
      '[contenteditable]:not([contenteditable="false"])',
      '[role="button"]', '[role="link"]', '[role="checkbox"]', '[role="radio"]',
      '[role="switch"]', '[role="tab"]', '[role="textbox"]', '[role="combobox"]',
      '[role="listbox"]', '[role="option"]', '[role^="menuitem"]', '[role="slider"]',
      '[role="spinbutton"]', '[role="treeitem"]',
    ].join(',');
    const interactiveSelector = `${controlSelector},[tabindex]`;
    const describe = (element) => ({
      tag: element.tagName.toLowerCase(), id: element.id,
      role: element.getAttribute('role') || ({
        H2: 'heading', NAV: 'navigation', ASIDE: 'complementary', MAIN: 'main',
      }[element.tagName]) || (element.matches('section[aria-labelledby]') ? 'region' : ''),
      tabindex: element.getAttribute('tabindex'),
      inlineHandlers: ['onclick', 'onmousedown', 'onmouseup', 'onpointerdown', 'ontouchstart']
        .filter((name) => typeof element[name] === 'function'),
    });
    const fontContext = document.createElement('canvas').getContext('2d');
    if (!fontContext) throw new Error('Font geometry canvas unavailable');
    const evidence = (key, selector, containerSelector, containerLabel, expectedLabel, directText = false) => {
      const element = document.querySelector(selector);
      if (!element) return { key, selector, safe: false, visible: false,
        error: `Missing reviewed passive text: ${selector}` };
      const textNode = directText ? [...element.childNodes].find((node) =>
        node.nodeType === Node.TEXT_NODE && node.textContent.trim() === expectedLabel) : null;
      if (directText && !textNode) return { key, selector, safe: false, visible: false,
        error: `Missing reviewed direct text: ${expectedLabel}` };
      const ancestors = [];
      for (let node = element; node; node = node.parentElement) ancestors.push(describe(node));
      const range = document.createRange();
      range.selectNodeContents(textNode || element);
      const rect = textNode ? range.getBoundingClientRect() : element.getBoundingClientRect();
      const style = getComputedStyle(element);
      fontContext.font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(' ');
      const metrics = fontContext.measureText((textNode || element).textContent.trim());
      const interactiveAncestor = element.closest(interactiveSelector);
      const label = (textNode || element).textContent.trim();
      const interactiveDescendant = element.querySelector(interactiveSelector);
      const safe = !interactiveAncestor && !interactiveDescendant && ancestors.every((node) =>
        node.tabindex === null && node.inlineHandlers.length === 0
        && ['', 'heading', 'navigation', 'complementary', 'main', 'region'].includes(node.role))
        && label === expectedLabel
        && Boolean(element.closest(containerSelector));
      return {
        key, selector, containerSelector, containerLabel, label, ancestors, safe,
        interactiveAncestor: interactiveAncestor ? describe(interactiveAncestor) : null,
        interactiveDescendant: interactiveDescendant ? describe(interactiveDescendant) : null,
        visible: element.checkVisibility({ checkVisibilityCSS: true })
          && !element.closest('[hidden], [inert]')
          && (!key.startsWith('sidebar-') || window.matchMedia('(min-width: 881px)').matches)
          && rect.width > 0 && rect.height > 0,
        rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        rangeRects: [...range.getClientRects()].map(fragment => fragment.toJSON()),
        fontGeometry: {
          font: style.font, canvasFont: fontContext.font, fontSize: style.fontSize,
          fontVariantNumeric: style.fontVariantNumeric, fontFeatureSettings: style.fontFeatureSettings,
          fontVariationSettings: style.fontVariationSettings,
          lineHeight: style.lineHeight, letterSpacing: style.letterSpacing,
          textSizeAdjust: style.getPropertyValue('-webkit-text-size-adjust'),
          width: metrics.width, actualBoundingBoxAscent: metrics.actualBoundingBoxAscent,
          actualBoundingBoxDescent: metrics.actualBoundingBoxDescent,
          fontBoundingBoxAscent: metrics.fontBoundingBoxAscent ?? null,
          fontBoundingBoxDescent: metrics.fontBoundingBoxDescent ?? null,
          parentRect: element.parentElement?.getBoundingClientRect().toJSON(),
        },
        cursor: getComputedStyle(element).cursor,
      };
    };
    // Diagnostics only: the guard still decides on the digest. This names what changed in a native
    // no-op tap window, since SE's home-read-count rejection on run 41204085610 recorded only two
    // digests. An observer rather than a listener, so the reviewed handler inventory is untouched.
    // Date.now() is the host clock the Simulator shares with the test runner, so entries can be
    // placed relative to the native tap.
    const probeSelector = '[id^="recap-"], [data-recap-passive-monitor]';
    const mutationLog = [];
    let mutationSeq = 0;
    const clip = (value) => value === null || value === undefined ? null : String(value).slice(0, 80);
    const elementOf = (node) => node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    const mutationPath = (node) => {
      const parts = [];
      for (let element = elementOf(node); element && parts.length < 5; element = element.parentElement) {
        const classes = [...element.classList].slice(0, 2).map((name) => `.${name}`).join('');
        parts.unshift(element.id ? `#${element.id}` : `${element.tagName.toLowerCase()}${classes}`);
        if (element.id) break;
      }
      return node.nodeType === Node.TEXT_NODE ? `${parts.join(' > ')} > #text` : parts.join(' > ');
    };
    const isProbe = (node) => Boolean(elementOf(node)?.closest(probeSelector));
    const nodeSummary = (node) => node.nodeType === Node.TEXT_NODE ? `#text ${clip(node.textContent)}`
      : node.nodeType === Node.ELEMENT_NODE ? `<${mutationPath(node)}> ${clip(node.textContent)}`
      : `node ${node.nodeType}`;
    // Run 41216886397 showed Home rewriting identical values every 0.8s or so, enough to push the
    // one real change out of a 40-entry log. Rewrites that leave a node exactly as it was cannot
    // move the digest, so they are tallied per target rather than logged.
    const sameValue = { total: 0, targets: {} };
    const tallySame = (target) => {
      sameValue.total += 1;
      sameValue.targets[target] = (sameValue.targets[target] ?? 0) + 1;
    };
    const sameNode = (a, b) => a.nodeType === b.nodeType && (a.nodeType === Node.ELEMENT_NODE
      ? a.outerHTML === b.outerHTML : a.textContent === b.textContent);
    const logMutations = (records) => {
      for (const record of records) {
        if (isProbe(record.target)) continue;
        const target = mutationPath(record.target);
        const entry = { seq: 0, at: Date.now(), type: record.type, target };
        if (record.type === 'attributes') {
          const now = record.target.getAttribute(record.attributeName);
          if (now === record.oldValue) { tallySame(`${target}@${record.attributeName}`); continue; }
          Object.assign(entry, { attribute: record.attributeName, old: clip(record.oldValue), now: clip(now) });
        } else if (record.type === 'characterData') {
          if (record.target.data === record.oldValue) { tallySame(target); continue; }
          Object.assign(entry, { old: clip(record.oldValue), now: clip(record.target.data) });
        } else {
          const added = [...record.addedNodes].filter((node) => !isProbe(node));
          const removed = [...record.removedNodes].filter((node) =>
            !(node.nodeType === Node.ELEMENT_NODE && node.matches(probeSelector)));
          if (!added.length && !removed.length) continue;
          if (added.length === removed.length && added.every((node, index) => sameNode(node, removed[index]))) {
            tallySame(`${target} children`);
            continue;
          }
          Object.assign(entry, { addedCount: added.length, removedCount: removed.length,
            added: added.slice(0, 3).map(nodeSummary), removed: removed.slice(0, 3).map(nodeSummary) });
        }
        entry.seq = ++mutationSeq;
        mutationLog.push(entry);
      }
      if (mutationLog.length > 200) mutationLog.splice(0, mutationLog.length - 200);
    };
    const mutationObserver = new MutationObserver(logMutations);
    mutationObserver.observe(document.documentElement, {
      subtree: true, childList: true, attributes: true, attributeOldValue: true,
      characterData: true, characterDataOldValue: true,
    });
    // The digest also covers control values, which mutate without a DOM record.
    let lastControls = null;
    const logControls = () => {
      const controls = [...document.querySelectorAll('input, select, textarea')].filter((element) => !isProbe(element))
        .map((element) => ({ target: mutationPath(element), value: clip(JSON.stringify([element.value, element.checked,
          element instanceof HTMLSelectElement ? element.selectedIndex : null])) }));
      if (lastControls) {
        controls.forEach((control, index) => {
          const previous = lastControls[index];
          if (previous && previous.target === control.target && previous.value === control.value) return;
          mutationLog.push({ seq: ++mutationSeq, at: Date.now(), type: 'control', target: control.target,
            old: previous?.value ?? null, now: control.value });
        });
        if (lastControls.length > controls.length) {
          mutationLog.push({ seq: ++mutationSeq, at: Date.now(), type: 'control', target: 'controls',
            old: String(lastControls.length), now: String(controls.length) });
        }
      }
      lastControls = controls;
    };
    // Flushed synchronously immediately before the digest clones the document, so a sample's seq
    // and its digest describe the same moment.
    const mutationSnapshot = () => {
      logMutations(mutationObserver.takeRecords());
      logControls();
      if (mutationLog.length > 200) mutationLog.splice(0, mutationLog.length - 200);
      return { seq: mutationSeq, at: Date.now(), entries: mutationLog.slice(),
        sameValue: { total: sameValue.total, targets: { ...sameValue.targets } } };
    };
    let passiveTick = 0;
    let refreshingPassive = false;
    const refreshPassiveMonitor = async () => {
      if (refreshingPassive) return;
      refreshingPassive = true;
      try {
      const active = document.activeElement;
      const currentView = document.querySelector('.view:not([hidden])')?.id;
      dataAuditSynchronize?.(currentView, active);
      const breadcrumbLabel = matchMedia('(min-width: 881px)').matches ? {
        'view-library': 'Library', 'view-add': 'Search', 'view-data': 'Backup & settings',
      }[currentView] : null;
      const state = {
        tick: ++passiveTick,
        href: location.href,
        view: currentView,
        dataAuditPosition: dataAuditPosition && { ...dataAuditPosition, settled: dataAuditGeometry() },
        focus: active ? describe(active) : null,
        // A first native tap focuses the web view and the app redraws on window focus (#1034).
        documentHasFocus: document.hasFocus(),
        focusIsControl: Boolean(active?.matches(`${controlSelector},[tabindex]:not([tabindex="-1"])`)),
        searchAuditPrepared: window.__recapSearchAuditPrepared === true,
        guard: window.__recapPassiveGuard ? {
          valid: window.__recapPassiveGuard.globalInventoryValid(),
          inventory: window.__recapPassiveGuard.inventory(),
          candidates: window.__recapPassiveGuard.candidates(),
          navigationOcclusions: window.__recapPassiveGuard.navigationOcclusions(),
          scrollX, scrollY,
          viewport: {
            width: innerWidth, height: innerHeight, devicePixelRatio,
            visual: visualViewport && {
              width: visualViewport.width, height: visualViewport.height,
              offsetLeft: visualViewport.offsetLeft, offsetTop: visualViewport.offsetTop,
              scale: visualViewport.scale,
            },
          },
          navigationState: (() => {
            const element = document.querySelector('#sidebar .rail-header');
            if (!element) return null;
            const style = getComputedStyle(element);
            // The class is recorded because a tap after a drag scroll can remove mobile-nav-hidden
            // about 1.3 s later (#1034, run 41806149661), and only the class names that cause.
            return { rect: element.getBoundingClientRect().toJSON(), position: style.position,
              display: style.display, visibility: style.visibility, opacity: style.opacity,
              transform: style.transform, className: element.className };
          })(),
          dragProbes: (() => {
            const sidebar = document.getElementById('sidebar');
            const content = document.querySelector('.view:not([hidden])');
            if (!sidebar || !content) return [];
            const isInteractive = element => {
              for (let node = element; node; node = node.parentElement) {
                if (node.matches(controlSelector)
                  || (node.hasAttribute('tabindex') && node.getAttribute('tabindex') !== '-1')
                  || ['onclick', 'onmousedown', 'onmouseup', 'onpointerdown', 'ontouchstart']
                    .some(name => typeof node[name] === 'function')) return true;
              }
              return false;
            };
            const xFractions = [0.12, 0.20, 0.35, 0.50, 0.65, 0.80, 0.90];
            const yFractions = [0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85];
            for (const xFraction of xFractions) {
              const safe = yFractions.map(yFraction => {
                const x = innerWidth * xFraction, y = innerHeight * yFraction;
                const hit = document.elementFromPoint(x, y);
                return { xFraction, yFraction, x, y, hit,
                  interactive: Boolean(hit && isInteractive(hit)),
                  navigation: Boolean(hit && sidebar.contains(hit)),
                  content: Boolean(hit && content.contains(hit)) };
              }).filter(point => point.hit && point.content && !point.interactive && !point.navigation);
              for (let upper = 0; upper < safe.length; upper++) {
                for (let lower = upper + 1; lower < safe.length; lower++) {
                  if (safe[lower].yFraction - safe[upper].yFraction < 0.3) continue;
                  return [safe[upper], safe[lower]].map(({ xFraction, yFraction, x, y, hit }) => ({
                    xFraction, yFraction, x, y, hit: describe(hit),
                    interactive: false, navigation: false,
                  }));
                }
              }
            }
            return [];
          })(),
          privacyOwners: currentView === 'view-data'
            ? [...document.querySelectorAll('#view-data .sub [data-cloud-copy="on"]')].map(element => {
              const explanation = window.__recapPassiveGuard.explain(element);
              const sidebar = document.getElementById('sidebar');
              return {
                ...explanation,
                samples: explanation.textGeometry.flatMap((text, textIndex) =>
                  text.fragments.map((fragment, fragmentIndex) => ({
                    textIndex, fragmentIndex, rect: fragment.rect,
                    points: fragment.points.map(point => {
                      const hit = document.elementFromPoint(point.x, point.y);
                      return {
                        x: point.x, y: point.y,
                        inViewport: point.x >= 0 && point.x < innerWidth && point.y >= 0 && point.y < innerHeight,
                        guardHit: point.hit,
                        hit: hit ? describe(hit) : null,
                        ownerContains: Boolean(hit && element.contains(hit)),
                        navigationContains: Boolean(hit && sidebar?.contains(hit)),
                      };
                    }),
                  }))),
              };
            }) : [],
          diagnostics: currentView === 'view-data'
            ? [...document.querySelectorAll('#view-data h3, #restore-copy-summary')]
              .map(element => window.__recapPassiveGuard.explain(element)) : [],
          focus: window.__recapPassiveGuard.focus(),
          mutations: mutationSnapshot(),
          dom: await window.__recapPassiveGuard.domDigest(),
          viewportWidth: document.documentElement.clientWidth,
        } : { valid: false, error: 'Document-start passive guard missing' },
        cases: [
          evidence('sidebar-reading', '#sidebar #rail-reading', '#sidebar-nav', 'Main', 'Reading'),
          evidence('sidebar-app', '#sidebar-nav > .nav-foot > h2.rail-h', '#sidebar-nav', 'Main', 'App'),
          evidence('home-read-count', '#home-continue #chero-count > b.glance-n',
            '#home-continue', document.getElementById('chero-h').textContent.trim(), '0'),
          evidence('home-count-total', '#home-continue #chero-count',
            '#home-continue', document.getElementById('chero-h').textContent.trim(), 'of 0 comics', true),
          evidence('home-count-word', '#home-continue #chero-count > .glance-end',
            '#home-continue', document.getElementById('chero-h').textContent.trim(), 'read'),
          evidence('home-next-caption', '#home-continue #chero-next',
            '#home-continue', document.getElementById('chero-h').textContent.trim(),
            'No comics in this Reading List yet. Open it to add comics.'),
          evidence('home-lists-summary', '#home-yours > .sec-h > .sec-note',
            '#home-yours', 'Your Reading Lists', '1 Reading List · 1 not started'),
          evidence('library-lists-summary', '#library-yours > .sec-h > .sec-note',
            '#library-yours', 'Your Reading Lists', '1 Reading List · 1 not started'),
          evidence('library-ratings-caption', '#library-rated-shelf-status',
            '#library-rated-shelf', 'Your top-rated comics',
            'Comics you rate from their Comic details will appear here.'),
          ...(breadcrumbLabel ? [
            evidence('current-breadcrumb', '.view:not([hidden]) > .breadcrumb [aria-current="page"]',
              '.breadcrumb', 'Breadcrumb', breadcrumbLabel),
          ] : []),
        ],
      };
      passiveMonitor.setAttribute('aria-label', `recap-passive-probe ${JSON.stringify(state)}`);
      } finally {
        refreshingPassive = false;
      }
    };
    refreshPassiveMonitor();
    window.setInterval(refreshPassiveMonitor, 500);
    """#

    private func probeResult(of app: XCUIApplication) throws -> [String: Any] {
        let element = app.staticTexts["recap-probe-result"]
        XCTAssertTrue(element.waitForExistence(timeout: 240), "the layout probe appeared")
        let settled = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label != %@", "pending"), object: element)
        XCTAssertEqual(XCTWaiter.wait(for: [settled], timeout: 240), .completed, "the layout probe finished")
        let label = element.label
        XCTAssertFalse(label.hasPrefix("error:"), label)
        let object = try JSONSerialization.jsonObject(with: Data(label.utf8)) as? [String: Any]
        return try XCTUnwrap(object, label)
    }

    private func record(_ name: String, _ value: [String: Any], summary: [String: Any]? = nil) throws {
        let data = try JSONSerialization.data(withJSONObject: value, options: [.sortedKeys])
        let json = String(decoding: data, as: UTF8.self)
        let summaryData = try JSONSerialization.data(withJSONObject: summary ?? value, options: [.sortedKeys])
        print("RECAP_PROBE_RESULT \(name) \(String(decoding: summaryData, as: UTF8.self))")
        let attachment = XCTAttachment(string: json)
        attachment.name = "\(name).json"
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    private func capture(_ app: XCUIApplication, named name: String) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    private func waitForActiveView(_ app: XCUIApplication, view: String, route: String) throws {
        let previousTick = try XCTUnwrap(passiveState(of: app)["tick"] as? Int)
        let monitor = app.descendants(matching: .any).matching(
            NSPredicate(format: "label BEGINSWITH %@", "recap-passive-probe ")).firstMatch
        let settled = XCTNSPredicateExpectation(predicate: NSPredicate { object, _ in
            guard let monitor = object as? XCUIElement,
                  let state = layoutMetrics(from: monitor.label, prefix: "recap-passive-probe "),
                  state["view"] as? String == view,
                  let tick = state["tick"] as? Int, tick > previousTick,
                  let href = state["href"] as? String, let url = URL(string: href) else { return false }
            return url.fragment?.split(separator: "/").first == Substring(route)
        }, object: monitor)
        XCTAssertEqual(
            XCTWaiter.wait(for: [settled], timeout: 30), .completed,
            "a fresh DOM sample confirms \(view) and its route before native inspection: \(monitor.label)")
    }

    private func navigate(
        _ app: XCUIApplication, linkName: String, headingLabel: String, view: String, route: String
    ) throws {
        let link = app.links.matching(identifier: linkName).firstMatch
        revealNavigationLink(link, named: linkName, in: app)
        XCTAssertTrue(link.isHittable, "the \(linkName) navigation link is reachable")
        link.tap()
        try waitForActiveView(app, view: view, route: route)
        let heading = app.webViews.firstMatch.staticTexts.matching(
            NSPredicate(format: "label == %@", headingLabel)).firstMatch
        XCTAssertTrue(heading.waitForExistence(timeout: 30), "the \(linkName) view opened")
    }

    // Narrow layouts keep some destinations in the More sheet, so a link that is not hittable in the
    // bar is reached the way a reader would reach it, with More's own target checked on the way.
    private func revealNavigationLink(_ link: XCUIElement, named linkName: String, in app: XCUIApplication) {
        // Earlier audit drags can leave the bar hidden by the page's hide-on-scroll, which is not
        // where a reader looking for More finds it (#1316).
        revealBottomBar(in: app)
        if !link.isHittable {
            let toggle = moreToggle(of: app)
            let close = app.buttons.matching(NSPredicate(format: "label == %@", "Close")).firstMatch
            XCTAssertTrue(
                toggle.waitForExistence(timeout: 30),
                "the narrow navigation toggle is available: \(app.debugDescription)")
            let toggleFrame = settledFrame(of: toggle)
            XCTAssertEqual(toggle.label, "More", "the type-independent query still selects More")
            XCTAssertGreaterThanOrEqual(toggleFrame.width, 44, "More retains its native target width")
            XCTAssertGreaterThanOrEqual(toggleFrame.height, 44, "More retains its native target height")
            XCTAssertTrue(toggle.isHittable, "More is on screen before it is tapped: \(toggleFrame)")
            toggle.tap()
            var closeVisible = close.waitForExistence(timeout: 10)
            // iOS 18 SE run 43776017672 tapped a fully visible More and no sheet opened in 30
            // seconds, the native-tap shape #1032 records. One bounded repeat, as #1299 does for Read,
            // and only while More is still the hittable target the first tap aimed at.
            if !closeVisible && !close.exists && toggle.isHittable {
                print("T03 More first tap left no sheet; one repeat tap (#1316/#1032):\n\(app.debugDescription)")
                toggle.tap()
                closeVisible = close.waitForExistence(timeout: 30)
            }
            if !closeVisible {
                print("T03 More hierarchy after toggle tap:\n\(app.debugDescription)")
            }
            XCTAssertTrue(closeVisible, "the More sheet is presented")
            XCTAssertTrue(link.waitForExistence(timeout: 30), "\(linkName) is shown in More")
            // Explore's eight sections come before App in More, so on a short phone such as the SE
            // Backup & settings starts below the sheet's fold and the sheet scrolls to it. The drag
            // starts from a fixed screen point: Close scrolls with the sheet, so a start measured from
            // it again after the first drag left the sheet, and at the largest text size on the newest
            // iPhone Backup & settings stayed below the fold (iOS run 49086318758). Measured in Edge at
            // 440x956 and at the SE's 375x667 at that text size, it starts 331 and 759 points below the
            // sheet's fold, so eight 240-point drags cover both with room to spare.
            let closeFrame = close.frame
            let start = app.coordinate(withNormalizedOffset: .zero)
                .withOffset(CGVector(dx: closeFrame.midX, dy: closeFrame.midY + 300))
            var drags = 0
            while !link.isHittable && drags < 8 {
                start.press(forDuration: 0.05, thenDragTo: start.withOffset(CGVector(dx: 0, dy: -240)))
                drags += 1
            }
        }
    }

    private func passiveState(of app: XCUIApplication) throws -> [String: Any] {
        let monitor = app.descendants(matching: .any).matching(
            NSPredicate(format: "label BEGINSWITH %@", "recap-passive-probe ")).firstMatch
        XCTAssertTrue(monitor.waitForExistence(timeout: 30), "the passive-text DOM evidence is available")
        return try XCTUnwrap(layoutMetrics(from: monitor.label, prefix: "recap-passive-probe "))
    }

    private func passiveRevealFrame(webFrame: CGRect, proof: [String: Any]) -> CGRect? {
        guard !webFrame.isEmpty, !webFrame.isInfinite,
              let viewport = (proof["viewportWidth"] as? NSNumber)?.doubleValue,
              viewport.isFinite, viewport > 0,
              let navigation = proof["navigationState"] as? [String: Any],
              let display = navigation["display"] as? String,
              let position = navigation["position"] as? String else { return nil }
        if display == "none" || position != "fixed" { return webFrame }
        guard let rect = navigation["rect"] as? [String: Any],
              let height = (rect["height"] as? NSNumber)?.doubleValue,
              height.isFinite, height > 0 else { return nil }
        let reservedHeight = height * webFrame.width / viewport
        guard reservedHeight.isFinite, reservedHeight < webFrame.height else { return nil }
        // SE run 42333629714 exposed More at 615 but the complete bar at 610.
        // Reserve its full height even while translated, since scrolling can reveal it.
        return CGRect(x: webFrame.minX, y: webFrame.minY, width: webFrame.width,
                      height: webFrame.height - reservedHeight)
    }

    private func revealPassiveAuditTarget(_ element: XCUIElement, in app: XCUIApplication) throws {
        // SE run 42410821243 alternated a 249-point message past a 522-point area until it sat at
        // y -29 (#1167). Each reversal halves the next drag, so the text settles into the slack.
        var gain: CGFloat = 1
        var previousSign: CGFloat = 0
        for attempt in 0...8 {
            settledFrame(of: element)
            let state = try freshPassiveState(of: app)
            let proof = try XCTUnwrap(state["guard"] as? [String: Any])
            let webFrame = app.webViews.firstMatch.frame
            let usableFrame = try XCTUnwrap(passiveRevealFrame(webFrame: webFrame, proof: proof),
                "the complete bottom bar has measured positioning geometry")
            let targetFrame = element.frame
            let clear = element.isHittable && usableFrame.contains(targetFrame)
            try record("t03-passive-reveal", [
                "attempt": attempt, "label": element.label,
                "nativeFrame": NSCoder.string(for: targetFrame),
                "usableFrame": NSCoder.string(for: usableFrame),
                "navigationState": proof["navigationState"] ?? NSNull(),
                "clear": clear,
            ], summary: ["attempt": attempt, "nativeFrame": NSCoder.string(for: targetFrame),
                         "usableFrame": NSCoder.string(for: usableFrame), "clear": clear])
            if clear { return }
            guard attempt < 8 else {
                XCTFail("the passive text must clear the complete bottom bar before its no-op proof")
                throw NSError(domain: "RecapPageUITests", code: 1,
                              userInfo: [NSLocalizedDescriptionKey: "Passive text reveal did not converge"])
            }
            let displacement = targetFrame.midY - usableFrame.midY
            let sign: CGFloat = displacement > 0 ? 1 : -1
            if previousSign != 0 && sign != previousSign { gain /= 2 }
            previousSign = sign
            let travel = max(min(abs(displacement), usableFrame.height / 2) * gain,
                             min(abs(displacement), 24))
            let startY = usableFrame.midY + (displacement > 0 ? travel / 2 : -travel / 2)
            let endY = usableFrame.midY + (displacement > 0 ? -travel / 2 : travel / 2)
            let origin = app.coordinate(withNormalizedOffset: .zero)
            let start = origin.withOffset(CGVector(dx: usableFrame.midX, dy: startY))
            let end = origin.withOffset(CGVector(dx: usableFrame.midX, dy: endY))
            // The SE's default drag jumped a near-visible text frame from y 294 to -25.
            if abs(displacement) <= usableFrame.height / 2 {
                start.press(forDuration: 0.1, thenDragTo: end,
                            withVelocity: .slow, thenHoldForDuration: 0.2)
            } else {
                start.press(forDuration: 0.1, thenDragTo: end)
            }
        }
    }

    func testPassiveRevealFrameReservesTheCompleteMeasuredBar() throws {
        let webFrame = CGRect(x: 0, y: 20, width: 375, height: 647)
        func proof(height: Double, transform: String = "matrix(1, 0, 0, 1, 0, 0)") -> [String: Any] {
            ["viewportWidth": 375, "navigationState": [
                "display": "grid", "position": "fixed", "transform": transform,
                "rect": ["height": height],
            ]]
        }
        let visible = try XCTUnwrap(passiveRevealFrame(webFrame: webFrame, proof: proof(height: 57)))
        XCTAssertEqual(visible.maxY, 610)
        XCTAssertFalse(visible.contains(CGRect(x: 199, y: 599, width: 160, height: 15)),
                       "the rejected SE text cannot be accepted above the native More child")
        let translated = try XCTUnwrap(passiveRevealFrame(webFrame: webFrame,
            proof: proof(height: 57, transform: "matrix(1, 0, 0, 1, 0, 57)")))
        XCTAssertEqual(translated, visible, "revealing the bar cannot reduce the reserved space")
        let twoRows = try XCTUnwrap(passiveRevealFrame(webFrame: webFrame, proof: proof(height: 114)))
        XCTAssertEqual(twoRows.maxY, 553)
        for height in [0, -1, Double.infinity, 647] {
            XCTAssertNil(passiveRevealFrame(webFrame: webFrame, proof: proof(height: height)))
        }
        XCTAssertNil(passiveRevealFrame(webFrame: webFrame, proof: [:]))
        XCTAssertEqual(passiveRevealFrame(webFrame: webFrame, proof: [
            "viewportWidth": 375, "navigationState": ["display": "grid", "position": "static"],
        ]), webFrame, "desktop rail headers do not occupy the viewport bottom")
    }

    private func verifyPassiveAuditTexts(in app: XCUIApplication, homeVisible: Bool) throws -> [XCUIElement] {
        let state = try passiveState(of: app)
        let cases = try XCTUnwrap(state["cases"] as? [[String: Any]])
        let guardProof = try XCTUnwrap(state["guard"] as? [String: Any])
        XCTAssertEqual(guardProof["valid"] as? Bool, true, "the exact reviewed global-handler inventory")
        for item in cases {
            XCTAssertNil(item["error"], "the exact reviewed DOM node remains present: \(item)")
        }
        var accepted: [XCUIElement] = []
        let homeCountKeys = ["home-read-count", "home-count-total", "home-count-word"]
        var mergedHomeCount = false
        if homeVisible && runsOnIOS27OrLater {
            mergedHomeCount = try verifyMergedHomeCount(cases.filter {
                homeCountKeys.contains($0["key"] as? String ?? "") && $0["visible"] as? Bool == true
            }, in: app)
        }
        for item in cases where item["visible"] as? Bool == true {
            let key = try XCTUnwrap(item["key"] as? String)
            if mergedHomeCount && homeCountKeys.contains(key) { continue }
            XCTAssertTrue([
                "sidebar-reading", "sidebar-app", "home-read-count", "home-count-total",
                "home-count-word", "home-next-caption", "home-lists-summary",
                "library-lists-summary", "library-ratings-caption", "current-breadcrumb",
            ].contains(key), "only enumerated reviewed cases are tested")
            XCTAssertEqual(item["safe"] as? Bool, true, "the exact DOM node and ancestry remain passive: \(item)")
            let containerLabel = try XCTUnwrap(item["containerLabel"] as? String)
            let domLabel = try XCTUnwrap(item["label"] as? String)
            // The rail's group headings are sentence case since the owner-approved polish dropped
            // their uppercase transform, so WebKit exposes them exactly as the DOM writes them.
            let label = domLabel
            let container = app.webViews.firstMatch.otherElements.matching(
                NSPredicate(format: "label == %@ OR label == %@ OR label == %@",
                            containerLabel, "\(containerLabel), navigation", "\(containerLabel), region"))
                .containing(.staticText, identifier: label).firstMatch
            XCTAssertTrue(container.waitForExistence(timeout: 30), "the named AX container exists for \(key)")
            let element = container.staticTexts.matching(NSPredicate(format: "label == %@", label)).firstMatch
            XCTAssertTrue(element.waitForExistence(timeout: 30), "the exact passive StaticText exists in its container")
            XCTAssertEqual(element.elementType, .staticText)
            try revealPassiveAuditTarget(element, in: app)
            XCTAssertTrue(container.frame.contains(element.frame), "the exact text stays within its named AX container")
            let proved = try acceptPassiveFinding(element, in: app, routeState: state)
            XCTAssertTrue(proved, "the reviewed positive requires the same exact native no-op proof: \(key)")
            try record("t03-passive-\(key)", [
                "dom": item, "nativeLabel": element.label,
                "nativeFrame": NSCoder.string(for: element.frame), "proved": proved,
            ], summary: ["key": key, "label": element.label, "proved": proved])
            accepted.append(element)
        }
        if homeVisible {
            XCTAssertTrue(cases.contains { $0["key"] as? String == "home-read-count" && $0["visible"] as? Bool == true },
                          "the deterministic Home count fixture exercises the accepted count case")
        }
        return accepted
    }

    // iOS 26 exposed Home's count as three texts, "0", "of 0 comics" and "read"; iOS 27.2 exposes the
    // one phrase "0 of 0 comics read" (run 47370971744, iPhone and iPad). The phrase is held to the
    // same container and to a tap that changes nothing. It is not added to the accepted texts, so an
    // audit finding on it still fails the audit. Returns false when the three separate texts are
    // shown instead, so the caller checks them as before.
    private func verifyMergedHomeCount(_ pieces: [[String: Any]], in app: XCUIApplication) throws -> Bool {
        XCTAssertEqual(pieces.count, 3, "the three Home count pieces are visible in the DOM")
        let labels = pieces.compactMap { $0["label"] as? String }
        guard pieces.count == 3, labels.count == 3,
              let containerLabel = pieces[0]["containerLabel"] as? String else { return false }
        for piece in pieces {
            XCTAssertEqual(piece["safe"] as? Bool, true, "the exact DOM node and ancestry remain passive: \(piece)")
        }
        let phrase = labels.joined(separator: " ")
        let container = app.webViews.firstMatch.otherElements.matching(
            NSPredicate(format: "label == %@ OR label == %@ OR label == %@",
                        containerLabel, "\(containerLabel), navigation", "\(containerLabel), region"))
            .containing(.staticText, identifier: phrase).firstMatch
        guard container.waitForExistence(timeout: 30) else { return false }
        let element = container.staticTexts.matching(NSPredicate(format: "label == %@", phrase)).firstMatch
        XCTAssertTrue(element.waitForExistence(timeout: 30), "the Home count is one passive StaticText")
        XCTAssertEqual(element.elementType, .staticText)
        try revealPassiveAuditTarget(element, in: app)
        XCTAssertTrue(container.frame.contains(element.frame), "the Home count stays within its named AX container")
        let before = try freshPassiveState(of: app)
        element.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
        let after = try freshPassiveState(of: app)
        XCTAssertEqual(after["view"] as? String, before["view"] as? String, "tapping the Home count stays on its view")
        XCTAssertEqual(after["href"] as? String, before["href"] as? String, "tapping the Home count changes no route")
        try record("t03-passive-home-count-phrase", [
            "label": element.label, "nativeFrame": NSCoder.string(for: element.frame),
            "pieces": labels, "route": [before["href"] ?? NSNull(), after["href"] ?? NSNull()],
        ])
        return true
    }

    private func freshPassiveState(of app: XCUIApplication) throws -> [String: Any] {
        let tick = try XCTUnwrap(passiveState(of: app)["tick"] as? Int)
        let monitor = app.descendants(matching: .any).matching(
            NSPredicate(format: "label BEGINSWITH %@", "recap-passive-probe ")).firstMatch
        let changed = XCTNSPredicateExpectation(predicate: NSPredicate { object, _ in
            guard let element = object as? XCUIElement,
                  let state = layoutMetrics(from: element.label, prefix: "recap-passive-probe "),
                  let next = state["tick"] as? Int else { return false }
            return next > tick
        }, object: monitor)
        XCTAssertEqual(XCTWaiter.wait(for: [changed], timeout: 30), .completed, "a fresh passive-guard sample")
        return try passiveState(of: app)
    }

    private func ariaControlsAbsentFromNativeTree(_ candidate: [String: Any], in app: XCUIApplication) -> Bool {
        guard let controls = candidate["ariaControls"] as? [[String: Any]] else { return false }
        for control in controls {
            guard let identifier = control["id"] as? String, !identifier.isEmpty,
                  let name = control["name"] as? String, !name.isEmpty else { return false }
            if app.webViews.firstMatch.descendants(matching: .any).matching(
                NSPredicate(format: "identifier == %@ OR label == %@", identifier, name)).firstMatch.exists {
                return false
            }
        }
        return true
    }

    private func domOwnerContainsNativeFrame(_ nativeFrame: CGRect, ownerFrame: CGRect,
                                            allowance: CGFloat) -> Bool {
        return ownerFrame.insetBy(dx: -allowance, dy: -allowance).contains(nativeFrame)
    }

    private func isBottomNavigationOcclusion(
        nativeCrop: CGRect, navigationFrame: CGRect, ownerFrame: CGRect,
        findingIsNavigation: Bool, samples: [[String: Any]]
    ) -> Bool {
        guard !findingIsNavigation, !nativeCrop.isEmpty, !nativeCrop.isInfinite,
              !navigationFrame.isEmpty, !navigationFrame.isInfinite,
              !ownerFrame.isEmpty, !ownerFrame.isInfinite,
              navigationFrame.contains(nativeCrop), ownerFrame.contains(nativeCrop),
              !samples.isEmpty else { return false }
        return samples.allSatisfy { sample in
            sample["inNavigation"] as? Bool == true
                && sample["ownerContains"] as? Bool == false
                && (sample["hit"] as? String)?.isEmpty == false
        }
    }

    private enum OcclusionMutant { case none, ignoresPassivity, ignoresReachability, ignoresNavigation }

    private static let nativeControlTypes: [XCUIElement.ElementType] = [
        .button, .link, .checkBox, .switch, .toggle, .radioButton, .radioGroup, .textField,
        .secureTextField, .searchField, .textView, .slider, .stepper, .picker, .pickerWheel,
        .datePicker, .segmentedControl, .menu, .menuItem, .menuButton, .menuBar, .menuBarItem,
        .popUpButton, .comboBox, .tab, .tabGroup, .incrementArrow, .decrementArrow, .colorWell,
        .disclosureTriangle, .keyboard, .key,
    ]

    private func nativeControlOwnsText(label: String, frame: CGRect, in app: XCUIApplication) -> Bool {
        let controls = app.webViews.firstMatch.descendants(matching: .any).matching(
            NSPredicate(format: "elementType IN %@", Self.nativeControlTypes.map { $0.rawValue }))
        for query in [controls.matching(NSPredicate(format: "label == %@", label)),
                      controls.containing(NSPredicate(format: "label == %@", label))] {
            if query.allElementsBoundByIndex.contains(where: { $0.exists && $0.frame.contains(frame) }) {
                return true
            }
        }
        return false
    }

    private func classifyBottomNavigationOcclusion(
        _ element: XCUIElement, in app: XCUIApplication, routeState: [String: Any],
        mutant: OcclusionMutant = .none
    ) throws -> Bool {
        func decline(_ reason: String) -> Bool {
            print("T03 occlusion classification declined \(element.label): \(reason)")
            return false
        }
        guard element.exists, element.elementType == .staticText else { return decline("not static text") }
        let label = element.label
        let nativeCrop = element.frame
        if nativeControlOwnsText(label: label, frame: nativeCrop, in: app) { return decline("native control") }
        let settled = try freshPassiveState(of: app)
        let before = try freshPassiveState(of: app)
        guard before["view"] as? String == routeState["view"] as? String,
              before["href"] as? String == routeState["href"] as? String,
              settled["view"] as? String == before["view"] as? String,
              settled["href"] as? String == before["href"] as? String,
              let proof = before["guard"] as? [String: Any], proof["valid"] as? Bool == true,
              let settledProof = settled["guard"] as? [String: Any], settledProof["valid"] as? Bool == true,
              let dom = proof["dom"] as? String, !dom.isEmpty, settledProof["dom"] as? String == dom,
              let evidence = proof["navigationOcclusions"] as? [String: Any],
              let settledEvidence = settledProof["navigationOcclusions"] as? [String: Any],
              NSDictionary(dictionary: evidence).isEqual(NSDictionary(dictionary: settledEvidence)),
              let viewport = (proof["viewportWidth"] as? NSNumber)?.doubleValue, viewport > 0,
              let navigationRect = evidence["rect"] as? [String: Any],
              let owners = evidence["owners"] as? [[String: Any]] else { return decline("route or proof") }
        let webFrame = app.webViews.firstMatch.frame
        let scale = webFrame.width / viewport
        func nativeRect(_ value: [String: Any]) -> CGRect? {
            guard let x = (value["x"] as? NSNumber)?.doubleValue,
                  let y = (value["y"] as? NSNumber)?.doubleValue,
                  let width = (value["width"] as? NSNumber)?.doubleValue,
                  let height = (value["height"] as? NSNumber)?.doubleValue,
                  [x, y, width, height].allSatisfy({ $0.isFinite }), width > 0, height > 0 else { return nil }
            return CGRect(x: webFrame.minX + x * scale, y: webFrame.minY + y * scale,
                          width: width * scale, height: height * scale)
        }
        guard webFrame.contains(nativeCrop), let navigationFrame = nativeRect(navigationRect) else {
            return decline("crop outside web view or no navigation frame")
        }
        var navigationFindings: [String: Bool] = [:]
        let matches = owners.filter { owner in
            guard owner["label"] as? String == label, let key = owner["key"] as? String,
                  let rect = owner["rect"] as? [String: Any], let ownerFrame = nativeRect(rect),
                  let navigationTexts = owner["navigationTexts"] as? [[String: Any]],
                  let samples = owner["samples"] as? [[String: Any]] else { return false }
            let navigationFrames = navigationTexts.compactMap(nativeRect)
            guard navigationFrames.count == navigationTexts.count else { return false }
            let findingIsNavigation = navigationFrames.contains { $0.intersects(nativeCrop) }
            navigationFindings[key] = findingIsNavigation
            print("T03 occlusion candidate \(key): crop \(NSCoder.string(for: nativeCrop)) owner \(NSCoder.string(for: ownerFrame)) navigation \(NSCoder.string(for: navigationFrame)) findingIsNavigation \(findingIsNavigation)")
            return isBottomNavigationOcclusion(nativeCrop: nativeCrop, navigationFrame: navigationFrame,
                ownerFrame: ownerFrame, findingIsNavigation: mutant == .ignoresNavigation ? false : findingIsNavigation,
                samples: samples)
        }
        guard matches.count == 1, let owner = matches.first, element.frame == nativeCrop,
              app.webViews.firstMatch.frame == webFrame else { return decline("\(matches.count) matching owners") }
        let passive = owner["passive"] as? Bool == true
        let reachability = owner["reachability"] as? [String: Any] ?? [:]
        let reachable = reachability["reachable"] as? Bool == true
        let ariaAbsent = ariaControlsAbsentFromNativeTree(owner, in: app)
        guard passive || mutant == .ignoresPassivity, reachable || mutant == .ignoresReachability,
              ariaAbsent else {
            try record("t03-bottom-navigation-occlusion-rejected", [
                "label": label, "nativeCrop": NSCoder.string(for: nativeCrop),
                "navigationFrame": NSCoder.string(for: navigationFrame), "owner": owner,
            ], summary: ["label": label, "passive": passive, "reachable": reachable,
                         "ariaControlsAbsent": ariaAbsent, "reachability": reachability])
            return false
        }
        let after = try freshPassiveState(of: app)
        let afterEvidence = (after["guard"] as? [String: Any])?["navigationOcclusions"] as? [String: Any]
        guard after["view"] as? String == before["view"] as? String,
              after["href"] as? String == before["href"] as? String,
              (after["guard"] as? [String: Any])?["dom"] as? String == dom,
              (afterEvidence?["scrollX"] as? NSNumber)?.doubleValue == (evidence["scrollX"] as? NSNumber)?.doubleValue,
              (afterEvidence?["scrollY"] as? NSNumber)?.doubleValue == (evidence["scrollY"] as? NSNumber)?.doubleValue,
              evidence["scrollY"] != nil else {
            try record("t03-bottom-navigation-occlusion-changed", ["before": before, "after": after])
            return false
        }
        try record("t03-bottom-navigation-occlusion", [
            "label": label, "nativeCrop": NSCoder.string(for: nativeCrop),
            "navigationFrame": NSCoder.string(for: navigationFrame),
            "webFrame": NSCoder.string(for: webFrame), "evidence": evidence, "owner": owner,
            "findingIsNavigation": navigationFindings[owner["key"] as? String ?? ""] ?? NSNull(),
            "mutant": "\(mutant)",
        ], summary: ["label": label, "nativeCrop": NSCoder.string(for: nativeCrop),
                     "navigationFrame": NSCoder.string(for: navigationFrame),
                     "samples": owner["samples"] ?? [], "passive": passive, "reachability": reachability,
                     "mutant": "\(mutant)"])
        return true
    }

    private func acceptPassiveFinding(
        _ element: XCUIElement, in app: XCUIApplication, routeState: [String: Any],
        checksDOMUnchanged: Bool = true
    ) throws -> Bool {
        lastTapWindow = nil
        guard element.exists, element.elementType == .staticText else { return false }
        let nativeLabel = element.label
        if nativeControlOwnsText(label: nativeLabel, frame: element.frame, in: app) {
            print("T03 passive guard rejected a native control's StaticText child: \(element.debugDescription)")
            return false
        }
        let settled = try freshPassiveState(of: app)
        let before = try freshPassiveState(of: app)
        guard before["view"] as? String == routeState["view"] as? String,
              before["href"] as? String == routeState["href"] as? String,
              let proof = before["guard"] as? [String: Any], proof["valid"] as? Bool == true,
              let settledProof = settled["guard"] as? [String: Any],
              settledProof["valid"] as? Bool == true,
              settled["href"] as? String == before["href"] as? String,
              settled["view"] as? String == before["view"] as? String,
              settledProof["dom"] as? String == proof["dom"] as? String,
              let candidates = proof["candidates"] as? [[String: Any]],
              let viewport = (proof["viewportWidth"] as? NSNumber)?.doubleValue, viewport > 0 else {
            print("T03 passive guard rejected route or global inventory: \(before)")
            return false
        }
        let webFrame = app.webViews.firstMatch.frame
        let scale = webFrame.width / viewport
        let nativeFrame = element.frame
        let matches = candidates.compactMap { candidate -> (candidate: [String: Any], point: CGPoint)? in
            guard candidate["label"] as? String == nativeLabel,
                  let container = candidate["container"] as? String,
                  container == before["view"] as? String || container == "sidebar-nav",
                  let hitPoints = candidate["hitPoints"] as? [[String: Any]],
                  let rect = candidate["rect"] as? [String: Any],
                  let x = (rect["x"] as? NSNumber)?.doubleValue,
                  let y = (rect["y"] as? NSNumber)?.doubleValue,
                  let width = (rect["width"] as? NSNumber)?.doubleValue,
                  let height = (rect["height"] as? NSNumber)?.doubleValue else { return nil }
            let domFrame = CGRect(x: webFrame.minX + x * scale, y: webFrame.minY + y * scale,
                                  width: width * scale, height: height * scale)
            let points = hitPoints.compactMap { value -> CGPoint? in
                guard let x = (value["x"] as? NSNumber)?.doubleValue,
                      let y = (value["y"] as? NSNumber)?.doubleValue else { return nil }
                let point = CGPoint(x: webFrame.minX + x * scale, y: webFrame.minY + y * scale)
                return nativeFrame.contains(point) && webFrame.contains(point) ? point : nil
            }
            guard width > 0 && height > 0 && nativeFrame.width > 0 && nativeFrame.height > 0,
                  webFrame.contains(nativeFrame),
                  domOwnerContainsNativeFrame(nativeFrame, ownerFrame: domFrame, allowance: 2),
                  let point = points.first else { return nil }
            return (candidate, point)
        }
        guard matches.count == 1, let match = matches.first else {
            print("T03 passive guard rejected unmatched or ambiguous label/container/frame: \(element.debugDescription)")
            try record("t03-passive-guard-unmatched", [
                "label": nativeLabel, "nativeFrame": NSCoder.string(for: nativeFrame),
                "webFrame": NSCoder.string(for: webFrame),
                "matchingCandidates": candidates.filter { $0["label"] as? String == nativeLabel },
                "diagnostics": proof["diagnostics"] ?? [],
            ])
            return false
        }
        let candidate = match.candidate
        let point = match.point
        guard ariaControlsAbsentFromNativeTree(candidate, in: app) else {
            print("T03 passive guard rejected an associated control exposed in the native tree")
            return false
        }
        let settledMatches = (settledProof["candidates"] as? [[String: Any]] ?? [])
            .filter { $0["key"] as? String == candidate["key"] as? String }
        guard settledMatches.count == 1,
              NSDictionary(dictionary: settledMatches[0]).isEqual(NSDictionary(dictionary: candidate)),
              element.frame == nativeFrame, app.webViews.firstMatch.frame == webFrame,
              let key = candidate["key"] as? String else {
            print("T03 passive guard rejected changed candidate geometry: \(element.debugDescription)")
            return false
        }
        let tapStart = Date().timeIntervalSince1970 * 1000
        app.coordinate(withNormalizedOffset: .zero)
            .withOffset(CGVector(dx: point.x, dy: point.y)).tap()
        let tapEnd = Date().timeIntervalSince1970 * 1000
        let after = try freshPassiveState(of: app)
        let window = tapWindow(before: before, after: after, tapStart: tapStart, tapEnd: tapEnd)
        lastTapWindow = window
        let afterMatches = ((after["guard"] as? [String: Any])?["candidates"] as? [[String: Any]] ?? [])
            .filter { $0["key"] as? String == key }
        guard after["view"] as? String == before["view"] as? String,
              after["href"] as? String == before["href"] as? String,
              let afterProof = after["guard"] as? [String: Any],
              afterProof["valid"] as? Bool == true,
              let dom = proof["dom"] as? String, !dom.isEmpty,
              afterProof["dom"] as? String == dom || !checksDOMUnchanged,
              afterProof["focus"] as? String == proof["focus"] as? String,
              afterMatches.count == 1,
              ariaControlsAbsentFromNativeTree(candidate, in: app),
              NSDictionary(dictionary: afterMatches[0]).isEqual(NSDictionary(dictionary: candidate)) else {
            try record("t03-passive-guard-rejected-tap", [
                "candidate": candidate, "nativeLabel": nativeLabel,
                "nativeFrame": NSCoder.string(for: nativeFrame),
                "nativeTapPoint": NSCoder.string(for: point),
                "beforeDOM": proof["dom"] ?? NSNull(),
                "afterDOM": (after["guard"] as? [String: Any])?["dom"] ?? NSNull(),
                "beforeFocus": proof["focus"] ?? NSNull(),
                "afterFocus": (after["guard"] as? [String: Any])?["focus"] ?? NSNull(),
                "beforeRoute": before["href"] ?? NSNull(), "afterRoute": after["href"] ?? NSNull(),
                "afterCandidates": afterMatches,
                "afterValid": (after["guard"] as? [String: Any])?["valid"] ?? NSNull(),
                "tapWindow": window,
                "documentHasFocus": [before["documentHasFocus"] ?? NSNull(), after["documentHasFocus"] ?? NSNull()],
                "navigationState": [proof["navigationState"] ?? NSNull(),
                                    (after["guard"] as? [String: Any])?["navigationState"] ?? NSNull()],
            ], summary: [
                "key": key, "label": nativeLabel, "nativeFrame": NSCoder.string(for: nativeFrame),
                "domChanged": (after["guard"] as? [String: Any])?["dom"] as? String != proof["dom"] as? String,
                "focus": [proof["focus"] ?? NSNull(), (after["guard"] as? [String: Any])?["focus"] ?? NSNull()],
                "route": [before["href"] ?? NSNull(), after["href"] ?? NSNull()],
                "tapMutations": window["count"] ?? 0, "complete": window["complete"] ?? false,
                "sameValueRewrites": window["sameValueRewrites"] ?? 0,
                "documentHasFocus": [before["documentHasFocus"] ?? NSNull(), after["documentHasFocus"] ?? NSNull()],
                "navigationClass": [(proof["navigationState"] as? [String: Any])?["className"] ?? NSNull(),
                                    ((after["guard"] as? [String: Any])?["navigationState"] as? [String: Any])?["className"] ?? NSNull()],
                "diff": Array((window["diff"] as? [[String: Any]] ?? []).prefix(8)),
            ])
            return false
        }
        try record("t03-passive-guard", [
            "candidate": candidate, "nativeLabel": nativeLabel,
            "nativeFrame": NSCoder.string(for: nativeFrame), "before": before, "after": after,
            "nativeTapPoint": NSCoder.string(for: point), "tapWindow": window,
        ], summary: ["label": nativeLabel, "nativeFrame": NSCoder.string(for: nativeFrame),
                     "nativeTapPoint": NSCoder.string(for: point), "proved": true,
                     "tapMutations": window["count"] ?? 0, "complete": window["complete"] ?? false,
                     "sameValueRewrites": window["sameValueRewrites"] ?? 0,
                     "diff": Array((window["diff"] as? [[String: Any]] ?? []).prefix(8))])
        return true
    }

    /// Diagnostics only: the mutations sampled between the last pre-tap and first post-tap guard
    /// samples, timed relative to the native tap, plus a per-node before/after diff.
    private var lastTapWindow: [String: Any]?

    private func tapWindow(
        before: [String: Any], after: [String: Any], tapStart: Double, tapEnd: Double
    ) -> [String: Any] {
        let beforeLog = (before["guard"] as? [String: Any])?["mutations"] as? [String: Any] ?? [:]
        let afterLog = (after["guard"] as? [String: Any])?["mutations"] as? [String: Any] ?? [:]
        let beforeSeq = (beforeLog["seq"] as? NSNumber)?.intValue ?? -1
        let afterSeq = (afterLog["seq"] as? NSNumber)?.intValue ?? -1
        let entries: [[String: Any]] = (afterLog["entries"] as? [[String: Any]] ?? []).compactMap { entry in
            guard let seq = (entry["seq"] as? NSNumber)?.intValue, seq > beforeSeq else { return nil }
            var timed = entry
            if let at = (entry["at"] as? NSNumber)?.doubleValue { timed["relativeMs"] = Int((at - tapStart).rounded()) }
            return timed
        }
        var order: [String] = []
        var nodes: [String: [String: Any]] = [:]
        for entry in entries {
            let type = entry["type"] as? String ?? ""
            let target = entry["target"] as? String ?? ""
            let id = "\(type)|\(target)|\(entry["attribute"] as? String ?? "")"
            if var node = nodes[id] {
                node["now"] = entry["now"] ?? NSNull()
                node["records"] = ((node["records"] as? Int) ?? 1) + 1
                node["lastMs"] = entry["relativeMs"] ?? NSNull()
                if type == "childList" {
                    node["added"] = ((node["added"] as? Int) ?? 0) + ((entry["addedCount"] as? NSNumber)?.intValue ?? 0)
                    node["removed"] = ((node["removed"] as? Int) ?? 0) + ((entry["removedCount"] as? NSNumber)?.intValue ?? 0)
                }
                nodes[id] = node
            } else {
                order.append(id)
                var node: [String: Any] = ["type": type, "target": target, "records": 1,
                                           "firstMs": entry["relativeMs"] ?? NSNull(),
                                           "lastMs": entry["relativeMs"] ?? NSNull()]
                if let attribute = entry["attribute"] { node["attribute"] = attribute }
                if type == "childList" {
                    node["added"] = (entry["addedCount"] as? NSNumber)?.intValue ?? 0
                    node["removed"] = (entry["removedCount"] as? NSNumber)?.intValue ?? 0
                    node["sample"] = ["added": entry["added"] ?? [String](), "removed": entry["removed"] ?? [String]()]
                } else {
                    node["old"] = entry["old"] ?? NSNull()
                    node["now"] = entry["now"] ?? NSNull()
                }
                nodes[id] = node
            }
        }
        let beforeSame = beforeLog["sameValue"] as? [String: Any] ?? [:]
        let afterSame = afterLog["sameValue"] as? [String: Any] ?? [:]
        let beforeTargets = beforeSame["targets"] as? [String: NSNumber] ?? [:]
        let afterTargets = afterSame["targets"] as? [String: NSNumber] ?? [:]
        var sameDeltas: [(String, Int)] = []
        for (key, value) in afterTargets {
            let delta: Int = value.intValue - (beforeTargets[key]?.intValue ?? 0)
            if delta > 0 { sameDeltas.append((key, delta)) }
        }
        sameDeltas.sort { lhs, rhs in lhs.1 != rhs.1 ? lhs.1 > rhs.1 : lhs.0 < rhs.0 }
        var sameTargetList: [[String: Int]] = []
        for (key, delta) in sameDeltas.prefix(8) { sameTargetList.append([key: delta]) }
        let afterSameTotal: Int = (afterSame["total"] as? NSNumber)?.intValue ?? 0
        let beforeSameTotal: Int = (beforeSame["total"] as? NSNumber)?.intValue ?? 0
        let count: Int = max(0, afterSeq - beforeSeq)
        var window: [String: Any] = [:]
        window["beforeSeq"] = beforeSeq
        window["afterSeq"] = afterSeq
        window["count"] = count
        window["complete"] = beforeSeq >= 0 && entries.count == count
        window["sameValueRewrites"] = afterSameTotal - beforeSameTotal
        window["sameValueTargets"] = sameTargetList
        window["tapDurationMs"] = Int((tapEnd - tapStart).rounded())
        let beforeAt: Double? = (beforeLog["at"] as? NSNumber)?.doubleValue
        let afterAt: Double? = (afterLog["at"] as? NSNumber)?.doubleValue
        window["beforeSampleMs"] = beforeAt.map { Int(($0 - tapStart).rounded()) as Any } ?? NSNull()
        window["afterSampleMs"] = afterAt.map { Int(($0 - tapStart).rounded()) as Any } ?? NSNull()
        window["entries"] = entries
        window["diff"] = order.compactMap { nodes[$0] }
        return window
    }

    private func performAccessibilityAudit(of app: XCUIApplication, allowsPassiveGuard: Bool = false) throws {
        let previousFailurePolicy = continueAfterFailure
        continueAfterFailure = true
        defer { continueAfterFailure = previousFailurePolicy }
        let routeState: [String: Any]
        if allowsPassiveGuard {
            routeState = try freshPassiveState(of: app)
        } else {
            routeState = [:]
        }
        var unreviewedFindings = 0
        for attempt in 0...1 {
            var observedFindings = 0
            do {
                try app.performAccessibilityAudit { issue in
                    observedFindings += 1
                    print("T03 accessibility audit issue: \(issue.compactDescription)")
                    print("T03 accessibility audit details: \(issue.detailedDescription)")
                    print("T03 accessibility audit element: \(issue.element.debugDescription)")
                    if allowsPassiveGuard, issue.auditType == .hitRegion, let element = issue.element,
                       element.elementType == .staticText {
                        do {
                            if try self.classifyBottomNavigationOcclusion(element, in: app, routeState: routeState) {
                                print("T03 classified a bottom-navigation-obscured hitRegion finding")
                                return true
                            }
                            if let proved = try self.acceptPassiveFindingClearOfBottomBar(
                                element, in: app, routeState: routeState) {
                                if proved {
                                    print("T03 accepted proven passive-text hitRegion finding clear of the bottom bar: \(element.label)")
                                    return true
                                }
                            } else if try self.acceptPassiveFinding(element, in: app, routeState: routeState) {
                                print("T03 accepted proven passive-text hitRegion finding: \(element.label)")
                                return true
                            }
                        } catch {
                            XCTFail("Passive guard evidence failed: \(error)")
                        }
                    }
                    unreviewedFindings += 1
                    return false
                }
                break
            } catch {
                let failure = error as NSError
                guard failure.domain == "com.apple.xcode.xctest.accessibilityAudit", failure.code == -56 else {
                    throw error
                }
                let retry = attempt == 0 && observedFindings == 0 && allowsPassiveGuard
                try record("t03-accessibility-timeout", [
                    "domain": failure.domain, "code": failure.code, "attempt": attempt + 1,
                    "findings": observedFindings, "retry": retry,
                ])
                guard retry else { throw error }
                let expectedView = try XCTUnwrap(routeState["view"] as? String)
                let expectedHref = try XCTUnwrap(routeState["href"] as? String)
                let fragment = try XCTUnwrap(URL(string: expectedHref)?.fragment)
                let expectedRoute = String(try XCTUnwrap(fragment.split(separator: "/").first))
                try waitForActiveView(app, view: expectedView, route: expectedRoute)
                let retryState = try freshPassiveState(of: app)
                guard retryState["href"] as? String == expectedHref,
                      retryState["view"] as? String == expectedView else {
                    throw error
                }
                try record("t03-accessibility-retry", ["attempt": attempt + 2, "state": retryState],
                           summary: ["attempt": attempt + 2, "route": retryState["href"] ?? NSNull(),
                                     "view": retryState["view"] ?? NSNull(), "tick": retryState["tick"] ?? NSNull()])
            }
        }
        continueAfterFailure = previousFailurePolicy
        XCTAssertEqual(unreviewedFindings, 0, "every finding without a complete passive guard proof remains a failure")
    }

    // iOS WebKit sends a tap that lands on nothing interactive to an interactive element within its
    // tap search: 15 points on the SE, probing at most 15 points below the tap and rounding each
    // probe to a whole point (qualifyingNodeAtViewportLocation in FrameIOS.mm, WebKit 3335f461). On
    // the iOS 18 SE in run 52531797334 the guard tapped Search's "69 comics" at y 601.5, 8.5 points
    // above the bar's top at 610, and WebKit opened Home from the bar, so the proof tested the bar
    // rather than the text.
    private static let bottomBarTapReach: CGFloat = 16
    // The page keeps its bottom bar in view while scrolled 32 CSS pixels or less (onScroll in
    // src/js/main.js), so a lift within that leaves the bar and its class as the audit found them.
    private static let bottomBarStaysWithin = 32.0

    /// How far a passive proof's tap must rise to leave the fixed bottom bar's tap search, or nil
    /// when it is already clear or the text is not wholly above the bar. Text the bar covers stays
    /// with classifyBottomNavigationOcclusion.
    private func bottomBarTapShortfall(tapPoint: CGPoint, textFrame: CGRect, barTop: CGFloat) -> CGFloat? {
        guard tapPoint.y.isFinite, barTop.isFinite, !textFrame.isEmpty, !textFrame.isInfinite,
              textFrame.maxY <= barTop else { return nil }
        let shortfall = Self.bottomBarTapReach - (barTop - tapPoint.y)
        return shortfall > 0 ? shortfall : nil
    }

    /// The point acceptPassiveFinding would tap for this text in this sample, chosen the same way.
    /// The guard still chooses its own point when it runs.
    private func passiveGuardTapPoint(
        label: String, nativeFrame: CGRect, webFrame: CGRect, state: [String: Any]
    ) -> CGPoint? {
        guard let proof = state["guard"] as? [String: Any],
              let candidates = proof["candidates"] as? [[String: Any]],
              let viewport = (proof["viewportWidth"] as? NSNumber)?.doubleValue, viewport > 0,
              !nativeFrame.isEmpty, webFrame.contains(nativeFrame) else { return nil }
        let scale = webFrame.width / viewport
        var points: [CGPoint] = []
        for candidate in candidates {
            guard candidate["label"] as? String == label,
                  let container = candidate["container"] as? String,
                  container == state["view"] as? String || container == "sidebar-nav",
                  let hitPoints = candidate["hitPoints"] as? [[String: Any]],
                  let rect = candidate["rect"] as? [String: Any],
                  let x = (rect["x"] as? NSNumber)?.doubleValue,
                  let y = (rect["y"] as? NSNumber)?.doubleValue,
                  let width = (rect["width"] as? NSNumber)?.doubleValue,
                  let height = (rect["height"] as? NSNumber)?.doubleValue,
                  width > 0 && height > 0 else { continue }
            let domFrame = CGRect(x: webFrame.minX + x * scale, y: webFrame.minY + y * scale,
                                  width: width * scale, height: height * scale)
            guard domOwnerContainsNativeFrame(nativeFrame, ownerFrame: domFrame, allowance: 2) else { continue }
            let inside = hitPoints.compactMap { value -> CGPoint? in
                guard let x = (value["x"] as? NSNumber)?.doubleValue,
                      let y = (value["y"] as? NSNumber)?.doubleValue else { return nil }
                let point = CGPoint(x: webFrame.minX + x * scale, y: webFrame.minY + y * scale)
                return nativeFrame.contains(point) && webFrame.contains(point) ? point : nil
            }
            if let point = inside.first { points.append(point) }
        }
        return points.count == 1 ? points[0] : nil
    }

    /// Proves a passive-text finding whose guard tap would land within the fixed bottom bar's tap
    /// search from a scroll position clear of it, then returns the page to the top where the audit
    /// found the text. Returns nil for every other finding, which the caller proves where it stands.
    /// Only a page at its top is moved, because a pull past the top returns it there exactly and a
    /// drag does not: the two slow drags in the iOS 18 SE logs of runs 50821611996 and 52531797334
    /// scrolled 10 and 9.5 points less than their drag distance.
    private func acceptPassiveFindingClearOfBottomBar(
        _ element: XCUIElement, in app: XCUIApplication, routeState: [String: Any]
    ) throws -> Bool? {
        guard element.exists, element.elementType == .staticText else { return nil }
        let label = element.label
        let textFrame = element.frame
        let webFrame = app.webViews.firstMatch.frame
        let before = try freshPassiveState(of: app)
        guard before["view"] as? String == routeState["view"] as? String,
              before["href"] as? String == routeState["href"] as? String,
              let proof = before["guard"] as? [String: Any], proof["valid"] as? Bool == true,
              let dom = proof["dom"] as? String, !dom.isEmpty,
              (proof["scrollY"] as? NSNumber)?.doubleValue == 0,
              let navigation = proof["navigationOcclusions"] as? [String: Any],
              let navigationRect = navigation["rect"] as? [String: Any],
              let top = (navigationRect["top"] as? NSNumber)?.doubleValue, top.isFinite,
              let viewport = (proof["viewportWidth"] as? NSNumber)?.doubleValue, viewport > 0,
              webFrame.contains(textFrame),
              let point = passiveGuardTapPoint(label: label, nativeFrame: textFrame, webFrame: webFrame,
                                               state: before) else { return nil }
        let scale: CGFloat = webFrame.width / viewport
        let barTop: CGFloat = webFrame.minY + top * scale
        guard let shortfall = bottomBarTapShortfall(tapPoint: point, textFrame: textFrame, barTop: barTop) else {
            return nil
        }
        let scrollX = (proof["scrollX"] as? NSNumber)?.doubleValue
        let navigationClass = (proof["navigationState"] as? [String: Any])?["className"] as? String
        var attempts: [[String: Any]] = []
        var cleared = false
        var needed = shortfall
        var scrolled = 0.0
        for attempt in 1...3 {
            // About 10 points of each slow drag never reach the page, so 24 more than the shortfall
            // clears it, and the room cap keeps even a lossless drag where the page shows the bar.
            let room = CGFloat(Self.bottomBarStaysWithin - scrolled) * scale
            let travel = min(needed + 24, room)
            guard travel > 0 else { break }
            let start = app.coordinate(withNormalizedOffset: .zero)
                .withOffset(CGVector(dx: webFrame.midX, dy: webFrame.midY))
            start.press(forDuration: 0.1, thenDragTo: start.withOffset(CGVector(dx: 0, dy: -travel)),
                        withVelocity: .slow, thenHoldForDuration: 0.2)
            let frame = settledFrame(of: element)
            let lifted = try freshPassiveState(of: app)
            let liftedProof = lifted["guard"] as? [String: Any]
            scrolled = (liftedProof?["scrollY"] as? NSNumber)?.doubleValue ?? scrolled
            let liftedPoint = passiveGuardTapPoint(label: label, nativeFrame: frame,
                                                   webFrame: app.webViews.firstMatch.frame, state: lifted)
            let remaining = liftedPoint.map { Self.bottomBarTapReach - (barTop - $0.y) }
            let routeKept = lifted["view"] as? String == before["view"] as? String
                && lifted["href"] as? String == before["href"] as? String
            let liftedClass = (liftedProof?["navigationState"] as? [String: Any])?["className"] as? String
            let barKept = liftedClass == navigationClass
            cleared = routeKept && barKept && (remaining ?? 1) <= 0 && frame.maxY <= barTop && element.isHittable
            attempts.append([
                "attempt": attempt, "travel": Double(travel), "scrollY": liftedProof?["scrollY"] ?? NSNull(),
                "nativeFrame": NSCoder.string(for: frame),
                "tapPoint": liftedPoint.map { NSCoder.string(for: $0) as Any } ?? NSNull(),
                "barKept": barKept, "cleared": cleared,
            ])
            guard !cleared, routeKept, barKept, let more = remaining, more > 0 else { break }
            needed = more
        }
        var proved = false
        if cleared {
            proved = try acceptPassiveFinding(element, in: app, routeState: routeState)
        } else {
            print("T03 passive text did not clear the bottom bar's tap search: \(attempts)")
        }
        let raised = try freshPassiveState(of: app)
        let raisedY = ((raised["guard"] as? [String: Any])?["scrollY"] as? NSNumber)?.doubleValue ?? 0
        if raisedY != 0 {
            // Pulled past its top, the page springs back to exactly 0.
            let pull = app.coordinate(withNormalizedOffset: .zero)
                .withOffset(CGVector(dx: webFrame.midX, dy: webFrame.minY + webFrame.height * 0.3))
            pull.press(forDuration: 0.1,
                       thenDragTo: pull.withOffset(CGVector(dx: 0, dy: CGFloat(raisedY) * scale + 64)),
                       withVelocity: .slow, thenHoldForDuration: 0.2)
        }
        var after = try freshPassiveState(of: app)
        var polls = 0
        while polls < 6, ((after["guard"] as? [String: Any])?["scrollY"] as? NSNumber)?.doubleValue != 0 {
            after = try freshPassiveState(of: app)
            polls += 1
        }
        let restoredFrame = settledFrame(of: element)
        after = try freshPassiveState(of: app)
        let afterProof = after["guard"] as? [String: Any]
        let afterClass = (afterProof?["navigationState"] as? [String: Any])?["className"] as? String
        let afterY = (afterProof?["scrollY"] as? NSNumber)?.doubleValue
        let afterX = (afterProof?["scrollX"] as? NSNumber)?.doubleValue
        let afterDOM = afterProof?["dom"] as? String
        let routeRestored = after["view"] as? String == before["view"] as? String
            && after["href"] as? String == before["href"] as? String
        let atTop = afterY == 0 && afterX == scrollX
        let unchanged = afterDOM == dom && afterClass == navigationClass && restoredFrame == textFrame
        let restored = routeRestored && atTop && unchanged
        try record("t03-bottom-bar-reach", [
            "label": label, "nativeFrame": NSCoder.string(for: textFrame),
            "tapPoint": NSCoder.string(for: point), "barTop": Double(barTop),
            "shortfall": Double(shortfall), "reach": Double(Self.bottomBarTapReach),
            "attempts": attempts, "cleared": cleared, "proved": proved, "restored": restored,
            "restoredFrame": NSCoder.string(for: restoredFrame),
            "afterScrollY": afterProof?["scrollY"] ?? NSNull(),
            "afterClass": afterClass.map { $0 as Any } ?? NSNull(),
            "domUnchanged": afterDOM == dom,
        ])
        XCTAssertTrue(cleared, "the passive text's guard tap clears the bottom bar's tap search before its proof")
        if proved {
            XCTAssertTrue(restored, "the page returns to the top where the audit found the text, unchanged")
        }
        return cleared && proved && restored
    }

    func testBottomBarTapReachUsesTheMeasuredSEGeometry() throws {
        let count = CGRect(x: 29, y: 594, width: 59, height: 15)
        XCTAssertEqual(bottomBarTapShortfall(tapPoint: CGPoint(x: 58.4, y: 601.5), textFrame: count, barTop: 610),
                       7.5, "run 52531797334's SE count, tapped 8.5 points above the bar, rises 7.5")
        XCTAssertNil(bottomBarTapShortfall(tapPoint: CGPoint(x: 123.4, y: 570.5),
                                           textFrame: CGRect(x: 94, y: 563, width: 59, height: 15), barTop: 610),
                     "main's SE count, proved 39.5 points above the bar in run 50821611996, stays where it is")
        XCTAssertNil(bottomBarTapShortfall(tapPoint: CGPoint(x: 58.4, y: 594),
                                           textFrame: CGRect(x: 29, y: 586.5, width: 59, height: 15), barTop: 610),
                     "a tap 16 points above the bar is clear of a 15-point probe rounded to a whole point")
        XCTAssertEqual(bottomBarTapShortfall(tapPoint: CGPoint(x: 58.4, y: 594.5),
                                             textFrame: CGRect(x: 29, y: 587, width: 59, height: 15), barTop: 610),
                       0.5, "a tap 15.5 points above the bar can still round into it")
        XCTAssertNil(bottomBarTapShortfall(tapPoint: CGPoint(x: 195, y: 771),
                                           textFrame: CGRect(x: 29, y: 766, width: 332, height: 10), barTop: 753),
                     "the measured crop the bar covers stays with the occlusion classifier")
        XCTAssertNil(bottomBarTapShortfall(tapPoint: CGPoint(x: 58.4, y: 605),
                                           textFrame: CGRect(x: 29, y: 600, width: 59, height: 15), barTop: 610),
                     "text the bar partly covers is not lifted")
    }

    func testComicPageRetainsNativeHeadingAndActionsAtBothTextSizes() throws {
        for category in [UIContentSizeCategory.large, .accessibilityExtraExtraExtraLarge] {
            let app = launch(category: category, route: "comic", emptyHomeTest: true)
            let result = try probeResult(of: app)
            let screens = try XCTUnwrap(result["screens"] as? [[String: Any]])
            let screen = try XCTUnwrap(screens.first)
            XCTAssertEqual(screen["view"] as? String, "view-issue")
            let comic = try XCTUnwrap(screen["comic"] as? [String: Any])
            XCTAssertEqual(comic["cardDisplay"] as? String, "contents",
                           "the shared phone layout flattens the card without removing its accessible children")
            let title = try XCTUnwrap(comic["title"] as? String)
            XCTAssertEqual(title, "House of M (2005) #1")
            let heading = app.webViews.firstMatch.staticTexts.matching(NSPredicate(format: "label == %@", title)).firstMatch
            XCTAssertTrue(heading.waitForExistence(timeout: 30), "WebKit retains the named comic heading")
            let actionName = try XCTUnwrap(comic["actionName"] as? String)
            XCTAssertTrue(actionName.contains(title), "the launcher-owned action retains its comic context")
            let action = app.webViews.firstMatch.buttons.matching(NSPredicate(format: "label == %@", actionName)).firstMatch
            XCTAssertTrue(action.waitForExistence(timeout: 30), "WebKit retains the comic's reader action")
            XCTAssertTrue(action.isEnabled)
            let detailsName = try XCTUnwrap(comic["detailsName"] as? String)
            XCTAssertTrue(detailsName.contains(title))
            let details = app.webViews.firstMatch.links.matching(NSPredicate(format: "label == %@", detailsName)).firstMatch
            XCTAssertTrue(details.waitForExistence(timeout: 30), "WebKit retains the comic's details link")
            XCTAssertLessThanOrEqual(
                try XCTUnwrap(screen["documentWidth"] as? Double),
                try XCTUnwrap(screen["viewportWidth"] as? Double),
                "the merged comic layout has no horizontal overflow")
            try record("t03-comic-tree-\(category.rawValue)", [
                "screen": screen, "nativeHierarchy": app.debugDescription,
                "heading": heading.label, "action": action.label, "details": details.label,
            ])
            capture(app, named: "t03-comic-tree-\(category.rawValue)")

            let markReadName = "Mark read: \(title)"
            let markUnreadName = "Mark unread: \(title)"
            let unsavedMarkRead = app.webViews.firstMatch.buttons.matching(
                NSPredicate(format: "label == %@", markReadName)).firstMatch
            XCTAssertFalse(unsavedMarkRead.exists, "a bundled comic outside saved data has no saved progress action")

            app.terminate()
            app.launchEnvironment.removeValue(forKey: "RECAP_IOS_RESTORE_TEST_SEED")
            app.launchEnvironment["RECAP_IOS_SCREENSHOT_SEED"] = Self.savedComicSeed
            app.launch()
            _ = try probeResult(of: app)
            let markRead = app.webViews.firstMatch.buttons.matching(
                NSPredicate(format: "label == %@", markReadName)).firstMatch
            XCTAssertTrue(markRead.waitForExistence(timeout: 30), "the saved comic starts unread")
            XCTAssertTrue(markRead.isEnabled)
            revealNativeTarget(markRead, in: app, precise: true)
            markRead.tap()
            let markUnread = app.webViews.firstMatch.buttons.matching(
                NSPredicate(format: "label == %@", markUnreadName)).firstMatch
            XCTAssertTrue(markUnread.waitForExistence(timeout: 30), "marking the comic read updates its action")

            app.terminate()
            app.launchEnvironment.removeValue(forKey: "RECAP_IOS_SCREENSHOT_SEED")
            app.launch()
            _ = try probeResult(of: app)
            let persistedMarkUnread = app.webViews.firstMatch.buttons.matching(
                NSPredicate(format: "label == %@", markUnreadName)).firstMatch
            XCTAssertTrue(persistedMarkUnread.waitForExistence(timeout: 30),
                          "reading progress survives relaunch without reseeding")
            app.terminate()
        }
    }

    func testDynamicTypeReflowsCoreScreensAtBothAppearances() throws {
        for category in [UIContentSizeCategory.large, .accessibilityExtraExtraExtraLarge] {
            for appearance in ["Light", "Dark"] {
                let app = launch(category: category, appearance: appearance, route: "all")
                let result = try probeResult(of: app)
                try record("t03-layout-\(category.rawValue)-\(appearance)", result)

                let scale = try XCTUnwrap(result["scale"] as? Double)
                let rootFontSize = try XCTUnwrap(result["rootFontSize"] as? Double)
                let tokens = try XCTUnwrap(result["tokens"] as? [String: Double])
                let screens = try XCTUnwrap(result["screens"] as? [[String: Any]])
                XCTAssertEqual(screens.map { $0["view"] as? String }, ["view-home", "view-library", "view-add", "view-data"])
                XCTAssertEqual(rootFontSize, 16, accuracy: 0.1, "Dynamic Type does not scale rem-based layout dimensions")
                XCTAssertEqual(tokens.count, Self.defaultTypeSizes.count)
                if category == .large {
                    XCTAssertEqual(scale, 1, accuracy: 0.1, "the default system body size preserves the shared type ramp")
                    for (token, size) in Self.defaultTypeSizes {
                        XCTAssertEqual(tokens[token] ?? 0, size, accuracy: 0.1, token)
                    }
                } else {
                    XCTAssertGreaterThan(scale, 1, "the accessibility category increases the native scale")
                    for (token, size) in Self.defaultTypeSizes {
                        XCTAssertGreaterThan(tokens[token] ?? 0, size, token)
                    }
                }

                for screen in screens {
                    let viewport = try XCTUnwrap(screen["viewportWidth"] as? Double)
                    let document = try XCTUnwrap(screen["documentWidth"] as? Double)
                    let screenRoot = try XCTUnwrap(screen["rootFontSize"] as? Double)
                    let overflow = String(describing: screen["widestOverflowingElements"] ?? [])
                    XCTAssertGreaterThan(viewport, 0)
                    XCTAssertLessThanOrEqual(
                        document,
                        viewport,
                        "\(screen["view"] ?? "unknown") has no horizontal overflow; widest elements: \(overflow)")
                    XCTAssertEqual(screenRoot, 16, accuracy: 0.1)
                }

                if category == .accessibilityExtraExtraExtraLarge {
                    let data = try XCTUnwrap(screens.first { $0["view"] as? String == "view-data" })
                    let headings = try XCTUnwrap(data["dataSectionHeadings"] as? [[String: Any]])
                    let preferences = try XCTUnwrap(
                        headings.first { $0["text"] as? String == "Preferences" })
                    XCTAssertEqual(preferences["overflowWrap"] as? String, "anywhere")
                    XCTAssertLessThanOrEqual(
                        try XCTUnwrap(preferences["scrollWidth"] as? Int),
                        try XCTUnwrap(preferences["clientWidth"] as? Int),
                        "the Preferences heading wraps within its section")
                    let themeSelect = try XCTUnwrap(data["themeSelect"] as? [String: Any])
                    XCTAssertEqual(themeSelect["whiteSpace"] as? String, "normal")
                    XCTAssertLessThanOrEqual(
                        try XCTUnwrap(themeSelect["scrollWidth"] as? Int),
                        try XCTUnwrap(themeSelect["clientWidth"] as? Int),
                        "the iOS Theme selection stays inside its field at largest text")
                }

                let home = try XCTUnwrap(screens.first { $0["view"] as? String == "view-home" })
                let homeHeader = try XCTUnwrap(home["homeHeader"] as? [String: Any])
                XCTAssertEqual(
                    homeHeader["largestText"] as? Bool,
                    category == .accessibilityExtraExtraExtraLarge,
                    "the iOS-only Home override follows only the largest Dynamic Type category")
                if category == .accessibilityExtraExtraExtraLarge {
                    XCTAssertEqual(homeHeader["display"] as? String, "grid")
                    XCTAssertEqual(homeHeader["gridTemplateColumnCount"] as? Int, 1)
                }
                let skipLinkMetrics = try XCTUnwrap(home["skipLink"] as? [String: Any])
                XCTAssertGreaterThanOrEqual(
                    try XCTUnwrap(skipLinkMetrics["height"] as? Double),
                    44,
                    "the iOS skip link has a 44-point target")
                XCTAssertEqual(
                    skipLinkMetrics["lineHeight"] as? String,
                    "44px",
                    "the iOS skip link text wrapper fills its target")

                let safeInsets = try XCTUnwrap((result["safeInsets"] as? [NSNumber])?.map(\.doubleValue))
                XCTAssertEqual(safeInsets.count, 4)
                XCTAssertTrue(safeInsets.allSatisfy { $0 >= 0 })
                let restartLiveRegion = try XCTUnwrap(result["restartLiveRegion"] as? [String: String])
                XCTAssertEqual(restartLiveRegion["role"], "status", "the restart notice uses a VoiceOver status region")
                XCTAssertEqual(restartLiveRegion["live"], "polite", "the restart notice is announced without interrupting")

                capture(app, named: "t03-\(category.rawValue)-\(appearance)-home")
                try navigate(app, linkName: "Library", headingLabel: "Library", view: "view-library", route: "library")
                capture(app, named: "t03-\(category.rawValue)-\(appearance)-library")
                try navigate(app, linkName: "Search", headingLabel: "Search", view: "view-add", route: "add")
                capture(app, named: "t03-\(category.rawValue)-\(appearance)-search")
                try navigate(app, linkName: "Backup & settings", headingLabel: "Backup & settings", view: "view-data", route: "data")
                capture(app, named: "t03-\(category.rawValue)-\(appearance)-data")
                app.terminate()
            }
        }
    }

    func testBackRestoresHashHistoryOnlyFromSecondaryScreensAtDefaultAndLargestTextSizes() throws {
        guard UIDevice.current.userInterfaceIdiom == .phone else {
            throw XCTSkip("The phone Back contract is checked on iPhone.")
        }
        for category in [UIContentSizeCategory.large, .accessibilityExtraExtraExtraLarge] {
            let app = launch(category: category, route: "history")
            _ = try probeResult(of: app)
            let monitor = layoutMonitor(of: app)
            func state() throws -> [String: Any] {
                try XCTUnwrap(layoutMetrics(from: monitor.label), monitor.label)
            }
            func waitForState(_ name: String, _ condition: @escaping ([String: Any]) -> Bool) throws {
                let settled = XCTNSPredicateExpectation(predicate: NSPredicate { element, _ in
                    guard let element = element as? XCUIElement,
                          let metrics = layoutMetrics(from: element.label) else { return false }
                    return condition(metrics)
                }, object: monitor)
                XCTAssertEqual(XCTWaiter.wait(for: [settled], timeout: 30), .completed, name)
            }
            let start = try state()
            let initial = try XCTUnwrap(start["initialEntry"] as? [String: Any], "the probe recorded the launch entry")
            let rootDepth = try XCTUnwrap(initial["depth"] as? Int)
            let startDepth = try XCTUnwrap((start["readingPosition"] as? [String: Any])?["depth"] as? Int)
            XCTAssertEqual(start["activeView"] as? String, "view-home")
            XCTAssertGreaterThanOrEqual(startDepth, rootDepth)
            XCTAssertTrue(start["back"] is NSNull, "Home is a tab root and shows no Back")
            let webView = app.webViews.firstMatch
            // The phone bar slides away while a page scrolls down and returns after 16 px of upward
            // scroll. On newest-iPhone run 128711270701 More sat at y 961, below the 956 pt screen, after
            // a scroll, so the bar is brought back the way a reader would before any tab is tapped.
            func showBar() {
                let toggle = moreToggle(of: app)
                XCTAssertTrue(toggle.waitForExistence(timeout: 30))
                if !toggle.isHittable {
                    let from = webView.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.4))
                    let to = webView.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.48))
                    from.press(forDuration: 0.1, thenDragTo: to,
                               withVelocity: .slow, thenHoldForDuration: 0.5)
                }
                let shown = XCTNSPredicateExpectation(
                    predicate: NSPredicate(format: "hittable == true"), object: toggle)
                XCTAssertEqual(XCTWaiter.wait(for: [shown], timeout: 15), .completed,
                               "the bottom bar is back in view before a tab is tapped")
            }
            func openNavigation(_ name: String, view: String, depth: Int) throws {
                let link = app.links.matching(identifier: name).firstMatch
                revealNavigationLink(link, named: name, in: app)
                XCTAssertTrue(link.isHittable)
                link.tap()
                try waitForState("a native \(name) tap pushes one app hash entry") { metrics in
                    let position = metrics["readingPosition"] as? [String: Any]
                    return metrics["activeView"] as? String == view
                        && (position?["depth"] as? Int) == depth
                        && metrics["modalOpen"] as? Bool == false
                }
            }
            showBar()
            try openNavigation("Library", view: "view-library", depth: startDepth + 1)
            XCTAssertTrue(try state()["back"] is NSNull, "Library is a tab root and shows no Back")
            try openNavigation("Search", view: "view-add", depth: startDepth + 2)
            XCTAssertTrue(try state()["back"] is NSNull, "Search is a tab root and shows no Back")
            XCTAssertFalse(app.webViews.firstMatch.buttons["Back"].exists, "no Back control on Search")
            try openNavigation("Home", view: "view-home", depth: startDepth + 3)
            let top = webView.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.3))
            let bottom = webView.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.7))
            bottom.press(forDuration: 0.1, thenDragTo: top,
                         withVelocity: .slow, thenHoldForDuration: 0.5)
            try waitForState("Home has a saved nonzero scroll position") { metrics in
                guard let y = metrics["scrollY"] as? Double,
                      let position = metrics["readingPosition"] as? [String: Any],
                      let savedY = position["y"] as? Double else { return false }
                return y > 80 && abs(savedY - y) <= 1
            }
            // The nudge that shows the bar moves Home, so the return is checked against the position
            // Home was left at.
            showBar()
            try waitForState("Home keeps a saved nonzero scroll position with the bar shown") { metrics in
                guard let y = metrics["scrollY"] as? Double,
                      let position = metrics["readingPosition"] as? [String: Any],
                      let savedY = position["y"] as? Double else { return false }
                return metrics["activeView"] as? String == "view-home"
                    && y > 80 && abs(savedY - y) <= 1
            }
            let home = try state()
            let homeHref = try XCTUnwrap(home["href"] as? String)
            let initialPops = try XCTUnwrap(home["historyPops"] as? Int)
            let documentToken = try XCTUnwrap(home["documentToken"] as? String)
            let homePosition = try XCTUnwrap(home["readingPosition"] as? [String: Any])
            let homeDepth = try XCTUnwrap(homePosition["depth"] as? Int)
            let homeY = try XCTUnwrap(home["scrollY"] as? Double)
            let homeX = try XCTUnwrap(home["scrollX"] as? Double)
            XCTAssertEqual(homeDepth, startDepth + 3)
            // Backup & settings sits in More on a phone, where it is a secondary screen with Back.
            try openNavigation("Backup & settings", view: "view-data", depth: homeDepth + 1)
            let back = app.webViews.firstMatch.buttons["Back"].firstMatch
            XCTAssertTrue(back.waitForExistence(timeout: 30))
            XCTAssertEqual(back.label, "Back")
            XCTAssertGreaterThanOrEqual(back.frame.width, 44)
            XCTAssertGreaterThanOrEqual(back.frame.height, 44)
            XCTAssertLessThan(back.frame.midX, webView.frame.midX, "Back sits at the leading edge")
            assertNoSeparateTextTarget(["Back"], in: webView, within: back, for: "Back")
            let backStyle = try XCTUnwrap(state()["back"] as? [String: Any])
            XCTAssertEqual(backStyle["label"] as? String, "Back")
            XCTAssertNotEqual(try XCTUnwrap(backStyle["labelDisplay"] as? String), "none")
            XCTAssertGreaterThan(try XCTUnwrap(backStyle["labelWidth"] as? Double), 0)
            XCTAssertGreaterThan(try XCTUnwrap(backStyle["labelHeight"] as? Double), 0)
            XCTAssertEqual(backStyle["labelInsideControl"] as? Bool, true)
            XCTAssertEqual(backStyle["iconDisplay"] as? String, "none")
            XCTAssertTrue(try XCTUnwrap(backStyle["chevronContent"] as? String).contains("\u{2039}"))
            XCTAssertTrue(back.isHittable, "Back is reachable at the top of the secondary screen")
            back.tap()
            try waitForState("Back restores the exact Home entry without a document reload") { metrics in
                guard let y = metrics["scrollY"] as? Double,
                      let x = metrics["scrollX"] as? Double,
                      let position = metrics["readingPosition"] as? [String: Any] else { return false }
                return metrics["href"] as? String == homeHref
                    && metrics["activeView"] as? String == "view-home"
                    && metrics["historyPops"] as? Int == initialPops + 1
                    && metrics["documentToken"] as? String == documentToken
                    && (position["depth"] as? Int) == homeDepth
                    && abs(y - homeY) <= 1 && abs(x - homeX) <= 1
            }
            try record("hash-history-\(category.rawValue)", [
                "start": start, "before": home, "button": try state(),
            ])
            app.terminate()
        }
    }

    func testFirstRunHomeLinksHaveNativeTargetsAtDefaultAndLargestTextSizes() throws {
        for category in [UIContentSizeCategory.large, .accessibilityExtraExtraExtraLarge] {
            let app = launch(category: category, emptyHomeTest: true)
            _ = try probeResult(of: app)
            // First-run Home no longer has its own introduction or Search shortcut: the owner moved
            // the first step onto the Modern Timeline category tile, marked "Recommended journey",
            // and left global Search to the bottom bar (docs/UX_IMPROVEMENT_PLAN.md). These are the
            // two targets a first-time reader is offered, so both are checked as one native target.
            let name = Self.firstRunTileName
            let firstRun = firstRunExploreSection(in: app)
            var exposedPieces: [String] = []
            for (key, destination) in [("modern-timeline", "Modern Timeline"), ("search", "Search")] {
                XCTAssertTrue(firstRun.waitForExistence(timeout: 30), "the empty-Home Explore section is visible")
                let link: XCUIElement
                if key == "search" {
                    XCTAssertFalse(firstRun.links.matching(NSPredicate(format: "label == %@", "Search")).firstMatch.exists,
                                   "first-run Home carries no Search shortcut of its own")
                    link = app.links.matching(identifier: "Search").firstMatch
                    XCTAssertTrue(link.waitForExistence(timeout: 30), "Search is one native navigation link")
                    revealNavigationLink(link, named: "Search", in: app)
                    XCTAssertEqual(link.label, "Search", "Search keeps its full native label")
                    assertNoSeparateTextTarget(["Search"], in: app.webViews.firstMatch, within: link, for: key)
                } else {
                    link = firstRun.links.matching(NSPredicate(format: "label == %@", name)).firstMatch
                    XCTAssertTrue(link.waitForExistence(timeout: 30), "the recommended tile is one native link target")
                    revealNativeTarget(link, in: app, precise: true)
                    XCTAssertEqual(link.label, name, "the tile's full native label is its two drawn pieces")
                    let pieces = ["Modern Timeline", "Recommended journey"]
                    if runsOnIOS27OrLater {
                        exposedPieces = exposedLinkPieces(pieces, in: firstRun, within: link)
                    } else {
                        assertNoSeparateTextTarget(pieces, in: firstRun, within: link, for: key)
                    }
                    assertNoSeparateTextTarget([link.label], in: app.webViews.firstMatch, within: link, for: key)
                }
                XCTAssertGreaterThanOrEqual(link.frame.width, 44, "\(key) retains its native target width")
                XCTAssertGreaterThanOrEqual(link.frame.height, 44, "\(key) retains its native target height")
                XCTAssertTrue(link.isHittable, "\(key) is reachable")
                try record("t03-first-run-\(category.rawValue)-\(key)", [
                    "label": link.label, "frame": NSCoder.string(for: link.frame),
                ])
                capture(app, named: "t03-first-run-\(category.rawValue)-\(key)-before-tap")
                link.tap()
                let leftHome = XCTNSPredicateExpectation(
                    predicate: NSPredicate(format: "exists == false"), object: firstRun)
                XCTAssertEqual(XCTWaiter.wait(for: [leftHome], timeout: 30), .completed,
                               "\(key) leaves first-run Home rather than matching its own text")
                let heading = app.webViews.firstMatch.staticTexts.matching(
                    NSPredicate(format: "label == %@", destination)).firstMatch
                XCTAssertTrue(heading.waitForExistence(timeout: 30), "\(key) opens \(destination)")
                if key == "modern-timeline" {
                    let home = app.links.matching(
                        NSPredicate(format: "label == %@", "Home")).firstMatch
                    XCTAssertTrue(home.waitForExistence(timeout: 30), "Home remains reachable")
                    home.tap()
                }
            }
            capture(app, named: "t03-first-run-\(category.rawValue)")
            app.terminate()
            for piece in exposedPieces {
                try assertLinkPieceOpensModernTimeline(piece, category: category)
            }
        }
    }

    // On Home the tile's title leads, its subtitle follows and its count is left to the category page
    // (owner, 2026-12-28). Run 52506280489 still looked for the older count-first name and found no
    // Explore section on iPhone or iPad. These tests run only in CI's iOS jobs, so
    // test/home-view.test.js holds this name to the one Home's view renders.
    private static let firstRunTileName = "Modern Timeline. Recommended journey."

    // The rail's Explore heading and list carry the same name on iPad, so Home's section is the
    // Explore container holding the recommended tile. The relaunch check took the first Explore
    // container instead, found the rail's, and waited 30 s for a tile it never holds (run 49132116463).
    private func firstRunExploreSection(in app: XCUIApplication) -> XCUIElement {
        app.webViews.firstMatch.otherElements.matching(
            NSPredicate(format: "label == %@ OR label == %@", "Explore", "Explore, region"))
            .containing(NSPredicate(format: "elementType == %lu AND label == %@",
                                    XCUIElement.ElementType.link.rawValue, Self.firstRunTileName)).firstMatch
    }

    // On iOS 27.2 the Modern Timeline tile's drawn pieces also appear as texts inside its link,
    // where iOS 26 showed none (run 47059889029). Each such piece must lie inside the link, so a touch
    // on it is a touch on the link's own target, which the caller holds to 44 points. Whether VoiceOver
    // stops on them separately needs a physical device and is not claimed here.
    private func exposedLinkPieces(_ pieces: [String], in scope: XCUIElement, within link: XCUIElement) -> [String] {
        pieces.filter { piece in
            let element = linkPiece(piece, in: scope, within: link)
            guard element.exists else { return false }
            XCTAssertTrue(link.frame.insetBy(dx: -1, dy: -1).contains(element.frame),
                          "\"\(piece)\" lies inside its link: \(element.frame) in \(link.frame)")
            return true
        }
    }

    private func linkPiece(_ piece: String, in scope: XCUIElement, within link: XCUIElement) -> XCUIElement {
        let named = NSPredicate(format: "label == %@ OR label == %@", piece, piece + " ")
        let inside = link.descendants(matching: .any).matching(named).firstMatch
        return inside.exists ? inside : scope.staticTexts.matching(named).firstMatch
    }

    // Run 47370971744 tapped each exposed piece and left Home every time on iPhone and iPad. Each tap
    // gets a fresh first-run Home, because a tap that works navigates away.
    private func assertLinkPieceOpensModernTimeline(_ piece: String, category: UIContentSizeCategory) throws {
        let app = launch(category: category, emptyHomeTest: true)
        _ = try probeResult(of: app)
        let firstRun = firstRunExploreSection(in: app)
        XCTAssertTrue(firstRun.waitForExistence(timeout: 30), "the empty-Home Explore section is visible")
        let link = firstRun.links.matching(
            NSPredicate(format: "label == %@", Self.firstRunTileName)).firstMatch
        XCTAssertTrue(link.waitForExistence(timeout: 30), "the recommended tile is one native link target")
        revealNativeTarget(link, in: app, precise: true)
        let element = linkPiece(piece, in: firstRun, within: link)
        XCTAssertTrue(element.waitForExistence(timeout: 30), "\"\(piece)\" is still exposed after relaunch")
        try record("t03-first-run-\(category.rawValue)-piece-\(piece)", [
            "piece": piece, "frame": NSCoder.string(for: element.frame), "link": NSCoder.string(for: link.frame),
        ])
        element.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
        let leftHome = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"), object: firstRun)
        XCTAssertEqual(XCTWaiter.wait(for: [leftHome], timeout: 30), .completed, "touching \"\(piece)\" leaves first-run Home")
        let heading = app.webViews.firstMatch.staticTexts.matching(
            NSPredicate(format: "label == %@", "Modern Timeline")).firstMatch
        XCTAssertTrue(heading.waitForExistence(timeout: 30), "touching \"\(piece)\" opens Modern Timeline")
        app.terminate()
    }

    // The New to comics? button drew a 144x19 native link with a same-sized text child on the iPad
    // audit, so the page's text run became two undersized targets (#1600). Its card is on Home for
    // every reader, so empty Home is enough to reach it at both sizes.
    // The card is pinned by the link it must hold. The hidden guide view is titled the same, and an
    // iOS 18.5 issue-route snapshot exposes a childless 390x10 "New to comics?, region" where iOS
    // 26.5 exposes none. On the iPhone 16e and SE the loosely named card existed but held no such
    // link for 30 s, while iOS 26.5 passed; which candidate that query chose was never recorded.
    func testHomeStartingPointLinkIsOneNativeTargetAtDefaultAndLargestTextSizes() throws {
        let name = "Find a starting point"
        let named = NSPredicate(format: "label == %@", name)
        let cardName = NSPredicate(format: "label == %@ OR label == %@", "New to comics?", "New to comics?, region")
        for category in [UIContentSizeCategory.large, .accessibilityExtraExtraExtraLarge] {
            let app = launch(category: category, emptyHomeTest: true)
            _ = try probeResult(of: app)
            let webView = app.webViews.firstMatch
            let card = webView.otherElements.matching(cardName).containing(.link, identifier: name).firstMatch
            let found = card.waitForExistence(timeout: 30)
            // Recorded before the assertions so a failure says whether the link is missing or the
            // named regions are what changed. Hidden views expose few regions, so the list is short.
            let namedRegions = webView.otherElements.matching(cardName).allElementsBoundByIndex
            let namedLinks = webView.links.matching(named).allElementsBoundByIndex
            try record("t03-starting-point-lookup-\(category.rawValue)", [
                "found": found,
                "regions": namedRegions.map { region -> [String: Any] in [
                    "label": region.label, "frame": NSCoder.string(for: region.frame),
                    "namedLinks": region.links.matching(named).count,
                ] },
                "links": namedLinks.map { NSCoder.string(for: $0.frame) },
            ])
            XCTAssertEqual(namedLinks.count, 1, "Home draws exactly one guide button")
            XCTAssertTrue(found, "the New to comics? card holds the guide button")
            // Critic's Picks leads Explore, so this card no longer repeats it (owner, 2026-12-31). The
            // lead card is the one way to it on Home, held to one native target like the guide button.
            XCTAssertEqual(card.links.matching(NSPredicate(format: "label BEGINSWITH %@", "Critic's Picks")).count, 0,
                           "the New to comics? card has no Critic's Picks link")
            let picksName = "Critic's Picks. Recommended by Comic Book Herald."
            let picks = firstRunExploreSection(in: app).links.matching(NSPredicate(format: "label == %@", picksName)).firstMatch
            XCTAssertTrue(picks.waitForExistence(timeout: 30), "Critic's Picks leads Explore as one native link")
            revealNativeTarget(picks, in: app, precise: true)
            let picksPieces = ["Critic's Picks", "Recommended by Comic Book Herald"]
            if runsOnIOS27OrLater {
                _ = exposedLinkPieces(picksPieces, in: app.webViews.firstMatch, within: picks)
            } else {
                assertNoSeparateTextTarget(picksPieces, in: app.webViews.firstMatch, within: picks, for: "critics-picks")
            }
            XCTAssertGreaterThanOrEqual(picks.frame.width, 44)
            XCTAssertGreaterThanOrEqual(picks.frame.height, 44)
            XCTAssertTrue(picks.isHittable)
            let link = card.links.matching(named).firstMatch
            XCTAssertTrue(link.waitForExistence(timeout: 30), "the guide button is one native link")
            revealNativeTarget(link, in: app, precise: true)
            XCTAssertEqual(link.label, name, "the guide button keeps its visible words as its native label")
            assertNoSeparateTextTarget([name], in: app.webViews.firstMatch, within: link, for: "starting-point")
            XCTAssertGreaterThanOrEqual(link.frame.width, 44, "the guide button retains its native target width")
            XCTAssertGreaterThanOrEqual(link.frame.height, 44, "the guide button retains its native target height")
            XCTAssertTrue(link.isHittable, "the guide button is reachable")
            try record("t03-starting-point-\(category.rawValue)", [
                "label": link.label, "frame": NSCoder.string(for: link.frame),
            ])
            capture(app, named: "t03-starting-point-\(category.rawValue)-before-tap")
            link.tap()
            let question = app.webViews.firstMatch.descendants(matching: .any).matching(
                NSPredicate(format: "label == %@", "How familiar are you with Marvel comics?")).firstMatch
            XCTAssertTrue(question.waitForExistence(timeout: 30), "the guide button opens the starting-point questions")
            app.terminate()
        }
    }

    // Each piece a link draws must be read only as part of that link. A static text with the same
    // words is a second, smaller native target, whatever its frame, so absence is asserted rather
    // than containment. The trailing-space form is matched too because the tile's pieces end in one.
    // The link's own subtree is searched for every element type as well, because a separate target
    // nested inside the link is the case a frame check passes and a static-text query could miss.
    private func assertNoSeparateTextTarget(
        _ pieces: [String], in scope: XCUIElement, within link: XCUIElement, for key: String
    ) {
        for piece in pieces {
            let named = NSPredicate(format: "label == %@ OR label == %@", piece, piece + " ")
            XCTAssertFalse(scope.staticTexts.matching(named).firstMatch.exists,
                           "\(key): \"\(piece)\" has no separate undersized text target")
            XCTAssertFalse(link.descendants(matching: .any).matching(named).firstMatch.exists,
                           "\(key): \"\(piece)\" is not a separate native element inside its link")
        }
    }

    private func partiallyOverlapsNavigation(_ nativeCrop: CGRect, navigationFrame: CGRect) -> Bool {
        guard !nativeCrop.isEmpty, !nativeCrop.isInfinite,
              !navigationFrame.isEmpty, !navigationFrame.isInfinite else { return false }
        return navigationFrame.intersects(nativeCrop) && !navigationFrame.contains(nativeCrop)
    }

    private func prepareDataAuditHeading(in app: XCUIApplication) throws {
        guard UIDevice.current.userInterfaceIdiom == .phone else { return }
        let heading = app.webViews.firstMatch.staticTexts.matching(
            NSPredicate(format: "label == %@", "Reading data")).firstMatch
        let before = try freshPassiveState(of: app)
        let proof = try XCTUnwrap(before["guard"] as? [String: Any])
        XCTAssertEqual(before["view"] as? String, "view-data")
        XCTAssertEqual(proof["valid"] as? Bool, true, "the passive guard is settled before positioning")
        let beforeFocus = try XCTUnwrap(proof["focus"] as? String, "the focused element is known")
        let webFrame = app.webViews.firstMatch.frame
        var navigationFrame: CGRect?
        if let navigation = proof["navigationOcclusions"] as? [String: Any] {
            let rect = try XCTUnwrap(navigation["rect"] as? [String: Any])
            let viewport = try XCTUnwrap((proof["viewportWidth"] as? NSNumber)?.doubleValue)
            let x = try XCTUnwrap((rect["x"] as? NSNumber)?.doubleValue)
            let y = try XCTUnwrap((rect["y"] as? NSNumber)?.doubleValue)
            let width = try XCTUnwrap((rect["width"] as? NSNumber)?.doubleValue)
            let height = try XCTUnwrap((rect["height"] as? NSNumber)?.doubleValue)
            guard [viewport, x, y, width, height].allSatisfy({ $0.isFinite }),
                  viewport > 0, width > 0, height > 0, !webFrame.isEmpty else {
                XCTFail("the fixed bottom navigation has valid geometry")
                return
            }
            let scale = webFrame.width / viewport
            navigationFrame = CGRect(x: webFrame.minX + x * scale, y: webFrame.minY + y * scale,
                                     width: width * scale, height: height * scale)
        }
        let nativeCrop = heading.exists ? heading.frame : CGRect.null
        let partial = navigationFrame.map {
            partiallyOverlapsNavigation(nativeCrop, navigationFrame: $0)
        } ?? false
        if partial, let navigationFrame {
            let previousContinuation = continueAfterFailure
            continueAfterFailure = true
            defer { continueAfterFailure = previousContinuation }
            let options = XCTExpectedFailure.Options()
            options.isStrict = true
            options.issueMatcher = { issue in
                issue.type == .assertionFailure && issue.compactDescription.contains("data-position-mutant")
            }
            XCTExpectFailure("Without positioning, the measured heading overlaps navigation", options: options) {
                XCTAssertFalse(navigationFrame.intersects(nativeCrop),
                               "data-position-mutant: the unpositioned heading overlaps navigation")
            }
        }
        let positioner = app.buttons.matching(
            NSPredicate(format: "label == %@", "Prepare Data audit")).firstMatch
        guard partial else {
            let position = try XCTUnwrap(before["dataAuditPosition"] as? [String: Any],
                                         "a clear or fully covered native heading needs no positioner")
            XCTAssertNil(position["error"], "positioning reports its geometry errors: \(position)")
            XCTAssertEqual(position["moved"] as? Bool, false, "an unneeded positioner does not scroll")
            XCTAssertEqual((position["distance"] as? NSNumber)?.doubleValue, 0, "an unneeded positioner has zero distance")
            XCTAssertFalse(positioner.exists, "an unneeded positioner is removed without a tap")
            let after = try freshPassiveState(of: app)
            let afterProof = try XCTUnwrap(after["guard"] as? [String: Any])
            let afterFocus = try XCTUnwrap(afterProof["focus"] as? String, "the focused element remains known")
            XCTAssertEqual(after["view"] as? String, before["view"] as? String, "skipping positioning keeps the Data view")
            XCTAssertEqual(afterProof["valid"] as? Bool, true, "the passive guard remains valid")
            XCTAssertEqual(afterFocus, beforeFocus, "skipping positioning preserves the focused element")
            XCTAssertEqual(after["href"] as? String, before["href"] as? String, "skipping positioning does not navigate")
            try record("t03-data-audit-position", [
                "present": heading.exists, "partialBefore": partial, "position": position,
                "nativeCropBefore": NSCoder.string(for: nativeCrop),
                "beforeRoute": before["href"] ?? NSNull(), "afterRoute": after["href"] ?? NSNull(),
                "beforeFocus": beforeFocus, "afterFocus": afterFocus,
            ])
            return
        }
        XCTAssertTrue(positioner.waitForExistence(timeout: 30), "the test-only positioning control is available")
        XCTAssertTrue(positioner.isHittable, "the test-only positioning control is reachable")
        positioner.tap()
        XCTAssertFalse(positioner.exists, "the positioning control is removed before the audit")
        let after = try freshPassiveState(of: app)
        XCTAssertEqual(after["view"] as? String, before["view"] as? String, "positioning keeps the Data view")
        XCTAssertEqual(after["href"] as? String, before["href"] as? String, "positioning does not navigate")
        let afterProof = try XCTUnwrap(after["guard"] as? [String: Any])
        XCTAssertEqual(afterProof["valid"] as? Bool, true, "the passive guard remains valid")
        let afterFocus = try XCTUnwrap(afterProof["focus"] as? String, "the focused element remains known")
        XCTAssertEqual(afterFocus, beforeFocus, "positioning preserves the focused element")
        let position = try XCTUnwrap(after["dataAuditPosition"] as? [String: Any])
        XCTAssertNil(position["error"], "positioning reports its geometry errors: \(position)")
        let moved = try XCTUnwrap(position["moved"] as? Bool)
        XCTAssertTrue(moved, "a partially covered native heading is positioned")
        if moved {
            let navigationFrame = try XCTUnwrap(navigationFrame)
            let settled = try XCTUnwrap(position["settled"] as? [String: Any])
            let navigation = try XCTUnwrap(settled["navigation"] as? [String: Any])
            let headingRect = try XCTUnwrap(settled["heading"] as? [String: Any])
            let buttonRect = try XCTUnwrap(settled["button"] as? [String: Any])
            let titleRect = try XCTUnwrap(settled["title"] as? [String: Any])
            let navigationTop = try XCTUnwrap((navigation["top"] as? NSNumber)?.doubleValue)
            let headingBottom = try XCTUnwrap((headingRect["bottom"] as? NSNumber)?.doubleValue)
            let buttonTop = try XCTUnwrap((buttonRect["top"] as? NSNumber)?.doubleValue)
            let titleTop = try XCTUnwrap((titleRect["top"] as? NSNumber)?.doubleValue)
            XCTAssertLessThanOrEqual(headingBottom, navigationTop, "the whole heading clears navigation")
            XCTAssertGreaterThanOrEqual(buttonTop, navigationTop, "the next action remains fully behind navigation")
            XCTAssertGreaterThanOrEqual(titleTop, 0, "the Data title stays in the audited viewport")
            XCTAssertEqual(app.webViews.firstMatch.frame, webFrame, "the native viewport remains stable")
            let afterNavigation = try XCTUnwrap(afterProof["navigationOcclusions"] as? [String: Any])
            let owners = try XCTUnwrap(afterNavigation["owners"] as? [[String: Any]])
            XCTAssertFalse(navigationFrame.intersects(heading.frame), "the native heading clears the bottom bar")
            XCTAssertFalse(owners.contains { $0["label"] as? String == "Reading data" },
                           "the entire DOM heading clears the bottom bar")
        }
        try record("t03-data-audit-position", [
            "present": heading.exists, "partialBefore": partial, "position": position,
            "nativeCropBefore": NSCoder.string(for: nativeCrop),
            "beforeRoute": before["href"] ?? NSNull(), "afterRoute": after["href"] ?? NSNull(),
            "beforeFocus": beforeFocus, "afterFocus": afterFocus,
        ])
    }

    func testCoreScreensPassAccessibilityAuditsAtDefaultAndLargestTextSizes() throws {
        for category in [UIContentSizeCategory.large, .accessibilityExtraExtraExtraLarge] {
            let app = launch(category: category, route: "all",
                             positionsDataAudit: UIDevice.current.userInterfaceIdiom == .phone)
            let probe = try probeResult(of: app)
            let screens = try XCTUnwrap(probe["screens"] as? [[String: Any]])
            for (name, headingLabel, view, route, nextLink, nextHeadingLabel, nextView, nextRoute) in [
                ("home", "Recap Page", "view-home", "home", "Library", "Library", "view-library", "library"),
                ("library", "Library", "view-library", "library", "Search", "Search", "view-add", "add"),
                ("search", "Search", "view-add", "add", "Backup & settings", "Backup & settings", "view-data", "data"),
                ("data", "Backup & settings", "view-data", "data", nil, nil, nil, nil),
            ] as [(String, String, String, String, String?, String?, String?, String?)] {
                try waitForActiveView(app, view: view, route: route)
                let heading = app.webViews.firstMatch.staticTexts.matching(
                    NSPredicate(format: "label == %@", headingLabel)).firstMatch
                XCTAssertTrue(heading.waitForExistence(timeout: 30), "\(name) is visible for audit")
                if name == "home" {
                    let brandLink = app.links["Home"].firstMatch
                    XCTAssertTrue(brandLink.waitForExistence(timeout: 30), "the brand is one accessible home link")
                    XCTAssertFalse(app.staticTexts["Home"].exists, "the brand has no separate text target")
                    XCTAssertGreaterThanOrEqual(brandLink.frame.height, 44, "the brand link target is at least 44 points high")

                    let updatesToggle = app.descendants(matching: .any).matching(
                        NSPredicate(format: "label BEGINSWITH[c] %@", "What's new")).firstMatch
                    XCTAssertTrue(updatesToggle.waitForExistence(timeout: 30), "What's new is one accessible disclosure target")
                    XCTAssertFalse(app.staticTexts["What's new"].exists, "the disclosure has no separate text target")
                    XCTAssertGreaterThanOrEqual(updatesToggle.frame.height, 44, "the What's new target is at least 44 points high")
                }
                let skipLink = app.links.matching(
                    NSPredicate(format: "label == %@", "Skip to main content")).firstMatch
                XCTAssertTrue(skipLink.waitForExistence(timeout: 30), "the skip link is present for target measurement")
                XCTAssertFalse(app.staticTexts["Skip to main content"].exists, "the skip link has no separate text target")
                XCTAssertGreaterThanOrEqual(skipLink.frame.height, 44, "the native skip link target is at least 44 points high")
                let screen = try XCTUnwrap(
                    screens.first { $0["view"] as? String == view },
                    "the DOM probe records \(name)")
                if name == "home" {
                    let hiddenActions = try XCTUnwrap(screen["hiddenContinueActions"] as? [[String: Any]])
                    XCTAssertEqual(hiddenActions.count, 3)
                    for action in hiddenActions {
                        XCTAssertEqual(action["hidden"] as? Bool, true)
                        XCTAssertEqual(action["ariaHidden"] as? String, "true")
                        XCTAssertEqual(action["display"] as? String, "none")
                    }
                    let region = app.webViews.firstMatch.otherElements.matching(
                        NSPredicate(format: "label == %@ OR label == %@",
                                    "iOS presentation fixture", "iOS presentation fixture, region"))
                        .containing(.link, identifier: "Open the list: iOS presentation fixture").firstMatch
                    XCTAssertTrue(region.exists)
                    XCTAssertEqual(region.buttons.count, 0, "hidden Continue actions have no native Button nodes")
                }
                let skipTarget = try XCTUnwrap(screen["skipLink"] as? [String: Any])
                let skipLinkWidth = try XCTUnwrap((skipTarget["width"] as? NSNumber)?.doubleValue)
                let skipLinkHeight = try XCTUnwrap((skipTarget["height"] as? NSNumber)?.doubleValue)
                try record("t03-target-\(category.rawValue)-\(name)", [
                    "skipLinkWidth": skipLinkWidth,
                    "skipLinkHeight": skipLinkHeight,
                ])
                XCTAssertGreaterThanOrEqual(skipLinkWidth, 44, "the skip link meets the 44-point width")
                XCTAssertGreaterThanOrEqual(skipLinkHeight, 44, "the skip link meets the 44-point height")
                if name == "search" {
                    // iOS 18 WebKit exposed the display:none clear button as a 10-point native button.
                    XCTAssertFalse(app.buttons["Clear search"].exists, "the empty search field exposes no clear button")
                }
                let acceptedTexts = try verifyPassiveAuditTexts(in: app, homeVisible: name == "home")
                if name == "data" {
                    try prepareDataAuditHeading(in: app)
                }
                try performAccessibilityAudit(of: app, allowsPassiveGuard: true)
                try record("t03-accessibility-\(category.rawValue)-\(name)", [
                    "audit": "passed", "category": category.rawValue,
                    "reviewedPassiveCases": acceptedTexts.map(\.label),
                ])
                capture(app, named: "t03-audit-\(category.rawValue)-\(name)")
                if let nextLink, let nextHeadingLabel, let nextView, let nextRoute {
                    try navigate(
                        app, linkName: nextLink, headingLabel: nextHeadingLabel, view: nextView, route: nextRoute)
                }
            }
            app.terminate()
        }
    }

    func testPassiveGuardChecksHiddenARIAControlsWithoutExemptingLabels() throws {
        let app = launch(route: "guard-aria")
        let result = try probeResult(of: app)
        let fixtures = try XCTUnwrap(result["guardFixtures"] as? [[String: Any]])
        XCTAssertEqual(fixtures.count, 4)
        XCTAssertFalse(app.buttons["Guard hidden control"].exists)
        XCTAssertTrue(app.buttons["Guard visible control"].exists)
        XCTAssertTrue(app.textFields["Guard exposed control"].exists)
        for fixture in fixtures {
            let name = try XCTUnwrap(fixture["name"] as? String)
            let expected = try XCTUnwrap(fixture["expected"] as? Bool)
            XCTAssertEqual(fixture["passive"] as? Bool, expected, name)
            let label = try XCTUnwrap(fixture["label"] as? String)
            let element = app.webViews.firstMatch.staticTexts.matching(
                NSPredicate(format: "label == %@", label)).firstMatch
            if expected {
                XCTAssertTrue(element.waitForExistence(timeout: 30))
                let before = try freshPassiveState(of: app)
                let accepted = try acceptPassiveFinding(element, in: app, routeState: before)
                XCTAssertTrue(accepted, name)
            }
        }
        try record("t03-guard-aria-fixtures", ["fixtures": fixtures])
        app.terminate()
    }

    func testPassiveGuardRejectsStructuralAndGlobalNegativeFixtures() throws {
        let measuredCrop = CGRect(x: 29, y: 766, width: 332, height: 10)
        let navigationFrame = CGRect(x: 0, y: 760, width: 390, height: 84)
        let partialCrop = CGRect(x: 29, y: 745, width: 332, height: 10)
        let observedNavigation = CGRect(x: 0, y: 753, width: 390, height: 91)
        let fullyCoveredCrop = CGRect(x: 29, y: 766, width: 332, height: 10)
        let clearCrop = CGRect(x: 29, y: 730, width: 332, height: 10)
        XCTAssertTrue(partiallyOverlapsNavigation(partialCrop, navigationFrame: observedNavigation))
        XCTAssertFalse(partiallyOverlapsNavigation(fullyCoveredCrop, navigationFrame: observedNavigation))
        XCTAssertFalse(partiallyOverlapsNavigation(clearCrop, navigationFrame: observedNavigation))
        let occludedOwner = CGRect(x: 29, y: 766, width: 332, height: 30)
        let navigationSamples: [[String: Any]] = [
            ["inNavigation": true, "ownerContains": false, "hit": "#sidebar > div:nth-child(1) > a:nth-child(2)"],
        ]
        let ownerSamples: [[String: Any]] = [
            ["inNavigation": true, "ownerContains": true, "hit": "#sidebar > div:nth-child(1) > a:nth-child(2)"],
        ]
        let aboveNavigation = CGRect(x: 29, y: navigationFrame.minY - 1, width: 332, height: 10)
        let fixtureOwner = CGRect(x: 29, y: aboveNavigation.minY, width: 332, height: 40)
        let occlusionFixtures: [(String, CGRect, CGRect, Bool, [[String: Any]])] = [
            ("above-navigation", aboveNavigation, fixtureOwner, false, navigationSamples),
            ("owner-hit", measuredCrop, occludedOwner, false, ownerSamples),
        ]
        XCTAssertTrue(isBottomNavigationOcclusion(nativeCrop: measuredCrop, navigationFrame: navigationFrame,
            ownerFrame: occludedOwner, findingIsNavigation: false, samples: navigationSamples))
        var occlusionResults: [[String: Any]] = []
        do {
            let previousContinuation = continueAfterFailure
            continueAfterFailure = true
            defer { continueAfterFailure = previousContinuation }
            let options = XCTExpectedFailure.Options()
            options.isStrict = true
            options.issueMatcher = { issue in
                issue.type == .assertionFailure && issue.compactDescription.contains("occlusion-mutant")
            }
            for (name, crop, owner, isNavigation, samples) in occlusionFixtures {
                let accepted = isBottomNavigationOcclusion(nativeCrop: crop, navigationFrame: navigationFrame,
                    ownerFrame: owner, findingIsNavigation: isNavigation, samples: samples)
                XCTAssertFalse(accepted, "\(name) must not be classified")
                XCTExpectFailure("Ignoring the \(name) evidence loses its rejection", options: options) {
                    let expandedNavigation = name == "above-navigation"
                        ? navigationFrame.insetBy(dx: 0, dy: -1) : navigationFrame
                    XCTAssertFalse(self.isBottomNavigationOcclusion(
                        nativeCrop: crop, navigationFrame: expandedNavigation, ownerFrame: owner,
                        findingIsNavigation: false, samples: navigationSamples), "occlusion-mutant: \(name)")
                }
                occlusionResults.append(["name": name, "nativeCrop": NSCoder.string(for: crop),
                                         "accepted": accepted])
            }
        }
        try record("t03-bottom-navigation-fixtures", [
            "measuredCrop": NSCoder.string(for: measuredCrop),
            "syntheticNavigationFrame": NSCoder.string(for: navigationFrame),
            "measuredCropAccepted": true, "negatives": occlusionResults,
        ])
        let owner = CGRect(x: 29, y: 316.453125 + 20, width: 40.55377197265625, height: 76)
        let measured = CGRect(x: 29, y: 336, width: 41, height: 78)
        XCTAssertTrue(domOwnerContainsNativeFrame(measured, ownerFrame: owner, allowance: 2))
        do {
            let previousContinuation = continueAfterFailure
            continueAfterFailure = true
            defer { continueAfterFailure = previousContinuation }
            let mutationOptions = XCTExpectedFailure.Options()
            mutationOptions.isStrict = true
            mutationOptions.issueMatcher = { issue in
                issue.type == .assertionFailure && issue.compactDescription.contains("owner-bound-mutant")
            }
            XCTExpectFailure("The old one-point bound rejects the measured SE frame", options: mutationOptions) {
                XCTAssertTrue(self.domOwnerContainsNativeFrame(measured, ownerFrame: owner, allowance: 1),
                              "owner-bound-mutant: measured SE acceptance")
            }
            let beyond = CGFloat(2.001)
            let outside = [
                ("left", CGRect(x: owner.minX - beyond, y: owner.minY,
                                width: owner.width + beyond, height: owner.height)),
                ("right", CGRect(x: owner.minX, y: owner.minY,
                                 width: owner.width + beyond, height: owner.height)),
                ("top", CGRect(x: owner.minX, y: owner.minY - beyond,
                               width: owner.width, height: owner.height + beyond)),
                ("bottom", CGRect(x: owner.minX, y: owner.minY,
                                  width: owner.width, height: owner.height + beyond)),
            ]
            var boundaries: [[String: Any]] = []
            for (edge, frame) in outside {
                let accepted = domOwnerContainsNativeFrame(frame, ownerFrame: owner, allowance: 2)
                XCTAssertFalse(accepted, "\(edge) beyond two points must fail")
                XCTExpectFailure("An oversized bound misses the \(edge) rejection", options: mutationOptions) {
                    XCTAssertFalse(self.domOwnerContainsNativeFrame(frame, ownerFrame: owner, allowance: 3),
                                   "owner-bound-mutant: \(edge) rejection")
                }
                boundaries.append(["edge": edge, "frame": NSCoder.string(for: frame), "accepted": accepted])
            }
            try record("t03-native-owner-boundary", [
                "ownerFrame": NSCoder.string(for: owner), "nativeFrame": NSCoder.string(for: measured),
                "bottomExcess": measured.maxY - owner.maxY,
                "oldOnePointAccepted": domOwnerContainsNativeFrame(measured, ownerFrame: owner, allowance: 1),
                "measuredAccepted": domOwnerContainsNativeFrame(measured, ownerFrame: owner, allowance: 2),
                "boundaries": boundaries,
            ])
        }
        let app = launch(route: "guard-structural")
        let result = try probeResult(of: app)
        let fixtures = try XCTUnwrap(result["guardFixtures"] as? [[String: Any]])
        XCTAssertEqual(fixtures.count, 14)
        try record("t03-guard-negative-fixtures", ["fixtures": fixtures])
        let positives = ["plain positive", "duplicate first", "duplicate second"]
        for fixture in fixtures {
            let name = try XCTUnwrap(fixture["name"] as? String)
            if fixture["accepted"] != nil {
                XCTAssertEqual(fixture["accepted"] as? Bool, true, name)
            } else if fixture["rejected"] != nil {
                XCTAssertEqual(fixture["rejected"] as? Bool, true, name)
            } else {
                XCTAssertEqual(fixture["passive"] as? Bool, positives.contains(name), name)
            }
        }
        app.terminate()
        let propertyApp = launch(route: "guard-global-property")
        let propertyResult = try probeResult(of: propertyApp)
        let propertyFixtures = try XCTUnwrap(propertyResult["guardFixtures"] as? [[String: Any]])
        XCTAssertEqual(propertyFixtures.count, 1)
        let property = try XCTUnwrap(propertyFixtures.first)
        try record("t03-guard-property-history", ["fixture": property])
        XCTAssertEqual(property["beforeValid"] as? Bool, true, "the fresh fixture starts with reviewed globals")
        XCTAssertEqual(property["handlerPreserved"] as? Bool, true, "the native setter retains handler identity")
        XCTAssertEqual(property["calls"] as? Int, 1, "the handler runs once and removal prevents a second call")
        XCTAssertEqual(property["installedValid"] as? Bool, false, "an assigned global property rejects")
        XCTAssertEqual(property["afterRemovalValid"] as? Bool, false, "removal cannot review a handler")
        XCTAssertEqual(property["rejected"] as? Bool, true, "removed global properties still reject every node")
        propertyApp.terminate()
    }

    func testBottomNavigationOcclusionRejectsLiveInteractiveLabelUnreachableAndNavigationOwners() throws {
        if UIDevice.current.userInterfaceIdiom == .pad {
            throw XCTSkip("iPad keeps navigation in the sidebar, so no text sits under a bottom bar")
        }
        let app = launch(route: "guard-occlusion")
        let result = try probeResult(of: app)
        let fixtures = try XCTUnwrap(result["guardFixtures"] as? [[String: Any]])
        XCTAssertEqual(fixtures.count, 1)
        try record("t03-occlusion-live-fixtures", ["fixtures": fixtures])
        let routeState = try freshPassiveState(of: app)
        func texts(_ label: String) -> [XCUIElement] {
            let query = app.webViews.firstMatch.staticTexts.matching(NSPredicate(format: "label == %@", label))
            _ = query.firstMatch.waitForExistence(timeout: 30)
            return query.allElementsBoundByIndex
        }
        var nativeFrames: [String: [String]] = [:]
        for label in ["Occ plain", "Occ click", "Occ label", "Occ nav", "Occ fixed"] {
            nativeFrames[label] = texts(label).map { NSCoder.string(for: $0.frame) }
        }
        try record("t03-occlusion-live-native", ["nativeFrames": nativeFrames,
                                                 "webFrame": NSCoder.string(for: app.webViews.firstMatch.frame)])
        let plain = texts("Occ plain")
        XCTAssertEqual(plain.count, 1, "the positive owner has one native text")
        XCTAssertTrue(try classifyBottomNavigationOcclusion(plain[0], in: app, routeState: routeState),
                      "plain passive reachable text under the bar classifies")
        let negatives: [(String, String, OcclusionMutant)] = [
            ("interactive owner", "Occ click", .ignoresPassivity),
            ("label-linked owner", "Occ label", .ignoresPassivity),
            ("unreachable owner", "Occ fixed", .ignoresReachability),
            ("navigation finding", "Occ nav", .ignoresNavigation),
        ]
        var outcomes: [[String: Any]] = []
        let previousContinuation = continueAfterFailure
        continueAfterFailure = true
        defer { continueAfterFailure = previousContinuation }
        let options = XCTExpectedFailure.Options()
        options.isStrict = true
        options.issueMatcher = { issue in
            issue.type == .assertionFailure && issue.compactDescription.contains("occlusion-mutant")
        }
        for (name, label, mutant) in negatives {
            let elements = texts(label)
            XCTAssertFalse(elements.isEmpty, "\(name) has native text to classify")
            var accepted: [Bool] = []
            for element in elements {
                accepted.append(try classifyBottomNavigationOcclusion(element, in: app, routeState: routeState))
            }
            XCTAssertFalse(accepted.contains(true), "\(name) must not be classified")
            // Measured on the iOS 18 iPhone SE at fd75442b: the native tree exposes the label's text
            // as part of a control, so the every-control-type exclusion rejects it before passivity
            // runs and a passivity mutant cannot be observed there. Only the label-linked case may
            // stop at that guard; the newest runtime still proves its passivity rejection.
            let controlOwned = elements.allSatisfy { nativeControlOwnsText(label: $0.label, frame: $0.frame, in: app) }
            if controlOwned {
                XCTAssertEqual(mutant, .ignoresPassivity, "\(name) must reach its own guard, not the control exclusion")
                XCTAssertEqual(label, "Occ label", "\(name) must reach its own guard, not the control exclusion")
                outcomes.append(["name": name, "label": label, "mutant": "\(mutant)",
                                 "nativeTexts": elements.count, "accepted": accepted,
                                 "rejectedBy": "native-control"])
                continue
            }
            XCTExpectFailure("Ignoring the \(name) evidence loses its rejection", options: options) {
                let mutated = elements.contains { element in
                    (try? self.classifyBottomNavigationOcclusion(
                        element, in: app, routeState: routeState, mutant: mutant)) ?? false
                }
                XCTAssertFalse(mutated, "occlusion-mutant: \(name)")
            }
            outcomes.append(["name": name, "label": label, "mutant": "\(mutant)",
                             "nativeTexts": elements.count, "accepted": accepted,
                             "rejectedBy": "\(mutant)"])
        }
        let after = try freshPassiveState(of: app)
        let beforeProof = try XCTUnwrap(routeState["guard"] as? [String: Any])
        let afterProof = try XCTUnwrap(after["guard"] as? [String: Any])
        let beforeEvidence = try XCTUnwrap(beforeProof["navigationOcclusions"] as? [String: Any])
        let afterEvidence = try XCTUnwrap(afterProof["navigationOcclusions"] as? [String: Any])
        XCTAssertEqual(after["href"] as? String, routeState["href"] as? String)
        XCTAssertEqual(afterProof["dom"] as? String, beforeProof["dom"] as? String)
        XCTAssertEqual((afterEvidence["scrollY"] as? NSNumber)?.doubleValue,
                       (beforeEvidence["scrollY"] as? NSNumber)?.doubleValue)
        try record("t03-occlusion-live-negatives", ["outcomes": outcomes])
        app.terminate()
    }

    func testPassiveGuardRejectsReviewedPointerdownThatChangesThePage() throws {
        let app = launch(route: "guard-reviewed-pointer")
        let result = try probeResult(of: app)
        let fixtures = try XCTUnwrap(result["guardFixtures"] as? [[String: Any]])
        let reviewed = try XCTUnwrap(fixtures.first { $0["name"] as? String == "reviewed pointerdown" })
        XCTAssertEqual(reviewed["open"] as? Bool, true, "the reviewed handler has an open menu to close")
        XCTAssertEqual(reviewed["globalValid"] as? Bool, true, "only reviewed page-wide handlers are present")
        XCTAssertEqual(reviewed["passive"] as? Bool, true, "the static proof alone accepts the text")
        let element = app.webViews.firstMatch.staticTexts.matching(
            NSPredicate(format: "label == %@", "Guard tap text")).firstMatch
        XCTAssertTrue(element.waitForExistence(timeout: 30))
        let before = try freshPassiveState(of: app)
        XCTAssertEqual((before["guard"] as? [String: Any])?["valid"] as? Bool, true)
        let accepted = try acceptPassiveFinding(element, in: app, routeState: before)
        XCTAssertFalse(accepted, "a reviewed pointerdown that closes a menu changes the page")
        let window = try XCTUnwrap(lastTapWindow, "the rejected tap recorded its mutation window")
        XCTAssertEqual(window["complete"] as? Bool, true, "the tap window kept every changing record")
        let diff = window["diff"] as? [[String: Any]] ?? []
        XCTAssertTrue(diff.contains {
            $0["type"] as? String == "attributes" && $0["attribute"] as? String == "open"
                && ($0["target"] as? String)?.hasSuffix("#home-updates") == true
                && $0["now"] is NSNull && $0["old"] as? String == ""
        }, "the tap-window diagnostic names the menu closing: \(diff)")
        let after = try freshPassiveState(of: app)
        let beforeDOM = try XCTUnwrap((before["guard"] as? [String: Any])?["dom"] as? String)
        let afterDOM = try XCTUnwrap((after["guard"] as? [String: Any])?["dom"] as? String)
        XCTAssertNotEqual(beforeDOM, afterDOM, "the native tap actually closed the menu")
        try record("t03-guard-reviewed-pointer", ["fixtures": fixtures, "before": before, "after": after])
        app.terminate()
        let mutantApp = launch(route: "guard-reviewed-pointer")
        _ = try probeResult(of: mutantApp)
        let mutantElement = mutantApp.webViews.firstMatch.staticTexts.matching(
            NSPredicate(format: "label == %@", "Guard tap text")).firstMatch
        XCTAssertTrue(mutantElement.waitForExistence(timeout: 30))
        let mutantBefore = try freshPassiveState(of: mutantApp)
        let previousContinuation = continueAfterFailure
        continueAfterFailure = true
        defer { continueAfterFailure = previousContinuation }
        let options = XCTExpectedFailure.Options()
        options.isStrict = true
        options.issueMatcher = { issue in
            issue.type == .assertionFailure && issue.compactDescription.contains("pointer-mutant")
        }
        XCTExpectFailure("Without the no-change comparison the reviewed pointerdown passes", options: options) {
            let mutated = (try? self.acceptPassiveFinding(
                mutantElement, in: mutantApp, routeState: mutantBefore, checksDOMUnchanged: false)) ?? false
            XCTAssertFalse(mutated, "pointer-mutant: reviewed pointerdown")
        }
        mutantApp.terminate()
    }

    func testPassiveGuardRejectsTooltipAndGlobalPointerDOMChangesAfterNativeTaps() throws {
        for route in ["guard-tooltip", "guard-global-pointer"] {
            let app = launch(route: route)
            _ = try probeResult(of: app)
            let element = app.webViews.firstMatch.staticTexts.matching(
                NSPredicate(format: "label == %@", "Guard tap text")).firstMatch
            XCTAssertTrue(element.waitForExistence(timeout: 30))
            let before = try freshPassiveState(of: app)
            if route == "guard-tooltip" {
                let accepted = try acceptPassiveFinding(element, in: app, routeState: before)
                XCTAssertFalse(accepted, "a tooltip-changing native tap is not passive")
            } else {
                let proof = try XCTUnwrap(before["guard"] as? [String: Any])
                XCTAssertEqual(proof["valid"] as? Bool, false, "an unknown global handler rejects every node")
                element.tap()
            }
            let after = try freshPassiveState(of: app)
            let beforeProof = try XCTUnwrap(before["guard"] as? [String: Any])
            let afterProof = try XCTUnwrap(after["guard"] as? [String: Any])
            let originalDOM = try XCTUnwrap(beforeProof["dom"] as? String)
            let changedDOM = try XCTUnwrap(afterProof["dom"] as? String)
            XCTAssertNotEqual(originalDOM, changedDOM, "the native tap actually changed the DOM, not a vacuous rejection")
            try record("t03-\(route)", ["before": before, "after": after])
            app.terminate()
        }
    }

    func testSearchLabelAndScopesMeetTargetsAndPassAuditAtDefaultAndLargestTextSizes() throws {
        let label = "Search Reading Lists, universes, series, creators and comics"
        let targetTypes = [XCUIElement.ElementType.button, .toggle, .switch].map(\.rawValue)
        func target(_ name: String, in app: XCUIApplication) -> XCUIElement {
            app.webViews.firstMatch.descendants(matching: .any).matching(NSPredicate(
                format: "label == %@ AND elementType IN %@", name, targetTypes)).firstMatch
        }
        for category in [UIContentSizeCategory.large, .accessibilityExtraExtraExtraLarge] {
            let app = launch(category: category, route: "search")
            _ = try probeResult(of: app)
            let field = app.searchFields[label].firstMatch
            XCTAssertTrue(field.waitForExistence(timeout: 30), "Search has a labeled field")
            revealNativeTarget(field, in: app)
            field.tap()
            field.typeText("Secret")
            let monitor = layoutMonitor(of: app)
            let shown = XCTNSPredicateExpectation(predicate: NSPredicate { object, _ in
                guard let monitor = object as? XCUIElement,
                      let state = layoutMetrics(from: monitor.label),
                      let scopes = state["searchScopes"] as? [String: Any] else { return false }
                return scopes["hidden"] as? Bool == false && scopes["chosen"] as? String == "top"
            }, object: monitor)
            XCTAssertEqual(XCTWaiter.wait(for: [shown], timeout: 30), .completed, "typing shows the scope dropdown with Top chosen")
            // iPhone's web input accessory offers Done; iPad shows no accessory and puts its own
            // hide key on the keyboard. Blurring through the page heading covers either if both move.
            let done = app.toolbars.buttons["Done"].firstMatch
            let hide = app.keyboards.buttons["Hide keyboard"].firstMatch
            let heading = app.webViews.firstMatch.staticTexts["Search"].firstMatch
            if done.waitForExistence(timeout: 3) {
                done.tap()
            } else if hide.exists && hide.isHittable {
                // On the iOS 27.2 iPad Simulator Search's hide key sat below the window, under a
                // keyboard 0 points high, and tapping the heading still blurred the box (#1446).
                hide.tap()
            } else {
                XCTAssertTrue(heading.waitForExistence(timeout: 5), "the Search heading is available to blur the box")
                heading.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
            }
            // Measured on iPad: at 1b8500cc the hide-key existence check took 0.1 s and the first
            // keyboard check 0.15 s. At d15fcb1f, on a slower runner whose core screens test took
            // 1571 s against 1343 s, they took 12.5 s and 4.2 s with two retries, and a 5-second
            // ceiling expired on that single keyboard check. This wait and the two preparation waits
            // below return as soon as their condition holds, so 15 seconds costs a passing run
            // nothing.
            let keyboardHidden = XCTNSPredicateExpectation(
                predicate: NSPredicate(format: "exists == false"), object: app.keyboards.firstMatch)
            XCTAssertEqual(XCTWaiter.wait(for: [keyboardHidden], timeout: 15), .completed, "the keyboard is dismissed before target measurements and the audit")
            let labelTarget = target(label, in: app)
            XCTAssertTrue(labelTarget.waitForExistence(timeout: 30), "the box label is a named native target")
            revealNativeTarget(labelTarget, in: app)
            XCTAssertGreaterThanOrEqual(labelTarget.frame.height, 44, "the box label is at least 44 points high")
            // The six scope buttons became one "Show results for" dropdown when every secondary
            // picker moved to a dropdown. Measured in the iPad tree of run 48042696535, iOS WebKit
            // exposes the select as Other, labelled by its caption and valued with the chosen scope,
            // 320x48; its caption's wrapper was a second Other with the same label, no value and 18
            // high, which run 48054590051's audit flagged as too small. The target script now names
            // the select itself and hides the caption from accessibility. The value pins the select
            // itself, which a pop-up button lookup never found.
            var frames: [String: String] = [:]
            let scopeName = "Show results for"
            let scopePicker = app.webViews.firstMatch.descendants(matching: .other).matching(NSPredicate(
                format: "label == %@ AND value == %@", scopeName, "Top")).firstMatch
            XCTAssertTrue(scopePicker.waitForExistence(timeout: 30), "the scope dropdown is a native target")
            revealNativeTarget(scopePicker, in: app)
            XCTAssertGreaterThanOrEqual(scopePicker.frame.width, 44, "the scope dropdown is at least 44 points wide")
            XCTAssertGreaterThanOrEqual(scopePicker.frame.height, 44, "the scope dropdown is at least 44 points high")
            frames[scopeName] = NSCoder.string(for: scopePicker.frame)
            XCTAssertEqual(app.webViews.firstMatch.staticTexts.matching(NSPredicate(format: "label == %@", scopeName)).count, 0,
                           "the scope caption is not a separate text target")
            let metrics = try XCTUnwrap(layoutMetrics(from: monitor.label))
            let viewport = try XCTUnwrap((metrics["viewportWidth"] as? NSNumber)?.doubleValue)
            let document = try XCTUnwrap((metrics["documentWidth"] as? NSNumber)?.doubleValue)
            XCTAssertEqual(document, viewport, "Search with scopes has no sideways overflow")
            let sources = app.webViews.firstMatch.links.matching(
                NSPredicate(format: "label BEGINSWITH %@", "Source of "))
            // Of the three Top Reading Lists for "Secret", Captain America (2025) Vol. 1 is Recap
            // Page's own, and the owner decided on 2026-12-12 at 23:08 to "hide all "Source: Recap
            // Page" credits." on these cards. The two from outside sites keep theirs.
            XCTAssertEqual(sources.count, 2, "the two Top Reading Lists from outside sites retain their source links")
            for source in sources.allElementsBoundByIndex {
                revealNativeTarget(source, in: app)
                XCTAssertEqual(app.staticTexts.matching(NSPredicate(format: "label == %@", source.label)).count, 0,
                               "a source link has no separate text target")
                XCTAssertGreaterThanOrEqual(source.frame.width, 44, "the source link is at least 44 points wide")
                XCTAssertGreaterThanOrEqual(source.frame.height, 44, "the source link is at least 44 points high")
            }
            XCTAssertEqual(app.webViews.firstMatch.staticTexts.matching(
                NSPredicate(format: "label == %@ OR label == %@", "Source:", "Sources:")).count, 0,
                           "the source prefix is not a separate text target beside its named link")
            let prepareAudit = app.webViews.firstMatch.buttons["Prepare Search audit"].firstMatch
            XCTAssertTrue(prepareAudit.waitForExistence(timeout: 15), "the test-only focus release is available")
            prepareAudit.tap()
            let preparationRemoved = XCTNSPredicateExpectation(
                predicate: NSPredicate(format: "exists == false"), object: prepareAudit)
            let removalResult = XCTWaiter.wait(for: [preparationRemoved], timeout: 15)
            let beforeProof = try freshPassiveState(of: app)
            XCTAssertEqual(beforeProof["searchAuditPrepared"] as? Bool, true,
                           "the page-side preparation click handler ran")
            XCTAssertEqual(removalResult, .completed,
                           "the page handled preparation but the accessibility tree still exposes its removed target")
            XCTAssertEqual(beforeProof["focusIsControl"] as? Bool, false,
                           "passive-text proofs do not begin with a focused input or control")
            let guardState = try XCTUnwrap(beforeProof["guard"] as? [String: Any])
            let scrollY = try XCTUnwrap((guardState["scrollY"] as? NSNumber)?.doubleValue)
            XCTAssertEqual(scrollY, 0,
                           "Search audit preparation returns the document to the top")
            let viewportState = try XCTUnwrap(guardState["viewport"] as? [String: Any])
            let visual = try XCTUnwrap(viewportState["visual"] as? [String: Any])
            let offsetTop = try XCTUnwrap((visual["offsetTop"] as? NSNumber)?.doubleValue)
            XCTAssertEqual(offsetTop, 0,
                           "Search audit preparation leaves no visual viewport offset")
            let scale = try XCTUnwrap((visual["scale"] as? NSNumber)?.doubleValue)
            XCTAssertEqual(scale, 1, accuracy: 0.001,
                           "Search does not leave the page zoomed after typing and dismissing the keyboard")
            let acceptedTexts = try verifyPassiveAuditTexts(in: app, homeVisible: false)
            try performAccessibilityAudit(of: app, allowsPassiveGuard: true)
            try record("t03-search-scopes-\(category.rawValue)", [
                "metrics": metrics, "label": NSCoder.string(for: labelTarget.frame), "scopes": frames,
                "audit": "passed", "reviewedPassiveCases": acceptedTexts.map(\.label),
            ])
            capture(app, named: "t03-search-scopes-\(category.rawValue)")
            app.terminate()
        }
    }

    func testEditableFieldsLeaveNoFocusZoomAfterTypingAndDismissal() throws {
        // At 14px, iPhone WebKit zoomed the page to 16/14 on focus and kept it after the keyboard
        // closed (#1240, #1244). One launch per field covers a textarea, a URL field and both
        // fields of the shared question dialog. The unmeasured select is tracked separately in #1259.
        let fieldTypes = [XCUIElement.ElementType.textField, .textView, .searchField, .secureTextField].map(\.rawValue)
        let cases = [
            ("field-import", "Reading List"),
            ("field-manual", "marvel.com comic details address"),
            ("field-name", "List name"),
            ("field-note", "Note"),
        ]
        for (route, label) in cases {
            let app = launch(route: route)
            _ = try probeResult(of: app)
            let field = app.webViews.firstMatch.descendants(matching: .any).matching(
                NSPredicate(format: "label == %@ AND elementType IN %@", label, fieldTypes)).firstMatch
            XCTAssertTrue(field.waitForExistence(timeout: 30), "\(route) has a control labeled \(label)")
            revealNativeTarget(field, in: app)
            field.tap()
            let done = app.toolbars.buttons["Done"].firstMatch
            let hide = app.keyboards.buttons["Hide keyboard"].firstMatch
            field.typeText("Secret")
            // iPhone's input accessory offers Done and iPad's keyboard has its own hide key; a
            // simulator using a hardware keyboard shows neither and has nothing to dismiss.
            let keyboard = app.keyboards.firstMatch
            var keyboardDrawn = true
            if done.waitForExistence(timeout: 3) {
                done.tap()
            } else if hide.exists && hide.isHittable {
                hide.tap()
            } else if keyboard.exists,
                      !softwareKeyboardIsDrawn(keyboard.frame, in: app.windows.firstMatch.frame) {
                keyboardDrawn = false
                try record("t03-field-keyboard-not-drawn-\(route)", [
                    "keyboard": NSCoder.string(for: keyboard.frame),
                    "window": NSCoder.string(for: app.windows.firstMatch.frame),
                    "hide": hide.exists ? NSCoder.string(for: hide.frame) : "absent",
                ])
            }
            if keyboardDrawn {
                let keyboardHidden = XCTNSPredicateExpectation(
                    predicate: NSPredicate(format: "exists == false"), object: keyboard)
                XCTAssertEqual(XCTWaiter.wait(for: [keyboardHidden], timeout: 15), .completed, "\(route) dismisses the keyboard")
            }
            // The monitor refreshes every 100 ms on these routes, so a zoom that outlives the
            // keyboard stays visible to this wait rather than depending on a resize event.
            let monitor = layoutMonitor(of: app)
            let unzoomed = XCTNSPredicateExpectation(predicate: NSPredicate { object, _ in
                guard let monitor = object as? XCUIElement,
                      let state = layoutMetrics(from: monitor.label),
                      let scale = (state["visualScale"] as? NSNumber)?.doubleValue,
                      let count = (state["focusCount"] as? NSNumber)?.intValue,
                      count > 0 else { return false }
                return abs(scale - 1) < 0.001
            }, object: monitor)
            let settled = XCTWaiter.wait(for: [unzoomed], timeout: 15)
            let metrics = try XCTUnwrap(layoutMetrics(from: monitor.label))
            let scale = try XCTUnwrap((metrics["visualScale"] as? NSNumber)?.doubleValue)
            let count = try XCTUnwrap((metrics["focusCount"] as? NSNumber)?.intValue)
            XCTAssertGreaterThan(count, 0, "\(route) actually received focus")
            XCTAssertEqual(settled, .completed, "\(route) waited for an unzoomed sample")
            XCTAssertEqual(scale, 1, accuracy: 0.001,
                           "\(route) does not leave the page zoomed after typing and dismissing the keyboard")
            try record("t03-field-zoom-\(route)", ["metrics": metrics])
            app.terminate()
        }
    }

    func testThemeSelectReceivesNativeFocusAndLeavesNoZoomAfterDismissal() throws {
        let app = launch(route: "theme-select")
        _ = try probeResult(of: app)
        let monitor = layoutMonitor(of: app)
        let before = try XCTUnwrap(layoutMetrics(from: monitor.label))
        try record("t03-theme-select-before", ["metrics": before])
        let initialScale = try XCTUnwrap((before["visualScale"] as? NSNumber)?.doubleValue)
        XCTAssertEqual(initialScale, 1, accuracy: 0.001, "page coordinates match the native web view")
        let select = try XCTUnwrap(before["themeSelect"] as? [String: Any])
        let rect = try XCTUnwrap(select["rect"] as? [String: Any])
        let x = CGFloat(try XCTUnwrap((rect["x"] as? NSNumber)?.doubleValue))
        let y = CGFloat(try XCTUnwrap((rect["y"] as? NSNumber)?.doubleValue))
        let width = CGFloat(try XCTUnwrap((rect["width"] as? NSNumber)?.doubleValue))
        let height = CGFloat(try XCTUnwrap((rect["height"] as? NSNumber)?.doubleValue))
        let webView = app.webViews.firstMatch
        let point = CGPoint(x: x + width / 2, y: y + height / 2)
        XCTAssertGreaterThan(width, 0)
        XCTAssertGreaterThan(height, 0)
        XCTAssertTrue(CGRect(origin: .zero, size: webView.frame.size).contains(point),
                      "the theme select is inside the web view")
        // The native label lookup failed hittability on both iPhone and iPad; the focus counter
        // below proves whether a tap at the select's live page position reached it.
        webView.coordinate(withNormalizedOffset: .zero)
            .withOffset(CGVector(dx: point.x, dy: point.y)).tap()
        let picker = app.pickerWheels.firstMatch
        let light = app.descendants(matching: .any).matching(
            NSPredicate(format: "label == %@", "Light")).firstMatch
        // Focus zoom, if any, starts while the picker is open, so record that sample too.
        Thread.sleep(forTimeInterval: 1)
        try record("t03-theme-select-open", ["metrics": layoutMetrics(from: layoutMonitor(of: app).label) ?? [:]])
        if picker.waitForExistence(timeout: 3) {
            picker.adjust(toPickerWheelValue: "Light")
        } else if light.waitForExistence(timeout: 3) {
            light.tap()
        } else {
            try record("t03-theme-select-picker-missing", ["tree": app.debugDescription])
            XCTFail("native focus presents a selectable theme picker")
        }
        let done = app.toolbars.buttons["Done"].firstMatch
        if done.waitForExistence(timeout: 3) { done.tap() }
        let dismissed = XCTNSPredicateExpectation(predicate: NSPredicate { object, _ in
            guard let element = object as? XCUIElement,
                  let state = layoutMetrics(from: element.label),
                  let count = (state["focusCount"] as? NSNumber)?.intValue,
                  let select = state["themeSelect"] as? [String: Any] else { return false }
            return count > 0 && select["value"] as? String == "light"
        }, object: monitor)
        XCTAssertEqual(XCTWaiter.wait(for: [dismissed], timeout: 15), .completed,
                       "the native picker changes the theme")
        let pickerGone = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"), object: picker)
        XCTAssertEqual(XCTWaiter.wait(for: [pickerGone], timeout: 15), .completed, "the native picker is dismissed")
        Thread.sleep(forTimeInterval: 1)
        let after = try XCTUnwrap(layoutMetrics(from: monitor.label))
        try record("t03-theme-select-after", ["metrics": after, "nativeLabel": "page position"])
        let count = try XCTUnwrap((after["focusCount"] as? NSNumber)?.intValue)
        XCTAssertGreaterThan(count, 0, "the theme select actually received native focus")
        let scale = try XCTUnwrap((after["visualScale"] as? NSNumber)?.doubleValue)
        XCTAssertEqual(scale, 1, accuracy: 0.001, "the theme picker does not leave the page zoomed")
        app.terminate()
    }

    func testExploreTitlesStayLargerThanLabelsAtDefaultAndLargestTextSizes() throws {
        for category in [UIContentSizeCategory.large, .accessibilityExtraExtraExtraLarge] {
            let app = launch(category: category, route: "explore")
            let result = try probeResult(of: app)
            let screens = try XCTUnwrap(result["screens"] as? [[String: Any]])
            let screen = try XCTUnwrap(screens.first)
            let cards = try XCTUnwrap(screen["exploreCards"] as? [[String: Any]])
            XCTAssertFalse(cards.isEmpty, "the Home fixture contains Explore cards")
            for card in cards {
                let title = try XCTUnwrap((card["titleSize"] as? NSNumber)?.doubleValue)
                let label = try XCTUnwrap((card["labelSize"] as? NSNumber)?.doubleValue)
                XCTAssertGreaterThan(title, label, "each Explore title stays larger than its label")
            }
            try record("t03-explore-hierarchy-\(category.rawValue)", ["cards": cards])
            app.terminate()
        }
    }

    func testReadSheetPassesAccessibilityAuditAtDefaultAndLargestTextSizes() throws {
        for category in [UIContentSizeCategory.large, .accessibilityExtraExtraExtraLarge] {
            let app = launch(category: category, readHandoffTest: true, blankReadSheetBackground: true)
            _ = try probeResult(of: app)
            let openRead = app.buttons["Open Read test"]
            XCTAssertTrue(openRead.waitForExistence(timeout: 30), "the Debug-only Read opener is visible")
            openRead.tap()
            XCTAssertTrue(app.buttons["ios-read-sheet-close"].waitForExistence(timeout: 30), "the Read sheet is presented")
            waitForReadSheetPresentation(app)
            let styleProbe = try readSheetStyleProbe(of: app)
            try record("t03-read-sheet-style-\(category.rawValue)", styleProbe)
            let links = try XCTUnwrap(styleProbe["links"] as? [[String: Any]])
            XCTAssertTrue(
                links.contains {
                    ($0["href"] as? String)?.hasSuffix("/ios/launcher.css") == true
                        && ($0["loaded"] as? Bool) == true
                },
                "the iOS launcher stylesheet loads in the Read sheet: \(styleProbe)")
            let stylesheets = try XCTUnwrap(styleProbe["stylesheets"] as? [[String: Any]])
            let launcherSheet = try XCTUnwrap(
                stylesheets.first { ($0["href"] as? String)?.hasSuffix("/ios/launcher.css") == true },
                "the Read sheet exposes its iOS launcher stylesheet")
            let rules = try XCTUnwrap(launcherSheet["rules"] as? [[String: Any]])
            XCTAssertTrue(
                rules.contains { ($0["selector"] as? String)?.contains("#fallback") == true },
                "the launcher stylesheet contains the target rule")
            let manualLink = app.links.matching(
                NSPredicate(format: "label == %@", "Continue manually")).firstMatch
            XCTAssertTrue(manualLink.waitForExistence(timeout: 30), "the manual Read link is present for target measurement")
            XCTAssertFalse(app.staticTexts["Continue manually"].exists, "the manual link has no separate text target")
            XCTAssertGreaterThanOrEqual(manualLink.frame.height, 48, "the native manual link target is at least 48 points high")
            let elements = try XCTUnwrap(styleProbe["elements"] as? [String: [String: Any]])
            let returnLink = app.links["Back to Recap Page"].firstMatch
            XCTAssertTrue(returnLink.waitForExistence(timeout: 30), "the return link is present")
            XCTAssertFalse(app.staticTexts["Back to Recap Page"].exists, "the return link has no separate text target")
            XCTAssertGreaterThanOrEqual(returnLink.frame.height, 48, "the native return link target is at least 48 points high")
            for id in ["fallback", "return"] {
                let element = try XCTUnwrap(elements[id], "the Read launcher contains #\(id)")
                XCTAssertEqual(element["exists"] as? Bool, true, "#\(id) is present")
                XCTAssertGreaterThanOrEqual(
                    try XCTUnwrap(element["height"] as? Double),
                    48,
                    "#\(id) has a 48-point hit region")
                let computed = try XCTUnwrap(element["computed"] as? [String: Any])
                XCTAssertEqual(computed["minHeight"] as? String, "48px", "#\(id) uses the iOS target token")
                XCTAssertEqual(computed["lineHeight"] as? String, "48px", "#\(id) text fills its target")
                let matchingRules = try XCTUnwrap(element["matchingRules"] as? [[String: Any]])
                XCTAssertTrue(
                    matchingRules.contains { ($0["href"] as? String)?.hasSuffix("/ios/launcher.css") == true },
                    "#\(id) matches an iOS launcher rule")
            }
            try assertReadSheetBackgroundBlanked(in: app)
            try performAccessibilityAudit(of: app)
            try record("t03-accessibility-\(category.rawValue)-read-sheet", ["audit": "passed", "category": category.rawValue])
            capture(app, named: "t03-read-sheet-\(category.rawValue)")
            let closeRecorder = app.staticTexts["ios-handoff-recorder"]
            let close = app.buttons["ios-read-sheet-close"]
            let closeReady = XCTNSPredicateExpectation(
                predicate: NSPredicate(format: "exists == true AND hittable == true"), object: close)
            XCTAssertEqual(XCTWaiter.wait(for: [closeReady], timeout: 30), .completed)
            try record("t03-read-close-before-\(category.rawValue)", [
                "exists": close.exists, "hittable": close.isHittable,
                "frame": NSCoder.string(for: close.frame), "events": closeRecorder.label,
            ])
            close.tap()
            let sheetClosed = XCTNSPredicateExpectation(
                predicate: NSPredicate(format: "exists == false"),
                object: app.buttons["ios-read-sheet-close"])
            let closeResult = XCTWaiter.wait(for: [sheetClosed], timeout: 30)
            let closeEvents = closeRecorder.label
            try record("t03-read-close-\(category.rawValue)", ["events": closeEvents])
            XCTAssertEqual(closeResult, .completed, "closing Read dismisses its sheet; close recorder: \(closeEvents)")
            XCTAssertTrue(app.webViews.firstMatch.waitForExistence(timeout: 30), "the app web view remains after closing Read")
            app.terminate()
        }
    }

    func testRotationAndKeyboardKeepSearchUsableWithinTheWindow() throws {
        let app = launch(route: "issue-search")
        let result = try probeResult(of: app)
        let initialInsets = try XCTUnwrap((result["safeInsets"] as? [NSNumber])?.map(\.doubleValue))
        XCTAssertTrue(initialInsets.allSatisfy { $0 >= 0 })
        let window = app.windows.firstMatch
        let webView = app.webViews.firstMatch
        XCTAssertTrue(webView.waitForExistence(timeout: 30))

        let initialFrame = webView.frame
        XCTAssertGreaterThan(initialFrame.height, initialFrame.width, "Search starts in portrait")
        XCUIDevice.shared.orientation = .landscapeLeft
        let landscape = XCTNSPredicateExpectation(
            predicate: NSPredicate { _, _ in
                let frame = webView.frame
                return frame.width > frame.height
            },
            object: webView)
        XCTAssertEqual(XCTWaiter.wait(for: [landscape], timeout: 30), .completed, "the window reflows to landscape")
        XCTAssertGreaterThanOrEqual(webView.frame.minX, window.frame.minX)
        XCTAssertLessThanOrEqual(webView.frame.maxX, window.frame.maxX)
        XCTAssertLessThanOrEqual(webView.frame.maxY, window.frame.maxY)
        let monitor = layoutMonitor(of: app)
        XCTAssertTrue(monitor.waitForExistence(timeout: 30))
        let current = try XCTUnwrap(layoutMetrics(from: monitor.label), monitor.label)
        let documentWidth = try XCTUnwrap((current["documentWidth"] as? NSNumber)?.doubleValue)
        let viewportWidth = try XCTUnwrap((current["viewportWidth"] as? NSNumber)?.doubleValue)
        XCTAssertLessThanOrEqual(documentWidth, viewportWidth, "landscape has no horizontal page overflow")
        capture(app, named: "t03-landscape-search")

        let searchField = app.searchFields["Search Reading Lists, universes, series, creators and comics"].firstMatch
        XCTAssertTrue(searchField.waitForExistence(timeout: 30), "Search has a labeled field")
        searchField.tap()
        searchField.typeText("Secret")
        let keyboard = app.keyboards.firstMatch
        XCTAssertTrue(keyboard.waitForExistence(timeout: 30), "the system keyboard is visible")
        XCTAssertLessThanOrEqual(searchField.frame.maxY, keyboard.frame.minY, "the focused search field stays above the keyboard")
        XCTAssertLessThanOrEqual(searchField.frame.maxX, window.frame.maxX)
        capture(app, named: "t03-search-keyboard")

        XCUIDevice.shared.orientation = .portrait
        app.terminate()
    }

    private func layoutMonitor(of app: XCUIApplication) -> XCUIElement {
        app.descendants(matching: .any)
            .matching(NSPredicate(format: "label BEGINSWITH %@", "recap-layout-probe "))
            .firstMatch
    }

    private func moreToggle(of app: XCUIApplication) -> XCUIElement {
        let more = NSPredicate(format: "label == %@ OR identifier == %@", "More", "btn-rail-toggle")
        return app.descendants(matching: .any).matching(more).firstMatch
    }

    private func readSheetStyleProbe(of app: XCUIApplication) throws -> [String: Any] {
        let recorder = app.staticTexts["ios-handoff-recorder"]
        XCTAssertTrue(recorder.waitForExistence(timeout: 30), "the Read-sheet recorder appeared")
        let probeReady = XCTNSPredicateExpectation(
            predicate: NSPredicate { object, _ in
                guard let element = object as? XCUIElement,
                      let data = element.label.data(using: .utf8),
                      let record = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return false }
                return record["readSheetStyleProbe"] != nil
            },
            object: recorder)
        XCTAssertEqual(
            XCTWaiter.wait(for: [probeReady], timeout: 30),
            .completed,
            "the Read sheet recorded its stylesheet probe; recorder: \(recorder.label)")
        let data = try XCTUnwrap(recorder.label.data(using: .utf8))
        let record = try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
        let probe = try XCTUnwrap(record["readSheetStyleProbe"] as? [String: Any])
        XCTAssertNil(probe["error"], String(describing: probe))
        return probe
    }

    // The app drawn around the inset iPad sheet is blanked for this audit (see
    // DebugSupport.blanksReadSheetBackground). Refuse to audit unless the blanking took effect, hid
    // every drawn text behind the sheet, and left the sheet's mark and content visible, so the sheet
    // is audited exactly as a reader sees it.
    private func assertReadSheetBackgroundBlanked(in app: XCUIApplication) throws {
        let recorder = app.staticTexts["ios-handoff-recorder"]
        let checks: (XCUIElement) -> [String: Any]? = { element in
            guard let data = element.label.data(using: .utf8),
                  let record = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
            return record["readSheetBackgroundChecks"] as? [String: Any]
        }
        let ready = XCTNSPredicateExpectation(predicate: NSPredicate { object, _ in
            guard let element = object as? XCUIElement, let value = checks(element) else { return false }
            return value["main"] != nil && value["sheet"] != nil
        }, object: recorder)
        XCTAssertEqual(XCTWaiter.wait(for: [ready], timeout: 30), .completed,
                       "both pages reported the background check; recorder: \(recorder.label)")
        let value = try XCTUnwrap(checks(recorder))
        try record("t03-read-sheet-background", value)
        let main = try XCTUnwrap(value["main"] as? [String: Any], "main page check: \(value)")
        let sheet = try XCTUnwrap(value["sheet"] as? [String: Any], "sheet page check: \(value)")
        XCTAssertNil(main["error"], "main page check: \(main)")
        XCTAssertNil(sheet["error"], "sheet page check: \(sheet)")
        let state = try XCTUnwrap(main["state"] as? [String: Any], "the blanking script ran: \(main)")
        XCTAssertEqual((state["errors"] as? [String])?.isEmpty, true, "the blanking rule applied: \(state)")
        XCTAssertEqual(main["body"] as? String, "hidden", "the app behind the sheet is blanked: \(main)")
        XCTAssertGreaterThan(main["drawnTexts"] as? Int ?? 0, 0, "the main page had text to blank: \(main)")
        XCTAssertEqual(main["visibleTexts"] as? Int, 0, "no text behind the sheet stays visible: \(main)")
        XCTAssertEqual(sheet["mark"] as? String, "visible", "the sheet's mark is untouched: \(sheet)")
        let untouched = try XCTUnwrap(sheet["untouched"] as? [String: String], "sheet content check: \(sheet)")
        for id in ["h", "p", "fallback", "return"] {
            XCTAssertEqual(untouched[id], "visible", "the sheet's #\(id) is untouched: \(sheet)")
        }
    }

    private func waitForReadSheetPresentation(_ app: XCUIApplication) {
        let recorder = app.staticTexts["ios-handoff-recorder"]
        XCTAssertTrue(recorder.waitForExistence(timeout: 30), "the presentation recorder appeared")
        let presented = XCTNSPredicateExpectation(
            predicate: NSPredicate { object, _ in
                guard let element = object as? XCUIElement,
                      let data = element.label.data(using: .utf8),
                      let record = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return false }
                return (record["presentations"] as? Int ?? 0) > 0
            },
            object: recorder)
        XCTAssertEqual(
            XCTWaiter.wait(for: [presented], timeout: 30),
            .completed,
            "UIKit completed presenting the Read sheet")
    }

    func testWindowReflowsAcrossSupportedOrientations() throws {
        let app = launch(route: "home")
        _ = try probeResult(of: app)
        let window = app.windows.firstMatch
        let webView = app.webViews.firstMatch
        XCTAssertTrue(webView.waitForExistence(timeout: 30))
        let isIPad = min(window.frame.width, window.frame.height) >= 700
        let orientations: [UIDeviceOrientation] = isIPad
            ? [.landscapeLeft, .portraitUpsideDown, .landscapeRight, .portrait]
            : [.landscapeLeft, .portrait]

        for orientation in orientations {
            XCUIDevice.shared.orientation = orientation
            let frameSettled = XCTNSPredicateExpectation(
                predicate: NSPredicate { _, _ in
                    let frame = webView.frame
                    guard frame.width > 0, frame.height > 0 else { return false }
                    return orientation.isLandscape ? frame.width > frame.height : frame.height > frame.width
                },
                object: webView)
            XCTAssertEqual(XCTWaiter.wait(for: [frameSettled], timeout: 30), .completed, "orientation \(orientation.rawValue) has a nonzero page window")
            XCTAssertGreaterThanOrEqual(webView.frame.minX, window.frame.minX)
            XCTAssertLessThanOrEqual(webView.frame.maxX, window.frame.maxX)
            XCTAssertLessThanOrEqual(webView.frame.maxY, window.frame.maxY)

            let monitor = layoutMonitor(of: app)
            let settled = XCTNSPredicateExpectation(
                predicate: NSPredicate { object, _ in
                    guard let element = object as? XCUIElement,
                          let metrics = layoutMetrics(from: element.label),
                          let width = (metrics["viewportWidth"] as? NSNumber)?.doubleValue,
                          let documentWidth = (metrics["documentWidth"] as? NSNumber)?.doubleValue else { return false }
                    return width > 0 && documentWidth <= width
                },
                object: monitor)
            XCTAssertEqual(
                XCTWaiter.wait(for: [settled], timeout: 30),
                .completed,
                "orientation \(orientation.rawValue) has no horizontal overflow; metrics: \(monitor.label)")
        }

        capture(app, named: "t03-final-orientation")
        XCUIDevice.shared.orientation = .portrait
        app.terminate()
    }

    func testSEPrivacyScrollDiagnostic() throws {
        guard ProcessInfo.processInfo.environment["RECAP_RUN_SE_SCROLL_DIAGNOSTIC"] == "1" else {
            throw XCTSkip("The SE privacy scroll diagnostic runs only from its dedicated workflow.")
        }
        let expected = "Your reading progress is saved privately in this app, and Recap Page sends it only to your own iCloud, if you turn on cloud backup below."
        let app = launch(category: .accessibilityExtraExtraExtraLarge, route: "all")

        func stage(_ name: String, _ details: [String: Any]) throws {
            capture(app, named: "se-scroll-\(name)")
            let tree = XCTAttachment(string: app.debugDescription)
            tree.name = "se-scroll-\(name)-hierarchy.txt"
            tree.lifetime = .keepAlways
            add(tree)
            try record("se-scroll-\(name)", details)
        }

        func stop(_ reason: String) throws {
            try stage("inconclusive", ["reason": reason])
            XCTFail("SE scroll diagnostic is inconclusive: \(reason)")
        }

        let probe = app.staticTexts["recap-probe-result"]
        let appeared = probe.waitForExistence(timeout: 240)
        var probeFinished = false
        if appeared {
            let ready = XCTNSPredicateExpectation(
                predicate: NSPredicate(format: "label != %@", "pending"), object: probe)
            probeFinished = XCTWaiter.wait(for: [ready], timeout: 240) == .completed
        }
        try stage("launch", ["probeAppeared": appeared, "probeFinished": probeFinished,
                             "probeLabel": appeared ? probe.label : "unavailable"])
        guard appeared, probeFinished, !probe.label.hasPrefix("error:") else {
            try stop("seeded layout probe did not finish")
            return
        }

        let link = app.links.matching(identifier: "Backup & settings").firstMatch
        if !link.isHittable {
            let toggle = moreToggle(of: app)
            let available = toggle.waitForExistence(timeout: 30) && toggle.isHittable
            try stage("navigation", ["moreAvailable": available])
            guard available else {
                try stop("More navigation is unavailable")
                return
            }
            toggle.tap()
        }
        let linkAvailable = link.waitForExistence(timeout: 30) && link.isHittable
        try stage("data-link", ["available": linkAvailable])
        guard linkAvailable else {
            try stop("Backup & settings navigation is unavailable")
            return
        }
        link.tap()

        let monitor = app.descendants(matching: .any).matching(
            NSPredicate(format: "label BEGINSWITH %@", "recap-passive-probe ")).firstMatch
        let monitorAvailable = monitor.waitForExistence(timeout: 30)
        try stage("monitor", ["available": monitorAvailable,
                              "label": monitorAvailable ? monitor.label : "unavailable"])
        guard monitorAvailable else {
            try stop("passive monitor is unavailable")
            return
        }

        func signature(_ state: [String: Any]) -> Data? {
            guard state["view"] as? String == "view-data",
                  let href = state["href"] as? String,
                  let url = URL(string: href),
                  url.fragment?.split(separator: "/").first == "data",
                  let guardState = state["guard"] as? [String: Any],
                  guardState["valid"] as? Bool == true,
                  let x = guardState["scrollX"], let y = guardState["scrollY"],
                  let viewport = guardState["viewport"] as? [String: Any],
                  let navigation = guardState["navigationState"] as? [String: Any],
                  let dragProbes = guardState["dragProbes"] as? [[String: Any]],
                  let owners = guardState["privacyOwners"] as? [[String: Any]],
                  owners.count == 1, owners[0]["label"] as? String == expected,
                  let rect = owners[0]["rect"],
                  let samples = owners[0]["samples"] as? [[String: Any]], !samples.isEmpty else { return nil }
            return try? JSONSerialization.data(withJSONObject: [
                "href": href, "x": x, "y": y, "viewport": viewport,
                "navigation": navigation, "owner": rect, "dragProbes": dragProbes,
            ], options: [.sortedKeys])
        }

        func settled(after minimumTick: Int) -> ([String: Any]?, Bool) {
            var previous: Data?
            var lastTick = minimumTick
            var matching = 0
            let ready = XCTNSPredicateExpectation(predicate: NSPredicate { object, _ in
                guard let element = object as? XCUIElement,
                      let state = layoutMetrics(from: element.label, prefix: "recap-passive-probe "),
                      let tick = state["tick"] as? Int, tick > lastTick,
                      let current = signature(state) else { return false }
                lastTick = tick
                matching = current == previous ? matching + 1 : 0
                previous = current
                return matching >= 1
            }, object: monitor)
            let completed = XCTWaiter.wait(for: [ready], timeout: 30) == .completed
            return (layoutMetrics(from: monitor.label, prefix: "recap-passive-probe "), completed)
        }

        let web = app.webViews.firstMatch
        let native = web.staticTexts.matching(NSPredicate(format: "label == %@", expected))
        var lastTick = -1

        func observation(_ name: String, gesture: [String: Any]) throws -> [String: Any]? {
            let (before, beforeSettled) = settled(after: lastTick)
            let count = native.count
            var nativeInfo: [String: Any] = ["count": count, "tree": web.debugDescription,
                                              "webFrame": NSCoder.string(for: web.frame)]
            if count > 0 {
                let element = native.firstMatch
                nativeInfo["label"] = element.label
                nativeInfo["frame"] = NSCoder.string(for: element.frame)
                nativeInfo["hittable"] = element.isHittable
                nativeInfo["description"] = element.debugDescription
            }
            capture(app, named: "se-scroll-\(name)")
            let beforeTick = before?["tick"] as? Int ?? lastTick
            let (after, afterSettled) = settled(after: beforeTick)
            let matched = beforeSettled && afterSettled && before.flatMap(signature) != nil
                && before.flatMap(signature) == after.flatMap(signature)
            lastTick = after?["tick"] as? Int ?? beforeTick
            let payload: [String: Any] = [
                "gesture": gesture, "before": before.map { $0 as Any } ?? NSNull(),
                "after": after.map { $0 as Any } ?? NSNull(),
                "beforeSettled": beforeSettled, "afterSettled": afterSettled,
                "matched": matched, "native": nativeInfo,
                "category": UIContentSizeCategory.accessibilityExtraExtraExtraLarge.rawValue,
                "seed": "all",
            ]
            let afterGuard = after?["guard"] as? [String: Any] ?? [:]
            try record("se-scroll-\(name)", payload, summary: [
                "gesture": gesture, "matched": matched, "nativeCount": count,
                "nativeFrame": nativeInfo["frame"] ?? NSNull(),
                "nativeHittable": nativeInfo["hittable"] ?? NSNull(),
                "webFrame": nativeInfo["webFrame"] ?? NSNull(),
                "view": after?["view"] ?? NSNull(), "href": after?["href"] ?? NSNull(),
                "guardValid": afterGuard["valid"] ?? NSNull(),
                "beforeTick": beforeTick, "afterTick": lastTick,
                "scrollY": afterGuard["scrollY"] ?? NSNull(),
                "viewport": afterGuard["viewport"] ?? NSNull(),
                "navigation": afterGuard["navigationState"] ?? NSNull(),
                "dragProbes": afterGuard["dragProbes"] ?? NSNull(),
                "privacyOwners": afterGuard["privacyOwners"] ?? NSNull(),
            ])
            return matched ? payload : nil
        }

        guard let initial = try observation("initial", gesture: ["direction": "none"]) else {
            try stop("initial Data state or native/WebKit handshake is unavailable")
            return
        }
        var observations = [initial]
        for (index, direction) in ["down", "down", "down", "up", "up", "up"].enumerated() {
            guard let priorState = observations.last?["after"] as? [String: Any],
                  let priorGuard = priorState["guard"] as? [String: Any],
                  let dragProbes = priorGuard["dragProbes"] as? [[String: Any]],
                  dragProbes.count == 2,
                  dragProbes.allSatisfy({ $0["hit"] is [String: Any]
                      && $0["interactive"] as? Bool == false && $0["navigation"] as? Bool == false
                      && ($0["xFraction"] as? Double) != nil && ($0["yFraction"] as? Double) != nil }) else {
                try stop("the intended drag endpoints are not confirmed noninteractive")
                return
            }
            let upper = dragProbes[0]
            let lower = dragProbes[1]
            let startProbe = direction == "down" ? lower : upper
            let endProbe = direction == "down" ? upper : lower
            guard let startX = startProbe["xFraction"] as? Double,
                  let startY = startProbe["yFraction"] as? Double,
                  let endX = endProbe["xFraction"] as? Double,
                  let endY = endProbe["yFraction"] as? Double else {
                try stop("the safe drag endpoint coordinates are malformed")
                return
            }
            let start = web.coordinate(withNormalizedOffset: CGVector(dx: CGFloat(startX), dy: CGFloat(startY)))
            let end = web.coordinate(withNormalizedOffset: CGVector(dx: CGFloat(endX), dy: CGFloat(endY)))
            start.press(forDuration: 0.1, thenDragTo: end)
            guard let sample = try observation("gesture-\(index + 1)", gesture: [
                "direction": direction, "startX": startX, "startY": startY, "endX": endX, "endY": endY,
            ]) else {
                try stop("gesture \(index + 1) did not yield matched stable observations")
                return
            }
            observations.append(sample)
        }

        var positions: [Double] = []
        var fragmentIDs = Set<String>()
        var coveredIDs = Set<String>()
        var sawNative = false
        var duplicateNative = false
        for sample in observations {
            guard let state = sample["after"] as? [String: Any],
                  let guardState = state["guard"] as? [String: Any],
                  let scroll = (guardState["scrollY"] as? NSNumber)?.doubleValue,
                  let owners = guardState["privacyOwners"] as? [[String: Any]], owners.count == 1,
                  let fragments = owners[0]["samples"] as? [[String: Any]],
                  let nativeInfo = sample["native"] as? [String: Any],
                  let count = nativeInfo["count"] as? Int else {
                try stop("a required observation is malformed")
                return
            }
            positions.append(scroll)
            sawNative = sawNative || count == 1
            duplicateNative = duplicateNative || count > 1
            var currentIDs = Set<String>()
            for fragment in fragments {
                guard let textIndex = fragment["textIndex"] as? Int,
                      let fragmentIndex = fragment["fragmentIndex"] as? Int,
                      let points = fragment["points"] as? [[String: Any]], !points.isEmpty else {
                    try stop("a fragment sample is malformed")
                    return
                }
                let id = "\(textIndex):\(fragmentIndex)"
                currentIDs.insert(id)
                if points.contains(where: { $0["inViewport"] as? Bool == true }) { coveredIDs.insert(id) }
            }
            if fragmentIDs.isEmpty { fragmentIDs = currentIDs }
            guard !currentIDs.isEmpty, currentIDs == fragmentIDs else {
                try stop("the target fragment identity changed")
                return
            }
        }
        let downward = (positions[1...3].max() ?? positions[0]) - positions[0]
        let upward = (positions[1...3].max() ?? positions[0]) - (positions[4...6].min() ?? positions[3])
        let complete = downward > 1 && upward > 1 && coveredIDs == fragmentIDs && sawNative && !duplicateNative
        guard complete else {
            try stage("coverage-inconclusive", [
                "positions": positions, "downward": downward, "upward": upward,
                "fragments": fragmentIDs.sorted(), "covered": coveredIDs.sorted(),
                "sawNative": sawNative, "duplicateNative": duplicateNative,
            ])
            try stop("bidirectional movement, fragment coverage or native identity was incomplete")
            return
        }
        try record("se-scroll-complete", [
            "positions": positions, "downward": downward, "upward": upward,
            "fragments": fragmentIDs.sorted(), "covered": coveredIDs.sorted(),
            "observationCount": observations.count, "sawNative": sawNative,
            "duplicateNative": duplicateNative,
        ])
    }
}
