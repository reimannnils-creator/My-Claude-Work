import SwiftUI
import Network

// ============================================================================
// Navigation: ein NavigationStack über allem (Seiten, die die Tab-Leiste verdecken), Vollbilder (Lektion, Spiele, Sprachmodus …)
// und Sheets. Die Routen sind einfache Werte; die Ansichten holen ihre Daten aus store/services.
// ============================================================================

enum MainTab: String, CaseIterable, Identifiable {
    case learn, practice, league, quests, me
    var id: String { rawValue }
    var title: String {
        switch self {
        case .learn: return "Lernen"
        case .practice: return "Üben"
        case .league: return "Rangliste"
        case .quests: return "Aufgaben"
        case .me: return "Profil"
        }
    }
    /// il-Symbol (Liga zeigt das Emblem der aktuellen Liga).
    var icon: String {
        switch self {
        case .learn: return "home"
        case .practice: return "target"
        case .league: return "cup"
        case .quests: return "chest"
        case .me: return "profile"
        }
    }
}

/// Seiten, die per Push geöffnet werden.
enum Route: Hashable {
    case settings
    case aiCenter
    case statistics
    case badges
    case courses
    case courseEditor(String)           // Kurs-ID
    case unitEditor(String, String)     // Kurs-ID, Einheiten-ID
    case newCourse
    case bulkPaste(String)              // Kurs-ID
    case dataTools
    case shop                           // v4: Pilz-Laden
    case appIcons                       // v7: App-Symbole (Stufe und Serie)
    case planManage                     // v8: Supervok / Maxvok verwalten
    case redeem                         // Code einlösen
    case admin                          // Admin-Bereich (mit Code geschützt)
}

/// Eine gestartete Lektion (Sitzung + Herkunft, damit nach dem Abschluss der Fortschritt stimmt).
struct LessonLaunch: Identifiable {
    let id = UUID()
    var session: LessonSession
    var title: String
    var courseID: String? = nil
    var unitID: String? = nil
    var node: Int? = nil
    var mode: LessonMode = .lesson
}

/// Kurs aus Fotos/Text bauen (Inputs) und danach als Entwurf prüfen.
struct BuildLaunch: Identifiable {
    let id = UUID()
    var inputs: CourseInputs
    /// true, wenn dies der erste Kurs direkt nach dem Onboarding ist (danach erste Lektion).
    var firstCourse = false
}

/// Truhe zum Öffnen (Pfad-Truhe, Aufgaben-Truhe, Serien-Meilenstein).
struct ChestLaunch: Identifiable {
    let id = UUID()
    var rarity: ChestRarity
    var title: String
    var xp: Int
    /// true = die XP sind schon vergeben (Pfad-Truhe), false = `onOpened` vergibt sie beim Aufspringen des Deckels.
    var awarded = true
    /// Wird beim Öffnen aufgerufen (XP vergeben usw.).
    var onOpened: (() -> Void)? = nil
    /// Pilze und Lichtstrahl, die diese Truhe zusätzlich gibt (nur Anzeige; vergeben wird an anderer Stelle).
    var extras: ChestExtras = .none
}

enum Cover: Identifiable {
    case lesson(LessonLaunch)
    case game(GameKind)
    case voice
    case upload(firstCourse: Bool)
    case building(BuildLaunch)
    case focus
    case waldpost
    case chest(ChestLaunch)
    case streak(Int)
    case comeback(Int)                  // Serie gerissen: Zahl = die alte Serie
    case boost(Int)                     // Lichtstrahl-Feier: Minuten
    case roleplay(String?)              // v3: Rollenspiel (Thema oder Auswahl)
    case leaguePromotion(LeagueResult)
    case share
    case accuracy(Int, Int)             // Erfolgsquote nach der Lektion: Prozent, geübte Wörter
    case upgrade(Plan)                  // v7: Supervok / Maxvok (Stufe, die zuerst gezeigt wird)

