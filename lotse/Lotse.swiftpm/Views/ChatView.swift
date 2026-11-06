// ChatView.swift – Nachrichtenliste mit Auto-Scroll, leerer Startzustand und Eingabeleiste.

import SwiftUI

struct ChatView: View {
    @Bindable var session: ChatSession
    @Environment(AppStore.self) private var store
    @State private var atBottom = true
    @State private var scrollTarget: String?

    private let bottomID = "bottom-anchor"

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 22) {
                    if session.isEmpty {
                        ChatEmptyState(session: session)
                            .padding(.top, 40)
                    }
                    ForEach(session.conversation.messages) { m in
                        MessageRow(message: m, session: session)
                            .id(m.id)
                    }
                    if !session.followUps.isEmpty && !session.isGenerating {
                        FollowUpChips(items: session.followUps) { s in
                            session.send(s)
                        }
                        .transition(.opacity.combined(with: .move(edge: .bottom)))
                    }
                    Color.clear.frame(height: 1).id(bottomID)
                        .onAppear { atBottom = true }
                        .onDisappear { atBottom = false }
                }
                .padding(.horizontal, 18)
                .padding(.top, 12)
                .padding(.bottom, 16)
                .readableWidth()
            }
            .scrollDismissesKeyboard(.interactively)
            .defaultScrollAnchor(.bottom)
            .background(AppBackground())
            .safeAreaInset(edge: .bottom, spacing: 0) {
                VStack(spacing: 8) {
                    if !atBottom && !session.isEmpty {
                        Button {
                            withAnimation(Theme.spring) { proxy.scrollTo(bottomID, anchor: .bottom) }
                        } label: {
                            Image(systemName: "arrow.down")
                                .font(.system(size: 15, weight: .semibold))
                                .foregroundStyle(Theme.ink)
                                .frame(width: 40, height: 40)
                        }
                        .buttonStyle(.plain)
                        .glassEffect(.regular.interactive(), in: .circle)
                        .transition(.scale.combined(with: .opacity))
                        .accessibilityLabel("Nach unten scrollen")
                    }
                    ComposerView(session: session)
                }
                .animation(Theme.quick, value: atBottom)
            }
            .onChange(of: session.streaming?.text.count ?? 0) { _, _ in
                if atBottom { proxy.scrollTo(bottomID, anchor: .bottom) }
            }
            .onChange(of: session.conversation.messages.count) { _, _ in
                withAnimation(Theme.spring) { proxy.scrollTo(bottomID, anchor: .bottom) }
            }
            .onChange(of: session.streaming?.imageIDs.count ?? 0) { _, _ in
                withAnimation(Theme.spring) { proxy.scrollTo(bottomID, anchor: .bottom) }
            }
        }
    }
}

// MARK: - Leerer Zustand

struct ChatEmptyState: View {
    var session: ChatSession
    @Environment(AppStore.self) private var store
    @Environment(AppRouter.self) private var router

    private var greeting: String {
        let h = Calendar.current.component(.hour, from: Date())
        let base: String
        switch h {
        case 5..<11: base = "Guten Morgen"
        case 11..<17: base = "Hallo"
        case 17..<22: base = "Guten Abend"
        default: base = "Schön, dass du da bist"
        }
        let name = store.settings.userName.split(separator: " ").first.map(String.init) ?? ""
        return name.isEmpty ? base : "\(base), \(name)"
    }

    private struct Starter: Identifiable {
        let id = UUID()
        let symbol: String
        let title: String
        let prompt: String
    }

