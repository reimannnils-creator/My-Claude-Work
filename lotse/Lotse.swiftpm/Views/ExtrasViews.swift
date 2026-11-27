// ExtrasViews.swift – Live-Vorschau für HTML-Apps (ohne Netzwerk), Skript-Bibliothek mit Editor und Ausführen,
// Python-Status und PDF-Export eines Chats.

import SwiftUI
import UIKit
import WebKit

// MARK: - HTML-Vorschau

/// Zeigt eine HTML-Datei mit JavaScript, aber ohne Internet (alle http/https-Anfragen werden blockiert).
struct HTMLPreview: UIViewRepresentable {
    var fileURL: URL
    var readAccess: URL

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .nonPersistent()
        cfg.defaultWebpagePreferences.allowsContentJavaScript = true
        cfg.allowsInlineMediaPlayback = true
        let w = WKWebView(frame: .zero, configuration: cfg)
        w.navigationDelegate = context.coordinator
        w.isOpaque = false
        w.backgroundColor = .white
        w.scrollView.contentInsetAdjustmentBehavior = .automatic
        HTMLPreview.offlineRules { rules in
            if let rules { w.configuration.userContentController.add(rules) }
            w.loadFileURL(fileURL, allowingReadAccessTo: readAccess)
        }
        return w
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    /// Regel-Liste, die jeden Netzwerkzugriff blockiert (einmal übersetzt, dann zwischengespeichert).
    @MainActor private static var cached: WKContentRuleList?

    @MainActor
    static func offlineRules(_ done: @escaping (WKContentRuleList?) -> Void) {
        if let cached { done(cached); return }
        let json = #"[{"trigger":{"url-filter":"^https?://.*"},"action":{"type":"block"}},{"trigger":{"url-filter":"^wss?://.*"},"action":{"type":"block"}}]"#
        let ruleStore: WKContentRuleListStore? = WKContentRuleListStore.default()
        guard let store = ruleStore else { done(nil); return }
        store.compileContentRuleList(forIdentifier: "lotse-offline", encodedContentRuleList: json) { list, _ in
            Task { @MainActor in
                cached = list
                done(list)
            }
        }
    }

    final class Coordinator: NSObject, WKNavigationDelegate {
        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
            let scheme = navigationAction.request.url?.scheme?.lowercased() ?? ""
            return ["file", "about", "data", "blob"].contains(scheme) ? .allow : .cancel
        }
    }
}

/// HTML-Datei aus dem Chat mit Umschalter Vorschau/Code.
struct HTMLFileViewer: View {
    var file: GeneratedFile
    @Environment(AppStore.self) private var store
    @State private var showCode = false
    @State private var text = ""

    var body: some View {
        let url = store.fileURL(file)
        Group {
            if showCode {
                ScrollView([.vertical, .horizontal]) {
                    Text(text)
                        .font(Typo.monoSmall)
                        .textSelection(.enabled)
                        .fixedSize()
                        .padding(16)
                }
            } else {
                HTMLPreview(fileURL: url, readAccess: url.deletingLastPathComponent())
            }
        }
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button { showCode.toggle() } label: {
                    Image(systemName: showCode ? "play.rectangle" : "chevron.left.forwardslash.chevron.right")
                }
                .accessibilityLabel(showCode ? "Vorschau" : "Code zeigen")
            }
        }
        .onAppear { text = (try? String(contentsOf: url, encoding: .utf8)) ?? "" }
    }
}

// MARK: - Skript-Bibliothek

