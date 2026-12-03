import SwiftUI
import PhotosUI
import WebKit
import WidgetKit
import UniformTypeIdentifiers

// WidgetGen: eigene Widgets für Home- und Sperrbildschirm.
// Hintergrund aus Farbe, Verlauf, Foto (eigenes oder KI) oder HTML (eigenes, hochgeladen oder per KI),
// darüber Live-Daten wie Uhrzeit, Datum, Akku und Countdown. Wie viele Widgets man anlegen kann, hängt vom Plan ab.

// MARK: - HTML → Bild

/// Rendert HTML unsichtbar in einem WKWebView und macht ein Bild davon (Widgets können keine Webseiten zeigen).
@MainActor
final class HTMLSnapshotter: NSObject, WKNavigationDelegate {
    private var webView: WKWebView?
    private var continuation: CheckedContinuation<UIImage?, Never>?
    private var size: CGSize = .zero

    static func render(html: String, size: CGSize) async -> UIImage? {
        let s = HTMLSnapshotter()
        return await s.run(html: html, size: size)
    }

    private func run(html: String, size: CGSize) async -> UIImage? {
        self.size = size
        let wv = WKWebView(frame: CGRect(x: -5000, y: 0, width: size.width, height: size.height))
        wv.isOpaque = false
        wv.backgroundColor = .clear
        wv.scrollView.isScrollEnabled = false
        wv.scrollView.contentInsetAdjustmentBehavior = .never
        wv.navigationDelegate = self
        let window = UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first
        window?.addSubview(wv)
        webView = wv
        return await withCheckedContinuation { c in
            continuation = c
            let head = "<meta name=\"viewport\" content=\"width=\(Int(size.width)), initial-scale=1\">"
            wv.loadHTMLString(html.contains("<head>") ? html.replacingOccurrences(of: "<head>", with: "<head>" + head) : head + html, baseURL: nil)
            Task { @MainActor in
                try? await Task.sleep(for: .seconds(8))
                self.finish(nil)
            }
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(300))
            let cfg = WKSnapshotConfiguration()
            cfg.rect = CGRect(origin: .zero, size: self.size)
            cfg.afterScreenUpdates = true
            webView.takeSnapshot(with: cfg) { image, _ in
                Task { @MainActor in self.finish(image) }
            }
        }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { finish(nil) }

    private func finish(_ image: UIImage?) {
        guard let c = continuation else { return }
        continuation = nil
        webView?.removeFromSuperview()
        webView = nil
        c.resume(returning: image)
    }
}

// MARK: - Modell

@MainActor
@Observable
final class WidgetGenModel {
    var items: [WGWidget] = []
    var limit: Int?
    var error: String?
    var busy = false
    let demo: Bool

    init(demo: Bool) { self.demo = demo }

    var countText: String {
        guard let limit else { return "\(items.count) Widgets · unbegrenzt" }
        return "\(items.count) von \(limit) Widgets"
    }

    var canAdd: Bool { limit.map { items.count < $0 } ?? true }

    func load(app: AppModel) async {
        limit = app.account?.unlimited == true ? nil : (app.account?.limits?.widgets ?? 1)
        items = WGStore.load()
        if demo {
            if !items.contains(where: { $0.id.hasPrefix("demo-") }) {
                items = await DemoWidgets.make()
                WGStore.save(items)
            }
            return
        }
        guard let r = try? await API.shared.call("widgets/list") else { return }
        if r["limit"].isNull { limit = nil } else if let l = r["limit"].int { limit = l }
        let dec = JSONDecoder()
        dec.dateDecodingStrategy = .iso8601
        var merged: [WGWidget] = []
        for it in r["items"].array {
            guard let id = it["id"].string else { continue }
            var w = it["spec"].string?.data(using: .utf8).flatMap { try? dec.decode(WGWidget.self, from: $0) } ?? WGWidget()
            w.id = id
            w.name = it["name"].string ?? w.name
            w.family = WGFamily(rawValue: it["family"].string ?? "") ?? w.family
            if let local = items.first(where: { $0.id == id }) {
                w.htmlImage = local.htmlImage ?? w.htmlImage
                w.photoFile = local.photoFile ?? w.photoFile
            }
            if w.background == .html, !w.html.isEmpty, WGStore.image(w.htmlImage) == nil { w.htmlImage = await render(w, name: app.user?.firstName ?? "") }
            if w.background == .photo, WGStore.image(w.photoFile) == nil, let u = w.photoURL { w.photoFile = await download(u, id: w.id) }
            merged.append(w)
        }
        items = merged
        WGStore.save(items)
        reloadWidgets()
    }

