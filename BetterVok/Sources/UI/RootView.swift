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
    @State private var tab: AppTab = .learn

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
    }
}
