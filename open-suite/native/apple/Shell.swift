// Gemeinsame native Hülle für macOS und iOS/iPadOS: ein WKWebView, die App liegt als app.html im Programmpaket.
// Eigenes Schema (opensuite://app/) statt file://, damit gespeicherte Dokumente (IndexedDB) dauerhaft erhalten bleiben.
import WebKit
import Security
#if os(macOS)
import AppKit
import UniformTypeIdentifiers
#else
import UIKit
#endif

struct Meta: Decodable { let id: String; let name: String; let accent: String?; let net: Bool? }
let meta: Meta = {
    let u = Bundle.main.url(forResource: "app", withExtension: "json")!
    return try! JSONDecoder().decode(Meta.self, from: Data(contentsOf: u))
}()
let selftestPath: String? = {
    let a = CommandLine.arguments
    if let i = a.firstIndex(of: "--selftest") { return a.count > i + 1 ? a[i + 1] : NSTemporaryDirectory() + "selftest.json" }
    return nil
}()

final class PageHandler: NSObject, WKURLSchemeHandler {
    func webView(_ w: WKWebView, start task: WKURLSchemeTask) {
        let path = task.request.url?.path ?? "/"
        guard ["", "/", "/index.html"].contains(path), let u = Bundle.main.url(forResource: "app", withExtension: "html"), let d = try? Data(contentsOf: u) else {
            task.didFailWithError(URLError(.fileDoesNotExist)); return
        }
        let h = ["Content-Type": "text/html; charset=utf-8", "Content-Length": "\(d.count)", "Cache-Control": "no-store"]
        task.didReceive(HTTPURLResponse(url: task.request.url!, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: h)!)
        task.didReceive(d); task.didFinish()
    }
    func webView(_ w: WKWebView, stop task: WKURLSchemeTask) {}
}

