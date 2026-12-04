import SwiftUI
import UserNotifications
import BackgroundTasks
import WidgetKit

/// Öffnet Links aus Mitteilungen, sobald die App bereit ist.
@MainActor
final class NotificationRouter {
    static let shared = NotificationRouter()
    var handler: ((URL) -> Void)? { didSet { if let url = pending, let handler { pending = nil; handler(url) } } }
    private var pending: URL?

    func open(_ url: URL) {
        if let handler { handler(url) } else { pending = url }
    }
}

/// App-Delegate: nur für Mitteilungen (Tippen öffnet den Agenten, Banner auch bei offener App).
final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        QuickActions.install()
        return true
    }

    /// Schnellaktionen (App-Symbol gedrückt halten) beim Kaltstart und im laufenden Betrieb.
    func application(_ application: UIApplication, configurationForConnecting connectingSceneSession: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        if let item = options.shortcutItem { QuickActions.handle(item) }
        let config = UISceneConfiguration(name: nil, sessionRole: connectingSceneSession.role)
        config.delegateClass = QuickActionSceneDelegate.self
        return config
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        [.banner, .list, .sound]
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        guard let link = response.notification.request.content.userInfo["link"] as? String, let url = URL(string: link) else { return }
        await MainActor.run { NotificationRouter.shared.open(url) }
    }
}

/// Beobachtet die Agenten: meldet per Mitteilung, wenn einer fertig ist, eine Frage hat oder stoppt,
/// und legt den Stand für die Widgets ab. Läuft beim Öffnen der App, alle 20 Sekunden in der App
/// und – soweit iOS es erlaubt – als Hintergrund-Aktualisierung.
@MainActor
enum AgentWatcher {
    static let refreshId = "com.nilsreimann.strawmind.agents"
    static let keyDone = "notify.agentDone"
    static let keyQuestion = "notify.agentQuestion"
    private static let keyStates = "agent.knownStates"

    /// Aufgabe, die gerade offen auf dem Bildschirm ist (dafür keine Mitteilung).
    static var visibleTaskId: String?

    static var notifyDone: Bool { UserDefaults.standard.object(forKey: keyDone) as? Bool ?? true }
    static var notifyQuestion: Bool { UserDefaults.standard.object(forKey: keyQuestion) as? Bool ?? true }

    /// Neue Liste aller Aufgaben verarbeiten.
    static func process(_ tasks: [AgentTask], appActive: Bool) {
        let known = UserDefaults.standard.dictionary(forKey: keyStates) as? [String: String] ?? [:]
        var next: [String: String] = [:]
        for t in tasks.prefix(60) {
            let new = t.state
            next[t.id] = new.rawValue
            guard let oldRaw = known[t.id], oldRaw != new.rawValue else { continue }
            if appActive && visibleTaskId == t.id { continue }
            let link = "strawmind://agent/\(t.id)"
            switch new {
            case .done where notifyDone:
                post(id: "agent-\(t.id)-done", title: "Fertig: \(t.displayTitle)", body: firstLine(t.result) ?? "Die Aufgabe ist abgeschlossen.", link: link)
            case .waiting where notifyQuestion:
                post(id: "agent-\(t.id)-q", title: "Der Agent hat eine Frage", body: t.pending_question?.question ?? t.displayTitle, link: link)
            case .failed where notifyDone:
                post(id: "agent-\(t.id)-fail", title: "Agent gestoppt: \(t.displayTitle)", body: t.last_error ?? "Es gab wiederholt Fehler.", link: link)
            case .paused where notifyDone && oldRaw != AgentState.paused.rawValue:
                post(id: "agent-\(t.id)-pause", title: "Agent pausiert: \(t.displayTitle)", body: t.last_error ?? "Tippe, um fortzufahren.", link: link)
            default:
                break
            }
        }
        UserDefaults.standard.set(next, forKey: keyStates)
        saveWidgets(tasks)
        AgentLiveActivity.sync(tasks)
        if tasks.contains(where: { $0.state.isActive }) { scheduleRefresh() }
    }

    private static func firstLine(_ s: String?) -> String? {
        guard let s, !s.isEmpty else { return nil }
        let line = s.split(separator: "\n").first.map(String.init) ?? s
        return String(line.replacingOccurrences(of: "*", with: "").replacingOccurrences(of: "#", with: "").prefix(180))
    }

    // MARK: Mitteilungen

    static func authorization() async -> UNAuthorizationStatus {
        await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
    }

