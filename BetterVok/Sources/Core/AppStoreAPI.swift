import Foundation
import Combine

// ============================================================================
// APP-ZUSTAND-VERTRAG v2. Agent A implementiert `AppStore` (Domain/AppStore.swift) als ObservableObject,
// das diese Schnittstelle erfüllt und die Logik von core.js 1:1 portiert (Herzen, XP, Serie, Tagesstatistik, Quests, Liga, Abzeichen,
// Kurse/Einheiten/Knoten, schwache Karten, Truhen, Spaced Repetition). Agent B benutzt NUR Mitglieder dieses Protokolls
// (oder solche, die A in docs/CONTRACT_CHANGES.md nachträgt). Speicherung: JSON in Application Support, Schlüssel-Version 2.
// ============================================================================

@MainActor
protocol AppStoring: ObservableObject {
    // --- Profil und Start
    var onboarded: Bool { get set }
    var profile: Profile { get set }
    func resetAll()

    // --- Zahlen (Prototyp: S.st)
    var xp: Int { get }
    var level: (n: Int, into: Int) { get }                  // 100 XP je Stufe
    var streak: Int { get }                                 // streakNow()
    var maxStreak: Int { get }
    var hearts: Int { get }                                 // lädt alle 10 Min. ein Herz nach
    var heartRefillSeconds: Int { get }                     // bis zum nächsten Herz, 0 wenn voll
    var lessonsDone: Int { get }
    var perfectLessons: Int { get }
    var messagesSent: Int { get }
    var photoCourses: Int { get }
    var gamesPlayed: Int { get }
    var xpToday: Int { get }
    var lessonsToday: Int { get }
    var learnedToday: Bool { get }
    func weekBars() -> [DayBar]
    @discardableResult func addXp(_ n: Int) -> Bool         // true = Serie heute verlängert
    func bonusXp(_ n: Int)                                  // zählt nicht fürs Tagesziel
    func loseHeart() -> Int
    func giveHeart()
    func bump(_ f: DayCounter, by: Int)

    // --- Kurse (Prototyp: S.courses, S.cur)
    var courses: [Course] { get }
    var currentCourseID: String { get set }
    var currentCourse: Course? { get }
    func course(id: String) -> Course?
    func findUnit(_ unitID: String) -> (course: Course, unit: CourseUnit)?
    func addCourse(_ c: Course, makeCurrent: Bool)
    func updateCourse(_ c: Course)
    func deleteCourse(id: String)
    func addSampleCourse(subject: String) -> Course?        // en, la, bio, ma, ge aus sample_courses.json
    func subject(id: String) -> Subject
    var allSubjects: [Subject] { get }
    func sections(of c: Course) -> [(title: String, desc: String, plain: Bool, units: [(index: Int, unit: CourseUnit)])]
    func chunks(of u: CourseUnit) -> [[Card]]               // 4er-Gruppen, Rest zusammenfassen
    func nodeTotal(of u: CourseUnit) -> Int                 // Gruppen + 1 Test-Knoten ab 2 Gruppen
    func unitStat(_ u: CourseUnit) -> UnitStat
    func advanceNode(unitID: String, to n: Int)             // Fortschritt speichern
    func enrich(_ c: Card, course: Course, unit: CourseUnit) -> EnrichedCard
    func courseCards(_ c: Course) -> [EnrichedCard]
    func allCards(course: Course?) -> [EnrichedCard]
    func wordCount(_ c: Course) -> Int
    func unitDone(_ u: CourseUnit) -> Bool

    // --- Schwächen und Wiederholung
    func weakCards() -> [EnrichedCard]
    func markWeak(cardID: String)
    func clearWeak(cardID: String)
    func dueCards(limit: Int) -> [EnrichedCard]             // Spaced Repetition: heute fällig
    var dueCount: Int { get }
    func recordReview(cardID: String, correct: Bool)        // verschiebt Box und nächsten Termin
    func nextStep() -> NextStep                             // „Nächster Schritt“-Vorschlag für Home

