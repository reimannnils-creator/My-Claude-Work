import Foundation
import Combine

// ============================================================================
// DIENSTE-VERTRAG v2 (Agent A implementiert, Agent B benutzt). Konkrete Klassen siehe docs/CONTRACT_V2.md.
// Alles @MainActor, wo Oberfläche daran hängt. Swift 5-Modus, iOS 17+.
// ============================================================================

// ---------------------------------------------------------------- Kurs aus Fotos und Text (Upload-first)

/// Eingaben für die Kurserstellung: nur Fotos und Text.
struct CourseInputs {
    var photos: [Data] = []              // JPEG/HEIC/PNG-Daten (mehrere Seiten möglich)
    var text: String = ""                // eingefügter oder diktierter Text
    var fileTexts: [String] = []         // aus .txt/.csv/.json importierte Texte
    var subjectHint: String? = nil       // Fach-ID, wenn schon bekannt (sonst erkennt die KI es)
    var title: String? = nil
    var level: String = ""
}

enum BuildStage: String { case reading, understanding, structuring, enriching, checking, done }
struct BuildProgress: Equatable {
    var stage: BuildStage
    var fraction: Double                 // 0...1 gesamt
    var message: String                  // „Seite 2 von 3 wird gelesen …“
    var foundCards: Int
    var foundUnits: Int
}

/// Vorschau, bevor gespeichert wird (bearbeitbar in der UI).
struct CourseDraft {
    var course: Course
    var issues: [DraftIssue]
    var usedVisionModel: Bool            // true = echtes Bildverständnis (Cloud), false = nur Texterkennung
    var notes: [String]                  // ehrliche Hinweise („Handschrift unsicher bei Seite 2“)
}
struct DraftIssue: Identifiable, Equatable {
    enum Kind: String { case duplicate, missingTranslation, suspicious, tooLong, uncertainOCR }
    var id = UUID(); var kind: Kind; var cardID: String; var message: String; var suggestion: Card?
}

@MainActor
protocol CourseBuilding: AnyObject {
    /// Liest Fotos (Vision-OCR mit Layout, bei Bild-fähiger Cloud-Engine zusätzlich Bildverständnis), versteht Tabellen/Listen/Fließtext,
    /// teilt in Einheiten auf, ergänzt Beispielsätze + Übersetzung + Eselsbrücke und prüft Qualität. Fallback ohne KI: parsePairs.
    func build(_ inputs: CourseInputs, progress: @escaping (BuildProgress) -> Void) async throws -> CourseDraft
    /// Prüft einen (bearbeiteten) Entwurf erneut.
    func review(_ course: Course) async -> [DraftIssue]
    /// Nur Text aus Bildern lesen (für „Text aus Foto einfügen“).
    func recognizeText(in photos: [Data]) async -> String
}

// ---------------------------------------------------------------- KI in jeder Aufgabe

@MainActor
protocol ExerciseAIProviding: AnyObject {
    /// Stufe 1 Stups, 2 erster Buchstabe/Anfang, 3 fast die Lösung (ohne sie zu verraten). Kurz, im Ton des Profils.
    func hint(level: Int, ctx: AskContext) async -> String
    /// „Warum?“ nach einer Antwort: kurze Erklärung + Eselsbrücke (Prof. Fuchs).
    func explainWhy(ctx: AskContext) async -> String
    /// Semantische Bewertung freier Antworten (Synonyme, Tippfehler, Wortform), fällt ohne KI auf AnswerJudge zurück.
    func grade(ctx: AskContext) async -> AIGrade
    /// Beispielsatz + Übersetzung + Eselsbrücke für eine Karte.
    func enrich(ctx: AskContext) async -> CardEnrichment?
    /// Freie Frage im Kontext der Aufgabe, gestreamt (Textstücke).
    func ask(_ question: String, ctx: AskContext) -> AsyncThrowingStream<String, Error>
    /// Frage zu einem Foto (Vision nötig; sonst Texterkennung + Text-KI). Gestreamt.
    func askAboutPhoto(_ image: Data, question: String, ctx: AskContext?) -> AsyncThrowingStream<String, Error>
    /// Lesetext (Bär Waldpost) zum Kurs mit 3 Fragen.
    func readingPassage(course: Course, level: String) async throws -> ReadingPassage
    /// Fehlermuster aus den schwachen Karten.
    func analyseWeakness(cards: [EnrichedCard]) async -> WeaknessReport?
    /// Bewertet gesprochene Antwort (Transkript) gegen die Lösung: 0...1 + Rückmeldung.
    func gradeSpoken(transcript: String, ctx: AskContext) -> (score: Double, feedback: String)
    var isAIAvailable: Bool { get }          // false = Offline-Fallback aktiv (Banner in der UI)
    var visionAvailable: Bool { get }
}

