// MessageRow.swift – Nutzer- und KI-Nachrichten mit Anhängen, Werkzeugen, Gedanken, Bildern und Aktionen.

import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

struct MessageRow: View {
    var message: Message
    var session: ChatSession

    var body: some View {
        if message.role == .user {
            UserBubble(message: message, session: session)
        } else {
            AssistantMessage(message: message, session: session)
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
                    .padding(.horizontal, 16)
                    .padding(.vertical, 11)
                    .background(Theme.accentSoft, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                    .textSelection(.enabled)
                    .frame(maxWidth: 560, alignment: .trailing)
                    .contextMenu {
                        Button { copy(message.text) } label: { Label("Kopieren", systemImage: "doc.on.doc") }
                        Button { editText = message.text; editing = true } label: { Label("Bearbeiten & neu senden", systemImage: "pencil") }
                        Button(role: .destructive) { session.delete(message.id) } label: { Label("Löschen", systemImage: "trash") }
                    }
            }
        }
        .frame(maxWidth: .infinity, alignment: .trailing)
        .padding(.leading, 40)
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
    @Environment(AppStore.self) private var store
    @State private var showReasoning = false
    @State private var showStats = false
    @State private var altIndex: Int?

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
        VStack(alignment: .leading, spacing: 10) {
            header(streaming: st != nil)
            if !reasoning.isEmpty {
                ReasoningDisclosure(text: reasoning, live: st != nil && text.isEmpty, expanded: $showReasoning)
            }
            if !toolCalls.isEmpty {
                ToolActivityList(calls: toolCalls)
            }
            if let chain {
                ChainRunCard(run: chain)
            }
            if !text.isEmpty {
                MarkdownView(text: text, streaming: st != nil)
            } else if let st, st.isThinking, !toolCalls.contains(where: { $0.status == .running }) {
                HStack(spacing: 10) {
                    if let status = st.status {
                        ShimmerText(text: status + " …")
                    } else {
                        TypingDots()
                    }
                }
                .padding(.vertical, 4)
            }
            if let status = st?.status, !text.isEmpty, !toolCalls.contains(where: { $0.status == .running }) {
                ShimmerText(text: status + " …")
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
                actions
                    .padding(.top, 2)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .sheet(isPresented: $showStats) {
            StatsSheet(message: message)
                .presentationDetents([.height(320)])
        }
    }

    private var displayedText: String {
        if let i = altIndex, i < message.alternatives.count { return message.alternatives[i] }
        return message.text
    }

    private func header(streaming: Bool) -> some View {
        HStack(spacing: 7) {
            Image(systemName: store.symbol(for: message.modelRef))
                .font(.system(size: 11, weight: .semibold))
                .foregroundStyle(.white)
                .frame(width: 22, height: 22)
                .background(Theme.accent.gradient, in: Circle())
            Text(message.modelLabel ?? store.settings.assistantName)
                .font(Typo.captionStrong)
                .foregroundStyle(Theme.inkSecondary)
            if streaming {
                ProgressView().controlSize(.mini)
            }
            Spacer()
            if !message.alternatives.isEmpty && !streaming {
                alternativesPager
            }
        }
    }

    private var alternativesPager: some View {
        let total = message.alternatives.count + 1
        let current = (altIndex ?? message.alternatives.count) + 1
        return HStack(spacing: 6) {
            Button {
                let i = (altIndex ?? message.alternatives.count) - 1
                if i >= 0 { withAnimation(Theme.quick) { altIndex = i } }
            } label: { Image(systemName: "chevron.left") }
                .disabled(current <= 1)
            Text("\(current)/\(total)").font(Typo.caption).monospacedDigit()
            Button {
                let i = (altIndex ?? message.alternatives.count) + 1
                withAnimation(Theme.quick) { altIndex = i >= message.alternatives.count ? nil : i }
            } label: { Image(systemName: "chevron.right") }
                .disabled(current >= total)
        }
        .font(.caption.weight(.semibold))
        .foregroundStyle(Theme.inkSecondary)
        .buttonStyle(.plain)
    }

    private var actions: some View {
        HStack(spacing: 4) {
            ActionIcon(symbol: "doc.on.doc", label: "Kopieren") {
                copy(displayedText)
                store.show("Kopiert", symbol: "doc.on.doc.fill")
            }
            ActionIcon(symbol: "arrow.clockwise", label: "Neu generieren") {
                session.regenerate(message.id)
            }
            ActionIcon(symbol: Speaker.shared.speakingID == message.id ? "stop.circle" : "speaker.wave.2", label: "Vorlesen") {
                Speaker.shared.toggle(displayedText, id: message.id, voice: store.settings.speechVoice, rate: store.settings.speechRate)
            }
            ShareLink(item: displayedText) {
                Image(systemName: "square.and.arrow.up")
                    .font(.system(size: 14, weight: .medium))
                    .frame(width: 34, height: 32)
            }
            .foregroundStyle(Theme.inkSecondary)
            .accessibilityLabel("Teilen")
            ActionIcon(symbol: message.feedback == 1 ? "hand.thumbsup.fill" : "hand.thumbsup", label: "Gute Antwort") {
                session.setFeedback(message.id, 1)
            }
            ActionIcon(symbol: message.feedback == -1 ? "hand.thumbsdown.fill" : "hand.thumbsdown", label: "Schlechte Antwort") {
                session.setFeedback(message.id, -1)
            }
            Menu {
                Menu {
                    ForEach(ModelMenuItems.quick(store: store), id: \.self) { ref in
                        Button { session.regenerate(message.id, using: ref) } label: {
                            Label(store.displayName(ref), systemImage: store.symbol(for: ref))
                        }
                    }
                } label: {
                    Label("Neu generieren mit …", systemImage: "arrow.triangle.branch")
                }
                Button { showStats = true } label: { Label("Details", systemImage: "info.circle") }
                Button { store.addMemory(String(displayedText.prefix(300)), source: .user); store.show("Gemerkt", symbol: "brain") } label: {
                    Label("Als Erinnerung speichern", systemImage: "brain")
                }
                Button(role: .destructive) { session.delete(message.id) } label: { Label("Löschen", systemImage: "trash") }
            } label: {
                Image(systemName: "ellipsis")
                    .font(.system(size: 14, weight: .medium))
                    .frame(width: 34, height: 32)
                    .contentShape(Rectangle())
            }
            .foregroundStyle(Theme.inkSecondary)
            .accessibilityLabel("Mehr")
            Spacer()
            if store.settings.showTokenStats, let tps = message.stats?.tokensPerSecond, tps > 0 {
                Text(String(format: "%.0f tok/s", tps))
                    .font(Typo.caption)
                    .monospacedDigit()
                    .foregroundStyle(Theme.inkTertiary)
            }
        }
    }
}

struct ActionIcon: View {
    var symbol: String
    var label: String
    var action: () -> Void
    var body: some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.system(size: 14, weight: .medium))
                .contentTransition(.symbolEffect(.replace))
                .frame(width: 34, height: 32)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .foregroundStyle(Theme.inkSecondary)
        .accessibilityLabel(label)
    }
}

