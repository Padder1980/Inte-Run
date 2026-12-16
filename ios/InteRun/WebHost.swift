import SwiftUI
import WebKit

/// Hosts the InteRun web app full-bleed. The page already handles its own safe-area insets
/// (`env(safe-area-inset-*)`) and its own light/dark theming, so the native side deliberately does
/// as little as possible: no chrome, no insets, no colour scheme forcing.
struct WebHost: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default() // persistent: the app's whole database is localStorage
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = [] // coach audio is our own content

        if let root = BundleSchemeHandler.webRoot {
            // Decide bundle-vs-downloaded BEFORE the page loads: the scheme handler serves whichever
            // index.html this returns. Over-the-air updates land here; the bundle is always the floor.
            WebUpdateService.shared.prepare(bundleRoot: root)
            config.setURLSchemeHandler(BundleSchemeHandler(root: root),
                                       forURLScheme: BundleSchemeHandler.scheme)
        }

        // Native GPS, injected before any app code runs so the web UI never knows the difference.
        config.userContentController.addUserScript(GeolocationShim.userScript)

        // The Live Activity's last outcome, so Support can show it. A missing card looks identical
        // whatever the cause, and this is the only way to tell them apart from outside.
        let status = LiveActivityService.lastStatus.replacingOccurrences(of: "\"", with: "'")
        let coachStatus = CoachAudioService.lastStatus.replacingOccurrences(of: "\"", with: "'")
        // ⚠️ THE MAPBOX TOKEN REACHES THE PAGE FROM THE BUNDLE, NEVER FROM THE REPO. The "Embed web app"
        // build phase copies ios/mapbox-token.txt (gitignored) into the bundle; docs/ is committed and
        // published by GitHub Pages, so a token written into the page source would be public and, since
        // it is billable, scraped. Absent is the normal case for anyone else's checkout — the page then
        // falls back to the free CARTO styles on its own.
        var mapboxToken = ""
        if let url = Bundle.main.resourceURL?.appendingPathComponent("web/mapbox-token.txt"),
           let raw = try? String(contentsOf: url, encoding: .utf8) {
            // Only ever a Mapbox PUBLIC token. A secret one (sk.) must not be shipped in a client at
            // all, so refuse it rather than embed it — a mistake here is expensive and silent.
            let t = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            if t.hasPrefix("pk.") { mapboxToken = t }
        }
        let tokenJS = mapboxToken.isEmpty ? ""
            : "window.__interunMapboxToken = \"\(mapboxToken.replacingOccurrences(of: "\"", with: ""))\";"
        // ⚠️ APPLE'S HEALTH ICON, ONLY IN THIS APP AND ONLY IF THIS BUILD CARRIES IT (2026-11-20). Apple licenses
        // it for the user interface of iOS apps alone, so it is never in docs/ or the repo: the "Embed web app"
        // phase copies the gitignored ios/apple-health-icon.png into the bundle's web/ folder, and this flag is
        // how the page learns it may ask for interun://app/apple-health.png. A capability flag, like the others:
        // an over-the-air page must never guess what the Swift side has.
        let healthIconJS = (Bundle.main.resourceURL.map {
            FileManager.default.fileExists(atPath: $0.appendingPathComponent("web/apple-health.png").path)
        } ?? false) ? "window.__interunAppleHealthIcon = \"apple-health.png\";" : ""
        config.userContentController.addUserScript(WKUserScript(
            source: "window.__interunLiveActivity = \"\(status)\";"
                  + "window.__interunCoachAudio = \"\(coachStatus)\";"
                  // ⚠️ A CAPABILITY FLAG, AND CHECKING THE MESSAGE HANDLER IS NOT ENOUGH. The page
                  // hands its coach clips to Swift only when it can see this. The obvious guard —
                  // does window.webkit.messageHandlers.interunCoachAudio exist — is WRONG here,
                  // because that handler has existed since the locked-phone work and older builds
                  // simply fall through `default: break` on an action they have never heard of. And
                  // `docs/index.html` updates OVER THE AIR while Swift does not, so the page asking
                  // for playPage would reach phones whose native side silently discards it: every
                  // clip handed over, none played, no reply, and a coach that says nothing all run.
                  // Bump this when the contract changes; never widen it to a handler-exists check.
                  + "window.__interunCoachNativePlay = 1;"
                  // The kilometre readout as one stitched sentence ("playSeq"), for a hidden page that may
                  // be frozen between fragments. Same rule: the page asks only when it sees this.
                  + "window.__interunCoachNativeSeq = 1;"
                  // B13: the runner's first name said by the phone's own voice before a few lines ("sayName",
                  // and "say" / "nameFiles" on the schedule and the wrist's cue map). Same rule again.
                  + "window.__interunCoachNativeName = 1;"
                  // Which link schemes this build can hand to iOS: the navigation delegate below opens a
                  // tapped link only when canOpenURL says yes, and that answers no for any scheme missing
                  // from LSApplicationQueriesSchemes. tel and mailto joined the list in the same build as
                  // this flag (D1 and D3c, 2026-09-28), so an over-the-air page that rendered a crisis
                  // line's phone number as a link on an OLDER build would show a tap that does nothing.
                  // Same rule as the flags above: never infer it from anything else.
                  + "window.__interunLinkSchemes = \"tel,sms,mailto\";"
                  // Which share destinations this build can open DIRECT. Same rule as the flag above:
                  // the page must never infer this from the message handler existing, because
                  // docs/index.html reaches phones whose Swift predates the handler's new actions and
                  // those are discarded silently — a tile that looks live and does nothing.
                  + ShareAppService.capabilityJS()
                  // Whether this build can write a workout to Health at all. Same rule as the two flags
                  // above: an over-the-air page must never infer a native capability from a message
                  // handler existing, because an older build discards the action in silence.
                  + HealthKitService.capabilityJS()
                  // Whether this build can draw the camera roll INSIDE the app. Same rule again: an
                  // over-the-air page must never infer it from the handler existing, or a phone whose
                  // Swift predates this file would show an empty grid with no way back to the system
                  // sheet that does work there.
                  + PhotoBridge.capabilityJS()
                  // Whether this build can tell the page about a screenshot and save a sticker to Photos (the plan
                  // stickers, 2026-12-01). Same rule: never inferred from the handler existing.
                  + StickerService.capabilityJS()
                  + WebUpdateService.shared.diagnosticJS
                  + tokenJS
                  + healthIconJS,
            injectionTime: .atDocumentStart, forMainFrameOnly: true))

        #if DEBUG
        // Turns on the page's keyboard-geometry overlay (see the kbOverlay IIFE in web/app.ts):
        // live visualViewport numbers painted on screen, so a simulator screenshot carries the
        // measurements. Debug builds only - a release build never shows it.
        config.userContentController.addUserScript(WKUserScript(
            source: "window.__kbDebugOverlay = true;",
            injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #endif

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator

        // ⚠️ The web view's own scroll view must NEVER move. The document is exactly viewport-sized
        // (html/body are overflow: hidden) and every scrollable surface in the app is an inner CSS
        // scroller — so the ONLY thing that ever writes a non-zero offset here is iOS itself,
        // shoving the page to "reveal" a focused field the instant the keyboard opens. That shove
        // is the screen-bump the owner reported twice: the app's JS pulls it back a beat later, but
        // the jolt is visible. Zeroing the offset the moment it is written kills it at the source,
        // within the same frame; the page's own keepVisible scrolls the field into view inside
        // #view instead. (Recursion-safe: resetting to zero re-fires this observer with .zero,
        // which no longer matches the guard.)
        context.coordinator.scrollPin = webView.scrollView.observe(\.contentOffset, options: [.new]) { scrollView, _ in
            if scrollView.contentOffset != .zero {
                scrollView.setContentOffset(.zero, animated: false)
            }
        }

        let location = LocationService(webView: webView)
        context.coordinator.location = location
        config.userContentController.add(location, name: LocationService.messageName)

        // The bridge lives for the life of the app, not the web view — see WatchBridge.shared.
        let watch = WatchBridge.shared
        watch.webView = webView
        context.coordinator.watch = watch
        config.userContentController.add(watch, name: WatchBridge.messageName)

        config.userContentController.add(HapticService(), name: HapticService.messageName)

        // The step counter. See PedometerService: it fills the stretches where GPS goes quiet, and
        // gives the app a cadence it has never been able to show.
        let pedometer = PedometerService(webView: webView)
        context.coordinator.pedometer = pedometer
        config.userContentController.add(pedometer, name: PedometerService.messageName)

        // The coach's voice while the phone is locked. See CoachAudioService: the page owns what is said
        // and when, but its own timer stops the moment iOS suspends the web content process.
        // ⚠️ The SHARED instance: WatchBridge plays wrist-driven cues through it, and the bridge
        // outlives the web view. A fresh instance here would leave the bridge holding a different
        // object with an empty cue map — silence, with nothing to show why.
        let coachAudio = CoachAudioService.shared
        coachAudio.webView = webView
        context.coordinator.coachAudio = coachAudio
        config.userContentController.add(coachAudio, name: CoachAudioService.messageName)

        let notifications = NotificationService(webView: webView)
        context.coordinator.notifications = notifications
        config.userContentController.add(notifications, name: NotificationService.messageName)

        // Over-the-air web-layer updates. The service is a singleton (its download outlives any one web
        // view); it takes a weak webView so it can push its check result into Support › Your data, and
        // receives the page's "booted" confirmation that clears the watchdog.
        WebUpdateService.shared.webView = webView
        config.userContentController.add(WebUpdateService.shared, name: WebUpdateService.messageName)
        // Handing the finished share card straight to Instagram Stories or Messages, rather than to the
        // share sheet. See ShareAppService for what iOS actually permits per destination.
        config.userContentController.add(ShareAppService.shared, name: ShareAppService.messageName)
        // Saving a phone-recorded run to Apple Health as a real workout. See HealthKitService for why a
        // WATCH run is never written from here.
        config.userContentController.add(HealthKitService.shared, name: HealthKitService.messageName)
        // The camera roll INSIDE the app — he asked for Instagram's own grid rather than the system
        // sheet, which means the app enumerates the library itself. See PhotoLibraryService for why a
        // picker and a grid are different things.
        PhotoBridge.shared.attach(webView)
        config.userContentController.add(PhotoBridge.shared, name: PhotoBridge.messageName)
        // The plan stickers: a screenshot of the Plan screen offers them, and Save writes the PNG to Photos.
        StickerService.shared.attach(webView)
        config.userContentController.add(StickerService.shared, name: StickerService.messageName)
        WebUpdateService.shared.checkForUpdate()
        webView.allowsBackForwardNavigationGestures = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.bounces = false
        webView.scrollView.showsVerticalScrollIndicator = false
        // No pinch-to-zoom. Scaling the whole interface breaks the illusion of an app instantly and
        // leaves the fixed app bar and bottom nav the wrong size over a zoomed page. The page blocks
        // WebKit's gesture* events too; this stops the scroll view's own recogniser as well.
        //
        // The avatar cropper still pinches: it reads pointer events and WebKit's gesture events, not
        // this recogniser, and it falls back to measuring the distance between two pointers anyway.
        Coordinator.lockZoom(webView)

        // Match the splash so there is no white flash between the launch screen and the page.
        let launch = UIColor(named: "LaunchBackground") ?? .black
        webView.isOpaque = false
        webView.backgroundColor = launch
        webView.scrollView.backgroundColor = launch

        guard BundleSchemeHandler.webRoot != nil else {
            webView.loadHTMLString(Self.missingBundleNotice, baseURL: nil)
            return webView
        }
        webView.load(URLRequest(url: BundleSchemeHandler.startURL))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {}

    /// Shown only if the "Embed web app" build phase did not run — a build problem, not a user one,
    /// so it says exactly what is wrong rather than failing to a blank screen.
    private static let missingBundleNotice = """
    <html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>
    <body style="font:15px -apple-system;background:#06110f;color:#e6efec;padding:32px">
    <h2 style="color:#16b7a4">Web bundle missing</h2>
    <p>No <code>web/</code> folder in the app bundle. The &ldquo;Embed web app&rdquo; build phase
    copies <code>docs/</code> into the app &mdash; check it ran, and that <code>docs/index.html</code>
    exists (rebuild it with <code>node web/app.ts</code>).</p>
    </body></html>
    """

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        /// Where the in-flight `<a download>` is being written. See `Downloads.swift`.
        var pendingDownload: URL?
        /// Owns the WCSession delegate for the lifetime of the web view.
        var watch: WatchBridge?
        /// Owns the notification centre delegate, which the centre only holds weakly.
        var notifications: NotificationService?
        /// Owns the coach's background audio player. ⚠️ Strong: the message handler is held weakly by
        /// WKUserContentController, and without an owner here the coach would go silent the moment ARC
        /// collected it — which is the exact bug this exists to fix, wearing a different hat.
        var coachAudio: CoachAudioService?
        /// Owns the CLLocationManager for the lifetime of the web view. See `LocationService.swift`.
        var location: LocationService?
        /// Owns the CMPedometer. ⚠️ Strong, for the same reason as coachAudio above: the message
        /// handler is held weakly by WKUserContentController, so without an owner here ARC collects it
        /// and the step counter silently stops delivering.
        var pedometer: PedometerService?
        /// Pins the web view's own scroll view at zero — see the note where it is installed.
        var scrollPin: NSKeyValueObservation?

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            // ⚠️ WKWebView RE-DERIVES THE SCROLL VIEW'S ZOOM SCALES FROM THE PAGE'S VIEWPORT META ON
            // EVERY NAVIGATION, so pinning them once in makeUIView does not stick. That is why double
            // tap still zoomed after pinchGestureRecognizer was disabled and the scales were set to 1
            // — the settings were correct and had been overwritten by the time anybody could tap.
            // Re-applied here, where the page has finished parsing its own viewport.
            Self.lockZoom(webView)
            if SelfCheck.isEnabled { SelfCheck.run(on: webView) }
        }

        func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
            Self.lockZoom(webView)
        }

        /// One definition, three call sites — makeUIView, didCommit and didFinish.
        static func lockZoom(_ webView: WKWebView) {
            webView.scrollView.pinchGestureRecognizer?.isEnabled = false
            webView.scrollView.bouncesZoom = false
            webView.scrollView.minimumZoomScale = 1
            webView.scrollView.maximumZoomScale = 1
            if webView.scrollView.zoomScale != 1 { webView.scrollView.setZoomScale(1, animated: false) }
            // ⚠️ AND THE DOUBLE-TAP RECOGNISER ITSELF. Pinning the scales stops a pinch, but WebKit's
            // double-tap-to-zoom is its own gesture recogniser on the scroll view and asks the page to
            // scale to the tapped element — which is why the amount varied with the size of the box.
            for g in webView.scrollView.gestureRecognizers ?? [] {
                if let t = g as? UITapGestureRecognizer, t.numberOfTapsRequired == 2 { t.isEnabled = false }
            }
        }

        func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
            download.delegate = self
        }

        func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
            download.delegate = self
        }

        /// Keep the app an app: anything genuinely off-site opens in Safari rather than turning
        /// this window into an unbranded browser with no way back.
        func webView(_ webView: WKWebView,
                     decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            // A `download` attribute (the backup + the .ics export) becomes a real file, not a
            // navigation. Without this the tap silently does nothing.
            if navigationAction.shouldPerformDownload { return decisionHandler(.download) }

            guard let url = navigationAction.request.url else { return decisionHandler(.allow) }

            if url.scheme == BundleSchemeHandler.scheme || url.scheme == "about" {
                return decisionHandler(.allow)
            }
            if navigationAction.navigationType == .linkActivated || navigationAction.targetFrame == nil {
                if UIApplication.shared.canOpenURL(url) { UIApplication.shared.open(url) }
                return decisionHandler(.cancel)
            }
            // Data/blob URLs are used in-page (share cards, the .ics export) — let them through.
            decisionHandler(url.scheme == "data" || url.scheme == "blob" ? .allow : .cancel)
        }

        /// `target="_blank"` has nowhere to go in a single-window app; send it to Safari instead.
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for navigationAction: WKNavigationAction,
                     windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = navigationAction.request.url, UIApplication.shared.canOpenURL(url) {
                UIApplication.shared.open(url)
            }
            return nil
        }
    }
}
