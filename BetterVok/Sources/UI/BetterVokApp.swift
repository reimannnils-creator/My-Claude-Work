import SwiftUI

// ============================================================================
// Einstieg. AppServices (Agent A) hält Store, KI-Engines, Sprache, Diktat, Sprachchat, KI-Dienste und Feedback.
// ============================================================================

@main
struct BetterVokApp: App {
    @StateObject private var services = AppServices()

    init() {
        BVFonts.registerAll()
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(services)
                .environmentObject(services.store)
                .environmentObject(services.engines)
        }
    }
}
