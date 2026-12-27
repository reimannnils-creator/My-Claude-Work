import AppKit
import ApplicationServices
import ScreenCaptureKit
import Vision
import os

/// Vergleicht eine gesprochene Beschriftung mit dem, was auf dem Bildschirm steht.
enum Match {
    static func score(_ want: String, _ seen: String) -> Double {
        let a = Hands.squash(want), b = Hands.squash(seen)
        guard a.count >= 2, !b.isEmpty, b.count <= 200 else { return 0 }
        if a == b { return 1 }
        let wa = Segmenter.plain(want), wb = Segmenter.plain(seen), share = Double(a.count) / Double(b.count)
        if (" " + wb + " ").contains(" " + wa + " ") { return (b.hasPrefix(a) ? 0.8 : 0.7) + 0.15 * share }
        if b.hasPrefix(a), a.count >= 4 { return 0.62 + 0.2 * share }
        // Ein Hörfehler: „Exportiren“ statt „Exportieren“
        if a.count >= 5, abs(a.count - b.count) <= 1, distance(Array(a), Array(b)) <= (a.count >= 9 ? 2 : 1) { return 0.78 }
        return 0
    }

    private static func distance(_ a: [Character], _ b: [Character]) -> Int {
        var row = Array(0...b.count)
        for i in 1...a.count {
            var last = row[0]; row[0] = i
            for j in 1...b.count {
                let up = row[j]
                row[j] = min(up + 1, row[j - 1] + 1, last + (a[i - 1] == b[j - 1] ? 0 : 1))
                last = up
            }
        }
        return row[b.count]
    }
}

struct Hit {
    let point: CGPoint, score: Double, name: String
    var box = CGRect.zero
    var link = false, enabled = true
    var hidden = false // etwas anderes liegt darüber, etwa ein aufgeklapptes Menü
    var photo = false  // aus dem Bildschirmfoto gelesen, die App selbst meldet ihn nicht
}

/// Wie weit das vordere Fenster ist.
struct Load {
    var busy = false    // lädt noch etwas nach
    var blank = false   // und es ist noch nichts Brauchbares zu sehen
    var url = ""        // bei Webseiten die Adresse
}

extension Outline {
    static let clickable: Set<String> = ["AXButton", "AXLink", "AXMenuItem", "AXMenuButton", "AXPopUpButton", "AXRadioButton", "AXCheckBox", "AXTab", "AXMenuBarItem", "AXSwitch", "AXDisclosureTriangle", "AXTextField", "AXSearchField", "AXComboBox"]

    /// Vorderes Fenster zuerst, dann weitere Fenster und offene Menüs der App.
    private static func roots() -> [AXUIElement] {
        guard let front = NSWorkspace.shared.frontmostApplication else { return [] }
        let app = root(front.processIdentifier)
        var out: [AXUIElement] = []
        func add(_ v: CFTypeRef?) {
            guard let v, CFGetTypeID(v) == AXUIElementGetTypeID() else { return }
            let e = unsafeDowncast(v, to: AXUIElement.self)
            if !out.contains(where: { CFEqual($0, e) }) { out.append(e) }
        }
        if let f = attr(app, kAXFocusedUIElementAttribute), CFGetTypeID(f) == AXUIElementGetTypeID(), read(unsafeDowncast(f, to: AXUIElement.self)).role.hasPrefix("AXMenu") { add(f) }
        add(attr(app, kAXFocusedWindowAttribute)); add(attr(app, kAXMainWindowAttribute))
        for w in (attr(app, kAXWindowsAttribute) as? [AXUIElement] ?? []).prefix(4) { add(w) }
        return out
    }

    /// Diese Programme zeigen die Freigabe- und Passwortfenster von macOS. Dort klickt und tippt Dive nie.
    static let askers = ["com.apple.UserNotificationCenter": "UserNotificationCenter", "com.apple.accessibility.universalAccessAuthWarn": "universalAccessAuthWarn",
                         "com.apple.SecurityAgent": "SecurityAgent", "com.apple.LocalAuthentication.UIAgent": "coreautha", "com.apple.coreservices.uiagent": "CoreServicesUIAgent"]
    /// Liegt an dieser Stelle so ein Fenster obenauf?
    static func isAsker(at p: CGPoint) -> Bool {
        let names = Set(askers.values), list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
        return list.contains { w in
            guard let owner = w[kCGWindowOwnerName as String] as? String, names.contains(owner), let b = w[kCGWindowBounds as String] as? NSDictionary, let r = CGRect(dictionaryRepresentation: b) else { return false }
            return r.contains(p)
        }
    }

    /// Ist vorne ein Dialog, ein ausgeklapptes Blatt oder ein Menü offen?
    static func isAsking() -> Bool {
        guard let front = NSWorkspace.shared.frontmostApplication else { return false }
        let app = root(front.processIdentifier)
        func text(_ e: AXUIElement, _ a: String) -> String { attr(e, a) as? String ?? "" }
        if let f = element(attr(app, kAXFocusedUIElementAttribute)), text(f, kAXRoleAttribute).hasPrefix("AXMenu") { return true }
        guard let w = element(attr(app, kAXFocusedWindowAttribute)) else { return false }
        return text(w, kAXRoleAttribute) == "AXSheet" || ["AXDialog", "AXSystemDialog"].contains(text(w, kAXSubroleAttribute)) || attr(w, kAXModalAttribute) as? Bool == true
            || (attr(w, kAXChildrenAttribute) as? [AXUIElement] ?? []).contains { text($0, kAXRoleAttribute) == "AXSheet" }
    }

