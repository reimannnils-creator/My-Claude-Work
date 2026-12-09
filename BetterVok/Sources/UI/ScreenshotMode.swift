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
    /// -BVShot crop-<name>: ein Bildschirm nach den Ausschnitten (CropGalleryView).
    static var cropScreen: String? {
        let args = ProcessInfo.processInfo.arguments
        guard let i = args.firstIndex(of: "-BVShot"), i + 1 < args.count else { return nil }
        let v = args[i + 1]
        return v.hasPrefix("crop-") ? String(v.dropFirst(5)) : nil
    }
    static var gallery: Bool { galleryPage != nil || cropScreen != nil }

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
        // Upgrade- und Symbol-Seiten: Stufe und Serie fest einstellen, damit jeder Lauf gleich aussieht
        if let c = cropScreen, c.hasPrefix("upgrade") || c == "icons" || c == "max-manage" || c == "super-manage" || c == "ads" {
            store.endTrial()
            store.mutate { $0.ex.trialsUsed = []; $0.ex.iconSeen = 0 }
            if c == "upgrade-owned" || c == "super-manage" { _ = store.startTrial(.superVok) }
            if c == "max-manage" { _ = store.startTrial(.maxVok) }
            if c == "icons" {
                _ = store.startTrial(.maxVok)
                store.mutate { $0.st.maxStreak = 120 }
            }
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


/// Bildschirme nach den Ausschnitten, einzeln im Simulator aufrufbar (-BVShot crop-boost usw.).
@MainActor struct CropGalleryView: View {
    let name: String

    var body: some View {
        ZStack {
            Theme.paper.ignoresSafeArea()
            screen
        }
    }

    @ViewBuilder private var screen: some View {
        Group {
            switch name {
            case "popover": PopoverPreview()
            case "boost": BoostCelebrationView(minutes: 10)
            case "boost2": BoostCelebrationView(minutes: 15, lockedHours: 4)
            case "done": LessonDoneSplash()
            case "pct": AccuracyResultView(percent: 98, words: 169)
            case "gold": DoubleXPOfferView(xp: 120)
            case "comet": CometProgressView()
            case "bubble": bubblePage
            case "group": MagicGroupScene().ignoresSafeArea()
            case "streak": GroupStreakView()
            case "small": smallPage
            case "figures": figuresPage
            case "trophies": trophiesPage
            case "upgrade-super": UpgradeView(initial: .superVok)
            case "upgrade-max": UpgradeView(initial: .maxVok)
            case "upgrade-owned": UpgradeView(initial: .superVok)
            case "icons": AppIconsView()
            case "max-splash": MaxSplashView()
            case "max-manage", "super-manage": PlanManageView()
            case "ads": adsPage
            default: extraScreen
            }
        }
    }

    /// Bildschirme, die es nur in Screenshot-Läufen mit Widget-Vorschau gibt (BV_WIDGET_PREVIEW).
    @ViewBuilder private var extraScreen: some View {
        #if BV_WIDGET_PREVIEW
        if name.hasPrefix("widgets-") {
            WidgetPreviewPage(plan: String(name.dropFirst(8)))
        } else {
            Color.black
        }
        #else
        Color.black
        #endif
    }

    /// Werbe- und Stufenkarten (Profil, Üben): Super als Komet, Max als schwarze 3D-Karte.
    private var adsPage: some View {
        ScrollView {
            VStack(spacing: 14) {
                PlanAdCard(target: .superVok, onOpen: {}, onClose: {})
                PlanAdCard(target: .maxVok, onOpen: {}, onClose: {})
                PlanOwnCard(plan: .superVok, title: "Du hast Supervok", subtitle: "Alle Super-Vorteile sind an.", onOpen: {})
                PlanOwnCard(plan: .maxVok, title: "Du hast Maxvok", subtitle: "Alle Vorteile sind an, auch das KI-Guthaben.", onOpen: {})
            }
            .padding(16)
            .frame(maxWidth: 560)
            .frame(maxWidth: .infinity)
        }
    }

    private var bubblePage: some View {
        ZStack {
            Color(hex: 0x131F24).ignoresSafeArea()
            VStack(spacing: 40) {
                MagicSpeechBubble().frame(maxWidth: 620)
                MagicTile(size: 220).padding(30).background(Color.white)
            }
        }
    }

    private var smallPage: some View {
        ScrollView {
            VStack(spacing: 26) {
                HStack(alignment: .center, spacing: 40) {
                    VStack(spacing: -4) {
                        ArtIcon.il("target", 150)
                        Text("x200").bvDisplay(78, weight: .black).foregroundStyle(Color(hex: 0x54AAEA))
                    }
                    RankMedal(place: 1, size: 150)
                }
                HStack(alignment: .center, spacing: 30) {
                    VStack(spacing: 6) {
                        HStack(spacing: 14) {
                            ArtIcon.il("leaf", 64)
                            Text("29").bvDisplay(70, weight: .black).foregroundStyle(Theme.ink)
                        }
                        MascotView(kind: .piks, mood: .awe, width: 190)
                    }
                    ZStack(alignment: .bottom) {
                        Capsule().fill(Color(hex: 0xEFEFEF)).frame(width: 210, height: 26).offset(y: -4)
                        MascotView(kind: .piks, mood: .awe, width: 210)
                    }
                }
                VStack(spacing: 14) {
                    ForEach(Array([ChestRarity.wald, .selten, .episch, .mega].enumerated()), id: \.offset) { i, r in
                        HStack(spacing: 14) {
                            Text("4STD").bvFont(14, .black).foregroundStyle(Theme.orange).frame(width: 64)
                            Capsule().fill(Theme.swan).frame(height: 14)
                            ChestView(rarity: r, mode: i == 0 ? .ready : .closed, width: 56).frame(width: 60, height: 54)
                        }
                    }
                }
                .frame(maxWidth: 360)
                HStack(spacing: 18) {
                    ArtIcon(.raw("coin-node-star"), size: 96)
                    ArtIcon(.raw("coin-node-book"), size: 96)
                    ArtIcon(.raw("coin-node-off"), size: 96)
                }
                HStack(spacing: 22) {
                    ArtIcon.il("flask-10", 110)
                    ArtIcon.il("flask-15", 110)
                    ArtIcon.il("jar", 110)
                    ArtIcon.il("pilzhaufen", 130)
                }
            }
            .padding(24)
        }
    }

    private var trophiesPage: some View {
        ScrollView {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 130), spacing: 14)], spacing: 14) {
                ForEach(0..<7, id: \.self) { i in ArtIcon.tier(i, 128) }
            }
            .padding(20)
        }
    }

    private var figuresPage: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                ForEach(CharacterKind.allCases) { k in
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 6) {
                            MascotView(kind: k, mood: .smug, width: 92)
                            MascotView(kind: k, mood: .awe, width: 92)
                            MascotView(kind: k, mood: .glow, width: 92)
                            MascotView(kind: k, mood: .foam, width: 92)
                            MascotView(kind: k, mood: .glow, style: .gold, width: 92)
                            MascotView(kind: k, mood: .cheer, style: .gold, width: 92)
                            MascotView(kind: k, mood: .happy, style: .magic, width: 92)
                            MascotView(kind: k, mood: .smug, style: .magic, width: 92)
                        }
                    }
                }
            }
            .padding(12)
        }
    }
}


/// Knoten-Pop-up mit laufendem Lichtstrahl (Referenz 7692/7666), für den Simulator-Vergleich.
@MainActor private struct PopoverPreview: View {
    @EnvironmentObject private var store: AppStore

    var body: some View {
        let unit = CourseUnit(id: "u", title: "Tausche dich über Reisen aus", cards: [])
        let step = PathStep(id: "s", unit: unit, unitIndex: 0, k: 1, chunkCount: 5)
        ZStack {
            Color(hex: 0x131F24).ignoresSafeArea()
            NodePopover(step: step, theme: WorldTheme.all[0], arrowX: 0, onStart: {}, onEdit: {})
                .frame(width: 560)
        }
        .environment(\.colorScheme, .dark)
        .onAppear { if !store.boostActive { store.startBoost(minutes: 9) } }
    }
}
