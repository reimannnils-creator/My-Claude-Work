import Foundation

/// Zeitlimit für KI-Aufrufe (ein hängender Server soll die Kurserstellung nicht ewig blockieren).
enum AITimeout {
    /// Führt `operation` aus und bricht mit einem deutschen Fehler ab, wenn sie länger als `seconds` dauert.
    static func run<T>(seconds: Double, _ operation: @escaping () async throws -> T) async throws -> T {
        return try await withThrowingTaskGroup(of: T.self) { group in
            group.addTask { try await operation() }
            group.addTask {
                try await Task.sleep(nanoseconds: UInt64(max(1, seconds) * 1_000_000_000))
                throw EngineError.network("Zeitüberschreitung: Die KI antwortet nicht.")
            }
            guard let first = try await group.next() else { throw CancellationError() }
            group.cancelAll()
            return first
        }
    }
}
