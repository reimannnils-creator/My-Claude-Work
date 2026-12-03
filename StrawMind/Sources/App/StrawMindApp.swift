import SwiftUI

@main
struct StrawMindApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    @State private var app = AppModel()

    init() {
        // Nur Ultralight-Schrift – auch in den UIKit-Teilen (Navigationstitel, Segmente).
        let nav = UINavigationBar.appearance()
        nav.largeTitleTextAttributes = [.font: UIFont.systemFont(ofSize: 28, weight: .ultraLight)]
        nav.titleTextAttributes = [.font: UIFont.systemFont(ofSize: 15, weight: .ultraLight)]
        let seg = UISegmentedControl.appearance()
        seg.setTitleTextAttributes([.font: UIFont.systemFont(ofSize: 12, weight: .ultraLight)], for: .normal)
        seg.setTitleTextAttributes([.font: UIFont.systemFont(ofSize: 12, weight: .ultraLight)], for: .selected)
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
        // Alles etwas kleiner: zwei Stufen unter der Systemgröße (bleibt mit „Größerer Text“ skalierbar).
        .environment(\.dynamicTypeSize, systemTypeSize.smaller(by: 2))
        .fontWeight(.ultraLight)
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
    var size: CGFloat = 38
    var body: some View {
        Text("StrawMind")
            .font(.system(size: size, weight: .ultraLight))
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

/// Die Haupt-Navigation: vier Bereiche, darunter eine eigene Leiste aus Liquid Glass,
/// genau so breit wie die Eingabeleiste. Bei offener Tastatur verschwindet sie.
struct MainTabs: View {
    @Environment(AppModel.self) private var app
    @Environment(\.kit) private var kit
    @Environment(\.scenePhase) private var phase
    @State private var visited: Set<AppTab> = []
    @State private var keyboard = false

    var body: some View {
        @Bindable var app = app
        // Die Leiste liegt unter den Seiten (nicht darüber), damit Eingabeleisten und Listen nie verdeckt werden.
        GeometryReader { geo in
            VStack(spacing: 0) {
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
                if !keyboard {
                    StrawTabBar(selection: $app.tab, badges: [
                        .agent: app.activeAgents.filter { $0.state == .waiting }.count,
                        .settings: app.unreadNotifications,
                    ])
                    .padding(.horizontal, Space.bar)
                    .padding(.top, 2)
                    // Mit Home-Indikator etwas tiefer, wie die System-Leiste.
                    .padding(.bottom, geo.safeAreaInsets.bottom > 0 ? -12 : 6)
                    .readableWidth()
                    .transition(.opacity.combined(with: .move(edge: .bottom)))
                }
            }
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
        }
        .onChange(of: phase) { _, new in
            if new == .active { Task { await app.refreshMe(); await app.refreshActiveAgents() } }
            if new == .background, !app.activeAgents.isEmpty { AgentWatcher.scheduleRefresh() }
        }
        .task {
            // Laufende Agenten im Blick behalten, solange die App offen ist.
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(20))
                await app.refreshActiveAgents()
            }
        }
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
                            .font(.system(size: 17, weight: .light))
                            .frame(height: 22)
                            .overlay(alignment: .topTrailing) {
                                if (badges[t] ?? 0) > 0 {
                                    Circle().fill(Brand.magenta).frame(width: 7, height: 7).offset(x: 4, y: -1)
                                }
                            }
                        Text(t.title)
                            .font(.system(size: 9.5, weight: .ultraLight))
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
