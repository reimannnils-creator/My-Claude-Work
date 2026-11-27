// AutoChainViews.swift – Einstellungen der dauerhaften Modellkette: Modelle je Stufe, Nachdenken je Stufe, Dateien.

import SwiftUI

struct AutoChainSettingsView: View {
    @Environment(AppStore.self) private var store
    @State private var picking: Stage?

    enum Stage: String, Identifiable {
        case planner, answerer
        var id: String { rawValue }
    }

    private var plannerRef: ModelRef? {
        if let p = store.settings.autoChain.planner, store.isUsable(p) { return p }
        let answer = answererRef
        return Backends.resolve(hint: .fast, current: answer, store: store) ?? answer
    }

    private var answererRef: ModelRef? {
        if let a = store.settings.autoChain.answerer, store.isUsable(a) { return a }
        return store.effectiveDefaultModel
    }

    var body: some View {
        @Bindable var store = store
        let plannerThink = ThinkingSupport.status(plannerRef, store: store)
        let answerThink = ThinkingSupport.status(answererRef, store: store)
        Form {
            Section {
                Toggle("Erst planen, dann antworten", isOn: $store.settings.autoChain.enabled)
            } footer: {
                Text("Jede Nachricht läuft dann automatisch über zwei Stufen: Stufe 1 liest Nachricht und Anhänge und schreibt eine Arbeitsanweisung samt Material-Dateien, Stufe 2 antwortet damit. Ein- und ausschalten lässt es sich auch im Plus-Menü des Eingabefelds.")
            }

            Section {
                modelRow(current: store.settings.autoChain.planner, effective: plannerRef, automatic: "Schnelles Modell", stage: .planner)
                Toggle("Nachdenken", isOn: Binding(
                    get: { store.settings.autoChain.plannerThinking && plannerThink.available },
                    set: { store.settings.autoChain.plannerThinking = $0 }))
                    .disabled(!plannerThink.available)
                Toggle("Dateien für Stufe 2 anlegen", isOn: $store.settings.autoChain.plannerFiles)
            } header: {
                Text("Stufe 1 · Planen")
            } footer: {
                Text(plannerThink.note + " Stufe 1 legt bei Bedarf bis zu drei Dateien an, etwa einen Plan oder wörtliche Auszüge aus langen Anhängen; sie erscheinen auch im Chat.")
            }

            Section {
                modelRow(current: store.settings.autoChain.answerer, effective: answererRef, automatic: "Modell des Chats", stage: .answerer)
                Toggle("Nachdenken", isOn: Binding(
                    get: { store.settings.autoChain.answererThinking && answerThink.available },
                    set: { store.settings.autoChain.answererThinking = $0 }))
                    .disabled(!answerThink.available)
            } header: {
                Text("Stufe 2 · Antworten")
            } footer: {
                Text(answerThink.note + " Stufe 2 kann wie gewohnt Werkzeuge nutzen (Dateien, Code, Bilder).")
            }
        }
        .paperList()
        .navigationTitle("Erst planen")
        .sheet(item: $picking) { stage in
            ModelPickerSheet(selected: stage == .planner ? store.settings.autoChain.planner : store.settings.autoChain.answerer) { ref in
                if stage == .planner { store.settings.autoChain.planner = ref } else { store.settings.autoChain.answerer = ref }
            }
            .presentationDetents([.medium, .large])
        }
    }

    private func modelRow(current: ModelRef?, effective: ModelRef?, automatic: String, stage: Stage) -> some View {
        Button { picking = stage } label: {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Modell").foregroundStyle(Theme.ink)
                    if current == nil {
                        Text("Automatisch: \(automatic)").font(Typo.caption).foregroundStyle(Theme.inkTertiary)
                    }
                }
                Spacer()
                Text(effective.map { store.displayName($0) } ?? "Keins").foregroundStyle(Theme.inkSecondary).lineLimit(1)
                Image(systemName: "chevron.up.chevron.down").font(.caption).foregroundStyle(Theme.inkTertiary)
            }
        }
        .contextMenu {
            Button("Automatisch") {
                if stage == .planner { store.settings.autoChain.planner = nil } else { store.settings.autoChain.answerer = nil }
            }
        }
    }
}
