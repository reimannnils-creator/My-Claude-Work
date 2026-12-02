import SwiftUI

/// Erster Start: drei kurze Seiten (Chat, Erstellen, Agent).
struct OnboardingView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var page = 0

    private let pages: [(symbol: String, title: String, text: String)] = [
        ("bubble.left", "Frag einfach", "StrawMind antwortet, rechnet exakt nach, recherchiert mit Quellen und erklärt so einfach oder ausführlich, wie du willst."),
        ("wand.and.sparkles", "Erschaffe Dinge", "Bilder, Präsentationen, Web-Apps, Podcasts, Dokumente und Tabellen – direkt aus dem Gespräch."),
        ("brain.head.profile", "Gib Arbeit ab", "Der Agent übernimmt große Aufgaben und arbeitet selbstständig weiter – auch stundenlang, wenn die App geschlossen ist."),
    ]

    var body: some View {
        ZStack {
            StyleBackground(glow: true)
            VStack(spacing: Space.l) {
                TabView(selection: $page) {
                    ForEach(pages.indices, id: \.self) { i in
                        pageView(pages[i]).tag(i)
                    }
                }
                .tabViewStyle(.page(indexDisplayMode: .never))

                HStack(spacing: 8) {
                    ForEach(pages.indices, id: \.self) { i in
                        Capsule()
                            .fill(i == page ? AnyShapeStyle(kit.gradient) : AnyShapeStyle(Brand.line))
                            .frame(width: i == page ? 22 : 8, height: 8)
                    }
                }
                .animation(.smooth, value: page)

                GlassEffectContainer {
                    HStack(spacing: Space.m) {
                        if page < pages.count - 1 {
                            Button("Überspringen") { app.onboardingDone = true }
                                .buttonStyle(.glass)
                                .controlSize(.large)
                        }
                        Button {
                            if page < pages.count - 1 { withAnimation(.smooth) { page += 1 } } else { app.onboardingDone = true }
                        } label: {
                            Text(page < pages.count - 1 ? "Weiter" : "Los geht’s").frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.glassProminent)
                        .controlSize(.large)
                        .tint(kit.accent)
                    }
                }
                .padding(.horizontal, Space.xl)
                .padding(.bottom, Space.l)
                .readableWidth(560)
            }
        }
    }

    private func pageView(_ p: (symbol: String, title: String, text: String)) -> some View {
        VStack(spacing: Space.xl) {
            Spacer()
            BrandLogoMark().frame(width: 190)
            Image(systemName: p.symbol)
                .font(.system(size: 40, weight: .ultraLight))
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

/// Einwilligung zur Datenverarbeitung durch KI (Pflicht vor der ersten Nachricht).
struct ConsentView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        ZStack {
            StyleBackground(glow: true)
            ScrollView {
                VStack(alignment: .leading, spacing: Space.l) {
                    BrandLogoMark().frame(width: 150).padding(.top, Space.xl)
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
                    Button("Abmelden") { app.signOut() }
                        .foregroundStyle(Brand.berry)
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
