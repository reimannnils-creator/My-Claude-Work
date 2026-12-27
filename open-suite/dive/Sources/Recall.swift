import AppKit
import AVFoundation
import ScreenCaptureKit
import os

/// Der Rückblick: verfolgt auf Wunsch ein Fenster und behält die letzten fünf Minuten als kleine Bilder.
/// So beantwortet Dive Fragen wie „Was war vor zwei Minuten zu sehen?“. Alles bleibt im Arbeitsspeicher
/// und ist weg, sobald du aufhörst oder den Kreis schließt.
final class Recall: @unchecked Sendable {
    struct Shot { var at: Date, jpeg: Data, changed: Bool }
    struct Event: Equatable { var at: Date, share: Double, place: String, color: String }
    struct Line: Equatable { var at: Date, text: String }

    /// Reine Rechnung, damit sie sich ohne Bildschirm prüfen lässt.
    struct Diary {
        static let span = 300.0
        var name = "", begun = Date()
        var shots: [Shot] = [], events: [Event] = [], heard: [Line] = []
        private var last: [UInt8] = []

        init(name: String = "", begun: Date = Date()) { self.name = name; self.begun = begun }

        /// Ein neuer Blick. `jpeg` wird nur gerechnet, wenn sich etwas geändert hat oder zehn Sekunden vorbei sind.
        mutating func add(_ grid: [UInt8], at: Date, jpeg: () -> Data?) {
            let c = last.isEmpty ? nil : Recall.change(last, grid)
            let first = last.isEmpty, moved = (c?.share ?? 0) > 0.01
            last = grid
            if let c, moved { events.append(Event(at: at, share: c.share, place: c.place, color: c.color)) }
            if first || moved || at.timeIntervalSince(shots.last?.at ?? .distantPast) > 10, let d = jpeg() { shots.append(Shot(at: at, jpeg: d, changed: moved)) }
            let old = at.addingTimeInterval(-Self.span)
            shots.removeAll { $0.at < old }; events.removeAll { $0.at < old }; heard.removeAll { $0.at < old }
        }

        /// Die Bilder zu einem Zeitraum: Anfang, Ende und dazwischen die Änderungen.
        func pick(from: Date, to: Date, most: Int = 6) -> [Shot] {
            var list = shots.filter { $0.at >= from && $0.at <= to }
            // Hat sich lange nichts getan, gilt das letzte Bild davor noch.
            if let before = shots.last(where: { $0.at < from }), list.first.map({ $0.at.timeIntervalSince(from) > 1.5 }) ?? true { list.insert(before, at: 0) }
            guard list.count > 2 else { return list }
            let mid = list.dropFirst().dropLast().filter(\.changed), room = most - 2
            let step = Double(mid.count) / Double(max(room, 1)), inner = Array(mid)
            let chosen = mid.count <= room ? inner : (0..<room).map { inner[Int(Double($0) * step)] }
            return [list[0]] + chosen + [list[list.count - 1]]
        }

        /// Was sich getan hat, kurz und der Reihe nach. Laufendes wie ein Video wird ein einziger Eintrag.
        func log(from: Date, to: Date, now: Date) -> [String] {
            func ago(_ d: Date) -> String { "vor \(Int(now.timeIntervalSince(d).rounded())) s" }
            var out: [String] = [], group: [Event] = []
            func close() {
                guard let a = group.first, let b = group.last else { return }
                out.append(group.count == 1 ? "\(ago(a.at)): Änderung \(a.place), \(max(1, Int(a.share * 100))) % der Fläche, überwiegend \(a.color)"
                    : "\(ago(a.at)) bis \(ago(b.at)): \(group.count) Änderungen hintereinander, \(Array(NSOrderedSet(array: group.map(\.place))).prefix(3).map { "\($0)" }.joined(separator: ", "))")
                group = []
            }
            for e in events where e.at >= from && e.at <= to {
                if let l = group.last, e.at.timeIntervalSince(l.at) > 1.8 { close() }
                group.append(e)
            }
            close()
            if out.count > 24 { out = Array(out.prefix(4)) + ["… \(out.count - 20) weitere …"] + Array(out.suffix(16)) }
            return out + heard.filter { $0.at >= from && $0.at <= to }.map { "\(ago($0.at)) zu hören: „\($0.text)“" }
        }
    }

    // MARK: Rechnen

