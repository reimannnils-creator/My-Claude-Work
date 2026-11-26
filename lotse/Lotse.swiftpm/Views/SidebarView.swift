// SidebarView.swift – Verlauf (gruppiert, Suche, Anheften), Bereiche und Profil.

import SwiftUI

struct SidebarView: View {
    var onPick: () -> Void
    /// Auf dem iPad sitzt „Neuer Chat“ schon in der Werkzeugleiste – dort nicht doppelt zeigen.
    var showsNewChat = true
    @Environment(AppStore.self) private var store
    @Environment(SessionManager.self) private var sessions
    @Environment(AppRouter.self) private var router
    @Environment(AgentCenter.self) private var agents
    @State private var query = ""
    @State private var creatingAgent = false
    @State private var renaming: Conversation?
    @State private var renameText = ""
    @State private var confirmDelete: Conversation?

    private var filtered: [Conversation] {
        let q = query.trimmingCharacters(in: .whitespaces).lowercased()
        let base = store.conversations.filter { !$0.archived && !$0.messages.isEmpty }
        guard !q.isEmpty else { return base }
        return base.filter { c in
            c.title.lowercased().contains(q) || c.messages.contains { $0.text.lowercased().contains(q) }
        }
    }

    private var groups: [(String, [Conversation])] {
        var out: [(String, [Conversation])] = []
        let pinned = filtered.filter(\.pinned)
        if !pinned.isEmpty { out.append(("Angeheftet", pinned)) }
        var order: [String] = []
        var dict: [String: [Conversation]] = [:]
        for c in filtered where !c.pinned {
            let k = Fmt.relativeDay(c.updatedAt)
            if dict[k] == nil { order.append(k) }
            dict[k, default: []].append(c)
        }
        for k in order { out.append((k, dict[k]!)) }
        return out
    }

