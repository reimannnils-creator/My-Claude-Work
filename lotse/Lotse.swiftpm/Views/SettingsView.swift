// SettingsView.swift – Einstellungen mit Unterseiten.

import SwiftUI

struct SettingsView: View {
    @Environment(AppStore.self) private var store
    @Environment(AppRouter.self) private var router
    @Environment(\.dismiss) private var dismiss
    @Environment(\.isSheetRoot) private var isSheetRoot

    var body: some View {
        @Bindable var store = store
        List {
            Section {
                NavigationLink { ProfileSettingsView() } label: {
                    HStack(spacing: 14) {
                        Text(String((store.settings.userName.isEmpty ? "?" : store.settings.userName).prefix(1)).uppercased())
                            .font(.system(size: 22, weight: .semibold))
                            .foregroundStyle(.white)
                            .frame(width: 54, height: 54)
                            .background(Theme.accent, in: Circle())
                        VStack(alignment: .leading, spacing: 2) {
                            Text(store.settings.userName.isEmpty ? "Profil einrichten" : store.settings.userName).font(.title3.weight(.semibold))
                            Text("Name, Über mich, Antwortstil").font(Typo.subhead).foregroundStyle(Theme.inkSecondary)
                        }
                    }
                    .padding(.vertical, 4)
                }
            }

            Section {
                nav("Standardmodell", "star", detail: defaultModelDetail) { DefaultModelsView() }
                nav("Anbieter & Schlüssel", "key", detail: providerDetail) { ProvidersView() }
                nav("Lokale Modelle", "cpu", detail: localDetail) { LocalModelsView() }
                nav("Apple Intelligence", "apple.intelligence", detail: AppleIntelligence.isAvailable ? "Bereit" : "Nicht verfügbar") { AppleSettingsView() }
            } header: {
                Text("Modelle")
            } footer: {
                Text("Modelle auf dem Gerät arbeiten privat und offline. Cloud-Modelle nutzen deinen eigenen Schlüssel – Lotse hat keinen eigenen Server.")
            }

            Section("Gespräche") {
                nav("Antworten", "text.alignleft") { ResponseSettingsView() }
                nav("Erst planen, dann antworten", "list.number", detail: store.settings.autoChain.enabled ? "An" : "Aus") { AutoChainSettingsView() }
                nav("Agenten", "bolt.horizontal.circle", detail: "\(store.settings.agent.maxRounds) Runden") { AgentSettingsView() }
                nav("Bilder", "photo", detail: store.imageEngineReady(store.settings.imageEngine) ? store.settings.imageEngine.shortName : "Einrichten") { ImageSettingsView() }
                nav("Sprache & Stimme", "waveform") { VoiceSettingsView() }
            }

            Section("Darstellung") {
                nav("Farbschema", "paintpalette", detail: AppearanceSettingsView.label(store.settings.appearance)) { AppearanceSettingsView() }
            }

            Section("Datenschutz") {
                nav("Datenschutz & Speicher", "lock", detail: store.settings.appLock ? "Gesperrt" : nil) { DataSettingsView() }
            }

            Section {
                nav("Bedienung", "hand.tap") { BehaviorSettingsView() }
                nav("Werkzeuge", "wrench.adjustable") { ToolSettingsView() }
                nav("Abläufe", "arrow.triangle.branch", detail: store.chains.isEmpty ? nil : "\(store.chains.count)") { ChainsView() }
                nav("Diagnose", "stethoscope") { DiagnosticsView() }
                nav("Statistik", "chart.bar") { UsageStatsView() }
                nav("Über Lotse", "info.circle") { AboutView() }
            } header: {
                Text("Erweitert")
            }
        }
        .paperList()
        .navigationTitle("Einstellungen")
        .toolbar { SheetCloseToolbar(dismiss: dismiss, isRoot: isSheetRoot) }
    }

