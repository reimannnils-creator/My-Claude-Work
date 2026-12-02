import SwiftUI

@main
struct StrawMindApp: App {
    @State private var app = AppModel()

    init() {
        // Nur Ultralight-Schrift – auch in den UIKit-Teilen (Navigationstitel, Segmente, Tab-Leiste).
        let nav = UINavigationBar.appearance()
        nav.largeTitleTextAttributes = [.font: UIFont.systemFont(ofSize: 34, weight: .ultraLight)]
        nav.titleTextAttributes = [.font: UIFont.systemFont(ofSize: 17, weight: .ultraLight)]
        let seg = UISegmentedControl.appearance()
        seg.setTitleTextAttributes([.font: UIFont.systemFont(ofSize: 13, weight: .ultraLight)], for: .normal)
        seg.setTitleTextAttributes([.font: UIFont.systemFont(ofSize: 13, weight: .ultraLight)], for: .selected)
        UITabBarItem.appearance().setTitleTextAttributes([.font: UIFont.systemFont(ofSize: 10, weight: .ultraLight)], for: .normal)
        UITabBarItem.appearance().setTitleTextAttributes([.font: UIFont.systemFont(ofSize: 10, weight: .ultraLight)], for: .selected)
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(app)
                .onOpenURL { app.handle(url: $0) }
        }
    }
}

/// Wählt zwischen Start-Animation, Einführung, Anmeldung und App.
struct RootView: View {
    @Environment(AppModel.self) private var app
    @State private var splashDone = false

    var body: some View {
        ZStack {
            content
            if showSplash {
                SplashView(hold: app.demo == "launch") {
                    withAnimation(.smooth(duration: 0.45)) { splashDone = true }
                }
                .transition(.opacity)
                .zIndex(10)
            }
        }
        .environment(\.kit, .brand)
        .fontWeight(.ultraLight)
        .tint(Brand.magenta)
        .preferredColorScheme(.light)
        .task {
            await app.refreshMe()
            await app.refreshActiveAgents()
        }
        .animation(.smooth, value: app.isSignedIn)
        .animation(.smooth, value: app.onboardingDone)
    }

    /// Bei jedem Start einmal; für Bildschirmfotos nur im Demo-Bildschirm „launch“.
    private var showSplash: Bool {
        if splashDone { return false }
        return app.demo == nil || app.demo == "launch"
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

/// Start-Animation: weißer Grund, der Schein blendet von oben ein,
/// unten fließt das große M-Logo von links nach rechts ein.
struct SplashView: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var hold = false
    var onFinish: () -> Void
    @State private var reveal: CGFloat = 0
    @State private var glow = false
    @State private var leave = false

    var body: some View {
        GeometryReader { geo in
            let logoWidth = min(geo.size.width - 48, 640)
            ZStack(alignment: .bottom) {
                Color.white
                TopGlow(height: 360)
                    .opacity(glow ? 1 : 0)
                    .frame(maxHeight: .infinity, alignment: .top)
                BrandLogoMark()
                    .frame(width: logoWidth)
                    .mask(alignment: .leading) {
                        Rectangle().frame(width: logoWidth * reveal)
                    }
                    .scaleEffect(leave ? 1.04 : 1)
                    .opacity(leave ? 0 : 1)
                    .padding(.bottom, geo.size.height * 0.14 + geo.safeAreaInsets.bottom)
                    .frame(maxWidth: .infinity)
            }
            .ignoresSafeArea()
        }
        .task {
            if reduceMotion {
                reveal = 1
                glow = true
            } else {
                withAnimation(.easeOut(duration: 0.6)) { glow = true }
                withAnimation(.timingCurve(0.65, 0, 0.35, 1, duration: 1.0).delay(0.15)) { reveal = 1 }
            }
            if hold { return }
            try? await Task.sleep(for: .milliseconds(reduceMotion ? 500 : 1550))
            withAnimation(.easeIn(duration: 0.3)) { leave = true }
            try? await Task.sleep(for: .milliseconds(220))
            onFinish()
        }
        .accessibilityLabel("StrawMind")
    }
}

/// Die Haupt-Navigation: Tab-Leiste aus Liquid Glass mit vier Bereichen und Umriss-Symbolen.
struct MainTabs: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @Environment(\.scenePhase) private var phase

    var body: some View {
        @Bindable var app = app
        TabView(selection: $app.tab) {
            Tab(value: AppTab.chat) {
                ChatRootView()
            } label: {
                tabLabel("Chat", "bubble.left")
            }
            Tab(value: AppTab.agent) {
                AgentHomeView()
            } label: {
                tabLabel("Agent", "brain.head.profile")
            }
            .badge(app.activeAgents.filter { $0.state == .waiting }.count)
            Tab(value: AppTab.apps) {
                AppsHomeView()
            } label: {
                tabLabel("Apps", "square.grid.2x2")
            }
            Tab(value: AppTab.settings) {
                SettingsView()
            } label: {
                tabLabel("Einstellungen", "gearshape")
            }
            .badge(app.unreadNotifications)
        }
        .tabViewStyle(.sidebarAdaptable)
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

    /// Symbole ohne Füllung (die Tab-Leiste würde sonst gefüllte Varianten nehmen).
    private func tabLabel(_ title: String, _ symbol: String) -> some View {
        Label {
            Text(title)
        } icon: {
            Image(systemName: symbol)
                .environment(\.symbolVariants, .none)
        }
    }
}

/// Kleine Leiste „Agent arbeitet …“.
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
                    Text(task.displayTitle).font(.subheadline.weight(.ultraLight)).lineLimit(1)
                    Text(task.state == .waiting ? "Hat eine Frage an dich" : (task.todos?.first(where: \.isActive)?.text ?? task.state.label))
                        .font(.caption).foregroundStyle(kit.secondaryText).lineLimit(1)
                }
                Spacer(minLength: 8)
                if (task.todos ?? []).count > 0 {
                    Text("\(task.doneTodos)/\(task.todos?.count ?? 0)").font(.caption.monospacedDigit()).foregroundStyle(kit.secondaryText)
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
            .strawGlass(in: Capsule(), interactive: true)
        }
        .buttonStyle(.plain)
    }
}
