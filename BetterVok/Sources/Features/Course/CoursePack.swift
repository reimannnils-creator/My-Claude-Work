import Foundation

// ============================================================================
// Kurs-Dateien: {kursname}.content.bettervok und {kursname}.lesson.bettervok
// Beide sind umbenannte ZIP-Dateien mit manifest.json (Infos über den Kurs).
//
//  .content.bettervok  nur das, was man lernen soll:
//      manifest.json   {"format":"bettervok","type":"content","version":1,"title","language","color"}
//      content.json    {"units":[{"title","entries":[ Wort … ]}]}   Wort = Lexeme (siehe Lexicon.swift) + id, ex, mnemonic
//
//  .lesson.bettervok   ein ganzer Kurs: Wortschatz + fertige Aufgaben + Figuren + Antworten + Sprachdateien
//      manifest.json   wie oben, type "lesson", optional "formTasks": true (die App ergänzt Formen-Aufgaben aus dem Wortschatz)
//      content.json    wie oben
//      lesson.json     {"tasks":[ … ]}  Aufgaben wie in AuthoredTask (words = ids aus content.json, character, tip, answer, audio …)
//      audio/<name>    Sprachdateien (mp3, m4a, wav, aac)
//
// Beim Import bekommen Kurs, Einheiten und Wörter neue Kennungen. Ungültige Wörter und Aufgaben werden übersprungen und gemeldet.
// Reine Logik ohne Oberfläche, läuft im Linux-Test.
// ============================================================================

enum CoursePack {
    static let formatName = "bettervok"
    static let contentSuffix = ".content.bettervok"
    static let lessonSuffix = ".lesson.bettervok"

    enum Kind: String { case content, lesson }

    /// Dateiname ohne Sonderzeichen, mit der richtigen Endung.
    static func fileName(title: String, kind: Kind) -> String {
        let allowed = Set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789äöüÄÖÜß -_")
        var base = String(title.map { allowed.contains($0) ? $0 : " " }).split(separator: " ").joined(separator: " ")
        if base.isEmpty { base = "Kurs" }
        if base.count > 40 { base = String(base.prefix(40)) }
        return base + (kind == .content ? contentSuffix : lessonSuffix)
    }

    /// Ist der Dateiname eine unserer Kurs-Dateien?
    static func packKind(ofFileName n: String) -> Kind? {
        let l = n.lowercased()
        if l.hasSuffix(contentSuffix) { return .content }
        if l.hasSuffix(lessonSuffix) { return .lesson }
        return nil
    }

    private static func str(_ v: Any?) -> String? {
        if let s = v as? String { let t = s.trimmingCharacters(in: .whitespacesAndNewlines); return t.isEmpty ? nil : t }
        return nil
    }

    // MARK: Lesen

