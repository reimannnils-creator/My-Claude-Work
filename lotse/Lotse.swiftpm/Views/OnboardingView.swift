// OnboardingView.swift – erster Start: Durchklick-Einführung mit Grafiken (4 Seiten),
// danach Startwahl (Gerät / lokales Modell / eigener Schlüssel) und Name.

import SwiftUI

/// Eine Seite der Einführung.
struct IntroPage: Identifiable {
    let id: Int
    let art: ArtKind
    let title: String
    let text: String
}

enum IntroContent {
    static let pages: [IntroPage] = [
        IntroPage(id: 0, art: .welcome, title: "Hallo, ich bin Lotse",
                  text: "Dein ruhiger KI-Begleiter. Frag mich einfach alles."),
        IntroPage(id: 1, art: .privacy, title: "Privat zuerst",
                  text: "Modelle auf dem Gerät arbeiten ohne Internet. Nur wenn du ein Cloud-Modell wählst, geht deine Nachricht an diesen Anbieter – Lotse selbst hat keinen Server."),
        IntroPage(id: 2, art: .models, title: "Deine KI, deine Regeln",
                  text: "Apple, lokal oder dein eigener Schlüssel – du bestimmst, welches Modell antwortet."),
        IntroPage(id: 3, art: .images, title: "Bilder auf Zuruf",
                  text: "Bitte um ein Bild – Lotse malt es direkt im Chat und merkt sich, was dir wichtig ist.")
    ]
}

struct OnboardingView: View {
    @Environment(AppStore.self) private var store
    @Environment(AppRouter.self) private var router
    @Environment(SessionManager.self) private var sessions
    @State private var page = 0
    @State private var name = ""
    @FocusState private var nameFocused: Bool
    @Environment(\.horizontalSizeClass) private var sizeClass

    private var introCount: Int { IntroContent.pages.count }
    private var totalCount: Int { introCount + 1 }
    private var isIntro: Bool { page < introCount }

    var body: some View {
        ZStack {
            AppBackground()
            VStack(spacing: 0) {
                topBar
                TabView(selection: $page) {
                    ForEach(IntroContent.pages) { p in
                        IntroPageView(page: p, active: page == p.id)
                            .tag(p.id)
                    }
                    personal.tag(introCount)
                }
                .tabViewStyle(.page(indexDisplayMode: .never))
                footer
            }
        }
        .sensoryFeedback(.selection, trigger: page)
        .onAppear {
            name = store.settings.userName
            if let s = DemoMode.screen, s.hasPrefix("onboarding"), let n = Int(s.dropFirst("onboarding".count)) {
                page = min(max(0, n), totalCount - 1)
            }
        }
    }

    // MARK: Kopfzeile

    private var topBar: some View {
        HStack {
            Spacer()
            if isIntro {
                Button("Überspringen") {
                    withAnimation(Theme.spring) { page = introCount }
                }
                .font(Typo.subhead.weight(.medium))
                .foregroundStyle(Theme.inkSecondary)
                .padding(.horizontal, 20)
                .frame(height: 44)
                .transition(.opacity)
            }
        }
        .frame(height: 44)
        .animation(Theme.quick, value: isIntro)
    }

    // MARK: Name

