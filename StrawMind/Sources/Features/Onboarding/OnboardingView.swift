import SwiftUI

/// Erster Start: drei Seiten (Chat, Erstellen, Agent) und die Wahl des Designs.
struct OnboardingView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var page = 0

    private let pages: [(symbol: String, title: String, text: String)] = [
        ("bubble.left.and.text.bubble.right.fill", "Frag einfach", "StrawMind antwortet, rechnet exakt nach, recherchiert mit Quellen und erklärt so einfach oder ausführlich, wie du willst."),
        ("wand.and.sparkles", "Erschaffe Dinge", "Bilder, Präsentationen, Web-Apps, Podcasts, Dokumente und Tabellen – direkt aus dem Gespräch."),
        ("brain.head.profile", "Gib Arbeit ab", "Der Agent übernimmt große Aufgaben und arbeitet selbstständig weiter – auch stundenlang, wenn die App geschlossen ist."),
    ]

    var body: some View {
        ZStack {
            StyleBackground()
            VStack(spacing: 0) {
                TabView(selection: $page) {
                    ForEach(pages.indices, id: \.self) { i in
                        pageView(pages[i]).tag(i)
                    }
                    DesignPickerPage().tag(pages.count)
                }
                .tabViewStyle(.page(indexDisplayMode: .always))

                GlassEffectContainer {
                    HStack(spacing: Space.m) {
                        if page < pages.count {
                            Button("Überspringen") { withAnimation(.smooth) { page = pages.count } }
                                .buttonStyle(.glass)
                                .controlSize(.large)
                        }
                        Button {
                            if page < pages.count { withAnimation(.smooth) { page += 1 } } else { app.onboardingDone = true }
                        } label: {
                            Text(page < pages.count ? "Weiter" : "Los geht’s").frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.glassProminent)
                        .controlSize(.large)
                        .tint(kit.accent)
                    }
                }
                .padding(.horizontal, Space.xl)
                .padding(.bottom, Space.l)
            }
        }
    }

    private func pageView(_ p: (symbol: String, title: String, text: String)) -> some View {
        VStack(spacing: Space.xl) {
            Spacer()
            StrawLogo(size: 92, animated: true)
            Image(systemName: p.symbol)
                .font(.system(size: 44, weight: .semibold))
                .foregroundStyle(kit.gradient)
                .symbolEffect(.bounce, value: page)
            Text(p.title).strawTitle(.largeTitle)
            Text(p.text)
                .font(.title3)
                .multilineTextAlignment(.center)
                .foregroundStyle(kit.secondaryText)
                .padding(.horizontal, Space.xl)
            Spacer()
            Spacer()
        }
        .readableWidth(560)
    }
}

/// Auswahl der vier Designs mit Live-Vorschau.
struct DesignPickerPage: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.l) {
                Text("Wähle dein Design").strawTitle(.largeTitle)
                Text("Du kannst es jederzeit in den Einstellungen ändern.").foregroundStyle(kit.secondaryText)
                DesignGrid()
            }
            .padding(Space.xl)
            .readableWidth(720)
        }
    }
}

/// Raster der vier Designs (Einführung und Einstellungen).
struct DesignGrid: View {
    @Environment(AppModel.self) private var app
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: Space.m)], spacing: Space.m) {
            ForEach(DesignStyle.allCases) { style in
                Button {
                    app.setDesign(style)
                } label: {
                    let preview = previewScheme(for: style)
                    DesignPreviewCard(style: style, selected: app.design == style)
                        .environment(\.kit, StyleKit(design: style, theme: app.theme, scheme: preview))
                        .environment(\.colorScheme, preview)
                }
                .buttonStyle(.plain)
                .sensoryFeedback(.selection, trigger: app.design)
            }
        }
    }

    /// Jedes Design so zeigen, wie es nach dem Umschalten aussähe (Aurora ist immer dunkel; die anderen folgen der Darstellung).
    private func previewScheme(for style: DesignStyle) -> ColorScheme {
        if style == .aurora { return .dark }
        if let fixed = app.appearance.scheme { return fixed }
        return app.design == .aurora ? .light : scheme
    }
}

