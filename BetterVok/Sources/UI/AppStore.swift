import Foundation
import SwiftUI

/// Nächste Lektion für die „Weiter lernen“-Karte.
struct NextLesson {
    let course: Course
    let lesson: Lesson
    let number: Int   // 1-basiert
}

/// Zentraler Zustand der App (Profil, Kurse, XP, Serie). Wird als JSON gespeichert.
@MainActor
final class AppStore: ObservableObject {
    @Published var profile: UserProfile { didSet { scheduleSave() } }
    @Published var courses: [Course] { didSet { scheduleSave() } }
    @Published var xp: Int { didSet { scheduleSave() } }
    @Published var streak: Int { didSet { scheduleSave() } }
    @Published var lastDay: String? { didSet { scheduleSave() } }
    @Published var completedLessonIDs: Set<UUID> { didSet { scheduleSave() } }
    @Published var lastCourseID: UUID? { didSet { scheduleSave() } }

    private var saveTask: Task<Void, Never>?

    // MARK: Speicherformat

    private struct Snapshot: Codable {
        var version: Int = 1
        var profile: UserProfile = UserProfile()
        var courses: [Course] = []
        var xp: Int = 0
        var streak: Int = 0
        var lastDay: String? = nil
        var completedLessonIDs: Set<UUID> = []
        var lastCourseID: UUID? = nil

