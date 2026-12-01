// Library14.swift – neue Sammlungen in 1.4: Prompt-Vorlagen (60 fertige + eigene), Antwort-Aktionen (20),
// Notizen, Merkliste und Lernkarten. Alles bleibt auf dem Gerät (JSON im App-Ordner).

import Foundation
import Observation

// MARK: - Prompt-Vorlagen

struct PromptTemplate: Codable, Identifiable, Equatable, Hashable, Sendable {
    var id: String = UUID().uuidString
    var category: String
    var title: String
    var symbol: String = "text.bubble"
    /// {{text}} wird durch den Text im Eingabefeld ersetzt (oder bleibt als Platzhalter stehen)
    var prompt: String
    var builtIn: Bool = false

    func filled(with draft: String) -> String {
        let d = draft.trimmingCharacters(in: .whitespacesAndNewlines)
        if prompt.contains("{{text}}") { return prompt.replacingOccurrences(of: "{{text}}", with: d.isEmpty ? "" : d) }
        return d.isEmpty ? prompt : prompt + "\n\n" + d
    }
}

enum PromptLibrary {
    static func t(_ c: String, _ title: String, _ symbol: String, _ prompt: String) -> PromptTemplate {
        PromptTemplate(id: "builtin." + title.lowercased().replacingOccurrences(of: " ", with: "-"), category: c, title: title, symbol: symbol, prompt: prompt, builtIn: true)
    }

    static let categories = ["Schreiben", "Lernen", "Arbeit", "Alltag", "Kreativ", "Code"]

