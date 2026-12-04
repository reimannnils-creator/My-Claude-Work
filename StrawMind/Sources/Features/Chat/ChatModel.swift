import SwiftUI
import Observation

/// Chat-Modi (Pillen im Eingabefeld).
struct ChatMode: Identifiable, Hashable {
    var id: String
    var title: String
    var symbol: String
    var planFlag: String? = nil
    var kidsOK = true

    static let all: [ChatMode] = [
        ChatMode(id: "auto", title: "Chat", symbol: "bubble.left"),
        ChatMode(id: "agent", title: "Agent", symbol: "wand.and.sparkles", kidsOK: false),
        ChatMode(id: "image", title: "Bild", symbol: "photo.badge.plus"),
        ChatMode(id: "research", title: "Recherche", symbol: "globe.europe.africa", kidsOK: false),
        ChatMode(id: "math", title: "Mathe", symbol: "function"),
        ChatMode(id: "code", title: "Code", symbol: "chevron.left.forwardslash.chevron.right"),
        ChatMode(id: "app", title: "App", symbol: "app.badge", kidsOK: false),
        ChatMode(id: "speech", title: "Vorlesen", symbol: "waveform", planFlag: "speech"),
        ChatMode(id: "video", title: "Video", symbol: "film", planFlag: "video", kidsOK: false),
        ChatMode(id: "music", title: "Musik", symbol: "music.note", planFlag: "music", kidsOK: false),
        ChatMode(id: "podcast", title: "Podcast", symbol: "mic", planFlag: "speech", kidsOK: false),
        ChatMode(id: "stl", title: "3D-Druck", symbol: "cube", kidsOK: false),
        ChatMode(id: "plant", title: "Pflanze", symbol: "leaf"),
        ChatMode(id: "pro", title: "Pro", symbol: "crown", planFlag: "pro_model"),
    ]

    static func find(_ id: String?) -> ChatMode { all.first { $0.id == id } ?? all[0] }

    /// Die drei Modi über der Eingabeleiste: Chat zuerst, dann Bild und Video.
    static let bar: [ChatMode] = ["auto", "image", "video"].map { find($0) }
}

/// Ein Werkzeug, das gerade läuft oder lief (Chips unter der Antwort).
struct LiveTool: Identifiable, Hashable {
    var id: String
    var label: String
    var status: String
}

/// Zustand eines Chats: Nachrichten, Senden mit Streaming, Anhänge.
@MainActor
@Observable
final class ChatModel {
    var chatId: String?
    var title = "Neuer Chat"
    var projectId: String?
    var messages: [ChatMessage] = []
    var loading = false

    // Eingabe
    var input = ""
    var mode = "auto"
    /// Modellstufe: mini, go, standard, pro, ultra (leer = Standard des Plans; zuletzt gewählte bleibt erhalten).
    var tier: String = UserDefaults.standard.string(forKey: "chat.tier") ?? "" {
        didSet { UserDefaults.standard.set(tier, forKey: "chat.tier") }
    }
    var style = ""
    var attachments: [Attachment] = []
    var uploading = 0

    // Laufende Antwort
    var sending = false
    var streamText = ""
    var liveTools: [LiveTool] = []
    var liveCards: [JSONValue] = []
    var error: String?
    var limitHit = false

    private var sendTask: Task<Void, Never>?
    let isDemo: Bool

    init(chatId: String? = nil, demo: Bool = false) {
        self.chatId = chatId
        self.isDemo = demo
        if demo && chatId == "c2" {
            messages = DemoData.conversation
            title = "Zinseszins richtig rechnen"
        }
        if demo && chatId == "ad" {
            messages = DemoData.adConversation
            title = "Warum ist der Himmel blau?"
        }
        if demo && chatId == "c3" {
            messages = DemoData.conversation3
            title = "Sommerferien-Widget"
        }
        if demo && chatId == "cm" {
            messages = DemoData.musicConversation
            title = "Song für den Sommer"
        }
        if demo && chatId == "c1" {
            messages = DemoData.conversation2
            title = "Photosynthese einfach erklärt"
        }
    }

    func load() async {
        guard let chatId, !isDemo else { return }
        loading = true
        defer { loading = false }
        do {
            let chat: Chat = try await API.shared.get("chats/get", ["id": chatId], key: "chat")
            messages = chat.messages ?? []
            title = chat.displayTitle
            projectId = chat.project_id
        } catch {
            self.error = error.localizedDescription
        }
    }

    var canSend: Bool { !sending && uploading == 0 && (!input.trimmed.isEmpty || !attachments.isEmpty) }

