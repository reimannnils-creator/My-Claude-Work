import Foundation
import Combine

// ============================================================================
// Rangliste und Codes. Jedes Gerät ist ein Konto. Die App schickt nur: Gerätekennung, Name, Bildnummer und XP (gesamt, Monat, Woche).
// Es gibt keine Nachrichten und keinen Feed zwischen Geräten. Eine Rangliste für alle, kein Liga-System.
// ============================================================================

@MainActor
final class RankingService: ObservableObject {
    @Published private(set) var boards: [BoardScope: BoardData] = [:]
    @Published private(set) var loading = false
    @Published private(set) var error: String? = nil
    @Published private(set) var lastLoaded: Date? = nil

    private unowned let store: AppStore
    private var lastSync: Date = .distantPast

    init(store: AppStore) { self.store = store }

    var available: Bool { return BackendClient.isConfigured }

    /// Name auf der Rangliste: der Vorname, sonst „Spieler“.
    private var displayName: String {
        let n = store.profile.firstName.trimmingCharacters(in: .whitespacesAndNewlines)
        return n.isEmpty ? "Spieler" : String(n.prefix(20))
    }

    private var avatarIndex: Int { return CharacterKind.allCases.firstIndex(of: store.profile.companion) ?? 0 }

    private func payload(now: Date = Date()) -> [String: Any] {
        let days = store.dayXP
        return ["deviceId": store.deviceID, "name": displayName, "avatar": String(avatarIndex),
                "totalXp": store.xp,
                "monthXp": RankingRules.xp(.month, total: store.xp, days: days, now: now),
                "weekXp": RankingRules.xp(.week, total: store.xp, days: days, now: now),
                "monthKey": RankingRules.serverMonthKey(now: now), "weekKey": RankingRules.serverWeekKey(now: now)]
    }

    /// Eigene Zahlen senden (höchstens alle 60 Sekunden, außer erzwungen).
    func sync(force: Bool = false) async {
        guard available else { return }
        if !force && Date().timeIntervalSince(lastSync) < 60 { return }
        lastSync = Date()
        _ = try? await BackendClient.post("sync", payload())
    }

    /// Alle drei Ranglisten holen und die eigenen Rahmen merken.
    func refresh() async {
        guard available else { error = BackendError.notReady.errorDescription; return }
        loading = true
        error = nil
        await sync(force: true)
        var failed = false
        for scope in BoardScope.allCases {
            do {
                let o = try await BackendClient.post("board", ["deviceId": store.deviceID, "scope": scope.rawValue])
                if let b = RankingRules.parseBoard(o) {
                    boards[scope] = b
                    store.setFrame(b.me?.frame, for: scope)
                } else { failed = true }
            } catch {
                failed = true
                self.error = (error as? BackendError)?.errorDescription ?? BackendError.failed.errorDescription
            }
        }
        if failed && error == nil { error = BackendError.failed.errorDescription }
        if !failed { lastLoaded = Date() }
        loading = false
    }

    /// Code einlösen. Ergebnis: Belohnung oder deutscher Fehlertext.
    func redeem(_ code: String) async -> (reward: RedeemReward?, error: String?) {
        guard RedeemCode.isComplete(code) else { return (nil, "Ein Code hat 16 Zeichen.") }
        guard available else { return (nil, BackendError.notReady.errorDescription) }
        do {
            let o = try await BackendClient.post("redeem", ["deviceId": store.deviceID, "code": RedeemCode.clean(code)])
            if let r = RedeemReward.parse(o) {
                store.apply(r)
                return (r, nil)
            }
            return (nil, RedeemReward.errorText(o["error"] as? String))
        } catch {
            return (nil, (error as? BackendError)?.errorDescription ?? BackendError.failed.errorDescription)
        }
    }
}
