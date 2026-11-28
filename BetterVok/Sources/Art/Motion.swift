import SwiftUI

// ============================================================================
// Zeitfunktionen für Hand-Animationen (CSS cubic-bezier, Schlüsselbilder).
// ============================================================================

extension Animation {
    /// Die eine Bewegung der App für alles, was sich einordnet (Popover, Seitenwechsel, Blätter, Karten):
    /// setzt sich in etwa 0,6 s mit kleinem Überschwingen. Keine zweite Feder daneben.
    static let settle = Animation.spring(response: 0.55, dampingFraction: 0.78)
    /// Dieselbe Bewegung, nur kürzer (Schalter, Chips, kleine Dinge).
    static let settleQuick = Animation.spring(response: 0.32, dampingFraction: 0.8)
}

enum Motion {
    /// CSS cubic-bezier(x1, y1, x2, y2) an der Stelle t (0...1).
    static func bezier(_ x1: Double, _ y1: Double, _ x2: Double, _ y2: Double, _ t: Double) -> Double {
        if t <= 0 { return 0 }
        if t >= 1 { return 1 }
        func curve(_ a: Double, _ b: Double, _ s: Double) -> Double {
            let u = 1 - s
            return 3 * u * u * s * a + 3 * u * s * s * b + s * s * s
        }
        var lo = 0.0
        var hi = 1.0
        var s = t
        var i = 0
        while i < 28 {
            let x = curve(x1, x2, s)
            if abs(x - t) < 0.0004 { break }
            if x < t { lo = s } else { hi = s }
            s = (lo + hi) / 2
            i += 1
        }
        return curve(y1, y2, s)
    }

    /// var(--pop) aus app.css: cubic-bezier(.34,1.56,.64,1) (leichtes Überschwingen).
    static func pop(_ t: Double) -> Double { return bezier(0.34, 1.56, 0.64, 1, t) }
    /// var(--ease)
    static func ease(_ t: Double) -> Double { return bezier(0.25, 0.1, 0.25, 1, t) }

    /// Schlüsselbilder mit Überschwingen je Abschnitt.
    static func keyframes(_ u: Double, _ frames: [(Double, Double)], pop usePop: Bool = false) -> Double {
        guard let first = frames.first else { return 0 }
        if u <= first.0 { return first.1 }
        var i = 1
        while i < frames.count {
            let a = frames[i - 1]
            let b = frames[i]
            if u <= b.0 {
                let k = (u - a.0) / max(0.0001, b.0 - a.0)
                let e = usePop ? pop(k) : MascotMotion.ease(k)
                return a.1 + (b.1 - a.1) * e
            }
            i += 1
        }
        return frames[frames.count - 1].1
    }

    static func clamp01(_ x: Double) -> Double { return max(0, min(1, x)) }

    /// Zählt nur dann hoch, wenn Bewegung erlaubt ist (Aufrufer prüft Reduce Motion).
    static func lerp(_ a: Double, _ b: Double, _ t: Double) -> Double { return a + (b - a) * t }
}

/// Einfacher, wiederholbarer Zufall (für Konfetti und Funken, damit Animationen nicht springen).
struct SeededRandom {
    private var state: UInt64
    init(seed: UInt64) { state = seed == 0 ? 0x9E3779B97F4A7C15 : seed }
    mutating func next() -> Double {
        state ^= state << 13
        state ^= state >> 7
        state ^= state << 17
        return Double(state % 1_000_000) / 1_000_000.0
    }
    mutating func range(_ a: Double, _ b: Double) -> Double { return a + (b - a) * next() }
}
