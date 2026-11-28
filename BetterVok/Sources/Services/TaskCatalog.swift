import Foundation

// ============================================================================
// Die 20 Aufgabenarten (v3) und für welche Fächer sie passen.
// Sprachen allgemein, Latein und Englisch mit eigenen Arten (Stammformen, Formen, Genus), Deutsch, Mathe, Wissen.
// Der Lektionsplaner (LessonPlanner) und die KI wählen daraus 8 bis 20 Aufgaben je Lektion.
// ============================================================================

enum TaskKind: String, CaseIterable, Codable, Identifiable {
    case intro, choose, chooseBack, write, build, pairs, speak, dictation, cloze, listen
    case trueFalse, spell, forms, parts, gender, order, numeric, sort, explain, oddOne

    var id: String { rawValue }

    var title: String {
        switch self {
        case .intro: return "Neue Wörter ansehen"
        case .choose: return "Übersetzung wählen"
        case .chooseBack: return "Rückwärts wählen"
        case .write: return "Selbst schreiben"
        case .build: return "Satz bauen"
        case .pairs: return "Paare finden"
        case .speak: return "Nachsprechen"
        case .dictation: return "Diktat"
        case .cloze: return "Lückentext"
        case .listen: return "Hören und wählen"
        case .trueFalse: return "Stimmt das?"
        case .spell: return "Buchstaben legen"
        case .forms: return "Form bestimmen"
        case .parts: return "Stammformen ergänzen"
        case .gender: return "Genus / Artikel"
        case .order: return "Reihenfolge"
        case .numeric: return "Rechnen"
        case .sort: return "Sortieren"
        case .explain: return "Erklären"
        case .oddOne: return "Was passt nicht?"
        }
    }

    /// Kurzbeschreibung für den KI-Planer.
    var aiHint: String {
        switch self {
        case .trueFalse: return "Aussage oder Paar, das stimmt oder nicht stimmt"
        case .forms: return "Grammatische Form wählen (Genitiv, Plural, Steigerung, Zeitform) aus 3–4 Möglichkeiten"
        case .parts: return "Eine fehlende Stammform eintippen (Verb)"
        case .gender: return "Genus oder Artikel wählen"
        case .order: return "3–6 Elemente in die richtige Reihenfolge bringen (Satzglieder, Rechenschritte, Zeitleiste)"
        case .numeric: return "Rechenaufgabe, Antwort ist eine Zahl oder ein Bruch"
        case .sort: return "4–6 Begriffe in zwei Gruppen sortieren"
        case .explain: return "Kurze Erklärung in eigenen Worten (1–2 Sätze), die KI bewertet nach Bedeutung"
        case .oddOne: return "Vier Begriffe, einer passt nicht zu den anderen"
        default: return title
        }
    }

    /// Passende Arten je Fach. kind = vocab (Sprachen) oder qa (Wissen).
    static func available(subject: String, kind: CourseKind) -> [TaskKind] {
        let lang: [TaskKind] = [.intro, .choose, .chooseBack, .write, .build, .pairs, .speak, .dictation, .cloze, .listen, .trueFalse, .spell, .oddOne, .sort]
        switch subject {
        case "la": return lang.filter { $0 != .speak && $0 != .dictation && $0 != .listen } + [.forms, .parts, .gender, .order, .explain]
        case "en": return lang + [.forms, .parts, .order]
        case "fr", "es", "it": return lang + [.gender, .forms, .order]
        case "de": return [.intro, .choose, .chooseBack, .write, .pairs, .cloze, .trueFalse, .spell, .gender, .forms, .sort, .order, .explain, .oddOne, .dictation]
        case "ma": return [.intro, .choose, .chooseBack, .write, .pairs, .trueFalse, .numeric, .order, .sort, .explain]
        default: return kind == .vocab ? lang : [.intro, .choose, .chooseBack, .write, .pairs, .cloze, .trueFalse, .order, .sort, .explain, .oddOne]
        }
    }

    /// Welche Art eine fertige Aufgabe ist (für Statistik und Anzeige).
    static func of(_ q: Question) -> TaskKind {
        switch q.t {
        case .intro: return .intro
        case .mc:
            switch q.dir { case "ba": return .chooseBack; case "hr": return .listen; case "cz": return .cloze; default: return .choose }
        case .type: return .write
        case .build: return .build
        case .match: return .pairs
        case .speak: return .speak
        case .dictation: return .dictation
        case .trueFalse: return .trueFalse
        case .spell: return .spell
        case .forms: return .forms
        case .parts: return .parts
        case .gender: return .gender
        case .order: return .order
        case .numeric: return .numeric
        case .sort: return .sort
        case .explain: return .explain
        case .oddOne: return .oddOne
        }
    }
}