    static let gw = 32, gh = 20
    /// Das Bild ganz klein, als Raster aus Farben.
    static func grid(_ image: CGImage) -> [UInt8] {
        var px = [UInt8](repeating: 0, count: gw * gh * 4)
        px.withUnsafeMutableBytes { b in
            let c = CGContext(data: b.baseAddress, width: gw, height: gh, bitsPerComponent: 8, bytesPerRow: gw * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
            c?.interpolationQuality = .medium
            c?.draw(image, in: CGRect(x: 0, y: 0, width: gw, height: gh))
        }
        return px
    }

    static func change(_ a: [UInt8], _ b: [UInt8]) -> (share: Double, place: String, color: String) {
        guard a.count == b.count, a.count == gw * gh * 4 else { return (1, "überall", "gemischt") }
        var n = 0, x0 = gw, x1 = 0, y0 = gh, y1 = 0, sum = (0, 0, 0)
        for y in 0..<gh { for x in 0..<gw {
            let i = (y * gw + x) * 4
            guard abs(Int(a[i]) - Int(b[i])) + abs(Int(a[i + 1]) - Int(b[i + 1])) + abs(Int(a[i + 2]) - Int(b[i + 2])) > 60 else { continue }
            n += 1; x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y)
            sum.0 += Int(b[i]); sum.1 += Int(b[i + 1]); sum.2 += Int(b[i + 2])
        } }
        guard n > 0 else { return (0, "", "") }
        let row = ["oben", "in der Mitte", "unten"][min(2, (y0 + y1) * 3 / (2 * gh))], col = ["links", "", "rechts"][min(2, (x0 + x1) * 3 / (2 * gw))]
        return (Double(n) / Double(gw * gh), col.isEmpty ? row : "\(row) \(col)", name(sum.0 / n, sum.1 / n, sum.2 / n))
    }

    private static let colors: [(String, Int, Int, Int)] = [("rot", 210, 40, 40), ("orange", 235, 140, 30), ("gelb", 235, 215, 40), ("grün", 40, 170, 70), ("türkis", 30, 180, 180), ("blau", 40, 90, 220), ("violett", 140, 60, 200),
        ("rosa", 235, 120, 180), ("braun", 130, 80, 40), ("schwarz", 20, 20, 20), ("grau", 128, 128, 128), ("weiß", 245, 245, 245)]
    static func name(_ r: Int, _ g: Int, _ b: Int) -> String {
        colors.min { a, c in (a.1 - r) * (a.1 - r) + (a.2 - g) * (a.2 - g) + (a.3 - b) * (a.3 - b) < (c.1 - r) * (c.1 - r) + (c.2 - g) * (c.2 - g) + (c.3 - b) * (c.3 - b) }!.0
    }

    // MARK: Mitverfolgen

    private struct State { var diary: Diary?, task: Task<Void, Never>?, sound: Listener? }
    private let state = OSAllocatedUnfairLock(uncheckedState: State())
    /// Das genaue Ohr schreibt mit, was im Fenster zu hören ist.
    var fine: FineEar?
    /// Das Fenster ist zu oder die Aufnahme ging nicht weiter.
    var onEnd: @Sendable (String) -> Void = { _ in }

    /// Name des Fensters, das gerade verfolgt wird.
    var watching: String? { state.withLock { $0.diary?.name } }
    var hasSound: Bool { state.withLock { $0.sound != nil } }

