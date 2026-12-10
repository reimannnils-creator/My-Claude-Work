import Foundation
import Combine
import AVFoundation
#if canImport(UIKit)
import UIKit
#endif

// ============================================================================
// AppStore: der App-Zustand (Port von core.js). Erfüllt `AppStoring` aus dem Vertrag.
// - Speicherung: JSON in Application Support/BetterVok/state.json (Version 2, tolerant beim Laden).
// - Alle Zahlen und Regeln wie im HTML-Prototyp (Herzen, XP, Serie, Quests, Liga, Abzeichen, Truhen).
// - Alles, was von der Uhr abhängt, ist rein berechnet (Herzen laden, Wochenwechsel der Liga), damit Getter nie schreiben.
//
// ZUSÄTZLICHE MITGLIEDER (nicht im Vertrag, für Agent B und die Dienste): siehe Abschnitt „Erweiterungen“ unten
// und docs/AGENT_A_REPORT.md.
// ============================================================================

/// Karten-Pool für ein Spiel (Prototyp: gamePool).
struct GamePool {
    var cards: [EnrichedCard]
    var title: String            // Kurstitel oder „Alle Kurse“
    var courseID: String?
}

@MainActor
final class AppStore: ObservableObject, AppStoring {

    // MARK: Zustand

    /// Der ganze gespeicherte Zustand. Jede Änderung veröffentlicht und speichert (entprellt).
    @Published private(set) var state: AppState
    /// true, wenn der letzte addXp-Aufruf die Serie von heute verlängert hat (für den Serien-Bildschirm nach Spielen).
    @Published private(set) var lastXpExtendedStreak = false
    /// Serien-Zahl, für die LessonSession den Meilenstein-Bonus schon gutgeschrieben hat (der Serien-Bildschirm vergibt ihn dann nicht noch einmal).
    var lastMilestoneAwarded = 0
    /// true, wenn die letzte Lektion mit dem Lichtstrahl (×1,5 XP) gezählt wurde.
    var lastLessonBoosted = false
    /// v6: XP-Münze, die in der letzten Lektion gewirkt hat, und die zuletzt aus einer Truhe gezogene.
    var lastLessonCoin: XPCoin? = nil
    var lastGrantedCoin: XPCoin? = nil

    private let content = ContentStore.shared
    private let persist: Bool
    private var saveWork: DispatchWorkItem?
    private var heartTimer: Timer?
    private var observers: [NSObjectProtocol] = []

    /// Uhr (für Tests austauschbar).
    var now: () -> Date = { Date() }
    /// Hat das Gerät eine Stimme für diese Sprache (z. B. "en-GB")? AppServices ersetzt das durch den SpeechService.
    var ttsAvailable: (String) -> Bool = { lang in AVSpeechSynthesisVoice(language: lang) != nil }
    /// Ist Spracheingabe verfügbar? AppServices setzt das auf den DictationService; ohne Verdrahtung gibt es keine Sprech-Aufgaben.
    var micAvailable: () -> Bool = { false }
    /// Wird für jede neue Lektion aufgerufen. AppServices hängt hier die KI-Bewertung freier Antworten ein (session.semanticGrader).
    var sessionHook: ((LessonSession) -> Void)?

    static let heartMs: Double = 10 * 60 * 1000
    static let maxHearts = 5

    // MARK: Init

    init(initialState: AppState? = nil, persist: Bool = true) {
        self.persist = persist
        self.state = initialState ?? (persist ? StateFile.load() : AppState())
        refreshSamples()
        ensureLeague()
        normalizeHearts()
        startTimers()
    }

