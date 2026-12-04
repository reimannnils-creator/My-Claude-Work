import SwiftUI
import AVFoundation
import Speech

/// Zustände des Sprachmodus.
enum VoiceState: Equatable {
    case idle, listening, thinking, speaking, muted
    case failed(String)

    var label: String {
        switch self {
        case .idle: return "Tippe auf den Kreis, um zu sprechen"
        case .listening: return "Ich höre zu …"
        case .thinking: return "Denkt nach …"
        case .speaking: return "Spricht – tippe, um zu unterbrechen"
        case .muted: return "Mikrofon aus"
        case .failed(let m): return m
        }
    }
}

/// Hält die aktive Spracherkennung, damit der Aufnahme-Thread Audio ohne Umweg über den Haupt-Thread übergeben kann.
final class RequestBox: @unchecked Sendable {
    private let lock = NSLock()
    private var request: SFSpeechAudioBufferRecognitionRequest?

    func set(_ r: SFSpeechAudioBufferRecognitionRequest?) {
        lock.lock(); request = r; lock.unlock()
    }

    func append(_ buffer: AVAudioPCMBuffer) {
        lock.lock(); let r = request; lock.unlock()
        r?.append(buffer)
    }
}

/// Ein Satz im Gesprächsverlauf des Sprachmodus.
struct VoiceLine: Identifiable, Equatable {
    var id = UUID()
    var fromUser: Bool
    var text: String
    var units: Int? = nil
}

/// Hilfen zum Öffnen des Sprachmodus von überall (Seitenleiste, Kurzbefehl, Tastatur).
@MainActor
enum VoiceSession {
    /// Setzt den offenen Chat fort (oder beginnt einen neuen).
    static func chatModel(for app: AppModel) -> ChatModel {
        ChatModel(chatId: app.chatId, demo: app.isDemo)
    }
}

/// Der Motor des Sprachmodus: hört zu (auf dem Gerät), erkennt Sprechpausen, schickt die Frage in den Chat
/// (Antwortstil „gesprochen“) und liest die Antwort Satz für Satz vor, während sie noch entsteht.
/// Unterbrechen: auf den Kreis tippen oder einfach losreden.
@MainActor
@Observable
final class VoiceEngine: NSObject, AVSpeechSynthesizerDelegate {
    var state: VoiceState = .idle
    /// Pegel 0…1 für den Kreis (Mikrofon beim Zuhören, Sprachhüllkurve beim Sprechen).
    var level: Double = 0
    /// Was gerade erkannt wird (Live-Untertitel).
    var partial = ""
    /// Satz, der gerade gesprochen wird.
    var speakingSentence = ""
    var lines: [VoiceLine] = []
    var muted = false

