import AppKit
import ApplicationServices
import IOKit
import os

// MARK: - Der Rechner

/// Auf welchem Mac Dive läuft. Kommt vom Gerät selbst, nichts davon ist geraten.
enum Machine {
    static let name: String = {
        let e = IORegistryEntryFromPath(kIOMainPortDefault, "IODeviceTree:/product")
        defer { if e != 0 { IOObjectRelease(e) } }
        guard e != 0, let d = IORegistryEntryCreateCFProperty(e, "product-name" as CFString, nil, 0)?.takeRetainedValue() as? Data else { return "Mac" }
        let s = String(decoding: d, as: UTF8.self).trimmingCharacters(in: CharacterSet(charactersIn: "\0 \n"))
        return s.isEmpty ? "Mac" : s
    }()
    private static let chip: String = {
        var n = 0
        sysctlbyname("machdep.cpu.brand_string", nil, &n, nil, 0)
        var c = [CChar](repeating: 0, count: max(n, 1))
        sysctlbyname("machdep.cpu.brand_string", &c, &n, nil, 0)
        return String(cString: c)
    }()
    static let facts: String = {
        let v = ProcessInfo.processInfo.operatingSystemVersion, b = CGDisplayBounds(CGMainDisplayID())
        return "\(name) (\(chip), \(ProcessInfo.processInfo.physicalMemory >> 30) GB Speicher) mit macOS \(v.majorVersion).\(v.minorVersion), Bildschirm \(Int(b.width))×\(Int(b.height)) Punkte"
    }()
}

// MARK: - Spiele

/// Ist vorne gerade ein Spiel? Dann gelten andere Regeln: Tasten länger drücken, nicht auf Ruhe
/// warten, und „geh zurück“ meint die Figur und nicht den Browser.
enum Game {
    private static let known = OSAllocatedUnfairLock(initialState: (pid: pid_t(0), name: String?.none, time: Date.distantPast))

    /// Name des Spiels, oder nil. Startprogramme wie der Minecraft-Launcher zählen nicht.
    static func front() -> String? {
        guard let app = NSWorkspace.shared.frontmostApplication else { return nil }
        let pid = app.processIdentifier, k = known.withLock { $0 }
        if k.pid == pid, k.name != nil || Date().timeIntervalSince(k.time) < 1.5 { return k.name }
        let name = look(app)
        known.withLock { $0 = (pid, name, Date()) }
        return name
    }
    static var minecraft: Bool { front() == "Minecraft" }

    private static func look(_ app: NSRunningApplication) -> String? {
        if (app.bundleIdentifier ?? "").lowercased().contains("launcher") { return nil }
        if isJava(app) { return title(app.processIdentifier).hasPrefix("Minecraft") ? "Minecraft" : nil }
        guard let url = app.bundleURL, let kind = Bundle(url: url)?.object(forInfoDictionaryKey: "LSApplicationCategoryType") as? String,
              kind.contains("game"), app.bundleIdentifier != "com.mojang.minecraftlauncher" else { return nil }
        return app.localizedName
    }
    private static func isJava(_ app: NSRunningApplication) -> Bool { app.executableURL?.lastPathComponent.hasPrefix("java") == true }
    private static func title(_ pid: pid_t) -> String {
        let app = Outline.root(pid)
        let w = Outline.element(Outline.attr(app, kAXFocusedWindowAttribute)) ?? (Outline.attr(app, kAXWindowsAttribute) as? [AXUIElement])?.first
        return w.flatMap { Outline.attr($0, kAXTitleAttribute) as? String } ?? ""
    }
    /// Das Spiel selbst läuft getrennt vom Launcher.
    static func runningMinecraft() -> [NSRunningApplication] {
        NSWorkspace.shared.runningApplications.filter { isJava($0) && title($0.processIdentifier).hasPrefix("Minecraft") }
    }
}

// MARK: - Drücken und halten

/// Hält Tasten und Maustasten wirklich gedrückt, auch mehrere zugleich, und dreht dabei den Blick.
/// Wie bei einer echten Tastatur wiederholt sich die zuletzt gedrückte Taste.
/// Nichts bleibt hängen: Losgelassen wird bei Berührung, „Stopp“, App-Wechsel und spätestens nach Ablauf.
final class Grip: @unchecked Sendable {
    struct Step {
        var keys: [Chord] = [], button: CGMouseButton?
        var turn = CGVector.zero    // in Grad, nach rechts und nach unten
        var seconds = 0.08, times = 1
    }
    /// Was nach dem letzten Schritt gilt.
    enum After { case release, keep, stick }    // loslassen · halten bis zur nächsten Aktion · halten bis „lass los“

