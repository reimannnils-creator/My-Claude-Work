// Features14Views.swift – Ansichten der neuen Funktionen in 1.4: Werkzeugkasten, Vorlagen, Notizen,
// Merkliste, Lernkarten, Modellvergleich und Nutzungsstatistik.

import SwiftUI
import UIKit
import Charts

// MARK: - Werkzeugkasten

struct ToolkitView: View {
    @State private var query = ""

    private var filtered: [MiniTool] {
        let q = query.trimmingCharacters(in: .whitespaces).lowercased()
        guard !q.isEmpty else { return Toolkit.all }
        return Toolkit.all.filter { $0.name.lowercased().contains(q) || $0.hint.lowercased().contains(q) }
    }

    var body: some View {
        List {
            Section {
                Text("\(Toolkit.all.count) kleine Werkzeuge, die sofort auf dem Gerät arbeiten – ohne Modell und ohne Internet. Im Chat kann die KI sie ebenfalls benutzen.")
                    .font(Typo.footnote)
                    .foregroundStyle(Theme.inkSecondary)
            }
            ForEach(MiniToolCategory.allCases) { cat in
                let items = filtered.filter { $0.category == cat }
                if !items.isEmpty {
                    Section {
                        ForEach(items) { tool in
                            NavigationLink { MiniToolView(tool: tool) } label: {
                                HStack(spacing: 12) {
                                    IconTile(symbol: tool.symbol)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(tool.name).font(Typo.body).foregroundStyle(Theme.ink)
                                        Text(tool.hint).font(Typo.caption).foregroundStyle(Theme.inkTertiary).lineLimit(1)
                                    }
                                }
                            }
                        }
                    } header: {
                        Label(cat.label, systemImage: cat.symbol)
                    }
                }
            }
            if filtered.isEmpty {
                Text("Kein Werkzeug gefunden.").foregroundStyle(Theme.inkTertiary)
            }
        }
        .paperList()
        .navigationTitle("Werkzeuge")
        .searchable(text: $query, prompt: "Werkzeug suchen")
    }
}

struct MiniToolView: View {
    let tool: MiniTool
    @Environment(AppStore.self) private var store
    @Environment(SessionManager.self) private var sessions
    @Environment(AppRouter.self) private var router
    @State private var input = ""
    @State private var param = ""
    @FocusState private var focused: Bool

    /// Ergebnis wird gespeichert, damit Zufallswerte beim Kopieren gleich bleiben
    @State private var output = ""

    private func recompute() { output = tool.run(input, param) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text(tool.hint).font(Typo.callout).foregroundStyle(Theme.inkSecondary)
                VStack(alignment: .leading, spacing: 6) {
                    SectionLabel(text: tool.inputLabel)
                    TextField("Eingabe", text: $input, axis: .vertical)
                        .lineLimit(3...12)
                        .focused($focused)
                        .font(Typo.body)
                        .padding(12)
                        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusS, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: Theme.radiusS, style: .continuous).strokeBorder(Theme.hairline))
                }
                if let label = tool.paramLabel {
                    VStack(alignment: .leading, spacing: 6) {
                        SectionLabel(text: label)
                        TextField(label, text: $param)
                            .font(Typo.body)
                            .padding(12)
                            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusS, style: .continuous))
                            .overlay(RoundedRectangle(cornerRadius: Theme.radiusS, style: .continuous).strokeBorder(Theme.hairline))
                    }
                }
                VStack(alignment: .leading, spacing: 6) {
                    SectionLabel(text: "Ergebnis")
                    Text(output.isEmpty ? "–" : output)
                        .font(Typo.mono)
                        .foregroundStyle(Theme.ink)
                        .textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(12)
                        .background(Theme.codeBackground, in: RoundedRectangle(cornerRadius: Theme.radiusS, style: .continuous))
                }
                HStack(spacing: 10) {
                    Button {
                        UIPasteboard.general.string = output
                        store.show("Kopiert", symbol: "doc.on.doc")
                    } label: { Label("Kopieren", systemImage: "doc.on.doc") }
                    .buttonStyle(.glass)
                    Button {
                        sessions.newChat()
                        sessions.current.draft = "Ergebnis von „\(tool.name)“:\n\n" + output
                        router.go(.chat)
                    } label: { Label("In den Chat", systemImage: "arrow.turn.down.left") }
                    .buttonStyle(.glass)
                    Button { recompute() } label: { Image(systemName: "arrow.clockwise") }
                        .buttonStyle(.glass)
                        .accessibilityLabel("Neu berechnen")
                    Spacer()
                    if tool.inputLabel != "(leer lassen)" {
                        Button("Einfügen") { input = UIPasteboard.general.string ?? input }
                            .font(Typo.footnoteMedium)
                    }
                }
            }
            .padding(20)
            .readableWidth()
        }
        .background(AppBackground())
        .navigationTitle(tool.name)
        .navigationBarTitleDisplayMode(.inline)
        .onChange(of: input) { _, _ in recompute() }
        .onChange(of: param) { _, _ in recompute() }
        .onAppear {
            if param.isEmpty { param = tool.paramDefault }
            recompute()
            if tool.inputLabel != "(leer lassen)" { focused = true }
        }
    }
}

