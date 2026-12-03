import Foundation

// Datenmodelle der StrawMind-API. Alle Felder sind optional, damit neue oder fehlende Felder
// im Backend nie zu Absturz oder leerem Bildschirm führen.

struct UserProfile: Codable, Hashable, Sendable {
    var id: String
    var email: String?
    var full_name: String?
    var role: String?
    var display_name: String?
    var language: String?
    var design_style: String?
    var theme: String?
    var appearance: String?
    var kids_mode: Bool?
    var voice: String?
    var ai_consent_at: String?
    var avatar_url: String?
    var bio: String?
    var memory_enabled: Bool?

    var name: String {
        let n = (display_name?.isEmpty == false ? display_name : full_name) ?? ""
        return n.isEmpty ? (email?.components(separatedBy: "@").first ?? "Du") : n
    }
    var firstName: String { name.components(separatedBy: " ").first ?? name }
    var isAdmin: Bool { role == "admin" }
    var initials: String {
        let parts = name.split(separator: " ").prefix(2)
        let s = parts.compactMap { $0.first }.map(String.init).joined()
        return s.isEmpty ? "S" : s.uppercased()
    }
}

struct PlanLimits: Codable, Hashable, Sendable {
    var label: String?
    var messages_day: Int?
    var images_day: Int?
    var videos_month: Int?
    var research_day: Int?
    var apps: Int?
    var agent_active: Int?
    var agent_steps_day: Int?
    var agent_max_steps: Int?
    var cloud_mb: Int?
    var file_mb: Int?
    var presentations_month: Int?
    var speech: Bool?
    var music: Bool?
    var pro_model: Bool?
    var surveys: Bool?
    // Einheiten und neue Funktionen
    var units_day: Int?
    var units_week: Int?
    var widgets: Int?
    var video: Bool?
    var ultra_model: Bool?
}

/// Modellstufe von StrawMind (Mini, Go, StrawMind, Pro, Ultra).
struct ModelTier: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var label: String
    var desc: String?
    var cost: Int?
    var allowed: Bool?
    var needs: String?

    var isAllowed: Bool { allowed != false }
    /// „Mini“ statt „StrawMind Mini“; die Standardstufe heißt einfach „StrawMind“.
    var shortLabel: String { label == "StrawMind" ? label : label.replacingOccurrences(of: "StrawMind ", with: "") }
    var symbol: String {
        switch id {
        case "mini": return "hare"
        case "go": return "bolt"
        case "pro": return "star"
        case "ultra": return "crown"
        default: return "sparkles"
        }
    }

    static let fallback: [ModelTier] = [
        ModelTier(id: "mini", label: "StrawMind Mini", desc: "Blitzschnell und sparsam", cost: 2, allowed: true, needs: nil),
        ModelTier(id: "go", label: "StrawMind Go", desc: "Für den Alltag", cost: 3, allowed: true, needs: nil),
        ModelTier(id: "standard", label: "StrawMind", desc: "Klug und ausgewogen", cost: 8, allowed: true, needs: nil),
        ModelTier(id: "pro", label: "StrawMind Pro", desc: "Für schwierige Aufgaben", cost: 20, allowed: true, needs: "plus"),
        ModelTier(id: "ultra", label: "StrawMind Ultra", desc: "Das stärkste Modell", cost: 35, allowed: true, needs: "pro"),
    ]
}

/// Kostentabelle „Was kostet was“.
struct UnitTable: Codable, Hashable, Sendable {
    struct Unit: Codable, Hashable, Sendable { var label: String?; var short: String?; var cent: Double?; var week_factor: Int? }
    struct Row: Codable, Hashable, Sendable, Identifiable {
        var group: String
        var label: String
        var units: Int
        var note: String?
        var id: String { group + label }
    }
    var unit: Unit?
    var day_limit: Int?
    var week_limit: Int?
    var rows: [Row]?
}

struct AccountInfo: Codable, Hashable, Sendable {
    var plan: String?
    var plan_label: String?
    var plan_source: String?
    var plan_expires_at: String?
    var vip: Bool?
    var image_credits: Int?
    var video_credits: Int?
    var is_admin: Bool?
    var unlimited: Bool?
    var limits: PlanLimits?
}

struct UsageItem: Codable, Hashable, Sendable {
    var used: Double?
    var limit: Double?
    var period: String?
}

struct Announcement: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var text: String?
    var level: String?
}

