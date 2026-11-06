// ChatScreen.swift – Chat mit Werkzeugleiste (Seitenleiste, Titel + Modell, Neuer Chat, Menü).

import SwiftUI

struct ChatScreen: View {
    var showsSidebarButton: Bool
    @Environment(AppStore.self) private var store
    @Environment(SessionManager.self) private var sessions
    @Environment(AppRouter.self) private var router
    @State private var renaming = false
    @State private var renameText = ""
    @State private var editingSystem = false
    @State private var confirmDelete = false

    var body: some View {
        let session = sessions.current
        ChatView(session: session)
            .id(session.id)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if showsSidebarButton {
                    ToolbarItem(placement: .topBarLeading) {
                        Button {
                            withAnimation(Theme.spring) { router.showSidebar.toggle() }
                            Haptics.select(store)
                        } label: {
                            Image(systemName: "line.3.horizontal")
                        }
                        .accessibilityLabel("Seitenleiste")
                    }
                }
                ToolbarItem(placement: .principal) {
                    titleMenu(session)
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        sessions.newChat()
                        Haptics.tap(store)
                    } label: {
                        Image(systemName: "square.and.pencil")
                    }
                    .keyboardShortcut("n", modifiers: .command)
                    .accessibilityLabel("Neuer Chat")
                }
                ToolbarSpacer(.fixed, placement: .topBarTrailing)
                ToolbarItem(placement: .topBarTrailing) {
                    moreMenu(session)
                }
            }
            .alert("Chat umbenennen", isPresented: $renaming) {
                TextField("Titel", text: $renameText)
                Button("Abbrechen", role: .cancel) {}
                Button("Sichern") {
                    session.conversation.title = renameText
                    session.conversation.titleGenerated = true
                    session.persist()
                }
            }
            .sheet(isPresented: $editingSystem) {
                SystemOverrideSheet(session: session)
                    .presentationDetents([.medium, .large])
            }
            .confirmationDialog("Diesen Chat löschen?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Löschen", role: .destructive) {
                    let id = session.id
                    store.deleteConversation(id)
                    sessions.closeDeleted(id)
                }
            }
    }

    private func titleMenu(_ session: ChatSession) -> some View {
        Menu {
            let favorites = ModelMenuItems.quick(store: store)
            Section("Modell") {
                ForEach(favorites, id: \.self) { ref in
                    Button {
                        session.setModel(ref)
                        Haptics.select(store)
                    } label: {
                        if ref == session.model {
                            Label(store.displayName(ref), systemImage: "checkmark")
                        } else {
                            Label(store.displayName(ref), systemImage: store.symbol(for: ref))
                        }
                    }
                }
            }
            Button {
                router.sheet = .modelPicker
            } label: {
                Label("Alle Modelle …", systemImage: "square.grid.2x2")
            }
            if session.isEmpty == false {
                Divider()
                Button {
                    renameText = session.conversation.title
                    renaming = true
                } label: {
                    Label("Umbenennen", systemImage: "pencil")
                }
            }
        } label: {
            VStack(spacing: 1) {
                Text(session.conversation.isIncognito ? "Privater Chat" : (session.isEmpty ? store.settings.assistantName : session.conversation.title))
                    .font(.headline)
                    .foregroundStyle(Theme.ink)
                    .lineLimit(1)
                    .truncationMode(.tail)
                    .frame(maxWidth: 190)
                HStack(spacing: 4) {
                    if session.conversation.isIncognito {
                        Image(systemName: "eye.slash").font(.system(size: 10, weight: .semibold))
                    }
                    Image(systemName: store.symbol(for: session.model))
                        .font(.system(size: 10, weight: .semibold))
                    Text(store.displayName(session.model))
                        .font(.caption)
                        .lineLimit(1)
                        .frame(maxWidth: 150)
                    Image(systemName: "chevron.down")
                        .font(.system(size: 8, weight: .bold))
                }
                .foregroundStyle(Theme.inkSecondary)
            }
            .fixedSize(horizontal: true, vertical: false)
            .padding(.horizontal, 16)
            .padding(.vertical, 5)
            .contentShape(Capsule())
            .glassEffect(.regular.interactive(), in: .capsule)
        }
        .accessibilityLabel("Modell: \(store.displayName(session.model))")
    }

    private func moreMenu(_ session: ChatSession) -> some View {
        Menu {
            Section {
                Menu {
                    ForEach(store.skills.filter(\.enabled)) { sk in
                        Button {
                            if let i = session.conversation.activeSkillIDs.firstIndex(of: sk.id) {
                                session.conversation.activeSkillIDs.remove(at: i)
                            } else {
                                session.conversation.activeSkillIDs.append(sk.id)
                            }
                            if !session.isEmpty { session.persist() }
                        } label: {
                            if session.conversation.activeSkillIDs.contains(sk.id) {
                                Label(sk.name, systemImage: "checkmark")
                            } else {
                                Label(sk.name, systemImage: sk.icon)
                            }
                        }
                    }
                } label: {
                    Label("Skills für diesen Chat", systemImage: "wand.and.stars")
                }
                Button { editingSystem = true } label: {
                    Label("Anweisung für diesen Chat", systemImage: "text.badge.star")
                }
                Menu {
                    ForEach(ReasoningLevel.allCases, id: \.self) { lvl in
                        Button {
                            session.reasoning = lvl
                        } label: {
                            if session.reasoning == lvl { Label(lvl.label, systemImage: "checkmark") } else { Text(lvl.label) }
                        }
                    }
                } label: {
                    Label("Denken: \(session.reasoning.label)", systemImage: "brain.head.profile")
                }
            }
            Section {
                Button {
                    sessions.newChat(incognito: true)
                    store.show("Privater Chat – wird nicht gespeichert", symbol: "eye.slash")
                } label: {
                    Label("Privater Chat", systemImage: "eye.slash")
                }
            }
            if !session.isEmpty && !session.conversation.isIncognito {
                Section {
                    Button {
                        store.togglePin(session.id)
                        session.conversation.pinned.toggle()
                    } label: {
                        Label(session.conversation.pinned ? "Lösen" : "Anheften", systemImage: session.conversation.pinned ? "pin.slash" : "pin")
                    }
                    Button { router.sheet = .exportChat(session.id) } label: {
                        Label("Als Text teilen", systemImage: "square.and.arrow.up")
                    }
                    Button(role: .destructive) { confirmDelete = true } label: {
                        Label("Chat löschen", systemImage: "trash")
                    }
                }
            }
        } label: {
            Image(systemName: "ellipsis")
        }
        .accessibilityLabel("Weitere Optionen")
    }
}

