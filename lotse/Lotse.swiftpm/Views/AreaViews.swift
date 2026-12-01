// AreaViews.swift – Hauptbereiche der App (neu in 1.3): Inhalt je Bereich, Dateien-Übersicht und Wissen.
// Bilder, Dateien, Skripte und Wissen sind eigene Ziele in der Seitenleiste statt Blätter über dem Chat.

import SwiftUI

/// Inhalt der Detailspalte bzw. des Hauptbildschirms für den aktiven Bereich.
struct AreaDetail: View {
    var showsSidebarButton: Bool
    @Environment(AppRouter.self) private var router

    var body: some View {
        switch router.mode {
        case .chat:
            ChatScreen(showsSidebarButton: showsSidebarButton)
        case .agent:
            AgentScreen(showsSidebarButton: showsSidebarButton)
        case .images:
            GalleryView().areaToolbar(showsSidebarButton)
        case .files:
            FilesAreaView().areaToolbar(showsSidebarButton)
        case .notes:
            NotesAreaView().areaToolbar(showsSidebarButton)
        case .tools:
            ToolkitView().areaToolbar(showsSidebarButton)
        case .scripts:
            ScriptsView().areaToolbar(showsSidebarButton)
        case .knowledge:
            KnowledgeView().areaToolbar(showsSidebarButton)
        }
    }
}

private struct AreaToolbar: ViewModifier {
    var showsSidebarButton: Bool
    @Environment(AppRouter.self) private var router
    @Environment(AppStore.self) private var store

    func body(content: Content) -> some View {
        content.toolbar {
            if showsSidebarButton {
                ToolbarItem(placement: .topBarLeading) {
                    Button {
                        withAnimation(Theme.spring) { router.showSidebar.toggle() }
                        Haptics.select(store)
                    } label: { Image(systemName: "line.3.horizontal") }
                    .accessibilityLabel("Seitenleiste")
                }
            }
        }
    }
}

extension View {
    /// Seitenleisten-Knopf für Bereichs-Bildschirme auf dem iPhone.
    func areaToolbar(_ showsSidebarButton: Bool) -> some View {
        modifier(AreaToolbar(showsSidebarButton: showsSidebarButton))
    }
}

// MARK: - Dateien

/// Alle Dateien, die Lotse in Chats und Agent-Läufen erstellt hat – suchen, filtern, öffnen, teilen, löschen.
struct FilesAreaView: View {
    @Environment(AppStore.self) private var store
    @Environment(SessionManager.self) private var sessions
    @Environment(AppRouter.self) private var router
    @State private var query = ""
    @State private var kind = "alle"
    @State private var opened: GeneratedFile?
    @State private var confirmDelete: GeneratedFile?

    private static let kinds: [(id: String, label: String)] = [("alle", "Alle"), ("dok", "Dokumente"), ("daten", "Daten"), ("web", "Web & Code"), ("grafik", "Grafiken")]

    private func matchesKind(_ f: GeneratedFile) -> Bool {
        switch kind {
        case "dok": return ["txt", "md", "pdf", "rtf", "docx"].contains(f.format)
        case "daten": return ["csv", "json", "xlsx"].contains(f.format)
        case "web": return !["txt", "md", "pdf", "rtf", "docx", "csv", "json", "xlsx", "svg", "png", "jpg"].contains(f.format)
        case "grafik": return ["svg", "png", "jpg"].contains(f.format)
        default: return true
        }
    }

    private var filtered: [GeneratedFile] {
        let q = query.trimmingCharacters(in: .whitespaces).lowercased()
        return store.files
            .filter { matchesKind($0) && (q.isEmpty || $0.name.lowercased().contains(q)) }
            .sorted { $0.createdAt > $1.createdAt }
    }

