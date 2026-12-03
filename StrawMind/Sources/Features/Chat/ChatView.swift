import SwiftUI

/// Chat-Tab: auf dem iPad mit Seitenleiste (Verlauf), auf dem iPhone mit Verlauf als Blatt.
struct ChatRootView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.horizontalSizeClass) private var sizeClass
    @State private var selected: String?
    @State private var chatKey = UUID()

    var body: some View {
        Group {
            if sizeClass == .regular {
                NavigationSplitView {
                    HistoryList(selected: $selected, onNew: newChat)
                        .navigationTitle("Verlauf")
                } detail: {
                    NavigationStack {
                        ChatScreen(chatId: selected, onNew: newChat)
                            .id(selected ?? chatKey.uuidString)
                    }
                }
            } else {
                NavigationStack {
                    ChatScreen(chatId: selected, onNew: newChat)
                        .id(selected ?? chatKey.uuidString)
                }
            }
        }
        .onChange(of: app.openChatId) { _, id in
            if let id { selected = id; app.openChatId = nil }
        }
        .onAppear {
            if app.isDemo, app.demo == "chat" { selected = "c2" }
            if app.isDemo, app.demo == "chat2" { selected = "c1" }
            if app.isDemo, app.demo == "chatwidget" { selected = "c3" }
            if app.isDemo, app.demo == "adchat" { selected = "ad" }
        }
    }

    private func newChat() {
        selected = nil
        chatKey = UUID()
    }
}

/// Ein Chat: Nachrichten, Eingabeleiste, Werkzeugleiste.
struct ChatScreen: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @Environment(\.horizontalSizeClass) private var sizeClass
    @State private var model: ChatModel
    @State private var showHistory = false
    var onNew: () -> Void

    init(chatId: String?, onNew: @escaping () -> Void) {
        _model = State(initialValue: ChatModel(chatId: chatId, demo: ProcessInfo.processInfo.arguments.contains("-SMDemo")))
        self.onNew = onNew
    }

    var body: some View {
        ZStack {
            StyleBackground(kids: app.kidsMode, glow: true)
            if model.messages.isEmpty && !model.sending && !model.loading {
                ChatWelcome()
            } else {
                MessageList(model: model)
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            VStack(spacing: Space.s) {
                if let error = model.error {
                    Banner(kind: model.limitHit ? .warning : .error, text: error, action: model.limitHit ? (title: "Pläne", run: { app.showPaywall = true }) : nil)
                        .padding(.horizontal, Space.bar)
                }
                Composer(model: model)
            }
            .readableWidth()
        }
        .navigationTitle(model.messages.isEmpty ? "" : model.title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if sizeClass != .regular {
                ToolbarItem(placement: .topBarLeading) {
                    Button { showHistory = true } label: { Image(systemName: "line.3.horizontal") }
                        .accessibilityLabel("Verlauf")
                }
            }
            if !model.messages.isEmpty {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    Menu {
                        ShareLink(item: transcript, preview: SharePreview(model.title)) { Label("Chat teilen", systemImage: "square.and.arrow.up") }
                        Button { model.regenerate(app: app) } label: { Label("Letzte Antwort neu", systemImage: "arrow.clockwise") }
                    } label: { Image(systemName: "ellipsis") }
                    Button { onNew() } label: { Image(systemName: "square.and.pencil") }
                        .accessibilityLabel("Neuer Chat")
                }
            }
        }
        .sheet(isPresented: $showHistory) {
            NavigationStack {
                HistoryList(selected: Binding(get: { model.chatId }, set: { id in
                    showHistory = false
                    if let id { app.openChatId = id }
                }), onNew: { showHistory = false; onNew() })
                .navigationTitle("Verlauf")
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { showHistory = false } } }
            }
            .environment(\.kit, kit)
            .presentationDetents([.medium, .large])
        }
        .task { await model.load() }
        .onAppear { applyPending() }
        .onChange(of: app.pendingPrompt) { _, _ in applyPending() }
        .onChange(of: app.pendingMode) { _, _ in applyPending() }
    }

    private func applyPending() {
        if let p = app.pendingPrompt { model.input = p; app.pendingPrompt = nil }
        if let m = app.pendingMode { model.mode = m; app.pendingMode = nil }
    }

    private var transcript: String {
        model.messages.map { ($0.isUser ? "Du: " : "StrawMind: ") + ($0.text ?? "") }.joined(separator: "\n\n")
    }
}

