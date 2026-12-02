import SwiftUI
import Charts

/// Admin-Bereich (nur für Rolle „admin“). Alle Aufrufe laufen über api/v1/admin/…
struct AdminView: View {
    @Environment(AppModel.self) private var app
    @State private var stats: JSONValue = .null
    @State private var error: String?

    var body: some View {
        List {
            if let error { Banner(kind: .error, text: error).listRowBackground(Color.clear) }
            Section("Übersicht") {
                LabeledContent("Nutzer", value: stats["users"].string ?? "–")
                LabeledContent("Chats", value: stats["chats"].string ?? "–")
                LabeledContent("Agenten-Aufgaben", value: "\(stats["agent_tasks"].string ?? "–") (aktiv: \(stats["agent_active"].string ?? "–"))")
                LabeledContent("Medien", value: stats["media"].string ?? "–")
                LabeledContent("Offene Meldungen", value: stats["open_reports"].string ?? "–")
                let plans = stats["plans"].object.map { KeyCount(id: $0.key, value: $0.value.double ?? 0) }.sorted { $0.value > $1.value }
                if !plans.isEmpty {
                    Chart(plans) { p in
                        SectorMark(angle: .value("Nutzer", p.value), innerRadius: .ratio(0.6)).foregroundStyle(by: .value("Plan", p.id))
                    }
                    .frame(height: 160)
                }
                let usage = stats["usage_today"].object.compactMap { k, v in v.double.map { KeyCount(id: k, value: $0) } }.sorted { $0.value > $1.value }
                if !usage.isEmpty {
                    Text("Verbrauch heute").font(.caption).foregroundStyle(.secondary)
                    ForEach(usage) { u in LabeledContent(u.id, value: "\(Int(u.value))") }
                }
            }
            Section("Verwalten") {
                NavigationLink { AdminUsersView() } label: { Label("Nutzer", systemImage: "person.2") }
                NavigationLink { AdminCodesView() } label: { Label("Codes", systemImage: "ticket") }
                NavigationLink { AdminAnnouncementsView() } label: { Label("Hinweise und Mitteilungen", systemImage: "megaphone") }
                NavigationLink { AdminSettingsView() } label: { Label("Prompts, Modelle, Rechtliches", systemImage: "slider.horizontal.3") }
                NavigationLink { AdminReportsView() } label: { Label("Meldungen", systemImage: "flag").badge(stats["open_reports"].int ?? 0) }
                NavigationLink { AdminAgentsView() } label: { Label("Agenten", systemImage: "brain.head.profile") }
                NavigationLink { AdminAuditView() } label: { Label("Protokoll", systemImage: "list.bullet.rectangle") }
                NavigationLink { AdminSystemView() } label: { Label("System", systemImage: "stethoscope") }
            }
        }
        .navigationTitle("Admin")
        .refreshable { await load() }
        .task { await load() }
    }

    private func load() async {
        if app.isDemo { let demo: [String: Any] = ["users": 128, "chats": 4210, "agent_tasks": 311, "agent_active": 7, "media": 902, "open_reports": 1, "plans": ["free": 96, "plus": 22, "pro": 8, "business": 2]]
            stats = .from(demo); return }
        do { stats = try await API.shared.call("admin/stats"); error = nil } catch { self.error = error.localizedDescription }
    }
}

struct KeyCount: Identifiable {
    var id: String
    var value: Double
}

// MARK: Nutzer

struct AdminUsersView: View {
    @State private var q = ""
    @State private var items: [JSONValue] = []

    var body: some View {
        List(items.indices, id: \.self) { i in
            let u = items[i]
            NavigationLink { AdminUserDetail(id: u["id"].string ?? "") } label: {
                VStack(alignment: .leading, spacing: 2) {
                    Text(u["full_name"].string ?? u["email"].string ?? "").font(.subheadline.weight(.ultraLight))
                    Text("\(u["email"].string ?? "") · \((u["account"]["plan"].string ?? "free").uppercased())\(u["role"].string == "admin" ? " · Admin" : "")\(u["account"]["banned"].bool == true ? " · gesperrt" : "")")
                        .font(.caption).foregroundStyle(.secondary)
                }
            }
        }
        .navigationTitle("Nutzer")
        .searchable(text: $q, prompt: "E-Mail oder Name")
        .task(id: q) {
            try? await Task.sleep(for: .milliseconds(300))
            if let r = try? await API.shared.call("admin/users", ["q": q]) { items = r["items"].array }
        }
    }
}

