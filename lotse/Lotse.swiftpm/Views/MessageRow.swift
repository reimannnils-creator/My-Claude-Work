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
    @Environment(SessionManager.self) private var sessions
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
                        if !session.conversation.isIncognito {
                            Button {
                                ChatBranching.branch(session: session, at: message.id, store: store, sessions: sessions)
                            } label: { Label("Ab hier verzweigen", systemImage: "arrow.triangle.branch") }
                        }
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

/// Chat ab einer Nachricht in einem neuen Chat fortsetzen (wie „Branch“ bei ChatGPT).
@MainActor
enum ChatBranching {
    static func branch(session: ChatSession, at messageID: String, store: AppStore, sessions: SessionManager) {
        guard !session.isGenerating else { return }
        // ungesicherte Änderungen zuerst speichern, damit der Zweig den aktuellen Stand enthält
        session.persist()
        guard let id = store.branch(session.id, upTo: messageID) else {
            store.show("Verzweigen nicht möglich", symbol: "exclamationmark.triangle.fill", error: true)
            return
        }
        sessions.open(id)
        store.show("Neuer Zweig geöffnet", symbol: "arrow.triangle.branch")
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
    @Environment(SessionManager.self) private var sessions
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
        let files = st?.fileIDs ?? (message.fileIDs ?? [])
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
                JellyStatus(text: (st.status ?? "Denkt nach") + " …", mood: .thinking)
                    .padding(.vertical, 2)
            }
            if let status = st?.status, !text.isEmpty, !toolCalls.contains(where: { $0.status == .running }) {
                JellyStatus(text: status + " …", mood: .thinking)
            }
            if !images.isEmpty {
                GeneratedImagesGrid(ids: images)
            }
            if !files.isEmpty {
                GeneratedFilesList(ids: files)
            }
            if let err = message.error, st == nil {
                ErrorBanner(text: err) {
                    session.regenerate(message.id)
                }
            }
            // Aktionen (Kopieren, Neu, Mehr) unter jeder fertigen Antwort, nicht nur unter der letzten
            if st == nil && message.error == nil && (isLast || !displayedText.isEmpty) {
                footer
                    .padding(.top, -2)
                    .transition(.opacity)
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

    /// Nur drei Knöpfe: Kopieren, Neu, Mehr. Herkunft und Geschwindigkeit stehen unter „Mehr → Details“.
    @ViewBuilder private var footer: some View {
        HStack(spacing: 2) {
            ActionIcon(symbol: copied ? "checkmark" : "doc.on.doc", label: copied ? "Kopiert" : "Kopieren", tint: copied ? Theme.success : nil) {
                copy(displayedText)
                withAnimation(Theme.quick) { copied = true }
                Task {
                    try? await Task.sleep(nanoseconds: 1_500_000_000)
                    withAnimation(Theme.quick) { copied = false }
                }
            }
            // Neu generieren löscht alles danach – deshalb nur unter der letzten Antwort
            if isLast {
            ActionIcon(symbol: "arrow.clockwise", label: "Neu generieren") {
                session.regenerate(message.id)
            }
            }
            moreMenu
            if !message.alternatives.isEmpty {
                alternativesPager
                    .padding(.leading, 6)
            }
            Spacer(minLength: 8)
        }
        .padding(.leading, -8)
    }

    private var moreMenu: some View {
        Menu {
            Button {
                Speaker.shared.toggle(displayedText, id: message.id, voice: store.settings.speechVoice, rate: store.settings.speechRate)
            } label: {
                Label(Speaker.shared.speakingID == message.id ? "Vorlesen stoppen" : "Vorlesen", systemImage: "speaker.wave.2")
            }
            ShareLink(item: displayedText) { Label("Teilen", systemImage: "square.and.arrow.up") }
            if isLast {
            Menu {
                ForEach(ModelMenuItems.quick(store: store), id: \.self) { ref in
                    Button { session.regenerate(message.id, using: ref) } label: {
                        Label(store.displayName(ref), systemImage: store.symbol(for: ref))
                    }
                }
            } label: {
                Label("Neu generieren mit …", systemImage: "arrow.triangle.branch")
            }
            }
            Button { store.addMemory(String(displayedText.prefix(300)), source: .user); store.show("Gemerkt", symbol: "bookmark.fill") } label: {
                Label("Merken", systemImage: "bookmark")
            }
            // 1.4: Merkliste und Weiterbearbeiten
            Button {
                Library14.shared.toggleStar(text: displayedText, chatTitle: session.conversation.title,
                                            conversationID: session.conversation.id, messageID: message.id)
                store.show(Library14.shared.isStarred(message.id) ? "Gemerkt – unter Wissen → Gemerkt" : "Nicht mehr gemerkt", symbol: "star")
            } label: {
                Label(Library14.shared.isStarred(message.id) ? "Nicht mehr merken" : "Merken (Stern)",
                      systemImage: Library14.shared.isStarred(message.id) ? "star.slash" : "star")
            }
            Button {
                _ = Library14.shared.addNote(title: session.conversation.title, body: displayedText)
                store.show("Als Notiz gesichert", symbol: "note.text")
            } label: { Label("Als Notiz sichern", systemImage: "note.text") }
            Menu {
                ForEach(AnswerActions.all) { a in
                    Button {
                        guard !session.isGenerating else { return }
                        // angefangenen Entwurf samt Anhängen behalten
                        let draft = session.draft
                        let attachments = session.draftAttachments
                        session.draftAttachments = []
                        session.send(AnswerActions.message(a, answer: displayedText))
                        session.draft = draft
                        session.draftAttachments = attachments
                    } label: { Label(a.title, systemImage: a.symbol) }
                }
            } label: {
                Label("Weiterbearbeiten", systemImage: "wand.and.rays")
            }
            Button { showStats = true } label: { Label("Details", systemImage: "info.circle") }
            if !session.conversation.isIncognito {
                Button {
                    ChatBranching.branch(session: session, at: message.id, store: store, sessions: sessions)
                } label: { Label("Ab hier in neuem Chat weiter", systemImage: "arrow.triangle.branch") }
            }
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
                            // Bugfix: sehr lange Eingaben (ganze Dateien) machten die Liste träge – gekürzt anzeigen
                            Text(c.arguments.count > 3_000 ? String(c.arguments.prefix(3_000)) + " …" : c.arguments)
                                .font(Typo.monoSmall).foregroundStyle(Theme.inkSecondary).textSelection(.enabled)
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
                GeometryReader { geo in
                    Illustration(kind: .images)
                        .frame(width: geo.size.width * 0.78)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                }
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
    @State private var expanded: Set<Int> = []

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
                            let open = expanded.contains(i)
                            Text(s.output)
                                .font(Typo.caption)
                                .foregroundStyle(Theme.inkSecondary)
                                .lineLimit(open ? nil : 3)
                                .textSelection(.enabled)
                            if s.output.count > 160 {
                                Button {
                                    withAnimation(Theme.quick) {
                                        if open { expanded.remove(i) } else { expanded.insert(i) }
                                    }
                                } label: {
                                    Text(open ? "Weniger" : "Ganz anzeigen")
                                        .font(Typo.caption.weight(.semibold))
                                        .foregroundStyle(Theme.accent)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }
            }
        }
        .card(padding: 14)
    }
}

/// Fehler ruhig zeigen: traurige Qualle, Ursache, ein Knopf.
struct ErrorBanner: View {
    var text: String
    var retry: () -> Void
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Jelly(size: 30, mood: .sad)
                .padding(.top, -4)
            VStack(alignment: .leading, spacing: 4) {
                Text("Das hat nicht geklappt")
                    .font(Typo.subhead.weight(.semibold))
                    .foregroundStyle(Theme.ink)
                Text(text)
                    .font(Typo.footnote)
                    .foregroundStyle(Theme.inkSecondary)
                    .lineLimit(4)
                    .fixedSize(horizontal: false, vertical: true)
                Button(action: retry) {
                    Label("Erneut versuchen", systemImage: "arrow.clockwise")
                        .font(Typo.footnoteMedium.weight(.semibold))
                }
                .buttonStyle(.plain)
                .foregroundStyle(Theme.accent)
                .padding(.top, 4)
            }
            Spacer(minLength: 0)
        }
        .padding(14)
        .background(Theme.sunken, in: RoundedRectangle(cornerRadius: Theme.radiusM, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

struct StatsSheet: View {
    var message: Message
    var body: some View {
        NavigationStack {
            List {
                if let l = message.modelLabel { LabeledContent("Modell", value: l) }
                if let r = message.modelRef { LabeledContent("Herkunft", value: r.isApple ? "Auf dem Gerät" : (r.isLocal ? "Lokal" : "Cloud")) }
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
