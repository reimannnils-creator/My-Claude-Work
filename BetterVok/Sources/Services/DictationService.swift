import Foundation
import AVFoundation
import Speech
import Combine

// ============================================================================
// Diktat und Sprech-Aufgaben (Dictating): SFSpeechRecognizer + AVAudioEngine, laufende Teil-Ergebnisse, Pegel für die Wellenanzeige.
// - Erkennt auf dem Gerät, wenn die Sprache das kann (Datenschutz, offline), sonst über Apples Server.
// - Beendet sich selbst nach kurzer Stille (autoStopSilence) und meldet das über `onFinished`.
// - Mikrofon- und Spracherkennungs-Erlaubnis: requestPermission() vor dem ersten start().
// ============================================================================

enum DictationError: LocalizedError {
    case notAuthorized
    case micDenied
    case unsupportedLanguage(String)
    case unavailable
    case noInput
    case engine(String)

    var errorDescription: String? {
        switch self {
        case .notAuthorized: return "Die Spracherkennung ist nicht erlaubt. Erlaube sie in den iOS-Einstellungen unter „better/vok“."
        case .micDenied: return "Das Mikrofon ist nicht erlaubt. Erlaube es in den iOS-Einstellungen unter „better/vok“."
        case .unsupportedLanguage(let id): return "Diese Sprache (\(id)) kann die Spracherkennung auf diesem Gerät nicht."
        case .unavailable: return "Die Spracherkennung ist gerade nicht erreichbar. Prüfe die Internetverbindung oder tippe stattdessen."
        case .noInput: return "Es ist kein Mikrofon verfügbar."
        case .engine(let s): return "Das Mikrofon konnte nicht gestartet werden (\(s))."
        }
    }
}

@MainActor
final class DictationService: ObservableObject, Dictating {

    @Published private(set) var isListening = false
    /// Laufend aktualisierter Text (auch kurz nach stop() noch, wenn das Endergebnis eintrifft).
    @Published private(set) var transcript = ""
    /// 0...1, geglättet, für die Wellenanzeige.
    @Published private(set) var level: Double = 0
    /// Letzte Fehlermeldung (deutsch), z. B. „Ich habe nichts gehört.“ Wird bei jedem start() geleert.
    @Published private(set) var lastError: String?

    /// Sekunden Stille nach dem ersten erkannten Wort, dann stoppt das Diktat selbst. 0 = aus.
    var autoStopSilence: Double = 1.8
    /// Längste Aufnahme in Sekunden.
    var maxDuration: Double = 60
    /// v3: Echo-Unterdrückung des Geräts einschalten (Sprachmodus: Piks spricht, während das Mikrofon offen ist).
    var voiceProcessing = false
    /// Wird aufgerufen, wenn die Aufnahme von selbst endet (Stille, Endergebnis, Fehler, Zeitlimit), nicht bei stop().
    var onFinished: ((String) -> Void)?

    /// Aufnahme der letzten Runde (WAV), nur wenn die Max-Spracherkennung an ist. Wird bei der nächsten Aufnahme gelöscht.
    private(set) var lastRecording: URL?
    private var sink: WavSink?

    private var engine: AVAudioEngine?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var generation = 0
    private var running = false
    private var silenceTask: Task<Void, Never>?
    private var maxTask: Task<Void, Never>?
    private var interruptionObserver: NSObjectProtocol?
    private lazy var probe: SFSpeechRecognizer? = SFSpeechRecognizer(locale: Locale(identifier: "de-DE")) ?? SFSpeechRecognizer()

