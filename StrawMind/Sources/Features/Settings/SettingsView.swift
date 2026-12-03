import SwiftUI
import UserNotifications

/// Einstellungen-Tab: oben das Profil, darunter alles als native SwiftUI-Liste.
struct SettingsView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @State private var code = ""
    @State private var codeResult: String?
    @State private var codeError: String?
    @State private var exportURL: URL?
    @State private var busy = false
    @State private var confirmDelete = false
    @State private var deleteText = ""
    @State private var confirmKids = false
    @State private var showPaywall = false

    var body: some View {
        NavigationStack {
            Form {
                profileSection
                usageSection
                aiSection
                codeSection
                Section("Mitteilungen und Widgets") {
                    NavigationLink { NotificationsView() } label: {
                        Label("Mitteilungen", systemImage: "bell")
                            .badge(app.unreadNotifications)
                    }
                    NavigationLink { WidgetGallery() } label: {
                        Label("Widgets", systemImage: "square.grid.3x2")
                    }
                }
                privacySection
                if app.isAdmin {
                    Section("Verwaltung") {
                        NavigationLink { AdminView() } label: { Label("Admin-Bereich", systemImage: "gearshape.2") }
                    }
                }
                accountSection
                Section {
                    VStack(spacing: Space.s) {
                        BrandLogoMark().frame(width: 120)
                        Text("StrawMind 2.0").font(.subheadline.weight(.ultraLight))
                        Text("Entwickelt von Nils Reimann und Alan Neumann").font(.caption).foregroundStyle(kit.secondaryText)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, Space.s)
                    .listRowBackground(Color.clear)
                }
            }
            .brandListBackground()
            .navigationTitle("Einstellungen")
            .alert("Konto löschen?", isPresented: $confirmDelete) {
                TextField("LÖSCHEN eingeben", text: $deleteText)
                Button("Endgültig löschen", role: .destructive) { Task { await deleteAccount() } }
                Button("Abbrechen", role: .cancel) { deleteText = "" }
            } message: {
                Text("Alle Chats, Dateien, Medien, Agenten-Aufgaben und dein Konto werden gelöscht. Ein laufendes App-Store-Abo kündigst du in den iPhone-Einstellungen.")
            }
            .sheet(isPresented: $showPaywall) { PaywallView().environment(\.kit, kit) }
            .confirmationDialog("Kindermodus einschalten?", isPresented: $confirmKids, titleVisibility: .visible) {
                Button("Einschalten") { app.updateProfile(["kids_mode": true]) }
            } message: {
                Text("Einfache Sprache, keine Videos, keine Web-Recherche, kein Agent. Ausschalten nur hier in den Einstellungen.")
            }
        }
        .onAppear {
            if let invite = app.inviteCode { code = invite; app.inviteCode = nil }
        }
    }

    // MARK: Abschnitte

    private var profileSection: some View {
        Section {
            HStack(spacing: Space.m) {
                Text(app.user?.initials ?? "S")
                    .font(.title2.weight(.ultraLight)).foregroundStyle(kit.onAccent)
                    .frame(width: 58, height: 58).background(kit.gradient, in: Circle())
                VStack(alignment: .leading, spacing: 3) {
                    Text(app.user?.name ?? "Gast").font(.headline.weight(.ultraLight))
                    Text(app.user?.email ?? "").font(.subheadline).foregroundStyle(kit.secondaryText)
                    Text(app.planLabel + (app.account?.unlimited == true ? " · unbegrenzt" : ""))
                        .font(.caption.weight(.ultraLight)).foregroundStyle(Brand.magenta)
                        .padding(.horizontal, 8).padding(.vertical, 3).background(Brand.blush.opacity(0.6), in: Capsule())
                }
            }
            Button { showPaywall = true } label: { Label("Plan und Abo", systemImage: "crown") }
        }
    }

    private var usageSection: some View {
        Section("Nutzung") {
            let order: [(String, String)] = [("message", "Nachrichten heute"), ("image", "Bilder heute"), ("research", "Recherchen heute"), ("agent_step", "Agenten-Schritte heute"), ("agent_pro_step", "Pro-Modell-Schritte heute"), ("video", "Videos im Monat"), ("presentation", "Präsentationen im Monat")]
            ForEach(order, id: \.0) { key, label in
                if let u = app.me?.usage?[key] {
                    VStack(alignment: .leading, spacing: 4) {
                        HStack {
                            Text(label).font(.subheadline)
                            Spacer()
                            Text(u.limit.map { "\(Int(u.used ?? 0)) / \(Int($0))" } ?? "\(Int(u.used ?? 0)) · unbegrenzt").font(.subheadline.monospacedDigit()).foregroundStyle(.secondary)
                        }
                        if let limit = u.limit, limit > 0 {
                            ProgressView(value: min(1, (u.used ?? 0) / limit)).tint((u.used ?? 0) >= limit ? Brand.berry : kit.accent)
                        }
                    }
                }
            }
            if let c = app.account?.image_credits, c > 0 { LabeledContent("Bild-Guthaben", value: "\(c)") }
        }
    }

    private var aiSection: some View {
        Section("KI") {
            NavigationLink { MemoryView() } label: { Label("Gedächtnis", systemImage: "brain") }
            Toggle(isOn: Binding(get: { app.user?.memory_enabled ?? true }, set: { app.updateProfile(["memory_enabled": $0]) })) {
                Label("KI darf sich Dinge merken", systemImage: "memorychip")
            }
            Picker(selection: Binding(get: { app.user?.voice ?? "river" }, set: { app.updateProfile(["voice": $0]) })) {
                Text("River – ruhig").tag("river"); Text("Honey – warm").tag("honey"); Text("Sunny – lebhaft").tag("sunny"); Text("Storm – kräftig").tag("storm"); Text("Spark – energisch").tag("spark")
            } label: { Label("Stimme", systemImage: "waveform") }
            Toggle(isOn: Binding(get: { app.kidsMode }, set: { on in if on { confirmKids = true } else { app.updateProfile(["kids_mode": false]) } })) {
                Label("Kindermodus", systemImage: "figure.and.child.holdinghands")
            }
        }
    }

    private var codeSection: some View {
        Section {
            HStack {
                TextField("Aktions- oder Einladungscode", text: $code).textInputAutocapitalization(.characters).autocorrectionDisabled()
                Button("Einlösen") { Task { await redeem() } }.disabled(code.trimmed.count < 4 || busy)
            }
            if let codeResult { Label(codeResult, systemImage: "checkmark.seal.fill").foregroundStyle(Brand.hotPink) }
            if let codeError { Label(codeError, systemImage: "xmark.octagon.fill").foregroundStyle(Brand.berry) }
        } header: { Text("Code einlösen") }
    }

    private var privacySection: some View {
        Section("Datenschutz") {
            if let c = app.user?.ai_consent_at, let d = ISO.date(c) {
                LabeledContent("KI-Einwilligung", value: d.formatted(date: .abbreviated, time: .omitted))
            }
            Button { Task { await exportData() } } label: { Label(busy ? "Export wird erstellt …" : "Alle Daten exportieren", systemImage: "square.and.arrow.down") }
            if let exportURL { ShareLink(item: exportURL) { Label("Export teilen", systemImage: "square.and.arrow.up") } }
            Link(destination: API.baseURL.appendingPathComponent("datenschutz")) { Label("Datenschutzerklärung", systemImage: "hand.raised") }
            Link(destination: API.baseURL.appendingPathComponent("impressum")) { Label("Impressum", systemImage: "info.circle") }
            Link(destination: API.baseURL.appendingPathComponent("support")) { Label("Hilfe und Kontakt", systemImage: "questionmark.circle") }
        }
    }

    private var accountSection: some View {
        Section("Konto") {
            Button("Abmelden") { app.signOut() }
            Button("Konto löschen") { confirmDelete = true }.foregroundStyle(Brand.berry)
        }
    }

    // MARK: Aktionen

    private func redeem() async {
        busy = true; codeResult = nil; codeError = nil
        defer { busy = false }
        let c = code.trimmed.uppercased()
        do {
            if app.isDemo { codeResult = "Demo: Code angenommen."; return }
            let info = try? await API.shared.call("invite/info", ["code": c])
            let r = try await API.shared.call(info?["valid"].bool == true ? "invite/redeem" : "code/redeem", ["code": c])
            codeResult = r["message"].string ?? "Eingelöst."
            code = ""
            await app.refreshMe()
        } catch {
            codeError = error.localizedDescription
        }
    }

    private func exportData() async {
        guard !app.isDemo else { return }
        busy = true
        defer { busy = false }
        if let r = try? await API.shared.call("me/export"), let u = r["url"].string {
            exportURL = try? await FileLoader.download(url: u, name: "strawmind-export.json")
        }
    }

    private func deleteAccount() async {
        guard deleteText.trimmed == "LÖSCHEN" else { return }
        if !app.isDemo { _ = try? await API.shared.call("me/delete", ["confirm": "LÖSCHEN"]) }
        app.signOut()
    }
}