struct AdminUserDetail: View {
    var id: String
    @State private var data: JSONValue = .null
    @State private var plan = "free"
    @State private var months = 0
    @State private var imageCredits = 0
    @State private var info: String?

    var body: some View {
        Form {
            if let info { Text(info).foregroundStyle(Brand.hotPink) }
            Section("Konto") {
                LabeledContent("E-Mail", value: data["user"]["email"].string ?? "")
                LabeledContent("Rolle", value: data["user"]["role"].string ?? "user")
                LabeledContent("Chats", value: data["chats"].string ?? "0")
                if let exp = data["account"]["plan_expires_at"].string { LabeledContent("Plan läuft bis", value: ISO.date(exp)?.formatted(date: .abbreviated, time: .omitted) ?? exp) }
            }
            Section("Plan setzen") {
                Picker("Plan", selection: $plan) { ForEach(["free", "plus", "pro", "business"], id: \.self) { Text($0.capitalized).tag($0) } }
                Stepper("Monate: \(months == 0 ? "dauerhaft" : "\(months)")", value: $months, in: 0...120)
                Stepper("Bild-Guthaben: \(imageCredits)", value: $imageCredits, in: 0...10000, step: 10)
                Button("Speichern") { Task { await act("admin/user/set_plan", ["id": id, "plan": plan, "months": months, "image_credits": imageCredits], "Plan gespeichert.") } }
            }
            Section("Aktionen") {
                let isAdmin = data["user"]["role"].string == "admin"
                Button(isAdmin ? "Admin-Rechte entziehen" : "Zum Admin machen") { Task { await act("admin/user/role", ["id": id, "role": isAdmin ? "user" : "admin"], "Rolle geändert.") } }
                let banned = data["account"]["banned"].bool == true
                Button(banned ? "Sperre aufheben" : "Sperren", role: banned ? nil : .destructive) { Task { await act("admin/user/ban", ["id": id, "banned": !banned], banned ? "Entsperrt." : "Gesperrt.") } }
            }
            Section("Verbrauch diesen Monat") {
                ForEach(data["usage_month"].object.sorted { $0.key < $1.key }, id: \.key) { k, v in LabeledContent(k, value: v.string ?? "0") }
            }
            Section("Letzte Agenten-Aufgaben") {
                ForEach(Array(data["tasks"].array.enumerated()), id: \.offset) { _, t in
                    LabeledContent(t["title"].string ?? "Aufgabe", value: "\(t["status"].string ?? "") · \(t["step_count"].int ?? 0) Schritte")
                }
            }
        }
        .navigationTitle(data["user"]["full_name"].string ?? "Nutzer")
        .task { await load() }
    }

    private func load() async {
        guard let r = try? await API.shared.call("admin/user/get", ["id": id]) else { return }
        data = r
        plan = r["account"]["plan"].string ?? "free"
        imageCredits = r["account"]["image_credits"].int ?? 0
    }

    private func act(_ action: String, _ body: [String: Any], _ ok: String) async {
        do { _ = try await API.shared.call(action, body); info = ok; await load() } catch { info = error.localizedDescription }
    }
}

// MARK: Codes

struct AdminCodesView: View {
    @State private var items: [JSONValue] = []
    @State private var creating = false

