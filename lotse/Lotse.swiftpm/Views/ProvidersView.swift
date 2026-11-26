// ProvidersView.swift – eigene API-Schlüssel (BYOK): Anbieter anlegen, testen, Modelle laden.

import SwiftUI

struct ProvidersView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @Environment(\.isSheetRoot) private var isSheetRoot
    @State private var adding = false

    var body: some View {
        List {
            if store.providers.isEmpty {
                Section {
                    ContentUnavailableView {
                        VStack(spacing: 14) {
                            Illustration(kind: .providers).frame(maxWidth: 260)
                            Text("Noch kein Anbieter")
                        }
                    } description: {
                        Text("Verbinde OpenAI, Anthropic, Google, xAI, Mistral, OpenRouter oder Ollama im Heimnetz. Dein Schlüssel bleibt im Schlüsselbund dieses Geräts.")
                    } actions: {
                        Button("Anbieter verbinden") { adding = true }
                            .buttonStyle(.glassProminent)
                            .tint(Theme.accent)
                    }
                    .listRowBackground(Color.clear)
                }
            } else {
                Section {
                    ForEach(store.providers) { p in
                        NavigationLink {
                            ProviderDetailView(providerID: p.id)
                        } label: {
                            HStack(spacing: 12) {
                                IconTile(symbol: p.kind.symbol, size: 32)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(p.name).font(Typo.body)
                                    HStack(spacing: 4) {
                                        if isReady(p) {
                                            Image(systemName: "checkmark.circle.fill").foregroundStyle(Theme.success)
                                        }
                                        Text(status(p))
                                    }
                                    .font(Typo.footnote)
                                    .foregroundStyle(Theme.inkTertiary)
                                }
                            }
                        }
                    }
                    .onDelete { idx in
                        for i in idx { store.deleteProvider(store.providers[i].id) }
                    }
                } footer: {
                    Text("Dein Schlüssel bleibt im iOS-Schlüsselbund und wird nur direkt an den Anbieter gesendet – Lotse hat keinen eigenen Server. Kosten entstehen beim Anbieter.")
                }
            }
        }
        .paperList()
        .navigationTitle("Anbieter")
        .toolbar {
            SheetCloseToolbar(dismiss: dismiss, isRoot: isSheetRoot)
            ToolbarItem(placement: .primaryAction) {
                Button { adding = true } label: { Image(systemName: "plus") }
                    .accessibilityLabel("Anbieter hinzufügen")
            }
        }
        .sheet(isPresented: $adding) {
            AddProviderSheet()
                .presentationDetents([.large])
        }
    }

    private func isReady(_ p: ProviderConfig) -> Bool {
        (!p.kind.needsKey || store.apiKey(for: p) != nil) && !p.models.isEmpty
    }

    private func status(_ p: ProviderConfig) -> String {
        let hasKey = store.apiKey(for: p) != nil
        if p.kind.needsKey && !hasKey { return "Schlüssel fehlt" }
        if p.models.isEmpty { return "Verbunden · Modelle noch nicht abgerufen" }
        return "Bereit · \(p.models.count) Modelle"
    }
}

