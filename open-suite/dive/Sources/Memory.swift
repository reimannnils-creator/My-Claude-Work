import AppKit
import os

/// Was Dive in einer App schon kennt: wie groß ihr Fenster war, wo welcher Knopf sitzt, was hinter einem
/// Knopf steckt, und welche Klickwege für einen Satz geklappt haben. Damit geht es beim nächsten Mal
/// ohne Bild und ohne Internet. Gemerkt werden nur Beschriftungen von Knöpfen und Menüs, nie Inhalte.
final class Memory: @unchecked Sendable {
    struct Place: Codable, Equatable {
        var name: String, role: String
        var x: Double, y: Double, w: Double, h: Double // Mitte, gezählt ab der linken oberen Fensterecke
        var after: String?                             // erst zu sehen, wenn hierauf geklickt wurde
        /// So groß war das Fenster dabei. Und wie weit der Knopf mitwandert, wenn es breiter oder höher wird (0: klebt links oder oben, 1: rechts oder unten).
        var ww: Double?, wh: Double?, ax: Double?, ay: Double?
        /// Bei Aufgeklapptem: Abstand zu dem Knopf, der es aufgeklappt hat.
        var dx: Double?, dy: Double?
    }
    struct Step: Codable, Equatable {
        /// near: klickt neben einen bekannten Knopf (für Farbfelder ohne Namen). page: klickt auf die freie Arbeitsfläche.
        /// pull: zieht auf der Arbeitsfläche etwas auf, spot ist die Mitte (Anteile) und die Größe in Punkten.
        /// swatch: klickt in der aufgeklappten Farbtafel auf ein Feld, spot ist Spalte und Zeile.
        /// on: klickt nur, wenn der Schalter noch aus ist. grab: markiert, was Dive zuletzt getippt hat.
        /// cube, model: legt in Blockbench einen Würfel oder ein neues leeres Modell an.
        enum Kind: String, Codable { case click, double, spot, swatch, near, page, pull, on, grab, keys, write, menu, compose, cube, model }
        var kind: Kind
        var text = ""           // Beschriftung, Tasten, Menüpunkt oder Text
        var spot: [Double]?     // ohne Beschriftung: Abstand zum Klick davor
        var maybe = false       // kommt nur manchmal
        var unless: String?     // überspringen, wenn das schon zu sehen ist
        var when: String?       // nur, wenn das zu sehen ist, und danach warten, bis es weg ist

        init(kind: Kind, text: String = "", spot: [Double]? = nil, maybe: Bool = false, unless: String? = nil, when: String? = nil) { self.kind = kind; self.text = text; self.spot = spot; self.maybe = maybe; self.unless = unless; self.when = when }
        init(from d: Decoder) throws { // Was fehlt, hat seinen üblichen Wert: So bleiben die Dateien kurz.
            let c = try d.container(keyedBy: CodingKeys.self)
            kind = try c.decode(Kind.self, forKey: .kind); text = try c.decodeIfPresent(String.self, forKey: .text) ?? ""
            spot = try c.decodeIfPresent([Double].self, forKey: .spot); maybe = try c.decodeIfPresent(Bool.self, forKey: .maybe) ?? false
            unless = try c.decodeIfPresent(String.self, forKey: .unless); when = try c.decodeIfPresent(String.self, forKey: .when)
        }
    }
    struct Way: Codable, Equatable {
        var said: String, steps: [Step]
        var good = 1, bad = 0
        var given = false       // von Anfang an dabei
    }
    struct Book: Codable {
        var name = "", version = "", width = 0.0, height = 0.0, visits = 0
        var places: [String: Place] = [:]
        var ways: [String: Way] = [:]
    }

    private let folder: URL?
    private let books = OSAllocatedUnfairLock(initialState: [String: Book]())
    private let dirty = OSAllocatedUnfairLock(initialState: Set<String>())
    private let disk = DispatchQueue(label: "wirbel.gedaechtnis", qos: .utility)

