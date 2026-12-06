import WidgetKit
import SwiftUI

// ============================================================================
// Widgets von better/vok (Home-Bildschirm und Sperrbildschirm):
//   „Serie & Tagesziel“  – klein, mittel, Sperrbildschirm rund/rechteckig/Zeile
//   „Wörter üben“         – klein, Sperrbildschirm rechteckig
// Die Zahlen kommen aus Shared/WidgetSnapshot.swift (Schlüsselbund-Bereich, den die App nach jedem Speichern füllt).
// Tippen öffnet die App (bettervok://learn bzw. bettervok://practice).
// ============================================================================

private enum WColor {
    static let green = Color(red: 0x58 / 255, green: 0xCC / 255, blue: 0x02 / 255)
    static let greenDark = Color(red: 0x46 / 255, green: 0xA3 / 255, blue: 0x02 / 255)
    static let orange = Color(red: 0xFF / 255, green: 0x96 / 255, blue: 0x00 / 255)
    static let blue = Color(red: 0x1C / 255, green: 0xB0 / 255, blue: 0xF6 / 255)
    static let ink = Color(red: 0x3C / 255, green: 0x3C / 255, blue: 0x3C / 255)
    static let wolf = Color(red: 0x77 / 255, green: 0x77 / 255, blue: 0x77 / 255)
}

// MARK: - Zeitleiste

struct BVEntry: TimelineEntry {
    let date: Date
    let snap: BVWidgetSnapshot
    var isSample = false
}

struct BVProvider: TimelineProvider {
    func placeholder(in context: Context) -> BVEntry { BVEntry(date: Date(), snap: .sample, isSample: true) }

    func getSnapshot(in context: Context, completion: @escaping (BVEntry) -> Void) {
        if context.isPreview {
            completion(BVEntry(date: Date(), snap: .sample, isSample: true))
        } else {
            completion(BVEntry(date: Date(), snap: BVWidgetStore.read() ?? .empty))
        }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<BVEntry>) -> Void) {
        let snap = BVWidgetStore.read() ?? .empty
        let now = Date()
        var cal = Calendar.current
        cal.timeZone = TimeZone.current
        // Nach Mitternacht fängt der Tag neu an (XP 0, Serie prüfen); stündlich nachsehen, falls die App nichts schreibt
        let midnight = cal.nextDate(after: now, matching: DateComponents(hour: 0, minute: 0, second: 5), matchingPolicy: .nextTime) ?? now.addingTimeInterval(3600)
        var entries = [BVEntry(date: now, snap: snap), BVEntry(date: midnight, snap: snap)]
        if midnight.timeIntervalSince(now) > 3 * 3600 {
            entries.insert(BVEntry(date: now.addingTimeInterval(3 * 3600), snap: snap), at: 1)
        }
        completion(Timeline(entries: entries, policy: .after(min(midnight.addingTimeInterval(3600), now.addingTimeInterval(6 * 3600)))))
    }
}

// MARK: - Bausteine

private struct GoalRing: View {
    let progress: Double
    var line: CGFloat = 9
    var tint: Color = WColor.green

    var body: some View {
        ZStack {
            Circle().stroke(tint.opacity(0.22), lineWidth: line)
            Circle()
                .trim(from: 0, to: max(0.001, min(1, progress)))
                .stroke(tint, style: StrokeStyle(lineWidth: line, lineCap: .round))
                .rotationEffect(.degrees(-90))
        }
    }
}

private struct Flame: View {
    var size: CGFloat = 30
    var active = true
    var body: some View {
        Image(systemName: "flame.fill")
            .font(.system(size: size, weight: .bold))
            .foregroundStyle(active ? WColor.orange : WColor.wolf.opacity(0.5))
    }
}

private func streakText(_ n: Int) -> String { n == 1 ? "Tag Serie" : "Tage Serie" }

private struct NeedsOpen: View {
    var body: some View {
        VStack(spacing: 6) {
            Image(systemName: "leaf.fill").font(.system(size: 26, weight: .bold)).foregroundStyle(WColor.green)
            Text("Öffne better/vok einmal").font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(WColor.ink)
                .multilineTextAlignment(.center)
        }
    }
}

// MARK: - Widget „Serie & Tagesziel“

struct BVProgressView: View {
    @Environment(\.widgetFamily) private var family
    let entry: BVEntry

    private var s: BVWidgetSnapshot { entry.snap }
    private var streak: Int { s.streak(on: entry.date) }
    private var xp: Int { s.xp(on: entry.date) }
    private var progress: Double { Double(xp) / Double(s.goalClamped) }
    private var done: Bool { xp >= s.goalClamped }

    var body: some View {
        Group {
            if !s.hasData {
                switch family {
                case .accessoryCircular: Image(systemName: "flame")
                case .accessoryRectangular, .accessoryInline: Text("better/vok öffnen")
                default: NeedsOpen()
                }
            } else {
                switch family {
                case .systemSmall: small
                case .systemMedium: medium
                case .accessoryCircular: circular
                case .accessoryRectangular: rectangular
                case .accessoryInline: Text("Serie \(streak) · \(xp)/\(s.goalClamped) XP")
                default: small
                }
            }
        }
        .widgetURL(URL(string: "bettervok://learn"))
        .containerBackground(for: .widget) {
            if family == .systemSmall || family == .systemMedium { Color(.systemBackground) } else { Color.clear }
        }
    }

