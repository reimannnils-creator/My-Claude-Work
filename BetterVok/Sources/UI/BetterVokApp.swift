import SwiftUI

@main
struct BetterVokApp: App {
    @StateObject private var store = AppStore()
    @StateObject private var engineStore = EngineStore()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
                .environmentObject(engineStore)
                .tint(Theme.forest)
                .preferredColorScheme(.light)
        }
        .onChange(of: scenePhase) { _, phase in
            if phase != .active {
                store.flush()
            }
        }
    }
}