/// Schlüssel liegen ausschließlich im Schlüsselbund dieses Geräts (nicht in iCloud, nicht im Seiteninhalt).
enum Keys {
    /// Der Schlüsselbund kann beim Gerätestart sekundenlang brauchen: nie auf dem Hauptthread abfragen, immer der Reihe nach
    static let queue = DispatchQueue(label: "opensuite.keys", qos: .userInitiated)
    static func async<T>(_ work: @escaping () -> T, _ done: @escaping (T) -> Void) { queue.async { let r = work(); DispatchQueue.main.async { done(r) } } }
    static func q(_ id: String) -> [String: Any] { [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: Bundle.main.bundleIdentifier ?? "opensuite", kSecAttrAccount as String: id] }
    static func get(_ id: String) -> String? {
        var x = q(id); x[kSecReturnData as String] = true; var r: CFTypeRef?
        return SecItemCopyMatching(x as CFDictionary, &r) == errSecSuccess ? (r as? Data).flatMap { String(data: $0, encoding: .utf8) } : nil
    }
    static func set(_ id: String, _ v: String) -> OSStatus {
        if v.isEmpty { let d = SecItemDelete(q(id) as CFDictionary); return d == errSecItemNotFound ? errSecSuccess : d }
        let neu: [String: Any] = [kSecValueData as String: Data(v.utf8), kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
        let u = SecItemUpdate(q(id) as CFDictionary, neu as CFDictionary); if u != errSecItemNotFound { return u } // vorhandenen Eintrag ersetzen, nie vorher löschen
        return SecItemAdd(q(id).merging(neu) { $1 } as CFDictionary, nil)
    }
}

/// Netzabrufe für OpenHarness (nur wenn app.json „net“ erlaubt): Antwort wird stückweise an die Seite gereicht.
final class Net: NSObject, URLSessionDataDelegate {
    weak var web: WKWebView?
    private var ids: [Int: String] = [:]; private var tasks: [String: URLSessionDataTask] = [:]
    private lazy var session = URLSession(configuration: .ephemeral, delegate: self, delegateQueue: .main)
    static let keyHeaders = ["anthropic": ("x-api-key", ""), "openai": ("Authorization", "Bearer "), "google": ("x-goog-api-key", ""), "scaleway": ("Authorization", "Bearer "), "elevenlabs": ("xi-api-key", "")]
    static let keyHosts = ["anthropic": "api.anthropic.com", "openai": "api.openai.com", "google": "generativelanguage.googleapis.com", "scaleway": "api.scaleway.ai", "elevenlabs": "api.elevenlabs.io"]
    static func allowed(_ u: URL) -> Bool {
        guard u.scheme == "https", let h = u.host?.lowercased(), h.contains("."), !h.contains(":") else { return false }
        if h.hasSuffix(".local") || h.hasSuffix(".internal") || h.hasSuffix(".localhost") || h.range(of: #"^[0-9.]+$"#, options: .regularExpression) != nil { return false }
        return true
    }
    /// Der Schlüssel (falls gebraucht) wird vorher im Hintergrund gelesen und hier nur eingesetzt
    func start(_ m: [String: Any], _ secret: String?) -> String? {
        guard let id = m["id"] as? String, let s = m["url"] as? String, let u = URL(string: s), Net.allowed(u) else { return "Adresse nicht erlaubt" }
        var r = URLRequest(url: u, timeoutInterval: 600); r.httpMethod = m["method"] as? String ?? "GET"
        for (k, v) in m["headers"] as? [String: String] ?? [:] { r.setValue(v, forHTTPHeaderField: k) }
        if let b = m["body"] as? String { r.httpBody = Data(b.utf8) }
        // Der Schlüssel wird erst hier eingesetzt und nur für die Adresse seines Anbieters
        // („<anbieter>.neu“ ist ein eingegebener, noch ungeprüfter Schlüssel)
        if let slot = m["key"] as? String, let p = slot.split(separator: ".").first.map(String.init), let h = Net.keyHeaders[p] {
            guard Net.keyHosts[p] == u.host, let k = secret else { return "Kein Schlüssel hinterlegt" }
            r.setValue(h.1 + k, forHTTPHeaderField: h.0)
        }
        let t = session.dataTask(with: r); ids[t.taskIdentifier] = id; tasks[id] = t; t.resume(); return nil
    }
    func stop(_ id: String) { tasks[id]?.cancel() }
    private func emit(_ id: String, _ o: [String: Any]) { web?.callAsyncJavaScript("window.__net?.(id, o)", arguments: ["id": id, "o": o], in: nil, in: .page) }
    func urlSession(_ s: URLSession, dataTask t: URLSessionDataTask, didReceive r: URLResponse, completionHandler c: @escaping (URLSession.ResponseDisposition) -> Void) {
        if let id = ids[t.taskIdentifier], let h = r as? HTTPURLResponse {
            var hs: [String: String] = [:]; for (k, v) in h.allHeaderFields { hs["\(k)".lowercased()] = "\(v)" }
            emit(id, ["status": h.statusCode, "headers": hs, "url": h.url?.absoluteString ?? ""])
        }
        c(.allow)
    }
    func urlSession(_ s: URLSession, dataTask t: URLSessionDataTask, didReceive d: Data) { if let id = ids[t.taskIdentifier] { emit(id, ["data": d.base64EncodedString()]) } }
    func urlSession(_ s: URLSession, task t: URLSessionTask, didCompleteWithError e: Error?) {
        guard let id = ids.removeValue(forKey: t.taskIdentifier) else { return }; tasks[id] = nil
        emit(id, e == nil ? ["end": true] : ["error": e!.localizedDescription])
    }
    func urlSession(_ s: URLSession, task t: URLSessionTask, willPerformHTTPRedirection r: HTTPURLResponse, newRequest n: URLRequest, completionHandler c: @escaping (URLRequest?) -> Void) {
        var q = n; for h in Net.keyHeaders.values { if n.url?.host != t.originalRequest?.url?.host { q.setValue(nil, forHTTPHeaderField: h.0) } }
        c(n.url.map(Net.allowed) == true ? q : nil)
    }
}

final class Shell: NSObject, WKScriptMessageHandlerWithReply, WKUIDelegate, WKNavigationDelegate {
    let web: WKWebView
    let net = Net()
    private var files: [String: URL] = [:]
    var onTheme: ((Bool) -> Void)?

