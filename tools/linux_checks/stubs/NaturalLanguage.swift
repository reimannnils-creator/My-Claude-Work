import Foundation
public struct NLLanguage: RawRepresentable, Hashable { public let rawValue: String; public init(rawValue: String) { self.rawValue = rawValue }
    public static let german = NLLanguage(rawValue: "de"), english = NLLanguage(rawValue: "en"), french = NLLanguage(rawValue: "fr"), spanish = NLLanguage(rawValue: "es"), italian = NLLanguage(rawValue: "it"), undetermined = NLLanguage(rawValue: "und") }
open class NLLanguageRecognizer { public init() {}; public var languageConstraints: [NLLanguage] = []; public var dominantLanguage: NLLanguage? { nil }
    public func processString(_ s: String) {}; public func reset() {}; public func languageHypotheses(withMaximum n: Int) -> [NLLanguage: Double] { [:] } }