    private var providerDetail: String {
        let n = store.providers.filter { $0.enabled && (!$0.kind.needsKey || store.apiKey(for: $0) != nil) }.count
        return n == 0 ? "Keine" : "\(n) aktiv"
    }

    private var localDetail: String {
        let n = store.localModels.count
        return n == 0 ? "Keine" : (n == 1 ? "1 Modell" : "\(n) Modelle")
    }

    /// Kurzer Modellname für die Zeile („Sonnet 5.5“ statt „Claude Sonnet 5.5“).
    private var defaultModelDetail: String {
        guard let ref = store.effectiveDefaultModel else { return "Keins" }
        if ref.isApple { return "Apple" }
        var name = store.displayName(ref)
        for prefix in ["Claude ", "Anthropic "] where name.hasPrefix(prefix) {
            name = String(name.dropFirst(prefix.count))
        }
        return name
    }

    private func nav<D: View>(_ title: String, _ symbol: String, tint: Color = Theme.accent, detail: String? = nil, @ViewBuilder destination: @escaping () -> D) -> some View {
        NavigationLink {
            destination().environment(\.isSheetRoot, false)
        } label: {
            HStack(spacing: 12) {
                IconTile(symbol: symbol, tint: tint)
                Text(title)
                    .lineLimit(1)
                    .layoutPriority(1)
                Spacer(minLength: 8)
                if let detail {
                    Text(detail)
                        .foregroundStyle(Theme.inkTertiary)
                        .lineLimit(1)
                        .truncationMode(.tail)
                        .frame(maxWidth: 150, alignment: .trailing)
                }
            }
        }
    }
}

struct ProfileSettingsView: View {
    @Environment(AppStore.self) private var store
    var body: some View {
        @Bindable var store = store
        Form {
            Section {
                TextField("Dein Name", text: $store.settings.userName)
                    .textContentType(.name)
            } header: { Text("Name") } footer: { Text("Damit dich der Assistent persönlich ansprechen kann.") }
            Section {
                TextEditor(text: $store.settings.aboutMe)
                    .frame(minHeight: 120)
            } header: { Text("Über mich") } footer: {
                Text("Beruf, Interessen, Wissensstand, Ziele – alles, was gute Antworten für dich ausmacht.")
            }
            Section {
                Picker("Tonfall", selection: $store.settings.tone) {
                    ForEach(ToneStyle.allCases) { Text($0.label).tag($0) }
                }
                Picker("Länge", selection: $store.settings.length) {
                    ForEach(ResponseLength.allCases) { Text($0.label).tag($0) }
                }
                TextEditor(text: $store.settings.customStyle)
                    .frame(minHeight: 90)
            } header: { Text("Antwortstil") } footer: {
                Text("Eigene Wünsche, z. B. „Erkläre Fachbegriffe kurz“ oder „Duze mich“.")
            }
            Section {
                TextField("Name des Assistenten", text: $store.settings.assistantName)
                TextField("Antwortsprache", text: $store.settings.language)
            } header: { Text("Assistent") }
        }
        .paperList()
        .navigationTitle("Profil")
    }
}

struct DefaultModelsView: View {
    @Environment(AppStore.self) private var store
    @State private var picking: Slot?

    enum Slot: String, Identifiable { case standard, fast, smart; var id: String { rawValue } }

    var body: some View {
        Form {
            Section {
                row("Standard", "Für neue Chats", store.settings.defaultModel, .standard)
                row("Schnell", "Titel, Vorschläge, Gedächtnis", store.settings.fastModel, .fast)
                row("Stark", "Agenten, Planung und schwierige Teilaufgaben", store.settings.smartModel, .smart)
            } footer: {
                Text("Ohne Auswahl nutzt Lotse das jeweils passende verfügbare Modell.")
            }
        }
        .paperList()
        .navigationTitle("Standardmodell")
        .sheet(item: $picking) { slot in
            ModelPickerSheet(selected: current(slot)) { ref in
                switch slot {
                case .standard: store.settings.defaultModel = ref
                case .fast: store.settings.fastModel = ref
                case .smart: store.settings.smartModel = ref
                }
            }
            .presentationDetents([.medium, .large])
        }
    }

