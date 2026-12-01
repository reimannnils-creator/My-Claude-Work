// RootView.swift – Grundaufbau: iPad mit Seitenleiste, iPhone mit Schublade (Wischen vom Rand).

import SwiftUI

struct RootView: View {
    @Environment(AppStore.self) private var store
    @Environment(SessionManager.self) private var sessions
    @Environment(AppRouter.self) private var router
    @Environment(AgentCenter.self) private var agents
    @Environment(\.horizontalSizeClass) private var hsc
    @State private var columns: NavigationSplitViewVisibility = .all
    @State private var drag: CGFloat = 0
    @State private var lock = AppLock()
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        @Bindable var router = router
        ZStack(alignment: .top) {
            if hsc == .regular {
                NavigationSplitView(columnVisibility: $columns) {
                    SidebarView(onPick: { }, showsNewChat: false)
                        .navigationSplitViewColumnWidth(min: 280, ideal: 310, max: 360)
                } detail: {
                    if router.mode == .chat {
                        ChatScreen(showsSidebarButton: false)
                    } else {
                        NavigationStack { AreaDetail(showsSidebarButton: false) }
                            .id(router.mode)
                    }
                }
                .navigationSplitViewStyle(.balanced)
            } else {
                drawer
            }
            if let t = store.toast {
                ToastView(toast: t)
                    .padding(.top, 8)
                    .transition(.move(edge: .top).combined(with: .opacity))
                    .zIndex(10)
                    .onTapGesture { withAnimation(.smooth) { store.toast = nil } }
            }
        }
        .background { KeyboardShortcutsLayer() }
        .sheet(item: $router.sheet) { sheet in
            SheetHost(sheet: sheet)
        }
        .fullScreenCover(isPresented: Binding(get: { !store.settings.onboardingDone }, set: { _ in })) {
            OnboardingView()
        }
        .onChange(of: lock.locked) { _, locked in
            // Sperre im eigenen Fenster über allen Blättern (vorher blieben offene Blätter sichtbar)
            if locked { LockOverlay.show(lock) } else { LockOverlay.hide() }
        }
        .onChange(of: scenePhase) { _, phase in
            // beim Wechsel in den Hintergrund sperren; das Sperrfenster liegt über allen Blättern
            // (nicht schon bei „inaktiv“ – das passiert auch bei Kontrollzentrum und Berechtigungsabfragen)
            if store.settings.appLock, phase == .background {
                lock.locked = true
            }
            agents.sceneChanged(active: phase == .active, background: phase == .background)
        }
        .task {
            // nur beim Kaltstart sperren – nicht, wenn die Oberfläche nach einem Farbschema-Wechsel neu aufgebaut wird
            if store.settings.appLock && !DemoMode.isActive && !AppLock.didInitialLock {
                AppLock.didInitialLock = true
                lock.locked = true
            }
            // Agenten fortsetzen, die beim letzten Beenden liefen (nur Offline-Modelle, wenn eingestellt)
            if !DemoMode.isActive {
                try? await Task.sleep(nanoseconds: 1_200_000_000)
                agents.sceneChanged(active: true, background: false)
            }
            if DemoMode.isActive {
                try? await Task.sleep(nanoseconds: 300_000_000)
                DemoMode.route(store: store, sessions: sessions, router: router)
            }
        }
    }

    // MARK: iPhone-Schublade

    private var drawerWidth: CGFloat { 316 }

    private var drawer: some View {
        GeometryReader { geo in
            let width = min(drawerWidth, geo.size.width * 0.86)
            let open = router.showSidebar
            let offset = max(0, min(width, (open ? width : 0) + drag))
            ZStack(alignment: .leading) {
                SidebarView(onPick: { withAnimation(Theme.spring) { router.showSidebar = false } })
                    .frame(width: width)
                    .offset(x: offset - width)
                    .opacity(offset > 0 ? 1 : 0)
                NavigationStack {
                    AreaDetail(showsSidebarButton: true)
                }
                .id(router.mode)
                .clipShape(RoundedRectangle(cornerRadius: offset > 0 ? 30 : 0, style: .continuous))
                .shadow(color: .black.opacity(offset > 0 ? 0.12 : 0), radius: 24, x: -4, y: 0)
                .offset(x: offset)
                .overlay {
                    if offset > 0 {
                        Color.black.opacity(0.0001)
                            .offset(x: offset)
                            .onTapGesture { withAnimation(Theme.spring) { router.showSidebar = false } }
                    }
                }
            }
            .gesture(
                DragGesture(minimumDistance: 18)
                    .onChanged { v in
                        let fromEdge = v.startLocation.x < 32
                        if open || fromEdge { drag = v.translation.width }
                    }
                    .onEnded { v in
                        let fromEdge = v.startLocation.x < 32
                        guard open || fromEdge else { drag = 0; return }
                        let predicted = (open ? width : 0) + v.predictedEndTranslation.width
                        withAnimation(Theme.spring) {
                            router.showSidebar = predicted > width * 0.5
                            drag = 0
                        }
                    }
            )
            .background(AppBackground())
        }
    }
}

/// Zeigt den Inhalt eines Sheets an.
struct SheetHost: View {
    var sheet: AppSheet
    @Environment(SessionManager.self) private var sessions
    @Environment(AppStore.self) private var store

    var body: some View {
        switch sheet {
        case .settings: NavigationStack { SettingsView().environment(\.isSheetRoot, true) }.presentationSizing(.page)
        case .models: NavigationStack { LocalModelsView().environment(\.isSheetRoot, true) }.presentationSizing(.page)
        case .providers: NavigationStack { ProvidersView().environment(\.isSheetRoot, true) }.presentationSizing(.page)
        case .skills: NavigationStack { SkillsView().environment(\.isSheetRoot, true) }.presentationSizing(.page)
        case .chains: NavigationStack { ChainsView().environment(\.isSheetRoot, true) }.presentationSizing(.page)
        case .memory: NavigationStack { MemoryView().environment(\.isSheetRoot, true) }.presentationSizing(.page)
        case .images: NavigationStack { GalleryView().environment(\.isSheetRoot, true) }.presentationSizing(.page)
        case .scripts: NavigationStack { ScriptsView().environment(\.isSheetRoot, true) }.presentationSizing(.page)
        case .modelPicker:
            ModelPickerSheet(selected: sessions.current.model) { ref in
                sessions.current.setModel(ref)
            }
            .presentationDetents([.medium, .large])
            .presentationDragIndicator(.visible)
        case .imageStudio(let prompt): NavigationStack { ImageStudioView(initialPrompt: prompt ?? "").environment(\.isSheetRoot, true) }.presentationSizing(.page)
        case .chainInput(let id):
            if let chain = store.chains.first(where: { $0.id == id }) {
                ChainInputSheet(chain: chain)
                    .presentationDetents([.medium])
            }
        case .mascot:
            JellyShowcase()
        case .art:
            IllustrationShowcase()
        case .intro:
            IntroTourView()
        case .exportChat(let id):
            if let c = store.conversation(id) {
                ShareSheet(items: [ChatExport.markdown(c, store: store)])
            }
        }
    }
}
