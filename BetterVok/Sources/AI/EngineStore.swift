import Foundation
import Combine

/// Zentrale Verwaltung der KI-Engines: Auswahl, Download-Status der lokalen Modelle,
/// BYOK-Anbieter mit Adresse/Modell/Bild-Schalter (UserDefaults) und Schlüssel (nur Keychain).
/// Erfüllt `EngineProviding` aus dem Vertrag.
@MainActor
final class EngineStore: EngineProviding {

    private enum Keys {
        static let selected = "bettervok.engine.selected"
        static let provider = "bettervok.byok.provider"
        static let maxChoice = "bettervok.max.choice"
        /// Flag, das nach erfolgreichem Laden eines lokalen Modells gesetzt wird.
        static func modelReady(_ kind: EngineKind) -> String {
            return "bettervok.model.ready." + kind.rawValue
        }
        static func url(_ p: BYOKProvider) -> String { return "bettervok.byok.\(p.rawValue).url" }
        static func model(_ p: BYOKProvider) -> String { return "bettervok.byok.\(p.rawValue).model" }
        static func vision(_ p: BYOKProvider) -> String { return "bettervok.byok.\(p.rawValue).vision" }
    }

    /// Vom Nutzer geänderte Werte eines Anbieters. nil = Standardwert aus `ByokDefaults`.
    private struct Override: Equatable {
        var baseURL: String? = nil
        var model: String? = nil
        var vision: Bool? = nil
    }

    // MARK: Zustand

    @Published var selected: EngineKind {
        didSet { defaults.set(selected.rawValue, forKey: Keys.selected) }
    }

    @Published private(set) var modelStates: [EngineKind: ModelState]

    /// Max-Guthaben statt eigenem Schlüssel: Claude oder ChatGPT über den Max-Server. nil = eigener Schlüssel.
    @Published private(set) var maxChoice: MaxModel? = nil
    private var maxBag = Set<AnyCancellable>()

    @Published var byokProvider: BYOKProvider {
        didSet { defaults.set(byokProvider.rawValue, forKey: Keys.provider) }
    }

