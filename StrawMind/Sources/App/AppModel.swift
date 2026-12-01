import SwiftUI
import Observation

enum AppTab: String, Hashable, CaseIterable {
    case chat, agent, studio, apps, search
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

    // Darstellung (lokal gespeichert, mit dem Profil abgeglichen)
    var design: DesignStyle = DesignStyle(rawValue: UserDefaults.standard.string(forKey: "design") ?? "") ?? .classic { didSet { UserDefaults.standard.set(design.rawValue, forKey: "design") } }
    var theme: ThemeKey = ThemeKey(rawValue: UserDefaults.standard.string(forKey: "theme") ?? "") ?? .strawmind { didSet { UserDefaults.standard.set(theme.rawValue, forKey: "theme") } }
    var appearance: Appearance = Appearance(rawValue: UserDefaults.standard.string(forKey: "appearance") ?? "") ?? .system { didSet { UserDefaults.standard.set(appearance.rawValue, forKey: "appearance") } }
    var onboardingDone: Bool = UserDefaults.standard.bool(forKey: "onboardingDone") { didSet { UserDefaults.standard.set(onboardingDone, forKey: "onboardingDone") } }

    // Navigation
    var tab: AppTab = .chat
    var showSettings = false
    var showPaywall = false
    var showHistory = false
    var openChatId: String?
    var pendingPrompt: String?
    var openAgentId: String?
    var inviteCode: String?

    // Laufende Dinge für die Leiste über den Tabs
    var activeAgents: [AgentTask] = []
    var unreadNotifications = 0

    // Demo-Modus für Bildschirmfotos (Startargument -SMDemo <bildschirm>)
    let demo: String?
    let demoDesign: DesignStyle?

    init() {
        let args = ProcessInfo.processInfo.arguments
        if let i = args.firstIndex(of: "-SMDemo"), i + 1 < args.count { demo = args[i + 1] } else { demo = nil }
        if let i = args.firstIndex(of: "-SMDesign"), i + 1 < args.count { demoDesign = DesignStyle(rawValue: args[i + 1]) } else { demoDesign = nil }
        if let i = args.firstIndex(of: "-SMTheme"), i + 1 < args.count, let t = ThemeKey(rawValue: args[i + 1]) { theme = t }
        if let d = demoDesign { design = d }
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
    var isAdmin: Bool { account?.is_admin == true || user?.isAdmin == true }
    var kidsMode: Bool { user?.kids_mode == true }
    var hasConsent: Bool { user?.ai_consent_at != nil }
    var planLabel: String { account?.plan_label ?? "Free" }
    var isSignedIn: Bool { token != nil }

    func kit(for scheme: ColorScheme) -> StyleKit {
        StyleKit(design: design, theme: theme, scheme: design == .aurora ? .dark : scheme)
    }

    var preferredScheme: ColorScheme? {
        if design == .aurora { return .dark }
        return appearance.scheme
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
            if let d = r.user.design_style, let style = DesignStyle(rawValue: d), demoDesign == nil { design = style }
            if let t = r.user.theme, let th = ThemeKey(rawValue: t) { theme = th }
            if let a = r.user.appearance, let ap = Appearance(rawValue: a) { appearance = ap }
            lastError = nil
        } catch {
            lastError = error.localizedDescription
        }
    }

    /// Profil-Einstellungen speichern (lokal sofort, im Backend im Hintergrund).
    func updateProfile(_ patch: [String: Any]) {
        if var u = me?.user {
            if let v = patch["design_style"] as? String { u.design_style = v }
            if let v = patch["theme"] as? String { u.theme = v }
            if let v = patch["appearance"] as? String { u.appearance = v }
            if let v = patch["kids_mode"] as? Bool { u.kids_mode = v }
            if let v = patch["memory_enabled"] as? Bool { u.memory_enabled = v }
            if let v = patch["voice"] as? String { u.voice = v }
            if let v = patch["display_name"] as? String { u.display_name = v }
            me?.user = u
        }
        guard !isDemo else { return }
        Task { _ = try? await API.shared.call("me/update", patch) }
    }

    func setDesign(_ d: DesignStyle) {
        withAnimation(.smooth) { design = d }
        updateProfile(["design_style": d.rawValue])
    }

    func setTheme(_ t: ThemeKey) {
        withAnimation(.smooth) { theme = t }
        updateProfile(["theme": t.rawValue])
    }

    func setAppearance(_ a: Appearance) {
        appearance = a
        updateProfile(["appearance": a.rawValue])
    }

    func giveConsent() async throws {
        if isDemo { me?.user.ai_consent_at = ISO.string(); return }
        let r = try await API.shared.call("me/consent", ["accepted": true])
        me?.user.ai_consent_at = r["ai_consent_at"].string ?? ISO.string()
    }

    // MARK: Agenten im Hintergrund beobachten

    func refreshActiveAgents() async {
        if isDemo { activeAgents = DemoData.tasks.filter { $0.state.isActive }; return }
        guard token != nil else { return }
        if let items: [AgentTask] = try? await API.shared.get("agent/list", key: "items") {
            activeAgents = items.filter { $0.state.isActive }
        }
    }

    // MARK: Deep Links

    func handle(url: URL) {
        guard url.scheme == "strawmind" else { return }
        let parts = url.pathComponents.filter { $0 != "/" }
        switch url.host {
        case "chat":
            tab = .chat
            if let q = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "q" })?.value { pendingPrompt = q }
            if let id = parts.first { openChatId = id }
        case "agent":
            tab = .agent
            openAgentId = parts.first
        case "invite":
            inviteCode = parts.first
            showSettings = true
        default:
            break
        }
    }

    private func applyDemoNavigation() {
        switch demo {
        case "agent", "agentdetail", "agentnew": tab = .agent
        case "studio": tab = .studio
        case "apps": tab = .apps
        case "search": tab = .search
        case "settings", "designs": tab = .chat; showSettings = true
        default: tab = .chat
        }
        if demo == "agentdetail" { openAgentId = DemoData.tasks.first?.id }
    }
}