struct AddProviderSheet: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var kind: ProviderKind?
    @State private var key = ""
    @State private var baseURL = ""
    @State private var name = ""
    @State private var testing = false
    @State private var error: String?

    private let columns = [GridItem(.adaptive(minimum: 150), spacing: 12)]

    var body: some View {
        NavigationStack {
            Group {
                if let kind {
                    Form {
                        Section {
                            HStack(spacing: 12) {
                                IconTile(symbol: kind.symbol, size: 36)
                                VStack(alignment: .leading) {
                                    Text(kind.displayName).font(.headline)
                                    if let c = kind.consoleURL { Text("Schlüssel erstellen: \(c)").font(Typo.caption).foregroundStyle(Theme.inkTertiary) }
                                }
                            }
                        }
                        Section("Zugang") {
                            TextField("Name", text: $name)
                            if kind.needsKey {
                                SecureField(kind.keyHint, text: $key)
                                    .textInputAutocapitalization(.never)
                                    .autocorrectionDisabled()
                                    .font(Typo.mono)
                            }
                            TextField("Adresse", text: $baseURL)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                                .keyboardType(.URL)
                                .font(Typo.callout)
                        }
                        if kind == .ollama || kind == .lmstudio {
                            Section {
                                Text("Gib die IP-Adresse deines Rechners im WLAN an, z. B. http://192.168.178.20:11434/v1. Auf dem Rechner muss der Server für das Netzwerk freigegeben sein (Ollama: OLLAMA_HOST=0.0.0.0).")
                                    .font(Typo.caption)
                                    .foregroundStyle(Theme.inkSecondary)
                            }
                        }
                        if let error {
                            Section { Text(error).foregroundStyle(Theme.danger).font(Typo.callout) }
                        }
                        Section {
                            Button {
                                Task { await save(kind) }
                            } label: {
                                HStack {
                                    Spacer()
                                    if testing { ProgressView() } else { Text("Verbinden & Modelle laden").fontWeight(.semibold) }
                                    Spacer()
                                }
                            }
                            .disabled(testing || (kind.needsKey && key.trimmingCharacters(in: .whitespaces).isEmpty))
                        }
                    }
                } else {
                    ScrollView {
                        LazyVGrid(columns: columns, spacing: 12) {
                            ForEach(ProviderKind.allCases) { k in
                                Button {
                                    withAnimation(Theme.spring) {
                                        kind = k
                                        baseURL = k.defaultBaseURL
                                        name = k.displayName
                                    }
                                } label: {
                                    VStack(alignment: .leading, spacing: 10) {
                                        IconTile(symbol: k.symbol, size: 34)
                                        Text(k.displayName).font(Typo.bodyMedium).foregroundStyle(Theme.ink)
                                        Text(subtitle(k)).font(Typo.caption).foregroundStyle(Theme.inkTertiary).lineLimit(2).multilineTextAlignment(.leading)
                                    }
                                    .frame(maxWidth: .infinity, minHeight: 110, alignment: .topLeading)
                                    .card(padding: 14)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(16)
                    }
                    .background(AppBackground())
                }
            }
            .navigationTitle(kind == nil ? "Anbieter wählen" : "Verbinden")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(kind == nil ? "Abbrechen" : "Zurück") {
                        if kind == nil { dismiss() } else { withAnimation(Theme.spring) { kind = nil; error = nil } }
                    }
                }
            }
        }
    }

    private func subtitle(_ k: ProviderKind) -> String {
        switch k {
        case .openai: return "GPT-Modelle, Bilder"
        case .anthropic: return "Claude"
        case .gemini: return "Gemini, Bilder"
        case .xai: return "Grok, Bilder"
        case .mistral: return "Mistral, Pixtral"
        case .openrouter: return "Hunderte Modelle, ein Schlüssel"
        case .groq: return "Sehr schnell"
        case .deepseek: return "DeepSeek"
        case .cerebras: return "Extrem schnell, offene Modelle"
        case .together: return "Viele offene Modelle"
        case .fireworks: return "Schnelle offene Modelle"
        case .perplexity: return "Antworten mit Websuche"
        case .moonshot: return "Kimi, lange Kontexte"
        case .qwen: return "Qwen-Modelle"
        case .zai: return "GLM-Modelle"
        case .huggingface: return "Viele Anbieter, ein Schlüssel"
        case .nvidia: return "NVIDIA-gehostete Modelle"
        case .ollama: return "Eigener Rechner im WLAN"
        case .lmstudio: return "Eigener Rechner im WLAN"
        case .custom: return "OpenAI-kompatibler Server"
        }
    }

    private func save(_ kind: ProviderKind) async {
        testing = true
        error = nil
        var p = ProviderConfig(kind: kind, name: name.isEmpty ? kind.displayName : name,
                               baseURL: baseURL.trimmingCharacters(in: .whitespacesAndNewlines))
        let k = key.trimmingCharacters(in: .whitespacesAndNewlines)
        if !k.isEmpty { Keychain.set(k, for: p.keychainAccount) }
        do {
            let models = try await ProviderModels.fetch(p, key: k.isEmpty ? nil : k)
            p.models = models
            p.favoriteModels = ModelCatalog.suggestedFavorites(kind: kind, available: models)
            p.lastChecked = Date()
            store.upsertProvider(p)
            if store.settings.defaultModel == nil, let f = p.favoriteModels.first ?? models.first {
                store.settings.defaultModel = ModelRef(providerID: p.id, modelID: f)
            }
            store.show("\(p.name) verbunden · \(models.count) Modelle", symbol: "checkmark.seal.fill")
            Haptics.success(store)
            dismiss()
        } catch {
            Keychain.delete(p.keychainAccount)
            self.error = error.localizedDescription
            Haptics.error(store)
        }
        testing = false
    }
}

struct ProviderDetailView: View {
    var providerID: String
    @Environment(AppStore.self) private var store
    @State private var key = ""
    @State private var showKey = false
    @State private var loading = false
    @State private var customModel = ""
    @State private var filter = ""

