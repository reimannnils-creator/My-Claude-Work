// ChatView.swift – Nachrichtenliste mit Auto-Scroll, leerer Startzustand und Eingabeleiste.

import SwiftUI
import UniformTypeIdentifiers

struct ChatView: View {
    @Bindable var session: ChatSession
    @Environment(AppStore.self) private var store
    @State private var atBottom = true
    @State private var dropTargeted = false
    @Environment(\.horizontalSizeClass) private var sizeClass

    private let bottomID = "bottom-anchor"

    var body: some View {
        let messages = session.conversation.messages
        let lastAssistantID = messages.last(where: { $0.role == .assistant })?.id
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 0) {
                    if session.isEmpty {
                        ChatEmptyState(session: session)
                            // iPhone: nah am Eingabefeld (Daumen); iPad: ruhig in der Mitte
                            .containerRelativeFrame(.vertical, alignment: sizeClass == .regular ? .leading : .bottomLeading) { h, _ in max(0, h - 44) }
                    }
                    ForEach(Array(messages.enumerated()), id: \.element.id) { i, m in
                        MessageRow(message: m, session: session, isLast: m.id == lastAssistantID)
                            .padding(.top, i == 0 ? 0 : (m.role == .user ? 30 : 16))
                            .id(m.id)
                    }
                    if !session.followUps.isEmpty && !session.isGenerating {
                        FollowUpChips(items: session.followUps) { s in
                            session.send(s)
                        }
                        .padding(.top, 18)
                        .transition(.opacity.combined(with: .move(edge: .bottom)))
                    }
                    Color.clear.frame(height: 1).id(bottomID)
                        .onAppear { atBottom = true }
                        .onDisappear { atBottom = false }
                }
                .padding(.horizontal, 18)
                .padding(.top, 12)
                .padding(.bottom, 20)
                .readableWidth()
                .typesettingLanguage(Locale.Language(identifier: "de"))
            }
            .scrollDismissesKeyboard(.interactively)
            .defaultScrollAnchor(.bottom)
            // unten kein Kanten-Effekt: er endete über dem Home-Indikator als sichtbare Linie
            .scrollEdgeEffectHidden(true, for: .bottom)
            .scrollEdgeEffectStyle(.hard, for: .top)
            // deckende Fläche hinter Statusleiste und Titel: gescrollter Text scheint dort nicht durch (v. a. iPad)
            .overlay(alignment: .top) {
                Theme.canvas
                    .frame(height: 0)
                    .ignoresSafeArea(edges: .top)
                    .allowsHitTesting(false)
            }
            .background(AppBackground())
            .safeAreaBar(edge: .bottom, spacing: 0) {
                VStack(spacing: 10) {
                    if !atBottom && !session.isEmpty {
                        Button {
                            withAnimation(Theme.spring) { proxy.scrollTo(bottomID, anchor: .bottom) }
                        } label: {
                            Image(systemName: "arrow.down")
                                .font(.system(size: 15, weight: .semibold))
                                .foregroundStyle(Theme.ink)
                                .frame(width: 40, height: 40)
                                .contentShape(Circle())
                        }
                        .buttonStyle(.plain)
                        .glassEffect(.regular.interactive(), in: .circle)
                        .transition(.scale(scale: 0.8).combined(with: .opacity))
                        .accessibilityLabel("Zum Neuesten")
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
            .onChange(of: session.streaming?.toolCalls.count ?? 0) { _, _ in
                if atBottom { withAnimation(Theme.spring) { proxy.scrollTo(bottomID, anchor: .bottom) } }
            }
        }
        // iPad: Bilder und Dateien einfach in den Chat ziehen
        .onDrop(of: [.image, .fileURL, .pdf, .plainText, .item], isTargeted: $dropTargeted) { providers in
            accept(providers)
            return true
        }
        .overlay {
            if dropTargeted {
                RoundedRectangle(cornerRadius: Theme.radiusXL, style: .continuous)
                    .strokeBorder(Theme.accent, style: StrokeStyle(lineWidth: 2, dash: [8, 6]))
                    .background(Theme.accentSoft.opacity(0.55), in: RoundedRectangle(cornerRadius: Theme.radiusXL, style: .continuous))
                    .overlay {
                        Label("Loslassen zum Anhängen", systemImage: "paperclip")
                            .font(.headline)
                            .foregroundStyle(Theme.accent)
                    }
                    .padding(12)
                    .allowsHitTesting(false)
                    .transition(.opacity)
            }
        }
        .animation(Theme.quick, value: dropTargeted)
    }

    private func accept(_ providers: [NSItemProvider]) {
        for p in providers {
            let name = p.suggestedName ?? "Anhang"
            if p.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
                p.loadDataRepresentation(forTypeIdentifier: UTType.image.identifier) { data, _ in
                    guard let data else { return }
                    Task { @MainActor in
                        if let a = await AttachmentProcessor.image(data, filename: name) {
                            withAnimation(Theme.quick) { session.draftAttachments.append(a) }
                        }
                    }
                }
            } else {
                p.loadFileRepresentation(forTypeIdentifier: UTType.item.identifier) { url, _ in
                    guard let url else { return }
                    let tmp = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + "-" + url.lastPathComponent)
                    guard (try? FileManager.default.copyItem(at: url, to: tmp)) != nil else { return }
                    Task { @MainActor in
                        if let a = await AttachmentProcessor.file(tmp) {
                            withAnimation(Theme.quick) { session.draftAttachments.append(a) }
                        } else {
                            store.show("„\(url.lastPathComponent)“ konnte nicht gelesen werden", symbol: "exclamationmark.triangle.fill", error: true)
                        }
                    }
                }
            }
        }
    }
}

