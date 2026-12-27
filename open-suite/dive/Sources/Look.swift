import AppKit
import ApplicationServices
import ImageIO
import ScreenCaptureKit
import UniformTypeIdentifiers
import os

/// Bildschirmfotos, schon beim Aufnehmen verkleinert. Der Ring selbst
/// ist nie mit drauf. Nichts davon wird auf die Festplatte geschrieben.
final class Eyes: @unchecked Sendable {
    /// Bildschirmpunkte pro Bildpixel.
    private(set) var scale: CGFloat = 1
    private(set) var pixels = CGSize(width: 1344, height: 840)
    private var filter: SCContentFilter?
    private let longEdge: CGFloat = 1344
    /// Einziges eigenes Fenster, das mit aufs Bild darf: die Zeichnung.
    private var shown: CGWindowID?
    func show(window: CGWindowID?) { if shown != window { shown = window; filter = nil } }

    init() { measure() }

    func measure() {
        let b = CGDisplayBounds(CGMainDisplayID())
        guard b.width > 0 else { return }
        scale = max(1, max(b.width, b.height) / longEdge)
        pixels = CGSize(width: (b.width / scale).rounded(.down), height: (b.height / scale).rounded(.down))
        filter = nil
    }

    private func currentFilter() async throws -> SCContentFilter {
        if let filter { return filter }
        guard CGPreflightScreenCaptureAccess() else { throw HandError.failed("Freigabe „Bildschirmaufnahme“ fehlt") }
        let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
        guard let display = content.displays.first(where: { $0.displayID == CGMainDisplayID() }) ?? content.displays.first
        else { throw HandError.failed("Kein Bildschirm gefunden") }
        let me = content.applications.filter { $0.processID == getpid() }
        let f = SCContentFilter(display: display, excludingApplications: me, exceptingWindows: content.windows.filter { $0.windowID == shown })
        filter = f
        return f
    }

    /// Das ganze Bild, so wie Claude es bekommt.
    func frame() async throws -> CGImage {
        let c = SCStreamConfiguration()
        c.width = Int(pixels.width)
        c.height = Int(pixels.height)
        c.showsCursor = false
        return try await grab(c)
    }
    func screenshot() async throws -> Data { try Self.pack(try await frame()) }
    static func pack(_ image: CGImage) throws -> Data { try jpeg(image, 0.62) }

    func zoom(_ r: CGRect) async throws -> Data {
        let c = SCStreamConfiguration()
        c.sourceRect = CGRect(x: r.minX * scale, y: r.minY * scale, width: r.width * scale, height: r.height * scale)
        let f = min(pixels.width / r.width, pixels.height / r.height)
        c.width = max(28, Int(r.width * f))
        c.height = max(28, Int(r.height * f))
        c.showsCursor = false
        return try await shoot(c, quality: 0.72)
    }

    private func shoot(_ c: SCStreamConfiguration, quality: Double) async throws -> Data { try Self.jpeg(try await grab(c), quality) }

    func grab(_ c: SCStreamConfiguration) async throws -> CGImage {
        do {
            return try await SCScreenshotManager.captureImage(contentFilter: try await currentFilter(), configuration: c)
        } catch let e as HandError { throw e } catch {
            filter = nil // Bildschirm hat gewechselt: einmal frisch versuchen
            return try await SCScreenshotManager.captureImage(contentFilter: try await currentFilter(), configuration: c)
        }
    }

    static func jpeg(_ image: CGImage, _ quality: Double) throws -> Data {
        let out = NSMutableData()
        guard let d = CGImageDestinationCreateWithData(out, UTType.jpeg.identifier as CFString, 1, nil) else { throw HandError.failed("Bild ließ sich nicht packen") }
        CGImageDestinationAddImage(d, image, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
        guard CGImageDestinationFinalize(d) else { throw HandError.failed("Bild ließ sich nicht packen") }
        return out as Data
    }
}

/// Liest über die Bedienungshilfen, welche Knöpfe und Felder das vordere Fenster
/// hat und wo sie liegen. Damit trifft Claude auf Anhieb, statt zu schätzen.
enum Outline {
    private static let useful: [String: String] = [
        "AXButton": "Knopf", "AXTextField": "Feld", "AXTextArea": "Textfeld", "AXCheckBox": "Schalter",
        "AXRadioButton": "Auswahl", "AXPopUpButton": "Menüknopf", "AXMenuButton": "Menüknopf", "AXLink": "Link",
        "AXComboBox": "Feld", "AXSlider": "Regler", "AXRow": "Zeile", "AXMenuItem": "Menüpunkt", "AXSwitch": "Schalter",
        "AXDisclosureTriangle": "Aufklapper", "AXSearchField": "Suchfeld", "AXTab": "Tab",
    ]
    private static let names = [kAXRoleAttribute, kAXTitleAttribute, kAXDescriptionAttribute, kAXValueAttribute,
                                kAXPositionAttribute, kAXSizeAttribute, kAXChildrenAttribute, kAXSubroleAttribute, kAXFocusedAttribute, kAXEnabledAttribute]

