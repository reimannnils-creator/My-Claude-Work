// LibraryViews.swift – Erinnerung, Skills, Ketten (verwalten, bearbeiten, ausführen).

import SwiftUI

// MARK: - Erinnerung

struct MemoryView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var newText = ""
    @State private var editing: MemoryItem?
    @State private var query = ""

    private var items: [MemoryItem] {
        query.isEmpty ? store.memories : store.memories.filter { $0.text.localizedCaseInsensitiveContains(query) }
    }

    var body: some View {
        @Bindable var store = store
        List {
            Section {
                Toggle("Erinnerung nutzen", isOn: $store.settings.memoryEnabled)
                Toggle("Automatisch merken", isOn: $store.settings.autoMemory)
                    .disabled(!store.settings.memoryEnabled)
            } footer: {
                Text("Die KI kennt diese Fakten in jedem Chat. „Automatisch merken“ lässt nach Antworten ein schnelles Cloud-Modell neue Fakten erkennen – sonst nur, wenn du darum bittest („Merk dir …“).")
            }
            Section {
                HStack {
                    TextField("Neue Erinnerung, z. B. „Ich bin Vegetarier“", text: $newText, axis: .vertical)
                    Button {
                        if store.addMemory(newText, source: .user) != nil { newText = ""; Haptics.success(store) }
                    } label: { Image(systemName: "plus.circle.fill").font(.title3) }
                        .buttonStyle(.plain)
                        .foregroundStyle(Theme.accent)
                        .disabled(newText.trimmingCharacters(in: .whitespaces).isEmpty)
                        .accessibilityLabel("Hinzufügen")
                }
            }
            if store.memories.isEmpty {
                Section {
                    EmptyStateView(symbol: "brain", title: "Noch nichts gemerkt", message: "Sag im Chat „Merk dir, dass …“ oder füge hier etwas hinzu.")
                        .listRowBackground(Color.clear)
                }
            } else {
                Section("\(store.memories.count) Erinnerungen") {
                    ForEach(items) { m in
                        HStack(alignment: .top, spacing: 12) {
                            Image(systemName: m.source == .user ? "person.fill" : (m.source == .assistant ? "sparkles" : "wand.and.rays"))
                                .font(.caption)
                                .foregroundStyle(Theme.inkTertiary)
                                .frame(width: 16)
                                .padding(.top, 3)
                            VStack(alignment: .leading, spacing: 3) {
                                Text(m.text).foregroundStyle(m.enabled ? Theme.ink : Theme.inkTertiary)
                                Text(Fmt.time(m.updatedAt)).font(Typo.caption).foregroundStyle(Theme.inkTertiary)
                            }
                            Spacer()
                        }
                        .contentShape(Rectangle())
                        .onTapGesture { editing = m }
                        .swipeActions(edge: .trailing) {
                            Button(role: .destructive) { store.deleteMemory(m.id) } label: { Label("Löschen", systemImage: "trash") }
                            Button {
                                var n = m; n.enabled.toggle(); store.updateMemory(n)
                            } label: { Label(m.enabled ? "Pausieren" : "Aktivieren", systemImage: m.enabled ? "pause" : "play") }
                                .tint(Theme.accentMid)
                        }
                    }
                }
            }
        }
        .searchable(text: $query, prompt: "Erinnerungen durchsuchen")
        .navigationTitle("Erinnerung")
        .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } } }
        .sheet(item: $editing) { m in
            MemoryEditSheet(item: m)
                .presentationDetents([.medium])
        }
    }
}

struct MemoryEditSheet: View {
    var item: MemoryItem
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var text = ""
    var body: some View {
        NavigationStack {
            Form {
                TextEditor(text: $text).frame(minHeight: 120)
                Button("Löschen", role: .destructive) { store.deleteMemory(item.id); dismiss() }
            }
            .navigationTitle("Erinnerung")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Sichern") { var n = item; n.text = text; store.updateMemory(n); dismiss() }
                }
            }
            .onAppear { text = item.text }
        }
    }
}

// MARK: - Skills

