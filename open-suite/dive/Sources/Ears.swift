import AVFoundation
import os
import Speech
import SoundAnalysis

/// Macht aus laufender Erkennung fertige Sätze. Rein rechnerisch, ohne Mikrofon,
/// damit es sich testen lässt.
struct Segmenter {
    private(set) var finals = "", volatile = ""
    private(set) var lastChange = 0.0
    private(set) var end = 0.0
    private var cutoff = 0.0
    private var sentWords = 0
    /// Diese Wörter am Satzende heißen: da kommt noch was.
    private static let dangling: Set<String> = ["und", "oder", "aber", "dann", "also", "ähm", "äh", "hm", "mit", "in", "auf", "an", "zu", "bei",
        "der", "die", "das", "den", "dem", "ein", "eine", "einen", "einem", "nach", "von", "für", "weil", "dass", "wenn", "bitte", "schreib", "schreibe", "öffne", "klick", "klicke", "auch", "noch"]

    private static let linking: Set<String> = ["und", "oder", "aber", "dann", "mit", "dass", "weil", "wenn"]

    /// „Mach den Dunkelmodus an“, „Mach das Fenster zu“: Hier gehört das letzte Wort zum Verb, der Satz ist fertig.
    private static let parting: Set<String> = ["mach", "mache", "schalt", "schalte", "stell", "stelle", "dreh", "drehe", "spiel", "spiele", "klapp", "klappe", "halt", "halte", "fang", "fange", "hör", "höre", "ruf", "rufe", "zeig", "zeige",
        "schau", "guck", "sperr", "sperre", "nimm", "füg", "füge", "zieh", "ziehe", "leg", "lege", "kreuz", "kreuze", "hak", "hake", "häng", "hänge", "pass", "passe", "kleb", "klebe", "schließ", "schließe", "deck", "decke", "blend", "blende"]
    private static let verbEnds: Set<String> = ["an", "auf", "zu", "nach", "bei", "ein", "mit"]

    static func dangles(_ s: String) -> Bool {
        let w = plain(s).split(separator: " ").map(String.init)
        guard let last = w.last, dangling.contains(last) else { return false }
        if last == "bitte" { return w.count < 3 || dangles(w.dropLast().joined(separator: " ")) }
        if verbEnds.contains(last), w.count >= 3 {
            let clause = w.dropLast().split { linking.contains($0) }.last ?? []
            let before = clause.last ?? ""
            // „Mach mir ein …“, „Mach das mit …“ gehen weiter.
            if let verb = clause.first(where: { parting.contains($0) }), clause.count >= 2, !dangling.contains(before), before != verb,
               !["ein", "mit"].contains(last) || ["schalt", "schalte", "stell", "stelle", "füg", "füge", "blend", "blende", "nimm"].contains(verb), !["mir", "uns", "dir"].contains(before) { return false }
        }
        return true
    }

    var text: String { Phantom.strip((finals + " " + volatile).split(separator: " ").joined(separator: " ")) }

    mutating func result(_ raw: String, start: Double, end: Double, isFinal: Bool, now: Double) {
        guard end > cutoff + 0.02 else { return } // gehört zum schon abgeschickten Satz
        var words = raw.split(whereSeparator: \.isWhitespace).map(String.init)
        if start < cutoff - 0.02, sentWords > 0 { words = Array(words.dropFirst(sentWords)) }
        let before = Self.plain(text)
        let t = words.joined(separator: " ")
        if isFinal { finals = (finals + " " + t).trimmingCharacters(in: .whitespaces); volatile = "" } else { volatile = t }
        self.end = max(self.end, end)
        if Self.plain(text) != before { lastChange = now }
    }

