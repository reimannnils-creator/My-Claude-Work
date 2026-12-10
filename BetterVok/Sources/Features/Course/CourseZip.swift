import Foundation

// ============================================================================
// Kurs-ZIP („better/vok Kurs“): ein Kurs mit Sprachdateien und fertigen Aufgaben in einer Datei.
// Inhalt des ZIP:
//   course.json     Kurs: units → cards (id, a, b, ex, pos, gender, forms, parts, mnemonic, audio, exAudio) und tasks[] (siehe AuthoredTask)
//   audio/<name>    Sprachdateien (mp3, m4a, wav, aac), nur Dateinamen, keine Unterordner
// Beim Import bekommen Kurs, Einheiten und Karten neue IDs (Fortschritt anderer Kurse bleibt unberührt);
// die Wort-Markierungen der Aufgaben (words) werden mitgezogen. Aufgaben mit Fehlern werden übersprungen und gemeldet.
// Reine Logik, läuft im Linux-Test. Erstellt wird das ZIP vom Claude-Skill „Kursbauer“ (Max) oder per Export aus der App.
// ============================================================================

struct CourseZipResult {
    var course: Course
    var audio: [String: [UInt8]]           // Dateiname → Bytes
    var warnings: [String]
    var skippedTasks: Int
    var cardCount: Int { return course.units.reduce(0) { $0 + $1.cards.count } }
    var taskCount: Int { return course.tasks?.count ?? 0 }
}

enum CourseZip {
    static let formatName = "bettervok-kurs"
    static let maxCards = 5000
    static let audioExtensions: Set<String> = ["mp3", "m4a", "wav", "aac"]

    static func newID(_ prefix: String) -> String {
        return prefix + String(UUID().uuidString.lowercased().replacingOccurrences(of: "-", with: "").prefix(12))
    }

    /// Dateiname ohne Pfad und ohne Sonderzeichen (nur Buchstaben, Ziffern, Punkt, Strich, Unterstrich).
    static func safeFileName(_ name: String) -> String {
        let last = name.replacingOccurrences(of: "\\", with: "/").split(separator: "/").last.map(String.init) ?? name
        let allowed = Set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-")
        var s = String(last.map { allowed.contains($0) ? $0 : "_" })
        while s.hasPrefix(".") { s.removeFirst() }
        return String(s.prefix(80))
    }

    private static func str(_ v: Any?) -> String? {
        if let s = v as? String { let t = s.trimmingCharacters(in: .whitespacesAndNewlines); return t.isEmpty ? nil : t }
        if let n = v as? NSNumber, !(v is Bool) { return n.stringValue }
        return nil
    }
    private static func strList(_ v: Any?) -> [String]? {
        guard let a = v as? [Any] else { return nil }
        return a.compactMap { str($0) }
    }

    // MARK: Lesen

    /// ZIP-Bytes → Kurs. Fehlermeldung (deutsch) statt Ergebnis, wenn nichts Brauchbares drin ist.
    static func read(_ bytes: [UInt8]) -> (result: CourseZipResult?, error: String?) {
        let entries: [ZipEntry]
        do { entries = try ZipReader.read(bytes) } catch { return (nil, (error as? LocalizedError)?.errorDescription ?? "Die Datei lässt sich nicht lesen.") }
        // course.json: im Hauptordner oder in genau einem Unterordner (wenn das ZIP aus einem Ordner gepackt wurde)
        let jsonEntry = entries.first(where: { $0.name == "course.json" })
            ?? entries.first(where: { $0.name.hasSuffix("/course.json") && $0.name.split(separator: "/").count == 2 })
        guard let je = jsonEntry else { return (nil, "In der Datei fehlt der Kurs.") }
        let prefix = String(je.name.dropLast("course.json".count))
        guard let obj = try? JSONSerialization.jsonObject(with: Data(je.data)) as? [String: Any] else {
            return (nil, "Der Kurs in der Datei ist nicht lesbar.")
        }
        return build(obj, entries: entries, prefix: prefix)
    }

