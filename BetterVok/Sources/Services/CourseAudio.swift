import Foundation

// ============================================================================
// Sprachdateien aus Kurs-ZIPs (von ElevenLabs über den Kursbauer-Skill oder aus einem Export).
// Liegen unter Application Support/CourseAudio/<Kurs-ID>/<Dateiname>.
// Index: gesprochener Text (Wort oder Beispielsatz einer Karte) → Datei. SpeechService schaut dort zuerst nach:
// gibt es eine fertige Aufnahme, wird sie abgespielt, sonst spricht die normale Stimme.
// Grenze: Steht derselbe Text in zwei Kursen mit verschiedenen Aufnahmen, gewinnt der zuletzt aufgebaute Kurs.
// ============================================================================

@MainActor
final class CourseAudio {
    static let shared = CourseAudio()

    private var byText: [String: URL] = [:]
    private var byFile: [String: URL] = [:]

    static func root() -> URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first ?? FileManager.default.temporaryDirectory
        let dir = base.appendingPathComponent("CourseAudio", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    static func dir(_ courseID: String) -> URL {
        let safe = courseID.filter { $0.isLetter || $0.isNumber || $0 == "-" || $0 == "_" }
        return root().appendingPathComponent(safe.isEmpty ? "x" : safe, isDirectory: true)
    }

    /// Einheitliche Schreibweise für den Index: klein, Leerräume zusammengezogen.
    static func key(_ text: String) -> String {
        return text.lowercased().components(separatedBy: .whitespacesAndNewlines).filter { !$0.isEmpty }.joined(separator: " ")
    }

    /// Speichert die Dateien des Kurses (ersetzt frühere).
    static func save(_ audio: [String: [UInt8]], courseID: String) throws {
        let d = dir(courseID)
        try? FileManager.default.removeItem(at: d)
        try FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        for (name, bytes) in audio {
            try Data(bytes).write(to: d.appendingPathComponent(CourseZip.safeFileName(name)), options: .atomic)
        }
    }

    static func remove(courseID: String) {
        try? FileManager.default.removeItem(at: dir(courseID))
    }

    /// Alle Dateien, die der Kurs braucht (für den ZIP-Export).
    static func collect(_ course: Course) -> [String: [UInt8]] {
        var names = Set<String>()
        for u in course.units { for c in u.cards { if let a = c.audio { names.insert(a) }; if let a = c.exAudio { names.insert(a) } } }
        for t in course.tasks ?? [] { if let a = t.audio { names.insert(a) } }
        var out: [String: [UInt8]] = [:]
        let d = dir(course.id)
        for n in names {
            if let data = try? Data(contentsOf: d.appendingPathComponent(CourseZip.safeFileName(n))) { out[n] = Array(data) }
        }
        return out
    }

    /// Index neu aufbauen (beim Start, nach Import und Löschen).
    func rebuild(_ courses: [Course]) {
        byText = [:]
        byFile = [:]
        let fm = FileManager.default
        // Ordner gelöschter Kurse aufräumen
        let keep = Set(courses.map { Self.dir($0.id).lastPathComponent })
        if let dirs = try? fm.contentsOfDirectory(at: Self.root(), includingPropertiesForKeys: nil) {
            for d in dirs where !keep.contains(d.lastPathComponent) { try? fm.removeItem(at: d) }
        }
        for c in courses where c.hasAudio == true {
            let d = Self.dir(c.id)
            func file(_ n: String?) -> URL? {
                guard let n = n else { return nil }
                let u = d.appendingPathComponent(CourseZip.safeFileName(n))
                return fm.fileExists(atPath: u.path) ? u : nil
            }
            for u in c.units {
                for card in u.cards {
                    if let f = file(card.audio) { byText[Self.key(card.a)] = f; byFile[card.audio ?? ""] = f }
                    if let ex = card.ex?.first, let f = file(card.exAudio) { byText[Self.key(ex)] = f; byFile[card.exAudio ?? ""] = f }
                }
            }
            for t in c.tasks ?? [] { if let f = file(t.audio) { byFile[t.audio ?? ""] = f } }
        }
    }

    func url(forSpoken text: String) -> URL? { return byText[Self.key(text)] }
    func url(forFile name: String) -> URL? { return byFile[name] }
    var isEmpty: Bool { return byText.isEmpty && byFile.isEmpty }
}