// MARK: - Vorlagen

struct TemplatesSheet: View {
    var onPick: (PromptTemplate) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var lib = Library14.shared
    @State private var query = ""
    @State private var editing: PromptTemplate?

    private func items(_ cat: String) -> [PromptTemplate] {
        let q = query.lowercased()
        return lib.allTemplates.filter { $0.category == cat && (q.isEmpty || $0.title.lowercased().contains(q) || $0.prompt.lowercased().contains(q)) }
    }

    var body: some View {
        NavigationStack {
            List {
                ForEach(["Eigene"] + PromptLibrary.categories, id: \.self) { cat in
                    let list = items(cat)
                    if !list.isEmpty {
                        Section(cat) {
                            ForEach(list) { t in
                                Button {
                                    onPick(t)
                                    dismiss()
                                } label: {
                                    HStack(spacing: 12) {
                                        IconTile(symbol: t.symbol)
                                        VStack(alignment: .leading, spacing: 2) {
                                            Text(t.title).font(Typo.body).foregroundStyle(Theme.ink)
                                            Text(t.prompt.replacingOccurrences(of: "{{text}}", with: "…")).font(Typo.caption).foregroundStyle(Theme.inkTertiary).lineLimit(1)
                                        }
                                    }
                                }
                                .swipeActions {
                                    if !t.builtIn {
                                        Button(role: .destructive) { lib.deleteTemplate(t.id) } label: { Label("Löschen", systemImage: "trash") }
                                        Button { editing = t } label: { Label("Bearbeiten", systemImage: "pencil") }.tint(Theme.accent)
                                    }
                                }
                            }
                        }
                    }
                }
            }
            .paperList()
            .searchable(text: $query, prompt: "Vorlage suchen")
            .navigationTitle("Vorlagen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Schließen") { dismiss() } }
                ToolbarItem(placement: .primaryAction) {
                    Button { editing = PromptTemplate(category: "Eigene", title: "", prompt: "") } label: { Image(systemName: "plus") }
                        .accessibilityLabel("Eigene Vorlage")
                }
            }
            .sheet(item: $editing) { t in TemplateEditor(template: t) }
        }
    }
}

struct TemplateEditor: View {
    @State var template: PromptTemplate
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("Titel") { TextField("z. B. Wochenbericht", text: $template.title) }
                Section {
                    TextEditor(text: $template.prompt).frame(minHeight: 160)
                } header: { Text("Text") } footer: {
                    Text("{{text}} wird durch das ersetzt, was gerade im Eingabefeld steht.")
                }
            }
            .paperList()
            .navigationTitle(template.title.isEmpty ? "Neue Vorlage" : template.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Sichern") {
                        var t = template
                        t.category = "Eigene"
                        t.builtIn = false
                        Library14.shared.saveTemplate(t)
                        dismiss()
                    }
                    .disabled(template.title.trimmingCharacters(in: .whitespaces).isEmpty || template.prompt.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
        }
    }
}

// MARK: - Notizen

struct NotesAreaView: View {
    @State private var lib = Library14.shared
    @State private var query = ""
    @State private var openNote: String?

    private var filtered: [Note] {
        let q = query.lowercased()
        let base = lib.notes.sorted { a, b in
            if a.pinned != b.pinned { return a.pinned }
            return a.updatedAt > b.updatedAt
        }
        return q.isEmpty ? base : base.filter { $0.title.lowercased().contains(q) || $0.body.lowercased().contains(q) }
    }

