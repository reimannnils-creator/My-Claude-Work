import Foundation

// ============================================================================
// LERNMODELLE (spiegeln den HTML-Prototyp 1:1, gleiche Kürzel a/b/ex/nt/s/subj/kind).
// Verbindlich für alle; wird nur vom Koordinator geändert.
// ============================================================================

enum CourseKind: String, Codable { case vocab, qa }

/// Die vier Figuren. piks = Hauptmaskottchen (Igel), flitz = blauer Vogel (Spiele, Blitz, Quests),
/// baer = Bär mit Zeitung („Die Waldpost“: Tagesbericht, Lesetexte), fuchs = Fuchs mit Brille („Prof. Fuchs“: Erklärungen, Hinweise, Foto-Fragen, Prüfung).
enum CharacterKind: String, Codable, CaseIterable, Identifiable {
    case piks, flitz, baer, fuchs, nuss, bruno, otti, rocco, tilda, hoppel
    var id: String { rawValue }
    var title: String {
        switch self {
        case .piks: return "Piks"
        case .flitz: return "Flitz"
        case .baer: return "Bär Waldpost"
        case .fuchs: return "Prof. Fuchs"
        case .nuss: return "Nuss"
        case .bruno: return "Bruno Biber"
        case .otti: return "Otti Otter"
        case .rocco: return "Rocco"
        case .tilda: return "Tilda"
        case .hoppel: return "Hoppel"
        }
    }
    /// Tierart (für Texte und die KI-Rolle).
    var animal: String {
        switch self {
        case .piks: return "Igel"
        case .flitz: return "Blaumeise"
        case .baer: return "Bär"
        case .fuchs: return "Fuchs"
        case .nuss: return "Eichhörnchen"
        case .bruno: return "Biber"
        case .otti: return "Otter"
        case .rocco: return "Waschbär"
        case .tilda: return "Schildkröte"
        case .hoppel: return "Hase"
        }
    }
    var role: String {
        switch self {
        case .piks: return "Dein Lernbegleiter"
        case .flitz: return "Tempo und Blitzrunden"
        case .baer: return "Tagesbericht und Lesetexte"
        case .fuchs: return "Latein und Grammatik"
        case .nuss: return "Mathe und Zahlen"
        case .bruno: return "Wissen und Forschen"
        case .otti: return "Englisch und Small Talk"
        case .rocco: return "Spiele und Rollenspiele"
        case .tilda: return "Wiederholen in Ruhe"
        case .hoppel: return "Hören und Aussprechen"
        }
    }
    /// Präfix der SVG-Dateien in Resources/Art, z. B. "piks" → piks-idle.svg ; baer → char-baer-idle.svg
    var artPrefix: String {
        switch self {
        case .piks: return "piks"
        case .flitz: return "flitz"
        default: return "char-\(rawValue)"
        }
    }
    /// Startwert für unregelmäßige Bewegungen, damit nicht alle Figuren gleichzeitig blinzeln.
    var animationSeed: Int {
        switch self {
        case .piks: return 11
        case .flitz: return 23
        case .baer: return 37
        case .fuchs: return 51
        case .nuss: return 61
        case .bruno: return 73
        case .otti: return 83
        case .rocco: return 97
        case .tilda: return 109
        case .hoppel: return 127
        }
    }
    /// Passende Figur zu einem Fach: Fach-ID des Kurses (la, en, ma, de, bio, ge, ch, ph, fr, es, it) oder Fachname.
    static func forSubject(_ subject: String) -> CharacterKind {
        let s = subject.lowercased()
        switch s {
        case "la": return .fuchs
        case "en": return .otti
        case "ma": return .nuss
        case "de": return .baer
        case "bio", "ge", "ch", "ph", "geo", "ek": return .bruno
        case "fr", "es", "it": return .hoppel
        default: break
        }
        if s.contains("latein") { return .fuchs }
        if s.contains("engl") { return .otti }
        if s.contains("mathe") || s.contains("rechn") || s.contains("zahl") { return .nuss }
        if s.contains("deutsch") || s.contains("lesen") { return .baer }
        if s.contains("bio") || s.contains("physik") || s.contains("chemie") || s.contains("geo") || s.contains("wissen") || s.contains("gesch") { return .bruno }
        if s.contains("franz") || s.contains("span") || s.contains("ital") { return .hoppel }
        return .piks
    }
    /// Die Tiere am Weg der Lernwelt (alle außer Piks), die Fach-Figur zuerst.
    static func helpers(for subject: String) -> [CharacterKind] {
        let first = forSubject(subject)
        var list: [CharacterKind] = [.flitz, .baer, .fuchs, .nuss, .bruno, .otti, .rocco, .tilda, .hoppel]
        if first != .piks, let i = list.firstIndex(of: first) { list.remove(at: i); list.insert(first, at: 0) }
        return list
    }
}