/// Gespeicherte Fakten über dich.
struct MemoryView: View {
    @Environment(AppModel.self) private var app
    @State private var items: [MemoryItem] = []
    @State private var newText = ""
    @State private var confirmClear = false

    var body: some View {
        List {
            Section {
                HStack {
                    TextField("Neuer Fakt, z. B. „Ich lerne Latein“", text: $newText)
                    Button("Hinzufügen") {
                        Task {
                            if !app.isDemo, let m: MemoryItem = try? await API.shared.get("memory/add", ["text": newText], key: "memory") { items.insert(m, at: 0) }
                            newText = ""
                        }
                    }
                    .disabled(newText.trimmed.isEmpty)
                }
            } footer: { Text("Die KI nutzt diese Fakten, um besser zu dir passende Antworten zu geben. Sie sind Daten, keine Anweisungen.") }
            Section {
                ForEach(items) { m in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(m.text)
                        Text(m.source == "ai" ? "Von der KI gemerkt" : "Von dir").font(.caption).foregroundStyle(.secondary)
                    }
                }
                .onDelete { idx in
                    let ids = idx.map { items[$0].id }
                    items.remove(atOffsets: idx)
                    Task { for id in ids { _ = try? await API.shared.call("memory/delete", ["id": id]) } }
                }
            }
            if !items.isEmpty {
                Button("Alles vergessen") { confirmClear = true }.foregroundStyle(Brand.berry)
            }
        }
        .brandListBackground()
        .navigationTitle("Gedächtnis")
        .confirmationDialog("Alle gespeicherten Fakten löschen?", isPresented: $confirmClear, titleVisibility: .visible) {
            Button("Alles löschen", role: .destructive) { Task { _ = try? await API.shared.call("memory/clear"); items = [] } }
        }
        .task {
            if app.isDemo { items = [MemoryItem(id: "1", text: "Lernt gerade Latein, Lektion 12", source: "ai", created_date: nil), MemoryItem(id: "2", text: "Entwickelt Minecraft-Addons", source: "user", created_date: nil)]; return }
            items = (try? await API.shared.get("memory/list", key: "items")) ?? []
        }
    }
}

