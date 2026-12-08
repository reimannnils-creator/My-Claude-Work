import SwiftUI

// ============================================================================
// Nur für App-Store-Screenshots im Simulator (Codemagic-Workflow bettervok-shots):
//   Startargument  -BVShot learn|practice|league|quests|me
// Legt beim allerersten Start ein Beispielprofil mit zwei Beispielkursen an und öffnet den Tab.
// Ohne dieses Startargument passiert nichts.
// ============================================================================

enum ScreenshotMode {
    /// -BVShot gallery: statt eines Tabs eine Sammelseite mit den neuen Bausteinen (Medaillen, Combo-Balken, Hinweis-Blase, Abbruch-Blatt …).
    static var gallery: Bool {
        let args = ProcessInfo.processInfo.arguments
        guard let i = args.firstIndex(of: "-BVShot") else { return false }
        return i + 1 < args.count && args[i + 1] == "gallery"
    }

    /// Gewünschter Tab, nil ohne -BVShot.
    static var tab: MainTab? {
        let args = ProcessInfo.processInfo.arguments
        guard let i = args.firstIndex(of: "-BVShot") else { return nil }
        let value = i + 1 < args.count ? args[i + 1] : ""
        return MainTab(rawValue: value) ?? .learn
    }

    @MainActor static func prepare(store: AppStore, router: AppRouter) {
        guard let tab = tab else { return }
        if !store.onboarded {
            var p = store.profile
            p.firstName = "Mia"
            p.age = 13
            p.subjects = ["en", "la"]
            p.goal = 20
            store.profile = p
            _ = store.addSampleCourse(subject: "la")
            _ = store.addSampleCourse(subject: "en")
            _ = store.addXp(35)
            store.onboarded = true
        }
        router.tab = tab
    }
}


/// Sammelseite nur für Simulator-Screenshots: zeigt neue Bausteine nebeneinander, damit sie ohne Lektion prüfbar sind.
@MainActor struct GalleryView: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                Text("Medaillen").bvFont(18, .black).foregroundStyle(Theme.ink)
                HStack(alignment: .top, spacing: 22) {
                    RankMedal(place: 1, size: 72, swing: false)
                    RankMedal(place: 2, size: 72)
                    RankMedal(place: 3, size: 72)
                    RankMedal(place: 1, size: 40)
                    RankMedal(place: 2, size: 40)
                    RankMedal(place: 3, size: 40)
                }
                Text("Combo-Balken (Gold) und Aufkleber").bvFont(18, .black).foregroundStyle(Theme.ink)
                ZStack(alignment: .topLeading) {
                    BVProgressBar(value: 0.55, tint: Color(hex: 0xFFC800), height: 17, tint2: Color(hex: 0xFFE98A), hot: true, shimmer: true)
                    Text("COMBO x9").bvFont(13, .black, relativeTo: .caption2).tracking(0.5).foregroundStyle(Theme.goldInk)
                        .offset(x: 70, y: -20)
                }
                .padding(.top, 18)
                HStack(spacing: 18) {
                    StickerText(text: "PERFEKT", size: 34, outline: Color(hex: 0xB07AF0))
                    StickerText(text: "+4 PILZE", size: 30, outline: Theme.goldD)
                }
                Text("Truhen-Hinweis").bvFont(18, .black).foregroundStyle(Theme.ink)
                ChestHintBubble(text: "Diese Truhe hast du schon geöffnet.")
                Text("Noch nicht erreichte Figuren (Flieder statt Grau)").bvFont(18, .black).foregroundStyle(Theme.ink)
                HStack(spacing: 8) {
                    PathFigure(kind: .fuchs, mood: .idle, statue: true, stars: 0, width: 86)
                    PathFigure(kind: .otti, mood: .idle, statue: true, stars: 0, width: 86)
                    PathFigure(kind: .nuss, mood: .idle, statue: false, stars: 1, width: 86)
                }
                Text("Abbruch-Blatt").bvFont(18, .black).foregroundStyle(Theme.ink)
                QuitLessonSheet(progress: 0.4, remaining: 6, onStay: {}, onQuit: {})
                    .frame(maxWidth: 420)
                    .background(RoundedRectangle(cornerRadius: 24, style: .continuous).strokeBorder(Theme.swan, lineWidth: 2))
                Text("Fehler-Runde (Figur vom rechten Rand, Endlage)").bvFont(18, .black).foregroundStyle(Theme.ink)
                HStack(alignment: .center, spacing: 0) {
                    Spacer(minLength: 0)
                    SpeechBubble(tail: .right) {
                        Text("Verbessern wir jetzt die Aufgaben, bei denen du Fehler hattest!").bvFont(17, .regular).foregroundStyle(Theme.eel)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .frame(maxWidth: 280, alignment: .trailing)
                    MascotView(kind: .fuchs, mood: .think, width: 120).scaleEffect(x: -1, y: 1)
                }
            }
            .padding(20)
            .frame(maxWidth: 560)
            .frame(maxWidth: .infinity)
        }
        .background(Theme.paper.ignoresSafeArea())
    }
}
