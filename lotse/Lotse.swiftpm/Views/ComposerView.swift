// ComposerView.swift – Eingabeleiste auf Glas: Anhänge, Diktat, Senden/Stopp, Schrägstrich-Befehle.

import SwiftUI
import PhotosUI
import UniformTypeIdentifiers

struct ComposerView: View {
    @Bindable var session: ChatSession
    @Environment(AppStore.self) private var store
    @Environment(AppRouter.self) private var router
    @Environment(AgentCenter.self) private var agents
    @State private var dictation = Dictation()
    @State private var showPhotos = false
    @State private var photoItems: [PhotosPickerItem] = []
    @State private var showFiles = false
    @State private var showCamera = false
    @State private var importing = 0
    @FocusState private var focused: Bool
    @Namespace private var glass
    @State private var sendBounce = 0
    @State private var showAutoChainSettings = false
    @State private var showTemplates = false
    @State private var showCompare = false

    private var canSend: Bool {
        !session.draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || !session.draftAttachments.isEmpty
    }

    private var slashQuery: String? {
        let d = session.draft
        guard d.hasPrefix("/"), !d.contains("\n") else { return nil }
        let q = String(d.dropFirst())
        return q.contains(" ") ? nil : q.lowercased()
    }

    var body: some View {
        VStack(spacing: 8) {
            if let q = slashQuery {
                SlashCommandList(query: q) { cmd in
                    apply(cmd)
                }
                .transition(.move(edge: .bottom).combined(with: .opacity))
            }
            VStack(alignment: .leading, spacing: 0) {
                if !session.draftAttachments.isEmpty || importing > 0 {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(session.draftAttachments) { a in
                                AttachmentThumb(attachment: a, removable: true) {
                                    withAnimation(Theme.quick) { session.draftAttachments.removeAll { $0.id == a.id } }
                                }
                            }
                            if importing > 0 {
                                ProgressView()
                                    .frame(width: 60, height: 60)
                                    .background(Theme.sunken, in: RoundedRectangle(cornerRadius: Theme.radiusS, style: .continuous))
                            }
                        }
                        .padding(.horizontal, 14)
                        .padding(.top, 14)
                    }
                    .scrollClipDisabled()
                }
                if !session.conversation.activeSkillIDs.isEmpty {
                    activeSkills
                        .padding(.top, 10)
                }
                TextField(placeholder, text: $session.draft, axis: .vertical)
                    .textFieldStyle(.plain)
                    .font(Typo.body)
                    .lineLimit(1...8)
                    .focused($focused)
                    .padding(.horizontal, 16)
                    .padding(.top, 13)
                    .padding(.bottom, 6)
                    .submitLabel(store.settings.sendWithReturn ? .send : .return)
                    .onSubmit { if store.settings.sendWithReturn { submit() } }
                    .accessibilityLabel("Nachricht")
                HStack(spacing: 2) {
                    plusMenu
                    modelChip
                    // nur sichtbar, solange „Erst planen“ an ist – eingeschaltet wird es im Plus-Menü
                    if session.agentMode {
                        agentChip
                            .transition(.scale(scale: 0.9).combined(with: .opacity))
                    }
                    if store.settings.autoChain.enabled && !session.agentMode {
                        autoChainButton
                            .transition(.scale(scale: 0.9).combined(with: .opacity))
                    }
                    if session.reasoning != .off {
                        reasoningChip
                            .transition(.scale(scale: 0.9).combined(with: .opacity))
                    }
                    Spacer(minLength: 4)
                    trailingButton
                }
                .padding(.horizontal, 7)
                .padding(.bottom, 7)
            }
            .glassEffect(.regular, in: .rect(cornerRadius: 26))
            .overlay(alignment: .top) {
                if dictation.isRecording {
                    DictationLevel(level: dictation.level)
                        .padding(.top, -16)
                }
            }
            .animation(Theme.spring, value: session.reasoning)
            .animation(Theme.spring, value: store.settings.autoChain.enabled)
            .animation(Theme.spring, value: session.conversation.activeSkillIDs)
        }
        .padding(.horizontal, 12)
        .padding(.bottom, 8)
        .readableWidth()
        .animation(Theme.quick, value: slashQuery)
        .animation(Theme.quick, value: session.draftAttachments.count)
        .photosPicker(isPresented: $showPhotos, selection: $photoItems, maxSelectionCount: 6, matching: .images)
        .onChange(of: photoItems) { _, items in
            guard !items.isEmpty else { return }
            let list = items
            photoItems = []
            for item in list {
                importing += 1
                Task {
                    if let data = try? await item.loadTransferable(type: Data.self),
                       let a = await AttachmentProcessor.image(data, filename: "Foto.jpg") {
                        withAnimation(Theme.quick) { session.draftAttachments.append(a) }
                    } else {
                        store.show("Ein Foto konnte nicht geladen werden", symbol: "exclamationmark.triangle.fill", error: true)
                    }
                    importing -= 1
                }
            }
        }
        .fileImporter(isPresented: $showFiles, allowedContentTypes: [.item], allowsMultipleSelection: true) { result in
            guard case .success(let urls) = result else { return }
            for url in urls {
                importing += 1
                Task {
                    if let a = await AttachmentProcessor.file(url) {
                        withAnimation(Theme.quick) { session.draftAttachments.append(a) }
                    } else {
                        store.show("„\(url.lastPathComponent)“ konnte nicht gelesen werden", symbol: "exclamationmark.triangle.fill", error: true)
                    }
                    importing -= 1
                }
            }
        }
        .fullScreenCover(isPresented: $showCamera) {
            CameraPicker { data in
                importing += 1
                Task {
                    if let a = await AttachmentProcessor.image(data, filename: "Kamera.jpg") {
                        withAnimation(Theme.quick) { session.draftAttachments.append(a) }
                    }
                    importing -= 1
                }
            }
            .ignoresSafeArea()
        }
        .onChange(of: dictation.transcript) { _, t in
            if dictation.isRecording && !t.isEmpty { session.draft = dictationBase + t }
        }
        .onChange(of: dictation.error) { _, e in
            if let e { store.show(e, symbol: "mic.slash", error: true) }
        }
        .sheet(isPresented: $showTemplates) {
            TemplatesSheet { t in
                session.draft = t.filled(with: session.draft)
                focused = true
            }
        }
        .sheet(isPresented: $showCompare) {
            CompareModelsView(initialPrompt: session.draft)
                .presentationSizing(.page)
        }
        .sheet(isPresented: $showAutoChainSettings) {
            NavigationStack {
                AutoChainSettingsView()
                    .toolbar {
                        ToolbarItem(placement: .confirmationAction) { Button("Fertig") { showAutoChainSettings = false } }
                    }
            }
            .presentationDetents([.medium, .large])
        }
    }

    /// „Erst planen“: Anzeige und Aus-Schalter für den Planungsschritt vor jeder Antwort.
    private var autoChainButton: some View {
        let on = store.settings.autoChain.enabled
        return Button {
            store.settings.autoChain.enabled.toggle()
            Haptics.select(store)
            store.show(on ? "Erst planen: aus" : "Erst planen, dann antworten: an", symbol: "list.number")
        } label: {
            HStack(spacing: 4) {
                Image(systemName: "list.number")
                    .font(.system(size: on ? 11 : 15, weight: .semibold))
                if on {
                    Text("Plan")
                        .font(Typo.footnoteMedium)
                }
            }
            .foregroundStyle(on ? Theme.accent : Theme.inkSecondary)
            .padding(.horizontal, on ? 10 : 6)
            .frame(minWidth: 34, minHeight: 30)
            .background(on ? Theme.accentSoft : Color.clear, in: Capsule())
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .padding(.leading, 4)
        .contextMenu {
            Button { showAutoChainSettings = true } label: { Label("Planen einstellen …", systemImage: "slider.horizontal.3") }
        }
        .accessibilityLabel("Erst planen, dann antworten")
        .accessibilityValue(on ? "An" : "Aus")
        .accessibilityHint("Tippen schaltet es aus. Lange drücken für Einstellungen.")
    }

    @State private var dictationBase = ""

    /// Senden: normale Nachricht oder – mit „Agent“ – Start eines Agenten, der im eigenen Chat weiterarbeitet.
    private func submit() {
        if session.agentMode { startAgent() } else { session.send() }
    }

    private func startAgent() {
        let text = session.draft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return }
        var goal = text
        // Zusammenhang aus dem bisherigen Chat mitgeben
        let recent = session.conversation.messages.suffix(6).filter { !$0.text.isEmpty }
        if !recent.isEmpty {
            goal += "\n\nBisheriger Chat (Auszug):\n" + recent.map { ($0.role == .user ? "Nutzer: " : "Lotse: ") + String($0.text.prefix(800)) }.joined(separator: "\n")
        }
        let model: ModelRef? = session.model.flatMap { $0.isApple ? nil : $0 }
        let a = store.settings.agent
        let p = agents.create(goal: goal, title: ChatSession.heuristicTitle(text), model: model, templateID: nil,
                              thinking: session.reasoning != .off, maxRounds: a.maxRounds, approvalEvery: a.approvalEvery)
        agents.start(p.id)
        session.draft = ""
        session.agentMode = false
        router.mode = .agent
        Haptics.tap(store)
    }

    /// Chip „Agent“: zeigt, dass die nächste Nachricht einen Agenten startet; Tippen schaltet aus.
    private var agentChip: some View {
        Button {
            withAnimation(Theme.spring) { session.agentMode = false }
            Haptics.select(store)
        } label: {
            HStack(spacing: 4) {
                Image(systemName: "bolt.horizontal.circle").font(.system(size: 11, weight: .semibold))
                Text("Agent").font(Typo.footnoteMedium)
            }
            .foregroundStyle(Theme.accent)
            .padding(.horizontal, 10)
            .frame(minHeight: 30)
            .background(Theme.accentSoft, in: Capsule())
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .padding(.leading, 4)
        .accessibilityLabel("Agent-Modus an")
        .accessibilityHint("Die nächste Nachricht startet einen Agenten. Tippen schaltet aus.")
    }

    private var placeholder: String {
        if dictation.isRecording { return "Ich höre zu …" }
        if session.agentMode { return "Aufgabe für den Agenten – er arbeitet selbstständig …" }
        return "Nachricht an \(store.settings.assistantName)"
    }

    private var plusMenu: some View {
        Menu {
            Section {
                Button { showPhotos = true } label: { Label("Fotos", systemImage: "photo.on.rectangle") }
                if CameraPicker.isAvailable {
                    Button { showCamera = true } label: { Label("Kamera", systemImage: "camera") }
                }
                Button { showFiles = true } label: { Label("Dateien", systemImage: "folder") }
            }
            Section {
                Button { router.sheet = .imageStudio(session.draft.isEmpty ? nil : session.draft) } label: {
                    Label("Bild erzeugen", systemImage: "photo.badge.plus")
                }
                Menu {
                    ForEach(store.skills.filter(\.enabled)) { sk in
                        Button { toggleSkill(sk) } label: {
                            if session.conversation.activeSkillIDs.contains(sk.id) { Label(sk.name, systemImage: "checkmark") } else { Label(sk.name, systemImage: sk.icon) }
                        }
                    }
                } label: { Label("Skill verwenden", systemImage: "book.closed") }
                Button { showTemplates = true } label: { Label("Vorlage einfügen …", systemImage: "text.badge.star") }
                Button { showCompare = true } label: { Label("Zwei Modelle vergleichen …", systemImage: "rectangle.split.2x1") }
            }
            Section {
                Picker(selection: $session.reasoning) {
                    ForEach(ReasoningLevel.allCases, id: \.self) { Text($0.label).tag($0) }
                } label: {
                    Label("Denken", systemImage: "lightbulb")
                }
                .pickerStyle(.menu)
                Toggle(isOn: Binding(get: { session.agentMode },
                                     set: { v in withAnimation(Theme.spring) { session.agentMode = v }; Haptics.select(store) })) {
                    Label("Agent: arbeitet selbstständig", systemImage: "bolt.horizontal.circle")
                }
                Toggle(isOn: Binding(get: { store.settings.autoChain.enabled },
                                     set: { store.settings.autoChain.enabled = $0; Haptics.select(store) })) {
                    Label("Erst planen, dann antworten", systemImage: "list.number")
                }
            }
        } label: {
            Image(systemName: "plus")
                .font(.system(size: 18, weight: .medium))
                .foregroundStyle(Theme.ink)
                .frame(width: 38, height: 38)
                .contentShape(Circle())
        }
        .accessibilityLabel("Anhängen und Werkzeuge")
    }

    /// Modellwahl direkt im Eingabefeld – Herkunft (Gerät/Cloud) immer sichtbar.
    private var modelChip: some View {
        Menu {
            Section("Modell") {
                ForEach(ModelMenuItems.quick(store: store), id: \.self) { ref in
                    Button {
                        session.setModel(ref)
                        Haptics.select(store)
                    } label: {
                        if ref == session.model {
                            Label(store.displayName(ref), systemImage: "checkmark")
                        } else {
                            Label("\(store.displayName(ref)) · \(store.providerName(ref))", systemImage: store.symbol(for: ref))
                        }
                    }
                }
            }
            Button { router.sheet = .modelPicker } label: {
                Label("Alle Modelle …", systemImage: "square.grid.2x2")
            }
        } label: {
            HStack(spacing: 5) {
                Image(systemName: store.symbol(for: session.model))
                    .font(.system(size: 12, weight: .semibold))
                Text(store.displayName(session.model))
                    .font(Typo.footnoteMedium)
                    .lineLimit(1)
                Image(systemName: "chevron.up.chevron.down")
                    .font(.system(size: 9, weight: .bold))
                    .foregroundStyle(Theme.inkTertiary)
            }
            .foregroundStyle(Theme.inkSecondary)
            .padding(.horizontal, 10)
            .frame(height: 30)
            .background(Theme.ink.opacity(0.05), in: Capsule())
            .frame(maxWidth: 200, alignment: .leading)
            .contentShape(Capsule())
        }
        .accessibilityLabel("Modell: \(store.displayName(session.model))")
    }

    private var reasoningChip: some View {
        Menu {
            Picker("Denken", selection: $session.reasoning) {
                ForEach(ReasoningLevel.allCases, id: \.self) { Text($0.label).tag($0) }
            }
        } label: {
            HStack(spacing: 4) {
                Image(systemName: "lightbulb")
                    .font(.system(size: 11, weight: .semibold))
                Text(session.reasoning.label)
                    .font(Typo.footnoteMedium)
            }
            .foregroundStyle(Theme.accent)
            .padding(.horizontal, 10)
            .frame(height: 30)
            .background(Theme.accentSoft, in: Capsule())
            .contentShape(Capsule())
        }
        .padding(.leading, 4)
        .accessibilityLabel("Denken: \(session.reasoning.label)")
    }

    private enum TrailingMode { case stop, send, mic, recording }
    private var trailingMode: TrailingMode {
        if session.isGenerating { return .stop }
        if canSend { return .send }
        return dictation.isRecording ? .recording : .mic
    }

    /// Ein Knopf, vier Zustände: Diktat → Senden → Stopp (Symbolwechsel statt Springen).
    private var trailingButton: some View {
        let mode = trailingMode
        let symbol: String = {
            switch mode {
            case .stop: return "stop.fill"
            case .send: return "arrow.up"
            case .mic: return "mic"
            case .recording: return "waveform"
            }
        }()
        let filled = mode != .mic
        let fill: Color = mode == .stop ? Theme.ink : (mode == .recording ? Theme.danger : Theme.accent)
        return Button {
            switch mode {
            case .stop:
                session.stop()
                Haptics.soft(store)
            case .send:
                if dictation.isRecording { dictation.stop() }
                sendBounce += 1
                Haptics.tap(store)
                submit()
            case .mic, .recording:
                if !dictation.isRecording { dictationBase = session.draft.isEmpty ? "" : session.draft + " " }
                Task { await dictation.toggle(locale: store.settings.dictationLocale) }
                Haptics.select(store)
            }
        } label: {
            Image(systemName: symbol)
                .font(.system(size: mode == .stop ? 13 : 16, weight: filled ? .bold : .medium))
                .foregroundStyle(filled ? Color.white : Theme.ink)
                .contentTransition(.symbolEffect(.replace))
                .symbolEffect(.variableColor.iterative, isActive: mode == .recording)
                .frame(width: 36, height: 36)
                .background(Circle().fill(filled ? fill : Color.clear))
                .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .keyboardShortcut(mode == .send ? KeyboardShortcut(.return, modifiers: .command) : nil)
        .animation(Theme.quick, value: mode)
        .accessibilityLabel({
            switch mode {
            case .stop: return "Antwort stoppen"
            case .send: return "Senden"
            case .mic: return "Diktieren"
            case .recording: return "Diktat beenden"
            }
        }())
    }

    private var activeSkills: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 6) {
                ForEach(store.skills.filter { session.conversation.activeSkillIDs.contains($0.id) }) { sk in
                    Button { toggleSkill(sk) } label: {
                        HStack(spacing: 5) {
                            Image(systemName: sk.icon).font(.system(size: 11, weight: .semibold))
                            Text(sk.name).font(Typo.footnoteMedium)
                            Image(systemName: "xmark").font(.system(size: 8, weight: .bold)).foregroundStyle(Theme.accent.opacity(0.6))
                        }
                        .foregroundStyle(Theme.accent)
                        .padding(.horizontal, 10)
                        .frame(height: 28)
                        .background(Theme.accentSoft, in: Capsule())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Skill \(sk.name) entfernen")
                }
            }
            .padding(.horizontal, 14)
        }
        .scrollClipDisabled()
    }

    private func toggleSkill(_ sk: Skill) {
        if let i = session.conversation.activeSkillIDs.firstIndex(of: sk.id) {
            session.conversation.activeSkillIDs.remove(at: i)
        } else {
            session.conversation.activeSkillIDs.append(sk.id)
            store.show("Skill „\(sk.name)“ aktiv", symbol: sk.icon)
        }
        if !session.isEmpty { session.persist() }
    }

    private func apply(_ cmd: SlashCommand) {
        Haptics.select(store)
        switch cmd {
        case .image:
            session.draft = ""
            router.sheet = .imageStudio(nil)
        case .skill(let sk):
            session.draft = ""
            toggleSkill(sk)
        case .chain(let c):
            session.draft = ""
            router.sheet = .chainInput(c.id)
        case .newChat:
            session.draft = ""
        }
    }
}