struct ScriptsView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @Environment(\.isSheetRoot) private var isSheetRoot
    @State private var newScript: SavedScript?

    var body: some View {
        List {
            Section {
                if store.scripts.isEmpty {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("Noch keine Skripte").font(Typo.bodyMedium).foregroundStyle(Theme.ink)
                        Text("Tippe auf +, um ein Python- oder JavaScript-Skript zu schreiben. Die KI kann auch selbst Skripte anlegen, wenn du sie im Chat darum bittest.")
                            .font(Typo.footnote).foregroundStyle(Theme.inkSecondary)
                    }
                    .padding(.vertical, 6)
                }
                ForEach(store.scripts) { s in
                    NavigationLink {
                        ScriptEditorView(script: s)
                    } label: {
                        HStack(spacing: 12) {
                            IconTile(symbol: s.language.symbol)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(s.name).font(Typo.bodyMedium)
                                Text(s.summary.isEmpty ? s.language.label : "\(s.language.label) · \(s.summary)")
                                    .font(Typo.caption).foregroundStyle(Theme.inkTertiary).lineLimit(2)
                            }
                        }
                    }
                }
                .onDelete { idx in
                    let ids = idx.map { store.scripts[$0].id }
                    for id in ids { store.deleteScript(id) }
                }
            } footer: {
                Text("Skripte laufen auf dem Gerät – JavaScript mit JavaScriptCore, Python mit einer eingebauten Python-Laufzeit, beides ohne Internet. Die KI kann Skripte speichern und per Name ausführen. Die Eingabe steht im Skript als Variable INPUT bereit.")
            }
        }
        .paperList()
        .navigationTitle("Skripte")
        .toolbar {
            SheetCloseToolbar(dismiss: dismiss, isRoot: isSheetRoot)
            ToolbarItem(placement: .primaryAction) {
                Menu {
                    Button { newScript = SavedScript(name: "Neues Python-Skript", language: .python, code: "print(\"Hallo aus Python!\", INPUT)\n") } label: { Label("Python", systemImage: "chevron.left.forwardslash.chevron.right") }
                    Button { newScript = SavedScript(name: "Neues JavaScript", language: .javascript, code: "console.log(\"Hallo aus JavaScript!\", INPUT);\n") } label: { Label("JavaScript", systemImage: "curlybraces") }
                } label: { Image(systemName: "plus") }
                .accessibilityLabel("Neues Skript")
            }
        }
        .navigationDestination(item: $newScript) { s in
            ScriptEditorView(script: s, isNew: true)
        }
    }
}

extension SavedScript: Hashable {
    func hash(into hasher: inout Hasher) { hasher.combine(id) }
}

struct ScriptEditorView: View {
    var script: SavedScript
    var isNew = false
    @State private var savedOnce = false
    @Environment(AppStore.self) private var store
    @State private var name = ""
    @State private var language: SavedScript.Language = .python
    @State private var code = ""
    @State private var input = ""
    @State private var output = ""
    @State private var outputIsError = false
    @State private var running = false
    @State private var loaded = false

    var body: some View {
        Form {
            Section {
                TextField("Name", text: $name)
                Picker("Sprache", selection: $language) {
                    ForEach(SavedScript.Language.allCases, id: \.self) { l in Text(l.label).tag(l) }
                }
                .pickerStyle(.segmented)
            }
            Section("Code") {
                TextEditor(text: $code)
                    .font(Typo.monoSmall)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .frame(minHeight: 240)
            }
            Section {
                TextField("Eingabe (INPUT, optional)", text: $input, axis: .vertical)
                    .lineLimit(1...4)
                Button {
                    Task { await run() }
                } label: {
                    HStack {
                        Label(running ? "Läuft …" : "Ausführen", systemImage: "play.fill")
                        Spacer()
                        if running { ProgressView() }
                    }
                }
                .disabled(running || code.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            } footer: {
                if language == .python && !PythonRunner.isAvailable {
                    Text("Python ist in diesem Build nicht enthalten.")
                }
            }
            if !output.isEmpty {
                Section("Ausgabe") {
                    Text(output)
                        .font(Typo.monoSmall)
                        .foregroundStyle(outputIsError ? Theme.danger : Theme.ink)
                        .textSelection(.enabled)
                }
            }
        }
        .paperList()
        .navigationTitle(name.isEmpty ? "Skript" : name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .confirmationAction) {
                Button("Sichern") { save() }
                    .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty || code.isEmpty)
            }
        }
        .onAppear {
            guard !loaded else { return }
            loaded = true
            name = script.name
            language = script.language
            code = script.code
            output = script.lastOutput ?? ""
        }
    }

    private func save() {
        var s = script
        s.name = name.trimmingCharacters(in: .whitespaces)
        s.language = language
        s.code = code
        store.updateScript(s)
        savedOnce = true
        store.show("Skript gesichert", symbol: "checkmark.circle.fill")
    }

    private func run() async {
        running = true
        var s = script
        s.language = language
        s.code = code
        let r = await ScriptRunner.run(s, input: input)
        output = r.text
        outputIsError = r.isError
        if !r.files.isEmpty { output += "\n\nDateien: " + r.files.keys.sorted().joined(separator: ", ") }
        // Bugfix: auch neue Skripte merken sich ihre Ausgabe, sobald sie einmal gesichert wurden
        if !isNew || savedOnce { store.recordScriptOutput(script.id, r.text) }
        running = false
    }
}

// MARK: - Chat als PDF

struct SharedURL: Identifiable {
    let id = UUID()
    let url: URL
}

enum ChatPDF {
    @MainActor
    static func make(_ c: Conversation, store: AppStore) -> URL? {
        let md = ChatExport.markdown(c, store: store)
        let data = FileFactory.pdf(from: md, title: c.title)
        let safe = FileFormat.safeName(c.title, format: "pdf")
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(safe)
        do {
            try data.write(to: url, options: .atomic)
            return url
        } catch {
            return nil
        }
    }
}