    /// Verfolgt ab jetzt das vordere Fenster, auch wenn es später verdeckt ist.
    @discardableResult
    func start(sound: Bool) async throws -> String {
        guard CGPreflightScreenCaptureAccess() else { throw HandError.failed("Freigabe „Bildschirmaufnahme“ fehlt") }
        guard let front = NSWorkspace.shared.frontmostApplication else { throw HandError.failed("Es ist kein Fenster offen") }
        let content = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true)
        let mine = content.windows.filter { $0.owningApplication?.processID == front.processIdentifier && $0.windowLayer == 0 && $0.frame.width > 120 && $0.frame.height > 90 }
        // Von vorne nach hinten: das oberste Fenster dieser App.
        let order = (CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []).compactMap { $0[kCGWindowNumber as String] as? CGWindowID }
        guard let w = mine.min(by: { (order.firstIndex(of: $0.windowID) ?? .max) < (order.firstIndex(of: $1.windowID) ?? .max) }) else { throw HandError.failed("Vorne ist kein Fenster, das sich verfolgen lässt") }
        stop()
        let app = front.localizedName ?? "App", title = w.title ?? "", name = title.isEmpty || title == app ? app : "\(app), \(title.prefix(60))"
        var ear: Listener?
        if sound {
            guard let fine, fine.isReady else { throw HandError.failed("Zum Mithören fehlt das genaue Ohr oder es ist noch nicht wach") }
            guard let display = content.displays.first(where: { $0.displayID == CGMainDisplayID() }) ?? content.displays.first, let owner = w.owningApplication else { throw HandError.failed("Der Ton dieser App ist nicht zu bekommen") }
            ear = Listener(fine: fine) { [weak self] text, at in self?.state.withLock { $0.diary?.heard.append(Line(at: at, text: text)) } }
            try await ear?.start(SCContentFilter(display: display, including: [owner], exceptingWindows: []))
        }
        let task = Task.detached(priority: .utility) { [weak self] in
            let filter = SCContentFilter(desktopIndependentWindow: w), c = SCStreamConfiguration()
            let scale = min(1, 1024 / max(w.frame.width, w.frame.height, 1))
            c.width = max(64, Int(w.frame.width * scale)); c.height = max(64, Int(w.frame.height * scale)); c.showsCursor = false
            var misses = 0
            while !Task.isCancelled {
                if let image = try? await SCScreenshotManager.captureImage(contentFilter: filter, configuration: c) {
                    misses = 0
                    guard !Task.isCancelled, let self else { return }
                    let g = Recall.grid(image)
                    self.state.withLock { $0.diary?.add(g, at: Date()) { try? Eyes.jpeg(image, 0.6) } }
                } else {
                    misses += 1
                    if misses >= 4 { // Minimiert oder kurz weg ist in Ordnung, vier Sekunden am Stück heißt: zu.
                        guard !Task.isCancelled, let self else { return }
                        self.stop(); self.onEnd(name); return
                    }
                }
                try? await Task.sleep(for: .seconds(1))
            }
        }
        state.withLock { $0 = State(diary: Diary(name: name), task: task, sound: ear) }
        return name
    }

    /// Hört auf und vergisst alles.
    func stop() {
        let old = state.withLock { s in defer { s = State() }; return s }
        old.task?.cancel(); old.sound?.stop()
    }

    /// Bilder und Verlauf für Claude. Die Angaben zählen in Sekunden rückwärts ab jetzt.
    func look(from: Double, to: Double) throws -> (text: String, images: [Data]) {
        guard let d = state.withLock({ $0.diary }) else { throw HandError.failed("Es wird gerade kein Fenster verfolgt. Erst mit watch_window anfangen, davor hat Dive nichts gesehen") }
        return try Self.tell(d, from: from, to: to, now: Date())
    }
    static func tell(_ d: Diary, from: Double, to: Double, now: Date) throws -> (text: String, images: [Data]) {
        let far = min(max(from, to, 0), Diary.span), near = max(min(from, to), 0)
        let a = now.addingTimeInterval(-far), b = now.addingTimeInterval(-near), list = d.pick(from: a, to: b)
        guard !list.isEmpty else { throw HandError.failed("Aus dieser Zeit gibt es kein Bild. Verfolgt wird „\(d.name)“ erst seit \(Int(now.timeIntervalSince(d.begun))) Sekunden") }
        let log = d.log(from: a, to: b, now: now)
        return ("""
        Fenster „\(d.name)“, verfolgt seit \(Int(now.timeIntervalSince(d.begun))) Sekunden, gefragt ist vor \(Int(far)) bis vor \(Int(near)) Sekunden.
        \(log.isEmpty ? "In dieser Zeit hat sich nichts geändert." : log.joined(separator: "\n"))
        Bilder der Reihe nach: \(list.enumerated().map { "Bild \($0.offset + 1) vor \(Int(now.timeIntervalSince($0.element.at).rounded())) s" }.joined(separator: ", "))
        """, list.map(\.jpeg))
    }
}

/// Hört den Ton einer einzigen App mit und lässt ihn auf diesem Mac aufschreiben. Dives eigene Stimme ist nicht dabei.
final class Listener: NSObject, SCStreamOutput, SCStreamDelegate, @unchecked Sendable {
    private let fine: FineEar, onText: @Sendable (String, Date) -> Void
    private let q = DispatchQueue(label: "wirbel.systemton", qos: .utility)
    private var stream: SCStream?
    private var cut = Cutter()