    static func build(_ d: [String: Any], entries: [ZipEntry], prefix: String) -> (result: CourseZipResult?, error: String?) {
        var warnings: [String] = []
        if let f = str(d["format"]), f != formatName { return (nil, "Das ist kein better/vok-Kurs (format „\(f)“).") }
        guard let title = str(d["title"]) else { return (nil, "Dem Kurs fehlt der „title“.") }
        guard let unitList = d["units"] as? [[String: Any]], !unitList.isEmpty else { return (nil, "Der Kurs hat keine „units“.") }

        // Sprachdateien einsammeln
        var audio: [String: [UInt8]] = [:]
        for e in entries where e.name.hasPrefix(prefix + "audio/") {
            let raw = String(e.name.dropFirst(prefix.count + "audio/".count))
            if raw.isEmpty || raw.contains("/") { continue }
            let ext = (raw as NSString).pathExtension.lowercased()
            if !audioExtensions.contains(ext) { warnings.append("Datei „\(raw)“ übersprungen (nur mp3, m4a, wav, aac)."); continue }
            audio[safeFileName(raw)] = e.data
        }
        func audioName(_ v: Any?, what: String) -> String? {
            guard let raw = str(v) else { return nil }
            let n = safeFileName(raw)
            if audio[n] == nil { warnings.append("Sprachdatei „\(raw)“ (\(what)) fehlt in der Datei."); return nil }
            return n
        }

        // Karten mit neuen IDs
        var idMap: [String: String] = [:]
        var units: [CourseUnit] = []
        var total = 0
        var usedAudio = Set<String>()
        for (ui, u) in unitList.enumerated() {
            guard let cardList = u["cards"] as? [[String: Any]] else { continue }
            var cards: [Card] = []
            for (ci, c) in cardList.enumerated() {
                guard let a = str(c["a"]), let b = str(c["b"]) else {
                    warnings.append("Karte \(ci + 1) in Einheit \(ui + 1) übersprungen (a oder b fehlt).")
                    continue
                }
                let oldID = str(c["id"]) ?? "u\(ui)c\(ci)"
                if idMap[oldID] != nil { warnings.append("Karten-ID „\(oldID)“ kommt doppelt vor, die zweite Karte wurde übersprungen."); continue }
                total += 1
                if total > maxCards { return (nil, "Das sind mehr als \(maxCards) Karten. Teile den Kurs in mehrere Dateien.") }
                let newID = CourseZip.newID("c")
                idMap[oldID] = newID
                var card = Card(id: newID, a: a, b: b)
                if let ex = c["ex"] as? [Any] {
                    let l = ex.compactMap { str($0) }
                    if !l.isEmpty { card.ex = l.count == 1 ? [l[0], ""] : Array(l.prefix(2)) }
                } else if let e1 = str(c["ex"]) {
                    card.ex = [e1, str(c["exTr"]) ?? ""]
                }
                card.pos = str(c["pos"])
                card.gender = str(c["gender"])
                card.forms = str(c["forms"])
                card.parts = strList(c["parts"])
                if let lx = c["lex"] as? [String: Any], JSONSerialization.isValidJSONObject(lx),
                   let ld = try? JSONSerialization.data(withJSONObject: lx), let l = try? JSONDecoder().decode(Lexeme.self, from: ld) {
                    card.lex = l
                }
                card.mnemonic = str(c["mnemonic"])
                card.audio = audioName(c["audio"], what: "Wort „\(a)“")
                card.exAudio = audioName(c["exAudio"], what: "Beispielsatz zu „\(a)“")
                if let x = card.audio { usedAudio.insert(x) }
                if let x = card.exAudio { usedAudio.insert(x) }
                cards.append(card)
            }
            if cards.isEmpty { continue }
            units.append(CourseUnit(id: newID("u"), title: str(u["title"]) ?? "Einheit \(ui + 1)", cards: cards))
        }
        if units.isEmpty { return (nil, "Im Kurs gibt es keine gültigen Karten (jede braucht a und b).") }

        // Aufgaben: words auf die neuen Karten-IDs umschreiben, prüfen, Fehler melden
        var tasks: [AuthoredTask] = []
        var skipped = 0
        let newIDs = Set(idMap.values)
        if let raw = d["tasks"] as? [[String: Any]] {
            for (ti, t) in raw.enumerated() {
                guard tasks.count < AuthoredTasks.maxTasks else { warnings.append("Mehr als \(AuthoredTasks.maxTasks) Aufgaben, der Rest wurde ignoriert."); break }
                var task = AuthoredTask(id: str(t["id"]) ?? "t\(ti + 1)", type: str(t["type"]) ?? "", words: [])
                let oldWords = strList(t["words"]) ?? []
                task.words = oldWords.compactMap { idMap[$0] }
                if task.words.count != oldWords.count, let miss = oldWords.first(where: { idMap[$0] == nil }) {
                    warnings.append("Aufgabe \(task.id) übersprungen: das Wort „\(miss)“ gibt es nicht.")
                    skipped += 1
                    continue
                }
                task.character = str(t["character"])?.lowercased()
                task.unit = str(t["unit"])
                task.prompt = str(t["prompt"])
                task.subject = str(t["subject"])
                task.statement = str(t["statement"])
                task.yes = t["yes"] as? Bool
                task.options = strList(t["options"])
                task.answer = str(t["answer"])
                task.items = strList(t["items"])
                task.groups = strList(t["groups"])
                task.itemGroups = strList(t["itemGroups"])
                task.tip = str(t["tip"])
                task.explanation = str(t["explanation"])
                task.level = t["level"] as? Int
                task.audio = audioName(t["audio"], what: "Aufgabe \(task.id)")
                if let x = task.audio { usedAudio.insert(x) }
                if str(t["audio"]) != nil && task.audio == nil && task.type == "listen" {
                    warnings.append("Aufgabe \(task.id) übersprungen: die Sprachdatei fehlt.")
                    skipped += 1
                    continue
                }
                if let p = AuthoredTasks.problem(task, cardIDs: newIDs) {
                    warnings.append(p + " Die Aufgabe wurde übersprungen.")
                    skipped += 1
                    continue
                }
                tasks.append(task)
            }
        }
        // Wörter ohne Aufgabe sind kein Fehler (die App baut für sie eigene), aber gut zu wissen
        let covered = Set(tasks.flatMap { $0.words })
        let uncovered = newIDs.subtracting(covered).count
        if !tasks.isEmpty && uncovered > 0 { warnings.append("\(uncovered) Wörter haben keine eigene Aufgabe. Für sie baut die App die üblichen Aufgaben.") }

        var course = Course(id: newID("c"), title: title, subj: str(d["subject"])?.lowercased() ?? "xx",
                            kind: (str(d["kind"]) == "qa") ? .qa : .vocab, color: str(d["color"]) ?? "green", units: units)
        course.tasks = tasks.isEmpty ? nil : tasks
        course.hasAudio = usedAudio.isEmpty ? nil : true
        // nur benutzte Sprachdateien behalten
        let kept = audio.filter { usedAudio.contains($0.key) }
        return (CourseZipResult(course: course, audio: kept, warnings: warnings, skippedTasks: skipped), nil)
    }

