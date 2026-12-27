import Foundation
import os

/// Das genaue Ohr (Parakeet Ultra, etwa 600 MB, läuft auf dem Neural Engine dieses Macs).
/// Apples Diktat schreibt mit, während du sprichst. In jeder Sprechpause hört dieses Modell
/// den ganzen Satz noch einmal und versteht ihn deutlich besser. Der Ton verlässt den Mac nie.
final class FineEar: @unchecked Sendable {
    private struct State {
        var process: Process?, input: FileHandle?, ready = false, next: UInt32 = 0
        var open: [UInt32: @Sendable (String) -> Void] = [:]
    }
    private let state = OSAllocatedUnfairLock(uncheckedState: State())
    private let q = DispatchQueue(label: "wirbel.ohr", qos: .userInteractive)
    private let program: URL, folder: URL
    var isReady: Bool { state.withLock { $0.ready } }
    /// Letzte Rechenzeit, für --check.
    private(set) var lastMS = 0

    init?() {
        guard let here = Bundle.main.executableURL?.deletingLastPathComponent() else { return nil }
        program = here.appending(path: "Ohr")
        folder = Mini.folder.appending(path: "modelle/ohr")
        // Fehlt das Modell, hört Dive eben nur mit Apples Diktat. Von allein lädt es nichts.
        guard FileManager.default.isExecutableFile(atPath: program.path),
              FileManager.default.fileExists(atPath: Mini.folder.appending(path: "modelle/parakeet-ultra").path) else { return nil }
    }

    func start() {
        guard state.withLock({ $0.process == nil }) else { return }
        let p = Process(), into = Pipe(), out = Pipe()
        p.executableURL = program
        p.arguments = [folder.path, Hearing.brands.sorted().joined(separator: "|")]
        p.environment = ["HOME": NSHomeDirectory(), "TMPDIR": NSTemporaryDirectory(), "OHR_GEWICHT": "1"]
        p.standardInput = into; p.standardOutput = out; p.standardError = FileHandle.nullDevice
        _ = fcntl(into.fileHandleForWriting.fileDescriptor, F_SETNOSIGPIPE, 1) // stürzt der Helfer ab, stürzt Dive nicht mit
        p.terminationHandler = { [weak self] dead in self?.ended(dead) }
        var rest = Data()
        out.fileHandleForReading.readabilityHandler = { [weak self] h in
            let d = h.availableData
            guard !d.isEmpty else { h.readabilityHandler = nil; return }
            rest.append(d)
            while let end = rest.firstIndex(of: 10) {
                let line = Data(rest[rest.startIndex..<end])
                rest = Data(rest[(end + 1)...])
                if let o = try? JSONSerialization.jsonObject(with: line) as? [String: Any] { self?.answer(o) }
            }
        }
        do { try p.run() } catch { log("Genaues Ohr startet nicht: \(error.localizedDescription)"); return }
        state.withLock { $0.process = p; $0.input = into.fileHandleForWriting }
    }

    /// Schließt nur die Leitung: Der Helfer beendet sich dann selbst.
    func stop() {
        let (p, i) = state.withLock { s in defer { s = State() }; return (s.process, s.input) }
        try? i?.close()
        p?.terminate()
    }

    private func ended(_ dead: Process) {
        let left = state.withLock { s -> [@Sendable (String) -> Void] in
            guard s.process === dead else { return [] }
            defer { s = State() }
            return Array(s.open.values)
        }
        left.forEach { $0("") }
    }

    private func answer(_ o: [String: Any]) {
        if o["bereit"] != nil { state.withLock { $0.ready = true }; return }
        guard let id = (o["id"] as? NSNumber)?.uint32Value else { return }
        lastMS = (o["ms"] as? NSNumber)?.intValue ?? 0
        state.withLock { $0.open.removeValue(forKey: id) }?(o["text"] as? String ?? "")
    }