    /// Sucht einen Knopf, Link oder Text mit dieser Beschriftung.
    /// below: nur, was nicht höher liegt. Untermenüs liegen nie über ihrer Zeile, gleichnamige Reiter schon.
    /// `inside`: nur dort suchen. „New“ steht im Menü unter „File“, aber auch als Überschrift auf der Startseite.
    static func find(_ want: String, budget: Double = 0.35, exact: Bool = false, below: Double? = nil, inside: CGRect? = nil) -> Hit? {
        let screen = CGDisplayBounds(CGMainDisplayID()), end = Date().addingTimeInterval(budget)
        let search = ["suche", "suchen", "suchfeld", "suchleiste"].contains(Hands.squash(want))
        var best: Hit?, under: Hit?
        for top in roots() {
            var queue = [top], i = 0
            while i < queue.count, i < 5000, Date() < (under == nil ? end : end.addingTimeInterval(0.6)) {
                let n = read(queue[i]); i += 1
                let box = n.frame.intersection(screen)
                if n.frame.width > 0, box.isNull || box.isEmpty { continue }
                queue += n.children
                guard box.width >= 4, box.height >= 4 else { continue }
                if let below, box.midY < below { continue }
                if let inside, !inside.contains(CGPoint(x: box.midX, y: box.midY)) { continue }
                let main = clickable.contains(n.role)
                guard main || ["AXStaticText", "AXImage", "AXHeading", "AXRow", "AXCell", "AXGroup"].contains(n.role) else { continue }
                var s = max(Match.score(want, n.title), n.role == "AXTextArea" ? 0 : Match.score(want, n.value))
                // Leere Felder heißen oft nur wie ihr grauer Hinweis, etwa „Wikipedia durchsuchen“.
                if n.role == "AXTextField" || n.role == "AXComboBox", n.title.isEmpty, let hint = attr(queue[i - 1], kAXPlaceholderValueAttribute) as? String { s = max(s, Match.score(want, hint)) }
                if search, n.role == "AXSearchField" || n.subrole == "AXSearchField" { s = 1 }
                s *= main ? 1 : (n.role == "AXGroup" ? 0.85 : 0.94)
                if !n.enabled { s *= 0.9 }
                guard s > (best?.score ?? 0.6) else { continue }
                var h = Hit(point: CGPoint(x: box.midX, y: box.midY), score: s, name: n.title.isEmpty ? n.value : n.title, box: box, link: n.role == "AXLink", enabled: n.enabled)
                if s >= 0.9, covered(queue[i - 1], h.point) { // Ein Klick träfe das, was darüber liegt.
                    h.hidden = true
                    if s > (under?.score ?? 0) { under = h }
                    continue
                }
                best = h
                if s == 1 { return best }
            }
            if let best, !exact { return best }
        }
        if let best, best.score >= 0.94 || under == nil && !exact { return best }
        if let under, !exact || under.score >= 0.94 { return under }
        return exact ? nil : best
    }
    /// Liegt an dieser Stelle etwas ganz anderes obenauf? Was darin steckt oder es umgibt, zählt nicht.
    private static func covered(_ e: AXUIElement, _ p: CGPoint) -> Bool {
        guard let front = NSWorkspace.shared.frontmostApplication, attr(e, "AXDOMIdentifier") == nil else { return false } // Webseiten melden auch Verdecktes
        var hit: AXUIElement?
        guard AXUIElementCopyElementAtPosition(root(front.processIdentifier), Float(p.x), Float(p.y), &hit) == .success, let hit else { return false }
        if ["AXWindow", "AXWebArea", "AXScrollArea", "AXApplication", "AXSheet"].contains(read(hit).role) { return false } // zu grob, um es zu wissen
        func line(_ e: AXUIElement) -> [AXUIElement] {
            var out = [e]
            while out.count < 7, let up = element(attr(out[out.count - 1], kAXParentAttribute)) { out.append(up) }
            return out
        }
        return !line(e).contains { CFEqual($0, hit) } && !line(hit).contains { CFEqual($0, e) }
    }
    /// Der Zähler „1 / 8“ über der Teileliste in Blockbench: wie viele Teile das offene Modell hat.
    static func parts() -> Int? {
        for top in roots() {
            var queue = [top], i = 0
            while i < queue.count, i < 1500 {
                let n = read(queue[i]); i += 1
                queue += n.children
                if n.role == "AXStaticText", let c = count(n.value.isEmpty ? n.title : n.value) { return c }
            }
        }
        return nil
    }
    /// Die drei Zahlenfelder unter dieser Überschrift, von links nach rechts. Leer: nicht genau drei gefunden.
    static func fields(under row: CGRect) -> [CGPoint] {
        var out: [CGPoint] = []
        for top in roots() {
            var queue = [top], i = 0
            while i < queue.count, i < 4000 {
                let n = read(queue[i]); i += 1
                queue += n.children
                let f = n.frame
                guard f.width >= 8, f.width < 160, f.height >= 8, f.height < 44, f.midY > row.midY + 8, f.midY < row.midY + 44, f.midX > row.minX - 8, f.midX < row.minX + 360,
                      [n.value, n.title].contains(where: { Double($0.trimmingCharacters(in: .whitespacesAndNewlines)) != nil }), !out.contains(where: { abs($0.x - f.midX) < 14 }) else { continue }
                out.append(CGPoint(x: f.midX, y: f.midY))
            }
            if out.count >= 3 { break }
        }
        out.sort { $0.x < $1.x }
        return out.count == 3 ? out : []
    }
    /// Der Knopf mit diesem Namen, der am weitesten rechts sitzt. In Blockbench heißt links ein Menü genauso wie rechts die Arbeitsweise.
    static func rightmost(_ names: [String]) -> Hit? {
        scan().filter { g in names.contains { Match.score($0, g.name) >= 0.94 } }.max { $0.box.midX < $1.box.midX }
            .map { Hit(point: CGPoint(x: $0.box.midX, y: $0.box.midY), score: 1, name: $0.name, box: $0.box) }
    }
    static func count(_ s: String) -> Int? {
        let t = s.split(separator: "/", omittingEmptySubsequences: false).map { $0.trimmingCharacters(in: .whitespaces) }
        guard t.count == 2, let a = Int(t[0]), let b = Int(t[1]), a >= 0, a <= b else { return nil }
        return b
    }

