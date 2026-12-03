import SwiftUI
import AppIntents

/// Kurzbefehle, Siri, Kontrollzentrum, Live-Aktivität und Schnellaktionen – Übersicht in den Einstellungen.
struct ShortcutsInfoView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit

    private struct Item: Identifiable {
        var id: String { title }
        var symbol: String
        var title: String
        var phrase: String
        var info: String
    }

    private let items: [Item] = [
        Item(symbol: "sparkles", title: "Frag StrawMind", phrase: "„Hey Siri, frag StrawMind“", info: "Frage stellen, Antwort zurück – zum Vorlesen oder Weiterverarbeiten. 8 E."),
        Item(symbol: "hare", title: "Frag StrawMind Mini", phrase: "„Frag StrawMind Mini“", info: "Eigene Aktion: blitzschnell und sparsam. 2 E."),
        Item(symbol: "bolt", title: "Frag StrawMind Go", phrase: "„Frag StrawMind Go“", info: "Eigene Aktion: für den Alltag. 3 E."),
        Item(symbol: "star", title: "Frag StrawMind Pro", phrase: "„Frag StrawMind Pro“", info: "Eigene Aktion: für schwierige Fragen. 20 E, ab Plus."),
        Item(symbol: "crown", title: "Frag StrawMind Ultra", phrase: "„Frag StrawMind Ultra“", info: "Eigene Aktion: das stärkste Modell. 35 E, ab Pro."),
        Item(symbol: "square.grid.2x2", title: "Öffne StrawMind", phrase: "„Öffne WidgetGen in StrawMind“", info: "Öffnet Chat, Agent, Apps, WidgetGen, Einstellungen oder eine Straw-App."),
        Item(symbol: "square.and.pencil", title: "Neuer Chat", phrase: "„Neuer Chat in StrawMind“", info: "Öffnet einen neuen Chat, auf Wunsch mit vorausgefülltem Text."),
        Item(symbol: "wand.and.sparkles", title: "Agent starten", phrase: "„StrawMind Agent starten“", info: "Gibt dem Agenten eine Aufgabe. Er arbeitet im Hintergrund und meldet sich."),
        Item(symbol: "photo", title: "Bild erstellen", phrase: "„Erstelle ein Bild mit StrawMind“", info: "Gibt das Bild als Datei zurück – zum Weiterverarbeiten in Kurzbefehlen. 40 E."),
        Item(symbol: "gauge.with.dots.needle.50percent", title: "Einheiten", phrase: "„StrawMind Einheiten“", info: "Sagt dir, wie viele Einheiten du heute und diese Woche noch hast."),
    ]

    var body: some View {
        List {
            Section {
                ForEach(items) { i in
                    HStack(alignment: .top, spacing: 12) {
                        Image(systemName: i.symbol)
                            .font(.system(size: 14))
                            .foregroundStyle(Brand.ink)
                            .frame(width: 32, height: 32)
                            .background(Brand.lightYellow, in: RoundedRectangle(cornerRadius: 9, style: .continuous))
                        VStack(alignment: .leading, spacing: 3) {
                            Text(i.title).font(.subheadline.weight(.light))
                            Text(i.phrase).font(.caption).foregroundStyle(Brand.berry)
                            Text(i.info).font(.caption).foregroundStyle(Brand.ink3)
                        }
                    }
                    .padding(.vertical, 2)
                }
            } header: {
                Text("Kurzbefehle und Siri")
            } footer: {
                Text("Alles, was über Kurzbefehle läuft, zählt auf deine Einheiten – genau wie in der App.")
            }

            Section {
                ShortcutsLink()
                    .shortcutsLinkStyle(.automaticOutline)
                    .frame(maxWidth: .infinity)
                    .listRowBackground(Color.clear)
            }

            Section("Live-Aktivität") {
                AgentActivityView(title: "Marktanalyse KI-Lern-Apps", stateLabel: "Arbeitet", detail: "Bewertungen auswerten", progress: 0.42, step: 23, units: 115, waiting: false)
                    .background(Color.white, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).stroke(Brand.line, lineWidth: 0.75))
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets(top: 6, leading: 0, bottom: 6, trailing: 0))
                dynamicIsland
                    .listRowBackground(Color.clear)
                Text("Solange ein Agent arbeitet, siehst du den Fortschritt auf dem Sperrbildschirm und in der Dynamic Island.")
                    .font(.caption).foregroundStyle(Brand.ink3)
            }

            Section {
                HStack(spacing: Space.l) {
                    controlPreview(symbol: "bubble.left", title: "Frag StrawMind")
                    controlPreview(symbol: "wand.and.sparkles", title: "Agent")
                    controlPreview(symbol: "square.grid.3x3.square", title: "WidgetGen")
                }
                .frame(maxWidth: .infinity)
                .listRowBackground(Color.clear)
            } header: {
                Text("Kontrollzentrum")
            } footer: {
                Text("Kontrollzentrum öffnen → „+“ → Steuerelement hinzufügen → StrawMind.")
            }

            Section {
                ForEach([("square.and.pencil", "Neuer Chat"), ("photo", "Bild erstellen"), ("wand.and.sparkles", "Agent starten"), ("square.grid.3x3.square", "WidgetGen")], id: \.1) { s, t in
                    Label(t, systemImage: s).font(.subheadline.weight(.light))
                }
            } header: {
                Text("Schnellaktionen")
            } footer: {
                Text("App-Symbol auf dem Home-Bildschirm gedrückt halten.")
            }
        }
        .brandListBackground()
        .navigationTitle("Kurzbefehle und mehr")
        .navigationBarTitleDisplayMode(.inline)
    }

    private var dynamicIsland: some View {
        HStack(spacing: 10) {
            Image(systemName: "wand.and.sparkles").foregroundStyle(Brand.magenta)
            Text("Marktanalyse").font(.caption.weight(.light)).foregroundStyle(.white)
            Spacer(minLength: 20)
            Text("42 %").font(.caption.monospacedDigit()).foregroundStyle(Brand.lemon)
        }
        .padding(.horizontal, 16)
        .frame(width: 250, height: 36)
        .background(Color.black, in: Capsule())
        .frame(maxWidth: .infinity)
    }

    private func controlPreview(symbol: String, title: String) -> some View {
        VStack(spacing: 6) {
            Image(systemName: symbol)
                .font(.system(size: 20, weight: .regular))
                .foregroundStyle(.white)
                .frame(width: 62, height: 62)
                .background(Color.black.opacity(0.75), in: Circle())
            Text(title).font(.caption2).foregroundStyle(Brand.ink2).lineLimit(1)
        }
    }
}