    /// Speichern: HTML neu rendern, beim Backend anlegen bzw. ändern (Plan-Limit), lokal ablegen, Widgets neu laden.
    func save(_ widget: WGWidget, app: AppModel) async -> WGWidget? {
        var w = widget
        w.updated = .now
        if w.background == .html, !w.html.isEmpty { w.htmlImage = await render(w, name: app.user?.firstName ?? "") }
        if demo {
            upsert(w)
            return w
        }
        let isNew = !items.contains { $0.id == w.id }
        let enc = JSONEncoder()
        enc.dateEncodingStrategy = .iso8601
        let spec = (try? String(data: enc.encode(w), encoding: .utf8)) ?? "{}"
        var body: [String: Any] = ["name": w.name, "family": w.family.rawValue, "spec": spec]
        if !isNew { body["id"] = w.id }
        do {
            let r = try await API.shared.call("widgets/save", body)
            if let id = r["widget"]["id"].string { w.id = id }
            upsert(w)
            return w
        } catch let e as APIError {
            error = e.message
            if e.isLimit { app.showPaywall = true }
            return nil
        } catch {
            self.error = error.localizedDescription
            return nil
        }
    }

    func delete(_ w: WGWidget) async {
        if !demo { _ = try? await API.shared.call("widgets/delete", ["id": w.id]) }
        WGStore.remove(w.htmlImage)
        WGStore.remove(w.photoFile)
        items.removeAll { $0.id == w.id }
        WGStore.save(items)
        reloadWidgets()
    }

    private func upsert(_ w: WGWidget) {
        if let i = items.firstIndex(where: { $0.id == w.id }) { items[i] = w } else { items.insert(w, at: 0) }
        WGStore.save(items)
        reloadWidgets()
    }

    func reloadWidgets() {
        WidgetCenter.shared.reloadTimelines(ofKind: "StrawMindCustom")
    }

    func render(_ w: WGWidget, name: String) async -> String? {
        let size = w.family.designSize
        guard let img = await HTMLSnapshotter.render(html: WGTokens.fill(w.html, name: name), size: size), let png = img.pngData() else { return w.htmlImage }
        return WGStore.write(png, name: "\(w.id)-html.png")
    }

    func download(_ url: String, id: String) async -> String? {
        guard let u = URL(string: url), let (data, _) = try? await URLSession.shared.data(from: u) else { return nil }
        return WGStore.write(Self.downscale(data) ?? data, name: "\(id)-photo.jpg")
    }

    /// KI-HTML (10 Einheiten).
    func generateHTML(prompt: String, family: WGFamily, current: String) async -> String? {
        if demo { return DemoWidgets.morningHTML }
        busy = true
        defer { busy = false }
        do {
            let r = try await API.shared.call("widgets/generate_html", ["prompt": prompt, "family": family.rawValue, "current_html": current])
            return r["html"].string
        } catch {
            self.error = (error as? APIError)?.message ?? error.localizedDescription
            return nil
        }
    }

    /// KI-Foto (40 Einheiten).
    func aiPhoto(prompt: String, family: WGFamily, id: String) async -> (file: String, url: String)? {
        if demo { return nil }
        busy = true
        defer { busy = false }
        do {
            let ratio = family == .medium ? "16:9" : family == .large ? "1:1" : "1:1"
            let r = try await API.shared.call("widgets/image", ["prompt": prompt, "aspect_ratio": ratio])
            guard let url = r["url"].string, let file = await download(url, id: id) else { return nil }
            return (file, url)
        } catch {
            self.error = (error as? APIError)?.message ?? error.localizedDescription
            return nil
        }
    }

    /// Fotos auf höchstens 1200 px verkleinern (Widgets haben wenig Speicher).
    static func downscale(_ data: Data) -> Data? {
        guard let img = UIImage(data: data) else { return nil }
        let maxSide: CGFloat = 1200
        let s = min(1, maxSide / max(img.size.width, img.size.height))
        let size = CGSize(width: img.size.width * s, height: img.size.height * s)
        let r = UIGraphicsImageRenderer(size: size)
        return r.image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }.jpegData(compressionQuality: 0.85)
    }
}