/// Mini-Vorschau eines Designs: Hintergrund, Nachricht, Glasleiste.
struct DesignPreviewCard: View {
    @Environment(\.kit) private var kit
    var style: DesignStyle
    var selected: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            ZStack {
                StyleBackground().clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Spacer()
                        Text("Hallo!")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(kit.onAccent)
                            .padding(.horizontal, 10).padding(.vertical, 6)
                            .background(kit.gradient, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    }
                    Text("Wie kann ich helfen?")
                        .font(.caption)
                        .padding(.horizontal, 10).padding(.vertical, 6)
                        .background(kit.aiBubble ? kit.cardFill : .clear, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                    Spacer(minLength: 0)
                    HStack(spacing: 6) {
                        Image(systemName: "plus").font(.caption2.weight(.bold)).frame(width: 22, height: 22).strawGlass(in: Circle())
                        Text("Frag StrawMind …").font(.caption2).foregroundStyle(.secondary).frame(maxWidth: .infinity, alignment: .leading)
                            .padding(.horizontal, 8).frame(height: 22).strawGlass(in: Capsule())
                    }
                }
                .padding(10)
                .foregroundStyle(kit.design == .aurora ? .white : .primary)
            }
            .frame(height: 150)
            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(selected ? kit.accent : .clear, lineWidth: 2.5))

            HStack(spacing: 6) {
                Image(systemName: style.symbol).foregroundStyle(kit.accent)
                Text(style.title).font(.headline).fontDesign(kit.titleDesign)
                Spacer()
                if selected { Image(systemName: "checkmark.circle.fill").foregroundStyle(kit.accent) }
            }
            Text(style.subtitle).font(.caption).foregroundStyle(.secondary).lineLimit(3, reservesSpace: true)
        }
        .padding(10)
        .background(Color(uiColor: .secondarySystemBackground).opacity(0.6), in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        .environment(\.colorScheme, kit.scheme)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

/// Einwilligung zur Datenverarbeitung durch KI (Pflicht vor der ersten Nachricht).
struct ConsentView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        ZStack {
            StyleBackground()
            ScrollView {
                VStack(alignment: .leading, spacing: Space.l) {
                    StrawLogo(size: 64)
                    Text("Bevor es losgeht").strawTitle(.largeTitle)
                    Text("StrawMind schickt deine Nachrichten, Anhänge und Aufgaben an KI-Modelle verschiedener Anbieter (z. B. Anthropic, Google, OpenAI), um Antworten zu erzeugen. Die Anbieter nutzen die Daten nicht für eigene Zwecke.")
                    VStack(alignment: .leading, spacing: Space.m) {
                        point("lock.shield", "Deine Inhalte liegen in deinem Konto. Du kannst sie jederzeit exportieren oder löschen.")
                        point("brain.head.profile", "Der Agent arbeitet nur an Aufgaben, die du ihm gibst, und schreibt E-Mails nur an dich.")
                        point("exclamationmark.bubble", "KI kann Fehler machen. Prüfe wichtige Angaben, besonders bei Gesundheit, Recht und Geld.")
                        point("hand.raised", "Du kannst die Einwilligung in den Einstellungen widerrufen.")
                    }
                    .strawCard()
                    Link("Datenschutzerklärung lesen", destination: API.baseURL.appendingPathComponent("datenschutz"))
                    if let error { Banner(kind: .error, text: error) }
                    Button {
                        Task {
                            busy = true
                            do { try await app.giveConsent() } catch { self.error = error.localizedDescription }
                            busy = false
                        }
                    } label: {
                        HStack { if busy { ProgressView() }; Text("Einverstanden") }.frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.glassProminent)
                    .controlSize(.large)
                    .tint(kit.accent)
                    .disabled(busy)
                    Button("Abmelden", role: .destructive) { app.signOut() }
                        .frame(maxWidth: .infinity)
                }
                .padding(Space.xl)
                .readableWidth(600)
            }
        }
    }

    private func point(_ symbol: String, _ text: String) -> some View {
        HStack(alignment: .top, spacing: Space.m) {
            Image(systemName: symbol).foregroundStyle(kit.accent).frame(width: 24)
            Text(text).font(.subheadline)
        }
    }
}
