import Foundation
import Combine

// ============================================================================
// Admin: Schlüssel für Maxvok (ElevenLabs, Claude, ChatGPT) und weitere Einstellungen. Geschützt mit einem langen Code (AdminAccess).
// Schlüssel liegen nur in der Keychain dieses Geräts und werden nie angezeigt (nur „gespeichert“) und nie erfunden.
// Wo ein Admin-Schlüssel da ist, nutzt Maxvok ihn direkt statt des Max-Servers.
// ============================================================================

enum AdminKey: String, CaseIterable, Identifiable {
    case elevenlabs, anthropic, openai
    var id: String { rawValue }
    var title: String {
        switch self {
        case .elevenlabs: return "ElevenLabs (Stimme)"
        case .anthropic: return "Claude (Anthropic)"
        case .openai: return "ChatGPT (OpenAI)"
        }
    }
    var account: String { return "admin." + rawValue }
}

@MainActor
final class AdminSettings: ObservableObject {
    static let shared = AdminSettings()

    private enum K {
        static let unlocked = "bettervok.admin.unlocked"
        static let voice = "bettervok.admin.voice"
        static let claudeModel = "bettervok.admin.model.claude"
        static let gptModel = "bettervok.admin.model.gpt"
    }

    @Published private(set) var unlocked: Bool
    @Published private(set) var present: [AdminKey: Bool] = [:]
    @Published var voice: String { didSet { UserDefaults.standard.set(voice, forKey: K.voice) } }
    @Published var claudeModel: String { didSet { UserDefaults.standard.set(claudeModel, forKey: K.claudeModel) } }
    @Published var gptModel: String { didSet { UserDefaults.standard.set(gptModel, forKey: K.gptModel) } }

    private var failures = 0
    private var lockedUntil = Date.distantPast

    init() {
        let d = UserDefaults.standard
        unlocked = d.bool(forKey: K.unlocked)
        voice = d.string(forKey: K.voice) ?? ""
        claudeModel = d.string(forKey: K.claudeModel) ?? ""
        gptModel = d.string(forKey: K.gptModel) ?? ""
        refreshKeys()
    }

    func refreshKeys() {
        var p: [AdminKey: Bool] = [:]
        for k in AdminKey.allCases { p[k] = !(KeychainStore.read(account: k.account) ?? "").isEmpty }
        present = p
    }

    /// Code prüfen. Nach 5 falschen Versuchen 60 Sekunden Pause.
    func unlock(_ code: String) -> String? {
        if Date() < lockedUntil { return "Zu viele Versuche. Warte kurz." }
        if AdminAccess.verify(code) {
            failures = 0
            unlocked = true
            UserDefaults.standard.set(true, forKey: K.unlocked)
            return nil
        }
        failures += 1
        if failures >= 5 { failures = 0; lockedUntil = Date().addingTimeInterval(60) }
        return "Der Code stimmt nicht."
    }

    func lock() {
        unlocked = false
        UserDefaults.standard.set(false, forKey: K.unlocked)
    }

    func save(_ key: AdminKey, _ value: String) {
        let v = value.trimmingCharacters(in: .whitespacesAndNewlines)
        if v.isEmpty { _ = KeychainStore.remove(account: key.account) } else { _ = KeychainStore.save(v, account: key.account) }
        refreshKeys()
        MaxCloud.shared.objectWillChange.send()
    }

    func key(_ k: AdminKey) -> String? {
        let v = KeychainStore.read(account: k.account) ?? ""
        return v.isEmpty ? nil : v
    }

    var hasAnyKey: Bool { return present.values.contains(true) }

    /// Hat der Admin für dieses Max-Modell einen Schlüssel hinterlegt?
    func hasKey(for m: MaxModel) -> Bool { return key(m == .claude ? .anthropic : .openai) != nil }

    func model(for m: MaxModel) -> String? {
        let v = (m == .claude ? claudeModel : gptModel).trimmingCharacters(in: .whitespacesAndNewlines)
        return v.isEmpty ? nil : v
    }
}