// MARK: - Übersicht

struct WidgetGenHome: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var model = WidgetGenModel(demo: ProcessInfo.processInfo.arguments.contains("-SMDemo"))
    @State private var editing: WGWidget?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.l) {
                header
                if let e = model.error { Banner(kind: .error, text: e) }
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: Space.l)], spacing: Space.l) {
                    ForEach(model.items) { w in
                        Button { editing = w } label: { tile(w) }
                            .buttonStyle(.plain)
                            .contextMenu {
                                Button(role: .destructive) { Task { await model.delete(w) } } label: { Label("Löschen", systemImage: "trash") }
                            }
                    }
                    Button(action: newWidget) { addTile }
                        .buttonStyle(.plain)
                }
                howTo
            }
            .padding(Space.l)
            .readableWidth(820)
        }
        .background { StyleBackground() }
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button(action: newWidget) { Image(systemName: "plus") }.accessibilityLabel("Neues Widget")
            }
        }
        .task {
            await model.load(app: app)
            if app.demo == "widgeteditor", editing == nil { editing = model.items.first }
        }
        .fullScreenCover(item: $editing) { w in
            WidgetEditor(model: model, widget: w)
                .environment(\.kit, kit)
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("Eigene Widgets aus HTML, Fotos und Live-Daten – für Home- und Sperrbildschirm.")
                .font(.subheadline)
                .foregroundStyle(kit.secondaryText)
            HStack(spacing: 6) {
                Image(systemName: "square.grid.3x3.square").font(.caption)
                Text(model.countText).font(.caption.weight(.light))
            }
            .foregroundStyle(Brand.ink)
            .padding(.horizontal, 10).padding(.vertical, 4)
            .background(Brand.lightYellow, in: Capsule())
        }
    }

    private func tile(_ w: WGWidget) -> some View {
        VStack(spacing: 8) {
            WidgetStage(family: w.family, compact: true) {
                WGWidgetView(widget: w, battery: 0.8, html: WGStore.image(w.htmlImage), photo: WGStore.image(w.photoFile), systemTinted: false)
            }
            HStack(spacing: 4) {
                Image(systemName: w.family.symbol).font(.caption2)
                Text(w.name).font(.caption.weight(.light)).lineLimit(1)
            }
            .foregroundStyle(Brand.ink2)
        }
    }

    private var addTile: some View {
        VStack(spacing: 8) {
            ZStack {
                RoundedRectangle(cornerRadius: 22, style: .continuous)
                    .strokeBorder(style: StrokeStyle(lineWidth: 1, dash: [5, 4]))
                    .foregroundStyle(Brand.ink3)
                VStack(spacing: 6) {
                    Image(systemName: model.canAdd ? "plus" : "lock").font(.title3.weight(.light))
                    Text(model.canAdd ? "Neues Widget" : "Limit erreicht").font(.caption.weight(.light))
                }
                .foregroundStyle(Brand.ink2)
            }
            .frame(height: 150)
            Text(" ").font(.caption)
        }
    }

    private var howTo: some View {
        VStack(alignment: .leading, spacing: 6) {
            SectionLabel(text: "So kommt es auf den Bildschirm")
            Label("Home-Bildschirm gedrückt halten → Bearbeiten → Widget hinzufügen → StrawMind → „Eigenes Widget“.", systemImage: "iphone")
            Label("Sperrbildschirm gedrückt halten → Anpassen → Sperrbildschirm → Widgets → StrawMind.", systemImage: "lock")
            Label("Widget gedrückt halten → Widget bearbeiten → dein Widget auswählen.", systemImage: "hand.tap")
        }
        .font(.footnote)
        .foregroundStyle(kit.secondaryText)
        .padding(.top, Space.m)
    }

    private func newWidget() {
        guard model.canAdd else { app.showPaywall = true; return }
        editing = WGWidget(name: "Widget \(model.items.count + 1)", family: .small, background: .gradient, colors: [0xFFFFA2, 0xFFFDD5], layers: [WGLayer(kind: .time, position: .topLeading, size: 38), WGLayer(kind: .date, position: .bottomLeading, size: 14, weight: "light")])
    }
}

