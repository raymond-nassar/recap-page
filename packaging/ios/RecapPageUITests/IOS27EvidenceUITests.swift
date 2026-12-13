import UIKit
import XCTest

private func monitorState(from label: String) -> [String: Any]? {
    let prefix = "recap-layout-probe "
    guard label.hasPrefix(prefix) else { return nil }
    let suffix = ", application status"
    let reported = String(label.dropFirst(prefix.count))
    let json = reported.hasSuffix(suffix) ? String(reported.dropLast(suffix.count)) : reported
    guard let data = json.data(using: .utf8) else { return nil }
    return try? JSONSerialization.jsonObject(with: data) as? [String: Any]
}

/// Records what touch and the accessibility tree can reach on the newest iOS, for the four findings
/// in run 47059889029 (#1446). It asserts nothing about what it finds, so the presentation tests keep
/// their checks and this evidence decides later whether the tests or the page should change. It runs
/// only when the iOS workflow is dispatched with ios27_evidence; every other run skips it.
@MainActor
final class IOS27EvidenceUITests: XCTestCase {
    private struct EvidenceError: Error, CustomStringConvertible {
        let description: String
    }

    private static let fieldTypes = [
        XCUIElement.ElementType.textField, .textView, .searchField, .secureTextField,
    ].map(\.rawValue)

    // In the complete UI logs of run 47059889029 on iOS 27, launch to a settled probe took a median
    // 15.8 s and at most 82.5 s over 71 iPhone launches, and at most 27.2 s over 30 iPad launches.
    private static let probeWait: TimeInterval = 120
    // At least what one launch can wait: both probe waits plus the most element waiting any one
    // section holds, 65 seconds in the Modern Timeline section.
    private static let launchReserve: TimeInterval = 320
    // About 19 launches take a few minutes at the measured pace. A launch starts only if its reserve
    // fits in the budget, so the summary record is written inside the workflow's 45 minute step, with
    // 20 minutes left for xcodebuild to start and finish and for the audits, which take no timeout;
    // launches the budget refuses are recorded as skipped.
    private static let budget: TimeInterval = 1500
    private var startedAt = Date()

    override func setUpWithError() throws {
        continueAfterFailure = true
    }

    func testRecordIOS27Evidence() throws {
        guard ProcessInfo.processInfo.environment["RECAP_IOS27_EVIDENCE"] == "1" else {
            throw XCTSkip("Runs only from a hand-started iOS 27 evidence dispatch")
        }
        startedAt = Date()
        // Each section records its own error, so one that cannot finish still leaves the others' evidence.
        // The single-launch sections go first so a spent budget can cost only repeated taps.
        var outcomes: [String: String] = [:]
        if ProcessInfo.processInfo.environment["RECAP_IOS27_SECTIONS"] == "read-sheet-conditions" {
            outcomes["read-sheet-conditions"] = section("read-sheet-conditions", recordReadSheetConditions)
        } else {
            outcomes["home-counter"] = section("home-counter", recordHomeCounter)
            outcomes["read-sheet-audit"] = section("read-sheet-audit", recordReadSheetAudit)
            outcomes["modern-timeline"] = section("modern-timeline", recordModernTimelineTargets)
            outcomes["keyboard"] = section("keyboard", recordKeyboardDismissal)
        }
        let environment = ProcessInfo.processInfo.environment
        try record("ios27-evidence", [
            "device": environment["SIMULATOR_DEVICE_NAME"] ?? UIDevice.current.model,
            "runtime": environment["SIMULATOR_RUNTIME_VERSION"] ?? UIDevice.current.systemVersion,
            "sections": outcomes,
            "elapsedSeconds": Int(Date().timeIntervalSince(startedAt)),
            "budgetSeconds": Int(Self.budget),
        ])
    }

