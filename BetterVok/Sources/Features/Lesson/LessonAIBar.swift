import SwiftUI
import PhotosUI

// ============================================================================
// KI in jeder Aufgabe: Hinweis in 3 Stufen, „Frag Prof. Fuchs“ (Sheet mit Streaming), Foto-Frage.
// Die Lösung zeigt die App nie selbst vor der Antwort. Die Hinweise kommen vom KI-Dienst (Stufe 3 verrät sie ebenfalls nicht).
// ============================================================================

@MainActor struct AIBar: View {
    @ObservedObject var draft: AnswerDraft
    let ctx: AskContext?
    var onAskFuchs: () -> Void
    @EnvironmentObject private var services: AppServices

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let h = draft.hintText {
                HStack(alignment: .top, spacing: 8) {
                    MascotView(kind: .piks, mood: .think, width: 44, animated: false, autoBlink: false)
                    Text(h).bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.ink)
                        .fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 0)
                }
                .padding(10)
                .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(Theme.honeyL))
                .accessibilityElement(children: .combine)
                .accessibilityLabel("Hinweis \(draft.hintLevel): \(h)")
            }
            HStack(spacing: 8) {
                chip(title: draft.hintLoading ? "Denkt nach …" : (draft.hintLevel >= 3 ? "Hinweis 3 von 3" : "Hinweis \(draft.hintLevel + 1)"), icon: "star") { hint() }
                    .disabled(draft.hintLoading || draft.hintLevel >= 3 || ctx == nil)
                chip(title: "Prof. Fuchs", icon: "talk") { onAskFuchs() }
                    .disabled(ctx == nil)
                Spacer(minLength: 0)
            }
        }
    }

    private func chip(title: String, icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 6) {
                ArtIcon.il(icon, 20)
                Text(title).bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.ink)
            }
            .padding(.horizontal, 12)
            .frame(minHeight: 44)
            .background(Capsule().fill(Theme.snow))
            .liftSmall()
            .contentShape(Capsule())
        }
        .buttonStyle(PressableStyle(scale: 0.95))
    }

    private func hint() {
        guard let cx = ctx else { return }
        let level = draft.hintLevel + 1
        draft.hintLoading = true
        Task {
            let text = await services.ai.hint(level: level, ctx: cx)
            draft.hintLevel = level
            draft.hintText = text
            draft.hintLoading = false
        }
    }
}

// MARK: - Prof. Fuchs

struct FuchsMessage: Identifiable, Equatable {
    let id = UUID()
    var fromUser: Bool
    var text: String
    var photo: Bool = false
}

@MainActor struct FuchsSheet: View {
    enum Mode { case ask, why }
    let mode: Mode
    let ctx: AskContext?
    let answered: Bool

    @EnvironmentObject private var services: AppServices
    @Environment(\.dismiss) private var dismiss
    @State private var messages: [FuchsMessage] = []
    @State private var input = ""
    @State private var busy = false
    @State private var photoItem: PhotosPickerItem? = nil
    @State private var photoData: Data? = nil
    @State private var work: Task<Void, Never>? = nil

    private let suggestions = ["Erklär es mir einfacher.", "Gib mir ein Beispiel.", "Wie merke ich mir das?"]

