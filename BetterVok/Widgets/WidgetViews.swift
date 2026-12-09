import WidgetKit
import SwiftUI

// ============================================================================
// Widgets von better/vok (Home-Bildschirm und Sperrbildschirm), v7 im Wald-Look:
//   „Serie & Tagesziel“  – klein, mittel, groß, Sperrbildschirm rund/rechteckig/Zeile
//   „Wörter üben“         – klein, mittel, Sperrbildschirm rechteckig
// Echte Flamme (grau, bis heute gelernt wurde) und der Lernbegleiter aus den Widget-Bildern (Widgets/Assets.xcassets),
// Wochenreihe Mo bis So, Tagesziel als Balken. Supervok: Mint mit Rand und Abzeichen „SUPER“. Maxvok: Gold mit Rand und „MAX“.
// Die Zahlen kommen aus Shared/WidgetSnapshot.swift (Schlüsselbund-Bereich, den die App nach jedem Speichern füllt).
// Tippen öffnet die App (bettervok://learn bzw. bettervok://practice).
// Die Bilder stammen aus tools/art/icons_v11.py (build_widgets), nicht aus einem KI-Bildmodell.
// ============================================================================

// MARK: - Größe von außen vorgeben (nur für die Vorschau in der App; im echten Widget bleibt der Wert leer und das System entscheidet)

private struct BVFamilyOverrideKey: EnvironmentKey {
    static let defaultValue: WidgetFamily? = nil
}

extension EnvironmentValues {
    var bvFamilyOverride: WidgetFamily? {
        get { self[BVFamilyOverrideKey.self] }
        set { self[BVFamilyOverrideKey.self] = newValue }
    }
}

// MARK: - Farben

private extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255)
    }

    /// Hell- und Dunkelfarbe in einem.
    static func dyn(_ light: UInt32, _ dark: UInt32) -> Color {
        return Color(UIColor { t in
            let h = t.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: CGFloat((h >> 16) & 0xFF) / 255, green: CGFloat((h >> 8) & 0xFF) / 255, blue: CGFloat(h & 0xFF) / 255, alpha: 1)
        })
    }
}

/// Farbwelt eines Widgets, je nach Stufe.
private struct Look {
    let bg: Color
    let ink: Color
    let sub: Color
    let accent: Color
    let track: Color
    let edge: Color?
    let chipTop: Color
    let chipBottom: Color

    static let frost = Color(hex: 0x1CAEF4)
    static let blue = Color.dyn(0x1CB0F6, 0x49C0F8)
    static let green = Color.dyn(0x46A302, 0x7ED321)

    static func of(_ s: BVWidgetSnapshot) -> Look {
        if s.isMax {
            return Look(bg: .dyn(0xFFF3D6, 0x2A1F3D), ink: .dyn(0x4A2B7A, 0xFFF1CC), sub: .dyn(0x8A6A9E, 0xCDB6E6),
                        accent: .dyn(0xF5B323, 0xFFD25A), track: .dyn(0xF6E0A8, 0x43335E), edge: Color(hex: 0xF5B323),
                        chipTop: Color(hex: 0x6A45CE), chipBottom: Color(hex: 0xFF7B55))
        }
        if s.isSuper {
            return Look(bg: .dyn(0xE6F8F1, 0x102A2A), ink: .dyn(0x1D3A3D, 0xE4F7F4), sub: .dyn(0x5A7C80, 0x9CC4C4),
                        accent: .dyn(0x1BB98F, 0x3DD6AB), track: .dyn(0xCDEDE3, 0x1C3F3E), edge: Color(hex: 0x1BB98F),
                        chipTop: Color(hex: 0x46DB7E), chipBottom: Color(hex: 0x1989CB))
        }
        return Look(bg: .dyn(0xF3FAE9, 0x16231B), ink: .dyn(0x2F3B2C, 0xEAF5E3), sub: .dyn(0x6C7A66, 0xA9BBA2),
                    accent: Color(hex: 0x58CC02), track: .dyn(0xDCEBCB, 0x2C3E31), edge: nil,
                    chipTop: Color(hex: 0x58CC02), chipBottom: Color(hex: 0x46A302))
    }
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

private func streakText(_ n: Int) -> String { n == 1 ? "Tag Serie" : "Tage Serie" }

private func rounded(_ size: CGFloat, _ weight: Font.Weight = .bold) -> Font {
    return .system(size: size, weight: weight, design: .rounded)
}

/// Bild aus dem Widget-Katalog.
private struct Art: View {
    let name: String
    var body: some View {
        Image(name).resizable().scaledToFit()
    }
}

/// Abzeichen „SUPER“ / „MAX“ (nichts bei Gratis).
private struct PlanChip: View {
    let snap: BVWidgetSnapshot
    let look: Look
    var size: CGFloat = 10