    private func section(_ name: String, _ body: () throws -> Void) -> String {
        XCTContext.runActivity(named: "iOS 27 evidence: \(name)") { _ -> String in
            do {
                try body()
                return "recorded"
            } catch {
                print("RECAP_IOS27_EVIDENCE_ERROR \(name) \(error)")
                return "error: \(error)"
            }
        }
    }

    // MARK: Finding 1, the Home read counter

    private func recordHomeCounter() throws {
        let app = try launch(route: "all")
        defer { app.terminate() }
        _ = try probeResult(of: app)
        let webView = app.webViews.firstMatch
        let region = webView.otherElements.matching(NSPredicate(
            format: "label == %@ OR label == %@", "iOS presentation fixture", "iOS presentation fixture, region")).firstMatch
        var value: [String: Any] = ["regionExists": region.waitForExistence(timeout: 30)]
        if region.exists {
            value["regionDebug"] = region.debugDescription
            // Snapshot children are in accessibility tree order, which is the order VoiceOver walks.
            let tree = try region.snapshot()
            value["regionTree"] = describe(tree)
        }
        let link = webView.links.matching(NSPredicate(
            format: "label == %@", "Open the list: iOS presentation fixture")).firstMatch
        value["linkExists"] = link.exists
        if link.exists {
            value["link"] = reach(link)
        }
        let counter = NSPredicate(format: "label IN %@ OR label CONTAINS %@",
                                  ["0", "of 0 comics", "read", "0 of 0 comics read"], "comics")
        let texts = webView.staticTexts.matching(counter).allElementsBoundByIndex.prefix(40)
        value["counterTexts"] = texts.map { reach($0, labeled: true) }
        capture(app, named: "ios27-home-counter")
        try record("ios27-home-counter", value, summary: [
            "regionExists": value["regionExists"] ?? false, "counterTexts": texts.map(\.label),
        ])
    }

    // MARK: Finding 2, the Modern Timeline link's child texts