    var body: some View {
        VStack(spacing: 0) {
            header
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(alignment: .leading, spacing: 10) {
                        if !services.ai.isAIAvailable {
                            NoticeCard(style: .warn, text: "Keine KI verbunden.", detail: "Prof. Fuchs antwortet dann nur mit einfachen Regeln. Wähle in den Einstellungen unter KI ein Modell.")
                        }
                        if messages.isEmpty && mode == .ask {
                            Text(answered ? "Frag mich, warum die Lösung so ist." : "Frag mich nach Hilfe. Die Lösung verrate ich erst, wenn du geantwortet hast.")
                                .bvFont(16, .bold).foregroundStyle(Theme.wolf)
                            FlowLayout(spacing: 8, lineSpacing: 8) {
                                ForEach(suggestions, id: \.self) { s in
                                    BVChip(title: s) { send(s) }
                                }
                            }
                        }
                        ForEach(messages) { m in
                            bubble(m).id(m.id)
                        }
                        if busy && (messages.last?.fromUser ?? true) {
                            HStack(spacing: 8) { ProgressView(); Text("Prof. Fuchs überlegt …").bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf) }
                        }
                        Color.clear.frame(height: 1).id("end")
                    }
                    .padding(16)
                }
                .onChange(of: messages) { _, _ in withAnimation { proxy.scrollTo("end", anchor: .bottom) } }
            }
            if mode == .ask || !messages.isEmpty { inputBar }
        }
        .bvSheetStyle([.large])
        .onAppear { if mode == .why && messages.isEmpty { runWhy() } }
        .onDisappear { work?.cancel() }
        .onChange(of: photoItem) { _, item in loadPhoto(item) }
    }

    private var header: some View {
        HStack(spacing: 10) {
            MascotView(kind: .fuchs, mood: busy ? .think : .idle, width: 64, talking: busy)
            VStack(alignment: .leading, spacing: 1) {
                Text("Prof. Fuchs").bvDisplay(22, relativeTo: .title3).foregroundStyle(Theme.ink)
                Text(mode == .why ? "Warum ist das so?" : "Fragen zu dieser Aufgabe").bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            }
            Spacer()
            Button { dismiss() } label: {
                ArtIcon.ic("x", 22, tint: Theme.wolf).frame(width: 44, height: 44).contentShape(Rectangle())
            }
            .buttonStyle(PressableStyle(scale: 0.9))
            .accessibilityLabel("Schließen")
        }
        .padding(.horizontal, 16)
        .padding(.top, 14)
    }

    private func bubble(_ m: FuchsMessage) -> some View {
        HStack {
            if m.fromUser { Spacer(minLength: 40) }
            Text(m.text.isEmpty ? "…" : m.text)
                .bvFont(16, m.fromUser ? .heavy : .bold)
                .foregroundStyle(m.fromUser ? Theme.snow : Theme.ink)
                .padding(.horizontal, 14).padding(.vertical, 10)
                .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(m.fromUser ? Theme.blue : Theme.polar))
                .textSelection(.enabled)
            if !m.fromUser { Spacer(minLength: 40) }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel((m.fromUser ? "Du: " : "Prof. Fuchs: ") + m.text)
    }

    private var inputBar: some View {
        VStack(spacing: 6) {
            if photoData != nil {
                HStack {
                    ArtIcon.ic("image", 18, tint: Theme.blue)
                    Text(services.ai.visionAvailable ? "Foto angehängt. Das Modell sieht es direkt." : "Foto angehängt. Das Modell versteht keine Bilder, die Texterkennung liest nur den Text darauf.")
                        .bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf)
                    Spacer()
                    Button("Entfernen") { photoData = nil; photoItem = nil }.bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.redInk).frame(minHeight: 44)
                }
                .padding(.horizontal, 16)
            }
            HStack(spacing: 8) {
                PhotosPicker(selection: $photoItem, matching: .images) {
                    ArtIcon.ic("camera", 24, tint: Theme.blue).frame(width: 48, height: 48).background(Circle().fill(Theme.blueL))
                }
                .accessibilityLabel("Foto zur Frage anhängen")
                BVField(placeholder: "Deine Frage", text: $input, capitalization: .sentences) { send(input) }
                Button { send(input) } label: {
                    ArtIcon.ic("send", 22, tint: .white).frame(width: 48, height: 48).background(Circle().fill(Theme.green))
                }
                .buttonStyle(PressableStyle(scale: 0.92))
                .disabled(busy || (input.bvTrimmed.isEmpty && photoData == nil))
                .accessibilityLabel("Frage senden")
            }
            .padding(.horizontal, 16)
        }
        .padding(.vertical, 8)
        .background(Theme.snow.shadow(color: Theme.shadowBase.opacity(0.12), radius: 8, x: 0, y: -4))
    }

    // MARK: Aktionen

    private func loadPhoto(_ item: PhotosPickerItem?) {
        guard let item = item else { return }
        Task {
            if let d = try? await item.loadTransferable(type: Data.self), let j = ImageTools.jpegData(fromAny: d) { photoData = j }
        }
    }

    private func runWhy() {
        guard let cx = ctx else { return }
        busy = true
        work = Task {
            let text = await services.ai.explainWhy(ctx: cx)
            if Task.isCancelled { return }
            messages.append(FuchsMessage(fromUser: false, text: text))
            busy = false
        }
    }

    private func send(_ raw: String) {
        let q = raw.bvTrimmed
        guard let cx = ctx, !busy, (!q.isEmpty || photoData != nil) else { return }
        let question = q.isEmpty ? "Was siehst du auf dem Foto? Hilf mir bei dieser Aufgabe." : q
        let image = photoData
        messages.append(FuchsMessage(fromUser: true, text: question, photo: image != nil))
        input = ""
        photoData = nil
        photoItem = nil
        busy = true
        let guarded = answered ? question : "[Der Schüler hat die Aufgabe noch nicht beantwortet. Verrate die Lösung nicht, gib nur Hilfen.] " + question
        let stream: AsyncThrowingStream<String, Error>
        if let img = image {
            stream = services.ai.askAboutPhoto(img, question: guarded, ctx: cx)
        } else {
            stream = services.ai.ask(guarded, ctx: cx)
        }
        let reply = FuchsMessage(fromUser: false, text: "")
        messages.append(reply)
        work = Task {
            do {
                for try await chunk in stream {
                    if Task.isCancelled { return }
                    if let i = messages.firstIndex(where: { $0.id == reply.id }) { messages[i].text += chunk }
                }
            } catch {
                if let i = messages.firstIndex(where: { $0.id == reply.id }) {
                    let msg = error.localizedDescription
                    messages[i].text = messages[i].text.isEmpty ? "Das hat nicht geklappt. \(msg)" : messages[i].text + "\n\n(Abgebrochen: \(msg))"
                }
            }
            busy = false
        }
    }
}