    /// `folder` nil: merkt sich nichts auf der Festplatte (für Tests).
    init(folder: URL?, given: URL? = nil) {
        self.folder = folder
        var all: [String: Book] = [:]
        if let given, let d = try? Data(contentsOf: given), let b = try? JSONDecoder().decode([String: [String: [Step]]].self, from: d) {
            for (app, ways) in b {
                var book = Book()
                for (said, steps) in ways { if let k = Self.key(said) { book.ways[k] = Way(said: said, steps: steps, given: true) } }
                all[app] = book
            }
        }
        if let folder {
            for f in (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? [] where f.pathExtension == "json" {
                guard let d = try? Data(contentsOf: f), let b = try? JSONDecoder().decode(Book.self, from: d) else { continue }
                let app = f.deletingPathExtension().lastPathComponent
                // Selbst Gelerntes geht vor, der Rest vom Mitgegebenen bleibt.
                var book = b
                for (k, w) in all[app]?.ways ?? [:] where book.ways[k].map({ $0.given }) ?? true { book.ways[k] = w }
                all[app] = book
            }
        }
        let start = all
        books.withLock { $0 = start }
    }

    /// Verhörtes („Erstelle dam geb Modell“) merkt sich Dive nicht: Jedes Wort muss es geben oder auf einem geklickten Knopf stehen.
    @MainActor static func makesSense(_ said: String, _ steps: [Step]) -> Bool {
        let shown = Set(steps.flatMap { Segmenter.plain($0.text).split(separator: " ").map(String.init) }), c = NSSpellChecker.shared
        func exists(_ w: String) -> Bool { c.checkSpelling(of: w, startingAt: 0, language: "de", wrap: false, inSpellDocumentWithTag: 0, wordCount: nil).location == NSNotFound }
        return said.split(whereSeparator: \.isWhitespace).map { $0.trimmingCharacters(in: .punctuationCharacters) }.allSatisfy { w in
            w.isEmpty || shown.contains(w.lowercased()) || exists(w) || exists(w.capitalized)
        }
    }
    /// Räumt früher gelerntes Verhörtes wieder weg.
    @MainActor func tidy() {
        let junk = books.withLock { b in b.flatMap { app, book in book.ways.compactMap { k, w in w.given ? nil : (app, k, w) } } }.filter { !Self.makesSense($0.2.said, $0.2.steps) }
        guard !junk.isEmpty else { return }
        books.withLock { b in for (app, k, _) in junk { b[app]?.ways[k] = nil } }
        for app in Set(junk.map(\.0)) { save(app) }
    }

    // MARK: Sätze vergleichen

    private static let filler: Set<String> = ["der", "die", "das", "den", "dem", "des", "ein", "eine", "einen", "einem", "einer", "eines", "bitte", "mal", "jetzt", "doch", "gleich", "noch", "auch", "kurz", "schnell", "einmal",
        "und", "dann", "danach", "mir", "uns", "ich", "du", "es", "sie", "ihn", "so", "also", "okay", "ok", "kannst", "könntest", "will", "möchte", "hätte", "gern", "gerne", "brauche", "brauch", "darunter", "drunter", "darin", "da", "hier", "dort",
        "dazu", "daneben", "an", "ein", "auf", "in", "im", "ins", "zu", "rein", "hin", "hinzu", "mit", "von", "vom", "für", "neu", "neue", "neuer", "neues", "neuen", "einfach", "etwas", "bisschen", "komplett", "ganz", "ganze", "ganzen", "schön", "schöne", "schönes"]
    private static let verbs: [String: String] = {
        var out: [String: String] = [:]
        let list = ["neu": "mach mache machen machst erstell erstelle erstellen leg lege legen anlegen füg füge einfügen fügen hinzufügen setz setze setzen stell stelle stellen bau baue bauen zeichne zeichnen mal male malen färb färbe färben gib nimm wähl wähle zieh ziehe",
                    "text": "schreib schreibe schreiben tipp tippe tippen dichte verfass verfasse", "weg": "lösch lösche löschen entfern entferne entfernen weg radier radiere",
                    "auf": "öffne öffnen start starte starten", "zu": "schließ schließe schließen"]
        for (k, v) in list { for w in v.split(separator: " ") { out[String(w)] = k } }
        return out
    }()
    private static let same: [String: String] = ["schrift": "text", "buchstab": "text", "wort": "text", "wört": "text", "überschrift": "titel", "kringel": "kreis", "viereck": "quadrat", "dokument": "dokument", "blatt": "dokument", "datei": "dokument"]
    /// Farben in jeder Beugung: „blaue“, „blauen“ → „blau“.
    static func stem(_ w: String) -> String {
        var s = w
        for e in ["en", "er", "es", "em", "e", "n"] where s.count - e.count >= 3 && s.hasSuffix(e) { s.removeLast(e.count); break }
        return same[s] ?? s
    }

    /// „Leg mal bitte eine Tabelle an“ und „Erstelle eine Tabelle“ meinen dasselbe. nil: zu speziell oder verneint.
    static func key(_ clause: String) -> String? {
        let w = Segmenter.plain(clause).split(separator: " ").map(String.init)
        if w.contains(where: ["nicht", "kein", "keine", "keinen", "ohne", "außer", "wenn", "falls", "sobald"].contains) { return nil }
        var kind = "neu", core = Set<String>()
        for x in w {
            if let v = verbs[x] { if v != "neu" { kind = v }; continue }
            if !filler.contains(x) { core.insert(stem(x)) }
        }
        guard !core.isEmpty, core.count <= 5 else { return nil }
        // „Mach einen blauen Kreis“ ist ein neuer, „mach den Kreis blau“ meint den, der schon da ist.
        if kind == "neu", !core.isDisjoint(with: swaps[0]), !core.isSubset(of: swaps[0]), w.contains(where: ["ein", "eine", "einen"].contains) { kind = "dazu" }
        return kind + ":" + core.sorted().joined(separator: " ")
    }

    // MARK: Wege

    /// Der Weg für diesen Satz. Kennt Dive nur „… blau“, geht „… rot“ genauso, wenn der Knopf dafür bekannt ist.
    func way(_ clause: String, in app: String) -> Way? {
        guard let k = Self.key(clause), let book = books.withLock({ $0[app] }) else { return nil }
        if let w = book.ways[k] { return w.bad <= w.good ? w : nil }
        // „Ein Gedicht über den Winter“: derselbe Weg, nur mit einem anderen Gedicht aus dem Vorrat.
        if k.hasPrefix("text:"), let base = book.ways["text:gedicht"], let i = base.steps.firstIndex(where: { $0.kind == .compose }) {
            let rest = k.dropFirst(5).split(separator: " ").map(String.init).filter { !["gedicht", "über", "kurz", "klein"].contains($0) }
            if k.contains("gedicht"), rest.count == 1, let t = Poems.theme(rest[0]) { var out = base; out.said = clause; out.steps[i].text = t; return out }
        }
        let mine = Set(k.dropFirst(k.prefix { $0 != ":" }.count + 1).split(separator: " ").map(String.init)), head = k.prefix { $0 != ":" }
        for (other, w) in book.ways.sorted(by: { $0.key < $1.key }) where w.bad <= w.good && other.prefix(while: { $0 != ":" }) == head {
            let theirs = Set(other.dropFirst(head.count + 1).split(separator: " ").map(String.init))
            let new = mine.subtracting(theirs), old = theirs.subtracting(mine)
            guard new.count == 1, old.count == 1, Self.swaps.contains(where: { $0.contains(new.first!) && $0.contains(old.first!) }), let i = w.steps.lastIndex(where: { [.click, .menu].contains($0.kind) && Self.stem(Segmenter.plain($0.text)) == old.first! }) else { continue }
            let place = book.places.values.filter { Self.stem(Segmenter.plain($0.name)) == new.first! }.min { ($0.after == nil ? 1 : 0) < ($1.after == nil ? 1 : 0) }
            guard let place else { continue }
            var out = w; out.said = clause; out.steps[i].text = place.name; out.given = false
            return out
        }
        return nil
    }

    /// Nur innerhalb dieser Gruppen darf ein Wort für ein anderes stehen.
    private static let swaps: [Set<String>] = [Set(["rot", "blau", "grün", "gelb", "orange", "lila", "violett", "pink", "rosa", "schwarz", "weiß", "braun", "grau", "türkis", "hellblau", "dunkelblau", "hellgrün", "dunkelgrün"].map(stem)),
        Set(["kreis", "quadrat", "rechteck", "dreieck", "stern", "pfeil", "linie", "herz", "raute", "fünfeck", "sprechblase", "oval"].map(stem))]
    /// Wohin das zeigt, weiß nur, wer hinsieht. Und ein Text im Satz ist beim nächsten Mal ein anderer.
    private static let pointing: Set<String> = ["da", "dort", "hier", "dies", "diese", "diesen", "dieses", "erste", "ersten", "erstes", "zweite", "zweiten", "zweites", "dritte", "dritten", "letzte", "letzten", "letztes", "nächste", "nächsten", "nächstes",
        "oben", "unten", "links", "rechts", "mitte", "anderen", "andere", "anderes", "weiter", "nochmal", "wieder", "so", "wie", "was", "warum", "wo"]

    /// Diese Folge hat für den Satz geklappt.
    func learn(_ clause: String, _ steps: [Step], in app: String) {
        guard let k = Self.key(clause), !steps.isEmpty, steps.count <= 14, Self.mayLearn(app), !Segmenter.plain(clause).split(separator: " ").contains(where: { Self.pointing.contains(String($0)) }),
              !Slots.delicate.contains(where: { d in Segmenter.plain(clause).contains(d) || steps.contains { $0.kind != .write && $0.text.lowercased().contains(d) } }) else { return }
        books.withLock { b in
            var book = b[app] ?? Book()
            if var old = book.ways[k], old.steps == steps { old.good += 1; book.ways[k] = old }
            // Ein kürzerer Weg ersetzt den alten, ein längerer nur, wenn der alte zuletzt nicht mehr ging.
            else if book.ways[k].map({ $0.bad > 0 || $0.steps.count > steps.count }) ?? true { book.ways[k] = Way(said: Segmenter.plain(clause), steps: steps) }
            if book.ways.count > 300, let worst = book.ways.filter({ !$0.value.given }).min(by: { $0.value.good < $1.value.good })?.key { book.ways[worst] = nil }
            b[app] = book
        }
        save(app)
    }

    /// Der Weg ging diesmal (nicht). Ging er öfter schief als gut, wird er nicht mehr benutzt.
    func judge(_ clause: String, in app: String, good: Bool) {
        guard let k = Self.key(clause) else { return }
        books.withLock { b in
            guard var w = b[app]?.ways[k] else { return }
            if good { w.good = min(w.good + 1, 9); w.bad = 0 } else { w.bad += 1; if w.bad > 1 { w.good = 0 } }
            b[app]!.ways[k] = w
        }
        save(app)
    }

    /// In Browsern, bei Claude und in Spielen ist jedes Mal alles anders. Passwörter und App Store bleiben ganz außen vor.
    static func mayLearn(_ app: String) -> Bool {
        !Hands.browsers.contains(app.lowercased()) && !app.lowercased().hasPrefix("com.anthropic.") && !["com.nilsreimann.wirbel", "com.apple.AppStore", "com.apple.Passwords", "com.apple.keychainaccess", ""].contains(app)
    }

    // MARK: Knöpfe

    struct Glance { let name: String, role: String, box: CGRect }

    /// Ein Blick auf das Fenster: Knöpfe merken. `after`: Was seit dem letzten Blick neu ist, kam durch diesen Klick.
    func note(_ list: [Glance], window: CGRect, app: String, title: String, version: String, after: String? = nil, before: Set<String> = []) {
        guard Self.mayLearn(app), window.width > 60 else { return }
        let count = Dictionary(list.map { (Self.id($0.name), 1) }, uniquingKeysWith: +)
        let changed = books.withLock { b -> Bool in
            var book = b[app] ?? Book()
            if book.version != version { book.places = [:]; book.version = version } // nach einem Update sitzt vielleicht alles woanders
            let was = book.places.count
            book.name = title
            // Alte Notizen wissen noch nicht, zu welcher Fenstergröße sie gehören.
            for (k, p) in book.places where p.ww == nil { book.places[k]!.ww = book.width; book.places[k]!.wh = book.height }
            book.width = window.width; book.height = window.height
            for g in list where Self.fits(g) {
                let k = Self.id(g.name)
                guard count[k] == 1 else { book.places[k] = nil; continue } // zweimal derselbe Name: nicht eindeutig
                let new = after != nil && !before.contains(k) && Self.id(after!) != k
                let old = book.places[k]
                var p = Place(name: g.name, role: g.role, x: g.box.midX - window.minX, y: g.box.midY - window.minY, w: g.box.width, h: g.box.height,
                              after: new ? after : old?.after, ww: window.width, wh: window.height, ax: old?.ax, ay: old?.ay)
                // Zum zweiten Mal gesehen, bei anderer Größe: Jetzt steht fest, an welchem Rand der Knopf klebt.
                if let old, old.w > 0, let ow = old.ww, let oh = old.wh {
                    p.ax = Self.pull(p.x - old.x, window.width - ow) ?? p.ax; p.ay = Self.pull(p.y - old.y, window.height - oh) ?? p.ay
                }
                if let d = p.after.flatMap({ book.places[Self.id($0)] }), d.w > 0, d.ww == p.ww, d.wh == p.wh { p.dx = p.x - d.x; p.dy = p.y - d.y } else { p.dx = old?.dx; p.dy = old?.dy }
                book.places[k] = p
            }
            if book.places.count > 700 { book.places = book.places.filter { $0.value.w > 0 } }
            b[app] = book
            return was != book.places.count || after != nil
        }
        if changed { save(app) }
    }

    func visit(_ app: String) { books.withLock { $0[app, default: Book()].visits += 1 } }

    static func id(_ s: String) -> String { Hands.squash(s) }
    private static let kinds: Set<String> = ["AXButton", "AXMenuButton", "AXPopUpButton", "AXRadioButton", "AXCheckBox", "AXTab", "AXMenuItem", "AXSwitch", "AXDisclosureTriangle", "AXColorWell", "AXMenuBarItem"]
    /// Nur Bedienelemente mit einem kurzen, festen Namen. Lange Namen sind meist Inhalte.
    private static func fits(_ g: Glance) -> Bool {
        kinds.contains(g.role) && (2...40).contains(g.name.count) && !id(g.name).isEmpty && g.name.filter(\.isNumber).count < 5 && !g.name.contains("@")
    }

    /// Wie weit ein Knopf mitgewandert ist, als das Fenster um `grown` größer wurde. nil: Daraus lässt sich nichts lernen.
    private static func pull(_ moved: Double, _ grown: Double) -> Double? {
        guard abs(grown) > 24 else { return nil }
        let a = moved / grown
        guard a > -0.08, a < 1.08 else { return nil }
        return [0, 0.5, 1].first { abs($0 - a) < 0.05 } ?? a
    }

    /// Wo der Knopf sein müsste, falls das Fenster so groß ist wie beim letzten Mal.
    func spot(_ name: String, in app: String, window: CGRect) -> CGPoint? {
        guard let (b, p) = books.withLock({ b in b[app].flatMap { x in x.places[Self.id(name)].map { (x, $0) } } }), p.w > 0,
              abs((p.ww ?? b.width) - window.width) <= 2, abs((p.wh ?? b.height) - window.height) <= 2 else { return nil }
        return CGPoint(x: window.minX + p.x, y: window.minY + p.y)
    }
    /// Wo der Knopf bei anderer Fenstergröße sitzen kann, das Wahrscheinlichste zuerst. Ob er wirklich dort ist, wird vor dem Klick nachgesehen.
    /// `door`: der eben geklickte Knopf. Was er aufklappt, hängt an ihm und nicht am Fensterrand.
    func spots(_ name: String, in app: String, window: CGRect, door: (name: String, point: CGPoint)? = nil) -> [CGPoint] {
        guard let (b, p) = books.withLock({ b in b[app].flatMap { x in x.places[Self.id(name)].map { (x, $0) } } }), p.w > 0 else { return [] }
        var out: [CGPoint] = []
        func add(_ x: Double, _ y: Double) {
            let q = CGPoint(x: x, y: y)
            if window.insetBy(dx: -4, dy: -4).contains(q), !out.contains(where: { hypot($0.x - q.x, $0.y - q.y) < 4 }) { out.append(q) }
        }
        if let door, let a = p.after, Self.id(a) == Self.id(door.name), let dx = p.dx, let dy = p.dy { add(door.point.x + dx, door.point.y + dy) }
        let ow = p.ww ?? b.width, oh = p.wh ?? b.height, gw = window.width - ow, gh = window.height - oh
        func lines(_ v: Double, _ old: Double, _ grown: Double, _ known: Double?) -> [Double] {
            if abs(grown) <= 2 { return [v] }
            let edges = v > old / 2 ? [1.0, 0, 0.5] : [0, 0.5, 1.0]
            return ((known.map { [$0] } ?? []) + edges).map { v + grown * $0 } + [v * (old + grown) / max(old, 1)]
        }
        for y in lines(p.y, oh, gh, p.ay) { for x in lines(p.x, ow, gw, p.ax) { add(window.minX + x, window.minY + y) } }
        return out
    }
    /// Er war dort nicht: die Stelle vergessen, beim nächsten Mal wird wieder gesucht.
    func miss(_ name: String, in app: String) { books.withLock { $0[app]?.places[Self.id(name)]?.w = 0 } }
    /// Was man vorher anklicken muss, damit der Knopf erscheint.
    func door(_ name: String, in app: String) -> String? { books.withLock { $0[app]?.places[Self.id(name)]?.after } }
    /// Was nach einem Klick hierauf erscheint.
    func behind(_ name: String, in app: String) -> [String] {
        let k = Self.id(name)
        return books.withLock { $0[app]?.places.values.filter { $0.after.map(Self.id) == k }.map(\.name).sorted() ?? [] }
    }
    func knows(_ app: String) -> Bool { books.withLock { ($0[app]?.places.count ?? 0) >= 8 } }

    /// Kurz für Claude: was sich hinter den Knöpfen dieser App verbirgt.
    func card(_ app: String, limit: Int = 1500) -> String {
        guard let b = books.withLock({ $0[app] }) else { return "" }
        let groups = Dictionary(grouping: b.places.values.filter { $0.after != nil }) { $0.after! }.sorted { $0.key < $1.key }
        var out = ""
        for (door, list) in groups {
            let line = "„\(door)“ öffnet: " + list.map(\.name).sorted().prefix(24).joined(separator: ", ") + "\n"
            if out.count + line.count > limit { break }
            out += line
        }
        return out
    }

    // MARK: Aufheben und Vergessen

    var apps: [String] { books.withLock { $0.values.filter { !$0.name.isEmpty && (!$0.places.isEmpty || $0.ways.contains { !$0.value.given }) }.map(\.name).sorted() } }
    func forgetAll() {
        let all = books.withLock { b in
            for (k, v) in b { b[k] = Book(ways: v.ways.filter { $0.value.given }) }
            return Array(b.keys)
        }
        guard let folder else { return }
        disk.async { for a in all { try? FileManager.default.removeItem(at: folder.appending(path: a + ".json")) } }
    }

    private func save(_ app: String) {
        guard let folder, dirty.withLock({ $0.insert(app).inserted }) else { return }
        disk.asyncAfter(deadline: .now() + 1.5) { [self] in
            write(app)
        }
    }
    private func write(_ app: String) {
        guard let folder, dirty.withLock({ $0.remove(app) != nil }) else { return }
        guard let b = books.withLock({ $0[app] }), let d = try? JSONEncoder().encode(b) else { return }
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        let f = folder.appending(path: app + ".json")
        try? d.write(to: f, options: .atomic)
        try? FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: f.path)
    }
    /// Für Tests und beim Beenden: sofort auf die Festplatte.
    func flush() { for a in dirty.withLock({ $0 }) { disk.sync { write(a) } } }
}
