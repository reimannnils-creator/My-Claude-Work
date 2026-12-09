import Foundation
import AVFoundation
import UIKit

// ============================================================================
// Rückmeldung (Feedbacking): Haptik + erzeugte Töne. Respektiert profile.hapticsOn und profile.sound.
// v3: Klänge sind Dateien aus Resources/Sounds (erzeugt von tools/sound/make_sounds.py), laufen über 4 Spieler einer eigenen AVAudioEngine.
// ToneSynth bleibt als Ersatz, falls eine Datei fehlt.
// ============================================================================

@MainActor
final class Feedback: Feedbacking {

    private weak var store: AppStore?
    private var engine: AVAudioEngine?
    private var players: [AVAudioPlayerNode] = []
    private var nextPlayer = 0
    /// Pro Ereignis eine oder mehrere Aufnahmen (sfx-correct, sfx-correct-2, …): jedes Mal eine andere, so klingt es nie gleich.
    private var buffers: [FeedbackEvent: [AVAudioPCMBuffer]] = [:]
    private var lastTake: [FeedbackEvent: Int] = [:]
    private var format: AVAudioFormat?
    private var failedToStart = false
    private var configObserver: NSObjectProtocol?

    private let selection = UISelectionFeedbackGenerator()
    private let notification = UINotificationFeedbackGenerator()
    private let light = UIImpactFeedbackGenerator(style: .light)
    private let medium = UIImpactFeedbackGenerator(style: .medium)
    private let heavy = UIImpactFeedbackGenerator(style: .heavy)
    private let rigid = UIImpactFeedbackGenerator(style: .rigid)

    init(store: AppStore?) {
        self.store = store
    }

    /// Lässt die Haptik schon vor dem ersten Einsatz warm laufen.
    /// Die Ton-Engine startet bewusst erst beim ersten Ton: AVAudioEngine beim App-Start auf dem Hauptthread
    /// blockierte im Simulator ohne Audiogerät ~9 s und CoreAudio brach die App ab ("RPC timeout. Apparently deadlocked").
    func prepare() {
        selection.prepare()
        notification.prepare()
    }

    func play(_ e: FeedbackEvent) {
        let profile = store?.profile
        if profile?.hapticsOn ?? true { haptic(e) }
        if profile?.sound ?? true { sound(e) }
    }

    private var soundOn: Bool { return store?.profile.sound ?? true }

    // MARK: Haptik

    private func haptic(_ e: FeedbackEvent) {
        switch e {
        case .tap, .select, .tick:
            selection.selectionChanged()
        case .pop, .pilz:
            light.impactOccurred(intensity: 0.7)
        case .correct:
            notification.notificationOccurred(.success)
        case .wrong:
            notification.notificationOccurred(.error)
        case .combo:
            rigid.impactOccurred(intensity: 1.0)
        case .lightning:
            pulses([(rigid, 0.0), (heavy, 0.05), (medium, 0.12), (light, 0.22)])
        case .chestOpen:
            pulses([(medium, 0.0), (medium, 0.07), (heavy, 0.15)])
        case .levelUp:
            notification.notificationOccurred(.success)
            pulses([(light, 0.18), (medium, 0.26)])
        case .heartLost:
            notification.notificationOccurred(.warning)
        case .streak:
            pulses([(medium, 0.0), (heavy, 0.1), (heavy, 0.55)])
        case .boost:
            pulses([(light, 0.0), (light, 0.1), (medium, 0.2), (heavy, 0.75)])
        case .win:
            notification.notificationOccurred(.success)
            pulses([(medium, 0.2), (heavy, 0.3)])
        case .lose:
            notification.notificationOccurred(.error)
        case .unlock, .quest:
            pulses([(light, 0.0), (medium, 0.1)])
        case .whoosh, .listenOn, .listenOff:
            light.impactOccurred(intensity: 0.5)
        }
    }

    /// Mehrere Impulse mit Abstand (Sekunden).
    private func pulses(_ list: [(UIImpactFeedbackGenerator, Double)]) {
        for (generator, delay) in list {
            if delay <= 0 {
                generator.impactOccurred()
            } else {
                Task { @MainActor in
                    try? await Task.sleep(nanoseconds: UInt64(delay * 1_000_000_000))
                    generator.impactOccurred()
                }
            }
        }
    }

    // MARK: Ton

    /// Klangdatei je Ereignis (erzeugt von tools/sound/make_sounds.py).
    static func fileName(_ e: FeedbackEvent) -> String {
        switch e {
        case .tap: return "sfx-tap"
        case .select: return "sfx-select"
        case .pop: return "sfx-pop"
        case .correct: return "sfx-correct"
        case .wrong: return "sfx-wrong"
        case .combo: return "sfx-combo"
        case .lightning: return "sfx-lightning"
        case .chestOpen: return "sfx-chest"
        case .levelUp: return "sfx-levelup"
        case .heartLost: return "sfx-heart"
        case .streak: return "sfx-streak"
        case .boost: return "sfx-boost"
        case .win: return "sfx-win"
        case .lose: return "sfx-lose"
        case .pilz: return "sfx-pilz"
        case .unlock: return "sfx-unlock"
        case .whoosh: return "sfx-whoosh"
        case .tick: return "sfx-tick"
        case .quest: return "sfx-quest"
        case .listenOn: return "sfx-listen-on"
        case .listenOff: return "sfx-listen-off"
        }
    }

