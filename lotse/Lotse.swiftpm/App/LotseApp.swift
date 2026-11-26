// LotseApp.swift – Einstiegspunkt der App.

import SwiftUI
import UIKit
import UserNotifications

@main
struct LotseApp: App {
    @State private var store: AppStore
    @State private var sessions: SessionManager
    @State private var downloader: ModelDownloader
    @State private var imageModels: LocalImageManager
    @State private var agents: AgentCenter
    @State private var router = AppRouter()

    init() {
        let s = AppStore()
        let d = ModelDownloader()
        d.store = s
        let im = LocalImageManager()
        im.store = s
        let sm = SessionManager(store: s)
        _store = State(initialValue: s)
        _sessions = State(initialValue: sm)
        _downloader = State(initialValue: d)
        _imageModels = State(initialValue: im)
        _agents = State(initialValue: AgentCenter(store: s))
        Self.styleNavigationTitles()
        // Tipp auf eine Mitteilung einer geplanten Kette: neuen Chat öffnen und die Kette starten.
        NotificationRouter.shared.onChain = { [weak s, weak sm] chainID, input in
            guard let s, let sm, let chain = s.chains.first(where: { $0.id == chainID }) else { return }
            sm.newChat()
            sm.current.runChain(chain, input: input.isEmpty ? chain.name : input)
        }
        if !DemoMode.isActive {
            UNUserNotificationCenter.current().delegate = NotificationRouter.shared
        }
    }

    /// Große Titel in derselben Serifenschrift wie Begrüßung und Einführung, Farbe Tinte statt Schwarz.
    private static func styleNavigationTitles() {
        let ink = UIColor(Theme.ink)
        let bar = UINavigationBar.appearance()
        let base = UIFontDescriptor.preferredFontDescriptor(withTextStyle: .largeTitle)
        if let serif = base.withDesign(.serif) {
            let medium = serif.addingAttributes([.traits: [UIFontDescriptor.TraitKey.weight: UIFont.Weight.medium]])
            bar.largeTitleTextAttributes = [.font: UIFont(descriptor: medium, size: 0), .foregroundColor: ink]
        } else {
            bar.largeTitleTextAttributes = [.foregroundColor: ink]
        }
        bar.titleTextAttributes = [.foregroundColor: ink]
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .environment(sessions)
                .environment(downloader)
                .environment(imageModels)
                .environment(agents)
                .environment(router)
                .preferredColorScheme(.light)
                .tint(Theme.accent)
        }
    }
}

/// Alle modalen Ziele der App.
enum AppSheet: Identifiable, Equatable {
    case settings
    case models
    case providers
    case skills
    case chains
    case memory
    case images
    case modelPicker
    case imageStudio(String?)
    case chainInput(String)
    case exportChat(String)
    case scripts
    case mascot
    case art
    case intro

    var id: String {
        switch self {
        case .scripts: return "scripts"
        case .mascot: return "mascot"
        case .art: return "art"
        case .intro: return "intro"
        case .settings: return "settings"
        case .models: return "models"
        case .providers: return "providers"
        case .skills: return "skills"
        case .chains: return "chains"
        case .memory: return "memory"
        case .images: return "images"
        case .modelPicker: return "modelPicker"
        case .imageStudio(let p): return "imageStudio\(p ?? "")"
        case .chainInput(let id): return "chainInput\(id)"
        case .exportChat(let id): return "export\(id)"
        }
    }
}

/// Navigation zwischen den Bereichen (vom Sidebar oder aus dem Chat).
@MainActor
@Observable
final class AppRouter {
    var sheet: AppSheet?
    var showSidebar = false
    /// Chat oder Agent-Modus (eigener Bereich mit eigener Liste).
    var mode: AppMode = .chat
}

enum AppMode: String, CaseIterable, Identifiable {
    case chat, agent
    var id: String { rawValue }
    var label: String { self == .chat ? "Chat" : "Agent" }
    var symbol: String { self == .chat ? "bubble.left.and.bubble.right" : "bolt.horizontal.circle" }
}

