import Foundation
import Combine

// ============================================================================
// Kurserstellung aus Fotos und Text (CourseBuilding).
//   1. Lesen: Vision-OCR je Foto (.accurate, de/en/fr/es/it, Sprachkorrektur an, Originalauflösung), Layout-Analyse (Zeilen, Spalten, Überschriften, Listen).
//   2. Verstehen: mit Cloud-Modell mit Bildverständnis (BYOK + Bild-Schalter): Foto + OCR-Text zusammen. Sonst OCR-Text + Text-KI.
//   3. Strukturieren: Text-KI liefert striktes JSON (Einheiten, Karten); kleine lokale Modelle bekommen Stücke von höchstens 25 Zeilen.
//      Ohne KI oder bei Fehlern: regelbasiert (PairParser, Tabellenspalten, Überschriften).
//   4. Anreichern: Beispielsätze, Übersetzung, Eselsbrücke in kleinen Stapeln; Fach, Farbe, Abschnitte.
//   5. Prüfen: Doppelte, fehlende Übersetzung, verdächtige Zeichen, zu lange Karten, unsicheres Lesen → DraftIssue.
// Der Roh-Text der Texterkennung wird dem Nutzer nirgends gezeigt.
// ============================================================================

enum CourseBuildError: LocalizedError {
    case empty
    case nothingRecognized
    case noCards

    var errorDescription: String? {
        switch self {
        case .empty:
            return "Es gibt noch nichts zu lesen. Füge Fotos oder Text hinzu."
        case .nothingRecognized:
            return "Auf den Fotos konnte ich keinen Text erkennen. Fotografiere die Seite bei gutem Licht, gerade von oben, und halte das Handy ruhig."
        case .noCards:
            return "Ich konnte keine Karten daraus bauen. Probiere eine Liste wie „bread – Brot“ oder richte in den Einstellungen eine KI ein, die auch Fließtext versteht."
        }
    }
}

@MainActor
final class CourseBuilder: CourseBuilding {

    enum Limits {
        static let maxPhotos = 20
        static let maxTextChars = 40_000
    }

    private let engines: EngineStore
    private weak var store: AppStore?
    private let content = ContentStore.shared

    init(engines: EngineStore, store: AppStore) {
        self.engines = engines
        self.store = store
    }

    // MARK: Hilfstypen

    /// Eine gelesene Seite (Foto oder Text).
    private struct SourcePage {
        var label: String            // „Seite 2 von 3“ oder „Text“
        var isPhoto: Bool
        var layout: PageLayout
        var material: String         // strukturierter Text fürs Modell
        var image: Data?             // JPEG für Cloud-Bildverständnis
    }

    /// Eigenschaften der Engine, die den Ablauf bestimmen (kleine Modelle bekommen kleinere Aufgaben).
    private struct EngineProfile {
        var small: Bool
        var chunkLines: Int
        var enrichMax: Int
        var enrichBatch: Int
        var timeout: Double
        var enrichInStructure: Bool

        init(_ engine: LLMEngine) {
            switch engine.kind {
            case .gemma3_1b, .qwen3_0_6b, .llama3_2_1b, .qwen2_5_1_5b, .qwen3_1_7b, .llama3_2_3b, .qwen2_5_3b, .phi3_5_mini, .qwen3_4b, .qwen3_8b:
                small = true; chunkLines = 25; enrichMax = 24; enrichBatch = 6; timeout = 240; enrichInStructure = false
            case .apple:
                small = true; chunkLines = 30; enrichMax = 48; enrichBatch = 8; timeout = 120; enrichInStructure = false
            case .byok:
                small = false; chunkLines = 120; enrichMax = 150; enrichBatch = 12; timeout = 120; enrichInStructure = true
            }
        }
    }

