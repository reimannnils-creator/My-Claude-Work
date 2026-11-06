// ImageViews.swift – Bildergalerie und Bild-Studio (direkt Bilder erzeugen, Prompt verbessern lassen).

import SwiftUI

struct GalleryView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var viewer: GeneratedImage?
    @State private var studio = false
    @Namespace private var zoom
    private let columns = [GridItem(.adaptive(minimum: 110), spacing: 6)]

    var body: some View {
        ScrollView {
            if store.images.isEmpty {
                EmptyStateView(symbol: "photo.on.rectangle.angled", title: "Noch keine Bilder",
                               message: "Bitte im Chat um ein Bild oder öffne das Bild-Studio.",
                               actionTitle: "Bild erzeugen") { studio = true }
                    .padding(.top, 60)
            } else {
                LazyVGrid(columns: columns, spacing: 6) {
                    ForEach(store.images) { g in
                        Button { viewer = g } label: {
                            Color.clear
                                .aspectRatio(1, contentMode: .fit)
                                .overlay { StoredImage(name: g.storedName).scaledToFill() }
                                .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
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
                .padding(8)
            }
        }
        .background(AppBackground())
        .navigationTitle("Bilder")
        .toolbar {
            ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } }
            ToolbarItem(placement: .primaryAction) {
                Button { studio = true } label: { Image(systemName: "plus") }.accessibilityLabel("Bild erzeugen")
            }
        }
        .fullScreenCover(item: $viewer) { g in
            ImageViewer(image: g)
                .navigationTransition(.zoom(sourceID: g.id, in: zoom))
        }
        .sheet(isPresented: $studio) { NavigationStack { ImageStudioView(initialPrompt: "") } }
    }
}

struct ImageStudioView: View {
    var initialPrompt: String
    @Environment(AppStore.self) private var store
    @Environment(SessionManager.self) private var sessions
    @Environment(\.dismiss) private var dismiss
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

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                TextField("Beschreibe dein Bild …", text: $prompt, axis: .vertical)
                    .lineLimit(3...10)
                    .focused($focused)
                    .font(Typo.body)
                    .padding(16)
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusL, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: Theme.radiusL, style: .continuous).strokeBorder(Theme.hairline, lineWidth: 0.75))

                VStack(alignment: .leading, spacing: 10) {
                    SectionLabel(text: "Bildmodell")
                    Picker("Bildmodell", selection: $engine) {
                        ForEach(ImageEngine.allCases) { Text($0 == .apple ? "Gerät" : $0.displayName).tag($0) }
                    }
                    .pickerStyle(.segmented)
                }
                if engine == .apple {
                    VStack(alignment: .leading, spacing: 10) {
                        SectionLabel(text: "Stil")
                        Picker("Stil", selection: $style) {
                            ForEach(AppleImageStyles.all, id: \.id) { Text($0.label).tag($0.id) }
                        }
                        .pickerStyle(.segmented)
                    }
                } else {
                    VStack(alignment: .leading, spacing: 10) {
                        SectionLabel(text: "Format")
                        Picker("Format", selection: $aspect) {
                            ForEach(ImageAspect.allCases, id: \.self) { Text($0.label).tag($0) }
                        }
                        .pickerStyle(.segmented)
                    }
                }
                Toggle("Prompt mit KI verbessern", isOn: $enhance)
                    .font(Typo.callout)

                Button {
                    Task { await generate() }
                } label: {
                    HStack {
                        if working { ProgressView().tint(.white) }
                        Text(working ? status : "Erzeugen").fontWeight(.semibold)
                    }
                    .frame(maxWidth: .infinity)
                }
                .buttonStyle(.glassProminent)
                .tint(Theme.accent)
                .controlSize(.large)
                .disabled(prompt.trimmingCharacters(in: .whitespaces).isEmpty || working)

                if let error {
                    Text(error).font(Typo.callout).foregroundStyle(Theme.danger)
                }
                ForEach(results) { g in
                    VStack(alignment: .leading, spacing: 8) {
                        Button { viewer = g } label: {
                            StoredImage(name: g.storedName)
                                .aspectRatio(g.width > 0 && g.height > 0 ? CGFloat(g.width) / CGFloat(g.height) : 1, contentMode: .fit)
                                .clipShape(RoundedRectangle(cornerRadius: Theme.radiusL, style: .continuous))
                                .shadow(color: .black.opacity(0.08), radius: 16, y: 8)
                        }
                        .buttonStyle(.plain)
                        HStack {
                            Button { insertIntoChat(g) } label: { Label("In den Chat", systemImage: "bubble.left.and.text.bubble.right") }
                                .buttonStyle(.glass)
                            Spacer()
                            Text(g.provider).font(Typo.caption).foregroundStyle(Theme.inkTertiary)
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
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } } }
        .fullScreenCover(item: $viewer) { g in ImageViewer(image: g) }
        .onAppear {
            prompt = initialPrompt
            engine = store.settings.imageEngine
            style = store.settings.appleImageStyle
            enhance = store.settings.enhanceImagePrompts
            if prompt.isEmpty { focused = true }
        }
    }

    private func generate() async {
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
            withAnimation(Theme.spring) { results.insert(g, at: 0) }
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
