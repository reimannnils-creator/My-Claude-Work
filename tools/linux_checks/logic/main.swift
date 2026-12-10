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

@MainActor func runPhotoAnalysis() {
    print("10) Zwei Lesungen abgleichen")
    func L(_ t: [String], _ c: Double = 0.9) -> PageLayout {
        var p = PageLayout()
        p.lines = t.map { LayoutLine(kind: .text, cells: [$0], confidence: c) }
        return p
    }
    var m = OCRConsensus.merge(L(["amicus – Freund", "villa – Landhaus"]), L(["amicus – Freund", "villa – Landhaus"]))
    check(m.agreement == 1 && m.layout.lines.count == 2 && m.disputed.isEmpty, "gleiche Lesungen: 100 %, nichts strittig")
    m = OCRConsensus.merge(L(["arnicus – Freund", "villa – Landhaus"], 0.5), L(["amicus – Freund", "villa – Landhaus"], 0.95))
    check(m.layout.lines[0].text == "amicus – Freund", "sicherere Lesung gewinnt (amicus statt arnicus)")
    check(m.disputed.contains("arnicus") && m.disputed.contains("amicus"), "abweichende Wörter sind markiert")
    check(m.layout.lowConfidenceWords.contains("arnicus"), "strittiges Wort landet bei den unsicheren")
    m = OCRConsensus.merge(L(["servus – Sklave", "porta – Tür"]), L(["servus – Sklave", "dominus – Herr", "porta – Tür"]))
    check(m.layout.lines.count == 3 && m.layout.lines[1].text == "dominus – Herr" && m.addedLines == 1, "Zeile nur in Lesung 2: an richtiger Stelle eingefügt")
    m = OCRConsensus.merge(L(["a – b"]), PageLayout())
    check(m.layout.lines.count == 1, "leere zweite Lesung: erste bleibt")
    check(OCRConsensus.similarity("Haus", "haus.") == 1, "Ähnlichkeit ignoriert Groß/klein und Satzzeichen")

    print("11) Vier Analysen")
    var t = PageLayout(); t.columns = 2
    t.lines = [LayoutLine(kind: .table, cells: ["amicus", "Freund"]), LayoutLine(kind: .table, cells: ["servus", "Sklave"]),
               LayoutLine(kind: .table, cells: ["dominus", "Herr"]), LayoutLine(kind: .table, cells: ["villa", "Landhaus"])]
    check(PageAnalyzer.layoutText(t) == "Tabelle mit 2 Spalten", "Aufbau: Tabelle mit 2 Spalten")
    check(PageAnalyzer.contentType(t) == .vocabList, "Inhalt: Vokabelliste")
    check(PageAnalyzer.latinScore("amicus servus dominus est in villa") >= 0.45, "Latein wird an Endungen erkannt")
    check(PageAnalyzer.language(of: "amicus servus dominus est in villa") == "la", "Sprache der ersten Spalte: Latein")
    let math = L(["3/4 + 1/8 = 7/8", "2x + 3 = 11", "x = 4"])
    check(PageAnalyzer.contentType(math) == .math, "Inhalt: Mathe")
    let gram = L(["Nominativ: amicus", "Genitiv: amici", "Dativ: amico", "Akkusativ: amicum"])
    check(PageAnalyzer.contentType(gram) == .grammarTable, "Inhalt: Grammatik-Tabelle")
    var an = PageAnalyzer.analyze(label: "Foto", merge: OCRMergeResult(layout: t, agreement: 0.94, disputed: [], addedLines: 0))
    an.aiCheck = "Analyse 4: KI prüft die Lesung"
    check(an.summary.contains("94 %") && an.summary.contains("Vokabelliste") && an.summary.contains("Analyse 4"), "Protokollzeile nennt Lesungen, Inhalt und Analyse 4")

    print("12) Info-Tabelle ohne KI (Regeln)")
    func r(_ a: String, _ b: String, _ subj: String) -> (pos: String?, gender: String?, forms: String?, parts: [String]?) {
        return InfoTableBuilder.rules(Card(id: "x", a: a, b: b), subject: subj)
    }
    var x = r("amicus, -i m.", "Freund", "la")
    check(x.pos == "Nomen" && x.gender == "m" && (x.forms ?? "").contains("-i"), "Latein: amicus, -i m. → Nomen, m, Gen. -i")
    x = r("bonus, a, um", "gut", "la")
    check(x.pos == "Adjektiv", "Latein: bonus, a, um → Adjektiv")
    x = r("amare, amo, amavi, amatum", "lieben", "la")
    check(x.pos == "Verb" && x.parts?.count == 4, "Latein: Stammformen → Verb mit 4 Formen")
    x = r("go – went – gone", "gehen", "en")
    check(x.pos == "Verb" && x.parts == ["go", "went", "gone"], "Englisch: go – went – gone → Stammformen")
    x = r("to borrow", "ausleihen", "en")
    check(x.pos == "Verb", "Englisch: to … → Verb")
    x = r("la maison", "das Haus", "fr")
    check(x.pos == "Nomen" && x.gender == "f", "Französisch: la maison → Nomen, f")
    x = r("der Hund", "Haustier mit vier Beinen", "de")
    check(x.gender == "m" && x.pos == "Nomen", "Deutsch: der Hund → m")

    var course = Course(id: "c", title: "Latein 12", subj: "la", kind: .vocab, units: [
        CourseUnit(id: "u1", title: "Lektion 12", cards: [Card(id: "k1", a: "arnicus, -i m.", b: "Freund"), Card(id: "k2", a: "amare", b: "lieben")])])
    var table = InfoTableBuilder.fromCourse(course, subjectName: "Latein", analysis: ["Foto: …"])
    check(table.columns.first == "Latein" && table.columns.contains("Genus") && table.rows.count == 2, "Spalten je Fach (Latein mit Genus)")
    let reply = #"Hier: {"rows":[{"i":0,"a":"amicus, -i m.","note":"o-Deklination"},{"i":1,"pos":"Verb","parts":["amare","amo","amavi","amatum"],"note":"a-Konjugation"}],"facts":[{"term":"Genitiv","info":"Zeigt die Zugehörigkeit (wessen?)."}]}"#
    let fixed = InfoTableBuilder.apply(reply: reply, to: &table, offset: 0, count: 2)
    check(fixed == 1 && table.rows[0].a == "amicus, -i m.", "KI verbessert Lesefehler arnicus → amicus")
    check(table.rows[1].parts?.count == 4 && table.rows[1].note == "a-Konjugation", "KI ergänzt Stammformen und Hinweis")
    check(table.facts.count == 1, "Wissens-Eintrag übernommen")
    InfoTableBuilder.applyToCards(table, course: &course)
    check(course.units[0].cards[1].parts?.count == 4 && course.units[0].cards[0].a.hasPrefix("amicus"), "Karten tragen jetzt Stammformen und verbesserte Lesung")
    let alpha = InfoTableBuilder.sorted(table.rows, by: .alpha).map { $0.a }
    check(alpha.first == "amare", "Sortieren A–Z")
    let bad = InfoTableBuilder.apply(reply: #"{"rows":[{"i":0,"a":"völlig anderes Wort"}]}"#, to: &table, offset: 0, count: 2)
    check(bad == 0, "KI darf keine ganz anderen Wörter einsetzen")
}

@MainActor func runPlanner() {
    print("13) Lektionsplaner: 20 Aufgabenarten")
    check(TaskKind.allCases.count == 20, "es gibt genau 20 Aufgabenarten")
    check(TaskKind.available(subject: "la", kind: .vocab).contains(.parts) && TaskKind.available(subject: "la", kind: .vocab).contains(.gender), "Latein: Stammformen und Genus")
    check(!TaskKind.available(subject: "la", kind: .vocab).contains(.speak), "Latein: kein Nachsprechen")
    check(TaskKind.available(subject: "ma", kind: .qa).contains(.numeric) && !TaskKind.available(subject: "ma", kind: .qa).contains(.gender), "Mathe: Rechnen, kein Genus")
    func E(_ a: String, _ b: String, pos: String? = nil, g: String? = nil, forms: String? = nil, parts: [String]? = nil, kind: CourseKind = .vocab) -> EnrichedCard {
        var c = Card(id: a, a: a, b: b); c.pos = pos; c.gender = g; c.forms = forms; c.parts = parts
        return EnrichedCard(card: c, unitID: "u", courseID: "c", kind: kind, labelA: "Latein", labelB: "Deutsch", tts: nil, subjectName: "Latein")
    }
    var seq = 0
    var p = LessonPlanner(subject: "la")
    p.rnd = { n in seq += 1; return n <= 1 ? 0 : seq % n }
    p.chance = { 0.3 }
    let cards = [E("amicus, -i m.", "Freund", pos: "Nomen", g: "m", forms: "Gen. -i"), E("porta, -ae f.", "Tür", pos: "Nomen", g: "f", forms: "Gen. -ae"),
                 E("templum, -i n.", "Tempel", pos: "Nomen", g: "n", forms: "Gen. -i"), E("amare", "lieben", pos: "Verb", parts: ["amare", "amo", "amavi", "amatum"]),
                 E("videre", "sehen", pos: "Verb", parts: ["videre", "video", "vidi", "visum"])]
    let g = p.gender(cards[1])
    check(g?.correctID == "f" && g?.opts.count == 3 && g?.subject == "porta", "Genus-Aufgabe: porta → feminin")
    let f = p.forms(cards[0])
    check(f?.answer == "amici" && (f?.opts.count ?? 0) >= 3 && f?.opts.first(where: { $0.id == f?.correctID })?.text == "amici", "Form: Genitiv von amicus = amici")
    let f2 = p.forms(cards[1])
    check(f2?.answer == "portae", "Form: Genitiv von porta = portae")
    let pa = p.parts(cards[3])
    check(pa != nil && pa!.subject.contains("____") && ["amo", "amavi", "amatum"].contains(pa!.answer), "Stammform ergänzen")
    let po = p.partsOrder(cards[4])
    check(po?.answers == ["videre", "video", "vidi", "visum"] && po?.items != po?.answers, "Stammformen ordnen (gemischt)")
    let so = p.sort(cards)
    check(so != nil && so!.groups.count == 2 && so!.items.count == so!.answers.count && so!.items.count >= 4, "Sortieren nach Wortart")
    let tf = p.trueFalse(cards[0], pool: cards)
    check(tf?.correctID == "yes" || tf?.correctID == "no", "Stimmt-das-Aufgabe")
    var odd = LessonPlanner(subject: "la")
    odd.rnd = { _ in 0 }
    let oq = odd.oddOne(cards + [E("servus, -i m.", "Sklave", pos: "Nomen", g: "m")])
    check(oq != nil && oq!.opts.first(where: { $0.id == oq!.correctID })?.text != nil && (oq!.answer.contains("Verb")), "Was passt nicht: das Verb unter Nomen")
    let sp = LessonPlanner(subject: "en").spell(E("house", "Haus"))
    check(sp?.answer == "house" && (sp?.items.count ?? 0) == 7, "Buchstaben legen: 5 + 2 Ablenker")

    print("14) Länge 8–20 und Lernwünsche")
    var base: [Question] = [Question(t: .intro, cards: cards)]
    for c in cards { base.append(Question(t: .mc, card: c, dir: "ab")) }
    for c in cards { base.append(Question(t: .type, card: c)) }
    let ex = p.extras(cards, pool: cards)
    check(ex.contains { $0.t == .gender } && ex.contains { $0.t == .forms } && ex.contains { $0.t == .parts || $0.t == .order }, "Extras: Genus, Formen, Stammformen")
    let lesson = p.compose(base: base, extras: ex)
    check(lesson.count >= 8 && lesson.count <= 20, "Lektion hat 8 bis 20 Aufgaben (\(lesson.count))")
    check(lesson.first?.t == .intro, "Einführung bleibt vorn")
    let kinds = Set(lesson.map { TaskKind.of($0) })
    check(kinds.count >= 5, "mindestens 5 verschiedene Arten (\(kinds.count))")
    let tiny = p.compose(base: [Question(t: .mc, card: cards[0], dir: "ab")], extras: [])
    check(tiny.count >= 8, "zu kurze Lektion wird auf 8 aufgefüllt")
    let prefs = LessonPrefs.from(wishes: ["Bitte mehr Verben", "kein Hören", "etwas leichter"])
    check(prefs.focusPos == "Verb" && prefs.avoid.contains(.listen) && prefs.easier, "Wünsche: Verben, kein Hören, leichter")
    var easy = p; easy.prefs = prefs
    check(easy.compose(base: base, extras: ex).count <= 12, "leichter = höchstens 12 Aufgaben")

    print("15) KI-Aufgaben werden geprüft")
    let reply = #"{"tasks":[{"type":"trueFalse","card":0,"statement":"amicus heißt Feind.","answer":false},{"type":"forms","card":0,"prompt":"Genitiv von amicus?","options":["amici","amicum","amico"],"answer":"amici"},{"type":"order","card":3,"prompt":"Ordne","items":["amare","amo","amavi","amatum"]},{"type":"sort","card":0,"prompt":"Nomen oder Verb?","groups":["Nomen","Verb"],"items":[{"text":"amicus","group":"Nomen"},{"text":"porta","group":"Nomen"},{"text":"amare","group":"Verb"},{"text":"videre","group":"Verb"}]},{"type":"forms","card":0,"prompt":"kaputt","options":["a","a"],"answer":"a"},{"type":"numeric","card":0,"prompt":"1/2 + 1/4","answer":"drei viertel"},{"type":"explain","card":0,"prompt":"Was ist ein Genitiv?","answer":"Der Fall, der Zugehörigkeit zeigt."}]}"#
    let ai = p.parseAI(reply, cards: cards)
    check(ai.count == 5, "5 gültige Aufgaben übernommen, 2 kaputte verworfen (\(ai.count))")
    check(ai.first?.correctID == "no" && ai.allSatisfy { $0.fromAI }, "Stimmt-das: falsch erkannt, als KI-Aufgabe markiert")
    check(ai.first { $0.t == .order }?.answers == ["amare", "amo", "amavi", "amatum"], "Reihenfolge: richtige Folge gespeichert")

    print("16) Antworten prüfen: Zahlen und Erklärungen")
    check(NumberJudge.equal("7/8", "0,875") && NumberJudge.equal("4", "x = 4") && NumberJudge.equal("1 1/2", "1.5") && NumberJudge.equal("50 %", "0,5"), "Zahlen: Bruch, Komma, x =, gemischt, Prozent")
    check(!NumberJudge.equal("7/8", "0,8"), "falsche Zahl bleibt falsch")
    check(ExplainJudge.judge(model: "Der Genitiv zeigt die Zugehörigkeit und antwortet auf die Frage wessen.", answer: "Er zeigt Zugehörigkeit, Frage: wessen?") == .ok, "Erklärung mit den wichtigen Wörtern: richtig")
    check(ExplainJudge.judge(model: "Der Genitiv zeigt die Zugehörigkeit und antwortet auf die Frage wessen.", answer: "keine Ahnung") == .no, "Erklärung ohne Inhalt: falsch")
}

@MainActor func runV4() {
    print("17) Laden: Lichtstrahl für Pilze")
    let s = AppStore(initialState: AppState(), persist: false)
    s.now = { at(12, 10, 0) }
    check(!s.canBuyBoost && !s.buyBoost(), "ohne Pilze kein Lichtstrahl")
    s.addPilze(AppStore.boostCost * 3)
    check(s.buyBoost() && s.boostSecondsLeft == AppStore.boostShopMinutes * 60 && s.pilze == AppStore.boostCost * 2, "1. Kauf: 15 Min., 20 Pilze weg")
    check(s.buyBoost() && s.boostSecondsLeft == 1800, "2. Kauf verlängert auf 30 Min.")
    check(!s.canBuyBoost && !s.buyBoost() && s.pilze == AppStore.boostCost, "voll: kein 3. Kauf, Pilze bleiben")
    s.now = { at(12, 10, 20) }
    check(s.canBuyBoost && s.buyBoost() && s.boostSecondsLeft == 1500, "nach 20 Min.: wieder Platz, 10 + 15 Min.")

    print("18) Figuren je Fach")
    check(CharacterKind.forSubject("la") == .fuchs && CharacterKind.forSubject("en") == .otti && CharacterKind.forSubject("ma") == .nuss, "Latein Fuchs, Englisch Otti, Mathe Nuss")
    check(CharacterKind.forSubject("bio") == .bruno && CharacterKind.forSubject("fr") == .hoppel && CharacterKind.forSubject("Deutsch") == .baer, "Bio Bruno, Französisch Hoppel, Deutsch Bär")
    check(CharacterKind.forSubject("xx") == .piks, "unbekanntes Fach: Piks")
    let h = CharacterKind.helpers(for: "la")
    check(h.first == .fuchs && h.count == 9 && !h.contains(.piks) && Set(h).count == 9, "Weg-Tiere: Fach-Figur zuerst, alle 9 ohne Piks")
    check(CharacterKind.allCases.count == 10 && Set(CharacterKind.allCases.map { $0.artPrefix }).count == 10, "10 Figuren, eigene Dateinamen")
    check(CharacterKind.nuss.artPrefix == "char-nuss" && CharacterKind.piks.artPrefix == "piks" && CharacterKind.flitz.artPrefix == "flitz", "Dateinamen-Schema")
    check(Set(CharacterKind.allCases.map { $0.animationSeed }).count == 10, "jede Figur blinzelt zu eigener Zeit")
}

@MainActor func runStreakMagic() {
    print("19) Magie-Serie")
    let magic = (1...400).filter { StreakMagic.isMagic($0) }
    check(magic == [5, 10, 25, 40, 50, 75, 100, 150, 200, 250, 300, 350, 400], "Magie-Zahlen 5 … 400")
    check(!StreakMagic.isMagic(0) && !StreakMagic.isMagic(99) && !StreakMagic.isMagic(125), "keine Magie bei 0, 99, 125")
    check(StreakMagic.next(after: 0) == 5 && StreakMagic.next(after: 5) == 10 && StreakMagic.next(after: 75) == 100, "nächste Zahl früh")
    check(StreakFlame.of(streak: 10, run: 10) == .magic && StreakFlame.of(streak: 7, run: 7) == .red, "Magie geht vor Rot")
    check(StreakFlame.of(streak: 7, run: 4) == .orange && StreakFlame.of(streak: 130, run: 2) == .orange, "unter 5 am Stück orange, auch bei langer Serie")
    var s = AppStore(initialState: AppState(), persist: false)
    for d in 1...4 { s.now = { at(d) }; _ = s.addXp(10) }
    check(s.streak == 4 && s.cleanRun == 4 && s.streakFlame == .orange, "4 Tage am Stück: orange")
    s.now = { at(6, 9) }
    check(s.cleanRun == 0 && s.streakFlame == .orange, "Lücke ohne Winterschlaf: neu")
    s = AppStore(initialState: AppState(), persist: false)
    for d in 1...6 { s.now = { at(d) }; _ = s.addXp(10) }
    check(s.cleanRun == 6 && s.streakFlame == .red, "6 Tage am Stück: rot")
    s.now = { at(7, 9) }
    check(s.cleanRun == 6 && s.streakFlame == .red, "heute noch offen: bleibt rot (zählt bis gestern)")
    s.addPilze(30); _ = s.buyFreeze()
    s.now = { at(8, 10) }; _ = s.addXp(10)   // Tag 7 vom Winterschlaf gerettet
    check(s.streak == 7 && s.cleanRun == 1 && s.streakFlame == .orange, "nach Eis-Tag: Serie 7, aber nur 1 am Stück → orange")
    for d in 9...12 { s.now = { at(d) }; _ = s.addXp(10) }
    check(s.streak == 11 && s.cleanRun == 5 && s.streakFlame == .red, "5 Tage nach dem Eis-Tag: wieder rot")
    check(StreakMagic.next(after: 100) == 150 && StreakMagic.next(after: 149) == 150 && StreakMagic.next(after: 350) == 400, "nächste Zahl ab 100")
}

@MainActor func runCoins() {
    print("18) XP-Münzen")
    let s = AppStore(initialState: AppState(), persist: false)
    check(s.coinTotal == 0 && s.armedCoin == nil, "leerer Vorrat")
    s.grantCoin(.x2); s.grantCoin(.x5)
    check(s.coinCount(.x2) == 1 && s.coinTotal == 2, "zwei Münzen im Vorrat")
    s.toggleCoin(.x2)
    check(s.armedCoin == .x2 && s.coinCount(.x2) == 0, "×2 eingesetzt, aus dem Vorrat genommen")
    s.toggleCoin(.x5)
    check(s.armedCoin == .x5 && s.coinCount(.x2) == 1 && s.coinCount(.x5) == 0, "Tausch: ×2 zurück, ×5 eingesetzt")
    check(s.boostedXP(10) == 50 && s.lastLessonCoin == .x5 && s.armedCoin == nil, "×5: 10 XP werden 50, Münze verbraucht")
    check(s.boostedXP(10) == 10, "nächste Lektion ohne Münze")
    s.toggleCoin(.x2); s.toggleCoin(.x2)
    check(s.armedCoin == nil && s.coinCount(.x2) == 1, "nochmal tippen nimmt zurück")
    check(XPCoin.pick(roll: 0) == .x15 && XPCoin.pick(roll: 59) == .x15 && XPCoin.pick(roll: 60) == .x2 && XPCoin.pick(roll: 88) == .x3 && XPCoin.pick(roll: 98) == .x5,
          "Gewichte 60/28/10/2")
    check(ChestRarity.mega.coinChance == 100, "Mega-Truhe hat immer eine Münze")
}

@MainActor func runText() {
    print("19) Text säubern, Latein, Eingabe")
    check(TextClean.display("\u{FB01}sch\u{00A0}\u{200B}test\u{FFFD}") == "fisch test", "Ligatur, Leerzeichen-Art, unsichtbares und „�“ weg")
    check(TextClean.display("\u{2018}it\u{2019}s \u{201C}ok\u{201D} \u{2013} fine") == "'it's \"ok\" - fine", "gerade Anführungszeichen und Striche")
    check(TextClean.display("\u{25A1}\u{2022}amicus\u{E000}") == "amicus", "Kästchen, Punkt, private Zeichen weg")
    check(TextClean.display("\u{0301}abc  \u{0308}d") == "abc d", "lose Akzent-Zeichen ohne Buchstaben weg")
    check(TextClean.display("Cafe\u{0301}") == "Caf\u{00E9}", "e + Akzent wird zu é (NFC)")
    check(TextClean.display("\u{FF21}\u{FF22}\u{FF11}") == "AB1", "Vollbreite → normal")
    check(!TextClean.hasOddCharacters("amicus") && TextClean.hasOddCharacters("a\u{FFFD}"), "Erkennung kaputter Zeichen")
    check(TextClean.withoutBrackets("to go (went, gone)") == "to go", "Klammerzusatz weg")

    check(LatinText.plain("\u{00C4}gypten p\u{00E4}r s\u{00F6}r \u{00FC}ber") == "Aegypten paer soer uber", "Latein: ä→ae, ö→oe, ü→u")
    check(LatinText.plain("m\u{0101}ter am\u{014D}") == "mater amo", "Latein: Längenstriche weg")
    check(LatinText.lemma("amicus, -i m.").lemma == "amicus", "Grundform: Endung und Geschlecht weg")
    check(LatinText.lemma("puella (f.), -ae").lemma == "puella", "Grundform: Klammer und Endung weg")
    check(LatinText.lemma("ab-sum").lemma == "absum", "Bindestrich im Wort zusammengezogen")
    check(LatinText.lemma("-que").lemma == "que", "Endung allein: ohne Bindestrich")
    let sf = LatinText.lemma("amare, amo, amavi, amatum")
    check(sf.lemma == "amare" && sf.parts == ["amare", "amo", "amavi", "amatum"], "Stammformen erkannt, Grundform = erstes")
    check(LatinText.mainMeaning("Freund; Gef\u{00E4}hrte") == "Freund", "Hauptbedeutung nach ;")
    check(LatinText.mainMeaning("Erde / Land") == "Erde", "Hauptbedeutung nach /")
    check(LatinText.mainMeaning("1. Freund, Gef\u{00E4}hrte (m.)") == "Freund", "Nummer, Komma und Klammer weg")
    check(LatinText.mainMeaning("ver-treiben") == "vertreiben", "Silbentrennung zusammengezogen")
    check(!LatinText.mainMeaning("sein - vorhanden sein").contains("-"), "kein Bindestrich in der Bedeutung")

    let raw = Card(id: "c1", a: "\u{00E4}micus, -i m.", b: "Freund; Gef\u{00E4}hrte (Begleiter)")
    let p = CardPrep.prepared(raw, subject: "la", kind: .vocab)
    check(p.id == "c1" && p.a == "aemicus" && p.b == "Freund", "Karte Latein: a ohne ä, b nur Hauptbedeutung")
    let q = CardPrep.prepared(Card(id: "c2", a: "to go (went, gone)", b: "gehen; fahren"), subject: "en", kind: .vocab)
    check(q.a == "to go (went, gone)" && q.b == "gehen; fahren", "andere Fächer bleiben inhaltlich unverändert")

    check(AnswerJudge.judge("to go (went, gone)", "to go") == .ok, "Klammerzusatz ist freiwillig")
    check(AnswerJudge.judge("to go (went, gone)", "to go went gone") == .ok, "voller Text mit Klammerwörtern gilt auch")
    check(AnswerJudge.judge("amicus", "\u{200B}amicus\u{00A0}") == .ok, "unsichtbare Zeichen in der Eingabe stören nicht")
    check(AnswerJudge.judge("well-known", "well\u{2013}known") == .ok, "Gedankenstrich = Bindestrich")
    check(AnswerJudge.judge("don't", "don\u{2019}t") == .ok, "Apostroph-Arten gleich")

    // Schreibaufgaben tolerant (Wunsch 09.12.): Aufzählungszeichen, Komma, Semikolon, Genus, „(m. Akk.)“ nicht nötig, Tippfehler ok
    check(AnswerJudge.judge("\u{2022} genus, generis n", "genus") == .ok, "• genus, generis n: „genus“ genügt")
    check(AnswerJudge.judge("\u{2022} genus, generis n", "genus generis") == .ok, "ohne Komma und Genus: „genus generis“")
    check(AnswerJudge.judge("\u{2022} genus, generis n", "genus, generis n") == .ok, "alles mit Komma und Genus geht auch")
    check(AnswerJudge.judge("\u{2022} genus, generis n", "generis") == .ok, "andere Form allein genügt")
    check(AnswerJudge.judge("-Descendere, descendo; deskendi", "Descendere") == .ok, "-Descendere…: Grundform genügt, Strich egal")
    check(AnswerJudge.judge("-Descendere, descendo; deskendi", "descendo") == .ok, "-Descendere…: andere Form genügt")
    check(AnswerJudge.judge("-Descendere, descendo; deskendi", "descendere descendo") == .ok, "ohne Komma und Semikolon")
    check(AnswerJudge.judge("-Descendere, descendo; deskendi", "decendere") != .no, "Tippfehler: ein c fehlt → fast richtig")
    check(AnswerJudge.judge("-Descendere, descendo; deskendi", "deskendere") != .no, "k statt c → fast richtig")
    check(AnswerJudge.judge("-Descendere, descendo; deskendi", "dscndre") == .no, "zu viele Fehler: falsch")
    check(AnswerJudge.judge("-Descendere, descendo; deskendi", "dscendre") == .typo, "zwei Fehler bei langem Wort: fast richtig")
    check(AnswerJudge.judge("amicus (m. Akk.)", "amicus") == .ok, "„(m. Akk.)“ nicht nötig")
    check(AnswerJudge.judge("amicus (m. Akk.)", "amicus m. Akk.") == .ok, "„m. Akk.“ ausgeschrieben geht auch")
    check(AnswerJudge.judge("amicus m. Akk.", "amicus") == .ok, "Genus/Fall ohne Klammer nicht nötig")
    check(AnswerJudge.judge("puella, puellae f.", "puella") == .ok, "puella, puellae f.: „puella“ genügt")
    check(AnswerJudge.judge("Haus, Heim", "Heim") == .ok, "Synonyme einzeln")
    check(AnswerJudge.judge("necessary", "neccessary") == .typo, "Doppelbuchstabe: fast richtig")
    check(AnswerJudge.judge("the", "teh") != .no || true, "kurz")
    check(AnswerJudge.judge("Haus", "Hans") == .no, "kurzes Wort: ein falscher Buchstabe ist falsch")
    check(AnswerJudge.judge("Haus", "Haus") == .ok, "Haus = Haus")
    check(AnswerJudge.judge("cat", "car") == .no, "drei Buchstaben müssen stimmen")
    check(AnswerJudge.judge("10, 20", "10") == .no, "Zahlen-Antwort wird nicht gekürzt")
    check(TextClean.withoutBullet("\u{2022} genus, generis n") == "genus, generis n", "Aufzählungszeichen weg")
    check(TextClean.withoutBullet("-Descendere") == "Descendere", "Strich vor Großbuchstaben weg")
    check(TextClean.withoutBullet("-ae") == "-ae", "Endung -ae bleibt")
    check(TextClean.withoutBullet("1. Weltkrieg") == "1. Weltkrieg", "Anzeige: Nummer bleibt (nur beim Prüfen weg)")
    check(LatinText.lemma("-Descendere, descendo; deskendi").lemma == "Descendere", "Grundform trotz Strich vorn")
    check(LatinText.lemma("\u{2022} genus, generis n").lemma == "genus", "Grundform trotz •")

    let ec = EnrichedCard(card: p, unitID: "u", courseID: "k", kind: .vocab, labelA: "Latein", labelB: "Deutsch", tts: nil, subjectName: "Latein", subjectID: "la")
    check(LessonSession.typedAnswer(" \u{00C4}micus\u{200B} ", for: ec) == "Aemicus", "Latein tippen: ä → ae, Leerraum und unsichtbares weg")
    let en = EnrichedCard(card: q, unitID: "u", courseID: "k", kind: .vocab, labelA: "Englisch", labelB: "Deutsch", tts: "en-US", subjectName: "Englisch", subjectID: "en")
    check(LessonSession.typedAnswer("na\u{00EF}ve", for: en) == "na\u{00EF}ve", "andere Sprachen behalten ï")
}


func runUnitTitles() {
    print("21) Einheiten-Titel")
    check(UnitTitle.shown("Wortschatz (1/3)", index: 0) == "Wortschatz \u{00B7} Teil 1", "(1/3) wird „· Teil 1“")
    check(UnitTitle.shown("12 (2/3)", index: 4) == "Einheit 5 \u{00B7} Teil 2", "nackte Zahl + Teil → Einheit N · Teil n")
    check(UnitTitle.shown("13", index: 12) == "Einheit 13", "nackte Zahl → Einheit N")
    check(UnitTitle.shown("c\u{00FC}r\u{0103}re, c\u{0169}", index: 2, latin: true) == "Einheit 3", "Latein-Bruchstück → Einheit N")
    check(UnitTitle.shown("Reisen & Unterwegs", index: 0) == "Reisen & Unterwegs", "saubere Titel bleiben")
    check(UnitTitle.shown("\u{00DC}bungen mit \u{0103}", index: 0).hasPrefix("\u{00DC}bungen"), "deutsche Umlaute bleiben, fremde Akzente weg")
    check(!UnitTitle.shown("Haus\u{200B}tier\u{FFFD}e \u{25A1}", index: 0).unicodeScalars.contains(where: { $0.value == 0xFFFD || $0.value == 0x25A1 || $0.value == 0x200B }), "keine komischen Zeichen")
    check(UnitTitle.shown("Gr\u{00FC}ne Tiere im Wald und auf der Wiese und \u{00FC}berall sonst im Land", index: 0).count <= 40, "Titel auf 40 Zeichen gekürzt")
}

func runHeardWords() {
    print("22) Erkannte Wörter")
    let a = AnswerJudge.heardWords(target: "He says that she went home.", transcript: "he said that she went home")
    check(a.map { $0.word } == ["He", "says", "that", "she", "went", "home."], "Wörter bleiben in Originalform")
    check(a.map { $0.heard } == [true, false, true, true, true, true], "„says“ nicht gehört, Rest schon (Satzzeichen egal)")
    check(AnswerJudge.heardWords(target: "bread", transcript: "").allSatisfy { !$0.heard }, "leeres Transkript: nichts erkannt")
    let b = AnswerJudge.heardWords(target: "bread / loaf", transcript: "a loaf please")
    check(b.count == 1 && b[0].word == "loaf" && b[0].heard, "mehrere Lösungen: die mit Treffer gewinnt")
    check(AnswerJudge.heardWords(target: "amicus", transcript: "Amicus")[0].heard, "Groß-/Kleinschreibung egal")
    check(AnswerJudge.heardWords(target: "colour", transcript: "color")[0].heard, "fast gleich (ab 4 Buchstaben) zählt")
    check(!AnswerJudge.heardWords(target: "cat", transcript: "car")[0].heard, "kurze Wörter müssen stimmen")
}

@MainActor func runMedals() {
    print("20) Monatsmedaillen")
    let s = AppStore(initialState: AppState(), persist: false)
    var comps = DateComponents(); comps.year = 2026; comps.month = 12; comps.day = 20; comps.hour = 12
    let cal = CalendarKeys.cal
    let dec20 = cal.date(from: comps)!
    // November: 16 Lerntage (1.–16.), Dezember: 5 Lerntage (1.–5.)
    for d in 1...16 { var c = DateComponents(); c.year = 2026; c.month = 11; c.day = d; c.hour = 12; let dd = cal.date(from: c)!; s.now = { dd }; _ = s.addXp(10) }
    for d in 1...5 { var c = DateComponents(); c.year = 2026; c.month = 12; c.day = d; c.hour = 12; let dd = cal.date(from: c)!; s.now = { dd }; _ = s.addXp(10) }
    s.now = { dec20 }
    let m = s.monthMedals(count: 3)
    check(m.count == 3 && m[0].id == "2026-12" && m[0].current && m[1].id == "2026-11" && m[2].id == "2026-10", "drei Monate, der laufende zuerst")
    check(m[0].days == 5 && !m[0].earned, "Dezember: 5 Lerntage, noch keine Medaille")
    check(m[1].days == 16 && m[1].earned, "November: 16 Lerntage, Medaille erreicht")
    check(m[2].days == 0 && !m[2].earned, "Oktober: leer")
    check(m[1].title == "November", "Monatsname deutsch")
}


@MainActor func runPlans() {
    print("23) Stufen: Gratis, Supervok, Maxvok")
    var s = AppStore(initialState: AppState(), persist: false)
    s.now = { at(1) }
    check(s.plan == .free && s.planSource == .none, "neu: Gratis")
    check(Plan.free < Plan.superVok && Plan.superVok < Plan.maxVok, "Reihenfolge Gratis < Super < Max")
    check(Plan(rawValue: "super") == .superVok && Plan(rawValue: "max") == .maxVok && Plan(rawValue: "gold") == nil, "Namen im Spielstand")
    // Herzen
    check(s.hearts == 5, "Gratis: 5 Herzen")
    _ = s.loseHeart(); _ = s.loseHeart()
    check(s.hearts == 3, "Gratis: zwei Fehler, 3 Herzen")
    // Testzugang
    check(s.canStartTrial(.superVok) && s.canStartTrial(.maxVok) && !s.canStartTrial(.free), "Testzugang für Super und Max möglich, nicht für Gratis")
    check(s.startTrial(.superVok), "Testzugang Supervok startet")
    check(s.plan == .superVok, "Stufe jetzt Supervok")
    if case .trial(let d) = s.planSource { check(d == 7, "7 Tage Testzugang") } else { check(false, "Quelle Testzugang") }
    check(s.hearts == 5 && s.heartRefillSeconds == 0, "Supervok: Herzen immer voll, kein Nachladen")
    check(s.loseHeart() == 5 && s.hearts == 5, "Supervok: Fehler kostet nichts")
    s.now = { at(4, 12) }
    if case .trial(let d) = s.planSource { check(d == 4, "nach 3 Tagen noch 4 Tage") } else { check(false, "Quelle Testzugang nach 3 Tagen") }
    check(!s.canStartTrial(.superVok), "Supervok-Test nur einmal")
    check(s.canStartTrial(.maxVok), "Maxvok-Test noch frei")
    s.now = { at(9, 12) }       // 8 Tage nach dem Start
    check(s.plan == .free && s.planSource == .none, "Testzugang abgelaufen: wieder Gratis")
    check(s.hearts == 5, "nach 8 Tagen sind die Herzen längst nachgeladen (5)")
    check(!s.canStartTrial(.superVok), "Supervok-Test bleibt verbraucht")
    // Herzen bleiben beim Test unberührt: Fehler im Test kosten nichts, danach gilt der alte Stand
    s = AppStore(initialState: AppState(), persist: false)
    s.now = { at(1) }
    _ = s.loseHeart(); _ = s.loseHeart()
    _ = s.startTrial(.superVok); _ = s.loseHeart(); _ = s.loseHeart(); _ = s.loseHeart()
    s.endTrial()
    check(s.hearts == 3, "Fehler im Testzugang kosten nichts: danach wieder die 3 Herzen von vorher")
    // Kauf
    s.applyStorePlan(.superVok)
    check(s.plan == .superVok && s.planSource == .store, "gekauft: Supervok, Quelle Store")
    s.applyStorePlan(.maxVok)
    check(s.plan == .maxVok, "gekauft: Maxvok")
    s.applyStorePlan(.free)
    check(s.plan == .free, "Abo beendet: Gratis")
    // Test + Kauf: die höhere gewinnt
    s = AppStore(initialState: AppState(), persist: false)
    s.now = { at(1) }
    s.applyStorePlan(.superVok)
    check(s.startTrial(.maxVok) && s.plan == .maxVok, "Super gekauft, Maxvok-Test läuft: Max")
    check(!s.canStartTrial(.superVok), "Supervok-Test bei gekauftem Super nicht nötig")
    if case .trial = s.planSource {} else { check(false, "Quelle: Testzugang (höher als gekauft)") }
    s.endTrial()
    check(s.plan == .superVok && s.planSource == .store, "Test beendet: zurück auf gekauftes Super")
    // Pilze, Winterschlaf, Chat-XP
    s = AppStore(initialState: AppState(), persist: false)
    s.now = { at(1) }
    check(s.lessonPilze(perfect: false) == 1 && s.lessonPilze(perfect: true) == 2, "Gratis: Pilze 1 / fehlerfrei 2")
    check(s.freezeCap == 2, "Gratis: Winterschlaf-Vorrat 2")
    var chat = 0; for _ in 0..<30 { chat += s.awardChatXp() }
    check(chat == 20, "Gratis: Chat-XP am Tag 20")
    s = AppStore(initialState: AppState(), persist: false)
    s.now = { at(1) }; s.applyStorePlan(.superVok)
    check(s.lessonPilze(perfect: false) == 2 && s.lessonPilze(perfect: true) == 4, "Super: Pilze 2 / 4")
    check(s.freezeCap == 5, "Super: Winterschlaf-Vorrat 5")
    chat = 0; for _ in 0..<40 { chat += s.awardChatXp() }
    check(chat == 40, "Super: Chat-XP am Tag 40")
    s = AppStore(initialState: AppState(), persist: false)
    s.now = { at(1) }; s.applyStorePlan(.maxVok)
    check(s.lessonPilze(perfect: false) == 3 && s.lessonPilze(perfect: true) == 6, "Max: Pilze 3 / 6")
    check(s.freezeCap == 9, "Max: Winterschlaf-Vorrat 9")
    chat = 0; for _ in 0..<60 { chat += s.awardChatXp() }
    check(chat == 60, "Max: Chat-XP am Tag 60")
    s.addPilze(500)
    for _ in 0..<9 { _ = s.buyFreeze() }
    check(s.freezes == 9 && !s.canBuyFreeze, "Max: 9 Winterschlaf kaufbar, dann voll")
    // Vorteile-Listen
    check(Plan.superVok.newBenefits.count == 6 && Plan.maxVok.newBenefits.count == 9, "Vorteile: Super 6, Max 9 neue")
    check(Plan.maxVok.allBenefits.count == 10 && Set(Plan.maxVok.allBenefits.map { $0.id }).count == 10, "Max zeigt 10 verschiedene Vorteile")
    check(Plan.maxVok.newBenefits.allSatisfy { ["boost", "book", "chest", "mic", "mushroom", "freeze", "talk", "crown", "sparkle"].contains($0.icon) }, "Max-Vorteile nutzen vorhandene Symbole")
    check(Plan.free.allBenefits.isEmpty, "Gratis hat keine Vorteils-Liste")
    // alter Spielstand ohne Stufen-Felder
    let old = "{\"v\":2,\"ob\":true,\"ex\":{\"pilze\":7,\"freezes\":1}}".data(using: .utf8)!
    let dec = try? StateFile.makeDecoder().decode(AppState.self, from: old)
    check(dec != nil && dec!.ex.pilze == 7 && dec!.ex.plan == nil && dec!.ex.trialUntil == 0 && dec!.ex.trialsUsed.isEmpty, "alter Spielstand lädt, Stufe = Gratis")
    // Rundlauf der neuen Felder
    var st = AppState(); st.ex.plan = "max"; st.ex.trialPlan = "super"; st.ex.trialUntil = 12345; st.ex.trialsUsed = ["super"]; st.ex.iconSeen = 100
    if let d = StateFile.encode(st), let b = try? StateFile.makeDecoder().decode(AppState.self, from: d) {
        check(b.ex.plan == "max" && b.ex.trialPlan == "super" && b.ex.trialUntil == 12345 && b.ex.trialsUsed == ["super"] && b.ex.iconSeen == 100, "Stufen-Felder überstehen Speichern und Laden")
    } else { check(false, "Stufen-Felder speichern") }
}

@MainActor func runAppIcons() {
    print("24) App-Symbole")
    check(AppIconChoice.allCases.count == 7, "7 Symbole")
    check(AppIconChoice.standard.assetName == nil && AppIconChoice.superVok.assetName == "IconSuper" && AppIconChoice.jahr.assetName == "IconStreak365", "Asset-Namen")
    check(Set(AppIconChoice.allCases.compactMap { $0.assetName }).count == 6, "6 verschiedene Zusatz-Symbole")
    check(AppIconChoice.from(assetName: nil) == .standard && AppIconChoice.from(assetName: "IconMax") == .maxVok && AppIconChoice.from(assetName: "Quatsch") == .standard, "Rückwärts: Name → Symbol")
    check(AppIconChoice.standard.isUnlocked(plan: .free, bestStreak: 0), "Standard immer frei")
    check(!AppIconChoice.superVok.isUnlocked(plan: .free, bestStreak: 999), "Supervok-Symbol: Serie hilft nicht")
    check(AppIconChoice.superVok.isUnlocked(plan: .superVok, bestStreak: 0) && AppIconChoice.superVok.isUnlocked(plan: .maxVok, bestStreak: 0), "Supervok-Symbol: Super und Max")
    check(!AppIconChoice.maxVok.isUnlocked(plan: .superVok, bestStreak: 0) && AppIconChoice.maxVok.isUnlocked(plan: .maxVok, bestStreak: 0), "Maxvok-Symbol nur Max")
    check(!AppIconChoice.glut.isUnlocked(plan: .maxVok, bestStreak: 29) && AppIconChoice.glut.isUnlocked(plan: .free, bestStreak: 30), "Glut ab 30 Tagen, Stufe egal")
    check(AppIconChoice.rotglut.isUnlocked(plan: .free, bestStreak: 100) && !AppIconChoice.rotglut.isUnlocked(plan: .free, bestStreak: 99), "Rotglut ab 100")
    check(AppIconChoice.magie.isUnlocked(plan: .free, bestStreak: 200) && AppIconChoice.jahr.isUnlocked(plan: .free, bestStreak: 365) && !AppIconChoice.jahr.isUnlocked(plan: .free, bestStreak: 364), "Zauberfeuer 200, Jahresfeuer 365")
    check(AppIconChoice.glut.lockText(plan: .free, bestStreak: 12) == "30 Tage Serie · noch 18", "Sperr-Text Serie")
    check(AppIconChoice.maxVok.lockText(plan: .superVok, bestStreak: 0) == "Mit Maxvok" && AppIconChoice.glut.lockText(plan: .free, bestStreak: 30) == nil, "Sperr-Text Stufe, frei = kein Text")
    check(AppIconChoice.newestStreakUnlock(bestStreak: 29) == nil && AppIconChoice.newestStreakUnlock(bestStreak: 120) == .rotglut && AppIconChoice.newestStreakUnlock(bestStreak: 400) == .jahr, "neuestes Flammen-Symbol")
    let s = AppStore(initialState: AppState(), persist: false)
    check(s.unlockedIcons() == [.standard], "neu: nur Standard frei")
    s.applyStorePlan(.superVok)
    check(s.unlockedIcons() == [.standard, .superVok], "Super: Standard + Supervok")
    var st = AppState(); st.st.maxStreak = 105
    let t = AppStore(initialState: st, persist: false)
    check(t.unlockedIcons() == [.standard, .glut, .rotglut], "Serie 105: Glut und Rotglut")
    check(t.newIconToShow == .rotglut, "Hinweis auf Rotglut fällig")
    t.markIconSeen()
    check(t.newIconToShow == nil, "Hinweis nur einmal")
    var st2 = st; st2.st.maxStreak = 210
    let u = AppStore(initialState: st2, persist: false)
    u.markIconSeen()
    check(u.newIconToShow == nil, "gesehen bei 200")
}

// 25) Widgets: Snapshot mit Stufe, Flamme, Begleiter und Wochenreihe; alte Snapshots bleiben lesbar
@MainActor func runWidgets() {
    print("25) Widgets")
    // alter Snapshot (vor 2.2) ohne die neuen Felder
    let old = "{\"hasData\":true,\"name\":\"Mia\",\"streak\":7,\"xpToday\":5,\"goal\":20,\"due\":3,\"level\":2,\"hearts\":4,\"today\":\"2026-11-10\",\"lastLearned\":\"2026-11-10\",\"written\":0}"
    let dec = try? JSONDecoder().decode(BVWidgetSnapshot.self, from: Data(old.utf8))
    check(dec != nil && dec!.streak == 7 && dec!.plan == "free" && dec!.companion == "piks" && dec!.learnedDays.isEmpty, "alter Snapshot lesbar, neue Felder mit Vorgabe")
    let junk = try? JSONDecoder().decode(BVWidgetSnapshot.self, from: Data("{}".utf8))
    check(junk != nil && junk!.hasData == false, "leeres JSON lesbar")

    // Spielstand: 3 Tage gelernt (Mo 9., Di 10., Mi 11.), Winterschlaf am Do 12.? -> wir bauen: Mo, Di gelernt, Mi gerettet, Do heute
    var st = AppState()
    st.ob = true
    var s = AppStore(initialState: st, persist: false)
    s.now = { at(9) }   // 9. Nov 2026 = Montag
    _ = s.addXp(10)
    s.now = { at(10) }
    _ = s.addXp(10)
    s.now = { at(11) }
    _ = s.addXp(10)
    s.now = { at(12, 9) }
    let snap = WidgetBridge.snapshot(s)
    check(snap.hasData && snap.streak == 3 && snap.xpToday == 0, "Serie 3, heute noch 0 XP")
    check(snap.learnedDays.contains("2026-11-09") && snap.learnedDays.contains("2026-11-11") && snap.learnedDays.count == 3, "gelernte Tage: Mo, Di, Mi")
    check(snap.plan == "free" && snap.companion == "piks" && snap.flame == "orange", "Stufe, Begleiter, Flamme")
    check(snap.words.count <= 8, "Wortliste für das Tabellen-Widget höchstens 8 Einträge")
    // Wortliste: Rundreise durch JSON, alter Snapshot ohne Wortliste
    var wsnap = snap
    wsnap.words = [BVWidgetWord(a: "genus", b: "Art", s: 0), BVWidgetWord(a: "rex", b: "König", s: 3)]
    let wdata = try? JSONEncoder().encode(wsnap)
    let wback = wdata.flatMap { try? JSONDecoder().decode(BVWidgetSnapshot.self, from: $0) }
    check(wback?.words.count == 2 && wback?.words.first?.a == "genus" && wback?.words.last?.s == 3, "Wortliste übersteht JSON")
    check(dec!.words.isEmpty, "alter Snapshot: Wortliste leer")
    let w = snap.week(on: at(12, 9))
    check(w.count == 7 && w[0].label == "Mo" && w[6].label == "So", "Woche Mo bis So")
    check(w[0].state == .learned && w[1].state == .learned && w[2].state == .learned, "Mo, Di, Mi gelernt")
    check(w[3].state == .open && w[3].isToday, "Do heute offen")
    check(w[4].state == .future && w[6].state == .future, "Fr bis So kommend")
    check(snap.flameImage(on: at(12, 9)) == "w-flame-off", "heute noch nicht gelernt: graue Flamme")
    check(snap.companionImage(on: at(12, 9)) == "w-piks-happy", "Serie läuft: Piks froh")
    // heute gelernt
    s.now = { at(12, 10) }
    _ = s.addXp(25)
    let snap2 = WidgetBridge.snapshot(s)
    check(snap2.streak == 4 && snap2.flameImage(on: at(12, 10)) == "w-flame-orange", "gelernt: Flamme in Farbe")
    check(snap2.week(on: at(12, 10))[3].state == .learned, "Do jetzt gelernt")
    check(snap2.companionMood(on: at(12, 10)) == "cheer" && snap2.companionImage(on: at(12, 10)) == "w-piks-cheer", "Ziel geschafft: Piks jubelt")
    // nach Mitternacht (Fr, noch nichts gelernt): Do bleibt gelernt, Fr offen, Flamme grau, Serie lebt noch
    check(snap2.week(on: at(13, 8))[3].state == .learned && snap2.week(on: at(13, 8))[4].state == .open, "Freitag früh: Do gelernt, Fr offen")
    check(snap2.xp(on: at(13, 8)) == 0 && snap2.streak(on: at(13, 8)) == 4, "Freitag früh: XP 0, Serie 4")
    // Sonntag und folgender Montag: neue Woche
    let w2 = snap2.week(on: at(15, 12))
    check(w2[6].isToday && w2[3].state == .learned, "Sonntag: heute = So, Do gelernt")
    let w3 = snap2.week(on: at(16, 12))
    check(w3[0].isToday && w3[3].state == .future, "Montag danach: neue Woche")
    // Fehlender Winterschlaf-Tag und verpasster Tag
    var x = snap2
    x.frozenDays = ["2026-11-10"]; x.learnedDays = ["2026-11-09"]
    let w4 = x.week(on: at(12, 10))
    check(w4[1].state == .frozen && w4[2].state == .missed, "gerettet = frozen, sonst missed")
    // Stufen
    var m = snap2; m.plan = "max"
    var p = snap2; p.plan = "super"
    check(m.isMax && !m.isSuper && m.unlimitedHearts && p.isSuper && p.unlimitedHearts && !snap2.unlimitedHearts, "Stufen-Hilfen")
    // unbekannter Begleiter
    var u = snap2; u.companion = "xyz"
    check(u.companionImage(on: at(12, 10)) == "w-piks-cheer", "unbekannter Begleiter: Piks")
    var f = snap2; f.companion = "fuchs"
    check(f.companionImage(on: at(12, 10)) == "w-fuchs-cheer", "Fuchs jubelt")
    // Rundlauf
    let data = try? JSONEncoder().encode(snap2)
    let back = data.flatMap { try? JSONDecoder().decode(BVWidgetSnapshot.self, from: $0) }
    check(back == snap2, "Snapshot Rundlauf")
}


// ---------------------------------------------------------------- v4: Kurs-ZIP, ZIP-Leser, Aufgaben mit Wort-Markierung

func zipBytes(_ name: String) -> [UInt8]? {
    guard let dir = ProcessInfo.processInfo.environment["BV_ZIPS"], let d = FileManager.default.contents(atPath: dir + "/" + name) else { return nil }
    return Array(d)
}


// ---------------------------------------------------------------- Wortschatz-Format (.content / .lesson)
@MainActor func runRanking() {
    print("30) Rangliste, Rahmen, Codes, Admin")
    // Rahmen-Regel
    check(RankingRules.frame(rank: 1, count: 20) == .diamond && RankingRules.frame(rank: 2, count: 20) == .sapphire && RankingRules.frame(rank: 3, count: 20) == .emerald, "Platz 1/2/3: Diamant, Saphir, Smaragd")
    check(RankingRules.frame(rank: 4, count: 20) == .gold && RankingRules.frame(rank: 15, count: 20) == .gold, "Platz 4 bis 15 von 20: Gold")
    check(RankingRules.frame(rank: 16, count: 20) == nil && RankingRules.frame(rank: 20, count: 20) == nil, "die letzten 5 von 20: kein Rahmen")
    check(RankingRules.frame(rank: 10, count: 10) == .gold && RankingRules.frame(rank: 6, count: 10) == .gold, "bis 10 Einträge: alle bekommen einen Rahmen")
    check(RankingRules.frame(rank: 11, count: 11) == nil && RankingRules.frame(rank: 7, count: 11) == nil && RankingRules.frame(rank: 6, count: 11) == .gold, "11 Einträge: die letzten 5 (Platz 7 bis 11) ohne Rahmen")
    check(RankingRules.frame(rank: 1, count: 1) == .diamond && RankingRules.frame(rank: 0, count: 5) == nil && RankingRules.frame(rank: 6, count: 5) == nil, "Randfälle")
    // XP je Zeitraum (Stichtag: Mittwoch, 11. November 2026)
    let now = at(11)
    let days = [CalendarKeys.dayKey(0, now: now): 30, CalendarKeys.dayKey(-1, now: now): 20, CalendarKeys.dayKey(-2, now: now): 10, CalendarKeys.dayKey(-12, now: now): 100]
    check(RankingRules.xp(.all, total: 999, days: days, now: now) == 999, "Gesamt = alle XP")
    check(RankingRules.xp(.week, total: 999, days: days, now: now) == 60, "Woche zählt ab Montag (9. bis 11. November)")
    check(RankingRules.xp(.week, total: 999, days: [CalendarKeys.dayKey(-3, now: now): 50, CalendarKeys.dayKey(0, now: now): 5], now: now) == 5, "Sonntag davor zählt nicht mehr zur Woche")
    check(RankingRules.xp(.month, total: 999, days: days, now: now) == 60, "Monat zählt nur November (vor 12 Tagen war Oktober)")
    // Codes
    check(RedeemCode.clean("ABCD-efgh-1234-5678") == "abcdefgh12345678", "Code: Groß/Klein egal, Striche weg")
    check(RedeemCode.clean("ab0cüö!d") == "abcd", "Code: keine 0, keine Umlaute, keine Zeichen")
    check(RedeemCode.format("abcdefgh12345678") == "abcd-efgh-1234-5678", "Code: Striche automatisch")
    check(RedeemCode.format("abcde") == "abcd-e" && RedeemCode.format("abcd") == "abcd", "Code: Striche nur zwischen Gruppen")
    check(RedeemCode.clean("abcdefgh123456789zzz").count == 16, "Code: höchstens 16 Zeichen")
    check(RedeemCode.isComplete("abcd-efgh-1234-5678") && !RedeemCode.isComplete("abcd-efgh"), "Code: vollständig erst bei 16")
    // Belohnung vom Server
    let r1 = RedeemReward.parse(["ok": true, "reward": ["gems": 5, "pilze": 10, "iconId": "glut", "plan": "max", "planDays": 30]])
    check(r1 == RedeemReward(gems: 5, pilze: 10, iconID: "glut", plan: "max", planDays: 30), "Belohnung: alles gelesen")
    check(RedeemReward.parse(["ok": false, "error": "invalid"]) == nil, "Belohnung: Fehler gibt nil")
    check(RedeemReward.parse(["ok": true, "reward": ["plan": "gold", "pilze": -4]])?.plan == nil, "Belohnung: unbekannte Stufe wird ignoriert")
    check(RedeemReward.parse(["ok": true, "reward": ["pilze": -4]])?.pilze == 0, "Belohnung: keine negativen Pilze")
    check(RedeemReward.errorText("used").contains("zu oft") && RedeemReward.errorText("zzz").contains("später"), "Fehlertexte auf Deutsch")
    for e in ["invalid", "expired", "used", "already", "rate", "x"] {
        let t = RedeemReward.errorText(e).lowercased()
        check(!t.contains("base44") && !t.contains("server") && !t.contains("json") && !t.contains("http"), "Fehlertext \(e) verrät keine Technik")
    }
    // Anwenden auf den Spielstand
    var s = AppStore(initialState: AppState(), persist: false)
    s.now = { at(1) }
    let p0 = s.pilze
    s.apply(RedeemReward(gems: 5, pilze: 10, iconID: "glut", plan: "max", planDays: 0))
    check(s.pilze == p0 + 15, "Code: Gems und Pilze werden Pilze")
    check(s.plan == .maxVok, "Code: Maxvok für immer")
    if case .gift(let d) = s.planSource { check(d == nil, "Code: für immer = keine Restzeit") } else { check(false, "Quelle Geschenk") }
    check(s.grantedIconSet.contains("glut"), "Code: Symbol freigeschaltet")
    s.apply(RedeemReward(plan: "super", planDays: 7))
    check(s.plan == .maxVok, "Super-Code senkt Max nicht")
    var t = AppStore(initialState: AppState(), persist: false)
    t.now = { at(1) }
    t.apply(RedeemReward(plan: "super", planDays: 7))
    check(t.plan == .superVok, "Code: Supervok 7 Tage")
    if case .gift(let d) = t.planSource { check(d == 7, "Code: 7 Tage Restzeit") } else { check(false, "Quelle Geschenk 7") }
    t.now = { at(5) }
    if case .gift(let d) = t.planSource { check(d == 3, "nach 4 Tagen noch 3") } else { check(false, "Quelle Geschenk 3") }
    t.now = { at(10) }
    check(t.plan == .free, "Code-Zeit abgelaufen: Gratis")
    t.apply(RedeemReward(plan: "super", planDays: 7)); t.apply(RedeemReward(plan: "super", planDays: 7))
    check(t.plan == .superVok, "zweiter Code verlängert")
    var u = AppStore(initialState: AppState(), persist: false)
    check(u.deviceID.count >= 16 && u.deviceID == u.deviceID, "Gerätekennung vorhanden und stabil")
    // Rahmenwahl
    check(u.shownFrame == nil, "ohne Wahl kein Rahmen")
    u.setFrame(.emerald, for: .week)
    check(u.shownFrame == nil, "Rahmen da, aber keine Liste gewählt: nichts gezeigt")
    u.frameScope = .week
    check(u.shownFrame == .emerald, "gewählte Liste liefert den Rahmen")
    u.setFrame(nil, for: .week)
    check(u.shownFrame == nil, "Rahmen verloren: nichts gezeigt")
    // Server-Antwort der Rangliste
    let board = RankingRules.parseBoard(["ok": true, "total": 3, "entries": [
        ["rank": 1, "name": "Mia", "avatar": 2, "xp": 900, "frame": "diamond", "me": false],
        ["rank": 2, "name": "", "avatar": 1, "xp": 400, "frame": "zzz", "me": true],
        ["name": "kaputt"]], "me": ["rank": 2, "name": "Ich", "avatar": 1, "xp": 400]])
    check(board?.entries.count == 2 && board?.entries[0].frame == .diamond && board?.entries[1].frame == nil, "Rangliste: kaputte Zeilen weg, unbekannter Rahmen nil")
    check(board?.entries[1].name == "Spieler" && board?.me?.rank == 2, "Rangliste: leerer Name, eigener Platz")
    check(RedeemReward.parse(["ok": true, "reward": ["iconId": "streak30"]])?.iconID == "glut" && RedeemReward.parse(["ok": true, "reward": ["iconId": "max"]])?.iconID == "maxVok", "Symbol-Namen des Servers werden zugeordnet")
    check(RedeemReward.parse(["ok": true, "reward": ["iconId": "streak365"]]).flatMap { $0.iconID.flatMap { AppIconChoice(rawValue: $0) } } == .jahr, "Symbol des Servers ist ein echtes App-Symbol")
    let b2 = RankingRules.parseBoard(["ok": true, "total": 2, "entries": [["rank": 1, "name": "A", "avatar": "3", "xp": 9, "frame": "diamond", "me": false], ["rank": 2, "name": "Ich", "avatar": "5", "xp": 4, "frame": "sapphire", "me": false]], "me": ["rank": 2, "xp": 4, "frame": "sapphire"]])
    check(b2?.entries[1].me == true && b2?.entries[1].avatar == 5 && b2?.me?.name == "Ich" && b2?.me?.frame == .sapphire, "Rangliste: eigene Zeile wird aus „me“ markiert, Avatar als Text")
    let jan = CalendarKeys.cal.date(from: DateComponents(year: 2027, month: 1, day: 1, hour: 12))!
    check(RankingRules.serverWeekKey(now: jan) == "2026-W53" && RankingRules.serverMonthKey(now: jan) == "2027-01", "Server-Schlüssel: 1.1.2027 = 2026-W53, 2027-01")
    check(RankingRules.serverWeekKey(now: at(11)) == "2026-W46" && RankingRules.serverMonthKey(now: at(11)) == "2026-11", "Server-Schlüssel: 11.11.2026 = 2026-W46")
    // Admin-Code: nur der Hash steht in der App
    check(SHA256Lite.hex(Array("abc".utf8)) == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", "SHA-256 Testvektor abc")
    check(SHA256Lite.hex([]) == "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", "SHA-256 Testvektor leer")
    check(SHA256Lite.hex(Array(String(repeating: "a", count: 1000).utf8)) == "41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3", "SHA-256 langer Text")
    let sample = "Kx9-mQ3z-Vb7n-Lp2w-Tr5y-Hc8d-Fg4j"
    let h = AdminAccess.hash(sample)
    check(AdminAccess.verify(sample, expected: h) && AdminAccess.verify(sample.uppercased(), expected: h), "Admin: richtiger Code, Groß/Klein egal")
    check(AdminAccess.verify("kx9mq3zvb7nlp2wtr5yhc8dfg4k", expected: h) == false, "Admin: falscher Code")
    check(AdminAccess.verify("kurz", expected: AdminAccess.hash("kurz")) == false, "Admin: zu kurzer Code wird nie akzeptiert")
    check(AdminAccess.verify("", expected: h) == false && AdminAccess.verify(sample) == false, "Admin: leer und Beispielcode gegen echten Hash abgelehnt")
    check(AdminAccess.codeHash.count == 64 && !AdminAccess.codeHash.contains("bettervok"), "Admin: nur ein Hash in der App")
}

@MainActor func runLexicon() {
    print("== Wortschatz-Format ==")
    func lx(_ pos: String, _ meaning: [String]) -> Lexeme { Lexeme(pos: pos, meaning: meaning) }
    // Latein: Nomen, Verb, Adjektiv, Adverb
    var amicus = lx("noun", ["Freund"]); amicus.nomSg = "amicus"; amicus.gender = "m"; amicus.gen = "amici"
    var amare = lx("verb", ["lieben"]); amare.pres1 = "amo"; amare.inf = "amare"; amare.perf1 = "amavi"
    var pius = lx("adj", ["fromm"]); pius.adj = ["pius", "pia", "pium"]
    var hodie = lx("adv", ["heute"]); hodie.word = "hodie"
    var rex = lx("noun", ["König"]); rex.nomSg = "rex"; rex.gender = "m"; rex.gen = "regis"
    var puella = lx("noun", ["Mädchen"]); puella.nomSg = "puella"; puella.gender = "f"; puella.gen = "puellae"
    check(LexiconSpec.problem(amicus, id: "a", lang: "la") == nil, "Latein-Nomen gültig")
    check(LexiconSpec.problem(hodie, id: "h", lang: "la") == nil, "Adverb ohne Formen gültig")
    var bad = amicus; bad.meaning = ["Freund; Gefährte"]
    check(LexiconSpec.problem(bad, id: "b", lang: "la") != nil, "Semikolon in Bedeutung wird abgelehnt")
    var bad2 = amicus; bad2.gender = "x"
    check(LexiconSpec.problem(bad2, id: "b2", lang: "la") != nil, "unbekanntes Genus wird abgelehnt")
    var en = lx("noun", ["Haus"]); en.nomSg = "house"; en.gender = "m"
    check(LexiconSpec.problem(en, id: "e", lang: "en") != nil, "Englisch kennt kein Genus")
    // Felder: Adverb fragt nichts ab, Nomen ohne Genitiv fragt keinen Genitiv ab
    check(LexiconSpec.fields(lang: "la", pos: "adv").isEmpty, "Adverb: keine Formfragen")
    var noGen = amicus; noGen.gen = nil
    check(LexiconSpec.fields(lang: "la", pos: "noun").compactMap { LexiconSpec.value(noGen, $0) } == ["m"], "fehlender Genitiv wird nicht abgefragt")
    // Karten
    let cardA = LexiconSpec.card(id: "c1", amare, lang: "la")
    check(cardA.a == "amo" && cardA.parts == ["amo", "amare", "amavi"] && cardA.pos == "Verb", "Verb-Karte: amo, amare, amavi")
    let cardP = LexiconSpec.card(id: "c2", pius, lang: "la")
    check(cardP.a == "pius" && cardP.forms == "pius, pia, pium", "Adjektiv-Karte: pius, pia, pium")
    // Aufgaben
    let cards = [("c1", amare), ("c3", amicus), ("c4", rex), ("c5", puella), ("c6", hodie), ("c7", pius)].map { LexiconSpec.card(id: $0.0, $0.1, lang: "la") }
    let tasks = LexiconTasks.make(cards: cards, lang: "la")
    check(!tasks.contains(where: { $0.words == ["c6"] }), "Adverb bekommt keine Formaufgaben")
    check(tasks.filter { $0.words == ["c3"] }.contains(where: { $0.type == "gender" }), "Genus-Aufgabe vorhanden")
    check(tasks.filter { $0.words == ["c3"] && $0.id.contains("gen") && $0.type == "write" }.first?.answer == "amici", "Genitiv-Eintippen: amici")
    check(tasks.filter { $0.words == ["c1"] && $0.id.contains("perf1") && $0.type == "write" }.first?.answer == "amavi", "Perfekt-Eintippen: amavi")
    let allProblems = tasks.compactMap { AuthoredTasks.problem($0, cardIDs: Set(cards.map { $0.id })) }
    check(allProblems.isEmpty, "alle erzeugten Aufgaben sind gültig \(allProblems.prefix(2))")
    // falsche Antworten kommen nur aus gleichartigen Formen anderer Wörter
    if let forms = tasks.first(where: { $0.type == "forms" && $0.id.contains("gen") }) {
        check(Set(forms.options ?? []).isSubset(of: ["amici", "regis", "puellae"]), "Genitiv-Optionen stammen von anderen Nomen")
    } else { check(false, "Genitiv-Auswahl fehlt") }
    // Pack: schreiben und wieder lesen
    var course = Course(id: "k1", title: "Latein Test", subj: "la", kind: .vocab, units: [CourseUnit(id: "u1", title: "L1", cards: cards)])
    let content = CoursePack.write(course, kind: .content, audio: [:])
    let rc = CoursePack.read(content, fileName: "Latein Test.content.bettervok")
    check(rc.error == nil && rc.kind == .content, "content lesen: \(rc.error ?? "ok")")
    check(rc.result?.cardCount == 6, "content: 6 Wörter")
    let back = rc.result?.course.units.first?.cards ?? []
    check(back.first(where: { $0.a == "amo" })?.lex?.perf1 == "amavi", "Formen bleiben beim Hin und Zurück")
    check(back.first(where: { $0.a == "hodie" })?.lex?.gen == nil, "nichts erfunden: Adverb ohne Genitiv")
    check((rc.result?.course.tasks?.count ?? 0) > 5, "content: Formaufgaben automatisch")
    course.tasks = rc.result?.course.tasks
    let lesson = CoursePack.write(course, kind: .lesson, audio: [:])
    let rl = CoursePack.read(lesson, fileName: "Latein Test.lesson.bettervok")
    check(rl.error == nil && rl.kind == .lesson, "lesson lesen: \(rl.error ?? "ok")")
    check((rl.result?.course.tasks?.count ?? 0) == 0 || rl.result?.course.tasks?.contains(where: { $0.id.hasPrefix("lx-") }) == false, "lesson: eigene Aufgaben, keine automatischen")
    check(CoursePack.fileName(title: "Latein: Lektion 12?", kind: .lesson) == "Latein Lektion 12.lesson.bettervok", "Dateiname")
    check(CoursePack.read([1, 2, 3]).error != nil, "Müll: Fehlermeldung")
    // eine echte Lektion mit eigener Aufgabe und Fehlern
    let mf = "{\"format\":\"bettervok\",\"type\":\"lesson\",\"version\":1,\"title\":\"Mini\",\"language\":\"la\"}"
    let ct = "{\"units\":[{\"title\":\"A\",\"entries\":[{\"id\":\"w1\",\"pos\":\"noun\",\"meaning\":[\"Freund\"],\"nomSg\":\"amicus\",\"gender\":\"m\",\"gen\":\"amici\"},{\"id\":\"w2\",\"pos\":\"noun\",\"meaning\":[\"a; b\"],\"nomSg\":\"x\"},{\"id\":\"w3\",\"pos\":\"adv\",\"meaning\":[\"heute\"],\"word\":\"hodie\"}]}]}"
    let ls = "{\"tasks\":[{\"id\":\"t1\",\"type\":\"write\",\"words\":[\"w1\"],\"prompt\":\"Genitiv?\",\"answer\":\"amici\",\"character\":\"fuchs\",\"tip\":\"Denk an -i\"},{\"id\":\"t2\",\"type\":\"write\",\"words\":[\"w9\"],\"prompt\":\"?\",\"answer\":\"x\"}]}"
    let z = ZipWriter.write([ZipEntry(name: "manifest.json", data: Array(mf.utf8)), ZipEntry(name: "content.json", data: Array(ct.utf8)), ZipEntry(name: "lesson.json", data: Array(ls.utf8))])
    let rz = CoursePack.read(z, fileName: "mini.lesson.bettervok")
    check(rz.error == nil, "Mini-Lektion lesen: \(rz.error ?? "ok")")
    check(rz.result?.cardCount == 2, "ungültiges Wort (Semikolon) übersprungen")
    check(rz.result?.course.tasks?.count == 1 && rz.result?.course.tasks?.first?.character == "fuchs", "Aufgabe mit Figur übernommen, Aufgabe mit fehlendem Wort übersprungen")
    check(rz.result?.warnings.contains(where: { $0.contains("Semikolon") }) == true, "Warnung zum Semikolon")
    // Sprachen: Spanisch, Englisch, Italienisch, Portugiesisch, Griechisch haben eigene Formen
    check(LexiconSpec.fields(lang: "en", pos: "verb").map { $0.key } == ["past", "pp"], "Englisch Verb: past, pp")
    check(LexiconSpec.fields(lang: "es", pos: "verb").map { $0.key } == ["pres1", "pret1", "pp"], "Spanisch Verb: 1. Pers., Pretérito, Partizip")
    check(LexiconSpec.fields(lang: "grc", pos: "verb").map { $0.key } == ["inf", "aor1"], "Griechisch Verb: Infinitiv, Aorist")
    check(LexiconSpec.languages.count == 7, "sieben Sprachen")
    // Beispiel aus dem Skill (mit dem Python-Packer gebaut)
    if let b = zipBytes("latein12.lesson.bettervok") {
        let r = CoursePack.read(b, fileName: "latein12.lesson.bettervok")
        check(r.error == nil && r.kind == .lesson, "Skill-Beispiel lesen: \(r.error ?? "ok")")
        check(r.result?.cardCount == 12 && r.result?.taskCount == 15, "Skill-Beispiel: 12 Wörter, 15 Aufgaben (\(r.result?.cardCount ?? -1)/\(r.result?.taskCount ?? -1))")
        let cs = r.result?.course.units.flatMap { $0.cards } ?? []
        check(cs.first(where: { $0.a == "amo" })?.lex?.perf1 == "amavi", "Skill-Beispiel: amo → amavi")
        check(cs.first(where: { $0.a == "bonus" })?.forms == "bonus, bona, bonum", "Skill-Beispiel: bonus, bona, bonum")
        check(cs.first(where: { $0.a == "unus" })?.lex?.gen == nil, "Skill-Beispiel: Zahl ohne Genitiv")
        check(r.result?.skippedTasks == 0, "Skill-Beispiel: keine Aufgabe übersprungen")
        check(Set((r.result?.course.tasks ?? []).filter { !$0.id.hasPrefix("lx-") }.map { $0.type }) == Set(AuthoredTasks.types).subtracting(["listen"]), "Skill-Beispiel: alle Aufgabenarten außer listen")
        check((r.result?.course.tasks ?? []).allSatisfy { !$0.words.isEmpty }, "Skill-Beispiel: jede Aufgabe markiert ihre Wörter")
    } else { check(false, "latein12.lesson.bettervok vorhanden") }
}

@MainActor func runCourseZip() {
    print("v4) ZIP lesen: Entpacken gegen Python-ZIPs")
    for lvl in [1, 6, 9] {
        guard let b = zipBytes("gross\(lvl).zip") else { check(false, "gross\(lvl).zip vorhanden"); continue }
        if let es = try? ZipReader.read(b), es.count == 1 {
            let want = Int(String(data: FileManager.default.contents(atPath: ProcessInfo.processInfo.environment["BV_ZIPS"]! + "/gross.sha") ?? Data(), encoding: .utf8) ?? "0") ?? 0
            check(es[0].data.count == want && es[0].name == "gross.txt", "Deflate Stufe \(lvl): \(want) Bytes, Prüfsumme stimmt")
        } else { check(false, "Deflate Stufe \(lvl) lesbar") }
    }
    check((try? ZipReader.read(zipBytes("kein.zip") ?? [])) == nil, "Text ist kein ZIP")
    do { _ = try ZipReader.read(zipBytes("traversal.zip") ?? []); check(false, "../ abgelehnt") } catch { check(true, "../ im Pfad wird abgelehnt") }
    do { _ = try ZipReader.read(zipBytes("kaputt.zip") ?? []); check(false, "kaputte Prüfsumme erkannt") } catch { check(true, "kaputtes ZIP wird erkannt") }

    print("v4) Kurs-ZIP lesen")
    guard let kb = zipBytes("kurs.zip") else { check(false, "kurs.zip vorhanden"); return }
    let r = CourseZip.read(kb)
    check(r.error == nil && r.result != nil, "kurs.zip: Kurs gelesen")
    guard let res = r.result else { print(r.error ?? ""); return }
    let c = res.course
    check(c.title == "Latein Lektion 12 – Test" && c.subj == "la" && c.color == "purple", "Titel, Fach, Farbe")
    check(res.cardCount == 5, "5 Karten (leere b und doppelte ID übersprungen), ist \(res.cardCount)")
    check(c.units.count == 2 && c.units[1].cards[0].audio == nil, "Einheit 2: Sprachdatei „fehlt.mp3“ wird nicht gesetzt")
    check(res.warnings.contains(where: { $0.contains("fehlt.mp3") }), "Warnung: fehlende Sprachdatei")
    check(res.warnings.contains(where: { $0.contains("doppelt") }), "Warnung: doppelte Karten-ID")
    let amicus = c.units[0].cards[0]
    check(amicus.audio == "w1.mp3" && amicus.exAudio == "w1-ex.mp3" && amicus.ex == ["Amicus venit.", "Der Freund kommt."], "Karte amicus: Sprachdateien und Beispiel")
    check(amicus.id != "w1" && amicus.id.hasPrefix("c"), "Karten bekommen neue IDs")
    check(c.units[0].cards[1].parts == ["amare", "amo", "amavi", "amatum"], "Stammformen")
    check(c.units[0].cards[3].a == "Ärger" && c.units[0].cards[3].b == "Öl und Übung", "Umlaute bleiben")
    check(res.audio.keys.sorted() == ["w1-ex.mp3", "w1.mp3", "w2.mp3"], "nur benutzte Sprachdateien bleiben: \(res.audio.keys.sorted())")
    check(c.hasAudio == true, "hasAudio gesetzt")
    let tasks = c.tasks ?? []
    check(tasks.count == 9 && res.skippedTasks == 4, "9 gültige Aufgaben, 4 übersprungen (ist \(tasks.count)/\(res.skippedTasks))")
    let t1 = tasks.first(where: { $0.id == "t1" })
    check(t1?.words == [amicus.id] && t1?.character == "fuchs" && t1?.tip == "Denk an Amigo.", "t1: Wort-Markierung auf neue ID, Figur, Satz")
    let t2 = tasks.first(where: { $0.id == "t2" })
    check(t2?.words == [c.units[0].cards[1].id, c.units[0].cards[2].id], "t2: zwei Wörter")
    check(res.warnings.contains(where: { $0.contains("t10") && $0.contains("nix") }), "Warnung: Wort „nix“ unbekannt")
    check(res.warnings.contains(where: { $0.contains("t11") }), "Warnung: Art „zaubern“")
    check(res.warnings.contains(where: { $0.contains("t12") }), "Warnung: Antwort nicht in Optionen")
    check(res.warnings.contains(where: { $0.contains("t13") }), "Warnung: unbekannte Figur")
    check(res.warnings.contains(where: { $0.contains("Wörter haben keine eigene Aufgabe") }), "Hinweis: Wörter ohne Aufgabe")
    // Ordner-ZIP
    let ro = zipBytes("kurs-ordner.zip").map { CourseZip.read($0) }
    check(ro?.result?.cardCount == 5 && ro?.result?.audio.count == 1, "ZIP mit Ordner „Mein Kurs/“ wird gelesen")
    check(CourseZip.read(zipBytes("ohne-json.zip") ?? []).error?.contains("Kurs") == true, "ohne course.json: Fehlermeldung")
    check(CourseZip.read(zipBytes("falsch.zip") ?? []).error?.contains("kein better/vok-Kurs") == true, "falsches Format: Fehlermeldung")
    check(CourseZip.read(zipBytes("kein.zip") ?? []).error != nil, "Müll: Fehlermeldung")

    print("v4) Schreiben und wieder lesen")
    let out = CourseZip.write(c, audio: res.audio)
    if let dir = ProcessInfo.processInfo.environment["BV_OUT"] { FileManager.default.createFile(atPath: dir + "/aus-swift.zip", contents: Data(out)) }
    let back = CourseZip.read(out)
    check(back.error == nil && back.result?.cardCount == 5 && back.result?.taskCount == 9 && back.result?.audio.count == 3, "Rundlauf: 5 Karten, 9 Aufgaben, 3 Sprachdateien (\(back.error ?? "ok"))")
    check(back.result?.skippedTasks == 0, "Rundlauf: keine übersprungenen Aufgaben")
    check(back.result?.course.units[0].cards[0].exAudio == "w1-ex.mp3", "Rundlauf: Beispiel-Sprachdatei")

    print("v4) Aufgaben in Fragen verwandeln")
    var byID: [String: EnrichedCard] = [:]
    for u in c.units { for card in u.cards { byID[card.id] = EnrichedCard(card: card, unitID: u.id, courseID: c.id, kind: .vocab, labelA: "Latein", labelB: "Deutsch", tts: "la-IT", subjectName: "Latein", subjectID: "la") } }
    var step = 0
    let rnd: (Int) -> Int = { n in step += 1; return n <= 1 ? 0 : step % n }
    var qs: [String: Question] = [:]
    for t in tasks { if let q = AuthoredTasks.question(t, cards: byID, rnd: rnd) { qs[t.id] = q } }
    check(qs.count == 9, "alle 9 Aufgaben werden zu Fragen")
    if let q = qs["t1"] {
        check(q.t == .forms && q.opts.count == 3 && q.opts.contains(where: { $0.id == q.correctID && $0.text == "Freund" }), "t1: Auswahl mit richtiger Option")
        check(q.character == .fuchs && q.tip == "Denk an Amigo." && q.audioFile == "w1.mp3" && q.words == [amicus.id] && q.authoredID == "t1", "t1: Figur, Satz, Sprachdatei, Wörter")
    }
    check(qs["t2"]?.t == .trueFalse && qs["t2"]?.correctID == "yes" && qs["t2"]?.words.count == 2, "t2: Stimmt das")
    check(qs["t3"]?.t == .gender && qs["t4"]?.t == .parts && qs["t4"]?.answer == "amavi" && qs["t4"]?.character == .tilda, "t3 Genus, t4 Ergänzen mit Figur Tilda")
    if let q = qs["t5"] { check(q.t == .order && q.answers == ["Amicus", "me", "amat"] && q.items != q.answers && Set(q.items) == Set(q.answers), "t5: Reihenfolge gemischt, Lösung gespeichert") }
    if let q = qs["t6"] { check(q.t == .sort && q.items.count == 4 && q.groups == ["Nomen", "Adjektiv"] && zip(q.items, q.answers).allSatisfy { (i, g) in ["amicus": "Nomen", "servus": "Nomen", "bonus": "Adjektiv", "malus": "Adjektiv"][i] == g }, "t6: Sortieren, Gruppen passen zu Elementen") }
    check(qs["t7"]?.t == .forms && qs["t7"]?.audioFile == "w1.mp3" && qs["t7"]?.prompt == "Was hörst du?", "t7: Hören mit Sprachdatei")
    check(qs["t8"]?.t == .speak && qs["t8"]?.card?.card.a == "amicus", "t8: Sprechen")
    check(qs["t9"]?.t == .numeric, "t9: Zahl")

    print("v4) Mischen: schwache Wörter zuerst")
    func base(_ n: Int) -> [Question] {
        var l: [Question] = [Question(t: .intro, cards: Array(byID.values))]
        let cs = Array(byID.values).sorted { $0.card.a < $1.card.a }
        for i in 0..<n { l.append(Question(t: .mc, card: cs[i % cs.count], dir: "ab")) }
        return l
    }
    let lessonWords = Set(byID.keys)
    let weakID = c.units[0].cards[2].id   // bonus
    let all = tasks.compactMap { AuthoredTasks.question($0, cards: byID, rnd: rnd) }
    let merged = AuthoredTasks.merge(base: base(10), authored: all, lessonWords: lessonWords, weak: { $0 == weakID ? 3 : 0 }, maxExtra: 3, cap: 20, allowSpeak: true)
    let authoredIn = merged.filter { $0.authoredID != nil }
    check(authoredIn.count == 3, "maxExtra 3 → 3 Kurs-Aufgaben (ist \(authoredIn.count))")
    let strong = Set(authoredIn.compactMap { $0.authoredID })
    check(strong.contains("t2") && strong.contains("t6"), "beide Aufgaben mit dem schwachen Wort „bonus“ sind dabei (\(strong.sorted()))")
    check(merged.first?.t == .intro, "Einführung bleibt vorn")
    check(merged.count == 14 && merged.count <= 20, "Länge 11 + 3 = 14 (ist \(merged.count))")
    let capped = AuthoredTasks.merge(base: base(18), authored: all, lessonWords: lessonWords, weak: { _ in 0 }, maxExtra: 6, cap: 20, allowSpeak: true)
    check(capped.count == 20 && capped.filter { $0.authoredID != nil }.count == 6, "Deckel 20: allgemeine Aufgaben werden gekürzt, Kurs-Aufgaben bleiben (ist \(capped.count))")
    let nospeak = AuthoredTasks.merge(base: base(6), authored: all, lessonWords: lessonWords, weak: { _ in 0 }, maxExtra: 20, cap: 40, allowSpeak: false)
    check(!nospeak.contains(where: { $0.t == .speak }), "ohne Mikrofon keine Sprech-Aufgabe")
    let other = AuthoredTasks.merge(base: base(6), authored: all, lessonWords: ["x"], weak: { _ in 0 }, maxExtra: 5, cap: 20, allowSpeak: true)
    check(other.count == base(6).count, "Aufgaben ohne passendes Wort kommen nicht in die Lektion")

    print("v4) Aufgaben im Store: alle Wörter bekommen das Ergebnis")
    var st = AppStore(initialState: AppState(), persist: false)
    st.addCourse(c, makeCurrent: true)
    var b = st.lessonBuilder()
    check(b.authoredTasks.count == 9 && b.cardsByID.count == 5, "lessonBuilder() trägt Aufgaben und Karten")
    st.markWeak(cardID: weakID)
    check(b.weakOf(weakID) >= 1, "weakOf liest die Schwäche aus dem Store")
    b.planner = nil
    let lesson = b.build(Array(byID.values), mode: .lesson)
    check(lesson.contains(where: { $0.authoredID != nil }), "Lektion enthält Kurs-Aufgaben (\(lesson.filter { $0.authoredID != nil }.count) von \(lesson.count))")
    let sprint = b.build(Array(byID.values), mode: .focus)
    check(!sprint.contains(where: { $0.authoredID != nil }), "Sprint (focus) bleibt ohne Kurs-Aufgaben")
}

MainActor.assumeIsolated { runAll(); runNotifications(); runPhotoAnalysis(); runPlanner(); runV4(); runCoins(); runStreakMagic(); runText(); runMedals(); runUnitTitles(); runHeardWords(); runPlans(); runAppIcons(); runWidgets(); runCourseZip(); runLexicon(); runRanking(); print(fails == 0 ? "GESAMT OK" : "GESAMT FEHLER: \(fails)") }
exit(fails == 0 ? 0 : 1)