    // MARK: Fürs Gedächtnis

    /// App und Fenster, die gerade vorne sind.
    static func stage() -> (app: String, name: String, version: String, window: CGRect)? {
        guard let front = NSWorkspace.shared.frontmostApplication, let id = front.bundleIdentifier else { return nil }
        let app = root(front.processIdentifier)
        guard let w = element(attr(app, kAXMainWindowAttribute)) ?? element(attr(app, kAXFocusedWindowAttribute)) else { return nil }
        let version = front.bundleURL.flatMap { Bundle(url: $0)?.infoDictionary?["CFBundleShortVersionString"] as? String } ?? ""
        return (id, front.localizedName ?? id, version, read(w).frame)
    }

    /// Alle sichtbaren Bedienelemente mit Namen, auch in Leisten, Menüs und aufgeklappten Fenstern.
    static func scan(budget: Double = 0.4) -> [Memory.Glance] {
        let screen = CGDisplayBounds(CGMainDisplayID()), end = Date().addingTimeInterval(budget)
        let content: Set<String> = ["AXTable", "AXOutline", "AXList", "AXBrowser", "AXTextArea", "AXWebArea"] // hier steht Eigenes, nichts zum Bedienen
        let web = NSWorkspace.shared.frontmostApplication?.bundleIdentifier == "blockbench" // besteht ganz aus einer Webseite, aber aus einer eigenen
        var out: [Memory.Glance] = []
        for top in roots() {
            var queue = [top], i = 0
            while i < queue.count, i < 3000, Date() < end {
                let n = read(queue[i]); i += 1
                let box = n.frame.intersection(screen)
                if n.frame.width > 0, box.isNull || box.isEmpty { continue }
                if content.contains(n.role), !(web && n.role != "AXTextArea") { continue }
                queue += n.children
                if !n.title.isEmpty, box.width >= 6, box.height >= 6, clickable.contains(n.role) || n.role == "AXColorWell" { out.append(.init(name: n.title, role: n.role, box: n.frame)) }
            }
        }
        return out
    }