    var body: some View {
        List {
            ForEach(items.indices, id: \.self) { i in
                let c = items[i]
                VStack(alignment: .leading, spacing: 2) {
                    HStack {
                        Text(c["code"].string ?? "").font(.body.monospaced().weight(.ultraLight))
                        if c["active"].bool == false { Text("inaktiv").font(.caption2).foregroundStyle(Brand.berry) }
                    }
                    Text(c["kind"].string == "credits" ? "\(c["image_credits"].int ?? 0) Bilder, \(c["video_credits"].int ?? 0) Videos" : "\((c["plan"].string ?? "plus").uppercased()) · \(c["months"].int ?? 0) Monate")
                        .font(.caption).foregroundStyle(.secondary)
                    Text("\(c["redemptions"].int ?? 0) / \(c["max_redemptions"].int ?? 1) eingelöst\(c["label"].string.map { $0.isEmpty ? "" : " · " + $0 } ?? "")").font(.caption2).foregroundStyle(.tertiary)
                }
                .swipeActions {
                    Button("Löschen", role: .destructive) { Task { _ = try? await API.shared.call("admin/codes/delete", ["id": c["id"].string ?? ""]); await load() } }
                }
            }
        }
        .navigationTitle("Codes")
        .toolbar { Button { creating = true } label: { Image(systemName: "plus") } }
        .sheet(isPresented: $creating) { AdminCodeEditor { await load() } }
        .task { await load() }
    }

    private func load() async { if let r = try? await API.shared.call("admin/codes/list") { items = r["items"].array } }
}

struct AdminCodeEditor: View {
    @Environment(\.dismiss) private var dismiss
    var onSave: () async -> Void
    @State private var code = ""
    @State private var label = ""
    @State private var kind = "plan"
    @State private var plan = "plus"
    @State private var months = 1
    @State private var images = 50
    @State private var videos = 0
    @State private var maxUses = 1
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Form {
                TextField("Code (leer = zufällig)", text: $code).textInputAutocapitalization(.characters).autocorrectionDisabled()
                TextField("Bezeichnung", text: $label)
                Picker("Art", selection: $kind) { Text("Plan").tag("plan"); Text("Guthaben").tag("credits") }.pickerStyle(.segmented)
                if kind == "plan" {
                    Picker("Plan", selection: $plan) { ForEach(["plus", "pro", "business"], id: \.self) { Text($0.capitalized).tag($0) } }
                    Stepper("Monate: \(months == 0 ? "dauerhaft" : "\(months)")", value: $months, in: 0...120)
                } else {
                    Stepper("Bilder: \(images)", value: $images, in: 0...10000, step: 10)
                    Stepper("Videos: \(videos)", value: $videos, in: 0...1000)
                }
                Stepper("Höchstens \(maxUses)× einlösbar", value: $maxUses, in: 1...100000)
                if let error { Text(error).foregroundStyle(Brand.berry) }
            }
            .navigationTitle("Neuer Code")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Erstellen") {
                        Task {
                            do {
                                _ = try await API.shared.call("admin/codes/save", ["code": code, "label": label, "kind": kind, "plan": plan, "months": months, "image_credits": images, "video_credits": videos, "max_redemptions": maxUses])
                                await onSave(); dismiss()
                            } catch { self.error = error.localizedDescription }
                        }
                    }
                }
            }
        }
    }
}

// MARK: Hinweise und Mitteilungen

struct AdminAnnouncementsView: View {
    @State private var items: [JSONValue] = []
    @State private var text = ""
    @State private var level = "info"
    @State private var pushTitle = ""
    @State private var pushBody = ""
    @State private var info: String?

    var body: some View {
        Form {
            Section("Hinweis-Leiste in der App") {
                TextField("Text", text: $text, axis: .vertical)
                Picker("Art", selection: $level) { Text("Info").tag("info"); Text("Warnung").tag("warning"); Text("Erfolg").tag("success") }
                Button("Veröffentlichen") {
                    Task { _ = try? await API.shared.call("admin/announcements/save", ["text": text, "level": level]); text = ""; await load() }
                }
                .disabled(text.trimmed.isEmpty)
            }
            Section("Aktive Hinweise") {
                ForEach(items.indices, id: \.self) { i in
                    Text(items[i]["text"].string ?? "")
                        .swipeActions { Button("Löschen", role: .destructive) { Task { _ = try? await API.shared.call("admin/announcements/delete", ["id": items[i]["id"].string ?? ""]); await load() } } }
                }
            }
            Section("Mitteilung an alle Nutzer") {
                TextField("Titel", text: $pushTitle)
                TextField("Text", text: $pushBody, axis: .vertical)
                Button("An alle senden") {
                    Task {
                        if let r = try? await API.shared.call("admin/notify", ["all": true, "title": pushTitle, "body": pushBody]) { info = "An \(r["sent"].int ?? 0) Nutzer gesendet." }
                        pushTitle = ""; pushBody = ""
                    }
                }
                .disabled(pushTitle.trimmed.isEmpty)
                if let info { Text(info).foregroundStyle(Brand.hotPink) }
            }
        }
        .navigationTitle("Hinweise")
        .task { await load() }
    }

