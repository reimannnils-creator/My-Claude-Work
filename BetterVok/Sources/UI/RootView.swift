import SwiftUI

// ============================================================================
// Wurzel: Onboarding oder Hauptansicht. Die Umgebungsobjekte hängen schon an BetterVokApp.
// ============================================================================

@MainActor struct RootView: View {
    @EnvironmentObject private var store: AppStore
    @StateObject private var router = AppRouter()

    var body: some View {
        Group {
            if store.onboarded {
                MainTabView()
            } else {
                OnboardingFlow()
            }
        }
        .environmentObject(router)
        .tint(Theme.green)
        .preferredColorScheme(.light)
        .animation(.easeInOut(duration: 0.3), value: store.onboarded)
        .onAppear { ScreenshotMode.prepare(store: store, router: router) }
    }
}
