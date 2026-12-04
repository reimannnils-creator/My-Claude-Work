import SwiftUI
import Observation

enum AppTab: String, Hashable, CaseIterable {
    case chat, agent, apps, settings

    var title: String {
        switch self {
        case .chat: return "Chat"
        case .agent: return "Agent"
        case .apps: return "Apps"
        case .settings: return "Einstellungen"
        }
    }

    /// Umriss-Symbole der Tab-Leiste.
    var symbol: String {
        switch self {
        case .chat: return "bubble.left"
        case .agent: return "wand.and.sparkles"
        case .apps: return "square.grid.2x2"
        case .settings: return "gearshape"
        }
    }
}

/// Zentraler Zustand: Anmeldung, Profil, Plan, Design, Navigation.
@MainActor
@Observable
final class AppModel {
    // Anmeldung
    var token: String? = Keychain.get("token")
    var me: MeResponse?
    var loadingMe = false
    var lastError: String?

    // Einführung gesehen (lokal gespeichert)
    var onboardingDone: Bool = UserDefaults.standard.bool(forKey: "onboardingDone") { didSet { UserDefaults.standard.set(onboardingDone, forKey: "onboardingDone") } }

    // Navigation
    var tab: AppTab = .chat
    var showPaywall = false
    var showHistory = false
    var openChatId: String?
    /// Offener Chat (geteilt zwischen iPad-Seitenleiste und Chat-Seite); nil = neuer Chat.
    var chatId: String?
    /// Wechselt bei „Neuer Chat“, damit ein frischer Chat entsteht.
    var chatKey = UUID()
    /// iPad: Seitenleiste ein- oder ausgeblendet.
    var sidebarVisible = true
    /// iPad: Vollbild-Sprachmodus offen.
    var showVoice = false
    var pendingPrompt: String?
    var pendingMode: String?
    /// App im Apps-Tab, die geöffnet werden soll (z. B. „widgetgen“).
    var openAppId: String?
    var openAgentId: String?
    var inviteCode: String?

    // Laufende Dinge für die Leiste über den Tabs
    var activeAgents: [AgentTask] = []
    var unreadNotifications = 0

    // Demo-Modus für Bildschirmfotos (Startargument -SMDemo <bildschirm>)
    let demo: String?

    init() {
        let args = ProcessInfo.processInfo.arguments
        if let i = args.firstIndex(of: "-SMDemo"), i + 1 < args.count { demo = args[i + 1] } else { demo = nil }
        if demo != nil {
            token = "demo"
            me = DemoData.me
            onboardingDone = demo != "onboarding"
            if demo == "login" { token = nil }
            applyDemoNavigation()
        }
        API.shared.token = token
        API.shared.onUnauthorized = { [weak self] in self?.signOut() }
    }

    var isDemo: Bool { demo != nil }
    var user: UserProfile? { me?.user }
    var account: AccountInfo? { me?.account }
    /// Modellstufen (vom Backend, sonst Standardliste).
    var tiers: [ModelTier] { me?.tiers ?? ModelTier.fallback }
    var defaultTier: String { me?.default_tier ?? "standard" }
    func tier(_ id: String?) -> ModelTier { tiers.first { $0.id == (id ?? defaultTier) } ?? tiers.first { $0.id == defaultTier } ?? ModelTier.fallback[2] }
    /// Einheiten heute und diese Woche.
    var unitsDay: UsageItem? { me?.usage?["units_day"] }
    var unitsWeek: UsageItem? { me?.usage?["units_week"] }
    var isAdmin: Bool { account?.is_admin == true || user?.isAdmin == true }
    var kidsMode: Bool { user?.kids_mode == true }
    var hasConsent: Bool { user?.ai_consent_at != nil }
    var planLabel: String { account?.plan_label ?? "Free" }
    var isSignedIn: Bool { token != nil }

    /// Neuen, leeren Chat öffnen.
    func newChat() {
        chatId = nil
        chatKey = UUID()
        tab = .chat
    }