    static func read(_ bytes: [UInt8], fileName: String? = nil) -> (result: CourseZipResult?, kind: Kind?, error: String?) {
        let entries: [ZipEntry]
        do { entries = try ZipReader.read(bytes) } catch { return (nil, nil, (error as? LocalizedError)?.errorDescription ?? "Die Datei lässt sich nicht lesen.") }
        func find(_ name: String) -> (ZipEntry, String)? {
            if let e = entries.first(where: { $0.name == name }) { return (e, "") }
            if let e = entries.first(where: { $0.name.hasSuffix("/" + name) && $0.name.split(separator: "/").count == 2 }) {
                return (e, String(e.name.dropLast(name.count)))
            }
            return nil
        }
        func json(_ e: ZipEntry) -> [String: Any]? { return try? JSONSerialization.jsonObject(with: Data(e.data)) as? [String: Any] }

        guard let (me, prefix) = find("manifest.json"), let manifest = json(me) else {
            return (nil, nil, "In der Datei fehlen die Kurs-Infos.")
        }
        if let f = str(manifest["format"]), f != formatName { return (nil, nil, "Das ist keine Kurs-Datei von better/vok.") }
        let declared = str(manifest["type"]).flatMap { Kind(rawValue: $0.lowercased()) }
        let kind = declared ?? fileName.flatMap { packKind(ofFileName: $0) } ?? (find("lesson.json") != nil ? .lesson : .content)
        guard let title = str(manifest["title"]) else { return (nil, kind, "Dem Kurs fehlt der Titel.") }
        guard let (ce, _) = find("content.json"), let content = json(ce) else { return (nil, kind, "In der Datei fehlt der Wortschatz.") }
        guard let unitList = content["units"] as? [[String: Any]], !unitList.isEmpty else { return (nil, kind, "Der Wortschatz ist leer.") }

        let lang = (str(manifest["language"]) ?? str(manifest["subject"]) ?? "xx").lowercased()
        var warnings: [String] = []
        let isLanguage = LexiconSpec.languages.contains(where: { $0.id == lang })

        // Wörter prüfen und in die Kartenform übersetzen
        var units: [[String: Any]] = []
        var seen = Set<String>()
        var total = 0
        var skipped = 0
        for (ui, u) in unitList.enumerated() {
            guard let list = u["entries"] as? [[String: Any]] else { continue }
            var cards: [[String: Any]] = []
            for (ei, e) in list.enumerated() {
                var d = e
                // Wissens-Kurse: term + meaning
                if let term = str(d["term"]), d["pos"] == nil { d["pos"] = "other"; d["word"] = term }
                if let m = d["meaning"] as? String { d["meaning"] = [m] }
                let id = str(d["id"]) ?? "u\(ui)e\(ei)"
                guard JSONSerialization.isValidJSONObject(d), let data = try? JSONSerialization.data(withJSONObject: d),
                      let lex = try? JSONDecoder().decode(Lexeme.self, from: data) else {
                    warnings.append("Wort \(id) übersprungen: die Angaben sind nicht lesbar."); skipped += 1; continue
                }
                if !seen.insert(id).inserted { warnings.append("Wort-ID „\(id)“ kommt doppelt vor, das zweite wurde übersprungen."); skipped += 1; continue }
                let langForCheck = isLanguage ? lang : "xx"
                if let p = LexiconSpec.problem(lex, id: id, lang: langForCheck) { warnings.append(p + " Das Wort wurde übersprungen."); skipped += 1; continue }
                total += 1
                if total > CourseZip.maxCards { return (nil, kind, "Das sind mehr als \(CourseZip.maxCards) Wörter. Teile den Kurs auf.") }
                let card = LexiconSpec.card(id: id, lex, lang: langForCheck)
                var m: [String: Any] = ["id": id, "a": card.a, "b": card.b]
                if let p = card.pos { m["pos"] = p }
                if let g = card.gender { m["gender"] = g }
                if let f = card.forms { m["forms"] = f }
                if let p = card.parts { m["parts"] = p }
                if let ld = try? JSONEncoder().encode(lex), let lo = try? JSONSerialization.jsonObject(with: ld) { m["lex"] = lo }
                if let ex = d["ex"] as? [Any] { m["ex"] = ex }
                if let mn = str(d["mnemonic"]) { m["mnemonic"] = mn }
                if let a = str(d["audio"]) { m["audio"] = a }
                if let a = str(d["exAudio"]) { m["exAudio"] = a }
                cards.append(m)
            }
            if !cards.isEmpty { units.append(["title": str(u["title"]) ?? "Einheit \(ui + 1)", "cards": cards]) }
        }
        if units.isEmpty { return (nil, kind, "Im Wortschatz gibt es keine gültigen Wörter.") }

        // Zusammenbauen im gemeinsamen Kursformat (Sprachdateien, Aufgaben, neue Kennungen übernimmt CourseZip.build)
        var d: [String: Any] = ["title": title, "subject": lang, "units": units]
        if let c = str(manifest["color"]) { d["color"] = c }
        if !isLanguage { d["kind"] = "qa" }
        var lessonTasks: [[String: Any]] = []
        if kind == .lesson, let (le, _) = find("lesson.json"), let lesson = json(le) {
            lessonTasks = (lesson["tasks"] as? [[String: Any]]) ?? []
            if !lessonTasks.isEmpty { d["tasks"] = lessonTasks }
        }
        // Sprachdateien: build() sucht sie unter prefix + "audio/"
        let r = CourseZip.build(d, entries: entries, prefix: prefix)
        guard var res = r.result else { return (nil, kind, r.error ?? "Der Kurs lässt sich nicht lesen.") }
        res.warnings = warnings + res.warnings
        if skipped > 0 { res.warnings.append("\(skipped) Wörter wurden übersprungen.") }

        // Formen-Aufgaben aus dem Wortschatz: bei .content immer, bei .lesson auf Wunsch (formTasks)
        let wantForms = kind == .content || (manifest["formTasks"] as? Bool) == true
        if wantForms && isLanguage {
            let cards = res.course.units.flatMap { $0.cards }
            let unitOf: [String: String] = Dictionary(uniqueKeysWithValues: res.course.units.flatMap { u in u.cards.map { ($0.id, u.id) } })
            let character = CharacterKind.forSubject(lang).rawValue
            let extra = LexiconTasks.make(cards: cards, lang: lang, character: character, unitFor: { unitOf[$0] })
            var all = res.course.tasks ?? []
            all.append(contentsOf: extra.prefix(max(0, AuthoredTasks.maxTasks - all.count)))
            res.course.tasks = all.isEmpty ? nil : all
        }
        return (res, kind, nil)
    }