    private func current(_ s: Slot) -> ModelRef? {
        switch s {
        case .standard: return store.settings.defaultModel
        case .fast: return store.settings.fastModel
        case .smart: return store.settings.smartModel
        }
    }

    private func row(_ title: String, _ sub: String, _ ref: ModelRef?, _ slot: Slot) -> some View {
        Button { picking = slot } label: {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).foregroundStyle(Theme.ink)
                    Text(sub).font(Typo.caption).foregroundStyle(Theme.inkTertiary)
                }
                Spacer()
                Text(ref.map { store.displayName($0) } ?? "Automatisch").foregroundStyle(Theme.inkSecondary).lineLimit(1)
                Image(systemName: "chevron.up.chevron.down").font(.caption).foregroundStyle(Theme.inkTertiary)
            }
        }
        .contextMenu {
            Button("Automatisch") {
                switch slot {
                case .standard: store.settings.defaultModel = nil
                case .fast: store.settings.fastModel = nil
                case .smart: store.settings.smartModel = nil
                }
            }
        }
    }
}

struct AppleSettingsView: View {
    var body: some View {
        Form {
            Section {
                LabeledContent("Sprachmodell", value: AppleIntelligence.isAvailable ? "Bereit" : "Nicht verfügbar")
                if !AppleIntelligence.isAvailable {
                    Text(AppleIntelligence.statusText).font(Typo.callout).foregroundStyle(Theme.inkSecondary)
                }
                LabeledContent("Image Playground", value: ImageGenerator.appleAvailable ? "Bereit" : "Nicht verfügbar")
            } footer: {
                Text("Apples Modell läuft privat auf dem Gerät. Es ist schnell und kostenlos, kennt aber nur etwa 4 000 Token Kontext – für lange Dokumente eignen sich Cloud-Modelle besser.")
            }
        }
        .paperList()
        .navigationTitle("Apple Intelligence")
    }
}

struct ImageSettingsView: View {
    @Environment(AppStore.self) private var store
    var body: some View {
        @Bindable var store = store
        Form {
            Section {
                Picker("Bildmodell", selection: $store.settings.imageEngine) {
                    ForEach(ImageEngine.allCases) { Text($0.displayName).tag($0) }
                }
                .pickerStyle(.inline)
                .labelsHidden()
            } header: { Text("Bilder erzeugen mit") } footer: {
                Text(engineHint)
            }
            switch store.settings.imageEngine {
            case .apple:
                Section("Stil") {
                    Picker("Stil", selection: $store.settings.appleImageStyle) {
                        ForEach(AppleImageStyles.all, id: \.id) { Text($0.label).tag($0.id) }
                    }
                    .pickerStyle(.segmented)
                }
            case .local:
                Section {
                    NavigationLink { LocalImageModelsView() } label: {
                        HStack {
                            Text("Bildmodelle verwalten")
                            Spacer()
                            Text(LocalImageCatalog.model(store.settings.localImageModel).flatMap { LocalImageCatalog.isInstalled($0) ? $0.name : nil } ?? "Keins geladen")
                                .foregroundStyle(Theme.inkTertiary)
                                .lineLimit(1)
                        }
                    }
                } header: { Text("Modell") }
            case .openai: imageModelSection($store.settings.imageModelOpenAI, engine: .openai)
            case .gemini: imageModelSection($store.settings.imageModelGemini, engine: .gemini)
            case .xai: imageModelSection($store.settings.imageModelXAI, engine: .xai)
            case .openrouter: imageModelSection($store.settings.imageModelOpenRouter, engine: .openrouter)
            }
            Section {
                Toggle("Prompts automatisch verbessern", isOn: $store.settings.enhanceImagePrompts)
            } footer: {
                Text("Im Bild-Studio formuliert ein Sprachmodell deine Idee zuerst zu einem detaillierten Bild-Prompt aus.")
            }
        }
        .paperList()
        .navigationTitle("Bilder")
    }

