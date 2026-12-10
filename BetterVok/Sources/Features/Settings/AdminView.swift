import SwiftUI

// ============================================================================
// Admin-Bereich: geschützt mit einem langen Code. Hier trägt Nils die Schlüssel für Maxvok ein
// (ElevenLabs, Claude, ChatGPT), wählt Stimme und Modelle und kann Stufe und Symbole auf diesem Gerät erzwingen.
// Schlüssel bleiben in der Keychain, werden nie angezeigt und nie erfunden.
// ============================================================================

@MainActor struct AdminView: View {
    @EnvironmentObject private var store: AppStore
    @EnvironmentObject private var router: AppRouter
    @ObservedObject private var admin = AdminSettings.shared
    @State private var code = ""
    @State private var error: String? = nil
    @State private var drafts: [AdminKey: String] = [:]

    var body: some View {
        PageScaffold(title: "Admin") {
            if admin.unlocked { panel } else { gate }
        }
    }

    // MARK: Sperre

    private var gate: some View {
        SettingsGroup {
            Text("Dieser Bereich ist geschützt. Gib den Admin-Code ein.")
                .bvFont(14, .bold, relativeTo: .footnote).foregroundStyle(Theme.wolf)
            BVField(placeholder: "Admin-Code", text: $code, keyboard: .asciiCapable, capitalization: .never, secure: true, autocorrect: false, submit: { tryUnlock() })
            ChunkyButton(tone: .blue, wide: true, action: { tryUnlock() }, label: { Text("Öffnen") }).disabled(code.isEmpty)
            if let e = error { NoticeCard(style: .error, text: e) }
        }
    }

    private func tryUnlock() {
        error = admin.unlock(code)
        if error == nil { code = "" }
    }

    // MARK: Inhalt

    @ViewBuilder private var panel: some View {
        SettingsGroup(title: "Schlüssel für Maxvok") {
            Text("Mit einem Schlüssel nutzt Maxvok auf diesem Gerät den Anbieter direkt. Ein gespeicherter Schlüssel wird nicht mehr angezeigt.")
                .bvFont(13, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf).fixedSize(horizontal: false, vertical: true)
            ForEach(AdminKey.allCases) { k in keyRow(k) }
        }
        SettingsGroup(title: "Stimme und Modelle") {
            LabeledField(title: "ElevenLabs-Stimmen-ID") {
                BVField(placeholder: "Stimmen-ID einfügen", text: $admin.voice, capitalization: .never, autocorrect: false)
            }
            LabeledField(title: "Claude-Modell (leer = Standard)") {
                BVField(placeholder: ByokDefaults.defaultModel(for: .anthropic), text: $admin.claudeModel, capitalization: .never, autocorrect: false)
            }
            LabeledField(title: "ChatGPT-Modell (leer = Standard)") {
                BVField(placeholder: ByokDefaults.defaultModel(for: .openai), text: $admin.gptModel, capitalization: .never, autocorrect: false)
            }
            Text("Die Spracheingabe läuft weiter über das Gerät, nicht über einen Schlüssel.")
                .bvFont(12, .bold, relativeTo: .caption).foregroundStyle(Theme.wolf)
        }
        SettingsGroup(title: "Auf diesem Gerät") {
            Text("Stufe erzwingen").bvFont(15, .heavy).foregroundStyle(Theme.ink)
            FlowLayout(spacing: 8, lineSpacing: 8) {
                BVChip(title: "Aus", selected: store.adminPlanRaw == nil) { store.setAdminPlan(nil) }
                BVChip(title: "Gratis", selected: store.adminPlanRaw == Plan.free.rawValue) { store.setAdminPlan(.free) }
                BVChip(title: "Supervok", selected: store.adminPlanRaw == Plan.superVok.rawValue) { store.setAdminPlan(.superVok) }
                BVChip(title: "Maxvok", selected: store.adminPlanRaw == Plan.maxVok.rawValue) { store.setAdminPlan(.maxVok) }
            }
            Toggle(isOn: Binding(get: { store.adminAllIcons }, set: { store.setAdminAllIcons($0) })) {
                Text("Alle App-Symbole freischalten").bvFont(16, .heavy).foregroundStyle(Theme.ink)
            }
            .frame(minHeight: 48)
        }
        SettingsGroup {
            Button { admin.lock(); drafts = [:] } label: {
                Text("Admin-Bereich sperren").bvFont(17, .heavy).foregroundStyle(Theme.redInk).frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
            }
        }
    }

    private func keyRow(_ k: AdminKey) -> some View {
        let has = admin.present[k] == true
        return VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(k.title).bvFont(15, .heavy).foregroundStyle(Theme.ink)
                Spacer(minLength: 0)
                Text(has ? "gespeichert" : "leer").bvFont(13, .heavy, relativeTo: .caption).foregroundStyle(has ? Theme.greenInk : Theme.wolf)
            }
            BVField(placeholder: has ? "Neuen Schlüssel einfügen" : "Schlüssel einfügen",
                    text: Binding(get: { drafts[k] ?? "" }, set: { drafts[k] = $0 }), capitalization: .never, secure: true, autocorrect: false)
            HStack(spacing: 10) {
                ChunkyButton(tone: .blue, small: true, action: {
                    admin.save(k, drafts[k] ?? ""); drafts[k] = ""
                }, label: { Text("Speichern") }).disabled((drafts[k] ?? "").trimmingCharacters(in: .whitespaces).isEmpty)
                if has {
                    Button { admin.save(k, ""); drafts[k] = "" } label: {
                        Text("Entfernen").bvFont(15, .heavy).foregroundStyle(Theme.redInk).frame(minHeight: 44)
                    }
                }
            }
        }
    }
}
