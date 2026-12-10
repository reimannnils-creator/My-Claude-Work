import SwiftUI

// ============================================================================
// Einstellungen: Profil, Lernbegleiter, KI, Stimme und Tempo, Erinnerung, Haptik und Ton, Fokus-Dauer, Daten.
// ============================================================================

@MainActor struct SettingsView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var engines: EngineStore
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter

    @AppStorage(Appearance.storageKey) private var appearanceRaw = Appearance.system.rawValue
    @State private var ageText = ""
    @State private var confirmReset = false
    @State private var reminderNote: String? = nil
    @State private var voices: [(id: String, name: String)] = []

    var body: some View {
        PageScaffold(title: "Einstellungen") {
            profileGroup
            companionGroup
            appearanceGroup
            planGroup
            SettingsGroup(title: "KI") {
                NavRow(icon: "talk", title: "KI-Zentrale", detail: aiSummary) { router.push(.aiCenter) }
            }
            voiceGroup
            reminderGroup
            feedbackGroup
            focusGroup
            SettingsGroup(title: "Daten") {
                NavRow(icon: "book", title: "Kurse exportieren und importieren", detail: "Wortschatz und ganze Kurse") { router.push(.dataTools) }
                Button(role: .destructive) { confirmReset = true } label: {
                    Text("Alles zurücksetzen").bvFont(17, .heavy).foregroundStyle(Theme.redInk).frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
                }
            }
            SettingsGroup(title: "Codes") {
                NavRow(icon: "chest", title: "Code einlösen", detail: "Pilze, Symbole, Supervok oder Maxvok") { router.push(.redeem) }
                NavRow(icon: "lock", title: "Admin", detail: "Geschützt mit einem Code") { router.push(.admin) }
            }
            aboutGroup
        }
        .onAppear {
            ageText = store.profile.age > 0 ? String(store.profile.age) : ""
            voices = services.speech.voices(for: "en-GB")
        }
        .confirmationDialog("Wirklich alles löschen?", isPresented: $confirmReset, titleVisibility: .visible) {
            Button("Alles löschen", role: .destructive) {
                store.resetAll()
                router.popToRoot()
            }
            Button("Abbrechen", role: .cancel) {}
        } message: {
            Text("Kurse, Fortschritt, Serie und Profil werden von diesem Gerät gelöscht. Das lässt sich nicht rückgängig machen.")
        }
    }

    private var aiSummary: String {
        switch engines.selected {
        case .byok: return "Eigener Schlüssel: \(engines.byokProvider.title)" + (engines.hasByokKey ? "" : " (kein Schlüssel)")
        case .apple: return engines.appleIntelligenceAvailable ? "Apple Intelligence" : "Apple Intelligence (hier nicht verfügbar)"
        default:
            let st = engines.modelStates[engines.selected] ?? .notDownloaded
            if case .ready = st { return "\(engines.selected.title), geladen" }
            return "\(engines.selected.title), noch nicht geladen"
        }
    }

    // MARK: Gruppen

    private var planGroup: some View {
        SettingsGroup(title: "Supervok und Maxvok") {
            NavRow(icon: store.plan == .maxVok ? "crown" : "sparkle", title: store.plan == .free ? "Supervok und Maxvok" : "Du hast \(store.plan.title)", detail: planDetail) {
                router.present(.upgrade(store.plan == .superVok ? .maxVok : (store.plan == .maxVok ? .maxVok : .superVok)))
            }
            NavRow(icon: "star", title: "App-Symbol", detail: store.newIconToShow != nil ? "Neues Symbol frei" : "Piks, Supervok, Maxvok und Flammen") { router.push(.appIcons) }
            if case .trial = store.planSource {
                Button { store.endTrial() } label: {
                    Text("Testzugang beenden").bvFont(17, .heavy).foregroundStyle(Theme.redInk).frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
                }
            }
        }
    }

    private var planDetail: String {
        switch store.planSource {
        case .none: return "Unbegrenzte Herzen, mehr Pilze, eigenes App-Symbol"
        case .trial(let d): return "Testzugang, noch \(d) \(d == 1 ? "Tag" : "Tage")"
        case .store: return store.plan == .superVok ? "Auf Maxvok wechseln" : "Alle Vorteile sind an"
        case .gift(let d): return d == nil ? "Für immer freigeschaltet" : "Freigeschaltet, noch \(d ?? 0) \((d ?? 0) == 1 ? "Tag" : "Tage")"
        }
    }

    private var appearanceGroup: some View {
        SettingsGroup(title: "Darstellung") {
            LabeledField(title: "Hell, dunkel oder wie das iPad") {
                BVSegmented(options: Appearance.allCases.map { (value: $0.rawValue, title: $0.title) }, selection: $appearanceRaw)
            }
            Text("Im Dunkelmodus wird der Wald zur Nacht. Die Farben bleiben, nur die Flächen werden ruhig.")
                .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
        }
    }

    private var profileGroup: some View {
        SettingsGroup(title: "Profil") {
            LabeledField(title: "Vorname") { BVField(placeholder: "Vorname", text: $store.profile.firstName, capitalization: .words) }
            LabeledField(title: "Nachname") { BVField(placeholder: "Nachname", text: $store.profile.lastName, capitalization: .words) }
            LabeledField(title: "Alter") {
                BVField(placeholder: "z. B. 14", text: $ageText, keyboard: .numberPad, capitalization: .never)
                    .onChange(of: ageText) { _, new in
                        let d = String(new.filter { $0.isNumber }.prefix(2))
                        if d != new { ageText = d; return }
                        if let a = Int(d), a >= 5 { store.profile.age = a } else if d.isEmpty { store.profile.age = 0 }
                    }
            }
            LabeledField(title: "Stufe") {
                FlowLayout(spacing: 8, lineSpacing: 8) {
                    ForEach(Options.levels, id: \.self) { l in
                        BVChip(title: l, selected: store.profile.level == l) { store.profile.level = store.profile.level == l ? "" : l }
                    }
                }
            }
            LabeledField(title: "Fächer") {
                FlowLayout(spacing: 8, lineSpacing: 8) {
                    ForEach(store.allSubjects) { s in
                        let on = store.profile.subjects.contains(s.id)
                        BVChip(title: s.name, selected: on) {
                            if on { store.profile.subjects.removeAll { $0 == s.id } } else { store.profile.subjects.append(s.id) }
                        }
                    }
                }
            }
            LabeledField(title: "Tagesziel") {
                FlowLayout(spacing: 8, lineSpacing: 8) {
                    ForEach(Options.goals.indices, id: \.self) { i in
                        let g = Options.goals[i]
                        BVChip(title: "\(g.name) · \(g.xp) XP", selected: store.profile.goal == g.xp) { store.profile.goal = g.xp }
                    }
                }
            }
            LabeledField(title: "Ton der Rückmeldungen") {
                FlowLayout(spacing: 8, lineSpacing: 8) {
                    ForEach(Options.tones.indices, id: \.self) { i in
                        let t = Options.tones[i]
                        BVChip(title: t.name, selected: store.profile.tone == t.id) { store.profile.tone = t.id }
                    }
                }
            }
        }
    }

    private var companionGroup: some View {
        SettingsGroup(title: "Lernbegleiter") {
            Text("Wer in der Lektion Rückmeldung gibt.").bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                ForEach(CharacterKind.allCases) { k in
                    let on = store.profile.companion == k
                    Button {
                        store.profile.companion = k
                        services.feedback.play(.tap)
                    } label: {
                        VStack(spacing: 4) {
                            MascotView(kind: k, mood: on ? .happy : .idle, width: 88, animated: on)
                                .frame(height: 76)
                            Text(k.title).bvFont(16, .heavy).foregroundStyle(Theme.ink)
                            Text(k.role).bvFont(12, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf).multilineTextAlignment(.center)
                        }
                        .padding(10)
                        .frame(maxWidth: .infinity, minHeight: 150)
                        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(on ? Theme.goldL : Theme.polar))
                        .overlay(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).strokeBorder(on ? Theme.gold : Color.clear, lineWidth: 2.5))
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(PressableStyle())
                    .accessibilityLabel("\(k.title), \(k.role)")
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
            }
        }
    }

    private var voiceGroup: some View {
        SettingsGroup(title: "Stimme und Tempo") {
            BVToggleRow(title: "Antworten vorlesen", detail: "Liest die richtige Lösung nach der Antwort vor.", isOn: $store.profile.speak)
            BVToggleRow(title: "Neue Wörter automatisch vorlesen", isOn: $store.profile.autoSpeakNewWords)
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text("Tempo").bvFont(17, .heavy).foregroundStyle(Theme.ink)
                    Spacer()
                    Text(String(format: "%.1f×", store.profile.speechRate)).bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.wolf)
                }
                Slider(value: $store.profile.speechRate, in: 0.5...1.2, step: 0.1)
                    .tint(Theme.green)
                    .onChange(of: store.profile.speechRate) { _, v in services.speech.rate = v }
                    .accessibilityLabel("Vorlesetempo")
                ChunkyButton(tone: .white, small: true, action: {
                    services.speech.rate = store.profile.speechRate
                    services.speech.speak("Hello! I am Piks. Let us learn some words.", lang: "en-GB")
                }, label: { Text("Probe hören") })
            }
            CloudVoicePicker(speech: services.speech)
            if !voices.isEmpty && services.speech.cloud.provider == .device {
                LabeledField(title: "Stimme (Englisch)") {
                    Menu {
                        Button("Automatisch") { services.speech.voiceID = nil }
                        ForEach(voices, id: \.id) { v in Button(v.name) { services.speech.voiceID = v.id } }
                    } label: {
                        HStack {
                            Text(voices.first(where: { $0.id == services.speech.voiceID })?.name ?? "Automatisch").bvFont(16, .heavy).foregroundStyle(Theme.ink)
                            Spacer()
                            ArtIcon.ic("caret", 16, tint: Theme.wolf)
                        }
                        .padding(.horizontal, 14).frame(minHeight: 52)
                        .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(Theme.polar))
                    }
                }
            }
        }
    }

    private var reminderBinding: Binding<Bool> {
        Binding(get: { store.profile.reminderHour != nil }, set: { on in
            if on {
                store.profile.reminderHour = store.profile.reminderHour ?? 18
                Task {
                    let ok = await services.notifications.requestPermission()
                    reminderNote = ok ? nil : "Mitteilungen sind für better/vok ausgeschaltet. Erlaube sie in den iOS-Einstellungen, damit die Erinnerung ankommt."
                }
            } else {
                store.profile.reminderHour = nil
                reminderNote = nil
            }
        })
    }

    private var hourBinding: Binding<Int> {
        Binding(get: { store.profile.reminderHour ?? 18 }, set: { store.profile.reminderHour = $0 })
    }

    private var reminderGroup: some View {
        SettingsGroup(title: "Erinnerung") {
            BVToggleRow(title: "Tägliche Erinnerung", detail: "Dazu ein Hinweis am Abend, wenn deine Serie in Gefahr ist.", isOn: reminderBinding)
            if store.profile.reminderHour != nil {
                HStack {
                    Text("Uhrzeit").bvFont(17, .heavy).foregroundStyle(Theme.ink)
                    Spacer()
                    Picker("Uhrzeit", selection: hourBinding) {
                        ForEach(6..<24, id: \.self) { h in Text("\(h):00 Uhr").tag(h) }
                    }
                    .pickerStyle(.menu)
                    .tint(Theme.blue)
                }
            }
            if let n = reminderNote { NoticeCard(style: .warn, text: n) }
        }
    }

    private var feedbackGroup: some View {
        SettingsGroup(title: "Haptik und Ton") {
            BVToggleRow(title: "Töne", isOn: $store.profile.sound)
            BVToggleRow(title: "Haptik", detail: "Kurzes Vibrieren bei richtig und falsch.", isOn: $store.profile.hapticsOn)
        }
    }

    private var focusGroup: some View {
        SettingsGroup(title: "Fokus-Sprint") {
            Stepper(value: $store.profile.focusMinutes, in: 3...15) {
                Text("Dauer: \(store.profile.focusMinutes) Minuten").bvFont(17, .heavy).foregroundStyle(Theme.ink)
            }
            .frame(minHeight: 48)
        }
    }

    private var aboutGroup: some View {
        SettingsGroup(title: "Über better/vok") {
            Text("Kurse und Fortschritt bleiben auf diesem Gerät. Für die Rangliste werden nur dein Name, dein Bild und deine XP gesendet. Mit einem KI-Anbieter mit eigenem Schlüssel gehen die Texte der KI-Aufgaben an diesen Anbieter.")
                .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            Text("Version \(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0")")
                .bvFont(14, .heavy, relativeTo: .footnote).foregroundStyle(Theme.hare)
        }
    }
}

