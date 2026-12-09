#if BV_WIDGET_PREVIEW
import SwiftUI
import WidgetKit

// ============================================================================
// Nur für Simulator-Screenshots (Workflow bettervok-shots bindet Widgets/WidgetViews.swift und die Widget-Bilder dafür
// in die App ein und setzt die Bedingung BV_WIDGET_PREVIEW). Zeigt die Widgets im Look der Stufen nebeneinander:
//   -BVShot crop-widgets-free | crop-widgets-super | crop-widgets-max      (klein und mittel)
//   -BVShot crop-widgets-free-b | crop-widgets-super-b | crop-widgets-max-b  (Sperrbildschirm und groß)
//   -BVShot crop-widgets-free-c | crop-widgets-super-c | crop-widgets-max-c  (Zahl mit Glow, Ring, Woche, Wörter-Tabelle)
// Fester Tag: Donnerstag, 10. Dezember 2026. Mo und Di gelernt, Mi vom Winterschlaf gerettet, Do gelernt.
// ============================================================================

@MainActor struct WidgetPreviewPage: View {
    let plan: String

    private var second: Bool { return plan.hasSuffix("-b") }
    private var third: Bool { return plan.hasSuffix("-c") }
    private var planKey: String { return (second || third) ? String(plan.dropLast(2)) : plan }

    private var cal: Calendar {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone.current
        return c
    }

    private func day(_ d: Int, hour: Int = 12) -> Date {
        return cal.date(from: DateComponents(year: 2026, month: 12, day: d, hour: hour)) ?? Date()
    }

    private func key(_ d: Int) -> String { return BVWidgetSnapshot.key(day(d)) }

    private func snapshot(companion: String, flame: String, streak: Int, xp: Int, due: Int) -> BVWidgetSnapshot {
        var s = BVWidgetSnapshot()
        s.hasData = true
        s.name = "Mia"
        s.streak = streak
        s.xpToday = xp
        s.goal = 20
        s.due = due
        s.level = 7
        s.hearts = 5
        s.today = key(10)
        s.lastLearned = xp > 0 ? key(10) : key(9)
        s.written = day(10)
        s.plan = planKey
        s.companion = companion
        s.pilze = 42
        s.flame = flame
        s.learnedDays = xp > 0 ? [key(7), key(8), key(10)] : [key(7), key(8)]
        s.frozenDays = [key(9)]
        s.freezes = 2
        return s
    }

    private var companion: String { return planKey == "max" ? "baer" : (planKey == "super" ? "flitz" : "piks") }

    private func entry(_ s: BVWidgetSnapshot) -> BVEntry { return BVEntry(date: day(10), snap: s) }

