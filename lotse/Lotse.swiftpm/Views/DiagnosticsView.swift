// DiagnosticsView.swift – Engine-Status, Metal-Shadertest, Leistungstest, Protokoll.

import SwiftUI
#if canImport(Metal)
import Metal
#endif

struct DiagnosticsView: View {
    @Environment(AppStore.self) private var store
    @State private var metalResult = ""
    @State private var benchResult = ""
    @State private var running = false
    @State private var selectedModel: String?
    @State private var logs: [String] = []

    var body: some View {
        Form {
            Section("System") {
                LabeledContent("Arbeitsspeicher", value: Fmt.bytes(MemoryInfo.physical))
                LabeledContent("Für die App frei", value: Fmt.bytes(MemoryInfo.available()))
                LabeledContent("Apple Intelligence", value: AppleIntelligence.isAvailable ? "Bereit" : "Nein")
                LabeledContent("Image Playground", value: ImageGenerator.appleAvailable ? "Bereit" : "Nein")
                #if canImport(Metal)
                if let d = MTLCreateSystemDefaultDevice() {
                    LabeledContent("GPU", value: d.name)
                    LabeledContent("Max. Puffer", value: Fmt.bytes(d.maxBufferLength))
                }
                #endif
            }
            Section {
                Button {
                    testMetal()
                } label: { Label("Metal-Shader kompilieren", systemImage: "cpu") }
                if !metalResult.isEmpty {
                    Text(metalResult).font(Typo.monoSmall).textSelection(.enabled)
                }
            } header: { Text("GPU-Engine") } footer: {
                Text("Kompiliert die Kernel der lokalen Engine. Bei einem Fehler bitte den Text kopieren und melden – die Engine nutzt dann automatisch die CPU.")
            }
            Section {
                Picker("Modell", selection: $selectedModel) {
                    Text("Bitte wählen").tag(String?.none)
                    ForEach(store.localModels) { Text($0.displayName).tag(Optional($0.id)) }
                }
                Button {
                    Task { await benchmark() }
                } label: {
                    HStack { Label("Leistungstest starten", systemImage: "speedometer"); Spacer(); if running { ProgressView() } }
                }
                .disabled(selectedModel == nil || running)
                if !benchResult.isEmpty {
                    Text(benchResult).font(Typo.monoSmall).textSelection(.enabled)
                }
            } header: { Text("Lokales Modell") }
            Section {
                ForEach(Array(logs.suffix(80).enumerated().reversed()), id: \.offset) { _, l in
                    Text(l).font(Typo.monoSmall).foregroundStyle(Theme.inkSecondary)
                }
                Button("Protokoll leeren") { AppLog.shared.clear(); logs = [] }
                Button("Protokoll kopieren") { copy(AppLog.shared.all.joined(separator: "\n")) }
            } header: { Text("Protokoll") }
        }
        .paperList()
        .navigationTitle("Diagnose")
        .onAppear {
            logs = AppLog.shared.all
            selectedModel = store.localModels.first?.id
        }
    }

    private func testMetal() {
        #if canImport(Metal)
        let t0 = Date()
        do {
            let dev = try MetalDevice()
            metalResult = "OK – \(dev.deviceName), \(GPUKernel.allCases.count) Kernel in \(String(format: "%.2f", Date().timeIntervalSince(t0))) s"
        } catch {
            metalResult = "Fehler: \(error.localizedDescription)"
        }
        AppLog.shared.add("Metal-Test: \(metalResult)")
        #else
        metalResult = "Metal nicht verfügbar"
        #endif
    }

    private func benchmark() async {
        guard let id = selectedModel, let e = store.localModels.first(where: { $0.id == id }) else { return }
        running = true
        defer { running = false }
        benchResult = "Lade Modell …"
        let path = AppPaths.models.appendingPathComponent(e.filename).path
        do {
            let t0 = Date()
            let info = try await LocalLLM.shared.load(path: path, contextLength: store.settings.localContext, preferGPU: store.settings.localUseGPU)
            let loadTime = Date().timeIntervalSince(t0)
            var p = SamplingParams()
            p.temperature = 0
            p.maxTokens = 64
            let collector = BenchCollector()
            let stats = try await LocalLLM.shared.generate(system: "Du bist ein hilfreicher Assistent.",
                                                           turns: [ChatTurn(role: .user, content: "Erkläre in drei Sätzen, wie ein Regenbogen entsteht.")],
                                                           thinking: false, params: p) { collector.add($0) }
            var lines = [
                "Backend: \(info.backend)",
                "Laden: \(String(format: "%.1f", loadTime)) s",
                "Prompt: \(stats.promptTokens) Token, \(String(format: "%.1f", stats.promptTokensPerSecond)) Token/s",
                "Erzeugen: \(stats.generatedTokens) Token, \(String(format: "%.1f", stats.tokensPerSecond)) Token/s",
                "Antwort: \(collector.text.prefix(160))"
            ]
            if let note = info.gpuNote { lines.insert("GPU-Hinweis: \(note)", at: 1) }
            benchResult = lines.joined(separator: "\n")
            AppLog.shared.add("Benchmark \(e.displayName): \(lines.prefix(4).joined(separator: " | "))")
        } catch {
            benchResult = "Fehler: \(error.localizedDescription)"
            AppLog.shared.add("Benchmark-Fehler: \(error.localizedDescription)")
        }
        logs = AppLog.shared.all
    }
}

final class BenchCollector: @unchecked Sendable {
    private let lock = NSLock()
    private var parts: [String] = []
    func add(_ s: String) { lock.withLock { parts.append(s) } }
    var text: String { lock.withLock { parts.joined() } }
}