    var body: some View {
        Group {
            if lib.notes.isEmpty {
                ContentUnavailableView {
                    VStack(spacing: 14) {
                        Jelly(size: 54, mood: .idle)
                        Text("Noch keine Notizen")
                    }
                } description: {
                    Text("Notizen bleiben auf dem Gerät. Du kannst sie jederzeit mit der KI überarbeiten oder in einen Chat geben.")
                } actions: {
                    Button("Neue Notiz") {
                        let n = lib.addNote(title: "", body: "")
                        openNote = n.id
                    }
                    .buttonStyle(.glassProminent)
                    .tint(Theme.accent)
                }
            } else {
                List {
                    ForEach(filtered) { n in
                        NavigationLink(value: n.id) {
                            VStack(alignment: .leading, spacing: 3) {
                                HStack {
                                    if n.pinned { Image(systemName: "pin.fill").font(.caption2).foregroundStyle(Theme.inkTertiary) }
                                    Text(n.title.isEmpty ? "Neue Notiz" : n.title).font(Typo.bodyMedium).foregroundStyle(Theme.ink).lineLimit(1)
                                }
                                Text(n.body.isEmpty ? "Leer" : n.body).font(Typo.footnote).foregroundStyle(Theme.inkSecondary).lineLimit(2)
                                Text(Fmt.relativeDay(n.updatedAt)).font(Typo.caption).foregroundStyle(Theme.inkTertiary)
                            }
                            .padding(.vertical, 2)
                        }
                        .swipeActions {
                            Button(role: .destructive) { lib.deleteNote(n.id) } label: { Label("Löschen", systemImage: "trash") }
                            Button {
                                var x = n
                                x.pinned.toggle()
                                lib.updateNote(x)
                            } label: { Label(n.pinned ? "Lösen" : "Anheften", systemImage: "pin") }.tint(Theme.accent)
                        }
                    }
                }
                .paperList()
                .searchable(text: $query, prompt: "Notizen durchsuchen")
            }
        }
        .background(AppBackground())
        .navigationTitle("Notizen")
        .navigationDestination(for: String.self) { id in NoteEditorView(noteID: id) }
        .navigationDestination(item: $openNote) { id in NoteEditorView(noteID: id) }
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button {
                    let n = lib.addNote(title: "", body: "")
                    openNote = n.id
                } label: { Image(systemName: "square.and.pencil") }
                .accessibilityLabel("Neue Notiz")
            }
        }
    }
}

struct NoteEditorView: View {
    let noteID: String
    @Environment(SessionManager.self) private var sessions
    @Environment(AppRouter.self) private var router
    @State private var lib = Library14.shared
    @State private var title = ""
    @State private var body_ = ""
    @State private var preview = false
    @State private var loaded = false

    var body: some View {
        VStack(spacing: 0) {
            TextField("Titel", text: $title)
                .font(Typo.display)
                .padding(.horizontal, 20)
                .padding(.top, 12)
            if preview {
                ScrollView { MarkdownView(text: body_).padding(20) }
            } else {
                TextEditor(text: $body_)
                    .font(Typo.body)
                    .scrollContentBackground(.hidden)
                    .padding(.horizontal, 15)
            }
        }
        .background(AppBackground())
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .primaryAction) {
                Button { preview.toggle() } label: { Image(systemName: preview ? "pencil" : "eye") }
                    .accessibilityLabel(preview ? "Bearbeiten" : "Vorschau")
                Menu {
                    Button { send("Überarbeite diese Notiz: klarer, gut gegliedert, Inhalt unverändert.") } label: { Label("Mit KI überarbeiten", systemImage: "wand.and.rays") }
                    Button { send("Fasse diese Notiz kurz zusammen.") } label: { Label("Zusammenfassen", systemImage: "text.alignleft") }
                    Button { send("Mache aus dieser Notiz eine Aufgabenliste.") } label: { Label("Aufgaben daraus", systemImage: "checklist") }
                    Button { send("") } label: { Label("In einen Chat", systemImage: "bubble.left") }
                    ShareLink(item: "# \(title)\n\n\(body_)") { Label("Teilen", systemImage: "square.and.arrow.up") }
                } label: { Image(systemName: "ellipsis.circle") }
            }
        }
        .onAppear {
            guard !loaded, let n = lib.notes.first(where: { $0.id == noteID }) else { return }
            title = n.title
            body_ = n.body
            loaded = true
        }
        .onDisappear { persist() }
    }

    private func persist() {
        guard loaded, var n = lib.notes.first(where: { $0.id == noteID }) else { return }
        guard n.title != title || n.body != body_ else { return }
        n.title = title
        n.body = body_
        lib.updateNote(n)
    }

    private func send(_ instruction: String) {
        persist()
        sessions.newChat()
        sessions.current.draft = (instruction.isEmpty ? "" : instruction + "\n\n") + "# \(title)\n\n\(body_)"
        router.go(.chat)
    }
}

