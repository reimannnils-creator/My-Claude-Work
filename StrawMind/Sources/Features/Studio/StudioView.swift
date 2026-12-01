import SwiftUI

/// Studio: Präsentationen, Medien und eigene Apps an einem Ort.
struct StudioView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var pane = 0

    var body: some View {
        NavigationStack {
            ZStack {
                StyleBackground()
                ScrollView {
                    VStack(alignment: .leading, spacing: Space.l) {
                        Picker("Bereich", selection: $pane) {
                            Text("Präsentationen").tag(0)
                            Text("Medien").tag(1)
                            Text("Apps").tag(2)
                        }
                        .pickerStyle(.segmented)
                        switch pane {
                        case 0: PresentationsSection()
                        case 1: MediaSection()
                        default: AppsSection()
                        }
                    }
                    .padding(Space.l)
                    .readableWidth(1000)
                }
            }
            .navigationTitle("Studio")
            .toolbar { ToolbarItem(placement: .topBarTrailing) { AvatarButton() } }
        }
    }
}

// MARK: - Präsentationen

struct PresentationsSection: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var items: [Presentation] = []
    @State private var open: String?
    @State private var topic = ""
    @State private var creating = false
    @State private var error: String?

    var body: some View {
        VStack(alignment: .leading, spacing: Space.l) {
            VStack(alignment: .leading, spacing: Space.m) {
                Label("Neue Präsentation", systemImage: "rectangle.on.rectangle.angled").font(.headline)
                Text("Der Agent recherchiert das Thema, plant die Folien und gestaltet sie. Das dauert ein paar Minuten – du bekommst eine Mitteilung.")
                    .font(.footnote).foregroundStyle(kit.secondaryText)
                TextField("Thema, Zielgruppe, Folienanzahl …", text: $topic, axis: .vertical)
                    .lineLimit(2...5)
                    .padding(Space.m)
                    .background(Color.primary.opacity(0.04), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                if let error { Banner(kind: .error, text: error) }
                Button {
                    Task {
                        creating = true; error = nil
                        do {
                            let t: AgentTask = try await API.shared.get("agent/create", ["goal": "Erstelle eine Präsentation: \(topic.trimmed)", "kind": "presentation"], key: "task")
                            topic = ""
                            app.tab = .agent
                            app.openAgentId = t.id
                        } catch { self.error = error.localizedDescription }
                        creating = false
                    }
                } label: {
                    HStack { if creating { ProgressView() }; Text("Erstellen lassen") }
                }
                .buttonStyle(.glassProminent).tint(kit.accent)
                .disabled(topic.trimmed.count < 3 || creating || app.isDemo)
            }
            .strawCard()

            if items.isEmpty {
                EmptyStateView(symbol: "rectangle.on.rectangle", title: "Noch keine Präsentationen", text: "Sobald der Agent eine Präsentation fertig hat, erscheint sie hier.")
            } else {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 260), spacing: Space.m)], spacing: Space.m) {
                    ForEach(items) { p in
                        Button { open = p.id } label: { PresentationTile(item: p) }.buttonStyle(.plain)
                    }
                }
            }
        }
        .task { await load() }
        .sheet(item: Binding(get: { open.map { IdentifiedString(id: $0) } }, set: { open = $0?.id })) { p in
            PresentationSheet(presentationId: p.id).environment(\.kit, kit)
        }
    }

    private func load() async {
        if app.isDemo {
            items = [Presentation(id: "pr1", title: "Photosynthese", topic: "Klasse 8", status: "ready", task_id: nil, slide_count: 10, cover: SlideHTML.demoCover, slides: nil, updated_date: DemoData.ago(minutes: 90))]
            return
        }
        items = (try? await API.shared.get("presentations/list", key: "items")) ?? items
    }
}

struct PresentationTile: View {
    @Environment(\.kit) private var kit
    var item: Presentation
    var body: some View {
        VStack(alignment: .leading, spacing: Space.s) {
            SlideThumb(html: item.cover)
            Text(item.title ?? "Präsentation").font(.headline).lineLimit(1)
            Text("\(item.slide_count ?? 0) Folien · \(ISO.relative(item.updated_date))").font(.caption).foregroundStyle(.secondary)
        }
        .strawCard(padding: 10)
    }
}

/// Folie (HTML 1280×720) als skalierte Vorschau.
struct SlideThumb: View {
    var html: String?
    var body: some View {
        GeometryReader { geo in
            WebView(html: SlideHTML.page(html ?? "", width: geo.size.width), scrollEnabled: false)
                .allowsHitTesting(false)
        }
        .aspectRatio(16 / 9, contentMode: .fit)
        .background(Color.primary.opacity(0.05))
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
    }
}