    /// Was liegt genau hier, und heißt es so wie erwartet?
    static func at(_ p: CGPoint, is name: String) -> Hit? {
        guard let front = NSWorkspace.shared.frontmostApplication else { return nil }
        var hit: AXUIElement?
        guard AXUIElementCopyElementAtPosition(root(front.processIdentifier), Float(p.x), Float(p.y), &hit) == .success, var e = hit else { return nil }
        for up in 0..<5 {
            let n = read(e)
            if n.role == "AXWindow" { return nil }
            // Manche Menüs melden die ganze Zeile. Der Name steht dann in dem Text darin.
            if up == 0, let k = n.children.prefix(6).map(read).first(where: { $0.frame.contains(p) && (Match.score(name, $0.value) >= 0.94 || Match.score(name, $0.title) >= 0.94) }) {
                return Hit(point: CGPoint(x: k.frame.midX, y: k.frame.midY), score: 1, name: k.title.isEmpty ? k.value : k.title, box: k.frame, enabled: n.enabled)
            }
            if Match.score(name, n.title) >= 0.94 || Match.score(name, n.value) >= 0.94, n.frame.width < 700 {
                return Hit(point: CGPoint(x: n.frame.midX, y: n.frame.midY), score: 1, name: n.title.isEmpty ? n.value : n.title, box: n.frame, link: n.role == "AXLink", enabled: n.enabled)
            }
            guard let up = element(attr(e, kAXParentAttribute)) else { return nil }
            e = up
        }
        return nil
    }
    /// Ist der Schalter an dieser Stelle schon an?
    static func isOn(at p: CGPoint) -> Bool {
        guard let front = NSWorkspace.shared.frontmostApplication else { return false }
        var hit: AXUIElement?
        guard AXUIElementCopyElementAtPosition(root(front.processIdentifier), Float(p.x), Float(p.y), &hit) == .success, let hit else { return false }
        let n = read(hit)
        return ["AXCheckBox", "AXRadioButton"].contains(n.role) && n.value == "1"
    }
    /// Wie viele Fenster die vordere App gerade zeigt, auch aufgeklappte, solange sie noch ausblenden.
    static func windows() -> Int {
        guard let pid = NSWorkspace.shared.frontmostApplication?.processIdentifier else { return 0 }
        let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
        return list.filter { ($0[kCGWindowOwnerPID as String] as? pid_t) == pid && ($0[kCGWindowAlpha as String] as? Double ?? 1) > 0.02 }.count
    }
    /// Wie viele Ebenen das Bild in Pixelmator Pro hat. nil: Die Ebenenleiste ist zu.
    static func layers() -> Int? {
        guard let front = NSWorkspace.shared.frontmostApplication, let w = element(attr(root(front.processIdentifier), kAXMainWindowAttribute)) else { return nil }
        var queue = [w], i = 0
        while i < queue.count, i < 200 {
            let n = read(queue[i]); i += 1
            if ["AXTable", "AXOutline"].contains(n.role), n.frame.midX < 400, let rows = attr(queue[i - 1], kAXRowsAttribute) as? [AXUIElement] { return rows.count }
            if ["AXPopover", "AXLayoutArea", "AXToolbar"].contains(n.role) { continue }
            queue += n.children
        }
        return nil
    }
    /// Spalten und Zeilen der Farbtafel, die zu dem Farbknopf an dieser Stelle gehört. Das gerade benutzte Feld heißt anders und fehlt, darum zählt die Lage.
    static func swatches(of p: CGPoint) -> (x: [Double], y: [Double]) {
        guard let front = NSWorkspace.shared.frontmostApplication else { return ([], []) }
        var hit: AXUIElement?
        guard AXUIElementCopyElementAtPosition(root(front.processIdentifier), Float(p.x), Float(p.y), &hit) == .success, var e = hit else { return ([], []) }
        if read(e).role != "AXColorWell", let up = element(attr(e, kAXParentAttribute)) { e = up }
        var queue = [e], i = 0, boxes: [CGRect] = []
        while i < queue.count, i < 220 {
            let n = read(queue[i]); i += 1
            if n.role == "AXImage", n.title == "swatchBorder", n.frame.width > 8 { boxes.append(n.frame); continue }
            queue += n.children
        }
        return (lanes(boxes.map { Double($0.midX) }), lanes(boxes.map { Double($0.midY) }))
    }
    /// Fasst fast gleiche Werte zusammen.
    static func lanes(_ v: [Double]) -> [Double] {
        var out: [Double] = []
        for x in v.sorted() where out.isEmpty || x - out[out.count - 1] > 6 { out.append(x) }
        return out
    }
    static func value(at p: CGPoint) -> String {
        guard let front = NSWorkspace.shared.frontmostApplication else { return "" }
        var hit: AXUIElement?
        guard AXUIElementCopyElementAtPosition(root(front.processIdentifier), Float(p.x), Float(p.y), &hit) == .success, let hit else { return "" }
        return attr(hit, kAXValueAttribute).map { "\($0)" } ?? ""
    }
    /// Welche Zahl steht an dieser Stelle?
    static func digits(at p: CGPoint) -> String? {
        guard let front = NSWorkspace.shared.frontmostApplication else { return nil }
        var hit: AXUIElement?
        guard AXUIElementCopyElementAtPosition(root(front.processIdentifier), Float(p.x), Float(p.y), &hit) == .success, let hit else { return nil }
        let n = read(hit)
        for t in [n.value, n.title] + n.children.prefix(3).flatMap({ let k = read($0); return [k.value, k.title] }) {
            let s = t.trimmingCharacters(in: .whitespacesAndNewlines)
            if Double(s) != nil { return s }
        }
        return nil
    }
    /// Die Arbeitsfläche des vorderen Fensters: sein größter Rollbereich.
    static func paper() -> CGRect? {
        guard let front = NSWorkspace.shared.frontmostApplication else { return nil }
        let app = root(front.processIdentifier)
        guard let w = element(attr(app, kAXMainWindowAttribute)) ?? element(attr(app, kAXFocusedWindowAttribute)) else { return nil }
        var queue = [w], i = 0, best = CGRect.null
        while i < queue.count, i < 60 {
            let n = read(queue[i]); i += 1
            if n.role == "AXLayoutArea", n.frame.width > 200, n.frame.height > 200 { best = n.frame; break } // Bild in Pixelmator Pro
            if n.role == "AXScrollArea" { if best.isNull || n.frame.width * n.frame.height > best.width * best.height { best = n.frame }; continue }
            if ["AXWindow", "AXSplitGroup", "AXGroup"].contains(n.role) { queue += n.children }
        }
        let seen = best.intersection(CGDisplayBounds(CGMainDisplayID()))
        return seen.isNull || seen.width < 200 || seen.height < 200 ? nil : seen
    }

