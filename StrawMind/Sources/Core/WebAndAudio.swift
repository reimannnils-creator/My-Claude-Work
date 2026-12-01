import SwiftUI
import WebKit
import AVFoundation

/// WKWebView-Hülle (Apps, Präsentationen, HTML-Vorschau).
struct WebView: UIViewRepresentable {
    var url: URL?
    var html: String?
    var baseURL: URL? = nil
    var scrollEnabled = true

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        let web = WKWebView(frame: .zero, configuration: config)
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.isScrollEnabled = scrollEnabled
        web.scrollView.contentInsetAdjustmentBehavior = .never
        load(web, context: context)
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {
        if context.coordinator.lastURL != url || context.coordinator.lastHTML != html { load(web, context: context) }
    }

    func makeCoordinator() -> Coordinator { Coordinator() }

    final class Coordinator {
        var lastURL: URL?
        var lastHTML: String?
    }

    private func load(_ web: WKWebView, context: Context) {
        context.coordinator.lastURL = url
        context.coordinator.lastHTML = html
        if let html { web.loadHTMLString(html, baseURL: baseURL) }
        else if let url { web.load(URLRequest(url: url)) }
    }
}

/// Vollbild-Blatt für eine von der KI gebaute Web-App.
struct WebAppSheet: View {
    @Environment(\.dismiss) private var dismiss
    var title: String
    var url: String

    var body: some View {
        NavigationStack {
            WebView(url: URL(string: url))
                .ignoresSafeArea(edges: .bottom)
                .navigationTitle(title)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Schließen") { dismiss() } }
                    if let u = URL(string: url) {
                        ToolbarItem(placement: .primaryAction) { ShareLink(item: u) { Image(systemName: "square.and.arrow.up") } }
                    }
                }
        }
    }
}

/// Einfacher Synthesizer für Song-Melodien (Sinus mit Hüllkurve, ohne Fremdbibliothek).
@MainActor
@Observable
final class MelodySynth {
    var playing = false
    private var engine: AVAudioEngine?
    private var stopTask: Task<Void, Never>?

    func play(notes: [(String, Double)], bpm: Double) {
        stop()
        let sampleRate = 44100.0
        let beat = 60.0 / max(40, min(200, bpm))
        var samples: [Float] = []
        for (name, beats) in notes {
            let dur = max(0.05, beats * beat)
            let count = Int(dur * sampleRate)
            let f = Self.frequency(name)
            for i in 0..<count {
                let t = Double(i) / sampleRate
                let env = min(1, t / 0.02) * max(0, 1 - t / dur) * 0.9 + 0.05
                let v = f > 0 ? sin(2 * .pi * f * t) * 0.6 + sin(4 * .pi * f * t) * 0.15 : 0
                samples.append(Float(v * env * 0.35))
            }
        }
        guard !samples.isEmpty, let format = AVAudioFormat(standardFormatWithSampleRate: sampleRate, channels: 1),
              let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(samples.count)) else { return }
        buffer.frameLength = AVAudioFrameCount(samples.count)
        if let ch = buffer.floatChannelData?[0] {
            for (i, s) in samples.enumerated() { ch[i] = s }
        }
        let engine = AVAudioEngine()
        let node = AVAudioPlayerNode()
        engine.attach(node)
        engine.connect(node, to: engine.mainMixerNode, format: format)
        do {
            try AVAudioSession.sharedInstance().setCategory(.playback)
            try engine.start()
        } catch { return }
        node.scheduleBuffer(buffer, at: nil, options: [])
        node.play()
        self.engine = engine
        playing = true
        let total = Double(samples.count) / sampleRate
        stopTask = Task { [weak self] in
            try? await Task.sleep(for: .seconds(total + 0.2))
            self?.stop()
        }
    }

    func stop() {
        stopTask?.cancel()
        engine?.stop()
        engine = nil
        playing = false
    }

    static func frequency(_ name: String) -> Double {
        let n = name.uppercased()
        guard n != "R", let letter = n.first else { return 0 }
        let base: [Character: Int] = ["C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11, "H": 11]
        guard var semi = base[letter] else { return 0 }
        var rest = n.dropFirst()
        if rest.first == "#" { semi += 1; rest = rest.dropFirst() } else if rest.first == "B" && rest.count > 1 { semi -= 1; rest = rest.dropFirst() }
        let octave = Int(rest) ?? 4
        let midi = 12 * (octave + 1) + semi
        return 440 * pow(2, Double(midi - 69) / 12)
    }
}