    private func recordModernTimelineTargets() throws {
        let prefix = "Marvel Knights to Present Day. Modern Timeline. "
        func tile(in app: XCUIApplication) -> XCUIElement {
            explore(in: app).links.matching(NSPredicate(format: "label BEGINSWITH %@", prefix)).firstMatch
        }
        let app = try launch(emptyHomeTest: true)
        _ = try probeResult(of: app)
        let link = tile(in: app)
        guard link.waitForExistence(timeout: 30) else {
            app.terminate()
            throw EvidenceError(description: "the Modern Timeline link did not appear")
        }
        bringIntoView(link, in: app)
        let linkFrame = link.frame
        let tree = try link.snapshot()
        // Each target is tapped at its own center, held as an offset from the link so a relaunch that
        // scrolls a little differently still taps the same piece.
        var targets: [(name: String, offset: CGVector)] = [
            ("link-center", CGVector(dx: linkFrame.width / 2, dy: linkFrame.height / 2)),
        ]
        for child in descendants(of: tree) where !child.frame.isEmpty {
            let name = "\(child.elementType.rawValue):\(child.label)"
            targets.append((name, CGVector(dx: child.frame.midX - linkFrame.minX, dy: child.frame.midY - linkFrame.minY)))
        }
        var value: [String: Any] = [
            "link": reach(link, labeled: true),
            "linkDebug": link.debugDescription,
            "linkTree": describe(tree),
            "exploreTexts": explore(in: app).staticTexts.allElementsBoundByIndex.prefix(30).map {
                reach($0, labeled: true)
            },
        ]
        capture(app, named: "ios27-modern-timeline")
        app.terminate()

        var taps: [[String: Any]] = []
        for target in targets.prefix(8) {
            var entry: [String: Any] = ["target": target.name]
            do {
                let app = try launch(emptyHomeTest: true)
                defer { app.terminate() }
                _ = try probeResult(of: app)
                let link = tile(in: app)
                guard link.waitForExistence(timeout: 30) else {
                    throw EvidenceError(description: "the Modern Timeline link did not appear")
                }
                bringIntoView(link, in: app)
                let origin = link.frame.origin
                let point = CGVector(dx: origin.x + target.offset.dx, dy: origin.y + target.offset.dy)
                entry["point"] = "{\(point.dx), \(point.dy)}"
                app.coordinate(withNormalizedOffset: .zero).withOffset(point).tap()
                let left = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"),
                                                     object: explore(in: app))
                entry["leftHome"] = XCTWaiter.wait(for: [left], timeout: 5) == .completed
                entry["timelineShown"] = app.webViews.firstMatch.staticTexts["Modern Timeline"].exists
                let monitor = layoutMonitor(of: app)
                if monitor.exists, let state = monitorState(from: monitor.label) {
                    entry["activeView"] = state["activeView"] ?? NSNull()
                    entry["href"] = state["href"] ?? NSNull()
                }
            } catch {
                entry["error"] = "\(error)"
            }
            taps.append(entry)
        }
        value["taps"] = taps
        try record("ios27-modern-timeline", value, summary: [
            "taps": taps.map { tap -> [Any] in [tap["target"] ?? "", tap["leftHome"] ?? NSNull()] },
        ])
    }

    // MARK: Finding 3, dismissing the keyboard

    private func recordKeyboardDismissal() throws {
        let cases = [
            (route: "field-import", label: "Reading List", heading: "Import a Reading List"),
            (route: "search", label: "Search Reading Lists, universes, series, creators and comics", heading: "Search"),
        ]
        var results: [[String: Any]] = []
        for field in cases {
            for method in ["toolbar-done", "return", "tap-outside", "hide-key"] {
                var entry: [String: Any] = ["route": field.route, "method": method]
                do {
                    let app = try launch(route: field.route)
                    defer { app.terminate() }
                    _ = try probeResult(of: app)
                    let control = field.route == "search"
                        ? app.searchFields[field.label].firstMatch
                        : app.webViews.firstMatch.descendants(matching: .any).matching(NSPredicate(
                            format: "label == %@ AND elementType IN %@", field.label, Self.fieldTypes)).firstMatch
                    guard control.waitForExistence(timeout: 30) else {
                        throw EvidenceError(description: "no field labeled \(field.label)")
                    }
                    bringIntoView(control, in: app)
                    control.tap()
                    control.typeText("Secret")
                    let keyboard = app.keyboards.firstMatch
                    let done = app.toolbars.buttons["Done"].firstMatch
                    let hide = app.keyboards.buttons["Hide keyboard"].firstMatch
                    entry["window"] = frame(app.windows.firstMatch)
                    entry["keyboardExists"] = keyboard.waitForExistence(timeout: 3)
                    if keyboard.exists { entry["keyboard"] = frame(keyboard) }
                    entry["doneExists"] = done.exists
                    if done.exists { entry["done"] = reach(done) }
                    entry["hideExists"] = hide.exists
                    if hide.exists { entry["hide"] = reach(hide) }
                    capture(app, named: "ios27-keyboard-\(field.route)-\(method)-open")
                    switch method {
                    case "toolbar-done":
                        entry["attempted"] = done.exists && done.isHittable
                        if done.exists && done.isHittable { done.tap() }
                    case "return":
                        entry["attempted"] = true
                        control.typeText("\n")
                    case "tap-outside":
                        let heading = app.webViews.firstMatch.staticTexts.matching(
                            NSPredicate(format: "label == %@", field.heading)).firstMatch
                        entry["attempted"] = heading.exists && heading.isHittable
                        if heading.exists && heading.isHittable {
                            entry["tapped"] = frame(heading)
                            heading.tap()
                        }
                    default:
                        entry["attempted"] = hide.exists && hide.isHittable
                        if hide.exists && hide.isHittable { hide.tap() }
                    }
                    let hidden = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"), object: keyboard)
                    entry["keyboardDismissed"] = XCTWaiter.wait(for: [hidden], timeout: 15) == .completed
                    let monitor = layoutMonitor(of: app)
                    if monitor.exists, let state = monitorState(from: monitor.label) {
                        entry["visualScale"] = state["visualScale"] ?? NSNull()
                        entry["activeView"] = state["activeView"] ?? NSNull()
                    }
                    capture(app, named: "ios27-keyboard-\(field.route)-\(method)-after")
                } catch {
                    entry["error"] = "\(error)"
                }
                results.append(entry)
            }
        }
        let summary = results.map { entry -> [Any] in
            [entry["route"] ?? "", entry["method"] ?? "", entry["keyboardExists"] ?? NSNull(),
             entry["attempted"] ?? NSNull(), entry["keyboardDismissed"] ?? NSNull()]
        }
        try record("ios27-keyboard", ["cases": results], summary: ["cases": summary])
    }

    // MARK: Finding 4, the Read sheet's unnamed audit finding

    private func recordReadSheetAudit() throws {
        let app = try launch(readHandoffTest: true)
        defer { app.terminate() }
        _ = try probeResult(of: app)
        let openRead = app.buttons["Open Read test"]
        guard openRead.waitForExistence(timeout: 30) else {
            throw EvidenceError(description: "the Open Read test button did not appear")
        }
        openRead.tap()
        let close = app.buttons["ios-read-sheet-close"]
        guard close.waitForExistence(timeout: 30) else {
            throw EvidenceError(description: "the Read sheet was not presented")
        }
        var value: [String: Any] = ["window": frame(app.windows.firstMatch), "close": frame(close)]
        capture(app, named: "ios27-read-sheet")
        // Drawn text with no exposed label is a gap for VoiceOver; matching text points at the audit.
        value["staticTexts"] = descendants(of: try app.snapshot())
            .filter { $0.elementType == .staticText }
            .prefix(200)
            .map { ["label": $0.label, "frame": NSCoder.string(for: $0.frame)] }
        let full = audit(app, for: .all)
        value["fullAudit"] = full
        let named: [(String, XCUIAccessibilityAuditType)] = [
            ("contrast", .contrast), ("elementDetection", .elementDetection), ("hitRegion", .hitRegion),
            ("sufficientElementDescription", .sufficientElementDescription), ("dynamicType", .dynamicType),
            ("textClipped", .textClipped), ("trait", .trait),
        ]
        var perType: [String: Any] = [:]
        for (name, type) in named {
            perType[name] = audit(app, for: type)
        }
        // A finding whose type is none of the named ones is audited alone under its raw value.
        let namedValues = Set(named.map { $0.1.rawValue })
        let observed = Set(((full["issues"] as? [[String: Any]]) ?? []).compactMap { $0["type"] as? XCUIAccessibilityAuditType.RawValue })
        for raw in observed.subtracting(namedValues).sorted() {
            perType["raw-\(raw)"] = audit(app, for: XCUIAccessibilityAuditType(rawValue: raw))
        }
        value["perType"] = perType
        if let sheet = app.webViews.allElementsBoundByIndex.last {
            sheet.swipeUp()
            capture(app, named: "ios27-read-sheet-after-swipe-up")
            value["afterSwipeUp"] = audit(app, for: .all)
            // A downward swipe can dismiss a sheet, so whether it is still there is recorded with the audit.
            sheet.swipeDown()
            value["closeAfterSwipeDown"] = close.exists
            capture(app, named: "ios27-read-sheet-after-swipe-down")
            value["afterSwipeDown"] = audit(app, for: .all)
        }
        try record("ios27-read-sheet-audit", value, summary: [
            "fullAuditTypes": observed.sorted(),
            "fullAuditCount": ((full["issues"] as? [Any]) ?? []).count,
        ])
    }

    // MARK: Temporary, the iPad Read sheet finding under four conditions (#1446 investigation)

    // Run 47370971744's iPad sheet audit found one "Potentially inaccessible text" with no element. The
    // inset iPad sheet leaves the dimmed app drawn around it, and the sheet draws a decorative mark, so
    // each condition is a fresh launch: A as before, B with the app behind blanked, C with the mark
    // hidden, D with both. The app's Debug-only script applies B and C; Release builds have neither.
    private func recordReadSheetConditions() throws {
        let conditions: [(name: String, value: String)] = [
            ("A-baseline", "baseline"), ("B-background", "background"), ("C-mark", "mark"), ("D-both", "both"),
        ]
        var results: [[String: Any]] = []
        var summary: [[Any]] = []
        // Every condition that did not end in two completed audits, whatever stopped it: a condition
        // that never applied, a launch or probe that failed, a missing sheet or an audit that threw.
        var failed: [String] = []
        for condition in conditions {
            var entry: [String: Any] = ["condition": condition.name]
            do {
                let app = try launch(readHandoffTest: true, readSheetCondition: condition.value)
                defer { app.terminate() }
                _ = try probeResult(of: app)
                let openRead = app.buttons["Open Read test"]
                guard openRead.waitForExistence(timeout: 30) else {
                    throw EvidenceError(description: "the Open Read test button did not appear")
                }
                openRead.tap()
                let close = app.buttons["ios-read-sheet-close"]
                guard close.waitForExistence(timeout: 30) else {
                    throw EvidenceError(description: "the Read sheet was not presented")
                }
                let checks = try conditionChecks(of: app)
                entry["checks"] = checks
                let problems = Self.conditionProblems(condition.value, checks: checks)
                guard problems.isEmpty else {
                    throw EvidenceError(description: "condition not applied, so not audited: \(problems.joined(separator: "; "))")
                }
                entry["window"] = frame(app.windows.firstMatch)
                capture(app, named: "ios27-read-sheet-\(condition.name)")
                entry["staticTexts"] = descendants(of: try app.snapshot())
                    .filter { $0.elementType == .staticText }
                    .prefix(200)
                    .map { ["label": $0.label, "frame": NSCoder.string(for: $0.frame)] }
                let full = audit(app, for: .all)
                let elementDetection = audit(app, for: .elementDetection)
                entry["fullAudit"] = full
                entry["elementDetectionAudit"] = elementDetection
                entry["sheetPresentAfterAudits"] = close.exists
                // An audit that threw reported only what it saw before stopping, so its issue count is
                // not a finding count; both results stay in the entry above.
                let auditErrors = [("full", full), ("elementDetection", elementDetection)]
                    .compactMap { pair in pair.1["error"].map { "\(pair.0) audit failed: \($0)" } }
                guard auditErrors.isEmpty else {
                    throw EvidenceError(description: auditErrors.joined(separator: "; "))
                }
                let types = ((full["issues"] as? [[String: Any]]) ?? []).compactMap {
                    $0["type"] as? XCUIAccessibilityAuditType.RawValue
                }
                summary.append([condition.name, types, close.exists])
            } catch {
                entry["error"] = "\(error)"
                summary.append([condition.name, "error: \(error)"])
                failed.append(condition.name)
            }
            results.append(entry)
        }
        try record("ios27-read-sheet-conditions", ["conditions": results], summary: ["conditions": summary])
        // Recorded first so the evidence survives; an unaudited condition must not read as a clean one.
        XCTAssertTrue(failed.isEmpty, "read sheet conditions without two completed audits: \(failed)")
    }

    // Reads both pages' condition checks from the hand-off recorder once each has reported.
    private func conditionChecks(of app: XCUIApplication) throws -> [String: Any] {
        let recorder = app.staticTexts["ios-handoff-recorder"]
        guard recorder.waitForExistence(timeout: 30) else {
            throw EvidenceError(description: "the hand-off recorder did not appear")
        }
        let parse: (String) -> [String: Any]? = { label in
            guard let data = label.data(using: .utf8),
                  let record = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return nil }
            return record["readSheetConditionChecks"] as? [String: Any]
        }
        let ready = XCTNSPredicateExpectation(predicate: NSPredicate { object, _ in
            guard let element = object as? XCUIElement, let checks = parse(element.label) else { return false }
            return checks["main"] != nil && checks["sheet"] != nil
        }, object: recorder)
        guard XCTWaiter.wait(for: [ready], timeout: 30) == .completed, let checks = parse(recorder.label) else {
            throw EvidenceError(description: "both pages did not report a condition check; recorder: \(recorder.label)")
        }
        return checks
    }

    // What each condition must change, and what it must leave alone, before its audit means anything.
    static func conditionProblems(_ condition: String, checks: [String: Any]) -> [String] {
        var problems: [String] = []
        let main = checks["main"] as? [String: Any] ?? [:]
        let sheet = checks["sheet"] as? [String: Any] ?? [:]
        for (page, check) in [("main", main), ("sheet", sheet)] {
            if let error = check["error"] { problems.append("\(page) check failed: \(error)") }
            let state = check["state"] as? [String: Any]
            if let errors = state?["errors"] as? [String], !errors.isEmpty {
                problems.append("\(page) rule errors: \(errors)")
            }
        }
        let blank = condition == "background" || condition == "both"
        let hideMark = condition == "mark" || condition == "both"
        let body = main["body"] as? String
        let visibleTexts = main["visibleTexts"] as? Int ?? -1
        if blank {
            if body != "hidden" { problems.append("main body is \(body ?? "unknown"), not hidden") }
            if visibleTexts != 0 { problems.append("main page still shows \(visibleTexts) texts") }
        } else {
            if body != "visible" { problems.append("main body is \(body ?? "unknown"), not visible") }
            if visibleTexts <= 0 { problems.append("main page shows no text, so the background was not left as is") }
        }
        let mark = sheet["mark"] as? String
        if mark != (hideMark ? "hidden" : "visible") {
            problems.append("sheet mark is \(mark ?? "unknown"), expected \(hideMark ? "hidden" : "visible")")
        }
        let untouched = sheet["untouched"] as? [String: String] ?? [:]
        for id in ["h", "p", "fallback", "return"] where untouched[id] != "visible" {
            problems.append("sheet #\(id) is \(untouched[id] ?? "unknown"), expected visible")
        }
        return problems
    }

    private func audit(_ app: XCUIApplication, for types: XCUIAccessibilityAuditType) -> [String: Any] {
        var issues: [[String: Any]] = []
        do {
            try app.performAccessibilityAudit(for: types) { issue in
                issues.append([
                    "type": issue.auditType.rawValue,
                    "compact": issue.compactDescription,
                    "detailed": issue.detailedDescription,
                    "element": issue.element?.debugDescription ?? "",
                ])
                return true
            }
            return ["issues": issues]
        } catch {
            return ["issues": issues, "error": "\(error)"]
        }
    }

    // MARK: Helpers

    private func launch(
        category: UIContentSizeCategory = .large,
        route: String = "home",
        readHandoffTest: Bool = false,
        emptyHomeTest: Bool = false,
        readSheetCondition: String? = nil
    ) throws -> XCUIApplication {
        let elapsed = Date().timeIntervalSince(startedAt)
        guard elapsed + Self.launchReserve <= Self.budget else {
            throw EvidenceError(description: "skipped: the time budget was spent after \(Int(elapsed)) s")
        }
        let app = XCUIApplication()
        app.launchArguments = [
            "-UIPreferredContentSizeCategoryName", category.rawValue,
            "-uiUserInterfaceStyle", "Light",
        ]
        app.launchEnvironment["RECAP_ISOLATE_REQUESTS"] = "1"
        app.launchEnvironment["RECAP_PROBE_SCRIPT"] = PresentationUITests.layoutProbe(
            route: route, positionsDataAudit: false)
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
        if let readSheetCondition {
            app.launchEnvironment["RECAP_IOS27_READ_SHEET_CONDITION"] = readSheetCondition
        }
        app.launch()
        return app
    }

    private func probeResult(of app: XCUIApplication) throws -> [String: Any] {
        let element = app.staticTexts["recap-probe-result"]
        guard element.waitForExistence(timeout: Self.probeWait) else {
            throw EvidenceError(description: "the layout probe did not appear")
        }
        let settled = XCTNSPredicateExpectation(predicate: NSPredicate(format: "label != %@", "pending"), object: element)
        guard XCTWaiter.wait(for: [settled], timeout: Self.probeWait) == .completed else {
            throw EvidenceError(description: "the layout probe did not finish")
        }
        let label = element.label
        guard !label.hasPrefix("error:"),
              let object = try? JSONSerialization.jsonObject(with: Data(label.utf8)) as? [String: Any] else {
            throw EvidenceError(description: "the layout probe reported \(label)")
        }
        return object
    }

    private func explore(in app: XCUIApplication) -> XCUIElement {
        app.webViews.firstMatch.otherElements.matching(
            NSPredicate(format: "label == %@ OR label == %@", "Explore", "Explore, region")).firstMatch
    }

    private func layoutMonitor(of app: XCUIApplication) -> XCUIElement {
        app.descendants(matching: .any)
            .matching(NSPredicate(format: "label BEGINSWITH %@", "recap-layout-probe "))
            .firstMatch
    }

    // The presentation tests' own scroll helper asserts as it goes, and this class records rather than judges.
    private func bringIntoView(_ element: XCUIElement, in app: XCUIApplication) {
        let webView = app.webViews.firstMatch
        for _ in 0..<4 {
            guard element.exists, !element.isHittable || element.frame.maxY > webView.frame.maxY - 100 else { return }
            webView.swipeUp(velocity: .slow)
        }
    }

    private func frame(_ element: XCUIElement) -> String {
        NSCoder.string(for: element.frame)
    }

    private func reach(_ element: XCUIElement, labeled: Bool = false) -> [String: Any] {
        var entry: [String: Any] = ["frame": frame(element), "hittable": element.isHittable]
        if labeled { entry["label"] = element.label }
        return entry
    }

    private func describe(_ snapshot: XCUIElementSnapshot, depth: Int = 0) -> [String: Any] {
        var entry: [String: Any] = [
            "type": snapshot.elementType.rawValue,
            "label": snapshot.label,
            "identifier": snapshot.identifier,
            "frame": NSCoder.string(for: snapshot.frame),
            "enabled": snapshot.isEnabled,
        ]
        if depth < 6, !snapshot.children.isEmpty {
            entry["children"] = snapshot.children.map { describe($0, depth: depth + 1) }
        }
        return entry
    }

    private func descendants(of snapshot: XCUIElementSnapshot) -> [XCUIElementSnapshot] {
        snapshot.children.flatMap { [$0] + descendants(of: $0) }
    }

    private func record(_ name: String, _ value: [String: Any], summary: [String: Any]? = nil) throws {
        let json = serialize(value)
        print("RECAP_PROBE_RESULT \(name) \(serialize(summary ?? value))")
        let attachment = XCTAttachment(string: json)
        attachment.name = "\(name).json"
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    // JSONSerialization raises an Objective-C exception rather than a Swift error on a value it cannot
    // write, which would end the run and lose every section, so it is checked first.
    private func serialize(_ value: [String: Any]) -> String {
        guard JSONSerialization.isValidJSONObject(value),
              let data = try? JSONSerialization.data(withJSONObject: value, options: [.sortedKeys]) else {
            return "{\"unserializable\":\(String(reflecting: String(describing: value)))}"
        }
        return String(decoding: data, as: UTF8.self)
    }

    private func capture(_ app: XCUIApplication, named name: String) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }
}