    private struct State {
        var keys: [Chord] = [], button: CGMouseButton?
        var sticky = false, run = 0, app: pid_t?, until = Date.distantFuture, pressed = Date.distantPast
        var timer: DispatchSourceTimer?
        var flags: CGEventFlags { keys.filter(Grip.isModifier).reduce(into: CGEventFlags()) { $0.formUnion($1.flags) } }
    }
    private let state = OSAllocatedUnfairLock(uncheckedState: State())
    private let source: CGEventSource?
    private let post: (CGEvent) -> Void
    private let front: () -> pid_t?
    var onPress: @Sendable () -> Void = {}
    private let queue = DispatchQueue(label: "Dive Halten", qos: .userInteractive)

    init(source: CGEventSource?, post: @escaping (CGEvent) -> Void = { $0.post(tap: .cghidEventTap) },
         front: @escaping () -> pid_t? = { NSWorkspace.shared.frontmostApplication?.processIdentifier }) {
        self.source = source; self.post = post; self.front = front
    }

    /// Die linke Maustaste ist unten: Bewegungen sind dann ein Ziehen.
    var isDragging: Bool { state.withLock { $0.button == .left } }
    var isHolding: Bool { state.withLock { !$0.keys.isEmpty || $0.button != nil } }
    /// Soll auch nach der Aufgabe gedrückt bleiben.
    var isSticky: Bool { state.withLock { $0.sticky && (!$0.keys.isEmpty || $0.button != nil) } }

    static func isModifier(_ c: Chord) -> Bool { (54...63).contains(c.code) && c.code != 57 }

    /// „shift+w“ sind zwei Tasten. Einzelne Buchstaben immer klein, sonst hielte „W“ auch Umschalt.
    static func keys(_ names: [String]) throws -> [Chord] {
        var out: [Chord] = []
        for name in names {
            let parts = name.count > 1 ? name.split(separator: "+").map(String.init) : [name]
            for p in parts {
                let c = try Keys.parse(p.count == 1 ? p.lowercased() : p)
                guard c.media == nil else { throw HandError.failed("„\(p)“ lässt sich nicht halten") }
                if !out.contains(where: { $0.code == c.code }) { out.append(c) }
            }
        }
        return out
    }

    // MARK: Ablauf

    /// Führt die Schritte nacheinander aus. Was im nächsten Schritt noch dabei ist, bleibt durchgehend gedrückt.
    /// `game`: Strg und Linksklick ist auf dem Mac ein Rechtsklick. Beim Abbauen darf Strg deshalb nicht unten sein.
    /// `adding`: Was schon gehalten wird, läuft weiter, zum Beispiel springen beim Laufen.
    func play(_ steps: [Step], then after: After = .release, adding: Bool = false, game: Bool = false, halt: Halt) async throws {
        let (mine, base) = state.withLock { s -> (Int, (keys: [Chord], button: CGMouseButton?, sticky: Bool, until: Date)) in
            s.run += 1
            if s.keys.isEmpty, s.button == nil { s.app = front() }
            return (s.run, adding ? (s.keys, s.button, s.sticky, s.until) : ([], nil, false, .distantPast))
        }
        do {
            for s in steps {
                try await turn(s.turn, mine, halt)
                let button = s.button ?? base.button, keys = Self.merge(base.keys, s.keys).filter { !(game && button == .left && [59, 62].contains($0.code)) }
                let n = min(max(s.times, 1), 40)
                for i in 0..<n {
                    if i > 0 { hold(base.keys, base.button, mine, 5); try await wait(0.06, mine, halt) }
                    hold(keys, button, mine, s.seconds + 5)
                    try await wait(s.seconds, mine, halt)
                }
            }
            let last = steps.last ?? Step()
            switch after {
            case .release where adding: hold(base.keys, base.button, mine, max(base.until.timeIntervalSinceNow, 0)); mark(base.sticky, mine)
            case .release: release(mine)
            case .keep: hold(Self.merge(base.keys, last.keys), last.button ?? base.button, mine, 12); mark(false, mine)
            case .stick: hold(Self.merge(base.keys, last.keys), last.button ?? base.button, mine, 600); mark(true, mine)
            }
        } catch { release(mine); throw error }
    }