// MARK: - Merkliste

struct StarredView: View {
    @Environment(SessionManager.self) private var sessions
    @Environment(AppRouter.self) private var router
    @Environment(AppStore.self) private var store
    @State private var lib = Library14.shared

    var body: some View {
        List {
            if lib.starred.isEmpty {
                Text("Noch nichts gemerkt. Tippe unter einer Antwort auf „Mehr“ → „Merken (Stern)“.")
                    .font(Typo.callout).foregroundStyle(Theme.inkTertiary)
            }
            ForEach(lib.starred) { s in
                VStack(alignment: .leading, spacing: 6) {
                    Text(s.chatTitle).font(Typo.caption).foregroundStyle(Theme.inkTertiary)
                    Text(s.text).font(Typo.callout).foregroundStyle(Theme.ink).lineLimit(6)
                }
                .padding(.vertical, 4)
                .contextMenu {
                    Button {
                        UIPasteboard.general.string = s.text
                        store.show("Kopiert", symbol: "doc.on.doc")
                    } label: { Label("Kopieren", systemImage: "doc.on.doc") }
                    if let cid = s.conversationID, store.conversation(cid) != nil {
                        Button {
                            sessions.open(cid)
                            router.go(.chat)
                        } label: { Label("Zum Chat", systemImage: "bubble.left") }
                    }
                    Button { _ = lib.addNote(title: s.chatTitle, body: s.text); store.show("Als Notiz gesichert", symbol: "note.text") } label: {
                        Label("Als Notiz", systemImage: "note.text")
                    }
                    Button(role: .destructive) { lib.removeStar(s.id) } label: { Label("Entfernen", systemImage: "star.slash") }
                }
                .swipeActions { Button(role: .destructive) { lib.removeStar(s.id) } label: { Label("Entfernen", systemImage: "star.slash") } }
            }
        }
        .paperList()
        .navigationTitle("Gemerkt")
    }
}

// MARK: - Lernkarten

struct DecksView: View {
    @Environment(AppStore.self) private var store
    @Environment(SessionManager.self) private var sessions
    @State private var lib = Library14.shared
    @State private var creating = false
    @State private var sourceText = ""
    @State private var working = false
    @State private var error: String?

