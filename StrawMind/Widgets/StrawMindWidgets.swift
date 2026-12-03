import WidgetKit
import SwiftUI

// Widgets für Home-Bildschirm und Sperrbildschirm.
// Die Daten legt die App ab (WidgetStore), die Ansichten liegen in Sources/Shared/WidgetShared.swift.

@main
struct StrawMindWidgets: WidgetBundle {
    var body: some Widget {
        AgentWidget()
        AskWidget()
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