    var body: some View {
        if snap.isSuper || snap.isMax {
            Text(snap.isMax ? "MAX" : "SUPER")
                .font(rounded(size, .black))
                .tracking(0.5)
                .foregroundStyle(Color.white)
                .padding(.horizontal, size * 0.6)
                .padding(.vertical, size * 0.22)
                .background(Capsule().fill(LinearGradient(colors: [look.chipTop, look.chipBottom], startPoint: .leading, endPoint: .trailing)))
        }
    }
}

/// Tagesziel als Balken.
private struct GoalBar: View {
    let progress: Double
    let look: Look
    var height: CGFloat = 8
    var done = false

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .leading) {
                Capsule().fill(look.track)
                Capsule().fill(done ? Look.green : look.accent)
                    .frame(width: max(height, geo.size.width * CGFloat(max(0, min(1, progress)))))
            }
        }
        .frame(height: height)
    }
}

/// Wochenreihe Mo bis So.
private struct DayDots: View {
    let days: [BVWidgetSnapshot.Day]
    let look: Look
    var size: CGFloat = 20
    var labels = true
    var spread = false

    var body: some View {
        HStack(spacing: spread ? 0 : max(3, size * 0.22)) {
            ForEach(days) { d in
                VStack(spacing: 3) {
                    if labels {
                        Text(d.label)
                            .font(rounded(max(9, size * 0.42), d.isToday ? .black : .bold))
                            .foregroundStyle(d.isToday ? look.ink : look.sub)
                    }
                    dot(d)
                }
                .frame(maxWidth: spread ? .infinity : nil)
            }
        }
    }

    @ViewBuilder private func dot(_ d: BVWidgetSnapshot.Day) -> some View {
        switch d.state {
        case .learned:
            Circle().fill(look.accent)
                .frame(width: size, height: size)
                .overlay(Image(systemName: "checkmark").font(.system(size: size * 0.5, weight: .black)).foregroundStyle(Color.white))
        case .frozen:
            Circle().fill(Look.frost)
                .frame(width: size, height: size)
                .overlay(Image(systemName: "snowflake").font(.system(size: size * 0.5, weight: .bold)).foregroundStyle(Color.white))
        case .open:
            Circle().strokeBorder(look.accent, lineWidth: max(2, size * 0.12))
                .frame(width: size, height: size)
        case .future:
            Circle().fill(look.track).frame(width: size, height: size)
        case .missed:
            Circle().fill(look.track.opacity(0.55)).frame(width: size, height: size)
        }
    }
}

private struct NeedsOpen: View {
    let look: Look
    var body: some View {
        VStack(spacing: 6) {
            Art(name: "w-piks-happy").frame(width: 58, height: 58)
            Text("Öffne better/vok einmal").font(rounded(13, .bold)).foregroundStyle(look.ink)
                .multilineTextAlignment(.center)
        }
    }
}

/// Hintergrund mit Rand für Supervok und Maxvok.
private struct WidgetGround: View {
    let look: Look
    var body: some View {
        ZStack {
            look.bg
            if let e = look.edge {
                ContainerRelativeShape().strokeBorder(e, lineWidth: 3)
            }
        }
    }
}

// MARK: - Widget „Serie & Tagesziel“