// MARK: - Leerer Zustand

struct ChatEmptyState: View {
    var session: ChatSession
    @Environment(AppStore.self) private var store
    @Environment(AppRouter.self) private var router
    @State private var appeared = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var greeting: String {
        let h = Calendar.current.component(.hour, from: Date())
        let base: String
        switch h {
        case 5..<11: base = "Guten Morgen"
        case 11..<17: base = "Hallo"
        case 17..<23: base = "Guten Abend"
        default: base = "Noch wach"
        }
        let name = store.settings.userName.split(separator: " ").first.map(String.init) ?? ""
        return name.isEmpty ? base : "\(base), \(name)"
    }

    private enum StarterAction { case draft(String), chain(String) }
    private struct Starter: Identifiable {
        let id: String
        let symbol: String
        let title: String
        let action: StarterAction
    }

    /// Vier Vorschläge aus echten Fähigkeiten.
    private var starters: [Starter] {
        [
            Starter(id: "img", symbol: "photo", title: "Bild erzeugen", action: .draft("Erzeuge ein Bild: ")),
            Starter(id: "mail", symbol: "envelope", title: "E-Mail", action: .draft("Schreib eine freundliche, klare E-Mail an ")),
            Starter(id: "sum", symbol: "text.alignleft", title: "Kürzen", action: .draft("Fasse das in fünf Punkten zusammen:\n")),
            Starter(id: "idea", symbol: "lightbulb", title: "Ideen sammeln", action: .draft("Sammle zehn originelle Ideen für "))
        ]
    }

    @Environment(\.horizontalSizeClass) private var sizeClass

