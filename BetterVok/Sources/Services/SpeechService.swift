import Foundation
import AVFoundation
import Combine

// ============================================================================
// Vorlesen (SpeechSynthesizing). v3: natürlicher.
//  1. Cloud-Stimme (OpenAI / Gemini / ElevenLabs, eigener Schlüssel, Cache) wenn gewählt.
//  2. Sonst die beste Gerätestimme: Premium vor Erweitert vor Standard, nie Spaß- oder Eloquence-Stimmen (klingen roboterhaft).
//  3. Satzmelodie: lange Texte in Sätze geteilt, kurze Pausen dazwischen; einzelne Vokabeln etwas langsamer und deutlicher.
// Tempo: Profil.speechRate 0,5 bis 1,2 (1 = normales Tempo des Systems).
// ============================================================================

@MainActor
final class SpeechService: NSObject, ObservableObject, SpeechSynthesizing, AVSpeechSynthesizerDelegate, AVAudioPlayerDelegate {

    /// Cloud-Stimme (oder .device). Wird in den Einstellungen geändert.
    @Published var cloud = CloudVoiceSettings.load() {
        didSet { cloud.save() }
    }
    /// Letzter Fehler der Cloud-Stimme (für die Einstellungen), nil = alles gut.
    @Published private(set) var cloudError: String? = nil
    private var audioPlayer: AVAudioPlayer?
    private var cloudTask: Task<Void, Never>?
    private var pendingUtterances = 0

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

    /// Spielt die Aufnahme einer Kurs-Aufgabe (Kurs-ZIP). false, wenn es sie nicht gibt: dann spricht der Aufrufer wie sonst.
    @discardableResult
    func speakFile(_ file: String, fallback: String, lang: String?) -> Bool {
        guard let url = CourseAudio.shared.url(forFile: file) else { return false }
        stopInternal()
        if !holdsSession {
            AudioSessionCoordinator.shared.beginPlayback()
            holdsSession = true
        }
        isSpeaking = true
        playFile(url, fallback: Self.speakable(fallback), lang: lang)
        return true
    }

    /// Fertige Aufnahme abspielen; bei Fehlern (Datei defekt) die normale Stimme.
    private func playFile(_ url: URL, fallback: String, lang: String?) {
        do {
            let player = try AVAudioPlayer(contentsOf: url)
            player.delegate = self
            player.enableRate = true
            player.rate = Float(max(0.7, min(1.2, rate / 0.9)))
            player.prepareToPlay()
            audioPlayer = player
            if !player.play() { if fallback.isEmpty { finishSpeaking() } else { speakDevice(fallback, lang: lang) } }
        } catch {
            if fallback.isEmpty { finishSpeaking() } else { speakDevice(fallback, lang: lang) }
        }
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
        if !holdsSession {
            AudioSessionCoordinator.shared.beginPlayback()
            holdsSession = true
        }
        isSpeaking = true
        if let own = CourseAudio.shared.url(forSpoken: cleaned) {
            // Der Kurs bringt eine fertige Aufnahme mit (z. B. von ElevenLabs): die hat Vorrang vor jeder Stimme.
            playFile(own, fallback: cleaned, lang: lang)
        } else if cloud.provider != .device && CloudVoice.hasKey(cloud.provider) {
            speakCloud(cleaned, lang: lang)
        } else {
            speakDevice(cleaned, lang: lang)
        }
        return true
    }

    /// Gerätestimme, Satz für Satz mit kleinen Pausen.
    private func speakDevice(_ cleaned: String, lang: String?) {
        let voice = pickVoice(lang: lang)
        let base = AVSpeechUtteranceDefaultSpeechRate
        let single = !cleaned.contains(" ") && cleaned.count <= 24
        let factor = Float(max(0.5, min(1.2, rate))) * (single ? 0.88 : 1.0)
        let chunks = Self.sentences(cleaned)
        pendingUtterances = chunks.count
        for (i, chunk) in chunks.enumerated() {
            let u = AVSpeechUtterance(string: chunk)
            u.voice = voice
            u.rate = max(AVSpeechUtteranceMinimumSpeechRate, min(AVSpeechUtteranceMaximumSpeechRate, factor * base))
            // leichte Hebung am Satzanfang wirkt lebendiger; Fragen etwas höher
            u.pitchMultiplier = chunk.hasSuffix("?") ? 1.06 : (single ? 1.0 : 1.02)
            u.volume = 1.0
            u.preUtteranceDelay = i == 0 ? 0.04 : 0
            u.postUtteranceDelay = i == chunks.count - 1 ? 0 : (chunk.hasSuffix(",") ? 0.08 : 0.16)
            synthesizer.speak(u)
        }
    }

    /// Cloud-Stimme laden (oder aus dem Cache) und abspielen; bei Fehlern sofort Gerätestimme.
    private func speakCloud(_ cleaned: String, lang: String?) {
        let settings = cloud
        cloudTask = Task { @MainActor [weak self] in
            do {
                let url = try await CloudVoice.audio(for: cleaned, lang: lang, settings: settings)
                guard let self = self, !Task.isCancelled, self.isSpeaking else { return }
                let player = try AVAudioPlayer(contentsOf: url)
                player.delegate = self
                player.enableRate = true
                player.rate = Float(max(0.7, min(1.2, self.rate / 0.9)))
                player.prepareToPlay()
                self.audioPlayer = player
                self.cloudError = nil
                if !player.play() { self.speakDevice(cleaned, lang: lang) }
            } catch {
                guard let self = self, !Task.isCancelled, self.isSpeaking else { return }
                self.cloudError = (error as? LocalizedError)?.errorDescription ?? error.localizedDescription
                self.speakDevice(cleaned, lang: lang)
            }
        }
    }

