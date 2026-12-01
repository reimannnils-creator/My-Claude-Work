import SwiftUI

@main
struct StrawMindApp: App {
    @State private var app = AppModel()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(app)
                .onOpenURL { app.handle(url: $0) }
        }
    }
}

/// Wählt zwischen Einführung, Anmeldung und App. Setzt Design und Farbschema für alles darunter.
struct RootView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.colorScheme) private var systemScheme

    var body: some View {
        content
            .environment(\.kit, app.kit(for: app.preferredScheme ?? systemScheme))
            .tint(app.kit(for: app.preferredScheme ?? systemScheme).accent)
            .fontDesign(app.kit(for: app.preferredScheme ?? systemScheme).bodyDesign)
            .preferredColorScheme(app.preferredScheme)
            .task {
                await app.refreshMe()
                await app.refreshActiveAgents()
            }
            .animation(.smooth, value: app.isSignedIn)
            .animation(.smooth, value: app.onboardingDone)
    }

    @ViewBuilder
    private var content: some View {
        if !app.onboardingDone {
            OnboardingView()
        } else if !app.isSignedIn {
            LoginView()
        } else if app.me != nil && !app.hasConsent {
            ConsentView()
        } else {
            MainTabs()
        }
    }
}

/// Die Haupt-Navigation: Tab-Leiste aus Liquid Glass (auf dem iPad als Seitenleiste).
struct MainTabs: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @Environment(\.scenePhase) private var phase

    var body: some View {
        @Bindable var app = app
        TabView(selection: $app.tab) {
            Tab("Chat", systemImage: "bubble.left.and.text.bubble.right", value: AppTab.chat) {
                ChatRootView()
            }
            Tab("Agent", systemImage: "brain.head.profile", value: AppTab.agent) {
                AgentHomeView()
            }
            .badge(app.activeAgents.filter { $0.state == .waiting }.count)
            Tab("Studio", systemImage: "sparkles.rectangle.stack", value: AppTab.studio) {
                StudioView()
            }
            Tab("Apps", systemImage: "square.grid.2x2", value: AppTab.apps) {
                AppsHomeView()
            }
            Tab("Suche", systemImage: "magnifyingglass", value: AppTab.search, role: .search) {
                SearchView()
            }
        }
        .tabViewStyle(.sidebarAdaptable)
        .tabBarMinimizeBehavior(.onScrollDown)
        .sheet(isPresented: $app.showSettings) {
            SettingsView()
                .environment(\.kit, kit)
        }
        .sheet(isPresented: $app.showPaywall) {
            PaywallView()
                .environment(\.kit, kit)
        }
        .onChange(of: phase) { _, new in
            if new == .active { Task { await app.refreshMe(); await app.refreshActiveAgents() } }
        }
        .task {
            // Laufende Agenten im Blick behalten, solange die App offen ist.
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(20))
                await app.refreshActiveAgents()
            }
        }
    }
}

/// Kleine Leiste „Agent arbeitet …“ (im Chat und im Agent-Tab oben).
struct RunningAgentAccessory: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    var task: AgentTask

    var body: some View {
        Button {
            app.tab = .agent
            app.openAgentId = task.id
        } label: {
            HStack(spacing: 10) {
                Image(systemName: task.state.symbol)
                    .foregroundStyle(kit.accent)
                    .symbolEffect(.pulse, isActive: task.state.isWorking)
                VStack(alignment: .leading, spacing: 1) {
                    Text(task.displayTitle).font(.subheadline.weight(.semibold)).lineLimit(1)
                    Text(task.state == .waiting ? "Hat eine Frage an dich" : (task.todos?.first(where: \.isActive)?.text ?? task.state.label))
                        .font(.caption).foregroundStyle(.secondary).lineLimit(1)
                }
                Spacer(minLength: 8)
                if (task.todos ?? []).count > 0 {
                    Text("\(task.doneTodos)/\(task.todos?.count ?? 0)").font(.caption.monospacedDigit()).foregroundStyle(.secondary)
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
            .strawGlass(in: Capsule(), interactive: true)
        }
        .buttonStyle(.plain)
    }
}
