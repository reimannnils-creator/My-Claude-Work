import Foundation
import UserNotifications

// ============================================================================
// Erinnerungen (Notifying), ehrlich und mit Rückzug: höchstens 3 tägliche Erinnerungen im Voraus; die letzte sagt offen,
// dass sie die letzte ist. Dazu „Serie in Gefahr“ am Abend, nur wenn es etwas zu verlieren gibt. Wer die App öffnet,
// bekommt neu geplant. Es werden einzelne, nicht wiederholende Mitteilungen eingeplant. Alles bleibt auf dem Gerät.
// ============================================================================

@MainActor
final class NotificationService: Notifying {

    private let center = UNUserNotificationCenter.current()

    static let dailyPrefix = "bv.daily."
    static let streakPrefix = "bv.streak."
    /// So viele Tage im Voraus wird höchstens geplant. Wer nicht kommt, bekommt höchstens drei Erinnerungen (die letzte sagt es offen).
    static let daysAhead = 3
    /// Ältere Versionen haben bis zu 7 Tage geplant; beim Neuplanen werden auch diese Kennungen entfernt.
    private static let removeUpTo = 7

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
        for i in 0..<Self.removeUpTo { ids.append(Self.dailyPrefix + "\(i)") }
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

        // „Serie in Gefahr“: nur heute Abend, nur wenn es etwas zu verlieren gibt. Ehrlich und konkret (Mitternacht), kein Drängen.
        let dangerHour = (abs(h - 20) < 1) ? 21 : 20
        var dangerToday = false
        if !learnedToday, streak >= 1,
           let when = calendar.date(bySettingHour: dangerHour, minute: 0, second: 0, of: startOfToday), when > now {
            let body = streak == 1 ? "Dein erster Tag endet um Mitternacht. Eine Lektion macht daraus eine Serie."
                                   : "Deine Serie von \(streak) Tagen endet um Mitternacht. Eine kurze Lektion reicht."
            out.append(Plan(id: streakPrefix + "0", date: when, title: "Serie in Gefahr", body: body))
            dangerToday = true
        }

        // Tägliche Erinnerung mit Rückzug: höchstens `daysAhead` Tage, die letzte sagt offen, dass sie die letzte ist.
        var days: [(i: Int, when: Date)] = []
        for i in 0..<daysAhead {
            if i == 0 && learnedToday { continue }
            // Ab 18 Uhr ersetzt die Serien-Mitteilung die Erinnerung von heute, damit nicht zwei am selben Abend kommen.
            if i == 0 && dangerToday && h >= 18 { continue }
            guard let day = calendar.date(byAdding: .day, value: i, to: startOfToday),
                  let when = calendar.date(bySettingHour: h, minute: 0, second: 0, of: day), when > now else { continue }
            days.append((i: i, when: when))
        }
        let openers = [
            "%@Piks hat Wörter für dich bereitgelegt. Fünf Minuten reichen.",
            "Eine kurze Runde, dann hast du Ruhe. Piks wartet.",
            "Heute nur eine Lektion. Mehr muss nicht.",
            "%@Dein Pfad liegt da, wo du ihn gelassen hast."
        ]
        for (n, d) in days.enumerated() {
            let isLast = n == days.count - 1 && days.count >= 2
            var body: String
            if isLast {
                body = "Das war meine letzte Erinnerung für jetzt. Ich melde mich erst wieder, wenn du zurück bist."
            } else if d.i == 0 && streak >= 2 {
                body = "Deine Serie steht bei \(streak) Tagen. Fünf Minuten halten sie am Leben."
            } else {
                body = openers[(dayOfYear(d.when, calendar) + d.i) % openers.count]
                body = body.replacingOccurrences(of: "%@", with: who.isEmpty ? "" : who + ", ")
                if who.isEmpty { body = body.prefix(1).uppercased() + body.dropFirst() }
            }
            out.append(Plan(id: dailyPrefix + "\(d.i)", date: d.when, title: "Piks", body: body))
        }
        return out
    }

    private static func dayOfYear(_ date: Date, _ calendar: Calendar) -> Int {
        return calendar.ordinality(of: .day, in: .year, for: date) ?? 0
    }
}
