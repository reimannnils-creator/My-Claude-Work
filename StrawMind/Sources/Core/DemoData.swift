import Foundation

/// Beispieldaten für den Demo-Modus (Bildschirmfotos, Vorschau ohne Netz).
enum DemoData {
    static let me = MeResponse(
        user: UserProfile(id: "demo-user", email: "alex@strawmind.net", full_name: "Alex Weber", role: "admin", display_name: "Alex", language: "de", design_style: nil, theme: "strawmind", appearance: "system", kids_mode: false, voice: "river", ai_consent_at: "2026-11-30T10:00:00Z", avatar_url: nil, bio: nil, memory_enabled: true),
        account: AccountInfo(plan: "pro", plan_label: "Pro", plan_source: "store", plan_expires_at: "2027-01-01T00:00:00Z", vip: false, image_credits: 4, video_credits: 0, is_admin: true, unlimited: false,
                             limits: PlanLimits(label: "Pro", apps: 30, agent_active: 10, agent_max_steps: 1500, cloud_mb: 5120, file_mb: 100, speech: true, music: true, pro_model: true, surveys: true, units_day: 170, units_week: 680, widgets: 20, video: true, ultra_model: true)),
        usage: [
            "units_day": UsageItem(used: 96, limit: 170, period: "day"),
            "units_week": UsageItem(used: 412, limit: 680, period: "week"),
            "kind_chat": UsageItem(used: 214, limit: nil, period: "week"),
            "kind_agent": UsageItem(used: 160, limit: nil, period: "week"),
            "kind_image": UsageItem(used: 80, limit: nil, period: "week"),
            "kind_research": UsageItem(used: 40, limit: nil, period: "week"),
            "kind_ask": UsageItem(used: 18, limit: nil, period: "week"),
        ],
        announcements: [],
        unread_notifications: 2,
        store: nil,
        tiers: ModelTier.fallback,
        default_tier: "standard",
        units: UnitTable(unit: .init(label: "Einheiten", short: "E", cent: 0.1, week_factor: 4), day_limit: 170, week_limit: 680, rows: [
            .init(group: "Chat", label: "Nachricht · StrawMind Mini", units: 2), .init(group: "Chat", label: "Nachricht · StrawMind Go", units: 3),
            .init(group: "Chat", label: "Nachricht · StrawMind", units: 8), .init(group: "Chat", label: "Nachricht · StrawMind Pro", units: 20),
            .init(group: "Chat", label: "Nachricht · StrawMind Ultra", units: 35),
            .init(group: "Erstellen", label: "Bild", units: 40), .init(group: "Erstellen", label: "Video (4 / 6 / 8 Sekunden)", units: 240, note: "240 / 360 / 480"),
            .init(group: "Erstellen", label: "Vorlesen", units: 8), .init(group: "Erstellen", label: "Widget-HTML per KI", units: 10),
            .init(group: "Werkzeuge", label: "Websuche", units: 10), .init(group: "Werkzeuge", label: "Web-App ändern", units: 20),
            .init(group: "Agent", label: "Schritt · GPT-6 Luna", units: 5), .init(group: "Agent", label: "Schritt · Gemini 3.8 Flash", units: 6),
            .init(group: "Agent", label: "Schritt · GPT-6 Sol", units: 25), .init(group: "Agent", label: "Schritt · Claude Sonnet 5", units: 55),
            .init(group: "Agent", label: "Schritt · Claude Opus 5.5", units: 90),
        ])
    )

