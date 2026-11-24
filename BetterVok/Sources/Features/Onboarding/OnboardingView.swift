import SwiftUI

/// Willkommen → Vorname → Nachname → Alter → „Besseres Gedächtnis importieren?“
struct OnboardingView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var engineStore: EngineStore

    private enum Step: Int, CaseIterable {
        case welcome, firstName, lastName, age, memory
    }

    @State private var step: Step = .welcome
    @State private var firstName = ""
    @State private var lastName = ""
    @State private var age = 13
    /// Gewählte Engine; nil heißt „Später“.
    @State private var chosen: EngineKind? = nil
    @State private var byokKey = ""
    @FocusState private var fieldFocused: Bool

    var body: some View {
        VStack(spacing: 0) {
            topBar
            ZStack {
                switch step {
                case .welcome: welcomeStep
                case .firstName: nameStep(title: "Wie heißt du?", placeholder: "Vorname", text: $firstName)
                case .lastName: nameStep(title: "Und dein Nachname?", placeholder: "Nachname", text: $lastName)
                case .age: ageStep
                case .memory: memoryStep
                }
            }
            .id(step)
            .transition(.asymmetric(insertion: .move(edge: .trailing).combined(with: .opacity),
                                    removal: .move(edge: .leading).combined(with: .opacity)))
            .frame(maxHeight: .infinity)
            bottomBar
        }
        .bvReadable()
        .bvScreenBackground()
    }

    // MARK: Leisten

    private var topBar: some View {
        HStack(spacing: 8) {
            Button {
                goBack()
            } label: {
                Image(systemName: "chevron.left")
                    .font(.system(size: 18, weight: .heavy))
                    .foregroundStyle(Theme.forest)
                    .frame(width: 44, height: 44)
            }
            .opacity(step == .welcome ? 0 : 1)
            .disabled(step == .welcome)
            .accessibilityLabel("Zurück")

            Spacer()

            HStack(spacing: 6) {
                ForEach(Step.allCases, id: \.rawValue) { s in
                    Capsule()
                        .fill(s.rawValue <= step.rawValue ? Theme.leaf : Theme.creamDark)
                        .frame(width: s == step ? 22 : 10, height: 10)
                }
            }
            .animation(.easeOut(duration: 0.2), value: step)

            Spacer()
            Color.clear.frame(width: 44, height: 44)
        }
        .padding(.horizontal, 12)
        .padding(.top, 8)
    }

    private var bottomBar: some View {
        VStack(spacing: 8) {
            Button {
                goNext()
            } label: {
                Text(nextTitle)
            }
            .buttonStyle(ChunkyButtonStyle(kind: .primary))
            .disabled(!canContinue)
        }
        .padding(.horizontal, 24)
        .padding(.top, 8)
        .padding(.bottom, 12)
    }

    private var nextTitle: String {
        switch step {
        case .welcome: return "Los geht’s"
        case .memory: return "Fertig"
        default: return "Weiter"
        }
    }

    private var canContinue: Bool {
        switch step {
        case .welcome, .age, .memory: return true
        case .firstName: return !firstName.bvTrimmed.isEmpty
        case .lastName: return !lastName.bvTrimmed.isEmpty
        }
    }

    // MARK: Schritte

    private var welcomeStep: some View {
        VStack(spacing: 20) {
            Spacer(minLength: 8)
            PiksView(bounce: true)
                .frame(maxWidth: 300)
                .padding(.horizontal, 32)
            HStack(spacing: 0) {
                Text("better").foregroundStyle(Theme.forest)
                Text("/").foregroundStyle(Theme.gold)
                Text("vok").foregroundStyle(Theme.leafDark)
            }
            .font(Font.bv(.largeTitle, .heavy))
            .scaleEffect(1.25)
            .padding(.top, 8)
            Text("Lerne *deinen* Schulstoff.")
                .font(Font.bv(.title3, .semibold))
                .foregroundStyle(Theme.ink)
                .multilineTextAlignment(.center)
            Text("Hallo, ich bin Piks! Ich helfe dir, Vokabeln und Wissen aus deinem eigenen Unterricht zu üben.")
                .font(Font.bv(.callout, .medium))
                .foregroundStyle(Theme.muted)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 28)
            Spacer(minLength: 8)
        }
    }

    private func nameStep(title: String, placeholder: String, text: Binding<String>) -> some View {
        VStack(alignment: .leading, spacing: 20) {
            Spacer(minLength: 0)
            HStack(alignment: .bottom, spacing: 12) {
                PiksView()
                    .frame(width: 110)
                Text(title)
                    .font(Font.bv(.title, .heavy))
                    .foregroundStyle(Theme.forest)
            }
            TextField(placeholder, text: text)
                .focused($fieldFocused)
                .textInputAutocapitalization(.words)
                .autocorrectionDisabled()
                .submitLabel(.next)
                .onSubmit { goNext() }
                .font(Font.bv(.title2, .semibold))
                .padding(.horizontal, 18)
                .frame(minHeight: 60)
                .background(
                    RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Theme.card)
                )
                .overlay(
                    RoundedRectangle(cornerRadius: 18, style: .continuous)
                        .stroke(fieldFocused ? Theme.leaf : Theme.line, lineWidth: 3)
                )
            Spacer(minLength: 0)
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 24)
        .onAppear { focusSoon() }
    }

    private var ageStep: some View {
        VStack(spacing: 8) {
            Spacer(minLength: 0)
            Text("Wie alt bist du?")
                .font(Font.bv(.title, .heavy))
                .foregroundStyle(Theme.forest)
            Text("Damit Piks passend erklärt.")
                .font(Font.bv(.callout, .medium))
                .foregroundStyle(Theme.muted)
            Picker("Alter", selection: $age) {
                ForEach(6...99, id: \.self) { value in
                    Text("\(value)").tag(value)
                }
            }
            .pickerStyle(.wheel)
            .frame(height: 180)
            .padding(.horizontal, 60)
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 24)
    }

    private var memoryStep: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("Besseres Gedächtnis importieren?")
                    .font(Font.bv(.title, .heavy))
                    .foregroundStyle(Theme.forest)
                Text("Eine KI hilft Piks, Aufgaben zu erfinden und Fragen zu beantworten. better/vok funktioniert auch ohne.")
                    .font(Font.bv(.callout, .medium))
                    .foregroundStyle(Theme.muted)

                if engineStore.appleIntelligenceAvailable {
                    MemoryOptionCard(kind: .apple, title: EngineKind.apple.title, isSelected: chosen == .apple,
                                     action: { select(.apple) }) {
                        Text("Empfohlen: schon auf deinem Gerät eingebaut.")
                            .font(Font.bv(.footnote, .semibold))
                            .foregroundStyle(Theme.leafDark)
                    }
                }

                MemoryOptionCard(kind: .gemma3_1b, title: EngineKind.gemma3_1b.title, isSelected: chosen == .gemma3_1b,
                                 action: { select(.gemma3_1b) }) {
                    downloadExtras(.gemma3_1b)
                }

                MemoryOptionCard(kind: .qwen3_0_6b, title: EngineKind.qwen3_0_6b.title, isSelected: chosen == .qwen3_0_6b,
                                 action: { select(.qwen3_0_6b) }) {
                    downloadExtras(.qwen3_0_6b)
                }

                MemoryOptionCard(kind: .byok, title: EngineKind.byok.title, isSelected: chosen == .byok,
                                 action: { select(.byok) }) {
                    if chosen == .byok {
                        ByokKeyForm(key: $byokKey)
                            .padding(.top, 4)
                    }
                }

                Button {
                    select(nil)
                } label: {
                    HStack {
                        Text("Später")
                            .font(Font.bv(.headline, .heavy))
                            .foregroundStyle(Theme.forest)
                        Spacer()
                        Image(systemName: chosen == nil ? "checkmark.circle.fill" : "circle")
                            .font(.title3)
                            .foregroundStyle(chosen == nil ? Theme.leaf : Theme.line)
                    }
                    .padding(.horizontal, 16)
                    .frame(minHeight: 56)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .bvCard(padding: 0)
            }
            .padding(.horizontal, 24)
            .padding(.vertical, 12)
        }
        .scrollIndicators(.hidden)
        .scrollDismissesKeyboard(.interactively)
    }

    @ViewBuilder
    private func downloadExtras(_ kind: EngineKind) -> some View {
        if chosen == kind {
            VStack(alignment: .leading, spacing: 8) {
                ModelStateView(kind: kind, showBackgroundNote: true)
                if case .failed = (engineStore.modelStates[kind] ?? .notDownloaded) {
                    Button("Nochmal versuchen") {
                        engineStore.download(kind)
                    }
                    .font(Font.bv(.footnote, .heavy))
                    .foregroundStyle(Theme.blueDark)
                    .frame(minHeight: 44)
                }
            }
        }
    }

    // MARK: Aktionen

    private func focusSoon() {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) {
            fieldFocused = true
        }
    }

    private func goBack() {
        guard let previous = Step(rawValue: step.rawValue - 1) else { return }
        fieldFocused = false
        withAnimation(.easeInOut(duration: 0.28)) { step = previous }
    }

    private func goNext() {
        guard canContinue else { return }
        if step == .memory {
            finish()
            return
        }
        guard let next = Step(rawValue: step.rawValue + 1) else { return }
        fieldFocused = false
        BVHaptics.tap()
        withAnimation(.easeInOut(duration: 0.28)) { step = next }
    }

    private func state(_ kind: EngineKind) -> ModelState {
        engineStore.modelStates[kind] ?? .notDownloaded
    }

    private func select(_ new: EngineKind?) {
        BVHaptics.tap()
        // Ein noch laufender Download der vorigen Wahl wird abgebrochen.
        if let old = chosen, old != new, old.isLocalDownload, case .downloading = state(old) {
            engineStore.cancelDownload(old)
        }
        chosen = new
        guard let kind = new else { return }
        engineStore.selected = kind
        if kind.isLocalDownload, case .notDownloaded = state(kind) {
            engineStore.download(kind)
        }
    }

    private func finish() {
        if chosen == .byok, !byokKey.bvTrimmed.isEmpty {
            engineStore.setByokKey(byokKey.bvTrimmed, for: engineStore.byokProvider)
            byokKey = ""
        }
        var profile = store.profile
        profile.firstName = firstName.bvTrimmed
        profile.lastName = lastName.bvTrimmed
        profile.age = age
        profile.chosenMemory = chosen
        profile.onboardingDone = true
        BVHaptics.success()
        store.profile = profile
    }
}

