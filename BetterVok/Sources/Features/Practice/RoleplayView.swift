import SwiftUI

// ============================================================================
// Rollenspiele (v3): Prof. Fuchs, Bär, Flitz oder Piks spielen eine Rolle (Kellner in London, Händler auf dem Forum,
// Zeitzeugin …). Der Schüler spricht oder tippt, die KI antwortet in der Rolle, zeigt eine Übersetzung,
// hakt Ziele ab und gibt kurze Tipps zu Fehlern. Am Ende: Sterne, Lob, die wichtigsten Fehler.
// Ohne KI gibt es keine Rollenspiele (die App sagt das offen).
// ============================================================================

struct RoleplayScenario: Identifiable, Equatable {
    var id: String
    var title: String
    var setting: String
    var role: String                 // wen die KI spielt
    var character: CharacterKind
    var lang: String                 // Sprache des Gesprächs (BCP-47)
    var langName: String
    var goals: [String]
    var opening: String
    var subjects: [String]           // passende Fächer; leer = alle

    static let all: [RoleplayScenario] = [
        RoleplayScenario(id: "cafe", title: "Im Café in London", setting: "Ein kleines Café in Camden, morgens.", role: "freundlicher Barista Sam",
                         character: .flitz, lang: "en-GB", langName: "Englisch",
                         goals: ["Begrüße und bestelle ein Getränk", "Frag nach dem Preis", "Bestelle etwas zu essen dazu", "Bezahle und verabschiede dich"],
                         opening: "Good morning! What can I get you today?", subjects: ["en"]),
        RoleplayScenario(id: "airport", title: "Am Flughafen", setting: "Check-in-Schalter am Flughafen Heathrow.", role: "Mitarbeiterin am Check-in",
                         character: .fuchs, lang: "en-GB", langName: "Englisch",
                         goals: ["Zeig, wohin du fliegst", "Beantworte die Frage zum Gepäck", "Wähle einen Sitzplatz", "Frag nach dem Gate"],
                         opening: "Hello! Can I see your passport, please? Where are you flying today?", subjects: ["en"]),
        RoleplayScenario(id: "newkid", title: "Neue Mitschülerin", setting: "Erster Schultag, Pause auf dem Schulhof in Manchester.", role: "neue Mitschülerin Emma",
                         character: .piks, lang: "en-GB", langName: "Englisch",
                         goals: ["Stell dich vor", "Frag nach ihren Hobbys", "Erzähl von deinem Lieblingsfach", "Verabrede dich für die Pause morgen"],
                         opening: "Hi! I'm Emma, I'm new here. Do you know where the canteen is?", subjects: ["en"]),
        RoleplayScenario(id: "forum", title: "Auf dem Forum Romanum", setting: "Rom, 50 v. Chr., Marktstand auf dem Forum.", role: "Händler Marcus (spricht einfaches Latein, hilft auf Deutsch)",
                         character: .baer, lang: "it-IT", langName: "Latein",
                         goals: ["Grüße auf Latein (salve)", "Frag, was er verkauft", "Nenne eine Zahl oder Menge", "Verabschiede dich (vale)"],
                         opening: "Salve, amice! Quid emere vis? (Hallo, Freund! Was willst du kaufen?)", subjects: ["la"]),
        RoleplayScenario(id: "boulangerie", title: "À la boulangerie", setting: "Bäckerei in Paris.", role: "Bäckerin Madame Petit",
                         character: .flitz, lang: "fr-FR", langName: "Französisch",
                         goals: ["Grüße höflich", "Bestelle ein Baguette und ein Croissant", "Frag nach dem Preis", "Bedanke dich"],
                         opening: "Bonjour ! Qu'est-ce que je vous sers ?", subjects: ["fr"]),
        RoleplayScenario(id: "mercado", title: "En el mercado", setting: "Markt in Madrid.", role: "Obsthändler Pablo",
                         character: .flitz, lang: "es-ES", langName: "Spanisch",
                         goals: ["Grüße", "Frag nach Äpfeln", "Frag nach dem Preis", "Verabschiede dich"],
                         opening: "¡Hola! ¿Qué te pongo hoy?", subjects: ["es"]),
        RoleplayScenario(id: "zeitzeuge", title: "Interview mit einer Römerin", setting: "Du bist Reporter und triffst Livia im alten Rom.", role: "Römerin Livia (antwortet auf Deutsch)",
                         character: .fuchs, lang: "de-DE", langName: "Deutsch",
                         goals: ["Frag nach ihrem Alltag", "Frag nach Schule und Lernen", "Frag nach dem Essen", "Bedanke dich für das Interview"],
                         opening: "Salve! Ich bin Livia. Du willst wissen, wie wir in Rom leben? Frag mich!", subjects: []),
        RoleplayScenario(id: "erklaer", title: "Erklär es dem Bären", setting: "Bär versteht ein Thema aus deinem Kurs nicht. Du erklärst es ihm.", role: "neugieriger Bär, der nachfragt",
                         character: .baer, lang: "de-DE", langName: "Deutsch",
                         goals: ["Erkläre das Thema in einfachen Worten", "Nenne ein Beispiel", "Beantworte seine Nachfrage", "Fasse in einem Satz zusammen"],
                         opening: "Brumm. Ich hab das in deinem Kurs nicht verstanden. Kannst du es mir erklären?", subjects: [])
    ]

