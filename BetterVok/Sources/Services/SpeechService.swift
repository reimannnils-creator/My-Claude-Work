import Foundation
import AVFoundation
import Combine

// ============================================================================
// Vorlesen (SpeechSynthesizing) mit AVSpeechSynthesizer: Stimmwahl, Tempo, Warten bis fertig.
// Tempo: Profil.speechRate 0,5 bis 1,2 (1 = normales Tempo des Systems, also AVSpeechUtteranceDefaultSpeechRate).
// ============================================================================

@MainActor
final class SpeechService: NSObject, ObservableObject, SpeechSynthesizing, AVSpeechSynthesizerDelegate {

    @Published private(set) var isSpeaking = false

    /// Gewählte Stimme (Kennung einer AVSpeechSynthesisVoice). nil = beste Stimme der Sprache.
    @Published var voiceID: String? {
        didSet { UserDefaults.standard.set(voiceID, forKey: Keys.voice) }
    }

    /// Tempo 0,5 bis 1,2 (Profil: speechRate).
    @Published var rate: Double = 0.9

    private enum Keys { static let voice = "bettervok.speech.voice" }

    private let synthesizer = AVSpeechSynthesizer()
    private var waiters: [CheckedContinuation<Void, Never>] = []
    private var holdsSession = false

    override init() {
        super.init()
        voiceID = UserDefaults.standard.string(forKey: Keys.voice)
        synthesizer.delegate = self
    }

    // MARK: Sprechen

    func speak(_ text: String, lang: String?) {
        startSpeaking(text, lang: lang)
    }

    /// Spricht und wartet, bis fertig oder abgebrochen (für den Sprachmodus).
    func speakAndWait(_ text: String, lang: String?) async {
        if !startSpeaking(text, lang: lang) { return }
        await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in
            waiters.append(c)
        }
    }

    /// true, wenn tatsächlich gesprochen wird.
    @discardableResult
    private func startSpeaking(_ text: String, lang: String?) -> Bool {
        let cleaned = Self.speakable(text)
        if cleaned.isEmpty { return false }
        stopInternal()
        let u = AVSpeechUtterance(string: cleaned)
        u.voice = pickVoice(lang: lang)
        let base = AVSpeechUtteranceDefaultSpeechRate
        let wanted = Float(max(0.5, min(1.2, rate))) * base
        u.rate = max(AVSpeechUtteranceMinimumSpeechRate, min(AVSpeechUtteranceMaximumSpeechRate, wanted))
        u.pitchMultiplier = 1.0
        u.preUtteranceDelay = 0.05
        if !holdsSession {
            AudioSessionCoordinator.shared.beginPlayback()
            holdsSession = true
        }
        isSpeaking = true
        synthesizer.speak(u)
        return true
    }

    func stop() {
        stopInternal()
    }

    private func stopInternal() {
        let wasSpeaking = synthesizer.isSpeaking || synthesizer.isPaused
        if wasSpeaking { synthesizer.stopSpeaking(at: .immediate) }
        // Wer auf die abgebrochene Äußerung wartet, wird sofort freigegeben.
        resumeWaiters()
        // Delegate meldet das Ende meist selbst; falls nicht, sicherheitshalber hier aufräumen.
        if isSpeaking && !wasSpeaking { finishSpeaking() }
    }

    private func resumeWaiters() {
        let pending = waiters
        waiters = []
        for c in pending { c.resume() }
    }

    private func finishSpeaking() {
        if holdsSession {
            AudioSessionCoordinator.shared.endPlayback()
            holdsSession = false
        }
        isSpeaking = false
        resumeWaiters()
    }

    /// Entfernt Zeichen, die schlecht vorgelesen werden (Emojis, Markdown-Sternchen, Pfeile).
    static func speakable(_ text: String) -> String {
        var out = ""
        for ch in text {
            if ch.unicodeScalars.contains(where: { $0.properties.isEmojiPresentation }) { continue }
            if "*_#`~|".contains(ch) { out.append(" "); continue }
            if ch == "→" { out.append(" "); continue }
            out.append(ch)
        }
        let parts = out.components(separatedBy: .whitespacesAndNewlines).filter { !$0.isEmpty }
        return parts.joined(separator: " ")
    }

    // MARK: Stimmen

    func hasVoice(for lang: String) -> Bool {
        return AVSpeechSynthesisVoice(language: lang) != nil
    }

    /// Stimmen einer Sprache (z. B. "en-GB" → alle englischen), beste Qualität zuerst.
    func voices(for lang: String) -> [(id: String, name: String)] {
        let prefix = String(lang.split(separator: "-").first ?? Substring(lang)).lowercased()
        let list = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.lowercased().hasPrefix(prefix) }
        let sorted = list.sorted { a, b in
            if a.quality.rawValue != b.quality.rawValue { return a.quality.rawValue > b.quality.rawValue }
            if (a.language == lang) != (b.language == lang) { return a.language == lang }
            return a.name < b.name
        }
        return sorted.map { v in
            (id: v.identifier, name: "\(v.name) (\(Self.qualityName(v.quality)), \(v.language))")
        }
    }

    private static func qualityName(_ q: AVSpeechSynthesisVoiceQuality) -> String {
        switch q {
        case .enhanced: return "erweitert"
        case .premium: return "Premium"
        default: return "Standard"
        }
    }

    /// Die gewählte Stimme, wenn sie zur Sprache passt; sonst die beste Stimme der Sprache; sonst die des Geräts.
    private func pickVoice(lang: String?) -> AVSpeechSynthesisVoice? {
        let language = lang ?? AVSpeechSynthesisVoice.currentLanguageCode()
        if let id = voiceID, let v = AVSpeechSynthesisVoice(identifier: id) {
            let a = v.language.lowercased().prefix(2)
            let b = language.lowercased().prefix(2)
            if a == b { return v }
        }
        let prefix = String(language.split(separator: "-").first ?? Substring(language)).lowercased()
        let candidates = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.lowercased().hasPrefix(prefix) }
        let exact = candidates.filter { $0.language == language }
        let pool = exact.isEmpty ? candidates : exact
        if let best = pool.max(by: { $0.quality.rawValue < $1.quality.rawValue }) { return best }
        return AVSpeechSynthesisVoice(language: language)
    }

    // MARK: Delegate (kann auf beliebigen Threads aufgerufen werden)

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor in self.utteranceEnded() }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        Task { @MainActor in self.utteranceEnded() }
    }

    private func utteranceEnded() {
        // Läuft schon die nächste Äußerung (z. B. nach stop + neues speak), nichts beenden.
        if synthesizer.isSpeaking { return }
        finishSpeaking()
    }
}