enum SlideHTML {
    /// Bettet ein Folien-Fragment in eine Seite ein und skaliert es auf die Breite.
    static func page(_ fragment: String, width: CGFloat) -> String {
        let scale = max(0.05, width / 1280)
        return """
        <!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>
        html,body{margin:0;padding:0;background:transparent;overflow:hidden}
        #w{width:1280px;height:720px;transform:scale(\(scale));transform-origin:0 0}
        </style></head><body><div id="w">\(fragment)</div></body></html>
        """
    }

    static func deck(_ slides: [Slide], title: String) -> String {
        let body = slides.map { "<section style=\"width:1280px;height:720px;margin:0 auto 24px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,.15)\">\($0.html ?? "")</section>" }.joined()
        return "<!doctype html><html lang=\"de\"><head><meta charset=\"utf-8\"><title>\(title)</title></head><body style=\"background:#eee;padding:24px\">\(body)</body></html>"
    }

    static let demoCover = """
    <div class="slide" style="width:1280px;height:720px;position:relative;overflow:hidden;background:linear-gradient(135deg,#0f5132,#16a34a);font-family:-apple-system,sans-serif;color:white">
    <div style="position:absolute;left:96px;top:220px;font-size:96px;font-weight:800">Photosynthese</div>
    <div style="position:absolute;left:100px;top:350px;font-size:36px;opacity:.85">Wie Pflanzen aus Licht Energie machen</div>
    <div style="position:absolute;right:-120px;top:-120px;width:520px;height:520px;border-radius:50%;background:rgba(255,255,255,.12)"></div></div>
    """
}

/// Präsentation ansehen, Folien wischen, Folie von der KI überarbeiten lassen, teilen.
struct PresentationSheet: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    var presentationId: String
    @State private var pres: Presentation?
    @State private var index = 0
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        NavigationStack {
            VStack(spacing: Space.l) {
                if let slides = pres?.slides, !slides.isEmpty {
                    TabView(selection: $index) {
                        ForEach(slides.indices, id: \.self) { i in
                            SlideThumb(html: slides[i].html).padding(.horizontal, Space.l).tag(i)
                        }
                    }
                    .tabViewStyle(.page(indexDisplayMode: .always))
                    .frame(maxHeight: 520)
                    if let notes = slides[min(index, slides.count - 1)].notes, !notes.isEmpty {
                        Text(notes).font(.callout).foregroundStyle(.secondary).padding(.horizontal, Space.l)
                    }
                    if let error { Banner(kind: .error, text: error).padding(.horizontal) }
                    ScrollView(.horizontal, showsIndicators: false) {
                        GlassEffectContainer(spacing: 8) {
                            HStack(spacing: 8) {
                                ForEach(editModes, id: \.0) { m in
                                    Button { Task { await edit(m.0) } } label: { Label(m.1, systemImage: m.2) }
                                        .buttonStyle(.glass)
                                        .disabled(busy || app.isDemo)
                                }
                            }
                            .padding(.horizontal, Space.l)
                        }
                    }
                    if busy { ProgressView("Folie wird überarbeitet …") }
                } else {
                    ProgressView().frame(maxHeight: .infinity)
                }
                Spacer(minLength: 0)
            }
            .navigationTitle(pres?.title ?? "Präsentation")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Fertig") { dismiss() } }
                if let p = pres, let slides = p.slides, let file = FileLoader.writeTemp(SlideHTML.deck(slides, title: p.title ?? "Präsentation"), name: "\(p.title ?? "Praesentation").html") {
                    ToolbarItem(placement: .primaryAction) { ShareLink(item: file) { Image(systemName: "square.and.arrow.up") } }
                }
            }
        }
        .task { await load() }
    }

    private let editModes: [(String, String, String)] = [
        ("layout", "Neues Layout", "rectangle.3.group"), ("shorter", "Kürzer", "text.badge.minus"), ("visual", "Mehr Visuelles", "chart.bar.doc.horizontal"),
        ("formal", "Professioneller", "briefcase"), ("simple", "Einfacher", "text.badge.checkmark"), ("detail", "Mehr Details", "text.badge.plus"),
    ]

    private func load() async {
        if app.isDemo {
            pres = Presentation(id: presentationId, title: "Photosynthese", topic: nil, status: "ready", task_id: nil, slide_count: 1, cover: nil, slides: [Slide(title: "Titel", html: SlideHTML.demoCover, notes: "Begrüßung und Einstieg mit einer Frage an die Klasse.")], updated_date: nil)
            return
        }
        pres = try? await API.shared.get("presentations/get", ["id": presentationId], key: "presentation")
    }

    private func edit(_ mode: String) async {
        busy = true; error = nil
        do {
            pres = try await API.shared.get("presentations/slide", ["id": presentationId, "index": index, "mode": mode], key: "presentation")
        } catch { self.error = error.localizedDescription }
        busy = false
    }
}