    var body: some View {
        VStack(alignment: .leading, spacing: 26) {
            VStack(alignment: .leading, spacing: 10) {
                LotseMark(size: 76, mood: session.conversation.isIncognito ? .sleeping : .idle)
                    .padding(.leading, -4)
                Text(greeting)
                    .font(Typo.greeting)
                    .foregroundStyle(Theme.ink)
                    .fixedSize(horizontal: false, vertical: true)
                if let subtitle {
                    Text(subtitle)
                        .font(Typo.body)
                        .foregroundStyle(Theme.inkSecondary)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            if !store.hasAnyModel {
                setupCard
            } else {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: sizeClass == .regular ? 4 : 2), spacing: 10) {
                    ForEach(Array(starters.enumerated()), id: \.element.id) { i, s in
                        Button {
                            switch s.action {
                            case .draft(let p): session.draft = p
                            case .chain(let id): router.sheet = .chainInput(id)
                            }
                            Haptics.select(store)
                        } label: {
                            Label(s.title, systemImage: s.symbol)
                                .font(Typo.subhead.weight(.medium))
                                .labelStyle(StarterLabelStyle())
                                .lineLimit(1)
                                .minimumScaleFactor(0.8)
                                .frame(maxWidth: .infinity)
                        }
                        .buttonStyle(StarterStyle())
                        .opacity(appeared ? 1 : 0)
                        .offset(y: appeared ? 0 : 6)
                        .animation(reduceMotion ? nil : Theme.spring.delay(0.05 * Double(i)), value: appeared)
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.bottom, 8)
        .onAppear { appeared = true }
    }

    /// Nur zeigen, wenn es etwas Neues sagt (der Modell-Chip steht schon im Eingabefeld).
    private var subtitle: String? {
        if session.conversation.isIncognito { return "Privater Chat – wird nicht gespeichert und nutzt kein Gedächtnis." }
        if session.model == nil { return "Richte zuerst ein Modell ein – das dauert eine Minute." }
        return nil
    }

    private var setupCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Noch kein Modell eingerichtet").font(.headline).foregroundStyle(Theme.ink)
            Text("Lade ein kleines Modell auf dein Gerät oder hinterlege einen eigenen API-Schlüssel.")
                .font(Typo.callout)
                .foregroundStyle(Theme.inkSecondary)
            HStack(spacing: 10) {
                Button { router.sheet = .models } label: { Label("Modell laden", systemImage: "arrow.down") }
                    .buttonStyle(.glassProminent)
                    .tint(Theme.accent)
                Button { router.sheet = .providers } label: { Label("API-Schlüssel", systemImage: "key") }
                    .buttonStyle(.glass)
            }
        }
        .card(padding: 18)
    }
}

struct StarterLabelStyle: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 7) {
            configuration.icon
                .foregroundStyle(Theme.inkSecondary)
                .imageScale(.medium)
            configuration.title
                .foregroundStyle(Theme.ink)
        }
    }
}

struct StarterStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .padding(.horizontal, 12)
            .frame(height: 44)
            .background(Capsule().fill(configuration.isPressed ? Theme.accentSoft : Theme.surface))
            .overlay(Capsule().strokeBorder(Theme.hairline, lineWidth: 0.75))
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(Theme.quick, value: configuration.isPressed)
    }
}

/// Zeilenumbrechendes Layout für Chips.
struct FlowLayout: Layout {
    var spacing: CGFloat = 8
    var lineSpacing: CGFloat = 8
    /// Zeilen mittig ausrichten (z. B. für Vorschlags-Chips unter zentriertem Text).
    var centered = false

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let maxW = proposal.width ?? .infinity
        var x: CGFloat = 0, y: CGFloat = 0, lineH: CGFloat = 0, widest: CGFloat = 0
        for v in subviews {
            let s = v.sizeThatFits(.unspecified)
            if x > 0 && x + s.width > maxW { x = 0; y += lineH + lineSpacing; lineH = 0 }
            x += s.width + spacing
            widest = max(widest, x - spacing)
            lineH = max(lineH, s.height)
        }
        return CGSize(width: proposal.width ?? widest, height: y + lineH)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        // erst Zeilen bilden, dann (optional zentriert) platzieren
        var rows: [[(Int, CGSize)]] = [[]]
        var x: CGFloat = 0
        for (i, v) in subviews.enumerated() {
            let s = v.sizeThatFits(.unspecified)
            if x > 0 && x + s.width > bounds.width { rows.append([]); x = 0 }
            rows[rows.count - 1].append((i, s))
            x += s.width + spacing
        }
        var y = bounds.minY
        for row in rows where !row.isEmpty {
            let rowW = row.reduce(0) { $0 + $1.1.width } + spacing * CGFloat(row.count - 1)
            let lineH = row.map { $0.1.height }.max() ?? 0
            var px = bounds.minX + (centered ? max(0, (bounds.width - rowW) / 2) : 0)
            for (i, s) in row {
                subviews[i].place(at: CGPoint(x: px, y: y), proposal: ProposedViewSize(s))
                px += s.width + spacing
            }
            y += lineH + lineSpacing
        }
    }
}

struct FollowUpChips: View {
    var items: [String]
    var onTap: (String) -> Void
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(items, id: \.self) { s in
                Button { onTap(s) } label: {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Image(systemName: "arrow.turn.down.right")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(Theme.accent)
                        Text(s)
                            .font(Typo.callout)
                            .foregroundStyle(Theme.ink)
                            .multilineTextAlignment(.leading)
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 9)
                    .background(Theme.surface, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(Theme.hairline, lineWidth: 0.75))
                }
                .buttonStyle(.plain)
            }
        }
    }
}