    // MARK: Schreiben

    /// Kurs (und seine Sprachdateien) als ZIP. Gleiches Format wie beim Lesen, IDs bleiben die des Kurses.
    static func write(_ c: Course, audio: [String: [UInt8]]) -> [UInt8] {
        func drop(_ d: inout [String: Any]) { for (k, v) in d { if let s = v as? String, s.isEmpty { d[k] = nil } else if let a = v as? [Any], a.isEmpty { d[k] = nil } } }
        var units: [[String: Any]] = []
        var usedAudio = Set<String>()
        for u in c.units {
            var cards: [[String: Any]] = []
            for card in u.cards {
                var m: [String: Any] = ["id": card.id, "a": card.a, "b": card.b]
                if let ex = card.ex { m["ex"] = ex }
                m["pos"] = card.pos ?? ""
                m["gender"] = card.gender ?? ""
                m["forms"] = card.forms ?? ""
                m["parts"] = card.parts ?? []
                if let l = card.lex, let ld = try? JSONEncoder().encode(l), let lo = try? JSONSerialization.jsonObject(with: ld) { m["lex"] = lo }
                m["mnemonic"] = card.mnemonic ?? ""
                if let a = card.audio, audio[a] != nil { m["audio"] = a; usedAudio.insert(a) }
                if let a = card.exAudio, audio[a] != nil { m["exAudio"] = a; usedAudio.insert(a) }
                drop(&m)
                cards.append(m)
            }
            units.append(["id": u.id, "title": u.title, "cards": cards])
        }
        var tasks: [[String: Any]] = []
        for t in c.tasks ?? [] {
            var m: [String: Any] = ["id": t.id, "type": t.type, "words": t.words]
            m["character"] = t.character ?? ""
            m["unit"] = t.unit ?? ""
            m["prompt"] = t.prompt ?? ""
            m["subject"] = t.subject ?? ""
            m["statement"] = t.statement ?? ""
            if let y = t.yes { m["yes"] = y }
            m["options"] = t.options ?? []
            m["answer"] = t.answer ?? ""
            m["items"] = t.items ?? []
            m["groups"] = t.groups ?? []
            m["itemGroups"] = t.itemGroups ?? []
            m["tip"] = t.tip ?? ""
            m["explanation"] = t.explanation ?? ""
            if let l = t.level { m["level"] = l }
            if let a = t.audio, audio[a] != nil { m["audio"] = a; usedAudio.insert(a) }
            drop(&m)
            tasks.append(m)
        }
        var root: [String: Any] = ["format": formatName, "version": 1, "title": c.title, "subject": c.subj,
                                   "kind": c.kind.rawValue, "color": c.color, "units": units]
        if !tasks.isEmpty { root["tasks"] = tasks }
        let json = (try? JSONSerialization.data(withJSONObject: root, options: [.prettyPrinted, .sortedKeys])) ?? Data("{}".utf8)
        var entries = [ZipEntry(name: "course.json", data: Array(json))]
        for name in usedAudio.sorted() { if let b = audio[name] { entries.append(ZipEntry(name: "audio/" + name, data: b)) } }
        return ZipWriter.write(entries)
    }
}
