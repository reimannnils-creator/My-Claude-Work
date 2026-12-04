import SwiftUI

/// Verlauf für die iPad-Seitenleiste: lädt Chats und Projekte, ändert und löscht sie.
@MainActor
@Observable
final class ChatHistoryStore {
    var chats: [Chat] = []
    var projects: [Project] = []
    var loaded = false

    func load(demo: Bool) async {
        if demo { chats = DemoData.chats; projects = DemoData.projects; loaded = true; return }
        async let c: [Chat] = API.shared.get("chats/list", ["limit": 200], key: "items")
        async let p: [Project] = API.shared.get("projects/list", key: "items")
        chats = (try? await c) ?? chats
        projects = (try? await p) ?? projects
        loaded = true
    }

    func update(_ c: Chat, _ patch: [String: Any], demo: Bool) async {
        guard let i = chats.firstIndex(where: { $0.id == c.id }) else { return }
        if let v = patch["title"] as? String { chats[i].title = v }
        if let v = patch["pinned"] as? Bool { chats[i].pinned = v }
        if let v = patch["project_id"] as? String { chats[i].project_id = v }
        guard !demo else { return }
        var body = patch
        body["id"] = c.id
        _ = try? await API.shared.call("chats/update", body)
    }

    func delete(_ c: Chat, demo: Bool) async {
        chats.removeAll { $0.id == c.id }
        guard !demo else { return }
        _ = try? await API.shared.call("chats/delete", ["id": c.id])
    }