    private func mark(_ sticky: Bool, _ run: Int) { state.withLock { if $0.run == run { $0.sticky = sticky } } }

    /// Alles loslassen. Mit `run` nur, wenn inzwischen nichts Neues begonnen hat.
    func release(_ run: Int? = nil) {
        state.withLock { s in
            if let run, run != s.run { return }
            if run == nil { s.run += 1 }
            set(&s, [], nil)
            s.sticky = false
        }
    }

    private func hold(_ keys: [Chord], _ button: CGMouseButton?, _ run: Int, _ most: Double) {
        state.withLock { s in
            guard s.run == run else { return }
            s.until = Date().addingTimeInterval(most)
            set(&s, keys, button)
        }
    }

    /// Vor und zurück gleichzeitig ergibt keinen Sinn: Das Neue gilt.
    static func merge(_ old: [Chord], _ new: [Chord]) -> [Chord] {
        let pairs: [(CGKeyCode, CGKeyCode)] = [(13, 1), (0, 2)] // w und s, a und d
        let off = Set(new.flatMap { n in pairs.compactMap { $0.0 == n.code ? $0.1 : $0.1 == n.code ? $0.0 : nil } })
        return old.filter { o in !off.contains(o.code) && !new.contains { $0.code == o.code } } + new
    }

    // MARK: Ereignisse

    private func set(_ s: inout State, _ keys: [Chord], _ button: CGMouseButton?) {
        // Loslassen: erst die normalen Tasten, dann Umschalt und Co.
        for k in s.keys.filter({ k in !keys.contains { $0.code == k.code } }).sorted(by: { !Self.isModifier($0) && Self.isModifier($1) }) {
            s.keys.removeAll { $0.code == k.code }
            send(k, false, s.flags)
        }
        if let b = s.button, b != button { s.button = nil; click(b, false, s.flags) }
        for k in keys.sorted(by: { Self.isModifier($0) && !Self.isModifier($1) }) where !s.keys.contains(where: { $0.code == k.code }) {
            s.keys.append(k)
            send(k, true, s.flags)
            s.pressed = Date()
        }
        if let b = button, s.button == nil { s.button = b; click(b, true, s.flags) }
        if s.keys.isEmpty, s.button == nil { s.timer?.cancel(); s.timer = nil } else if s.timer == nil {
            let t = DispatchSource.makeTimerSource(queue: queue)
            t.schedule(deadline: .now() + 0.033, repeating: 0.033)
            t.setEventHandler { [weak self] in self?.tick() }
            s.timer = t
            t.resume()
        }
    }

    private func tick() {
        let now = front()
        state.withLock { s in
            if Date() > s.until || (now != nil && s.app != nil && now != s.app) {
                s.run += 1; s.sticky = false
                set(&s, [], nil)
                return
            }
            guard let k = s.keys.last(where: { !Self.isModifier($0) }), Date().timeIntervalSince(s.pressed) > 0.3 else { return }
            send(k, true, s.flags, again: true)
        }
    }

    private func send(_ k: Chord, _ down: Bool, _ held: CGEventFlags, again: Bool = false) {
        guard let e = CGEvent(keyboardEventSource: source, virtualKey: k.code, keyDown: down) else { return }
        e.flags = Self.isModifier(k) ? held : held.union(k.flags)
        if again { e.setIntegerValueField(.keyboardEventAutorepeat, value: 1) }
        post(e)
    }

    private var cursor: CGPoint { CGEvent(source: nil)?.location ?? .zero }

    private func click(_ b: CGMouseButton, _ down: Bool, _ flags: CGEventFlags) {
        let kind: CGEventType = switch b {
        case .right: down ? .rightMouseDown : .rightMouseUp
        case .center: down ? .otherMouseDown : .otherMouseUp
        default: down ? .leftMouseDown : .leftMouseUp
        }
        guard let e = CGEvent(mouseEventSource: source, mouseType: kind, mouseCursorPosition: cursor, mouseButton: b) else { return }
        e.setIntegerValueField(.mouseEventClickState, value: 1)
        e.flags = flags
        if down { onPress() }
        post(e)
    }

