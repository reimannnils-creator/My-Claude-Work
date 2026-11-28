import Foundation

// Laufender Test der Serien-, Winterschlaf-, Pilze- und Lichtstrahl-Logik (v2.1). Nur Rechnung, keine Oberfläche.
var fails = 0
func check(_ ok: Bool, _ what: String) {
    if ok { print("  ok   \(what)") } else { print("  FEHL \(what)"); fails += 1 }
}
func at(_ day: Int, _ hour: Int = 12, _ minute: Int = 0) -> Date {
    return CalendarKeys.cal.date(from: DateComponents(year: 2026, month: 11, day: day, hour: hour, minute: minute))!
}

@MainActor func runAll() {
    print("1) Serie ohne Winterschlaf")
    var s = AppStore(initialState: AppState(), persist: false)
    s.now = { at(1) }
    check(s.streakMood == .none, "neu: none")
    _ = s.addXp(10)
    check(s.streak == 1 && s.streakMood == .safe, "Tag 1 gelernt: Serie 1, safe")
    s.now = { at(2, 9) }
    check(s.streakMood == .atRisk && s.streak == 1, "Tag 2 morgens: atRisk, Anzeige 1")
    _ = s.addXp(10)
    check(s.streak == 2, "Tag 2 gelernt: Serie 2")
    s.now = { at(4, 9) }        // Tag 3 verpasst, kein Winterschlaf
    check(s.streak == 0, "Tag 4: Serie weg (Anzeige 0)")
    check(s.streakMood == .lost(2), "Tag 4: lost(2)")
    check(s.shouldShowComeback, "Willkommen zurück fällig")
    s.markComebackShown()
    check(!s.shouldShowComeback, "nach markComebackShown nicht mehr")
    _ = s.addXp(10)
    check(s.streak == 1 && s.streakMood == .safe, "Tag 4 gelernt: neu bei 1")

    print("2) Winterschlaf kaufen und wirken")
    s = AppStore(initialState: AppState(), persist: false)
    s.now = { at(1) }; _ = s.addXp(10)
    s.now = { at(2) }; _ = s.addXp(10)
    s.now = { at(3) }; _ = s.addXp(10)
    check(s.streak == 3, "3 Tage Serie")
    check(!s.canBuyFreeze && !s.buyFreeze(), "ohne Pilze kein Kauf")
    s.addPilze(29)
    check(!s.buyFreeze(), "29 Pilze reichen nicht")
    s.addPilze(1)
    check(s.buyFreeze() && s.freezes == 1 && s.pilze == 0, "30 Pilze: 1 Winterschlaf, 0 Pilze")
    s.now = { at(5, 10) }       // Tag 4 verpasst
    check(s.streakMood == .sleeping, "Tag 5: sleeping")
    check(s.streak == 3, "Tag 5: Serie bleibt 3 (Winterschlaf fängt es auf)")
    _ = s.addXp(10)
    check(s.streak == 4, "Tag 5 gelernt: Serie 4 (Tag 4 gerettet)")
    check(s.freezes == 0, "Winterschlaf verbraucht")
    let dots = s.weekRow()
    // Woche Mo 2.11. bis So 8.11.: Tag 2 (Mo), 3 (Di) gelernt, 4 (Mi) gerettet, 5 (Do) heute
    check(dots.count == 7 && dots[0].label == "Mo" && dots[6].label == "So", "7 Punkte Mo bis So")
    check(dots[0].learned && dots[1].learned, "Mo, Di gelernt")
    check(dots[2].frozen && !dots[2].learned, "Mi: vom Winterschlaf gerettet")
    check(dots[3].today && dots[3].learned, "Do: heute, gelernt")
    check(dots[4].future && dots[6].future, "Fr bis So: noch kommend")

    print("3) Zwei verpasste Tage trotz Winterschlaf")
    s = AppStore(initialState: AppState(), persist: false)
    s.now = { at(1) }; _ = s.addXp(10)
    s.addPilze(30); _ = s.buyFreeze()
    s.now = { at(4) }
    check(s.streak == 0 && s.streakMood == .lost(1), "zwei Tage verpasst: gerissen")
    _ = s.addXp(10)
    check(s.streak == 1 && s.freezes == 1, "neu bei 1, Winterschlaf bleibt im Vorrat")

    print("4) Maximal 2 Winterschlaf")
    s = AppStore(initialState: AppState(), persist: false)
    s.addPilze(200)
    check(s.buyFreeze() && s.buyFreeze() && !s.buyFreeze() && s.freezes == 2, "nach 2 ist Schluss")
    check(s.pilze == 140, "60 Pilze ausgegeben, 140 übrig")

    print("5) Rettungsblatt am Abend")
    s = AppStore(initialState: AppState(), persist: false)
    s.now = { at(1) }; _ = s.addXp(10)
    s.now = { at(2) }; _ = s.addXp(10)
    s.now = { at(3, 10) }
    check(!s.shouldShowRescue, "morgens nicht")
    s.now = { at(3, 20) }
    check(s.shouldShowRescue, "20 Uhr, Serie 2 in Gefahr, kein Winterschlaf: ja")
    check(s.minutesLeftToday == 240, "20 Uhr: noch 240 Minuten")
    s.markRescueShown()
    check(!s.shouldShowRescue, "einmal pro Tag")

    print("6) Lichtstrahl")
    s = AppStore(initialState: AppState(), persist: false)
    s.now = { at(10, 12, 0) }
    check(!s.boostActive && s.boostedXP(10) == 10 && !s.lastLessonBoosted, "aus: 10 XP bleiben 10")
    s.startBoost(minutes: 10)
    check(s.boostActive && s.boostSecondsLeft == 600, "10 Min. laufen")
    check(s.boostedXP(10) == 15 && s.lastLessonBoosted, "×1,5: 10 XP werden 15")
    s.now = { at(10, 12, 11) }
    check(!s.boostActive && s.boostedXP(10) == 10, "nach 11 Min. vorbei")
    s.now = { at(10, 12, 0) }
    s.startBoost(minutes: 20); s.startBoost(minutes: 20)
    check(s.boostSecondsLeft == 1800, "gestapelt höchstens 30 Min.")

    print("7) Truhen-Extras")
    s = AppStore(initialState: AppState(), persist: false)
    s.now = { at(10) }
    let e = s.grantChestExtras(.episch)
    check(e == ChestExtras(pilze: 10, boostMinutes: 15) && s.pilze == 10 && s.boostSecondsLeft == 900, "episch: 10 Pilze, 15 Min.")
    s.grantChestExtras(.wald)
    check(s.pilze == 12, "Waldtruhe: +2 Pilze, kein Lichtstrahl")

    print("8) Alter Spielstand ohne ex lädt")
    let old = #"{"v":2,"ob":true,"st":{"xp":50,"streak":4,"last":"2026-11-27"},"cur":""}"#.data(using: .utf8)!
    let a = try? StateFile.makeDecoder().decode(AppState.self, from: old)
    check(a != nil && a!.ex == ExtraState() && a!.st.streak == 4, "ohne ex: Standardwerte, Rest bleibt")
    var n = AppState(); n.ex.pilze = 7; n.ex.freezes = 2; n.ex.frozenDays = ["2026-11-03"]; n.ex.boostUntil = 12345
    let data = StateFile.encode(n)!
    let b = try? StateFile.makeDecoder().decode(AppState.self, from: data)
    check(b != nil && b!.ex == n.ex, "ex übersteht Speichern und Laden")
    let broken = #"{"v":2,"ex":{"pilze":"viele","freezes":99,"frozenDays":5}}"#.data(using: .utf8)!
    let c = try? StateFile.makeDecoder().decode(AppState.self, from: broken)
    check(c != nil && c!.ex.pilze == 0 && c!.ex.freezes == 9 && c!.ex.frozenDays.isEmpty, "kaputte Felder: Standard bzw. begrenzt")

}