        init() {}

        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            version = try c.decodeIfPresent(Int.self, forKey: .version) ?? 1
            profile = try c.decodeIfPresent(UserProfile.self, forKey: .profile) ?? UserProfile()
            courses = try c.decodeIfPresent([Course].self, forKey: .courses) ?? []
            xp = try c.decodeIfPresent(Int.self, forKey: .xp) ?? 0
            streak = try c.decodeIfPresent(Int.self, forKey: .streak) ?? 0
            lastDay = try c.decodeIfPresent(String.self, forKey: .lastDay)
            completedLessonIDs = try c.decodeIfPresent(Set<UUID>.self, forKey: .completedLessonIDs) ?? []
            lastCourseID = try c.decodeIfPresent(UUID.self, forKey: .lastCourseID)
        }
    }

    // MARK: Start

    init() {
        if let snap = AppStore.load() {
            profile = snap.profile
            courses = snap.courses
            xp = snap.xp
            streak = snap.streak
            lastDay = snap.lastDay
            completedLessonIDs = snap.completedLessonIDs
            lastCourseID = snap.lastCourseID
        } else {
            // Erster Start: Beispielkurs mit echten Vokabeln und fertigen Lektionen.
            profile = UserProfile()
            courses = [AppStore.makeSampleCourse()]
            xp = 0
            streak = 0
            lastDay = nil
            completedLessonIDs = []
            lastCourseID = nil
        }

        // Nur für Store-Screenshots (Startargument -BVDemo), sonst wirkungslos.
        if let demo = DemoMode.screen {
            if demo == "onboarding" {
                profile.onboardingDone = false
            } else {
                profile.firstName = "Mia"
                profile.onboardingDone = true
                xp = 240
                streak = 6
                lastDay = nil
                if let first = courses.first?.lessons.first {
                    completedLessonIDs.insert(first.id)
                }
            }
        }
    }

    static func makeSampleCourse() -> Course {
        let pairs: [(String, String)] = [
            ("the apple", "der Apfel"),
            ("the house", "das Haus"),
            ("to run", "rennen"),
            ("the friend", "der Freund"),
            ("to learn", "lernen"),
            ("the school", "die Schule"),
            ("the book", "das Buch"),
            ("to write", "schreiben"),
            ("the weather", "das Wetter"),
            ("I am hungry", "Ich habe Hunger"),
            ("How are you?", "Wie geht es dir?"),
            ("Where is the station?", "Wo ist der Bahnhof?")
        ]
        let vocab = pairs.map { VocabItem(term: $0.0, translation: $0.1) }
        return LocalExerciseBuilder.makeCourse(title: "Englisch · Beispielkurs", subject: "Englisch", vocab: vocab)
    }

    // MARK: Kurse

    func course(id: UUID) -> Course? {
        courses.first { $0.id == id }
    }

    func addCourse(_ course: Course) {
        courses.insert(course, at: 0)
    }

    func deleteCourse(id: UUID) {
        guard let target = self.course(id: id) else { return }
        for lesson in target.lessons {
            completedLessonIDs.remove(lesson.id)
        }
        courses.removeAll { $0.id == id }
        if lastCourseID == id { lastCourseID = nil }
    }

    /// (abgeschlossen, gesamt) für einen Kurs.
    func progress(for course: Course) -> (done: Int, total: Int) {
        let done = course.lessons.filter { completedLessonIDs.contains($0.id) }.count
        return (done, course.lessons.count)
    }

    func isCompleted(_ lesson: Lesson) -> Bool {
        completedLessonIDs.contains(lesson.id)
    }

    /// Erste noch nicht abgeschlossene Lektion (zuletzt gespielter Kurs zuerst).
    func nextLesson() -> NextLesson? {
        var ordered = courses
        if let id = lastCourseID, let index = ordered.firstIndex(where: { $0.id == id }) {
            let preferred = ordered.remove(at: index)
            ordered.insert(preferred, at: 0)
        }
        for course in ordered {
            for (index, lesson) in course.lessons.enumerated() where !completedLessonIDs.contains(lesson.id) {
                return NextLesson(course: course, lesson: lesson, number: index + 1)
            }
        }
        return nil
    }

    // MARK: Fortschritt

    /// Wird nach einer geschafften Lektion aufgerufen: XP, Serie, Abschluss.
    func completeLesson(courseID: UUID, lessonID: UUID, xp gained: Int) {
        xp += max(0, gained)
        completedLessonIDs.insert(lessonID)
        lastCourseID = courseID

        let today = AppStore.dayString(Date())
        if lastDay != today {
            if lastDay == AppStore.dayString(AppStore.daysAgo(1)) {
                streak += 1
            } else {
                streak = 1
            }
            lastDay = today
        }
    }

    /// Serie, die der Nutzer gerade sieht (0, wenn er gestern und heute nicht gelernt hat).
    var currentStreak: Int {
        guard let last = lastDay else { return 0 }
        if last == AppStore.dayString(Date()) || last == AppStore.dayString(AppStore.daysAgo(1)) {
            return streak
        }
        return 0
    }

    var practicedToday: Bool {
        lastDay == AppStore.dayString(Date())
    }

    /// XP, Serie und abgeschlossene Lektionen zurücksetzen. Kurse und Profil bleiben.
    func resetProgress() {
        xp = 0
        streak = 0
        lastDay = nil
        completedLessonIDs = []
        lastCourseID = nil
    }

    // MARK: Datum

    private static let dayFormatter: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.calendar = Calendar(identifier: .gregorian)
        f.dateFormat = "yyyy-MM-dd"
        return f
    }()

    static func dayString(_ date: Date) -> String {
        dayFormatter.string(from: date)
    }

    private static func daysAgo(_ days: Int) -> Date {
        Calendar.current.date(byAdding: .day, value: -days, to: Date()) ?? Date().addingTimeInterval(-86_400 * Double(days))
    }

    // MARK: Speichern

    private static var fileURL: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        return base
            .appendingPathComponent("BetterVok", isDirectory: true)
            .appendingPathComponent("state.json", isDirectory: false)
    }

    private static func load() -> Snapshot? {
        let url = fileURL
        guard let data = try? Data(contentsOf: url) else { return nil }
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        do {
            return try decoder.decode(Snapshot.self, from: data)
        } catch {
            // Beschädigte Datei beiseitelegen statt überschreiben.
            let backup = url.deletingLastPathComponent().appendingPathComponent("state.corrupt.json")
            try? FileManager.default.removeItem(at: backup)
            try? FileManager.default.moveItem(at: url, to: backup)
            return nil
        }
    }

    private func scheduleSave() {
        saveTask?.cancel()
        saveTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 400_000_000)
            if Task.isCancelled { return }
            self?.saveNow()
        }
    }

    /// Sofort speichern (z. B. wenn die App in den Hintergrund geht).
    func flush() {
        saveTask?.cancel()
        saveNow()
    }

    private func saveNow() {
        var snap = Snapshot()
        snap.profile = profile
        snap.courses = courses
        snap.xp = xp
        snap.streak = streak
        snap.lastDay = lastDay
        snap.completedLessonIDs = completedLessonIDs
        snap.lastCourseID = lastCourseID

        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        guard let data = try? encoder.encode(snap) else { return }
        let url = AppStore.fileURL
        do {
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            try data.write(to: url, options: .atomic)
        } catch {
            // Speichern ist best effort; beim nächsten Änderungsschritt wird es erneut versucht.
        }
    }
}