struct SkillsView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var editing: Skill?
    @State private var creatingWithAI = false

    var body: some View {
        List {
            Section {
                Text("Skills sind wiederverwendbare Anleitungen. Die KI sieht ihre Kurzbeschreibung und lädt die volle Anleitung, wenn eine Aufgabe passt. Mit „/“ im Eingabefeld kannst du einen Skill gezielt einschalten.")
                    .font(Typo.callout)
                    .foregroundStyle(Theme.inkSecondary)
            }
            let custom = store.skills.filter { !$0.builtIn }
            if !custom.isEmpty {
                Section("Eigene") { ForEach(custom) { row($0) } }
            }
            Section("Eingebaut") { ForEach(store.skills.filter(\.builtIn)) { row($0) } }
        }
        .navigationTitle("Skills")
        .toolbar {
            ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } }
            ToolbarItem(placement: .primaryAction) {
                Menu {
                    Button { editing = Skill(name: "", icon: "sparkles", summary: "", instructions: "") } label: { Label("Leerer Skill", systemImage: "square.and.pencil") }
                    Button { creatingWithAI = true } label: { Label("Mit KI erstellen", systemImage: "sparkles") }
                } label: { Image(systemName: "plus") }
                    .accessibilityLabel("Skill hinzufügen")
            }
        }
        .sheet(item: $editing) { s in
            NavigationStack { SkillEditor(skill: s) }
        }
        .sheet(isPresented: $creatingWithAI) {
            SkillGeneratorSheet { s in editing = s }
                .presentationDetents([.medium])
        }
    }

    private func row(_ s: Skill) -> some View {
        HStack(spacing: 12) {
            IconTile(symbol: s.icon, tint: s.enabled ? Color(hex: 0x245E86) : Theme.inkTertiary, size: 34)
            VStack(alignment: .leading, spacing: 2) {
                Text(s.name).font(Typo.bodyMedium).foregroundStyle(s.enabled ? Theme.ink : Theme.inkTertiary)
                Text(s.summary).font(Typo.caption).foregroundStyle(Theme.inkTertiary).lineLimit(2)
            }
            Spacer()
            Toggle("", isOn: Binding(get: { s.enabled }, set: { v in
                if let i = store.skills.firstIndex(where: { $0.id == s.id }) { store.skills[i].enabled = v; store.saveSkills() }
            }))
            .labelsHidden()
        }
        .contentShape(Rectangle())
        .onTapGesture { editing = s }
        .swipeActions {
            if !s.builtIn {
                Button(role: .destructive) { store.skills.removeAll { $0.id == s.id }; store.saveSkills() } label: { Label("Löschen", systemImage: "trash") }
            }
        }
    }
}

struct SkillEditor: View {
    @State var skill: Skill
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    static let icons = ["sparkles", "wand.and.stars", "pencil.and.outline", "envelope", "globe", "character.book.closed", "graduationcap", "chevron.left.forwardslash.chevron.right", "ladybug", "photo.artframe", "lightbulb", "scalemass", "magnifyingglass", "airplane", "fork.knife", "rectangle.on.rectangle", "person.2", "shippingbox", "calendar", "chart.bar", "music.note", "gamecontroller", "heart", "leaf", "hammer", "doc.text", "text.quote", "brain", "theatermasks", "list.bullet.clipboard"]