enum SlashCommand: Identifiable {
    case image, newChat
    case skill(Skill)
    case chain(Chain)
    var id: String {
        switch self {
        case .image: return "image"
        case .newChat: return "new"
        case .skill(let s): return "s" + s.id
        case .chain(let c): return "c" + c.id
        }
    }
}

struct SlashCommandList: View {
    var query: String
    var onPick: (SlashCommand) -> Void
    @Environment(AppStore.self) private var store

    private var items: [(SlashCommand, String, String, String)] {
        var out: [(SlashCommand, String, String, String)] = [(.image, "photo.badge.plus", "Bild", "Bild direkt erzeugen")]
        for s in store.skills where s.enabled { out.append((.skill(s), s.icon, s.name, s.summary)) }
        guard !query.isEmpty else { return Array(out.prefix(8)) }
        return Array(out.filter { $0.2.lowercased().contains(query) || $0.3.lowercased().contains(query) }.prefix(8))
    }

    var body: some View {
        if !items.isEmpty {
            VStack(alignment: .leading, spacing: 0) {
                ForEach(items, id: \.0.id) { item in
                    Button { onPick(item.0) } label: {
                        HStack(spacing: 12) {
                            Image(systemName: item.1).foregroundStyle(Theme.accent).frame(width: 22)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(item.2).font(Typo.callout.weight(.semibold)).foregroundStyle(Theme.ink)
                                Text(item.3).font(Typo.caption).foregroundStyle(Theme.inkTertiary).lineLimit(1)
                            }
                            Spacer()
                        }
                        .padding(.horizontal, 14)
                        .padding(.vertical, 9)
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.vertical, 6)
            .glassEffect(.regular, in: .rect(cornerRadius: 20))
        }
    }
}

struct DictationLevel: View {
    var level: Float
    var body: some View {
        HStack(spacing: 3) {
            ForEach(0..<9, id: \.self) { i in
                let h = 4 + CGFloat(level) * 18 * CGFloat([0.4, 0.7, 1, 0.8, 0.5, 0.9, 0.6, 0.75, 0.45][i])
                Capsule().fill(Theme.danger).frame(width: 3, height: h)
            }
        }
        .animation(.easeOut(duration: 0.1), value: level)
        .padding(.horizontal, 10)
        .padding(.vertical, 6)
        .glassEffect(.regular, in: .capsule)
    }
}

struct AttachmentThumb: View {
    var attachment: Attachment
    var removable: Bool
    var onRemove: () -> Void