    static let chats: [Chat] = [
        Chat(id: "c1", title: "Photosynthese einfach erklärt", pinned: true, project_id: "p1", last_preview: "1. Woher bekommt die Pflanze ihre Energie? …", summary: "Erklärung mit Alltagsbeispiel und Quizfragen", tags: ["Biologie", "Präsentation"], mode: "auto", updated_date: ago(minutes: 12)),
        Chat(id: "c2", title: "Zinseszins richtig rechnen", pinned: false, project_id: nil, last_preview: "Nach 10 Jahren hast du 1.628,89 €.", summary: nil, tags: nil, mode: "math", updated_date: ago(minutes: 95)),
        Chat(id: "c3", title: "Sommerferien-Widget", pinned: false, project_id: nil, last_preview: "Fertig – dein Countdown zählt jeden Tag live herunter.", summary: nil, tags: nil, mode: "auto", updated_date: ago(minutes: 60 * 26)),
        Chat(id: "c4", title: "SwiftUI Liquid Glass Fragen", pinned: false, project_id: "p2", last_preview: "GlassEffectContainer bündelt mehrere …", summary: nil, tags: nil, mode: "code", updated_date: ago(minutes: 60 * 50)),
        Chat(id: "c5", title: "Minecraft-Addon Ideen", pinned: false, project_id: nil, last_preview: "Drei Ideen für neue Mobs im End …", summary: nil, tags: nil, mode: "auto", updated_date: ago(minutes: 60 * 24 * 6)),
    ]

    static let projects: [Project] = [
        Project(id: "p1", name: "Schule", description: "Latein, Mathe, Referate", instructions: "Erkläre einfach und mit Beispielen.", color: "yellow", symbol: "graduationcap"),
        Project(id: "p2", name: "StrawMind", description: "Die App selbst", instructions: nil, color: "pink", symbol: "sparkles"),
    ]

    /// Werbe-Screenshot (Demo „adchat“): genau eine Frage, kurze Antwort.
    static let adConversation: [ChatMessage] = [
        ChatMessage(id: "a1", role: "user", text: "Warum ist der Himmel eigentlich blau?", cards: nil, tools: nil, attachments: nil, created: ago(minutes: 1), mode: "auto"),
        ChatMessage(id: "a2", role: "assistant", text: "Sonnenlicht trifft auf winzige Luftteilchen und wird dabei gestreut – **blaues Licht** viel stärker als rotes. Deshalb erreicht uns aus allen Richtungen vor allem Blau.", cards: nil, tools: nil, attachments: nil, created: ago(minutes: 1), mode: "auto", tier: "standard", tier_label: "StrawMind"),
    ]

    /// Zweites Beispielgespräch (Demo „chat2“): Erklärung mit Formatierung und Quizfragen.
    static let conversation2: [ChatMessage] = [
        ChatMessage(id: "p1", role: "user", text: "Erklär mir in einfachen Worten, wie Photosynthese funktioniert – mit einem Beispiel aus dem Alltag.", cards: nil, tools: nil, attachments: nil, created: ago(minutes: 14), mode: "auto"),
        ChatMessage(id: "p2", role: "assistant", text: """
        ## Kurz gesagt
        Pflanzen bauen sich ihr Essen **selbst** – mit Licht als Energiequelle.

        1. Die Blätter nehmen **Kohlendioxid** aus der Luft auf.
        2. Die Wurzeln holen **Wasser** aus dem Boden.
        3. Das **Chlorophyll** fängt Sonnenlicht ein und macht daraus Zucker.
        4. Übrig bleibt **Sauerstoff** – den atmen wir ein.

        | Hinein | Heraus |
        |---|---|
        | Licht, Wasser, CO₂ | Zucker, Sauerstoff |

        > Alltagsbeispiel: Eine Zimmerpflanze am Fenster wächst zum Licht hin – dort kann sie am meisten Zucker bilden.
        """, cards: nil, tools: nil, attachments: nil, created: ago(minutes: 14), mode: "auto", tier: "pro", tier_label: "StrawMind Pro", units: 20),
        ChatMessage(id: "p3", role: "user", text: "Mach daraus 3 Quizfragen für meine Präsentation morgen.", cards: nil, tools: nil, attachments: nil, created: ago(minutes: 12), mode: "auto"),
        ChatMessage(id: "p4", role: "assistant", text: """
        Hier sind drei Fragen – von leicht bis knifflig:

        1. **Woher bekommt die Pflanze ihre Energie?**
           Antwort: aus dem Sonnenlicht.
        2. **Welches Gas gibt die Pflanze dabei ab?**
           Antwort: Sauerstoff.
        3. **Warum sind Blätter grün?**
           Antwort: Das Chlorophyll schluckt rotes und blaues Licht und wirft grünes zurück.

        Tipp: Stell Frage 3 zuletzt – sie sorgt meistens für einen Aha-Moment.
        """, cards: nil, tools: nil, attachments: nil, created: ago(minutes: 12), mode: "auto", tier: "standard", tier_label: "StrawMind", units: 8),
    ]

