// MessageRow.swift – Nutzer- und KI-Nachrichten mit Anhängen, Werkzeugen, Gedanken, Bildern und Aktionen.

import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

struct MessageRow: View {
    var message: Message
    var session: ChatSession
    /// Letzte KI-Antwort im Verlauf – nur sie zeigt die volle Aktionsleiste.
    var isLast = false

    var body: some View {
        if message.role == .user {
            UserBubble(message: message, session: session)
        } else {
            AssistantMessage(message: message, session: session, isLast: isLast)
        }
    }
}

// MARK: - Nutzer

struct UserBubble: View {
    var message: Message
    var session: ChatSession
    @Environment(AppStore.self) private var store
    @State private var editing = false
    @State private var editText = ""

    var body: some View {
        VStack(alignment: .trailing, spacing: 8) {
            if !message.attachments.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(message.attachments) { a in AttachmentThumb(attachment: a, removable: false, onRemove: {}) }
                    }
                }
                .frame(maxWidth: .infinity, alignment: .trailing)
                .scrollClipDisabled()
                .environment(\.layoutDirection, .rightToLeft)
            }
            if !message.text.isEmpty {
                Text(message.text)
                    .font(Typo.body)
                    .foregroundStyle(Theme.ink)
                    .lineSpacing(3)
                    .padding(.horizontal, 15)
                    .padding(.vertical, 10)
                    .background(Theme.accentSoft, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                    .textSelection(.enabled)
                    .containerRelativeFrame(.horizontal, alignment: .trailing) { w, _ in min(w * 0.82, 560) }
                    .contextMenu {
                        Button { copy(message.text) } label: { Label("Kopieren", systemImage: "doc.on.doc") }
                        Button { editText = message.text; editing = true } label: { Label("Bearbeiten & neu senden", systemImage: "pencil") }
                        Button(role: .destructive) { session.delete(message.id) } label: { Label("Löschen", systemImage: "trash") }
                    }
            }
        }
        .frame(maxWidth: .infinity, alignment: .trailing)
        .sheet(isPresented: $editing) {
            NavigationStack {
                TextEditor(text: $editText)
                    .padding()
                    .navigationTitle("Nachricht bearbeiten")
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { editing = false } }
                        ToolbarItem(placement: .confirmationAction) {
                            Button("Senden") {
                                editing = false
                                session.edit(message.id, newText: editText)
                            }
                            .disabled(editText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                        }
                    }
            }
            .presentationDetents([.medium, .large])
        }
    }
}

func copy(_ s: String) {
    #if canImport(UIKit)
    UIPasteboard.general.string = s
    #endif
}

// MARK: - KI

struct AssistantMessage: View {
    var message: Message
    var session: ChatSession
    var isLast = false
    @Environment(AppStore.self) private var store
    @State private var showReasoning = false
    @State private var showStats = false
    @State private var altIndex: Int?
    @State private var copied = false

    private var stream: StreamState? {
        session.streaming?.messageID == message.id ? session.streaming : nil
    }