    init() {
        interruptionObserver = NotificationCenter.default.addObserver(
            forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] note in
            let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
            Task { @MainActor in
                guard let self = self, let raw = raw, AVAudioSession.InterruptionType(rawValue: raw) == .began else { return }
                if self.running { self.finish(auto: true) }
            }
        }
    }

    // MARK: Max-Spracherkennung (ElevenLabs Scribe über den Max-Server)

    static let maxSTTKey = "bettervok.max.stt"

    /// Max-Abo vorhanden und Schalter „Genauere Erkennung“ an (Standard: an)?
    @MainActor static var wantsMaxRecording: Bool {
        guard MaxCloud.shared.isReady else { return false }
        return (UserDefaults.standard.object(forKey: maxSTTKey) as? Bool) ?? true
    }

    /// Schickt die letzte Aufnahme an den Max-Server und liefert den genaueren Text. nil = nicht möglich oder nichts verstanden.
    /// Die Erkennung des Geräts läuft weiter wie bisher (offline, sofort); das hier verbessert nur das Ergebnis.
    func refineWithMax(localeID: String) async -> String? {
        guard let url = lastRecording, let data = try? Data(contentsOf: url), data.count > 4_000, data.count < 9_000_000 else { return nil }
        do {
            let text = try await MaxCloud.shared.transcribe(audio: data, contentType: "audio/wav", lang: localeID)
            return text.isEmpty ? nil : text
        } catch {
            return nil
        }
    }

    // MARK: Verfügbarkeit und Erlaubnis

    /// Gibt es Spracherkennung, und ist sie nicht verboten? (Erlaubnis kann noch ausstehen.)
    var isAvailable: Bool {
        let status = SFSpeechRecognizer.authorizationStatus()
        if status == .denied || status == .restricted { return false }
        if AVAudioApplication.shared.recordPermission == .denied { return false }
        return probe?.isAvailable ?? false
    }

    func requestPermission() async -> Bool {
        let speechOK: Bool = await withCheckedContinuation { (c: CheckedContinuation<Bool, Never>) in
            SFSpeechRecognizer.requestAuthorization { status in c.resume(returning: status == .authorized) }
        }
        if !speechOK { return false }
        return await AVAudioApplication.requestRecordPermission()
    }

    // MARK: Start und Stopp

    func start(localeID: String) throws {
        try start(localeID: localeID, hints: [])
    }

    /// Wie start(localeID:), mit erwarteten Wörtern (verbessert die Erkennung einzelner Vokabeln).
    func start(localeID: String, hints: [String]) throws {
        if running { cancelCurrent() }
        lastError = nil
        guard SFSpeechRecognizer.authorizationStatus() == .authorized else { throw DictationError.notAuthorized }
        guard AVAudioApplication.shared.recordPermission == .granted else { throw DictationError.micDenied }
        guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: localeID)) else { throw DictationError.unsupportedLanguage(localeID) }
        guard recognizer.isAvailable else { throw DictationError.unavailable }

        try AudioSessionCoordinator.shared.beginRecording()
        let audio = AVAudioEngine()
        let input = audio.inputNode
        if voiceProcessing { try? input.setVoiceProcessingEnabled(true) }
        let format = input.outputFormat(forBus: 0)
        guard format.sampleRate > 0, format.channelCount > 0 else {
            AudioSessionCoordinator.shared.endRecording()
            throw DictationError.noInput
        }

        let req = SFSpeechAudioBufferRecognitionRequest()
        req.shouldReportPartialResults = true
        req.taskHint = .dictation
        if recognizer.supportsOnDeviceRecognition { req.requiresOnDeviceRecognition = true }
        if !hints.isEmpty { req.contextualStrings = hints }
        req.addsPunctuation = false

        generation += 1
        let mine = generation
        if let old = lastRecording { try? FileManager.default.removeItem(at: old) }
        lastRecording = nil
        sink = Self.wantsMaxRecording ? WavSink(format: format) : nil
        input.installTap(onBus: 0, bufferSize: 1024, format: format, block: Self.makeTap(request: req, sink: sink) { [weak self] value in
            Task { @MainActor in self?.pushLevel(value, generation: mine) }
        })
        audio.prepare()
        do {
            try audio.start()
        } catch {
            input.removeTap(onBus: 0)
            AudioSessionCoordinator.shared.endRecording()
            throw DictationError.engine(error.localizedDescription)
        }

        engine = audio
        request = req
        transcript = ""
        level = 0
        running = true
        isListening = true
        task = recognizer.recognitionTask(with: req, resultHandler: Self.makeHandler { [weak self] text, isFinal, error in
            Task { @MainActor in self?.handle(text: text, isFinal: isFinal, error: error, generation: mine) }
        })

        maxTask?.cancel()
        let limit = maxDuration
        maxTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(limit * 1_000_000_000))
            if Task.isCancelled { return }
            await MainActor.run { if let s = self, s.running, s.generation == mine { s.finish(auto: true) } }
        }
    }

    @discardableResult
    func stop() -> String {
        let text = transcript
        if running { finish(auto: false) }
        return text
    }

    // MARK: Ablauf

    private func cancelCurrent() {
        silenceTask?.cancel()
        maxTask?.cancel()
        teardownAudio()
        task?.cancel()
        task = nil
        running = false
        isListening = false
        level = 0
        generation += 1
    }

    /// Beendet die Aufnahme. Das Endergebnis der Erkennung darf danach noch eintreffen (transcript wird aktualisiert).
    private func finish(auto: Bool) {
        if !running { return }
        running = false
        silenceTask?.cancel()
        maxTask?.cancel()
        teardownAudio()
        task?.finish()
        isListening = false
        level = 0
        if auto { onFinished?(transcript) }
    }

    private func teardownAudio() {
        if let e = engine {
            e.stop()
            e.inputNode.removeTap(onBus: 0)
        }
        request?.endAudio()
        engine = nil
        request = nil
        if let w = sink { w.close(); lastRecording = w.hasAudio ? w.url : nil; sink = nil }
        AudioSessionCoordinator.shared.endRecording()
    }

    private func pushLevel(_ value: Float, generation g: Int) {
        guard running, g == generation else { return }
        level = max(0, min(1, level * 0.6 + Double(value) * 0.4))
    }

    private func handle(text: String?, isFinal: Bool, error: Error?, generation g: Int) {
        guard g == generation else { return }
        if let t = text, t != transcript {
            transcript = t
            if running && !t.isEmpty { armSilenceTimer(generation: g) }
        }
        if let error = error {
            // „Keine Sprache erkannt“ (1110) und Abbrüche (216, 301) sind keine echten Fehler.
            let code = (error as NSError).code
            if running {
                if transcript.isEmpty && code != 216 && code != 301 { lastError = "Ich habe nichts gehört. Tippe aufs Mikrofon und sprich deutlich." }
                finish(auto: true)
            }
            return
        }
        if isFinal && running { finish(auto: true) }
    }

    private func armSilenceTimer(generation g: Int) {
        silenceTask?.cancel()
        if autoStopSilence <= 0 { return }
        let wait = autoStopSilence
        silenceTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(wait * 1_000_000_000))
            if Task.isCancelled { return }
            await MainActor.run { if let s = self, s.running, s.generation == g { s.finish(auto: true) } }
        }
    }

    // MARK: Audio-Thread (nicht am MainActor)

    /// Tap-Block: reicht Puffer an die Erkennung weiter und meldet etwa 20-mal pro Sekunde den Pegel (0...1).
    nonisolated private static func makeTap(request: SFSpeechAudioBufferRecognitionRequest,
                                            sink: WavSink?,
                                            onLevel: @escaping @Sendable (Float) -> Void) -> AVAudioNodeTapBlock {
        var last = CFAbsoluteTimeGetCurrent()
        return { buffer, _ in
            request.append(buffer)
            sink?.write(buffer)
            let now = CFAbsoluteTimeGetCurrent()
            if now - last < 0.05 { return }
            last = now
            onLevel(DictationService.bufferLevel(of: buffer))
        }
    }

    nonisolated private static func makeHandler(_ onResult: @escaping @Sendable (String?, Bool, Error?) -> Void)
        -> (SFSpeechRecognitionResult?, Error?) -> Void {
        return { result, error in
            onResult(result?.bestTranscription.formattedString, result?.isFinal ?? false, error)
        }
    }

    /// Lautstärke eines Puffers als 0...1 (-50 dB = 0, 0 dB = 1).
    nonisolated static func bufferLevel(of buffer: AVAudioPCMBuffer) -> Float {
        guard let channels = buffer.floatChannelData else { return 0 }
        let n = Int(buffer.frameLength)
        if n == 0 { return 0 }
        let samples = channels[0]
        var sum: Float = 0
        for i in 0..<n {
            let v = samples[i]
            sum += v * v
        }
        let rms = sqrt(sum / Float(n))
        let db = 20 * log10(max(rms, 0.000_01))
        return max(0, min(1, (db + 50) / 50))
    }
}