    private let model: ChatModel
    private weak var app: AppModel?
    private let engine = AVAudioEngine()
    private let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "de-DE"))
    private var request: SFSpeechAudioBufferRecognitionRequest?
    /// Übergibt Audio vom Aufnahme-Thread an die gerade aktive Erkennung (thread-sicher).
    private let box = RequestBox()
    /// Zählt Erkennungs-Durchgänge, damit Meldungen alter Durchgänge ignoriert werden.
    private var generation = 0
    /// Kopfhörer: nur dann zählt Dazwischenreden (sonst hört das Mikrofon die eigene Stimme).
    private var headphones = false
    private var task: SFSpeechRecognitionTask?
    private let synth = AVSpeechSynthesizer()
    private var queue: [String] = []
    private var lastChange = Date()
    private var loudSince: Date?
    private var watcher: Task<Void, Never>?
    private var answerTask: Task<Void, Never>?
    private var running = false
    private var previousStyle = ""

    /// Pause, nach der eine Frage als fertig gilt.
    private let endOfSpeech: TimeInterval = 1.3

    init(model: ChatModel) {
        self.model = model
        super.init()
        synth.delegate = self
    }

    // MARK: Start und Ende

    func start(app: AppModel) async {
        self.app = app
        guard !running else { return }
        let speech = await withCheckedContinuation { (c: CheckedContinuation<SFSpeechRecognizerAuthorizationStatus, Never>) in
            SFSpeechRecognizer.requestAuthorization { c.resume(returning: $0) }
        }
        guard speech == .authorized else { state = .failed("Bitte erlaube die Spracherkennung in den Einstellungen."); return }
        guard await AVAudioApplication.requestRecordPermission() else { state = .failed("Bitte erlaube den Zugriff aufs Mikrofon."); return }
        guard let recognizer, recognizer.isAvailable else { state = .failed("Spracherkennung ist gerade nicht verfügbar."); return }
        do {
            let session = AVAudioSession.sharedInstance()
            // Während StrawMind spricht, bekommt die Erkennung kein Audio – so zählt die eigene Stimme nie als Frage.
            try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothA2DP, .duckOthers])
            try session.setActive(true, options: .notifyOthersOnDeactivation)
            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            input.removeTap(onBus: 0)
            let box = self.box
            input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
                let level = VoiceEngine.rms(buffer)
                box.append(buffer)
                Task { @MainActor [weak self] in self?.micLevel(level) }
            }
            engine.prepare()
            try engine.start()
            running = true
            previousStyle = model.style
            model.style = "voice"
            startWatcher()
            listen()
        } catch {
            state = .failed("Mikrofon konnte nicht starten: \(error.localizedDescription)")
        }
    }

    func stop() {
        watcher?.cancel()
        answerTask?.cancel()
        synth.stopSpeaking(at: .immediate)
        queue = []
        endRecognition()
        if running {
            engine.stop()
            engine.inputNode.removeTap(onBus: 0)
        }
        running = false
        model.style = previousStyle
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        state = .idle
    }

    // MARK: Bedienung

    /// Kreis antippen: beim Sprechen unterbrechen, beim Zuhören sofort absenden, sonst zuhören.
    func tapOrb() {
        switch state {
        case .speaking, .thinking: interrupt()
        case .listening: if !partial.trimmingCharacters(in: .whitespaces).isEmpty { finishUtterance() }
        case .muted: toggleMute()
        default: if running { listen() } else if let app { Task { await start(app: app) } }
        }
    }

    func toggleMute() {
        muted.toggle()
        if muted {
            endRecognition()
            if state == .listening { state = .muted }
        } else if state == .muted || state == .idle {
            listen()
        }
    }

    func interrupt() {
        synth.stopSpeaking(at: .immediate)
        queue = []
        speakingSentence = ""
        answerTask?.cancel()
        listen()
    }

    // MARK: Zuhören

    private func listen() {
        guard running else { return }
        if muted { state = .muted; return }
        endRecognition()
        generation += 1
        let gen = generation
        let req = SFSpeechAudioBufferRecognitionRequest()
        req.shouldReportPartialResults = true
        req.addsPunctuation = true
        if recognizer?.supportsOnDeviceRecognition == true { req.requiresOnDeviceRecognition = true }
        request = req
        box.set(req)
        partial = ""
        lastChange = Date()
        state = .listening
        task = recognizer?.recognitionTask(with: req) { [weak self] result, error in
            let text = result?.bestTranscription.formattedString
            let final = result?.isFinal ?? false
            Task { @MainActor [weak self] in
                guard let self, gen == self.generation, self.state == .listening else { return }
                if let text, text != self.partial { self.partial = text; self.lastChange = Date() }
                if final, !self.partial.isEmpty {
                    self.finishUtterance()
                } else if error != nil {
                    if self.partial.isEmpty {
                        // Erkennung neu starten (z. B. nach langer Stille), mit kurzer Pause.
                        try? await Task.sleep(for: .milliseconds(400))
                        if gen == self.generation, self.state == .listening { self.listen() }
                    } else {
                        self.finishUtterance()
                    }
                }
            }
        }
    }

    private func endRecognition() {
        box.set(nil)
        request?.endAudio()
        task?.cancel()
        task = nil
        request = nil
    }

    /// Wacht über Sprechpausen und darüber, ob jemand losredet, während StrawMind spricht.
    private func startWatcher() {
        watcher?.cancel()
        watcher = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .milliseconds(150))
                guard let self else { return }
                if self.state == .listening, !self.partial.isEmpty, Date().timeIntervalSince(self.lastChange) > self.endOfSpeech {
                    self.finishUtterance()
                }
            }
        }
    }

    private func micLevel(_ l: Double) {
        switch state {
        case .listening:
            level = level * 0.6 + l * 0.4
        case .speaking:
            // Dazwischenreden (nur mit Kopfhörern): deutlich lauter als Umgebung und länger als 0,35 s.
            if headphones && l > 0.62 && !muted {
                if loudSince == nil { loudSince = Date() }
                if let s = loudSince, Date().timeIntervalSince(s) > 0.35 { loudSince = nil; interrupt() }
            } else {
                loudSince = nil
            }
        default:
            level = level * 0.85
        }
    }

    nonisolated static func rms(_ buffer: AVAudioPCMBuffer) -> Double {
        guard let data = buffer.floatChannelData?[0] else { return 0 }
        let n = Int(buffer.frameLength)
        guard n > 0 else { return 0 }
        var sum: Float = 0
        for i in 0..<n { sum += data[i] * data[i] }
        let rms = sqrt(sum / Float(n))
        let db = 20 * log10(max(rms, 0.000_01))
        // -55 dB … -15 dB → 0 … 1
        return Double(min(1, max(0, (db + 55) / 40)))
    }

    // MARK: Fragen und Antworten

    private func finishUtterance() {
        let text = partial.trimmingCharacters(in: .whitespacesAndNewlines)
        endRecognition()
        partial = ""
        guard !text.isEmpty, let app else { listen(); return }
        lines.append(VoiceLine(fromUser: true, text: text))
        state = .thinking
        ask(text, app: app)
    }

    private func ask(_ text: String, app: AppModel) {
        answerTask?.cancel()
        answerTask = Task { [weak self] in
            guard let self else { return }
            // Läuft noch eine unterbrochene Antwort, erst beenden (sie bleibt im Chat).
            if self.model.sending {
                self.model.stop()
                for _ in 0..<40 where self.model.sending { try? await Task.sleep(for: .milliseconds(75)) }
            }
            let before = self.model.messages.count
            self.model.mode = "auto"
            self.model.send(text: text, app: app)
            var consumed = 0
            var full = ""
            // Während die Antwort entsteht: fertige Sätze sofort vorlesen.
            while self.model.sending && !Task.isCancelled {
                full = self.model.streamText
                consumed = self.enqueueSentences(from: full, consumed: consumed, final: false)
                try? await Task.sleep(for: .milliseconds(80))
            }
            if Task.isCancelled { return }
            if let last = self.model.messages.last, self.model.messages.count > before, !last.isUser {
                let finalText = last.text ?? ""
                if finalText.hasPrefix(String(full.prefix(consumed))) { full = finalText } else if full.isEmpty { full = finalText; consumed = 0 }
                self.lines.append(VoiceLine(fromUser: false, text: VoiceEngine.speakable(finalText), units: last.units))
            } else if let e = self.model.error {
                self.lines.append(VoiceLine(fromUser: false, text: e))
                self.say(e)
            }
            _ = self.enqueueSentences(from: full, consumed: consumed, final: true)
            if self.queue.isEmpty && !self.synth.isSpeaking { self.listen() }
        }
    }

    /// Schneidet fertige Sätze ab `consumed` heraus, stellt sie in die Warteschlange und gibt die neue Position zurück.
    private func enqueueSentences(from text: String, consumed: Int, final: Bool) -> Int {
        guard text.count > consumed else { return consumed }
        let rest = String(text.dropFirst(consumed))
        var cut = 0
        var sentence = ""
        var pos = 0
        for ch in rest {
            sentence.append(ch)
            pos += 1
            if ".!?:\n".contains(ch), sentence.trimmingCharacters(in: .whitespacesAndNewlines).count > 2 {
                say(sentence)
                sentence = ""
                cut = pos
            }
        }
        if final, !sentence.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            say(sentence)
            cut = pos
        }
        return consumed + cut
    }

    private func say(_ raw: String) {
        let text = VoiceEngine.speakable(raw)
        guard !text.isEmpty else { return }
        queue.append(text)
        if !synth.isSpeaking { speakNext() }
    }

    private func speakNext() {
        guard !queue.isEmpty else {
            speakingSentence = ""
            if !model.sending { listen() }
            return
        }
        let text = queue.removeFirst()
        speakingSentence = text
        if state != .speaking {
            let outs = AVAudioSession.sharedInstance().currentRoute.outputs.map(\.portType)
            headphones = outs.contains { [.headphones, .bluetoothA2DP, .bluetoothHFP, .bluetoothLE].contains($0) }
        }
        state = .speaking
        let u = AVSpeechUtterance(string: text)
        u.voice = VoiceEngine.bestGermanVoice
        u.rate = AVSpeechUtteranceDefaultSpeechRate * 1.04
        u.pitchMultiplier = 1.0
        u.postUtteranceDelay = 0.04
        synth.speak(u)
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, willSpeakRangeOfSpeechString characterRange: NSRange, utterance: AVSpeechUtterance) {
        // Jedes Wort lässt den Kreis kurz aufleuchten.
        Task { @MainActor in self.level = min(1, 0.55 + Double(characterRange.length) * 0.05) }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor in
            self.level = 0.2
            guard self.state == .speaking else { return }
            self.speakNext()
        }
    }

    // MARK: Hilfen

    /// Beste deutsche Stimme auf dem Gerät (Premium vor Erweitert vor Standard).
    static var bestGermanVoice: AVSpeechSynthesisVoice? {
        let voices = AVSpeechSynthesisVoice.speechVoices().filter { $0.language == "de-DE" }
        return voices.max { $0.quality.rawValue < $1.quality.rawValue } ?? AVSpeechSynthesisVoice(language: "de-DE")
    }

    /// Markdown, Links und Code fürs Vorlesen entfernen.
    nonisolated static func speakable(_ s: String) -> String {
        var t = s
        t = t.replacingOccurrences(of: #"```[\s\S]*?```"#, with: " Den Code siehst du im Chat. ", options: .regularExpression)
        t = t.replacingOccurrences(of: #"\[([^\]]+)\]\([^)]+\)"#, with: "$1", options: .regularExpression)
        t = t.replacingOccurrences(of: #"https?://\S+"#, with: "", options: .regularExpression)
        t = t.replacingOccurrences(of: #"[*_`#>|]"#, with: "", options: .regularExpression)
        t = t.replacingOccurrences(of: #"(?m)^\s*[-•]\s+"#, with: "", options: .regularExpression)
        t = t.replacingOccurrences(of: #"\s+"#, with: " ", options: .regularExpression)
        return t.trimmingCharacters(in: .whitespacesAndNewlines)
    }
}

// MARK: - Ansicht

/// Vollbild-Sprachmodus: großer leuchtender Kreis, Live-Untertitel, unten Mikrofon, Beenden und Text.
/// Die Fragen und Antworten landen im offenen Chat.
struct VoiceModeView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var engine: VoiceEngine
    @State private var showText = false
    private let model: ChatModel
    private let demoState: VoiceState?

    init(model: ChatModel, demoState: VoiceState? = nil) {
        self.model = model
        self.demoState = demoState
        _engine = State(initialValue: VoiceEngine(model: model))
    }

    private var state: VoiceState { demoState ?? engine.state }
    private var orbSize: CGFloat { Pad.isPad ? 340 : 250 }

    var body: some View {
        ZStack {
            Color.white.ignoresSafeArea()
            TopGlow(height: Pad.isPad ? 420 : 320)
                .frame(maxHeight: .infinity, alignment: .top)
                .ignoresSafeArea()
            VStack(spacing: 0) {
                topBar
                Spacer(minLength: 12)
                if showText {
                    transcript
                        .transition(.opacity.combined(with: .move(edge: .bottom)))
                } else {
                    VoiceOrb(state: state, level: demoState == .speaking ? 0.7 : engine.level, reduceMotion: reduceMotion)
                        .frame(width: orbSize, height: orbSize)
                        .contentShape(Circle())
                        .onTapGesture { engine.tapOrb() }
                        .accessibilityLabel("Sprachkreis")
                        .accessibilityHint(state.label)
                        .accessibilityAddTraits(.isButton)
                        .transition(.opacity.combined(with: .scale(scale: 0.9)))
                    caption
                        .padding(.top, Pad.isPad ? 44 : 32)
                        .padding(.horizontal, 28)
                }
                Spacer(minLength: 12)
                Text(state.label)
                    .font(.system(size: Pad.s(16), weight: .light))
                    .foregroundStyle(Brand.ink2)
                    .contentTransition(.opacity)
                    .animation(.smooth, value: state)
                    .padding(.bottom, 18)
                controls
                    .padding(.bottom, 16)
            }
            .frame(maxWidth: 760)
        }
        .statusBarHidden(false)
        .task {
            if demoState == nil { await engine.start(app: app) } else { engine.lines = VoiceDemo.lines }
        }
        .onDisappear {
            engine.stop()
            // Den Chat dahinter neu laden, damit die gesprochenen Fragen und Antworten sichtbar sind.
            if model.chatId != nil, app.chatId != model.chatId || app.tab == .chat {
                app.chatId = model.chatId
                app.chatKey = UUID()
            }
        }
        .sensoryFeedback(.impact(weight: .light), trigger: state)
    }

    // MARK: Teile

    private var topBar: some View {
        HStack {
            TierMenu(selected: Binding(get: { model.tier }, set: { model.tier = $0 }))
            Spacer()
            if let d = app.unitsDay, let limit = d.limit {
                Text("\(max(0, Int(limit - (d.used ?? 0)))) E übrig")
                    .font(.system(size: Pad.s(13), weight: .light))
                    .foregroundStyle(Brand.ink2)
                    .padding(.horizontal, Pad.s(10))
                    .frame(height: Pad.s(28))
                    .strawGlass(in: Capsule())
            }
        }
        .padding(.horizontal, 20)
        .padding(.top, 8)
    }

    @ViewBuilder
    private var caption: some View {
        let text: String = {
            if demoState == .speaking { return VoiceDemo.speaking }
            switch state {
            case .listening: return engine.partial
            case .speaking: return engine.speakingSentence
            case .thinking: return engine.lines.last(where: \.fromUser)?.text ?? ""
            default: return ""
            }
        }()
        Text(text.isEmpty ? " " : text)
            .font(.system(size: Pad.s(22), weight: .thin))
            .foregroundStyle(state == .thinking ? Brand.ink2 : Brand.ink)
            .multilineTextAlignment(.center)
            .lineLimit(4)
            .frame(maxWidth: .infinity, minHeight: Pad.s(110), alignment: .top)
            .animation(.smooth(duration: 0.25), value: text)
    }

    private var transcript: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    if engine.lines.isEmpty {
                        Text("Noch nichts gesagt.").font(.system(size: Pad.s(17), weight: .thin)).foregroundStyle(Brand.ink2)
                    }
                    ForEach(engine.lines) { l in
                        VStack(alignment: l.fromUser ? .trailing : .leading, spacing: 4) {
                            Text(l.text)
                                .font(.system(size: Pad.s(17), weight: .thin))
                                .padding(.horizontal, 14).padding(.vertical, 10)
                                .background(l.fromUser ? Color.black.opacity(0.055) : Color.clear, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                            if let u = l.units { Text("\(u) E").font(.system(size: Pad.s(12), weight: .light)).foregroundStyle(Brand.ink3) }
                        }
                        .frame(maxWidth: .infinity, alignment: l.fromUser ? .trailing : .leading)
                        .id(l.id)
                    }
                    if !engine.partial.isEmpty {
                        Text(engine.partial)
                            .font(.system(size: Pad.s(17), weight: .thin))
                            .foregroundStyle(Brand.ink2)
                            .frame(maxWidth: .infinity, alignment: .trailing)
                            .id("partial")
                    }
                }
                .padding(.horizontal, 22)
                .padding(.vertical, 10)
            }
            .onChange(of: engine.lines.count) { _, _ in
                if let id = engine.lines.last?.id { withAnimation { proxy.scrollTo(id, anchor: .bottom) } }
            }
        }
    }

    private var controls: some View {
        HStack(spacing: Pad.isPad ? 36 : 26) {
            roundButton(symbol: engine.muted ? "mic.slash" : "mic", label: engine.muted ? "Mikrofon an" : "Mikrofon aus", active: engine.muted) {
                engine.toggleMute()
            }
            Button {
                engine.stop()
                dismiss()
            } label: {
                Image(systemName: "xmark")
                    .font(.system(size: Pad.s(22), weight: .regular))
                    .foregroundStyle(.white)
                    .frame(width: Pad.s(72), height: Pad.s(72))
                    .background(Brand.ink, in: Circle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Sprachmodus beenden")
            roundButton(symbol: showText ? "circle.circle" : "text.bubble", label: showText ? "Kreis zeigen" : "Text zeigen", active: showText) {
                withAnimation(.smooth) { showText.toggle() }
            }
        }
    }

    private func roundButton(symbol: String, label: String, active: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: Pad.s(21), weight: .light))
                .foregroundStyle(active ? Brand.magenta : Brand.ink)
                .frame(width: Pad.s(60), height: Pad.s(60))
                .strawGlass(in: Circle(), interactive: true)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
    }
}

/// Der leuchtende Kreis: weiche Farbwolken aus den Markenfarben, die sich drehen und mit dem Pegel atmen.
/// Nur Elfenbein, Lila, Rosa und Pink – kein Gelb neben Pink, damit beim Mischen kein Orange entsteht.
struct VoiceOrb: View {
    var state: VoiceState
    var level: Double
    var reduceMotion = false

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0, paused: reduceMotion)) { tl in
            let t = tl.date.timeIntervalSinceReferenceDate
            Canvas { ctx, size in
                let d = min(size.width, size.height)
                let r = d / 2
                let c = CGPoint(x: size.width / 2, y: size.height / 2)
                let rect = CGRect(x: c.x - r, y: c.y - r, width: d, height: d)
                ctx.clip(to: Path(ellipseIn: rect))
                ctx.fill(Path(rect), with: .radialGradient(Gradient(colors: [Brand.ivory, Brand.blush]), center: c, startRadius: 0, endRadius: r))
                var blobs = ctx
                blobs.addFilter(.blur(radius: r * 0.22))
                let speed: Double = state == .thinking ? 1.6 : (state == .speaking ? 0.9 : 0.5)
                let colors: [Color] = muted ? [Color.gray.opacity(0.35), Color.gray.opacity(0.2), Color.white, Color.gray.opacity(0.25)]
                    : [Brand.ivory, Brand.lilac, Brand.rose.opacity(0.85), Brand.magenta.opacity(0.6)]
                for (i, color) in colors.enumerated() {
                    let a = t * speed + Double(i) * 1.57
                    let orbit = r * (0.30 + 0.06 * sin(t * 0.7 + Double(i)))
                    let p = CGPoint(x: c.x + cos(a) * orbit, y: c.y + sin(a * 1.21) * orbit)
                    let br = r * (0.52 + 0.10 * sin(t * 1.3 + Double(i) * 2))
                    blobs.fill(Path(ellipseIn: CGRect(x: p.x - br, y: p.y - br, width: br * 2, height: br * 2)), with: .color(color))
                }
                // Glanz oben links (wie Glas)
                ctx.fill(Path(ellipseIn: CGRect(x: c.x - r * 0.62, y: c.y - r * 0.80, width: r * 0.9, height: r * 0.55)),
                         with: .radialGradient(Gradient(colors: [Color.white.opacity(0.55), Color.white.opacity(0)]), center: CGPoint(x: c.x - r * 0.2, y: c.y - r * 0.55), startRadius: 0, endRadius: r * 0.5))
            }
        }
        .overlay(Circle().strokeBorder(Color.white.opacity(0.8), lineWidth: 1.5))
        .scaleEffect(1 + (state == .listening || state == .speaking ? level * 0.10 : 0))
        .animation(.smooth(duration: 0.12), value: level)
        .shadow(color: Brand.magenta.opacity(muted ? 0.05 : 0.22), radius: 34, y: 12)
        .opacity(state == .thinking ? 0.85 : 1)
    }

    private var muted: Bool {
        if case .muted = state { return true }
        if case .failed = state { return true }
        return false
    }
}

/// Beispielinhalte für Bildschirmfotos (Demo-Modus).
enum VoiceDemo {
    static let speaking = "Der Himmel ist blau, weil die Luft kurzwelliges blaues Licht viel stärker streut als rotes."
    static let lines: [VoiceLine] = [
        VoiceLine(fromUser: true, text: "Warum ist der Himmel eigentlich blau?"),
        VoiceLine(fromUser: false, text: speaking + " Deshalb kommt das blaue Licht aus allen Richtungen zu uns.", units: 8),
    ]
}
