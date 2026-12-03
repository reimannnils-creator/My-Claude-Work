import WidgetKit
import SwiftUI
import AppIntents
import ActivityKit

// Widgets für Home-Bildschirm und Sperrbildschirm.
// Die Daten legt die App ab (WidgetStore), die Ansichten liegen in Sources/Shared/WidgetShared.swift.

@main
struct StrawMindWidgets: WidgetBundle {
    var body: some Widget {
        CustomWidget()
        AgentWidget()
        AskWidget()
        AgentLiveActivity()
        AskControl()
        AgentControl()
        WidgetGenControl()
    }
}

// MARK: Agent

struct AgentEntry: TimelineEntry {
    var date: Date
    var snapshot: WidgetSnapshot
}

struct AgentProvider: TimelineProvider {
    func placeholder(in context: Context) -> AgentEntry { AgentEntry(date: .now, snapshot: .preview) }

    func getSnapshot(in context: Context, completion: @escaping (AgentEntry) -> Void) {
        let s = WidgetStore.load()
        completion(AgentEntry(date: .now, snapshot: context.isPreview && s.agents.isEmpty ? .preview : s))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<AgentEntry>) -> Void) {
        // Die App aktualisiert die Widgets selbst, sobald sich etwas ändert; zusätzlich alle 15 Minuten neu lesen.
        let entry = AgentEntry(date: .now, snapshot: WidgetStore.load())
        completion(Timeline(entries: [entry], policy: .after(.now.addingTimeInterval(15 * 60))))
    }
}

struct AgentWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WidgetStore.kind, provider: AgentProvider()) { entry in
            AgentWidgetEntryView(entry: entry)
        }
        .configurationDisplayName("Agent")
        .description("Zeigt, woran deine Agenten gerade arbeiten und ob sie eine Frage haben.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryCircular])
    }
}

struct AgentWidgetEntryView: View {
    @Environment(\.widgetFamily) private var family
    var entry: AgentEntry

    var body: some View {
        AgentWidgetView(snapshot: entry.snapshot, family: familyName)
            .widgetURL(URL(string: entry.snapshot.agents.first.map { "strawmind://agent/\($0.id)" } ?? "strawmind://agent"))
            .containerBackground(for: .widget) {
                if family == .systemSmall || family == .systemMedium { WidgetGlowBackground() } else { Color.clear }
            }
    }

    private var familyName: String {
        switch family {
        case .systemMedium: return "systemMedium"
        case .accessoryRectangular: return "accessoryRectangular"
        case .accessoryCircular: return "accessoryCircular"
        default: return "systemSmall"
        }
    }
}

// MARK: Frag StrawMind

struct AskEntry: TimelineEntry { var date: Date }

struct AskProvider: TimelineProvider {
    func placeholder(in context: Context) -> AskEntry { AskEntry(date: .now) }
    func getSnapshot(in context: Context, completion: @escaping (AskEntry) -> Void) { completion(AskEntry(date: .now)) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<AskEntry>) -> Void) {
        completion(Timeline(entries: [AskEntry(date: .now)], policy: .never))
    }
}

struct AskWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "StrawMindAsk", provider: AskProvider()) { _ in
            AskWidgetEntryView()
        }
        .configurationDisplayName("Frag StrawMind")
        .description("Öffnet direkt einen neuen Chat.")
        .supportedFamilies([.systemSmall, .accessoryCircular, .accessoryRectangular])
    }
}

struct AskWidgetEntryView: View {
    @Environment(\.widgetFamily) private var family

    var body: some View {
        AskWidgetView(family: family == .accessoryCircular ? "accessoryCircular" : family == .accessoryRectangular ? "accessoryRectangular" : "systemSmall")
            .widgetURL(URL(string: "strawmind://chat"))
            .containerBackground(for: .widget) {
                if family == .systemSmall { WidgetGlowBackground() } else { Color.clear }
            }
    }
}

// MARK: Eigenes Widget (WidgetGen)

/// Ein Widget aus WidgetGen zur Auswahl in der Widget-Konfiguration.
struct WGEntity: AppEntity {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Eigenes Widget"
    static let defaultQuery = WGQuery()

    var id: String
    var name: String
    var family: String

    var displayRepresentation: DisplayRepresentation {
        DisplayRepresentation(title: "\(name)", subtitle: "\(family)")
    }
}

struct WGQuery: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [WGEntity] {
        WGStore.load().filter { identifiers.contains($0.id) }.map { WGEntity(id: $0.id, name: $0.name, family: $0.family.title) }
    }

    func suggestedEntities() async throws -> [WGEntity] {
        WGStore.load().map { WGEntity(id: $0.id, name: $0.name, family: $0.family.title) }
    }

    func defaultResult() async -> WGEntity? {
        try? await suggestedEntities().first
    }
}

struct WGConfigIntent: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "Eigenes Widget"
    static let description = IntentDescription("Wähle eines deiner Widgets aus WidgetGen.")

    @Parameter(title: "Widget")
    var widget: WGEntity?

    init() {}
}

struct WGEntry: TimelineEntry {
    var date: Date
    var widget: WGWidget?
    var battery: Double?
}

