import Foundation
import AVFoundation
import UIKit

// ============================================================================
// Rückmeldung (Feedbacking): Haptik + erzeugte Töne. Respektiert profile.hapticsOn und profile.sound.
// Töne entstehen in ToneSynth und laufen über eine eigene AVAudioEngine (mischt sich mit Musik, stört Vorlesen/Diktat nicht).
// ============================================================================

@MainActor
final class Feedback: Feedbacking {

    private weak var store: AppStore?
    private var engine: AVAudioEngine?
    private var player: AVAudioPlayerNode?
    private var buffers: [FeedbackEvent: AVAudioPCMBuffer] = [:]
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
        case .tap:
            selection.selectionChanged()
        case .correct:
            notification.notificationOccurred(.success)
        case .wrong:
            notification.notificationOccurred(.error)
        case .combo:
            rigid.impactOccurred(intensity: 1.0)
        case .chestOpen:
            pulses([(medium, 0.0), (medium, 0.07), (heavy, 0.15)])
        case .levelUp:
            notification.notificationOccurred(.success)
            pulses([(light, 0.18), (medium, 0.26)])
        case .heartLost:
            notification.notificationOccurred(.warning)
        case .streak:
            pulses([(medium, 0.0), (heavy, 0.1)])
        case .win:
            notification.notificationOccurred(.success)
            pulses([(medium, 0.2), (heavy, 0.3)])
        case .lose:
            notification.notificationOccurred(.error)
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

    private func sound(_ e: FeedbackEvent) {
        // Screenshot-Läufe im Simulator haben kein Audiogerät: dort keine Töne.
        if ScreenshotMode.tab != nil { return }
        guard startEngineIfNeeded(), let player = player, let engine = engine, engine.isRunning else { return }
        guard let buffer = buffer(for: e) else { return }
        player.scheduleBuffer(buffer, at: nil, options: [.interrupts], completionHandler: nil)
        if !player.isPlaying { player.play() }
    }

    private func buffer(for e: FeedbackEvent) -> AVAudioPCMBuffer? {
        if let b = buffers[e] { return b }
        guard let format = format else { return nil }
        let samples = ToneSynth.samples(for: e, sampleRate: format.sampleRate)
        if samples.isEmpty { return nil }
        guard let buf = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(samples.count)),
              let channel = buf.floatChannelData?[0] else { return nil }
        buf.frameLength = AVAudioFrameCount(samples.count)
        for i in 0..<samples.count { channel[i] = samples[i] }
        buffers[e] = buf
        return buf
    }

    /// Startet die Engine beim ersten Ton (oder nach einer Unterbrechung). false, wenn das nicht klappt.
    @discardableResult
    private func startEngineIfNeeded() -> Bool {
        if failedToStart { return false }
        if let e = engine, e.isRunning { return true }
        AudioSessionCoordinator.shared.prepareEffects()
        let audio = engine ?? AVAudioEngine()
        let node = player ?? AVAudioPlayerNode()
        if engine == nil {
            guard let fmt = AVAudioFormat(standardFormatWithSampleRate: ToneSynth.sampleRate, channels: 1) else {
                failedToStart = true
                return false
            }
            audio.attach(node)
            audio.connect(node, to: audio.mainMixerNode, format: fmt)
            audio.mainMixerNode.outputVolume = 0.8
            format = fmt
            engine = audio
            player = node
            configObserver = NotificationCenter.default.addObserver(
                forName: .AVAudioEngineConfigurationChange, object: audio, queue: .main) { [weak self] _ in
                Task { @MainActor in
                    // Ausgabegerät gewechselt (Kopfhörer, Anruf): beim nächsten Ton neu starten.
                    self?.player?.stop()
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