    /// Bestimmten Chat öffnen.
    func open(chat id: String) {
        chatId = id
        tab = .chat
    }

    // MARK: Anmeldung

    func signIn(token: String) async {
        self.token = token
        Keychain.set(token, for: "token")
        API.shared.token = token
        await refreshMe()
    }

    func signOut() {
        token = nil
        me = nil
        Keychain.set(nil, for: "token")
        API.shared.token = nil
        activeAgents = []
    }

    func refreshMe() async {
        guard !isDemo, token != nil else { return }
        loadingMe = true
        defer { loadingMe = false }
        do {
            let r: MeResponse = try await API.shared.get("me")
            me = r
            unreadNotifications = r.unread_notifications ?? 0
            lastError = nil
        } catch {
            lastError = error.localizedDescription
        }
    }

    /// Profil-Einstellungen speichern (lokal sofort, im Backend im Hintergrund).
    func updateProfile(_ patch: [String: Any]) {
        if var u = me?.user {
            if let v = patch["kids_mode"] as? Bool { u.kids_mode = v }
            if let v = patch["memory_enabled"] as? Bool { u.memory_enabled = v }
            if let v = patch["voice"] as? String { u.voice = v }
            if let v = patch["display_name"] as? String { u.display_name = v }
            me?.user = u
        }
        guard !isDemo else { return }
        Task { _ = try? await API.shared.call("me/update", patch) }
    }

    func giveConsent() async throws {
        if isDemo { me?.user.ai_consent_at = ISO.string(); return }
        let r = try await API.shared.call("me/consent", ["accepted": true])
        me?.user.ai_consent_at = r["ai_consent_at"].string ?? ISO.string()
    }

    // MARK: Agenten im Hintergrund beobachten

    func refreshActiveAgents() async {
        if isDemo {
            activeAgents = DemoData.tasks.filter { $0.state.isActive }
            AgentWatcher.saveWidgets(DemoData.tasks)
            return
        }
        guard token != nil else { return }
        if let items: [AgentTask] = try? await API.shared.get("agent/list", key: "items") {
            activeAgents = items.filter { $0.state.isActive }
            AgentWatcher.process(items, appActive: true)
        }
    }

    // MARK: Deep Links

    func handle(url: URL) {
        guard url.scheme == "strawmind" else { return }
        let parts = url.pathComponents.filter { $0 != "/" }
        switch url.host {
        case "chat":
            tab = .chat
            let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
            if let q = items.first(where: { $0.name == "q" })?.value { pendingPrompt = q }
            if let m = items.first(where: { $0.name == "mode" })?.value { pendingMode = m }
            if let id = parts.first { openChatId = id }
        case "apps":
            tab = .apps
            openAppId = parts.first
        case "settings":
            tab = .settings
        case "voice":
            tab = .chat
            showVoice = true
        case "agent":
            tab = .agent
            openAgentId = parts.first ?? "new"
        case "invite":
            inviteCode = parts.first
            tab = .settings
        default:
            break
        }
    }

    private func applyDemoNavigation() {
        switch demo {
        case "agent", "agentdetail", "agentnew", "agentmodels": tab = .agent
        case "apps", "studio": tab = .apps
        case "widgetgen", "widgetdetail":
            tab = .apps
            openAppId = "widgetgen"
        case "settings": tab = .settings
        case let d? where d.hasPrefix("app-"):
            tab = .apps
            openAppId = String(d.dropFirst(4))
        default: tab = .chat
        }
        if demo == "agentdetail" { openAgentId = DemoData.tasks.first?.id }
        if demo == "chatimage" { pendingMode = "image" }
        switch demo {
        case "chat": chatId = "c2"
        case "chat2": chatId = "c1"
        case "chatwidget": chatId = "c3"
        case "adchat": chatId = "ad"
        case "chatmusic": chatId = "cm"
        default: break
        }
    }
}
