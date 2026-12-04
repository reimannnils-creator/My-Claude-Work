import SwiftUI
import AppIntents
import UniformTypeIdentifiers

// Kurzbefehle und Siri: Frag StrawMind (mit Modellstufe), Agent starten, Bild erstellen, Einheiten abfragen.
// Alles zählt auf die Einheiten des Kontos. „Öffne StrawMind“ und „Neuer Chat“ liegen in Shared/SharedIntents.swift.

/// Modellstufen für Kurzbefehle („Frag StrawMind Ultra …“). Kein Fable, kein Astra.
enum TierEnum: String, AppEnum, CaseIterable, Sendable {
    case mini, go, standard, pro, ultra

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Modell"
    static let caseDisplayRepresentations: [TierEnum: DisplayRepresentation] = [
        .mini: DisplayRepresentation(title: "StrawMind Mini", subtitle: "Blitzschnell und sparsam · 2 E"),
        .go: DisplayRepresentation(title: "StrawMind Go", subtitle: "Für den Alltag · 3 E"),
        .standard: DisplayRepresentation(title: "StrawMind", subtitle: "Klug und ausgewogen · 8 E"),
        .pro: DisplayRepresentation(title: "StrawMind Pro", subtitle: "Für schwierige Aufgaben · 20 E"),
        .ultra: DisplayRepresentation(title: "StrawMind Ultra", subtitle: "Das stärkste Modell · 35 E"),
    ]
}

/// Fehler mit deutscher Meldung für Kurzbefehle.
struct StrawIntentError: Error, CustomLocalizedStringResourceConvertible {
    var message: String
    var localizedStringResource: LocalizedStringResource { "\(message)" }
}

@MainActor
enum IntentAuth {
    static func prepare() throws {
        if API.shared.token == nil { API.shared.token = Keychain.get("token") }
        if API.shared.token == nil { throw StrawIntentError(message: "Bitte melde dich zuerst in der StrawMind-App an.") }
    }

    static func call(_ action: String, _ body: [String: Any]) async throws -> JSONValue {
        try prepare()
        do {
            return try await API.shared.call(action, body)
        } catch let e as APIError {
            throw StrawIntentError(message: e.message)
        }
    }
}

/// „Frag StrawMind“ – Frage stellen, Antwort zurückbekommen (vorlesbar, weiterverwendbar).
struct AskStrawMindIntent: AppIntent {
    static let title: LocalizedStringResource = "Frag StrawMind"
    static let description = IntentDescription("Stellt StrawMind eine Frage und gibt die Antwort zurück. Wähle das Modell: Mini, Go, StrawMind, Pro oder Ultra. Zählt auf deine Einheiten.")

    @Parameter(title: "Frage", requestValueDialog: "Was möchtest du wissen?")
    var question: String

    @Parameter(title: "Modell", default: .standard)
    var tier: TierEnum

    static var parameterSummary: some ParameterSummary { Summary("Frag \(\.$tier): \(\.$question)") }

    init() {}

    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let r = try await IntentAuth.call("ask", ["question": question, "tier": tier.rawValue])
        let answer = r["answer"].string ?? "Keine Antwort."
        return .result(value: answer, dialog: "\(answer)")
    }
}

/// Gemeinsamer Ablauf der Modell-Aktionen.
@MainActor
enum AskRunner {
    static func run(_ tier: String, _ question: String) async throws -> String {
        let r = try await IntentAuth.call("ask", ["question": question, "tier": tier])
        return r["answer"].string ?? "Keine Antwort."
    }
}

// Jedes Modell als eigene Aktion in der Kurzbefehle-App (und mit eigenem Siri-Satz).

struct AskMiniIntent: AppIntent {
    static let title: LocalizedStringResource = "Frag StrawMind Mini"
    static let description = IntentDescription("Blitzschnelle, sparsame Antwort (Gemini 3.8 Flash). 2 Einheiten.")
    @Parameter(title: "Frage", requestValueDialog: "Was möchtest du wissen?") var question: String
    init() {}
    @MainActor func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let a = try await AskRunner.run("mini", question)
        return .result(value: a, dialog: "\(a)")
    }
}

struct AskGoIntent: AppIntent {
    static let title: LocalizedStringResource = "Frag StrawMind Go"
    static let description = IntentDescription("Antwort für den Alltag (GPT-6 Luna). 3 Einheiten.")
    @Parameter(title: "Frage", requestValueDialog: "Was möchtest du wissen?") var question: String
    init() {}
    @MainActor func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let a = try await AskRunner.run("go", question)
        return .result(value: a, dialog: "\(a)")
    }
}

struct AskStandardIntent: AppIntent {
    static let title: LocalizedStringResource = "Frag StrawMind"
    static let description = IntentDescription("Kluge, ausgewogene Antwort (GPT-6.1 Sol). 8 Einheiten.")
    @Parameter(title: "Frage", requestValueDialog: "Was möchtest du wissen?") var question: String
    init() {}
    @MainActor func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let a = try await AskRunner.run("standard", question)
        return .result(value: a, dialog: "\(a)")
    }
}

struct AskProIntent: AppIntent {
    static let title: LocalizedStringResource = "Frag StrawMind Pro"
    static let description = IntentDescription("Für schwierige Fragen (Claude Sonnet 5). 20 Einheiten, ab Plus.")
    @Parameter(title: "Frage", requestValueDialog: "Was möchtest du wissen?") var question: String
    init() {}
    @MainActor func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let a = try await AskRunner.run("pro", question)
        return .result(value: a, dialog: "\(a)")
    }
}

