import Foundation
// Attrappe für StoreKit 2 (nur die Teile, die PlanService braucht), damit check.sh den Dienst unter Linux typprüfen kann.
public struct PriceFormatStyle: Hashable { public init() {} }
public extension Decimal { func formatted(_ style: PriceFormatStyle) -> String { return "" } }
public struct Product: Identifiable, Hashable {
    public let id: String
    public var displayPrice: String
    public var price: Decimal
    public var priceFormatStyle: PriceFormatStyle
    public static func products(for identifiers: some Collection<String>) async throws -> [Product] { return [] }
    public func purchase() async throws -> PurchaseResult { return .userCancelled }
}
public enum VerificationResult<SignedType> { case unverified(SignedType, Error), verified(SignedType)
    public var jwsRepresentation: String { return "" } }
public struct Transaction {
    public var productID: String
    public var revocationDate: Date?
    public var expirationDate: Date?
    public func finish() async {}
    public static var updates: AsyncStream<VerificationResult<Transaction>> { return AsyncStream { $0.finish() } }
    public static var currentEntitlements: AsyncStream<VerificationResult<Transaction>> { return AsyncStream { $0.finish() } }
}
public enum PurchaseResult { case success(VerificationResult<Transaction>), userCancelled, pending }
public enum AppStore { public static func sync() async throws {} }