    /// Zwischenspeicher, ob je Anbieter ein Schlüssel in der Keychain liegt (die Oberfläche fragt oft, die Keychain nicht).
    @Published private var keyPresence: [BYOKProvider: Bool]
    @Published private var overrides: [BYOKProvider: Override]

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
        var stored: [BYOKProvider: Override] = [:]
        for provider in BYOKProvider.allCases {
            presence[provider] = KeychainStore.read(account: provider.rawValue) != nil
            var o = Override()
            if let u = defaults.string(forKey: Keys.url(provider)), !u.isEmpty { o.baseURL = u }
            if let m = defaults.string(forKey: Keys.model(provider)), !m.isEmpty { o.model = m }
            if defaults.object(forKey: Keys.vision(provider)) != nil { o.vision = defaults.bool(forKey: Keys.vision(provider)) }
            stored[provider] = o
        }
        self.keyPresence = presence
        self.overrides = stored
        self.maxChoice = defaults.string(forKey: Keys.maxChoice).flatMap { MaxModel(rawValue: $0) }
        // Token, Verbrauch oder Abo ändern sich im Hintergrund: die Oberfläche soll es mitbekommen.
        MaxCloud.shared.objectWillChange.sink { [weak self] _ in
            DispatchQueue.main.async { self?.objectWillChange.send() }
        }.store(in: &maxBag)
    }

    // MARK: Max-Guthaben

    /// Max-Guthaben ist gewählt UND wirklich nutzbar (echtes Max-Abo, Server eingerichtet).
    var maxActive: Bool { return maxChoice != nil && MaxCloud.shared.isReady }

    /// Nutzt das Max-Guthaben (Claude oder ChatGPT); nil schaltet zurück auf den eigenen Schlüssel.
    func useMax(_ choice: MaxModel?) {
        maxChoice = choice
        if let c = choice {
            defaults.set(c.rawValue, forKey: Keys.maxChoice)
            selected = .byok
        } else {
            defaults.removeObject(forKey: Keys.maxChoice)
        }
    }

    // MARK: EngineProviding: Apple

    var appleIntelligenceAvailable: Bool {
        return AppleIntelligence.isAvailable
    }

    /// Ruft die UI zum Neuberechnen auf (z. B. nach Rückkehr in die App, wenn sich die
    /// Apple-Intelligence-Verfügbarkeit geändert haben könnte).
    func refreshAvailability() {
        objectWillChange.send()
    }

    // MARK: EngineProviding: BYOK

    /// Schlüssel für den gewählten Anbieter vorhanden (oder nicht nötig, z. B. Ollama).
    var hasByokKey: Bool {
        if maxActive { return true }
        if !byokProvider.needsKey { return true }
        return keyPresence[byokProvider] ?? false
    }

    func config(for provider: BYOKProvider) -> ProviderConfig {
        let o = overrides[provider] ?? Override()
        let url = o.baseURL ?? ByokDefaults.baseURL(for: provider)
        let model = o.model ?? ByokDefaults.defaultModel(for: provider)
        let vision = o.vision ?? ByokDefaults.guessVision(provider: provider, model: model)
        return ProviderConfig(provider: provider, baseURL: url, model: model,
                              hasKey: keyPresence[provider] ?? false, supportsVision: vision)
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

    func setModel(_ model: String, for provider: BYOKProvider) {
        let trimmed = model.trimmingCharacters(in: .whitespacesAndNewlines)
        var o = overrides[provider] ?? Override()
        // Leer oder gleich dem Standard: Eintrag weglassen (Standard kann sich in einer neuen Version ändern).
        o.model = (trimmed.isEmpty || trimmed == ByokDefaults.defaultModel(for: provider)) ? nil : trimmed
        store(o, for: provider)
    }

    func setBaseURL(_ url: String, for provider: BYOKProvider) {
        let trimmed = url.trimmingCharacters(in: .whitespacesAndNewlines)
        var o = overrides[provider] ?? Override()
        o.baseURL = (trimmed.isEmpty || trimmed == ByokDefaults.baseURL(for: provider)) ? nil : trimmed
        store(o, for: provider)
    }

    func setVision(_ on: Bool, for provider: BYOKProvider) {
        var o = overrides[provider] ?? Override()
        o.vision = on
        store(o, for: provider)
    }

    /// Schreibt die Änderungen in UserDefaults und stößt die Oberfläche nur bei echter Änderung an.
    private func store(_ o: Override, for provider: BYOKProvider) {
        if overrides[provider] == o { return }
        overrides[provider] = o
        setOrRemove(o.baseURL, key: Keys.url(provider))
        setOrRemove(o.model, key: Keys.model(provider))
        if let v = o.vision { defaults.set(v, forKey: Keys.vision(provider)) } else { defaults.removeObject(forKey: Keys.vision(provider)) }
    }

    private func setOrRemove(_ value: String?, key: String) {
        if let v = value { defaults.set(v, forKey: key) } else { defaults.removeObject(forKey: key) }
    }

    /// Baut die BYOK-Engine für einen Anbieter. nil, wenn Schlüssel, Adresse oder Modell fehlen.
    private func byokEngine(for provider: BYOKProvider) -> ByokEngine? {
        if let m = maxChoice, let e = MaxCloud.shared.engine(m) { return e }
        let cfg = config(for: provider)
        let key = KeychainStore.read(account: provider.rawValue) ?? ""
        if provider.needsKey && key.isEmpty { return nil }
        if cfg.model.isEmpty { return nil }
        if ByokDefaults.requiresBaseURL(provider) && cfg.baseURL.trimmingCharacters(in: .whitespaces).isEmpty { return nil }
        return ByokEngine(config: cfg, apiKey: key)
    }

    /// Schickt eine winzige Testanfrage; nil bei Erfolg, sonst eine deutsche Fehlermeldung.
    func testConnection(_ provider: BYOKProvider) async -> String? {
        let cfg = config(for: provider)
        let key = KeychainStore.read(account: provider.rawValue) ?? ""
        let engine = ByokEngine(config: cfg, apiKey: key)
        if let problem = engine.setupProblem() { return problem }
        do {
            try await engine.ping()
            return nil
        } catch is CancellationError {
            return "Abgebrochen."
        } catch {
            return error.localizedDescription
        }
    }

    /// Modellliste des Anbieters (GET /models). Leer bei Fehler.
    func fetchModels(_ provider: BYOKProvider) async -> [String] {
        let cfg = config(for: provider)
        let key = KeychainStore.read(account: provider.rawValue) ?? ""
        let engine = ByokEngine(config: cfg, apiKey: key)
        return await engine.listModels()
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

    /// Reihenfolge: gewählte Engine, dann Apple, dann ein eingerichteter eigener Schlüssel, dann geladene lokale Modelle.
    func bestAvailableEngine() -> LLMEngine? {
        if let chosen = engine(for: selected) { return chosen }
        if let apple = engine(for: .apple) { return apple }
        if let own = engine(for: .byok) { return own }
        // geladene lokale Modelle: das größte zuerst (besser), dann die kleineren
        for k in EngineKind.allCases.sorted(by: { $0.downloadMB > $1.downloadMB }) where k.isLocalDownload {
            if let e = engine(for: k) { return e }
        }
        return nil
    }

    /// Beste Engine mit Bildverständnis. Nur, wenn bewusst „Eigener Schlüssel“ gewählt ist, der Anbieter eingerichtet ist
    /// und sein Bild-Schalter an ist: Fotos verlassen das Gerät nie, ohne dass der Nutzer die Cloud gewählt hat.
    func visionEngine() -> LLMEngine? {
        guard selected == .byok else { return nil }
        guard let e = byokEngine(for: byokProvider), e.supportsVision else { return nil }
        return e
    }

    // MARK: Zusätze (nicht im Vertrag; billig genug für Oberflächen-Berechnungen, ohne Keychain)

    /// Gibt es gerade irgendeine nutzbare Engine? (Für das Offline-Banner; liest die Keychain nicht.)
    var hasUsableEngine: Bool {
        if canUse(selected) { return true }
        if AppleIntelligence.isAvailable { return true }
        if canUse(.byok) { return true }
        return EngineKind.allCases.contains { $0.isLocalDownload && canUse($0) }
    }

    /// Ist ein Cloud-Modell mit Bildverständnis eingerichtet und gewählt?
    var hasVision: Bool {
        guard selected == .byok, canUse(.byok) else { return false }
        if maxActive { return true }
        return config(for: byokProvider).supportsVision
    }

    /// Kurzer Name der aktiven Engine für Anzeigen („Apple Intelligence“, „Claude (claude-sonnet-4-5)“ …).
    var activeEngineName: String {
        let kind: EngineKind
        if canUse(selected) { kind = selected }
        else if AppleIntelligence.isAvailable { kind = .apple }
        else if canUse(.byok) { kind = .byok }
        else if let k = EngineKind.allCases.sorted(by: { $0.downloadMB > $1.downloadMB }).first(where: { $0.isLocalDownload && canUse($0) }) { kind = k }
        else { return "keine KI" }
        if kind == .byok {
            if maxActive, let m = maxChoice { return "Max · \(m.title)" }
            let cfg = config(for: byokProvider)
            return cfg.model.isEmpty ? byokProvider.title : "\(byokProvider.title) · \(cfg.model)"
        }
        return kind.title
    }

    private func canUse(_ kind: EngineKind) -> Bool {
        switch kind {
        case .apple:
            return AppleIntelligence.isAvailable
        case .gemma3_1b, .qwen3_0_6b, .llama3_2_1b, .qwen2_5_1_5b, .qwen3_1_7b, .llama3_2_3b, .qwen2_5_3b, .phi3_5_mini, .qwen3_4b, .qwen3_8b:
            return state(of: kind) == .ready
        case .byok:
            if maxActive { return true }
            let p = byokProvider
            let cfg = config(for: p)
            if p.needsKey && !(keyPresence[p] ?? false) { return false }
            if cfg.model.isEmpty { return false }
            if ByokDefaults.requiresBaseURL(p) && cfg.baseURL.trimmingCharacters(in: .whitespaces).isEmpty { return false }
            return true
        }
    }

    private func engine(for kind: EngineKind) -> LLMEngine? {
        switch kind {
        case .apple:
            return AppleIntelligence.makeEngine()
        case .gemma3_1b, .qwen3_0_6b, .llama3_2_1b, .qwen2_5_1_5b, .qwen3_1_7b, .llama3_2_3b, .qwen2_5_3b, .phi3_5_mini, .qwen3_4b, .qwen3_8b:
            guard state(of: kind) == .ready else { return nil }
            return MLXEngine(kind: kind)
        case .byok:
            return byokEngine(for: byokProvider)
        }
    }
}