    /// Zustand eines Laufs (Referenztyp, damit Hilfsfunktionen ihn über await hinweg fortschreiben können).
    private final class Run {
        var notes: [String] = []
        var units: [CourseJSON.ParsedUnit] = []
        var headings: [String] = []
        var header: [String]? = nil
        var subjects: [String] = []
        var kinds: [CourseKind] = []
        var titles: [String] = []
        var uncertainWords = Set<String>()
        var usedVision = false
        var usedAI = false
        var aiFailures = 0
        var aiDisabled = false
        var analyses: [PageAnalysis] = []
        var cardCount: Int { return units.reduce(0) { $0 + $1.cards.count } }
        func note(_ s: String) { if !notes.contains(s) { notes.append(s) } }
    }

    // MARK: CourseBuilding

    func build(_ inputs: CourseInputs, progress: @escaping (BuildProgress) -> Void) async throws -> CourseDraft {
        let run = Run()
        func report(_ stage: BuildStage, _ fraction: Double, _ message: String) {
            progress(BuildProgress(stage: stage, fraction: min(1, max(0, fraction)), message: message,
                                   foundCards: run.cardCount, foundUnits: run.units.count))
        }

        // Eingaben sammeln und begrenzen.
        let photos = Array(inputs.photos.prefix(Limits.maxPhotos))
        if inputs.photos.count > Limits.maxPhotos { run.note("Es werden nur die ersten \(Limits.maxPhotos) Fotos verarbeitet.") }
        var texts: [String] = []
        for raw in [inputs.text] + inputs.fileTexts {
            let t = PairParser.trimmed(raw)
            if !t.isEmpty { texts.append(String(t.prefix(Limits.maxTextChars))) }
        }
        if photos.isEmpty && texts.isEmpty { throw CourseBuildError.empty }

        // Engines: Bildverständnis nur mit Cloud-Modell; sonst Texterkennung + Text-KI.
        let visionEngine: LLMEngine? = photos.isEmpty ? nil : engines.visionEngine()
        let textEngine: LLMEngine? = visionEngine ?? engines.currentEngine() ?? engines.bestAvailableEngine()
        if !photos.isEmpty && visionEngine == nil {
            run.note("Bildverständnis braucht ein Cloud-Modell (Claude, GPT oder Gemini). Auf dem Gerät gibt es nur Texterkennung; bei Handschrift kann sie danebenliegen.")
        }
        if textEngine == nil {
            run.note("Es ist keine KI eingerichtet. Die Karten entstehen nur aus der Struktur des Textes, ohne Beispielsätze und Eselsbrücken. Richte in den Einstellungen eine KI ein, dann wird es besser.")
        }

        // ---------------------------------------------------------------- 1. Lesen
        report(.reading, 0.02, photos.isEmpty ? "Text wird gelesen …" : "Seite 1 von \(photos.count) wird gelesen …")
        var pages: [SourcePage] = []
        for (i, data) in photos.enumerated() {
            try Task.checkCancellation()
            let label = photos.count == 1 ? "Foto" : "Seite \(i + 1) von \(photos.count)"
            let base = 0.02 + 0.18 * Double(i) / Double(photos.count)
            let step = 0.18 / Double(photos.count)
            // v3: zwei Lesungen (Original mit Sprachkorrektur, aufbereitetes Bild ohne), dann Abgleich
            let langs = Self.ocrLanguages(subject: inputs.subjectHint)
            report(.reading, base, "\(label): Lesung 1 von 2 …")
            let resultA = await OCRReader.read(photo: data, languages: langs, languageCorrection: inputs.subjectHint != "la")
            try Task.checkCancellation()
            report(.reading, base + step * 0.4, "\(label): Lesung 2 von 2 (Bild aufbereitet) …")
            let resultB = await OCRReader.read(photo: data, languages: langs, languageCorrection: false, enhanced: true)
            report(.reading, base + step * 0.8, "\(label): Analyse 1–3 (Aufbau, Sprachen, Inhalt) …")
            let merged = OCRConsensus.merge(resultA?.layout ?? PageLayout(), resultB?.layout ?? PageLayout())
            var analysis = PageAnalyzer.analyze(label: label, merge: merged)
            analysis.aiCheck = visionEngine != nil ? "Analyse 4: KI sieht das Foto selbst an" : (textEngine != nil ? "Analyse 4: KI prüft die Lesung" : "Analyse 4: ohne KI")
            run.analyses.append(analysis)
            if merged.agreement < 0.7 && !merged.layout.lines.isEmpty {
                run.note("\(label): Die beiden Lesungen weichen oft voneinander ab (\(Int((merged.agreement * 100).rounded())) % gleich). Prüfe die markierten Wörter.")
            }
            let result: OCRReader.PageResult? = (resultA == nil && resultB == nil) ? nil : OCRReader.PageResult(layout: merged.layout, observationCount: merged.layout.lines.count)
            let layout = result?.layout ?? PageLayout()
            let image: Data? = visionEngine != nil ? PhotoPrep.jpeg(data, maxSide: 1800, quality: 0.8) : nil
            if result == nil {
                run.note("\(label) konnte nicht gelesen werden (Bild beschädigt?).")
            } else if layout.lines.isEmpty && visionEngine == nil {
                run.note("Auf \(label) wurde kein Text erkannt.")
            } else if layout.averageConfidence < 0.6 && !layout.lines.isEmpty {
                run.note("\(label): Die Texterkennung war unsicher (Handschrift oder schwaches Licht?). Prüfe die Karten dort besonders genau.")
            }
            run.uncertainWords.formUnion(layout.lowConfidenceWords)
            pages.append(SourcePage(label: label, isPhoto: true, layout: layout, material: OCRLayout.structuredText(layout), image: image))
            // Laufende Zählung für die Anzeige: so viele Paare würde die Regel-Zerlegung schon finden.
            run.units = RuleCourse.units(from: pages.map { $0.layout }).units
        }
        run.units = []
        for (j, t) in texts.enumerated() {
            let label = texts.count == 1 ? "Text" : "Text \(j + 1)"
            pages.append(SourcePage(label: label, isPhoto: false, layout: OCRLayout.layout(fromPlainText: t),
                                    material: t, image: nil))
        }
        try Task.checkCancellation()
        if pages.allSatisfy({ $0.material.isEmpty && $0.image == nil }) { throw CourseBuildError.nothingRecognized }

        // ---------------------------------------------------------------- 2./3. Verstehen und Strukturieren
        let level = inputs.level.isEmpty ? (store?.profile.level ?? "") : inputs.level
        let hintName: String? = inputs.subjectHint.map { content.subject(id: $0).name }
        for (idx, page) in pages.enumerated() {
            try Task.checkCancellation()
            let lo = 0.22 + 0.4 * Double(idx) / Double(pages.count)
            let hi = 0.22 + 0.4 * Double(idx + 1) / Double(pages.count)
            report(.understanding, lo, "\(page.label) wird sortiert …")
            let ruleOut = RuleCourse.units(from: [page.layout])
            run.headings += page.layout.lines.filter { $0.kind == .heading }.map { $0.text }
            if run.header == nil { run.header = page.layout.header }

            var parsed: CourseJSON.ParsedCourse? = nil
            if !run.aiDisabled {
                if let v = visionEngine, page.image != nil {
                    parsed = try await structure(engine: v, run: run, material: page.material, label: page.label, image: page.image,
                                                 level: level, hint: hintName, title: inputs.title)
                    if parsed != nil { run.usedVision = true }
                }
                if parsed == nil, let e = textEngine, !page.material.isEmpty, !run.aiDisabled {
                    parsed = try await structureInChunks(engine: e, run: run, page: page, level: level, hint: hintName, title: inputs.title)
                }
            }

            if let p = parsed {
                run.usedAI = true
                run.subjects += p.subject.map { [$0] } ?? []
                run.kinds += p.kind.map { [$0] } ?? []
                run.titles += p.title.map { [$0] } ?? []
                var units = p.units
                // Abgleich bei Tabellen: hat die KI viel weniger gefunden als die Spalten hergeben, fehlende Zeilen ergänzen.
                if page.layout.isTable && ruleOut.cardCount >= 8 && Double(p.cardCount) < 0.6 * Double(ruleOut.cardCount) {
                    var have = Set<String>()
                    for u in units { for c in u.cards { have.insert(CourseReview.dedupeKey(c.a)); have.insert(CourseReview.dedupeKey(c.b)) } }
                    let missing = ruleOut.units.flatMap { $0.cards }.filter { !have.contains(CourseReview.dedupeKey($0.a)) && !have.contains(CourseReview.dedupeKey($0.b)) }
                    if !missing.isEmpty {
                        units.append(CourseJSON.ParsedUnit(title: "Weitere Wörter", cards: missing))
                        run.note("\(page.label): Die KI hat Zeilen ausgelassen. \(missing.count) Einträge wurden aus der Tabelle ergänzt.")
                    }
                }
                run.units += units
            } else if ruleOut.cardCount > 0 {
                run.units += ruleOut.units
                if (textEngine != nil || visionEngine != nil) && !run.aiDisabled {
                    run.note("\(page.label): Die KI hat nicht geantwortet. Die Karten dort stammen aus der Struktur des Textes, ohne Beispielsätze.")
                }
            } else if !page.material.isEmpty {
                run.note("\(page.label): Ich habe keine Wortpaare erkannt. Mit einer KI klappt das auch bei Fließtext.")
            }
            report(.understanding, hi, "\(page.label) ist fertig.")
        }
        try Task.checkCancellation()
        if run.cardCount == 0 {
            throw (run.units.isEmpty && pages.allSatisfy({ $0.material.isEmpty })) ? CourseBuildError.nothingRecognized : CourseBuildError.noCards
        }

        // ---------------------------------------------------------------- Zusammenbau
        report(.structuring, 0.64, "Einheiten werden gebaut …")
        run.units = mergeSameTitle(run.units)
        let assembled = CourseAssembler.assemble(
            units: run.units,
            aiSubject: majority(run.subjects),
            aiKind: majorityKind(run.kinds),
            aiTitle: run.titles.first,
            headings: run.headings,
            header: run.header,
            inputs: inputs,
            profileSubjects: store?.profile.subjects ?? [],
            usedAI: run.usedAI,
            fromPhotos: !photos.isEmpty,
            content: content)
        var course = assembled.course
        for n in assembled.notes { run.note(n) }
        run.units = course.units.map { u in
            CourseJSON.ParsedUnit(title: u.title, cards: u.cards.map { CourseJSON.ParsedCard(a: $0.a, b: $0.b) })
        }
        let unitWord = course.units.count == 1 ? "Eine Einheit" : "\(course.units.count) Einheiten"
        report(.structuring, 0.7, "\(unitWord) mit \(run.cardCount) Karten")

        // ---------------------------------------------------------------- 4. Anreichern
        if let e = textEngine, !run.aiDisabled {
            let profile = EngineProfile(e)
            try await enrich(&course, engine: e, profile: profile, run: run, level: level, report: report)
        }

        // ---------------------------------------------------------------- 4b. Info-Tabelle (v3)
        try Task.checkCancellation()
        report(.enriching, 0.88, "Info-Tabelle wird gebaut …")
        var protocolLines = run.analyses.map { $0.summary }
        if photos.isEmpty { protocolLines.append("Nur Text: keine Lesung nötig.") }
        var table = InfoTableBuilder.fromCourse(course, subjectName: content.subject(id: course.subj).name, analysis: protocolLines)
        if let e = textEngine, !run.aiDisabled, !table.rows.isEmpty {
            let profile = EngineProfile(e)
            let briefing = PageAnalyzer.briefing(run.analyses)
            let source = pages.map { $0.material }.joined(separator: "\n")
            var offset = 0
            var fixed = 0
            while offset < table.rows.count {
                try Task.checkCancellation()
                let chunk = Array(table.rows[offset..<min(table.rows.count, offset + 40)])
                report(.enriching, 0.88 + 0.04 * Double(offset) / Double(table.rows.count), "Info-Tabelle: Zeile \(offset + 1) bis \(offset + chunk.count) …")
                let msgs = InfoTableBuilder.prompt(rows: chunk, subjectName: content.subject(id: course.subj).name, subject: course.subj,
                                                   briefing: briefing, sourceText: offset == 0 ? source : "")
                do {
                    let reply = try await AITimeout.run(seconds: profile.timeout) { try await e.generate(msgs, maxTokens: min(5000, 200 + chunk.count * 70)) }
                    fixed += InfoTableBuilder.apply(reply: reply, to: &table, offset: offset, count: chunk.count)
                    table.madeByAI = true
                } catch is CancellationError {
                    throw CancellationError()
                } catch {
                    run.note("Die Info-Tabelle ist nur teilweise von der KI geprüft (\(error.localizedDescription)).")
                    break
                }
                offset += chunk.count
            }
            if fixed > 0 { run.note("Die KI hat \(fixed) Lesefehler in der Tabelle verbessert.") }
        }
        InfoTableBuilder.applyToCards(table, course: &course)
        course.info = table

        // ---------------------------------------------------------------- 5. Prüfen
        try Task.checkCancellation()
        report(.checking, 0.93, "Karten werden geprüft …")
        let issues = CourseReview.issues(in: course, uncertainWords: run.uncertainWords)
        if issues.count >= CourseReview.maxIssues { run.note("Es gibt sehr viele Hinweise. Zeige ich nur die ersten \(CourseReview.maxIssues).") }

        let totalCards = course.units.reduce(0) { $0 + $1.cards.count }
        let unitsText = course.units.count == 1 ? "1 Einheit" : "\(course.units.count) Einheiten"
        report(.done, 1.0, "Fertig: \(totalCards) Karten in \(unitsText).")
        return CourseDraft(course: course, issues: issues, usedVisionModel: run.usedVision, notes: run.notes)
    }