    var body: some View {
        Group {
            if store.files.isEmpty {
                ContentUnavailableView {
                    VStack(spacing: 14) {
                        Jelly(size: 54, mood: .idle)
                        Text("Noch keine Dateien")
                    }
                } description: {
                    Text("Bitte Lotse im Chat um eine Datei – zum Beispiel „Erstelle eine Einkaufsliste als CSV“ oder „Schreib mir ein kleines Spiel als HTML“. Sie erscheint dann hier.")
                } actions: {
                    Button("Neuer Chat") {
                        sessions.newChat()
                        router.go(.chat)
                    }
                    .buttonStyle(.glassProminent)
                    .tint(Theme.accent)
                }
            } else {
                List {
                    Section {
                        FlowLayout(spacing: 8, lineSpacing: 8) {
                            ForEach(Self.kinds, id: \.id) { k in
                                ChoiceChip(title: k.label, symbol: nil, selected: kind == k.id) {
                                    withAnimation(Theme.quick) { kind = k.id }
                                }
                            }
                        }
                        .listRowBackground(Color.clear)
                        .listRowInsets(EdgeInsets(top: 4, leading: 16, bottom: 4, trailing: 16))
                    }
                    Section {
                        if filtered.isEmpty {
                            Text(query.isEmpty ? "Keine Dateien dieser Art." : "Keine Treffer für „\(query)“.")
                                .font(Typo.callout)
                                .foregroundStyle(Theme.inkTertiary)
                        }
                        ForEach(filtered) { f in
                            Button { opened = f } label: { row(f) }
                                .buttonStyle(.plain)
                                .swipeActions {
                                    Button(role: .destructive) { confirmDelete = f } label: { Label("Löschen", systemImage: "trash") }
                                }
                                .contextMenu {
                                    ShareLink(item: store.fileURL(f)) { Label("Teilen", systemImage: "square.and.arrow.up") }
                                    if let cid = f.conversationID, store.conversation(cid) != nil {
                                        Button {
                                            sessions.open(cid)
                                            router.go(.chat)
                                        } label: { Label("Zum Chat", systemImage: "bubble.left") }
                                    }
                                    Button(role: .destructive) { confirmDelete = f } label: { Label("Löschen", systemImage: "trash") }
                                }
                        }
                    } footer: {
                        Text("\(store.files.count) Dateien · \(Fmt.bytes(Int64(store.files.reduce(0) { $0 + $1.byteSize }))) auf diesem Gerät")
                    }
                }
                .paperList()
                .searchable(text: $query, prompt: "Dateien durchsuchen")
            }
        }
        .background(AppBackground())
        .navigationTitle("Dateien")
        .sheet(item: $opened) { f in
            NavigationStack { FileViewer(file: f) }
        }
        .confirmationDialog("Datei löschen?", isPresented: Binding(get: { confirmDelete != nil }, set: { if !$0 { confirmDelete = nil } }), titleVisibility: .visible) {
            Button("Löschen", role: .destructive) {
                if let f = confirmDelete { store.deleteFile(f.id) }
                confirmDelete = nil
            }
        } message: {
            if let f = confirmDelete { Text("„\(f.name)“ wird vom Gerät entfernt.") }
        }
    }

    private func row(_ f: GeneratedFile) -> some View {
        HStack(spacing: 12) {
            IconTile(symbol: FileFormat.symbol(f.format))
            VStack(alignment: .leading, spacing: 2) {
                Text(f.name)
                    .font(Typo.callout.weight(.medium))
                    .foregroundStyle(Theme.ink)
                    .lineLimit(1)
                Text("\(FileFormat.label(f.format)) · \(Fmt.bytes(Int64(f.byteSize))) · \(Fmt.relativeDay(f.createdAt))")
                    .font(Typo.caption)
                    .foregroundStyle(Theme.inkTertiary)
                    .lineLimit(1)
            }
            Spacer(minLength: 8)
            Image(systemName: "chevron.right")
                .font(.footnote.weight(.semibold))
                .foregroundStyle(Theme.inkQuaternary)
        }
        .padding(.vertical, 4)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityHint("Öffnet die Datei")
    }
}

// MARK: - Wissen

/// Skills, Gedächtnis und die Sammlungen (Gemerkt, Lernkarten, Vorlagen) an einem Ort.
struct KnowledgeView: View {
    @Environment(AppStore.self) private var store
    @Environment(SessionManager.self) private var sessions
    @Environment(AppRouter.self) private var router
    @State private var lib = Library14.shared
    @State private var showTemplates = false