    override init() {
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(PageHandler(), forURLScheme: "opensuite")
        c.preferences.isElementFullscreenEnabled = true
        c.mediaTypesRequiringUserActionForPlayback = []
        #if os(iOS)
        c.allowsInlineMediaPlayback = true
        #endif
        #if os(iOS)
        // Kein ungewolltes Heranzoomen beim Antippen von Eingabefeldern
        c.userContentController.addUserScript(WKUserScript(source: "{const m=document.querySelector('meta[name=viewport]');if(m)m.content+=',maximum-scale=1,user-scalable=no'}", injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        #endif
        web = WKWebView(frame: CGRect(x: 0, y: 0, width: 1360, height: 860), configuration: c)
        super.init()
        c.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "open")
        web.uiDelegate = self; web.navigationDelegate = self; net.web = web
        #if os(iOS)
        web.scrollView.isScrollEnabled = false; web.scrollView.bounces = false; web.scrollView.contentInsetAdjustmentBehavior = .never
        web.isOpaque = false; web.allowsLinkPreview = false
        #else
        web.setValue(false, forKey: "drawsBackground")
        #endif
        if #available(macOS 13.3, iOS 16.4, *) { web.isInspectable = selftestPath != nil }
        web.load(URLRequest(url: URL(string: "opensuite://app/")!))
    }

    func webView(_ w: WKWebView, didFinish n: WKNavigation!) {
        guard selftestPath != nil, let u = Bundle.main.url(forResource: "selftest", withExtension: "js"), let s = try? String(contentsOf: u, encoding: .utf8) else { return }
        w.evaluateJavaScript(s) { _, _ in }
    }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }

    // Nur die eigene Hauptseite darf die native Schicht nutzen, nie ein eingebetteter Rahmen
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage, replyHandler reply: @escaping (Any?, String?) -> Void) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.protocol == "opensuite", let o = m.body as? [String: Any], let cmd = o["cmd"] as? String else { return reply(nil, "Nicht erlaubt") }
        switch cmd {
        case "chunk":
            guard let id = o["id"] as? String, let d = Data(base64Encoded: o["data"] as? String ?? "") else { return reply(nil, "Ungültige Daten") }
            do {
                if files[id] == nil { let u = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString); try Data().write(to: u); files[id] = u }
                let h = try FileHandle(forWritingTo: files[id]!); try h.seekToEnd(); try h.write(contentsOf: d); try h.close(); reply(true, nil)
            } catch { reply(nil, error.localizedDescription) }
        case "save":
            guard let id = o["id"] as? String, let tmp = files.removeValue(forKey: id) else { return reply(nil, "Datei fehlt") }
            let name = (o["name"] as? String ?? "Datei").replacingOccurrences(of: "/", with: "_")
            save(tmp, name) { reply($0 ? "saved" : "cancelled", nil) }
        case "print": printPage(o["name"] as? String ?? meta.name); reply(true, nil)
        case "theme": onTheme?(o["light"] as? Bool ?? false); reply(true, nil)
        case "key.has": let id = o["id"] as? String ?? ""; Keys.async({ Keys.get(id) != nil }) { reply($0, nil) }
        case "key.set": let id = o["id"] as? String ?? "", v = o["value"] as? String ?? ""; Keys.async({ Keys.set(id, v) }) { st in reply(st == errSecSuccess, st == errSecSuccess ? nil : "Schlüsselbund-Fehler \(st)") }
        case "net.start":
            guard meta.net == true else { return reply(nil, "Nicht erlaubt") }
            let slot = o["key"] as? String
            Keys.async({ slot.flatMap(Keys.get) }) { [net] k in let e = net.start(o, k); reply(e == nil, e) }
        case "net.stop": net.stop(o["id"] as? String ?? ""); reply(true, nil)
        case "selftest":
            if let p = selftestPath, let s = o["step"] as? String { try? s.write(toFile: p + ".schritt", atomically: true, encoding: .utf8) }
            if let p = selftestPath, let s = o["data"] as? String { try? s.write(toFile: p, atomically: true, encoding: .utf8); NSLog("SELFTEST %@", s) }
            reply(true, nil)
        default: reply(nil, "Unbekannt")
        }
    }

    // Externe Links im Standardbrowser, die App selbst bleibt im Fenster
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler d: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = a.request.url else { return d(.cancel) }
        if ["opensuite", "about", "blob", "data"].contains(u.scheme ?? "") { return d(.allow) }
        if a.navigationType == .linkActivated, ["https", "http", "mailto", "tel"].contains(u.scheme ?? "") { openExternal(u) }
        d(.cancel)
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url, ["https", "http", "mailto"].contains(u.scheme ?? "") { openExternal(u) }
        return nil
    }
    func webView(_ w: WKWebView, requestMediaCapturePermissionFor o: WKSecurityOrigin, initiatedByFrame f: WKFrameInfo, type: WKMediaCaptureType, decisionHandler d: @escaping (WKPermissionDecision) -> Void) { d(f.isMainFrame ? .grant : .deny) }

    #if os(macOS)
    func openExternal(_ u: URL) { NSWorkspace.shared.open(u) }
    func save(_ tmp: URL, _ name: String, _ done: @escaping (Bool) -> Void) {
        let p = NSSavePanel(); p.nameFieldStringValue = name; p.canCreateDirectories = true; p.isExtensionHidden = false
        let fin: (NSApplication.ModalResponse) -> Void = { r in
            guard r == .OK, let u = p.url else { try? FileManager.default.removeItem(at: tmp); return done(false) }
            do { if FileManager.default.fileExists(atPath: u.path) { try FileManager.default.removeItem(at: u) }; try FileManager.default.moveItem(at: tmp, to: u); done(true) }
            catch { NSAlert(error: error).runModal(); done(false) }
        }
        if let win = web.window { p.beginSheetModal(for: win, completionHandler: fin) } else { fin(p.runModal()) }
    }
    func printPage(_ name: String) {
        let i = NSPrintInfo.shared.copy() as! NSPrintInfo; i.horizontalPagination = .fit; i.verticalPagination = .automatic
        let op = web.printOperation(with: i); op.jobTitle = name; op.view?.frame = NSRect(origin: .zero, size: i.paperSize)
        if let win = web.window { op.runModal(for: win, delegate: nil, didRun: nil, contextInfo: nil) }
    }
    func webView(_ w: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo, completionHandler c: @escaping ([URL]?) -> Void) {
        let o = NSOpenPanel(); o.allowsMultipleSelection = p.allowsMultipleSelection; o.canChooseDirectories = p.allowsDirectories; o.canChooseFiles = true
        if let win = w.window { o.beginSheetModal(for: win) { c($0 == .OK ? o.urls : nil) } } else { c(o.runModal() == .OK ? o.urls : nil) }
    }
    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler c: @escaping () -> Void) { let a = NSAlert(); a.messageText = m; a.runModal(); c() }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler c: @escaping (Bool) -> Void) { let a = NSAlert(); a.messageText = m; a.addButton(withTitle: "OK"); a.addButton(withTitle: "Abbrechen"); c(a.runModal() == .alertFirstButtonReturn) }
    #else
    var top: UIViewController? { var v = web.window?.rootViewController; while let n = v?.presentedViewController { v = n }; return v }
    func openExternal(_ u: URL) { UIApplication.shared.open(u) }
    func save(_ tmp: URL, _ name: String, _ done: @escaping (Bool) -> Void) {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString), u = dir.appendingPathComponent(name)
        do { try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true); try FileManager.default.moveItem(at: tmp, to: u) } catch { return done(false) }
        // Teilen-Blatt: „In Dateien sichern“, AirDrop, andere Apps
        let s = UIActivityViewController(activityItems: [u], applicationActivities: nil)
        s.popoverPresentationController?.sourceView = web; s.popoverPresentationController?.sourceRect = CGRect(x: web.bounds.maxX - 40, y: 20, width: 1, height: 1)
        s.completionWithItemsHandler = { _, ok, _, _ in try? FileManager.default.removeItem(at: dir); done(ok) }
        guard let t = top else { return done(false) }; t.present(s, animated: true)
    }
    func printPage(_ name: String) {
        let c = UIPrintInteractionController.shared; let i = UIPrintInfo(dictionary: nil); i.jobName = name; i.outputType = .general
        c.printInfo = i; c.printFormatter = web.viewPrintFormatter()
        if UIDevice.current.userInterfaceIdiom == .pad { c.present(from: CGRect(x: web.bounds.maxX - 40, y: 20, width: 1, height: 1), in: web, animated: true) } else { c.present(animated: true) }
    }
    private func alert(_ m: String, _ acts: [UIAlertAction]) { let a = UIAlertController(title: nil, message: m, preferredStyle: .alert); acts.forEach(a.addAction); top?.present(a, animated: true) }
    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler c: @escaping () -> Void) { guard top != nil else { return c() }; alert(m, [UIAlertAction(title: "OK", style: .default) { _ in c() }]) }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler c: @escaping (Bool) -> Void) { guard top != nil else { return c(false) }; alert(m, [UIAlertAction(title: "Abbrechen", style: .cancel) { _ in c(false) }, UIAlertAction(title: "OK", style: .default) { _ in c(true) }]) }
    #endif
}

