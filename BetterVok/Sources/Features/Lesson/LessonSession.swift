import Foundation

/// Wunsch, eine Lektion zu spielen (für fullScreenCover(item:)).
struct LessonPlay: Identifiable {
    let course: Course
    let lesson: Lesson
    var id: UUID { lesson.id }
}

/// Zustand einer laufenden Lektion: Warteschlange, Herzen, Combo, Wiederholungen.
final class LessonSession: ObservableObject {
    struct Item: Identifiable {
        let id = UUID()
        let exercise: Exercise
        let isRetry: Bool
    }

    struct Feedback {
        let isCorrect: Bool
        let correctText: String
    }

    static let maxHearts = 5

    let lesson: Lesson

    @Published private(set) var queue: [Item] = []
    @Published private(set) var index = 0
    @Published private(set) var hearts = LessonSession.maxHearts
    @Published private(set) var combo = 0
    @Published private(set) var bestCombo = 0
    @Published private(set) var solved = 0
    @Published private(set) var firstTryCorrect = 0
    @Published private(set) var feedback: Feedback? = nil
    @Published private(set) var isFinished = false
    @Published private(set) var isOutOfHearts = false

    init(lesson: Lesson) {
        self.lesson = lesson
        reset()
    }

    var current: Item? {
        index < queue.count ? queue[index] : nil
    }

    var total: Int { lesson.exercises.count }

    /// 0...1: so viele Aufgaben sind richtig gelöst.
    var progress: Double {
        total == 0 ? 1 : min(1, Double(solved) / Double(total))
    }

    /// XP = 10 + 2 je richtiger Antwort im ersten Versuch.
    var xpGained: Int { 10 + 2 * firstTryCorrect }

    func reset() {
        queue = lesson.exercises.map { Item(exercise: $0, isRetry: false) }
        index = 0
        hearts = LessonSession.maxHearts
        combo = 0
        bestCombo = 0
        solved = 0
        firstTryCorrect = 0
        feedback = nil
        isOutOfHearts = false
        isFinished = queue.isEmpty
    }

    /// Antwort der aktuellen Aufgabe melden.
    func submit(isCorrect: Bool, correctText: String) {
        guard feedback == nil, let item = current else { return }
        if isCorrect {
            combo += 1
            bestCombo = max(bestCombo, combo)
            solved += 1
            if !item.isRetry { firstTryCorrect += 1 }
        } else {
            combo = 0
            hearts = max(0, hearts - 1)
            // Falsche Aufgaben kommen am Ende noch einmal.
            queue.append(Item(exercise: item.exercise, isRetry: true))
        }
        feedback = Feedback(isCorrect: isCorrect, correctText: correctText)
    }

    /// Nach dem Feedback zur nächsten Aufgabe.
    func advance() {
        guard feedback != nil else { return }
        feedback = nil
        if hearts <= 0 {
            isOutOfHearts = true
            return
        }
        index += 1
        if index >= queue.count {
            isFinished = true
        }
    }
}
