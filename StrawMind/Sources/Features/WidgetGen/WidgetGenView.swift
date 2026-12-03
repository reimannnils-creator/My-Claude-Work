import SwiftUI
import PhotosUI
import WebKit
import WidgetKit
import UniformTypeIdentifiers

// WidgetGen: Die KI baut echte Widgets für Home- und Sperrbildschirm von iPhone und iPad –
// hier im Apps-Tab, im Chat („Mach mir ein Widget …“) und im Agenten. Das Aussehen ist HTML (als Bild gerendert),
// darüber liegen Live-Werte wie Uhrzeit, Datum, Akku und Countdown. Wie viele Widgets man haben kann, hängt vom Plan ab.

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
    var lastCreated: String?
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
        var merged: [WGWidget] = []
        for it in r["items"].array {
            guard let id = it["id"].string, var w = WGWidget.fromSpec(it["spec"].string, id: id) else { continue }
            w.name = it["name"].string ?? w.name
            w.family = WGFamily(rawValue: it["family"].string ?? "") ?? w.family
            if let local = items.first(where: { $0.id == id }), local.html == w.html {
                w.htmlImage = local.htmlImage
                w.photoFile = local.photoFile
            }
            if w.background == .html, !w.html.isEmpty, WGStore.image(w.htmlImage) == nil { w.htmlImage = await Self.render(w, name: app.user?.firstName ?? "") }
            if w.background == .photo, WGStore.image(w.photoFile) == nil, let u = w.photoURL { w.photoFile = await download(u, id: w.id) }
            merged.append(w)
        }
        items = merged
        WGStore.save(items)
        Self.reloadWidgets()
    }

    /// Widget aus einer Beschreibung bauen lassen (10 Einheiten) oder ein bestehendes überarbeiten.
    func create(prompt: String, family: WGFamily, refine: WGWidget? = nil, app: AppModel) async -> WGWidget? {
        error = nil
        if demo {
            busy = true
            try? await Task.sleep(for: .seconds(1))
            busy = false
            return items.first
        }
        busy = true
        defer { busy = false }
        var body: [String: Any] = ["prompt": prompt, "family": family.rawValue]
        if let refine { body["id"] = refine.id }
        do {
            let r = try await API.shared.call("widgets/create_ai", body)
            guard let id = r["widget"]["id"].string, var w = WGWidget.fromSpec(r["widget"]["spec"].string, id: id) else {
                error = "Das Widget konnte nicht gelesen werden."
                return nil
            }
            w.htmlImage = await Self.render(w, name: app.user?.firstName ?? "")
            if let i = items.firstIndex(where: { $0.id == id }) { items[i] = w } else { items.insert(w, at: 0) }
            WGStore.save(items)
            Self.reloadWidgets()
            lastCreated = id
            await app.refreshMe()
            return w
        } catch let e as APIError {
            error = e.message
            if e.isLimit { app.showPaywall = e.code == "plan" || e.message.contains("Widget") }
            return nil
        } catch {
            self.error = error.localizedDescription
            return nil
        }
    }

    func rename(_ w: WGWidget, to name: String) async {
        var w = w
        w.name = name
        if !demo {
            let spec = (try? String(data: JSONEncoder().encode(w), encoding: .utf8)) ?? "{}"
            _ = try? await API.shared.call("widgets/save", ["id": w.id, "name": name, "family": w.family.rawValue, "spec": spec])
        }
        if let i = items.firstIndex(where: { $0.id == w.id }) { items[i] = w }
        WGStore.save(items)
        Self.reloadWidgets()
    }

    func delete(_ w: WGWidget) async {
        if !demo { _ = try? await API.shared.call("widgets/delete", ["id": w.id]) }
        WGStore.remove(w.htmlImage)
        WGStore.remove(w.photoFile)
        items.removeAll { $0.id == w.id }
        WGStore.save(items)
        Self.reloadWidgets()
    }

    static func reloadWidgets() {
        WidgetCenter.shared.reloadTimelines(ofKind: "StrawMindCustom")
    }

    /// HTML als Bild in den WidgetGen-Ordner rendern (die Widget-Erweiterung zeigt dieses Bild).
    static func render(_ w: WGWidget, name: String) async -> String? {
        guard !w.html.isEmpty,
              let img = await HTMLSnapshotter.render(html: WGTokens.fill(w.html, name: name), size: w.family.designSize),
              let png = img.pngData() else { return w.htmlImage }
        return WGStore.write(png, name: "\(w.id)-html.png")
    }

    /// Ein im Chat oder vom Agenten gebautes Widget sofort für die Widget-Erweiterung ablegen.
    static func cache(_ w: WGWidget, name: String) async -> WGWidget {
        var w = w
        if WGStore.widget(w.id)?.html == w.html, let existing = WGStore.widget(w.id)?.htmlImage, WGStore.image(existing) != nil {
            w.htmlImage = existing
        } else {
            w.htmlImage = await render(w, name: name)
        }
        WGStore.upsert(w)
        reloadWidgets()
        return w
    }

    func download(_ url: String, id: String) async -> String? {
        guard let u = URL(string: url), let (data, _) = try? await URLSession.shared.data(from: u) else { return nil }
        return WGStore.write(Self.downscale(data) ?? data, name: "\(id)-photo.jpg")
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

// MARK: - WidgetGen im Apps-Tab

/// Beschreiben, Größe wählen, bauen lassen – darunter nur die eigenen, von der KI gebauten Widgets.
struct WidgetGenHome: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var model = WidgetGenModel(demo: ProcessInfo.processInfo.arguments.contains("-SMDemo"))
    @State private var prompt = ""
    @State private var family: WGFamily = .small
    @State private var open: WGWidget?
    @FocusState private var focused: Bool

    private let ideas = [
        "Minimalistische Uhr mit Datum und Akku",
        "Countdown bis zu den Sommerferien, sonnig gelb",
        "Tagesplan mit Begrüßung und kleiner Sonne",
        "Kalenderwoche groß in Pink",
        "Fokus-Liste für heute mit drei Punkten",
    ]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.xl) {
                composer
                if let e = model.error { Banner(kind: .error, text: e) }
                gallery
                howTo
            }
            .padding(Space.l)
            .readableWidth(820)
        }
        .scrollDismissesKeyboard(.interactively)
        .background { StyleBackground() }
        .task {
            await model.load(app: app)
            if app.demo == "widgetdetail", open == nil { open = model.items.first }
        }
        .sheet(item: $open) { w in
            WidgetDetail(model: model, widget: w)
                .environment(\.kit, kit)
        }
    }

    // MARK: Eingabe

    private var composer: some View {
        VStack(alignment: .leading, spacing: Space.m) {
            HStack(spacing: 8) {
                Image(systemName: "sparkles").font(.system(size: 13))
                    .frame(width: 30, height: 30)
                    .background(Brand.lightYellow, in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                VStack(alignment: .leading, spacing: 1) {
                    Text("Neues Widget").font(.subheadline.weight(.light))
                    Text("Die KI baut ein echtes Widget für iPhone und iPad. Auch im Chat: „Mach mir ein Widget …“")
                        .font(.caption2).foregroundStyle(Brand.ink3)
                }
            }
            TextField("Beschreibe dein Widget …", text: $prompt, axis: .vertical)
                .lineLimit(2...5)
                .focused($focused)
                .padding(12)
                .background(Color.white, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Brand.line, lineWidth: 0.75))
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(ideas, id: \.self) { idea in
                        Button { prompt = idea } label: {
                            Text(idea).font(.caption.weight(.light)).foregroundStyle(Brand.ink2)
                                .padding(.horizontal, 10).frame(height: 26)
                                .overlay(Capsule().stroke(Brand.line, lineWidth: 0.75))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(WGFamily.allCases.filter { $0 != .inline }) { f in
                        chip(f.title, symbol: f.symbol, on: family == f) { withAnimation(.snappy) { family = f } }
                    }
                }
            }
            Button(action: build) {
                HStack(spacing: 8) {
                    if model.busy { ProgressView().tint(.white) } else { Image(systemName: "wand.and.sparkles") }
                    Text(model.busy ? "Wird gebaut …" : "Widget bauen").font(.body.weight(.light))
                    if !model.busy { Text("· 10 E").font(.caption.weight(.light)).opacity(0.7) }
                }
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity)
                .frame(height: 46)
                .background(Brand.ink, in: Capsule())
            }
            .buttonStyle(.plain)
            .disabled(prompt.trimmed.isEmpty || model.busy)
            .opacity(prompt.trimmed.isEmpty ? 0.4 : 1)
        }
        .padding(Space.l)
        .background(Color.white.opacity(0.7), in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 24, style: .continuous).stroke(Brand.line, lineWidth: 0.75))
    }

    private func build() {
        guard model.canAdd else { app.showPaywall = true; return }
        focused = false
        Task {
            if let w = await model.create(prompt: prompt, family: family, app: app) {
                prompt = ""
                open = w
            }
        }
    }

    // MARK: Meine Widgets

    private var gallery: some View {
        VStack(alignment: .leading, spacing: Space.m) {
            HStack {
                SectionLabel(text: "Meine Widgets")
                Spacer()
                Text(model.countText)
                    .font(.caption.weight(.light))
                    .padding(.horizontal, 10).padding(.vertical, 4)
                    .background(Brand.lightYellow, in: Capsule())
            }
            if model.items.isEmpty {
                Text("Noch keine Widgets. Beschreibe oben eins – oder frag im Chat danach.")
                    .font(.footnote).foregroundStyle(Brand.ink3)
            }
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: Space.l)], spacing: Space.l) {
                ForEach(model.items) { w in
                    Button { open = w } label: { tile(w) }
                        .buttonStyle(.plain)
                        .contextMenu {
                            Button(role: .destructive) { Task { await model.delete(w) } } label: { Label("Löschen", systemImage: "trash") }
                        }
                }
            }
        }
    }

    private func tile(_ w: WGWidget) -> some View {
        VStack(spacing: 8) {
            WidgetStage(family: w.family, compact: true) {
                WGWidgetView(widget: w, battery: 0.8, html: WGStore.image(w.htmlImage), photo: WGStore.image(w.photoFile))
            }
            HStack(spacing: 4) {
                Image(systemName: w.family.symbol).font(.caption2)
                Text(w.name).font(.caption.weight(.light)).lineLimit(1)
            }
            .foregroundStyle(Brand.ink2)
        }
    }

    private var howTo: some View {
        VStack(alignment: .leading, spacing: 6) {
            SectionLabel(text: "So kommt es auf den Bildschirm")
            Label("Home-Bildschirm gedrückt halten → Bearbeiten → Widget hinzufügen → StrawMind → „Eigenes Widget“.", systemImage: "iphone")
            Label("Widget gedrückt halten → Widget bearbeiten → dein Widget auswählen.", systemImage: "hand.tap")
            Label("Sperrbildschirm gedrückt halten → Anpassen → Sperrbildschirm → Widgets → StrawMind.", systemImage: "lock")
        }
        .font(.footnote)
        .foregroundStyle(kit.secondaryText)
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

/// Bühne für die Vorschau: heller Home-Bildschirm (iPhone oder iPad) oder dunkler Sperrbildschirm.
struct WidgetStage<Content: View>: View {
    var family: WGFamily
    var compact = false
    @ViewBuilder var content: Content

    var body: some View {
        let size = family.designSize
        let shape = RoundedRectangle(cornerRadius: family.cornerRadius, style: .continuous)
        let fit = compact ? min(1, 130 / max(size.width, size.height * 1.2)) : 1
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
                    .scaleEffect(fit)
                    .frame(width: size.width * fit, height: size.height * fit)
            }
            .padding(compact ? 10 : 24)
        }
        .frame(height: compact ? 150 : nil)
    }
}