#if os(macOS)
let DARK = NSColor(srgbRed: 22/255, green: 22/255, blue: 23/255, alpha: 1), LIGHT = NSColor(srgbRed: 236/255, green: 236/255, blue: 238/255, alpha: 1)

final class AppDelegate: NSObject, NSApplicationDelegate {
    var win: NSWindow!; var shell: Shell!
    func applicationDidFinishLaunching(_ n: Notification) {
        shell = Shell()
        win = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1360, height: 860), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        win.title = meta.name; win.minSize = NSSize(width: 420, height: 520); win.isReleasedWhenClosed = false; win.contentView = shell.web
        win.appearance = NSAppearance(named: .darkAqua); win.backgroundColor = DARK; win.titlebarAppearsTransparent = true
        shell.onTheme = { [weak self] l in self?.win.appearance = NSAppearance(named: l ? .aqua : .darkAqua); self?.win.backgroundColor = l ? LIGHT : DARK }
        win.center(); if selftestPath == nil { win.setFrameAutosaveName("Hauptfenster") }
        win.makeKeyAndOrderFront(nil); win.makeFirstResponder(shell.web); NSApp.activate(ignoringOtherApps: true)
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { true }
    // Beim Beenden kurz warten, damit die letzte Änderung sicher gespeichert ist
    func applicationShouldTerminate(_ s: NSApplication) -> NSApplication.TerminateReply {
        shell.web.callAsyncJavaScript("await window.__openApp?.save?.()", arguments: [:], in: nil, in: .page) { _ in s.reply(toApplicationShouldTerminate: true) }
        return .terminateLater
    }
    @objc func printDoc(_ s: Any?) { shell.printPage(win.title) }
}