    /// Was Pages, Numbers und Keynote gerade zeigen.
    enum Desk { case nothing, document, panel(CGPoint), chooser(blank: CGPoint?, create: CGPoint) }
    static func desk() -> Desk {
        guard let front = NSWorkspace.shared.frontmostApplication else { return .nothing }
        let app = root(front.processIdentifier)
        guard let w = element(attr(app, kAXFocusedWindowAttribute)) ?? element(attr(app, kAXMainWindowAttribute)) else { return .nothing }
        func mid(_ r: CGRect) -> CGPoint { CGPoint(x: r.midX, y: r.midY) }
        var queue = [w], i = 0, create: CGPoint?, cancel = false, new: CGPoint?, blank: CGPoint?
        while i < queue.count, i < 420 {
            let n = read(queue[i]); i += 1
            let name = (n.title.isEmpty ? n.value : n.title).lowercased()
            if n.role == "AXButton" {
                if ["erstellen", "auswählen", "create", "choose"].contains(name), n.enabled { create = mid(n.frame) }
                if ["abbrechen", "cancel"].contains(name) { cancel = true }
                if ["neues dokument", "new document"].contains(name) { new = mid(n.frame) }
            }
            if blank == nil, ["leer", "blank"].contains(name), n.frame.width > 20 { blank = n.frame.height > 60 ? mid(n.frame) : CGPoint(x: n.frame.midX, y: n.frame.midY - 90) } // auf das Bild, nicht auf die Schrift darunter
            if ["AXToolbar", "AXOutline", "AXTextArea", "AXLayoutArea"].contains(n.role) { continue }
            queue += n.children
        }
        if let new { return .panel(new) }
        if let create, cancel { return .chooser(blank: blank, create: create) }
        return .document
    }
    /// Ist hier etwas aufgeklappt: ein Menü, eine Sprechblase oder ein Blatt?
    static func pops(at p: CGPoint) -> Bool {
        guard let front = NSWorkspace.shared.frontmostApplication else { return false }
        var hit: AXUIElement?
        guard AXUIElementCopyElementAtPosition(root(front.processIdentifier), Float(p.x), Float(p.y), &hit) == .success, var e = hit else { return false }
        for _ in 0..<12 {
            let role = attr(e, kAXRoleAttribute) as? String ?? ""
            if ["AXPopover", "AXSheet", "AXMenu"].contains(role) { return true }
            guard role != "AXWindow", role != "AXApplication", let up = element(attr(e, kAXParentAttribute)) else { break }
            e = up
        }
        // Manche Farbtafeln melden sich an ihrer Stelle nicht. Im Aufbau des Fensters stehen sie trotzdem.
        guard let w = element(attr(root(front.processIdentifier), kAXMainWindowAttribute)) else { return false }
        var queue = [w], i = 0
        while i < queue.count, i < 260 {
            let n = read(queue[i]); i += 1
            if n.role == "AXPopover" { if n.frame.contains(p) { return true }; continue }
            if ["AXCell", "AXTable", "AXTextArea", "AXLayoutArea"].contains(n.role) { continue }
            queue += n.children
        }
        return false
    }
    /// Wie das Bedienelement an dieser Stelle heißt. Leer: Es hat keinen Namen, oder dort ist die Arbeitsfläche.
    static func name(at p: CGPoint) -> String {
        guard let front = NSWorkspace.shared.frontmostApplication else { return "" }
        var hit: AXUIElement?
        guard AXUIElementCopyElementAtPosition(root(front.processIdentifier), Float(p.x), Float(p.y), &hit) == .success, var e = hit else { return "" }
        for _ in 0..<4 {
            let n = read(e)
            if clickable.contains(n.role), !["AXTextField", "AXSearchField", "AXTextArea", "AXComboBox"].contains(n.role) { return n.title }
            guard let up = element(attr(e, kAXParentAttribute)), n.role != "AXWindow" else { return "" }
            e = up
        }
        return ""
    }

    /// Hier käme getippter Text nicht als Text an.
    static let notForText: Set<String> = ["AXButton", "AXList", "AXOutline", "AXRow", "AXCheckBox", "AXRadioButton", "AXMenuButton", "AXPopUpButton", "AXLink", "AXImage", "AXScrollArea", "AXWindow", "AXSheet", "AXBrowser", "AXToolbar", "AXTabGroup", "AXSlider", "AXStaticText"]

    /// Was gerade die Tastatur hat. Leer: Die App verrät es nicht.
    static func focusRole() -> String {
        let all = AXUIElementCreateSystemWide()
        AXUIElementSetMessagingTimeout(all, 0.2)
        guard let f = attr(all, kAXFocusedUIElementAttribute), CFGetTypeID(f) == AXUIElementGetTypeID() else { return "" }
        return read(unsafeDowncast(f, to: AXUIElement.self)).role
    }

    /// Lädt da noch etwas, und ist schon etwas zu sehen? Viele Webseiten sagen nie „fertig“, weil
    /// Werbung und Videos endlos nachladen. Darum zählt, ob schon Inhalt da ist.
    static func load(budget: Double = 0.05) -> Load {
        guard let front = NSWorkspace.shared.frontmostApplication else { return Load() }
        if !front.isFinishedLaunching { return Load(busy: true, blank: true) }
        guard let window = roots().first else { return Load() }
        let browser = Hands.browsers.contains((front.bundleIdentifier ?? "").lowercased())
        let web = browser ? webArea(front.processIdentifier, window) : nil
        let end = Date().addingTimeInterval(budget)
        var queue = [web ?? window], i = 0, things = 0, spinner = false, page: Load?
        while i < queue.count, i < 600, Date() < end {
            let e = queue[i], n = read(e); i += 1
            if n.role == "AXWebArea", page == nil {
                page = Load(busy: !(attr(e, "AXLoaded") as? Bool ?? true), url: (attr(e, "AXURL") as? NSURL)?.absoluteString ?? "")
                if page?.busy == false { return page! }
                things = 0; queue = [e]; i = 1 // ab jetzt nur noch der Inhalt der Seite
                queue += n.children
                continue
            }
            if n.role == "AXBusyIndicator", n.frame.width > 0 { spinner = true }
            if n.frame.width > 4, ["AXStaticText", "AXLink", "AXButton", "AXImage", "AXTextField", "AXTextArea", "AXHeading", "AXRow", "AXCell"].contains(n.role) { things += 1 }
            if things >= 12 { break }
            queue += n.children
        }
        if var page { page.blank = things < 4; return page }
        return Load(busy: spinner, blank: spinner && things < 8)
    }

    /// Die Webseite im Browserfenster. Erst über das, was gerade aktiv ist, sonst gezielt an Leisten und Knöpfen vorbei.
    private static func webArea(_ pid: pid_t, _ window: AXUIElement) -> AXUIElement? {
        func role(_ e: AXUIElement) -> String { attr(e, kAXRoleAttribute) as? String ?? "" }
        var e = element(attr(root(pid), kAXFocusedUIElementAttribute)), found: AXUIElement?
        for _ in 0..<40 {
            guard let now = e else { break }
            let r = role(now)
            if r == "AXWebArea" { found = now } // die äußerste zählt, nicht ein Rahmen darin
            if r == "AXWindow" || r == "AXApplication" { break }
            e = element(attr(now, kAXParentAttribute))
        }
        if let found { return found }
        let end = Date().addingTimeInterval(0.06), boxes: Set<String> = ["AXSplitGroup", "AXTabGroup", "AXGroup", "AXScrollArea", "AXLayoutArea", "AXUnknown", "AXWindow"]
        var stack = [window], n = 0
        while let next = stack.popLast(), n < 160, Date() < end {
            n += 1
            let r = role(next)
            if r == "AXWebArea" { return next }
            if boxes.contains(r) { stack += attr(next, kAXChildrenAttribute) as? [AXUIElement] ?? [] }
        }
        return nil
    }