    private var personal: some View {
        GeometryReader { geo in
            ScrollView {
                VStack(spacing: 16) {
                    ZStack {
                        ArtBlobShape(radii: [1.0, 0.95, 0.99, 0.93, 1.0, 0.96, 0.98, 0.94])
                            .fill(ArtStyle.backdrop)
                            .frame(width: 168, height: 150)
                        Jelly(size: 84, mood: name.trimmingCharacters(in: .whitespaces).isEmpty ? .idle : .happy)
                    }
                    .padding(.bottom, 8)
                    Text("Wie darf ich dich nennen?")
                        .font(Font.system(sizeClass == .regular ? .largeTitle : .title, design: .serif, weight: .medium))
                        .foregroundStyle(Theme.ink)
                        .multilineTextAlignment(.center)
                    Text("Damit Lotse dich persönlich begrüßt. Optional.")
                        .font(Typo.subhead)
                        .foregroundStyle(Theme.inkSecondary)
                    TextField("Vorname", text: $name)
                        .font(.title3)
                        .multilineTextAlignment(.center)
                        .textContentType(.givenName)
                        .submitLabel(.done)
                        .focused($nameFocused)
                        .onSubmit { finish() }
                        .padding(.vertical, 14)
                        .padding(.horizontal, 16)
                        .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusL, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: Theme.radiusL, style: .continuous).strokeBorder(Theme.hairline, lineWidth: 0.75))
                        .frame(maxWidth: 360)
                        .padding(.top, 8)
                    VStack(spacing: 10) {
                        Text("Oder gleich ausprobieren")
                            .font(Typo.footnote)
                            .foregroundStyle(Theme.inkTertiary)
                        FlowLayout(spacing: 8, lineSpacing: 8, centered: true) {
                            ForEach(starters, id: \.0) { s in
                                Button {
                                    finish(draft: s.2)
                                } label: {
                                    Label(s.0, systemImage: s.1)
                                        .font(Typo.subhead.weight(.medium))
                                        .labelStyle(StarterLabelStyle())
                                }
                                .buttonStyle(StarterStyle())
                            }
                        }
                        .frame(maxWidth: sizeClass == .regular ? 560 : 360)
                    }
                    .padding(.top, 20)
                }
                .padding(.horizontal, 24)
                .padding(.vertical, 24)
                .frame(maxWidth: .infinity, minHeight: geo.size.height)
                .readableWidth()
            }
            .scrollBounceBehavior(.basedOnSize)
            .scrollDismissesKeyboard(.interactively)
        }
    }

    // MARK: Fußzeile

    private var footer: some View {
        VStack(spacing: 18) {
            PageDots(count: totalCount, current: page)
            Button {
                advance()
            } label: {
                Text(buttonTitle)
                    .font(.headline)
                    .frame(maxWidth: .infinity)
                    .frame(height: 30)
                    .contentTransition(.opacity)
            }
            .buttonStyle(.glassProminent)
            .tint(Theme.accent)
            .controlSize(.large)
            .frame(maxWidth: sizeClass == .regular ? 420 : .infinity)
            .animation(Theme.quick, value: buttonTitle)
        }
        .padding(.horizontal, 24)
        .padding(.bottom, 14)
        .padding(.top, 8)
        .readableWidth()
    }

    private let starters: [(String, String, String)] = [
        ("Bild erzeugen", "photo", "Erzeuge ein Bild: ein Leuchtturm im Abendlicht"),
        ("E-Mail schreiben", "envelope", "Schreib eine freundliche, klare E-Mail an "),
        ("Ideen sammeln", "lightbulb", "Sammle zehn originelle Ideen für ")
    ]

    private var buttonTitle: String {
        page < totalCount - 1 ? "Weiter" : "Los geht’s"
    }

    private func advance() {
        if page < totalCount - 1 {
            withAnimation(Theme.spring) { page += 1 }
        } else {
            finish()
        }
    }

    /// Fertig: gute Voreinstellung wählen (Apple auf dem Gerät, wenn vorhanden) und ab in den Chat.
    /// Fehlt ein Modell, zeigt der leere Chat danach die Einrichtung (lokal laden oder Schlüssel).
    private func finish(draft: String? = nil) {
        store.settings.userName = name.trimmingCharacters(in: .whitespaces)
        if store.settings.defaultModel == nil, AppleIntelligence.isAvailable { store.settings.defaultModel = .apple }
        if let draft { sessions.current.draft = draft }
        store.settings.onboardingDone = true
        Haptics.success(store)
    }
}

