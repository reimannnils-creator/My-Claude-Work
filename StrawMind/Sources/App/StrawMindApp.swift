import SwiftUI

@main
struct StrawMindApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    @State private var app = AppModel()

    init() {
        // Nur Ultralight-Schrift – auch in den UIKit-Teilen (Navigationstitel, Segmente).
        let pad = UIDevice.current.userInterfaceIdiom == .pad
        let nav = UINavigationBar.appearance()
        nav.largeTitleTextAttributes = [.font: UIFont.systemFont(ofSize: pad ? 38 : 31, weight: .thin)]
        nav.titleTextAttributes = [.font: UIFont.systemFont(ofSize: pad ? 19 : 16, weight: .thin)]
        let seg = UISegmentedControl.appearance()
        seg.setTitleTextAttributes([.font: UIFont.systemFont(ofSize: pad ? 15 : 12, weight: .thin)], for: .normal)
        seg.setTitleTextAttributes([.font: UIFont.systemFont(ofSize: pad ? 15 : 12, weight: .thin)], for: .selected)
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(app)
                .onOpenURL { app.handle(url: $0) }
        }
        .backgroundTask(.appRefresh(AgentWatcher.refreshId)) {
            await AgentWatcher.backgroundCheck()
        }
    }
}

/// Wählt zwischen Start-Animation, Einführung, Anmeldung und App.
struct RootView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.dynamicTypeSize) private var systemTypeSize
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
        // iPhone etwas kompakter (eine Stufe unter der Systemgröße), iPad eine Stufe größer.
        // Bleibt mit „Größerer Text“ skalierbar.
        .environment(\.dynamicTypeSize, Pad.isPad ? systemTypeSize.larger(by: 1) : systemTypeSize.smaller(by: 1))
        .fontWeight(.thin)
        .tint(Brand.magenta)
        .preferredColorScheme(.light)
        .task {
            NotificationRouter.shared.handler = { url in app.handle(url: url) }
            DeepLink.handler = { url in app.handle(url: url) }
            UIDevice.current.isBatteryMonitoringEnabled = true
            if UIDevice.current.batteryLevel >= 0 { WGStore.lastBattery = Double(UIDevice.current.batteryLevel) }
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
        if app.demo == "widgets" {
            NavigationStack { WidgetGallery() }
        } else if app.demo == "units" {
            NavigationStack { UnitsView() }
        } else if app.demo == "shortcuts" {
            NavigationStack { ShortcutsInfoView() }
        } else if app.demo == "voicedemo" {
            VoiceModeView(model: ChatModel(demo: true), demoState: .speaking)
        } else if app.demo == "htmlpreview" {
            HTMLFullscreen(title: "vergleich.html", html: DemoData.html)
        } else if !app.onboardingDone {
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

extension DynamicTypeSize {
    func smaller(by steps: Int) -> DynamicTypeSize {
        let all = DynamicTypeSize.allCases
        guard let i = all.firstIndex(of: self) else { return self }
        return all[max(0, i - steps)]
    }

    func larger(by steps: Int) -> DynamicTypeSize {
        let all = DynamicTypeSize.allCases
        guard let i = all.firstIndex(of: self) else { return self }
        return all[min(all.count - 1, i + steps)]
    }
}

// MARK: - Start-Animation

/// Start-Animation: weißer Grund, der Schein blendet von oben ein, oben der Schriftzug,
/// unten fließt das große M-Logo von links nach rechts ein (breiter als der Bildschirm).
/// Gleicher Aufbau wie der Anmeldebildschirm, damit der Übergang ruhig bleibt.
struct SplashView: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var hold = false
    var onFinish: () -> Void
    @State private var reveal: CGFloat = 0
    @State private var glow = false
    @State private var title = false
    @State private var leave = false

    var body: some View {
        ZStack {
            Color.white.ignoresSafeArea()
            TopGlow(height: 320)
                .opacity(glow ? 1 : 0)
                .frame(maxHeight: .infinity, alignment: .top)
                .ignoresSafeArea()
            VStack {
                Wordmark()
                    .opacity(title ? 1 : 0)
                    .offset(y: title ? 0 : 8)
                    .padding(.top, 40)
                Spacer()
            }
            BleedLogo(reveal: reveal)
                .opacity(leave ? 0 : 1)
        }
        .task {
            if reduceMotion {
                reveal = 1; glow = true; title = true
            } else {
                withAnimation(.easeOut(duration: 0.6)) { glow = true }
                withAnimation(.smooth(duration: 0.6).delay(0.25)) { title = true }
                withAnimation(.timingCurve(0.65, 0, 0.35, 1, duration: 1.0).delay(0.1)) { reveal = 1 }
            }
            if hold { return }
            try? await Task.sleep(for: .milliseconds(reduceMotion ? 500 : 1500))
            onFinish()
        }
        .accessibilityLabel("StrawMind")
    }
}

/// Schriftzug „StrawMind“ in Ultralight.
struct Wordmark: View {
    var size: CGFloat = 46
    var body: some View {
        Text("StrawMind")
            .font(.system(size: Pad.s(size), weight: .thin))
            .tracking(-0.5)
            .foregroundStyle(Brand.ink)
            .accessibilityAddTraits(.isHeader)
    }
}

/// Großes M-Logo ganz unten, breiter als der Bildschirm: die Enden links und rechts sind angeschnitten.
struct BleedLogo: View {
    var reveal: CGFloat = 1
    /// Anteil der Bildschirmbreite (über 1 = angeschnitten).
    var widthFactor: CGFloat = 1.16

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width * widthFactor
            let h = w / BrandLogoMark.aspectRatio
            BrandLogoMark()
                .frame(width: w, height: h)
                .mask(alignment: .leading) { Rectangle().frame(width: w * reveal) }
                .position(x: geo.size.width / 2, y: geo.size.height - h / 2 - 8)
        }
        .ignoresSafeArea()
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    /// Höhe, die das Logo am unteren Rand belegt (für Abstände darüber).
    static func height(for width: CGFloat, widthFactor: CGFloat = 1.16) -> CGFloat {
        width * widthFactor / BrandLogoMark.aspectRatio + 8
    }
}

