import SwiftUI

// ============================================================================
// KI-Bausteine, die Onboarding und Einstellungen teilen: Modell-Download, Schlüssel-Editor (alle 14 Anbieter).
// Ehrlich: Apple Intelligence, Gemma und Qwen sind Text-Modelle. Bilder versteht nur ein Cloud-Modell mit Bild-Eingabe.
// ============================================================================

/// Beschreibung je Engine (Texte für Karten).
enum EngineInfo {
    static func size(_ k: EngineKind) -> String {
        guard k.isLocalDownload else { return "" }
        if k.downloadMB >= 1000 {
            let gb = String(format: "%.1f", Double(k.downloadMB) / 1000).replacingOccurrences(of: ".", with: ",")
            return "ca. \(gb) GB Download"
        }
        return "ca. \(k.downloadMB) MB Download"
    }

    /// Hinweis, wenn das Gerät zu wenig Arbeitsspeicher hat.
    static func tooBig(_ k: EngineKind) -> String {
        let gb = Int(k.minRAMGB.rounded(.up))
        return "Braucht etwa \(gb) GB Arbeitsspeicher oder mehr – auf diesem Gerät nicht verfügbar."
    }

    static func detail(_ k: EngineKind) -> String {
        switch k {
        case .apple: return "Läuft auf dem Gerät, ohne Download. Nur auf unterstützten Geräten mit iOS 26. Versteht nur Text."
        case .gemma3_1b: return "Läuft auf dem Gerät und ohne Netz. Versteht nur Text. Fotos liest dann die Texterkennung."
        case .qwen3_0_6b: return "Kleiner und schneller, läuft ohne Netz. Versteht nur Text, antwortet knapper."
        case .llama3_2_1b: return "Metas kleines Modell: schnell, gut für kurze Hinweise. Läuft ohne Netz, nur Text."
        case .qwen2_5_1_5b: return "Solides Deutsch bei wenig Platz. Läuft ohne Netz, nur Text."
        case .qwen3_1_7b: return "Neuer als Qwen2.5, erklärt klarer als die 0,6B-Fassung. Läuft ohne Netz, nur Text."
        case .llama3_2_3b: return "Spürbar klüger als die 1B-Fassung, braucht aber ein neueres iPhone. Läuft ohne Netz, nur Text."
        case .qwen2_5_3b: return "Gutes Deutsch und saubere Erklärungen. Läuft ohne Netz, nur Text."
        case .phi3_5_mini: return "Microsofts kompaktes Modell: stark bei Logik und Grammatik-Erklärungen. Läuft ohne Netz, nur Text."
        case .qwen3_4b: return "Das beste Gleichgewicht aus Tempo und Qualität für iPhone Pro und iPad. Läuft ohne Netz, nur Text."
        case .qwen3_8b: return "Das größte Modell, nur für iPads mit sehr viel Arbeitsspeicher. Läuft ohne Netz, nur Text."
        case .byok: return "Dein eigener Schlüssel (Claude, GPT, Gemini und mehr). Braucht Netz. Modelle mit Bild-Eingabe verstehen Fotos wirklich."
        }
    }
}

/// Laden, Fortschritt, Abbrechen, Löschen für ein lokales Modell.
@MainActor struct EngineDownloadControls: View {
    let kind: EngineKind
    @EnvironmentObject private var engines: EngineStore

    var body: some View {
        let state = engines.modelStates[kind] ?? ModelState.notDownloaded
        return VStack(alignment: .leading, spacing: 8) {
            switch state {
            case .notDownloaded:
                ChunkyButton(tone: .blue, small: true, action: { engines.download(kind) }, label: { Text("Laden · \(EngineInfo.size(kind))") })
            case .downloading(let p):
                BVProgressBar(value: p, tint: Theme.blueT, height: 10)
                HStack {
                    Text("Lädt … \(Int(p * 100)) %").bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.blueInk)
                    Spacer()
                    Button("Abbrechen") { engines.cancelDownload(kind) }
                        .bvFont(14, .heavy, relativeTo: .footnote)
                        .foregroundStyle(Theme.redInk)
                        .frame(minHeight: 44)
                }
            case .ready:
                HStack(spacing: 8) {
                    ArtIcon.ic("check", 20, tint: Theme.green)
                    Text("Geladen und bereit").bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.greenInk)
                    Spacer()
                    Button("Löschen") { engines.deleteModel(kind) }
                        .bvFont(14, .heavy, relativeTo: .footnote)
                        .foregroundStyle(Theme.redInk)
                        .frame(minHeight: 44)
                }
            case .failed(let msg):
                NoticeCard(style: .error, text: "Das Laden hat nicht geklappt", detail: msg)
                ChunkyButton(tone: .blue, small: true, action: { engines.download(kind) }, label: { Text("Nochmal versuchen") })
            }
        }
    }
}

/// Anbieter-Auswahl, Schlüssel, Modell, URL, Bild-Schalter, Test und Modellliste.
@MainActor struct ByokEditor: View {
    @EnvironmentObject private var engines: EngineStore
    var compact = false

    @State private var keyInput = ""
    @State private var model = ""
    @State private var baseURL = ""
    @State private var vision = false
    @State private var hasKey = false
    @State private var models: [String] = []
    @State private var loadingModels = false
    @State private var modelsNote: String? = nil
    @State private var testState: TestState = .idle
    @State private var loadedFor: BYOKProvider? = nil

    private enum TestState: Equatable { case idle, running, ok, fail(String) }

    private var provider: BYOKProvider { return engines.byokProvider }
    private var urlEditable: Bool { return provider == .ollama || provider == .lmstudio || provider == .custom }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            providerMenu

            if provider.needsKey {
                keySection
            } else {
                Text("Für \(provider.title) ist meistens kein Schlüssel nötig. Trage die Adresse deines Rechners im WLAN ein.")
                    .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            }