    var body: some View {
        List {
            Section {
                NavigationLink { SkillsView() } label: {
                    entry("Skills", "book.closed",
                          "Anleitungen, die Lotse bei passenden Aufgaben selbst befolgt – z. B. für Briefe, Lernzettel oder Code-Reviews.",
                          count: store.skills.filter(\.enabled).count)
                }
                NavigationLink { MemoryView() } label: {
                    entry("Gedächtnis", "bookmark",
                          store.settings.memoryEnabled ? "Was Lotse sich über dich merkt, damit Antworten besser passen." : "Ausgeschaltet – Lotse merkt sich nichts.",
                          count: store.memories.count)
                }
            } footer: {
                Text("Skills und Gedächtnis bleiben auf diesem Gerät. An Cloud-Modelle geht nur, was für eine Antwort gebraucht wird.")
            }
            Section {
                NavigationLink { StarredView() } label: {
                    entry("Gemerkt", "star", "Antworten, die du mit einem Stern gemerkt hast.", count: lib.starred.count)
                }
                NavigationLink { DecksView() } label: {
                    entry("Lernkarten", "rectangle.on.rectangle.angled", "Aus Texten Karten erstellen und dich abfragen lassen.", count: lib.decks.count)
                }
                Button { showTemplates = true } label: {
                    entry("Vorlagen", "text.badge.star", "\(PromptLibrary.builtIn.count) fertige Prompts und deine eigenen.", count: lib.allTemplates.count)
                }
                .buttonStyle(.plain)
            } header: { Text("Sammlungen") }
        }
        .paperList()
        .navigationTitle("Wissen")
        .sheet(isPresented: $showTemplates) {
            TemplatesSheet { t in
                sessions.newChat()
                sessions.current.draft = t.filled(with: "")
                router.go(.chat)
            }
        }
    }

    private func entry(_ title: String, _ symbol: String, _ detail: String, count: Int) -> some View {
        HStack(alignment: .top, spacing: 12) {
            IconTile(symbol: symbol)
            VStack(alignment: .leading, spacing: 3) {
                HStack {
                    Text(title).font(Typo.body.weight(.medium)).foregroundStyle(Theme.ink)
                    Spacer()
                    Text("\(count)").font(Typo.footnote).foregroundStyle(Theme.inkTertiary).monospacedDigit()
                }
                Text(detail).font(Typo.footnote).foregroundStyle(Theme.inkSecondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.vertical, 6)
        .contentShape(Rectangle())
    }
}

// MARK: - Tastaturkürzel (1.4)

/// Unsichtbare Knöpfe mit Tastaturkürzeln für iPad mit Tastatur.
struct KeyboardShortcutsLayer: View {
    @Environment(AppRouter.self) private var router
    @Environment(SessionManager.self) private var sessions

    private var areas: [AppMode] { AppMode.allCases.filter { $0 != .agent } }

    var body: some View {
        ZStack {
            Button("Neuer Chat") {
                sessions.newChat()
                router.go(.chat)
            }
            .keyboardShortcut("n", modifiers: .command)
            Button("Einstellungen") { router.sheet = .settings }
                .keyboardShortcut(",", modifiers: .command)
            Button("Bild-Studio") { router.sheet = .imageStudio(nil) }
                .keyboardShortcut("b", modifiers: [.command, .shift])
            Button("Neue Notiz") {
                _ = Library14.shared.addNote(title: "", body: "")
                router.go(.notes)
            }
            .keyboardShortcut("n", modifiers: [.command, .shift])
            ForEach(Array(areas.prefix(7).enumerated()), id: \.offset) { i, m in
                Button(m.label) { router.go(m) }
                    .keyboardShortcut(KeyEquivalent(Character(String(i + 1))), modifiers: .command)
            }
        }
        .frame(width: 0, height: 0)
        .opacity(0)
        .accessibilityHidden(true)
    }
}
