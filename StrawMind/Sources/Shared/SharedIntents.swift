import SwiftUI
import AppIntents
#if canImport(ActivityKit)
import ActivityKit
#endif

// Gemeinsam für App und Widget-Erweiterung: Öffnen-Kurzbefehl (auch für das Kontrollzentrum)
// und die Daten der Live-Aktivität für laufende Agenten.

/// Weiterleitung von Kurzbefehlen in die App (die App setzt den Empfänger beim Start).
@MainActor
enum DeepLink {
    static var handler: ((URL) -> Void)? {
        didSet { if let url = pending, let handler { pending = nil; handler(url) } }
    }
    private static var pending: URL?

    static func open(_ url: URL) {
        if let handler { handler(url) } else { pending = url }
    }
}

/// Bereiche, die der Kurzbefehl „Öffne StrawMind“ öffnen kann.
enum StrawSection: String, AppEnum, CaseIterable, Sendable {
    case chat, agent, apps, widgetgen, settings, notes, date, cloud, presentations, media, sun, docs

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Bereich"
    static let caseDisplayRepresentations: [StrawSection: DisplayRepresentation] = [
            .chat: DisplayRepresentation(title: "Chat", image: .init(systemName: "bubble.left")),
            .agent: DisplayRepresentation(title: "Agent", image: .init(systemName: "wand.and.sparkles")),
            .apps: DisplayRepresentation(title: "Apps", image: .init(systemName: "square.grid.2x2")),
            .widgetgen: DisplayRepresentation(title: "WidgetGen", image: .init(systemName: "square.grid.3x3.square")),
            .settings: DisplayRepresentation(title: "Einstellungen", image: .init(systemName: "gearshape")),
            .notes: DisplayRepresentation(title: "StrawNotes", image: .init(systemName: "note.text")),
            .date: DisplayRepresentation(title: "StrawDate", image: .init(systemName: "calendar")),
            .cloud: DisplayRepresentation(title: "StrawCloud", image: .init(systemName: "icloud")),
            .presentations: DisplayRepresentation(title: "Präsentationen", image: .init(systemName: "rectangle.on.rectangle.angled")),
            .media: DisplayRepresentation(title: "Medien", image: .init(systemName: "photo.stack")),
            .sun: DisplayRepresentation(title: "StrawSun", image: .init(systemName: "sun.max")),
            .docs: DisplayRepresentation(title: "StrawDocs", image: .init(systemName: "doc.richtext")),
    ]

    var url: URL {
        switch self {
        case .chat: return URL(string: "strawmind://chat")!
        case .agent: return URL(string: "strawmind://agent/new")!
        case .apps: return URL(string: "strawmind://apps")!
        case .settings: return URL(string: "strawmind://settings")!
        default: return URL(string: "strawmind://apps/\(rawValue)")!
        }
    }
}

/// „Öffne StrawMind“ – öffnet die App im gewünschten Bereich (Kurzbefehle, Siri, Kontrollzentrum).
struct OpenStrawMindIntent: AppIntent {
    static let title: LocalizedStringResource = "Öffne StrawMind"
    static let description = IntentDescription("Öffnet StrawMind im gewählten Bereich, zum Beispiel Chat, Agent, Apps oder WidgetGen.")
    static let openAppWhenRun = true

    @Parameter(title: "Bereich", default: .chat)
    var section: StrawSection

    init() {}
    init(section: StrawSection) { self.section = section }

    static var parameterSummary: some ParameterSummary { Summary("Öffne StrawMind: \(\.$section)") }

    @MainActor
    func perform() async throws -> some IntentResult {
        DeepLink.open(section.url)
        return .result()
    }
}

/// „Neuer Chat“ mit optionalem Text – öffnet die App mit vorausgefüllter Eingabe.
struct NewChatIntent: AppIntent {
    static let title: LocalizedStringResource = "Neuer StrawMind-Chat"
    static let description = IntentDescription("Öffnet einen neuen Chat, auf Wunsch mit vorausgefülltem Text.")
    static let openAppWhenRun = true

    @Parameter(title: "Text")
    var text: String?

    init() {}

    @MainActor
    func perform() async throws -> some IntentResult {
        var c = URLComponents(string: "strawmind://chat")!
        if let text, !text.isEmpty { c.queryItems = [URLQueryItem(name: "q", value: text)] }
        DeepLink.open(c.url!)
        return .result()
    }
}

/// Startet den Vollbild-Sprachmodus („Hey Siri, mit StrawMind sprechen“).
struct StartVoiceIntent: AppIntent {
    static let title: LocalizedStringResource = "Mit StrawMind sprechen"
    static let description = IntentDescription("Öffnet den Sprachmodus: einfach reden, StrawMind antwortet laut.")
    static let openAppWhenRun = true

    init() {}

    @MainActor
    func perform() async throws -> some IntentResult {
        DeepLink.open(URL(string: "strawmind://voice")!)
        return .result()
    }
}

#if canImport(ActivityKit)
/// Live-Aktivität eines laufenden Agenten (Sperrbildschirm und Dynamic Island).
struct AgentActivityAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var state: String
        var stateLabel: String
        var detail: String
        var progress: Double
        var step: Int
        var units: Int
    }

    var taskId: String
    var title: String
}
#endif

/// Ansicht der Live-Aktivität auf dem Sperrbildschirm (auch in der App-Vorschau genutzt).
struct AgentActivityView: View {
    var title: String
    var stateLabel: String
    var detail: String
    var progress: Double
    var step: Int
    var units: Int
    var waiting: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                BrandLogoMark().frame(width: 34)
                Text("Agent").font(.system(size: 13, weight: .light)).foregroundStyle(.black.opacity(0.6))
                Spacer(minLength: 4)
                Label(stateLabel, systemImage: waiting ? "questionmark.bubble" : "bolt")
                    .font(.system(size: 12, weight: .light))
                    .foregroundStyle(waiting ? Color(hex: 0xE5007F) : .black)
                    .padding(.horizontal, 8).padding(.vertical, 3)
                    .background(waiting ? Color(hex: 0xFFC3E7).opacity(0.6) : Color(hex: 0xFFFFA2), in: Capsule())
            }
            Text(title).font(.system(size: 16, weight: .light)).foregroundStyle(.black).lineLimit(1)
            if !detail.isEmpty {
                Text(detail).font(.system(size: 12, weight: .thin)).foregroundStyle(.black.opacity(0.7)).lineLimit(1)
            }
            HStack(spacing: 8) {
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Color.black.opacity(0.07))
                        Capsule().fill(Color(hex: 0xFF009E)).frame(width: max(5, g.size.width * min(1, max(0, progress))))
                    }
                }
                .frame(height: 5)
                Text("Schritt \(step) · \(units) E").font(.system(size: 11, weight: .light).monospacedDigit()).foregroundStyle(.black.opacity(0.6)).fixedSize()
            }
        }
        .padding(14)
    }
}