    var body: some View {
        VStack(spacing: 0) {
            brand
            modePicker
            header
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 2, pinnedViews: []) {
                    sections
                        .padding(.bottom, 10)
                    if router.mode == .agent {
                        AgentSidebarList(query: query, onPick: onPick)
                    } else if groups.isEmpty {
                        Text(query.isEmpty ? "Noch keine Chats" : "Keine Treffer")
                            .font(Typo.callout)
                            .foregroundStyle(Theme.inkTertiary)
                            .padding(.horizontal, 20)
                            .padding(.top, 20)
                    }
                    ForEach(router.mode == .chat ? groups : [], id: \.0) { title, items in
                        SectionLabel(text: title)
                            .padding(.horizontal, 20)
                            .padding(.top, 16)
                            .padding(.bottom, 4)
                        ForEach(items) { c in
                            row(c)
                        }
                    }
                }
                .padding(.bottom, 90)
            }
            .scrollIndicators(.hidden)
            .scrollDismissesKeyboard(.immediately)
            profile
        }
        .background(Theme.canvas.ignoresSafeArea())
        .sheet(isPresented: $creatingAgent) {
            NewAgentSheet()
                .presentationSizing(.page)
        }
        .alert("Chat umbenennen", isPresented: Binding(get: { renaming != nil }, set: { if !$0 { renaming = nil } })) {
            TextField("Titel", text: $renameText)
            Button("Abbrechen", role: .cancel) { renaming = nil }
            Button("Sichern") {
                if let r = renaming { store.rename(r.id, to: renameText); if sessions.current.id == r.id { sessions.current.conversation.title = renameText } }
                renaming = nil
            }
        }
        .confirmationDialog("Chat löschen?", isPresented: Binding(get: { confirmDelete != nil }, set: { if !$0 { confirmDelete = nil } }), titleVisibility: .visible) {
            Button("Löschen", role: .destructive) {
                if let c = confirmDelete {
                    store.deleteConversation(c.id)
                    sessions.closeDeleted(c.id)
                }
                confirmDelete = nil
            }
        } message: {
            Text("Der Verlauf und seine Anhänge werden entfernt.")
        }
    }

    /// Marke oben: die Qualle und der Name.
    private var brand: some View {
        HStack(spacing: 10) {
            Jelly(size: 26, mood: sessions.current.isGenerating ? .thinking : .idle)
            Text("Lotse")
                .font(.system(.title2, design: .serif, weight: .medium))
                .foregroundStyle(Theme.ink)
            Spacer()
        }
        .padding(.horizontal, 20)
        .padding(.top, 8)
        .padding(.bottom, 2)
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Lotse")
    }

    /// Umschalter zwischen Chat und Agent-Modus.
    private var modePicker: some View {
        @Bindable var router = router
        return Picker("Bereich", selection: $router.mode) {
            ForEach(AppMode.allCases) { m in
                Label(m.label, systemImage: m.symbol).tag(m)
            }
        }
        .pickerStyle(.segmented)
        .padding(.horizontal, 14)
        .padding(.top, 8)
        .onChange(of: router.mode) { _, _ in
            query = ""
            Haptics.select(store)
        }
        .accessibilityLabel("Bereich wählen: Chat oder Agent")
    }

    private var header: some View {
        HStack(spacing: 10) {
            HStack(spacing: 8) {
                Image(systemName: "magnifyingglass").foregroundStyle(Theme.inkTertiary)
                TextField(router.mode == .agent ? "Agenten durchsuchen" : "Chats durchsuchen", text: $query)
                    .textFieldStyle(.plain)
                    .submitLabel(.search)
                if !query.isEmpty {
                    Button { query = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Theme.inkTertiary) }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Suche leeren")
                }
            }
            .padding(.horizontal, 14)
            .frame(height: 44)
            .glassEffect(.regular, in: .capsule)
            if router.mode == .agent {
                GlassIconButton(symbol: "plus", label: "Neuer Agent") {
                    creatingAgent = true
                    Haptics.tap(store)
                }
            } else if showsNewChat {
                GlassIconButton(symbol: "square.and.pencil", label: "Neuer Chat") {
                    sessions.newChat()
                    Haptics.tap(store)
                    onPick()
                }
            }
        }
        .padding(.horizontal, 14)
        .padding(.top, 10)
        .padding(.bottom, 6)
    }

    /// Bibliothek als eine kompakte Reihe – der Verlauf bleibt oben sichtbar.
    private var sections: some View {
        HStack(spacing: 8) {
            libraryTile("Bilder", "photo") { router.sheet = .images }
            libraryTile("Skills", "book.closed") { router.sheet = .skills }
            libraryTile("Ketten", "link") { router.sheet = .chains }
            libraryTile("Skripte", "scroll") { router.sheet = .scripts }
            libraryTile("Gedächtnis", "bookmark") { router.sheet = .memory }
        }
        .padding(.horizontal, 14)
        .padding(.top, 6)
    }

    private func libraryTile(_ title: String, _ symbol: String, action: @escaping () -> Void) -> some View {
        Button {
            Haptics.select(store)
            action()
            onPick()
        } label: {
            VStack(spacing: 6) {
                Image(systemName: symbol)
                    .font(.system(size: 17, weight: .regular))
                    .foregroundStyle(Theme.inkSecondary)
                    .frame(height: 22)
                Text(title)
                    .font(.caption2.weight(.medium))
                    .foregroundStyle(Theme.ink)
                    .lineLimit(1)
                    .minimumScaleFactor(0.85)
                    .padding(.horizontal, 4)
            }
            .frame(maxWidth: .infinity)
            .frame(height: 64)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusS + 2, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: Theme.radiusS + 2, style: .continuous).strokeBorder(Theme.hairline, lineWidth: 0.75))
            .contentShape(RoundedRectangle(cornerRadius: Theme.radiusS + 2, style: .continuous))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(title)
    }

    private func row(_ c: Conversation) -> some View {
        let selected = sessions.current.id == c.id
        let busy = sessionsBusy(c.id)
        return Button {
            sessions.open(c.id)
            Haptics.select(store)
            onPick()
        } label: {
            HStack(spacing: 10) {
                Text(c.title)
                    .font(Typo.body.weight(selected ? .medium : .regular))
                    .foregroundStyle(selected ? Theme.ink : Theme.ink.opacity(0.88))
                    .lineLimit(1)
                Spacer(minLength: 4)
                if busy {
                    ProgressView().controlSize(.mini)
                } else if c.pinned {
                    Image(systemName: "pin.fill").font(.caption2).foregroundStyle(Theme.inkTertiary)
                }
            }
            .padding(.horizontal, 12)
            .frame(minHeight: 42)
            .contentShape(Rectangle())
        }
        .buttonStyle(SidebarRowStyle(selected: selected))
        .accessibilityValue(c.preview)
        .padding(.horizontal, 8)
        .contextMenu {
            Button { renameText = c.title; renaming = c } label: { Label("Umbenennen", systemImage: "pencil") }
            Button { store.togglePin(c.id) } label: { Label(c.pinned ? "Lösen" : "Anheften", systemImage: c.pinned ? "pin.slash" : "pin") }
            Button { store.duplicate(c.id) } label: { Label("Duplizieren", systemImage: "plus.square.on.square") }
            Button { router.sheet = .exportChat(c.id) } label: { Label("Teilen", systemImage: "square.and.arrow.up") }
            Divider()
            Button(role: .destructive) { confirmDelete = c } label: { Label("Löschen", systemImage: "trash") }
        }
    }

    private func sessionsBusy(_ id: String) -> Bool {
        sessions.current.id == id && sessions.current.isGenerating
    }

    private var profile: some View {
        Button {
            router.sheet = .settings
            onPick()
        } label: {
            HStack(spacing: 12) {
                Text(String((store.settings.userName.isEmpty ? "L" : store.settings.userName).prefix(1)).uppercased())
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(.white)
                    .frame(width: 34, height: 34)
                    .background(Theme.accent, in: Circle())
                VStack(alignment: .leading, spacing: 1) {
                    Text(store.settings.userName.isEmpty ? "Profil" : store.settings.userName)
                        .font(Typo.callout.weight(.semibold))
                        .foregroundStyle(Theme.ink)
                    Text("Einstellungen")
                        .font(Typo.caption)
                        .foregroundStyle(Theme.inkTertiary)
                }
                Spacer()
                Image(systemName: "chevron.right")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(Theme.inkQuaternary)
            }
            .padding(.horizontal, 14)
            .frame(height: 58)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .glassEffect(.regular.interactive(), in: .rect(cornerRadius: 22))
        .padding(.horizontal, 12)
        .padding(.bottom, 8)
        .accessibilityLabel("Einstellungen")
    }
}

struct SidebarRowStyle: ButtonStyle {
    var selected: Bool
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .background(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .fill(selected ? Theme.accentSoft : (configuration.isPressed ? Theme.accentFaint : Color.clear))
            )
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
    }
}