/// Eine Seite der Einführung: große Grafik, Titel, ein bis zwei Zeilen Text.
struct IntroPageView: View {
    var page: IntroPage
    var active: Bool
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.horizontalSizeClass) private var sizeClass

    var body: some View {
        GeometryReader { geo in
            VStack(spacing: 0) {
                Spacer(minLength: 0)
                Illustration(kind: page.art, animated: active)
                    .frame(maxWidth: min(geo.size.width - 24, sizeClass == .regular ? 700 : 520))
                    .scaleEffect(shown || reduceMotion ? 1 : 0.94)
                    .opacity(shown || reduceMotion ? 1 : 0)
                    .padding(.bottom, 28)
                VStack(spacing: 12) {
                    Text(page.title)
                        .font(sizeClass == .regular
                              ? Font.system(size: 44, weight: .medium, design: .serif)
                              : Font.system(.largeTitle, design: .serif, weight: .medium))
                        .foregroundStyle(Theme.ink)
                        .multilineTextAlignment(.center)
                        .fixedSize(horizontal: false, vertical: true)
                    Text(page.text)
                        .font(Typo.body)
                        .foregroundStyle(Theme.inkSecondary)
                        .multilineTextAlignment(.center)
                        .lineSpacing(2)
                        .fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: 420)
                }
                // feste Mindesthöhe: ein- oder zweizeilige Titel lassen die Grafik beim Wischen nicht springen
                .frame(minHeight: sizeClass == .regular ? 150 : 168, alignment: .top)
                .padding(.horizontal, 28)
                .offset(y: shown || reduceMotion ? 0 : 10)
                .opacity(shown || reduceMotion ? 1 : 0)
                Spacer(minLength: 0)
                if sizeClass != .regular { Spacer(minLength: 0) }
            }
            .frame(width: geo.size.width, height: geo.size.height)
        }
        .onChange(of: active, initial: true) { _, isActive in
            if isActive {
                shown = false
                withAnimation(Theme.gentle.delay(0.05)) { shown = true }
            }
        }
        .accessibilityElement(children: .combine)
    }
}

/// Seitenpunkte: aktive Seite als kurze Kapsel.
struct PageDots: View {
    var count: Int
    var current: Int
    var body: some View {
        HStack(spacing: 6) {
            ForEach(0..<count, id: \.self) { i in
                Capsule()
                    .fill(i == current ? Theme.accent : Theme.accentLine)
                    .frame(width: i == current ? 18 : 6, height: 6)
            }
        }
        .animation(Theme.spring, value: current)
        .accessibilityElement()
        .accessibilityLabel("Seite \(current + 1) von \(count)")
    }
}

/// Die Einführung erneut ansehen (aus den Einstellungen) – nur die Grafik-Seiten.
struct IntroTourView: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.horizontalSizeClass) private var sizeClass
    @State private var page = 0

    var body: some View {
        ZStack {
            AppBackground()
            VStack(spacing: 0) {
                HStack {
                    Spacer()
                    Button(role: .close) { dismiss() }
                        .accessibilityLabel("Schließen")
                        .padding(.horizontal, 16)
                }
                .frame(height: 52)
                TabView(selection: $page) {
                    ForEach(IntroContent.pages) { p in
                        IntroPageView(page: p, active: page == p.id).tag(p.id)
                    }
                }
                .tabViewStyle(.page(indexDisplayMode: .never))
                VStack(spacing: 18) {
                    PageDots(count: IntroContent.pages.count, current: page)
                    Button {
                        if page < IntroContent.pages.count - 1 { withAnimation(Theme.spring) { page += 1 } } else { dismiss() }
                    } label: {
                        Text(page < IntroContent.pages.count - 1 ? "Weiter" : "Fertig")
                            .font(.headline)
                            .frame(maxWidth: .infinity)
                            .frame(height: 30)
                    }
                    .buttonStyle(.glassProminent)
                    .tint(Theme.accent)
                    .controlSize(.large)
                    .frame(maxWidth: sizeClass == .regular ? 420 : .infinity)
                }
                .padding(.horizontal, 24)
                .padding(.bottom, 14)
                .readableWidth()
            }
        }
        .sensoryFeedback(.selection, trigger: page)
    }
}