    var body: some View {
        List {
            Section {
                ForEach(lib.decks) { d in
                    NavigationLink { DeckStudyView(deckID: d.id) } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(d.title).font(Typo.bodyMedium).foregroundStyle(Theme.ink)
                            let known = d.cards.filter { $0.level >= 2 }.count
                            Text("\(d.cards.count) Karten · \(known) sicher gewusst").font(Typo.caption).foregroundStyle(Theme.inkTertiary)
                        }
                    }
                    .swipeActions { Button(role: .destructive) { lib.deleteDeck(d.id) } label: { Label("Löschen", systemImage: "trash") } }
                }
                if lib.decks.isEmpty {
                    Text("Noch keine Lernkarten. Füge unten einen Text ein – die KI macht daraus Karten.").font(Typo.callout).foregroundStyle(Theme.inkTertiary)
                }
            }
            Section {
                TextField("Text, aus dem Karten entstehen sollen (z. B. eine Antwort oder Mitschrift)", text: $sourceText, axis: .vertical)
                    .lineLimit(3...10)
                Button {
                    Task { await make() }
                } label: {
                    HStack {
                        if working { ProgressView() }
                        Text(working ? "Erstellt Karten …" : "Lernkarten erstellen")
                    }
                }
                .disabled(working || sourceText.trimmingCharacters(in: .whitespacesAndNewlines).count < 40)
                if let error { Text(error).font(Typo.footnote).foregroundStyle(Theme.danger) }
            } header: { Text("Neuer Stapel") } footer: {
                Text("Nutzt das schnelle Modell. Karten, die du gut weißt, kommen seltener dran.")
            }
        }
        .paperList()
        .navigationTitle("Lernkarten")
    }

    private func make() async {
        error = nil
        guard let m = Backends.resolve(hint: .fast, current: sessions.current.model, store: store) else {
            error = "Kein Modell eingerichtet."
            return
        }
        working = true
        defer { working = false }
        do {
            let raw = try await Backends.complete(model: m, system: Library14.cardPrompt, user: String(sourceText.prefix(12_000)), store: store, maxTokens: 3000, temperature: 0.3)
            let cards = Library14.parseCards(raw)
            guard !cards.isEmpty else { error = "Das Modell hat keine Karten geliefert. Versuche es noch einmal oder mit einem anderen Modell."; return }
            lib.addDeck(FlashDeck(title: ChatSession.heuristicTitle(sourceText), cards: cards))
            sourceText = ""
            store.show("\(cards.count) Lernkarten erstellt", symbol: "rectangle.on.rectangle.angled")
        } catch {
            self.error = error.localizedDescription
        }
    }
}

struct DeckStudyView: View {
    let deckID: String
    @State private var lib = Library14.shared
    @State private var index = 0
    @State private var flipped = false
    @State private var order: [String] = []

    private var deck: FlashDeck? { lib.decks.first { $0.id == deckID } }

    var body: some View {
        VStack(spacing: 20) {
            if let d = deck, !order.isEmpty, index < order.count, let card = d.cards.first(where: { $0.id == order[index] }) {
                Text("Karte \(index + 1) von \(order.count)").font(Typo.footnote).foregroundStyle(Theme.inkTertiary)
                Button {
                    withAnimation(Theme.spring) { flipped.toggle() }
                } label: {
                    VStack(spacing: 12) {
                        Text(flipped ? "Antwort" : "Frage").font(Typo.captionStrong).foregroundStyle(Theme.accent)
                        Text(flipped ? card.back : card.front)
                            .font(.system(.title3, design: .serif))
                            .foregroundStyle(Theme.ink)
                            .multilineTextAlignment(.center)
                    }
                    .padding(24)
                    .frame(maxWidth: .infinity, minHeight: 240)
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusXL, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: Theme.radiusXL, style: .continuous).strokeBorder(Theme.hairline))
                }
                .buttonStyle(.plain)
                if flipped {
                    HStack(spacing: 12) {
                        Button { grade(card, known: false) } label: { Label("Nicht gewusst", systemImage: "xmark").frame(maxWidth: .infinity) }
                            .buttonStyle(.glass)
                        Button { grade(card, known: true) } label: { Label("Gewusst", systemImage: "checkmark").frame(maxWidth: .infinity) }
                            .buttonStyle(.glassProminent).tint(Theme.accent)
                    }
                } else {
                    Text("Tippe auf die Karte, um die Antwort zu sehen.").font(Typo.footnote).foregroundStyle(Theme.inkTertiary)
                }
            } else {
                Jelly(size: 60, mood: .happy)
                Text("Runde geschafft!").font(Typo.display).foregroundStyle(Theme.ink)
                Button("Noch einmal") { start() }.buttonStyle(.glassProminent).tint(Theme.accent)
            }
            Spacer()
        }
        .padding(20)
        .readableWidth()
        .background(AppBackground())
        .navigationTitle(deck?.title ?? "Lernkarten")
        .navigationBarTitleDisplayMode(.inline)
        .onAppear { if order.isEmpty { start() } }
    }

    private func start() {
        guard let d = deck else { return }
        // schwächere Karten zuerst, dann gemischt
        order = d.cards.sorted { $0.level < $1.level }.map(\.id)
        let weak = Array(order.prefix(max(1, order.count / 2))).shuffled()
        order = weak + order.dropFirst(weak.count).shuffled()
        index = 0
        flipped = false
    }

    private func grade(_ card: FlashCard, known: Bool) {
        guard var d = deck, let i = d.cards.firstIndex(where: { $0.id == card.id }) else { return }
        d.cards[i].level = known ? min(5, d.cards[i].level + 1) : max(0, d.cards[i].level - 1)
        lib.updateDeck(d)
        withAnimation(Theme.spring) {
            flipped = false
            index += 1
        }
    }
}

