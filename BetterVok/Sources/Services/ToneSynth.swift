import Foundation

// ============================================================================
// Erzeugte Töne (kein Fremdmaterial): kurze Folgen von Sinus-/Dreiecktönen mit weicher Hüllkurve.
// Rein rechnerisch, ohne Audio-Framework: liefert Float-Samples (Mono) für Feedback.
// ============================================================================

enum ToneSynth {

    enum Wave { case sine, triangle, soft }

    struct Note {
        var freq: Double
        var sweepTo: Double? = nil       // Tonhöhe am Ende (Gleiten)
        var duration: Double
        var gain: Double = 0.5
        var wave: Wave = .sine
        var rest: Double = 0             // Pause nach dem Ton
    }

    static let sampleRate: Double = 44_100

    /// Notenfolge je Ereignis.
    static func notes(for event: FeedbackEvent) -> [Note] {
        switch event {
        case .tap:
            return [Note(freq: 880, duration: 0.03, gain: 0.22)]
        case .correct:
            return [Note(freq: 523.25, duration: 0.07, gain: 0.45), Note(freq: 659.25, duration: 0.07, gain: 0.45), Note(freq: 783.99, duration: 0.16, gain: 0.5)]
        case .wrong:
            return [Note(freq: 220, duration: 0.11, gain: 0.5, wave: .triangle), Note(freq: 165, duration: 0.2, gain: 0.5, wave: .triangle)]
        case .combo:
            return [Note(freq: 783.99, duration: 0.05, gain: 0.4), Note(freq: 987.77, duration: 0.05, gain: 0.4),
                    Note(freq: 1174.66, duration: 0.05, gain: 0.4), Note(freq: 1567.98, duration: 0.14, gain: 0.45, wave: .soft)]
        case .chestOpen:
            return [Note(freq: 300, sweepTo: 900, duration: 0.32, gain: 0.35, wave: .soft),
                    Note(freq: 1318.5, duration: 0.08, gain: 0.4), Note(freq: 1760, duration: 0.2, gain: 0.45, wave: .soft)]
        case .levelUp:
            return [Note(freq: 523.25, duration: 0.09, gain: 0.45), Note(freq: 659.25, duration: 0.09, gain: 0.45),
                    Note(freq: 783.99, duration: 0.09, gain: 0.45), Note(freq: 1046.5, duration: 0.3, gain: 0.5, wave: .soft)]
        case .heartLost:
            return [Note(freq: 330, sweepTo: 200, duration: 0.28, gain: 0.45, wave: .triangle)]
        case .streak:
            return [Note(freq: 98, duration: 0.07, gain: 0.5, wave: .triangle), Note(freq: 392, duration: 0.07, gain: 0.4),
                    Note(freq: 523.25, duration: 0.07, gain: 0.4), Note(freq: 659.25, duration: 0.07, gain: 0.4),
                    Note(freq: 783.99, duration: 0.2, gain: 0.45, wave: .soft)]
        case .win:
            return [Note(freq: 523.25, duration: 0.1, gain: 0.45), Note(freq: 523.25, duration: 0.1, gain: 0.45, rest: 0.03),
                    Note(freq: 659.25, duration: 0.1, gain: 0.45), Note(freq: 783.99, duration: 0.12, gain: 0.45),
                    Note(freq: 1046.5, duration: 0.34, gain: 0.5, wave: .soft)]
        case .lose:
            return [Note(freq: 392, duration: 0.18, gain: 0.45, wave: .triangle), Note(freq: 330, duration: 0.18, gain: 0.45, wave: .triangle),
                    Note(freq: 262, duration: 0.34, gain: 0.45, wave: .triangle)]
        // Ersatz, falls eine Klangdatei fehlt (die echten Klänge liegen in Resources/Sounds).
        case .select, .pop:
            return [Note(freq: 1046.5, duration: 0.04, gain: 0.25)]
        case .lightning:
            return [Note(freq: 1800, sweepTo: 120, duration: 0.35, gain: 0.4, wave: .triangle)]
        case .boost:
            return [Note(freq: 440, sweepTo: 1760, duration: 0.4, gain: 0.35, wave: .soft)]
        case .pilz, .quest, .unlock:
            return [Note(freq: 659.25, duration: 0.06, gain: 0.35), Note(freq: 987.77, duration: 0.14, gain: 0.4, wave: .soft)]
        case .whoosh, .tick:
            return [Note(freq: 1318.5, duration: 0.02, gain: 0.15)]
        case .listenOn:
            return [Note(freq: 660, duration: 0.06, gain: 0.25), Note(freq: 990, duration: 0.08, gain: 0.25)]
        case .listenOff:
            return [Note(freq: 990, duration: 0.06, gain: 0.25), Note(freq: 660, duration: 0.08, gain: 0.25)]
        }
    }

    /// Samples (Mono, -1...1) für ein Ereignis.
    static func samples(for event: FeedbackEvent, sampleRate sr: Double = sampleRate) -> [Float] {
        var out: [Float] = []
        for note in notes(for: event) {
            out.append(contentsOf: render(note, sampleRate: sr))
            if note.rest > 0 { out.append(contentsOf: [Float](repeating: 0, count: Int(note.rest * sr))) }
        }
        return out
    }

    static func render(_ note: Note, sampleRate sr: Double) -> [Float] {
        let n = max(1, Int(note.duration * sr))
        var samples = [Float](repeating: 0, count: n)
        var phase = 0.0
        let attack = min(0.005, note.duration * 0.2)
        let fade = min(0.012, note.duration * 0.3)
        for i in 0..<n {
            let t = Double(i) / sr
            let f = note.sweepTo.map { note.freq + ($0 - note.freq) * (t / note.duration) } ?? note.freq
            phase += 2 * Double.pi * f / sr
            var v: Double
            switch note.wave {
            case .sine: v = sin(phase)
            case .triangle: v = (2 / Double.pi) * asin(sin(phase))
            case .soft: v = 0.75 * sin(phase) + 0.2 * sin(2 * phase) + 0.05 * sin(3 * phase)
            }
            // Hüllkurve: kurzer Anstieg, sanftes Abklingen, kurzes Ausblenden gegen Knackser.
            var env = t < attack ? t / attack : exp(-3.2 * (t - attack) / max(0.001, note.duration - attack))
            let remaining = note.duration - t
            if remaining < fade { env *= max(0, remaining / fade) }
            v *= env * note.gain
            samples[i] = Float(max(-1, min(1, v)))
        }
        return samples
    }
}