    /// Gibt den Satz zurück, sobald du wirklich fertig gesprochen hast.
    /// `caughtUp`: Die Erkennung hat alles verarbeitet, was bisher zu hören war.
    mutating func due(now: Double, quietFor: Double, caughtUp: Bool, patience: (String) -> Double?) -> String? {
        let t = text
        guard !Self.plain(t).isEmpty else { return nil }
        let still = now - lastChange
        let last = Self.plain(t).split(separator: " ").last.map(String.init) ?? ""
        let known = Self.linking.contains(last) ? nil : patience(t)
        let hold = known ?? (Self.dangles(t) ? 1.2 : 0.4)
        guard caughtUp && quietFor >= hold && still >= 0.02 || still >= 2.2 else { return nil }
        return cut()
    }

    @discardableResult
    mutating func cut() -> String {
        let t = text
        sentWords = volatile.split(separator: " ").count
        cutoff = end
        finals = ""; volatile = ""
        return t
    }

    static func plain(_ s: String) -> String {
        s.lowercased().map { $0.isLetter || $0.isNumber ? String($0) : ($0.isWhitespace || $0 == "-" ? " " : "") }
            .joined().split(separator: " ").joined(separator: " ")
    }
}

/// Bei Summen und Rauschen erfindet die Erkennung gern „thank you you you“.
/// Das ist nie ein deutscher Befehl und fliegt hier raus.
enum Phantom {
    private static let ghosts: Set<String> = ["you", "thank", "thanks"]
    private static let filler: Set<String> = ["you", "thank", "thanks", "the", "watching", "for", "bye", "so", "and", "i", "a", "it", "to", "very", "much",
        "uh", "um", "hm", "hmm", "mhm", "mm", "mmm", "oh", "ah", "äh", "ähm", "öh"]

