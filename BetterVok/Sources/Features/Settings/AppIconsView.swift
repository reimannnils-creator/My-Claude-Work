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
                if store.shownFrame != nil {
                    Text("Dein Rahmen aus der Rangliste umrahmt die Symbole hier in der App. Das Symbol auf dem Home-Bildschirm kann iOS nicht umrahmen.")
                        .bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf).fixedSize(horizontal: false, vertical: true)
                }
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
        .task { await services.icons.reconcile(plan: store.plan, bestStreak: store.maxStreak, granted: store.grantedIconSet, all: store.adminAllIcons) }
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
                    await services.icons.set(c, plan: store.plan, bestStreak: store.maxStreak, granted: store.grantedIconSet, all: store.adminAllIcons)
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
        LazyVGrid(columns: columns, alignment: .center, spacing: 16) {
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
            .rankFrameIcon(store.shownFrame, size: size)
    }

    private func tile(_ c: AppIconChoice) -> some View {
        let unlocked = c.isUnlocked(plan: store.plan, bestStreak: store.maxStreak, granted: store.grantedIconSet, all: store.adminAllIcons)
        let active = services.icons.current == c
        let lock = c.lockText(plan: store.plan, bestStreak: store.maxStreak, granted: store.grantedIconSet, all: store.adminAllIcons)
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
                await services.icons.set(c, plan: store.plan, bestStreak: store.maxStreak, granted: store.grantedIconSet, all: store.adminAllIcons)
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


// MARK: - Schnellauswahl (Serien-Menü)

/// Reihe mit allen freigeschalteten App-Symbolen. Antippen wechselt das Symbol.
@MainActor struct IconQuickPicker: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    var onAll: (() -> Void)? = nil

    var body: some View {
        let list = store.unlockedIcons()
        return VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("App-Symbol").bvFont(17, .heavy).foregroundStyle(Theme.ink)
                Spacer(minLength: 0)
                if let all = onAll {
                    Button(action: all) { Text("Alle").bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.blue).frame(minHeight: 36) }
                }
            }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 12) {
                    ForEach(list) { c in
                        let active = services.icons.current == c
                        Button {
                            Task { await services.icons.set(c, plan: store.plan, bestStreak: store.maxStreak, granted: store.grantedIconSet, all: store.adminAllIcons) }
                        } label: {
                            VStack(spacing: 4) {
                                Image(c.previewName).resizable().scaledToFit().frame(width: 60, height: 60)
                                    .clipShape(RoundedRectangle(cornerRadius: 60 * 0.2237, style: .continuous))
                                    .rankFrameIcon(store.shownFrame, size: 60)
                                    .overlay(alignment: .bottomTrailing) {
                                        if active {
                                            ArtIcon.ic("check", 14, tint: Color.white).frame(width: 22, height: 22)
                                                .background(Circle().fill(Theme.green)).overlay(Circle().strokeBorder(Theme.snow, lineWidth: 2))
                                                .offset(x: 4, y: 4)
                                        }
                                    }
                                Text(c.title).bvFont(12, .bold, relativeTo: .caption).foregroundStyle(active ? Theme.greenInk : Theme.wolf).lineLimit(1)
                            }
                            .frame(width: 72).contentShape(Rectangle())
                        }
                        .buttonStyle(PressableStyle(scale: 0.95))
                        .accessibilityLabel("\(c.title)\(active ? ", aktiv" : "")")
                    }
                }
                .padding(.vertical, 4).padding(.horizontal, 2)
            }
            if !services.icons.supported {
                Text("Auf diesem Gerät lässt sich das Symbol nicht wechseln.").bvFont(12, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf)
            }
        }
        .padding(Space.m)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.polar))
    }
}