struct WGProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> WGEntry {
        WGEntry(date: .now, widget: WGWidget(name: "Widget", family: .small, layers: [WGLayer(kind: .time, size: 38)]), battery: 0.8)
    }

    func snapshot(for configuration: WGConfigIntent, in context: Context) async -> WGEntry {
        WGEntry(date: .now, widget: WGStore.widget(configuration.widget?.id), battery: battery())
    }

    func timeline(for configuration: WGConfigIntent, in context: Context) async -> Timeline<WGEntry> {
        let w = WGStore.widget(configuration.widget?.id)
        let b = battery()
        // Mit Uhrzeit oder Countdown: ein Eintrag pro Minute für die nächste Stunde.
        if w?.hasTime == true {
            let start = Calendar.current.date(bySetting: .second, value: 0, of: .now) ?? .now
            let entries = (0..<60).map { WGEntry(date: start.addingTimeInterval(Double($0) * 60), widget: w, battery: b) }
            return Timeline(entries: entries, policy: .atEnd)
        }
        return Timeline(entries: [WGEntry(date: .now, widget: w, battery: b)], policy: .after(.now.addingTimeInterval(30 * 60)))
    }

    private func battery() -> Double? {
        UIDevice.current.isBatteryMonitoringEnabled = true
        let level = UIDevice.current.batteryLevel
        return level >= 0 ? Double(level) : WGStore.lastBattery
    }
}

struct CustomWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "StrawMindCustom", intent: WGConfigIntent.self, provider: WGProvider()) { entry in
            CustomWidgetEntryView(entry: entry)
        }
        .configurationDisplayName("Eigenes Widget")
        .description("Deine Widgets aus WidgetGen – mit HTML, Fotos und Live-Daten.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .systemExtraLarge, .accessoryRectangular, .accessoryCircular, .accessoryInline])
        .contentMarginsDisabled()
    }
}

struct CustomWidgetEntryView: View {
    @Environment(\.widgetFamily) private var family
    var entry: WGEntry

    var body: some View {
        Group {
            if let w = entry.widget {
                if family == .accessoryInline {
                    inline(w)
                } else {
                    WGWidgetView(widget: w, date: entry.date, battery: entry.battery, html: WGStore.image(w.htmlImage), photo: WGStore.image(w.photoFile), systemTinted: isAccessory)
                }
            } else {
                VStack(spacing: 4) {
                    Image(systemName: "square.grid.3x3.square").font(.title3.weight(.light))
                    Text("Widget in WidgetGen anlegen").font(.caption2).multilineTextAlignment(.center)
                }
                .padding()
            }
        }
        .widgetURL(URL(string: "strawmind://apps/widgetgen"))
        .containerBackground(for: .widget) { Color.clear }
    }

    private var isAccessory: Bool {
        family == .accessoryRectangular || family == .accessoryCircular || family == .accessoryInline
    }

    /// Zeile über der Uhr auf dem Sperrbildschirm: nur Text.
    private func inline(_ w: WGWidget) -> some View {
        let first = w.layers.first
        return Group {
            switch first?.kind {
            case .battery: Text("Akku \(Int(((entry.battery ?? 0) * 100).rounded())) %")
            case .countdown: Text("\(first?.text ?? "") \(first?.target ?? .now, style: .relative)")
            case .text: Text(first?.text ?? w.name)
            default: Text(entry.date, format: .dateTime.weekday(.wide).day().month())
            }
        }
    }
}

// MARK: Live-Aktivität

struct AgentLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: AgentActivityAttributes.self) { context in
            AgentActivityView(title: context.attributes.title, stateLabel: context.state.stateLabel, detail: context.state.detail,
                              progress: context.state.progress, step: context.state.step, units: context.state.units, waiting: context.state.state == "waiting")
                .activityBackgroundTint(Color.white)
                .activitySystemActionForegroundColor(Color.black)
                .widgetURL(URL(string: "strawmind://agent/\(context.attributes.taskId)"))
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Image(systemName: context.state.state == "waiting" ? "questionmark.bubble" : "wand.and.sparkles")
                        .foregroundStyle(Color(hex: 0xFF009E))
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Text("\(Int(context.state.progress * 100)) %").monospacedDigit().foregroundStyle(Color(hex: 0xFFF54A))
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(context.attributes.title).font(.headline.weight(.light)).lineLimit(1)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(context.state.detail.isEmpty ? context.state.stateLabel : context.state.detail).font(.caption).lineLimit(1)
                        ProgressView(value: context.state.progress).tint(Color(hex: 0xFF009E))
                        Text("Schritt \(context.state.step) · \(context.state.units) E").font(.caption2).foregroundStyle(.secondary)
                    }
                }
            } compactLeading: {
                Image(systemName: "wand.and.sparkles").foregroundStyle(Color(hex: 0xFF009E))
            } compactTrailing: {
                Text("\(Int(context.state.progress * 100))%").monospacedDigit().foregroundStyle(Color(hex: 0xFFF54A))
            } minimal: {
                Image(systemName: context.state.state == "waiting" ? "questionmark" : "wand.and.sparkles").foregroundStyle(Color(hex: 0xFF009E))
            }
            .widgetURL(URL(string: "strawmind://agent/\(context.attributes.taskId)"))
        }
    }
}

// MARK: Kontrollzentrum

struct AskControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "com.nilsreimann.strawmind.control.ask") {
            ControlWidgetButton(action: OpenStrawMindIntent(section: .chat)) {
                Label("Frag StrawMind", systemImage: "bubble.left")
            }
        }
        .displayName("Frag StrawMind")
        .description("Öffnet einen neuen Chat.")
    }
}

struct AgentControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "com.nilsreimann.strawmind.control.agent") {
            ControlWidgetButton(action: OpenStrawMindIntent(section: .agent)) {
                Label("Agent", systemImage: "wand.and.sparkles")
            }
        }
        .displayName("StrawMind-Agent")
        .description("Startet eine neue Agenten-Aufgabe.")
    }
}

struct WidgetGenControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "com.nilsreimann.strawmind.control.widgetgen") {
            ControlWidgetButton(action: OpenStrawMindIntent(section: .widgetgen)) {
                Label("WidgetGen", systemImage: "square.grid.3x3.square")
            }
        }
        .displayName("WidgetGen")
        .description("Öffnet WidgetGen.")
    }
}