    var id: String {
        switch self {
        case .lesson(let l): return "lesson-\(l.id.uuidString)"
        case .game(let g): return "game-\(g.rawValue)"
        case .voice: return "voice"
        case .upload: return "upload"
        case .building(let b): return "building-\(b.id.uuidString)"
        case .focus: return "focus"
        case .waldpost: return "waldpost"
        case .chest(let c): return "chest-\(c.id.uuidString)"
        case .streak(let n): return "streak-\(n)"
        case .comeback(let n): return "comeback-\(n)"
        case .boost(let m): return "boost-\(m)"
        case .roleplay(let t): return "roleplay-\(t ?? "")"
        case .leaguePromotion(let r): return "league-\(r.from)-\(r.to)-\(r.rank)"
        case .share: return "share"
        case .accuracy(let p, let w): return "accuracy-\(p)-\(w)"
        case .upgrade(let p): return "upgrade-\(p.rawValue)"
        }
    }
}

enum SheetRoute: Identifiable {
    case courseSwitcher
    case stat(String)                   // "fire", "xp", "heart"
    case createChoice
    case today                          // „Heute“: Nächster Schritt, Tipp, fällige Wörter, Waldpost
    case rescue                         // Serie in Gefahr

    var id: String {
        switch self {
        case .courseSwitcher: return "courses"
        case .stat(let k): return "stat-\(k)"
        case .createChoice: return "create"
        case .today: return "today"
        case .rescue: return "rescue"
        }
    }
}

@MainActor
final class AppRouter: ObservableObject {
    @Published var tab: MainTab = .learn
    @Published var path: [Route] = []
    @Published var cover: Cover? = nil
    @Published var sheet: SheetRoute? = nil
    @Published var toastText: String? = nil
    /// Nach einem Vollbild folgende Aktion (z. B. Belohnungen nach der Lektion).
    private var toastTask: Task<Void, Never>? = nil
    private var queue: [Cover] = []

    func push(_ r: Route) { path.append(r) }
    func popToRoot() { path.removeAll() }

    func present(_ c: Cover) {
        if cover != nil {
            cover = nil
            // iOS kann nur ein Vollbild zugleich zeigen: kurz warten, dann das nächste öffnen
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: 450_000_000)
                self.cover = c
            }
        } else {
            cover = c
        }
    }

    /// Zeigt mehrere Vollbilder nacheinander (z. B. Serie zündet, dann Liga).
    func presentSequence(_ covers: [Cover]) {
        guard let first = covers.first else { cover = nil; return }
        queue = Array(covers.dropFirst())
        present(first)
    }

    func dismissCover() {
        cover = nil
        if !queue.isEmpty {
            let next = queue.removeFirst()
            Task { @MainActor in
                try? await Task.sleep(nanoseconds: 450_000_000)
                self.cover = next
            }
        }
    }

    func toast(_ text: String) {
        toastText = text
        toastTask?.cancel()
        toastTask = Task { @MainActor in
            try? await Task.sleep(nanoseconds: 2_600_000_000)
            if !Task.isCancelled { self.toastText = nil }
        }
    }
}

// MARK: - Netzstatus (Offline-Banner)

@MainActor
final class NetworkMonitor: ObservableObject {
    @Published private(set) var online = true
    private let monitor = NWPathMonitor()
    private let queue = DispatchQueue(label: "bettervok.network")

    init() {
        monitor.pathUpdateHandler = { [weak self] path in
            let ok = path.status == .satisfied
            Task { @MainActor in self?.online = ok }
        }
        monitor.start(queue: queue)
    }

    deinit { monitor.cancel() }
}

// MARK: - Toast

@MainActor struct ToastHost: View {
    @EnvironmentObject private var router: AppRouter

    var body: some View {
        VStack {
            if let t = router.toastText {
                Text(t)
                    .bvFont(16, .heavy)
                    .foregroundStyle(Theme.snow)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 18)
                    .padding(.vertical, 12)
                    .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.eel))
                    .frame(maxWidth: 460)
                    .padding(.top, 70)
                    .transition(.move(edge: .top).combined(with: .opacity))
                    .accessibilityAddTraits(.isStaticText)
                    .onAppear { UIAccessibility.post(notification: .announcement, argument: t) }
            }
            Spacer()
        }
        .frame(maxWidth: .infinity)
        .animation(.easeOut(duration: 0.25), value: router.toastText)
        .allowsHitTesting(false)
    }
}
