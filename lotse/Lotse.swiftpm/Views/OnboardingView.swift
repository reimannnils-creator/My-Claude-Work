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
            withAnimation(.smooth(duration: 0.9)) { appeared = true }
        }
    }

    private var welcome: some View {
        VStack(alignment: .leading, spacing: 22) {
            Spacer()
            LotseMark(size: 76)
                .scaleEffect(appeared ? 1 : 0.8)
                .opacity(appeared ? 1 : 0)
            Text("Lotse")
                .font(.system(size: 44, weight: .regular, design: .serif))
                .foregroundStyle(Theme.ink)
            Text("Deine KI – auf dem Gerät, lokal oder mit deinen eigenen Schlüsseln. Mit Bildern, Erinnerung, Skills und Ketten.")
                .font(.title3)
                .foregroundStyle(Theme.inkSecondary)
                .fixedSize(horizontal: false, vertical: true)
            VStack(alignment: .leading, spacing: 14) {
                feature("lock.shield", "Privat zuerst", "Apple Intelligence und lokale Modelle laufen ohne Internet.")
                feature("key", "Eigene Schlüssel", "OpenAI, Claude, Gemini, Grok, Mistral, OpenRouter, Ollama …")
                feature("photo.badge.plus", "Bilder & Ketten", "Die KI ruft selbst Bildmodelle und andere Modelle auf.")
            }
            .padding(.top, 8)
            Spacer()
        }
        .padding(28)
        .readableWidth()
    }

    private func feature(_ symbol: String, _ title: String, _ text: String) -> some View {
        HStack(alignment: .top, spacing: 14) {
            Image(systemName: symbol)
                .font(.system(size: 18, weight: .medium))
                .foregroundStyle(Theme.accent)
                .frame(width: 28)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(Typo.bodyMedium).foregroundStyle(Theme.ink)
                Text(text).font(Typo.callout).foregroundStyle(Theme.inkSecondary)
            }
        }
    }

    private var models: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text("Womit möchtest du starten?")
                    .font(.system(size: 30, weight: .regular, design: .serif))
                    .foregroundStyle(Theme.ink)
                    .padding(.top, 40)
                Text("Du kannst später jederzeit wechseln oder alles kombinieren.")
                    .font(Typo.callout)
                    .foregroundStyle(Theme.inkSecondary)
                option(symbol: "apple.intelligence", title: "Apple Intelligence",
                       text: AppleIntelligence.isAvailable ? "Sofort bereit, privat und kostenlos." : AppleIntelligence.statusText,
                       badge: AppleIntelligence.isAvailable ? "Bereit" : nil, enabled: AppleIntelligence.isAvailable) {
                    store.settings.defaultModel = .apple
                    page = 2
                }
                if let rec = ModelCatalog.local.first(where: \.recommended) {
                    let job = downloader.job(rec.id)
                    option(symbol: "cpu", title: "Lokales Modell laden",
                           text: "\(rec.name) · \(Fmt.bytes(rec.sizeBytes)) – läuft ohne Internet auf diesem Gerät.",
                           badge: job.map { _ in "Lädt …" }, enabled: true) {
                        downloader.start(id: rec.id, name: rec.name, url: rec.url, filename: rec.filename)
                        page = 2
                    }
                }
                option(symbol: "key", title: "Eigener API-Schlüssel",
                       text: "Für die stärksten Modelle (Claude, GPT, Gemini, Grok …). Kosten beim Anbieter.",
                       badge: nil, enabled: true) {
                    finish()
                    Task { try? await Task.sleep(nanoseconds: 600_000_000); router.sheet = .providers }
                }
            }
            .padding(28)
            .readableWidth()
        }
    }

    private func option(symbol: String, title: String, text: String, badge: String?, enabled: Bool, action: @escaping () -> Void) -> some View {
        Button(action: { Haptics.select(store); action() }) {
            HStack(alignment: .top, spacing: 14) {
                IconTile(symbol: symbol, size: 40)
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Text(title).font(.headline).foregroundStyle(Theme.ink)
                        if let badge { Pill(text: badge) }
                    }
                    Text(text).font(Typo.callout).foregroundStyle(Theme.inkSecondary).multilineTextAlignment(.leading)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").foregroundStyle(Theme.inkTertiary).padding(.top, 4)
            }
            .card(padding: 16)
            .opacity(enabled ? 1 : 0.55)
        }
        .buttonStyle(.plain)
        .disabled(!enabled)
    }

    private var personal: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text("Wie darf ich dich nennen?")
                    .font(.system(size: 30, weight: .regular, design: .serif))
                    .foregroundStyle(Theme.ink)
                    .padding(.top, 40)
                TextField("Vorname", text: $name)
                    .font(.title3)
                    .padding(16)
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous).strokeBorder(Theme.hairline))
                Text("Erzähl etwas über dich (optional)")
                    .font(Typo.callout.weight(.medium))
                    .foregroundStyle(Theme.inkSecondary)
                    .padding(.top, 6)
                TextField("z. B. „Ich bin Entwickler, mag kurze Antworten und lerne Latein.“", text: $about, axis: .vertical)
                    .lineLimit(3...6)
                    .padding(16)
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous).strokeBorder(Theme.hairline))
            }
            .padding(28)
            .readableWidth()
        }
    }

    private var footer: some View {
        HStack {
            HStack(spacing: 6) {
                ForEach(0..<3, id: \.self) { i in
                    Capsule().fill(i == page ? Theme.accent : Theme.accentLine)
                        .frame(width: i == page ? 22 : 7, height: 7)
                        .animation(Theme.spring, value: page)
                }
            }
            Spacer()
            if page > 0 {
                Button("Zurück") { page -= 1 }
                    .foregroundStyle(Theme.inkSecondary)
                    .padding(.trailing, 8)
            }
            Button {
                if page < 2 { page += 1 } else { finish() }
            } label: {
                Text(page < 2 ? "Weiter" : "Los geht's").fontWeight(.semibold).padding(.horizontal, 8)
            }
            .buttonStyle(.glassProminent)
            .tint(Theme.accent)
            .controlSize(.large)
        }
        .padding(.horizontal, 28)
        .padding(.bottom, 24)
        .readableWidth()
    }

    private func finish() {
        store.settings.userName = name.trimmingCharacters(in: .whitespaces)
        if !about.trimmingCharacters(in: .whitespaces).isEmpty { store.settings.aboutMe = about }
        store.settings.onboardingDone = true
        Haptics.success(store)
    }
}
