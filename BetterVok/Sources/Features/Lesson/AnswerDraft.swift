import SwiftUI

// ============================================================================
// Zwischenstand der aktuellen Aufgabe (Auswahl, getippter Text, gelegte Wörter, gesprochener Text).
// Die untere Leiste liest ihn, um „Prüfen“ freizuschalten.
// ============================================================================

@MainActor
final class AnswerDraft: ObservableObject {
    @Published var selected: String? = nil
    @Published var typed = ""
    @Published var built: [String] = []
    @Published var spoken = ""
    @Published var sorted: [Int: String] = [:]
    @Published var hintLevel = 0
    @Published var hintText: String? = nil
    @Published var hintLoading = false

    func reset() {
        selected = nil
        typed = ""
        built = []
        spoken = ""
        sorted = [:]
        hintLevel = 0
        hintText = nil
        hintLoading = false
    }
}

/// Kleine Hilfen für die Lektion.
enum LessonText {
    static func promptTitle(_ q: Question, labelA: String, labelB: String) -> String {
        if q.card?.kind == .qa {
            switch q.t {
            case .type: return "Schreibe die Antwort"
            case .mc:
                if q.dir == "cz" { return "Ergänze die Lücke" }
                return q.dir == "ba" ? "Wähle die Frage" : "Wähle die Antwort"
            default: break
            }
        }
        if !q.prompt.isEmpty { return q.prompt }
        switch q.t {
        case .intro: return "Neue Wörter"
        case .match: return "Finde die Paare"
        case .build: return "Baue den Satz"
        case .speak: return "Sprich nach"
        case .dictation: return "Hör zu und schreib"
        case .type: return "Schreibe auf \(labelA)"
        case .mc:
            switch q.dir {
            case "ba": return "Wähle auf \(labelA)"
            case "hr": return "Was hörst du?"
            case "cz": return "Ergänze die Lücke"
            default: return "Wähle die Übersetzung"
            }
        default: return TaskKind.of(q).title
        }
    }
}