struct BVProgressView: View {
    @Environment(\.widgetFamily) private var systemFamily
    @Environment(\.bvFamilyOverride) private var forcedFamily
    private var family: WidgetFamily { return forcedFamily ?? systemFamily }
    let entry: BVEntry

    private var s: BVWidgetSnapshot { entry.snap }
    private var look: Look { Look.of(s) }
    private var streak: Int { s.streak(on: entry.date) }
    private var xp: Int { s.xp(on: entry.date) }
    private var progress: Double { Double(xp) / Double(s.goalClamped) }
    private var done: Bool { xp >= s.goalClamped }
    private var week: [BVWidgetSnapshot.Day] { s.week(on: entry.date) }
    private var flame: String { s.flameImage(on: entry.date) }
    private var isHome: Bool { family == .systemSmall || family == .systemMedium || family == .systemLarge }

    var body: some View {
        Group {
            if !s.hasData {
                switch family {
                case .accessoryCircular: Image("w-flame-mono").resizable().renderingMode(.template).scaledToFit().padding(6)
                case .accessoryRectangular, .accessoryInline: Text("better/vok öffnen")
                default: NeedsOpen(look: look)
                }
            } else {
                switch family {
                case .systemSmall: small
                case .systemMedium: medium
                case .systemLarge: large
                case .accessoryCircular: circular
                case .accessoryRectangular: rectangular
                case .accessoryInline: Text("Serie \(streak) · \(xp)/\(s.goalClamped) XP")
                default: small
                }
            }
        }
        .widgetURL(URL(string: "bettervok://learn"))
        .containerBackground(for: .widget) {
            if isHome { WidgetGround(look: look) } else { Color.clear }
        }
    }