    static let builtIn: [PromptTemplate] = [
        // Schreiben (12)
        t("Schreiben", "Korrekturlesen", "checkmark.circle", "Korrigiere Rechtschreibung, Grammatik und Zeichensetzung. Zeige danach kurz die wichtigsten Änderungen:\n\n{{text}}"),
        t("Schreiben", "Kürzer fassen", "arrow.down.right.and.arrow.up.left", "Kürze diesen Text auf etwa die Hälfte, ohne Wichtiges zu verlieren:\n\n{{text}}"),
        t("Schreiben", "Freundlicher formulieren", "face.smiling", "Formuliere diesen Text freundlicher und wärmer, aber klar:\n\n{{text}}"),
        t("Schreiben", "Formeller formulieren", "building.2", "Formuliere diesen Text sachlich und formell (Sie-Form):\n\n{{text}}"),
        t("Schreiben", "E-Mail schreiben", "envelope", "Schreibe eine klare, höfliche E-Mail. Worum es geht:\n\n{{text}}"),
        t("Schreiben", "Antwort auf E-Mail", "arrowshape.turn.up.left", "Schreibe eine passende, freundliche Antwort auf diese E-Mail:\n\n{{text}}"),
        t("Schreiben", "Absage formulieren", "hand.raised", "Formuliere eine höfliche, klare Absage. Anlass:\n\n{{text}}"),
        t("Schreiben", "Bewerbungsanschreiben", "doc.text", "Schreibe ein überzeugendes, ehrliches Anschreiben. Stelle und meine Stärken:\n\n{{text}}"),
        t("Schreiben", "Zusammenfassung", "text.alignleft", "Fasse das in fünf Stichpunkten zusammen:\n\n{{text}}"),
        t("Schreiben", "Überschriften finden", "textformat.size", "Schlage zehn treffende Überschriften für diesen Text vor:\n\n{{text}}"),
        t("Schreiben", "Ins Englische", "globe", "Übersetze ins Englische, natürlich und idiomatisch:\n\n{{text}}"),
        t("Schreiben", "Ins Deutsche", "globe.europe.africa", "Übersetze ins Deutsche, natürlich und idiomatisch:\n\n{{text}}"),
        // Lernen (10)
        t("Lernen", "Einfach erklären", "lightbulb", "Erkläre mir das einfach, mit einem Alltagsbeispiel:\n\n{{text}}"),
        t("Lernen", "Wie für ein Kind", "figure.and.child.holdinghands", "Erkläre das so, dass es ein zehnjähriges Kind versteht:\n\n{{text}}"),
        t("Lernen", "Lernzettel", "note.text", "Erstelle einen kompakten Lernzettel mit den wichtigsten Begriffen und Zusammenhängen zu:\n\n{{text}}"),
        t("Lernen", "Quiz erstellen", "questionmark.circle", "Erstelle zehn Quizfragen mit Lösungen zu:\n\n{{text}}"),
        t("Lernen", "Abfragen", "person.wave.2", "Frag mich Schritt für Schritt zu diesem Thema ab. Stelle immer nur eine Frage und warte auf meine Antwort:\n\n{{text}}"),
        t("Lernen", "Vokabeln", "character.book.closed", "Erstelle eine Vokabelliste (Wort – Übersetzung – Beispielsatz) zum Thema:\n\n{{text}}"),
        t("Lernen", "Merkhilfe", "brain", "Finde eine Eselsbrücke oder Merkhilfe für:\n\n{{text}}"),
        t("Lernen", "Pro und Contra", "plusminus", "Stelle die wichtigsten Argumente dafür und dagegen gegenüber:\n\n{{text}}"),
        t("Lernen", "Schritt für Schritt", "list.number", "Löse das Schritt für Schritt und erkläre jeden Schritt:\n\n{{text}}"),
        t("Lernen", "Begriffe erklären", "book", "Erkläre die Fachbegriffe in diesem Text in einfacher Sprache:\n\n{{text}}"),
        // Arbeit (10)
        t("Arbeit", "Protokoll", "doc.plaintext", "Erstelle aus diesen Notizen ein ordentliches Protokoll mit Entscheidungen und Aufgaben (wer, was, bis wann):\n\n{{text}}"),
        t("Arbeit", "Aufgabenliste", "checklist", "Mache daraus eine priorisierte Aufgabenliste mit nächsten Schritten:\n\n{{text}}"),
        t("Arbeit", "Präsentation gliedern", "rectangle.on.rectangle", "Gliedere eine Präsentation mit 8–10 Folien (Titel und Stichpunkte) zu:\n\n{{text}}"),
        t("Arbeit", "Projektplan", "calendar", "Erstelle einen realistischen Projektplan mit Phasen, Meilensteinen und Risiken für:\n\n{{text}}"),
        t("Arbeit", "Feedback geben", "bubble.left.and.text.bubble.right", "Formuliere konstruktives, konkretes Feedback (Stärken, Verbesserungen):\n\n{{text}}"),
        t("Arbeit", "Entscheidung treffen", "arrow.triangle.branch", "Hilf mir bei dieser Entscheidung: Optionen, Kriterien, Bewertung, Empfehlung:\n\n{{text}}"),
        t("Arbeit", "SWOT-Analyse", "square.grid.2x2", "Erstelle eine SWOT-Analyse (Stärken, Schwächen, Chancen, Risiken) für:\n\n{{text}}"),
        t("Arbeit", "Stellenanzeige", "person.crop.rectangle", "Schreibe eine klare, ansprechende Stellenanzeige für:\n\n{{text}}"),
        t("Arbeit", "Meeting vorbereiten", "person.3", "Erstelle eine Tagesordnung mit Zeiten und Zielen für ein Meeting zu:\n\n{{text}}"),
        t("Arbeit", "Kennzahlen deuten", "chart.bar", "Deute diese Zahlen: Was fällt auf, was folgt daraus?\n\n{{text}}"),
        // Alltag (10)
        t("Alltag", "Wochenplan Essen", "fork.knife", "Erstelle einen abwechslungsreichen Essensplan für eine Woche mit Einkaufsliste. Wünsche:\n\n{{text}}"),
        t("Alltag", "Rezept aus Resten", "refrigerator", "Was kann ich daraus kochen? Gib zwei Rezepte mit Schritten:\n\n{{text}}"),
        t("Alltag", "Reise planen", "airplane", "Plane eine Reise mit Tagesablauf, Tipps und groben Kosten:\n\n{{text}}"),
        t("Alltag", "Packliste", "suitcase", "Erstelle eine Packliste für:\n\n{{text}}"),
        t("Alltag", "Geschenkideen", "gift", "Gib zehn durchdachte Geschenkideen für:\n\n{{text}}"),
        t("Alltag", "Trainingsplan", "figure.run", "Erstelle einen sicheren, realistischen Trainingsplan für vier Wochen. Ziel und Stand:\n\n{{text}}"),
        t("Alltag", "Budget planen", "eurosign.circle", "Hilf mir, ein Monatsbudget aufzustellen. Einnahmen und Ausgaben:\n\n{{text}}"),
        t("Alltag", "Brief ans Amt", "building.columns", "Schreibe ein sachliches Schreiben an eine Behörde. Anliegen:\n\n{{text}}"),
        t("Alltag", "Reklamation", "exclamationmark.bubble", "Schreibe eine höfliche, bestimmte Reklamation. Was ist passiert:\n\n{{text}}"),
        t("Alltag", "Tagesplan", "sun.max", "Plane meinen Tag sinnvoll mit Pausen. Das steht an:\n\n{{text}}"),
        // Kreativ (8)
        t("Kreativ", "Geschichte", "book.closed", "Schreibe eine kurze, fesselnde Geschichte über:\n\n{{text}}"),
        t("Kreativ", "Gedicht", "quote.opening", "Schreibe ein Gedicht über:\n\n{{text}}"),
        t("Kreativ", "Ideen sammeln", "lightbulb.max", "Sammle 15 originelle Ideen für:\n\n{{text}}"),
        t("Kreativ", "Namen finden", "signature", "Schlage 20 passende Namen vor für:\n\n{{text}}"),
        t("Kreativ", "Slogan", "megaphone", "Schreibe zehn kurze, einprägsame Slogans für:\n\n{{text}}"),
        t("Kreativ", "Rede", "music.mic", "Schreibe eine kurze, persönliche Rede (2–3 Minuten) für:\n\n{{text}}"),
        t("Kreativ", "Glückwunsch", "party.popper", "Schreibe einen herzlichen Glückwunsch für:\n\n{{text}}"),
        t("Kreativ", "Bild-Idee", "photo", "Beschreibe drei Bildideen mit Motiv, Licht und Stimmung zu:\n\n{{text}}"),
        // Code (10)
        t("Code", "Code erklären", "chevron.left.forwardslash.chevron.right", "Erkläre diesen Code Abschnitt für Abschnitt:\n\n{{text}}"),
        t("Code", "Fehler finden", "ladybug", "Finde Fehler und Schwachstellen in diesem Code und zeige die Korrektur:\n\n{{text}}"),
        t("Code", "Code verbessern", "wand.and.stars.inverse", "Verbessere Lesbarkeit und Struktur dieses Codes, ohne das Verhalten zu ändern:\n\n{{text}}"),
        t("Code", "Tests schreiben", "checkmark.shield", "Schreibe sinnvolle Tests für diesen Code:\n\n{{text}}"),
        t("Code", "Kommentieren", "text.bubble", "Füge knappe, hilfreiche Kommentare hinzu:\n\n{{text}}"),
        t("Code", "In Python", "terminal", "Schreibe das in Python 3 und teste es mit run_python:\n\n{{text}}"),
        t("Code", "Regulärer Ausdruck", "asterisk", "Schreibe einen regulären Ausdruck dafür und erkläre ihn:\n\n{{text}}"),
        t("Code", "SQL-Abfrage", "cylinder", "Schreibe eine SQL-Abfrage dafür und erkläre sie:\n\n{{text}}"),
        t("Code", "Kleine Web-App", "safari", "Baue das als eigenständige HTML-Datei mit CSS und JavaScript (offline, mit Touch-Bedienung):\n\n{{text}}"),
        t("Code", "Fehlermeldung deuten", "exclamationmark.triangle", "Was bedeutet diese Fehlermeldung und wie behebe ich sie?\n\n{{text}}")
    ]
}