// MARK: - Medien

struct MediaSection: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var items: [MediaItem] = []
    @State private var filter = "alle"
    @State private var openImage: MediaItem?

    private let filters: [(String, String)] = [("alle", "Alle"), ("image", "Bilder"), ("video", "Videos"), ("audio", "Sprache"), ("music", "Musik"), ("podcast", "Podcasts"), ("app", "Apps"), ("file", "Dateien")]

    var body: some View {
        VStack(alignment: .leading, spacing: Space.l) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(filters, id: \.0) { f in
                        Button { withAnimation(.snappy) { filter = f.0 } } label: {
                            Text(f.1).font(.subheadline.weight(.medium)).padding(.horizontal, 12).padding(.vertical, 7)
                                .foregroundStyle(filter == f.0 ? kit.onAccent : .primary)
                                .background(filter == f.0 ? AnyShapeStyle(kit.gradient) : AnyShapeStyle(Color.primary.opacity(0.06)), in: Capsule())
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            let shown = items.filter { filter == "alle" || $0.kind == filter }
            if shown.isEmpty {
                EmptyStateView(symbol: "photo.stack", title: "Noch nichts hier", text: "Bilder, Videos, Audio und Apps aus deinen Chats landen automatisch im Studio.")
            } else {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: Space.m)], spacing: Space.m) {
                    ForEach(shown) { m in MediaTile(item: m) }
                }
            }
        }
        .task {
            if app.isDemo { items = DemoData.media; return }
            items = (try? await API.shared.get("media/list", ["limit": 200], key: "items")) ?? items
        }
    }
}

struct MediaTile: View {
    @Environment(\.kit) private var kit
    var item: MediaItem
    @State private var open = false

    var body: some View {
        Button { open = true } label: {
            VStack(alignment: .leading, spacing: 6) {
                ZStack {
                    if item.kind == "image", item.url != nil {
                        RemoteImage(url: item.url)
                    } else {
                        Rectangle().fill(LinearGradient(colors: tileColors, startPoint: .topLeading, endPoint: .bottomTrailing))
                        Image(systemName: symbol).font(.system(size: 34, weight: .semibold)).foregroundStyle(.white)
                    }
                }
                .frame(height: 130)
                .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                Text(item.title ?? "Ohne Titel").font(.subheadline.weight(.medium)).lineLimit(1)
                Text(ISO.relative(item.created_date)).font(.caption2).foregroundStyle(.secondary)
            }
        }
        .buttonStyle(.plain)
        .sheet(isPresented: $open) { MediaDetail(item: item).environment(\.kit, kit) }
    }

    private var symbol: String {
        switch item.kind {
        case "video": return "film"
        case "audio": return "waveform"
        case "music": return "music.note"
        case "podcast": return "mic.fill"
        case "app": return "app.badge.fill"
        case "presentation": return "rectangle.on.rectangle"
        default: return "doc.fill"
        }
    }

    private var tileColors: [Color] {
        switch item.kind {
        case "video": return [Color(hex: 0xA855F7), Color(hex: 0x6366F1)]
        case "audio": return [Color(hex: 0x7C3AED), Color(hex: 0xA855F7)]
        case "music": return [Color(hex: 0xDB2777), Color(hex: 0xF97316)]
        case "podcast": return [Color(hex: 0xF59E0B), Color(hex: 0xEF4444)]
        case "app": return [Color(hex: 0x2563EB), Color(hex: 0x6366F1)]
        case "presentation": return [Color(hex: 0x16A34A), Color(hex: 0x0D9488)]
        default: return kit.gradientColors
        }
    }
}

