// Speech.swift – Diktat (Spracherkennung) und Vorlesen (Sprachausgabe).

import Foundation
import Observation
#if canImport(Speech)
import Speech
#endif
#if canImport(AVFoundation)
import AVFoundation
#endif

@MainActor
@Observable
final class Dictation {
    var isRecording = false
    var transcript = ""
    var level: Float = 0
    var error: String?

    #if canImport(Speech)
    @ObservationIgnored private let engine = AVAudioEngine()
    @ObservationIgnored private var request: SFSpeechAudioBufferRecognitionRequest?
    @ObservationIgnored private var task: SFSpeechRecognitionTask?
    #endif

    func toggle(locale: String) async {
        if isRecording { stop() } else { await start(locale: locale) }
    }

    func start(locale: String) async {
        #if canImport(Speech)
        error = nil
        transcript = ""
        let auth = await withCheckedContinuation { (c: CheckedContinuation<SFSpeechRecognizerAuthorizationStatus, Never>) in
            SFSpeechRecognizer.requestAuthorization { c.resume(returning: $0) }
        }
        guard auth == .authorized else {
            error = "Spracherkennung ist nicht erlaubt (Einstellungen → Datenschutz → Spracherkennung)."
            return
        }
        let micOK = await AVAudioApplication.requestRecordPermission()
        guard micOK else {
            error = "Kein Zugriff auf das Mikrofon."
            return
        }
        guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: locale)), recognizer.isAvailable else {
            error = "Spracherkennung für \(locale) ist gerade nicht verfügbar."
            return
        }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playAndRecord, mode: .measurement, options: [.duckOthers, .defaultToSpeaker])
            try session.setActive(true, options: .notifyOthersOnDeactivation)
            let req = SFSpeechAudioBufferRecognitionRequest()
            req.shouldReportPartialResults = true
            if recognizer.supportsOnDeviceRecognition { req.requiresOnDeviceRecognition = true }
            request = req
            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            input.removeTap(onBus: 0)
            input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
                req.append(buffer)
                let lvl = Dictation.rms(buffer)
                Task { @MainActor in self?.level = lvl }
            }
            engine.prepare()
            try engine.start()
            isRecording = true
            task = recognizer.recognitionTask(with: req) { [weak self] result, err in
                let text = result?.bestTranscription.formattedString
                let final = result?.isFinal ?? false
                Task { @MainActor in
                    guard let self else { return }
                    if let text { self.transcript = text }
                    if err != nil || final { self.stop() }
                }
            }
        } catch {
            self.error = "Aufnahme konnte nicht starten: \(error.localizedDescription)"
            stop()
        }
        #else
        error = "Spracherkennung wird auf diesem System nicht unterstützt."
        #endif
    }

    func stop() {
        #if canImport(Speech)
        if engine.isRunning {
            engine.stop()
            engine.inputNode.removeTap(onBus: 0)
        }
        request?.endAudio()
        task?.finish()
        request = nil
        task = nil
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        #endif
        isRecording = false
        level = 0
    }

    #if canImport(Speech)
    nonisolated static func rms(_ buffer: AVAudioPCMBuffer) -> Float {
        guard let ch = buffer.floatChannelData?[0] else { return 0 }
        let n = Int(buffer.frameLength)
        if n == 0 { return 0 }
        var sum: Float = 0
        for i in 0..<n { sum += ch[i] * ch[i] }
        let rms = (sum / Float(n)).squareRoot()
        return min(1, rms * 12)
    }
    #endif
}

@MainActor
@Observable
final class Speaker: NSObject {
    static let shared = Speaker()
    var speakingID: String?
    #if canImport(AVFoundation)
    @ObservationIgnored private let synth = AVSpeechSynthesizer()
    #endif

    override init() {
        super.init()
        #if canImport(AVFoundation)
        synth.delegate = self
        #endif
    }

    static var germanVoices: [(id: String, name: String)] {
        #if canImport(AVFoundation)
        return AVSpeechSynthesisVoice.speechVoices()
            .filter { $0.language.hasPrefix("de") }
            .sorted { $0.quality.rawValue > $1.quality.rawValue }
            .map { ($0.identifier, "\($0.name)\($0.quality == .premium ? " (Premium)" : $0.quality == .enhanced ? " (Erweitert)" : "")") }
        #else
        return []
        #endif
    }

    func toggle(_ text: String, id: String, voice: String?, rate: Double) {
        #if canImport(AVFoundation)
        if speakingID == id {
            synth.stopSpeaking(at: .immediate)
            speakingID = nil
            return
        }
        synth.stopSpeaking(at: .immediate)
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
        try? AVAudioSession.sharedInstance().setActive(true)
        let u = AVSpeechUtterance(string: Speaker.plain(text))
        if let voice, let v = AVSpeechSynthesisVoice(identifier: voice) {
            u.voice = v
        } else {
            let best = AVSpeechSynthesisVoice.speechVoices().filter { $0.language == "de-DE" }.max { $0.quality.rawValue < $1.quality.rawValue }
            u.voice = best ?? AVSpeechSynthesisVoice(language: "de-DE")
        }
        u.rate = Float(AVSpeechUtteranceMinimumSpeechRate + (AVSpeechUtteranceMaximumSpeechRate - AVSpeechUtteranceMinimumSpeechRate) * Float(rate) * 0.9)
        speakingID = id
        synth.speak(u)
        #endif
    }

    /// Markdown für die Sprachausgabe entfernen.
    static func plain(_ md: String) -> String {
        var s = md
        s = s.replacingOccurrences(of: "```[\\s\\S]*?```", with: " (Codeblock) ", options: .regularExpression)
        s = s.replacingOccurrences(of: "[*_`#>|]", with: "", options: .regularExpression)
        s = s.replacingOccurrences(of: "\\[([^\\]]+)\\]\\([^)]+\\)", with: "$1", options: .regularExpression)
        return s
    }
}

#if canImport(AVFoundation)
extension Speaker: AVSpeechSynthesizerDelegate {
    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor in self.speakingID = nil }
    }
    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        Task { @MainActor in self.speakingID = nil }
    }
}
#endif
