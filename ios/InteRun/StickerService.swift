import Foundation
import Photos
import UIKit
import WebKit

/// PLAN STICKERS: NOTICING A SCREENSHOT, AND SAVING A STICKER TO PHOTOS.
///
/// The owner, 2026-12-01: "when a user screenshots their plan page it should give them the option to save stickers to
/// their device so that they can then share them on socials". Two things only the native side can do:
///  • NOTICE THE SCREENSHOT. iOS posts `userDidTakeScreenshotNotification` after the picture is taken; this tells the
///    page (`window.__interunScreenshot()`), and the PAGE decides whether that screen offers stickers — the plan page
///    does, every other screen ignores it. Nothing about the screenshot itself is read: iOS gives an app no access to
///    it, and this does not ask for any.
///  • SAVE THE STICKER TO PHOTOS AS A PNG, so its transparent corners survive. `PHAssetCreationRequest` with the PNG
///    bytes keeps the alpha that a `UIImage` round trip through JPEG would flatten onto white. It asks only for
///    ADD-only access (`NSPhotoLibraryAddUsageDescription` is already in the Info.plist), never to read the library.
///
/// ⚠️ THE PAGE LEARNS THIS BUILD CAN DO BOTH FROM A CAPABILITY FLAG, never from the handler existing: docs/index.html
/// updates over the air and Swift does not, so a page on an older build must fall back to the share sheet instead of
/// posting into a handler that is not there (the rule `__interunCoachNativePlay` and `__interunShareApps` set).
@MainActor
final class StickerService: NSObject, WKScriptMessageHandler {
    static let messageName = "interunSticker"
    static let shared = StickerService()

    private weak var web: WKWebView?
    private var observer: NSObjectProtocol?

    static func capabilityJS() -> String {
        "window.__interunStickerNative = 1;"
    }

    func attach(_ webView: WKWebView) {
        web = webView
        if observer != nil { return }
        observer = NotificationCenter.default.addObserver(
            forName: UIApplication.userDidTakeScreenshotNotification, object: nil, queue: .main
        ) { [weak self] _ in
            MainActor.assumeIsolated {
                self?.web?.evaluateJavaScript("window.__interunScreenshot && window.__interunScreenshot();", completionHandler: nil)
            }
        }
    }

    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any],
              let action = body["action"] as? String else { return }
        let token = (body["token"] as? String) ?? ""
        switch action {
        case "save":
            guard let b64 = body["data"] as? String, let data = Data(base64Encoded: b64), !data.isEmpty else {
                report(token, false, "bad payload"); return
            }
            save(data, token: token)
        default:
            // ⚠️ AN UNKNOWN ACTION IS ANSWERED, NOT DROPPED: a page waiting on a reply that never comes is a button
            // that spins for ever.
            report(token, false, "unknown action")
        }
    }

    private func save(_ png: Data, token: String) {
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            guard status == .authorized || status == .limited else {
                Task { @MainActor in self.report(token, false, "denied") }
                return
            }
            PHPhotoLibrary.shared().performChanges({
                let req = PHAssetCreationRequest.forAsset()
                let opts = PHAssetResourceCreationOptions()
                opts.uniformTypeIdentifier = "public.png"
                req.addResource(with: .photo, data: png, options: opts)
            }) { ok, err in
                Task { @MainActor in self.report(token, ok, ok ? "saved" : (err?.localizedDescription ?? "failed")) }
            }
        }
    }

    private func report(_ token: String, _ ok: Bool, _ detail: String) {
        let payload: [String: Any] = ["token": token, "ok": ok, "detail": detail]
        guard let data = try? JSONSerialization.data(withJSONObject: payload),
              let json = String(data: data, encoding: .utf8) else { return }
        web?.evaluateJavaScript("window.__interunStickerReply && window.__interunStickerReply(\(json));", completionHandler: nil)
    }
}
