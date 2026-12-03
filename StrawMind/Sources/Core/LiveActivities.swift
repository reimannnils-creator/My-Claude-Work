import SwiftUI
import ActivityKit

/// Live-Aktivität für laufende Agenten: erscheint auf dem Sperrbildschirm und in der Dynamic Island,
/// wird bei jeder Aktualisierung der Agentenliste nachgeführt und endet, wenn die Aufgabe fertig ist.
@MainActor
enum AgentLiveActivity {
    static func sync(_ tasks: [AgentTask]) {
        if ProcessInfo.processInfo.arguments.contains("-SMDemo") { return }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        let running = Activity<AgentActivityAttributes>.activities
        for t in tasks.prefix(20) {
            let existing = running.first { $0.attributes.taskId == t.id }
            let state = AgentActivityAttributes.ContentState(
                state: t.state.rawValue,
                stateLabel: t.state.label,
                detail: t.state == .waiting ? (t.pending_question?.question ?? "") : (t.todos?.first(where: \.isActive)?.text ?? ""),
                progress: t.progressFraction,
                step: t.step_count ?? 0,
                units: t.units_used ?? 0
            )
            let content = ActivityContent(state: state, staleDate: Date().addingTimeInterval(30 * 60))
            if t.state.isActive {
                if let a = existing {
                    Task { await a.update(content) }
                } else if isRecent(t) {
                    _ = try? Activity.request(attributes: AgentActivityAttributes(taskId: t.id, title: t.displayTitle), content: content, pushType: nil)
                }
            } else if let a = existing {
                Task { await a.end(content, dismissalPolicy: .after(Date().addingTimeInterval(3600))) }
            }
        }
    }

    /// Nur für Aufgaben der letzten Stunden eine neue Aktivität starten.
    private static func isRecent(_ t: AgentTask) -> Bool {
        guard let d = ISO.date(t.updated_date) else { return true }
        return Date().timeIntervalSince(d) < 3 * 3600
    }
}