    /// Fragt einmal nach der Erlaubnis (z. B. beim ersten Agenten-Start).
    @discardableResult
    static func requestIfNeeded() async -> Bool {
        if ProcessInfo.processInfo.arguments.contains("-SMDemo") { return false }
        switch await authorization() {
        case .authorized, .provisional, .ephemeral: return true
        case .denied: return false
        default: return await Notifier.requestPermission()
        }
    }

    static func post(id: String, title: String, body: String, link: String) {
        if ProcessInfo.processInfo.arguments.contains("-SMDemo") { return }
        Task {
            let status = await authorization()
            guard status == .authorized || status == .provisional || status == .ephemeral else { return }
            let content = UNMutableNotificationContent()
            content.title = title
            content.body = body
            content.sound = .default
            content.userInfo = ["link": link]
            content.threadIdentifier = "agents"
            try? await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id, content: content, trigger: nil))
        }
    }

    // MARK: Hintergrund

    static func scheduleRefresh() {
        let r = BGAppRefreshTaskRequest(identifier: refreshId)
        r.earliestBeginDate = Date().addingTimeInterval(15 * 60)
        try? BGTaskScheduler.shared.submit(r)
    }

    /// Hintergrund-Aktualisierung: Liste laden, melden, Widgets aktualisieren.
    static func backgroundCheck() async {
        guard let token = Keychain.get("token") else { return }
        if API.shared.token == nil { API.shared.token = token }
        guard let items: [AgentTask] = try? await API.shared.get("agent/list", key: "items") else { return }
        process(items, appActive: false)
    }

    // MARK: Widgets

    static func saveWidgets(_ tasks: [AgentTask]) {
        let relevant = tasks.filter { $0.state.isActive || isRecent($0) }.prefix(6)
        let agents = relevant.map { t in
            WidgetAgent(
                id: t.id,
                title: t.displayTitle,
                state: t.state.rawValue,
                stateLabel: t.state.label,
                symbol: t.state.symbol.replacingOccurrences(of: ".fill", with: ""),
                progress: t.progressFraction,
                detail: t.state == .waiting ? (t.pending_question?.question ?? "") : (t.todos?.first(where: \.isActive)?.text ?? "")
            )
        }
        let snapshot = WidgetSnapshot(updated: .now, agents: Array(agents))
        guard snapshot.agents != WidgetStore.load().agents else { return }
        WidgetStore.save(snapshot)
        WidgetCenter.shared.reloadAllTimelines()
    }

    private static func isRecent(_ t: AgentTask) -> Bool {
        guard let d = ISO.date(t.finished_at ?? t.updated_date) else { return false }
        return Date().timeIntervalSince(d) < 6 * 3600
    }
}

/// Empfängt Schnellaktionen, während die App schon läuft.
final class QuickActionSceneDelegate: NSObject, UIWindowSceneDelegate {
    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem, completionHandler: @escaping (Bool) -> Void) {
        QuickActions.handle(shortcutItem)
        completionHandler(true)
    }
}

/// Schnellaktionen auf dem App-Symbol: Neuer Chat, Sprachmodus, Bild erstellen, Agent starten, WidgetGen.
@MainActor
enum QuickActions {
    static func install() {
        UIApplication.shared.shortcutItems = [
            UIApplicationShortcutItem(type: "strawmind://chat", localizedTitle: "Neuer Chat", localizedSubtitle: nil, icon: UIApplicationShortcutIcon(systemImageName: "square.and.pencil")),
            UIApplicationShortcutItem(type: "strawmind://voice", localizedTitle: "Sprachmodus", localizedSubtitle: "Einfach reden", icon: UIApplicationShortcutIcon(systemImageName: "waveform")),
            UIApplicationShortcutItem(type: "strawmind://chat?mode=image", localizedTitle: "Bild erstellen", localizedSubtitle: nil, icon: UIApplicationShortcutIcon(systemImageName: "photo")),
            UIApplicationShortcutItem(type: "strawmind://agent/new", localizedTitle: "Agent starten", localizedSubtitle: nil, icon: UIApplicationShortcutIcon(systemImageName: "wand.and.sparkles")),
            UIApplicationShortcutItem(type: "strawmind://apps/widgetgen", localizedTitle: "WidgetGen", localizedSubtitle: "Eigene Widgets", icon: UIApplicationShortcutIcon(systemImageName: "square.grid.3x3.square")),
        ]
    }

    static func handle(_ item: UIApplicationShortcutItem) {
        guard let url = URL(string: item.type) else { return }
        DeepLink.open(url)
    }
}
