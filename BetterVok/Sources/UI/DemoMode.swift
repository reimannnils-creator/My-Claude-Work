import Foundation

/// Nur für Store-Screenshots im Simulator: Start mit `-BVDemo <onboarding|home|tutor|settings|lesson>`.
/// Ohne dieses Startargument ändert sich nichts am normalen Verhalten der App.
enum DemoMode {
    static var screen: String? {
        let value = UserDefaults.standard.string(forKey: "BVDemo") ?? ""
        return value.isEmpty ? nil : value
    }
}