struct MeResponse: Codable, Sendable {
    var user: UserProfile
    var account: AccountInfo?
    var usage: [String: UsageItem]?
    var announcements: [Announcement]?
    var unread_notifications: Int?
    var store: StoreInfo?
    var tiers: [ModelTier]?
    var default_tier: String?
    var units: UnitTable?

    struct StoreInfo: Codable, Sendable {
        var products: [String]?
        var account_token: String?
    }
}

// MARK: Chat

struct Attachment: Codable, Hashable, Identifiable, Sendable {
    var id: String { (file_uri ?? url ?? name) + name }
    var name: String
    var kind: String?
    var file_uri: String?
    var url: String?
}

struct ToolUse: Codable, Hashable, Sendable {
    var name: String?
    var label: String?
    var ok: Bool?
}

struct ChatMessage: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var role: String
    var text: String?
    var cards: [JSONValue]?
    var tools: [ToolUse]?
    var attachments: [Attachment]?
    var created: String?
    var mode: String?
    var tier: String?
    var tier_label: String?
    var units: Int?

    var isUser: Bool { role == "user" }
}

struct Chat: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var title: String?
    var pinned: Bool?
    var project_id: String?
    var last_preview: String?
    var summary: String?
    var tags: [String]?
    var mode: String?
    var updated_date: String?
    var created_date: String?
    var messages: [ChatMessage]?

    var displayTitle: String { (title?.isEmpty == false) ? title! : "Neuer Chat" }
    var updated: Date { ISO.date(updated_date) ?? ISO.date(created_date) ?? .distantPast }
}

struct Project: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var name: String
    var description: String?
    var instructions: String?
    var color: String?
    var symbol: String?
}

struct MemoryItem: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var text: String
    var source: String?
    var created_date: String?
}

// MARK: Agent

struct AgentTodo: Codable, Hashable, Identifiable, Sendable {
    var id: Int
    var text: String
    var status: String

    var isDone: Bool { status == "done" }
    var isActive: Bool { status == "in_progress" }
}

struct AgentDeliverable: Codable, Hashable, Sendable {
    var name: String
    var file_id: String?
    var presentation_id: String?
    var mime: String?
    var size: Int?
    var slides: Int?
}

struct AgentQuestion: Codable, Hashable, Sendable {
    var question: String?
    var options: [String]?
}

struct AgentTask: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var title: String?
    var goal: String?
    var kind: String?
    var status: String?
    var model: String?
    var todos: [AgentTodo]?
    var progress: String?
    var step_count: Int?
    var units_used: Int?
    var max_steps: Int?
    var next_run_at: String?
    var deliverables: [AgentDeliverable]?
    var last_error: String?
    var pending_question: AgentQuestion?
    var started_at: String?
    var finished_at: String?
    var event_seq: Double?
    var result: String?
    var result_paths: [String]?
    var chat_id: String?
    var updated_date: String?
    var created_date: String?

    var state: AgentState { AgentState(rawValue: status ?? "") ?? .queued }
    var displayTitle: String { (title?.isEmpty == false) ? title! : (goal ?? "Aufgabe") }
    var doneTodos: Int { (todos ?? []).filter(\.isDone).count }
    var progressFraction: Double {
        let all = (todos ?? []).count
        if all > 0 { return Double(doneTodos) / Double(all) }
        return state == .done ? 1 : 0
    }
}

enum AgentState: String, CaseIterable, Sendable {
    case queued, running, waiting, sleeping, paused, done, failed, stopped

    var label: String {
        switch self {
        case .queued: return "In der Warteschlange"
        case .running: return "Arbeitet"
        case .waiting: return "Wartet auf dich"
        case .sleeping: return "Macht Pause"
        case .paused: return "Pausiert"
        case .done: return "Fertig"
        case .failed: return "Fehlgeschlagen"
        case .stopped: return "Beendet"
        }
    }
    var symbol: String {
        switch self {
        case .queued: return "hourglass"
        case .running: return "bolt.fill"
        case .waiting: return "questionmark.bubble.fill"
        case .sleeping: return "moon.zzz.fill"
        case .paused: return "pause.circle.fill"
        case .done: return "checkmark.seal.fill"
        case .failed: return "exclamationmark.triangle.fill"
        case .stopped: return "stop.circle.fill"
        }
    }
    var isActive: Bool { [.queued, .running, .waiting, .sleeping, .paused].contains(self) }
    var isWorking: Bool { [.queued, .running].contains(self) }
}

struct AgentEvent: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var seq: Double?
    var kind: String?
    var title: String?
    var detail: String?
    var tool: String?
    var data: JSONValue?
    var created_date: String?
}