    @ViewBuilder
    private func imageModelSection(_ value: Binding<String>, engine: ImageEngine) -> some View {
        Section {
            HStack {
                TextField("Modell", text: value)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .font(.body.monospaced())
                Menu {
                    ForEach(ImageGenerator.knownModels(engine), id: \.self) { m in
                        Button { value.wrappedValue = m } label: {
                            if value.wrappedValue == m { Label(m, systemImage: "checkmark") } else { Text(m) }
                        }
                    }
                } label: {
                    Image(systemName: "chevron.up.chevron.down")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(Theme.accent)
                        .frame(width: 32, height: 32)
                        .contentShape(Rectangle())
                }
                .accessibilityLabel("Bekannte Modelle")
            }
        } header: { Text("Modell") } footer: {
            Text("Ist das Modell beim Anbieter nicht (mehr) verfügbar, nimmt Lotse automatisch das nächste bekannte.")
        }
    }

    private var engineHint: String {
        switch store.settings.imageEngine {
        case .apple: return ImageGenerator.appleAvailable ? "Privat auf dem Gerät, ohne Kosten. Stile: Illustration, Animation, Skizze." : "Image Playground ist auf diesem Gerät nicht verfügbar."
        case .local: return LocalImageCatalog.installed().isEmpty ? "Lade ein Stable-Diffusion-Modell herunter. Danach entstehen Bilder privat auf dem Gerät, ohne Internet." : "Stable Diffusion läuft privat auf dem Gerät, ohne Internet. Bilder sind quadratisch."
        case .openai: return store.firstProvider(of: .openai) == nil ? "Benötigt einen OpenAI-Schlüssel (Anbieter)." : "Nutzt deinen OpenAI-Schlüssel."
        case .gemini: return store.firstProvider(of: .gemini) == nil ? "Benötigt einen Google-Gemini-Schlüssel (Anbieter)." : "Nutzt deinen Gemini-Schlüssel."
        case .xai: return store.firstProvider(of: .xai) == nil ? "Benötigt einen xAI-Schlüssel (Anbieter)." : "Nutzt deinen xAI-Schlüssel."
        case .openrouter: return store.firstProvider(of: .openrouter) == nil ? "Benötigt einen OpenRouter-Schlüssel (Anbieter)." : "Nutzt deinen OpenRouter-Schlüssel."
        }
    }
}