/// Auswahlkarte für „Besseres Gedächtnis importieren?“
private struct MemoryOptionCard<Extra: View>: View {
    let kind: EngineKind
    let title: String
    let isSelected: Bool
    let action: () -> Void
    let extra: Extra

    init(kind: EngineKind, title: String, isSelected: Bool, action: @escaping () -> Void,
         @ViewBuilder extra: () -> Extra) {
        self.kind = kind
        self.title = title
        self.isSelected = isSelected
        self.action = action
        self.extra = extra()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Button(action: action) {
                HStack(spacing: 14) {
                    Image(systemName: EngineInfo.icon(kind))
                        .font(.system(size: 22, weight: .bold))
                        .foregroundStyle(Theme.forest)
                        .frame(width: 44, height: 44)
                        .background(Circle().fill(Theme.leafTint))
                    VStack(alignment: .leading, spacing: 3) {
                        Text(title)
                            .font(Font.bv(.headline, .heavy))
                            .foregroundStyle(Theme.ink)
                        Text(EngineInfo.subtitle(kind))
                            .font(Font.bv(.footnote, .medium))
                            .foregroundStyle(Theme.muted)
                            .multilineTextAlignment(.leading)
                    }
                    Spacer(minLength: 4)
                    Image(systemName: isSelected ? "checkmark.circle.fill" : "circle")
                        .font(.title3)
                        .foregroundStyle(isSelected ? Theme.leaf : Theme.line)
                }
                .frame(minHeight: 56)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)

            extra
        }
        .bvCard(padding: 14)
        .overlay(
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .stroke(isSelected ? Theme.leaf : Color.clear, lineWidth: 3)
                .padding(.bottom, 4)
        )
    }
}
