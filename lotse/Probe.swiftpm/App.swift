import SwiftUI
import FoundationModels
import ImagePlayground
import Metal

@main
struct ProbeApp: App {
    var body: some Scene {
        WindowGroup { ContentView() }
    }
}

struct ContentView: View {
    @State private var text = ""
    var body: some View {
        NavigationStack {
            VStack(spacing: 20) {
                Text(available ? "FM verfügbar" : "FM nicht verfügbar")
                    .padding()
                    .glassEffect(.regular.tint(.blue.opacity(0.2)).interactive(), in: .capsule)
                Button("Glas") {}
                    .buttonStyle(.glassProminent)
                GlassEffectContainer(spacing: 12) {
                    HStack { Image(systemName: "plus").padding().glassEffect() }
                }
            }
            .navigationTitle("Probe")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) { Button("A", systemImage: "square.and.pencil") {} }
                ToolbarSpacer(.fixed)
            }
        }
        .task {
            let session = LanguageModelSession(instructions: "Sei kurz.")
            _ = session
            if let dev = MTLCreateSystemDefaultDevice() { _ = try? dev.makeLibrary(source: "kernel void k(device float* a [[buffer(0)]], uint i [[thread_position_in_grid]]) { a[i] = 1; }", options: nil) }
            _ = try? await ImageCreator()
        }
    }
    var available: Bool {
        if case .available = SystemLanguageModel.default.availability { return true }
        return false
    }
}
