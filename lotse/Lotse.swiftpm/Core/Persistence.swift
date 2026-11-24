// Persistence.swift – Dateipfade, JSON-Speicherung (abwärtskompatibel) und Schlüsselbund.

import Foundation
import Security

enum AppPaths {
    static let base: URL = {
        let fm = FileManager.default
        let root = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
            .appendingPathComponent("Lotse", isDirectory: true)
        try? fm.createDirectory(at: root, withIntermediateDirectories: true)
        return root
    }()

    static func dir(_ name: String) -> URL {
        let u = base.appendingPathComponent(name, isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u
    }

    static var conversations: URL { dir("Chats") }
    static var attachments: URL { dir("Anhaenge") }
    static var images: URL { dir("Bilder") }
    static var files: URL { dir("Dateien") }
    static var imageModels: URL {
        let u = dir("Bildmodelle")
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        var copy = u
        try? copy.setResourceValues(values)
        return u
    }
    static var models: URL {
        let u = dir("Modelle")
        // Modelle nicht ins iCloud-Backup aufnehmen (mehrere GB)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        var copy = u
        try? copy.setResourceValues(values)
        return u
    }
    static var state: URL { dir("Daten") }
}

enum JSONStore {
    static let encoder: JSONEncoder = {
        let e = JSONEncoder()
        e.dateEncodingStrategy = .iso8601
        e.outputFormatting = [.sortedKeys]
        return e
    }()
    static let decoder: JSONDecoder = {
        let d = JSONDecoder()
        d.dateDecodingStrategy = .iso8601
        return d
    }()

    static func save<T: Encodable>(_ value: T, to url: URL) {
        do {
            let data = try encoder.encode(value)
            try data.write(to: url, options: [.atomic])
        } catch {
            AppLog.shared.add("Speichern fehlgeschlagen (\(url.lastPathComponent)): \(error.localizedDescription)")
        }
    }

    static func load<T: Decodable>(_ type: T.Type, from url: URL) -> T? {
        guard let data = try? Data(contentsOf: url) else { return nil }
        do { return try decoder.decode(T.self, from: data) } catch {
            AppLog.shared.add("Laden fehlgeschlagen (\(url.lastPathComponent)): \(error.localizedDescription)")
            return nil
        }
    }

    /// Lädt mit Standardwerten für fehlende Felder (tiefes Zusammenführen),
    /// damit ältere Speicherstände nach Updates weiter funktionieren.
    static func loadLenient<T: Codable>(_ type: T.Type, from url: URL, defaults: T) -> T {
        guard let data = try? Data(contentsOf: url) else { return defaults }
        if let v = try? decoder.decode(T.self, from: data) { return v }
        guard let stored = try? JSONSerialization.jsonObject(with: data),
              let defData = try? encoder.encode(defaults),
              let def = try? JSONSerialization.jsonObject(with: defData) else { return defaults }
        let merged = merge(def, stored)
        guard let mData = try? JSONSerialization.data(withJSONObject: merged),
              let v = try? decoder.decode(T.self, from: mData) else { return defaults }
        return v
    }

    private static func merge(_ a: Any, _ b: Any) -> Any {
        if let da = a as? [String: Any], let db = b as? [String: Any] {
            var out = da
            for (k, v) in db { out[k] = da[k].map { merge($0, v) } ?? v }
            return out
        }
        return b
    }
}

/// Einfache Schlüsselbund-Hülle für API-Schlüssel.
enum Keychain {
    private static let service = "com.nilsreimann.lotse"

    static func set(_ value: String, for account: String) {
        let data = Data(value.utf8)
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                    kSecAttrService as String: service,
                                    kSecAttrAccount as String: account]
        SecItemDelete(query as CFDictionary)
        if value.isEmpty { return }
        var add = query
        add[kSecValueData as String] = data
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        let status = SecItemAdd(add as CFDictionary, nil)
        if status != errSecSuccess {
            AppLog.shared.add("Schlüsselbund-Fehler \(status)")
        }
    }

    static func get(_ account: String) -> String? {
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                    kSecAttrService as String: service,
                                    kSecAttrAccount as String: account,
                                    kSecReturnData as String: true,
                                    kSecMatchLimit as String: kSecMatchLimitOne]
        var out: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &out) == errSecSuccess, let d = out as? Data else { return nil }
        return String(data: d, encoding: .utf8)
    }

    static func delete(_ account: String) { set("", for: account) }
}

/// Kleines Protokoll für die Diagnose-Ansicht.
final class AppLog: @unchecked Sendable {
    static let shared = AppLog()
    private let lock = NSLock()
    private var lines: [String] = []

    func add(_ s: String) {
        let f = DateFormatter()
        f.dateFormat = "HH:mm:ss"
        let line = "\(f.string(from: Date()))  \(s)"
        lock.withLock {
            lines.append(line)
            if lines.count > 400 { lines.removeFirst(lines.count - 400) }
        }
    }

    var all: [String] { lock.withLock { lines } }
    func clear() { lock.withLock { lines.removeAll() } }
}