/// Bühne für die Vorschau: heller Home-Bildschirm oder dunkler Sperrbildschirm.
struct WidgetStage<Content: View>: View {
    var family: WGFamily
    var compact = false
    @ViewBuilder var content: Content

    var body: some View {
        let size = family.designSize
        let shape = RoundedRectangle(cornerRadius: family.cornerRadius, style: .continuous)
        ZStack {
            RoundedRectangle(cornerRadius: 22, style: .continuous)
                .fill(family.isLockScreen
                      ? AnyShapeStyle(LinearGradient(colors: [Color(hex: 0x1A1A1A), Color(hex: 0x3A2030)], startPoint: .top, endPoint: .bottom))
                      : AnyShapeStyle(LinearGradient(colors: [Brand.ivory, Brand.blush.opacity(0.7), Brand.lilac.opacity(0.6)], startPoint: .topLeading, endPoint: .bottomTrailing)))
            VStack(spacing: compact ? 4 : 10) {
                if family.isLockScreen && !compact {
                    Text("9:41").font(.system(size: 64, weight: .ultraLight)).foregroundStyle(.white.opacity(0.95))
                }
                content
                    .frame(width: size.width, height: size.height)
                    .background(family.isLockScreen ? Color.white.opacity(0.14) : Color.clear)
                    .clipShape(shape)
                    .shadow(color: .black.opacity(family.isLockScreen ? 0 : 0.12), radius: 10, y: 4)
                    .environment(\.colorScheme, family.isLockScreen ? .dark : .light)
                    .scaleEffect(compact ? min(1, 130 / max(size.width, size.height * 1.2)) : 1)
                    .frame(width: compact ? min(size.width, 130 * size.width / max(size.width, size.height * 1.2)) : size.width,
                           height: compact ? min(size.height, 130 * size.height / max(size.width, size.height * 1.2)) : size.height)
            }
            .padding(compact ? 10 : 24)
        }
        .frame(height: compact ? 150 : nil)
    }
}

// MARK: - Editor

struct WidgetEditor: View {
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss
    @Environment(\.kit) private var kit
    var model: WidgetGenModel
    @State var widget: WGWidget
    @State private var htmlImage: UIImage?
    @State private var photo: UIImage?
    @State private var photoItem: PhotosPickerItem?
    @State private var showHTMLFile = false
    @State private var aiPrompt = ""
    @State private var photoPrompt = ""
    @State private var rendering = false
    @State private var saving = false
    @State private var expanded: String?
    @State private var renderTask: Task<Void, Never>?

