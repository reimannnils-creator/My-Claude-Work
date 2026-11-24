import Foundation
import Security

/// Dünner Keychain-Wrapper für die BYOK-API-Schlüssel.
/// Service "com.nilsreimann.bettervok.byok", Account = `BYOKProvider.rawValue`.
/// Die Schlüssel bleiben auf dem Gerät (ThisDeviceOnly) und werden nirgends sonst gespeichert.
enum KeychainStore {
    static let service = "com.nilsreimann.bettervok.byok"

    private static func baseQuery(account: String) -> [String: Any] {
        return [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account
        ]
    }

    /// Speichert den Wert (überschreibt einen vorhandenen). Gibt true bei Erfolg zurück.
    @discardableResult
    static func save(_ value: String, account: String) -> Bool {
        guard let data = value.data(using: .utf8) else { return false }
        SecItemDelete(baseQuery(account: account) as CFDictionary)
        var attributes = baseQuery(account: account)
        attributes[kSecValueData as String] = data
        attributes[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        let status = SecItemAdd(attributes as CFDictionary, nil)
        return status == errSecSuccess
    }

    /// Liest den Wert, nil wenn keiner gespeichert ist.
    static func read(account: String) -> String? {
        var query = baseQuery(account: account)
        query[kSecReturnData as String] = kCFBooleanTrue
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        guard status == errSecSuccess, let data = item as? Data else { return nil }
        let text = String(data: data, encoding: .utf8)
        if let text = text, text.isEmpty { return nil }
        return text
    }

    /// Löscht den Eintrag (kein Fehler, wenn keiner existiert).
    @discardableResult
    static func remove(account: String) -> Bool {
        let status = SecItemDelete(baseQuery(account: account) as CFDictionary)
        return status == errSecSuccess || status == errSecItemNotFound
    }
}