    // MARK: Genau zielen

    struct Aim { var point: CGPoint; var link = false }

    /// Trifft die Stelle wirklich etwas? Knapp daneben rückt der Klick auf den nächsten Knopf,
    /// und ein Knopf, der seit dem Foto gewandert ist, wird an seiner neuen Stelle getroffen.
    static func aim(_ p: CGPoint) -> Aim {
        let list = seen.withLock { $0 }
        if let s = list.first(where: { abs($0.box.midX - p.x) <= 2.5 && abs($0.box.midY - p.y) <= 2.5 }) {
            let now = read(s.element).frame.intersection(CGDisplayBounds(CGMainDisplayID()))
            return Aim(point: now.isNull || now.isEmpty ? p : CGPoint(x: now.midX, y: now.midY), link: s.role == "AXLink")
        }
        guard let front = NSWorkspace.shared.frontmostApplication else { return Aim(point: p) }
        var hit: AXUIElement?
        guard AXUIElementCopyElementAtPosition(root(front.processIdentifier), Float(p.x), Float(p.y), &hit) == .success, var e = hit else { return Aim(point: p) }
        for _ in 0..<4 { // Bild oder Text im Knopf: der Knopf darum zählt
            let role = attr(e, kAXRoleAttribute) as? String ?? ""
            if clickable.contains(role) || ["AXTextArea", "AXSlider", "AXRow", "AXCell", "AXIncrementor", "AXScrollBar"].contains(role) { return Aim(point: p, link: role == "AXLink") }
            if ["AXImage", "AXLayoutArea", "AXUnknown"].contains(role) || role.isEmpty { return Aim(point: p) } // Zeichenfläche oder Spiel: genau dorthin
            guard let up = element(attr(e, kAXParentAttribute)) else { break }
            e = up
        }
        return Aim(point: snap(p, list.filter { clickable.contains($0.role) }.map(\.box)) ?? p)
    }

    /// Der nächste Knopf, wenn er höchstens ein paar Punkte entfernt ist und eindeutig.
    static func snap(_ p: CGPoint, _ boxes: [CGRect]) -> CGPoint? {
        func far(_ b: CGRect) -> CGFloat { hypot(max(b.minX - p.x, 0, p.x - b.maxX), max(b.minY - p.y, 0, p.y - b.maxY)) }
        let near = boxes.map { (far($0), $0) }.filter { $0.0 > 0 && $0.0 <= 6 }.sorted { $0.0 < $1.0 }
        guard let first = near.first, near.count == 1 || near[1].0 - first.0 > 3 else { return nil }
        return CGPoint(x: first.1.midX, y: first.1.midY)
    }

    // MARK: Menüs

    private static func kids(_ e: AXUIElement) -> [AXUIElement] { attr(e, kAXChildrenAttribute) as? [AXUIElement] ?? [] }
    private static func title(_ e: AXUIElement) -> String { attr(e, kAXTitleAttribute) as? String ?? "" }

    /// Ohne das Apple-Menü: Darin stehen App Store, Neustart und Ausschalten.
    private static func menus(_ app: AXUIElement) -> [AXUIElement] {
        element(attr(app, kAXMenuBarAttribute)).map { Array(kids($0).dropFirst()) } ?? []
    }
    static func menuTitles(_ app: AXUIElement) -> [String] {
        let t = menus(app).map(title).filter { !$0.isEmpty }
        return t.isEmpty ? [] : ["Menüs: " + t.joined(separator: ", ")]
    }

    private static func pick(_ want: String, _ list: [AXUIElement]) -> (AXUIElement, Double)? {
        list.map { ($0, Match.score(want, title($0))) }.filter { $0.1 > 0.6 }.max { $0.1 < $1.1 }
    }

    /// Drückt einen Menüpunkt, ohne das Menü erst aufzuklappen. Geht in jeder App und trifft immer.
    /// Mit nur einem Namen wird in allen Menüs danach gesucht.
    static func pressMenu(_ path: [String]) throws -> String {
        guard let front = NSWorkspace.shared.frontmostApplication, let last = path.last else { throw HandError.failed("path fehlt") }
        let app = root(front.processIdentifier), tops = menus(app)
        guard !tops.isEmpty else { throw HandError.failed("Diese App zeigt keine Menüs") }
        func inside(_ e: AXUIElement) -> [AXUIElement] { kids(e).flatMap(kids) }
        var level = tops, target: AXUIElement?
        if path.count == 1 {
            let end = Date().addingTimeInterval(0.6)
            var queue = tops, i = 0, best: (AXUIElement, Double)?
            while i < queue.count, i < 1500, Date() < end {
                let e = queue[i]; i += 1
                if i > tops.count { let s = Match.score(last, title(e)); if s > (best?.1 ?? 0.75) { best = (e, s) }; if s == 1 { break } }
                queue += inside(e)
            }
            target = best?.0
            if target == nil { throw HandError.failed("Einen Menüpunkt „\(last)“ gibt es nicht. Menüs: " + tops.map(title).joined(separator: ", ")) }
        } else {
            for (n, want) in path.enumerated() {
                guard let (e, _) = pick(want, level) else {
                    throw HandError.failed("„\(want)“ gibt es dort nicht. Zur Wahl: " + level.map(title).filter { !$0.isEmpty }.prefix(40).joined(separator: ", "))
                }
                if n == path.count - 1 { target = e } else { level = inside(e) }
            }
        }
        guard let target else { throw HandError.failed("Nicht gefunden") }
        let name = title(target)
        if Hands.squash(name).contains("appstore") { throw HandError.failed("Der App Store ist gesperrt.") }
        guard attr(target, kAXEnabledAttribute) as? Bool ?? true else { throw HandError.failed("„\(name)“ ist gerade grau, also nicht wählbar") }
        AXUIElementPerformAction(target, kAXPressAction as CFString) // Öffnet es ein Fenster, kommt die Antwort erst danach
        return name
    }