// MARK: - Modelle vergleichen

struct CompareModelsView: View {
    var initialPrompt: String
    @Environment(AppStore.self) private var store
    @Environment(SessionManager.self) private var sessions
    @Environment(\.dismiss) private var dismiss
    @State private var prompt = ""
    @State private var left: ModelRef?
    @State private var right: ModelRef?
    @State private var leftText = ""
    @State private var rightText = ""
    @State private var leftTime: Double?
    @State private var rightTime: Double?
    @State private var running = false
    @State private var picking: Int?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    TextField("Frage oder Aufgabe für beide Modelle", text: $prompt, axis: .vertical)
                        .lineLimit(2...8)
                        .padding(12)
                        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusS, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: Theme.radiusS, style: .continuous).strokeBorder(Theme.hairline))
                    HStack(spacing: 10) {
                        modelButton(left, slot: 0)
                        Text("gegen").font(Typo.footnote).foregroundStyle(Theme.inkTertiary)
                        modelButton(right, slot: 1)
                    }
                    Button {
                        Task { await run() }
                    } label: {
                        HStack { if running { ProgressView().tint(.white) }; Text(running ? "Beide antworten …" : "Vergleichen").fontWeight(.semibold) }
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.glassProminent)
                    .tint(Theme.accent)
                    .disabled(running || left == nil || right == nil || prompt.trimmingCharacters(in: .whitespaces).isEmpty)
                    ViewThatFits(in: .horizontal) {
                        HStack(alignment: .top, spacing: 12) { column(left, leftText, leftTime); column(right, rightText, rightTime) }
                        VStack(alignment: .leading, spacing: 12) { column(left, leftText, leftTime); column(right, rightText, rightTime) }
                    }
                }
                .padding(20)
            }
            .background(AppBackground())
            .navigationTitle("Modelle vergleichen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Schließen") { dismiss() } } }
            .sheet(item: Binding(get: { picking.map { PickSlot(id: $0) } }, set: { picking = $0?.id })) { slot in
                ModelPickerSheet(selected: slot.id == 0 ? left : right) { ref in
                    if slot.id == 0 { left = ref } else { right = ref }
                }
                .presentationDetents([.medium, .large])
            }
            .onAppear {
                if prompt.isEmpty { prompt = initialPrompt }
                if left == nil { left = sessions.current.model }
                if right == nil {
                    right = Backends.resolve(hint: .smart, current: nil, store: store).flatMap { $0 == left ? Backends.resolve(hint: .fast, current: nil, store: store) : $0 }
                }
            }
        }
    }

    private struct PickSlot: Identifiable { let id: Int }

    private func modelButton(_ m: ModelRef?, slot: Int) -> some View {
        Button { picking = slot } label: {
            Text(m.map { store.displayName($0) } ?? "Modell wählen")
                .font(Typo.footnoteMedium)
                .lineLimit(1)
                .padding(.horizontal, 12)
                .frame(maxWidth: .infinity, minHeight: 34)
                .background(Theme.accentSoft, in: Capsule())
                .foregroundStyle(Theme.accent)
        }
        .buttonStyle(.plain)
    }

    private func column(_ m: ModelRef?, _ text: String, _ time: Double?) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(m.map { store.displayName($0) } ?? "–").font(Typo.subhead.weight(.semibold)).foregroundStyle(Theme.ink)
                Spacer()
                if let time { Text(String(format: "%.1f s", time)).font(Typo.caption).foregroundStyle(Theme.inkTertiary).monospacedDigit() }
            }
            if text.isEmpty {
                Text(running ? "…" : "Noch keine Antwort").font(Typo.footnote).foregroundStyle(Theme.inkTertiary)
            } else {
                MarkdownView(text: text)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous).strokeBorder(Theme.hairline))
    }

    private func run() async {
        guard let l = left, let r = right else { return }
        running = true
        leftText = ""; rightText = ""; leftTime = nil; rightTime = nil
        let p = prompt
        let system = "Antworte hilfreich, genau und in der Sprache der Frage."
        // lokale Modelle nacheinander (Speicher), Cloud-Modelle gleichzeitig
        if l.isLocal || r.isLocal {
            await answer(l, p, system, isLeft: true)
            await answer(r, p, system, isLeft: false)
        } else {
            async let a: Void = answer(l, p, system, isLeft: true)
            async let b: Void = answer(r, p, system, isLeft: false)
            _ = await (a, b)
        }
        running = false
    }

    private func answer(_ m: ModelRef, _ p: String, _ system: String, isLeft: Bool) async {
        let start = Date()
        let text: String
        do { text = try await Backends.complete(model: m, system: system, user: p, store: store, maxTokens: 2048) }
        catch { text = "Fehler: \(error.localizedDescription)" }
        let t = Date().timeIntervalSince(start)
        if isLeft { leftText = AgentCenter.stripThink(text); leftTime = t } else { rightText = AgentCenter.stripThink(text); rightTime = t }
    }
}