    /// Musik-Beispiel (Demo „chatmusic“): echter Song als MP3-Karte.
    static var musicConversation: [ChatMessage] {
        [
            ChatMessage(id: "s1", role: "user", text: "Mach mir einen fröhlichen Pop-Song über den Sommer an der Elbe, mit Gesang.", cards: nil, tools: nil, attachments: nil, created: ago(minutes: 3), mode: "music"),
            ChatMessage(id: "s2", role: "assistant", text: "Fertig – „Erdbeerlicht“ ist ein sonniger Pop-Song mit Gitarre, Synth-Bass und warmer Stimme, etwa eine Minute lang.", cards: [
                .object(["type": .string("music"), "title": .string("Erdbeerlicht"), "url": .string(""), "style": .string("Pop, Gitarre, Synth-Bass, 112 BPM"), "mood": .string("fröhlich"),
                         "instrumental": .bool(false), "duration": .number(60),
                         "lyrics": .string("[Verse]\nDer Morgen malt die Straßen gelb\nich lauf barfuß durch die Welt\n\n[Chorus]\nErdbeerlicht, Erdbeerlicht\nhalt mich fest und lass mich nicht")]),
            ], tools: [ToolUse(name: "compose_song", label: "Komponiert einen Song", ok: true)], attachments: nil, created: ago(minutes: 2), mode: "music", tier: "standard", tier_label: "StrawMind", units: 108),
        ]
    }

    /// Drittes Beispielgespräch (Demo „chatwidget“): die KI baut ein echtes Widget.
    static var conversation3: [ChatMessage] {
        [
            ChatMessage(id: "w1", role: "user", text: "Bau mir ein Widget für den Home-Bildschirm: Countdown bis zu den Sommerferien, schön sonnig gelb.", cards: nil, tools: nil, attachments: nil, created: ago(minutes: 3), mode: "auto"),
            ChatMessage(id: "w2", role: "assistant", text: "Fertig – dein Countdown zählt jeden Tag live herunter. Leg es über **Eigenes Widget** auf deinen Home-Bildschirm.", cards: [
                .object(["type": .string("widget"), "widget_id": .string("demo-3"), "name": .string("Sommerferien"), "family": .string("small"), "spec": .string(DemoWidgets.holidaySpec)]),
            ], tools: [ToolUse(name: "create_widget", label: "Baut ein Widget", ok: true)], attachments: nil, created: ago(minutes: 2), mode: "auto", tier: "standard", tier_label: "StrawMind", units: 18),
        ]
    }