    // --- Truhen (Prototyp: reward.js / learn.js pathchest)
    func chestRarity(unitID: String, node: Int) -> ChestRarity
    func isChestOpened(unitID: String, node: Int) -> Bool
    func openChest(unitID: String, node: Int) -> ChestReward?     // vergibt XP, markiert geöffnet

    // --- Quests, Liga, Abzeichen
    func questList(_ scope: QuestScope) -> [QuestItem]
    func claimQuest(_ scope: QuestScope, id: String) -> Int       // XP, 0 = nicht möglich
    var claimable: Int { get }
    var hoursLeftToday: Int { get }
    var daysLeftWeek: Int { get }
    var daysLeftMonth: Int { get }
    var tiers: [TierDef] { get }
    var leagueTier: Int { get }
    var leagueXP: Int { get }
    var leagueResult: LeagueResult? { get }                 // Auswertung der letzten Woche (einmal anzeigen)
    func dismissLeagueResult()
    func standings() -> [LeagueRow]                         // simulierte Mitspieler, deterministisch
    func boardRows(_ kind: BoardKind) -> [LeagueRow]
    var allBadges: [BadgeDef] { get }
    func checkBadges() -> [BadgeDef]                        // neu erreichte (und merkt sie sich)

    // --- Spiele
    var games: [GameInfo] { get }
    func canPlay(_ g: GameKind) -> Bool
    func best(_ g: GameKind) -> Int?
    func bestText(_ g: GameKind) -> String
    func recordGame(_ g: GameKind, score: Int, xp: Int) -> Bool   // true = neuer Rekord; addXp + bump

    // --- Lektionen
    func makeLesson(cards: [EnrichedCard], mode: LessonMode) -> LessonSession
    func lessonForNode(unit: CourseUnit, node: Int) -> LessonSession

    // --- Texte im Ton des Profils (Prototyp: SAY, PIKS_TIPS, KB)
    func say(_ key: SayKey) -> String
    func tip() -> String
    func knowledgeAnswer(for text: String) -> (title: String, text: String)?
}

enum DayCounter: String { case xp, lessons, games, msgs, perfect, words, units }
enum SayKey { case ok, no, typo, done, hi, nudge }
struct GameInfo: Identifiable, Equatable { var id: GameKind; var name: String; var color: String; var icon: String; var minCards: Int; var subtitle: String; var xpText: String; var rule: String; var need: String }
struct ChestReward: Equatable { var rarity: ChestRarity; var xp: Int }
struct NextStep: Equatable {
    enum Kind: String { case continueUnit, dueReview, weakTraining, newCourse, readNews, dailyGoal }
    var kind: Kind; var title: String; var detail: String; var unitID: String? = nil; var minutes: Int
}

// ---------------------------------------------------------------- Lektionsablauf (Prototyp: lesson.js + buildLesson/judge)

@MainActor
protocol LessonRunning: ObservableObject {
    var questions: [Question] { get }
    var index: Int { get }
    var current: Question? { get }
    var progress: Double { get }
    var hearts: Int { get }
    var combo: Int { get }
    var xpEarned: Int { get }
    var feedback: AnswerFeedback? { get }               // gesetzt nach Prüfen, bis weiter()
    var isFinished: Bool { get }
    var failed: Bool { get }                            // keine Herzen mehr
    var result: LessonResult? { get }
    var introIndex: Int { get }
    // Antworten (je Aufgabentyp)
    func chooseOption(_ id: String)                     // mc
    func submitTyped(_ text: String)                    // type, dictation
    func submitBuilt(_ tokens: [String])                // build
    func submitMatch(correct: Bool, mistakes: Int)      // match (Paare in der UI gelegt)
    func submitSpoken(_ transcript: String)             // speak
    func skipUnknown()                                  // „Weiß nicht“
    func advanceIntro()                                 // intro: nächstes Wort / fertig
    func next()                                         // nach Rückmeldung weiter
    func finish()                                       // Ergebnis berechnen, XP, Serie, Abzeichen
    func quit()
    var ctx: AskContext? { get }                        // Kontext für KI-Hilfe zur aktuellen Aufgabe
}
// Konkrete Klasse (Agent A, Domain/LessonSession.swift): `@MainActor final class LessonSession: LessonRunning`.