struct AgentFile: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var path: String
    var size: Int?
    var mime: String?
    var version: Int?
    var url: String?
    var content: String?
    var updated_date: String?

    var symbol: String { FileKind.symbol(for: path) }
}

// MARK: Inhalte

struct MediaItem: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var kind: String?
    var title: String?
    var prompt: String?
    var url: String?
    var mime: String?
    var meta: JSONValue?
    var created_date: String?
}

struct CloudFile: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var name: String
    var mime: String?
    var size: Int?
    var file_uri: String?
    var folder: String?
    var source: String?
    var created_date: String?
}

struct Note: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var title: String?
    var body: String?
    var tags: [String]?
    var pinned: Bool?
    var color: String?
    var updated_date: String?
}

struct CalEvent: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var title: String
    var date: String
    var time: String?
    var end_time: String?
    var note: String?
    var all_day: Bool?
}

struct QRLink: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var code: String
    var target_url: String
    var label: String?
    var scans: Int?
    var last_scan: String?
}

struct SurveyQuestion: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var text: String
    var type: String
    var options: [String]?
}

struct Survey: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var title: String
    var description: String?
    var questions: [SurveyQuestion]?
    var share_code: String?
    var is_active: Bool?
}

struct LivingDoc: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var title: String
    var content: String?
    var source_urls: [String]?
    var schedule: String?
    var last_updated: String?
    var is_public: Bool?
    var version: Int?
}

struct UserApp: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var slug: String?
    var title: String?
    var description: String?
    var html_url: String?
    var is_published: Bool?
    var version: Int?
    var public_url: String?
}

struct Slide: Codable, Hashable, Sendable {
    var title: String?
    var html: String?
    var notes: String?
}

struct Presentation: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var title: String?
    var topic: String?
    var status: String?
    var task_id: String?
    var slide_count: Int?
    var cover: String?
    var slides: [Slide]?
    var updated_date: String?
}

struct TournamentResult: Codable, Hashable, Sendable {
    var key: String?
    var model: String?
    var response: String?
    var ms: Int?
    var error: Bool?
}

struct Tournament: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var task: String?
    var prompt: String?
    var results: [TournamentResult]?
    var status: String?
    var voted_model: String?
}

struct ModelRating: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var model: String
    var elo: Double?
    var wins: Int?
    var losses: Int?
}

struct SearchHit: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var kind: String
    var title: String?
    var snippet: String?
    var url: String?
    var date: String?
    var status: String?
}

struct AppNotification: Codable, Hashable, Identifiable, Sendable {
    var id: String
    var title: String?
    var body: String?
    var link: String?
    var read: Bool?
    var created_date: String?
}

// MARK: Hilfen

enum ISO {
    nonisolated(unsafe) private static let withFraction: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()
    nonisolated(unsafe) private static let plain: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime]
        return f
    }()

    static func date(_ s: String?) -> Date? {
        guard var s, !s.isEmpty else { return nil }
        if !s.hasSuffix("Z") && !s.contains("+") && s.count >= 19 { s += "Z" }
        return withFraction.date(from: s) ?? plain.date(from: s)
    }

    static func string(_ d: Date = Date()) -> String { withFraction.string(from: d) }

    static func relative(_ s: String?) -> String {
        guard let d = date(s) else { return "" }
        let f = RelativeDateTimeFormatter()
        f.locale = Locale(identifier: "de_DE")
        f.unitsStyle = .short
        return f.localizedString(for: d, relativeTo: Date())
    }
}

enum FileKind {
    static func symbol(for name: String) -> String {
        let ext = (name as NSString).pathExtension.lowercased()
        switch ext {
        case "md", "txt": return "doc.text"
        case "docx", "doc", "pages": return "doc.richtext"
        case "xlsx", "csv", "tsv", "numbers": return "tablecells"
        case "pdf": return "doc.text.image"
        case "html", "htm": return "globe"
        case "json", "js", "ts", "py", "swift", "css", "sh", "sql", "yaml", "yml", "xml": return "chevron.left.forwardslash.chevron.right"
        case "png", "jpg", "jpeg", "webp", "gif", "heic": return "photo"
        case "mp3", "wav", "m4a": return "waveform"
        case "mp4", "mov": return "film"
        case "stl": return "cube"
        case "zip": return "doc.zipper"
        default: return "doc"
        }
    }

    static func size(_ bytes: Int?) -> String {
        guard let bytes else { return "" }
        return ByteCountFormatter.string(fromByteCount: Int64(bytes), countStyle: .file)
    }
}
