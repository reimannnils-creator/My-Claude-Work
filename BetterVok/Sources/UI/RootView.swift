import SwiftUI

// ============================================================================
// Wurzel: Onboarding oder Hauptansicht. Die Umgebungsobjekte hängen schon an BetterVokApp.
// ============================================================================

@MainActor struct RootView: View {
    @EnvironmentObject private var store: AppStore
    @StateObject private var router = AppRouter()
    @AppStorage(Appearance.storageKey) private var appearanceRaw = Appearance.system.rawValue
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var showSplash = true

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
        .preferredColorScheme((Appearance(rawValue: appearanceRaw) ?? .system).scheme)
        .animation(.settle, value: store.onboarded)
        .overlay {
            if showSplash {
                SplashView().transition(.opacity).zIndex(10)
            }
        }
        .task {
            try? await Task.sleep(nanoseconds: reduceMotion ? 600_000_000 : 1_500_000_000)
            withAnimation(.settle) { showSplash = false }
        }
    }
}