    private func startTimers() {
        heartTimer = Timer.scheduledTimer(withTimeInterval: 20, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.tick() }
        }
        #if canImport(UIKit)
        let names: [Notification.Name] = [UIApplication.willResignActiveNotification, UIApplication.didEnterBackgroundNotification]
        for n in names {
            let o = NotificationCenter.default.addObserver(forName: n, object: nil, queue: .main) { [weak self] _ in
                Task { @MainActor in self?.flush() }
            }
            observers.append(o)
        }
        let active = NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.tick() }
        }
        observers.append(active)
        #endif
    }

    /// Alle 20 Sekunden und beim Zurückkehren in die App: Herzen nachladen, Wochenwechsel der Liga nachziehen.
    func tick() {
        normalizeHearts()
        ensureLeague()
        objectWillChange.send()
    }

    // MARK: Speichern

    private func scheduleSave() {
        guard persist else { return }
        saveWork?.cancel()
        let work = DispatchWorkItem { [weak self] in
            Task { @MainActor in self?.flush() }
        }
        saveWork = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.4, execute: work)
    }

    /// Schreibt den Zustand sofort (beim Verlassen der App automatisch).
    func flush() {
        guard persist else { return }
        saveWork?.cancel()
        saveWork = nil
        if let data = StateFile.encode(state) { StateFile.write(data) }
        WidgetBridge.publish(self)
    }

    func mutate(_ f: (inout AppState) -> Void) {
        f(&state)
        scheduleSave()
    }

    // MARK: Profil und Start

    var onboarded: Bool {
        get { return state.ob }
        set { mutate { $0.ob = newValue } }
    }

    var profile: Profile {
        get { return state.profile.profile }
        set { mutate { $0.profile = StoredProfile(newValue) } }
    }

    func resetAll() {
        saveWork?.cancel()
        state = AppState()
        if persist { StateFile.delete() }
        ensureLeague()
        scheduleSave()
    }

    private var myName: String {
        let n = state.profile.firstName ?? ""
        return n.isEmpty ? "Du" : n
    }

    // MARK: Zahlen

    var xp: Int { return state.st.xp }
    var level: (n: Int, into: Int) { return (n: 1 + state.st.xp / 100, into: state.st.xp % 100) }
    var maxStreak: Int { return state.st.maxStreak }
    var lessonsDone: Int { return state.st.lessons }
    var perfectLessons: Int { return state.st.perfect }
    var messagesSent: Int { return state.st.msgs }
    var photoCourses: Int { return state.st.photos }
    var gamesPlayed: Int { return state.st.games }

    /// Serie: zählt nur, wenn heute oder gestern gelernt wurde (Prototyp: streakNow).
    /// Mit Winterschlaf: Ein verpasster Tag wird aufgefangen (vorgestern gelernt, Winterschlaf im Vorrat).
    var streak: Int {
        let t = now()
        let s = state.st
        if s.last == CalendarKeys.dayKey(0, now: t) || s.last == CalendarKeys.dayKey(-1, now: t) { return s.streak }
        if s.last == CalendarKeys.dayKey(-2, now: t), state.ex.freezes > 0 { return s.streak }
        return 0
    }

    private func dayStats(_ key: String) -> DayStats { return state.ds[key] ?? DayStats() }
    var xpToday: Int { return dayStats(CalendarKeys.dayKey(0, now: now())).xp }
    var lessonsToday: Int { return dayStats(CalendarKeys.dayKey(0, now: now())).lessons }
    var learnedToday: Bool { return xpToday > 0 }

    func weekBars() -> [DayBar] {
        let t = now()
        var out: [DayBar] = []
        for i in stride(from: 6, through: 0, by: -1) {
            let d = CalendarKeys.cal.date(byAdding: .day, value: -i, to: t) ?? t
            out.append(DayBar(id: 6 - i, label: CalendarKeys.shortDayName(d), xp: dayStats(CalendarKeys.dayKey(-i, now: t)).xp, today: i == 0))
        }
        return out
    }

    @discardableResult
    func addXp(_ n: Int) -> Bool {
        ensureLeague()
        let t = now()
        let today = CalendarKeys.dayKey(0, now: t), yesterday = CalendarKeys.dayKey(-1, now: t)
        let twoDaysAgo = CalendarKeys.dayKey(-2, now: t)
        var up = false
        mutate { s in
            s.st.xp += n
            var d = s.ds[today] ?? DayStats()
            d.xp += n
            s.ds[today] = d
            s.lg.xp += n
            if s.st.last != today {
                if s.st.last == yesterday {
                    s.st.streak += 1
                } else if s.st.last == twoDaysAgo, s.ex.freezes > 0, s.st.streak > 0 {
                    // Winterschlaf: der verpasste Tag (gestern) wird gerettet, die Serie läuft weiter.
                    s.ex.freezes -= 1
                    s.ex.frozenDays.append(yesterday)
                    if s.ex.frozenDays.count > 40 { s.ex.frozenDays.removeFirst(s.ex.frozenDays.count - 40) }
                    s.st.streak += 1
                } else {
                    s.st.streak = 1
                }
                s.st.last = today
                s.st.maxStreak = max(s.st.maxStreak, s.st.streak)
                up = true
            }
            // höchstens 70 Tage Statistik behalten
            if s.ds.count > 70 {
                let keys = s.ds.keys.sorted()
                for k in keys.prefix(s.ds.count - 70) { s.ds[k] = nil }
            }
        }
        lastXpExtendedStreak = up
        return up
    }

    /// Belohnungs-XP: zählt für Gesamt-XP und Liga, nicht fürs Tagesziel, die Aufgaben und die Serie.
    func bonusXp(_ n: Int) {
        ensureLeague()
        mutate { s in
            s.st.xp += n
            s.lg.xp += n
        }
    }

    /// Zählt einen Tageszähler hoch. Für lessons, perfect, games und msgs wird auch der Gesamtzähler erhöht
    /// (im Prototyp stehen beide Zeilen immer paarweise).
    func bump(_ f: DayCounter, by n: Int = 1) {
        let k = CalendarKeys.dayKey(0, now: now())
        mutate { s in
            var d = s.ds[k] ?? DayStats()
            switch f {
            case .xp: d.xp += n
            case .lessons: d.lessons += n; s.st.lessons += n
            case .games: d.games += n; s.st.games += n
            case .msgs: d.msgs += n; s.st.msgs += n
            case .perfect: d.perfect += n; s.st.perfect += n
            case .words: d.words += n
            case .units: d.units += n
            }
            s.ds[k] = d
        }
    }

    // MARK: Herzen

    private func nowMs() -> Double { return now().timeIntervalSince1970 * 1000 }

    /// Herzen und Ladebeginn wie hearts() im Prototyp, aber ohne zu speichern.
    private func heartsSnapshot() -> (hearts: Int, hAt: Double) {
        var h = state.st.hearts
        var at = state.st.hAt
        if h >= AppStore.maxHearts { return (AppStore.maxHearts, 0) }
        let t = nowMs()
        if at == 0 { at = t }
        let n = Int(((t - at) / AppStore.heartMs).rounded(.down))
        if n > 0 {
            h = min(AppStore.maxHearts, h + n)
            at = h >= AppStore.maxHearts ? 0 : at + Double(n) * AppStore.heartMs
        }
        return (h, at)
    }

    private func normalizeHearts() {
        let s = heartsSnapshot()
        if s.hearts != state.st.hearts || s.hAt != state.st.hAt {
            mutate { $0.st.hearts = s.hearts; $0.st.hAt = s.hAt }
        }
    }

    /// Supervok und Maxvok: Herzen sind unbegrenzt (immer voll, kein Nachladen).
    var hearts: Int { return plan.unlimitedHearts ? AppStore.maxHearts : heartsSnapshot().hearts }

    var heartRefillSeconds: Int {
        if plan.unlimitedHearts { return 0 }
        let s = heartsSnapshot()
        if s.hearts >= AppStore.maxHearts { return 0 }
        let at = s.hAt == 0 ? nowMs() : s.hAt
        let ms = max(0, AppStore.heartMs - (nowMs() - at))
        return Int((ms / 1000).rounded(.up))
    }

    @discardableResult
    func loseHeart() -> Int {
        if plan.unlimitedHearts { return AppStore.maxHearts }
        normalizeHearts()
        let t = nowMs()
        mutate { s in
            if s.st.hearts >= AppStore.maxHearts { s.st.hAt = t }
            s.st.hearts = max(0, s.st.hearts - 1)
            if s.st.hAt == 0 { s.st.hAt = t }
        }
        return state.st.hearts
    }

    func giveHeart() {
        normalizeHearts()
        let t = nowMs()
        mutate { s in
            if s.st.hearts < AppStore.maxHearts {
                s.st.hearts += 1
                s.st.hAt = s.st.hearts >= AppStore.maxHearts ? 0 : t
            }
        }
    }

    // MARK: Kurse

    var courses: [Course] { return state.courses }

    var currentCourseID: String {
        get { return state.cur }
        set { mutate { $0.cur = newValue } }
    }

    var currentCourse: Course? {
        return course(id: state.cur) ?? state.courses.first
    }

    func course(id: String) -> Course? {
        return state.courses.first(where: { $0.id == id })
    }

    func findUnit(_ unitID: String) -> (course: Course, unit: CourseUnit)? {
        for c in state.courses {
            if let u = c.units.first(where: { $0.id == unitID }) { return (course: c, unit: u) }
        }
        return nil
    }

    func addCourse(_ c: Course, makeCurrent: Bool) {
        mutate { s in
            if let i = s.courses.firstIndex(where: { $0.id == c.id }) {
                s.courses[i] = c
            } else {
                s.courses.append(c)
            }
            if makeCurrent { s.cur = c.id }
            if c.aiMade { s.st.photos += 1 }       // Abzeichen „Fotograf“: Kurs aus Fotos oder Text per KI gebaut
        }
    }

    /// Speichert einen bearbeiteten Kurs. Fortschritt wird auf die neue Einheitengröße begrenzt,
    /// Reste gelöschter Einheiten und Karten (Fortschritt, Schwächen, Truhen, Wiederholung) werden entfernt.
    func updateCourse(_ c: Course) {
        guard let old = course(id: c.id) else { addCourse(c, makeCurrent: false); return }
        var new = c
        if old.sample && old.units != new.units { new.sample = false }
        let becameAI = !old.aiMade && new.aiMade
        let newUnitIDs = Set(new.units.map { $0.id })
        let newCardIDs = Set(new.units.flatMap { $0.cards.map { $0.id } })
        mutate { s in
            if let i = s.courses.firstIndex(where: { $0.id == new.id }) { s.courses[i] = new }
            for u in old.units where !newUnitIDs.contains(u.id) {
                s.prog[u.id] = nil
                s.chests[u.id] = nil
            }
            for u in old.units {
                for card in u.cards where !newCardIDs.contains(card.id) {
                    s.weakMap[card.id] = nil
                    s.srs[card.id] = nil
                }
            }
            if becameAI { s.st.photos += 1 }
        }
        for u in new.units {
            let total = nodeTotal(of: u)
            if let p = state.prog[u.id], p > total { mutate { $0.prog[u.id] = total } }
        }
    }

    func deleteCourse(id: String) {
        guard let co = course(id: id) else { return }
        mutate { s in
            for u in co.units {
                s.prog[u.id] = nil
                s.chests[u.id] = nil
                for card in u.cards { s.weakMap[card.id] = nil; s.srs[card.id] = nil }
            }
            s.courses.removeAll(where: { $0.id == id })
            if s.cur == id { s.cur = s.courses.first?.id ?? "" }
        }
    }

    @discardableResult
    func addSampleCourse(subject: String) -> Course? {
        let id = "s-" + subject
        if let existing = course(id: id) {
            mutate { $0.cur = id }
            return existing
        }
        guard let c = content.makeSampleCourse(key: subject) else { return nil }
        mutate { s in
            s.courses.append(c)
            s.cur = c.id
        }
        return c
    }

    /// Beispielkurse aus älteren Ständen (v < 3) auf die große Fassung heben (Prototyp: refreshSamples).
    private func refreshSamples() {
        var changed = false
        var courses = state.courses
        var weakCopy = state.weakMap
        for (i, co) in courses.enumerated() {
            let key = String(co.id.dropFirst(2))
            guard co.sample, co.v < 3, let nc0 = content.makeSampleCourse(key: key) else { continue }
            var nc = nc0
            var old: [String: String] = [:]
            for u in co.units { for c in u.cards { old[c.id] = c.a } }
            for u in nc.units { for c in u.cards { if let a = old[c.id], a != c.a { weakCopy[c.id] = nil } } }
            let isOwn: (CourseUnit) -> Bool = { u in
                // eigene Einheiten: IDs, die nicht dem Muster s-<fach>-<zahl> folgen
                let parts = u.id.split(separator: "-")
                return !(parts.count == 3 && parts[0] == "s" && Int(parts[2]) != nil)
            }
            nc.units.append(contentsOf: co.units.filter(isOwn))
            nc.title = co.title
            nc.color = co.color
            courses[i] = nc
            changed = true
        }
        if changed {
            state.courses = courses
            state.weakMap = weakCopy
        }
    }

    func subject(id: String) -> Subject { return content.subject(id: id) }
    var allSubjects: [Subject] { return content.allSubjects }

    /// Fächer fürs Onboarding und die Einstellungen (Prototyp: SUBJECTS ohne Italienisch und „Anderes Fach“).
    var profileSubjects: [Subject] { return content.subjects }
    var levels: [String] { return content.levels }
    var goals: [GoalDef] { return content.goals }
    var tones: [ToneDef] { return content.tones }

    func sections(of c: Course) -> [(title: String, desc: String, plain: Bool, units: [(index: Int, unit: CourseUnit)])] {
        typealias Sec = (title: String, desc: String, plain: Bool, units: [(index: Int, unit: CourseUnit)])
        guard let secs = c.secs, !secs.isEmpty else {
            var all: [(index: Int, unit: CourseUnit)] = []
            for (i, u) in c.units.enumerated() { all.append((index: i, unit: u)) }
            return [(title: "", desc: "", plain: true, units: all)]
        }
        var out: [Sec] = secs.map { (s: CourseSection) -> Sec in (title: s.t, desc: s.d, plain: false, units: []) }
        var own: Sec = (title: "Eigene Einheiten", desc: "Aus deinen Fotos", plain: false, units: [])
        for (i, u) in c.units.enumerated() {
            if let s = u.s, s >= 0, s < out.count {
                out[s].units.append((index: i, unit: u))
            } else {
                own.units.append((index: i, unit: u))
            }
        }
        if !own.units.isEmpty { out.append(own) }
        return out.filter { !$0.units.isEmpty }
    }

    func chunks(of u: CourseUnit) -> [[Card]] {
        let c = u.cards
        var out: [[Card]] = []
        var i = 0
        while i < c.count {
            out.append(Array(c[i..<min(i + 4, c.count)]))
            i += 4
        }
        if out.count > 1, let last = out.last, last.count == 1 {
            out.removeLast()
            out[out.count - 1].append(contentsOf: last)
        }
        return out
    }

    func nodeTotal(of u: CourseUnit) -> Int {
        let n = chunks(of: u).count
        return n + (n >= 2 ? 1 : 0)
    }

    func progress(of unitID: String) -> Int { return state.prog[unitID] ?? 0 }

    func unitStat(_ u: CourseUnit) -> UnitStat {
        let tot = nodeTotal(of: u)
        let n = min(progress(of: u.id), tot)
        return UnitStat(n: n, total: tot, done: n >= tot)
    }

    func advanceNode(unitID: String, to n: Int) {
        guard let f = findUnit(unitID) else { return }
        let total = nodeTotal(of: f.unit)
        let before = progress(of: unitID)
        let after = max(before, min(n, total))
        if after == before { return }
        mutate { $0.prog[unitID] = after }
        if after >= total && before < total { bump(.units) }
    }

    func unitDone(_ u: CourseUnit) -> Bool { return progress(of: u.id) >= nodeTotal(of: u) }

    /// Beschriftungen je Fach und Kursart (Prototyp: labelsOf).
    func labels(subjectID: String, kind: CourseKind) -> (a: String, b: String) {
        let sb = subject(id: subjectID)
        if kind == .vocab { return (a: sb.kind == .vocab ? sb.labelA : "Fremdsprache", b: "Deutsch") }
        return (a: sb.kind == .qa ? sb.labelA : "Begriff", b: sb.kind == .qa ? sb.labelB : "Erklärung")
    }

    func enrich(_ c: Card, course: Course, unit: CourseUnit) -> EnrichedCard {
        let lb = labels(subjectID: course.subj, kind: course.kind)
        let sb = subject(id: course.subj)
        let prepared = CardPrep.prepared(c, subject: course.subj, kind: course.kind)
        return EnrichedCard(card: prepared, unitID: unit.id, courseID: course.id, kind: course.kind, labelA: lb.a, labelB: lb.b, tts: sb.tts, subjectName: sb.name, subjectID: course.subj)
    }

    func courseCards(_ c: Course) -> [EnrichedCard] {
        var out: [EnrichedCard] = []
        for u in c.units { for card in u.cards { out.append(enrich(card, course: c, unit: u)) } }
        return out
    }

    func allCards(course: Course?) -> [EnrichedCard] {
        if let c = course { return courseCards(c) }
        return state.courses.flatMap { courseCards($0) }
    }

    func wordCount(_ c: Course) -> Int { return c.units.reduce(0) { $0 + $1.cards.count } }

    // MARK: Schwächen und Wiederholung

    func weakCards() -> [EnrichedCard] {
        var found: [(card: EnrichedCard, w: Int)] = []
        for co in state.courses {
            for u in co.units {
                for c in u.cards {
                    if let w = state.weakMap[c.id], w > 0 { found.append((card: enrich(c, course: co, unit: u), w: w)) }
                }
            }
        }
        // stabil nach Gewicht absteigend
        let indexed = found.enumerated().sorted { (x, y) -> Bool in
            if x.element.w != y.element.w { return x.element.w > y.element.w }
            return x.offset < y.offset
        }
        return indexed.map { $0.element.card }
    }

    /// Eine Fehlermarkierung dazu (Prototyp: S.weak[id] = (S.weak[id] || 0) + 1).
    func markWeak(cardID: String) {
        mutate { $0.weakMap[cardID] = ($0.weakMap[cardID] ?? 0) + 1 }
    }

    /// Eine Fehlermarkierung weniger; bei 0 verschwindet die Karte aus „Fehler üben“ (Prototyp: if (--S.weak[id] <= 0) delete).
    func clearWeak(cardID: String) {
        guard let w = state.weakMap[cardID] else { return }
        mutate { s in
            if w - 1 <= 0 { s.weakMap[cardID] = nil } else { s.weakMap[cardID] = w - 1 }
        }
    }

    func weakWeight(cardID: String) -> Int { return state.weakMap[cardID] ?? 0 }

    /// Karten, die heute wiederholt werden sollen (Leitner). Aktueller Kurs zuerst, dann nach Termin und Fehlerzahl.
    func dueCards(limit: Int) -> [EnrichedCard] {
        let t = now()
        var rows: [(card: EnrichedCard, due: Date, lapses: Int, cur: Bool)] = []
        let curID = currentCourse?.id
        for co in state.courses {
            for u in co.units {
                for c in u.cards {
                    if let e = state.srs[c.id], SRS.isDue(e, now: t) {
                        rows.append((card: enrich(c, course: co, unit: u), due: e.nextDue, lapses: e.lapses, cur: co.id == curID))
                    }
                }
            }
        }
        let sorted = rows.enumerated().sorted { (x, y) -> Bool in
            let a = x.element, b = y.element
            if a.cur != b.cur { return a.cur }
            if a.due != b.due { return a.due < b.due }
            if a.lapses != b.lapses { return a.lapses > b.lapses }
            return x.offset < y.offset
        }
        return sorted.prefix(max(0, limit)).map { $0.element.card }
    }

    var dueCount: Int {
        let t = now()
        var n = 0
        for co in state.courses {
            for u in co.units {
                for c in u.cards {
                    if let e = state.srs[c.id], SRS.isDue(e, now: t) { n += 1 }
                }
            }
        }
        return n
    }

    func recordReview(cardID: String, correct: Bool) {
        let t = now()
        mutate { $0.srs[cardID] = SRS.review($0.srs[cardID], correct: correct, now: t) }
    }

    func nextStep() -> NextStep {
        let co = currentCourse
        var open: NextStepLogic.OpenUnit? = nil
        if let co = co {
            for u in co.units where !unitDone(u) {
                let ch = chunks(of: u).count
                let n = min(progress(of: u.id), nodeTotal(of: u))
                let isTest = ch >= 2 && n >= ch
                open = NextStepLogic.OpenUnit(unitID: u.id, title: u.title, lessonNumber: min(n + 1, max(1, ch)), lessonTotal: max(1, ch), isTest: isTest)
                break
            }
        }
        return NextStepLogic.make(hasCourse: co != nil && !(co?.units.isEmpty ?? true), dueCount: dueCount, weakCount: weakCards().count,
                                  openUnit: open, xpToday: xpToday, goal: profile.goal)
    }

    // MARK: Truhen

    private func unitIndex(_ unitID: String) -> Int? {
        guard let f = findUnit(unitID) else { return nil }
        return f.course.units.firstIndex(where: { $0.id == unitID })
    }

    /// Seltenheit der Truhe einer Einheit (Prototyp: PATH_CH[i % 5]; i = Nummer der Einheit im Kurs).
    /// Die Truhe liegt pro Einheit einmal; `node` ist der Knoten, hinter dem sie steht, und wird nicht weiter ausgewertet.
    func chestRarity(unitID: String, node: Int) -> ChestRarity {
        return Chests.pathRarity(unitIndex: unitIndex(unitID) ?? 0)
    }

    func isChestOpened(unitID: String, node: Int) -> Bool { return state.chests[unitID] == true }

    /// Knoten, hinter dem die Truhe der Einheit liegt (nur Einheiten mit mindestens 2 Lektionen haben eine).
    func chestNode(unitID: String) -> Int? {
        guard let f = findUnit(unitID) else { return nil }
        return Chests.midNode(chunkCount: chunks(of: f.unit).count)
    }

    /// Truhe bereit: die Lektion davor ist geschafft (Prototyp: ready = pr > mid).
    func isChestReady(unitID: String) -> Bool {
        guard let f = findUnit(unitID), let mid = Chests.midNode(chunkCount: chunks(of: f.unit).count) else { return false }
        return min(progress(of: unitID), nodeTotal(of: f.unit)) > mid
    }

    func openChest(unitID: String, node: Int) -> ChestReward? {
        guard isChestReady(unitID: unitID), state.chests[unitID] != true else { return nil }
        let r = chestRarity(unitID: unitID, node: node)
        mutate { $0.chests[unitID] = true }
        bonusXp(r.xp)
        grantChestExtras(r)
        return ChestReward(rarity: r, xp: r.xp)
    }

    // MARK: Quests, Liga, Abzeichen

    func questList(_ scope: QuestScope) -> [QuestItem] {
        return Quests.list(scope, state: state, now: now())
    }

    func allQuestItems() -> [QuestItem] { return Quests.all(state: state, now: now()) }

    func claimQuest(_ scope: QuestScope, id: String) -> Int {
        let t = now()
        let prefix = scope.rawValue + ":"
        let qid = id.hasPrefix(prefix) ? String(id.dropFirst(prefix.count)) : id
        guard let q = questList(scope).first(where: { $0.id == qid }), q.done, !q.claimed else { return 0 }
        mutate { s in
            s.claimed[Quests.key(scope, qid, now: t)] = true
        }
        bonusXp(q.reward)
        grantChestExtras(Chests.scopeRarity(scope))
        mutate { s in
            s.st.claims += 1
            Quests.pruneClaimed(&s.claimed, now: t)
        }
        return q.reward
    }

    var claimable: Int { return Quests.claimable(state: state, now: now()) }
    var hoursLeftToday: Int { return CalendarKeys.hoursLeftToday(now: now()) }
    var daysLeftWeek: Int { return CalendarKeys.daysLeftWeek(now: now()) }
    var daysLeftMonth: Int { return CalendarKeys.daysLeftMonth(now: now()) }

    var tiers: [TierDef] { return content.tiers }

    /// Ligastand mit eventuellem Wochenwechsel, rein berechnet.
    private var leagueNow: (state: LeagueState, promoted: Bool) {
        return LeagueEngine.rolled(state.lg, weekKey: CalendarKeys.mondayKey(now: now()), tierCount: content.tiers.count,
                                   myName: myName, botNames: content.botNames)
    }

    /// Schreibt einen fälligen Wochenwechsel der Liga in den Zustand (Prototyp: ensureLeague).
    func ensureLeague() {
        let r = leagueNow
        if r.state != state.lg {
            mutate { s in
                s.lg = r.state
                if r.promoted { s.st.promos += 1 }
            }
        }
    }

    var leagueTier: Int { return max(0, min(content.tiers.count - 1, leagueNow.state.tier)) }
    var leagueXP: Int { return leagueNow.state.xp }
    var leagueResult: LeagueResult? { return nil }   // Es gibt keine Ligen mehr: keine Auf- und Abstiegs-Auswertung

    func dismissLeagueResult() {
        ensureLeague()
        if state.lg.result != nil { mutate { $0.lg.result = nil } }
    }

    func standings() -> [LeagueRow] {
        let lg = leagueNow.state
        return LeagueEngine.standings(tier: lg.tier, week: lg.week, f: CalendarKeys.weekFrac(now: now()), myXp: lg.xp, myName: myName, botNames: content.botNames)
    }

    func boardRows(_ kind: BoardKind) -> [LeagueRow] {
        if kind == .league { return standings() }
        return LeagueEngine.boardRows(kind: kind, myStreak: streak, myXp: state.st.xp, myName: myName, botNames: content.botNames)
    }

    var allBadges: [BadgeDef] {
        return Badges.all.map { Badges.badgeDef($0, earned: state.badges.contains($0.id)) }
    }

    func checkBadges() -> [BadgeDef] {
        var got: [BadgeDef] = []
        var ids: [String] = []
        for d in Badges.all where !state.badges.contains(d.id) && d.ok(state) {
            ids.append(d.id)
            got.append(Badges.badgeDef(d, earned: true))
        }
        if !ids.isEmpty { mutate { $0.badges.append(contentsOf: ids) } }
        return got
    }

    // MARK: Spiele

    var games: [GameInfo] {
        return [
            GameInfo(id: .mem, name: "Memory", color: "blue", icon: "cards", minCards: 6, subtitle: "Paare aufdecken", xpText: "bis 15 XP",
                     rule: "Decke zwei Karten auf. Gehören Wort und Übersetzung zusammen, bleiben sie offen. Je weniger Züge, desto mehr Sterne.",
                     need: "Für Memory brauchst du mindestens 6 verschiedene Wörter in deinem Kurs."),
            GameInfo(id: .race, name: "Paare-Rennen", color: "orange", icon: "timer", minCards: 6, subtitle: "60 Sekunden, Wort und Übersetzung", xpText: "bis 20 XP",
                     rule: "Du hast 60 Sekunden. Tippe ein Wort und die passende Übersetzung. Jedes gefundene Paar wird sofort durch ein neues ersetzt.",
                     need: "Für das Paare-Rennen brauchst du mindestens 6 verschiedene Wörter in deinem Kurs."),
            GameInfo(id: .salat, name: "Wortsalat", color: "purple", icon: "tiles", minCards: 3, subtitle: "Buchstaben ordnen", xpText: "bis 18 XP",
                     rule: "Setze die Buchstaben in die richtige Reihenfolge. Ein Hinweis zeigt dir den nächsten Buchstaben, bringt aber weniger XP.",
                     need: "Für den Wortsalat brauchst du mindestens 3 einzelne Wörter bis 12 Buchstaben."),
            GameInfo(id: .blitz, name: "Blitzrunde", color: "red", icon: "bolt", minCards: 4, subtitle: "60 Sekunden, 4 Antworten", xpText: "bis 25 XP",
                     rule: "Du hast 60 Sekunden und vier Antworten pro Frage. Je mehr richtig, desto höher dein Rekord.",
                     need: "Für die Blitzrunde brauchst du mindestens 4 Wörter in deinem Kurs."),
            GameInfo(id: .regen, name: "Wortregen", color: "blue", icon: "leaf", minCards: 6, subtitle: "Wörter fallen, fang sie auf", xpText: "bis 25 XP",
                     rule: "Ein Wort fällt vom Himmel. Tippe unten die richtige Übersetzung, bevor es den Boden erreicht. Es wird immer schneller. Drei Wörter dürfen fallen.",
                     need: "Für den Wortregen brauchst du mindestens 6 verschiedene Wörter in deinem Kurs."),
            GameInfo(id: .raten, name: "Buchstabenraten", color: "gold", icon: "mushroom", minCards: 3, subtitle: "Wort Buchstabe für Buchstabe", xpText: "bis 20 XP",
                     rule: "Du siehst die Übersetzung. Rate das Wort Buchstabe für Buchstabe. Sechs Fehlversuche hast du je Wort, fünf Wörter je Runde.",
                     need: "Für das Buchstabenraten brauchst du mindestens 3 einzelne Wörter bis 12 Buchstaben."),
            GameInfo(id: .wisch, name: "Wisch-Quiz", color: "green", icon: "cards", minCards: 4, subtitle: "Stimmt oder stimmt nicht?", xpText: "bis 20 XP",
                     rule: "Ein Paar erscheint. Wisch nach rechts, wenn es stimmt, nach links, wenn nicht. 45 Sekunden, so viele wie möglich.",
                     need: "Für das Wisch-Quiz brauchst du mindestens 4 Wörter in deinem Kurs.")
        ]
    }

    private func gameInfo(_ g: GameKind) -> GameInfo {
        return games.first(where: { $0.id == g }) ?? games[0]
    }

    /// Prototyp: saladOk = !c.nt && /^[\p{L}][\p{L}'’-]{2,11}$/u.test(trim(c.a))
    private static let saladRegex = try? NSRegularExpression(pattern: "^[\\p{L}][\\p{L}'’-]{2,11}$", options: [])
    private func saladOk(_ c: EnrichedCard) -> Bool {
        if c.card.nt == true { return false }
        let s = c.card.a.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let rx = AppStore.saladRegex else { return false }
        return rx.firstMatch(in: s, options: [], range: NSRange(location: 0, length: (s as NSString).length)) != nil
    }

    /// Wörter fürs Spiel: erst aus dem aktuellen Kurs, sonst aus allen. Doppelte Wörter oder Übersetzungen fliegen raus,
    /// damit jedes Paar eindeutig ist (Prototyp: gamePool). Wird auch für die Oberfläche der Spiele gebraucht.
    func gamePool(_ g: GameKind, preferShort: Bool? = nil) -> GamePool? {
        let info = gameInfo(g)
        var filter: ((EnrichedCard) -> Bool)? = nil
        if g == .salat || g == .raten { filter = { [unowned self] c in self.saladOk(c) } }
        let activeFilter = filter
        let short = preferShort ?? (g == .mem || g == .race || g == .regen || g == .wisch)
        let uniq: ([EnrichedCard]) -> [EnrichedCard] = { cards in
            var a = Set<String>(), b = Set<String>()
            var out: [EnrichedCard] = []
            for c in cards {
                if let f = activeFilter, !f(c) { continue }
                let na = AnswerJudge.norm(c.card.a), nb = AnswerJudge.norm(c.card.b)
                if na.isEmpty || nb.isEmpty || na == nb || a.contains(na) || b.contains(nb) { continue }
                a.insert(na); b.insert(nb)
                out.append(c)
            }
            return out
        }
        let co = currentCourse
        var cards = uniq(allCards(course: co))
        var scope = co
        if cards.count < info.minCards {
            cards = uniq(allCards(course: nil))
            scope = nil
        }
        if cards.count < info.minCards { return nil }
        if short {
            let sh = cards.filter { $0.card.a.utf16.count <= 20 && $0.card.b.utf16.count <= 22 }
            if sh.count >= info.minCards { cards = sh }
        }
        return GamePool(cards: cards, title: scope?.title ?? "Alle Kurse", courseID: scope?.id)
    }

    func canPlay(_ g: GameKind) -> Bool { return gamePool(g, preferShort: false) != nil }

    func best(_ g: GameKind) -> Int? { return state.best[g.rawValue] }

    func bestText(_ g: GameKind) -> String {
        guard let b = best(g) else { return g == .salat ? "" : "Noch kein Rekord" }
        switch g {
        case .mem: return "Rekord: \(b) Züge"
        case .race: return "Rekord: \(b) Paare"
        case .blitz, .wisch: return "Rekord: \(b) richtig"
        case .regen: return "Rekord: \(b) gefangen"
        case .raten: return "Rekord: \(b) Wörter"
        case .salat: return ""
        }
    }

    /// Spielende: Rekord prüfen (Memory: weniger Züge ist besser; Rennen und Blitz: nur bei mindestens 1 Treffer; Wortsalat hat keinen Rekord),
    /// dann XP, Tageszähler „Spiele“ und Gesamtzähler (nur bei XP > 0, wie im Prototyp).
    func recordGame(_ g: GameKind, score: Int, xp: Int) -> Bool {
        var isRecord = false
        switch g {
        case .mem:
            if let b = best(g) { isRecord = score < b } else { isRecord = true }
        case .race, .blitz, .regen, .raten, .wisch:
            if score > 0 {
                if let b = best(g) { isRecord = score > b } else { isRecord = true }
            }
        case .salat:
            isRecord = false
        }
        if isRecord { mutate { $0.best[g.rawValue] = score } }
        if xp > 0 {
            addXp(xp)
            bump(.games)
        }
        return isRecord
    }

    // MARK: Lektionen

    /// Baut die Aufgaben-Fabrik mit den Fähigkeiten des Geräts (Stimme, Mikrofon).
    func lessonBuilder() -> LessonBuilder {
        let tts = ttsAvailable
        var b = LessonBuilder(
            poolFor: { [unowned self] c in
                if let f = self.findUnit(c.unitID) { return self.courseCards(f.course) }
                return [c]
            },
            canHear: { c in
                guard let lang = c.tts else { return false }
                return tts(lang)
            },
            micAvailable: micAvailable())
        if let c = currentCourse {
            var p = LessonPlanner(subject: c.subj, prefs: LessonPrefs.from(wishes: learnerWishes(for: c)), facts: c.info?.facts ?? [])
            p.cardsKind = c.kind
            b.planner = p
            if let tasks = c.tasks, !tasks.isEmpty {
                b.authoredTasks = tasks
                var byID: [String: EnrichedCard] = [:]
                for e in courseCards(c) { byID[e.card.id] = e }
                b.cardsByID = byID
                b.weakOf = { [unowned self] id in Double(self.weakWeight(cardID: id)) }
            }
        }
        return b
    }

    /// v3: Lernwünsche für einen Kurs (aus dem Sprachmodus) plus allgemeine Wünsche.
    func learnerWishes(for c: Course) -> [String] {
        return (c.wishes ?? []) + (state.ex.wishes ?? [])
    }

    /// v3: Lernwunsch speichern (für den aktuellen Kurs oder allgemein). Höchstens 8 je Liste, neue zuerst.
    func addWish(_ text: String, courseWide: Bool = true) {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { return }
        let id = currentCourseID
        if courseWide && !id.isEmpty {
            mutate { s in
                if let i = s.courses.firstIndex(where: { $0.id == id }) {
                    var w = s.courses[i].wishes ?? []
                    w.removeAll { $0.lowercased() == t.lowercased() }
                    w.insert(t, at: 0)
                    s.courses[i].wishes = Array(w.prefix(8))
                }
            }
        } else {
            mutate { s in
                var w = s.ex.wishes ?? []
                w.removeAll { $0.lowercased() == t.lowercased() }
                w.insert(t, at: 0)
                s.ex.wishes = Array(w.prefix(8))
            }
        }
    }

    /// v3: Was sich der Sprachmodus über das Lernen merkt (höchstens 12 kurze Sätze, neue zuerst).
    var voiceMemory: [String] { return state.ex.voiceMemory ?? [] }
    func addVoiceMemory(_ text: String) {
        let t = String(text.trimmingCharacters(in: .whitespacesAndNewlines).prefix(160))
        guard !t.isEmpty else { return }
        mutate { s in
            var m = s.ex.voiceMemory ?? []
            m.removeAll { $0.lowercased() == t.lowercased() }
            m.insert(t, at: 0)
            s.ex.voiceMemory = Array(m.prefix(12))
        }
    }
    func clearVoiceMemory() { mutate { $0.ex.voiceMemory = nil } }

    /// v3: Lernwünsche löschen (aktueller Kurs und allgemein).
    func clearWishes() {
        let id = currentCourseID
        mutate { s in
            s.ex.wishes = nil
            if let i = s.courses.firstIndex(where: { $0.id == id }) { s.courses[i].wishes = nil }
        }
    }

    /// Vier Antworten zu einer Karte (Prototyp: mcOpts); die Spiele (Blitzrunde) und der Sprachmodus brauchen das auch.
    func mcOptions(_ c: EnrichedCard, dir: String) -> [McOption] {
        return lessonBuilder().mcOpts(c, dir: dir)
    }

    func makeLesson(cards: [EnrichedCard], mode: LessonMode) -> LessonSession {
        let session = LessonSession(store: self, cards: cards, mode: mode, unitID: nil, node: nil)
        sessionHook?(session)
        return session
    }

    func lessonForNode(unit: CourseUnit, node: Int) -> LessonSession {
        var u = unit
        var course: Course
        if let f = findUnit(unit.id) {
            u = f.unit
            course = f.course
        } else {
            course = Course(id: "", title: "", subj: "xx", kind: .qa, units: [unit])
        }
        let ch = chunks(of: u)
        let test = (node == ch.count)
        let chosen: [Card] = test ? u.cards : (node >= 0 && node < ch.count ? ch[node] : (ch.first ?? []))
        let cards = chosen.map { enrich($0, course: course, unit: u) }
        let session = LessonSession(store: self, cards: cards, mode: test ? .test : .lesson, unitID: u.id, node: node)
        sessionHook?(session)
        return session
    }

    /// Karten fürs Piks-Training (Prototyp: startTrain): bis zu 6 Fehlerkarten, mit Füllern aus dem Kurs auf mindestens 4 aufgefüllt.
    func trainingCards() -> [EnrichedCard] {
        let w = weakCards()
        if w.isEmpty { return [] }
        let ids = Set(w.map { $0.card.id })
        let lessonBuilder = self.lessonBuilder()
        let fill = lessonBuilder.shuffle(allCards(course: currentCourse).filter { !ids.contains($0.card.id) })
        let take = max(4, min(6, w.count))
        return Array((Array(w.prefix(6)) + fill).prefix(take))
    }

    /// Karten für „Üben und 1 Herz holen“ (Prototyp: H.refill): bis zu 5 Karten aus `base`, sonst aus den Fehlern, sonst aus dem Kurs.
    func refillCards(base: [EnrichedCard]) -> [EnrichedCard] {
        var pool = base.count >= 2 ? base : weakCards()
        if pool.count < 2 { pool = allCards(course: currentCourse) }
        return Array(lessonBuilder().shuffle(pool).prefix(5))
    }

    /// Karten für den Fokus-Sprint: fällige und schwache zuerst, dann der Rest des aktuellen Kurses (bis 12).
    func focusCards() -> [EnrichedCard] {
        var out: [EnrichedCard] = []
        var seen = Set<String>()
        func add(_ list: [EnrichedCard]) {
            for c in list where out.count < 12 && !seen.contains(c.card.id) {
                seen.insert(c.card.id)
                out.append(c)
            }
        }
        add(dueCards(limit: 12))
        add(weakCards())
        let rest = lessonBuilder().shuffle(allCards(course: currentCourse))
        add(rest)
        return out
    }

    /// Karten für die KI-Mini-Lektion aus den Schwächen (bis 6).
    func miniCards() -> [EnrichedCard] { return Array(weakCards().prefix(6)) }

    // MARK: Texte im Ton des Profils

    func say(_ key: SayKey) -> String {
        let t = content.sayPack(tone: profile.tone)
        switch key {
        case .ok: return t.ok.randomElement() ?? "Richtig!"
        case .no: return t.no.randomElement() ?? "Nicht ganz."
        case .typo: return t.typo
        case .done: return t.done
        case .hi: return content.greeting(tone: profile.tone, name: profile.firstName)
        case .nudge: return t.nudge
        }
    }

    /// Tipp des Tages (Prototyp: PIKS_TIPS[Tag des Monats % Anzahl]).
    func tip() -> String {
        let tips = content.piksTips
        if tips.isEmpty { return "" }
        return tips[CalendarKeys.dayOfMonth(now: now()) % tips.count]
    }

    func knowledgeAnswer(for text: String) -> (title: String, text: String)? {
        guard let e = content.knowledge(for: text) else { return nil }
        let body = e.formula.isEmpty ? e.text : e.text + "\n\n" + e.formula
        return (title: e.title, text: body)
    }

    // MARK: Erweiterungen (nicht im Vertrag)

    /// Inhalte für Onboarding und Einstellungen (Namen: ContentStore).
    var contentStore: ContentStore { return content }

    /// Chat-XP: +2 für eine richtige Antwort oder einen englischen Satz, höchstens 20 XP pro Tag (Supervok 40, Maxvok 60; Prototyp: chatXp). Liefert die vergebenen XP.
    @discardableResult
    func awardChatXp() -> Int {
        let k = CalendarKeys.dayKey(0, now: now())
        let d = dayStats(k)
        if d.cxp >= plan.chatXpCap { return 0 }
        mutate { s in
            var x = s.ds[k] ?? DayStats()
            x.cxp += 2
            s.ds[k] = x
        }
        addXp(2)
        return 2
    }

    /// Wochenübersicht der Serie (Mo ... So) für den Serien-Bildschirm: (Kürzel, hat gelernt, ist heute).
    func weekDots() -> [(label: String, on: Bool, today: Bool)] {
        let names = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]
        let keys = CalendarKeys.weekKeys(now: now())
        let t = CalendarKeys.dayKey(0, now: now())
        var out: [(label: String, on: Bool, today: Bool)] = []
        for (i, k) in keys.enumerated() { out.append((label: names[i], on: dayStats(k).xp > 0, today: k == t)) }
        return out
    }

    /// Serien-Meilenstein-Truhe für diese Serienlänge (3, 7, 14, 30 ...), sonst nil.
    func milestoneChest(forStreak n: Int) -> ChestRarity? { return Chests.milestone(streak: n) }
    func chestRarity(for scope: QuestScope) -> ChestRarity { return Chests.scopeRarity(scope) }

    /// Alle Daten als JSON (Einstellungen → Daten exportieren).
    func exportAllData() -> Data? { return StateFile.encode(state) }

    /// Daten aus JSON ersetzen (Einstellungen → Daten importieren). false, wenn die Datei nicht lesbar ist.
    @discardableResult
    func importAllData(_ data: Data) -> Bool {
        guard let s = try? StateFile.makeDecoder().decode(AppState.self, from: data) else { return false }
        state = s
        refreshSamples()
        ensureLeague()
        normalizeHearts()
        flush()
        return true
    }

    /// Einheit aus Kurs entfernen oder Karten ändern geht über updateCourse; Fortschritt einer Einheit zurücksetzen:
    func resetProgress(unitID: String) {
        mutate { s in
            s.prog[unitID] = nil
            s.chests[unitID] = nil
        }
    }

    // MARK: Hilfen für LessonSession

    /// Setzt den Fortschritt einer Einheit, wenn der Knoten der aktuelle war (Prototyp: if (L.node === pr.n) pr.n++).
    func completeNode(unitID: String, node: Int) {
        guard findUnit(unitID) != nil else { return }
        if progress(of: unitID) == node {
            advanceNode(unitID: unitID, to: node + 1)
        }
    }
}
