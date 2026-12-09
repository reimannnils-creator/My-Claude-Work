import SwiftUI

// ============================================================================
// App-Symbole: Piks (Standard), Supervok, Maxvok und vier Flammen-Symbole, die man mit einer hohen Serie freischaltet
// (30, 100, 200, 365 Tage; zählt die beste Serie, die man je hatte). Gesperrte Symbole zeigen, was fehlt.
// ============================================================================

@MainActor struct AppIconsView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter

    private let columns = [GridItem(.adaptive(minimum: 100, maximum: 140), spacing: 12, alignment: .top)]

    var body: some View {
        PageScaffold(title: "App-Symbol") {
            if let fresh = store.newIconToShow {
                freshCard(fresh)
            }
            SettingsGroup(title: "Piks, Supervok und Maxvok") {
                grid([.standard, .superVok, .maxVok])
            }
            SettingsGroup(title: "Serien-Symbole") {
                Text("Deine beste Serie: \(store.maxStreak) \(store.maxStreak == 1 ? "Tag" : "Tage"). Die Flammen bleiben dir, auch wenn die Serie später reißt.")
                    .bvFont(14, .bold, relativeTo: .footnote)
                    .foregroundStyle(Theme.wolf)
                    .fixedSize(horizontal: false, vertical: true)
                grid([.glut, .rotglut, .magie, .jahr])
            }
            if let m = services.icons.message {
                Text(m).bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.redInk)
            }
            if !services.icons.supported {
                Text("Auf diesem Gerät lässt sich das App-Symbol nicht wechseln.")
                    .bvFont(13, .bold, relativeTo: .footnote)
                    .foregroundStyle(Theme.wolf)
            }
        }
        .task { await services.icons.reconcile(plan: store.plan, bestStreak: store.maxStreak) }
    }

    // MARK: Neues Symbol

    private func freshCard(_ c: AppIconChoice) -> some View {
        HStack(spacing: 14) {
            iconImage(c, 64)
            VStack(alignment: .leading, spacing: 2) {
                Text("Neues Symbol: \(c.title)").bvFont(17, .heavy).foregroundStyle(Theme.ink)
                Text("Du hast es mit deiner Serie freigeschaltet.").bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            }
            Spacer(minLength: 0)
            ChunkyButton(tone: .green, small: true, action: {
                Task {
                    await services.icons.set(c, plan: store.plan, bestStreak: store.maxStreak)
                    store.markIconSeen()
                }
            }, label: { Text("Nehmen") })
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .bvTile(fill: Theme.greenL, border: Theme.greenH, lip: Theme.greenH, radius: Theme.rM)
    }

    // MARK: Raster

    private func grid(_ items: [AppIconChoice]) -> some View {
        LazyVGrid(columns: columns, alignment: .leading, spacing: 16) {
            ForEach(items) { c in tile(c) }
        }
    }

    private func iconImage(_ c: AppIconChoice, _ size: CGFloat) -> some View {
        return Image(c.previewName)
            .resizable()
            .scaledToFit()
            .frame(width: size, height: size)
            .clipShape(RoundedRectangle(cornerRadius: size * 0.2237, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: size * 0.2237, style: .continuous).strokeBorder(Theme.swan, lineWidth: 1))
    }

    private func tile(_ c: AppIconChoice) -> some View {
        let unlocked = c.isUnlocked(plan: store.plan, bestStreak: store.maxStreak)
        let active = services.icons.current == c
        let lock = c.lockText(plan: store.plan, bestStreak: store.maxStreak)
        return Button { tap(c, unlocked: unlocked, lock: lock) } label: {
            VStack(spacing: 6) {
                ZStack(alignment: .bottomTrailing) {
                    iconImage(c, 84)
                        .opacity(unlocked ? 1 : 0.45)
                    if !unlocked {
                        ArtIcon.il("lock", 26).offset(x: 6, y: 6)
                    } else if active {
                        ArtIcon.ic("check", 16, tint: Color.white)
                            .frame(width: 26, height: 26)
                            .background(Circle().fill(Theme.green))
                            .overlay(Circle().strokeBorder(Theme.snow, lineWidth: 2))
                            .offset(x: 6, y: 6)
                    }
                }
                .frame(width: 90, height: 90)
                Text(c.title).bvFont(15, .heavy).foregroundStyle(unlocked ? Theme.ink : Theme.wolf)
                Text(active ? "Aktiv" : (lock ?? "Frei"))
                    .bvFont(12, .bold, relativeTo: .caption)
                    .foregroundStyle(active ? Theme.greenInk : Theme.label)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .frame(maxWidth: .infinity)
            .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle(scale: 0.96))
        .accessibilityLabel("\(c.title). \(active ? "Aktiv" : (lock ?? "Frei"))")
    }

    private func tap(_ c: AppIconChoice, unlocked: Bool, lock: String?) {
        if unlocked {
            Task {
                await services.icons.set(c, plan: store.plan, bestStreak: store.maxStreak)
                if let n = store.newIconToShow, n == c { store.markIconSeen() }
            }
            return
        }
        switch c.unlock {
        case .plan(let p):
            router.present(.upgrade(p))
        case .streak, .always:
            if let l = lock { router.toast(l) }
        }
    }
}
