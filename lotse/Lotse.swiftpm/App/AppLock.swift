// AppLock.swift – optionale Sperre mit Face ID / Touch ID / Code.
// 1.3: Die Sperre liegt in einem eigenen Fenster über allem (auch über offenen Blättern) und
// greift schon, wenn Lotse in den App-Umschalter geht.

import SwiftUI
import UIKit
import LocalAuthentication

@MainActor
@Observable
final class AppLock {
    /// Kaltstart-Sperre schon gesetzt (RootView wird beim Farbschema-Wechsel neu aufgebaut)
    static var didInitialLock = false
    var locked = false
    var failed = false
    /// true, solange die Face-ID-Abfrage läuft (sie macht die App kurz „inaktiv“ – dann nicht erneut sperren)
    var authenticating = false

    func unlock() async {
        guard !authenticating else { return }
        let ctx = LAContext()
        var err: NSError?
        guard ctx.canEvaluatePolicy(.deviceOwnerAuthentication, error: &err) else {
            locked = false
            return
        }
        authenticating = true
        failed = false
        do {
            let ok = try await ctx.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Lotse entsperren")
            if ok { withAnimation(Theme.gentle) { locked = false } }
        } catch {
            failed = true
        }
        // kurz warten, bis die Abfrage verschwunden ist, sonst sperrt der Wechsel nach „inaktiv“ gleich wieder
        try? await Task.sleep(nanoseconds: 800_000_000)
        authenticating = false
    }
}

/// Eigenes Fenster über allen Blättern und Dialogen.
@MainActor
enum LockOverlay {
    private static var window: UIWindow?

    static func show(_ lock: AppLock) {
        guard window == nil else { return }
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        guard let scene = scenes.first(where: { $0.activationState == .foregroundActive }) ?? scenes.first else { return }
        let w = UIWindow(windowScene: scene)
        w.windowLevel = .alert + 1
        let host = UIHostingController(rootView: LockScreen(lock: lock))
        host.view.backgroundColor = .clear
        w.rootViewController = host
        w.isHidden = false
        window = w
    }

    static func hide() {
        window?.isHidden = true
        window = nil
    }
}

struct LockScreen: View {
    var lock: AppLock
    var body: some View {
        ZStack {
            AppBackground()
            Rectangle().fill(.ultraThinMaterial).ignoresSafeArea()
            VStack(spacing: 22) {
                LotseMark(size: 84, mood: .sleeping)
                Text("Lotse ist gesperrt")
                    .font(.system(size: 26, weight: .regular, design: .serif))
                    .foregroundStyle(Theme.ink)
                if lock.failed {
                    Text("Entsperren hat nicht geklappt. Versuche es noch einmal.")
                        .font(Typo.footnote)
                        .foregroundStyle(Theme.inkSecondary)
                        .multilineTextAlignment(.center)
                }
                Button {
                    Task { await lock.unlock() }
                } label: {
                    Label("Entsperren", systemImage: "faceid")
                        .fontWeight(.semibold)
                        .padding(.horizontal, 10)
                }
                .buttonStyle(.glassProminent)
                .tint(Theme.accent)
                .controlSize(.large)
            }
            .padding(24)
        }
        .preferredColorScheme(Theme.palette.isDark ? .dark : .light)
        .task {
            // Face ID erst fragen, wenn Lotse wirklich im Vordergrund ist – sonst schlägt die Abfrage fehl
            for _ in 0..<50 where UIApplication.shared.applicationState != .active {
                try? await Task.sleep(nanoseconds: 100_000_000)
            }
            await lock.unlock()
        }
    }
}
