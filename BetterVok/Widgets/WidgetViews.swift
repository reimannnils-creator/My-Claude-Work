import WidgetKit
import SwiftUI

// ============================================================================
// Widgets von better/vok (Home-Bildschirm und Sperrbildschirm), v7 im Wald-Look:
//   „Serie & Tagesziel“  – klein, mittel, groß, Sperrbildschirm rund/rechteckig/Zeile
//   „Wörter üben“         – klein, mittel, Sperrbildschirm rechteckig
//   „Serie als Zahl“      – klein (nur Zahl und Flamme auf einem Glühen in Flammenfarbe), Sperrbildschirm rund
//   „Tagesziel-Ring“      – klein und mittel (Ring um den Lernbegleiter)
//   „Woche“               – mittel (große Wochenreihe mit Flamme)
//   „Wörter-Tabelle“      – mittel und groß (Wort, Bedeutung, wie sicher es sitzt)
// Echte Flamme (grau, bis heute gelernt wurde) und der Lernbegleiter aus den Widget-Bildern (Widgets/Assets.xcassets),
// Wochenreihe Mo bis So, Tagesziel als Balken. Supervok: heller Grund mit Schimmer hinten und Glow unten, Abzeichen „SUPER“. Maxvok: schwarzer Grund mit sehr starkem Glow unten, Abzeichen „MAX“.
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

/// Stufe eines Widgets.
private enum PlanKind { case free, superPlan, max }

/// Farbwelt eines Widgets, je nach Stufe.
private struct Look {
    let kind: PlanKind
    let bg: Color
    let ink: Color
    let sub: Color
    let accent: Color
    let track: Color
    let edge: Color?
    let chipTop: Color
    let chipBottom: Color
    /// Schrift und Haken auf der Akzentfarbe
    var onAccent: Color { return kind == .max ? Color(hex: 0x03242A) : Color.white }

    static let frost = Color(hex: 0x1CAEF4)
    static let blue = Color.dyn(0x1CB0F6, 0x49C0F8)
    static let green = Color.dyn(0x46A302, 0x7ED321)

    static func of(_ s: BVWidgetSnapshot) -> Look {
        if s.isMax {
            // Maxvok: immer schwarz, Glow unten
            return Look(kind: .max, bg: Color(hex: 0x05060A), ink: Color(hex: 0xFFFFFF), sub: Color(hex: 0xA6B2CE),
                        accent: Color(hex: 0x38DDF2), track: Color(hex: 0x1A1F2E), edge: nil,
                        chipTop: Color(hex: 0x38DDF2), chipBottom: Color(hex: 0x7B4DFF))
        }
        if s.isSuper {
            // Supervok: immer hell, Schimmer hinten, Glow unten
            return Look(kind: .superPlan, bg: Color(hex: 0xFFFFFF), ink: Color(hex: 0x1B2257), sub: Color(hex: 0x6B72A6),
                        accent: Color(hex: 0xE8368F), track: Color(hex: 0xE7EAFB), edge: nil,
                        chipTop: Color(hex: 0xFF4FB8), chipBottom: Color(hex: 0x6B5BFF))
        }
        return Look(kind: .free, bg: .dyn(0xF3FAE9, 0x16231B), ink: .dyn(0x2F3B2C, 0xEAF5E3), sub: .dyn(0x6C7A66, 0xA9BBA2),
                    accent: Color(hex: 0x58CC02), track: .dyn(0xDCEBCB, 0x2C3E31), edge: nil,
                    chipTop: Color(hex: 0x58CC02), chipBottom: Color(hex: 0x46A302))
    }
}

private extension View {
    /// Supervok ist immer hell, Maxvok immer dunkel (auch die dynamischen Farben darin).
    @ViewBuilder func bvScheme(_ look: Look) -> some View {
        switch look.kind {
        case .max: self.environment(\.colorScheme, .dark)
        case .superPlan: self.environment(\.colorScheme, .light)
        case .free: self
        }
    }
}