    private var small: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 5) {
                Flame(size: 22, active: streak > 0)
                Text("\(streak)").font(.system(size: 30, weight: .black, design: .rounded)).foregroundStyle(streak > 0 ? WColor.orange : WColor.wolf)
                    .minimumScaleFactor(0.6)
            }
            Text(streakText(streak)).font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(WColor.wolf)
            Spacer(minLength: 0)
            HStack(spacing: 8) {
                GoalRing(progress: progress, line: 6, tint: done ? WColor.green : WColor.blue).frame(width: 30, height: 30)
                VStack(alignment: .leading, spacing: 0) {
                    Text("\(xp)/\(s.goalClamped)").font(.system(size: 15, weight: .heavy, design: .rounded)).foregroundStyle(WColor.ink)
                    Text("XP heute").font(.system(size: 10, weight: .bold, design: .rounded)).foregroundStyle(WColor.wolf)
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }

    private var medium: some View {
        HStack(spacing: 14) {
            VStack(spacing: 2) {
                Flame(size: 38, active: streak > 0)
                Text("\(streak)").font(.system(size: 38, weight: .black, design: .rounded)).foregroundStyle(streak > 0 ? WColor.orange : WColor.wolf)
                Text(streakText(streak)).font(.system(size: 11, weight: .bold, design: .rounded)).foregroundStyle(WColor.wolf)
            }
            .frame(maxWidth: .infinity)
            ZStack {
                GoalRing(progress: progress, line: 10, tint: done ? WColor.green : WColor.blue)
                VStack(spacing: 0) {
                    Text("\(xp)").font(.system(size: 24, weight: .black, design: .rounded)).foregroundStyle(WColor.ink)
                    Text("von \(s.goalClamped) XP").font(.system(size: 10, weight: .bold, design: .rounded)).foregroundStyle(WColor.wolf)
                }
            }
            .frame(width: 92, height: 92)
            VStack(alignment: .leading, spacing: 6) {
                Text(done ? "Tagesziel geschafft" : (xp == 0 ? "Heute noch lernen" : "Fast geschafft"))
                    .font(.system(size: 13, weight: .heavy, design: .rounded)).foregroundStyle(done ? WColor.greenDark : WColor.ink)
                    .fixedSize(horizontal: false, vertical: true)
                if s.due > 0 {
                    Label("\(s.due) Wörter fällig", systemImage: "arrow.triangle.2.circlepath")
                        .font(.system(size: 11, weight: .bold, design: .rounded)).foregroundStyle(WColor.blue)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private var circular: some View {
        Gauge(value: min(1, progress)) {
            Image(systemName: "flame.fill")
        } currentValueLabel: {
            Text("\(streak)").font(.system(size: 17, weight: .black, design: .rounded))
        }
        .gaugeStyle(.accessoryCircularCapacity)
    }

    private var rectangular: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 4) {
                Image(systemName: "flame.fill")
                Text("\(streak) \(streakText(streak))").font(.system(size: 14, weight: .heavy, design: .rounded))
            }
            Gauge(value: min(1, progress)) { EmptyView() }.gaugeStyle(.accessoryLinearCapacity)
            Text("\(xp)/\(s.goalClamped) XP heute" + (s.due > 0 ? " · \(s.due) fällig" : "")).font(.system(size: 11, weight: .semibold, design: .rounded))
        }
    }
}

struct BVProgressWidget: Widget {
    let kind = "BVProgressWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: BVProvider()) { entry in
            BVProgressView(entry: entry)
        }
        .configurationDisplayName("Serie & Tagesziel")
        .description("Deine Lern-Serie und die XP von heute.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

// MARK: - Widget „Wörter üben“

struct BVReviewView: View {
    @Environment(\.widgetFamily) private var family
    let entry: BVEntry
    private var s: BVWidgetSnapshot { entry.snap }

    var body: some View {
        Group {
            if !s.hasData {
                switch family {
                case .accessoryRectangular: Text("better/vok öffnen")
                default: NeedsOpen()
                }
            } else if family == .accessoryRectangular {
                VStack(alignment: .leading, spacing: 2) {
                    Label("Wörter üben", systemImage: "arrow.triangle.2.circlepath").font(.system(size: 13, weight: .heavy, design: .rounded))
                    Text(s.due == 0 ? "Heute nichts fällig" : "\(s.due) Wörter sind fällig").font(.system(size: 12, weight: .semibold, design: .rounded))
                }
            } else {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Wörter üben").font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(WColor.wolf)
                    Spacer(minLength: 0)
                    Text(s.due == 0 ? "0" : "\(s.due)").font(.system(size: 46, weight: .black, design: .rounded))
                        .foregroundStyle(s.due == 0 ? WColor.greenDark : WColor.blue).minimumScaleFactor(0.6)
                    Text(s.due == 0 ? "nichts fällig – stark!" : (s.due == 1 ? "Wort ist fällig" : "Wörter sind fällig"))
                        .font(.system(size: 12, weight: .bold, design: .rounded)).foregroundStyle(WColor.ink)
                    Text(s.due == 0 ? "Lern etwas Neues" : "Tippen und wiederholen")
                        .font(.system(size: 11, weight: .semibold, design: .rounded)).foregroundStyle(WColor.wolf)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            }
        }
        .widgetURL(URL(string: s.due > 0 ? "bettervok://practice" : "bettervok://learn"))
        .containerBackground(for: .widget) {
            if family == .systemSmall { Color(.systemBackground) } else { Color.clear }
        }
    }
}

struct BVReviewWidget: Widget {
    let kind = "BVReviewWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: BVProvider()) { entry in
            BVReviewView(entry: entry)
        }
        .configurationDisplayName("Wörter üben")
        .description("Wie viele Wörter heute zum Wiederholen fällig sind.")
        .supportedFamilies([.systemSmall, .accessoryRectangular])
    }
}

@main
struct BetterVokWidgets: WidgetBundle {
    var body: some Widget {
        BVProgressWidget()
        BVReviewWidget()
    }
}