    /// Teilt Text in Sätze (und lange Sätze an Kommas), damit die Stimme atmet.
    static func sentences(_ text: String) -> [String] {
        var out: [String] = []
        var cur = ""
        for ch in text {
            cur.append(ch)
            if ".!?;:".contains(ch) || (ch == "," && cur.count > 70) {
                let t = cur.trimmingCharacters(in: .whitespaces)
                if !t.isEmpty { out.append(t) }
                cur = ""
            }
        }
        let rest = cur.trimmingCharacters(in: .whitespaces)
        if !rest.isEmpty { out.append(rest) }
        // sehr kurze Stücke an das vorige hängen (z. B. „Ja.“), damit es nicht abgehackt klingt
        var merged: [String] = []
        for p in out {
            if let last = merged.last, p.count < 12 || last.count < 12 {
                merged[merged.count - 1] = last + " " + p
            } else {
                merged.append(p)
            }
        }
        return merged.isEmpty ? [text] : merged
    }

    func stop() {
        stopInternal()
    }

    private func stopInternal() {
        cloudTask?.cancel()
        cloudTask = nil
        let hadPlayer = audioPlayer != nil
        audioPlayer?.stop()
        audioPlayer = nil
        let wasSpeaking = synthesizer.isSpeaking || synthesizer.isPaused
        if wasSpeaking { synthesizer.stopSpeaking(at: .immediate) }
        pendingUtterances = 0
        // Wer auf die abgebrochene Äußerung wartet, wird sofort freigegeben.
        resumeWaiters()
        // Delegate meldet das Ende meist selbst; falls nicht, sicherheitshalber hier aufräumen.
        if isSpeaking && (!wasSpeaking || hadPlayer) { finishSpeaking() }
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

    /// Stimmen einer Sprache (z. B. "en-GB" → alle englischen), beste Qualität zuerst. Roboterhafte Stimmen fehlen.
    func voices(for lang: String) -> [(id: String, name: String)] {
        let prefix = String(lang.split(separator: "-").first ?? Substring(lang)).lowercased()
        let list = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.lowercased().hasPrefix(prefix) && !Self.isRobotic($0) }
        let sorted = list.sorted { a, b in
            if Self.score(a, lang) != Self.score(b, lang) { return Self.score(a, lang) > Self.score(b, lang) }
            return a.name < b.name
        }
        return sorted.map { v in
            (id: v.identifier, name: "\(v.name) (\(Self.qualityName(v.quality)), \(v.language))")
        }
    }

    /// Eloquence- und Spaßstimmen (Flüstern, Roboter, Glocken …) klingen künstlich.
    static func isRobotic(_ v: AVSpeechSynthesisVoice) -> Bool {
        let id = v.identifier.lowercased()
        if id.contains("eloquence") || id.contains("speech.synthesis.voice") { return true }
        if #available(iOS 17.0, *) { if v.voiceTraits.contains(.isNoveltyVoice) { return true } }
        return false
    }

    /// Rangfolge: Qualität zuerst, dann genaue Sprache, dann Siri-ähnliche Neural-Stimmen.
    static func score(_ v: AVSpeechSynthesisVoice, _ lang: String) -> Int {
        var s = 0
        switch v.quality {
        case .premium: s += 300
        case .enhanced: s += 200
        default: s += 100
        }
        if v.language == lang { s += 20 }
        let id = v.identifier.lowercased()
        if id.contains("premium") { s += 10 }
        if id.contains("siri") { s += 5 }
        return s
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
        let candidates = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.lowercased().hasPrefix(prefix) && !Self.isRobotic($0) }
        if let best = candidates.max(by: { Self.score($0, language) < Self.score($1, language) }) { return best }
        return AVSpeechSynthesisVoice(language: language)
    }

    /// Gibt es für die Sprache nur Standard-Stimmen? Dann zeigen die Einstellungen den Hinweis zum Laden besserer Stimmen.
    func onlyBasicVoices(for lang: String) -> Bool {
        let prefix = String(lang.split(separator: "-").first ?? Substring(lang)).lowercased()
        return !AVSpeechSynthesisVoice.speechVoices().contains { $0.language.lowercased().hasPrefix(prefix) && $0.quality != .default && !Self.isRobotic($0) }
    }

    // MARK: Delegate (kann auf beliebigen Threads aufgerufen werden)

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor in self.utteranceEnded() }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        Task { @MainActor in self.utteranceEnded() }
    }

    private func utteranceEnded() {
        if pendingUtterances > 0 { pendingUtterances -= 1 }
        // Läuft schon die nächste Äußerung (weitere Sätze oder nach stop + neues speak), nichts beenden.
        if synthesizer.isSpeaking || pendingUtterances > 0 { return }
        finishSpeaking()
    }

    // MARK: AVAudioPlayerDelegate (Cloud-Stimme)

    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor in
            if self.audioPlayer === player {
                self.audioPlayer = nil
                self.finishSpeaking()
            }
        }
    }
}