    var body: some View {
        Form {
            Section("Allgemein") {
                TextField("Name", text: $skill.name)
                TextField("Kurzbeschreibung – wann soll die KI ihn nutzen?", text: $skill.summary, axis: .vertical)
            }
            Section("Symbol") {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 10) {
                        ForEach(SkillEditor.icons, id: \.self) { ic in
                            Button { skill.icon = ic } label: {
                                Image(systemName: ic)
                                    .font(.system(size: 17))
                                    .frame(width: 40, height: 40)
                                    .foregroundStyle(skill.icon == ic ? .white : Theme.accent)
                                    .background(skill.icon == ic ? Theme.accent : Theme.accentSoft, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .padding(.vertical, 4)
                }
            }
            Section {
                TextEditor(text: $skill.instructions)
                    .font(Typo.callout)
                    .frame(minHeight: 260)
            } header: { Text("Anleitung") } footer: {
                Text("Schreibe, wie die KI vorgehen soll: Ziel, Schritte, Format, Dos & Don'ts.")
            }
        }
        .navigationTitle(skill.name.isEmpty ? "Neuer Skill" : skill.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) {
                Button("Sichern") {
                    if let i = store.skills.firstIndex(where: { $0.id == skill.id }) { store.skills[i] = skill } else { store.skills.insert(skill, at: 0) }
                    store.saveSkills()
                    dismiss()
                }
                .disabled(skill.name.trimmingCharacters(in: .whitespaces).isEmpty || skill.instructions.trimmingCharacters(in: .whitespaces).isEmpty)
            }
        }
    }
}

struct SkillGeneratorSheet: View {
    var onCreated: (Skill) -> Void
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var idea = ""
    @State private var working = false
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Was soll der Skill können?", text: $idea, axis: .vertical)
                        .lineLimit(3...8)
                } footer: {
                    Text("Beispiel: „Hilft mir, Bewerbungen für Ausbildungsplätze zu schreiben – kurz, ehrlich, ohne Floskeln.“")
                }
                if let error { Text(error).foregroundStyle(Theme.danger) }
                Button {
                    Task { await generate() }
                } label: {
                    HStack { Spacer(); if working { ProgressView() } else { Text("Skill erstellen").fontWeight(.semibold) }; Spacer() }
                }
                .disabled(idea.trimmingCharacters(in: .whitespaces).isEmpty || working)
            }
            .navigationTitle("Skill mit KI")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } } }
        }
    }

    private func generate() async {
        guard let m = Backends.resolve(hint: .smart, current: nil, store: store) else { error = "Kein Modell eingerichtet."; return }
        working = true
        defer { working = false }
        do {
            let raw = try await Backends.complete(model: m, system: Prompts.skillWriter, user: idea, store: store, maxTokens: 1800, temperature: 0.5)
            guard let s = raw.firstIndex(of: "{"), let e = raw.lastIndex(of: "}"), let j = JSONValue.parse(String(raw[s...e])) else {
                error = "Antwort konnte nicht gelesen werden."
                return
            }
            let skill = Skill(name: j["name"]?.string ?? "Neuer Skill", icon: j["icon"]?.string ?? "sparkles",
                              summary: j["summary"]?.string ?? j["description"]?.string ?? "", instructions: j["instructions"]?.string ?? "")
            dismiss()
            try? await Task.sleep(nanoseconds: 400_000_000)
            onCreated(skill)
        } catch {
            self.error = error.localizedDescription
        }
    }
}

// MARK: - Ketten

struct ChainsView: View {
    @Environment(AppStore.self) private var store
    @Environment(AppRouter.self) private var router
    @Environment(\.dismiss) private var dismiss
    @State private var editing: Chain?

    var body: some View {
        List {
            Section {
                Text("Ketten verbinden mehrere KI-Schritte: Ein Modell schreibt, ein zweites prüft, ein Bildmodell malt. Ergebnisse fließen mit {{previous}}, {{step1}} … in den nächsten Schritt.")
                    .font(Typo.callout)
                    .foregroundStyle(Theme.inkSecondary)
            }
            Section {
                ForEach(store.chains) { c in
                    HStack(spacing: 12) {
                        IconTile(symbol: c.icon, tint: Color(hex: 0x3D5A80), size: 34)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(c.name).font(Typo.bodyMedium)
                            Text("\(c.steps.count) Schritte · \(c.summary)").font(Typo.caption).foregroundStyle(Theme.inkTertiary).lineLimit(2)
                        }
                        Spacer()
                        Button {
                            dismiss()
                            Task { try? await Task.sleep(nanoseconds: 400_000_000); router.sheet = .chainInput(c.id) }
                        } label: { Image(systemName: "play.circle.fill").font(.title2).foregroundStyle(Theme.accent) }
                            .buttonStyle(.plain)
                            .accessibilityLabel("\(c.name) ausführen")
                    }
                    .contentShape(Rectangle())
                    .onTapGesture { editing = c }
                    .swipeActions {
                        Button(role: .destructive) { store.chains.removeAll { $0.id == c.id }; store.saveChains() } label: { Label("Löschen", systemImage: "trash") }
                    }
                }
            }
        }
        .navigationTitle("Ketten")
        .toolbar {
            ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } }
            ToolbarItem(placement: .primaryAction) {
                Button {
                    editing = Chain(name: "", icon: "link", summary: "", steps: [ChainStep(title: "Schritt 1", prompt: "{{input}}")])
                } label: { Image(systemName: "plus") }
                    .accessibilityLabel("Kette hinzufügen")
            }
        }
        .sheet(item: $editing) { c in NavigationStack { ChainEditor(chain: c) } }
    }
}

