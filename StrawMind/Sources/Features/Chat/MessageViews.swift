import SwiftUI
import UIKit

/// Eine Nachricht im Verlauf.
struct MessageRow: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    var message: ChatMessage
    var model: ChatModel

    var body: some View {
        if message.isUser { userBubble } else { assistant }
    }

    private var userBubble: some View {
        HStack {
            Spacer(minLength: 48)
            VStack(alignment: .trailing, spacing: 6) {
                if let atts = message.attachments, !atts.isEmpty {
                    HStack(spacing: 6) {
                        ForEach(atts) { a in
                            if a.kind == "image", let url = a.url {
                                RemoteImage(url: url).frame(width: 84, height: 84).clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                            } else {
                                Label(a.name, systemImage: FileKind.symbol(for: a.name)).font(.caption).padding(8).background(Brand.fill, in: Capsule())
                            }
                        }
                    }
                }
                if let text = message.text, !text.isEmpty {
                    Text(text)
                        .foregroundStyle(userForeground)
                        .lineSpacing(2)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 10)
                        .background(userBackground, in: UnevenRoundedRectangle(topLeadingRadius: 20, bottomLeadingRadius: 20, bottomTrailingRadius: 6, topTrailingRadius: 20, style: .continuous))
                        .textSelection(.enabled)
                }
                if let mode = message.mode, mode == "image" || mode == "video" {
                    Label(mode == "image" ? "Bild" : "Video", systemImage: mode == "image" ? "photo" : "film")
                        .font(.caption2)
                        .foregroundStyle(Brand.ink3)
                }
            }
        }
        .contextMenu {
            Button { UIPasteboard.general.string = message.text } label: { Label("Kopieren", systemImage: "doc.on.doc") }
            Button { model.input = message.text ?? "" } label: { Label("Bearbeiten und neu senden", systemImage: "pencil") }
        }
    }

    private var userForeground: Color { Brand.ink }

    private var userBackground: Color { kit.userBubble }

    private var assistant: some View {
        VStack(alignment: .leading, spacing: Space.s) {
            AnswerHeader(label: message.tier_label ?? app.tier(message.tier).label, units: message.units)
            if let tools = message.tools, !tools.isEmpty {
                ToolChips(tools: tools.map { LiveTool(id: UUID().uuidString, label: $0.label ?? "Werkzeug", status: $0.ok == false ? "error" : "done") })
            }
            if let text = message.text, !text.isEmpty {
                MarkdownView(text: text)
            }
            ForEach(Array((message.cards ?? []).enumerated()), id: \.offset) { _, card in
                ResultCard(card: card)
            }
            actions
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var actions: some View {
        HStack(spacing: 2) {
            actionIcon("doc.on.doc", label: "Kopieren") { UIPasteboard.general.string = message.text }
            actionIcon(Speaker.shared.speakingId == message.id ? "stop.circle" : "speaker.wave.2", label: "Vorlesen") { Speaker.shared.speak(message.text ?? "", id: message.id) }
            ShareLink(item: message.text ?? "") {
                Image(systemName: "square.and.arrow.up").frame(width: 30, height: 28)
            }
            if message.id == model.messages.last?.id {
                actionIcon("arrow.clockwise", label: "Neu erzeugen") { model.regenerate(app: app) }
            }
        }
        .font(.system(size: 12.5, weight: .light))
        .foregroundStyle(Brand.ink3)
        .buttonStyle(.borderless)
        .padding(.leading, -6)
    }

    private func actionIcon(_ symbol: String, label: String, run: @escaping () -> Void) -> some View {
        Button(action: run) { Image(systemName: symbol).frame(width: 30, height: 28) }
            .accessibilityLabel(label)
    }
}

/// Kopfzeile einer Antwort: kleines Logo, Modellstufe und verbrauchte Einheiten.
struct AnswerHeader: View {
    var label: String
    var units: Int?
    var live = false

    var body: some View {
        HStack(spacing: 6) {
            BrandLogoMark().frame(width: 22)
                .phaseAnimator(live ? [0.45, 1.0] : [1.0]) { v, p in v.opacity(p) } animation: { _ in .easeInOut(duration: 0.8) }
            Text(label).font(.caption.weight(.light)).foregroundStyle(Brand.ink2)
            if let units, units > 0 {
                Text("· \(units) E").font(.caption2).foregroundStyle(Brand.ink3)
            }
        }
        .accessibilityElement(children: .combine)
    }
}

/// Die Antwort, während sie noch entsteht.
struct LiveAnswer: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    var model: ChatModel

    var body: some View {
        VStack(alignment: .leading, spacing: Space.s) {
            AnswerHeader(label: app.tier(model.tier.isEmpty ? nil : model.tier).label, units: nil, live: true)
            if !model.liveTools.isEmpty { ToolChips(tools: model.liveTools) }
            if model.streamText.isEmpty && model.liveCards.isEmpty {
                HStack(spacing: 10) {
                    ThinkingDots()
                    if let running = model.liveTools.last(where: { $0.status == "running" }) {
                        Text(running.label + " …").font(.subheadline).foregroundStyle(.secondary)
                    }
                }
                .padding(.vertical, 6)
            } else if !model.streamText.isEmpty {
                MarkdownView(text: model.streamText)
            }
            ForEach(Array(model.liveCards.enumerated()), id: \.offset) { _, card in ResultCard(card: card) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .transition(.opacity)
    }
}

/// Kleine Hinweise, welche Werkzeuge liefen („Rechnet“, „Recherchiert im Web“ …).
struct ToolChips: View {
    @Environment(\.kit) private var kit
    var tools: [LiveTool]

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 6) {
                ForEach(tools) { t in
                    HStack(spacing: 5) {
                        if t.status == "running" {
                            ProgressView().controlSize(.mini)
                        } else {
                            Image(systemName: t.status == "error" ? "exclamationmark.circle" : "checkmark")
                                .font(.system(size: 9, weight: .semibold))
                                .foregroundStyle(t.status == "error" ? Brand.berry : Brand.ink)
                                .frame(width: 15, height: 15)
                                .background(t.status == "error" ? Brand.blush.opacity(0.6) : Brand.lightYellow, in: Circle())
                        }
                        Text(t.label)
                    }
                    .font(.caption.weight(.light))
                    .foregroundStyle(Brand.ink2)
                    .padding(.leading, 4).padding(.trailing, 10).padding(.vertical, 4)
                    .overlay(Capsule().stroke(Brand.line, lineWidth: 0.75))
                }
            }
        }
    }
}
