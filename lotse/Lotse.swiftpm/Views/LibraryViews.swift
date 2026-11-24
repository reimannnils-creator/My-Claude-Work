// LibraryViews.swift – Erinnerung, Skills, Ketten (verwalten, bearbeiten, ausführen).

import SwiftUI

// MARK: - Erinnerung

struct MemoryView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @Environment(\.isSheetRoot) private var isSheetRoot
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
                Toggle("Gedächtnis nutzen", isOn: $store.settings.memoryEnabled)
                Toggle("Automatisch merken", isOn: $store.settings.autoMemory)
                    .disabled(!store.settings.memoryEnabled)
            } footer: {
                Text("Lotse kennt diese Fakten in jedem Chat. Sag einfach „Merk dir …“.")
            }
            Section {
                HStack {
                    TextField("Etwas merken …", text: $newText, axis: .vertical)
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
                    ContentUnavailableView {
                        VStack(spacing: 14) {
                            Illustration(kind: .memory).frame(maxWidth: 240)
                            Text("Noch nichts gemerkt")
                        }
                    } description: {
                        Text("Sag im Chat „Merk dir, dass ich vegetarisch esse“ oder füge oben etwas hinzu.")
                    }
                    .listRowBackground(Color.clear)
                }
            } else {
                Section(store.memories.count == 1 ? "1 Eintrag" : "\(store.memories.count) Einträge") {
                    ForEach(items) { m in
                        HStack(alignment: .top, spacing: 12) {
                            Text(m.text).foregroundStyle(m.enabled ? Theme.ink : Theme.inkTertiary)
                            Spacer()
                            if !m.enabled { Text("Pausiert").font(Typo.footnote).foregroundStyle(Theme.inkTertiary) }
                        }
                        .padding(.vertical, 2)
                        .contentShape(Rectangle())
                        .onTapGesture { editing = m }
                        .swipeActions(edge: .trailing) {
                            Button(role: .destructive) { store.deleteMemory(m.id) } label: { Label("Löschen", systemImage: "trash") }
                            Button {
                                var n = m; n.enabled.toggle(); store.updateMemory(n)
                            } label: { Label(m.enabled ? "Pausieren" : "Aktivieren", systemImage: m.enabled ? "pause" : "play") }
                                .tint(Theme.accent)
                        }
                    }
                }
            }
        }
        .paperList()
        .modifier(SearchIfMany(query: $query, count: store.memories.count))
        .navigationTitle("Gedächtnis")
        .toolbar { SheetCloseToolbar(dismiss: dismiss, isRoot: isSheetRoot) }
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
            .paperList()
            .navigationTitle("Gedächtnis")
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
    @Environment(\.isSheetRoot) private var isSheetRoot
    @State private var editing: Skill?
    @State private var creatingWithAI = false

    var body: some View {
        List {
            let custom = store.skills.filter { !$0.builtIn }
            if !custom.isEmpty {
                Section("Eigene") { ForEach(custom) { row($0) } }
            }
            Section {
                ForEach(store.skills.filter(\.builtIn)) { row($0) }
            } header: {
                VStack(alignment: .leading, spacing: 18) {
                    ArtHeader(kind: .skills, text: "Skills sind Anleitungen für wiederkehrende Aufgaben. Die KI nutzt sie von selbst – oder du wählst einen mit „/“ im Eingabefeld.")
                    Text("Eingebaut")
                }
            }
        }
        .paperList()
        .navigationTitle("Skills")
        .toolbar {
            SheetCloseToolbar(dismiss: dismiss, isRoot: isSheetRoot)
            ToolbarItem(placement: .primaryAction) {
                Menu {
                    Button { editing = Skill(name: "", icon: "book.closed", summary: "", instructions: "") } label: { Label("Leerer Skill", systemImage: "square.and.pencil") }
                    Button { creatingWithAI = true } label: { Label("Mit KI entwerfen", systemImage: "text.badge.plus") }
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
            IconTile(symbol: s.icon)
                .opacity(s.enabled ? 1 : 0.45)
            VStack(alignment: .leading, spacing: 2) {
                Text(s.name).font(Typo.body).foregroundStyle(s.enabled ? Theme.ink : Theme.inkTertiary)
                Text(s.summary).font(Typo.footnote).foregroundStyle(Theme.inkTertiary).lineLimit(2)
            }
            Spacer(minLength: 8)
            if !s.enabled {
                Text("Aus").font(Typo.footnote).foregroundStyle(Theme.inkTertiary)
            }
        }
        .padding(.vertical, 2)
        .contentShape(Rectangle())
        .onTapGesture { editing = s }
        .swipeActions {
            if !s.builtIn {
                Button(role: .destructive) { store.skills.removeAll { $0.id == s.id }; store.saveSkills() } label: { Label("Löschen", systemImage: "trash") }
            }
            Button {
                if let i = store.skills.firstIndex(where: { $0.id == s.id }) { store.skills[i].enabled.toggle(); store.saveSkills() }
            } label: { Label(s.enabled ? "Ausschalten" : "Einschalten", systemImage: s.enabled ? "pause" : "play") }
                .tint(Theme.accent)
        }
    }
}

struct SkillEditor: View {
    @State var skill: Skill
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    static let icons = ["book.closed", "pencil.and.outline", "envelope", "globe", "character.book.closed", "graduationcap", "chevron.left.forwardslash.chevron.right", "ladybug", "photo.artframe", "lightbulb", "scalemass", "magnifyingglass", "airplane", "fork.knife", "rectangle.on.rectangle", "person.2", "shippingbox", "calendar", "chart.bar", "music.note", "gamecontroller", "heart", "leaf", "hammer", "doc.text", "text.quote", "theatermasks", "list.bullet.clipboard"]

    var body: some View {
        Form {
            Section("Allgemein") {
                TextField("Name", text: $skill.name)
                TextField("Kurzbeschreibung – wann soll die KI ihn nutzen?", text: $skill.summary, axis: .vertical)
                Toggle("Aktiv", isOn: $skill.enabled)
                    .tint(Theme.accent)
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
        .paperList()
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
            .paperList()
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
            let skill = Skill(name: j["name"]?.string ?? "Neuer Skill", icon: j["icon"]?.string ?? "book.closed",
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
    @Environment(\.isSheetRoot) private var isSheetRoot
    @State private var editing: Chain?

    var body: some View {
        List {
            Section {
                ForEach(store.chains) { c in
                    Button {
                        dismiss()
                        Task { try? await Task.sleep(nanoseconds: 400_000_000); router.sheet = .chainInput(c.id) }
                    } label: {
                        HStack(spacing: 12) {
                            IconTile(symbol: c.icon)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(c.name.replacingOccurrences(of: " → ", with: " · "))
                                    .font(Typo.body).foregroundStyle(Theme.ink).lineLimit(1)
                                Text("\(c.steps.count) Schritte · \(c.summary)").font(Typo.footnote).foregroundStyle(Theme.inkTertiary).lineLimit(2)
                            }
                            Spacer(minLength: 8)
                            Image(systemName: "play.fill")
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundStyle(Theme.inkTertiary)
                        }
                        .padding(.vertical, 2)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("\(c.name) ausführen")
                    .contextMenu {
                        Button { editing = c } label: { Label("Bearbeiten", systemImage: "pencil") }
                        Button(role: .destructive) { deleteChain(c) } label: { Label("Löschen", systemImage: "trash") }
                    }
                    .swipeActions {
                        Button(role: .destructive) { deleteChain(c) } label: { Label("Löschen", systemImage: "trash") }
                        Button { editing = c } label: { Label("Bearbeiten", systemImage: "pencil") }.tint(Theme.accent)
                    }
                }
            } header: {
                ArtHeader(kind: .chains, text: "Eine Kette führt mehrere KI-Schritte nacheinander aus – schreiben, prüfen, daraus ein Bild malen. Tippen startet sie.")
            }
        }
        .paperList()
        .navigationTitle("Ketten")
        .toolbar {
            SheetCloseToolbar(dismiss: dismiss, isRoot: isSheetRoot)
            ToolbarItem(placement: .primaryAction) {
                Button {
                    editing = Chain(name: "", icon: "link", summary: "", steps: [ChainStep(title: "Schritt 1", prompt: "{{input}}")])
                } label: { Image(systemName: "plus") }
                    .accessibilityLabel("Kette hinzufügen")
            }
        }
        .sheet(item: $editing) { c in NavigationStack { ChainEditor(chain: c) } }
    }

    private func deleteChain(_ c: Chain) {
        store.chains.removeAll { $0.id == c.id }
        store.saveChains()
        Task { await Notifier.cancel(prefix: "chain-\(c.id)") }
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
                        Text("Agent mit Werkzeugen").tag(ChainStep.Kind.agent)
                        Text("SVG-Grafik").tag(ChainStep.Kind.svg)
                        Text("Datei speichern").tag(ChainStep.Kind.file)
                    }
                    if step.kind == .text || step.kind == .agent || step.kind == .svg {
                        Picker("Modell", selection: $step.model) {
                            Text("Aktuelles").tag(ChainStep.ModelHint.current)
                            Text("Schnell").tag(ChainStep.ModelHint.fast)
                            Text("Stark").tag(ChainStep.ModelHint.smart)
                            Text("Lokal").tag(ChainStep.ModelHint.local)
                            Text("Apple").tag(ChainStep.ModelHint.apple)
                        }
                    }
                    if step.kind == .file {
                        Picker("Format", selection: Binding(get: { step.fileFormat ?? "md" }, set: { step.fileFormat = $0 })) {
                            ForEach(["md", "txt", "csv", "json", "html", "pdf"], id: \.self) { Text($0.uppercased()).tag($0) }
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
                    Text(stepFooter(step.kind))
                }
            }
            Section {
                Button { chain.steps.append(ChainStep(title: "Schritt \(chain.steps.count + 1)", prompt: "{{previous}}")) } label: {
                    Label("Textschritt hinzufügen", systemImage: "text.badge.plus")
                }
                Button { chain.steps.append(ChainStep(title: "Bild", kind: .image, prompt: "{{previous}}")) } label: {
                    Label("Bildschritt hinzufügen", systemImage: "photo.badge.plus")
                }
                Button { chain.steps.append(ChainStep(title: "Agent", kind: .agent, prompt: "{{previous}}")) } label: {
                    Label("Agentenschritt hinzufügen", systemImage: "sparkles")
                }
                Button { chain.steps.append(ChainStep(title: "Grafik", kind: .svg, prompt: "Zeichne eine passende Grafik zu:\n{{previous}}")) } label: {
                    Label("SVG-Schritt hinzufügen", systemImage: "photo.artframe")
                }
                Button { chain.steps.append(ChainStep(title: "Ergebnis", kind: .file, prompt: "{{previous}}", fileFormat: "md")) } label: {
                    Label("Dateischritt hinzufügen", systemImage: "doc.badge.plus")
                }
            }
            Section {
                Toggle("Zu fester Zeit erinnern", isOn: scheduleOn)
                if chain.schedule != nil {
                    DatePicker("Uhrzeit", selection: timeBinding, displayedComponents: .hourAndMinute)
                    HStack(spacing: 6) {
                        ForEach(Self.weekdays) { d in
                            Button { toggleWeekday(d.number) } label: {
                                Text(d.label)
                                    .font(Typo.footnoteMedium.weight(.semibold))
                                    .frame(maxWidth: .infinity, minHeight: 34)
                                    .foregroundStyle(isDaySelected(d.number) ? Color.white : Theme.accent)
                                    .background(isDaySelected(d.number) ? Theme.accent : Theme.accentSoft, in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel(d.full)
                            .accessibilityAddTraits(isDaySelected(d.number) ? .isSelected : [])
                        }
                    }
                    TextField("Eingabe für die Kette", text: Binding(get: { chain.schedule?.input ?? "" }, set: { chain.schedule?.input = $0 }), axis: .vertical)
                        .lineLimit(1...4)
                }
            } header: {
                Text("Automatisch")
            } footer: {
                Text("Lotse erinnert dich zur eingestellten Zeit (ohne Auswahl täglich). Ein Tipp auf die Mitteilung öffnet Lotse und startet die Kette sofort mit dieser Eingabe.")
            }
        }
        .paperList()
        .navigationTitle(chain.name.isEmpty ? "Neue Kette" : chain.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) {
                Button("Sichern") {
                    if let i = store.chains.firstIndex(where: { $0.id == chain.id }) { store.chains[i] = chain } else { store.chains.insert(chain, at: 0) }
                    store.saveChains()
                    let saved = chain
                    Task { await ChainScheduler.sync(saved, store: store) }
                    dismiss()
                }
                .disabled(chain.name.trimmingCharacters(in: .whitespaces).isEmpty || chain.steps.isEmpty)
            }
        }
    }

    private func stepFooter(_ kind: ChainStep.Kind) -> String {
        switch kind {
        case .image: return "Der Text wird als Bild-Prompt verwendet."
        case .agent: return "Ein Agent bearbeitet die Aufgabe selbstständig in mehreren Schritten und nutzt dabei Werkzeuge (Rechnen, Code, Dateien, Webseiten)."
        case .svg: return "Das Modell zeichnet aus der Beschreibung eine SVG-Grafik, die als Datei gespeichert und im Chat gezeigt wird."
        case .file: return "Der Text wird als Datei gespeichert. Der Titel des Schritts ist der Dateiname. Platzhalter: {{previous}}, {{input}}, {{step1}} …"
        case .text: return "Platzhalter: {{input}}, {{previous}}, {{step1}}, {{step2}} …"
        }
    }

    struct Weekday: Identifiable {
        let number: Int
        let label: String
        let full: String
        var id: Int { number }
    }

    static let weekdays: [Weekday] = [
        Weekday(number: 2, label: "Mo", full: "Montag"), Weekday(number: 3, label: "Di", full: "Dienstag"),
        Weekday(number: 4, label: "Mi", full: "Mittwoch"), Weekday(number: 5, label: "Do", full: "Donnerstag"),
        Weekday(number: 6, label: "Fr", full: "Freitag"), Weekday(number: 7, label: "Sa", full: "Samstag"),
        Weekday(number: 1, label: "So", full: "Sonntag")
    ]

    private func isDaySelected(_ n: Int) -> Bool { chain.schedule?.weekdays.contains(n) ?? false }

    private func toggleWeekday(_ n: Int) {
        guard var s = chain.schedule else { return }
        if let i = s.weekdays.firstIndex(of: n) { s.weekdays.remove(at: i) } else { s.weekdays.append(n) }
        chain.schedule = s
    }

    private var scheduleOn: Binding<Bool> {
        Binding(get: { chain.schedule != nil }, set: { on in
            chain.schedule = on ? ChainSchedule(hour: 8, minute: 0, weekdays: [], input: "") : nil
        })
    }

    private var timeBinding: Binding<Date> {
        Binding(get: {
            Calendar.current.date(bySettingHour: chain.schedule?.hour ?? 8, minute: chain.schedule?.minute ?? 0, second: 0, of: Date()) ?? Date()
        }, set: { d in
            let c = Calendar.current.dateComponents([.hour, .minute], from: d)
            chain.schedule?.hour = c.hour ?? 8
            chain.schedule?.minute = c.minute ?? 0
        })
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
                    IconTile(symbol: chain.icon, size: 40)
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

/// Suche erst ab zehn Einträgen – vorher wäre sie nur ein zweites Eingabefeld.
struct SearchIfMany: ViewModifier {
    @Binding var query: String
    var count: Int
    func body(content: Content) -> some View {
        if count >= 10 {
            content.searchable(text: $query, prompt: "Durchsuchen")
        } else {
            content
        }
    }
}

/// Kleine Grafik mit Erklärsatz als Listenkopf (ersetzt lange Erklärtexte).
struct ArtHeader: View {
    var kind: ArtKind
    var text: String
    var body: some View {
        VStack(spacing: 12) {
            Illustration(kind: kind)
                .frame(maxWidth: 260)
            Text(text)
                .font(Typo.footnote)
                .foregroundStyle(Theme.inkSecondary)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: 420)
        }
        .frame(maxWidth: .infinity)
        .padding(.bottom, 8)
        .textCase(nil)
    }
}
