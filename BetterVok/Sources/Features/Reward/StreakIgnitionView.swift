import SwiftUI

// ============================================================================
// Serie zündet (reward.js ignite): graue Flamme, Stauchen, Zünden mit Funken, Zahl rollt hoch, Wochenreihe. Bei Meilenstein eine Truhe.
// ============================================================================

@MainActor struct StreakIgnitionView: View {
    let streak: Int
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    @State private var lit = false
    @State private var squash = true
    @State private var burst = 0
    @State private var shownN: Double = 0
    @State private var weekLit = false

    private var milestone: ChestRarity? { return Chests.milestone(streak: streak) }

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(hex: 0xFFF4DC), Color(hex: 0xFFD9A8)], startPoint: .top, endPoint: .bottom).ignoresSafeArea()
            VStack(spacing: 12) {
                Spacer()
                ZStack {
                    FlameView(size: 190, lit: lit, sparks: lit, glow: lit)
                        .scaleEffect(x: squash ? 1.24 : 1, y: squash ? 0.48 : 1, anchor: .bottom)
                        .animation(.spring(response: 0.45, dampingFraction: 0.45), value: squash)
                    BurstView(trigger: burst, count: 22, colors: [Color(hex: 0xFFB347), Color(hex: 0xFF5A3A), Color(hex: 0xFFE08A), .white], radius: 170)
                        .frame(width: 320, height: 320)
                }
                .frame(height: 200)
                CountingNumber(value: shownN)
                    .bvDisplay(84, relativeTo: .largeTitle)
                    .foregroundStyle(lit ? Theme.orangeInk : Theme.hare)
                    .accessibilityLabel("\(streak) \(streak == 1 ? "Tag" : "Tage") in Folge")
                Text(streak == 1 ? "Tag in Folge" : "Tage in Folge").bvFont(20, .heavy).foregroundStyle(Theme.orangeInk)
                weekRow
                Text(streak == 1 ? "Der erste Tag. Komm morgen wieder, dann wächst die Flamme." : "Du hast an \(streak) Tagen hintereinander gelernt.")
                    .bvFont(16, .bold).foregroundStyle(Theme.wolf).multilineTextAlignment(.center).frame(maxWidth: 360)
                if let m = milestone {
                    HStack(spacing: 8) {
                        ChestView(rarity: m, mode: .ready, width: 48)
                        Text("Meilenstein! Eine \(m.title) wartet.").bvFont(16, .heavy).foregroundStyle(Theme.ink)
                    }
                    .padding(10)
                    .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Color.white.opacity(0.85)))
                }
                Spacer()
                ChunkyButton(tone: .orange, wide: true, action: { proceed() }, label: { Text(milestone == nil ? "Weiter" : "Truhe öffnen") })
                    .frame(maxWidth: 420)
                    .padding(.bottom, 12)
            }
            .padding(.horizontal, 20)
        }
        .onAppear { run() }
    }

    private var weekRow: some View {
        let bars = store.weekBars()
        return HStack(spacing: 8) {
            ForEach(bars) { d in
                let on = d.today ? weekLit : d.xp > 0
                VStack(spacing: 4) {
                    Text(d.label).bvFont(12, .heavy, relativeTo: .caption).foregroundStyle(d.today ? Theme.orangeInk : Theme.wolf)
                    ZStack {
                        Circle().fill(on ? Theme.flame : Color.white.opacity(0.7)).frame(width: 30, height: 30)
                        if on { ArtIcon.ic("check", 16, tint: .white) }
                    }
                    .scaleEffect(d.today && weekLit ? 1.15 : 1)
                }
                .accessibilityElement(children: .combine)
                .accessibilityLabel("\(d.label): \(on ? "gelernt" : "nicht gelernt")")
            }
        }
        .padding(.vertical, 6)
    }

    private func run() {
        let from = Double(max(0, streak - 1))
        shownN = from
        if reduceMotion {
            lit = true; squash = false; shownN = Double(streak); weekLit = true
            return
        }
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 520_000_000)
            lit = true
            squash = false
            burst += 1
            services.feedback.play(.streak)
            withAnimation(.easeOut(duration: 0.9)) { shownN = Double(streak) }
            try? await Task.sleep(nanoseconds: 1_400_000_000)
            withAnimation(.spring(response: 0.4, dampingFraction: 0.5)) { weekLit = true }
            services.feedback.play(.tap)
        }
    }

    private func proceed() {
        if let m = milestone {
            let launch = ChestLaunch(rarity: m, title: "\(streak) Tage Serie", xp: m.xp, awarded: false, onOpened: { store.bonusXp(m.xp) })
            router.present(.chest(launch))
        } else {
            router.dismissCover()
        }
    }
}