    /// 16 kHz, ein Kanal. Leere Antwort: nichts verstanden.
    func hear(_ samples: [Float], _ done: @escaping @Sendable (String) -> Void) {
        let (id, input) = state.withLock { s -> (UInt32, FileHandle?) in
            guard s.ready, let i = s.input else { return (0, nil) }
            s.next += 1; s.open[s.next] = done
            return (s.next, i)
        }
        guard let input else { done(""); return }
        q.async { [self] in
            var d = Data(capacity: 8 + samples.count * 4)
            withUnsafeBytes(of: id) { d.append(contentsOf: $0) }
            withUnsafeBytes(of: UInt32(samples.count)) { d.append(contentsOf: $0) }
            samples.withUnsafeBytes { d.append(contentsOf: $0) }
            do { try input.write(contentsOf: d) } catch { state.withLock { $0.open.removeValue(forKey: id) }?("") }
        }
    }
}

/// Macht aus zwei Mitschriften eine: den Satz vom genauen Ohr, Namen von dem, das sie kennt.
enum Hearing {
    /// Namen und Fachwörter, die kein deutsches Wort sind. Nur sie werden bei Hörfehlern ersetzt.
    static let brands: Set<String> = ["Minecraft", "Bedrock", "Blockbench", "Redstone", "Creeper", "YouTube", "Wikipedia", "GitHub", "Claude", "Safari", "Shader", "Netflix", "Discord", "Spotify", "WebStorm", "PyCharm", "Raycast",
        "Keynote", "Freeform", "Xcode", "Instagram", "TikTok", "Roblox", "Twitch", "WhatsApp"]
    private static let names = Dictionary(uniqueKeysWithValues: brands.map { ($0.lowercased(), $0) })
    private static let common: Set<String> = ["hallo", "umkreise", "wisch", "wische", "tab", "tabs", "pages", "fotos", "addon", "google", "scroll", "zoom", "zoome", "klick", "lauter", "leiser", "mama", "papa", "oma", "opa", "desktop", "download", "downloads"]
    private static let twisted = ["schreit": "schreib", "schrei": "schreib", "wirsch": "wisch", "wirscht": "wisch", "klickt": "klick", "glick": "klick"]