    var body: some View {
        ZStack(alignment: .topTrailing) {
            Group {
                if attachment.kind == .image {
                    StoredImage(name: attachment.storedName, folder: AppPaths.attachments)
                        .scaledToFill()
                        .frame(width: 60, height: 60)
                        .clipShape(RoundedRectangle(cornerRadius: Theme.radiusS, style: .continuous))
                } else {
                    HStack(spacing: 8) {
                        Image(systemName: attachment.kind == .pdf ? "doc.richtext" : "doc.text")
                            .font(.system(size: 20))
                            .foregroundStyle(Theme.accent)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(attachment.filename).font(Typo.caption.weight(.semibold)).foregroundStyle(Theme.ink).lineLimit(1)
                            Text(detail).font(Typo.caption).foregroundStyle(Theme.inkTertiary)
                        }
                    }
                    .padding(.horizontal, 10)
                    .frame(width: 180, height: 60, alignment: .leading)
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusS, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: Theme.radiusS, style: .continuous).strokeBorder(Theme.hairline, lineWidth: 0.75))
                }
            }
            if removable {
                Button(action: onRemove) {
                    Image(systemName: "xmark")
                        .font(.system(size: 9, weight: .bold))
                        .foregroundStyle(.white)
                        .frame(width: 20, height: 20)
                        .background(Theme.ink.opacity(0.75), in: Circle())
                }
                .buttonStyle(.plain)
                .offset(x: 6, y: -6)
                .accessibilityLabel("Anhang entfernen")
            }
        }
        .environment(\.layoutDirection, .leftToRight)
    }

    private var detail: String {
        var parts = [Fmt.bytes(attachment.byteSize)]
        if let p = attachment.pageCount { parts.append("\(p) S.") }
        return parts.joined(separator: " · ")
    }
}
