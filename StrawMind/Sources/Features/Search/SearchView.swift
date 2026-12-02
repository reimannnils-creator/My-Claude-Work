import SwiftUI

/// Suche (aus dem Chat-Verlauf): durchsucht Chats, Notizen, Medien, Dateien, Agenten-Aufgaben, Dokumente und Präsentationen.
struct SearchView: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var query = ""
    @State private var results: [SearchHit] = []
    @State private var kind = "alle"
    @State private var searching = false
    @AppStorage("search.recent") private var recentRaw = ""

    private let kinds: [(String, String, String)] = [
        ("alle", "Alles", "square.grid.2x2"), ("chat", "Chats", "bubble.left"), ("agent", "Agent", "brain.head.profile"),
        ("note", "Notizen", "note.text"), ("media", "Medien", "photo"), ("file", "Dateien", "doc"),
        ("doc", "Dokumente", "doc.text.magnifyingglass"), ("presentation", "Folien", "rectangle.on.rectangle"),
    ]

    var body: some View {
        NavigationStack {
            ZStack {
                StyleBackground()
                List {
                    Section {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(kinds, id: \.0) { k in
                                    Button { withAnimation(.snappy) { kind = k.0 } } label: {
                                        Label(k.1, systemImage: k.2).font(.subheadline.weight(.medium))
                                            .padding(.horizontal, 12).padding(.vertical, 7)
                                            .foregroundStyle(kind == k.0 ? kit.onAccent : .primary)
                                            .background(kind == k.0 ? AnyShapeStyle(kit.gradient) : AnyShapeStyle(Brand.fill), in: Capsule())
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                        }
                        .listRowBackground(Color.clear)
                        .listRowInsets(EdgeInsets(top: 4, leading: 12, bottom: 4, trailing: 12))
                    }
                    if query.isEmpty {
                        if recent.isEmpty {
                            Section {
                                VStack(alignment: .leading, spacing: 10) {
                                    Label("Chats und Projekte", systemImage: "bubble.left.and.text.bubble.right")
                                    Label("Agenten-Aufgaben und Ergebnisse", systemImage: "brain.head.profile")
                                    Label("Notizen, Dokumente, Dateien", systemImage: "note.text")
                                    Label("Bilder, Videos, Präsentationen", systemImage: "photo.on.rectangle")
                                }
                                .font(.subheadline)
                                .foregroundStyle(kit.secondaryText)
                                .padding(.vertical, 4)
                            } header: { Text("Durchsucht alles von dir") }
                        } else {
                            Section("Letzte Suchen") {
                                ForEach(recent, id: \.self) { r in
                                    Button { query = r } label: { Label(r, systemImage: "clock.arrow.circlepath") }.foregroundStyle(.primary)
                                }
                            }
                        }
                    } else if searching {
                        Section { HStack { Spacer(); ProgressView(); Spacer() } }
                    } else if shown.isEmpty {
                        Section { Text("Keine Treffer für „\(query)“.").foregroundStyle(.secondary) }
                    } else {
                        Section("\(shown.count) Treffer") {
                            ForEach(shown) { hit in
                                Button { open(hit) } label: { row(hit) }.foregroundStyle(.primary)
                            }
                        }
                    }
                }
                .brandListBackground()
            }
            .navigationTitle("Suche")
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Alles durchsuchen")
            .task(id: query) { await search() }
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } } }
        }
    }

    private var recent: [String] { recentRaw.split(separator: "\n").map(String.init) }
    private var shown: [SearchHit] { results.filter { kind == "alle" || $0.kind == kind } }

    private func row(_ hit: SearchHit) -> some View {
        HStack(spacing: Space.m) {
            Image(systemName: symbol(hit.kind)).foregroundStyle(kit.accent).frame(width: 26)
            VStack(alignment: .leading, spacing: 2) {
                Text(highlighted(hit.title ?? "Ohne Titel")).lineLimit(1)
                if let s = hit.snippet, !s.isEmpty { Text(highlighted(s)).font(.caption).foregroundStyle(.secondary).lineLimit(2) }
            }
            Spacer()
            Text(ISO.relative(hit.date)).font(.caption2).foregroundStyle(.tertiary)
        }
    }

    private func highlighted(_ text: String) -> AttributedString {
        var a = AttributedString(text)
        if let r = a.range(of: query, options: .caseInsensitive) {
            a[r].inlinePresentationIntent = .stronglyEmphasized
            a[r].foregroundColor = kit.accent
        }
        return a
    }

    private func symbol(_ kind: String) -> String {
        kinds.first { $0.0 == kind }?.2 ?? "doc"
    }

    private func search() async {
        let q = query.trimmed
        guard q.count >= 2 else { results = []; return }
        try? await Task.sleep(for: .milliseconds(350))
        if Task.isCancelled { return }
        searching = true
        defer { searching = false }
        if app.isDemo {
            results = DemoData.chats.filter { $0.displayTitle.localizedCaseInsensitiveContains(q) }.map { SearchHit(id: $0.id, kind: "chat", title: $0.title, snippet: $0.last_preview, url: nil, date: $0.updated_date, status: nil) }
            return
        }
        results = (try? await API.shared.get("search", ["q": q], key: "results")) ?? []
        var r = recent.filter { $0 != q }
        r.insert(q, at: 0)
        recentRaw = r.prefix(8).joined(separator: "\n")
    }

    private func open(_ hit: SearchHit) {
        dismiss()
        switch hit.kind {
        case "chat": app.tab = .chat; app.openChatId = hit.id
        case "agent": app.tab = .agent; app.openAgentId = hit.id
        default: app.tab = .apps
        }
    }
}