    /// Spiele lesen nur, wie weit sich die Maus bewegt hat, nicht wo sie steht.
    /// Minecraft dreht bei normaler Mausempfindlichkeit 0,15° je Punkt.
    static let degreesPerPoint = 0.15
    private func turn(_ by: CGVector, _ run: Int, _ halt: Halt) async throws {
        let x = by.dx / Self.degreesPerPoint, y = by.dy / Self.degreesPerPoint, far = max(abs(x), abs(y))
        guard far >= 1 else { return }
        let n = max(2, Int((far / 30).rounded(.up)))
        var done = CGPoint.zero
        for i in 1...n {
            let from = done, to = CGPoint(x: (x * Double(i) / Double(n)).rounded(), y: (y * Double(i) / Double(n)).rounded())
            try state.withLock { s in
                guard s.run == run else { throw HandError.failed(Self.replaced) }
                let kind: CGEventType = s.button == .left ? .leftMouseDragged : s.button == .right ? .rightMouseDragged : .mouseMoved
                guard let e = CGEvent(mouseEventSource: source, mouseType: kind, mouseCursorPosition: cursor, mouseButton: s.button ?? .left) else { return }
                e.setIntegerValueField(.mouseEventDeltaX, value: Int64(to.x - from.x))
                e.setIntegerValueField(.mouseEventDeltaY, value: Int64(to.y - from.y))
                e.flags = s.flags
                post(e)
            }
            done = to
            try await wait(0.008, run, halt)
        }
    }

    private static let replaced = "Der Nutzer hat inzwischen selbst etwas gesteuert"
    private func wait(_ seconds: Double, _ run: Int, _ halt: Halt) async throws {
        let end = Date().addingTimeInterval(seconds)
        repeat {
            try halt.check()
            guard state.withLock({ $0.run == run }) else { throw HandError.failed(Self.replaced) }
            let left = end.timeIntervalSinceNow
            if left > 0 { try await Task.sleep(for: .seconds(min(left, 0.012))) }
        } while Date() < end
    }
}

// MARK: - Gesprochenes Halten und Spielen

/// „Halte W gedrückt“, „drück fünf Sekunden auf Aufnahme“
struct Hold: Equatable {
    var keys: [String] = [], mouse: String?, name: String?, seconds: Double?
    var label: String { (keys + [mouse.map { ["left": "linke Maustaste", "right": "rechte Maustaste"][$0] ?? "Maustaste" }, name.map { "„\($0)“" }].compactMap { $0 }).joined(separator: " + ") }
}

/// Eine Bewegung im Spiel. Ohne Sekunden läuft sie, bis du „stopp“ sagst.
struct Move: Equatable {
    var name: String
    var keys: [String] = [], mouse: String?
    var right = 0.0, down = 0.0
    var seconds: Double? = 0.08, times = 1
    var step: [String: Any] {
        var d: [String: Any] = ["keys": keys, "turn": [right, down], "seconds": seconds ?? 0.05, "times": times]
        d["mouse"] = mouse
        return d
    }
}

extension Slots {
    private static let digits: [String: Double] = ["ein": 1, "eine": 1, "einen": 1, "eins": 1, "zwei": 2, "drei": 3, "vier": 4, "fünf": 5, "sechs": 6, "sieben": 7, "acht": 8, "neun": 9, "zehn": 10,
        "elf": 11, "zwölf": 12, "fünfzehn": 15, "zwanzig": 20, "dreißig": 30, "vierzig": 40, "fünfzig": 50, "hundert": 100, "halbe": 0.5, "halben": 0.5, "anderthalb": 1.5]
    private static func number(_ w: String) -> Double? { digits[w] ?? Double(w.replacingOccurrences(of: ",", with: ".")) }

    /// Zahl vor einem dieser Wörter: „drei Sekunden“, „zehn Blöcke“, „eine halbe Minute“
    static func amount(_ clause: String, _ units: Set<String>) -> Double? {
        let w = Segmenter.plain(clause).split(separator: " ").map(String.init)
        guard let i = w.firstIndex(where: units.contains), i > 0 else { return nil }
        return number(w[i - 1])
    }
    static func duration(_ clause: String) -> Double? {
        if let s = amount(clause, ["sekunde", "sekunden", "sek"]) { return min(max(s, 0.1), 300) }
        return amount(clause, ["minute", "minuten"]).map { min($0 * 60, 300) }
    }