    /// Erkennungssprachen: Fachsprache zuerst, Deutsch immer dabei.
    static func ocrLanguages(subject: String?) -> [String] {
        let first: String?
        switch subject {
        case "en": first = "en-GB"
        case "fr": first = "fr-FR"
        case "es": first = "es-ES"
        case "it": first = "it-IT"
        case "la": first = "it-IT"      // Vision kennt kein Latein; Italienisch liest lateinische Wörter am besten
        default: first = nil
        }
        var out = OCRReader.defaultLanguages
        if let f = first { out.removeAll { $0 == f }; out.insert(f, at: 0) }
        return out
    }

    /// Prüft einen (bearbeiteten) Kurs erneut. Mit KI werden für fehlende Übersetzungen Vorschläge gemacht.
    func review(_ course: Course) async -> [DraftIssue] {
        var issues = CourseReview.issues(in: course)
        guard course.kind == .vocab, let engine = engines.currentEngine() ?? engines.bestAvailableEngine() else { return issues }
        let missingIDs = issues.filter { $0.kind == .missingTranslation }.map { $0.cardID }.prefix(12)
        if missingIDs.isEmpty { return issues }
        var items: [(index: Int, card: Card)] = []
        for (n, id) in missingIDs.enumerated() {
            for u in course.units { if let c = u.cards.first(where: { $0.id == id }) { items.append((n, c)) } }
        }
        let name = content.subject(id: course.subj).name
        let profile = EngineProfile(engine)
        let messages = CoursePrompts.translations(items: items, subjectName: name)
        do {
            let reply = try await AITimeout.run(seconds: profile.timeout) { try await engine.generate(messages, maxTokens: 600) }
            let found = CourseJSON.parseTranslations(reply)
            for (n, item) in items.enumerated() {
                guard let b = found[n], let at = issues.firstIndex(where: { $0.cardID == item.card.id && $0.kind == .missingTranslation }) else { continue }
                var c = item.card
                c.b = b
                issues[at].suggestion = c
                issues[at].message += " Vorschlag: „\(b)“."
            }
        } catch {
            // Ohne KI-Antwort bleiben die Hinweise ohne Vorschlag.
        }
        return issues
    }

