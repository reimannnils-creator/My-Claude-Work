import SwiftUI

/// KI-Helfer der Straw-Apps (Backend: apps/assist, schnelles Modell, 2 Einheiten pro Aufruf).
enum Assist {
    struct Action: Identifiable, Hashable {
        var task: String
        var title: String
        var symbol: String
        var id: String { task }
    }

    static let notes: [Action] = [
        Action(task: "summarize", title: "Zusammenfassen", symbol: "text.append"),
        Action(task: "todo", title: "Als Aufgabenliste", symbol: "checklist"),
        Action(task: "improve", title: "Sprachlich verbessern", symbol: "textformat"),
        Action(task: "continue", title: "Weiterschreiben", symbol: "text.line.last.and.arrowtriangle.forward"),
        Action(task: "title", title: "Titel vorschlagen", symbol: "character.cursor.ibeam"),
    ]

    static let docs: [Action] = [
        Action(task: "improve", title: "Überarbeiten", symbol: "wand.and.stars"),
        Action(task: "shorten", title: "Kürzen", symbol: "arrow.down.right.and.arrow.up.left"),
        Action(task: "expand", title: "Ausbauen", symbol: "arrow.up.left.and.arrow.down.right"),
        Action(task: "formal", title: "Förmlicher", symbol: "briefcase"),
        Action(task: "casual", title: "Lockerer", symbol: "face.smiling"),
        Action(task: "translate_en", title: "Ins Englische", symbol: "globe"),
    ]

    /// Führt eine Aufgabe aus. Text-Aufgaben liefern `text`, JSON-Aufgaben `data`.
    @MainActor
    static func run(app: String, task: String, text: String, demo: Bool) async throws -> JSONValue {
        if demo { return demoResult(app: app, task: task, text: text) }
        return try await API.shared.call("apps/assist", ["app": app, "task": task, "text": text, "timezone": TimeZone.current.identifier])
    }

    private static func demoResult(app: String, task: String, text: String) -> JSONValue {
        switch (app, task) {
        case ("notes", "summarize"): return .object(["text": .string("- Einkauf für das Wochenende\n- Milch, Brot und Erdbeeren\n- Bis Samstag erledigen")])
        case ("notes", "todo"): return .object(["text": .string("- [ ] Milch kaufen\n- [ ] Brot holen\n- [ ] Erdbeeren besorgen")])
        case ("notes", "title"): return .object(["text": .string("Wochenend-Einkauf")])
        case ("sheets", "table"):
            return .object(["data": .object(["rows": .array([
                .array(["Monat", "Einnahmen", "Ausgaben", "Rest"].map { .string($0) }),
                .array(["Januar", "1200", "950", "=B2-C2"].map { .string($0) }),
                .array(["Februar", "1250", "1010", "=B3-C3"].map { .string($0) }),
                .array(["März", "1180", "890", "=B4-C4"].map { .string($0) }),
                .array(["Summe", "=SUMME(B2:B4)", "=SUMME(C2:C4)", "=SUMME(D2:D4)"].map { .string($0) }),
            ])])])
        case ("date", "parse"):
            let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"
            let d = Calendar.current.date(byAdding: .day, value: 1, to: Date()) ?? Date()
            return .object(["data": .object(["title": .string("Zahnarzt"), "date": .string(f.string(from: d)), "time": .string("15:00"), "note": .string("")])])
        case ("surveys", "questions"):
            return .object(["data": .object(["title": .string("Klassenfahrt 2027"), "questions": .array([
                .object(["text": .string("Wohin soll es gehen?"), "type": .string("single"), "options": .array(["Ostsee", "Harz", "Berlin"].map { .string($0) })]),
                .object(["text": .string("Was ist dir wichtig?"), "type": .string("multi"), "options": .array(["Natur", "Stadt", "Sport", "Kultur"].map { .string($0) })]),
                .object(["text": .string("Weitere Wünsche?"), "type": .string("text"), "options": .array([])]),
            ])])])
        case ("sun", _): return .object(["text": .string("Heute bleibt es mild und meist trocken. Eine leichte Jacke reicht, den Schirm kannst du zu Hause lassen. Am schönsten ist es draußen am frühen Nachmittag.")])
        case ("music", "lyrics"): return .object(["text": .string("[Verse]\nDer Morgen malt die Straßen gelb\nich lauf barfuß durch die Welt\n\n[Chorus]\nErdbeerlicht, Erdbeerlicht\nhalt mich fest und lass mich nicht\n\n[Verse]\nDie Stadt summt leise unser Lied\nweil heut nur Gutes mit uns zieht\n\n[Chorus]\nErdbeerlicht, Erdbeerlicht\nhalt mich fest und lass mich nicht")])
        default:
            return .object(["text": .string("Überarbeitete Fassung:\n\n" + text)])
        }
    }
}

/// Menü „KI-Helfer“ für die Werkzeugleiste. Zeigt beim Arbeiten einen Ladekreis.
struct AssistMenu: View {
    @Environment(\.kit) private var kit
    var actions: [Assist.Action]
    var busy: Bool
    var run: (Assist.Action) -> Void

    var body: some View {
        Menu {
            Section("KI-Helfer · 2 Einheiten") {
                ForEach(actions) { a in
                    Button { run(a) } label: { Label(a.title, systemImage: a.symbol) }
                }
            }
        } label: {
            if busy { ProgressView() } else { Image(systemName: "sparkles") }
        }
        .disabled(busy)
        .accessibilityLabel("KI-Helfer")
    }
}

/// Zeile mit KI-Eingabe (z. B. „Termin aus Text“, „Tabelle beschreiben“).
struct AssistPromptBar: View {
    @Environment(\.kit) private var kit
    var placeholder: String
    @Binding var text: String
    var busy: Bool
    var submit: () -> Void

    var body: some View {
        HStack(spacing: 8) {
            Image(systemName: "sparkles").foregroundStyle(kit.accent)
            TextField(placeholder, text: $text, axis: .vertical)
                .lineLimit(1...3)
                .onSubmit(submit)
            if busy {
                ProgressView()
            } else {
                Button(action: submit) { Image(systemName: "arrow.up").font(.subheadline.weight(.semibold)).frame(width: 30, height: 30) }
                    .buttonStyle(.glassProminent)
                    .buttonBorderShape(.circle)
                    .tint(kit.accent)
                    .disabled(text.trimmed.isEmpty)
            }
        }
        .padding(.leading, 14)
        .padding(.trailing, 6)
        .padding(.vertical, 6)
        .strawGlass(in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }
}