// ---------------------------------------------------------------- Sprache: TTS, STT, Sprachmodus

@MainActor
protocol SpeechSynthesizing: ObservableObject {
    var isSpeaking: Bool { get }
    func speak(_ text: String, lang: String?)           // lang z. B. "en-GB"; nil = Gerätesprache
    func stop()
    func hasVoice(for lang: String) -> Bool
    func voices(for lang: String) -> [(id: String, name: String)]
    var voiceID: String? { get set }
    var rate: Double { get set }
}

@MainActor
protocol Dictating: ObservableObject {
    var isListening: Bool { get }
    var transcript: String { get }                       // laufend aktualisiert
    var level: Double { get }                            // 0...1 für die Wellenanzeige
    func requestPermission() async -> Bool               // Mikrofon + Spracherkennung
    func start(localeID: String) throws
    @discardableResult func stop() -> String
    var isAvailable: Bool { get }
}

enum VoicePhase: String { case idle, listening, thinking, speaking }

/// Echter Sprachchat: Mikro → STT → KI (kurze, gesprochene Antworten, 1 Aufgabe je Runde) → TTS, mit Aufgaben-Karten (VoiceTask).
@MainActor
protocol VoiceChatting: ObservableObject {
    var phase: VoicePhase { get }
    var turns: [VoiceTurn] { get }
    var level: Double { get }
    var partialTranscript: String { get }
    var subjectLocale: String { get }
    var lastError: String? { get }                       // deutscher Hinweistext (kein Mikro, keine Erlaubnis, keine KI …)
    func start(course: Course?, character: CharacterKind)
    func pressMic()                                      // Tippen = Start/Stop (oder halten)
    func releaseMic()
    func send(text: String)                              // Tastatur-Eingabe im Sprachmodus
    func answer(turnID: UUID, choice: String?, text: String?, pairs: [[String]]?)
    func stopSpeaking()
    func end()
}

// ---------------------------------------------------------------- Rückmeldung: Haptik + Ton, Benachrichtigungen

/// v3: zehn neue Ereignisse (Auswahl, Blitz, Lichtstrahl, Pilz, Freischalten, Übergang, Uhr, Aufgabe, Mikrofon an/aus).
enum FeedbackEvent: String, CaseIterable {
    case tap, correct, wrong, combo, chestOpen, levelUp, heartLost, streak, win, lose
    case select, pop, lightning, boost, pilz, unlock, whoosh, tick, quest, listenOn, listenOff
}

@MainActor
protocol Feedbacking: AnyObject {
    func play(_ e: FeedbackEvent)                        // Haptik + erzeugter Ton, respektiert profile.sound / hapticsOn
}

@MainActor
protocol Notifying: AnyObject {
    func requestPermission() async -> Bool
    /// Tägliche Erinnerung (Stunde) + „Serie in Gefahr“ (abends, wenn heute noch nichts gelernt ist); nil = alle aus.
    func schedule(hour: Int?, streak: Int, learnedToday: Bool, name: String)
}