struct ReasoningDisclosure: View {
    var text: String
    var live: Bool
    @Binding var expanded: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Button {
                withAnimation(Theme.spring) { expanded.toggle() }
            } label: {
                HStack(spacing: 6) {
                    Image(systemName: "brain.head.profile")
                    if live {
                        ShimmerText(text: "Denkt nach")
                    } else {
                        Text("Gedankengang").font(Typo.callout.weight(.medium))
                    }
                    Image(systemName: "chevron.right")
                        .font(.caption.weight(.bold))
                        .rotationEffect(.degrees(expanded ? 90 : 0))
                }
                .foregroundStyle(Theme.inkSecondary)
            }
            .buttonStyle(.plain)
            if expanded {
                Text(text)
                    .font(Typo.callout)
                    .foregroundStyle(Theme.inkSecondary)
                    .lineSpacing(3)
                    .padding(.leading, 12)
                    .overlay(alignment: .leading) {
                        Rectangle().fill(Theme.accentLine).frame(width: 2)
                    }
                    .textSelection(.enabled)
                    .transition(.opacity.combined(with: .move(edge: .top)))
            }
        }
    }
}

struct ToolActivityList: View {
    var calls: [ToolCallRecord]
    @State private var expanded: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            ForEach(calls) { c in
                VStack(alignment: .leading, spacing: 6) {
                    Button {
                        withAnimation(Theme.quick) { expanded = expanded == c.id ? nil : c.id }
                    } label: {
                        HStack(spacing: 8) {
                            Group {
                                switch c.status {
                                case .running, .pending: ProgressView().controlSize(.mini)
                                case .done: Image(systemName: ToolLabels.symbol(c.name)).foregroundStyle(Theme.accent)
                                case .failed: Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(Theme.warning)
                                }
                            }
                            .frame(width: 18)
                            Text(c.status == .running ? ToolLabels.running(c.name) : ToolLabels.done(c.name))
                                .font(Typo.callout.weight(.medium))
                                .foregroundStyle(Theme.inkSecondary)
                            Image(systemName: "chevron.right")
                                .font(.caption2.weight(.bold))
                                .foregroundStyle(Theme.inkTertiary)
                                .rotationEffect(.degrees(expanded == c.id ? 90 : 0))
                        }
                        .padding(.horizontal, 12)
                        .padding(.vertical, 7)
                        .background(Theme.accentFaint, in: Capsule())
                    }
                    .buttonStyle(.plain)
                    if expanded == c.id {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("Eingabe").font(Typo.captionStrong).foregroundStyle(Theme.inkTertiary)
                            Text(c.arguments).font(Typo.monoSmall).foregroundStyle(Theme.inkSecondary).textSelection(.enabled)
                            if !c.result.isEmpty {
                                Text("Ergebnis").font(Typo.captionStrong).foregroundStyle(Theme.inkTertiary)
                                Text(String(c.result.prefix(1500))).font(Typo.monoSmall).foregroundStyle(Theme.inkSecondary).textSelection(.enabled)
                            }
                        }
                        .padding(12)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Theme.codeBackground, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
                        .transition(.opacity)
                    }
                }
            }
        }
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
            Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(Theme.warning)
            Text(text).font(Typo.callout).foregroundStyle(Theme.ink).fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
            Button("Erneut", action: retry)
                .font(Typo.callout.weight(.semibold))
                .buttonStyle(.plain)
                .foregroundStyle(Theme.accent)
        }
        .padding(14)
        .background(Color(hex: 0xFFF7ED), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Color(hex: 0xFED7AA), lineWidth: 0.75))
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
                        .overlay(RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous).strokeBorder(Theme.hairline, lineWidth: 0.5))
                        .shadow(color: .black.opacity(0.06), radius: 12, y: 6)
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