struct MediaDetail: View {
    @Environment(\.dismiss) private var dismiss
    var item: MediaItem

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: Space.l) {
                    switch item.kind {
                    case "image": RemoteImage(url: item.url, contentMode: .fit).clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                    case "video": VideoCard(card: .object(["title": .string(item.title ?? ""), "url": .string(item.url ?? "")]))
                    case "audio", "podcast", "music": AudioCard(card: .object(["title": .string(item.title ?? ""), "url": .string(item.url ?? ""), "type": .string(item.kind ?? "audio")]))
                    case "app": AppCard(card: .object(["title": .string(item.title ?? ""), "url": .string(item.url ?? "")]))
                    default: SimpleCard(symbol: "doc", title: item.title ?? "Datei", text: item.kind ?? "")
                    }
                    if let p = item.prompt, !p.isEmpty {
                        SectionLabel(text: "Beschreibung")
                        Text(p).font(.callout).textSelection(.enabled)
                    }
                }
                .padding(Space.l)
            }
            .navigationTitle(item.title ?? "Medium")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Fertig") { dismiss() } }
                if let s = item.url, let u = URL(string: s) {
                    ToolbarItem(placement: .primaryAction) { ShareLink(item: u) { Image(systemName: "square.and.arrow.up") } }
                }
            }
        }
    }
}

// MARK: - Eigene Apps

struct AppsSection: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var items: [UserApp] = []
    @State private var open: UserApp?
    @State private var editing: UserApp?
    @State private var instruction = ""
    @State private var busy = false

    var body: some View {
        VStack(alignment: .leading, spacing: Space.m) {
            if items.isEmpty {
                EmptyStateView(symbol: "app.badge", title: "Noch keine Apps", text: "Wähle im Chat den Modus „App“ oder gib dem Agenten eine App-Aufgabe.")
            }
            ForEach(items) { a in
                HStack(spacing: Space.m) {
                    SymbolTile(symbol: "app.badge.fill", colors: [Color(hex: 0x2563EB), Color(hex: 0x6366F1)], size: 48)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(a.title ?? "App").font(.headline)
                        Text(a.description ?? "").font(.caption).foregroundStyle(.secondary).lineLimit(2)
                    }
                    Spacer()
                    Menu {
                        Button { open = a } label: { Label("Öffnen", systemImage: "play") }
                        Button { editing = a } label: { Label("Mit KI ändern", systemImage: "wand.and.stars") }
                        Button { Task { await togglePublish(a) } } label: { Label(a.is_published == true ? "Nicht mehr teilen" : "Öffentlich teilen", systemImage: "globe") }
                        if a.is_published == true, let s = a.public_url, let u = URL(string: s) {
                            ShareLink(item: u) { Label("Link teilen", systemImage: "square.and.arrow.up") }
                        }
                        Button(role: .destructive) { Task { await delete(a) } } label: { Label("Löschen", systemImage: "trash") }
                    } label: { Image(systemName: "ellipsis.circle").font(.title2) }
                }
                .strawCard(padding: 12)
                .onTapGesture { open = a }
            }
        }
        .task {
            if app.isDemo { items = [UserApp(id: "a1", slug: "vokabeln", title: "Vokabel-Trainer", description: "48 Karteikarten mit Quiz-Modus", html_url: nil, is_published: true, version: 3, public_url: nil)]; return }
            items = (try? await API.shared.get("apps/list", key: "items")) ?? items
        }
        .sheet(item: $open) { a in WebAppSheet(title: a.title ?? "App", url: a.html_url ?? "") }
        .alert("App ändern", isPresented: Binding(get: { editing != nil }, set: { if !$0 { editing = nil } })) {
            TextField("Was soll sich ändern?", text: $instruction)
            Button("Ändern") { if let a = editing { Task { await edit(a) } } }
            Button("Abbrechen", role: .cancel) {}
        } message: { Text("Die KI baut eine neue Version, die alte bleibt im Verlauf.") }
    }

    private func togglePublish(_ a: UserApp) async {
        if let updated: UserApp = try? await API.shared.get("apps/update", ["id": a.id, "is_published": !(a.is_published ?? false)], key: "app"),
           let i = items.firstIndex(where: { $0.id == a.id }) { items[i].is_published = updated.is_published }
    }

    private func delete(_ a: UserApp) async {
        items.removeAll { $0.id == a.id }
        _ = try? await API.shared.call("apps/delete", ["id": a.id])
    }

    private func edit(_ a: UserApp) async {
        busy = true
        if let updated: UserApp = try? await API.shared.get("apps/edit", ["id": a.id, "instruction": instruction], key: "app"),
           let i = items.firstIndex(where: { $0.id == a.id }) { items[i].html_url = updated.html_url; items[i].version = updated.version }
        instruction = ""
        busy = false
    }
}
