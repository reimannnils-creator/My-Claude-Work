import SwiftUI

/// Zeigt je nach Zustand das Onboarding oder die Hauptansicht.
struct RootView: View {
    @EnvironmentObject private var store: AppStore

    var body: some View {
        ZStack {
            Theme.cream.ignoresSafeArea()
            if store.profile.onboardingDone {
                MainTabView()
                    .transition(.opacity)
            } else {
                OnboardingView()
                    .transition(.opacity)
            }
        }
        .animation(.easeInOut(duration: 0.3), value: store.profile.onboardingDone)
    }
}

enum AppTab: Hashable {
    case learn, tutor, settings
}

/// Tab-Leiste unten: Lernen, Tutor, Einstellungen.
struct MainTabView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var engineStore: EngineStore
    @State private var tab: AppTab = MainTabView.startTab()
    @State private var demoPlay: LessonPlay? = nil

    /// Startreiter: normal „Lernen“, nur im Screenshot-Modus abweichend.
    private static func startTab() -> AppTab {
        switch DemoMode.screen {
        case "tutor": return .tutor
        case "settings": return .settings
        default: return .learn
        }
    }

    var body: some View {
        TabView(selection: $tab) {
            HomeView(onOpenSettings: { tab = .settings })
                .tabItem { Label("Lernen", systemImage: "book.fill") }
                .tag(AppTab.learn)

            TutorView(onOpenSettings: { tab = .settings })
                .tabItem { Label("Tutor", systemImage: "bubble.left.and.bubble.right.fill") }
                .tag(AppTab.tutor)

            SettingsView()
                .tabItem { Label("Einstellungen", systemImage: "gearshape.fill") }
                .tag(AppTab.settings)
        }
        .tint(Theme.forest)
        .fullScreenCover(item: $demoPlay) { request in
            LessonView(course: request.course, lesson: request.lesson)
                .environmentObject(store)
                .environmentObject(engineStore)
        }
        .onAppear {
            if DemoMode.screen == "lesson", demoPlay == nil, let next = store.nextLesson() {
                demoPlay = LessonPlay(course: next.course, lesson: next.lesson)
            }
        }
    }
}
