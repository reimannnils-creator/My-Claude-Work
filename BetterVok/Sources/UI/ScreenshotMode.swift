import SwiftUI

// ============================================================================
// Nur für App-Store-Screenshots im Simulator (Codemagic-Workflow bettervok-shots):
//   Startargument  -BVShot learn|practice|league|quests|me
// Legt beim allerersten Start ein Beispielprofil mit zwei Beispielkursen an und öffnet den Tab.
// Ohne dieses Startargument passiert nichts.
// ============================================================================

enum ScreenshotMode {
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