    func send(text override: String? = nil, app: AppModel) {
        let text = (override ?? input).trimmed
        guard !sending, !text.isEmpty || !attachments.isEmpty else { return }
        if handleSlash(text, app: app) { input = ""; return }

        let userMsg = ChatMessage(id: "local-\(UUID().uuidString)", role: "user", text: text, cards: nil, tools: nil, attachments: attachments.isEmpty ? nil : attachments, created: ISO.string(), mode: mode)
        messages.append(userMsg)
        input = ""
        let sendAttachments = attachments
        attachments = []
        error = nil
        limitHit = false
        streamText = ""
        liveTools = []
        liveCards = []
        sending = true

        if isDemo {
            Task {
                try? await Task.sleep(for: .seconds(0.8))
                messages.append(ChatMessage(id: UUID().uuidString, role: "assistant", text: "Das ist die Demo-Ansicht. Melde dich an, um echte Antworten zu bekommen.", cards: nil, tools: nil, attachments: nil, created: ISO.string(), mode: mode, tier: app.tier(tier.isEmpty ? nil : tier).id, tier_label: app.tier(tier.isEmpty ? nil : tier).label, units: app.tier(tier.isEmpty ? nil : tier).cost))
                sending = false
            }
            return
        }

        var body: [String: Any] = [
            "text": text, "mode": mode, "device": UIDevice.current.userInterfaceIdiom == .pad ? "tablet" : "phone",
            "timezone": TimeZone.current.identifier,
            "attachments": sendAttachments.map { ["name": $0.name, "kind": $0.kind ?? "file", "file_uri": $0.file_uri ?? "", "url": $0.url ?? ""] },
        ]
        if let chatId { body["chat_id"] = chatId }
        if let projectId { body["project_id"] = projectId }
        if !tier.isEmpty { body["tier"] = tier }
        if !style.isEmpty { body["style"] = style }
        if let v = app.user?.voice { body["voice"] = v }

        sendTask = Task {
            var finalMessage: ChatMessage?
            do {
                for try await ev in API.shared.stream("chat/send", body) {
                    switch ev.event {
                    case "start":
                        if let id = ev.data["chat_id"].string { chatId = id }
                        if let uid = ev.data["user_message_id"].string, let idx = messages.lastIndex(where: { $0.id == userMsg.id }) {
                            messages[idx].id = uid
                        }
                    case "delta":
                        streamText += ev.data["text"].string ?? ""
                    case "tool":
                        let t = LiveTool(id: ev.data["id"].string ?? UUID().uuidString, label: ev.data["label"].string ?? "Werkzeug", status: ev.data["status"].string ?? "running")
                        if let i = liveTools.firstIndex(where: { $0.id == t.id }) { liveTools[i] = t } else { liveTools.append(t) }
                    case "card":
                        liveCards.append(ev.data["card"])
                    case "error":
                        error = ev.data["error"].string
                        limitHit = ev.data["code"].string == "limit"
                    case "done":
                        finalMessage = ev.data["message"].decode(ChatMessage.self)
                        if let t = ev.data["chat"]["title"].string { title = t }
                    default:
                        break
                    }
                }
            } catch let e as APIError {
                error = e.message
                limitHit = e.isLimit
            } catch is CancellationError {
            } catch {
                if !Task.isCancelled { self.error = "Verbindung unterbrochen. Bitte versuche es erneut." }
            }
            if let finalMessage {
                messages.append(finalMessage)
            } else if !streamText.isEmpty || !liveCards.isEmpty {
                messages.append(ChatMessage(id: UUID().uuidString, role: "assistant", text: streamText, cards: liveCards, tools: liveTools.map { ToolUse(name: nil, label: $0.label, ok: $0.status == "done") }, attachments: nil, created: ISO.string(), mode: mode))
            }
            streamText = ""
            liveTools = []
            liveCards = []
            sending = false
            if mode == "agent" { await app.refreshActiveAgents() }
            await app.refreshMe()
        }
    }

    func stop() {
        sendTask?.cancel()
        sendTask = nil
    }

    func regenerate(app: AppModel) {
        guard let lastUser = messages.last(where: \.isUser)?.text else { return }
        send(text: lastUser, app: app)
    }

    /// Slash-Befehle: /neu, /kurz, /lang, /einfach, /merken <Text>, /agent <Aufgabe>
    private func handleSlash(_ text: String, app: AppModel) -> Bool {
        guard text.hasPrefix("/") else { return false }
        let parts = text.split(separator: " ", maxSplits: 1).map(String.init)
        let cmd = parts[0].lowercased()
        let rest = parts.count > 1 ? parts[1] : ""
        switch cmd {
        case "/neu":
            reset()
            return true
        case "/kurz": style = "short"; return true
        case "/lang": style = "long"; return true
        case "/einfach": style = "simple"; return true
        case "/normal": style = ""; return true
        case "/merken":
            guard !rest.isEmpty else { return true }
            Task { _ = try? await API.shared.call("memory/add", ["text": rest]) }
            messages.append(ChatMessage(id: UUID().uuidString, role: "assistant", text: "Gemerkt: \(rest)", cards: nil, tools: nil, attachments: nil, created: ISO.string(), mode: "auto"))
            return true
        case "/agent":
            mode = "agent"
            input = rest
            return false
        default:
            return false
        }
    }

    func reset() {
        stop()
        chatId = nil
        title = "Neuer Chat"
        messages = []
        attachments = []
        error = nil
        mode = "auto"
    }

    // MARK: Anhänge

    func attach(data: Data, name: String, mime: String) async {
        if isDemo { attachments.append(Attachment(name: name, kind: mime.hasPrefix("image/") ? "image" : "file", file_uri: nil, url: nil)); return }
        uploading += 1
        defer { uploading -= 1 }
        do {
            let r = try await API.shared.upload(data, name: name, mime: mime)
            attachments.append(Attachment(name: name, kind: r["kind"].string ?? (mime.hasPrefix("image/") ? "image" : "file"), file_uri: r["file_uri"].string, url: r["url"].string))
        } catch {
            self.error = error.localizedDescription
        }
    }
}
