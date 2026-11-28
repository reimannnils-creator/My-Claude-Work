import Foundation
import AVFoundation

// ============================================================================
// Eine Stelle für die Audio-Sitzung: Vorlesen (Wiedergabe), Aufnehmen (Diktat/Sprachmodus) und kurze Effekt-Töne
// stören sich sonst gegenseitig. Aufnehmen braucht .playAndRecord, Vorlesen .playback/.playAndRecord.
// ============================================================================

@MainActor
final class AudioSessionCoordinator {
    static let shared = AudioSessionCoordinator()

    private(set) var recording = false
    private var playbackUsers = 0
    /// v3: Gesprächsmodus (Sprachmodus freihändig): Aufnahme und Wiedergabe gleichzeitig, mit Echo-Unterdrückung (.voiceChat).
    /// Dann wechselt die Kategorie nie mitten im Satz.
    var conversation = false

    private init() {}

    /// Vor dem Vorlesen: Wiedergabe, andere Musik wird leiser (nicht abgebrochen). Läuft gerade eine Aufnahme, bleibt es bei .playAndRecord.
    func beginPlayback() {
        playbackUsers += 1
        let session = AVAudioSession.sharedInstance()
        do {
            if conversation {
                try session.setCategory(.playAndRecord, mode: .voiceChat, options: [.defaultToSpeaker, .allowBluetooth, .duckOthers])
            } else if recording {
                try session.setCategory(.playAndRecord, mode: .spokenAudio, options: [.defaultToSpeaker, .allowBluetooth, .duckOthers])
            } else {
                try session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
            }
            try session.setActive(true)
        } catch {
            // Ohne Sitzung spricht das System trotzdem, nur evtl. leiser oder gestoppt.
        }
    }

    func endPlayback() {
        playbackUsers = max(0, playbackUsers - 1)
        deactivateIfIdle()
    }

    /// Vor dem Aufnehmen. Wirft, wenn die Sitzung nicht umgestellt werden kann.
    func beginRecording() throws {
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playAndRecord, mode: conversation ? .voiceChat : .measurement, options: [.defaultToSpeaker, .allowBluetooth, .duckOthers])
        try session.setActive(true, options: [])
        recording = true
    }

    func endRecording() {
        recording = false
        deactivateIfIdle()
    }

    /// Effekt-Töne: mischen sich mit anderer Musik, ändern laufende Aufnahmen/Vorlesen nicht.
    func prepareEffects() {
        if recording || playbackUsers > 0 { return }
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.ambient, mode: .default, options: [.mixWithOthers])
        try? session.setActive(true)
    }

    private func deactivateIfIdle() {
        if recording || playbackUsers > 0 { return }
        let session = AVAudioSession.sharedInstance()
        try? session.setActive(false, options: [.notifyOthersOnDeactivation])
    }
}