    /// Chats nach Zeit gruppiert (Angeheftet, Heute, Gestern …), gefiltert nach Projekt und Suchtext.
    func sections(project: String?, query: String) -> [(String, [Chat])] {
        let cal = Calendar.current
        let now = Date()
        var buckets: [(String, [Chat])] = [("Angeheftet", []), ("Heute", []), ("Gestern", []), ("Diese Woche", []), ("Dieser Monat", []), ("Älter", [])]
        let list = chats.filter { c in
            (project == nil || c.project_id == project) &&
            (query.isEmpty || c.displayTitle.localizedCaseInsensitiveContains(query) || (c.last_preview ?? "").localizedCaseInsensitiveContains(query) || (c.summary ?? "").localizedCaseInsensitiveContains(query))
        }
        for c in list.sorted(by: { $0.updated > $1.updated }) {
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
}

/// Feste Seitenleiste fürs iPad: ein eigener Bereich (hellgrau, mit Trennlinie) statt einer schwebenden Glasinsel.
/// Oben Logo und Knöpfe, dann die vier Bereiche, darunter Verlauf mit Suche und Projekten, unten Konto und Einheiten.
struct PadSidebar: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var store = ChatHistoryStore()
    @State private var query = ""
    @State private var project: String?
    @State private var renaming: Chat?
    @State private var newName = ""
    @State private var showSearch = false
    @FocusState private var searchFocused: Bool

    var body: some View {
        VStack(spacing: 0) {
            header
                .padding(.horizontal, 18)
                .padding(.top, 10)
                .padding(.bottom, 12)
            ScrollView {
                VStack(alignment: .leading, spacing: 4) {
                    navigation
                    historyHeader
                        .padding(.top, 22)
                    searchField
                        .padding(.top, 8)
                    if !store.projects.isEmpty { projectPills.padding(.top, 10) }
                    history
                }
                .padding(.horizontal, 12)
                .padding(.bottom, 20)
            }
            .scrollIndicators(.hidden)
            accountRow
        }
        .background { ZStack { Color.white; Color.black.opacity(0.03) }.ignoresSafeArea() }
        .task { await store.load(demo: app.isDemo) }
        .onChange(of: app.chatId) { _, _ in Task { await store.load(demo: app.isDemo) } }
        .sheet(isPresented: $showSearch) { SearchView().environment(\.kit, kit) }
        .alert("Chat umbenennen", isPresented: Binding(get: { renaming != nil }, set: { if !$0 { renaming = nil } })) {
            TextField("Titel", text: $newName)
            Button("Sichern") { if let c = renaming { Task { await store.update(c, ["title": newName], demo: app.isDemo) } } }
            Button("Abbrechen", role: .cancel) {}
        }
    }

    // MARK: Kopf

    private var header: some View {
        HStack(spacing: 10) {
            BrandLogoMark().frame(width: 56)
            Text("StrawMind")
                .font(.system(size: 25, weight: .thin))
                .tracking(-0.3)
            Spacer(minLength: 0)
            iconButton("square.and.pencil", label: "Neuer Chat") { app.newChat() }
            iconButton("sidebar.left", label: "Seitenleiste ausblenden") {
                withAnimation(.smooth(duration: 0.3)) { app.sidebarVisible = false }
            }
        }
    }

    private func iconButton(_ symbol: String, label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 20, weight: .light))
                .foregroundStyle(Brand.ink)
                .frame(width: 44, height: 44)
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .hoverEffect(.highlight)
        .accessibilityLabel(label)
    }

    // MARK: Bereiche

    private var navigation: some View {
        VStack(spacing: 2) {
            ForEach(AppTab.allCases, id: \.self) { t in
                let on = app.tab == t
                Button {
                    withAnimation(.snappy(duration: 0.22)) { app.tab = t }
                } label: {
                    HStack(spacing: 14) {
                        Image(systemName: t.symbol)
                            .font(.system(size: 21, weight: on ? .regular : .light))
                            .frame(width: 28)
                        Text(t.title)
                            .font(.system(size: 19, weight: on ? .light : .thin))
                        Spacer(minLength: 0)
                        if let n = badge(t), n > 0 {
                            Text("\(n)")
                                .font(.system(size: 13, weight: .regular))
                                .foregroundStyle(.white)
                                .padding(.horizontal, 7)
                                .frame(minWidth: 22, minHeight: 22)
                                .background(Brand.magenta, in: Capsule())
                        }
                    }
                    .foregroundStyle(Brand.ink)
                    .padding(.horizontal, 14)
                    .frame(height: 50)
                    .background {
                        if on {
                            RoundedRectangle(cornerRadius: 14, style: .continuous)
                                .fill(Color.white)
                                .shadow(color: .black.opacity(0.06), radius: 6, y: 2)
                                .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Brand.line, lineWidth: 0.5))
                        }
                    }
                    .contentShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
                .buttonStyle(.plain)
                .hoverEffect(.highlight)
                .accessibilityAddTraits(on ? [.isSelected, .isButton] : .isButton)
            }
            Button { app.showVoice = true } label: {
                HStack(spacing: 14) {
                    Image(systemName: "waveform")
                        .font(.system(size: 21, weight: .light))
                        .frame(width: 28)
                    Text("Sprachmodus")
                        .font(.system(size: 19, weight: .thin))
                    Spacer(minLength: 0)
                }
                .foregroundStyle(Brand.ink)
                .padding(.horizontal, 14)
                .frame(height: 50)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .hoverEffect(.highlight)
        }
    }

    private func badge(_ t: AppTab) -> Int? {
        switch t {
        case .agent: return app.activeAgents.filter { $0.state == .waiting }.count
        case .settings: return app.unreadNotifications
        default: return nil
        }
    }

    // MARK: Verlauf

    private var historyHeader: some View {
        HStack {
            Text("Verlauf")
                .font(.system(size: 15, weight: .light))
                .foregroundStyle(Brand.ink2)
            Spacer()
            Button { showSearch = true } label: {
                Label("Alles durchsuchen", systemImage: "magnifyingglass")
                    .labelStyle(.iconOnly)
                    .font(.system(size: 17, weight: .light))
                    .foregroundStyle(Brand.ink2)
                    .frame(width: 36, height: 36)
            }
            .buttonStyle(.plain)
            .hoverEffect(.highlight)
        }
        .padding(.horizontal, 8)
    }

    private var searchField: some View {
        HStack(spacing: 8) {
            Image(systemName: "magnifyingglass")
                .font(.system(size: 16, weight: .light))
                .foregroundStyle(Brand.ink3)
            TextField("Chats durchsuchen", text: $query)
                .font(.system(size: 17, weight: .thin))
                .focused($searchFocused)
                .submitLabel(.search)
            if !query.isEmpty {
                Button { query = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Brand.ink3) }
                    .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, 14)
        .frame(height: 44)
        .background(Color.black.opacity(0.05), in: Capsule())
    }

    private var projectPills: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                pill("Alle", symbol: "tray.full", id: nil)
                ForEach(store.projects) { p in pill(p.name, symbol: p.symbol ?? "folder", id: p.id) }
            }
            .padding(.horizontal, 2)
        }
    }

    private func pill(_ title: String, symbol: String, id: String?) -> some View {
        let on = project == id
        return Button { withAnimation(.snappy) { project = id } } label: {
            Label(title, systemImage: symbol)
                .font(.system(size: 15, weight: on ? .light : .thin))
                .padding(.horizontal, 14)
                .frame(height: 36)
                .foregroundStyle(on ? .white : Brand.ink)
                .background(on ? AnyShapeStyle(Brand.ink) : AnyShapeStyle(Color.black.opacity(0.05)), in: Capsule())
        }
        .buttonStyle(.plain)
    }

    @ViewBuilder
    private var history: some View {
        let sections = store.sections(project: project, query: query)
        if store.loaded && sections.isEmpty {
            Text(query.isEmpty ? "Noch keine Chats." : "Nichts gefunden.")
                .font(.system(size: 16, weight: .thin))
                .foregroundStyle(Brand.ink2)
                .padding(.horizontal, 10)
                .padding(.top, 16)
        }
        ForEach(sections, id: \.0) { title, items in
            Text(title)
                .font(.system(size: 14, weight: .light))
                .foregroundStyle(Brand.ink3)
                .padding(.horizontal, 10)
                .padding(.top, 16)
                .padding(.bottom, 2)
            ForEach(items) { c in row(c) }
        }
    }

    private func row(_ c: Chat) -> some View {
        let on = app.tab == .chat && app.chatId == c.id
        return Button { app.open(chat: c.id) } label: {
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 6) {
                    if c.pinned == true { Image(systemName: "pin.fill").font(.system(size: 11)).foregroundStyle(Brand.magenta) }
                    Text(c.displayTitle)
                        .font(.system(size: 17, weight: on ? .light : .thin))
                        .lineLimit(1)
                }
                if let p = c.summary ?? c.last_preview, !p.isEmpty {
                    Text(p)
                        .font(.system(size: 14, weight: .thin))
                        .foregroundStyle(Brand.ink2)
                        .lineLimit(1)
                }
            }
            .foregroundStyle(Brand.ink)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 12)
            .padding(.vertical, 9)
            .background {
                if on { RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color.black.opacity(0.06)) }
            }
            .contentShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        }
        .buttonStyle(.plain)
        .hoverEffect(.highlight)
        .contextMenu {
            Button { newName = c.displayTitle; renaming = c } label: { Label("Umbenennen", systemImage: "pencil") }
            Button { Task { await store.update(c, ["pinned": !(c.pinned ?? false)], demo: app.isDemo) } } label: {
                Label(c.pinned == true ? "Lösen" : "Anheften", systemImage: c.pinned == true ? "pin.slash" : "pin")
            }
            if !store.projects.isEmpty {
                Menu {
                    Button("Kein Projekt") { Task { await store.update(c, ["project_id": ""], demo: app.isDemo) } }
                    ForEach(store.projects) { p in Button(p.name) { Task { await store.update(c, ["project_id": p.id], demo: app.isDemo) } } }
                } label: { Label("In Projekt verschieben", systemImage: "folder") }
            }
            Button(role: .destructive) {
                Task {
                    if app.chatId == c.id { app.newChat() }
                    await store.delete(c, demo: app.isDemo)
                }
            } label: { Label("Löschen", systemImage: "trash") }
        }
    }

    // MARK: Konto

    private var accountRow: some View {
        Button { app.tab = .settings } label: {
            HStack(spacing: 12) {
                Text(app.user?.initials ?? "S")
                    .font(.system(size: 17, weight: .light))
                    .foregroundStyle(.white)
                    .frame(width: 42, height: 42)
                    .background(LinearGradient(colors: Brand.pinkColors, startPoint: .topLeading, endPoint: .bottomTrailing), in: Circle())
                VStack(alignment: .leading, spacing: 2) {
                    Text(app.isDemo ? "Alex" : (app.user?.firstName ?? "Konto"))
                        .font(.system(size: 17, weight: .light))
                        .lineLimit(1)
                    Text(unitsText)
                        .font(.system(size: 13, weight: .thin))
                        .foregroundStyle(Brand.ink2)
                        .lineLimit(1)
                }
                Spacer(minLength: 0)
                Text(app.planLabel)
                    .font(.system(size: 13, weight: .light))
                    .padding(.horizontal, 10)
                    .frame(height: 26)
                    .background(Brand.lightYellow, in: Capsule())
            }
            .foregroundStyle(Brand.ink)
            .padding(.horizontal, 18)
            .padding(.vertical, 12)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .overlay(alignment: .top) { Rectangle().fill(Brand.line).frame(height: 1) }
    }

    private var unitsText: String {
        guard let d = app.unitsDay, let limit = d.limit else { return "Einheiten" }
        let left = max(0, Int(limit - (d.used ?? 0)))
        return "Heute noch \(left) von \(Int(limit)) Einheiten"
    }
}