    private func load() async { if let r = try? await API.shared.call("admin/announcements/list") { items = r["items"].array } }
}

// MARK: Einstellungen (Prompts, Modelle, Rechtstexte)

struct AdminSettingsView: View {
    @State private var settings: [String: JSONValue] = [:]
    @State private var defaults: JSONValue = .null
    @State private var keys: [String] = []

    var body: some View {
        List {
            Section("System-Prompts") {
                ForEach(keys, id: \.self) { k in
                    NavigationLink {
                        AdminTextEditor(key: "prompt.\(k)", initial: settings["prompt.\(k)"]?.string ?? defaults["prompts"][k].string ?? "", isDefault: settings["prompt.\(k)"] == nil)
                    } label: {
                        HStack { Text(k); Spacer(); if settings["prompt.\(k)"] != nil { Text("angepasst").font(.caption).foregroundStyle(Brand.magenta) } }
                    }
                }
            }
            Section("Modelle") {
                ForEach(["chat", "pro", "agent", "fast", "research", "vision"], id: \.self) { m in
                    NavigationLink {
                        AdminTextEditor(key: "model.\(m)", initial: settings["model.\(m)"]?.string ?? defaults["models"][m].string ?? "", isDefault: settings["model.\(m)"] == nil, singleLine: true)
                    } label: { LabeledContent(m, value: settings["model.\(m)"]?.string ?? defaults["models"][m].string ?? "") }
                }
            }
            Section("Rechtliches und Kontakt") {
                ForEach([("impressum", "Impressum"), ("datenschutz", "Datenschutzerklärung"), ("support_email", "Support-E-Mail"), ("maintenance_message", "Wartungshinweis"), ("public_origin", "Öffentliche Adresse")], id: \.0) { k, title in
                    NavigationLink(title) { AdminTextEditor(key: k, initial: settings[k]?.string ?? "", isDefault: settings[k] == nil, singleLine: k == "support_email" || k == "public_origin") }
                }
            }
        }
        .navigationTitle("Einstellungen")
        .task {
            guard let r = try? await API.shared.call("admin/settings/get") else { return }
            settings = r["settings"].object
            defaults = r["defaults"]
            keys = r["prompt_keys"].array.compactMap(\.string)
        }
    }
}

struct AdminTextEditor: View {
    var key: String
    @State var initial: String
    var isDefault: Bool
    var singleLine = false
    @State private var info: String?

    var body: some View {
        Form {
            if isDefault { Text("Zeigt den Standardwert. Speichern überschreibt ihn.").font(.caption).foregroundStyle(.secondary) }
            if singleLine {
                TextField(key, text: $initial).autocorrectionDisabled().textInputAutocapitalization(.never)
            } else {
                TextEditor(text: $initial).frame(minHeight: 380).font(.callout.monospaced())
            }
            Button("Speichern") {
                Task {
                    do { _ = try await API.shared.call("admin/settings/set", ["key": key, "value": initial]); info = "Gespeichert." }
                    catch { info = error.localizedDescription }
                }
            }
            Button("Auf Standard zurücksetzen", role: .destructive) {
                Task { _ = try? await API.shared.call("admin/settings/set", ["key": key, "value": ""]); info = "Zurückgesetzt." }
            }
            if let info { Text(info).foregroundStyle(.secondary) }
        }
        .navigationTitle(key)
        .navigationBarTitleDisplayMode(.inline)
    }
}

// MARK: Meldungen, Agenten, Protokoll, System