    private func sound(_ e: FeedbackEvent) {
        // Screenshot-Läufe im Simulator haben kein Audiogerät: dort keine Töne.
        if ScreenshotMode.tab != nil { return }
        guard startEngineIfNeeded(), let engine = engine, engine.isRunning, !players.isEmpty else { return }
        guard let buffer = buffer(for: e) else { return }
        // Mehrere Spieler: ein neuer Klang schneidet den vorigen nicht ab (richtig + Combo + Blitz gleichzeitig).
        let node = players[nextPlayer % players.count]
        nextPlayer += 1
        node.stop()
        node.volume = Self.volume(e)
        node.scheduleBuffer(buffer, at: nil, options: [], completionHandler: nil)
        node.play()
    }

    /// Lautstärke je Ereignis: kleine Bedientöne leiser als Belohnungen.
    static func volume(_ e: FeedbackEvent) -> Float {
        switch e {
        case .tap, .select, .tick, .pop: return 0.55
        case .listenOn, .listenOff, .whoosh: return 0.6
        default: return 0.9
        }
    }

    private func buffer(for e: FeedbackEvent) -> AVAudioPCMBuffer? {
        if let list = buffers[e], !list.isEmpty { return pick(from: list, for: e) }
        guard let format = format else { return nil }
        var list: [AVAudioPCMBuffer] = []
        let base = Self.fileName(e)
        for name in [base, base + "-2", base + "-3", base + "-4"] {
            if let file = Self.loadFile(name), let b = Self.convert(file, to: format) { list.append(b) }
        }
        if list.isEmpty {
            // Ersatz: einfacher Synthesizer (mono → beide Kanäle)
            let samples = ToneSynth.samples(for: e, sampleRate: format.sampleRate)
            if samples.isEmpty { return nil }
            guard let buf = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(samples.count)) else { return nil }
            buf.frameLength = AVAudioFrameCount(samples.count)
            for ch in 0..<Int(format.channelCount) {
                guard let channel = buf.floatChannelData?[ch] else { continue }
                for i in 0..<samples.count { channel[i] = samples[i] }
            }
            list = [buf]
        }
        buffers[e] = list
        return pick(from: list, for: e)
    }

    /// Nächste Aufnahme: zufällig, aber nie zweimal dieselbe hintereinander.
    private func pick(from list: [AVAudioPCMBuffer], for e: FeedbackEvent) -> AVAudioPCMBuffer {
        if list.count == 1 { return list[0] }
        var i = Int.random(in: 0..<list.count)
        if i == lastTake[e] { i = (i + 1) % list.count }
        lastTake[e] = i
        return list[i]
    }

    private static func loadFile(_ name: String) -> AVAudioPCMBuffer? {
        let url = Bundle.main.url(forResource: name, withExtension: "wav")
            ?? Bundle.main.url(forResource: name, withExtension: "wav", subdirectory: "Sounds")
            ?? Bundle.main.url(forResource: name, withExtension: "wav", subdirectory: "Resources/Sounds")
        guard let url = url, let file = try? AVAudioFile(forReading: url) else { return nil }
        let frames = AVAudioFrameCount(file.length)
        guard frames > 0, let buf = AVAudioPCMBuffer(pcmFormat: file.processingFormat, frameCapacity: frames) else { return nil }
        do { try file.read(into: buf) } catch { return nil }
        return buf
    }

    /// Bringt eine Datei in das Format der Engine (Kanäle, Abtastrate).
    private static func convert(_ src: AVAudioPCMBuffer, to format: AVAudioFormat) -> AVAudioPCMBuffer? {
        if src.format == format { return src }
        guard let conv = AVAudioConverter(from: src.format, to: format) else { return nil }
        let ratio = format.sampleRate / src.format.sampleRate
        let cap = AVAudioFrameCount(Double(src.frameLength) * ratio + 1024)
        guard let out = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: cap) else { return nil }
        var fed = false
        var err: NSError?
        let status = conv.convert(to: out, error: &err) { _, outStatus in
            if fed { outStatus.pointee = .endOfStream; return nil }
            fed = true
            outStatus.pointee = .haveData
            return src
        }
        return (status == .error || err != nil) ? nil : out
    }

    /// Startet die Engine beim ersten Ton (oder nach einer Unterbrechung). false, wenn das nicht klappt.
    @discardableResult
    private func startEngineIfNeeded() -> Bool {
        if failedToStart { return false }
        if let e = engine, e.isRunning { return true }
        AudioSessionCoordinator.shared.prepareEffects()
        let audio = engine ?? AVAudioEngine()
        if engine == nil {
            guard let fmt = AVAudioFormat(standardFormatWithSampleRate: ToneSynth.sampleRate, channels: 2) else {
                failedToStart = true
                return false
            }
            var nodes: [AVAudioPlayerNode] = []
            for _ in 0..<4 {
                let node = AVAudioPlayerNode()
                audio.attach(node)
                audio.connect(node, to: audio.mainMixerNode, format: fmt)
                nodes.append(node)
            }
            audio.mainMixerNode.outputVolume = 0.85
            format = fmt
            engine = audio
            players = nodes
            configObserver = NotificationCenter.default.addObserver(
                forName: .AVAudioEngineConfigurationChange, object: audio, queue: .main) { [weak self] _ in
                Task { @MainActor in
                    // Ausgabegerät gewechselt (Kopfhörer, Anruf): beim nächsten Ton neu starten.
                    self?.players.forEach { $0.stop() }
                    self?.engine?.stop()
                }
            }
        }
        do {
            audio.prepare()
            try audio.start()
            return true
        } catch {
            // Beim nächsten Versuch nochmal probieren, aber nicht bei jedem Tippen neu scheitern.
            failedToStart = true
            Task { @MainActor [weak self] in
                try? await Task.sleep(nanoseconds: 5_000_000_000)
                self?.failedToStart = false
            }
            return false
        }
    }
}
