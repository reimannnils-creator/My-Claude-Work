import SwiftUI

// Gemeinsamer Teil von App und Widgets: Daten, die die App für die Widgets ablegt,
// und die Ansichten der Widgets (die App zeigt sie im Demo-Bildschirm „widgets“ zur Kontrolle).

/// Ein Agent, wie ihn das Widget zeigt.
struct WidgetAgent: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var title: String
    var state: String
    var stateLabel: String
    var symbol: String
    var progress: Double
    var detail: String

    var isWorking: Bool { state == "running" || state == "queued" }
    var needsYou: Bool { state == "waiting" }
}

/// Was die App zuletzt über die Agenten wusste.
struct WidgetSnapshot: Codable, Hashable, Sendable {
    var updated: Date
    var agents: [WidgetAgent]

    static let empty = WidgetSnapshot(updated: .distantPast, agents: [])

    static let preview = WidgetSnapshot(updated: .now, agents: [
        WidgetAgent(id: "t1", title: "Marktanalyse KI-Lern-Apps", state: "running", stateLabel: "Arbeitet", symbol: "bolt", progress: 0.4, detail: "Bewertungen auswerten"),
        WidgetAgent(id: "t2", title: "Präsentation Photosynthese", state: "waiting", stateLabel: "Wartet auf dich", symbol: "questionmark.bubble", progress: 0.33, detail: "Verspielt oder sachlich?"),
        WidgetAgent(id: "t3", title: "Vokabel-Trainer als Web-App", state: "done", stateLabel: "Fertig", symbol: "checkmark.seal", progress: 1, detail: "index.html"),
    ])
}

/// Ablage im gemeinsamen App-Group-Speicher (ohne App Group: normaler Speicher der App).
enum WidgetStore {
    static let appGroup = "group.com.nilsreimann.strawmind"
    static let kind = "StrawMindAgents"
    private static let key = "widget.snapshot"

    static var defaults: UserDefaults { UserDefaults(suiteName: appGroup) ?? .standard }

    static func load() -> WidgetSnapshot {
        guard let data = defaults.data(forKey: key), let s = try? JSONDecoder().decode(WidgetSnapshot.self, from: data) else { return .empty }
        return s
    }

    static func save(_ snapshot: WidgetSnapshot) {
        if let data = try? JSONEncoder().encode(snapshot) { defaults.set(data, forKey: key) }
    }
}

// MARK: - Ansichten

private enum WC {
    static let ink = Color.black
    static let ink2 = Color.black.opacity(0.6)
    static let fill = Color.black.opacity(0.05)
    static let magenta = Color(hex: 0xFF009E)
    static let berry = Color(hex: 0xE5007F)
    static let lightYellow = Color(hex: 0xFFFFA2)
    static let ivory = Color(hex: 0xFFFDD5)
    static let blush = Color(hex: 0xFFC3E7)
}

/// Hintergrund der Widgets: Weiß mit zartem Schein von oben (Hellgelb und Hellrosa, kein Orange).
struct WidgetGlowBackground: View {
    var body: some View {
        ZStack(alignment: .top) {
            Color.white
            LinearGradient(colors: [WC.lightYellow.opacity(0.75), WC.ivory.opacity(0.5), .white.opacity(0)], startPoint: .top, endPoint: .center)
            RadialGradient(colors: [WC.blush.opacity(0.55), .clear], center: .topTrailing, startRadius: 0, endRadius: 140)
        }
    }
}

/// „Frag StrawMind“: Logo und eine Eingabeleiste, die den Chat öffnet.
struct AskWidgetView: View {
    var family: String