    private static let known = OSAllocatedUnfairLock(initialState: (app: pid_t(0), names: Set<String>(), time: Date.distantPast))
    /// Heißt ein Menüpunkt oder ein sichtbarer Knopf genau so? Dann ist klar, was gemeint ist.
    static func spoken(_ words: String) -> Quick? {
        guard let front = NSWorkspace.shared.frontmostApplication, front.bundleIdentifier != "com.apple.AppStore" else { return nil }
        let want = Hands.squash(words), pid = front.processIdentifier
        if let h = find(words, budget: 0.08, exact: true), h.score == 1, h.enabled { return .click(h.name) }
        var k = known.withLock { $0 }
        if k.app != pid || Date().timeIntervalSince(k.time) > 60 {
            k = (pid, Set(menuNames().map(Hands.squash)), Date())
            let fresh = k
            known.withLock { $0 = fresh }
        }
        return k.names.contains(want) ? .menu(words) : nil
    }

    /// Alle Menüpunkte der vorderen App: Sagst du genau so einen Namen, drückt Dive ihn sofort.
    static func menuNames(budget: Double = 0.4) -> [String] {
        guard let front = NSWorkspace.shared.frontmostApplication else { return [] }
        let end = Date().addingTimeInterval(budget)
        var queue = menus(root(front.processIdentifier)).flatMap(kids).flatMap(kids), i = 0, out: [String] = []
        while i < queue.count, i < 1200, Date() < end {
            let e = queue[i]; i += 1
            let t = title(e)
            if !t.isEmpty { out.append(t) }
            queue += kids(e).flatMap(kids)
        }
        return out
    }

    /// „Neu in Pages“, „Willkommen bei …“: der Knopf, der das Fenster wegklickt.
    /// Geht es um Bedingungen oder Verträge, bleibt es für den Nutzer stehen.
    static func welcomeButton() -> Hit? {
        let end = Date().addingTimeInterval(0.3)
        for top in roots().prefix(2) {
            var queue = [top], i = 0, texts = "", buttons: [(String, CGRect)] = []
            while i < queue.count, i < 700, Date() < end {
                let n = read(queue[i]); i += 1
                if n.role == "AXWebArea" { break }
                queue += n.children
                if n.role == "AXButton", n.frame.width > 4 { buttons.append((n.title, n.frame)) }
                if n.role == "AXStaticText" || n.role == "AXHeading" { texts += " " + (n.value.isEmpty ? n.title : n.value).lowercased() }
            }
            if let b = welcome(texts, buttons.map(\.0)), let hit = buttons.first(where: { $0.0 == b }) {
                return Hit(point: CGPoint(x: hit.1.midX, y: hit.1.midY), score: 1, name: b)
            }
        }
        return nil
    }

    static func welcome(_ texts: String, _ buttons: [String]) -> String? {
        let t = texts.lowercased()
        guard ["willkommen", "neu in", "neuigkeiten", "neue funktionen", "welcome", "what's new", "what’s new"].contains(where: t.contains),
              !["bedingung", "vertrag", "lizenz", "vereinbarung", "agb", "terms", "agreement", "license", "abonn", "kosten", "€", "$"].contains(where: t.contains) else { return nil }
        for want in ["weiter", "fortfahren", "continue", "los gehts", "loslegen", "get started", "nicht jetzt", "später", "not now", "fertig", "schließen"] {
            if let b = buttons.first(where: { Segmenter.plain($0) == want || Hands.squash($0) == Hands.squash(want) }) { return b }
        }
        return nil
    }
}

extension Eyes {
    /// Winziges Graubild, nur um zu merken, ob sich noch etwas bewegt.
    func tiny() async throws -> [UInt8] {
        let c = SCStreamConfiguration()
        c.width = Self.small.0; c.height = Self.small.1; c.showsCursor = false
        return Self.gray(try await grab(c))
    }
    private static let small = (336, 210)
    static func gray(_ image: CGImage) -> [UInt8] {
        let (w, h) = small
        var out = [UInt8](repeating: 0, count: w * h)
        out.withUnsafeMutableBytes { p in
            let c = CGContext(data: p.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)
            c?.interpolationQuality = .low
            c?.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
        }
        return out
    }

    static func changed(_ a: [UInt8], _ b: [UInt8]) -> Int {
        guard a.count == b.count else { return .max }
        var n = 0
        a.withUnsafeBufferPointer { a in b.withUnsafeBufferPointer { b in
            for i in 0..<a.count where abs(Int32(a[i]) - Int32(b[i])) > 10 { n += 1 }
        } }
        return n
    }
    /// Ist in der Mitte noch nichts zu sehen, also nur eine einzige Farbe? So sieht eine Seite aus, die noch lädt.
    static func isEmpty(_ a: [UInt8]) -> Bool {
        let (w, h) = small
        guard a.count == w * h else { return false }
        var count = [Int](repeating: 0, count: 32), all = 0
        for y in stride(from: h * 22 / 100, to: h * 92 / 100, by: 1) { for x in stride(from: w / 12, to: w * 11 / 12, by: 1) { count[Int(a[y * w + x]) >> 3] += 1; all += 1 } }
        return Double(count.max() ?? 0) > Double(all) * 0.996
    }
    /// Bewegt sich noch etwas Größeres als ein blinkender Strich?
    static func same(_ a: [UInt8], _ b: [UInt8]) -> Bool { !a.isEmpty && changed(a, b) < a.count / 250 }

