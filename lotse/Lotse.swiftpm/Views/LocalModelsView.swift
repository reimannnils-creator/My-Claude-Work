// LocalModelsView.swift – lokale Modelle: Empfehlungen herunterladen, eigene URL, Datei-Import,
// installierte Modelle verwalten, Engine-Einstellungen.

import SwiftUI
import UniformTypeIdentifiers

struct LocalModelsView: View {
    @Environment(AppStore.self) private var store
    @Environment(ModelDownloader.self) private var downloader
    @Environment(\.dismiss) private var dismiss
    @State private var customURL = ""
    @State private var importing = false
    @State private var confirmDelete: LocalModelEntry?
    @State private var info: LocalModelEntry?

    private var ram: Int { MemoryInfo.physical }

    var body: some View {
        List {
            Section {
                VStack(alignment: .leading, spacing: 8) {
                    HStack(spacing: 10) {
                        Image(systemName: "lock.shield").foregroundStyle(Theme.accent)
                        Text("Läuft vollständig auf deinem Gerät").font(Typo.bodyMedium)
                    }
                    Text("Lokale Modelle funktionieren ohne Internet und ohne Konto. Gerätespeicher: \(Fmt.bytes(ram)). Kleine Modelle (0,5–2 GB) laufen am flüssigsten.")
                        .font(Typo.caption)
                        .foregroundStyle(Theme.inkSecondary)
                }
                .padding(.vertical, 4)
            }

            if !store.localModels.isEmpty {
                Section("Installiert") {
                    ForEach(store.localModels) { e in
                        Button { info = e } label: {
                            HStack(spacing: 12) {
                                IconTile(symbol: "cpu", tint: Color(hex: 0x2E5E4E), size: 34)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(e.displayName).font(Typo.bodyMedium).foregroundStyle(Theme.ink)
                                    Text("\(e.quantization) · \(Fmt.bytes(e.sizeBytes)) · \(e.family)").font(Typo.caption).foregroundStyle(Theme.inkTertiary)
                                }
                                Spacer()
                                if store.settings.defaultModel == ModelRef(providerID: ModelRef.localProvider, modelID: e.id) {
                                    Pill(text: "Standard")
                                }
                            }
                        }
                        .buttonStyle(.plain)
                        .swipeActions {
                            Button(role: .destructive) { confirmDelete = e } label: { Label("Löschen", systemImage: "trash") }
                        }
                    }
                }
            }

            if !downloader.jobs.filter({ $0.state != .done }).isEmpty {
                Section("Downloads") {
                    ForEach(downloader.jobs.filter { $0.state != .done }) { j in
                        DownloadRow(job: j)
                    }
                }
            }

            Section {
                ForEach(ModelCatalog.local) { item in
                    CatalogRow(item: item, installed: store.localModels.contains { $0.catalogID == item.id || $0.filename == item.filename })
                }
            } header: {
                Text("Empfohlen")
            } footer: {
                Text("Größe = Download und ungefährer Speicherbedarf. „Passt“ bezieht sich auf dieses Gerät.")
            }

            Section {
                TextField("https://huggingface.co/…/datei.gguf", text: $customURL)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .keyboardType(.URL)
                    .font(Typo.callout)
                Button {
                    startCustom()
                } label: {
                    Label("Von Adresse laden", systemImage: "link.badge.plus")
                }
                .disabled(URL(string: customURL)?.pathExtension.lowercased() != "gguf")
                Button { importing = true } label: {
                    Label("Aus „Dateien“ importieren", systemImage: "folder.badge.plus")
                }
            } header: {
                Text("Eigenes Modell")
            } footer: {
                Text("Unterstützt GGUF-Dateien der Architekturen Llama, Qwen 2/3, Gemma 3 und SmolLM in den Formaten Q2_K bis Q8_0, IQ4, F16 und BF16.")
            }

            Section("Engine") {
                Picker("Kontextlänge", selection: Binding(get: { store.settings.localContext }, set: { store.settings.localContext = $0 })) {
                    ForEach([2048, 4096, 8192, 16384], id: \.self) { Text("\($0) Token").tag($0) }
                }
                Toggle("Grafikprozessor (Metal) nutzen", isOn: Binding(get: { store.settings.localUseGPU }, set: { store.settings.localUseGPU = $0 }))
                Toggle("Denken (Qwen 3)", isOn: Binding(get: { store.settings.localThinking }, set: { store.settings.localThinking = $0 }))
                Toggle("Werkzeuge (Bild, Rechner …)", isOn: Binding(get: { store.settings.localTools }, set: { store.settings.localTools = $0 }))
                NavigationLink("Sampling") { SamplingSettingsView() }
                NavigationLink("Diagnose & Leistungstest") { DiagnosticsView() }
            }
        }
        .navigationTitle("Lokale Modelle")
        .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } } }
        .fileImporter(isPresented: $importing, allowedContentTypes: [UTType(filenameExtension: "gguf") ?? .data, .data], allowsMultipleSelection: false) { r in
            if case .success(let urls) = r, let u = urls.first {
                Task { await downloader.importFile(u) }
            }
        }
        .confirmationDialog("Modell löschen?", isPresented: Binding(get: { confirmDelete != nil }, set: { if !$0 { confirmDelete = nil } }), titleVisibility: .visible) {
            Button("Löschen", role: .destructive) {
                if let e = confirmDelete {
                    Task {
                        if LocalLLM.shared.loadedPath?.hasSuffix(e.filename) == true { await LocalLLM.shared.unload() }
                        try? FileManager.default.removeItem(at: AppPaths.models.appendingPathComponent(e.filename))
                        store.localModels.removeAll { $0.id == e.id }
                        store.saveLocalModels()
                    }
                }
                confirmDelete = nil
            }
        } message: {
            if let e = confirmDelete { Text("\(e.displayName) (\(Fmt.bytes(e.sizeBytes))) wird vom Gerät entfernt.") }
        }
        .sheet(item: $info) { e in
            NavigationStack { LocalModelInfoView(entry: e) }
                .presentationDetents([.medium, .large])
        }
    }

    private func startCustom() {
        guard let u = URL(string: customURL.trimmingCharacters(in: .whitespaces)) else { return }
        var url = u
        // Hugging-Face-Blob-Links in Download-Links umwandeln
        if url.absoluteString.contains("huggingface.co"), url.absoluteString.contains("/blob/"),
           let fixed = URL(string: url.absoluteString.replacingOccurrences(of: "/blob/", with: "/resolve/")) {
            url = fixed
        }
        let name = url.deletingPathExtension().lastPathComponent
        downloader.start(id: url.absoluteString, name: name, url: url, filename: url.lastPathComponent)
        customURL = ""
    }
}