enum ModelMenuItems {
    /// Schnellauswahl: Standard, Apple, lokale Modelle, Favoriten der Anbieter.
    @MainActor
    static func quick(store: AppStore) -> [ModelRef] {
        var out: [ModelRef] = []
        func add(_ r: ModelRef?) { if let r, !out.contains(r), store.isUsable(r) { out.append(r) } }
        add(store.settings.defaultModel)
        if AppleIntelligence.isAvailable { add(.apple) }
        for l in store.localModels.prefix(4) { add(ModelRef(providerID: ModelRef.localProvider, modelID: l.id)) }
        for p in store.providers where p.enabled {
            for m in p.favoriteModels.prefix(4) { add(ModelRef(providerID: p.id, modelID: m)) }
            if p.favoriteModels.isEmpty, let m = p.models.first { add(ModelRef(providerID: p.id, modelID: m)) }
        }
        return Array(out.prefix(10))
    }
}

struct SystemOverrideSheet: View {
    var session: ChatSession
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextEditor(text: $text)
                        .frame(minHeight: 180)
                } footer: {
                    Text("Gilt nur für diesen Chat, zusätzlich zu deinen allgemeinen Anweisungen. Beispiel: „Antworte nur auf Englisch und korrigiere meine Fehler.“")
                }
            }
            .navigationTitle("Anweisung")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Sichern") {
                        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
                        session.conversation.systemOverride = t.isEmpty ? nil : t
                        if !session.isEmpty { session.persist() }
                        dismiss()
                    }
                }
            }
            .onAppear { text = session.conversation.systemOverride ?? "" }
        }
    }
}
