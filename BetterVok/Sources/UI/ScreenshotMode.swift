import SwiftUI

// ============================================================================
// Nur für App-Store-Screenshots im Simulator (Codemagic-Workflow bettervok-shots):
//   Startargument  -BVShot learn|practice|league|quests|me
// Legt beim allerersten Start ein Beispielprofil mit zwei Beispielkursen an und öffnet den Tab.
// Ohne dieses Startargument passiert nichts.
// ============================================================================

enum ScreenshotMode {
    /// -BVShot gallery / gallery2: statt eines Tabs eine Sammelseite mit den neuen Bausteinen.
    static var galleryPage: Int? {
        let args = ProcessInfo.processInfo.arguments
        guard let i = args.firstIndex(of: "-BVShot"), i + 1 < args.count else { return nil }
        switch args[i + 1] {
        case "gallery": return 1
        case "gallery2": return 2
        default: return nil
        }
    }
    static var gallery: Bool { galleryPage != nil }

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
    var page: Int = 1

    private func head(_ t: String) -> some View {
        Text(t).bvFont(17, .black).foregroundStyle(Theme.ink)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                if page == 1 { pageOne } else { pageTwo }
            }
            .padding(20)
            .frame(maxWidth: 560)
            .frame(maxWidth: .infinity)
        }
        .background(Theme.paper.ignoresSafeArea())
    }

    @ViewBuilder private var pageOne: some View {
        head("Medaillen")
        HStack(alignment: .top, spacing: 8) {
            RankMedal(place: 1, size: 72)
            RankMedal(place: 2, size: 72)
            RankMedal(place: 3, size: 72)
        }
        HStack(alignment: .top, spacing: 14) {
            RankMedal(place: 1, size: 40)
            RankMedal(place: 2, size: 40)
            RankMedal(place: 3, size: 40)
        }
        head("Combo-Balken (Gold) und Aufkleber")
        ZStack(alignment: .topLeading) {
            BVProgressBar(value: 0.55, tint: Color(hex: 0xFFC800), height: 17, tint2: Color(hex: 0xFFE98A), hot: true, shimmer: true)
            Text("COMBO x9").bvFont(13, .black, relativeTo: .caption2).tracking(0.5).foregroundStyle(Theme.goldInk)
                .offset(x: 70, y: -20)
        }
        .padding(.top, 18)
        HStack(spacing: 18) {
            StickerText(text: "PERFEKT", size: 34, outline: Color(hex: 0xB07AF0))
            StickerText(text: "+4  PILZE", size: 30, outline: Theme.goldD)
        }
        head("Belohnungs-Haufen (Endzustand)")
        PilzBelohnung(count: 2, total: 37, delay: 0.5)
        head("Karte mit Schatten (kein Geister-Schatten am Text)")
        HStack(spacing: 12) {
            ZStack { Circle().fill(Theme.blueL); ArtIcon.il("talk", 36) }.frame(width: 56, height: 56)
            VStack(alignment: .leading, spacing: 2) {
                Text("Sprachmodus").bvDisplay(20, relativeTo: .title3).foregroundStyle(Theme.ink)
                Text("Sprich mit Piks.").bvFont(15, .bold, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
            }
            Spacer(minLength: 0)
        }
        .padding(12)
        .background(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).fill(Theme.snow))
        .overlay(RoundedRectangle(cornerRadius: Theme.rL, style: .continuous).strokeBorder(Theme.blueB, lineWidth: 2.5))
        .liftSmall()
        head("Noch nicht erreichte Figuren")
        HStack(spacing: 8) {
            PathFigure(kind: .fuchs, mood: .idle, statue: true, stars: 0, width: 86)
            PathFigure(kind: .otti, mood: .idle, statue: true, stars: 0, width: 86)
            PathFigure(kind: .nuss, mood: .idle, statue: false, stars: 1, width: 86)
        }
    }

    @ViewBuilder private var pageTwo: some View {
        head("Abbruch-Blatt")
        QuitLessonSheet(progress: 0.4, remaining: 6, onStay: {}, onQuit: {})
            .frame(maxWidth: 420)
        head("Fehler-Runde (Endlage)")
        HStack(alignment: .center, spacing: 0) {
            Spacer(minLength: 0)
            SpeechBubble(tail: .right) {
                Text("Verbessern wir jetzt die Aufgaben, bei denen du Fehler hattest!").bvFont(16, .regular).foregroundStyle(Theme.eel)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .frame(maxWidth: 250, alignment: .trailing)
            MascotView(kind: .fuchs, mood: .think, width: 110).scaleEffect(x: -1, y: 1)
        }
        head("Truhen-Hinweis")
        ChestHintBubble(text: "Diese Truhe hast du schon geöffnet.")
    }
}
