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
                                Label(a.name, systemImage: FileKind.symbol(for: a.name)).font(.caption).padding(8).background(.thinMaterial, in: Capsule())
                            }
                        }
                    }
                }
                if let text = message.text, !text.isEmpty {
                    Text(text)
                        .foregroundStyle(userForeground)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 10)
                        .background(userBackground, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                        .textSelection(.enabled)
                }
            }
        }
        .contextMenu {
            Button { UIPasteboard.general.string = message.text } label: { Label("Kopieren", systemImage: "doc.on.doc") }
            Button { model.input = message.text ?? "" } label: { Label("Bearbeiten und neu senden", systemImage: "pencil") }
        }
    }

    private var userForeground: Color {
        kit.design == .studio ? .primary : kit.onAccent
    }

    private var userBackground: AnyShapeStyle {
        switch kit.design {
        case .studio: return AnyShapeStyle(kit.scheme == .dark ? Color.white.opacity(0.08) : Color.black.opacity(0.05))
        case .glass: return AnyShapeStyle(kit.accent)
        default: return AnyShapeStyle(kit.gradient)
        }
    }

    private var assistant: some View {
        VStack(alignment: .leading, spacing: Space.s) {
            if let tools = message.tools, !tools.isEmpty {
                ToolChips(tools: tools.map { LiveTool(id: UUID().uuidString, label: $0.label ?? "Werkzeug", status: $0.ok == false ? "error" : "done") })
            }
            if let text = message.text, !text.isEmpty {
                MarkdownView(text: text)
                    .padding(kit.aiBubble ? 14 : 0)
                    .background(kit.aiBubble ? kit.cardFill : .clear, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(kit.aiBubble ? kit.cardStroke : .clear))
            }
            ForEach(Array((message.cards ?? []).enumerated()), id: \.offset) { _, card in
                ResultCard(card: card)
            }
            actions
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var actions: some View {
        HStack(spacing: Space.l) {
            Button { UIPasteboard.general.string = message.text } label: { Image(systemName: "doc.on.doc") }
                .accessibilityLabel("Kopieren")
            Button { Speaker.shared.speak(message.text ?? "", id: message.id) } label: {
                Image(systemName: Speaker.shared.speakingId == message.id ? "stop.circle" : "speaker.wave.2")
            }
            .accessibilityLabel("Vorlesen")
            ShareLink(item: message.text ?? "") { Image(systemName: "square.and.arrow.up") }
            if message.id == model.messages.last?.id {
                Button { model.regenerate(app: app) } label: { Image(systemName: "arrow.clockwise") }
                    .accessibilityLabel("Neu erzeugen")
            }
        }
        .font(.footnote)
        .foregroundStyle(.secondary)
        .buttonStyle(.borderless)
        .padding(.leading, kit.aiBubble ? 6 : 0)
    }
}

/// Die Antwort, während sie noch entsteht.
struct LiveAnswer: View {
    @Environment(\.kit) private var kit
    var model: ChatModel

    var body: some View {
        VStack(alignment: .leading, spacing: Space.s) {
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
                    .padding(kit.aiBubble ? 14 : 0)
                    .background(kit.aiBubble ? kit.cardFill : .clear, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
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
                            Image(systemName: t.status == "error" ? "exclamationmark.circle.fill" : "checkmark.circle.fill")
                                .foregroundStyle(t.status == "error" ? .orange : .green)
                        }
                        Text(t.label)
                    }
                    .font(.caption.weight(.medium))
                    .padding(.horizontal, 10).padding(.vertical, 5)
                    .background(Color.primary.opacity(0.06), in: Capsule())
                }
            }
        }
    }
}