    static let conversation: [ChatMessage] = [
        ChatMessage(id: "m1", role: "user", text: "Ich lege 1.000 € zu 5 % Zinsen an. Wie viel habe ich nach 10 Jahren?", cards: nil, tools: nil, attachments: nil, created: ago(minutes: 4), mode: "math"),
        ChatMessage(id: "m2", role: "assistant", text: """
        Mit Zinseszins wächst dein Geld jedes Jahr um 5 % des **aktuellen** Betrags.

        1. Formel: `K = 1000 · 1,05^10`
        2. `1,05^10 = 1,628894…`
        3. `1000 · 1,628894 = 1.628,89`

        | Jahr | Kapital |
        |---|---|
        | 0 | 1.000,00 € |
        | 5 | 1.276,28 € |
        | 10 | 1.628,89 € |

        **Ergebnis:** Nach 10 Jahren hast du **1.628,89 €** – also 628,89 € Zinsen.
        """, cards: [
            .object(["type": .string("chart"), "chart": .string("line"), "title": .string("Kapital in €"), "labels": .array((0...10).map { .string("\($0)") }),
                     "series": .array([.object(["name": .string("Kapital"), "values": .array([1000, 1050, 1102.5, 1157.63, 1215.51, 1276.28, 1340.1, 1407.1, 1477.46, 1551.33, 1628.89].map { .number($0) })])]), "unit": .string("€")]),
        ], tools: [ToolUse(name: "calculate", label: "Rechnet", ok: true), ToolUse(name: "show_chart", label: "Zeichnet ein Diagramm", ok: true)], attachments: nil, created: ago(minutes: 4), mode: "math", tier: "standard", tier_label: "StrawMind", units: 8),
        ChatMessage(id: "m3", role: "user", text: "Mach mir dazu eine Übersicht als Word-Datei und stell einen Timer auf 25 Minuten zum Lernen.", cards: nil, tools: nil, attachments: nil, created: ago(minutes: 2), mode: "auto"),
        ChatMessage(id: "m4", role: "assistant", text: "Fertig – die Übersicht liegt in deiner StrawCloud, und der Lern-Timer läuft.", cards: [
            .object(["type": .string("file"), "name": .string("Zinseszins-Übersicht.docx"), "mime": .string("application/vnd.openxmlformats-officedocument.wordprocessingml.document"), "size": .number(18432)]),
            .object(["type": .string("timer"), "kind": .string("timer"), "seconds": .number(1500), "label": .string("Lernen")]),
        ], tools: [ToolUse(name: "create_file", label: "Erstellt eine Datei", ok: true), ToolUse(name: "set_timer", label: "Stellt einen Timer", ok: true)], attachments: nil, created: ago(minutes: 1), mode: "auto", tier: "pro", tier_label: "StrawMind Pro", units: 20),
    ]

    static let tasks: [AgentTask] = [
        AgentTask(id: "t1", title: "Marktanalyse KI-Lern-Apps", goal: "Recherchiere die 10 wichtigsten KI-Lern-Apps im deutschsprachigen Raum, vergleiche Preise, Funktionen und Bewertungen und schreibe einen Bericht mit Empfehlung für StrawMind.", kind: "research", status: "running", model: nil,
                  todos: [AgentTodo(id: 1, text: "Apps und Quellen sammeln", status: "done"), AgentTodo(id: 2, text: "Preise und Funktionen vergleichen", status: "done"), AgentTodo(id: 3, text: "Bewertungen auswerten", status: "in_progress"), AgentTodo(id: 4, text: "Bericht schreiben", status: "pending"), AgentTodo(id: 5, text: "Prüfen und als DOCX exportieren", status: "pending")],
                  progress: nil, step_count: 23, max_steps: 400, next_run_at: nil, deliverables: [], last_error: nil, pending_question: nil, started_at: ago(minutes: 38), finished_at: nil, event_seq: nil, result: nil, result_paths: nil, chat_id: nil, updated_date: ago(minutes: 1)),
        AgentTask(id: "t2", title: "Präsentation Photosynthese", goal: "Erstelle eine Präsentation über Photosynthese für die 8. Klasse, 10 Folien, mit Diagrammen.", kind: "presentation", status: "waiting", model: nil,
                  todos: [AgentTodo(id: 1, text: "Thema recherchieren", status: "done"), AgentTodo(id: 2, text: "Folien planen", status: "in_progress"), AgentTodo(id: 3, text: "Folien gestalten", status: "pending")],
                  progress: nil, step_count: 9, max_steps: 400, next_run_at: nil, deliverables: [], last_error: nil, pending_question: AgentQuestion(question: "Soll die Präsentation eher verspielt (Klasse 8) oder sachlich wirken?", options: ["Verspielt mit Farben", "Sachlich und klar"]), started_at: ago(minutes: 70), finished_at: nil, event_seq: nil, result: nil, result_paths: nil, chat_id: nil, updated_date: ago(minutes: 20)),
        AgentTask(id: "t3", title: "Vokabel-Trainer als Web-App", goal: "Baue eine Web-App zum Lernen der Latein-Vokabeln aus Lektion 12 mit Karteikarten und Quiz.", kind: "app", status: "done", model: nil,
                  todos: [AgentTodo(id: 1, text: "Funktionen planen", status: "done"), AgentTodo(id: 2, text: "App bauen", status: "done"), AgentTodo(id: 3, text: "Testen und verbessern", status: "done")],
                  progress: nil, step_count: 41, max_steps: 400, next_run_at: nil, deliverables: [AgentDeliverable(name: "Vokabel-Trainer (App)", file_id: nil, presentation_id: nil, mime: "text/html", size: 48211, slides: nil)], last_error: nil, pending_question: nil, started_at: ago(minutes: 60 * 28), finished_at: ago(minutes: 60 * 27), event_seq: nil, result: "Die App „Vokabel-Trainer“ ist fertig: 48 Karteikarten, Quiz-Modus mit Wiederholung falscher Wörter und Fortschrittsanzeige. Sie funktioniert offline und auf dem iPad.", result_paths: ["index.html"], chat_id: nil, updated_date: ago(minutes: 60 * 27)),
    ]

