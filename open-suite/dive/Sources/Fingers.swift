import AppKit
import os

/// Zwei Finger auf dem Touchpad, nachgemacht: scrollen und zum Zoomen auseinander- oder zusammenziehen.
/// Der Zeiger liegt dabei wie bei einem Menschen auf dem, was sich bewegen soll.
struct Glide: Equatable {
    enum Way: String { case up, down, left, right, bigger, smaller }
    var way: Way
    /// Beim Scrollen in Fensterlängen, beim Zoomen der Faktor (immer über 1).
    var much = 0.8
    /// Worauf der Zeiger liegen soll, in Anteilen der Arbeitsfläche. nil: Mitte.
    var spot: [Double]?

    var zooms: Bool { way == .bigger || way == .smaller }
    var name: String {
        switch way {
        case .up: "Hoch"
        case .down: "Runter"
        case .left: "Nach links"
        case .right: "Nach rechts"
        case .bigger: "Größer gezoomt"
        case .smaller: "Kleiner gezoomt"
        }
    }
}

enum Fingers {
    enum Phase: Int64 { case began = 1, changed = 2, ended = 4, cancelled = 8 }

    /// Ein Stück der Zoom-Geste. macOS hat dafür keine öffentliche Funktion. Die Feldnummern sind die, mit denen es
    /// seine eigenen Touchpad-Gesten verschickt; der Selbsttest prüft, dass AppKit daraus wirklich eine Zoom-Geste liest.
    static func pinch(_ part: Double, _ phase: Phase, at p: CGPoint, _ source: CGEventSource?) -> CGEvent? {
        guard let e = CGEvent(source: source), let kind = CGEventType(rawValue: 29), let what = CGEventField(rawValue: 110), let much = CGEventField(rawValue: 113), let step = CGEventField(rawValue: 132) else { return nil }
        e.type = kind                                  // Geste
        e.setIntegerValueField(what, value: 8)         // Zoomen
        e.setDoubleValueField(much, value: part)       // so viel größer als eben
        e.setIntegerValueField(step, value: phase.rawValue)
        e.location = p
        e.flags = []
        return e
    }

    /// Teilt den Zoom in Stücke. Die App rechnet jedes Mal mal (1 + Stück), am Ende kommt genau der Faktor heraus.
    static func parts(_ factor: Double) -> [Double] {
        let f = min(max(factor, 0.05), 20), n = min(max(Int((abs(log(f)) * 26).rounded()), 10), 60)
        // Langsam anfangen und auslaufen, wie Finger es tun.
        let weights = (0..<n).map { sin(Double.pi * (Double($0) + 0.5) / Double(n)) + 0.15 }, all = weights.reduce(0, +)
        return weights.map { exp(log(f) * $0 / all) - 1 }
    }

    /// Teilt den Weg in ganze Punkte: schnell los, sanft aus. Zusammen ergeben sie genau `total`.
    static func strides(_ total: Int) -> [Int] {
        let n = min(max(abs(total) / 45, 8), 70)
        var out: [Int] = [], done = 0
        for i in 1...n {
            let t = Double(i) / Double(n), now = Int((Double(total) * (1 - pow(1 - t, 2.2))).rounded())
            out.append(now - done); done = now
        }
        return out
    }

    /// Ein Stück Scrollen, so fein wie vom Touchpad und nicht in Rasten wie vom Mausrad.
    static func scroll(_ dx: Int, _ dy: Int, _ phase: Phase, at p: CGPoint, _ flags: CGEventFlags, _ source: CGEventSource?) -> CGEvent? {
        guard let e = CGEvent(scrollWheelEvent2Source: source, units: .pixel, wheelCount: 2, wheel1: Int32(dy), wheel2: Int32(dx), wheel3: 0) else { return nil }
        e.setIntegerValueField(.scrollWheelEventIsContinuous, value: 1)
        e.setIntegerValueField(.scrollWheelEventScrollPhase, value: phase.rawValue)
        e.location = p
        e.flags = flags
        return e
    }
}