@MainActor func runNotifications() {
    print("9) Erinnerungen mit Rückzug")
    let cal = CalendarKeys.cal
    func plans(_ hour: Int, _ streak: Int, _ learned: Bool, _ nowH: Int, name: String = "Nils") -> [NotificationService.Plan] {
        return NotificationService.plan(hour: hour, streak: streak, learnedToday: learned, name: name, now: at(10, nowH), calendar: cal)
    }
    var p = plans(17, 0, false, 10)
    check(p.count == 3 && p.allSatisfy { $0.id.hasPrefix("bv.daily.") }, "keine Serie: 3 Tage, keine Gefahr-Mitteilung")
    check(p.last!.body.contains("letzte Erinnerung") && !p[0].body.contains("letzte"), "nur die dritte sagt, dass sie die letzte ist")
    p = plans(17, 5, false, 10)
    check(p.count == 4 && p.contains { $0.id == "bv.streak.0" }, "Serie 5: 3 Tage + 1 Gefahr")
    let danger = p.first { $0.id == "bv.streak.0" }!
    check(danger.body.contains("Mitternacht") && danger.body.contains("5"), "Gefahr nennt Mitternacht und die Zahl")
    check(p.first { $0.id == "bv.daily.0" }!.body.contains("5 Tagen"), "heutige Erinnerung nennt die Serie")
    p = plans(20, 3, false, 10)
    check(!p.contains { $0.id == "bv.daily.0" } && p.contains { $0.id == "bv.streak.0" }, "20 Uhr: heute nur die Serien-Mitteilung")
    p = plans(17, 4, true, 10)
    check(p.count == 2 && !p.contains { $0.id == "bv.streak.0" } && !p.contains { $0.id == "bv.daily.0" }, "heute gelernt: nur Tag 1 und 2, keine Gefahr")
    check(p.last!.body.contains("letzte Erinnerung"), "und die zweite ist die letzte")
    p = plans(17, 0, false, 18)
    check(p.count == 2 && p.first!.id == "bv.daily.1", "17-Uhr-Erinnerung schon vorbei: heute entfällt")
    p = plans(17, 0, false, 10, name: "")
    check(p.first!.body.first!.isUppercase, "ohne Namen beginnt der Satz groß")
    check(p.allSatisfy { !$0.body.contains("%@") }, "kein Platzhalter bleibt stehen")
}
MainActor.assumeIsolated { runAll(); runNotifications(); print(fails == 0 ? "GESAMT OK" : "GESAMT FEHLER: \(fails)") }
exit(fails == 0 ? 0 : 1)