// MARK: - Natürliche Stimme (v3)

/// Wahl der Stimme: Gerät (offline) oder Cloud mit eigenem Schlüssel. Zeigt ehrlich, was fehlt.
@MainActor struct CloudVoicePicker: View {
    @ObservedObject var speech: SpeechService
    @State private var elevenKey = ""
    @State private var testing = false

    var body: some View {
        VStack(alignment: .leading, spacing: Space.s) {
            LabeledField(title: "Stimme") {
                Menu {
                    ForEach(CloudVoiceProvider.allCases) { p in
                        Button(p.title) {
                            speech.cloud.provider = p
                            speech.cloud.voice = p.defaultVoice
                        }
                    }
                } label: { menuLabel(speech.cloud.provider.title) }
            }
            if speech.cloud.provider == .device {
                if speech.onlyBasicVoices(for: "en-GB") || speech.onlyBasicVoices(for: "de-DE") {
                    NoticeCard(style: .info, text: "Bessere Stimmen laden",
                               detail: "In den iPad-Einstellungen: Bedienungshilfen → Gesprochene Inhalte → Stimmen. Dort eine Stimme mit „Premium“ oder „Erweitert“ laden. better/vok nimmt sie dann automatisch.")
                }
            } else {
                if speech.cloud.provider.voices.count > 1 {
                    LabeledField(title: "Sprecher") {
                        Menu {
                            ForEach(speech.cloud.provider.voices, id: \.self) { v in Button(v) { speech.cloud.voice = v } }
                        } label: { menuLabel(speech.cloud.voice.isEmpty ? speech.cloud.provider.defaultVoice : speech.cloud.voice) }
                    }
                }
                if speech.cloud.provider == .elevenlabs {
                    LabeledField(title: "ElevenLabs-Schlüssel") {
                        SecureField(CloudVoice.hasKey(.elevenlabs) ? "gespeichert" : "Schlüssel einfügen", text: $elevenKey)
                            .bvFont(16, .bold)
                            .padding(.horizontal, 14).frame(minHeight: 52)
                            .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(Theme.polar))
                            .onSubmit { CloudVoice.saveElevenLabsKey(elevenKey); elevenKey = "" }
                    }
                    LabeledField(title: "Stimmen-ID (optional)") {
                        TextField("21m00Tcm4TlvDq8ikWAM", text: $speech.cloud.voice)
                            .bvFont(15, .bold).textInputAutocapitalization(.never).autocorrectionDisabled()
                            .padding(.horizontal, 14).frame(minHeight: 52)
                            .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(Theme.polar))
                    }
                } else if speech.cloud.provider == .max {
                    MaxVoiceControls(speech: speech)
                } else if !CloudVoice.hasKey(speech.cloud.provider) {
                    NoticeCard(style: .error, text: "Kein Schlüssel für \(speech.cloud.provider.title)",
                               detail: "Trag ihn unter KI-Modell → Eigener Schlüssel ein. Bis dahin spricht die Gerätestimme.")
                }
                if let err = speech.cloudError {
                    NoticeCard(style: .error, text: "Cloud-Stimme gerade nicht erreichbar", detail: err + " Die Gerätestimme springt ein.")
                }
                Text(speech.cloud.provider == .max
                     ? "Jeder Satz wird einmal geladen und dann auf dem Gerät gespeichert. Das Guthaben zählt nur beim ersten Mal."
                     : "Jeder Satz wird einmal geladen und dann auf dem Gerät gespeichert. Das kostet beim Anbieter wenige Cent pro hundert Sätze.")
                    .bvFont(13, .semibold, relativeTo: .caption).foregroundStyle(Theme.wolf)
            }
            ChunkyButton(tone: .white, small: true, action: {
                if !elevenKey.isEmpty { CloudVoice.saveElevenLabsKey(elevenKey); elevenKey = "" }
                speech.speak("Hallo, ich bin Piks. Heute lernen wir zusammen. The weather is lovely today.", lang: "de-DE")
            }, label: { Text("Stimme anhören") })
        }
    }

    private func menuLabel(_ text: String) -> some View {
        HStack {
            Text(text).bvFont(16, .heavy).foregroundStyle(Theme.ink)
            Spacer()
            ArtIcon.ic("caret", 16, tint: Theme.wolf)
        }
        .padding(.horizontal, 14).frame(minHeight: 52)
        .background(RoundedRectangle(cornerRadius: Theme.rS, style: .continuous).fill(Theme.polar))
    }
}