struct ChainEditor: View {
    @State var chain: Chain
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        Form {
            Section("Allgemein") {
                TextField("Name", text: $chain.name)
                TextField("Beschreibung", text: $chain.summary, axis: .vertical)
            }
            ForEach($chain.steps) { $step in
                Section {
                    TextField("Titel", text: $step.title)
                    Picker("Art", selection: $step.kind) {
                        Text("Text").tag(ChainStep.Kind.text)
                        Text("Bild").tag(ChainStep.Kind.image)
                    }
                    .pickerStyle(.segmented)
                    if step.kind == .text {
                        Picker("Modell", selection: $step.model) {
                            Text("Aktuelles").tag(ChainStep.ModelHint.current)
                            Text("Schnell").tag(ChainStep.ModelHint.fast)
                            Text("Stark").tag(ChainStep.ModelHint.smart)
                            Text("Lokal").tag(ChainStep.ModelHint.local)
                            Text("Apple").tag(ChainStep.ModelHint.apple)
                        }
                    }
                    TextEditor(text: $step.prompt)
                        .font(Typo.callout)
                        .frame(minHeight: 90)
                } header: {
                    HStack {
                        Text("Schritt \((chain.steps.firstIndex { $0.id == step.id } ?? 0) + 1)")
                        Spacer()
                        if chain.steps.count > 1 {
                            Button(role: .destructive) { chain.steps.removeAll { $0.id == step.id } } label: { Image(systemName: "minus.circle") }
                                .buttonStyle(.plain)
                        }
                    }
                } footer: {
                    Text(step.kind == .image ? "Der Text wird als Bild-Prompt verwendet." : "Platzhalter: {{input}}, {{previous}}, {{step1}}, {{step2}} …")
                }
            }
            Section {
                Button { chain.steps.append(ChainStep(title: "Schritt \(chain.steps.count + 1)", prompt: "{{previous}}")) } label: {
                    Label("Textschritt hinzufügen", systemImage: "text.badge.plus")
                }
                Button { chain.steps.append(ChainStep(title: "Bild", kind: .image, prompt: "{{previous}}")) } label: {
                    Label("Bildschritt hinzufügen", systemImage: "photo.badge.plus")
                }
            }
        }
        .navigationTitle(chain.name.isEmpty ? "Neue Kette" : chain.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) {
                Button("Sichern") {
                    if let i = store.chains.firstIndex(where: { $0.id == chain.id }) { store.chains[i] = chain } else { store.chains.insert(chain, at: 0) }
                    store.saveChains()
                    dismiss()
                }
                .disabled(chain.name.trimmingCharacters(in: .whitespaces).isEmpty || chain.steps.isEmpty)
            }
        }
    }
}

struct ChainInputSheet: View {
    var chain: Chain
    @Environment(SessionManager.self) private var sessions
    @Environment(\.dismiss) private var dismiss
    @State private var input = ""
    @FocusState private var focused: Bool

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 16) {
                HStack(spacing: 12) {
                    IconTile(symbol: chain.icon, tint: Color(hex: 0x3D5A80), size: 40)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(chain.name).font(.headline)
                        Text(chain.steps.map(\.title).joined(separator: " → ")).font(Typo.caption).foregroundStyle(Theme.inkTertiary).lineLimit(2)
                    }
                }
                TextField("Eingabe für die Kette", text: $input, axis: .vertical)
                    .lineLimit(3...10)
                    .focused($focused)
                    .padding(14)
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous).strokeBorder(Theme.hairline))
                Button {
                    sessions.current.runChain(chain, input: input)
                    dismiss()
                } label: {
                    Label("Kette starten", systemImage: "play.fill").frame(maxWidth: .infinity)
                }
                .buttonStyle(.glassProminent)
                .tint(Theme.accent)
                .controlSize(.large)
                .disabled(input.trimmingCharacters(in: .whitespaces).isEmpty || sessions.current.isGenerating)
                Spacer()
            }
            .padding(20)
            .navigationTitle("Kette ausführen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } } }
            .onAppear { input = sessions.current.draft; focused = true }
        }
    }
}