struct ToolSettingsView: View {
    @Environment(AppStore.self) private var store
    var body: some View {
        @Bindable var store = store
        Form {
            Section {
                Toggle("Werkzeuge erlauben", isOn: $store.settings.toolsEnabled)
            } footer: {
                Text("Die KI darf selbst Bilder, Dateien und SVG-Grafiken erzeugen, rechnen, Code ausführen, Erinnerungen planen, sich Dinge merken, Skills laden, Agenten starten und andere Modelle fragen.")
            }
            Section {
                Toggle("Websuche und Webseiten", isOn: $store.settings.webFetchEnabled)
            } footer: {
                Text("Erlaubt der KI, im Internet zu suchen (Wikipedia und DuckDuckGo-Kurzantworten, ohne Konto) und Adressen zu öffnen. Ausgeschaltet bleibt alles ohne Internetzugriff durch die KI.")
            }
            Section {
                Toggle("Code ausführen (JavaScript)", isOn: $store.settings.codeRunEnabled)
                Toggle("Python ausführen", isOn: $store.settings.pythonEnabled)
                    .disabled(!PythonRunner.isAvailable)
                LabeledContent("Python", value: PythonRunner.shared.statusText)
                if PythonRunner.isAvailable {
                    Button("Python neu starten (Variablen löschen)") {
                        PythonRunner.shared.reset()
                        store.show("Python zurückgesetzt", symbol: "arrow.counterclockwise")
                    }
                }
                Stepper("Agent im Chat: höchstens \(store.settings.agentMaxSteps) Runden", value: $store.settings.agentMaxSteps, in: 2...16)
            } footer: {
                Text("Code läuft isoliert auf dem Gerät – ohne Netzwerk. JavaScript höchstens 8 Sekunden, Python (CPython 3.12 mit Standardbibliothek) bis zu 90 Sekunden; Python sieht nur angehängte Textdateien. Für lange Aufgaben mit Hunderten Runden gibt es den Agent-Modus.")
            }
            Section {
                Toggle("Werkzeuge automatisch wählen", isOn: $store.settings.autoToolSelection)
                Toggle("Lange Chats automatisch zusammenfassen", isOn: $store.settings.compactLongChats)
            } header: {
                Text("Automatik")
            } footer: {
                Text("Kleine Modelle auf dem Gerät bekommen pro Nachricht nur die passenden Werkzeuge – so bleibt der Prompt kurz und trotzdem ist alles erreichbar. Lange Chats werden für sie zusammengefasst, statt den Anfang zu vergessen.")
            }
            Section {
                Toggle("Melden, wenn eine Antwort fertig ist", isOn: $store.settings.notifyWhenDone)
            } footer: {
                Text("Wenn Lotse im Hintergrund eine längere Antwort fertigstellt, erscheint eine Mitteilung. Lotse fragt dafür einmal um Erlaubnis. Erinnerungen und geplante Abläufe nutzen dieselbe Erlaubnis.")
            }
            Section("Verfügbare Werkzeuge") {
                ForEach(ToolBox.names, id: \.self) { n in
                    Label(ToolLabels.done(n), systemImage: ToolLabels.symbol(n))
                }
            }
        }
        .paperList()
        .navigationTitle("Werkzeuge")
    }
}

struct ResponseSettingsView: View {
    @Environment(AppStore.self) private var store
    @State private var showPrompt = false
    var body: some View {
        @Bindable var store = store
        Form {
            Section {
                VStack(alignment: .leading) {
                    HStack { Text("Kreativität"); Spacer(); Text(String(format: "%.1f", store.settings.temperature)).monospacedDigit().foregroundStyle(Theme.inkSecondary) }
                    Slider(value: $store.settings.temperature, in: 0...1.5, step: 0.1)
                }
                Stepper("Max. Antwortlänge: \(store.settings.maxOutputTokens) Token", value: $store.settings.maxOutputTokens, in: 512...32000, step: 512)
                Toggle("Denken standardmäßig an", isOn: $store.settings.reasoningDefault)
            } footer: {
                Text("„Denken“ lässt passende Modelle (z. B. Claude, Gemini, o-Serie, Qwen 3) erst überlegen und dann antworten.")
            }
            Section {
                Toggle("Titel automatisch", isOn: $store.settings.titleAuto)
                Toggle("Folgefragen vorschlagen", isOn: $store.settings.suggestFollowUps)
            }
            Section {
                Button("System-Prompt bearbeiten (Experten)") { showPrompt = true }
            } footer: {
                Text("Ersetzt den eingebauten Haupt-Prompt für Cloud-Modelle. Platzhalter wie {{memory}} und {{skills_index}} bleiben erhalten.")
            }
        }
        .paperList()
        .navigationTitle("Antworten")
        .sheet(isPresented: $showPrompt) { SystemPromptEditor() }
    }
}

struct SystemPromptEditor: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""
    var body: some View {
        NavigationStack {
            TextEditor(text: $text)
                .font(Typo.monoSmall)
                .padding(.horizontal, 8)
                .navigationTitle("System-Prompt")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Sichern") {
                            store.settings.advancedSystemPrompt = text == Prompts.main ? nil : text
                            dismiss()
                        }
                    }
                    ToolbarItem(placement: .bottomBar) {
                        Button("Auf Standard zurücksetzen") { text = Prompts.main }
                    }
                }
                .onAppear { text = store.settings.advancedSystemPrompt ?? Prompts.main }
        }
    }
}

