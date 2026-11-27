import Foundation
import UserNotifications

// ============================================================================
// Erinnerungen (Notifying): tägliche Lern-Erinnerung zur gewählten Stunde und „Serie in Gefahr“ am Abend.
// Es werden einzelne, nicht wiederholende Mitteilungen für die nächsten Tage eingeplant (Texte wechseln, heute entfällt,
// wenn schon gelernt wurde). Jeder Aufruf von schedule() ersetzt die geplanten Mitteilungen. Alles bleibt auf dem Gerät.
// ============================================================================

@MainActor
final class NotificationService: Notifying {

    private let center = UNUserNotificationCenter.current()

    static let dailyPrefix = "bv.daily."
    static let streakPrefix = "bv.streak."
    /// So viele Tage im Voraus werden geplant (iOS erlaubt höchstens 64 ausstehende Mitteilungen).
    static let daysAhead = 7

    // MARK: Erlaubnis

    func requestPermission() async -> Bool {
        do {
            return try await center.requestAuthorization(options: [.alert, .sound, .badge])
        } catch {
            return false
        }
    }

    /// Ist das Senden erlaubt? (Fragt nicht nach.)
    func isAuthorized() async -> Bool {
        let settings = await center.notificationSettings()
        switch settings.authorizationStatus {
        case .authorized, .provisional, .ephemeral: return true
        default: return false
        }
    }

    // MARK: Planen

    /// `hour` nil = alles aus. Plant ohne Erlaubnis nichts (fragt hier nicht nach; dafür gibt es requestPermission()).
    func schedule(hour: Int?, streak: Int, learnedToday: Bool, name: String) {
        Task { @MainActor in
            await self.reschedule(hour: hour, streak: streak, learnedToday: learnedToday, name: name)
        }
    }

    func cancelAll() {
        center.removeAllPendingNotificationRequests()
    }

    private func reschedule(hour: Int?, streak: Int, learnedToday: Bool, name: String, now: Date = Date()) async {
        var ids: [String] = []
        for i in 0..<Self.daysAhead { ids.append(Self.dailyPrefix + "\(i)") }
        for i in 0..<3 { ids.append(Self.streakPrefix + "\(i)") }
        center.removePendingNotificationRequests(withIdentifiers: ids)

        guard let hour = hour else { return }
        if !(await isAuthorized()) { return }

        let plans = Self.plan(hour: hour, streak: streak, learnedToday: learnedToday, name: name, now: now, calendar: Calendar.current)
        for p in plans {
            let content = UNMutableNotificationContent()
            content.title = p.title
            content.body = p.body
            content.sound = .default
            let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: p.date)
            let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)
            let request = UNNotificationRequest(identifier: p.id, content: content, trigger: trigger)
            try? await center.add(request)
        }
    }

    // MARK: Planung (reine Rechnung, testbar)

    struct Plan: Equatable {
        var id: String
        var date: Date
        var title: String
        var body: String
    }

    static func plan(hour: Int, streak: Int, learnedToday: Bool, name: String, now: Date, calendar: Calendar) -> [Plan] {
        var out: [Plan] = []
        let h = min(23, max(0, hour))
        let who = (name.isEmpty || name == "Du") ? "" : name
        let startOfToday = calendar.startOfDay(for: now)

        // Tägliche Erinnerung
        let bodies = [
            "%@5 Minuten reichen: Eine kurze Runde Vokabeln?",
            "Piks wartet auf dich. Eine kleine Lektion?",
            "Kurz und täglich schlägt lang und selten. Los geht's!",
            "Dein Wald ruft: Zeit für eine Lektion.",
            "Ein paar Wörter heute, viel Wissen morgen.",
            "Hol dir deine XP für heute. Es geht schnell!",
            "Bleib dran, dein Gedächtnis dankt es dir."
        ]
        for i in 0..<daysAhead {
            if i == 0 && learnedToday { continue }
            guard let day = calendar.date(byAdding: .day, value: i, to: startOfToday),
                  let when = calendar.date(bySettingHour: h, minute: 0, second: 0, of: day), when > now else { continue }
            var body = bodies[(dayOfYear(day, calendar) + i) % bodies.count]
            body = body.replacingOccurrences(of: "%@", with: who.isEmpty ? "" : who + ", ")
            if who.isEmpty { body = body.prefix(1).uppercased() + body.dropFirst() }
            if i == 0 && streak >= 2 { body += " Deine Serie: \(streak) Tage." }
            out.append(Plan(id: dailyPrefix + "\(i)", date: when, title: "better/vok", body: body))
        }

        // „Serie in Gefahr“: abends, nur wenn es etwas zu verlieren gibt. Heute nur, wenn noch nicht gelernt.
        let dangerHour = (abs(h - 20) < 1) ? 21 : 20
        for i in 0..<3 {
            if i == 0 && (learnedToday || streak < 1) { continue }
            guard let day = calendar.date(byAdding: .day, value: i, to: startOfToday),
                  let when = calendar.date(bySettingHour: dangerHour, minute: 0, second: 0, of: day), when > now else { continue }
            let body: String
            if i == 0 {
                body = streak == 1 ? "Deine Serie ist in Gefahr! Eine Lektion rettet den einen Tag." : "Deine Serie von \(streak) Tagen ist in Gefahr! Eine kurze Lektion rettet sie."
            } else {
                body = "Hast du heute schon gelernt? Eine Lektion hält deine Serie am Leben."
            }
            out.append(Plan(id: streakPrefix + "\(i)", date: when, title: "Serie in Gefahr", body: body))
        }
        return out
    }

    private static func dayOfYear(_ date: Date, _ calendar: Calendar) -> Int {
        return calendar.ordinality(of: .day, in: .year, for: date) ?? 0
    }
}