/// Schreibt die Aufnahme parallel zur Erkennung in eine WAV-Datei (16 Bit, höchstens ~45 Sekunden). Sicher für den Audio-Thread.
final class WavSink: @unchecked Sendable {
    let url: URL
    private let lock = NSLock()
    private var file: AVAudioFile?
    private var frames: Int64 = 0
    private let maxFrames: Int64
    var hasAudio: Bool { lock.lock(); defer { lock.unlock() }; return frames > 0 }

    init?(format: AVAudioFormat) {
        let u = FileManager.default.temporaryDirectory.appendingPathComponent("max-stt-\(UUID().uuidString).wav")
        let settings: [String: Any] = [
            AVFormatIDKey: kAudioFormatLinearPCM,
            AVSampleRateKey: format.sampleRate,
            AVNumberOfChannelsKey: Int(format.channelCount),
            AVLinearPCMBitDepthKey: 16,
            AVLinearPCMIsFloatKey: false,
            AVLinearPCMIsBigEndianKey: false
        ]
        guard let f = try? AVAudioFile(forWriting: u, settings: settings, commonFormat: .pcmFormatFloat32, interleaved: false) else { return nil }
        url = u
        file = f
        maxFrames = Int64(format.sampleRate * 45)
    }

    func write(_ buffer: AVAudioPCMBuffer) {
        lock.lock(); defer { lock.unlock() }
        guard let f = file, frames < maxFrames else { return }
        if (try? f.write(from: buffer)) != nil { frames += Int64(buffer.frameLength) }
    }

    /// Schließt die Datei (schreibt den WAV-Kopf).
    func close() {
        lock.lock(); file = nil; lock.unlock()
    }
}