    static func forSubject(_ subj: String?) -> [RoleplayScenario] {
        guard let s = subj else { return all }
        let fit = all.filter { $0.subjects.isEmpty || $0.subjects.contains(s) }
        return fit.sorted { ($0.subjects.contains(s) ? 0 : 1) < ($1.subjects.contains(s) ? 0 : 1) }
    }
}

struct RoleplayLine: Identifiable, Equatable {
    var id = UUID()
    var fromUser: Bool
    var text: String
    var translation: String = ""
    var tip: String = ""
}

@MainActor final class RoleplaySession: ObservableObject {
    let scenario: RoleplayScenario
    @Published var lines: [RoleplayLine] = []
    @Published var done: Set<Int> = []
    @Published var thinking = false
    @Published var finished = false
    @Published var stars = 0
    @Published var summary = ""
    @Published var mistakes: [String] = []
    @Published var error: String? = nil

    private let services: AppServices
    private let store: AppStore

    init(scenario: RoleplayScenario, services: AppServices, store: AppStore) {
        self.scenario = scenario
        self.services = services
        self.store = store
        lines = [RoleplayLine(fromUser: false, text: scenario.opening)]
    }

    var hasAI: Bool { return services.engines.hasUsableEngine }

    private func system() -> String {
        let s = scenario
        var t = "Rollenspiel für einen Schüler. Ort: \(s.setting) Du bist \(s.role). Sprache des Gesprächs: \(s.langName). "
        t += "Bleib in der Rolle, sprich natürlich und einfach (Niveau \(store.profile.level.isEmpty ? "Schule" : store.profile.level)), höchstens 2 kurze Sätze. "
        t += "Ziele des Schülers (Index: Ziel): " + s.goals.enumerated().map { "\($0.offset): \($0.element)" }.joined(separator: "; ") + ". "
        t += "Antworte NUR mit JSON: {\"say\":\"deine Antwort in der Rolle\",\"translation\":\"deutsche Übersetzung (leer, wenn schon Deutsch)\",\"goals_done\":[Indizes der Ziele, die der Schüler mit SEINER LETZTEN Nachricht erfüllt hat],\"tip\":\"kurzer deutscher Hinweis auf einen Fehler des Schülers oder leer\"}. "
        t += "Führe das Gespräch so, dass der Schüler die offenen Ziele erreichen kann."
        if let c = store.currentCourse {
            let words = store.courseCards(c).prefix(25).map { "\($0.card.a) = \($0.card.b)" }.joined(separator: "; ")
            t += " Baue, wenn es passt, Wörter aus seinem Kurs ein: \(words)."
        }
        return t
    }

