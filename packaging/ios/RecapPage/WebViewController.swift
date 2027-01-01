import UIKit
import WebKit

/// The app's one screen: the shared web app in a web view, at its permanent origin.
final class WebViewController: UIViewController, WKUIDelegate {
    private(set) var webView: WKWebView?
    private var policy: NavigationPolicy?
    private var coordinator: NavigationCoordinator?
    private var bridge: IosBridgeHandler?
    private var appPage: URL?
    private var pendingReadSheets: [ReadSheetController] = []
    private var presentedReadSheet: ReadSheetController?
    private let dataLossState = IOSDataLossState()
    /// Set when iOS ended the page's content process, until the reloaded page has been told.
    private(set) var restartNoticePending = false

    override func loadView() {
        let root = UIView()
        root.backgroundColor = .recapPageBackground
        view = root
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        registerForTraitChanges([UITraitPreferredContentSizeCategory.self], action: #selector(preferredContentSizeCategoryDidChange))
        let assets: AppAssets
        do {
            assets = try AppAssets.bundled()
        } catch {
            showFatal("The bundled app could not be loaded. Reinstall Recap Page.")
            return
        }
        let policy = NavigationPolicy(config: assets.config)
        #if DEBUG
        if DebugSupport.resetsDataLossState {
            dataLossState.reset()
        }
        #endif
        let bridge = IosBridgeHandler(policy: policy, presenter: self, dataLossState: dataLossState)
        #if DEBUG
        bridge.cloud = DebugSupport.iCloudFakeHandler()
        #endif
        #if RECAP_ICLOUD
        if bridge.cloud == nil {
            bridge.cloud = ICloudBackupHandler(store: ICloudDriveStore())
        }
        #endif
        #if RECAP_ICLOUD || DEBUG
        if let iCloud = bridge.cloud as? ICloudBackupHandler,
           let clientId = assets.config.oneDriveClientId,
           OneDriveAuthorization.validClientId(clientId) {
            let oneDrive = OneDriveBackupHandler(
                clientId: clientId,
                transport: OneDriveURLSessionTransport(),
                credentials: OneDriveKeychain(),
                launcher: OneDriveBrowserSignIn { [weak self] in self?.view.window }
            )
            bridge.cloud = CloudBackupRouter(iCloud: iCloud, oneDrive: oneDrive)
        }
        #endif
        let configuration = WebViewFactory.configuration(assets: assets, bridgeHandler: bridge)
        installPageScripts(in: configuration.userContentController)
        let webView = WKWebView(frame: .zero, configuration: configuration)
        WebViewFactory.configure(webView)
        webView.isOpaque = false
        webView.backgroundColor = .recapPageBackground
        webView.scrollView.backgroundColor = .recapPageBackground
        // The page lays itself out around the home indicator through viewport-fit=cover, so the scroll
        // view must not add the same inset a second time.
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)
        let guide = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: guide.topAnchor),
            webView.leadingAnchor.constraint(equalTo: guide.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: guide.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])
        let coordinator = NavigationCoordinator(policy: policy, controller: self)
        webView.navigationDelegate = coordinator
        webView.uiDelegate = self
        self.webView = webView
        self.policy = policy
        self.coordinator = coordinator
        self.bridge = bridge
        appPage = assets.appPageURL
        #if DEBUG
        DebugSupport.prepareHandOffRecorder(in: view)
        #endif
        startLoading()
    }

    private func installPageScripts(in controller: WKUserContentController) {
        #if DEBUG
        if DebugSupport.clearsReadingData {
            controller.addUserScript(WKUserScript(
                source: "localStorage.removeItem('mrt.state.v2');",
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true))
        }
        if DebugSupport.failsFifthJournalPut {
            controller.addUserScript(WKUserScript(
                source: DebugSupport.failFifthJournalPutScript,
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true))
        }
        if let seed = DebugSupport.screenshotSeedScript {
            controller.addUserScript(WKUserScript(
                source: seed,
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true))
        }
        #endif
        controller.addUserScript(WKUserScript(
            source: dataLossState.pageStateScript,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true))
        controller.addUserScript(WKUserScript(
            source: Self.dynamicTypeScaleScript(for: traitCollection),
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true))
        controller.addUserScript(WKUserScript(
            source: Self.accessibleTargetScript,
            injectionTime: .atDocumentEnd,
            forMainFrameOnly: true))
        #if DEBUG
        if DebugSupport.seedsPresentationTest {
            controller.addUserScript(WKUserScript(
                source: DebugSupport.passiveAuditTrackingScript,
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true))
            controller.addUserScript(WKUserScript(
                source: DebugSupport.presentationTestSeedScript,
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true))
        }
        if DebugSupport.seedsRestoreTest {
            controller.addUserScript(WKUserScript(
                source: DebugSupport.restoreTestSeedScript,
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true))
        }
        if DebugSupport.seedsUnreadableRecovery {
            controller.addUserScript(WKUserScript(
                source: DebugSupport.unreadableRecoveryScript,
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true))
        }
        if DebugSupport.readHandoffTestEnabled {
            controller.addUserScript(WKUserScript(
                source: DebugSupport.readHandoffTestScript,
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true))
        }
        if DebugSupport.blanksReadSheetBackground {
            controller.addUserScript(WKUserScript(
                source: DebugSupport.readSheetBlankBackgroundScript,
                injectionTime: .atDocumentStart,
                forMainFrameOnly: true))
        }
        #endif
    }

    /// Replaces every page script with one built from the current state. The one-load restart flag is
    /// kept while it is pending, so a text size change during a restart cannot drop the notice.
    private func reinstallPageScripts(in webView: WKWebView) {
        let controller = webView.configuration.userContentController
        controller.removeAllUserScripts()
        installPageScripts(in: controller)
        if restartNoticePending {
            controller.addUserScript(WKUserScript(
                source: "window.recapIosRestarted = true;", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
    }

    private static let accessibleTargetScript = #"""
    (() => {
      const selector = '.skip-link, #fallback, #return, .brand, #home-updates-toggle, #btn-home-browse, #btn-home-add';
      // The iPad audit read each Explore row as its 19pt high words inside a 44pt row, eight findings
      // at default text (run 49106407448), the shape the other rail links were already adapted for.
      const additionalTargets = '#sidebar-nav a.ri[data-view="library"], #sidebar-nav a.ri[data-view="add"], '
        + '#sidebar-nav a.ri[data-view="data"], #sidebar-nav a.ri[data-view="about"], #explore-nav a.ri, '
        + '.app-back, #btn-chero-read, #btn-chero-done, #btn-chero-open, #btn-chero-deferred, '
        + '#preview-secondary button, #preview-secondary a, '
        + '.app-footer > a[data-view="about"], #home-yours .sec-h a[data-view="library"], '
        + '.breadcrumb a, #library-yours summary, #library-rated-shelf .btn, #view-library .search-hub-card, '
        + '#view-add .search-hub-card, #view-add summary, #view-data summary, #view-data .backup-restore-label, '
        + '#view-data [data-settings-jump], #resume-restored-draft, #form-search label[for="search-q"], '
        + '#search-browse .search-quiet-links a, #library-add .search-quiet-links a, #search-lists-results .result-source a, '
        + '.mobile-link[data-view="add"], .home-guide-link, #home-new-reader a[href="#/new-to-comics"], .home-picks-link';
      const applyAccessibleTargets = () => {
        for (const control of document.querySelectorAll(
          '#btn-chero-read, #btn-chero-done, #btn-chero-open, #btn-chero-deferred, '
            + '#preview-secondary button, #preview-secondary a')) {
          if (control.hidden) control.setAttribute('aria-hidden', 'true');
          else control.removeAttribute('aria-hidden');
        }
        for (const target of document.querySelectorAll(`${selector}, ${additionalTargets}`)) {
          const namedAction = target.matches(
            '.app-back, #chero-actions button, #chero-actions a, #preview-secondary button, #preview-secondary a, #search-lists-results .result-source a');
          const label = (namedAction ? target.getAttribute('aria-label') : null)
            || (target.innerText || target.textContent).trim().replace(/\s+/g, ' ');
          if (!label) continue;
          if (target.dataset.iosAccessibleTarget === 'true') {
            if (target.getAttribute('aria-label') !== label) target.setAttribute('aria-label', label);
            const unwrappedText = [...target.childNodes].some(node =>
              node.nodeType === Node.TEXT_NODE && node.textContent.trim());
            const exposedChild = [...target.children].some(child => child.getAttribute('aria-hidden') !== 'true');
            if (!namedAction || (!unwrappedText && !exposedChild)) continue;
          }
          if (target.matches('.backup-restore-label') || target.matches('#form-search label[for="search-q"]')) {
            target.setAttribute('role', 'button');
            target.setAttribute('tabindex', '0');
            const input = document.getElementById(target.htmlFor);
            const describedBy = input?.getAttribute('aria-describedby');
            if (describedBy) {
              target.setAttribute('aria-describedby', describedBy);
              // Keep descriptions on their controls without a second, tiny standalone native target.
              for (const id of ['restore-complete-hint', 'restore-file-hint', 'restore-history-hint', 'search-hint']) {
                const hint = document.getElementById(id);
                if (hint && describedBy.split(/\s+/).includes(id)) hint.setAttribute('aria-hidden', 'true');
              }
            }
            target.addEventListener('keydown', event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                if (event.key === 'Enter') target.click();
              }
            });
            target.addEventListener('keyup', event => {
              if (event.key === ' ') {
                event.preventDefault();
                target.click();
              }
            });
          }
          for (const child of target.children) child.setAttribute('aria-hidden', 'true');
          for (const node of [...target.childNodes]) {
            if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
            const visualText = document.createElement('span');
            visualText.setAttribute('aria-hidden', 'true');
            node.replaceWith(visualText);
            visualText.append(node);
          }
          target.setAttribute('aria-label', label);
          target.dataset.iosAccessibleTarget = 'true';
        }
        // A dropdown's visible caption is a label, so WebKit exposed it as a second, 15pt high native
        // target beside the 44pt select (iPad audit, run 48054590051). Name the select directly and
        // keep the caption visual, so the dropdown stays one named target.
        for (const caption of document.querySelectorAll('.filter-select > label[for]')) {
          const dropdown = document.getElementById(caption.htmlFor);
          const name = caption.textContent.trim().replace(/\s+/g, ' ');
          if (!dropdown || !name) continue;
          if (dropdown.getAttribute('aria-label') !== name) dropdown.setAttribute('aria-label', name);
          if (caption.getAttribute('aria-hidden') !== 'true') caption.setAttribute('aria-hidden', 'true');
        }
        // The newest iPhone audit flagged a 15pt "Source:" prefix as a small target (run 48054590051).
        // The link after it is already named "Source of ...", so the prefix repeats it for VoiceOver.
        for (const link of document.querySelectorAll('#search-lists-results .result-source a[aria-label^="Source of "]')) {
          const prefix = link.previousElementSibling;
          if (prefix?.tagName === 'SPAN' && /^Sources?:$/.test(prefix.textContent.trim())
            && prefix.getAttribute('aria-hidden') !== 'true') prefix.setAttribute('aria-hidden', 'true');
        }
      };
      applyAccessibleTargets();
      new MutationObserver(applyAccessibleTargets).observe(document.documentElement,
        { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    })();
    """#

    private static func dynamicTypeScaleScript(for traits: UITraitCollection) -> String {
        let bodySize = UIFont.preferredFont(forTextStyle: .body, compatibleWith: traits).pointSize
        let scale = String(Double(bodySize) / 17.0)
        let isLargestText = traits.preferredContentSizeCategory == .accessibilityExtraExtraExtraLarge
        return """
        (() => {
          const apply = () => {
            const root = document.documentElement;
            if (!root) return;
            root.style.setProperty('--ios-text-scale', '\(scale)');
            root.dataset.iosLargestText = '\(isLargestText)';
          };
          if (document.documentElement) apply();
          else document.addEventListener('DOMContentLoaded', apply, { once: true });
        })();
        """
    }

    @objc private func preferredContentSizeCategoryDidChange() {
        guard let webView else { return }
        // The installed script still carries the size the view loaded with, so without this every
        // later load, such as the reload after a complete restore, put the old size back (#1030).
        reinstallPageScripts(in: webView)
        webView.evaluateJavaScript(Self.dynamicTypeScaleScript(for: traitCollection)) { _, error in
            if let error {
                NSLog("Could not update the page's Dynamic Type scale: %@", error.localizedDescription)
            }
        }
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        // A second Read tap can queue a sheet while UIKit is completing the previous dismissal.
        presentNextReadSheet()
    }

    private func startLoading() {
        #if DEBUG
        if DebugSupport.isolatesRequests, let webView {
            DebugSupport.installRequestIsolation(on: webView.configuration.userContentController) { [weak self] installed in
                guard let self else { return }
                if installed {
                    self.loadAppPage()
                } else {
                    self.showFatal("Request isolation for tests could not be installed.")
                }
            }
            return
        }
        #endif
        loadAppPage()
    }

    func loadAppPage() {
        guard let webView, let appPage else { return }
        webView.load(URLRequest(url: appPage))
    }

    func pageWillStartNavigation() {
        bridge?.pageWillEnd()
    }

    func open(externally url: URL, completion: ((Bool) -> Void)? = nil) {
        #if DEBUG
        if DebugSupport.recordsHandOffs {
            DebugSupport.recordHandOff(url)
            reportExternalOpen(success: true)
            // UI tests close the sheet after observing this synchronous recorder update.
            return
        }
        #endif
        UIApplication.shared.open(url) { [weak self] success in
            Task { @MainActor in
                self?.reportExternalOpen(success: success)
                completion?(success)
            }
        }
    }

    /// Read's own destination. A Marvel Comics app viewer link first tries the installed app, and
    /// the web link opens only if that does not, as it always has.
    func open(readerLink url: URL, completion: ((Bool) -> Void)? = nil) {
        let appAddress = NavigationPolicy.marvelComicsAppAddress(for: url)
        guard appAddress != nil else {
            open(externally: url, completion: completion)
            return
        }
        #if DEBUG
        if DebugSupport.recordsHandOffs {
            NavigationPolicy.openPreferringApp(url, appAddress: appAddress, open: { target, done in
                DebugSupport.recordHandOff(target)
                done(target.scheme == "https" || DebugSupport.marvelComicsAppOpens)
            }, completion: { [weak self] success in
                self?.reportExternalOpen(success: success)
            })
            return
        }
        #endif
        NavigationPolicy.openPreferringApp(url, appAddress: appAddress, open: { target, done in
            UIApplication.shared.open(target) { done($0) }
        }, completion: { [weak self] success in
            Task { @MainActor in
                self?.reportExternalOpen(success: success)
                completion?(success)
            }
        })
    }

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        guard webView === self.webView,
              navigationAction.targetFrame == nil,
              let url = navigationAction.request.url,
              let policy,
              policy.isLauncherPage(url) else { return nil }

        let child = WKWebView(frame: .zero, configuration: configuration)
        WebViewFactory.configure(child)
        let sheet = ReadSheetController(
            webView: child,
            policy: policy,
            openExternally: { [weak self] url, completion in
                guard let self else {
                    completion(false)
                    return
                }
                self.open(readerLink: url, completion: completion)
            },
            onClose: { [weak self] sheet in self?.closeReadSheet(sheet) })
        pendingReadSheets.append(sheet)
        #if DEBUG
        if DebugSupport.recordsHandOffs {
            DebugSupport.recordLauncherOpened(child)
        }
        // The click's rule is in place by now; read the main page back once it has painted.
        if DebugSupport.blanksReadSheetBackground {
            DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in
                guard let main = self?.webView else { return }
                DebugSupport.checkReadSheetBackground(in: main, page: "main")
            }
        }
        #endif
        presentNextReadSheet()
        return child
    }

    private func presentNextReadSheet() {
        guard presentedReadSheet == nil, !pendingReadSheets.isEmpty, presentedViewController == nil else { return }
        let sheet = pendingReadSheets.removeFirst()
        presentedReadSheet = sheet
        let navigation = UINavigationController(rootViewController: sheet)
        navigation.modalPresentationStyle = .pageSheet
        if let presentation = navigation.sheetPresentationController {
            presentation.detents = [.large()]
            presentation.prefersGrabberVisible = true
        }
        present(navigation, animated: true) {
            navigation.presentationController?.delegate = sheet
        }
    }

    private func closeReadSheet(_ sheet: ReadSheetController) {
        #if DEBUG
        DebugSupport.recordReadSheetClose("parent-close-callback")
        #endif
        guard presentedReadSheet === sheet else {
            pendingReadSheets.removeAll { $0 === sheet }
            return
        }
        guard let navigation = sheet.navigationController,
              navigation.presentingViewController != nil else {
            #if DEBUG
            DebugSupport.recordReadSheetClose("dismissal-skipped-no-presenter")
            #endif
            presentedReadSheet = nil
            presentNextReadSheet()
            return
        }
        #if DEBUG
        DebugSupport.recordReadSheetClose("dismiss-requested")
        #endif
        navigation.dismiss(animated: true) { [weak self, weak sheet] in
            #if DEBUG
            DebugSupport.recordReadSheetClose("dismissal-completed")
            #endif
            guard let self, let sheet, self.presentedReadSheet === sheet else { return }
            self.presentedReadSheet = nil
            self.presentNextReadSheet()
        }
    }

    private func closeReadSheets() {
        pendingReadSheets.removeAll()
        presentedReadSheet?.closeForProcessTermination()
    }

    private func reportExternalOpen(success: Bool) {
        let status = success ? "opened" : "failed"
        webView?.evaluateJavaScript(
            "window.dispatchEvent(new CustomEvent('recapios:external-open', { detail: { status: '\(status)' } }));")
    }

    /// iOS can end the page's content process, most often while the app is in the background. Saved
    /// data lives outside that process, so reloading loses nothing, and the reloaded page says why it
    /// started over, as the Android app tells its reader in the same case.
    func contentProcessDidTerminate() {
        restartNoticePending = true
        bridge?.pageWillEnd()
        closeReadSheets()
        guard let webView else { return }
        // Set before any script of the page that loads next, which reads it when it starts. The
        // page learns it that way whenever its own module runs: an event sent once the reload had
        // finished reached the page on both Simulator runtimes and still left the notice hidden.
        reinstallPageScripts(in: webView)
        if let current = webView.url, policy?.isAppPage(current) == true {
            // A reload keeps the reader's place: the address the ended page had, view and all, loads
            // again in a new content process.
            webView.reload()
        } else {
            loadAppPage()
        }
    }

    func pageDidFinishLoading() {
        guard let webView else { return }
        if restartNoticePending {
            // Remove the one-load restart flag without losing scripts that restore page state,
            // apply Dynamic Type, and support the Debug-only Simulator probes.
            restartNoticePending = false
            reinstallPageScripts(in: webView)
        }
        #if DEBUG
        DebugSupport.runProbeIfRequested(in: webView, over: view)
        #endif
    }

    private func showFatal(_ message: String) {
        webView?.removeFromSuperview()
        webView = nil
        let label = UILabel()
        label.text = message
        label.numberOfLines = 0
        label.font = .preferredFont(forTextStyle: .body)
        label.adjustsFontForContentSizeCategory = true
        label.textColor = .label
        label.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(label)
        NSLayoutConstraint.activate([
            label.leadingAnchor.constraint(equalTo: view.layoutMarginsGuide.leadingAnchor),
            label.trailingAnchor.constraint(equalTo: view.layoutMarginsGuide.trailingAnchor),
            label.centerYAnchor.constraint(equalTo: view.centerYAnchor),
        ])
    }
}

extension UIColor {
    /// The page background in each appearance, so nothing flashes before the page draws: the colors the
    /// shared page names for the browser's own title bar.
    static let recapPageBackground = UIColor { traits in
        traits.userInterfaceStyle == .dark
            ? UIColor(red: CGFloat(0x11) / 255, green: CGFloat(0x11) / 255, blue: CGFloat(0x17) / 255, alpha: 1)
            : UIColor(red: CGFloat(0xFA) / 255, green: CGFloat(0xFA) / 255, blue: CGFloat(0xFF) / 255, alpha: 1)
    }
}
