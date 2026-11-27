import Foundation
public struct ModelConfiguration { public init(id: String) {} }
public struct UserInput { public init(messages: [[String: Any]]) {} }
public struct LMInput {}
public struct GenerateParameters { public init(temperature: Float = 0.6) {} }
public enum GenerateDisposition { case more, stop }
public protocol Tokenizer { func decode(tokens: [Int]) -> String }
public protocol UserInputProcessor { func prepare(input: UserInput) async throws -> LMInput }
public struct ModelContext { public var processor: any UserInputProcessor; public var tokenizer: any Tokenizer }
public final class ModelContainer { public func perform<R>(_ action: @Sendable (ModelContext) async throws -> R) async throws -> R { fatalError() } }
public struct GenerateResult {}
public func generate(input: LMInput, parameters: GenerateParameters, context: ModelContext, didGenerate: ([Int]) -> GenerateDisposition) throws -> GenerateResult { GenerateResult() }
