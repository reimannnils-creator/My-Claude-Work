// ImageViews.swift – Bildergalerie und Bild-Studio (direkt Bilder erzeugen, Prompt verbessern lassen).

import SwiftUI

struct GalleryView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @Environment(\.isSheetRoot) private var isSheetRoot
    @State private var viewer: GeneratedImage?
    @State private var studio = false
    @Namespace private var zoom
    private let columns = [GridItem(.adaptive(minimum: 150, maximum: 260), spacing: 12)]

    var body: some View {
        ScrollView {
            if store.images.isEmpty {
                ContentUnavailableView {
                    VStack(spacing: 14) {
                        Illustration(kind: .gallery).frame(maxWidth: 260)
                        Text("Noch keine Bilder")
                    }
                } description: {
                    Text("Bitte im Chat um ein Bild – zum Beispiel „Zeichne einen Leuchtturm im Abendlicht“ – oder öffne das Bild-Studio.")
                } actions: {
                    Button("Bild erzeugen") { studio = true }
                        .buttonStyle(.glassProminent)
                        .tint(Theme.accent)
                }
                .padding(.top, 60)
            } else {
                LazyVGrid(columns: columns, spacing: 12) {
                    ForEach(store.images) { g in
                        Button { viewer = g } label: {
                            Color.clear
                                .aspectRatio(1, contentMode: .fit)
                                .overlay { StoredImage(name: g.storedName).scaledToFill() }
                                .clipShape(RoundedRectangle(cornerRadius: Theme.radiusS, style: .continuous))
                                .contentShape(RoundedRectangle(cornerRadius: Theme.radiusS, style: .continuous))
                                .matchedTransitionSource(id: g.id, in: zoom)
                        }
                        .buttonStyle(.plain)
                        .contextMenu {
                            Button { copy(g.prompt) } label: { Label("Prompt kopieren", systemImage: "doc.on.doc") }
                            Button(role: .destructive) { store.deleteImage(g.id) } label: { Label("Löschen", systemImage: "trash") }
                        }
                        .accessibilityLabel(g.prompt)
                    }
                }
                .padding(20)
            }
        }
        .background(AppBackground())
        .navigationTitle("Bilder")
        .toolbar {
            SheetCloseToolbar(dismiss: dismiss, isRoot: isSheetRoot)
            ToolbarItem(placement: .primaryAction) {
                Button { studio = true } label: { Image(systemName: "plus") }.accessibilityLabel("Bild erzeugen")
            }
        }
        .fullScreenCover(item: $viewer) { g in
            ImageViewer(image: g)
                .navigationTransition(.zoom(sourceID: g.id, in: zoom))
        }
        .sheet(isPresented: $studio) { NavigationStack { ImageStudioView(initialPrompt: "").environment(\.isSheetRoot, true) } }
    }
}

struct ImageStudioView: View {
    var initialPrompt: String
    @Environment(AppStore.self) private var store
    @Environment(SessionManager.self) private var sessions
    @Environment(\.dismiss) private var dismiss
    @Environment(\.isSheetRoot) private var isSheetRoot
    @State private var prompt = ""
    @State private var aspect: ImageAspect = .square
    @State private var style = "illustration"
    @State private var engine: ImageEngine = .apple
    @State private var working = false
    @State private var status = ""
    @State private var results: [GeneratedImage] = []
    @State private var error: String?
    @State private var enhance = true
    @State private var viewer: GeneratedImage?
    @FocusState private var focused: Bool