/// Karte: a = Begriff/Fremdwort, b = Erklärung/Deutsch, ex = [Beispielsatz, Übersetzung], nt = nicht tippen.
struct Card: Codable, Identifiable, Hashable {
    var id: String
    var a: String
    var b: String
    var ex: [String]? = nil
    var nt: Bool? = nil
    var mnemonic: String? = nil      // Eselsbrücke (KI), optional
    // v3: Angaben aus der Info-Tabelle (alle optional, alte Kurse bleiben gültig)
    var pos: String? = nil           // Wortart: Nomen, Verb, Adjektiv, Adverb, Präposition, Konjunktion, Pronomen, Ausdruck, Zahl, Begriff
    var gender: String? = nil        // m, f, n (bei Sprachen mit Genus)
    var forms: String? = nil         // z. B. Genitiv „amici“, Plural „mice“, Steigerung
    var parts: [String]? = nil       // Stammformen: amare, amo, amavi, amatum · go, went, gone
    // v4 (Kurs-ZIP): vorgefertigte Sprachdateien (Dateiname im Audio-Ordner des Kurses), alle optional
    var audio: String? = nil         // Wort gesprochen (z. B. von ElevenLabs)
    var exAudio: String? = nil       // Beispielsatz gesprochen
    // v5 (Wortschatz-Format): alle Formen des Wortes, die es gibt (siehe Lexeme). Fehlt ein Feld, wird es nie abgefragt.
    var lex: Lexeme? = nil
}

// ---------------------------------------------------------------- Info-Tabelle (v3)

/// Eine Zeile der Info-Tabelle: ein Eintrag aus den Fotos, mit allem, was die Analyse herausgefunden hat.
struct InfoRow: Codable, Hashable, Identifiable {
    var id: String
    var cardID: String? = nil
    var unit: String = ""            // Einheit/Abschnitt der Vorlage
    var order: Int = 0               // Reihenfolge wie auf der Seite
    var a: String
    var b: String
    var pos: String? = nil
    var gender: String? = nil
    var forms: String? = nil
    var parts: [String]? = nil
    var note: String? = nil
    var example: String? = nil
    var exampleTr: String? = nil
}

/// Wissen, das keine Vokabel ist (Regel, Definition, Formel, Datum).
struct InfoFact: Codable, Hashable, Identifiable {
    var id: String
    var term: String
    var info: String
    var unit: String = ""
    var order: Int = 0
}

/// Die Info-Tabelle eines Kurses: geordnet, mit Spaltennamen je Fach und einem ehrlichen Analyse-Protokoll.
struct InfoTable: Codable, Hashable {
    var columns: [String] = []       // Anzeige-Namen, z. B. ["Latein", "Deutsch", "Wortart", "Formen", "Genus", "Hinweis"]
    var rows: [InfoRow] = []
    var facts: [InfoFact] = []
    var analysis: [String] = []      // „Foto 1: 2 Lesungen, 94 % gleich · Tabelle mit 2 Spalten · Latein/Deutsch · Vokabelliste · KI-Bildprüfung“
    var madeByAI = false
    var createdAt = Date()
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
    var info: InfoTable? = nil       // v3: Info-Tabelle aus der Foto-Analyse
    var wishes: [String]? = nil      // v3: Lernwünsche für diesen Kurs (aus dem Sprachmodus), z. B. „mehr Verben“
    var tasks: [AuthoredTask]? = nil // v4: fertige Aufgaben aus einem Kurs-ZIP, jede mit den Wörtern, die sie lehrt
    var hasAudio: Bool? = nil        // v4: der Kurs bringt Sprachdateien mit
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
    var companion: CharacterKind = .piks   // wer in Lektionen Rückmeldung gibt (Piks, Flitz, Bär, Fuchs)
    var speechRate: Double = 0.9           // Vorlesetempo 0.5 ... 1.2
    var autoSpeakNewWords = false
    var hapticsOn = true
    var focusMinutes = 5                   // Fokus-Sprint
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
    var subjectID: String = ""       // Fach-ID (en, la, …), für fachspezifische Regeln (Latein ohne ä/ö/ü)
}

struct McOption: Hashable, Identifiable { var id: String; var text: String }

struct Cloze: Hashable { var pre: String; var word: String; var post: String }

/// Aufgabentypen. Die ersten sieben stammen aus dem Prototyp; v3 ergänzt fachgerechte Typen (siehe TaskCatalog: 20 Arten).
enum QuestionType: String {
    case intro, mc, type, build, match, speak, dictation
    // v3
    case trueFalse     // Stimmt das? (Paar oder Aussage)
    case spell         // Wort aus Buchstaben legen
    case forms         // Form bestimmen (Genitiv, Plural, Steigerung)
    case parts         // fehlende Stammform ergänzen
    case gender        // Genus / Artikel wählen
    case order         // in die richtige Reihenfolge bringen
    case numeric       // Rechenaufgabe mit Zahl
    case sort          // in zwei Gruppen sortieren
    case explain       // in eigenen Worten erklären (KI bewertet)
    case oddOne        // Was passt nicht dazu?
}

