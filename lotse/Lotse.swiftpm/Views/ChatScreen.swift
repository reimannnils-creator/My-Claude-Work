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
    @State private var pdf: SharedURL?

    var body: some View {
        let session = sessions.current
        ChatView(session: session)
            .id(session.id)
            .navigationBarTitleDisplayMode(.inline)
            // iPad (Seitenleiste fest sichtbar): deckende Titelleiste, gescrollter Text scheint dort sonst durch
            .toolbarBackground(Theme.canvas, for: .navigationBar)
            .toolbarBackgroundVisibility(showsSidebarButton ? .automatic : .visible, for: .navigationBar)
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
                    titleView(session)
                        .animation(Theme.spring, value: session.conversation.title)
                }
                ToolbarItemGroup(placement: .topBarTrailing) {
                    moreMenu(session)
                    Button {
                        sessions.newChat()
                        Haptics.tap(store)
                    } label: {
                        Image(systemName: "square.and.pencil")
                    }
                    .keyboardShortcut("n", modifiers: .command)
                    .accessibilityLabel("Neuer Chat")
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
            .sheet(item: $pdf) { item in
                ShareSheet(items: [item.url])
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

    /// Ruhiger Titel ohne eigenes Glas – die Modellwahl sitzt im Eingabefeld.
    @ViewBuilder
    private func titleView(_ session: ChatSession) -> some View {
        if session.conversation.isIncognito {
            Label("Privater Chat", systemImage: "eye.slash")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Theme.ink)
                .labelStyle(.titleAndIcon)
        } else if !session.isEmpty {
            Button {
                renameText = session.conversation.title
                renaming = true
            } label: {
                Text(session.conversation.title)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Theme.ink)
                    .lineLimit(1)
                    .truncationMode(.tail)
                    .frame(maxWidth: 220)
                    .contentTransition(.opacity)
            }
            .buttonStyle(.plain)
            .accessibilityHint("Tippen zum Umbenennen")
        }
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
                    Label("Skills für diesen Chat", systemImage: "book.closed")
                }
                Button { editingSystem = true } label: {
                    Label("Anweisung für diesen Chat", systemImage: "text.badge.star")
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
                        renameText = session.conversation.title
                        renaming = true
                    } label: {
                        Label("Umbenennen", systemImage: "pencil")
                    }
                    Button {
                        store.togglePin(session.id)
                        session.conversation.pinned.toggle()
                    } label: {
                        Label(session.conversation.pinned ? "Lösen" : "Anheften", systemImage: session.conversation.pinned ? "pin.slash" : "pin")
                    }
                    Button { router.sheet = .exportChat(session.id) } label: {
                        Label("Als Text teilen", systemImage: "square.and.arrow.up")
                    }
                    Button {
                        if let url = ChatPDF.make(session.conversation, store: store) {
                            pdf = SharedURL(url: url)
                        } else {
                            store.show("PDF konnte nicht erstellt werden", symbol: "exclamationmark.triangle.fill", error: true)
                        }
                    } label: {
                        Label("Als PDF teilen", systemImage: "doc.richtext")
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
            .paperList()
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