    static func best(fine raw: String, live: String, apps: Set<String> = []) -> String {
        let fine = fix(raw), live = fix(live)
        func size(_ s: String) -> Int { Segmenter.plain(s).split(separator: " ").count }
        // „Tab zu“, „Leiser“: Bei ein, zwei Wörtern trifft gemessen das Diktat besser, weil es die Befehle kennt.
        if (1...2).contains(size(live)), size(fine) <= 3 { return live }
        guard !Segmenter.plain(fine).isEmpty else { return live }
        guard !Segmenter.plain(live).isEmpty else { return fine }
        // „Redstone-Tutorial“ sind für den Vergleich zwei Wörter.
        func parts(_ s: String) -> [String] { s.replacingOccurrences(of: #"(\w)-(?=\w)"#, with: "$1- ", options: .regularExpression).split(separator: " ").map(String.init) }
        let a = parts(fine), b = parts(live)
        let x = a.map(Segmenter.plain), y = b.map(Segmenter.plain)
        func known(_ w: String) -> Bool { names[w] != nil || common.contains(w) || apps.contains(w) || Motif.knows(w) }
        /// „Rechnen“ und „Rechner“ sind beides echte Wörter: Dann zählt das genaue Ohr.
        func fits(_ how: Double, _ w: ArraySlice<String>) -> Bool { how >= 0.34 && (how <= 0.75 || w.contains { names[$0] != nil }) }
        // Längste gemeinsame Wortfolge, dazwischen liegen die Stellen, an denen sich beide uneins sind.
        var t = [[Int]](repeating: [Int](repeating: 0, count: y.count + 1), count: x.count + 1)
        for i in x.indices.reversed() { for j in y.indices.reversed() { t[i][j] = x[i] == y[j] ? t[i + 1][j + 1] + 1 : max(t[i + 1][j], t[i][j + 1]) } }
        var out: [String] = [], i = 0, j = 0
        while i < x.count || j < y.count {
            if i < x.count, j < y.count, x[i] == y[j] { out.append(a[i]); i += 1; j += 1; continue }
            let i0 = i, j0 = j
            while i < x.count || j < y.count {
                if i < x.count, j < y.count, x[i] == y[j] { break }
                if j >= y.count || (i < x.count && t[i + 1][j] >= t[i][j + 1]) { i += 1 } else { j += 1 }
            }
            let mine = x[i0..<i], other = y[j0..<j]
            let take = !mine.isEmpty && !other.isEmpty && other.count <= 3 && other.allSatisfy(known) && !mine.contains(where: known) && fits(alike(mine.joined(), other.joined()), other)
            out += take ? Array(b[j0..<j]) : Array(a[i0..<i])
        }
        return out.joined(separator: " ").replacingOccurrences(of: #"(\w)- (?=\w)"#, with: "$1-", options: .regularExpression)
    }

    /// Behebt Hörfehler, die an dieser Stelle keinen Sinn ergeben: „Schreibt Claude, dass …“, „Um Kreise den Knopf“, „Minicraft“.
    static func fix(_ s: String) -> String {
        var w = s.split(whereSeparator: \.isWhitespace).map(String.init), i = 0
        if let l = w.last, l.hasSuffix(".") { w[w.count - 1] = String(l.dropLast()) }
        func swap(_ k: Int, _ new: String) {
            let tail = String(w[k].reversed().prefix { ",.!?;:".contains($0) }.reversed()), up = w[k].first?.isUppercase == true
            w[k] = (up ? new.prefix(1).uppercased() + new.dropFirst() : new) + tail
        }
        while i < w.count {
            let p = Segmenter.plain(w[i]), first = i == 0 || ["und", "dann"].contains(Segmenter.plain(w[i - 1])) || w[i - 1].hasSuffix(",")
            if first {
                if i + 2 < w.count, ["um", "und"].contains(p), Segmenter.plain(w[i + 1]) == "kreise", ["den", "die", "das", "mal", "mir", "bitte"].contains(Segmenter.plain(w[i + 2])) {
                    w[i] = "Umkreise"; w.remove(at: i + 1)
                } else if let right = twisted[p] { swap(i, right) } else if p.hasSuffix("t"), i + 1 < w.count, !["ihr", "er", "sie", "es", "man"].contains(Segmenter.plain(w[i + 1])), i == 0 || p != "macht",
                          !Slots.verbs.contains(p), Slots.verbs.contains(String(p.dropLast())), p.count > 4 { swap(i, String(p.dropLast())) }
            }
            if p.count >= 6, names[p] == nil, let n = names.first(where: { $0.key.first == p.first && abs($0.key.count - p.count) < 2 && distance($0.key, p) == 1 && !p.hasPrefix($0.key) }) {
                let tail = String(w[i].reversed().prefix { ",.!?;:".contains($0) }.reversed())
                w[i] = n.value + tail
            }
            i += 1
        }
        return w.joined(separator: " ")
    }

    /// Lohnt es sich, Claude auch die andere Mitschrift zu zeigen?
    static func differs(_ a: String, _ b: String) -> Bool {
        let x = Set(Segmenter.plain(a).split(separator: " ")), y = Set(Segmenter.plain(b).split(separator: " "))
        return !y.isEmpty && x.symmetricDifference(y).contains { $0.count > 2 && !["bitte", "eine", "einen", "dem", "den"].contains($0) }
    }

    static func alike(_ a: String, _ b: String) -> Double { 1 - Double(distance(a, b)) / Double(max(a.count, b.count, 1)) }
    static func distance(_ a: String, _ b: String) -> Int {
        let a = Array(a), b = Array(b)
        var row = Array(0...b.count)
        for i in a.indices {
            var last = row[0]; row[0] = i + 1
            for j in b.indices { let up = row[j + 1]; row[j + 1] = min(up + 1, row[j] + 1, last + (a[i] == b[j] ? 0 : 1)); last = up }
        }
        return row[b.count]
    }
}