struct VoiceSettingsView: View {
    @Environment(AppStore.self) private var store
    var body: some View {
        @Bindable var store = store
        Form {
            Section("Diktat") {
                Picker("Sprache", selection: $store.settings.dictationLocale) {
                    Text("Deutsch").tag("de-DE")
                    Text("Deutsch (Schweiz)").tag("de-CH")
                    Text("Deutsch (Österreich)").tag("de-AT")
                    Text("Englisch (USA)").tag("en-US")
                    Text("Englisch (UK)").tag("en-GB")
                }
            }
            Section {
                Picker("Stimme", selection: Binding(get: { store.settings.speechVoice ?? "" }, set: { store.settings.speechVoice = $0.isEmpty ? nil : $0 })) {
                    Text("Automatisch (beste deutsche)").tag("")
                    ForEach(Speaker.germanVoices, id: \.id) { Text($0.name).tag($0.id) }
                }
                VStack(alignment: .leading) {
                    Text("Tempo")
                    Slider(value: $store.settings.speechRate, in: 0.2...0.8)
                }
                Button("Probe hören") {
                    Speaker.shared.toggle("Hallo! So klinge ich beim Vorlesen deiner Antworten.", id: "probe", voice: store.settings.speechVoice, rate: store.settings.speechRate)
                }
            } header: { Text("Vorlesen") } footer: {
                Text("Bessere Stimmen lassen sich unter Einstellungen → Bedienungshilfen → Gesprochene Inhalte → Stimmen laden.")
            }
        }
        .paperList()
        .navigationTitle("Sprache & Stimme")
    }
}

struct BehaviorSettingsView: View {
    @Environment(AppStore.self) private var store
    var body: some View {
        @Bindable var store = store
        Form {
            Toggle("Haptisches Feedback", isOn: $store.settings.haptics)
            Toggle("Mit Return senden", isOn: $store.settings.sendWithReturn)
            Picker("Schriftgröße", selection: $store.settings.textSize) {
                Text("Klein").tag("klein")
                Text("Standard").tag("standard")
                Text("Groß").tag("gross")
                Text("Sehr groß").tag("sehrgross")
            }
            Section {
                Text("⌘N neuer Chat · ⌘1–7 Bereiche · ⌘, Einstellungen · ⌘⇧B Bild-Studio · ⌘⇧N neue Notiz")
                    .font(Typo.footnote)
                    .foregroundStyle(Theme.inkSecondary)
            } header: { Text("Tastaturkürzel (iPad mit Tastatur)") }
        }
        .paperList()
        .navigationTitle("Bedienung")
    }
}

struct DataSettingsView: View {
    @Environment(AppStore.self) private var store
    @Environment(SessionManager.self) private var sessions
    @State private var exportURL: URL?
    @State private var confirmChats = false
    @State private var confirmImages = false

    @State private var storageText = "Wird berechnet …"

    /// Bugfix: die Größe von GB-großen Modellordnern wird im Hintergrund gezählt statt beim Zeichnen.
    private static func computeStorage(models: URL, imageModels: URL, images: URL, files: URL, attachments: URL) async -> String {
        await Task.detached(priority: .utility) {
            func size(_ url: URL) -> Int64 {
                let keys: Set<URLResourceKey> = [.fileSizeKey]
                guard let e = FileManager.default.enumerator(at: url, includingPropertiesForKeys: Array(keys)) else { return 0 }
                var total: Int64 = 0
                for case let f as URL in e { total += Int64((try? f.resourceValues(forKeys: keys).fileSize) ?? 0) }
                return total
            }
            let m = size(models) + size(imageModels)
            return "Modelle \(Fmt.bytes(m)) · Bilder \(Fmt.bytes(size(images))) · Dateien \(Fmt.bytes(size(files))) · Anhänge \(Fmt.bytes(size(attachments)))"
        }.value
    }