    static let events: [AgentEvent] = [
        AgentEvent(id: "e1", seq: 1, kind: "status", title: "Aufgabe angelegt", detail: tasks[0].goal, tool: nil, data: nil, created_date: ago(minutes: 38)),
        AgentEvent(id: "e2", seq: 2, kind: "thought", title: "Ich verschaffe mir zuerst einen Überblick.", detail: "Ich verschaffe mir zuerst einen Überblick über den Markt und lege dann einen Plan an.", tool: nil, data: nil, created_date: ago(minutes: 37)),
        AgentEvent(id: "e4", seq: 4, kind: "tool", title: "Recherchiert im Web", detail: "{\"query\":\"beliebteste KI Lern-Apps Deutschland 2026\"}", tool: "web_search", data: nil, created_date: ago(minutes: 35)),
        AgentEvent(id: "e5", seq: 5, kind: "result", title: "Recherchiert im Web – erledigt", detail: "12 Apps gefunden, darunter Duolingo Max, Simpleclub, Studysmarter …", tool: "web_search", data: nil, created_date: ago(minutes: 34)),
        AgentEvent(id: "e5b", seq: 6, kind: "tool", title: "Liest eine Webseite", detail: "{\"url\":\"https://www.simpleclub.com/preise\"}", tool: "fetch_url", data: nil, created_date: ago(minutes: 33)),
        AgentEvent(id: "e5c", seq: 7, kind: "result", title: "Liest eine Webseite – erledigt", detail: "Preise: Basic 0 €, Plus 9,99 € pro Monat …", tool: "fetch_url", data: nil, created_date: ago(minutes: 33)),
        AgentEvent(id: "e6", seq: 8, kind: "tool", title: "Gibt eine Teilaufgabe ab", detail: "{\"task\":\"Preise aller 12 Apps mit Quellen\"}", tool: "delegate", data: nil, created_date: ago(minutes: 20)),
        AgentEvent(id: "e6b", seq: 9, kind: "result", title: "Gibt eine Teilaufgabe ab – erledigt", detail: "Tabelle mit 12 Preisen und Quellen.", tool: "delegate", data: nil, created_date: ago(minutes: 12)),
        AgentEvent(id: "e7", seq: 10, kind: "tool", title: "Schreibt eine Datei", detail: "{\"path\":\"vergleich.html\"}", tool: "file_write", data: nil, created_date: ago(minutes: 9)),
        AgentEvent(id: "e7b", seq: 11, kind: "result", title: "Schreibt eine Datei – erledigt", detail: "vergleich.html gespeichert (Version 2).", tool: "file_write", data: nil, created_date: ago(minutes: 9)),
        AgentEvent(id: "e3", seq: 12, kind: "plan", title: "Plan aktualisiert", detail: "✓ Apps und Quellen sammeln\n✓ Preise und Funktionen vergleichen\n▸ Bewertungen auswerten\n○ Bericht schreiben", tool: nil, data: nil, created_date: ago(minutes: 8)),
        AgentEvent(id: "e8", seq: 13, kind: "thought", title: "Jetzt werte ich die Bewertungen aus.", detail: "Preise und Funktionen stehen in **vergleich.html**. Jetzt werte ich die App-Store-Bewertungen aus, um Stärken und Schwächen je App zu finden.", tool: nil, data: nil, created_date: ago(minutes: 2)),
        AgentEvent(id: "e9", seq: 14, kind: "tool", title: "Recherchiert im Web", detail: "{\"query\":\"Studysmarter App Store Bewertungen\"}", tool: "web_search", data: nil, created_date: ago(minutes: 1)),
    ]

