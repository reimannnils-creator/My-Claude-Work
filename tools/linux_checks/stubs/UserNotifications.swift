import Foundation
open class UNNotificationContent {}
open class UNMutableNotificationContent: UNNotificationContent { public override init() {}; public var title = ""; public var body = ""; public var sound: UNNotificationSound? ; public var threadIdentifier = "" }
open class UNNotificationSound { public static let `default` = UNNotificationSound() }
open class UNNotificationTrigger {}
open class UNCalendarNotificationTrigger: UNNotificationTrigger { public init(dateMatching: DateComponents, repeats: Bool) {} }
open class UNNotificationRequest { public init(identifier: String, content: UNNotificationContent, trigger: UNNotificationTrigger?) {} }
public struct UNAuthorizationOptions: OptionSet { public let rawValue: UInt; public init(rawValue: UInt) { self.rawValue = rawValue }; public static let alert = UNAuthorizationOptions(rawValue: 4), sound = UNAuthorizationOptions(rawValue: 2), badge = UNAuthorizationOptions(rawValue: 1) }
public enum UNAuthorizationStatus: Int { case notDetermined, denied, authorized, provisional, ephemeral }
open class UNNotificationSettings { public var authorizationStatus: UNAuthorizationStatus { .notDetermined } }
open class UNUserNotificationCenter {
    public static func current() -> UNUserNotificationCenter { UNUserNotificationCenter() }
    public func requestAuthorization(options: UNAuthorizationOptions = []) async throws -> Bool { true }
    public func notificationSettings() async -> UNNotificationSettings { UNNotificationSettings() }
    public func add(_ request: UNNotificationRequest) async throws {}
    public func removeAllPendingNotificationRequests() {}
    public func removePendingNotificationRequests(withIdentifiers: [String]) {}
}