struct CatalogRow: View {
    var item: CatalogModel
    var installed: Bool
    @Environment(ModelDownloader.self) private var downloader
    @State private var expanded = false

    private var fit: (String, Color) {
        let need = Double(item.sizeBytes) * 1.25 + 400_000_000
        let ram = Double(MemoryInfo.physical)
        if need < ram * 0.45 { return ("Passt gut", Theme.success) }
        if need < ram * 0.65 { return ("Knapp", Theme.warning) }
        return ("Zu groß", Theme.danger)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top, spacing: 12) {
                VStack(alignment: .leading, spacing: 3) {
                    HStack(spacing: 6) {
                        Text(item.name).font(Typo.bodyMedium).foregroundStyle(Theme.ink)
                        if item.recommended { Pill(text: "Tipp", tint: Theme.accent) }
                    }
                    Text("\(item.publisher) · \(item.params) · \(item.quant) · \(Fmt.bytes(item.sizeBytes))")
                        .font(Typo.caption).foregroundStyle(Theme.inkTertiary)
                    HStack(spacing: 6) {
                        Circle().fill(fit.1).frame(width: 7, height: 7)
                        Text(fit.0).font(Typo.caption.weight(.medium)).foregroundStyle(fit.1)
                        ForEach(item.tags, id: \.self) { t in
                            Text(t).font(Typo.caption).foregroundStyle(Theme.inkSecondary)
                        }
                    }
                }
                Spacer()
                actionButton
            }
            if expanded {
                Text(item.summary).font(Typo.caption).foregroundStyle(Theme.inkSecondary)
                Text("Lizenz: \(item.license)").font(Typo.caption).foregroundStyle(Theme.inkTertiary)
            }
        }
        .padding(.vertical, 4)
        .contentShape(Rectangle())
        .onTapGesture { withAnimation(Theme.quick) { expanded.toggle() } }
    }

    @ViewBuilder private var actionButton: some View {
        if installed {
            Image(systemName: "checkmark.circle.fill").font(.title3).foregroundStyle(Theme.success)
                .accessibilityLabel("Installiert")
        } else if let j = downloader.job(item.id) {
            switch j.state {
            case .running, .verifying:
                Button { downloader.pause(item.id) } label: {
                    ZStack {
                        ProgressRing(fraction: j.fraction)
                        Image(systemName: "pause.fill").font(.system(size: 10, weight: .bold)).foregroundStyle(Theme.accent)
                    }
                    .frame(width: 30, height: 30)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Pausieren")
            case .paused, .failed:
                Button { downloader.resume(item.id) } label: {
                    Image(systemName: "arrow.clockwise.circle").font(.title2).foregroundStyle(Theme.accent)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Fortsetzen")
            case .done:
                Image(systemName: "checkmark.circle.fill").font(.title3).foregroundStyle(Theme.success)
            }
        } else {
            Button {
                downloader.start(id: item.id, name: item.name, url: item.url, filename: item.filename)
            } label: {
                Image(systemName: "arrow.down.circle.fill")
                    .font(.title2)
                    .symbolRenderingMode(.hierarchical)
                    .foregroundStyle(Theme.accent)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("\(item.name) laden")
        }
    }
}

struct DownloadRow: View {
    var job: ModelDownloader.Job
    @Environment(ModelDownloader.self) private var downloader

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(job.name).font(Typo.callout.weight(.medium)).lineLimit(1)
                Spacer()
                Button { downloader.cancel(job.id) } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Theme.inkTertiary) }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Abbrechen")
            }
            ProgressView(value: job.fraction)
                .tint(Theme.accent)
            HStack {
                switch job.state {
                case .running:
                    Text("\(Fmt.bytes(job.received)) von \(job.total > 0 ? Fmt.bytes(job.total) : "?")")
                    Spacer()
                    if job.bytesPerSecond > 0, job.total > 0 {
                        Text("\(Fmt.speed(job.bytesPerSecond)) · noch \(Fmt.duration(Double(job.total - job.received) / job.bytesPerSecond))")
                    }
                case .paused: Text("Pausiert")
                case .verifying: Text("Prüfe Datei …")
                case .failed(let e): Text(e).foregroundStyle(Theme.danger).lineLimit(2)
                case .done: Text("Fertig")
                }
            }
            .font(Typo.caption)
            .foregroundStyle(Theme.inkTertiary)
            .monospacedDigit()
        }
        .padding(.vertical, 4)
    }
}