    /// Nur Text aus Bildern lesen („Text aus Foto einfügen“). Zeilen im Format „Begriff – Bedeutung“, Überschriften als eigene Zeile.
    func recognizeText(in photos: [Data]) async -> String {
        var blocks: [String] = []
        for data in photos.prefix(Limits.maxPhotos) {
            if Task.isCancelled { break }
            guard let result = await OCRReader.read(photo: data) else { continue }
            var lines: [String] = []
            for line in result.layout.lines {
                if line.gapBefore && !lines.isEmpty { lines.append("") }
                switch line.kind {
                case .heading: lines.append(line.text)
                case .table:
                    let filled = line.cells.filter { !$0.isEmpty }
                    lines.append(filled.joined(separator: " – "))
                default: lines.append(line.text.replacingOccurrences(of: "\t", with: " – "))
                }
            }
            let block = lines.joined(separator: "\n")
            if !PairParser.trimmed(block).isEmpty { blocks.append(block) }
        }
        return blocks.joined(separator: "\n\n")
    }

    // MARK: KI: Struktur

    /// Ein Aufruf der KI für Material (optional mit Bild). nil, wenn die Antwort auch nach einem zweiten Versuch kein JSON war.
    /// Wirft nur bei Abbruch; andere Fehler werden gezählt (nach zwei Fehlern in Folge ist die KI für den Rest des Laufs aus).
    private func structure(engine: LLMEngine, run: Run, material: String, label: String, image: Data?,
                           level: String, hint: String?, title: String?) async throws -> CourseJSON.ParsedCourse? {
        let profile = EngineProfile(engine)
        var messages = CoursePrompts.structure(pageLabel: label, material: material, withImage: image != nil, small: profile.small,
                                               enrich: profile.enrichInStructure, level: level, subjectHint: hint, titleHint: title)
        if let img = image, messages.count >= 2 { messages[1].images = [img] }
        let lineCount = max(image != nil ? 40 : 1, material.split(separator: "\n").count)
        let maxTokens = min(6000, max(700, 250 + lineCount * (profile.enrichInStructure ? 90 : 32)))
        do {
            var reply = try await AITimeout.run(seconds: profile.timeout) { try await engine.generate(messages, maxTokens: maxTokens) }
            var parsed = CourseJSON.parseCourse(reply)
            if parsed == nil {
                try Task.checkCancellation()
                let again = CoursePrompts.retry(previous: messages, reply: reply)
                reply = try await AITimeout.run(seconds: profile.timeout) { try await engine.generate(again, maxTokens: maxTokens) }
                parsed = CourseJSON.parseCourse(reply)
            }
            if parsed != nil { run.aiFailures = 0 } else { registerFailure(run, "Die Antwort der KI war nicht lesbar.") }
            return parsed
        } catch is CancellationError {
            throw CancellationError()
        } catch {
            registerFailure(run, error.localizedDescription)
            return nil
        }
    }