    // MARK: Schreiben

    static func write(_ c: Course, kind: Kind, audio: [String: [UInt8]]) -> [UInt8] {
        let lang = c.subj
        var units: [[String: Any]] = []
        var usedAudio = Set<String>()
        for u in c.units {
            var list: [[String: Any]] = []
            for card in u.cards {
                var lex = card.lex ?? Lexeme(pos: "other", meaning: [card.b], word: card.a)
                if card.lex == nil { lex.meaning = [card.b] }
                var m: [String: Any] = [:]
                if let ld = try? JSONEncoder().encode(lex), let lo = try? JSONSerialization.jsonObject(with: ld) as? [String: Any] { m = lo }
                m["id"] = card.id
                if let ex = card.ex, !ex.isEmpty { m["ex"] = ex }
                if let mn = card.mnemonic, !mn.isEmpty { m["mnemonic"] = mn }
                if kind == .lesson {
                    if let a = card.audio, audio[a] != nil { m["audio"] = a; usedAudio.insert(a) }
                    if let a = card.exAudio, audio[a] != nil { m["exAudio"] = a; usedAudio.insert(a) }
                }
                list.append(m)
            }
            units.append(["title": u.title, "entries": list])
        }
        var manifest: [String: Any] = ["format": formatName, "type": kind.rawValue, "version": 1, "title": c.title,
                                       "language": lang, "color": c.color]
        manifest["count"] = c.units.reduce(0) { $0 + $1.cards.count }
        func enc(_ o: Any) -> [UInt8] {
            return Array((try? JSONSerialization.data(withJSONObject: o, options: [.prettyPrinted, .sortedKeys])) ?? Data("{}".utf8))
        }
        var entries: [ZipEntry] = []
        entries.append(ZipEntry(name: "manifest.json", data: enc(manifest)))
        entries.append(ZipEntry(name: "content.json", data: enc(["units": units])))
        if kind == .lesson {
            // Aufgaben im selben Aufbau wie im Kurs-Export (ohne die selbst erzeugten Formen-Aufgaben)
            var tasks: [[String: Any]] = []
            for t in c.tasks ?? [] where !t.id.hasPrefix("lx-") {
                var m: [String: Any] = ["id": t.id, "type": t.type, "words": t.words]
                func put(_ k: String, _ v: String?) { if let v = v, !v.isEmpty { m[k] = v } }
                func putList(_ k: String, _ v: [String]?) { if let v = v, !v.isEmpty { m[k] = v } }
                put("character", t.character); put("unit", t.unit); put("prompt", t.prompt); put("subject", t.subject)
                put("statement", t.statement); put("answer", t.answer); put("tip", t.tip); put("explanation", t.explanation)
                if let y = t.yes { m["yes"] = y }
                putList("options", t.options); putList("items", t.items); putList("groups", t.groups); putList("itemGroups", t.itemGroups)
                if let l = t.level { m["level"] = l }
                if let a = t.audio, audio[a] != nil { m["audio"] = a; usedAudio.insert(a) }
                tasks.append(m)
            }
            entries.append(ZipEntry(name: "lesson.json", data: enc(["tasks": tasks])))
            for name in usedAudio.sorted() { if let b = audio[name] { entries.append(ZipEntry(name: "audio/" + name, data: b)) } }
        }
        return ZipWriter.write(entries)
    }
}
