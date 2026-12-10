import SwiftUI

// ============================================================================
// Hauptansicht: Kopfzeile, Inhalt des gewählten Tabs, Tab-Leiste. Darüber: NavigationStack für Seiten, Vollbilder und Sheets.
// ============================================================================

@MainActor struct MainTabView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @StateObject private var net = NetworkMonitor()

    var body: some View {
        NavigationStack(path: $router.path) {
            VStack(spacing: 0) {
                // Lernen läuft im Vollbild: die Welt bringt ihre eigene, schwebende Kopfzeile mit.
                if router.tab != .learn || store.currentCourse == nil { TopBar() }
                OfflineBanner()
                tabContent
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                TabBar()
            }
            .bvScreen()
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: Route.self) { route in
                destination(route)
            }
        }
        .environmentObject(net)
        .sheet(item: $router.sheet) { s in sheetContent(s) }
        .fullScreenCover(item: $router.cover) { c in coverContent(c) }
        .overlay(ToastHost())
        .onAppear { refreshReminder(); greet() }
        .onChange(of: store.profile.reminderHour) { _, _ in refreshReminder() }
        .onChange(of: store.learnedToday) { _, _ in refreshReminder() }
    }

    @ViewBuilder private var tabContent: some View {
        switch router.tab {
        case .learn: HomeView()
        case .practice: PracticeView()
        case .league: LeagueView()
        case .quests: QuestsView()
        case .me: ProfileView()
        }
    }

    @ViewBuilder private func destination(_ r: Route) -> some View {
        switch r {
        case .settings: SettingsView()
        case .aiCenter: AICenterView()
        case .statistics: StatisticsView()
        case .badges: BadgesView()
        case .courses: CourseListView()
        case .courseEditor(let id): CourseEditorView(courseID: id)
        case .unitEditor(let cid, let uid): UnitEditorView(courseID: cid, unitID: uid)
        case .newCourse: NewCourseView()
        case .bulkPaste(let id): BulkPasteView(courseID: id)
        case .dataTools: DataToolsView()
        case .shop: ShopView()
        case .appIcons: AppIconsView()
        case .planManage: PlanManageView()
        case .redeem: RedeemCodeView()
        case .admin: AdminView()
        }
    }

    @ViewBuilder private func sheetContent(_ s: SheetRoute) -> some View {
        switch s {
        case .courseSwitcher: CourseSwitcherSheet()
        case .stat(let k): StatSheet(kind: k)
        case .createChoice: CreateChoiceSheet()
        case .today: TodaySheet()
        case .rescue: RescueSheet()
        }
    }

    @ViewBuilder private func coverContent(_ c: Cover) -> some View {
        switch c {
        case .lesson(let l): LessonView(launch: l)
        case .game(let g): GameHostView(kind: g)
        case .voice: VoiceModeView()
        case .upload(let first): UploadView(firstCourse: first)
        case .building(let b): BuildingView(launch: b)
        case .focus: FocusSprintView()
        case .waldpost: WaldpostView()
        case .chest(let ch): ChestOpenView(launch: ch).environment(\.colorScheme, .light)
        case .streak(let n): StreakIgnitionView(streak: n)
        case .comeback(let n): ComebackView(lostStreak: n)
        case .boost(let m): BoostCelebrationView(minutes: m)
        case .roleplay(let t): RoleplayView(topic: t)
        case .leaguePromotion(let r): LeaguePromotionView(result: r).environment(\.colorScheme, .light)
        case .share: ShareCardView()
        case .accuracy(let p, let w): AccuracyResultView(percent: p, words: w)
        case .upgrade(let p): UpgradeView(initial: p)
        }
    }

    /// Nach dem Start: gerissene Serie → „Willkommen zurück“; abends in Gefahr → Rettungsblatt. Nie beides, nie über etwas anderem.
    private func greet() {
        guard ScreenshotMode.tab == nil else { return }   // Screenshot-Läufe: keine Begrüßung über dem Tab
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 2_000_000_000)
            guard router.cover == nil, router.sheet == nil, store.onboarded else { return }
            if store.shouldShowComeback, case .lost(let n) = store.streakMood {
                router.present(.comeback(n))
            } else if store.shouldShowRescue {
                store.markRescueShown()
                router.sheet = .rescue
            }
        }
    }

    private func refreshReminder() {
        services.notifications.schedule(hour: store.profile.reminderHour, streak: store.streak,
                                        learnedToday: store.learnedToday, name: store.profile.displayName)
    }
}

/// Auswahl beim „+“: Foto, Text, Beispielkurs.
@MainActor struct CreateChoiceSheet: View {
    @EnvironmentObject private var router: AppRouter
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            SheetHeader(title: "Neuer Kurs")
            ChunkyButton(wide: true, action: {
                dismiss()
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { router.present(.upload(firstCourse: false)) }
            }, label: { Text("Fotos oder Text hochladen") })
            ChunkyButton(tone: .white, wide: true, action: {
                dismiss()
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { router.push(.newCourse) }
            }, label: { Text("Selbst anlegen oder Beispiel") })
            Spacer(minLength: 0)
        }
        .padding(20)
        .bvSheetStyle([.height(260)])
    }
}