    private func registerFailure(_ run: Run, _ message: String) {
        run.aiFailures += 1
        if run.aiFailures >= 2 {
            run.aiDisabled = true
            run.note("Die KI hat zweimal hintereinander nicht geantwortet (\(message)). Der Rest ist ohne KI gebaut.")
        }
    }

    /// Lange Seiten in Stücke teilen (kleine Modelle: höchstens 25 Zeilen) und jedes Stück einzeln an die KI geben.
    /// Scheitert ein Stück, wird es regelbasiert zerlegt. nil nur, wenn kein Stück ein Ergebnis hatte.
    private func structureInChunks(engine: LLMEngine, run: Run, page: SourcePage, level: String, hint: String?, title: String?) async throws -> CourseJSON.ParsedCourse? {
        let profile = EngineProfile(engine)
        let chunks = Self.chunk(page.material, maxLines: profile.chunkLines)
        var merged = CourseJSON.ParsedCourse()
        var any = false
        for (i, text) in chunks.enumerated() {
            try Task.checkCancellation()
            let label = chunks.count > 1 ? "\(page.label), Teil \(i + 1) von \(chunks.count)" : page.label
            var piece: CourseJSON.ParsedCourse? = nil
            if !run.aiDisabled {
                piece = try await structure(engine: engine, run: run, material: text, label: label, image: nil, level: level, hint: hint, title: title)
            }
            if piece == nil {
                let rule = RuleCourse.units(fromStructured: text)
                if rule.cardCount > 0 {
                    piece = CourseJSON.ParsedCourse(units: rule.units)
                    run.note("\(label): Die KI hat nicht geantwortet. Dieser Teil ist ohne KI zerlegt.")
                }
            } else {
                any = true
            }
            guard let p = piece else { continue }
            if merged.subject == nil { merged.subject = p.subject }
            if merged.kind == nil { merged.kind = p.kind }
            if merged.title == nil { merged.title = p.title }
            merged.units += p.units
        }
        return any ? merged : nil
    }