    var body: some View {
        let st = stream
        let text = st?.text ?? displayedText
        let reasoning = st?.reasoning ?? (message.reasoning ?? "")
        let toolCalls = st?.toolCalls ?? message.toolCalls
        let images = st?.imageIDs ?? message.imageIDs
        let chain = st?.chainRun ?? message.chainRun
        let runningImage = toolCalls.last(where: { $0.name == "generate_image" && ($0.status == .running || $0.status == .pending) })
        VStack(alignment: .leading, spacing: 12) {
            if !reasoning.isEmpty {
                ReasoningDisclosure(text: reasoning, live: st != nil && text.isEmpty,
                                    startedAt: st?.startedAt, seconds: message.thoughtSeconds,
                                    expanded: $showReasoning)
            }
            if !toolCalls.isEmpty {
                ToolActivityList(calls: toolCalls.filter { !($0.name == "generate_image" && $0.id == runningImage?.id) })
            }
            if let chain {
                ChainRunCard(run: chain)
            }
            if let runningImage {
                ImagePlaceholder(call: runningImage)
                    .transition(.opacity)
            }
            if !text.isEmpty {
                MarkdownView(text: text, streaming: st != nil)
            } else if let st, st.isThinking, reasoning.isEmpty, !toolCalls.contains(where: { $0.status == .running }) {
                JellyStatus(text: st.status.map { $0 + " …" }, mood: .thinking)
                    .padding(.vertical, 2)
            }
            if let status = st?.status, !text.isEmpty, !toolCalls.contains(where: { $0.status == .running }) {
                JellyStatus(text: status + " …", mood: .thinking)
            } else if st != nil, !text.isEmpty {
                // Die Qualle schreibt mit – dort, wo gleich die Aktionsleiste erscheint
                Jelly(size: 18, mood: .writing)
                    .padding(.top, -2)
                    .transition(.opacity)
            }
            if !images.isEmpty {
                GeneratedImagesGrid(ids: images)
            }
            if let err = message.error, st == nil {
                ErrorBanner(text: err) {
                    session.regenerate(message.id)
                }
            }
            if st == nil {
                footer
                    .padding(.top, -2)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .animation(Theme.spring, value: runningImage?.id)
        .sheet(isPresented: $showStats) {
            StatsSheet(message: message)
                .presentationDetents([.height(340)])
        }
    }

    private var displayedText: String {
        if let i = altIndex, i < message.alternatives.count { return message.alternatives[i] }
        return message.text
    }

    /// „Claude Sonnet 5.5 · Anthropic“ – woher die Antwort kommt, leise unter jeder Antwort.
    private var originLabel: String {
        let name = message.modelLabel ?? store.settings.assistantName
        let place = store.providerName(message.modelRef)
        return place.isEmpty ? name : "\(name) · \(place)"
    }

    @ViewBuilder private var footer: some View {
        HStack(spacing: 2) {
            if isLast {
                ActionIcon(symbol: copied ? "checkmark" : "doc.on.doc", label: copied ? "Kopiert" : "Kopieren", tint: copied ? Theme.success : nil) {
                    copy(displayedText)
                    withAnimation(Theme.quick) { copied = true }
                    Task {
                        try? await Task.sleep(nanoseconds: 1_500_000_000)
                        withAnimation(Theme.quick) { copied = false }
                    }
                }
                ActionIcon(symbol: "arrow.clockwise", label: "Neu generieren") {
                    session.regenerate(message.id)
                }
                ActionIcon(symbol: Speaker.shared.speakingID == message.id ? "stop.circle" : "speaker.wave.2", label: "Vorlesen") {
                    Speaker.shared.toggle(displayedText, id: message.id, voice: store.settings.speechVoice, rate: store.settings.speechRate)
                }
                ShareLink(item: displayedText) {
                    Image(systemName: "square.and.arrow.up")
                        .font(.system(size: 15, weight: .regular))
                        .frame(width: 36, height: 36)
                        .contentShape(Rectangle())
                }
                .foregroundStyle(Theme.inkSecondary)
                .accessibilityLabel("Teilen")
            }
            moreMenu
            if !message.alternatives.isEmpty {
                alternativesPager
                    .padding(.leading, 4)
            }
            Spacer(minLength: 8)
            // So viel Herkunft wie Platz ist: „Modell · Anbieter · tok/s“ → „Modell · Anbieter“ → „Modell“
            ViewThatFits(in: .horizontal) {
                if !statsSuffix.isEmpty { caption("\(originLabel) · \(statsSuffix)") }
                caption(originLabel)
                caption(message.modelLabel ?? store.settings.assistantName)
                caption("")
            }
        }
        .padding(.leading, -8)
    }

    private func caption(_ t: String) -> some View {
        Text(t)
            .font(Typo.caption)
            .monospacedDigit()
            .foregroundStyle(Theme.inkTertiary)
            .lineLimit(1)
            .fixedSize()
    }

    private var statsSuffix: String {
        guard store.settings.showTokenStats, let tps = message.stats?.tokensPerSecond, tps > 0 else { return "" }
        return String(format: "%.0f tok/s", tps)
    }

    private var moreMenu: some View {
        Menu {
            if !isLast {
                Button { copy(displayedText); store.show("Kopiert", symbol: "doc.on.doc.fill") } label: { Label("Kopieren", systemImage: "doc.on.doc") }
                Button { session.regenerate(message.id) } label: { Label("Neu generieren", systemImage: "arrow.clockwise") }
                ShareLink(item: displayedText) { Label("Teilen", systemImage: "square.and.arrow.up") }
            }
            Menu {
                ForEach(ModelMenuItems.quick(store: store), id: \.self) { ref in
                    Button { session.regenerate(message.id, using: ref) } label: {
                        Label(store.displayName(ref), systemImage: store.symbol(for: ref))
                    }
                }
            } label: {
                Label("Neu generieren mit …", systemImage: "arrow.triangle.branch")
            }
            Button { store.addMemory(String(displayedText.prefix(300)), source: .user); store.show("Gemerkt", symbol: "brain") } label: {
                Label("Als Erinnerung speichern", systemImage: "brain")
            }
            Button { showStats = true } label: { Label("Details", systemImage: "info.circle") }
            Divider()
            Button(role: .destructive) { session.delete(message.id) } label: { Label("Löschen", systemImage: "trash") }
        } label: {
            Image(systemName: "ellipsis")
                .font(.system(size: 15, weight: .regular))
                .frame(width: 36, height: 36)
                .contentShape(Rectangle())
        }
        .foregroundStyle(Theme.inkSecondary)
        .accessibilityLabel("Mehr")
    }

    private var alternativesPager: some View {
        let total = message.alternatives.count + 1
        let current = (altIndex ?? message.alternatives.count) + 1
        return HStack(spacing: 4) {
            Button {
                let i = (altIndex ?? message.alternatives.count) - 1
                if i >= 0 { withAnimation(Theme.quick) { altIndex = i } }
            } label: { Image(systemName: "chevron.left").frame(width: 24, height: 32) }
                .disabled(current <= 1)
            Text("\(current)/\(total)")
                .font(Typo.caption)
                .monospacedDigit()
                .contentTransition(.numericText(value: Double(current)))
            Button {
                let i = (altIndex ?? message.alternatives.count) + 1
                withAnimation(Theme.quick) { altIndex = i >= message.alternatives.count ? nil : i }
            } label: { Image(systemName: "chevron.right").frame(width: 24, height: 32) }
                .disabled(current >= total)
        }
        .font(.caption.weight(.semibold))
        .foregroundStyle(Theme.inkSecondary)
        .buttonStyle(.plain)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Variante \(current) von \(total)")
    }
}

struct ActionIcon: View {
    var symbol: String
    var label: String
    var tint: Color? = nil
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 15, weight: .regular))
                .contentTransition(.symbolEffect(.replace))
                .frame(width: 36, height: 36)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .foregroundStyle(tint ?? Theme.inkSecondary)
        .accessibilityLabel(label)
    }
}