/// Startbildschirm eines neuen Chats: nur Logo und Begrüßung.
struct ChatWelcome: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit

    private var greeting: String {
        let h = Calendar.current.component(.hour, from: Date())
        // In Demo-Bildschirmen ohne Namen (für Werbe-Screenshots).
        let name = app.isDemo ? "" : (app.user?.firstName ?? "")
        let base = h < 5 ? "Gute Nacht" : h < 11 ? "Guten Morgen" : h < 17 ? "Hallo" : h < 22 ? "Guten Abend" : "Gute Nacht"
        return name.isEmpty ? base : "\(base), \(name)"
    }

    var body: some View {
        WelcomeBlock(title: greeting, subtitle: app.kidsMode ? "Was möchtest du heute wissen?" : "Wie kann ich dir helfen?")
    }
}

/// Logo, Titel und Unterzeile – mittig, ohne weitere Elemente (Chat und Agent).
struct WelcomeBlock: View {
    @Environment(\.kit) private var kit
    var title: String
    var subtitle: String
    var badge: String? = nil

    var body: some View {
        VStack(spacing: Space.m) {
            Spacer(minLength: 0)
            VStack(spacing: 6) {
                BrandLogoMark()
                    .frame(width: 118)
                if let badge {
                    Text(badge)
                        .font(.system(size: 24, weight: .ultraLight))
                        .foregroundStyle(Brand.ink)
                }
            }
            .padding(.bottom, Space.s)
            Text(title)
                .font(.title3.weight(.ultraLight))
                .multilineTextAlignment(.center)
            Text(subtitle)
                .font(.subheadline)
                .foregroundStyle(kit.secondaryText)
                .multilineTextAlignment(.center)
            Spacer(minLength: 0)
            Spacer(minLength: 0)
        }
        .padding(.horizontal, Space.xl)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .onTapGesture { UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil) }
    }
}

/// Liste der Nachrichten mit Live-Antwort.
struct MessageList: View {
    @Environment(\.kit) private var kit
    var model: ChatModel

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: Space.l) {
                    ForEach(model.messages) { m in
                        MessageRow(message: m, model: model).id(m.id)
                    }
                    if model.sending {
                        LiveAnswer(model: model).id("live")
                    }
                    Color.clear.frame(height: 8).id("bottom")
                }
                .padding(.horizontal, Space.l)
                .padding(.top, Space.m)
                .readableWidth()
            }
            .defaultScrollAnchor(.bottom)
            .scrollDismissesKeyboard(.interactively)
            .onChange(of: model.messages.count) { _, _ in withAnimation(.smooth) { proxy.scrollTo("bottom", anchor: .bottom) } }
            .onChange(of: model.streamText.count / 80) { _, _ in proxy.scrollTo("bottom", anchor: .bottom) }
        }
    }
}

