// FileViews.swift – erzeugte Dateien im Chat: Karten zum Öffnen und Teilen, SVG-Vorschau mit Export, Datei-Betrachter.

import SwiftUI
import UIKit
import WebKit
import PDFKit

struct GeneratedFilesList: View {
    var ids: [String]
    @Environment(AppStore.self) private var store
    @State private var opened: GeneratedFile?

    var body: some View {
        let files = ids.compactMap { store.file($0) }
        VStack(alignment: .leading, spacing: 10) {
            ForEach(files) { f in
                if f.format == "svg" {
                    SVGCard(file: f)
                } else {
                    FileRow(file: f) { opened = f }
                }
            }
        }
        .frame(maxWidth: 480, alignment: .leading)
        .sheet(item: $opened) { f in
            NavigationStack { FileViewer(file: f) }
        }
    }
}

struct FileRow: View {
    var file: GeneratedFile
    var open: () -> Void
    @Environment(AppStore.self) private var store

    var body: some View {
        HStack(spacing: 12) {
            IconTile(symbol: FileFormat.symbol(file.format))
            VStack(alignment: .leading, spacing: 2) {
                Text(file.name)
                    .font(Typo.callout.weight(.medium))
                    .foregroundStyle(Theme.ink)
                    .lineLimit(1)
                Text("\(FileFormat.label(file.format)) · \(Fmt.bytes(file.byteSize))")
                    .font(Typo.caption)
                    .foregroundStyle(Theme.inkTertiary)
            }
            Spacer(minLength: 8)
            ShareLink(item: store.fileURL(file)) {
                Image(systemName: "square.and.arrow.up")
                    .font(.system(size: 16, weight: .medium))
                    .foregroundStyle(Theme.accent)
                    .frame(width: 40, height: 40)
                    .contentShape(Rectangle())
            }
            .accessibilityLabel("Teilen")
        }
        .padding(12)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous).strokeBorder(Theme.hairline))
        .contentShape(Rectangle())
        .onTapGesture(perform: open)
        .accessibilityElement(children: .combine)
        .accessibilityHint("Öffnet die Datei")
    }
}

// MARK: - SVG

struct SVGWebView: UIViewRepresentable {
    var svg: String
    var onReady: (WKWebView) -> Void = { _ in }

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        let prefs = WKWebpagePreferences()
        prefs.allowsContentJavaScript = false
        cfg.defaultWebpagePreferences = prefs
        let w = WKWebView(frame: .zero, configuration: cfg)
        w.isOpaque = false
        w.backgroundColor = .clear
        w.scrollView.isScrollEnabled = false
        w.scrollView.backgroundColor = .clear
        w.loadHTMLString(html, baseURL: nil)
        DispatchQueue.main.async { onReady(w) }
        return w
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    private var html: String {
        """
        <!doctype html><html><head><meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
        <style>html,body{margin:0;height:100%;background:#fff}body{display:flex;align-items:center;justify-content:center}svg{max-width:100%;max-height:100%;height:auto}</style>
        </head><body>\(svg)</body></html>
        """
    }
}

struct SnapshotItem: Identifiable {
    let id = UUID()
    let image: UIImage
}

struct SVGCard: View {
    var file: GeneratedFile
    @Environment(AppStore.self) private var store
    @State private var web: WKWebView?
    @State private var snapshot: SnapshotItem?
    @State private var showCode = false

    private var svg: String { (try? String(contentsOf: store.fileURL(file), encoding: .utf8)) ?? "" }

    var body: some View {
        VStack(spacing: 0) {
            SVGWebView(svg: svg) { web = $0 }
                .frame(height: 280)
                .background(Color.white)
            Divider().overlay(Theme.hairline)
            HStack(spacing: 2) {
                Text(file.name)
                    .font(Typo.caption.weight(.medium))
                    .foregroundStyle(Theme.inkSecondary)
                    .lineLimit(1)
                    .padding(.leading, 12)
                Spacer(minLength: 8)
                barButton("chevron.left.forwardslash.chevron.right", "Code zeigen") { showCode = true }
                barButton("photo", "Als Bild teilen") { exportPNG() }
                ShareLink(item: store.fileURL(file)) {
                    Image(systemName: "square.and.arrow.up")
                        .font(.system(size: 15, weight: .medium))
                        .frame(width: 40, height: 40)
                        .contentShape(Rectangle())
                }
                .foregroundStyle(Theme.accent)
                .accessibilityLabel("SVG-Datei teilen")
            }
            .frame(height: 42)
            .background(Theme.surface)
        }
        .clipShape(RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous).strokeBorder(Theme.hairline))
        .sheet(item: $snapshot) { item in
            ShareSheet(items: [item.image])
                .presentationDetents([.medium, .large])
        }
        .sheet(isPresented: $showCode) {
            NavigationStack {
                ScrollView {
                    Text(svg)
                        .font(Typo.monoSmall)
                        .textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(16)
                }
                .background(Theme.canvas)
                .navigationTitle(file.name)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Fertig") { showCode = false } }
                    ToolbarItem(placement: .primaryAction) {
                        Button { copy(svg); store.show("SVG-Code kopiert") } label: { Image(systemName: "doc.on.doc") }
                            .accessibilityLabel("Code kopieren")
                    }
                }
            }
        }
    }

    private func barButton(_ symbol: String, _ label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 15, weight: .medium))
                .frame(width: 40, height: 40)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .foregroundStyle(Theme.accent)
        .accessibilityLabel(label)
    }

    private func exportPNG() {
        guard let web else { return }
        let cfg = WKSnapshotConfiguration()
        cfg.snapshotWidth = 1600
        web.takeSnapshot(with: cfg) { image, _ in
            if let image { DispatchQueue.main.async { snapshot = SnapshotItem(image: image) } }
        }
    }
}

// MARK: - Betrachter

struct PDFFileView: UIViewRepresentable {
    var url: URL
    func makeUIView(context: Context) -> PDFView {
        let v = PDFView()
        v.autoScales = true
        v.document = PDFDocument(url: url)
        return v
    }
    func updateUIView(_ uiView: PDFView, context: Context) {}
}

struct FileViewer: View {
    var file: GeneratedFile
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""

    var body: some View {
        Group {
            switch file.format {
            case "pdf":
                PDFFileView(url: store.fileURL(file))
            case "svg":
                SVGWebView(svg: text)
            case "html":
                // Neu in 1.3: HTML-Seiten und kleine Apps live ausprobieren (ohne Internet)
                HTMLFileViewer(file: file)
            default:
                ScrollView {
                    Text(text)
                        .font(file.format == "md" || file.format == "txt" ? Typo.body : Typo.monoSmall)
                        .textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(16)
                }
            }
        }
        .background(Theme.canvas)
        .navigationTitle(file.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Fertig") { dismiss() } }
            ToolbarItem(placement: .primaryAction) {
                ShareLink(item: store.fileURL(file))
            }
        }
        .onAppear {
            if file.format != "pdf" {
                let raw = (try? String(contentsOf: store.fileURL(file), encoding: .utf8)) ?? "Die Datei kann nicht angezeigt werden."
                text = raw.count > 80_000 ? String(raw.prefix(80_000)) + "\n\n… (Anzeige gekürzt – die Datei ist vollständig)" : raw
            }
        }
    }
}
