// ModelPickerSheet.swift – Modellauswahl: Zuletzt, auf diesem Gerät, Cloud je Anbieter.
// Ruhige Zeilen (Name + eine Zeile Herkunft), höchstens zwei Symbole, Häkchen in Navy.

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

    /// Die letzten drei tatsächlich genutzten Modelle (aus den Chats).
    private var recent: [ModelRef] {
        var out: [ModelRef] = []
        for c in store.conversations {
            guard let m = c.model, !out.contains(m), store.isUsable(m) else { continue }
            out.append(m)
            if out.count == 3 { break }
        }
        return out
    }

    private var connectedProviders: [ProviderConfig] {
        store.providers.filter { $0.enabled && (!$0.kind.needsKey || store.apiKey(for: $0) != nil) }
    }

    var body: some View {
        NavigationStack {
            List {
                if query.isEmpty && recent.count > 1 {
                    Section("Zuletzt") {
                        ForEach(recent, id: \.self) { ref in
                            row(ref, title: store.displayName(ref), subtitle: store.providerName(ref))
                        }
                    }
                }

                Section {
                    if matches("Apple Intelligence") {
                        row(.apple, title: "Apple Intelligence",
                            subtitle: AppleIntelligence.isAvailable ? "Privat · schnell · ohne Internet" : AppleIntelligence.statusText,
                            enabled: AppleIntelligence.isAvailable)
                    }
                    ForEach(store.localModels.filter { matches($0.displayName) }) { e in
                        row(ModelRef(providerID: ModelRef.localProvider, modelID: e.id), title: e.displayName,
                            subtitle: "Lokal · \(Fmt.bytes(e.sizeBytes))\(e.supportsThinking ? " · denkt mit" : "")")
                    }
                    if store.localModels.isEmpty && query.isEmpty {
                        Button {
                            dismiss()
                            Task { try? await Task.sleep(nanoseconds: 350_000_000); router.sheet = .models }
                        } label: {
                            Label("Lokales Modell laden", systemImage: "arrow.down.circle")
                                .foregroundStyle(Theme.accent)
                        }
                    }
                } header: {
                    Text("Auf diesem Gerät")
                }

                ForEach(connectedProviders) { p in
                    let models = p.models.filter { matches($0) || matches(ModelCatalog.prettyName($0)) }
                    let favs = p.favoriteModels.filter { matches($0) || matches(ModelCatalog.prettyName($0)) }
                    if !(models.isEmpty && favs.isEmpty && !query.isEmpty) {
                        Section {
                            let showAll = expanded.contains(p.id) || !query.isEmpty
                            let list = showAll ? (favs + models.filter { !favs.contains($0) }) : (favs.isEmpty ? Array(models.prefix(5)) : favs)
                            if models.isEmpty && favs.isEmpty {
                                Text("Noch keine Modelle geladen – öffne den Anbieter, um die Liste abzurufen.")
                                    .font(Typo.footnote)
                                    .foregroundStyle(Theme.inkTertiary)
                            }
                            ForEach(list, id: \.self) { m in
                                row(ModelRef(providerID: p.id, modelID: m), title: ModelCatalog.prettyName(m), subtitle: m,
                                    favorite: p.favoriteModels.contains(m), provider: p)
                            }
                            if !showAll && models.count > list.count {
                                Button {
                                    withAnimation(Theme.spring) { _ = expanded.insert(p.id) }
                                } label: {
                                    Text("Weitere Modelle (\(models.count - list.count))")
                                        .font(Typo.subhead.weight(.medium))
                                        .foregroundStyle(Theme.accent)
                                }
                            }
                        } header: {
                            Text(p.name)
                        }
                    }
                }

                Section {
                    Button {
                        dismiss()
                        Task { try? await Task.sleep(nanoseconds: 350_000_000); router.sheet = .providers }
                    } label: {
                        Label(connectedProviders.isEmpty ? "Anbieter verbinden" : "Anbieter & Schlüssel verwalten", systemImage: "key")
                            .foregroundStyle(Theme.accent)
                    }
                } footer: {
                    Text("Wische nach links, um ein Modell als Favorit oben anzuzeigen. Langes Drücken setzt es als Standard.")
                }
            }
            .scrollContentBackground(.hidden)
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: "Modell suchen")
            .navigationTitle("Modell")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button(role: .close) { dismiss() }
                        .accessibilityLabel("Schließen")
                }
            }
        }
    }

    private func row(_ ref: ModelRef, title: String, subtitle: String, enabled: Bool = true, favorite: Bool = false, provider: ProviderConfig? = nil) -> some View {
        let isSelected = ref == selected
        let sees = Backends.supportsVision(ref, store: store)
        let isPrivate = ref.isApple || ref.isLocal
        return Button {
            guard enabled else { return }
            onPick(ref)
            Haptics.select(store)
            dismiss()
        } label: {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 6) {
                        Text(title)
                            .font(Typo.body.weight(isSelected ? .semibold : .regular))
                            .foregroundStyle(enabled ? Theme.ink : Theme.inkQuaternary)
                        if favorite {
                            Image(systemName: "star.fill")
                                .font(.system(size: 9, weight: .semibold))
                                .foregroundStyle(Theme.inkTertiary)
                                .accessibilityLabel("Favorit")
                        }
                    }
                    Text(subtitle)
                        .font(Typo.footnote)
                        .foregroundStyle(Theme.inkTertiary)
                        .lineLimit(1)
                }
                Spacer(minLength: 8)
                HStack(spacing: 8) {
                    if sees {
                        Image(systemName: "eye").accessibilityLabel("Versteht Bilder")
                    }
                    if isPrivate {
                        Image(systemName: "lock").accessibilityLabel("Privat")
                    }
                }
                .font(.system(size: 12, weight: .medium))
                .foregroundStyle(Theme.inkTertiary)
                Image(systemName: "checkmark")
                    .font(.body.weight(.semibold))
                    .foregroundStyle(Theme.accent)
                    .opacity(isSelected ? 1 : 0)
                    .accessibilityHidden(!isSelected)
            }
            .padding(.vertical, 2)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
        .swipeActions(edge: .trailing) {
            if let provider {
                Button {
                    var p = provider
                    if let i = p.favoriteModels.firstIndex(of: ref.modelID) { p.favoriteModels.remove(at: i) } else { p.favoriteModels.insert(ref.modelID, at: 0) }
                    store.upsertProvider(p)
                } label: {
                    Label(favorite ? "Entfernen" : "Favorit", systemImage: favorite ? "star.slash" : "star")
                }
                .tint(Theme.accent)
            }
        }
        .contextMenu {
            Button { store.settings.defaultModel = ref; store.show("Standardmodell gesetzt") } label: { Label("Als Standard", systemImage: "star") }
            Button { store.settings.fastModel = ref; store.show("Als schnelles Modell gesetzt") } label: { Label("Als schnelles Modell (Titel, Vorschläge)", systemImage: "hare") }
            Button { store.settings.smartModel = ref; store.show("Als starkes Modell gesetzt") } label: { Label("Als starkes Modell (Ketten)", systemImage: "graduationcap") }
        }
    }
}
