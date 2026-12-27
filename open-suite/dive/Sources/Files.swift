import AppKit

/// Legt Dateien an, die eine App dann öffnet. Das ist oft viel schneller und genauer,
/// als alles einzeln zu klicken. Nur im Ordner „Dive“ in deinem Benutzerordner,
/// und nie über etwas Vorhandenes drüber.
enum Files {
    nonisolated(unsafe) static var root = FileManager.default.homeDirectoryForCurrentUser.appending(path: "Dive")
    /// Nur Dokumente. Nichts, was beim Öffnen als Programm läuft.
    private static let allowed: Set<String> = ["txt", "md", "rtf", "html", "css", "csv", "json", "xml", "svg", "js", "py", "swift", "mcmeta", "lang"]

    /// `files`: Pfad im Ordner → Inhalt. Mehrere Dateien gehen nur in einem gemeinsamen Unterordner.
    static func create(_ files: [(path: String, content: String)]) throws -> URL {
        guard !files.isEmpty, files.count <= 60 else { throw HandError.failed("Keine oder zu viele Dateien") }
        let parts = try files.map { f -> [String] in
            let p = f.path.split(separator: "/").map(String.init)
            guard !f.path.hasPrefix("/"), !p.isEmpty, p.count <= 6, p.dropLast().allSatisfy({ ["", "icon"].contains(($0 as NSString).pathExtension) }), !p.contains(where: { $0.hasPrefix(".") || $0.contains(":") || $0.count > 80 })
            else { throw HandError.failed("Ungültiger Dateiname: \(f.path)") }
            guard allowed.contains((p.last! as NSString).pathExtension.lowercased())
            else { throw HandError.failed("Diese Dateiart lege ich nicht an: \(p.last!). Erlaubt: \(allowed.sorted().joined(separator: ", "))") }
            return p
        }
        let top = parts[0][0]
        guard parts.allSatisfy({ $0[0] == top && ($0.count > 1) == (parts[0].count > 1) }), files.count == 1 || parts[0].count > 1
        else { throw HandError.failed("Mehrere Dateien brauchen einen gemeinsamen Ordner, zum Beispiel Seite/index.html") }
        let target = free(top)
        for (p, f) in zip(parts, files) {
            let url = p.dropFirst().reduce(target) { $0.appending(path: $1) }
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            try Data(f.content.utf8).write(to: url, options: .withoutOverwriting)
        }
        return target
    }

    /// „Schwert.bbmodel“ gibt es schon? Dann „Schwert 2.bbmodel“.
    private static func free(_ name: String) -> URL {
        let ext = (name as NSString).pathExtension, stem = (name as NSString).deletingPathExtension
        var url = root.appending(path: name), n = 2
        while FileManager.default.fileExists(atPath: url.path) {
            url = root.appending(path: ext.isEmpty ? "\(stem) \(n)" : "\(stem) \(n).\(ext)")
            n += 1
        }
        return url
    }
}
