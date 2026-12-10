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

    static let foreverMs: Double = 9_000_000_000_000_000

    /// Höchste Stufe, die per Code gerade freigeschaltet ist, und ihr Ende (ms; foreverMs = für immer).
    private var activeGrant: (plan: Plan, until: Double)? {
        var best: (Plan, Double)? = nil
        for (raw, until) in state.ex.grantPlans {
            guard until > nowMsPlan, let p = Plan(rawValue: raw), p != .free else { continue }
            if best == nil || p > best!.0 || (p == best!.0 && until > best!.1) { best = (p, until) }
        }
        return best
    }

    private var adminForcedPlan: Plan? {
        guard let raw = state.ex.adminPlan else { return nil }
        return Plan(rawValue: raw)
    }

    /// Die Stufe, die gerade gilt.
    var plan: Plan {
        if let a = adminForcedPlan { return a }
        let t = activeTrialPlan ?? .free
        return max(max(storedPlan, t), activeGrant?.plan ?? .free)
    }

    var planSource: PlanSource {
        let stored = storedPlan
        if adminForcedPlan != nil { return plan == .free ? .none : .gift(daysLeft: nil) }
        let trial = activeTrialPlan ?? .free
        if let g = activeGrant, g.plan > stored, g.plan >= trial {
            if g.until >= AppStore.foreverMs / 2 { return .gift(daysLeft: nil) }
            return .gift(daysLeft: max(1, Int(((g.until - nowMsPlan) / 86_400_000).rounded(.up))))
        }
        if let t = activeTrialPlan, t > stored { return .trial(daysLeft: trialDaysLeft) }
        return stored == .free ? .none : .store
    }

    /// Code einlösen: Stufe für immer oder für `days` Tage. Gleiche Stufe verlängert, die höhere Stufe gilt.
    func grantPlan(_ p: Plan, days: Int) {
        guard p != .free else { return }
        let base = nowMsPlan
        mutate { s in
            let cur = s.ex.grantPlans[p.rawValue] ?? 0
            if days <= 0 {
                s.ex.grantPlans[p.rawValue] = AppStore.foreverMs
            } else if cur < AppStore.foreverMs / 2 {
                s.ex.grantPlans[p.rawValue] = max(cur, base) + Double(days) * 86_400_000
            }
        }
    }

    func grantIcon(_ id: String) {
        guard AppIconChoice(rawValue: id) != nil, !state.ex.grantedIcons.contains(id) else { return }
        mutate { $0.ex.grantedIcons.append(id) }
    }

    var grantedIconSet: Set<String> { return Set(state.ex.grantedIcons) }
    var adminAllIcons: Bool { return state.ex.adminAllIcons }
    var adminPlanRaw: String? { return state.ex.adminPlan }

    /// Admin: Stufe auf diesem Gerät erzwingen (nil = aus).
    func setAdminPlan(_ p: Plan?) { mutate { $0.ex.adminPlan = p?.rawValue } }
    /// Admin: alle App-Symbole freischalten.
    func setAdminAllIcons(_ on: Bool) { mutate { $0.ex.adminAllIcons = on } }

    /// Ganze Belohnung eines Codes anwenden. gems zählen als Pilze (die App hat eine Währung).
    func apply(_ r: RedeemReward) {
        addPilze(r.gems + r.pilze)
        if let i = r.iconID { grantIcon(i) }
        if let p = r.plan.flatMap({ Plan(rawValue: $0) }) { grantPlan(p, days: r.planDays) }
    }

    /// Kennung dieses Geräts (wird beim ersten Mal zufällig angelegt).
    var deviceID: String {
        if let d = state.ex.deviceID, !d.isEmpty { return d }
        let d = UUID().uuidString.lowercased().replacingOccurrences(of: "-", with: "")
        mutate { $0.ex.deviceID = d }
        return d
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
        return AppIconChoice.allCases.filter { $0.isUnlocked(plan: plan, bestStreak: maxStreak, granted: grantedIconSet, all: state.ex.adminAllIcons) }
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