            fieldBlock(title: "Modell") {
                BVField(placeholder: "Modellname", text: $model, capitalization: .never) { saveModel() }
                    .onChange(of: model) { _, _ in saveModel() }
            }

            if urlEditable || !compact {
                fieldBlock(title: urlEditable ? "Adresse (Pflicht)" : "Adresse (Standard des Anbieters)") {
                    BVField(placeholder: "https://…", text: $baseURL, keyboard: .URL, capitalization: .never) { saveURL() }
                        .onChange(of: baseURL) { _, _ in saveURL() }
                }
            }

            BVToggleRow(title: "Dieses Modell versteht Bilder", detail: "Nur dann schickt die App Fotos direkt an die KI. Sonst liest die Texterkennung das Foto.", isOn: $vision)
                .onChange(of: vision) { _, v in engines.setVision(v, for: provider) }

            if !compact { modelList }

            testSection
        }
        .onAppear { load() }
        .onChange(of: engines.byokProvider) { _, _ in load() }
    }

    // MARK: Teile

    private var providerMenu: some View {
        Menu {
            ForEach(BYOKProvider.allCases) { p in
                Button(p.title) { engines.byokProvider = p }
            }
        } label: {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Anbieter").bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
                    Text(provider.title).bvFont(17, .heavy).foregroundStyle(Theme.ink)
                }
                Spacer()
                ArtIcon.ic("caret", 18, tint: Theme.wolf)
            }
            .padding(.horizontal, 14)
            .frame(minHeight: 56)
            .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(Theme.polar))
            .overlay(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).strokeBorder(Theme.swan, lineWidth: 2))
        }
        .accessibilityLabel("Anbieter wählen, jetzt \(provider.title)")
    }

    private var keySection: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("API-Schlüssel").bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
            if hasKey {
                HStack(spacing: 8) {
                    ArtIcon.ic("lock", 20, tint: Theme.green)
                    Text("Schlüssel gespeichert (nur in der Keychain)").bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.greenInk)
                    Spacer()
                    Button("Entfernen") {
                        engines.clearByokKey(for: provider)
                        hasKey = false
                        testState = .idle
                    }
                    .bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.redInk).frame(minHeight: 44)
                }
            } else {
                BVField(placeholder: "Schlüssel einfügen", text: $keyInput, capitalization: .never, secure: true) { saveKey() }
                ChunkyButton(tone: .blue, small: true, action: { saveKey() }, label: { Text("Schlüssel speichern") })
                    .disabled(keyInput.trimmingCharacters(in: .whitespaces).isEmpty)
                Text("Der Schlüssel bleibt auf diesem Gerät in der Keychain. Anfragen gehen direkt an den Anbieter.")
                    .bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf)
            }
        }
    }

    private var modelList: some View {
        VStack(alignment: .leading, spacing: 8) {
            ChunkyButton(tone: .white, small: true, action: { fetchModels() }, label: { Text(loadingModels ? "Lädt …" : "Modellliste laden") })
                .disabled(loadingModels)
            if let n = modelsNote {
                Text(n).bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf)
            }
            if !models.isEmpty {
                FlowLayout(spacing: 8, lineSpacing: 8) {
                    ForEach(models.prefix(60), id: \.self) { m in
                        BVChip(title: m, selected: m == model) { model = m }
                    }
                }
            }
        }
    }

    private var testSection: some View {
        VStack(alignment: .leading, spacing: 8) {
            ChunkyButton(tone: .green, small: true, action: { runTest() }, label: { Text(testState == .running ? "Testet …" : "Verbindung testen") })
                .disabled(testState == .running)
            switch testState {
            case .ok: NoticeCard(style: .good, text: "Verbindung steht.", detail: "Die Testanfrage kam an.")
            case .fail(let msg): NoticeCard(style: .error, text: "Das hat nicht geklappt.", detail: msg)
            default: EmptyView()
            }
        }
    }

    private func fieldBlock<C: View>(title: String, @ViewBuilder content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.wolf)
            content()
        }
    }

    // MARK: Aktionen

    private func load() {
        let p = provider
        let cfg = engines.config(for: p)
        model = cfg.model
        baseURL = cfg.baseURL
        vision = cfg.supportsVision
        hasKey = cfg.hasKey && p.needsKey
        keyInput = ""
        models = []
        modelsNote = nil
        testState = .idle
        loadedFor = p
    }

    private func saveModel() {
        guard loadedFor == provider else { return }
        engines.setModel(model.trimmingCharacters(in: .whitespacesAndNewlines), for: provider)
    }

    private func saveURL() {
        guard loadedFor == provider else { return }
        engines.setBaseURL(baseURL.trimmingCharacters(in: .whitespacesAndNewlines), for: provider)
    }

    private func saveKey() {
        let k = keyInput.trimmingCharacters(in: .whitespacesAndNewlines)
        if k.isEmpty { return }
        engines.setByokKey(k, for: provider)
        keyInput = ""
        hasKey = true
    }

    private func fetchModels() {
        loadingModels = true
        modelsNote = nil
        let p = provider
        Task {
            let list = await engines.fetchModels(p)
            loadingModels = false
            if provider != p { return }
            models = list
            modelsNote = list.isEmpty ? "Keine Liste erhalten. Prüfe Schlüssel und Adresse oder trage den Modellnamen von Hand ein." : "\(list.count) Modelle gefunden. Tippe eines an."
        }
    }

    private func runTest() {
        saveModel()
        saveURL()
        testState = .running
        let p = provider
        Task {
            let result = await engines.testConnection(p)
            if provider != p { return }
            if let msg = result { testState = .fail(msg) } else { testState = .ok }
        }
    }
}