    private var starters: [Starter] {
        [
            Starter(symbol: "photo.badge.plus", title: "Bild erzeugen", prompt: "Erzeuge ein Bild: "),
            Starter(symbol: "text.magnifyingglass", title: "Text zusammenfassen", prompt: "Fasse diesen Text in fünf Punkten zusammen:\n"),
            Starter(symbol: "envelope", title: "E-Mail formulieren", prompt: "Formuliere eine freundliche, klare E-Mail an "),
            Starter(symbol: "lightbulb", title: "Ideen sammeln", prompt: "Sammle zehn originelle Ideen für "),
            Starter(symbol: "chevron.left.forwardslash.chevron.right", title: "Code erklären", prompt: "Erkläre diesen Code Schritt für Schritt:\n```\n\n```"),
            Starter(symbol: "character.book.closed", title: "Lernen", prompt: "Erkläre mir einfach und mit Beispiel: ")
        ]
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 26) {
            VStack(alignment: .leading, spacing: 10) {
                Text(greeting)
                    .font(Typo.greeting)
                    .foregroundStyle(Theme.ink)
                    .fixedSize(horizontal: false, vertical: true)
                Text(subtitle)
                    .font(Typo.body)
                    .foregroundStyle(Theme.inkSecondary)
            }
            if !store.hasAnyModel {
                setupCard
            } else {
                VStack(alignment: .leading, spacing: 10) {
                    SectionLabel(text: "Loslegen")
                    ForEach(starters) { s in
                        Button {
                            session.draft = s.prompt
                            Haptics.select(store)
                        } label: {
                            HStack(spacing: 14) {
                                Image(systemName: s.symbol)
                                    .font(.system(size: 16, weight: .medium))
                                    .foregroundStyle(Theme.accent)
                                    .frame(width: 24)
                                Text(s.title)
                                    .font(Typo.bodyMedium)
                                    .foregroundStyle(Theme.ink)
                                Spacer()
                                Image(systemName: "arrow.up.left")
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(Theme.inkTertiary)
                            }
                            .padding(.horizontal, 16)
                            .frame(height: 50)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(StarterStyle())
                    }
                }
                if !store.chains.isEmpty {
                    VStack(alignment: .leading, spacing: 10) {
                        SectionLabel(text: "Ketten")
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(store.chains.prefix(6)) { c in
                                    Button { router.sheet = .chainInput(c.id) } label: {
                                        Label(c.name, systemImage: c.icon)
                                            .font(Typo.callout.weight(.medium))
                                            .padding(.horizontal, 14)
                                            .frame(height: 38)
                                    }
                                    .buttonStyle(.plain)
                                    .foregroundStyle(Theme.accent)
                                    .background(Theme.accentSoft, in: Capsule())
                                }
                            }
                        }
                        .scrollClipDisabled()
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var subtitle: String {
        if session.conversation.isIncognito { return "Privater Chat – wird nicht gespeichert und nutzt keine Erinnerung." }
        guard let m = session.model else { return "Richte zuerst ein Modell ein." }
        if m.isApple { return "Apple Intelligence – privat auf diesem Gerät." }
        if m.isLocal { return "\(store.displayName(m)) – läuft lokal, ohne Internet." }
        return "Womit kann ich helfen?"
    }

    private var setupCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Noch kein Modell eingerichtet").font(.headline).foregroundStyle(Theme.ink)
            Text("Lade ein kleines Modell auf dein Gerät, aktiviere Apple Intelligence oder hinterlege einen eigenen API-Schlüssel.")
                .font(Typo.callout)
                .foregroundStyle(Theme.inkSecondary)
            HStack(spacing: 10) {
                Button { router.sheet = .models } label: { Label("Modell laden", systemImage: "arrow.down.circle") }
                    .buttonStyle(.glassProminent)
                    .tint(Theme.accent)
                Button { router.sheet = .providers } label: { Label("API-Schlüssel", systemImage: "key") }
                    .buttonStyle(.glass)
            }
        }
        .card(padding: 18)
    }
}

struct StarterStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .background(
                RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous)
                    .fill(configuration.isPressed ? Theme.accentSoft : Theme.surface)
            )
            .overlay(RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous).strokeBorder(Theme.hairline, lineWidth: 0.75))
            .scaleEffect(configuration.isPressed ? 0.985 : 1)
            .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
    }
}

struct FollowUpChips: View {
    var items: [String]
    var onTap: (String) -> Void
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(items, id: \.self) { s in
                Button { onTap(s) } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "arrow.turn.down.right").font(.caption.weight(.semibold))
                        Text(s).font(Typo.callout).multilineTextAlignment(.leading)
                    }
                    .foregroundStyle(Theme.accent)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 9)
                    .background(Theme.accentFaint, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Theme.accentLine.opacity(0.6), lineWidth: 0.75))
                }
                .buttonStyle(.plain)
            }
        }
    }
}
