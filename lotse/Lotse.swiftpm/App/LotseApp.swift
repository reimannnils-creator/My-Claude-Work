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
        // Tipp auf eine Mitteilung eines geplanten Ablaufs: neuen Chat öffnen und den Ablauf starten.
        NotificationRouter.shared.onChain = { [weak s, weak sm] chainID, input in
            guard let s, let sm, let chain = s.chains.first(where: { $0.id == chainID }) else { return }
            sm.newChat()
            sm.current.runChain(chain, input: input.isEmpty ? chain.name : input)
        }
        if !DemoMode.isActive {
            UNUserNotificationCenter.current().delegate = NotificationRouter.shared
        }
    }

    /// 1.4: Schriftgröße aus den Einstellungen (Bereich, damit Bedienungshilfen-Größen weiter wirken)
    static func typeSize(_ s: String) -> ClosedRange<DynamicTypeSize> {
        switch s {
        case "klein": return .xSmall ... .medium
        case "gross": return .xLarge ... .accessibility2
        case "sehrgross": return .xxxLarge ... .accessibility5
        default: return .xSmall ... .accessibility5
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
            // 1.4: Farbschema vor dem Zeichnen setzen; bei einer Änderung wird die Oberfläche neu aufgebaut
            let appearance = store.settings.appearance
            let _ = Theme.apply(appearance)
            RootView()
                .id(appearance)
                .environment(store)
                .environment(sessions)
                .environment(downloader)
                .environment(imageModels)
                .environment(agents)
                .environment(router)
                .preferredColorScheme(Theme.palette.isDark ? .dark : .light)
                .tint(Theme.accent)
                .dynamicTypeSize(LotseApp.typeSize(store.settings.textSize))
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
    /// Aktiver Hauptbereich (Chats, Agenten, Bilder, Skripte, Wissen).
    var mode: AppMode = .chat
    /// Öffnet einen Bereich; auf dem iPhone schließt sich danach die Schublade.
    func go(_ m: AppMode) {
        mode = m
        showSidebar = false
    }
}

/// Hauptbereiche der App – feste Ziele in der Seitenleiste statt Blätter über dem Chat.
enum AppMode: String, CaseIterable, Identifiable {
    case chat, agent, images, files, notes, tools, scripts, knowledge
    var id: String { rawValue }
    var label: String {
        switch self {
        case .chat: return "Chats"
        case .agent: return "Agenten"
        case .images: return "Bilder"
        case .files: return "Dateien"
        case .notes: return "Notizen"
        case .tools: return "Werkzeuge"
        case .scripts: return "Skripte"
        case .knowledge: return "Wissen"
        }
    }
    var symbol: String {
        switch self {
        case .chat: return "bubble.left.and.bubble.right"
        case .agent: return "bolt.horizontal.circle"
        case .images: return "photo.on.rectangle"
        case .files: return "doc.on.doc"
        case .notes: return "note.text"
        case .tools: return "wrench.and.screwdriver"
        case .scripts: return "chevron.left.forwardslash.chevron.right"
        case .knowledge: return "books.vertical"
        }
    }
    var subtitle: String {
        switch self {
        case .chat: return "Fragen, schreiben, Anhänge"
        case .agent: return "Arbeitet selbstständig, über viele Runden"
        case .images: return "Bild-Studio und Galerie"
        case .files: return "Alles, was Lotse für dich erstellt hat"
        case .notes: return "Eigene Notizen, mit KI überarbeiten"
        case .tools: return "120 Offline-Werkzeuge"
        case .scripts: return "Python und JavaScript auf dem Gerät"
        case .knowledge: return "Skills, Gedächtnis, Gemerktes, Lernkarten"
        }
    }
}
