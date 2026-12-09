import SwiftUI

// ============================================================================
// Wurzel: Onboarding oder Hauptansicht. Die Umgebungsobjekte hängen schon an BetterVokApp.
// ============================================================================

@MainActor struct RootView: View {
    @EnvironmentObject private var store: AppStore
    @StateObject private var router = AppRouter()
    @AppStorage(Appearance.storageKey) private var appearanceRaw = Appearance.system.rawValue
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var showSplash = ScreenshotMode.tab == nil && !ScreenshotMode.gallery   // Screenshot-Läufe ohne Startbild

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
        .onAppear { ScreenshotMode.prepare(store: store, router: router) }
        // Widgets öffnen die App über bettervok://learn oder bettervok://practice
        .onOpenURL { url in
            guard url.scheme == "bettervok", let t = MainTab(rawValue: url.host ?? "") else { return }
            router.tab = t
        }
        .overlay {
            if let page = ScreenshotMode.galleryPage { GalleryView(page: page).zIndex(20) }
            if let crop = ScreenshotMode.cropScreen { CropGalleryView(name: crop).environmentObject(router).zIndex(21) }
        }
        .overlay {
            if showSplash {
                Group {
                    if store.plan == .maxVok { MaxSplashView() } else { SplashView() }
                }
                .transition(.opacity).zIndex(10)
            }
        }
        .task {
            guard showSplash else { return }
            let maxLook = store.plan == .maxVok   // Maxvok: das schwarze 3D-Startbild bleibt etwas länger
            try? await Task.sleep(nanoseconds: reduceMotion ? 600_000_000 : (maxLook ? 2_600_000_000 : 1_500_000_000))
            withAnimation(.settle) { showSplash = false }
        }
    }
}