extension Slots {
    /// „Scroll ein bisschen runter“, „zoom näher ran“, „zoom doppelt so nah oben links“.
    /// nil, sobald ein Wort dabei ist, für das jemand hinsehen muss („zoom auf das Gesicht“, „scroll bis zu den Kommentaren“).
    static func glide(_ clause: String) -> Glide? {
        // Verhörtes und Zusammengezogenes erst geradeziehen.
        var w: [String] = []
        for x in Segmenter.plain(clause).split(separator: " ").map(String.init) {
            var x = twistedMoves[x] ?? x
            for (long, short) in [("heran", "ran"), ("hinein", "rein"), ("herein", "rein"), ("hinaus", "raus"), ("heraus", "raus"), ("hinunter", "runter"), ("herunter", "runter"), ("hinauf", "hoch"), ("herauf", "hoch"), ("rauf", "hoch")] where x.hasPrefix(long) { x = short + x.dropFirst(long.count) }
            // „reinzoomen“, „runterscrollen“
            if let v = ["zoomen", "zoome", "zoom", "scrollen", "scrolle", "scroll"].first(where: { x.count > $0.count && x.hasSuffix($0) }), directions[String(x.dropLast(v.count))] != nil { w += [String(x.dropLast(v.count)), v] } else { w.append(x) }
        }
        let zoom = w.contains { ["zoom", "zoome", "zoomen", "gezoomt"].contains($0) }, scroll = w.contains { ["scroll", "scrolle", "scrollen"].contains($0) }
        // „Zoom auf …“: Da kommt noch ein Ziel.
        if let l = w.last, ["auf", "zu", "in", "nach", "an", "bis", "zum", "zur"].contains(l), w.count > 1, !(zoom && l == "in" && w.count == 2) { return nil }
        guard zoom != scroll, w.count <= 12 else { return nil }
        if w.contains(where: ["nicht", "kein", "keine", "ohne", "wenn", "bis", "sobald", "stopp"].contains) { return nil }

        var way: Glide.Way?, side: [String] = [], much = 1.0, share: Double?, times: Double?, far = false, known = true
        var i = 0
        while i < w.count {
            let x = w[i], next = i + 1 < w.count ? w[i + 1] : ""
            if let n = Double(x) ?? numbers[x], next == "prozent" { share = n / 100; i += 2; continue }
            if let n = Double(x) ?? numbers[x], ["mal", "fach", "x"].contains(next) { times = n; i += 2; continue }
            if let n = Double(x) ?? numbers[x], ["seite", "seiten", "bildschirme", "fenster"].contains(next), scroll { times = n; i += 2; continue }
            if x.hasSuffix("fach") || x.hasSuffix("mal"), let n = numbers[String(x.dropLast(x.hasSuffix("fach") ? 4 : 3))] { times = n; i += 1; continue }
            if x == "doppelt" { times = 2; i += 1; continue }
            if let d = directions[x] {
                if zoom, ["up", "down", "left", "right"].contains(d) { side.append(d) }
                else if scroll, let g = Glide.Way(rawValue: d), !Glide(way: g).zooms { guard way == nil || way == g else { return nil }; way = g }
                else if zoom, let g = Glide.Way(rawValue: d) { guard way == nil || way == g else { return nil }; way = g }
                else { known = false }
            } else if let m = amounts[x] { much = x == "sehr" || x == "noch" ? much : m }
            else if ["ganz", "komplett", "maximal", "völlig"].contains(x) { far = true }
            else if !fillers.contains(x) { known = false }
            i += 1
        }
        guard known else { return nil }
        if scroll {
            // „Auf 50 Prozent“ und „ganz nach unten“ sind Ziele. Die gehen über andere Wege.
            guard share == nil else { return nil }
            let way: Glide.Way = way ?? (w.contains("weiter") ? lastScroll.withLock { $0 } ?? .down : .down)
            if far, way == .up || way == .down { return nil }
            lastScroll.withLock { $0 = way }
            return Glide(way: way, much: times.map { min($0, 12) * 0.9 } ?? (far ? 6 : much == 1 ? 0.8 : much < 1 ? 0.35 : 2.2))
        }
        // „Zoom auf 200 Prozent“ ist ein Ziel, „zoom 20 Prozent rein“ ein Schritt.
        if let share { guard !w.contains("auf"), share > 0.01, let way else { return nil }; return Glide(way: way, much: min(1 + share, 8), spot: spot(side)) }
        guard side.count <= 2 else { return nil }
        let factor = times.map { min(max($0, 1.1), 10) } ?? (far ? 6 : much == 1 ? 1.6 : much < 1 ? 1.25 : 2.8)
        return Glide(way: way ?? .bigger, much: factor, spot: spot(side))
    }

    private static let lastScroll = OSAllocatedUnfairLock<Glide.Way?>(initialState: nil)
    private static func spot(_ side: [String]) -> [Double]? {
        side.isEmpty ? nil : [side.contains("left") ? 0.25 : side.contains("right") ? 0.75 : 0.5, side.contains("up") ? 0.25 : side.contains("down") ? 0.75 : 0.5]
    }
    private static let twistedMoves = ["skroll": "scroll", "skrolle": "scrolle", "skrollen": "scrollen", "scrol": "scroll", "scrawl": "scroll", "suum": "zoom", "zuhm": "zoom", "zoomt": "zoom", "zooms": "zoom", "scrollt": "scroll"]
    private static let directions = ["runter": "down", "unten": "down", "abwärts": "down", "hoch": "up", "oben": "up", "aufwärts": "up", "links": "left", "rechts": "right",
        "rein": "bigger", "ran": "bigger", "näher": "bigger", "größer": "bigger", "nah": "bigger", "auseinander": "bigger", "raus": "smaller", "out": "smaller", "weg": "smaller", "kleiner": "smaller", "zusammen": "smaller"]
    private static let amounts = ["bisschen": 0.4, "etwas": 0.4, "stück": 0.4, "stückchen": 0.4, "leicht": 0.4, "wenig": 0.4, "minimal": 0.4, "kurz": 0.4, "tick": 0.4, "viel": 2.5, "weit": 2.5, "stark": 2.5, "richtig": 2.5, "ordentlich": 2.5, "sehr": 2.5]
    private static let numbers = ["ein": 1.0, "eine": 1, "zwei": 2, "drei": 3, "vier": 4, "fünf": 5, "sechs": 6, "acht": 8, "zehn": 10, "zwanzig": 20, "dreißig": 30, "fünfzig": 50, "hundert": 100, "zweihundert": 200]
    /// Wörter, die nichts ändern. Alles andere heißt: Hier geht es um etwas Bestimmtes.
    private static let fillers: Set<String> = ["zoom", "zoome", "zoomen", "gezoomt", "scroll", "scrolle", "scrollen", "bitte", "mal", "jetzt", "doch", "gleich", "noch", "auch", "einmal", "und", "dann", "nach", "ein", "eine", "einen", "so", "wieder", "weiter",
        "mehr", "schnell", "langsam", "da", "hier", "kannst", "könntest", "du", "mir", "ok", "okay", "also", "nun", "das", "die", "der", "den", "bild", "ansicht", "seite", "ins", "in", "im", "aus", "dem", "mach", "mache", "geh", "gehe", "mit", "zwei", "fingern", "touchpad", "auf", "ran", "an", "nochmal", "dabei", "darauf"]
}