func menu() -> NSMenu {
    let bar = NSMenu()
    func add(_ title: String, _ items: [NSMenuItem]) { let m = NSMenu(title: title); items.forEach(m.addItem); let i = NSMenuItem(); i.submenu = m; bar.addItem(i) }
    func it(_ t: String, _ s: Selector?, _ k: String = "", _ mod: NSEvent.ModifierFlags = .command) -> NSMenuItem { let i = NSMenuItem(title: t, action: s, keyEquivalent: k); i.keyEquivalentModifierMask = mod; return i }
    add(meta.name, [it("Über \(meta.name)", #selector(NSApplication.orderFrontStandardAboutPanel(_:))), .separator(), it("\(meta.name) ausblenden", #selector(NSApplication.hide(_:)), "h"), it("Andere ausblenden", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]), .separator(), it("\(meta.name) beenden", #selector(NSApplication.terminate(_:)), "q")])
    add("Ablage", [it("Fenster schließen", #selector(NSWindow.performClose(_:)), "w"), it("Drucken …", #selector(AppDelegate.printDoc(_:)), "p")])
    add("Bearbeiten", [it("Ausschneiden", #selector(NSText.cut(_:)), "x"), it("Kopieren", #selector(NSText.copy(_:)), "c"), it("Einsetzen", #selector(NSText.paste(_:)), "v"), it("Alles auswählen", #selector(NSText.selectAll(_:)), "a")])
    add("Fenster", [it("Im Dock ablegen", #selector(NSWindow.performMiniaturize(_:)), "m"), it("Zoomen", #selector(NSWindow.performZoom(_:))), it("Vollbild", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])])
    return bar
}

@main struct Main { static func main() { let a = NSApplication.shared, d = AppDelegate(); a.delegate = d; a.setActivationPolicy(.regular); a.mainMenu = menu(); withExtendedLifetime(d) { a.run() } } }
#else
let DARK = UIColor(red: 22/255, green: 22/255, blue: 23/255, alpha: 1), LIGHT = UIColor(red: 236/255, green: 236/255, blue: 238/255, alpha: 1)

final class Root: UIViewController {
    let shell = Shell(); var light = false
    override var preferredStatusBarStyle: UIStatusBarStyle { light ? .darkContent : .lightContent }
    override func viewDidLoad() {
        super.viewDidLoad(); view.backgroundColor = DARK; let w = shell.web; w.translatesAutoresizingMaskIntoConstraints = false; view.addSubview(w)
        let g = view.safeAreaLayoutGuide
        // Unten bis zur Tastatur bzw. zum sicheren Bereich, damit nichts unter Kerbe oder Home-Anzeige liegt
        NSLayoutConstraint.activate([w.topAnchor.constraint(equalTo: g.topAnchor), w.leadingAnchor.constraint(equalTo: g.leadingAnchor), w.trailingAnchor.constraint(equalTo: g.trailingAnchor), w.bottomAnchor.constraint(equalTo: g.bottomAnchor)])
        shell.onTheme = { [weak self] l in self?.light = l; self?.view.backgroundColor = l ? LIGHT : DARK; self?.setNeedsStatusBarAppearanceUpdate() }
    }
}
final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    func scene(_ s: UIScene, willConnectTo x: UISceneSession, options o: UIScene.ConnectionOptions) {
        guard let ws = s as? UIWindowScene else { return }
        let w = UIWindow(windowScene: ws); w.rootViewController = Root(); w.makeKeyAndVisible(); window = w
    }
    // Beim Verlassen der App sofort speichern
    func sceneWillResignActive(_ s: UIScene) {
        guard let r = window?.rootViewController as? Root else { return }
        let id = UIApplication.shared.beginBackgroundTask(); r.shell.web.callAsyncJavaScript("await window.__openApp?.save?.()", arguments: [:], in: nil, in: .page) { _ in UIApplication.shared.endBackgroundTask(id) }
    }
}
@main final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ a: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool { true }
    func application(_ a: UIApplication, configurationForConnecting s: UISceneSession, options o: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let c = UISceneConfiguration(name: "Standard", sessionRole: s.role); c.delegateClass = SceneDelegate.self; return c
    }
}
#endif