/// „Denkt nach · 12 s“ (live, schimmernd) → „Nachgedacht für 12 s“ (eingeklappt, aufklappbar).
struct ReasoningDisclosure: View {
    var text: String
    var live: Bool
    var startedAt: Date?
    var seconds: Double?
    @Binding var expanded: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Button {
                withAnimation(Theme.spring) { expanded.toggle() }
            } label: {
                HStack(spacing: 6) {
                    if live, let startedAt {
                        Jelly(size: 18, mood: .thinking)
                        TimelineView(.periodic(from: startedAt, by: 1)) { ctx in
                            ShimmerText(text: "Denkt nach · \(Int(max(0, ctx.date.timeIntervalSince(startedAt)))) s")
                        }
                    } else {
                        Text(seconds.map { "Nachgedacht für \(Int($0.rounded())) s" } ?? "Gedankengang")
                            .font(Typo.callout.weight(.medium))
                            .foregroundStyle(Theme.inkSecondary)
                    }
                    Image(systemName: "chevron.right")
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(Theme.inkTertiary)
                        .rotationEffect(.degrees(expanded ? 90 : 0))
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityHint(expanded ? "Gedankengang ausblenden" : "Gedankengang anzeigen")
            if expanded {
                Text(text)
                    .font(Typo.subhead)
                    .foregroundStyle(Theme.inkSecondary)
                    .lineSpacing(3)
                    .padding(.leading, 14)
                    .overlay(alignment: .leading) {
                        Capsule().fill(Theme.hairline).frame(width: 2)
                    }
                    .textSelection(.enabled)
                    .transition(.opacity.combined(with: .move(edge: .top)))
            }
        }
    }
}