struct AdminReportsView: View {
    @State private var items: [JSONValue] = []
    var body: some View {
        List(items.indices, id: \.self) { i in
            let r = items[i]
            VStack(alignment: .leading, spacing: 4) {
                Text(r["kind"].string ?? "Meldung").font(.subheadline.weight(.ultraLight))
                Text(r["reason"].string ?? "").font(.caption)
                Text("\(r["status"].string ?? "") · \(ISO.relative(r["created_date"].string))").font(.caption2).foregroundStyle(.secondary)
            }
            .swipeActions {
                Button("Erledigt") { Task { _ = try? await API.shared.call("admin/reports/resolve", ["id": r["id"].string ?? "", "status": "done"]); await load() } }.tint(Brand.hotPink)
                Button("Verwerfen") { Task { _ = try? await API.shared.call("admin/reports/resolve", ["id": r["id"].string ?? "", "status": "dismissed"]); await load() } }
            }
        }
        .navigationTitle("Meldungen")
        .task { await load() }
    }
    private func load() async { if let r = try? await API.shared.call("admin/reports/list", ["status": "open"]) { items = r["items"].array } }
}

struct AdminAgentsView: View {
    @State private var items: [JSONValue] = []
    var body: some View {
        List(items.indices, id: \.self) { i in
            let t = items[i]
            VStack(alignment: .leading, spacing: 2) {
                Text(t["title"].string ?? t["goal"].string ?? "Aufgabe").font(.subheadline.weight(.ultraLight)).lineLimit(1)
                Text("\(t["status"].string ?? "") · \(t["step_count"].int ?? 0) Schritte · \(ISO.relative(t["updated_date"].string))").font(.caption).foregroundStyle(.secondary)
                if let e = t["last_error"].string, !e.isEmpty { Text(e).font(.caption2).foregroundStyle(Brand.berry).lineLimit(2) }
            }
            .swipeActions {
                if ["queued", "running", "waiting", "sleeping", "paused"].contains(t["status"].string ?? "") {
                    Button("Stoppen", role: .destructive) { Task { _ = try? await API.shared.call("admin/agents/stop", ["id": t["id"].string ?? ""]); await load() } }
                }
            }
        }
        .navigationTitle("Agenten")
        .refreshable { await load() }
        .task { await load() }
    }
    private func load() async { if let r = try? await API.shared.call("admin/agents") { items = r["items"].array } }
}

struct AdminAuditView: View {
    @State private var items: [JSONValue] = []
    var body: some View {
        List(items.indices, id: \.self) { i in
            let a = items[i]
            VStack(alignment: .leading, spacing: 2) {
                Text(a["action"].string ?? "").font(.subheadline.monospaced())
                Text("\(a["target"].string ?? "") · \(ISO.relative(a["created_date"].string))").font(.caption).foregroundStyle(.secondary)
            }
        }
        .navigationTitle("Protokoll")
        .task { if let r = try? await API.shared.call("admin/audit") { items = r["items"].array } }
    }
}

struct AdminSystemView: View {
    @State private var result: JSONValue = .null
    @State private var busy = false

    var body: some View {
        Form {
            Section {
                Button("Systemtest ausführen") { Task { await run("admin/selftest") } }
                Button("Wartung jetzt ausführen") { Task { await run("admin/maintenance") } }
            } footer: { Text("Der Systemtest zählt Datensätze und prüft die KI-Verbindung. Er erzeugt keine KI-Antworten.") }
            if busy { ProgressView() }
            if !result.isNull {
                Section("Ergebnis") {
                    ForEach(lines(result), id: \.0) { k, v in LabeledContent(k, value: v) }
                }
            }
        }
        .navigationTitle("System")
    }

    private func run(_ action: String) async {
        busy = true
        result = (try? await API.shared.call(action)) ?? .from(["fehler": "Aufruf fehlgeschlagen"])
        busy = false
    }

    private func lines(_ v: JSONValue, prefix: String = "") -> [(String, String)] {
        var out: [(String, String)] = []
        for (k, x) in v.object.sorted(by: { $0.key < $1.key }) {
            if case .object = x { out += lines(x, prefix: prefix + k + ".") } else { out.append((prefix + k, x.string ?? "")) }
        }
        return out
    }
}