    static let html = """
    <!doctype html><html lang="de"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>
    html{background:#fff}body{font:300 15px -apple-system,system-ui;margin:0;padding:56px 18px 24px;color:#000;background:#fff linear-gradient(#FFFFA2,#fff 220px) no-repeat;min-height:100vh}
    h1{font-weight:200;font-size:30px;margin:0 0 4px}p{color:#0009}table{width:100%;border-collapse:collapse;margin-top:16px}
    td,th{text-align:left;padding:10px 6px;border-bottom:1px solid #00000014;font-weight:300}th{color:#0008;font-size:12px}
    .tag{display:inline-block;padding:2px 8px;border-radius:99px;background:#FFC3E7;color:#E5007F;font-size:12px}
    </style></head><body><h1>KI-Lern-Apps im Vergleich</h1><p>12 Apps · Preise und Funktionen · Stand heute</p>
    <table><tr><th>App</th><th>Preis</th><th>KI-Tutor</th></tr>
    <tr><td>Duolingo Max</td><td>13,99 €</td><td><span class="tag">ja</span></td></tr>
    <tr><td>Simpleclub</td><td>9,99 €</td><td><span class="tag">ja</span></td></tr>
    <tr><td>Studysmarter</td><td>8,99 €</td><td><span class="tag">ja</span></td></tr>
    <tr><td>Anton</td><td>0 €</td><td>nein</td></tr></table></body></html>
    """

    static let agentModels: [AgentModelOption] = [(String, String, String, Bool)]([
        ("gpt_6_luna", "GPT-6 Luna", "OpenAI", false), ("claude-sonnet-5", "Claude Sonnet 5", "Anthropic", false), ("claude_sonnet_4_6", "Claude Sonnet 4.6", "Anthropic", false),
        ("claude_opus_5_5", "Claude Opus 5.5", "Anthropic", true), ("claude_opus_5", "Claude Opus 5", "Anthropic", true),
        ("gpt_6_sol", "GPT-6 Sol", "OpenAI", true), ("gpt_5_6_terra", "GPT-5.6 Terra", "OpenAI", false),
        ("gemini_3_8_flash", "Gemini 3.8 Flash", "Google", false), ("gemini_3_1_pro", "Gemini 3.1 Pro", "Google", true), ("glm_5_2", "GLM 5.2", "Zhipu", false),
    ]).map { AgentModelOption(id: $0.0, label: $0.1, group: $0.2, pro: $0.3, allowed: true, units: agentStepUnits[$0.0]) }