// MARK: - Haupt-Navigation

/// Die Haupt-Navigation. iPhone: vier Bereiche mit einer Leiste aus Liquid Glass darunter,
/// genau so breit wie die Eingabeleiste (bei offener Tastatur ausgeblendet).
/// iPad (breite Ansicht): feste Seitenleiste als eigener Bereich links (kein schwebendes Glas),
/// darin Navigation, Verlauf und Konto; die Tab-Leiste entfällt.
struct MainTabs: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @Environment(\.scenePhase) private var phase
    @Environment(\.horizontalSizeClass) private var sizeClass
    @State private var visited: Set<AppTab> = []
    @State private var keyboard = false

    var body: some View {
        @Bindable var app = app
        Group {
            if sizeClass == .regular { padLayout } else { phoneLayout }
        }
        .background(Color.white.ignoresSafeArea())
        .onChange(of: app.tab, initial: true) { _, t in visited.insert(t) }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in
            withAnimation(.smooth(duration: 0.2)) { keyboard = true }
        }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in
            withAnimation(.smooth(duration: 0.2)) { keyboard = false }
        }
        .sheet(isPresented: $app.showPaywall) {
            PaywallView()
                .environment(\.kit, kit)
                .presentationSizing(.page)
        }
        .fullScreenCover(isPresented: $app.showVoice) {
            VoiceModeView(model: VoiceSession.chatModel(for: app))
                .environment(app)
                .environment(\.kit, kit)
        }
        .onChange(of: phase) { _, new in
            if new == .active { Task { await app.refreshMe(); await app.refreshActiveAgents() } }
            if new == .background, !app.activeAgents.isEmpty { AgentWatcher.scheduleRefresh() }
        }
        .task {
            // Demo „paywall“: das Abo-Blatt erst nach dem ersten Bild öffnen (beim Start wird es sonst verschluckt).
            if app.demo == "paywall" {
                try? await Task.sleep(for: .milliseconds(800))
                app.showPaywall = true
            }
            // Laufende Agenten im Blick behalten, solange die App offen ist.
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(20))
                await app.refreshActiveAgents()
            }
        }
    }

    // MARK: iPhone

    private var phoneLayout: some View {
        @Bindable var app = app
        // Die Leiste liegt unter den Seiten (nicht darüber), damit Eingabeleisten und Listen nie verdeckt werden.
        return GeometryReader { geo in
            VStack(spacing: 0) {
                pages
                if !keyboard {
                    StrawTabBar(selection: $app.tab, badges: badges)
                        .padding(.horizontal, Space.bar)
                        .padding(.top, 2)
                        // Mit Home-Indikator etwas tiefer, wie die System-Leiste.
                        .padding(.bottom, geo.safeAreaInsets.bottom > 0 ? -12 : 6)
                        .readableWidth()
                        .transition(.opacity.combined(with: .move(edge: .bottom)))
                }
            }
        }
    }

    // MARK: iPad

    private var padLayout: some View {
        HStack(spacing: 0) {
            if app.sidebarVisible {
                PadSidebar()
                    .frame(width: Pad.sidebarWidth)
                    .transition(.move(edge: .leading).combined(with: .opacity))
                Rectangle().fill(Brand.line).frame(width: 1).ignoresSafeArea()
            }
            pages
        }
        .overlay(alignment: .topLeading) {
            if !app.sidebarVisible {
                Button { withAnimation(.smooth(duration: 0.3)) { app.sidebarVisible = true } } label: {
                    Image(systemName: "sidebar.left")
                        .font(.system(size: 20, weight: .light))
                        .foregroundStyle(Brand.ink)
                        .frame(width: 48, height: 48)
                        .strawGlass(in: Circle(), interactive: true)
                }
                .buttonStyle(.plain)
                .padding(.leading, 16)
                .padding(.top, 4)
                .accessibilityLabel("Seitenleiste einblenden")
                .transition(.opacity)
            }
        }
        .background { PadShortcuts() }
    }

    private var pages: some View {
        ZStack {
            ForEach(AppTab.allCases, id: \.self) { t in
                if visited.contains(t) || app.tab == t {
                    page(t)
                        .opacity(app.tab == t ? 1 : 0)
                        .allowsHitTesting(app.tab == t)
                        .accessibilityHidden(app.tab != t)
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var badges: [AppTab: Int] {
        [.agent: app.activeAgents.filter { $0.state == .waiting }.count, .settings: app.unreadNotifications]
    }

    @ViewBuilder
    private func page(_ t: AppTab) -> some View {
        switch t {
        case .chat: ChatRootView()
        case .agent: AgentView()
        case .apps: AppsHomeView()
        case .settings: SettingsView()
        }
    }
}

/// Tastaturkürzel fürs iPad mit Tastatur: ⌘N neuer Chat, ⌘1–4 Bereiche, ⌃⌘S Seitenleiste, ⌘⇧V Sprachmodus.
struct PadShortcuts: View {
    @Environment(AppModel.self) private var app

    var body: some View {
        ZStack {
            Button("Neuer Chat") { app.newChat() }.keyboardShortcut("n", modifiers: .command)
            Button("Chat") { app.tab = .chat }.keyboardShortcut("1", modifiers: .command)
            Button("Agent") { app.tab = .agent }.keyboardShortcut("2", modifiers: .command)
            Button("Apps") { app.tab = .apps }.keyboardShortcut("3", modifiers: .command)
            Button("Einstellungen") { app.tab = .settings }.keyboardShortcut(",", modifiers: .command)
            Button("Seitenleiste") { withAnimation(.smooth(duration: 0.3)) { app.sidebarVisible.toggle() } }
                .keyboardShortcut("s", modifiers: [.command, .control])
            Button("Sprachmodus") { app.showVoice = true }.keyboardShortcut("v", modifiers: [.command, .shift])
        }
        .opacity(0)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// Untere Leiste: Kapsel aus Liquid Glass mit vier Umriss-Symbolen.
struct StrawTabBar: View {
    @Binding var selection: AppTab
    var badges: [AppTab: Int] = [:]
    @Namespace private var ns

    var body: some View {
        HStack(spacing: 0) {
            ForEach(AppTab.allCases, id: \.self) { t in
                Button {
                    withAnimation(.snappy(duration: 0.25)) { selection = t }
                } label: {
                    VStack(spacing: 1) {
                        Image(systemName: t.symbol)
                            .environment(\.symbolVariants, .none)
                            .font(.system(size: 18, weight: .light))
                            .frame(height: 23)
                            .overlay(alignment: .topTrailing) {
                                if (badges[t] ?? 0) > 0 {
                                    Circle().fill(Brand.magenta).frame(width: 7, height: 7).offset(x: 4, y: -1)
                                }
                            }
                        Text(t.title)
                            .font(.system(size: 10.5, weight: .light))
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                    }
                    .foregroundStyle(selection == t ? Brand.ink : Brand.ink3)
                    .frame(maxWidth: .infinity)
                    .frame(height: 42)
                    .background {
                        if selection == t {
                            Capsule().fill(Brand.fill).matchedGeometryEffect(id: "selection", in: ns)
                        }
                    }
                    .contentShape(Capsule())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(t.title)
                .accessibilityAddTraits(selection == t ? [.isSelected, .isButton] : .isButton)
            }
        }
        .padding(4)
        .strawGlass(in: Capsule())
        .sensoryFeedback(.selection, trigger: selection)
    }
}
