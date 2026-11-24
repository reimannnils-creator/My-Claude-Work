import SwiftUI

struct TutorMessage: Identifiable, Equatable {
    let id = UUID()
    let role: ChatMessage.Role
    var text: String
}

/// Zustand des Tutor-Chats (Antwort wächst während des Streamens).
@MainActor
final class TutorModel: ObservableObject {
    @Published var messages: [TutorMessage] = []
    @Published var isStreaming = false
    @Published var errorText: String? = nil

    private var task: Task<Void, Never>? = nil

    func send(_ text: String, engine: LLMEngine, systemPrompt: String) {
        let trimmed = text.bvTrimmed
        guard !trimmed.isEmpty, !isStreaming else { return }

        errorText = nil
        messages.append(TutorMessage(role: .user, text: trimmed))
        let reply = TutorMessage(role: .assistant, text: "")
        messages.append(reply)
        let replyID = reply.id

        // Verlauf (ohne die leere Antwort), auf die letzten 12 Nachrichten begrenzt.
        var history: [ChatMessage] = [ChatMessage(.system, systemPrompt)]
        let recent = messages.dropLast().suffix(12)
        for message in recent {
            history.append(ChatMessage(message.role, message.text))
        }

        isStreaming = true
        task = Task { [weak self] in
            do {
                for try await chunk in engine.stream(history, maxTokens: 800) {
                    if Task.isCancelled { break }
                    self?.append(chunk, to: replyID)
                }
            } catch {
                if !(error is CancellationError) {
                    self?.errorText = error.localizedDescription
                }
            }
            self?.finishStreaming(replyID)
        }
    }

    func stop() {
        task?.cancel()
    }

    func clear() {
        task?.cancel()
        messages = []
        errorText = nil
        isStreaming = false
    }

    private func append(_ chunk: String, to id: UUID) {
        guard let index = messages.firstIndex(where: { $0.id == id }) else { return }
        messages[index].text += chunk
    }

    private func finishStreaming(_ id: UUID) {
        isStreaming = false
        // Leere Antwort entfernen, damit keine leere Blase stehen bleibt.
        if let index = messages.firstIndex(where: { $0.id == id }), messages[index].text.bvTrimmed.isEmpty {
            messages.remove(at: index)
        }
    }
}