    /// Gesprochene Tastennamen, auch so, wie die Spracherkennung Buchstaben gern schreibt.
    private static let spokenKeys: [String: String] = ["leertaste": "space", "leer": "space", "space": "space", "umschalt": "shift", "umschalttaste": "shift", "shift": "shift", "shifttaste": "shift", "strg": "ctrl", "steuerung": "ctrl", "control": "ctrl", "ctrl": "ctrl",
        "command": "cmd", "cmd": "cmd", "befehlstaste": "cmd", "alt": "alt", "option": "alt", "wahltaste": "alt", "enter": "return", "eingabe": "return", "eingabetaste": "return", "return": "return",
        "löschtaste": "backspace", "rücktaste": "backspace", "backspace": "backspace", "tab": "tab", "tabulator": "tab", "escape": "escape", "esc": "escape", "weh": "w", "we": "w", "ess": "s", "deh": "d", "eh": "e"]
    private static let arrows: [String: String] = ["oben": "up", "hoch": "up", "unten": "down", "runter": "down", "links": "left", "rechts": "right"]

    static func hold(_ clause: String) -> Hold? {
        var w = clause.split(whereSeparator: \.isWhitespace).map(String.init)
        func low(_ s: String) -> String { Segmenter.plain(s) }
        let said = Set(w.map(low)), clear = !said.isDisjoint(with: ["gedrückt", "halte", "halten", "lange", "lang", "festhalten", "fest"])
        guard clear || said.contains("halt"), said.isDisjoint(with: ["wie", "was", "wo", "warum", "wieso", "wann", "wer", "welche", "welcher", "nicht"]) else { return nil }
        var out = Hold(seconds: duration(clause))
        // Alles rund um die Dauer weg: „drei Sekunden lang“
        if let i = w.firstIndex(where: { ["sekunde", "sekunden", "sek", "minute", "minuten"].contains(low($0)) }) {
            var a = i
            while a > 0, number(low(w[a - 1])) != nil || ["für", "etwa", "ungefähr"].contains(low(w[a - 1])) { a -= 1 }
            w.removeSubrange(a...i)
        }
        let noise: Set<String> = ["halt", "halte", "halten", "haltet", "drück", "drücke", "drücken", "gedrückt", "lange", "lang", "fest", "festhalten", "bitte", "mal", "jetzt", "und", "dann", "die", "den", "das", "auf", "der", "taste", "tasten", "buchstaben", "gleichzeitig", "plus", "zusammen", "mit", "dabei", "lass", "weiter", "nach", "pfeil", "pfeiltaste", "knopf", "button", "dauerhaft", "immer", "bis", "ich", "stopp", "sage", "sag", "klick", "klicke", "tipp", "tippe"]
        let all = w.map(low)
        var rest: [String] = []
        for (i, s) in all.enumerated() {
            if ["maustaste", "maus", "mausknopf"].contains(s) { out.mouse = i > 0 && all[i - 1].hasPrefix("recht") ? "right" : "left"; continue }
            if ["linke", "linken", "rechte", "rechten"].contains(s), i + 1 < all.count, all[i + 1].hasPrefix("maus") { continue }
            if let a = arrows[s], all.contains(where: { $0.hasPrefix("pfeil") }) { out.keys.append(a); continue }
            if let k = spokenKeys[s] { out.keys.append(k); continue }
            if s.count == 1, s.first!.isLetter || s.first!.isNumber { out.keys.append(s); continue }
            if noise.contains(s) { continue }
            rest.append(w[i])
        }
        if !rest.isEmpty {
            // „Halte den Knopf Aufnahme gedrückt“: mit der Maus auf diesem Knopf bleiben.
            guard clear, out.keys.isEmpty, out.mouse == nil, rest.count <= 4, all.contains(where: { ["knopf", "button", "auf"].contains($0) }) else { return nil }
            let name = rest.joined(separator: " ").trimmingCharacters(in: CharacterSet(charactersIn: " ,.!?„“\""))
            guard !weighty.contains(where: name.lowercased().contains) else { return nil }
            out.name = name
            if out.seconds == nil { out.seconds = 1.5 }
        }
        return out.keys.isEmpty && out.mouse == nil && out.name == nil ? nil : out
    }