// MARK: - Antwort-Aktionen

struct AnswerAction: Identifiable {
    let id: String
    let title: String
    let symbol: String
    let prompt: String
}

enum AnswerActions {
    static let all: [AnswerAction] = [
        AnswerAction(id: "shorter", title: "Kürzer", symbol: "arrow.down.right.and.arrow.up.left", prompt: "Fasse diese Antwort deutlich kürzer:"),
        AnswerAction(id: "longer", title: "Ausführlicher", symbol: "arrow.up.left.and.arrow.down.right", prompt: "Erkläre diese Antwort ausführlicher, mit mehr Details und Beispielen:"),
        AnswerAction(id: "simpler", title: "Einfacher", symbol: "lightbulb", prompt: "Erkläre diese Antwort in einfacher Sprache:"),
        AnswerAction(id: "kid", title: "Für Kinder", symbol: "figure.and.child.holdinghands", prompt: "Erkläre das so, dass ein zehnjähriges Kind es versteht:"),
        AnswerAction(id: "bullets", title: "Als Stichpunkte", symbol: "list.bullet", prompt: "Gib diese Antwort als übersichtliche Stichpunkte wieder:"),
        AnswerAction(id: "table", title: "Als Tabelle", symbol: "tablecells", prompt: "Stelle den Inhalt dieser Antwort als Markdown-Tabelle dar:"),
        AnswerAction(id: "formal", title: "Formeller", symbol: "building.2", prompt: "Formuliere diese Antwort formeller (Sie-Form):"),
        AnswerAction(id: "casual", title: "Lockerer", symbol: "face.smiling", prompt: "Formuliere diese Antwort lockerer und persönlicher:"),
        AnswerAction(id: "en", title: "Auf Englisch", symbol: "globe", prompt: "Übersetze diese Antwort ins Englische:"),
        AnswerAction(id: "fr", title: "Auf Französisch", symbol: "globe", prompt: "Übersetze diese Antwort ins Französische:"),
        AnswerAction(id: "es", title: "Auf Spanisch", symbol: "globe", prompt: "Übersetze diese Antwort ins Spanische:"),
        AnswerAction(id: "de", title: "Auf Deutsch", symbol: "globe.europe.africa", prompt: "Übersetze diese Antwort ins Deutsche:"),
        AnswerAction(id: "critique", title: "Schwächen finden", symbol: "magnifyingglass", prompt: "Prüfe diese Antwort kritisch: Wo könnte sie falsch, ungenau oder unvollständig sein?"),
        AnswerAction(id: "counter", title: "Gegenargumente", symbol: "arrow.left.arrow.right", prompt: "Nenne die stärksten Gegenargumente zu dieser Antwort:"),
        AnswerAction(id: "examples", title: "Beispiele", symbol: "text.badge.plus", prompt: "Ergänze drei anschauliche Beispiele zu dieser Antwort:"),
        AnswerAction(id: "verify", title: "Wie prüfen?", symbol: "checkmark.seal", prompt: "Wie kann ich die Aussagen dieser Antwort selbst überprüfen? Nenne konkrete Wege und Quellenarten:"),
        AnswerAction(id: "onesentence", title: "In einem Satz", symbol: "text.line.first.and.arrowtriangle.forward", prompt: "Fasse diese Antwort in einem einzigen Satz zusammen:"),
        AnswerAction(id: "email", title: "Als E-Mail", symbol: "envelope", prompt: "Formuliere den Inhalt dieser Antwort als E-Mail:"),
        AnswerAction(id: "flashcards", title: "Lernfragen", symbol: "rectangle.on.rectangle.angled", prompt: "Erstelle aus dieser Antwort zehn Lernfragen mit kurzen Antworten:"),
        AnswerAction(id: "next", title: "Nächste Fragen", symbol: "questionmark.bubble", prompt: "Welche fünf Fragen sollte ich als Nächstes zu diesem Thema stellen?")
    ]

