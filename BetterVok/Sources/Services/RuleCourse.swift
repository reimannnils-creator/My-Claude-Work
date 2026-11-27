import Foundation

// ============================================================================
// Regelbasierter Kursbau ohne KI: aus dem Layout (oder strukturiertem Text) werden Paare und Einheiten.
// Überschriften beginnen eine neue Einheit, sonst wird nach Kartenzahl geteilt (etwa 8 bis 12 Karten je Einheit).
// ============================================================================

enum RuleCourse {

    struct Output {
        var units: [CourseJSON.ParsedUnit] = []
        var skipped = 0
        /// Tabellenkopf („Englisch | Deutsch“), falls eine Seite einen hatte.
        var header: [String]? = nil
        var cardCount: Int { return units.reduce(0) { $0 + $1.cards.count } }
    }

    /// Größe, ab der eine Einheit geteilt wird, und Mindestgröße, unter der sie mit der Nachbarin verschmilzt.
    static let maxUnitSize = 14
    static let minUnitSize = 4

    // MARK: Aus Seiten-Layouts

    static func units(from pages: [PageLayout]) -> Output {
        var out = Output()
        var sections: [(title: String, cards: [CourseJSON.ParsedCard])] = []
        var title = ""
        var current: [CourseJSON.ParsedCard] = []

        func flush() {
            if !current.isEmpty { sections.append((title, current)) }
            current = []
        }

        for page in pages {
            if out.header == nil, let h = page.header { out.header = h }
            for line in page.lines {
                switch line.kind {
                case .heading:
                    flush()
                    title = line.text
                case .table:
                    let cells = line.cells
                    if cells.count >= 2, !cells[0].isEmpty, !cells[1].isEmpty {
                        current.append(CourseJSON.ParsedCard(a: cells[0], b: cells[1]))
                    } else if let first = cells.first, !first.isEmpty, cells.dropFirst().allSatisfy({ $0.isEmpty }) {
                        // Übersetzung fehlt: Karte trotzdem anlegen, die Prüfung weist darauf hin.
                        current.append(CourseJSON.ParsedCard(a: first, b: ""))
                    } else {
                        out.skipped += 1
                    }
                case .text, .numbered, .bullet:
                    let raw = line.cells.first ?? ""
                    if let r = PairParser.splitLine(raw) {
                        current.append(CourseJSON.ParsedCard(a: CourseJSON.clean(r.a), b: CourseJSON.clean(r.b)))
                    } else {
                        out.skipped += 1
                    }
                }
            }
        }
        flush()
        out.units = shape(sections)
        return out
    }

    // MARK: Aus strukturiertem Text („# Titel“, „a | b“)

    static func units(fromStructured text: String) -> Output {
        var out = Output()
        var sections: [(title: String, cards: [CourseJSON.ParsedCard])] = []
        var title = ""
        var current: [CourseJSON.ParsedCard] = []
        func flush() {
            if !current.isEmpty { sections.append((title, current)) }
            current = []
        }
        for raw in text.components(separatedBy: CharacterSet.newlines) {
            let line = PairParser.trimmed(raw)
            if line.isEmpty { continue }
            if line.hasPrefix("[Spalten:") { continue }
            if line.hasPrefix("# ") {
                flush()
                title = PairParser.trimmed(String(line.dropFirst(2)))
                continue
            }
            let cleaned = PairParser.cleanLines(line).first ?? ""
            if let r = PairParser.splitLine(cleaned) {
                current.append(CourseJSON.ParsedCard(a: CourseJSON.clean(r.a), b: CourseJSON.clean(r.b)))
            } else {
                out.skipped += 1
            }
        }
        flush()
        out.units = shape(sections)
        return out
    }

    // MARK: Einheiten formen (auch für KI-Ergebnisse)

    /// Teilt zu große Einheiten gleichmäßig, verschmilzt zu kleine mit der Nachbarin und vergibt fehlende Titel („Einheit 3“).
    static func shape(_ input: [(title: String, cards: [CourseJSON.ParsedCard])]) -> [CourseJSON.ParsedUnit] {
        // 1. Kleine Einheiten (unter 4 Karten) mit der Vorgängerin verschmelzen, am Anfang mit der Nachfolgerin.
        var merged: [(title: String, cards: [CourseJSON.ParsedCard])] = []
        var pending: [CourseJSON.ParsedCard] = []
        var pendingTitle = ""
        for section in input {
            var cur = section
            if !pending.isEmpty {
                cur.cards = pending + cur.cards
                if cur.title.isEmpty { cur.title = pendingTitle }
                pending = []
                pendingTitle = ""
            }
            if cur.cards.count < minUnitSize {
                if let last = merged.last {
                    if last.cards.count + cur.cards.count <= maxUnitSize {
                        merged[merged.count - 1].cards += cur.cards
                    } else {
                        merged.append(cur)
                    }
                } else {
                    pending = cur.cards
                    pendingTitle = cur.title
                }
                continue
            }
            merged.append(cur)
        }
        if !pending.isEmpty {
            if merged.isEmpty {
                merged.append((pendingTitle, pending))
            } else {
                merged[merged.count - 1].cards += pending
            }
        }

        // 2. Zu große Einheiten gleichmäßig teilen.
        var result: [CourseJSON.ParsedUnit] = []
        for s in merged {
            let parts = splitEvenly(s.cards)
            for (i, part) in parts.enumerated() {
                var t = s.title
                if parts.count > 1 { t = t.isEmpty ? "" : "\(t) (\(i + 1)/\(parts.count))" }
                result.append(CourseJSON.ParsedUnit(title: t, cards: part))
            }
        }

        // 3. Fehlende Titel.
        for i in result.indices where result[i].title.isEmpty { result[i].title = "Einheit \(i + 1)" }
        return result
    }

    /// Bis 14 Karten eine Einheit, sonst gleich große Teile von etwa 8 bis 12 Karten.
    static func splitEvenly(_ cards: [CourseJSON.ParsedCard]) -> [[CourseJSON.ParsedCard]] {
        if cards.count <= maxUnitSize { return [cards] }
        let k = Int((Double(cards.count) / 12.0).rounded(.up))
        let size = Int((Double(cards.count) / Double(max(1, k))).rounded(.up))
        var parts: [[CourseJSON.ParsedCard]] = []
        var i = 0
        while i < cards.count {
            parts.append(Array(cards[i..<min(cards.count, i + size)]))
            i += size
        }
        return parts
    }
}