/// Bühne, die sich der verfügbaren Breite anpasst (für große Vorschauen, z. B. Extragroß auf dem iPhone).
struct FittedWidgetStage<Content: View>: View {
    var family: WGFamily
    @ViewBuilder var content: Content

    var body: some View {
        let size = family.designSize
        let extra: CGFloat = family.isLockScreen ? 140 : 48
        GeometryReader { g in
            let s = min(1, (g.size.width - 48) / size.width)
            WidgetStage(family: family) { content }
                .scaleEffect(s, anchor: .top)
                .frame(width: g.size.width, alignment: .center)
        }
        .frame(height: size.height * min(1, 340 / size.width) + extra)
    }
}

// MARK: - Detail

struct WidgetDetail: View {
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss
    var model: WidgetGenModel
    @State var widget: WGWidget
    @State private var name = ""
    @State private var change = ""
    @State private var confirmDelete = false

    init(model: WidgetGenModel, widget: WGWidget) {
        self.model = model
        _widget = State(initialValue: widget)
        _name = State(initialValue: widget.name)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Space.xl) {
                    FittedWidgetStage(family: widget.family) {
                        WGWidgetView(widget: widget, battery: 0.8, html: WGStore.image(widget.htmlImage), photo: WGStore.image(widget.photoFile))
                    }
                    HStack(spacing: 8) {
                        Label(widget.family.title, systemImage: widget.family.symbol)
                        if !widget.layers.isEmpty {
                            Text("· live: " + widget.layers.map(\.kind.title).joined(separator: ", "))
                        }
                    }
                    .font(.caption)
                    .foregroundStyle(Brand.ink3)

                    TextField("Name", text: $name)
                        .padding(.horizontal, Space.l)
                        .frame(height: 42)
                        .strawGlass(in: Capsule())
                        .onSubmit { Task { await model.rename(widget, to: name) } }

                    VStack(alignment: .leading, spacing: Space.s) {
                        SectionLabel(text: "Mit KI ändern")
                        HStack(spacing: 8) {
                            TextField("z. B. „dunkler Hintergrund und größere Uhr“", text: $change, axis: .vertical)
                                .lineLimit(1...3)
                                .font(.footnote)
                            Button {
                                Task {
                                    if let w = await model.create(prompt: change, family: widget.family, refine: widget, app: app) {
                                        widget = w
                                        change = ""
                                    }
                                }
                            } label: {
                                if model.busy {
                                    ProgressView().frame(width: 30, height: 30)
                                } else {
                                    Text("10 E").font(.caption2.weight(.light)).foregroundStyle(.white)
                                        .padding(.horizontal, 10).frame(height: 30)
                                        .background(Brand.ink, in: Capsule())
                                }
                            }
                            .buttonStyle(.plain)
                            .disabled(change.trimmed.isEmpty || model.busy)
                        }
                        .padding(.leading, 14).padding(.trailing, 6).padding(.vertical, 6)
                        .strawGlass(in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                        if let e = model.error { Banner(kind: .error, text: e) }
                    }

                    VStack(alignment: .leading, spacing: 6) {
                        SectionLabel(text: "Auf den Bildschirm legen")
                        Label("Home-Bildschirm gedrückt halten → Bearbeiten → Widget hinzufügen.", systemImage: "1.circle")
                        Label("StrawMind wählen → „Eigenes Widget“ in der Größe \(widget.family.title).", systemImage: "2.circle")
                        Label("Widget gedrückt halten → Widget bearbeiten → „\(widget.name)“.", systemImage: "3.circle")
                    }
                    .font(.footnote)
                    .foregroundStyle(Brand.ink2)

                    Button(role: .destructive) { confirmDelete = true } label: { Label("Widget löschen", systemImage: "trash") }
                        .font(.footnote)
                }
                .padding(Space.l)
                .readableWidth(760)
            }
            .background { StyleBackground() }
            .navigationTitle(widget.name)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Fertig") {
                        Task {
                            if name != widget.name, !name.trimmed.isEmpty { await model.rename(widget, to: name) }
                            dismiss()
                        }
                    }
                }
            }
            .confirmationDialog("Widget löschen?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Löschen", role: .destructive) { Task { await model.delete(widget); dismiss() } }
            }
        }
        .presentationDetents([.large])
    }
}