    static func attr(_ e: AXUIElement, _ name: String) -> CFTypeRef? {
        var v: CFTypeRef?
        return AXUIElementCopyAttributeValue(e, name as CFString, &v) == .success ? v : nil
    }

    static func element(_ any: CFTypeRef?) -> AXUIElement? {
        guard let any, CFGetTypeID(any) == AXUIElementGetTypeID() else { return nil }
        return unsafeDowncast(any, to: AXUIElement.self)
    }

    static func value(_ e: AXUIElement) -> String { attr(e, kAXValueAttribute) as? String ?? "" }
    static func placeholder(_ e: AXUIElement) -> String { attr(e, kAXPlaceholderValueAttribute) as? String ?? "" }
    /// Steht im Feld schon eigener Text (und nicht nur der graue Platzhalter)?
    static func hasDraft(_ e: AXUIElement) -> Bool {
        let v = Hands.squash(value(e))
        return !v.isEmpty && v != Hands.squash(placeholder(e))
    }
    static func isFocused(_ e: AXUIElement) -> Bool { attr(e, kAXFocusedAttribute) as? Bool ?? false }

    struct Node {
        var role = "", title = "", value = "", subrole = ""
        var frame = CGRect.zero
        var focused = false, enabled = true
        var children: [AXUIElement] = []
    }

    /// Alle Angaben eines Elements in einer einzigen Anfrage, das spart viel Zeit.
    static func read(_ e: AXUIElement) -> Node {
        var out: CFArray?
        guard AXUIElementCopyMultipleAttributeValues(e, names as CFArray, [], &out) == .success,
              let v = out as? [AnyObject], v.count == names.count else { return Node() }
        var n = Node()
        n.role = v[0] as? String ?? ""
        n.subrole = v[7] as? String ?? ""
        let title = v[1] as? String ?? "", desc = v[2] as? String ?? ""
        n.title = title.isEmpty ? desc : title
        if n.subrole != "AXSecureTextField" {
            n.value = (v[3] as? String) ?? (v[3] as? NSNumber).map { "\($0)" } ?? ""
        }
        var p = CGPoint.zero, s = CGSize.zero
        if CFGetTypeID(v[4]) == AXValueGetTypeID() { AXValueGetValue(v[4] as! AXValue, .cgPoint, &p) }
        if CFGetTypeID(v[5]) == AXValueGetTypeID() { AXValueGetValue(v[5] as! AXValue, .cgSize, &s) }
        n.frame = CGRect(origin: p, size: s)
        n.children = v[6] as? [AXUIElement] ?? []
        n.focused = v[8] as? Bool ?? false
        n.enabled = v[9] as? Bool ?? true
        return n
    }

    private static func clean(_ s: String, _ limit: Int) -> String {
        let one = s.split(whereSeparator: \.isWhitespace).joined(separator: " ").replacingOccurrences(of: "\"", with: "'")
        return one.count > limit ? String(one.prefix(limit)) + "…" : one
    }

    private static func firstText(_ kids: [AXUIElement], depth: Int = 3) -> String {
        for k in kids.prefix(6) {
            let n = read(k)
            if n.role == "AXStaticText", !n.value.isEmpty { return n.value }
            if !n.title.isEmpty { return n.title }
            if depth > 0 { let t = firstText(n.children, depth: depth - 1); if !t.isEmpty { return t } }
        }
        return ""
    }

    /// Was Claude zuletzt in der Liste gesehen hat. Klickt es auf eine dieser Stellen, wird
    /// direkt davor nachgesehen, ob der Knopf inzwischen woanders ist.
    struct Seen { let element: AXUIElement; let box: CGRect; let role: String; let name: String }
    static let seen = OSAllocatedUnfairLock(uncheckedState: [Seen]())

    private static let woken = OSAllocatedUnfairLock(initialState: [pid_t: (done: Bool, at: Date)]())