    var body: some View {
        switch family {
        case "accessoryCircular":
            ZStack {
                Circle().fill(.white.opacity(0.15))
                Image(systemName: "bubble.left").font(.system(size: 20, weight: .light))
            }
        case "accessoryRectangular":
            VStack(alignment: .leading, spacing: 2) {
                Text("StrawMind").font(.headline.weight(.light))
                Label("Frag mich etwas", systemImage: "bubble.left").font(.caption.weight(.light))
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        default:
            VStack(alignment: .leading, spacing: 10) {
                BrandLogoMark().frame(width: 64)
                Spacer(minLength: 0)
                Text("Frag StrawMind").font(.system(size: 15, weight: .ultraLight)).foregroundStyle(WC.ink)
                HStack(spacing: 6) {
                    Image(systemName: "plus").font(.system(size: 11, weight: .light))
                    Text("Nachricht").font(.system(size: 11, weight: .ultraLight)).foregroundStyle(WC.ink2)
                    Spacer(minLength: 0)
                    Image(systemName: "mic").font(.system(size: 11, weight: .light))
                }
                .foregroundStyle(WC.ink)
                .padding(.horizontal, 10)
                .frame(height: 28)
                .background(WC.fill, in: Capsule())
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }
}

/// „Agent“: Stand der laufenden Aufgaben.
struct AgentWidgetView: View {
    var snapshot: WidgetSnapshot
    var family: String

    private var shown: [WidgetAgent] {
        // Wartende zuerst, dann laufende, dann zuletzt fertige.
        let order: [String: Int] = ["waiting": 0, "running": 1, "queued": 1, "sleeping": 2, "paused": 3, "done": 4, "failed": 5, "stopped": 6]
        return snapshot.agents.sorted { (order[$0.state] ?? 9) < (order[$1.state] ?? 9) }
    }

    var body: some View {
        switch family {
        case "accessoryCircular":
            if let a = shown.first {
                Gauge(value: a.progress) { Image(systemName: a.symbol) }
                    .gaugeStyle(.accessoryCircularCapacity)
            } else {
                Image(systemName: "wand.and.sparkles").font(.system(size: 20, weight: .light))
            }
        case "accessoryRectangular":
            if let a = shown.first {
                VStack(alignment: .leading, spacing: 2) {
                    Label(a.stateLabel, systemImage: a.symbol).font(.caption.weight(.light))
                    Text(a.title).font(.headline.weight(.light)).lineLimit(1)
                    ProgressView(value: a.progress)
                }
            } else {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Agent").font(.headline.weight(.light))
                    Text("Keine Aufgabe aktiv").font(.caption.weight(.light))
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        case "systemMedium":
            VStack(alignment: .leading, spacing: 8) {
                header
                if shown.isEmpty { emptyText }
                ForEach(shown.prefix(3)) { a in row(a) }
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        default:
            VStack(alignment: .leading, spacing: 6) {
                header
                Spacer(minLength: 0)
                if let a = shown.first {
                    Text(a.title).font(.system(size: 14, weight: .light)).foregroundStyle(WC.ink).lineLimit(2)
                    Label(a.stateLabel, systemImage: a.symbol)
                        .font(.system(size: 11, weight: .light))
                        .foregroundStyle(a.needsYou ? WC.berry : WC.ink2)
                    progressBar(a.progress)
                } else {
                    emptyText
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }

    private var header: some View {
        HStack(spacing: 6) {
            BrandLogoMark().frame(width: 40)
            Text("Agent").font(.system(size: 13, weight: .ultraLight)).foregroundStyle(WC.ink)
            Spacer(minLength: 0)
        }
    }

    private var emptyText: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("Kein Agent aktiv").font(.system(size: 13, weight: .light)).foregroundStyle(WC.ink)
            Text("Tippe, um eine Aufgabe zu starten.").font(.system(size: 11, weight: .ultraLight)).foregroundStyle(WC.ink2)
        }
    }

    private func row(_ a: WidgetAgent) -> some View {
        Link(destination: URL(string: "strawmind://agent/\(a.id)")!) {
            HStack(spacing: 8) {
                Image(systemName: a.symbol)
                    .font(.system(size: 12, weight: .light))
                    .foregroundStyle(a.needsYou ? WC.berry : WC.ink)
                    .frame(width: 18)
                VStack(alignment: .leading, spacing: 1) {
                    Text(a.title).font(.system(size: 12, weight: .light)).foregroundStyle(WC.ink).lineLimit(1)
                    Text(a.detail.isEmpty ? a.stateLabel : a.detail).font(.system(size: 10, weight: .ultraLight)).foregroundStyle(WC.ink2).lineLimit(1)
                }
                Spacer(minLength: 4)
                Text(a.progress >= 1 ? "Fertig" : "\(Int(a.progress * 100)) %")
                    .font(.system(size: 10, weight: .light).monospacedDigit())
                    .foregroundStyle(WC.ink2)
            }
        }
    }

    private func progressBar(_ value: Double) -> some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(WC.fill)
                Capsule().fill(WC.magenta).frame(width: max(4, g.size.width * min(1, max(0, value))))
            }
        }
        .frame(height: 4)
    }
}