// MARK: - Karte im Chat

/// Karte, wenn die KI im Chat ein Widget gebaut hat: Vorschau, Hinweis und Weg zu WidgetGen.
struct WidgetResultCard: View {
    @Environment(AppModel.self) private var app
    var card: JSONValue
    @State private var widget: WGWidget?
    @State private var showHow = false

    var body: some View {
        CardFrame(symbol: "square.grid.3x3.square", title: card["name"].string ?? "Widget", subtitle: "Widget · \(WGFamily(rawValue: card["family"].string ?? "")?.title ?? "Klein") · in WidgetGen gespeichert") {
            if let w = widget {
                WidgetStage(family: w.family, compact: false) {
                    WGWidgetView(widget: w, battery: 0.8, html: WGStore.image(w.htmlImage), photo: WGStore.image(w.photoFile))
                }
                .scaleEffect(min(1, 300 / (w.family.designSize.width + 48)), anchor: .topLeading)
                .frame(width: min(w.family.designSize.width + 48, 300), height: (w.family.designSize.height + (w.family.isLockScreen ? 140 : 48)) * min(1, 300 / (w.family.designSize.width + 48)), alignment: .topLeading)
            } else {
                ProgressView().frame(maxWidth: .infinity, minHeight: 120)
            }
            HStack(spacing: 8) {
                Button { showHow.toggle() } label: { Label("Hinzufügen", systemImage: "plus.square.on.square") }
                    .buttonStyle(.glassProminent)
                    .tint(Brand.ink)
                Button { app.handle(url: URL(string: "strawmind://apps/widgetgen")!) } label: { Label("WidgetGen", systemImage: "square.grid.3x3.square") }
                    .buttonStyle(.glass)
            }
            .font(.footnote)
            if showHow {
                Text("Home-Bildschirm gedrückt halten → Bearbeiten → Widget hinzufügen → StrawMind → „Eigenes Widget“. Danach das Widget gedrückt halten → Widget bearbeiten → „\(card["name"].string ?? "Widget")“ wählen.")
                    .font(.caption)
                    .foregroundStyle(Brand.ink2)
            }
        }
        .task {
            guard widget == nil, let w = WGWidget.fromSpec(card["spec"].string, id: card["widget_id"].string) else { return }
            widget = await WidgetGenModel.cache(w, name: app.user?.firstName ?? "")
        }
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

    static let holidayHTML = """
    <html><head><style>
    html,body{margin:0;width:170px;height:170px;overflow:hidden;font-family:-apple-system,system-ui}
    body{background:linear-gradient(160deg,#FFEB00 0%,#FFF54A 50%,#FFFFA2 100%)}
    .s{position:absolute;left:-30px;bottom:-40px;width:150px;height:150px;border-radius:50%;background:radial-gradient(circle,#FFFDD5 0%,rgba(255,253,213,0) 70%)}
    .t{position:absolute;left:14px;top:14px;font-weight:300;font-size:13px;color:rgba(0,0,0,.65)}
    .w{position:absolute;right:12px;top:12px;width:34px;height:20px}
    </style></head><body><div class="s"></div><div class="t">Sommerferien</div>
    <svg class="w" viewBox="0 0 34 20"><path d="M2 14c5-6 9-6 15 0s10 6 15 0" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="1.5"/></svg></body></html>
    """

    static let weekHTML = """
    <html><head><style>
    html,body{margin:0;width:170px;height:170px;overflow:hidden;font-family:-apple-system,system-ui}
    body{background:linear-gradient(135deg,#FF69C5 0%,#FF16A6 60%,#E5007F 100%)}
    .r{position:absolute;right:-26px;top:-26px;width:110px;height:110px;border-radius:50%;border:1.5px solid rgba(255,255,255,.35)}
    .r2{position:absolute;right:6px;top:6px;width:46px;height:46px;border-radius:50%;background:rgba(255,253,213,.35)}
    </style></head><body><div class="r"></div><div class="r2"></div></body></html>
    """

    static let ipadHTML = """
    <html><head><style>
    html,body{margin:0;width:720px;height:338px;overflow:hidden;font-family:-apple-system,system-ui;background:#fff}
    .bg{position:absolute;inset:0;background:radial-gradient(circle at 90% 0%,#FFC3E7 0%,rgba(255,195,231,0) 40%),radial-gradient(circle at 0% 100%,#FFFFA2 0%,rgba(255,255,162,0) 45%)}
    .days{position:absolute;left:24px;right:24px;top:110px;display:flex;gap:10px}
    .d{flex:1;border-radius:16px;background:rgba(255,255,255,.75);border:1px solid rgba(0,0,0,.07);padding:12px 10px;height:170px;box-sizing:border-box}
    .d b{display:block;font-weight:300;font-size:13px;color:rgba(0,0,0,.55)}
    .d i{display:block;font-style:normal;font-weight:300;font-size:12px;margin-top:10px;padding:6px 8px;border-radius:9px;background:#FFFFA2}
    .d i.p{background:#FFC3E7}
    .today{border:1.5px solid #FF009E}
    </style></head><body><div class="bg"></div><div class="days">
    <div class="d today"><b>Mo</b><i>Latein 12</i><i class="p">Sport</i></div><div class="d"><b>Di</b><i class="p">Referat</i></div>
    <div class="d"><b>Mi</b><i>Mathe</i><i>Chor</i></div><div class="d"><b>Do</b><i class="p">Bio-Quiz</i></div><div class="d"><b>Fr</b><i>Kino</i></div>
    </div></body></html>
    """

    static func make() async -> [WGWidget] {
        var list: [WGWidget] = [
            WGWidget(id: "demo-1", name: "Guten Morgen", family: .medium, background: .html, colors: [], html: morningHTML,
                     layers: [WGLayer(kind: .time, position: .topLeading, size: 40), WGLayer(kind: .battery, position: .topTrailing, size: 12, weight: "light")]),
            WGWidget(id: "demo-6", name: "Meine Woche", family: .extraLarge, background: .html, colors: [], html: ipadHTML,
                     layers: [WGLayer(kind: .greeting, position: .topLeading, size: 30), WGLayer(kind: .date, position: .topTrailing, size: 15, weight: "light"), WGLayer(kind: .time, position: .bottomTrailing, size: 14, weight: "light")]),
            WGWidget(id: "demo-2", name: "Fokus", family: .large, background: .html, colors: [], html: focusHTML,
                     layers: [WGLayer(kind: .time, position: .topLeading, size: 44), WGLayer(kind: .date, position: .topTrailing, size: 13, weight: "light")]),
            WGWidget(id: "demo-3", name: "Sommerferien", family: .small, background: .html, colors: [], html: holidayHTML,
                     layers: [WGLayer(kind: .countdown, text: "noch", target: Calendar.current.date(byAdding: .day, value: 12, to: .now), position: .bottomLeading, size: 34)]),
            WGWidget(id: "demo-5", name: "Woche", family: .small, background: .html, colors: [], html: weekHTML,
                     layers: [WGLayer(kind: .weekday, position: .topLeading, size: 15, weight: "light", color: .white),
                              WGLayer(kind: .week, position: .bottomLeading, size: 34, color: .white)]),
            WGWidget(id: "demo-4", name: "Prüfung", family: .rectangular, background: .color, colors: [0x000000],
                     layers: [WGLayer(kind: .countdown, text: "Mathe-Prüfung", target: Calendar.current.date(byAdding: .day, value: 3, to: .now), position: .leading, size: 22, weight: "light", color: .white),
                              WGLayer(kind: .battery, position: .trailing, size: 12, weight: "light", color: .white)]),
        ]
        for i in list.indices where !list[i].html.isEmpty {
            list[i].htmlImage = await WidgetGenModel.render(list[i], name: "Alex")
        }
        return list
    }

    /// Spezifikation wie vom Server (für die Demo-Karte im Chat).
    static var holidaySpec: String {
        let w = WGWidget(id: "demo-3", name: "Sommerferien", family: .small, background: .html, colors: [], html: holidayHTML,
                         layers: [WGLayer(kind: .countdown, text: "noch", target: Calendar.current.date(byAdding: .day, value: 12, to: .now), position: .bottomLeading, size: 34)])
        let enc = JSONEncoder()
        enc.dateEncodingStrategy = .iso8601
        return (try? String(data: enc.encode(w), encoding: .utf8)) ?? "{}"
    }
}
