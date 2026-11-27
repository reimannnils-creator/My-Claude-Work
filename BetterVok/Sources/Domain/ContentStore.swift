import Foundation

// ============================================================================
// Feste Inhalte aus Resources/Content/content.json und sample_courses.json
// (Export von data.js des HTML-Prototyps). Wird einmal geladen, alles defensiv:
// fehlt eine Datei oder ein Feld, gibt es kleine eingebaute Ersatzwerte und die App läuft weiter.
// ============================================================================

struct GoalDef: Equatable { var xp: Int; var n: String; var d: String }
struct ToneDef: Equatable, Identifiable { var id: String; var n: String; var d: String; var ex: String }

/// Sätze von Piks in einem Ton (Prototyp: SAY[ton]). `hi` enthält den Platzhalter "{name}".
struct SayPack: Equatable {
    var ok: [String]
    var no: [String]
    var typo: String
    var done: String
    var hi: String
    var nudge: String
}

/// Erklär-Wissen (Prototyp: KB). `regex` passt auf den kleingeschriebenen Nutzertext.
struct KBEntry {
    var pattern: String
    var regex: NSRegularExpression?
    var title: String
    var text: String
    var formula: String
}

struct SampleCardSpec: Equatable {
    var a: String
    var b: String
    var ex: String?
    var exTr: String?
    var nt: Bool
}
struct SampleUnitSpec: Equatable {
    var s: Int?
    var title: String
    var cards: [SampleCardSpec]
}
struct SampleCourseSpec: Equatable {
    var key: String
    var title: String
    var color: String
    var secs: [CourseSection]?
    var units: [SampleUnitSpec]
}

final class ContentStore {
    static let shared = ContentStore()

    private(set) var subjects: [Subject] = []        // SUBJECTS (Onboarding, Einstellungen)
    private(set) var allSubjects: [Subject] = []     // SUBJ_ALL (Kurs erstellen)
    private(set) var levels: [String] = []
    private(set) var goals: [GoalDef] = []
    private(set) var tones: [ToneDef] = []
    private(set) var tiers: [TierDef] = []
    private(set) var botNames: [String] = []
    private(set) var photoPairs: [[String]] = []
    private(set) var kb: [KBEntry] = []
    private(set) var kbNames: [String] = []
    private(set) var say: [String: SayPack] = [:]
    private(set) var piksTips: [String] = []
    private(set) var enPrompts: [String] = []
    private(set) var enPraise: [String] = []
    private(set) var enWords: [[String]] = []
    private(set) var sampleCourses: [String: SampleCourseSpec] = [:]
    /// Reihenfolge der Beispielkurse wie im Prototyp.
    let sampleKeys = ["en", "la", "bio", "ma", "ge"]

    private init() {
        loadContent()
        loadSamples()
        applyFallbacks()
    }

    // MARK: Dateien finden und lesen

    private static func data(named name: String) -> Data? {
        let folders: [String?] = [nil, "Content", "Resources/Content", "Resources"]
        for folder in folders {
            if let url = Bundle.main.url(forResource: name, withExtension: "json", subdirectory: folder),
               let d = try? Data(contentsOf: url) {
                return d
            }
        }
        return nil
    }

    private static func json(named name: String) -> Any? {
        guard let d = data(named: name) else { return nil }
        return try? JSONSerialization.jsonObject(with: d, options: [])
    }

    private static func subject(from raw: Any) -> Subject? {
        guard let o = raw as? [String: Any], let id = o["id"] as? String else { return nil }
        let name = (o["n"] as? String) ?? id
        let kind: CourseKind = (o["k"] as? String) == "vocab" ? .vocab : .qa
        let la = (o["la"] as? String) ?? (kind == .vocab ? "Fremdsprache" : "Begriff")
        let lb = (o["lb"] as? String) ?? (kind == .vocab ? "Deutsch" : "Erklärung")
        let tts = o["tts"] as? String
        return Subject(id: id, name: name, kind: kind, labelA: la, labelB: lb, tts: tts)
    }