/// Glühen der Flamme: Kern, Mitte, Tiefe.
private struct Heat {
    let core: Color
    let mid: Color
    let deep: Color

    static func of(_ s: BVWidgetSnapshot, on d: Date) -> Heat {
        switch s.flameImage(on: d) {
        case "w-flame-red": return Heat(core: Color(hex: 0xFF8A6B), mid: Color(hex: 0xFF3B30), deep: Color(hex: 0x7A1712))
        case "w-flame-magic": return Heat(core: Color(hex: 0xFF8AE6), mid: Color(hex: 0xB04DFF), deep: Color(hex: 0x3F1A80))
        case "w-flame-frost": return Heat(core: Color(hex: 0xA8E8FF), mid: Color(hex: 0x1CAEF4), deep: Color(hex: 0x0A4670))
        case "w-flame-off": return Heat(core: Color(hex: 0xC8B8AE), mid: Color(hex: 0x86746C), deep: Color(hex: 0x2B2422))
        default: return Heat(core: Color(hex: 0xFFC84A), mid: Color(hex: 0xFF8A1E), deep: Color(hex: 0xA83A0A))
        }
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
                .overlay(Image(systemName: "checkmark").font(.system(size: size * 0.5, weight: .black)).foregroundStyle(look.onAccent))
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

/// Weicher, flach gedrückter Lichtfleck (Position und Größe als Anteil des Widgets).
private struct GlowBlob: View {
    let color: Color
    let opacity: Double
    let x: CGFloat
    let y: CGFloat
    let w: CGFloat
    let h: CGFloat
    var plus = false

    var body: some View {
        GeometryReader { g in
            // Breite als Anteil der Breite, Höhe als Anteil der Höhe: breite Widgets bekommen so keinen doppelt so hohen Glow
            let d = g.size.width * w
            Circle()
                .fill(RadialGradient(colors: [color.opacity(opacity), color.opacity(opacity * 0.4), color.opacity(0.0)], center: .center, startRadius: 0, endRadius: d * 0.5))
                .frame(width: d, height: d)
                .scaleEffect(x: 1, y: g.size.height * h / d)
                .position(x: g.size.width * x, y: g.size.height * y)
                .blendMode(plus ? .plusLighter : .normal)
        }
    }
}

/// Hintergrund je Stufe. Gratis: ruhig. Supervok: hell mit Schimmer hinten und Glow unten. Maxvok: schwarz mit sehr starkem Glow unten.
/// Mit `heat` leuchtet der Glow in der Farbe der Flamme (Widget „Serie als Zahl“).
private struct WidgetGround: View {
    let look: Look
    var heat: Heat? = nil

    var body: some View {
        switch look.kind {
        case .max: maxGround
        case .superPlan: superGround
        case .free: freeGround
        }
    }

    @ViewBuilder private var freeGround: some View {
        if let h = heat {
            ZStack {
                LinearGradient(colors: [Color(hex: 0x2A140B), Color(hex: 0x120907)], startPoint: .top, endPoint: .bottom)
                GlowBlob(color: h.deep, opacity: 0.95, x: 0.5, y: 0.55, w: 1.9, h: 1.7, plus: true)
                GlowBlob(color: h.mid, opacity: 0.95, x: 0.5, y: 0.52, w: 1.3, h: 1.1, plus: true)
                GlowBlob(color: h.core, opacity: 0.75, x: 0.5, y: 0.45, w: 0.7, h: 0.6, plus: true)
            }
        } else {
            look.bg
        }
    }

    private var maxGround: some View {
        let a = heat?.mid ?? Color(hex: 0x38DDF2)
        let b = heat?.core ?? Color(hex: 0x7B4DFF)
        let c = heat?.mid ?? Color(hex: 0x8DE832)
        return ZStack {
            look.bg
            GlowBlob(color: a, opacity: 1.0, x: 0.5, y: 1.04, w: 2.1, h: 1.0, plus: true)
            GlowBlob(color: b, opacity: 0.85, x: 0.10, y: 1.0, w: 1.2, h: 0.7, plus: true)
            GlowBlob(color: c, opacity: 0.75, x: 0.92, y: 1.0, w: 1.1, h: 0.62, plus: true)
            GlowBlob(color: Color.white, opacity: 0.65, x: 0.5, y: 1.08, w: 0.9, h: 0.30, plus: true)
        }
    }

    private var superGround: some View {
        let a = heat?.mid ?? Color(hex: 0xFF4FB8)
        let b = heat?.core ?? Color(hex: 0x7B8CFF)
        let c = heat?.mid ?? Color(hex: 0xFFB86B)
        return ZStack {
            LinearGradient(colors: [Color(hex: 0xFFFFFF), Color(hex: 0xF4F0FF)], startPoint: .top, endPoint: .bottom)
            // Schimmer hinten: helles Licht oben rechts und ein schräger Streifen
            GlowBlob(color: Color.white, opacity: 1.0, x: 0.78, y: 0.14, w: 1.5, h: 1.1)
            GeometryReader { g in
                Rectangle()
                    .fill(LinearGradient(colors: [Color.white.opacity(0.0), Color.white.opacity(0.95), Color.white.opacity(0.0)], startPoint: .leading, endPoint: .trailing))
                    .frame(width: g.size.width * 0.26, height: g.size.height * 1.9)
                    .rotationEffect(.degrees(24))
                    .position(x: g.size.width * 0.58, y: g.size.height * 0.30)
                    .blur(radius: 5)
            }
            // Glow unten
            GlowBlob(color: a, opacity: 0.62, x: 0.5, y: 1.04, w: 1.9, h: 0.80)
            GlowBlob(color: b, opacity: 0.50, x: 0.08, y: 1.0, w: 1.1, h: 0.55)
            GlowBlob(color: c, opacity: 0.45, x: 0.94, y: 1.0, w: 1.0, h: 0.50)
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
        .bvScheme(look)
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
        .bvScheme(look)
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

// MARK: - Widget „Serie als Zahl“ (nur Zahl und Flamme auf Flammen-Glow)

struct BVStreakNumberView: View {
    @Environment(\.widgetFamily) private var systemFamily
    @Environment(\.bvFamilyOverride) private var forcedFamily
    private var family: WidgetFamily { return forcedFamily ?? systemFamily }
    let entry: BVEntry
    private var s: BVWidgetSnapshot { entry.snap }
    private var look: Look { Look.of(s) }
    private var streak: Int { s.streak(on: entry.date) }
    private var heat: Heat { Heat.of(s, on: entry.date) }
    /// Auf dem dunklen Flammen-Grund (Gratis, Max) weiß, auf dem hellen Super-Grund dunkel.
    private var ink: Color { return look.kind == .superPlan ? look.ink : Color.white }

    var body: some View {
        Group {
            if !s.hasData {
                switch family {
                case .accessoryCircular: Image("w-flame-mono").resizable().renderingMode(.template).scaledToFit().padding(6)
                default: NeedsOpen(look: look)
                }
            } else if family == .accessoryCircular {
                ZStack {
                    AccessoryWidgetBackground()
                    VStack(spacing: -2) {
                        Image("w-flame-mono").resizable().renderingMode(.template).scaledToFit().frame(width: 16, height: 16)
                        Text("\(streak)").font(rounded(22, .black)).minimumScaleFactor(0.6)
                    }
                }
            } else {
                VStack(spacing: -2) {
                    Art(name: s.flameImage(on: entry.date)).frame(width: 64, height: 64)
                    Text("\(streak)")
                        .font(rounded(streak >= 100 ? 54 : 66, .black))
                        .foregroundStyle(ink)
                        .lineLimit(1).minimumScaleFactor(0.5)
                        .shadow(color: heat.deep.opacity(look.kind == .superPlan ? 0.0 : 0.6), radius: 6, y: 2)
                    Text(streakText(streak)).font(rounded(12, .heavy)).foregroundStyle(ink.opacity(0.85))
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .bvScheme(look)
        .widgetURL(URL(string: "bettervok://learn"))
        .containerBackground(for: .widget) {
            if family == .accessoryCircular { Color.clear } else { WidgetGround(look: look, heat: heat) }
        }
    }
}

struct BVStreakNumberWidget: Widget {
    let kind = "BVStreakNumberWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: BVProvider()) { entry in
            BVStreakNumberView(entry: entry)
        }
        .configurationDisplayName("Serie als Zahl")
        .description("Nur deine Serie und die Flamme, auf einem Glühen in der Farbe deiner Flamme.")
        .supportedFamilies([.systemSmall, .accessoryCircular])
    }
}

// MARK: - Widget „Tagesziel-Ring“ (Ring um den Lernbegleiter)

private struct GoalRing: View {
    let progress: Double
    let look: Look
    var lineWidth: CGFloat = 10
    var done = false

    var body: some View {
        ZStack {
            Circle().stroke(look.track, lineWidth: lineWidth)
            Circle()
                .trim(from: 0, to: CGFloat(max(0.02, min(1, progress))))
                .stroke(done ? Look.green : look.accent, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
                .rotationEffect(.degrees(-90))
        }
    }
}

struct BVRingView: View {
    @Environment(\.widgetFamily) private var systemFamily
    @Environment(\.bvFamilyOverride) private var forcedFamily
    private var family: WidgetFamily { return forcedFamily ?? systemFamily }
    let entry: BVEntry
    private var s: BVWidgetSnapshot { entry.snap }
    private var look: Look { Look.of(s) }
    private var xp: Int { s.xp(on: entry.date) }
    private var progress: Double { Double(xp) / Double(s.goalClamped) }
    private var done: Bool { xp >= s.goalClamped }
    private var streak: Int { s.streak(on: entry.date) }

    var body: some View {
        Group {
            if !s.hasData {
                NeedsOpen(look: look)
            } else if family == .systemMedium {
                medium
            } else {
                small
            }
        }
        .bvScheme(look)
        .widgetURL(URL(string: "bettervok://learn"))
        .containerBackground(for: .widget) { WidgetGround(look: look) }
    }

    private var small: some View {
        VStack(spacing: 4) {
            ZStack {
                GoalRing(progress: progress, look: look, lineWidth: 11, done: done)
                Art(name: s.companionImage(on: entry.date)).padding(15)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            Text(done ? "Ziel geschafft" : "\(xp)/\(s.goalClamped) XP")
                .font(rounded(13, .heavy)).foregroundStyle(done ? Look.green : look.ink)
        }
    }

    private var medium: some View {
        HStack(spacing: 16) {
            ZStack {
                GoalRing(progress: progress, look: look, lineWidth: 12, done: done)
                Art(name: s.companionImage(on: entry.date)).padding(18)
            }
            .frame(width: 118, height: 118)
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text("Tagesziel").font(rounded(13, .heavy)).foregroundStyle(look.sub)
                    Spacer(minLength: 0)
                    PlanChip(snap: s, look: look, size: 10)
                }
                HStack(alignment: .firstTextBaseline, spacing: 4) {
                    Text("\(xp)").font(rounded(44, .black)).foregroundStyle(done ? Look.green : look.ink)
                    Text("/ \(s.goalClamped) XP").font(rounded(15, .heavy)).foregroundStyle(look.sub)
                }
                HStack(spacing: 6) {
                    Art(name: s.flameImage(on: entry.date)).frame(width: 22, height: 22)
                    Text("\(streak) \(streakText(streak))").font(rounded(13, .heavy)).foregroundStyle(look.ink)
                }
                Text(done ? "Stark. Für heute reicht es." : "Noch \(max(0, s.goalClamped - xp)) XP bis zum Ziel")
                    .font(rounded(12, .semibold)).foregroundStyle(look.sub).lineLimit(1).minimumScaleFactor(0.8)
            }
        }
    }
}

struct BVRingWidget: Widget {
    let kind = "BVRingWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: BVProvider()) { entry in
            BVRingView(entry: entry)
        }
        .configurationDisplayName("Tagesziel-Ring")
        .description("Ein Ring um deinen Lernbegleiter zeigt, wie weit dein Tagesziel ist.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// MARK: - Widget „Woche“ (große Wochenreihe)

struct BVWeekView: View {
    @Environment(\.widgetFamily) private var systemFamily
    @Environment(\.bvFamilyOverride) private var forcedFamily
    private var family: WidgetFamily { return forcedFamily ?? systemFamily }
    let entry: BVEntry
    private var s: BVWidgetSnapshot { entry.snap }
    private var look: Look { Look.of(s) }
    private var streak: Int { s.streak(on: entry.date) }
    private var week: [BVWidgetSnapshot.Day] { s.week(on: entry.date) }
    private var learnedCount: Int { week.filter { $0.state == .learned }.count }

    var body: some View {
        Group {
            if !s.hasData {
                NeedsOpen(look: look)
            } else {
                VStack(alignment: .leading, spacing: 10) {
                    HStack(spacing: 8) {
                        Art(name: s.flameImage(on: entry.date)).frame(width: 40, height: 40)
                        VStack(alignment: .leading, spacing: -2) {
                            Text("\(streak)").font(rounded(30, .black)).foregroundStyle(look.ink)
                            Text(streakText(streak)).font(rounded(11, .bold)).foregroundStyle(look.sub)
                        }
                        Spacer(minLength: 0)
                        VStack(alignment: .trailing, spacing: 3) {
                            PlanChip(snap: s, look: look, size: 10)
                            Text("\(learnedCount) von 7 Tagen").font(rounded(12, .heavy)).foregroundStyle(look.ink)
                        }
                    }
                    DayDots(days: week, look: look, size: 30, labels: true, spread: true)
                }
            }
        }
        .bvScheme(look)
        .widgetURL(URL(string: "bettervok://learn"))
        .containerBackground(for: .widget) { WidgetGround(look: look) }
    }
}

struct BVWeekWidget: Widget {
    let kind = "BVWeekWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: BVProvider()) { entry in
            BVWeekView(entry: entry)
        }
        .configurationDisplayName("Woche")
        .description("Deine Woche von Montag bis Sonntag und die Serie, ganz groß.")
        .supportedFamilies([.systemMedium])
    }
}

// MARK: - Widget „Wörter-Tabelle“

private struct StrengthPips: View {
    let level: Int          // 0 schwach … 3 sitzt
    let look: Look

    private var color: Color {
        switch level {
        case 0: return Color(hex: 0xFF4B4B)
        case 1: return Color(hex: 0xFF9600)
        case 2: return Color(hex: 0x1CB0F6)
        default: return Look.green
        }
    }

    var body: some View {
        HStack(spacing: 2.5) {
            ForEach(0..<3, id: \.self) { i in
                Capsule().fill(i < max(1, level) ? color : look.track)
                    .frame(width: 7, height: 10)
            }
        }
    }
}

struct BVWordsView: View {
    @Environment(\.widgetFamily) private var systemFamily
    @Environment(\.bvFamilyOverride) private var forcedFamily
    private var family: WidgetFamily { return forcedFamily ?? systemFamily }
    let entry: BVEntry
    private var s: BVWidgetSnapshot { entry.snap }
    private var look: Look { Look.of(s) }

    private var rowCount: Int { return family == .systemLarge ? 7 : 3 }
    private var rows: [BVWidgetWord] { return Array(s.words.prefix(rowCount)) }

    var body: some View {
        Group {
            if !s.hasData {
                NeedsOpen(look: look)
            } else {
                VStack(alignment: .leading, spacing: family == .systemLarge ? 8 : 5) {
                    HStack {
                        Text("Wörter zum Üben").font(rounded(family == .systemLarge ? 17 : 14, .heavy)).foregroundStyle(look.ink)
                        Spacer(minLength: 0)
                        if s.due > 0 {
                            Text("\(s.due) fällig").font(rounded(12, .heavy)).foregroundStyle(Look.blue)
                        }
                        PlanChip(snap: s, look: look, size: 10)
                    }
                    if rows.isEmpty {
                        emptyState
                    } else {
                        VStack(spacing: 0) {
                            ForEach(Array(rows.enumerated()), id: \.element.id) { i, w in
                                row(w)
                                if i < rows.count - 1 { Rectangle().fill(look.track).frame(height: 1) }
                            }
                        }
                        .padding(.horizontal, 10)
                        .padding(.vertical, 4)
                        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(look.kind == .max ? Color.white.opacity(0.06) : Color.white.opacity(look.kind == .superPlan ? 0.7 : 0.45)))
                        Spacer(minLength: 0)
                        if family == .systemLarge {
                            Text("Tippen und die schwachen Wörter üben").font(rounded(12, .semibold)).foregroundStyle(look.sub)
                        }
                    }
                }
            }
        }
        .bvScheme(look)
        .widgetURL(URL(string: s.due > 0 || !rows.isEmpty ? "bettervok://practice" : "bettervok://learn"))
        .containerBackground(for: .widget) { WidgetGround(look: look) }
    }

    private func row(_ w: BVWidgetWord) -> some View {
        HStack(spacing: 8) {
            Text(w.a).font(rounded(family == .systemLarge ? 16 : 14, .heavy)).foregroundStyle(look.ink).lineLimit(1).minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity, alignment: .leading)
            Text(w.b).font(rounded(family == .systemLarge ? 15 : 13, .semibold)).foregroundStyle(look.sub).lineLimit(1).minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity, alignment: .leading)
            StrengthPips(level: w.s, look: look)
        }
        .frame(height: family == .systemLarge ? 40 : 26)
    }

    private var emptyState: some View {
        HStack(spacing: 12) {
            Art(name: s.companionImage(mood: "cheer")).frame(width: 70, height: 70)
            Text("Nichts Schwaches. Alles sitzt.").font(rounded(15, .heavy)).foregroundStyle(look.ink)
            Spacer(minLength: 0)
        }
        .frame(maxHeight: .infinity)
    }
}

struct BVWordsWidget: Widget {
    let kind = "BVWordsWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: BVProvider()) { entry in
            BVWordsView(entry: entry)
        }
        .configurationDisplayName("Wörter-Tabelle")
        .description("Deine schwächsten und fälligen Wörter als Tabelle: Wort, Bedeutung und wie sicher es sitzt.")
        .supportedFamilies([.systemMedium, .systemLarge])
    }
}

// MARK: - Rahmen für Vorschauen in der App

/// Zeichnet Hintergrund, Rand und Rundung wie ein echtes Widget (nur für Screenshots im Simulator, -BVShot crop-widgets-*).
/// Mit `glowDate` bekommt das Widget den Flammen-Glow wie „Serie als Zahl“.
struct BVWidgetFrame<Content: View>: View {
    let snap: BVWidgetSnapshot
    let width: CGFloat
    let height: CGFloat
    var glowDate: Date? = nil
    @ViewBuilder var content: () -> Content

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 24, style: .continuous)
        let look = Look.of(snap)
        content()
            .padding(16)
            .frame(width: width, height: height)
            .background(WidgetGround(look: look, heat: glowDate.map { Heat.of(snap, on: $0) }))
            .containerShape(shape)
            .clipShape(shape)
            .bvScheme(look)
    }
}