struct AskUltraIntent: AppIntent {
    static let title: LocalizedStringResource = "Frag StrawMind Ultra"
    static let description = IntentDescription("Das stärkste Modell (Claude Opus 5.5). 35 Einheiten, ab Pro.")
    @Parameter(title: "Frage", requestValueDialog: "Was möchtest du wissen?") var question: String
    init() {}
    @MainActor func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let a = try await AskRunner.run("ultra", question)
        return .result(value: a, dialog: "\(a)")
    }
}

/// „Agent starten“ – gibt dem Agenten eine Aufgabe; er arbeitet im Hintergrund.
struct StartAgentIntent: AppIntent {
    static let title: LocalizedStringResource = "StrawMind-Agent starten"
    static let description = IntentDescription("Gibt dem Agenten eine Aufgabe. Er arbeitet im Hintergrund und meldet sich, wenn er fertig ist oder eine Frage hat.")

    @Parameter(title: "Aufgabe", requestValueDialog: "Was soll der Agent erledigen?")
    var goal: String

    init() {}

    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let r = try await IntentAuth.call("agent/create", ["goal": goal])
        let title = r["task"]["title"].string ?? goal
        return .result(value: r["task"]["id"].string ?? "", dialog: "Der Agent arbeitet an: \(title)")
    }
}

/// „Bild erstellen“ – erzeugt ein Bild und gibt die Datei zurück.
struct CreateImageIntent: AppIntent {
    static let title: LocalizedStringResource = "Bild mit StrawMind erstellen"
    static let description = IntentDescription("Erstellt ein Bild aus deiner Beschreibung und gibt es als Datei zurück. Kostet 40 Einheiten.")

    @Parameter(title: "Beschreibung", requestValueDialog: "Was soll auf dem Bild sein?")
    var prompt: String

    init() {}

    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<IntentFile> & ProvidesDialog {
        let r = try await IntentAuth.call("image/create", ["prompt": prompt])
        guard let s = r["url"].string, let url = URL(string: s) else { throw StrawIntentError(message: "Das Bild konnte nicht erstellt werden.") }
        let (data, _) = try await URLSession.shared.data(from: url)
        let file = IntentFile(data: data, filename: "StrawMind-Bild.png", type: .png)
        return .result(value: file, dialog: "Hier ist dein Bild.")
    }
}

/// „Wie viele Einheiten habe ich noch?“
struct UnitsLeftIntent: AppIntent {
    static let title: LocalizedStringResource = "StrawMind-Einheiten abfragen"
    static let description = IntentDescription("Sagt dir, wie viele Einheiten du heute und diese Woche noch hast.")

    init() {}

    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<Int> & ProvidesDialog {
        let r = try await IntentAuth.call("units/costs", [:])
        let day = r["usage"]["units_day"]
        let week = r["usage"]["units_week"]
        guard let dl = day["limit"].int, let wl = week["limit"].int else {
            return .result(value: 0, dialog: "Du hast keine Begrenzung.")
        }
        let leftDay = max(0, dl - (day["used"].int ?? 0))
        let leftWeek = max(0, wl - (week["used"].int ?? 0))
        return .result(value: leftDay, dialog: "Heute hast du noch \(leftDay) von \(dl) Einheiten, diese Woche noch \(leftWeek) von \(wl).")
    }
}

/// Vorschläge für Siri und die Kurzbefehle-App.
struct StrawMindShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: AskStandardIntent(), phrases: ["Frag \(.applicationName)", "\(.applicationName) fragen", "Frage an \(.applicationName)"], shortTitle: "Frag StrawMind", systemImageName: "sparkles")
        AppShortcut(intent: AskMiniIntent(), phrases: ["Frag \(.applicationName) Mini", "\(.applicationName) Mini fragen"], shortTitle: "StrawMind Mini", systemImageName: "hare")
        AppShortcut(intent: AskGoIntent(), phrases: ["Frag \(.applicationName) Go", "\(.applicationName) Go fragen"], shortTitle: "StrawMind Go", systemImageName: "bolt")
        AppShortcut(intent: AskProIntent(), phrases: ["Frag \(.applicationName) Pro", "\(.applicationName) Pro fragen"], shortTitle: "StrawMind Pro", systemImageName: "star")
        AppShortcut(intent: AskUltraIntent(), phrases: ["Frag \(.applicationName) Ultra", "\(.applicationName) Ultra fragen"], shortTitle: "StrawMind Ultra", systemImageName: "crown")
        AppShortcut(intent: OpenStrawMindIntent(), phrases: ["Öffne \(.applicationName)", "\(.applicationName) öffnen", "Öffne \(\.$section) in \(.applicationName)"], shortTitle: "Öffne StrawMind", systemImageName: "square.grid.2x2")
        AppShortcut(intent: StartAgentIntent(), phrases: ["Starte einen Agenten in \(.applicationName)", "\(.applicationName) Agent starten"], shortTitle: "Agent starten", systemImageName: "wand.and.sparkles")
        AppShortcut(intent: CreateImageIntent(), phrases: ["Erstelle ein Bild mit \(.applicationName)", "\(.applicationName) Bild erstellen"], shortTitle: "Bild erstellen", systemImageName: "photo")
        AppShortcut(intent: StartVoiceIntent(), phrases: ["Mit \(.applicationName) sprechen", "\(.applicationName) Sprachmodus"], shortTitle: "Sprachmodus", systemImageName: "waveform")
        AppShortcut(intent: UnitsLeftIntent(), phrases: ["Wie viele Einheiten habe ich in \(.applicationName)", "\(.applicationName) Einheiten"], shortTitle: "Einheiten", systemImageName: "gauge.with.dots.needle.50percent")
    }
}