    var body: some View {
        if let p = store.provider(providerID) {
            Form {
                Section("Zugang") {
                    LabeledContent("Typ", value: p.kind.displayName)
                    TextField("Name", text: Binding(get: { p.name }, set: { var n = p; n.name = $0; store.upsertProvider(n) }))
                    TextField("Adresse", text: Binding(get: { p.baseURL }, set: { var n = p; n.baseURL = $0; store.upsertProvider(n) }))
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .font(Typo.callout)
                    if p.kind.needsKey {
                        HStack {
                            Group {
                                if showKey { TextField("Schlüssel", text: $key) } else { SecureField("Schlüssel", text: $key) }
                            }
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .font(Typo.mono)
                            Button { showKey.toggle() } label: { Image(systemName: showKey ? "eye.slash" : "eye") }
                                .buttonStyle(.plain)
                                .foregroundStyle(Theme.inkSecondary)
                        }
                        Button("Schlüssel sichern") {
                            Keychain.set(key.trimmingCharacters(in: .whitespacesAndNewlines), for: p.keychainAccount)
                            store.show("Schlüssel gesichert", symbol: "key.fill")
                        }
                    }
                    Toggle("Aktiv", isOn: Binding(get: { p.enabled }, set: { var n = p; n.enabled = $0; store.upsertProvider(n) }))
                }
                Section {
                    Button {
                        Task { await refresh(p) }
                    } label: {
                        HStack {
                            Label("Modelle neu laden", systemImage: "arrow.clockwise")
                            Spacer()
                            if loading { ProgressView() }
                        }
                    }
                    HStack {
                        TextField("Modell-ID manuell hinzufügen", text: $customModel)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                        Button("Hinzufügen") {
                            let m = customModel.trimmingCharacters(in: .whitespaces)
                            guard !m.isEmpty else { return }
                            var n = p
                            if !n.models.contains(m) { n.models.insert(m, at: 0) }
                            if !n.favoriteModels.contains(m) { n.favoriteModels.insert(m, at: 0) }
                            store.upsertProvider(n)
                            customModel = ""
                        }
                        .disabled(customModel.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                } header: { Text("Modelle") } footer: {
                    Text("Favoriten (Stern) erscheinen in der Schnellauswahl über dem Chat.")
                }
                Section {
                    ForEach(p.models.filter { filter.isEmpty || $0.lowercased().contains(filter.lowercased()) }, id: \.self) { m in
                        HStack {
                            VStack(alignment: .leading, spacing: 1) {
                                Text(ModelCatalog.prettyName(m)).font(Typo.callout.weight(.medium))
                                Text(m).font(Typo.caption).foregroundStyle(Theme.inkTertiary)
                            }
                            Spacer()
                            Button {
                                var n = p
                                if let i = n.favoriteModels.firstIndex(of: m) { n.favoriteModels.remove(at: i) } else { n.favoriteModels.append(m) }
                                store.upsertProvider(n)
                                Haptics.select(store)
                            } label: {
                                Image(systemName: p.favoriteModels.contains(m) ? "star.fill" : "star")
                                    .foregroundStyle(p.favoriteModels.contains(m) ? Color(hex: 0xC28B10) : Theme.inkTertiary)
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel(p.favoriteModels.contains(m) ? "Favorit entfernen" : "Als Favorit")
                        }
                    }
                }
            }
            .paperList()
            .searchable(text: $filter, prompt: "Modelle filtern")
            .navigationTitle(p.name)
            .onAppear { key = store.apiKey(for: p) ?? "" }
        }
    }

    private func refresh(_ p: ProviderConfig) async {
        loading = true
        do {
            var n = p
            n.models = try await ProviderModels.fetch(p, key: store.apiKey(for: p))
            n.lastChecked = Date()
            if n.favoriteModels.isEmpty { n.favoriteModels = ModelCatalog.suggestedFavorites(kind: p.kind, available: n.models) }
            store.upsertProvider(n)
            store.show("\(n.models.count) Modelle geladen")
        } catch {
            store.show(error.localizedDescription, symbol: "exclamationmark.triangle.fill", error: true)
        }
        loading = false
    }
}

enum ProviderModels {
    /// Bekannte Modelle für Anbieter ohne (zuverlässige) Modell-Liste.
    static let fallbackModels: [ProviderKind: [String]] = [
        .perplexity: ["sonar-pro", "sonar", "sonar-reasoning-pro", "sonar-deep-research"],
        .zai: ["glm-4.6", "glm-4.5", "glm-4.5-air"],
        .moonshot: ["kimi-k2.5", "kimi-k2-thinking", "kimi-k2-0905-preview"],
        .qwen: ["qwen3-max", "qwen-plus", "qwen-flash", "qwen3-coder-plus"]
    ]

    static func fetch(_ p: ProviderConfig, key: String?) async throws -> [String] {
        switch p.kind.wire {
        case .anthropic: return try await AnthropicBackend(baseURL: p.baseURL, apiKey: key).listModels()
        case .gemini: return try await GeminiBackend(baseURL: p.baseURL, apiKey: key).listModels()
        case .openai:
            let all: [String]
            do {
                all = try await OpenAIBackend(kind: p.kind, baseURL: p.baseURL, apiKey: key).listModels()
            } catch ProviderError.http(let code, let msg) where code == 404 || code == 405 {
                // Manche Anbieter (z. B. Perplexity) haben keine Modell-Liste – dann bekannte Modelle anbieten.
                if let fallback = fallbackModels[p.kind] { return fallback }
                throw ProviderError.http(code, msg)
            }
            if all.isEmpty, let fallback = fallbackModels[p.kind] { return fallback }
            if p.kind == .openai {
                // Nur Chat-taugliche Modelle anzeigen
                let skip = ["embedding", "whisper", "tts", "dall-e", "moderation", "davinci", "babbage", "audio", "realtime", "transcribe", "search", "image"]
                return all.filter { id in !skip.contains { id.contains($0) } }
            }
            return all
        }
    }
}