    private func history() -> [ChatMessage] {
        var out: [ChatMessage] = [ChatMessage(.system, system())]
        for l in lines.suffix(14) {
            out.append(ChatMessage(l.fromUser ? .user : .assistant, l.text))
        }
        if out.count > 1 && out[1].role == .assistant { out.insert(ChatMessage(.user, "(Start)"), at: 1) }
        return out
    }

    func send(_ raw: String) async {
        let t = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty, !thinking, !finished else { return }
        lines.append(RoleplayLine(fromUser: true, text: t))
        guard let engine = services.engines.currentEngine() ?? services.engines.bestAvailableEngine() else {
            error = "Für Rollenspiele brauchst du eine KI. Richte sie in den Einstellungen ein."
            return
        }
        thinking = true
        defer { thinking = false }
        let msgs = history()
        do {
            let reply = try await AITimeout.run(seconds: 40) { try await engine.generate(msgs, maxTokens: 320) }
            var say = reply, tr = "", tip = ""
            if let obj = CourseJSON.extractJSON(from: reply) as? [String: Any] {
                say = (obj["say"] as? String) ?? ""
                tr = (obj["translation"] as? String) ?? ""
                tip = (obj["tip"] as? String) ?? ""
                if let g = obj["goals_done"] as? [Any] {
                    for v in g { if let i = (v as? Int) ?? Int("\(v)"), i >= 0, i < scenario.goals.count, !done.contains(i) {
                        done.insert(i)
                        services.feedback.play(.quest)
                    } }
                }
            }
            say = VoiceChatService.cleanSpoken(say, limit: 400)
            if say.isEmpty { say = "…" }
            lines.append(RoleplayLine(fromUser: false, text: say, translation: tr, tip: tip))
            services.speech.speak(say, lang: scenario.lang == "it-IT" && scenario.langName == "Latein" ? "it-IT" : scenario.lang)
            if done.count == scenario.goals.count { await finish() }
        } catch {
            self.error = (error as? LocalizedError)?.errorDescription ?? error.localizedDescription
        }
    }

    /// Auswertung: Sterne nach erreichten Zielen, Lob und Fehler von der KI.
    func finish() async {
        guard !finished else { return }
        finished = true
        let reached = done.count
        stars = reached == scenario.goals.count ? 3 : (reached >= scenario.goals.count / 2 ? 2 : (reached > 0 ? 1 : 0))
        let xp = 10 + 2 * reached
        store.addXp(xp)
        services.feedback.play(stars >= 2 ? .win : .lose)
        summary = "\(reached) von \(scenario.goals.count) Zielen erreicht · +\(xp) XP"
        mistakes = lines.filter { !$0.tip.isEmpty }.map { $0.tip }
        guard let engine = services.engines.currentEngine() ?? services.engines.bestAvailableEngine() else { return }
        var msgs = history()
        msgs.append(ChatMessage(.user, "Das Rollenspiel ist vorbei. Gib als Lehrer auf Deutsch ein kurzes Feedback: 1 Satz Lob, dann höchstens 3 Fehler mit Verbesserung. Antworte als JSON {\"lob\":\"…\",\"fehler\":[\"…\"]}."))
        if let reply = try? await AITimeout.run(seconds: 30, { try await engine.generate(msgs, maxTokens: 300) }),
           let obj = CourseJSON.extractJSON(from: reply) as? [String: Any] {
            if let lob = obj["lob"] as? String, !lob.isEmpty { summary = lob + " · " + summary }
            if let f = obj["fehler"] as? [String], !f.isEmpty { mistakes = f }
        }
    }
}

