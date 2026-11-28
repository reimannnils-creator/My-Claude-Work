import Foundation
import FoundationNetworking
// Nur für die Linux-Prüfung: gibt es in Apples Foundation, aber nicht in swift-corelibs-foundation.
struct CompatAsyncBytes: AsyncSequence {
    typealias Element = UInt8
    struct AsyncIterator: AsyncIteratorProtocol { mutating func next() async throws -> UInt8? { nil } }
    func makeAsyncIterator() -> AsyncIterator { AsyncIterator() }
    struct Lines: AsyncSequence { typealias Element = String
        struct AsyncIterator: AsyncIteratorProtocol { mutating func next() async throws -> String? { nil } }
        func makeAsyncIterator() -> AsyncIterator { AsyncIterator() } }
    var lines: Lines { Lines() }
}
extension URLSession {
    typealias AsyncBytes = CompatAsyncBytes
    func bytes(for request: URLRequest) async throws -> (CompatAsyncBytes, URLResponse) { fatalError() }
}
func CFAbsoluteTimeGetCurrent() -> Double { Date().timeIntervalSinceReferenceDate }

// Services/Feedback.swift fragt ScreenshotMode (liegt in UI/, wird hier nicht geprüft): Attrappe ohne Screenshot-Modus.
enum ScreenshotMode { static var tab: Int? { return nil } }