    static let agentStepUnits: [String: Int] = [
        "claude-sonnet-5": 55, "claude_sonnet_4_6": 55, "claude_opus_5_5": 90, "claude_opus_5": 90, "gpt_6_luna": 5,
        "gpt_6_sol": 25, "gpt_5_6_terra": 12, "gemini_3_8_flash": 6, "gemini_3_1_pro": 25, "glm_5_2": 10,
    ]

    static let files: [AgentFile] = [
        AgentFile(id: "f1", path: "quellen.md", size: 4821, mime: "text/markdown", version: 3, url: nil, content: nil, updated_date: ago(minutes: 30)),
        AgentFile(id: "f2", path: "vergleich.html", size: 2210, mime: "text/html", version: 2, url: nil, content: nil, updated_date: ago(minutes: 9)),
        AgentFile(id: "f3", path: "notizen/bewertungen.md", size: 1330, mime: "text/markdown", version: 1, url: nil, content: nil, updated_date: ago(minutes: 2)),
    ]

    static let notes: [Note] = [
        Note(id: "n1", title: "Einkauf", body: "Milch, Erdbeeren, Brot", tags: ["Alltag"], pinned: true, color: "yellow", updated_date: ago(minutes: 30)),
        Note(id: "n2", title: "Ideen für das Addon", body: "Spectral Mobs im End, neue Musikdisc", tags: ["Minecraft"], pinned: false, color: "pink", updated_date: ago(minutes: 60 * 30)),
    ]

    static let media: [MediaItem] = [
        MediaItem(id: "md1", kind: "presentation", title: "Photosynthese", prompt: nil, url: nil, mime: nil, meta: nil, created_date: ago(minutes: 90)),
        MediaItem(id: "md2", kind: "audio", title: "Lernpodcast Latein", prompt: nil, url: nil, mime: "audio/mpeg", meta: nil, created_date: ago(minutes: 300)),
        MediaItem(id: "md3", kind: "app", title: "Vokabel-Trainer", prompt: nil, url: nil, mime: "text/html", meta: nil, created_date: ago(minutes: 60 * 27)),
        MediaItem(id: "md4", kind: "music", title: "Sommer-Jingle", prompt: nil, url: nil, mime: nil, meta: .object(["status": .string("done"), "style": .string("Pop"), "instrumental": .bool(true), "duration": .number(30)]), created_date: ago(minutes: 60 * 40)),
    ]

    static let music: [MediaItem] = [
        MediaItem(id: "mu0", kind: "music", title: "Neon über der Alster", prompt: "Synthwave bei Nacht", url: nil, mime: "audio/mpeg",
                  meta: .object(["status": .string("pending"), "style": .string("Synthwave"), "mood": .string("verträumt")]), created_date: ago(minutes: 0.5)),
        MediaItem(id: "mu1", kind: "music", title: "Erdbeerlicht", prompt: "Sommerabend an der Elbe", url: nil, mime: "audio/mpeg",
                  meta: .object(["status": .string("done"), "style": .string("Pop"), "mood": .string("fröhlich"), "instrumental": .bool(false), "duration": .number(60),
                                 "lyrics": .string("[Verse]\nDer Morgen malt die Straßen gelb\nich lauf barfuß durch die Welt\n\n[Chorus]\nErdbeerlicht, Erdbeerlicht\nhalt mich fest und lass mich nicht")]), created_date: ago(minutes: 12)),
        MediaItem(id: "mu2", kind: "music", title: "Lernmusik für Latein", prompt: "ruhige Lo-Fi-Beats zum Lernen", url: nil, mime: "audio/mpeg",
                  meta: .object(["status": .string("done"), "style": .string("Lo-Fi"), "mood": .string("ruhig"), "instrumental": .bool(true), "duration": .number(120)]), created_date: ago(minutes: 60 * 26)),
    ]

    static func ago(minutes: Double) -> String { ISO.string(Date().addingTimeInterval(-minutes * 60)) }
}
