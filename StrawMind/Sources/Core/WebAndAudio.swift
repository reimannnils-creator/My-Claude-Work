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

/// HTML-Vollbild-Vorschau (Agenten-Dateien, von der KI gebaute Apps):
/// die Seite füllt den ganzen Bildschirm, oben schweben kleine Glas-Knöpfe zum Schließen, Neuladen und Teilen.
struct HTMLFullscreen: View {
    @Environment(\.dismiss) private var dismiss
    var title: String
    var url: URL? = nil
    var html: String? = nil
    @State private var reloadKey = UUID()
    @State private var controls = true

    var body: some View {
        ZStack(alignment: .top) {
            Color.white.ignoresSafeArea()
            WebView(url: url, html: html)
                .id(reloadKey)
                .ignoresSafeArea(edges: .bottom)
            if controls {
                HStack(spacing: 8) {
                    Button { dismiss() } label: { glassIcon("xmark") }
                        .accessibilityLabel("Schließen")
                    Text(title)
                        .font(.footnote.weight(.light))
                        .lineLimit(1)
                        .padding(.horizontal, 12)
                        .frame(height: 34)
                        .strawGlass(in: Capsule())
                    Spacer(minLength: 0)
                    Button { reloadKey = UUID() } label: { glassIcon("arrow.clockwise") }
                        .accessibilityLabel("Neu laden")
                    if let shareURL {
                        ShareLink(item: shareURL) { glassIcon("square.and.arrow.up") }
                            .accessibilityLabel("Teilen")
                    }
                    Button { withAnimation(.smooth) { controls = false } } label: { glassIcon("arrow.up.left.and.arrow.down.right") }
                        .accessibilityLabel("Knöpfe ausblenden")
                }
                .buttonStyle(.plain)
                .padding(.horizontal, 12)
                .padding(.top, 4)
                .transition(.opacity.combined(with: .move(edge: .top)))
            } else {
                Button { withAnimation(.smooth) { controls = true } } label: { glassIcon("ellipsis") }
                    .buttonStyle(.plain)
                    .frame(maxWidth: .infinity, alignment: .trailing)
                    .padding(.horizontal, 12)
                    .padding(.top, 4)
                    .accessibilityLabel("Knöpfe einblenden")
            }
        }
        .statusBarHidden(!controls)
    }

    private func glassIcon(_ symbol: String) -> some View {
        Image(systemName: symbol)
            .font(.system(size: 13, weight: .regular))
            .foregroundStyle(Color.black)
            .frame(width: 34, height: 34)
            .strawGlass(in: Circle(), interactive: true)
    }

    /// HTML-Text wird als Datei geteilt, Adressen direkt.
    private var shareURL: URL? {
        if let url { return url }
        guard let html else { return nil }
        let safe = title.replacingOccurrences(of: "/", with: "-")
        let file = FileManager.default.temporaryDirectory.appendingPathComponent(safe.hasSuffix(".html") ? safe : "\(safe).html")
        try? html.data(using: .utf8)?.write(to: file)
        return file
    }
}

/// Vollbild für eine von der KI gebaute Web-App.
struct WebAppSheet: View {
    var title: String
    var url: String

    var body: some View {
        HTMLFullscreen(title: title, url: URL(string: url))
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