    /// Teilt strukturierten Text in Stücke von höchstens `maxLines` nicht leeren Zeilen. Geschnitten wird bevorzugt vor Überschriften und Leerzeilen.
    static func chunk(_ material: String, maxLines: Int) -> [String] {
        let lines = material.components(separatedBy: "\n")
        let limit = max(5, maxLines)
        var out: [String] = []
        var current: [String] = []
        var count = 0
        for line in lines {
            let isBlank = PairParser.trimmed(line).isEmpty
            let isHeading = line.hasPrefix("# ")
            let softLimit = count >= limit
            let hardLimit = count >= Int(Double(limit) * 1.3)
            if !current.isEmpty && ((softLimit && (isHeading || isBlank)) || hardLimit) {
                out.append(current.joined(separator: "\n"))
                current = []
                count = 0
            }
            if isBlank && current.isEmpty { continue }
            current.append(line)
            if !isBlank { count += 1 }
        }
        if !current.isEmpty { out.append(current.joined(separator: "\n")) }
        return out.isEmpty ? [material] : out
    }

    // MARK: KI: Anreicherung

    /// Beispielsatz + Übersetzung (Vokabeln) und Eselsbrücke in kleinen Stapeln ergänzen. Fehler brechen nur diese Stufe ab.
    private func enrich(_ course: inout Course, engine: LLMEngine, profile: EngineProfile, run: Run, level: String,
                        report: (BuildStage, Double, String) -> Void) async throws {
        // Kandidaten: Karten ohne Beispielsatz (Vokabeln) bzw. ohne Eselsbrücke (Wissenskarten, nur große Modelle).
        var targets: [(unit: Int, card: Int)] = []
        for (ui, u) in course.units.enumerated() {
            for (ci, c) in u.cards.enumerated() {
                if course.kind == .vocab {
                    if c.ex == nil { targets.append((ui, ci)) }
                } else if !profile.small && c.mnemonic == nil {
                    targets.append((ui, ci))
                }
            }
        }
        if targets.isEmpty { return }
        if targets.count > profile.enrichMax {
            targets = Array(targets.prefix(profile.enrichMax))
            run.note("Beispielsätze und Eselsbrücken gibt es zunächst für die ersten \(profile.enrichMax) Karten. Den Rest kann die KI später in der Lektion ergänzen.")
        }
        let subjectName = content.subject(id: course.subj).name
        var done = 0
        var failures = 0
        var start = 0
        while start < targets.count {
            try Task.checkCancellation()
            let batch = Array(targets[start..<min(targets.count, start + profile.enrichBatch)])
            start += profile.enrichBatch
            report(.enriching, 0.72 + 0.2 * Double(done) / Double(targets.count), "Beispielsätze und Eselsbrücken (\(done) von \(targets.count)) …")
            var items: [(index: Int, card: Card)] = []
            for (n, t) in batch.enumerated() { items.append((n, course.units[t.unit].cards[t.card])) }
            let messages = CoursePrompts.enrichment(items: items, subjectName: subjectName, kind: course.kind, level: level)
            let tokenLimit = 160 * items.count + 200
            do {
                let reply = try await AITimeout.run(seconds: profile.timeout) { try await engine.generate(messages, maxTokens: tokenLimit) }
                let found = CourseJSON.parseEnrichment(reply)
                for (n, t) in batch.enumerated() {
                    guard let e = found[n] else { continue }
                    var card = course.units[t.unit].cards[t.card]
                    if course.kind == .vocab, Self.acceptExample(e.example, e.exampleTranslation, for: card) {
                        card.ex = [e.example, e.exampleTranslation]
                    }
                    let m = Self.cleanMnemonic(e.mnemonic, for: card)
                    if !m.isEmpty { card.mnemonic = m }
                    course.units[t.unit].cards[t.card] = card
                }
                failures = 0
            } catch is CancellationError {
                throw CancellationError()
            } catch {
                failures += 1
                if failures >= 2 {
                    run.note("Beispielsätze konnten nicht ergänzt werden (\(error.localizedDescription)). Du kannst sie später in der Lektion von der KI holen.")
                    return
                }
            }
            done += batch.count
        }
    }