    // klein: Flamme und Serie, Wochenreihe, Tagesziel
    private var small: some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack(spacing: 4) {
                Art(name: flame).frame(width: 36, height: 36)
                Text("\(streak)").font(rounded(34, .black)).foregroundStyle(streak > 0 && s.learnedToday(entry.date) ? look.ink : look.sub)
                    .lineLimit(1).minimumScaleFactor(0.5)
                Spacer(minLength: 0)
            }
            HStack(spacing: 4) {
                Text(streakText(streak)).font(rounded(11, .bold)).foregroundStyle(look.sub).lineLimit(1)
                Spacer(minLength: 0)
                PlanChip(snap: s, look: look, size: 9)
            }
            Spacer(minLength: 0)
            DayDots(days: week, look: look, size: 14, labels: false, spread: true)
            GoalBar(progress: progress, look: look, height: 8, done: done)
            Text("\(xp)/\(s.goalClamped) XP heute").font(rounded(11, .heavy)).foregroundStyle(done ? Look.green : look.ink)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }

    // mittel: Begleiter links, rechts Serie, Wochenreihe und Tagesziel
    private var medium: some View {
        HStack(spacing: 12) {
            Art(name: s.companionImage(on: entry.date)).frame(width: 96, height: 96)
            VStack(alignment: .leading, spacing: 7) {
                HStack(spacing: 6) {
                    Art(name: flame).frame(width: 38, height: 38)
                    VStack(alignment: .leading, spacing: -2) {
                        Text("\(streak)").font(rounded(32, .black)).foregroundStyle(look.ink).lineLimit(1).minimumScaleFactor(0.6)
                        Text(streakText(streak)).font(rounded(11, .bold)).foregroundStyle(look.sub)
                    }
                    Spacer(minLength: 0)
                    PlanChip(snap: s, look: look, size: 10)
                }
                DayDots(days: week, look: look, size: 21, labels: true, spread: true)
                HStack(spacing: 8) {
                    GoalBar(progress: progress, look: look, height: 9, done: done)
                    Text("\(xp)/\(s.goalClamped) XP").font(rounded(12, .heavy)).foregroundStyle(done ? Look.green : look.ink).fixedSize()
                }
            }
        }
    }

    // groß: Gruß, Begleiter und Flamme, Wochenreihe, Tagesziel, drei Zahlen
    private var large: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text(s.name.isEmpty ? "better/vok" : "Hallo, \(s.name)").font(rounded(17, .heavy)).foregroundStyle(look.ink).lineLimit(1)
                Spacer(minLength: 0)
                PlanChip(snap: s, look: look, size: 11)
            }
            HStack(spacing: 0) {
                Art(name: s.companionImage(on: entry.date)).frame(width: 124, height: 124)
                Spacer(minLength: 8)
                VStack(alignment: .center, spacing: 0) {
                    Art(name: flame).frame(width: 66, height: 66)
                    Text("\(streak)").font(rounded(52, .black)).foregroundStyle(look.ink).lineLimit(1).minimumScaleFactor(0.5)
                    Text(streakText(streak)).font(rounded(14, .bold)).foregroundStyle(look.sub)
                }
                Spacer(minLength: 8)
            }
            DayDots(days: week, look: look, size: 30, labels: true, spread: true)
            VStack(alignment: .leading, spacing: 5) {
                GoalBar(progress: progress, look: look, height: 12, done: done)
                Text(done ? "Tagesziel geschafft: \(xp) XP" : "\(xp) von \(s.goalClamped) XP heute")
                    .font(rounded(13, .heavy)).foregroundStyle(done ? Look.green : look.ink)
            }
            HStack(spacing: 8) {
                statChip(image: "w-heart", text: s.unlimitedHearts ? "∞" : "\(s.hearts)")
                statChip(image: "w-mushroom", text: "\(s.pilze)")
                if s.due > 0 {
                    statChip(image: nil, symbol: "arrow.triangle.2.circlepath", text: "\(s.due) fällig", tint: Look.blue)
                } else {
                    statChip(image: "w-xp", text: "Stufe \(s.level)")
                }
            }
        }
    }

    private func statChip(image: String?, symbol: String? = nil, text: String, tint: Color? = nil) -> some View {
        HStack(spacing: 4) {
            if let sym = symbol {
                Image(systemName: sym).font(.system(size: 13, weight: .heavy)).foregroundStyle(tint ?? look.ink).frame(width: 18, height: 18)
            } else if let img = image {
                Art(name: img).frame(width: 18, height: 18)
            }
            Text(text).font(rounded(13, .heavy)).foregroundStyle(look.ink).lineLimit(1).minimumScaleFactor(0.7)
        }
        .padding(.horizontal, 9)
        .frame(height: 30)
        .background(Capsule().fill(look.track))
    }

    private var circular: some View {
        Gauge(value: min(1, progress)) {
            Image("w-flame-mono").resizable().renderingMode(.template).scaledToFit()
        } currentValueLabel: {
            Text("\(streak)").font(rounded(17, .black))
        }
        .gaugeStyle(.accessoryCircularCapacity)
    }

    private var rectangular: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 4) {
                Image("w-flame-mono").resizable().renderingMode(.template).scaledToFit().frame(width: 15, height: 15)
                Text("\(streak) \(streakText(streak))").font(rounded(14, .heavy))
            }
            Gauge(value: min(1, progress)) { EmptyView() }.gaugeStyle(.accessoryLinearCapacity)
            Text("\(xp)/\(s.goalClamped) XP heute" + (s.due > 0 ? " · \(s.due) fällig" : "")).font(rounded(11, .semibold))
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
        .description("Deine Flamme, die Woche und die XP von heute, mit deinem Lernbegleiter.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

// MARK: - Widget „Wörter üben“

struct BVReviewView: View {
    @Environment(\.widgetFamily) private var systemFamily
    @Environment(\.bvFamilyOverride) private var forcedFamily
    private var family: WidgetFamily { return forcedFamily ?? systemFamily }
    let entry: BVEntry
    private var s: BVWidgetSnapshot { entry.snap }
    private var look: Look { Look.of(s) }
    private var due: Int { s.due }

    /// Begleiter: nichts fällig = jubelt, viel fällig = schaut besorgt, sonst froh.
    private var mascot: String {
        return s.companionImage(mood: due == 0 ? "cheer" : (due > 12 ? "sad" : "happy"))
    }

    private var numberColor: Color { due == 0 ? Look.green : Look.blue }

    var body: some View {
        Group {
            if !s.hasData {
                switch family {
                case .accessoryRectangular: Text("better/vok öffnen")
                default: NeedsOpen(look: look)
                }
            } else {
                switch family {
                case .accessoryRectangular: rectangular
                case .systemMedium: medium
                default: small
                }
            }
        }
        .widgetURL(URL(string: due > 0 ? "bettervok://practice" : "bettervok://learn"))
        .containerBackground(for: .widget) {
            if family == .systemSmall || family == .systemMedium { WidgetGround(look: look) } else { Color.clear }
        }
    }

    private var small: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 4) {
                Text("Wörter üben").font(rounded(12, .heavy)).foregroundStyle(look.sub).lineLimit(1)
                Spacer(minLength: 0)
                PlanChip(snap: s, look: look, size: 9)
            }
            Spacer(minLength: 0)
            HStack(alignment: .bottom, spacing: 4) {
                VStack(alignment: .leading, spacing: 0) {
                    Text("\(due)").font(rounded(46, .black)).foregroundStyle(numberColor).lineLimit(1).minimumScaleFactor(0.6)
                    Text(due == 0 ? "nichts fällig" : (due == 1 ? "Wort fällig" : "Wörter fällig"))
                        .font(rounded(12, .heavy)).foregroundStyle(look.ink).lineLimit(1).minimumScaleFactor(0.7)
                }
                Spacer(minLength: 0)
                Art(name: mascot).frame(width: 62, height: 62)
            }
            Text(due == 0 ? "Lern etwas Neues" : "Tippen und wiederholen")
                .font(rounded(11, .semibold)).foregroundStyle(look.sub).lineLimit(1)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }

    private var medium: some View {
        HStack(spacing: 14) {
            Art(name: mascot).frame(width: 104, height: 104)
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text("Wörter üben").font(rounded(13, .heavy)).foregroundStyle(look.sub)
                    Spacer(minLength: 0)
                    PlanChip(snap: s, look: look, size: 10)
                }
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text("\(due)").font(rounded(48, .black)).foregroundStyle(numberColor).lineLimit(1).minimumScaleFactor(0.6)
                    Text(due == 0 ? "nichts fällig" : (due == 1 ? "Wort fällig" : "Wörter fällig"))
                        .font(rounded(14, .heavy)).foregroundStyle(look.ink)
                }
                Text(due == 0 ? "Alles wiederholt. Lern etwas Neues." : "Heute wiederholen, dann bleibt es hängen.")
                    .font(rounded(12, .semibold)).foregroundStyle(look.sub).fixedSize(horizontal: false, vertical: true)
                Text(due == 0 ? "Weiter lernen" : "Jetzt üben")
                    .font(rounded(13, .black))
                    .foregroundStyle(Color.white)
                    .padding(.horizontal, 14)
                    .frame(height: 28)
                    .background(Capsule().fill(due == 0 ? look.accent : Look.blue))
            }
        }
    }

    private var rectangular: some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 4) {
                Image(systemName: "arrow.triangle.2.circlepath")
                Text("Wörter üben").font(rounded(13, .heavy))
            }
            Text(due == 0 ? "Heute nichts fällig" : "\(due) Wörter sind fällig").font(rounded(12, .semibold))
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
        .description("Wie viele Wörter heute zum Wiederholen fällig sind, mit deinem Lernbegleiter.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

// MARK: - Rahmen für Vorschauen in der App

/// Zeichnet Hintergrund, Rand und Rundung wie ein echtes Widget (nur für Screenshots im Simulator, -BVShot crop-widgets-*).
struct BVWidgetFrame<Content: View>: View {
    let snap: BVWidgetSnapshot
    let width: CGFloat
    let height: CGFloat
    @ViewBuilder var content: () -> Content

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 24, style: .continuous)
        content()
            .padding(16)
            .frame(width: width, height: height)
            .background(WidgetGround(look: Look.of(snap)))
            .containerShape(shape)
            .clipShape(shape)
    }
}