/// Werkzeug-Aufrufe als ruhige, benannte Zeilen; abgeschlossene lassen sich aufklappen.
struct ToolActivityList: View {
    var calls: [ToolCallRecord]
    @State private var expanded: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            ForEach(calls) { c in
                VStack(alignment: .leading, spacing: 8) {
                    Button {
                        withAnimation(Theme.spring) { expanded = expanded == c.id ? nil : c.id }
                    } label: {
                        HStack(spacing: 8) {
                            Group {
                                switch c.status {
                                case .running, .pending: ProgressView().controlSize(.mini)
                                case .done: Image(systemName: ToolLabels.symbol(c.name)).foregroundStyle(Theme.inkSecondary)
                                case .failed: Image(systemName: "exclamationmark.triangle").foregroundStyle(Theme.warning)
                                }
                            }
                            .font(.footnote.weight(.medium))
                            .frame(width: 18)
                            Group {
                                if c.status == .running || c.status == .pending {
                                    ShimmerText(text: ToolLabels.running(c.name))
                                } else {
                                    Text(ToolLabels.done(c.name))
                                        .font(Typo.callout.weight(.medium))
                                        .foregroundStyle(Theme.inkSecondary)
                                }
                            }
                            Image(systemName: "chevron.right")
                                .font(.caption2.weight(.bold))
                                .foregroundStyle(Theme.inkTertiary)
                                .rotationEffect(.degrees(expanded == c.id ? 90 : 0))
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    if expanded == c.id {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("Eingabe").font(Typo.captionStrong).foregroundStyle(Theme.inkTertiary)
                            Text(c.arguments).font(Typo.monoSmall).foregroundStyle(Theme.inkSecondary).textSelection(.enabled)
                            if !c.result.isEmpty {
                                Text("Ergebnis").font(Typo.captionStrong).foregroundStyle(Theme.inkTertiary).padding(.top, 4)
                                Text(String(c.result.prefix(1500))).font(Typo.monoSmall).foregroundStyle(Theme.inkSecondary).textSelection(.enabled)
                            }
                        }
                        .padding(12)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Theme.sunken, in: RoundedRectangle(cornerRadius: Theme.radiusS, style: .continuous))
                        .transition(.opacity)
                    }
                }
            }
        }
    }
}

/// Platzhalter, während ein Bild entsteht (im Chat).
struct ImagePlaceholder: View {
    var call: ToolCallRecord

    private var ratio: CGFloat {
        switch JSONValue.parse(call.arguments)?["aspect"]?.string ?? "square" {
        case "portrait": return 2.0 / 3.0
        case "landscape": return 3.0 / 2.0
        default: return 1
        }
    }

    var body: some View {
        ImageLoadingCard(ratio: ratio, startedAt: call.startedAt, label: "Erstellt Bild")
            .frame(maxWidth: ratio < 1 ? 280 : 380, alignment: .leading)
    }
}