    private func loadContent() {
        guard let root = ContentStore.json(named: "content") as? [String: Any] else { return }
        if let a = root["SUBJECTS"] as? [Any] { subjects = a.compactMap { ContentStore.subject(from: $0) } }
        if let a = root["SUBJ_ALL"] as? [Any] { allSubjects = a.compactMap { ContentStore.subject(from: $0) } }
        if let a = root["LEVELS"] as? [String] { levels = a }
        if let a = root["GOALS"] as? [[String: Any]] {
            goals = a.compactMap { g in
                guard let xp = g["xp"] as? Int else { return nil }
                return GoalDef(xp: xp, n: (g["n"] as? String) ?? "", d: (g["d"] as? String) ?? "")
            }
        }
        if let a = root["TONES"] as? [[String: Any]] {
            tones = a.compactMap { t in
                guard let id = t["id"] as? String else { return nil }
                return ToneDef(id: id, n: (t["n"] as? String) ?? id, d: (t["d"] as? String) ?? "", ex: (t["ex"] as? String) ?? "")
            }
        }
        if let a = root["TIERS"] as? [[String: Any]] {
            tiers = a.compactMap { t in
                guard let n = t["n"] as? String else { return nil }
                return TierDef(name: n, desc: (t["d"] as? String) ?? "")
            }
        }
        if let a = root["BOT_NAMES"] as? [String] { botNames = a }
        if let a = root["PHOTO_PAIRS"] as? [[String]] { photoPairs = a }
        if let a = root["KB"] as? [[String: Any]] {
            kb = a.compactMap { k in
                guard let p = k["k"] as? String, let t = k["t"] as? String else { return nil }
                let rx = try? NSRegularExpression(pattern: p, options: [.caseInsensitive])
                return KBEntry(pattern: p, regex: rx, title: t, text: (k["x"] as? String) ?? "", formula: (k["f"] as? String) ?? "")
            }
        }
        if let a = root["KB_NAMES"] as? [String] { kbNames = a }
        if let d = root["SAY"] as? [String: Any] {
            for (tone, raw) in d {
                guard let o = raw as? [String: Any] else { continue }
                say[tone] = SayPack(ok: (o["ok"] as? [String]) ?? [], no: (o["no"] as? [String]) ?? [],
                                    typo: (o["typo"] as? String) ?? "", done: (o["done"] as? String) ?? "",
                                    hi: (o["hi"] as? String) ?? "", nudge: (o["nudge"] as? String) ?? "")
            }
        }
        if let a = root["PIKS_TIPS"] as? [String] { piksTips = a }
        if let a = root["EN_PROMPTS"] as? [String] { enPrompts = a }
        if let a = root["EN_PRAISE"] as? [String] { enPraise = a }
        if let a = root["EN_WORDS"] as? [[String]] { enWords = a }
    }

    private func loadSamples() {
        guard let root = ContentStore.json(named: "sample_courses") as? [String: Any] else { return }
        for (key, raw) in root {
            guard let o = raw as? [String: Any], let title = o["title"] as? String else { continue }
            let color = (o["color"] as? String) ?? "green"
            var secs: [CourseSection]? = nil
            if let s = o["secs"] as? [[String: Any]] {
                secs = s.map { CourseSection(t: ($0["t"] as? String) ?? "", d: ($0["d"] as? String) ?? "") }
            }
            var units: [SampleUnitSpec] = []
            for u in (o["units"] as? [[String: Any]]) ?? [] {
                var cards: [SampleCardSpec] = []
                for c in (u["cards"] as? [[Any]]) ?? [] {
                    guard c.count >= 2, let a = c[0] as? String, let b = c[1] as? String else { continue }
                    var spec = SampleCardSpec(a: a, b: b, ex: nil, exTr: nil, nt: false)
                    if c.count >= 3 {
                        if let ex = c[2] as? String {
                            spec.ex = ex
                            spec.exTr = c.count >= 4 ? ((c[3] as? String) ?? "") : ""
                        } else if let flags = c[2] as? [String: Any] {
                            if let nt = flags["nt"] as? Int, nt != 0 { spec.nt = true }
                            if let nt = flags["nt"] as? Bool, nt { spec.nt = true }
                        }
                    }
                    cards.append(spec)
                }
                units.append(SampleUnitSpec(s: u["s"] as? Int, title: (u["title"] as? String) ?? "Einheit", cards: cards))
            }
            sampleCourses[key] = SampleCourseSpec(key: key, title: title, color: color, secs: secs, units: units)
        }
    }