    /// Electron-Apps wie Blockbench, Claude oder VS Code zeigen ihre Knöpfe erst etwa 2 s nach diesem Hinweis.
    /// Startet die App noch, kommt er nicht an: dann noch einmal. War er angekommen, nie wieder, sonst fangen die 2 s von vorn an.
    static func root(_ pid: pid_t) -> AXUIElement {
        let app = AXUIElementCreateApplication(pid)
        AXUIElementSetMessagingTimeout(app, 0.25)
        let ask = woken.withLock { w in
            if let x = w[pid], x.done || Date().timeIntervalSince(x.at) < 0.12 { return false }
            w[pid] = (false, Date()); return true
        }
        if ask {
            let answer = AXUIElementSetAttributeValue(app, "AXManualAccessibility" as CFString, kCFBooleanTrue)
            woken.withLock { $0[pid] = (answer != .cannotComplete, Date()) }
        }
        return app
    }
    /// Eine App ist gerade gestartet oder nach vorne gekommen: wecken, bevor Dive sie braucht.
    static func rouse(_ pid: pid_t) {
        guard pid > 0, pid != getpid() else { return }
        Task.detached(priority: .utility) {
            for _ in 0..<60 {
                _ = root(pid)
                if woken.withLock({ $0[pid]?.done == true }) { return }
                try? await Task.sleep(for: .milliseconds(150))
            }
        }
    }
    /// Schläft die Knopfliste dieser App wahrscheinlich noch? Dann hilft nur das Bild.
    static func isDozing(_ pid: pid_t) -> Bool { woken.withLock { w in w[pid].map { !$0.done || Date().timeIntervalSince($0.at) < 3 } ?? true } }

    static func describe(scale: CGFloat, budget: Double = 0.16, limit: Int = 110) -> String {
        guard let front = NSWorkspace.shared.frontmostApplication else { return "" }
        let app = root(front.processIdentifier)
        let window = element(attr(app, kAXFocusedWindowAttribute)) ?? element(attr(app, kAXMainWindowAttribute))
        var lines = ["Vorne: \(front.localizedName ?? "?")" + (window.flatMap { attr($0, kAXTitleAttribute) as? String }.map { ", Fenster „\(clean($0, 80))“" } ?? "")]
        lines += menuTitles(app)
        guard let window else { return lines.joined(separator: "\n") }
        var found: [Seen] = []
        defer { let all = found; seen.withLock { $0 = all } }
        let bounds = read(window).frame.intersection(CGDisplayBounds(CGMainDisplayID()))
        let end = Date().addingTimeInterval(budget)
        var queue = [window], i = 0
        if let menu = element(attr(app, kAXFocusedUIElementAttribute)), read(menu).role.hasPrefix("AXMenu") { queue.insert(menu, at: 0) }
        while i < queue.count, i < 2500, lines.count < limit, Date() < end {
            let e = queue[i], n = read(e); i += 1
            let box = n.frame.intersection(bounds)
            if n.frame.width > 0, box.isNull || box.isEmpty { continue } // nicht sichtbar, also auch die Kinder nicht
            queue += n.children
            guard let kind = useful[n.role], box.width >= 4, box.height >= 4 else { continue }
            var name = clean(n.title, 60)
            if name.isEmpty, ["AXRow", "AXButton", "AXLink"].contains(n.role) { name = clean(firstText(n.children), 60) }
            let hasValue = !n.value.isEmpty && n.value != n.title
            if name.isEmpty, !hasValue, n.role == "AXRow" { continue }
            var line = "\(kind) \"\(name)\" @\(Int(box.midX / scale)),\(Int(box.midY / scale))"
            if ["AXCheckBox", "AXRadioButton", "AXSwitch"].contains(n.role), ["0", "1"].contains(n.value) { line += n.value == "1" ? " (an)" : " (aus)" }
            else if hasValue { line += " =\"\(clean(n.value, 60))\"" }
            if n.focused { line += " (aktiv)" }
            if !n.enabled { line += " (grau)" }
            lines.append(line)
            found.append(Seen(element: e, box: box, role: n.role, name: name))
        }
        return lines.joined(separator: "\n")
    }

    /// Das Eingabefeld für Nachrichten: das unterste Textfeld im Fenster.
    static func composer(pid: pid_t) -> AXUIElement? {
        let app = root(pid)
        guard let window = element(attr(app, kAXFocusedWindowAttribute)) ?? element(attr(app, kAXMainWindowAttribute)) else { return nil }
        let end = Date().addingTimeInterval(0.6)
        var queue = [window], i = 0
        var best: (AXUIElement, CGFloat)?
        while i < queue.count, i < 6000, Date() < end {
            let e = queue[i]; i += 1
            let n = read(e)
            if n.role == "AXTextArea", n.frame.width > 120, n.frame.maxY > (best?.1 ?? 0) { best = (e, n.frame.maxY) }
            queue += n.children
        }
        return best?.0
    }
}
