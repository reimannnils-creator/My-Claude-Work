import AppKit
import Security
import os

/// Kennzeichen an jedem Ereignis, das Dive selbst erzeugt. So erkennt der
/// Touchpad-Wächter, ob eine Bewegung von dir kommt oder von der App.
let ownEventMark: Int64 = 0x5749_5242

enum Phase: Equatable { case closed, listening, thinking, acting, paused }

/// Sofort-Stopp. Wird aus dem Touchpad-Thread gesetzt und vor jedem einzelnen
/// Maus- oder Tastaturereignis geprüft.
final class Halt: @unchecked Sendable {
    private let flag = OSAllocatedUnfairLock(initialState: false)
    var isSet: Bool { flag.withLock { $0 } }
    func set() { flag.withLock { $0 = true } }
    func clear() { flag.withLock { $0 = false } }
    func check() throws { if isSet || Task.isCancelled { throw HandError.halted } }
}

enum HandError: LocalizedError {
    case halted
    case failed(String)
    var errorDescription: String? {
        switch self {
        case .halted: return "Angehalten"
        case .failed(let why): return why
        }
    }
}

func log(_ text: String) {
    Logger(subsystem: "com.nilsreimann.wirbel", category: "app").info("\(text, privacy: .private)")
    if CommandLine.arguments.contains("--selftest") { print(text) }
}

// MARK: - Einstellungen

enum Model: String, CaseIterable, Identifiable {
    case haiku = "claude-haiku-5-5"
    case sonnet = "claude-sonnet-5-6"
    case opus = "claude-opus-5-6"
    var id: String { rawValue }
    var label: String {
        switch self {
        case .haiku: return "Automatisch: Haiku 5.5, Schweres mit Sonnet 5.6"
        case .sonnet: return "Genauer (Sonnet 5.6)"
        case .opus: return "Am klügsten (Opus 5.6)"
        }
    }
    var effort: String { self == .opus ? "medium" : "low" }
    /// Haiku kennt keinen Ersatz bei Ablehnung, die beiden anderen schon.
    var hasFallback: Bool { self != .haiku }
}

enum ResumeBy: String, CaseIterable, Identifiable {
    case ring, anyClick
    var id: String { rawValue }
    var label: String { self == .ring ? "Klick auf den Kreis" : "Beliebiger Klick" }
}

enum Prefs {
    private static let d = UserDefaults.standard
    static var model: Model {
        get { Model(rawValue: d.string(forKey: "model") ?? "") ?? .haiku }
        set { d.set(newValue.rawValue, forKey: "model") }
    }
    static var resumeBy: ResumeBy {
        get { ResumeBy(rawValue: d.string(forKey: "resumeBy") ?? "") ?? .ring }
        set { d.set(newValue.rawValue, forKey: "resumeBy") }
    }
    /// Antworten auch vorlesen.
    static var speaks: Bool { get { d.bool(forKey: "speaks") } set { d.set(newValue, forKey: "speaks") } }
    private static var today: String { Date().formatted(.iso8601.year().month().day()) }
    /// Was Claude heute ungefähr gekostet hat, in Cent.
    static var centsToday: Double { d.string(forKey: "costDay") == today ? d.double(forKey: "costCents") : 0 }
    static func spend(_ cents: Double) {
        let sum = centsToday + cents
        d.set(today, forKey: "costDay"); d.set(sum, forKey: "costCents")
    }
    static var home: CGPoint? {
        get {
            guard d.object(forKey: "homeX") != nil else { return nil }
            return CGPoint(x: d.double(forKey: "homeX"), y: d.double(forKey: "homeY"))
        }
        set {
            guard let p = newValue else { return }
            d.set(p.x, forKey: "homeX"); d.set(p.y, forKey: "homeY")
        }
    }
}

/// Der API-Schlüssel liegt nur im macOS-Schlüsselbund, nie in einer Datei.
enum KeyStore {
    private static let query: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "com.nilsreimann.wirbel",
        kSecAttrAccount as String: "anthropic-api-key",
    ]
    private static let cache = OSAllocatedUnfairLock<String?>(initialState: nil)
    private static let asking = OSAllocatedUnfairLock(initialState: false)
    static let untouched = CommandLine.arguments.contains("--selftest") || CommandLine.arguments.contains("--ohne-schluessel")

    /// Nach einem Update fragt macOS einmal, ob die App den Schlüssel lesen darf. So lange soll sie nicht stehen bleiben.
    static var isAsking: Bool { asking.withLock { $0 } }
    static func first() async -> String? {
        asking.withLock { $0 = true }
        defer { asking.withLock { $0 = false } }
        return await Task.detached { load() }.value
    }

    static func load() -> String? {
        if untouched { return nil } // Tests fassen den Schlüsselbund nie an
        if let k = cache.withLock({ $0 }) { return k }
        var q = query
        q[kSecReturnData as String] = true
        var out: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess,
              let data = out as? Data, let key = String(data: data, encoding: .utf8), !key.isEmpty
        else { return nil }
        cache.withLock { $0 = key }
        return key
    }

    static func save(_ key: String) -> Bool {
        let data = Data(key.utf8)
        var status = SecItemUpdate(query as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        if status == errSecItemNotFound {
            var q = query
            q[kSecValueData as String] = data
            q[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
            status = SecItemAdd(q as CFDictionary, nil)
        }
        if status == errSecSuccess { cache.withLock { $0 = key } }
        return status == errSecSuccess
    }

    static func delete() {
        SecItemDelete(query as CFDictionary)
        cache.withLock { $0 = nil }
    }
}

/// Bildschirm-Koordinaten: Quartz zählt von oben links, AppKit von unten links.
func flip(_ p: CGPoint) -> CGPoint {
    CGPoint(x: p.x, y: CGDisplayBounds(CGMainDisplayID()).height - p.y)
}