    /// Kleine Ersatzwerte, falls die JSON-Dateien fehlen (die App soll nie ohne Inhalte abstürzen).
    private func applyFallbacks() {
        if allSubjects.isEmpty {
            allSubjects = [
                Subject(id: "en", name: "Englisch", kind: .vocab, labelA: "Englisch", labelB: "Deutsch", tts: "en-GB"),
                Subject(id: "la", name: "Latein", kind: .vocab, labelA: "Latein", labelB: "Deutsch", tts: nil),
                Subject(id: "fr", name: "Französisch", kind: .vocab, labelA: "Französisch", labelB: "Deutsch", tts: "fr-FR"),
                Subject(id: "es", name: "Spanisch", kind: .vocab, labelA: "Spanisch", labelB: "Deutsch", tts: "es-ES"),
                Subject(id: "it", name: "Italienisch", kind: .vocab, labelA: "Italienisch", labelB: "Deutsch", tts: "it-IT"),
                Subject(id: "bio", name: "Biologie", kind: .qa, labelA: "Begriff", labelB: "Erklärung", tts: nil),
                Subject(id: "ma", name: "Mathe", kind: .qa, labelA: "Begriff", labelB: "Erklärung", tts: nil),
                Subject(id: "ge", name: "Geschichte", kind: .qa, labelA: "Jahr / Begriff", labelB: "Ereignis", tts: nil),
                Subject(id: "ch", name: "Chemie", kind: .qa, labelA: "Begriff", labelB: "Erklärung", tts: nil),
                Subject(id: "xx", name: "Anderes Fach", kind: .qa, labelA: "Begriff", labelB: "Erklärung", tts: nil)
            ]
        }
        if subjects.isEmpty { subjects = allSubjects.filter { $0.id != "it" && $0.id != "xx" } }
        if levels.isEmpty { levels = ["5.–6. Klasse", "7.–8. Klasse", "9.–10. Klasse", "Oberstufe", "Ausbildung / Studium"] }
        if goals.isEmpty {
            goals = [GoalDef(xp: 10, n: "Locker", d: "≈ 1 Lektion"), GoalDef(xp: 20, n: "Normal", d: "≈ 2 Lektionen"),
                     GoalDef(xp: 30, n: "Ernst", d: "≈ 3 Lektionen"), GoalDef(xp: 50, n: "Profi", d: "≈ 4 Lektionen")]
        }
        if tones.isEmpty {
            tones = [ToneDef(id: "locker", n: "Locker", d: "Wie ein Kumpel", ex: "Läuft bei dir. Nächste Runde?"),
                     ToneDef(id: "ermutigend", n: "Ermutigend", d: "Viel Lob", ex: "Das war richtig stark. Du wirst jeden Tag besser!"),
                     ToneDef(id: "sachlich", n: "Sachlich", d: "Kurz und klar", ex: "Korrekt. Weiter mit der nächsten Aufgabe."),
                     ToneDef(id: "witzig", n: "Witzig", d: "Mit Igel-Witzen", ex: "Stachelig gut. Ich bin kurz stolz.")]
        }
        if tiers.isEmpty {
            let names = ["Bronze", "Silber", "Gold", "Smaragd", "Saphir", "Obsidian", "Diamant"]
            tiers = names.map { TierDef(name: $0, desc: "") }
        }
        if say["locker"] == nil {
            say["locker"] = SayPack(ok: ["Richtig!", "Sitzt!"], no: ["Knapp daneben.", "Nicht ganz."], typo: "Fast. Achte auf die Schreibweise:",
                                    done: "Geschafft. Das lief rund.", hi: "Moin {name}!", nudge: "Eine Runde geht noch.")
        }
        if piksTips.isEmpty { piksTips = ["Kurz und täglich schlägt lang und selten."] }
        if enPrompts.isEmpty { enPrompts = ["Let's chat in English! What did you do after school yesterday?"] }
        if enPraise.isEmpty { enPraise = ["Nice one!", "Good job!"] }
        if kbNames.isEmpty { kbNames = kb.map { $0.title } }
    }

    // MARK: Zugriffe

    func subject(id: String) -> Subject {
        if let s = allSubjects.first(where: { $0.id == id }) { return s }
        return allSubjects.last ?? Subject(id: "xx", name: "Anderes Fach", kind: .qa, labelA: "Begriff", labelB: "Erklärung", tts: nil)
    }

    func sayPack(tone: String) -> SayPack {
        return say[tone] ?? say["locker"] ?? SayPack(ok: ["Richtig!"], no: ["Nicht ganz."], typo: "Fast:", done: "Geschafft.", hi: "Hallo {name}!", nudge: "")
    }

    /// Begrüßung im Ton; ohne Namen fällt der Platzhalter sauber weg (wie die Funktionen hi(n) im Prototyp).
    func greeting(tone: String, name: String) -> String {
        let t = sayPack(tone: tone).hi
        let n = name.trimmingCharacters(in: .whitespaces)
        if !n.isEmpty { return t.replacingOccurrences(of: "{name}", with: n) }
        if t.contains("Na, {name}") { return t.replacingOccurrences(of: "{name}", with: "du") }
        return t.replacingOccurrences(of: ", {name}", with: "").replacingOccurrences(of: " {name}", with: "").replacingOccurrences(of: "{name}", with: "")
    }

    /// Erklärtext zu einer Frage (Prototyp: KB.find(x => x.k.test(t))).
    func knowledge(for text: String) -> KBEntry? {
        let t = text.lowercased()
        let range = NSRange(t.startIndex..., in: t)
        for entry in kb {
            if let rx = entry.regex, rx.firstMatch(in: t, options: [], range: range) != nil { return entry }
        }
        return nil
    }

    /// Beispielkurs im Format des Prototyps (sampleCourse(key)): stabile IDs s-<fach>-<i>-<j>.
    func makeSampleCourse(key: String) -> Course? {
        guard let sp = sampleCourses[key] else { return nil }
        let sb = subject(id: key)
        var units: [CourseUnit] = []
        for (i, u) in sp.units.enumerated() {
            var cards: [Card] = []
            for (j, c) in u.cards.enumerated() {
                var card = Card(id: "s-\(key)-\(i)-\(j)", a: c.a, b: c.b)
                if let ex = c.ex { card.ex = [ex, c.exTr ?? ""] }
                if c.nt { card.nt = true }
                cards.append(card)
            }
            units.append(CourseUnit(id: "s-\(key)-\(i)", title: u.title, thumb: "", s: u.s, cards: cards))
        }
        var course = Course(id: "s-" + key, title: sp.title, subj: sb.id, kind: sb.kind, color: sp.color, sample: true, v: 3, secs: nil, units: units)
        if let secs = sp.secs { course.secs = secs }
        return course
    }
}