    var body: some View {
        let busy = snapshot(companion: companion, flame: "orange", streak: 12, xp: 14, due: 9)
        let done = snapshot(companion: companion, flame: "red", streak: 112, xp: 26, due: 0)
        let idle = snapshot(companion: companion, flame: "orange", streak: 12, xp: 0, due: 17)
        let words = snapshot(companion: companion, flame: "orange", streak: 12, xp: 14, due: 9)
        let wordList: [BVWidgetWord] = [
            BVWidgetWord(a: "descendere", b: "hinabsteigen", s: 0), BVWidgetWord(a: "genus", b: "Art, Geschlecht", s: 0),
            BVWidgetWord(a: "bellum", b: "Krieg", s: 1), BVWidgetWord(a: "puella", b: "Mädchen", s: 1),
            BVWidgetWord(a: "via", b: "Weg, Straße", s: 2), BVWidgetWord(a: "rex", b: "König", s: 2), BVWidgetWord(a: "aqua", b: "Wasser", s: 3)
        ]
        let wordsSnap = withWords(words, wordList)
        ScrollView {
            VStack(spacing: 16) {
                if third {
                    HStack(spacing: 16) {
                        glowFramed(busy, 170, 170) { BVStreakNumberView(entry: entry(busy)).environment(\.bvFamilyOverride, .systemSmall) }
                        framed(busy, 170, 170) { BVRingView(entry: entry(busy)).environment(\.bvFamilyOverride, .systemSmall) }
                    }
                    HStack(spacing: 16) {
                        glowFramed(done, 170, 170) { BVStreakNumberView(entry: entry(done)).environment(\.bvFamilyOverride, .systemSmall) }
                        glowFramed(idle, 170, 170) { BVStreakNumberView(entry: entry(idle)).environment(\.bvFamilyOverride, .systemSmall) }
                    }
                    framed(busy, 364, 170) { BVRingView(entry: entry(busy)).environment(\.bvFamilyOverride, .systemMedium) }
                    framed(busy, 364, 170) { BVWeekView(entry: entry(busy)).environment(\.bvFamilyOverride, .systemMedium) }
                    framed(wordsSnap, 364, 170) { BVWordsView(entry: entry(wordsSnap)).environment(\.bvFamilyOverride, .systemMedium) }
                    framed(wordsSnap, 364, 382) { BVWordsView(entry: entry(wordsSnap)).environment(\.bvFamilyOverride, .systemLarge) }
                } else if second {
                    lockScreen(busy)
                    framed(done, 364, 382) { BVProgressView(entry: entry(done)).environment(\.bvFamilyOverride, .systemLarge) }
                    framed(idle, 364, 382) { BVProgressView(entry: entry(idle)).environment(\.bvFamilyOverride, .systemLarge) }
                } else {
                    HStack(spacing: 16) {
                        framed(busy, 170, 170) { BVProgressView(entry: entry(busy)).environment(\.bvFamilyOverride, .systemSmall) }
                        framed(busy, 170, 170) { BVReviewView(entry: entry(busy)).environment(\.bvFamilyOverride, .systemSmall) }
                    }
                    framed(done, 364, 170) { BVProgressView(entry: entry(done)).environment(\.bvFamilyOverride, .systemMedium) }
                    framed(idle, 364, 170) { BVProgressView(entry: entry(idle)).environment(\.bvFamilyOverride, .systemMedium) }
                    framed(busy, 364, 170) { BVReviewView(entry: entry(busy)).environment(\.bvFamilyOverride, .systemMedium) }
                }
            }
            .padding(.vertical, 16)
            .frame(maxWidth: .infinity)
        }
        .background(Color(hex: 0xC9D9C0).ignoresSafeArea())
    }

    private func withWords(_ s: BVWidgetSnapshot, _ w: [BVWidgetWord]) -> BVWidgetSnapshot {
        var x = s
        x.words = w
        return x
    }

    private func glowFramed<C: View>(_ s: BVWidgetSnapshot, _ w: CGFloat, _ h: CGFloat, @ViewBuilder _ c: @escaping () -> C) -> some View {
        return BVWidgetFrame(snap: s, width: w, height: h, glowDate: day(10), content: c)
    }

    private func framed<C: View>(_ s: BVWidgetSnapshot, _ w: CGFloat, _ h: CGFloat, @ViewBuilder _ c: @escaping () -> C) -> some View {
        return BVWidgetFrame(snap: s, width: w, height: h, content: c)
    }

    private func lockScreen(_ s: BVWidgetSnapshot) -> some View {
        HStack(spacing: 18) {
            BVProgressView(entry: entry(s)).environment(\.bvFamilyOverride, .accessoryCircular).frame(width: 72, height: 72)
                .background(Circle().fill(Color.white.opacity(0.18)))
            BVProgressView(entry: entry(s)).environment(\.bvFamilyOverride, .accessoryRectangular).frame(width: 160, height: 72)
                .padding(.horizontal, 8)
                .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Color.white.opacity(0.18)))
        }
        .padding(20)
        .frame(width: 364)
        .background(RoundedRectangle(cornerRadius: 24, style: .continuous).fill(Color(hex: 0x1E2B24)))
        .foregroundStyle(Color.white)
        .environment(\.colorScheme, .dark)   // Sperrbildschirm-Widgets sind hell auf dunkel
    }
}
#endif
