import XCTest

/// Nur für das Prüfvideo: tippt den typischen Ablauf durch, damit simctl ihn aufnehmen kann.
/// Der Test schlägt nie fehl, er bedient nur die Oberfläche.
final class BetterVokUITests: XCTestCase {
    private var app: XCUIApplication!

    override func setUp() {
        continueAfterFailure = true
        app = XCUIApplication()
    }

    private func pause(_ s: Double = 1.2) { Thread.sleep(forTimeInterval: s) }

    @discardableResult
    private func tapButton(_ label: String, wait: Double = 6) -> Bool {
        let b = app.buttons[label].firstMatch
        guard b.waitForExistence(timeout: wait), b.isHittable else { return false }
        b.tap(); pause()
        return true
    }

    private func type(into placeholder: String, _ text: String) {
        let f = app.textFields[placeholder].firstMatch
        guard f.waitForExistence(timeout: 6) else { return }
        f.tap(); pause(0.6)
        f.typeText(text); pause(0.8)
    }

    func testReviewWalkthrough() {
        app.launch()
        pause(3)

        // Onboarding
        tapButton("Los geht’s")
        type(into: "Vorname", "Mia")
        tapButton("Weiter")
        type(into: "Nachname", "Beispiel")
        tapButton("Weiter")
        pause(1)
        tapButton("Weiter")              // Alter (Standard 13)
        pause(2)                          // Seite „Besseres Gedächtnis importieren?“ zeigen
        tapButton("Später")
        tapButton("Fertig")
        pause(2.5)

        // Startseite → Lektion
        if !tapButton("Weiter lernen", wait: 8) {
            app.staticTexts["Weiter lernen"].firstMatch.tap(); pause()
        }
        pause(2)
        playLesson(maxSteps: 10)

        // Lektion schließen, falls noch offen
        if tapButton("Lektion schließen", wait: 2) { tapButton("Beenden", wait: 3) }
        if tapButton("Weiter", wait: 2) { pause() }
        pause(2)

        // Tutor und Einstellungen
        tapButton("Tutor", wait: 4)
        pause(3)
        tapButton("Einstellungen", wait: 4)
        pause(3)
        app.swipeUp(); pause(2)
        app.swipeDown(); pause(1)
        tapButton("Lernen", wait: 4)
        pause(3)
    }

    /// Beantwortet Aufgaben so gut es ohne Wissen geht: Feld ausfüllen oder erste Option tippen,
    /// dann „Prüfen“ und „Weiter“. Falsche Antworten sind fürs Video in Ordnung.
    private func playLesson(maxSteps: Int) {
        let skip: Set<String> = ["Prüfen", "Weiter", "Lektion schließen", "Zurück", "Weiterlernen", "Beenden"]
        for _ in 0..<maxSteps {
            if app.staticTexts["Lektion geschafft!"].exists { pause(2); tapButton("Weiter"); return }
            if app.staticTexts["Keine Herzen mehr"].exists { pause(2); tapButton("Beenden"); return }

            let field = app.textFields.firstMatch
            if field.exists, field.isHittable {
                field.tap(); pause(0.5); field.typeText("house"); pause(0.6)
            } else {
                // bis zu drei Optionen antippen (deckt Auswahl, Paare und Satzbau grob ab)
                var tapped = 0
                for b in app.buttons.allElementsBoundByIndex where tapped < 3 {
                    let l = b.label
                    if l.isEmpty || skip.contains(l) || l.contains("Herzen") { continue }
                    if b.isHittable, b.frame.minY > app.frame.height * 0.25 { b.tap(); pause(0.7); tapped += 1 }
                }
            }
            let check = app.buttons["Prüfen"].firstMatch
            if check.exists, check.isEnabled { check.tap(); pause(1.5) }
            let next = app.buttons["Weiter"].firstMatch
            if next.waitForExistence(timeout: 2), next.isHittable { next.tap(); pause(1.2) }
        }
    }
}