    private static let warm = OSAllocatedUnfairLock(initialState: (started: false, done: false))
    /// macOS richtet das Lesen beim allerersten Mal ein, das dauerte gemessen 33 s. Danach 65 ms.
    /// Darum im Hintergrund vorab, und bis dahin wird nicht darauf gewartet.
    static func warmReading() {
        guard warm.withLock({ w in defer { w.started = true }; return !w.started }) else { return }
        DispatchQueue.global(qos: .utility).async {
            let image = Paint.canvas(CGSize(width: 320, height: 120), scale: 1) { c in c.setFillColor(Paint.rgb(0xFFFFFF)); c.fill(CGRect(x: 0, y: 0, width: 320, height: 120)) }
            _ = find("Weiter", in: image)
            warm.withLock { $0.done = true }
        }
    }

    /// Findet Text, den die App nicht als Knopf meldet, durch Lesen des Bildes. Alles auf diesem Mac.
    /// `area`: nur in diesem Fenster. `below`: nur, was nicht höher liegt.
    func find(_ want: String, in area: CGRect? = nil) async throws -> Hit? { try await find([want], in: area) }
    func find(_ wants: [String], in area: CGRect? = nil, below: Double? = nil, exact: Bool = false) async throws -> Hit? {
        guard Self.warm.withLock({ $0.done }) else { Self.warmReading(); return nil }
        let whole = CGDisplayBounds(CGMainDisplayID()), c = SCStreamConfiguration()
        var b = area?.intersection(whole) ?? whole
        if b.isNull || b.width < 40 || b.height < 20 { b = whole }
        if b != whole { c.sourceRect = b.offsetBy(dx: -whole.minX, dy: -whole.minY) }
        let f = b.width > 1200 ? 1.4 : 1.8 // kleine Fenster größer aufnehmen: Dann wird auch kleine Schrift gelesen
        c.width = Int(b.width * f); c.height = Int(b.height * f); c.showsCursor = false
        let image = try await grab(c), top: Double? = below.map { ($0 - Double(b.minY)) / Double(b.height) }
        guard let h = Self.find(wants, in: image, below: top), !exact || h.score >= 0.92 else { return nil }
        return Hit(point: CGPoint(x: b.minX + h.point.x * b.width, y: b.minY + h.point.y * b.height), score: h.score, name: h.name,
                   box: CGRect(x: b.minX + h.box.minX * b.width, y: b.minY + h.box.minY * b.height, width: h.box.width * b.width, height: h.box.height * b.height), photo: true)
    }

    /// Punkt als Anteil des Bildes, von oben links.
    static func find(_ want: String, in image: CGImage) -> Hit? { find([want], in: image) }
    static func find(_ wants: [String], in image: CGImage, below: Double? = nil) -> Hit? {
        let r = VNRecognizeTextRequest()
        r.recognitionLevel = .accurate
        r.recognitionLanguages = ["de-DE", "en-US"]
        r.usesLanguageCorrection = false
        r.customWords = wants
        try? VNImageRequestHandler(cgImage: image).perform([r])
        var best: Hit?
        for line in r.results ?? [] {
            guard let t = line.topCandidates(1).first else { continue }
            for want in wants {
                var s = Match.score(want, t.string), box = line.boundingBox, name = t.string
                guard s > 0.6 else { continue }
                if s < 1, let part = t.string.range(of: want, options: [.caseInsensitive, .diacriticInsensitive]), let inner = try? t.boundingBox(for: part) {
                    box = inner.boundingBox
                    if standsApart(t, part, box, Double(image.width) / Double(image.height)) { s = 1; name = want }
                }
                s *= 0.93
                if let below, 1 - box.midY < below { continue }
                if s > (best?.score ?? 0) { best = Hit(point: CGPoint(x: box.midX, y: 1 - box.midY), score: s, name: name, box: CGRect(x: box.minX, y: 1 - box.maxY, width: box.width, height: box.height)) }
            }
        }
        return best
    }
    /// Eine Menüleiste wird oft als eine einzige Zeile gelesen: „File Edit Transform“. Steht das Wort mit deutlichem Abstand
    /// zu seinen Nachbarn da, ist es ein eigener Knopf und kein Wort in einem Satz.
    private static func standsApart(_ t: VNRecognizedText, _ part: Range<String.Index>, _ box: CGRect, _ shape: Double) -> Bool {
        let s = t.string
        func gap(_ r: Range<String.Index>, _ left: Bool) -> Bool {
            guard !r.isEmpty, let b = try? t.boundingBox(for: r)?.boundingBox else { return true }
            return (left ? box.minX - b.maxX : b.minX - box.maxX) * shape > 0.55 * box.height
        }
        if part.lowerBound > s.startIndex, s[s.index(before: part.lowerBound)] != " " { return false }
        if part.upperBound < s.endIndex, s[part.upperBound] != " " { return false }
        let before = s[..<part.lowerBound].split(separator: " ").last, after = s[part.upperBound...].split(separator: " ").first
        return (before.map { gap($0.startIndex..<$0.endIndex, true) } ?? true) && (after.map { gap($0.startIndex..<$0.endIndex, false) } ?? true)
    }
}
