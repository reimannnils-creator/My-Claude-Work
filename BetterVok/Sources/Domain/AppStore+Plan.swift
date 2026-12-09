import Foundation

// ============================================================================
// v7: Stufe des Kontos im Spielstand. Die Stufe ist die höhere von zwei Quellen:
//   1. gekauft: PlanService (StoreKit) meldet die laufende Berechtigung und speichert sie in ex.plan
//      (so ist sie auch ohne Netz sofort da; beim Start prüft StoreKit sie neu),
//   2. Testzugang: 7 Tage Supervok oder Maxvok, je Stufe einmal (ex.trialPlan, ex.trialUntil).
// ============================================================================

extension AppStore {
    static let trialDays = 7

    private var nowMsPlan: Double { return now().timeIntervalSince1970 * 1000 }

    private var storedPlan: Plan {
        return Plan(rawValue: state.ex.plan ?? "") ?? .free
    }

    private var activeTrialPlan: Plan? {
        guard state.ex.trialUntil > nowMsPlan, let p = Plan(rawValue: state.ex.trialPlan ?? ""), p != .free else { return nil }
        return p
    }

    /// Die Stufe, die gerade gilt.
    var plan: Plan {
        let t = activeTrialPlan ?? .free
        return max(storedPlan, t)
    }

    var planSource: PlanSource {
        let stored = storedPlan
        if let t = activeTrialPlan, t > stored { return .trial(daysLeft: trialDaysLeft) }
        return stored == .free ? .none : .store
    }

    /// Tage bis zum Ende des Testzugangs (aufgerundet, mindestens 1, solange er läuft).
    var trialDaysLeft: Int {
        guard activeTrialPlan != nil else { return 0 }
        let ms = state.ex.trialUntil - nowMsPlan
        return max(1, Int((ms / 86_400_000).rounded(.up)))
    }

    /// Winterschlaf-Vorrat, der zur Stufe passt.
    var freezeCap: Int { return plan.freezeCap }

    /// Pilze für eine Lektion (1, fehlerfrei 2, mal Stufenfaktor).
    func lessonPilze(perfect: Bool) -> Int { return (perfect ? 2 : 1) * plan.pilzFactor }

    /// Wird von PlanService aufgerufen, wenn StoreKit die gekaufte Stufe kennt (.free = nichts Gültiges).
    func applyStorePlan(_ p: Plan) {
        let raw: String? = p == .free ? nil : p.rawValue
        guard state.ex.plan != raw else { return }
        mutate { $0.ex.plan = raw }
    }

    /// Testzugang starten. Geht nur für eine höhere Stufe als die jetzige und je Stufe einmal.
    @discardableResult
    func startTrial(_ p: Plan) -> Bool {
        guard canStartTrial(p) else { return false }
        let end = nowMsPlan + Double(AppStore.trialDays) * 86_400_000
        mutate { s in
            s.ex.trialPlan = p.rawValue
            s.ex.trialUntil = end
            if !s.ex.trialsUsed.contains(p.rawValue) { s.ex.trialsUsed.append(p.rawValue) }
        }
        return true
    }

    func canStartTrial(_ p: Plan) -> Bool {
        return p != .free && p > plan && !state.ex.trialsUsed.contains(p.rawValue)
    }

    /// Testzugang beenden (Einstellungen, zum Ausprobieren).
    func endTrial() {
        mutate { s in
            s.ex.trialPlan = nil
            s.ex.trialUntil = 0
        }
    }

    // MARK: App-Symbole

    /// Frei geschaltete Symbole (Stufe und beste Serie).
    func unlockedIcons() -> [AppIconChoice] {
        return AppIconChoice.allCases.filter { $0.isUnlocked(plan: plan, bestStreak: maxStreak) }
    }

    /// Ein neues Flammen-Symbol, das noch nicht gezeigt wurde (nil = nichts Neues).
    var newIconToShow: AppIconChoice? {
        guard let c = AppIconChoice.newestStreakUnlock(bestStreak: maxStreak), case .streak(let n) = c.unlock, n > state.ex.iconSeen else { return nil }
        return c
    }

    func markIconSeen() {
        guard let c = newIconToShow, case .streak(let n) = c.unlock else { return }
        mutate { $0.ex.iconSeen = n }
    }
}