    var body: some View {
        Form {
            Section {
                Toggle("App mit Face ID sperren", isOn: Binding(get: { store.settings.appLock }, set: { store.settings.appLock = $0 }))
            } footer: {
                Text("Beim Zurückkehren in die App wird nach Face ID, Touch ID oder Code gefragt.")
            }
            Section {
                Text("Chats, Gedächtnis und Anhänge liegen nur auf diesem Gerät. API-Schlüssel liegen im Schlüsselbund. Bei Cloud-Modellen wird der Chatinhalt an den gewählten Anbieter gesendet.")
                    .font(Typo.callout)
                    .foregroundStyle(Theme.inkSecondary)
            }
            Section("Speicher") {
                Text(storageText).font(Typo.callout)
                    .task {
                        storageText = await Self.computeStorage(models: AppPaths.models, imageModels: AppPaths.imageModels,
                                                                images: AppPaths.images, files: AppPaths.files, attachments: AppPaths.attachments)
                    }
            }
            Section {
                Button("Alles exportieren (JSON)") { exportURL = store.exportAll() }
                if let exportURL {
                    ShareLink(item: exportURL) { Label("Export teilen", systemImage: "square.and.arrow.up") }
                }
            }
            Section {
                Button("Alle Chats löschen", role: .destructive) { confirmChats = true }
                Button("Alle Bilder löschen", role: .destructive) { confirmImages = true }
            }
        }
        .paperList()
        .navigationTitle("Datenschutz & Speicher")
        .confirmationDialog("Alle Chats löschen?", isPresented: $confirmChats, titleVisibility: .visible) {
            Button("Alle löschen", role: .destructive) {
                store.deleteAllConversations()
                sessions.newChat()
            }
        }
        .confirmationDialog("Alle Bilder löschen?", isPresented: $confirmImages, titleVisibility: .visible) {
            Button("Alle löschen", role: .destructive) {
                for g in store.images { store.deleteImage(g.id) }
            }
        }
    }
}

struct AboutView: View {
    @State private var showIntro = false
    var body: some View {
        Form {
            Section {
                VStack(spacing: 10) {
                    LotseMark(size: 84, mood: .happy)
                    Text("Lotse").font(.system(.title, design: .serif, weight: .medium))
                    Text("Version \(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.3")")
                        .font(Typo.caption).foregroundStyle(Theme.inkTertiary)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 10)
            }
            Section {
                Text("Lotse verbindet Apples Modell auf dem Gerät, eigene lokale Modelle und Cloud-Modelle mit deinen eigenen Schlüsseln. Die lokale KI-Engine (GGUF, Metal) ist vollständig in Swift geschrieben.")
                    .font(Typo.callout)
            }
            Section {
                Button {
                    showIntro = true
                } label: {
                    Label("Einführung ansehen", systemImage: "play.rectangle")
                        .foregroundStyle(Theme.ink)
                }
                NavigationLink {
                    JellyShowcase().navigationTitle("Die Qualle").navigationBarTitleDisplayMode(.inline)
                } label: {
                    HStack(spacing: 12) {
                        Jelly(size: 24, mood: .idle)
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Die Qualle")
                            Text("So zeigt sie, was die KI gerade tut").font(Typo.footnote).foregroundStyle(Theme.inkTertiary)
                        }
                    }
                }
            }
        }
        .paperList()
        .navigationTitle("Über Lotse")
        .fullScreenCover(isPresented: $showIntro) { IntroTourView() }
    }
}

/// Das Lotse-Zeichen ist die Qualle – das Maskottchen der KI.
struct LotseMark: View {
    var size: CGFloat = 34
    var mood: JellyMood = .idle
    var body: some View {
        Jelly(size: size, mood: mood)
    }
}
