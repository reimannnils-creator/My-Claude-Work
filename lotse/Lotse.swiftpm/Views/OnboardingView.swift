// OnboardingView.swift – erster Start: Begrüßung, Modell wählen, Personalisierung.

import SwiftUI

struct OnboardingView: View {
    @Environment(AppStore.self) private var store
    @Environment(AppRouter.self) private var router
    @Environment(ModelDownloader.self) private var downloader
    @State private var page = 0
    @State private var name = ""
    @State private var about = ""
    @State private var appeared = false
    @State private var choice: Start = .apple

    private enum Start { case apple, local, key }

    var body: some View {
        ZStack {
            AppBackground()
            VStack(spacing: 0) {
                TabView(selection: $page) {
                    welcome.tag(0)
                    models.tag(1)
                    personal.tag(2)
                }
                .tabViewStyle(.page(indexDisplayMode: .never))
                .animation(Theme.spring, value: page)
                footer
            }
        }
        .onAppear {
            name = store.settings.userName
            if !AppleIntelligence.isAvailable { choice = .local }
            withAnimation(.smooth(duration: 0.9)) { appeared = true }
        }
    }

    private var welcome: some View {
        VStack(alignment: .leading, spacing: 0) {
            Spacer(minLength: 24)
            LotseMark(size: 92, mood: page == 0 ? .idle : .happy)
                .scaleEffect(appeared ? 1 : 0.85)
                .opacity(appeared ? 1 : 0)
                .padding(.bottom, 18)
            Text("Willkommen bei Lotse")
                .font(.system(.largeTitle, design: .serif, weight: .medium))
                .foregroundStyle(Theme.ink)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.bottom, 10)
            Text("Deine KI – auf dem Gerät, lokal oder mit deinen eigenen Schlüsseln.")
                .font(.title3)
                .foregroundStyle(Theme.inkSecondary)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.bottom, 34)
            VStack(alignment: .leading, spacing: 22) {
                feature("lock", "Privat zuerst", "Apple Intelligence und lokale Modelle laufen ohne Internet. Nichts verlässt dein Gerät.")
                feature("key", "Deine eigenen Schlüssel", "Claude, GPT, Gemini, Grok, Mistral, OpenRouter, Ollama – direkt beim Anbieter, ohne Umweg.")
                feature("photo", "Bilder, Erinnerung, Ketten", "Die KI erzeugt Bilder, merkt sich, was dir wichtig ist, und verbindet mehrere Modelle.")
            }
            Spacer(minLength: 24)
        }
        .padding(.horizontal, 28)
        .readableWidth()
    }

    private func feature(_ symbol: String, _ title: String, _ text: String) -> some View {
        HStack(alignment: .top, spacing: 16) {
            Image(systemName: symbol)
                .font(.system(size: 24, weight: .regular))
                .symbolRenderingMode(.hierarchical)
                .foregroundStyle(Theme.accent)
                .frame(width: 34)
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(.headline).foregroundStyle(Theme.ink)
                Text(text).font(Typo.subhead).foregroundStyle(Theme.inkSecondary).fixedSize(horizontal: false, vertical: true)
            }
        }
        .opacity(appeared ? 1 : 0)
        .offset(y: appeared ? 0 : 8)
    }

    private var models: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("Womit möchtest du starten?")
                    .font(.system(.title, design: .serif, weight: .medium))
                    .foregroundStyle(Theme.ink)
                    .padding(.top, 48)
                Text("Du kannst später jederzeit wechseln oder alles kombinieren.")
                    .font(Typo.subhead)
                    .foregroundStyle(Theme.inkSecondary)
                    .padding(.bottom, 10)
                option(.apple, symbol: "apple.intelligence", title: "Auf dem Gerät",
                       text: AppleIntelligence.isAvailable ? "Apple Intelligence – sofort bereit. Nichts verlässt das Gerät." : AppleIntelligence.statusText,
                       enabled: AppleIntelligence.isAvailable)
                if let rec = ModelCatalog.local.first(where: \.recommended) {
                    option(.local, symbol: "arrow.down.circle", title: "Lokales Modell laden",
                           text: "\(rec.name), \(Fmt.bytes(rec.sizeBytes)). Lädt im Hintergrund, danach offline nutzbar.",
                           enabled: true)
                }
                option(.key, symbol: "key", title: "Eigener API-Schlüssel",
                       text: "Die stärksten Modelle. Deine Nachrichten gehen direkt an den Anbieter, Kosten laufen dort.",
                       enabled: true)
            }
            .padding(.horizontal, 28)
            .readableWidth()
        }
        .scrollBounceBehavior(.basedOnSize)
    }

    private func option(_ value: Start, symbol: String, title: String, text: String, enabled: Bool) -> some View {
        let selected = choice == value
        return Button {
            guard enabled else { return }
            withAnimation(Theme.quick) { choice = value }
        } label: {
            HStack(alignment: .top, spacing: 14) {
                Image(systemName: symbol)
                    .font(.system(size: 21, weight: .regular))
                    .symbolRenderingMode(.hierarchical)
                    .foregroundStyle(enabled ? Theme.accent : Theme.inkQuaternary)
                    .frame(width: 30)
                    .padding(.top, 1)
                VStack(alignment: .leading, spacing: 4) {
                    Text(title).font(.headline).foregroundStyle(enabled ? Theme.ink : Theme.inkTertiary)
                    Text(text).font(Typo.subhead).foregroundStyle(Theme.inkSecondary)
                        .multilineTextAlignment(.leading)
                        .fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 0)
                Image(systemName: selected ? "checkmark.circle.fill" : "circle")
                    .font(.title3)
                    .foregroundStyle(selected ? Theme.accent : Theme.inkQuaternary)
                    .contentTransition(.symbolEffect(.replace))
            }
            .padding(16)
            .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusL, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: Theme.radiusL, style: .continuous)
                .strokeBorder(selected ? Theme.accent : Theme.hairline, lineWidth: selected ? 1.5 : 0.75))
            .contentShape(RoundedRectangle(cornerRadius: Theme.radiusL, style: .continuous))
        }
        .buttonStyle(.plain)
        .disabled(!enabled)
        .accessibilityAddTraits(selected ? .isSelected : [])
        .sensoryFeedback(.selection, trigger: selected)
    }

    private var personal: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text("Wie darf ich dich nennen?")
                    .font(.system(.title, design: .serif, weight: .medium))
                    .foregroundStyle(Theme.ink)
                    .padding(.top, 48)
                TextField("Vorname", text: $name)
                    .font(.title3)
                    .padding(16)
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusL, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: Theme.radiusL, style: .continuous).strokeBorder(Theme.hairline, lineWidth: 0.75))
                Text("Erzähl etwas über dich (optional)")
                    .font(Typo.callout.weight(.medium))
                    .foregroundStyle(Theme.inkSecondary)
                    .padding(.top, 6)
                TextField("z. B. „Ich bin Entwickler, mag kurze Antworten und lerne Latein.“", text: $about, axis: .vertical)
                    .lineLimit(3...6)
                    .padding(16)
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusL, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: Theme.radiusL, style: .continuous).strokeBorder(Theme.hairline, lineWidth: 0.75))
                Text("Lotse nutzt das, um Antworten passend zu machen. Du kannst es jederzeit in den Einstellungen ändern.")
                    .font(Typo.footnote)
                    .foregroundStyle(Theme.inkTertiary)
            }
            .padding(28)
            .readableWidth()
        }
    }

    private var footer: some View {
        VStack(spacing: 16) {
            HStack(spacing: 6) {
                ForEach(0..<3, id: \.self) { i in
                    Capsule().fill(i == page ? Theme.accent : Theme.accentLine)
                        .frame(width: i == page ? 18 : 6, height: 6)
                }
            }
            .animation(Theme.spring, value: page)
            .accessibilityElement()
            .accessibilityLabel("Seite \(page + 1) von 3")
            Button {
                if page < 2 { withAnimation(Theme.spring) { page += 1 } } else { finish() }
            } label: {
                Text(page < 2 ? "Weiter" : "Los geht’s")
                    .font(.headline)
                    .frame(maxWidth: .infinity)
                    .frame(height: 30)
            }
            .buttonStyle(.glassProminent)
            .tint(Theme.accent)
            .controlSize(.large)
            if page > 0 {
                Button("Zurück") { withAnimation(Theme.spring) { page -= 1 } }
                    .font(Typo.subhead.weight(.medium))
                    .foregroundStyle(Theme.inkSecondary)
            } else {
                Text(" ").font(Typo.subhead).accessibilityHidden(true)
            }
        }
        .padding(.horizontal, 28)
        .padding(.bottom, 12)
        .readableWidth()
    }

    private func finish() {
        store.settings.userName = name.trimmingCharacters(in: .whitespaces)
        if !about.trimmingCharacters(in: .whitespaces).isEmpty { store.settings.aboutMe = about }
        switch choice {
        case .apple:
            if AppleIntelligence.isAvailable { store.settings.defaultModel = .apple }
        case .local:
            if let rec = ModelCatalog.local.first(where: \.recommended), downloader.job(rec.id) == nil,
               !store.localModels.contains(where: { $0.catalogID == rec.id }) {
                downloader.start(id: rec.id, name: rec.name, url: rec.url, filename: rec.filename)
            }
        case .key:
            Task { try? await Task.sleep(nanoseconds: 700_000_000); router.sheet = .providers }
        }
        store.settings.onboardingDone = true
        Haptics.success(store)
    }
}