/// Fläche im Zielformat mit diagonalem Schimmer und Sekundenzähler.
struct ImageLoadingCard: View {
    var ratio: CGFloat
    var startedAt: Date
    var label: String
    @State private var sweep = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous)
            .fill(Theme.sunken)
            .aspectRatio(ratio, contentMode: .fit)
            .overlay {
                if !reduceMotion {
                    GeometryReader { geo in
                        LinearGradient(colors: [.clear, .white.opacity(0.8), .clear], startPoint: .leading, endPoint: .trailing)
                            .frame(width: geo.size.width * 0.55, height: geo.size.height * 2)
                            .rotationEffect(.degrees(18))
                            .offset(x: sweep ? geo.size.width * 1.2 : -geo.size.width * 0.8, y: -geo.size.height * 0.5)
                    }
                    .allowsHitTesting(false)
                }
            }
            .overlay {
                Jelly(size: 44, mood: .thinking)
            }
            .overlay(alignment: .bottomLeading) {
                TimelineView(.periodic(from: startedAt, by: 1)) { ctx in
                    HStack(spacing: 6) {
                        Image(systemName: "photo")
                        Text("\(label.replacingOccurrences(of: " …", with: "")) · \(Int(max(0, ctx.date.timeIntervalSince(startedAt)))) s")
                            .monospacedDigit()
                    }
                    .font(Typo.footnoteMedium)
                    .foregroundStyle(Theme.inkSecondary)
                    .padding(14)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous))
            .onAppear {
                guard !reduceMotion else { return }
                withAnimation(.linear(duration: 1.8).repeatForever(autoreverses: false)) { sweep = true }
            }
            .accessibilityElement(children: .combine)
            .accessibilityLabel("Bild wird erstellt")
    }
}

struct ChainRunCard: View {
    var run: ChainRun
    @Environment(AppStore.self) private var store

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 8) {
                Image(systemName: "link").foregroundStyle(Theme.accent)
                Text(run.chainName).font(Typo.callout.weight(.semibold)).foregroundStyle(Theme.ink)
                Spacer()
                Text("\(run.steps.filter { $0.status == .done }.count)/\(run.steps.count)")
                    .font(Typo.caption).monospacedDigit().foregroundStyle(Theme.inkTertiary)
            }
            ForEach(Array(run.steps.enumerated()), id: \.offset) { i, s in
                HStack(alignment: .top, spacing: 10) {
                    ZStack {
                        Circle().fill(s.status == .done ? Theme.accent : Theme.accentSoft).frame(width: 22, height: 22)
                        switch s.status {
                        case .done: Image(systemName: "checkmark").font(.system(size: 10, weight: .bold)).foregroundStyle(.white)
                        case .running: ProgressView().controlSize(.mini)
                        case .failed: Image(systemName: "xmark").font(.system(size: 10, weight: .bold)).foregroundStyle(Theme.danger)
                        case .pending: Text("\(i + 1)").font(.system(size: 11, weight: .semibold)).foregroundStyle(Theme.accent)
                        }
                    }
                    VStack(alignment: .leading, spacing: 3) {
                        HStack {
                            Text(s.title).font(Typo.callout.weight(.medium)).foregroundStyle(Theme.ink)
                            if let m = s.modelLabel { Text("· \(m)").font(Typo.caption).foregroundStyle(Theme.inkTertiary).lineLimit(1) }
                        }
                        if !s.output.isEmpty && s.imageID == nil && i < run.steps.count - 1 {
                            Text(s.output).font(Typo.caption).foregroundStyle(Theme.inkSecondary).lineLimit(3)
                        }
                    }
                }
            }
        }
        .card(padding: 14)
    }
}

