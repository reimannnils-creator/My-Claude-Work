// ModelPickerSheet.swift – Modellauswahl: Apple (auf dem Gerät), lokale Modelle, Cloud-Anbieter.

import SwiftUI

struct ModelPickerSheet: View {
    var selected: ModelRef?
    var onPick: (ModelRef) -> Void
    @Environment(AppStore.self) private var store
    @Environment(AppRouter.self) private var router
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""
    @State private var expanded: Set<String> = []

    private func matches(_ s: String) -> Bool {
        query.isEmpty || s.lowercased().contains(query.lowercased())
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    row(.apple, title: "Apple Intelligence", subtitle: AppleIntelligence.isAvailable ? "Auf dem Gerät · privat · schnell" : AppleIntelligence.statusText,
                        symbol: "apple.intelligence", enabled: AppleIntelligence.isAvailable)
                } header: { Text("Auf dem Gerät") }

                Section {
                    if store.localModels.isEmpty {
                        Button {
                            dismiss()
                            Task { try? await Task.sleep(nanoseconds: 350_000_000); router.sheet = .models }
                        } label: {
                            Label("Lokales Modell laden …", systemImage: "arrow.down.circle")
                        }
                    }
                    ForEach(store.localModels.filter { matches($0.displayName) }) { e in
                        row(ModelRef(providerID: ModelRef.localProvider, modelID: e.id), title: e.displayName,
                            subtitle: "\(e.quantization) · \(Fmt.bytes(e.sizeBytes))\(e.supportsThinking ? " · Denken" : "")",
                            symbol: "cpu", enabled: true)
                    }
                } header: { Text("Lokal") }

                ForEach(store.providers.filter(\.enabled)) { p in
                    Section {
                        let models = p.models.filter { matches($0) }
                        let favs = p.favoriteModels.filter { matches($0) }
                        let showAll = expanded.contains(p.id) || !query.isEmpty
                        let list = showAll ? (favs + models.filter { !favs.contains($0) }) : (favs.isEmpty ? Array(models.prefix(6)) : favs)
                        if models.isEmpty && favs.isEmpty {
                            Text(store.apiKey(for: p) == nil && p.kind.needsKey ? "Kein Schlüssel hinterlegt" : "Noch keine Modelle geladen")
                                .font(Typo.callout)
                                .foregroundStyle(Theme.inkTertiary)
                        }
                        ForEach(list, id: \.self) { m in
                            row(ModelRef(providerID: p.id, modelID: m), title: ModelCatalog.prettyName(m), subtitle: m, symbol: p.kind.symbol,
                                enabled: !p.kind.needsKey || store.apiKey(for: p) != nil, favorite: p.favoriteModels.contains(m), provider: p)
                        }
                        if !showAll && models.count > list.count {
                            Button("Alle \(models.count) Modelle anzeigen") { withAnimation { _ = expanded.insert(p.id) } }
                                .font(Typo.callout)
                        }
                    } header: {
                        HStack {
                            Text(p.name)
                            Spacer()
                            Image(systemName: p.kind.symbol)
                        }
                    }
                }

                Section {
                    Button {
                        dismiss()
                        Task { try? await Task.sleep(nanoseconds: 350_000_000); router.sheet = .providers }
                    } label: {
                        Label("Anbieter & API-Schlüssel verwalten", systemImage: "key")
                    }
                }
            }
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Modell suchen")
            .navigationTitle("Modell wählen")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } }
            }
        }
    }

    private func row(_ ref: ModelRef, title: String, subtitle: String, symbol: String, enabled: Bool, favorite: Bool = false, provider: ProviderConfig? = nil) -> some View {
        Button {
            guard enabled else { return }
            onPick(ref)
            Haptics.select(store)
            dismiss()
        } label: {
            HStack(spacing: 12) {
                IconTile(symbol: symbol, tint: ref.isApple ? Color(hex: 0x3B3F8C) : (ref.isLocal ? Color(hex: 0x2E5E4E) : Theme.accent), size: 32)
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(Typo.bodyMedium).foregroundStyle(enabled ? Theme.ink : Theme.inkTertiary)
                    Text(subtitle).font(Typo.caption).foregroundStyle(Theme.inkTertiary).lineLimit(2)
                }
                Spacer()
                if ref == selected {
                    Image(systemName: "checkmark").font(.body.weight(.semibold)).foregroundStyle(Theme.accent)
                }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .swipeActions(edge: .trailing) {
            if let provider {
                Button {
                    var p = provider
                    if let i = p.favoriteModels.firstIndex(of: ref.modelID) { p.favoriteModels.remove(at: i) } else { p.favoriteModels.insert(ref.modelID, at: 0) }
                    store.upsertProvider(p)
                } label: {
                    Label(favorite ? "Entfernen" : "Favorit", systemImage: favorite ? "star.slash" : "star")
                }
                .tint(Theme.accentMid)
            }
        }
        .contextMenu {
            Button { store.settings.defaultModel = ref; store.show("Standardmodell gesetzt") } label: { Label("Als Standard", systemImage: "star.circle") }
            Button { store.settings.fastModel = ref; store.show("Als schnelles Modell gesetzt") } label: { Label("Als schnelles Modell (Titel, Vorschläge)", systemImage: "hare") }
            Button { store.settings.smartModel = ref; store.show("Als starkes Modell gesetzt") } label: { Label("Als starkes Modell (Ketten)", systemImage: "graduationcap") }
        }
    }
}