/// Eine Aufgabe. dir: "ab" (A→B), "ba" (B→A), "hr" (Hören), "cz" (Lückentext).
struct Question: Identifiable, Hashable {
    var id = UUID()
    var t: QuestionType
    var card: EnrichedCard? = nil          // mc, type, build (v3: bei allen Typen die Karte, um die es geht)
    var cards: [EnrichedCard] = []         // intro, match
    var dir: String = "ab"
    var opts: [McOption] = []
    var cloze: Cloze? = nil
    var retry = false                      // falsch beantwortet, kommt am Ende nochmal
    // v3: allgemeine Felder der neuen Typen
    var prompt: String = ""                // Aufgabenstellung („Welches Genus hat …?“)
    var subject: String = ""               // groß gezeigter Begriff
    var correctID: String? = nil           // richtige Option (trueFalse, forms, gender, oddOne)
    var items: [String] = []               // Buchstaben (spell), Elemente (order, sort)
    var answer: String = ""                // erwartete Antwort (spell, parts, numeric, explain)
    var answers: [String] = []             // richtige Reihenfolge (order) oder Gruppe je Element (sort)
    var groups: [String] = []              // Gruppennamen (sort)
    var fromAI = false                     // von der KI gebaut
    // v4: Aufgaben aus einem Kurs-ZIP
    var words: [String] = []               // alle Karten-IDs, die diese Aufgabe lehrt (für Schwächen und Wiederholung)
    var character: CharacterKind? = nil    // vom Kurs gewählte Figur
    var tip: String = ""                   // Satz der Figur statt des Standard-Satzes
    var audioFile: String? = nil           // Sprachdatei der Aufgabe
    var explanation: String = ""           // Erklärung nach der Antwort
    var authoredID: String? = nil          // ID der Aufgabe im Kurs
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

// ---------------------------------------------------------------- weitere gemeinsame Typen

enum LessonMode: String { case lesson, test, weak, refill, due, focus, mini }

/// Rückmeldung nach einer Antwort.
struct AnswerFeedback: Equatable {
    enum Kind: String { case correct, typo, wrong, skipped }
    var kind: Kind
    var correctText: String          // richtige Lösung als Text
    var line: String                 // Piks-/Figuren-Satz im gewählten Ton
    var heartLost: Bool
    var comboNow: Int
}

struct LessonResult: Equatable {
    var xp: Int; var correct: Int; var total: Int; var perfect: Bool
    var streakUp: Bool; var newBadgeIDs: [String]; var hearts: Int
    var weakAdded: Int; var durationSeconds: Int
}

enum QuestScope: String, CaseIterable, Identifiable { case day, week, month; var id: String { rawValue } }
struct QuestItem: Identifiable, Equatable { var id: String; var scope: QuestScope; var icon: String; var title: String; var goal: Int; var val: Int; var reward: Int; var done: Bool; var claimed: Bool }
struct BadgeDef: Identifiable, Equatable { var id: String; var name: String; var desc: String; var icon: String; var earned: Bool }
struct DayBar: Identifiable, Equatable { var id: Int; var label: String; var xp: Int; var today: Bool }
struct LeagueRow: Identifiable, Equatable { var id: String; var name: String; var avatar: Int; var xp: Int; var me: Bool }
struct LeagueResult: Equatable { var from: Int; var to: Int; var rank: Int; var xp: Int }
enum BoardKind: String, CaseIterable { case league, serie, xp }
struct TierDef: Equatable { var name: String; var desc: String }

enum ChestRarity: String, CaseIterable, Codable { case wald, selten, episch, mega
    var xp: Int { switch self { case .wald: return 5; case .selten: return 10; case .episch: return 20; case .mega: return 40 } }
    var title: String { switch self { case .wald: return "Waldtruhe"; case .selten: return "Seltene Truhe"; case .episch: return "Epische Truhe"; case .mega: return "Mega-Truhe" } }
}
struct UnitStat: Equatable { var n: Int; var total: Int; var done: Bool }

/// v3: regen (Wortregen), raten (Buchstabenraten), wisch (Wisch-Quiz) dazu.
enum GameKind: String, CaseIterable, Identifiable { case mem, race, salat, blitz, regen, raten, wisch; var id: String { rawValue } }

/// Spaced Repetition (Leitner): Box 0...5; fällig, wenn nextDue <= heute.
struct SRSEntry: Codable, Equatable { var box: Int = 0; var nextDue: Date = Date(); var lapses: Int = 0; var seen: Int = 0 }

/// Ergebnis der Fehlermuster-Analyse.
struct WeaknessReport: Equatable { var summary: String; var tips: [String]; var focusCardIDs: [String] }

/// Lesetext der Waldpost (Bär) mit Verständnisfragen.
struct ReadingPassage: Equatable { var title: String; var text: String; var language: String; var questions: [ReadingQuestion] }
struct ReadingQuestion: Equatable, Identifiable { var id = UUID(); var q: String; var options: [String]; var correctIndex: Int; var explanation: String }