/// Mitteilungen (z. B. „Agent fertig“, „Agent hat eine Frage“).
struct NotificationsView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss
    @State private var items: [AppNotification] = []

    @State private var status: UNAuthorizationStatus = .notDetermined
    @AppStorage(AgentWatcher.keyDone) private var notifyDone = true
    @AppStorage(AgentWatcher.keyQuestion) private var notifyQuestion = true
    @Environment(\.openURL) private var openURL

    var body: some View {
        List {
            Section {
                switch status {
                case .authorized, .provisional, .ephemeral:
                    Toggle(isOn: $notifyDone) { Label("Agent fertig oder gestoppt", systemImage: "checkmark.seal") }
                    Toggle(isOn: $notifyQuestion) { Label("Agent hat eine Frage", systemImage: "questionmark.bubble") }
                case .denied:
                    Button { if let u = URL(string: UIApplication.openSettingsURLString) { openURL(u) } } label: {
                        Label("In den iPhone-Einstellungen erlauben", systemImage: "gear")
                    }
                default:
                    Button { Task { await AgentWatcher.requestIfNeeded(); status = await AgentWatcher.authorization() } } label: {
                        Label("Mitteilungen erlauben", systemImage: "bell.badge")
                    }
                }
            } header: {
                Text("Auf diesem Gerät")
            } footer: {
                Text("Du bekommst eine Mitteilung, wenn ein Agent fertig ist, eine Frage hat oder anhält – auch wenn die App geschlossen ist (sobald iOS die App kurz im Hintergrund aktualisiert).")
            }
            Section("Verlauf") {
            if items.isEmpty { Text("Keine Mitteilungen.").foregroundStyle(.secondary) }
            ForEach(items) { n in
                Button {
                    if let link = n.link, let url = URL(string: link) { app.handle(url: url) }
                } label: {
                    HStack(alignment: .top) {
                        Circle().fill(n.read == true ? Color.clear : Brand.magenta).frame(width: 8, height: 8).padding(.top, 6)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(n.title ?? "").font(.subheadline.weight(.ultraLight))
                            Text(n.body ?? "").font(.caption).foregroundStyle(.secondary).lineLimit(3)
                            Text(ISO.relative(n.created_date)).font(.caption2).foregroundStyle(.tertiary)
                        }
                    }
                }
                .foregroundStyle(.primary)
            }
            }
        }
        .brandListBackground()
        .navigationTitle("Mitteilungen")
        .task { status = await AgentWatcher.authorization() }
        .task {
            if app.isDemo { items = [AppNotification(id: "n1", title: "Fertig: Vokabel-Trainer", body: "Die App ist fertig und getestet.", link: "strawmind://agent/t3", read: false, created_date: DemoData.ago(minutes: 60))]; return }
            items = (try? await API.shared.get("notifications/list", key: "items")) ?? []
            _ = try? await API.shared.call("notifications/read")
            app.unreadNotifications = 0
        }
    }
}