struct LocalModelInfoView: View {
    var entry: LocalModelEntry
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""

    var body: some View {
        Form {
            Section {
                TextField("Name", text: $name)
                    .onSubmit { rename() }
            }
            Section("Technik") {
                LabeledContent("Architektur", value: entry.architecture)
                LabeledContent("Quantisierung", value: entry.quantization)
                LabeledContent("Chat-Format", value: entry.family)
                LabeledContent("Trainierter Kontext", value: "\(entry.contextTrain) Token")
                LabeledContent("Dateigröße", value: Fmt.bytes(entry.sizeBytes))
                LabeledContent("Werkzeuge", value: entry.supportsTools ? "Ja" : "Nein")
                LabeledContent("Denken", value: entry.supportsThinking ? "Ja" : "Nein")
                if let s = entry.sourceURL { Text(s).font(Typo.caption).foregroundStyle(Theme.inkTertiary).textSelection(.enabled) }
            }
            Section {
                Button("Als Standardmodell verwenden") {
                    store.settings.defaultModel = ModelRef(providerID: ModelRef.localProvider, modelID: entry.id)
                    store.show("Standardmodell: \(entry.displayName)")
                    dismiss()
                }
            }
        }
        .navigationTitle(entry.displayName)
        .navigationBarTitleDisplayMode(.inline)
        .onAppear { name = entry.displayName }
        .onDisappear { rename() }
    }

    private func rename() {
        let n = name.trimmingCharacters(in: .whitespaces)
        guard !n.isEmpty, let i = store.localModels.firstIndex(where: { $0.id == entry.id }), store.localModels[i].displayName != n else { return }
        store.localModels[i].displayName = n
        store.saveLocalModels()
    }
}

struct SamplingSettingsView: View {
    @Environment(AppStore.self) private var store

    var body: some View {
        Form {
            Section {
                slider("Temperatur", value: Binding(get: { store.settings.localSampling.temperature }, set: { store.settings.localSampling.temperature = $0 }), range: 0...1.5, step: 0.05, format: "%.2f")
                slider("Top-P", value: Binding(get: { store.settings.localSampling.topP }, set: { store.settings.localSampling.topP = $0 }), range: 0.5...1, step: 0.01, format: "%.2f")
                slider("Min-P", value: Binding(get: { store.settings.localSampling.minP }, set: { store.settings.localSampling.minP = $0 }), range: 0...0.3, step: 0.01, format: "%.2f")
                slider("Wiederholungsstrafe", value: Binding(get: { store.settings.localSampling.repeatPenalty }, set: { store.settings.localSampling.repeatPenalty = $0 }), range: 1...1.5, step: 0.01, format: "%.2f")
                Stepper("Top-K: \(store.settings.localSampling.topK)", value: Binding(get: { store.settings.localSampling.topK }, set: { store.settings.localSampling.topK = $0 }), in: 1...200)
            } footer: {
                Text("Niedrige Temperatur = sachlicher und wiederholbarer, hohe = kreativer.")
            }
            Section {
                Button("Zurücksetzen") { store.settings.localSampling = SamplingParams() }
            }
        }
        .navigationTitle("Sampling")
    }

    private func slider(_ title: String, value: Binding<Double>, range: ClosedRange<Double>, step: Double, format: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(title)
                Spacer()
                Text(String(format: format, value.wrappedValue)).monospacedDigit().foregroundStyle(Theme.inkSecondary)
            }
            Slider(value: value, in: range, step: step)
        }
    }
}