    static func message(_ a: AnswerAction, answer: String) -> String {
        a.prompt + "\n\n---\n" + String(answer.prefix(8_000))
    }
}

// MARK: - Notizen, Merkliste, Lernkarten

struct Note: Codable, Identifiable, Equatable, Sendable {
    var id: String = UUID().uuidString
    var title: String
    var body: String
    var createdAt: Date = Date()
    var updatedAt: Date = Date()
    var pinned: Bool = false
}

struct StarredAnswer: Codable, Identifiable, Equatable, Sendable {
    var id: String = UUID().uuidString
    var text: String
    var chatTitle: String
    var conversationID: String?
    var messageID: String?
    var date: Date = Date()
}

struct FlashCard: Codable, Identifiable, Equatable, Sendable {
    var id: String = UUID().uuidString
    var front: String
    var back: String
    /// 0 = neu, steigt bei „gewusst“, fällt bei „nicht gewusst“
    var level: Int = 0
}

struct FlashDeck: Codable, Identifiable, Equatable, Sendable {
    var id: String = UUID().uuidString
    var title: String
    var cards: [FlashCard]
    var createdAt: Date = Date()
}

@MainActor
@Observable
final class Library14 {
    static let shared = Library14()

    var notes: [Note] = []
    var starred: [StarredAnswer] = []
    var decks: [FlashDeck] = []
    var userTemplates: [PromptTemplate] = []