@MainActor struct RoleplayView: View {
    let topic: String?
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter
    @State private var session: RoleplaySession? = nil

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                IconButton(icon: "x", label: "Rollenspiel beenden") { services.speech.stop(); router.dismissCover() }
                Spacer()
                Text(session?.scenario.title ?? "Rollenspiele").bvDisplay(22, relativeTo: .title3).foregroundStyle(Theme.ink)
                Spacer()
                Color.clear.frame(width: 44, height: 44)
            }
            .padding(.horizontal, 8).frame(height: 56)
            if let s = session {
                RoleplayChat(session: s)
            } else {
                picker
            }
        }
        .bvScreen()
        .onAppear {
            if let t = topic?.lowercased(), !t.isEmpty,
               let sc = RoleplayScenario.all.first(where: { $0.id == t || $0.title.lowercased().contains(t) || $0.setting.lowercased().contains(t) }) {
                session = RoleplaySession(scenario: sc, services: services, store: store)
            }
        }
    }

    private var picker: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if !services.engines.hasUsableEngine {
                    NoticeCard(style: .warn, text: "Rollenspiele brauchen eine KI", detail: "Richte unter Einstellungen → KI-Modell Apple Intelligence, ein Modell auf dem Gerät oder einen eigenen Schlüssel ein.")
                }
                Text("Wähle eine Szene. Die Figur spielt die Rolle, du erreichst die Ziele.").bvFont(16, .bold).foregroundStyle(Theme.wolf)
                ForEach(RoleplayScenario.forSubject(store.currentCourse?.subj)) { sc in
                    Button {
                        services.feedback.play(.select)
                        session = RoleplaySession(scenario: sc, services: services, store: store)
                    } label: {
                        HStack(spacing: 14) {
                            MascotView(kind: sc.character, mood: .idle, width: 70)
                            VStack(alignment: .leading, spacing: 3) {
                                Text(sc.title).bvFont(18, .heavy).foregroundStyle(Theme.ink)
                                Text(sc.setting).bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf).multilineTextAlignment(.leading)
                                Text("\(sc.langName) · \(sc.goals.count) Ziele").bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(Theme.blueInk)
                            }
                            Spacer(minLength: 0)
                        }
                        .padding(12)
                        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.snow))
                        .liftSmall()
                    }
                    .buttonStyle(PressableStyle(scale: 0.98))
                    .disabled(!services.engines.hasUsableEngine)
                }
            }
            .padding(16)
            .bvColumn(600)
        }
    }
}

@MainActor private struct RoleplayChat: View {
    @ObservedObject var session: RoleplaySession
    @EnvironmentObject private var services: AppServices
    @EnvironmentObject private var router: AppRouter
    @State private var typed = ""
    @State private var listening = false

    var body: some View {
        VStack(spacing: 0) {
            goals
            ScrollViewReader { proxy in
                ScrollView {
                    VStack(spacing: 10) {
                        ForEach(session.lines) { l in line(l).id(l.id) }
                        if session.thinking { HStack { SpeechBubble("…", tail: .left); Spacer() } }
                        if session.finished { result }
                        if let e = session.error { NoticeCard(style: .error, text: e) }
                        Color.clear.frame(height: 4).id("end")
                    }
                    .padding(16)
                    .bvColumn(600)
                }
                .onChange(of: session.lines.count) { _, _ in withAnimation { proxy.scrollTo("end", anchor: .bottom) } }
                .onChange(of: session.finished) { _, _ in withAnimation { proxy.scrollTo("end", anchor: .bottom) } }
            }
            if !session.finished { input }
        }
        .onAppear { services.speech.speak(session.scenario.opening, lang: session.scenario.lang) }
    }