    static func strip(_ s: String) -> String {
        // „Mmmmmhm“, „Nnnnnn“: gesummt, nicht gesprochen.
        var w = s.split(separator: " ").map(String.init).filter { $0.range(of: #"([^\W\d_])\1{3,}"#, options: [.regularExpression, .caseInsensitive]) == nil }
        func plain(_ i: Int) -> String { Segmenter.plain(w[i]) }
        if w.indices.allSatisfy({ plain($0).isEmpty || filler.contains(plain($0)) }) { return "" }
        // „You Tube“ bleibt natürlich stehen.
        while let f = w.first, ghosts.contains(Segmenter.plain(f)), w.count < 2 || plain(1) != "tube" { w.removeFirst() }
        while let l = w.last, ghosts.contains(Segmenter.plain(l)) { w.removeLast() }
        return w.joined(separator: " ")
    }
}

/// Lässt nur durch, was nach Sprache klingt. Summen hat fast keine hohen Töne,
/// ein Lüfter ist immer gleich laut. Beides bleibt draußen.
struct VoiceGate {
    private(set) var isOpen = false
    private(set) var level: Float = 0
    /// Sekunden Ton seit der letzten Sprache.
    private(set) var silence = 99.0
    /// Sekunden Ton, seit überhaupt etwas zu hören war (auch leise Laute mitten im Wort).
    private(set) var calm = 99.0
    private var history: [Float] = []
    private var recent: [Bool] = []
    static let step = 0.02

    /// Ein 20-ms-Stück: Lautstärke in dB und Anteil der Töne über 1000 Hz.
    mutating func frame(db: Float, high: Float) {
        history.append(db)
        if history.count > 90 { history.removeFirst() }
        let floor = max(-75, history.min() ?? db)
        // Am Anfang ist der Grundpegel noch unbekannt, darum etwas strenger.
        let over = db - floor, need: Float = history.count < 25 ? 14 : 10
        let voice = over > need && db > -58 && high > (isOpen ? 0.012 : 0.022)
        level = voice ? max(0, min(1, (over - 6) / 32)) : 0
        recent.append(voice)
        if recent.count > 5 { recent.removeFirst() }
        silence = voice ? 0 : silence + Self.step
        calm = over > 6 && db > -62 ? 0 : calm + Self.step
        if !isOpen, recent.filter({ $0 }).count >= 2 { isOpen = true }
        if isOpen, silence > 0.7 { isOpen = false }
    }
}

/// Rechnet aus dem Ton die zwei Werte für VoiceGate.
struct Spectrum {
    private var x1: Float = 0, y1: Float = 0, y2: Float = 0, z1: Float = 0
    private var energy: Float = 0, high: Float = 0, n = 0

    mutating func feed(_ d: UnsafePointer<Float>, _ count: Int, rate: Double, each: (Float, Float) -> Void) {
        let k = Float(1 / (1 + 2 * Double.pi * 1000 / rate)), size = Int(rate * VoiceGate.step)
        for i in 0..<count {
            let x = d[i], y = k * (y1 + x - x1), z = k * (z1 + y - y2)
            x1 = x; y2 = y; y1 = y; z1 = z
            energy += x * x; high += z * z; n += 1
            if n == size {
                let e = energy / Float(size) + 1e-10
                each(10 * log10(e), high / Float(size) / e)
                energy = 0; high = 0; n = 0
            }
        }
    }
}

/// Apples Klangerkenner als Gegenprobe: War das wirklich eine Stimme, die spricht?
final class SpeechProof: NSObject, SNResultsObserving {
    private let analyzer: SNAudioStreamAnalyzer
    private let q = DispatchQueue(label: "wirbel.klang", qos: .userInitiated)
    private var position: AVAudioFramePosition = 0
    private let best = OSAllocatedUnfairLock<Double?>(initialState: nil)
    /// Höchster Wert seit dem letzten Satz, nil: noch nichts gemessen.
    var score: Double? { best.withLock { $0 } }

    init?(format: AVAudioFormat) {
        analyzer = SNAudioStreamAnalyzer(format: format)
        super.init()
        guard let r = try? SNClassifySoundRequest(classifierIdentifier: .version1) else { return nil }
        r.windowDuration = CMTime(seconds: 0.5, preferredTimescale: 16_000)
        r.overlapFactor = 0.75
        do { try analyzer.add(r, withObserver: self) } catch { return nil }
    }
    func feed(_ b: AVAudioPCMBuffer) {
        q.async { [self] in analyzer.analyze(b, atAudioFramePosition: position); position += AVAudioFramePosition(b.frameLength) }
    }
    func reset() { best.withLock { $0 = nil } }
    func request(_ request: SNRequest, didProduce result: SNResult) {
        guard let c = (result as? SNClassificationResult)?.classification(forIdentifier: "speech")?.confidence else { return }
        best.withLock { $0 = max($0 ?? 0, c) }
    }
}

/// Hört dauerhaft zu und erkennt Sprache komplett auf diesem Mac. Kostenlos,
/// und der Ton verlässt den Rechner nicht.
final class Ears: @unchecked Sendable {
    /// Du fängst gerade an zu sprechen, noch vor dem ersten erkannten Wort.
    var onVoice: @Sendable () -> Void = {}
    /// Mitschrift, während du sprichst.
    var onPartial: @Sendable (String) -> Void = { _ in }
    /// Winzige Lücke zwischen zwei Wörtern (0,06 s). Vielleicht war es das letzte: der richtige Moment zum Nachdenken.
    var onGap: @Sendable (String) -> Void = { _ in }
    /// Kurze Sprechpause: Bis hierher steht der Text fest, der Satz geht vielleicht weiter.
    var onLull: @Sendable (String) -> Void = { _ in }
    /// Doch kein Satz, nur ein Geräusch.
    var onDropped: @Sendable () -> Void = {}
    var onSentence: @Sendable (String) -> Void = { _ in }
    var onLevel: @Sendable (Float) -> Void = { _ in }
    var onStatus: @Sendable (String) -> Void = { _ in }
    /// So lange noch auf weitere Wörter warten. nil: der übliche Wert.
    var patience: @Sendable (String) -> Double? = { _ in nil }
    var hints: [String] = []
    /// Das genaue Ohr. Fehlt es oder ist es noch nicht wach, zählt nur Apples Diktat.
    var fine: FineEar?
    /// Für --check: Größe der Tonpakete in Millisekunden.
    private(set) var packetMS = 0.0

    private let q = DispatchQueue(label: "wirbel.ears", qos: .userInteractive)
    private var engine: AVAudioEngine?
    private var analyzer: SpeechAnalyzer?
    private var feed: AsyncStream<AnalyzerInput>.Continuation?
    private var format: AVAudioFormat?
    private var converter: AVAudioConverter?
    private var tasks: [Task<Void, Never>] = []
    private var timer: DispatchSourceTimer?
    private var observer: NSObjectProtocol?
    private var segmenter = Segmenter()
    private var gate = VoiceGate(), spectrum = Spectrum()
    private var proof: SpeechProof?
    private var held: [(raw: AVAudioPCMBuffer, ready: AVAudioPCMBuffer)] = []   // die letzten 0,35 s vor dem Wort
    private var lastVoice = 0.0
    private var lastPartial = "", lastLull = ""
    // Der laufende Satz als Ton für das genaue Ohr:
    private var samples: [Float] = [], round = 0, fineAsked = 0.0, fineUntil = 0.0, fineText = ""
    // Beim Sprechen hört das genaue Ohr laufend mit und ist den Wörtern näher als das Diktat:
    private var streaming = false, streamed = 0.0, flowing = "", flowUntil = 0.0, gapAt = 0.0
    private var merged = (live: "", fine: "", best: ""), names: Set<String> = []
    private let pair = OSAllocatedUnfairLock(initialState: (best: "", live: ""))
    /// Was das andere Ohr bei diesem Satz verstanden hat, falls es deutlich anders war.
    func second(_ sentence: String) -> String? {
        let p = pair.withLock { $0 }
        return p.best == sentence && Hearing.differs(p.best, p.live) ? p.live : nil
    }
    // Alles in Sekunden Ton, der an die Erkennung ging:
    private var fed = 0.0, heardUntil = 0.0, askedUntil = 0.0, doneUntil = 0.0

    /// Wörter, die Dive oft hört und die sonst falsch verstanden werden.
    private static let words = ["neuer Tab", "Tab zu", "Tab schließen", "leiser", "lauter", "scroll weiter", "Minecraft", "Minecraft Bedrock", "Bedrock", "Texturen", "Blockbench", "Icon Composer", "YouTube", "Wikipedia",
        "Google", "GitHub", "Claude", "Claude Code", "Desktop-App", "Safari", "Pages", "2048", "scroll runter", "scroll hoch", "zoom rein", "zoom raus", "zoom näher ran", "reinzoomen", "rauszoomen", "Pixelmator", "Enter", "Escape", "Screenshot"]

    /// Kürzer wäre schneller, zerhackt aber Wörter (gemessen: 0,09 s ist zu kurz).
    var pauseLength = Double(ProcessInfo.processInfo.environment["WIRBEL_PAUSE"] ?? "") ?? 0.16

    private static let raw = ProcessInfo.processInfo.environment["WIRBEL_ROH"] != nil
    private static func now() -> Double { Double(DispatchTime.now().uptimeNanoseconds) / 1e9 }

    /// `file` ist nur für Tests: spielt eine Aufnahme in Echtzeit ein statt des Mikrofons.
    func start(file: URL? = nil) async throws {
        guard let locale = await DictationTranscriber.supportedLocale(equivalentTo: Locale(identifier: "de-DE")) else { throw HandError.failed("Dieser Mac kann Deutsch nicht lokal erkennen") }
        // Das Diktat-Modell liefert jedes Wort etwa 0,1 s nach dem Aussprechen.
        // SpeechTranscriber war gemessen nur in Schüben von rund einer Sekunde da.
        let transcriber = DictationTranscriber(locale: locale, contentHints: [], transcriptionOptions: [],
                                               reportingOptions: [.volatileResults, .frequentFinalization], attributeOptions: [])
        if let request = try await AssetInventory.assetInstallationRequest(supporting: [transcriber]) {
            onStatus("Lade Spracherkennung (nur einmal)")
            try await request.downloadAndInstall()
        }
        let analyzer = SpeechAnalyzer(modules: [transcriber], options: .init(priority: .userInitiated, modelRetention: .processLifetime))
        do {
            let context = AnalysisContext()
            context.contextualStrings[.general] = hints + Self.words
            try? await analyzer.setContext(context)
        }
        format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber])
        guard let format else { throw HandError.failed("Kein passendes Tonformat") }
        try await analyzer.prepareToAnalyze(in: format)
        let (stream, feed) = AsyncStream<AnalyzerInput>.makeStream(bufferingPolicy: .unbounded)
        self.analyzer = analyzer
        q.sync {
            self.feed = feed
            segmenter = Segmenter(); gate = VoiceGate(); spectrum = Spectrum(); proof = nil; held = []
            lastPartial = ""; lastLull = ""; fed = 0; heardUntil = 0; askedUntil = 0; doneUntil = 0
            forget(); fineAsked = 0; fineUntil = 0; streaming = false; streamed = 0; flowUntil = 0; gapAt = 0; names = Set(hints.map { $0.lowercased() })
        }

        tasks.append(Task { [weak self] in
            do {
                for try await r in transcriber.results {
                    let text = String(r.text.characters)
                    let s = r.range.start.seconds, e = r.range.end.seconds, final = r.isFinal
                    if Self.raw { print("        roh \(String(format: "%.2f–%.2f", s, e))\(final ? " fertig" : ""): \(text)") }
                    self?.q.async { self?.heard(text, s, e, final) }
                }
            } catch is CancellationError {
            } catch { self?.onStatus("Spracherkennung unterbrochen: \(error.localizedDescription)") }
        })
        try await analyzer.start(inputSequence: stream)
        startTimer()
        if let file { try play(file) } else { try startMicrophone(direct: true) }
    }