    /// Teilt den Ton in Stücke, möglichst in einer Pause. Stille kommt gar nicht erst an.
    struct Cutter {
        static let rate = 16_000
        private var buf: [Float] = [], quiet = 0, loud = false
        /// Gibt ein fertiges Stück zurück, sobald eines voll ist.
        mutating func add(_ x: [Float]) -> [Float]? {
            guard !x.isEmpty else { return nil }
            let level = (x.reduce(0) { $0 + $1 * $1 } / Float(x.count)).squareRoot()
            if level > 0.006 { loud = true; quiet = 0 } else { quiet += x.count }
            if !loud { buf = Array((buf + x).suffix(Self.rate / 4)); return nil }
            buf += x
            guard buf.count >= Self.rate * 12 || quiet >= Self.rate / 2 && buf.count >= Self.rate else { return nil }
            defer { buf = []; quiet = 0; loud = false }
            return buf
        }
    }

    init(fine: FineEar, onText: @escaping @Sendable (String, Date) -> Void) { self.fine = fine; self.onText = onText }

    func start(_ filter: SCContentFilter) async throws {
        let c = SCStreamConfiguration()
        c.capturesAudio = true; c.excludesCurrentProcessAudio = true
        c.sampleRate = Cutter.rate; c.channelCount = 1
        c.width = 2; c.height = 2; c.minimumFrameInterval = CMTime(value: 5, timescale: 1) // das Bild braucht hier niemand
        let s = SCStream(filter: filter, configuration: c, delegate: self)
        try s.addStreamOutput(self, type: .audio, sampleHandlerQueue: q)
        try await s.startCapture()
        stream = s
    }
    func stop() { let s = stream; stream = nil; Task { try? await s?.stopCapture() } }

    func stream(_ stream: SCStream, didOutputSampleBuffer b: CMSampleBuffer, of type: SCStreamOutputType) {
        guard type == .audio, b.isValid else { return }
        var x: [Float] = []
        try? b.withAudioBufferList { list, _ in
            guard let first = list.first, let p = first.mData else { return }
            x = Array(UnsafeBufferPointer(start: p.assumingMemoryBound(to: Float.self), count: Int(first.mDataByteSize) / MemoryLayout<Float>.size))
        }
        guard let piece = cut.add(x) else { return }
        let at = Date().addingTimeInterval(-Double(piece.count) / Double(Cutter.rate))
        fine.hear(piece) { [onText] t in let s = Phantom.strip(t); if !Segmenter.plain(s).isEmpty { onText(s, at) } }
    }
    func stream(_ stream: SCStream, didStopWithError error: Error) { log("Mithören beendet: \(error.localizedDescription)") }
}

/// Liest Antworten auf Wunsch vor, mit einer Stimme von macOS. Redest du dazwischen, ist sie sofort still.
@MainActor
final class Voice: NSObject, AVSpeechSynthesizerDelegate {
    private let synth = AVSpeechSynthesizer()
    private var said = "", ended = Date.distantPast
    private(set) var isSpeaking = false
    private static let german = AVSpeechSynthesisVoice.speechVoices().filter { $0.language == "de-DE" }.max { $0.quality.rawValue < $1.quality.rawValue }

    override init() { super.init(); synth.delegate = self }

    func say(_ text: String) {
        guard Prefs.speaks, !Segmenter.plain(text).isEmpty else { return }
        synth.stopSpeaking(at: .immediate)
        let u = AVSpeechUtterance(string: String(text.prefix(1200)))
        u.voice = Self.german
        said = text; isSpeaking = true
        synth.speak(u)
    }
    func stop() { if isSpeaking { synth.stopSpeaking(at: .immediate); isSpeaking = false; ended = Date() } }

    /// Das Mikrofon hört auch Dives Stimme aus dem Lautsprecher. `true`: Das warst nicht du.
    /// Sagst du selbst etwas, hört Dive auf zu sprechen, und der Satz gilt.
    func swallows(_ heard: String) -> Bool {
        guard isSpeaking || Date().timeIntervalSince(ended) < 1.5 else { return false }
        if !Reflex.isStop(heard), Self.isEcho(heard, of: said) { return true }
        stop()
        return false
    }
    nonisolated static func isEcho(_ heard: String, of said: String) -> Bool {
        let h = Segmenter.plain(heard).split(separator: " "), s = Set(Segmenter.plain(said).split(separator: " "))
        guard !h.isEmpty, !s.isEmpty else { return h.isEmpty }
        return Double(h.count { w in s.contains(w) || s.contains { Hearing.alike(String($0), String(w)) > 0.74 } }) / Double(h.count) >= 0.6
    }

    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) {
        Task { @MainActor in if !self.synth.isSpeaking { self.isSpeaking = false; self.ended = Date() } }
    }
}
