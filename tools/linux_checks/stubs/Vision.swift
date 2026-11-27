import Foundation
import CoreGraphics
public enum CGImagePropertyOrientation: UInt32 { case up = 1 }
open class VNRequest { public var results: [Any]? { nil } }
public struct VNRequestTextRecognitionLevel: RawRepresentable { public let rawValue: Int; public init(rawValue: Int) { self.rawValue = rawValue }; public static let accurate = VNRequestTextRecognitionLevel(rawValue: 0), fast = VNRequestTextRecognitionLevel(rawValue: 1) }
open class VNRecognizeTextRequest: VNRequest {
    public override init() {}
    public var recognitionLevel: VNRequestTextRecognitionLevel = .accurate
    public var recognitionLanguages: [String] = []
    public var usesLanguageCorrection = true
    public var automaticallyDetectsLanguage = false
    public var minimumTextHeight: Float = 0
    public func supportedRecognitionLanguages() throws -> [String] { [] }
}
open class VNObservation {}
open class VNRectangleObservation: VNObservation { public var boundingBox: CGRect { .zero }; public var topLeft: CGPoint { .zero }; public var topRight: CGPoint { .zero }; public var bottomLeft: CGPoint { .zero }; public var bottomRight: CGPoint { .zero } }
open class VNRecognizedText { public var string: String { "" }; public var confidence: Float { 0 }; public func boundingBox(for range: Range<String.Index>) throws -> VNRectangleObservation? { nil } }
open class VNRecognizedTextObservation: VNRectangleObservation { public func topCandidates(_ n: Int) -> [VNRecognizedText] { [] } }
open class VNImageRequestHandler { public init(cgImage: CGImage, orientation: CGImagePropertyOrientation, options: [String: Any] = [:]) {}; public func perform(_ requests: [VNRequest]) throws {} }
