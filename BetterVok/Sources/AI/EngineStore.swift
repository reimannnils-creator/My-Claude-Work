import Foundation
import Combine

/// Zentrale Verwaltung der KI-Engines: Auswahl, Download-Status der lokalen Modelle,
/// BYOK-Anbieter/Schlüssel. Erfüllt `EngineProviding` aus dem Vertrag.
@MainActor
final class EngineStore: EngineProviding {

    private enum Keys {
        static let selected = "bettervok.engine.selected"
        static let provider = "bettervok.byok.provider"
        /// Flag, das nach erfolgreichem Laden eines lokalen Modells gesetzt wird.
        static func modelReady(_ kind: EngineKind) -> String {
            return "bettervok.model.ready." + kind.rawValue
        }
    }

    // MARK: Zustand

    @Published var selected: EngineKind {
        didSet { defaults.set(selected.rawValue, forKey: Keys.selected) }
    }

    @Published private(set) var modelStates: [EngineKind: ModelState]

    @Published var byokProvider: BYOKProvider {
        didSet { defaults.set(byokProvider.rawValue, forKey: Keys.provider) }
    }

    /// Zwischenspeicher, ob je Anbieter ein Schlüssel in der Keychain liegt.
    @Published private var keyPresence: [BYOKProvider: Bool]

    private let defaults: UserDefaults
    private var downloadTasks: [EngineKind: Task<Void, Never>] = [:]
    private var downloadTokens: [EngineKind: UUID] = [:]

    // MARK: Init

    init() {
        let defaults = UserDefaults.standard
        self.defaults = defaults

        let storedKind = defaults.string(forKey: Keys.selected).flatMap { EngineKind(rawValue: $0) }
        self.selected = storedKind ?? (AppleIntelligence.isAvailable ? .apple : .gemma3_1b)

        let storedProvider = defaults.string(forKey: Keys.provider).flatMap { BYOKProvider(rawValue: $0) }
        self.byokProvider = storedProvider ?? .anthropic

        var states: [EngineKind: ModelState] = [:]
        for kind in EngineKind.allCases where kind.isLocalDownload {
            states[kind] = defaults.bool(forKey: Keys.modelReady(kind)) ? .ready : .notDownloaded
        }
        self.modelStates = states

        var presence: [BYOKProvider: Bool] = [:]
        for provider in BYOKProvider.allCases {
            presence[provider] = KeychainStore.read(account: provider.rawValue) != nil
        }
        self.keyPresence = presence
    }

    // MARK: EngineProviding: Apple / BYOK

    var appleIntelligenceAvailable: Bool {
        return AppleIntelligence.isAvailable
    }

    /// Ruft die UI zum Neuberechnen auf (z. B. nach Rückkehr in die App, wenn sich die
    /// Apple-Intelligence-Verfügbarkeit geändert haben könnte).
    func refreshAvailability() {
        objectWillChange.send()
    }

    var hasByokKey: Bool {
        return keyPresence[byokProvider] ?? false
    }

    func setByokKey(_ key: String, for provider: BYOKProvider) {
        let trimmed = key.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty {
            clearByokKey(for: provider)
            return
        }
        let saved = KeychainStore.save(trimmed, account: provider.rawValue)
        keyPresence[provider] = saved
    }

    func clearByokKey(for provider: BYOKProvider) {
        KeychainStore.remove(account: provider.rawValue)
        keyPresence[provider] = false
    }

    // MARK: EngineProviding: lokale Modelle

    private func state(of kind: EngineKind) -> ModelState {
        return modelStates[kind] ?? .notDownloaded
    }

    func download(_ kind: EngineKind) {
        guard kind.isLocalDownload else { return }
        switch state(of: kind) {
        case .downloading, .ready:
            return
        case .notDownloaded, .failed:
            break
        }

        downloadTasks[kind]?.cancel()
        let token = UUID()
        downloadTokens[kind] = token
        modelStates[kind] = .downloading(0)

        // Wird von beliebigen Threads aufgerufen und springt auf den MainActor zurück.
        let report: @Sendable (Double) -> Void = { [self] fraction in
            Task { @MainActor in
                self.updateProgress(kind, token: token, fraction: fraction)
            }
        }

        downloadTasks[kind] = Task { [self] in
            do {
                try await MLXModelHub.shared.load(kind, progress: report)
                self.finishDownload(kind, token: token, error: nil, cancelled: false)
            } catch {
                self.finishDownload(kind, token: token, error: error, cancelled: Task.isCancelled)
            }
        }
    }

    func cancelDownload(_ kind: EngineKind) {
        downloadTasks[kind]?.cancel()
        downloadTasks[kind] = nil
        downloadTokens[kind] = nil
        if case .downloading = state(of: kind) {
            modelStates[kind] = .notDownloaded
        }
    }

    func deleteModel(_ kind: EngineKind) {
        guard kind.isLocalDownload else { return }
        cancelDownload(kind)
        // Dateien sofort löschen (schnell), geladenen Container danach aus dem Speicher werfen.
        MLXModelHub.deleteFiles(for: kind)
        Task { await MLXModelHub.shared.evict(kind) }
        defaults.set(false, forKey: Keys.modelReady(kind))
        modelStates[kind] = .notDownloaded
    }

    private func updateProgress(_ kind: EngineKind, token: UUID, fraction: Double) {
        guard downloadTokens[kind] == token else { return }
        guard case .downloading = state(of: kind) else { return }
        let clamped = min(1.0, max(0.0, fraction))
        modelStates[kind] = .downloading(clamped)
    }

    private func finishDownload(_ kind: EngineKind, token: UUID, error: Error?, cancelled: Bool) {
        guard downloadTokens[kind] == token else { return }
        downloadTokens[kind] = nil
        downloadTasks[kind] = nil
        if let error = error {
            let urlCancelled = (error as? URLError)?.code == .cancelled
            if cancelled || error is CancellationError || urlCancelled {
                modelStates[kind] = .notDownloaded
            } else {
                modelStates[kind] = .failed(error.localizedDescription)
            }
            return
        }
        defaults.set(true, forKey: Keys.modelReady(kind))
        modelStates[kind] = .ready
    }

    // MARK: EngineProviding: Engine-Auswahl

    func currentEngine() -> LLMEngine? {
        return engine(for: selected)
    }

    /// Reihenfolge: gewählte Engine, dann Apple, dann geladenes lokales Modell, dann BYOK.
    func bestAvailableEngine() -> LLMEngine? {
        if let chosen = engine(for: selected) { return chosen }
        if let apple = engine(for: .apple) { return apple }
        if let gemma = engine(for: .gemma3_1b) { return gemma }
        if let qwen = engine(for: .qwen3_0_6b) { return qwen }
        return engine(for: .byok)
    }

    private func engine(for kind: EngineKind) -> LLMEngine? {
        switch kind {
        case .apple:
            return AppleIntelligence.makeEngine()
        case .gemma3_1b, .qwen3_0_6b:
            guard state(of: kind) == .ready else { return nil }
            return MLXEngine(kind: kind)
        case .byok:
            guard let key = KeychainStore.read(account: byokProvider.rawValue) else { return nil }
            return ByokEngine(provider: byokProvider, apiKey: key)
        }
    }
}