    private var url: URL { AppPaths.state.appendingPathComponent("library14.json") }

    private struct Snapshot: Codable {
        var notes: [Note] = []
        var starred: [StarredAnswer] = []
        var decks: [FlashDeck] = []
        var userTemplates: [PromptTemplate] = []
    }

    private init() {
        if DemoMode.isActive { return }
        let s = JSONStore.loadLenient(Snapshot.self, from: url, defaults: Snapshot())
        notes = s.notes
        starred = s.starred
        decks = s.decks
        userTemplates = s.userTemplates
    }

    func save() {
        if DemoMode.isActive { return }
        JSONStore.save(Snapshot(notes: notes, starred: starred, decks: decks, userTemplates: userTemplates), to: url)
    }

    var allTemplates: [PromptTemplate] { userTemplates + PromptLibrary.builtIn }

    // Notizen
    @discardableResult
    func addNote(title: String, body: String) -> Note {
        let n = Note(title: title.isEmpty ? "Neue Notiz" : title, body: body)
        notes.insert(n, at: 0)
        save()
        return n
    }

    func updateNote(_ n: Note) {
        var x = n
        x.updatedAt = Date()
        if let i = notes.firstIndex(where: { $0.id == n.id }) { notes[i] = x } else { notes.insert(x, at: 0) }
        save()
    }

    func deleteNote(_ id: String) {
        notes.removeAll { $0.id == id }
        save()
    }

    // Merkliste
    func isStarred(_ messageID: String) -> Bool { starred.contains { $0.messageID == messageID } }

    func toggleStar(text: String, chatTitle: String, conversationID: String?, messageID: String) {
        if let i = starred.firstIndex(where: { $0.messageID == messageID }) {
            starred.remove(at: i)
        } else {
            starred.insert(StarredAnswer(text: text, chatTitle: chatTitle, conversationID: conversationID, messageID: messageID), at: 0)
        }
        save()
    }

    func removeStar(_ id: String) {
        starred.removeAll { $0.id == id }
        save()
    }

    // Lernkarten
    func addDeck(_ d: FlashDeck) {
        decks.insert(d, at: 0)
        save()
    }

    func updateDeck(_ d: FlashDeck) {
        if let i = decks.firstIndex(where: { $0.id == d.id }) { decks[i] = d }
        save()
    }

    func deleteDeck(_ id: String) {
        decks.removeAll { $0.id == id }
        save()
    }

    // Eigene Vorlagen
    func saveTemplate(_ t: PromptTemplate) {
        if let i = userTemplates.firstIndex(where: { $0.id == t.id }) { userTemplates[i] = t } else { userTemplates.insert(t, at: 0) }
        save()
    }

    func deleteTemplate(_ id: String) {
        userTemplates.removeAll { $0.id == id }
        save()
    }

    /// Lernkarten aus Text erzeugen lassen (Modell liefert JSON).
    static func parseCards(_ raw: String) -> [FlashCard] {
        guard let s = raw.firstIndex(of: "["), let e = raw.lastIndex(of: "]"), s < e,
              let j = JSONValue.parse(String(raw[s...e])), let arr = j.array else { return [] }
        return arr.compactMap { item in
            guard let f = item["q"]?.string ?? item["front"]?.string, let b = item["a"]?.string ?? item["back"]?.string,
                  !f.isEmpty, !b.isEmpty else { return nil }
            return FlashCard(front: f, back: b)
        }
    }

    static let cardPrompt = """
    Erstelle aus dem folgenden Text 10 bis 20 Lernkarten. Jede Karte: eine klare Frage und eine kurze, richtige Antwort, in der Sprache des Textes.
    Antworte NUR mit JSON: [{"q": "Frage", "a": "Antwort"}, …]
    """
}