    private var goals: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(Array(session.scenario.goals.enumerated()), id: \.offset) { i, g in
                    let ok = session.done.contains(i)
                    HStack(spacing: 5) {
                        ArtIcon.ic(ok ? "check" : "star", 14, tint: ok ? .white : Theme.wolf)
                        Text(g).bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(ok ? .white : Theme.ink)
                    }
                    .padding(.horizontal, 10).frame(minHeight: 34)
                    .background(Capsule().fill(ok ? Theme.green : Theme.polar))
                    .animation(.settle, value: ok)
                }
            }
            .padding(.horizontal, 16).padding(.vertical, 6)
        }
    }

    private func line(_ l: RoleplayLine) -> some View {
        VStack(alignment: l.fromUser ? .trailing : .leading, spacing: 4) {
            if l.fromUser {
                HStack { Spacer(minLength: 50)
                    Text(l.text).bvFont(17, .bold).foregroundStyle(Theme.greenInk)
                        .padding(.horizontal, 14).padding(.vertical, 10)
                        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Theme.greenL))
                }
            } else {
                HStack(alignment: .bottom, spacing: 8) {
                    MascotView(kind: session.scenario.character, mood: .idle, width: 44)
                    VStack(alignment: .leading, spacing: 4) {
                        SpeechBubble(l.text, tail: .left)
                        if !l.translation.isEmpty {
                            Text(l.translation).bvFont(13, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf).padding(.leading, 6)
                        }
                    }
                    Spacer(minLength: 30)
                }
                if !l.tip.isEmpty {
                    HStack(spacing: 6) {
                        ArtIcon.il("sparkle", 18)
                        Text(l.tip).bvFont(13, .heavy, relativeTo: .footnote).foregroundStyle(Theme.purpleInk)
                    }
                    .padding(.horizontal, 10).padding(.vertical, 6)
                    .background(Capsule().fill(Theme.purpleL))
                }
            }
        }
    }

    private var input: some View {
        HStack(spacing: 8) {
            Button { toggleMic() } label: {
                ArtIcon.ic(listening ? "check" : "mic", 24, tint: .white).frame(width: 54, height: 54)
                    .background(Circle().fill(listening ? Theme.red : Theme.blue))
            }
            .buttonStyle(PressableStyle(scale: 0.92))
            .accessibilityLabel(listening ? "Aufnahme beenden" : "Sprechen")
            BVField(placeholder: "Antworte auf \(session.scenario.langName)", text: $typed, submit: { sendTyped() })
            Button { sendTyped() } label: {
                ArtIcon.ic("send", 22, tint: .white).frame(width: 52, height: 52)
                    .background(Circle().fill(typed.trimmingCharacters(in: .whitespaces).isEmpty ? Theme.hare : Theme.green))
            }
            .buttonStyle(PressableStyle(scale: 0.92))
            .disabled(typed.trimmingCharacters(in: .whitespaces).isEmpty || session.thinking)
            .accessibilityLabel("Senden")
            Button("Ende") { Task { await session.finish() } }
                .bvFont(15, .heavy, relativeTo: .subheadline).foregroundStyle(Theme.wolf).frame(minWidth: 52, minHeight: 48)
        }
        .padding(.horizontal, 12).padding(.vertical, 10)
        .background(Theme.paper.shadow(color: Theme.shadowBase.opacity(0.12), radius: 8, x: 0, y: -4).ignoresSafeArea(edges: .bottom))
    }

    private func sendTyped() {
        let t = typed
        typed = ""
        Task { await session.send(t) }
    }

    private func toggleMic() {
        let d = services.dictation
        if listening {
            let t = d.stop()
            listening = false
            Task { await session.send(t) }
            return
        }
        services.speech.stop()
        Task { @MainActor in
            guard await d.requestPermission() else { session.error = "Mikrofon oder Spracherkennung ist nicht erlaubt."; return }
            d.onFinished = { text in
                listening = false
                Task { await session.send(text) }
            }
            do {
                try d.start(localeID: session.scenario.langName == "Latein" ? "de-DE" : session.scenario.lang)
                listening = true
                services.feedback.play(.listenOn)
            } catch {
                session.error = (error as? LocalizedError)?.errorDescription ?? error.localizedDescription
            }
        }
    }

    private var result: some View {
        VStack(spacing: 10) {
            HStack(spacing: 6) {
                ForEach(0..<3, id: \.self) { i in ArtIcon.il("star", 40).saturation(i < session.stars ? 1 : 0).opacity(i < session.stars ? 1 : 0.35) }
            }
            Text(session.summary).bvFont(16, .heavy).foregroundStyle(Theme.ink).multilineTextAlignment(.center)
            ForEach(session.mistakes, id: \.self) { m in
                Text("• " + m).bvFont(15, .bold).foregroundStyle(Theme.eel).frame(maxWidth: .infinity, alignment: .leading)
            }
            ChunkyButton(wide: true, action: { router.dismissCover() }, label: { Text("Fertig") })
        }
        .padding(16)
        .background(RoundedRectangle(cornerRadius: Theme.rM, style: .continuous).fill(Theme.goldL))
    }
}