/// Freier Chat mit Piks, dem Lerntutor.
struct TutorView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var engineStore: EngineStore

    var onOpenSettings: () -> Void

    init(onOpenSettings: @escaping () -> Void) {
        self.onOpenSettings = onOpenSettings
    }

    @StateObject private var model = TutorModel()
    @State private var input = ""
    @State private var engineReady = false
    @FocusState private var inputFocused: Bool

    private let suggestions = [
        "Erkläre mir den Unterschied zwischen „much“ und „many“.",
        "Frag mich fünf Vokabeln ab.",
        "Wie lerne ich Vokabeln am besten?"
    ]

    private var systemPrompt: String {
        let name = store.profile.firstName.bvTrimmed
        let age = store.profile.age
        var who = "Du sprichst mit "
        who += name.isEmpty ? "einem Schüler oder einer Schülerin" : name
        if age > 0 { who += " (\(age) Jahre alt)" }
        who += "."
        return "Du bist Piks, ein freundlicher Lerntutor in der App better/vok. " + who
            + " Antworte immer auf Deutsch, kurz, klar und ermutigend, in einfachen Worten, die zum Alter passen."
            + " Erkläre Schritt für Schritt und gib bei Hausaufgaben lieber einen Denkanstoß als sofort die fertige Lösung."
            + " Wenn du dir nicht sicher bist, sag es ehrlich."
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                if engineReady {
                    chat
                } else {
                    noEngineView
                }
            }
            .bvScreenBackground()
            .navigationTitle("Tutor")
            .navigationBarTitleDisplayMode(.inline)
            .onAppear { refreshEngine() }
            .onReceive(engineStore.objectWillChange) { _ in
                // objectWillChange feuert VOR der Änderung: eine Runde später neu prüfen.
                DispatchQueue.main.async { refreshEngine() }
            }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    if !model.messages.isEmpty {
                        Button {
                            model.clear()
                        } label: {
                            Image(systemName: "trash")
                        }
                        .accessibilityLabel("Chat leeren")
                    }
                }
            }
        }
    }

    /// Gewählte Engine, sonst die beste verfügbare.
    private func activeEngine() -> LLMEngine? {
        engineStore.currentEngine() ?? engineStore.bestAvailableEngine()
    }

    private func refreshEngine() {
        engineReady = activeEngine() != nil
    }

    // MARK: Chat

    private var chat: some View {
        VStack(spacing: 0) {
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(spacing: 12) {
                        if model.messages.isEmpty {
                            emptyState
                        }
                        ForEach(model.messages) { message in
                            bubble(message)
                                .id(message.id)
                        }
                        if let errorText = model.errorText {
                            Label(errorText, systemImage: "exclamationmark.triangle.fill")
                                .font(Font.bv(.footnote, .semibold))
                                .foregroundStyle(Theme.redDark)
                                .padding(12)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.redTint))
                        }
                        Color.clear.frame(height: 1).id("bottom")
                    }
                    .padding(.horizontal, 16)
                    .padding(.vertical, 12)
                    .bvReadable()
                }
                .scrollIndicators(.hidden)
                .scrollDismissesKeyboard(.interactively)
                .onChange(of: model.messages.last?.text) { _, _ in
                    proxy.scrollTo("bottom", anchor: .bottom)
                }
                .onChange(of: model.messages.count) { _, _ in
                    proxy.scrollTo("bottom", anchor: .bottom)
                }
            }
            inputBar
        }
    }

    private var emptyState: some View {
        VStack(spacing: 14) {
            PiksView()
                .frame(width: 150)
                .padding(.top, 16)
            Text("Hallo! Ich bin Piks.")
                .font(Font.bv(.title2, .heavy))
                .foregroundStyle(Theme.forest)
            Text("Frag mich alles zu deinem Schulstoff.")
                .font(Font.bv(.callout, .medium))
                .foregroundStyle(Theme.muted)
            VStack(spacing: 10) {
                ForEach(suggestions, id: \.self) { suggestion in
                    Button {
                        send(suggestion)
                    } label: {
                        Text(suggestion)
                            .font(Font.bv(.callout, .bold))
                            .foregroundStyle(Theme.forest)
                            .multilineTextAlignment(.leading)
                            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 6)
                            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Theme.leafTint))
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.top, 4)
        }
    }

    private func bubble(_ message: TutorMessage) -> some View {
        let isUser = message.role == .user
        let shown = isUser ? message.text : Self.visibleText(message.text)
        return HStack(alignment: .bottom, spacing: 8) {
            if isUser { Spacer(minLength: 40) }
            if !isUser {
                PiksView()
                    .frame(width: 38)
            }
            Group {
                if shown.isEmpty {
                    Text("Piks denkt nach …")
                        .italic()
                        .foregroundStyle(Theme.muted)
                } else {
                    Text(shown)
                        .foregroundStyle(isUser ? Color.white : Theme.ink)
                }
            }
            .font(Font.bv(.body, .medium))
            .padding(.horizontal, 14)
            .padding(.vertical, 10)
            .background(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .fill(isUser ? Theme.forest : Theme.card)
            )
            .overlay(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .stroke(isUser ? Color.clear : Theme.line, lineWidth: 2)
            )
            if !isUser { Spacer(minLength: 40) }
        }
        .frame(maxWidth: .infinity, alignment: isUser ? .trailing : .leading)
    }

    /// Entfernt „Denk“-Blöcke (<think> … </think>), die manche Modelle mitschicken.
    static func visibleText(_ raw: String) -> String {
        var text = raw
        while let open = text.range(of: "<think>") {
            if let close = text.range(of: "</think>", range: open.upperBound..<text.endIndex) {
                text.removeSubrange(open.lowerBound..<close.upperBound)
            } else {
                text.removeSubrange(open.lowerBound..<text.endIndex)
            }
        }
        return text.bvTrimmed
    }

    private var inputBar: some View {
        HStack(alignment: .bottom, spacing: 10) {
            TextField("Frag Piks etwas …", text: $input, axis: .vertical)
                .lineLimit(1...4)
                .focused($inputFocused)
                .font(Font.bv(.body, .medium))
                .padding(.horizontal, 14)
                .padding(.vertical, 12)
                .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Theme.card))
                .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).stroke(Theme.line, lineWidth: 2))

            Button {
                if model.isStreaming {
                    model.stop()
                } else {
                    send(input)
                }
            } label: {
                Image(systemName: model.isStreaming ? "stop.fill" : "arrow.up")
                    .font(.system(size: 18, weight: .heavy))
                    .foregroundStyle(Color.white)
                    .frame(width: 48, height: 48)
                    .background(Circle().fill(canSend || model.isStreaming ? Theme.forest : Theme.muted.opacity(0.4)))
            }
            .disabled(!model.isStreaming && !canSend)
            .accessibilityLabel(model.isStreaming ? "Antwort stoppen" : "Senden")
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
        .frame(maxWidth: Theme.maxContentWidth)
        .frame(maxWidth: .infinity)
        .background(Theme.cream.ignoresSafeArea(edges: .bottom))
    }

    private var canSend: Bool {
        !input.bvTrimmed.isEmpty && !model.isStreaming
    }

    private func send(_ text: String) {
        guard let engine = activeEngine() else { return }
        let prompt = systemPrompt
        model.send(text, engine: engine, systemPrompt: prompt)
        input = ""
        BVHaptics.tap()
    }

    // MARK: Ohne KI

    private var noEngineView: some View {
        VStack(spacing: 16) {
            Spacer()
            PiksView()
                .frame(width: 180)
            Text("Der Tutor braucht eine KI")
                .font(Font.bv(.title2, .heavy))
                .foregroundStyle(Theme.forest)
                .multilineTextAlignment(.center)
            Text("Wähle in den Einstellungen Apple Intelligence, lade ein Modell oder gib deinen eigenen Schlüssel ein. Lernen und Kurse funktionieren auch ohne.")
                .font(Font.bv(.callout, .medium))
                .foregroundStyle(Theme.muted)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 24)
            Button {
                onOpenSettings()
            } label: {
                Label("Zu den Einstellungen", systemImage: "gearshape.fill")
            }
            .buttonStyle(ChunkyButtonStyle(kind: .primary))
            .padding(.horizontal, 40)
            .frame(maxWidth: Theme.maxContentWidth)
            Spacer()
        }
        .frame(maxWidth: .infinity)
    }
}