    /// Beispielsatz nur übernehmen, wenn er zum Wort passt (enthält es) und eine Übersetzung hat.
    static func acceptExample(_ ex: String, _ tr: String, for card: Card) -> Bool {
        let e = CourseJSON.clean(ex)
        let t = CourseJSON.clean(tr)
        if e.isEmpty || t.isEmpty || e.count > 140 || t.count > 160 { return false }
        if AnswerJudge.norm(e) == AnswerJudge.norm(card.a) { return false }
        let low = e.lowercased()
        let stem = LessonBuilder.stemOf(card.a).lowercased()
        return (!stem.isEmpty && low.contains(stem)) || low.contains(card.a.lowercased())
    }

    static func cleanMnemonic(_ raw: String, for card: Card) -> String {
        var m = CourseJSON.clean(raw)
        m = m.trimmingCharacters(in: CharacterSet(charactersIn: "\"„“”'’‘ "))
        if m.isEmpty || m.count > 160 { return "" }
        let n = AnswerJudge.norm(m)
        if n == AnswerJudge.norm(card.a) || n == AnswerJudge.norm(card.b) { return "" }
        return m
    }

    // MARK: Hilfen

    /// Direkt aufeinanderfolgende Einheiten mit gleichem Titel (z. B. von mehreren Seiten oder Stücken) zusammenlegen.
    private func mergeSameTitle(_ units: [CourseJSON.ParsedUnit]) -> [CourseJSON.ParsedUnit] {
        var out: [CourseJSON.ParsedUnit] = []
        for u in units {
            let key = AnswerJudge.norm(u.title)
            if let last = out.last, !key.isEmpty, AnswerJudge.norm(last.title) == key {
                out[out.count - 1].cards += u.cards
            } else {
                out.append(u)
            }
        }
        return out
    }

    private func majority(_ values: [String]) -> String? {
        var counts: [String: Int] = [:]
        for v in values where !v.isEmpty { counts[v, default: 0] += 1 }
        return counts.max(by: { $0.value < $1.value })?.key
    }

    private func majorityKind(_ values: [CourseKind]) -> CourseKind? {
        let v = values.filter { $0 == .vocab }.count
        let q = values.count - v
        if values.isEmpty { return nil }
        return v >= q ? .vocab : .qa
    }
}