struct ErrorBanner: View {
    var text: String
    var retry: () -> Void
    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            Jelly(size: 22, mood: .sad)
                .padding(.top, -2)
            Text(text).font(Typo.callout).foregroundStyle(Theme.ink).fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
            Button("Erneut", action: retry)
                .font(Typo.callout.weight(.semibold))
                .buttonStyle(.plain)
                .foregroundStyle(Theme.accent)
        }
        .padding(14)
        .background(Theme.warningTint, in: RoundedRectangle(cornerRadius: Theme.radiusS, style: .continuous))
    }
}

struct StatsSheet: View {
    var message: Message
    var body: some View {
        NavigationStack {
            List {
                if let l = message.modelLabel { LabeledContent("Modell", value: l) }
                LabeledContent("Zeit", value: Fmt.time(message.createdAt))
                if let s = message.stats {
                    if let i = s.inputTokens { LabeledContent("Eingabe-Token", value: "\(i)") }
                    if let o = s.outputTokens { LabeledContent("Ausgabe-Token", value: "\(o)") }
                    if let t = s.tokensPerSecond { LabeledContent("Geschwindigkeit", value: String(format: "%.1f Token/s", t)) }
                    if let d = s.seconds { LabeledContent("Dauer", value: String(format: "%.1f s", d)) }
                }
                LabeledContent("Zeichen", value: "\(message.text.count)")
                if !message.toolCalls.isEmpty { LabeledContent("Werkzeuge", value: message.toolCalls.map(\.name).joined(separator: ", ")) }
            }
            .scrollContentBackground(.hidden)
            .navigationTitle("Details")
            .navigationBarTitleDisplayMode(.inline)
        }
    }
}

// MARK: - Bilder

struct GeneratedImagesGrid: View {
    var ids: [String]
    @Environment(AppStore.self) private var store
    @State private var viewer: GeneratedImage?
    @Namespace private var zoom

    var body: some View {
        let imgs = ids.compactMap { store.image($0) }
        LazyVGrid(columns: [GridItem(.adaptive(minimum: imgs.count == 1 ? 260 : 150), spacing: 10)], alignment: .leading, spacing: 10) {
            ForEach(imgs) { g in
                Button { viewer = g } label: {
                    StoredImage(name: g.storedName)
                        .aspectRatio(g.width > 0 && g.height > 0 ? CGFloat(g.width) / CGFloat(g.height) : 1, contentMode: .fit)
                        .clipShape(RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous))
                        .softShadow()
                        .matchedTransitionSource(id: g.id, in: zoom)
                }
                .buttonStyle(.plain)
                .transition(.scale(scale: 0.96).combined(with: .opacity))
                .accessibilityLabel("Erzeugtes Bild: \(g.prompt)")
            }
        }
        .frame(maxWidth: imgs.count == 1 ? 420 : .infinity, alignment: .leading)
        .fullScreenCover(item: $viewer) { g in
            ImageViewer(image: g)
                .navigationTransition(.zoom(sourceID: g.id, in: zoom))
        }
    }
}

struct StoredImage: View {
    var name: String
    var folder: URL = AppPaths.images
    var body: some View {
        #if canImport(UIKit)
        if let ui = ImageCacheStore.shared.image(folder.appendingPathComponent(name)) {
            Image(uiImage: ui).resizable()
        } else {
            Rectangle().fill(Theme.accentFaint).overlay(Image(systemName: "photo").foregroundStyle(Theme.inkTertiary))
        }
        #else
        Rectangle().fill(Theme.accentFaint)
        #endif
    }
}

#if canImport(UIKit)
@MainActor
final class ImageCacheStore {
    static let shared = ImageCacheStore()
    private let cache = NSCache<NSURL, UIImage>()
    func image(_ url: URL) -> UIImage? {
        if let i = cache.object(forKey: url as NSURL) { return i }
        guard let i = UIImage(contentsOfFile: url.path) else { return nil }
        cache.setObject(i, forKey: url as NSURL)
        return i
    }
}
#endif