    func stop() async {
        timer?.cancel(); timer = nil
        if let observer { NotificationCenter.default.removeObserver(observer) }
        observer = nil
        closeMicrophone()
        q.sync { feed?.finish(); feed = nil }
        await analyzer?.cancelAndFinishNow()
        analyzer = nil
        tasks.forEach { $0.cancel() }
        tasks = []
    }

    // MARK: Ton

    private var tapped = false
    private func closeMicrophone() {
        if tapped { engine?.inputNode.removeTap(onBus: 0); tapped = false }
        engine?.stop()
        engine = nil
    }

    /// `direct`: Ton in winzigen Paketen (etwa 10 ms). Klappt das nicht, der übliche
    /// Weg mit größeren Paketen (bis 100 ms).
    private func startMicrophone(direct: Bool) throws {
        let engine = AVAudioEngine()
        self.engine = engine
        let input = engine.inputNode
        let native = input.outputFormat(forBus: 0)
        guard native.sampleRate > 0, native.channelCount > 0,
              let mono = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: native.sampleRate, channels: 1, interleaved: false)
        else { throw HandError.failed("Kein Mikrofon gefunden") }
        q.sync { converter = nil; proof = nil }
        let arrived = OSAllocatedUnfairLock(initialState: false)
        let take: @Sendable (UnsafePointer<Float>, Int) -> Void = { [weak self] data, n in
            guard n > 0, let b = AVAudioPCMBuffer(pcmFormat: mono, frameCapacity: AVAudioFrameCount(n)) else { return }
            b.frameLength = AVAudioFrameCount(n)
            memcpy(b.floatChannelData![0], data, n * MemoryLayout<Float>.size)
            arrived.withLock { $0 = true }
            self?.q.async { self?.packetMS = Double(n) / mono.sampleRate * 1000; self?.push(b) }
        }
        if direct {
            let sink = AVAudioSinkNode { _, frames, list -> OSStatus in
                if let p = list.pointee.mBuffers.mData { take(p.assumingMemoryBound(to: Float.self), Int(frames)) }
                return noErr
            }
            engine.attach(sink)
            engine.connect(input, to: sink, format: native)
        } else {
            input.installTap(onBus: 0, bufferSize: 512, format: native) { b, _ in
                if let p = b.floatChannelData?[0] { take(p, Int(b.frameLength)) }
            }
            tapped = true
        }
        engine.prepare()
        try engine.start()
        if direct {
            q.asyncAfter(deadline: .now() + 0.8) { [weak self] in
                guard let self, self.feed != nil, self.engine === engine, !arrived.withLock({ $0 }) else { return }
                self.restart(direct: false)
            }
        }
        if observer == nil {
            // Kopfhörer rein oder raus: Mikrofon neu anschließen.
            observer = NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: nil, queue: nil) { [weak self] _ in
                self?.q.asyncAfter(deadline: .now() + 0.3) { self?.restart(direct: true) }
            }
        }
    }

    private func restart(direct: Bool) {
        guard feed != nil else { return }
        DispatchQueue.global(qos: .userInitiated).async { [self] in
            closeMicrophone()
            do { try startMicrophone(direct: direct) } catch { onStatus("Mikrofon weg: \(error.localizedDescription)") }
        }
    }

    /// Läuft auf `q`.
    private func push(_ raw: AVAudioPCMBuffer) {
        guard feed != nil, let data = raw.floatChannelData?[0], let ready = convert(raw) else { return }
        var before = gate.silence
        let wasOpen = gate.isOpen
        spectrum.feed(data, Int(raw.frameLength), rate: raw.format.sampleRate) { db, high in
            gate.frame(db: db, high: high)
            before = min(before, gate.silence)
        }
        onLevel(gate.level)
        if gate.isOpen, !wasOpen { onVoice() }
        if proof == nil { proof = SpeechProof(format: raw.format) }
        guard gate.isOpen else {
            held.append((raw, ready))
            var length = held.reduce(0) { $0 + Double($1.raw.frameLength) } / raw.format.sampleRate
            while length > 0.35, held.count > 1 { length -= Double(held.removeFirst().raw.frameLength) / raw.format.sampleRate }
            return
        }
        if !held.isEmpty { silence(lead) }
        for (r, c) in held { hand(r, c) }
        held = []
        hand(raw, ready)
        // Mitten im Wort gibt es leise und dumpfe Laute. Als Pause zählt darum nur echte
        // Stille, oder wenn 0,4 s lang nichts mehr nach Sprache klang (Summen danach).
        if before < 0.001 || (gate.calm < 0.001 && gate.silence < 0.4) { lastVoice = Self.now(); heardUntil = fed }
    }

    private func hand(_ raw: AVAudioPCMBuffer, _ ready: AVAudioPCMBuffer) {
        proof?.feed(raw)
        feed?.yield(AnalyzerInput(buffer: ready))
        fed += Double(ready.frameLength) / ready.format.sampleRate
        guard fine != nil, ready.format.sampleRate == 16_000, samples.count < 16_000 * 30 else { return }
        let n = Int(ready.frameLength)
        if let d = ready.floatChannelData?[0] { samples.append(contentsOf: UnsafeBufferPointer(start: d, count: n)) }
        else if let d = ready.int16ChannelData?[0] { samples.append(contentsOf: UnsafeBufferPointer(start: d, count: n).lazy.map { Float($0) / 32_768 }) }
    }
    private func forget() { samples.removeAll(keepingCapacity: true); fineText = ""; flowing = ""; round += 1 }

    /// Der beste Text für alles, was bisher zu hören war.
    private func best() -> String {
        let live = segmenter.text
        guard fineUntil >= heardUntil, !fineText.isEmpty else { return live }
        if merged.live != live || merged.fine != fineText { merged = (live, fineText, Hearing.best(fine: Phantom.strip(fineText), live: live, apps: names)) }
        return merged.best
    }

    /// Künstliche Stille. Kostet keine Zeit, aber ohne sie überhört die Erkennung
    /// ganz kurze Befehle wie „Leiser“.
    private func silence(_ seconds: Double) {
        guard seconds > 0, let format, let b = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(seconds * format.sampleRate)) else { return }
        b.frameLength = b.frameCapacity
        let list = UnsafeMutableAudioBufferListPointer(b.mutableAudioBufferList)
        for x in list { memset(x.mData, 0, Int(x.mDataByteSize)) }
        feed?.yield(AnalyzerInput(buffer: b))
        fed += seconds
    }
    private let lead = Double(ProcessInfo.processInfo.environment["WIRBEL_VOR"] ?? "") ?? 0.5 // gemessen: 8 statt 5 von 10
    /// Nur für Aufnahmen im Selbsttest.
    static let testLead = 0.6

    private func convert(_ buffer: AVAudioPCMBuffer) -> AVAudioPCMBuffer? {
        guard let format else { return nil }
        if converter == nil || converter?.inputFormat != buffer.format {
            converter = AVAudioConverter(from: buffer.format, to: format)
            converter?.primeMethod = .none
        }
        let frames = AVAudioFrameCount((Double(buffer.frameLength) * format.sampleRate / buffer.format.sampleRate).rounded(.up)) + 16
        guard let converter, let out = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames) else { return nil }
        var used = false
        var err: NSError?
        converter.convert(to: out, error: &err) { _, status in
            if used { status.pointee = .noDataNow; return nil }
            used = true
            status.pointee = .haveData
            return buffer
        }
        return err == nil && out.frameLength > 0 ? out : nil
    }

    private func play(_ url: URL) throws {
        let file = try AVAudioFile(forReading: url)
        tasks.append(Task.detached { [weak self] in
            let step = AVAudioFrameCount(file.processingFormat.sampleRate / 50)
            var next = ContinuousClock.now, before = Int(Self.testLead / 0.02)
            while !Task.isCancelled, let b = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: step) {
                if before > 0 { // erst etwas Raumklang, wie im echten Leben
                    before -= 1
                    b.frameLength = step
                    for i in 0..<Int(step) { b.floatChannelData?[0][i] = Float.random(in: -0.0012...0.0012) }
                } else if file.framePosition < file.length { try? file.read(into: b, frameCount: step) } else {
                    b.frameLength = step // danach Stille, wie im echten Leben
                }
                self?.q.async { self?.push(b) }
                next += .milliseconds(20)
                try? await Task.sleep(until: next)
            }
        })
    }

    // MARK: Sätze

    private func heard(_ text: String, _ start: Double, _ end: Double, _ final: Bool) {
        segmenter.result(text, start: start, end: end, isFinal: final, now: Self.now())
        tell()
    }

    /// Neue Wörter weitergeben, egal welches Ohr sie zuerst hatte.
    private func tell() {
        let live = segmenter.text
        var t = live
        if !flowing.isEmpty {
            let fast = Phantom.strip(flowing)
            // Zurück geht es nie: Das Diktat kann inzwischen schon weiter sein.
            t = live.isEmpty ? Hearing.fix(fast) : Hearing.best(fine: fast, live: live, apps: names)
        }
        if t != lastPartial { lastPartial = t; if !t.isEmpty, spoken { onPartial(t) } }
    }

    /// Sagt der Klangerkenner klar „keine Sprache“, zählt auch erkannter Text nicht.
    private var spoken: Bool { (proof?.score ?? 1) >= 0.2 }

    private func startTimer() {
        let t = DispatchSource.makeTimerSource(queue: q)
        t.schedule(deadline: .now() + 0.1, repeating: 0.015)
        t.setEventHandler { [weak self] in self?.tick() }
        t.resume()
        timer = t
    }

    private func tick() {
        let now = Self.now(), quiet = now - lastVoice
        // Kurze Stille: Erkennung sofort fertig rechnen lassen, statt auf ihren
        // nächsten Takt zu warten (der kommt nur etwa jede Sekunde).
        if quiet >= pauseLength, askedUntil < heardUntil, let analyzer {
            let until = fed
            askedUntil = until
            Task { [weak self] in
                try? await analyzer.finalize(through: CMTime(seconds: until, preferredTimescale: 48_000))
                self?.q.asyncAfter(deadline: .now() + 0.01) { self.map { $0.doneUntil = max($0.doneUntil, until) } }
            }
        }
        // Beim Sprechen: alle paar Silben alles bisher Gehörte, immer nur eine Anfrage auf einmal.
        if !streaming, gate.isOpen, quiet < 0.1, fed - streamed >= 0.1 || quiet >= 0.03 && streamed < heardUntil + 0.02,
           let fine, fine.isReady, samples.count > 8_000, samples.count < 16_000 * 14 {
            let mine = round, until = heardUntil
            streaming = true; streamed = fed
            fine.hear(samples) { [weak self] text in
                self?.q.async {
                    guard let self else { return }
                    self.streaming = false
                    guard self.round == mine, !text.isEmpty else { return }
                    self.flowing = text
                    self.flowUntil = until
                    self.tell()
                }
            }
        }
        if quiet >= 0.06, quiet < 0.5, gapAt < heardUntil, fine?.isReady != true || flowUntil >= heardUntil, !lastPartial.isEmpty, spoken {
            gapAt = heardUntil
            onGap(lastPartial)
        }
        // Gleichzeitig hört das genaue Ohr den ganzen Satz (etwa 60 bis 90 ms).
        if quiet >= 0.1, fineAsked < heardUntil, let fine, fine.isReady, samples.count > 3200 {
            let until = heardUntil, mine = round
            fineAsked = until
            fine.hear(samples) { [weak self] text in
                self?.q.async { self.map { if $0.round == mine { $0.fineText = text; $0.fineUntil = until } } }
            }
        }
        let live = segmenter.text
        // Länger als eine halbe Sekunde wartet niemand auf das zweite Ohr. „Stopp“ wartet gar nicht.
        let both = fine?.isReady != true || samples.count >= 16_000 * 30 || fineUntil >= heardUntil || quiet > 0.5 || Reflex.isStop(live)
        let caughtUp = doneUntil >= heardUntil && both, t = best()
        if live.isEmpty, quiet > 3, !samples.isEmpty { forget() }
        if caughtUp, !t.isEmpty, t != lastLull, spoken {
            lastLull = t
            let rough = Hearing.fix(live), other = Segmenter.plain(t) == Segmenter.plain(rough) ? Hearing.fix(fineText) : rough
            pair.withLock { $0 = (t, other) }
            if Self.raw { print("        beide: \(live) | \(fineText) → \(t)") }
            onLull(t)
        }
        var sentence = segmenter.due(now: now, quietFor: quiet, caughtUp: caughtUp) { [patience] _ in patience(t) }.map { _ in t }
        // Ganz kurze Befehle überhört das Diktat manchmal, das genaue Ohr nicht.
        if sentence == nil, live.isEmpty, caughtUp, quiet > 0.4, !t.isEmpty, (proof?.score ?? 0) > 0.6 { sentence = t; segmenter.cut() }
        guard let sentence else { return }
        let ok = spoken
        proof?.reset()
        forget()
        lastPartial = ""; lastLull = ""
        if ok { onSentence(sentence) } else { onDropped(); log("verworfen (keine Sprache): \(sentence)") }
    }
}