/// Verlauf: angeheftete Chats, Zeitabschnitte, Projekte.
struct HistoryList: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @Binding var selected: String?
    var onNew: () -> Void
    @State private var chats: [Chat] = []
    @State private var projects: [Project] = []
    @State private var project: String?
    @State private var query = ""
    @State private var renaming: Chat?
    @State private var newName = ""
    @State private var showSearch = false

    var body: some View {
        List(selection: $selected) {
            if !projects.isEmpty {
                Section {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: Space.s) {
                            pill("Alle", symbol: "tray.full", id: nil)
                            ForEach(projects) { p in pill(p.name, symbol: p.symbol ?? "folder", id: p.id) }
                        }
                    }
                    .listRowInsets(EdgeInsets(top: 4, leading: 12, bottom: 4, trailing: 12))
                    .listRowBackground(Color.clear)
                }
            }
            ForEach(sections, id: \.0) { title, items in
                Section(title) {
                    ForEach(items) { c in row(c).tag(c.id) }
                }
            }
        }
        .listStyle(.insetGrouped)
        .brandListBackground()
        .searchable(text: $query, prompt: "Chats durchsuchen")
        .toolbar {
            ToolbarItem(placement: .topBarLeading) {
                Button { showSearch = true } label: { Image(systemName: "magnifyingglass") }.accessibilityLabel("Alles durchsuchen")
            }
            ToolbarItem(placement: .primaryAction) {
                Button(action: onNew) { Image(systemName: "square.and.pencil") }.accessibilityLabel("Neuer Chat")
            }
        }
        .sheet(isPresented: $showSearch) { SearchView().environment(\.kit, kit) }
        .refreshable { await load() }
        .task { await load() }
        .alert("Chat umbenennen", isPresented: Binding(get: { renaming != nil }, set: { if !$0 { renaming = nil } })) {
            TextField("Titel", text: $newName)
            Button("Sichern") { if let c = renaming { Task { await update(c, ["title": newName]) } } }
            Button("Abbrechen", role: .cancel) {}
        }
    }

    private var filtered: [Chat] {
        chats.filter { c in
            (project == nil || c.project_id == project) &&
            (query.isEmpty || c.displayTitle.localizedCaseInsensitiveContains(query) || (c.last_preview ?? "").localizedCaseInsensitiveContains(query) || (c.summary ?? "").localizedCaseInsensitiveContains(query))
        }
    }

    private var sections: [(String, [Chat])] {
        let cal = Calendar.current
        let now = Date()
        var buckets: [(String, [Chat])] = [("Angeheftet", []), ("Heute", []), ("Gestern", []), ("Diese Woche", []), ("Dieser Monat", []), ("Älter", [])]
        for c in filtered.sorted(by: { $0.updated > $1.updated }) {
            let idx: Int
            if c.pinned == true { idx = 0 }
            else if cal.isDateInToday(c.updated) { idx = 1 }
            else if cal.isDateInYesterday(c.updated) { idx = 2 }
            else if now.timeIntervalSince(c.updated) < 7 * 86400 { idx = 3 }
            else if now.timeIntervalSince(c.updated) < 31 * 86400 { idx = 4 }
            else { idx = 5 }
            buckets[idx].1.append(c)
        }
        return buckets.filter { !$0.1.isEmpty }
    }

    private func row(_ c: Chat) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack(spacing: 6) {
                if c.pinned == true { Image(systemName: "pin.fill").font(.caption2).foregroundStyle(kit.accent) }
                Text(c.displayTitle).font(.body.weight(.ultraLight)).lineLimit(1)
            }
            if let p = c.summary ?? c.last_preview, !p.isEmpty {
                Text(p).font(.caption).foregroundStyle(.secondary).lineLimit(2)
            }
        }
        .padding(.vertical, 2)
        .swipeActions(edge: .trailing) {
            Button(role: .destructive) { Task { await delete(c) } } label: { Label("Löschen", systemImage: "trash") }
        }
        .swipeActions(edge: .leading) {
            Button { Task { await update(c, ["pinned": !(c.pinned ?? false)]) } } label: { Label(c.pinned == true ? "Lösen" : "Anheften", systemImage: c.pinned == true ? "pin.slash" : "pin") }
                .tint(kit.accent)
        }
        .contextMenu {
            Button { newName = c.displayTitle; renaming = c } label: { Label("Umbenennen", systemImage: "pencil") }
            Button { Task { await update(c, ["pinned": !(c.pinned ?? false)]) } } label: { Label(c.pinned == true ? "Lösen" : "Anheften", systemImage: "pin") }
            if !projects.isEmpty {
                Menu {
                    Button("Kein Projekt") { Task { await update(c, ["project_id": ""]) } }
                    ForEach(projects) { p in Button(p.name) { Task { await update(c, ["project_id": p.id]) } } }
                } label: { Label("In Projekt verschieben", systemImage: "folder") }
            }
            Button(role: .destructive) { Task { await delete(c) } } label: { Label("Löschen", systemImage: "trash") }
        }
    }

    private func pill(_ title: String, symbol: String, id: String?) -> some View {
        Button { withAnimation(.snappy) { project = id } } label: {
            Label(title, systemImage: symbol)
                .font(.subheadline.weight(.ultraLight))
                .padding(.horizontal, 12).padding(.vertical, 7)
                .foregroundStyle(project == id ? kit.onAccent : .primary)
                .background(project == id ? AnyShapeStyle(kit.gradient) : AnyShapeStyle(Brand.fill), in: Capsule())
        }
        .buttonStyle(.plain)
    }

    private func load() async {
        if app.isDemo { chats = DemoData.chats; projects = DemoData.projects; return }
        async let c: [Chat] = API.shared.get("chats/list", ["limit": 200], key: "items")
        async let p: [Project] = API.shared.get("projects/list", key: "items")
        chats = (try? await c) ?? chats
        projects = (try? await p) ?? projects
    }

    private func update(_ c: Chat, _ patch: [String: Any]) async {
        var body = patch
        body["id"] = c.id
        if let updated: Chat = try? await API.shared.get("chats/update", body, key: "chat"), let i = chats.firstIndex(where: { $0.id == c.id }) {
            chats[i].title = updated.title
            chats[i].pinned = updated.pinned
            chats[i].project_id = updated.project_id
        }
    }

    private func delete(_ c: Chat) async {
        chats.removeAll { $0.id == c.id }
        if selected == c.id { selected = nil }
        _ = try? await API.shared.call("chats/delete", ["id": c.id])
    }
}
