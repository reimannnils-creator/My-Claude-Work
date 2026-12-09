import Foundation
open class UIFeedbackGenerator { public func prepare() {} }
open class UISelectionFeedbackGenerator: UIFeedbackGenerator { public override init() {}; public func selectionChanged() {} }
open class UINotificationFeedbackGenerator: UIFeedbackGenerator { public override init() {}
    public enum FeedbackType: Int { case success, warning, error }
    public func notificationOccurred(_ t: FeedbackType) {} }
open class UIImpactFeedbackGenerator: UIFeedbackGenerator {
    public enum FeedbackStyle: Int { case light, medium, heavy, soft, rigid }
    public init(style: FeedbackStyle) {}
    public func impactOccurred() {}
    public func impactOccurred(intensity: CGFloat) {}
}
open class UIApplication {
    public static let shared = UIApplication()
    public var supportsAlternateIcons: Bool { return false }
    public var alternateIconName: String? { return nil }
    public func setAlternateIconName(_ name: String?) async throws {}
    public static let willResignActiveNotification = Notification.Name("UIApplicationWillResignActiveNotification")
    public static let didEnterBackgroundNotification = Notification.Name("UIApplicationDidEnterBackgroundNotification")
    public static let didBecomeActiveNotification = Notification.Name("UIApplicationDidBecomeActiveNotification")
}
