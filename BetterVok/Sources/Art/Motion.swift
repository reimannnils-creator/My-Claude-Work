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

    // MARK: Zeitgesteuerte Bewegung (für TimelineView-Abläufe; dieselben Formeln stehen in tools/preview/anim_curves.py)

    /// Fortschritt 0…1 im Zeitfenster [a, b] (davor 0, danach 1).
    static func window(_ t: Double, _ a: Double, _ b: Double) -> Double { return clamp01((t - a) / max(0.0001, b - a)) }

    /// Gedämpfte Feder von 0 nach 1 nach `t` Sekunden – wie SwiftUI .spring(response:dampingFraction:), aber als Formel,
    /// damit mehrere Teile mit Versatz auf derselben Uhr laufen können.
    static func spring(_ t: Double, response: Double = 0.5, damping: Double = 0.6) -> Double {
        if t <= 0 { return 0 }
        let w0 = 2 * Double.pi / max(0.01, response)
        let z = max(0.01, damping)
        if z >= 1 { return 1 - (1 + w0 * t) * exp(-w0 * t) }
        let wd = w0 * (1 - z * z).squareRoot()
        return 1 - exp(-z * w0 * t) * (cos(wd * t) + z * w0 / wd * sin(wd * t))
    }

    /// Geschwindigkeit der Feder (Einheiten pro Sekunde) – für Strecken/Stauchen in schneller Bewegung.
    static func springVelocity(_ t: Double, response: Double = 0.5, damping: Double = 0.6) -> Double {
        let h = 1.0 / 240.0
        return (spring(t + h, response: response, damping: damping) - spring(t - h, response: response, damping: damping)) / (2 * h)
    }

    /// Strecken und Stauchen mit gleichbleibendem Volumen: k > 0 streckt (hoch und schmal), k < 0 staucht.
    static func squash(_ k: Double) -> (x: Double, y: Double) {
        let y = max(0.4, 1 + k)
        return (1 / y.squareRoot(), y)
    }

    /// Weiches Rauschen −1…1 aus drei Sinus mit unrunden Frequenzen (wirkt nicht wie eine Schleife).
    static func noise(_ t: Double, _ seed: Double = 0) -> Double {
        let a = sin(t * 2.13 + seed * 1.7)
        let b = sin(t * 3.71 + seed * 4.3 + 1.1)
        let c = sin(t * 7.19 + seed * 2.9 + 2.3)
        return (a * 0.5 + b * 0.32 + c * 0.18)
    }

    static func easeOutCubic(_ x: Double) -> Double { let u = 1 - clamp01(x); return 1 - u * u * u }
    static func easeInCubic(_ x: Double) -> Double { let c = clamp01(x); return c * c * c }
    static func easeInOutCubic(_ x: Double) -> Double {
        let c = clamp01(x)
        return c < 0.5 ? 4 * c * c * c : 1 - pow(-2 * c + 2, 3) / 2
    }
    /// Wurfbahn: Höhe einer Parabel, die bei u = 0 und u = 1 auf 0 ist und in der Mitte `h` erreicht.
    static func arc(_ u: Double, _ h: Double) -> Double { let c = clamp01(u); return 4 * h * c * (1 - c) }
}

/// Uhr für einen einmaligen Ablauf: Startzeit merken, in TimelineView die vergangenen Sekunden lesen.
struct MomentClock {
    var start: Date? = nil
    func t(_ now: Date) -> Double { guard let s = start else { return -1 }; return now.timeIntervalSince(s) }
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