    init(model: WidgetGenModel, widget: WGWidget) {
        self.model = model
        _widget = State(initialValue: widget)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Space.xl) {
                    WidgetStage(family: widget.family) {
                        WGWidgetView(widget: widget, battery: 0.8, html: htmlImage, photo: photo, systemTinted: false)
                    }
                    .overlay(alignment: .topTrailing) {
                        if rendering { ProgressView().padding(12) }
                    }
                    TextField("Name", text: $widget.name)
                        .padding(.horizontal, Space.l)
                        .frame(height: 42)
                        .strawGlass(in: Capsule())
                    if let e = model.error { Banner(kind: .error, text: e) }
                    sizeSection
                    backgroundSection
                    layersSection
                }
                .padding(Space.l)
                .readableWidth(620)
            }
            .background { StyleBackground() }
            .navigationTitle(widget.name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button {
                        Task {
                            saving = true
                            if await model.save(widget, app: app) != nil { dismiss() }
                            saving = false
                        }
                    } label: { if saving { ProgressView() } else { Text("Sichern") } }
                    .disabled(saving)
                }
            }
            .task {
                htmlImage = WGStore.image(widget.htmlImage)
                photo = WGStore.image(widget.photoFile)
                if widget.background == .html, !widget.html.isEmpty, htmlImage == nil { scheduleRender(delay: 0) }
            }
            .onChange(of: widget.family) { _, _ in if widget.background == .html { scheduleRender(delay: 0) } }
            .onChange(of: photoItem) { _, item in
                guard let item else { return }
                Task {
                    if let data = try? await item.loadTransferable(type: Data.self), let small = WidgetGenModel.downscale(data) {
                        widget.photoFile = WGStore.write(small, name: "\(widget.id)-photo.jpg")
                        widget.photoURL = nil
                        photo = UIImage(data: small)
                        widget.background = .photo
                    }
                    photoItem = nil
                }
            }
            .fileImporter(isPresented: $showHTMLFile, allowedContentTypes: [.html, .plainText]) { result in
                guard case .success(let url) = result else { return }
                let ok = url.startAccessingSecurityScopedResource()
                defer { if ok { url.stopAccessingSecurityScopedResource() } }
                if let s = try? String(contentsOf: url, encoding: .utf8) {
                    widget.html = s
                    widget.background = .html
                    scheduleRender(delay: 0)
                }
            }
        }
    }

    // MARK: Größe

    private var sizeSection: some View {
        VStack(alignment: .leading, spacing: Space.s) {
            SectionLabel(text: "Größe")
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(WGFamily.allCases) { f in
                        chip(f.title, symbol: f.symbol, on: widget.family == f) { withAnimation(.snappy) { widget.family = f } }
                    }
                }
            }
        }
    }

    // MARK: Hintergrund

    private static let swatches: [UInt32] = [0xFFFFFF, 0x000000, 0xFFEB00, 0xFFF54A, 0xFFFFA2, 0xFFFDD5, 0xFFC3E7, 0xFFB2EE, 0xFF69C5, 0xFF009E, 0xE5007F]
    private static let gradients: [[UInt32]] = [
        [0xFFFFA2, 0xFFFDD5], [0xFFEB00, 0xFFFFA2], [0xFFFFA2, 0xFFFDD5, 0xFFC3E7], [0xFFC3E7, 0xFFB2EE],
        [0xFF69C5, 0xFF009E], [0xFF30B9, 0xE5007F], [0xFFFFFF, 0xFFFDD5], [0x000000, 0x3A2030],
    ]

    private var backgroundSection: some View {
        VStack(alignment: .leading, spacing: Space.m) {
            SectionLabel(text: "Hintergrund")
            HStack(spacing: 6) {
                ForEach(WGBackgroundKind.allCases) { k in
                    chip(k.title, symbol: icon(k), on: widget.background == k) {
                        withAnimation(.snappy) { widget.background = k }
                        if k == .html, !widget.html.isEmpty, htmlImage == nil { scheduleRender(delay: 0) }
                    }
                }
            }
            switch widget.background {
            case .color:
                swatchRow(Self.swatches.map { [$0] })
            case .gradient:
                swatchRow(Self.gradients)
            case .photo:
                photoControls
            case .html:
                htmlControls
            }
        }
    }

    private func icon(_ k: WGBackgroundKind) -> String {
        switch k {
        case .color: return "circle.fill"
        case .gradient: return "circle.lefthalf.filled"
        case .photo: return "photo"
        case .html: return "chevron.left.forwardslash.chevron.right"
        }
    }

    private func swatchRow(_ sets: [[UInt32]]) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 10) {
                ForEach(Array(sets.enumerated()), id: \.offset) { _, set in
                    Button { widget.colors = set } label: {
                        Circle()
                            .fill(LinearGradient(colors: set.map { Color(hex: $0) } + (set.count == 1 ? [Color(hex: set[0])] : []), startPoint: .topLeading, endPoint: .bottomTrailing))
                            .frame(width: 34, height: 34)
                            .overlay(Circle().stroke(Brand.line, lineWidth: 1))
                            .overlay(Circle().stroke(Brand.ink, lineWidth: widget.colors == set ? 2 : 0).padding(-3))
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(4)
        }
    }

    private var photoControls: some View {
        VStack(alignment: .leading, spacing: Space.s) {
            PhotosPicker(selection: $photoItem, matching: .images) {
                Label("Foto wählen", systemImage: "photo.on.rectangle")
            }
            .buttonStyle(.glass)
            aiRow(prompt: $photoPrompt, placeholder: "KI-Foto beschreiben, z. B. „Sonnenaufgang über Hamburg, Pastell“", cost: 40) {
                guard let r = await model.aiPhoto(prompt: photoPrompt, family: widget.family, id: widget.id) else { return }
                widget.photoFile = r.file
                widget.photoURL = r.url
                photo = WGStore.image(r.file)
            }
        }
    }

    private var htmlControls: some View {
        VStack(alignment: .leading, spacing: Space.s) {
            TextEditor(text: $widget.html)
                .font(.caption.monospaced())
                .scrollContentBackground(.hidden)
                .frame(height: 150)
                .padding(8)
                .background(Color.black.opacity(0.035), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Brand.line, lineWidth: 0.75))
                .overlay(alignment: .topLeading) {
                    if widget.html.isEmpty {
                        Text("<html>…</html> einfügen, Datei laden oder per KI erstellen").font(.caption.monospaced()).foregroundStyle(Brand.ink3).padding(14).allowsHitTesting(false)
                    }
                }
                .onChange(of: widget.html) { _, _ in scheduleRender(delay: 0.8) }
            HStack(spacing: 8) {
                Button { showHTMLFile = true } label: { Label("HTML-Datei", systemImage: "doc.badge.arrow.up") }
                Button { scheduleRender(delay: 0) } label: { Label("Aktualisieren", systemImage: "arrow.clockwise") }
            }
            .buttonStyle(.glass)
            .font(.footnote)
            aiRow(prompt: $aiPrompt, placeholder: "Widget beschreiben, z. B. „Minimalistischer Tagesplan mit Sonne“", cost: 10) {
                guard let html = await model.generateHTML(prompt: aiPrompt, family: widget.family, current: widget.html) else { return }
                widget.html = html
                scheduleRender(delay: 0)
            }
            Text("Platzhalter: {{date}}, {{weekday}}, {{name}}. Uhrzeit und Akku als Ebene darüberlegen – die bleiben live.")
                .font(.caption2)
                .foregroundStyle(Brand.ink3)
        }
    }

    private func aiRow(prompt: Binding<String>, placeholder: String, cost: Int, run: @escaping () async -> Void) -> some View {
        HStack(spacing: 8) {
            TextField(placeholder, text: prompt, axis: .vertical)
                .lineLimit(1...3)
                .font(.footnote)
            Button {
                Task { await run() }
            } label: {
                if model.busy {
                    ProgressView().frame(width: 30, height: 30)
                } else {
                    HStack(spacing: 4) {
                        Image(systemName: "sparkles")
                        Text("\(cost) E").font(.caption2.weight(.light))
                    }
                    .foregroundStyle(.white)
                    .padding(.horizontal, 10)
                    .frame(height: 30)
                    .background(Brand.ink, in: Capsule())
                }
            }
            .buttonStyle(.plain)
            .disabled(prompt.wrappedValue.trimmed.isEmpty || model.busy)
            .accessibilityLabel("Mit KI erstellen, \(cost) Einheiten")
        }
        .padding(.leading, 14)
        .padding(.trailing, 6)
        .padding(.vertical, 6)
        .strawGlass(in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }

    private func scheduleRender(delay: Double) {
        renderTask?.cancel()
        guard !widget.html.isEmpty else { htmlImage = nil; return }
        renderTask = Task {
            if delay > 0 { try? await Task.sleep(for: .seconds(delay)) }
            if Task.isCancelled { return }
            rendering = true
            let img = await HTMLSnapshotter.render(html: WGTokens.fill(widget.html, name: app.user?.firstName ?? ""), size: widget.family.designSize)
            if !Task.isCancelled, let img { htmlImage = img }
            rendering = false
        }
    }

    // MARK: Ebenen

    private var layersSection: some View {
        VStack(alignment: .leading, spacing: Space.s) {
            HStack {
                SectionLabel(text: "Ebenen")
                Spacer()
                Menu {
                    ForEach(WGLayerKind.allCases) { k in
                        Button { addLayer(k) } label: { Label(k.title, systemImage: k.symbol) }
                    }
                } label: {
                    Label("Ebene", systemImage: "plus").font(.footnote.weight(.light))
                        .padding(.horizontal, 12).frame(height: 30)
                        .strawGlass(in: Capsule(), interactive: true)
                }
            }
            if widget.layers.isEmpty {
                Text("Noch keine Ebenen. Füge Uhrzeit, Datum, Akku oder einen Countdown hinzu.")
                    .font(.footnote).foregroundStyle(Brand.ink3)
            }
            ForEach($widget.layers) { $layer in
                layerRow($layer)
            }
        }
    }

    private func addLayer(_ k: WGLayerKind) {
        var l = WGLayer(kind: k)
        switch k {
        case .time: l.size = widget.family.isLockScreen ? 22 : 38
        case .countdown: l.text = "Bis zum Urlaub"; l.target = Calendar.current.date(byAdding: .day, value: 14, to: .now); l.position = .center; l.size = 30
        case .battery: l.position = .bottomTrailing; l.size = 13; l.weight = "light"
        case .text: l.text = "Hallo"; l.size = 16; l.weight = "light"
        default: l.size = 15; l.weight = "light"; l.position = .bottomLeading
        }
        withAnimation(.snappy) {
            widget.layers.append(l)
            expanded = l.id
        }
    }

    private func layerRow(_ layer: Binding<WGLayer>) -> some View {
        let l = layer.wrappedValue
        let open = expanded == l.id
        return VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                Image(systemName: l.kind.symbol)
                    .font(.system(size: 13))
                    .frame(width: 30, height: 30)
                    .background(Brand.lightYellow, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                VStack(alignment: .leading, spacing: 1) {
                    Text(l.kind.title).font(.subheadline.weight(.light))
                    Text("\(l.position.title) · \(Int(l.size)) pt").font(.caption2).foregroundStyle(Brand.ink3)
                }
                Spacer()
                Button { withAnimation(.snappy) { expanded = open ? nil : l.id } } label: {
                    Image(systemName: "chevron.down").rotationEffect(.degrees(open ? 180 : 0))
                }
                Button(role: .destructive) { withAnimation(.snappy) { widget.layers.removeAll { $0.id == l.id } } } label: { Image(systemName: "trash") }
            }
            .buttonStyle(.borderless)
            .foregroundStyle(Brand.ink)
            if open {
                if l.kind == .text || l.kind == .countdown {
                    TextField(l.kind == .countdown ? "Titel, z. B. „Bis zum Urlaub“" : "Text", text: layer.text)
                        .textFieldStyle(.roundedBorder)
                }
                if l.kind == .countdown {
                    DatePicker("Ziel", selection: Binding(get: { layer.wrappedValue.target ?? .now }, set: { layer.wrappedValue.target = $0 }), displayedComponents: [.date, .hourAndMinute])
                        .font(.footnote)
                }
                HStack {
                    Text("Größe").font(.footnote)
                    Slider(value: layer.size, in: 8...72, step: 1)
                }
                HStack(spacing: 8) {
                    Menu {
                        Picker("Position", selection: layer.position) {
                            ForEach(WGPosition.allCases) { p in Text(p.title).tag(p) }
                        }
                    } label: { Label(l.position.title, systemImage: "arrow.up.and.down.and.arrow.left.and.right").font(.footnote) }
                    Menu {
                        Picker("Stärke", selection: layer.weight) {
                            Text("Ultraleicht").tag("ultraLight"); Text("Leicht").tag("light"); Text("Normal").tag("regular"); Text("Halbfett").tag("semibold"); Text("Fett").tag("bold")
                        }
                    } label: { Label("Stärke", systemImage: "bold").font(.footnote) }
                    Spacer()
                }
                HStack(spacing: 8) {
                    ForEach(WGColor.allCases) { c in
                        Button { layer.wrappedValue.color = c } label: {
                            Circle().fill(c.color).frame(width: 24, height: 24)
                                .overlay(Circle().stroke(Brand.line, lineWidth: 1))
                                .overlay(Circle().stroke(Brand.ink, lineWidth: l.color == c ? 2 : 0).padding(-3))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
        .padding(12)
        .background(Color.white, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Brand.line, lineWidth: 0.75))
    }

    private func chip(_ title: String, symbol: String, on: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 4) {
                Image(systemName: symbol).font(.system(size: 10.5))
                Text(title).font(.system(size: 12, weight: on ? .regular : .light))
            }
            .foregroundStyle(on ? Color.white : Brand.ink)
            .padding(.horizontal, 11)
            .frame(height: 28)
            .background { if on { Capsule().fill(Brand.ink) } }
            .strawGlass(in: Capsule(), interactive: true)
        }
        .buttonStyle(.plain)
    }
}

// MARK: - Beispiel-Widgets (Demo)

enum DemoWidgets {
    static let morningHTML = """
    <html><head><style>
    html,body{margin:0;width:364px;height:170px;overflow:hidden;font-family:-apple-system,system-ui}
    body{background:linear-gradient(135deg,#FFFFA2 0%,#FFFDD5 45%,#FFC3E7 100%);position:relative}
    .sun{position:absolute;right:-30px;top:-40px;width:170px;height:170px;border-radius:50%;background:radial-gradient(circle,#FFF54A 0%,#FFFFA2 55%,rgba(255,255,162,0) 70%)}
    .ring{position:absolute;right:26px;top:34px;width:92px;height:92px;border-radius:50%;border:1.5px solid rgba(229,0,127,.35)}
    .day{position:absolute;left:16px;bottom:16px;color:#000}
    .day b{display:block;font-weight:200;font-size:26px;letter-spacing:-.5px}
    .day span{font-weight:300;font-size:12px;opacity:.6}
    </style></head><body><div class="sun"></div><div class="ring"></div>
    <div class="day"><b>{{weekday}}</b><span>{{date}} · Guten Tag, {{name}}</span></div></body></html>
    """

    static let focusHTML = """
    <html><head><style>
    html,body{margin:0;width:364px;height:382px;overflow:hidden;font-family:-apple-system,system-ui;background:#fff}
    .bg{position:absolute;inset:0;background:radial-gradient(circle at 80% 10%,#FFC3E7 0%,rgba(255,195,231,0) 45%),radial-gradient(circle at 10% 90%,#FFFFA2 0%,rgba(255,255,162,0) 50%)}
    h1{position:absolute;left:18px;top:96px;margin:0;font-weight:200;font-size:28px;letter-spacing:-.5px}
    ul{position:absolute;left:18px;top:142px;margin:0;padding:0;list-style:none;font-weight:300;font-size:14px}
    li{padding:9px 0;border-bottom:1px solid rgba(0,0,0,.08);width:320px}
    li i{display:inline-block;width:10px;height:10px;border-radius:50%;background:#FF009E;margin-right:10px}
    li.y i{background:#FFEB00}
    </style></head><body><div class="bg"></div><h1>Heute im Fokus</h1>
    <ul><li><i></i>Latein Lektion 12</li><li class="y"><i></i>Präsentation Photosynthese</li><li><i></i>StrawMind Screenshots</li><li class="y"><i></i>Sport 18 Uhr</li></ul></body></html>
    """

    static func make() async -> [WGWidget] {
        var morning = WGWidget(id: "demo-1", name: "Guten Morgen", family: .medium, background: .html, colors: [], html: morningHTML,
                               layers: [WGLayer(kind: .time, position: .topLeading, size: 40), WGLayer(kind: .battery, position: .topTrailing, size: 12, weight: "light")])
        var focus = WGWidget(id: "demo-2", name: "Fokus", family: .large, background: .html, colors: [], html: focusHTML,
                             layers: [WGLayer(kind: .time, position: .topLeading, size: 44), WGLayer(kind: .date, position: .topTrailing, size: 13, weight: "light")])
        let holiday = WGWidget(id: "demo-3", name: "Urlaub", family: .small, background: .gradient, colors: [0xFFEB00, 0xFFFFA2],
                               layers: [WGLayer(kind: .text, text: "Sommerferien", position: .topLeading, size: 14, weight: "light"),
                                        WGLayer(kind: .countdown, text: "noch", target: Calendar.current.date(byAdding: .day, value: 12, to: .now), position: .bottomLeading, size: 34)])
        let lock = WGWidget(id: "demo-4", name: "Prüfung", family: .rectangular, background: .color, colors: [0x000000],
                            layers: [WGLayer(kind: .countdown, text: "Mathe-Prüfung", target: Calendar.current.date(byAdding: .day, value: 3, to: .now), position: .leading, size: 22, weight: "light", color: .white),
                                     WGLayer(kind: .battery, position: .trailing, size: 12, weight: "light", color: .white)])
        let pink = WGWidget(id: "demo-5", name: "Woche", family: .small, background: .gradient, colors: [0xFF69C5, 0xFF009E],
                            layers: [WGLayer(kind: .weekday, position: .topLeading, size: 15, weight: "light", color: .white),
                                     WGLayer(kind: .week, position: .bottomLeading, size: 34, color: .white)])
        for i in [0, 1] {
            var w = i == 0 ? morning : focus
            if let img = await HTMLSnapshotter.render(html: WGTokens.fill(w.html, name: "Alex"), size: w.family.designSize), let png = img.pngData() {
                w.htmlImage = WGStore.write(png, name: "\(w.id)-html.png")
            }
            if i == 0 { morning = w } else { focus = w }
        }
        return [morning, focus, holiday, lock, pink]
    }
}