    /// Bewegungen in Minecraft. Was gemeint ist, sagt das kleine Modell, hier kommen nur Zahlen und Richtung dazu.
    static func move(_ id: String, _ clause: String) -> Quick? {
        let low = " " + Segmenter.plain(clause) + " "
        func has(_ list: String...) -> Bool { list.contains { low.contains($0) } }
        let little = has(" bisschen ", " stück ", " etwas ", " leicht ", " wenig ", " kurz ")
        let blocks = amount(clause, ["block", "blöcke", "blocks", "blöcken", "schritt", "schritte", "meter"])
        /// Schritte in Sekunden. Zu Fuß schafft man 4,3 Blöcke in der Sekunde.
        func time(_ speed: Double, _ usual: Double?) -> Double? { duration(clause) ?? blocks.map { min($0 / speed, 120) } ?? (little ? 0.45 : usual) }
        // „dreimal“ und „drei mal“
        let word = low.split(separator: " ").first { $0.hasSuffix("mal") && $0.count > 3 }.flatMap { number(String($0.dropLast(3))) }
        let times = min(max(Int(word ?? amount(clause, ["mal"]) ?? 1), 1), 40)
        let grad = amount(clause, ["grad"])
        switch id {
        case "walk": return .move(Move(name: "Laufe", keys: ["w"], seconds: time(4.3, nil)))
        case "sprint": return .move(Move(name: "Renne", keys: ["ctrl", "w"], seconds: time(5.6, nil)))
        case "back": return .move(Move(name: "Gehe zurück", keys: ["s"], seconds: time(4.3, 0.8)))
        case "left": return .move(Move(name: "Gehe nach links", keys: ["a"], seconds: time(4.3, 0.5)))
        case "right": return .move(Move(name: "Gehe nach rechts", keys: ["d"], seconds: time(4.3, 0.5)))
        case "jump": return .move(Move(name: "Springe", keys: ["space"], seconds: 0.12, times: times))
        case "sneak": return .move(Move(name: "Schleiche", keys: ["shift"], seconds: time(1.3, nil)))
        case "halt": return .release
        case "dig": return .move(Move(name: "Baue ab", mouse: "left", seconds: duration(clause) ?? (has(" gedrückt ", " weiter ", " immer ") ? nil : 3)))
        case "hit": return .move(Move(name: "Schlage zu", mouse: "left", times: times))
        case "use": return .move(Move(name: "Benutze", mouse: "right", times: times))
        case "eat": return .move(Move(name: "Esse", mouse: "right", seconds: 1.8))
        case "inventory": return .move(Move(name: "Inventar", keys: ["e"]))
        case "menu": return .move(Move(name: "Spielmenü", keys: ["escape"]))
        case "turn_left": return .move(Move(name: "Drehe nach links", right: -(grad ?? (little ? 25 : 90))))
        case "turn_right": return .move(Move(name: "Drehe nach rechts", right: grad ?? (little ? 25 : 90)))
        case "turn_around": return .move(Move(name: "Drehe um", right: 180))
        case "look_up": return .move(Move(name: "Schaue hoch", down: -(grad ?? (has(" ganz ") ? 180 : little ? 15 : 40))))
        case "look_down": return .move(Move(name: "Schaue runter", down: grad ?? (has(" ganz ") ? 180 : little ? 15 : 40)))
        case "slot":
            let order = ["erste": 1, "ersten": 1, "zweite": 2, "zweiten": 2, "dritte": 3, "dritten": 3, "vierte": 4, "vierten": 4, "fünfte": 5, "fünften": 5, "sechste": 6, "sechsten": 6, "siebte": 7, "siebten": 7, "achte": 8, "achten": 8, "neunte": 9, "neunten": 9, "letzte": 9, "letzten": 9]
            let n = low.split(separator: " ").compactMap { order[String($0)] ?? (["ein", "eine", "einen"].contains($0) ? nil : number(String($0)).map(Int.init)) }.first
            return n.flatMap { (1...9).contains($0) ? .move(Move(name: "Platz \($0)", keys: ["\($0)"])) : nil }
        default: return nil
        }
    }
}