    @State private var startedAt = Date()
    @State private var justFinished = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                if results.isEmpty && !working {
                    Illustration(kind: .images)
                        .frame(maxWidth: 240)
                        .frame(maxWidth: .infinity)
                        .padding(.bottom, -6)
                        .transition(.opacity)
                }
                TextField("Beschreibe dein Bild – Motiv, Stimmung, Licht …", text: $prompt, axis: .vertical)
                    .lineLimit(3...10)
                    .focused($focused)
                    .font(Typo.body)
                    .padding(16)
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusL, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: Theme.radiusL, style: .continuous).strokeBorder(Theme.hairline, lineWidth: 0.75))

                // nur Bildmodelle, die hier wirklich funktionieren (Apple verfügbar bzw. Schlüssel vorhanden)
                if readyEngines.isEmpty {
                    noEngineHint
                } else {
                    option("Bildmodell") {
                        ForEach(readyEngines) { e in
                            ChoiceChip(title: e.shortName, symbol: e.symbol, selected: engine == e) {
                                withAnimation(Theme.quick) { engine = e }
                            }
                        }
                    }
                }
                if engine == .apple {
                    option("Stil") {
                        ForEach(AppleImageStyles.all, id: \.id) { st in
                            ChoiceChip(title: st.label, symbol: nil, selected: style == st.id) {
                                withAnimation(Theme.quick) { style = st.id }
                            }
                        }
                    }
                } else {
                    option("Format") {
                        ForEach(ImageAspect.allCases, id: \.self) { a in
                            ChoiceChip(title: a == .square ? "Quadrat" : (a == .portrait ? "Hoch" : "Quer"), symbol: a.symbol, selected: aspect == a) {
                                withAnimation(Theme.quick) { aspect = a }
                            }
                        }
                    }
                }
                Toggle(isOn: $enhance) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Prompt verbessern").font(Typo.body)
                        Text("Ein Sprachmodell formuliert deine Idee zuerst aus.").font(Typo.footnote).foregroundStyle(Theme.inkTertiary)
                    }
                }
                .tint(Theme.accent)

                Button {
                    Task { await generate() }
                } label: {
                    HStack(spacing: 8) {
                        if working { ProgressView().tint(.white) }
                        Text(working ? status : "Bild erzeugen").fontWeight(.semibold)
                    }
                    .frame(maxWidth: .infinity)
                }
                .buttonStyle(.glassProminent)
                .tint(Theme.accent)
                .controlSize(.large)
                .disabled(prompt.trimmingCharacters(in: .whitespaces).isEmpty || working || readyEngines.isEmpty)

                if let error {
                    Label(error, systemImage: "exclamationmark.triangle.fill")
                        .font(Typo.callout)
                        .foregroundStyle(Theme.ink)
                        .padding(14)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Theme.warningTint, in: RoundedRectangle(cornerRadius: Theme.radiusS, style: .continuous))
                }
                if !working, !results.isEmpty, justFinished {
                    HStack(spacing: 10) {
                        Jelly(size: 24, mood: .happy)
                        Text("Fertig – tippe aufs Bild für die Vollansicht.")
                            .font(Typo.subhead)
                            .foregroundStyle(Theme.inkSecondary)
                    }
                    .transition(.opacity.combined(with: .move(edge: .top)))
                }
                if working {
                    ImageLoadingCard(ratio: engine == .apple ? 1 : aspect.widthOverHeight, startedAt: startedAt, label: status)
                        .frame(maxWidth: .infinity)
                        .transition(.opacity)
                }
                ForEach(results) { g in
                    VStack(alignment: .leading, spacing: 10) {
                        Button { viewer = g } label: {
                            StoredImage(name: g.storedName)
                                .aspectRatio(g.width > 0 && g.height > 0 ? CGFloat(g.width) / CGFloat(g.height) : 1, contentMode: .fit)
                                .clipShape(RoundedRectangle(cornerRadius: Theme.radiusL, style: .continuous))
                                .softShadow()
                        }
                        .buttonStyle(.plain)
                        HStack(spacing: 10) {
                            Button { insertIntoChat(g) } label: { Label("In den Chat", systemImage: "arrow.turn.down.left") }
                                .buttonStyle(.glass)
                            ShareLink(item: AppPaths.images.appendingPathComponent(g.storedName)) {
                                Image(systemName: "square.and.arrow.up")
                            }
                            .buttonStyle(.glass)
                            .accessibilityLabel("Teilen")
                            Spacer()
                            Text(g.provider).font(Typo.caption).foregroundStyle(Theme.inkTertiary).lineLimit(1)
                        }
                    }
                    .transition(.scale(scale: 0.97).combined(with: .opacity))
                }
            }
            .padding(20)
            .readableWidth()
        }
        .background(AppBackground())
        .navigationTitle("Bild-Studio")
        .navigationBarTitleDisplayMode(.large)
        .toolbar { SheetCloseToolbar(dismiss: dismiss, isRoot: isSheetRoot) }
        .fullScreenCover(item: $viewer) { g in ImageViewer(image: g) }
        .animation(Theme.spring, value: working)
        .onAppear {
            prompt = initialPrompt
            engine = store.settings.imageEngine
            if !readyEngines.contains(engine), let e = readyEngines.first { engine = e }
            style = store.settings.appleImageStyle
            enhance = store.settings.enhanceImagePrompts
            if prompt.isEmpty { focused = true }
        }
    }

    private func option<C: View>(_ title: String, @ViewBuilder _ chips: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            SectionLabel(text: title)
            // umbrechen statt seitlich scrollen: nichts wird am Rand abgeschnitten
            FlowLayout(spacing: 8, lineSpacing: 8) { chips() }
        }
    }

    private var readyEngines: [ImageEngine] {
        ImageEngine.allCases.filter { e in
            switch e {
            case .apple: return ImageGenerator.appleAvailable
            case .openai: return store.firstProvider(of: .openai) != nil
            case .gemini: return store.firstProvider(of: .gemini) != nil
            case .xai: return store.firstProvider(of: .xai) != nil
            case .openrouter: return store.firstProvider(of: .openrouter) != nil
            }
        }
    }

    /// Kein Bildmodell nutzbar: kurz erklären und direkt zu den Anbietern führen.
    private var noEngineHint: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Noch kein Bildmodell bereit")
                .font(Typo.body.weight(.semibold))
                .foregroundStyle(Theme.ink)
            Text("Image Playground gibt es nur mit Apple Intelligence. Alternativ einen Schlüssel für OpenAI, Gemini, Grok oder OpenRouter hinzufügen.")
                .font(Typo.footnote)
                .foregroundStyle(Theme.inkSecondary)
                .fixedSize(horizontal: false, vertical: true)
            NavigationLink { ProvidersView().environment(\.isSheetRoot, false) } label: {
                Text("Schlüssel hinzufügen").font(Typo.subhead.weight(.semibold))
            }
            .tint(Theme.accent)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusL, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Theme.radiusL, style: .continuous).strokeBorder(Theme.hairline, lineWidth: 0.75))
    }

    private func generate() async {
        startedAt = Date()
        working = true
        error = nil
        defer { working = false }
        var finalPrompt = prompt
        if enhance, let m = Backends.resolve(hint: .fast, current: sessions.current.model, store: store) {
            status = "Verbessere Prompt …"
            let styleNote = engine == .apple ? "Zielmodell: Apple Image Playground (kurze, klare Beschreibung, keine realen Personen)." : "Zielmodell: \(engine.displayName)."
            if let raw = try? await Backends.complete(model: m, system: Prompts.imageEnhancer, user: "\(styleNote)\nIdee: \(prompt)", store: store, maxTokens: 400, temperature: 0.7),
               let s = raw.firstIndex(of: "{"), let e = raw.lastIndex(of: "}"),
               let j = JSONValue.parse(String(raw[s...e])), let p = j["prompt"]?.string, !p.isEmpty {
                finalPrompt = p
            }
        }
        status = "Erzeuge Bild …"
        let tb = ToolBox(store: store)
        let previous = store.settings.imageEngine
        store.settings.imageEngine = engine
        let (p, key, model) = tb.imageBackend()
        store.settings.imageEngine = previous
        do {
            let r = try await ImageGenerator.generate(ImageRequest(prompt: finalPrompt, style: engine == .apple ? style : nil, aspect: aspect),
                                                      engine: engine, provider: p, apiKey: key, model: model)
            let g = store.saveImage(r, prompt: finalPrompt, provider: engine.displayName, style: engine == .apple ? style : nil, conversationID: nil)
            withAnimation(Theme.spring) { results.insert(g, at: 0); justFinished = true }
            Task {
                try? await Task.sleep(nanoseconds: 4_000_000_000)
                withAnimation(Theme.gentle) { justFinished = false }
            }
            if let note = r.note { store.show(note, symbol: "info.circle.fill") }
            Haptics.success(store)
        } catch {
            self.error = error.localizedDescription
            Haptics.error(store)
        }
    }

    private func insertIntoChat(_ g: GeneratedImage) {
        let s = sessions.current
        if s.conversation.model == nil { s.conversation.model = store.effectiveDefaultModel }
        s.conversation.messages.append(Message(role: .user, text: "Bild erzeugen: \(prompt)"))
        s.conversation.messages.append(Message(role: .assistant, text: "", imageIDs: [g.id], modelLabel: g.provider))
        if !s.conversation.titleGenerated {
            s.conversation.title = ChatSession.heuristicTitle(prompt)
            s.conversation.titleGenerated = true
        }
        s.persist()
        dismiss()
    }
}

/// Auswahl-Kapsel (Bildmodell, Format, Stil): gewählt = helles Navy, sonst Weiß mit Haarlinie.
struct ChoiceChip: View {
    var title: String
    var symbol: String?
    var selected: Bool
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                if let symbol { Image(systemName: symbol).font(.system(size: 13, weight: .medium)) }
                Text(title).font(Typo.subhead.weight(.medium))
            }
            .foregroundStyle(selected ? Theme.accent : Theme.ink)
            .padding(.horizontal, 14)
            .frame(height: 36)
            .background(Capsule().fill(selected ? Theme.accentSoft : Theme.surface))
            .overlay(Capsule().strokeBorder(selected ? Theme.accentLine : Theme.hairline, lineWidth: 0.75))
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
        .sensoryFeedback(.selection, trigger: selected)
    }
}
