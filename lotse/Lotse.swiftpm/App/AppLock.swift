// AppLock.swift – optionale Sperre mit Face ID / Touch ID / Code.

import SwiftUI
import LocalAuthentication

@MainActor
@Observable
final class AppLock {
    var locked = false
    var failed = false

    func unlock() async {
        let ctx = LAContext()
        var err: NSError?
        guard ctx.canEvaluatePolicy(.deviceOwnerAuthentication, error: &err) else {
            locked = false
            return
        }
        do {
            let ok = try await ctx.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Lotse entsperren")
            if ok { withAnimation(Theme.gentle) { locked = false } }
        } catch {
            failed = true
        }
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
        }
        .task { await lock.unlock() }
    }
}
