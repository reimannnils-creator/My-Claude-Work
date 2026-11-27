import Foundation

// ============================================================================
// LERNMODELLE (spiegeln den HTML-Prototyp 1:1, gleiche Kürzel a/b/ex/nt/s/subj/kind).
// Verbindlich für alle; wird nur vom Koordinator geändert.
// ============================================================================

enum CourseKind: String, Codable { case vocab, qa }

/// Karte: a = Begriff/Fremdwort, b = Erklärung/Deutsch, ex = [Beispielsatz, Übersetzung], nt = nicht tippen.
struct Card: Codable, Identifiable, Hashable {
    var id: String
    var a: String
    var b: String
    var ex: [String]? = nil
    var nt: Bool? = nil
    var mnemonic: String? = nil      // Eselsbrücke (KI), optional
}

struct CourseSection: Codable, Hashable { var t: String; var d: String }

struct CourseUnit: Codable, Identifiable, Hashable {
    var id: String
    var title: String
    var thumb: String = ""           // optional kleines Vorschaubild (data:-frei: Dateiname im Bilder-Ordner) oder leer
    var s: Int? = nil                // Abschnittsnummer in Course.secs
    var cards: [Card]
}

struct Course: Codable, Identifiable, Hashable {
    var id: String
    var title: String
    var subj: String                 // Fach-ID (en, la, fr, es, it, bio, ma, ge, ch, xx)
    var kind: CourseKind
    var color: String = "green"      // green, blue, purple, orange, red, teal
    var sample: Bool = false
    var v: Int = 3
    var secs: [CourseSection]? = nil
    var units: [CourseUnit]
    var createdAt: Date = Date()
    var aiMade: Bool = false         // aus Fotos/Text von der KI gebaut
}

/// Antwort auf „Besseres Gedächtnis importieren?“ + Profil (Prototyp: S.p).
struct Profile: Codable, Equatable {
    var firstName = ""
    var lastName = ""
    var age = 0
    var level = ""                   // aus LEVELS
    var subjects: [String] = []
    var goal = 20                    // Tagesziel-XP
    var tone = "locker"              // locker, ermutigend, sachlich, witzig
    var sound = true
    var speak = false                // Vorlesen
    var reminderHour: Int? = nil     // tägliche Erinnerung (Stunde), nil = aus
    var chosenMemory: EngineKind? = nil
    var displayName: String { firstName.isEmpty ? "Du" : firstName }
}

/// Eine Fremdsprachen-/Fach-Beschreibung (Prototyp: SUBJECTS).
struct Subject: Identifiable, Hashable {
    var id: String; var name: String; var kind: CourseKind; var labelA: String; var labelB: String; var tts: String?
}

// ---------------------------------------------------------------- Aufgaben (Lektionsablauf, Prototyp: buildLesson)

/// Karte mit Kontext (Prototyp: enrich()).
struct EnrichedCard: Hashable {
    var card: Card
    var unitID: String
    var courseID: String
    var kind: CourseKind
    var labelA: String               // z. B. "Englisch"
    var labelB: String               // z. B. "Deutsch"
    var tts: String?                 // Sprachcode fürs Vorlesen
    var subjectName: String
}

struct McOption: Hashable, Identifiable { var id: String; var text: String }

struct Cloze: Hashable { var pre: String; var word: String; var post: String }

enum QuestionType: String { case intro, mc, type, build, match }

/// Eine Aufgabe. dir: "ab" (A→B), "ba" (B→A), "hr" (Hören), "cz" (Lückentext).
struct Question: Identifiable, Hashable {
    var id = UUID()
    var t: QuestionType
    var card: EnrichedCard? = nil          // mc, type, build
    var cards: [EnrichedCard] = []         // intro, match
    var dir: String = "ab"
    var opts: [McOption] = []
    var cloze: Cloze? = nil
    var retry = false                      // falsch beantwortet, kommt am Ende nochmal
}

enum Verdict: String { case ok, typo, no }

/// Ergebnis der KI-Bewertung einer freien Antwort.
struct AIGrade: Equatable { var verdict: Verdict; var feedback: String }

/// Kontext für alle KI-Hilfen pro Aufgabe.
struct AskContext {
    var subjectName: String
    var kind: CourseKind
    var level: String
    var tone: String
    var userName: String
    var card: Card
    var labelA: String
    var labelB: String
    var dir: String
    var shown: String                      // was dem Nutzer angezeigt wurde (Frage)
    var options: [String] = []
    var userAnswer: String? = nil
    var correct: String = ""               // richtige Lösung als Text
}

struct CardEnrichment: Equatable { var example: String; var exampleTranslation: String; var mnemonic: String }

// ---------------------------------------------------------------- Sprachmodus (Prototyp: hub.js vmHtml)

enum VoiceTask: Equatable {
    case choice(prompt: String, options: [String])             // Auswahl antippen
    case input(prompt: String, placeholder: String)            // Eingabefeld
    case pair(prompt: String, pairs: [[String]])               // Paare zuordnen (je [links, rechts])
}
struct VoiceTurn: Identifiable, Equatable {
    var id = UUID()
    var fromUser: Bool
    var text: String
    var task: VoiceTask? = nil
}
