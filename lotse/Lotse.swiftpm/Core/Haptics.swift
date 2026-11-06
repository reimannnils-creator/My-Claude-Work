// Haptics.swift – zurückhaltendes haptisches Feedback (abschaltbar).

import Foundation
#if canImport(UIKit)
import UIKit
#endif

@MainActor
enum Haptics {
    static func tap(_ store: AppStore) {
        guard store.settings.haptics else { return }
        #if canImport(UIKit)
        UIImpactFeedbackGenerator(style: .light).impactOccurred(intensity: 0.7)
        #endif
    }
    static func soft(_ store: AppStore) {
        guard store.settings.haptics else { return }
        #if canImport(UIKit)
        UIImpactFeedbackGenerator(style: .soft).impactOccurred(intensity: 0.6)
        #endif
    }
    static func select(_ store: AppStore) {
        guard store.settings.haptics else { return }
        #if canImport(UIKit)
        UISelectionFeedbackGenerator().selectionChanged()
        #endif
    }
    static func done(_ store: AppStore) {
        guard store.settings.haptics else { return }
        #if canImport(UIKit)
        UIImpactFeedbackGenerator(style: .rigid).impactOccurred(intensity: 0.45)
        #endif
    }
    static func success(_ store: AppStore) {
        guard store.settings.haptics else { return }
        #if canImport(UIKit)
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        #endif
    }
    static func error(_ store: AppStore) {
        guard store.settings.haptics else { return }
        #if canImport(UIKit)
        UINotificationFeedbackGenerator().notificationOccurred(.error)
        #endif
    }
}

enum Fmt {
    /// Größen immer deutsch formatiert („1,11 GB“), unabhängig von der Gerätesprache.
    static func bytes(_ n: Int) -> String { bytes(Int64(n)) }
    static func bytes(_ n: Int64) -> String {
        let v = Double(max(n, 0))
        let (value, unit, digits): (Double, String, Int) = {
            if v >= 1_000_000_000 { return (v / 1_000_000_000, "GB", v >= 100_000_000_000 ? 0 : (v >= 10_000_000_000 ? 1 : 2)) }
            if v >= 1_000_000 { return (v / 1_000_000, "MB", 0) }
            if v >= 1_000 { return (v / 1_000, "KB", 0) }
            return (v, "Byte", 0)
        }()
        let f = NumberFormatter()
        f.locale = Locale(identifier: "de_DE")
        f.numberStyle = .decimal
        f.minimumFractionDigits = 0
        f.maximumFractionDigits = digits
        return "\(f.string(from: NSNumber(value: value)) ?? String(value)) \(unit)"
    }

    static func relativeDay(_ d: Date) -> String {
        let cal = Calendar.current
        if cal.isDateInToday(d) { return "Heute" }
        if cal.isDateInYesterday(d) { return "Gestern" }
        let days = cal.dateComponents([.day], from: cal.startOfDay(for: d), to: cal.startOfDay(for: Date())).day ?? 0
        if days < 7 { return "Letzte 7 Tage" }
        if days < 30 { return "Letzte 30 Tage" }
        let f = DateFormatter()
        f.locale = Locale(identifier: "de_DE")
        f.dateFormat = "MMMM yyyy"
        return f.string(from: d)
    }

    static func time(_ d: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "de_DE")
        f.dateFormat = Calendar.current.isDateInToday(d) ? "HH:mm" : "d. MMM, HH:mm"
        return f.string(from: d)
    }

    static func params(_ n: Int) -> String {
        if n >= 1_000_000_000 { return String(format: "%.1f Mrd.", Double(n) / 1e9).replacingOccurrences(of: ".", with: ",") }
        return String(format: "%.0f Mio.", Double(n) / 1e6)
    }

    static func speed(_ bps: Double) -> String {
        bps <= 0 ? "" : bytes(Int64(bps)) + "/s"
    }

    static func duration(_ seconds: Double) -> String {
        if seconds < 60 { return "\(Int(seconds.rounded())) s" }
        let m = Int(seconds) / 60
        if m < 60 { return "\(m) min" }
        return "\(m / 60) h \(m % 60) min"
    }
}