// MARK: - Nutzungsstatistik

struct UsageStatsView: View {
    @Environment(AppStore.self) private var store
    @Environment(AgentCenter.self) private var agents
    @State private var lib = Library14.shared

    private struct DayCount: Identifiable { let id = UUID(); let day: Date; let count: Int }

    private var days: [DayCount] {
        let cal = Calendar.current
        let today = cal.startOfDay(for: Date())
        var counts: [Date: Int] = [:]
        for c in store.conversations {
            for m in c.messages where m.role == .user {
                let d = cal.startOfDay(for: m.createdAt)
                if let diff = cal.dateComponents([.day], from: d, to: today).day, diff < 14 { counts[d, default: 0] += 1 }
            }
        }
        return (0..<14).reversed().compactMap { off in
            guard let d = cal.date(byAdding: .day, value: -off, to: today) else { return nil }
            return DayCount(day: d, count: counts[d] ?? 0)
        }
    }

    private var topModels: [(String, Int)] {
        var counts: [String: Int] = [:]
        for c in store.conversations {
            for m in c.messages where m.role == .assistant {
                if let l = m.modelLabel, !l.isEmpty { counts[l, default: 0] += 1 }
            }
        }
        return counts.sorted { $0.value > $1.value }.prefix(5).map { ($0.key, $0.value) }
    }

    var body: some View {
        let messages = store.conversations.reduce(0) { $0 + $1.messages.count }
        let words = store.conversations.reduce(0) { sum, c in sum + c.messages.reduce(0) { $0 + TK.words($1.text).count } }
        List {
            Section("Letzte 14 Tage") {
                Chart(days) { d in
                    BarMark(x: .value("Tag", d.day, unit: .day), y: .value("Nachrichten", d.count))
                        .foregroundStyle(Theme.accent)
                }
                .chartXAxis { AxisMarks(values: .stride(by: .day, count: 3)) { _ in AxisValueLabel(format: .dateTime.day().month(.abbreviated)) } }
                .frame(height: 160)
                .padding(.vertical, 6)
            }
            Section("Insgesamt") {
                LabeledContent("Chats", value: "\(store.conversations.count)")
                LabeledContent("Nachrichten", value: "\(messages)")
                LabeledContent("Wörter", value: TK.fmt(Double(words), digits: 0))
                LabeledContent("Bilder", value: "\(store.images.count)")
                LabeledContent("Dateien", value: "\(store.files.count)")
                LabeledContent("Agenten", value: "\(agents.projects.count)")
                LabeledContent("Agent-Runden", value: "\(agents.projects.reduce(0) { $0 + $1.roundCount })")
                LabeledContent("Notizen", value: "\(lib.notes.count)")
                LabeledContent("Gemerkte Antworten", value: "\(lib.starred.count)")
                LabeledContent("Lernkarten", value: "\(lib.decks.reduce(0) { $0 + $1.cards.count })")
            }
            if !topModels.isEmpty {
                Section("Meistgenutzte Modelle") {
                    ForEach(topModels, id: \.0) { m in LabeledContent(m.0, value: "\(m.1) Antworten") }
                }
            }
        }
        .paperList()
        .navigationTitle("Statistik")
    }
}
